import React, { useState } from 'react';
import { clampMascotScale, MascotOutfit } from './mascotEngine';
import styles from './MascotWindow.module.css';

export type MascotMood =
  | 'idle'
  | 'walking'
  | 'grabbed'
  | 'falling'
  | 'dizzy'
  | 'petted'
  | 'excited'
  | 'celebrating'
  | 'painting'
  | 'climbing'
  | 'privacy'
  | 'coffee'
  | 'music'
  | 'reading'
  | 'juggling'
  | 'sleeping'
  | 'focus_cheer';

export interface DaliMascotCharacterProps {
  mood: MascotMood;
  facing: 1 | -1;
  squash: { sx: number; sy: number };
  tiltDeg: number;
  isBlinking: boolean;
  isAirborne: boolean;
  artworkIndex: number;
  scale?: number;
  outfit?: MascotOutfit;
  ropeSnapped?: boolean;
  onRopeCut?: () => void;
}

const MiniEaselCanvas: React.FC<{ artworkIndex: number }> = ({ artworkIndex }) => {
  const art = artworkIndex % 4;
  return (
    <g className={styles.easelEnter}>
      <line x1="168" y1="190" x2="155" y2="249" stroke="#8C5324" strokeWidth="4" strokeLinecap="round" />
      <line x1="178" y1="190" x2="191" y2="249" stroke="#8C5324" strokeWidth="4" strokeLinecap="round" />
      <line x1="173" y1="188" x2="174" y2="245" stroke="#6E3F18" strokeWidth="3" strokeLinecap="round" />
      <rect x="149" y="228" width="48" height="4.5" rx="2" fill="#A6652E" stroke="#6E3F18" strokeWidth="1" />
      <rect x="151" y="190" width="44" height="38" rx="3.5" fill="#FFFBF2" stroke="#C48B52" strokeWidth="2.5" />

      {art === 0 && (
        <g>
          <rect x="153" y="192" width="40" height="34" rx="2" fill="#E0F2FE" />
          <path d="M153 216 Q173 210 193 217 L193 226 L153 226 Z" fill="#FDBA74" />
          <path
            d="M163 204 C163 196, 183 196, 183 204 C183 212, 179 221, 171 221 C165 221, 163 213, 163 204 Z"
            fill="#FFFFFF"
            stroke="#334155"
            strokeWidth="1.8"
            className={styles.artStroke1}
          />
          <path d="M173 205 L173 200 M173 205 L178 208" stroke="#EA580C" strokeWidth="1.8" strokeLinecap="round" className={styles.artStroke2} />
        </g>
      )}
      {art === 1 && (
        <g>
          <rect x="153" y="192" width="40" height="34" rx="2" fill="#FEF3C7" />
          <circle cx="173" cy="205" r="8" fill="#FB923C" className={styles.artStroke1} />
          <path d="M153 215 Q165 207 176 214 T193 213" fill="none" stroke="#EA580C" strokeWidth="2.4" className={styles.artStroke2} />
          <path d="M153 221 Q170 217 193 221" fill="none" stroke="#7C2D12" strokeWidth="2" className={styles.artStroke3} />
        </g>
      )}
      {art === 2 && (
        <g>
          <rect x="153" y="192" width="40" height="34" rx="2" fill="#1E3A8A" />
          <path
            d="M156 205 C162 197, 172 198, 174 205 C176 211, 185 211, 190 202"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2.2"
            strokeLinecap="round"
            className={styles.artStroke1}
          />
          <circle cx="184" cy="198" r="3.4" fill="#FDE047" className={styles.artStroke2} />
          <circle cx="161" cy="198" r="2" fill="#FEF08A" />
          <path d="M153 226 L162 214 L170 226 Z" fill="#0F172A" />
        </g>
      )}
      {art === 3 && (
        <g>
          <rect x="153" y="192" width="40" height="34" rx="2" fill="#FFF7ED" />
          <circle cx="173" cy="211" r="9.5" fill="#FB923C" className={styles.artStroke1} />
          <ellipse cx="171" cy="202" rx="8.5" ry="3.2" fill="#1E293B" transform="rotate(-10 171 202)" className={styles.artStroke2} />
          <path d="M162 213 Q168 215 173 212 Q178 215 184 213" fill="none" stroke="#1C1917" strokeWidth="1.6" strokeLinecap="round" className={styles.artStroke3} />
        </g>
      )}

      <circle cx="157" cy="226.5" r="2.2" fill="#EF4444" />
      <circle cx="163" cy="226.5" r="2.2" fill="#3B82F6" />
      <circle cx="169" cy="226.5" r="2.2" fill="#FACC15" />
    </g>
  );
};

