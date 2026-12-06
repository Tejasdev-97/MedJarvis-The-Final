import { GoogleGenAI } from "@google/genai";

export async function generateGeminiResponse({
    prompt,
    apiKey,
    model,
}) {
    const finalKey =
        apiKey ||
        process.env.GEMINI_API_KEY ||
        process.env.GEMINI_KEY;

    if (!finalKey) {
        return {
            success: false,
            message: "Gemini API key not configured.",
        };
    }

    try {
        const ai = new GoogleGenAI({
            apiKey: finalKey,
        });

        const selectedModel =
            model ||
            process.env.GEMINI_MODEL ||
            "gemini-2.0-flash";

        let response;
        try {
            response = await ai.models.generateContent({
                model: selectedModel,
                contents: prompt,
            });
        } catch (modelErr) {
            console.warn(
                `Gemini model ${selectedModel} failed, trying gemini-2.0-flash fallback:`,
                modelErr.message
            );
            response = await ai.models.generateContent({
                model: "gemini-2.0-flash",
                contents: prompt,
            });
        }

        return {
            success: true,
            text: response.text,
        };
    } catch (err) {
        console.error("========== GEMINI ERROR ==========");
        console.error(err.message || err);
        console.error("==================================");

        return {
            success: false,
            message: err.message || "Gemini request failed.",
        };
    }
}

/**
 * Dedicated scoped Gemini helper for the MedJarvis Personalised RAG Chatbot.
 * Strictly uses backend server environment API key (never accepts or exposes client keys).
 * Separate from generateGeminiResponse so AI Health Summary remains isolated.
 */
export async function generateChatbotGeminiResponse({
    systemInstruction,
    contents,
    model,
}) {
    const serverKey = process.env.GEMINI_API_KEY || process.env.GEMINI_KEY;

    if (!serverKey) {
        return {
            success: false,
            code: "GEMINI_NOT_CONFIGURED",
            message: "Chatbot AI service is unavailable because the server Gemini key is not configured.",
        };
    }

    const ai = new GoogleGenAI({ apiKey: serverKey });
    const primaryModel = model || process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const modelsToTry = primaryModel === "gemini-2.0-flash"
        ? ["gemini-2.0-flash"]
        : [primaryModel, "gemini-2.0-flash"];

    let lastErr = null;
    for (const candidateModel of modelsToTry) {
        try {
            const response = await ai.models.generateContent({
                model: candidateModel,
                contents,
                config: {
                    systemInstruction,
                    temperature: 0.25,
                    maxOutputTokens: 700,
                },
            });
            const text = (response?.text || "").trim();
            if (text) {
                return {
                    success: true,
                    text,
                    model: candidateModel,
                };
            }
        } catch (err) {
            lastErr = err;
            console.warn(`Chatbot Gemini model ${candidateModel} error:`, err?.message || "unknown");
        }
    }

    return {
        success: false,
        code: "GEMINI_REQUEST_FAILED",
        message: lastErr?.message?.toLowerCase().includes("quota") || lastErr?.status === 429
            ? "MedJarvis AI assistant is temporarily busy due to Gemini rate limits. Please try again shortly."
            : "MedJarvis AI assistant could not reach the Gemini service right now. Please try again in a moment.",
    };
}