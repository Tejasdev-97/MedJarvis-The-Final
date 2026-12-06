import crypto from "crypto";
import path from "path";
import fs from "fs";
import mongoose from "mongoose";
import sharp from "sharp";
import ExternalRecord from "../models/ExternalRecord.js";
import AccessGrant from "../models/AccessGrant.js";
import Profile from "../models/Profile.js";
import createAuditLog from "../utils/createAuditLog.js";
import { getGridFSBucket } from "../utils/gridfs.js";
import { validateMagicBytes } from "../middleware/uploadMiddleware.js";

// ============================================================
// EXTERNAL RECORDS CONTROLLER — MONGODB GRIDFS ARCHITECTURE
//
// Dual-store model:
//   - Metadata stored in MongoDB `ExternalRecord` collection
//   - Original PDF & image binary streams stored in MongoDB
//     GridFS bucket (`externalRecordsBucket`)
//   - Preview thumbnails stored separately in GridFS to ensure
//     the original document is never modified or compressed
//   - True permanent deletion: strictly patient-only authorization
//     with a recoverable two-phase state transition
// ============================================================

// ── helpers ───────────────────────────────────────────────────

async function resolvePatientId(profileId) {
    const profile = await Profile.findById(profileId).select("patient").lean();
    return profile?.patient ?? null;
}

/**
 * Checks if the provider has an active, valid grant covering this specific record.
 * Re-validates grant status, expiration, revocation, and scope on EVERY request.
 */
async function findValidGrantForRecord(providerProfileId, record) {
    const now = new Date();
    const grant = await AccessGrant.findOne({
        provider: providerProfileId,
        patient: record.patient,
        status: "ACTIVE", // Strictly ACTIVE only. Break-glass emergency grants cannot authorize External Records.
        scopes: "EXTERNAL_RECORDS",
        externalRecordIds: record._id,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }).lean();
    return grant;
}

/**
 * Uploads a Buffer to GridFS bucket and returns the generated ObjectId.
 */
function uploadBufferToGridFS(bucket, buffer, filename, contentType, metadata = {}) {
    return new Promise((resolve, reject) => {
        const uploadStream = bucket.openUploadStream(filename, {
            contentType,
            metadata,
        });

        uploadStream.on("error", (err) => reject(err));
        uploadStream.on("finish", () => resolve(uploadStream.id));

        uploadStream.end(buffer);
    });
}

/**
 * Safely deletes a file from GridFS by its ObjectId.
 * Silently catches "FileNotFound" errors to ensure idempotency.
 */
async function safeDeleteGridFSFile(bucket, fileId) {
    if (!fileId) return;
    try {
        await bucket.delete(new mongoose.Types.ObjectId(fileId));
    } catch (err) {
        if (!err.message?.includes("FileNotFound") && !err.message?.includes("not found")) {
            console.warn(`GridFS delete warning for fileId ${fileId}:`, err.message);
        }
    }
}

