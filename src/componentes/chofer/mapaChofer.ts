// Lógica pura do mapa da CH3 (D-076): o carro no centro, ao vivo e sem rastro, e o
// pino de cada passageira que apartou. Sem React, para o Jest.
import type { ApartadoChofer } from "@/api/tipos";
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

/** O carro (sem rótulo: é ele) e um pino com o nome de cada passageira esperando. */
export function marcadoresCH3(
  carro: Coord,
  apartados: Pick<ApartadoChofer, "id" | "nome" | "estado" | "lat" | "lng">[],
  semNome: string,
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
  return [{ id: "carro", coord: carro, tipo: "carro" }, ...pinos];
}

/** Zoom para caber o pino mais longe com o carro no centro; sem pino, ~±800 m. */
export function zoomCH3(
  carro: Coord,
  marcadores: Pick<MarcadorMapa, "tipo" | "coord">[],
): number {
  const longe = Math.max(
    0,
    ...marcadores
      .filter((m) => m.tipo === "voce")
      .map((m) => distanciaM(carro, m.coord)),
  );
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
