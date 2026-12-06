import medjarvisLogo from "../../assets/medjarvis-logo.png";

const VARIANT_STYLES = {
    default: {
        wrapper: "gap-4",
        badge: "w-14 h-14 rounded-2xl",
        title: "font-serif text-3xl text-[#2D6A4F] dark:text-[#40916C]",
        subtitle: "text-gray-500 dark:text-slate-400 text-sm",
    },
    sidebar: {
        wrapper: "min-w-0 gap-3",
        badge: "h-11 w-11 rounded-xl",
        badgeCollapsed: "h-10 w-10 rounded-xl",
        title: "truncate text-[21px] font-bold tracking-tight text-[#164B45] dark:text-emerald-400",
        subtitle: "mt-1 truncate text-[11px] font-medium tracking-wide text-[#52645E] dark:text-slate-400",
    },
    compact: {
        wrapper: "gap-2",
        badge: "h-7 w-7 sm:h-8 sm:w-8 rounded-lg",
        title: "text-[15px] sm:text-base font-bold font-serif tracking-tight text-[#164B45] dark:text-emerald-400",
        subtitle: "text-[10px] text-[#52645E] dark:text-slate-400",
    },
};

export default function Logo({
    center = false,
    variant = "default",
    showText = true,
    subtitle = "Rural Health Intelligence",
    collapsed = false,
    className = "",
}) {
    const styles = VARIANT_STYLES[variant] || VARIANT_STYLES.default;
    const badgeSize =
        collapsed && styles.badgeCollapsed ? styles.badgeCollapsed : styles.badge;

    return (
        <div
            className={`
                flex
                items-center
                ${styles.wrapper}
                ${center ? "justify-center" : ""}
                ${className}
            `}
        >
            <div
                className={`
                    ${badgeSize}
                    bg-[#FDF3E0]
                    overflow-hidden
                    flex
                    items-center
                    justify-center
                    shrink-0
                    ring-1
                    ring-[#2D6A4F]/15
                    dark:ring-emerald-400/25
                    shadow-sm
                `}
            >
                <img
                    src={medjarvisLogo}
                    alt="MedJarvis"
                    className="h-full w-full object-contain"
                />
            </div>

            {showText && (
                <div className={variant === "sidebar" ? "min-w-0 leading-none" : ""}>
                    {variant === "default" ? (
                        <h2 className={styles.title}>MedJarvis</h2>
                    ) : (
                        <p className={styles.title}>MedJarvis</p>
                    )}

                    {variant !== "compact" && subtitle && (
                        <p className={styles.subtitle}>{subtitle}</p>
                    )}
                </div>
            )}
        </div>
    );
}