// Adaptador de localização do chofer (plano-local §3.3). A tela e o rodar.ts não
// sabem de onde vem a leitura:
// - Expo Go / web: watchPositionAsync com o app aberto (precisão alta, a cada 3 s no chofer, D-077);
// - AMBIENTE=local com um traço escolhido no selo LOCAL: posição simulada (PY-304),
//   com `simulado = true` no ping;
// - dev build (N1): a task `ping-chofer` (servicoRodando.ts) recebe as leituras do serviço em
//   primeiro plano; `deLocation` e `comSimulacao` servem a ela.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";

import { ambienteAtual } from "@/config/ambiente";
import { useLocal } from "@/estado/store";

import { acharLinha } from "./linhasSimuladas";
import { posicaoSimulada, type Simulacao } from "./simulacao";

export interface Leitura {
  lat: number;
  lng: number;
  /** null quando o GPS não informa */
  velKmh: number | null;
  precisaoM: number | null;
  /** ISO, hora do celular na leitura */
  ts: string;
  /** leitura falsa: posição simulada ou `mocked` do Android (só registro no servidor) */
  simulado: boolean;
}

/**
 * O GPS do chofer lê a cada 3 s, sempre (D-077: o mapa da CH3 anda e o embarque pinga a
 * 2–3 s); o envio segue o `proximo_intervalo` (10–20 s fora do embarque).
 */
export const INTERVALO_GPS_MS = 3_000;
const PRECISAO_SIMULADA_M = 8;
const CHAVE_SIMULACAO = "sim_posicao";

// ── Simulação (só local) ───────────────────────────────────────────────────

function simulacaoAtiva(): Simulacao | null {
  if (ambienteAtual() !== "local") return null;
  const sim = useLocal.getState().simulacao;
  return sim && acharLinha(sim.linha) ? sim : null;
}

function leituraSimulada(sim: Simulacao): Leitura {
  const agora = Date.now();
  const p = posicaoSimulada(acharLinha(sim.linha)!, sim, agora);
  return {
    lat: p.lat,
    lng: p.lng,
    velKmh: p.velKmh,
    precisaoM: PRECISAO_SIMULADA_M,
    ts: new Date(agora).toISOString(),
    simulado: true,
  };
}

let carregada: Promise<void> = Promise.resolve();

/** Lê a escolha salva (chamado no boot, só em local). */
export function carregarSimulacao(): Promise<void> {
  carregada = lerSimulacaoSalva();
  return carregada;
}

async function lerSimulacaoSalva(): Promise<void> {
  if (ambienteAtual() !== "local") return;
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_SIMULACAO);
    const sim = bruto ? (JSON.parse(bruto) as Simulacao) : null;
    useLocal
      .getState()
      .definirSimulacao(sim && acharLinha(sim.linha) ? sim : null);
  } catch {
    useLocal.getState().definirSimulacao(null);
  }
}

/** Escolhe o traço, para/anda ou volta ao GPS real (null). */
export async function salvarSimulacao(sim: Simulacao | null): Promise<void> {
  useLocal.getState().definirSimulacao(sim);
  if (sim) await AsyncStorage.setItem(CHAVE_SIMULACAO, JSON.stringify(sim));
  else await AsyncStorage.removeItem(CHAVE_SIMULACAO);
}

// ── GPS real ───────────────────────────────────────────────────────────────

export function deLocation(p: Location.LocationObject): Leitura {
  const vel = p.coords.speed;
  return {
    lat: p.coords.latitude,
    lng: p.coords.longitude,
    velKmh: vel !== null && vel >= 0 ? vel * 3.6 : null,
    precisaoM: p.coords.accuracy ?? null,
    ts: new Date(p.timestamp).toISOString(),
    simulado: p.mocked ?? false,
  };
}

/**
 * Na task `ping-chofer` (pode ser um JS novo, sem o store): se o selo LOCAL escolheu um
 * traço, a leitura do GPS real é trocada pela simulada. Fora do local, devolve a mesma.
 */
export async function comSimulacao(l: Leitura): Promise<Leitura> {
  if (ambienteAtual() !== "local") return l;
  if (useLocal.getState().simulacao === null) await carregarSimulacao();
  const sim = simulacaoAtiva();
  return sim ? leituraSimulada(sim) : l;
}

/** Uma leitura agora (o [Salir a rodar] manda a posição). null sem permissão ou sem GPS. */
export async function lerPosicaoAtual(): Promise<Leitura | null> {
  await carregada; // reabertura: a escolha salva ainda pode estar chegando
  const sim = simulacaoAtiva();
  if (sim) return leituraSimulada(sim);
  try {
    return deLocation(
      await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      }),
    );
  } catch {
    return null;
  }
}

/**
 * Entrega uma leitura a cada `intervaloMs` (padrão: a do chofer) até a função devolvida
 * ser chamada. Trocar entre
 * GPS real e simulado no selo LOCAL troca a fonte sem o chamador perceber.
 */
export function observarPosicao(
  aoLer: (l: Leitura) => void,
  intervaloMs = INTERVALO_GPS_MS,
): () => void {
  let pararFonte: (() => void) | null = null;
  let ativo = true;
  let simulando: boolean | null = null;
  let geracao = 0;

  const ligar = () => {
    const sim = simulacaoAtiva() !== null;
    if (sim === simulando) return;
    simulando = sim;
    const minha = ++geracao;
    pararFonte?.();
    pararFonte = null;

    if (sim) {
      const ler = () => {
        const s = simulacaoAtiva();
        if (s) aoLer(leituraSimulada(s));
      };
      ler();
      const id = setInterval(ler, intervaloMs);
      pararFonte = () => clearInterval(id);
      return;
    }

    let assinatura: Location.LocationSubscription | null = null;
    pararFonte = () => assinatura?.remove();
    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: intervaloMs,
        distanceInterval: 0,
      },
      (p) => aoLer(deLocation(p)),
    )
      .then((a) => {
        // parou ou trocou de fonte enquanto o GPS ligava
        if (!ativo || minha !== geracao) a.remove();
        else assinatura = a;
      })
      .catch((e: unknown) => console.warn("[localizacao] GPS indisponível", e));
  };

  ligar();
  const desassinar = useLocal.subscribe((s, antes) => {
    if (s.simulacao !== antes.simulacao) ligar();
  });

  return () => {
    ativo = false;
    desassinar();
    pararFonte?.();
  };
}
