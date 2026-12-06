/**
 * HospitalLocationPicker.jsx
 *
 * Reusable modal for picking and confirming a hospital's GPS location.
 * Uses MedJarvisMap + Nominatim geocoding proxy.
 *
 * Props:
 *   hospital          object  Existing hospital data (name, address, etc.)
 *   initialCoords     { lat, lon } | null
 *   initialEntrance   { lat, lon } | null
 *   onConfirm(coords, entrance)  Called with { lat, lon } and optional entrance { lat, lon }
 *   onClose()
 */

import { useState, useCallback } from "react";
import { MapPin, Search, CheckCircle, X, Crosshair } from "lucide-react";
import MedJarvisMap from "./MedJarvisMap";
import api from "../../services/api";

export default function HospitalLocationPicker({
    hospital,
    initialCoords = null,
    initialEntrance = null,
    onConfirm,
    onClose,
}) {
    const [searchQuery, setSearchQuery] = useState(
        hospital?.address
            ? `${hospital.name}, ${hospital.address}, India`
            : hospital?.name
            ? `${hospital.name}, India`
            : ""
    );
    const [searchResults, setSearchResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    const [markerCoords, setMarkerCoords] = useState(initialCoords);
    const [entranceCoords, setEntranceCoords] = useState(initialEntrance);
    const [pickingEntrance, setPickingEntrance] = useState(false);
    const [saving, setSaving] = useState(false);

    const mapCenter = markerCoords
        ? [markerCoords.lat, markerCoords.lon]
        : [20.5937, 78.9629]; // India centre

    // ── Search address ───────────────────────────────────────────
    async function handleSearch() {
        if (!searchQuery.trim()) return;
        setSearching(true);
        setSearchError("");
        setSearchResults([]);
        try {
            const res = await api.get(
                `/navigation/geocode?q=${encodeURIComponent(searchQuery)}`
            );
            if (res.data.data?.length > 0) {
                setSearchResults(res.data.data);
            } else {
                setSearchError("No results found. Try a more specific address.");
            }
        } catch {
            setSearchError("Geocoding unavailable. Place marker manually.");
        } finally {
            setSearching(false);
        }
    }

    function pickResult(result) {
        setMarkerCoords({ lat: result.lat, lon: result.lon });
        setSearchResults([]);
    }

    // ── Map marker drag / click ──────────────────────────────────
    const handleMapClick = useCallback(
        (lat, lon) => {
            if (pickingEntrance) {
                setEntranceCoords({ lat, lon });
            } else {
                setMarkerCoords({ lat, lon });
            }
        },
        [pickingEntrance]
    );

    function handleMainDragEnd(lat, lon) {
        setMarkerCoords({ lat, lon });
    }

    function handleEntranceDragEnd(lat, lon) {
        setEntranceCoords({ lat, lon });
    }

    // ── Build markers list ───────────────────────────────────────
    const markers = [];
    if (markerCoords) {
        markers.push({
            id: "main",
            lat: markerCoords.lat,
            lon: markerCoords.lon,
            popup: `<b>${hospital?.name || "Hospital"}</b>`,
            draggable: true,
            onDragEnd: handleMainDragEnd,
        });
    }
    if (entranceCoords) {
        markers.push({
            id: "entrance",
            lat: entranceCoords.lat,
            lon: entranceCoords.lon,
            popup: "<b>Ambulance Entrance</b>",
            draggable: true,
            onDragEnd: handleEntranceDragEnd,
        });
    }

    // ── Confirm ──────────────────────────────────────────────────
    async function handleConfirm() {
        if (!markerCoords) return;
        setSaving(true);
        try {
            await onConfirm(markerCoords, entranceCoords);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4 animate-in fade-in">
            <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-[#E8E0D5] dark:border-slate-800 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-[#E8E0D5] dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                            <MapPin className="text-[#2D6A4F] dark:text-emerald-400" size={20} />
                        </div>
                        <div>
                            <h2 className="font-serif font-bold text-slate-900 dark:text-slate-100 text-lg">
                                Set Hospital Location
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                                {hospital?.name}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5 space-y-4">
                    {/* Search */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                            Search Address or Landmark
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                onKeyDown={(e) =>
                                    e.key === "Enter" && handleSearch()
                                }
                                placeholder="Hospital name, street, city..."
                                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                            <button
                                onClick={handleSearch}
                                disabled={searching}
                                className="px-4 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl disabled:opacity-50 flex items-center gap-1.5 text-xs font-bold transition shadow-sm cursor-pointer"
                            >
                                <Search size={14} />
                                {searching ? "Searching…" : "Search"}
                            </button>
                        </div>
                        {searchError && (
                            <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                                {searchError}
                            </p>
                        )}
                        {searchResults.length > 0 && (
                            <ul className="border border-[#E8E0D5] dark:border-slate-700 rounded-2xl overflow-hidden text-xs bg-white dark:bg-slate-800 shadow-md">
                                {searchResults.map((r, i) => (
                                    <li key={i}>
                                        <button
                                            onClick={() => pickResult(r)}
                                            className="w-full text-left px-3.5 py-2.5 hover:bg-[#FAF7F2] dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-300 border-b border-gray-100 dark:border-slate-700/60 last:border-0 cursor-pointer"
                                        >
                                            {r.displayName}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* Map instruction */}
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {pickingEntrance
                            ? "🚑 Click on the map to place the emergency entrance pin, or drag it to refine."
                            : "📍 Click on the map to drop the hospital location pin, or drag it to position."}
                    </p>

                    {/* Map */}
                    <div className="rounded-2xl overflow-hidden border border-[#E8E0D5] dark:border-slate-800">
                        <MedJarvisMap
                            center={mapCenter}
                            zoom={markerCoords ? 16 : 5}
                            markers={markers}
                            onMapClick={handleMapClick}
                            style={{ width: "100%", height: "300px" }}
                        />
                    </div>

                    {/* Coordinate display */}
                    {markerCoords && (
                        <div className="bg-[#FAF7F2] dark:bg-slate-800/80 rounded-2xl border border-[#E8E0D5] dark:border-slate-700 p-3 text-xs text-slate-700 dark:text-slate-300 font-mono space-y-1">
                            <div>
                                📍 Main Facility:{" "}
                                {markerCoords.lat.toFixed(6)},{" "}
                                {markerCoords.lon.toFixed(6)}
                            </div>
                            {entranceCoords && (
                                <div>
                                    🚑 Ambulance Entrance:{" "}
                                    {entranceCoords.lat.toFixed(6)},{" "}
                                    {entranceCoords.lon.toFixed(6)}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Entrance toggle */}
                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setPickingEntrance((p) => !p)}
                            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                pickingEntrance
                                    ? "bg-amber-100 dark:bg-amber-950/70 border-amber-400 text-amber-800 dark:text-amber-300"
                                    : "border-[#E8E0D5] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-[#FAF7F2] dark:hover:bg-slate-800"
                            }`}
                        >
                            <Crosshair size={14} />
                            {pickingEntrance
                                ? "Selecting Entrance Pin (Click Map)"
                                : "+ Add Ambulance Entrance"}
                        </button>
                        {entranceCoords && (
                            <button
                                onClick={() => setEntranceCoords(null)}
                                className="text-xs text-red-500 hover:underline font-semibold cursor-pointer"
                            >
                                Clear Entrance
                            </button>
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 p-5 border-t border-[#E8E0D5] dark:border-slate-800">
                    <button
                        onClick={onClose}
                        className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleConfirm}
                        disabled={!markerCoords || saving}
                        className="flex items-center gap-2 px-5 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl disabled:opacity-50 text-xs font-bold transition shadow-sm cursor-pointer"
                    >
                        <CheckCircle size={15} />
                        {saving ? "Saving…" : "Confirm Location"}
                    </button>
                </div>
            </div>
        </div>
    );
}

