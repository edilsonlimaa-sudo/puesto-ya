// Ciclo do chofer rodando (arq §9.5; spec CH1, CH3, §1.4 item 6; D-058). Dono: trilha Chofer.
// O GPS, o ping e a notificação fixa são da base (servicoRodando.ts): daqui só se
// chama ligarEnvio / desligarEnvio / estaRodandoAqui. Nunca rpc.ping nem expo-location.
// (atualizarFixa fica com quem chama o atualizar_rodar, na CH3.)
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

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
import { decidirReabertura } from "@/componentes/chofer/rodarLogica";
import { fabricante } from "@/estado/preparar";

import { lerPosicaoAtual } from "./localizacao";
import {
  lerAvisos,
  lerBateria,
  lerLocalizacao,
  nomeFabricante,
} from "./permissoes";
import { sessaoAcabou } from "./rodandoLogica";
import {
  aoPing,
  desligarEnvio,
  estaRodandoAqui,
  ligarEnvio,
} from "./servicoRodando";

/** Este JS já ligou o envio (Salir a rodar ou reabertura): sem "Volviste". */
let rodandoNesteJs = false;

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

  rodandoNesteJs = true;
  useVolviste.setState({ volviste: false }); // Salir novo: sem faixa velha
  await ligarEnvio(r.sessao, r.proximo_intervalo);
  gravarSessao(r.sessao);
  return { tipo: "ok" };
}

// ── [Dejar de rodar] ────────────────────────────────────────────────────────

export type ResultadoParar =
  | { tipo: "ok" }
  /** alguém espera e não houve confirmação: a CH3 pergunta (spec CH3) */
  | { tipo: "temApartados" }
  | { tipo: "semSinal" }
  | { tipo: "erro" };

/**
 * [Dejar de rodar] (CH3, A9): deixar_de_rodar → desliga o GPS e a fixa → a sessão
 * `fora` no estado leva à CH1. `motivoSigues` só no [Dejar de rodar] do A9.
 */
export async function pararRodar(
  confirmado: boolean,
  motivoSigues?: "silencios" | "parado",
): Promise<ResultadoParar> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.deixarDeRodar(confirmado, motivoSigues);
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) {
      await desligarEnvio();
      rodandoNesteJs = false;
      useVolviste.setState({ volviste: false });
      return { tipo: "ok" }; // o estado leva à C8
    }
    return { tipo: "erro" };
  }
  if (!r.ok)
    return r.erro === "tem_apartados"
      ? { tipo: "temApartados" }
      : { tipo: "erro" };

  await desligarEnvio();
  rodandoNesteJs = false;
  useVolviste.setState({ volviste: false });
  gravarSessao(r.sessao);
  return { tipo: "ok" };
}

// ── Reabertura (spec §1.4 item 6; A11, D-058) ───────────────────────────────

/** "Volviste. Sigues rodando." pendente para a CH3. */
export const useVolviste = create<{
  volviste: boolean;
  limpar: () => void;
}>()((set) => ({
  volviste: false,
  limpar: () => set({ volviste: false }),
}));

/**
 * Acerta o envio com o estado do servidor: religa depois de o app ser morto (ou do
 * toque no A11) e quando volta à frente; desliga se a sessão acabou noutro lugar.
 */
export async function sincronizarEnvio(
  sessao: SessaoEstado | null,
  voltouAFrente = false,
): Promise<void> {
  const d = decidirReabertura({
    sessao,
    aqui: await estaRodandoAqui(),
    nesteJs: rodandoNesteJs,
    voltouAFrente,
  });
  if (d.acao === "ligar" && sessao) {
    rodandoNesteJs = true;
    if (d.volviste) useVolviste.setState({ volviste: true });
    await ligarEnvio(sessao);
  } else if (d.acao === "desligar") {
    rodandoNesteJs = false;
    useVolviste.setState({ volviste: false });
    await desligarEnvio();
  }
}

/**
 * No layout do chofer: a cada mudança da sessão e ao voltar à frente.
 * `undefined` = o estado ainda não chegou: não decide nada.
 */
export function useCicloRodar(sessao: SessaoEstado | null | undefined): void {
  const ref = useRef(sessao);
  useEffect(() => {
    ref.current = sessao; // antes dos efeitos abaixo (mesma ordem)
  });
  const chave =
    sessao === undefined ? undefined : `${sessao?.id}:${sessao?.estado}`;
  useEffect(() => {
    if (chave !== undefined) void sincronizarEnvio(ref.current ?? null);
  }, [chave]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && ref.current !== undefined)
        void sincronizarEnvio(ref.current, true);
    });
    return () => sub.remove();
  }, []);
  // O ping disse que a sessão acabou (suspenso, encerrada noutro lugar): o envio
  // já se desligou; relê o estado para a guarda de rota sair da CH3.
  useEffect(
    () =>
      aoPing((r) => {
        if (!sessaoAcabou(r)) return;
        rodandoNesteJs = false;
        useVolviste.setState({ volviste: false });
        void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      }),
    [],
  );
}
