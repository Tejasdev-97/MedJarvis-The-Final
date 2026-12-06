import { AlertTriangle, Trash2, Loader2, X } from "lucide-react";

export default function PermanentDeleteModal({
    record,
    onClose,
    onConfirm,
    loading,
}) {
    if (!record) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
            <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/40 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2.5 text-red-600">
                        <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950/50 flex items-center justify-center flex-shrink-0">
                            <AlertTriangle size={18} className="text-red-600" />
                        </div>
                        <h3 className="font-semibold text-slate-800 dark:text-slate-100 text-base">
                            Permanently Delete Record?
                        </h3>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={loading}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
                        Are you sure you want to permanently delete:
                    </p>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                        <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {record.title}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                            {record.facilityName}
                        </p>
                    </div>
                    <p className="text-xs text-red-600 dark:text-red-400 leading-relaxed font-medium">
                        This action will permanently delete the uploaded document from MongoDB GridFS and its associated record. This action cannot be undone.
                    </p>
                </div>

                {/* Footer */}
                <div className="flex gap-2.5 px-6 py-4 bg-slate-50/70 dark:bg-slate-800/50 border-t border-slate-100 dark:border-slate-800">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => onConfirm(record._id)}
                        disabled={loading}
                        className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold shadow-md transition-colors disabled:opacity-60"
                    >
                        {loading ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <Trash2 size={16} />
                        )}
                        {loading ? "Deleting…" : "Delete Permanently"}
                    </button>
                </div>
            </div>
        </div>
    );
}

