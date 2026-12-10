// Lógica pura da P3 · Carros para CENTRO (spec P3; D-036, D-055, D-058, D-075).
// A tela só junta isto com a consulta de 10 s; aqui fica o que dá para testar no Jest.
import type {
  CarroLista,
  ListaVienen,
  MotivoSaida,
  Resposta,
} from "@/api/tipos";

/** Atualiza a cada 10 s, só com a tela na frente (spec P3, Regras). */
export const ATUALIZA_MS = 10_000;
/** O cartão cinza fica 5 s com o motivo e depois some (spec P3, "Carro saindo"). */
export const CARTAO_CINZA_MS = 5_000;
/** Depois disto, "Actualizado hace 40 s" (spec P3, "Dados velhos"). */
export const DADOS_VELHOS_MS = 20_000;
/** Até 8 cartões (D-075). O servidor já corta; aqui é só a garantia. */
export const MAX_CARROS = 8;
/** O mapa mostra "Tú" e só os 3 primeiros cartões (D-075, Rodada 9); o carro em foco
 *  entra mesmo fora deles (D-100). */
export const MAX_NO_MAPA = 3;
/** D-097: o mapa chega até aqui de perto e não afasta além do mínimo. */
export const ZOOM_MAX_P3 = 16;
export const ZOOM_MIN_P3 = 13;
/** D-100: com um carro em foco, afasta até 12 para caber um carro a 4–5 km. */
export const ZOOM_MIN_FOCO = 12;
/** A faixa "¡Un carro viene hacia ti!" fica isto na tela. */
export const FAIXA_VINDO_MS = 8_000;
export const CUANTOS = [1, 2, 3] as const;
export type Cuantos = (typeof CUANTOS)[number];

/** Os 5 motivos que ganham cartão cinza (D-055, D-075). Outro código: o cartão só some. */
const MOTIVOS: readonly MotivoSaida[] = [
  "trocou_sentido",
  "sem_sinal",
  "lotou",
  "outro_pedido",
  "deixou_de_rodar",
];

export interface CarroSaindo {
  carro: CarroLista;
  motivo: MotivoSaida;
  /** quando o cartão cinza some (ms) */
  ate: number;
}

export interface Lista {
  carros: CarroLista[];
  saindo: CarroSaindo[];
}

export const LISTA_VAZIA: Lista = { carros: [], saindo: [] };

export const agoraMs = (): number => Date.now();

/**
 * Junta a resposta do `vienen_hacia_ti` com o que estava na tela.
 * - `carros` passa a ser o que o servidor mandou (primeiro os que vêm, D-075).
 * - Cada saída com um dos 5 motivos vira cartão cinza com os últimos dados do carro.
 * - Carro que volta à lista deixa de ser cinza; cinza vencido some.
 */
export function aplicarResposta(
  anterior: Lista,
  r: ListaVienen,
  agora = agoraMs(),
): Lista {
  const carros = r.carros.slice(0, MAX_CARROS);
  const ativos = new Set(carros.map((c) => c.chofer_id));

  const saindo = anterior.saindo.filter(
    (x) => x.ate > agora && !ativos.has(x.carro.chofer_id),
  );
  const jaCinza = new Set(saindo.map((x) => x.carro.chofer_id));
  for (const s of r.saidas) {
    if (!MOTIVOS.includes(s.motivo)) continue;
    if (ativos.has(s.chofer_id) || jaCinza.has(s.chofer_id)) continue;
    const carro = anterior.carros.find((c) => c.chofer_id === s.chofer_id);
    if (!carro) continue; // nunca esteve na tela: nada a mostrar
    saindo.push({ carro, motivo: s.motivo, ate: agora + CARTAO_CINZA_MS });
    jaCinza.add(s.chofer_id);
  }
  return { carros, saindo };
}

/** `exibidos` da próxima consulta: só os cartões ativos (o cinza já saiu). */
export function exibidos(l: Lista): string[] {
  return l.carros.map((c) => c.chofer_id);
}

