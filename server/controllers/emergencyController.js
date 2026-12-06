import EmergencyEvent from "../models/EmergencyEvent.js";
import Band from "../models/Band.js";
import MonitoringSession from "../models/MonitoringSession.js";
import Profile from "../models/Profile.js";
import Hospital from "../models/Hospital.js";
import AuditLog from "../models/AuditLog.js";
import {
    validateGpsPayload,
    classifyLocationStatus,
    buildGoogleMapsUrl,
} from "../utils/locationUtils.js";
import {
    buildEmergencySmsMessage,
    dispatchEmergencySms,
    isEmergencyCommunicationMocked,
} from "../services/emergencyCommunicationService.js";

// ============================================================
// CREATE EMERGENCY EVENT
// ESP32 → fallAlert socket → Frontend declares → POST here
// ============================================================

export const createEmergencyEvent = async (req, res) => {
    try {
        const {
            bandId,
            type = "fall",
            severity = "HIGH",
            spo2,
            heartRate,
            temperature,
            accelMagnitude,
            gyroMagnitude,
            tilt,
            fallEventConfidence,
            latitude,
            longitude,
            gpsAccuracy,
            gpsCapturedAt,
            locationSource,
            isSimulated,
        } = req.body;

        // ========================================================
        // BAND ID REQUIRED
        // ========================================================

        if (!bandId) {
            return res.status(400).json({
                success: false,
                message: "bandId is required",
            });
        }

        // ========================================================
        // FIND BAND
        // ========================================================

        const band = await Band.findOne({
            bandId,
            isActive: true,
        });

        if (!band) {
            return res.status(404).json({
                success: false,
                message: "Band not found",
            });
        }

        // ========================================================
        // FIND ACTIVE MONITORING SESSION
        // BAND → SESSION → PATIENT
        // ========================================================

        const session = await MonitoringSession.findOne({
            band: band._id,
            status: "active",
        }).populate("patient");

        if (!session || !session.patient) {
            return res.status(409).json({
                success: false,
                message:
                    "No active monitoring session found for this band",
            });
        }

        const patient = session.patient;

        // ========================================================
        // EMERGENCY CONTACT
        // ========================================================

        const phone = patient.emergencyContact;

        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Emergency contact is missing",
            });
        }

        // ========================================================
        // DUPLICATE PROTECTION
        // Do NOT create a new event if there is already an active
        // emergency for this session. One session = one notification cycle.
        // ========================================================

        const existingActive = await EmergencyEvent.findOne({
            session: session._id,
            status: { $in: ["declared", "active", "alert_sent"] },
        });

        if (existingActive) {
            return res.status(200).json({
                success: true,
                message: "Emergency already active for this session",
                data: { event: existingActive, duplicate: true },
            });
        }

        // ========================================================
        // GPS VALIDATION (Request GPS -> Session lastLocation fallback)
        // ========================================================

        const bodyGps = validateGpsPayload({
            latitude,
            longitude,
            accuracyMeters: gpsAccuracy,
            timestamp: gpsCapturedAt,
            source: locationSource || "browser-geolocation",
        });

        const sessionGps =
            !bodyGps.valid &&
            session.lastLocation &&
            session.lastLocation.latitude !== null &&
            session.lastLocation.longitude !== null
                ? validateGpsPayload(session.lastLocation)
                : { valid: false };

        const resolvedGps = bodyGps.valid
            ? bodyGps
            : sessionGps.valid
              ? { ...sessionGps, source: sessionGps.source || "monitoring-session-cache" }
              : null;

        const hasGps = Boolean(resolvedGps);
        const locationStatus = resolvedGps
            ? classifyLocationStatus({
                  latitude: resolvedGps.latitude,
                  longitude: resolvedGps.longitude,
                  accuracyMeters: resolvedGps.accuracyMeters,
                  capturedAt: resolvedGps.capturedAt,
              })
            : "UNAVAILABLE";

        const resolvedMapsUrl = hasGps
            ? buildGoogleMapsUrl(resolvedGps.latitude, resolvedGps.longitude)
            : "";

        // ========================================================
        // SMS MESSAGE
        // ========================================================

        const patientName =
            `${patient.firstName} ${patient.lastName}`.trim();

        const detectionTime = new Date().toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
        });

        const { message } = buildEmergencySmsMessage({
            patientName,
            medJarvisId: patient.medJarvisId,
            emergencyType: type,
            detectionTime,
            latitude: resolvedGps?.latitude,
            longitude: resolvedGps?.longitude,
            accuracyMeters: resolvedGps?.accuracyMeters,
            capturedAt: resolvedGps?.capturedAt,
            locationStatus,
        });

        const mockState = isEmergencyCommunicationMocked(req, req.body);

        // ========================================================
        // CREATE EMERGENCY EVENT
        // ========================================================

        const event = await EmergencyEvent.create({
            patient: patient._id,
            band: band._id,
            session: session._id,
            type,
            severity,
            status: "declared",
            declaredAt: new Date(),
            message,
            spo2: spo2 || null,
            heartRate: heartRate || null,
            temperature: temperature || null,
            accelMagnitude: accelMagnitude || null,
            gyroMagnitude: gyroMagnitude || null,
            tilt: tilt || null,
            fallEventConfidence: fallEventConfidence || null,
            latitude: hasGps ? resolvedGps.latitude : null,
            longitude: hasGps ? resolvedGps.longitude : null,
            gpsAccuracy: hasGps ? resolvedGps.accuracyMeters : null,
            gpsCapturedAt: hasGps ? resolvedGps.capturedAt : null,
            locationStatus,
            locationSource: hasGps ? resolvedGps.source : "",
            googleMapsUrl: resolvedMapsUrl,
            isSimulated: Boolean(isSimulated || mockState.mocked),
        });

        // ========================================================
        // BROADCAST TO AMBULANCE STAFF ROOM
        // ========================================================

        try {
            const io = req.app.get("io");
            if (io) {
                const summary = {
                    eventId: event._id,
                    type: event.type,
                    severity: event.severity,
                    detectedAt: event.detectedAt,
                    declaredAt: event.declaredAt,
                    patientName,
                    medJarvisId: patient.medJarvisId,
                    locationAvailable: hasGps,
                    latitude: event.latitude,
                    longitude: event.longitude,
                    gpsAccuracy: event.gpsAccuracy,
                    gpsCapturedAt: event.gpsCapturedAt,
                    locationStatus: event.locationStatus,
                    googleMapsUrl: event.googleMapsUrl,
                };
                io.to("ambulance_staff").emit("newEmergencyIncident", summary);
            }
        } catch (socketErr) {
            console.warn("Socket broadcast error:", socketErr.message);
        }

        // ========================================================
        // DISPATCH SMS (FAIL-CLOSED MOCK GUARD + FAST2SMS)
        // ========================================================

        const smsResult = await dispatchEmergencySms({
            phone,
            message,
            req,
            body: req.body,
        });

        event.status = "active";
        event.smsStatus = smsResult.smsStatus;
        event.smsProvider = smsResult.provider;
        event.smsRequestId = smsResult.requestId || "";
        event.smsPayloadPreview = smsResult.payloadPreview || null;
        event.callStatus = smsResult.mocked ? "not_initiated" : "initiated";
        await event.save();

        // ========================================================
        // RETURN FULL PATIENT AND EVENT DATA TO FRONTEND
        // ========================================================

        const statusMessage = smsResult.mocked
            ? "Emergency event created (SMS mocked safely; no real SMS/call dispatched)"
            : smsResult.ok
              ? "Emergency event created and SMS accepted"
              : "Emergency event created (SMS delivery failed or unconfigured)";

        return res.status(201).json({
            success: true,
            message: statusMessage,
            data: {
                event,
                patient: {
                    name: patientName,
                    age: patient.age,
                    medJarvisId: patient.medJarvisId,
                    phone: patient.phone,
                    emergencyContact: phone,
                    photo: patient.photo || "",
                },
                smsStatus: event.smsStatus,
                smsProvider: event.smsProvider,
                smsMocked: Boolean(smsResult.mocked),
                smsPayloadPreview: smsResult.mocked ? smsResult.payloadPreview : undefined,
                callStatus: event.callStatus,
                emergencyContact: phone,
                googleMapsUrl: resolvedMapsUrl,
                locationStatus,
            },
        });

    } catch (error) {
        console.error("CREATE EMERGENCY ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to process emergency event",
        });
    }
};

