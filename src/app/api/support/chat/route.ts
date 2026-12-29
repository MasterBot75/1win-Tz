import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { ensureDatabaseReady } from "@/db";
import { getCurrentUser } from "@/lib/auth/session";
import { verifySameOrigin } from "@/lib/auth/rate-limit";

const MANAGER_NAME = "Victory";

interface SupportRow {
  id: number | string;
  session_key: string;
  user_id: number | string | null;
  visitor_name: string | null;
  sender_role: "user" | "agent" | "system";
  agent_name: string | null;
  body: string;
  quoted_text: string | null;
  attachment_name: string | null;
  created_at: string | Date;
}

function serializeRow(r: SupportRow) {
  return {
    id: Number(r.id),
    senderRole: r.sender_role,
    agentName: r.agent_name,
    body: r.body,
    quotedText: r.quoted_text,
    attachmentName: r.attachment_name,
    createdAt:
      r.created_at instanceof Date
        ? r.created_at.toISOString()
        : new Date(r.created_at).toISOString(),
  };
}

function buildAgentReply(
  userText: string,
  userContext?: { username: string; currency: string; balance: number } | null
): { body: string; quoteUser: boolean } {
  const clean = userText.trim();
  const lower = clean.toLowerCase();

  // Pure greeting -> exact friendly greeting
  if (/^(hi+|hello+|hey+|habari|mambo|sasa|good\s*(morning|afternoon|evening)|yo+|hola)[\s!?.]*$/i.test(lower)) {
    return {
      body: "Hello! How can I help you? 🩶",
      quoteUser: false,
    };
  }

  // Withdrawal questions
  if (/(withdraw|payout|cash\s*out\s*money|delay|toa\s*pesa|kutoa|didn'?t\s*arrive)/i.test(lower)) {
    if (/(delay|didn'?t\s*arrive|pending|stuck|not\s*received|slow|waiting)/i.test(lower)) {
      return {
        body: "Which issue with your withdrawal are you having right now: how to withdraw money, or the withdrawal didn't arrive yet? Please share your withdrawal reference or phone number so I can check it immediately.",
        quoteUser: true,
      };
    }
    return {
      body: "To withdraw funds, open Profile → Withdraw, choose your currency (TZS, KSh, or UGX) and Mobile Money network, enter your phone number and amount (minimum TZS 5,000 / KSh 250 / UGX 7,100), and confirm. Let me know if you need help with a specific withdrawal!",
      quoteUser: true,
    };
  }

  // Deposit questions
  if (/(deposit|top\s*up|ussd|mpesa|m-pesa|airtel|yas|tigo|halopesa|mtn|weka\s*pesa|kuweka)/i.test(lower)) {
    return {
      body: "Deposits are processed instantly via Mobile Money (Vodacom M-Pesa, Airtel Money, Mixx by Yas, HaloPesa, Safaricom M-Pesa, or MTN MoMo). Tap the blue Wallet icon at the top, select your network, enter the amount, and approve the USSD PIN prompt on your phone. Did your USSD payment already complete?",
      quoteUser: true,
    };
  }

  // Cash out / sports bet / settlement questions
  if (/(cash\s*out|cashout|bet|slip|ticket|odds|match|settle|mkeka|game|won|lost)/i.test(lower)) {
    return {
      body: "You can check all open and settled football bets under My Bets or the Open Bets tab in your Betslip. Live Cash Out is available on eligible open tickets right inside Open Bets, and finished matches settle automatically into your active wallet. Please share your Bet Code if you'd like me to check a specific ticket.",
      quoteUser: true,
    };
  }

  // Lucky Jet / Casino questions
  if (/(lucky\s*jet|crash|mines|plinko|casino|bonus|promo|voucher|free\s*money)/i.test(lower)) {
    return {
      body: "Lucky Jet and all 1WIN Games support both Demo mode and real-balance play with instant automatic crediting when you tap Withdraw before takeoff. Are you asking about a round result or a bonus offer?",
      quoteUser: true,
    };
  }

  // Partner / Affiliate questions
  if (/(partner|affiliate|revshare|cpa|commission|referral)/i.test(lower)) {
    return {
      body: "For our Affiliate Program (RevShare & CPA), you can sign up or manage your links and USD payouts at /partners or contact our affiliate managers at:\n• email: partners@1whf.cc\nLet me know if you need help activating your partner account!",
      quoteUser: true,
    };
  }

  // Account / Currency / Login questions
  if (/(login|log\s*in|password|register|sign\s*up|currency|tzs|kes|ksh|ugx|wallet|verify|account)/i.test(lower)) {
    const extra = userContext
      ? ` Your active wallet is currently ${userContext.currency}.`
      : "";
    return {
      body: `You can switch between TZS, KSh, and UGX anytime by tapping your balance at the top header or inside Profile → Swap.${extra} Tell me what you'd like help with on your account and I'll guide you step by step.`,
      quoteUser: true,
    };
  }

  // Thank you / closing
  if (/(thank|thanks|asante|ok+|okay|alright|bye|cheers)/i.test(lower)) {
    return {
      body: "You're very welcome! If you have any other questions, feel free to write here anytime — we're online 24/7. 🩶",
      quoteUser: false,
    };
  }

  return {
    body: "Thank you for reaching out! Could you please share a few more details (such as your Account ID, Bet Code, or payment reference if this is about a deposit or withdrawal) so I can assist you right away?",
    quoteUser: true,
  };
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    sessionKey: z.string().min(6).max(90),
    visitorName: z.string().max(100).optional(),
    message: z.string().trim().min(1).max(2000),
    attachmentName: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("message"),
    sessionKey: z.string().min(6).max(90),
    message: z.string().trim().min(1).max(2000),
    attachmentName: z.string().max(240).optional(),
  }),
  z.object({
    action: z.literal("close"),
    sessionKey: z.string().min(6).max(90),
  }),
]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const guestSessionKey = searchParams.get("sessionKey")?.trim() || "";
  const user = await getCurrentUser();

  const resolvedKey = user ? `user_${user.id}` : guestSessionKey;
  if (!resolvedKey) {
    return NextResponse.json({ messages: [], active: false, managerName: MANAGER_NAME });
  }

  const db = await ensureDatabaseReady();
  const res = await db.execute(
    sql`SELECT id, session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text, attachment_name, created_at
        FROM support_chat_messages
        WHERE session_key = ${resolvedKey}
        ORDER BY created_at ASC, id ASC
        LIMIT 120`
  );

  const rows = (res.rows as unknown as SupportRow[]) || [];
  const messages = rows.map(serializeRow);
  const lastRow = rows[rows.length - 1];
  const isClosed =
    lastRow?.sender_role === "system" && /closed the chat/i.test(lastRow.body);

  return NextResponse.json({
    sessionKey: resolvedKey,
    managerName: MANAGER_NAME,
    active: messages.length > 0 && !isClosed,
    hasHistory: messages.length > 0,
    messages,
  });
}

