// Link do trayecto aberto antes do login/cadastro (arq §9.9). A rota /t/[id] grava o id e
// manda para "/"; a P1 (passageira) ou a CH1 (chofer) consome depois das checagens da §1.4.
// Só o id público do trayecto. Vale 24 h: depois disso, ela toca o link de novo.
import AsyncStorage from "@react-native-async-storage/async-storage";

import { UUID_RE } from "@/api/trayectos";

const CHAVE = "link_pendente";
export const VALIDADE_LINK_MS = 24 * 60 * 60 * 1000;

interface Guardado {
  id: string;
  em: number;
}

export async function gravarLinkPendente(
  id: string,
  agoraMs = Date.now(),
): Promise<void> {
  if (!UUID_RE.test(id)) return;
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify({ id, em: agoraMs }));
  } catch {
    // sem espaço: o link só não é lembrado
  }
}

/** O id pendente, ou null (nenhum, vencido ou lixo). Não apaga: quem consome chama apagar. */
export async function lerLinkPendente(
  agoraMs = Date.now(),
): Promise<string | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    if (!bruto) return null;
    const g = JSON.parse(bruto) as Partial<Guardado>;
    if (typeof g.id !== "string" || !UUID_RE.test(g.id)) return null;
    if (
      typeof g.em !== "number" ||
      agoraMs - g.em > VALIDADE_LINK_MS ||
      g.em > agoraMs
    )
      return null;
    return g.id;
  } catch {
    return null;
  }
}

export async function apagarLinkPendente(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHAVE);
  } catch {
    // nada a fazer
  }
}
