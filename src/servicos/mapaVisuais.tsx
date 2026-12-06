// Desenho dos marcadores e da atribuição, igual nas duas implementações do mapa
// (MapLibre no dev build, reserva no Expo Go/web). Cada marcador é uma caixa com o
// ponto da coordenada no centro (CAIXA_MARCADOR, em mapaLogica.ts).
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { cor, raio } from "@/componentes/tema";

import type { MarcadorMapa } from "./mapa";
import {
  ATRIBUICAO_OSM,
  CAIXA_MARCADOR,
  URL_ATRIBUICAO_OSM,
} from "./mapaLogica";

export function MarcadorVisual({ m }: { m: MarcadorMapa }) {
  if (m.tipo === "voce") {
    // pino azul com a ponta no ponto; "Tú" à esquerda (p3-carros.png)
    return (
      <View style={estilos.voceCaixa} pointerEvents="none">
        <View style={estilos.voce}>
          <View style={estilos.voceCabeca}>
            <View style={estilos.voceMiolo} />
          </View>
          <View style={estilos.voceHaste} />
        </View>
        {m.rotulo ? (
          <View style={estilos.voceRotulo}>
            <Text style={estilos.voceRotuloTexto}>{m.rotulo}</Text>
          </View>
        ) : null}
      </View>
    );
  }
  // carro com a distância; `apagado` (saiu da lista) fica cinza e meio transparente
  return (
    <View
      style={[estilos.carroCaixa, m.apagado && estilos.apagado]}
      pointerEvents="none"
    >
      <View style={estilos.carroCorpo}>
        <View style={estilos.carroVidro} />
      </View>
      {m.rotulo ? (
        <View style={estilos.carroRotulo}>
          <Text
            style={[
              estilos.carroRotuloTexto,
              m.apagado && estilos.carroRotuloApagado,
            ]}
          >
            {m.rotulo}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** "© OpenStreetMap contributors", sempre visível no canto do mapa (spec §9). */
export function AtribuicaoOsm() {
  return (
    <Pressable
      style={estilos.atribuicao}
      onPress={() => void Linking.openURL(URL_ATRIBUICAO_OSM)}
      accessibilityRole="link"
    >
      <Text style={estilos.atribuicaoTexto}>{ATRIBUICAO_OSM}</Text>
    </Pressable>
  );
}

const VOCE = CAIXA_MARCADOR.voce;
const CARRO = CAIXA_MARCADOR.carro;
const CARRO_LARGURA = 36;
const CARRO_ALTURA = 20;
const CARRO_TOPO = CARRO.altura / 2 - CARRO_ALTURA / 2;
const CARRO_ESQUERDA = CARRO.largura / 2 - CARRO_LARGURA / 2;

const estilos = StyleSheet.create({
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

  // pino de 32×44 com a ponta no centro da caixa
  voceCaixa: { width: VOCE.largura, height: VOCE.altura },
  voce: {
    position: "absolute",
    left: VOCE.largura / 2 - 16,
    top: VOCE.altura / 2 - 44,
    width: 32,
    height: 44,
    alignItems: "center",
  },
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
    right: VOCE.largura / 2 + 22,
    top: VOCE.altura / 2 - 38,
    backgroundColor: cor.preto,
    borderRadius: raio.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  voceRotuloTexto: { color: cor.branco, fontWeight: "700", fontSize: 14 },

  // carro de 36×20 com o centro no centro da caixa; rótulo em cima, à direita
  carroCaixa: { width: CARRO.largura, height: CARRO.altura },
  apagado: { opacity: 0.5 },
  carroCorpo: {
    position: "absolute",
    left: CARRO_ESQUERDA,
    top: CARRO_TOPO,
    width: CARRO_LARGURA,
    height: CARRO_ALTURA,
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
    left: CARRO_ESQUERDA + 26,
    bottom: CARRO.altura - CARRO_TOPO + 2,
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
  carroRotuloApagado: { color: cor.cinza500 },
});
