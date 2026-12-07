// Canal privado `usuario:{id}` (PY-110; arq §6.2, §6.3; D-057).
//
// - Só com o app na frente e com sessão; sai ao ir para o fundo (o push cobre).
// - Broadcast não tem replay: todo SUBSCRIBED (inclusive depois de reconectar) e
//   todo AppState → active buscam o estado real (`estado_atual`, CHAVES.estado).
// - JWT: o supabase-js repassa ao Realtime em todo TOKEN_REFRESHED (a renovação
//   passa pela trava de sessao.ts); antes de assinar, `setAuth()` com o token atual.
// - Queda com o app na frente e volta → evento `reconexao(segundos_offline)`.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import { create } from "zustand";

import { CHAVES, queryClient } from "@/api/consultas";
import { supabase } from "@/api/supabase";
import type { PosicaoApartado, PosicaoEmbarque } from "@/api/tipos";

import { receberAviso } from "./caixaAvisos";
import {
  criarMedidorQueda,
  deveAssinar,
  juntarEmbarque,
  lerEmbarque,
  lerPosicao,
  nomeCanal,
  posicaoMaisNova,
} from "./canalLogica";
import { registrarEvento } from "./eventos";

/** Posição mais nova por apartado (P5 do passageiro). Só em memória: sem replay. */
export const usePosicoes = create<{
  porApartado: Record<string, PosicaoApartado>;
}>()(() => ({ porApartado: {} }));

function receberPosicao(payload: unknown) {
  const p = lerPosicao(payload);
  if (!p) return;
  usePosicoes.setState((s) =>
    posicaoMaisNova(s.porApartado[p.apartado_id], p)
      ? { porApartado: { ...s.porApartado, [p.apartado_id]: p } }
      : s,
  );
}

/**
 * Posição da passageira no embarque, por apartado (CH3 do chofer; D-077). Só em memória
 * e com a hora local da chegada (`recebidaMs`) para o "en vivo" / "Última ubicación".
 */
export const useEmbarques = create<{
  porApartado: Record<string, PosicaoEmbarque & { recebidaMs: number }>;
}>()(() => ({ porApartado: {} }));

function receberEmbarque(payload: unknown) {
  const p = lerEmbarque(payload);
  if (!p) return;
  useEmbarques.setState((s) => {
    const atual = s.porApartado[p.apartado_id];
    const junto = juntarEmbarque(atual, p);
    if (junto === atual) return s;
    return {
      porApartado: {
        ...s.porApartado,
        [p.apartado_id]: {
          ...junto,
          recebidaMs: junto.parou && atual ? atual.recebidaMs : Date.now(),
        },
      },
    };
  });
}

const buscarEstadoReal = () =>
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });

/** Liga o canal ao AppState e à sessão. Chamado uma vez no layout raiz. */
export function iniciarRealtime(): () => void {
  const medidor = criarMedidorQueda();
  let canal: RealtimeChannel | null = null;
  let uidCanal: string | null = null;
  let uid: string | null = null;
  let ativo = Platform.OS === "web" || AppState.currentState === "active";

  const sair = () => {
    medidor.esquecer();
    if (canal) void supabase.removeChannel(canal);
    canal = null;
    uidCanal = null;
  };

  const entrar = async (alvo: string) => {
    uidCanal = alvo; // marca antes do await: uma segunda chamada não abre outro canal
    await supabase.realtime.setAuth();
    if (uidCanal !== alvo) return; // saiu (fundo, logout) enquanto esperava
    const este: RealtimeChannel = supabase
      .channel(nomeCanal(alvo), { config: { private: true } })
      .on("broadcast", { event: "aviso" }, ({ payload }) => {
        void receberAviso(payload, "realtime").then((d) => {
          if (d) buscarEstadoReal(); // aviso = transição: a tela redesenha do estado real
        });
      })
      .on("broadcast", { event: "posicao" }, ({ payload }) =>
        receberPosicao(payload),
      )
      .on("broadcast", { event: "embarque" }, ({ payload }) =>
        receberEmbarque(payload),
      )
      .subscribe((status) => {
        if (canal !== este) return; // canal antigo, já removido de propósito
        if (status === "SUBSCRIBED") {
          const s = medidor.voltou(Date.now());
          if (s !== null)
            void registrarEvento("reconexao", { segundos_offline: s });
          buscarEstadoReal();
        } else {
          // CHANNEL_ERROR, TIMED_OUT ou CLOSED sem a gente sair: o supabase-js tenta de novo
          medidor.caiu(Date.now());
        }
      });
    canal = este;
  };

  const ajustar = () => {
    if (!deveAssinar(ativo, uid)) return sair();
    if (uidCanal && uidCanal !== uid) sair(); // trocou de conta
    if (!uidCanal) void entrar(uid!).catch(() => (uidCanal = null));
  };

  const subApp = AppState.addEventListener("change", (s) => {
    const agora = Platform.OS === "web" || s === "active";
    if (agora && !ativo) buscarEstadoReal();
    ativo = agora;
    ajustar();
  });
  const { data: subAuth } = supabase.auth.onAuthStateChange(
    (_evento, sessao) => {
      uid = sessao?.user.id ?? null;
      ajustar();
    },
  );

  return () => {
    subApp.remove();
    subAuth.subscription.unsubscribe();
    sair();
  };
}
