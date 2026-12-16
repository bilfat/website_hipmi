"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { apiFetch, ClientApiError } from "@/lib/client/api";
import type { ResolvedPermissions } from "@/lib/auth/permission-resolver";
import {
  Check,
  Copy,
  Loader2,
  Lock,
  Menu,
  RotateCcw,
  Send,
  X,
} from "lucide-react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  model?: string;
}

interface ScopeMeta {
  tier: "cabinet_full" | "field" | "compartment" | "project";
  label: string;
  description: string;
}

interface OfficerAiAssistantProps {
  open: boolean;
  onOpenChange: (nextOpen: boolean) => void;
  onOpenMobileMenu?: () => void;
  permissions: ResolvedPermissions;
}

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#2A1519]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#4A3B3E]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#F5ECE7] text-[#5A1722] font-mono text-[11.5px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedAiReply({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-[13px] leading-[1.6] text-[#2A1519] break-words">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split("\n")
          .map((l) => l.trimEnd())
          .filter((l) => l.trim().length > 0);
        if (lines.length === 0) return null;

        const isBulletList = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
        const isNumberedList = lines.every((l) => /^\d+[.)]\s+/.test(l.trim()));

        if (isBulletList) {
          return (
            <ul key={blockIdx} className="space-y-1.5 pl-4 list-disc marker:text-[#8C563E]">
              {lines.map((line, i) => (
                <li key={i}>{renderInlineSegments(line.trim().replace(/^[-*•]\s+/, ""))}</li>
              ))}
            </ul>
          );
        }

        if (isNumberedList) {
          return (
            <ol key={blockIdx} className="space-y-1.5 pl-4 list-decimal marker:font-semibold marker:text-[#5A1722]">
              {lines.map((line, i) => (
                <li key={i}>{renderInlineSegments(line.trim().replace(/^\d+[.)]\s+/, ""))}</li>
              ))}
            </ol>
          );
        }

        return (
          <div key={blockIdx} className="space-y-1">
            {lines.map((line, i) => (
              <p key={i}>{renderInlineSegments(line)}</p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function deriveFallbackScope(permissions: ResolvedPermissions): ScopeMeta {
  const profile = permissions.orgRoleProfile;
  if (
    profile === "top_management" ||
    profile === "sekum" ||
    profile === "bendum" ||
    permissions.isSystemAdmin
  ) {
    return {
      tier: "cabinet_full",
      label: "Seluruh Kabinet",
      description:
        "Menjawab pertanyaan data proker, persuratan, keuangan, event, agenda, serta alur fitur kabinet secara baca saja.",
    };
  }
  if (profile === "kabid") {
    return {
      tier: "field",
      label: permissions.roleScopeSubtitle || "Lingkup Bidang",
      description:
        "Menjawab data bidang, kompartemen bawahan, proker di bawah bidang, dan layanan warisan bidang secara baca saja.",
    };
  }
  if (profile === "kakom" || profile === "staff") {
    return {
      tier: "compartment",
      label: permissions.roleScopeSubtitle || "Lingkup Kompartemen",
      description:
        "Menjawab data kompartemen, proker unit, surat, keuangan, dan event kompartemen secara baca saja.",
    };
  }
  return {
    tier: "project",
    label: permissions.roleScopeSubtitle || "Proker Saya",
    description:
      "Menjawab progres, persuratan, keuangan, dan event dari proker yang kamu kelola secara baca saja.",
  };
}

export function OfficerAiAssistant({
  open,
  onOpenChange,
  onOpenMobileMenu,
  permissions,
}: OfficerAiAssistantProps) {
  const shouldReduceMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [scopeMeta, setScopeMeta] = useState<ScopeMeta>(() =>
    deriveFallbackScope(permissions),
  );
  const [suggestedPrompts, setSuggestedPrompts] = useState<string[]>([]);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const listEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setScopeMeta(deriveFallbackScope(permissions));
  }, [permissions]);

  useEffect(() => {
    if (!open) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleEsc);

    const focusTimer = setTimeout(() => {
      textareaRef.current?.focus();
    }, 120);

    if (!metaLoaded) {
      void apiFetch<{
        scope: ScopeMeta;
        suggestedPrompts: string[];
      }>("/api/v1/ai/chat")
        .then((res) => {
          if (res.scope) setScopeMeta(res.scope);
          if (Array.isArray(res.suggestedPrompts)) {
            setSuggestedPrompts(res.suggestedPrompts);
          }
          setMetaLoaded(true);
        })
        .catch(() => {
          // Keep derived scope gracefully if metadata fetch fails
        });
    }

    return () => {
      window.removeEventListener("keydown", handleEsc);
      clearTimeout(focusTimer);
    };
  }, [open, metaLoaded, onOpenChange]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({
        behavior: shouldReduceMotion ? "auto" : "smooth",
      });
    }
  }, [messages, isSending, open, shouldReduceMotion]);

  const sendMessage = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isSending) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };

    const nextHistory = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setIsSending(true);

    try {
      const res = await apiFetch<{
        reply: string;
        model: string;
        scope?: ScopeMeta;
      }>("/api/v1/ai/chat", {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          message: trimmed,
          history: nextHistory.slice(-12),
        },
      });

      if (res.scope) setScopeMeta(res.scope);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          model: res.model,
        },
      ]);
    } catch (err) {
      const message =
        err instanceof ClientApiError || err instanceof Error
          ? err.message
          : "Gagal memproses pertanyaan ke Asisten AI.";
      setErrorMsg(message);
      setLastFailedPrompt(trimmed);
      setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
      setInputValue(trimmed);
    } finally {
      setIsSending(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  const handleReset = () => {
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    textareaRef.current?.focus();
  };

  const displayPrompts =
    suggestedPrompts.length > 0
      ? suggestedPrompts
      : [
          "Ringkas progres proker sesuai lingkup saya saat ini",
          "Cek antrean persuratan dan status revisi terbaru",
          "Berapa ringkasan saldo keuangan di lingkup saya?",
          "Jelaskan alur pengajuan surat utama dan LPJ",
        ];

  return (
    <>
      {/* Desktop Bottom-Right Trigger (Hidden on Mobile — Mobile uses Sidebar Drawer entry) */}
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Buka Asisten AI Pengurus"
          className="hidden lg:inline-flex fixed bottom-5 right-5 z-40 items-center gap-2.5 pl-2 pr-4 py-1.5 rounded-full bg-[#3D0F16] hover:bg-[#5A1722] text-[#FFFDFB] border border-[#E8B577]/50 shadow-[0_14px_34px_rgba(38,8,13,0.28)] transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8B577] focus-visible:ring-offset-2 active:scale-[0.98]"
        >
          <span className="w-9 h-9 rounded-full bg-[#FFFDFB] p-1 flex items-center justify-center shrink-0 border border-[#E8B577]/45">
            <Image
              src="/assets/assest_navbar_dropdown/08-ai-assistant.png"
              alt=""
              width={32}
              height={32}
              className="w-full h-full object-contain"
            />
          </span>
          <span className="text-left leading-tight">
            <span className="text-xs font-semibold text-[#FFFDFB] block">
              Asisten AI
            </span>
            <span className="text-[10.5px] font-medium text-[#F5D6A8] block">
              Tanya Data • Read-Only
            </span>
          </span>
        </button>
      )}

      {/* Slide-Over Drawer (Mobile: from Left so it closes left; Desktop: from Right) */}
      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-[95] flex justify-start lg:justify-end"
            role="dialog"
            aria-modal="true"
            aria-label="Asisten AI Pengurus HIPMI CENTRAL"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
              onClick={() => onOpenChange(false)}
              className="fixed inset-0 bg-[#26080D]/50 backdrop-blur-[2px]"
              aria-hidden="true"
            />

            <motion.aside
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { x: isDesktop ? "100%" : "-100%" }
              }
              animate={shouldReduceMotion ? { opacity: 1 } : { x: 0 }}
              exit={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { x: isDesktop ? "100%" : "-100%" }
              }
              transition={{
                duration: shouldReduceMotion ? 0 : 0.22,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative z-10 w-full sm:w-[440px] max-w-full h-full bg-[#FFFDFB] border-r lg:border-r-0 lg:border-l border-[#E6DCD6] shadow-[12px_0_40px_rgba(38,8,13,0.22)] lg:shadow-[-12px_0_40px_rgba(38,8,13,0.22)] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <header className="px-3.5 sm:px-5 py-3.5 bg-[#3D0F16] text-white border-b border-[#E8B577]/25 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  {onOpenMobileMenu && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenMobileMenu();
                      }}
                      title="Buka Menu Navigasi"
                      aria-label="Buka Menu Navigasi"
                      className="lg:hidden min-h-[42px] min-w-[42px] -ml-1 rounded-xl flex items-center justify-center text-white/90 hover:text-[#E8B577] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                  )}
                  <div className="w-10 h-10 rounded-xl bg-[#FFFDFB] p-1 border border-[#E8B577]/45 flex items-center justify-center shrink-0">
                    <Image
                      src="/assets/assest_navbar_dropdown/08-ai-assistant.png"
                      alt="Ikon Asisten AI HIPMI"
                      width={34}
                      height={34}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-[15px] font-semibold text-white leading-snug truncate">
                      Asisten AI Pengurus
                    </h2>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#F5D6A8] mt-0.5 min-w-0">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {scopeMeta.label} • Baca Saja
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={messages.length === 0 || isSending}
                    title="Mulai percakapan baru"
                    aria-label="Mulai percakapan baru"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#F5D6A8] hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    title="Tutup panel"
                    aria-label="Tutup panel Asisten AI"
                    className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-white/85 hover:text-[#E8B577] hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </header>

              {/* Conversation Body */}
              <div className="flex-1 overflow-y-auto bg-[#FAF6F3] px-4 py-4 space-y-3.5">
                {messages.length === 0 ? (
                  <div className="space-y-4">
                    <div className="bg-white border border-[#E6DCD6] rounded-2xl p-4 space-y-2">
                      <p className="text-xs font-semibold text-[#5A1722]">
                        Lingkup Akses: {scopeMeta.label}
                      </p>
                      <p className="text-xs text-[#4A3B3E] leading-relaxed">
                        {scopeMeta.description}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-[#6B5B5E] px-1">
                        Contoh pertanyaan cepat
                      </p>
                      <div className="space-y-1.5">
                        {displayPrompts.map((promptText) => (
                          <button
                            key={promptText}
                            type="button"
                            onClick={() => void sendMessage(promptText)}
                            disabled={isSending}
                            className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white border border-[#E6DCD6] hover:border-[#5A1722]/45 hover:bg-[#FFFDFB] text-xs font-medium text-[#2A1519] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {promptText}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((msg) => {
                      const isUser = msg.role === "user";
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[90%] px-3.5 py-2.5 ${
                              isUser
                                ? "bg-[#5A1722] text-white rounded-2xl rounded-br-sm text-[13px] leading-relaxed"
                                : "bg-white border border-[#E6DCD6] text-[#2A1519] rounded-2xl rounded-bl-sm space-y-2"
                            }`}
                          >
                            {isUser ? (
                              <p className="whitespace-pre-wrap break-words">
                                {msg.text}
                              </p>
                            ) : (
                              <>
                                <FormattedAiReply text={msg.text} />
                                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F2EAE5]">
                                  <span className="text-[10px] text-[#7A686B] font-mono">
                                    {msg.model || "Gemini AI"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg.id, msg.text)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5A1722] hover:text-[#3D0F16] cursor-pointer"
                                  >
                                    {copiedId === msg.id ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        <span>Disalin</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Salin</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {isSending && (
                      <div className="flex justify-start">
                        <div className="bg-white border border-[#E6DCD6] rounded-2xl rounded-bl-sm px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-[#5E524E]">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5A1722]" />
                          <span>Membaca data sesuai lingkup...</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-2">
                    <p className="leading-snug">{errorMsg}</p>
                    {lastFailedPrompt && (
                      <button
                        type="button"
                        onClick={() => void sendMessage(lastFailedPrompt)}
                        disabled={isSending}
                        className="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Coba Lagi
                      </button>
                    )}
                  </div>
                )}

                <div ref={listEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(inputValue);
                }}
                className="bg-white border-t border-[#E6DCD6] px-4 py-3 shrink-0 space-y-2"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void sendMessage(inputValue);
                      }
                    }}
                    placeholder="Tanya progres, surat, keuangan, atau panduan fitur..."
                    disabled={isSending}
                    maxLength={2000}
                    className="flex-1 resize-none rounded-xl border border-[#DDD1CA] focus:border-[#5A1722] focus:outline-none bg-[#FCF8F6] px-3 py-2 text-[13px] text-[#2A1519] placeholder:text-[#8A7A76] disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={isSending || !inputValue.trim()}
                    aria-label="Kirim pertanyaan ke Asisten AI"
                    className="min-h-[44px] px-4 rounded-xl bg-[#5A1722] hover:bg-[#3D0F16] disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">Kirim</span>
                  </button>
                </div>

                <p className="text-[11px] text-[#6B5B5E] flex items-center gap-1.5">
                  <Lock className="w-3 h-3 shrink-0 text-[#8C563E]" aria-hidden="true" />
                  <span>
                    Mode baca saja (GET) • AI tidak dapat mengubah atau menghapus data.
                  </span>
                </p>
              </form>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
