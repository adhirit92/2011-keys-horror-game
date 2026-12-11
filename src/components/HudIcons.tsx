import React from 'react';

export function TitleLockupSvg() {
  return (
    <svg
      viewBox="0 0 510 116"
      className="w-full max-w-[470px] h-auto select-none"
      aria-label="USCSS Aegis-09: Project Keymaker"
    >
      <defs>
        <linearGradient id="hullMetal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="55%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#64748b" />
        </linearGradient>
      </defs>
      <g transform="translate(8, 16)">
        <polygon
          points="36,2 68,20 68,60 36,78 4,60 4,20"
          fill="#0c1324"
          stroke="#0ea5e9"
          strokeWidth="2.5"
        />
        <polygon
          points="36,10 60,24 60,56 36,70 12,56 12,24"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="1.2"
          strokeOpacity="0.65"
        />
        <path d="M36 16 L50 54 L36 47 L22 54 Z" fill="#f59e0b" />
        <circle cx="36" cy="34" r="3.5" fill="#0c1324" />
      </g>

      <text
        x="96"
        y="46"
        fill="#38bdf8"
        fontFamily="JetBrains Mono, monospace"
        fontSize="13"
        fontWeight="700"
        letterSpacing="3.5"
      >
        USCSS AEGIS-09 · 6-CHAPTER CAMPAIGN
      </text>
      <text
        x="94"
        y="86"
        fill="url(#hullMetal)"
        fontFamily="Chakra Petch, sans-serif"
        fontSize="36"
        fontWeight="700"
        letterSpacing="1.2"
      >
        PROJECT KEYMAKER
      </text>
      <line x1="96" y1="98" x2="494" y2="98" stroke="#1e293b" strokeWidth="2" />
      <line x1="96" y1="98" x2="210" y2="98" stroke="#06b6d4" strokeWidth="2" />
    </svg>
  );
}

export function TaskSocketIcon({
  completed,
  color,
}: {
  completed: boolean;
  color: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="4"
        fill={completed ? color : '#0f172a'}
        stroke={completed ? '#ecfdf5' : '#475569'}
        strokeWidth="1.8"
      />
      {completed ? (
        <path
          d="M7.5 12.2 L10.6 15.3 L16.8 8.8"
          fill="none"
          stroke="#052e16"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx="12" cy="12" r="2.6" fill="#475569" />
      )}
    </svg>
  );
}

export function BatteryIcon({ level }: { level: number }) {
  const fill = level <= 20 ? '#fb7185' : level <= 50 ? '#fbbf24' : '#34d399';
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <rect x="3" y="7" width="16" height="10" rx="2" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.7" />
      <rect x="19" y="10" width="2.5" height="4" rx="0.8" fill="#94a3b8" />
      <rect
        x="5"
        y="9"
        width={Math.max(1.5, (12 * Math.max(0, Math.min(100, level))) / 100)}
        height="6"
        rx="1"
        fill={fill}
      />
    </svg>
  );
}

export function FuseIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <rect x="6" y="4" width="12" height="16" rx="3" fill="#0f172a" stroke={active ? '#f59e0b' : '#475569'} strokeWidth="1.7" />
      <rect x="8.5" y="7" width="7" height="10" rx="1.5" fill={active ? '#fde047' : '#334155'} />
      <path d="M12 8.5 L10 12.5 L12.5 12.5 L11.5 15.5 L14 11.5 L11.5 11.5 Z" fill="#1e293b" />
    </svg>
  );
}

export function BulbIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.6 1 1.3 1 2.5h6c0-1.2.3-1.9 1-2.5A6 6 0 0 0 12 3z"
        fill={active ? '#fde047' : 'none'}
        stroke={active ? '#fef08a' : '#94a3b8'}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FlashlightIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M18 6l-5 5-5 5-3-3 5-5 5-5 3 3z"
        fill={active ? '#38bdf8' : 'none'}
        stroke={active ? '#bae6fd' : '#94a3b8'}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M15 3l6 6M4 17l3 3"
        stroke={active ? '#fde047' : '#64748b'}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SidearmIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M3 8h15l2 2v3h-5l-1.5 6h-3.5l1.2-6H7l-1.5 3H3V8z"
        fill={active ? '#38bdf8' : '#64748b'}
        stroke="#0b0f1a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShotgunIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M2 9h19v2.5H10l-1.5 5H5.5l1-4.5H2V9zm8 3.2h8v1.8h-8v-1.8z"
        fill={active ? '#f97316' : '#64748b'}
        stroke="#0b0f1a"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CarbineIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M2 9.5h15l1.5 1.5h3.5v2H14l-1 4h-3l.8-4H7.5L5.5 17H3l1.2-4.5H2v-3z"
        fill={active ? '#a855f7' : '#64748b'}
        stroke="#0b0f1a"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <circle cx="11.5" cy="15.5" r="2.1" fill={active ? '#c084fc' : '#475569'} />
    </svg>
  );
}

