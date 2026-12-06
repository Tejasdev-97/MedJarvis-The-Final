import mongoose from "mongoose";
import { calculateAge } from "../utils/dateUtils.js";

const patientSchema = new mongoose.Schema(
    {
        medJarvisId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        firstName: {
            type: String,
            required: true,
            trim: true,
        },

        lastName: {
            type: String,
            required: true,
            trim: true,
        },

        age: {
            type: Number,
            required: false,
            get: function () {
                if (this.dateOfBirth) {
                    const computed = calculateAge(this.dateOfBirth);
                    if (computed !== null && !isNaN(computed)) return computed;
                }
                return null;
            },
        },

        gender: {
            type: String,
            enum: ["Male", "Female", "Other"],
            required: true,
        },

        bloodGroup: {
            type: String,
            required: true,
        },

        phone: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },

        emergencyContact: {
            type: String,
            required: true,
        },

        photo: {
            type: String,
            default: "",
        },

        dateOfBirth: {
            type: Date,
        },

        aadhaarNumber: {
            type: String,
            default: "",
        },

        district: {
            type: String,
            default: "",
        },

        state: {
            type: String,
            default: "Karnataka",
        },

        pincode: {
            type: String,
            default: "",
        },

        village: {
            type: String,
            required: true,
        },

        address: {
            type: String,
            required: true,
        },

        allergies: {
            type: [String],
            default: [],
        },

        medicalHistory: {
            type: [String],
            default: [],
        },

        medications: {
            type: [String],
            default: [],
        },

        aiSummary: {
            type: String,
            default: "",
        },

        aiSummaryGeneratedAt: {
            type: Date,
            default: null,
        },

        aiSummaryModel: {
            type: String,
            default: "",
        },

        healthCardVersion: {
            type: Number,
            default: 1,
        },

        wearableAssigned: {
            type: Boolean,
            default: false,
        },

        isDeleted: {
            type: Boolean,
            default: false,
        },

        deletedAt: {
            type: Date,
            default: null,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            required: true,
        },

        createdSource: {
            type: String,
            enum: ["MANUAL", "BULK_IMPORT"],
            default: "MANUAL",
        },

        bulkImportId: {
            type: String,
            default: null,
        },

        importedAt: {
            type: Date,
            default: null,
        },

        importedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        status: {
            type: String,
            enum: ["Healthy", "Observation", "Critical"],
            default: "Healthy",
        },
    },
    {
        timestamps: true,
        toJSON: { getters: true, virtuals: true },
        toObject: { getters: true, virtuals: true },
    }
);

patientSchema.pre("save", function (next) {
    if (this.dateOfBirth) {
        this.age = calculateAge(this.dateOfBirth);
    } else {
        this.age = null;
    }
    next();
});

export default mongoose.model("Patient", patientSchema);