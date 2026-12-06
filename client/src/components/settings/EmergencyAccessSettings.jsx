import { useEffect, useState } from "react";
import {
    ShieldAlert,
    Save,
    RefreshCw,
    Lock,
    CheckCircle2,
    AlertTriangle,
    Bell,
    Clock,
    Users,
    FileCheck,
} from "lucide-react";
import {
    getEmergencyConfig,
    updateEmergencyConfig,
} from "../../services/emergencyAccessService";

const DURATION_OPTIONS = [
    { value: 15, label: "15 Minutes" },
    { value: 30, label: "30 Minutes" },
    { value: 60, label: "1 Hour (60 Minutes)" },
    { value: 120, label: "2 Hours" },
    { value: 240, label: "4 Hours" },
    { value: 360, label: "6 Hours" },
];

export default function EmergencyAccessSettings() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [policy, setPolicy] = useState(null);
    const [metadata, setMetadata] = useState({
        availableCategories: [],
        availableRoles: [],
        availableDurations: [],
        smsConfigured: false,
    });
    const [feedback, setFeedback] = useState({ type: "", message: "" });

    useEffect(() => {
        let active = true;
        getEmergencyConfig()
            .then((res) => {
                if (!active) return;
                if (res.data?.success) {
                    setPolicy(res.data.data.policy);
                    setMetadata(res.data.data.metadata || {});
                }
            })
            .catch((err) => {
                if (!active) return;
                setFeedback({
                    type: "error",
                    message:
                        err.response?.data?.message ||
                        "Failed to load emergency break-glass policy.",
                });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const isEnabled = Boolean(policy?.enabled);

    const toggleMaster = () => {
        setFeedback({ type: "", message: "" });
        setPolicy((prev) => ({
            ...prev,
            enabled: !prev.enabled,
        }));
    };

    const toggleRole = (roleName) => {
        if (!isEnabled) return;
        setPolicy((prev) => {
            const exists = prev.allowedRoles.includes(roleName);
            const next = exists
                ? prev.allowedRoles.filter((r) => r !== roleName)
                : [...prev.allowedRoles, roleName];
            return { ...prev, allowedRoles: next };
        });
    };

    const toggleCategory = (catId) => {
        if (!isEnabled) return;
        setPolicy((prev) => {
            const exists = prev.allowedCategories.includes(catId);
            const next = exists
                ? prev.allowedCategories.filter((c) => c !== catId)
                : [...prev.allowedCategories, catId];
            return { ...prev, allowedCategories: next };
        });
    };

    const handleSave = async () => {
        if (!policy) return;
        setFeedback({ type: "", message: "" });

        if (policy.enabled && policy.allowedRoles.length === 0) {
            setFeedback({
                type: "error",
                message: "Select at least one authorised clinical role while Emergency Access is ON.",
            });
            return;
        }

        if (policy.enabled && policy.allowedCategories.length === 0) {
            setFeedback({
                type: "error",
                message: "Select at least one emergency information category while Emergency Access is ON.",
            });
            return;
        }

        try {
            setSaving(true);
            const res = await updateEmergencyConfig({
                enabled: policy.enabled,
                allowedRoles: policy.allowedRoles,
                durationMinutes: Number(policy.durationMinutes),
                allowedCategories: policy.allowedCategories,
                auditSettings: policy.auditSettings,
                notificationSettings: policy.notificationSettings,
            });
            if (res.data?.success) {
                setPolicy(res.data.data.policy);
                setFeedback({
                    type: "success",
                    message: `Emergency access policy v${res.data.data.policy.policyVersion} saved to backend.`,
                });
            }
        } catch (err) {
            setFeedback({
                type: "error",
                message:
                    err.response?.data?.message ||
                    "Failed to save emergency policy.",
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center gap-3 py-8 text-sm text-slate-600 dark:text-slate-400">
                <RefreshCw size={18} className="animate-spin text-[#2D6A4F] dark:text-emerald-400" />
                <span>Loading Emergency Break-Glass Configuration...</span>
            </div>
        );
    }

    if (!policy) {
        return (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                {feedback.message || "Unable to load emergency configuration."}
            </div>
        );
    }

    const disabledCardClass = !isEnabled
        ? "opacity-55 bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed select-none"
        : "bg-[#FAF7F2]/60 dark:bg-slate-800/50 border-[#E8E0D5] dark:border-slate-700";

    return (
        <div className="space-y-6">
            {/* A. Master Emergency Access Toggle */}
            <div
                className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    isEnabled
                        ? "bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900/70"
                        : "bg-slate-100 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700"
                }`}
            >
                <div className="flex items-start gap-3">
                    <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isEnabled
                                ? "bg-red-600 text-white"
                                : "bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                        }`}
                    >
                        <ShieldAlert size={20} />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                Emergency Access (Break-Glass)
                            </h3>
                            <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wide ${
                                    isEnabled
                                        ? "bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-200"
                                        : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                                }`}
                            >
                                {isEnabled ? "Enabled" : "Disabled"}
                            </span>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                            {isEnabled
                                ? "Authorised clinicians can request limited emergency patient data when a patient cannot grant consent."
                                : "Emergency Break-Glass is OFF globally. Patient-card Emergency buttons and emergency access APIs are blocked."}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    aria-label="Toggle Emergency Access"
                    onClick={toggleMaster}
                    className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full p-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                        isEnabled
                            ? "bg-red-600 hover:bg-red-700"
                            : "bg-slate-400 hover:bg-slate-500 dark:bg-slate-600"
                    }`}
                >
                    <span
                        className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                            isEnabled ? "translate-x-8" : "translate-x-0"
                        }`}
                    />
                </button>
            </div>

            {!isEnabled && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <Lock size={15} className="shrink-0" />
                    <span>
                        All configuration controls below are locked and greyed out while Emergency Access is OFF. Save changes to apply globally.
                    </span>
                </div>
            )}

            {/* B. Authorised Roles & C. Duration */}
            <div className="grid md:grid-cols-2 gap-5">
                <div className={`rounded-2xl border p-5 transition-all ${disabledCardClass}`}>
                    <div className="flex items-center gap-2 mb-3">
                        <Users size={17} className={isEnabled ? "text-[#2D6A4F] dark:text-emerald-400" : "text-slate-400"} />
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            Authorised Clinical Roles
                        </h4>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                        Only checked roles may initiate Break-Glass access. Patient accounts are permanently excluded.
                    </p>
                    <div className="space-y-2">
                        {(metadata.availableRoles || ["Doctor", "Health Worker", "Ambulance Staff", "Hospital Manager"]).map(
                            (rName) => {
                                const checked = policy.allowedRoles.includes(rName);
                                return (
                                    <label
                                        key={rName}
                                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm transition ${
                                            !isEnabled
                                                ? "cursor-not-allowed bg-slate-200/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700 text-slate-500"
                                                : checked
                                                ? "cursor-pointer bg-white dark:bg-slate-900 border-[#2D6A4F] dark:border-emerald-500 text-slate-900 dark:text-slate-100"
                                                : "cursor-pointer bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#2D6A4F]"
                                        }`}
                                    >
                                        <span className="font-medium">{rName}</span>
                                        <input
                                            type="checkbox"
                                            disabled={!isEnabled}
                                            checked={checked}
                                            onChange={() => toggleRole(rName)}
                                            className="h-4 w-4 accent-[#2D6A4F] cursor-pointer disabled:cursor-not-allowed"
                                        />
                                    </label>
                                );
                            }
                        )}
                    </div>
                </div>

                {/* C. Access Duration */}
                <div className={`rounded-2xl border p-5 transition-all flex flex-col justify-between ${disabledCardClass}`}>
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <Clock size={17} className={isEnabled ? "text-[#2D6A4F] dark:text-emerald-400" : "text-slate-400"} />
                            <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                Automatic Expiry Duration
                            </h4>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                            Backend enforces strict expiration after this window; doctors cannot extend expiry.
                        </p>
                        <select
                            disabled={!isEnabled}
                            value={policy.durationMinutes}
                            onChange={(e) =>
                                setPolicy((prev) => ({
                                    ...prev,
                                    durationMinutes: Number(e.target.value),
                                }))
                            }
                            aria-label="Emergency Access Duration"
                            className="w-full px-4 py-3 rounded-xl border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {DURATION_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="mt-4 p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-[#E8E0D5] dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">Policy Snapshot: </span>
                        Version v{policy.policyVersion || 1} • Last updated by {policy.updatedByName || "System Default"}
                        {policy.updatedAt ? ` (${new Date(policy.updatedAt).toLocaleString()})` : ""}
                    </div>
                </div>
            </div>

            {/* D. Emergency Information Categories */}
            <div className={`rounded-2xl border p-5 transition-all ${disabledCardClass}`}>
                <div className="flex items-center gap-2 mb-2">
                    <FileCheck size={17} className={isEnabled ? "text-[#2D6A4F] dark:text-emerald-400" : "text-slate-400"} />
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        Permitted Emergency Information Categories
                    </h4>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    Only selected categories are returned by backend emergency endpoints. Unselected data remains locked across all routes.
                </p>

                <div className="grid sm:grid-cols-2 gap-3">
                    {(metadata.availableCategories || []).map((cat) => {
                        const checked = policy.allowedCategories.includes(cat.id);
                        return (
                            <label
                                key={cat.id}
                                className={`flex items-start gap-3 p-3.5 rounded-xl border transition ${
                                    !isEnabled
                                        ? "cursor-not-allowed bg-slate-200/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700 text-slate-500"
                                        : checked
                                        ? "cursor-pointer bg-white dark:bg-slate-900 border-[#2D6A4F] dark:border-emerald-500"
                                        : "cursor-pointer bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-[#2D6A4F]"
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    disabled={!isEnabled}
                                    checked={checked}
                                    onChange={() => toggleCategory(cat.id)}
                                    className="mt-1 h-4 w-4 accent-[#2D6A4F] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        {cat.label}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        {cat.description}
                                    </p>
                                </div>
                            </label>
                        );
                    })}
                </div>
            </div>

            {/* E. Audit Settings & F. Notification Settings */}
            <div className="grid md:grid-cols-2 gap-5">
                <div className={`rounded-2xl border p-5 transition-all ${disabledCardClass}`}>
                    <div className="flex items-center gap-2 mb-3">
                        <AlertTriangle size={17} className={isEnabled ? "text-[#2D6A4F] dark:text-emerald-400" : "text-slate-400"} />
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            Audit & Accountability Rules
                        </h4>
                    </div>
                    <div className="space-y-2.5 text-xs">
                        <div className="flex items-center justify-between p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                                Security-Critical Audit Logs (Success, Denied, Expired, Config)
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-[#2D6A4F] dark:text-emerald-300 font-bold shrink-0">
                                Mandatory
                            </span>
                        </div>
                        <label
                            className={`flex items-center justify-between p-2.5 rounded-xl border ${
                                !isEnabled
                                    ? "cursor-not-allowed bg-slate-200/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700"
                                    : "cursor-pointer bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                            }`}
                        >
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                                Require detailed emergency justification (&ge; 5 chars)
                            </span>
                            <input
                                type="checkbox"
                                disabled={!isEnabled}
                                checked={policy.auditSettings?.requireDetailedReason ?? true}
                                onChange={(e) =>
                                    setPolicy((prev) => ({
                                        ...prev,
                                        auditSettings: {
                                            ...prev.auditSettings,
                                            requireDetailedReason: e.target.checked,
                                        },
                                    }))
                                }
                                className="h-4 w-4 accent-[#2D6A4F] cursor-pointer disabled:cursor-not-allowed"
                            />
                        </label>
                    </div>
                </div>

                <div className={`rounded-2xl border p-5 transition-all ${disabledCardClass}`}>
                    <div className="flex items-center gap-2 mb-3">
                        <Bell size={17} className={isEnabled ? "text-[#2D6A4F] dark:text-emerald-400" : "text-slate-400"} />
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            Patient & Contact Notifications
                        </h4>
                    </div>
                    <div className="space-y-2.5 text-xs">
                        <label
                            className={`flex items-center justify-between p-2.5 rounded-xl border ${
                                !isEnabled
                                    ? "cursor-not-allowed bg-slate-200/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700"
                                    : "cursor-pointer bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                            }`}
                        >
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                                Patient In-App Emergency Alert Modal + Privacy Center Log
                            </span>
                            <input
                                type="checkbox"
                                disabled={!isEnabled}
                                checked={policy.notificationSettings?.notifyPatientInApp ?? true}
                                onChange={(e) =>
                                    setPolicy((prev) => ({
                                        ...prev,
                                        notificationSettings: {
                                            ...prev.notificationSettings,
                                            notifyPatientInApp: e.target.checked,
                                        },
                                    }))
                                }
                                className="h-4 w-4 accent-[#2D6A4F] cursor-pointer disabled:cursor-not-allowed"
                            />
                        </label>

                        <label
                            className={`flex items-center justify-between p-2.5 rounded-xl border ${
                                !isEnabled
                                    ? "cursor-not-allowed bg-slate-200/70 dark:bg-slate-900/50 border-slate-300 dark:border-slate-700"
                                    : "cursor-pointer bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700"
                            }`}
                        >
                            <div>
                                <p className="font-medium text-slate-700 dark:text-slate-300">
                                    Registered Emergency Contact SMS Flag
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {metadata.smsConfigured
                                        ? "Twilio SMS configured."
                                        : "External SMS gateway not configured; in-app notification fallback stays active."}
                                </p>
                            </div>
                            <input
                                type="checkbox"
                                disabled={!isEnabled}
                                checked={policy.notificationSettings?.notifyEmergencyContact ?? false}
                                onChange={(e) =>
                                    setPolicy((prev) => ({
                                        ...prev,
                                        notificationSettings: {
                                            ...prev.notificationSettings,
                                            notifyEmergencyContact: e.target.checked,
                                        },
                                    }))
                                }
                                className="h-4 w-4 accent-[#2D6A4F] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            />
                        </label>
                    </div>
                </div>
            </div>

            {feedback.message && (
                <div
                    className={`flex items-center gap-2 p-3.5 rounded-xl border text-sm font-medium ${
                        feedback.type === "success"
                            ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                            : "bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
                    }`}
                >
                    {feedback.type === "success" ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
                    <span>{feedback.message}</span>
                </div>
            )}

            <div className="flex justify-end">
                <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                    {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
                    <span>Save Emergency Policy</span>
                </button>
            </div>
        </div>
    );
}
