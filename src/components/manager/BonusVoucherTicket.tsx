"use client";

import React, { useId } from "react";
import { formatMoney } from "@/lib/utils";

export interface BonusTicketData {
  code: string;
  amount: number;
  currency: string;
  maxClaims: number;
}

function formatTicketAmount(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === "USD") {
    return Number.isInteger(safe) ? `${safe} $` : `${safe.toFixed(2)} $`;
  }
  return formatMoney(safe, currency).replace(/\.00$/, "");
}

/**
 * Generates an SVG path for a horizontal ticket with concave quarter-circle
 * corner notches and serrated scalloped left & right edges.
 */
function buildPerforatedTicketPath(
  x: number,
  y: number,
  w: number,
  h: number,
  cornerR: number,
  scallopCount: number,
  scallopR: number
): string {
  const parts: string[] = [];
  // Start after top-left concave corner
  parts.push(`M ${x + cornerR} ${y}`);
  // Top straight edge
  parts.push(`L ${x + w - cornerR} ${y}`);
  // Top-right concave corner cutout
  parts.push(`A ${cornerR} ${cornerR} 0 0 0 ${x + w} ${y + cornerR}`);

  // Right perforated edge (top -> bottom)
  const edgeStartY = y + cornerR + 8;
  const edgeEndY = y + h - cornerR - 8;
  const edgeLen = Math.max(0, edgeEndY - edgeStartY);
  const step = edgeLen / scallopCount;
  parts.push(`L ${x + w} ${edgeStartY}`);
  for (let i = 0; i < scallopCount; i++) {
    const sy = edgeStartY + i * step;
    const midY = sy + step * 0.5;
    const cy1 = midY - scallopR;
    const cy2 = midY + scallopR;
    parts.push(`L ${x + w} ${cy1}`);
    parts.push(`A ${scallopR} ${scallopR} 0 0 0 ${x + w} ${cy2}`);
  }
  parts.push(`L ${x + w} ${y + h - cornerR}`);

  // Bottom-right concave corner cutout
  parts.push(`A ${cornerR} ${cornerR} 0 0 0 ${x + w - cornerR} ${y + h}`);
  // Bottom straight edge
  parts.push(`L ${x + cornerR} ${y + h}`);
  // Bottom-left concave corner cutout
  parts.push(`A ${cornerR} ${cornerR} 0 0 0 ${x} ${y + h - cornerR}`);

  // Left perforated edge (bottom -> top)
  parts.push(`L ${x} ${edgeEndY}`);
  for (let i = scallopCount - 1; i >= 0; i--) {
    const sy = edgeStartY + i * step;
    const midY = sy + step * 0.5;
    const cy2 = midY + scallopR;
    const cy1 = midY - scallopR;
    parts.push(`L ${x} ${cy2}`);
    parts.push(`A ${scallopR} ${scallopR} 0 0 0 ${x} ${cy1}`);
  }
  parts.push(`L ${x} ${y + cornerR}`);

  // Top-left concave corner cutout
  parts.push(`A ${cornerR} ${cornerR} 0 0 0 ${x + cornerR} ${y}`);
  parts.push("Z");
  return parts.join(" ");
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const ir = img.naturalWidth / Math.max(1, img.naturalHeight);
  const dr = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (ir > dr) {
    sw = img.naturalHeight * dr;
    sx = (img.naturalWidth - sw) * 0.5;
  } else {
    sh = img.naturalWidth / dr;
    sy = (img.naturalHeight - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function drawOneWinLogoPng(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement,
  x: number,
  y: number,
  targetH: number
) {
  const ratio = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
  const drawW = targetH * ratio;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(logoImg, x, y, drawW, targetH);
  ctx.restore();
}

/**
 * Renders the modern 1win perforated bonus ticket card onto a 1280×800 canvas
 * and downloads it as a crisp PNG file.
 */
export async function downloadBonusCardPng(voucher: BonusTicketData): Promise<void> {
  const W = 1280;
  const H = 800;
  const tx = 64;
  const ty = 72;
  const tw = W - tx * 2; // 1152
  const th = H - ty * 2; // 656

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not available");

  // Solid black outer backdrop so scalloped ticket notches pop cleanly in chats
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, W, H);

  // Wait for fonts if supported so typography renders sharply
  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with fallback font
    }
  }

  const [bgImg, logoImg] = await Promise.all([
    loadImage("/images/bonus-card-bg.jpg").catch(() => null),
    loadImage("/brand/1win-logo.png").catch(() => null),
  ]);

  const ticketPathStr = buildPerforatedTicketPath(tx, ty, tw, th, 28, 22, 7.5);
  const ticketPath = new Path2D(ticketPathStr);

  // Clip everything inside perforated ticket silhouette
  ctx.save();
  ctx.clip(ticketPath);

  if (bgImg) {
    drawCoverImage(ctx, bgImg, tx, ty, tw, th);
  } else {
    const fallback = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
    fallback.addColorStop(0, "#03101F");
    fallback.addColorStop(0.55, "#062A4A");
    fallback.addColorStop(1, "#0D5AA6");
    ctx.fillStyle = fallback;
    ctx.fillRect(tx, ty, tw, th);
  }

  // Subtle dark blue readability scrim across left/top/bottom
  const leftScrim = ctx.createLinearGradient(tx, ty, tx + tw * 0.85, ty);
  leftScrim.addColorStop(0, "rgba(2, 16, 30, 0.62)");
  leftScrim.addColorStop(0.55, "rgba(2, 20, 38, 0.28)");
  leftScrim.addColorStop(1, "rgba(2, 18, 34, 0.08)");
  ctx.fillStyle = leftScrim;
  ctx.fillRect(tx, ty, tw, th);

  const bottomScrim = ctx.createLinearGradient(tx, ty + th * 0.55, tx, ty + th);
  bottomScrim.addColorStop(0, "rgba(2, 16, 30, 0)");
  bottomScrim.addColorStop(1, "rgba(2, 16, 30, 0.68)");
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(tx, ty + th * 0.55, tw, th * 0.45);

  // Subtle inner rim highlight
  ctx.strokeStyle = "rgba(186, 230, 253, 0.16)";
  ctx.lineWidth = 2;
  ctx.stroke(ticketPath);

  // User's official 1win PNG logo (top-left)
  if (logoImg) {
    drawOneWinLogoPng(ctx, logoImg, tx + 64, ty + 54, 88);
  }

  // Frosted Translucent Code Pill (center-left)
  const pillX = tx + 62;
  const pillY = ty + 246;
  const pillW = tw * 0.725;
  const pillH = 148;
  const pillR = 32;

  ctx.save();
  traceRoundedRect(ctx, pillX, pillY, pillW, pillH, pillR);
  ctx.clip();

  // Frosted blurred backdrop effect
  if (bgImg) {
    try {
      ctx.filter = "blur(14px) brightness(1.06)";
      drawCoverImage(ctx, bgImg, tx, ty, tw, th);
      ctx.filter = "none";
    } catch {
      // Safari fallback: plain translucent fill
    }
  }
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
  pillGrad.addColorStop(0, "rgba(218, 228, 238, 0.78)");
  pillGrad.addColorStop(1, "rgba(202, 218, 234, 0.74)");
  ctx.fillStyle = pillGrad;
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.restore();

  // Subtle glass border on pill
  ctx.save();
  traceRoundedRect(ctx, pillX, pillY, pillW, pillH, pillR);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.36)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Auto-fit activation code text inside the pill
  const codeText = (voucher.code || "1W-BONUS").toUpperCase();
  let codeFontSize = 78;
  const maxTextW = pillW - 72;
  ctx.font = `900 ${codeFontSize}px "Inter", "Segoe UI", ui-sans-serif, system-ui, sans-serif`;
  while (codeFontSize > 34 && ctx.measureText(codeText).width > maxTextW) {
    codeFontSize -= 2;
    ctx.font = `900 ${codeFontSize}px "Inter", "Segoe UI", ui-sans-serif, system-ui, sans-serif`;
  }
  ctx.fillStyle = "#081C36";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(codeText, pillX + pillW * 0.5, pillY + pillH * 0.52);

  // Bottom-left: Amount | Activations
  const metaY = ty + th - 118;
  const amountStr = formatTicketAmount(voucher.amount, voucher.currency);
  const activationsStr = String(voucher.maxClaims);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `600 28px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fillText("Amount", pillX + 4, metaY);

  ctx.font = `800 34px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  const amountMetrics = ctx.measureText(amountStr);
  ctx.fillText(amountStr, pillX + 4, metaY + 42);

  // Vertical hairline separator
  const divX = pillX + Math.max(158, amountMetrics.width + 44);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(divX, metaY + 2);
  ctx.lineTo(divX, metaY + 84);
  ctx.stroke();

  const actX = divX + 38;
  ctx.font = `600 28px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fillText("Activations", actX, metaY);

  ctx.font = `800 34px Inter, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(activationsStr, actX, metaY + 42);

  ctx.restore(); // end ticket clip

  const safeCode = codeText.replace(/[^A-Z0-9-]/g, "");
  const dataUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `1win-bonus-${safeCode || "card"}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Live modern 1win perforated ticket preview matching the downloadable PNG.
 */
export function BonusVoucherTicket({
  voucher,
  compact = false,
}: {
  voucher: BonusTicketData;
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const clipId = `ticket-clip-${uid}`;
  const pathD = buildPerforatedTicketPath(0, 0, 1000, 570, 24, 20, 6.5);
  const codeText = (voucher.code || "1W-PREVIEW").toUpperCase();
  const amountStr = formatTicketAmount(voucher.amount, voucher.currency);
  const isLongCode = codeText.length > 14;

  return (
    <div className="relative w-full bg-[#000000] p-2.5 sm:p-3">
      <div className="relative aspect-[1000/570] w-full overflow-hidden">
        {/* Inline SVG clipPath definition */}
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
          <defs>
            <clipPath id={clipId} clipPathUnits="objectBoundingBox">
              <path
                d={pathD}
                transform="scale(0.001, 0.00175438596)"
              />
            </clipPath>
          </defs>
        </svg>

        <div
          className="relative flex h-full w-full flex-col justify-between bg-cover bg-center px-[5.5%] py-[7%]"
          style={{
            backgroundImage: "url('/images/bonus-card-bg.jpg')",
            backgroundColor: "#041628",
            clipPath: `url(#${clipId})`,
          }}
        >
          {/* Subtle readability scrim matching exported PNG */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(2,16,30,0.62) 0%, rgba(2,20,38,0.28) 55%, rgba(2,18,34,0.08) 100%)",
            }}
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[45%]"
            style={{
              background:
                "linear-gradient(180deg, rgba(2,16,30,0) 0%, rgba(2,16,30,0.68) 100%)",
            }}
          />

          {/* Top-Left: User's 1win PNG Logo */}
          <div className="relative z-10 flex items-start justify-between">
            <img
              src="/brand/1win-logo.png"
              alt="1win"
              className={`w-auto object-contain select-none drop-shadow-[0_3px_10px_rgba(0,0,0,0.45)] ${
                compact ? "h-6 sm:h-7" : "h-7 sm:h-9"
              }`}
            />
          </div>

          {/* Middle: Frosted Translucent Code Pill */}
          <div className="relative z-10 my-auto w-[79%]">
            <div
              className="flex items-center justify-center rounded-[14px] border border-white/35 px-3 py-2.5 shadow-sm backdrop-blur-md sm:rounded-[18px] sm:py-3"
              style={{
                background:
                  "linear-gradient(135deg, rgba(218,228,238,0.80) 0%, rgba(202,218,234,0.74) 100%)",
              }}
            >
              <span
                className={`truncate font-sans font-black tracking-[0.04em] text-[#081C36] tabular-nums ${
                  compact
                    ? isLongCode
                      ? "text-[14px] sm:text-[16px]"
                      : "text-[17px] sm:text-[19px]"
                    : isLongCode
                    ? "text-[15px] sm:text-[18px]"
                    : "text-[19px] sm:text-[22px]"
                }`}
              >
                {codeText}
              </span>
            </div>
          </div>

          {/* Bottom-Left: Amount | Activations */}
          <div className="relative z-10 flex items-stretch gap-3 sm:gap-4">
            <div className="flex flex-col justify-center">
              <span
                className={
                  compact
                    ? "text-[9px] font-semibold text-white/90"
                    : "text-[10.5px] font-semibold text-white/90"
                }
              >
                Amount
              </span>
              <span
                className={
                  compact
                    ? "mt-0.5 text-[12px] font-extrabold leading-none text-white tabular-nums"
                    : "mt-0.5 text-[13.5px] font-extrabold leading-none text-white tabular-nums"
                }
              >
                {amountStr}
              </span>
            </div>

            <div className="w-px bg-white/75" />

            <div className="flex flex-col justify-center">
              <span
                className={
                  compact
                    ? "text-[9px] font-semibold text-white/90"
                    : "text-[10.5px] font-semibold text-white/90"
                }
              >
                Activations
              </span>
              <span
                className={
                  compact
                    ? "mt-0.5 text-[12px] font-extrabold leading-none text-white tabular-nums"
                    : "mt-0.5 text-[13.5px] font-extrabold leading-none text-white tabular-nums"
                }
              >
                {voucher.maxClaims}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
