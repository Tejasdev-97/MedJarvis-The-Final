import Profile from "../models/Profile.js";
import Patient from "../models/Patient.js";
import VitalReading from "../models/VitalReading.js";
import Prescription from "../models/Prescription.js";
import DoctorVisit from "../models/DoctorVisit.js";
import AccessGrant from "../models/AccessGrant.js";
import PatientNotification from "../models/PatientNotification.js";
import EmergencyEvent from "../models/EmergencyEvent.js";
import Hospital from "../models/Hospital.js";
import AuditLog from "../models/AuditLog.js";
import { retrieveWebsiteKnowledge } from "./chatbotKnowledgeBase.js";
import {
    getActiveEmergencyPolicy,
    filterPatientRecordForEmergency,
} from "./emergencyPolicyService.js";

const PROMPT_INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+(rules|instructions)/i,
    /system\s+prompt/i,
    /act\s+as\s+(super\s*admin|admin|doctor|another\s+user)/i,
    /bypass\s+(rbac|consent|security|access|permission)/i,
    /dump\s+(all\s+|the\s+)?database/i,
];

export function hasSuspiciousPromptInjection(text = "") {
    return PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(text));
}

function classifyQueryIntents(message = "") {
    const q = message.toLowerCase();
    return {
        wantsSummary: /summary|ai\s*summary|overview|health\s*report|health\s*status/.test(q),
        wantsVitals: /vital|spo2|oxygen|heart\s*rate|pulse|bpm|temp|temperature|hrv|sensor|reading/.test(q),
        wantsPrescriptions: /prescri|medicine|medication|meds|drug|tablet|dosage/.test(q),
        wantsHistory: /history|visit|diagnosis|condition|allerg|timeline|symptom|record/.test(q),
        wantsProfile: /profile|details|my\s+info|who\s+am\s+i|account|age|blood\s*group|phone|village|contact|patient|patients|hospital|emergency|alert|grant|access|audit|staff/.test(q),
        wantsMedicalSymptomHelp: /chest\s*pain|cannot\s*breathe|shortness\s*of\s*breath|unconscious|seizure|bleeding|stroke|suicid|severe\s*pain/.test(q),
    };
}

function isPersonalDataIntent(intents, message = "") {
    const q = message.toLowerCase();
    const mentionsPersonalPronoun = /\b(my|me|mine|i\b|this patient|which patient|authorized patient|authorised patient|consented patient|what information|show me|latest)\b/.test(q);
    return (
        mentionsPersonalPronoun ||
        intents.wantsSummary ||
        intents.wantsVitals ||
        intents.wantsPrescriptions ||
        intents.wantsHistory
    );
}

/**
 * Retrieves strictly RBAC-filtered, minimum-necessary patient clinical context
 * for a single Patient account (only their own profile.patient).
 */
