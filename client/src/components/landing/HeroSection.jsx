import {
    Activity,
    Bot,
    Globe,
    HeartPulse,
    QrCode,
    ShieldCheck,
    Wifi,
} from "lucide-react";

import Button from "../common/Button";
import { useLanguage } from "../../context/LanguageContext";

export default function HeroSection({ darkMode, navigate }) {
    const { t } = useLanguage();

    const scrollToFeatures = () => {
        const el = document.getElementById("features");
        if (el) {
            el.scrollIntoView({ behavior: "smooth" });
        }
    };

    const highlights = [
        { icon: ShieldCheck, label: t("Consent QR Identity") },
        { icon: Bot, label: t("AI Health Insights") },
        { icon: Wifi, label: t("ESP32 BLE Monitoring") },
        { icon: Globe, label: t("Multilingual") },
    ];

    return (
        <section
            id="home"
            className={`
                relative
                scroll-mt-16
                min-h-[min(100svh,760px)]
                flex
                items-center
                pt-20
                pb-10
                sm:pt-22
                sm:pb-12
                px-4
                sm:px-6
                transition-colors
                duration-300
                ${
                    darkMode
                        ? "bg-[#0B1416] bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,0.08),transparent_62%)]"
                        : "bg-[#FAF7F2] bg-[radial-gradient(ellipse_at_top_right,rgba(45,106,79,0.07),transparent_62%)]"
                }
            `}
        >
            <div className="max-w-7xl mx-auto w-full">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-9 lg:gap-10 xl:gap-14">
                    {/* ================= LEFT ================= */}
                    <div className="w-full lg:flex-1 lg:max-w-[610px] mj-hero-enter">
                        {/* Eyebrow */}
                        <div
                            className={`
                                inline-flex
                                items-center
                                gap-2
                                rounded-full
                                border
                                px-3.5
                                py-1.5
                                text-xs
                                sm:text-sm
                                font-semibold
                                transition-colors
                                ${
                                    darkMode
                                        ? "border-emerald-800/70 bg-emerald-950/60 text-emerald-300"
                                        : "border-[#2D6A4F]/20 bg-[#E8F3EC] text-[#1B4332]"
                                }
                            `}
                        >
                            <ShieldCheck size={16} />
                            {t("Trusted AI Healthcare Platform")}
                        </div>

                        {/* Heading */}
                        <h1
                            className={`
                                mt-4
                                sm:mt-5
                                font-extrabold
                                tracking-tight
                                text-[clamp(2rem,3.6vw,3.35rem)]
                                leading-[1.08]
                                ${darkMode ? "text-slate-50" : "text-[#111827]"}
                            `}
                        >
                            {t("Smarter Healthcare.")}
                            <br />
                            <span className={darkMode ? "text-emerald-400" : "text-[#2D6A4F]"}>
                                {t("Powered by AI.")}
                            </span>
                            <br />
                            {t("Designed for Everyone.")}
                        </h1>

                        {/* Description */}
                        <p
                            className={`
                                mt-4
                                max-w-[560px]
                                text-sm
                                sm:text-base
                                leading-relaxed
                                ${darkMode ? "text-slate-300" : "text-[#4B5563]"}
                            `}
                        >
                            {t(
                                "MedJarvis connects patients, doctors, health workers, hospitals, and ambulance teams on one consent-driven platform with AI summaries, QR health identity, and ESP32 wearable monitoring."
                            )}
                        </p>

                        {/* CTAs */}
                        <div className="mt-6 flex flex-wrap items-center gap-3.5">
                            <Button
                                onClick={() => navigate("/login")}
                                className="px-6 py-2.5 text-sm sm:text-base"
                            >
                                {t("Get Started")}
                            </Button>

                            <button
                                type="button"
                                onClick={scrollToFeatures}
                                className={`
                                    rounded-xl
                                    border
                                    px-6
                                    py-2.5
                                    text-sm
                                    sm:text-base
                                    font-semibold
                                    transition-colors
                                    duration-200
                                    cursor-pointer
                                    ${
                                        darkMode
                                            ? "border-emerald-700 text-emerald-300 hover:bg-emerald-950/60 hover:border-emerald-500"
                                            : "border-[#2D6A4F] text-[#2D6A4F] bg-white/70 hover:bg-[#2D6A4F] hover:text-white"
                                    }
                                `}
                            >
                                {t("Explore Features")}
                            </button>
                        </div>

                        {/* Aligned 2x2 Capability Chips */}
                        <div className="mt-6 flex flex-wrap sm:grid sm:grid-cols-2 max-w-[540px] gap-2.5">
                            {highlights.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <div
                                        key={item.label}
                                        className={`
                                            inline-flex
                                            items-center
                                            gap-2
                                            rounded-xl
                                            border
                                            px-3.5
                                            py-2
                                            text-xs
                                            sm:text-[13px]
                                            font-medium
                                            transition-colors
                                            ${
                                                darkMode
                                                    ? "bg-[#101D20] border-slate-800 text-slate-200"
                                                    : "bg-white border-[#E8E0D5] text-[#1F2937] shadow-xs"
                                            }
                                        `}
                                    >
                                        <Icon
                                            size={15}
                                            className={`shrink-0 ${darkMode ? "text-emerald-400" : "text-[#2D6A4F]"}`}
                                        />
                                        <span>{item.label}</span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Trust / Scope Indicator */}
                        <div
                            className={`
                                mt-5
                                pt-4
                                max-w-[540px]
                                border-t
                                flex
                                flex-wrap
                                items-center
                                gap-x-6
                                gap-y-2
                                text-xs
                                sm:text-sm
                                ${
                                    darkMode
                                        ? "border-slate-800 text-slate-400"
                                        : "border-[#E8E0D5] text-[#52605B]"
                                }
                            `}
                        >
                            <div className="flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                                <span className={darkMode ? "text-slate-200 font-medium" : "text-[#1F2937] font-medium"}>
                                    {t("6 Role-Based Workspaces")}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Activity size={15} className={`shrink-0 ${darkMode ? "text-emerald-400" : "text-[#2D6A4F]"}`} />
                                <span>{t("BLE Telemetry + Emergency Dispatch")}</span>
                            </div>
                        </div>
                    </div>

                    {/* ================= RIGHT — DASHBOARD MOCKUP ================= */}
                    <div className="w-full max-w-[490px] xl:max-w-[520px] shrink-0 mx-auto lg:mx-0 mj-hero-enter-delay">
                        <div
                            className={`
                                w-full
                                rounded-2xl
                                sm:rounded-3xl
                                p-5
                                sm:p-6
                                border
                                transition-colors
                                duration-300
                                ${
                                    darkMode
                                        ? "bg-[#101D20] border-slate-800 text-slate-100 shadow-2xl shadow-black/40"
                                        : "bg-white border-[#E8E0D5] text-[#111827] shadow-xl shadow-[#1B4332]/5"
                                }
                            `}
                        >
                            {/* Mockup Header + Illustrative Label + Integrated Status Strip */}
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p
                                        className={`text-[10px] font-semibold uppercase tracking-[0.12em] ${
                                            darkMode ? "text-slate-400" : "text-[#6B7280]"
                                        }`}
                                    >
                                        {t("Illustrative Dashboard Preview")}
                                    </p>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                darkMode
                                                    ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800/70"
                                                    : "bg-[#E8F3EC] text-[#1B4332]"
                                            }`}
                                        >
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                            {t("Live Monitoring")}
                                        </span>
                                        <span
                                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                                                darkMode ? "text-slate-400" : "text-[#52605B]"
                                            }`}
                                        >
                                            <Wifi size={12} className={darkMode ? "text-emerald-400" : "text-[#2D6A4F]"} />
                                            {t("Wearable BLE Sync")}
                                        </span>
                                    </div>
                                    <h2 className={`mt-1.5 text-lg sm:text-xl font-bold ${darkMode ? "text-white" : "text-[#111827]"}`}>
                                        {t("Patient Status Preview")}
                                    </h2>
                                </div>

                                <div
                                    className={`rounded-xl p-2.5 shrink-0 ${
                                        darkMode ? "bg-emerald-950/70 text-emerald-400" : "bg-[#E8F3EC] text-[#2D6A4F]"
                                    }`}
                                >
                                    <HeartPulse size={22} />
                                </div>
                            </div>

                            {/* 2x2 Authentic Vitals Grid */}
                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <div
                                    className={`rounded-xl p-3.5 border ${
                                        darkMode
                                            ? "bg-rose-950/30 border-rose-900/40"
                                            : "bg-rose-50/70 border-rose-100"
                                    }`}
                                >
                                    <p className={`text-xs font-medium ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                                        {t("Heart Rate")}
                                    </p>
                                    <div className="mt-1 flex items-baseline gap-1">
                                        <span className={`text-2xl font-bold ${darkMode ? "text-rose-400" : "text-rose-600"}`}>
                                            72
                                        </span>
                                        <span className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                                            BPM
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`rounded-xl p-3.5 border ${
                                        darkMode
                                            ? "bg-sky-950/30 border-sky-900/40"
                                            : "bg-sky-50/70 border-sky-100"
                                    }`}
                                >
                                    <p className={`text-xs font-medium ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                                        SpO₂
                                    </p>
                                    <div className="mt-1 flex items-baseline gap-1">
                                        <span className={`text-2xl font-bold ${darkMode ? "text-sky-400" : "text-sky-600"}`}>
                                            98%
                                        </span>
                                        <span className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                                            {t("Oxygen")}
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`rounded-xl p-3.5 border ${
                                        darkMode
                                            ? "bg-amber-950/30 border-amber-900/40"
                                            : "bg-amber-50/70 border-amber-100"
                                    }`}
                                >
                                    <p className={`text-xs font-medium ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                                        {t("Temperature")}
                                    </p>
                                    <div className="mt-1 flex items-baseline gap-1">
                                        <span className={`text-2xl font-bold ${darkMode ? "text-amber-400" : "text-amber-600"}`}>
                                            36.8°
                                        </span>
                                        <span className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                                            °C
                                        </span>
                                    </div>
                                </div>

                                <div
                                    className={`rounded-xl p-3.5 border ${
                                        darkMode
                                            ? "bg-emerald-950/35 border-emerald-900/50"
                                            : "bg-emerald-50/70 border-emerald-100"
                                    }`}
                                >
                                    <p className={`text-xs font-medium ${darkMode ? "text-slate-300" : "text-slate-600"}`}>
                                        {t("HRV (SDNN)")}
                                    </p>
                                    <div className="mt-1 flex items-baseline gap-1">
                                        <span className={`text-2xl font-bold ${darkMode ? "text-emerald-400" : "text-[#2D6A4F]"}`}>
                                            48
                                        </span>
                                        <span className={`text-xs ${darkMode ? "text-slate-400" : "text-slate-500"}`}>
                                            ms
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* AI Health Summary Strip */}
                            <div
                                className={`
                                    mt-3.5
                                    rounded-xl
                                    border
                                    p-3.5
                                    ${
                                        darkMode
                                            ? "border-emerald-900/60 bg-emerald-950/30"
                                            : "border-[#D8EAE0] bg-[#F2F8F4]"
                                    }
                                `}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <p className={`text-xs font-medium ${darkMode ? "text-slate-400" : "text-[#4B5563]"}`}>
                                            {t("AI Health Analysis")}
                                        </p>
                                        <p className={`mt-0.5 text-sm font-bold ${darkMode ? "text-slate-100" : "text-[#111827]"}`}>
                                            {t("Signal Validated · Routine Review")}
                                        </p>
                                    </div>
                                    <Activity size={20} className={darkMode ? "text-emerald-400" : "text-[#2D6A4F]"} />
                                </div>

                                <div className={`mt-2.5 h-1.5 rounded-full ${darkMode ? "bg-slate-800" : "bg-[#D8EAE0]"}`}>
                                    <div className="h-1.5 w-[92%] rounded-full bg-[#2D6A4F] dark:bg-emerald-500" />
                                </div>

                                <p className={`mt-1.5 text-[11px] ${darkMode ? "text-slate-400" : "text-[#52605B]"}`}>
                                    {t("Signal Confidence")} • 92% · {t("Sample preview — not live patient data")}
                                </p>
                            </div>

                            {/* QR Health Card Preview */}
                            <div
                                className="
                                    mt-3.5
                                    rounded-xl
                                    bg-gradient-to-r
                                    from-[#1B4332]
                                    to-[#2D6A4F]
                                    p-4
                                    text-white
                                "
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[11px] text-emerald-100/90 font-medium">
                                            {t("Consent-Gated Digital Identity")}
                                        </p>
                                        <p className="text-base font-bold leading-snug">
                                            {t("QR Health Card")}
                                        </p>
                                        <p className="mt-1 text-xs text-emerald-100/85 font-mono">
                                            MJ-PAT-001 · {t("Verified Access")}
                                        </p>
                                    </div>

                                    <div className="h-12 w-12 rounded-lg bg-white text-[#1B4332] flex items-center justify-center shrink-0 shadow-xs">
                                        <QrCode size={26} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}