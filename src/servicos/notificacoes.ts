// Notificações dos avisos (PY-055, PY-025; arq §7.2–7.4; spec §3; D-057).
//
// - Canais na primeira abertura: `rodando`, `pedido` (som ~10 s), `llegando`, `avisos`.
//   O `localizacao` é do expo-location. ID e importância não mudam depois de publicados.
// - Categoria `pedido` com [No] [Sí, paso] sem abrir o app.
// - Toda decisão da caixa de avisos (Realtime ou push, app na frente, no fundo ou morto)
//   reposta a notificação com identifier = entidade; efeitos (voz, recibo) uma vez por aviso_id.
// - Token do FCM em `push_tokens` (só num build com google-services.json; no Expo Go e na web, não).
import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
} from "expo-notifications";
import * as Speech from "expo-speech";
import { AppState, Platform } from "react-native";

import type { Contexto } from "@/api/sessao";
import type { Decisao } from "@/estado/avisos";
import { instalacaoId } from "@/local/instalacao";
import { avisos } from "@/textos/es/avisos";

import { aoDecidir } from "./caixaAvisos";
import { temNativo } from "./capacidades";
import {
  ACAO_NO,
  ACAO_SI,
  CATEGORIA_PEDIDO,
  notificacaoDe,
  respostaDaAcao,
} from "./notificacaoAviso";

const android = Platform.OS === "android";
const DONO = `notif-${Math.random().toString(36).slice(2)}`;

/** RPC com a sessão renovada pela trava (a task de fundo também chama). Nunca lança. */
async function comSessao<T>(
  contexto: Contexto,
  fn: (rpc: typeof import("@/api/rpc").rpc) => Promise<T>,
): Promise<T | null> {
  try {
    const { renovarSeNecessario } = await import("@/api/supabase");
    await renovarSeNecessario(contexto, DONO).catch(() => {});
    const { rpc } = await import("@/api/rpc");
    return await fn(rpc);
  } catch {
    return null;
  }
}

// ── canais e categoria ────────────────────────────────────────────────────
export async function criarCanais(): Promise<void> {
  if (!android) return;
  const c = avisos.canais;
  await Promise.all([
    Notifications.setNotificationChannelAsync("rodando", {
      name: c.rodando,
      importance: AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      showBadge: false,
    }),
    Notifications.setNotificationChannelAsync("pedido", {
      name: c.pedido,
      importance: AndroidImportance.MAX,
      sound: "pedido.wav",
      vibrationPattern: [0, 1200, 400, 1200, 400, 1200],
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    }),
    Notifications.setNotificationChannelAsync("llegando", {
      name: c.llegando,
      importance: AndroidImportance.MAX,
      sound: "llegando.wav",
      vibrationPattern: [0, 700, 300, 700, 300, 700], // 3 pulsos (spec §3)
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    }),
    Notifications.setNotificationChannelAsync("avisos", {
      name: c.avisos,
      importance: AndroidImportance.HIGH,
    }),
  ]);
  await Notifications.setNotificationCategoryAsync(CATEGORIA_PEDIDO, [
    {
      identifier: ACAO_NO,
      buttonTitle: avisos.a2.no,
      options: { opensAppToForeground: false },
    },
    {
      identifier: ACAO_SI,
      buttonTitle: avisos.a2.si,
      options: { opensAppToForeground: false },
    },
  ]);
}

// ── decisão → notificação + efeitos ───────────────────────────────────────
/** A task também roda com o app na frente: o contexto da trava de sessão vem do AppState. */
export const contextoAgora = (): Contexto =>
  AppState.currentState === "active" ? "frente" : "tarefa";

