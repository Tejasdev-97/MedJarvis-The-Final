import {
    Ambulance,
    Building2,
    Heart,
    Shield,
    Stethoscope,
    UserRound,
} from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

export default function RolesSection({ darkMode }) {
    const { t } = useLanguage();

    const roles = [
        {
            icon: Heart,
            title: t("Patients"),
            description: t(
                "View timelines, monitor ESP32 vitals, control granular QR consent in the Privacy Center, and review AI health summaries."
            ),
            badgeClass: darkMode
                ? "bg-rose-950/70 text-rose-400 border border-rose-900/60"
                : "bg-rose-50 text-rose-600",
        },
        {
            icon: Stethoscope,
            title: t("Doctors"),
            description: t(
                "Scan patient QR cards, record clinical visit notes, inspect timelines, and prescribe medicines with interaction safety checks."
            ),
            badgeClass: darkMode
                ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800/60"
                : "bg-[#E8F3EC] text-[#2D6A4F]",
        },
        {
            icon: UserRound,
            title: t("Health Workers"),
            description: t(
                "Register patients, upload external records, bulk-import community registries, and run wearable Spot or Continuous vitals checks."
            ),
            badgeClass: darkMode
                ? "bg-sky-950/70 text-sky-400 border border-sky-900/60"
                : "bg-sky-50 text-sky-600",
        },
        {
            icon: Ambulance,
            title: t("Ambulance"),
            description: t(
                "Claim active dispatches, inspect patient GPS locations and maps links, navigate routes, and record hospital handover notes."
            ),
            badgeClass: darkMode
                ? "bg-amber-950/70 text-amber-400 border border-amber-900/60"
                : "bg-amber-50 text-amber-600",
        },
        {
            icon: Building2,
            title: t("Hospital Managers"),
            description: t(
                "Create and oversee Doctors, Health Workers, and Ambulance Staff profiles aligned with their assigned hospital."
            ),
            badgeClass: darkMode
                ? "bg-purple-950/60 text-purple-300 border border-purple-900/60"
                : "bg-purple-50 text-purple-600",
        },
        {
            icon: Shield,
            title: t("Super Admins"),
            description: t(
                "Manage hospitals, user accounts, emergency break-glass access policies, system notifications, and full audit trails."
            ),
            badgeClass: darkMode
                ? "bg-teal-950/70 text-teal-400 border border-teal-900/60"
                : "bg-teal-50 text-teal-700",
        },
    ];

    return (
        <section
            id="roles"
            className={`
                scroll-mt-20
                py-16
                sm:py-20
                px-4
                sm:px-6
                border-y
                transition-colors
                duration-300
                ${
                    darkMode
                        ? "bg-[#0F1B1E] border-slate-800/80"
                        : "bg-[#F3EFE7]/75 border-[#E8E0D5]"
                }
            `}
        >
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="text-center max-w-3xl mx-auto">
                    <span
                        className={`
                            inline-flex
                            items-center
                            rounded-full
                            px-4
                            py-1.5
                            text-xs
                            sm:text-sm
                            font-semibold
                            border
                            ${
                                darkMode
                                    ? "bg-emerald-950/70 border-emerald-800/70 text-emerald-300"
                                    : "bg-[#E8F3EC] border-[#2D6A4F]/15 text-[#1B4332]"
                            }
                        `}
                    >
                        {t("Built For Everyone")}
                    </span>

                    <h2
                        className={`
                            mt-4
                            text-3xl
                            sm:text-4xl
                            lg:text-5xl
                            font-bold
                            tracking-tight
                            ${darkMode ? "text-slate-50" : "text-[#111827]"}
                        `}
                    >
                        {t("One Platform.")}
                        <br />
                        {t("Six Healthcare Roles.")}
                    </h2>

                    <p
                        className={`
                            mt-4
                            text-base
                            sm:text-lg
                            leading-relaxed
                            ${darkMode ? "text-slate-300" : "text-[#4B5563]"}
                        `}
                    >
                        {t(
                            "Every profile sees only the clinical workflows, patient data, and administrative controls authorized for its role."
                        )}
                    </p>
                </div>

                {/* Cards */}
                <div className="mt-12 sm:mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {roles.map((role) => {
                        const Icon = role.icon;

                        return (
                            <div
                                key={role.title}
                                className={`
                                    group
                                    rounded-2xl
                                    p-6
                                    sm:p-7
                                    border
                                    transition-all
                                    duration-200
                                    hover:-translate-y-1
                                    ${
                                        darkMode
                                            ? "bg-[#122125] border-slate-800 text-slate-100 hover:border-emerald-800/80 shadow-lg shadow-black/20"
                                            : "bg-white border-[#E8E0D5] text-[#111827] hover:border-[#2D6A4F]/35 shadow-sm hover:shadow-md"
                                    }
                                `}
                            >
                                <div
                                    className={`
                                        h-12
                                        w-12
                                        rounded-xl
                                        flex
                                        items-center
                                        justify-center
                                        transition-transform
                                        duration-200
                                        group-hover:scale-105
                                        ${role.badgeClass}
                                    `}
                                >
                                    <Icon size={24} />
                                </div>

                                <h3
                                    className={`mt-5 text-lg sm:text-xl font-bold ${
                                        darkMode ? "text-slate-50" : "text-[#111827]"
                                    }`}
                                >
                                    {role.title}
                                </h3>

                                <p
                                    className={`mt-2.5 text-sm sm:text-[15px] leading-relaxed ${
                                        darkMode ? "text-slate-300" : "text-[#4B5563]"
                                    }`}
                                >
                                    {role.description}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}