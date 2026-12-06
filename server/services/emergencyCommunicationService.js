import {
    buildGoogleMapsUrl,
    classifyLocationStatus,
    isValidCoordinatePair,
} from "../utils/locationUtils.js";

function maskPhoneNumber(phone) {
    const str = String(phone || "").trim();
    if (!str) return "unknown";
    if (str.length <= 4) return "****";
    return `${"*".repeat(str.length - 4)}${str.slice(-4)}`;
}

export function isEmergencyCommunicationMocked(req = null, body = {}) {
    const commModeEnv = String(process.env.EMERGENCY_COMM_MODE || "").trim().toLowerCase();
    const disableEnv = String(process.env.DISABLE_REAL_EMERGENCY_COMMS || "").trim().toLowerCase();
    const nodeEnv = String(process.env.NODE_ENV || "").trim().toLowerCase();
    const headerMode = String(req?.headers?.["x-medjarvis-comm-mode"] || "").trim().toLowerCase();

    if (commModeEnv === "mock") {
        return { mocked: true, reason: "EMERGENCY_COMM_MODE=mock" };
    }
    if (disableEnv === "true" || disableEnv === "1") {
        return { mocked: true, reason: "DISABLE_REAL_EMERGENCY_COMMS enabled" };
    }
    if (nodeEnv === "test") {
        return { mocked: true, reason: "NODE_ENV=test" };
    }
    if (body?.isSimulated === true || body?.mockSms === true) {
        return { mocked: true, reason: "Simulated test event flag" };
    }
    if (headerMode === "mock") {
        return { mocked: true, reason: "x-medjarvis-comm-mode=mock header" };
    }

    return { mocked: false, reason: null };
}

export function buildEmergencySmsMessage({
    patientName,
    medJarvisId,
    emergencyType = "fall",
    detectionTime,
    latitude,
    longitude,
    accuracyMeters,
    capturedAt,
    locationStatus,
}) {
    const timeLabel =
        detectionTime ||
        new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    const typeLabel =
        String(emergencyType || "fall").toLowerCase() === "sos"
            ? "Emergency SOS alert triggered."
            : "Possible fall/emergency detected.";

    const hasValidCoords = isValidCoordinatePair(
        Number(latitude),
        Number(longitude)
    );
    const mapsUrl = hasValidCoords
        ? buildGoogleMapsUrl(Number(latitude), Number(longitude))
        : "";

    let locationBlock = "\nLocation: GPS unavailable at time of emergency";
    if (hasValidCoords && mapsUrl) {
        const computedStatus =
            locationStatus ||
            classifyLocationStatus({
                latitude: Number(latitude),
                longitude: Number(longitude),
                accuracyMeters:
                    typeof accuracyMeters === "number" ? accuracyMeters : null,
                capturedAt,
            });
        const accuracyText =
            typeof accuracyMeters === "number" && Number.isFinite(accuracyMeters)
                ? `±${Math.round(accuracyMeters)}m`
                : "unknown accuracy";
        const capturedText = capturedAt
            ? new Date(capturedAt).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
              })
            : timeLabel;
        const statusPrefix =
            computedStatus === "STALE_LAST_KNOWN"
                ? "Last Known Location (may be outdated)"
                : computedStatus === "FRESH_APPROXIMATE"
                  ? "Approximate Location"
                  : "Live Location";

        locationBlock =
            `\n${statusPrefix}: ${Number(latitude).toFixed(6)}, ${Number(longitude).toFixed(6)} (${accuracyText})` +
            `\nLocation Time: ${capturedText}` +
            `\nMap: ${mapsUrl}`;
    }

    const message =
        `MEDJARVIS EMERGENCY\n\n` +
        `Patient: ${patientName}\n` +
        `${typeLabel}\n` +
        `Time: ${timeLabel}\n` +
        `MedJarvis ID: ${medJarvisId || "N/A"}` +
        locationBlock +
        `\n\nPlease check immediately.\n\n` +
        `— MedJarvis`;

    return { message, mapsUrl };
}

export async function dispatchEmergencySms({
    phone,
    message,
    req = null,
    body = {},
}) {
    const mockCheck = isEmergencyCommunicationMocked(req, body);
    const maskedRecipient = maskPhoneNumber(phone);

    if (mockCheck.mocked) {
        const mockRequestId = `MOCK-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 7)
            .toUpperCase()}`;
        console.log(
            `[EMERGENCY COMM GUARD] External SMS blocked (${mockCheck.reason}). Recipient=${maskedRecipient}, RequestId=${mockRequestId}`
        );
        return {
            ok: true,
            mocked: true,
            smsStatus: "mocked",
            provider: "mock-guard",
            requestId: mockRequestId,
            payloadPreview: {
                toMasked: maskedRecipient,
                messageLength: String(message || "").length,
                message,
                reason: mockCheck.reason,
            },
            raw: {
                return: true,
                mocked: true,
                reason: mockCheck.reason,
                request_id: mockRequestId,
            },
        };
    }

    if (!process.env.FAST2SMS_API_KEY) {
        return {
            ok: false,
            mocked: false,
            smsStatus: "failed",
            provider: "fast2sms",
            requestId: "",
            payloadPreview: {
                toMasked: maskedRecipient,
                messageLength: String(message || "").length,
                reason: "FAST2SMS_API_KEY missing",
            },
            raw: null,
        };
    }

    try {
        const smsResponse = await fetch("https://www.fast2sms.com/dev/bulkV2", {
            method: "POST",
            headers: {
                Authorization: process.env.FAST2SMS_API_KEY,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                route: "q",
                message,
                numbers: phone,
                sms_details: "1",
            }),
        });

        const smsData = await smsResponse.json();
        const ok = Boolean(smsResponse.ok && smsData?.return !== false);

        return {
            ok,
            mocked: false,
            smsStatus: ok ? "accepted" : "failed",
            provider: "fast2sms",
            requestId: smsData?.request_id || "",
            payloadPreview: {
                toMasked: maskedRecipient,
                messageLength: String(message || "").length,
            },
            raw: smsData,
        };
    } catch (error) {
        console.error("Fast2SMS dispatch error:", error.message);
        return {
            ok: false,
            mocked: false,
            smsStatus: "failed",
            provider: "fast2sms",
            requestId: "",
            payloadPreview: {
                toMasked: maskedRecipient,
                error: error.message,
            },
            raw: null,
        };
    }
}

