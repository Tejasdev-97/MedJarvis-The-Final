import { useState, useEffect } from "react";
import {
    Camera,
    Upload,
    X,
    CheckCircle,
    AlertTriangle,
    ShieldCheck,
    RefreshCw,
    UserCheck,
    FileText,
    CheckSquare,
    Square,
} from "lucide-react";
import CameraScanner from "../scan/CameraScanner";
import ImageScanner from "../scan/ImageScanner";
import { ALL_SCOPES } from "../../constants/accessScopes";
import { verifyProviderQr, grantViaProviderQr } from "../../services/accessGrantService";
import { getMyExternalRecords } from "../../services/externalRecordService";

export default function ScanProviderQrModal({ open, onClose, onSuccess }) {
    const [scanMode, setScanMode] = useState("camera"); // "camera" | "image"
    const [scannedProvider, setScannedProvider] = useState(null);
    const [verifying, setVerifying] = useState(false);
    const [purpose, setPurpose] = useState("In-person medical consultation");
    const [scopes, setScopes] = useState([
        "PROFILE",
        "MEDICAL_HISTORY",
        "PRESCRIPTIONS",
        "VITALS",
    ]);
    const [durationHours, setDurationHours] = useState(24);
    const [externalRecords, setExternalRecords] = useState([]);
    const [selectedRecordIds, setSelectedRecordIds] = useState([]);
    const [loadingDocs, setLoadingDocs] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleClose = () => {
        setScannedProvider(null);
        setVerifying(false);
        setError("");
        setSelectedRecordIds([]);
        onClose();
    };

    useEffect(() => {
        if (!open || !scannedProvider || !scopes.includes("EXTERNAL_RECORDS")) {
            return;
        }
        let mounted = true;
        (async () => {
            try {
                setLoadingDocs(true);
                const res = await getMyExternalRecords({ limit: 50 });
                if (mounted) {
                    setExternalRecords(res.data?.data || []);
                }
            } catch {
                if (mounted) setExternalRecords([]);
            } finally {
                if (mounted) setLoadingDocs(false);
            }
        })();
        return () => {
            mounted = false;
        };
    }, [open, scannedProvider, scopes]);

    if (!open) return null;

    const handleDetected = async (text) => {
        setError("");
        let providerId = "";
        try {
            if (text.startsWith("{")) {
                const parsed = JSON.parse(text);
                if (parsed.type === "PROVIDER_CONSENT_QR" || parsed.providerId) {
                    providerId = parsed.providerId || "";
                }
            } else {
                providerId = text.trim();
            }
        } catch {
            setError("Could not read Provider QR Code.");
            return;
        }

        if (!providerId) {
            setError("Invalid Provider QR Code format.");
            return;
        }

        try {
            setVerifying(true);
            const res = await verifyProviderQr(providerId);
            if (res.data?.success && res.data?.data) {
                setScannedProvider(res.data.data);
            } else {
                setError("Could not verify provider identity.");
            }
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    "Scanned QR does not correspond to a verified provider."
            );
        } finally {
            setVerifying(false);
        }
    };

    const toggleScope = (val) => {
        setError("");
        setScopes((prev) =>
            prev.includes(val) ? prev.filter((s) => s !== val) : [...prev, val]
        );
    };

    const toggleDoc = (id) => {
        setError("");
        setSelectedRecordIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const handleGrantAccess = async (e) => {
        e.preventDefault();
        if (!scannedProvider?.providerId) return;

        if (!scopes.length) {
            setError("Select at least one data category to share.");
            return;
        }

        if (
            scopes.includes("EXTERNAL_RECORDS") &&
            externalRecords.length > 0 &&
            selectedRecordIds.length === 0
        ) {
            setError(
                "Select at least one external document to share, or uncheck External Records."
            );
            return;
        }

        try {
            setLoading(true);
            setError("");

            const payloadScopes =
                scopes.includes("EXTERNAL_RECORDS") && externalRecords.length === 0
                    ? scopes.filter((s) => s !== "EXTERNAL_RECORDS")
                    : scopes;

            if (!payloadScopes.length) {
                setError("Select at least one valid data category to share.");
                setLoading(false);
                return;
            }

            await grantViaProviderQr({
                providerId: scannedProvider.providerId,
                purpose: purpose.trim() || "In-person medical consultation",
                scopes: payloadScopes,
                durationHours,
                externalRecordIds: payloadScopes.includes("EXTERNAL_RECORDS")
                    ? selectedRecordIds
                    : [],
            });

            onSuccess?.(
                "Access granted successfully to " +
                    (scannedProvider.displayName || "Provider")
            );
            handleClose();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to grant access.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                {/* Header */}
                <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 flex-shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                            <Camera size={20} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                                Scan Doctor / Hospital QR
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Verify provider identity and grant scoped access
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={loading}
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Content */}
                <div className="overflow-y-auto p-5 space-y-4 flex-1">
                    {!scannedProvider ? (
                        <div className="space-y-4">
                            <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScanMode("camera");
                                        setError("");
                                    }}
                                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                                        scanMode === "camera"
                                            ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    <Camera size={14} />
                                    Camera Scan
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScanMode("image");
                                        setError("");
                                    }}
                                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                                        scanMode === "image"
                                            ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm"
                                            : "text-slate-500 dark:text-slate-400"
                                    }`}
                                >
                                    <Upload size={14} />
                                    Upload QR Image
                                </button>
                            </div>

                            {verifying ? (
                                <div className="flex flex-col items-center justify-center py-10 gap-3 text-slate-500">
                                    <RefreshCw size={24} className="animate-spin text-indigo-600" />
                                    <p className="text-xs font-medium">
                                        Verifying provider identity...
                                    </p>
                                </div>
                            ) : scanMode === "camera" ? (
                                <CameraScanner onDetected={handleDetected} onClose={() => {}} />
                            ) : (
                                <ImageScanner onDetected={handleDetected} />
                            )}

                            {error && (
                                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-xs rounded-xl flex items-center gap-2">
                                    <AlertTriangle size={14} />
                                    {error}
                                </div>
                            )}
                        </div>
                    ) : (
                        <form onSubmit={handleGrantAccess} className="space-y-4">
                            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-4 flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold flex-shrink-0">
                                    <UserCheck size={20} />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <h3 className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                            {scannedProvider.displayName}
                                        </h3>
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300">
                                            Verified
                                        </span>
                                    </div>
                                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                                        {scannedProvider.role}
                                        {scannedProvider.hospital
                                            ? ` · ${scannedProvider.hospital}`
                                            : ""}
                                    </p>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 uppercase tracking-wide">
                                    Purpose of Visit
                                </label>
                                <input
                                    type="text"
                                    value={purpose}
                                    onChange={(e) => setPurpose(e.target.value)}
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5 uppercase tracking-wide">
                                    Select Allowed Data Scopes ({scopes.length} selected)
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {ALL_SCOPES.map(({ value, label }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            onClick={() => toggleScope(value)}
                                            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all text-left ${
                                                scopes.includes(value)
                                                    ? "bg-indigo-50 dark:bg-indigo-900/30 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300"
                                                    : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400"
                                            }`}
                                        >
                                            <div
                                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${
                                                    scopes.includes(value)
                                                        ? "bg-indigo-600 border-indigo-600"
                                                        : "border-slate-300"
                                                }`}
                                            >
                                                {scopes.includes(value) && (
                                                    <CheckCircle size={10} className="text-white" />
                                                )}
                                            </div>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {scopes.includes("EXTERNAL_RECORDS") && (
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2 bg-slate-50 dark:bg-slate-800/40">
                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                        <FileText size={13} />
                                        Select External Documents to Share
                                    </p>
                                    {loadingDocs ? (
                                        <p className="text-xs text-slate-500">Loading your documents...</p>
                                    ) : externalRecords.length === 0 ? (
                                        <p className="text-xs text-slate-500">
                                            No uploaded external records found (External Records scope will be skipped).
                                        </p>
                                    ) : (
                                        <div className="max-h-32 overflow-y-auto space-y-1.5">
                                            {externalRecords.map((rec) => {
                                                const picked = selectedRecordIds.includes(rec._id);
                                                return (
                                                    <button
                                                        key={rec._id}
                                                        type="button"
                                                        onClick={() => toggleDoc(rec._id)}
                                                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs text-left ${
                                                            picked
                                                                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-800 dark:text-emerald-200"
                                                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                                                        }`}
                                                    >
                                                        {picked ? (
                                                            <CheckSquare size={14} className="text-emerald-600 flex-shrink-0" />
                                                        ) : (
                                                            <Square size={14} className="text-slate-400 flex-shrink-0" />
                                                        )}
                                                        <span className="truncate font-medium">
                                                            {rec.title}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1 uppercase tracking-wide">
                                    Duration
                                </label>
                                <select
                                    value={durationHours}
                                    onChange={(e) => setDurationHours(parseInt(e.target.value, 10))}
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                >
                                    <option value={4}>4 Hours</option>
                                    <option value={24}>24 Hours</option>
                                    <option value={72}>3 Days</option>
                                    <option value={168}>1 Week</option>
                                </select>
                            </div>

                            {error && (
                                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-300 text-xs rounded-xl flex items-center gap-2">
                                    <AlertTriangle size={14} />
                                    {error}
                                </div>
                            )}

                            <div className="flex gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScannedProvider(null);
                                        setError("");
                                    }}
                                    disabled={loading}
                                    className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                                >
                                    Rescan
                                </button>
                                <button
                                    type="submit"
                                    disabled={loading || scopes.length === 0}
                                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-sm font-semibold shadow-md disabled:opacity-60 transition-all"
                                >
                                    {loading ? (
                                        <RefreshCw size={16} className="animate-spin" />
                                    ) : (
                                        <ShieldCheck size={16} />
                                    )}
                                    Grant Access to Provider
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </div>
    );
}
