import { useState, useEffect } from "react";
import { Building2, X, AlertCircle, CheckCircle2, Search } from "lucide-react";
import api from "../../services/api";

export default function CreateHospitalManagerModal({ open, onClose, onSuccess }) {
    const [phone, setPhone] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [selectedHospitalId, setSelectedHospitalId] = useState("");
    const [hospitals, setHospitals] = useState([]);
    const [loadingHospitals, setLoadingHospitals] = useState(false);
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [searchHospital, setSearchHospital] = useState("");

    useEffect(() => {
        if (open) {
            setPhone("");
            setDisplayName("");
            setSelectedHospitalId("");
            setErrorMsg("");
            setSearchHospital("");
            fetchHospitals();
        }
    }, [open]);

    const fetchHospitals = async () => {
        try {
            setLoadingHospitals(true);
            const res = await api.get("/hospitals");
            setHospitals(res.data?.data || []);
        } catch (err) {
            console.error("Failed to load hospitals for manager creation:", err);
            setErrorMsg("Failed to load hospital directory.");
        } finally {
            setLoadingHospitals(false);
        }
    };

    if (!open) return null;

    const selectedHospital = hospitals.find((h) => h._id === selectedHospitalId);

    const filteredHospitals = hospitals.filter((h) => {
        const q = searchHospital.toLowerCase().trim();
        return (
            !q ||
            h.name?.toLowerCase().includes(q) ||
            h.hospitalCode?.toLowerCase().includes(q) ||
            h.hospitalId?.toLowerCase().includes(q) ||
            h.district?.toLowerCase().includes(q)
        );
    });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMsg("");

        if (!phone.trim() || !/^[0-9]{10}$/.test(phone.trim())) {
            setErrorMsg("Please enter a valid 10-digit phone number.");
            return;
        }

        if (!displayName.trim()) {
            setErrorMsg("Display name is required.");
            return;
        }

        if (!selectedHospitalId) {
            setErrorMsg("Please select a target hospital.");
            return;
        }

        setSaving(true);
        try {
            await api.post("/auth/create-hospital-manager", {
                phone: phone.trim(),
                displayName: displayName.trim(),
                hospitalId: selectedHospitalId,
            });

            onSuccess();
            onClose();
        } catch (err) {
            setErrorMsg(err.response?.data?.message || "Failed to create Hospital Manager profile.");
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
                            <Building2 size={20} className="text-[#2D6A4F] dark:text-emerald-400" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                                Create Hospital Manager
                            </h2>
                            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                                Super Admin · Dedicated Hospital Manager Profile Creation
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
                    {/* Fixed Role Indicator */}
                    <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl p-3 flex items-center justify-between text-xs">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300">Assigned Role:</span>
                        <span className="px-2.5 py-1 rounded-full bg-[#2D6A4F] text-white font-black">
                            Hospital Manager
                        </span>
                    </div>

                    {/* Phone Number */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Phone Number <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="tel"
                            maxLength={10}
                            placeholder="e.g. 9876543210"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required
                        />
                    </div>

                    {/* Display Name */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Full / Display Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Dr. Rajesh Kumar"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required
                        />
                    </div>

                    {/* Searchable Hospital Dropdown */}
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 mb-1 uppercase tracking-wider">
                            Assigned Hospital <span className="text-red-500">*</span>
                        </label>
                        <select
                            value={selectedHospitalId}
                            onChange={(e) => setSelectedHospitalId(e.target.value)}
                            className="w-full border border-gray-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                            required
                        >
                            <option value="">— Select Hospital —</option>
                            {filteredHospitals.map((h) => (
                                <option key={h._id} value={h._id}>
                                    {h.name} ({h.hospitalCode} · {h.hospitalId})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Selected Hospital Live Badge Preview */}
                    {selectedHospital && (
                        <div className="bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#E8E0D5] dark:border-slate-700 rounded-xl p-3.5 space-y-1 text-xs">
                            <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                                {selectedHospital.name}
                            </p>
                            <div className="flex flex-wrap gap-2 text-gray-600 dark:text-slate-300 pt-1">
                                <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300 px-2 py-0.5 rounded font-mono font-bold">
                                    Code: {selectedHospital.hospitalCode}
                                </span>
                                <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 px-2 py-0.5 rounded font-mono font-bold">
                                    Public ID: {selectedHospital.hospitalId}
                                </span>
                            </div>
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
                            disabled={saving || loadingHospitals}
                            className="px-6 py-2.5 rounded-xl bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-60 transition"
                        >
                            {saving ? "Creating..." : "Create Manager Profile"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