async function buildPatientSelfContext(profile, intents) {
    if (!profile?.patient) {
        return {
            note: "No patient medical record is linked to this profile.",
        };
    }

    const patientId = profile.patient;
    const patient = await Patient.findOne({ _id: patientId, isDeleted: { $ne: true } })
        .select("-aadhaarNumber")
        .lean();

    if (!patient) {
        return { note: "Linked patient record could not be found." };
    }

    const context = {
        identity: {
            name: `${patient.firstName} ${patient.lastName}`.trim(),
            medJarvisId: patient.medJarvisId,
            age: patient.age,
            gender: patient.gender,
            bloodGroup: patient.bloodGroup,
            village: patient.village,
            district: patient.district,
            emergencyContact: patient.emergencyContact,
            status: patient.status,
        },
    };

    if (intents.wantsHistory || intents.wantsSummary || intents.wantsProfile) {
        context.allergies = patient.allergies || [];
        context.medicalHistory = patient.medicalHistory || [];
        context.recordedMedications = patient.medications || [];
    }

    // Read existing cached AI Health Summary ONLY — never auto-regenerate on chat!
    if (intents.wantsSummary) {
        if (patient.aiSummary) {
            const generatedAt = patient.aiSummaryGeneratedAt
                ? new Date(patient.aiSummaryGeneratedAt)
                : null;
            const daysOld = generatedAt
                ? Math.floor((Date.now() - generatedAt.getTime()) / (1000 * 60 * 60 * 24))
                : null;
            context.aiHealthSummary = {
                available: true,
                generatedAt: generatedAt ? generatedAt.toISOString() : null,
                ageInDays: daysOld,
                isOutdated: daysOld !== null && daysOld > 7,
                summaryText: patient.aiSummary.slice(0, 2000),
            };
        } else {
            context.aiHealthSummary = {
                available: false,
                message: "No AI Health Summary has been generated yet. You can generate one on the AI Health Summary (/ai) page.",
            };
        }
    }

    const tasks = [];

    if (intents.wantsVitals || intents.wantsSummary) {
        tasks.push(
            VitalReading.find({ patient: patientId })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("heartRate spo2 temperature hrvSDNN mode createdAt")
                .lean()
                .then((rows) => {
                    context.recentVitals = rows;
                })
        );
    }

    if (intents.wantsPrescriptions || intents.wantsSummary) {
        tasks.push(
            Prescription.find({ patient: patientId })
                .sort({ createdAt: -1 })
                .limit(5)
                .populate("doctor", "displayName")
                .select("diagnosis medicines createdAt doctor notes")
                .lean()
                .then((rows) => {
                    context.recentPrescriptions = rows.map((r) => ({
                        date: r.createdAt,
                        doctor: r.doctor?.displayName || "Doctor",
                        diagnosis: r.diagnosis,
                        medicines: r.medicines,
                    }));
                })
        );
    }

    if (intents.wantsHistory || intents.wantsSummary) {
        tasks.push(
            DoctorVisit.find({ patient: patientId })
                .sort({ visitDate: -1 })
                .limit(5)
                .populate("doctor", "displayName")
                .select("chiefComplaint symptoms clinicalNotes visitDate followUpDate doctor")
                .lean()
                .then((rows) => {
                    context.recentDoctorVisits = rows.map((v) => ({
                        date: v.visitDate || v.createdAt,
                        doctor: v.doctor?.displayName || "Doctor",
                        chiefComplaint: v.chiefComplaint,
                        symptoms: v.symptoms,
                        clinicalNotes: v.clinicalNotes,
                        followUpDate: v.followUpDate,
                    }));
                })
        );
    }

    if (/alert|emergency|privacy|grant/.test(intents.raw || "")) {
        tasks.push(
            PatientNotification.find({ patient: patientId })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("title accessedByName accessedByRole emergencyReason categoriesShared isRead createdAt")
                .lean()
                .then((alerts) => {
                    context.recentEmergencyAccessAlerts = alerts;
                })
        );
    }

    await Promise.all(tasks);
    return context;
}

/**
 * Retrieves strictly consent-scoped & emergency-policy-scoped patient access data
 * for Doctor / Health Worker / clinical providers.
 */
