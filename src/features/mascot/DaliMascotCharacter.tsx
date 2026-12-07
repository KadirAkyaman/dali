import React from 'react';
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
  | 'bored'
  | 'painting';

export interface DaliMascotCharacterProps {
  mood: MascotMood;
  eyeOffset: { dx: number; dy: number };
  facing: 1 | -1;
  squash: { sx: number; sy: number };
  tiltDeg: number;
  isBlinking: boolean;
  isAirborne: boolean;
  artworkIndex: number;
}

const MiniEaselCanvas: React.FC<{ artworkIndex: number }> = ({ artworkIndex }) => {
  const art = artworkIndex % 4;

  return (
    <g className={styles.easelEnter}>
      {/* Easel legs */}
      <line x1="158" y1="108" x2="145" y2="167" stroke="#8C5324" strokeWidth="4" strokeLinecap="round" />
      <line x1="168" y1="108" x2="181" y2="167" stroke="#8C5324" strokeWidth="4" strokeLinecap="round" />
      <line x1="163" y1="106" x2="164" y2="163" stroke="#6E3F18" strokeWidth="3" strokeLinecap="round" />
      {/* Tray */}
      <rect x="139" y="146" width="48" height="4.5" rx="2" fill="#A6652E" stroke="#6E3F18" strokeWidth="1" />
      {/* Canvas frame */}
      <rect
        x="141"
        y="108"
        width="44"
        height="38"
        rx="3.5"
        fill="#FFFBF2"
        stroke="#C48B52"
        strokeWidth="2.5"
      />

      {/* Surreal artwork inside canvas */}
      {art === 0 && (
        <g>
          {/* Surreal Melting Clock */}
          <rect x="143" y="110" width="40" height="34" rx="2" fill="#E0F2FE" />
          <path d="M143 134 Q163 128 183 135 L183 144 L143 144 Z" fill="#FDBA74" />
          <path
            d="M153 122 C153 114, 173 114, 173 122 C173 130, 169 139, 161 139 C155 139, 153 131, 153 122 Z"
            fill="#FFFFFF"
            stroke="#334155"
            strokeWidth="1.8"
            className={styles.artStroke1}
          />
          <path d="M163 123 L163 118 M163 123 L168 126" stroke="#EA580C" strokeWidth="1.8" strokeLinecap="round" className={styles.artStroke2} />
        </g>
      )}

      {art === 1 && (
        <g>
          {/* Surreal Orange Sunset */}
          <rect x="143" y="110" width="40" height="34" rx="2" fill="#FEF3C7" />
          <circle cx="163" cy="123" r="8" fill="#FB923C" className={styles.artStroke1} />
          <path d="M143 133 Q155 125 166 132 T183 131" fill="none" stroke="#EA580C" strokeWidth="2.4" className={styles.artStroke2} />
          <path d="M143 139 Q160 135 183 139" fill="none" stroke="#7C2D12" strokeWidth="2" className={styles.artStroke3} />
        </g>
      )}

      {art === 2 && (
        <g>
          {/* Starry Night Swirl */}
          <rect x="143" y="110" width="40" height="34" rx="2" fill="#1E3A8A" />
          <path
            d="M146 123 C152 115, 162 116, 164 123 C166 129, 175 129, 180 120"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2.2"
            strokeLinecap="round"
            className={styles.artStroke1}
          />
          <circle cx="174" cy="116" r="3.4" fill="#FDE047" className={styles.artStroke2} />
          <circle cx="151" cy="116" r="2" fill="#FEF08A" />
          <path d="M143 144 L152 132 L160 144 Z" fill="#0F172A" />
        </g>
      )}

      {art === 3 && (
        <g>
          {/* Mini Tangerine Self-Portrait */}
          <rect x="143" y="110" width="40" height="34" rx="2" fill="#FFF7ED" />
          <circle cx="163" cy="129" r="9.5" fill="#FB923C" className={styles.artStroke1} />
          <ellipse cx="161" cy="120" rx="8.5" ry="3.2" fill="#1E293B" transform="rotate(-10 161 120)" className={styles.artStroke2} />
          <path d="M154 131 Q159 133 163 130 Q167 133 172 131" fill="none" stroke="#1C1917" strokeWidth="1.6" strokeLinecap="round" className={styles.artStroke3} />
        </g>
      )}

      {/* Tiny paint pots on easel tray */}
      <circle cx="147" cy="144.5" r="2.2" fill="#EF4444" />
      <circle cx="153" cy="144.5" r="2.2" fill="#3B82F6" />
      <circle cx="159" cy="144.5" r="2.2" fill="#FACC15" />
    </g>
  );
};

