// Pino fixo da P2 (kit v4 `.pin` + `.pin-note`): fica no centro do mapa, por cima dele.
// (x, y) é onde a ponta toca o chão = o centro do mapa = a esquina da busca.
import { StyleSheet, Text, View } from "react-native";

import { cor } from "../tema";

export function PinoEsquina({
  x,
  y,
  rotulo,
}: {
  x: number;
  y: number;
  rotulo: string;
}) {
  return (
    <View pointerEvents="none" style={[s.raiz, { left: x, top: y }]}>
      <View style={s.sombra} />
      <View style={s.haste} />
      <View style={s.halo}>
        <View style={s.cabeca}>
          <View style={s.miolo} />
        </View>
      </View>
      <View style={s.nota}>
        <Text style={s.notaTexto}>{rotulo}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  raiz: { position: "absolute", width: 0, height: 0 },
  sombra: {
    position: "absolute",
    left: -6,
    top: -2.5,
    width: 12,
    height: 5,
    borderRadius: 6,
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  haste: {
    position: "absolute",
    left: -2,
    top: -18.5,
    width: 4,
    height: 17,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: cor.azul,
  },
  halo: {
    position: "absolute",
    left: -22,
    top: -61.5,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(11,79,214,0.13)",
    alignItems: "center",
    justifyContent: "center",
  },
  cabeca: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: cor.azul,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: cor.azul,
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  miolo: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: cor.branco,
  },
  nota: {
    position: "absolute",
    top: 14,
    left: -100,
    width: 200,
    alignItems: "center",
  },
  notaTexto: {
    backgroundColor: cor.preto,
    color: cor.branco,
    fontSize: 16,
    fontWeight: "700",
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 999,
    overflow: "hidden",
  },
});
