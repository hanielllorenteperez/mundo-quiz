# -*- coding: utf-8 -*-
"""Fábrica del canal «Mundo Quiz» (países, capitales y banderas) — gratis, sin IAs de pago.

  python quiz/fabrica_quiz.py comprobar        -> revisa la lista y baja todas las banderas
  python quiz/fabrica_quiz.py preparar 6       -> elige 6 Shorts nuevos (6 países cada uno, de fácil a imposible)
                                                  y deja sus recetas en quiz/hoy/*.json + banderas en public/banderas/

Se alternan dos tipos de Short: «capital» (¿capital de X?) y «bandera» (¿de qué país es esta bandera?).
Los países salen de quiz/paises.txt. Los ya usados (por tipo) se apuntan en quiz/estado-bot.json
(lo hace subir_quiz.py al subir cada Short). Cada nivel de dificultad empieza otra vuelta cuando se gasta.
"""
import json
import random
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

AQUI = Path(__file__).resolve().parent          # maquina/quiz
RAIZ = AQUI.parent                              # maquina
LISTA = AQUI / "paises.txt"
ESTADO = AQUI / "estado-bot.json"
HOY = AQUI / "hoy"
BANDERAS = RAIZ / "public" / "banderas"
FLAGS = "https://cdn.jsdelivr.net/gh/lipis/flag-icons@7.2.3/flags/4x3/"
# varias pistas por turno (13/12): la misma música en todos los vídeos cuenta como contenido repetitivo
# (archivo, nombre para el crédito, volumen para que suenen igual)
MUSICAS = [
    ("monkeys-spinning-monkeys.mp3", "Monkeys Spinning Monkeys", 1.0),
    ("gracia--mischief-maker.mp3", "Mischief Maker", 0.5),
    ("sneaky-snitch.mp3", "Sneaky Snitch", 0.88),
    ("investigations.mp3", "Investigations", 1.14),
]
DATOS = dict(l.strip().split("|", 1) for l in (AQUI / "datos.txt").read_text(encoding="utf-8").splitlines()
             if "|" in l and not l.startswith("#"))
VOZ = "es-ES-AlvaroNeural"   # elegida por Haniel (11/12/2026)
RITMO = "+6%"
DIFICULTADES = [1, 2, 3, 4, 5, 5]
NIVELES = ["FÁCIL", "MEDIO", "DIFÍCIL", "MUY DIFÍCIL", "EXPERTO", "IMPOSIBLE"]
# banderas casi iguales: nunca juntas en el mismo «¿de qué país es?»
PARECIDAS = [{"td", "ro"}, {"id", "mc", "pl"}, {"au", "nz"}, {"ie", "ci"}, {"co", "ec", "ve"}, {"nl", "lu"},
             {"ru", "si", "sk", "rs"}, {"ml", "sn", "gn"}, {"no", "is"}, {"ht", "li"}, {"qa", "bh"}, {"dz", "pk"}]


# ---------- lista de países ----------
def cargar_lista():
    paises, vistos = [], set()
    for n, linea in enumerate(LISTA.read_text(encoding="utf-8").splitlines(), 1):
        linea = linea.strip()
        if not linea or linea.startswith("#"):
            continue
        p = [x.strip() for x in linea.split("|")]
        if len(p) < 7:
            print(f"  línea {n} mal escrita (necesita 7 u 8 partes): {linea}")
            continue
        iso = p[0].lower()
        if iso in vistos:
            print(f"  línea {n}: «{iso}» está repetido, se ignora")
            continue
        vistos.add(iso)
        paises.append({"iso": iso, "pais": p[1], "capital": p[2], "cont": p[3], "dif": int(p[4]),
                       "lat": float(p[5]), "lon": float(p[6]), "trampa": p[7] if len(p) > 7 else ""})
    return paises


def leer_estado():
    if ESTADO.exists():
        return json.loads(ESTADO.read_text(encoding="utf-8"))
    return {"ciclo": 1, "usadas": [], "shorts": []}


def guardar_estado(e):
    ESTADO.write_text(json.dumps(e, ensure_ascii=False, indent=1), encoding="utf-8")


# ---------- banderas (flag-icons, MIT) ----------
def conseguir_bandera(iso):
    BANDERAS.mkdir(parents=True, exist_ok=True)
    destino = BANDERAS / f"{iso}.svg"
    if destino.exists() and destino.stat().st_size > 100:
        return f"banderas/{iso}.svg"
    for _ in range(3):
        try:
            req = urllib.request.Request(FLAGS + f"{iso}.svg", headers={"User-Agent": "mundo-quiz-bot"})
            with urllib.request.urlopen(req, timeout=30) as r:
                datos = r.read()
            if b"<svg" in datos[:400]:
                destino.write_bytes(datos)
                return f"banderas/{iso}.svg"
        except Exception:
            time.sleep(2)
    return None


