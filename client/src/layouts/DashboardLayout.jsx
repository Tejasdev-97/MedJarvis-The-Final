import { useState, useRef, useEffect } from "react";
import {
    NavLink,
    Outlet,
    useNavigate,
    useLocation,
} from "react-router-dom";
import {
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    LogOut,
    Menu,
    UserCircle,
    X,
    Sun,
    Moon,
    Globe,
    Check,
    Bell,
} from "lucide-react";

import Logo from "../components/common/Logo";

import {
    getStoredProfile,
    logout,
} from "../services/authService";
import { dashboardMenus } from "../data/dashboardMenu";
import EmergencyOverlay from "../components/EmergencyOverlay";
import PatientEmergencyAlertModal from "../components/emergency/PatientEmergencyAlertModal";
import {
    getPatientEmergencyNotifications,
    acknowledgePatientEmergencyNotification,
} from "../services/emergencyAccessService";
import { useTheme } from "../context/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import api from "../services/api";
import { formatAuditEventName } from "../utils/auditFormatters";

export default function DashboardLayout() {
    const navigate = useNavigate();
    const location = useLocation();
    const { isDark, toggleTheme } = useTheme();
    const { language, setLanguage, supportedLanguages, t } = useLanguage();

    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [langOpen, setLangOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);

    const profileDropdownRef = useRef(null);
    const langDropdownRef = useRef(null);
    const notifDropdownRef = useRef(null);

    const [notifications, setNotifications] = useState([]);
    const [notifLoading, setNotifLoading] = useState(false);
    const [patientEmergencyAlerts, setPatientEmergencyAlerts] = useState([]);
    const [emergencyPopupClosed, setEmergencyPopupClosed] = useState(false);

    const profile = getStoredProfile() || {};

    const role = profile.role || "";

    // Fetch live notifications for Super Admin from genuine backend API
    const loadNotifications = async () => {
        if (role !== "Super Admin") return;
        try {
            setNotifLoading(true);
            const res = await api.get("/dashboard/notifications");
            if (res.data?.success) {
                setNotifications(res.data.data.notifications || []);
            }
        } catch (err) {
            console.warn("Unable to load real notifications:", err.message);
        } finally {
            setNotifLoading(false);
        }
    };

    const loadPatientAlerts = async () => {
        if (role !== "Patient") return;
        try {
            const res = await getPatientEmergencyNotifications();
            if (res.data?.success) {
                const items = res.data.data?.notifications || [];
                setPatientEmergencyAlerts(items);
                const token = localStorage.getItem("token") || "";
                const dismissKey = `mj_em_dismiss_${token.slice(-16)}`;
                setEmergencyPopupClosed(sessionStorage.getItem(dismissKey) === "1");
            }
        } catch (err) {
            console.warn("Unable to load patient emergency alerts:", err.message);
        }
    };

    useEffect(() => {
        if (role === "Super Admin") {
            loadNotifications();
            const interval = setInterval(loadNotifications, 30000);
            return () => clearInterval(interval);
        }
        if (role === "Patient") {
            loadPatientAlerts();
            const interval = setInterval(loadPatientAlerts, 30000);
            return () => clearInterval(interval);
        }
    }, [role]);

    const unreadNotifCount =
        role === "Patient"
            ? patientEmergencyAlerts.filter((a) => !a.isRead).length
            : notifications.filter((n) => n.unread).length;

    const unreadEmergencyPopups =
        role === "Patient"
            ? patientEmergencyAlerts.filter((a) => !a.isRead)
            : [];

    const handleCloseEmergencyPopup = () => {
        const token = localStorage.getItem("token") || "";
        const dismissKey = `mj_em_dismiss_${token.slice(-16)}`;
        sessionStorage.setItem(dismissKey, "1");
        setEmergencyPopupClosed(true);
    };

    const handleAcknowledgeEmergencyAlert = async (alertId) => {
        await acknowledgePatientEmergencyNotification(alertId);
        setPatientEmergencyAlerts((prev) =>
            prev.map((a) =>
                a._id === alertId
                    ? { ...a, isRead: true, acknowledgedAt: new Date().toISOString() }
                    : a
            )
        );
    };

    const dismissNotification = async (id) => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        try {
            await api.post("/dashboard/notifications/dismiss", { notificationId: id });
        } catch (err) {
            console.warn("Failed to persist notification dismissal:", err.message);
        }
    };

    const markAllAsRead = async () => {
        setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
        try {
            await api.post("/dashboard/notifications/mark-read", { notificationIds: [] });
        } catch (err) {
            console.warn("Failed to persist mark-read:", err.message);
        }
    };

    const clearAllNotifications = async () => {
        const allIds = notifications.map((n) => n.id);
        setNotifications([]);
        try {
            await api.post("/dashboard/notifications/dismiss", { notificationIds: allIds });
        } catch (err) {
            console.warn("Failed to persist clear-all:", err.message);
        }
    };

    const menu =
        dashboardMenus[role] || [];

    const logoutUser = () => {
        const token = localStorage.getItem("token") || "";
        if (token) {
            sessionStorage.removeItem(`mj_em_dismiss_${token.slice(-16)}`);
        }
        window.dispatchEvent(new Event("medjarvis:logout"));
        logout();

        localStorage.removeItem(
            "profile"
        );

        localStorage.removeItem(
            "profiles"
        );

        navigate("/login");
    };

    const closeMobileMenu = () => {
        setMobileOpen(false);
    };

    // Close dropdowns on route change
    useEffect(() => {
        setProfileOpen(false);
        setLangOpen(false);
        setNotifOpen(false);
    }, [location.pathname]);

    // Close dropdowns on click outside or Escape
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (
                profileDropdownRef.current &&
                !profileDropdownRef.current.contains(e.target)
            ) {
                setProfileOpen(false);
            }
            if (
                langDropdownRef.current &&
                !langDropdownRef.current.contains(e.target)
            ) {
                setLangOpen(false);
            }
            if (
                notifDropdownRef.current &&
                !notifDropdownRef.current.contains(e.target)
            ) {
                setNotifOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setProfileOpen(false);
                setLangOpen(false);
                setNotifOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    return (
        <div className={`min-h-dvh transition-colors duration-300 ${isDark ? 'bg-slate-950 text-slate-100' : 'bg-[#FAF7F2] text-gray-900'}`}>

            {mobileOpen && (
                <button
                    type="button"
                    aria-label="Close navigation"
                    onClick={
                        closeMobileMenu
                    }
                    className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] md:hidden"
                />
            )}

            <aside
                className={`
                    fixed inset-y-0 left-0 z-50 flex h-dvh flex-col
                    border-r transition-all duration-300 ease-in-out
                    md:translate-x-0
                    ${isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-[#E8E0D5] shadow-sm'}
                    ${collapsed
                        ? "md:w-[76px]"
                        : "md:w-[272px]"
                    }
                    w-[272px]
                    ${mobileOpen
                        ? "translate-x-0"
                        : "-translate-x-full"
                    }
                `}
            >

                <div
                    className={`
                        flex h-[72px] shrink-0 items-center border-b
                        ${isDark ? 'border-slate-800' : 'border-[#E3E7E4]'}
                        ${collapsed
                            ? "justify-center px-2"
                            : "justify-between px-4"
                        }
                    `}
                >
                    {collapsed ? (
                        <Logo variant="sidebar" collapsed showText={false} />
                    ) : (
                        <Logo
                            variant="sidebar"
                            subtitle={t("Health Intelligence")}
                        />
                    )}

                    <button
                        type="button"
                        onClick={() =>
                            setCollapsed(
                                (value) =>
                                    !value
                            )
                        }
                        aria-label={
                            collapsed
                                ? "Expand sidebar"
                                : "Collapse sidebar"
                        }
                        title={
                            collapsed
                                ? "Expand sidebar"
                                : "Collapse sidebar"
                        }
                        className={`
                            hidden h-8 w-8 shrink-0 items-center justify-center
                            rounded-lg bg-[#164B45] text-white
                            transition hover:bg-[#1B4332] md:flex
                            ${collapsed
                                ? ""
                                : "ml-2"
                            }
                        `}
                    >
                        {collapsed ? (
                            <ChevronRight
                                size={16}
                            />
                        ) : (
                            <ChevronLeft
                                size={16}
                            />
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={
                            closeMobileMenu
                        }
                        aria-label="Close sidebar"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800 md:hidden"
                    >
                        <X size={20} />
                    </button>
                </div>

                <div
                    className={`
                        shrink-0 border-b
                        ${isDark ? 'border-slate-800' : 'border-[#E8E0D5]'}
                        ${collapsed
                            ? "px-2 py-4"
                            : "px-4 py-3"
                        }
                    `}
                >
                    {collapsed ? (
                        <div className="flex justify-center">
                            <div
                                title={`${profile.displayName || "User"} • ${role}`}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EDF3EF] text-[#2D6A4F] dark:bg-slate-800 dark:text-emerald-400"
                            >
                                <UserCircle
                                    size={23}
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EDF3EF] text-[#2D6A4F] dark:bg-slate-800 dark:text-emerald-400">
                                <UserCircle
                                    size={24}
                                />
                            </div>

                            <div className="min-w-0">
                                <p className="text-[10px] font-medium text-gray-500 dark:text-slate-400">
                                    {t("Logged in as")}
                                </p>

                                <h3 className="truncate text-sm font-semibold text-gray-900 dark:text-slate-100">
                                    {profile.displayName ||
                                        "User"}
                                </h3>

                                <span className="text-[11px] font-semibold text-[#2D6A4F] dark:text-emerald-400">
                                    {t(role)}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                <nav
                    className={`
                        min-h-0 flex-1 overflow-y-auto
                        ${collapsed
                            ? "px-2 py-4"
                            : "px-4 py-4"
                        }
                    `}
                >
                    <div className="space-y-1">
                        {menu.map(
                            (item) => {
                                const Icon =
                                    item.icon;

                                return (
                                    <NavLink
                                        key={
                                            item.path
                                        }
                                        to={
                                            item.path
                                        }
                                        onClick={
                                            closeMobileMenu
                                        }
                                        title={
                                            collapsed
                                                ? t(item.label)
                                                : undefined
                                        }
                                        className={({
                                            isActive,
                                        }) => {
                                            const active =
                                                isActive ||
                                                (item.path === "/my-health" &&
                                                    location.pathname === "/vitals");

                                            return `
                                            group flex items-center rounded-xl
                                            transition-all duration-200
                                            ${collapsed
                                                    ? "h-11 justify-center px-2"
                                                    : "min-h-11 gap-3 px-3"
                                                }
                                            ${active
                                                    ? "bg-[#2D6A4F] text-white shadow-sm dark:bg-emerald-600"
                                                    : isDark
                                                        ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                                                        : "text-gray-700 hover:bg-[#F2F7F4] hover:text-[#1B4332]"
                                                }
                                            `;
                                        }}
                                    >
                                        <Icon
                                            size={19}
                                            strokeWidth={
                                                2
                                            }
                                            className="shrink-0"
                                        />

                                        {!collapsed && (
                                            <span className="truncate text-sm font-medium">
                                                {t(item.label)}
                                            </span>
                                        )}
                                    </NavLink>
                                );
                            }
                        )}
                    </div>
                </nav>

                <div
                    className={`
                        mt-auto shrink-0 border-t
                        ${isDark ? 'border-slate-800' : 'border-[#E8E0D5]'}
                        ${collapsed
                            ? "p-3"
                            : "p-4"
                        }
                    `}
                >
                    <button
                        type="button"
                        onClick={
                            logoutUser
                        }
                        title={
                            collapsed
                                ? t("Logout")
                                : undefined
                        }
                        className={`
                            flex w-full items-center rounded-xl
                            bg-red-600 py-3 text-sm font-medium text-white
                            transition hover:bg-red-700
                            ${collapsed
                                ? "justify-center px-2"
                                : "justify-center gap-2 px-4"
                            }
                        `}
                    >
                        <LogOut
                            size={18}
                        />

                        {!collapsed && (
                            <span>
                                {t("Logout")}
                            </span>
                        )}
                    </button>
                </div>
            </aside>

            <main
                className={`
                    flex flex-col h-dvh overflow-hidden
                    transition-[margin-left] duration-300 ease-in-out
                    ${collapsed
                        ? "md:ml-[76px]"
                        : "md:ml-[272px]"
                    }
                `}
            >
                {/* SHARED TOP NAVIGATION (ALL ROLES) */}
                <header
                    className={`shrink-0 z-30 flex h-14 items-center justify-between border-b px-4 sm:px-6 backdrop-blur transition-colors ${isDark
                            ? "bg-slate-900/90 border-slate-800 text-slate-100"
                            : "bg-[#FAF7F2]/95 border-[#E8E0D5] text-gray-900"
                        }`}
                >
                    {/* Left: Mobile Drawer Trigger + Brand */}
                    <div className="flex items-center gap-2 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Open navigation menu"
                            className={`flex h-9 w-9 items-center justify-center rounded-xl shadow-sm md:hidden ${isDark
                                    ? "bg-slate-800 text-slate-100 ring-1 ring-slate-700"
                                    : "bg-white text-[#2D6A4F] ring-1 ring-[#E8E0D5]"
                                }`}
                        >
                            <Menu size={20} />
                        </button>

                        <Logo variant="compact" />
                    </div>

                    {/* Right: Language Dropdown, Theme Toggle, Profile Avatar & Dropdown */}
                    <div className="flex items-center gap-2 sm:gap-3">
                        {/* 1. Language Dropdown */}
                        <div className="relative" ref={langDropdownRef}>
                            <button
                                type="button"
                                onClick={() => {
                                    setLangOpen((prev) => !prev);
                                    setProfileOpen(false);
                                    setNotifOpen(false);
                                }}
                                aria-expanded={langOpen}
                                aria-label="Select language"
                                className={`flex items-center gap-1.5 rounded-xl py-1.5 px-2.5 text-xs font-bold border transition ${isDark
                                        ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                                        : "bg-white border-[#E8E0D5] text-gray-800 hover:bg-[#F2F7F4]"
                                    }`}
                            >
                                <Globe
                                    size={15}
                                    className="text-[#2D6A4F] dark:text-emerald-400 shrink-0"
                                />
                                <span className="uppercase">{language}</span>
                                <ChevronDown
                                    size={13}
                                    className={`transition-transform duration-200 ${langOpen ? "rotate-180" : ""
                                        }`}
                                />
                            </button>

                            {langOpen && (
                                <div className="absolute right-0 top-full mt-2 w-44 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl py-1.5 z-50 animate-in fade-in zoom-in-95">
                                    <div className="px-3 py-1.5 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 dark:border-slate-800">
                                        {t("Select Language")}
                                    </div>
                                    <div className="max-h-60 overflow-y-auto py-1">
                                        {supportedLanguages.map((lang) => (
                                            <button
                                                key={lang}
                                                type="button"
                                                onClick={() => {
                                                    setLanguage(lang);
                                                    setLangOpen(false);
                                                }}
                                                className={`w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-left transition ${language === lang
                                                        ? "bg-[#E5F6EA] text-[#164B45] dark:bg-emerald-950/60 dark:text-emerald-300 font-bold"
                                                        : "text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800"
                                                    }`}
                                            >
                                                <span>{lang}</span>
                                                {language === lang && (
                                                    <Check
                                                        size={14}
                                                        className="text-[#2D6A4F] dark:text-emerald-400"
                                                    />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 2. Compact Sliding Light / Dark Mode Toggle */}
                        <button
                            type="button"
                            role="switch"
                            aria-checked={isDark}
                            onClick={toggleTheme}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    toggleTheme();
                                }
                            }}
                            title={isDark ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                            aria-label={isDark ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                            className={`
                                relative flex h-8 w-[60px] shrink-0 items-center rounded-full p-1 border cursor-pointer
                                transition-colors duration-300 ease-in-out
                                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F]
                                ${isDark
                                    ? "bg-slate-800 border-slate-700"
                                    : "bg-[#EDE8E1] border-[#DDD5C9]"
                                }
                            `}
                        >
                            {/* Background Track Icons */}
                            <div className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none">
                                <Sun
                                    size={12}
                                    className={`transition-opacity duration-200 ${isDark ? "opacity-35 text-slate-400" : "opacity-0"
                                        }`}
                                />
                                <Moon
                                    size={12}
                                    className={`transition-opacity duration-200 ${isDark ? "opacity-0" : "opacity-35 text-slate-500"
                                        }`}
                                />
                            </div>

                            {/* Sliding Circular Thumb */}
                            <span
                                className={`
                                    relative z-10 flex h-6 w-6 items-center justify-center rounded-full shadow-sm
                                    transition-transform duration-300 ease-out
                                    ${isDark
                                        ? "translate-x-7 bg-slate-950 text-indigo-300 border border-slate-700"
                                        : "translate-x-0 bg-white text-amber-500 border border-amber-200/60"
                                    }
                                `}
                            >
                                {isDark ? (
                                    <Moon size={13} className="text-indigo-300 transition-transform duration-200" />
                                ) : (
                                    <Sun size={13} className="text-amber-500 transition-transform duration-200" />
                                )}
                            </span>
                        </button>

                        {/* 3. Notification Bell (Super Admin & Patient) */}
                        {(role === "Super Admin" || role === "Patient") && (
                            <div className="relative" ref={notifDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNotifOpen((prev) => !prev);
                                        setProfileOpen(false);
                                        setLangOpen(false);
                                    }}
                                    aria-expanded={notifOpen}
                                    aria-label="Open notifications"
                                    title={role === "Patient" ? "Emergency & Privacy Notifications" : "System Notifications"}
                                    className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#FAF7F2] dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-[#E8E0D5] dark:border-slate-700 hover:bg-white dark:hover:bg-slate-750 hover:text-[#2D6A4F] dark:hover:text-emerald-400 transition shadow-sm cursor-pointer"
                                >
                                    <Bell size={17} />
                                    {unreadNotifCount > 0 && (
                                        <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                        </span>
                                    )}
                                </button>

                                {notifOpen && role === "Patient" && (
                                    <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95">
                                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                                            <div className="flex items-center gap-2">
                                                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                                                    Emergency Alerts
                                                </h3>
                                                {unreadNotifCount > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                                                        {unreadNotifCount} unread
                                                    </span>
                                                )}
                                            </div>
                                            {unreadNotifCount > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setEmergencyPopupClosed(false)}
                                                    className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                                                >
                                                    Open Alert Popup
                                                </button>
                                            )}
                                        </div>

                                        <div className="py-2 max-h-72 overflow-y-auto space-y-2">
                                            {patientEmergencyAlerts.length === 0 ? (
                                                <div className="py-8 text-center text-slate-400 dark:text-slate-500">
                                                    <Check size={28} className="mx-auto mb-2 text-[#2D6A4F] dark:text-emerald-400 opacity-80" />
                                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                        No emergency access events
                                                    </p>
                                                </div>
                                            ) : (
                                                patientEmergencyAlerts.slice(0, 6).map((a) => (
                                                    <div
                                                        key={a._id}
                                                        onClick={() => {
                                                            setNotifOpen(false);
                                                            navigate("/privacy?tab=alerts");
                                                        }}
                                                        className={`p-2.5 rounded-xl border transition-all cursor-pointer ${!a.isRead
                                                                ? "bg-red-50/70 border-red-200 dark:bg-red-950/30 dark:border-red-900"
                                                                : "bg-white border-slate-100 hover:bg-gray-50 dark:bg-slate-900 dark:border-slate-800 dark:hover:bg-slate-800/50"
                                                            }`}
                                                    >
                                                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                                                            {a.title || "Emergency Access Alert"}
                                                        </p>
                                                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                                            {a.accessedByName} ({a.accessedByRole}) — {a.emergencyReason}
                                                        </p>
                                                        <span className="text-[10px] text-slate-400 mt-1 inline-block">
                                                            {new Date(a.createdAt).toLocaleString("en-IN")}
                                                        </span>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        <div className="pt-2 border-t border-gray-100 dark:border-slate-800 flex justify-end">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setNotifOpen(false);
                                                    navigate("/privacy?tab=alerts");
                                                }}
                                                className="text-[11px] font-semibold text-[#2D6A4F] dark:text-emerald-400 hover:underline cursor-pointer"
                                            >
                                                View All in Privacy Center &rarr;
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {notifOpen && role === "Super Admin" && (
                                    <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95">
                                        <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-800">
                                            <div className="flex items-center gap-2">
                                                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
                                                    Notifications
                                                </h3>
                                                {unreadNotifCount > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E5F6EA] text-[#2D6A4F] dark:bg-emerald-950/60 dark:text-emerald-300">
                                                        {unreadNotifCount} new
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2">
                                                {notifications.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={markAllAsRead}
                                                        className="text-[11px] font-semibold text-[#2D6A4F] dark:text-emerald-400 hover:underline"
                                                    >
                                                        Mark all read
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        <div className="py-2 max-h-72 overflow-y-auto space-y-2">
                                            {notifications.length === 0 ? (
                                                <div className="py-8 text-center text-slate-400 dark:text-slate-500">
                                                    <Check size={28} className="mx-auto mb-2 text-[#2D6A4F] dark:text-emerald-400 opacity-80" />
                                                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                        You're all caught up.
                                                    </p>
                                                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                                        No new notifications for your profile.
                                                    </p>
                                                </div>
                                            ) : (
                                                notifications.map((item) => (
                                                    <div
                                                        key={item.id}
                                                        className={`group relative p-2.5 rounded-xl border transition-all ${item.unread
                                                                ? "bg-[#FAF7F2] border-[#E8E0D5] dark:bg-slate-800/70 dark:border-slate-700"
                                                                : "bg-white border-transparent hover:bg-gray-50 dark:bg-slate-900 dark:hover:bg-slate-800/40"
                                                            }`}
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div
                                                                className={`min-w-0 flex-1 ${item.link ? "cursor-pointer" : ""}`}
                                                                onClick={() => {
                                                                    if (item.link) {
                                                                        setNotifOpen(false);
                                                                        navigate(item.link);
                                                                    }
                                                                }}
                                                            >
                                                                <div className="flex items-center gap-1.5">
                                                                    {item.unread && (
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-[#2D6A4F] dark:bg-emerald-400 shrink-0"></span>
                                                                    )}
                                                                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate" title={item.title}>
                                                                        {formatAuditEventName(item.title, item.type)}
                                                                    </p>
                                                                </div>
                                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                                                    {item.description}
                                                                </p>
                                                                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-1 inline-block">
                                                                    {item.time}
                                                                </span>
                                                            </div>

                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    dismissNotification(item.id);
                                                                }}
                                                                title="Dismiss notification"
                                                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1 rounded-md opacity-60 hover:opacity-100 transition shrink-0 cursor-pointer"
                                                            >
                                                                <X size={13} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>

                                        {notifications.length > 0 && (
                                            <div className="pt-2 border-t border-gray-100 dark:border-slate-800 flex justify-between items-center text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={clearAllNotifications}
                                                    className="text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer"
                                                >
                                                    Clear all
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setNotifOpen(false);
                                                        navigate("/audit-activity");
                                                    }}
                                                    className="font-semibold text-[#2D6A4F] dark:text-emerald-400 hover:underline"
                                                >
                                                    View Activity Log →
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* 4. Compact Circular Profile Avatar & Dropdown */}
                        <div className="relative" ref={profileDropdownRef}>
                            <button
                                type="button"
                                onClick={() => {
                                    setProfileOpen((prev) => !prev);
                                    setLangOpen(false);
                                    setNotifOpen(false);
                                }}
                                aria-expanded={profileOpen}
                                aria-label="Open user profile menu"
                                title={`${profile.displayName || "User"} (${role})`}
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EDF3EF] dark:bg-slate-800 text-[#2D6A4F] dark:text-emerald-400 border border-[#E8E0D5] dark:border-slate-700 font-bold text-xs hover:ring-2 hover:ring-[#2D6A4F]/30 transition shadow-sm"
                            >
                                {(profile.displayName || "U").charAt(0).toUpperCase()}
                            </button>

                            {profileOpen && (
                                <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-[#E8E0D5] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95">
                                    <div className="flex items-center gap-3 pb-3 border-b border-gray-100 dark:border-slate-800">
                                        <div className="w-10 h-10 rounded-full bg-[#E5F6EA] dark:bg-emerald-950/70 text-[#2D6A4F] dark:text-emerald-400 flex items-center justify-center font-bold text-sm shrink-0">
                                            {(profile.displayName || "U").charAt(0).toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                                                {profile.displayName || "User"}
                                            </p>
                                            <span className="inline-block text-[11px] font-semibold text-[#2D6A4F] dark:text-emerald-400">
                                                {t(role)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="pt-3 space-y-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setProfileOpen(false);
                                                localStorage.removeItem("profiles");
                                                navigate("/profiles");
                                            }}
                                            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#FAF7F2] hover:bg-[#EDF3EF] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#164B45] dark:text-emerald-300 border border-[#E8E0D5] dark:border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
                                        >
                                            <UserCircle size={15} />
                                            <span>{t("Switch Profile")}</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setProfileOpen(false);
                                                logoutUser();
                                            }}
                                            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition shadow-sm"
                                        >
                                            <LogOut size={15} />
                                            <span>{t("Logout")}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* CONTENT AREA: Fits available viewport height precisely (100dvh - 56px) */}
                <div className="flex-1 overflow-x-hidden overflow-y-auto px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
                    <Outlet />
                </div>
            </main>
            <EmergencyOverlay />
            {role === "Patient" &&
                !emergencyPopupClosed &&
                unreadEmergencyPopups.length > 0 && (
                    <PatientEmergencyAlertModal
                        alerts={unreadEmergencyPopups}
                        onClosePopup={handleCloseEmergencyPopup}
                        onAcknowledge={handleAcknowledgeEmergencyAlert}
                    />
                )}
        </div>
    );

}