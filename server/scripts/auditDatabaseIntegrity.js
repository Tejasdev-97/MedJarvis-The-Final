import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function runReadOnlyAudit() {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    const totalRecords = await db.collection("externalrecords").countDocuments();
    const activeRecords = await db.collection("externalrecords").countDocuments({ isDeleted: { $ne: true } });
    const deletedRecords = await db.collection("externalrecords").countDocuments({ isDeleted: true });

    // GridFS files & chunks
    let totalGridFsFiles = 0;
    let totalChunks = 0;
    let thumbnailFiles = 0;
    let originalFiles = 0;

    try {
        totalGridFsFiles = await db.collection("externalRecordsBucket.files").countDocuments();
        totalChunks = await db.collection("externalRecordsBucket.chunks").countDocuments();
        thumbnailFiles = await db.collection("externalRecordsBucket.files").countDocuments({
            filename: { $regex: "^thumb_" },
        });
        originalFiles = totalGridFsFiles - thumbnailFiles;
    } catch (e) {
        // collections may not exist if 0 files uploaded yet
    }

    // Inspect records with GridFS references
    const recordsWithGridFs = await db.collection("externalrecords").find({
        gridFsFileId: { $ne: null },
    }).toArray();

    let validReferences = 0;
    let missingFiles = 0;
    const referencedFileIds = new Set();

    for (const r of recordsWithGridFs) {
        if (r.gridFsFileId) {
            const f = await db.collection("externalRecordsBucket.files").findOne({ _id: r.gridFsFileId });
            if (f) {
                validReferences++;
                referencedFileIds.add(r.gridFsFileId.toString());
            } else {
                missingFiles++;
            }
        }
        if (r.thumbnailGridFsFileId) {
            referencedFileIds.add(r.thumbnailGridFsFileId.toString());
        }
    }

    // Identify orphaned GridFS files
    let orphanedFiles = 0;
    if (totalGridFsFiles > 0) {
        const allFiles = await db.collection("externalRecordsBucket.files").find({}).toArray();
        for (const f of allFiles) {
            if (!referencedFileIds.has(f._id.toString())) {
                const parentId = f.metadata?.parentGridFsFileId;
                if (!parentId || !referencedFileIds.has(parentId)) {
                    orphanedFiles++;
                }
            }
        }
    }

    console.log("==================================================");
    console.log("DATABASE AUDIT REPORT (READ-ONLY)");
    console.log("==================================================");
    console.log(`Database Name                      : ${db.databaseName}`);
    console.log(`Total ExternalRecord Metadata Count: ${totalRecords}`);
    console.log(` - Active Records                  : ${activeRecords}`);
    console.log(` - Soft-deleted Records            : ${deletedRecords}`);
    console.log(`GridFS Total Files                 : ${totalGridFsFiles}`);
    console.log(` - GridFS Original Files           : ${originalFiles}`);
    console.log(` - GridFS Thumbnail Files          : ${thumbnailFiles}`);
    console.log(`GridFS Chunks Count                : ${totalChunks}`);
    console.log(`Records with GridFS References     : ${recordsWithGridFs.length}`);
    console.log(`Records with Valid GridFS Files    : ${validReferences}`);
    console.log(`Records with Missing GridFS Files  : ${missingFiles}`);
    console.log(`Orphaned GridFS Files              : ${orphanedFiles}`);
    console.log("==================================================");

    const summaries = await db.collection("externalrecords").find({}, {
        projection: { title: 1, recordType: 1, createdAt: 1, gridFsFileId: 1, deletionStatus: 1 },
    }).toArray();
    console.log("\nRecords Listing (Non-sensitive metadata):");
    console.table(summaries.map(s => ({
        id: s._id.toString(),
        title: s.title,
        recordType: s.recordType,
        gridFsFileId: s.gridFsFileId ? s.gridFsFileId.toString() : "none",
        deletionStatus: s.deletionStatus || "ACTIVE",
        createdAt: s.createdAt,
    })));

    await mongoose.disconnect();
}

runReadOnlyAudit().catch((err) => {
    console.error("Audit error:", err.message);
    process.exit(1);
});
