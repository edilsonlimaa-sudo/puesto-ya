// Mapa de reserva (PY-303): tiles raster do OSM montados à mão, para o Expo Go e a
// web, onde não há MapLibre. Só para desenvolvimento: no dev build entra o MapLibre
// com OpenFreeMap (PY-086), com a mesma interface (`PropsMapa`, em mapa.tsx).
import { Image } from "expo-image";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";

import { cor, raio } from "@/componentes/tema";

import type { MarcadorMapa, PropsMapa } from "./mapa";
import {
  arrastar,
  limitarZoom,
  projetar,
  TAMANHO_TILE,
  tilesVisiveis,
  urlTile,
  type Coordenada,
} from "./mapaTiles";

// A política de uso dos tiles do OSM pede um User-Agent que identifique o app.
const CABECALHOS =
  Platform.OS === "web" ? undefined : { "User-Agent": "PuestoYa-dev/1.0" };
const URL_ATRIBUICAO = "https://www.openstreetmap.org/copyright";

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
          marcadores.map((m) => (
            <Marcador
              key={m.id}
              m={m}
              p={projetar(m.coord, vista.centro, vista.z, largura, altura)}
            />
          ))}
      </View>
      <Pressable
        style={estilos.atribuicao}
        onPress={() => void Linking.openURL(URL_ATRIBUICAO)}
        accessibilityRole="link"
      >
        <Text style={estilos.atribuicaoTexto}>
          © OpenStreetMap contributors
        </Text>
      </Pressable>
    </View>
  );
}

function Marcador({ m, p }: { m: MarcadorMapa; p: { x: number; y: number } }) {
  if (m.tipo === "voce") {
    // pino azul com a ponta no ponto; "Tú" à esquerda (p3-carros.png)
    return (
      <View style={[estilos.voce, { left: p.x - 16, top: p.y - 44 }]}>
        <View style={estilos.voceCabeca}>
          <View style={estilos.voceMiolo} />
        </View>
        <View style={estilos.voceHaste} />
        {m.rotulo ? (
          <View style={estilos.voceRotulo}>
            <Text style={estilos.voceRotuloTexto}>{m.rotulo}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <View
      style={[
        estilos.carro,
        { left: p.x - 18, top: p.y - 10, opacity: m.apagado ? 0.5 : 1 },
      ]}
    >
      <View style={estilos.carroCorpo}>
        <View style={estilos.carroVidro} />
      </View>
      {m.rotulo ? (
        <View style={estilos.carroRotulo}>
          <Text style={estilos.carroRotuloTexto}>{m.rotulo}</Text>
        </View>
      ) : null}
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
  atribuicao: {
    position: "absolute",
    right: 4,
    bottom: 4,
    backgroundColor: "rgba(255,255,255,0.8)",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  atribuicaoTexto: { fontSize: 10, color: cor.cinza700 },
  voce: { position: "absolute", width: 32, height: 44, alignItems: "center" },
  voceCabeca: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "rgba(11,79,214,0.25)",
  },
  voceMiolo: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: cor.branco,
  },
  voceHaste: { width: 3, height: 12, backgroundColor: cor.azul },
  voceRotulo: {
    position: "absolute",
    right: 38,
    top: 6,
    backgroundColor: cor.preto,
    borderRadius: raio.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  voceRotuloTexto: { color: cor.branco, fontWeight: "700", fontSize: 14 },
  // largo o bastante para o rótulo não quebrar linha (filho absoluto mede pelo pai)
  carro: { position: "absolute", width: 160, height: 20 },
  carroCorpo: {
    width: 36,
    height: 20,
    borderRadius: 6,
    backgroundColor: cor.cinza300,
    borderWidth: 1.5,
    borderColor: cor.cinza700,
    justifyContent: "center",
    alignItems: "center",
  },
  carroVidro: {
    width: 14,
    height: 12,
    borderRadius: 3,
    backgroundColor: cor.cinza700,
  },
  carroRotulo: {
    position: "absolute",
    left: 26,
    bottom: 22,
    backgroundColor: cor.branco,
    borderRadius: raio.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  carroRotuloTexto: { color: cor.preto, fontWeight: "600", fontSize: 14 },
});
