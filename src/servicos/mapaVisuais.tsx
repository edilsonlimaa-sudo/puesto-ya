// Desenho dos marcadores e da atribuição, igual nas duas implementações do mapa
// (MapLibre no dev build, reserva no Expo Go/web). Cada marcador é uma caixa com o
// ponto da coordenada no centro (CAIXA_MARCADOR, em mapaLogica.ts).
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { cor, raio } from "@/componentes/tema";

import type { MarcadorMapa } from "./mapa";
import { CARRO_DESENHO, CARRO_FOCO, CARRO_SECUNDARIO } from "./mapaCamera";
import {
  ATRIBUICAO_OSM,
  CAIXA_MARCADOR,
  URL_ATRIBUICAO_OSM,
} from "./mapaLogica";

export function MarcadorVisual({ m }: { m: MarcadorMapa }) {
  if (m.tipo === "gps") {
    // bolinha azul na posição real (.me-dot do kit) e "Tú" azul à direita
    // (.me-label da p2-esquina: 16 px à direita, 1 px abaixo do centro)
    return (
      <View style={estilos.gpsCaixa} pointerEvents="none">
        <View style={estilos.gpsHalo} />
        <View style={estilos.gpsPonto} />
        {m.rotulo ? (
          <View style={estilos.gpsRotulo}>
            <Text style={estilos.gpsRotuloTexto}>{m.rotulo}</Text>
          </View>
        ) : null}
      </View>
    );
  }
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
  // carro com a distância; `apagado` (saiu da lista) fica cinza e meio transparente;
  // `secundario` (vai para outro lado, P3) fica branco, menor e sem rótulo;
  // `destaque` (D-100, foco na P3) fica maior, com anel branco e pílula preta, e
  // mantém a cor da direção
  const foco = m.destaque === true && !m.apagado;
  const sec = m.secundario && !m.apagado;
  const rotulo = m.rotulo && (foco || !sec) ? m.rotulo : null;
  return (
    <View
      style={[estilos.carroCaixa, m.apagado && estilos.apagado]}
      pointerEvents="none"
    >
      {foco && <View style={estilos.carroAnel} />}
      <View
        style={[
          estilos.carroCorpo,
          sec && estilos.carroCorpoSecundario,
          foco && estilos.carroCorpoFoco,
          foco && sec && estilos.carroCorpoFocoSecundario,
          m.apagado && estilos.carroCorpoApagado,
        ]}
      >
        <View
          style={[
            estilos.carroVidro,
            sec && estilos.carroVidroSecundario,
            foco && estilos.carroVidroFoco,
            m.apagado && estilos.carroVidroApagado,
          ]}
        />
      </View>
      {rotulo ? (
        <View style={[estilos.carroRotulo, foco && estilos.carroRotuloFoco]}>
          <Text
            numberOfLines={1}
            style={[
              estilos.carroRotuloTexto,
              foco && estilos.carroRotuloTextoFoco,
              m.apagado && estilos.carroRotuloApagado,
            ]}
          >
            {rotulo}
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

const GPS = CAIXA_MARCADOR.gps;
const GPS_PONTO = 16; // com a borda branca de 3 px dentro (box-sizing do kit)
const GPS_HALO = GPS_PONTO + 2 * 22; // box-shadow 0 0 0 22px
const GPS_ROTULO_ALTURA = 20;
const VOCE = CAIXA_MARCADOR.voce;
const CARRO = CAIXA_MARCADOR.carro;
const CARRO_LARGURA = CARRO_DESENHO.largura;
const CARRO_ALTURA = CARRO_DESENHO.altura;
const CARRO_TOPO = CARRO.altura / 2 - CARRO_ALTURA / 2;
const CARRO_ESQUERDA = CARRO.largura / 2 - CARRO_LARGURA / 2;
// D-100: corpo maior com o anel branco em volta, centrados na caixa
const FOCO_ANEL_L = CARRO_FOCO.largura + 2 * CARRO_FOCO.anel;
const FOCO_ANEL_A = CARRO_FOCO.altura + 2 * CARRO_FOCO.anel;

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

  // bolinha do GPS com o centro no centro da caixa
  gpsCaixa: { width: GPS.largura, height: GPS.altura },
  gpsHalo: {
    position: "absolute",
    left: GPS.largura / 2 - GPS_HALO / 2,
    top: GPS.altura / 2 - GPS_HALO / 2,
    width: GPS_HALO,
    height: GPS_HALO,
    borderRadius: GPS_HALO / 2,
    backgroundColor: "rgba(11,79,214,0.12)",
  },
  gpsPonto: {
    position: "absolute",
    left: GPS.largura / 2 - GPS_PONTO / 2,
    top: GPS.altura / 2 - GPS_PONTO / 2,
    width: GPS_PONTO,
    height: GPS_PONTO,
    borderRadius: GPS_PONTO / 2,
    backgroundColor: cor.azul,
    borderWidth: 3,
    borderColor: cor.branco,
    // 0 1px 4px rgba(0,0,0,.3)
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  gpsRotulo: {
    position: "absolute",
    left: GPS.largura / 2 + 16,
    top: GPS.altura / 2 + 1 - GPS_ROTULO_ALTURA / 2,
    height: GPS_ROTULO_ALTURA,
    justifyContent: "center",
  },
  gpsRotuloTexto: {
    color: cor.azul,
    fontWeight: "700",
    fontSize: 15,
    lineHeight: 15,
    // contorno branco para ler em cima do mapa
    textShadowColor: cor.branco,
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 0 },
  },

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
    // D-097: amarelo de chofer com borda preta, legível no sol sobre o liberty
    backgroundColor: cor.amarelo,
    borderWidth: 2,
    borderColor: cor.preto,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
    justifyContent: "center",
    alignItems: "center",
  },
  carroVidro: {
    width: 14,
    height: 12,
    borderRadius: 3,
    backgroundColor: cor.preto,
  },
  // saiu da lista: cinza, para não parecer um carro que vem
  carroCorpoApagado: {
    backgroundColor: cor.cinza300,
    borderColor: cor.cinza700,
    borderWidth: 1.5,
  },
  carroVidroApagado: { backgroundColor: cor.cinza700 },
  carroAnel: {
    position: "absolute",
    left: CARRO.largura / 2 - FOCO_ANEL_L / 2,
    top: CARRO.altura / 2 - FOCO_ANEL_A / 2,
    width: FOCO_ANEL_L,
    height: FOCO_ANEL_A,
    borderRadius: 9,
    backgroundColor: cor.branco,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  carroCorpoFoco: {
    left: CARRO.largura / 2 - CARRO_FOCO.largura / 2,
    top: CARRO.altura / 2 - CARRO_FOCO.altura / 2,
    width: CARRO_FOCO.largura,
    height: CARRO_FOCO.altura,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: cor.preto,
    elevation: 5,
  },
  // vai para outro lado e está em foco: continua branco (a cor é a direção)
  carroCorpoFocoSecundario: { backgroundColor: cor.branco },
  carroVidroFoco: { width: 17, height: 14 },
  carroCorpoSecundario: {
    left: CARRO.largura / 2 - CARRO_SECUNDARIO.largura / 2,
    top: CARRO.altura / 2 - CARRO_SECUNDARIO.altura / 2,
    width: CARRO_SECUNDARIO.largura,
    height: CARRO_SECUNDARIO.altura,
    borderRadius: 5,
    backgroundColor: cor.branco,
    borderColor: cor.cinza700,
    borderWidth: 1.5,
  },
  carroVidroSecundario: { width: 10, height: 9, backgroundColor: cor.cinza500 },
  carroRotulo: {
    position: "absolute",
    left: CARRO_ESQUERDA + 26,
    // não passa da caixa do marcador: o texto longo vira "…"
    maxWidth: CARRO.largura - CARRO_ESQUERDA - 26,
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
  // D-100: a mesma pílula preta do cartão em foco, acima do corpo maior
  carroRotuloFoco: {
    bottom: CARRO.altura / 2 + FOCO_ANEL_A / 2 + 2,
    backgroundColor: cor.preto,
    elevation: 6,
  },
  carroRotuloTextoFoco: {
    color: cor.branco,
    fontWeight: "700",
    fontSize: CARRO_FOCO.fonte,
  },
  carroRotuloApagado: { color: cor.cinza500 },
});
