import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import {
    Shield,
    ShieldCheck,
    ShieldX,
    ShieldAlert,
    Eye,
    EyeOff,
    Key,
    RefreshCw,
    CheckCircle,
    XCircle,
    AlertTriangle,
    User,
    ChevronDown,
    ChevronUp,
    Clipboard,
    Unlock,
} from "lucide-react";
import {
    getPendingRequests,
    getMyGrants,
    getAccessLedger,
    approveGrant,
    denyGrant,
    revokeGrant,
    setupConsentPin,
} from "../services/accessGrantService";
import {
    getPatientEmergencyNotifications,
    acknowledgePatientEmergencyNotification,
} from "../services/emergencyAccessService";
import ScanProviderQrModal from "../components/qr/ScanProviderQrModal";
import SelectExternalDocsModal from "../components/externalRecords/SelectExternalDocsModal";
import ApproveGrantModal from "../components/privacy/ApproveGrantModal";
import { SCOPE_LABELS } from "../constants/accessScopes";
import { Camera } from "lucide-react";

// ── helpers ────────────────────────────────────────────────────

const STATUS_CONFIG = {
    ACTIVE: {
        label: "Active",
        color: "bg-emerald-100 text-emerald-700 border border-emerald-200",
        icon: ShieldCheck,
    },
    PENDING: {
        label: "Pending Approval",
        color: "bg-amber-100 text-amber-700 border border-amber-200",
        icon: ShieldAlert,
    },
    EMERGENCY: {
        label: "Emergency",
        color: "bg-red-100 text-red-700 border border-red-200",
        icon: ShieldAlert,
    },
    REVOKED: {
        label: "Revoked",
        color: "bg-slate-100 text-slate-600 border border-slate-200",
        icon: ShieldX,
    },
    DENIED: {
        label: "Denied",
        color: "bg-slate-100 text-slate-600 border border-slate-200",
        icon: ShieldX,
    },
};

function timeAgo(dateStr) {
    if (!dateStr) return "—";
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
}

