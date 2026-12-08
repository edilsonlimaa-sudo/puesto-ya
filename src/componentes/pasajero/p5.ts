// Lógica pura da P5 · Tu puesto está apartado (spec P5; D-021, D-024, D-048, D-049).
// Quando o apartado fecha, o estado_atual já não o traz: o fim vem da resposta da
// ação da própria passageira (acao_apartado) ou do aviso B6–B10 do apartado.
import type {
  ApartadoPassageiro,
  EnvelopeAviso,
  ResultadoApartado,
} from "@/api/tipos";
import { horaCurta, placa } from "@/textos/formato";
import { pasajero } from "@/textos/es/pasajero";

/** Até aqui é "longe" ("José está a 600 m"); de 150 a 400 m, "se acerca" (spec P5). */
export const PERTO_M = 400;
/** Acima disto, "José dijo que pasa por tu esquina…" (D-075). */
export const LONGE_M = 1_000;
/** "¡José dijo que sí!" aparece só logo depois do Sí. */
export const DIJO_QUE_SI_MS = 60_000;

// ── "José no se ha acercado" (D-048, D-075) ─────────────────────────────────
// Os mesmos prazos dos parâmetros sem_aproximacao_min e sem_sinal_apartado_min:
// a tela só oferece; quem confere é o acao_apartado (erro estado_mudou se não vale).
export const SEM_APROXIMACAO_MS = 4 * 60_000;
export const SEM_SINAL_APARTADO_MS = 2 * 60_000;
/** Conta como "se aproximou" quando cai 50 m do último marco (o mesmo do ping). */
export const QUEDA_M = 50;

export interface MarcoQueda {
  distancia: number;
  /** quando caiu 50 m (relógio do servidor, ms); null = só a primeira distância vista */
  em: number | null;
}

/**
 * Marco local de aproximação: muda quando o carro chega 50 m mais perto. A primeira
 * distância vista não conta como queda (reabrir a P5 não pode adiar o aviso).
 */
export function atualizarQueda(
  marco: MarcoQueda | null,
  distancia: number | null,
  agora: number,
): MarcoQueda | null {
  if (distancia === null) return marco;
  if (!marco) return { distancia, em: null };
  if (distancia <= marco.distancia - QUEDA_M) return { distancia, em: agora };
  return marco;
}

/**
 * Mostra "José no se ha acercado"? Só em ativo/perto, quando o carro não chega 50 m
 * mais perto há 4 min ou está sem sinal há 2 min. [Seguir esperando] recomeça a conta.
 */
export function semAproximacao(a: {
  estado: ApartadoPassageiro["estado"];
  aceitoEm: string;
  /** do servidor (pode estar velho) */
  ultimaQuedaEm: string | null;
  /** o que a tela viu cair pelo canal */
  quedaLocal: number | null;
  ultimoPing: number | null;
  /** quando ela tocou [Seguir esperando] */
  seguirDesde: number | null;
  agoraServidor: number;
}): boolean {
  if (a.estado !== "ativo" && a.estado !== "perto") return false;
  const ms = (x: string | null) => (x ? Date.parse(x) : NaN);
  const desde = (...xs: (number | null)[]) =>
    Math.max(...xs.map((x) => (x !== null && Number.isFinite(x) ? x : 0)));
  const queda = desde(
    ms(a.ultimaQuedaEm ?? a.aceitoEm),
    a.quedaLocal,
    a.seguirDesde,
  );
  if (queda > 0 && a.agoraServidor - queda >= SEM_APROXIMACAO_MS) return true;
  const sinal = desde(a.ultimoPing, a.seguirDesde);
  return sinal > 0 && a.agoraServidor - sinal >= SEM_SINAL_APARTADO_MS;
}

/** Texto de apoio da espera: longe (> 1 km) diz que ele passa, não que "ya viene". */
export function apoioEspera(distancia: number | null): "longe" | "perto" {
  return distancia !== null && distancia > LONGE_M ? "longe" : "perto";
}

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

/** Chofer sem ping há mais que isso está "sin señal" (ping_vivo_s, spec §4.3). */
export const SEM_SINAL_CHOFER_MS = 40_000;

export type EstadoAtivo = TituloAtivo | "llegando" | "acabou" | "semSinal";

/** O ping mais novo que a tela conhece: o do canal ou o do estado. */
export function ultimoPingMs(
  ap: Pick<ApartadoPassageiro, "ultimo_ping_em">,
  posicao: { ultimo_ping_em?: string | null } | undefined,
): number | null {
  const ts = [posicao?.ultimo_ping_em, ap.ultimo_ping_em]
    .map((x) => (x ? Date.parse(x) : NaN))
    .filter(Number.isFinite);
  return ts.length ? Math.max(...ts) : null;
}

/**
 * Estado da folha escura (spec P5, tabela). A tolerância corre no servidor mesmo
 * sem sinal do chofer, por isso llegando/acabou vêm antes do "Sin señal de José".
 */
export function estadoAtivo(a: {
  estado: ApartadoPassageiro["estado"];
  distancia: number | null;
  ultimoPing: number | null;
  agoraServidor: number;
}): EstadoAtivo {
  if (a.estado === "tolerancia_vencida") return "acabou";
  if (a.estado === "chegando" || a.estado === "tolerancia") return "llegando";
  if (
    a.ultimoPing !== null &&
    a.agoraServidor - a.ultimoPing > SEM_SINAL_CHOFER_MS
  )
    return "semSinal";
  return tituloAtivo(a.distancia);
}

/** "Ya me subí" vira o botão principal quando o carro chegou (D-024). */
export function subiPrincipal(e: EstadoAtivo): boolean {
  return e === "llegando" || e === "acabou";
}

