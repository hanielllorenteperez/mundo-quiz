# Imprime los fotogramas clave de un props.json (igual que tiempos() de src/mundo/Mundo.tsx).
import json, sys
d = json.load(open(sys.argv[1], encoding="utf-8"))["d"]
s = lambda x: round(x * 30)
t = max(s(2.6), s(d["intro"] + 0.5))
for i, o in enumerate(d["rondas"]):
    q = s(0.25); cuenta = q + s(o["q"] + 0.1); revela = cuenta + s(3); voz = revela + s(0.25); dura = voz + s(max(o["a"] + 0.75, 1.9))
    print(f"ronda {i+1}: empieza {t} · cuenta {t+cuenta} · revela {t+revela} · fin {t+dura}")
    t += dura
print(f"final {t} · total {t + s(d['outro'] + 1.6)} fotogramas = {(t + s(d['outro'] + 1.6))/30:.1f} s")
