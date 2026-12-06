import fs from "fs";
import path from "path";
import crypto from "crypto";
import dotenv from "dotenv";
import mongoose from "mongoose";
import sharp from "sharp";
import connectDB from "../config/db.js";
import { fileURLToPath } from "url";
import ExternalRecord from "../models/ExternalRecord.js";
import { getGridFSBucket } from "../utils/gridfs.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

function uploadStreamPromise(bucket, buffer, filename, contentType, metadata) {
    return new Promise((resolve, reject) => {
        const stream = bucket.openUploadStream(filename, {
            contentType,
            metadata,
        });
        stream.on("error", (err) => reject(err));
        stream.on("finish", () => resolve(stream.id));
        stream.end(buffer);
    });
}

async function migrate() {
    console.log("==================================================");
    console.log("MedJarvis External Records -> MongoDB GridFS Migration");
    console.log("==================================================");

    await connectDB();
    const bucket = getGridFSBucket();

    // Query records with filePath and no gridFsFileId yet
    const query = {
        $or: [
            { gridFsFileId: null },
            { gridFsFileId: { $exists: false } },
        ],
        filePath: { $exists: true, $ne: "" },
    };

    const candidates = await ExternalRecord.find(query);
    console.log(`\nFound ${candidates.length} candidate record(s) to inspect for GridFS migration.\n`);

    const report = {
        totalInspected: candidates.length,
        successfullyMigrated: 0,
        missingLocalFiles: 0,
        failedMigrations: 0,
        alreadyMigrated: 0,
        recordsRequiringAttention: [],
    };

    for (const record of candidates) {
        console.log(`Processing Record [${record._id}] - "${record.title}"`);

        // Check if already has a valid GridFS file ID
        if (record.gridFsFileId) {
            console.log(`  -> Already migrated. Skipping.`);
            report.alreadyMigrated++;
            continue;
        }

        // Verify local file exists
        if (!fs.existsSync(record.filePath)) {
            console.warn(`  [!] Missing local file on disk: ${record.filePath}`);
            report.missingLocalFiles++;
            report.recordsRequiringAttention.push({
                recordId: record._id.toString(),
                title: record.title,
                reason: `File not found at: ${record.filePath}`,
            });
            continue;
        }

        try {
            const fileBuffer = fs.readFileSync(record.filePath);
            const fileSize = fileBuffer.length;

            // SHA-256 checksum
            const fileChecksum = crypto
                .createHash("sha256")
                .update(fileBuffer)
                .digest("hex");

            const ext = path.extname(record.filePath).toLowerCase();
            const safeGridFsFilename = `migrated_${record._id}${ext}`;
            const mime = record.documentMimeType || (ext === ".pdf" ? "application/pdf" : "image/jpeg");

            // Upload original uncompressed binary to GridFS
            const gridFsFileId = await uploadStreamPromise(
                bucket,
                fileBuffer,
                safeGridFsFilename,
                mime,
                {
                    originalFileName: record.originalFileName || path.basename(record.filePath),
                    patientId: record.patient.toString(),
                    fileChecksum,
                    fileSize,
                    migratedFrom: record.filePath,
                    migratedAt: new Date(),
                }
            );

            // Generate thumbnail if image
            let thumbnailGridFsFileId = null;
            let thumbnailStatus = "NONE";

            if (mime.startsWith("image/")) {
                try {
                    const thumbBuffer = await sharp(fileBuffer)
                        .resize({ width: 360, withoutEnlargement: true })
                        .jpeg({ quality: 80 })
                        .toBuffer();

                    thumbnailGridFsFileId = await uploadStreamPromise(
                        bucket,
                        thumbBuffer,
                        `thumb_${safeGridFsFilename}.jpg`,
                        "image/jpeg",
                        {
                            parentGridFsFileId: gridFsFileId.toString(),
                            patientId: record.patient.toString(),
                        }
                    );
                    thumbnailStatus = "READY";
                } catch (thumbErr) {
                    console.warn(`  [-] Thumbnail generation failed: ${thumbErr.message}`);
                    thumbnailStatus = "FAILED";
                }
            }

            // Update ExternalRecord metadata
            record.gridFsFileId = gridFsFileId;
            record.fileChecksum = fileChecksum;
            record.fileSize = fileSize;
            record.thumbnailGridFsFileId = thumbnailGridFsFileId;
            record.thumbnailStatus = thumbnailStatus;
            await record.save();

            console.log(`  -> Successfully migrated to GridFS: ${gridFsFileId}`);
            report.successfullyMigrated++;
        } catch (err) {
            console.error(`  [x] Migration failed for ${record._id}:`, err.message);
            report.failedMigrations++;
            report.recordsRequiringAttention.push({
                recordId: record._id.toString(),
                title: record.title,
                reason: err.message,
            });
        }
    }

    console.log("\n==================================================");
    console.log("Migration Report Summary");
    console.log("==================================================");
    console.log(`Total Candidates Inspected : ${report.totalInspected}`);
    console.log(`Successfully Migrated      : ${report.successfullyMigrated}`);
    console.log(`Already Migrated           : ${report.alreadyMigrated}`);
    console.log(`Missing Local Files        : ${report.missingLocalFiles}`);
    console.log(`Failed Migrations          : ${report.failedMigrations}`);
    console.log("==================================================");

    if (report.recordsRequiringAttention.length > 0) {
        console.log("\nRecords Requiring Manual Attention:");
        console.table(report.recordsRequiringAttention);
    } else {
        console.log("\nAll inspected records processed cleanly.");
    }

    await mongoose.disconnect();
    console.log("\nDatabase connection closed. Done.");
}

migrate().catch((err) => {
    console.error("Migration error:", err);
    process.exit(1);
});
