// Logo (800×800, YouTube lo recorta en círculo) y banner (2560×1440, todo dentro de la zona segura 1235×338) de «Mundo Quiz».
//   npx remotion still src/mundo/Canal.tsx Logo ../canal/logo.png --frame=15
//   npx remotion still src/mundo/Canal.tsx Banner ../canal/banner.png --frame=15
import React from "react";
import { AbsoluteFill, Composition, Img, registerRoot, staticFile } from "remotion";
import { Palo } from "../Palo";
import MAPA from "./mapa.json";

const TINTA = "#17171c";
const M = MAPA as unknown as { W: number; H: number; paises: Record<string, { d: string }>; otros: string };
const TIERRA = Object.values(M.paises).map((p) => p.d).join("") + M.otros;
const F = "Fredoka, 'Arial Rounded MT Bold', sans-serif";
const Fuente = () => <style>{`@font-face{font-family:Fredoka;src:url(${staticFile("quiz/fredoka.ttf")}) format("truetype");font-weight:300 700;}`}</style>;

const Globo: React.FC<{ r: number; desplaza?: number }> = ({ r, desplaza = 0.62 }) => {
  const z = (2 * r) / (M.H * 0.92);
  return (
    <div style={{ width: 2 * r, height: 2 * r, borderRadius: "50%", overflow: "hidden", position: "relative", background: "#2f8be6", border: `${r * 0.05}px solid ${TINTA}` }}>
      <svg width={2 * r} height={2 * r}>
        <g transform={`translate(${-desplaza * M.W * z} ${r - (M.H * z) / 2 + r * 0.03}) scale(${z})`}>
          {[0, 1].map((k) => <path key={k} transform={`translate(${k * M.W} 0)`} d={TIERRA} fill="#7bd36b" stroke="#2c6b2a" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />)}
        </g>
      </svg>
      <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.5) 0%, rgba(255,255,255,0) 38%, rgba(0,0,0,.45) 100%)" }} />
    </div>
  );
};

const Sombrero: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => (
  <g transform={`translate(${x} ${y}) scale(${t})`}>
    <path d="M -62 -418 Q -60 -488 0 -490 Q 60 -488 62 -418 Z" fill="#d9a55b" stroke={TINTA} strokeWidth={10} strokeLinejoin="round" />
    <path d="M -60 -432 Q 0 -420 60 -432 L 62 -414 Q 0 -402 -62 -414 Z" fill="#8a5a2b" stroke={TINTA} strokeWidth={6} />
    <ellipse cx={0} cy={-412} rx={112} ry={20} fill="#e8b96a" stroke={TINTA} strokeWidth={10} />
  </g>
);

const Logo: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(circle at 50% 40%, #2b8cf0 0%, #0b2e66 100%)", alignItems: "center", justifyContent: "center" }}>
    <Fuente />
    <div style={{ position: "absolute", top: 120 }}><Globo r={250} desplaza={0.13} /></div>
    <div style={{ position: "absolute", top: 560, background: "#ffd23f", border: `12px solid ${TINTA}`, borderRadius: 40, padding: "0 40px", boxShadow: `0 12px 0 ${TINTA}`, transform: "rotate(-4deg)" }}>
      <div style={{ fontFamily: F, fontWeight: 700, fontSize: 110, color: TINTA, lineHeight: 1.1 }}>QUIZ</div>
    </div>
    <div style={{ position: "absolute", top: 70, right: 150, width: 120, height: 120, borderRadius: 99, background: "#ff3b5c", border: `10px solid ${TINTA}`, display: "flex", alignItems: "center", justifyContent: "center", transform: "rotate(12deg)" }}>
      <div style={{ fontFamily: F, fontWeight: 700, fontSize: 90, color: "#fff" }}>?</div>
    </div>
  </AbsoluteFill>
);

const BANDERAS = ["es", "mx", "ar", "co", "jp", "br", "fr", "it", "au", "eg", "ca", "pe"];
const Banner: React.FC = () => (
  <AbsoluteFill style={{ background: "linear-gradient(135deg, #1e7be6 0%, #0b2e66 100%)" }}>
    <Fuente />
    {/* zona segura del móvil: 1235×338 centrada (x 662-1897, y 551-889) */}
    <div style={{ position: "absolute", left: 662, top: 551, width: 1235, height: 338, display: "flex", alignItems: "center", gap: 34 }}>
      <Globo r={150} desplaza={0.15} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontFamily: F, fontWeight: 700, fontSize: 132, color: "#fff", lineHeight: 1, WebkitTextStroke: `10px ${TINTA}`, paintOrder: "stroke fill", textShadow: `0 8px 0 ${TINTA}` }}>
          MUNDO <span style={{ color: "#ffd23f" }}>QUIZ</span>
        </div>
        <div style={{ fontFamily: F, fontWeight: 700, fontSize: 48, color: TINTA, background: "#fff", border: `7px solid ${TINTA}`, borderRadius: 999, padding: "4px 30px", alignSelf: "flex-start" }}>
          Capitales y banderas · 3 segundos
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          {BANDERAS.map((b) => <Img key={b} src={staticFile(`banderas/${b}.svg`)} style={{ width: 62, height: 46, borderRadius: 6, border: `4px solid ${TINTA}`, objectFit: "cover" }} />)}
        </div>
      </div>
    </div>
  </AbsoluteFill>
);

const Raiz: React.FC = () => (
  <>
    <Composition id="Logo" component={Logo} width={800} height={800} fps={30} durationInFrames={30} />
    <Composition id="Banner" component={Banner} width={2560} height={1440} fps={30} durationInFrames={30} />
  </>
);
registerRoot(Raiz);
