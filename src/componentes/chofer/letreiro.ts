// Regras puras da CH1 · ¿Qué dice tu letrero? (spec CH1; D-026, D-028).
// A tela só desenha. O servidor confere de novo (validar_pontas, PY-061): aqui só
// o que dá para dizer antes do toque; bloqueio e apelidos só ele sabe.
import type { Carro, EstadoAtual, RespostaErro, Sentido } from "@/api/tipos";
import {
  type Fabricante,
  type OtimizacaoBateria,
  passoAvisos,
  passoLocalizacao,
  type PermAvisos,
  type PermLocalizacao,
} from "@/estado/preparar";
import { formatarPlaca } from "@/estado/conta";

/** Spec CH1 "Ponta > 30 caracteres" (o servidor recusa acima disso). */
export const MAX_PONTA = 30;

export type Campo = "a" | "b";
export type ErroPonta = "longa" | "iguais" | "bloqueado";

export interface Letreiro {
  pontaA: string;
  pontaB: string;
  sentido: Sentido;
  livres: number;
}

/** Igual ao `interno.normalizar` do servidor: sem acento, minúsculas, espaços únicos. */
export function normalizarPonta(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Estado "Volta": último letreiro e sentido (a sessão mais recente vem sempre no
 * estado_atual). Primeira vez: campos vazios. Livres começa com o carro vazio.
 */
export function letreiroInicial(estado: EstadoAtual): Letreiro {
  const total = estado.carro?.puestos ?? 0;
  const s = estado.sessao;
  return {
    pontaA: s?.ponta_a ?? "",
    pontaB: s?.ponta_b ?? "",
    sentido: s?.sentido ?? "b",
    livres: total,
  };
}

/** O que se vê antes de tocar: longa em cada campo; iguais no segundo. */
export function errosLocais(
  l: Pick<Letreiro, "pontaA" | "pontaB">,
): Partial<Record<Campo, ErroPonta>> {
  const erros: Partial<Record<Campo, ErroPonta>> = {};
  if (l.pontaA.trim().length > MAX_PONTA) erros.a = "longa";
  if (l.pontaB.trim().length > MAX_PONTA) erros.b = "longa";
  const a = normalizarPonta(l.pontaA);
  if (!erros.b && a !== "" && a === normalizarPonta(l.pontaB))
    erros.b = "iguais";
  return erros;
}

/** [Salir a rodar] só com as duas pontas escritas e sem erro na tela. */
export function podeSair(
  l: Pick<Letreiro, "pontaA" | "pontaB">,
  erros: Partial<Record<Campo, ErroPonta>>,
): boolean {
  return (
    l.pontaA.trim() !== "" &&
    l.pontaB.trim() !== "" &&
    erros.a === undefined &&
    erros.b === undefined
  );
}

export function limitarLivres(n: number, total: number): number {
  return Math.max(0, Math.min(total, n));
}

/** "Malibu blanco · AB 123 CD" */
export function linhaCarro(c: Carro): string {
  return `${c.modelo} ${c.cor} · ${formatarPlaca(c.placa)}`;
}

/** Recusa do sair_a_rodar → onde mostrar e o quê. `geral` = "Algo falló…". */
export type FalhaSair =
  { tipo: "ponta"; campo: Campo; erro: ErroPonta } | { tipo: "geral" };

export function falhaDoServidor(r: RespostaErro): FalhaSair {
  const campo: Campo | null =
    r.campo === "ponta_a" ? "a" : r.campo === "ponta_b" ? "b" : null;
  if (r.erro === "texto_bloqueado" && campo)
    return { tipo: "ponta", campo, erro: "bloqueado" };
  const motivo = (r as RespostaErro & { motivo?: string }).motivo;
  if (
    r.erro === "invalido" &&
    campo &&
    (motivo === "longa" || motivo === "iguais")
  )
    return { tipo: "ponta", campo, erro: motivo };
  return { tipo: "geral" };
}

/**
 * Spec CH1 "Falta permissão": [Salir a rodar] abre a C5 se falta um passo essencial
 * (ubicación precisa, avisos, batería; a voz não é). A bateria só dá para conferir
 * onde o Android deixa e a marca não tem ajuste próprio; senão vale o "Ya lo hice"
 * da C5, que já foi feita neste aparelho.
 */
export function faltaPassoEssencial(p: {
  localizacao: PermLocalizacao;
  avisos: PermAvisos;
  bateria: OtimizacaoBateria;
  marca: Fabricante;
}): boolean {
  if (passoLocalizacao(p.localizacao, "chofer") !== "feito") return true;
  if (passoAvisos(p.avisos) !== "feito") return true;
  return p.bateria === true && p.marca === "outro";
}

/** Sugestões do autocompletar sem a que já está escrita igual. */
export function sugestoesVisiveis(
  sugestoes: string[],
  texto: string,
): string[] {
  const n = normalizarPonta(texto);
  return sugestoes.filter((s) => normalizarPonta(s) !== n);
}

/**
 * Tamanho da letra da ponta na placa amarela: o texto cabe numa linha (sem a fonte
 * condensada do kit, a do sistema é mais larga). Entre 22 e 44.
 */
export function tamanhoPonta(texto: string, largura = 290): number {
  const n = Math.max(texto.trim().length, 1);
  return Math.max(22, Math.min(44, Math.floor(largura / (n * 0.62))));
}
