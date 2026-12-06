import Button from "../common/Button";
import { useLanguage } from "../../context/LanguageContext";

export default function CTASection({ darkMode, navigate }) {
    const { t } = useLanguage();

    return (
        <section
            className={`
                py-16
                sm:py-20
                px-4
                sm:px-6
                transition-colors
                duration-300
                ${darkMode ? "bg-[#0B1416]" : "bg-[#FAF7F2]"}
            `}
        >
            <div className="max-w-6xl mx-auto">
                <div
                    className={`
                        rounded-3xl
                        bg-gradient-to-br
                        from-[#1B4332]
                        via-[#2D6A4F]
                        to-[#245741]
                        px-6
                        py-12
                        sm:px-12
                        sm:py-14
                        text-center
                        text-white
                        border
                        ${
                            darkMode
                                ? "border-emerald-800/60 shadow-2xl shadow-black/40"
                                : "border-[#1B4332]/20 shadow-xl shadow-[#1B4332]/10"
                        }
                    `}
                >
                    {/* Heading */}
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
                        {t("Ready to Experience")}
                        <br />
                        {t("Smarter Healthcare?")}
                    </h2>

                    {/* Description */}
                    <p className="mt-5 max-w-2xl mx-auto text-base sm:text-lg leading-relaxed text-emerald-50/90">
                        {t(
                            "Sign in to explore role-based patient timelines, consent-gated QR health cards, drug interaction checks, and live ESP32 wearable monitoring."
                        )}
                    </p>

                    {/* Buttons */}
                    <div className="mt-8 flex flex-wrap justify-center gap-4">
                        <Button
                            variant="secondary"
                            onClick={() => navigate("/login")}
                            className="!bg-white !text-[#1B4332] !border-white hover:!bg-[#FAF7F2] px-7 py-3"
                        >
                            {t("Get Started")}
                        </Button>

                        <button
                            type="button"
                            onClick={() => {
                                const section = document.getElementById("features");
                                if (section) {
                                    section.scrollIntoView({ behavior: "smooth" });
                                }
                            }}
                            className="
                                rounded-xl
                                border
                                border-white/70
                                px-7
                                py-3
                                font-semibold
                                text-white
                                transition-colors
                                duration-200
                                cursor-pointer
                                hover:bg-white/15
                            "
                        >
                            {t("Learn More")}
                        </button>
                    </div>

                    {/* Prototype Capability Summary */}
                    <div className="mt-10 pt-8 border-t border-white/15 grid gap-6 sm:grid-cols-3">
                        <div>
                            <p className="text-2xl sm:text-3xl font-bold">
                                {t("6 Roles")}
                            </p>
                            <p className="mt-1 text-sm text-emerald-100/90">
                                {t("Patient, Clinical, Admin & Dispatch")}
                            </p>
                        </div>

                        <div>
                            <p className="text-2xl sm:text-3xl font-bold">
                                {t("6 Languages")}
                            </p>
                            <p className="mt-1 text-sm text-emerald-100/90">
                                {t("Multilingual PWA Interface")}
                            </p>
                        </div>

                        <div>
                            <p className="text-2xl sm:text-3xl font-bold">
                                {t("AI + QR + BLE")}
                            </p>
                            <p className="mt-1 text-sm text-emerald-100/90">
                                {t("Academic Prototype Ecosystem")}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}