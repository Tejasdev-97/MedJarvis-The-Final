import Patient from "../models/Patient.js";
import Profile from "../models/Profile.js";
import User from "../models/User.js";
import VitalReading from "../models/VitalReading.js";
import Prescription from "../models/Prescription.js";
import EmergencyEvent from "../models/EmergencyEvent.js";
import Hospital from "../models/Hospital.js";
import MonitoringSession from "../models/MonitoringSession.js";
import AuditLog from "../models/AuditLog.js";
import mongoose from "mongoose";

function getTimeAgo(date) {
    if (!date) return "Recently";
    const seconds = Math.floor((new Date() - new Date(date)) / 1000);
    if (seconds < 60) return "Just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(date).toLocaleDateString();
}


export const getDashboardStats = async (req, res) => {
    try {
        const role = req.user?.role;

        // ========================================================
        // Common/global statistics
        // ========================================================

        const totalPatients =
            await Patient.countDocuments();

        // ========================================================
        // Patient dashboard
        // ========================================================

        if (role === "Patient") {
            let latestVital = null;
            let prescriptionCount = 0;
            let hasAiSummary = false;

            if (req.user?.profileId) {
                const profile = await Profile.findById(req.user.profileId).select("patient");
                if (profile?.patient) {
                    const pId = profile.patient;
                    latestVital = await VitalReading.findOne({ patient: pId })
                        .sort({ createdAt: -1 })
                        .select("spo2 heartRate temperature createdAt");

                    prescriptionCount = await Prescription.countDocuments({ patient: pId });

                    const pDoc = await Patient.findById(pId).select("aiSummary");
                    hasAiSummary = Boolean(pDoc?.aiSummary);
                }
            }

            return res.json({
                success: true,
                data: {
                    totalPatients,
                    latestVital,
                    prescriptionCount,
                    hasAiSummary,
                },
            });
        }

        // ========================================================
        // Ambulance Staff
        // ========================================================

        if (role === "Ambulance Staff") {
            const profileId = req.user?.profileId;

            // 1. Incoming unassigned emergencies
            const incomingEmergencies = await EmergencyEvent.countDocuments({
                status: { $in: ["declared", "active", "alert_sent"] },
                assignedAmbulance: null,
            });

            // 2. Active assigned cases currently in transit or awaiting response
            const activeAssigned = profileId
                ? await EmergencyEvent.countDocuments({
                    assignedAmbulance: profileId,
                    transportStatus: {
                        $in: [
                            "accepted",
                            "en_route_patient",
                            "arrived_patient",
                            "patient_picked_up",
                            "en_route_hospital",
                            "arrived_hospital",
                        ],
                    },
                })
                : 0;

            // 3. Awaiting hospital handover
            const awaitingHandover = profileId
                ? await EmergencyEvent.countDocuments({
                    assignedAmbulance: profileId,
                    transportStatus: "arrived_hospital",
                })
                : 0;

            // 4. Completed cases handed over
            const completedCases = profileId
                ? await EmergencyEvent.countDocuments({
                    assignedAmbulance: profileId,
                    transportStatus: "handed_over",
                })
                : 0;

            // 5. Authentic recent activity (last 4 actions)
            const recentEvents = profileId
                ? await EmergencyEvent.find({ assignedAmbulance: profileId })
                    .sort({ updatedAt: -1 })
                    .limit(4)
                    .populate("patient", "firstName lastName")
                    .populate("destinationHospital", "name")
                    .lean()
                : [];

            const activity = recentEvents.map((ev) => {
                const pName = ev.patient
                    ? `${ev.patient.firstName} ${ev.patient.lastName}`.trim()
                    : "Patient";
                const hName = ev.destinationHospital?.name || "Hospital";

                if (ev.transportStatus === "handed_over") {
                    return `Handover completed for ${pName} at ${hName}`;
                }
                if (ev.transportStatus === "arrived_hospital") {
                    return `Arrived at ${hName} with ${pName}`;
                }
                if (ev.transportStatus === "en_route_hospital") {
                    return `En route to ${hName} with ${pName}`;
                }
                if (ev.transportStatus === "patient_picked_up") {
                    return `${pName} picked up — destination: ${hName}`;
                }
                if (ev.transportStatus === "arrived_patient") {
                    return `Arrived on scene for ${pName}`;
                }
                if (ev.transportStatus === "en_route_patient") {
                    return `En route to patient ${pName}`;
                }
                return `Accepted emergency dispatch for ${pName}`;
            });

            // 6. Authentic real-time alerts
            const alerts = [];
            if (activeAssigned > 0) {
                const currentCase = await EmergencyEvent.findOne({
                    assignedAmbulance: profileId,
                    transportStatus: { $ne: "handed_over" },
                }).populate("patient", "firstName lastName");

                if (currentCase) {
                    const name = currentCase.patient
                        ? `${currentCase.patient.firstName} ${currentCase.patient.lastName}`.trim()
                        : "Patient";
                    alerts.push(
                        `Active Response: ${currentCase.transportStatus.replace(/_/g, " ").toUpperCase()} (${name})`
                    );
                }
            }

            if (incomingEmergencies > 0) {
                alerts.push(
                    `${incomingEmergencies} incoming emergency dispatch${incomingEmergencies === 1 ? "" : "es"
                    } awaiting assignment`
                );
            }

            return res.json({
                success: true,
                data: {
                    totalPatients,
                    incomingEmergencies,
                    activeAssigned,
                    awaitingHandover,
                    completedCases,
                    activity,
                    alerts,
                },
            });
        }

        // ========================================================
        // Doctor / Health Worker
        // ========================================================

        if (
            role === "Doctor" ||
            role === "Health Worker"
        ) {
            const activePatients =
                await Patient.countDocuments({
                    status: {
                        $in: [
                            "Healthy",
                            "Observation",
                            "Critical",
                        ],
                    },
                });

            const critical =
                await Patient.countDocuments({
                    status: "Critical",
                });

            const observation =
                await Patient.countDocuments({
                    status: "Observation",
                });

            return res.json({
                success: true,
                data: {
                    totalPatients,
                    activePatients,
                    critical,
                    observation,
                },
            });
        }

        // ========================================================
        // Super Admin Dashboard
        // ========================================================

        if (role === "Super Admin") {
            const totalUsers = await User.countDocuments();
            const totalHospitals = await Hospital.countDocuments({ status: "Active" });
            const activeEmergencies = await EmergencyEvent.countDocuments({
                status: { $in: ["declared", "active", "alert_sent"] },
            });
            const activeMonitoring = await MonitoringSession.countDocuments({
                status: "active",
            });
            const systemHealth =
                mongoose.connection.readyState === 1 ? "Operational" : "Degraded";

            // Fetch top 3 real audit logs for recent activity
            const recentAudit = await AuditLog.find()
                .sort({ createdAt: -1 })
                .limit(3)
                .populate("user", "name email role")
                .populate("patient", "name patientId uhid")
                .populate("profile", "name role")
                .lean();

            const activity = recentAudit.map((log) => {
                const actorName =
                    log.profile?.name ||
                    log.user?.name ||
                    log.role ||
                    "System User";
                const patientName = log.patient?.name
                    ? `Patient ${log.patient.name}`
                    : "";
                const actionDesc =
                    log.action ||
                    log.actionCategory?.replace(/_/g, " ") ||
                    "Security Event";

                return {
                    id: log._id.toString(),
                    action: actionDesc,
                    user: actorName,
                    role: log.role || log.profile?.role || "Staff",
                    target: patientName || log.details || "System Core",
                    time: getTimeAgo(log.createdAt),
                    createdAt: log.createdAt,
                    status: log.result === "DENIED" ? "Failed" : "Success",
                    category: log.actionCategory || "OTHER",
                };
            });

            // Real dynamic alerts
            const alerts = [];
            const unverifiedHospitals = await Hospital.countDocuments({
                isLocationVerified: false,
            });

            if (unverifiedHospitals > 0) {
                alerts.push(
                    `${unverifiedHospitals} hospital location(s) pending GPS verification`
                );
            }

            if (activeEmergencies > 0) {
                alerts.push(
                    `${activeEmergencies} active emergency event(s) currently open`
                );
            }

            if (alerts.length === 0) {
                alerts.push(
                    "All systems operational — Database connected, no critical security alerts."
                );
            }

            return res.json({
                success: true,
                data: {
                    totalUsers,
                    totalPatients,
                    totalHospitals,
                    activeEmergencies,
                    activeMonitoring,
                    systemHealth,
                    activity,
                    alerts,
                },
            });
        }

        // ========================================================
        // Hospital Manager
        // ========================================================

        const totalUsers =
            await User.countDocuments();

        const totalDoctors =
            await Profile.countDocuments({
                role: "Doctor",
            });

        const totalHealthWorkers =
            await Profile.countDocuments({
                role: "Health Worker",
            });

        const totalAmbulance =
            await Profile.countDocuments({
                role: "Ambulance Staff",
            });

        const totalManagers =
            await Profile.countDocuments({
                role: "Hospital Manager",
            });

        const totalHospitals =
            await Hospital.countDocuments();

        const healthy =
            await Patient.countDocuments({
                status: "Healthy",
            });

        const observation =
            await Patient.countDocuments({
                status: "Observation",
            });

        const critical =
            await Patient.countDocuments({
                status: "Critical",
            });

        const today = new Date();

        today.setHours(
            0,
            0,
            0,
            0
        );

        const todayRegistrations =
            await Patient.countDocuments({
                createdAt: {
                    $gte: today,
                },
            });

        return res.json({
            success: true,
            data: {
                totalUsers,
                totalPatients,
                totalDoctors,
                totalHealthWorkers,
                totalAmbulance,
                totalManagers,
                totalHospitals,
                healthy,
                observation,
                critical,
                todayRegistrations,
            },
        });
    } catch (err) {
        console.error(
            "DASHBOARD STATS ERROR:",
            err
        );

        return res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};

/**
 * Super Admin: Get paginated and filtered audit logs
 */
export const getAuditLogs = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 15));
        const skip = (page - 1) * limit;

        const { search, category, role, startDate, endDate } = req.query;

        const query = {};

        if (category && category !== "ALL") {
            query.actionCategory = category;
        }

        if (role && role !== "ALL") {
            query.role = role;
        }

        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) {
                const start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                query.createdAt.$gte = start;
            }
            if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                query.createdAt.$lte = end;
            }
        }

        if (search && search.trim()) {
            const regex = new RegExp(search.trim(), "i");
            query.$or = [
                { action: regex },
                { details: regex },
                { role: regex },
                { facility: regex },
                { purpose: regex },
            ];
        }

        const total = await AuditLog.countDocuments(query);
        const logs = await AuditLog.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("user", "name email role")
            .populate("patient", "name patientId uhid")
            .populate("profile", "name role")
            .lean();

        return res.json({
            success: true,
            data: {
                logs,
                pagination: {
                    total,
                    page,
                    limit,
                    pages: Math.ceil(total / limit) || 1,
                },
            },
        });
    } catch (err) {
        console.error("GET AUDIT LOGS ERROR:", err);
        return res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};

