// `apartado_cache` (arq §9.6, D-027): com o apartado aberto, o celular guarda o carro
// (placa, modelo, nome, letreiro), a esquina e a última distância. Sem rede ao abrir
// o app, a P5 mostra isso ("Sin señal de José · última vez a 300 m"). Só no celular.
// A regra de quando o cache serve (cacheUtil) fica na p5.ts, que é pura.
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ApartadoCache } from "./p5";

const CHAVE = "apartado_cache";

export async function lerApartadoCache(): Promise<ApartadoCache | null> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    return bruto ? (JSON.parse(bruto) as ApartadoCache) : null;
  } catch {
    return null;
  }
}

export async function salvarApartadoCache(c: ApartadoCache): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(c));
  } catch {
    // sem espaço: sem rede, a P5 só não terá os dados guardados
  }
}

export async function limparApartadoCache(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHAVE);
  } catch {
    // nada a fazer
  }
}
