import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
    FileText,
    Upload,
    Search,
    Filter,
    Trash2,
    Eye,
    RefreshCw,
    AlertTriangle,
    CheckCircle,
    ShieldCheck,
    FlaskConical,
    Stethoscope,
    Syringe,
    ScanLine,
    FolderOpen,
    ArrowLeft,
    LayoutGrid,
    List,
    Calendar,
} from "lucide-react";
import {
    getMyExternalRecords,
    getPatientExternalRecords,
    deleteExternalRecord,
} from "../services/externalRecordService";
import UploadRecordModal from "../components/externalRecords/UploadRecordModal";
import DocumentPreviewModal from "../components/externalRecords/DocumentPreviewModal";
import PermanentDeleteModal from "../components/externalRecords/PermanentDeleteModal";
import RecordThumbnail from "../components/externalRecords/RecordThumbnail";

function getStoredProfile() {
    try {
        const raw = localStorage.getItem("profile");
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

// ── Constants ─────────────────────────────────────────────────
const RECORD_TYPE_MAP = {
    LAB_REPORT: {
        label: "Lab Report",
        color: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
        Icon: FlaskConical,
    },
    HOSPITAL_DISCHARGE: {
        label: "Discharge Summary",
        color: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
        Icon: Stethoscope,
    },
    PRESCRIPTION: {
        label: "Prescription",
        color: "bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300",
        Icon: FileText,
    },
    VACCINATION: {
        label: "Vaccination Record",
        color: "bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
        Icon: Syringe,
    },
    RADIOLOGY: {
        label: "Imaging / Radiology",
        color: "bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300",
        Icon: ScanLine,
    },
    PATHOLOGY: {
        label: "Pathology Report",
        color: "bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300",
        Icon: FlaskConical,
    },
    REFERRAL: {
        label: "Referral Letter",
        color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-950/60 dark:text-yellow-300",
        Icon: FileText,
    },
    CONSULTATION: {
        label: "Consultation Note",
        color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
        Icon: Stethoscope,
    },
    OTHER: {
        label: "Other",
        color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        Icon: FolderOpen,
    },
};

function getTypeInfo(type) {
    return RECORD_TYPE_MAP[type] || RECORD_TYPE_MAP.OTHER;
}

function formatDate(dateStr) {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatFileSize(bytes) {
    if (!bytes || bytes === 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileTypeBadge(mime, filename = "") {
    if (mime?.includes("pdf") || filename?.toLowerCase().endsWith(".pdf")) {
        return (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800">
                PDF
            </span>
        );
    }
    return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            IMG
        </span>
    );
}

// ── Summary card ──────────────────────────────────────────────
function SummaryCard({ label, count, colorClass, Icon }) {
    return (
        <div
            className={`flex items-center gap-3 px-4 py-3 rounded-2xl border ${colorClass} bg-white dark:bg-slate-900 shadow-sm`}
        >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-current/10">
                <Icon size={16} />
            </div>
            <div>
                <p className="text-xl font-bold leading-none">{count}</p>
                <p className="text-xs opacity-70 mt-0.5">{label}</p>
            </div>
        </div>
    );
}

// ── Grid View Card ─────────────────────────────────────────────
function GridRecordCard({ record, onPreview, onRequestDelete, canDelete }) {
    const { label, color } = getTypeInfo(record.recordType);

    return (
        <div className="group bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-2xl shadow-sm hover:shadow-md transition-all flex flex-col overflow-hidden">
            {/* Visual Preview Header */}
            <div
                onClick={() => onPreview(record)}
                className="relative h-44 bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer overflow-hidden border-b border-slate-100 dark:border-slate-800"
            >
                <RecordThumbnail
                    recordId={record._id}
                    recordType={record.recordType}
                    documentMimeType={record.documentMimeType}
                    thumbnailStatus={record.thumbnailStatus}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    fallbackSize={32}
                />

                {/* File Type Pill */}
                <div className="absolute top-2.5 left-2.5 z-10">
                    {getFileTypeBadge(record.documentMimeType, record.originalFileName)}
                </div>

                {/* Verification Badge */}
                {record.isVerified && (
                    <div className="absolute top-2.5 right-2.5 z-10 bg-emerald-500 text-white rounded-full p-1 shadow">
                        <ShieldCheck size={13} title="Clinically Verified" />
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${color}`}
                        >
                            {label}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                            {formatFileSize(record.fileSize)}
                        </span>
                    </div>

                    <h3
                        onClick={() => onPreview(record)}
                        className="font-semibold text-slate-900 dark:text-slate-100 text-sm leading-snug line-clamp-1 hover:text-[#2D6A4F] cursor-pointer"
                        title={record.title}
                    >
                        {record.title}
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {record.facilityName}
                    </p>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                        <Calendar size={12} />
                        {formatDate(record.recordDate)}
                    </span>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={() => onPreview(record)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#F0FBF4] hover:bg-[#D8F3DC] text-[#2D6A4F] dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 dark:text-emerald-300 transition-colors"
                            title="Preview Document"
                        >
                            <Eye size={13} />
                            <span>View</span>
                        </button>

                        {canDelete && (
                            <button
                                onClick={() => onRequestDelete(record)}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                title="Permanently Delete Document"
                            >
                                <Trash2 size={14} />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── List View Row ──────────────────────────────────────────────
function ListRecordRow({ record, onPreview, onRequestDelete, canDelete }) {
    const { label, color } = getTypeInfo(record.recordType);

    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-xl shadow-sm hover:shadow transition-all gap-3">
            {/* Left info */}
            <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Thumbnail */}
                <div
                    onClick={() => onPreview(record)}
                    className="w-14 h-14 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex-shrink-0 cursor-pointer overflow-hidden flex items-center justify-center"
                >
                    <RecordThumbnail
                        recordId={record._id}
                        recordType={record.recordType}
                        documentMimeType={record.documentMimeType}
                        thumbnailStatus={record.thumbnailStatus}
                        className="w-full h-full object-cover"
                        fallbackSize={20}
                    />
                </div>

                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        {getFileTypeBadge(record.documentMimeType, record.originalFileName)}
                        <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${color}`}
                        >
                            {label}
                        </span>
                        {record.isVerified && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle size={10} /> Verified
                            </span>
                        )}
                    </div>

                    <h4
                        onClick={() => onPreview(record)}
                        className="font-semibold text-slate-900 dark:text-slate-100 text-sm truncate hover:text-[#2D6A4F] cursor-pointer mt-1"
                        title={record.title}
                    >
                        {record.title}
                    </h4>

                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {record.facilityName}
                    </p>
                </div>
            </div>

            {/* Middle metadata */}
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 sm:px-4 sm:border-l sm:border-r border-slate-100 dark:border-slate-800">
                <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                        Record Date
                    </span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                        {formatDate(record.recordDate)}
                    </span>
                </div>
                <div>
                    <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                        Size
                    </span>
                    <span>{formatFileSize(record.fileSize)}</span>
                </div>
            </div>

            {/* Right actions */}
            <div className="flex items-center gap-2 justify-end flex-shrink-0">
                <button
                    onClick={() => onPreview(record)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F0FBF4] hover:bg-[#D8F3DC] text-[#2D6A4F] dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 dark:text-emerald-300 transition-colors"
                >
                    <Eye size={13} />
                    <span>View</span>
                </button>

                {canDelete && (
                    <button
                        onClick={() => onRequestDelete(record)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        title="Delete Permanently"
                    >
                        <Trash2 size={15} />
                    </button>
                )}
            </div>
        </div>
    );
}

// ── Main Page ─────────────────────────────────────────────────
export default function ExternalRecordsPage() {
    const profile = useMemo(() => getStoredProfile(), []);
    const { patientId: paramPatientId } = useParams();
    const navigate = useNavigate();

    const isDoctorView = useMemo(() => {
        if (paramPatientId) return true;
        return profile?.role && profile.role !== "Patient";
    }, [paramPatientId, profile]);

    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [toast, setToast] = useState(null);

    // View mode: Grid or List (remembered via localStorage)
    const [viewMode, setViewMode] = useState(() => {
        return localStorage.getItem("medjarvis_records_view_mode") || "grid";
    });

    const handleViewModeChange = (mode) => {
        setViewMode(mode);
        localStorage.setItem("medjarvis_records_view_mode", mode);
    };

    // Modals
    const [showUpload, setShowUpload] = useState(false);
    const [previewRec, setPreviewRec] = useState(null);
    const [recordToDelete, setRecordToDelete] = useState(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    // Search & Filter
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("");

    const showToast = (msg, type = "success") => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3500);
    };

    const loadRecords = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            let res;
            if (isDoctorView && paramPatientId) {
                res = await getPatientExternalRecords(paramPatientId, {
                    limit: 100,
                });
            } else {
                res = await getMyExternalRecords({ limit: 100 });
            }
            setRecords(res.data.data || []);
        } catch (err) {
            setError(
                err.response?.data?.message || "Failed to load external records."
            );
        } finally {
            setLoading(false);
        }
    }, [isDoctorView, paramPatientId]);

    useEffect(() => {
        loadRecords();
    }, [loadRecords]);

    // ── Permanent Deletion Handler ─────────────────────────────
    const handleConfirmPermanentDelete = async (id) => {
        try {
            setDeleteLoading(true);
            await deleteExternalRecord(id);
            setRecords((prev) => prev.filter((r) => r._id !== id));
            setRecordToDelete(null);
            showToast("Medical record and stored files permanently deleted.");
        } catch (err) {
            showToast(err.response?.data?.message || "Deletion failed.", "error");
        } finally {
            setDeleteLoading(false);
        }
    };

    // ── Filtered & Sorted list ─────────────────────────────────
    // Sorting: newest recordDate first, secondary newest createdAt
    const filtered = records
        .filter((r) => {
            const q = search.toLowerCase();
            const matchSearch =
                !q ||
                r.title.toLowerCase().includes(q) ||
                r.facilityName.toLowerCase().includes(q);
            const matchType = !typeFilter || r.recordType === typeFilter;
            return matchSearch && matchType;
        })
        .sort((a, b) => {
            const dateA = new Date(a.recordDate).getTime();
            const dateB = new Date(b.recordDate).getTime();
            if (dateB !== dateA) return dateB - dateA;
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

    // ── Summary counts ─────────────────────────────────────────
    const counts = {
        total: records.length,
        lab: records.filter((r) => r.recordType === "LAB_REPORT").length,
        discharge: records.filter((r) => r.recordType === "HOSPITAL_DISCHARGE")
            .length,
        rx: records.filter((r) => r.recordType === "PRESCRIPTION").length,
    };

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-12">
            {/* Toast Notification */}
            {toast && (
                <div
                    className={`fixed top-4 right-4 z-50 px-5 py-3 rounded-2xl shadow-2xl text-sm font-medium flex items-center gap-2 ${
                        toast.type === "error"
                            ? "bg-red-600 text-white"
                            : "bg-emerald-600 text-white"
                    }`}
                >
                    {toast.type === "error" ? (
                        <AlertTriangle size={15} />
                    ) : (
                        <CheckCircle size={15} />
                    )}
                    {toast.msg}
                </div>
            )}

            {/* Back button if opened by doctor via patient-summary */}
            {paramPatientId && (
                <button
                    onClick={() => navigate(-1)}
                    className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                    <ArrowLeft size={16} /> Back to Patient
                </button>
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2D6A4F] to-[#52B788] flex items-center justify-center shadow-lg flex-shrink-0">
                        <FileText size={22} className="text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-[#1B4332] dark:text-slate-100">
                            External Medical Records
                        </h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {isDoctorView
                                ? "Secure MongoDB GridFS storage · Shared under consent"
                                : "Persistent MongoDB GridFS documents · Clinical provenance"}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={loadRecords}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                        title="Refresh Library"
                    >
                        <RefreshCw
                            size={16}
                            className={loading ? "animate-spin" : ""}
                        />
                    </button>

                    {!isDoctorView && (
                        <button
                            onClick={() => setShowUpload(true)}
                            className="flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm shadow-md transition-all"
                        >
                            <Upload size={16} />
                            Upload Record
                        </button>
                    )}
                </div>
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SummaryCard
                    label="Total Records"
                    count={counts.total}
                    colorClass="border-[#D8F3DC] text-[#2D6A4F]"
                    Icon={FileText}
                />
                <SummaryCard
                    label="Lab Reports"
                    count={counts.lab}
                    colorClass="border-blue-200 text-blue-700"
                    Icon={FlaskConical}
                />
                <SummaryCard
                    label="Discharge Summaries"
                    count={counts.discharge}
                    colorClass="border-purple-200 text-purple-700"
                    Icon={Stethoscope}
                />
                <SummaryCard
                    label="Prescriptions"
                    count={counts.rx}
                    colorClass="border-green-200 text-green-700"
                    Icon={FileText}
                />
            </div>

            {/* Search, Filter & View Switcher Bar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-2 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
                <div className="flex flex-1 flex-col sm:flex-row gap-2.5">
                    {/* Search Input */}
                    <div className="relative flex-1">
                        <Search
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                            type="text"
                            placeholder="Search by title or facility…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] placeholder:text-slate-400"
                        />
                    </div>

                    {/* Category Filter */}
                    <div className="relative sm:w-48">
                        <Filter
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <select
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            className="w-full pl-8 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] appearance-none"
                        >
                            <option value="">All Categories</option>
                            {Object.entries(RECORD_TYPE_MAP).map(
                                ([value, { label }]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                )
                            )}
                        </select>
                    </div>
                </div>

                {/* View Switcher Toggle */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 self-end md:self-auto">
                    <button
                        onClick={() => handleViewModeChange("grid")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            viewMode === "grid"
                                ? "bg-[#2D6A4F] text-white shadow-sm"
                                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                        title="Grid View"
                    >
                        <LayoutGrid size={14} />
                        <span>Grid</span>
                    </button>
                    <button
                        onClick={() => handleViewModeChange("list")}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            viewMode === "list"
                                ? "bg-[#2D6A4F] text-white shadow-sm"
                                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                        title="List View"
                    >
                        <List size={14} />
                        <span>List</span>
                    </button>
                </div>
            </div>

            {/* Records Content */}
            {loading && (
                <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
                    <RefreshCw size={28} className="animate-spin text-[#2D6A4F]" />
                    <p className="text-sm">Loading medical document library…</p>
                </div>
            )}

            {!loading && error && (
                <div className="flex flex-col items-center justify-center gap-3 py-16 text-red-500">
                    <AlertTriangle size={36} />
                    <p className="text-sm font-medium">{error}</p>
                    <button onClick={loadRecords} className="text-xs underline">
                        Retry
                    </button>
                </div>
            )}

            {!loading && !error && records.length === 0 && (
                <div className="flex flex-col items-center justify-center gap-4 py-20 text-slate-400 dark:text-slate-500">
                    <div className="w-16 h-16 rounded-2xl bg-[#F0FBF4] dark:bg-slate-800 flex items-center justify-center">
                        <FileText size={32} className="text-[#2D6A4F] opacity-50" />
                    </div>
                    <div className="text-center">
                        <p className="font-semibold text-slate-700 dark:text-slate-200 text-base">
                            {isDoctorView
                                ? "No external records shared"
                                : "No records in your library"}
                        </p>
                        <p className="text-sm mt-1 max-w-sm">
                            {isDoctorView
                                ? "The patient has not shared any external medical documents under this consent grant."
                                : "Upload your medical records (PDFs, lab reports, prescriptions) for secure persistent storage."}
                        </p>
                    </div>
                    {!isDoctorView && (
                        <button
                            onClick={() => setShowUpload(true)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm shadow-md transition-all"
                        >
                            <Upload size={15} /> Upload Record
                        </button>
                    )}
                </div>
            )}

            {!loading && !error && records.length > 0 && filtered.length === 0 && (
                <div className="text-center py-16 text-slate-400 dark:text-slate-500">
                    <Search size={32} className="mx-auto mb-3 opacity-30" />
                    <p className="text-sm font-medium">No records match your search or filter.</p>
                </div>
            )}

            {/* Grid View */}
            {!loading && !error && filtered.length > 0 && viewMode === "grid" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filtered.map((record) => (
                        <GridRecordCard
                            key={record._id}
                            record={record}
                            onPreview={setPreviewRec}
                            onRequestDelete={setRecordToDelete}
                            canDelete={!isDoctorView}
                        />
                    ))}
                </div>
            )}

            {/* List View */}
            {!loading && !error && filtered.length > 0 && viewMode === "list" && (
                <div className="space-y-2.5">
                    {filtered.map((record) => (
                        <ListRecordRow
                            key={record._id}
                            record={record}
                            onPreview={setPreviewRec}
                            onRequestDelete={setRecordToDelete}
                            canDelete={!isDoctorView}
                        />
                    ))}
                </div>
            )}

            {/* Modals */}
            {showUpload && (
                <UploadRecordModal
                    onClose={() => setShowUpload(false)}
                    onSuccess={() => {
                        setShowUpload(false);
                        showToast("Document saved to MongoDB GridFS.");
                        loadRecords();
                    }}
                />
            )}

            {previewRec && (
                <DocumentPreviewModal
                    recordId={previewRec._id}
                    recordTitle={previewRec.title}
                    isDoctor={isDoctorView}
                    doctorName={profile?.displayName || "Healthcare Provider"}
                    patientName="Patient"
                    onClose={() => setPreviewRec(null)}
                />
            )}

            {recordToDelete && (
                <PermanentDeleteModal
                    record={recordToDelete}
                    onClose={() => setRecordToDelete(null)}
                    onConfirm={handleConfirmPermanentDelete}
                    loading={deleteLoading}
                />
            )}
        </div>
    );
}
