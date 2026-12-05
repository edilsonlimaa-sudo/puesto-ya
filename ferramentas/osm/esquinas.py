"""Esquinas do OSM para o Puesto Ya (PY-031, arq §2.7; D-058, P-52).

Lê um .osm.pbf (Geofabrik) e escreve dois CSV para COPY no PostGIS:
  cruzamentos.csv  id, geo (EWKT POINT), rua_1, rua_2
                   nós comuns a >= 2 vias `highway` com nomes diferentes
  ruas.csv         id, geo (EWKT LINESTRING), nome
                   vias `highway` com nome (estado "Cerca de ..." da P2)

  python esquinas.py ENTRADA.pbf PASTA_SAIDA [--bbox oeste,sul,leste,norte]

No local usa-se só o recorte de Maturín (--bbox); na nuvem, a Venezuela inteira.
Dados © OpenStreetMap contributors (ODbL).
"""
import argparse
import csv
import os

import osmium

# Vias por onde passa carro ou gente; a ordem dá a rua principal do cruzamento.
CLASSES = [
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
    "unclassified", "residential", "living_street", "road", "pedestrian",
]
PRIORIDADE = {c: i for i, c in enumerate(CLASSES)}


class Vias(osmium.SimpleHandler):
    def __init__(self, bbox):
        super().__init__()
        self.bbox = bbox
        self.nos = {}   # id do nó -> [lon, lat, {nome: prioridade}]
        self.ruas = []  # (id, ewkt, nome)

    def dentro(self, lon, lat):
        if not self.bbox:
            return True
        o, s, l, n = self.bbox
        return o <= lon <= l and s <= lat <= n

    def way(self, w):
        classe = w.tags.get("highway")
        nome = (w.tags.get("name") or "").strip()
        if classe not in PRIORIDADE or not nome:
            return
        pontos = []
        for no in w.nodes:
            if not no.location.valid():
                continue
            lon, lat = no.location.lon, no.location.lat
            pontos.append((lon, lat))
            if self.dentro(lon, lat):
                reg = self.nos.setdefault(no.ref, [lon, lat, {}])
                anterior = reg[2].get(nome)
                if anterior is None or PRIORIDADE[classe] < anterior:
                    reg[2][nome] = PRIORIDADE[classe]
        if len(pontos) >= 2 and any(self.dentro(x, y) for x, y in pontos):
            linha = ", ".join(f"{x:.7f} {y:.7f}" for x, y in pontos)
            self.ruas.append((w.id, f"SRID=4326;LINESTRING({linha})", nome))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("entrada")
    ap.add_argument("saida")
    ap.add_argument("--bbox", help="oeste,sul,leste,norte")
    a = ap.parse_args()
    bbox = [float(x) for x in a.bbox.split(",")] if a.bbox else None

    h = Vias(bbox)
    h.apply_file(a.entrada, locations=True, idx="flex_mem")

    os.makedirs(a.saida, exist_ok=True)
    n_cruz = 0
    with open(os.path.join(a.saida, "cruzamentos.csv"), "w", newline="", encoding="utf-8") as f:
        out = csv.writer(f)
        for no_id, (lon, lat, nomes) in h.nos.items():
            if len(nomes) < 2:
                continue
            r1, r2 = sorted(nomes, key=lambda n: (nomes[n], n))[:2]
            out.writerow([no_id, f"SRID=4326;POINT({lon:.7f} {lat:.7f})", r1, r2])
            n_cruz += 1
    with open(os.path.join(a.saida, "ruas.csv"), "w", newline="", encoding="utf-8") as f:
        out = csv.writer(f)
        out.writerows(h.ruas)
    print(f"{n_cruz} cruzamentos, {len(h.ruas)} ruas")


if __name__ == "__main__":
    main()
