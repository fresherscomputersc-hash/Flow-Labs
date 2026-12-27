import { useId } from 'react';
import type { FlowerType } from '@/lib/bloom-data';

const COLORS: Record<FlowerType, [string, string, string]> = {
  rose: ['#f39698', '#aa3d54', '#4d172b'],
  sunflower: ['#ffe5a1', '#e3a441', '#93571e'],
  lotus: ['#f7dccc', '#d7949f', '#90465f'],
  sakura: ['#fde3d4', '#e7a1a6', '#a65468'],
};

const twigs = [
  [107, 215, -8, 0.73], [157, 139, 9, 1.04], [224, 211, 3, 0.83],
  [239, 117, 23, 1.08], [322, 154, -8, 0.82], [298, 77, 13, 0.83], [354, 88, -4, 0.62],
];
const golden = Math.PI * (3 - Math.sqrt(5));
const diskSeeds = Array.from({ length: 250 }, (_, i) => {
  const a = i * golden;
  const r = 46 * Math.sqrt((i + 0.5) / 250);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.87, a * 180 / Math.PI];
});

export function BotanicalStill({ flowerType, isOpen }: { flowerType: FlowerType; isOpen: boolean }) {
  const id = useId();
  const [light, middle, dark] = COLORS[flowerType];
  const top = `url(#${id}-petal)`;
  const front = `url(#${id}-front)`;
  const green = `url(#${id}-leaf)`;
  const wood = `url(#${id}-wood)`;
  const lotus = flowerType === 'lotus';

  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 420 420" preserveAspectRatio="xMidYMid meet" fill="none">
      <defs>
        <linearGradient id={`${id}-petal`} x1="0.22" y1="0" x2="0.76" y2="1">
          <stop stopColor={light} /><stop offset=".48" stopColor={middle} /><stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0.72" y1="0" x2="0.31" y2="1">
          <stop stopColor={light} /><stop offset=".29" stopColor={middle} /><stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}-leaf`} x2="0.83" y2="1">
          <stop stopColor="#869369" /><stop offset=".38" stopColor="#526247" /><stop offset="1" stopColor="#293b2a" />
        </linearGradient>
        <linearGradient id={`${id}-wood`} x1="0" y1="0.13" x2="0.91" y2="0.89">
          <stop stopColor="#957150" /><stop offset=".54" stopColor="#674b39" /><stop offset="1" stopColor="#3e2a24" />
        </linearGradient>
        <radialGradient id={`${id}-disk`} cx=".38" cy=".31" r=".74">
          <stop stopColor="#885633" /><stop offset=".67" stopColor="#56341f" /><stop offset="1" stopColor="#321910" />
        </radialGradient>
      </defs>

      {flowerType === 'sakura' ? (
        <>
          <path d="M57 361C74 316 77 286 128 233C168 193 192 180 226 153C270 118 303 93 363 75C303 98 280 123 234 163C200 191 177 202 138 244C102 280 87 313 73 366Z" fill={wood} />
          <path d="M70 349C83 308 105 268 133 242C169 202 222 178 249 148" stroke="#b68c6d" strokeOpacity=".47" strokeWidth="1.7" />
          <path d="M121 245Q118 224 107 215M158 212Q172 177 157 139M183 192Q202 208 224 211M229 157Q233 133 239 117M261 131Q294 145 322 154M291 111Q302 97 298 77M316 97Q338 95 354 88" stroke={wood} strokeWidth="4.5" strokeLinecap="round" />
          {twigs.map(([x, y, turn, scale]) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
              {isOpen ? (
                <>
                  {Array.from({ length: 5 }, (_, i) => (
                    <path key={i} transform={`rotate(${i * 72 + 4})`} d="M0 3C-12 2-23-9-22-23C-21-34-10-43-3-38L0-33L4-38C13-44 25-33 22-22C21-9 11 2 0 3Z" fill={i % 2 ? top : front} stroke={light} strokeOpacity=".42" strokeWidth=".7" />
                  ))}
                  <circle r="6" fill="#a94e69" />
                  {Array.from({ length: 14 }, (_, i) => {
                    const a = i * golden;
                    const r = 7 + (i % 6);
                    const tx = Math.cos(a) * r;
                    const ty = Math.sin(a) * r;
                    return <g key={i}><path d={`M0 1L${tx} ${ty}`} stroke="#ca7276" strokeWidth=".7" /><circle cx={tx} cy={ty} r="1.45" fill="#d8a86c" /></g>;
                  })}
                </>
              ) : (
                <>
                  <path d="M-2 5C-19-5-12-29-4-32C4-37 13-27 13-15C13-4 4 2-2 5Z" fill={front} />
                  <path d="M-3 3C1-5 7-16 3-29M-7-1Q-14-12-8-22" stroke={light} strokeOpacity=".54" strokeWidth="1.1" />
                  <path d="M-11-6L-2 6L8-6L0-1Z" fill={green} />
                </>
              )}
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M195 368C201 319 201 281 211 231C219 195 218 164 214 132L205 131C208 166 210 200 201 237C192 287 194 326 187 366Z" fill={green} />
          <path d="M193 364C199 316 198 277 207 232C214 196 215 164 210 138" stroke="#879a6e" strokeOpacity=".55" strokeWidth="1.8" />
          {lotus ? (
            <>
              <path d="M203 292C185 271 154 253 111 243M203 317C224 300 270 293 297 289" stroke="#637651" strokeWidth="3" />
              <path d="M132 224C91 214 49 231 56 250C63 269 127 281 163 267C180 260 170 240 153 232C149 231 139 232 134 235L132 224Z" fill={green} />
              <path d="M296 277C267 265 227 277 238 290C251 306 303 315 336 301C355 292 327 273 308 274L303 283Z" fill={green} />
              <path d="M63 249Q110 254 137 239Q149 260 163 266M243 290Q279 289 304 283L334 301" stroke="#a2a477" strokeOpacity=".46" strokeWidth="1.2" />
            </>
          ) : (
            <>
              <path d="M203 283C182 263 144 255 105 232C105 270 162 294 195 287Z" fill={green} />
              <path d="M207 250C238 219 263 228 295 210C288 244 244 260 208 253Z" fill={green} />
              <path d="M199 322C224 292 246 295 269 284C264 308 229 329 199 323Z" fill={green} />
              <path d="M111 238Q151 265 203 283M211 251Q245 243 286 218M201 320Q231 311 262 290" stroke="#a2a477" strokeOpacity=".53" strokeWidth="1.25" />
            </>
          )}

          {!isOpen ? (
            <>
              <path d="M212 177C174 162 170 118 192 96C202 87 214 84 225 90C243 98 254 130 243 152C237 166 226 174 212 177Z" fill={front} />
              <path d="M209 175C190 157 183 125 199 107C208 97 221 100 230 89C248 103 248 128 239 150C232 173 219 170 209 175Z" fill={top} />
              <path d="M200 107C198 126 203 142 207 151M228 95C239 115 237 138 225 151" stroke={light} strokeOpacity=".45" strokeWidth="1.7" />
              <path d="M209 184C195 178 184 153 184 140L202 161L215 172L234 154L244 139C241 162 228 179 209 184Z" fill={green} />
            </>
          ) : flowerType === 'sunflower' ? (
            <g transform="translate(211 130) rotate(-12)">
              {[0, 1].map((ring) => (
                <g key={ring} transform={ring ? 'rotate(8) scale(.88)' : undefined}>
                  {Array.from({ length: 21 }, (_, i) => (
                    <path key={i} transform={`rotate(${i * 360 / 21}) scale(${0.88 + (i % 7) * 0.026})`} d="M-8-35C-10-47-14-59-11-74C-7-89 2-94 5-103C15-87 14-68 8-54C5-45 2-38 0-35Z" fill={ring ? front : top} stroke={light} strokeOpacity=".29" strokeWidth=".8" />
                  ))}
                </g>
              ))}
              <ellipse rx="51" ry="46" fill={`url(#${id}-disk)`} stroke="#92602e" strokeWidth="3" />
              {diskSeeds.map(([x, y, a], i) => <ellipse key={i} cx={x} cy={y} rx="2.5" ry="1.35" transform={`rotate(${a} ${x} ${y})`} fill={i % 4 ? '#bd8848' : '#3e2116'} opacity={0.44 + (i % 9) * 0.054} />)}
            </g>
          ) : lotus ? (
            <g transform="translate(212 149)">
              {[-68, -45, -21, 5, 30, 56].map((a, i) => (
                <path key={a} transform={`rotate(${a}) scale(${0.78 + i % 3 * 0.12})`} d="M0 14C-30 3-35-23-12-45C-7-51-4-60-1-70C7-61 14-51 20-37C33-12 24 10 0 14Z" fill={top} stroke={light} strokeOpacity=".47" strokeWidth=".9" />
              ))}
              <path d="M-18-10L-9 14Q-1 22 9 13L21-10Z" fill="#a87b34" />
              <ellipse cy="-11" rx="21" ry="10" fill="#d4aa58" />
              {[-14, -7, 1, 9, 16].map((x, i) => <ellipse key={x} cx={x} cy={-10 - (i % 2) * 5} rx="2.45" ry="1.7" fill="#84612f" />)}
              {[-64, -41, 35, 59].map((a, i) => (
                <path key={a} transform={`rotate(${a}) scale(${0.86 + i % 2 * 0.18})`} d="M0 14C-29 5-29-26-11-42C-6-49-4-57 0-67C6-52 13-48 19-35C31-8 21 10 0 14Z" fill={front} stroke={light} strokeOpacity=".53" strokeWidth=".9" />
              ))}
              <path d="M-63 3C-37-4-11 7 0 18C11 9 38-4 65 2C41 16 34 35 4 34C-26 35-42 23-63 3Z" fill={front} stroke={light} strokeOpacity=".47" strokeWidth=".9" />
            </g>
          ) : (
            <g transform="translate(212 125) rotate(-9)">
              {[1, 0.79, 0.57, 0.38, 0.22].map((scale, ring) => (
                <g key={ring} transform={`rotate(${ring * 24}) scale(${scale} ${scale * 0.86})`}>
                  {Array.from({ length: ring < 2 ? 7 : 5 }, (_, i) => (
                    <path key={i} transform={`rotate(${i * 360 / (ring < 2 ? 7 : 5)})`} d="M-11 6C-30-6-41-31-26-55C-20-65-8-79 9-73C21-71 32-62 40-65C47-52 41-31 28-21C18-9 8 1-11 6Z" fill={i % 2 ? front : top} stroke={light} strokeOpacity=".36" strokeWidth="1.1" />
                  ))}
                </g>
              ))}
              <path d="M-8 0C-17-14 5-23 15-12C21-5 11 9 2 7C-2 4-2-2 4-4" stroke={dark} strokeOpacity=".72" strokeWidth="2.7" strokeLinecap="round" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}
