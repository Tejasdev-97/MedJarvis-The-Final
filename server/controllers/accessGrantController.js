import AccessGrant from "../models/AccessGrant.js";
import ConsentPin from "../models/ConsentPin.js";
import Patient from "../models/Patient.js";
import Profile from "../models/Profile.js";
import DoctorVisit from "../models/DoctorVisit.js";
import Prescription from "../models/Prescription.js";
import VitalReading from "../models/VitalReading.js";
import ExternalRecord from "../models/ExternalRecord.js";
import createAuditLog from "../utils/createAuditLog.js";
import { calculateAge } from "../utils/dateUtils.js";
import mongoose from "mongoose";
import { grantEmergencyAccess } from "./emergencyAccessController.js";
import {
    getActiveEmergencyPolicy,
    handleExpiredEmergencyGrant,
} from "../services/emergencyPolicyService.js";

// ============================================================
// Access Grant Controller
//
// Handles the full consent lifecycle:
//   requestAccess         — Provider asks for patient consent
//   approveAccess         — Patient approves
//   denyAccess            — Patient denies
//   revokeAccess          — Patient revokes existing grant
//   useConsentPin         — Physical PIN flow (rural fallback)
//   emergencyAccess       — Break-glass for Ambulance Staff
//   getMyPatients         — Provider: list patients who granted me access
//   getGrantsForPatient   — Patient: see all providers who have access
//   getPendingRequests     — Patient: pending access requests awaiting decision
//   getAccessLedger        — Patient: full history of who accessed their data
// ============================================================

// Allowed provider roles for Patient QR direct consent (Workflow B)
const PROVIDER_QR_ELIGIBLE_ROLES = [
    "Doctor",
    "Hospital Manager",
    "Health Worker",
];

async function resolveVerifiedProviderProfile(providerId) {
    if (!providerId || !mongoose.Types.ObjectId.isValid(providerId)) {
        return { error: "Invalid provider QR code (bad provider ID).", status: 400 };
    }

    const provider = await Profile.findById(providerId)
        .populate("hospitalRef", "name city state")
        .select("displayName role hospital hospitalRef employeeId profileStatus")
        .lean();

    if (!provider) {
        return { error: "Provider account not found.", status: 404 };
    }

    if (provider.profileStatus === "Inactive") {
        return { error: "Provider account is inactive.", status: 403 };
    }

    if (!PROVIDER_QR_ELIGIBLE_ROLES.includes(provider.role)) {
        return {
            error: "Scanned QR does not belong to an eligible healthcare provider.",
            status: 403,
        };
    }

    return {
        provider: {
            _id: provider._id,
            providerId: provider._id,
            displayName: provider.displayName,
            role: provider.role,
            hospital: provider.hospitalRef?.name || provider.hospital || "",
            employeeId: provider.employeeId || "",
        },
    };
}

async function applyExternalRecordAllowlist(scopes, externalRecordIds, patientId) {
    if (!scopes.includes("EXTERNAL_RECORDS")) {
        return { scopes, externalRecordIds: [] };
    }

    if (!Array.isArray(externalRecordIds) || externalRecordIds.length === 0) {
        return {
            scopes: scopes.filter((s) => s !== "EXTERNAL_RECORDS"),
            externalRecordIds: [],
        };
    }

    const validIds = [];
    for (const rawId of externalRecordIds) {
        if (!mongoose.Types.ObjectId.isValid(rawId)) continue;
        const rec = await ExternalRecord.findById(rawId)
            .select("patient isDeleted")
            .lean();
        if (!rec || rec.isDeleted) continue;
        if (rec.patient.toString() !== patientId.toString()) continue;
        validIds.push(rec._id);
    }

    if (validIds.length === 0) {
        return {
            scopes: scopes.filter((s) => s !== "EXTERNAL_RECORDS"),
            externalRecordIds: [],
        };
    }

    return { scopes, externalRecordIds: validIds };
}

// Allowed non-emergency, non-admin data categories for patient consent
export const PATIENT_SELECTABLE_SCOPES = [
    "PROFILE",
    "MEDICAL_HISTORY",
    "PRESCRIPTIONS",
    "VITALS",
    "VISIT_NOTES",
    "MONITORING",
    "ALLERGIES",
    "EXTERNAL_RECORDS",
    "AI_SUMMARY",
];