// ============================================================
// RESOLVE EMERGENCY EVENT
// Called when user presses "I'M SAFE — STOP EMERGENCY"
// ============================================================

export const resolveEmergencyEvent = async (req, res) => {
    try {
        const { eventId } = req.params;

        if (!eventId) {
            return res.status(400).json({
                success: false,
                message: "eventId is required",
            });
        }

        const event = await EmergencyEvent.findById(eventId);

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Emergency event not found",
            });
        }

        // Already resolved — idempotent
        if (event.status === "resolved") {
            return res.status(200).json({
                success: true,
                message: "Emergency already resolved",
                data: event,
            });
        }

        event.status = "resolved";
        event.resolvedAt = new Date();

        await event.save();

        return res.status(200).json({
            success: true,
            message: "Emergency event resolved",
            data: event,
        });

    } catch (error) {
        console.error("RESOLVE EMERGENCY ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to resolve emergency event",
        });
    }
};

// ============================================================
// GET EMERGENCY EVENT BY ID
// Used by frontend to refresh state after declaration
// ============================================================

export const getEmergencyEvent = async (req, res) => {
    try {
        const { eventId } = req.params;

        const event = await EmergencyEvent.findById(eventId)
            .populate("patient")
            .populate("band")
            .populate("session");

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Emergency event not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: event,
        });

    } catch (error) {
        console.error("GET EMERGENCY ERROR:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to get emergency event",
        });
    }
};

