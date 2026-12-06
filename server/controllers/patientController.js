import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Profile from "../models/Profile.js";
import Patient from "../models/Patient.js";
import AccessGrant from "../models/AccessGrant.js";
import DoctorVisit from "../models/DoctorVisit.js";
import Prescription from "../models/Prescription.js";
import VitalReading from "../models/VitalReading.js";
import generateMedJarvisId from "../utils/generateMedJarvisId.js";
import createAuditLog from "../utils/createAuditLog.js";
import { calculateAge, parseAndValidateDOB } from "../utils/dateUtils.js";
import {
    normalizePhone,
    normalizeGender,
    normalizeBloodGroup,
} from "../utils/patientValidationUtils.js";
import {
    filterPatientRecordForEmergency,
    getActiveEmergencyPolicy,
} from "../services/emergencyPolicyService.js";

// ============================================================
// Create Patient
// Only Health Workers, Hospital Managers, Super Admin can register.
// ============================================================
export const createPatient = async (req, res) => {
    let createdPatient = null;
    try {
        const {
            phone,
            firstName,
            lastName,
        } = req.body;

        const phoneNorm = normalizePhone(phone);
        if (!phoneNorm.isValid) {
            return res.status(400).json({
                success: false,
                message: phoneNorm.error || "A valid 10-digit phone number is required.",
            });
        }
        const cleanPhone = phoneNorm.normalized;

        // Rule C: Duplicate check MUST be based on whether a Patient record or Patient Profile already exists.
        const existingPatientRecord = await Patient.findOne({ phone: cleanPhone });
        if (existingPatientRecord) {
            return res.status(400).json({
                success: false,
                message: "This phone number is already registered with another patient account.",
            });
        }

        // Rule B & E: Resolve existing User account or create a new User account if none exists.
        let userAccount = await User.findOne({ phone: cleanPhone });

        if (userAccount) {
            // Secondary check: verify if a Patient Profile already exists for this User account
            const existingPatientProfile = await Profile.findOne({
                account: userAccount._id,
                role: "Patient",
            });

            if (existingPatientProfile) {
                return res.status(400).json({
                    success: false,
                    message: "This phone number is already registered with another patient account.",
                });
            }
        } else {
            // Rule D: Create new User account using existing default onboarding PIN ("1234")
            const hashedPin = await bcrypt.hash("1234", 10);
            userAccount = await User.create({
                phone: cleanPhone,
                pin: hashedPin,
            });
        }

        // Process DOB & Age (DOB is single source of truth; age is strictly calculated from DOB)
        const { dateOfBirth } = req.body;
        let parsedDOB = null;
        let computedAge = null;

        if (dateOfBirth) {
            const dobVal = parseAndValidateDOB(dateOfBirth);
            if (!dobVal.isValid) {
                return res.status(400).json({
                    success: false,
                    message: dobVal.error || "Invalid Date of Birth.",
                });
            }
            parsedDOB = dobVal.date;
            computedAge = calculateAge(parsedDOB);
        }

        // Generate stable MedJarvis Patient ID (Preserving generateMedJarvisId utility)
        const medJarvisId = await generateMedJarvisId();

        // Create Patient document (Rule F: emergencyContact can be shared across multiple patients)
        createdPatient = await Patient.create({
            ...req.body,
            phone: cleanPhone,
            medJarvisId,
            dateOfBirth: parsedDOB,
            age: computedAge,
            createdBy: req.user.profileId,
        });

        // Create Patient Profile linked to the User account (reusing existing userAccount._id)
        const profile = await Profile.create({
            account: userAccount._id,
            role: "Patient",
            displayName: `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim(),
            patient: createdPatient._id,
            isDefault: false,
        });

        // Audit Log entry
        await createAuditLog({
            user: req.user.accountId,
            patient: createdPatient._id,
            action: "CREATE_PATIENT",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "CREATE_PATIENT",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        return res.status(201).json({
            success: true,
            message: "Patient Registered Successfully.",
            data: {
                patient: createdPatient,
                account: userAccount,
                profile,
            },
        });

    } catch (error) {
        // Rollback orphaned Patient record if Profile creation or audit logging fails
        if (createdPatient && createdPatient._id) {
            try {
                await Patient.findByIdAndDelete(createdPatient._id);
            } catch (cleanupErr) {
                console.warn("Failed to cleanup patient after failed profile creation:", cleanupErr.message);
            }
        }

        // Handle MongoDB E11000 duplicate key error safely
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "This phone number is already registered with another patient account.",
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message || "Server error during patient registration.",
        });
    }
};

// ============================================================
// Get All Patients
//
// SECURITY: Staff can only list patients they have an active
// consent grant for (MY PATIENTS).
//
// Super Admin gets the full list (limited fields only).
//
// ============================================================
// Get All Patients
//
// SECURITY: Non-Admin staff can list patients with whom they have
// a legitimate care relationship (historical or active access, visits,
// creation, prescriptions, vitals). Includes real-time isConsented
// and hasActiveAccess flags so that medical-data actions remain gated.
// ============================================================
export const getPatients = async (req, res) => {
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
                .select("firstName lastName medJarvisId phone age gender bloodGroup village emergencyContact address dateOfBirth status createdAt")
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

            return res.status(200).json({
                success: true,
                count: data.length,
                data,
            });
        }

        // 1. Fetch active grants map for provider (normal ACTIVE + policy-permitted EMERGENCY)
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
            return res.status(200).json({
                success: true,
                count: 0,
                data: [],
            });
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
            .select("firstName lastName medJarvisId phone age gender bloodGroup village emergencyContact address dateOfBirth status createdAt")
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

        return res.status(200).json({
            success: true,
            count: data.length,
            data,
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Get Single Patient
//
// The requirePatientAccess middleware must already have passed
// before this function is reached for staff users.
// For patient self-access the middleware allows it directly.
// ============================================================
export const getPatient = async (req, res) => {
    try {
        const patient = await Patient.findById(req.params.id);

        if (!patient) {
            return res.status(404).json({
                success: false,
                message: "Patient Not Found",
            });
        }

        await createAuditLog({
            user: req.user.accountId,
            patient: patient._id,
            action: "VIEW_PATIENT_PROFILE",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "VIEW_PATIENT_PROFILE",
            accessGrantId: req.accessGrant?._id || null,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        // Enforce scope-level field filtering for granted / emergency staff access
        let responseData = patient.toObject ? patient.toObject() : { ...patient };

        if (req.accessType === "EMERGENCY") {
            const emergencyCats =
                Array.isArray(req.emergencyCategories) && req.emergencyCategories.length > 0
                    ? req.emergencyCategories
                    : req.accessGrant?.emergencyCategories || [];
            if (emergencyCats.length > 0) {
                responseData = filterPatientRecordForEmergency(responseData, emergencyCats);
            } else {
                // Backward-compatible scope fallback
                const grantedScopes = req.accessScopes || req.accessGrant?.scopes || [];
                if (!grantedScopes.includes("MEDICAL_HISTORY")) delete responseData.medicalHistory;
                if (!grantedScopes.includes("ALLERGIES")) delete responseData.allergies;
                if (!grantedScopes.includes("PRESCRIPTIONS")) delete responseData.medications;
                delete responseData.aiSummary;
                delete responseData.aiSummaryGeneratedAt;
            }
        } else if (req.accessType === "GRANTED") {
            const grantedScopes = req.accessScopes || req.accessGrant?.scopes || [];
            const allowAll = grantedScopes.includes("ALL");

            if (!allowAll) {
                if (!grantedScopes.includes("MEDICAL_HISTORY")) {
                    delete responseData.medicalHistory;
                }
                if (!grantedScopes.includes("ALLERGIES")) {
                    delete responseData.allergies;
                }
                if (
                    !grantedScopes.includes("PRESCRIPTIONS") &&
                    !grantedScopes.includes("MEDICAL_HISTORY")
                ) {
                    delete responseData.medications;
                }
                if (!grantedScopes.includes("AI_SUMMARY")) {
                    delete responseData.aiSummary;
                    delete responseData.aiSummaryGeneratedAt;
                }
            }
        }

        res.status(200).json({
            success: true,
            data: responseData,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Update Patient
// Only Super Admin, Hospital Manager, and Health Worker.
// Hospital Manager and Health Worker are scoped to their assigned hospital/care relationships.
// ============================================================
export const updatePatient = async (req, res) => {
    try {
        const { role, profileId, accountId } = req.user || {};

        // 1. Role verification (Super Admin, Hospital Manager, Health Worker allowed)
        if (!["Super Admin", "Hospital Manager", "Health Worker"].includes(role)) {
            return res.status(403).json({
                success: false,
                message: `${role || "User"}s are not authorized to edit patient records.`,
            });
        }

        const patientId = req.params.id;
        const existingPatient = await Patient.findById(patientId);

        if (!existingPatient || existingPatient.isDeleted) {
            return res.status(404).json({
                success: false,
                message: "Patient Not Found",
            });
        }

        // 2. Hospital / Scope validation for non-Super-Admin roles
        if (role !== "Super Admin") {
            const requesterProfile = await Profile.findById(profileId).lean();
            let isAuthorizedScope = false;

            if (requesterProfile?.hospitalRef) {
                // Find all staff profiles assigned to the same hospital
                const sameHospitalProfiles = await Profile.find({
                    hospitalRef: requesterProfile.hospitalRef,
                }).distinct("_id");

                const hospitalProfileIds = sameHospitalProfiles.map((id) => id.toString());

                const patientCreatedBy = existingPatient.createdBy?.toString();
                const patientImportedBy = existingPatient.importedBy?.toString();

                if (
                    (patientCreatedBy && hospitalProfileIds.includes(patientCreatedBy)) ||
                    (patientImportedBy && hospitalProfileIds.includes(patientImportedBy)) ||
                    patientCreatedBy === profileId?.toString() ||
                    patientImportedBy === profileId?.toString()
                ) {
                    isAuthorizedScope = true;
                } else {
                    // Check if there is an active/past care relationship or access grant with hospital staff
                    const [hasGrant, hasVisit, hasRx, hasVital] = await Promise.all([
                        AccessGrant.exists({ patient: patientId, provider: { $in: hospitalProfileIds } }),
                        DoctorVisit.exists({ patient: patientId, doctor: { $in: hospitalProfileIds } }),
                        Prescription.exists({ patient: patientId, doctor: { $in: hospitalProfileIds } }),
                        VitalReading.exists({ patient: patientId, recordedByProfile: { $in: hospitalProfileIds } }),
                    ]);

                    if (hasGrant || hasVisit || hasRx || hasVital) {
                        isAuthorizedScope = true;
                    }
                }
            } else {
                // Requester profile has no direct hospitalRef link: verify direct creation or care relationship
                const patientCreatedBy = existingPatient.createdBy?.toString();
                const patientImportedBy = existingPatient.importedBy?.toString();

                if (
                    patientCreatedBy === profileId?.toString() ||
                    patientImportedBy === profileId?.toString()
                ) {
                    isAuthorizedScope = true;
                } else {
                    const [hasGrant, hasVisit, hasRx, hasVital] = await Promise.all([
                        AccessGrant.exists({ patient: patientId, provider: profileId }),
                        DoctorVisit.exists({ patient: patientId, doctor: profileId }),
                        Prescription.exists({ patient: patientId, doctor: profileId }),
                        VitalReading.exists({ patient: patientId, recordedByProfile: profileId }),
                    ]);

                    if (hasGrant || hasVisit || hasRx || hasVital) {
                        isAuthorizedScope = true;
                    }
                }
            }

            if (!isAuthorizedScope) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Patient is outside your assigned hospital scope.",
                });
            }
        }

        // 3. Extract and validate permitted editable fields
        const {
            firstName,
            lastName,
            phone,
            dateOfBirth,
            age,
            gender,
            bloodGroup,
            village,
            address,
            emergencyContact,
        } = req.body || {};

        const cleanFirstName = String(firstName || "").trim();
        if (!cleanFirstName) {
            return res.status(400).json({
                success: false,
                message: "First name is required.",
            });
        }

        const cleanLastName = String(lastName || "").trim();

        const phoneNorm = normalizePhone(phone);
        if (!phoneNorm.isValid) {
            return res.status(400).json({
                success: false,
                message: phoneNorm.error || "A valid 10-digit phone number is required.",
            });
        }
        const cleanPhone = phoneNorm.normalized;

        // Handle phone uniqueness if phone number is being changed
        if (cleanPhone !== existingPatient.phone) {
            const phoneConflict = await Patient.findOne({
                phone: cleanPhone,
                _id: { $ne: patientId },
                isDeleted: { $ne: true },
            });

            if (phoneConflict) {
                return res.status(400).json({
                    success: false,
                    message: "This phone number is already registered with another patient account.",
                });
            }
        }

        // Validate & apply DOB / Age (DOB is single source of truth; age is strictly derived from DOB)
        if (dateOfBirth) {
            const dobVal = parseAndValidateDOB(dateOfBirth);
            if (!dobVal.isValid) {
                return res.status(400).json({
                    success: false,
                    message: dobVal.error || "Invalid Date of Birth.",
                });
            }
            existingPatient.dateOfBirth = dobVal.date;
            existingPatient.age = calculateAge(dobVal.date);
        }

        // Validate & normalize gender if supplied
        if (gender !== undefined && gender !== null && gender !== "") {
            const genderRes = normalizeGender(gender);
            if (!genderRes.isValid) {
                return res.status(400).json({
                    success: false,
                    message: genderRes.error || "Invalid gender value.",
                });
            }
            existingPatient.gender = genderRes.normalized;
        }

        // Validate & normalize bloodGroup if supplied
        if (bloodGroup !== undefined && bloodGroup !== null && bloodGroup !== "") {
            const bloodRes = normalizeBloodGroup(bloodGroup);
            if (!bloodRes.isValid) {
                return res.status(400).json({
                    success: false,
                    message: bloodRes.error || "Invalid blood group value.",
                });
            }
            existingPatient.bloodGroup = bloodRes.normalized;
        }

        // Apply permitted demographic updates
        existingPatient.firstName = cleanFirstName;
        existingPatient.lastName = cleanLastName;
        existingPatient.phone = cleanPhone;

        if (village !== undefined) existingPatient.village = String(village || "").trim();
        if (address !== undefined) existingPatient.address = String(address || "").trim();
        if (emergencyContact !== undefined) existingPatient.emergencyContact = String(emergencyContact || "").trim();

        // 4. Save updated patient record (medJarvisId, createdBy, etc. remain strictly untouched)
        const updatedPatient = await existingPatient.save();

        // 5. Audit Log entry
        await createAuditLog({
            user: accountId,
            patient: patientId,
            action: "UPDATE_PATIENT",
            profile: profileId,
            role: role,
            actionCategory: "UPDATE_PATIENT",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        return res.status(200).json({
            success: true,
            message: "Patient Updated Successfully",
            data: updatedPatient,
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                success: false,
                message: "This phone number is already registered with another patient account.",
            });
        }

        return res.status(500).json({
            success: false,
            message: error.message || "Server error while updating patient.",
        });
    }
};

// ============================================================
// Delete Patient
// ============================================================
export const deletePatient = async (req, res) => {
    try {
        if (req.user?.role === "Doctor") {
            return res.status(403).json({
                success: false,
                message: "Doctors are not authorized to delete patient records.",
            });
        }

        await Patient.findByIdAndDelete(req.params.id);

        await createAuditLog({
            user: req.user.accountId,
            patient: req.params.id,
            action: "DELETE_PATIENT",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "DELETE_PATIENT",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.status(200).json({
            success: true,
            message: "Patient Deleted",
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Scan Patient (by MedJarvis ID)
//
// Used by QR scanning. Returns ONLY basic identity fields
// regardless of consent. Full medical data requires a grant.
//
// This is intentionally minimal — "MedJarvis ID ≠ permission".
// ============================================================
export const scanPatient = async (req, res) => {
    try {
        const { medJarvisId } = req.params;

        const patient = await Patient.findOne({
            medJarvisId,
        }).select(
            "firstName lastName medJarvisId phone age gender bloodGroup village emergencyContact address dateOfBirth status _id"
        );

        if (!patient) {
            return res.status(404).json({
                success: false,
                message: "Patient not found",
            });
        }

        await createAuditLog({
            user: req.user.accountId,
            patient: patient._id,
            action: "QR_SCAN",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "QR_SCAN",
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.json({
            success: true,
            data: patient,
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message,
        });

    }
};