import express from "express";
import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";
import requirePatientAccess from "../middleware/requirePatientAccess.js";
import {
    getEmergencyConfig,
    updateEmergencyConfig,
    grantEmergencyAccess,
    getEmergencyPatientPacket,
    getPatientEmergencyNotifications,
    acknowledgePatientNotification,
} from "../controllers/emergencyAccessController.js";

const router = express.Router();

// Configuration (Super Admin full settings; clinical roles runtime policy status)
router.get(
    "/config",
    protect,
    authorizeRoles(
        "Super Admin",
        "Doctor",
        "Health Worker",
        "Ambulance Staff",
        "Hospital Manager"
    ),
    getEmergencyConfig
);

router.put(
    "/config",
    protect,
    authorizeRoles("Super Admin"),
    updateEmergencyConfig
);

// Grant break-glass emergency access (backend verifies enabled state + allowedRoles)
router.post(
    "/grant",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Ambulance Staff",
        "Hospital Manager"
    ),
    grantEmergencyAccess
);

// Retrieve filtered emergency patient packet
router.get(
    "/patient/:patientId",
    protect,
    authorizeRoles(
        "Doctor",
        "Health Worker",
        "Ambulance Staff",
        "Hospital Manager",
        "Super Admin"
    ),
    requirePatientAccess({ audit: true }),
    getEmergencyPatientPacket
);

// Patient emergency access alert notifications
router.get(
    "/notifications",
    protect,
    authorizeRoles("Patient"),
    getPatientEmergencyNotifications
);

router.post(
    "/notifications/:notificationId/acknowledge",
    protect,
    authorizeRoles("Patient"),
    acknowledgePatientNotification
);

export default router;

