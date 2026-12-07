// Mapa da CH3 (D-076): metade de cima, segue o carro a cada leitura do GPS, sem nada
// para tocar (quem dirige não mexe no mapa) e com o pino de quem apartou.
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import type { ApartadoChofer } from "@/api/tipos";
import { cor } from "@/componentes/tema";
import { Mapa } from "@/servicos/mapa";
import { usePosicaoCarro } from "@/servicos/servicoRodando";
import { t } from "@/textos/es";

import { marcadoresCH3, zoomCH3 } from "./mapaChofer";

const tx = t.chofer.ch3;

export function MapaCH3({
  apartados,
  estilo,
}: {
  apartados: ApartadoChofer[];
  estilo?: StyleProp<ViewStyle>;
}) {
  const pos = usePosicaoCarro((s) => s.pos);
  if (!pos)
    return (
      <View style={[estilo, s.vazio]} testID="ch3-mapa-buscando">
        <Text style={s.vazioTexto}>{tx.mapaBuscando}</Text>
      </View>
    );
  const marcadores = marcadoresCH3(pos, apartados, tx.mapaPasajera);
  const zoom = zoomCH3(pos, marcadores);
  return (
    <View style={estilo} pointerEvents="none" testID="ch3-mapa">
      <Mapa
        key={zoom}
        centro={pos}
        zoom={zoom}
        marcadores={marcadores}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const s = StyleSheet.create({
  vazio: {
    backgroundColor: cor.noite2,
    alignItems: "center",
    justifyContent: "center",
  },
  vazioTexto: { fontSize: 16, fontWeight: "600", color: cor.noiteTexto2 },
});
