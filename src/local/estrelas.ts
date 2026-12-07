// E1 (PY-316b; spec E1, D-047): "uma vez por viagem". O celular guarda os apartados cuja E1
// já apareceu (com nota, ✕, ignorada ou tocando outra coisa); a rotaPara não a mostra de novo.
import AsyncStorage from "@react-native-async-storage/async-storage";

const CHAVE = "e1_vistas";
const MAX = 20; // a E1 vale 24 h: 20 viagens bastam

export async function lerE1Vistas(): Promise<string[]> {
  try {
    const v: unknown = JSON.parse((await AsyncStorage.getItem(CHAVE)) ?? "[]");
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

/** Chamar ao mostrar a E1 (junto do evento `estrelas_pedidas`); invalide ["e1Vistas"]. */
export async function marcarE1Vista(apartadoId: string): Promise<void> {
  const atual = await lerE1Vistas();
  if (atual.includes(apartadoId)) return;
  await AsyncStorage.setItem(
    CHAVE,
    JSON.stringify([apartadoId, ...atual].slice(0, MAX)),
  );
}
