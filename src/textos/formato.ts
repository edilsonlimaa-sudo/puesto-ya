// Formatos da tela (spec §2 "Convenções", D-036). Só distância, nunca tempo de chegada (R2).

/** Arredonda ao múltiplo de `passo` (padrão 50 m, parâmetro `arredondar_m`). */
export function arredondar(metros: number, passo = 50): number {
  return Math.round(metros / passo) * passo;
}

/** Vírgula decimal: 4.8 → "4,8". Sem ",0" no fim. */
export function decimal(n: number, casas = 1): string {
  const fator = 10 ** casas;
  const r = Math.round(n * fator) / fator;
  return String(r).replace(".", ",");
}

/** "600 m", "1 km", "1,3 km". */
export function metros(m: number, passo = 50): string {
  const r = arredondar(m, passo);
  if (r >= 1000) return `${decimal(r / 1000)} km`;
  return `${r} m`;
}

/** "a 600 m", "a 1 km". */
export function aDistancia(m: number, passo = 50): string {
  return `a ${metros(m, passo)}`;
}

/** "AB123CD" → "AB 123 CD": espaço entre cada grupo de letras e de números. */
export function placa(p: string): string {
  return (
    p
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .match(/[A-Z]+|[0-9]+/g)
      ?.join(" ") ?? ""
  );
}

/** "+584141234567" → "+58 414 123 4567". Outro formato volta como veio. */
export function telefone(e164: string): string {
  const m = /^\+58(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+58 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

/**
 * Hora curta do celular, como na C6: "2:15 p. m.", "11:05 a. m.", "12:00 p. m.".
 * Montada à mão: o toLocaleTimeString varia entre versões do Android (e usa espaço especial).
 */
export function horaCurta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${h12}:${mm} ${h < 12 ? "a. m." : "p. m."}`;
}