def parecida(a, b):
    return any(a in g and b in g for g in PARECIDAS)


# ---------- elegir ----------
def elegir_paises(paises, usadas, modo, rnd, cont=None):
    """6 países (dificultad 1,2,3,4,5,5), sin repetir los ya usados en este tipo de Short."""
    elegidos = []
    for dif in DIFICULTADES:
        pool = [p for p in paises if p["dif"] == dif and p not in elegidos and (not cont or p["cont"] == cont)]
        if not pool:   # tema de un continente sin ese nivel: cualquiera del continente
            pool = [p for p in paises if p not in elegidos and (not cont or p["cont"] == cont)]
        libres = [p for p in pool if f"{modo}:{p['iso']}" not in usadas]
        if not libres:  # se gastó este nivel: otra vuelta solo para él
            for p in pool:
                usadas.discard(f"{modo}:{p['iso']}")
            libres = pool
        # no repetir continente dos veces seguidas si se puede
        cont_prev = elegidos[-1]["cont"] if elegidos else None
        mejor = [p for p in libres if p["cont"] != cont_prev] or libres
        p = rnd.choice(mejor)
        elegidos.append(p)
        usadas.add(f"{modo}:{p['iso']}")
    return elegidos


def opciones(p, paises, modo, rnd):
    """3 opciones (la buena + 2 falsas del mismo continente, de dificultad parecida). Devuelve (lista, índice bueno)."""
    if modo == "capital":
        falsas = [p["trampa"]] if p["trampa"] else []
        cand = [q for q in paises if q["iso"] != p["iso"] and q["cont"] == p["cont"] and abs(q["dif"] - p["dif"]) <= 1]
        if len(cand) < 3:
            cand = [q for q in paises if q["iso"] != p["iso"] and q["cont"] == p["cont"]] or [q for q in paises if q["iso"] != p["iso"]]
        rnd.shuffle(cand)
        for q in cand:
            if len(falsas) >= 2:
                break
            if q["capital"] not in falsas and q["capital"] != p["capital"] and q["capital"] != p["pais"] and q["capital"] != q["pais"]:
                falsas.append(q["capital"])
        buena = p["capital"]
    else:
        falsas = []
        cand = [q for q in paises if q["iso"] != p["iso"] and q["cont"] == p["cont"] and abs(q["dif"] - p["dif"]) <= 1 and not parecida(q["iso"], p["iso"])]
        if len(cand) < 2:
            cand = [q for q in paises if q["iso"] != p["iso"] and q["cont"] == p["cont"] and not parecida(q["iso"], p["iso"])]
        rnd.shuffle(cand)
        for q in cand:
            if len(falsas) >= 2:
                break
            if all(not parecida(q["iso"], f["iso"]) for f in falsas):
                falsas.append(q)
        falsas = [q["pais"] for q in falsas]
        buena = p["pais"]
    todas = [buena] + falsas[:2]
    rnd.shuffle(todas)
    return todas, todas.index(buena)


def sin_repetir(opciones, previos, rnd):
    """Un título que no se haya usado en los últimos 60 Shorts (ni en esta tanda)."""
    libres = [t for t in opciones if t not in previos]
    t = rnd.choice(libres or opciones)
    previos.add(t)
    return t


CONTINENTES = {"eu": "Europa", "sa": "Sudamérica", "as": "Asia", "af": "África", "na": "Norteamérica y el Caribe"}


