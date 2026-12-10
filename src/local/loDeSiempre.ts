// O que a passageira guarda só no celular (D-015, D-019): nada disto vai ao servidor.
// - Última esquina usada: a P2 abre nela quando não há GPS (spec P2, "Sem GPS").
// - "¿Lo de siempre?" (PY-207; R12): trayecto + sentido + esquina das 2 viagens mais
//   recentes e diferentes; a regra fica em regrasTrayectos.ts (pura). A conferência de
//   fusão (trayectosSeguidos.ts) troca o trayecto juntado pelo canônico.
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  incluirLoDeSiempre,
  lerListaLoDeSiempre,
  type LoDeSiempre,
  quitarLoDeSiempre,
} from "./regrasTrayectos";

export type { LoDeSiempre } from "./regrasTrayectos";

const CHAVE_ULTIMA_ESQUINA = "pasajero_ultima_esquina";

export interface EsquinaGuardada {
  lat: number;
  lng: number;
  /** nome mostrado na P2 ("Av. Orinoco con Av. Juncal", "Cerca de …") */
  nome: string;
}

function ehEsquina(v: unknown): v is EsquinaGuardada {
  const e = v as EsquinaGuardada | null;
  return (
    !!e &&
    typeof e.lat === "number" &&
    typeof e.lng === "number" &&
    typeof e.nome === "string"
  );
}

export async function lerUltimaEsquina(): Promise<EsquinaGuardada | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE_ULTIMA_ESQUINA);
    const v: unknown = bruto ? JSON.parse(bruto) : null;
    return ehEsquina(v) ? v : null;
  } catch {
    return null;
  }
}

export async function salvarUltimaEsquina(e: EsquinaGuardada): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE_ULTIMA_ESQUINA, JSON.stringify(e));
  } catch {
    // sem espaço no aparelho: a P2 só não abre na última esquina
  }
}

// ── "¿Lo de siempre?" (PY-207) ───────────────────────────────────────────────
const DISCO_LO_DE_SIEMPRE = "lo_de_siempre";
/** Chave do TanStack Query da lista (P1 lê; P5 invalida ao salvar). */
export const CHAVE_LO_DE_SIEMPRE = ["pasajero", "loDeSiempre"] as const;

export async function lerLoDeSiempre(): Promise<LoDeSiempre[]> {
  try {
    const bruto = await AsyncStorage.getItem(DISCO_LO_DE_SIEMPRE);
    return lerListaLoDeSiempre(bruto ? JSON.parse(bruto) : null);
  } catch {
    return [];
  }
}

export async function gravarLoDeSiempre(lista: LoDeSiempre[]): Promise<void> {
  try {
    await AsyncStorage.setItem(DISCO_LO_DE_SIEMPRE, JSON.stringify(lista));
  } catch {
    // sem espaço no aparelho: a P1 só não mostra o cartão
  }
}

/** Chamado quando o apartado chega a subiu_* (spec P5): o par do carro em que ela subiu. */
export async function salvarLoDeSiempre(item: LoDeSiempre): Promise<void> {
  await gravarLoDeSiempre(incluirLoDeSiempre(await lerLoDeSiempre(), item));
}

/** Toque longo → "Quitar" (spec P1). */
export async function quitarDoLoDeSiempre(item: LoDeSiempre): Promise<void> {
  await gravarLoDeSiempre(quitarLoDeSiempre(await lerLoDeSiempre(), item));
}
