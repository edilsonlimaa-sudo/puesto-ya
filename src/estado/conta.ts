// Regras puras da C6 (spec C6; tela c6-mi-cuenta-chofer.png).

/** "+584149876543" → "0414 987 6543". Outro formato volta como veio. */
export function telefoneLocal(e164: string): string {
  const m = /^\+?58(\d{3})(\d{3})(\d{4})$/.exec(e164.replace(/\s/g, ""));
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : e164;
}

const NBSP = " "; // a placa nunca quebra de linha no meio

/** Placa salva sem espaço (C4): "AB123CD" → "AB 123 CD"; "ABC123" → "ABC 123". */
export function formatarPlaca(placa: string): string {
  if (/^[A-Z]{2}\d{3}[A-Z]{2}$/.test(placa))
    return [placa.slice(0, 2), placa.slice(2, 5), placa.slice(5)].join(NBSP);
  if (placa.length === 6) return [placa.slice(0, 3), placa.slice(3)].join(NBSP);
  return placa;
}

/** Letra do avatar: a primeira do nome, maiúscula. */
export function inicial(nome: string | null): string {
  return (nome?.trim().charAt(0) ?? "").toLocaleUpperCase("es");
}
