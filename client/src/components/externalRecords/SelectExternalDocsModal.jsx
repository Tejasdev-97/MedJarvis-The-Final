import { useEffect, useState } from "react";
import {
    X,
    FileText,
    CheckCircle,
    AlertTriangle,
    Loader2,
    ShieldCheck,
    CheckSquare,
    Square,
} from "lucide-react";
import { getExternalRecordsForGrant } from "../../services/accessGrantService";

function formatDate(dateStr) {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

export default function SelectExternalDocsModal({
    grant,
    onClose,
    onConfirm,
    loading: submitLoading,
}) {
    const [records, setRecords] = useState([]);
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [fetching, setFetching] = useState(true);
    const [fetchError, setFetchError] = useState("");

    useEffect(() => {
        let isMounted = true;
        const fetchRecords = async () => {
            try {
                setFetching(true);
                setFetchError("");
                const res = await getExternalRecordsForGrant(grant._id);
                if (isMounted) {
                    const list = res.data.data || [];
                    setRecords(list);
                    // By default keep all unselected to require explicit patient choice
                    setSelectedIds(new Set());
                }
            } catch (err) {
                if (isMounted) {
                    setFetchError(
                        err.response?.data?.message ||
                            "Failed to load your external records."
                    );
                }
            } finally {
                if (isMounted) setFetching(false);
            }
        };

        if (grant?._id) {
            fetchRecords();
        }
        return () => {
            isMounted = false;
        };
    }, [grant]);

    const toggleSelect = (id) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === records.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(records.map((r) => r._id)));
        }
    };

    const handleConfirmSelected = () => {
        const approvedIds = Array.from(selectedIds);
        onConfirm(grant._id, {
            externalRecordIds: approvedIds,
            scopes: grant.scopes,
        });
    };

    const handleSkipExternalRecords = () => {
        const filteredScopes = (grant.scopes || []).filter(
            (s) => s !== "EXTERNAL_RECORDS"
        );
        onConfirm(grant._id, {
            externalRecordIds: [],
            scopes: filteredScopes,
        });
    };

    const providerName = grant.provider?.displayName || "Healthcare Provider";

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5] dark:border-slate-700 flex-shrink-0">
                    <div className="flex items-center gap-2">
                        <FileText size={18} className="text-[#2D6A4F]" />
                        <h2 className="font-semibold text-[#1B4332] dark:text-slate-100 text-base">
                            Select Documents to Share
                        </h2>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={submitLoading}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Subtitle / context */}
                <div className="px-6 py-3 bg-[#F0FBF4] dark:bg-slate-800/60 border-b border-[#E8E0D5] dark:border-slate-700 text-xs text-[#1B4332] dark:text-slate-300">
                    <p>
                        <span className="font-semibold">{providerName}</span> requested
                        access to your External Medical Records. Please choose exactly
                        which documents they can view.
                    </p>
                </div>

                {/* Body */}
                <div className="overflow-y-auto flex-1 p-6 space-y-4">
                    {fetching && (
                        <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-500">
                            <Loader2 size={32} className="animate-spin text-[#2D6A4F]" />
                            <p className="text-sm">Loading your documents…</p>
                        </div>
                    )}

                    {!fetching && fetchError && (
                        <div className="flex items-start gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 text-red-700 dark:text-red-400 text-sm">
                            <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                            <span>{fetchError}</span>
                        </div>
                    )}

                    {!fetching && !fetchError && records.length === 0 && (
                        <div className="text-center py-10 space-y-3">
                            <FileText size={40} className="mx-auto text-slate-300 dark:text-slate-600" />
                            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                                You have not uploaded any external records yet.
                            </p>
                            <p className="text-xs text-slate-400">
                                You can proceed to approve the other requested permissions
                                without sharing any external records.
                            </p>
                        </div>
                    )}

                    {!fetching && !fetchError && records.length > 0 && (
                        <div className="space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                    {selectedIds.size} of {records.length} selected
                                </span>
                                <button
                                    type="button"
                                    onClick={toggleSelectAll}
                                    className="text-xs font-semibold text-[#2D6A4F] hover:underline"
                                >
                                    {selectedIds.size === records.length
                                        ? "Deselect All"
                                        : "Select All"}
                                </button>
                            </div>

                            <div className="space-y-2">
                                {records.map((r) => {
                                    const isSelected = selectedIds.has(r._id);
                                    return (
                                        <div
                                            key={r._id}
                                            onClick={() => toggleSelect(r._id)}
                                            className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                                                isSelected
                                                    ? "bg-[#F0FBF4] dark:bg-emerald-950/20 border-[#2D6A4F] dark:border-emerald-600"
                                                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-300"
                                            }`}
                                        >
                                            <div className="mt-0.5 text-[#2D6A4F] flex-shrink-0">
                                                {isSelected ? (
                                                    <CheckSquare size={18} />
                                                ) : (
                                                    <Square size={18} className="text-slate-400" />
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                        {r.title}
                                                    </p>
                                                    {r.isVerified && (
                                                        <ShieldCheck
                                                            size={14}
                                                            className="text-emerald-500 flex-shrink-0"
                                                            title="Verified"
                                                        />
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                    <span>{r.facilityName}</span>
                                                    <span>•</span>
                                                    <span>{formatDate(r.recordDate)}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex flex-col sm:flex-row gap-2.5 px-6 py-4 border-t border-[#E8E0D5] dark:border-slate-700 flex-shrink-0 bg-slate-50/50 dark:bg-slate-800/50">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={submitLoading}
                        className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>

                    {records.length > 0 && (
                        <button
                            type="button"
                            onClick={handleSkipExternalRecords}
                            disabled={submitLoading}
                            className="py-2.5 px-4 rounded-xl border border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-400 dark:hover:bg-amber-900/20 text-sm font-medium transition-colors disabled:opacity-50"
                        >
                            Decline Records Only
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleConfirmSelected}
                        disabled={submitLoading || fetching}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm shadow-md transition-all disabled:opacity-60"
                    >
                        {submitLoading ? (
                            <Loader2 size={15} className="animate-spin" />
                        ) : (
                            <CheckCircle size={15} />
                        )}
                        {selectedIds.size > 0
                            ? `Share ${selectedIds.size} Document${selectedIds.size > 1 ? "s" : ""} & Approve`
                            : "Approve (No Documents Shared)"}
                    </button>
                </div>
            </div>
        </div>
    );
}

