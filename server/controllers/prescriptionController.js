import Prescription from "../models/Prescription.js";
import MedicalTimeline from "../models/MedicalTimeline.js";
import Profile from "../models/Profile.js";
import AccessGrant from "../models/AccessGrant.js";
import createAuditLog from "../utils/createAuditLog.js";

// ============================================================
// Resolve the patient the current user is allowed to access
// ============================================================

async function resolvePrescriptionPatient(req) {
    // Patient users can ONLY access their own linked patient.
    if (req.user?.role === "Patient") {
        const profile = await Profile.findById(
            req.user.profileId
        ).select("patient role");

        if (!profile || !profile.patient) {
            return null;
        }

        return profile.patient;
    }

    return req.params.patientId;
}

// ============================================================
// Verify whether a prescription belongs to the logged-in patient
// ============================================================

async function patientOwnsPrescription(
    prescription,
    req
) {
    if (req.user?.role !== "Patient") {
        return true;
    }

    const profile = await Profile.findById(
        req.user.profileId
    ).select("patient");

    if (!profile?.patient) {
        return false;
    }

    return (
        String(prescription.patient) ===
        String(profile.patient)
    );
}

// ============================================================
// Add Prescription
// ============================================================

export const addPrescription = async (req, res) => {
    try {
        const patientId = req.body.patient || req.body.patientId;
        const diagnosis = String(req.body.diagnosis || "").trim();

        if (!patientId || !diagnosis) {
            return res.status(400).json({
                success: false,
                message: "patient and diagnosis are required.",
            });
        }

        // Prevent rapid duplicate submissions (within 10 seconds)
        const tenSecondsAgo = new Date(Date.now() - 10 * 1000);
        const duplicate = await Prescription.findOne({
            patient: patientId,
            doctor: req.user.profileId,
            diagnosis,
            createdAt: { $gte: tenSecondsAgo },
        }).lean();

        if (duplicate) {
            return res.status(409).json({
                success: false,
                message: "Duplicate prescription submission detected.",
                data: duplicate,
            });
        }

        const prescription = await Prescription.create({
            ...req.body,
            patient: patientId,
            diagnosis,
            doctor: req.user.profileId,
        });

        await MedicalTimeline.create({
            patient: patientId,
            title: "Prescription Added",
            description: `Diagnosis: ${diagnosis}`,
            eventType: "Prescription",
            createdBy: req.user.profileId,
        });

        res.status(201).json({
            success: true,
            message: "Prescription Added Successfully",
            data: prescription,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Get All Prescriptions of a Patient
// ============================================================

export const getPatientPrescriptions = async (
    req,
    res
) => {
    try {
        const patientId =
            await resolvePrescriptionPatient(req);

        if (!patientId) {
            return res.status(404).json({
                success: false,
                message:
                    "Patient profile is not linked to a patient record.",
            });
        }

        const prescriptions =
            await Prescription.find({
                patient: patientId,
            })
                .populate(
                    "doctor",
                    "displayName role"
                )
                .sort({
                    createdAt: -1,
                });

        res.status(200).json({
            success: true,
            count: prescriptions.length,
            data: prescriptions,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Get Single Prescription
// ============================================================

export const getPrescription = async (
    req,
    res
) => {
    try {
        const prescription =
            await Prescription.findById(
                req.params.id
            )
                .populate(
                    "doctor",
                    "displayName role"
                )
                .populate(
                    "patient",
                    "firstName lastName medJarvisId age gender bloodGroup"
                );

        if (!prescription) {
            return res.status(404).json({
                success: false,
                message:
                    "Prescription Not Found",
            });
        }

        const patId = prescription.patient?._id || prescription.patient;

        if (req.user?.role === "Patient") {
            const allowed = await patientOwnsPrescription(prescription, req);
            if (!allowed) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied for this prescription.",
                });
            }
        } else if (req.user?.role !== "Super Admin") {
            const now = new Date();
            const activeGrant = await AccessGrant.findOne({
                patient: patId,
                provider: req.user.profileId,
                $and: [
                    {
                        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
                    },
                    {
                        $or: [
                            {
                                status: "ACTIVE",
                                scopes: { $in: ["PRESCRIPTIONS", "ALL"] },
                            },
                            {
                                status: "EMERGENCY",
                                isEmergency: true,
                            },
                        ],
                    },
                ],
            }).lean();

            if (!activeGrant) {
                await createAuditLog({
                    user: req.user.accountId,
                    patient: patId,
                    action: "ACCESS_DENIED: Prescription read without PRESCRIPTIONS grant",
                    profile: req.user.profileId,
                    role: req.user.role,
                    actionCategory: "VIEW_PRESCRIPTIONS",
                    result: "DENIED",
                    ipAddress: req.ip || "",
                });

                return res.status(403).json({
                    success: false,
                    message:
                        "Access denied. Patient consent for PRESCRIPTIONS is required.",
                    code: "SCOPE_DENIED",
                });
            }

            await createAuditLog({
                user: req.user.accountId,
                patient: patId,
                action: "VIEW_PRESCRIPTION_DETAIL",
                profile: req.user.profileId,
                role: req.user.role,
                actionCategory: "VIEW_PRESCRIPTIONS",
                accessGrantId: activeGrant._id,
                dataCategories: ["PRESCRIPTIONS"],
                result: "SUCCESS",
                ipAddress: req.ip || "",
            });
        }

        res.status(200).json({
            success: true,
            data: prescription,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// ============================================================
// Get Latest Prescription of Patient
// ============================================================

export const getLatestPrescription = async (
    req,
    res
) => {
    try {
        const patientId =
            await resolvePrescriptionPatient(req);

        if (!patientId) {
            return res.status(404).json({
                success: false,
                message:
                    "Patient profile is not linked to a patient record.",
            });
        }

        const prescription =
            await Prescription.findOne({
                patient: patientId,
            })
                .populate(
                    "doctor",
                    "displayName role"
                )
                .sort({
                    createdAt: -1,
                });

        res.status(200).json({
            success: true,
            data: prescription,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};