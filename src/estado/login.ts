// Regras puras da C1 e da C2 (spec C1, C2; arq §8.2). As telas só desenham.
import { t } from "@/textos/es";
import {
  normalizarTelefone,
  PREFIXOS,
} from "../../supabase/functions/_compartilhado/telefone";

// A mesma normalização da Edge pedir-codigo.
export {
  digitosNacionais,
  normalizarTelefone,
} from "../../supabase/functions/_compartilhado/telefone";

export type Canal = "sms" | "whatsapp";
export type ErroPedido =
  "numero_invalido" | "limite" | "teto" | "servidor" | "semSinal";

/** C2: o link de reenvio aparece aos 30 s. */
export const REENVIO_S = 30;
/** C2: o código vence em 10 min (arq §8.2: otp_expiry 600). */
export const VALIDADE_S = 600;
/** C2: "Demasiados intentos" no 5º erro seguido. */
export const MAX_ERROS = 5;

/** "4141234" → "414 123 4" (o campo mostra os espaços enquanto a pessoa digita). */
export function formatarDigitando(d: string): string {
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)]
    .filter(Boolean)
    .join(" ");
}

/** Aviso debaixo do campo da C1. "Incompleto" só depois de a pessoa sair do campo. */
export function avisoNumero(
  digitos: string,
  saiuDoCampo: boolean,
): string | null {
  if (
    digitos.length >= 3 &&
    !(PREFIXOS as readonly string[]).includes(digitos.slice(0, 3))
  )
    return t.c1.prefixoInvalido;
  if (saiuDoCampo && digitos.length > 0 && digitos.length < 10)
    return t.c1.incompleto;
  return null;
}

/** [Recibir código] só liga com o número completo e válido. */
export function numeroPronto(digitos: string): boolean {
  return normalizarTelefone(digitos).ok;
}

export function mensagemPedido(erro: ErroPedido): string {
  switch (erro) {
    case "numero_invalido":
      return t.c1.prefixoInvalido;
    case "limite":
      return t.c1.limite;
    case "teto":
      return t.c1.teto;
    case "semSinal":
      return t.geral.semSinal;
    default:
      return t.geral.erroServidor;
  }
}

export type LinkReenvio = "porSms" | "outraVez" | null;

/**
 * Depois de 30 s (ou já no 5º erro): pelo WhatsApp oferece SMS; pelo SMS, outra vez.
 */
export function linkReenvio(
  canal: Canal,
  segundos: number,
  erros: number,
): LinkReenvio {
  if (segundos < REENVIO_S && erros < MAX_ERROS) return null;
  return canal === "whatsapp" ? "porSms" : "outraVez";
}

/**
 * A Auth responde igual para código errado e vencido ("otp_expired"):
 * quem separa é o relógio desde o pedido.
 */
export function motivoFalha(segundosDesdePedido: number): "vencido" | "errado" {
  return segundosDesdePedido >= VALIDADE_S ? "vencido" : "errado";
}
