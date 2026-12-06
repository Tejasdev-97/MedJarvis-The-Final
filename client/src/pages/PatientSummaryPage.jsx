import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
    Brain,
    Activity,
    HeartPulse,
    Thermometer,
    Wind,
    ShieldAlert,
    ShieldCheck,
    UserPlus,
    FileText,
    Lock,
    RefreshCw,
    Stethoscope,
    AlertTriangle,
    ClipboardList,
} from "lucide-react";
import PatientTimeline from "../components/patients/PatientTimeline";
import PrescriptionHistory from "../components/patients/PrescriptionHistory";

import api from "../services/api";
import {
    requestAccess,
    getPatientAccessStatus,
} from "../services/accessGrantService";
import {
    getEmergencyConfig,
    getEmergencyPatientPacket,
} from "../services/emergencyAccessService";
import EmergencyBreakGlassModal from "../components/emergency/EmergencyBreakGlassModal";
import {
    ALL_SCOPES,
    SCOPE_LABELS,
    DEFAULT_DOCTOR_REQUEST_SCOPES,
} from "../constants/accessScopes";
import { calculateAge, formatDOB } from "../utils/dateUtils";

export default function PatientSummaryPage() {
    const { patientId } = useParams();
    const navigate = useNavigate();

    const profile = JSON.parse(
        localStorage.getItem("profile") || "{}"
    );

    const role = profile.role || "Patient";

    const canAddPrescription = role === "Doctor";
    const canManageVisits = [
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin",
    ].includes(role);

    const [patient, setPatient] = useState(null);
    const [latestPrescription, setLatestPrescription] = useState(null);
    const [latestVital, setLatestVital] = useState(null);
    const [visits, setVisits] = useState([]);
    const [vitalsLoading, setVitalsLoading] = useState(true);
    const [pageLoading, setPageLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [grantedScopes, setGrantedScopes] = useState([]);
    const [grantStatus, setGrantStatus] = useState(null);
    const [accessDenied, setAccessDenied] = useState(false);
    const [accessDeniedCode, setAccessDeniedCode] = useState("");
    const [requestSent, setRequestSent] = useState(false);
    const [requestLoading, setRequestLoading] = useState(false);
    const [requestError, setRequestError] = useState("");
    const [requestForm, setRequestForm] = useState({
        purpose: "Patient consultation",
        requestMessage: "",
        scopes: DEFAULT_DOCTOR_REQUEST_SCOPES,
        durationHours: 72,
    });
    const [emergencyConfig, setEmergencyConfig] = useState(null);
    const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
    const [emergencyPacket, setEmergencyPacket] = useState(null);

    const [aiSummary, setAiSummary] = useState("");
    const [loadingAI, setLoadingAI] = useState(false);
    const [generatedAt, setGeneratedAt] = useState("");

    const hasScope = (scope) =>
        grantedScopes.includes("ALL") || grantedScopes.includes(scope);

    useEffect(() => {
        loadAuthorizedPatientData();
    }, [patientId]);

    async function loadLatestVital() {
        try {
            setVitalsLoading(true);

            const res = await api.get(
                `/vitals/latest/${patientId}`
            );

            setLatestVital(res.data.data);
        } catch {
            setLatestVital(null);
        } finally {
            setVitalsLoading(false);
        }
    }

    async function loadAuthorizedPatientData(isRefresh = false) {
        try {
            if (isRefresh) setRefreshing(true);
            else setPageLoading(true);

            let activeScopes = ["ALL"];
            let statusMeta = null;

            if (role !== "Patient" && role !== "Super Admin") {
                const [statusRes, configRes] = await Promise.all([
                    getPatientAccessStatus(patientId),
                    getEmergencyConfig().catch(() => ({ data: { data: { enabled: false, isCurrentRoleAuthorized: false } } })),
                ]);
                if (configRes?.data?.data) {
                    setEmergencyConfig(configRes.data.data);
                }
                statusMeta = statusRes.data?.data || {};
                setGrantStatus(statusMeta);

                if (!statusMeta.hasActiveAccess) {
                    setGrantedScopes([]);
                    setEmergencyPacket(null);
                    setAccessDenied(true);
                    setAccessDeniedCode("NO_ACTIVE_GRANT");
                    setRequestSent(Boolean(statusMeta.hasPendingRequest));
                    setPatient(null);
                    setVitalsLoading(false);
                    return;
                }

                activeScopes = statusMeta.scopes || [];
            } else {
                setGrantStatus({
                    hasActiveAccess: true,
                    status: "ACTIVE",
                    scopes: ["ALL"],
                });
            }

            setGrantedScopes(activeScopes);
            setAccessDenied(false);

            const can = (s) =>
                activeScopes.includes("ALL") || activeScopes.includes(s);
            const isEmergency = statusMeta?.status === "EMERGENCY";
            const emergencyCats = Array.isArray(statusMeta?.emergencyCategories)
                ? statusMeta.emergencyCategories
                : [];

            // Emergency Break-Glass path: fetch strictly policy-filtered packet
            if (isEmergency && emergencyCats.length > 0) {
                const packetRes = await getEmergencyPatientPacket(patientId);
                const packet = packetRes.data?.data || null;
                setEmergencyPacket(packet);
                setPatient(packet?.patient || null);
                setLatestVital(packet?.recentVitals?.[0] || null);
                setVitalsLoading(false);
                setLatestPrescription(packet?.recentPrescriptions?.[0] || null);
                setVisits(packet?.recentHistory?.visits || []);
                setAiSummary("");
                setGeneratedAt("");
                return;
            }
            setEmergencyPacket(null);

            // Fetch only permitted endpoints in parallel
            const tasks = [];

            if (can("PROFILE") || isEmergency) {
                tasks.push(
                    api
                        .get(`/patients/${patientId}`)
                        .then((r) => {
                            const p = r.data?.data || null;
                            setPatient(p);
                            if (p?.aiSummary) {
                                setAiSummary(p.aiSummary);
                                if (p.aiSummaryGeneratedAt) {
                                    setGeneratedAt(
                                        new Date(p.aiSummaryGeneratedAt).toLocaleString()
                                    );
                                }
                            } else {
                                setAiSummary("");
                                setGeneratedAt("");
                            }
                        })
                        .catch(() => setPatient(null))
                );
            } else {
                setPatient(null);
                setAiSummary("");
                setGeneratedAt("");
            }

            if (can("VITALS") || isEmergency) {
                tasks.push(loadLatestVital());
            } else {
                setLatestVital(null);
                setVitalsLoading(false);
            }

            if (can("PRESCRIPTIONS") || isEmergency) {
                tasks.push(
                    api
                        .get(`/prescriptions/latest/${patientId}`)
                        .then((r) => setLatestPrescription(r.data?.data || null))
                        .catch(() => setLatestPrescription(null))
                );
            } else {
                setLatestPrescription(null);
            }

            if (can("VISIT_NOTES")) {
                tasks.push(
                    api
                        .get(`/visits/${patientId}`)
                        .then((r) => setVisits(r.data?.data || []))
                        .catch(() => setVisits([]))
                );
            } else {
                setVisits([]);
            }

            await Promise.all(tasks);
        } catch (err) {
            const code = err.response?.data?.code;
            if (err.response?.status === 403) {
                setAccessDenied(true);
                setAccessDeniedCode(code || "ACCESS_DENIED");
            } else {
                setRequestError(
                    err.response?.data?.message || "Unable to load patient."
                );
            }
        } finally {
            setPageLoading(false);
            setRefreshing(false);
        }
    }

    function toggleRequestScope(scopeValue) {
        setRequestError("");
        setRequestForm((prev) => ({
            ...prev,
            scopes: prev.scopes.includes(scopeValue)
                ? prev.scopes.filter((s) => s !== scopeValue)
                : [...prev.scopes, scopeValue],
        }));
    }

    async function handleRequestAccess(e) {
        if (e?.preventDefault) e.preventDefault();
        setRequestError("");

        if (!requestForm.purpose.trim()) {
            setRequestError("Please state the purpose of access.");
            return;
        }

        if (!requestForm.scopes.length) {
            setRequestError("Select at least one permission category to request.");
            return;
        }

        try {
            setRequestLoading(true);
            await requestAccess({
                patientId,
                purpose: requestForm.purpose.trim(),
                requestMessage: requestForm.requestMessage.trim(),
                scopes: requestForm.scopes,
                durationHours: requestForm.durationHours || null,
            });
            setRequestSent(true);
        } catch (err) {
            setRequestError(
                err.response?.data?.message || "Failed to send access request."
            );
        } finally {
            setRequestLoading(false);
        }
    }

    async function generateAI(regenerate = false) {

        try {

            setLoadingAI(true);

            const apiKey =
                localStorage.getItem("geminiKey");

            const res = await api.post(
                "/ai/patient-summary",
                {
                    patientId,
                    apiKey,
                    regenerate,
                }
            );

            setAiSummary(res.data.summary);

            if (res.data.generatedAt) {

                setGeneratedAt(
                    new Date(
                        res.data.generatedAt
                    ).toLocaleString()
                );

            }

        }

        catch (err) {

            alert(
                err.response?.data?.message ||
                "Unable to generate AI Summary."
            );

        }

        finally {

            setLoadingAI(false);

        }

    }

    // ── Access denied state ────────────────────────────────────
    if (accessDenied) {
        return (
            <div className="flex justify-center items-center min-h-[420px] py-6">
                <div className="bg-white dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-3xl shadow-sm p-6 sm:p-8 max-w-xl w-full space-y-5">
                    <div className="text-center space-y-3">
                        <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center mx-auto">
                            <ShieldAlert size={28} className="text-amber-500" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
                            {accessDeniedCode === "NO_ACTIVE_GRANT" ? "Consent Required" : "Access Denied"}
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            {accessDeniedCode === "NO_ACTIVE_GRANT"
                                ? "Select the patient data categories required for this consultation and send an access request for patient approval."
                                : "You do not have permission to view this patient's records."}
                        </p>
                    </div>

                    {accessDeniedCode === "NO_ACTIVE_GRANT" && (
                        requestSent ? (
                            <div className="flex items-center justify-center gap-2 py-3.5 px-5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-2xl border border-emerald-200 dark:border-emerald-700 text-sm font-medium">
                                <ShieldCheck size={18} />
                                Request sent! Waiting for patient approval in Privacy Center.
                            </div>
                        ) : (
                            <form onSubmit={handleRequestAccess} className="space-y-4 text-left">
                                <div>
                                    <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                        Purpose of Access *
                                    </label>
                                    <input
                                        type="text"
                                        value={requestForm.purpose}
                                        onChange={(e) =>
                                            setRequestForm((prev) => ({
                                                ...prev,
                                                purpose: e.target.value,
                                            }))
                                        }
                                        placeholder="e.g. Patient consultation"
                                        className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                        Note to Patient (optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={requestForm.requestMessage}
                                        onChange={(e) =>
                                            setRequestForm((prev) => ({
                                                ...prev,
                                                requestMessage: e.target.value,
                                            }))
                                        }
                                        placeholder="Optional context for your consultation..."
                                        className="w-full px-4 py-2 rounded-xl border border-[#D8F3DC] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs font-semibold text-[#1B4332] dark:text-slate-300 uppercase tracking-wide">
                                            Data Categories Requested *
                                        </label>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {requestForm.scopes.length} selected
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {ALL_SCOPES.map(({ value, label }) => {
                                            const selected = requestForm.scopes.includes(value);
                                            return (
                                                <button
                                                    key={value}
                                                    type="button"
                                                    onClick={() => toggleRequestScope(value)}
                                                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-medium transition-all text-left ${
                                                        selected
                                                            ? "bg-[#D8F3DC] dark:bg-emerald-900/30 border-[#95D5B2] dark:border-emerald-700 text-[#1B4332] dark:text-emerald-200"
                                                            : "bg-[#F0FDF4]/60 dark:bg-slate-800/60 border-[#D8F3DC] dark:border-slate-700 text-[#2D6A4F] dark:text-slate-400 hover:border-[#2D6A4F]"
                                                    }`}
                                                >
                                                    <div
                                                        className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                                                            selected
                                                                ? "bg-[#2D6A4F] border-[#2D6A4F] text-white"
                                                                : "border-[#B7E4C7] dark:border-slate-500"
                                                        }`}
                                                    >
                                                        {selected && <ShieldCheck size={10} strokeWidth={3} />}
                                                    </div>
                                                    <span>{label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                        Requested Duration
                                    </label>
                                    <select
                                        value={requestForm.durationHours}
                                        onChange={(e) =>
                                            setRequestForm((prev) => ({
                                                ...prev,
                                                durationHours: parseInt(e.target.value, 10),
                                            }))
                                        }
                                        className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                                    >
                                        <option value={4}>4 Hours</option>
                                        <option value={24}>24 Hours</option>
                                        <option value={72}>3 Days</option>
                                        <option value={168}>1 Week</option>
                                        <option value={720}>1 Month</option>
                                        <option value={0}>Indefinite</option>
                                    </select>
                                </div>

                                {requestError && (
                                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                                        {requestError}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={requestLoading || requestForm.scopes.length === 0}
                                    className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-xl font-semibold text-sm shadow-md transition-all disabled:opacity-60"
                                >
                                    {requestLoading ? (
                                        <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                    ) : (
                                        <UserPlus size={16} />
                                    )}
                                    Send Consent Request
                                </button>

                                {emergencyConfig?.enabled && emergencyConfig?.isCurrentRoleAuthorized && (
                                    <button
                                        type="button"
                                        onClick={() => setEmergencyModalOpen(true)}
                                        className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs shadow hover:shadow-md transition-all cursor-pointer"
                                    >
                                        <ShieldAlert size={14} />
                                        Emergency Break-Glass Access
                                    </button>
                                )}
                            </form>
                        )
                    )}
                    <div className="text-center pt-1">
                        <button
                            type="button"
                            onClick={() => navigate(-1)}
                            className="text-sm text-[#2D6A4F] dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                        >
                            Go back
                        </button>
                    </div>
                </div>

                {emergencyModalOpen && (
                    <EmergencyBreakGlassModal
                        patient={{ _id: patientId, firstName: "Selected", lastName: "Patient", medJarvisId: patientId }}
                        emergencyConfig={emergencyConfig}
                        onClose={() => setEmergencyModalOpen(false)}
                        onGranted={() => loadAuthorizedPatientData(true)}
                    />
                )}
            </div>
        );
    }

    if (pageLoading) {
        return (
            <div className="flex justify-center items-center h-96">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#2D6A4F] mx-auto"></div>
                    <p className="mt-5 text-gray-600 dark:text-slate-400">
                        Loading Patient...
                    </p>
                </div>
            </div>
        );
    }

    const isEmergencyAccess = grantStatus?.status === "EMERGENCY";
    const emergencyCats = Array.isArray(grantStatus?.emergencyCategories)
        ? grantStatus.emergencyCategories
        : [];
    const hasFineEmergencyCats = isEmergencyAccess && emergencyCats.length > 0;
    const hasEmergencyCat = (c) => emergencyCats.includes(c);

    const canViewProfile = hasFineEmergencyCats
        ? hasEmergencyCat("PATIENT_IDENTITY")
        : hasScope("PROFILE");
    const canViewBloodGroup = hasFineEmergencyCats
        ? hasEmergencyCat("BLOOD_GROUP")
        : canViewProfile;
    const canViewEmergencyContact = hasFineEmergencyCats
        ? hasEmergencyCat("EMERGENCY_CONTACTS")
        : canViewProfile;
    const canViewHistory = hasFineEmergencyCats
        ? hasEmergencyCat("MEDICAL_CONDITIONS") || hasEmergencyCat("RECENT_HISTORY")
        : hasScope("MEDICAL_HISTORY");
    const canViewConditions = hasFineEmergencyCats
        ? hasEmergencyCat("MEDICAL_CONDITIONS")
        : hasScope("MEDICAL_HISTORY");
    const canViewAllergies = hasFineEmergencyCats
        ? hasEmergencyCat("ALLERGIES")
        : hasScope("ALLERGIES");
    const canViewVitals = hasFineEmergencyCats
        ? hasEmergencyCat("RECENT_VITALS")
        : hasScope("VITALS");
    const canViewPrescriptions = hasFineEmergencyCats
        ? hasEmergencyCat("CURRENT_MEDICATIONS")
        : hasScope("PRESCRIPTIONS");
    const canViewVisits = hasFineEmergencyCats
        ? hasEmergencyCat("RECENT_HISTORY")
        : hasScope("VISIT_NOTES");
    const canViewExternal = !isEmergencyAccess && hasScope("EXTERNAL_RECORDS");
    const canViewAI = !isEmergencyAccess && hasScope("AI_SUMMARY");
    const canManageClinicalWrites = !isEmergencyAccess;

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-100">
                        Patient Summary
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {isEmergencyAccess
                            ? "Restricted Emergency Break-Glass View — categories controlled by Super Admin policy"
                            : "Displaying only categories approved by the patient"}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => loadAuthorizedPatientData(true)}
                    disabled={refreshing}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#2D6A4F] text-[#2D6A4F] dark:border-emerald-500 dark:text-emerald-400 hover:bg-[#D8F3DC] dark:hover:bg-emerald-950 text-sm font-semibold transition-all disabled:opacity-60 self-start cursor-pointer"
                >
                    <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
                    Refresh Data
                </button>
            </div>

            {/* Granted / Emergency Permissions Bar */}
            {isEmergencyAccess ? (
                <div className="bg-red-50 dark:bg-red-950/35 border-2 border-red-300 dark:border-red-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle size={19} className="text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold uppercase tracking-wide text-red-700 dark:text-red-300">
                                Emergency Break-Glass Session Active (Read-Only · Logged &amp; Patient Notified)
                            </p>
                            {grantStatus?.emergencyReason && (
                                <p className="text-xs text-slate-700 dark:text-slate-300">
                                    <strong>Reason:</strong> {grantStatus.emergencyReason}
                                </p>
                            )}
                            <div className="flex flex-wrap gap-1.5">
                                {(emergencyPacket?.grant?.categoryLabels?.length
                                    ? emergencyPacket.grant.categoryLabels
                                    : grantedScopes.map((s) => SCOPE_LABELS[s] || s)
                                ).map((lbl) => (
                                    <span
                                        key={lbl}
                                        className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                                    >
                                        {lbl}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                    {grantStatus?.expiresAt && (
                        <span className="text-xs text-red-700 dark:text-red-300 font-bold shrink-0">
                            Expires: {new Date(grantStatus.expiresAt).toLocaleString("en-IN")}
                        </span>
                    )}
                </div>
            ) : (
                <div className="bg-[#F0FDF4] dark:bg-emerald-950/30 border border-[#B7E4C7] dark:border-emerald-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                        <ShieldCheck size={18} className="text-[#2D6A4F] dark:text-emerald-400 mt-0.5 shrink-0" />
                        <div className="space-y-1.5">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#1B4332] dark:text-emerald-300">
                                Active Consent Scope ({grantStatus?.consentMethod || "AUTHORIZED"})
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {grantedScopes.map((s) => (
                                    <span
                                        key={s}
                                        className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white dark:bg-slate-900 text-[#1B4332] dark:text-emerald-300 border border-[#95D5B2] dark:border-emerald-700"
                                    >
                                        {SCOPE_LABELS[s] || s}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                    {grantStatus?.expiresAt && (
                        <span className="text-xs text-[#2D6A4F] dark:text-emerald-400 font-medium shrink-0">
                            Expires: {new Date(grantStatus.expiresAt).toLocaleString("en-IN")}
                        </span>
                    )}
                </div>
            )}

            <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-8">
                {/* PROFILE & DEMOGRAPHICS + SELECTIVE EMERGENCY ATTRIBUTES */}
                {(canViewProfile || canViewBloodGroup || canViewEmergencyContact) && patient ? (
                    <>
                        {canViewProfile ? (
                            <div className="flex justify-between items-center gap-3 flex-wrap">
                                <div>
                                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
                                        {patient.firstName} {patient.lastName}
                                    </h2>

                                    <p className="text-gray-500 dark:text-slate-400 mt-1">
                                        {patient.medJarvisId}
                                    </p>
                                </div>

                                {canViewConditions && patient.status && (
                                    <span className="bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300 px-4 py-2 rounded-full font-medium">
                                        {patient.status}
                                    </span>
                                )}
                            </div>
                        ) : (
                            <ScopeLockedNotice
                                title="Patient Identity & Basic Details"
                                message="Not included in permitted categories for this access session."
                            />
                        )}

                        <div className="grid md:grid-cols-2 gap-5 mt-8">
                            {canViewProfile && (
                                <>
                                    <Info
                                        title="Date of Birth"
                                        value={patient.dateOfBirth ? formatDOB(patient.dateOfBirth) : "Not recorded"}
                                    />
                                    <Info
                                        title="Age"
                                        value={patient.dateOfBirth ? `${calculateAge(patient.dateOfBirth)} yrs` : "Age unavailable"}
                                    />
                                    <Info
                                        title="Phone"
                                        value={patient.phone}
                                    />
                                    <Info
                                        title="Village"
                                        value={patient.village}
                                    />
                                    <Info
                                        title="District"
                                        value={patient.district}
                                    />
                                    <Info
                                        title="Gender"
                                        value={patient.gender}
                                    />
                                </>
                            )}

                            {canViewBloodGroup && (
                                <Info
                                    title="Blood Group"
                                    value={patient.bloodGroup}
                                />
                            )}

                            {canViewEmergencyContact && (
                                <Info
                                    title="Emergency Contact"
                                    value={patient.emergencyContact}
                                />
                            )}
                        </div>
                    </>
                ) : (
                    <ScopeLockedNotice
                        title="Profile & Demographics"
                        message="The patient or emergency policy has not granted permission to view demographic profile fields."
                    />
                )}

                {/* MEDICAL HISTORY / CONDITIONS & ALLERGIES (only if granted) */}
                {(canViewConditions || canViewAllergies) && patient && (
                    <div className="mt-8 grid md:grid-cols-2 gap-5">
                        {canViewConditions && (
                            <div className="border dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 rounded-2xl p-5">
                                <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                                    <ClipboardList size={18} className="text-[#2D6A4F] dark:text-emerald-400" />
                                    {isEmergencyAccess ? "Existing Medical Conditions" : "Recorded Medical History"}
                                </h3>
                                {Array.isArray(patient.medicalHistory) && patient.medicalHistory.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                        {patient.medicalHistory.map((item, i) => (
                                            <span
                                                key={i}
                                                className="px-3 py-1 rounded-full text-xs font-medium bg-[#D8F3DC] dark:bg-emerald-950 text-[#1B4332] dark:text-emerald-300"
                                            >
                                                {item}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        No previous medical history recorded.
                                    </p>
                                )}
                            </div>
                        )}

                        {canViewAllergies && (
                            <div className="border dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 rounded-2xl p-5">
                                <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-3">
                                    <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />
                                    Known Allergies
                                </h3>
                                {Array.isArray(patient.allergies) && patient.allergies.length > 0 ? (
                                    <div className="flex flex-wrap gap-2">
                                        {patient.allergies.map((item, i) => (
                                            <span
                                                key={i}
                                                className="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                                            >
                                                {item}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-sm text-slate-500 dark:text-slate-400">
                                        No known allergies recorded.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* ============================================================
                    LIVE / LATEST SENSOR VITALS
                ============================================================ */}
                {canViewVitals ? (
                <div className="mt-8">

                    <div className="flex items-center justify-between mb-5">
                        <div>
                            <h2 className="text-2xl font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100">
                                <Activity size={25} className="text-[#2D6A4F] dark:text-emerald-400" />
                                Latest Sensor Reading
                            </h2>

                            <p className="text-gray-500 dark:text-slate-400 mt-1">
                                Latest 15-second ESP32 measurement
                            </p>
                        </div>

                        {latestVital && (
                            <span className="text-xs text-gray-500 dark:text-slate-400">
                                {new Date(latestVital.createdAt).toLocaleString()}
                            </span>
                        )}
                    </div>

                    {vitalsLoading ? (

                        <div className="border dark:border-slate-800 rounded-2xl p-8 text-center">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#2D6A4F] dark:border-emerald-400 mx-auto"></div>

                            <p className="mt-3 text-gray-500 dark:text-slate-400">
                                Loading sensor readings...
                            </p>
                        </div>

                    ) : latestVital ? (

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

                            {/* SpO2 */}
                            <VitalCard
                                icon={<Wind size={22} />}
                                title="SpO₂"
                                value={
                                    latestVital.spo2 !== null &&
                                        latestVital.spo2 !== undefined
                                        ? `${latestVital.spo2} %`
                                        : "--"
                                }
                            />

                            {/* Heart Rate */}
                            <VitalCard
                                icon={<HeartPulse size={22} />}
                                title="Heart Rate"
                                value={
                                    latestVital.heartRate !== null &&
                                        latestVital.heartRate !== undefined
                                        ? `${latestVital.heartRate} BPM`
                                        : "--"
                                }
                            />

                            {/* Temperature */}
                            <VitalCard
                                icon={<Thermometer size={22} />}
                                title="Temperature"
                                value={
                                    latestVital.temperature !== null &&
                                        latestVital.temperature !== undefined
                                        ? `${latestVital.temperature} °C`
                                        : "--"
                                }
                            />

                            {/* HRV */}
                            <VitalCard
                                icon={<Activity size={22} />}
                                title="HRV (SDNN)"
                                value={
                                    latestVital.hrvSDNN !== null &&
                                        latestVital.hrvSDNN !== undefined
                                        ? `${latestVital.hrvSDNN} ms`
                                        : "--"
                                }
                            />

                            {/* Signal Quality */}
                            <VitalCard
                                title="Signal Quality"
                                value={
                                    latestVital.signalQuality !== null
                                        ? `${latestVital.signalQuality} %`
                                        : "--"
                                }
                            />

                            {/* Tilt */}
                            <VitalCard
                                title="Tilt"
                                value={
                                    latestVital.tilt !== null
                                        ? `${latestVital.tilt}°`
                                        : "--"
                                }
                            />

                            {/* Acceleration */}
                            <VitalCard
                                title="Acceleration"
                                value={
                                    latestVital.accelMagnitude !== null
                                        ? `${latestVital.accelMagnitude} m/s²`
                                        : "--"
                                }
                            />

                            {/* Gyroscope */}
                            <VitalCard
                                title="Gyroscope"
                                value={
                                    latestVital.gyroMagnitude !== null
                                        ? `${latestVital.gyroMagnitude} rad/s`
                                        : "--"
                                }
                            />

                        </div>

                    ) : (

                        <div className="border border-dashed dark:border-slate-800 rounded-2xl p-8 text-center text-gray-500 dark:text-slate-400">
                            <Activity size={35} className="mx-auto mb-3 text-slate-400 dark:text-slate-500" />

                            <p className="font-medium text-slate-900 dark:text-slate-100">
                                No sensor reading available
                            </p>

                            <p className="text-sm mt-1 text-slate-600 dark:text-slate-400">
                                Complete a 15-second measurement using the ESP32.
                            </p>
                        </div>

                    )}

                </div>
                ) : (
                    <div className="mt-8">
                        <ScopeLockedNotice
                            title="Vital Signs & Sensor Readings"
                            message="Access to patient vitals was not granted by the patient."
                        />
                    </div>
                )}

                {/* AI SUMMARY */}
                {canViewAI ? (
                <div className="mt-8 rounded-2xl border dark:border-slate-800 bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-slate-800 dark:to-slate-800/90 p-6">

                    <div className="flex justify-between items-start flex-wrap gap-4">

                        <div>

                            <h2 className="text-2xl font-bold flex items-center gap-2 text-slate-900 dark:text-slate-100">

                                <Brain size={26} className="text-[#2D6A4F] dark:text-emerald-400" />

                                Gemini AI Summary

                            </h2>

                            <p className="text-gray-500 dark:text-slate-400 mt-1">

                                Cached summaries load instantly.
                                Regenerate anytime for a fresh analysis.

                            </p>

                            {generatedAt && (

                                <p className="text-xs text-gray-400 dark:text-slate-500 mt-2">

                                    Last Generated :
                                    {" "}
                                    {generatedAt}

                                </p>

                            )}

                        </div>

                        <div className="flex gap-3">

                            <button

                                disabled={loadingAI}

                                onClick={() => generateAI(false)}

                                className={`px-5 py-2 rounded-xl text-white font-bold ${loadingAI
                                    ? "bg-gray-400 dark:bg-slate-700"
                                    : "bg-[#2D6A4F] dark:bg-emerald-600 hover:bg-[#1B4332] dark:hover:bg-emerald-500"
                                    }`}

                            >

                                {loadingAI
                                    ? "⏳ Generating..."
                                    : "Generate"}

                            </button>

                            <button

                                disabled={loadingAI}

                                onClick={() => generateAI(true)}

                                className={`px-5 py-2 rounded-xl text-white font-bold ${loadingAI
                                    ? "bg-gray-400 dark:bg-slate-700"
                                    : "bg-blue-600 hover:bg-blue-700"
                                    }`}

                            >

                                Regenerate

                            </button>

                        </div>

                    </div>

                    <div className="mt-6">

                        {aiSummary ? (

                            <div className="rounded-xl bg-white dark:bg-slate-900 p-6 border dark:border-slate-800 text-slate-900 dark:text-slate-100">

                                <ReactMarkdown
                                    components={{
                                        h1: ({ children }) => (
                                            <h1 className="text-2xl font-bold mb-4 text-slate-900 dark:text-slate-100">
                                                {children}
                                            </h1>
                                        ),
                                        h2: ({ children }) => (
                                            <h2 className="text-xl font-bold mt-6 mb-3 text-[#2D6A4F] dark:text-emerald-400">
                                                {children}
                                            </h2>
                                        ),
                                        h3: ({ children }) => (
                                            <h3 className="text-lg font-bold mt-5 mb-2 text-slate-900 dark:text-slate-100">
                                                {children}
                                            </h3>
                                        ),
                                        p: ({ children }) => (
                                            <p className="mb-3 leading-7 text-slate-800 dark:text-slate-200">
                                                {children}
                                            </p>
                                        ),
                                        li: ({ children }) => (
                                            <li className="ml-6 list-disc mb-2 text-slate-800 dark:text-slate-200">
                                                {children}
                                            </li>
                                        ),
                                        strong: ({ children }) => (
                                            <strong className="font-bold text-slate-900 dark:text-slate-100">
                                                {children}
                                            </strong>
                                        ),
                                    }}
                                >
                                    {aiSummary}
                                </ReactMarkdown>

                            </div>

                        ) : (

                            <div className="rounded-xl border border-dashed dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-gray-500 dark:text-slate-400">

                                No AI Summary generated yet.

                                <br />

                                Click <b>Generate</b> to create one.

                            </div>

                        )}

                    </div>

                </div>
                ) : (
                    <div className="mt-8">
                        <ScopeLockedNotice
                            title="AI Health Summary"
                            message="Access to AI Health Summary was not granted by the patient."
                        />
                    </div>
                )}

                {/* VISIT NOTES (when VISIT_NOTES granted) */}
                {canViewVisits ? (
                    <div className="mt-8 bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm p-6 text-slate-900 dark:text-slate-100">
                        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                            <h2 className="text-2xl font-bold flex items-center gap-2">
                                <Stethoscope size={22} className="text-[#2D6A4F] dark:text-emerald-400" />
                                Visit Notes ({visits.length})
                            </h2>
                            {canManageVisits && canManageClinicalWrites && (
                                <button
                                    type="button"
                                    onClick={() => navigate(`/visits/${patientId}`)}
                                    className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold transition cursor-pointer"
                                >
                                    Add / Manage Visit Notes
                                </button>
                            )}
                        </div>
                        {visits.length === 0 ? (
                            <p className="text-sm text-gray-500 dark:text-slate-400">
                                No visit notes recorded yet.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {visits.slice(0, 3).map((v) => (
                                    <div
                                        key={v._id}
                                        className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/40"
                                    >
                                        <div className="flex items-center justify-between gap-2 flex-wrap">
                                            <p className="font-bold text-sm text-slate-900 dark:text-slate-100">
                                                {v.chiefComplaint || "Doctor Visit"}
                                            </p>
                                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                                {new Date(v.visitDate || v.createdAt).toLocaleString("en-IN")}
                                                {v.doctor?.displayName ? ` · ${v.doctor.displayName}` : ""}
                                            </span>
                                        </div>
                                        {v.clinicalNotes && (
                                            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5">
                                                {v.clinicalNotes}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="mt-8">
                        <ScopeLockedNotice
                            title="Doctor Visit Notes"
                            message="Access to visit notes was not granted by the patient."
                        />
                    </div>
                )}

                {/* LATEST PRESCRIPTION & CURRENT MEDICATIONS */}
                {canViewPrescriptions ? (
                <div className="mt-8 bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl shadow-sm p-6 text-slate-900 dark:text-slate-100">
                    <h2 className="text-2xl font-bold mb-5 text-slate-900 dark:text-slate-100">
                        {isEmergencyAccess ? "Current Medications" : "Latest Prescription"}
                    </h2>

                    {Array.isArray(patient?.medications) && patient.medications.length > 0 && (
                        <div className="mb-5">
                            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
                                Recorded Medications
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {patient.medications.map((med, i) => (
                                    <span
                                        key={i}
                                        className="px-3 py-1 rounded-full text-xs font-medium bg-[#E8F5E9] dark:bg-emerald-950/60 text-[#1B4332] dark:text-emerald-300 border border-[#B7E4C7] dark:border-emerald-800"
                                    >
                                        {med}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {latestPrescription ? (
                        <>
                            <p>
                                <b>Doctor:</b>{" "}
                                {
                                    latestPrescription.doctor
                                        ?.displayName
                                }
                            </p>

                            <p className="mt-3">
                                <b>Diagnosis:</b>{" "}
                                {
                                    latestPrescription.diagnosis
                                }
                            </p>

                            <div className="mt-5">
                                <b>Medicines</b>

                                <ul className="list-disc ml-6 mt-3 space-y-2">
                                    {latestPrescription.medicines.map(
                                        (
                                            medicine,
                                            index
                                        ) => (
                                            <li
                                                key={index}
                                            >
                                                <b>
                                                    {
                                                        medicine.medicineName
                                                    }
                                                </b>

                                                {" — "}

                                                {
                                                    medicine.dosage
                                                }

                                                {" — "}

                                                {
                                                    medicine.frequency
                                                }

                                                {" — "}

                                                {
                                                    medicine.duration
                                                }
                                            </li>
                                        )
                                    )}
                                </ul>
                            </div>
                        </>
                    ) : (
                        <p className="text-gray-500 dark:text-slate-400">
                            No prescriptions available.
                        </p>
                    )}
                </div>
                ) : (
                    <div className="mt-8">
                        <ScopeLockedNotice
                            title="Prescriptions"
                            message="Access to prescriptions was not granted by the patient."
                        />
                    </div>
                )}

                <div className="flex flex-wrap gap-3 mt-8">
                    {canViewProfile && (
                        <button
                            type="button"
                            onClick={() => navigate(`/health-card/${patientId}`)}
                            className="bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white px-5 py-3 rounded-xl font-bold transition text-sm"
                        >
                            View Health Card
                        </button>
                    )}

                    {canViewVisits && canManageVisits && canManageClinicalWrites && (
                        <button
                            type="button"
                            onClick={() => navigate(`/visits/${patientId}`)}
                            className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded-xl font-bold transition flex items-center gap-2 text-sm cursor-pointer"
                        >
                            Add / View Visit Notes
                        </button>
                    )}

                    {canViewHistory && !hasFineEmergencyCats && (
                        <button
                            type="button"
                            onClick={() => navigate(`/medical-history/${patientId}`)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-xl font-bold transition flex items-center gap-2 text-sm cursor-pointer"
                        >
                            Full Medical History
                        </button>
                    )}

                    {canViewExternal && (
                        <button
                            type="button"
                            onClick={() => navigate(`/external-records/${patientId}`)}
                            className="bg-teal-700 hover:bg-teal-800 text-white px-5 py-3 rounded-xl font-bold transition flex items-center gap-2 text-sm cursor-pointer"
                        >
                            <FileText size={16} />
                            External Records
                        </button>
                    )}

                    {canAddPrescription && canViewPrescriptions && canManageClinicalWrites && (
                        <button
                            type="button"
                            onClick={() => navigate(`/add-prescription/${patientId}`)}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold transition text-sm cursor-pointer"
                        >
                            Add Prescription
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => navigate("/patients")}
                        className="border border-[#E8E0D5] dark:border-slate-700 text-slate-800 dark:text-slate-200 px-5 py-3 rounded-xl font-bold hover:bg-gray-100 dark:hover:bg-slate-800 transition text-sm"
                    >
                        Back
                    </button>
                </div>
            </div>

            {canViewPrescriptions && !hasFineEmergencyCats && (
                <PrescriptionHistory patientId={patientId} />
            )}

            {(hasFineEmergencyCats ? canViewVisits : canViewHistory) ? (
                <PatientTimeline patientId={patientId} />
            ) : (
                <ScopeLockedNotice
                    title="Medical Timeline"
                    message="Access to Medical History & Timeline was not granted."
                />
            )}
        </div>
    );
}

function ScopeLockedNotice({ title, message }) {
    return (
        <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-5 bg-slate-50/70 dark:bg-slate-800/40 flex items-center gap-3 text-slate-600 dark:text-slate-400">
            <div className="w-9 h-9 rounded-xl bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <Lock size={16} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{title}</p>
                <p className="text-xs mt-0.5">{message}</p>
            </div>
        </div>
    );
}

function Info({ title, value }) {
    return (
        <div className="border dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 rounded-xl p-4">
            <p className="text-gray-500 dark:text-slate-400 text-sm">
                {title}
            </p>

            <p className="font-semibold text-lg text-slate-900 dark:text-slate-100">
                {value || "-"}
            </p>
        </div>
    );
}

function VitalCard({ icon, title, value }) {
    return (
        <div className="border border-[#E8E0D5] dark:border-slate-800 rounded-2xl p-5 bg-gray-50 dark:bg-slate-800/60">

            <div className="flex items-center gap-2 text-gray-500 dark:text-slate-400">
                {icon}
                <span className="text-sm">
                    {title}
                </span>
            </div>

            <p className="text-2xl font-bold mt-3 text-slate-900 dark:text-slate-100">
                {value}
            </p>

        </div>
    );
}

