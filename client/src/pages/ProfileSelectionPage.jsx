import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import Card from "../components/common/Card";
import Logo from "../components/common/Logo";
import ProfileCard from "../components/auth/ProfileCard";
import {
    VALID_ROLES,
    clearSelectionToken,
    fetchMyProfiles,
    getToken,
    saveToken,
    selectProfile,
} from "../services/authService";

export default function ProfileSelectionPage() {
    const navigate = useNavigate();

    const [profiles, setProfiles] = useState(() => {
        try {
            const raw = JSON.parse(localStorage.getItem("profiles") || "[]");
            return Array.isArray(raw) ? raw : [];
        } catch {
            return [];
        }
    });
    const [loading, setLoading] = useState(
        () => profiles.length === 0 && Boolean(getToken())
    );
    const [selectingId, setSelectingId] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (profiles.length > 0) {
            return;
        }

        const activeToken = getToken();
        if (activeToken) {
            let mounted = true;
            fetchMyProfiles()
                .then((res) => {
                    if (!mounted) return;
                    const list = Array.isArray(res?.data) ? res.data : [];
                    if (list.length === 0) {
                        navigate("/login", { replace: true });
                        return;
                    }
                    setProfiles(list);
                })
                .catch(() => {
                    if (mounted) {
                        navigate("/login", { replace: true });
                    }
                })
                .finally(() => {
                    if (mounted) setLoading(false);
                });
            return () => {
                mounted = false;
            };
        }

        navigate("/login", { replace: true });
    }, [profiles.length, navigate]);

    const handleSelect = async (profile) => {
        if (selectingId) return;
        setError("");
        setSelectingId(profile._id);

        try {
            const res = await selectProfile(profile._id);

            if (
                !res?.success ||
                !res?.token ||
                !res?.profile ||
                !VALID_ROLES.includes(res.profile.role)
            ) {
                throw new Error(res?.message || "Invalid profile selection response.");
            }

            if (!saveToken(res.token)) {
                throw new Error("Received an invalid session token.");
            }

            localStorage.setItem("profile", JSON.stringify(res.profile));
            localStorage.removeItem("profiles");
            clearSelectionToken();
            navigate("/dashboard");
        } catch (err) {
            setError(
                err.response?.data?.message ||
                    err.message ||
                    "Unable to select profile."
            );
        } finally {
            setSelectingId("");
        }
    };

    return (
        <div className="min-h-screen bg-[#FAF7F2] dark:bg-slate-950 flex justify-center items-center px-4 py-8 transition-colors duration-200">
            <Card className="max-w-xl w-full">
                <div className="space-y-6">
                    <Logo center />

                    <div>
                        <h2 className="text-3xl text-center font-serif text-slate-900 dark:text-slate-100 font-bold">
                            Select Profile
                        </h2>

                        <p className="text-center text-slate-600 dark:text-slate-400 mt-2">
                            Choose the profile you want to continue with.
                        </p>
                    </div>

                    {error && (
                        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                            {error}
                        </div>
                    )}

                    {loading ? (
                        <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                            Loading linked profiles...
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {profiles.map((profile) => (
                                <ProfileCard
                                    key={profile._id}
                                    profile={profile}
                                    onSelect={handleSelect}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
}