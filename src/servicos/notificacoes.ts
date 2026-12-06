// Notificações dos avisos (PY-055, PY-025; arq §7.2–7.4; spec §3; D-057).
//
// - Canais na primeira abertura: `rodando`, `pedido` (som ~10 s), `llegando`, `avisos`.
//   O `localizacao` é do expo-location. ID e importância não mudam depois de publicados.
// - Botões sem abrir o app: A2 [No] [Sí, paso], A7 [Espero un poco más] [No estaba],
//   A9 [Sí] [Dejar de rodar], A10 [Sí] [No] (PY-178). Tocar no corpo abre `/` e a
//   rotaPara decide pelo estado real (PY-191). Aviso vencido sai da gaveta (D-037).
// - Toda decisão da caixa de avisos (Realtime ou push, app na frente, no fundo ou morto)
//   reposta a notificação com identifier = entidade; efeitos (voz, recibo) uma vez por aviso_id.
// - Token do FCM em `push_tokens` (só num build com google-services.json; no Expo Go e na web, não).
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import {
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
} from "expo-notifications";
import * as Speech from "expo-speech";
import { router } from "expo-router";
import { AppState, Platform } from "react-native";

import { CHAVES, queryClient } from "@/api/consultas";
import type { Contexto } from "@/api/sessao";
import type { Decisao } from "@/estado/avisos";
import { agoraServidor } from "@/estado/relogio";
import { useLocal } from "@/estado/store";
import { instalacaoId } from "@/local/instalacao";
import { avisos } from "@/textos/es/avisos";

import { aoDecidir } from "./caixaAvisos";
import { temNativo } from "./capacidades";
import {
  acaoDaNotificacao,
  CATEGORIAS,
  dadosDaNotificacao,
  idsVencidos,
  notificacaoDe,
} from "./notificacaoAviso";
import { ID_FIXA } from "./rodandoLogica";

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
  for (const c of CATEGORIAS) {
    await Notifications.setNotificationCategoryAsync(
      c.id,
      c.acoes.map((a) => ({
        identifier: a.id,
        buttonTitle: a.titulo,
        options: { opensAppToForeground: !!a.abreApp },
      })),
    );
  }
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
        data: dadosDaNotificacao(d.aviso),
        categoryIdentifier: n.categoria,
        priority:
          n.canal === "pedido" || n.canal === "llegando"
            ? AndroidNotificationPriority.MAX
            : AndroidNotificationPriority.HIGH,
      },
      trigger: { channelId: n.canal },
    });
    void tirarVencidas();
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

/**
 * A tela respondeu ao aviso (ex.: [Sí, paso] na CH2): tira a notificação da entidade, o que
 * corta o som de ~10 s do canal `pedido`, e para a voz que ainda estiver falando.
 */
export async function tirarAviso(entidadeId: string): Promise<void> {
  if (!android) return;
  Speech.stop();
  await Notifications.dismissNotificationAsync(entidadeId).catch(() => {});
}

/** Tira da gaveta os avisos cujo `vence_em` passou (hora do servidor). */
export async function tirarVencidas(): Promise<void> {
  if (!android) return;
  try {
    const postadas = await Notifications.getPresentedNotificationsAsync();
    const ids = idsVencidos(
      postadas.map((n) => ({
        identifier: n.request.identifier,
        data: n.request.content.data,
      })),
      agoraServidor(useLocal.getState().diferencaRelogioMs),
    );
    await Promise.all(
      ids.map((id) => Notifications.dismissNotificationAsync(id)),
    );
  } catch {
    // limpeza; nunca atrapalha
  }
}

// ── A7 [Espero un poco más] pela notificação: a CH3 precisa saber ─────────
// O toque pode vir pela task com o app fechado: a escolha fica gravada (até 1 h).
const CHAVE_ESPERA = "a7_esperou";
type OuvinteEspera = (apartadoId: string) => void;
const ouvintesEspera = new Set<OuvinteEspera>();

