// Eventos que só o app vê (arq §11.1), pela fila de métrica (arq §9.6, D-055).
// Todo evento entra no `eventos_buffer` (AsyncStorage) e sai em lotes de 50
// quando há rede, sessão e o app está na frente. Os de antes do login (C1, C2)
// esperam a sessão e vão em nome de quem entrou.
// Gatilhos: cada evento novo, rede que volta, app que volta à frente e login.
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import Constants from "expo-constants";
import { AppState, Platform } from "react-native";

import { ErroServidor } from "@/api/resposta";
import type { TipoEventoCliente } from "@/api/tipos";
import { useLocal } from "@/estado/store";

import { criarFila, type ItemFila } from "./filaEventos";

const CHAVE = "eventos_buffer";

async function ler(): Promise<ItemFila[]> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    const v: unknown = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(v) ? (v as ItemFila[]) : [];
  } catch {
    return [];
  }
}

async function gravar(fila: ItemFila[]): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(fila));
  } catch {
    // métrica nunca atrapalha a tela
  }
}

async function temSessao(): Promise<boolean> {
  const { supabase } = await import("@/api/supabase");
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

/** O chofer no fundo manda a fila junto com o ping (arq §9.6, PY-192). */
let juntoDoPing = false;

const fila = criarFila({
  ler,
  gravar,
  enviar: async (lote) => {
    const { rpc } = await import("@/api/rpc");
    await rpc.registrarEventos(lote);
  },
  podeEnviar: async () =>
    useLocal.getState().online !== false &&
    (Platform.OS === "web" ||
      juntoDoPing ||
      AppState.currentState === "active") &&
    (await temSessao()),
  // 22023 = lote_invalido: bug do app, o servidor nunca vai aceitar esse lote.
  classificarFalha: (e) =>
    e instanceof ErroServidor && e.codigo === "22023" ? "descartar" : "manter",
  agora: () => Date.now(),
  novoId: () =>
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
});

export async function registrarEvento(
  tipo: TipoEventoCliente,
  dados: Record<string, unknown> = {},
): Promise<void> {
  try {
    await fila.registrar({
      tipo,
      ts_cliente: new Date().toISOString(),
      versao_app: Constants.expoConfig?.version,
      dados,
    });
    void enviarEventos();
  } catch {
    // métrica nunca atrapalha a tela
  }
}

/** Manda o que estiver na fila, se der. Nunca lança. */
export async function enviarEventos(): Promise<void> {
  try {
    await fila.enviar();
  } catch {
    // tenta de novo no próximo gatilho
  }
}

/**
 * Chamado pela task do GPS depois de um ping que deu certo: com o app no fundo os
 * gatilhos normais não rodam, e a rede e a sessão acabaram de responder.
 */
export async function enviarEventosJuntoDoPing(): Promise<void> {
  juntoDoPing = true;
  try {
    await fila.enviar();
  } catch {
    // tenta de novo no próximo ping
  } finally {
    juntoDoPing = false;
  }
}

/** Liga os gatilhos de envio (no _layout raiz). Devolve o desligar. */
export function iniciarEnvioEventos(): () => void {
  let online: boolean | null = null;
  const desligarRede = NetInfo.addEventListener((s) => {
    const agora = s.isConnected !== false && s.isInternetReachable !== false;
    if (agora && online === false) void enviarEventos();
    online = agora;
  });
  const subApp = AppState.addEventListener("change", (s) => {
    if (s === "active") void enviarEventos();
  });
  let desligarAuth = () => {};
  void import("@/api/supabase").then(({ supabase }) => {
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === "SIGNED_IN") setTimeout(() => void enviarEventos(), 0);
    });
    desligarAuth = () => data.subscription.unsubscribe();
  });
  void enviarEventos();
  return () => {
    desligarRede();
    subApp.remove();
    desligarAuth();
  };
}
