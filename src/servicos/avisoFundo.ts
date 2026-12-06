// Task `aviso-fundo` (PY-025; arq §7.2; D-057). Importada pelo index.ts ANTES do
// expo-router: com o app morto, o Android sobe só o JS e roda esta task.
//
// Roda para todo push só com dados (app na frente, no fundo ou morto) e, no Android,
// para o toque em [No] / [Sí, paso] com o app no fundo ou morto. Deve ser leve:
// acha o envelope → caixa de avisos (mais novo por entidade, efeitos 1x) → a
// notificacoes.ts (já inscrita na caixa) reposta a notificação, fala e manda o recibo.
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { receberAviso } from "./caixaAvisos";
import { avisoDoPayload } from "./notificacaoAviso";
import { contextoAgora, responderPelaAcao } from "./notificacoes";

export const TAREFA_AVISO = "aviso-fundo";

type Carga = Notifications.NotificationTaskPayload;

const ehResposta = (c: Carga): c is Notifications.NotificationResponse =>
  typeof (c as { actionIdentifier?: unknown }).actionIdentifier === "string";

if (Platform.OS === "android") {
  TaskManager.defineTask<Carga>(TAREFA_AVISO, async ({ data, error }) => {
    if (error || !data) return;
    try {
      if (ehResposta(data)) {
        await responderPelaAcao(data, contextoAgora());
        return;
      }
      await receberAviso(avisoDoPayload(data), "push");
    } catch {
      // nunca derruba a task: o Android pararia de chamá-la
    }
  });
  void Notifications.registerTaskAsync(TAREFA_AVISO).catch(() => {});
}
