import React from 'react';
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

type Paint = (name: string) => string;

const ink = '#301c28';
const trim = '#ffd581';

function Materials({ prefix }: { prefix: string }) {
  const ramps: Record<string, string[]> = {
    velvet: ['#716072', '#423341', '#201826', '#110f1b'],
    silk: ['#ff8762', '#e9423a', '#b41e38', '#73142d'],
    leaf: ['#dbf652', '#9ed630', '#51a02c', '#246330'],
    plum: ['#ae99ff', '#7652bf', '#493982', '#302452'],
    sand: ['#fff0b3', '#eebe73', '#bd7846', '#804028'],
    cream: ['#fffef4', '#fff5da', '#f1c89b', '#bc8274'],
    teal: ['#9bffdc', '#30bc9a', '#157b74', '#194756'],
  };
  return <defs>
    <radialGradient id={prefix+'peel'} cx=".36" cy=".26" r=".77">
      <stop stopColor="#ffe478"/><stop offset=".36" stopColor="#ffb12a"/>
      <stop offset=".74" stopColor="#ff8215"/><stop offset=".94" stopColor="#ed5015"/>
      <stop offset="1" stopColor="#c1361b"/>
    </radialGradient>
    <radialGradient id={prefix+'shadow'}>
      <stop stopColor="#221730" stopOpacity=".48"/><stop offset="1" stopColor="#281d31" stopOpacity="0"/>
    </radialGradient>
    {Object.entries(ramps).map(([name, colors]) => (
      <linearGradient key={name} id={prefix+name} x1=".32" y1="0" x2=".64" y2="1">
        {colors.map((color, i) => <stop key={color} offset={i/3} stopColor={color}/>)}
      </linearGradient>
    ))}
  </defs>;
}

function Headwear({ outfit, paint }: { outfit: MascotOutfit; paint: Paint }) {
  switch (outfit) {
    case 'artist': return <g transform="rotate(-22 97 145)">
      <path d="M95 130q-1-10-10-10c-5-1-5 5-2 6l8 5" fill={paint('velvet')}/>
      <path d="M54 156C40 148 53 130 76 126C101 120 131 127 136 141C142 158 104 147 75 157Q60 164 54 156Z" fill={paint('velvet')} strokeWidth="2.8"/>
      <path d="M58 154Q91 139 130 146L127 151Q93 145 60 160Z" fill="#241827" strokeWidth="1.6"/>
      <path d="M57 142Q66 130 89 129" stroke="#a895a0" opacity=".65" strokeWidth="3" fill="none"/>
      <path d="M66 154Q94 145 122 148" fill="none" stroke="#af8692" strokeDasharray="2 4" strokeWidth="1.2"/>
      <circle cx="116" cy="137" r="4" fill={trim} strokeWidth="1.5"/>
      <circle cx="115" cy="136" r="1.6" stroke="none" fill="white"/>
    </g>;
    case 'explorer': return <g transform="rotate(-6 110 143)">
      <path d="M72 148C75 102 141 103 146 148" fill={paint('sand')}/>
      <path d="M96 140Q98 116 108 115Q119 118 122 139" fill="none" stroke="#9e5a32" strokeWidth="1.6"/>
      <path d="M73 136Q108 130 145 137L146 147H72Z" fill={paint('teal')}/>
      <path d="M60 154C42 140 163 134 160 150Q156 158 142 154Q108 145 60 154Z" fill={paint('sand')}/>
      <circle cx="113" cy="139" r="7" fill={trim}/><path d="m110 143 6-9-1 7Z" fill={ink} strokeWidth="1"/>
    </g>;
    case 'wizard': return <g transform="rotate(-6 110 142)">
      <path d="M72 147Q81 91 127 102Q105 108 143 145Z" fill={paint('plum')}/>
      <path d="M77 134Q104 128 136 135L140 144H73Z" fill={trim}/>
      <path d="M57 156C36 142 143 128 163 151C164 164 116 143 57 156Z" fill={paint('plum')}/>
      <path d="m99 110 3 7 7 3-7 2-3 7-2-7-7-2 7-3Z" fill="#fff2a6" stroke="none"/>
      <circle cx="127" cy="102" r="4" fill={trim} strokeWidth="1.4"/>
    </g>;
    case 'chef': return <g transform="rotate(-8 110 140)">
      <path d="M74 141C45 128 67 102 87 112C93 91 130 93 132 113C157 105 169 133 141 142L139 152Q106 144 77 154Z" fill={paint('cream')}/>
      <path d="M76 142Q107 134 141 142M96 138l-4-13m26 12 4-14" stroke="#ba8271" fill="none" strokeWidth="2"/>
    </g>;
    case 'gentleman': return <g transform="rotate(-10 110 140)">
      <path d="M80 145 73 111Q105 101 139 111L132 145Z" fill={paint('velvet')}/>
      <path d="M79 132Q105 126 134 132L133 142H80Z" fill={paint('silk')}/>
      <path d="M59 151Q55 138 107 138T154 151Q102 147 59 151Z" fill={paint('velvet')}/>
      <path d="m84 116 2 11" stroke="#9c8294" strokeWidth="4"/>
    </g>;
    case 'cyber': return <g>
      <path d="M62 174Q60 129 109 128Q159 129 158 174L142 161H78Z" fill={paint('velvet')}/>
      <path d="M71 159 89 142H132L149 159" fill="none" stroke="#64f5ec" strokeWidth="4"/>
      <path d="m104 147 6-9 7 9-7 8Z" fill="#ef77ff"/>
      {[58, 150].map(x => <rect key={x} x={x} y="167" width="12" height="24" rx="5" fill="#34334d" stroke="#64f5ec"/>)}
    </g>;
  }
}

