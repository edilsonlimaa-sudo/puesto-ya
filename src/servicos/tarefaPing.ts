// Task `ping-chofer` (PY-020; arq §9.4, §9.5). Importada pelo index.ts ANTES do
// expo-router: o serviço em primeiro plano chama esta task a cada leitura do GPS,
// com o app na frente, no fundo ou com a tela bloqueada.
import type * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { deLocation } from "./localizacao";
import { contextoAgora } from "./notificacoes";
import { enviarLote, TAREFA_PING } from "./servicoRodando";

if (Platform.OS === "android") {
  TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(
    TAREFA_PING,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;
      try {
        await enviarLote(data.locations.map(deLocation), contextoAgora());
      } catch {
        // nunca derruba a task: o Android pararia de chamá-la
      }
    },
  );
}
