// Ciclo do chofer rodando (arq §9.5; spec CH1, §1.4 item 6). Dono: trilha Chofer.
// O GPS, o ping e a notificação fixa são da base (servicoRodando.ts): daqui só se
// chama ligarEnvio / desligarEnvio / atualizarFixa. Nunca rpc.ping nem expo-location.
import { CHAVES, queryClient } from "@/api/consultas";
import { ErroSemSinal, ErroSuspenso } from "@/api/resposta";
import type {
  EstadoAtual,
  RespostaErro,
  RespostaOk,
  SessaoEstado,
} from "@/api/tipos";
import {
  faltaPassoEssencial,
  type Letreiro,
} from "@/componentes/chofer/letreiro";
import { fabricante } from "@/estado/preparar";

import { lerPosicaoAtual } from "./localizacao";
import {
  lerAvisos,
  lerBateria,
  lerLocalizacao,
  nomeFabricante,
} from "./permissoes";
import { ligarEnvio } from "./servicoRodando";

export type ResultadoIniciar =
  | { tipo: "ok" }
  /** falta um passo essencial da C5 (spec CH1 "Falta permissão") */
  | { tipo: "c5" }
  /** o servidor recusou: a tela mostra pelo campo (letreiro.ts) */
  | { tipo: "recusa"; resposta: RespostaErro }
  | { tipo: "semSinal" }
  /** permissão dada e o GPS sem leitura (desligado no aparelho) */
  | { tipo: "semPosicao" }
  | { tipo: "erro" };

/** Os passos essenciais da C5 continuam valendo agora? (relê as permissões) */
export async function faltaC5(): Promise<boolean> {
  const [localizacao, avisos, bateria] = await Promise.all([
    lerLocalizacao(),
    lerAvisos(),
    lerBateria(),
  ]);
  return faltaPassoEssencial({
    localizacao,
    avisos,
    bateria,
    marca: fabricante(nomeFabricante()),
  });
}

/** Grava a sessão no estado do Query: a rotaPara leva à tela certa (CH3/CH1). */
function gravarSessao(sessao: SessaoEstado | null): void {
  queryClient.setQueryData<RespostaOk<EstadoAtual>>(CHAVES.estado, (antes) =>
    antes ? { ...antes, sessao } : antes,
  );
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
}

/**
 * [Salir a rodar] (CH1): confere a C5 → posição → sair_a_rodar → liga o envio.
 * Com a sessão no estado, a guarda de rota leva à CH3.
 */
export async function iniciarRodar(l: Letreiro): Promise<ResultadoIniciar> {
  if (await faltaC5()) return { tipo: "c5" };
  const pos = await lerPosicaoAtual();
  if (!pos) return { tipo: "semPosicao" };

  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.sairARodar({
      pontaA: l.pontaA.trim(),
      pontaB: l.pontaB.trim(),
      sentido: l.sentido,
      livres: l.livres,
      lat: pos.lat,
      lng: pos.lng,
    });
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" }; // o estado leva à C8
    return { tipo: "erro" };
  }
  if (!r.ok) return { tipo: "recusa", resposta: r };

  await ligarEnvio(r.sessao, r.proximo_intervalo);
  gravarSessao(r.sessao);
  return { tipo: "ok" };
}
