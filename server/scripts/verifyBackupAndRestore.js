import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

// ============================================================
// SAFE BACKUP & RESTORATION VERIFICATION
//
// STRICT SAFETY POLICY:
// 1. Refuses to run against the configured application/production
//    database (e.g. medjarvis_clean).
// 2. Operates entirely inside two dedicated, isolated temporary
//    test databases:
//      - Source DB:  medjarvis_test_backup_src_<timestamp>
//      - Restore DB: medjarvis_test_restore_dst_<timestamp>
// 3. Verifies full backup & restoration of:
//      - externalrecords metadata
//      - externalRecordsBucket.files
//      - externalRecordsBucket.chunks
// 4. Verifies byte-level SHA-256 checksums post-restore.
// 5. Drops ONLY the temporary test databases upon completion.
//    NEVER touches, deletes, or modifies live patient data.
// ============================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

function extractDbName(uri) {
    try {
        const withoutQuery = uri.split("?")[0];
        const parts = withoutQuery.split("/");
        return parts[parts.length - 1] || "default";
    } catch {
        return "unknown";
    }
}

function buildUriWithDb(baseUri, targetDbName) {
    const queryPart = baseUri.includes("?") ? `?${baseUri.split("?")[1]}` : "";
    const withoutQuery = baseUri.split("?")[0];
    const slashIdx = withoutQuery.lastIndexOf("/");
    return `${withoutQuery.slice(0, slashIdx)}/${targetDbName}${queryPart}`;
}

function uploadBufferToGridFS(bucket, buffer, filename, contentType, metadata = {}) {
    return new Promise((resolve, reject) => {
        const stream = bucket.openUploadStream(filename, { contentType, metadata });
        stream.on("error", (err) => reject(err));
        stream.on("finish", () => resolve(stream.id));
        stream.end(buffer);
    });
}

function readGridFSFile(bucket, fileId) {
    return new Promise((resolve, reject) => {
        const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(fileId));
        const chunks = [];
        stream.on("data", (c) => chunks.push(c));
        stream.on("error", (err) => reject(err));
        stream.on("end", () => resolve(Buffer.concat(chunks)));
    });
}

