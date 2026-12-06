import mongoose from "mongoose";
import generateCounterId from "../utils/generateCounterId.js";

const hospitalSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },

        hospitalCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true,
            validate: {
                validator: function (v) {
                    return /^[A-Z][A-Z0-9]{3}$/.test(v);
                },
                message: (props) => `${props.value} is not a valid Hospital Code. Format: 1 uppercase letter followed by 3 alphanumeric uppercase characters (e.g. MDH1).`,
            },
        },

        hospitalId: {
            type: String,
            unique: true,
            trim: true,
        },

        type: {
            type: String,
            enum: [
                "Government Hospital",
                "Community Health Centre",
                "Primary Health Centre",
                "Private Hospital",
                "Clinic",
                "Other",
            ],
            default: "Government Hospital",
        },

        district: {
            type: String,
            default: "",
            trim: true,
        },

        state: {
            type: String,
            default: "Karnataka",
            trim: true,
        },

        pincode: {
            type: String,
            default: "",
            trim: true,
        },

        address: {
            type: String,
            default: "",
            trim: true,
        },

        phone: {
            type: String,
            default: "",
            trim: true,
        },

        email: {
            type: String,
            default: "",
            trim: true,
        },

        // Array of Hospital Manager profiles assigned to this hospital
        managedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Profile",
            },
        ],

        status: {
            type: String,
            enum: ["Active", "Inactive"],
            default: "Active",
        },

        // ============================================================
        // LOCATION (optional — no default; null until explicitly set)
        // ============================================================
        location: {
            type: {
                type: String,
                enum: ["Point"],
            },
            coordinates: {
                type: [Number], // [longitude, latitude]
            },
        },

        // Ambulance entrance coordinates (optional)
        ambulanceEntrance: {
            latitude: { type: Number, default: null },
            longitude: { type: Number, default: null },
        },

        // Location verification status
        isLocationVerified: {
            type: Boolean,
            default: false,
        },

        locationVerifiedAt: {
            type: Date,
            default: null,
        },

        locationVerifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        // Audit fields
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Sparse 2dsphere index — sparse so existing docs without location don't fail
hospitalSchema.index({ location: "2dsphere" }, { sparse: true });

// Auto-generate stable hospitalId before save if not already set
hospitalSchema.pre("validate", async function (next) {
    if (this.hospitalCode) {
        this.hospitalCode = this.hospitalCode.toUpperCase().trim();
    }
    if (!this.hospitalId && this.hospitalCode) {
        try {
            const candidateId = await generateCounterId({
                scope: `HOSPITAL_${this.hospitalCode}`,
                prefix: `HOSP-KA-${this.hospitalCode}`,
                minDigits: 3,
            });
            this.hospitalId = candidateId;
        } catch (err) {
            return next(err);
        }
    }
    next();
});

export default mongoose.model("Hospital", hospitalSchema);
