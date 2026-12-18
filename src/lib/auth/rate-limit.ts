interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const next: Bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, next);
    return { allowed: true, remaining: maxRequests - 1, resetAt: next.resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "127.0.0.1";
}

export function verifySameOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser API clients or same-origin server calls

  const allowedHosts = new Set<string>();
  const host = req.headers.get("host");
  const forwardedHost = req.headers.get("x-forwarded-host");
  if (host) allowedHosts.add(host.split(",")[0].trim().toLowerCase());
  if (forwardedHost) allowedHosts.add(forwardedHost.split(",")[0].trim().toLowerCase());

  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      allowedHosts.add(parsed.host.toLowerCase());
      if (!parsed.host.startsWith("www.")) {
        allowedHosts.add(`www.${parsed.host.toLowerCase()}`);
      }
    } catch {
      // ignore invalid app URL
    }
  }

  if (allowedHosts.size === 0) return true;
  try {
    const originUrl = new URL(origin);
    return allowedHosts.has(originUrl.host.toLowerCase());
  } catch {
    return false;
  }
}