export function RailgunIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path
        d="M2 8.5h19.5v2H8v3h13.5v2H10l-1.5 4H5.5l1-4H2v-7z"
        fill={active ? '#10b981' : '#64748b'}
        stroke="#0b0f1a"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <rect x="11" y="10.8" width="9" height="1.6" fill={active ? '#6ee7b7' : '#475569'} />
    </svg>
  );
}

export function KeyHunterCrownIcon({ active = true }: { active?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4.5" fill={active ? '#ef4444' : '#64748b'} stroke="#facc15" strokeWidth="1.4" />
      <circle cx="10.4" cy="7" r="1" fill="#ffffff" />
      <circle cx="13.6" cy="7" r="1" fill="#ffffff" />
      <path d="M10.5 12h3v9h-3v-3.5h-2.5v-2h2.5V12z" fill="#f59e0b" />
    </svg>
  );
}

export function HandsIcon({
  hand = 'right',
  active = true,
}: {
  hand?: 'left' | 'right';
  active?: boolean;
}) {
  const skinFill = active ? '#e2aa87' : '#8c6956';
  const cuffFill = active ? '#1e293b' : '#0f172a';
  const stroke = active ? '#fde68a' : '#64748b';
  const flip = hand === 'left' ? 'scale(-1 1) translate(-24 0)' : undefined;
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <g transform={flip}>
        <rect x="7" y="16.5" width="10" height="5" rx="1.6" fill={cuffFill} stroke={stroke} strokeWidth="1.2" />
        <rect x="6.5" y="9.8" width="11" height="7.2" rx="2.6" fill={skinFill} stroke={stroke} strokeWidth="1.2" />
        <rect x="6" y="4.2" width="2.5" height="6.2" rx="1.2" fill={skinFill} stroke={stroke} strokeWidth="1.1" />
        <rect x="9" y="2.6" width="2.6" height="7.8" rx="1.2" fill={skinFill} stroke={stroke} strokeWidth="1.1" />
        <rect x="12.1" y="3.1" width="2.5" height="7.3" rx="1.2" fill={skinFill} stroke={stroke} strokeWidth="1.1" />
        <rect x="15.1" y="5.2" width="2.3" height="5.4" rx="1.1" fill={skinFill} stroke={stroke} strokeWidth="1.1" />
        <path d="M17.2 11.4 L19.6 9.4 C20.4 8.8 21.4 9.7 20.6 10.8 L17.6 14.4 Z" fill={skinFill} stroke={stroke} strokeWidth="1.1" />
      </g>
    </svg>
  );
}

