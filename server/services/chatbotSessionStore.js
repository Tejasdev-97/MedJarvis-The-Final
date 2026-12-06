import crypto from "crypto";

// Per-JWT session in-memory chat history (strictly isolated by hashed token + profileId)
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_TURNS_PER_SESSION = 10;
const RATE_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 25;

const sessionStore = new Map();
const rateLimitStore = new Map();

function hashSessionKey(token, profileId) {
    return crypto
        .createHash("sha256")
        .update(`${profileId || "anon"}::${token || ""}`)
        .digest("hex");
}

function pruneExpiredSessions() {
    const now = Date.now();
    for (const [k, v] of sessionStore.entries()) {
        if (now - v.lastAccessedAt > SESSION_TTL_MS) {
            sessionStore.delete(k);
        }
    }
}

export function getChatSessionHistory(token, profileId) {
    pruneExpiredSessions();
    const key = hashSessionKey(token, profileId);
    const entry = sessionStore.get(key);
    if (!entry) return [];
    if (String(entry.profileId) !== String(profileId)) return [];
    entry.lastAccessedAt = Date.now();
    return [...entry.messages];
}

export function appendChatSessionTurn(token, profileId, userText, assistantText) {
    pruneExpiredSessions();
    const key = hashSessionKey(token, profileId);
    const existing = sessionStore.get(key) || {
        profileId: String(profileId),
        messages: [],
        lastAccessedAt: Date.now(),
    };

    const nextMessages = [
        ...existing.messages,
        { role: "user", text: String(userText || "").slice(0, 1500) },
        { role: "model", text: String(assistantText || "").slice(0, 2500) },
    ].slice(-MAX_TURNS_PER_SESSION);

    sessionStore.set(key, {
        profileId: String(profileId),
        messages: nextMessages,
        lastAccessedAt: Date.now(),
    });
}

export function clearChatSession(token, profileId) {
    if (!token) return;
    const key = hashSessionKey(token, profileId);
    sessionStore.delete(key);
}

export function checkChatRateLimit(rateKey) {
    const now = Date.now();
    const timestamps = (rateLimitStore.get(rateKey) || []).filter(
        (ts) => now - ts < RATE_WINDOW_MS
    );

    if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
        rateLimitStore.set(rateKey, timestamps);
        return false;
    }

    timestamps.push(now);
    rateLimitStore.set(rateKey, timestamps);
    return true;
}

