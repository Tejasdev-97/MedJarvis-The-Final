import express from "express";
import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";

import {
    requestAccess,
    approveAccess,
    denyAccess,
    revokeAccess,
    useConsentPin,
    emergencyAccess,
    getMyPatients,
    getGrantsForPatient,
    getPendingRequests,
    getAccessLedger,
    setupConsentPin,
    getExternalRecordsForGrant,
    resolveProviderForQr,
    grantViaProviderQr,
    getPatientAccessStatus,
} from "../controllers/accessGrantController.js";

const router = express.Router();

// ============================================================
// PROVIDER ROUTES
// ============================================================

// Request consent from a patient
router.post(
    "/request",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    requestAccess
);

// Physical consent PIN fallback
router.post(
    "/consent-pin",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Ambulance Staff"
    ),
    useConsentPin
);

// Emergency break-glass (policy & authorisedRoles enforced inside controller)
router.post(
    "/emergency",
    protect,
    authorizeRoles(
        "Ambulance Staff",
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Super Admin"
    ),
    emergencyAccess
);

// Get MY patients (patients who granted this provider access)
router.get(
    "/my-patients",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Ambulance Staff",
        "Super Admin"
    ),
    getMyPatients
);

// Get current provider's non-clinical permission status for a patient
router.get(
    "/patient-status/:patientId",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Hospital Manager",
        "Ambulance Staff",
        "Super Admin"
    ),
    getPatientAccessStatus
);

// ============================================================
// PATIENT ROUTES
// ============================================================

// View pending access requests
router.get(
    "/pending",
    protect,
    authorizeRoles("Patient"),
    getPendingRequests
);

// View all active grants (privacy dashboard)
router.get(
    "/my-grants",
    protect,
    authorizeRoles("Patient"),
    getGrantsForPatient
);

// Full access ledger (audit trail)
router.get(
    "/ledger",
    protect,
    authorizeRoles("Patient"),
    getAccessLedger
);

// Setup / rotate consent PIN
router.post(
    "/setup-pin",
    protect,
    authorizeRoles("Patient"),
    setupConsentPin
);

// Workflow B: Patient verifies a Provider QR & grants direct consent
router.get(
    "/provider/:providerId",
    protect,
    authorizeRoles("Patient"),
    resolveProviderForQr
);

router.post(
    "/grant-via-qr",
    protect,
    authorizeRoles("Patient"),
    grantViaProviderQr
);

// Approve a pending request
router.patch(
    "/:grantId/approve",
    protect,
    authorizeRoles("Patient"),
    approveAccess
);

// Deny a pending request
router.patch(
    "/:grantId/deny",
    protect,
    authorizeRoles("Patient"),
    denyAccess
);

// Revoke an active grant
router.patch(
    "/:grantId/revoke",
    protect,
    authorizeRoles("Patient"),
    revokeAccess
);

// Get patient's external records for a pending grant (document selection step)
router.get(
    "/:grantId/external-records",
    protect,
    authorizeRoles("Patient"),
    getExternalRecordsForGrant
);

export default router;
