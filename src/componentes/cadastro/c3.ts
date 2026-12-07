// Regras puras da C3 nova (spec C3; D-080, D-082). O servidor (salvar_identidade) confere
// tudo de novo; aqui é só para avisar antes de chamar e para traduzir a resposta.
import type { EstadoAtual, RespostaErro } from "@/api/tipos";
import { t } from "@/textos/es";

// ── Nombres e apellidos ──────────────────────────────────────────────────────
export const NOME_MAX = 40;

/** Como o servidor guarda: sem espaços nas pontas, sem espaço duplo, apóstrofo reto. */
export function limparNome(v: string): string {
  return v.trim().replace(/\s+/g, " ").replace(/’/g, "'");
}

/** Mesma regra do salvar_identidade: letras (com acento), espaço, hífen e apóstrofo; até 40. */
export function nomeCompletoValido(v: string): boolean {
  const n = limparNome(v);
  return (
    n.length > 0 && n.length <= NOME_MAX && /^\p{L}+([ '-]\p{L}+)*$/u.test(n)
  );
}

/**
 * "Escribe tu nombre solo con letras.": número ou símbolo avisa na hora;
 * hífen ou apóstrofo solto no fim só depois de sair do campo.
 */
export function avisoNomeCompleto(
  v: string,
  saiuDoCampo: boolean,
): string | null {
  const n = limparNome(v);
  if (!n) return null;
  if (/[^\p{L} '-]/u.test(n) || n.length > NOME_MAX)
    return t.c3.nombresInvalido;
  if (saiuDoCampo && !nomeCompletoValido(n)) return t.c3.nombresInvalido;
  return null;
}

/** Primeiro nome mostrado à outra pessoa: a 1ª palavra de Nombres ("María José" → "María"). */
export function primeiroNome(nombres: string): string {
  return limparNome(nombres).split(/[ '-]/)[0] ?? "";
}

// ── Cédula ───────────────────────────────────────────────────────────────────
export type LetraCedula = "V" | "E";

/** Só dígitos: o teclado é numérico, mas colar "12.345.678" ainda chega aqui. */
export function soDigitos(v: string): string {
  return v.replace(/[\s.\-]/g, "");
}

export function cedulaValida(numero: string): boolean {
  return /^\d{6,9}$/.test(soDigitos(numero));
}

/** "Revisa tu cédula: solo números.": letra avisa na hora; tamanho, depois de sair do campo. */
export function avisoCedula(
  numero: string,
  saiuDoCampo: boolean,
): string | null {
  const n = soDigitos(numero);
  if (!n) return null;
  if (/\D/.test(n) || n.length > 9) return t.c3.cedulaInvalida;
  if (saiuDoCampo && n.length < 6) return t.c3.cedulaInvalida;
  return null;
}

/** "V12345678": o que vai para o salvar_identidade. */
export function cedulaParaEnvio(letra: LetraCedula, numero: string): string {
  return `${letra}${soDigitos(numero)}`;
}

/** Letra da máscara do servidor ("E-••••5678" → "E"); padrão V. */
export function letraDaMascara(
  mascara: string | null | undefined,
): LetraCedula {
  return mascara?.startsWith("E") ? "E" : "V";
}

// ── Fecha de nacimiento ──────────────────────────────────────────────────────
export const IDADE_MINIMA = 18;
export const ANO_MINIMO = 1900;

export interface Hoje {
  ano: number;
  mes: number; // 1–12
  dia: number;
}

export function hojeDe(d: Date): Hoje {
  return { ano: d.getFullYear(), mes: d.getMonth() + 1, dia: d.getDate() };
}

export type DataNascimento =
  | { tipo: "incompleta" }
  | { tipo: "invalida" }
  | { tipo: "menor"; iso: string }
  | { tipo: "ok"; iso: string };

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Dia, mês e ano digitados → data conferida (31/02 é inválida; menor de 18, recusada). */
export function lerNascimento(
  dia: string,
  mes: string,
  ano: string,
  hoje: Hoje,
): DataNascimento {
  if (!dia.trim() || !mes.trim() || ano.trim().length < 4)
    return { tipo: "incompleta" };
  if (![dia, mes, ano].every((p) => /^\d+$/.test(p.trim())))
    return { tipo: "invalida" };
  const d = Number(dia);
  const m = Number(mes);
  const a = Number(ano);
  if (m < 1 || m > 12 || d < 1) return { tipo: "invalida" };
  const diasNoMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
  if (d > diasNoMes) return { tipo: "invalida" };
  const depoisDeHoje =
    a > hoje.ano ||
    (a === hoje.ano && (m > hoje.mes || (m === hoje.mes && d > hoje.dia)));
  if (a < ANO_MINIMO || depoisDeHoje) return { tipo: "invalida" };
  const iso = `${pad(a, 4)}-${pad(m)}-${pad(d)}`;
  const idade =
    hoje.ano - a - (hoje.mes < m || (hoje.mes === m && hoje.dia < d) ? 1 : 0);
  return idade < IDADE_MINIMA ? { tipo: "menor", iso } : { tipo: "ok", iso };
}

/** Frase da data: "Revisa la fecha." ou "Puesto Ya es solo para mayores de 18 años." */
export function avisoNascimento(d: DataNascimento): string | null {
  if (d.tipo === "invalida") return t.c3.dataInvalida;
  if (d.tipo === "menor") return t.c3.menor;
  return null;
}

// ── O formulário inteiro ─────────────────────────────────────────────────────
export interface FormC3 {
  nombres: string;
  apellidos: string;
  letra: LetraCedula;
  numero: string;
  dia: string;
  mes: string;
  ano: string;
}

/** Primeiro cadastro pede papel e termos; os outros modos (conta antiga, V7) só os dados. */
export function c3Pronto(
  f: FormC3,
  hoje: Hoje,
  extra: { pedePapel: boolean; papel: unknown; aceito: boolean },
): boolean {
  const dados =
    nomeCompletoValido(f.nombres) &&
    nomeCompletoValido(f.apellidos) &&
    cedulaValida(f.numero) &&
    lerNascimento(f.dia, f.mes, f.ano, hoje).tipo === "ok";
  if (!dados) return false;
  return !extra.pedePapel || (extra.papel !== null && extra.aceito);
}

// ── Resposta do servidor ─────────────────────────────────────────────────────
export type CampoC3 =
  "nombres" | "apellidos" | "cedula" | "nascimento" | "geral";

export interface ErroC3 {
  campo: CampoC3;
  texto: string;
  /** "Esta cédula ya tiene una cuenta…" leva o link "Escríbenos". */
  escribenos?: boolean;
}

/** Frase da spec para cada {ok:false} do salvar_identidade (o evento cadastro_recusado é do servidor). */
export function erroC3(
  r: Pick<RespostaErro, "erro" | "campo" | "motivo">,
): ErroC3 {
  if (r.erro === "cedula_em_uso")
    return {
      campo: "cedula",
      texto: t.c3.cedulaEmUso,
      escribenos: true,
    };
  const campo = r.campo;
  if (
    r.erro === "texto_bloqueado" &&
    (campo === "nombres" || campo === "apellidos")
  )
    return { campo, texto: t.c3.nomeBloqueado };
  if (r.erro === "invalido") {
    if (campo === "nombres" || campo === "apellidos")
      return { campo, texto: t.c3.nombresInvalido };
    if (campo === "cedula") return { campo, texto: t.c3.cedulaInvalida };
    if (campo === "nascimento")
      return r.motivo === "menor"
        ? { campo, texto: t.c3.menor }
        : { campo, texto: t.c3.dataInvalida };
  }
  return { campo: "geral", texto: t.geral.erroServidor };
}

// ── Modo da tela ─────────────────────────────────────────────────────────────
/**
 * - `novo`: primeiro cadastro (papel e termos ainda não salvos);
 * - `dados`: conta criada antes da D-080, ou voltou da V1 antes do primeiro envio
 *   (só nombres, apellidos, cédula e fecha; papel e termos já valem);
 * - `reenvio`: V7 "Los datos no coinciden con tu cédula." → [Enviar de nuevo] já abriu a
 *   tentativa seguinte; [Seguir] vai ao próximo passo do reenvio, ou [Enviar] se for o único.
 */
export type ModoC3 = "novo" | "dados" | "reenvio";

export function modoC3(
  e: Pick<EstadoAtual, "usuario" | "verificacao">,
): ModoC3 {
  if (!e.usuario.papel) return "novo";
  const c = e.verificacao?.conta;
  if (
    c &&
    c.estado === "rascunho" &&
    c.tentativa > 1 &&
    c.decidido_em &&
    c.motivos.includes("datos")
  )
    return "reenvio";
  return "dados";
}
