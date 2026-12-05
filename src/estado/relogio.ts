// Horário do servidor (arq §1.2 item 5): toda RPC devolve `agora`; o app guarda
// a diferença para o relógio do celular e mostra os únicos relógios da tela
// (tolerância de 1:00 e barra de 20 s) com ela.

/** Diferença servidor − celular em ms, descontando metade da ida e volta. */
export function calcularDiferenca(
  agoraServidorIso: string,
  enviadoEmMs: number,
  recebidoEmMs: number,
): number {
  const servidor = Date.parse(agoraServidorIso);
  if (Number.isNaN(servidor)) return 0;
  const meioCaminho = enviadoEmMs + (recebidoEmMs - enviadoEmMs) / 2;
  return Math.round(servidor - meioCaminho);
}

export function agoraServidor(
  diferencaMs: number,
  agoraCelularMs: number = Date.now(),
): number {
  return agoraCelularMs + diferencaMs;
}

/** Segundos que faltam até um prazo do servidor (nunca negativo). */
export function segundosAte(
  prazoIso: string,
  diferencaMs: number,
  agoraCelularMs: number = Date.now(),
): number {
  const faltam =
    Date.parse(prazoIso) - agoraServidor(diferencaMs, agoraCelularMs);
  return Math.max(0, Math.ceil(faltam / 1000));
}
