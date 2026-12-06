import express from "express";

import {
    createEmergencyEvent,
    resolveEmergencyEvent,
    getEmergencyEvent,
    getActiveEmergencies,
    getMyAssignedCase,
    acceptEmergencyCase,
    updateTransportStatus,
    updateDestination,
    addHandover,
    getEmergencyHistory,
} from "../controllers/emergencyController.js";

import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";

const router = express.Router();

// ── PUBLIC (ESP32 / frontend) ─────────────────────────────────
// No auth — ESP32 posts directly; frontend posts bandId + GPS
router.post("/", createEmergencyEvent);

// ── AMBULANCE STAFF ───────────────────────────────────────────
// Feed of unassigned active emergencies
router.get(
    "/active",
    protect,
    authorizeRoles("Ambulance Staff"),
    getActiveEmergencies
);

// Ambulance Staff's currently assigned case
router.get(
    "/my-case",
    protect,
    authorizeRoles("Ambulance Staff"),
    getMyAssignedCase
);

// Completed case history
router.get(
    "/history",
    protect,
    authorizeRoles("Ambulance Staff"),
    getEmergencyHistory
);

// Accept a specific case (atomic)
router.patch(
    "/:id/accept",
    protect,
    authorizeRoles("Ambulance Staff"),
    acceptEmergencyCase
);

// Update transport lifecycle status
router.patch(
    "/:id/status",
    protect,
    authorizeRoles("Ambulance Staff"),
    updateTransportStatus
);

// Set destination hospital
router.patch(
    "/:id/destination",
    protect,
    authorizeRoles("Ambulance Staff"),
    updateDestination
);

// Record patient handover
router.patch(
    "/:id/handover",
    protect,
    authorizeRoles("Ambulance Staff"),
    addHandover
);

// ── GENERAL PROTECTED ─────────────────────────────────────────
// Frontend → resolve emergency (requires auth)
router.patch("/:eventId/resolve", protect, resolveEmergencyEvent);

// Frontend → get event details (requires auth)
router.get("/:eventId", protect, getEmergencyEvent);

export default router;
