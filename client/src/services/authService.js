import api from "./api";
import { logoutChatbotSession } from "./chatbotService";
import {
    clearTrackedLocation,
    stopLocationWatcher,
} from "../utils/patientLocationTracker";

export const VALID_ROLES = [
    "Super Admin",
    "Hospital Manager",
    "Doctor",
    "Health Worker",
    "Ambulance Staff",
    "Patient",
];

const SELECTION_TOKEN_KEY = "mj_selection_token";

export const loginUser = async (phone, pin) => {
    const response = await api.post("/auth/login", {
        phone: String(phone || "").trim(),
        pin: String(pin || "").trim(),
    });

    return response.data;
};

export const selectProfile = async (profileId) => {
    const selectionToken =
        sessionStorage.getItem(SELECTION_TOKEN_KEY) || undefined;
    const { data } = await api.post("/auth/select-profile", {
        profileId,
        ...(selectionToken ? { selectionToken } : {}),
    });

    return data;
};

export const fetchMyProfiles = async () => {
    const { data } = await api.get("/auth/my-profiles");
    return data;
};

export const saveSelectionToken = (selectionToken) => {
    if (typeof selectionToken === "string" && selectionToken.length > 0) {
        sessionStorage.setItem(SELECTION_TOKEN_KEY, selectionToken);
    } else {
        sessionStorage.removeItem(SELECTION_TOKEN_KEY);
    }
};

export const clearSelectionToken = () => {
    sessionStorage.removeItem(SELECTION_TOKEN_KEY);
};

export const isTokenUsable = (token) => {
    if (typeof token !== "string") return false;
    const trimmed = token.trim();
    if (!trimmed || trimmed === "undefined" || trimmed === "null") return false;
    const parts = trimmed.split(".");
    if (parts.length !== 3) return false;

    try {
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
        const payload = JSON.parse(atob(padded));
        if (!payload || !payload.role || !VALID_ROLES.includes(payload.role)) {
            return false;
        }
        if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
            return false;
        }
        return true;
    } catch {
        return false;
    }
};

export const getStoredProfile = () => {
    try {
        const raw = localStorage.getItem("profile");
        if (!raw || raw === "undefined" || raw === "null") return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || !VALID_ROLES.includes(parsed.role)) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
};

export const saveToken = (token) => {
    if (!isTokenUsable(token)) {
        return false;
    }
    localStorage.setItem("token", token);
    window.dispatchEvent(new Event("medjarvis:auth-changed"));
    return true;
};

export const clearAuthStorage = () => {
    stopLocationWatcher();
    clearTrackedLocation();
    localStorage.removeItem("token");
    localStorage.removeItem("profile");
    localStorage.removeItem("profiles");
    sessionStorage.removeItem(SELECTION_TOKEN_KEY);
};

export const logout = () => {
    const currentToken = localStorage.getItem("token");
    if (isTokenUsable(currentToken)) {
        logoutChatbotSession(currentToken).catch(() => { });
    }
    clearAuthStorage();
    window.dispatchEvent(new Event("medjarvis:logout"));
};

export const getToken = () => {
    const token = localStorage.getItem("token");
    if (!isTokenUsable(token)) {
        return null;
    }
    return token;
};