import mongoose from "mongoose";

const monitoringSessionSchema = new mongoose.Schema(
    {
        band: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Band",
            required: true,
        },

        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Patient",
            required: true,
        },

        mode: {
            type: String,
            enum: ["spot", "continuous"],
            required: true,
        },

        status: {
            type: String,
            enum: ["active", "completed", "stopped"],
            default: "active",
        },

        startedAt: {
            type: Date,
            default: Date.now,
        },

        endedAt: {
            type: Date,
            default: null,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        lastLocation: {
            latitude: { type: Number, default: null },
            longitude: { type: Number, default: null },
            accuracyMeters: { type: Number, default: null },
            capturedAt: { type: Date, default: null },
            source: { type: String, default: "" },
            locationStatus: {
                type: String,
                enum: ["FRESH_ACCURATE", "FRESH_APPROXIMATE", "STALE_LAST_KNOWN", "UNAVAILABLE"],
                default: "UNAVAILABLE",
            },
        },
    },
    { timestamps: true }
);

monitoringSessionSchema.index(
    { band: 1 },
    { unique: true, partialFilterExpression: { status: "active" } }
);

export default mongoose.model(
    "MonitoringSession",
    monitoringSessionSchema
);