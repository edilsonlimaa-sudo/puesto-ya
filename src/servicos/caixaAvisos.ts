// Caixa de avisos do aparelho (PY-111): a regra de estado/avisos.ts gravada no
// AsyncStorage, lida também pela task `aviso-fundo` (N1). Toda chegada, pelo
// Realtime ou pelo push, passa por `receberAviso`; quem mostra a notificação,
// fala ou abre a CH2 se inscreve em `aoDecidir` (notificacoes.ts, telas).
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Device from "expo-device";
import { create } from "zustand";

import type { CanalAviso, EnvelopeAviso } from "@/api/tipos";
import {
  caixaDeTexto,
  criarRecebedor,
  type Decisao,
  lerEnvelope,
} from "@/estado/avisos";
import { agoraServidor } from "@/estado/relogio";
import { useLocal } from "@/estado/store";

import { registrarEvento } from "./eventos";

const CHAVE = "avisos_caixa";

const recebedor = criarRecebedor({
  ler: async () => {
    try {
      return caixaDeTexto(await AsyncStorage.getItem(CHAVE));
    } catch {
      return caixaDeTexto(null);
    }
  },
  gravar: async (c) => {
    try {
      await AsyncStorage.setItem(CHAVE, JSON.stringify(c));
    } catch {
      // sem gravar, o pior caso é a voz repetir numa task de fundo
    }
  },
});

/** Mais novo válido por entidade, para as telas (CH2, P5…). */
export const useAvisos = create<{
  porEntidade: Record<string, EnvelopeAviso>;
}>()(() => ({ porEntidade: {} }));

type Ouvinte = (d: Decisao) => void;
const ouvintes = new Set<Ouvinte>();

/** Inscreve quem age sobre a decisão (notificação, voz, recibo). Devolve o desligar. */
export function aoDecidir(fn: Ouvinte): () => void {
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
  };
}

/** Entrada única dos avisos. Envelope inválido é ignorado (devolve null). */
export async function receberAviso(
  payload: unknown,
  canal: CanalAviso,
): Promise<Decisao | null> {
  const env = lerEnvelope(payload);
  if (!env) return null;
  const agora = agoraServidor(useLocal.getState().diferencaRelogioMs);
  if (canal === "push") {
    void registrarEvento("push_latencia", {
      tipo: env.tipo,
      ms: Math.max(0, Math.round(agora - Date.parse(env.enviado_em))),
      // por fabricante (PY-192): Xiaomi, Tecno e Infinix seguram o FCM (arq §7.2)
      fabricante: Device.manufacturer,
      modelo: Device.modelName,
    });
  }
  const d = await recebedor(env, canal, agora);
  useAvisos.setState((s) => {
    const porEntidade = { ...s.porEntidade };
    if (d.aviso) porEntidade[d.entidade_id] = d.aviso;
    else delete porEntidade[d.entidade_id];
    return { porEntidade };
  });
  for (const fn of ouvintes) {
    try {
      fn(d);
    } catch {
      // um ouvinte com erro não impede os outros
    }
  }
  return d;
}
