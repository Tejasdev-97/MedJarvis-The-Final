import { useState } from "react";
import { AlertTriangle, X, ShieldAlert, Clock, CheckCircle } from "lucide-react";
import { grantEmergencyBreakGlassAccess } from "../../services/emergencyAccessService";

export default function EmergencyBreakGlassModal({
    patient,
    emergencyConfig,
    onClose,
    onGranted,
}) {
    const [reason, setReason] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    if (!patient) return null;

    const categoryLabels = emergencyConfig?.allowedCategoryLabels || [];
    const durationMinutes = emergencyConfig?.durationMinutes || 60;
    const minLen = emergencyConfig?.requireDetailedReason === false ? 3 : 5;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const trimmed = reason.trim();
        if (trimmed.length < minLen) {
            setError(
                `Please provide an emergency justification reason (at least ${minLen} characters).`
            );
            return;
        }

        try {
            setLoading(true);
            const res = await grantEmergencyBreakGlassAccess({
                patientId: patient._id,
                emergencyReason: trimmed,
            });
            onGranted?.(res.data, patient._id);
            onClose();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Failed to authorise emergency break-glass access."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="emergency-modal-title"
        >
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-red-200 dark:border-red-900/70 shadow-2xl w-full max-w-lg overflow-hidden">
                {/* Header */}
                <div className="bg-red-600 dark:bg-red-700 text-white px-5 py-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <AlertTriangle size={20} className="shrink-0" />
                        <div>
                            <h2 id="emergency-modal-title" className="text-base font-bold leading-tight">
                                Confirm Emergency Break-Glass Access
                            </h2>
                            <p className="text-xs text-red-100">
                                Restricted clinical override — logged &amp; notified to patient
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Cancel emergency modal"
                        className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-red-700/60 transition cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} className="p-5 space-y-4">
                    <div className="rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#E8E0D5] dark:border-slate-700 p-3.5 text-sm">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                            Patient: {patient.firstName} {patient.lastName}
                        </p>
                        <p className="text-xs font-mono text-[#2D6A4F] dark:text-emerald-400 mt-0.5">
                            {patient.medJarvisId || patient._id}
                        </p>
                    </div>

                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                        <p className="font-semibold flex items-center gap-1.5">
                            <ShieldAlert size={14} className="shrink-0 text-amber-600 dark:text-amber-400" />
                            Emergency Policy Restrictions
                        </p>
                        <p className="flex items-center gap-1.5">
                            <Clock size={13} className="shrink-0" />
                            Automatic backend expiration in{" "}
                            <strong>{durationMinutes} minutes</strong> (cannot be extended).
                        </p>
                        {categoryLabels.length > 0 && (
                            <div>
                                <p className="font-semibold mb-1">
                                    Permitted categories ({categoryLabels.length}):
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {categoryLabels.map((lbl) => (
                                        <span
                                            key={lbl}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                                        >
                                            <CheckCircle size={10} className="text-[#2D6A4F] dark:text-emerald-400" />
                                            {lbl}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div>
                        <label
                            htmlFor="emergency-reason-input"
                            className="block text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300 mb-1.5"
                        >
                            Mandatory Emergency Reason *
                        </label>
                        <textarea
                            id="emergency-reason-input"
                            rows={3}
                            required
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="State clinical emergency reason (e.g. Patient unconscious in ER triage, checking allergies and blood group)..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            This justification is permanently recorded in the Audit Ledger and shown to the patient.
                        </p>
                    </div>

                    {error && (
                        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300">
                            {error}
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="px-4 py-2.5 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-semibold transition cursor-pointer disabled:opacity-60"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading || reason.trim().length < minLen}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            <AlertTriangle size={15} />
                            <span>
                                {loading ? "Authorising..." : "Confirm Emergency Access"}
                            </span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

