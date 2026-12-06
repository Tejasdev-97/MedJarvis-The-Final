import { useState, useEffect, useCallback } from "react";
import api from "../services/api";
import { formatAuditEventName } from "../utils/auditFormatters";
import {
    Activity,
    Search,
    RefreshCw,
    Filter,
    Calendar,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    CheckCircle2,
    XCircle,
    AlertTriangle,
    Shield,
    User,
    Clock,
    FileText,
} from "lucide-react";

const CATEGORIES = [
    { label: "All Categories", value: "ALL" },
    { label: "Emergency Access", value: "EMERGENCY_ACCESS" },
    { label: "View Patient Profile", value: "VIEW_PATIENT_PROFILE" },
    { label: "View Vitals", value: "VIEW_VITALS" },
    { label: "View Prescriptions", value: "VIEW_PRESCRIPTIONS" },
    { label: "Download Health Card", value: "DOWNLOAD_HEALTH_CARD" },
    { label: "Consent Request", value: "CONSENT_REQUEST" },
    { label: "Consent Granted", value: "CONSENT_GRANTED" },
    { label: "Consent Denied", value: "CONSENT_DENIED" },
    { label: "Consent PIN Used", value: "CONSENT_PIN_USED" },
    { label: "QR Scan", value: "QR_SCAN" },
    { label: "Create Patient", value: "CREATE_PATIENT" },
    { label: "Update Patient", value: "UPDATE_PATIENT" },
    { label: "Other", value: "OTHER" },
];

const ROLES = [
    { label: "All Roles", value: "ALL" },
    { label: "Super Admin", value: "Super Admin" },
    { label: "Hospital Manager", value: "Hospital Manager" },
    { label: "Doctor", value: "Doctor" },
    { label: "Health Worker", value: "Health Worker" },
    { label: "Ambulance Staff", value: "Ambulance Staff" },
    { label: "Patient", value: "Patient" },
];

