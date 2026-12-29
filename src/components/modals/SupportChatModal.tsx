"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, MoreVertical, Paperclip, Send, Smile, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

interface SupportChatMessage {
  id: number;
  senderRole: "user" | "agent" | "system";
  agentName?: string | null;
  body: string;
  quotedText?: string | null;
  attachmentName?: string | null;
  createdAt: string;
}

interface SupportChatModalProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_EMOJIS = ["😊", "👍", "🙏", "🩶", "😂", "😢", "🔥", "✅"];
const GUEST_KEY_STORAGE = "1win_support_session_key";

function getOrCreateGuestKey(): string {
  if (typeof window === "undefined") return "guest_ssr";
  try {
    const existing = window.localStorage.getItem(GUEST_KEY_STORAGE);
    if (existing && existing.length >= 6) return existing;
    const fresh = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(GUEST_KEY_STORAGE, fresh);
    return fresh;
  } catch {
    return `guest_${Date.now().toString(36)}`;
  }
}

function formatTimeHHMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function formatDateDDMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}.${mm}`;
}

/** Clean illustrated circular support manager avatar matching reference header */
function SupportManagerAvatar() {
  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#164E87] via-[#1E6BC2] to-[#0B2D52] ring-1 ring-slate-200">
      <svg viewBox="0 0 40 40" className="h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="supBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1B5EA8" />
            <stop offset="100%" stopColor="#0C2E54" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" fill="url(#supBg)" />
        {/* Floating white cards accent behind agent */}
        <rect x="27" y="9" width="8" height="6" rx="1.5" fill="#E0F2FE" opacity="0.8" transform="rotate(-12 31 12)" />
        <rect x="5" y="13" width="7" height="5" rx="1.5" fill="#BAE6FD" opacity="0.7" transform="rotate(14 8 15)" />
        {/* Hair */}
        <ellipse cx="20" cy="17" rx="7.5" ry="8.5" fill="#1E293B" />
        {/* Shoulders / Suit */}
        <path d="M9 40 C9 30 13.5 27 20 27 C26.5 27 31 30 31 40 Z" fill="#1E3A5F" />
        <path d="M16.5 27.5 L20 33 L23.5 27.5 Z" fill="#FFFFFF" />
        {/* Face */}
        <circle cx="20" cy="16.5" r="5.2" fill="#F2C6A0" />
        {/* Eyes & Smile */}
        <circle cx="18.2" cy="16" r="0.7" fill="#1E293B" />
        <circle cx="21.8" cy="16" r="0.7" fill="#1E293B" />
        <path d="M18.3 18.6 Q20 20 21.7 18.6" stroke="#9A5B3E" strokeWidth="0.9" fill="none" strokeLinecap="round" />
        {/* Headset */}
        <path d="M14.5 16.5 C14.5 11.5 25.5 11.5 25.5 16.5" stroke="#38BDF8" strokeWidth="1.2" fill="none" />
        <rect x="13.5" y="15.5" width="2" height="3.5" rx="1" fill="#38BDF8" />
      </svg>
    </div>
  );
}

export function SupportChatModal({ open, onClose }: SupportChatModalProps) {
  const { user } = useAuth();
  const [view, setView] = useState<"prechat" | "chat">("prechat");
  const [loading, setLoading] = useState(false);
  const [managerName, setManagerName] = useState("Victory");
  const [messages, setMessages] = useState<SupportChatMessage[]>([]);
  const [visitorName, setVisitorName] = useState("");
  const [draft, setDraft] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const guestKey = getOrCreateGuestKey();
      const res = await fetch(
        `/api/support/chat?sessionKey=${encodeURIComponent(guestKey)}`,
        { cache: "no-store", credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.managerName) setManagerName(data.managerName);
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(data.messages);
          setView(data.active ? "chat" : "chat");
        } else {
          setMessages([]);
          setView("prechat");
        }
      }
    } catch {
      // keep current state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setEmojiOpen(false);
    setMenuOpen(false);
    void fetchHistory();
  }, [open, fetchHistory]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (view === "chat") {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, typing, view]);

  if (!open) return null;

  async function handleStartChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setEmojiOpen(false);
    const guestKey = getOrCreateGuestKey();
    const sentText = trimmed;
    const sentAttach = attachmentName;

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          sessionKey: guestKey,
          visitorName: visitorName.trim() || user?.username || undefined,
          message: sentText,
          attachmentName: sentAttach || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDraft("");
        setAttachmentName(null);
        setView("chat");
        if (Array.isArray(data.userMessages)) {
          setMessages((prev) => [...prev, ...data.userMessages]);
        }
        if (data.agentReply) {
          setTyping(true);
          window.setTimeout(() => {
            setTyping(false);
            setMessages((prev) => [...prev, data.agentReply]);
          }, 650);
        }
      }
    } finally {
      setSending(false);
    }
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setEmojiOpen(false);
    const guestKey = getOrCreateGuestKey();
    const sentText = trimmed;
    const sentAttach = attachmentName;

    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "message",
          sessionKey: guestKey,
          message: sentText,
          attachmentName: sentAttach || undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setDraft("");
        setAttachmentName(null);
        if (Array.isArray(data.userMessages)) {
          setMessages((prev) => [...prev, ...data.userMessages]);
        }
        if (data.agentReply) {
          setTyping(true);
          window.setTimeout(() => {
            setTyping(false);
            setMessages((prev) => [...prev, data.agentReply]);
          }, 650);
        }
      }
    } finally {
      setSending(false);
    }
  }

  async function handleCloseConversation() {
    setMenuOpen(false);
    const guestKey = getOrCreateGuestKey();
    try {
      const res = await fetch("/api/support/chat", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "close", sessionKey: guestKey }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.appended)) {
          setMessages((prev) => [...prev, ...data.appended]);
        }
      }
    } catch {
      // ignore
    }
  }

  function handleFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setAttachmentName(file.name);
      if (!draft.trim()) {
        setDraft(`Attached file: ${file.name}`);
      }
    }
    e.target.value = "";
  }

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-end sm:p-5">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Hidden File Input for Paperclip Attachment */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf"
        className="hidden"
        onChange={handleFilePicked}
      />

      {/* Modal / Fullscreen Mobile Support Sheet */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Online Support"
        className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-[#111827] shadow-2xl sm:h-[640px] sm:max-h-[86vh] sm:w-[400px] sm:rounded-2xl sm:ring-1 sm:ring-black/10"
      >
        {/* ==================== SCREEN 1: PRE-CHAT START FORM ==================== */}
        {view === "prechat" ? (
          <div className="flex h-full flex-col bg-gradient-to-b from-[#0F4360] via-[#0B3046] to-[#0B2D42]">
            {/* Top Petrol Header */}
            <div className="flex items-center justify-between px-5 pt-7 pb-6">
              <h2 className="text-[22px] font-bold tracking-tight text-white">
                •Online Support•
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close support"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-white transition hover:bg-black/40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* White Rounded-Top Sheet */}
            <form
              onSubmit={handleStartChat}
              className="flex flex-1 flex-col rounded-t-[24px] bg-white px-4 pt-5 pb-6"
            >
              <div className="space-y-3">
                <input
                  type="text"
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="w-full rounded-xl bg-[#F3F4F6] px-4 py-3.5 text-[15px] text-[#111827] placeholder-[#6B7280] outline-none ring-1 ring-transparent transition focus:bg-white focus:ring-[#2E8BFF]"
                />

                <div className="relative">
                  <div className="flex items-center gap-2 rounded-xl bg-[#F3F4F6] px-4 py-3.5 ring-1 ring-transparent transition focus-within:bg-white focus-within:ring-[#2E8BFF]">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Message"
                      className="min-w-0 flex-1 bg-transparent text-[15px] text-[#111827] placeholder-[#6B7280] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label="Attach file"
                      className="text-[#4B5563] transition hover:text-[#111827]"
                    >
                      <Paperclip className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmojiOpen((v) => !v)}
                      aria-label="Insert emoji"
                      className="text-[#4B5563] transition hover:text-[#111827]"
                    >
                      <Smile className="h-5 w-5" />
                    </button>
                  </div>

                  {emojiOpen && (
                    <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setDraft((prev) => `${prev}${em}`);
                            setEmojiOpen(false);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:bg-slate-100"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {attachmentName && (
                  <div className="flex items-center justify-between rounded-lg bg-[#EFF6FF] px-3 py-1.5 text-xs text-[#1D4ED8]">
                    <span className="truncate">Attachment: {attachmentName}</span>
                    <button
                      type="button"
                      onClick={() => setAttachmentName(null)}
                      className="ml-2 text-[#1D4ED8] hover:text-black"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSend}
                  className={cn(
                    "mt-1 w-full rounded-xl py-3.5 text-[15.5px] font-semibold text-white transition active:scale-[0.99]",
                    canSend
                      ? "bg-[#2E8BFF] hover:bg-[#1A7BFF]"
                      : "bg-[#80B9FF] cursor-not-allowed"
                  )}
                >
                  {sending ? "Starting chat..." : "Start chat"}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* ==================== SCREEN 2: ACTIVE LIVE CHAT ==================== */
          <>
            {/* Crisp White Top Chat Header */}
            <div className="relative flex shrink-0 items-center justify-between border-b border-slate-100 bg-white px-4 py-3">
              <div className="flex items-center gap-3">
                <SupportManagerAvatar />
                <div className="leading-tight">
                  <p className="text-[15.5px] font-bold text-[#111827]">
                    {managerName}
                  </p>
                  <p className="text-[12.5px] font-medium text-[#4B5563]">
                    •Online Support•
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-label="Chat options"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#111827] transition hover:bg-slate-100"
                >
                  <MoreVertical className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close support chat"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#111827] transition hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {menuOpen && (
                <div className="absolute top-[58px] right-4 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setView("prechat");
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#111827] hover:bg-slate-50"
                  >
                    Start new chat
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCloseConversation()}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    End chat
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable White Chat Messages Feed */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-white px-3.5 py-4">
              {loading && messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                  Connecting to Online Support...
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? messages[idx - 1] : null;
                  const currDate = formatDateDDMM(msg.createdAt);
                  const prevDate = prevMsg ? formatDateDDMM(prevMsg.createdAt) : null;
                  const showDatePill = currDate && currDate !== prevDate;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDatePill && (
                        <div className="flex justify-center py-1">
                          <span className="rounded-full bg-[#EDF2F7] px-3 py-1 text-[11.5px] font-medium text-[#6B7280]">
                            {currDate}
                          </span>
                        </div>
                      )}

                      {msg.senderRole === "system" ? (
                        <p className="py-1 text-center text-[13px] font-normal text-[#9CA3AF]">
                          {msg.body}
                        </p>
                      ) : msg.senderRole === "user" ? (
                        <div className="flex justify-end">
                          <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#C5DAE8] px-3.5 py-2.5 text-[14.5px] leading-snug text-[#111827]">
                            <span className="whitespace-pre-wrap break-words">{msg.body}</span>
                            <span className="ml-2 inline-flex translate-y-[2px] items-center gap-0.5 text-[11px] font-medium text-[#4A6273] tabular-nums">
                              <Check className="h-3 w-3 stroke-[2.2]" />
                              {formatTimeHHMM(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-start">
                          <div className="max-w-[86%] rounded-2xl rounded-bl-sm bg-[#EFF5F9] px-3.5 py-2.5 text-[14.5px] leading-snug text-[#111827]">
                            {msg.quotedText && (
                              <div className="mb-2 rounded-lg border-l-[3.5px] border-[#0075FF] bg-[#D6ECFE] px-2.5 py-1.5 text-[13px] leading-snug">
                                <p className="font-semibold text-[#0075FF]">You:</p>
                                <p className="line-clamp-2 text-[#1D63B8]">{msg.quotedText}</p>
                              </div>
                            )}
                            <span className="whitespace-pre-wrap break-words">{msg.body}</span>
                            <span className="ml-2 inline-block translate-y-[2px] text-[11px] font-medium text-[#6B7280] tabular-nums">
                              {formatTimeHHMM(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })
              )}

              {typing && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-[#EFF5F9] px-3.5 py-2.5 text-xs text-[#6B7280]">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6B7280]" />
                    <span
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6B7280]"
                      style={{ animationDelay: "0.12s" }}
                    />
                    <span
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#6B7280]"
                      style={{ animationDelay: "0.24s" }}
                    />
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Bottom Composer Bar (Exact bordered light input + flat square blue send button) */}
            <div className="relative shrink-0 border-t border-slate-100 bg-white px-3.5 py-3">
              {emojiOpen && (
                <div className="absolute right-4 bottom-[66px] z-20 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  {QUICK_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => `${prev}${em}`);
                        setEmojiOpen(false);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg transition hover:bg-slate-100"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              {attachmentName && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-[#EFF6FF] px-3 py-1 text-xs text-[#1D4ED8]">
                  <span className="truncate">Attachment: {attachmentName}</span>
                  <button
                    type="button"
                    onClick={() => setAttachmentName(null)}
                    className="ml-2"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-[#8FBDF6] bg-[#F4F6F8] px-3.5 py-2.5 transition focus-within:border-[#2E8BFF] focus-within:bg-white">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message..."
                    className="min-w-0 flex-1 bg-transparent text-[14.5px] text-[#111827] placeholder-[#6B7280] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Attach file"
                    className="text-[#4B5563] transition hover:text-[#111827]"
                  >
                    <Paperclip className="h-[19px] w-[19px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((v) => !v)}
                    aria-label="Insert emoji"
                    className="text-[#4B5563] transition hover:text-[#111827]"
                  >
                    <Smile className="h-[19px] w-[19px]" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label="Send message"
                  className={cn(
                    "flex h-[44px] w-[46px] shrink-0 items-center justify-center rounded-xl text-white transition active:scale-[0.97]",
                    canSend ? "bg-[#2E8BFF] hover:bg-[#1A7BFF]" : "bg-[#80B9FF]"
                  )}
                >
                  <Send className="h-[18px] w-[18px] fill-current" />
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
