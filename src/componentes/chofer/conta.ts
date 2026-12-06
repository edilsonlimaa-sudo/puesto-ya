// Regras puras da C6 completa (spec C6; PY-206). As da versão mínima estão em @/estado/conta.
import type { Resposta, Viagem } from "@/api/tipos";

/** Maturín é UTC−4 o ano todo (sem horário de verão). */
const FUSO_MS = -4 * 60 * 60 * 1000;

/** "2026-12-06T18:15:00Z" → "2:15 p. m." (hora de Venezuela). */
export function horaCurta(iso: string): string {
  const d = new Date(Date.parse(iso) + FUSO_MS);
  const h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${h < 12 ? "a. m." : "p. m."}`;
}

/** Item de "Reportar un viaje de hoy": primeiro nome (ou a esquina) + hora do Sí. */
export function rotuloViagem(v: Viagem): string {
  return [v.nome ?? v.esquina_nome, horaCurta(v.aceito_em)]
    .filter(Boolean)
    .join(" · ");
}

/** "Escríbenos": WhatsApp do `contato_suporte`; sem número, nada a abrir. */
export function linkWhatsApp(
  contato: string | null | undefined,
): string | null {
  const digitos = (contato ?? "").replace(/\D/g, "");
  return digitos ? `https://wa.me/${digitos}` : null;
}

export type DesfechoApagar = "apagada" | "pendente" | "erro";

/** Resposta do `apagar_conta`: `rodando` = rodando, pedido ou apartado aberto. */
export function desfechoApagar(r: Resposta<object>): DesfechoApagar {
  if (r.ok) return "apagada";
  return r.erro === "rodando" ? "pendente" : "erro";
}
