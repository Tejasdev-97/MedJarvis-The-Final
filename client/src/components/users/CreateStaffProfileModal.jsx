import { useState, useEffect } from "react";
import { Users, X, AlertCircle } from "lucide-react";
import api from "../../services/api";

const STAFF_ROLES = [
    { value: "Doctor", label: "Doctor", loginRequired: true },
    { value: "Health Worker", label: "Health Worker", loginRequired: true },
    { value: "Ambulance Staff", label: "Ambulance Staff", loginRequired: true },
    { value: "Supporting Staff", label: "Supporting Staff (Non-login personnel)", loginRequired: false },
];

export default function CreateStaffProfileModal({ open, onClose, onSuccess }) {
    const [role, setRole] = useState("Doctor");
    const [displayName, setDisplayName] = useState("");
    const [phone, setPhone] = useState("");
    const [designation, setDesignation] = useState("");
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        if (open) {
            setRole("Doctor");
            setDisplayName("");
            setPhone("");
            setDesignation("");
            setErrorMsg("");
        }
    }, [open]);

    if (!open) return null;

    const isSupporting = role === "Supporting Staff";

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg("");

        if (!displayName.trim()) {
            setErrorMsg("Full / Display Name is required.");
            return;
        }

        if (!isSupporting) {
            if (!phone.trim() || !/^[0-9]{10}$/.test(phone.trim())) {
                setErrorMsg("A valid 10-digit phone number is required for login-enabled profiles.");
                return;
            }
        }

        setSaving(true);
        try {
            await api.post("/auth/create-staff-profile", {
                role,
                displayName: displayName.trim(),
                phone: phone.trim(),
                designation: designation.trim(),
            });

            onSuccess();
            onClose();
        } catch (err) {
            setErrorMsg(err.response?.data?.message || "Failed to create staff profile.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-lg shadow-2xl border border-gray-200 dark:border-slate-800 overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-gray-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#D8F3DC] dark:bg-emerald-900/40 flex items-center justify-center">
                            <Users size={20} className="text-[#2D6A4F] dark:text-emerald-400" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                                Create Staff Profile
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                                Hospital Manager · Add Staff to Assigned Hospital
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {/* Category Selector */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Staff Category / Role <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={role}
                            onChange={(e) => setRole(e.target.value)}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required
                        >
                            {STAFF_ROLES.map((r) => (
                                <option key={r.value} value={r.value}>
                                    {r.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Supporting Staff non-login notice */}
                    {isSupporting && (
                        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-800 dark:text-amber-300">
                            ℹ️ <strong>Supporting Staff</strong> is a personnel record. It will not receive a PIN, JWT, or login account.
                        </div>
                    )}

                    {/* Display Name */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Full / Display Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Dr. Ananya Sen / Nurse Suresh"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required
                        />
                    </div>

                    {/* Phone Number (Required for Doctors/HW/Amb, optional for Supporting) */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Contact Phone {!isSupporting && <span className="text-red-500">*</span>}
                        </label>
                        <input
                            type="tel"
                            maxLength={10}
                            placeholder="e.g. 9876543210"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required={!isSupporting}
                        />
                    </div>

                    {/* Designation (Supporting Staff only) */}
                    {isSupporting && (
                        <div>
                            <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                                Designation / Position
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Senior Nurse, Ward Clerk, Lab Technician"
                                value={designation}
                                onChange={(e) => setDesignation(e.target.value)}
                                className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            />
                        </div>
                    )}

                    {errorMsg && (
                        <div className="flex items-center gap-2 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-700 rounded-xl px-4 py-3 text-sm font-semibold">
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex justify-end gap-3 pt-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 rounded-xl border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-300 text-sm font-bold hover:bg-gray-50 dark:hover:bg-slate-800 transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-60 transition"
                        >
                            {saving ? "Creating..." : "Create Staff Profile"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
