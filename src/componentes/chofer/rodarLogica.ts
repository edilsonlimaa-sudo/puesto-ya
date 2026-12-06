// Regras puras do ciclo rodando no app (arq §9.5; spec §1.4 item 6; D-058).
import type { SessaoEstado } from "@/api/tipos";

export interface EntradaReabertura {
  /** sessão do estado_atual (o servidor já pôs em fora quem passou de 30 min sem ping) */
  sessao: SessaoEstado | null;
  /** este aparelho tem o envio gravado (servicoRodando.estaRodandoAqui) */
  aqui: boolean;
  /** este JS já ligou o envio (Salir a rodar ou reabertura) */
  nesteJs: boolean;
  /** o app acabou de voltar para a frente (o serviço pode ter sido parado) */
  voltouAFrente: boolean;
}

export interface DecisaoReabertura {
  acao: "ligar" | "desligar" | "nada";
  /** "Volviste. Sigues rodando." na CH3 */
  volviste: boolean;
}

/**
 * - Rodando no servidor e este JS ainda não ligou: o app foi morto e reaberto (ou o
 *   chofer tocou no A11): religa e mostra "Volviste".
 * - Rodando e o app voltou à frente: religa sem faixa (ligarEnvio não duplica o serviço).
 * - Fora no servidor e o envio ainda gravado aqui: desliga (deixou de rodar noutro lugar,
 *   suspenso ou 30 min sem ping).
 */
export function decidirReabertura(e: EntradaReabertura): DecisaoReabertura {
  if (e.sessao?.estado === "rodando") {
    if (!e.nesteJs) return { acao: "ligar", volviste: true };
    if (e.voltouAFrente) return { acao: "ligar", volviste: false };
    return { acao: "nada", volviste: false };
  }
  if (e.aqui) return { acao: "desligar", volviste: false };
  return { acao: "nada", volviste: false };
}