// ──────────────────────────────────────────────────────────────
// ADD EXTERNAL RECORD  (Upload to GridFS + Metadata)
// ──────────────────────────────────────────────────────────────
export const addExternalRecord = async (req, res) => {
    let uploadedGridFsId = null;
    let uploadedThumbnailId = null;
    const bucket = getGridFSBucket();

    try {
        let patientId;

        if (req.user.role === "Patient") {
            patientId = await resolvePatientId(req.user.profileId);
            if (!patientId) {
                return res.status(404).json({
                    success: false,
                    message: "Patient profile not linked.",
                });
            }
        } else {
            patientId = req.body.patientId;
            if (!patientId) {
                return res.status(400).json({
                    success: false,
                    message: "patientId is required.",
                });
            }
        }

        const {
            title,
            recordType,
            recordDate,
            summary,
            facilityName,
            facilityType,
            facilityLocation,
            attendingProvider,
        } = req.body;

        if (!title || !recordType || !recordDate || !facilityName) {
            return res.status(400).json({
                success: false,
                message: "title, recordType, recordDate, and facilityName are required.",
            });
        }

        // Handle uploaded document file
        const docFile =
            req.files?.document?.[0] || req.file || null;

        if (!docFile || !docFile.buffer) {
            return res.status(400).json({
                success: false,
                message: "A document file (PDF, JPG, PNG) is required.",
            });
        }

        // Validate magic bytes against claimed MIME type
        const magicCheck = validateMagicBytes(docFile.buffer, docFile.mimetype);
        if (!magicCheck.valid) {
            return res.status(400).json({
                success: false,
                message: `File validation failed: ${magicCheck.error}`,
            });
        }

        // Calculate SHA-256 checksum of the original uncompressed binary
        const fileChecksum = crypto
            .createHash("sha256")
            .update(docFile.buffer)
            .digest("hex");

        const ext = path.extname(docFile.originalname).toLowerCase();
        const randomHex = crypto.randomBytes(12).toString("hex");
        const safeGridFsFilename = `${Date.now()}_${randomHex}${ext}`;

        // 1. Upload original binary into GridFS
        uploadedGridFsId = await uploadBufferToGridFS(
            bucket,
            docFile.buffer,
            safeGridFsFilename,
            docFile.mimetype,
            {
                originalFileName: docFile.originalname,
                patientId: patientId.toString(),
                uploadedBy: req.user.profileId.toString(),
                fileChecksum,
                fileSize: docFile.size,
            }
        );

        // 2. Generate and store separate preview thumbnail
        let thumbnailStatus = "NONE";
        const thumbFile = req.files?.thumbnail?.[0];

        try {
            if (thumbFile && thumbFile.buffer) {
                // Client-provided thumbnail (e.g. PDF first page rendered via client canvas)
                const thumbMagic = validateMagicBytes(thumbFile.buffer, thumbFile.mimetype);
                if (thumbMagic.valid) {
                    uploadedThumbnailId = await uploadBufferToGridFS(
                        bucket,
                        thumbFile.buffer,
                        `thumb_${safeGridFsFilename}.jpg`,
                        "image/jpeg",
                        {
                            parentGridFsFileId: uploadedGridFsId.toString(),
                            patientId: patientId.toString(),
                        }
                    );
                    thumbnailStatus = "READY";
                }
            } else if (docFile.mimetype.startsWith("image/")) {
                // Generate thumbnail for image uploads using sharp
                const thumbBuffer = await sharp(docFile.buffer)
                    .resize({ width: 360, withoutEnlargement: true })
                    .jpeg({ quality: 80 })
                    .toBuffer();

                uploadedThumbnailId = await uploadBufferToGridFS(
                    bucket,
                    thumbBuffer,
                    `thumb_${safeGridFsFilename}.jpg`,
                    "image/jpeg",
                    {
                        parentGridFsFileId: uploadedGridFsId.toString(),
                        patientId: patientId.toString(),
                    }
                );
                thumbnailStatus = "READY";
            }
        } catch (thumbErr) {
            console.warn("Thumbnail generation non-fatal error:", thumbErr.message);
            thumbnailStatus = "FAILED";
        }

        // 3. Create ExternalRecord metadata entry
        const record = await ExternalRecord.create({
            patient: patientId,
            title: title.trim(),
            recordType,
            recordDate,
            summary: summary?.trim() || "",
            facilityName: facilityName.trim(),
            facilityType: facilityType || "OTHER",
            facilityLocation: facilityLocation || "",
            attendingProvider: attendingProvider || "",
            // GridFS storage references
            gridFsFileId: uploadedGridFsId,
            fileChecksum,
            thumbnailGridFsFileId: uploadedThumbnailId,
            thumbnailStatus,
            originalFileName: docFile.originalname,
            fileSize: docFile.size,
            documentMimeType: docFile.mimetype,
            deletionStatus: "ACTIVE",
            isDeleted: false,
            importedBy: req.user.profileId,
            importSource: "DOCUMENT_UPLOAD",
            consentGrantId: req.accessGrant?._id || null,
        });

        await createAuditLog({
            user: req.user.accountId,
            patient: patientId,
            action: `ADD_EXTERNAL_RECORD: ${title}`,
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "VIEW_EXTERNAL_RECORD",
            accessGrantId: req.accessGrant?._id || null,
            dataCategories: ["EXTERNAL_RECORDS"],
            details: `Stored in GridFS (${uploadedGridFsId}) with SHA-256: ${fileChecksum.slice(0, 16)}...`,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.status(201).json({
            success: true,
            message: "External record and document securely stored in MongoDB GridFS.",
            data: record,
        });
    } catch (error) {
        // Rollback GridFS orphan files if metadata creation failed
        if (uploadedGridFsId) await safeDeleteGridFSFile(bucket, uploadedGridFsId);
        if (uploadedThumbnailId) await safeDeleteGridFSFile(bucket, uploadedThumbnailId);

        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET PATIENT EXTERNAL RECORDS  (Newest to oldest)
// ──────────────────────────────────────────────────────────────
export const getExternalRecords = async (req, res) => {
    try {
        let patientId;

        if (req.user.role === "Patient") {
            patientId = await resolvePatientId(req.user.profileId);
        } else {
            patientId = req.params.patientId;
        }

        if (!patientId) {
            return res.status(400).json({ success: false, message: "Patient not found." });
        }

        const { recordType, search, page = 1, limit = 50 } = req.query;

        const query = {
            patient: patientId,
            isDeleted: false,
            deletionStatus: { $ne: "DELETING" },
        };

        if (recordType) query.recordType = recordType;

        if (search) {
            const q = search.trim();
            query.$or = [
                { title: new RegExp(q, "i") },
                { facilityName: new RegExp(q, "i") },
            ];
        }

        // Doctor / Staff access: strictly enforce document-level allowlist
        if (req.user.role !== "Patient") {
            const allowedIds = req.accessGrant?.externalRecordIds ?? [];
            if (!allowedIds.length) {
                return res.json({
                    success: true,
                    data: [],
                    pagination: { page: 1, limit: parseInt(limit), total: 0, pages: 0 },
                });
            }
            query._id = { $in: allowedIds };
        }

        // Descending recordDate: newest records first, secondary createdAt descending
        const records = await ExternalRecord.find(query)
            .populate("importedBy", "displayName role")
            .populate("verifiedBy", "displayName role")
            .sort({ recordDate: -1, createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(parseInt(limit))
            .lean();

        const total = await ExternalRecord.countDocuments(query);

        await createAuditLog({
            user: req.user.accountId,
            patient: patientId,
            action: "VIEW_EXTERNAL_RECORDS",
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "VIEW_EXTERNAL_RECORD",
            accessGrantId: req.accessGrant?._id || null,
            dataCategories: ["EXTERNAL_RECORDS"],
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.json({
            success: true,
            data: records,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// GET SINGLE EXTERNAL RECORD
// ──────────────────────────────────────────────────────────────
export const getExternalRecord = async (req, res) => {
    try {
        const record = await ExternalRecord.findById(req.params.id)
            .populate("importedBy", "displayName role")
            .populate("verifiedBy", "displayName role")
            .lean();

        if (!record || record.isDeleted || record.deletionStatus === "DELETING") {
            return res.status(404).json({ success: false, message: "Record not found." });
        }

        if (req.user.role === "Patient") {
            const patientId = await resolvePatientId(req.user.profileId);
            if (!patientId || record.patient.toString() !== patientId.toString()) {
                return res.status(403).json({ success: false, message: "Access denied." });
            }
        } else {
            const grant = await findValidGrantForRecord(req.user.profileId, record);
            if (!grant) {
                return res.status(403).json({
                    success: false,
                    message: "No active access grant covering this record.",
                });
            }
        }

        res.json({ success: true, data: record });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// ──────────────────────────────────────────────────────────────
// PREVIEW EXTERNAL RECORD  (Authenticated GridFS binary stream)
//
// Streams the exact, unmodified original binary file from
// MongoDB GridFS. The original document is never resized,
// converted, or overwritten.
// ──────────────────────────────────────────────────────────────
export const previewExternalRecord = async (req, res) => {
    try {
        const record = await ExternalRecord.findById(req.params.id).lean();

        if (!record || record.isDeleted || record.deletionStatus === "DELETING") {
            return res.status(404).json({
                success: false,
                message: "Record not found or has been deleted.",
            });
        }

        let isDoctor = false;
        if (req.user.role === "Patient") {
            const patientId = await resolvePatientId(req.user.profileId);
            if (!patientId || record.patient.toString() !== patientId.toString()) {
                return res.status(403).json({ success: false, message: "Access denied." });
            }
        } else {
            const grant = await findValidGrantForRecord(req.user.profileId, record);
            if (!grant) {
                return res.status(403).json({
                    success: false,
                    message: "No active access grant covering this record.",
                });
            }
            isDoctor = true;
        }

        const bucket = getGridFSBucket();

        // Audit log preview
        await createAuditLog({
            user: req.user.accountId,
            patient: record.patient,
            action: `PREVIEW_EXTERNAL_RECORD: ${record.title}`,
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "VIEW_EXTERNAL_RECORD",
            dataCategories: ["EXTERNAL_RECORDS"],
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        const mime = record.documentMimeType || "application/octet-stream";
        const filename = record.originalFileName || "document";

        res.setHeader("Content-Type", mime);
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${encodeURIComponent(filename)}"`
        );
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        res.setHeader("Pragma", "no-cache");

        if (isDoctor) {
            const providerProfile = await Profile.findById(req.user.profileId)
                .select("displayName")
                .lean();
            res.setHeader("X-MedJarvis-Watermark", "true");
            res.setHeader("X-Watermark-Doctor", providerProfile?.displayName || "Doctor");
        }

        // Stream from GridFS if gridFsFileId exists
        if (record.gridFsFileId) {
            const downloadStream = bucket.openDownloadStream(
                new mongoose.Types.ObjectId(record.gridFsFileId)
            );

            downloadStream.on("error", () => {
                if (!res.headersSent) {
                    res.status(404).json({
                        success: false,
                        message: "File not found in GridFS storage.",
                    });
                }
            });

            return downloadStream.pipe(res);
        }

        // Fallback for legacy records stored on disk
        if (record.filePath && fs.existsSync(record.filePath)) {
            return fs.createReadStream(record.filePath).pipe(res);
        }

        return res.status(404).json({
            success: false,
            message: "No document binary associated with this record.",
        });
    } catch (error) {
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: error.message });
        }
    }
};

// ──────────────────────────────────────────────────────────────
// THUMBNAIL PREVIEW  (Authenticated GridFS thumbnail stream)
//
// Performs the IDENTICAL patient ownership and document-specific
// AccessGrant validation as the original-document preview endpoint.
// ──────────────────────────────────────────────────────────────
export const thumbnailExternalRecord = async (req, res) => {
    try {
        const record = await ExternalRecord.findById(req.params.id)
            .select("patient isDeleted deletionStatus gridFsFileId thumbnailGridFsFileId documentMimeType")
            .lean();

        if (!record || record.isDeleted || record.deletionStatus === "DELETING") {
            return res.status(404).json({
                success: false,
                message: "Record not found or has been deleted.",
            });
        }

        // Check permissions (strictly identical to preview)
        if (req.user.role === "Patient") {
            const patientId = await resolvePatientId(req.user.profileId);
            if (!patientId || record.patient.toString() !== patientId.toString()) {
                return res.status(403).json({ success: false, message: "Access denied." });
            }
        } else {
            const grant = await findValidGrantForRecord(req.user.profileId, record);
            if (!grant) {
                return res.status(403).json({ success: false, message: "Access denied." });
            }
        }

        const bucket = getGridFSBucket();
        const targetId = record.thumbnailGridFsFileId || (record.documentMimeType?.startsWith("image/") ? record.gridFsFileId : null);

        if (!targetId) {
            return res.status(404).json({ success: false, message: "No thumbnail available." });
        }

        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=86400"); // 1 day client cache for thumbnails

        const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(targetId));
        stream.on("error", () => {
            if (!res.headersSent) {
                res.status(404).json({ success: false, message: "Thumbnail not found." });
            }
        });
        stream.pipe(res);
    } catch (error) {
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: error.message });
        }
    }
};

// ──────────────────────────────────────────────────────────────
// PERMANENT DELETION  (Recoverable Two-Phase MongoDB + GridFS Deletion)
//
// Strictly restricted to the authenticated owning Patient.
// Super Admin, Doctors, Health Workers, Hospital Managers, and
// Ambulance Staff are rejected.
//
// Recovery architecture:
//   Phase 1: Mark record deletionStatus = "DELETING" & isDeleted = true.
//            Immediately prevents any new preview or thumbnail retrieval.
//   Phase 2: Safely remove binary files from GridFS.
//   Phase 3: Delete ExternalRecord metadata document.
//   Retry/Reconciliation: Idempotent repeat attempts complete any
//            interrupted deletions safely.
// ──────────────────────────────────────────────────────────────
export const deleteExternalRecord = async (req, res) => {
    try {
        // Enforce: ONLY authenticated Patient role may delete
        if (req.user.role !== "Patient") {
            return res.status(403).json({
                success: false,
                message: "Only the owning patient can delete this medical record.",
            });
        }

        const record = await ExternalRecord.findById(req.params.id);

        if (!record) {
            return res.status(404).json({
                success: false,
                message: "Record not found.",
            });
        }

        // Enforce ownership: patient must own this record
        const patientId = await resolvePatientId(req.user.profileId);
        if (!patientId || record.patient.toString() !== patientId.toString()) {
            return res.status(403).json({
                success: false,
                message: "You can only delete your own medical records.",
            });
        }

        const bucket = getGridFSBucket();

        // Phase 1: Lock the record in DELETING state to block concurrent access
        record.deletionStatus = "DELETING";
        record.isDeleted = true;
        await record.save();

        // Phase 2: Safely delete binary files from GridFS
        if (record.gridFsFileId) {
            await safeDeleteGridFSFile(bucket, record.gridFsFileId);
            record.gridFsFileId = null;
        }

        if (record.thumbnailGridFsFileId) {
            await safeDeleteGridFSFile(bucket, record.thumbnailGridFsFileId);
            record.thumbnailGridFsFileId = null;
        }

        if (record.filePath && fs.existsSync(record.filePath)) {
            try {
                fs.unlinkSync(record.filePath);
            } catch (fsErr) {
                console.warn("Legacy file deletion note:", fsErr.message);
            }
            record.filePath = "";
        }

        // Phase 3: Remove the metadata document from MongoDB
        await ExternalRecord.findByIdAndDelete(record._id);

        // Phase 4: Record audit log (without retaining document content)
        await createAuditLog({
            user: req.user.accountId,
            patient: record.patient,
            action: `PERMANENT_DELETE_EXTERNAL_RECORD: ${record.title}`,
            profile: req.user.profileId,
            role: req.user.role,
            actionCategory: "VIEW_EXTERNAL_RECORD",
            details: `Permanently deleted record ${record._id} and its associated GridFS binary files.`,
            result: "SUCCESS",
            ipAddress: req.ip || "",
        });

        res.json({
            success: true,
            message: "Medical record and stored files permanently deleted from MongoDB.",
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * Reconciliation helper: cleans up any records stuck in "DELETING"
 * state if a server crash occurred during deletion.
 */
export const reconcileIncompleteDeletions = async () => {
    try {
        const bucket = getGridFSBucket();
        const stuckRecords = await ExternalRecord.find({ deletionStatus: "DELETING" });
        for (const r of stuckRecords) {
            if (r.gridFsFileId) await safeDeleteGridFSFile(bucket, r.gridFsFileId);
            if (r.thumbnailGridFsFileId) await safeDeleteGridFSFile(bucket, r.thumbnailGridFsFileId);
            if (r.filePath && fs.existsSync(r.filePath)) {
                try { fs.unlinkSync(r.filePath); } catch {}
            }
            await ExternalRecord.findByIdAndDelete(r._id);
        }
        if (stuckRecords.length > 0) {
            console.log(`[Reconciliation] Cleaned up ${stuckRecords.length} interrupted deletion(s).`);
        }
    } catch (err) {
        console.warn("[Reconciliation] Warning:", err.message);
    }
};

// ──────────────────────────────────────────────────────────────
// VERIFY RECORD  (Doctor / Hospital Manager / Super Admin)
// ──────────────────────────────────────────────────────────────
export const verifyExternalRecord = async (req, res) => {
    try {
        const { verificationNote } = req.body;

        const record = await ExternalRecord.findByIdAndUpdate(
            req.params.id,
            {
                isVerified: true,
                verifiedBy: req.user.profileId,
                verifiedAt: new Date(),
                verificationNote: verificationNote || "",
            },
            { new: true }
        );

        if (!record) {
            return res.status(404).json({ success: false, message: "Record not found." });
        }

        res.json({ success: true, message: "Record verified.", data: record });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
