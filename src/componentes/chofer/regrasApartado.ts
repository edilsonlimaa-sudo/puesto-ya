// Regras puras do cartão "Te espera María" (spec CH3; D-060, D-087, D-089).
import type { ApartadoChofer } from "@/api/tipos";

/** Padrão de `llegue_max_m` (D-089) enquanto o config_app não chegou. */
export const LLEGUE_M = 250;

/** Depois do [Llegué] (D-089): "Llegaste a la esquina de María" e a distância some. */
export function chegou(a: Pick<ApartadoChofer, "estado">): boolean {
  return a.estado === "chegou";
}

/**
 * [Llegué] (D-089): antes do toque, com o carro a ≤ `llegue_max_m` do pino. Usa a
 * distância do último ping (mais nova que o `pode_llegar` do estado); o servidor confere.
 */
export function podeLlegar(
  a: Pick<ApartadoChofer, "estado" | "distancia_m" | "pode_llegar">,
  maxM: number = LLEGUE_M,
): boolean {
  if (a.estado !== "ativo" && a.estado !== "perto") return false;
  if (a.distancia_m !== null) return a.distancia_m <= maxM;
  return a.pode_llegar === true;
}

/**
 * [María se montó] no cartão (D-087, D-089): junto do [Llegué] (ela pode subir direto) e
 * depois dele. Fecha o apartado como o toque no assento (com Deshacer).
 */
export function podeSeMonto(
  a: Pick<ApartadoChofer, "estado" | "distancia_m" | "pode_llegar">,
  maxM: number = LLEGUE_M,
): boolean {
  return chegou(a) || podeLlegar(a, maxM);
}

/**
 * Foto dela no cartão (D-081, PY-324): só depois do Sí e enquanto o apartado não fechou.
 * O servidor já manda null quando fecha; esta guarda cobre um estado velho na tela.
 */
export function fotoAtiva(
  a: Pick<ApartadoChofer, "estado" | "foto">,
): string | null {
  return a.estado === "fechado" ? null : (a.foto ?? null);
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
