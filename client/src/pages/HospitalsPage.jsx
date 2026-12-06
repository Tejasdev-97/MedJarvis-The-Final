import { useEffect, useState, useCallback, useMemo } from "react";
import {
    Building2,
    Plus,
    RefreshCw,
    X,
    CheckCircle2,
    AlertCircle,
    Users,
    Pencil,
    PowerOff,
    Search,
    MapPin,
    CheckCircle,
    ShieldCheck,
} from "lucide-react";
import api from "../services/api";
import HospitalLocationPicker from "../components/map/HospitalLocationPicker";

// -------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------
const HOSPITAL_TYPES = [
    "Government Hospital",
    "Community Health Centre",
    "Primary Health Centre",
    "Private Hospital",
    "Clinic",
    "Other",
];

const emptyForm = {
    name: "",
    hospitalCode: "",
    type: "Government Hospital",
    district: "",
    state: "Karnataka",
    pincode: "",
    address: "",
    phone: "",
    email: "",
    managedByProfileId: "",
};

// -------------------------------------------------------------------
// Notification toast
// -------------------------------------------------------------------
function Toast({ message, type, onClose }) {
    useEffect(() => {
        const t = setTimeout(onClose, 3800);
        return () => clearTimeout(t);
    }, [onClose]);

    const colors =
        type === "success"
            ? "bg-emerald-600 text-white"
            : "bg-red-600 text-white";

    return (
        <div
            className={`fixed top-5 right-5 z-[9999] flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-xl text-sm font-semibold animate-in slide-in-from-top-3 ${colors}`}
        >
            {type === "success" ? (
                <CheckCircle2 size={18} />
            ) : (
                <AlertCircle size={18} />
            )}
            <span>{message}</span>
            <button onClick={onClose} className="ml-1 opacity-70 hover:opacity-100">
                <X size={16} />
            </button>
        </div>
    );
}