def textos(modo, rondas, rnd, previos=None, formato="opciones", cont=None):
    previos = set() if previos is None else previos
    cosa = "capitales" if modo == "capital" else "banderas"
    lugar = CONTINENTES.get(cont)
    if modo == "capital":
        intro = rnd.choice(["Seis capitales, de fácil a imposible. ¡Vamos!",
                            "¿Cuántas capitales te sabes? ¡Tres segundos cada una!",
                            "Ponte a prueba: seis países y sus capitales.",
                            "La primera es regalo. La última, casi nadie. ¡Capitales!",
                            "Reto de capitales. ¡Apunta tus aciertos!"])
    else:
        intro = rnd.choice(["Seis banderas, de fácil a imposible. ¡Vamos!",
                            "¿Reconoces estas banderas? ¡Tres segundos cada una!",
                            "Mira bien los colores. ¿De qué país son?",
                            "La primera es regalo. La última, casi nadie. ¡Banderas!",
                            "Reto de banderas. ¡Apunta tus aciertos!"])
    if lugar:
        intro = f"Hoy toca {lugar}. ¡Seis {cosa}, de fácil a difícil!"
    if formato == "abierto":
        intro = f"Modo difícil: hoy sin opciones. ¡Seis {cosa}" + (f" de {lugar}!" if lugar else "!")
    outro = rnd.choice(["¿Cuántas acertaste? ¡Escríbelo abajo y suscríbete!",
                        "¿Cuántas sabías? ¡Cuéntamelo y suscríbete para más!",
                        "¿Cuál te costó más? ¡Te leo en los comentarios!",
                        "Deja tu puntuación abajo y vuelve por el siguiente reto."])
    for i, r in enumerate(rondas):
        if modo == "capital":
            base = f"¿Capital de {r['pais']}?"
            if i == 5:
                base = f"¡Imposible! ¿Capital de {r['pais']}?"
            r["pregunta"] = base
            r["respuesta"] = f"¡{r['capital']}!"
            if r["trampa"] and r["trampa"] in r["opciones"]:
                r["respuesta"] = f"¡{r['capital']}! No es {r['trampa']}."
        else:
            if i == 0:
                r["pregunta"] = "¿De qué país es esta bandera?"
            elif i == 5:
                r["pregunta"] = "¡Imposible! ¿Y esta?"
            else:
                r["pregunta"] = rnd.choice(["¿Y esta bandera?", "¿De qué país es esta?", "¿Y esta?", "¿Esta cuál es?"])
            r["respuesta"] = f"¡{r['pais']}!"
    ultima = rondas[-1]
    n3, n4 = rondas[2]["pais"], rondas[3]["pais"]
    if modo == "capital":
        titulos = [f"¿Sabes la capital de {ultima['pais']}? 🌍 6 capitales",
                   "Quiz de capitales: de FÁCIL a IMPOSIBLE 🌍 ¿Cuántas aciertas?",
                   f"¿Capital de {n4}? 🤔 Tienes 3 segundos",
                   "¿Cuántas capitales del mundo te sabes? 🌍",
                   f"¿Y la capital de {n3}? 🗺️ Reto de geografía",
                   f"Casi nadie sabe la capital de {ultima['pais']} 🤯",
                   "6 capitales, 3 segundos cada una ⏱️",
                   "Examen de geografía: capitales del mundo 📝",
                   f"De {rondas[0]['pais']} a {ultima['pais']}: ¿sabes sus capitales? 🌎",
                   "Si aciertas las 6 capitales, sabes mucho 🧠",
                   f"Capitales: ¿llegas hasta {ultima['pais']}? 🏁"]
        if lugar:
            titulos = [f"Capitales de {lugar} 🌍 ¿Cuántas te sabes?", f"Reto {lugar}: 6 capitales en 3 segundos ⏱️",
                       f"¿Conoces las capitales de {lugar}? 🗺️", f"Especial {lugar}: ¿sabes la capital de {n4}? 🤔"]
        tags_extra = ["capitales del mundo", "quiz de capitales", "adivina la capital", "capitales"]
        hashtags = "#capitales #geografia #quiz #shorts"
    else:
        titulos = ["¿De qué país es esta bandera? 🌍 6 retos",
                   "Quiz de banderas: de FÁCIL a IMPOSIBLE 🏳️ ¿Cuántas aciertas?",
                   "¿Reconoces estas 6 banderas? 🌍 Reto de 3 segundos",
                   "Adivina la bandera en 3 segundos 🏳️ ¿Llegas a la última?",
                   "La última bandera casi nadie la sabe 🤯",
                   "¿Cuántas banderas del mundo conoces? 🚩",
                   "Examen de banderas 📝 ¿Apruebas?",
                   "Si aciertas las 6 banderas, sabes mucho 🧠",
                   "6 banderas, 6 países, 3 segundos ⏱️",
                   "¿Ojo de experto? Adivina las banderas 👀",
                   "Banderas que confunden 🏳️ ¿Cuántas sabes?"]
        if lugar:
            titulos = [f"Banderas de {lugar} 🌍 ¿Cuántas reconoces?", f"Reto {lugar}: 6 banderas en 3 segundos ⏱️",
                       f"¿Te sabes las banderas de {lugar}? 🚩", f"Especial {lugar}: adivina la bandera 🗺️"]
        tags_extra = ["banderas del mundo", "quiz de banderas", "adivina la bandera", "banderas"]
        hashtags = "#banderas #geografia #quiz #shorts"
    if formato == "abierto":
        titulos = [f"{t} (sin opciones)" for t in titulos]
    titulo = sin_repetir(titulos, previos, rnd)
    titulo = (titulo + " #shorts")[:100]
    lista = "\n".join(f"{i + 1}. {r['pais']} → {r['capital']}" for i, r in enumerate(rondas))
    descripcion = (
        rnd.choice(["¿Cuántas acertaste? 👇 Escríbelo en los comentarios.", "¿Cuál fue la más difícil? 👇 Cuéntamelo abajo.", "Deja tu puntuación del 0 al 6 👇"]) + "\n\n"
        f"Respuestas:\n{lista}\n\n"
        f"{hashtags}\n\n"
        f"Música: «{MUSICAS[0][1]}» Kevin MacLeod (incompetech.com), licencia CC BY 4.0.\n"
        "Banderas: flag-icons (MIT). Mapa: Natural Earth (dominio público)."
    )
    etiquetas = tags_extra + ["geografía", "quiz", "trivia", "países del mundo", "mundo quiz", "cultura general",
                              "preguntas y respuestas", "test de geografía"] + [r["pais"].lower() for r in rondas]
    return intro, outro, titulo, descripcion, etiquetas


