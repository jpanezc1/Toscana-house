#!/bin/bash
# Toscana House: actualizar todos los equipos (iPad, Macs, celulares)
# Doble clic para correrlo. Manda a cada equipo con la app abierta la orden de
# recargar la versión publicada. Cada equipo espera a terminar el cobro que
# tenga en curso, sube lo pendiente, recarga y avisa. No borra datos.
S="$0"; [ -L "$S" ] && S="$(readlink "$S")"
cd "$(dirname "$S")/.."
exec /usr/bin/env python3 - "$PWD/App.jsx" <<'PY'
import json, re, sys, time, urllib.request, datetime

URL = "https://uqphxiixdulqscbfyxhz.supabase.co"
APP = "https://toscana-house.vercel.app"
KEY = re.search(r'SUPA_KEY\s*=\s*"([^"]+)"', open(sys.argv[1], encoding="utf-8").read()).group(1)
H = {"apikey": KEY, "Authorization": "Bearer " + KEY}

def pedir(url, datos=None):
    req = urllib.request.Request(url, headers=dict(H, **({"Content-Type": "application/json"} if datos else {})),
                                 data=json.dumps(datos).encode() if datos else None)
    with urllib.request.urlopen(req, timeout=30) as r:
        cuerpo = r.read().decode()
        return r.status, (json.loads(cuerpo) if cuerpo.strip() else None)

def hora_bo(): return (datetime.datetime.utcnow() - datetime.timedelta(hours=4)).strftime("%H:%M:%S")

print("\n  TOSCANA HOUSE  ·  Actualizar todos los equipos\n")
_, ver = pedir(f"{APP}/version.json?_={int(time.time())}")
VERSION = str(ver["v"])
print(f"  Versión publicada: {VERSION}")

t0 = int(time.time() * 1000)
estado, _ = pedir(f"{URL}/realtime/v1/api/broadcast",
                  {"messages": [{"topic": "toscana-realtime-v3", "event": "recargar", "payload": {"ts": t0}}]})
if estado != 202:
    print(f"  ERROR: la orden no salió (HTTP {estado}). Revisá la conexión y volvé a probar.")
    sys.exit(1)
print(f"  {hora_bo()}  Orden enviada a todos los equipos conectados.")
print("  Esperando que cada equipo termine su cobro, recargue y avise (hasta 11 min si alguien está cobrando)...\n")

vistos, problemas, ultimo = set(), 0, time.time()
fin = time.time() + 660
while time.time() < fin:
    try:
        _, evs = pedir(f"{URL}/rest/v1/audit_log?select=id,ts,nombre,rol,detalle&tipo=eq.EQUIPO_ACTUALIZADO&ts=gte.{t0}&order=ts")
    except Exception as e:
        print(f"  (no pude consultar, reintento: {e})"); evs = []
    for ev in evs or []:
        if ev["id"] in vistos: continue
        vistos.add(ev["id"])
        d = ev.get("detalle") or {}
        quien = ev.get("nombre") if ev.get("nombre") not in (None, "—") else "sin sesión abierta"
        v = str(d.get("version") or "?")
        ok_ver = v == VERSION
        pend = d.get("ventasPendientes") or 0
        if not ok_ver or pend: problemas += 1
        ultimo = time.time()
        print(f"  {hora_bo()}  {d.get('equipo','equipo'):8} · {quien:22} · versión {'OK' if ok_ver else 'VIEJA ' + v}"
              + (f" · {pend} venta(s) por subir" if pend else " · nada pendiente"))
    # Todos los que estaban libres avisan en menos de 1 min. Si ya avisó alguno y
    # pasaron 2 min sin novedades, no hace falta esperar más.
    if vistos and time.time() - ultimo > 120: break
    time.sleep(10)

print()
if not vistos:
    print("  Ningún equipo avisó. O no hay equipos con la app abierta, o todavía tienen la")
    print("  versión anterior a este comando: recargan igual, pero no avisan. Volvé a correrlo.")
else:
    print(f"  {len(vistos)} equipo(s) actualizado(s)." + ("" if not problemas else f"  {problemas} con algo para revisar."))

hoy = (datetime.datetime.utcnow() - datetime.timedelta(hours=4)).strftime("%Y-%m-%d")
_, ventas = pedir(f"{URL}/rest/v1/ventas?select=id,total,venta_items(count)&fecha=eq.{hoy}")
sin = [v for v in ventas if not v["venta_items"][0]["count"]]
print(f"  Ventas de hoy en la nube: {len(ventas)}" + (f"  ·  SIN PRENDAS: {', '.join(v['id'] for v in sin)}" if sin else "  ·  todas con sus prendas."))
print()
PY
