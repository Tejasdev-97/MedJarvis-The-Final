// ============================================================
// NAVIGATION ROUTES
// Backend proxy for Nominatim geocoding and OSRM routing.
// All requests must be authenticated.
// ============================================================

import express from "express";
import protect from "../middleware/authMiddleware.js";
import { geocodeAddress } from "../services/geocodingService.js";
import { getRoute, getDistanceTable } from "../services/routingService.js";

const router = express.Router();

// ── GET /api/navigation/geocode?q=address ────────────────────
// Geocode a free-text address via Nominatim.
// Protected — available to all authenticated roles.
router.get("/geocode", protect, async (req, res) => {
    try {
        const q = req.query.q;
        if (!q || !q.trim()) {
            return res.status(400).json({
                success: false,
                message: "Query parameter 'q' is required.",
            });
        }

        const candidates = await geocodeAddress(q);

        if (!candidates || candidates.length === 0) {
            return res.json({
                success: true,
                data: [],
                message: "No results found.",
            });
        }

        return res.json({ success: true, data: candidates });
    } catch (err) {
        console.error("Geocode route error:", err.message);
        return res.status(500).json({
            success: false,
            message: "Geocoding service unavailable.",
        });
    }
});

// ── GET /api/navigation/route?originLat=&originLon=&destLat=&destLon= ──
// Get road route via OSRM.
// Protected — available to all authenticated roles.
router.get("/route", protect, async (req, res) => {
    try {
        const { originLat, originLon, destLat, destLon } = req.query;

        const oLat = parseFloat(originLat);
        const oLon = parseFloat(originLon);
        const dLat = parseFloat(destLat);
        const dLon = parseFloat(destLon);

        if (
            isNaN(oLat) || isNaN(oLon) ||
            isNaN(dLat) || isNaN(dLon)
        ) {
            return res.status(400).json({
                success: false,
                message: "originLat, originLon, destLat, destLon must be valid numbers.",
            });
        }

        const route = await getRoute(oLon, oLat, dLon, dLat);

        return res.json({ success: true, data: route });
    } catch (err) {
        console.error("Route endpoint error:", err.message);
        return res.status(500).json({
            success: false,
            message: "Routing service unavailable.",
        });
    }
});

// ── GET /api/navigation/table ─────────────────────────────────
// Get distance/duration table (one origin → many destinations).
// Body: { origin: { lat, lon }, destinations: [{ lat, lon }] }
// Protected — Ambulance Staff primarily.
router.post("/table", protect, async (req, res) => {
    try {
        const { origin, destinations } = req.body;

        if (
            !origin ||
            typeof origin.lat !== "number" ||
            typeof origin.lon !== "number"
        ) {
            return res.status(400).json({
                success: false,
                message: "origin must have lat and lon numbers.",
            });
        }

        if (!Array.isArray(destinations) || destinations.length === 0) {
            return res.status(400).json({
                success: false,
                message: "destinations must be a non-empty array.",
            });
        }

        const result = await getDistanceTable(origin, destinations);

        return res.json({ success: true, data: result });
    } catch (err) {
        console.error("Table endpoint error:", err.message);
        return res.status(500).json({
            success: false,
            message: "Distance table service unavailable.",
        });
    }
});

export default router;

