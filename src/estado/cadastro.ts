// Regras puras da C4 (spec C4). O servidor confere tudo de novo
// (salvar_carro); aqui é só para avisar antes de chamar.
import type { RespostaErro } from "@/api/tipos";
import { t } from "@/textos/es";

// ── C4 ──────────────────────────────────────────────────────────────────────
export const PUESTOS_MIN = 1;
export const PUESTOS_MAX = 6;
export const PUESTOS_PADRAO = 4;

/** Maiúsculas, sem espaço nem hífen (o resto fica, para o aviso aparecer). */
export function normalizarPlaca(p: string): string {
  return p.toUpperCase().replace(/[\s-]/g, "");
}

export function placaValida(p: string): boolean {
  return /^[A-Z0-9]{6,7}$/.test(p);
}

/** Símbolo avisa na hora; tamanho errado só depois de sair do campo. */
export function avisoPlaca(p: string, saiuDoCampo: boolean): string | null {
  if (/[^A-Z0-9]/.test(p)) return t.c4.placaInvalida;
  if (saiuDoCampo && p.length > 0 && !placaValida(p)) return t.c4.placaInvalida;
  return null;
}

export function limitarPuestos(n: number): number {
  return Math.min(PUESTOS_MAX, Math.max(PUESTOS_MIN, n));
}

// ── Erros do servidor por campo ─────────────────────────────────────────────
export type CampoCadastro =
  | "papel"
  | "aceito"
  | "modelo"
  | "cor"
  | "placa"
  | "puestos"
  | "declaracao"
  | "geral";

/** Frase da spec para cada {ok:false} de salvar_carro. */
export function erroDoServidor(r: Pick<RespostaErro, "erro" | "campo">): {
  campo: CampoCadastro;
  texto: string;
} {
  const campo = (r.campo ?? "geral") as CampoCadastro;
  if (r.erro === "rodando") return { campo: "geral", texto: t.c4.rodando };
  if (r.erro === "texto_bloqueado")
    return { campo, texto: t.geral.textoBloqueado };
  if (r.erro === "invalido") {
    if (campo === "placa") return { campo, texto: t.c4.placaInvalida };
  }
  return { campo: "geral", texto: t.geral.erroServidor };
}