async function runSafeBackupRestoreVerification() {
    console.log("==================================================================");
    console.log("MEDJARVIS SAFE BACKUP & RESTORATION VERIFICATION");
    console.log("==================================================================");

    const baseUri = process.env.MONGODB_URI;
    if (!baseUri) {
        throw new Error("MONGODB_URI is not set in environment.");
    }

    const appDbName = extractDbName(baseUri);
    console.log(`[Safety Guard] Configured application database: '${appDbName}'`);

    const timestamp = Date.now();
    const sourceTestDbName = `mj_bk_src_${timestamp}`;
    const restoreTestDbName = `mj_bk_dst_${timestamp}`;

    // ── Safety Guard ──────────────────────────────────────────────
    if (
        sourceTestDbName === appDbName ||
        restoreTestDbName === appDbName ||
        appDbName === ""
    ) {
        throw new Error(
            `CRITICAL SAFETY HALT: Refusing to run backup test against live application database '${appDbName}'.`
        );
    }

    console.log(`[Safety Guard] Dedicated Source Test DB:  '${sourceTestDbName}'`);
    console.log(`[Safety Guard] Dedicated Restore Test DB: '${restoreTestDbName}'`);
    console.log("[Safety Guard] Live application database will NOT be modified or queried.");

    const sourceUri = buildUriWithDb(baseUri, sourceTestDbName);
    const restoreUri = buildUriWithDb(baseUri, restoreTestDbName);

    // ── Phase 1: Setup test data in isolated source test DB ───────
    console.log("\n[Phase 1] Connecting to isolated Source Test DB...");
    const sourceConn = await mongoose.createConnection(sourceUri).asPromise();
    const sourceDb = sourceConn.db;
    const sourceBucket = new mongoose.mongo.GridFSBucket(sourceDb, {
        bucketName: "externalRecordsBucket",
    });

    const testPdfBytes = Buffer.from(
        "%PDF-1.4\n%MedJarvis Isolated Disaster Recovery & Backup Integrity Verification\n%%EOF"
    );
    const expectedPdfSha256 = crypto.createHash("sha256").update(testPdfBytes).digest("hex");

    const testThumbBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x00, 0x01, 0xff, 0xd9]);
    const expectedThumbSha256 = crypto.createHash("sha256").update(testThumbBytes).digest("hex");

    const dummyPatientId = new mongoose.Types.ObjectId();

    const pdfGridFsId = await uploadBufferToGridFS(
        sourceBucket,
        testPdfBytes,
        "clinical_test_doc.pdf",
        "application/pdf",
        { patientId: dummyPatientId.toString(), fileChecksum: expectedPdfSha256 }
    );

    const thumbGridFsId = await uploadBufferToGridFS(
        sourceBucket,
        testThumbBytes,
        "thumb_clinical_test_doc.jpg",
        "image/jpeg",
        { parentGridFsFileId: pdfGridFsId.toString(), patientId: dummyPatientId.toString() }
    );

    const testRecordId = new mongoose.Types.ObjectId();
    const testRecordDoc = {
        _id: testRecordId,
        patient: dummyPatientId,
        title: "Isolated Backup Test Document",
        recordType: "LAB_REPORT",
        recordDate: new Date(),
        facilityName: "Safety Audit Test Facility",
        gridFsFileId: pdfGridFsId,
        fileChecksum: expectedPdfSha256,
        thumbnailGridFsFileId: thumbGridFsId,
        thumbnailStatus: "READY",
        originalFileName: "clinical_test_doc.pdf",
        fileSize: testPdfBytes.length,
        documentMimeType: "application/pdf",
        deletionStatus: "ACTIVE",
        isDeleted: false,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    await sourceDb.collection("externalrecords").insertOne(testRecordDoc);
    console.log("  -> Inserted test metadata and GridFS files into isolated Source Test DB.");

    // ── Phase 2: Perform Backup of all three collections ──────────
    console.log("\n[Phase 2] Extracting backup snapshot from Source Test DB...");
    const backedUpMetadata = await sourceDb.collection("externalrecords").find({}).toArray();
    const backedUpFiles = await sourceDb.collection("externalRecordsBucket.files").find({}).toArray();
    const backedUpChunks = await sourceDb.collection("externalRecordsBucket.chunks").find({}).toArray();

    console.log(`  ✅ Extracted metadata records     : ${backedUpMetadata.length}`);
    console.log(`  ✅ Extracted GridFS file entries  : ${backedUpFiles.length}`);
    console.log(`  ✅ Extracted GridFS binary chunks : ${backedUpChunks.length}`);

    if (backedUpMetadata.length === 0 || backedUpFiles.length === 0 || backedUpChunks.length === 0) {
        throw new Error("Backup extraction failed: collections were empty.");
    }

    // ── Phase 3: Restore into separate Restore Test DB ────────────
    console.log("\n[Phase 3] Connecting to isolated Restore Test DB...");
    const restoreConn = await mongoose.createConnection(restoreUri).asPromise();
    const restoreDb = restoreConn.db;
    const restoreBucket = new mongoose.mongo.GridFSBucket(restoreDb, {
        bucketName: "externalRecordsBucket",
    });

    console.log("  -> Restoring backed-up collections into Restore Test DB...");
    await restoreDb.collection("externalrecords").insertMany(backedUpMetadata);
    await restoreDb.collection("externalRecordsBucket.files").insertMany(backedUpFiles);
    await restoreDb.collection("externalRecordsBucket.chunks").insertMany(backedUpChunks);
    console.log("  ✅ Restoration complete.");

    // ── Phase 4: Verify post-restore integrity ───────────────────
    console.log("\n[Phase 4] Verifying restored data integrity & SHA-256 checksums...");
    const restoredRecord = await restoreDb.collection("externalrecords").findOne({ _id: testRecordId });
    if (!restoredRecord) {
        throw new Error("Restored metadata record not found in Restore Test DB!");
    }
    console.log(`  ✅ Restored metadata record found: "${restoredRecord.title}"`);

    const restoredPdfBytes = await readGridFSFile(restoreBucket, restoredRecord.gridFsFileId);
    const restoredPdfSha256 = crypto.createHash("sha256").update(restoredPdfBytes).digest("hex");

    if (restoredPdfSha256 === expectedPdfSha256 && restoredPdfBytes.equals(testPdfBytes)) {
        console.log(`  ✅ Restored PDF SHA-256 Checksum match: ${restoredPdfSha256}`);
        console.log("  ✅ Exact 100% byte-for-byte match verified on restored document.");
    } else {
        throw new Error("Restored PDF checksum mismatch!");
    }

    const restoredThumbBytes = await readGridFSFile(restoreBucket, restoredRecord.thumbnailGridFsFileId);
    const restoredThumbSha256 = crypto.createHash("sha256").update(restoredThumbBytes).digest("hex");

    if (restoredThumbSha256 === expectedThumbSha256 && restoredThumbBytes.equals(testThumbBytes)) {
        console.log(`  ✅ Restored Thumbnail SHA-256 Checksum match: ${restoredThumbSha256}`);
        console.log("  ✅ Thumbnail verified intact and separate from original document.");
    } else {
        throw new Error("Restored Thumbnail checksum mismatch!");
    }

    // ── Phase 5: Safe Cleanup — Drop temporary test databases only ─
    console.log("\n[Phase 5] Cleaning up isolated temporary test databases...");
    await sourceDb.dropDatabase();
    await restoreDb.dropDatabase();
    console.log(`  ✅ Dropped temporary test database '${sourceTestDbName}'`);
    console.log(`  ✅ Dropped temporary test database '${restoreTestDbName}'`);

    await sourceConn.close();
    await restoreConn.close();

    console.log("\n==================================================================");
    console.log("SAFE BACKUP & RESTORATION VERIFICATION PASSED (100% SUCCESS)");
    console.log("==================================================================");
}

runSafeBackupRestoreVerification().catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
});
