export default function Button({
    children,
    onClick,
    type = "button",
    full = false,
    loading = false,
    variant = "primary",
    disabled = false,
    className = "",
}) {

    const variants = {
        primary:
            "bg-[#2D6A4F] hover:bg-[#1B4332] text-white dark:bg-emerald-600 dark:hover:bg-emerald-500",

        secondary:
            "bg-white border border-[#E8E0D5] text-[#2D6A4F] hover:bg-[#E8F5E9] hover:text-[#1B4332] dark:bg-slate-800 dark:border-slate-700 dark:text-emerald-300 dark:hover:bg-slate-700 dark:hover:text-emerald-200",

        danger:
            "bg-red-600 hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500 text-white",
    };


    return (
        <button
            type={type}
            onClick={onClick}
            disabled={loading || disabled}
            className={`
                ${full ? "w-full" : ""}
                px-5
                py-3
                rounded-xl
                font-semibold
                transition-all
                duration-200
                shadow-sm
                cursor-pointer
                disabled:opacity-60
                disabled:cursor-not-allowed
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F] dark:focus-visible:ring-emerald-400
                ${variants[variant]}
                ${className}
            `}
        >
            {loading ? "Please wait..." : children}
        </button>
    );
}