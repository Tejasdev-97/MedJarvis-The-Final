import {
    Users,
    ScanLine,
    Brain,
    FileText,
    HeartPulse,
    Ambulance,
    Shield,
    Settings,
    QrCode,
    UserPlus,
    Activity,
    Stethoscope,
    UserRound,
    Building2,
    AlertTriangle,
    Clock,
    CheckCircle2,
    ShieldCheck,
} from "lucide-react";

export const dashboardConfig = {

    /* ============================================================
       SUPER ADMIN
    ============================================================ */

    "Super Admin": {
        stats: [
            {
                title: "Hospitals",
                value: "—",
                color: "#2D6A4F",
                icon: Building2,
                variant: "completed",
                path: null,
            },
            {
                title: "Total Users",
                value: "—",
                color: "#2563EB",
                icon: Users,
                variant: "operational",
                path: null,
            },
            {
                title: "Patients",
                value: "—",
                color: "#8B5CF6",
                icon: HeartPulse,
                variant: "lavender",
                path: null,
            },
            {
                title: "Active Emergencies",
                value: "—",
                color: "#DC2626",
                icon: AlertTriangle,
                variant: "emergency",
                path: null,
            },
            {
                title: "Active Monitoring",
                value: "—",
                color: "#2563EB",
                icon: Activity,
                variant: "operational",
                path: null,
            },
            {
                title: "System Health",
                value: "—",
                color: "#2D6A4F",
                icon: ShieldCheck,
                variant: "completed",
                path: null,
            },
        ],

        actions: [
            {
                title: "Manage Hospitals",
                description: "Add, verify and manage hospitals",
                icon: Building2,
                path: "/hospitals",
            },
            {
                title: "Manage Profiles",
                description: "Create and manage user profiles",
                icon: Users,
                path: "/users",
            },
            {
                title: "System Reports",
                description: "View platform usage and activity",
                icon: FileText,
                path: "/audit-activity",
            },
            {
                title: "System Settings",
                description: "Configure platform preferences",
                icon: Settings,
                path: "/settings",
            },
        ],
    },

    /* ============================================================
       DOCTOR
    ============================================================ */

    Doctor: {
        stats: [
            {
                title: "Patients",
                value: "—",
                color: "#2563EB",
                icon: Users,
                variant: "operational",
                path: "/patients",
            },
            {
                title: "Prescriptions",
                value: "—",
                color: "#2D6A4F",
                icon: FileText,
                variant: "completed",
                path: "/prescriptions",
            },
            {
                title: "Critical",
                value: "—",
                color: "#EF4444",
                icon: Activity,
                variant: "emergency",
                path: "/patients?status=Critical",
            },
            {
                title: "Health Workers",
                value: "—",
                color: "#F59E0B",
                icon: UserRound,
                variant: "waiting",
                path: "/patients",
            },
        ],

        actions: [
            {
                title: "Patients",
                icon: Users,
                path: "/patients",
            },
            {
                title: "Scan Patient",
                icon: ScanLine,
                path: "/scan-patient",
            },
            {
                title: "AI Health Summary",
                icon: Brain,
                path: "/ai",
            },
            {
                title: "Prescriptions",
                icon: FileText,
                path: "/prescriptions",
            },
        ],
    },

    /* ============================================================
       HEALTH WORKER
    ============================================================ */

    "Health Worker": {
        stats: [
            {
                title: "Patients",
                value: "—",
                color: "#2563EB",
                icon: Users,
                variant: "operational",
                path: "/patients",
            },
            {
                title: "Active Patients",
                value: "—",
                color: "#2D6A4F",
                icon: HeartPulse,
                variant: "completed",
                path: "/patients?status=Active",
            },
            {
                title: "Observation",
                value: "—",
                color: "#F59E0B",
                icon: Activity,
                variant: "waiting",
                path: "/patients?status=Observation",
            },
            {
                title: "Emergency",
                value: "—",
                color: "#EF4444",
                icon: Ambulance,
                variant: "emergency",
                path: "/patients?status=Critical",
            },
        ],

        actions: [
            {
                title: "Register Patient",
                icon: UserPlus,
                path: "/register-patient",
            },
            {
                title: "Patients",
                icon: Users,
                path: "/patients",
            },
            {
                title: "Scan Patient",
                icon: ScanLine,
                path: "/scan-patient",
            },
            {
                title: "Vitals",
                icon: HeartPulse,
                path: "/vitals",
            },
        ],
    },

    /* ============================================================
       AMBULANCE STAFF
    ============================================================ */

    "Ambulance Staff": {
        stats: [
            {
                title: "Incoming Emergencies",
                value: "—",
                color: "#DC2626",
                icon: AlertTriangle,
                variant: "emergency",
                path: "/emergency-cases?view=feed",
            },
            {
                title: "Active Response",
                value: "—",
                color: "#2563EB",
                icon: Ambulance,
                variant: "operational",
                path: "/emergency-cases?view=case",
            },
            {
                title: "Awaiting Handover",
                value: "—",
                color: "#D97706",
                icon: Clock,
                variant: "waiting",
                path: "/emergency-cases?view=case",
            },
            {
                title: "Completed Cases",
                value: "—",
                color: "#2D6A4F",
                icon: CheckCircle2,
                variant: "completed",
                path: "/emergency-cases?view=history",
            },
        ],

        actions: [
            {
                title: "Emergency Cases",
                icon: Ambulance,
                path: "/emergency-cases",
            },
            {
                title: "Emergency Scan",
                icon: ScanLine,
                path: "/scan-patient",
            },
            {
                title: "Settings",
                icon: Settings,
                path: "/settings",
            },
        ],
    },

    /* ============================================================
       HOSPITAL MANAGER
    ============================================================ */

    "Hospital Manager": {
        stats: [
            {
                title: "Doctors",
                value: "—",
                color: "#2563EB",
                icon: Stethoscope,
                variant: "operational",
                path: "/staff?role=Doctor",
            },
            {
                title: "Health Workers",
                value: "—",
                color: "#2D6A4F",
                icon: Users,
                variant: "completed",
                path: "/staff?role=Health+Worker",
            },
            {
                title: "Patients",
                value: "—",
                color: "#F59E0B",
                icon: HeartPulse,
                variant: "waiting",
                path: "/patients",
            },
            {
                title: "Critical",
                value: "—",
                color: "#EF4444",
                icon: Activity,
                variant: "emergency",
                path: "/patients?status=Critical",
            },
        ],

        actions: [
            {
                title: "Staff Profiles",
                icon: Users,
                path: "/staff",
            },
            {
                title: "Patients",
                icon: HeartPulse,
                path: "/patients",
            },
            {
                title: "Scan Patient",
                icon: ScanLine,
                path: "/scan-patient",
            },
            {
                title: "Reports",
                icon: FileText,
                path: "/patients",
            },
        ],
    },

    /* ============================================================
       PATIENT
    ============================================================ */

    Patient: {
        stats: [
            {
                title: "Health Card",
                value: "Available",
                color: "#2563EB",
                icon: QrCode,
                variant: "operational",
                path: "/health-card",
            },
            {
                title: "Vitals",
                value: "—",
                color: "#2D6A4F",
                icon: HeartPulse,
                variant: "completed",
                path: "/my-health",
            },
            {
                title: "Prescriptions",
                value: "—",
                color: "#F59E0B",
                icon: FileText,
                variant: "waiting",
                path: "/prescriptions",
            },
            {
                title: "AI Summary",
                value: "Available",
                color: "#059669",
                icon: Brain,
                variant: "completed",
                path: "/ai",
            },
        ],

        actions: [
            {
                title: "Health Card",
                icon: QrCode,
                path: "/health-card",
            },
            {
                title: "My Health",
                icon: HeartPulse,
                path: "/my-health",
            },
            {
                title: "Prescriptions",
                icon: FileText,
                path: "/prescriptions",
            },
            {
                title: "AI Health Summary",
                icon: Brain,
                path: "/ai",
            },
        ],
    },
};
