import type { Metadata } from "next";
import "./globals.css";
import { LocaleProvider } from "@/context/LocaleContext";
import { AuthProvider } from "@/context/AuthContext";
import { BetSlipProvider } from "@/context/BetSlipContext";
import { ModalProvider } from "@/context/ModalContext";

const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://1whf.cc";

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl.startsWith("http") ? appBaseUrl : `https://${appBaseUrl}`),
  title: "1WIN — YOUR GAME. YOUR WIN. | East Africa Sportsbook & Games",
  description:
    "1WIN East Africa sportsbook and instant games platform for Tanzania, Kenya, and Uganda.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#081922] text-white antialiased">
        <LocaleProvider>
          <AuthProvider>
            <ModalProvider>
              <BetSlipProvider>{children}</BetSlipProvider>
            </ModalProvider>
          </AuthProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