function formatDate(dateStr) {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

const EMERGENCY_CATEGORY_LABELS = {
    PATIENT_IDENTITY: "Patient Identity & Basic Details",
    BLOOD_GROUP: "Blood Group",
    ALLERGIES: "Allergies",
    CURRENT_MEDICATIONS: "Current Medications",
    MEDICAL_CONDITIONS: "Existing Medical Conditions",
    RECENT_VITALS: "Recent Vital Signs",
    EMERGENCY_CONTACTS: "Emergency Contacts",
    RECENT_HISTORY: "Recent Medical History",
};

// ── ScopeTag ───────────────────────────────────────────────────
function ScopeTag({ scope, label, isEmergency = false }) {
    return (
        <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${
                isEmergency
                    ? "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800"
                    : "bg-indigo-50 text-indigo-700 border-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
            }`}
        >
            {label || SCOPE_LABELS[scope] || scope}
        </span>
    );
}

// ── GrantCard ──────────────────────────────────────────────────
function GrantCard({ grant, onApprove, onDeny, onRevoke, loading }) {
    const [expanded, setExpanded] = useState(false);
    const cfg = STATUS_CONFIG[grant.status] || STATUS_CONFIG.PENDING;
    const Icon = cfg.icon;
    const providerName = grant.provider?.displayName || "Unknown Provider";
    const providerRole = grant.provider?.role || "";
    const providerHospital = grant.provider?.hospital || "";
    const isEmergencyGrant =
        grant.status === "EMERGENCY" ||
        (grant.isEmergency &&
            grant.status !== "REVOKED" &&
            grant.status !== "EXPIRED");
    const canRevoke =
        grant.status === "ACTIVE" || grant.status === "EMERGENCY";
    const emergencyCategories = Array.isArray(grant.emergencyCategories)
        ? grant.emergencyCategories
        : [];

    return (
        <div
            className={`bg-white dark:bg-slate-800 border rounded-2xl overflow-hidden shadow-sm ${
                isEmergencyGrant
                    ? "border-red-200 dark:border-red-800/80"
                    : "border-slate-200 dark:border-slate-700"
            }`}
        >
            {/* Header */}
            <div className="flex items-center gap-3 p-4">
                <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center flex-shrink-0">
                    <User size={18} className="text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {providerName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {providerRole}{providerHospital ? ` · ${providerHospital}` : ""}
                    </p>
                </div>
                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${cfg.color}`}>
                    <Icon size={12} />
                    {cfg.label}
                </span>
                <button
                    onClick={() => setExpanded((x) => !x)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors ml-1"
                >
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
            </div>

            {/* Scopes */}
            <div className="px-4 pb-3 flex flex-wrap gap-1.5">
                {isEmergencyGrant && emergencyCategories.length > 0
                    ? emergencyCategories.map((cat) => (
                          <ScopeTag
                              key={cat}
                              scope={cat}
                              label={EMERGENCY_CATEGORY_LABELS[cat] || cat}
                              isEmergency
                          />
                      ))
                    : grant.scopes?.map((s) => (
                          <ScopeTag
                              key={s}
                              scope={s}
                              isEmergency={isEmergencyGrant}
                          />
                      ))}
            </div>

            {grant.status === "EMERGENCY" && (
                <div className="mx-4 mb-3 px-3 py-2 rounded-xl bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 space-y-0.5">
                    <p className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle size={13} className="shrink-0" />
                        Emergency Break-Glass Override
                        {grant.expiresAt ? ` · Expires ${formatDate(grant.expiresAt)}` : ""}
                    </p>
                    {grant.emergencyReason && (
                        <p className="text-red-700/90 dark:text-red-200/90">
                            Reason: {grant.emergencyReason}
                        </p>
                    )}
                </div>
            )}

            {/* Expanded details */}
            {expanded && (
                <div className="px-4 pb-4 border-t border-slate-100 dark:border-slate-700 pt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    {grant.purpose && (
                        <p><span className="font-medium text-slate-700 dark:text-slate-300">Purpose:</span> {grant.purpose}</p>
                    )}
                    {grant.requestMessage && (
                        <p><span className="font-medium text-slate-700 dark:text-slate-300">Message:</span> {grant.requestMessage}</p>
                    )}
                    {grant.requestedScopes?.length > 0 && grant.status === "ACTIVE" && (
                        <p>
                            <span className="font-medium text-slate-700 dark:text-slate-300">Originally requested:</span>{" "}
                            {grant.requestedScopes.map((s) => SCOPE_LABELS[s] || s).join(", ")}
                        </p>
                    )}
                    <p><span className="font-medium text-slate-700 dark:text-slate-300">Requested:</span> {formatDate(grant.requestedAt)}</p>
                    {grant.grantedAt && (
                        <p><span className="font-medium text-slate-700 dark:text-slate-300">Granted:</span> {formatDate(grant.grantedAt)}</p>
                    )}
                    {grant.expiresAt && (
                        <p><span className="font-medium text-slate-700 dark:text-slate-300">Expires:</span> {formatDate(grant.expiresAt)}</p>
                    )}
                    <p><span className="font-medium text-slate-700 dark:text-slate-300">Consent method:</span> {grant.consentMethod || "—"}</p>
                    {grant.isEmergency && (
                        <p className="text-red-600 font-medium">⚠ Emergency break-glass access. Reason: {grant.emergencyReason}</p>
                    )}
                </div>
            )}

            {/* Actions */}
            {grant.status === "PENDING" && (
                <div className="flex gap-2 px-4 pb-4">
                    <button
                        onClick={() => onApprove(grant)}
                        disabled={loading}
                        className="flex-1 flex items-center justify-center gap-2 py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium transition-all disabled:opacity-60"
                    >
                        <CheckCircle size={15} />
                        Approve
                    </button>
                    <button
                        onClick={() => onDeny(grant._id)}
                        disabled={loading}
                        className="flex-1 flex items-center justify-center gap-2 py-2 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-medium transition-all disabled:opacity-60"
                    >
                        <XCircle size={15} />
                        Deny
                    </button>
                </div>
            )}

            {canRevoke && (
                <div className="px-4 pb-4">
                    <button
                        type="button"
                        onClick={() => onRevoke(grant._id, isEmergencyGrant)}
                        disabled={loading}
                        className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-100 dark:border-red-800 transition-all cursor-pointer disabled:opacity-60"
                    >
                        <Unlock size={15} />
                        {isEmergencyGrant ? "Revoke Emergency Access" : "Revoke Access"}
                    </button>
                </div>
            )}
        </div>
    );
}

