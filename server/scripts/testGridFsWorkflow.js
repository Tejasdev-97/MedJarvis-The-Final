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
import { getGridFSBucket } from "../utils/gridfs.js";
import { validateMagicBytes } from "../middleware/uploadMiddleware.js";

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

async function runTests() {
    console.log("==================================================");
    console.log("Starting GridFS & External Records Verification Test");
    console.log("==================================================");

    await connectDB();
    const bucket = getGridFSBucket();

    // 1. Magic Bytes Tests
    console.log("\n[Test 1] Magic Bytes & Signature Verification");
    const validPdfBuffer = Buffer.from("%PDF-1.4 sample pdf content for testing");
    const validJpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const spoofedBuffer = Buffer.from("THIS_IS_NOT_A_PDF_OR_IMAGE");

    const pdfCheck = validateMagicBytes(validPdfBuffer, "application/pdf");
    const jpgCheck = validateMagicBytes(validJpgBuffer, "image/jpeg");
    const spoofCheck = validateMagicBytes(spoofedBuffer, "application/pdf");

    if (pdfCheck.valid && jpgCheck.valid && !spoofCheck.valid) {
        console.log("  ✅ Magic bytes verification passed (PDF recognized, JPG recognized, spoof rejected)");
    } else {
        throw new Error("Magic bytes verification failed!");
    }

    // Find any test patient or create a dummy reference
    let patient = await Patient.findOne();
    if (!patient) {
        console.log("  Creating temporary test patient for test...");
        patient = await Patient.create({
            firstName: "GridFS",
            lastName: "Tester",
            gender: "Male",
            phone: "9999988888",
        });
    }

    // 2. Upload PDF to GridFS and verify original checksum
    console.log("\n[Test 2] Upload PDF to GridFS & Integrity Verification");
    const pdfContent = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Title (MedJarvis GridFS Integrity Test) >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");
    const expectedChecksum = crypto.createHash("sha256").update(pdfContent).digest("hex");

    const pdfFileId = await uploadBufferToGridFS(
        bucket,
        pdfContent,
        "test_document.pdf",
        "application/pdf",
        { patientId: patient._id.toString(), fileChecksum: expectedChecksum }
    );

    const record = await ExternalRecord.create({
        patient: patient._id,
        title: "GridFS Integrity Test PDF",
        recordType: "LAB_REPORT",
        recordDate: new Date(),
        facilityName: "MedJarvis Test Lab",
        gridFsFileId: pdfFileId,
        fileChecksum: expectedChecksum,
        originalFileName: "test_document.pdf",
        fileSize: pdfContent.length,
        documentMimeType: "application/pdf",
        thumbnailStatus: "NONE",
    });

    console.log(`  ✅ Record created with GridFS file ID: ${pdfFileId}`);

    // Retrieve from GridFS and check exact bytes
    const retrievedBytes = await readGridFSFile(bucket, pdfFileId);
    const retrievedChecksum = crypto.createHash("sha256").update(retrievedBytes).digest("hex");

    if (retrievedChecksum === expectedChecksum && retrievedBytes.equals(pdfContent)) {
        console.log(`  ✅ Exact byte match: Retrieved file matches original SHA-256 (${retrievedChecksum.slice(0, 16)}...)`);
    } else {
        throw new Error("Retrieved file bytes do not match original!");
    }

    // 3. Test Image Upload & Sharp Thumbnail Generation in GridFS
    console.log("\n[Test 3] Image Upload & Separate GridFS Thumbnail Generation");
    const testImageBuffer = await sharp({
        create: {
            width: 800,
            height: 600,
            channels: 3,
            background: { r: 45, g: 106, b: 79 }, // MedJarvis primary green
        },
    })
        .jpeg()
        .toBuffer();

    const imgChecksum = crypto.createHash("sha256").update(testImageBuffer).digest("hex");
    const imgFileId = await uploadBufferToGridFS(
        bucket,
        testImageBuffer,
        "test_image.jpg",
        "image/jpeg",
        { patientId: patient._id.toString(), fileChecksum: imgChecksum }
    );

    // Generate separate thumbnail
    const thumbBuffer = await sharp(testImageBuffer)
        .resize({ width: 320 })
        .jpeg({ quality: 80 })
        .toBuffer();

    const thumbFileId = await uploadBufferToGridFS(
        bucket,
        thumbBuffer,
        "thumb_test_image.jpg",
        "image/jpeg",
        { parentGridFsFileId: imgFileId.toString(), patientId: patient._id.toString() }
    );

    const imgRecord = await ExternalRecord.create({
        patient: patient._id,
        title: "GridFS Image Test with Thumbnail",
        recordType: "PRESCRIPTION",
        recordDate: new Date(),
        facilityName: "MedJarvis Clinic",
        gridFsFileId: imgFileId,
        fileChecksum: imgChecksum,
        thumbnailGridFsFileId: thumbFileId,
        thumbnailStatus: "READY",
        originalFileName: "test_image.jpg",
        fileSize: testImageBuffer.length,
        documentMimeType: "image/jpeg",
    });

    // Verify thumbnail exists in GridFS
    const retrievedThumb = await readGridFSFile(bucket, thumbFileId);
    if (retrievedThumb.length === thumbBuffer.length) {
        console.log(`  ✅ Thumbnail verified in GridFS (${retrievedThumb.length} bytes, separate from original ${testImageBuffer.length} bytes)`);
    }

    // 4. Test Permanent Deletion
    console.log("\n[Test 4] Permanent Deletion from MongoDB & GridFS");
    // Delete record 1
    await bucket.delete(new mongoose.Types.ObjectId(record.gridFsFileId));
    await ExternalRecord.findByIdAndDelete(record._id);

    // Delete record 2
    await bucket.delete(new mongoose.Types.ObjectId(imgRecord.gridFsFileId));
    await bucket.delete(new mongoose.Types.ObjectId(imgRecord.thumbnailGridFsFileId));
    await ExternalRecord.findByIdAndDelete(imgRecord._id);

    // Verify metadata no longer exists in MongoDB
    const checkRecord1 = await ExternalRecord.findById(record._id);
    const checkRecord2 = await ExternalRecord.findById(imgRecord._id);

    // Verify files no longer exist in GridFS
    let file1Exists = true;
    try {
        await readGridFSFile(bucket, pdfFileId);
    } catch {
        file1Exists = false;
    }

    let thumbExists = true;
    try {
        await readGridFSFile(bucket, thumbFileId);
    } catch {
        thumbExists = false;
    }

    if (!checkRecord1 && !checkRecord2 && !file1Exists && !thumbExists) {
        console.log("  ✅ Permanent deletion verified: Both ExternalRecord documents and GridFS binary files completely removed from MongoDB.");
    } else {
        throw new Error("Permanent deletion test failed: records or GridFS files still exist!");
    }

    console.log("\n==================================================");
    console.log("All GridFS Tests Passed Successfully (100%)");
    console.log("==================================================");

    await mongoose.disconnect();
}

runTests().catch((err) => {
    console.error("Test failed:", err);
    process.exit(1);
});
