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

/** [Aquí estoy] (D-077): no embarque, com o carro a ≤ 150 m da esquina dela. */
export function podeAquiEstoy(
  a: Pick<ApartadoChofer, "estado" | "distancia_m">,
): boolean {
  return (
    (a.estado === "perto" ||
      a.estado === "chegando" ||
      a.estado === "tolerancia") &&
    a.distancia_m !== null &&
    a.distancia_m <= CHEGOU_M
  );
}

/**
 * [María se montó] no cartão (D-087): a ≤ 150 m ou já no minuto dela, até fechar.
 * Fecha o apartado como o toque no assento (com Deshacer).
 */
export function podeSeMonto(
  a: Pick<ApartadoChofer, "estado" | "distancia_m">,
): boolean {
  return a.estado !== "fechado" && chegou(a);
}

/** "Si María no sale, en un momento podrás marcar «No estaba»" (D-087): o minuto corre. */
export function temDicaNoEstaba(a: Pick<ApartadoChofer, "estado">): boolean {
  return a.estado === "chegando" || a.estado === "tolerancia";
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

/** Depois do [Aquí estoy], "Le avisamos a María" por 30 s (o servidor segura o mesmo). */
export const AVISADA_MS = 30_000;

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

/**
 * O que o cartão mostra (spec CH3, ch3-no-aparece.png):
 * - `normal`: "Te espera María" / "Llegaste…";
 * - `naoAparece`: a tolerância acabou (A7): "¿María no aparece?" + [Espero un poco más] [No estaba];
 * - `esperando`: depois do [Espero un poco más], o cartão normal com o link "No estaba"
 *   até o apartado vencer (D-056).
 */
export type ModoCartao = "normal" | "naoAparece" | "esperando";

export function modoCartao(
  a: Pick<ApartadoChofer, "id" | "estado">,
  esperando: Record<string, true>,
): ModoCartao {
  if (a.estado !== "tolerancia_vencida") return "normal";
  return esperando[a.id] ? "esperando" : "naoAparece";
}

/** O cartão grande: o "no aparece" passa na frente; senão, o mais perto. */
export function emDestaque(
  lista: ApartadoChofer[],
  esperando: Record<string, true>,
): ApartadoChofer[] {
  const i = lista.findIndex((a) => modoCartao(a, esperando) === "naoAparece");
  if (i <= 0) return lista;
  return [lista[i], ...lista.slice(0, i), ...lista.slice(i + 1)];
}