// ============================================================
// GET ACTIVE EMERGENCIES — Ambulance Staff feed
// Returns unassigned events in actionable statuses.
// ============================================================

export const getActiveEmergencies = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Ambulance Staff only.",
            });
        }

        const events = await EmergencyEvent.find({
            status: { $in: ["declared", "active", "alert_sent"] },
            assignedAmbulance: null,
        })
            .populate("patient", "firstName lastName medJarvisId")
            .select(
                "patient type severity status detectedAt declaredAt latitude longitude gpsAccuracy gpsCapturedAt locationStatus googleMapsUrl assignedAmbulance transportStatus"
            )
            .sort({ declaredAt: -1 })
            .lean();

        const enriched = events.map((e) => {
            const hasCoords =
                typeof e.latitude === "number" &&
                typeof e.longitude === "number" &&
                Number.isFinite(e.latitude) &&
                Number.isFinite(e.longitude);

            const status = hasCoords
                ? classifyLocationStatus({
                      latitude: e.latitude,
                      longitude: e.longitude,
                      accuracyMeters: e.gpsAccuracy,
                      capturedAt: e.gpsCapturedAt || e.declaredAt,
                  })
                : "UNAVAILABLE";

            const mapsUrl = hasCoords
                ? e.googleMapsUrl || buildGoogleMapsUrl(e.latitude, e.longitude)
                : "";

            const patientName = e.patient
                ? `${e.patient.firstName || ""} ${e.patient.lastName || ""}`.trim()
                : "";

            return {
                _id: e._id,
                type: e.type,
                severity: e.severity,
                status: e.status,
                detectedAt: e.detectedAt,
                declaredAt: e.declaredAt,
                patientName: patientName || "Patient",
                medJarvisId: e.patient?.medJarvisId || null,
                locationAvailable: hasCoords,
                latitude: hasCoords ? e.latitude : null,
                longitude: hasCoords ? e.longitude : null,
                gpsAccuracy: hasCoords ? e.gpsAccuracy : null,
                gpsCapturedAt: hasCoords ? (e.gpsCapturedAt || e.declaredAt) : null,
                locationStatus: status,
                googleMapsUrl: mapsUrl,
                transportStatus: e.transportStatus,
            };
        });

        return res.json({ success: true, data: enriched });
    } catch (error) {
        console.error("getActiveEmergencies error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch active emergencies",
        });
    }
};

// ============================================================
// GET MY ASSIGNED CASE — single case for assigned ambulance staff
// ============================================================

