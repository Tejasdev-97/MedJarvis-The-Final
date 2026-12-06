import { Navigate } from "react-router-dom";
import {
    clearAuthStorage,
    getStoredProfile,
    getToken,
} from "../services/authService";

export default function ProtectedRoute({ allowedRoles, children }) {
    const token = getToken();
    const profile = getStoredProfile();

    if (!token || !profile) {
        clearAuthStorage();
        return <Navigate to="/login" replace />;
    }

    if (allowedRoles && allowedRoles.length > 0) {
        const userRole = profile.role || "";

        if (!allowedRoles.includes(userRole)) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return children;
}