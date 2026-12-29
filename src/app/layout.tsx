import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { LocaleProvider } from "@/context/LocaleContext";
import { AuthProvider } from "@/context/AuthContext";
import { BetSlipProvider } from "@/context/BetSlipContext";
import { ModalProvider } from "@/context/ModalContext";
import { PwaProvider } from "@/components/pwa/PwaProvider";

const interTight = localFont({
  src: "./fonts/InterTight-Variable.woff2",
  weight: "300 700",
  variable: "--font-inter-tight",
  display: "swap",
});

const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://1whf.cc";

export const viewport: Viewport = {
  themeColor: "#081922",
};

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl.startsWith("http") ? appBaseUrl : `https://${appBaseUrl}`),
  title: "1WIN — YOUR GAME. YOUR WIN. | East Africa Sportsbook & Games",
  description:
    "1WIN East Africa sportsbook and instant games platform for Tanzania, Kenya, and Uganda.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "1WIN",
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={interTight.variable}>
      <body className="min-h-screen bg-[#081922] font-sans text-white antialiased">
        <PwaProvider>
          <LocaleProvider>
            <AuthProvider>
              <ModalProvider>
                <BetSlipProvider>{children}</BetSlipProvider>
              </ModalProvider>
            </AuthProvider>
          </LocaleProvider>
        </PwaProvider>
      </body>
    </html>
  );
}
