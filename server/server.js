import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createServer } from "http";
import { Server } from "socket.io";
import jwt from "jsonwebtoken";

import connectDB from "./config/db.js";

// Models
import Band from "./models/Band.js";
import MonitoringSession from "./models/MonitoringSession.js";

// Routes
import healthCardRoutes from "./routes/healthCardRoutes.js";
import prescriptionRoutes from "./routes/prescriptionRoutes.js";
import medicalTimelineRoutes from "./routes/medicalTimelineRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import smsTestRoutes from "./routes/smsTestRoutes.js";
import emergencyRoutes from "./routes/emergencyRoutes.js";

import patientRoutes from "./routes/patientRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import vitalsRoutes from "./routes/vitalsRoutes.js";
import bulkRoutes from "./routes/bulkRoutes.js";
import translationRoutes from "./routes/translationRoutes.js";
import visitRoutes from "./routes/visitRoutes.js";
import accessGrantRoutes from "./routes/accessGrantRoutes.js";
import externalRecordRoutes from "./routes/externalRecordRoutes.js";
import hospitalRoutes from "./routes/hospitalRoutes.js";
import emergencyAccessRoutes from "./routes/emergencyAccessRoutes.js";
import chatbotRoutes from "./routes/chatbotRoutes.js";
import navigationRoutes from "./routes/navigationRoutes.js";
import { reconcileIncompleteDeletions } from "./controllers/externalRecordController.js";

import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

// ============================================================
// REUSABLE PHYSICAL BAND BOOTSTRAP
// ============================================================
// Registers the single physical MedJarvis band automatically.
//
// Band ID: BAND-MJ-001
//
// The band is reusable across multiple patients.
// It is NOT permanently assigned to any patient.
//
// Before starting the server:
// 1. Check whether the band already exists.
// 2. Create it if it does not exist.
// 3. Preserve its In Use status if an active session exists.
// 4. Recover stale In Use status if no active session exists.
// ============================================================

async function bootstrapPhysicalBand() {
    const bandId = "BAND-MJ-001";

    try {
        let band = await Band.findOne({ bandId });

        if (!band) {
            band = await Band.create({
                bandId,
                name: "MedJarvis Smart Band 001",
                status: "Available",
                isActive: true,
            });

            console.log(
                `✅ Bootstrap: Physical wearable band registered (${bandId})`
            );

            return;
        }

        // Check whether this band currently has an active session.
        const activeSession = await MonitoringSession.findOne({
            band: band._id,
            status: "active",
        });

        // Do not release the band if a monitoring session is active.
        if (!activeSession && band.status === "In Use") {
            band.status = "Available";
            await band.save();

            console.log(
                `🔄 Bootstrap: Recovered stale band status (${bandId})`
            );
        }

        console.log(
            `ℹ️ Bootstrap: Physical wearable band ${bandId} verified (Status: ${band.status})`
        );
    } catch (error) {
        // Fail startup if the band cannot be verified.
        // This prevents the application from accepting monitoring
        // requests when the physical band is not initialized.
        console.error(
            "❌ Physical band bootstrap failed:",
            error.message
        );

        throw error;
    }
}

// ============================================================
// EXPRESS APPLICATION
// ============================================================

const app = express();

const httpServer = createServer(app);

// ============================================================
// SOCKET.IO CONFIGURATION
// ============================================================

const io = new Server(httpServer, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"],
    },
});

app.set("io", io);

// ============================================================
// SOCKET.IO JWT AUTHENTICATION MIDDLEWARE
// Verifies JWT from socket.handshake.auth.token.
// Patients connecting for wearable alerts may omit token;
// they receive a "guest" role and cannot join staff rooms.
// ============================================================

io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
        // Allow guest connections (patients with no token for fallAlert room)
        socket.user = null;
        return next();
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        socket.user = {
            accountId: decoded.accountId,
            profileId: decoded.profileId,
            role: decoded.role,
        };
        return next();
    } catch (err) {
        // Reject connections with an invalid/expired token
        return next(new Error("Authentication error: invalid token"));
    }
});