def preparar(cuantos, modo_fijo=None):
    paises = cargar_lista()
    estado = leer_estado()
    usadas = set(estado["usadas"])   # copia: se apuntan de verdad al SUBIR
    HOY.mkdir(exist_ok=True)
    for viejo in HOY.glob("*.json"):
        viejo.unlink()
    ahora = datetime.now(timezone.utc)
    rnd = random.Random(ahora.timestamp())
    hechos = []
    n_previos = len(estado["shorts"])
    previos = {s.get("titulo", "").replace(" #shorts", "") for s in estado["shorts"][-60:]}
    for k in range(1, cuantos + 1):
        modo = modo_fijo or ("capital" if (n_previos + k) % 2 == 1 else "bandera")
        n = n_previos + k - 1
        formato = "abierto" if n % 4 == 3 else "opciones"          # 1 de cada 4 sin opciones
        cont = rnd.choice(list(CONTINENTES)) if n % 5 == 4 else None   # 1 de cada 5 de un solo continente
        elegidos = elegir_paises(paises, usadas, modo, rnd, cont)
        rondas = []
        for i, p in enumerate(elegidos):
            bandera = conseguir_bandera(p["iso"])
            if not bandera:
                print(f"  ⚠ sin bandera para {p['iso']}")
                continue
            ops, buena = opciones(p, paises, modo, rnd)
            rondas.append({**p, "dato": DATOS.get(p["iso"], ""), "bandera": bandera, "nivel": NIVELES[i], "opciones": ops, "correcta": buena})
        if len(rondas) < 6:
            print("  ⚠ faltan banderas; se salta este Short")
            continue
        intro, outro, titulo, desc, etiq = textos(modo, rondas, rnd, previos, formato, cont)
        pista = MUSICAS[n % len(MUSICAS)]
        desc = desc.replace(f"«{MUSICAS[0][1]}»", f"«{pista[1]}»")
        nombre = f"m{ahora:%Y%m%d-%H%M}-{k}"
        receta = {
            "modo": modo, "formato": formato, "estilo": n % 3, "voz": VOZ,
            "gancho": "¡SIN opciones!" if formato == "abierto" else (f"Especial {CONTINENTES[cont]}" if cont else rnd.choice(["¿Llegas a la 6?", "¿Cuántas sacas?", "3 segundos cada una", "¿Puedes con la última?"])), "ritmo": RITMO, "intro": intro, "outro": outro, "musica": pista[0], "vol": pista[2],
            "rondas": rondas,
            "claves": [f"{modo}:{r['iso']}" for r in rondas],
            "youtube": {"titulo": titulo, "descripcion": desc, "etiquetas": etiq},
        }
        (HOY / f"{nombre}.json").write_text(json.dumps(receta, ensure_ascii=False, indent=1), encoding="utf-8")
        hechos.append(nombre)
        print(f"  {nombre}: [{modo}] " + ", ".join(r["pais"] for r in rondas) + f"  ·  {titulo}")
    print("LISTA=" + " ".join(hechos))


def comprobar():
    paises = cargar_lista()
    por_dif = {d: sum(1 for p in paises if p["dif"] == d) for d in range(1, 6)}
    print(f"{len(paises)} países · por dificultad: {por_dif}")
    malos = [p["iso"] for p in paises if not conseguir_bandera(p["iso"])]
    print("Todas las banderas bien" if not malos else f"Sin bandera: {', '.join(malos)}")


if __name__ == "__main__":
    orden = sys.argv[1] if len(sys.argv) > 1 else "comprobar"
    if orden == "preparar":
        preparar(int(sys.argv[2]) if len(sys.argv) > 2 else 1, sys.argv[3] if len(sys.argv) > 3 else None)
    else:
        comprobar()
