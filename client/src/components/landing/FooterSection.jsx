import Logo from "../common/Logo";
import { useLanguage } from "../../context/LanguageContext";

export default function FooterSection({ darkMode }) {
    const { t } = useLanguage();

    const quickLinks = [
        { label: t("Home"), href: "#home" },
        { label: t("Features"), href: "#features" },
        { label: t("Workflow"), href: "#workflow" },
        { label: t("Roles"), href: "#roles" }
    ];

    const services = [
        t("AI Health Summary"),
        t("QR Health Identity"),
        t("ESP32 BLE Monitoring"),
        t("Emergency Dispatch")
    ];

    const support = [
        t("Consent Privacy Controls"),
        t("Multilingual Interface"),
        t("Drug Interaction Checker"),
        t("Academic Prototype Notice")
    ];

    return (
        <footer
            className={`
                pt-14
                pb-8
                px-4
                sm:px-6
                border-t
                transition-colors
                duration-300
                ${darkMode ? "bg-[#081012] border-slate-800" : "bg-[#F3EFE7] border-[#E8E0D5]"}
            `}
        >
            <div className="max-w-7xl mx-auto">
                <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
                    {/* Brand */}
                    <div>
                        <Logo variant="sidebar" />
                        <p className={`mt-4 text-sm leading-relaxed ${darkMode ? "text-slate-400" : "text-[#4B5563]"}`}>
                            {t("MedJarvis is an academic AI healthcare prototype connecting patients, clinicians, health workers, and ambulance teams on one consent-driven ecosystem.")}
                        </p>
                    </div>

                    {/* Quick Links */}
                    <div>
                        <h3 className={`text-base font-bold ${darkMode ? "text-slate-100" : "text-[#111827]"}`}>
                            {t("Quick Links")}
                        </h3>

                        <ul className="mt-4 space-y-2.5 text-sm">
                            {quickLinks.map((link) => (
                                <li key={link.label}>
                                    <a
                                        href={link.href}
                                        className={`transition-colors duration-200 cursor-pointer ${
                                            darkMode
                                                ? "text-slate-300 hover:text-emerald-300"
                                                : "text-[#4B5563] hover:text-[#1B4332]"
                                        }`}
                                    >
                                        {link.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Capabilities */}
                    <div>
                        <h3 className={`text-base font-bold ${darkMode ? "text-slate-100" : "text-[#111827]"}`}>
                            {t("Capabilities")}
                        </h3>

                        <ul className="mt-4 space-y-2.5 text-sm">
                            {services.map((item) => (
                                <li key={item} className={darkMode ? "text-slate-400" : "text-[#4B5563]"}>
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Platform Notes */}
                    <div>
                        <h3 className={`text-base font-bold ${darkMode ? "text-slate-100" : "text-[#111827]"}`}>
                            {t("Platform Scope")}
                        </h3>

                        <ul className="mt-4 space-y-2.5 text-sm">
                            {support.map((item) => (
                                <li key={item} className={darkMode ? "text-slate-400" : "text-[#4B5563]"}>
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Bottom Bar */}
                <div
                    className={`
                        mt-10
                        pt-6
                        border-t
                        flex
                        flex-col
                        md:flex-row
                        justify-between
                        items-center
                        gap-3
                        ${darkMode ? "border-slate-800" : "border-[#E8E0D5]"}
                    `}
                >
                    <p className={`text-xs sm:text-sm ${darkMode ? "text-slate-400" : "text-[#52605B]"}`}>
                        © {new Date().getFullYear()} MedJarvis. {t("All rights reserved.")}
                    </p>

                    <p className={`text-xs sm:text-sm text-center ${darkMode ? "text-slate-400" : "text-[#52605B]"}`}>
                        {t("Academic healthcare engineering prototype — assistive insights, not a certified medical device.")}
                    </p>
                </div>
            </div>
        </footer>
    );
}