// Shared patient monitoring GPS tracker with permission inspection,
// watchPosition lifecycle, staleness/accuracy validation, and cleanup.

const MAX_FRESH_LOCATION_AGE_MS = 120000; // 2 minutes
const ACCURATE_THRESHOLD_METERS = 50;

let activeWatchId = null;
let permissionListenerBound = false;
let latestPatientLocation = null;

export function isGeolocationSupported() {
    return (
        typeof navigator !== "undefined" &&
        "geolocation" in navigator &&
        typeof navigator.geolocation.getCurrentPosition === "function"
    );
}

export async function queryLocationPermissionState() {
    if (!isGeolocationSupported()) return "unsupported";
    if (navigator.permissions?.query) {
        try {
            const status = await navigator.permissions.query({ name: "geolocation" });
            return status.state; // "granted" | "prompt" | "denied"
        } catch {
            return "prompt";
        }
    }
    return "prompt";
}

export function classifyClientLocation(loc) {
    if (
        !loc ||
        typeof loc.latitude !== "number" ||
        typeof loc.longitude !== "number" ||
        !Number.isFinite(loc.latitude) ||
        !Number.isFinite(loc.longitude)
    ) {
        return { status: "UNAVAILABLE", label: "Location unavailable" };
    }

    const ts = loc.timestamp ? new Date(loc.timestamp).getTime() : 0;
    const ageMs = ts ? Math.max(0, Date.now() - ts) : Infinity;

    if (ageMs > MAX_FRESH_LOCATION_AGE_MS) {
        return {
            status: "STALE_LAST_KNOWN",
            label: "Last known location (stale)",
        };
    }

    if (
        typeof loc.accuracyMeters === "number" &&
        loc.accuracyMeters <= ACCURATE_THRESHOLD_METERS
    ) {
        return {
            status: "FRESH_ACCURATE",
            label: `Live GPS (±${Math.round(loc.accuracyMeters)}m)`,
        };
    }

    return {
        status: "FRESH_APPROXIMATE",
        label: loc.accuracyMeters
            ? `Approximate location (±${Math.round(loc.accuracyMeters)}m)`
            : "Approximate location",
    };
}

export function normalizeGeolocationPosition(pos) {
    if (!pos?.coords) return null;
    const { latitude, longitude, accuracy } = pos.coords;
    if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null;
    }

    const record = {
        latitude,
        longitude,
        accuracyMeters:
            typeof accuracy === "number" && Number.isFinite(accuracy)
                ? Math.round(accuracy)
                : null,
        timestamp: new Date(pos.timestamp || Date.now()).toISOString(),
        source: "browser-geolocation",
    };
    const cls = classifyClientLocation(record);
    record.availabilityStatus = cls.status;
    latestPatientLocation = record;
    return record;
}

export function getLatestTrackedLocation() {
    return latestPatientLocation;
}

export function clearTrackedLocation() {
    latestPatientLocation = null;
}

export function stopLocationWatcher() {
    if (
        activeWatchId !== null &&
        typeof navigator !== "undefined" &&
        navigator.geolocation?.clearWatch
    ) {
        navigator.geolocation.clearWatch(activeWatchId);
    }
    activeWatchId = null;
}

export function requestSingleLocationFix(options = {}) {
    return new Promise((resolve) => {
        if (!isGeolocationSupported()) {
            resolve({
                ok: false,
                code: "UNSUPPORTED",
                message: "This browser does not support Geolocation.",
            });
            return;
        }

        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            // Device may still return cached GPS hardware fix offline; try quickly
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const record = normalizeGeolocationPosition(pos);
                if (!record) {
                    resolve({
                        ok: false,
                        code: "INVALID",
                        message: "Browser returned invalid coordinates.",
                    });
                    return;
                }
                resolve({ ok: true, location: record });
            },
            (err) => {
                let code = "UNAVAILABLE";
                let message = "Location unavailable.";
                if (err?.code === 1) {
                    code = "PERMISSION_DENIED";
                    message =
                        "Location permission denied. Emergency alerts may not contain your location.";
                } else if (err?.code === 2) {
                    code = "POSITION_UNAVAILABLE";
                    message =
                        "GPS signal unavailable. Check device location services.";
                } else if (err?.code === 3) {
                    code = "TIMEOUT";
                    message = "Location request timed out.";
                }
                resolve({ ok: false, code, message });
            },
            {
                enableHighAccuracy: true,
                maximumAge: 15000,
                timeout: 10000,
                ...options,
            }
        );
    });
}

export function startLocationWatcher({ onUpdate, onError, onPermissionRevoked } = {}) {
    if (!isGeolocationSupported()) {
        onError?.({
            code: "UNSUPPORTED",
            message: "Browser geolocation is not supported on this device.",
        });
        return () => {};
    }

    // Prevent duplicate watchers
    stopLocationWatcher();

    activeWatchId = navigator.geolocation.watchPosition(
        (pos) => {
            const record = normalizeGeolocationPosition(pos);
            if (record) {
                onUpdate?.(record);
            }
        },
        (err) => {
            let code = "UNAVAILABLE";
            let message = "Location tracking unavailable.";
            if (err?.code === 1) {
                code = "PERMISSION_DENIED";
                message =
                    "Location permission was denied or revoked. Emergency alerts will mark location as unavailable.";
                stopLocationWatcher();
            } else if (err?.code === 2) {
                code = "POSITION_UNAVAILABLE";
                message = "Location temporarily unavailable (weak GPS/network signal).";
            } else if (err?.code === 3) {
                code = "TIMEOUT";
                message = "Location fix timed out; retaining last known update.";
            }
            onError?.({ code, message });
        },
        {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: 15000,
        }
    );

    if (!permissionListenerBound && navigator.permissions?.query) {
        permissionListenerBound = true;
        navigator.permissions
            .query({ name: "geolocation" })
            .then((permStatus) => {
                permStatus.onchange = () => {
                    if (permStatus.state === "denied") {
                        stopLocationWatcher();
                        onPermissionRevoked?.();
                    }
                };
            })
            .catch(() => {});
    }

    return stopLocationWatcher;
}

