// Lógica pura da P5 · Tu puesto está apartado (spec P5; D-021, D-024, D-048, D-049).
// Quando o apartado fecha, o estado_atual já não o traz: o fim vem da resposta da
// ação da própria passageira (acao_apartado) ou do aviso B6–B10 do apartado.
import type {
  ApartadoPassageiro,
  EnvelopeAviso,
  ResultadoApartado,
} from "@/api/tipos";

/** Até aqui é "longe" ("José está a 600 m"); de 150 a 400 m, "se acerca" (spec P5). */
export const PERTO_M = 400;
/** "¡José dijo que sí!" aparece só logo depois do Sí. */
export const DIJO_QUE_SI_MS = 60_000;

const POR_AVISO: Partial<Record<EnvelopeAviso["tipo"], ResultadoApartado>> = {
  B6: "nao_estava",
  B7: "chofer_parou",
  B8: "subiu_chofer",
  B9: "vencido",
  B10: "chofer_nao_pode",
};

/** Resultado de um apartado pelo aviso que fechou (B6–B10), ou null. */
export function resultadoDoAviso(
  apartadoId: string,
  aviso: EnvelopeAviso | undefined,
): ResultadoApartado | null {
  if (!aviso || aviso.entidade_id !== apartadoId) return null;
  return POR_AVISO[aviso.tipo] ?? null;
}

export type FaseP5 =
  | { fase: "ativo"; apartado: ApartadoPassageiro }
  | {
      fase: "fim";
      apartado: ApartadoPassageiro;
      resultado: ResultadoApartado;
    }
  | { fase: "nenhum" };

/**
 * - fim local (resposta do "Ya me subí" / cancelar) vem primeiro;
 * - apartado aberto no servidor → ativo;
 * - o que esta tela viu fechou e há aviso dizendo como → fim;
 * - nada a mostrar → nenhum (a tela vai à P1, regra da base).
 */
export function faseP5(a: {
  aberto: ApartadoPassageiro | null;
  ultimo: ApartadoPassageiro | null;
  fimLocal: ApartadoPassageiro | null;
  aviso: EnvelopeAviso | undefined;
}): FaseP5 {
  if (a.fimLocal?.resultado)
    return {
      fase: "fim",
      apartado: a.fimLocal,
      resultado: a.fimLocal.resultado,
    };
  if (a.aberto) return { fase: "ativo", apartado: a.aberto };
  if (a.ultimo) {
    const r = resultadoDoAviso(a.ultimo.id, a.aviso);
    if (r) return { fase: "fim", apartado: a.ultimo, resultado: r };
  }
  return { fase: "nenhum" };
}

export type TipoFim = "buenViaje" | "marcoQueSubiste" | "buscarOtro";

export function tipoFim(r: ResultadoApartado): TipoFim {
  if (r === "subiu_passageiro") return "buenViaje";
  if (r === "subiu_chofer") return "marcoQueSubiste";
  return "buscarOtro";
}

/** Título dos fins com [Buscar otro carro] (spec P5, tabela de estados). */
export type TextoFim =
  "cancelado" | "noEstabas" | "noPuedePasar" | "dejoDeRodar" | "vencido";

export function textoFim(r: ResultadoApartado): TextoFim {
  switch (r) {
    case "nao_estava":
      return "noEstabas";
    case "chofer_nao_pode":
      return "noPuedePasar";
    case "chofer_parou":
      return "dejoDeRodar";
    case "vencido":
      return "vencido";
    default:
      // cancelado, nao_chegou*, sem_aproximacao: a passageira vê "Listo, cancelamos" (D-049)
      return "cancelado";
  }
}

/** A distância mais nova: a do canal (cada ping do chofer) ou, antes dele, a do estado. */
export function distanciaAtual(
  ap: ApartadoPassageiro,
  posicao: { distancia_m: number } | undefined,
): number | null {
  return posicao?.distancia_m ?? ap.distancia_m;
}

export type TituloAtivo = "longe" | "perto";

export function tituloAtivo(distancia: number | null): TituloAtivo {
  return distancia !== null && distancia <= PERTO_M ? "perto" : "longe";
}

/** Quanto da barra José ↔ Tú já foi andado (0 a 1), contra a maior distância vista. */
export function fracaoBarra(distancia: number | null, maior: number): number {
  if (distancia === null || maior <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - distancia / maior));
}

export const agoraMs = (): number => Date.now();

export function mostrarDijoQueSi(aceitoEm: string, agora = agoraMs()): boolean {
  const t = Date.parse(aceitoEm);
  return Number.isFinite(t) && agora - t < DIJO_QUE_SI_MS;
}

/** Zoom do mapa da P5 pela distância do carro. */
export function zoomApartado(distancia: number | null): number {
  if (distancia === null) return 15;
  if (distancia <= 300) return 16;
  if (distancia <= 650) return 15;
  return 14;
}
