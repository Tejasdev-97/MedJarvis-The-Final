import { useNavigate } from "react-router-dom";
import {
    Clock,
    CheckCircle2,
    Calendar,
    ArrowRight,
} from "lucide-react";
import { formatAuditEventName } from "../../utils/auditFormatters";

export default function RecentActivity({
    role,
    items,
    compact = false,
    viewAllPath,
}) {
    const navigate = useNavigate();

    const defaultActivity = {
        "Super Admin": [
            "New Doctor profile created",
            "Hospital updated successfully",
            "System backup completed",
        ],
        Doctor: [
            "Prescription added",
            "Patient consultation completed",
            "AI summary generated",
        ],
        "Health Worker": [
            "New patient registered",
            "Village visit completed",
            "Vitals updated",
        ],
        "Ambulance Staff": [],
        "Hospital Manager": [
            "Staff attendance updated",
            "Department report generated",
            "Inventory reviewed",
        ],
        Patient: [
            "Prescription updated",
            "Health Card downloaded",
            "Appointment scheduled",
        ],
    };

    const list = Array.isArray(items) ? items : (defaultActivity[role] || []);
    const resolvedViewAll = viewAllPath || (role === "Super Admin" ? "/audit-activity" : null);

    return (
        <div className={`bg-white border border-[#E8E0D5] text-slate-800 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100 rounded-2xl shadow-sm ${compact ? "p-4 sm:p-4.5" : "p-5"} transition-colors duration-300 flex flex-col justify-between`}>
            <div>
                <div className={`flex items-center justify-between ${compact ? "mb-3" : "mb-4"}`}>
                    <div className="flex items-center gap-2">
                        <Clock className="text-[#2D6A4F] dark:text-emerald-400" size={compact ? 18 : 20} />
                        <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-slate-100 font-serif">
                            Recent Activity
                        </h2>
                    </div>

                    {resolvedViewAll && (
                        <button
                            type="button"
                            onClick={() => navigate(resolvedViewAll)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D6A4F] dark:text-emerald-400 hover:text-[#1B4332] dark:hover:text-emerald-300 transition-colors cursor-pointer"
                        >
                            <span>View All</span>
                            <ArrowRight size={13} />
                        </button>
                    )}
                </div>

                {list.length === 0 ? (
                    <div className="py-6 text-center text-slate-400 dark:text-slate-500">
                        <Calendar size={26} className="mx-auto mb-2 opacity-40" />
                        <p className="text-xs font-medium">No recent activity recorded yet.</p>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {list.slice(0, 3).map((item, idx) => {
                            const isObj = item && typeof item === "object";
                            const rawAction = isObj ? (item.rawAction || item.action) : item;
                            const actionText = isObj ? formatAuditEventName(rawAction, item.category) : item;
                            const subtitleText = isObj
                                ? [item.user, item.target].filter(Boolean).join(" • ")
                                : null;
                            const timeText = isObj ? item.time : null;

                            return (
                                <div
                                    key={isObj ? item.id || idx : idx}
                                    className="flex items-start justify-between gap-3 border-b border-gray-100 dark:border-slate-800 pb-2 last:border-0 last:pb-0"
                                >
                                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <CheckCircle2
                                            size={15}
                                            className="text-[#2D6A4F] dark:text-emerald-400 shrink-0 mt-0.5"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p
                                                className="text-xs font-semibold text-gray-800 dark:text-slate-200 truncate"
                                                title={isObj ? rawAction : undefined}
                                            >
                                                {actionText}
                                            </p>
                                            {subtitleText && (
                                                <p className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                                                    {subtitleText}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {timeText && (
                                        <span className="text-[10px] text-gray-400 dark:text-slate-500 shrink-0 font-medium whitespace-nowrap mt-0.5">
                                            {timeText}
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}