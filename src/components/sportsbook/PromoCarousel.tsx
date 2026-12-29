"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HeroSlide {
  id: string;
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  cta: string;
  href: string;
  image: string;
  imageAlt: string;
  objectPosition: string;
}

const SLIDES: HeroSlide[] = [
  {
    id: "celebration",
    titleLine1: "VIP SEASON",
    titleLine2: "CELEBRATION",
    subtitle: "Exclusive VIP rewards, cashback & fast East Africa payouts",
    cta: "Participate",
    href: "/promotions",
    image: "/banners/banner-people.jpg",
    imageAlt: "VIP celebration event with trophy and champagne glasses",
    objectPosition: "object-[76%_22%] sm:object-[80%_20%]",
  },
  {
    id: "supercar",
    titleLine1: "LUXURY DRIVE",
    titleLine2: "PRIZE CLUB",
    subtitle: "Win luxury cars, premium gadgets & daily sportsbook rewards",
    cta: "Participate",
    href: "/promotions",
    image: "/banners/banner-car.jpg",
    imageAlt: "Metallic silver luxury supercar in dark studio",
    objectPosition: "object-[78%_60%] sm:object-[82%_58%]",
  },
  {
    id: "vip-loyalty",
    titleLine1: "VIP LOYALTY",
    titleLine2: "PROGRAM",
    subtitle: "Dedicated perks, weekly cashback & elevated matchday limits",
    cta: "Go",
    href: "/promotions",
    image: "/banners/banner-trophy.jpg",
    imageAlt: "Glossy dark chrome championship trophy",
    objectPosition: "object-[80%_50%]",
  },
  {
    id: "football-bonus",
    titleLine1: "MULTIPLE BET",
    titleLine2: "BONUS +15%",
    subtitle: "Premier League, UEFA Champions League, La Liga & CAF live markets",
    cta: "Place a bet",
    href: "/football",
    image: "/banners/banner-football.jpg",
    imageAlt: "Glossy match football wrapped with red silk ribbon",
    objectPosition: "object-[80%_50%]",
  },
];

export function PromoCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [paused]);

  function goPrev() {
    setIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  }

  function goNext() {
    setIndex((prev) => (prev + 1) % SLIDES.length);
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[1.68fr_1fr]">
      {/* Left: Full-bleed Smooth Sliding Hero Carousel */}
      <section
        className="group relative overflow-hidden rounded-2xl border border-white/10 bg-[#08131C] shadow-xl"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const diff = touchStartX.current - endX;
          if (diff > 40) goNext();
          else if (diff < -40) goPrev();
          touchStartX.current = null;
        }}
      >
        <div
          className="flex h-[184px] transition-transform duration-700 ease-out sm:h-[246px]"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {SLIDES.map((slide, slideIdx) => (
            <Link
              key={slide.id}
              href={slide.href}
              className="relative block h-full w-full shrink-0 overflow-hidden"
            >
              <img
                src={slide.image}
                alt={slide.imageAlt}
                loading={slideIdx === 0 ? "eager" : "lazy"}
                className={`absolute inset-0 h-full w-full object-cover ${slide.objectPosition} transition-transform duration-700 ease-out group-hover:scale-[1.03]`}
              />

              {/* Subtle left scrim for crisp headline legibility without obscuring subjects on the right */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07111A]/90 via-[#07111A]/45 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent"
              />

              <div className="relative z-10 flex h-full max-w-[58%] flex-col justify-center px-4 pb-7 pt-4 sm:max-w-[54%] sm:px-7">
                <h1 className="text-[26px] leading-[0.94] font-black tracking-tight text-white uppercase drop-shadow-sm sm:text-[32px]">
                  <span className="block">{slide.titleLine1}</span>
                  <span className="block font-bold text-white/95">{slide.titleLine2}</span>
                </h1>
                <p className="mt-2 hidden line-clamp-2 text-xs font-medium leading-snug text-white/80 sm:block">
                  {slide.subtitle}
                </p>
                <div className="mt-3.5 hidden sm:block">
                  <span className="inline-flex items-center rounded-xl bg-white px-5 py-2 text-xs font-extrabold text-[#081622] shadow-md transition hover:bg-white/90">
                    {slide.cta}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Hover Prev / Next Controls */}
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous slide"
          className="absolute left-2.5 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white/90 opacity-0 backdrop-blur-md transition hover:bg-black/65 group-hover:opacity-100 sm:flex"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next slide"
          className="absolute right-2.5 top-1/2 z-20 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white/90 opacity-0 backdrop-blur-md transition hover:bg-black/65 group-hover:opacity-100 sm:flex"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Frosted Pill Pagination Dots at Bottom-Left */}
        <div className="absolute bottom-3 left-5 z-20 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1.5 backdrop-blur-md sm:left-7">
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Banner slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index ? "w-5 bg-white" : "w-1.5 bg-white/40 hover:bg-white/75"
              }`}
            />
          ))}
        </div>
      </section>

      {/* Right: 2 Stacked Photographic Feature Cards (Desktop only — keeps mobile hero clean like reference) */}
      <div className="hidden gap-3 lg:grid lg:grid-cols-1 lg:grid-rows-2">
        <Link
          href="/promotions"
          className="group relative flex min-h-[104px] items-center overflow-hidden rounded-2xl border border-white/10 bg-[#142322] p-3.5 shadow-lg transition hover:border-white/25 sm:p-4 lg:min-h-0"
        >
          <img
            src="/banners/bento-car.jpg"
            alt="Luxury silver sports car giveaway"
            loading="eager"
            className="absolute inset-0 h-full w-full object-cover object-[78%_56%] transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111E1D]/92 via-[#111E1D]/55 to-transparent"
          />
          <div className="relative z-10 max-w-[66%] sm:max-w-[58%]">
            <p className="text-sm font-black tracking-tight text-white sm:text-[15px]">
              Free money
            </p>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#C4D6D2] sm:text-[11px]">
              Win cars, gadgets &amp; daily rewards across East Africa
            </p>
          </div>
        </Link>

        <Link
          href="/promotions"
          className="group relative flex min-h-[104px] items-center overflow-hidden rounded-2xl border border-white/10 bg-[#101E2B] p-3.5 shadow-lg transition hover:border-white/25 sm:p-4 lg:min-h-0"
        >
          <img
            src="/banners/bento-gift.jpg"
            alt="Luxury black and silver gift box bonuses"
            loading="eager"
            className="absolute inset-0 h-full w-full object-cover object-[80%_52%] transition-transform duration-500 ease-out group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C1824]/92 via-[#0C1824]/55 to-transparent"
          />
          <div className="relative z-10 max-w-[66%] sm:max-w-[58%]">
            <p className="text-sm font-black tracking-tight text-white sm:text-[15px]">
              Bonuses
            </p>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#B4C8D8] sm:text-[11px]">
              Cashback, matchday boosts &amp; VIP promotions
            </p>
          </div>
        </Link>
      </div>
    </div>
  );
}
