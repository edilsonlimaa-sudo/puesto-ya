// O que a passageira guarda só no celular (D-015, D-019): nada disto vai ao servidor.
// - Última esquina usada: a P2 abre nela quando não há GPS (spec P2, "Sem GPS").
// - "¿Lo de siempre?" (PY-207) entra aqui.
import AsyncStorage from "@react-native-async-storage/async-storage";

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
