"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, RefreshCw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const PUZZLE_IMAGES = [
  "/partners/gallery-2.jpg",
  "/partners/gallery-6.jpg",
  "/partners/blog-1.jpg",
  "/partners/gallery-5.jpg",
  "/partners/gallery-1.jpg",
];

const CANVAS_W = 280;
const CANVAS_H = 166;
const PIECE_SIZE = 48;
const MAX_SLIDE = CANVAS_W - PIECE_SIZE - 16;

// Crisp SVG jigsaw piece silhouette path (48x48 viewBox)
const JIGSAW_PATH =
  "M 6 6 H 19 C 19 2 29 2 29 6 H 42 V 19 C 46 19 46 29 42 29 V 42 H 29 C 29 38 19 38 19 42 H 6 V 29 C 10 29 10 19 6 19 Z";

interface SlidePuzzleModalProps {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
}

function createChallenge(prevImgIdx?: number) {
  let imgIdx = Math.floor(Math.random() * PUZZLE_IMAGES.length);
  if (prevImgIdx !== undefined && PUZZLE_IMAGES.length > 1 && imgIdx === prevImgIdx) {
    imgIdx = (imgIdx + 1) % PUZZLE_IMAGES.length;
  }
  const targetX = Math.floor(110 + Math.random() * (MAX_SLIDE - 115));
  const targetY = Math.floor(24 + Math.random() * (CANVAS_H - PIECE_SIZE - 46));
  // Subtle decoy cutout position (just like multi-shadow puzzle visual)
  const decoyX = Math.max(76, Math.min(MAX_SLIDE, targetX > 165 ? targetX - 68 : targetX + 62));
  const decoyY = targetY > 65 ? Math.max(18, targetY - 46) : Math.min(CANVAS_H - PIECE_SIZE - 16, targetY + 46);
  return { imgIdx, targetX, targetY, decoyX, decoyY };
}