function Face({ mood, blink, paint }: { mood: MascotMood; blink: boolean; paint: Paint }) {
  const happy = ['petted','celebrating','coffee','music'].includes(mood);
  const startled = ['falling','grabbed','excited'].includes(mood);
  const sleepy = mood === 'sleeping';
  return <g className={mood === 'idle' ? styles.gaze : undefined}>
    {[-1, 1].map(side => (
      <g key={side} transform={`translate(110 180) scale(${side} 1)`}>
        <ellipse cx="32" cy="10" rx="10" ry="5.6" fill="#f1422a" opacity=".58" stroke="none"/>
        <path d="m30 9-1 2m5-2-1 2" stroke="#ffcc82" strokeWidth="1.6"/>
        <path d={mood === 'focus_cheer' ? 'M12-10 23-15' : 'M13-13Q18-17 24-14'} fill="none" strokeWidth="2.7" opacity={sleepy ? 0 : .86}/>
        {mood === 'dizzy' ? <path d="M17 1c7 1 4-9-2-5S13 9 22 6Q32 1 23-8" fill="none" strokeWidth="3"/> :
          happy || sleepy || blink || mood === 'privacy' ?
          <path d={happy ? 'M10 3Q17-10 25 2' : 'M10 1Q17 8 25 1'} strokeWidth="4.4" fill="none"/> :
          <g transform={mood === 'reading' ? 'translate(0 4)' : undefined}>
            <ellipse cx="18" cy="0" rx={startled ? 8 : 6.5} ry={startled ? 10 : 8.4} fill="#251725" stroke="none"/>
            <ellipse cx="18" cy="4" rx="4" ry="2.6" fill="#764141" stroke="none"/>
            <circle cx={18-side*2} cy="-3" r="2.5" fill="#fffdf3" stroke="none"/>
            <circle cx={18+side*2} cy="2" r="1" fill="#ffe5ab" stroke="none"/>
          </g>}
      </g>
    ))}
    <path d={startled ? 'M106 210a4 5 0 1 0 8 0a4 5 0 1 0-8 0' : 'M102 207Q110 220 118 207Z'} fill="#732432" strokeWidth="2"/>
    <g className={styles.whiskers}>
      {[-1,1].map(side => <g key={side} transform={`translate(110 197) scale(${side} 1)`}>
        <path d="M-1 0C10-13 20 9 34 2C42-2 36-10 32-6C33-16 49-10 44 2C39 16 18 16 0 5Z" strokeWidth="1.7" fill={paint('velvet')}/>
        <path d="M7-1Q23 8 32 5" stroke="#947080" strokeWidth="1.7" opacity=".62" fill="none"/>
      </g>)}
    </g>
    <ellipse cx="110" cy="193" rx="5.6" ry="3.9" fill="#ed571e" stroke="#ae361c" strokeWidth="1.4"/>
    <path d="M108 192h2" stroke="#ffc278" strokeWidth="2"/>
  </g>;
}

