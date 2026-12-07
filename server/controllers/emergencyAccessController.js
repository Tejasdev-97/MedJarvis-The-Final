import mongoose from "mongoose";
import AccessGrant from "../models/AccessGrant.js";
import Patient from "../models/Patient.js";
import Profile from "../models/Profile.js";
import VitalReading from "../models/VitalReading.js";
import Prescription from "../models/Prescription.js";
import DoctorVisit from "../models/DoctorVisit.js";
import MedicalTimeline from "../models/MedicalTimeline.js";
import PatientNotification from "../models/PatientNotification.js";
import {
    EMERGENCY_CATEGORY_DEFS,
    VALID_EMERGENCY_CATEGORIES,
    ELIGIBLE_EMERGENCY_ROLES,
    VALID_EMERGENCY_DURATIONS_MINUTES,
    getOrCreateEmergencyPolicy,
} from "../models/SystemConfig.js";
import createAuditLog from "../utils/createAuditLog.js";
import {
    mapEmergencyCategoriesToScopes,
    filterPatientRecordForEmergency,
    handleExpiredEmergencyGrant,
} from "../services/emergencyPolicyService.js";

const CATEGORY_LABEL_MAP = Object.fromEntries(
    EMERGENCY_CATEGORY_DEFS.map((c) => [c.id, c.label])
);

/**
 * GET /api/emergency-access/config
 * Super Admin receives full editable policy + metadata.
 * Clinical roles receive read-only runtime status for UI button/modal rendering.
 */
