// Lógica pura da P3 · Carros que vienen hacia ti (spec P3; D-036, D-055, D-058).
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
/** Até 5 cartões (D-036). O servidor já corta; aqui é só a garantia. */
export const MAX_CARROS = 5;
export const CUANTOS = [1, 2, 3] as const;
export type Cuantos = (typeof CUANTOS)[number];

/** Os 7 motivos que ganham cartão cinza (D-055). Outro código: o cartão só some. */
const MOTIVOS: readonly MotivoSaida[] = [
  "trocou_sentido",
  "sem_sinal",
  "lotou",
  "ja_passou",
  "outro_pedido",
  "deixou_de_rodar",
  "chegando",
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
 * - `carros` passa a ser o que o servidor mandou (já em ordem de distância).
 * - Cada saída com um dos 7 motivos vira cartão cinza com os últimos dados do carro.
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

export type Cartao =
  | { tipo: "carro"; carro: CarroLista }
  | { tipo: "saindo"; carro: CarroLista; motivo: MotivoSaida };

/** Cartões na tela, por distância, sem os cinzas vencidos. */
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
  return lista.sort((a, b) => a.carro.distancia_m - b.carro.distancia_m);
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

/** Zoom do mapa da P3: 15 (~±900 m) se todos cabem; senão 14, para ver o raio de 1 km. */
export const ZOOM_PERTO = 15;
export const ZOOM_LONGE = 14;
const CABE_NO_15_M = 650;

export function zoomLista(cs: Cartao[]): number {
  const longe = cs.some((c) => c.carro.distancia_m > CABE_NO_15_M);
  return longe ? ZOOM_LONGE : ZOOM_PERTO;
}

export interface MarcadorP3 {
  id: string;
  coord: { lat: number; lng: number };
  tipo: "voce" | "carro";
  rotulo: string;
  apagado?: boolean;
}

/** "Tú" na esquina e cada carro dos cartões com a distância (o que saiu, apagado). */
export function marcadoresLista(
  esquina: { lat: number; lng: number } | null,
  cs: Cartao[],
  rotuloTu: string,
  distancia: (m: number) => string,
): MarcadorP3[] {
  const ms: MarcadorP3[] = cs.map((c) => ({
    id: c.carro.chofer_id,
    coord: { lat: c.carro.lat, lng: c.carro.lng },
    tipo: "carro",
    rotulo: distancia(c.carro.distancia_m),
    ...(c.tipo === "saindo" ? { apagado: true } : {}),
  }));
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
