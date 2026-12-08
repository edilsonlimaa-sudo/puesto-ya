// Mapa de reserva (PY-303): tiles raster do OSM montados à mão, para o Expo Go e a
// web, onde não há MapLibre. Só para desenvolvimento: no dev build entra o MapLibre
// com OpenFreeMap (PY-086), com a mesma interface (`PropsMapa`, em mapa.tsx).
import { Image } from "expo-image";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";

import { cor } from "@/componentes/tema";

import type { PropsMapa } from "./mapa";
import {
  cantoDaCaixa,
  chaveEnquadramento,
  ordenarMarcadores,
} from "./mapaLogica";
import {
  arrastar,
  enquadrarPontos,
  limitarZoom,
  projetar,
  TAMANHO_TILE,
  tilesVisiveis,
  urlTile,
  type Coordenada,
} from "./mapaTiles";
import { AtribuicaoOsm, MarcadorVisual } from "./mapaVisuais";

// A política de uso dos tiles do OSM pede um User-Agent que identifique o app.
const CABECALHOS =
  Platform.OS === "web" ? undefined : { "User-Agent": "PuestoYa-dev/1.0" };

interface Vista {
  centro: Coordenada;
  z: number;
}

function distanciaToques(e: GestureResponderEvent): number | null {
  const t = e.nativeEvent.touches;
  if (!t || t.length < 2) return null;
  return Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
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
  const [vista, setVista] = useState<Vista>({ centro, z: limitarZoom(zoom) });
  const [escalaPinca, setEscalaPinca] = useState(1);

  // A tela pode mandar o mapa para outro lugar (ex.: voltar ao GPS): basta mudar `centro`.
  const [centroProp, setCentroProp] = useState(centro);
  if (centro.lat !== centroProp.lat || centro.lng !== centroProp.lng) {
    setCentroProp(centro);
    setVista((v) => ({ ...v, centro }));
  }

  // P5 (D-086): enquadra os pontos. Os tiles são de zoom inteiro: arredonda para
  // baixo, para todos caberem.
  const chaveAlvo = enquadrar
    ? `${chaveEnquadramento(enquadrar)}|${tamanho.largura}x${tamanho.altura}`
    : "";
  const [chaveFeita, setChaveFeita] = useState("");
  if (chaveAlvo && chaveAlvo !== chaveFeita && enquadrar) {
    const alvo = enquadrarPontos(
      enquadrar.pontos,
      tamanho.largura,
      tamanho.altura,
      enquadrar.margem,
      enquadrar.zoomMax,
    );
    if (alvo) {
      setChaveFeita(chaveAlvo);
      setVista({ centro: alvo.centro, z: limitarZoom(Math.floor(alvo.zoom)) });
    }
  }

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
    gesto.current = {
      inicio: vista,
      x0: e.nativeEvent.pageX,
      y0: e.nativeEvent.pageY,
      pinca0: null,
      escala: 1,
      fim: vista.centro,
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
      g.inicio.z,
      e.nativeEvent.pageX - g.x0,
      e.nativeEvent.pageY - g.y0,
    );
    setVista({ ...g.inicio, centro: g.fim });
  };

  const aoSoltar = () => {
    const g = gesto.current;
    if (g.pinca0 !== null) {
      const z = limitarZoom(g.inicio.z + Math.log2(g.escala));
      setVista((v) => ({ ...v, z }));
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
      setVista((v) => ({
        ...v,
        z: limitarZoom(v.z + (ev.deltaY < 0 ? 1 : -1)),
      }));
    };
    no.addEventListener("wheel", roda, { passive: false });
    return () => no.removeEventListener("wheel", roda);
  }, []);

  const aoErroTile = () => {
    const f = falha.current;
    if (!f.carregou && !f.avisou) {
      f.avisou = true;
      aoFalhar?.();
    }
  };

  const { largura, altura } = tamanho;
  const tiles =
    largura > 0 ? tilesVisiveis(vista.centro, vista.z, largura, altura) : [];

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
        {largura > 0 &&
          ordenarMarcadores(marcadores).map((m) => (
            <View
              key={m.id}
              style={[
                estilos.marcador,
                cantoDaCaixa(
                  m.tipo,
                  projetar(m.coord, vista.centro, vista.z, largura, altura),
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
