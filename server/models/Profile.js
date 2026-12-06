import mongoose from "mongoose";

const profileSchema = new mongoose.Schema(
    {
        account: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        role: {
            type: String,
            enum: [
                "Super Admin",
                "Hospital Manager",
                "Doctor",
                "Health Worker",
                "Ambulance Staff",
                "Patient",
            ],
            required: true,
        },

        displayName: {
            type: String,
            required: true,
            trim: true,
        },

        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Patient",
            default: null,
        },

        employeeId: {
            type: String,
            default: "",
            trim: true,
        },

        hospital: {
            type: String,
            default: "",
            trim: true,
        },

        hospitalRef: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Hospital",
            default: null,
        },

        photo: {
            type: String,
            default: "",
        },

        isDefault: {
            type: Boolean,
            default: false,
        },

        profileStatus: {
            type: String,
            enum: ["Active", "Inactive"],
            default: "Active",
        },

        // Per-profile notification persistence (Super Admin notifications)
        dismissedNotificationIds: {
            type: [String],
            default: [],
        },

        readNotificationIds: {
            type: [String],
            default: [],
        },
    },
    {
        timestamps: true,
    }
);

// Compound index to enforce unique profile per account + role + hospitalRef
profileSchema.index(
    { account: 1, role: 1, hospitalRef: 1 },
    {
        unique: true,
        partialFilterExpression: { hospitalRef: { $type: "objectId" } },
    }
);

export default mongoose.model("Profile", profileSchema);