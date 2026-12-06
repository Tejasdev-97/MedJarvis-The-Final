import express from "express";
import protect from "../middleware/authMiddleware.js";
import authorizeRoles from "../middleware/roleMiddleware.js";
import { dispatchEmergencySms } from "../services/emergencyCommunicationService.js";

const router = express.Router();

router.post("/test", protect, authorizeRoles("Super Admin"), async (req, res) => {
    try {
        const { phone, message } = req.body;

        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Phone number is required",
            });
        }

        const result = await dispatchEmergencySms({
            phone,
            message:
                message ||
                "MedJarvis Test Alert: SMS communication is working.",
            req,
            body: req.body,
        });

        if (result.mocked) {
            return res.json({
                success: true,
                mocked: true,
                message: "SMS intercepted by mock safety guard (no external SMS sent)",
                data: {
                    provider: result.provider,
                    smsStatus: result.smsStatus,
                    requestId: result.requestId,
                    payloadPreview: result.payloadPreview,
                },
            });
        }

        if (!process.env.FAST2SMS_API_KEY) {
            return res.status(500).json({
                success: false,
                message: "FAST2SMS_API_KEY is missing",
            });
        }

        if (!result.ok) {
            return res.status(400).json({
                success: false,
                message: "Fast2SMS rejected the request",
                data: result.raw,
            });
        }

        return res.json({
            success: true,
            mocked: false,
            message: "SMS sent successfully",
            data: result.raw,
        });
    } catch (error) {
        console.error("SMS TEST ERROR:", error);

        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
});

export default router;