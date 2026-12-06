import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { getStoredProfile } from "../services/authService";

import StatCard from "../components/dashboard/StatCard";
import QuickActions from "../components/dashboard/QuickActions";
import RecentActivity from "../components/dashboard/RecentActivity";
import AlertsPanel from "../components/dashboard/AlertsPanel";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import RoleBadge from "../components/dashboard/RoleBadge";

import { dashboardConfig } from "../data/dashboardConfig";

import ProviderQrModal from "../components/qr/ProviderQrModal";
import ScanProviderQrModal from "../components/qr/ScanProviderQrModal";
import { QrCode, Camera, ShieldCheck } from "lucide-react";

export default function DashboardPage() {
    const navigate = useNavigate();
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [providerQrOpen, setProviderQrOpen] = useState(false);
    const [scanQrOpen, setScanQrOpen] = useState(false);
    const [qrToast, setQrToast] = useState("");

    const storedProfile = getStoredProfile();
    const profile = storedProfile || {};

    const role = storedProfile?.role || "";

    const config =
        dashboardConfig[role] ||
        null;

    useEffect(() => {
        let mounted = true;

        async function loadStats() {
            try {
                setLoading(true);
                setError("");

                const res = await api.get(
                    "/dashboard/stats"
                );

                if (mounted) {
                    setStats(
                        res.data?.data || null
                    );
                }
            } catch (err) {
                console.error(
                    "Dashboard stats error:",
                    err
                );

                if (mounted) {
                    setError(
                        err.response?.data?.message ||
                        "Unable to load live dashboard statistics."
                    );
                }
            } finally {
                if (mounted) {
                    setLoading(false);
                }
            }
        }

        loadStats();

        return () => {
            mounted = false;
        };
    }, []);

    function getStatValue(item) {
        if (loading) {
            return "…";
        }

        if (!stats) {
            return "—";
        }

        switch (item.title) {
            case "Health Card":
                return "Available";

            case "Vitals":
                if (stats.latestVital) {
                    const hr = stats.latestVital.heartRate !== null && stats.latestVital.heartRate !== undefined
                        ? `${stats.latestVital.heartRate} bpm`
                        : "";
                    const spo2 = stats.latestVital.spo2 !== null && stats.latestVital.spo2 !== undefined
                        ? `${stats.latestVital.spo2}% SpO₂`
                        : "";
                    return [hr, spo2].filter(Boolean).join(" / ") || "Recorded";
                }
                return "No readings yet";

            case "Prescriptions":
                if (stats.prescriptionCount !== undefined) {
                    return String(stats.prescriptionCount);
                }
                return stats.totalPrescriptions ?? "—";

            case "AI Summary":
                return stats.hasAiSummary ? "Available" : "Not generated";

            case "Users":
            case "Total Users":
                return stats.totalUsers ?? "—";

            case "Active Emergencies":
                return stats.activeEmergencies ?? "0";

            case "Active Monitoring":
                return stats.activeMonitoring ?? "0";

            case "System Health":
                return stats.systemHealth ?? "Operational";

            case "Hospitals":
                return stats.totalHospitals ?? "—";

            case "Doctors":
                return stats.totalDoctors ?? "—";

            case "Health Workers":
                return stats.totalHealthWorkers ?? "—";

            case "Ambulance Staff":
                return stats.totalAmbulance ?? "—";

            case "Managers":
                return stats.totalManagers ?? "—";

            case "Patients":
                return stats.totalPatients ?? "—";

            case "Active Patients":
                return stats.activePatients ?? "—";

            case "Healthy":
                return stats.healthy ?? "—";

            case "Observation":
                return stats.observation ?? "—";

            case "Critical":
                return stats.critical ?? "—";

            case "Emergency":
                return stats.critical ?? "—";

            case "Today's Registrations":
                return stats.todayRegistrations ?? "—";

            case "Incoming Emergencies":
                return stats.incomingEmergencies ?? "0";

            case "Active Response":
                return stats.activeAssigned ?? "0";

            case "Awaiting Handover":
                return stats.awaitingHandover ?? "0";

            case "Completed Cases":
                return stats.completedCases ?? "0";

            default:
                return "—";
        }
    }

    function getStatSubtitle(item) {
        if (loading) {
            return "Loading live data...";
        }

        if (item.title === "Total Users") {
            return "Platform accounts";
        }

        if (item.title === "Active Emergencies") {
            const count = stats?.activeEmergencies || 0;
            return count > 0 ? "Requires response" : "No active alerts";
        }

        if (item.title === "Active Monitoring") {
            const count = stats?.activeMonitoring || 0;
            return count > 0 ? "Live monitoring sessions" : "No active sessions";
        }

        if (item.title === "System Health") {
            return "All services online";
        }

        if (item.title === "Hospitals" && role === "Super Admin") {
            return "Active Facilities";
        }

        if (item.title === "Patients" && role === "Super Admin") {
            return "Registered patients";
        }

        if (item.title === "Incoming Emergencies") {
            const count = stats?.incomingEmergencies || 0;
            return count > 0 ? "Dispatch waiting" : "No pending dispatches";
        }

        if (item.title === "Active Response") {
            const count = stats?.activeAssigned || 0;
            return count > 0 ? "Response in transit" : "Available for call";
        }

        if (item.title === "Awaiting Handover") {
            const count = stats?.awaitingHandover || 0;
            return count > 0 ? "Arrived at hospital" : "No active handovers";
        }

        if (item.title === "Completed Cases") {
            return "Cases handed over";
        }

        if (item.title === "Vitals" && stats?.latestVital?.createdAt) {
            const dateStr = new Date(stats.latestVital.createdAt).toLocaleDateString();
            return `Latest: ${dateStr}`;
        }

        if (item.title === "Vitals" && !stats?.latestVital) {
            return "No vitals recorded in DB";
        }

        if (item.title === "Prescriptions" && stats?.prescriptionCount !== undefined) {
            return `${stats.prescriptionCount} active record${stats.prescriptionCount === 1 ? "" : "s"}`;
        }

        if (item.title === "AI Summary") {
            return stats?.hasAiSummary ? "Generated & Ready" : "Generate in My Health";
        }

        if (item.title === "Health Card") {
            return "QR Code ready";
        }

        return "Live system data";
    }

    const isSuperAdmin = role === "Super Admin";

    if (!storedProfile || !config) {
        return null;
    }

    return (
        <div className={isSuperAdmin ? "space-y-3.5" : "space-y-6"}>

            {/* =====================================================
                HEADER
            ====================================================== */}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div>
                    <DashboardHeader
                        title={`Welcome, ${profile.displayName || "User"}`}
                        subtitle={isSuperAdmin ? "Super Admin Dashboard — Platform Overview" : role}
                    />
                    {!isSuperAdmin && (
                        <div>
                            <RoleBadge role={role} />
                        </div>
                    )}
                </div>

                <div>
                    {(role === "Doctor" || role === "Hospital Manager") && (
                        <button
                            onClick={() => setProviderQrOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] hover:bg-[#1B4332] text-white rounded-xl font-bold text-xs shadow-sm transition-all"
                        >
                            <QrCode size={16} />
                            My Provider QR Code
                        </button>
                    )}

                    {role === "Patient" && (
                        <button
                            onClick={() => setScanQrOpen(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl font-bold text-xs shadow-md transition-all"
                        >
                            <Camera size={16} />
                            Scan Doctor / Hospital QR
                        </button>
                    )}
                </div>
            </div>

            {/* =====================================================
                ERROR
            ====================================================== */}

            {error && (
                <div
                    className="
                        rounded-2xl
                        border
                        border-[#F4A261]
                        bg-[#FFF8F1]
                        px-5
                        py-4
                        text-[#7C2D12]
                        font-medium
                    "
                >
                    {error}
                </div>
            )}


            {/* =====================================================
                STATISTICS
            ====================================================== */}

            <section>
                <div
                    className={
                        isSuperAdmin
                            ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"
                            : "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
                    }
                >
                    {config.stats.map((item) => (
                        <StatCard
                            key={item.title}
                            title={item.title}
                            value={getStatValue(item)}
                            subtitle={getStatSubtitle(item)}
                            icon={item.icon}
                            color={item.color}
                            variant={item.variant}
                            compact={isSuperAdmin}
                            onClick={item.path ? () => navigate(item.path) : undefined}
                        />
                    ))}
                </div>
            </section>


            {/* =====================================================
                ACTIONS + ACTIVITY
            ====================================================== */}

            <section
                className={
                    isSuperAdmin
                        ? "grid grid-cols-1 lg:grid-cols-2 gap-3.5"
                        : "grid grid-cols-1 xl:grid-cols-2 gap-6"
                }
            >
                <QuickActions
                    actions={config.actions}
                    compact={isSuperAdmin}
                />

                <RecentActivity
                    role={role}
                    items={stats?.activity}
                    compact={isSuperAdmin}
                    viewAllPath={isSuperAdmin ? "/audit-activity" : undefined}
                />
            </section>


            {/* =====================================================
                ALERTS
            ====================================================== */}

            <section>
                <AlertsPanel
                    role={role}
                    items={stats?.alerts}
                    compact={isSuperAdmin}
                />
            </section>

            {/* QR Toast */}
            {qrToast && (
                <div className="fixed top-4 right-4 z-50 px-5 py-3 rounded-2xl shadow-2xl text-sm font-medium bg-emerald-600 text-white flex items-center gap-2">
                    <ShieldCheck size={16} />
                    {qrToast}
                </div>
            )}

            {/* QR Modals */}
            <ProviderQrModal
                open={providerQrOpen}
                onClose={() => setProviderQrOpen(false)}
                profile={profile}
            />

            <ScanProviderQrModal
                open={scanQrOpen}
                onClose={() => setScanQrOpen(false)}
                onSuccess={(msg) => {
                    setQrToast(msg);
                    setTimeout(() => setQrToast(""), 3500);
                }}
            />
        </div>
    );
}