// -------------------------------------------------------------------
// Create / Edit Hospital Modal
// -------------------------------------------------------------------
function HospitalFormModal({ open, hospital, managers, onClose, onSaved }) {
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState("");

    useEffect(() => {
        if (open) {
            if (hospital) {
                const firstMgr = Array.isArray(hospital.managedBy)
                    ? hospital.managedBy[0]?._id
                    : hospital.managedBy?._id;
                setForm({
                    name: hospital.name || "",
                    hospitalCode: hospital.hospitalCode || "",
                    type: hospital.type || "Government Hospital",
                    district: hospital.district || "",
                    state: hospital.state || "Karnataka",
                    pincode: hospital.pincode || "",
                    address: hospital.address || "",
                    phone: hospital.phone || "",
                    email: hospital.email || "",
                    managedByProfileId: firstMgr || "",
                });
            } else {
                setForm(emptyForm);
            }
            setErr("");
        }
    }, [open, hospital]);

    if (!open) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) {
            setErr("Hospital name is required.");
            return;
        }

        if (!hospital && !form.hospitalCode.trim()) {
            setErr("Hospital Code is required.");
            return;
        }

        if (!hospital && !/^[A-Z][A-Z0-9]{3}$/.test(form.hospitalCode.toUpperCase().trim())) {
            setErr("Hospital Code must be exactly 4 characters starting with a letter (e.g. MDH1).");
            return;
        }

        setSaving(true);
        setErr("");
        try {
            const payload = {
                ...form,
                hospitalCode: form.hospitalCode.toUpperCase().trim(),
            };
            if (!payload.managedByProfileId) payload.managedByProfileId = null;

            if (hospital) {
                await api.put(`/hospitals/${hospital._id}`, payload);
            } else {
                await api.post("/hospitals", payload);
            }
            onSaved();
        } catch (e) {
            setErr(e.response?.data?.message || "Save failed.");
        } finally {
            setSaving(false);
        }
    };

    const field = (label, key, type = "text", required = false, disabled = false) => (
        <div>
            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                {label} {required && <span className="text-red-500">*</span>}
            </label>
            <input
                type={type}
                value={form[key]}
                disabled={disabled}
                onChange={(e) => {
                    let val = e.target.value;
                    if (key === "hospitalCode") {
                        val = val.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
                    }
                    setForm((f) => ({ ...f, [key]: val }));
                }}
                className={`w-full border border-gray-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500 ${disabled ? "bg-gray-100 dark:bg-slate-800 cursor-not-allowed text-gray-500" : "bg-white dark:bg-slate-800"}`}
                required={required}
            />
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-2xl shadow-2xl border border-gray-200 dark:border-slate-700 overflow-auto max-h-[95vh]">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900 flex items-center justify-center">
                            <Building2 size={20} className="text-[#2D6A4F] dark:text-emerald-400" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                            {hospital ? "Edit Hospital" : "Add New Hospital"}
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {field("Hospital Name", "name", "text", true)}

                        <div>
                            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                                Type
                            </label>
                            <select
                                value={form.type}
                                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                                className="w-full border border-gray-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500"
                            >
                                {HOSPITAL_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {field("District", "district")}
                        {field("State", "state")}
                        {field("Pincode", "pincode")}
                        {field("Phone", "phone", "tel")}
                        {field("Email", "email", "email")}
                        {field("Hospital Code (4 Chars)", "hospitalCode", "text", true, Boolean(hospital))}
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Address
                        </label>
                        <textarea
                            rows={2}
                            value={form.address}
                            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                            className="w-full border border-gray-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500 resize-none"
                        />
                    </div>

                    {/* Manager selector */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Assign Hospital Manager
                        </label>
                        <select
                            value={form.managedByProfileId}
                            onChange={(e) => setForm((f) => ({ ...f, managedByProfileId: e.target.value }))}
                            className="w-full border border-gray-300 dark:border-slate-600 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500"
                        >
                            <option value="">— Select Manager —</option>
                            {managers.map((m) => (
                                <option key={m._id} value={m._id}>
                                    {m.displayName}{m.employeeId ? ` (${m.employeeId})` : ""}
                                </option>
                            ))}
                        </select>
                    </div>

                    {err && (
                        <div className="flex items-center gap-2 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-700 rounded-xl px-4 py-3 text-sm font-semibold">
                            <AlertCircle size={16} />
                            {err}
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 rounded-xl border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-slate-300 text-sm font-bold hover:bg-gray-50 dark:hover:bg-slate-800 transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] dark:bg-emerald-600 hover:bg-[#1B4332] dark:hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-60 transition"
                        >
                            {saving ? "Saving..." : hospital ? "Update Hospital" : "Create Hospital"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// -------------------------------------------------------------------
// Staff Drawer — shows staff list for a selected hospital
// -------------------------------------------------------------------
function StaffDrawer({ hospital, open, onClose }) {
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (open && hospital) {
            setLoading(true);
            api.get(`/hospitals/${hospital._id}/staff`)
                .then((r) => setStaff(r.data?.data || []))
                .catch(() => setStaff([]))
                .finally(() => setLoading(false));
        }
    }, [open, hospital]);

    if (!open || !hospital) return null;

    const roleBadge = (role) => {
        const map = {
            Doctor: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
            "Health Worker": "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
            "Hospital Manager": "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
            "Ambulance Staff": "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
        };
        return map[role] || "bg-gray-100 text-gray-700";
    };

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 w-full max-w-md shadow-2xl border-l border-gray-200 dark:border-slate-700 flex flex-col">
                <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-slate-800">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                            Staff — {hospital.name}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 font-mono">
                            Code: {hospital.hospitalCode || "—"} · Public ID: {hospital.hospitalId}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-700 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {loading ? (
                        <div className="flex items-center justify-center py-16 text-gray-400">
                            <RefreshCw size={20} className="animate-spin mr-2" />
                            Loading staff...
                        </div>
                    ) : staff.length === 0 ? (
                        <div className="text-center py-16 text-gray-400">
                            <Users size={36} className="mx-auto mb-3 opacity-40" />
                            <p className="text-sm">No staff linked to this hospital yet.</p>
                        </div>
                    ) : (
                        staff.map((s) => (
                            <div
                                key={s._id}
                                className="bg-gray-50 dark:bg-slate-800 rounded-xl p-4 border border-gray-100 dark:border-slate-700"
                            >
                                <div className="flex items-center justify-between">
                                    <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                                        {s.displayName}
                                    </p>
                                    <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${roleBadge(s.role)}`}>
                                        {s.role}
                                    </span>
                                </div>
                                {s.employeeId && (
                                    <p className="text-xs text-gray-500 dark:text-slate-400 mt-1 font-mono">
                                        ID: {s.employeeId}
                                    </p>
                                )}
                                <span className={`inline-block mt-2 text-[11px] font-bold px-2 py-0.5 rounded-full ${s.profileStatus === "Active" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-gray-200 text-gray-600"}`}>
                                    {s.profileStatus}
                                </span>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}

// -------------------------------------------------------------------
// Main HospitalsPage
// -------------------------------------------------------------------
export default function HospitalsPage() {
    const [hospitals, setHospitals] = useState([]);
    const [managers, setManagers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState("");
    const [toast, setToast] = useState(null);
    const [formOpen, setFormOpen] = useState(false);
    const [editHospital, setEditHospital] = useState(null);
    const [staffHospital, setStaffHospital] = useState(null);
    const [locationHospital, setLocationHospital] = useState(null);
    const [deactivating, setDeactivating] = useState(null);
    const [verifyingId, setVerifyingId] = useState(null);

    const [filterStatus, setFilterStatus] = useState("All");

    const showToast = (message, type = "success") =>
        setToast({ message, type });

    const handleSaveLocation = async (coords, entrance) => {
        if (!locationHospital) return;
        try {
            await api.patch(`/hospitals/${locationHospital._id}/location`, {
                latitude: coords.lat,
                longitude: coords.lon,
                entranceLatitude: entrance?.lat,
                entranceLongitude: entrance?.lon,
            });
            showToast("Hospital location saved. Verification pending.", "success");
            setLocationHospital(null);
            load(true);
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to update location.", "error");
        }
    };

    const handleVerifyLocation = async (hospital) => {
        setVerifyingId(hospital._id);
        try {
            await api.patch(`/hospitals/${hospital._id}/verify-location`);
            showToast(`Location verified for "${hospital.name}".`, "success");
            load(true);
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to verify location.", "error");
        } finally {
            setVerifyingId(null);
        }
    };

    const load = useCallback(async (showSpin = false) => {
        try {
            showSpin ? setRefreshing(true) : setLoading(true);
            const [hRes, mRes] = await Promise.all([
                api.get("/hospitals"),
                api.get("/hospitals/managers"),
            ]);
            setHospitals(hRes.data?.data || []);
            setManagers(mRes.data?.data || []);
        } catch (e) {
            showToast(e.response?.data?.message || "Failed to load hospitals.", "error");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    // Summary Statistics
    const summary = useMemo(() => {
        let active = 0;
        let inactive = 0;
        let managed = 0;
        let verifiedLocation = 0;
        let missingLocation = 0;

        hospitals.forEach((h) => {
            if (h.status === "Active") active++;
            else inactive++;
            const hasMgr = Array.isArray(h.managedBy) ? h.managedBy.length > 0 : Boolean(h.managedBy);
            if (hasMgr) managed++;

            const hasCoords = h.location?.coordinates && h.location.coordinates.length >= 2;
            if (h.isLocationVerified) verifiedLocation++;
            else if (!hasCoords) missingLocation++;
        });

        return {
            total: hospitals.length,
            active,
            inactive,
            managed,
            verifiedLocation,
            missingLocation,
        };
    }, [hospitals]);

    const handleDeactivate = async (hospital) => {
        if (!window.confirm(`Deactivate "${hospital.name}"? This will mark it Inactive.`)) return;
        setDeactivating(hospital._id);
        try {
            await api.delete(`/hospitals/${hospital._id}`);
            showToast(`"${hospital.name}" has been deactivated.`);
            load(true);
        } catch (e) {
            showToast(e.response?.data?.message || "Failed to deactivate.", "error");
        } finally {
            setDeactivating(null);
        }
    };

    const filtered = hospitals.filter((h) => {
        const q = search.toLowerCase().trim();
        const searchMatch =
            !q ||
            h.name?.toLowerCase().includes(q) ||
            h.hospitalCode?.toLowerCase().includes(q) ||
            h.hospitalId?.toLowerCase().includes(q) ||
            h.district?.toLowerCase().includes(q) ||
            h.type?.toLowerCase().includes(q);

        if (!searchMatch) return false;

        const hasMgr = Array.isArray(h.managedBy) ? h.managedBy.length > 0 : Boolean(h.managedBy);
        const hasCoords = h.location?.coordinates && h.location.coordinates.length >= 2;

        if (filterStatus === "Active") return h.status === "Active";
        if (filterStatus === "Inactive") return h.status === "Inactive";
        if (filterStatus === "Managed") return hasMgr;
        if (filterStatus === "Unmanaged") return !hasMgr;
        if (filterStatus === "Verified Location") return Boolean(h.isLocationVerified);
        if (filterStatus === "Pending Verification") return hasCoords && !h.isLocationVerified;
        if (filterStatus === "Location Missing") return !hasCoords;

        return true;
    });

    const typeBadge = (type) => {
        const map = {
            "Government Hospital": "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
            "Community Health Centre": "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
            "Primary Health Centre": "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
            "Private Hospital": "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
            Clinic: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
        };
        return map[type] || "bg-gray-100 text-gray-700";
    };

    const renderManagers = (h) => {
        const mgrs = Array.isArray(h.managedBy) ? h.managedBy : (h.managedBy ? [h.managedBy] : []);
        if (mgrs.length === 0) return "—";
        return mgrs.map((m) => m.displayName || m.employeeId).join(", ");
    };

    return (
        <div className="space-y-6">
            {/* TOAST */}
            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}

            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center">
                        <Building2 size={24} className="text-[#2D6A4F] dark:text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                            Hospitals
                        </h1>
                        <p className="text-gray-500 dark:text-slate-400 mt-0.5 text-sm">
                            {hospitals.length} hospital{hospitals.length !== 1 ? "s" : ""} registered in ecosystem
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-3">
                    <button
                        onClick={() => load(true)}
                        disabled={refreshing}
                        className="border border-[#2D6A4F] dark:border-emerald-600 text-[#2D6A4F] dark:text-emerald-400 px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-semibold disabled:opacity-60 hover:bg-[#F2F7F4] dark:hover:bg-emerald-900/20 transition"
                    >
                        <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                        Refresh
                    </button>
                    <button
                        onClick={() => {
                            setEditHospital(null);
                            setFormOpen(true);
                        }}
                        className="bg-[#2D6A4F] dark:bg-emerald-600 hover:bg-[#1B4332] dark:hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-bold transition"
                    >
                        <Plus size={18} />
                        Add Hospital
                    </button>
                </div>
            </div>

            {/* SUMMARY CARDS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
                    <p className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">Total Hospitals</p>
                    <p className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1">{summary.total}</p>
                </div>
                <div className="bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl p-4 shadow-sm">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider">Active Hospitals</p>
                    <p className="text-2xl font-black text-emerald-900 dark:text-emerald-300 mt-1">{summary.active}</p>
                </div>
                <div className="bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm">
                    <p className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">Inactive Hospitals</p>
                    <p className="text-2xl font-black text-gray-700 dark:text-slate-300 mt-1">{summary.inactive}</p>
                </div>
                <div className="bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 rounded-2xl p-4 shadow-sm">
                    <p className="text-xs font-bold text-purple-800 dark:text-purple-400 uppercase tracking-wider">Manager Assigned</p>
                    <p className="text-2xl font-black text-purple-900 dark:text-purple-300 mt-1">{summary.managed}</p>
                </div>
            </div>

            {/* SEARCH AND FILTERS */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                        type="text"
                        placeholder="Search by hospital name, code (MDH1), ID, district, or type..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500"
                    />
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {[
                        "All",
                        "Active",
                        "Inactive",
                        "Managed",
                        "Unmanaged",
                        "Verified Location",
                        "Pending Verification",
                        "Location Missing",
                    ].map((st) => (
                        <button
                            key={st}
                            onClick={() => setFilterStatus(st)}
                            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold transition shrink-0 border ${
                                filterStatus === st
                                    ? "bg-[#2D6A4F] text-white border-[#2D6A4F] dark:bg-emerald-600 dark:border-emerald-600"
                                    : "bg-white dark:bg-slate-900 text-gray-700 dark:text-slate-300 border-gray-200 dark:border-slate-700 hover:bg-gray-50"
                            }`}
                        >
                            {st}
                        </button>
                    ))}
                </div>
            </div>

            {/* CONTENT */}
            {loading ? (
                <div className="flex items-center justify-center py-24 text-gray-400">
                    <RefreshCw size={22} className="animate-spin mr-3" />
                    <span className="font-semibold">Loading hospitals...</span>
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 p-16 text-center">
                    <Building2 size={44} className="mx-auto text-gray-300 dark:text-slate-600 mb-4" />
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        {search ? "No hospitals match your search" : "No hospitals yet"}
                    </h2>
                    <p className="text-gray-400 dark:text-slate-500 mt-2 text-sm">
                        {search ? "Try a different search term." : 'Click "Add Hospital" to register the first hospital.'}
                    </p>
                </div>
            ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filtered.map((h) => (
                        <div
                            key={h._id}
                            className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm flex flex-col transition ${
                                h.status === "Inactive"
                                    ? "border-gray-200 dark:border-slate-700 opacity-60"
                                    : "border-[#E8E0D5] dark:border-slate-700"
                            }`}
                        >
                            {/* Card Header */}
                            <div className="p-5 border-b border-gray-50 dark:border-slate-800">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1 min-w-0">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                                            {h.name}
                                        </h2>
                                        <div className="flex flex-wrap gap-2 mt-1">
                                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300">
                                                Code: {h.hospitalCode || "—"}
                                            </span>
                                            <span className="text-xs font-mono font-medium text-gray-500 dark:text-slate-400">
                                                ID: {h.hospitalId}
                                            </span>
                                        </div>
                                    </div>
                                    <span
                                        className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full ${
                                            h.status === "Active"
                                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                                : "bg-gray-200 text-gray-500 dark:bg-slate-700 dark:text-slate-400"
                                        }`}
                                    >
                                        {h.status}
                                    </span>
                                </div>

                                <div className="mt-3 flex flex-wrap gap-2 items-center">
                                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${typeBadge(h.type)}`}>
                                        {h.type}
                                    </span>
                                    {h.isLocationVerified ? (
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 flex items-center gap-1">
                                            <CheckCircle size={11} /> Verified GPS
                                        </span>
                                    ) : h.location?.coordinates?.length >= 2 ? (
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 flex items-center gap-1">
                                            <MapPin size={11} /> GPS Pending
                                        </span>
                                    ) : (
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 flex items-center gap-1">
                                            <MapPin size={11} /> No GPS
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Card Body */}
                            <div className="p-5 flex-1 space-y-2 text-sm">
                                {h.district && (
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">District: </span>
                                        <span className="font-medium text-slate-800 dark:text-slate-200">
                                            {h.district}, {h.state}
                                        </span>
                                    </p>
                                )}
                                {h.phone && (
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">Phone: </span>
                                        <span className="font-medium text-slate-800 dark:text-slate-200">{h.phone}</span>
                                    </p>
                                )}
                                {h.location?.coordinates?.length >= 2 && (
                                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                                        GPS: {h.location.coordinates[1].toFixed(5)}, {h.location.coordinates[0].toFixed(5)}
                                    </p>
                                )}
                                <p>
                                    <span className="text-gray-400 dark:text-slate-500">Manager(s): </span>
                                    <span className="font-medium text-slate-800 dark:text-slate-200">
                                        {renderManagers(h)}
                                    </span>
                                </p>
                            </div>

                            {/* Card Footer Actions */}
                            <div className="px-5 py-4 border-t border-gray-50 dark:border-slate-800 flex flex-wrap gap-2">
                                <button
                                    onClick={() => setLocationHospital(h)}
                                    className="flex-1 min-w-[70px] flex items-center justify-center gap-1 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 rounded-xl py-2 text-xs font-bold hover:bg-blue-50 dark:hover:bg-blue-900/20 transition"
                                >
                                    <MapPin size={13} />
                                    {h.location?.coordinates?.length >= 2 ? "Edit GPS" : "Add GPS"}
                                </button>
                                {h.location?.coordinates?.length >= 2 && !h.isLocationVerified && (
                                    <button
                                        onClick={() => handleVerifyLocation(h)}
                                        disabled={verifyingId === h._id}
                                        className="flex-1 min-w-[70px] flex items-center justify-center gap-1 border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-xl py-2 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50 transition"
                                    >
                                        <ShieldCheck size={13} />
                                        {verifyingId === h._id ? "..." : "Verify GPS"}
                                    </button>
                                )}
                                <button
                                    onClick={() => setStaffHospital(h)}
                                    className="flex-1 min-w-[60px] flex items-center justify-center gap-1.5 border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 rounded-xl py-2 text-xs font-bold hover:bg-gray-50 dark:hover:bg-slate-800 transition"
                                >
                                    <Users size={14} />
                                    Staff
                                </button>
                                <button
                                    onClick={() => {
                                        setEditHospital(h);
                                        setFormOpen(true);
                                    }}
                                    className="flex-1 min-w-[60px] flex items-center justify-center gap-1.5 border border-[#2D6A4F] dark:border-emerald-600 text-[#2D6A4F] dark:text-emerald-400 rounded-xl py-2 text-xs font-bold hover:bg-[#F2F7F4] dark:hover:bg-emerald-900/20 transition"
                                >
                                    <Pencil size={14} />
                                    Edit
                                </button>
                                {h.status === "Active" && (
                                    <button
                                        onClick={() => handleDeactivate(h)}
                                        disabled={deactivating === h._id}
                                        className="flex-1 min-w-[70px] flex items-center justify-center gap-1.5 border border-red-200 dark:border-red-800 text-red-500 dark:text-red-400 rounded-xl py-2 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-900/20 disabled:opacity-50 transition"
                                    >
                                        <PowerOff size={14} />
                                        {deactivating === h._id ? "..." : "Deactivate"}
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* MODALS */}
            <HospitalFormModal
                open={formOpen}
                hospital={editHospital}
                managers={managers}
                onClose={() => {
                    setFormOpen(false);
                    setEditHospital(null);
                }}
                onSaved={() => {
                    setFormOpen(false);
                    setEditHospital(null);
                    showToast(editHospital ? "Hospital updated." : "Hospital created.");
                    load(true);
                }}
            />

            <StaffDrawer
                hospital={staffHospital}
                open={Boolean(staffHospital)}
                onClose={() => setStaffHospital(null)}
            />

            {locationHospital && (
                <HospitalLocationPicker
                    hospital={locationHospital}
                    initialCoords={
                        locationHospital.location?.coordinates?.length >= 2
                            ? {
                                  lat: locationHospital.location.coordinates[1],
                                  lon: locationHospital.location.coordinates[0],
                              }
                            : null
                    }
                    initialEntrance={
                        locationHospital.ambulanceEntrance?.latitude &&
                        locationHospital.ambulanceEntrance?.longitude
                            ? {
                                  lat: locationHospital.ambulanceEntrance.latitude,
                                  lon: locationHospital.ambulanceEntrance.longitude,
                              }
                            : null
                    }
                    onConfirm={handleSaveLocation}
                    onClose={() => setLocationHospital(null)}
                />
            )}
        </div>
    );
}
