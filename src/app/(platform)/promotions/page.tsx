import React from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, Gift, ShieldAlert } from "lucide-react";
import { ensureDatabaseReady } from "@/db";
import { promotions } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function PromotionsPage() {
  const db = await ensureDatabaseReady();
  const list = await db
    .select()
    .from(promotions)
    .where(eq(promotions.isActive, true))
    .orderBy(desc(promotions.createdAt));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#1A3B4E] bg-gradient-to-r from-[#13252C] via-[#101C36] to-[#0E2431] p-5">
        <div className="flex items-center gap-2 text-[#38BDF8]">
          <Gift className="h-5 w-5" />
          <span className="text-xs font-black tracking-widest uppercase">
            1WIN TZ Promotions & Campaigns
          </span>
        </div>
        <h1 className="mt-1.5 text-xl font-black text-white">Configurable Demo Promotions</h1>
        <p className="mt-1 max-w-2xl text-xs text-[#9FB0CC]">
          All promotional cards below are managed dynamically via the Admin Dashboard. Real-money
          bonuses remain disabled and unadvertised as live offers until their terms and Gaming Board
          of Tanzania (GBT) compliance review are completed.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {list.map((promo) => (
          <article
            key={promo.id}
            className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#22345A] bg-[#0E2431]"
          >
            <div className={`bg-gradient-to-br ${promo.accentGradient} p-5`}>
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-black tracking-wider text-[#38BDF8] uppercase">
                  {promo.badgeLabel}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white uppercase">
                  {promo.promoType.replace("_", " ")}
                </span>
              </div>
              <h2 className="mt-3 text-lg font-black text-white">{promo.title}</h2>
              <p className="mt-0.5 text-xs font-semibold text-white/80">{promo.subtitle}</p>
            </div>

            <div className="flex flex-1 flex-col justify-between space-y-4 p-5">
              <p className="text-xs leading-relaxed text-[#CBD5E1]">{promo.description}</p>

              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-amber-200/90">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{promo.termsSummary}</span>
                </div>

                <Link
                  href={promo.ctaHref}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0075FF] py-2.5 text-xs font-black text-white transition hover:bg-[#1A88FF]"
                >
                  {promo.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