function sanitizePatientScopes(scopes) {
    if (!Array.isArray(scopes)) {
        return { valid: false, message: "scopes must be a non-empty array." };
    }
    const deduped = [...new Set(scopes.map((s) => String(s || "").trim()).filter(Boolean))];
    if (deduped.length === 0) {
        return { valid: false, message: "At least one valid data category is required." };
    }
    const invalid = deduped.filter((s) => !PATIENT_SELECTABLE_SCOPES.includes(s));
    if (invalid.length > 0) {
        return {
            valid: false,
            message: `Invalid or restricted scope(s): ${invalid.join(", ")}.`,
        };
    }
    return { valid: true, scopes: deduped };
}

// ──────────────────────────────────────────────────────────────
// REQUEST ACCESS
// A provider requests consent from a patient.
// Creates a PENDING AccessGrant; patient must approve via app.
// ──────────────────────────────────────────────────────────────
export const requestAccess = async (req, res) => {
    try {
        const {
            patientId,
            purpose,
            scopes,
            requestMessage,
            durationHours,
        } = req.body;

        if (!patientId || !purpose || !scopes?.length) {
            return res.status(400).json({
                success: false,
                message: "patientId, purpose, and scopes are required.",
            });
        }

        const scopeCheck = sanitizePatientScopes(scopes);
        if (!scopeCheck.valid) {
            return res.status(400).json({
                success: false,
                message: scopeCheck.message,
            });
        }

        const parsedDuration =
            durationHours !== undefined && durationHours !== null && durationHours !== ""
                ? Number(durationHours)
                : null;
        if (parsedDuration !== null && (Number.isNaN(parsedDuration) || parsedDuration < 0 || parsedDuration > 8760)) {
            return res.status(400).json({
                success: false,
                message: "Invalid durationHours value.",
            });
        }

        const patient = await Patient.findById(patientId).lean();
        if (!patient) {
            return res.status(404).json({
                success: false,
                message: "Patient not found.",
            });
        }

        const provider = await Profile.findById(req.user.profileId).lean();

        // Check if an active grant already exists
        const existing = await AccessGrant.findOne({
            patient: patientId,
            provider: req.user.profileId,
            status: { $in: ["ACTIVE", "PENDING"] },
        });

        if (existing) {
            return res.status(400).json({
                success: false,
                message:
                    existing.status === "ACTIVE"
                        ? "You already have active access to this patient."
                        : "You already have a pending access request for this patient.",
            });
        }

        const expiresAt =
            parsedDuration && parsedDuration > 0
                ? new Date(Date.now() + parsedDuration * 60 * 60 * 1000)
                : null;

        const grant = await AccessGrant.create({
            patient: patientId,
            provider: req.user.profileId,
            providerRole: req.user.role,
            facility: provider?.hospital || "",
            purpose: String(purpose).trim(),
            requestedScopes: scopeCheck.scopes,
            scopes: scopeCheck.scopes,
            requestMessage: requestMessage ? String(requestMessage).trim() : "",
            consentMethod: "DOCTOR_REQUEST",
            status: "PENDING",
            expiresAt,
        });

        await createAuditLog({
            user: req.user.accountId,
            patient: patientId,
            action: "CONSENT_REQUEST",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CONSENT_REQUEST",
            accessGrantId: grant._id,
            purpose,
            dataCategories: scopes,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.status(201).json({
            success: true,
            message: "Access request sent. Patient must approve to grant access.",
            data: grant,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// APPROVE ACCESS  (patient only)
// ──────────────────────────────────────────────────────────────
export const approveAccess = async (req, res) => {
    try {
        const { grantId } = req.params;
        const { scopes, durationHours, externalRecordIds } = req.body;

        // Resolve patient from logged-in Patient profile
        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        const grant = await AccessGrant.findById(grantId);

        if (!grant) {
            return res.status(404).json({ success: false, message: "Grant not found." });
        }

        if (grant.patient.toString() !== profile?.patient?.toString()) {
            return res.status(403).json({ success: false, message: "Not your data." });
        }

        if (grant.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: `Grant is already ${grant.status}.`,
            });
        }

        const originalRequested =
            grant.requestedScopes?.length > 0
                ? grant.requestedScopes
                : grant.scopes;

        if (!grant.requestedScopes?.length) {
            grant.requestedScopes = originalRequested;
        }

        // Patient may narrow scopes at approval time, but cannot expand
        // beyond requestedScopes or grant ALL / EMERGENCY_BASIC.
        if (scopes !== undefined) {
            const scopeCheck = sanitizePatientScopes(scopes);
            if (!scopeCheck.valid) {
                return res.status(400).json({
                    success: false,
                    message: scopeCheck.message,
                });
            }

            const unrequested = scopeCheck.scopes.filter(
                (s) => !originalRequested.includes(s)
            );
            if (unrequested.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `Cannot approve unrequested scope(s): ${unrequested.join(", ")}.`,
                });
            }

            grant.scopes = scopeCheck.scopes;
        } else {
            const baseCheck = sanitizePatientScopes(originalRequested);
            if (!baseCheck.valid) {
                return res.status(400).json({
                    success: false,
                    message: baseCheck.message,
                });
            }
            grant.scopes = baseCheck.scopes;
        }

        if (durationHours) {
            const parsedHours = Number(durationHours);
            if (!Number.isNaN(parsedHours) && parsedHours > 0 && parsedHours <= 8760) {
                grant.expiresAt = new Date(
                    Date.now() + parsedHours * 60 * 60 * 1000
                );
            }
        }

        const allowlistResult = await applyExternalRecordAllowlist(
            grant.scopes,
            externalRecordIds,
            profile.patient
        );
        grant.scopes = allowlistResult.scopes;
        grant.externalRecordIds = allowlistResult.externalRecordIds;

        if (!grant.scopes.length) {
            return res.status(400).json({
                success: false,
                message: "At least one valid permission or document must be selected to approve access.",
            });
        }

        grant.status = "ACTIVE";
        grant.grantedAt = new Date();
        grant.consentMethod = "DOCTOR_REQUEST";

        await grant.save();

        await createAuditLog({
            user: req.user.accountId,
            patient: grant.patient,
            action: "CONSENT_GRANTED",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CONSENT_GRANTED",
            accessGrantId: grant._id,
            dataCategories: grant.scopes,
            details: grant.externalRecordIds?.length
                ? `External record IDs approved: ${grant.externalRecordIds.join(", ")}`
                : "",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.json({
            success: true,
            message: "Access granted successfully.",
            data: grant,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// DENY ACCESS  (patient only)
// ──────────────────────────────────────────────────────────────
export const denyAccess = async (req, res) => {
    try {
        const { grantId } = req.params;

        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        const grant = await AccessGrant.findById(grantId);

        if (!grant) {
            return res.status(404).json({ success: false, message: "Grant not found." });
        }

        if (grant.patient.toString() !== profile?.patient?.toString()) {
            return res.status(403).json({ success: false, message: "Not your data." });
        }

        grant.status = "DENIED";
        await grant.save();

        await createAuditLog({
            user: req.user.accountId,
            patient: grant.patient,
            action: "CONSENT_DENIED",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CONSENT_DENIED",
            accessGrantId: grant._id,
            result: "DENIED",
            ipAddress: req.ip || "",
        });

        res.json({ success: true, message: "Access request denied." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// REVOKE ACCESS  (patient only)
// Patient revokes a previously active grant.
// ──────────────────────────────────────────────────────────────
export const revokeAccess = async (req, res) => {
    try {
        const { grantId } = req.params;

        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        const grant = await AccessGrant.findById(grantId);

        if (!grant) {
            return res.status(404).json({ success: false, message: "Grant not found." });
        }

        if (grant.patient.toString() !== profile?.patient?.toString()) {
            return res.status(403).json({ success: false, message: "Not your data." });
        }

        if (!["ACTIVE", "EMERGENCY"].includes(grant.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot revoke a ${grant.status} grant.`,
            });
        }

        if (grant.expiresAt && new Date(grant.expiresAt) <= new Date()) {
            grant.status = "EXPIRED";
            if (grant.isEmergency && !grant.expiredRecordedAt) {
                grant.expiredRecordedAt = new Date();
            }
            await grant.save();
            return res.status(400).json({
                success: false,
                message: "This access grant has already expired.",
            });
        }

        grant.status = "REVOKED";
        grant.revokedAt = new Date();
        await grant.save();

        await createAuditLog({
            user: req.user.accountId,
            patient: grant.patient,
            action: grant.isEmergency ? "EMERGENCY_ACCESS_REVOKED" : "CONSENT_REVOKED",
            details: grant.isEmergency
                ? "Patient revoked emergency break-glass access."
                : "",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CONSENT_REVOKED",
            accessGrantId: grant._id,
            consentMethod: grant.consentMethod || "",
            isEmergency: Boolean(grant.isEmergency),
            emergencyReason: grant.emergencyReason || "",
            dataCategories:
                grant.emergencyCategories?.length > 0
                    ? grant.emergencyCategories
                    : grant.scopes || [],
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.json({ success: true, message: "Access revoked successfully." });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// USE CONSENT PIN  (provider + physical PIN)
// Rural fallback. Provider enters PIN given by patient.
// Creates an ACTIVE grant with limited scope + short duration.
// ──────────────────────────────────────────────────────────────
export const useConsentPin = async (req, res) => {
    try {
        const {
            patientId,
            pin,
            purpose,
            scopes,
            durationHours = 4,
        } = req.body;

        if (!patientId || !pin || !purpose) {
            return res.status(400).json({
                success: false,
                message: "patientId, pin, and purpose are required.",
            });
        }

        const patient = await Patient.findById(patientId).lean();
        if (!patient) {
            return res.status(404).json({ success: false, message: "Patient not found." });
        }

        const consentPin = await ConsentPin.findOne({ patient: patientId });

        if (!consentPin || !consentPin.isActive) {
            return res.status(403).json({
                success: false,
                message: "Consent PIN not set up for this patient.",
            });
        }

        let verified = false;
        try {
            verified = await consentPin.verifyPin(pin);
        } catch (err) {
            await createAuditLog({
                user: req.user.accountId,
                patient: patientId,
                action: "CONSENT_PIN_FAILED",
                profile: req.user.profileId,
                role: req.user.role,
                actionCategory: "CONSENT_PIN_FAILED",
                result: "DENIED",
                details: err.message,
                ipAddress: req.ip || "",
            });

            return res.status(403).json({ success: false, message: err.message });
        }

        if (!verified) {
            return res.status(403).json({
                success: false,
                message: "Incorrect consent PIN.",
            });
        }

        const provider = await Profile.findById(req.user.profileId).lean();

        const expiresAt = new Date(
            Date.now() + durationHours * 60 * 60 * 1000
        );

        const allowedScopes = scopes?.length
            ? scopes
            : ["PROFILE", "EMERGENCY_BASIC"];

        const grant = await AccessGrant.create({
            patient: patientId,
            provider: req.user.profileId,
            providerRole: req.user.role,
            facility: provider?.hospital || "",
            purpose,
            scopes: allowedScopes,
            consentMethod: "CONSENT_PIN",
            status: "ACTIVE",
            grantedAt: new Date(),
            expiresAt,
            consentPinUsed: true,
        });

        await createAuditLog({
            user: req.user.accountId,
            patient: patientId,
            action: "CONSENT_PIN_USED",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CONSENT_PIN_USED",
            accessGrantId: grant._id,
            consentMethod: "CONSENT_PIN",
            purpose,
            dataCategories: allowedScopes,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.status(201).json({
            success: true,
            message: "Consent PIN verified. Access granted.",
            data: grant,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// EMERGENCY BREAK-GLASS ACCESS
// Delegates to policy-enforced grantEmergencyAccess controller.
// ──────────────────────────────────────────────────────────────
export const emergencyAccess = grantEmergencyAccess;

// ──────────────────────────────────────────────────────────────
// GET MY PATIENTS  (provider)
// Returns all patients with a legitimate care relationship to this provider.
// Includes real-time isConsented and hasActiveAccess flags so that unconsented
// historical relationship patients require fresh access requests.
// ──────────────────────────────────────────────────────────────
export const getMyPatients = async (req, res) => {
    try {
        const providerProfileId = req.user.profileId;
        const now = new Date();
        const { search } = req.query;

        // Super Admin handling: full directory
        if (req.user.role === "Super Admin") {
            const filter = { isDeleted: { $ne: true } };
            if (search) {
                const q = search.trim();
                filter.$or = [
                    { medJarvisId: q },
                    { phone: q },
                    { firstName: new RegExp(q, "i") },
                    { lastName: new RegExp(q, "i") },
                ];
            }

            const patients = await Patient.find(filter)
                .select("firstName lastName medJarvisId dateOfBirth age gender phone bloodGroup createdAt")
                .sort({ createdAt: -1 })
                .lean();

            const data = patients.map((p) => ({
                ...p,
                age: p.dateOfBirth ? calculateAge(p.dateOfBirth) : null,
                isConsented: true,
                hasActiveAccess: true,
                grantId: "SUPER_ADMIN",
                scopes: ["ALL"],
                grantedAt: p.createdAt,
                expiresAt: null,
                purpose: "Super Admin Access",
            }));

            return res.json({ success: true, count: data.length, data });
        }

        // 1. Fetch active grants map for provider (normal ACTIVE + enabled EMERGENCY)
        const emergencyPolicy = await getActiveEmergencyPolicy();
        const canUseEmergency =
            Boolean(emergencyPolicy?.enabled) &&
            Array.isArray(emergencyPolicy.allowedRoles) &&
            emergencyPolicy.allowedRoles.includes(req.user.role);

        const activeGrants = await AccessGrant.find({
            provider: providerProfileId,
            status: canUseEmergency ? { $in: ["ACTIVE", "EMERGENCY"] } : "ACTIVE",
            $or: [
                { expiresAt: null },
                { expiresAt: { $gt: now } },
            ],
        })
            .sort({ grantedAt: -1 })
            .lean();

        const activeGrantsMap = new Map();
        activeGrants.forEach((g) => {
            const pId = g.patient?.toString();
            if (pId && !activeGrantsMap.has(pId)) {
                activeGrantsMap.set(pId, g);
            }
        });

        // 2. Fetch all distinct patient IDs linked by legitimate care relationships
        const [grantPatientIds, createdPatients, visitPatients, rxPatients, vitalPatients] = await Promise.all([
            AccessGrant.distinct("patient", { provider: providerProfileId }),
            Patient.distinct("_id", {
                $or: [{ createdBy: providerProfileId }, { importedBy: providerProfileId }],
                isDeleted: { $ne: true },
            }),
            DoctorVisit.distinct("patient", { doctor: providerProfileId }),
            Prescription.distinct("patient", { doctor: providerProfileId }),
            VitalReading.distinct("patient", { recordedByProfile: providerProfileId }),
        ]);

        const relatedIdsRaw = [
            ...grantPatientIds,
            ...createdPatients,
            ...visitPatients,
            ...rxPatients,
            ...vitalPatients,
        ].filter(Boolean);

        const relatedSet = new Set(relatedIdsRaw.map((id) => id.toString()));

        if (relatedSet.size === 0) {
            return res.json({ success: true, count: 0, data: [] });
        }

        // 3. Query patients strictly constrained to relatedSet (anti-enumeration)
        const queryFilter = {
            _id: { $in: Array.from(relatedSet) },
            isDeleted: { $ne: true },
        };

        if (search) {
            const q = search.trim();
            queryFilter.$or = [
                { medJarvisId: q },
                { phone: q },
                { firstName: new RegExp(q, "i") },
                { lastName: new RegExp(q, "i") },
            ];
        }

        const patients = await Patient.find(queryFilter)
            .select("firstName lastName medJarvisId dateOfBirth age gender phone bloodGroup createdAt")
            .sort({ createdAt: -1 })
            .lean();

        // 4. Map patients with real-time access status
        const data = patients.map((patient) => {
            const activeGrant = activeGrantsMap.get(patient._id.toString());
            const hasActiveAccess = Boolean(activeGrant);
            return {
                ...patient,
                age: patient.dateOfBirth ? calculateAge(patient.dateOfBirth) : null,
                isConsented: hasActiveAccess,
                hasActiveAccess: hasActiveAccess,
                isEmergency: Boolean(activeGrant?.isEmergency && activeGrant?.status === "EMERGENCY"),
                grantId: activeGrant ? activeGrant._id : null,
                scopes: activeGrant ? activeGrant.scopes : [],
                emergencyCategories: activeGrant?.emergencyCategories || [],
                grantedAt: activeGrant ? activeGrant.grantedAt : null,
                expiresAt: activeGrant ? activeGrant.expiresAt : null,
                purpose: activeGrant ? activeGrant.purpose : "",
            };
        });

        return res.json({ success: true, count: data.length, data });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET GRANTS FOR PATIENT  (patient — their privacy dashboard)
// Returns who currently has access and what scope.
// ──────────────────────────────────────────────────────────────
export const getGrantsForPatient = async (req, res) => {
    try {
        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not linked.",
            });
        }

        const now = new Date();

        const grants = await AccessGrant.find({
            patient: profile.patient,
            status: { $in: ["ACTIVE", "EMERGENCY", "PENDING"] },
            $or: [
                { expiresAt: null },
                { expiresAt: { $gt: now } },
            ],
        })
            .populate({
                path: "provider",
                select: "displayName role hospital employeeId",
            })
            .sort({ requestedAt: -1 })
            .lean();

        res.json({ success: true, data: grants });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET PENDING REQUESTS  (patient — requests awaiting approval)
// ──────────────────────────────────────────────────────────────
export const getPendingRequests = async (req, res) => {
    try {
        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not linked.",
            });
        }

        const grants = await AccessGrant.find({
            patient: profile.patient,
            status: "PENDING",
        })
            .populate({
                path: "provider",
                select: "displayName role hospital employeeId",
            })
            .sort({ requestedAt: -1 })
            .lean();

        res.json({ success: true, data: grants });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET ACCESS LEDGER  (patient)
// Full audit history of who accessed their data.
// ──────────────────────────────────────────────────────────────
export const getAccessLedger = async (req, res) => {
    try {
        const AuditLog = (await import("../models/AuditLog.js")).default;

        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not linked.",
            });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 25;

        const logs = await AuditLog.find({ patient: profile.patient })
            .populate({
                path: "profile",
                select: "displayName role hospital",
            })
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();

        const total = await AuditLog.countDocuments({
            patient: profile.patient,
        });

        res.json({
            success: true,
            data: logs,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// SETUP CONSENT PIN  (patient only)
// Patient creates or rotates their physical consent PIN.
// Returns the plain PIN ONCE — never stored in plaintext.
// ──────────────────────────────────────────────────────────────
export const setupConsentPin = async (req, res) => {
    try {
        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not linked.",
            });
        }

        const { pin, pinHash } = await ConsentPin.generatePin();

        await ConsentPin.findOneAndUpdate(
            { patient: profile.patient },
            {
                patient: profile.patient,
                pinHash,
                isActive: true,
                failedAttempts: 0,
                lastFailedAt: null,
                lockedUntil: null,
                rotatedAt: new Date(),
            },
            { upsert: true, new: true }
        );

        await createAuditLog({
            user: req.user.accountId,
            patient: profile.patient,
            action: "CONSENT_PIN_SETUP",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "OTHER",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        // Return plain PIN only this one time
        res.json({
            success: true,
            message:
                "Consent PIN set. Save this PIN — it will not be shown again.",
            pin,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET EXTERNAL RECORDS FOR GRANT  (Patient only)
//
// Called by the Privacy Center when a patient is about to
// approve a PENDING grant that includes EXTERNAL_RECORDS scope.
// Returns all of the patient's own non-deleted external records
// so they can choose which documents to share.
//
// Route: GET /api/access-grants/:grantId/external-records
// ──────────────────────────────────────────────────────────────
export const getExternalRecordsForGrant = async (req, res) => {
    try {
        const { grantId } = req.params;

        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not linked.",
            });
        }

        const grant = await AccessGrant.findById(grantId).lean();

        if (!grant) {
            return res.status(404).json({ success: false, message: "Grant not found." });
        }

        // Safety checks: grant must belong to this patient and be PENDING
        if (grant.patient.toString() !== profile.patient.toString()) {
            return res.status(403).json({ success: false, message: "Not your data." });
        }

        if (grant.status !== "PENDING") {
            return res.status(400).json({
                success: false,
                message: `Grant is ${grant.status}, not PENDING.`,
            });
        }

        // Return all of this patient's non-deleted records for selection
        const records = await ExternalRecord.find({
            patient: profile.patient,
            isDeleted: false,
        })
            .select("title recordType facilityName recordDate isVerified documentMimeType fileSize originalFileName")
            .sort({ recordDate: -1 })
            .lean();

        res.json({ success: true, data: records });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// WORKFLOW B: RESOLVE PROVIDER FOR QR  (Patient only)
// Verifies scanned QR providerId against active DB Profile.
// Route: GET /api/access-grants/provider/:providerId
// ──────────────────────────────────────────────────────────────
export const resolveProviderForQr = async (req, res) => {
    try {
        const result = await resolveVerifiedProviderProfile(req.params.providerId);
        if (result.error) {
            return res.status(result.status).json({
                success: false,
                message: result.error,
            });
        }
        return res.json({
            success: true,
            data: result.provider,
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// WORKFLOW B: GRANT ACCESS VIA PROVIDER QR  (Patient only)
// Patient scans Doctor / Hospital Manager QR and confirms consent.
// Patient identity comes strictly from JWT profile; provider details
// come strictly from DB verification.
// Route: POST /api/access-grants/grant-via-qr
// ──────────────────────────────────────────────────────────────
export const grantViaProviderQr = async (req, res) => {
    try {
        const {
            providerId,
            purpose = "In-person medical consultation",
            scopes,
            durationHours = 24,
            externalRecordIds = [],
        } = req.body;

        // 1. Resolve patient from authenticated JWT profile only
        const patientProfile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!patientProfile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile is not linked to a patient record.",
            });
        }
        const patientId = patientProfile.patient;

        // 2. Verify provider strictly against DB Profile
        const providerCheck = await resolveVerifiedProviderProfile(providerId);
        if (providerCheck.error) {
            return res.status(providerCheck.status).json({
                success: false,
                message: providerCheck.error,
            });
        }
        const verifiedProvider = providerCheck.provider;

        // 3. Validate scopes (reject empty, invalid, ALL, EMERGENCY_BASIC)
        const scopeCheck = sanitizePatientScopes(scopes);
        if (!scopeCheck.valid) {
            return res.status(400).json({
                success: false,
                message: scopeCheck.message,
            });
        }

        // 4. Validate durationHours
        const parsedDuration = Number(durationHours);
        if (
            Number.isNaN(parsedDuration) ||
            parsedDuration <= 0 ||
            parsedDuration > 8760
        ) {
            return res.status(400).json({
                success: false,
                message: "durationHours must be between 1 and 8760 hours.",
            });
        }

        // 5. Mark any expired active grants as EXPIRED, then prevent duplicates
        const now = new Date();
        await AccessGrant.updateMany(
            {
                patient: patientId,
                provider: verifiedProvider._id,
                status: "ACTIVE",
                expiresAt: { $ne: null, $lte: now },
            },
            { $set: { status: "EXPIRED" } }
        );

        const existingActive = await AccessGrant.findOne({
            patient: patientId,
            provider: verifiedProvider._id,
            status: "ACTIVE",
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        }).lean();

        if (existingActive) {
            return res.status(409).json({
                success: false,
                message:
                    "This provider already has active access to your records. Revoke it first if you wish to change permissions.",
            });
        }

        // 6. Apply optional external-record allowlist if EXTERNAL_RECORDS selected
        const allowlistResult = await applyExternalRecordAllowlist(
            scopeCheck.scopes,
            externalRecordIds,
            patientId
        );

        if (!allowlistResult.scopes.length) {
            return res.status(400).json({
                success: false,
                message:
                    "Select at least one data category (or select external documents when sharing External Records).",
            });
        }

        const cleanPurpose = String(purpose || "").trim() || "In-person medical consultation";
        const expiresAt = new Date(Date.now() + parsedDuration * 60 * 60 * 1000);

        const grant = await AccessGrant.create({
            patient: patientId,
            provider: verifiedProvider._id,
            providerRole: verifiedProvider.role,
            facility: verifiedProvider.hospital,
            purpose: cleanPurpose,
            requestedScopes: allowlistResult.scopes,
            scopes: allowlistResult.scopes,
            externalRecordIds: allowlistResult.externalRecordIds,
            consentMethod: "PATIENT_QR",
            status: "ACTIVE",
            grantedAt: now,
            expiresAt,
        });

        await createAuditLog({
            user: req.user.accountId,
            patient: patientId,
            action: "CONSENT_GRANTED",
            profile: req.user.profileId,
            role: req.user.role,
            facility: verifiedProvider.hospital,
            actionCategory: "CONSENT_GRANTED",
            accessGrantId: grant._id,
            consentMethod: "PATIENT_QR",
            purpose: cleanPurpose,
            dataCategories: grant.scopes,
            details: `Patient-initiated QR consent granted to ${verifiedProvider.displayName} (${verifiedProvider.role})`,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        return res.status(201).json({
            success: true,
            message: `Access granted to ${verifiedProvider.displayName}.`,
            data: grant,
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET PATIENT ACCESS STATUS FOR LOGGED-IN PROVIDER
// Returns non-clinical permission status (granted scopes, expiry,
// pending request state) so PatientSummaryPage can render only the
// approved clinical categories even when PROFILE is deselected.
// Route: GET /api/access-grants/patient-status/:patientId
// ──────────────────────────────────────────────────────────────
export const getPatientAccessStatus = async (req, res) => {
    try {
        const { patientId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(patientId)) {
            return res.status(400).json({ success: false, message: "Invalid patient ID." });
        }

        if (req.user.role === "Super Admin") {
            return res.json({
                success: true,
                data: {
                    hasActiveAccess: true,
                    status: "ACTIVE",
                    grantId: "SUPER_ADMIN",
                    scopes: ["ALL"],
                    requestedScopes: ["ALL"],
                    consentMethod: "SUPER_ADMIN",
                    hasPendingRequest: false,
                },
            });
        }

        const now = new Date();
        const activeGrant = await AccessGrant.findOne({
            patient: patientId,
            provider: req.user.profileId,
            status: "ACTIVE",
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
        })
            .sort({ grantedAt: -1 })
            .lean();

        if (activeGrant) {
            return res.json({
                success: true,
                data: {
                    hasActiveAccess: true,
                    status: "ACTIVE",
                    grantId: activeGrant._id,
                    scopes: activeGrant.scopes || [],
                    requestedScopes: activeGrant.requestedScopes || activeGrant.scopes || [],
                    consentMethod: activeGrant.consentMethod,
                    grantedAt: activeGrant.grantedAt,
                    expiresAt: activeGrant.expiresAt,
                    externalRecordIds: activeGrant.externalRecordIds || [],
                    hasPendingRequest: false,
                },
            });
        }

        const emergencyGrant = await AccessGrant.findOne({
            patient: patientId,
            provider: req.user.profileId,
            status: "EMERGENCY",
            isEmergency: true,
        })
            .sort({ requestedAt: -1 });

        if (emergencyGrant) {
            if (emergencyGrant.expiresAt && new Date(emergencyGrant.expiresAt) <= now) {
                await handleExpiredEmergencyGrant(emergencyGrant, {
                    accountId: req.user.accountId,
                    profileId: req.user.profileId,
                    role: req.user.role,
                    ip: req.ip || "",
                });
            } else {
                const policy = await getActiveEmergencyPolicy();
                if (policy?.enabled && policy.allowedRoles?.includes(req.user.role)) {
                    return res.json({
                        success: true,
                        data: {
                            hasActiveAccess: true,
                            status: "EMERGENCY",
                            grantId: emergencyGrant._id,
                            scopes: emergencyGrant.scopes || ["EMERGENCY_BASIC"],
                            emergencyCategories: emergencyGrant.emergencyCategories || [],
                            emergencyReason: emergencyGrant.emergencyReason || "",
                            requestedScopes: emergencyGrant.requestedScopes || emergencyGrant.scopes,
                            consentMethod: emergencyGrant.consentMethod,
                            grantedAt: emergencyGrant.grantedAt,
                            expiresAt: emergencyGrant.expiresAt,
                            hasPendingRequest: false,
                        },
                    });
                }
            }
        }

        const pendingGrant = await AccessGrant.findOne({
            patient: patientId,
            provider: req.user.profileId,
            status: "PENDING",
        })
            .sort({ requestedAt: -1 })
            .lean();

        return res.json({
            success: true,
            data: {
                hasActiveAccess: false,
                status: pendingGrant ? "PENDING" : "NONE",
                grantId: null,
                scopes: [],
                requestedScopes: pendingGrant?.requestedScopes || pendingGrant?.scopes || [],
                hasPendingRequest: Boolean(pendingGrant),
                pendingGrantId: pendingGrant?._id || null,
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
