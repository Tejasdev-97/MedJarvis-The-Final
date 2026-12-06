/**
 * EmergencyCasesPage.jsx
 *
 * Ambulance Staff — Live emergency case feed, navigation, hospital
 * recommendations, and patient handover.
 *
 * Demonstration Mode banner is shown when VITE_DEMO_MODE=true.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { io } from "socket.io-client";
import {
    AlertTriangle,
    CheckCircle,
    Ambulance,
    MapPin,
    Clock,
    Navigation,
    ChevronRight,
    ChevronDown,
    FileText,
    History,
    RefreshCw,
    Info,
    Heart,
    PhoneCall,
    Building2,
    ExternalLink,
} from "lucide-react";

import api from "../services/api";
import AmbulanceNavigationMap from "../components/navigation/AmbulanceNavigationMap";
import {
    enqueueLocationUpdate,
    getPendingLocationUpdates,
    removeSyncedUpdates,
    flushPendingUpdates,
    clearUpdatesForIncident,
} from "../utils/offlineGpsQueue";

const IS_DEMO = import.meta.env.VITE_DEMO_MODE === "true";

const TRANSPORT_LABELS = {
    pending: "Pending",
    accepted: "Case Accepted",
    en_route_patient: "En Route to Patient",
    arrived_patient: "Arrived at Patient",
    patient_picked_up: "Patient Picked Up",
    en_route_hospital: "En Route to Hospital",
    arrived_hospital: "Arrived at Hospital",
    handed_over: "Patient Handed Over",
};

const NEXT_STATUS = {
    accepted: "en_route_patient",
    en_route_patient: "arrived_patient",
    arrived_patient: "patient_picked_up",
    patient_picked_up: "en_route_hospital",
    en_route_hospital: "arrived_hospital",
};

const SEVERITY_COLORS = {
    HIGH: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800",
    MEDIUM: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    LOW: "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800",
};

function timeAgo(date) {
    if (!date) return "—";
    const diff = Math.floor((Date.now() - new Date(date)) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
}

const LOCATION_STATUS_META = {
    FRESH_ACCURATE: {
        label: "Live / Recent",
        badgeClass:
            "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    },
    FRESH_APPROXIMATE: {
        label: "Approximate",
        badgeClass:
            "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    },
    STALE_LAST_KNOWN: {
        label: "Last Known",
        badgeClass:
            "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800",
    },
    UNAVAILABLE: {
        label: "Unavailable",
        badgeClass:
            "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    },
};

function getLocationMeta(record) {
    const hasCoords =
        typeof record?.latitude === "number" &&
        typeof record?.longitude === "number" &&
        Number.isFinite(record.latitude) &&
        Number.isFinite(record.longitude);

    const status = hasCoords
        ? record.locationStatus || "FRESH_APPROXIMATE"
        : "UNAVAILABLE";

    const mapsUrl = hasCoords
        ? record.googleMapsUrl ||
        `https://www.google.com/maps?q=${record.latitude.toFixed(6)},${record.longitude.toFixed(6)}`
        : "";

    const meta = LOCATION_STATUS_META[status] || LOCATION_STATUS_META.UNAVAILABLE;
    return { hasCoords, status, mapsUrl, ...meta };
}

export default function EmergencyCasesPage() {
    // ── State ────────────────────────────────────────────────────
    const [searchParams, setSearchParams] = useSearchParams();
    const [incidents, setIncidents] = useState([]);
    const [loadingFeed, setLoadingFeed] = useState(true);
    const [feedError, setFeedError] = useState("");

    const [activeCase, setActiveCase] = useState(null);
    const activeCaseRef = useRef(null);
    const offlineGpsQueue = useRef([]);

    useEffect(() => {
        activeCaseRef.current = activeCase;
    }, [activeCase]);
    const [acceptingId, setAcceptingId] = useState(null);
    const [acceptError, setAcceptError] = useState({});

    const initialView = searchParams.get("view") || "feed";
    const [view, setView] = useState(initialView); // "feed" | "case" | "history"

    useEffect(() => {
        const urlView = searchParams.get("view");
        if (urlView === "history") {
            setView("history");
            loadHistory();
        } else if (urlView === "feed") {
            setView("feed");
            loadFeed();
        } else if (urlView === "case") {
            setView("case");
        }
    }, [searchParams]);

    // Transport lifecycle
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [statusError, setStatusError] = useState("");

    // Hospital recommendations
    const [hospitals, setHospitals] = useState([]);
    const [loadingHospitals, setLoadingHospitals] = useState(false);
    const [hospitalError, setHospitalError] = useState("");
    const [settingDest, setSettingDest] = useState(false);

    // Handover
    const [handoverNotes, setHandoverNotes] = useState("");
    const [submittingHandover, setSubmittingHandover] = useState(false);
    const [handoverError, setHandoverError] = useState("");

    // History
    const [history, setHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    // Navigation / GPS
    const [ambulanceCoords, setAmbulanceCoords] = useState(null);
    const watchRef = useRef(null);

    // Socket
    const socketRef = useRef(null);

    // ── Load active case on mount ────────────────────────────────
    useEffect(() => {
        loadMyCase();
        loadFeed();
        setupSocket();
        startGPS();

        return () => {
            if (socketRef.current) socketRef.current.disconnect();
            if (watchRef.current !== null)
                navigator.geolocation.clearWatch(watchRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── GPS tracking ─────────────────────────────────────────────
    function startGPS() {
        if (!navigator.geolocation) return;
        watchRef.current = navigator.geolocation.watchPosition(
            (pos) => {
                setAmbulanceCoords({
                    lat: pos.coords.latitude,
                    lon: pos.coords.longitude,
                    accuracy: pos.coords.accuracy,
                });
            },
            () => { },
            { enableHighAccuracy: true, maximumAge: 4000 }
        );
    }

    // ── Socket.IO ────────────────────────────────────────────────
    function setupSocket() {
        const token = localStorage.getItem("token");
        const baseURL =
            import.meta.env.VITE_API_URL?.replace("/api", "") ||
            "http://localhost:5000";

        const socket = io(baseURL, {
            auth: { token },
            transports: ["websocket"],
        });

        socket.on("connect", () => {
            console.log("🚑 Ambulance socket connected");
            // Flush durable offline GPS queue upon reconnection with server acknowledgement
            if (activeCaseRef.current?._id) {
                flushPendingUpdates(socket, activeCaseRef.current._id);
            }
        });

        socket.on("newEmergencyIncident", (summary) => {
            setIncidents((prev) => {
                // Avoid duplicates
                if (prev.find((i) => String(i._id) === String(summary.eventId)))
                    return prev;
                return [
                    {
                        _id: summary.eventId,
                        type: summary.type,
                        severity: summary.severity,
                        detectedAt: summary.detectedAt,
                        declaredAt: summary.declaredAt,
                        patientName: summary.patientName || "Patient",
                        medJarvisId: summary.medJarvisId || null,
                        locationAvailable: summary.locationAvailable,
                        latitude: summary.latitude ?? null,
                        longitude: summary.longitude ?? null,
                        gpsAccuracy: summary.gpsAccuracy ?? null,
                        gpsCapturedAt: summary.gpsCapturedAt ?? null,
                        locationStatus: summary.locationStatus || "UNAVAILABLE",
                        googleMapsUrl: summary.googleMapsUrl || "",
                        transportStatus: "pending",
                        _live: true,
                    },
                    ...prev,
                ];
            });
        });

        socket.on("incidentClaimed", ({ eventId }) => {
            setIncidents((prev) =>
                prev.filter((i) => String(i._id) !== String(eventId))
            );
        });

        socketRef.current = socket;

        // Emit ambulance GPS every 4s with server acknowledgement
        const gpsInterval = setInterval(() => {
            setAmbulanceCoords((coords) => {
                if (coords && activeCaseRef.current?._id) {
                    if (socket.connected) {
                        socket.emit(
                            "ambulanceLocationUpdate",
                            {
                                eventId: activeCaseRef.current._id,
                                lat: coords.lat,
                                lon: coords.lon,
                                accuracy: coords.accuracy,
                            },
                            (ack) => {
                                // Explicit server acknowledgement: if ack failed or unconfirmed, persist durably
                                if (!ack || !ack.success) {
                                    enqueueLocationUpdate(activeCaseRef.current._id, coords);
                                }
                            }
                        );
                    } else {
                        // Persist durably in IndexedDB / localStorage queue
                        enqueueLocationUpdate(activeCaseRef.current._id, coords);
                    }
                }
                return coords;
            });
        }, 4000);

        socket.on("disconnect", () => clearInterval(gpsInterval));
    }

    // ── API helpers ──────────────────────────────────────────────
    async function loadFeed() {
        setLoadingFeed(true);
        setFeedError("");
        try {
            const res = await api.get("/emergency/active");
            setIncidents(res.data.data || []);
        } catch (err) {
            setFeedError(
                err.response?.data?.message || "Failed to load emergency feed."
            );
        } finally {
            setLoadingFeed(false);
        }
    }

    async function loadMyCase() {
        try {
            const res = await api.get("/emergency/my-case");
            if (res.data.data) {
                setActiveCase(res.data.data);
                const urlView = searchParams.get("view");
                if (!urlView || urlView === "case") {
                    setView("case");
                }
                // Join incident socket room
                socketRef.current?.emit("joinIncident", res.data.data._id);
            }
        } catch {
            // No active case — expected
        }
    }

    async function acceptCase(id) {
        setAcceptingId(id);
        setAcceptError((e) => ({ ...e, [id]: "" }));
        try {
            const res = await api.patch(`/emergency/${id}/accept`);
            setActiveCase(res.data.data);
            setView("case");
            setIncidents((prev) => prev.filter((i) => String(i._id) !== id));
            socketRef.current?.emit("joinIncident", id);
        } catch (err) {
            const msg =
                err.response?.status === 409
                    ? "Already accepted by another unit."
                    : err.response?.data?.message || "Failed to accept case.";
            setAcceptError((e) => ({ ...e, [id]: msg }));
        } finally {
            setAcceptingId(null);
        }
    }

    async function advanceStatus() {
        if (!activeCase) return;
        const nextStatus = NEXT_STATUS[activeCase.transportStatus];
        if (!nextStatus) return;

        setUpdatingStatus(true);
        setStatusError("");
        try {
            const res = await api.patch(
                `/emergency/${activeCase._id}/status`,
                { transportStatus: nextStatus }
            );
            setActiveCase((prev) => ({
                ...prev,
                transportStatus: res.data.data.transportStatus,
            }));

            // Load hospital recommendations when patient picked up
            if (nextStatus === "patient_picked_up") {
                loadHospitals();
            }
        } catch (err) {
            setStatusError(err.response?.data?.message || "Status update failed.");
        } finally {
            setUpdatingStatus(false);
        }
    }

    async function loadHospitals() {
        const coords = ambulanceCoords || {
            lat: activeCase?.latitude,
            lon: activeCase?.longitude,
        };
        if (!coords?.lat || !coords?.lon) {
            setHospitalError("GPS coordinates unavailable for hospital search.");
            return;
        }

        setLoadingHospitals(true);
        setHospitalError("");
        try {
            const res = await api.get(
                `/hospitals/nearby?lat=${coords.lat}&lon=${coords.lon}`
            );
            setHospitals(res.data.data || []);
        } catch (err) {
            setHospitalError(
                err.response?.data?.message || "Could not load hospital list."
            );
        } finally {
            setLoadingHospitals(false);
        }
    }

    async function selectHospital(hospital) {
        setSettingDest(true);
        try {
            await api.patch(`/emergency/${activeCase._id}/destination`, {
                hospitalId: hospital._id,
            });
            setActiveCase((prev) => ({
                ...prev,
                destinationHospital: {
                    _id: hospital._id,
                    name: hospital.name,
                    address: hospital.address,
                    lat: hospital.lat,
                    lon: hospital.lon,
                    ambulanceEntrance: hospital.ambulanceEntrance,
                },
            }));
        } catch (err) {
            alert(err.response?.data?.message || "Failed to set destination.");
        } finally {
            setSettingDest(false);
        }
    }

    async function submitHandover() {
        if (!handoverNotes.trim()) return;
        setSubmittingHandover(true);
        setHandoverError("");
        try {
            const finishedCaseId = activeCase._id;
            await api.patch(`/emergency/${finishedCaseId}/handover`, {
                handoverNotes,
            });

            // Ensure unsynchronized offline GPS data is flushed with server ack before clearing
            if (socketRef.current?.connected) {
                try {
                    await flushPendingUpdates(socketRef.current, finishedCaseId);
                } catch (flushErr) {
                    console.warn("Handover GPS sync flush notice:", flushErr);
                }
            }

            await clearUpdatesForIncident(finishedCaseId);
            setActiveCase(null);
            setHandoverNotes("");
            setView("feed");
            loadFeed();
        } catch (err) {
            setHandoverError(
                err.response?.data?.message || "Handover submission failed."
            );
        } finally {
            setSubmittingHandover(false);
        }
    }

    async function loadHistory() {
        setLoadingHistory(true);
        try {
            const res = await api.get("/emergency/history");
            setHistory(res.data.data || []);
        } catch {
            setHistory([]);
        } finally {
            setLoadingHistory(false);
        }
    }

    // ── Destination hospital coordinates ─────────────────────────
    const destCoords = activeCase?.destinationHospital
        ? {
            lat: activeCase.destinationHospital.lat,
            lon: activeCase.destinationHospital.lon,
        }
        : null;

    const patientCoords =
        activeCase?.latitude && activeCase?.longitude
            ? { lat: activeCase.latitude, lon: activeCase.longitude }
            : null;

    // ── Render ───────────────────────────────────────────────────
    return (
        <div className="max-w-5xl mx-auto space-y-6">
            {/* Demo banner */}
            {IS_DEMO && (
                <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 rounded-2xl px-4 py-3 text-amber-800 dark:text-amber-300 text-xs sm:text-sm font-medium">
                    <Info size={16} className="shrink-0" />
                    <span>
                        <b>Demonstration Mode</b> — Live integration testing environment. Connected to development database.
                    </span>
                </div>
            )}

            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#E8E0D5] dark:border-slate-800 pb-5">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                        <Ambulance size={24} className="text-[#2D6A4F] dark:text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                            Emergency Response
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                            Live emergency feed, GPS road navigation & hospital handover
                        </p>
                    </div>
                </div>

                {/* Navigation Tabs */}
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setView("feed");
                            loadFeed();
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${view === "feed"
                                ? "bg-[#2D6A4F] text-white shadow-sm dark:bg-emerald-600"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-[#E8E0D5] dark:border-slate-800 hover:bg-[#F2F7F4]"
                            }`}
                    >
                        <span>Dispatch Feed</span>
                        {incidents.length > 0 && (
                            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-red-500 text-white font-bold">
                                {incidents.length}
                            </span>
                        )}
                    </button>
                    {(activeCase || view === "case") && (
                        <button
                            type="button"
                            onClick={() => setView("case")}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${view === "case"
                                    ? "bg-[#2D6A4F] text-white shadow-sm dark:bg-emerald-600"
                                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-[#E8E0D5] dark:border-slate-800 hover:bg-[#F2F7F4]"
                                }`}
                        >
                            <span className={`w-2 h-2 rounded-full ${activeCase ? "bg-emerald-400 animate-pulse" : "bg-slate-400"}`} />
                            <span>Active Case</span>
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            setView("history");
                            loadHistory();
                        }}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${view === "history"
                                ? "bg-[#2D6A4F] text-white shadow-sm dark:bg-emerald-600"
                                : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-[#E8E0D5] dark:border-slate-800 hover:bg-[#F2F7F4]"
                            }`}
                    >
                        <History size={14} />
                        <span>History</span>
                    </button>
                </div>
            </div>

            {/* ── FEED VIEW ─────────────────────────────────────── */}
            {view === "feed" && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                            {incidents.length} pending dispatch{incidents.length !== 1 ? "es" : ""} awaiting assignment
                        </p>
                        <button
                            onClick={loadFeed}
                            className="flex items-center gap-1.5 text-xs font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                            <RefreshCw size={12} className={loadingFeed ? "animate-spin" : ""} />
                            Refresh
                        </button>
                    </div>

                    {feedError && (
                        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-4 text-xs sm:text-sm text-red-600 dark:text-red-400">
                            {feedError}
                        </div>
                    )}

                    {loadingFeed ? (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 py-16 text-center text-slate-400">
                            <RefreshCw size={22} className="mx-auto mb-2 animate-spin text-[#2D6A4F]" />
                            <p className="text-xs font-medium">Checking live dispatch queue…</p>
                        </div>
                    ) : incidents.length === 0 ? (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 py-16 text-center text-slate-400">
                            <Ambulance size={42} className="mx-auto mb-3 opacity-30 text-[#2D6A4F]" />
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                No active emergency dispatches
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                                Standing by. Incoming emergency incidents will appear here automatically via Socket.IO.
                            </p>
                        </div>
                    ) : (
                        incidents.map((inc) => {
                            const locMeta = getLocationMeta(inc);
                            return (
                                <div
                                    key={inc._id}
                                    className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm hover:border-[#2D6A4F]/40 transition duration-200 space-y-3"
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                        <div className="space-y-2">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span
                                                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${SEVERITY_COLORS[inc.severity] ||
                                                        SEVERITY_COLORS.HIGH
                                                        }`}
                                                >
                                                    {inc.severity} SEVERITY
                                                </span>
                                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                                                    {inc.type?.replace("_", " ")} EMERGENCY
                                                </span>
                                                <span
                                                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${locMeta.badgeClass}`}
                                                >
                                                    Location: {locMeta.label}
                                                </span>
                                                {inc._live && (
                                                    <span className="text-[10px] font-bold bg-[#E5F6EA] text-[#164B45] dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-700">
                                                        LIVE BROADCAST
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-200 font-medium flex-wrap">
                                                <span>
                                                    Patient: <strong>{inc.patientName || "Patient"}</strong>
                                                </span>
                                                {inc.medJarvisId && (
                                                    <span className="font-mono text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                                                        {inc.medJarvisId}
                                                    </span>
                                                )}
                                                <span className="text-slate-500 dark:text-slate-400">
                                                    <Clock size={12} className="inline mr-1 text-[#2D6A4F]" />
                                                    Declared {timeAgo(inc.declaredAt || inc.detectedAt)}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                                                {locMeta.hasCoords ? (
                                                    <>
                                                        <span>
                                                            <MapPin size={12} className="inline mr-1 text-red-500" />
                                                            Coords:{" "}
                                                            <span className="font-mono text-slate-700 dark:text-slate-300">
                                                                {inc.latitude.toFixed(6)}, {inc.longitude.toFixed(6)}
                                                            </span>
                                                        </span>
                                                        <span>
                                                            Accuracy:{" "}
                                                            <strong>
                                                                {typeof inc.gpsAccuracy === "number"
                                                                    ? `±${Math.round(inc.gpsAccuracy)} metres`
                                                                    : "Unknown"}
                                                            </strong>
                                                        </span>
                                                        {inc.gpsCapturedAt && (
                                                            <span>
                                                                GPS Updated:{" "}
                                                                {new Date(inc.gpsCapturedAt).toLocaleTimeString()}
                                                            </span>
                                                        )}
                                                    </>
                                                ) : (
                                                    <span>
                                                        <MapPin size={12} className="inline mr-1 text-slate-400" />
                                                        Location unavailable — GPS was not captured or permission was denied
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
                                            {locMeta.hasCoords ? (
                                                <a
                                                    href={locMeta.mapsUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[#12384A] dark:text-slate-200 border border-[#D8E2DC] dark:border-slate-700 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer whitespace-nowrap"
                                                >
                                                    <ExternalLink size={14} />
                                                    View Location
                                                </a>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled
                                                    title="Patient GPS coordinates were not available for this incident"
                                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold cursor-not-allowed whitespace-nowrap"
                                                >
                                                    <MapPin size={14} />
                                                    Location Unavailable
                                                </button>
                                            )}

                                            <button
                                                onClick={() => acceptCase(String(inc._id))}
                                                disabled={
                                                    acceptingId === String(inc._id) || !!activeCase
                                                }
                                                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer whitespace-nowrap"
                                            >
                                                <ChevronRight size={15} />
                                                {acceptingId === String(inc._id)
                                                    ? "Claiming Case…"
                                                    : "Accept Dispatch"}
                                            </button>
                                        </div>
                                    </div>

                                    {acceptError[String(inc._id)] && (
                                        <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                                            {acceptError[String(inc._id)]}
                                        </p>
                                    )}
                                    {activeCase && acceptingId !== String(inc._id) && (
                                        <p className="text-xs text-slate-400">
                                            You already have an active assigned case in progress. Complete handover first.
                                        </p>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            )}

            {/* ── ACTIVE CASE VIEW ──────────────────────────────── */}
            {view === "case" && activeCase && (
                <div className="space-y-5">
                    {/* Transport Status Banner */}
                    <div className="bg-[#FAF7F2] dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-2xl p-5 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                                <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                                    Current Transport Stage
                                </span>
                                <h2 className="text-xl sm:text-2xl font-serif font-bold text-[#164B45] dark:text-emerald-400 mt-0.5">
                                    {TRANSPORT_LABELS[activeCase.transportStatus] ||
                                        activeCase.transportStatus}
                                </h2>
                            </div>
                            {NEXT_STATUS[activeCase.transportStatus] && (
                                <button
                                    onClick={advanceStatus}
                                    disabled={updatingStatus}
                                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                                >
                                    <ChevronRight size={15} />
                                    {updatingStatus
                                        ? "Updating Stage…"
                                        : `Advance: ${TRANSPORT_LABELS[NEXT_STATUS[activeCase.transportStatus]]}`}
                                </button>
                            )}
                        </div>

                        {statusError && (
                            <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-3">{statusError}</p>
                        )}
                    </div>

                    {/* Patient info */}
                    {activeCase.patient && (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm space-y-3">
                            <h3 className="font-serif font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-base">
                                <Heart size={16} className="text-red-500" />
                                Patient Medical Summary
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 text-xs sm:text-sm">
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        Patient Name
                                    </span>
                                    <p className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                        {activeCase.patient.firstName}{" "}
                                        {activeCase.patient.lastName}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        MedJarvis ID
                                    </span>
                                    <p className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                                        {activeCase.patient.medJarvisId}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        Blood Group
                                    </span>
                                    <p className="font-extrabold text-red-600 dark:text-red-400 mt-0.5">
                                        {activeCase.patient.bloodGroup || "—"}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        Age / Gender
                                    </span>
                                    <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
                                        {activeCase.patient.age || "—"} yrs / {activeCase.patient.gender || "—"}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        Emergency Contact
                                    </span>
                                    <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5 flex items-center gap-1">
                                        <PhoneCall size={12} className="text-[#2D6A4F]" />
                                        {activeCase.patient.emergencyContact || "—"}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                        Village / Area
                                    </span>
                                    <p className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
                                        {activeCase.patient.village || activeCase.patient.district || "—"}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Patient Emergency Location Details */}
                    {(() => {
                        const activeLocMeta = getLocationMeta(activeCase);
                        return (
                            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-serif font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-base">
                                            <MapPin size={16} className="text-red-500" />
                                            Patient GPS Location
                                        </h3>
                                        <span
                                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${activeLocMeta.badgeClass}`}
                                        >
                                            {activeLocMeta.label}
                                        </span>
                                    </div>
                                    {activeLocMeta.hasCoords ? (
                                        <a
                                            href={activeLocMeta.mapsUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#12384A] hover:bg-[#0D2A38] text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer whitespace-nowrap"
                                        >
                                            <ExternalLink size={14} />
                                            View Location
                                        </a>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold cursor-not-allowed whitespace-nowrap"
                                        >
                                            <MapPin size={14} />
                                            Location Unavailable
                                        </button>
                                    )}
                                </div>

                                {activeLocMeta.hasCoords ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
                                        <div>
                                            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                                Coordinates (Lat, Lon)
                                            </span>
                                            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                                                {activeCase.latitude.toFixed(6)}, {activeCase.longitude.toFixed(6)}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                                Estimated Accuracy
                                            </span>
                                            <p className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                                                {typeof activeCase.gpsAccuracy === "number"
                                                    ? `±${Math.round(activeCase.gpsAccuracy)} metres`
                                                    : "Accuracy unknown"}
                                                {typeof activeCase.gpsAccuracy === "number" &&
                                                    activeCase.gpsAccuracy > 100
                                                    ? " (coarse / network fix)"
                                                    : ""}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
                                                Location Captured
                                            </span>
                                            <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                                                {activeCase.gpsCapturedAt
                                                    ? new Date(activeCase.gpsCapturedAt).toLocaleString()
                                                    : new Date(
                                                        activeCase.declaredAt || activeCase.createdAt
                                                    ).toLocaleString()}
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        GPS coordinates were unavailable at the time of emergency declaration. Contact the family/village address below for manual routing.
                                    </p>
                                )}
                            </div>
                        );
                    })()}

                    {/* Navigation map */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm space-y-3">
                        <h3 className="font-serif font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-base">
                            <Navigation size={16} className="text-[#2D6A4F] dark:text-emerald-400" />
                            Turn-By-Turn Road Navigation
                        </h3>
                        <AmbulanceNavigationMap
                            incidentId={activeCase._id}
                            patientCoords={patientCoords}
                            destCoords={destCoords}
                            ambulanceCoords={ambulanceCoords}
                        />
                    </div>

                    {/* Hospital recommendations (shown after patient_picked_up) */}
                    {[
                        "patient_picked_up",
                        "en_route_hospital",
                        "arrived_hospital",
                    ].includes(activeCase.transportStatus) && (
                            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="font-serif font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-base">
                                        <Building2 size={16} className="text-[#2D6A4F] dark:text-emerald-400" />
                                        Hospital Recommendations
                                    </h3>
                                    <button
                                        onClick={loadHospitals}
                                        className="text-xs font-bold text-[#2D6A4F] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                                    >
                                        <RefreshCw size={11} className={loadingHospitals ? "animate-spin" : ""} />
                                        Refresh List
                                    </button>
                                </div>

                                {activeCase.destinationHospital && (
                                    <div className="bg-[#E5F6EA] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded-xl p-3.5 text-xs sm:text-sm">
                                        <p className="text-[11px] text-[#164B45] dark:text-emerald-300 font-bold uppercase tracking-wider mb-0.5">
                                            ✓ Selected Hospital Destination
                                        </p>
                                        <p className="font-bold text-slate-900 dark:text-slate-100">
                                            {activeCase.destinationHospital.name}
                                        </p>
                                        <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
                                            {activeCase.destinationHospital.address}
                                        </p>
                                    </div>
                                )}

                                {hospitalError && (
                                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                                        {hospitalError}
                                    </p>
                                )}

                                {loadingHospitals ? (
                                    <p className="text-xs text-slate-400 py-3">
                                        Calculating driving times to nearby facilities…
                                    </p>
                                ) : (
                                    <ul className="space-y-2.5">
                                        {hospitals.slice(0, 5).map((h) => (
                                            <li
                                                key={h._id}
                                                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FAF7F2]/60 dark:bg-slate-800/40"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-100 truncate">
                                                        {h.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                        {h.type} · {h.district}
                                                    </p>
                                                    <p className="text-xs font-semibold text-[#2D6A4F] dark:text-emerald-400 mt-0.5">
                                                        {h.estimatedDurationSec !== null
                                                            ? `~${Math.round(h.estimatedDurationSec / 60)} min (Road ETA)`
                                                            : `~${Math.round((h.estimatedDistanceM || 0) / 1000)} km (Approx. straight line)`}
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={() => selectHospital(h)}
                                                    disabled={settingDest}
                                                    className="shrink-0 px-4 py-2 bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                                                >
                                                    Select Facility
                                                </button>
                                            </li>
                                        ))}
                                        {hospitals.length === 0 && !loadingHospitals && (
                                            <p className="text-xs text-slate-400 text-center py-4">
                                                No verified GPS hospitals found in proximity.
                                            </p>
                                        )}
                                    </ul>
                                )}
                            </div>
                        )}

                    {/* Handover form (arrived_hospital) */}
                    {activeCase.transportStatus === "arrived_hospital" && (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 shadow-sm space-y-3">
                            <h3 className="font-serif font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2 text-base">
                                <FileText size={16} className="text-[#2D6A4F] dark:text-emerald-400" />
                                Patient Handover Record
                            </h3>
                            <textarea
                                value={handoverNotes}
                                onChange={(e) => setHandoverNotes(e.target.value)}
                                placeholder="Describe the patient's condition, vitals during transit, medical actions administered, and receiving hospital medical staff details…"
                                rows={4}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                            {handoverError && (
                                <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                                    {handoverError}
                                </p>
                            )}
                            <button
                                onClick={submitHandover}
                                disabled={
                                    !handoverNotes.trim() || submittingHandover
                                }
                                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                            >
                                <CheckCircle size={15} />
                                {submittingHandover
                                    ? "Submitting Handover…"
                                    : "Complete Handover & Return to Feed"}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* ── NO ACTIVE CASE EMPTY STATE ───────────────────── */}
            {view === "case" && !activeCase && (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 py-16 text-center text-slate-400">
                    <Ambulance size={42} className="mx-auto mb-3 opacity-30 text-[#2D6A4F]" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                        No active emergency case in progress
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                        Accept a dispatch from the feed to begin tracking and navigation.
                    </p>
                </div>
            )}

            {/* ── HISTORY VIEW ──────────────────────────────────── */}
            {view === "history" && (
                <div className="space-y-4">
                    <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                        Past Completed Transport & Handover Cases
                    </p>
                    {loadingHistory ? (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 py-12 text-center text-slate-400">
                            Loading case history…
                        </div>
                    ) : history.length === 0 ? (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 py-16 text-center text-slate-400">
                            <History size={40} className="mx-auto mb-3 opacity-30 text-[#2D6A4F]" />
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                                No completed emergency cases yet
                            </p>
                        </div>
                    ) : (
                        history.map((h) => (
                            <div
                                key={h._id}
                                className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 p-5 space-y-2 shadow-sm"
                            >
                                <div className="flex items-center justify-between">
                                    <div>
                                        <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                                            {h.patient?.firstName} {h.patient?.lastName}
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            MedJarvis ID: {h.patient?.medJarvisId} · Facility: {h.destinationHospital?.name || "Emergency Hospital"}
                                        </p>
                                    </div>
                                    <span className="text-[11px] font-bold bg-[#E5F6EA] text-[#164B45] dark:bg-emerald-950 dark:text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-300 dark:border-emerald-700">
                                        Handed Over
                                    </span>
                                </div>
                                <p className="text-xs text-slate-400">
                                    {h.handoverAt
                                        ? `Handed over on ${new Date(h.handoverAt).toLocaleString()}`
                                        : "—"}
                                </p>
                                {h.handoverNotes && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300 italic border-t border-slate-100 dark:border-slate-800 pt-2 mt-2">
                                        "{h.handoverNotes}"
                                    </p>
                                )}
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}

