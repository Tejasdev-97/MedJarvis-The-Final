import express from "express";
import multer from "multer";
import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";
import requirePatientAccess from "../middleware/requirePatientAccess.js";
import upload from "../middleware/uploadMiddleware.js";

import {
    addExternalRecord,
    getExternalRecords,
    getExternalRecord,
    previewExternalRecord,
    thumbnailExternalRecord,
    verifyExternalRecord,
    deleteExternalRecord,
} from "../controllers/externalRecordController.js";

const router = express.Router();

// ============================================================
// PATIENT: Add external record (GridFS upload + optional thumbnail)
// ============================================================
router.post(
    "/",
    protect,
    authorizeRoles("Patient", "Doctor", "Health Worker", "Hospital Manager", "Super Admin"),
    upload.fields([
        { name: "document", maxCount: 1 },
        { name: "thumbnail", maxCount: 1 },
    ]),
    addExternalRecord
);

// ============================================================
// PATIENT: Get their own records
// STAFF: Get records for a specific patient (consent-gated)
// ============================================================

// Patient self-route
router.get(
    "/my",
    protect,
    authorizeRoles("Patient"),
    getExternalRecords
);

// Staff route — patientId in params, consent required
router.get(
    "/patient/:patientId",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    requirePatientAccess({ scope: "EXTERNAL_RECORDS" }),
    getExternalRecords
);

// ============================================================
// GET SINGLE RECORD
// ============================================================
router.get(
    "/:id",
    protect,
    authorizeRoles(
        "Patient",
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    getExternalRecord
);

// ============================================================
// PREVIEW (authenticated private GridFS binary stream)
// ============================================================
router.get(
    "/:id/preview",
    protect,
    authorizeRoles(
        "Patient",
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    previewExternalRecord
);

// ============================================================
// THUMBNAIL (authenticated private GridFS thumbnail stream)
// ============================================================
router.get(
    "/:id/thumbnail",
    protect,
    authorizeRoles(
        "Patient",
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    thumbnailExternalRecord
);

// ============================================================
// VERIFY A RECORD  (clinical staff only)
// ============================================================
router.patch(
    "/:id/verify",
    protect,
    authorizeRoles("Doctor", "Hospital Manager", "Super Admin"),
    verifyExternalRecord
);

// ============================================================
// DELETE  (Patient only — Permanent MongoDB + GridFS deletion)
// ============================================================
router.delete(
    "/:id",
    protect,
    authorizeRoles("Patient"),
    deleteExternalRecord
);

// ============================================================
// Multer error handler — converts file-upload errors to 400
// ============================================================
// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
    if (
        err instanceof multer.MulterError ||
        err?.message?.includes("not allowed") ||
        err?.message?.includes("File validation failed")
    ) {
        return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
});

export default router;
