// Lógica pura do mapa da CH3 (D-076, D-097): o carro ao vivo e sem rastro, e o
// pino de cada passageira que apartou. Sem React, para o Jest.
import type { ApartadoChofer, PosicaoEmbarque } from "@/api/tipos";
import type { Enquadramento, Margem, MarcadorMapa } from "@/servicos/mapa";
import { RITMO_CHOFER_MS } from "@/servicos/mapaCamera";

type Coord = { lat: number; lng: number };

/** Apartados que ainda esperam (os fechados saem do mapa). */
const ABERTOS: ApartadoChofer["estado"][] = ["ativo", "perto", "chegou"];

/** Sem posição nova há 10 s, "en vivo" vira "Última ubicación" (D-077). */
export const EMBARQUE_VIVO_MS = 10_000;
/** A última posição dela some 2 min depois (o embarque dura no máximo 5 min). */
export const EMBARQUE_ULTIMA_MS = 120_000;

export type Embarque = PosicaoEmbarque & { recebidaMs: number };
export type SituacaoEmbarque =
  | { tipo: "vivo"; coord: Coord }
  | { tipo: "ultima"; coord: Coord; segundos: number };

/** Como mostrar a posição dela agora: ao vivo, a última, ou nada. */
export function situacaoEmbarque(
  e: Embarque | undefined,
  agoraMs: number,
): SituacaoEmbarque | null {
  if (!e || e.lat === null || e.lng === null) return null;
  const idade = Math.max(0, agoraMs - e.recebidaMs);
  if (idade > EMBARQUE_ULTIMA_MS) return null;
  const coord = { lat: e.lat, lng: e.lng };
  if (!e.parou && idade <= EMBARQUE_VIVO_MS) return { tipo: "vivo", coord };
  return { tipo: "ultima", coord, segundos: Math.floor(idade / 1000) };
}

/**
 * O carro (sem rótulo: é ele), um pino com o nome de cada passageira esperando e, no
 * embarque, a bolinha dela onde ela está (`ela`: rótulo já pronto, "María en vivo").
 */
export function marcadoresCH3(
  carro: Coord,
  apartados: Pick<ApartadoChofer, "id" | "nome" | "estado" | "lat" | "lng">[],
  semNome: string,
  ela: Record<string, { coord: Coord; rotulo: string }> = {},
): MarcadorMapa[] {
  const pinos: MarcadorMapa[] = apartados
    .filter(
      (a) =>
        ABERTOS.includes(a.estado) &&
        typeof a.lat === "number" &&
        typeof a.lng === "number",
    )
    .map((a) => ({
      id: a.id,
      coord: { lat: a.lat as number, lng: a.lng as number },
      tipo: "voce",
      rotulo: a.nome || semNome,
    }));
  const vivas: MarcadorMapa[] = apartados
    .filter((a) => ABERTOS.includes(a.estado) && ela[a.id])
    .map((a) => ({
      id: `${a.id}-ela`,
      coord: ela[a.id].coord,
      tipo: "gps",
      rotulo: ela[a.id].rotulo,
    }));
  return [{ id: "carro", coord: carro, tipo: "carro" }, ...pinos, ...vivas];
}

/** Mapa da CH3 (D-097): o que fica coberto em cima (a etiqueta do letreiro). */
export const MARGEM_CH3: Margem = {
  topo: 66,
  base: 8,
  esquerda: 0,
  direita: 0,
};
/** Sem ninguém esperando: o carro a ~±800 m, sem mudar de zoom. */
export const ZOOM_SO_CARRO = 15;
/** Com passageira: até o nível da rua, para os dois se acharem no embarque. */
export const ZOOM_MAX_CH3 = 17;

/**
 * O que a câmera da CH3 enquadra (D-097): o carro e o pino (e a bolinha) de cada
 * passageira, com a câmera parada e o carro andando até o pino; o diretor de câmera
 * reenquadra só por degrau de distância ou quando alguém chega perto da borda, no
 * ritmo do chofer (10 s). Sem ninguém, o carro com zoom fixo, recentrado na borda.
 */
export function enquadramentoCH3(
  marcadores: Pick<MarcadorMapa, "id" | "tipo">[],
): Enquadramento {
  const ids = marcadores.map((m) => m.id);
  const soCarro = ids.length <= 1;
  return {
    ids,
    margem: MARGEM_CH3,
    zoomMax: soCarro ? ZOOM_SO_CARRO : ZOOM_MAX_CH3,
    ...(soCarro ? { zoomMin: ZOOM_SO_CARRO } : {}),
    ritmoMs: RITMO_CHOFER_MS,
    // alguém apartou ou saiu: a câmera reenquadra já
    marco: ids.filter((id) => id !== "carro").join(","),
  };
}

/** Distância em metros (equiretangular: basta para escolher o zoom). */
export function distanciaM(a: Coord, b: Coord): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * R;
}
