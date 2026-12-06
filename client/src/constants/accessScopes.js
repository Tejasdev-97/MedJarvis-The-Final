export const ALL_SCOPES = [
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

export const SCOPE_LABELS = {
    ...Object.fromEntries(ALL_SCOPES.map(({ value, label }) => [value, label])),
    EMERGENCY_BASIC: "Emergency Basic Info",
    ALL: "All Data",
};

export const DEFAULT_DOCTOR_REQUEST_SCOPES = [
    "PROFILE",
    "MEDICAL_HISTORY",
    "PRESCRIPTIONS",
];