/**
 * O carro que passou a vir na direção dela desde a consulta anterior (o mais perto),
 * para a faixa "¡Un carro viene hacia ti!". Na primeira lista da tela, nenhum: o que
 * já vinha aparece no cartão. Quem está a < 150 m tem o próprio cartão ("Está llegando").
 */
export function comecouAVir(
  anterior: Lista | null,
  nova: Lista,
): CarroLista | null {
  if (!anterior) return null;
  const antes = new Map(anterior.carros.map((c) => [c.chofer_id, c.direcao]));
  const vindo = nova.carros
    .filter((c) => c.direcao === "vem" && !c.perto)
    .filter((c) => antes.get(c.chofer_id) !== "vem")
    .sort((a, b) => a.distancia_m - b.distancia_m);
  return vindo[0] ?? null;
}

export type Cartao =
  | { tipo: "carro"; carro: CarroLista }
  | { tipo: "saindo"; carro: CarroLista; motivo: MotivoSaida };

/** Grupo do cartão na ordem da tela: chegando, vem, outros (D-075). */
function grupo(c: Cartao): number {
  if (c.carro.perto) return 0;
  return c.carro.direcao === "vem" ? 1 : 2;
}

/** Cartões na tela: os que chegam, os que vêm e depois os outros, cada grupo por distância. */
export function cartoes(l: Lista, agora = agoraMs()): Cartao[] {
  const lista: Cartao[] = [
    ...l.carros.map((carro) => ({ tipo: "carro" as const, carro })),
    ...l.saindo
      .filter((x) => x.ate > agora)
      .map((x) => ({
        tipo: "saindo" as const,
        carro: x.carro,
        motivo: x.motivo,
      })),
  ];
  return lista.sort(
    (a, b) => grupo(a) - grupo(b) || a.carro.distancia_m - b.carro.distancia_m,
  );
}

/**
 * Onde entra o subtítulo "Por ahora van en otra dirección": antes do primeiro carro
 * que não vem, se antes dele houver algum que vem. Sem isso, -1.
 */
export function inicioDosOutros(cs: Cartao[]): number {
  const i = cs.findIndex((c) => grupo(c) === 2);
  return i > 0 ? i : -1;
}

/** Quando o próximo cartão cinza vence (para a tela se redesenhar), ou null. */
export function proximoVencimento(l: Lista, agora = agoraMs()): number | null {
  const futuros = l.saindo.map((x) => x.ate).filter((t) => t > agora);
  return futuros.length ? Math.min(...futuros) : null;
}

/** Segundos para "Actualizado hace N s", só com dados de mais de 20 s; senão null. */
export function idadeDados(
  atualizadoEm: number,
  agora = agoraMs(),
): number | null {
  if (!atualizadoEm) return null;
  const ms = agora - atualizadoEm;
  if (ms <= DADOS_VELHOS_MS) return null;
  // de 10 em 10 s: a tela não fica piscando a cada segundo
  return Math.floor(ms / 10_000) * 10;
}

/** Segundos para o "Revisado hace 5 s" da lista vazia (de 5 em 5), ou null sem consulta. */
export function revisadoHa(
  atualizadoEm: number,
  agora = agoraMs(),
): number | null {
  if (!atualizadoEm) return null;
  return Math.max(0, Math.floor((agora - atualizadoEm) / 5_000) * 5);
}

export type EstadoLista = "carregando" | "vazia" | "comCarros";

/** Só cartão cinza na tela também é "vazia": o título nunca diz "0 carros". */
export function estadoLista(l: Lista | null): EstadoLista {
  if (!l) return "carregando";
  return l.carros.length ? "comCarros" : "vazia";
}

/** "Corsa gris": modelo + cor, como o chofer cadastrou. */
export function nomeCarro(c: Pick<CarroLista, "modelo" | "cor">): string {
  return [c.modelo, c.cor].filter(Boolean).join(" ").trim();
}

/** O que fazer com uma resposta que não deu certo do `apartar` (arq §4.2). */
export type FalhaApartar =
  "limite" | "indisponivel" | "muitoPerto" | "estadoMudou" | "erro";

