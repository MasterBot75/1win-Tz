import React from "react";

interface GameArtworkProps {
  slug: string;
  accentColor: string;
}

/**
 * Original 1WIN TZ vector illustrations for our 12 in-house Demo Originals games.
 * Styled to match the clean 3:4 portrait card aesthetic without copying copyrighted art.
 */
export function GameArtwork({ slug, accentColor }: GameArtworkProps) {
  const s = slug.toLowerCase();

  if (s.includes("mines-classic")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-xl" fill="none">
        {/* Bottom icy blue cross tile */}
        <g transform="translate(46, 56) rotate(-14)">
          <rect x="0" y="0" width="94" height="58" rx="14" fill="#3B82C4" stroke="#93C5FD" strokeWidth="2.5" />
          <path d="M36 20 L58 38 M58 20 L36 38" stroke="#1E3A5F" strokeWidth="7" strokeLinecap="round" />
        </g>
        {/* Top coral star tile */}
        <g transform="translate(52, 16) rotate(12)">
          <rect x="0" y="0" width="96" height="60" rx="14" fill="#F28B66" stroke="#FDE2D2" strokeWidth="2.5" />
          <polygon points="48,13 54,25 68,27 58,36 60,49 48,43 36,49 38,36 28,27 42,25" fill="#B44622" />
        </g>
      </svg>
    );
  }

  if (s.includes("mines")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-xl" fill="none">
        <defs>
          <radialGradient id="bomb-gloss" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#4B5563" />
            <stop offset="45%" stopColor="#111827" />
            <stop offset="100%" stopColor="#030712" />
          </radialGradient>
        </defs>
        {/* Fuse */}
        <path d="M98 22 C100 10, 112 8, 118 14" stroke="#E5E7EB" strokeWidth="4" strokeLinecap="round" />
        <circle cx="120" cy="15" r="5" fill="#FACC15" />
        <rect x="86" y="20" width="22" height="12" rx="4" fill="#374151" />
        {/* Bomb Sphere */}
        <circle cx="88" cy="70" r="42" fill="url(#bomb-gloss)" stroke="#60A5FA" strokeOpacity="0.35" strokeWidth="2" />
        {/* Floating Blue Gem Tile */}
        <g transform="translate(106, 60) rotate(8)">
          <rect x="0" y="0" width="54" height="54" rx="13" fill="#4E95E8" stroke="#BFDBFE" strokeWidth="2.5" />
          <polygon points="27,11 32,22 44,24 35,32 37,43 27,37 17,43 19,32 10,24 22,22" fill="#1D4ED8" />
        </g>
      </svg>
    );
  }

  if (s.includes("jet")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-xl" fill="none">
        {/* Speed trails */}
        <path d="M22 108 L86 72" stroke="#F59E0B" strokeWidth="7" strokeLinecap="round" strokeOpacity="0.7" />
        <path d="M38 118 L92 84" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
        {/* Stylized Speed Pilot / Jet Craft */}
        <g transform="translate(76, 16) rotate(-18)">
          <path d="M44 4 C62 18, 66 48, 56 76 L24 76 C14 48, 18 18, 36 4 Z" fill="#F59E0B" stroke="#FEF08A" strokeWidth="2.5" />
          <ellipse cx="40" cy="34" rx="13" ry="15" fill="#0F172A" stroke="#38BDF8" strokeWidth="2.5" />
          <path d="M24 58 L6 74 L24 76 Z" fill="#0075FF" />
          <path d="M56 58 L74 74 L56 76 Z" fill="#0075FF" />
          <path d="M30 76 L40 100 L50 76 Z" fill="#FF5E3A" />
        </g>
        <text x="20" y="34" fill="#FFFFFF" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="22">
          5.40x
        </text>
      </svg>
    );
  }

  if (s.includes("rocket")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-xl" fill="none">
        <path d="M24 114 Q 95 96 156 20" stroke="#F472B6" strokeWidth="4" strokeDasharray="6 4" />
        <g transform="translate(88, 16) rotate(32)">
          <path d="M26 0 C40 18, 42 46, 38 70 H14 C10 46, 12 18, 26 0 Z" fill="#FFFFFF" stroke="#F472B6" strokeWidth="2.5" />
          <circle cx="26" cy="32" r="9" fill="#0075FF" stroke="#E0F2FE" strokeWidth="2.5" />
          <path d="M14 54 L2 70 H14 Z" fill="#EC4899" />
          <path d="M38 54 L50 70 H38 Z" fill="#EC4899" />
          <path d="M18 70 L26 94 L34 70 Z" fill="#FACC15" />
        </g>
      </svg>
    );
  }

  if (s.includes("crash")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full" fill="none">
        {/* Concentric radar rings matching Screenshot 1 CRASH card */}
        <circle cx="100" cy="64" r="46" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="2" />
        <circle cx="100" cy="64" r="32" stroke="#FFFFFF" strokeOpacity="0.38" strokeWidth="2.5" />
        {/* Sharp trajectory line */}
        <path d="M22 114 L64 96 L82 104 L100 64" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Glowing white sphere */}
        <circle cx="100" cy="64" r="22" fill="#FFFFFF" />
        <circle cx="94" cy="58" r="7" fill="#BAE6FD" fillOpacity="0.55" />
      </svg>
    );
  }

  if (s.includes("coinflip")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-xl" fill="none">
        <circle cx="100" cy="65" r="44" fill="#FACC15" stroke="#FEF08A" strokeWidth="4" />
        <circle cx="100" cy="65" r="34" fill="#EAB308" stroke="#FEF9C3" strokeWidth="2" strokeDasharray="5 4" />
        <text x="100" y="76" textAnchor="middle" fill="#081922" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="34">
          1W
        </text>
      </svg>
    );
  }

  if (s.includes("tower")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-lg" fill="none">
        {[0, 1, 2, 3].map((row) => (
          <g key={row}>
            {[0, 1, 2].map((col) => {
              const x = 44 + col * 38;
              const y = 16 + row * 26;
              const lit = (row === 3 && col === 1) || (row === 2 && col === 2) || (row === 1 && col === 0);
              return (
                <rect
                  key={col}
                  x={x}
                  y={y}
                  width="32"
                  height="20"
                  rx="6"
                  fill={lit ? "#0075FF" : "#0E2431"}
                  stroke={lit ? "#93C5FD" : "#335469"}
                  strokeWidth="2"
                />
              );
            })}
          </g>
        ))}
      </svg>
    );
  }

  if (s.includes("roulette")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full" fill="none">
        <circle cx="100" cy="66" r="46" fill="#081922" stroke="#FACC15" strokeWidth="3.5" />
        <circle cx="100" cy="66" r="35" stroke="#FF3B6B" strokeWidth="9" strokeDasharray="10 10" />
        <circle cx="100" cy="66" r="20" fill="#102A39" stroke="#FACC15" strokeWidth="2" />
        <path d="M100 48V84M82 66H118" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="128" cy="40" r="5" fill="#FFFFFF" />
      </svg>
    );
  }

  if (s.includes("blackjack") || s.includes("baccarat")) {
    const isBaccarat = s.includes("baccarat");
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-lg" fill="none">
        <g transform="rotate(-12 78 68)">
          <rect x="46" y="22" width="54" height="76" rx="9" fill="#FFFFFF" />
          <text x="55" y="42" fill="#081922" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="16">
            {isBaccarat ? "9" : "A"}
          </text>
          <text x="66" y="76" fill="#081922" fontFamily="Inter,sans-serif" fontSize="26">
            ♠
          </text>
        </g>
        <g transform="rotate(11 122 68)">
          <rect x="98" y="20" width="54" height="76" rx="9" fill="#FFFFFF" stroke="#0075FF" strokeWidth="2.5" />
          <text x="107" y="40" fill="#EF4444" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="16">
            K
          </text>
          <text x="118" y="74" fill="#EF4444" fontFamily="Inter,sans-serif" fontSize="26">
            ♥
          </text>
        </g>
      </svg>
    );
  }

  if (s.includes("plinko")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full" fill="none">
        {[0, 1, 2, 3, 4].map((row) =>
          Array.from({ length: row + 3 }).map((_, i) => {
            const total = row + 3;
            const cx = 100 + (i - (total - 1) / 2) * 19;
            const cy = 20 + row * 18;
            return <circle key={`${row}-${i}`} cx={cx} cy={cy} r="3.5" fill="#FFFFFF" fillOpacity="0.9" />;
          })
        )}
        <circle cx="109" cy="48" r="7" fill="#0075FF" stroke="#FFFFFF" strokeWidth="2" />
        {[0, 1, 2, 3, 4].map((b) => (
          <rect
            key={b}
            x={46 + b * 22}
            y="104"
            width="18"
            height="14"
            rx="4"
            fill={b === 0 || b === 4 ? "#FF3B6B" : b === 2 ? "#0075FF" : "#FACC15"}
          />
        ))}
      </svg>
    );
  }

  if (s.includes("dice")) {
    return (
      <svg viewBox="0 0 200 130" className="h-full w-full drop-shadow-lg" fill="none">
        <g transform="rotate(-12 78 65)">
          <rect x="46" y="34" width="54" height="54" rx="12" fill="#FFFFFF" />
          <circle cx="60" cy="48" r="4.5" fill="#081922" />
          <circle cx="86" cy="48" r="4.5" fill="#081922" />
          <circle cx="73" cy="61" r="4.5" fill="#081922" />
          <circle cx="60" cy="74" r="4.5" fill="#081922" />
          <circle cx="86" cy="74" r="4.5" fill="#081922" />
        </g>
        <g transform="rotate(14 130 68)">
          <rect x="102" y="36" width="54" height="54" rx="12" fill={accentColor || "#0075FF"} />
          <circle cx="116" cy="50" r="4.5" fill="#FFFFFF" />
          <circle cx="142" cy="50" r="4.5" fill="#FFFFFF" />
          <circle cx="129" cy="63" r="4.5" fill="#FFFFFF" />
          <circle cx="116" cy="76" r="4.5" fill="#FFFFFF" />
          <circle cx="142" cy="76" r="4.5" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // Fallback 3-Reel Spins Artwork
  return (
    <svg viewBox="0 0 200 130" className="h-full w-full" fill="none">
      <rect x="26" y="24" width="148" height="82" rx="16" fill="#081922" fillOpacity="0.7" stroke="#38BDF8" strokeWidth="2.5" />
      {[0, 1, 2].map((col) => (
        <rect key={col} x={36 + col * 44} y="34" width="38" height="62" rx="9" fill="#133142" />
      ))}
      <text x="55" y="75" textAnchor="middle" fill="#FACC15" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="28">7</text>
      <text x="99" y="75" textAnchor="middle" fill="#38BDF8" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="28">7</text>
      <text x="143" y="75" textAnchor="middle" fill="#FACC15" fontFamily="Inter,sans-serif" fontWeight="900" fontSize="28">7</text>
    </svg>
  );
}