export function KeyFaceJumpscareSvg() {
  return (
    <svg
      viewBox="0 0 360 440"
      className="w-[min(96vw,700px)] h-auto select-none drop-shadow-[0_0_75px_rgba(239,68,68,0.98)]"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="brassJumpscare" cx="50%" cy="40%" r="58%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="42%" stopColor="#b45309" />
          <stop offset="85%" stopColor="#451a03" />
          <stop offset="100%" stopColor="#1c0a01" />
        </radialGradient>
        <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="32%" stopColor="#ff2222" />
          <stop offset="72%" stopColor="#991b1b" />
          <stop offset="100%" stopColor="#090101" />
        </radialGradient>
        <radialGradient id="mawAbyss" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#000000" />
          <stop offset="75%" stopColor="#140202" />
          <stop offset="100%" stopColor="#450a0a" />
        </radialGradient>
      </defs>

      {/* Crimson Rage Aura + Top Key Loop */}
      <circle cx="180" cy="175" r="154" fill="rgba(220,38,38,0.28)" />
      <circle cx="180" cy="48" r="34" fill="none" stroke="url(#brassJumpscare)" strokeWidth="18" />

      {/* Colossal Round Key Bow Head */}
      <circle cx="180" cy="175" r="120" fill="url(#brassJumpscare)" stroke="#290404" strokeWidth="10" />
      <circle cx="180" cy="175" r="104" fill="none" stroke="#ef4444" strokeOpacity="0.72" strokeWidth="5" />

      {/* Jagged Skull Fractures & Glowing Red Cracks */}
      <path d="M115 88 L138 118 L128 134" fill="none" stroke="#180402" strokeWidth="5" strokeLinecap="round" />
      <path d="M116 89 L137 118 L128 134" fill="none" stroke="#ef4444" strokeOpacity="0.75" strokeWidth="2" />
      <path d="M250 184 L224 205 L242 222" fill="none" stroke="#180402" strokeWidth="5" strokeLinecap="round" />
      <path d="M249 185 L224 205 L242 222" fill="none" stroke="#ef4444" strokeOpacity="0.7" strokeWidth="2" />

      {/* Deep Furrowed Brows */}
      <path d="M84 114 L158 144" stroke="#140501" strokeWidth="17" strokeLinecap="round" />
      <path d="M276 114 L202 144" stroke="#140501" strokeWidth="17" strokeLinecap="round" />

      {/* Hollow Abyssal Sockets + Pinprick Blazing Eyes */}
      <ellipse cx="128" cy="154" rx="38" ry="26" fill="#040101" stroke="#2d1203" strokeWidth="5" />
      <ellipse cx="232" cy="154" rx="38" ry="26" fill="#040101" stroke="#2d1203" strokeWidth="5" />
      <circle cx="128" cy="154" r="18" fill="url(#eyeGlow)" />
      <circle cx="232" cy="154" r="18" fill="url(#eyeGlow)" />
      <circle cx="128" cy="154" r="4" fill="#ffffff" />
      <circle cx="232" cy="154" r="4" fill="#ffffff" />

      {/* Gaunt Sculpted Brass Nose */}
      <path d="M168 154 L192 154 L203 196 L157 196 Z" fill="#855814" stroke="#230e02" strokeWidth="4" />
      <ellipse cx="180" cy="198" rx="26" ry="12" fill="#a16207" stroke="#230e02" strokeWidth="4" />

      {/* Gaping Unhinged Jaw Abyss with Long Serrated Blood-Tipped Fangs */}
      <ellipse cx="180" cy="252" rx="76" ry="44" fill="url(#mawAbyss)" stroke="#1f0703" strokeWidth="8" />
      <polygon points="118,220 131,256 144,216" fill="#fef3c7" />
      <polygon points="127,246 131,256 135,246" fill="#dc2626" />
      <polygon points="148,213 160,256 172,212" fill="#fef3c7" />
      <polygon points="156,246 160,256 164,246" fill="#dc2626" />
      <polygon points="174,212 180,254 186,212" fill="#fef3c7" />
      <polygon points="188,212 200,256 212,213" fill="#fef3c7" />
      <polygon points="196,246 200,256 204,246" fill="#dc2626" />
      <polygon points="216,216 229,256 242,220" fill="#fef3c7" />
      <polygon points="225,246 229,256 233,246" fill="#dc2626" />

      <polygon points="128,286 141,252 154,289" fill="#f59e0b" />
      <polygon points="160,292 173,254 186,292" fill="#f59e0b" />
      <polygon points="184,292 197,254 210,292" fill="#f59e0b" />
      <polygon points="212,288 223,252 234,284" fill="#f59e0b" />

      {/* Key Shoulder & Serrated Blade Shaft */}
      <rect x="148" y="294" width="64" height="130" rx="6" fill="url(#brassJumpscare)" stroke="#2b1604" strokeWidth="6" />
      <rect x="172" y="300" width="16" height="114" fill="#3a1d04" />
      <rect x="212" y="320" width="38" height="24" fill="#d97706" stroke="#2b1604" strokeWidth="4" />
      <rect x="212" y="360" width="48" height="26" fill="#d97706" stroke="#2b1604" strokeWidth="4" />
      <rect x="116" y="338" width="32" height="22" fill="#d97706" stroke="#2b1604" strokeWidth="4" />
    </svg>
  );
}
