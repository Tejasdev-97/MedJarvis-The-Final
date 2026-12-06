import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
    Bot,
    MessageCircle,
    Send,
    X,
    Minus,
    Loader2,
    AlertCircle,
    Sparkles,
    RotateCcw,
} from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";
import {
    sendChatbotMessage,
    sendPublicChatbotMessage,
} from "../../services/chatbotService";
import medjarvisLogo from "../../assets/medjarvis-logo.png";

function readAuthSnapshot() {
    const token = localStorage.getItem("token") || "";
    let profile = {};
    try {
        const raw = localStorage.getItem("profile");
        if (raw && raw !== "undefined" && raw !== "null") {
            profile = JSON.parse(raw) || {};
        }
    } catch {
        profile = {};
    }
    return {
        token,
        profileId: profile._id || "",
        role: profile.role || "",
        displayName: profile.displayName || profile.name || "",
    };
}

function getStarterPrompts(isAuthenticated, role) {
    if (!isAuthenticated) {
        return [
            "How does MedJarvis patient consent work?",
            "How do I scan a Health Card?",
            "What roles exist in MedJarvis?",
        ];
    }
    if (role === "Patient") {
        return [
            "What is my latest AI Health Summary?",
            "Show my recent vital signs",
            "How do I grant consent via Privacy Center?",
        ];
    }
    if (role === "Doctor") {
        return [
            "Which patients can I currently access?",
            "How do I request narrowed consent?",
            "How does Emergency Break-Glass work?",
        ];
    }
    if (role === "Super Admin") {
        return [
            "Give me a platform governance overview",
            "How are emergency break-glass policies enforced?",
        ];
    }
    return [
        "How do I use MedJarvis in my role?",
        "How does patient privacy consent work?",
    ];
}

function buildWelcomeText(auth) {
    if (!auth.token) {
        return "Hello! I am **MedJarvis AI**. Ask me how MedJarvis works — registration, QR health cards, patient consent, or platform features. Sign in to ask personalised questions.";
    }
    const greetingName = auth.displayName || "there";
    return `Hello **${greetingName}** (${auth.role || "User"})! I can help with MedJarvis workflows and questions scoped strictly to your **${auth.role}** permissions.`;
}

