# -*- coding: utf-8 -*-
r"""Hace el mapa del mundo del canal (se usa UNA vez; el resultado va en src/mundo/mapa.json).

  python herramientas/hacer_mapa.py <countries-50m.json de world-atlas> <paises.txt>

Mapa: Natural Earth 1:50m (dominio público) vía world-atlas. Proyección Miller, 2000 px de ancho.
Cada país queda como un trazado SVG ya proyectado + la caja de su trozo más grande (para el zoom).
"""
import json
import math
import sys
from pathlib import Path

import pycountry

W = 2000
LAT_MIN, LAT_MAX = -57.0, 83.0


def proy(lon, lat):
    lat = max(LAT_MIN, min(LAT_MAX, lat))
    x = (lon + 180) / 360 * W
    y = -W / (2 * math.pi) * 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * math.radians(lat)))
    return x, y


Y_TOP = proy(0, LAT_MAX)[1]
Y_BOT = proy(0, LAT_MIN)[1]


def main():
    topo = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    nuestros = set()
    for linea in Path(sys.argv[2]).read_text(encoding="utf-8").splitlines():
        if linea.strip() and not linea.startswith("#"):
            nuestros.add(linea.split("|")[0].strip().upper())
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcos = []
    for arco in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arco:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcos.append(pts)

    def anillo(indices):
        pts = []
        for i in indices:
            a = arcos[i] if i >= 0 else arcos[~i][::-1]
            pts.extend(a if not pts else a[1:])
        return pts

    paises, otros = {}, []
    for g in topo["objects"]["countries"]["geometries"]:
        if g.get("type") is None:
            continue
        polis = g["arcs"] if g["type"] == "MultiPolygon" else [g["arcs"]]
        iso = None
        try:
            iso = pycountry.countries.get(numeric=str(g.get("id", "")).zfill(3)).alpha_2
        except Exception:
            pass
        if g.get("id") == "010":  # Antártida fuera
            continue
        trozos, mayor, area_mayor = [], None, -1
        for poli in polis:
            partes = []
            for k, ind in enumerate(poli):
                lonlat = anillo(ind)
                lons = [p[0] for p in lonlat]
                if max(lons) - min(lons) > 180:  # cruza la línea de cambio de fecha
                    lonlat = [(lo + 360 if lo < 0 else lo, la) for lo, la in lonlat]
                xy = [proy(lo, la) for lo, la in lonlat]
                limpio = [xy[0]]
                for p in xy[1:]:
                    if abs(p[0] - limpio[-1][0]) + abs(p[1] - limpio[-1][1]) > 0.7:
                        limpio.append(p)
                if len(limpio) < 3:
                    continue
                partes.append("M" + "L".join(f"{p[0]:.1f},{p[1] - Y_TOP:.1f}" for p in limpio) + "Z")
                if k == 0:
                    xs = [p[0] for p in limpio]
                    ys = [p[1] - Y_TOP for p in limpio]
                    area = (max(xs) - min(xs)) * (max(ys) - min(ys))
                    if area > area_mayor:
                        area_mayor, mayor = area, [round(min(xs), 1), round(min(ys), 1), round(max(xs), 1), round(max(ys), 1)]
            trozos.extend(partes)
        if not trozos:
            continue
        d = "".join(trozos)
        if iso and iso in nuestros:
            if iso in paises:
                paises[iso]["d"] += d
            else:
                paises[iso] = {"d": d, "b": mayor}
        else:
            otros.append(d)
    faltan = sorted(nuestros - set(paises))
    sal = {"W": W, "H": round(Y_BOT - Y_TOP, 1), "latMax": LAT_MAX, "latMin": LAT_MIN, "paises": paises, "otros": "".join(otros)}
    destino = Path(__file__).resolve().parent.parent / "src" / "mundo" / "mapa.json"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(sal, separators=(",", ":")), encoding="utf-8")
    print(f"{len(paises)} países con forma · {destino.stat().st_size // 1024} KB · sin forma (saldrá un círculo): {', '.join(faltan) or 'ninguno'}")


if __name__ == "__main__":
    main()
