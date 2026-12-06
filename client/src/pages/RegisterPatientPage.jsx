import { useState } from "react";
import { CheckCircle, UserPlus, Loader2 } from "lucide-react";
import api from "../services/api";
import FormInput from "../components/forms/FormInput";
import { parseAndValidateDOB, calculateAge } from "../utils/dateUtils";
import { normalizePhone } from "../utils/patientValidationUtils";

const initialForm = {
    phone: "",
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    gender: "",
    bloodGroup: "",
    village: "",
    address: "",
    emergencyContact: "",
};

export default function RegisterPatientPage() {
    const [form, setForm] = useState(initialForm);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    function updateField(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    async function registerPatient(e) {
        e.preventDefault();

        setError("");
        setSuccess("");

        // Frontend validation — matches backend required fields
        if (!form.firstName.trim()) {
            setError("First name is required.");
            return;
        }

        if (!form.lastName.trim()) {
            setError("Last name is required.");
            return;
        }

        const phoneNorm = normalizePhone(form.phone);
        if (!phoneNorm.isValid) {
            setError(phoneNorm.error || "A valid 10-digit phone number is required.");
            return;
        }

        const dobVal = parseAndValidateDOB(form.dateOfBirth);
        if (!dobVal.isValid) {
            setError(dobVal.error || "A valid Date of Birth (DD/MM/YYYY) is required.");
            return;
        }

        if (!form.gender) {
            setError("Gender is required.");
            return;
        }

        if (!form.bloodGroup) {
            setError("Blood group is required.");
            return;
        }

        const emergencyNorm = normalizePhone(form.emergencyContact);
        if (!emergencyNorm.isValid) {
            setError(`Emergency contact: ${emergencyNorm.error || "A valid 10-digit phone number is required."}`);
            return;
        }

        if (!form.village.trim()) {
            setError("Village is required.");
            return;
        }

        if (!form.address.trim()) {
            setError("Address is required.");
            return;
        }

        try {
            setLoading(true);

            const calculatedAge = calculateAge(dobVal.date);

            const res = await api.post(
                "/patients",
                {
                    ...form,
                    firstName: form.firstName.trim(),
                    lastName: form.lastName.trim(),
                    phone: phoneNorm.normalized,
                    village: form.village.trim(),
                    address: form.address.trim(),
                    emergencyContact: emergencyNorm.normalized,
                    dateOfBirth: dobVal.isoString,
                    age: calculatedAge,
                }
            );

            setSuccess(
                res.data?.message ||
                "Patient registered successfully."
            );

            setForm(initialForm);
        } catch (err) {
            console.error(
                "Register patient error:",
                err
            );

            setError(
                err.response?.data?.message ||
                "Unable to register patient."
            );
        } finally {
            setLoading(false);
        }
    }

    // Helper: required field label
    const req = (label) => (
        <span>
            {label}{" "}
            <span className="text-red-500 font-bold" aria-label="required">*</span>
        </span>
    );

    return (
        <div className="max-w-4xl mx-auto">

            <div className="mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#D8F3DC] dark:bg-emerald-950 flex items-center justify-center">
                        <UserPlus
                            size={22}
                            className="text-[#2D6A4F] dark:text-emerald-400"
                        />
                    </div>

                    <div>
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                            Register Patient
                        </h1>

                        <p className="text-[#4A4A4A] dark:text-slate-400 mt-1">
                            Create a new MedJarvis patient profile.{" "}
                            <span className="text-red-500 font-semibold">*</span>{" "}
                            <span className="text-sm">Required fields</span>
                        </p>
                    </div>
                </div>
            </div>

            {error && (
                <div className="mb-5 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded-xl px-4 py-3">
                    {error}
                </div>
            )}

            {success && (
                <div className="mb-5 bg-green-50 dark:bg-green-950/50 border border-green-200 dark:border-green-900 text-green-700 dark:text-green-300 rounded-xl px-4 py-3 flex items-start gap-3">
                    <CheckCircle
                        size={20}
                        className="mt-0.5 shrink-0"
                    />
                    <span>{success}</span>
                </div>
            )}

            <form
                onSubmit={registerPatient}
                className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-[#E8E0D5] dark:border-slate-800 p-6 md:p-8 text-slate-900 dark:text-slate-100"
            >

                <div className="grid md:grid-cols-2 gap-5">

                    <FormInput
                        label={req("First Name")}
                        value={form.firstName}
                        onChange={(e) =>
                            updateField(
                                "firstName",
                                e.target.value
                            )
                        }
                    />

                    <FormInput
                        label={req("Last Name")}
                        value={form.lastName}
                        onChange={(e) =>
                            updateField(
                                "lastName",
                                e.target.value
                            )
                        }
                    />

                    <FormInput
                        label={req("Phone Number")}
                        value={form.phone}
                        onChange={(e) =>
                            updateField(
                                "phone",
                                e.target.value
                            )
                        }
                    />

                    {/* Date of Birth — required */}
                    <div>
                        <label className="block mb-2 font-medium text-slate-700 dark:text-slate-200">
                            {req("Date of Birth")}
                        </label>
                        <input
                            type="date"
                            max={new Date().toISOString().split("T")[0]}
                            value={form.dateOfBirth}
                            onChange={(e) =>
                                updateField(
                                    "dateOfBirth",
                                    e.target.value
                                )
                            }
                            className="border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl w-full p-3 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Display format: DD/MM/YYYY {form.dateOfBirth && parseAndValidateDOB(form.dateOfBirth).formatted ? `(${parseAndValidateDOB(form.dateOfBirth).formatted}) • Calculated Age: ${calculateAge(form.dateOfBirth) !== null ? `${calculateAge(form.dateOfBirth)} yrs` : "Invalid date"}` : ""}
                        </p>
                    </div>

                    {/* Gender — required, use select */}
                    <div>
                        <label className="block mb-2 font-medium text-slate-700 dark:text-slate-200">
                            {req("Gender")}
                        </label>
                        <select
                            value={form.gender}
                            onChange={(e) =>
                                updateField("gender", e.target.value)
                            }
                            className="border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl w-full p-3 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                        >
                            <option value="">Select gender</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                        </select>
                    </div>

                    {/* Blood Group — required, use select */}
                    <div>
                        <label className="block mb-2 font-medium text-slate-700 dark:text-slate-200">
                            {req("Blood Group")}
                        </label>
                        <select
                            value={form.bloodGroup}
                            onChange={(e) =>
                                updateField("bloodGroup", e.target.value)
                            }
                            className="border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl w-full p-3 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F]"
                        >
                            <option value="">Select blood group</option>
                            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(g => (
                                <option key={g} value={g}>{g}</option>
                            ))}
                        </select>
                    </div>

                    <FormInput
                        label={req("Emergency Contact")}
                        value={form.emergencyContact}
                        onChange={(e) =>
                            updateField(
                                "emergencyContact",
                                e.target.value
                            )
                        }
                    />

                    <FormInput
                        label={req("Village")}
                        value={form.village}
                        onChange={(e) =>
                            updateField(
                                "village",
                                e.target.value
                            )
                        }
                    />

                </div>

                {/* Address — full width, required */}
                <div className="mt-5">
                    <label className="block mb-2 font-medium text-slate-700 dark:text-slate-200">
                        {req("Address")}
                    </label>
                    <textarea
                        value={form.address}
                        onChange={(e) => updateField("address", e.target.value)}
                        rows={3}
                        className="border border-[#E8E0D5] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl w-full p-3 focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] resize-none"
                        placeholder="Full residential address"
                    />
                </div>

                <div className="mt-8 flex justify-end">

                    <button
                        type="submit"
                        disabled={loading}
                        className="bg-[#2D6A4F] hover:bg-[#1B4332] dark:bg-emerald-600 dark:hover:bg-emerald-500 font-bold text-white px-7 py-3 rounded-xl flex items-center gap-2 transition disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        {loading ? (
                            <>
                                <Loader2
                                    size={19}
                                    className="animate-spin"
                                />
                                Registering...
                            </>
                        ) : (
                            <>
                                <UserPlus size={19} />
                                Register Patient
                            </>
                        )}
                    </button>

                </div>

            </form>

        </div>
    );
}