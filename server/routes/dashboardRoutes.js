import express from "express";

import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";

import {
    getDashboardStats,
    getAuditLogs,
    getAdminNotifications,
    markNotificationsRead,
    dismissNotifications,
} from "../controllers/dashboardController.js";

const router = express.Router();

router.get(
    "/stats",
    protect,
    authorizeRoles(
        "Super Admin",
        "Hospital Manager",
        "Doctor",
        "Health Worker",
        "Ambulance Staff",
        "Patient"
    ),
    getDashboardStats
);

router.get(
    "/audit-logs",
    protect,
    authorizeRoles("Super Admin"),
    getAuditLogs
);

router.get(
    "/notifications",
    protect,
    authorizeRoles("Super Admin"),
    getAdminNotifications
);

router.post(
    "/notifications/mark-read",
    protect,
    authorizeRoles("Super Admin"),
    markNotificationsRead
);

router.post(
    "/notifications/dismiss",
    protect,
    authorizeRoles("Super Admin"),
    dismissNotifications
);

export default router;