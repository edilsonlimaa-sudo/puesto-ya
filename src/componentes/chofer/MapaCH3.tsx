// Mapa da CH3 (D-076, D-097): metade de cima, câmera parada com o carro e o pino, sem nada
// para tocar (quem dirige não mexe no mapa) e com o pino de quem apartou. No embarque
// (D-077), também a bolinha dela: "María en vivo" ou "Última ubicación".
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

import { enquadramentoCH3, marcadoresCH3, ZOOM_SO_CARRO } from "./mapaChofer";
import { useEmbarqueCH3 } from "./useEmbarqueCH3";

const tx = t.chofer.ch3;

export function MapaCH3({
  apartados,
  estilo,
}: {
  apartados: ApartadoChofer[];
  estilo?: StyleProp<ViewStyle>;
}) {
  const pos = usePosicaoCarro((s) => s.pos);
  const embarques = useEmbarqueCH3(apartados.map((a) => a.id));
  if (!pos)
    return (
      <View style={[estilo, s.vazio]} testID="ch3-mapa-buscando">
        <Text style={s.vazioTexto}>{tx.mapaBuscando}</Text>
      </View>
    );
  const ela: Parameters<typeof marcadoresCH3>[3] = {};
  for (const a of apartados) {
    const e = embarques[a.id];
    if (e)
      ela[a.id] = {
        coord: e.coord,
        rotulo: e.tipo === "vivo" ? tx.enVivo(a.nome) : tx.ultimaUbicacion,
      };
  }
  const marcadores = marcadoresCH3(pos, apartados, tx.mapaPasajera, ela);
  return (
    <View style={estilo} pointerEvents="none" testID="ch3-mapa">
      {/* D-097: câmera parada com o carro e o pino; o carro anda até ela. O mapa
          nunca é recriado; centro/zoom só valem antes do 1º enquadramento. */}
      <Mapa
        centro={pos}
        zoom={ZOOM_SO_CARRO}
        marcadores={marcadores}
        enquadrar={enquadramentoCH3(marcadores)}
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
