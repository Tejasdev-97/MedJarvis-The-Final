/**
 * StatCard.jsx
 *
 * Polished, interactive statistic card for MedJarvis dashboard.
 * - Entire card is clickable with keyboard navigation (Enter/Space).
 * - Subtle semantic background tints (emergency, operational, waiting, completed).
 * - Compact design without footer view link.
 * - Smooth hover scale(1.02) and active pressed state.
 */

const VARIANTS = {
    emergency: {
        card: "bg-[#FFF5F5] border-[#FED7D7] hover:border-red-300 hover:bg-[#FFEBEB] dark:bg-red-950/20 dark:border-red-900/40 dark:hover:border-red-800/60 dark:hover:bg-red-950/30",
        iconBox: "bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300",
        title: "text-red-700 dark:text-red-300",
    },
    operational: {
        card: "bg-[#F0F7FF] border-[#BAE6FD] hover:border-blue-300 hover:bg-[#E5F2FF] dark:bg-blue-950/20 dark:border-blue-900/40 dark:hover:border-blue-800/60 dark:hover:bg-blue-950/30",
        iconBox: "bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300",
        title: "text-blue-700 dark:text-blue-300",
    },
    waiting: {
        card: "bg-[#FFFBF0] border-[#FDE68A] hover:border-amber-300 hover:bg-[#FEF3C7]/60 dark:bg-amber-950/20 dark:border-amber-900/40 dark:hover:border-amber-800/60 dark:hover:bg-amber-950/30",
        iconBox: "bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300",
        title: "text-amber-800 dark:text-amber-300",
    },
    completed: {
        card: "bg-[#F2F9F5] border-[#B7E4C7] hover:border-[#2D6A4F]/40 hover:bg-[#E5F6EA] dark:bg-emerald-950/20 dark:border-emerald-900/40 dark:hover:border-emerald-800/60 dark:hover:bg-emerald-950/30",
        iconBox: "bg-[#D8F3DC] text-[#2D6A4F] dark:bg-emerald-900/50 dark:text-emerald-300",
        title: "text-[#2D6A4F] dark:text-emerald-300",
    },
    lavender: {
        card: "bg-[#F7F4FD] border-[#DDD6FE] hover:border-purple-300 hover:bg-[#F3EFFD] dark:bg-purple-950/20 dark:border-purple-900/40 dark:hover:border-purple-800/60 dark:hover:bg-purple-950/30",
        iconBox: "bg-purple-100 text-purple-600 dark:bg-purple-900/50 dark:text-purple-300",
        title: "text-purple-700 dark:text-purple-300",
    },
    default: {
        card: "bg-white border-[#E8E0D5] hover:border-[#2D6A4F]/30 hover:bg-[#FAF7F2] dark:bg-slate-900 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-850",
        iconBox: "bg-[#EDF3EF] text-[#2D6A4F] dark:bg-slate-800 dark:text-emerald-400",
        title: "text-slate-600 dark:text-slate-400",
    },
};

export default function StatCard({
    title,
    value,
    subtitle,
    icon: Icon,
    color,
    variant = "default",
    onClick,
    compact = false,
}) {
    // Select visual styling variant
    const style = VARIANTS[variant] || VARIANTS.default;

    const handleKeyDown = (e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
        }
    };

    // When not clickable, strip interactive hover/active utilities
    const cardBaseStyle = onClick
        ? style.card
        : style.card
            .split(" ")
            .filter((c) => !c.startsWith("hover:") && !c.startsWith("active:"))
            .join(" ") + " cursor-default select-none";

    const isLongValue = String(value || "").length > 6;

    return (
        <div
            role={onClick ? "button" : undefined}
            tabIndex={onClick ? 0 : undefined}
            onClick={onClick}
            onKeyDown={handleKeyDown}
            aria-label={`${title}: ${value}. ${subtitle || ""}`}
            className={`
                group relative
                rounded-2xl
                border
                shadow-sm
                ${compact ? "p-3" : "p-4 sm:p-5"}
                transition-all duration-200 ease-out
                ${onClick ? "cursor-pointer hover:scale-[1.02] hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F]" : "cursor-default"}
                ${cardBaseStyle}
                touch-manipulation
            `}
        >
            <div className="flex justify-between items-start gap-2">
                <div className="min-w-0 flex-1">
                    <p
                        className={`${
                            compact
                                ? "text-[10px] leading-tight min-h-[26px] flex items-center"
                                : "text-[11px] sm:text-xs truncate"
                        } font-bold uppercase tracking-wider ${style.title}`}
                    >
                        {title}
                    </p>

                    <h2
                        className={`font-extrabold text-slate-900 dark:text-slate-100 tracking-tight ${
                            compact
                                ? isLongValue
                                    ? "text-sm sm:text-base mt-1 leading-snug"
                                    : "text-xl sm:text-2xl mt-0.5 leading-none"
                                : "text-2xl sm:text-3xl mt-1 truncate"
                        }`}
                    >
                        {value}
                    </h2>

                    <p
                        className={`${compact ? "text-[11px] mt-1" : "text-xs mt-1.5"} text-slate-500 dark:text-slate-400 font-medium line-clamp-1`}
                    >
                        {subtitle}
                    </p>
                </div>

                <div
                    className={`
                        rounded-xl ${compact ? "p-1.5" : "p-2.5"} shrink-0
                        transition-transform duration-200
                        ${onClick ? "group-hover:scale-105" : ""}
                        ${style.iconBox}
                    `}
                    style={
                        color && !VARIANTS[variant]
                            ? { backgroundColor: `${color}18`, color }
                            : undefined
                    }
                >
                    {Icon && <Icon size={compact ? 16 : 22} className="shrink-0" />}
                </div>
            </div>
        </div>
    );
}
