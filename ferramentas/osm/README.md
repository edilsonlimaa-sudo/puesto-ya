# Esquinas do OSM (PY-031)

`esquinas.py` (pyosmium, num container: sem Python na máquina) lê o extrato da
Venezuela da Geofabrik e escreve dois CSV para `COPY` no PostGIS (arq §2.7):

- `cruzamentos.csv`: nós comuns a ≥ 2 vias `highway` com nomes diferentes;
- `ruas.csv`: vias `highway` com nome (estado "Cerca de …" da P2).

Dados © OpenStreetMap contributors, licença ODbL. A atribuição aparece no mapa e nos
termos.

## Local (só Maturín)

1. Baixe o extrato para `ferramentas/osm/dados/` (fora do git, ~130 MB):
   `curl -L -o ferramentas/osm/dados/venezuela-latest.osm.pbf https://download.geofabrik.de/south-america/venezuela-latest.osm.pbf`
2. Com o Supabase local rodando: `npm run osm:local`.

O script monta a imagem `puestoya-osm`, extrai o recorte de Maturín e troca o
conteúdo de `cruzamentos` e `ruas` no banco local. Um `supabase db reset` apaga os
dados: rode de novo.

## Nuvem (PY-080)

Mesmo script sem `--bbox`, uma vez; para atualizar, roda-se de novo à mão (D-058).