/** Contagem da tolerância: "1:00" → "0:00". */
export function contagem(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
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

/**
 * Foto do chofer no cartão (D-081, PY-324): em todos os estados ativos; some quando o
 * apartado fecha (o servidor já manda null; isto cobre o apartado_cache e um estado velho).
 */
export function fotoChofer(
  ap: Pick<ApartadoPassageiro, "estado" | "foto_chofer">,
): string | null {
  return ap.estado === "fechado" ? null : (ap.foto_chofer ?? null);
}

/** Zoom do mapa da P5 pela distância do carro (até 5 km, D-075). */
export function zoomApartado(distancia: number | null): number {
  if (distancia === null) return 15;
  if (distancia <= 300) return 16;
  if (distancia <= 650) return 15;
  if (distancia <= 1_300) return 14;
  if (distancia <= 2_600) return 13;
  return 12;
}

// ── Folha e mapa (D-086) ─────────────────────────────────────────────────────
/** O mapa chega até o nível da rua, nunca mais perto. */
export const ZOOM_MAX_P5 = 18;
/** Arrasto (px) ou velocidade (px/ms) que troca a altura da folha. */
export const ARRASTO_TROCA_PX = 40;
const VELOCIDADE_TROCA = 0.5;

/** Depois de soltar o dedo: a folha fica aberta? (dy < 0 é para cima) */
export function folhaDepoisDoArrasto(
  aberta: boolean,
  dy: number,
  vy: number,
): boolean {
  if (dy < -ARRASTO_TROCA_PX || vy < -VELOCIDADE_TROCA) return true;
  if (dy > ARRASTO_TROCA_PX || vy > VELOCIDADE_TROCA) return false;
  return aberta;
}

/** Abre sozinha quando a tela pede uma decisão dela ("José no se ha acercado"). */
export function folhaAberta(escolha: boolean, naoSeAcercou: boolean): boolean {
  return escolha || naoSeAcercou;
}

type Ponto = { lat: number; lng: number };

/** O que o mapa enquadra: o pino "Tú", o carro e, no embarque, a bolinha dela. */
export function pontosDoMapa(
  esquina: Ponto | null,
  carro: Ponto | null,
  minha: Ponto | null,
): Ponto[] {
  return [esquina, carro, minha]
    .filter((p): p is Ponto => p !== null)
    .map((p) => ({ lat: p.lat, lng: p.lng }));
}

// ── apartado_cache (arq §9.6) ────────────────────────────────────────────────
/** Um apartado vive no máximo ~33 min (30 + tolerância + 2, D-075). */
export const CACHE_VALIDO_MS = 40 * 60_000;

export interface ApartadoCache {
  apartado: ApartadoPassageiro;
  esquina: { lat: number; lng: number } | null;
  /** posição do carro no último ping visto (para o mapa) */
  carro: { lat: number; lng: number } | null;
  distancia_m: number | null;
  salvo_em: number;
}

/** O cache serve se é recente e de um apartado que ainda estava aberto. */
export function cacheUtil(
  c: ApartadoCache | null,
  agora: number,
): ApartadoCache | null {
  if (!c || !c.apartado?.id || !c.apartado.carro) return null;
  if (c.apartado.estado === "fechado") return null;
  if (!(agora - c.salvo_em < CACHE_VALIDO_MS)) return null;
  return c;
}

// ── Compartir mi viaje (spec P5, D-020, D-082) ──────────────────────────────
/** Texto do Compartir: carro, placa, chofer, letreiro, hora do Sí, esquina e "Viaje PY-4821". */
export function textoCompartir(ap: ApartadoPassageiro): string {
  const c = ap.carro;
  return pasajero.p5.textoCompartir({
    carro: [c.modelo, c.cor].filter(Boolean).join(" "),
    placa: c.placa ? placa(c.placa) : null,
    nome: c.nome_chofer || pasajero.p5.oChofer,
    origem: c.ponta_origem,
    destino: c.ponta_destino,
    hora: horaCurta(ap.aceito_em),
    esquina: ap.esquina_nome,
    codigo: ap.codigo ?? null,
  });
}

// ── Depois de "No me he subido" (spec P5; contrato com a C7) ─────────────────
/**
 * A C7 volta com `?apartado=<id>&reportado=1` depois do report `marcou_que_subi`.
 * A P5 mostra "Recibimos tu reporte…" (o apartado não reabre), a não ser que esse
 * mesmo apartado esteja ativo (parâmetro velho numa navegação de volta).
 */
export function mostrarReportado(a: {
  reportado: string | string[] | undefined;
  apartado: string | string[] | undefined;
  ativoId: string | null;
}): boolean {
  if (a.reportado !== "1") return false;
  if (typeof a.apartado !== "string" || a.apartado === "") return false;
  return a.ativoId !== a.apartado;
}

/** Se o prazo já passou e o servidor ainda diz "tolerancia", tenta de novo nisso. */
export const DE_NOVO_TOLERANCIA_MS = 5000;

/**
 * Quando buscar o estado na tolerância: 1 s depois do tolerancia_fim do servidor;
 * com o prazo já vencido (o cron ainda não virou), de novo em 5 s.
 */
export function msAteFimTolerancia(segundosAteFim: number): number {
  return segundosAteFim > 0
    ? segundosAteFim * 1000 + 1000
    : DE_NOVO_TOLERANCIA_MS;
}

/** Quanto a folha acompanha o dedo enquanto arrasta (px; > 0 desce). Fechada ela só
 *  "respira" (±24); aberta desce com o dedo até 320 e sobe só 24. */
export function deslocamentoFolha(aberta: boolean, dy: number): number {
  if (dy < 0) return Math.max(-24, dy / 4);
  return aberta ? Math.min(320, dy) : Math.min(24, dy / 4);
}
