import mongoose from "mongoose";

// ============================================================
// EXTERNAL HEALTH RECORD
//
// Stores health records imported from external facilities:
// hospitals, laboratories, pharmacies, vaccination centres,
// other healthcare providers.
//
// Architecture:
//   - Metadata stored in this collection (ExternalRecord)
//   - Binary PDF / image files stored securely in MongoDB GridFS
//     via "externalRecordsBucket"
//   - gridFsFileId links metadata to binary content
//   - thumbnailGridFsFileId links to separate preview thumbnail
// ============================================================

const externalRecordSchema = new mongoose.Schema(
    {
        // ── Patient ───────────────────────────────────────────
        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Patient",
            required: true,
            index: true,
        },

        // ── Record metadata ───────────────────────────────────
        title: {
            type: String,
            required: true,
            trim: true,
        },

        recordType: {
            type: String,
            enum: [
                "LAB_REPORT",
                "HOSPITAL_DISCHARGE",
                "PRESCRIPTION",
                "VACCINATION",
                "RADIOLOGY",
                "PATHOLOGY",
                "REFERRAL",
                "CONSULTATION",
                "OTHER",
            ],
            required: true,
        },

        recordDate: {
            type: Date,
            required: true,
        },

        summary: {
            type: String,
            default: "",
        },

        // ── Source / Provenance ───────────────────────────────
        facilityName: {
            type: String,
            required: true,
            trim: true,
        },

        facilityType: {
            type: String,
            enum: [
                "GOVERNMENT_HOSPITAL",
                "PRIVATE_HOSPITAL",
                "PHC",
                "LABORATORY",
                "PHARMACY",
                "VACCINATION_CENTRE",
                "CLINIC",
                "OTHER",
            ],
            default: "OTHER",
        },

        facilityLocation: {
            type: String,
            default: "",
        },

        attendingProvider: {
            type: String,
            default: "",
        },

        // ── MongoDB GridFS Binary Storage ─────────────────────
        // gridFsFileId: ObjectId referencing file in externalRecordsBucket.files
        gridFsFileId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
            index: true,
        },

        // SHA-256 checksum of original file for data integrity verification
        fileChecksum: {
            type: String,
            default: "",
        },

        // Thumbnail stored separately in GridFS for quick library previews
        thumbnailGridFsFileId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },

        thumbnailStatus: {
            type: String,
            enum: ["PENDING", "READY", "FAILED", "NONE"],
            default: "NONE",
        },

        // Original file attributes
        originalFileName: {
            type: String,
            default: "",
        },

        fileSize: {
            type: Number,
            default: 0,
        },

        documentMimeType: {
            type: String,
            default: "",
        },

        // ── Backward compatibility fields ─────────────────────
        // Retained for migration of older local files
        filePath: {
            type: String,
            default: "",
        },

        documentUrl: {
            type: String,
            default: "",
        },

        // ── Import context ────────────────────────────────────
        importedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        importedAt: {
            type: Date,
            default: Date.now,
        },

        importSource: {
            type: String,
            enum: [
                "MANUAL_ENTRY",
                "DOCUMENT_UPLOAD",
                "QR_SCAN",
                "BULK_IMPORT",
            ],
            default: "MANUAL_ENTRY",
        },

        // ── Verification ──────────────────────────────────────
        isVerified: {
            type: Boolean,
            default: false,
        },

        verifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Profile",
            default: null,
        },

        verifiedAt: {
            type: Date,
            default: null,
        },

        verificationNote: {
            type: String,
            default: "",
        },

        // ── Consent context ───────────────────────────────────
        consentGrantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AccessGrant",
            default: null,
        },

        // ── Soft delete flag & deletion lifecycle ──────────
        isDeleted: {
            type: Boolean,
            default: false,
        },

        deletionStatus: {
            type: String,
            enum: ["ACTIVE", "DELETING"],
            default: "ACTIVE",
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

// Indexes for fast retrieval and sorting (newest first)
externalRecordSchema.index({ patient: 1, recordDate: -1, createdAt: -1 });
externalRecordSchema.index({ patient: 1, recordType: 1, recordDate: -1 });

export default mongoose.model("ExternalRecord", externalRecordSchema);
