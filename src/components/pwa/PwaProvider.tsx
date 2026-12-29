"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, MoreVertical, PlusSquare, Share, Smartphone, X } from "lucide-react";

export type DevicePlatform = "ios" | "android" | "windows" | "macos" | "other";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

interface PwaContextValue {
  platform: DevicePlatform;
  isIosChrome: boolean;
  isInstalled: boolean;
  canPromptNative: boolean;
  installApp: (onBeforeOpen?: () => void) => Promise<void>;
  openGuide: () => void;
  closeGuide: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  platform: "other",
  isIosChrome: false,
  isInstalled: false,
  canPromptNative: false,
  installApp: async () => {},
  openGuide: () => {},
  closeGuide: () => {},
});

export function usePwaInstall() {
  return useContext(PwaContext);
}

function detectPlatform(): { platform: DevicePlatform; isIosChrome: boolean } {
  if (typeof window === "undefined") {
    return { platform: "other", isIosChrome: false };
  }

  const ua = navigator.userAgent || "";
  const navPlatform = navigator.platform || "";
  const maxTouchPoints = navigator.maxTouchPoints || 0;

  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navPlatform === "MacIntel" && maxTouchPoints > 1);

  if (isIos) {
    return {
      platform: "ios",
      isIosChrome: /CriOS|FxiOS|EdgiOS/i.test(ua),
    };
  }

  if (/Android/i.test(ua)) {
    return { platform: "android", isIosChrome: false };
  }

  if (/Windows/i.test(ua)) {
    return { platform: "windows", isIosChrome: false };
  }

  if (/Macintosh|Mac OS X/i.test(ua)) {
    return { platform: "macos", isIosChrome: false };
  }

  return { platform: "other", isIosChrome: false };
}

function checkStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export function getPlatformTitle(platform: DevicePlatform, isPartners = false): string {
  const brand = isPartners ? "1WIN Partners" : "1win";
  switch (platform) {
    case "ios":
      return `${brand} for iOS`;
    case "android":
      return `${brand} for Android`;
    case "windows":
      return `${brand} for Windows`;
    case "macos":
      return `${brand} for macOS`;
    default:
      return `${brand} Web App`;
  }
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isPartnersRoute = Boolean(pathname?.startsWith("/partners"));
  const [platform, setPlatform] = useState<DevicePlatform>("other");
  const [isIosChrome, setIsIosChrome] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  // Keep manifest & iOS home-screen title synced even across client-side SPA navigation
  useEffect(() => {
    const manifestHref = isPartnersRoute
      ? "/partners-manifest.webmanifest"
      : "/manifest.webmanifest";
    const appTitle = isPartnersRoute ? "1WIN Partners" : "1WIN";

    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    if (link.getAttribute("href") !== manifestHref) {
      link.setAttribute("href", manifestHref);
    }

    let appleMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (!appleMeta) {
      appleMeta = document.createElement("meta");
      appleMeta.name = "apple-mobile-web-app-title";
      document.head.appendChild(appleMeta);
    }
    appleMeta.setAttribute("content", appTitle);
  }, [isPartnersRoute]);

  useEffect(() => {
    const detected = detectPlatform();
    setPlatform(detected.platform);
    setIsIosChrome(detected.isIosChrome);
    setIsInstalled(checkStandalone());

    // Register lightweight PWA service worker so Android/Desktop Chromium enables native install
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setGuideOpen(false);
    };

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setGuideOpen(false);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    mediaQuery.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, []);

  const openGuide = useCallback(() => setGuideOpen(true), []);
  const closeGuide = useCallback(() => setGuideOpen(false), []);

  const installApp = useCallback(
    async (onBeforeOpen?: () => void) => {
      if (isInstalled) {
        onBeforeOpen?.();
        setGuideOpen(true);
        return;
      }

      if (deferredPrompt) {
        try {
          await deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          if (choice.outcome === "accepted") {
            setIsInstalled(true);
          }
          setDeferredPrompt(null);
          onBeforeOpen?.();
          return;
        } catch {
          // Fall back to step-by-step instructions modal if prompt fails
        }
      }

      onBeforeOpen?.();
      setGuideOpen(true);
    },
    [deferredPrompt, isInstalled]
  );

  return (
    <PwaContext.Provider
      value={{
        platform,
        isIosChrome,
        isInstalled,
        canPromptNative: Boolean(deferredPrompt),
        installApp,
        openGuide,
        closeGuide,
      }}
    >
      {children}
      {guideOpen && (
        <InstallGuideModal
          platform={platform}
          isIosChrome={isIosChrome}
          isInstalled={isInstalled}
          isPartners={isPartnersRoute}
          onClose={closeGuide}
        />
      )}
    </PwaContext.Provider>
  );
}