export async function aplicarDecisao(d: Decisao): Promise<void> {
  if (!android) return;
  try {
    if (d.acao === "cancelar" || !d.aviso) {
      await Notifications.dismissNotificationAsync(d.entidade_id);
      return;
    }
    const n = notificacaoDe(d.aviso);
    if (n.tirarAntes)
      await Notifications.dismissNotificationAsync(d.entidade_id);
    await Notifications.scheduleNotificationAsync({
      identifier: d.entidade_id,
      content: {
        title: n.titulo,
        body: n.corpo,
        data: {
          tipo: d.aviso.tipo,
          entidade_id: d.entidade_id,
          aviso_id: d.aviso.aviso_id,
        },
        categoryIdentifier: n.categoria,
        priority:
          n.canal === "pedido" || n.canal === "llegando"
            ? AndroidNotificationPriority.MAX
            : AndroidNotificationPriority.HIGH,
      },
      trigger: { channelId: n.canal },
    });
    if (!d.rodarEfeitos) return;
    if (n.voz) Speech.speak(n.voz, { language: "es-419" });
    if (n.recibo) {
      const recibo = n.recibo;
      // arq §7.4: o recibo não é ação do usuário; tenta até 3 vezes em ~3 s
      for (let i = 0; i < 3; i++) {
        const r = await comSessao(contextoAgora(), (rpc) =>
          rpc.recibo({ tipo: recibo, id: d.entidade_id, canal: d.canal }),
        );
        if (r) break;
        await new Promise((ok) => setTimeout(ok, 1000));
      }
    }
  } catch {
    // aviso nunca derruba o app nem a task
  }
}

// Registrado ao importar: vale no app e na task de fundo (headless), sem duplicar.
aoDecidir((d) => void aplicarDecisao(d));

// ── ação [No] / [Sí, paso] ─────────────────────────────────────────────────
export async function responderPelaAcao(
  r: Notifications.NotificationResponse,
  contexto: Contexto,
): Promise<void> {
  const dados = r.notification.request.content.data;
  const resp = respostaDaAcao(r.actionIdentifier, dados);
  if (!resp) return;
  // a notificação sai na hora: corta o som do canal `pedido`
  await Notifications.dismissNotificationAsync(resp.pedido).catch(() => {});
  await comSessao(contexto, (rpc) =>
    rpc.responderPedido(resp.pedido, resp.resposta),
  );
}

// ── token do FCM ─────────────────────────────────────────────────────────
export async function registrarToken(token?: string): Promise<void> {
  if (!temNativo) return;
  try {
    const t = token ?? (await Notifications.getDevicePushTokenAsync()).data;
    if (typeof t !== "string" || !t) return;
    const inst = await instalacaoId();
    await comSessao("frente", (rpc) =>
      rpc.registrarPushToken({ token: t, instalacaoId: inst }),
    );
  } catch {
    // sem google-services.json no build: sem token, só o Realtime (o servidor marca sem_token)
  }
}

/** Liga tudo com o app na frente. Chamado uma vez no layout raiz. */
export function iniciarNotificacoes(): () => void {
  if (!android) return () => {};
  void criarCanais().catch(() => {});
  Notifications.setNotificationHandler({
    // com o app na frente, mostra o que o app postou; push só com dados não tem título
    handleNotification: async (n) => {
      const mostrar = !!n.request.content.title;
      return {
        shouldShowBanner: mostrar,
        shouldShowList: mostrar,
        shouldPlaySound: mostrar,
        shouldSetBadge: false,
      };
    },
  });
  const subResposta = Notifications.addNotificationResponseReceivedListener(
    (r) => void responderPelaAcao(r, "frente"),
  );
  const subToken = Notifications.addPushTokenListener(
    (t) => void registrarToken(String(t.data)),
  );
  let desligarAuth = () => {};
  void import("@/api/supabase").then(({ supabase }) => {
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (sessao && (evento === "SIGNED_IN" || evento === "INITIAL_SESSION")) {
        void registrarToken();
      }
    });
    desligarAuth = () => data.subscription.unsubscribe();
  });
  return () => {
    subResposta.remove();
    subToken.remove();
    desligarAuth();
  };
}