export const getMyAssignedCase = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const profileId = req.user?.profileId;

        const event = await EmergencyEvent.findOne({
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
            .populate("patient", "firstName lastName medJarvisId bloodGroup age gender village district address emergencyContact phone")
            .populate("destinationHospital", "name address phone lat lon ambulanceEntrance")
            .populate("assignedAmbulance", "displayName employeeId phone")
            .lean();

        if (!event) {
            return res.json({ success: true, data: null });
        }

        const hasCoords =
            typeof event.latitude === "number" &&
            typeof event.longitude === "number" &&
            Number.isFinite(event.latitude) &&
            Number.isFinite(event.longitude);

        return res.json({
            success: true,
            data: {
                ...event,
                locationAvailable: hasCoords,
                locationStatus: hasCoords
                    ? classifyLocationStatus({
                          latitude: event.latitude,
                          longitude: event.longitude,
                          accuracyMeters: event.gpsAccuracy,
                          capturedAt: event.gpsCapturedAt || event.declaredAt,
                      })
                    : "UNAVAILABLE",
                googleMapsUrl: hasCoords
                    ? event.googleMapsUrl || buildGoogleMapsUrl(event.latitude, event.longitude)
                    : "",
            },
        });
    } catch (error) {
        console.error("getMyAssignedCase error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ============================================================
// ACCEPT EMERGENCY CASE — atomic first-wins assignment
// ============================================================

export const acceptEmergencyCase = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Ambulance Staff only.",
            });
        }

        const profileId = req.user?.profileId;
        const { id } = req.params;

        if (!profileId) {
            return res.status(401).json({
                success: false,
                message: "Profile ID not found in token.",
            });
        }

        // Check the responder profile exists
        const responderProfile = await Profile.findById(profileId);
        if (!responderProfile) {
            return res.status(404).json({
                success: false,
                message: "Responder profile not found.",
            });
        }

        // Atomic: only assign if NOT yet assigned
        const updated = await EmergencyEvent.findOneAndUpdate(
            {
                _id: id,
                status: { $in: ["declared", "active", "alert_sent"] },
                assignedAmbulance: null,
            },
            {
                $set: {
                    assignedAmbulance: profileId,
                    assignedAt: new Date(),
                    transportStatus: "accepted",
                },
            },
            { new: true }
        )
            .populate("patient", "firstName lastName medJarvisId bloodGroup age gender village district address emergencyContact phone")
            .populate("destinationHospital", "name address phone")
            .populate("assignedAmbulance", "displayName employeeId phone");

        if (!updated) {
            return res.status(409).json({
                success: false,
                message: "This case was already accepted by another unit.",
            });
        }

        // Notify ambulance_staff room that this incident is claimed
        try {
            const io = req.app.get("io");
            if (io) {
                io.to("ambulance_staff").emit("incidentClaimed", {
                    eventId: updated._id,
                    claimedBy: responderProfile.displayName || "Ambulance Staff",
                });
            }
        } catch (socketErr) {
            console.warn("Socket incidentClaimed emit error:", socketErr.message);
        }

        // Audit log
        try {
            await AuditLog.create({
                user: req.user?.accountId || profileId,
                profile: profileId,
                role: "Ambulance Staff",
                action: "EMERGENCY_CASE_ACCEPTED",
                actionCategory: "EMERGENCY_ACCESS",
                details: `Ambulance Staff accepted emergency case ${updated._id}.`,
                isEmergency: true,
                result: "SUCCESS",
            });
        } catch (auditErr) {
            console.warn("Accept emergency audit failed:", auditErr.message);
        }

        return res.json({
            success: true,
            message: "Emergency case accepted.",
            data: updated,
        });
    } catch (error) {
        console.error("acceptEmergencyCase error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ============================================================
// UPDATE TRANSPORT STATUS
// Only the assigned ambulance staff can update status.
// ============================================================

const VALID_STATUS_TRANSITIONS = {
    accepted: ["en_route_patient"],
    en_route_patient: ["arrived_patient"],
    arrived_patient: ["patient_picked_up"],
    patient_picked_up: ["en_route_hospital"],
    en_route_hospital: ["arrived_hospital"],
    arrived_hospital: ["handed_over"],
};

export const updateTransportStatus = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const profileId = req.user?.profileId;
        const { id } = req.params;
        const { transportStatus: newStatus } = req.body;

        if (!newStatus) {
            return res.status(400).json({
                success: false,
                message: "transportStatus is required.",
            });
        }

        const event = await EmergencyEvent.findById(id);

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Emergency event not found.",
            });
        }

        // Ownership check — only the assigned staff can update
        if (event.assignedAmbulance?.toString() !== profileId?.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You are not assigned to this case.",
            });
        }

        // Validate transition
        const allowedNext =
            VALID_STATUS_TRANSITIONS[event.transportStatus] || [];

        if (!allowedNext.includes(newStatus)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status transition: ${event.transportStatus} → ${newStatus}. Allowed: ${allowedNext.join(", ") || "none"}`,
            });
        }

        event.transportStatus = newStatus;
        await event.save();

        // Notify incident room
        try {
            const io = req.app.get("io");
            if (io) {
                io.to(`incident_${id}`).emit("transportStatusUpdated", {
                    eventId: id,
                    transportStatus: newStatus,
                });
            }
        } catch (socketErr) {
            console.warn("Socket status emit error:", socketErr.message);
        }

        return res.json({
            success: true,
            message: `Transport status updated to "${newStatus}".`,
            data: event,
        });
    } catch (error) {
        console.error("updateTransportStatus error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ============================================================
// UPDATE DESTINATION HOSPITAL
// ============================================================

export const updateDestination = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const profileId = req.user?.profileId;
        const { id } = req.params;
        const { hospitalId } = req.body;

        if (!hospitalId) {
            return res.status(400).json({
                success: false,
                message: "hospitalId is required.",
            });
        }

        const event = await EmergencyEvent.findById(id);

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Emergency event not found.",
            });
        }

        if (event.assignedAmbulance?.toString() !== profileId?.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You are not assigned to this case.",
            });
        }

        const hospital = await Hospital.findById(hospitalId);

        if (!hospital || hospital.status !== "Active") {
            return res.status(404).json({
                success: false,
                message: "Hospital not found or inactive.",
            });
        }

        if (!hospital.isLocationVerified) {
            return res.status(400).json({
                success: false,
                message:
                    "Selected hospital does not have a verified GPS location.",
            });
        }

        event.destinationHospital = hospital._id;
        await event.save();

        return res.json({
            success: true,
            message: "Destination hospital set.",
            data: {
                eventId: event._id,
                destinationHospital: {
                    _id: hospital._id,
                    name: hospital.name,
                    address: hospital.address,
                    phone: hospital.phone,
                    lat: hospital.location?.coordinates?.[1] || null,
                    lon: hospital.location?.coordinates?.[0] || null,
                    ambulanceEntrance: hospital.ambulanceEntrance,
                },
            },
        });
    } catch (error) {
        console.error("updateDestination error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ============================================================
// ADD HANDOVER NOTES
// Called when transportStatus = "arrived_hospital"
// ============================================================

export const addHandover = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const profileId = req.user?.profileId;
        const { id } = req.params;
        const { handoverNotes } = req.body;

        if (!handoverNotes || !handoverNotes.trim()) {
            return res.status(400).json({
                success: false,
                message: "handoverNotes is required.",
            });
        }

        const event = await EmergencyEvent.findById(id);

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Emergency event not found.",
            });
        }

        if (event.assignedAmbulance?.toString() !== profileId?.toString()) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You are not assigned to this case.",
            });
        }

        if (event.transportStatus !== "arrived_hospital") {
            return res.status(400).json({
                success: false,
                message:
                    "Handover is only allowed when transportStatus is 'arrived_hospital'.",
            });
        }

        event.handoverNotes = handoverNotes.trim();
        event.handoverAt = new Date();
        event.handoverBy = profileId;
        event.transportStatus = "handed_over";

        await event.save();

        // Audit
        try {
            await AuditLog.create({
                user: req.user?.accountId || profileId,
                profile: profileId,
                role: "Ambulance Staff",
                action: "EMERGENCY_PATIENT_HANDED_OVER",
                actionCategory: "EMERGENCY_ACCESS",
                details: `Patient handed over for emergency case ${id}.`,
                isEmergency: true,
                result: "SUCCESS",
            });
        } catch (auditErr) {
            console.warn("Handover audit failed:", auditErr.message);
        }

        return res.json({
            success: true,
            message: "Patient handover recorded.",
            data: event,
        });
    } catch (error) {
        console.error("addHandover error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};

// ============================================================
// GET EMERGENCY HISTORY — Ambulance Staff completed cases
// ============================================================

export const getEmergencyHistory = async (req, res) => {
    try {
        if (req.user?.role !== "Ambulance Staff") {
            return res.status(403).json({
                success: false,
                message: "Access denied.",
            });
        }

        const profileId = req.user?.profileId;
        const page = parseInt(req.query.page) || 1;
        const limit = Math.min(parseInt(req.query.limit) || 20, 50);
        const skip = (page - 1) * limit;

        const events = await EmergencyEvent.find({
            assignedAmbulance: profileId,
            transportStatus: { $in: ["handed_over"] },
        })
            .populate("patient", "firstName lastName medJarvisId bloodGroup age gender")
            .populate("destinationHospital", "name address")
            .select("-band -session")
            .sort({ handoverAt: -1, updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await EmergencyEvent.countDocuments({
            assignedAmbulance: profileId,
            transportStatus: { $in: ["handed_over"] },
        });

        return res.json({
            success: true,
            data: events,
            pagination: {
                total,
                page,
                limit,
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error("getEmergencyHistory error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message });
    }
};