export default function FloatingAI() {
    const { t } = useLanguage();
    const location = useLocation();

    const [auth, setAuth] = useState(readAuthSnapshot);
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState([]);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const scrollRef = useRef(null);
    const msgCounterRef = useRef(0);
    const prevSessionSigRef = useRef(`${auth.token}::${auth.profileId}`);

    // Sync auth snapshot on route navigation, login/profile switch, and logout
    useEffect(() => {
        const syncAuth = () => {
            const next = readAuthSnapshot();
            const nextSig = `${next.token}::${next.profileId}`;
            if (nextSig !== prevSessionSigRef.current) {
                // Immediately purge previous user's conversation state on logout or account switch
                prevSessionSigRef.current = nextSig;
                setMessages([]);
                setInput("");
                setError("");
                setOpen(false);
            }
            setAuth(next);
        };

        syncAuth();
        window.addEventListener("medjarvis:logout", syncAuth);
        window.addEventListener("medjarvis:auth-changed", syncAuth);
        window.addEventListener("storage", syncAuth);
        return () => {
            window.removeEventListener("medjarvis:logout", syncAuth);
            window.removeEventListener("medjarvis:auth-changed", syncAuth);
            window.removeEventListener("storage", syncAuth);
        };
    }, [location.pathname]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, sending, open]);

    const isAuthenticated = Boolean(auth.token);
    const starters = getStarterPrompts(isAuthenticated, auth.role);
    const welcomeText = buildWelcomeText(auth);

    async function handleSend(textOverride = null) {
        const text = (textOverride ?? input).trim();
        if (!text || sending) return;

        setError("");
        if (!textOverride) setInput("");

        const userId = ++msgCounterRef.current;
        const userMsg = {
            id: `u_${userId}`,
            role: "user",
            text,
        };
        setMessages((prev) => [...prev, userMsg]);
        setSending(true);

        try {
            const latestAuth = readAuthSnapshot();
            const res = latestAuth.token
                ? await sendChatbotMessage(text)
                : await sendPublicChatbotMessage(text);

            const replyText =
                res.data?.data?.reply ||
                "I received your message, but could not generate a response.";

            const replyId = ++msgCounterRef.current;
            setMessages((prev) => [
                ...prev,
                {
                    id: `a_${replyId}`,
                    role: "assistant",
                    text: replyText,
                    safetyNotice: Boolean(res.data?.data?.isEmergencySafetyNotice),
                },
            ]);
        } catch (err) {
            if (err.response?.status === 401) {
                setMessages([]);
                setError("Your session expired. Please log in again.");
            } else {
                setError(
                    err.response?.data?.message ||
                        "Chatbot service is temporarily unavailable. Please try again."
                );
            }
        } finally {
            setSending(false);
        }
    }

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleClearVisible = () => {
        setMessages([]);
        setError("");
    };

    return (
        <>
            {/* FLOATING ROBOT LAUNCHER */}
            {!open && (
                <div className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 group">
                    {/* Tooltip */}
                    <div
                        className="
                            hidden sm:block
                            absolute right-20 top-1/2 -translate-y-1/2
                            rounded-xl bg-slate-900 dark:bg-slate-800
                            px-4 py-2 text-xs font-semibold text-white
                            opacity-0 shadow-xl border border-slate-700
                            transition-all duration-300 group-hover:opacity-100
                            whitespace-nowrap pointer-events-none
                        "
                    >
                        {t("Ask MedJarvis AI")}
                    </div>

                    {/* Floating Button with gentle ~1s attention breathe cycle */}
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-label={t("Ask MedJarvis AI")}
                        className="
                            mj-bot-attention
                            relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center
                            rounded-full bg-gradient-to-r from-[#2D6A4F] to-[#3A7D61]
                            dark:from-emerald-600 dark:to-emerald-500
                            text-white shadow-2xl cursor-pointer
                            transition-transform duration-200
                            hover:scale-105 hover:from-[#1B4332] hover:to-[#2D6A4F]
                            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D6A4F] focus-visible:ring-offset-2
                            active:scale-95
                        "
                    >
                        <span className="absolute inset-0 rounded-full animate-ping motion-reduce:animate-none bg-emerald-400 opacity-20 pointer-events-none" />
                        <Bot size={28} className="relative z-10" />
                    </button>

                    {/* Online Badge */}
                    <div
                        className="
                            pointer-events-none
                            absolute -top-1 -right-1 flex h-5 w-5 sm:h-6 sm:w-6
                            items-center justify-center rounded-full
                            bg-emerald-500 border-2 border-white dark:border-slate-900
                        "
                    >
                        <MessageCircle size={11} className="text-white" />
                    </div>
                </div>
            )}

            {/* CHATBOT CONVERSATION PANEL */}
            {open && (
                <section
                    aria-label="MedJarvis AI Assistant"
                    className="
                        fixed z-[60]
                        inset-x-3 bottom-3 h-[80dvh]
                        sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[400px] sm:h-[560px] sm:max-h-[calc(100dvh-3rem)]
                        flex flex-col rounded-3xl overflow-hidden shadow-2xl
                        border border-[#E8E0D5] dark:border-slate-700
                        bg-[#FAF7F2] dark:bg-slate-900
                        text-slate-900 dark:text-slate-100
                    "
                >
                    {/* Header */}
                    <header className="px-4 py-3.5 bg-[#2D6A4F] dark:bg-slate-950 border-b border-[#1B4332]/30 dark:border-slate-800 text-white flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-white/95 p-1 flex items-center justify-center shrink-0 shadow-xs">
                                <img
                                    src={medjarvisLogo}
                                    alt="MedJarvis"
                                    className="w-full h-full object-contain rounded-lg"
                                />
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-sm font-bold tracking-tight flex items-center gap-1.5 truncate">
                                    <span>MedJarvis AI</span>
                                    <Sparkles size={13} className="text-emerald-300 shrink-0" />
                                </h2>
                                <p className="text-[11px] text-emerald-100 dark:text-emerald-300 truncate">
                                    {isAuthenticated
                                        ? `${auth.role || "User"}${auth.displayName ? ` · ${auth.displayName}` : ""}`
                                        : "Website Assistant (Guest)"}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                            {messages.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleClearVisible}
                                    title="Clear visible chat"
                                    aria-label="Clear visible chat"
                                    className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
                                >
                                    <RotateCcw size={15} />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                title="Minimise chatbot"
                                aria-label="Minimise chatbot"
                                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
                            >
                                <Minus size={16} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                title="Close chatbot"
                                aria-label="Close chatbot"
                                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </header>

                    {/* Messages Scroll Area */}
                    <div
                        ref={scrollRef}
                        className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF7F2] dark:bg-slate-900"
                    >
                        {/* Welcome Bubble */}
                        <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-[#2D6A4F] dark:bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                                <Bot size={15} />
                            </div>
                            <div className="rounded-2xl rounded-tl-sm bg-white dark:bg-slate-800 border border-[#E8E0D5] dark:border-slate-700 px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 dark:text-slate-100 shadow-xs max-w-[85%]">
                                <ReactMarkdown>{welcomeText}</ReactMarkdown>
                            </div>
                        </div>

                        {/* Quick Starter Prompts (before first message) */}
                        {messages.length === 0 && (
                            <div className="pl-9 flex flex-wrap gap-1.5">
                                {starters.map((prompt) => (
                                    <button
                                        key={prompt}
                                        type="button"
                                        onClick={() => handleSend(prompt)}
                                        className="text-left text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-[#E8F5E9] hover:bg-[#D8F3DC] text-[#1B4332] border border-[#B7E4C7] dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 dark:text-emerald-200 dark:border-emerald-800 transition cursor-pointer"
                                    >
                                        {prompt}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Conversation Turns */}
                        {messages.map((m) => (
                            <div
                                key={m.id}
                                className={`flex items-start gap-2 ${
                                    m.role === "user" ? "justify-end" : "justify-start"
                                }`}
                            >
                                {m.role !== "user" && (
                                    <div className="w-7 h-7 rounded-full bg-[#2D6A4F] dark:bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                                        <Bot size={15} />
                                    </div>
                                )}

                                <div
                                    className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed max-w-[85%] shadow-xs ${
                                        m.role === "user"
                                            ? "rounded-tr-sm bg-[#2D6A4F] dark:bg-emerald-600 text-white whitespace-pre-wrap"
                                            : "rounded-tl-sm bg-white dark:bg-slate-800 border border-[#E8E0D5] dark:border-slate-700 text-slate-800 dark:text-slate-100 space-y-1.5"
                                    }`}
                                >
                                    {m.role === "user" ? (
                                        m.text
                                    ) : (
                                        <>
                                            <ReactMarkdown
                                                components={{
                                                    p: ({ children }) => (
                                                        <p className="mb-1.5 last:mb-0">{children}</p>
                                                    ),
                                                    ul: ({ children }) => (
                                                        <ul className="list-disc pl-4 space-y-0.5 mb-1.5">
                                                            {children}
                                                        </ul>
                                                    ),
                                                    ol: ({ children }) => (
                                                        <ol className="list-decimal pl-4 space-y-0.5 mb-1.5">
                                                            {children}
                                                        </ol>
                                                    ),
                                                }}
                                            >
                                                {m.text}
                                            </ReactMarkdown>
                                            {m.safetyNotice && (
                                                <div className="mt-2 p-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-red-700 dark:text-red-300">
                                                    Urgent clinical symptoms require immediate in-person emergency care.
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}

                        {sending && (
                            <div className="flex items-start gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-[#2D6A4F] dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                    <Bot size={15} />
                                </div>
                                <div className="rounded-2xl rounded-tl-sm bg-white dark:bg-slate-800 border border-[#E8E0D5] dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                                    <Loader2 size={14} className="animate-spin text-[#2D6A4F] dark:text-emerald-400" />
                                    <span>Thinking...</span>
                                </div>
                            </div>
                        )}

                        {error && (
                            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}
                    </div>

                    {/* Input Footer */}
                    <div className="p-3 bg-white dark:bg-slate-950 border-t border-[#E8E0D5] dark:border-slate-800 shrink-0">
                        <div className="flex items-end gap-2">
                            <textarea
                                rows={1}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Ask MedJarvis AI... (Enter to send)"
                                aria-label="Chat message input"
                                className="
                                    flex-1 max-h-24 min-h-[40px] px-3.5 py-2.5
                                    rounded-xl border border-[#E8E0D5] dark:border-slate-700
                                    bg-[#FAF7F2] dark:bg-slate-900
                                    text-xs sm:text-sm text-slate-900 dark:text-slate-100
                                    placeholder:text-slate-500 dark:placeholder:text-slate-400
                                    focus:outline-none focus:ring-2 focus:ring-[#2D6A4F] dark:focus:ring-emerald-500
                                    resize-none
                                "
                            />
                            <button
                                type="button"
                                onClick={() => handleSend()}
                                disabled={sending || !input.trim()}
                                aria-label="Send message"
                                className="
                                    h-10 w-10 rounded-xl shrink-0
                                    bg-[#2D6A4F] hover:bg-[#1B4332]
                                    dark:bg-emerald-600 dark:hover:bg-emerald-500
                                    text-white flex items-center justify-center
                                    transition shadow-sm cursor-pointer
                                    disabled:opacity-50 disabled:cursor-not-allowed
                                "
                            >
                                <Send size={16} />
                            </button>
                        </div>
                    </div>
                </section>
            )}
        </>
    );
}
