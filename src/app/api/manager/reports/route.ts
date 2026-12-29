import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureDatabaseReady } from "@/db";
import {
  affiliateCommissions,
  affiliateReferrals,
  affiliates,
  bets,
  users,
  walletTransactions,
} from "@/db/schema";
import { requireManager } from "@/lib/manager/guard";
import { inWindow, resolveDateWindow } from "@/lib/manager/date-range";
import { roundMoney } from "@/lib/utils";

const REPORT_TITLES: Record<string, string> = {
  overall_partners: "Overall Partner Performance",
  individual_partner: "Individual Partner Performance",
  sub_partners: "Sub-Partner Performance",
  hierarchy: "Partner Hierarchy Report",
  registrations: "Player Registrations Report",
  ftds: "First-Time Deposits Report",
  deposits_withdrawals: "Deposits & Withdrawals Report",
  turnover: "Betting Turnover Report",
  revenue: "Revenue (GGR / NGR) Report",
  commissions: "Commission Report",
  inactive_partners: "Inactive Partners Report",
  comparison: "Performance Comparison Report",
};

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildSpreadsheetXml(title: string, headers: string[], rows: Array<Array<unknown>>): string {
  const headerXml = headers
    .map((h) => `<Cell><Data ss:Type="String">${String(h).replace(/[<>&]/g, "")}</Data></Cell>`)
    .join("");
  const rowsXml = rows
    .map(
      (r) =>
        `<Row>${r
          .map((cell) => {
            const isNum = typeof cell === "number" && Number.isFinite(cell);
            const clean = String(cell ?? "").replace(/[<>&]/g, "");
            return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${clean}</Data></Cell>`;
          })
          .join("")}</Row>`
    )
    .join("");

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${title.replace(/[^a-zA-Z0-9 ]/g, "").slice(0, 28)}">
  <Table>
   <Row>${headerXml}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;
}

export async function GET(req: Request) {
  const guard = await requireManager("manager.reports.export");
  if (guard.errorResponse) return guard.errorResponse;

  const url = new URL(req.url);
  const reportType = url.searchParams.get("type") || "overall_partners";
  const format = (url.searchParams.get("format") || "json").toLowerCase();
  const window = resolveDateWindow(
    url.searchParams.get("range"),
    url.searchParams.get("from"),
    url.searchParams.get("to")
  );

  const db = await ensureDatabaseReady();
  const [affRows, refRows, commRows, txRows, betRows, userRows] = await Promise.all([
    db
      .select({
        id: affiliates.id,
        affiliateCode: affiliates.affiliateCode,
        companyName: affiliates.companyName,
        email: users.email,
        countryCode: affiliates.countryCode,
        partnerTier: affiliates.partnerTier,
        parentAffiliateId: affiliates.parentAffiliateId,
        status: affiliates.status,
        commissionModel: affiliates.commissionModel,
        createdAt: affiliates.createdAt,
        activatedAt: affiliates.activatedAt,
      })
      .from(affiliates)
      .innerJoin(users, eq(affiliates.userId, users.id)),
    db.select().from(affiliateReferrals),
    db.select().from(affiliateCommissions),
    db.select().from(walletTransactions),
    db.select().from(bets),
    db.select({ id: users.id, publicId: users.publicId, username: users.username }).from(users),
  ]);

  const userMap = new Map(userRows.map((u) => [u.id, u]));
  const affMap = new Map(affRows.map((a) => [a.id, a]));

  let headers: string[] = [];
  let dataRows: Array<Array<unknown>> = [];

  if (reportType === "registrations" || reportType === "ftds") {
    headers = ["Player ID", "Username", "Partner Code", "Partner Name", "Country", "Registered At", "FTD Date", "FTD Amount (TZS)"];
    dataRows = refRows
      .filter((r) => {
        const dt = reportType === "ftds" ? r.firstDepositAt : r.registeredAt;
        if (!dt) return false;
        return inWindow(dt, window.start, window.end);
      })
      .map((r) => {
        const u = userMap.get(r.referredUserId);
        const a = affMap.get(r.affiliateId);
        return [
          u?.publicId || `USR-${r.referredUserId}`,
          u?.username || "",
          a?.affiliateCode || "",
          a?.companyName || "",
          r.countryCode,
          new Date(r.registeredAt).toISOString().slice(0, 10),
          r.firstDepositAt ? new Date(r.firstDepositAt).toISOString().slice(0, 10) : "-",
          parseFloat(r.firstDepositAmount || "0"),
        ];
      });
  } else if (reportType === "commissions") {
    headers = ["ID", "Partner Code", "Type", "Source", "Base Amount (TZS)", "Rate", "Commission (TZS)", "Status", "Created At"];
    dataRows = commRows
      .filter((c) => inWindow(c.createdAt, window.start, window.end))
      .map((c) => [
        c.id,
        affMap.get(c.affiliateId)?.affiliateCode || "",
        c.commissionType,
        c.sourceType,
        parseFloat(c.baseAmount),
        parseFloat(c.rateApplied),
        parseFloat(c.commissionAmount),
        c.status,
        new Date(c.createdAt).toISOString().slice(0, 10),
      ]);
  } else if (reportType === "deposits_withdrawals") {
    const refUserIds = new Set(refRows.map((r) => r.referredUserId));
    headers = ["TX ID", "Player ID", "Type", "Amount (TZS)", "Reference", "Date"];
    dataRows = txRows
      .filter(
        (t) =>
          refUserIds.has(t.userId) &&
          ["deposit", "snippe_deposit", "withdrawal", "snippe_withdrawal"].includes(t.txType) &&
          inWindow(t.createdAt, window.start, window.end)
      )
      .slice(0, 500)
      .map((t) => [
        t.id,
        userMap.get(t.userId)?.publicId || t.userId,
        t.txType,
        Math.abs(parseFloat(t.amount)),
        t.referenceId || "",
        new Date(t.createdAt).toISOString().slice(0, 10),
      ]);
  } else if (reportType === "turnover" || reportType === "revenue") {
    const refUserIds = new Set(refRows.map((r) => r.referredUserId));
    headers = ["Bet ID", "Player ID", "Status", "Stake (TZS)", "Payout (TZS)", "GGR (TZS)", "Placed At"];
    dataRows = betRows
      .filter(
        (b) =>
          refUserIds.has(b.userId) &&
          b.status !== "void" &&
          b.status !== "cancelled" &&
          inWindow(b.placedAt, window.start, window.end)
      )
      .slice(0, 500)
      .map((b) => {
        const s = parseFloat(b.stake);
        const p = parseFloat(b.payout || "0");
        return [
          b.id,
          userMap.get(b.userId)?.publicId || b.userId,
          b.status,
          s,
          p,
          roundMoney(s - p),
          new Date(b.placedAt).toISOString().slice(0, 10),
        ];
      });
  } else {
    // Partner-oriented reports (overall, individual, sub_partners, hierarchy, inactive, comparison)
    headers = [
      "Partner ID",
      "Company",
      "Email",
      "Tier",
      "Parent Code",
      "Country",
      "Status",
      "Players",
      "FTDs",
      "Deposits (TZS)",
      "Turnover (TZS)",
      "NGR (TZS)",
      "Commissions (TZS)",
    ];
    dataRows = affRows
      .filter((a) => {
        if (reportType === "sub_partners") return a.partnerTier === "sub_partner";
        if (reportType === "inactive_partners") {
          const refs = refRows.filter((r) => r.affiliateId === a.id);
          return refs.length === 0;
        }
        return true;
      })
      .map((a) => {
        const pRefs = refRows.filter((r) => r.affiliateId === a.id);
        const pComms = commRows.filter((c) => c.affiliateId === a.id && c.status !== "reversed");
        const parent = a.parentAffiliateId ? affMap.get(a.parentAffiliateId) : null;
        return [
          a.affiliateCode,
          a.companyName,
          a.email,
          a.partnerTier,
          parent?.affiliateCode || "-",
          a.countryCode,
          a.status,
          pRefs.length,
          pRefs.filter((r) => Boolean(r.firstDepositAt)).length,
          roundMoney(pRefs.reduce((s, r) => s + parseFloat(r.totalDeposits || "0"), 0)),
          roundMoney(pRefs.reduce((s, r) => s + parseFloat(r.totalStakes || "0"), 0)),
          roundMoney(pRefs.reduce((s, r) => s + parseFloat(r.ngrTzs || "0"), 0)),
          roundMoney(pComms.reduce((s, c) => s + parseFloat(c.commissionAmount || "0"), 0)),
        ];
      });
  }

  const title = REPORT_TITLES[reportType] || "1win Manager Report";

  if (format === "csv") {
    const csv = [
      headers.map(escapeCsv).join(","),
      ...dataRows.map((r) => r.map(escapeCsv).join(",")),
    ].join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="1win-${reportType}.csv"`,
      },
    });
  }

  if (format === "excel" || format === "xls") {
    const xml = buildSpreadsheetXml(title, headers, dataRows);
    return new NextResponse(xml, {
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="1win-${reportType}.xls"`,
      },
    });
  }

  return NextResponse.json({
    reportType,
    title,
    range: window.label,
    generatedAt: new Date().toISOString(),
    headers,
    rows: dataRows,
    availableReports: Object.entries(REPORT_TITLES).map(([key, label]) => ({ key, label })),
  });
}
