import { useEffect, useState, useCallback, useMemo } from "react";
import {
    Users,
    Search,
    RefreshCw,
    Eye,
    UserPlus,
    ShieldCheck,
    AlertTriangle,
    X,
    CheckCircle,
    Lock,
    QrCode,
    Edit,
    Trash2,
    Upload,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import {
    getMyPatients,
    requestAccess,
    useConsentPin,
} from "../services/accessGrantService";
import { getEmergencyConfig } from "../services/emergencyAccessService";
import EmergencyBreakGlassModal from "../components/emergency/EmergencyBreakGlassModal";
import BulkImportModal from "../components/bulk/BulkImportModal";
import {
    formatPatientAge,
    parseAndValidateDOB,
    toISOInputDate,
    calculateAge,
    formatDOB,
} from "../utils/dateUtils";

// ── Scope options for request form ─────────────────────────────
const ALL_SCOPES = [
    { value: "PROFILE", label: "Profile & Demographics" },
    { value: "MEDICAL_HISTORY", label: "Medical History" },
    { value: "PRESCRIPTIONS", label: "Prescriptions" },
    { value: "VITALS", label: "Vital Signs" },
    { value: "VISIT_NOTES", label: "Doctor Visit Notes" },
    { value: "MONITORING", label: "Health Monitoring" },
    { value: "ALLERGIES", label: "Allergies" },
    { value: "EXTERNAL_RECORDS", label: "External Records" },
    { value: "AI_SUMMARY", label: "AI Health Summary" },
];

// ── Helpers ─────────────────────────────────────────────────────
function getProfile() {
    try {
        const raw = localStorage.getItem("profile");
        if (raw && raw !== "undefined" && raw !== "null") {
            return JSON.parse(raw);
        }
    } catch {
        // ignore
    }
    return {};
}

function initials(p) {
    const f = p?.firstName?.[0] || "";
    const l = p?.lastName?.[0] || "";
    return (f + l).toUpperCase() || "?";
}

function statusBadgeClass(status) {
    if (status === "Critical") {
        return "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900";
    }
    if (status === "Observation") {
        return "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900";
    }
    return "bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";
}

// ── Request Access Modal ────────────────────────────────────────
function RequestAccessModal({ patientId, patientName, onClose, onSuccess }) {
    const [mode, setMode] = useState("request"); // request | pin
    const [form, setForm] = useState({
        purpose: "",
        requestMessage: "",
        scopes: ["PROFILE", "MEDICAL_HISTORY", "PRESCRIPTIONS"],
        durationHours: 72,
        pin: "",
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const toggleScope = (v) =>
        setForm((f) => ({
            ...f,
            scopes: f.scopes.includes(v)
                ? f.scopes.filter((s) => s !== v)
                : [...f.scopes, v],
        }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!form.purpose.trim()) {
            setError("Please state the purpose of access.");
            return;
        }
        if (form.scopes.length === 0) {
            setError("Select at least one data category.");
            return;
        }

        try {
            setLoading(true);

            if (mode === "pin") {
                if (!form.pin.trim()) {
                    setError("Please enter the consent PIN.");
                    setLoading(false);
                    return;
                }
                await useConsentPin({
                    patientId,
                    pin: form.pin,
                    purpose: form.purpose,
                    scopes: form.scopes,
                    durationHours: 4,
                });
                onSuccess("Consent PIN verified. Access granted.");
            } else {
                await requestAccess({
                    patientId,
                    purpose: form.purpose,
                    requestMessage: form.requestMessage,
                    scopes: form.scopes,
                    durationHours: form.durationHours || null,
                });
                onSuccess("Access request sent. Patient must approve.");
            }

            onClose();
        } catch (err) {
            setError(err.response?.data?.message || "Request failed.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
                {/* Modal header */}
                <div className="flex items-center justify-between p-5 border-b border-[#E8F5E9] dark:border-slate-700 flex-shrink-0">
                    <div>
                        <h2 className="text-lg font-bold text-[#1B4332] dark:text-slate-100">Request Patient Access</h2>
                        <p className="text-sm text-[#40916C] dark:text-slate-400">{patientName}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-[#E8F5E9] dark:hover:bg-slate-700 transition-colors">
                        <X size={18} className="text-[#2D6A4F] dark:text-slate-400" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 space-y-4">
                    {/* Mode toggle */}
                    <div className="flex gap-2 p-1 bg-[#F0FDF4] dark:bg-slate-700 rounded-xl border border-[#D8F3DC] dark:border-slate-600">
                        <button
                            type="button"
                            onClick={() => setMode("request")}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${mode === "request" ? "bg-[#2D6A4F] text-white shadow-sm" : "text-[#2D6A4F] dark:text-slate-300"}`}
                        >
                            Digital Request
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode("pin")}
                            className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${mode === "pin" ? "bg-[#2D6A4F] text-white shadow-sm" : "text-[#2D6A4F] dark:text-slate-300"}`}
                        >
                            Consent PIN
                        </button>
                    </div>

                    {/* Purpose */}
                    <div>
                        <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                            Purpose of Access *
                        </label>
                        <input
                            type="text"
                            value={form.purpose}
                            onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
                            placeholder="e.g. Follow-up consultation"
                            className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                        />
                    </div>

                    {/* PIN field */}
                    {mode === "pin" && (
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                Patient&apos;s Consent PIN *
                            </label>
                            <input
                                type="password"
                                maxLength={6}
                                value={form.pin}
                                onChange={(e) => setForm((f) => ({ ...f, pin: e.target.value }))}
                                placeholder="Enter 6-digit PIN"
                                className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                        </div>
                    )}

                    {/* Message (digital only) */}
                    {mode === "request" && (
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                Message to patient (optional)
                            </label>
                            <textarea
                                value={form.requestMessage}
                                onChange={(e) => setForm((f) => ({ ...f, requestMessage: e.target.value }))}
                                rows={2}
                                placeholder="Add a note to help the patient understand your request..."
                                className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                        </div>
                    )}

                    {/* Scopes */}
                    <div>
                        <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-2 uppercase tracking-wide">
                            Data Categories Requested *
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            {ALL_SCOPES.map(({ value, label }) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => toggleScope(value)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all text-left ${form.scopes.includes(value) ? "bg-[#D8F3DC] dark:bg-emerald-900/30 border-[#95D5B2] dark:border-emerald-700 text-[#1B4332] dark:text-emerald-300" : "bg-[#F0FDF4]/60 dark:bg-slate-700/50 border-[#D8F3DC] dark:border-slate-600 text-[#2D6A4F] dark:text-slate-400 hover:border-[#2D6A4F]"}`}
                                >
                                    <div className={`w-3.5 h-3.5 rounded border-2 flex items-center justify-center flex-shrink-0 ${form.scopes.includes(value) ? "bg-[#2D6A4F] border-[#2D6A4F]" : "border-[#B7E4C7] dark:border-slate-500"}`}>
                                        {form.scopes.includes(value) && (
                                            <CheckCircle size={10} className="text-white" strokeWidth={3} />
                                        )}
                                    </div>
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Duration (digital only) */}
                    {mode === "request" && (
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1.5 uppercase tracking-wide">
                                Duration
                            </label>
                            <select
                                value={form.durationHours}
                                onChange={(e) => setForm((f) => ({ ...f, durationHours: parseInt(e.target.value, 10) }))}
                                className="w-full px-4 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            >
                                <option value={4}>4 Hours</option>
                                <option value={24}>24 Hours</option>
                                <option value={72}>3 Days</option>
                                <option value={168}>1 Week</option>
                                <option value={720}>1 Month</option>
                                <option value={0}>Indefinite</option>
                            </select>
                        </div>
                    )}

                    {error && (
                        <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-900/20 rounded-xl px-4 py-2.5">
                            <AlertTriangle size={14} />
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full flex items-center justify-center gap-2 py-3 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm shadow-md hover:shadow-lg transition-all disabled:opacity-60"
                    >
                        {loading ? <RefreshCw size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                        {mode === "pin" ? "Verify PIN & Get Access" : "Send Access Request"}
                    </button>
                </form>
            </div>
        </div>
    );
}

// ── Edit Patient Modal ──────────────────────────────────────────
function EditPatientModal({ patient, onClose, onSuccess }) {
    const [form, setForm] = useState({
        firstName: "",
        lastName: "",
        phone: "",
        dateOfBirth: "",
        gender: "",
        bloodGroup: "",
        village: "",
        address: "",
        emergencyContact: "",
    });
    const [loading, setLoading] = useState(false);
    const [fetchingLatest, setFetchingLatest] = useState(false);
    const [error, setError] = useState("");

    // Initialize or reset form whenever target patient changes
    useEffect(() => {
        if (!patient) return;
        setForm({
            firstName: patient.firstName || "",
            lastName: patient.lastName || "",
            phone: patient.phone || "",
            dateOfBirth: toISOInputDate(patient.dateOfBirth),
            gender: patient.gender || "",
            bloodGroup: patient.bloodGroup || "",
            village: patient.village || "",
            address: patient.address || "",
            emergencyContact: patient.emergencyContact || "",
        });
        setError("");

        // Fetch fresh latest database values using MedJarvis ID if available
        if (patient.medJarvisId) {
            let isSubscribed = true;
            setFetchingLatest(true);
            api.get(`/patients/scan/${encodeURIComponent(patient.medJarvisId)}`)
                .then((res) => {
                    if (isSubscribed && res.data?.data) {
                        const fresh = res.data.data;
                        setForm({
                            firstName: fresh.firstName || "",
                            lastName: fresh.lastName || "",
                            phone: fresh.phone || "",
                            dateOfBirth: toISOInputDate(fresh.dateOfBirth),
                            gender: fresh.gender || "",
                            bloodGroup: fresh.bloodGroup || "",
                            village: fresh.village || "",
                            address: fresh.address || "",
                            emergencyContact: fresh.emergencyContact || "",
                        });
                    }
                })
                .catch(() => {
                    // Fall back cleanly to props data if scan fetch encounters network glitch
                })
                .finally(() => {
                    if (isSubscribed) setFetchingLatest(false);
                });

            return () => { isSubscribed = false; };
        }
    }, [patient]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        if (!form.firstName.trim()) { setError("First name is required."); return; }
        if (!form.phone.trim()) { setError("Phone is required."); return; }
        if (!/^[0-9]{10}$/.test(form.phone.trim())) { setError("A valid 10-digit phone number is required."); return; }

        const dobVal = parseAndValidateDOB(form.dateOfBirth);
        if (!dobVal.isValid) {
            setError(dobVal.error || "A valid Date of Birth (DD/MM/YYYY) is required.");
            return;
        }

        try {
            setLoading(true);
            const computedAge = calculateAge(dobVal.date);
            const payload = {
                ...form,
                dateOfBirth: dobVal.isoString,
                age: computedAge,
            };

            const res = await api.put(`/patients/${patient._id}`, payload);
            const updated = res.data?.data;
            onSuccess(res.data?.message || "Patient updated successfully.", updated);
            onClose();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to update patient.");
        } finally {
            setLoading(false);
        }
    };

    const field = (label, key, type = "text") => (
        <div>
            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1 uppercase tracking-wide">{label}</label>
            <input
                type={type}
                value={form[key]}
                onChange={(e) => setForm(f => ({ ...f, [key]: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
            />
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-xl shadow-2xl max-h-[90vh] flex flex-col">
                <div className="flex items-center justify-between p-5 border-b border-[#E8F5E9] dark:border-slate-700 flex-shrink-0">
                    <div>
                        <h2 className="text-lg font-bold text-[#1B4332] dark:text-slate-100 flex items-center gap-2">
                            Edit Patient
                            {fetchingLatest && <RefreshCw size={14} className="animate-spin text-[#2D6A4F]" />}
                        </h2>
                        <p className="text-sm text-[#40916C] dark:text-slate-400">{form.firstName || patient.firstName} {form.lastName || patient.lastName}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-xl hover:bg-[#E8F5E9] dark:hover:bg-slate-700 transition-colors">
                        <X size={18} className="text-[#2D6A4F] dark:text-slate-400" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5">
                    <div className="grid grid-cols-2 gap-4">
                        {field("First Name *", "firstName")}
                        {field("Last Name", "lastName")}
                        {field("Phone *", "phone")}
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1 uppercase tracking-wide">Date of Birth *</label>
                            <input
                                type="date"
                                max={new Date().toISOString().split("T")[0]}
                                value={form.dateOfBirth}
                                onChange={(e) => setForm(f => ({ ...f, dateOfBirth: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                            <p className="text-[11px] text-[#40916C] dark:text-slate-400 mt-0.5">
                                Format: DD/MM/YYYY {form.dateOfBirth && parseAndValidateDOB(form.dateOfBirth).formatted ? `(${parseAndValidateDOB(form.dateOfBirth).formatted}) • Calculated Age: ${calculateAge(form.dateOfBirth) !== null ? `${calculateAge(form.dateOfBirth)} yrs` : "Invalid date"}` : ""}
                            </p>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1 uppercase tracking-wide">Gender</label>
                            <select
                                value={form.gender}
                                onChange={(e) => setForm(f => ({ ...f, gender: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            >
                                <option value="">Select</option>
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-[#1B4332] dark:text-slate-300 mb-1 uppercase tracking-wide">Blood Group</label>
                            <select
                                value={form.bloodGroup}
                                onChange={(e) => setForm(f => ({ ...f, bloodGroup: e.target.value }))}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#D8F3DC] dark:border-slate-600 bg-white dark:bg-slate-700 text-[#1B4332] dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            >
                                <option value="">Select</option>
                                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(bg => (
                                    <option key={bg} value={bg}>{bg}</option>
                                ))}
                            </select>
                        </div>
                        {field("Emergency Contact", "emergencyContact")}
                        {field("Village / City", "village")}
                        <div className="col-span-2">
                            {field("Address", "address")}
                        </div>
                    </div>
                    {error && (
                        <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-900/20 rounded-xl px-4 py-2.5 mt-4">
                            <AlertTriangle size={14} />{error}
                        </div>
                    )}
                    <div className="flex gap-3 mt-5">
                        <button type="button" onClick={onClose} className="flex-1 py-2.5 border border-[#D8F3DC] dark:border-slate-600 text-[#1B4332] dark:text-slate-300 rounded-xl font-semibold text-sm hover:bg-[#F0FDF4] dark:hover:bg-slate-700 transition-all">
                            Cancel
                        </button>
                        <button type="submit" disabled={loading} className="flex-1 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-semibold text-sm transition-all disabled:opacity-60 flex items-center justify-center gap-2">
                            {loading ? <RefreshCw size={14} className="animate-spin" /> : null}
                            Save Changes
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ── Patient Care-History Card (Redesigned) ──────────────────────
function PatientCard({
    patient,
    onView,
    onHealthCard,
    onEdit,
    onDelete,
    onRequest,
    onEmergency,
    emergencyConfig,
    isConsented,
    role,
}) {
    // Only Hospital Manager, Health Worker, Super Admin can edit/delete
    const canEditDelete =
        role === "Hospital Manager" ||
        role === "Health Worker" ||
        role === "Super Admin";

    const emergencyEnabledForRole = Boolean(
        emergencyConfig?.enabled && emergencyConfig?.isCurrentRoleAuthorized
    );
    const alreadyEmergencyActive = Boolean(patient?.isEmergency);
    const emergencyDisabled = !emergencyEnabledForRole || alreadyEmergencyActive;
    const emergencyTooltip = !emergencyConfig?.enabled
        ? "Emergency access is disabled by Super Admin"
        : !emergencyConfig?.isCurrentRoleAuthorized
        ? `Emergency access is not authorised for ${role}`
        : alreadyEmergencyActive
        ? "Active emergency session is already open for this patient"
        : "Initiate restricted Emergency Break-Glass access";

    const ageDisplay = formatPatientAge(patient);
    const patientInitials = initials(patient);

    return (
        <div className="relative flex flex-col justify-between p-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#D8F3DC] dark:border-emerald-900/60 hover:border-[#2D6A4F] dark:hover:border-emerald-500 shadow-xs hover:shadow-md transition-all duration-200 group overflow-hidden">
            {/* Subtle top-right decorative accent */}
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#D8F3DC]/50 dark:from-emerald-950/40 via-transparent to-transparent pointer-events-none rounded-tr-2xl" />

            <div className="space-y-4 relative z-10">
                {/* Header: Avatar, Name, ID, Status */}
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                        {/* Dark green initials badge */}
                        <div className="w-12 h-12 rounded-2xl bg-[#2D6A4F] text-white flex items-center justify-center font-bold text-sm tracking-wider shrink-0 shadow-xs ring-2 ring-[#D8F3DC] dark:ring-emerald-900/80">
                            {patientInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                            <h3
                                className="font-bold text-[#1B4332] dark:text-emerald-50 text-base leading-snug truncate"
                                title={`${patient.firstName} ${patient.lastName}`}
                            >
                                {patient.firstName} {patient.lastName}
                            </h3>
                            <p className="text-xs font-mono font-semibold text-[#40916C] dark:text-emerald-400 mt-0.5 truncate tracking-wide">
                                {patient.medJarvisId || "ID Pending"}
                            </p>
                        </div>
                    </div>

                    {/* Status badge if present */}
                    {patient.status && (
                        <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 tracking-wide ${statusBadgeClass(
                                patient.status
                            )}`}
                        >
                            {patient.status}
                        </span>
                    )}
                </div>

                {/* Patient Information Pills (No Grey) */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {/* Age */}
                    <span
                        className="text-xs bg-[#E8F5E9] dark:bg-emerald-950/70 text-[#1B4332] dark:text-emerald-200 border border-[#D8F3DC] dark:border-emerald-900/80 px-2.5 py-1 rounded-xl font-medium"
                        title="Patient Age"
                    >
                        {ageDisplay}
                    </span>

                    {/* Gender */}
                    {patient.gender && (
                        <span
                            className="text-xs bg-[#E8F5E9] dark:bg-emerald-950/70 text-[#1B4332] dark:text-emerald-200 border border-[#D8F3DC] dark:border-emerald-900/80 px-2.5 py-1 rounded-xl font-medium"
                            title="Gender"
                        >
                            {patient.gender}
                        </span>
                    )}

                    {/* Blood Group with subtle distinct light-green treatment */}
                    {patient.bloodGroup && (
                        <span
                            className="text-xs bg-[#D8F3DC] dark:bg-emerald-900/60 text-[#1B4332] dark:text-emerald-100 border border-[#B7E4C7] dark:border-emerald-700 px-2.5 py-1 rounded-xl font-bold flex items-center gap-1"
                            title="Blood Group"
                        >
                            <span>🩸</span>
                            <span>{patient.bloodGroup}</span>
                        </span>
                    )}

                    {/* Consented pill if consented */}
                    {isConsented && (
                        <span className="text-xs bg-[#D8F3DC] dark:bg-emerald-900/60 text-[#2D6A4F] dark:text-emerald-300 border border-[#95D5B2] dark:border-emerald-700 px-2.5 py-1 rounded-xl font-semibold flex items-center gap-1">
                            <ShieldCheck size={12} className="text-[#2D6A4F] dark:text-emerald-400" />
                            Consented
                        </span>
                    )}
                </div>
            </div>

            {/* Bottom: Action Buttons — Request Access | Emergency | Health Card on one line */}
            <div className="pt-3.5 mt-4 border-t border-[#E8F5E9] dark:border-emerald-950/80 space-y-2 relative z-10">
                <div className="flex items-center gap-1.5 w-full min-w-0">
                    {/* 1. Request Access / View Patient */}
                    {isConsented ? (
                        <button
                            type="button"
                            onClick={() => onView(patient._id)}
                            className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-xl text-[11px] font-bold transition-all shadow-xs whitespace-nowrap cursor-pointer"
                            title="View Patient Care Record"
                        >
                            <Eye size={12} className="shrink-0" />
                            <span className="truncate">View Patient</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onRequest(patient)}
                            className="flex-1 min-w-0 inline-flex items-center justify-center gap-1 px-2 py-2 bg-[#E8F5E9] dark:bg-emerald-950/60 hover:bg-[#D8F3DC] dark:hover:bg-emerald-900/60 text-[#2D6A4F] dark:text-emerald-300 border border-[#B7E4C7] dark:border-emerald-800 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer"
                            title="Request Medical Data Access"
                        >
                            <Lock size={12} className="shrink-0" />
                            <span className="truncate">Request Access</span>
                        </button>
                    )}

                    {/* 2. Emergency (Strictly between Request Access & Health Card) */}
                    <button
                        type="button"
                        disabled={emergencyDisabled}
                        onClick={() => {
                            if (!emergencyDisabled) onEmergency?.(patient);
                        }}
                        title={emergencyTooltip}
                        className={`shrink-0 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap ${
                            emergencyDisabled
                                ? "bg-slate-200 text-slate-500 border border-slate-300 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700 cursor-not-allowed opacity-80"
                                : "bg-red-600 hover:bg-red-700 text-white shadow-xs cursor-pointer"
                        }`}
                    >
                        <AlertTriangle size={12} className="shrink-0" />
                        <span>Emergency</span>
                    </button>

                    {/* 3. Health Card Button */}
                    <button
                        type="button"
                        onClick={() => onHealthCard(patient._id)}
                        className="shrink-0 inline-flex items-center justify-center gap-1 px-2 py-2 bg-[#F0FDF4] dark:bg-emerald-950/40 hover:bg-[#D8F3DC] dark:hover:bg-emerald-900/50 text-[#2D6A4F] dark:text-emerald-300 border border-[#B7E4C7] dark:border-emerald-800 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer"
                        title="View & Download Digital Health Card"
                    >
                        <QrCode size={12} className="shrink-0" />
                        <span>Health Card</span>
                    </button>
                </div>

                {/* Edit & Delete Action Buttons (Hospital Manager / Health Worker / Super Admin) */}
                {canEditDelete && (
                    <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                            type="button"
                            onClick={() => onEdit(patient)}
                            title="Edit Patient Details"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#E8F5E9] dark:bg-emerald-950/60 hover:bg-[#D8F3DC] dark:hover:bg-emerald-900/70 text-[#2D6A4F] dark:text-emerald-300 border border-[#D8F3DC] dark:border-emerald-800 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
                        >
                            <Edit size={12} />
                            <span>Edit</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => onDelete(patient)}
                            title="Delete Patient"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
                        >
                            <Trash2 size={12} />
                            <span>Delete</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

// ── Single Universal Search Section (Redesigned) ─────────────────
function UniversalSearchSection({
    searchQuery,
    setSearchQuery,
    onExecuteSearch,
    searching,
    onClear,
}) {
    return (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-[#D8F3DC] dark:border-emerald-900/60 p-4 sm:p-5 shadow-xs transition-all">
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center w-full">
                {/* Search input field with embedded search icon and clear button */}
                <div className="relative flex-1">
                    <Search
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-[#2D6A4F] dark:text-emerald-400 pointer-events-none"
                    />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") onExecuteSearch();
                        }}
                        placeholder="Search patients by name or MedJarvis ID..."
                        className="w-full pl-11 pr-10 py-3 rounded-2xl border border-[#D8F3DC] dark:border-emerald-800/80 bg-[#F0FDF4]/50 dark:bg-slate-800 text-[#1B4332] dark:text-emerald-50 placeholder-[#52B788]/80 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] focus:bg-white dark:focus:bg-slate-800 transition-all"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={onClear}
                            title="Clear search"
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[#2D6A4F] hover:bg-[#D8F3DC] dark:hover:bg-emerald-950 transition-colors"
                        >
                            <X size={15} />
                        </button>
                    )}
                </div>

                {/* Fixed Search Button — ample width, zero clipping */}
                <button
                    type="button"
                    onClick={onExecuteSearch}
                    disabled={searching || !searchQuery.trim()}
                    className="px-7 py-3 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-sm shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {searching ? (
                        <RefreshCw size={16} className="animate-spin" />
                    ) : (
                        <Search size={16} />
                    )}
                    <span>Search</span>
                </button>
            </div>
        </div>
    );
}

// ── Main Page Component ──────────────────────────────────────────
export default function MyPatientsPage() {
    const navigate = useNavigate();
    const profile = getProfile();
    const role = profile.role || "Doctor";

    const [myPatients, setMyPatients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [searchingExternal, setSearchingExternal] = useState(false);
    const [externalPatient, setExternalPatient] = useState(null);
    const [externalNotFound, setExternalNotFound] = useState(false);

    const [requestTarget, setRequestTarget] = useState(null);
    const [emergencyTarget, setEmergencyTarget] = useState(null);
    const [emergencyConfig, setEmergencyConfig] = useState(null);
    const [editTarget, setEditTarget] = useState(null);
    const [toast, setToast] = useState(null);
    const [bulkOpen, setBulkOpen] = useState(false);

    const showToast = (msg, type = "success") => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3500);
    };

    const load = useCallback(async () => {
        try {
            setLoading(true);
            const [patientsRes, configRes] = await Promise.all([
                getMyPatients(),
                getEmergencyConfig().catch(() => ({ data: { data: { enabled: false, isCurrentRoleAuthorized: false } } })),
            ]);
            setMyPatients(patientsRes.data.data || []);
            if (configRes?.data?.data) {
                setEmergencyConfig(configRes.data.data);
            }
        } catch {
            showToast("Failed to load patients.", "error");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    // Build a set of patient IDs that currently have active consent
    const consentedIds = useMemo(() => {
        const s = new Set();
        myPatients.forEach((p) => {
            if (p.isConsented || p.hasActiveAccess) s.add(p._id.toString());
        });
        return s;
    }, [myPatients]);

    const isConsented = useCallback(
        (patientId) => {
            return consentedIds.has(patientId?.toString());
        },
        [consentedIds]
    );

    const [searchParams, setSearchParams] = useSearchParams();
    const statusParam = searchParams.get("status");

    // Universal filter across status, full name, first name, last name, phone, and MedJarvis ID
    const filtered = useMemo(() => {
        let list = myPatients;
        if (statusParam) {
            const sp = statusParam.toLowerCase();
            list = list.filter((p) => {
                if (sp === "active") return p.status !== "Discharged";
                return (p.status || "").toLowerCase() === sp;
            });
        }
        const q = search.toLowerCase().trim();
        if (!q) return list;
        return list.filter((p) => {
            const fullName = `${p.firstName || ""} ${p.lastName || ""}`.toLowerCase();
            const fName = (p.firstName || "").toLowerCase();
            const lName = (p.lastName || "").toLowerCase();
            const id = (p.medJarvisId || "").toLowerCase();
            const phone = (p.phone || "").toLowerCase();

            return (
                fullName.includes(q) ||
                fName.includes(q) ||
                lName.includes(q) ||
                id.includes(q) ||
                phone.includes(q)
            );
        });
    }, [myPatients, search, statusParam]);

    // Universal search execution (local filter + external lookup fallback)
    const handleExecuteSearch = async () => {
        const q = search.trim();
        if (!q) return;

        // If local matches already exist in care history, clear external flags
        if (filtered.length > 0) {
            setExternalPatient(null);
            setExternalNotFound(false);
            return;
        }

        // If no local match, probe server by ID in case it is an unregistered patient in this provider's scope
        try {
            setSearchingExternal(true);
            setExternalNotFound(false);
            setExternalPatient(null);

            const res = await api.get(`/patients/scan/${encodeURIComponent(q)}`);
            const patientData = res.data?.data;
            if (patientData) {
                setExternalPatient(patientData);
            } else {
                setExternalNotFound(true);
            }
        } catch {
            setExternalNotFound(true);
        } finally {
            setSearchingExternal(false);
        }
    };

    const handleClearSearch = () => {
        setSearch("");
        setExternalPatient(null);
        setExternalNotFound(false);
    };

    const handleDelete = async (patient) => {
        if (
            !window.confirm(
                `Are you sure you want to delete patient ${patient.firstName} ${patient.lastName}?\n\nThis action cannot be undone.`
            )
        ) {
            return false;
        }
        try {
            await api.delete(`/patients/${patient._id}`);
            showToast("Patient deleted successfully.");
            if (externalPatient?._id === patient._id) {
                setExternalPatient(null);
            }
            load();
            return true;
        } catch (err) {
            showToast(
                err.response?.data?.message || "Failed to delete patient.",
                "error"
            );
            return false;
        }
    };

    return (
        <div className="w-full max-w-7xl mx-auto space-y-6 pb-12 px-2 sm:px-4">
            {/* Toast Notifications */}
            {toast && (
                <div
                    className={`fixed top-4 right-4 z-50 px-5 py-3 rounded-2xl shadow-2xl text-sm font-medium flex items-center gap-2 ${
                        toast.type === "error"
                            ? "bg-red-600 text-white"
                            : "bg-[#2D6A4F] text-white"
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

            {/* Page Header (Preserved) */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#D8F3DC] dark:bg-emerald-950 flex items-center justify-center shadow-sm">
                        <Users size={22} className="text-[#2D6A4F] dark:text-emerald-400" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-[#1B4332] dark:text-slate-100">
                            My Patients
                        </h1>
                        <p className="text-sm text-[#40916C] dark:text-slate-400">
                            Manage your registered patients and their medical records.
                        </p>
                    </div>
                </div>

                {/* Top Action Buttons (Preserved) */}
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={load}
                        disabled={loading}
                        className="flex items-center gap-2 px-4 py-2.5 border border-[#2D6A4F] text-[#2D6A4F] dark:border-emerald-500 dark:text-emerald-400 hover:bg-[#D8F3DC] dark:hover:bg-emerald-950 rounded-xl text-sm font-semibold transition-all disabled:opacity-60"
                    >
                        <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
                        Refresh
                    </button>

                    <button
                        type="button"
                        onClick={() => setBulkOpen(true)}
                        className="flex items-center gap-2 px-4 py-2.5 border border-[#2D6A4F] bg-[#E5F6EA] text-[#1B4332] dark:bg-emerald-950 dark:border-emerald-700 dark:text-emerald-300 hover:bg-[#D8F3DC] dark:hover:bg-emerald-900 rounded-xl text-sm font-semibold transition-all"
                    >
                        <Upload size={15} />
                        Patient Bulk Import
                    </button>

                    <button
                        type="button"
                        onClick={() => navigate("/register-patient")}
                        className="flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold transition-all shadow-sm"
                    >
                        <UserPlus size={15} />
                        + Register Patient
                    </button>
                </div>
            </div>

            {/* UNIFIED SINGLE UNIVERSAL SEARCH SECTION */}
            <UniversalSearchSection
                searchQuery={search}
                setSearchQuery={(val) => {
                    setSearch(val);
                    if (!val.trim()) {
                        setExternalPatient(null);
                        setExternalNotFound(false);
                    }
                }}
                onExecuteSearch={handleExecuteSearch}
                searching={searchingExternal}
                onClear={handleClearSearch}
            />

            {/* STATUS FILTER BADGE (when navigated from dashboard metric cards) */}
            {statusParam && (
                <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#FAF7F2] dark:bg-slate-900 border border-[#E8E0D5] dark:border-slate-800 rounded-xl w-fit text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Filter:</span>
                    <span className="font-bold text-[#2D6A4F] dark:text-emerald-400 uppercase tracking-wider">{statusParam}</span>
                    <button
                        type="button"
                        onClick={() => {
                            const newParams = new URLSearchParams(searchParams);
                            newParams.delete("status");
                            setSearchParams(newParams);
                        }}
                        className="ml-1 p-0.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-red-600 transition cursor-pointer"
                        title="Clear filter"
                    >
                        <X size={13} />
                    </button>
                </div>
            )}

            {/* EXTERNAL PATIENT FOUND (Discovered via MedJarvis ID Outside Care History) */}
            {externalPatient && (
                <div className="space-y-3 p-5 rounded-3xl bg-[#F0FDF4] dark:bg-slate-900 border border-[#95D5B2] dark:border-emerald-800 shadow-xs animate-in fade-in">
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-[#1B4332] dark:text-emerald-200 flex items-center gap-2">
                            <ShieldCheck size={16} className="text-[#2D6A4F] dark:text-emerald-400" />
                            <span>Patient Found via MedJarvis ID (Outside your current care history)</span>
                        </p>
                        <button
                            type="button"
                            onClick={() => setExternalPatient(null)}
                            className="text-xs text-[#2D6A4F] hover:text-[#1B4332] dark:text-emerald-300 font-bold hover:underline"
                        >
                            Dismiss
                        </button>
                    </div>
                    <div className="max-w-md">
                        <PatientCard
                            patient={externalPatient}
                            isConsented={isConsented(externalPatient._id) || role === "Super Admin"}
                            role={role}
                            emergencyConfig={emergencyConfig}
                            onView={(id) => navigate(`/patient-summary/${id}`)}
                            onHealthCard={(id) => navigate(`/health-card/${id}`)}
                            onEdit={(patient) => setEditTarget(patient)}
                            onDelete={handleDelete}
                            onRequest={setRequestTarget}
                            onEmergency={setEmergencyTarget}
                        />
                    </div>
                </div>
            )}

            {/* PATIENT LISTING AREA */}
            {loading ? (
                <div className="flex justify-center py-16">
                    <RefreshCw size={28} className="animate-spin text-[#2D6A4F]" />
                </div>
            ) : filtered.length === 0 && !search && !externalPatient ? (
                <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-[#D8F3DC] dark:border-emerald-900/60 shadow-xs">
                    <div className="w-16 h-16 rounded-2xl bg-[#D8F3DC] dark:bg-emerald-950 flex items-center justify-center mx-auto mb-4 text-[#2D6A4F] dark:text-emerald-400">
                        <Users size={32} />
                    </div>
                    <p className="text-[#1B4332] dark:text-emerald-100 font-bold text-lg">
                        No patient care records found
                    </p>
                    <p className="text-xs text-[#40916C] dark:text-emerald-400 mt-1">
                        Use the search bar above to look up patients or register a new patient.
                    </p>
                </div>
            ) : filtered.length === 0 && !externalPatient ? (
                <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-[#D8F3DC] dark:border-emerald-900/60 shadow-xs">
                    <div className="w-14 h-14 rounded-2xl bg-[#D8F3DC] dark:bg-emerald-950 flex items-center justify-center mx-auto mb-4 text-[#2D6A4F] dark:text-emerald-400">
                        <Search size={24} />
                    </div>
                    <p className="text-[#1B4332] dark:text-emerald-100 font-bold text-base">
                        No matching patients found
                    </p>
                    <p className="text-xs text-[#40916C] dark:text-emerald-400 mt-1 max-w-md mx-auto">
                        No patient matching &ldquo;{search}&rdquo; in your care history. Press Search or Enter to look up across the entire registry.
                    </p>
                    {externalNotFound && (
                        <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-2">
                            No patient record found in database with that exact ID.
                        </p>
                    )}
                    <button
                        type="button"
                        onClick={handleClearSearch}
                        className="mt-4 px-4 py-2 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#2D6A4F] text-xs font-bold transition-all"
                    >
                        Clear Search
                    </button>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Patient Count Presentation */}
                    <div className="flex items-center justify-between text-xs font-semibold text-[#40916C] dark:text-emerald-300 px-1">
                        <p>
                            Showing{" "}
                            <span className="font-bold text-[#1B4332] dark:text-emerald-100 text-sm">
                                {filtered.length}
                            </span>{" "}
                            patient{filtered.length !== 1 ? "s" : ""} in care history
                            {search.trim() ? (
                                <span className="ml-1 text-[#2D6A4F] dark:text-emerald-400 font-normal">
                                    (matching &ldquo;{search.trim()}&rdquo;)
                                </span>
                            ) : null}
                        </p>

                        {search.trim() && (
                            <button
                                type="button"
                                onClick={handleClearSearch}
                                className="text-xs text-[#2D6A4F] hover:text-[#1B4332] dark:text-emerald-400 underline font-bold"
                            >
                                Clear Search
                            </button>
                        )}
                    </div>

                    {/* DYNAMIC RESPONSIVE GRID (Large Desktop: 3 | Medium Desktop: 2 | Mobile: 1) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {filtered.map((p) => (
                            <PatientCard
                                key={p._id}
                                patient={p}
                                isConsented={p.isConsented ?? p.hasActiveAccess ?? false}
                                role={role}
                                emergencyConfig={emergencyConfig}
                                onView={(id) => navigate(`/patient-summary/${id}`)}
                                onHealthCard={(id) => navigate(`/health-card/${id}`)}
                                onEdit={(patient) => setEditTarget(patient)}
                                onDelete={handleDelete}
                                onRequest={setRequestTarget}
                                onEmergency={setEmergencyTarget}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* Request Access Modal */}
            {requestTarget && (
                <RequestAccessModal
                    patientId={requestTarget._id}
                    patientName={`${requestTarget.firstName} ${requestTarget.lastName}`}
                    onClose={() => setRequestTarget(null)}
                    onSuccess={(msg) => {
                        showToast(msg);
                        load();
                    }}
                />
            )}

            {/* Emergency Break-Glass Confirmation Modal */}
            {emergencyTarget && (
                <EmergencyBreakGlassModal
                    patient={emergencyTarget}
                    emergencyConfig={emergencyConfig}
                    onClose={() => setEmergencyTarget(null)}
                    onGranted={(data, pId) => {
                        showToast("Emergency break-glass access granted. Patient notified.");
                        navigate(`/patient-summary/${pId}`);
                    }}
                />
            )}

            {/* Edit Patient Modal */}
            {editTarget && (
                <EditPatientModal
                    patient={editTarget}
                    onClose={() => setEditTarget(null)}
                    onSuccess={(msg, updatedPatient) => {
                        showToast(msg);
                        if (updatedPatient) {
                            setMyPatients((prev) =>
                                prev.map((p) =>
                                    p._id === updatedPatient._id ? { ...p, ...updatedPatient } : p
                                )
                            );
                        }
                        load();
                    }}
                />
            )}

            {/* Bulk Import Modal */}
            <BulkImportModal
                open={bulkOpen}
                onClose={() => setBulkOpen(false)}
                onSuccess={() => {
                    setBulkOpen(false);
                    load();
                }}
                defaultEntity="Patients"
                patientOnly={true}
            />
        </div>
    );
}
