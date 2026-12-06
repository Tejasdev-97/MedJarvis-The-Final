import axios from "axios";

const apiBaseUrl = import.meta.env.VITE_API_URL;

if (import.meta.env.PROD && !apiBaseUrl) {
    console.error(
        "MedJarvis Configuration Error: VITE_API_URL is not set in this production build."
    );
}

const api = axios.create({
    baseURL: apiBaseUrl,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    if (token && token !== "undefined" && token !== "null") {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

api.interceptors.response.use(
    (response) => {
        const contentType = response.headers?.["content-type"] || "";
        if (
            typeof response.data === "string" &&
            contentType.includes("text/html")
        ) {
            return Promise.reject(
                new Error(
                    "Backend API unreachable (HTML returned instead of JSON). Verify VITE_API_URL."
                )
            );
        }
        return response;
    },
    (error) => {
        const url = error.config?.url || "";
        const isAuthStep =
            url.includes("/auth/login") ||
            url.includes("/auth/select-profile") ||
            url.includes("/auth/register");

        if (error.response?.status === 401 && !isAuthStep) {
            localStorage.removeItem("token");
            localStorage.removeItem("profile");
            localStorage.removeItem("profiles");
            sessionStorage.removeItem("mj_selection_token");
            window.dispatchEvent(new Event("medjarvis:logout"));
            if (window.location.pathname !== "/login") {
                window.location.assign("/login");
            }
        }
        return Promise.reject(error);
    }
);

export default api;