// ── LedgerRow ──────────────────────────────────────────────────
function LedgerRow({ log }) {
    const isEmergency = log.isEmergency;
    const isDenied = log.result === "DENIED";

    return (
        <div className={`flex items-start gap-3 py-3 border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${isEmergency ? "bg-red-50/40 dark:bg-red-900/10 rounded-lg px-2" : ""}`}>
            <div className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isEmergency ? "bg-red-100 dark:bg-red-900/30" : isDenied ? "bg-slate-100 dark:bg-slate-700" : "bg-indigo-50 dark:bg-indigo-900/20"}`}>
                {isEmergency ? (
                    <AlertTriangle size={14} className="text-red-600 dark:text-red-400" />
                ) : isDenied ? (
                    <EyeOff size={14} className="text-slate-500" />
                ) : (
                    <Eye size={14} className="text-indigo-600 dark:text-indigo-400" />
                )}
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-tight">
                    {log.profile?.displayName || "System"} <span className="font-normal text-slate-500 dark:text-slate-400">({log.profile?.role || log.role || "—"})</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{log.action}</p>
                {log.facility && (
                    <p className="text-xs text-slate-400 dark:text-slate-500">{log.facility}</p>
                )}
            </div>
            <div className="text-right flex-shrink-0">
                <p className={`text-xs font-semibold ${isDenied ? "text-red-500" : "text-slate-500 dark:text-slate-400"}`}>
                    {log.result || "—"}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{timeAgo(log.createdAt)}</p>
            </div>
        </div>
    );
}

// ── Main Page ──────────────────────────────────────────────────
export default function PrivacyCenterPage() {
    const [searchParams] = useSearchParams();
    const initialTab = searchParams.get("tab") || "active";
    const [tab, setTab] = useState(initialTab); // active | pending | ledger | alerts | pin
    const [grants, setGrants] = useState([]);
    const [pending, setPending] = useState([]);
    const [ledger, setLedger] = useState([]);
    const [emergencyAlerts, setEmergencyAlerts] = useState([]);
    const [ledgerPage, setLedgerPage] = useState(1);
    const [ledgerTotal, setLedgerTotal] = useState(0);
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);
    const [pinResult, setPinResult] = useState(null);
    const [pinLoading, setPinLoading] = useState(false);
    const [copied, setCopied] = useState(false);
    const [toast, setToast] = useState(null);
    const [scanQrOpen, setScanQrOpen] = useState(false);
    const [approvingGrant, setApprovingGrant] = useState(null);
    const [pendingDocGrant, setPendingDocGrant] = useState(null);

    const showToast = (msg, type = "success") => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3500);
    };

    const loadGrants = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent) setLoading(true);
            const res = await getMyGrants();
            setGrants(res.data.data || []);
        } catch {
            if (!silent) showToast("Failed to load active grants.", "error");
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    const loadPending = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent) setLoading(true);
            const res = await getPendingRequests();
            setPending(res.data.data || []);
        } catch {
            if (!silent) showToast("Failed to load pending requests.", "error");
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    const loadLedger = useCallback(async (page = 1) => {
        try {
            setLoading(true);
            const res = await getAccessLedger(page, 20);
            setLedger(res.data.data || []);
            setLedgerTotal(res.data.pagination?.total || 0);
            setLedgerPage(page);
        } catch {
            showToast("Failed to load access ledger.", "error");
        } finally {
            setLoading(false);
        }
    }, []);

    const loadEmergencyAlerts = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent) setLoading(true);
            const res = await getPatientEmergencyNotifications();
            setEmergencyAlerts(res.data?.data?.notifications || []);
        } catch {
            if (!silent) showToast("Failed to load emergency alerts.", "error");
        } finally {
            if (!silent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (cancelled) return;
            if (tab === "active") loadGrants();
            else if (tab === "pending") loadPending();
            else if (tab === "ledger") loadLedger(1);
            else if (tab === "alerts") loadEmergencyAlerts();
        });
        return () => {
            cancelled = true;
        };
    }, [tab, loadGrants, loadPending, loadLedger, loadEmergencyAlerts]);

    useEffect(() => {
        if (initialTab !== "active") {
            getMyGrants()
                .then((r) => setGrants(r.data.data || []))
                .catch(() => {});
        }
        if (initialTab !== "pending") {
            getPendingRequests()
                .then((r) => setPending(r.data.data || []))
                .catch(() => {});
        }
        if (initialTab !== "alerts") {
            getPatientEmergencyNotifications()
                .then((r) => setEmergencyAlerts(r.data?.data?.notifications || []))
                .catch(() => {});
        }
    }, [initialTab]);

    const handleAcknowledgeAlert = async (alertId) => {
        try {
            setActionLoading(true);
            await acknowledgePatientEmergencyNotification(alertId);
            setEmergencyAlerts((prev) =>
                prev.map((a) =>
                    a._id === alertId
                        ? { ...a, isRead: true, acknowledgedAt: new Date().toISOString() }
                        : a
                )
            );
            showToast("Emergency alert acknowledged.");
        } catch {
            showToast("Failed to acknowledge alert.", "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleApprove = (grant) => {
        const g = typeof grant === "object" ? grant : pending.find((p) => p._id === grant);
        if (!g) return;
        setApprovingGrant(g);
    };

    const handleConfirmApproveScopes = async (grant, selectedScopes) => {
        if (!selectedScopes?.length) {
            showToast("Select at least one permission to grant access.", "error");
            return;
        }

        if (selectedScopes.includes("EXTERNAL_RECORDS")) {
            setApprovingGrant(null);
            setPendingDocGrant({
                ...grant,
                scopes: selectedScopes,
            });
            return;
        }

        try {
            setActionLoading(true);
            await approveGrant(grant._id, { scopes: selectedScopes });
            showToast("Access granted with your selected permissions.");
            setApprovingGrant(null);
            loadPending();
            loadGrants();
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to approve.", "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleConfirmApproveWithDocs = async (grantId, payload) => {
        try {
            setActionLoading(true);
            await approveGrant(grantId, payload);
            showToast("Access granted successfully.");
            setPendingDocGrant(null);
            loadPending();
            loadGrants();
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to approve.", "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleDeny = async (grantId) => {
        try {
            setActionLoading(true);
            await denyGrant(grantId);
            showToast("Request denied.");
            setApprovingGrant(null);
            loadPending();
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to deny.", "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleRevoke = async (grantId, isEmergency = false) => {
        const confirmMsg = isEmergency
            ? "Revoke this emergency break-glass access immediately? The provider will lose access to your health data."
            : "Revoke this provider's access to your health data?";
        if (!window.confirm(confirmMsg)) return;
        try {
            setActionLoading(true);
            await revokeGrant(grantId);
            const revokedIso = new Date().toISOString();
            setGrants((prev) => prev.filter((g) => g._id !== grantId));
            setEmergencyAlerts((prev) =>
                prev.map((a) =>
                    String(a.accessGrantId) === String(grantId)
                        ? {
                              ...a,
                              grantStatus: "REVOKED",
                              grantRevokedAt: revokedIso,
                              isGrantActive: false,
                          }
                        : a
                )
            );
            showToast(
                isEmergency
                    ? "Emergency break-glass access revoked."
                    : "Access revoked."
            );
            loadGrants({ silent: true });
            loadEmergencyAlerts({ silent: true });
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to revoke.", "error");
        } finally {
            setActionLoading(false);
        }
    };

    const handleSetupPin = async () => {
        if (!window.confirm("Generate a new Consent PIN? Your old PIN (if any) will be replaced.")) return;
        try {
            setPinLoading(true);
            const res = await setupConsentPin();
            setPinResult(res.data.pin);
        } catch (err) {
            showToast(err.response?.data?.message || "Failed to generate PIN.", "error");
        } finally {
            setPinLoading(false);
        }
    };

    const handleCopyPin = () => {
        if (pinResult) {
            navigator.clipboard.writeText(pinResult);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const pendingCount = pending.length;
    const emergencyActiveCount = grants.filter((g) => g.status === "EMERGENCY").length;
    const activeCount = grants.filter(
        (g) => g.status === "ACTIVE" || g.status === "EMERGENCY"
    ).length;
    const unreadEmergencyCount = emergencyAlerts.filter((a) => !a.isRead).length;

    const TABS = [
        { key: "active", label: "Active Access", icon: ShieldCheck, badge: activeCount },
        { key: "pending", label: "Requests", icon: ShieldAlert, badge: pendingCount },
        { key: "alerts", label: "Emergency Alerts", icon: AlertTriangle, badge: unreadEmergencyCount },
        { key: "ledger", label: "Access Ledger", icon: Eye, badge: null },
        { key: "pin", label: "Consent PIN", icon: Key, badge: null },
    ];

    return (
        <div className="max-w-2xl mx-auto space-y-5 pb-10">

            {/* Toast */}
            {toast && (
                <div className={`fixed top-4 right-4 z-50 px-5 py-3 rounded-2xl shadow-2xl text-sm font-medium flex items-center gap-2 transition-all ${toast.type === "error" ? "bg-red-600 text-white" : "bg-emerald-600 text-white"}`}>
                    {toast.type === "error" ? <AlertTriangle size={15} /> : <CheckCircle size={15} />}
                    {toast.msg}
                </div>
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg">
                        <Shield size={22} className="text-white" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Privacy Center</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400">Control who can access your health records</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setScanQrOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl text-xs font-semibold shadow-md transition-all"
                    >
                        <Camera size={15} />
                        Scan Doctor / Hospital QR
                    </button>
                    <button
                        onClick={() => {
                            if (tab === "active") loadGrants();
                            else if (tab === "pending") loadPending();
                            else if (tab === "ledger") loadLedger(1);
                            else if (tab === "alerts") loadEmergencyAlerts();
                        }}
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
                    >
                        <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
                    </button>
                </div>
            </div>

            {/* Stat pills */}
            <div className="flex gap-3 flex-wrap">
                <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl border border-emerald-100 dark:border-emerald-800">
                    <ShieldCheck size={16} className="text-emerald-600" />
                    <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{activeCount} Active</span>
                </div>
                {emergencyActiveCount > 0 && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
                        <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
                        <span className="text-sm font-semibold text-red-700 dark:text-red-300">{emergencyActiveCount} Emergency Override</span>
                    </div>
                )}
                {pendingCount > 0 && (
                    <div className="flex items-center gap-2 px-4 py-2 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-100 dark:border-amber-800">
                        <ShieldAlert size={16} className="text-amber-600" />
                        <span className="text-sm font-semibold text-amber-700 dark:text-amber-300">{pendingCount} Pending</span>
                    </div>
                )}
            </div>

            {/* Tabs */}
            <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                {TABS.map(({ key, label, icon: Icon, badge }) => (
                    <button
                        key={key}
                        onClick={() => setTab(key)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-semibold transition-all ${tab === key ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm" : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"}`}
                    >
                        <Icon size={13} />
                        {label}
                        {badge > 0 && (
                            <span className="ml-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold">
                                {badge}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            {/* ── ACTIVE GRANTS ── */}
            {tab === "active" && (
                <div className="space-y-3">
                    {loading && (
                        <div className="flex justify-center py-8">
                            <RefreshCw size={22} className="animate-spin text-indigo-500" />
                        </div>
                    )}
                    {!loading && grants.length === 0 && (
                        <div className="text-center py-12">
                            <ShieldCheck size={44} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                            <p className="text-slate-500 dark:text-slate-400 font-medium">No providers currently have access.</p>
                            <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Your data is private.</p>
                        </div>
                    )}
                    {grants.map((g) => (
                        <GrantCard
                            key={g._id}
                            grant={g}
                            onApprove={handleApprove}
                            onDeny={handleDeny}
                            onRevoke={handleRevoke}
                            loading={actionLoading}
                        />
                    ))}
                </div>
            )}

            {/* ── PENDING REQUESTS ── */}
            {tab === "pending" && (
                <div className="space-y-3">
                    {loading && (
                        <div className="flex justify-center py-8">
                            <RefreshCw size={22} className="animate-spin text-indigo-500" />
                        </div>
                    )}
                    {!loading && pending.length === 0 && (
                        <div className="text-center py-12">
                            <ShieldAlert size={44} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                            <p className="text-slate-500 dark:text-slate-400 font-medium">No pending access requests.</p>
                        </div>
                    )}
                    {pending.map((g) => (
                        <GrantCard
                            key={g._id}
                            grant={g}
                            onApprove={handleApprove}
                            onDeny={handleDeny}
                            onRevoke={handleRevoke}
                            loading={actionLoading}
                        />
                    ))}
                </div>
            )}

            {/* ── ACCESS LEDGER ── */}
            {tab === "ledger" && (
                <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700">
                        <h3 className="font-semibold text-slate-800 dark:text-slate-100">Who accessed your data</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Full chronological access log · {ledgerTotal} total entries</p>
                    </div>
                    {loading ? (
                        <div className="flex justify-center py-8">
                            <RefreshCw size={22} className="animate-spin text-indigo-500" />
                        </div>
                    ) : ledger.length === 0 ? (
                        <div className="text-center py-10 text-slate-400 dark:text-slate-500">
                            <Eye size={36} className="mx-auto mb-3 opacity-30" />
                            <p className="text-sm">No access records yet.</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-700/50 px-4">
                            {ledger.map((log) => (
                                <LedgerRow key={log._id} log={log} />
                            ))}
                        </div>
                    )}
                    {ledgerTotal > 20 && (
                        <div className="px-4 py-3 flex justify-between items-center border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50">
                            <button
                                disabled={ledgerPage <= 1}
                                onClick={() => loadLedger(ledgerPage - 1)}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                            >
                                Previous
                            </button>
                            <span className="text-xs text-slate-400 dark:text-slate-500">Page {ledgerPage}</span>
                            <button
                                disabled={ledgerPage * 20 >= ledgerTotal}
                                onClick={() => loadLedger(ledgerPage + 1)}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                            >
                                Next
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* ── CONSENT PIN ── */}
            {tab === "alerts" && (
                <div className="space-y-3">
                    {loading && (
                        <div className="flex justify-center py-8">
                            <RefreshCw size={22} className="animate-spin text-indigo-500" />
                        </div>
                    )}
                    {!loading && emergencyAlerts.length === 0 && (
                        <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
                            <ShieldCheck size={40} className="mx-auto text-emerald-500 mb-3 opacity-80" />
                            <p className="text-slate-600 dark:text-slate-300 font-medium">
                                No emergency break-glass access events recorded.
                            </p>
                        </div>
                    )}
                    {emergencyAlerts.map((alert) => {
                        const grantStatus =
                            alert.grantStatus ||
                            (alert.accessGrantId ? "EMERGENCY" : null);
                        const canRevokeAlertGrant =
                            Boolean(alert.accessGrantId) &&
                            grantStatus === "EMERGENCY";

                        return (
                            <div
                                key={alert._id}
                                className={`rounded-2xl border p-4 space-y-2.5 ${
                                    !alert.isRead || canRevokeAlertGrant
                                        ? "bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800"
                                        : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                            <AlertTriangle size={15} className="text-red-600 dark:text-red-400" />
                                            {alert.accessedByName} ({alert.accessedByRole})
                                        </p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                            {new Date(alert.createdAt).toLocaleString("en-IN")} · Duration: {alert.durationMinutes || 60} mins
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                        {grantStatus === "EMERGENCY" && (
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border border-amber-200 dark:border-amber-700">
                                                Access Active
                                            </span>
                                        )}
                                        {grantStatus === "REVOKED" && (
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-600">
                                                Revoked
                                            </span>
                                        )}
                                        {grantStatus === "EXPIRED" && (
                                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                                                Expired
                                            </span>
                                        )}
                                        <span
                                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                                !alert.isRead
                                                    ? "bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-200"
                                                    : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                            }`}
                                        >
                                            {!alert.isRead ? "Unread" : "Acknowledged"}
                                        </span>
                                    </div>
                                </div>
                                <p className="text-xs text-slate-700 dark:text-slate-300">
                                    <strong>Reason:</strong> {alert.emergencyReason}
                                </p>
                                {alert.grantRevokedAt && grantStatus === "REVOKED" && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Access revoked on {formatDate(alert.grantRevokedAt)}
                                    </p>
                                )}
                                {Array.isArray(alert.categoriesShared) && alert.categoriesShared.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {alert.categoriesShared.map((c) => (
                                            <span
                                                key={c}
                                                className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                                            >
                                                {c}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {(!alert.isRead || canRevokeAlertGrant) && (
                                    <div className="pt-1 flex items-center justify-end gap-2 flex-wrap">
                                        {canRevokeAlertGrant && (
                                            <button
                                                type="button"
                                                disabled={actionLoading}
                                                onClick={() => handleRevoke(alert.accessGrantId, true)}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                                            >
                                                <Unlock size={13} />
                                                Revoke Access
                                            </button>
                                        )}
                                        {!alert.isRead && (
                                            <button
                                                type="button"
                                                disabled={actionLoading}
                                                onClick={() => handleAcknowledgeAlert(alert._id)}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] text-white text-xs font-bold transition cursor-pointer disabled:opacity-60"
                                            >
                                                <CheckCircle size={13} />
                                                Acknowledge
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ── CONSENT PIN ── */}
            {tab === "pin" && (
                <div className="space-y-4">
                    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                                <Key size={18} className="text-amber-600 dark:text-amber-400" />
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-800 dark:text-slate-100">Physical Consent PIN</h3>
                                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                                    For use when you cannot approve access on your phone. Share this PIN with a health worker to grant temporary access.
                                </p>
                            </div>
                        </div>

                        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-100 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-300 flex items-start gap-2">
                            <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" />
                            <p>Only share this PIN with a verified health worker in-person. Anyone with this PIN can access your basic health records.</p>
                        </div>

                        {pinResult ? (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between bg-slate-900 dark:bg-slate-950 rounded-xl px-5 py-4">
                                    <span className="text-3xl font-mono font-bold text-white tracking-widest">
                                        {pinResult}
                                    </span>
                                    <button
                                        onClick={handleCopyPin}
                                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors"
                                    >
                                        {copied ? <CheckCircle size={13} /> : <Clipboard size={13} />}
                                        {copied ? "Copied!" : "Copy"}
                                    </button>
                                </div>
                                <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                                    This PIN will not be shown again. Save it securely.
                                </p>
                                <button
                                    onClick={() => setPinResult(null)}
                                    className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-600 text-slate-500 dark:text-slate-400 text-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                                >
                                    Clear
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={handleSetupPin}
                                disabled={pinLoading}
                                className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl font-semibold text-sm shadow-md hover:shadow-lg transition-all disabled:opacity-60"
                            >
                                {pinLoading ? <RefreshCw size={16} className="animate-spin" /> : <Key size={16} />}
                                Generate New Consent PIN
                            </button>
                        )}
                    </div>

                    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
                        <h4 className="font-semibold text-slate-700 dark:text-slate-200 mb-3">How the PIN works</h4>
                        <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-400 list-decimal list-inside">
                            <li>You generate a 6-digit PIN on this page.</li>
                            <li>Give the PIN to a health worker in person.</li>
                            <li>They enter the PIN + their staff ID to gain temporary access.</li>
                            <li>Access is limited to basic health info and lasts up to 4 hours.</li>
                            <li>You can generate a new PIN any time to invalidate the old one.</li>
                        </ol>
                    </div>
                </div>
            )}

            <ScanProviderQrModal
                open={scanQrOpen}
                onClose={() => setScanQrOpen(false)}
                onSuccess={(msg) => {
                    showToast(msg);
                    loadGrants();
                }}
            />

            {approvingGrant && (
                <ApproveGrantModal
                    key={approvingGrant._id}
                    grant={approvingGrant}
                    onClose={() => setApprovingGrant(null)}
                    onConfirm={handleConfirmApproveScopes}
                    onDeny={handleDeny}
                    loading={actionLoading}
                />
            )}

            {pendingDocGrant && (
                <SelectExternalDocsModal
                    grant={pendingDocGrant}
                    onClose={() => setPendingDocGrant(null)}
                    onConfirm={handleConfirmApproveWithDocs}
                    loading={actionLoading}
                />
            )}
        </div>
    );
}
