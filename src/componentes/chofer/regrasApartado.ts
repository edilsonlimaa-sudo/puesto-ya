// Regras puras do cartão "Te espera María" (spec CH3, sem mapa na v1; D-060).
import type { ApartadoChofer, EnvelopeAviso } from "@/api/tipos";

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

/** O A10 ("¿Se montó María?") que a CH3 pergunta: ainda válido e não respondido aqui. */
export function a10Pendente(
  porEntidade: Record<string, EnvelopeAviso>,
  respondidos: Record<string, true>,
  agoraMs: number,
): { apartadoId: string; nome: string | null } | null {
  const a = Object.values(porEntidade)
    .filter(
      (e) =>
        e.tipo === "A10" &&
        !respondidos[e.entidade_id] &&
        Date.parse(e.vence_em) > agoraMs,
    )
    .sort((x, y) => Date.parse(x.enviado_em) - Date.parse(y.enviado_em))[0];
  if (!a) return null;
  return {
    apartadoId: a.entidade_id,
    nome: typeof a.dados.nome === "string" ? a.dados.nome : null,
  };
}
