import api from "./api";

export const sendChatbotMessage = (message) =>
    api.post("/chatbot/message", { message });

export const sendPublicChatbotMessage = (message) =>
    api.post("/chatbot/public", { message });

export const getChatbotSession = () =>
    api.get("/chatbot/session");

export const logoutChatbotSession = (tokenOverride = null) => {
    const token = tokenOverride || localStorage.getItem("token");
    if (!token) return Promise.resolve();
    return api.post(
        "/chatbot/logout",
        {},
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        }
    );
};

