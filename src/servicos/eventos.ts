// Eventos que só o app vê (arq §11.1).
// Provisório: manda na hora se há sessão e descarta se não há ou se falhar.
// O PY-056 troca o miolo pelo buffer (200 itens, 24 h, lotes de 50) sem mudar esta assinatura.
import Constants from "expo-constants";

import type { TipoEventoCliente } from "@/api/tipos";

export async function registrarEvento(
  tipo: TipoEventoCliente,
  dados: Record<string, unknown> = {},
): Promise<void> {
  try {
    const { supabase } = await import("@/api/supabase");
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const { rpc } = await import("@/api/rpc");
    await rpc.registrarEventos([
      {
        tipo,
        ts_cliente: new Date().toISOString(),
        versao_app: Constants.expoConfig?.version,
        dados,
      },
    ]);
  } catch {
    // métrica nunca atrapalha a tela
  }
}
