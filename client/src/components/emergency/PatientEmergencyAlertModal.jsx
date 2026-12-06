import { useState } from "react";
import {
    AlertTriangle,
    X,
    ChevronLeft,
    ChevronRight,
    Clock,
    ShieldCheck,
    User,
    FileText,
    CheckCircle2,
} from "lucide-react";

export default function PatientEmergencyAlertModal({
    alerts = [],
    onClosePopup,
    onAcknowledge,
}) {
    const [index, setIndex] = useState(0);
    const [acknowledgingId, setAcknowledgingId] = useState(null);

    if (!Array.isArray(alerts) || alerts.length === 0) {
        return null;
    }

    const safeIndex = Math.min(index, alerts.length - 1);
    const current = alerts[safeIndex];

    const handleAcknowledge = async () => {
        if (!current?._id) return;
        try {
            setAcknowledgingId(current._id);
            await onAcknowledge?.(current._id);
            setIndex((i) => Math.max(0, Math.min(i, alerts.length - 2)));
        } finally {
            setAcknowledgingId(null);
        }
    };

    const expiresAt = current.grantExpiresAt ? new Date(current.grantExpiresAt) : null;
    const isStillActive = expiresAt && expiresAt > new Date();

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="patient-emergency-alert-title"
        >
            <div className="relative w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border-2 border-red-500 dark:border-red-600 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95">
                {/* Red Emergency Header with Top-Right X */}
                <div className="bg-red-600 dark:bg-red-700 text-white px-6 py-4 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                            <AlertTriangle size={22} />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 id="patient-emergency-alert-title" className="text-lg font-bold">
                                    {current.title || "Emergency Access Alert"}
                                </h2>
                                {alerts.length > 1 && (
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                                        {safeIndex + 1} of {alerts.length}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-red-100 mt-0.5">
                                {current.message || "Emergency access to your medical records was used."}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClosePopup}
                        aria-label="Close emergency notification"
                        title="Dismiss popup (keeps alert unread in Privacy Center)"
                        className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Details */}
                <div className="p-6 space-y-4 text-sm max-h-[75dvh] overflow-y-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#E8E0D5] dark:border-slate-700">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <User size={12} /> Accessed By
                            </p>
                            <p className="font-bold text-slate-900 dark:text-slate-100 mt-1">
                                {current.accessedByName}
                            </p>
                            <p className="text-xs text-[#2D6A4F] dark:text-emerald-400 font-medium">
                                {current.accessedByRole}
                                {current.facility ? ` · ${current.facility}` : ""}
                            </p>
                        </div>

                        <div className="p-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#E8E0D5] dark:border-slate-700">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                <Clock size={12} /> Date &amp; Duration
                            </p>
                            <p className="font-semibold text-slate-900 dark:text-slate-100 mt-1 text-xs">
                                {new Date(current.createdAt).toLocaleString("en-IN")}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                {current.durationMinutes || 60} mins ·{" "}
                                <span
                                    className={`font-bold ${
                                        isStillActive
                                            ? "text-red-600 dark:text-red-400"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    {isStillActive ? "Active Override" : "Expired"}
                                </span>
                            </p>
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/70">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-red-700 dark:text-red-300 flex items-center gap-1">
                            <FileText size={12} /> Stated Emergency Reason
                        </p>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                            {current.emergencyReason}
                        </p>
                    </div>

                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
                            <ShieldCheck size={13} className="text-[#2D6A4F] dark:text-emerald-400" />
                            Categories Made Available
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {(current.categoriesShared || []).map((cat) => (
                                <span
                                    key={cat}
                                    className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[#E8F5E9] dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-300 border border-[#B7E4C7] dark:border-emerald-800"
                                >
                                    {cat}
                                </span>
                            ))}
                        </div>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        This event is permanently recorded in your Privacy Center and Access Ledger. Pressing &times; closes this alert for now without deleting the record.
                    </p>

                    {/* Footer Controls */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {alerts.length > 1 ? (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIndex((i) => Math.max(0, i - 1))}
                                    disabled={safeIndex === 0}
                                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                >
                                    <ChevronLeft size={14} /> Prev
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIndex((i) => Math.min(alerts.length - 1, i + 1))}
                                    disabled={safeIndex >= alerts.length - 1}
                                    className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                                >
                                    Next <ChevronRight size={14} />
                                </button>
                            </div>
                        ) : (
                            <span />
                        )}

                        <div className="flex items-center gap-2 justify-end">
                            <button
                                type="button"
                                onClick={onClosePopup}
                                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={handleAcknowledge}
                                disabled={acknowledgingId === current._id}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                            >
                                <CheckCircle2 size={14} />
                                <span>
                                    {acknowledgingId === current._id
                                        ? "Acknowledging..."
                                        : "Acknowledge Alert"}
                                </span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