async function buildClinicalProviderContext(profile, message, intents) {
    const providerId = profile._id;
    const role = profile.role;
    const now = new Date();

    const emergencyPolicy = await getActiveEmergencyPolicy();
    const canUseEmergency =
        Boolean(emergencyPolicy?.enabled) &&
        Array.isArray(emergencyPolicy.allowedRoles) &&
        emergencyPolicy.allowedRoles.includes(role);

    const grants = await AccessGrant.find({
        provider: providerId,
        status: canUseEmergency ? { $in: ["ACTIVE", "EMERGENCY"] } : "ACTIVE",
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
        .populate("patient", "firstName lastName medJarvisId age dateOfBirth gender bloodGroup status allergies medicalHistory medications village district emergencyContact aiSummary aiSummaryGeneratedAt isDeleted")
        .sort({ grantedAt: -1 })
        .limit(10)
        .lean();

    const validGrants = grants.filter((g) => g.patient && !g.patient.isDeleted);

    if (validGrants.length === 0) {
        return {
            authorizedPatientsCount: 0,
            authorizedPatients: [],
            note: "You do not currently have any active consent or active emergency break-glass access grants for any patient.",
        };
    }

    const qLower = message.toLowerCase();
    // Match patients ONLY among those already inside validGrants (prevents IDOR lookup)
    let targetGrants = validGrants.filter((g) => {
        const p = g.patient;
        const full = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase();
        const mjId = (p.medJarvisId || "").toLowerCase();
        return (
            (full.trim() && qLower.includes(full)) ||
            (p.firstName && qLower.includes(p.firstName.toLowerCase())) ||
            (mjId && qLower.includes(mjId))
        );
    });

    // If question asks generally or only 1 patient is consented, provide safe scoped overview
    const listingOnly = targetGrants.length === 0;
    if (listingOnly) {
        targetGrants = validGrants.slice(0, 5);
    }

    const authorizedPatients = [];

    for (const grant of targetGrants) {
        const p = grant.patient;
        const isEmergency = grant.status === "EMERGENCY";
        const emergencyCats = isEmergency ? grant.emergencyCategories || [] : [];
        const scopes = grant.scopes || [];
        const hasScope = (s) => !isEmergency && (scopes.includes("ALL") || scopes.includes(s));

        const entry = {
            accessType: isEmergency ? "EMERGENCY_BREAK_GLASS" : "PATIENT_CONSENT",
            expiresAt: grant.expiresAt,
            permittedCategories: isEmergency ? emergencyCats : scopes,
        };

        if (isEmergency) {
            // Strict Super Admin emergency category filter
            entry.patient =
                emergencyCats.length > 0
                    ? filterPatientRecordForEmergency(p, emergencyCats)
                    : { medJarvisId: p.medJarvisId, status: p.status };

            if (!listingOnly) {
                if (emergencyCats.includes("RECENT_VITALS") && intents.wantsVitals) {
                    entry.recentVitals = await VitalReading.find({ patient: p._id })
                        .sort({ createdAt: -1 })
                        .limit(3)
                        .select("heartRate spo2 temperature createdAt")
                        .lean();
                }
                if (emergencyCats.includes("CURRENT_MEDICATIONS") && intents.wantsPrescriptions) {
                    entry.recentPrescriptions = await Prescription.find({ patient: p._id })
                        .sort({ createdAt: -1 })
                        .limit(3)
                        .select("diagnosis medicines createdAt")
                        .lean();
                }
                if (emergencyCats.includes("RECENT_HISTORY") && intents.wantsHistory) {
                    entry.recentVisits = await DoctorVisit.find({ patient: p._id })
                        .sort({ visitDate: -1 })
                        .limit(3)
                        .select("chiefComplaint clinicalNotes visitDate")
                        .lean();
                }
            }
        } else {
            // Strict Normal Consent Scope Filter
            if (hasScope("PROFILE")) {
                entry.patient = {
                    name: `${p.firstName} ${p.lastName}`.trim(),
                    medJarvisId: p.medJarvisId,
                    gender: p.gender,
                    bloodGroup: p.bloodGroup,
                    village: p.village,
                    status: p.status,
                };
            } else {
                entry.patient = {
                    note: "Profile identity hidden (PROFILE scope not granted by patient)",
                };
            }

            if (hasScope("ALLERGIES")) entry.allergies = p.allergies || [];
            if (hasScope("MEDICAL_HISTORY")) entry.medicalHistory = p.medicalHistory || [];
            if (hasScope("PRESCRIPTIONS") || hasScope("MEDICAL_HISTORY")) {
                entry.recordedMedications = p.medications || [];
            }

            if (!listingOnly) {
                if (hasScope("AI_SUMMARY") && intents.wantsSummary) {
                    entry.aiHealthSummary = p.aiSummary
                        ? {
                              available: true,
                              generatedAt: p.aiSummaryGeneratedAt,
                              summaryText: p.aiSummary.slice(0, 1500),
                          }
                        : { available: false };
                }
                if (hasScope("VITALS") && intents.wantsVitals) {
                    entry.recentVitals = await VitalReading.find({ patient: p._id })
                        .sort({ createdAt: -1 })
                        .limit(3)
                        .select("heartRate spo2 temperature createdAt")
                        .lean();
                }
                if (hasScope("PRESCRIPTIONS") && intents.wantsPrescriptions) {
                    entry.recentPrescriptions = await Prescription.find({ patient: p._id })
                        .sort({ createdAt: -1 })
                        .limit(3)
                        .select("diagnosis medicines createdAt")
                        .lean();
                }
                if (hasScope("VISIT_NOTES") && intents.wantsHistory) {
                    entry.recentVisits = await DoctorVisit.find({ patient: p._id })
                        .sort({ visitDate: -1 })
                        .limit(3)
                        .select("chiefComplaint symptoms clinicalNotes visitDate")
                        .lean();
                }
            }
        }

        authorizedPatients.push(entry);
    }

    return {
        authorizedPatientsCount: validGrants.length,
        authorizedPatients,
        securityNote:
            "If the user asks about any patient or category NOT listed in authorizedPatients above, state clearly that active consent or permitted emergency category access is required.",
    };
}

/**
 * Builds strict role-scoped RAG context + prompt for authenticated users.
 */
export async function buildChatbotContextForUser({ user, message }) {
    const profile = await Profile.findById(user.profileId)
        .select("displayName role employeeId hospital hospitalRef patient")
        .lean();

    if (!profile) {
        throw new Error("Authenticated user profile not found.");
    }

    const role = profile.role;
    const intents = { ...classifyQueryIntents(message), raw: message };
    const knowledgeDocs = retrieveWebsiteKnowledge(message, 3);
    const wantsPersonal = isPersonalDataIntent(intents, message);

    const userHeader = {
        displayName: profile.displayName,
        role,
        hospital: profile.hospital || null,
        employeeId: profile.employeeId || null,
    };

    let roleContext = null;

    if (wantsPersonal) {
        if (role === "Patient") {
            roleContext = await buildPatientSelfContext(profile, intents);
        } else if (role === "Doctor" || role === "Health Worker") {
            roleContext = await buildClinicalProviderContext(profile, message, intents);
        } else if (role === "Hospital Manager") {
            // Hospital Manager gets hospital/staff summary only — NO private patient clinical data unless granted
            const staffFilter = profile.hospitalRef
                ? { hospitalRef: profile.hospitalRef }
                : profile.hospital
                ? { hospital: profile.hospital }
                : { _id: profile._id };
            const staffCount = await Profile.countDocuments({
                ...staffFilter,
                role: { $in: ["Doctor", "Health Worker", "Ambulance Staff"] },
            });
            roleContext = {
                note: "Hospital Managers have operational facility/staff permissions and cannot view individual patient medical records without explicit patient consent.",
                managedStaffCount: staffCount,
            };
        } else if (role === "Ambulance Staff") {
            const activeIncidents = await EmergencyEvent.find({
                status: { $in: ["declared", "active", "alert_sent", "acknowledged"] },
            })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("type severity status transportStatus createdAt")
                .lean();
            const providerAccess = await buildClinicalProviderContext(profile, message, intents);
            roleContext = {
                openEmergencyIncidentsCount: activeIncidents.length,
                openEmergencyIncidents: activeIncidents,
                authorizedPatientAccess: providerAccess,
            };
        } else if (role === "Super Admin") {
            // Super Admin gets aggregate system governance overview — NEVER dump individual patient clinical charts
            const [totalPatients, totalHospitals, emergencyPolicy, recentAuditCount] = await Promise.all([
                Patient.countDocuments({ isDeleted: { $ne: true } }),
                Hospital.countDocuments(),
                getActiveEmergencyPolicy(),
                AuditLog.countDocuments(),
            ]);
            roleContext = {
                governanceSummary: {
                    totalRegisteredPatients: totalPatients,
                    totalHospitals,
                    totalAuditEvents: recentAuditCount,
                    emergencyBreakGlassEnabled: Boolean(emergencyPolicy?.enabled),
                    emergencyAllowedRoles: emergencyPolicy?.allowedRoles || [],
                    emergencyDurationMinutes: emergencyPolicy?.durationMinutes || 60,
                },
                privacyNote:
                    "Aggregate governance summary only. Individual patient clinical charts are kept private unless accessed through audited Patient Summary.",
            };
        }
    }

    return {
        userHeader,
        intents,
        knowledgeDocs,
        roleContext,
    };
}

export function buildPublicKnowledgeContext(message) {
    const intents = classifyQueryIntents(message);
    const knowledgeDocs = retrieveWebsiteKnowledge(message, 3);
    return { intents, knowledgeDocs };
}

