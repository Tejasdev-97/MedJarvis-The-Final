import { useLanguage } from "../../context/LanguageContext";

export default function WorkflowSection({ darkMode }) {
    const { t } = useLanguage();

    const steps = [
        {
            number: "1",
            color: darkMode
                ? "bg-emerald-950/80 text-emerald-300 border border-emerald-800/70"
                : "bg-[#E8F3EC] text-[#1B4332]",
            title: t("Monitor"),
            description: t(
                "Pair a reusable ESP32 wearable band over BLE for validated Spot checks or Continuous vitals and motion tracking."
            ),
        },
        {
            number: "2",
            color: darkMode
                ? "bg-sky-950/70 text-sky-300 border border-sky-900/70"
                : "bg-sky-50 text-sky-700",
            title: t("Analyze"),
            description: t(
                "Backend validation checks signal quality, drug interaction safety rules, and AI summaries of recorded charts."
            ),
        },
        {
            number: "3",
            color: darkMode
                ? "bg-amber-950/70 text-amber-300 border border-amber-900/70"
                : "bg-amber-50 text-amber-700",
            title: t("Connect"),
            description: t(
                "Patients approve scoped QR access for doctors and health workers, while high-impact alerts notify responders."
            ),
        },
        {
            number: "4",
            color: darkMode
                ? "bg-teal-950/70 text-teal-300 border border-teal-900/70"
                : "bg-teal-50 text-teal-700",
            title: t("Care"),
            description: t(
                "Clinicians record visits and prescriptions, and ambulance staff follow live GPS coordinates to hospital handover."
            ),
        },
    ];

    return (
        <section
            id="workflow"
            className={`
                scroll-mt-20
                py-16
                sm:py-20
                px-4
                sm:px-6
                transition-colors
                duration-300
                ${darkMode ? "bg-[#0B1416]" : "bg-[#FAF7F2]"}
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
                                    ? "bg-amber-950/60 border-amber-900/70 text-amber-300"
                                    : "bg-amber-50 border-amber-200/80 text-amber-800"
                            }
                        `}
                    >
                        {t("Simple Workflow")}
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
                        {t("Healthcare in Four Simple Steps")}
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
                            "From sensor verification to consent-gated consultations and emergency dispatch, MedJarvis connects each step cleanly."
                        )}
                    </p>
                </div>

                {/* Steps */}
                <div className="mt-12 sm:mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                    {steps.map((step) => (
                        <div
                            key={step.number}
                            className={`
                                rounded-2xl
                                p-6
                                sm:p-7
                                border
                                transition-all
                                duration-200
                                hover:-translate-y-1
                                ${
                                    darkMode
                                        ? "bg-[#101D20] border-slate-800 text-slate-100 hover:border-emerald-800/80 shadow-lg shadow-black/20"
                                        : "bg-white border-[#E8E0D5] text-[#111827] hover:border-[#2D6A4F]/35 shadow-sm hover:shadow-md"
                                }
                            `}
                        >
                            <div
                                className={`
                                    h-12
                                    w-12
                                    rounded-full
                                    flex
                                    items-center
                                    justify-center
                                    text-xl
                                    font-bold
                                    ${step.color}
                                `}
                            >
                                {step.number}
                            </div>

                            <h3
                                className={`mt-5 text-lg sm:text-xl font-bold ${
                                    darkMode ? "text-slate-50" : "text-[#111827]"
                                }`}
                            >
                                {step.title}
                            </h3>

                            <p
                                className={`mt-2.5 text-sm sm:text-[15px] leading-relaxed ${
                                    darkMode ? "text-slate-300" : "text-[#4B5563]"
                                }`}
                            >
                                {step.description}
                            </p>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}