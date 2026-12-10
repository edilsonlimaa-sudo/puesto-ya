// Lógica pura do adaptador do mapa (PY-086): qual implementação roda, conversões
// para o MapLibre e a geometria dos marcadores. Sem React, para o Jest.
import type { MarcadorMapa } from "./mapa";
import type { Coordenada } from "./mapaTiles";

export type ImplementacaoMapa = "maplibre" | "reserva";

/** dev build / loja Android → MapLibre; Expo Go e web → mapa de reserva (PY-303). */
export function escolherImplementacao(temNativo: boolean): ImplementacaoMapa {
  return temNativo ? "maplibre" : "reserva";
}

/** Estilo vetorial do OpenFreeMap: sem chave, sem conta. Só o cache automático
 *  do MapLibre; nada é baixado de propósito (D-058). */
export const ESTILO_OPENFREEMAP =
  "https://tiles.openfreemap.org/styles/liberty";

/** Sempre visível em cima do mapa (spec §9). */
export const ATRIBUICAO_OSM = "© OpenStreetMap contributors";
export const URL_ATRIBUICAO_OSM = "https://www.openstreetmap.org/copyright";

/** O MapLibre usa [lng, lat]; o app usa { lat, lng }. */
export function paraLngLat(c: Coordenada): [number, number] {
  return [c.lng, c.lat];
}

export function deLngLat(p: readonly [number, number]): Coordenada {
  return { lat: p[1], lng: p[0] };
}

/** Diferença menor que isto (~1 cm) é o mesmo lugar: a tela devolvendo o centro
 *  que o próprio mapa informou não deve mexer a câmera. */
const TOLERANCIA_GRAUS = 1e-7;

export function mesmoCentro(a: Coordenada, b: Coordenada): boolean {
  return (
    Math.abs(a.lat - b.lat) < TOLERANCIA_GRAUS &&
    Math.abs(a.lng - b.lng) < TOLERANCIA_GRAUS
  );
}

/**
 * Caixa de cada marcador, com o ponto da coordenada no centro exato da caixa.
 * Assim o MapLibre ancora em "center" sem deslocamento, e o mapa de reserva
 * posiciona com `left = x - largura/2`, `top = y - altura/2`.
 *  - voce: a ponta do pino fica no centro; o rótulo ("Tú") à esquerda do pino.
 *  - gps: o centro da bolinha fica no centro; o halo em volta; o rótulo à direita.
 *  - carro: o centro do carro fica no centro; o rótulo (distância) em cima, à direita.
 */
export const CAIXA_MARCADOR = {
  voce: { largura: 160, altura: 88 },
  gps: { largura: 120, altura: 60 },
  // cabe "Corsa gris" ou "1,2 km" à direita do carro (D-097); o resto vira "…"
  carro: { largura: 300, altura: 96 },
} as const satisfies Record<
  MarcadorMapa["tipo"],
  { largura: number; altura: number }
>;

/** Canto superior esquerdo da caixa, dado o ponto do marcador na tela. */
export function cantoDaCaixa(
  tipo: MarcadorMapa["tipo"],
  p: { x: number; y: number },
): { left: number; top: number } {
  const c = CAIXA_MARCADOR[tipo];
  return { left: p.x - c.largura / 2, top: p.y - c.altura / 2 };
}

/** Ordem de desenho (como os z-index do kit; D-097): a bolinha do GPS embaixo de
 *  tudo, depois os carros apagados, os que vão para outro lado, os que vêm (do mais
 *  longe ao mais perto), o carro em foco (D-100) e o pino "Tú" por cima. */
export function ordenarMarcadores(marcadores: MarcadorMapa[]): MarcadorMapa[] {
  const peso = (m: MarcadorMapa) =>
    m.tipo === "gps"
      ? -1
      : m.tipo === "voce"
        ? 3
        : m.apagado
          ? 0
          : m.destaque
            ? 2.5
            : m.secundario
              ? 1
              : 2;
  // D-097: entre os carros, o mais perto do Tú fica por cima (é o que ela espera)
  const tu = marcadores.find((m) => m.tipo === "voce")?.coord;
  const longe = (m: MarcadorMapa) =>
    tu && m.tipo === "carro"
      ? (m.coord.lat - tu.lat) ** 2 + (m.coord.lng - tu.lng) ** 2
      : 0;
  return [...marcadores].sort(
    (a, b) => peso(a) - peso(b) || longe(b) - longe(a),
  );
}

/** Key do marcador no MapLibre nativo (D-100): o Marker não tem zIndex e o Android não
 *  reordena as views já montadas. O carro em foco ganha key nova (remonta por último,
 *  acima dos outros carros) e o "Tú" também, para continuar por cima dele. */
export function chaveMarcador(
  m: MarcadorMapa,
  todos: readonly MarcadorMapa[],
): string {
  if (m.tipo === "voce") {
    const foco = todos.find((x) => x.destaque && !x.apagado)?.id;
    return foco ? `${m.id}:${foco}` : m.id;
  }
  return m.destaque && !m.apagado ? `${m.id}*` : m.id;
}

/** D-097: camadas do liberty que saem. As paradas de ônibus do OSM parecem paradas
 *  oficiais (o app não conhece paradas nem rotas desenhadas, D-001) e os prédios
 *  3D custam no Android barato sem acrescentar nada num mapa sempre plano. */
export const CAMADAS_FORA = ["poi_transit", "building-3d"] as const;

export function filtrarEstilo<T extends { layers: { id: string }[] }>(
  estilo: T,
): T {
  const fora: readonly string[] = CAMADAS_FORA;
  return {
    ...estilo,
    layers: estilo.layers.filter((l) => !fora.includes(l.id)),
  };
}