export const getEmergencyConfig = async (req, res) => {
    try {
        const doc = await getOrCreateEmergencyPolicy();
        const policy = doc.emergencyPolicy;
        const role = req.user?.role;

        if (role === "Super Admin") {
            const smsConfigured = Boolean(
                process.env.TWILIO_ACCOUNT_SID &&
                process.env.TWILIO_AUTH_TOKEN &&
                process.env.TWILIO_PHONE_NUMBER
            );

            return res.json({
                success: true,
                data: {
                    policy: {
                        enabled: policy.enabled,
                        allowedRoles: policy.allowedRoles || ["Doctor"],
                        durationMinutes: policy.durationMinutes || 60,
                        allowedCategories: policy.allowedCategories || [],
                        auditSettings: {
                            logSuccess: true,
                            logDenied: true,
                            logConfigChanges: true,
                            requireDetailedReason:
                                policy.auditSettings?.requireDetailedReason ?? true,
                        },
                        notificationSettings: {
                            notifyPatientInApp:
                                policy.notificationSettings?.notifyPatientInApp ?? true,
                            notifyEmergencyContact:
                                policy.notificationSettings?.notifyEmergencyContact ?? false,
                        },
                        policyVersion: policy.policyVersion || 1,
                        updatedByName: policy.updatedByName || "System Default",
                        updatedAt: doc.updatedAt,
                    },
                    metadata: {
                        availableCategories: EMERGENCY_CATEGORY_DEFS,
                        availableRoles: ELIGIBLE_EMERGENCY_ROLES,
                        availableDurations: VALID_EMERGENCY_DURATIONS_MINUTES,
                        smsConfigured,
                    },
                },
            });
        }

        // Clinical staff / provider runtime status
        const isCurrentRoleAuthorized =
            Boolean(policy.enabled) &&
            Array.isArray(policy.allowedRoles) &&
            policy.allowedRoles.includes(role);

        return res.json({
            success: true,
            data: {
                enabled: Boolean(policy.enabled),
                isCurrentRoleAuthorized,
                durationMinutes: policy.durationMinutes || 60,
                allowedCategories: policy.allowedCategories || [],
                allowedCategoryLabels: (policy.allowedCategories || []).map(
                    (c) => CATEGORY_LABEL_MAP[c] || c
                ),
                requireDetailedReason:
                    policy.auditSettings?.requireDetailedReason ?? true,
                policyVersion: policy.policyVersion || 1,
            },
        });
    } catch (err) {
        console.error("GET EMERGENCY CONFIG ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * PUT /api/emergency-access/config
 * Super Admin ONLY: persist emergency break-glass policy updates in MongoDB.
 */
export const updateEmergencyConfig = async (req, res) => {
    try {
        if (req.user?.role !== "Super Admin") {
            await createAuditLog({
                user: req.user?.accountId,
                action: "UNAUTHORISED_EMERGENCY_CONFIG_CHANGE",
                details: `${req.user?.role || "Unknown"} attempted to modify emergency access configuration.`,
                profile: req.user?.profileId,
                role: req.user?.role || "",
                actionCategory: "EMERGENCY_CONFIG_UPDATED",
                result: "DENIED",
                ipAddress: req.ip || "",
            });
            return res.status(403).json({
                success: false,
                message: "Only Super Admin can update emergency access settings.",
            });
        }

        const {
            enabled,
            allowedRoles,
            durationMinutes,
            allowedCategories,
            auditSettings,
            notificationSettings,
        } = req.body;

        const doc = await getOrCreateEmergencyPolicy();
        const current = doc.emergencyPolicy;

        const nextEnabled =
            typeof enabled === "boolean" ? enabled : current.enabled;

        // Validate allowedRoles (strictly eligible staff roles, NEVER Patient)
        let nextRoles = current.allowedRoles;
        if (allowedRoles !== undefined) {
            if (!Array.isArray(allowedRoles)) {
                return res.status(400).json({
                    success: false,
                    message: "allowedRoles must be an array.",
                });
            }
            const invalidRole = allowedRoles.find(
                (r) => !ELIGIBLE_EMERGENCY_ROLES.includes(r)
            );
            if (invalidRole) {
                return res.status(400).json({
                    success: false,
                    message: `Role "${invalidRole}" is not eligible for emergency break-glass access.`,
                });
            }
            nextRoles = [...new Set(allowedRoles)];
            if (nextEnabled && nextRoles.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "At least one authorised clinical role must be selected while emergency access is enabled.",
                });
            }
        }

        // Validate durationMinutes
        let nextDuration = current.durationMinutes;
        if (durationMinutes !== undefined) {
            const parsedDuration = Number(durationMinutes);
            if (!VALID_EMERGENCY_DURATIONS_MINUTES.includes(parsedDuration)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid duration. Allowed values (minutes): ${VALID_EMERGENCY_DURATIONS_MINUTES.join(", ")}.`,
                });
            }
            nextDuration = parsedDuration;
        }

        // Validate allowedCategories
        let nextCategories = current.allowedCategories;
        if (allowedCategories !== undefined) {
            if (!Array.isArray(allowedCategories)) {
                return res.status(400).json({
                    success: false,
                    message: "allowedCategories must be an array.",
                });
            }
            const invalidCat = allowedCategories.find(
                (c) => !VALID_EMERGENCY_CATEGORIES.includes(c)
            );
            if (invalidCat) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid emergency category: ${invalidCat}`,
                });
            }
            nextCategories = [...new Set(allowedCategories)];
            if (nextEnabled && nextCategories.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Select at least one emergency information category while emergency access is enabled.",
                });
            }
        }

        const adminProfile = await Profile.findById(req.user.profileId)
            .select("displayName")
            .lean();
        const adminName = adminProfile?.displayName || "Super Admin";
        const nextVersion = (current.policyVersion || 1) + 1;

        doc.emergencyPolicy = {
            enabled: nextEnabled,
            allowedRoles: nextRoles,
            durationMinutes: nextDuration,
            allowedCategories: nextCategories,
            auditSettings: {
                // Critical audit logging cannot be disabled
                logSuccess: true,
                logDenied: true,
                logConfigChanges: true,
                requireDetailedReason:
                    typeof auditSettings?.requireDetailedReason === "boolean"
                        ? auditSettings.requireDetailedReason
                        : current.auditSettings?.requireDetailedReason ?? true,
            },
            notificationSettings: {
                notifyPatientInApp:
                    typeof notificationSettings?.notifyPatientInApp === "boolean"
                        ? notificationSettings.notifyPatientInApp
                        : current.notificationSettings?.notifyPatientInApp ?? true,
                notifyEmergencyContact:
                    typeof notificationSettings?.notifyEmergencyContact === "boolean"
                        ? notificationSettings.notifyEmergencyContact
                        : current.notificationSettings?.notifyEmergencyContact ?? false,
            },
            policyVersion: nextVersion,
            updatedBy: req.user.profileId,
            updatedByName: adminName,
        };

        await doc.save();

        await createAuditLog({
            user: req.user.accountId,
            action: "EMERGENCY_CONFIG_UPDATED",
            details: `Emergency policy v${nextVersion} updated by ${adminName}: enabled=${nextEnabled}, roles=[${nextRoles.join(", ")}], duration=${nextDuration}m, categories=[${nextCategories.join(", ")}]`,
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "EMERGENCY_CONFIG_UPDATED",
            dataCategories: nextCategories,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        return res.json({
            success: true,
            message: "Emergency access settings saved successfully.",
            data: {
                policy: {
                    ...doc.emergencyPolicy.toObject(),
                    updatedAt: doc.updatedAt,
                },
            },
        });
    } catch (err) {
        console.error("UPDATE EMERGENCY CONFIG ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * POST /api/emergency-access/grant (and shared with /api/access-grants/emergency)
 * Separate Break-Glass Emergency Access flow governed strictly by Super Admin policy.
 */
export const grantEmergencyAccess = async (req, res) => {
    try {
        const { patientId, emergencyReason } = req.body || {};
        const role = req.user?.role;
        const profileId = req.user?.profileId;
        const accountId = req.user?.accountId;

        const doc = await getOrCreateEmergencyPolicy();
        const policy = doc.emergencyPolicy;

        // 1. Master toggle enforcement
        if (!policy?.enabled) {
            await createAuditLog({
                user: accountId,
                patient: mongoose.Types.ObjectId.isValid(patientId) ? patientId : null,
                action: "EMERGENCY_ACCESS_DENIED_DISABLED",
                details: `${role} attempted emergency break-glass access while Emergency Access is disabled.`,
                profile: profileId,
                role,
                actionCategory: "EMERGENCY_ACCESS",
                isEmergency: true,
                emergencyReason: String(emergencyReason || "").trim(),
                result: "DENIED",
                ipAddress: req.ip || "",
            });

            return res.status(403).json({
                success: false,
                code: "EMERGENCY_DISABLED",
                message: "Emergency break-glass access is currently disabled by the Super Admin.",
            });
        }

        // 2. Authorised role check (never Patient or unselected roles)
        if (
            !ELIGIBLE_EMERGENCY_ROLES.includes(role) ||
            !Array.isArray(policy.allowedRoles) ||
            !policy.allowedRoles.includes(role)
        ) {
            await createAuditLog({
                user: accountId,
                patient: mongoose.Types.ObjectId.isValid(patientId) ? patientId : null,
                action: "EMERGENCY_ACCESS_DENIED_ROLE",
                details: `Unauthorised role "${role}" attempted emergency break-glass access.`,
                profile: profileId,
                role,
                actionCategory: "EMERGENCY_ACCESS",
                isEmergency: true,
                emergencyReason: String(emergencyReason || "").trim(),
                result: "DENIED",
                ipAddress: req.ip || "",
            });

            return res.status(403).json({
                success: false,
                code: "EMERGENCY_ROLE_DENIED",
                message: `Your role (${role}) is not authorised for emergency break-glass access under current policy.`,
            });
        }

        // 3. Validate patient & mandatory reason
        if (!patientId || !mongoose.Types.ObjectId.isValid(patientId)) {
            return res.status(400).json({
                success: false,
                message: "Valid patientId is required.",
            });
        }

        const trimmedReason = String(emergencyReason || "").trim();
        const minReasonLen = policy.auditSettings?.requireDetailedReason === false ? 3 : 5;
        if (!trimmedReason || trimmedReason.length < minReasonLen) {
            await createAuditLog({
                user: accountId,
                patient: patientId,
                action: "EMERGENCY_ACCESS_DENIED_MISSING_REASON",
                details: "Emergency access rejected because a valid emergency reason was missing.",
                profile: profileId,
                role,
                actionCategory: "EMERGENCY_ACCESS",
                isEmergency: true,
                result: "DENIED",
                ipAddress: req.ip || "",
            });

            return res.status(400).json({
                success: false,
                code: "EMERGENCY_REASON_REQUIRED",
                message: `Please provide a clear emergency reason (at least ${minReasonLen} characters).`,
            });
        }

        const patient = await Patient.findOne({
            _id: patientId,
            isDeleted: { $ne: true },
        }).lean();

        if (!patient) {
            return res.status(404).json({
                success: false,
                message: "Patient not found.",
            });
        }

        const now = new Date();

        // 4. Handle any expired open emergency grants for this provider-patient pair
        const existingEmergencies = await AccessGrant.find({
            patient: patientId,
            provider: profileId,
            status: "EMERGENCY",
            isEmergency: true,
        }).sort({ requestedAt: -1 });

        for (const existing of existingEmergencies) {
            if (existing.expiresAt && new Date(existing.expiresAt) <= now) {
                await handleExpiredEmergencyGrant(existing, {
                    accountId,
                    profileId,
                    role,
                    ip: req.ip || "",
                });
            } else {
                // Prevent arbitrary extension of an active emergency session
                return res.status(409).json({
                    success: false,
                    code: "EMERGENCY_ALREADY_ACTIVE",
                    message: `An active emergency access session already exists until ${new Date(existing.expiresAt).toLocaleString()}. Duration cannot be extended arbitrarily.`,
                    data: existing,
                });
            }
        }

        const provider = await Profile.findById(profileId)
            .select("displayName hospital role")
            .lean();

        const selectedCategories =
            Array.isArray(policy.allowedCategories) && policy.allowedCategories.length > 0
                ? policy.allowedCategories
                : [];

        if (selectedCategories.length === 0) {
            return res.status(403).json({
                success: false,
                code: "NO_EMERGENCY_CATEGORIES",
                message: "No emergency information categories are currently permitted by policy.",
            });
        }

        const mappedScopes = mapEmergencyCategoriesToScopes(selectedCategories);
        const durationMinutes = Number(policy.durationMinutes) || 60;
        const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);

        const grant = await AccessGrant.create({
            patient: patientId,
            provider: profileId,
            providerRole: role,
            facility: provider?.hospital || "",
            purpose: "EMERGENCY",
            scopes: mappedScopes,
            requestedScopes: mappedScopes,
            emergencyCategories: selectedCategories,
            policyVersion: policy.policyVersion || 1,
            consentMethod: "EMERGENCY_BREAK_GLASS",
            status: "EMERGENCY",
            isEmergency: true,
            emergencyReason: trimmedReason,
            grantedAt: now,
            expiresAt,
        });

        await createAuditLog({
            user: accountId,
            patient: patientId,
            action: `EMERGENCY_ACCESS: ${trimmedReason}`,
            details: `${provider?.displayName || role} (${role}) initiated emergency break-glass access for ${durationMinutes} min under policy v${policy.policyVersion || 1}.`,
            profile: profileId,
            role,
            facility: provider?.hospital || "",
            actionCategory: "EMERGENCY_ACCESS",
            accessGrantId: grant._id,
            consentMethod: "EMERGENCY_BREAK_GLASS",
            isEmergency: true,
            emergencyReason: trimmedReason,
            dataCategories: selectedCategories,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        // Create persisted in-app Patient Notification (retained even if external channels aren't configured)
        const categoryLabels = selectedCategories.map((c) => CATEGORY_LABEL_MAP[c] || c);
        await PatientNotification.create({
            patient: patientId,
            type: "EMERGENCY_ACCESS",
            title: "Emergency Access Alert",
            message: "Emergency access to your medical records was used.",
            accessedByProfile: profileId,
            accessedByName: provider?.displayName || "Medical Staff",
            accessedByRole: role,
            facility: provider?.hospital || "",
            emergencyReason: trimmedReason,
            categoriesShared: categoryLabels,
            durationMinutes,
            accessGrantId: grant._id,
            grantExpiresAt: expiresAt,
            isRead: false,
        });

        return res.status(201).json({
            success: true,
            message: "Emergency break-glass access granted. Patient has been notified and event logged.",
            data: grant,
            policySnapshot: {
                durationMinutes,
                allowedCategories: selectedCategories,
                allowedCategoryLabels: categoryLabels,
                policyVersion: policy.policyVersion || 1,
                expiresAt,
            },
        });
    } catch (err) {
        console.error("GRANT EMERGENCY ACCESS ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * GET /api/emergency-access/patient/:patientId
 * Protected by requirePatientAccess({ audit: true }).
 * Returns strictly ONLY the emergency categories permitted by Super Admin & active grant.
 */
export const getEmergencyPatientPacket = async (req, res) => {
    try {
        const { patientId } = req.params;

        if (!req.accessGrant || req.accessType !== "EMERGENCY") {
            return res.status(403).json({
                success: false,
                message: "Active emergency break-glass access is required for this view.",
            });
        }

        const patient = await Patient.findOne({
            _id: patientId,
            isDeleted: { $ne: true },
        }).lean();

        if (!patient) {
            return res.status(404).json({ success: false, message: "Patient not found." });
        }

        const categories = Array.isArray(req.emergencyCategories)
            ? req.emergencyCategories
            : req.accessGrant.emergencyCategories || [];

        const packet = {
            grant: {
                _id: req.accessGrant._id,
                grantedAt: req.accessGrant.grantedAt,
                expiresAt: req.accessGrant.expiresAt,
                emergencyReason: req.accessGrant.emergencyReason,
                policyVersion: req.accessGrant.policyVersion,
                categories,
                categoryLabels: categories.map((c) => CATEGORY_LABEL_MAP[c] || c),
            },
            patient: filterPatientRecordForEmergency(patient, categories),
        };

        if (categories.includes("RECENT_VITALS")) {
            packet.recentVitals = await VitalReading.find({ patient: patientId })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("heartRate spo2 temperature hrvSDNN createdAt mode")
                .lean();
        }

        if (categories.includes("CURRENT_MEDICATIONS")) {
            packet.recentPrescriptions = await Prescription.find({ patient: patientId })
                .sort({ createdAt: -1 })
                .limit(5)
                .populate("doctor", "displayName")
                .select("diagnosis medicines createdAt doctor")
                .lean();
        }

        if (categories.includes("RECENT_HISTORY")) {
            const [visits, timeline] = await Promise.all([
                DoctorVisit.find({ patient: patientId })
                    .sort({ visitDate: -1 })
                    .limit(5)
                    .populate("doctor", "displayName")
                    .select("chiefComplaint symptoms clinicalNotes visitDate followUpDate doctor")
                    .lean(),
                MedicalTimeline.find({ patient: patientId })
                    .sort({ createdAt: -1 })
                    .limit(8)
                    .select("title description eventType createdAt")
                    .lean(),
            ]);
            packet.recentHistory = { visits, timeline };
        }

        return res.json({
            success: true,
            data: packet,
        });
    } catch (err) {
        console.error("GET EMERGENCY PATIENT PACKET ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * GET /api/emergency-access/notifications
 * Patient ONLY: retrieves persisted emergency access notifications strictly for logged-in patient.
 */
export const getPatientEmergencyNotifications = async (req, res) => {
    try {
        if (req.user?.role !== "Patient") {
            return res.status(403).json({
                success: false,
                message: "Only patients can view their emergency access alerts.",
            });
        }

        const profile = await Profile.findById(req.user.profileId)
            .select("patient role")
            .lean();

        if (!profile?.patient) {
            return res.json({
                success: true,
                data: { notifications: [], unreadCount: 0 },
            });
        }

        const notifications = await PatientNotification.find({
            patient: profile.patient,
        })
            .sort({ createdAt: -1 })
            .limit(30)
            .lean();

        const grantIds = notifications
            .map((n) => n.accessGrantId)
            .filter(Boolean);

        const relatedGrants =
            grantIds.length > 0
                ? await AccessGrant.find({ _id: { $in: grantIds } })
                    .select("status expiresAt revokedAt")
                    .lean()
                : [];

        const grantMap = new Map(
            relatedGrants.map((g) => [String(g._id), g])
        );

        const now = new Date();
        const enrichedNotifications = notifications.map((n) => {
            const grant = n.accessGrantId
                ? grantMap.get(String(n.accessGrantId))
                : null;
            const effectiveExpiresAt =
                grant?.expiresAt || n.grantExpiresAt || null;
            let grantStatus = grant?.status || null;
            if (
                grantStatus === "EMERGENCY" &&
                effectiveExpiresAt &&
                new Date(effectiveExpiresAt) <= now
            ) {
                grantStatus = "EXPIRED";
            }
            return {
                ...n,
                grantStatus,
                grantExpiresAt: effectiveExpiresAt,
                grantRevokedAt: grant?.revokedAt || null,
                isGrantActive: grantStatus === "EMERGENCY",
            };
        });

        const unreadCount = enrichedNotifications.filter((n) => !n.isRead).length;

        return res.json({
            success: true,
            data: {
                notifications: enrichedNotifications,
                unreadCount,
            },
        });
    } catch (err) {
        console.error("GET PATIENT EMERGENCY NOTIFICATIONS ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

/**
 * POST /api/emergency-access/notifications/:notificationId/acknowledge
 * Patient ONLY: explicitly marks an emergency notification as read/acknowledged.
 * Never deletes the underlying notification, emergency grant, or audit record.
 */
export const acknowledgePatientNotification = async (req, res) => {
    try {
        if (req.user?.role !== "Patient") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const { notificationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(notificationId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID.",
            });
        }

        const profile = await Profile.findById(req.user.profileId)
            .select("patient")
            .lean();

        if (!profile?.patient) {
            return res.status(404).json({
                success: false,
                message: "Patient profile not found.",
            });
        }

        const notif = await PatientNotification.findById(notificationId);
        if (!notif) {
            return res.status(404).json({
                success: false,
                message: "Notification not found.",
            });
        }

        // Strict IDOR protection
        if (String(notif.patient) !== String(profile.patient)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to modify another patient's notification.",
            });
        }

        if (!notif.isRead) {
            notif.isRead = true;
            notif.acknowledgedAt = new Date();
            await notif.save();
        }

        return res.json({
            success: true,
            message: "Emergency notification acknowledged.",
            data: notif,
        });
    } catch (err) {
        console.error("ACKNOWLEDGE PATIENT NOTIFICATION ERROR:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
};

