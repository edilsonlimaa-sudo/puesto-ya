// Login por código (arq §8.2): Edge pedir-codigo e verifyOtp da Auth.
import {
  FunctionsFetchError,
  isAuthRetryableFetchError,
} from "@supabase/supabase-js";

import type { Canal, ErroPedido } from "@/estado/login";
import { instalacaoId } from "@/local/instalacao";

import type { PedidoCodigo, RespostaPedirCodigo } from "./tipos";

export type ResultadoPedido =
  { ok: true; canal: Canal } | { ok: false; erro: ErroPedido };

/** Nunca lança: sem rede → `semSinal`; qualquer outra falha → `servidor`. */
export async function pedirCodigo(
  e164: string,
  canal?: Canal,
): Promise<ResultadoPedido> {
  try {
    const { supabase } = await import("./supabase");
    const corpo: PedidoCodigo = {
      telefone: e164,
      instalacao_id: await instalacaoId(),
      ...(canal ? { canal } : {}),
    };
    const { data, error } =
      await supabase.functions.invoke<RespostaPedirCodigo>("pedir-codigo", {
        body: corpo,
      });
    if (error) {
      return {
        ok: false,
        erro: error instanceof FunctionsFetchError ? "semSinal" : "servidor",
      };
    }
    if (!data || typeof data.ok !== "boolean")
      return { ok: false, erro: "servidor" };
    return data;
  } catch {
    return { ok: false, erro: "servidor" };
  }
}

export type ResultadoVerificacao =
  { ok: true } | { ok: false; erro: "invalido" | "semSinal" | "servidor" };

/** A Auth não separa código errado de vencido: quem separa é o motivoFalha. */
export async function verificarCodigo(
  e164: string,
  codigo: string,
): Promise<ResultadoVerificacao> {
  try {
    const { supabase } = await import("./supabase");
    const { error } = await supabase.auth.verifyOtp({
      phone: e164,
      token: codigo,
      type: "sms",
    });
    if (!error) return { ok: true };
    if (isAuthRetryableFetchError(error))
      return { ok: false, erro: "semSinal" };
    if (error.status && error.status >= 400 && error.status < 500)
      return { ok: false, erro: "invalido" };
    return { ok: false, erro: "servidor" };
  } catch {
    return { ok: false, erro: "semSinal" };
  }
}
