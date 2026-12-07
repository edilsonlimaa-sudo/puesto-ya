// Regras puras das câmeras V2–V6 e da V1 (spec V; D-080, D-081). A ordem das peças, a rota de
// cada uma e o reenvio vêm de @/estado/verificacao; aqui, o que cada tela decide.
import type {
  MotivoRejeicao,
  Papel,
  Peca,
  TipoVerificacao,
  Verificacao,
  VerificacaoEstado,
} from "@/api/tipos";
import type { Rota } from "@/estado/rotas";
import {
  indicadorFoto,
  PECA_DO_MOTIVO,
  pecasConta,
  proximaPeca,
  ROTA_DA_PECA,
} from "@/estado/verificacao";
import type { PermCamera } from "@/servicos/camera";
import type { ResultadoEnvio } from "@/servicos/fotosVerificacao";
import { t } from "@/textos/es";

// ── Em que verificação a câmera está ─────────────────────────────────────────
/**
 * - `conta`: primeiro envio (V1 → V2 → … → V6, com "Foto 2 de 5");
 * - `reenvio`: V7 [Enviar de nuevo], só as peças dos motivos, sem indicador;
 * - `trocaCarro` (V5 pela C4 fora do cadastro) e `trocaPerfil` (V6 pela C6): uma foto, [Enviar].
 */
export type ModoFoto = "conta" | "reenvio" | "trocaCarro" | "trocaPerfil";

export interface ContextoFoto {
  modo: ModoFoto;
  tipo: TipoVerificacao;
  /** A verificação desta câmera (null: a troca ainda não foi aberta no servidor). */
  v: Verificacao | null;
  /** As peças deste envio, na ordem das telas. */
  passos: Peca[];
  indicador: { n: number; total: number } | null;
  /** Peça seguinte ([Usar esta]); null = esta é a última e mostra [Enviar]. */
  proxima: Peca | null;
  /** Para onde a seta de voltar leva. */
  voltar: Rota;
}

/** Fez uma rejeição e já abriu a tentativa seguinte (V7 → [Enviar de nuevo]). */
export function emReenvio(c: Verificacao | null): boolean {
  return !!c && c.tentativa > 1 && !!c.decidido_em;
}

/** Peças pedidas pelos motivos, na ordem das telas ("datos" não tem foto). */
export function pecasDosMotivos(
  motivos: MotivoRejeicao[],
  papel: Papel,
): Peca[] {
  const pedidas = new Set(motivos.map((m) => PECA_DO_MOTIVO[m]));
  return pecasConta(papel).filter((p) => pedidas.has(p));
}

export function contextoFoto(
  v: VerificacaoEstado,
  papel: Papel,
  peca: Peca,
): ContextoFoto {
  const aprovada = v.estado === "aprobada";
  if (aprovada && (peca === "carro" || peca === "perfil")) {
    const troca = peca === "carro" ? v.carro : v.perfil;
    return {
      modo: peca === "carro" ? "trocaCarro" : "trocaPerfil",
      tipo: peca,
      v: troca,
      passos: [peca],
      indicador: null,
      proxima: null,
      voltar: "/cuenta",
    };
  }
  const c = v.conta;
  const reenvio = emReenvio(c);
  const passos = reenvio
    ? pecasDosMotivos(c!.motivos, papel)
    : pecasConta(papel);
  const i = passos.indexOf(peca);
  const anterior = i > 0 ? passos[i - 1] : null;
  const inicio: Rota = !reenvio
    ? "/verifica"
    : c!.motivos.includes("datos")
      ? "/datos"
      : "/verifica/falta";
  return {
    modo: reenvio ? "reenvio" : "conta",
    tipo: "conta",
    v: c,
    passos,
    indicador: reenvio ? null : indicadorFoto(papel, peca),
    proxima: i >= 0 && i < passos.length - 1 ? passos[i + 1] : null,
    voltar: anterior ? ROTA_DA_PECA[anterior] : inicio,
  };
}

// ── V1 ───────────────────────────────────────────────────────────────────────
/**
 * Onde seguir depois do [Empezar]/[Seguir]: a primeira peça que o servidor ainda não tem e o
 * celular também não; com todas no celular, a última (a V6 com [Enviar]).
 */
export function pecaParaSeguir(
  v: Pick<Verificacao, "pecas_faltando">,
  passos: Peca[],
  locais: Peca[],
): Peca {
  const faltando = v.pecas_faltando ?? passos;
  return proximaPeca(faltando, locais) ?? passos[passos.length - 1];
}

/** "Te faltan 2 fotos.": quantas ainda não estão nem no servidor nem no celular. */
export function fotosQueFaltam(
  v: Pick<Verificacao, "pecas_faltando">,
  passos: Peca[],
  locais: Peca[],
): number {
  const tem = new Set(locais);
  return (v.pecas_faltando ?? passos).filter((p) => !tem.has(p)).length;
}

export type EstadoV1 =
  | "primeiraVez"
  | "retomando"
  | "pedirCamara"
  | "camaraNegada"
  | "camaraNaoAbre";

/**
 * O que a V1 mostra. `tocou` = a pessoa já tocou [Empezar]/[Seguir] e a câmera não está liberada
 * (o texto antes do diálogo do sistema só aparece depois do toque, spec V1).
 */
export function estadoV1(a: {
  cameraDisponivel: boolean;
  perm: PermCamera | null;
  tocou: boolean;
  fotosTiradas: number;
}): EstadoV1 {
  if (!a.cameraDisponivel) return "camaraNaoAbre";
  if (a.perm === "negada") return a.tocou ? "camaraNegada" : base(a);
  if (a.tocou && a.perm === "naoPerguntada") return "pedirCamara";
  return base(a);
}

function base(a: { fotosTiradas: number }): EstadoV1 {
  return a.fotosTiradas > 0 ? "retomando" : "primeiraVez";
}

// ── Envio ────────────────────────────────────────────────────────────────────
export type FalhaEnvio = "semSinal" | "erroServidor";

/** Frase embaixo da prévia quando o [Enviar] não terminou (as fotos ficam no celular). */
export function textoFalha(f: FalhaEnvio): string {
  return f === "semSinal"
    ? t.verificacao.v6.semSinal
    : t.verificacao.v6.erroServidor;
}

export type DesfechoEnvio =
  | { tipo: "enviado" }
  | { tipo: "falhou"; falha: FalhaEnvio }
  /** Falta foto no celular (reinstalou, trocou de aparelho): volta à primeira que falta. */
  | { tipo: "refazer"; peca: Peca }
  /** Já não está em rascunho: a tela do estado real. */
  | { tipo: "recomecar" };

export function desfechoEnvio(r: ResultadoEnvio): DesfechoEnvio {
  if (r.ok) return { tipo: "enviado" };
  if (r.motivo === "faltam" && r.pecas.length > 0)
    return { tipo: "refazer", peca: r.pecas[0] };
  if (r.motivo === "semSinal" || r.motivo === "erroServidor")
    return { tipo: "falhou", falha: r.motivo };
  return { tipo: "recomecar" };
}

/** Depois do "Recibimos tus fotos…" (2 s): a C6 na troca de foto; o boot nos outros casos. */
export function destinoDepoisDoEnvio(modo: ModoFoto): "/cuenta" | "/" {
  return modo === "trocaPerfil" ? "/cuenta" : "/";
}

export const ENVIADO_MS = 2000;
