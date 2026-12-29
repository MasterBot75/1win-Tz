import { NextResponse } from "next/server";

export async function GET() {
  const manifest = {
    id: "/partners/dashboard",
    name: "1WIN Partners — Affiliate Dashboard",
    short_name: "1WIN Partners",
    description:
      "1WIN East Africa Partners dashboard — track clicks, registrations, deposits, RevShare earnings, links, and withdrawals.",
    start_url: "/partners/dashboard",
    scope: "/partners",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#0E1116",
    theme_color: "#0E1116",
    categories: ["business", "finance"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
