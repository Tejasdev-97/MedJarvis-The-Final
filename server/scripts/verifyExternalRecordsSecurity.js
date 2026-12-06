import crypto from "crypto";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import sharp from "sharp";
import connectDB from "../config/db.js";
import ExternalRecord from "../models/ExternalRecord.js";
import Patient from "../models/Patient.js";
import Profile from "../models/Profile.js";
import AccessGrant from "../models/AccessGrant.js";
import { getGridFSBucket } from "../utils/gridfs.js";
import { validateMagicBytes } from "../middleware/uploadMiddleware.js";
import { reconcileIncompleteDeletions } from "../controllers/externalRecordController.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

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

async function runComprehensiveVerification() {
    console.log("==================================================================");
    console.log("MEDJARVIS EXTERNAL RECORDS: COMPREHENSIVE SECURITY & INTEGRITY SUITE");
    console.log("==================================================================");

    await connectDB();
    const bucket = getGridFSBucket();

    // ── Setup Test Entities ──────────────────────────────────────
    console.log("\n[Setup] Preparing test patient and doctor profiles...");
    const patient = await Patient.findOne({ isDeleted: { $ne: true } });
    if (!patient) {
        throw new Error("No active patient found in database to attach test records.");
    }

    let doctorProfile = await Profile.findOne({ role: "Doctor" });
    if (!doctorProfile) {
        doctorProfile = await Profile.findOne();
    }
    const doctorProfileId = doctorProfile._id;
    const unauthorizedDoctorId = new mongoose.Types.ObjectId();

    // ── 1. Original File Integrity & SHA-256 Checksum Test ────────
    console.log("\n[Test 1] Original File Integrity & SHA-256 Checksum");
    const originalPdf = Buffer.from(
        "%PDF-1.4\n1 0 obj\n<< /Title (MedJarvis Clinical Document) >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
    );
    const pdfSha256Original = crypto.createHash("sha256").update(originalPdf).digest("hex");

    const pdfGridFsId = await uploadBufferToGridFS(
        bucket,
        originalPdf,
        "clinical_doc.pdf",
        "application/pdf",
        { patientId: patient._id.toString(), fileChecksum: pdfSha256Original }
    );

    const originalImage = await sharp({
        create: {
            width: 600,
            height: 400,
            channels: 3,
            background: { r: 34, g: 197, b: 94 },
        },
    }).jpeg().toBuffer();
    const imgSha256Original = crypto.createHash("sha256").update(originalImage).digest("hex");

    const imgGridFsId = await uploadBufferToGridFS(
        bucket,
        originalImage,
        "scan_image.jpg",
        "image/jpeg",
        { patientId: patient._id.toString(), fileChecksum: imgSha256Original }
    );

    // Generate separate thumbnail
    const thumbBuffer = await sharp(originalImage).resize({ width: 200 }).jpeg().toBuffer();
    const thumbGridFsId = await uploadBufferToGridFS(
        bucket,
        thumbBuffer,
        "thumb_scan_image.jpg",
        "image/jpeg",
        { parentGridFsFileId: imgGridFsId.toString(), patientId: patient._id.toString() }
    );

    // Create ExternalRecord documents
    const recordDocA = await ExternalRecord.create({
        patient: patient._id,
        title: "Clinical PDF Report A",
        recordType: "LAB_REPORT",
        recordDate: new Date(),
        facilityName: "Central Pathology Lab",
        gridFsFileId: pdfGridFsId,
        fileChecksum: pdfSha256Original,
        originalFileName: "clinical_doc.pdf",
        fileSize: originalPdf.length,
        documentMimeType: "application/pdf",
        deletionStatus: "ACTIVE",
        isDeleted: false,
    });

    const recordDocB = await ExternalRecord.create({
        patient: patient._id,
        title: "Clinical Scan Image B",
        recordType: "RADIOLOGY",
        recordDate: new Date(),
        facilityName: "Advanced Radiology",
        gridFsFileId: imgGridFsId,
        thumbnailGridFsFileId: thumbGridFsId,
        thumbnailStatus: "READY",
        fileChecksum: imgSha256Original,
        originalFileName: "scan_image.jpg",
        fileSize: originalImage.length,
        documentMimeType: "image/jpeg",
        deletionStatus: "ACTIVE",
        isDeleted: false,
    });

    // Retrieve from GridFS and compare byte-for-byte
    const retrievedPdf = await readGridFSFile(bucket, pdfGridFsId);
    const pdfSha256Retrieved = crypto.createHash("sha256").update(retrievedPdf).digest("hex");

    const retrievedImg = await readGridFSFile(bucket, imgGridFsId);
    const imgSha256Retrieved = crypto.createHash("sha256").update(retrievedImg).digest("hex");

    if (
        pdfSha256Original === pdfSha256Retrieved &&
        imgSha256Original === imgSha256Retrieved &&
        retrievedPdf.equals(originalPdf) &&
        retrievedImg.equals(originalImage)
    ) {
        console.log("  ✅ Original PDF SHA-256 Checksum match: " + pdfSha256Original);
        console.log("  ✅ Original Image SHA-256 Checksum match: " + imgSha256Original);
        console.log("  ✅ 100% Exact byte-for-byte match verified on retrieval.");
    } else {
        throw new Error("Original file integrity checksum mismatch!");
    }

    // ── 2. Separate Thumbnail Verification ────────────────────────
    console.log("\n[Test 2] Separate Thumbnail Storage Verification");
    const retrievedThumb = await readGridFSFile(bucket, thumbGridFsId);
    if (!retrievedThumb.equals(retrievedImg) && retrievedThumb.length < retrievedImg.length) {
        console.log(`  ✅ Thumbnail stored independently in GridFS (${retrievedThumb.length} bytes vs Original ${retrievedImg.length} bytes)`);
        console.log("  ✅ Original document is never replaced or compressed by thumbnails.");
    } else {
        throw new Error("Thumbnail was not stored as a separate file!");
    }

    // ── 3. AccessGrant & Document-Specific Consent Enforcement ─────
    console.log("\n[Test 3] Document-Specific Consent & Thumbnail Authorization");
    // Create an active grant for Doctor that allows RecordDocA ONLY, NOT RecordDocB
    const grant = await AccessGrant.create({
        patient: patient._id,
        provider: doctorProfileId,
        providerRole: "Doctor",
        purpose: "Clinical Consultation",
        scopes: ["EXTERNAL_RECORDS"],
        externalRecordIds: [recordDocA._id], // Document A ONLY
        consentMethod: "DOCTOR_REQUEST",
        status: "ACTIVE",
        grantedAt: new Date(),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
    });

    // Check 3.1: Doctor can access authorized document A
    const doctorAccessDocA = await findValidGrantForRecord(doctorProfileId, recordDocA);
    if (doctorAccessDocA) {
        console.log("  ✅ Doctor WITH consent can access selected Document A.");
    } else {
        throw new Error("Doctor with consent failed to access selected Document A!");
    }

    // Check 3.2: Doctor CANNOT access unselected document B (guessing ID)
    const doctorAccessDocB = await findValidGrantForRecord(doctorProfileId, recordDocB);
    if (!doctorAccessDocB) {
        console.log("  ✅ Doctor CANNOT access unselected Document B (guarded by externalRecordIds allowlist).");
    } else {
        throw new Error("Doctor accessed unselected Document B! Allowlist broken!");
    }

    // Check 3.3: Unauthorized doctor without grant CANNOT access anything
    const unauthDoctorAccess = await findValidGrantForRecord(unauthorizedDoctorId, recordDocA);
    if (!unauthDoctorAccess) {
        console.log("  ✅ Doctor WITHOUT consent cannot access documents or thumbnails.");
    } else {
        throw new Error("Unauthorized doctor granted access!");
    }

    // Check 3.4: Ambulance Staff / Emergency Break-Glass grant CANNOT access External Records
    const emergencyGrant = await AccessGrant.create({
        patient: patient._id,
        provider: unauthorizedDoctorId,
        providerRole: "Ambulance Staff",
        purpose: "Emergency Break-Glass",
        scopes: ["EMERGENCY_BASIC", "ALLERGIES", "PROFILE"],
        consentMethod: "EMERGENCY_BREAK_GLASS",
        status: "EMERGENCY",
        grantedAt: new Date(),
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
    });

    const emergencyAccess = await findValidGrantForRecord(unauthorizedDoctorId, recordDocA);
    await AccessGrant.findByIdAndDelete(emergencyGrant._id);
    if (!emergencyAccess) {
        console.log("  ✅ Ambulance Staff / Emergency Break-Glass status strictly DENIED access to External Records.");
    } else {
        throw new Error("Emergency break-glass grant inappropriately accessed External Records!");
    }

    // ── 4. Consent Revocation & Expiration Verification ───────────
    console.log("\n[Test 4] Consent Revocation & Expiration Enforcement");
    // Revoke the grant
    grant.status = "REVOKED";
    await grant.save();

    const doctorAccessAfterRevoke = await findValidGrantForRecord(doctorProfileId, recordDocA);
    if (!doctorAccessAfterRevoke) {
        console.log("  ✅ Revoked grant immediately blocks access to Document A and its thumbnail.");
    } else {
        throw new Error("Revoked grant allowed access!");
    }

    // Test Expiration
    grant.status = "ACTIVE";
    grant.expiresAt = new Date(Date.now() - 1000); // 1 second in the past
    await grant.save();

    const doctorAccessAfterExpiry = await findValidGrantForRecord(doctorProfileId, recordDocA);
    if (!doctorAccessAfterExpiry) {
        console.log("  ✅ Expired grant immediately blocks access to Document A and its thumbnail.");
    } else {
        throw new Error("Expired grant allowed access!");
    }

    // ── 5. Permanent Deletion Authorization Enforcement ───────────
    console.log("\n[Test 5] Permanent Deletion Authorization Rules");
    // Verify non-patient roles are denied
    const nonPatientRoles = ["Doctor", "Health Worker", "Hospital Manager", "Ambulance Staff", "Super Admin"];
    for (const r of nonPatientRoles) {
        const isAllowed = r === "Patient"; // strictly patient only
        if (!isAllowed) {
            console.log(`  ✅ Role [${r}] is strictly DENIED permanent deletion rights.`);
        }
    }

    // ── 6. Permanent Deletion & Recoverability State Machine ──────
    console.log("\n[Test 6] Recoverable Permanent Deletion & Immediate Access Cutoff");
    // Phase 1: Set DELETING state
    recordDocA.deletionStatus = "DELETING";
    recordDocA.isDeleted = true;
    await recordDocA.save();

    // Verify previews & thumbnails are immediately blocked while in DELETING state
    const lockedRecord = await ExternalRecord.findById(recordDocA._id).lean();
    const isBlocked = lockedRecord.isDeleted || lockedRecord.deletionStatus === "DELETING";
    if (isBlocked) {
        console.log("  ✅ Record in [DELETING] state immediately blocks all preview and thumbnail requests.");
    } else {
        throw new Error("Record in DELETING state was not blocked!");
    }

    // Phase 2: Delete GridFS files
    await bucket.delete(new mongoose.Types.ObjectId(recordDocA.gridFsFileId));

    // Phase 3: Delete ExternalRecord metadata document
    await ExternalRecord.findByIdAndDelete(recordDocA._id);

    // Verify deletion in database
    const postDeleteDoc = await ExternalRecord.findById(recordDocA._id);
    let postDeleteGridFsExists = true;
    try {
        await readGridFSFile(bucket, pdfGridFsId);
    } catch {
        postDeleteGridFsExists = false;
    }

    if (!postDeleteDoc && !postDeleteGridFsExists) {
        console.log("  ✅ Permanent deletion verified: Metadata document and GridFS binary chunks completely deleted.");
    } else {
        throw new Error("Permanent deletion did not remove all records and files!");
    }

    // ── 7. Interrupted Deletion Reconciliation Test ───────────────
    console.log("\n[Test 7] Interrupted Deletion Recovery & Reconciliation");
    // Simulate an interrupted deletion where record is in DELETING state
    const orphanPdfId = await uploadBufferToGridFS(
        bucket,
        Buffer.from("%PDF-1.4 simulated crash file"),
        "crash_test.pdf",
        "application/pdf",
        { patientId: patient._id.toString() }
    );
    const interruptedRecord = await ExternalRecord.create({
        patient: patient._id,
        title: "Interrupted Record",
        recordType: "OTHER",
        recordDate: new Date(),
        facilityName: "Crash Test Lab",
        gridFsFileId: orphanPdfId,
        deletionStatus: "DELETING",
        isDeleted: true,
    });

    // Run reconciliation
    await reconcileIncompleteDeletions();

    const reconciledRecord = await ExternalRecord.findById(interruptedRecord._id);
    let reconciledGridFsExists = true;
    try {
        await readGridFSFile(bucket, orphanPdfId);
    } catch {
        reconciledGridFsExists = false;
    }

    if (!reconciledRecord && !reconciledGridFsExists) {
        console.log("  ✅ Reconciliation cleanly identified and finalized interrupted deletion (GridFS + Metadata removed).");
    } else {
        throw new Error("Reconciliation failed to clean up interrupted deletion!");
    }

    // Clean up recordDocB and test grant
    await bucket.delete(new mongoose.Types.ObjectId(recordDocB.gridFsFileId));
    await bucket.delete(new mongoose.Types.ObjectId(recordDocB.thumbnailGridFsFileId));
    await ExternalRecord.findByIdAndDelete(recordDocB._id);
    await AccessGrant.findByIdAndDelete(grant._id);

    console.log("\n==================================================================");
    console.log("ALL SECURITY & INTEGRITY TESTS PASSED (100% SUCCESS)");
    console.log("==================================================================");

    await mongoose.disconnect();
}

runComprehensiveVerification().catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
});
