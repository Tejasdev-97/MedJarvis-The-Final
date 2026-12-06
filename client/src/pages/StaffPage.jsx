import { useEffect, useState, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Users,
    RefreshCw,
    Upload,
    UserRound,
    Building2,
    AlertCircle,
    Search,
    Filter,
    Plus,
} from "lucide-react";
import api from "../services/api";
import BulkImportModal from "../components/bulk/BulkImportModal";
import CreateStaffProfileModal from "../components/users/CreateStaffProfileModal";

const CATEGORIES = ["All", "Doctors", "Health Workers", "Ambulance Staff", "Supporting Staff"];

const roleBadge = (role) => {
    const map = {
        Doctor: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
        "Health Worker": "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
        "Hospital Manager": "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
        "Ambulance Staff": "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
        "Supporting Staff": "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700",
    };
    return map[role] || "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200";
};

export default function StaffPage() {
    const [profile, setProfile] = useState({});
    const [hospital, setHospital] = useState(null);
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [bulkOpen, setBulkOpen] = useState(false);
    const [createStaffOpen, setCreateStaffOpen] = useState(false);
    const [error, setError] = useState("");

    const [searchParams] = useSearchParams();

    // Filters
    const [activeTab, setActiveTab] = useState(() => {
        const r = searchParams.get("role");
        if (r === "Doctor") return "Doctors";
        if (r === "Health Worker") return "Health Workers";
        if (r === "Ambulance Staff") return "Ambulance Staff";
        if (r === "Supporting Staff") return "Supporting Staff";
        return "All";
    });
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");

    useEffect(() => {
        const r = searchParams.get("role");
        if (r === "Doctor") setActiveTab("Doctors");
        else if (r === "Health Worker") setActiveTab("Health Workers");
        else if (r === "Ambulance Staff") setActiveTab("Ambulance Staff");
        else if (r === "Supporting Staff") setActiveTab("Supporting Staff");
    }, [searchParams]);

    useEffect(() => {
        try {
            const stored = JSON.parse(localStorage.getItem("profile") || "{}");
            setProfile(stored);
        } catch {
            setProfile({});
        }
    }, []);

    const role = profile.role || "";

    const load = useCallback(async (showSpin = false) => {
        if (!role) return;
        try {
            showSpin ? setRefreshing(true) : setLoading(true);
            setError("");

            if (role === "Hospital Manager") {
                const hRes = await api.get("/hospitals/my");
                const h = hRes.data?.data;
                setHospital(h);

                if (h) {
                    const sRes = await api.get(`/hospitals/${h._id}/staff`);
                    setStaff(sRes.data?.data || []);
                }
            } else if (role === "Super Admin") {
                setError("Super Admins manage hospitals from the Hospitals page.");
                setStaff([]);
            } else {
                setError("You do not have permission to view staff profiles.");
                setStaff([]);
            }
        } catch (e) {
            const msg = e.response?.data?.message;
            if (e.response?.status === 404) {
                setError("No hospital is currently linked to your manager profile. Please ask a Super Admin to assign you to a hospital.");
            } else {
                setError(msg || "Failed to load staff.");
            }
            setStaff([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [role]);

    useEffect(() => {
        if (role) load();
    }, [role, load]);

    // Category counts derived from actual data
    const categoryCounts = useMemo(() => {
        const counts = {
            All: staff.length,
            Doctors: 0,
            "Health Workers": 0,
            "Ambulance Staff": 0,
            "Supporting Staff": 0,
        };
        staff.forEach((s) => {
            if (s.role === "Doctor") counts["Doctors"]++;
            else if (s.role === "Health Worker") counts["Health Workers"]++;
            else if (s.role === "Ambulance Staff") counts["Ambulance Staff"]++;
            else if (s.role === "Supporting Staff") counts["Supporting Staff"]++;
        });
        return counts;
    }, [staff]);

    // Filtered staff records
    const filteredStaff = useMemo(() => {
        return staff.filter((s) => {
            // Category match
            if (activeTab === "Doctors" && s.role !== "Doctor") return false;
            if (activeTab === "Health Workers" && s.role !== "Health Worker") return false;
            if (activeTab === "Ambulance Staff" && s.role !== "Ambulance Staff") return false;
            if (activeTab === "Supporting Staff" && s.role !== "Supporting Staff") return false;

            // Status match
            if (statusFilter !== "All" && s.profileStatus !== statusFilter) return false;

            // Search match (Name or ID)
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase().trim();
                const nameMatch = (s.displayName || "").toLowerCase().includes(q);
                const idMatch = (s.employeeId || "").toLowerCase().includes(q);
                const desigMatch = (s.designation || "").toLowerCase().includes(q);
                if (!nameMatch && !idMatch && !desigMatch) return false;
            }

            return true;
        });
    }, [staff, activeTab, statusFilter, searchQuery]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[300px] text-[#2D6A4F] dark:text-emerald-400">
                <RefreshCw size={22} className="animate-spin mr-3" />
                <span className="font-semibold">Loading staff...</span>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center">
                        <Users size={24} className="text-[#2D6A4F] dark:text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                            Staff Profiles
                        </h1>
                        <p className="text-gray-500 dark:text-slate-400 mt-0.5 text-sm">
                            {hospital ? hospital.name : "No hospital assigned"}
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

                    {role === "Hospital Manager" && hospital && (
                        <>
                            <button
                                onClick={() => setCreateStaffOpen(true)}
                                className="bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-bold transition shadow-sm"
                            >
                                <Plus size={18} />
                                Add Staff Profile
                            </button>
                            <button
                                onClick={() => setBulkOpen(true)}
                                className="border border-[#2D6A4F] bg-[#E5F6EA] dark:bg-emerald-950 dark:border-emerald-700 dark:text-emerald-300 text-[#164B45] hover:bg-[#D8F3DC] dark:hover:bg-emerald-900 px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-bold transition"
                            >
                                <Upload size={16} />
                                Bulk Import Staff
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Hospital Info Banner */}
            {hospital && (
                <div className="bg-[#F7FAF8] dark:bg-slate-900 border border-[#D8F3DC] dark:border-emerald-900 rounded-xl px-5 py-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <Building2 size={20} className="text-[#2D6A4F] dark:text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                                {hospital.name}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                                Public ID: {hospital.hospitalId} · Type: {hospital.type}
                                {hospital.district ? ` · ${hospital.district}, ${hospital.state}` : ""}
                            </p>
                        </div>
                    </div>
                    {hospital.hospitalCode && (
                        <div className="bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300 font-mono font-bold text-xs px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 shrink-0">
                            Hospital Code: {hospital.hospitalCode}
                        </div>
                    )}
                </div>
            )}

            {/* Error state */}
            {error && (
                <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl px-5 py-4">
                    <AlertCircle size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{error}</p>
                </div>
            )}

            {/* FIVE CATEGORY TABS */}
            {!error && (
                <div className="border-b border-gray-200 dark:border-slate-800">
                    <div className="flex gap-2 overflow-x-auto pb-px scrollbar-none">
                        {CATEGORIES.map((cat) => {
                            const active = activeTab === cat;
                            const count = categoryCounts[cat] || 0;
                            return (
                                <button
                                    key={cat}
                                    onClick={() => setActiveTab(cat)}
                                    className={`px-4 py-2.5 rounded-t-xl text-sm font-bold transition shrink-0 flex items-center gap-2 border-b-2 ${
                                        active
                                            ? "border-[#2D6A4F] text-[#2D6A4F] dark:border-emerald-500 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30"
                                            : "border-transparent text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200"
                                    }`}
                                >
                                    <span>{cat}</span>
                                    <span
                                        className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                                            active
                                                ? "bg-[#2D6A4F] text-white dark:bg-emerald-600"
                                                : "bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400"
                                        }`}
                                    >
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* SEARCH AND FILTERS */}
            {!error && (
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search staff by name, ID, or designation..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-gray-400 focus:ring-2 focus:ring-[#2D6A4F] outline-none"
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <Filter size={16} className="text-gray-400 shrink-0" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 rounded-xl px-3 py-2.5 outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                    </div>
                </div>
            )}

            {/* STAFF CARDS */}
            {!error && filteredStaff.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 p-16 text-center">
                    <UserRound size={44} className="mx-auto text-gray-300 dark:text-slate-600 mb-4" />
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        {searchQuery ? "No matching staff found" : `No records in ${activeTab}`}
                    </h2>
                    <p className="text-gray-400 dark:text-slate-500 mt-2 text-sm">
                        {searchQuery
                            ? "Try adjusting your search query or status filter."
                            : 'Use "Add Staff Profile" or "Bulk Import Staff" to add personnel.'}
                    </p>
                </div>
            ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredStaff.map((s) => (
                        <div
                            key={s._id}
                            className="bg-white dark:bg-slate-900 rounded-2xl border border-[#E8E0D5] dark:border-slate-700 shadow-sm p-5 flex flex-col justify-between"
                        >
                            <div>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex-1 min-w-0">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                                            {s.displayName || "Unnamed"}
                                        </h2>
                                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                                            <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-full ${roleBadge(s.role)}`}>
                                                {s.role}
                                            </span>
                                            {s.designation && s.role === "Supporting Staff" && (
                                                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300">
                                                    {s.designation}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <UserRound size={22} className="text-gray-300 dark:text-slate-600 shrink-0 mt-0.5" />
                                </div>

                                <div className="mt-4 space-y-2 text-sm">
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">ID / Staff ID: </span>
                                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                            {s.employeeId || "—"}
                                        </span>
                                    </p>
                                    {s.phone && (
                                        <p>
                                            <span className="text-gray-400 dark:text-slate-500">Contact: </span>
                                            <span className="font-medium text-slate-700 dark:text-slate-300">
                                                {s.phone}
                                            </span>
                                        </p>
                                    )}
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">Status: </span>
                                        <span className={`font-semibold ${s.profileStatus === "Active" ? "text-emerald-600 dark:text-emerald-400" : "text-gray-500"}`}>
                                            {s.profileStatus}
                                        </span>
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Individual Staff Creation Modal */}
            <CreateStaffProfileModal
                open={createStaffOpen}
                onClose={() => setCreateStaffOpen(false)}
                onSuccess={() => {
                    setCreateStaffOpen(false);
                    load(true);
                }}
            />

            {/* Bulk Import Modal */}
            <BulkImportModal
                open={bulkOpen}
                onClose={() => setBulkOpen(false)}
                onSuccess={() => {
                    setBulkOpen(false);
                    load(true);
                }}
                isStaffImport={true}
            />
        </div>
    );
}
