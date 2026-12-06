// Regras puras do cartão "Te espera María" (spec CH3, sem mapa na v1; D-060).
import type { ApartadoChofer } from "@/api/tipos";

/** A 150 m a linha 1 vira "Llegaste a la esquina de María" e a distância some (R2). */
export const CHEGOU_M = 150;

export function chegou(
  a: Pick<ApartadoChofer, "estado" | "distancia_m">,
): boolean {
  if (
    a.estado === "chegando" ||
    a.estado === "tolerancia" ||
    a.estado === "tolerancia_vencida"
  )
    return true;
  return a.distancia_m !== null && a.distancia_m <= CHEGOU_M;
}

/**
 * Apartados ativos do mais perto para o mais longe (sem distância vão por último).
 * `distancias`: as do último ping, mais novas que as do estado.
 */
export function cartoes(
  apartados: ApartadoChofer[],
  distancias: Record<string, number | null>,
  pendenteId: string | null = null,
): ApartadoChofer[] {
  return apartados
    .filter((a) => a.estado !== "fechado" && a.id !== pendenteId)
    .map((a) => ({
      ...a,
      distancia_m: a.id in distancias ? distancias[a.id] : a.distancia_m,
    }))
    .sort(
      (x, y) =>
        (x.distancia_m ?? Number.POSITIVE_INFINITY) -
        (y.distancia_m ?? Number.POSITIVE_INFINITY),
    );
}
