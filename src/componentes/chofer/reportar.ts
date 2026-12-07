// Regras puras da C7 · Reportar (spec C7; D-020: revisão humana, nunca bloqueio automático).
// Rota (contrato com a trilha Passageiro): /cuenta/reportar?apartado=<id>&motivo=<opcional>
import type {
  ApartadoChofer,
  ApartadoPassageiro,
  MotivoReport,
  Papel,
  Resposta,
  Viagem,
} from "@/api/tipos";
import { formatarPlaca } from "@/estado/conta";

/** "Cuéntanos más (opcional)": até 300 caracteres (o servidor recusa mais). */
export const TEXTO_MAX = 300;

const PASSAGEIRO: readonly MotivoReport[] = [
  "me_tratou_mal",
  "letreiro_falso",
  "carro_nao_confere",
  "marcou_que_subi",
  "manejo_mal", // D-083
  "nao_era_a_pessoa", // D-081 (o servidor recusa do chofer)
  "outro",
];
const CHOFER: readonly MotivoReport[] = ["me_tratou_mal", "outro"];

/** Opções por papel: o chofer só tem "Me trató mal" e "Otro". */
export function motivosPara(papel: Papel | null): readonly MotivoReport[] {
  return papel === "chofer" ? CHOFER : PASSAGEIRO;
}

/**
 * O motivo que já vem marcado pela rota (ex.: "No me he subido" → marcou_que_subi).
 * Só vale se for uma opção deste papel; senão, nada marcado.
 */
export function motivoInicial(
  param: string | string[] | undefined,
  papel: Papel | null,
): MotivoReport | null {
  const v = Array.isArray(param) ? param[0] : param;
  return motivosPara(papel).find((m) => m === v) ?? null;
}

/** O id do apartado da rota (expo-router pode dar lista). */
export function apartadoDaRota(
  param: string | string[] | undefined,
): string | null {
  const v = Array.isArray(param) ? param[0] : param;
  return v ? v : null;
}

/** Texto enviado: sem espaços nas pontas; vazio vai como nada. */
export function textoParaEnviar(texto: string): string | undefined {
  const limpo = texto.trim().slice(0, TEXTO_MAX);
  return limpo ? limpo : undefined;
}

export interface Sobre {
  nome: string;
  /** "Malibu blanco AB 123 CD": só para o passageiro */
  carro: string | null;
}

/**
 * De quem é o reporte. O nome vem das viagens de hoje (estado_atual com viagens) ou,
 * se não estiver lá, do apartado ativo; o carro (só para o passageiro) da viagem ou do apartado ativo.
 * Sem nome conhecido: null (a linha "Sobre …" não aparece).
 */
export function sobreQuem(
  apartadoId: string,
  e: {
    papel: Papel | null;
    viagens?: Viagem[];
    apartados?: ApartadoChofer[];
    apartado?: ApartadoPassageiro | null;
  },
): Sobre | null {
  const viagem = e.viagens?.find((v) => v.apartado_id === apartadoId);
  if (e.papel === "chofer") {
    const nome =
      viagem?.nome ?? e.apartados?.find((a) => a.id === apartadoId)?.nome;
    return nome ? { nome, carro: null } : null;
  }
  const atual = e.apartado?.id === apartadoId ? e.apartado.carro : null;
  const nome = viagem?.nome ?? atual?.nome_chofer;
  if (!nome) return null;
  const c = viagem?.placa ? viagem : atual;
  const partes = [c?.modelo, c?.cor].filter(Boolean).join(" ");
  const placa = c?.placa ? formatarPlaca(c.placa) : "";
  const carro = [partes, placa].filter(Boolean).join(" ");
  return { nome, carro: carro || null };
}

export type Desfecho = "enviado" | "jaReportado" | "erro";

/** Resposta do `reportar` → o que a tela mostra. */
export function desfecho(r: Resposta<{ report_id: string }>): Desfecho {
  if (r.ok) return "enviado";
  if (r.erro === "ja_reportado") return "jaReportado";
  return "erro";
}

/**
 * Vindo do "No me he subido" da P5 (spec P5): o fim aparece na própria P5
 * ("Recibimos tu reporte…" + [Buscar otro carro]); a C7 não mostra a tela de enviado.
 * Contrato com a trilha Passageiro: /apartado?apartado=<id>&reportado=1.
 */
export function voltaParaP5(
  motivoDaRota: string | string[] | undefined,
  d: Desfecho,
): boolean {
  const m = Array.isArray(motivoDaRota) ? motivoDaRota[0] : motivoDaRota;
  return m === "marcou_que_subi" && d !== "erro";
}