export function SlidePuzzleModal({ open, onClose, onVerified }: SlidePuzzleModalProps) {
  const [challenge, setChallenge] = useState(() => createChallenge());
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "fail">("idle");

  const dragStartRef = useRef<{ clientX: number; startOffset: number } | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const resetChallenge = useCallback(() => {
    setChallenge((prev) => createChallenge(prev.imgIdx));
    setOffsetX(0);
    setDragging(false);
    setStatus("idle");
  }, []);

  useEffect(() => {
    if (open) {
      resetChallenge();
    }
  }, [open, resetChallenge]);

  const finishDrag = useCallback(
    (finalOffset: number) => {
      setDragging(false);
      dragStartRef.current = null;
      const pieceCurrentX = 8 + finalOffset;
      const diff = Math.abs(pieceCurrentX - challenge.targetX);

      if (diff <= 9) {
        setOffsetX(challenge.targetX - 8);
        setStatus("success");
        window.setTimeout(() => {
          onVerified();
        }, 420);
      } else {
        setStatus("fail");
        window.setTimeout(() => {
          resetChallenge();
        }, 550);
      }
    },
    [challenge.targetX, onVerified, resetChallenge]
  );

  useEffect(() => {
    if (!dragging) return;

    function handleMove(e: PointerEvent) {
      if (!dragStartRef.current) return;
      const delta = e.clientX - dragStartRef.current.clientX;
      const clamped = Math.max(0, Math.min(MAX_SLIDE, dragStartRef.current.startOffset + delta));
      setOffsetX(clamped);
    }

    function handleUp(e: PointerEvent) {
      if (!dragStartRef.current) return;
      const delta = e.clientX - dragStartRef.current.clientX;
      const clamped = Math.max(0, Math.min(MAX_SLIDE, dragStartRef.current.startOffset + delta));
      finishDrag(clamped);
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [dragging, finishDrag]);

  if (!open) return null;

  const imgUrl = PUZZLE_IMAGES[challenge.imgIdx];
  const progressPct = Math.round((offsetX / MAX_SLIDE) * 100);
  const pieceLeft = 8 + offsetX;
  const thumbLeft = (offsetX / MAX_SLIDE) * (CANVAS_W - 60);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={cn(
          "relative w-[312px] overflow-hidden rounded-xl bg-[#2B2D35] shadow-[0_28px_80px_rgba(0,0,0,0.85)] ring-1 ring-white/10 transition-transform",
          status === "fail" && "animate-[pulse_0.25s_ease-in-out_2]"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Blue Accent Bar (Exact Screenshot Detail!) */}
        <div
          className={cn(
            "h-[3.5px] w-full transition-colors",
            status === "success"
              ? "bg-[#16C76B]"
              : status === "fail"
              ? "bg-[#F43F5E]"
              : "bg-[#5B7BFF]"
          )}
        />

        <div className="px-4 pt-3.5 pb-3.5">
          {/* Header Label */}
          <p className="mb-3 text-center text-[13.5px] font-medium text-white/95">
            {status === "success"
              ? "Verification complete"
              : status === "fail"
              ? "Try again — align the puzzle piece"
              : "Slide to complete the puzzle"}
          </p>

          {/* Puzzle Image Canvas */}
          <div
            className="relative mx-auto overflow-hidden rounded-lg bg-[#161922] select-none"
            style={{ width: CANVAS_W, height: CANVAS_H }}
          >
            <img
              src={imgUrl}
              alt="Security verification puzzle"
              draggable={false}
              className="pointer-events-none h-full w-full object-cover"
            />

            {/* Subtle Decoy Shadow Cutout */}
            <svg
              viewBox="0 0 48 48"
              width={PIECE_SIZE}
              height={PIECE_SIZE}
              className="pointer-events-none absolute opacity-45"
              style={{ left: challenge.decoyX, top: challenge.decoyY }}
            >
              <path d={JIGSAW_PATH} fill="rgba(10,14,23,0.72)" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
            </svg>

            {/* Real Target Cutout Hole */}
            <svg
              viewBox="0 0 48 48"
              width={PIECE_SIZE}
              height={PIECE_SIZE}
              className="pointer-events-none absolute drop-shadow-[inset_0_2px_6px_rgba(0,0,0,0.9)]"
              style={{ left: challenge.targetX, top: challenge.targetY }}
            >
              <path
                d={JIGSAW_PATH}
                fill="rgba(10,14,23,0.76)"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="1.2"
              />
            </svg>

            {/* Draggable Matching Jigsaw Piece */}
            <div
              className="pointer-events-none absolute"
              style={{
                left: pieceLeft,
                top: challenge.targetY,
                width: PIECE_SIZE,
                height: PIECE_SIZE,
                filter:
                  status === "success"
                    ? "drop-shadow(0 0 8px rgba(22,199,107,0.95))"
                    : "drop-shadow(0 4px 10px rgba(0,0,0,0.75))",
              }}
            >
              <svg viewBox="0 0 48 48" width={PIECE_SIZE} height={PIECE_SIZE}>
                <defs>
                  <clipPath id="puzzle-piece-clip">
                    <path d={JIGSAW_PATH} />
                  </clipPath>
                </defs>
                <image
                  href={imgUrl}
                  x={-challenge.targetX}
                  y={-challenge.targetY}
                  width={CANVAS_W}
                  height={CANVAS_H}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#puzzle-piece-clip)"
                />
                <path
                  d={JIGSAW_PATH}
                  fill="none"
                  stroke={status === "success" ? "#16C76B" : "rgba(255,255,255,0.92)"}
                  strokeWidth="1.8"
                />
              </svg>
            </div>
          </div>

          {/* Slider Track + Pill Arrow Handle (Exact Screenshot Style!) */}
          <div className="relative mx-auto mt-4 flex h-[38px] items-center select-none" style={{ width: CANVAS_W }}>
            {/* Track Bar */}
            <div
              ref={trackRef}
              className="relative h-[13px] w-full overflow-hidden rounded-full bg-[#3E414C]"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-colors",
                  status === "success"
                    ? "bg-[#16C76B]/60"
                    : status === "fail"
                    ? "bg-[#F43F5E]/60"
                    : "bg-[#5B7BFF]/45"
                )}
                style={{ width: `${Math.min(100, progressPct + 12)}%` }}
              />
            </div>

            {/* Draggable Blue Pill Handle */}
            <button
              type="button"
              aria-label="Drag to complete puzzle"
              disabled={status === "success"}
              onPointerDown={(e) => {
                if (status !== "idle") return;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                setDragging(true);
                dragStartRef.current = { clientX: e.clientX, startOffset: offsetX };
              }}
              className={cn(
                "absolute top-1/2 flex h-[36px] w-[60px] -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full text-white shadow-[0_6px_18px_rgba(91,123,255,0.5)] transition-colors active:cursor-grabbing",
                status === "success"
                  ? "bg-[#16C76B]"
                  : status === "fail"
                  ? "bg-[#F43F5E]"
                  : "bg-[#5B7BFF] hover:bg-[#6E8BFF]"
              )}
              style={{ left: thumbLeft }}
            >
              {status === "success" ? (
                <Check className="h-4.5 w-4.5 stroke-[2.6]" />
              ) : (
                <ArrowRight className="h-4.5 w-4.5 stroke-[2.4]" />
              )}
            </button>
          </div>

          {/* Bottom Icon Toolbar: Close (x) & Refresh (↻) (Exact Screenshot Detail!) */}
          <div className="mt-3.5 flex items-center gap-3.5 text-[#8E94A5]">
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel verification"
              className="transition hover:text-white"
            >
              <XCircle className="h-[19px] w-[19px]" />
            </button>
            <button
              type="button"
              onClick={resetChallenge}
              aria-label="New puzzle"
              className="transition hover:text-white"
            >
              <RefreshCw className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
