// Regras puras do início do chofer por ruta (D-103). A tela só desenha.
// A ruta é um par de pontas; o letreiro é ruta + sentido, e [Salir a rodar] continua
// mandando as duas pontas em texto (o servidor confere tudo de novo).
import type { EstadoAtual, Ruta } from "@/api/tipos";

import { normalizarPonta } from "./letreiro";

/** A ruta escolhida (a da "Volta" vem da última saída e não traz id). */
export interface RutaEscolhida {
  pontaA: string;
  pontaB: string;
}

export type EstadoRutas =
  | { tipo: "carregando" }
  | { tipo: "erro"; semSinal: boolean }
  /** nenhuma ruta perto: a tela convida a agregar a primeira */
  | { tipo: "vazia" }
  /** a busca não casa com nenhuma: mostra todas de perto (nunca beco sem saída) */
  | { tipo: "semResultado"; texto: string; rutas: Ruta[] }
  | { tipo: "comRutas"; rutas: Ruta[] };

/** Igual ao filtro da P1 (D-101): começo de qualquer palavra de qualquer ponta. */
export function casaRuta(r: Pick<Ruta, "ponta_a" | "ponta_b">, texto: string) {
  const busca = normalizarPonta(texto);
  if (busca === "") return true;
  return [r.ponta_a, r.ponta_b].some((p) => {
    const n = normalizarPonta(p);
    return n.startsWith(busca) || n.split(" ").some((w) => w.startsWith(busca));
  });
}

export function estadoRutas(e: {
  rutas: Ruta[] | undefined;
  falha: "semSinal" | "erro" | null;
  filtro: string;
}): EstadoRutas {
  if (!e.rutas) {
    if (e.falha) return { tipo: "erro", semSinal: e.falha === "semSinal" };
    return { tipo: "carregando" };
  }
  if (e.rutas.length === 0) return { tipo: "vazia" };
  const texto = e.filtro.trim().replace(/\s+/g, " ");
  if (texto === "") return { tipo: "comRutas", rutas: e.rutas };
  const casam = e.rutas.filter((r) => casaRuta(r, texto));
  return casam.length > 0
    ? { tipo: "comRutas", rutas: casam }
    : { tipo: "semResultado", texto, rutas: e.rutas };
}

/** "Volta": quem já rodou abre direto na última ruta. */
export function rutaInicial(estado: EstadoAtual): RutaEscolhida | null {
  const s = estado.sessao;
  if (!s?.ponta_a || !s.ponta_b) return null;
  return { pontaA: s.ponta_a, pontaB: s.ponta_b };
}

/** O texto buscado vira a primeira ponta do cadastro ("Agrégala" depois de buscar). */
export function pontaDaBusca(texto: string): string {
  return texto.trim().replace(/\s+/g, " ").slice(0, 30);
}

/** D-103 fase 2: "2 esperando hacia Centro", o sentido com mais gente primeiro. */
export function linhasEsperando(
  r: Pick<Ruta, "ponta_a" | "ponta_b" | "esperando_a" | "esperando_b">,
): { n: number; hacia: string }[] {
  return [
    { n: r.esperando_b ?? 0, hacia: r.ponta_b },
    { n: r.esperando_a ?? 0, hacia: r.ponta_a },
  ]
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
}