const OutfitNeckwear: React.FC<{ outfit: MascotOutfit }> = ({ outfit }) => {
  switch (outfit) {
    case 'artist':
      return (
        <g>
          {/* Chic red French artist scarf */}
          <path d="M84 233 Q110 241 136 233 Q133 241 110 243 Q87 241 84 233 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.2" />
          <path d="M122 237 L131 247 L123 248 L117 239 Z" fill="#EF4444" stroke="#7F1D1D" strokeWidth="1.1" strokeLinejoin="round" />
        </g>
      );
    case 'explorer':
      return (
        <g>
          {/* Green explorer neckerchief */}
          <path d="M85 233 Q110 242 135 233 L110 247 Z" fill="#15803D" stroke="#14532D" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="110" cy="239" r="2.6" fill="#FBBF24" stroke="#92400E" strokeWidth="1" />
        </g>
      );
    case 'wizard':
      return (
        <g>
          {/* Starry wizard cape collar */}
          <path d="M80 231 Q110 243 140 231 L136 242 Q110 250 84 242 Z" fill="#1E1B4B" stroke="#F59E0B" strokeWidth="1.3" />
          <circle cx="110" cy="239" r="3" fill="#FACC15" stroke="#92400E" strokeWidth="1" />
        </g>
      );
    case 'chef':
      return (
        <g>
          {/* Red chef kerchief knot */}
          <path d="M86 233 Q110 240 134 233 L130 240 Q110 244 90 240 Z" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.1" />
          <path d="M104 237 L116 237 L110 245 Z" fill="#E11D48" />
        </g>
      );
    case 'gentleman':
      return (
        <g>
          {/* Crisp burgundy bowtie */}
          <path d="M100 235 L110 239 L100 243 Z" fill="#9F1239" stroke="#4C0519" strokeWidth="1.1" strokeLinejoin="round" />
          <path d="M120 235 L110 239 L120 243 Z" fill="#9F1239" stroke="#4C0519" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="110" cy="239" r="2.4" fill="#E11D48" stroke="#4C0519" strokeWidth="1" />
        </g>
      );
    case 'cyber':
      return (
        <g>
          {/* Neon tech collar */}
          <path d="M84 233 Q110 241 136 233" fill="none" stroke="#0F172A" strokeWidth="4.6" strokeLinecap="round" />
          <path d="M88 234.2 Q110 240.5 132 234.2" fill="none" stroke="#22D3EE" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      );
  }
};

