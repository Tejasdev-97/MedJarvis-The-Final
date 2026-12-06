import {
    Activity,
    Ambulance,
    Bot,
    FileCheck2,
    Globe,
    ShieldCheck,
} from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

export default function FeatureSection({ darkMode }) {
    const { t } = useLanguage();

    const features = [
        {
            icon: ShieldCheck,
            iconClass: darkMode
                ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800/60"
                : "bg-[#E8F3EC] text-[#2D6A4F]",
            title: t("Consent-Gated QR Identity"),
            description: t(
                "Patients control exact record categories via encrypted QR Health Cards, consent PINs, and audited emergency break-glass access."
            ),
        },
        {
            icon: Activity,
            iconClass: darkMode
                ? "bg-sky-950/70 text-sky-400 border border-sky-900/60"
                : "bg-sky-50 text-sky-700",
            title: t("ESP32 BLE Wearable & Live PPG"),
            description: t(
                "Reusable wearable sessions support 60-second Spot checks and Continuous HR, SpO₂, HRV, temperature, and live PPG waveform telemetry with sensor validation."
            ),
        },
        {
            icon: FileCheck2,
            iconClass: darkMode
                ? "bg-amber-950/70 text-amber-400 border border-amber-900/60"
                : "bg-amber-50 text-amber-700",
            title: t("Prescriptions & Interaction Safety"),
            description: t(
                "Chronological medical timelines, voice-assisted visit notes, uploaded PDF records, and deterministic drug-interaction severity warnings."
            ),
        },
        {
            icon: Bot,
            iconClass: darkMode
                ? "bg-emerald-950/80 text-emerald-400 border border-emerald-800/60"
                : "bg-[#E8F3EC] text-[#2D6A4F]",
            title: t("AI Summaries & Role-Aware Chat"),
            description: t(
                "AI Health Summaries and a RAG assistant help organize patient records and explain clinical context as an assistive aid, not an autonomous diagnosis."
            ),
        },
        {
            icon: Ambulance,
            iconClass: darkMode
                ? "bg-rose-950/70 text-rose-400 border border-rose-900/60"
                : "bg-rose-50 text-rose-600",
            title: t("High-Impact Alert & GPS Dispatch"),
            description: t(
                "MPU6050 impact detection links with emergency SMS location sharing and Ambulance Staff road navigation during active emergency sessions."
            ),
        },
        {
            icon: Globe,
            iconClass: darkMode
                ? "bg-teal-950/70 text-teal-400 border border-teal-900/60"
                : "bg-teal-50 text-teal-700",
            title: t("Multilingual PWA Across Devices"),
            description: t(
                "Responsive Progressive Web App adapting cleanly across desktops, tablets, and mobile phones with 6 supported Indian and English languages."
            ),
        },
    ];

    return (
        <section
            id="features"
            className={`
                relative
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
                {/* Section Header */}
                <div className="max-w-3xl mx-auto text-center">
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
                        {t("Why MedJarvis?")}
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
                        {t("One Intelligent Platform")}
                        <br />
                        {t("For Modern Healthcare")}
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
                            "Built as an integrated academic healthcare prototype combining consent-gated patient records, AI assistance, connected ESP32 wearables, and emergency coordination."
                        )}
                    </p>
                </div>

                {/* Feature Cards */}
                <div className="mt-12 sm:mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    {features.map((feat) => {
                        const Icon = feat.icon;
                        return (
                            <div
                                key={feat.title}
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
                                        ${feat.iconClass}
                                    `}
                                >
                                    <Icon size={24} />
                                </div>

                                <h3
                                    className={`mt-5 text-lg sm:text-xl font-bold ${
                                        darkMode ? "text-slate-50" : "text-[#111827]"
                                    }`}
                                >
                                    {feat.title}
                                </h3>

                                <p
                                    className={`mt-2.5 text-sm sm:text-[15px] leading-relaxed ${
                                        darkMode ? "text-slate-300" : "text-[#4B5563]"
                                    }`}
                                >
                                    {feat.description}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}