export const DaliMascotCharacter: React.FC<DaliMascotCharacterProps> = ({
  mood,
  eyeOffset,
  facing,
  squash,
  tiltDeg,
  isBlinking,
  isAirborne,
  artworkIndex,
}) => {
  const isPainting = mood === 'painting';
  const isGrabbed = mood === 'grabbed';
  const isFalling = mood === 'falling';
  const isCelebrating = mood === 'celebrating';
  const isExcited = mood === 'excited';
  const isPetted = mood === 'petted';
  const isBored = mood === 'bored';
  const isDizzy = mood === 'dizzy';
  const isWalking = mood === 'walking';

  // Shift mascot slightly left when easel is set up on the right
  const sceneShiftX = isPainting ? -24 : 0;

  // Body animation class
  const bodyAnimClass = isWalking
    ? styles.bodyWalking
    : isExcited
      ? styles.bodyExcited
      : isCelebrating
        ? styles.bodyCelebrating
        : isPetted
          ? styles.bodyPetted
          : isBored
            ? styles.bodyBored
            : isDizzy
              ? styles.bodyDizzy
              : isGrabbed || isFalling
                ? ''
                : styles.bodyIdle;

  // Subtle beret lean toward gaze
  const beretTilt = -12 + eyeOffset.dx * 1.15;

  // Facing flip keeps text/easel unflipped while character flips naturally
  const charFlip = isPainting ? 1 : facing;

  const shadowScale = isAirborne ? 0.52 : isCelebrating ? 0.72 : isExcited ? 0.82 : 1;
  const shadowOpacity = isAirborne ? 0.14 : 0.3;

  // Adjust eye offset for horizontal flip so eyes still track actual screen cursor!
  const localEyeDx = eyeOffset.dx * charFlip;
  const localEyeDy = eyeOffset.dy;

  const renderEyes = () => {
    if (isPetted || isCelebrating) {
      return (
        <g stroke="#1E1B18" strokeWidth="3.1" strokeLinecap="round" fill="none">
          <path d="M81 117 Q87 109 93 117" />
          <path d="M107 117 Q113 109 119 117" />
        </g>
      );
    }

    if (isDizzy) {
      return (
        <g stroke="#1E1B18" strokeWidth="2.3" strokeLinecap="round" fill="none">
          <path d="M87 115 m-5 0 a5 5 0 1 0 10 0 a3.4 3.4 0 1 0 -6.8 0 a1.8 1.8 0 1 0 3.6 0" />
          <path d="M113 115 m-5 0 a5 5 0 1 0 10 0 a3.4 3.4 0 1 0 -6.8 0 a1.8 1.8 0 1 0 3.6 0" />
        </g>
      );
    }

    if (isBlinking && !isGrabbed && !isFalling && !isExcited) {
      return (
        <g stroke="#1E1B18" strokeWidth="2.8" strokeLinecap="round" fill="none">
          <path d="M81 116 Q87 119 93 116" />
          <path d="M107 116 Q113 119 119 116" />
        </g>
      );
    }

    const eyeRx = isGrabbed || isFalling ? 7.6 : 7.0;
    const eyeRy = isBored ? 5.2 : isGrabbed || isFalling ? 8.4 : 7.6;

    return (
      <g>
        {/* Left eye */}
        <ellipse cx="87" cy="115" rx={eyeRx} ry={eyeRy} fill="#FFFDF9" stroke="#2D1B0E" strokeWidth="1.7" />
        {/* Right eye */}
        <ellipse cx="113" cy="115" rx={eyeRx} ry={eyeRy} fill="#FFFDF9" stroke="#2D1B0E" strokeWidth="1.7" />

        {/* Pupils tracking cursor */}
        <g transform={`translate(${localEyeDx.toFixed(2)}, ${localEyeDy.toFixed(2)})`}>
          <circle cx="87" cy="115.5" r={isExcited ? 4.4 : 3.9} fill="#181512" />
          <circle cx="113" cy="115.5" r={isExcited ? 4.4 : 3.9} fill="#181512" />
          {isExcited ? (
            <>
              {/* Starry excited catchlights */}
              <path d="M87 112.2 L88 114.6 L90.4 115.5 L88 116.4 L87 118.8 L86 116.4 L83.6 115.5 L86 114.6 Z" fill="#FDE047" />
              <path d="M113 112.2 L114 114.6 L116.4 115.5 L114 116.4 L113 118.8 L112 116.4 L109.6 115.5 L112 114.6 Z" fill="#FDE047" />
            </>
          ) : (
            <>
              <circle cx="85.5" cy="113.7" r="1.55" fill="#FFFFFF" />
              <circle cx="88.6" cy="117.1" r="0.75" fill="#FFFFFF" />
              <circle cx="111.5" cy="113.7" r="1.55" fill="#FFFFFF" />
              <circle cx="114.6" cy="117.1" r="0.75" fill="#FFFFFF" />
            </>
          )}
        </g>

        {/* Sleepy half-eyelids when bored */}
        {isBored && (
          <g>
            <path d="M79 113 Q87 116.5 95 113 L95 107 L79 107 Z" fill="#F9841A" />
            <path d="M105 113 Q113 116.5 121 113 L121 107 L105 107 Z" fill="#F9841A" />
            <path d="M80 113 Q87 116 94 113" stroke="#2D1B0E" strokeWidth="1.7" fill="none" strokeLinecap="round" />
            <path d="M106 113 Q113 116 120 113" stroke="#2D1B0E" strokeWidth="1.7" fill="none" strokeLinecap="round" />
          </g>
        )}
      </g>
    );
  };

  const renderMouth = () => {
    if (isGrabbed || isFalling) {
      return <ellipse cx="100" cy="134.5" rx="4.2" ry="5.1" fill="#7C2D12" stroke="#1E1B18" strokeWidth="1.4" />;
    }
    if (isBored) {
      return <ellipse cx="100" cy="135" rx="3.4" ry="4.4" fill="#9A3412" stroke="#1E1B18" strokeWidth="1.3" />;
    }
    if (isCelebrating || isExcited || isPetted) {
      return (
        <path
          d="M93.5 132.5 Q100 139.5 106.5 132.5 Z"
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
          d="M94 135 Q97 132.5 100 135 Q103 137.5 106 135"
          fill="none"
          stroke="#1E1B18"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M95.5 133 Q100 136.5 104.5 133"
        fill="none"
        stroke="#2D1B0E"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    );
  };

  return (
    <svg
      viewBox="0 0 200 185"
      className={`${styles.characterSvg} ${isGrabbed ? styles.characterSvgGrabbed : ''}`}
      aria-label="Dali Mandalina Maskotu"
    >
      <defs>
        <radialGradient id="daliTangerineGrad" cx="36%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#FFD262" />
          <stop offset="32%" stopColor="#FFA226" />
          <stop offset="76%" stopColor="#F06D0D" />
          <stop offset="100%" stopColor="#C94508" />
        </radialGradient>

        <linearGradient id="daliBeretGrad" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#3B4256" />
          <stop offset="55%" stopColor="#1E2330" />
          <stop offset="100%" stopColor="#11141C" />
        </linearGradient>

        <linearGradient id="daliLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#81E682" />
          <stop offset="60%" stopColor="#34B854" />
          <stop offset="100%" stopColor="#1E7B34" />
        </linearGradient>

        <radialGradient id="daliCheekGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF5E7E" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#FF5E7E" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Grounded contact shadow */}
      <ellipse
        cx={100 + sceneShiftX}
        cy="167"
        rx={33 * shadowScale}
        ry={6.5 * shadowScale}
        fill={`rgba(15, 23, 42, ${shadowOpacity})`}
      />

      {/* Painting Easel (right side when painting) */}
      {isPainting && <MiniEaselCanvas artworkIndex={artworkIndex} />}

      {/* Main Character Transform Group (squash/stretch + tilt + flip + shift) */}
      <g
        transform={`translate(${100 + sceneShiftX}, 152) rotate(${tiltDeg.toFixed(1)}) scale(${(squash.sx * charFlip).toFixed(3)}, ${squash.sy.toFixed(3)}) translate(-100, -152)`}
      >
        <g className={bodyAnimClass}>
          {/* Tiny Legs & Shoes */}
          <g className={isWalking ? styles.legLeftWalk : isGrabbed || isFalling ? styles.legDangleL : ''}>
            <path d="M89 147 L87 159" stroke="#2B1D16" strokeWidth="4.4" strokeLinecap="round" />
            <ellipse cx="89.5" cy="161.5" rx="6.8" ry="3.8" fill="#1F1917" />
          </g>
          <g className={isWalking ? styles.legRightWalk : isGrabbed || isFalling ? styles.legDangleR : ''}>
            <path d="M111 147 L113 159" stroke="#2B1D16" strokeWidth="4.4" strokeLinecap="round" />
            <ellipse cx="114" cy="161.5" rx="6.8" ry="3.8" fill="#1F1917" />
          </g>

          {/* Left Arm */}
          {isPainting ? (
            /* Holding wooden artist palette */
            <g>
              <path d="M68 128 Q56 130 57 121" fill="none" stroke="#2B1D16" strokeWidth="4.2" strokeLinecap="round" />
              <ellipse cx="52" cy="121" rx="11.5" ry="8" transform="rotate(-14 52 121)" fill="#D49B63" stroke="#78441B" strokeWidth="1.5" />
              <circle cx="48" cy="118.5" r="2.1" fill="#EF4444" />
              <circle cx="53.5" cy="117" r="2.1" fill="#FACC15" />
              <circle cx="57.5" cy="120.5" r="2.1" fill="#3B82F6" />
              <circle cx="49" cy="123.5" r="1.9" fill="#22C55E" />
              <circle cx="55" cy="124.5" r="2.1" fill="#FFF7ED" />
            </g>
          ) : (
            <g className={isCelebrating || isExcited || isFalling ? styles.armWaveL : ''}>
              <path
                d={
                  isGrabbed || isFalling
                    ? 'M68 124 Q55 112 58 103'
                    : isCelebrating || isExcited
                      ? 'M68 125 Q55 113 58 105'
                      : 'M67 127 Q58 133 61 140'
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
            /* Holding animated paintbrush painting toward easel */
            <g className={styles.paintBrushArm}>
              <path d="M131 127 Q143 125 148 119" fill="none" stroke="#2B1D16" strokeWidth="4.2" strokeLinecap="round" />
              {/* Brush handle */}
              <line x1="143" y1="125" x2="165" y2="112" stroke="#A6652E" strokeWidth="3.2" strokeLinecap="round" />
              {/* Ferrule */}
              <line x1="162" y1="114" x2="166" y2="111.5" stroke="#CBD5E1" strokeWidth="3.4" strokeLinecap="round" />
              {/* Paint tip */}
              <path d="M166 111.5 Q172 108 171 112.5 Q169 114.5 166 111.5 Z" fill="#FB923C" />
            </g>
          ) : (
            <g className={isCelebrating || isExcited || isFalling ? styles.armWaveR : ''}>
              <path
                d={
                  isGrabbed || isFalling
                    ? 'M132 124 Q145 112 142 103'
                    : isCelebrating || isExcited
                      ? 'M132 125 Q145 113 142 105'
                      : 'M133 127 Q142 133 139 140'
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
            d="M100 84 C123 84, 138 98, 138 119 C138 140, 123 153, 100 153 C77 153, 62 140, 62 119 C62 98, 77 84, 100 84 Z"
            fill="url(#daliTangerineGrad)"
            stroke="#9A3412"
            strokeWidth="2.2"
          />

          {/* Glossy Tangerine Specular Highlight */}
          <ellipse
            cx="81"
            cy="101"
            rx="11"
            ry="5.5"
            transform="rotate(-28 81 101)"
            fill="rgba(255, 252, 235, 0.44)"
          />
          <circle cx="72" cy="111" r="2.3" fill="rgba(255, 252, 235, 0.36)" />

          {/* Subtle Citrus Dimple Texture */}
          <circle cx="127" cy="129" r="1.2" fill="rgba(154, 52, 18, 0.22)" />
          <circle cx="123" cy="136" r="1.0" fill="rgba(154, 52, 18, 0.22)" />
          <circle cx="75" cy="133" r="1.1" fill="rgba(154, 52, 18, 0.2)" />

          {/* Rosy Cheeks */}
          <ellipse
            cx="77"
            cy="126"
            rx={isPetted || isCelebrating ? 9.5 : 7.2}
            ry={isPetted || isCelebrating ? 5.8 : 4.2}
            fill="url(#daliCheekGrad)"
          />
          <ellipse
            cx="123"
            cy="126"
            rx={isPetted || isCelebrating ? 9.5 : 7.2}
            ry={isPetted || isCelebrating ? 5.8 : 4.2}
            fill="url(#daliCheekGrad)"
          />

          {/* Expressive Eyes */}
          {renderEyes()}

          {/* Mouth (below mustache) */}
          {renderMouth()}

          {/* Iconic Curly Salvador Dalí Mustache */}
          <g className={isCelebrating || isExcited || isPetted ? styles.mustacheJoy : styles.mustacheTwitch}>
            {/* Left handlebar */}
            <path
              d="M100 127 C95 123.5, 86 126, 80 129 C74 131.5, 67.5 128, 69 122.5 C70 119.5, 73.5 119.5, 74.2 122 C74.6 123.7, 73.2 125.2, 71.8 124.7 C72.2 127, 75.5 127.6, 79 125.7 C85 122.5, 93 120.5, 100 124.2 Z"
              fill="#1C1917"
            />
            {/* Right handlebar */}
            <path
              d="M100 127 C105 123.5, 114 126, 120 129 C126 131.5, 132.5 128, 131 122.5 C130 119.5, 126.5 119.5, 125.8 122 C125.4 123.7, 126.8 125.2, 128.2 124.7 C127.8 127, 124.5 127.6, 121 125.7 C115 122.5, 107 120.5, 100 124.2 Z"
              fill="#1C1917"
            />
            {/* Tiny mustache center sheen */}
            <path d="M93 125.2 Q100 123.2 107 125.2" stroke="rgba(255,255,255,0.22)" strokeWidth="1" fill="none" strokeLinecap="round" />
          </g>

          {/* Green Stem & Leaf */}
          <g className={styles.leafBob}>
            <path d="M111 87 Q115 79 113 74" stroke="#4D7C0F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path
              d="M113 85 C120 75, 133 74, 135 82 C137 89, 123 93, 113 85 Z"
              fill="url(#daliLeafGrad)"
              stroke="#14532D"
              strokeWidth="1.5"
            />
            <path d="M115 84.5 Q124 81.5 131 82" stroke="#BBF7D0" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          </g>

          {/* French Artist Beret */}
          <g transform={`rotate(${beretTilt.toFixed(1)} 97 86)`}>
            {/* Beret stem nub */}
            <path d="M94 69 Q95 62 98 63" stroke="#1E2330" strokeWidth="4" strokeLinecap="round" fill="none" />
            {/* Main beret puff */}
            <path
              d="M66 87 C65 73, 82 66, 100 67 C118 68, 129 77, 125 87 C116 91, 76 92, 66 87 Z"
              fill="url(#daliBeretGrad)"
              stroke="#0F172A"
              strokeWidth="1.8"
            />
            {/* Beret rim band */}
            <path
              d="M72 88 Q96 93 121 87"
              stroke="#334155"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            {/* Soft highlight on beret */}
            <path
              d="M78 75 Q94 70 110 73"
              stroke="rgba(255, 255, 255, 0.16)"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>
      </g>

      {/* === EMOTION PARTICLE OVERLAYS (unflipped) === */}

      {/* Hearts when petted */}
      {isPetted && (
        <g transform={`translate(${sceneShiftX}, 0)`}>
          <text x="68" y="88" fontSize="14" fill="#FB7185" className={styles.heartFloat1}>♥</text>
          <text x="122" y="82" fontSize="12" fill="#F43F5E" className={styles.heartFloat2}>♥</text>
          <text x="96" y="72" fontSize="16" fill="#FF4D6D" className={styles.heartFloat3}>♥</text>
        </g>
      )}

      {/* Confetti & Paint Splash when celebrating */}
      {isCelebrating && (
        <g transform={`translate(${sceneShiftX}, 0)`}>
          <rect x="76" y="82" width="6" height="6" rx="1.5" fill="#FACC15" className={styles.confetti1} />
          <circle cx="122" cy="84" r="3.8" fill="#38BDF8" className={styles.confetti2} />
          <rect x="98" y="72" width="6" height="6" rx="1.5" fill="#FB7185" className={styles.confetti3} />
          <circle cx="85" cy="76" r="3.2" fill="#4ADE80" className={styles.confetti1} />
          <rect x="114" y="76" width="5.5" height="5.5" rx="1.5" fill="#C084FC" className={styles.confetti2} />
        </g>
      )}

      {/* Twinkling Sparkles when excited */}
      {isExcited && (
        <g transform={`translate(${sceneShiftX}, 0)`}>
          <path d="M62 84 L64.5 90 L70.5 92.5 L64.5 95 L62 101 L59.5 95 L53.5 92.5 L59.5 90 Z" fill="#FDE047" className={styles.sparkleTwinkle} />
          <path d="M138 78 L140 83 L145 85 L140 87 L138 92 L136 87 L131 85 L136 83 Z" fill="#FDBA74" className={styles.sparkleTwinkle} />
        </g>
      )}

      {/* Orbiting dizzy stars after hard throw landing */}
      {isDizzy && (
        <g className={styles.dizzyOrbit}>
          <text x="76" y="72" fontSize="12" fill="#FACC15">✦</text>
          <text x="116" y="70" fontSize="11" fill="#FDE047">★</text>
          <text x="96" y="62" fontSize="10" fill="#FB923C">✦</text>
        </g>
      )}

      {/* Sleepy zZz when bored */}
      {isBored && (
        <g transform={`translate(${sceneShiftX}, 0)`}>
          <text x="126" y="88" fontSize="13" fontWeight="800" fill="#94A3B8" className={styles.zzzFloat1}>z</text>
          <text x="136" y="78" fontSize="16" fontWeight="800" fill="#CBD5E1" className={styles.zzzFloat2}>Z</text>
        </g>
      )}
    </svg>
  );
};