const OutfitHeadwear: React.FC<{ outfit: MascotOutfit; mood: MascotMood }> = ({ outfit, mood }) => {
  if (mood === 'music') {
    return (
      <g>
        {/* Sleek over-ear studio headphones */}
        <path d="M71 198 C71 158, 149 158, 149 198" fill="none" stroke="#1E293B" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M74 195 C75 162, 145 162, 146 195" fill="none" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="64" y="191" width="11" height="22" rx="5.5" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.6" />
        <rect x="145" y="191" width="11" height="22" rx="5.5" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.6" />
      </g>
    );
  }

  if (mood === 'focus_cheer') {
    return (
      <g>
        {/* Determined focus headband */}
        <path d="M75 186 Q110 179 145 186 L144 194 Q110 187 76 194 Z" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.5" />
        <circle cx="110" cy="186.5" r="4.2" fill="#EA580C" />
        <circle cx="110" cy="186.5" r="1.7" fill="#FEF08A" />
        {/* Trailing ribbon ends */}
        <path d="M144 189 L157 184 L154 193 Z" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.2" />
      </g>
    );
  }

  switch (outfit) {
    case 'artist':
      return (
        <g transform="rotate(-10 104 170)">
          <path d="M101 152 Q102 145 106 146" stroke="#1E2330" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path
            d="M72 170 C71 156, 88 149, 106 150 C124 151, 134 160, 130 170 C121 174, 82 175, 72 170 Z"
            fill="url(#daliBeretGrad)"
            stroke="#0F172A"
            strokeWidth="1.8"
          />
          <path d="M78 171 Q102 176 126 170" stroke="#334155" strokeWidth="3.1" strokeLinecap="round" fill="none" />
          <path d="M84 158 Q100 153 116 156" stroke="rgba(255,255,255,0.18)" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'explorer':
      return (
        <g transform="rotate(-7 108 171)">
          {/* Adventurer explorer hat */}
          <ellipse cx="106" cy="171" rx="37" ry="7.5" fill="#C69C6D" stroke="#78441B" strokeWidth="1.8" />
          <path d="M82 170 C83 151, 96 146, 106 146 C116 146, 129 151, 130 170 Z" fill="#D9B382" stroke="#78441B" strokeWidth="1.8" />
          <path d="M82 165 Q106 170 130 165" stroke="#5C3A21" strokeWidth="4.2" fill="none" />
          <rect x="103" y="163" width="6" height="5" rx="1" fill="#FBBF24" stroke="#78441B" strokeWidth="1" />
        </g>
      );
    case 'wizard':
      return (
        <g transform="rotate(-8 108 171)">
          {/* Pointed starry wizard hat */}
          <ellipse cx="107" cy="171" rx="38" ry="8" fill="#1E1B4B" stroke="#0F172A" strokeWidth="1.8" />
          <path
            d="M84 170 L102 128 C105 123, 113 124, 117 132 L130 170 Z"
            fill="url(#daliWizardGrad)"
            stroke="#0F172A"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M84 166 Q107 171 130 166" stroke="#F59E0B" strokeWidth="3.5" fill="none" />
          <text x="97" y="154" fontSize="11" fill="#FDE047">★</text>
          <text x="112" y="145" fontSize="8" fill="#FDE047">✦</text>
        </g>
      );
    case 'chef':
      return (
        <g transform="rotate(-5 107 170)">
          {/* Fluffy white chef toque */}
          <path
            d="M84 169 C75 162, 76 147, 89 147 C92 138, 105 136, 111 143 C119 138, 131 144, 129 154 C136 157, 134 166, 126 169 Z"
            fill="#FFFFFF"
            stroke="#94A3B8"
            strokeWidth="1.8"
          />
          <rect x="84" y="164" width="44" height="9" rx="3" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.6" />
          <path d="M96 152 L97 163 M108 149 L108 163 M119 153 L118 163" stroke="#E2E8F0" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'gentleman':
      return (
        <g transform="rotate(-7 107 170)">
          {/* Sleek top hat */}
          <ellipse cx="107" cy="171" rx="34" ry="6.5" fill="#18181B" stroke="#09090B" strokeWidth="1.6" />
          <path d="M87 170 L90 139 L124 139 L127 170 Z" fill="#27272A" stroke="#09090B" strokeWidth="1.8" strokeLinejoin="round" />
          <ellipse cx="107" cy="139" rx="17" ry="3.2" fill="#3F3F46" stroke="#09090B" strokeWidth="1.4" />
          <path d="M87.5 163 Q107 167 126.5 163" stroke="#BE123C" strokeWidth="4.6" fill="none" />
        </g>
      );
    case 'cyber':
      return (
        <g>
          {/* Futuristic neon visor + ear nodes */}
          <path d="M77 195 Q110 187 143 195 L140 206 Q110 201 80 206 Z" fill="rgba(6, 182, 212, 0.32)" stroke="#22D3EE" strokeWidth="2.1" />
          <path d="M85 196 L101 194" stroke="#ECFEFF" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          <circle cx="71" cy="200" r="4.5" fill="#0F172A" stroke="#E879F9" strokeWidth="1.8" />
          <circle cx="149" cy="200" r="4.5" fill="#0F172A" stroke="#22D3EE" strokeWidth="1.8" />
        </g>
      );
  }
};

export const DaliMascotCharacter: React.FC<DaliMascotCharacterProps> = ({
  mood,
  facing,
  squash,
  tiltDeg,
  isBlinking,
  isAirborne,
  artworkIndex,
  scale = 0.85,
  outfit = 'artist',
  ropeSnapped = false,
  onRopeCut,
}) => {
  const [ropeHovered, setRopeHovered] = useState(false);

  const safeScale = clampMascotScale(scale);
  const isPainting = mood === 'painting';
  const isGrabbed = mood === 'grabbed';
  const isFalling = mood === 'falling';
  const isCelebrating = mood === 'celebrating';
  const isExcited = mood === 'excited';
  const isPetted = mood === 'petted';
  const isDizzy = mood === 'dizzy';
  const isWalking = mood === 'walking';
  const isClimbing = mood === 'climbing';
  const isPrivacy = mood === 'privacy';
  const isCoffee = mood === 'coffee';
  const isMusic = mood === 'music';
  const isReading = mood === 'reading';
  const isJuggling = mood === 'juggling';
  const isSleeping = mood === 'sleeping';
  const isFocus = mood === 'focus_cheer';

  const sceneShiftX = isPainting ? -24 : 0;
  const charFlip = isPainting || isClimbing || isCoffee || isReading ? 1 : facing;

  const bodyAnimClass = isWalking
    ? styles.bodyWalking
    : isExcited
      ? styles.bodyExcited
      : isCelebrating
        ? styles.bodyCelebrating
        : isPetted
          ? styles.bodyPetted
          : isSleeping
            ? styles.bodySleeping
            : isMusic
              ? styles.bodyMusic
              : isClimbing
                ? styles.bodyClimbing
                : isDizzy
                  ? styles.bodyDizzy
                  : isGrabbed || isFalling
                    ? ''
                    : styles.bodyIdle;

  const shadowScale = isAirborne || isClimbing ? 0 : isCelebrating ? 0.72 : isExcited ? 0.82 : 1;
  const shadowOpacity = isAirborne || isClimbing ? 0 : 0.28;

  // Super cute redesigned glossy Pixar-chibi eyes (NO mouse tracking!)
  const renderEyes = () => {
    if (isPrivacy) {
      // Eyes covered by cute raised hands (rendered above cheeks)
      return null;
    }

    if (isPetted || isCelebrating || isCoffee) {
      return (
        <g stroke="#23140C" strokeWidth="3.1" strokeLinecap="round" fill="none">
          <path d="M90 202 Q96.5 193.5 103 202" />
          <path d="M117 202 Q123.5 193.5 130 202" />
        </g>
      );
    }

    if (isSleeping) {
      return (
        <g stroke="#23140C" strokeWidth="2.8" strokeLinecap="round" fill="none">
          <path d="M90 201 Q96.5 206.5 103 201" />
          <path d="M117 201 Q123.5 206.5 130 201" />
        </g>
      );
    }

    if (isDizzy) {
      return (
        <g stroke="#23140C" strokeWidth="2.3" strokeLinecap="round" fill="none">
          <path d="M96.5 200 m-5 0 a5 5 0 1 0 10 0 a3.3 3.3 0 1 0 -6.6 0 a1.6 1.6 0 1 0 3.2 0" />
          <path d="M123.5 200 m-5 0 a5 5 0 1 0 10 0 a3.3 3.3 0 1 0 -6.6 0 a1.6 1.6 0 1 0 3.2 0" />
        </g>
      );
    }

    if (isBlinking && !isGrabbed && !isFalling && !isExcited) {
      return (
        <g stroke="#23140C" strokeWidth="2.9" strokeLinecap="round" fill="none">
          <path d="M90.5 201 Q96.5 203.8 102.5 201" />
          <path d="M117.5 201 Q123.5 203.8 129.5 201" />
        </g>
      );
    }

    const eyeRx = isGrabbed || isFalling ? 6.1 : 5.4;
    const eyeRy = isGrabbed || isFalling ? 7.3 : isReading ? 5.6 : 6.6;
    const gazeShiftY = isReading ? 1.5 : isJuggling ? -1.4 : isClimbing ? -1.2 : 0;

    return (
      <g>
        {/* Expressive eyebrows */}
        {isClimbing || isFocus ? (
          <g stroke="#431407" strokeWidth="2.1" strokeLinecap="round" fill="none">
            <path d="M90 190 L102 193" />
            <path d="M130 190 L118 193" />
          </g>
        ) : isGrabbed || isFalling ? (
          <g stroke="#431407" strokeWidth="2" strokeLinecap="round" fill="none">
            <path d="M90 189 Q96 185 102 189" />
            <path d="M118 189 Q124 185 130 189" />
          </g>
        ) : (
          <g stroke="#5C240B" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.72">
            <path d="M91 190.5 Q96.5 188 102 190.5" />
            <path d="M118 190.5 Q123.5 188 129 190.5" />
          </g>
        )}

        {/* Left glossy dark chibi eye */}
        <ellipse cx="96.5" cy={200 + gazeShiftY} rx={eyeRx} ry={eyeRy} fill="url(#daliEyeGrad)" />
        {/* Warm amber lower iris crescent */}
        <path
          d={`M92.8 ${203.2 + gazeShiftY} Q96.5 ${206.4 + gazeShiftY} 100.2 ${203.2 + gazeShiftY}`}
          fill="none"
          stroke="#D97706"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.72"
        />

        {/* Right glossy dark chibi eye */}
        <ellipse cx="123.5" cy={200 + gazeShiftY} rx={eyeRx} ry={eyeRy} fill="url(#daliEyeGrad)" />
        <path
          d={`M119.8 ${203.2 + gazeShiftY} Q123.5 ${206.4 + gazeShiftY} 127.2 ${203.2 + gazeShiftY}`}
          fill="none"
          stroke="#D97706"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.72"
        />

        {/* Crisp upper lash highlight */}
        <path d="M90.5 196.5 Q96.5 192.2 102.5 196.5" fill="none" stroke="#180C06" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M117.5 196.5 Q123.5 192.2 129.5 196.5" fill="none" stroke="#180C06" strokeWidth="1.9" strokeLinecap="round" />

        {/* Catchlights / Sparkles */}
        {isExcited ? (
          <>
            <path d="M96.5 195.8 L97.6 198.6 L100.4 199.7 L97.6 200.8 L96.5 203.6 L95.4 200.8 L92.6 199.7 L95.4 198.6 Z" fill="#FEF08A" />
            <path d="M123.5 195.8 L124.6 198.6 L127.4 199.7 L124.6 200.8 L123.5 203.6 L122.4 200.8 L119.6 199.7 L122.4 198.6 Z" fill="#FEF08A" />
          </>
        ) : (
          <>
            <circle cx="94.4" cy={197.6 + gazeShiftY} r="2.1" fill="#FFFFFF" />
            <circle cx="98.6" cy={202.2 + gazeShiftY} r="0.95" fill="rgba(255,255,255,0.88)" />
            <circle cx="121.4" cy={197.6 + gazeShiftY} r="2.1" fill="#FFFFFF" />
            <circle cx="125.6" cy={202.2 + gazeShiftY} r="0.95" fill="rgba(255,255,255,0.88)" />
          </>
        )}

        {/* Gentleman monocle on right eye */}
        {outfit === 'gentleman' && !isSleeping && !isDizzy && (
          <g>
            <circle cx="123.5" cy={200 + gazeShiftY} r="8.2" fill="rgba(254, 249, 195, 0.14)" stroke="#F59E0B" strokeWidth="1.6" />
            <path d="M131.5 204 Q137 216 134 228" fill="none" stroke="#F59E0B" strokeWidth="1.1" strokeDasharray="2 1.5" />
          </g>
        )}
      </g>
    );
  };

  const renderMouth = () => {
    if (isGrabbed || isFalling) {
      return <ellipse cx="110" cy="221" rx="4.2" ry="5.1" fill="#7C2D12" stroke="#1E1B18" strokeWidth="1.4" />;
    }
    if (isSleeping) {
      return <ellipse cx="110" cy="221" rx="2.8" ry="3.2" fill="#9A3412" stroke="#1E1B18" strokeWidth="1.2" />;
    }
    if (isCelebrating || isExcited || isPetted || isMusic || isFocus) {
      return (
        <path
          d="M103.5 219 Q110 226.5 116.5 219 Z"
          fill="#991B1B"
          stroke="#1E1B18"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      );
    }
    if (isDizzy) {
      return (
        <path
          d="M104 221 Q107 218.5 110 221 Q113 223.5 116 221"
          fill="none"
          stroke="#1E1B18"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M105.5 219.5 Q110 223.2 114.5 219.5"
        fill="none"
        stroke="#2D1B0E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    );
  };

  const handleRopeClick = (e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
    setRopeHovered(false);
    onRopeCut?.();
  };

  return (
    <svg
      viewBox="0 0 220 270"
      className={`${styles.characterSvg} ${isGrabbed ? styles.characterSvgGrabbed : ''}`}
      aria-label="Dali Mandalina Maskotu"
    >
      <defs>
        <radialGradient id="daliTangerineGrad" cx="35%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#FFE07D" />
          <stop offset="30%" stopColor="#FFA426" />
          <stop offset="74%" stopColor="#F06A0A" />
          <stop offset="100%" stopColor="#C43E06" />
        </radialGradient>

        <radialGradient id="daliEyeGrad" cx="42%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#3F2110" />
          <stop offset="65%" stopColor="#1B0E07" />
          <stop offset="100%" stopColor="#0E0704" />
        </radialGradient>

        <linearGradient id="daliBeretGrad" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#3B4256" />
          <stop offset="55%" stopColor="#1E2330" />
          <stop offset="100%" stopColor="#11141C" />
        </linearGradient>

        <linearGradient id="daliWizardGrad" x1="20%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="55%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        {/* Realistic botanical citrus leaf two-plane gradients */}
        <linearGradient id="daliLeafTop" x1="0%" y1="15%" x2="100%" y2="85%">
          <stop offset="0%" stopColor="#86EFAC" />
          <stop offset="45%" stopColor="#34C759" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="daliLeafBottom" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22A84B" />
          <stop offset="100%" stopColor="#14532D" />
        </linearGradient>

        <radialGradient id="daliCheekGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF5A7E" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#FF5A7E" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* === INTERACTIVE CLIMBING ROPE (extends straight up to y=0, clickable to cut!) === */}
      {isClimbing && !ropeSnapped && (
        <g>
          {/* Braided hemp climbing rope */}
          <line x1="110" y1="0" x2="110" y2="196" stroke="#854D0E" strokeWidth="7.5" strokeLinecap="round" />
          <line
            x1="110"
            y1="2"
            x2="110"
            y2="194"
            stroke="#D97706"
            strokeWidth="4.6"
            strokeDasharray="6 5"
            strokeLinecap="round"
          />
          <line
            x1="109"
            y1="4"
            x2="109"
            y2="194"
            stroke="#FDE68A"
            strokeWidth="1.4"
            strokeDasharray="4 7"
            strokeLinecap="round"
            opacity="0.85"
          />

          {/* Visual cut target hint on hover */}
          {ropeHovered && (
            <g className={styles.ropeCutHint}>
              <line x1="88" y1="78" x2="132" y2="78" stroke="#EF4444" strokeWidth="2.4" strokeDasharray="4 3" />
              <rect x="122" y="65" width="44" height="20" rx="10" fill="rgba(239, 68, 68, 0.94)" />
              <text x="144" y="79" textAnchor="middle" fontSize="10" fontWeight="700" fill="#FFFFFF">
                ✂️ Kes!
              </text>
            </g>
          )}

          {/* Generous invisible hit zone over the rope so mouse can easily click or swipe-cut */}
          <rect
            x="84"
            y="0"
            width="52"
            height="148"
            fill="transparent"
            className={styles.ropeHitZone}
            onMouseEnter={() => setRopeHovered(true)}
            onMouseLeave={() => setRopeHovered(false)}
            onPointerDown={handleRopeClick}
            onClick={handleRopeClick}
          >
            <title>İpi kesmek için tıkla! ✂️</title>
          </rect>
        </g>
      )}

      {/* Brief snapped rope recoil effect */}
      {ropeSnapped && (
        <g>
          <path d="M110 0 Q104 38 114 66" fill="none" stroke="#B45309" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M108 66 L102 74 M114 66 L120 73 M111 66 L112 76" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
          <text x="126" y="76" fontSize="16">✂️</text>
        </g>
      )}

      {/* === SCALED CHARACTER SCENE (bottom-anchored at 110, 246 so feet stay on taskbar!) === */}
      <g transform={`translate(110, 246) scale(${safeScale.toFixed(3)}) translate(-110, -246)`}>
        {/* Grounded shadow */}
        {shadowOpacity > 0 && (
          <ellipse
            cx={110 + sceneShiftX}
            cy="249"
            rx={33 * shadowScale}
            ry={6.5 * shadowScale}
            fill={`rgba(15, 23, 42, ${shadowOpacity})`}
          />
        )}

        {/* Painting Easel */}
        {isPainting && <MiniEaselCanvas artworkIndex={artworkIndex} />}

        {/* Main Character Transform Group */}
        <g
          transform={`translate(${110 + sceneShiftX}, 236) rotate(${tiltDeg.toFixed(1)}) scale(${(squash.sx * charFlip).toFixed(3)}, ${squash.sy.toFixed(3)}) translate(-110, -236)`}
        >
          <g className={bodyAnimClass}>
            {/* Mini Shovel strapped on back when climbing! */}
            {isClimbing && (
              <g transform="rotate(-24 110 206)">
                {/* Wooden shovel shaft */}
                <line x1="78" y1="168" x2="128" y2="232" stroke="#92400E" strokeWidth="4.6" strokeLinecap="round" />
                {/* Shovel D-handle */}
                <path d="M72 162 L84 172" stroke="#78350F" strokeWidth="4" strokeLinecap="round" />
                {/* Metal spade blade */}
                <path
                  d="M122 224 L138 230 L134 244 Q126 248 119 240 Z"
                  fill="#94A3B8"
                  stroke="#334155"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* Tiny Legs & Boots */}
            <g className={isWalking ? styles.legLeftWalk : isGrabbed || isFalling || isClimbing ? styles.legDangleL : ''}>
              <path d="M99 231 L97 242" stroke="#2B1D16" strokeWidth="4.5" strokeLinecap="round" />
              <ellipse cx="99.5" cy="244.5" rx="6.8" ry="3.8" fill="#1F1917" />
            </g>
            <g className={isWalking ? styles.legRightWalk : isGrabbed || isFalling || isClimbing ? styles.legDangleR : ''}>
              <path d="M121 231 L123 242" stroke="#2B1D16" strokeWidth="4.5" strokeLinecap="round" />
              <ellipse cx="124" cy="244.5" rx="6.8" ry="3.8" fill="#1F1917" />
            </g>

            {/* Left Arm */}
            {isPainting ? (
              <g>
                <path d="M78 212 Q66 214 67 205" fill="none" stroke="#2B1D16" strokeWidth="4.2" strokeLinecap="round" />
                <ellipse cx="62" cy="205" rx="11.5" ry="8" transform="rotate(-14 62 205)" fill="#D49B63" stroke="#78441B" strokeWidth="1.5" />
                <circle cx="58" cy="202.5" r="2.1" fill="#EF4444" />
                <circle cx="63.5" cy="201" r="2.1" fill="#FACC15" />
                <circle cx="67.5" cy="204.5" r="2.1" fill="#3B82F6" />
                <circle cx="59" cy="207.5" r="1.9" fill="#22C55E" />
                <circle cx="65" cy="208.5" r="2.1" fill="#FFF7ED" />
              </g>
            ) : isClimbing ? (
              /* Left hand gripping the vertical rope overhead */
              <g>
                <path d="M79 208 Q86 184 107 177" fill="none" stroke="#2B1D16" strokeWidth="4.4" strokeLinecap="round" />
                <circle cx="108" cy="177" r="4.2" fill="#2B1D16" />
              </g>
            ) : isPrivacy ? null : (
              <g className={isCelebrating || isExcited || isFalling || isFocus ? styles.armWaveL : ''}>
                <path
                  d={
                    isGrabbed || isFalling || isCelebrating || isExcited || isFocus
                      ? 'M78 208 Q65 196 68 187'
                      : isJuggling
                        ? 'M78 210 Q66 202 70 194'
                        : 'M77 211 Q68 217 71 224'
                  }
                  fill="none"
                  stroke="#2B1D16"
                  strokeWidth="4.3"
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Right Arm */}
            {isPainting ? (
              <g className={styles.paintBrushArm}>
                <path d="M141 211 Q153 209 158 203" fill="none" stroke="#2B1D16" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="153" y1="209" x2="175" y2="196" stroke="#A6652E" strokeWidth="3.2" strokeLinecap="round" />
                <line x1="172" y1="198" x2="176" y2="195.5" stroke="#CBD5E1" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M176 195.5 Q182 192 181 196.5 Q179 198.5 176 195.5 Z" fill="#FB923C" />
              </g>
            ) : isClimbing ? (
              /* Right hand swinging climbing pickaxe (kazma!) */
              <g className={styles.pickaxeSwing}>
                <path d="M140 208 Q151 200 154 191" fill="none" stroke="#2B1D16" strokeWidth="4.4" strokeLinecap="round" />
                {/* Pickaxe wooden handle */}
                <line x1="149" y1="203" x2="164" y2="173" stroke="#92400E" strokeWidth="3.8" strokeLinecap="round" />
                {/* Curved steel pickaxe head */}
                <path
                  d="M150 174 Q163 166 177 177 Q165 173 151 177 Z"
                  fill="#94A3B8"
                  stroke="#1E293B"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </g>
            ) : isCoffee ? (
              /* Holding steaming porcelain espresso cup */
              <g>
                <path d="M141 212 Q153 213 156 206" fill="none" stroke="#2B1D16" strokeWidth="4.2" strokeLinecap="round" />
                <ellipse cx="160" cy="213" rx="9" ry="2.6" fill="#FB923C" stroke="#9A3412" strokeWidth="1" />
                <path d="M153 200 L167 200 L165 212 Q160 214 155 212 Z" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
                <path d="M167 202 Q171 202 171 206 Q171 209 166 209" fill="none" stroke="#475569" strokeWidth="1.5" />
                {/* Rising coffee steam */}
                <path d="M157 197 Q155 191 159 187" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="1.7" strokeLinecap="round" className={styles.coffeeSteam1} />
                <path d="M163 196 Q165 190 161 186" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.6" strokeLinecap="round" className={styles.coffeeSteam2} />
              </g>
            ) : isPrivacy ? null : (
              <g className={isCelebrating || isExcited || isFalling || isFocus ? styles.armWaveR : ''}>
                <path
                  d={
                    isGrabbed || isFalling || isCelebrating || isExcited || isFocus
                      ? 'M142 208 Q155 196 152 187'
                      : isJuggling
                        ? 'M142 210 Q154 202 150 194'
                        : 'M143 211 Q152 217 149 224'
                  }
                  fill="none"
                  stroke="#2B1D16"
                  strokeWidth="4.3"
                  strokeLinecap="round"
                />
              </g>
            )}

            {/* Juicy Tangerine Body */}
            <path
              d="M110 168 C133 168, 148 182, 148 203 C148 224, 133 237, 110 237 C87 237, 72 224, 72 203 C72 182, 87 168, 110 168 Z"
              fill="url(#daliTangerineGrad)"
              stroke="#9A3412"
              strokeWidth="2.2"
            />

            {/* Glossy Specular Highlight & Subtle Citrus Pores */}
            <ellipse cx="91" cy="184" rx="10.5" ry="5" transform="rotate(-28 91 184)" fill="rgba(255, 253, 238, 0.44)" />
            <circle cx="82" cy="194" r="2.2" fill="rgba(255, 253, 238, 0.36)" />
            <circle cx="137" cy="213" r="1.2" fill="rgba(154, 52, 18, 0.22)" />
            <circle cx="133" cy="220" r="1.0" fill="rgba(154, 52, 18, 0.2)" />
            <circle cx="85" cy="217" r="1.1" fill="rgba(154, 52, 18, 0.2)" />

            {/* Outfit Neckwear (scarf / bowtie / cape / cyber collar) */}
            <OutfitNeckwear outfit={outfit} />

            {/* Rosy Cheeks */}
            <ellipse
              cx="86"
              cy="211"
              rx={isPetted || isCelebrating || isPrivacy ? 9.5 : 7.2}
              ry={isPetted || isCelebrating || isPrivacy ? 5.6 : 4.2}
              fill="url(#daliCheekGrad)"
            />
            <ellipse
              cx="134"
              cy="211"
              rx={isPetted || isCelebrating || isPrivacy ? 9.5 : 7.2}
              ry={isPetted || isCelebrating || isPrivacy ? 5.6 : 4.2}
              fill="url(#daliCheekGrad)"
            />

            {/* Redesigned Expressive Eyes */}
            {renderEyes()}

            {/* Mouth */}
            {renderMouth()}

            {/* === ICONIC SALVADOR DALÍ MUSTACHE: Thicker inner body + razor-sharp upturned outer tips === */}
            <g className={isCelebrating || isExcited || isPetted ? styles.mustacheJoy : styles.mustacheTwitch}>
              {/* Left wing: plush thick inner body tapering into razor-sharp upturned tip */}
              <path
                d="M110 214.2
                   C104 217.2, 93.5 217.5, 85 214.5
                   C78.5 212.2, 72.5 207.5, 67.5 198.2
                   C71.5 204.2, 77.5 207.2, 84.5 207.8
                   C93 208.5, 102 206.5, 110 210.2 Z"
                fill="#171412"
              />
              {/* Right wing: plush thick inner body tapering into razor-sharp upturned tip */}
              <path
                d="M110 214.2
                   C116 217.2, 126.5 217.5, 135 214.5
                   C141.5 212.2, 147.5 207.5, 152.5 198.2
                   C148.5 204.2, 142.5 207.2, 135.5 207.8
                   C127 208.5, 118 206.5, 110 210.2 Z"
                fill="#171412"
              />
              {/* Silk sheen along the thick center ridge */}
              <path
                d="M97 211.2 Q110 209.2 123 211.2"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
                fill="none"
                strokeLinecap="round"
              />
            </g>

            {/* Privacy mode: both hands covering eyes! 🙈 */}
            {isPrivacy && (
              <g>
                <path d="M77 212 Q78 197 95 199" fill="none" stroke="#2B1D16" strokeWidth="6.2" strokeLinecap="round" />
                <ellipse cx="96" cy="200" rx="8.8" ry="7.4" fill="#2B1D16" stroke="#18120E" strokeWidth="1.2" />
                <path d="M92 195 L93 204 M96.5 194 L97 205 M101 195 L100.5 204" stroke="#4A3528" strokeWidth="1.1" strokeLinecap="round" />

                <path d="M143 212 Q142 197 125 199" fill="none" stroke="#2B1D16" strokeWidth="6.2" strokeLinecap="round" />
                <ellipse cx="124" cy="200" rx="8.8" ry="7.4" fill="#2B1D16" stroke="#18120E" strokeWidth="1.2" />
                <path d="M119 195 L119.5 204 M123.5 194 L123 205 M128 195 L127 204" stroke="#4A3528" strokeWidth="1.1" strokeLinecap="round" />
              </g>
            )}

            {/* Open Book prop when reading */}
            {isReading && (
              <g>
                <path d="M92 223 L110 227 L128 223 L126 239 L110 242 L94 239 Z" fill="#FFFBEB" stroke="#92400E" strokeWidth="1.6" strokeLinejoin="round" />
                <line x1="110" y1="227" x2="110" y2="242" stroke="#B45309" strokeWidth="1.4" />
                <path d="M96 229 L106 231 M96 233 L106 235 M114 231 L124 229 M114 235 L124 233" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" />
              </g>
            )}

            {/* === REALISTIC BOTANICAL GREEN CITRUS LEAF === */}
            <g className={styles.leafBob}>
              {/* Calyx dimple & woody stem */}
              <ellipse cx="117" cy="171" rx="4.2" ry="1.8" fill="#4D7C0F" />
              <path d="M117 171 Q121 162 124 157" stroke="#4D7C0F" strokeWidth="2.9" strokeLinecap="round" fill="none" />
              <path d="M117.5 170.5 Q121 162 123.5 157.5" stroke="#84CC16" strokeWidth="1" strokeLinecap="round" fill="none" opacity="0.7" />
              {/* Lower shaded half of leaf blade */}
              <path
                d="M122 164 C131 153, 145 151, 152 159 C146 168, 132 173, 122 164 Z"
                fill="url(#daliLeafBottom)"
                stroke="#14532D"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              {/* Upper sunlit half of leaf blade (creates natural 3D fold along midrib!) */}
              <path
                d="M122 164 C130 152, 144 150, 152 159 C142 159, 131 161, 122 164 Z"
                fill="url(#daliLeafTop)"
              />
              {/* Midrib & fine lateral botanical veins */}
              <path d="M123 163.5 Q136 159.5 149.5 159" stroke="#DCFCE7" strokeWidth="1.25" fill="none" strokeLinecap="round" />
              <path d="M129 162 Q132 158 135 156.5" stroke="#BBF7D0" strokeWidth="0.85" fill="none" strokeLinecap="round" opacity="0.85" />
              <path d="M135 160.5 Q138 157 142 156" stroke="#BBF7D0" strokeWidth="0.85" fill="none" strokeLinecap="round" opacity="0.85" />
              <path d="M131 162.5 Q135 165.5 138 166.5" stroke="#86EFAC" strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.7" />
              <path d="M138 161 Q142 163.5 144 164.5" stroke="#86EFAC" strokeWidth="0.8" fill="none" strokeLinecap="round" opacity="0.7" />
              {/* Tiny dewdrop sheen */}
              <circle cx="136" cy="157" r="1.2" fill="rgba(255, 255, 255, 0.72)" />
            </g>

            {/* Outfit Headwear (Beret / Explorer / Wizard / Chef / Top Hat / Cyber Visor) */}
            <OutfitHeadwear outfit={outfit} mood={mood} />

            {/* Inflating sleep bubble */}
            {isSleeping && (
              <circle
                cx="114"
                cy="222"
                r="5.2"
                fill="rgba(186, 230, 253, 0.55)"
                stroke="rgba(255, 255, 255, 0.85)"
                strokeWidth="1.1"
                className={styles.sleepBubble}
              />
            )}
          </g>
        </g>

        {/* === PARTICLE & PROP OVERLAYS === */}

        {/* Juggling mini citrus orbs */}
        {isJuggling && (
          <g>
            <circle cx="110" cy="158" r="6.2" fill="#FB923C" stroke="#C2410C" strokeWidth="1.4" className={styles.juggleOrb1} />
            <circle cx="110" cy="158" r="5.6" fill="#FACC15" stroke="#B45309" strokeWidth="1.4" className={styles.juggleOrb2} />
            <circle cx="110" cy="158" r="5.8" fill="#4ADE80" stroke="#15803D" strokeWidth="1.4" className={styles.juggleOrb3} />
          </g>
        )}

        {/* Musical notes */}
        {isMusic && (
          <g>
            <text x="68" y="168" fontSize="15" fontWeight="700" fill="#F472B6" className={styles.noteFloat1}>♪</text>
            <text x="142" y="162" fontSize="16" fontWeight="700" fill="#38BDF8" className={styles.noteFloat2}>♫</text>
            <text x="108" y="144" fontSize="14" fontWeight="700" fill="#FACC15" className={styles.noteFloat3}>♬</text>
          </g>
        )}

        {/* Hearts when petted */}
        {isPetted && (
          <g transform={`translate(${sceneShiftX}, 0)`}>
            <text x="76" y="168" fontSize="15" fill="#FB7185" className={styles.heartFloat1}>♥</text>
            <text x="134" y="162" fontSize="13" fill="#F43F5E" className={styles.heartFloat2}>♥</text>
            <text x="106" y="152" fontSize="17" fill="#FF4D6D" className={styles.heartFloat3}>♥</text>
          </g>
        )}

        {/* Confetti when celebrating */}
        {isCelebrating && (
          <g transform={`translate(${sceneShiftX}, 0)`}>
            <rect x="86" y="164" width="6" height="6" rx="1.5" fill="#FACC15" className={styles.confetti1} />
            <circle cx="132" cy="166" r="3.8" fill="#38BDF8" className={styles.confetti2} />
            <rect x="108" y="152" width="6" height="6" rx="1.5" fill="#FB7185" className={styles.confetti3} />
            <circle cx="95" cy="158" r="3.2" fill="#4ADE80" className={styles.confetti1} />
            <rect x="124" y="158" width="5.5" height="5.5" rx="1.5" fill="#C084FC" className={styles.confetti2} />
          </g>
        )}

        {/* Sparkles when excited or focus cheering */}
        {(isExcited || isFocus) && (
          <g transform={`translate(${sceneShiftX}, 0)`}>
            <path d="M70 166 L72.5 172 L78.5 174.5 L72.5 177 L70 183 L67.5 177 L61.5 174.5 L67.5 172 Z" fill="#FDE047" className={styles.sparkleTwinkle} />
            <path d="M148 160 L150 165 L155 167 L150 169 L148 174 L146 169 L141 167 L146 165 Z" fill="#FDBA74" className={styles.sparkleTwinkle} />
          </g>
        )}

        {/* Dizzy orbiting stars */}
        {isDizzy && (
          <g className={styles.dizzyOrbit}>
            <text x="86" y="154" fontSize="12" fill="#FACC15">✦</text>
            <text x="126" y="152" fontSize="11" fill="#FDE047">★</text>
            <text x="106" y="144" fontSize="10" fill="#FB923C">✦</text>
          </g>
        )}

        {/* Sleepy zZz */}
        {isSleeping && (
          <g>
            <text x="136" y="170" fontSize="13" fontWeight="800" fill="#94A3B8" className={styles.zzzFloat1}>z</text>
            <text x="147" y="158" fontSize="17" fontWeight="800" fill="#CBD5E1" className={styles.zzzFloat2}>Z</text>
          </g>
        )}
      </g>
    </svg>
  );
};
