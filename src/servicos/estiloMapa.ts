// Estilo do mapa (D-097): o liberty do OpenFreeMap sem as camadas de CAMADAS_FORA.
// Baixa o JSON do estilo uma vez por abertura do app (o mesmo que o MapLibre baixaria)
// e tira as camadas; se não vier a tempo ou vier errado, usa a URL de sempre. As tiles
// e as fontes continuam as do OpenFreeMap, com o cache automático do MapLibre (D-058).
import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import { ESTILO_OPENFREEMAP, filtrarEstilo } from "./mapaLogica";

/** Não segura o mapa mais que isto esperando o JSON. */
const ESPERA_MS = 3_000;

export type EstiloMapa = string | StyleSpecification;

let pronto: Promise<EstiloMapa> | null = null;

async function baixar(): Promise<EstiloMapa> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ESPERA_MS);
  try {
    const r = await fetch(ESTILO_OPENFREEMAP, { signal: ctrl.signal });
    if (!r.ok) return ESTILO_OPENFREEMAP;
    const j = (await r.json()) as StyleSpecification;
    if (!Array.isArray(j?.layers)) return ESTILO_OPENFREEMAP;
    return filtrarEstilo(j);
  } catch {
    return ESTILO_OPENFREEMAP;
  } finally {
    clearTimeout(t);
  }
}

/** O estilo filtrado (ou a URL, se falhou). Uma descarga por abertura do app. */
export function carregarEstilo(): Promise<EstiloMapa> {
  if (!pronto)
    pronto = baixar().then((e) => {
      // falhou: tenta de novo na próxima montagem do mapa
      if (typeof e === "string") pronto = null;
      return e;
    });
  return pronto;
}
