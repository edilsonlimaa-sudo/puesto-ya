// Mapa de reserva (PY-303): tiles raster do OSM montados à mão, para o Expo Go e a
// web, onde não há MapLibre. Só para desenvolvimento: no dev build entra o MapLibre
// com OpenFreeMap (PY-086), com a mesma interface (`PropsMapa`, em mapa.tsx).
// A câmera segue o mesmo diretor de câmera do MapLibre (D-097, useDiretorCamera),
// com zoom fracionário (os tiles do zoom inteiro de baixo, escalados) e deslize
// animado, para as capturas da web mostrarem o mesmo enquadramento do celular.
import { Image } from "expo-image";
import {
  type ComponentRef,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";

import { cor } from "@/componentes/tema";

import type { PropsMapa } from "./mapa";
import type { Vista } from "./mapaCamera";
import { cantoDaCaixa, mesmoCentro, ordenarMarcadores } from "./mapaLogica";
import {
  arrastar,
  deMundo,
  paraMundo,
  projetar,
  TAMANHO_TILE,
  tilesVisiveis,
  urlTile,
  ZOOM_MAX,
  ZOOM_MIN,
} from "./mapaTiles";
import { AtribuicaoOsm, MarcadorVisual } from "./mapaVisuais";
import { useDiretorCamera } from "./useDiretorCamera";

// A política de uso dos tiles do OSM pede um User-Agent que identifique o app.
const CABECALHOS =
  Platform.OS === "web" ? undefined : { "User-Agent": "PuestoYa-dev/1.0" };

const DURACAO_IR_PARA = 600;
const DURACAO_IR_LONGE = 1_200;

function limitar(z: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
}

function distanciaToques(e: GestureResponderEvent): number | null {
  const t = e.nativeEvent.touches;
  if (!t || t.length < 2) return null;
  return Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
}

/** ease-in-out (como o "ease" do MapLibre, aproximado) */
function suavizar(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Meio do caminho entre duas vistas: o centro anda em px do mundo no zoom de chegada. */
function entre(a: Vista, b: Vista, t: number): Vista {
  const z = a.zoom + (b.zoom - a.zoom) * t;
  const pa = paraMundo(a.centro, z);
  const pb = paraMundo(b.centro, z);
  return {
    centro: deMundo(
      { x: pa.x + (pb.x - pa.x) * t, y: pa.y + (pb.y - pa.y) * t },
      z,
    ),
    zoom: z,
  };
}

export function MapaReserva({
  centro,
  zoom = 16,
  marcadores = [],
  aoMoverInicio,
  aoMoverFim,
  aoFalhar,
  enquadrar,
  style,
}: PropsMapa) {
  const [tamanho, setTamanho] = useState({ largura: 0, altura: 0 });
  const [vista, setVistaEstado] = useState<Vista>({
    centro,
    zoom: limitar(zoom),
  });
  const [escalaPinca, setEscalaPinca] = useState(1);
  // para onde a câmera está indo (ou onde está, parada)
  const destino = useRef<Vista>(vista);
  const atual = useRef<Vista>(vista);
  const animacao = useRef<number | null>(null);
  const jaEnquadrou = useRef(false);

  const setVista = (v: Vista) => {
    atual.current = v;
    setVistaEstado(v);
  };

  const parar = () => {
    if (animacao.current !== null) cancelAnimationFrame(animacao.current);
    animacao.current = null;
  };

  const irPara = (alvo: Vista, duracao: number) => {
    parar();
    const v = { centro: alvo.centro, zoom: limitar(alvo.zoom) };
    destino.current = v;
    if (duracao <= 0) {
      setVista(v);
      return;
    }
    const de = atual.current;
    const t0 = Date.now();
    const passo = () => {
      const t = Math.min(1, (Date.now() - t0) / duracao);
      setVista(t >= 1 ? v : entre(de, v, suavizar(t)));
      animacao.current = t >= 1 ? null : requestAnimationFrame(passo);
    };
    animacao.current = requestAnimationFrame(passo);
  };

  useEffect(() => parar, []);

  // A tela pode mandar o mapa para outro lugar (ex.: voltar ao GPS): basta mudar
  // `centro` ou `zoom`.
  const aoMudarCentro = useEffectEvent(() => {
    // com enquadramento, quem manda na câmera é o diretor (D-097)
    if (enquadrar) return;
    const alvo = {
      centro: { lat: centro.lat, lng: centro.lng },
      zoom: limitar(zoom),
    };
    const d = destino.current;
    if (mesmoCentro(alvo.centro, d.centro) && alvo.zoom === d.zoom) return;
    const longe = Math.abs(alvo.zoom - d.zoom) >= 3;
    irPara(alvo, longe ? DURACAO_IR_LONGE : DURACAO_IR_PARA);
  });
  useEffect(() => {
    aoMudarCentro();
  }, [centro.lat, centro.lng, zoom]);

  // D-086/D-097: o mesmo diretor de câmera do MapLibre.
  useDiretorCamera({
    enquadrar,
    marcadores,
    tela: tamanho,
    vistaAtual: () => (jaEnquadrou.current ? destino.current : null),
    mover: ({ vista: v, duracao }) => {
      jaEnquadrou.current = true;
      irPara(v, duracao);
    },
  });

  // Gesto pelos props de responder do View: handlers comuns, recriados a cada render.
  const gesto = useRef({
    inicio: vista,
    x0: 0,
    y0: 0,
    pinca0: null as number | null,
    escala: 1,
    fim: vista.centro,
  });
  const falha = useRef({ carregou: false, avisou: false });

  const aoComecar = (e: GestureResponderEvent) => {
    parar();
    destino.current = atual.current;
    gesto.current = {
      inicio: atual.current,
      x0: e.nativeEvent.pageX,
      y0: e.nativeEvent.pageY,
      pinca0: null,
      escala: 1,
      fim: atual.current.centro,
    };
    aoMoverInicio?.();
  };

  const aoMexer = (e: GestureResponderEvent) => {
    const g = gesto.current;
    const d = distanciaToques(e);
    if (d !== null) {
      if (g.pinca0 === null) g.pinca0 = d;
      g.escala = d / g.pinca0;
      setEscalaPinca(g.escala);
      return;
    }
    if (g.pinca0 !== null) return; // soltou um dedo da pinça: espera soltar o outro
    g.fim = arrastar(
      g.inicio.centro,
      g.inicio.zoom,
      e.nativeEvent.pageX - g.x0,
      e.nativeEvent.pageY - g.y0,
    );
    const v = { ...g.inicio, centro: g.fim };
    destino.current = v;
    setVista(v);
  };

  const aoSoltar = () => {
    const g = gesto.current;
    if (g.pinca0 !== null) {
      const v = {
        ...atual.current,
        zoom: limitar(g.inicio.zoom + Math.log2(g.escala)),
      };
      destino.current = v;
      setVista(v);
      setEscalaPinca(1);
    }
    aoMoverFim?.(g.fim);
  };

  // Web: a roda do mouse dá zoom (no Android é a pinça).
  const caixa = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const no = caixa.current as unknown as HTMLElement | null;
    if (!no?.addEventListener) return;
    const roda = (ev: WheelEvent) => {
      ev.preventDefault();
      parar();
      aoMoverInicio?.();
      const v = {
        ...atual.current,
        zoom: limitar(
          Math.round(atual.current.zoom) + (ev.deltaY < 0 ? 1 : -1),
        ),
      };
      destino.current = v;
      setVista(v);
    };
    no.addEventListener("wheel", roda, { passive: false });
    return () => no.removeEventListener("wheel", roda);
    // aoMoverInicio é estável o bastante para a roda (só avisa a tela)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aoErroTile = () => {
    const f = falha.current;
    if (!f.carregou && !f.avisou) {
      f.avisou = true;
      aoFalhar?.();
    }
  };

  // Zoom fracionário: tiles do zoom inteiro de baixo, numa camada do tamanho da tela
  // dividido pela escala, ampliada pela escala em volta do centro.
  const { largura, altura } = tamanho;
  const zTile = Math.floor(vista.zoom + 1e-9);
  const escalaTile = 2 ** (vista.zoom - zTile);
  const lt = largura / escalaTile;
  const at = altura / escalaTile;
  const tiles = largura > 0 ? tilesVisiveis(vista.centro, zTile, lt, at) : [];

  return (
    <View
      ref={caixa}
      style={[estilos.caixa, style]}
      onLayout={(e: LayoutChangeEvent) =>
        setTamanho({
          largura: e.nativeEvent.layout.width,
          altura: e.nativeEvent.layout.height,
        })
      }
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={aoComecar}
      onResponderMove={aoMexer}
      onResponderRelease={aoSoltar}
      onResponderTerminate={aoSoltar}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          { transform: [{ scale: escalaPinca }] },
        ]}
        pointerEvents="none"
      >
        <View
          style={{
            position: "absolute",
            left: (largura - lt) / 2,
            top: (altura - at) / 2,
            width: lt,
            height: at,
            transform: [{ scale: escalaTile }],
          }}
        >
          {tiles.map((t) => (
            <Image
              key={t.chave}
              source={{ uri: urlTile(t), headers: CABECALHOS }}
              cachePolicy="memory-disk"
              transition={0}
              onLoad={() => {
                falha.current.carregou = true;
              }}
              onError={aoErroTile}
              style={[estilos.tile, { left: t.esquerda, top: t.topo }]}
            />
          ))}
        </View>
        {largura > 0 &&
          ordenarMarcadores(marcadores).map((m) => (
            <View
              key={m.id}
              style={[
                estilos.marcador,
                cantoDaCaixa(
                  m.tipo,
                  projetar(m.coord, vista.centro, vista.zoom, largura, altura),
                ),
              ]}
            >
              <MarcadorVisual m={m} />
            </View>
          ))}
      </View>
      <AtribuicaoOsm />
    </View>
  );
}

const estilos = StyleSheet.create({
  // userSelect: na web, arrastar com o mouse não seleciona o texto da página
  caixa: {
    overflow: "hidden",
    backgroundColor: cor.cinza100,
    userSelect: "none",
  },
  tile: {
    position: "absolute",
    width: TAMANHO_TILE,
    height: TAMANHO_TILE,
  },
  marcador: { position: "absolute" },
});
