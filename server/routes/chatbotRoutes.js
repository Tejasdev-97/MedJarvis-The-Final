import express from "express";
import protect from "../middleware/authMiddleware.js";
import {
    sendChatbotMessage,
    sendPublicChatbotMessage,
    getMyChatSession,
    clearMyChatSession,
} from "../controllers/chatbotController.js";

const router = express.Router();

// Authenticated personalised RAG chatbot (all 6 roles)
router.post("/message", protect, sendChatbotMessage);
router.get("/session", protect, getMyChatSession);
router.post("/logout", protect, clearMyChatSession);

// Public website FAQ endpoint for Landing / Login pages (zero personal DB access)
router.post("/public", sendPublicChatbotMessage);

export default router;