async function lerEspera(): Promise<Record<string, number>> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_ESPERA);
    return bruto ? (JSON.parse(bruto) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

async function marcarEsperou(apartadoId: string): Promise<void> {
  const agora = Date.now();
  const atual = await lerEspera();
  const limpo = Object.fromEntries(
    Object.entries(atual).filter(([, ms]) => agora - ms < 60 * 60 * 1000),
  );
  limpo[apartadoId] = agora;
  await AsyncStorage.setItem(CHAVE_ESPERA, JSON.stringify(limpo)).catch(
    () => {},
  );
  for (const fn of ouvintesEspera) {
    try {
      fn(apartadoId);
    } catch {
      // a tela não derruba a ação
    }
  }
}

/** O chofer já tocou [Espero un poco más] (na notificação ou na CH3) para este apartado? */
export async function esperouMais(apartadoId: string): Promise<boolean> {
  return (await lerEspera())[apartadoId] !== undefined;
}

/** A CH3 marca quando o toque é na tela, para a notificação e a tela concordarem. */
export const marcarEsperouMais = marcarEsperou;

/** Avisa a CH3 quando o toque vem pela notificação com o app aberto. Devolve o desligar. */
export function aoEsperarMais(fn: OuvinteEspera): () => void {
  ouvintesEspera.add(fn);
  return () => {
    ouvintesEspera.delete(fn);
  };
}

// ── botões das notificações (PY-025, PY-178) ──────────────────────────────
/**
 * Toque num botão: tira a notificação (corta o som do `pedido`) e chama o servidor.
 * Devolve false se não era um botão nosso (toque no corpo: quem chamou abre o app).
 */
export async function responderPelaAcao(
  r: Notifications.NotificationResponse,
  contexto: Contexto,
): Promise<boolean> {
  const dados = r.notification.request.content.data as Record<
    string,
    unknown
  > | null;
  const acao = acaoDaNotificacao(r.actionIdentifier, dados);
  if (!acao) return false;
  const id = r.notification.request.identifier;
  // a fixa A1 fica (é repostada com os livres novos); as outras saem na hora
  if (id !== ID_FIXA)
    await Notifications.dismissNotificationAsync(id).catch(() => {});
  const fixa = () => import("./servicoRodando");
  switch (acao.tipo) {
    case "assentos": {
      const res = await comSessao(contexto, (rpc) =>
        rpc.atualizarRodar({
          op: "assentos",
          dados: { mov: acao.mov, origem: "notificacao" },
        }),
      );
      if (res?.ok && res.sessao) await (await fixa()).atualizarFixa(res.sessao);
      break;
    }
    case "abrir_deixar":
      // abre o app (opensAppToForeground): a CH3 mostra o diálogo de "Dejar de rodar"
      abrirDeixar();
      break;
    case "responder_pedido":
      await comSessao(contexto, (rpc) =>
        rpc.responderPedido(acao.pedido, acao.resposta),
      );
      break;
    case "acao_apartado": {
      const res = await comSessao(contexto, (rpc) =>
        rpc.acaoApartado(acao.apartado, { acao: acao.acao }),
      );
      // [Se montó María] na fixa: volta a "Se montó uno" com os livres novos (D-054)
      if (res?.ok && res.sessao) await (await fixa()).atualizarFixa(res.sessao);
      break;
    }
    case "sigues":
      await comSessao(contexto, (rpc) =>
        rpc.atualizarRodar({ op: "sigues", dados: { motivo: acao.motivo } }),
      );
      break;
    case "deixar_de_rodar": {
      // A9 [Dejar de rodar]: também para o GPS e tira a fixa
      const res = await comSessao(contexto, (rpc) =>
        rpc.deixarDeRodar(true, acao.motivo),
      );
      if (res?.ok) await (await fixa()).desligarEnvio();
      break;
    }
    case "esperar":
      await marcarEsperou(acao.apartado);
      break;
  }
  return true;
}

/** [Dejar de rodar] da fixa: abre a CH3 com o diálogo (`/rodando?dejar=1`; a trilha lê o parâmetro). */
function abrirDeixar() {
  router.replace({ pathname: "/rodando", params: { dejar: "1" } });
}

/** Toque no corpo de qualquer aviso (PY-191): busca o estado real e a rotaPara decide a tela. */
function abrirPeloAviso() {
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  router.replace("/");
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
    (r) =>
      void responderPelaAcao(r, "frente").then((era) => {
        if (
          !era &&
          r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER
        ) {
          abrirPeloAviso();
        }
      }),
  );
  // app aberto pelo [Dejar de rodar] da fixa estando morto: a resposta fica guardada
  const ultima = Notifications.getLastNotificationResponse();
  if (
    ultima &&
    acaoDaNotificacao(
      ultima.actionIdentifier,
      ultima.notification.request.content.data,
    )?.tipo === "abrir_deixar"
  ) {
    Notifications.clearLastNotificationResponse();
    setTimeout(abrirDeixar, 0);
  }
  void tirarVencidas();
  const subApp = AppState.addEventListener("change", (s) => {
    if (s === "active") void tirarVencidas();
  });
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
    subApp.remove();
    subToken.remove();
    desligarAuth();
  };
}