function Glove({ x, y, paint, size = 1 }: { x: number; y: number; paint: Paint; size?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-6 5C-11 0-7-8-2-8C6-10 10-5 8 2C7 9-1 11-6 5Z" fill={paint('cream')} strokeWidth="2.4"/>
    <path d="M-5 3C-13 0-8-7-3-4L0-2" fill="#fff6dc" strokeWidth="1.9"/>
  </g>;
}

function Hands({ mood, paint }: { mood: MascotMood; paint: Paint }) {
  if (mood === 'privacy') return <g>
    {[-1,1].map(side => <g key={side} transform={`translate(110 0) scale(${side} 1)`}>
      <path d="M46 206Q55 185 23 183" stroke={ink} strokeWidth="9" fill="none"/>
      <Glove x={20} y={179} size={1.65} paint={paint}/>
    </g>)}
  </g>;
  if (mood === 'reading') return <g className={styles.book}>
    <path d="M76 201Q97 197 110 207Q123 197 144 201L141 226L110 235L79 226Z" fill="#fff9dc"/>
    <path d="M75 205 110 212 145 205 142 230 110 238 78 230Z" fill={paint('teal')}/>
    <path d="M110 213v23m8-19 18-4m-18 9 12-3" stroke={trim} strokeWidth="2"/>
    <Glove x={76} y={218} paint={paint}/><Glove x={144} y={218} paint={paint}/>
  </g>;
  if (mood === 'coffee') return <g className={styles.cup}>
    <path d="M136 209Q154 206 147 218Q143 223 135 221" fill="none" strokeWidth="5"/>
    <path d="M105 204H138Q138 230 129 230H114Q105 229 105 204Z" fill={paint('cream')}/>
    <ellipse cx="121.5" cy="204" rx="16.5" ry="4" fill="#803f2e" stroke="#ffeed3" strokeWidth="2"/>
    <path d="M122 222C111 215 120 211 122 215C126 211 132 216 122 222Z" fill="#ee5634" stroke="none"/>
    {[116,126].map((x,i) => <path key={x} d={`M${x} 198q5-5 0-10t1-10`} fill="none" stroke="#fff9ed" strokeWidth="3" className={styles.steam} style={{animationDelay: i * -.85+'s'}}/>)}
    <Glove x={103} y={217} paint={paint}/><Glove x={143} y={217} paint={paint}/>
  </g>;
  if (mood === 'climbing') return <g>
    {[-1,1].map(s => <g key={s} className={styles.reach} style={{animationDelay:s===1? '-.4s':'0s'}}>
      <path d={`M${110+s*43} 202 Q${110+s*62} 139 ${110+s*8} 127`} fill="none" strokeWidth="7"/>
      <Glove x={110+s*8} y={127} paint={paint}/>
    </g>)}
  </g>;
  const raised = ['celebrating','excited','falling','juggling','focus_cheer'].includes(mood);
  return <g>
    {[-1,1].map(side => {
      if (mood === 'painting' && side === 1) return <g key="brush" className={styles.brush}>
        <path d="M150 209 164 207" strokeWidth="8"/>
        <path d="M152 218 180 192" stroke="#794226" strokeWidth="5"/>
        <path d="m174 198 6-6" stroke={trim} strokeWidth="6"/>
        <path d="M177 191q0-6 12-9l-3 10q-4 5-9-1" fill="#3199c3" strokeWidth="1.6"/>
        <Glove x={163} y={208} paint={paint}/>
      </g>;
      return <g key={side} transform={`translate(110 0) scale(${side} 1)`}>
        <g className={styles.arm} style={{animationDelay: side === 1 ? '-.36s' : '0s'}}>
          <path d={raised ? 'M45 202Q61 202 62 183' : 'M44 198Q58 200 53 216'} fill="none" strokeWidth="7"/>
          <Glove x={raised ? 63 : 53} y={raised ? 181 : 216} paint={paint}/>
        </g>
      </g>;
    })}
  </g>;
}

function Accents({ mood, paint }: { mood: MascotMood; paint: Paint }) {
  if (mood === 'juggling') return <g>
    {[0,1,2].map(i => <g key={i} className={styles.orb} style={{animationDelay:-i*.64+'s'}}>
      <circle r="9" fill={paint('peel')} strokeWidth="1.8"/>
      <path d="M0-8q1-7 9-6-1 7-9 6" fill="#98cc41" strokeWidth="1.5"/>
    </g>)}
  </g>;
  if (mood === 'celebrating') return <g stroke="none">
    {Array.from({length: 14}, (_,i) => <g key={i} transform={`translate(${i%2 ? 168 : 52} 168) rotate(${(i%2?1:-1)*(i*17%65)})`}>
      <rect className={styles.confetti} style={{animationDelay: (i%5)*.1+'s'}} width="5" height="10" rx="2" fill={['#fe5675','#6fe9df','#ffcf42','#b6a2ff'][i%4]}/>
    </g>)}
  </g>;
  if (!['music','petted','sleeping','dizzy','excited','focus_cheer'].includes(mood)) return null;
  return <g>
    {[0,1,2].map(i => <g key={i} transform={`translate(${mood === 'sleeping' ? 155+i*10 : [48,174,147][i]} ${[154,161,115][i]})`}>
      <g className={styles.float} style={{animationDelay: i*-.63+'s'}} strokeWidth="1.8">
        {mood === 'music' ? <path d="M0 0V-18L10-21V-15L4-13V1C4 10-10 10-7 3Q-6 0 0 0" fill="#79eee0"/> :
          mood === 'sleeping' ? <path d="M-5-9H5L-5 2H5" stroke="#fffbde" strokeWidth="3.5" fill="none"/> :
          mood === 'petted' ? <path d="M0 5C-21-9-5-17 0-9C6-17 21-9 0 5Z" fill="#ff6382"/> :
          <path d="M0-14 3-5 11-2 3 1 0 10-3 1-11-2-3-5Z" fill="#ffdf5f"/>}
      </g>
    </g>)}
  </g>;
}

export const DaliMascotCharacter: React.FC<DaliMascotCharacterProps> = ({
  mood, facing, squash, tiltDeg, isBlinking, isAirborne, artworkIndex,
  scale = .85, outfit = 'artist', ropeSnapped, onRopeCut,
}) => {
  const prefix = 'dali' + React.useId().replace(/:/g, '');
  const paint: Paint = name => `url(#${prefix + name})`;
  const size = clampMascotScale(scale);
  const painting = mood === 'painting';
  const climbing = mood === 'climbing';
  const direction = mood === 'walking' || isAirborne && !climbing ? facing : 1;
  const fabric = { artist:'silk', chef:'silk', wizard:'plum', explorer:'teal', gentleman:'silk', cyber:'teal' }[outfit];
  const ropeEnd = 246 - 119 * size;
  return <svg viewBox="0 0 220 270" width="220" height="270" className={styles.characterSvg}
    data-mood={mood} aria-hidden="true" stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <Materials prefix={prefix}/>
    {(climbing || ropeSnapped) && <g className={ropeSnapped ? styles.snapped : styles.rope}>
      <path d={`M110 0V${ropeEnd}`} strokeWidth="6"/>
      <path d={`M110 0V${ropeEnd}`} strokeWidth="3.5" stroke="#efb869" strokeDasharray="4 3"/>
      {climbing && <rect x="96" y="0" width="28" height={ropeEnd} fill="transparent" stroke="none"
        onPointerDown={event => { event.stopPropagation(); if (event.button === 0) onRopeCut?.(); }}/>}
    </g>}
    <g transform={`translate(110 246) scale(${size}) translate(${painting ? -132 : -110} -246)`}>
      {!isAirborne && <ellipse className={styles.shadow} cx="110" cy="244" rx="57" ry="8" fill={paint('shadow')} stroke="none"/>}
      {painting && <g stroke="none" transform="translate(13 -4)"><MiniEaselCanvas artworkIndex={artworkIndex}/></g>}
      <g transform={`translate(110 246) rotate(${tiltDeg}) scale(${squash.sx * direction} ${squash.sy}) translate(-110 -246)`}>
        <g className={styles.body}>
          {[-1,1].map(side => <g key={side} transform={`translate(${110+side*17} 225)`}>
            <g className={styles.boot} style={{animationDelay: side === 1 ? '-.36s':'0s'}}>
              <path d="M0-6V14" strokeWidth="8"/>
              <path d="M-8 10Q0 5 6 10C19 11 19 20 11 20H-7Q-12 19-8 10Z" fill={paint('velvet')}/>
              <path d="M-7 18H12" stroke="#c9814e" strokeWidth="2"/>
              <path d="M4 12h5" stroke="#978293" strokeWidth="2"/>
            </g>
          </g>)}
          <g className={styles.fruit}>
            <path d="M110 139C85 131 59 148 58 179C56 213 81 229 110 229C145 229 164 209 162 177C160 150 136 129 110 139Z" fill={paint('peel')} stroke="#58252a" strokeWidth="3"/>
            <path d="M63 180Q64 153 88 145M158 181Q157 200 145 208" fill="none" stroke="#ffefac" strokeOpacity=".53" strokeWidth="3"/>
            <path d="M71 170q2-7 10-11" fill="none" stroke="#fff5cc" strokeWidth="5"/>
            <circle cx="69" cy="178" r="2.5" fill="#fff8dc" stroke="none"/>
            <g stroke="none" fill="#cc5118" opacity=".52">
              <circle cx="133" cy="160" r="1.5"/><circle cx="139" cy="163" r="1.1"/><circle cx="141" cy="158" r="1.8"/>
              <circle cx="86" cy="212" r="1.4"/><circle cx="91" cy="215" r="1.1"/>
            </g>
            <g className={styles.leaf}>
              <path d="M111 141Q114 124 101 117" stroke="#48672b" strokeWidth="6" fill="none"/>
              <path d="M113 139C112 117 126 106 146 110Q160 114 169 109Q156 151 113 139Z" fill={paint('leaf')} stroke="#294422"/>
              <path d="M115 138Q129 121 157 116Q135 123 128 139Z" stroke="none" fill="#31762b"/>
              <path d="M122 124Q130 115 141 115" fill="none" stroke="#eaff8b" strokeWidth="3"/>
            </g>
            {mood === 'music' ? <g>
              <path d="M57 179C57 113 163 113 163 179" strokeWidth="9" fill="none"/>
              <path d="M57 179C57 113 163 113 163 179" strokeWidth="3" stroke="#ffa664" fill="none"/>
              {[49,155].map(x => <rect key={x} x={x} y="167" width="16" height="30" rx="8" fill={paint('velvet')} stroke="#ffc76c"/>)}
            </g> : <Headwear outfit={outfit} paint={paint}/>}
            <Face mood={mood} blink={isBlinking} paint={paint}/>
            {outfit === 'gentleman' ? <path d="M110 225 94 217V234L110 228 126 234V217Z" fill={paint('silk')}/> : <g>
              <path d="M79 218Q110 230 141 218L138 226Q110 239 82 226Z" fill={paint(fabric)} strokeWidth="2.2"/>
              <path className={styles.tail} d="M88 222Q73 226 60 218L63 226 56 229Q78 237 90 226Z" fill={paint(fabric)} strokeWidth="2"/>
              <circle cx="87" cy="224" r="5.5" fill={outfit === 'artist' ? '#ff5945' : trim} strokeWidth="2"/>
            </g>}
            <Hands mood={mood} paint={paint}/>
          </g>
        </g>
      </g>
      <Accents mood={mood} paint={paint}/>
    </g>
  </svg>;
};
