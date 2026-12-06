import { useNavigate } from "react-router-dom";
import { Zap, ChevronRight } from "lucide-react";

export default function QuickActions({ actions = [], compact = false }) {
    const navigate = useNavigate();

    return (
        <div className={`bg-white border border-[#E8E0D5] text-slate-800 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-100 rounded-2xl ${compact ? "p-4 sm:p-4.5" : "p-5 sm:p-6"} shadow-sm transition-colors duration-300 flex flex-col justify-between`}>
            <div>
                <div className={`flex items-center gap-2 ${compact ? "mb-3" : "mb-4"}`}>
                    <div className="w-8 h-8 rounded-lg bg-[#D8F3DC] dark:bg-emerald-950/60 flex items-center justify-center">
                        <Zap className="text-[#2D6A4F] dark:text-emerald-400" size={17} />
                    </div>
                    <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-slate-100 font-serif">
                        Quick Actions
                    </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    {actions.map((item) => {
                        const Icon = item.icon;

                        return (
                            <button
                                key={item.title}
                                type="button"
                                onClick={() => item.path && navigate(item.path)}
                                className={`
                                    group flex items-center justify-between ${compact ? "p-2.5 sm:p-3" : "p-3.5 sm:p-4"} rounded-xl
                                    border border-[#E8E0D5] dark:border-slate-800
                                    bg-[#FAF7F2]/90 dark:bg-slate-800/50
                                    hover:bg-white dark:hover:bg-slate-800
                                    hover:border-[#2D6A4F]/40 dark:hover:border-emerald-500/40
                                    hover:shadow-md hover:scale-[1.02]
                                    active:scale-[0.98]
                                    transition-all duration-200 ease-out
                                    text-left cursor-pointer
                                    focus-visible:ring-2 focus-visible:ring-[#2D6A4F] focus-visible:outline-none
                                `}
                            >
                                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                                    <div className={`${compact ? "w-9 h-9" : "w-10 h-10"} rounded-xl bg-[#D8F3DC] dark:bg-emerald-950/70 border border-[#B7E4C7]/60 dark:border-emerald-800/40 flex items-center justify-center shrink-0 group-hover:bg-[#2D6A4F] group-hover:border-[#2D6A4F] transition-all duration-200`}>
                                        <Icon
                                            size={compact ? 18 : 20}
                                            className="text-[#2D6A4F] dark:text-emerald-400 group-hover:text-white transition-colors duration-200"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <span className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100 group-hover:text-[#2D6A4F] dark:group-hover:text-emerald-400 transition-colors truncate block">
                                            {item.title}
                                        </span>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium hidden sm:block truncate">
                                            {item.description || "Open shortcut"}
                                        </span>
                                    </div>
                                </div>

                                <ChevronRight
                                    size={16}
                                    className="text-slate-400 group-hover:text-[#2D6A4F] dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 ml-2"
                                />
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
