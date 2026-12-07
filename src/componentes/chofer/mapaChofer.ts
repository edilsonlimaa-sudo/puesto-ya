// Lógica pura do mapa da CH3 (D-076): o carro no centro, ao vivo e sem rastro, e o
// pino de cada passageira que apartou. Sem React, para o Jest.
import type { ApartadoChofer, PosicaoEmbarque } from "@/api/tipos";
import type { MarcadorMapa } from "@/servicos/mapa";

type Coord = { lat: number; lng: number };

/** Apartados que ainda esperam (os fechados saem do mapa). */
const ABERTOS: ApartadoChofer["estado"][] = [
  "ativo",
  "perto",
  "chegando",
  "tolerancia",
  "tolerancia_vencida",
];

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

/**
 * Zoom para caber o pino mais longe com o carro no centro; sem pino, ~±800 m. No
 * embarque (tudo a ≤ 250 m) chega mais perto, para os dois se acharem.
 */
export function zoomCH3(
  carro: Coord,
  marcadores: Pick<MarcadorMapa, "tipo" | "coord">[],
): number {
  const longe = Math.max(
    0,
    ...marcadores
      .filter((m) => m.tipo === "voce" || m.tipo === "gps")
      .map((m) => distanciaM(carro, m.coord)),
  );
  const temPino = marcadores.some((m) => m.tipo === "voce" || m.tipo === "gps");
  if (temPino && longe <= 250) return 16;
  if (longe <= 650) return 15;
  if (longe <= 1_300) return 14;
  if (longe <= 2_600) return 13;
  return 12;
}

/** Distância em metros (equiretangular: basta para escolher o zoom). */
export function distanciaM(a: Coord, b: Coord): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * R;
}
