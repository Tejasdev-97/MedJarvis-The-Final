/**
 * AmbulanceNavigationMap.jsx
 *
 * Shows live ambulance navigation:
 *   - Ambulance position (blue)
 *   - Patient / pickup position (red)
 *   - Optional destination hospital (green)
 *   - OSRM road route polyline
 *   - ETA, distance, turn instructions
 *   - Offline fallback: straight dashed line
 *
 * Props:
 *   incidentId        string    Emergency event _id
 *   patientCoords     { lat, lon } | null
 *   destCoords        { lat, lon } | null   Hospital destination
 *   ambulanceCoords   { lat, lon } | null   Live ambulance GPS
 *   onRouteUpdated    function(route)        Optional callback
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { Navigation, Clock, MapPin, AlertTriangle, RefreshCw } from "lucide-react";
import MedJarvisMap from "../map/MedJarvisMap";
import api from "../../services/api";

// Cross-track distance in metres for deviation detection
function crossTrackDistanceM(lat, lon, lat1, lon1, lat2, lon2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const R = 6371000;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const d13 = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    const bearing13 = Math.atan2(
        Math.sin(toRad(lon2 - lon1)) * Math.cos(toRad(lat2)),
        Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
            Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lon2 - lon1))
    );
    const bearing12 = Math.atan2(
        Math.sin(toRad(lon - lon1)) * Math.cos(toRad(lat)),
        Math.cos(toRad(lat1)) * Math.sin(toRad(lat)) -
            Math.sin(toRad(lat1)) * Math.cos(toRad(lat)) * Math.cos(toRad(lon - lon1))
    );

    return Math.abs(Math.asin(Math.sin(d13 / R) * Math.sin(bearing13 - bearing12)) * R);
}

function formatDuration(seconds) {
    if (!seconds) return "—";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins > 0 ? `${mins} min ${secs}s` : `${secs}s`;
}

function formatDistance(metres) {
    if (!metres) return "—";
    return metres >= 1000
        ? `${(metres / 1000).toFixed(1)} km`
        : `${Math.round(metres)} m`;
}

const REROUTE_COOLDOWN_MS = 10000;
const DEVIATION_THRESHOLD_M = 50;

export default function AmbulanceNavigationMap({
    incidentId,
    patientCoords,
    destCoords,
    ambulanceCoords,
    onRouteUpdated,
}) {
    const [route, setRoute] = useState(null);
    const [offline, setOffline] = useState(false);
    const [loading, setLoading] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const lastRerouteAt = useRef(0);
    const prevAmbCoords = useRef(null);

    const targetCoords = destCoords || patientCoords;

    // ── Fetch route from OSRM proxy ──────────────────────────────
    const fetchRoute = useCallback(
        async (origin) => {
            if (!origin || !targetCoords) return;

            setLoading(true);
            try {
                const res = await api.get(
                    `/navigation/route?originLat=${origin.lat}&originLon=${origin.lon}&destLat=${targetCoords.lat}&destLon=${targetCoords.lon}`
                );

                const r = res.data.data;
                setRoute(r);
                setOffline(false);
                setLastUpdated(new Date());
                if (onRouteUpdated) onRouteUpdated(r);
            } catch {
                setOffline(true);
            } finally {
                setLoading(false);
            }
        },
        [targetCoords, onRouteUpdated]
    );

    // ── Initial route fetch ──────────────────────────────────────
    useEffect(() => {
        if (ambulanceCoords && targetCoords) {
            fetchRoute(ambulanceCoords);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Reroute when ambulance deviates ──────────────────────────
    useEffect(() => {
        if (!ambulanceCoords || !targetCoords || !route) return;

        const prev = prevAmbCoords.current;
        prevAmbCoords.current = ambulanceCoords;

        const coords = route.geometry?.coordinates || [];
        if (coords.length < 2) return;

        // Check cross-track deviation against first route segment
        const [p1Lon, p1Lat] = coords[0];
        const [p2Lon, p2Lat] = coords[Math.min(1, coords.length - 1)];

        const deviation = crossTrackDistanceM(
            ambulanceCoords.lat,
            ambulanceCoords.lon,
            p1Lat,
            p1Lon,
            p2Lat,
            p2Lon
        );

        const now = Date.now();
        if (
            deviation > DEVIATION_THRESHOLD_M &&
            now - lastRerouteAt.current > REROUTE_COOLDOWN_MS
        ) {
            lastRerouteAt.current = now;
            fetchRoute(ambulanceCoords);
        }
    }, [ambulanceCoords, fetchRoute, route]);

    // ── Build polyline from route ────────────────────────────────
    let polylinePoints = [];
    if (route?.geometry?.coordinates) {
        polylinePoints = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
    } else if (offline && ambulanceCoords && targetCoords) {
        // Dashed fallback: straight line
        polylinePoints = [
            [ambulanceCoords.lat, ambulanceCoords.lon],
            [targetCoords.lat, targetCoords.lon],
        ];
    }

    // ── Map markers ──────────────────────────────────────────────
    const markers = [];
    if (ambulanceCoords) {
        markers.push({
            id: "ambulance",
            lat: ambulanceCoords.lat,
            lon: ambulanceCoords.lon,
            popup: "<b>🚑 Ambulance</b>",
        });
    }
    if (patientCoords) {
        markers.push({
            id: "patient",
            lat: patientCoords.lat,
            lon: patientCoords.lon,
            popup: "<b>🔴 Patient</b>",
        });
    }
    if (destCoords) {
        markers.push({
            id: "hospital",
            lat: destCoords.lat,
            lon: destCoords.lon,
            popup: "<b>🏥 Destination Hospital</b>",
        });
    }

    const mapCenter = ambulanceCoords
        ? [ambulanceCoords.lat, ambulanceCoords.lon]
        : patientCoords
        ? [patientCoords.lat, patientCoords.lon]
        : [20.5937, 78.9629];

    return (
        <div className="space-y-3">
            {/* Status bar */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm flex-wrap">
                    {route && (
                        <>
                            <span className="flex items-center gap-1.5 font-bold text-[#2D6A4F] dark:text-emerald-400 bg-[#E5F6EA] dark:bg-emerald-950/70 px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800">
                                <Clock size={13} />
                                ETA: {formatDuration(route.duration)}
                            </span>
                            <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
                                <Navigation size={13} className="text-[#2D6A4F] dark:text-emerald-400" />
                                Distance: {formatDistance(route.distance)}
                            </span>
                        </>
                    )}
                    {offline && (
                        <span className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/70 px-2.5 py-1 rounded-xl border border-amber-200 dark:border-amber-800">
                            <AlertTriangle size={13} />
                            Road routing unavailable — straight line preview
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    {lastUpdated && (
                        <span className="text-[11px] font-medium text-slate-400">
                            Synced {lastUpdated.toLocaleTimeString()}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => ambulanceCoords && fetchRoute(ambulanceCoords)}
                        disabled={loading || !ambulanceCoords}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E5F6EA] hover:bg-[#D8F3DC] dark:bg-emerald-950/80 dark:hover:bg-emerald-900 text-[#164B45] dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 text-xs font-bold disabled:opacity-50 transition cursor-pointer"
                    >
                        <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
                        Reroute
                    </button>
                </div>
            </div>

            {/* Map */}
            <div className="rounded-2xl overflow-hidden border border-[#E8E0D5] dark:border-slate-800 shadow-sm">
                <MedJarvisMap
                    center={mapCenter}
                    zoom={14}
                    markers={markers}
                    polyline={polylinePoints}
                    polylineColor={offline ? "#d97706" : "#2D6A4F"}
                    style={{ width: "100%", height: "360px" }}
                />
            </div>

            {/* Turn instructions */}
            {route?.steps && route.steps.length > 0 && (
                <div className="bg-[#FAF7F2]/60 dark:bg-slate-800/40 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-4">
                    <p className="text-xs font-bold font-serif text-slate-800 dark:text-slate-200 mb-2 uppercase tracking-wide">
                        Turn-By-Turn Route Guidance
                    </p>
                    <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {route.steps.slice(0, 8).map((step, i) => (
                            <li
                                key={i}
                                className="flex items-start gap-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                                <MapPin size={12} className="mt-0.5 shrink-0 text-[#2D6A4F] dark:text-emerald-400" />
                                <span>
                                    {step.maneuver?.instruction ||
                                        step.name ||
                                        "Continue on current road"}
                                    {step.distance > 0 &&
                                        ` (${formatDistance(step.distance)})`}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

