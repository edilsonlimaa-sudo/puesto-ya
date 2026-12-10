// Trayectos que a passageira segue (☆), só no celular (arq §9.9; D-093, D-095).
// Na v1, seguir é só favorito: sem aviso, sem tópico, sem permissão. Nenhum seguido vai
// ao servidor; o único evento é `seguir_alterado` com +1/−1, sem id (contrato §3).
//
// Conferência de fusão: uma vez por dia (`fusoes_conferidas_em`), os seguidos e o
// "Lo de siempre" passam pelo trayecto_publico SEM sessão; juntado → canônico, oculto → sai.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AlvoBusca, TrayectoPublico } from "@/api/tipos";
import { mesmoAlvo } from "@/api/trayectos";
import { registrarEvento } from "@/servicos/eventos";

import { gravarLoDeSiempre, lerLoDeSiempre } from "./loDeSiempre";
import {
  aplicarFusao,
  idsParaConferir,
  incluirSeguido,
  lerListaSeguidos,
  mesmoLoDeSiempre,
  precisaConferir,
  type RespostasPublico,
  type ResultadoSeguir,
  type Seguido,
  tirarSeguido,
} from "./regrasTrayectos";

export type { ResultadoSeguir, Seguido } from "./regrasTrayectos";
export { MAX_SEGUIDOS, segue } from "./regrasTrayectos";

const DISCO = "trayectos_seguidos";
const DISCO_CONFERIDAS = "fusoes_conferidas_em";
/** Chave do TanStack Query da lista (P1, folha Seguir e C6 leem; quem muda invalida). */
export const CHAVE_SEGUIDOS = ["pasajero", "seguidos"] as const;

export async function lerSeguidos(): Promise<Seguido[]> {
  try {
    const bruto = await AsyncStorage.getItem(DISCO);
    return lerListaSeguidos(bruto ? JSON.parse(bruto) : null);
  } catch {
    return [];
  }
}

async function gravar(lista: Seguido[]): Promise<void> {
  try {
    await AsyncStorage.setItem(DISCO, JSON.stringify(lista));
  } catch {
    // sem espaço no aparelho: só não guarda
  }
}

async function eventoSeguir(delta: 1 | -1): Promise<void> {
  await registrarEvento("seguir_alterado", { delta });
}

/**
 * [Seguir] da folha: entra na lista (funciona sem internet). `ja_segue` e `limite`
 * ("Ya sigues 5 trayectos…") não mudam nada nem geram evento.
 */
export async function seguirTrayecto(
  alvo: AlvoBusca,
  agora = new Date(),
): Promise<ResultadoSeguir> {
  const r = incluirSeguido(await lerSeguidos(), {
    trayecto_id: alvo.trayecto_id,
    sentido: alvo.sentido,
    ponta_origem: alvo.ponta_origem,
    ponta_destino: alvo.ponta_destino,
    pasa_por: alvo.pasa_por,
    desde: agora.toISOString(),
  });
  if (r.resultado !== "ok") return r.resultado;
  await gravar(r.lista);
  await eventoSeguir(1);
  return "ok";
}

/** [Dejar de seguir] (folha, P1 ou C6). true se estava na lista. */
export async function deixarDeSeguir(alvo: {
  trayecto_id: string;
  sentido: AlvoBusca["sentido"];
}): Promise<boolean> {
  const antes = await lerSeguidos();
  const depois = tirarSeguido(antes, alvo);
  if (depois.length === antes.length) return false;
  await gravar(depois);
  await eventoSeguir(-1);
  return true;
}

/** "Cerrar sesión" e "Borrar mi cuenta" (C6): outra pessoa pode usar o celular. */
export async function apagarSeguidos(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([DISCO, DISCO_CONFERIDAS]);
  } catch {
    // nada a fazer
  }
}

export interface ResultadoConferencia {
  /** false: ainda não era hora (ou não havia nada) */
  conferiu: boolean;
  /** alguma lista mudou: invalide CHAVE_SEGUIDOS e CHAVE_LO_DE_SIEMPRE */
  mudou: boolean;
  /** itens que saíram por estar ocultos ou não existirem mais */
  removidos: number;
}

/** Resposta do trayecto_publico para um id; undefined = falhou (sem sinal ou erro). */
export type Consultar = (
  id: string,
) => Promise<TrayectoPublico | "indisponivel" | undefined>;

async function consultarSemSessao(
  id: string,
): Promise<TrayectoPublico | "indisponivel" | undefined> {
  const { buscarTrayectoPublico } = await import("@/api/trayectoPublico");
  try {
    const r = await buscarTrayectoPublico(id);
    return r.tipo === "ok" ? r.trayecto : "indisponivel";
  } catch {
    return undefined; // sem sinal ou erro: tenta de novo na próxima abertura
  }
}

/**
 * Chamar ao abrir a P1 (sem esperar). Uma vez por dia confere os seguidos e o "Lo de
 * siempre" no trayecto_publico sem sessão. Se alguma consulta falhou, aplica o que deu
 * e não marca o dia (confere de novo na próxima abertura).
 */
export async function conferirFusoes(
  opcoes: { agoraMs?: number; forcar?: boolean; consultar?: Consultar } = {},
): Promise<ResultadoConferencia> {
  const agoraMs = opcoes.agoraMs ?? Date.now();
  const nada = { conferiu: false, mudou: false, removidos: 0 };
  let ultima: string | null = null;
  try {
    ultima = await AsyncStorage.getItem(DISCO_CONFERIDAS);
  } catch {
    ultima = null;
  }
  if (!opcoes.forcar && !precisaConferir(ultima, agoraMs)) return nada;

  const seguidos = await lerSeguidos();
  const lds = await lerLoDeSiempre();
  const ids = idsParaConferir(seguidos, lds);
  const marcar = () =>
    AsyncStorage.setItem(DISCO_CONFERIDAS, new Date(agoraMs).toISOString());
  if (ids.length === 0) {
    await marcar().catch(() => {});
    return { ...nada, conferiu: true };
  }

  const consultar = opcoes.consultar ?? consultarSemSessao;
  const respostas: RespostasPublico = new Map();
  for (const id of ids) respostas.set(id, await consultar(id));

  const novosSeguidos = aplicarFusao(seguidos, respostas, mesmoAlvo);
  const novosLds = aplicarFusao(lds, respostas, mesmoLoDeSiempre);
  const mudou =
    JSON.stringify(novosSeguidos) !== JSON.stringify(seguidos) ||
    JSON.stringify(novosLds) !== JSON.stringify(lds);
  if (mudou) {
    await gravar(novosSeguidos);
    await gravarLoDeSiempre(novosLds);
  }
  const falhou = [...respostas.values()].some((r) => r === undefined);
  if (!falhou) await marcar().catch(() => {});
  const indisponivel = (x: { trayecto_id: string }) =>
    respostas.get(x.trayecto_id) === "indisponivel";
  return {
    conferiu: true,
    mudou,
    removidos:
      seguidos.filter(indisponivel).length + lds.filter(indisponivel).length,
  };
}
