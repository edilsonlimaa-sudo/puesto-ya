// Lógica pura da Edge enviar-push (arq §7.1, §7.2). Sem APIs do Deno: testada pelo Jest.

/** Uma linha devolvida por `reivindicar_push`. */
export interface AvisoFila {
  id: number;
  tipo: string;
  envelope: { entidade_id?: string } & Record<string, unknown>;
  vence_em: string;
  token: string | null;
}

/** TTL do FCM = vence_em − agora, em segundos inteiros (0 = já venceu: não envia). */
export function ttlSegundos(venceEm: string, agoraMs: number): number {
  const s = Math.floor((Date.parse(venceEm) - agoraMs) / 1000);
  return Number.isFinite(s) && s > 0 ? s : 0;
}

/**
 * Push só com dados (§7.2): o app escolhe o texto e o canal; o servidor nunca manda frase.
 * `collapse_key` = entidade: o FCM guarda só o aviso mais novo de cada pedido/apartado.
 */
export function mensagemFcm(token: string, aviso: AvisoFila, ttlS: number) {
  return {
    message: {
      token,
      data: { aviso: JSON.stringify(aviso.envelope) },
      android: {
        priority: "HIGH",
        ttl: `${ttlS}s`,
        collapse_key: String(aviso.envelope.entidade_id ?? aviso.id),
      },
    },
  };
}

/**
 * Erro do FCM HTTP v1 → código para `marcar_push`.
 * `UNREGISTERED` (token morto) é final e apaga o token; o resto tenta de novo (até 3).
 */
export function classificarErroFcm(status: number, corpo: unknown): string {
  const detalhes =
    (corpo as { error?: { details?: { errorCode?: string }[] } })?.error
      ?.details ?? [];
  if (detalhes.some((d) => d?.errorCode === "UNREGISTERED")) {
    return "UNREGISTERED";
  }
  if (status === 404) return "UNREGISTERED";
  return `FCM_${status}`;
}

/** Comparação em tempo constante do segredo que o banco manda no `x-segredo`. */
export function segredoConfere(
  recebido: string | null,
  esperado: string,
): boolean {
  if (!recebido || !esperado || recebido.length !== esperado.length) {
    return false;
  }
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) {
    dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i);
  }
  return dif === 0;
}

/** Divide em lotes de até `n` (a Edge envia até 10 em paralelo). */
export function emLotes<T>(itens: T[], n: number): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += n) lotes.push(itens.slice(i, i + n));
  return lotes;
}
