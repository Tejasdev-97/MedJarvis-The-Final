import api from "./api";
import { logoutChatbotSession } from "./chatbotService";
import {
    clearTrackedLocation,
    stopLocationWatcher,
} from "../utils/patientLocationTracker";

export const loginUser = async (phone, pin) => {

    const response = await api.post("/auth/login", {
        phone,
        pin,
    });

    return response.data;
};

export const selectProfile = async (profileId) => {

    const { data } = await api.post("/auth/select-profile", {
        profileId,
    });

    return data;
};

export const saveToken = (token) => {
    localStorage.setItem("token", token);
    window.dispatchEvent(new Event("medjarvis:auth-changed"));
};

export const logout = () => {
    const currentToken = localStorage.getItem("token");
    if (currentToken) {
        logoutChatbotSession(currentToken).catch(() => { });
    }
    stopLocationWatcher();
    clearTrackedLocation();
    localStorage.removeItem("token");
    window.dispatchEvent(new Event("medjarvis:logout"));
};

export const getToken = () => {
    return localStorage.getItem("token");
};