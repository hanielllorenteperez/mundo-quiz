// Short vertical de «Mundo Quiz»: 6 países de fácil a imposible, mapa con zoom, bandera ondeando,
// 3 opciones, cuenta atrás de 3 s y respuesta con pin/confeti. Dos tipos: «capital» y «bandera».
// Los tiempos salen del props.json que hace quiz_voz.py (duración real de cada voz).
import React from "react";
import {
  AbsoluteFill, Audio, cancelRender, continueRender, delayRender, Easing, Img, interpolate, random, Sequence, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";
import { Palo, Pose } from "../Palo";
import MAPA from "./mapa.json";

export const FPS = 30;
const s = (seg: number) => Math.round(seg * FPS);
const TINTA = "#17171c";
const FUENTE = "Fredoka, 'Arial Rounded MT Bold', 'Segoe UI', sans-serif";
const NIVEL_COLOR = ["#22c55e", "#14b8a6", "#f59e0b", "#f97316", "#ef4444", "#a21caf"];
const FONDO = [["#1e7be6", "#0b2e66"], ["#0ea5a0", "#06404a"], ["#f2a516", "#6b3a06"], ["#f26b1d", "#6a1d06"], ["#e53b4b", "#5c0a1c"], ["#9b1fc4", "#2a0640"]];

type Ronda = {
  iso: string; pais: string; capital: string; lat: number; lon: number; bandera: string; nivel: string;
  opciones: string[]; correcta: number; trampa: string; dato?: string;
};
export type MundoDatos = {
  receta: { modo: "capital" | "bandera"; musica: string; rondas: Ronda[]; formato?: string; gancho?: string; estilo?: number; vol?: number };
  carpeta: string;
  intro: number;
  outro: number;
  rondas: { q: number; a: number; d?: number }[];
};

// ---------- tiempos ----------
export const tiempos = (d: MundoDatos) => {
  const intro = Math.max(s(2.6), s(d.intro + 0.5));
  let t = intro;
  const r = d.rondas.map((o) => {
    const de = t;
    const q = s(0.25);
    const cuenta = q + s(o.q + 0.1);
    const revela = cuenta + s(3);
    const voz = revela + s(0.25);
    const dato = voz + s(Math.max(o.a + 0.3, 1.2)); // dato curioso
    const dura = o.d ? dato + s(o.d + 0.7) : voz + s(Math.max(o.a + 0.75, 1.9));
    t += dura;
    return { de, q, cuenta, revela, voz, dato, dura };
  });
  const outro = { de: t, dura: s(d.outro + 1.6) };
  return { intro, r, outro, total: t + outro.dura };
};

// La fuente se carga ANTES de dibujar el primer fotograma (si no, en Linux saldría otra letra).
if (typeof window !== "undefined" && typeof FontFace !== "undefined") {
  const espera = delayRender("Cargando Fredoka");
  const ff = new FontFace("Fredoka", `url(${staticFile("quiz/fredoka.ttf")}) format("truetype")`, { weight: "300 700" });
  ff.load().then((f) => { document.fonts.add(f); continueRender(espera); }).catch((e) => cancelRender(e));
}

// tamaño de letra para que un texto quepa en «ancho» px (Fredoka negrita: ≈0,52 em por letra en minúscula, ≈0,68 en MAYÚSCULA)
const cabe = (txt: string, max: number, ancho: number, may = false) => Math.min(max, Math.floor(ancho / ((may ? 0.68 : 0.52) * Math.max(1, txt.length))));

// ---------- mapa ----------
type Pais = { d: string; b: [number, number, number, number] };
const M = MAPA as unknown as { W: number; H: number; latMax: number; latMin: number; paises: Record<string, Pais>; otros: string };
const miller = (lat: number) => {
  const l = Math.max(M.latMin, Math.min(M.latMax, lat));
  return (-M.W / (2 * Math.PI)) * 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * (l * Math.PI) / 180));
};
const Y_TOP = miller(M.latMax);
export const proy = (lon: number, lat: number): [number, number] => [((lon + 180) / 360) * M.W, miller(lat) - Y_TOP];
const TIERRA = Object.values(M.paises).map((p) => p.d).join("") + M.otros;
const RETICULA = (() => {
  let d = "";
  for (let lon = -180; lon <= 180; lon += 20) d += `M${proy(lon, 0)[0]},0V${M.H}`;
  for (let lat = -40; lat <= 80; lat += 20) d += `M0,${proy(0, lat)[1]}H${M.W}`;
  return d;
})();

