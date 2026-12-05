// Id do aparelho para o limite de 5 códigos por dia (arq §8.2).
// Android: getAndroidId (sobrevive à reinstalação). Web/outros (só desenvolvimento):
// um id sorteado e guardado no AsyncStorage.
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import { Platform } from "react-native";

const CHAVE = "instalacao_id";

export async function instalacaoId(): Promise<string> {
  if (Platform.OS === "android") {
    const id = Application.getAndroidId();
    if (id) return id;
  }
  const salvo = await AsyncStorage.getItem(CHAVE);
  if (salvo) return salvo;
  const novo = `dev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  await AsyncStorage.setItem(CHAVE, novo);
  return novo;
}
