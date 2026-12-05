// Telefone venezuelano (spec C1, arq §8.2). Usado pela C1 do app e pela Edge pedir-codigo.
// Puro, sem imports: o Deno e o Metro leem o mesmo arquivo.

export const PREFIXOS = ["412", "414", "416", "422", "424", "426"] as const;

export type Telefone =
  | { ok: true; e164: string; nacional: string }
  | { ok: false; motivo: "incompleto" | "prefixo" };

/** Só os 10 dígitos nacionais: tira "+58"/"58" colado e o 0 inicial ("0414…"). */
export function digitosNacionais(entrada: string): string {
  let d = entrada.replace(/\D/g, "");
  if (d.startsWith("58") && d.length >= 12) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(0, 10);
}

/** "0414-123 4567", "+58 414 1234567", "584141234567" → +584141234567 */
export function normalizarTelefone(entrada: string): Telefone {
  const d = digitosNacionais(entrada);
  if (
    d.length >= 3 &&
    !(PREFIXOS as readonly string[]).includes(d.slice(0, 3))
  ) {
    return { ok: false, motivo: "prefixo" };
  }
  if (d.length < 10) return { ok: false, motivo: "incompleto" };
  return { ok: true, e164: `+58${d}`, nacional: d };
}

/** Para logs: +58414***4567 (nunca o número inteiro). */
export function mascarar(telefone: string): string {
  const d = telefone.replace(/\D/g, "");
  return `+${d.slice(0, 5)}***${d.slice(-4)}`;
}
