// Modo embarque da passageira (D-077), regras puras. Com o carro a < 400 m (perto,
// chegando, tolerância) e até o `embarque_ate` do servidor, a P5 aberta manda a posição
// dela a cada 3 s só para o chofer do apartado; o servidor só repassa a ≤ 150 m do pino.
import type { ApartadoPassageiro, RespostaEmbarque } from "@/api/tipos";

export const INTERVALO_EMBARQUE_MS = 3000;

const ESTADOS_EMBARQUE: ApartadoPassageiro["estado"][] = [
  "perto",
  "chegando",
  "tolerancia",
];

/** O apartado está no embarque agora (relógio do servidor)? */
export function emEmbarque(
  ap: Pick<ApartadoPassageiro, "estado" | "embarque_ate"> | null,
  agoraServidorMs: number,
): boolean {
  if (!ap?.embarque_ate || !ESTADOS_EMBARQUE.includes(ap.estado)) return false;
  const ate = Date.parse(ap.embarque_ate);
  return !Number.isNaN(ate) && agoraServidorMs < ate;
}

/** A resposta diz que o embarque acabou (subiu, cancelou, venceu ou 5 min). */
export function embarqueAcabou(r: Pick<RespostaEmbarque, "motivo">): boolean {
  return r.motivo === "fim";
}

/** Já deu o intervalo desde o último envio? (folga de 0,5 s para o GPS de 3 s) */
export function podeEnviarEmbarque(
  ultimoEnvioMs: number | null,
  agoraMs: number,
): boolean {
  return (
    ultimoEnvioMs === null ||
    agoraMs - ultimoEnvioMs >= INTERVALO_EMBARQUE_MS - 500
  );
}
