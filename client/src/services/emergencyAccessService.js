import api from "./api";

export const getEmergencyConfig = () =>
    api.get("/emergency-access/config");

export const updateEmergencyConfig = (payload) =>
    api.put("/emergency-access/config", payload);

export const grantEmergencyBreakGlassAccess = (payload) =>
    api.post("/emergency-access/grant", payload);

export const getEmergencyPatientPacket = (patientId) =>
    api.get(`/emergency-access/patient/${patientId}`);

export const getPatientEmergencyNotifications = () =>
    api.get("/emergency-access/notifications");

export const acknowledgePatientEmergencyNotification = (notificationId) =>
    api.post(`/emergency-access/notifications/${notificationId}/acknowledge`);

