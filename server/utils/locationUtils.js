export const MAX_FRESH_LOCATION_AGE_MS =
    Number(process.env.GPS_MAX_AGE_MS) > 0
        ? Number(process.env.GPS_MAX_AGE_MS)
        : 120000; // 2 minutes default freshness window

export const ACCURATE_THRESHOLD_METERS = 50;
export const APPROXIMATE_THRESHOLD_METERS = 500;

export function isValidCoordinatePair(latitude, longitude) {
    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
    ) {
        return false;
    }
    if (latitude < -90 || latitude > 90) return false;
    if (longitude < -180 || longitude > 180) return false;
    return true;
}

export function validateGpsPayload(input = {}) {
    const rawLat = input.latitude;
    const rawLon = input.longitude;

    if (
        rawLat === undefined ||
        rawLat === null ||
        rawLon === undefined ||
        rawLon === null ||
        rawLat === "" ||
        rawLon === ""
    ) {
        return { valid: false, reason: "Missing latitude or longitude." };
    }

    const latitude = Number(rawLat);
    const longitude = Number(rawLon);

    if (!isValidCoordinatePair(latitude, longitude)) {
        return { valid: false, reason: "Latitude/longitude out of valid WGS84 bounds." };
    }

    let accuracyMeters = null;
    const rawAcc = input.accuracyMeters ?? input.gpsAccuracy;
    if (rawAcc !== undefined && rawAcc !== null && rawAcc !== "") {
        const parsedAcc = Number(rawAcc);
        if (!Number.isFinite(parsedAcc) || parsedAcc < 0 || parsedAcc > 100000) {
            return { valid: false, reason: "Invalid GPS accuracy value." };
        }
        accuracyMeters = Math.round(parsedAcc);
    }

    let capturedAt = new Date();
    const rawTs = input.timestamp ?? input.gpsCapturedAt;
    if (rawTs) {
        const dt = new Date(rawTs);
        if (Number.isNaN(dt.getTime())) {
            return { valid: false, reason: "Invalid GPS timestamp." };
        }
        // Prevent future-dated spoof timestamps (> 60s ahead)
        if (dt.getTime() > Date.now() + 60000) {
            capturedAt = new Date();
        } else {
            capturedAt = dt;
        }
    }

    const source =
        typeof input.source === "string" && input.source.trim()
            ? input.source.trim().slice(0, 64)
            : "browser-geolocation";

    return {
        valid: true,
        latitude,
        longitude,
        accuracyMeters,
        capturedAt,
        source,
    };
}

export function classifyLocationStatus({
    latitude,
    longitude,
    accuracyMeters,
    capturedAt,
    now = Date.now(),
}) {
    if (!isValidCoordinatePair(latitude, longitude)) {
        return "UNAVAILABLE";
    }

    const tsMs = capturedAt ? new Date(capturedAt).getTime() : NaN;
    const ageMs = Number.isFinite(tsMs) ? Math.max(0, now - tsMs) : Infinity;

    if (ageMs > MAX_FRESH_LOCATION_AGE_MS) {
        return "STALE_LAST_KNOWN";
    }

    if (
        typeof accuracyMeters === "number" &&
        Number.isFinite(accuracyMeters) &&
        accuracyMeters <= ACCURATE_THRESHOLD_METERS
    ) {
        return "FRESH_ACCURATE";
    }

    if (
        typeof accuracyMeters === "number" &&
        Number.isFinite(accuracyMeters) &&
        accuracyMeters > APPROXIMATE_THRESHOLD_METERS
    ) {
        return "FRESH_APPROXIMATE";
    }

    return "FRESH_APPROXIMATE";
}

export function buildGoogleMapsUrl(latitude, longitude) {
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!isValidCoordinatePair(lat, lon)) {
        return "";
    }
    // Format fixed to 6 decimal places (~0.11m precision) in exact LAT,LON order
    return `https://www.google.com/maps?q=${lat.toFixed(6)},${lon.toFixed(6)}`;
}

