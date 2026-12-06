import { useEffect, useState } from "react";
import {
    Plus,
    RefreshCw,
    Users,
    UserRound,
    Building2,
    CheckCircle2,
    AlertCircle,
    Search,
} from "lucide-react";

import api from "../services/api";
import CreateHospitalManagerModal from "../components/users/CreateHospitalManagerModal";

export default function UsersPage() {
    const [profile, setProfile] = useState({});

    const [managers, setManagers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [errorMsg, setErrorMsg] = useState("");

    const [createModalOpen, setCreateModalOpen] = useState(false);

    useEffect(() => {
        try {
            const stored = JSON.parse(
                localStorage.getItem("profile") || "{}"
            );
            setProfile(stored);
        } catch {
            setProfile({});
        }
    }, []);

    const role = profile.role || "Patient";
    const canManageUsers = role === "Super Admin";

    useEffect(() => {
        if (canManageUsers) {
            loadManagers();
        } else {
            setLoading(false);
        }
    }, [canManageUsers]);

    async function loadManagers(showRefresh = false) {
        try {
            if (showRefresh) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }
            setErrorMsg("");

            const res = await api.get("/auth/profiles/all-managers");

            setManagers(
                Array.isArray(res.data?.data)
                    ? res.data.data
                    : []
            );
        } catch (err) {
            console.error("Load managers error:", err);
            setErrorMsg(err.response?.data?.message || "Failed to load Hospital Manager profiles.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }

    const filteredManagers = managers.filter((m) => {
        const q = searchQuery.toLowerCase().trim();
        if (!q) return true;
        return (
            m.displayName?.toLowerCase().includes(q) ||
            m.employeeId?.toLowerCase().includes(q) ||
            m.phone?.toLowerCase().includes(q) ||
            m.hospital?.toLowerCase().includes(q) ||
            m.hospitalCode?.toLowerCase().includes(q) ||
            m.hospitalPublicId?.toLowerCase().includes(q)
        );
    });

    if (!canManageUsers) {
        return (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-12 text-center max-w-lg mx-auto mt-10">
                <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Super Admin Access Only</h2>
                <p className="text-sm text-gray-500 dark:text-slate-400 mt-2">
                    Manage Profiles is restricted to Super Admin users. Hospital Managers manage staff from the Staff Profiles page.
                </p>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-[300px]">
                <div className="flex items-center gap-3 text-[#2D6A4F] dark:text-emerald-400">
                    <RefreshCw size={22} className="animate-spin" />
                    <span className="font-semibold">Loading Hospital Manager profiles...</span>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center">
                        <Users size={24} className="text-[#2D6A4F] dark:text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                            Manage Profiles
                        </h1>
                        <p className="text-gray-500 dark:text-slate-400 mt-0.5 text-sm">
                            System-wide Hospital Manager Profiles ({managers.length} active managers)
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-3">
                    <button
                        type="button"
                        onClick={() => loadManagers(true)}
                        disabled={refreshing}
                        className="border border-[#2D6A4F] text-[#2D6A4F] dark:border-emerald-500 dark:text-emerald-400 px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-semibold disabled:opacity-60 hover:bg-[#F2F7F4] dark:hover:bg-emerald-900/20 transition"
                    >
                        <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                        Refresh
                    </button>

                    <button
                        type="button"
                        onClick={() => setCreateModalOpen(true)}
                        className="bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-5 py-2.5 rounded-xl flex gap-2 items-center text-sm font-bold transition shadow-sm"
                    >
                        <Plus size={18} />
                        Create Hospital Manager
                    </button>
                </div>
            </div>

            {/* SEARCH */}
            <div className="relative max-w-md">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                    type="text"
                    placeholder="Search by manager name, ID, phone, hospital or code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder-gray-400 focus:ring-2 focus:ring-[#2D6A4F] outline-none"
                />
            </div>

            {errorMsg && (
                <div className="flex items-center gap-2 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-700 rounded-xl px-4 py-3 text-sm font-semibold">
                    <AlertCircle size={16} />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* MANAGER PROFILE CARDS */}
            {filteredManagers.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-100 dark:border-slate-800 p-12 text-center">
                    <UserRound size={42} className="mx-auto text-gray-400 dark:text-slate-500 mb-3" />
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                        {searchQuery ? "No matching managers found" : "No Hospital Manager profiles found"}
                    </h2>
                    <p className="text-gray-500 dark:text-slate-400 mt-2 text-sm">
                        {searchQuery
                            ? "Try adjusting your search query."
                            : 'Click "Create Hospital Manager" to assign the first manager.'}
                    </p>
                </div>
            ) : (
                <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredManagers.map((m) => (
                        <div
                            key={m._id}
                            className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-[#E8E0D5] dark:border-slate-800 p-5 flex flex-col justify-between"
                        >
                            <div>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex-1 min-w-0">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                                            {m.displayName}
                                        </h2>
                                        <span className="inline-block mt-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300">
                                            Hospital Manager
                                        </span>
                                    </div>
                                    <UserRound size={22} className="text-gray-400 dark:text-slate-500 shrink-0 mt-0.5" />
                                </div>

                                <div className="mt-4 space-y-2 text-sm">
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">Manager ID: </span>
                                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                            {m.employeeId || "—"}
                                        </span>
                                    </p>
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">Phone / Account: </span>
                                        <span className="font-medium text-slate-800 dark:text-slate-200">
                                            {m.phone || "—"}
                                        </span>
                                    </p>
                                    <p>
                                        <span className="text-gray-400 dark:text-slate-500">Hospital: </span>
                                        <span className="font-bold text-slate-900 dark:text-slate-100">
                                            {m.hospital}
                                        </span>
                                    </p>
                                    <div className="flex flex-wrap gap-2 pt-1 text-xs font-mono">
                                        <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded font-bold">
                                            Code: {m.hospitalCode}
                                        </span>
                                        <span className="bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 px-2 py-0.5 rounded font-bold">
                                            ID: {m.hospitalPublicId}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* MODAL */}
            <CreateHospitalManagerModal
                open={createModalOpen}
                onClose={() => setCreateModalOpen(false)}
                onSuccess={() => {
                    setCreateModalOpen(false);
                    loadManagers(true);
                }}
            />
        </div>
    );
}