/**
 * Super Admin: Get persistent real notifications derived from platform state
 */
export const getAdminNotifications = async (req, res) => {
    try {
        const profileId = req.user?.profileId;
        const profile = profileId
            ? await Profile.findById(profileId).select("dismissedNotificationIds readNotificationIds")
            : null;

        const dismissedSet = new Set((profile?.dismissedNotificationIds || []).map(String));
        const readSet = new Set((profile?.readNotificationIds || []).map(String));

        const notifications = [];

        // 1. Unverified hospital locations
        const unverifiedHospitals = await Hospital.find({
            isLocationVerified: false,
        })
            .select("name hospitalCode updatedAt createdAt")
            .limit(5)
            .lean();

        for (const h of unverifiedHospitals) {
            const notifId = `hosp_verify_${h._id}`;
            if (!dismissedSet.has(notifId)) {
                notifications.push({
                    id: notifId,
                    type: "hospital_verification",
                    title: "GPS Location Verification Required",
                    description: `Hospital "${h.name}" (${h.hospitalCode}) location pin pending verification.`,
                    time: getTimeAgo(h.updatedAt || h.createdAt),
                    createdAt: h.updatedAt || h.createdAt,
                    unread: !readSet.has(notifId),
                    severity: "warning",
                    link: "/hospitals",
                });
            }
        }

        // 2. Active emergency alerts
        const activeEmergencies = await EmergencyEvent.find({
            status: { $in: ["declared", "active", "alert_sent", "acknowledged"] },
        })
            .populate("patient", "name")
            .select("type severity status createdAt")
            .limit(5)
            .lean();

        for (const e of activeEmergencies) {
            const notifId = `emergency_${e._id}`;
            if (!dismissedSet.has(notifId)) {
                notifications.push({
                    id: notifId,
                    type: "emergency",
                    title: "Active Emergency Alert",
                    description: `Active ${e.type} emergency (${e.severity} severity, status: ${e.status}).`,
                    time: getTimeAgo(e.createdAt),
                    createdAt: e.createdAt,
                    unread: !readSet.has(notifId),
                    severity: "danger",
                    link: "/emergency",
                });
            }
        }

        // 3. Significant administrative & security audit events (past 14 days)
        const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
        const significantLogs = await AuditLog.find({
            createdAt: { $gte: fourteenDaysAgo },
            $or: [
                { isEmergency: true },
                { result: "DENIED" },
                {
                    action: {
                        $in: [
                            "HOSPITAL_LOCATION_ADDED",
                            "HOSPITAL_LOCATION_VERIFIED",
                            "HOSPITAL_CREATED",
                            "PROFILE_CREATED",
                            "EMERGENCY_PATIENT_HANDED_OVER",
                            "EMERGENCY_CASE_ACCEPTED",
                            "EMERGENCY_ACCESS",
                            "CONSENT_PIN_FAILED",
                        ],
                    },
                },
            ],
        })
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        for (const log of significantLogs) {
            const notifId = `audit_${log._id}`;
            if (!dismissedSet.has(notifId)) {
                const actionPresentation =
                    log.action ||
                    log.actionCategory?.replace(/_/g, " ") ||
                    "Security Event";
                notifications.push({
                    id: notifId,
                    type: "audit",
                    title: actionPresentation.replace(/_/g, " "),
                    description: log.details || `Recorded by ${log.role || "staff"}.`,
                    time: getTimeAgo(log.createdAt),
                    createdAt: log.createdAt,
                    unread: !readSet.has(notifId),
                    severity: log.result === "DENIED" ? "danger" : log.isEmergency ? "warning" : "info",
                    link: "/audit-activity",
                });
            }
        }

        // Sort chronologically (newest first)
        notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const unreadCount = notifications.filter((n) => n.unread).length;

        return res.json({
            success: true,
            data: {
                notifications,
                unreadCount,
            },
        });
    } catch (err) {
        console.error("GET NOTIFICATIONS ERROR:", err);
        return res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};

/**
 * Super Admin: Mark notifications as read
 */
export const markNotificationsRead = async (req, res) => {
    try {
        const profileId = req.user?.profileId;
        if (!profileId) {
            return res.status(400).json({ success: false, message: "Profile ID required" });
        }

        const { notificationIds } = req.body;
        let idsToAdd = Array.isArray(notificationIds) ? notificationIds : [];

        if (idsToAdd.length === 0) {
            const allUnverified = await Hospital.find({ isLocationVerified: false }).select("_id").lean();
            const allEmergencies = await EmergencyEvent.find({
                status: { $in: ["declared", "active", "alert_sent", "acknowledged"] },
            }).select("_id").lean();
            const allAudits = await AuditLog.find().sort({ createdAt: -1 }).limit(10).select("_id").lean();

            idsToAdd = [
                ...allUnverified.map((h) => `hosp_verify_${h._id}`),
                ...allEmergencies.map((e) => `emergency_${e._id}`),
                ...allAudits.map((a) => `audit_${a._id}`),
            ];
        }

        await Profile.findByIdAndUpdate(profileId, {
            $addToSet: { readNotificationIds: { $each: idsToAdd } },
        });

        return res.json({
            success: true,
            message: "Notifications marked as read",
        });
    } catch (err) {
        console.error("MARK NOTIFICATIONS READ ERROR:", err);
        return res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};

/**
 * Super Admin: Dismiss individual or all notifications
 */
export const dismissNotifications = async (req, res) => {
    try {
        const profileId = req.user?.profileId;
        if (!profileId) {
            return res.status(400).json({ success: false, message: "Profile ID required" });
        }

        const { notificationId, notificationIds } = req.body;
        let idsToAdd = [];

        if (notificationId) {
            idsToAdd.push(notificationId);
        } else if (Array.isArray(notificationIds) && notificationIds.length > 0) {
            idsToAdd.push(...notificationIds);
        } else {
            const allUnverified = await Hospital.find({ isLocationVerified: false }).select("_id").lean();
            const allEmergencies = await EmergencyEvent.find({
                status: { $in: ["declared", "active", "alert_sent", "acknowledged"] },
            }).select("_id").lean();
            const allAudits = await AuditLog.find().sort({ createdAt: -1 }).limit(15).select("_id").lean();

            idsToAdd = [
                ...allUnverified.map((h) => `hosp_verify_${h._id}`),
                ...allEmergencies.map((e) => `emergency_${e._id}`),
                ...allAudits.map((a) => `audit_${a._id}`),
            ];
        }

        await Profile.findByIdAndUpdate(profileId, {
            $addToSet: { dismissedNotificationIds: { $each: idsToAdd } },
        });

        return res.json({
            success: true,
            message: "Notification(s) dismissed",
        });
    } catch (err) {
        console.error("DISMISS NOTIFICATIONS ERROR:", err);
        return res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};