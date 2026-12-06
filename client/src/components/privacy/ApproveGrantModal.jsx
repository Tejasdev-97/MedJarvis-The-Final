import { useState } from "react";
import {
    X,
    ShieldCheck,
    CheckSquare,
    Square,
    AlertTriangle,
    User,
    Clock,
    Loader2,
    FileText,
    XCircle,
} from "lucide-react";
import { SCOPE_LABELS } from "../../constants/accessScopes";

function formatRequestedDuration(grant) {
    if (!grant?.expiresAt) return "No expiry (until revoked)";
    const baseMs = grant.requestedAt
        ? new Date(grant.requestedAt).getTime()
        : Date.now();
    const diffHours = Math.round(
        (new Date(grant.expiresAt).getTime() - baseMs) / (1000 * 60 * 60)
    );
    if (diffHours <= 0) return "Custom duration";
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"}`;
    const days = Math.round(diffHours / 24);
    return `${days} day${days === 1 ? "" : "s"}`;
}

export default function ApproveGrantModal({
    grant,
    onClose,
    onConfirm,
    onDeny,
    loading = false,
}) {
    const requestedScopes =
        grant?.requestedScopes?.length > 0
            ? grant.requestedScopes
            : grant?.scopes || [];

    const [selectedScopes, setSelectedScopes] = useState(requestedScopes);
    const [reviewStep, setReviewStep] = useState(false);
    const [localError, setLocalError] = useState("");

    if (!grant) return null;

    const providerName = grant.provider?.displayName || "Healthcare Provider";
    const providerRole = grant.provider?.role || "Provider";
    const providerHospital = grant.provider?.hospital || "";

    const toggleScope = (scope) => {
        if (!requestedScopes.includes(scope)) return;
        setLocalError("");
        setSelectedScopes((prev) =>
            prev.includes(scope)
                ? prev.filter((s) => s !== scope)
                : [...prev, scope]
        );
    };

    const handleContinue = () => {
        if (selectedScopes.length === 0) {
            setLocalError(
                "Select at least one permission to approve, or deny the request."
            );
            return;
        }
        setLocalError("");
        setReviewStep(true);
    };

    const handleConfirmFinal = () => {
        if (selectedScopes.length === 0) {
            setLocalError(
                "Select at least one permission to approve, or deny the request."
            );
            return;
        }
        setLocalError("");
        onConfirm(grant, selectedScopes);
    };

    const excludedScopes = requestedScopes.filter(
        (s) => !selectedScopes.includes(s)
    );
    const includesExternalDocs = selectedScopes.includes("EXTERNAL_RECORDS");

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-700 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5] dark:border-slate-800 flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#D8F3DC] dark:bg-emerald-950 flex items-center justify-center text-[#2D6A4F] dark:text-emerald-400">
                            <ShieldCheck size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-[#1B4332] dark:text-slate-100">
                                {reviewStep
                                    ? "Confirm Consent Permissions"
                                    : "Review Access Request"}
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Choose which requested categories to share
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        aria-label="Close modal"
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors disabled:opacity-50"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="overflow-y-auto flex-1 p-6 space-y-5">
                    {/* Provider identity card */}
                    <div className="bg-[#F0FDF4] dark:bg-emerald-950/30 border border-[#B7E4C7] dark:border-emerald-800 rounded-2xl p-4 space-y-2.5">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#2D6A4F] text-white flex items-center justify-center flex-shrink-0">
                                <User size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="font-bold text-[#1B4332] dark:text-slate-100 truncate">
                                    {providerName}
                                </p>
                                <p className="text-xs text-[#2D6A4F] dark:text-emerald-400 font-medium">
                                    {providerRole}
                                    {providerHospital ? ` · ${providerHospital}` : ""}
                                </p>
                            </div>
                        </div>

                        <div className="pt-2 border-t border-[#D8F3DC] dark:border-emerald-900/60 text-xs space-y-1 text-slate-700 dark:text-slate-300">
                            <p>
                                <span className="font-semibold">Purpose:</span>{" "}
                                {grant.purpose || "Medical consultation"}
                            </p>
                            {grant.requestMessage && (
                                <p>
                                    <span className="font-semibold">Note:</span>{" "}
                                    {grant.requestMessage}
                                </p>
                            )}
                            <p className="flex items-center gap-1.5">
                                <Clock size={12} className="text-[#2D6A4F] dark:text-emerald-400" />
                                <span>
                                    <span className="font-semibold">Requested Duration:</span>{" "}
                                    {formatRequestedDuration(grant)}
                                </span>
                            </p>
                        </div>
                    </div>

                    {!reviewStep ? (
                        /* Step 1: Select / deselect requested scopes */
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                                    Requested Permissions ({selectedScopes.length} of{" "}
                                    {requestedScopes.length} selected)
                                </p>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                    Uncheck any category you do not want to share
                                </span>
                            </div>

                            <div className="space-y-2">
                                {requestedScopes.map((scope) => {
                                    const checked = selectedScopes.includes(scope);
                                    return (
                                        <button
                                            key={scope}
                                            type="button"
                                            onClick={() => toggleScope(scope)}
                                            className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-all ${
                                                checked
                                                    ? "bg-[#F0FDF4] dark:bg-emerald-950/30 border-[#2D6A4F] dark:border-emerald-600 text-[#1B4332] dark:text-emerald-200"
                                                    : "bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                                            }`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="flex-shrink-0 text-[#2D6A4F] dark:text-emerald-400">
                                                    {checked ? (
                                                        <CheckSquare size={18} />
                                                    ) : (
                                                        <Square
                                                            size={18}
                                                            className="text-slate-400 dark:text-slate-500"
                                                        />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold truncate">
                                                        {SCOPE_LABELS[scope] || scope}
                                                    </p>
                                                    {scope === "EXTERNAL_RECORDS" && checked && (
                                                        <p className="text-[11px] text-[#2D6A4F] dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                                                            <FileText size={11} />
                                                            You will select exact documents next
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                            <span
                                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                                                    checked
                                                        ? "bg-[#D8F3DC] dark:bg-emerald-900/60 text-[#1B4332] dark:text-emerald-300"
                                                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400"
                                                }`}
                                            >
                                                {checked ? "Allowed" : "Excluded"}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        /* Step 2: Final patient review before confirming */
                        <div className="space-y-4">
                            <div className="rounded-2xl border border-[#D8F3DC] dark:border-emerald-900/60 bg-white dark:bg-slate-800/60 p-4 space-y-3">
                                <p className="text-xs font-bold uppercase tracking-wide text-[#2D6A4F] dark:text-emerald-400">
                                    Will Be Shared ({selectedScopes.length})
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {selectedScopes.map((scope) => (
                                        <span
                                            key={scope}
                                            className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#D8F3DC] dark:bg-emerald-900/60 text-[#1B4332] dark:text-emerald-200 border border-[#95D5B2] dark:border-emerald-700"
                                        >
                                            {SCOPE_LABELS[scope] || scope}
                                        </span>
                                    ))}
                                </div>

                                {excludedScopes.length > 0 && (
                                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700 space-y-1.5">
                                        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            Deselected / Excluded ({excludedScopes.length})
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {excludedScopes.map((scope) => (
                                                <span
                                                    key={scope}
                                                    className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 line-through"
                                                >
                                                    {SCOPE_LABELS[scope] || scope}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {includesExternalDocs && (
                                <div className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300">
                                    <FileText size={14} className="mt-0.5 flex-shrink-0" />
                                    <span>
                                        External Records is selected. Next, you will choose the
                                        exact uploaded documents to share.
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {localError && (
                        <div className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                            <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                            <span>{localError}</span>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-[#E8E0D5] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-col sm:flex-row gap-2.5 flex-shrink-0">
                    {!reviewStep ? (
                        <>
                            <button
                                type="button"
                                onClick={() => onDeny(grant._id)}
                                disabled={loading}
                                className="px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                            >
                                <XCircle size={14} />
                                Deny Request
                            </button>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={loading}
                                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleContinue}
                                disabled={loading || selectedScopes.length === 0}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                                <ShieldCheck size={16} />
                                Review & Continue
                            </button>
                        </>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={() => setReviewStep(false)}
                                disabled={loading}
                                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                                Back to Edit
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmFinal}
                                disabled={loading || selectedScopes.length === 0}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            >
                                {loading ? (
                                    <Loader2 size={16} className="animate-spin" />
                                ) : (
                                    <ShieldCheck size={16} />
                                )}
                                {includesExternalDocs
                                    ? "Select External Documents"
                                    : "Confirm Consent"}
                            </button>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