io.on("connection", (socket) => {
    console.log("🔌 Socket connected:", socket.id, socket.user?.role || "guest");

    // ── Ambulance Staff: auto-join staff room ────────────────
    if (socket.user?.role === "Ambulance Staff") {
        socket.join("ambulance_staff");
        console.log(
            `🚑 Ambulance Staff joined room: ambulance_staff (${socket.user.profileId})`
        );
    }

    // ── Super Admin: auto-join super admin room ──────────────
    if (socket.user?.role === "Super Admin") {
        socket.join("super_admin");
        console.log(
            `🛡️ Super Admin joined room: super_admin (${socket.user.profileId})`
        );
    }

    // ── Patient wearable room (preserved — existing behavior) ─
    socket.on("joinPatient", (patientId) => {
        if (patientId) {
            socket.join(`patient_${patientId}`);
            console.log(
                `📡 Patient room joined: ${patientId}`
            );
        }
    });

    // ── Ambulance joins specific incident room ───────────────
    socket.on("joinIncident", (eventId) => {
        if (eventId && socket.user?.role === "Ambulance Staff") {
            socket.join(`incident_${eventId}`);
            console.log(
                `🚑 Incident room joined: incident_${eventId} by ${socket.user.profileId}`
            );
        }
    });

    // ── Ambulance location update ────────────────────────────
    // Ambulance staff emits real-time GPS to incident room.
    // Backend validates ownership before forwarding, and returns an explicit
    // acknowledgement callback confirming persistence/delivery.
    socket.on("ambulanceLocationUpdate", async (data, ackCallback) => {
        if (!socket.user || socket.user.role !== "Ambulance Staff") {
            if (typeof ackCallback === "function") {
                ackCallback({ success: false, message: "Unauthorized role" });
            }
            return;
        }
        if (!data?.eventId || typeof data.lat !== "number" || typeof data.lon !== "number") {
            if (typeof ackCallback === "function") {
                ackCallback({ success: false, message: "Invalid payload parameters" });
            }
            return;
        }

        try {
            const EmergencyEvent = (await import("./models/EmergencyEvent.js")).default;
            const event = await EmergencyEvent.findById(data.eventId)
                .select("assignedAmbulance")
                .lean();

            if (
                event &&
                event.assignedAmbulance?.toString() === socket.user.profileId?.toString()
            ) {
                socket.to(`incident_${data.eventId}`).emit("ambulanceLocation", {
                    eventId: data.eventId,
                    lat: data.lat,
                    lon: data.lon,
                    accuracy: data.accuracy || null,
                    timestamp: Date.now(),
                });

                if (typeof ackCallback === "function") {
                    ackCallback({ success: true, timestamp: Date.now() });
                }
            } else {
                if (typeof ackCallback === "function") {
                    ackCallback({
                        success: false,
                        message: "Not assigned to this emergency incident",
                    });
                }
            }
        } catch (err) {
            console.warn("ambulanceLocationUpdate error:", err.message);
            if (typeof ackCallback === "function") {
                ackCallback({ success: false, message: err.message });
            }
        }
    });

    socket.on("disconnect", () => {
        console.log("🔌 Socket disconnected:", socket.id);
    });
});

// ============================================================
// MIDDLEWARE
// ============================================================

app.use(cors());

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true,
    })
);

// ============================================================
// ROOT ROUTE
// ============================================================

app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "🚀 MedJarvis Backend Running",
    });
});

// ============================================================
// API ROUTES
// ============================================================

app.use("/api/ai", aiRoutes);

app.use("/api/auth", authRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use("/api/profiles", profileRoutes);

app.use("/api/patients", patientRoutes);

app.use("/api/health-card", healthCardRoutes);

app.use("/api/prescriptions", prescriptionRoutes);

app.use("/api/timeline", medicalTimelineRoutes);

app.use("/api/vitals", vitalsRoutes);

app.use("/api/sms-test", smsTestRoutes);

app.use("/api/emergency", emergencyRoutes);

app.use("/api/bulk", bulkRoutes);

app.use("/api/translation", translationRoutes);

app.use("/api/visits", visitRoutes);

app.use("/api/access-grants", accessGrantRoutes);

app.use("/api/emergency-access", emergencyAccessRoutes);

app.use("/api/chatbot", chatbotRoutes);

app.use("/api/external-records", externalRecordRoutes);

app.use("/api/hospitals", hospitalRoutes);

app.use("/api/navigation", navigationRoutes);

// ============================================================
// VITALS TEST ROUTE
// ============================================================

app.get("/api/vitals-test", (req, res) => {
    res.json({
        success: true,
        message: "SERVER.JS VITALS TEST WORKING",
    });
});

// ============================================================
// 404 HANDLER
// ============================================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route Not Found",
    });
});

// ============================================================
// SERVER STARTUP
// ============================================================

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // Step 1: Connect to MongoDB.
        console.log("⏳ Connecting to MongoDB...");

        await connectDB();

        console.log("✅ MongoDB connected successfully.");

        // Reconcile any interrupted GridFS deletions
        await reconcileIncompleteDeletions();

        // Step 2: Register or verify the reusable physical band.
        console.log("⏳ Initializing MedJarvis wearable band...");

        await bootstrapPhysicalBand();

        console.log("✅ Wearable initialization completed.");

        // Step 3: Start accepting HTTP requests only after
        // MongoDB and wearable initialization are successful.
        httpServer.listen(PORT, "0.0.0.0", () => {
            console.log("----------------------------------------");
            console.log("🚀 MedJarvis Backend Started Successfully");
            console.log("----------------------------------------");
            console.log(`✅ Local: http://localhost:${PORT}`);
            console.log(`✅ LAN:   http://10.210.70.183:${PORT}`);
            console.log(`✅ Band:  BAND-MJ-001`);
            console.log("----------------------------------------");
        });
    } catch (error) {
        console.error(
            "❌ MedJarvis startup failed:",
            error.message
        );

        process.exit(1);
    }
}

// Start the application.
startServer();