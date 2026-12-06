import { useNavigate } from "react-router-dom";

import Navbar from "../components/landing/Navbar";
import HeroSection from "../components/landing/HeroSection";
import FeatureSection from "../components/landing/FeatureSection";
import WorkflowSection from "../components/landing/WorkflowSection";
import RolesSection from "../components/landing/RolesSection";
import CTASection from "../components/landing/CTASection";
import FooterSection from "../components/landing/FooterSection";
import BackToTop from "../components/landing/BackToTop";
import { useTheme } from "../context/ThemeContext";

export default function LandingPage() {
    const navigate = useNavigate();
    const { isDark } = useTheme();
    const darkMode = isDark;

    return (
        <div
            className={`
                min-h-screen
                overflow-x-clip
                transition-colors
                duration-300
                ${
                    darkMode
                        ? "bg-[#0B1416] text-slate-100"
                        : "bg-[#FAF7F2] text-[#111827]"
                }
            `}
        >
            <Navbar />

            <main>
                <HeroSection
                    darkMode={darkMode}
                    navigate={navigate}
                />

                <FeatureSection
                    darkMode={darkMode}
                />

                <WorkflowSection
                    darkMode={darkMode}
                />

                <RolesSection
                    darkMode={darkMode}
                />

                <CTASection
                    darkMode={darkMode}
                    navigate={navigate}
                />
            </main>

            <FooterSection
                darkMode={darkMode}
            />

            <BackToTop />
        </div>
    );
}