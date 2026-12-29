"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type NotificationTab = "all" | "personal" | "general";

interface NotificationItem {
  id: string;
  category: "personal" | "general";
  title: string;
  body: string;
  createdAt: string;
  read?: boolean;
}

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationsModal({ open, onClose }: NotificationsModalProps) {
  const [tab, setTab] = useState<NotificationTab>("all");
  const [items] = useState<NotificationItem[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filtered =
    tab === "all" ? items : items.filter((item) => item.category === tab);

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        className="relative z-10 flex h-[86dvh] w-full flex-col overflow-hidden rounded-t-[24px] bg-[#0B2230] text-white shadow-2xl ring-1 ring-white/[0.06] sm:h-[600px] sm:max-w-[440px] sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between px-4 pt-5 pb-3.5">
          <h2 className="text-[20px] font-bold tracking-tight text-white">
            Notifications
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#9BB7C7] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 3-Tab Segmented Bar: All | Personal | General */}
        <div className="shrink-0 px-4">
          <div className="grid grid-cols-3 rounded-xl bg-[#07161F] p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "personal", label: "Personal" },
                { id: "general", label: "General" },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "rounded-lg py-2 text-[13.5px] transition",
                    active
                      ? "bg-[#20516B] font-semibold text-white"
                      : "font-medium text-[#D2E2EC] hover:text-white"
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        {filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 pb-14 text-center">
            {/* Solid Filled Bell Silhouette matching reference */}
            <svg
              viewBox="0 0 48 48"
              className="h-14 w-14 text-[#8EAAC0]"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M24 5.5a2.5 2.5 0 0 0-2.5 2.5v1.36C15.56 10.52 11.5 15.86 11.5 22.2v6.65l-2.66 3.55A1.75 1.75 0 0 0 10.24 35h27.52a1.75 1.75 0 0 0 1.4-2.8l-2.66-3.55V22.2c0-6.34-4.06-11.68-10-12.84V8A2.5 2.5 0 0 0 24 5.5ZM19.4 37.5a4.6 4.6 0 0 0 9.2 0h-9.2Z" />
            </svg>

            <h3 className="mt-4 text-[18px] font-bold tracking-tight text-white">
              No results
            </h3>
            <p className="mt-1.5 max-w-[260px] text-[13.5px] leading-snug text-[#7D9BAC]">
              When a notification arrives, it will appear in this section
            </p>
          </div>
        ) : (
          <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
            {filtered.map((n) => (
              <div
                key={n.id}
                className="rounded-xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.06]"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-white">{n.title}</p>
                  <span className="shrink-0 text-[11px] text-[#7D9BAC]">
                    {n.createdAt}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#B9D0DE]">
                  {n.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