function InstallGuideModal({
  platform,
  isIosChrome,
  isInstalled,
  isPartners,
  onClose,
}: {
  platform: DevicePlatform;
  isIosChrome: boolean;
  isInstalled: boolean;
  isPartners: boolean;
  onClose: () => void;
}) {
  const title = getPlatformTitle(platform, isPartners);
  const appName = isPartners ? "1WIN Partners" : "1WIN";

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 w-full max-w-md rounded-t-3xl border border-white/[0.08] bg-[#0B2230] p-5 pb-7 text-white shadow-2xl sm:rounded-3xl sm:pb-5"
      >
        {/* Drag indicator on mobile */}
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/15 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="1WIN App Icon"
              className="h-12 w-12 shrink-0 rounded-2xl ring-1 ring-white/15"
            />
            <div>
              <h3 className="text-base font-bold text-white">{title}</h3>
              <p className="text-xs text-[#8BA7B8]">
                {isInstalled
                  ? "Already installed on your device"
                  : "Fast full-screen web app — no store needed"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close installation guide"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#153548] text-[#9BB7C7] transition hover:bg-[#1C455C] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInstalled ? (
          <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#1ED760]/12 p-4 ring-1 ring-[#1ED760]/25">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-[#1ED760]" />
            <p className="text-xs leading-relaxed text-[#D8F8E3]">
              You are already running the installed <strong>{appName}</strong> web app on this device.
            </p>
          </div>
        ) : platform === "ios" ? (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                1
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Tap the Share button</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  Tap the{" "}
                  <span className="inline-flex items-center gap-1 rounded bg-[#184158] px-1.5 py-0.5 font-semibold text-white">
                    <Share className="h-3 w-3" /> Share
                  </span>{" "}
                  icon {isIosChrome ? "in the top-right address bar" : "at the bottom of Safari"}.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                2
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Select &ldquo;Add to Home Screen&rdquo;</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  Scroll down the share sheet and tap{" "}
                  <span className="inline-flex items-center gap-1 rounded bg-[#184158] px-1.5 py-0.5 font-semibold text-white">
                    <PlusSquare className="h-3 w-3" /> Add to Home Screen
                  </span>
                  .
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                3
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Tap &ldquo;Add&rdquo; to finish</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  The <strong>{appName}</strong> icon will appear on your iPhone/iPad Home Screen for instant one-tap access.
                </p>
              </div>
            </div>
          </div>
        ) : platform === "android" ? (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                1
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Open browser menu</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  Tap the{" "}
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#184158] px-1.5 py-0.5 font-semibold text-white">
                    <MoreVertical className="h-3 w-3" /> Menu
                  </span>{" "}
                  icon in the top-right corner of Chrome.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                2
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Tap &ldquo;Install app&rdquo;</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  Choose{" "}
                  <span className="inline-flex items-center gap-1 rounded bg-[#184158] px-1.5 py-0.5 font-semibold text-white">
                    <Smartphone className="h-3 w-3" /> Install app
                  </span>{" "}
                  or <strong>Add to Home screen</strong> and confirm.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                1
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Open install option in your browser</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  {platform === "macos"
                    ? "In Safari, click Share → Add to Dock. In Chrome or Edge, click the Install icon in the address bar."
                    : "Click the Install icon in the right side of your Chrome/Edge address bar, or open the browser menu (⋮)."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl bg-[#102E3F] p-3.5 ring-1 ring-white/[0.05]">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0075FF]/20 text-xs font-bold text-[#38BDF8]">
                2
              </span>
              <div className="min-w-0 text-xs leading-relaxed text-[#D7E7F0]">
                <p className="font-semibold text-white">Confirm installation</p>
                <p className="mt-0.5 text-[#8BA7B8]">
                  Click <strong>Install</strong> to pin <strong>{appName}</strong> directly to your desktop for full-screen access.
                </p>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-[#0075FF] py-3 text-sm font-bold text-white transition hover:bg-[#1984FF] active:scale-[0.99]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