export async function POST(req: Request) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const raw = await req.json().catch(() => ({}));
  const parsed = postSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid support message request." }, { status: 400 });
  }

  const user = await getCurrentUser();
  const db = await ensureDatabaseReady();
  const data = parsed.data;
  const resolvedKey = user ? `user_${user.id}` : data.sessionKey;
  const userId = user?.id ?? null;

  if (data.action === "close") {
    const inserted = await db.execute(
      sql`INSERT INTO support_chat_messages (session_key, user_id, sender_role, agent_name, body)
          VALUES (${resolvedKey}, ${userId}, 'system', ${MANAGER_NAME}, ${`Manager ${MANAGER_NAME} closed the chat`})
          RETURNING id, session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text, attachment_name, created_at`
    );
    const sysRow = (inserted.rows as unknown as SupportRow[])[0];
    return NextResponse.json({
      ok: true,
      appended: sysRow ? [serializeRow(sysRow)] : [],
    });
  }

  const appended: ReturnType<typeof serializeRow>[] = [];
  const visitorName =
    data.action === "start"
      ? data.visitorName?.trim() || user?.username || null
      : user?.username || null;

  // Check if a manager join notice is needed (on start or after a previously closed chat)
  const lastRes = await db.execute(
    sql`SELECT sender_role, body FROM support_chat_messages WHERE session_key = ${resolvedKey} ORDER BY created_at DESC, id DESC LIMIT 1`
  );
  const prevRow = (lastRes.rows as unknown as Array<{ sender_role: string; body: string }>)[0];
  const needsJoin =
    data.action === "start" ||
    !prevRow ||
    (prevRow.sender_role === "system" && /closed the chat/i.test(prevRow.body));

  if (needsJoin) {
    const joinRes = await db.execute(
      sql`INSERT INTO support_chat_messages (session_key, user_id, visitor_name, sender_role, agent_name, body)
          VALUES (${resolvedKey}, ${userId}, ${visitorName}, 'system', ${MANAGER_NAME}, ${`Manager ${MANAGER_NAME} joined the chat`})
          RETURNING id, session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text, attachment_name, created_at`
    );
    const joinRow = (joinRes.rows as unknown as SupportRow[])[0];
    if (joinRow) appended.push(serializeRow(joinRow));
  }

  // Insert user message
  const userMsgRes = await db.execute(
    sql`INSERT INTO support_chat_messages (session_key, user_id, visitor_name, sender_role, body, attachment_name)
        VALUES (${resolvedKey}, ${userId}, ${visitorName}, 'user', ${data.message}, ${data.attachmentName ?? null})
        RETURNING id, session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text, attachment_name, created_at`
  );
  const userRow = (userMsgRes.rows as unknown as SupportRow[])[0];
  if (userRow) appended.push(serializeRow(userRow));

  // Generate and store Manager Victory's reply
  const reply = buildAgentReply(
    data.message,
    user
      ? {
          username: user.username,
          currency: user.wallet.currency,
          balance: user.wallet.balance,
        }
      : null
  );

  const agentMsgRes = await db.execute(
    sql`INSERT INTO support_chat_messages (session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text)
        VALUES (${resolvedKey}, ${userId}, ${visitorName}, 'agent', ${MANAGER_NAME}, ${reply.body}, ${reply.quoteUser ? data.message : null})
        RETURNING id, session_key, user_id, visitor_name, sender_role, agent_name, body, quoted_text, attachment_name, created_at`
  );
  const agentRow = (agentMsgRes.rows as unknown as SupportRow[])[0];

  return NextResponse.json({
    ok: true,
    sessionKey: resolvedKey,
    managerName: MANAGER_NAME,
    userMessages: appended,
    agentReply: agentRow ? serializeRow(agentRow) : null,
  });
}
