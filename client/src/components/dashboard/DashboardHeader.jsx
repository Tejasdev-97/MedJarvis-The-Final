export default function DashboardHeader({ title, subtitle }) {
    return (
        <div className="mb-3">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-serif font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                {title}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1 font-medium text-xs sm:text-sm">
                {subtitle}
            </p>
        </div>
    );
}