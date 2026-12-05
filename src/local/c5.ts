// A C5 é do celular (arq §2.3): marcada só no aparelho.
import AsyncStorage from "@react-native-async-storage/async-storage";

const CHAVE = "c5_ok";

export async function lerC5Ok(): Promise<boolean> {
  return (await AsyncStorage.getItem(CHAVE)) === "1";
}

export async function gravarC5Ok(): Promise<void> {
  await AsyncStorage.setItem(CHAVE, "1");
}
