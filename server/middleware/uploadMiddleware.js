import multer from "multer";
import path from "path";

// ============================================================
// UPLOAD MIDDLEWARE — SECURE MEMORY BUFFER FOR GRIDFS
//
// Uses multer.memoryStorage() so binary files never touch the
// host filesystem. Files are validated (extensions, MIME, magic
// bytes) and streamed directly into MongoDB GridFS.
//
// Supported types:
//   - PDF (application/pdf)
//   - JPEG / JPG (image/jpeg)
//   - PNG (image/png)
//
// Hard limits:
//   - 10 MB maximum file size
// ============================================================

const ALLOWED_MIME = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
]);

const ALLOWED_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png"]);

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// ── In-Memory Storage ─────────────────────────────────────────
const storage = multer.memoryStorage();

// ── MIME + Extension Filter ───────────────────────────────────
function fileFilter(_req, file, cb) {
    const ext  = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype.toLowerCase();

    if (!ALLOWED_MIME.has(mime)) {
        return cb(
            new Error(
                `File type "${mime}" is not allowed. Only PDF, JPG, and PNG are accepted.`
            ),
            false
        );
    }

    if (!ALLOWED_EXT.has(ext)) {
        return cb(
            new Error(
                `File extension "${ext}" is not allowed. Only .pdf, .jpg, .jpeg, and .png are accepted.`
            ),
            false
        );
    }

    cb(null, true);
}

// ── Multer instance ───────────────────────────────────────────
const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_SIZE_BYTES,
        files: 2, // allows "document" and optional "thumbnail"
    },
});

// ── Magic Bytes Validation ────────────────────────────────────
/**
 * Verifies that the buffer starts with the canonical signature
 * matching its claimed MIME type.
 *
 * @param {Buffer} buffer
 * @param {string} claimedMime
 * @returns {{ valid: boolean, detectedMime: string, error?: string }}
 */
export function validateMagicBytes(buffer, claimedMime) {
    if (!buffer || buffer.length < 4) {
        return { valid: false, detectedMime: "", error: "File buffer is empty or corrupted." };
    }

    const mime = (claimedMime || "").toLowerCase();

    // PDF: %PDF- (0x25 0x50 0x44 0x46)
    if (
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46
    ) {
        if (mime !== "application/pdf") {
            return {
                valid: false,
                detectedMime: "application/pdf",
                error: `File signature is PDF but claimed MIME type is ${claimedMime}.`,
            };
        }
        return { valid: true, detectedMime: "application/pdf" };
    }

    // JPEG: 0xFF 0xD8 0xFF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        if (mime !== "image/jpeg" && mime !== "image/jpg") {
            return {
                valid: false,
                detectedMime: "image/jpeg",
                error: `File signature is JPEG but claimed MIME type is ${claimedMime}.`,
            };
        }
        return { valid: true, detectedMime: "image/jpeg" };
    }

    // PNG: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
    if (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
    ) {
        if (mime !== "image/png") {
            return {
                valid: false,
                detectedMime: "image/png",
                error: `File signature is PNG but claimed MIME type is ${claimedMime}.`,
            };
        }
        return { valid: true, detectedMime: "image/png" };
    }

    return {
        valid: false,
        detectedMime: "",
        error: "File content does not match any allowed format (PDF, JPG, PNG).",
    };
}

export default upload;
