// Chofer rodando por baixo das telas (PY-020, PY-066; arq §4.4, §7.5, §8.3, §9.4, §9.5).
// O rodar.ts da trilha (PY-065) chama `ligarEnvio(sessao)` depois do sair_a_rodar e
// `desligarEnvio()` depois do deixar_de_rodar; `atualizarFixa(sessao)` a cada mudança de
// assentos/sentido/letreiro; `aoPing(fn)` dá a resposta do ping à CH3.
//
// - Dev build: `startLocationUpdatesAsync('ping-chofer')` com serviço em primeiro plano
//   (GPS a 3 s, D-077; plugin sem localização em segundo plano). A task (tarefaPing.ts) chama
//   `enviarLote`: manda só a última leitura, quando deu o `proximo_intervalo`, renova o
//   JWT com a trava única e reposta a fixa A1 com a resposta.
// - Expo Go / web: o mesmo envio pelo `observarPosicao`, só com o app aberto.
// - `fora` (ou suspenso) na resposta: o próprio serviço para.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { AndroidNotificationPriority } from "expo-notifications";
import { Platform } from "react-native";
import { create } from "zustand";

import { ErroSuspenso } from "@/api/resposta";
import type { Contexto } from "@/api/sessao";
import type { RespostaPing, SessaoEstado } from "@/api/tipos";
import { avisos } from "@/textos/es/avisos";

import { temNativo } from "./capacidades";
import { enviarEventosJuntoDoPing } from "./eventos";
import {
  comSimulacao,
  INTERVALO_GPS_MS,
  type Leitura,
  observarPosicao,
} from "./localizacao";
import { botoesFixa } from "./notificacaoAviso";
import {
  deveEnviar,
  fixaRodando,
  ID_FIXA,
  infoDaSessao,
  type InfoRodando,
  sessaoAcabou,
  ultimaDoLote,
} from "./rodandoLogica";

export const TAREFA_PING = "ping-chofer";
const CHAVE = "rodando_info";
const android = Platform.OS === "android";
const nativo = android && temNativo;
const DONO = `ping-${Math.random().toString(36).slice(2)}`;

// ── estado guardado (a task pode rodar num JS novo) ────────────────────────
async function lerInfo(): Promise<InfoRodando | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    return bruto ? (JSON.parse(bruto) as InfoRodando) : null;
  } catch {
    return null;
  }
}
const gravarInfo = (i: InfoRodando) =>
  AsyncStorage.setItem(CHAVE, JSON.stringify(i)).catch(() => {});

let ultimasDistancias: RespostaPing["distancias"] = [];
let pararObservador: (() => void) | null = null;
let enviando = false;

/**
 * Última posição do carro lida pelo GPS (com a simulação aplicada), para o mapa da
 * CH3 seguir o carro (D-076). Só memória: nada de rastro guardado (D-019, D-074).
 */
export const usePosicaoCarro = create<{
  pos: { lat: number; lng: number } | null;
}>()(() => ({ pos: null }));

type OuvintePing = (r: RespostaPing) => void;
const ouvintes = new Set<OuvintePing>();
/** A CH3 recebe cada resposta do ping (livres, distâncias). Devolve o desligar. */
export function aoPing(fn: OuvintePing): () => void {
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
  };
}

// ── notificação fixa A1 (PY-066) ────────────────────────────────────────────
async function postarFixa(
  info: InfoRodando,
  distancias: RespostaPing["distancias"],
): Promise<void> {
  if (!android) return;
  try {
    const f = fixaRodando(info, distancias);
    if (f.categoria === "rodando_llegando") {
      // o botão leva o nome dela: a categoria é registrada de novo a cada vez
      await Notifications.setNotificationCategoryAsync(
        "rodando_llegando",
        botoesFixa(f.apartadoChegando?.nome ?? null).map((b) => ({
          identifier: b.id,
          buttonTitle: b.titulo,
          options: { opensAppToForeground: !!b.abreApp },
        })),
      );
    }
    await Notifications.scheduleNotificationAsync({
      identifier: ID_FIXA,
      content: {
        title: f.titulo,
        sticky: true,
        autoDismiss: false,
        categoryIdentifier: f.categoria,
        priority: AndroidNotificationPriority.LOW,
        data: {
          tipo: "A1",
          entidade_id: ID_FIXA,
          ...(f.apartadoChegando ? { apartado_id: f.apartadoChegando.id } : {}),
        },
      },
      trigger: { channelId: "rodando" },
    });
  } catch {
    // a fixa nunca derruba o envio
  }
}

// ── ligar / desligar ─────────────────────────────────────────────────────────
const servicoLigado = () =>
  Location.hasStartedLocationUpdatesAsync(TAREFA_PING).catch(() => false);

