"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, RefreshCw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const PUZZLE_IMAGES = [
  "/banners/banner-car.jpg",
  "/banners/banner-people.jpg",
  "/partners/gallery-2.jpg",
  "/partners/gallery-6.jpg",
  "/partners/blog-1.jpg",
];

const CANVAS_W = 280;
const CANVAS_H = 166;
const PIECE_SIZE = 48;
const PIECE_START_X = 8;
const MAX_SLIDE = CANVAS_W - PIECE_SIZE - 16; // 216px
const THUMB_W = 60;
const THUMB_MAX = CANVAS_W - THUMB_W; // 220px

// Crisp SVG jigsaw piece silhouette path (48x48 coordinates)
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
  const decoyX = Math.max(76, Math.min(MAX_SLIDE, targetX > 165 ? targetX - 68 : targetX + 62));
  const decoyY =
    targetY > 65
      ? Math.max(18, targetY - 46)
      : Math.min(CANVAS_H - PIECE_SIZE - 16, targetY + 46);
  return { imgIdx, targetX, targetY, decoyX, decoyY };
}

export function SlidePuzzleModal({ open, onClose, onVerified }: SlidePuzzleModalProps) {
  const [challenge, setChallenge] = useState(() => createChallenge());
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "fail">("idle");

  const dragStartRef = useRef<{ clientX: number; startOffset: number } | null>(null);
  const offsetRef = useRef(0);

  const updateOffset = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(MAX_SLIDE, next));
    offsetRef.current = clamped;
    setOffsetX(clamped);
    return clamped;
  }, []);

  const resetChallenge = useCallback(() => {
    setChallenge((prev) => createChallenge(prev.imgIdx));
    offsetRef.current = 0;
    setOffsetX(0);
    setDragging(false);
    dragStartRef.current = null;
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
      const pieceCurrentX = PIECE_START_X + finalOffset;
      const diff = Math.abs(pieceCurrentX - challenge.targetX);

      if (diff <= 11) {
        updateOffset(challenge.targetX - PIECE_START_X);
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
    [challenge.targetX, onVerified, resetChallenge, updateOffset]
  );

  useEffect(() => {
    if (!dragging) return;

    function computeOffset(clientX: number) {
      if (!dragStartRef.current) return offsetRef.current;
      const deltaPx = clientX - dragStartRef.current.clientX;
      const scaledDelta = (deltaPx / THUMB_MAX) * MAX_SLIDE;
      return Math.max(0, Math.min(MAX_SLIDE, dragStartRef.current.startOffset + scaledDelta));
    }

    function handlePointerMove(e: PointerEvent) {
      if (!dragStartRef.current) return;
      updateOffset(computeOffset(e.clientX));
    }

    function handlePointerUp(e: PointerEvent) {
      if (!dragStartRef.current) return;
      const finalOffset = updateOffset(computeOffset(e.clientX));
      finishDrag(finalOffset);
    }

    function handleTouchMove(e: TouchEvent) {
      if (!dragStartRef.current || e.touches.length === 0) return;
      e.preventDefault();
      updateOffset(computeOffset(e.touches[0].clientX));
    }

    function handleTouchEnd(e: TouchEvent) {
      if (!dragStartRef.current) return;
      const touch = e.changedTouches[0];
      const finalOffset = touch
        ? updateOffset(computeOffset(touch.clientX))
        : offsetRef.current;
      finishDrag(finalOffset);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("touchmove", handleTouchMove, { passive: false });
    window.addEventListener("touchend", handleTouchEnd);
    window.addEventListener("touchcancel", handleTouchEnd);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [dragging, finishDrag, updateOffset]);

  if (!open) return null;

  const imgUrl = PUZZLE_IMAGES[challenge.imgIdx];
  const progressRatio = offsetX / MAX_SLIDE;
  const thumbX = progressRatio * THUMB_MAX;
  const trackFillPx = Math.min(CANVAS_W, thumbX + THUMB_W * 0.6);

  const beginDrag = (clientX: number) => {
    if (status !== "idle") return;
    dragStartRef.current = { clientX, startOffset: offsetRef.current };
    setDragging(true);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={cn(
          "relative w-[312px] overflow-hidden rounded-xl bg-[#2B2D35] shadow-[0_28px_80px_rgba(0,0,0,0.85)] ring-1 ring-white/10 transition-transform",
          status === "fail" && "animate-[pulse_0.25s_ease-in-out_2]"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Bar */}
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
              <path
                d={JIGSAW_PATH}
                fill="rgba(10,14,23,0.72)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
              />
            </svg>

            {/* Real Target Cutout Hole */}
            <svg
              viewBox="0 0 48 48"
              width={PIECE_SIZE}
              height={PIECE_SIZE}
              className="pointer-events-none absolute"
              style={{ left: challenge.targetX, top: challenge.targetY }}
            >
              <path
                d={JIGSAW_PATH}
                fill="rgba(10,14,23,0.78)"
                stroke="rgba(255,255,255,0.5)"
                strokeWidth="1.2"
              />
            </svg>

            {/* Movable Matching Jigsaw Piece (GPU translate3d + CSS path clip — zero iOS WebKit SVG+filter freeze!) */}
            <div
              className="pointer-events-none absolute top-0 left-0 z-10"
              style={{
                width: PIECE_SIZE,
                height: PIECE_SIZE,
                transform: `translate3d(${PIECE_START_X + offsetX}px, ${challenge.targetY}px, 0)`,
                WebkitTransform: `translate3d(${PIECE_START_X + offsetX}px, ${challenge.targetY}px, 0)`,
                willChange: "transform",
              }}
            >
              {/* Clipped Image Crop matching exact target cutout */}
              <div
                className="relative h-full w-full overflow-hidden"
                style={{
                  clipPath: `path('${JIGSAW_PATH}')`,
                  WebkitClipPath: `path('${JIGSAW_PATH}')`,
                }}
              >
                <img
                  src={imgUrl}
                  alt=""
                  draggable={false}
                  aria-hidden="true"
                  className="pointer-events-none absolute max-w-none object-cover"
                  style={{
                    width: CANVAS_W,
                    height: CANVAS_H,
                    left: -challenge.targetX,
                    top: -challenge.targetY,
                  }}
                />
              </div>

              {/* Crisp Jigsaw Outline (dark halo + bright border without CSS filter) */}
              <svg
                viewBox="0 0 48 48"
                width={PIECE_SIZE}
                height={PIECE_SIZE}
                className="pointer-events-none absolute inset-0"
              >
                <path
                  d={JIGSAW_PATH}
                  fill="none"
                  stroke="rgba(0,0,0,0.55)"
                  strokeWidth="3.4"
                  strokeLinejoin="round"
                />
                <path
                  d={JIGSAW_PATH}
                  fill="none"
                  stroke={status === "success" ? "#16C76B" : "rgba(255,255,255,0.95)"}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>

          {/* Slider Track + Pill Arrow Handle */}
          <div
            className="relative mx-auto mt-4 flex h-[38px] touch-none items-center select-none"
            style={{ width: CANVAS_W }}
          >
            {/* Track Bar */}
            <div className="relative h-[13px] w-full overflow-hidden rounded-full bg-[#3E414C]">
              <div
                className={cn(
                  "h-full rounded-full transition-colors",
                  status === "success"
                    ? "bg-[#16C76B]/60"
                    : status === "fail"
                    ? "bg-[#F43F5E]/60"
                    : "bg-[#5B7BFF]/45"
                )}
                style={{ width: `${trackFillPx}px` }}
              />
            </div>

            {/* Draggable Pill Handle (GPU translate3d locked to same offsetX state) */}
            <button
              type="button"
              aria-label="Drag to complete puzzle"
              disabled={status === "success"}
              onPointerDown={(e) => {
                if (e.pointerType === "touch") return; // handled by onTouchStart for rock-solid iOS WebKit support
                e.preventDefault();
                beginDrag(e.clientX);
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 0) return;
                e.preventDefault();
                beginDrag(e.touches[0].clientX);
              }}
              className={cn(
                "absolute top-1/2 left-0 flex h-[36px] w-[60px] cursor-grab touch-none items-center justify-center rounded-full text-white transition-colors active:cursor-grabbing",
                status === "success"
                  ? "bg-[#16C76B]"
                  : status === "fail"
                  ? "bg-[#F43F5E]"
                  : "bg-[#5B7BFF] hover:bg-[#6E8BFF]"
              )}
              style={{
                transform: `translate3d(${thumbX}px, -50%, 0)`,
                WebkitTransform: `translate3d(${thumbX}px, -50%, 0)`,
                willChange: "transform",
              }}
            >
              {status === "success" ? (
                <Check className="h-4.5 w-4.5 stroke-[2.6]" />
              ) : (
                <ArrowRight className="h-4.5 w-4.5 stroke-[2.4]" />
              )}
            </button>
          </div>

          {/* Bottom Icon Toolbar: Close (x) & Refresh (↻) */}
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
