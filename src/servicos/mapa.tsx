// Adaptador do mapa (arq §9.4; plano-local §3.3). A tela usa só `Mapa` e `PropsMapa`
// e nunca sabe qual implementação está rodando.
//   - dev build / produção: MapLibre + OpenFreeMap (PY-086, mapaMapLibre.native.tsx)
//   - Expo Go / web: mapa de reserva com tiles raster do OSM (PY-303)
// O pino fixo do centro (P2, "Espero aquí") é da tela, desenhado por cima do mapa.
import type { StyleProp, ViewStyle } from "react-native";

import { temNativo } from "./capacidades";
import { escolherImplementacao } from "./mapaLogica";
import { MapaReserva } from "./mapaReserva";
import type { Coordenada, Margem } from "./mapaTiles";

export type { Coordenada, Margem } from "./mapaTiles";

/** O que a tela precisa ver no mapa (D-097). Quem decide quando e como a câmera se
 *  mexe é o diretor de câmera (mapaCamera.ts), igual em todas as telas. */
export interface Enquadramento {
  /** ids dos marcadores que precisam caber inteiros (desenho e rótulo); sem
   *  `ids`, todos os marcadores */
  ids?: string[];
  /** marcador que fica parado no meio da área livre (o Tú na P3 e na P5) */
  ancora?: string;
  /** faixas cobertas (folha embaixo, faixa do topo, botões), em px, medidas */
  margem: Margem;
  /** o zoom não passa disto quando os pontos estão colados */
  zoomMax: number;
  /** nem afasta além disto (P3: 13) */
  zoomMin?: number;
  /** mudou → a câmera volta a enquadrar já (mudança de estado da tela) */
  marco?: string;
  /** no máximo 1 movimento não urgente a cada (passageira 8 s, chofer 10 s) */
  ritmoMs?: number;
  /** CH2: durante o pedido só afasta, nunca aproxima */
  soAfastar?: boolean;
}

export interface MarcadorMapa {
  id: string;
  coord: Coordenada;
  /** "voce": pino azul (com rótulo "Tú", P3); "gps": bolinha azul na posição
   *  real do GPS (rótulo "Tú" à direita, P2); "carro": carro com a distância */
  tipo: "voce" | "gps" | "carro";
  /** texto já pronto da tela, ex. "Tú", "600 m" */
  rotulo?: string;
  /** carro que saiu da lista (cartão cinza) */
  apagado?: boolean;
  /** D-097 (P3): carro que vai em outra direção ou está parado: branco, menor e sem
   *  rótulo, para os que vêm se destacarem */
  secundario?: boolean;
  /** D-100 (P3): carro em foco: maior, com anel branco e pílula preta, por cima dos
   *  outros carros e embaixo do "Tú"; a cor continua a da direção */
  destaque?: boolean;
}

export interface PropsMapa {
  /** centro inicial; mudar o valor leva o mapa para lá */
  centro: Coordenada;
  /** zoom inteiro, 12 a 19 (padrão 16) */
  zoom?: number;
  marcadores?: MarcadorMapa[];
  /** o dedo começou a mexer o mapa (P2: o nome da esquina some) */
  aoMoverInicio?: () => void;
  /** o mapa parou; devolve o novo centro (P2: buscar a esquina do pino) */
  aoMoverFim?: (centro: Coordenada) => void;
  /** os tiles não carregaram (P2: "No pudimos cargar el mapa…" + Reintentar,
   *  que remonta o Mapa com outra `key`) */
  aoFalhar?: () => void;
  /** D-086/D-097: a câmera mostra os marcadores pedidos na área livre e segue
   *  quando eles ou as margens mudam. `null` = não mexe (o dedo assumiu); voltar a
   *  passar um enquadramento faz a câmera deslizar de volta. */
  enquadrar?: Enquadramento | null;
  style?: StyleProp<ViewStyle>;
}

type ComponenteMapa = (props: PropsMapa) => React.ReactNode;

function carregarMapa(nativo: boolean): ComponenteMapa {
  if (escolherImplementacao(nativo) === "maplibre") {
    // require preguiçoso: no Expo Go o módulo nativo do MapLibre nem é avaliado
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require("./mapaMapLibre") as typeof import("./mapaMapLibre");
    return m.MapaMapLibre;
  }
  return MapaReserva;
}

/** MapLibre no dev build / loja Android; mapa de reserva no Expo Go e na web. */
export const Mapa: ComponenteMapa = carregarMapa(temNativo);