export function falhaApartar(r: Resposta<unknown>): FalhaApartar | null {
  if (r.ok) return null;
  switch (r.erro) {
    case "limite":
      return "limite";
    case "indisponivel":
      return "indisponivel";
    case "muito_perto":
      return "muitoPerto";
    case "estado_mudou":
      return "estadoMudou";
    default:
      return "erro";
  }
}

export interface MarcadorP3 {
  id: string;
  coord: { lat: number; lng: number };
  tipo: "voce" | "carro";
  rotulo: string;
  apagado?: boolean;
  secundario?: boolean;
  /** D-100: o carro em foco (maior, pílula preta, por cima dos outros carros) */
  destaque?: boolean;
}

/**
 * "Tú" na esquina e os 3 primeiros cartões com a distância (o que saiu, apagado).
 * D-097: o que vai em outra direção ou está parado é `secundario` (branco, menor, sem
 * rótulo no mapa), para os que vêm se destacarem.
 * D-100: com um carro em foco, ele entra no mapa mesmo fora dos 3 primeiros, ganha
 * `destaque` e é o único com rótulo (a pílula com a distância).
 */
export function marcadoresLista(
  esquina: { lat: number; lng: number } | null,
  cs: Cartao[],
  rotuloTu: string,
  distancia: (m: number) => string,
  foco: string | null = null,
): MarcadorP3[] {
  const noMapa = cs.slice(0, MAX_NO_MAPA);
  const doFoco = foco ? cs.find((c) => c.carro.chofer_id === foco) : undefined;
  if (doFoco && !noMapa.includes(doFoco)) noMapa.push(doFoco);
  const ms: MarcadorP3[] = noMapa.map((c) => {
    const focado = c === doFoco && c.tipo === "carro";
    return {
      id: c.carro.chofer_id,
      coord: { lat: c.carro.lat, lng: c.carro.lng },
      tipo: "carro",
      rotulo: foco && !focado ? "" : distancia(c.carro.distancia_m),
      ...(c.tipo === "saindo"
        ? { apagado: true }
        : grupo(c) === 2
          ? { secundario: true }
          : {}),
      ...(focado ? { destaque: true } : {}),
    };
  });
  if (esquina) {
    ms.push({
      id: "tu",
      coord: { lat: esquina.lat, lng: esquina.lng },
      tipo: "voce",
      rotulo: rotuloTu,
    });
  }
  return ms;
}

// ── Foco no cartão (D-100) ───────────────────────────────────────────────────

export interface FocoP3 {
  id: string;
  /** o carro virou cartão cinza: a câmera fica parada até o cartão sumir */
  saindo: boolean;
}

/** O foco que ainda vale nesta lista; null se o carro sumiu dela. Segue o `chofer_id`,
 *  não a posição: a lista se reordena sem mudar o foco. */
export function focoValido(foco: string | null, cs: Cartao[]): FocoP3 | null {
  if (!foco) return null;
  const c = cs.find((x) => x.carro.chofer_id === foco);
  return c ? { id: foco, saindo: c.tipo === "saindo" } : null;
}

export interface QuadroP3 {
  ids: string[];
  /** muda → a câmera vai na hora (movimento de marco, sem esperar o ritmo de 8 s) */
  marco: string;
  zoomMin: number;
}

/** O que a câmera da P3 precisa enquadrar. Sem foco: o Tú e os carros do mapa (os que
 *  saíram podem ficar fora). Com foco: só o Tú e o carro. Foco num carro saindo: null,
 *  e a câmera fica parada enquanto ela lê o motivo. */
export function quadroP3(
  foco: FocoP3 | null,
  marcadores: MarcadorP3[],
): QuadroP3 | null {
  if (foco?.saindo) return null;
  if (foco)
    return {
      ids: [foco.id, "tu"],
      marco: `foco:${foco.id}`,
      zoomMin: ZOOM_MIN_FOCO,
    };
  return {
    ids: marcadores.filter((m) => !m.apagado).map((m) => m.id),
    marco: "",
    zoomMin: ZOOM_MIN_P3,
  };
}