type Camara = { cx: number; cy: number; z: number }; // z = píxeles de pantalla por unidad del mapa
const camaraPais = (r: Ronda, w: number, h: number): Camara => {
  const p = M.paises[r.iso.toUpperCase()];
  if (!p) {
    const [x, y] = proy(r.lon, r.lat);
    return { cx: x, cy: y, z: 9 };
  }
  const [x0, y0, x1, y1] = p.b;
  const bw = Math.max(x1 - x0, 5), bh = Math.max(y1 - y0, 5);
  const z = Math.min(Math.min((0.52 * w) / bw, (0.52 * h) / bh), 14);
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, z: Math.max(z, w / M.W) };
};
const camaraMundo = (w: number): Camara => ({ cx: M.W / 2, cy: M.H / 2 + 40, z: w / M.W });
const mezcla = (a: Camara, b: Camara, k: number): Camara => ({
  cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k, z: Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * k),
});

const Mapa: React.FC<{ w: number; h: number; cam: Camara; iso?: string; brillo?: number; ronda?: Ronda }> = ({ w, h, cam, iso, brillo = 1, ronda }) => {
  const p = iso ? M.paises[iso.toUpperCase()] : undefined;
  const tr = `translate(${w / 2} ${h / 2}) scale(${cam.z}) translate(${-cam.cx} ${-cam.cy})`;
  const [px, py] = ronda ? proy(ronda.lon, ronda.lat) : [0, 0];
  return (
    <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <radialGradient id="mar" cx="50%" cy="40%" r="75%">
          <stop offset="0%" stopColor="#3b9cf0" />
          <stop offset="100%" stopColor="#14508f" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#mar)" />
      <g transform={tr}>
        <path d={RETICULA} stroke="#ffffff" strokeOpacity={0.09} strokeWidth={1.5} vectorEffect="non-scaling-stroke" fill="none" />
        <path d={TIERRA} fill="#f3e7c4" stroke="#6b5a3a" strokeWidth={1.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {p && (
          <>
            <path d={p.d} fill="none" stroke="#fff6b0" strokeOpacity={0.35 + 0.4 * brillo} strokeWidth={10 + 12 * brillo} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            <path d={p.d} fill="#ffd23f" stroke={TINTA} strokeWidth={3 + 2 * brillo} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </>
        )}
      </g>
      {ronda && iso && !p && (
        <g>
          <circle cx={(px - cam.cx) * cam.z + w / 2} cy={(py - cam.cy) * cam.z + h / 2} r={34 + 26 * brillo} fill="none" stroke="#fff6b0" strokeOpacity={1 - brillo} strokeWidth={8} />
          <circle cx={(px - cam.cx) * cam.z + w / 2} cy={(py - cam.cy) * cam.z + h / 2} r={26} fill="#ffd23f" stroke={TINTA} strokeWidth={7} />
        </g>
      )}
    </svg>
  );
};

// ---------- bandera que ondea ----------
const BanderaOndea: React.FC<{ src: string; w: number; fuerza?: number; mastil?: boolean }> = ({ src, w, fuerza = 1, mastil = false }) => {
  const f = useCurrentFrame();
  const h = w * 0.75;
  const N = 40;
  const sw = w / N;
  return (
    <div style={{ position: "relative", width: w + (mastil ? 40 : 0), height: h + 40 }}>
      {mastil && (
        <>
          <div style={{ position: "absolute", left: 6, top: -10, width: 18, height: h + 260, background: "linear-gradient(90deg,#9aa3ad,#e9eef2,#7d8791)", borderRadius: 9, border: `4px solid ${TINTA}` }} />
          <div style={{ position: "absolute", left: 0, top: -34, width: 30, height: 30, borderRadius: 99, background: "#ffd23f", border: `4px solid ${TINTA}` }} />
        </>
      )}
      {Array.from({ length: N }).map((_, i) => {
        const k = i / (N - 1);
        const fase = f / 4.2 - i * 0.42;
        const dy = Math.sin(fase) * 16 * fuerza * (0.15 + k);
        const luz = Math.cos(fase) * 0.16 * fuerza;
        return (
          <div key={i} style={{ position: "absolute", left: (mastil ? 26 : 0) + i * sw, top: 20 + dy, width: sw + 1.5, height: h, overflow: "hidden" }}>
            <Img src={staticFile(src)} style={{ position: "absolute", left: -i * sw, top: 0, width: w, height: h }} />
            <div style={{ position: "absolute", inset: 0, background: luz > 0 ? `rgba(255,255,255,${luz})` : `rgba(0,0,0,${-luz * 1.3})` }} />
          </div>
        );
      })}
    </div>
  );
};

// ---------- piezas ----------
const Texto: React.FC<{ children: React.ReactNode; size: number; color?: string; borde?: number; style?: React.CSSProperties }> = ({
  children, size, color = "#fff", borde = 0, style,
}) => (
  <div style={{
    fontFamily: FUENTE, fontWeight: 700, fontSize: size, color, lineHeight: 1.05, textAlign: "center",
    fontKerning: "none", fontVariantLigatures: "none", fontFeatureSettings: '"kern" 0, "liga" 0, "calt" 0',
    WebkitTextStroke: borde ? `${borde}px ${TINTA}` : undefined, paintOrder: "stroke fill",
    textShadow: borde ? `0 ${borde * 0.8}px 0 ${TINTA}` : undefined, ...style,
  }}>{children}</div>
);

const Fondo: React.FC<{ n: number }> = ({ n }) => {
  const f = useCurrentFrame();
  const [c1, c2] = FONDO[Math.min(n, FONDO.length - 1)];
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 35%, ${c1} 0%, ${c2} 115%)` }}>
      <svg width={1080} height={1920} style={{ position: "absolute", opacity: 0.13 }}>
        {Array.from({ length: 22 }).map((_, i) => {
          const x = random(`x${i}`) * 1080;
          const y = ((random(`y${i}`) * 2100 - f * (1.2 + random(`v${i}`) * 2.2)) % 2100 + 2100) % 2100 - 90;
          const r = 12 + random(`r${i}`) * 40;
          return random(`k${i}`) > 0.5
            ? <circle key={i} cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeWidth={7} />
            : <path key={i} d={`M ${x - r} ${y} L ${x + r} ${y} M ${x} ${y - r} L ${x} ${y + r}`} stroke="#fff" strokeWidth={8} strokeLinecap="round" />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Logo: React.FC<{ t?: number }> = ({ t = 1 }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 14 * t, background: "#fff", padding: `${10 * t}px ${26 * t}px ${10 * t}px ${12 * t}px`, borderRadius: 999, border: `${6 * t}px solid ${TINTA}`, boxShadow: `0 ${7 * t}px 0 ${TINTA}` }}>
    <Globo size={58 * t} />
    <Texto size={44 * t} color={TINTA}>MUNDO <span style={{ color: "#1e7be6" }}>QUIZ</span></Texto>
  </div>
);

// globo pequeño (dibujo fijo) para el logo
const Globo: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 100 100">
    <circle cx={50} cy={50} r={44} fill="#3b9cf0" stroke={TINTA} strokeWidth={7} />
    <path d="M30 22 q12 -6 20 4 q-4 10 6 14 q10 2 6 14 q-10 6 -18 -2 q-6 -8 -16 -4 q-8 -8 2 -26z M64 60 q10 -4 16 6 q-4 14 -14 16 q-6 -10 -2 -22z" fill="#7bd36b" stroke={TINTA} strokeWidth={4} strokeLinejoin="round" />
  </svg>
);

const BarraNivel: React.FC<{ i: number; total: number; f: number }> = ({ i, total, f }) => (
  <div style={{ position: "absolute", top: 70, left: 0, width: 1080, display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <Logo t={0.82} />
      <div style={{
        background: NIVEL_COLOR[i], border: `6px solid ${TINTA}`, borderRadius: 999, padding: "6px 28px", boxShadow: `0 7px 0 ${TINTA}`,
        transform: `scale(${spring({ frame: f - 4, fps: FPS, config: { damping: 8 } })}) rotate(${Math.sin(f / 6) * 2}deg)`,
      }}>
        <Texto size={40} borde={5}>{i + 1}/{total} · {["FÁCIL", "MEDIO", "DIFÍCIL", "MUY DIFÍCIL", "EXPERTO", "IMPOSIBLE"][i]}</Texto>
      </div>
    </div>
    <div style={{ display: "flex", gap: 10 }}>
      {Array.from({ length: total }).map((_, k) => (
        <div key={k} style={{
          width: 120, height: 22, borderRadius: 99, border: `5px solid ${TINTA}`,
          background: k <= i ? NIVEL_COLOR[k] : "rgba(255,255,255,.3)",
          transform: k === i ? `scaleY(${1 + 0.25 * Math.max(0, Math.sin(f / 4))})` : undefined,
        }} />
      ))}
    </div>
  </div>
);

const Confeti: React.FC<{ desde: number; x: number; y: number }> = ({ desde, x: x0, y: y0 }) => {
  const f = useCurrentFrame() - desde;
  if (f < 0 || f > 55) return null;
  const colores = ["#ffd23f", "#ff5c8a", "#3a86ff", "#2ec4b6", "#fff", "#ff9f1c"];
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
      {Array.from({ length: 60 }).map((_, i) => {
        const ang = random(`a${i}`) * Math.PI * 2;
        const vel = 12 + random(`s${i}`) * 24;
        const x = x0 + Math.cos(ang) * vel * f;
        const y = y0 + Math.sin(ang) * vel * f * 0.8 + 0.9 * f * f;
        return <rect key={i} x={x} y={y} width={16} height={28} rx={4} fill={colores[i % colores.length]}
          transform={`rotate(${f * 14 + i * 37} ${x + 8} ${y + 14})`} opacity={interpolate(f, [35, 55], [1, 0], { extrapolateLeft: "clamp" })} />;
      })}
    </svg>
  );
};

const Pin: React.FC<{ x: number; y: number; k: number; nombre: string }> = ({ x, y, k, nombre }) => {
  const caida = (1 - k) * -260;
  const txt = cabe(nombre, 50, 480);
  return (
    <>
      <svg width={120} height={150} style={{ position: "absolute", left: x - 60, top: y - 140 + caida, overflow: "visible" }}>
        <ellipse cx={60} cy={142} rx={22 * k} ry={7 * k} fill="rgba(0,0,0,.35)" />
        <path d="M60 140 C 40 104 18 86 18 58 A 42 42 0 1 1 102 58 C 102 86 80 104 60 140 Z" fill="#ff3b5c" stroke={TINTA} strokeWidth={7} />
        <circle cx={60} cy={58} r={16} fill="#fff" stroke={TINTA} strokeWidth={5} />
      </svg>
      <div style={{
        position: "absolute", left: Math.min(Math.max(x - 300, 10), 360), width: 600, top: y + 14, display: "flex", justifyContent: "center",
        opacity: interpolate(k, [0.7, 1], [0, 1], { extrapolateLeft: "clamp" }), transform: `scale(${0.6 + 0.4 * k})`,
      }}>
        <div style={{ background: "#fff", border: `6px solid ${TINTA}`, borderRadius: 22, padding: "4px 24px", boxShadow: `0 7px 0 ${TINTA}` }}>
          <Texto size={txt} color={TINTA}>★ {nombre}</Texto>
        </div>
      </div>
    </>
  );
};

const Opcion: React.FC<{ txt: string; letra: string; i: number; f: number; t: ReturnType<typeof tiempos>["r"][number]; buena: boolean }> = ({ txt, letra, i, f, t, buena }) => {
  const entra = spring({ frame: f - 6 - i * 4, fps: FPS, config: { damping: 13, stiffness: 140 } });
  const rev = f >= t.revela;
  const k = rev ? spring({ frame: f - t.revela - (buena ? 0 : 3), fps: FPS, config: { damping: 8 } }) : 0;
  const tiembla = rev && !buena ? Math.sin((f - t.revela) * 2.2) * 14 * Math.max(0, 1 - (f - t.revela) / 12) : 0;
  const fondo = rev ? (buena ? "#2fd36b" : "#ff4d5e") : "#fff";
  const colorLetra = ["#1e7be6", "#f59e0b", "#a21caf"][i];
  return (
    <div style={{
      position: "absolute", left: 60, top: 1236 + i * 132, width: 840, height: 112, borderRadius: 30, background: fondo,
      border: `7px solid ${TINTA}`, boxShadow: `0 10px 0 ${TINTA}`, display: "flex", alignItems: "center", gap: 22, padding: "0 22px",
      transform: `translateX(${(1 - entra) * 1100 + tiembla}px) scale(${buena && rev ? 1 + 0.07 * k : 1})`,
      opacity: rev && !buena ? interpolate(f - t.revela, [10, 20], [1, 0.6], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1,
    }}>
      <div style={{ width: 72, height: 72, borderRadius: 99, background: rev ? "#fff" : colorLetra, border: `6px solid ${TINTA}`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Texto size={44} color={rev ? TINTA : "#fff"}>{rev ? (buena ? "✓" : "✗") : letra}</Texto>
      </div>
      <Texto size={cabe(txt, 62, 680)} color={rev ? "#fff" : TINTA} borde={rev ? 4 : 0} style={{ flex: 1, textAlign: "left", whiteSpace: "nowrap" }}>{txt}</Texto>
    </div>
  );
};

const Cuenta: React.FC<{ f: number; t: ReturnType<typeof tiempos>["r"][number] }> = ({ f, t }) => {
  if (f < t.cuenta || f >= t.revela) return null;
  const restante = 3 - (f - t.cuenta) / FPS;
  const num = Math.ceil(restante);
  const color = num === 3 ? "#22c55e" : num === 2 ? "#ffd23f" : "#ff4d4d";
  const latido = 1 + 0.18 * Math.max(0, 1 - ((f - t.cuenta) % FPS) / 7);
  const entra = spring({ frame: f - t.cuenta, fps: FPS, config: { damping: 9 } });
  return (
    <svg width={210} height={210} style={{ position: "absolute", left: 862, top: 1012, transform: `scale(${latido * entra})` }}>
      <circle cx={105} cy={105} r={92} fill="#fff" stroke={TINTA} strokeWidth={9} />
      <circle cx={105} cy={105} r={74} fill="none" stroke={color} strokeWidth={22} strokeLinecap="round"
        strokeDasharray={2 * Math.PI * 74} strokeDashoffset={2 * Math.PI * 74 * (1 - restante / 3)} transform="rotate(-90 105 105)" />
      <text x={105} y={138} textAnchor="middle" fontFamily={FUENTE} fontWeight={700} fontSize={96} fill={TINTA}>{num}</text>
    </svg>
  );
};

// ---------- una ronda ----------
const PANEL = { x: 50, y: 250, w: 980, h: 760 };

const RondaV: React.FC<{ d: MundoDatos; i: number; t: ReturnType<typeof tiempos>["r"][number] }> = ({ d, i, t }) => {
  const f = useCurrentFrame();
  const r = d.receta.rondas[i];
  const modo = d.receta.modo;
  const rev = f >= t.revela;
  const entraPanel = spring({ frame: f, fps: FPS, config: { damping: 12, stiffness: 120 } });
  const mundo = camaraMundo(PANEL.w);
  const pais = camaraPais(r, PANEL.w, PANEL.h);
  // capital: zoom al empezar · bandera: zoom al revelar
  const kz = modo === "capital"
    ? interpolate(f, [s(0.15), s(1.05)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) })
    : interpolate(f, [t.revela, t.revela + s(0.9)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const cam = mezcla(mundo, pais, kz);
  const brillo = 0.5 + 0.5 * Math.sin(f / 4);
  const verMapa = modo === "capital" || rev;
  const [px, py] = proy(r.lon, r.lat);
  const pinX = PANEL.x + (px - cam.cx) * cam.z + PANEL.w / 2;
  const pinY = PANEL.y + (py - cam.cy) * cam.z + PANEL.h / 2;
  const kPin = spring({ frame: f - t.revela, fps: FPS, config: { damping: 10, stiffness: 150 } });
  const flagGrande = modo === "bandera" ? interpolate(f, [t.revela, t.revela + s(0.5)], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 0;
  const pregunta = modo === "capital" ? "¿CUÁL ES SU CAPITAL?" : "¿DE QUÉ PAÍS ES ESTA BANDERA?";
  const nombreBanner = modo === "capital" ? r.pais : rev ? r.pais : "???";
  const kBanner = modo === "capital" ? spring({ frame: f - s(0.6), fps: FPS, config: { damping: 10 } }) : rev ? spring({ frame: f - t.revela, fps: FPS, config: { damping: 9 } }) : 1;

  return (
    <AbsoluteFill>
      <Fondo n={i} />
      <BarraNivel i={i} total={d.receta.rondas.length} f={f} />
      {/* panel: mapa y/o bandera grande */}
      <div style={{
        position: "absolute", left: PANEL.x, top: PANEL.y, width: PANEL.w, height: PANEL.h, borderRadius: 48, overflow: "hidden",
        border: `9px solid ${TINTA}`, boxShadow: `0 14px 0 ${TINTA}`, transform: `scale(${0.6 + 0.4 * entraPanel}) rotate(${(1 - entraPanel) * -6}deg)`,
        background: modo === "bandera" && !rev ? "linear-gradient(180deg,#bfe6ff,#f1fbff)" : "#14508f",
      }}>
        {verMapa && <Mapa w={PANEL.w - 18} h={PANEL.h - 18} cam={cam} iso={r.iso} brillo={brillo} ronda={r} />}
        {modo === "bandera" && flagGrande > 0 && (
          <div style={{
            position: "absolute", left: 0, top: 0, width: PANEL.w - 18, height: PANEL.h - 18, display: "flex", alignItems: "center", justifyContent: "center",
            opacity: flagGrande, transform: `scale(${0.4 + 0.6 * flagGrande})`, background: rev ? "rgba(191,230,255,.6)" : undefined,
          }}>
            <div style={{ transform: `translateY(-30px) rotate(${Math.sin(f / 20) * 2}deg)` }}>
              <BanderaOndea src={r.bandera} w={700} fuerza={1.2} mastil />
            </div>
          </div>
        )}
        {modo === "capital" && (
          <div style={{ position: "absolute", left: 20, top: 20, transform: `scale(${spring({ frame: f - s(0.4), fps: FPS, config: { damping: 9 } })})`, transformOrigin: "0 0" }}>
            <div style={{ filter: `drop-shadow(0 0 2px ${TINTA}) drop-shadow(0 0 2px ${TINTA}) drop-shadow(0 7px 0 rgba(0,0,0,.45))` }}>
              <BanderaOndea src={r.bandera} w={260} fuerza={0.8} />
            </div>
          </div>
        )}
      </div>
      {rev && modo === "capital" && kPin > 0.01 && <Pin x={pinX} y={pinY} k={kPin} nombre={r.capital} />}
      {/* nombre del país */}
      <div style={{ position: "absolute", top: 960, left: 20, width: 860, display: "flex", justifyContent: "center" }}>
        <div style={{
          background: rev && modo === "bandera" ? "#2fd36b" : "#ffd23f", border: `8px solid ${TINTA}`, borderRadius: 28, padding: "2px 46px",
          boxShadow: `0 10px 0 ${TINTA}`, transform: `scale(${kBanner}) rotate(${(1 - kBanner) * 8 - 2}deg)`, maxWidth: 840,
        }}>
          <Texto size={cabe(nombreBanner, 92, 730, true)} color={TINTA} style={{ whiteSpace: "nowrap", letterSpacing: 3 }}>{nombreBanner.toUpperCase()}</Texto>
        </div>
      </div>
      <div style={{ position: "absolute", top: 1130, width: 820, left: 30, opacity: interpolate(f, [s(0.3), s(0.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
        <Texto size={cabe(pregunta, 60, 800, true)} borde={7}>{pregunta}</Texto>
      </div>
      {d.receta.formato === "abierto" ? (
        <Texto size={rev ? cabe(r.opciones[r.correcta], 100, 900) : 84} borde={8} color={rev ? "#ffd23f" : "#fff"} style={{ position: "absolute", top: 1340, width: 1080 }}>{rev ? r.opciones[r.correcta] : "¿Lo sabes?"}</Texto>
      ) : r.opciones.map((o, k) => <Opcion key={k} txt={o} letra={"ABC"[k]} i={k} f={f} t={t} buena={k === r.correcta} />)}
      {r.dato && d.rondas[i].d && f >= t.dato ? (
        <div style={{ position: "absolute", left: 30, top: 1225, width: 1020, height: 400, background: "#fff", border: `8px solid ${TINTA}`, borderRadius: 40, boxShadow: `0 12px 0 ${TINTA}`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 22, padding: "0 44px", boxSizing: "border-box", transform: `scale(${spring({ frame: f - t.dato, fps: FPS, config: { damping: 12 } })})` }}>
          <Texto size={cabe(r.opciones[r.correcta], 66, 820)} color="#16a34a">{r.opciones[r.correcta]}</Texto>
          <Texto size={52} color={TINTA} style={{ lineHeight: 1.2 }}>{r.dato}</Texto>
        </div>
      ) : null}
      {r.dato && d.rondas[i].d ? <Sequence from={t.dato}><Audio src={staticFile(`${d.carpeta}/d${i + 1}.mp3`)} /></Sequence> : null}
      <Cuenta f={f} t={t} />
      <Confeti desde={t.revela} x={480} y={d.receta.formato === "abierto" ? 1400 : 1290 + r.correcta * 132} />
      <Sequence from={0} durationInFrames={s(0.3)}><Audio src={staticFile(`${d.carpeta}/pop.wav`)} volume={0.6} /></Sequence>
      <Sequence from={t.q}><Audio src={staticFile(`${d.carpeta}/q${i + 1}.mp3`)} /></Sequence>
      {[0, 1, 2].map((k) => (
        <Sequence key={k} from={t.cuenta + k * FPS} durationInFrames={s(0.3)}><Audio src={staticFile(`${d.carpeta}/tic.wav`)} volume={0.8} /></Sequence>
      ))}
      <Sequence from={t.revela} durationInFrames={s(0.6)}><Audio src={staticFile(`${d.carpeta}/ding.wav`)} volume={0.7} /></Sequence>
      <Sequence from={t.revela + 3} durationInFrames={s(0.4)}><Audio src={staticFile(`${d.carpeta}/error.wav`)} volume={0.35} /></Sequence>
      <Sequence from={t.voz}><Audio src={staticFile(`${d.carpeta}/a${i + 1}.mp3`)} /></Sequence>
    </AbsoluteFill>
  );
};

// ---------- Palo explorador ----------
const POSES: Record<string, Pose> = {
  celebra: { bi: [-125, -155], bd: [125, 155], pi: [-18, -8], pd: [18, 8] },
  saluda: { bi: [-20, -8], bd: [110, 160], pi: [-12, -6], pd: [12, 6] },
};
const Sombrero: React.FC<{ x: number; y: number; t: number }> = ({ x, y, t }) => (
  <g transform={`translate(${x} ${y}) scale(${t})`}>
    <path d="M -62 -418 Q -60 -488 0 -490 Q 60 -488 62 -418 Z" fill="#d9a55b" stroke={TINTA} strokeWidth={10} strokeLinejoin="round" />
    <path d="M -60 -432 Q 0 -420 60 -432 L 62 -414 Q 0 -402 -62 -414 Z" fill="#8a5a2b" stroke={TINTA} strokeWidth={6} />
    <ellipse cx={0} cy={-412} rx={112} ry={20} fill="#e8b96a" stroke={TINTA} strokeWidth={10} />
  </g>
);
const PaloExplorador: React.FC<{ x: number; y: number; t: number; pose: Pose; habla: boolean }> = ({ x, y, t, pose, habla }) => (
  <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
    <Palo x={x} y={y} t={t} pose={pose} cara="feliz" habla={habla} />
    <Sombrero x={x} y={y} t={t} />
  </svg>
);

// ---------- inicio y final ----------
const Inicio: React.FC<{ d: MundoDatos }> = ({ d }) => {
  const f = useCurrentFrame();
  const e = spring({ frame: f, fps: FPS, config: { damping: 10 } });
  const modo = d.receta.modo;
  const R = 330; // radio del globo
  const z = (2 * R) / (M.H * 0.92);
  const giro = (f * 26) % (M.W * z);
  return (
    <AbsoluteFill>
      <Fondo n={0} />
      <div style={{ position: "absolute", top: 110, width: 1080, display: "flex", justifyContent: "center", transform: `scale(${e})` }}>
        <Logo t={1.5} />
      </div>
      {/* globo que gira */}
      <div style={{ position: "absolute", left: 540 - R, top: 330, width: 2 * R, height: 2 * R, borderRadius: "50%", overflow: "hidden", border: `10px solid ${TINTA}`, boxShadow: "0 0 60px rgba(120,200,255,.7)", transform: `scale(${spring({ frame: f - 3, fps: FPS, config: { damping: 11 } })})`, background: "#14508f" }}>
        <svg width={2 * R} height={2 * R}>
          <g transform={`translate(${-giro} ${R - (M.H * z) / 2 + 10}) scale(${z})`}>
            {[0, 1, 2].map((k) => (
              <path key={k} transform={`translate(${k * M.W} 0)`} d={TIERRA} fill="#7bd36b" stroke="#2c6b2a" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        </svg>
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.45) 0%, rgba(255,255,255,0) 35%, rgba(0,0,0,.55) 100%)" }} />
      </div>
      <div style={{ position: "absolute", top: 1040, width: 1080, transform: `scale(${spring({ frame: f - 8, fps: FPS, config: { damping: 9 } })})` }}>
        <Texto size={96} borde={9}>{modo === "capital" ? "CAPITALES" : "BANDERAS"}</Texto>
        <Texto size={60} borde={6} color="#ffd23f" style={{ marginTop: 10 }}>de fácil a IMPOSIBLE</Texto>
      </div>
      <div style={{ position: "absolute", top: 1290, width: 1080, display: "flex", justifyContent: "center", transform: `scale(${spring({ frame: f - 16, fps: FPS, config: { damping: 8 } }) * (1 + 0.05 * Math.sin(f / 4))}) rotate(-3deg)` }}>
        <div style={{ background: "#ff3b5c", border: `8px solid ${TINTA}`, borderRadius: 30, padding: "10px 40px", boxShadow: `0 10px 0 ${TINTA}` }}>
          <Texto size={58} borde={5}>{d.receta.gancho || "¿Llegas a la 6?"}</Texto>
        </div>
      </div>
      <PaloExplorador x={890} y={1760} t={0.55} pose={POSES.saluda} habla={f < s(d.intro)} />
      <Audio src={staticFile(`${d.carpeta}/intro.mp3`)} />
    </AbsoluteFill>
  );
};

const Final: React.FC<{ d: MundoDatos }> = ({ d }) => {
  const f = useCurrentFrame();
  const rs = d.receta.rondas;
  const modo = d.receta.modo;
  return (
    <AbsoluteFill>
      <Fondo n={5} />
      <div style={{ position: "absolute", top: 130, width: 1080, transform: `scale(${spring({ frame: f, fps: FPS, config: { damping: 10 } })})` }}>
        <Texto size={104} borde={9}>¿Cuántas<br />acertaste?</Texto>
      </div>
      <div style={{ position: "absolute", top: 420, left: 70, width: 860, display: "flex", flexDirection: "column", gap: 14 }}>
        {rs.map((r, i) => {
          const sp = spring({ frame: f - 5 - i * 4, fps: FPS, config: { damping: 12 } });
          const txt = modo === "capital" ? r.capital : r.pais;
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 20, background: "#fff", border: `6px solid ${TINTA}`, borderRadius: 26, padding: "8px 20px", transform: `translateX(${(1 - sp) * 1000}px)` }}>
              <Img src={staticFile(r.bandera)} style={{ width: 96, height: 72, borderRadius: 8, border: `3px solid ${TINTA}`, objectFit: "cover" }} />
              <Texto size={cabe(modo === "capital" ? r.pais : NIVELES_CORTOS[i], 40, 300)} color="#555" style={{ flex: 1, textAlign: "left", whiteSpace: "nowrap" }}>{modo === "capital" ? r.pais : NIVELES_CORTOS[i]}</Texto>
              <Texto size={cabe(txt, 50, 400)} color={TINTA} style={{ whiteSpace: "nowrap" }}>{txt}</Texto>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 1170, width: 1080, display: "flex", justifyContent: "center", gap: 14 }}>
        {[["0-2", "TURISTA", "#9aa3ad"], ["3-4", "VIAJERO", "#14b8a6"], ["5-6", "GENIO", "#ffd23f"]].map(([n, txt, c], k) => (
          <div key={k} style={{ background: c, border: `6px solid ${TINTA}`, borderRadius: 22, padding: "6px 20px", transform: `scale(${spring({ frame: f - 30 - k * 5, fps: FPS, config: { damping: 9 } })})` }}>
            <Texto size={38} color={TINTA}>{n} · {txt}</Texto>
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", top: 1320, width: 1080, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <Texto size={52} borde={6}>Escríbelo en los comentarios</Texto>
        <div style={{ background: "#ff0000", border: `7px solid ${TINTA}`, borderRadius: 26, padding: "12px 46px", boxShadow: `0 9px 0 ${TINTA}`, transform: `scale(${1 + 0.06 * Math.sin(f / 4)})` }}>
          <Texto size={64}>SUSCRÍBETE</Texto>
        </div>
      </div>
      <PaloExplorador x={150} y={1800} t={0.5} pose={POSES.celebra} habla={f < s(d.outro)} />
      <Audio src={staticFile(`${d.carpeta}/outro.mp3`)} />
    </AbsoluteFill>
  );
};
const NIVELES_CORTOS = ["Fácil", "Medio", "Difícil", "Muy difícil", "Experto", "Imposible"];

// barrido de transición entre rondas
const Barrido: React.FC<{ en: number; color: string }> = ({ en, color }) => {
  const f = useCurrentFrame();
  if (f < en - 7 || f > en + 7) return null;
  const x = interpolate(f, [en - 7, en + 7], [1300, -1500]);
  return <div style={{ position: "absolute", top: -200, left: x, width: 1300, height: 2400, background: color, transform: "skewX(-14deg)", borderLeft: `14px solid ${TINTA}`, borderRight: `14px solid ${TINTA}` }} />;
};

// ---------- vídeo completo ----------
export const Mundo: React.FC<{ d: MundoDatos }> = ({ d }) => {
  const t = tiempos(d);
  const bordes = [...t.r.map((o) => o.de), t.outro.de];
  return (
    <AbsoluteFill style={{ background: "#111" }}>
      <style>{`@font-face{font-family:Fredoka;src:url(${staticFile("quiz/fredoka.ttf")}) format("truetype");font-weight:300 700;}`}</style>
      <Sequence durationInFrames={t.intro}><Inicio d={d} /></Sequence>
      {t.r.map((o, i) => (
        <Sequence key={i} from={o.de} durationInFrames={o.dura}><RondaV d={d} i={i} t={o} /></Sequence>
      ))}
      <Sequence from={t.outro.de} durationInFrames={t.outro.dura}><Final d={d} /></Sequence>
      {bordes.map((b, k) => <Barrido key={k} en={b} color={NIVEL_COLOR[Math.min(k, 5)]} />)}
      {bordes.map((b, k) => (
        <Sequence key={`w${k}`} from={Math.max(0, b - 7)} durationInFrames={s(0.4)}><Audio src={staticFile(`${d.carpeta}/whoosh.wav`)} volume={0.6} /></Sequence>
      ))}
      <Audio loop src={staticFile(`quiz/${d.receta.musica}`)}
        volume={(f) => (t.r.some((o) => f >= o.de + o.voz - 3 && f < o.de + o.dura) ? 0.05 : 0.11) * (d.receta.vol ?? 1)} />
    </AbsoluteFill>
  );
};
