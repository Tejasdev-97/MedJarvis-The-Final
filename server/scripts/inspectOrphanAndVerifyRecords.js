import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import mongoose from "mongoose";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function inspectOrphanAndRecords() {
    await mongoose.connect(process.env.MONGODB_URI);
    const db = mongoose.connection.db;

    console.log("==================================================================");
    console.log("SECTION 1 & 2: INSPECT GRIDFS FILES AND EXTERNAL RECORDS");
    console.log(`Database: ${db.databaseName}`);
    console.log("==================================================================");

    // 1. Fetch all ExternalRecords
    const records = await db.collection("externalrecords").find({}).toArray();
    console.log(`\nFound ${records.length} ExternalRecord document(s):`);

    const referencedIds = new Set();
    const recordsMap = new Map();

    for (const r of records) {
        console.log(`\n--- Record ID: ${r._id.toString()} ---`);
        console.log(`  Title:               "${r.title}"`);
        console.log(`  Record Type:         ${r.recordType}`);
        console.log(`  Patient:             ${r.patient ? r.patient.toString() : "null"}`);
        console.log(`  gridFsFileId:        ${r.gridFsFileId ? r.gridFsFileId.toString() : "null"}`);
        console.log(`  thumbnailGridFsId:   ${r.thumbnailGridFsFileId ? r.thumbnailGridFsFileId.toString() : "null"}`);
        console.log(`  thumbnailStatus:     ${r.thumbnailStatus}`);
        console.log(`  documentMimeType:    ${r.documentMimeType}`);
        console.log(`  fileSize:            ${r.fileSize} bytes`);
        console.log(`  fileChecksum:        ${r.fileChecksum || "none"}`);
        console.log(`  deletionStatus:      ${r.deletionStatus || "ACTIVE"}`);
        console.log(`  isDeleted:           ${r.isDeleted}`);
        console.log(`  createdAt:           ${r.createdAt ? r.createdAt.toISOString() : "null"}`);

        if (r.gridFsFileId) {
            referencedIds.add(r.gridFsFileId.toString());
            recordsMap.set(r.gridFsFileId.toString(), { type: "original", record: r });
        }
        if (r.thumbnailGridFsFileId) {
            referencedIds.add(r.thumbnailGridFsFileId.toString());
            recordsMap.set(r.thumbnailGridFsFileId.toString(), { type: "thumbnail", record: r });
        }
    }

    // 2. Fetch all GridFS files
    const gridFiles = await db.collection("externalRecordsBucket.files").find({}).toArray();
    console.log(`\nFound ${gridFiles.length} GridFS file(s) in externalRecordsBucket.files:`);

    const orphanedFiles = [];

    for (const f of gridFiles) {
        const fId = f._id.toString();
        const isReferenced = referencedIds.has(fId);
        const refInfo = recordsMap.get(fId);

        console.log(`\n--- GridFS File ID: ${fId} ---`);
        console.log(`  Filename:            ${f.filename}`);
        console.log(`  ContentType:         ${f.contentType}`);
        console.log(`  Length:              ${f.length} bytes`);
        console.log(`  Upload Date:         ${f.uploadDate ? f.uploadDate.toISOString() : "null"}`);
        console.log(`  Metadata:            ${JSON.stringify(f.metadata || {})}`);
        console.log(`  Is Referenced:       ${isReferenced ? `YES (${refInfo?.type} for Record ${refInfo?.record._id})` : "NO (ORPHAN)"}`);

        if (!isReferenced) {
            // Also check if any file metadata points to it
            orphanedFiles.push(f);
        }
    }

    console.log("\n==================================================================");
    console.log(`SUMMARY: ${orphanedFiles.length} ORPHANED FILE(S) DETECTED`);
    console.log("==================================================================");
    for (const orphan of orphanedFiles) {
        console.log(`Orphan ID: ${orphan._id.toString()}`);
        console.log(`  Filename:    ${orphan.filename}`);
        console.log(`  ContentType: ${orphan.contentType}`);
        console.log(`  Length:      ${orphan.length} bytes`);
        console.log(`  Upload Date: ${orphan.uploadDate.toISOString()}`);
        console.log(`  Metadata:    ${JSON.stringify(orphan.metadata)}`);
    }

    await mongoose.disconnect();
}

inspectOrphanAndRecords().catch((err) => {
    console.error("Inspection error:", err);
    process.exit(1);
});

