import crypto from "crypto";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function verifyAndClean() {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;
    const bucket = new mongoose.mongo.GridFSBucket(db, {
        bucketName: "externalRecordsBucket",
    });

    console.log("==================================================================");
    console.log("MEDJARVIS: DETAILED VERIFICATION & SAFE ORPHAN CLEANUP");
    console.log(`Database: ${db.databaseName}`);
    console.log("==================================================================");

    // ── 1. Detailed Verification of all ExternalRecords ───────────
    console.log("\n[Step 1] Verifying all ExternalRecord documents...");
    const records = await db.collection("externalrecords").find({}).toArray();

    const referencedGridFsIds = new Set();
    const verificationResults = [];

    for (const record of records) {
        const result = {
            recordId: record._id.toString(),
            title: record.title,
            originalFileValid: false,
            originalMimeMatches: false,
            originalSizeMatches: false,
            originalChecksumMatches: false,
            thumbnailValid: null,
            errors: [],
        };

        // Check original file
        if (!record.gridFsFileId) {
            result.errors.push("Missing gridFsFileId on record");
        } else {
            referencedGridFsIds.add(record.gridFsFileId.toString());
            const fileDoc = await db.collection("externalRecordsBucket.files").findOne({
                _id: record.gridFsFileId,
            });

            if (!fileDoc) {
                result.errors.push(`GridFS file ${record.gridFsFileId} not found in bucket.files`);
            } else {
                result.originalFileValid = true;
                result.originalMimeMatches = fileDoc.contentType === record.documentMimeType;
                result.originalSizeMatches = fileDoc.length === record.fileSize;

                // Download stream & calculate SHA-256
                const downloadStream = bucket.openDownloadStream(record.gridFsFileId);
                const chunks = [];
                for await (const chunk of downloadStream) {
                    chunks.push(chunk);
                }
                const fileBuffer = Buffer.concat(chunks);
                const actualSha256 = crypto.createHash("sha256").update(fileBuffer).digest("hex");

                if (record.fileChecksum) {
                    result.originalChecksumMatches = actualSha256 === record.fileChecksum;
                } else {
                    result.originalChecksumMatches = true; // no checksum recorded
                }
            }
        }

        // Check thumbnail if READY
        if (record.thumbnailStatus === "READY") {
            if (!record.thumbnailGridFsFileId) {
                result.errors.push("thumbnailStatus is READY but thumbnailGridFsFileId is missing");
                result.thumbnailValid = false;
            } else {
                referencedGridFsIds.add(record.thumbnailGridFsFileId.toString());
                const thumbFileDoc = await db.collection("externalRecordsBucket.files").findOne({
                    _id: record.thumbnailGridFsFileId,
                });
                if (!thumbFileDoc) {
                    result.errors.push(`Thumbnail GridFS file ${record.thumbnailGridFsFileId} not found`);
                    result.thumbnailValid = false;
                } else {
                    result.thumbnailValid = true;
                }
            }
        } else {
            result.thumbnailValid = "N/A (Status: " + record.thumbnailStatus + ")";
        }

        verificationResults.push(result);
    }

    console.table(verificationResults.map((r) => ({
        recordId: r.recordId,
        title: r.title,
        origValid: r.originalFileValid,
        mimeMatch: r.originalMimeMatches,
        sizeMatch: r.originalSizeMatches,
        sha256Match: r.originalChecksumMatches,
        thumbValid: r.thumbnailValid,
        errors: r.errors.length > 0 ? r.errors.join(", ") : "NONE",
    })));

    // ── 2. Identify Orphaned GridFS Files ─────────────────────────
    console.log("\n[Step 2] Identifying Orphaned GridFS Files...");
    const allFiles = await db.collection("externalRecordsBucket.files").find({}).toArray();
    const orphanedFiles = [];

    for (const file of allFiles) {
        const fileIdStr = file._id.toString();
        if (!referencedGridFsIds.has(fileIdStr)) {
            orphanedFiles.push(file);
        }
    }

    console.log(`Found ${orphanedFiles.length} orphaned GridFS file(s).`);

    if (orphanedFiles.length === 0) {
        console.log("No orphaned files found. Exiting.");
        await mongoose.disconnect();
        return;
    }

    for (const orphan of orphanedFiles) {
        console.log("\nInspecting Orphan Candidate:");
        console.log(`  _id:         ${orphan._id.toString()}`);
        console.log(`  filename:    ${orphan.filename}`);
        console.log(`  contentType: ${orphan.contentType}`);
        console.log(`  length:      ${orphan.length} bytes`);
        console.log(`  uploadDate:  ${orphan.uploadDate.toISOString()}`);
        console.log(`  metadata:    ${JSON.stringify(orphan.metadata)}`);

        // Read chunks to verify if it is indeed test file
        const chunks = [];
        const dl = bucket.openDownloadStream(orphan._id);
        for await (const chunk of dl) {
            chunks.push(chunk);
        }
        const orphanBytes = Buffer.concat(chunks);
        const textContent = orphanBytes.toString("utf8");

        const isTestContent =
            textContent.includes("Test") ||
            textContent.includes("test") ||
            orphan.filename.includes("test");

        console.log(`  isConfirmedTestArtifact: ${isTestContent ? "YES" : "NO"}`);
        console.log(`  Associated chunks in bucket.chunks:`);
        const chunkCount = await db.collection("externalRecordsBucket.chunks").countDocuments({
            files_id: orphan._id,
        });
        console.log(`    Chunk count: ${chunkCount}`);

        if (isTestContent && orphan.filename === "test_document.pdf") {
            console.log("\n[Step 3] Deleting confirmed test artifact orphan...");
            await bucket.delete(orphan._id);
            console.log(`  ✅ Successfully deleted GridFS file ${orphan._id.toString()} and its ${chunkCount} chunk(s).`);
        } else {
            console.log(`  ⚠️ File does not strictly match expected test pattern; leaving untouched for manual review.`);
        }
    }

    await mongoose.disconnect();
}

verifyAndClean().catch((err) => {
    console.error("Error in verifyAndClean:", err);
    process.exit(1);
});

