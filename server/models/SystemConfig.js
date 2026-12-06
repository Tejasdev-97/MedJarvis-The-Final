import mongoose from "mongoose";

export const EMERGENCY_CATEGORY_DEFS = [
    {
        id: "PATIENT_IDENTITY",
        label: "Patient Identity & Basic Details",
        description: "Full name, MedJarvis ID, age, gender, and village",
    },
    {
        id: "BLOOD_GROUP",
        label: "Blood Group",
        description: "Recorded ABO / Rh blood group",
    },
    {
        id: "ALLERGIES",
        label: "Allergies",
        description: "Recorded drug and environmental allergies",
    },
    {
        id: "CURRENT_MEDICATIONS",
        label: "Current Medications",
        description: "Active medications and recent prescription medicines",
    },
    {
        id: "MEDICAL_CONDITIONS",
        label: "Existing Medical Conditions",
        description: "Chronic conditions, clinical status, and medical history notes",
    },
    {
        id: "RECENT_VITALS",
        label: "Recent Vital Signs",
        description: "Latest heart rate, SpO2, and temperature readings",
    },
    {
        id: "EMERGENCY_CONTACTS",
        label: "Emergency Contacts",
        description: "Registered emergency contact phone number",
    },
    {
        id: "RECENT_HISTORY",
        label: "Recent Medical History",
        description: "Recent clinical timeline events and visit summaries",
    },
];

export const VALID_EMERGENCY_CATEGORIES = EMERGENCY_CATEGORY_DEFS.map((c) => c.id);

export const DEFAULT_EMERGENCY_CATEGORIES = [
    "PATIENT_IDENTITY",
    "BLOOD_GROUP",
    "ALLERGIES",
    "CURRENT_MEDICATIONS",
    "MEDICAL_CONDITIONS",
    "RECENT_VITALS",
    "EMERGENCY_CONTACTS",
];

export const ELIGIBLE_EMERGENCY_ROLES = [
    "Doctor",
    "Health Worker",
    "Ambulance Staff",
    "Hospital Manager",
];

export const VALID_EMERGENCY_DURATIONS_MINUTES = [15, 30, 60, 120, 240, 360];

const systemConfigSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            unique: true,
            default: "emergency_access_policy",
        },

        emergencyPolicy: {
            enabled: {
                type: Boolean,
                default: true,
            },
            allowedRoles: {
                type: [String],
                enum: ELIGIBLE_EMERGENCY_ROLES,
                default: ["Doctor"],
            },
            durationMinutes: {
                type: Number,
                enum: VALID_EMERGENCY_DURATIONS_MINUTES,
                default: 60,
            },
            allowedCategories: {
                type: [String],
                enum: VALID_EMERGENCY_CATEGORIES,
                default: DEFAULT_EMERGENCY_CATEGORIES,
            },
            auditSettings: {
                logSuccess: { type: Boolean, default: true },
                logDenied: { type: Boolean, default: true },
                logConfigChanges: { type: Boolean, default: true },
                requireDetailedReason: { type: Boolean, default: true },
            },
            notificationSettings: {
                notifyPatientInApp: { type: Boolean, default: true },
                notifyEmergencyContact: { type: Boolean, default: false },
            },
            policyVersion: {
                type: Number,
                default: 1,
            },
            updatedBy: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Profile",
                default: null,
            },
            updatedByName: {
                type: String,
                default: "System Default",
            },
        },
    },
    {
        timestamps: true,
    }
);

export async function getOrCreateEmergencyPolicy() {
    const Model = mongoose.model("SystemConfig");
    let doc = await Model.findOne({ key: "emergency_access_policy" });
    if (!doc) {
        doc = await Model.create({
            key: "emergency_access_policy",
            emergencyPolicy: {
                enabled: true,
                allowedRoles: ["Doctor"],
                durationMinutes: 60,
                allowedCategories: DEFAULT_EMERGENCY_CATEGORIES,
                auditSettings: {
                    logSuccess: true,
                    logDenied: true,
                    logConfigChanges: true,
                    requireDetailedReason: true,
                },
                notificationSettings: {
                    notifyPatientInApp: true,
                    notifyEmergencyContact: false,
                },
                policyVersion: 1,
                updatedByName: "System Default",
            },
        });
    }
    return doc;
}

export default mongoose.model("SystemConfig", systemConfigSchema);

