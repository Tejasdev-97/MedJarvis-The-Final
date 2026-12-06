import { TriangleAlert, CheckCircle } from "lucide-react";

export default function AlertsPanel({ role, items, compact = false }) {
    const defaultAlerts = {
        "Super Admin": [
            "All systems operational — Database connected, no critical security alerts.",
        ],
        Doctor: [
            "2 Critical Patients",
            "Drug interaction reminder",
        ],
        "Health Worker": [
            "1 High Risk Pregnancy",
            "2 Home Visits Pending",
        ],
        "Ambulance Staff": [],
        "Hospital Manager": [
            "Bed Occupancy 72%",
            "Inventory Low",
        ],
        Patient: [
            "Medicine Due Today",
            "Next Appointment Tomorrow",
        ],
    };

    const list = Array.isArray(items) ? items : (defaultAlerts[role] || []);

    return (
        <div className={`bg-white border border-[#E8E0D5] text-slate-800 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100 rounded-2xl shadow-sm ${compact ? "p-3.5 sm:p-4" : "p-5"} transition-colors duration-300`}>
            <div className={`flex gap-2 items-center ${compact ? "mb-2.5" : "mb-4"}`}>
                <TriangleAlert className="text-[#DC2626]" size={compact ? 17 : 20} />
                <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-slate-100 font-serif">
                    Alerts & System Notifications
                </h2>
            </div>

            <div className={`grid gap-2.5 ${compact && list.length > 1 ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3" : "grid-cols-1"}`}>
                {list.length === 0 ? (
                    <div className="flex items-center gap-2.5 bg-[#FAF7F2] border border-[#E8E0D5] text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300 rounded-xl p-3 text-xs font-semibold">
                        <CheckCircle size={15} className="text-[#2D6A4F] dark:text-emerald-400 shrink-0" />
                        <span>All systems normal — No active emergency alerts for your profile.</span>
                    </div>
                ) : (
                    list.map((item, idx) => {
                        const isSuccess =
                            typeof item === "string" &&
                            (item.toLowerCase().includes("all systems") ||
                             item.toLowerCase().includes("healthy") ||
                             item.toLowerCase().includes("operational"));

                        return (
                            <div
                                key={idx}
                                className={`flex items-center gap-2.5 rounded-xl p-3 font-semibold text-xs border ${
                                    isSuccess
                                        ? "bg-[#FAF7F2] border-[#B7E4C7] text-[#2D6A4F] dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
                                        : "bg-amber-50/70 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200"
                                }`}
                            >
                                {isSuccess ? (
                                    <CheckCircle size={15} className="text-[#2D6A4F] dark:text-emerald-400 shrink-0" />
                                ) : (
                                    <TriangleAlert size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
                                )}
                                <span className="truncate">{item}</span>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
}