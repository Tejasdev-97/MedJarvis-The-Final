import { Navigate } from "react-router-dom";
import { getToken } from "../services/authService";

export default function ProtectedRoute({ allowedRoles, children }) {
    const token = getToken();

    if (!token) {
        return <Navigate to="/login" replace />;
    }

    if (allowedRoles && allowedRoles.length > 0) {
        let userRole = "";
        try {
            const profile = JSON.parse(localStorage.getItem("profile") || "{}");
            userRole = profile.role || "";
        } catch {
            userRole = "";
        }

        if (!allowedRoles.includes(userRole)) {
            return <Navigate to="/dashboard" replace />;
        }
    }

    return children;
}