function formatDateTime(dateStr) {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    return d.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

function timeAgo(dateStr) {
    if (!dateStr) return "";
    const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (seconds < 60) return "Just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString();
}

export default function AuditActivityPage() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [expandedId, setExpandedId] = useState(null);

    // Filters
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("ALL");
    const [roleFilter, setRoleFilter] = useState("ALL");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    // Pagination
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(15);
    const [pagination, setPagination] = useState({
        total: 0,
        page: 1,
        limit: 15,
        pages: 1,
    });

    const fetchLogs = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const params = {
                page,
                limit,
            };

            if (search.trim()) params.search = search.trim();
            if (category !== "ALL") params.category = category;
            if (roleFilter !== "ALL") params.role = roleFilter;
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;

            const res = await api.get("/dashboard/audit-logs", { params });

            if (res.data?.success) {
                setLogs(res.data.data.logs || []);
                setPagination(
                    res.data.data.pagination || {
                        total: 0,
                        page: 1,
                        limit,
                        pages: 1,
                    }
                );
            }
        } catch (err) {
            console.error("Fetch audit logs error:", err);
            setError(
                err.response?.data?.message ||
                    "Unable to load audit & activity logs."
            );
        } finally {
            setLoading(false);
        }
    }, [page, limit, search, category, roleFilter, startDate, endDate]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        fetchLogs();
    };

    const handleClearFilters = () => {
        setSearch("");
        setCategory("ALL");
        setRoleFilter("ALL");
        setStartDate("");
        setEndDate("");
        setPage(1);
    };

    const hasActiveFilters =
        Boolean(search) ||
        category !== "ALL" ||
        roleFilter !== "ALL" ||
        Boolean(startDate) ||
        Boolean(endDate);

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1B4332] dark:text-emerald-400 font-serif tracking-tight">
                        Audit & Activity Logs
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium">
                        Comprehensive security audit trail, patient data access, and platform event logs
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={fetchLogs}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-[#FAF7F2] dark:hover:bg-slate-800 shadow-sm transition disabled:opacity-50"
                    >
                        <RefreshCw size={14} className={loading ? "animate-spin text-[#2D6A4F]" : ""} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* Error Message */}
            {error && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-800 dark:bg-red-950/40 dark:border-red-900/60 dark:text-red-300">
                    {error}
                </div>
            )}

            {/* Filters Bar */}
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3">
                <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
                    {/* Search Input */}
                    <div className="relative flex-1">
                        <Search
                            size={16}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by action, details, actor, or facility..."
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-800 bg-[#FAF7F2] dark:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] transition"
                        />
                    </div>

                    {/* Category Filter */}
                    <div className="w-full md:w-56">
                        <select
                            value={category}
                            onChange={(e) => {
                                setCategory(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-800 bg-[#FAF7F2] dark:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] transition"
                        >
                            {CATEGORIES.map((c) => (
                                <option key={c.value} value={c.value}>
                                    {c.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Role Filter */}
                    <div className="w-full md:w-48">
                        <select
                            value={roleFilter}
                            onChange={(e) => {
                                setRoleFilter(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-800 bg-[#FAF7F2] dark:bg-slate-800/60 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] transition"
                        >
                            {ROLES.map((r) => (
                                <option key={r.value} value={r.value}>
                                    {r.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Search & Clear Buttons */}
                    <div className="flex items-center gap-2">
                        <button
                            type="submit"
                            className="px-4 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold shadow-sm transition"
                        >
                            Search
                        </button>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className="px-3 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-gray-50 transition"
                            >
                                Reset
                            </button>
                        )}
                    </div>
                </form>

                {/* Date range pickers */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                        <Calendar size={13} />
                        Date range:
                    </span>
                    <input
                        type="date"
                        value={startDate}
                        onChange={(e) => {
                            setStartDate(e.target.value);
                            setPage(1);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E8E0D5] dark:border-slate-800 bg-[#FAF7F2] dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                        type="date"
                        value={endDate}
                        onChange={(e) => {
                            setEndDate(e.target.value);
                            setPage(1);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E8E0D5] dark:border-slate-800 bg-[#FAF7F2] dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200"
                    />
                </div>
            </div>

            {/* Results Count Summary */}
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 px-1">
                <span>
                    Showing {logs.length > 0 ? (page - 1) * limit + 1 : 0}–
                    {Math.min(pagination.total, page * limit)} of {pagination.total} audit records
                </span>
                <div className="flex items-center gap-1.5">
                    <span>Rows per page:</span>
                    <select
                        value={limit}
                        onChange={(e) => {
                            setLimit(Number(e.target.value));
                            setPage(1);
                        }}
                        className="rounded-lg border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                    >
                        <option value={10}>10</option>
                        <option value={15}>15</option>
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                    </select>
                </div>
            </div>

            {/* Audit Logs Table */}
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs min-w-[850px]">
                        <thead className="bg-[#FAF7F2] dark:bg-slate-800/60 border-b border-[#E8E0D5] dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider text-[11px]">
                            <tr>
                                <th className="px-4 py-3.5 w-36">Timestamp</th>
                                <th className="px-4 py-3.5 w-64">Action & Event</th>
                                <th className="px-4 py-3.5 w-40">Actor & Role</th>
                                <th className="px-4 py-3.5 w-44">Target / Patient</th>
                                <th className="px-4 py-3.5">Details</th>
                                <th className="px-4 py-3.5 text-center w-28">Status</th>
                            </tr>
                        </thead>

                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                            {loading ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-400">
                                        <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-[#2D6A4F]" />
                                        <span>Loading audit records from MongoDB Atlas...</span>
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center text-slate-400">
                                        <Shield size={32} className="mx-auto mb-2 opacity-30 text-[#2D6A4F]" />
                                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                                            No audit records found
                                        </p>
                                        <p className="text-[11px] text-slate-400 mt-1">
                                            Try adjusting your filters or search keywords.
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                logs.map((log) => {
                                    const isSuccess = log.result !== "DENIED" && log.result !== "ERROR";
                                    const actorName =
                                        log.profile?.name ||
                                        log.user?.name ||
                                        log.role ||
                                        "System User";
                                    const actorRole =
                                        log.role || log.profile?.role || "Staff";
                                    const targetText =
                                        log.patient?.name
                                            ? `Patient: ${log.patient.name}`
                                            : log.target || "System Resource";
                                    const isExpanded = expandedId === log._id;

                                    return (
                                        <tr
                                            key={log._id}
                                            className="hover:bg-[#FAF7F2]/60 dark:hover:bg-slate-800/40 transition-colors"
                                        >
                                            {/* Timestamp */}
                                            <td className="px-4 py-3 whitespace-nowrap align-top">
                                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                                    {formatDateTime(log.createdAt)}
                                                </div>
                                                <div className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                                                    {timeAgo(log.createdAt)}
                                                </div>
                                            </td>

                                            {/* Action & Category */}
                                            <td className="px-4 py-3 align-top">
                                                <div className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                                                    {formatAuditEventName(log.action, log.actionCategory)}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                    <span
                                                        className="font-mono text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded tracking-tight"
                                                        title="Original MongoDB action code"
                                                    >
                                                        {log.action}
                                                    </span>
                                                    {log.actionCategory && log.actionCategory !== "OTHER" && (
                                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-[#E5F6EA] text-[#2D6A4F] dark:bg-emerald-950/60 dark:text-emerald-300 border border-[#B7E4C7]/60 dark:border-emerald-800/40">
                                                            {log.actionCategory}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Actor */}
                                            <td className="px-4 py-3 align-top">
                                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                                    {actorName}
                                                </div>
                                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                                    {actorRole}
                                                </span>
                                            </td>

                                            {/* Target */}
                                            <td className="px-4 py-3 align-top">
                                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                                    {targetText}
                                                </span>
                                            </td>

                                            {/* Details */}
                                            <td className="px-4 py-3 align-top max-w-sm">
                                                <div
                                                    onClick={() => setExpandedId(isExpanded ? null : log._id)}
                                                    className="cursor-pointer group"
                                                    title="Click to toggle full details"
                                                >
                                                    <p className={`text-slate-600 dark:text-slate-400 ${isExpanded ? "whitespace-normal break-words" : "line-clamp-2"}`}>
                                                        {log.details || "—"}
                                                    </p>
                                                    {log.facility && (
                                                        <span className="text-[10px] text-slate-400 block mt-0.5">
                                                            Facility: {log.facility}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            {/* Status */}
                                            <td className="px-4 py-3 text-center whitespace-nowrap align-top">
                                                <span
                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                                        isSuccess
                                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                                            : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 border border-red-200 dark:border-red-800"
                                                    }`}
                                                >
                                                    {isSuccess ? (
                                                        <CheckCircle2 size={12} />
                                                    ) : (
                                                        <XCircle size={12} />
                                                    )}
                                                    {log.result || "SUCCESS"}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                {pagination.pages > 1 && (
                    <div className="flex items-center justify-between px-4 py-3 bg-[#FAF7F2] dark:bg-slate-800/60 border-t border-[#E8E0D5] dark:border-slate-800">
                        <span className="text-xs font-semibold text-slate-500">
                            Page {page} of {pagination.pages}
                        </span>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-gray-50 disabled:opacity-40 transition"
                            >
                                <ChevronLeft size={14} />
                                Previous
                            </button>

                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                                disabled={page >= pagination.pages}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-gray-50 disabled:opacity-40 transition"
                            >
                                Next
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