/**
 * Depois do `sair_a_rodar` (ou ao reabrir com a sessão rodando, PY-065). A posição do
 * [Salir a rodar] já foi junto: o primeiro ping espera o intervalo.
 */
export async function ligarEnvio(
  sessao: SessaoEstado,
  proximoIntervaloS = 10,
): Promise<void> {
  const antes = await lerInfo();
  const info: InfoRodando = {
    ...infoDaSessao(sessao, antes),
    ultimoEnvioMs: antes?.ultimoEnvioMs ?? Date.now(),
    intervaloS: proximoIntervaloS,
  };
  await gravarInfo(info);
  await postarFixa(info, ultimasDistancias);
  if (nativo) {
    if (await servicoLigado()) return;
    await Location.startLocationUpdatesAsync(TAREFA_PING, {
      accuracy: Location.Accuracy.High,
      timeInterval: INTERVALO_GPS_MS,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: avisos.a0,
        notificationBody: "",
        killServiceOnDestroy: false,
      },
    });
    return;
  }
  pararObservador?.();
  pararObservador = observarPosicao((l) => void enviarLote([l], "frente"));
}

/** Depois do `deixar_de_rodar`, de `fora` ou de suspenso: para o GPS e tira a fixa. */
export async function desligarEnvio(): Promise<void> {
  await AsyncStorage.removeItem(CHAVE).catch(() => {});
  ultimasDistancias = [];
  usePosicaoCarro.setState({ pos: null }); // deixou de rodar: a posição some
  pararObservador?.();
  pararObservador = null;
  if (nativo && (await servicoLigado())) {
    await Location.stopLocationUpdatesAsync(TAREFA_PING).catch(() => {});
  }
  if (android)
    await Notifications.dismissNotificationAsync(ID_FIXA).catch(() => {});
}

/** Assentos, sentido ou letreiro mudaram (resposta do atualizar_rodar): reposta a fixa. */
export async function atualizarFixa(
  sessao: Pick<SessaoEstado, "ponta_a" | "ponta_b" | "sentido" | "livres">,
): Promise<void> {
  const antes = await lerInfo();
  if (!antes) return;
  const info = infoDaSessao(sessao, antes);
  await gravarInfo(info);
  await postarFixa(info, ultimasDistancias);
}

/** Está rodando neste aparelho? (reabertura, PY-065) */
export async function estaRodandoAqui(): Promise<boolean> {
  return (await lerInfo()) !== null;
}

// ── o ping (task do GPS ou observador) ──────────────────────────────────────
export async function enviarLote(
  lote: Leitura[],
  contexto: Contexto,
): Promise<void> {
  if (enviando) return; // um ping por vez neste JS
  enviando = true;
  try {
    const info = await lerInfo();
    if (!info) {
      // serviço órfão (o app apagou o estado ou deixou de rodar noutro lugar)
      if (nativo && (await servicoLigado())) {
        await Location.stopLocationUpdatesAsync(TAREFA_PING).catch(() => {});
      }
      return;
    }
    const bruta = ultimaDoLote(lote);
    const agora = Date.now();
    if (!bruta) return;
    const l = await comSimulacao(bruta);
    // o mapa da CH3 anda a cada leitura, mesmo quando o ping espera o intervalo
    usePosicaoCarro.setState({ pos: { lat: l.lat, lng: l.lng } });
    if (!deveEnviar(info, agora)) return;

    const { renovarSeNecessario } = await import("@/api/supabase");
    await renovarSeNecessario(contexto, DONO).catch(() => {});
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.ping({
        lat: l.lat,
        lng: l.lng,
        velKmh: l.velKmh,
        precisaoM: l.precisaoM,
        tsCliente: l.ts,
        simulado: l.simulado,
      });
    } catch (e) {
      if (e instanceof ErroSuspenso) await desligarEnvio();
      return; // sem sinal: o ping se perde, o próximo o substitui (arq §9.6)
    }
    if (!r.ok) return;
    if (sessaoAcabou(r)) {
      await desligarEnvio();
    } else {
      if (!r.ignorado) ultimasDistancias = r.distancias;
      const nova: InfoRodando = {
        ...info,
        livres: r.livres,
        ultimoEnvioMs: agora,
        intervaloS: r.proximo_intervalo,
      };
      await gravarInfo(nova);
      await postarFixa(nova, ultimasDistancias);
      void enviarEventosJuntoDoPing();
    }
    for (const fn of ouvintes) {
      try {
        fn(r);
      } catch {
        // a tela não derruba o envio
      }
    }
  } finally {
    enviando = false;
  }
}
