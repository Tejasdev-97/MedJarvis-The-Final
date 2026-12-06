import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Menu,
    X,
    Globe,
    ChevronDown,
    Moon,
    Sun
} from "lucide-react";

import Logo from "../common/Logo";
import Button from "../common/Button";
import { useTheme } from "../../context/ThemeContext";
import { useLanguage } from "../../context/LanguageContext";

export default function Navbar() {
    const navigate = useNavigate();
    const { isDark, toggleTheme } = useTheme();
    const { language, setLanguage, t } = useLanguage();
    const darkMode = isDark;

    const [mobileMenu, setMobileMenu] = useState(false);

    const navLinks = [
        { label: t("Home"), href: "#home" },
        { label: t("Features"), href: "#features" },
        { label: t("Workflow"), href: "#workflow" },
        { label: t("Roles"), href: "#roles" },
    ];

    return (
        <>
            <header
                className={`
                    fixed
                    top-0
                    left-0
                    right-0
                    z-50
                    backdrop-blur-md
                    border-b
                    transition-colors
                    duration-300
                    ${
                        darkMode
                            ? "bg-[#0B1416]/90 border-slate-800"
                            : "bg-[#FAF7F2]/90 border-[#E8E0D5]"
                    }
                `}
            >
                <div className="max-w-7xl mx-auto px-4 sm:px-6">
                    <div className="h-16 flex items-center justify-between gap-4">
                        <a
                            href="#home"
                            className="shrink-0 rounded-xl focus-visible:outline-none"
                            aria-label="MedJarvis Home"
                        >
                            <Logo variant="sidebar" />
                        </a>

                        {/* Desktop Navigation */}
                        <nav className="hidden lg:flex items-center gap-7">
                            {navLinks.map((link) => (
                                <a
                                    key={link.href}
                                    href={link.href}
                                    className={`
                                        text-sm
                                        font-semibold
                                        transition-colors duration-200 cursor-pointer
                                        ${
                                            darkMode
                                                ? "text-slate-200 hover:text-emerald-300"
                                                : "text-[#374151] hover:text-[#2D6A4F]"
                                        }
                                    `}
                                >
                                    {link.label}
                                </a>
                            ))}
                        </nav>

                        {/* Right Side Desktop */}
                        <div className="hidden lg:flex items-center gap-3">
                            <div className="relative">
                                <select
                                    aria-label={t("Language")}
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className={`
                                        appearance-none
                                        rounded-xl
                                        h-10
                                        pl-9
                                        pr-8
                                        text-sm
                                        font-medium
                                        border
                                        outline-none
                                        cursor-pointer
                                        transition-colors duration-200
                                        ${
                                            darkMode
                                                ? "bg-slate-900 border-slate-700 text-slate-100 hover:border-slate-600"
                                                : "bg-white border-[#E8E0D5] text-[#111827] hover:border-[#2D6A4F]/50"
                                        }
                                    `}
                                >
                                    <option>English</option>
                                    <option>हिन्दी</option>
                                    <option>ಕನ್ನಡ</option>
                                    <option>मराठी</option>
                                    <option>தமிழ்</option>
                                    <option>తెలుగు</option>
                                </select>

                                <Globe
                                    size={16}
                                    className="absolute left-3 top-3 text-[#2D6A4F] dark:text-emerald-400 pointer-events-none"
                                />

                                <ChevronDown
                                    size={15}
                                    className={`absolute right-2.5 top-3 pointer-events-none ${
                                        darkMode ? "text-slate-400" : "text-slate-500"
                                    }`}
                                />
                            </div>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                title={darkMode ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                                aria-label={darkMode ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                                className={`
                                    h-10
                                    w-10
                                    rounded-xl
                                    border
                                    flex
                                    items-center
                                    justify-center
                                    transition-colors duration-200 cursor-pointer
                                    ${
                                        darkMode
                                            ? "bg-slate-900 border-slate-700 text-amber-300 hover:bg-slate-800"
                                            : "bg-white border-[#E8E0D5] text-[#374151] hover:bg-[#F3EFE7] hover:border-[#2D6A4F]/50"
                                    }
                                `}
                            >
                                {darkMode ? <Sun size={18} /> : <Moon size={18} />}
                            </button>

                            <Button
                                onClick={() => navigate("/login")}
                                className="py-2 px-5 text-sm"
                            >
                                {t("Sign In")}
                            </Button>
                        </div>

                        {/* Mobile/Tablet Quick Controls */}
                        <div className="flex lg:hidden items-center gap-2">
                            <button
                                type="button"
                                onClick={toggleTheme}
                                title={darkMode ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                                aria-label={darkMode ? t("Switch to Light Mode") : t("Switch to Dark Mode")}
                                className={`
                                    h-9
                                    w-9
                                    rounded-lg
                                    border
                                    flex
                                    items-center
                                    justify-center
                                    transition-colors duration-200 cursor-pointer
                                    ${
                                        darkMode
                                            ? "bg-slate-900 border-slate-700 text-amber-300"
                                            : "bg-white border-[#E8E0D5] text-[#374151]"
                                    }
                                `}
                            >
                                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                            </button>

                            <button
                                type="button"
                                onClick={() => setMobileMenu(!mobileMenu)}
                                aria-label={mobileMenu ? "Close navigation menu" : "Open navigation menu"}
                                aria-expanded={mobileMenu}
                                className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                                    darkMode
                                        ? "bg-slate-900 border-slate-700 text-slate-200"
                                        : "bg-white border-[#E8E0D5] text-[#111827]"
                                }`}
                            >
                                {mobileMenu ? <X size={20} /> : <Menu size={20} />}
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {mobileMenu && (
                <div
                    className={`
                        fixed
                        top-16
                        left-0
                        right-0
                        z-40
                        border-b
                        shadow-xl
                        transition-colors duration-300
                        ${
                            darkMode
                                ? "bg-[#0F191C] border-slate-800"
                                : "bg-[#FAF7F2] border-[#E8E0D5]"
                        }
                    `}
                >
                    <div className="flex flex-col gap-3 p-5 max-w-7xl mx-auto">
                        {navLinks.map((link) => (
                            <a
                                key={link.href}
                                href={link.href}
                                onClick={() => setMobileMenu(false)}
                                className={`font-semibold py-2 px-2 rounded-lg transition-colors ${
                                    darkMode
                                        ? "text-slate-200 hover:bg-slate-800/70 hover:text-emerald-300"
                                        : "text-[#1F2937] hover:bg-white hover:text-[#2D6A4F]"
                                }`}
                            >
                                {link.label}
                            </a>
                        ))}

                        <div className="pt-2 border-t border-[#E8E0D5] dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                            <div className="relative flex-1">
                                <select
                                    aria-label={t("Language")}
                                    value={language}
                                    onChange={(e) => setLanguage(e.target.value)}
                                    className={`
                                        w-full
                                        appearance-none
                                        rounded-xl
                                        h-10
                                        pl-9
                                        pr-8
                                        text-sm
                                        font-medium
                                        border
                                        outline-none
                                        cursor-pointer
                                        ${
                                            darkMode
                                                ? "bg-slate-900 border-slate-700 text-slate-100"
                                                : "bg-white border-[#E8E0D5] text-[#111827]"
                                        }
                                    `}
                                >
                                    <option>English</option>
                                    <option>हिन्दी</option>
                                    <option>ಕನ್ನಡ</option>
                                    <option>मराठी</option>
                                    <option>தமிழ்</option>
                                    <option>తెలుగు</option>
                                </select>
                                <Globe
                                    size={16}
                                    className="absolute left-3 top-3 text-[#2D6A4F] dark:text-emerald-400 pointer-events-none"
                                />
                                <ChevronDown
                                    size={15}
                                    className="absolute right-3 top-3 text-slate-400 pointer-events-none"
                                />
                            </div>

                            <Button
                                full
                                onClick={() => {
                                    setMobileMenu(false);
                                    navigate("/login");
                                }}
                                className="sm:w-auto py-2.5"
                            >
                                {t("Sign In")}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}