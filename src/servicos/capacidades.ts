// Capacidade nativa, separada do AMBIENTE (D-064 §3.1):
// AMBIENTE decide servidores e credenciais; isto decide qual adaptador nativo roda.
// No Expo Go e na web não há MapLibre, localização em segundo plano nem push remoto.
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

/** true num development build ou num build de loja, no Android. */
export const temNativo: boolean =
  Platform.OS === "android" &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
