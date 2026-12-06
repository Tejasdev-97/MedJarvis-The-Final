import mongoose from "mongoose";

const patientNotificationSchema = new mongoose.Schema(
    {
        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Patient",
            required: true,
            index: true,
        },

        type: {
            type: String,
            enum: ["EMERGENCY_ACCESS"],
            default: "EMERGENCY_ACCESS",
        },

        title: {
            type: String,
            default: "Emergency Access Alert",
        },

        message: {
            type: String,
            default: "Emergency access to your medical records was used.",
        },

        accessedByProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        accessedByName: {
            type: String,
            required: true,
        },

        accessedByRole: {
            type: String,
            required: true,
        },

        facility: {
            type: String,
            default: "",
        },

        emergencyReason: {
            type: String,
            required: true,
        },

        categoriesShared: {
            type: [String],
            default: [],
        },

        durationMinutes: {
            type: Number,
            default: 60,
        },

        accessGrantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AccessGrant",
            default: null,
        },

        grantExpiresAt: {
            type: Date,
            default: null,
        },

        // Patient explicitly acknowledged/read the alert; false until acknowledged
        isRead: {
            type: Boolean,
            default: false,
            index: true,
        },

        acknowledgedAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

patientNotificationSchema.index({ patient: 1, createdAt: -1 });
patientNotificationSchema.index({ patient: 1, isRead: 1 });

export default mongoose.model("PatientNotification", patientNotificationSchema);

