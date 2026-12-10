// trayecto_publico SEM sessão (arq §9.9; D-093, D-095): o link aberto e a conferência
// diária de fusão dos seguidos e do "Lo de siempre". Só a chave pública, sem JWT:
// o servidor não sabe de quem é a consulta, então não liga a conta ao trayecto seguido.
import "react-native-url-polyfill/auto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { interpretar } from "./resposta";
import type { TrayectoPublico } from "./tipos";
import { UUID_RE } from "./trayectos";

let cliente: SupabaseClient | null = null;

/** Cliente sem sessão: nada no AsyncStorage, nenhum token anexado. */
function clienteAnonimo(): SupabaseClient {
  if (cliente) return cliente;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const chave = process.env.EXPO_PUBLIC_SUPABASE_KEY;
  if (!url || !chave) throw new Error("Faltam EXPO_PUBLIC_SUPABASE_URL/KEY.");
  cliente = createClient(url, chave, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      // outra chave de armazenamento: não disputa a sessão do cliente principal
      storageKey: "puestoya-anonimo",
    },
  });
  return cliente;
}

export type ResultadoPublico =
  | { tipo: "ok"; trayecto: TrayectoPublico }
  /** oculto pelo fundador, ou o id não existe */
  | { tipo: "indisponivel" };

/**
 * Consulta um trayecto pelo id, sem sessão. `indisponivel` também para id que nem é uuid.
 * Falha de rede → ErroSemSinal; outra falha → ErroServidor (interpretar).
 */
export async function buscarTrayectoPublico(
  id: string,
): Promise<ResultadoPublico> {
  if (!UUID_RE.test(id)) return { tipo: "indisponivel" };
  const { data, error } = await clienteAnonimo().rpc("trayecto_publico", {
    p_id: id,
  });
  const r = interpretar<{ trayecto: TrayectoPublico }>(data, error);
  if (r.ok) return { tipo: "ok", trayecto: r.trayecto };
  if (r.erro === "indisponivel") return { tipo: "indisponivel" };
  throw new Error(`trayecto_publico: ${r.erro}`);
}
