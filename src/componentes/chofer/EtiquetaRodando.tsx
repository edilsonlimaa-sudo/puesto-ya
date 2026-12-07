// Etiqueta da CH3: "ZONA INDUSTRIAL →" pequeno e o destino grande (ch3-rodando.png).
// Compacta (D-076): uma linha só, por cima do mapa.
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { SessaoEstado } from "@/api/tipos";
import { cor } from "@/componentes/tema";

/** De onde vem e para onde vai, pelo sentido (a = indo para a ponta A). */
export function origemDestino(
  s: Pick<SessaoEstado, "ponta_a" | "ponta_b" | "sentido">,
) {
  return s.sentido === "a"
    ? { origem: s.ponta_b, destino: s.ponta_a }
    : { origem: s.ponta_a, destino: s.ponta_b };
}

/**
 * Destino grande sem quebrar: encolhe com o comprimento (28..64). Maiúsculas em 900
 * são largas (~0,78 da altura); na web o adjustsFontSizeToFit não encolhe.
 */
export function tamanhoDestino(texto: string, largura = 300): number {
  const n = Math.max(texto.trim().length, 1);
  return Math.max(28, Math.min(64, Math.floor(largura / (n * 0.78))));
}

export function EtiquetaRodando({
  sessao,
  aoTocar,
  dica,
  compacta,
}: {
  sessao: Pick<SessaoEstado, "ponta_a" | "ponta_b" | "sentido">;
  /** tocar edita o letreiro (CH3, só parado) */
  aoTocar?: () => void;
  dica?: string;
  /** uma linha, por cima do mapa da CH3 (D-076) */
  compacta?: boolean;
}) {
  const { origem, destino } = origemDestino(sessao);
  if (compacta)
    return (
      <Pressable
        style={({ pressed }) => [s.compacta, pressed && { opacity: 0.85 }]}
        disabled={!aoTocar}
        onPress={aoTocar}
        accessibilityRole={aoTocar ? "button" : undefined}
        accessibilityLabel={`${origem} → ${destino}`}
        accessibilityHint={dica}
        testID="ch3-etiqueta"
      >
        <Text style={s.compactaTexto} numberOfLines={1}>
          <Text style={s.compactaOrigem}>{origem.toUpperCase()} → </Text>
          {destino.toUpperCase()}
        </Text>
      </Pressable>
    );
  return (
    <Pressable
      style={({ pressed }) => [s.placa, pressed && { opacity: 0.85 }]}
      disabled={!aoTocar}
      onPress={aoTocar}
      accessibilityRole={aoTocar ? "button" : undefined}
      accessibilityLabel={`${origem} → ${destino}`}
      accessibilityHint={dica}
      testID="ch3-etiqueta"
    >
      <View style={s.borda}>
        <Text style={s.origem} numberOfLines={1}>
          {origem.toUpperCase()} →
        </Text>
        <Text
          style={[s.destino, { fontSize: tamanhoDestino(destino) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {destino.toUpperCase()}
        </Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  placa: { backgroundColor: cor.amarelo, borderRadius: 26, padding: 7 },
  borda: {
    borderWidth: 2,
    borderColor: "#9C7C00",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  origem: {
    fontSize: 22,
    fontWeight: "800",
    color: cor.preto,
    letterSpacing: -0.5,
  },
  destino: { fontWeight: "900", color: cor.preto, letterSpacing: -1 },
  compacta: {
    backgroundColor: cor.amarelo,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "#9C7C00",
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  compactaTexto: {
    fontSize: 26,
    fontWeight: "900",
    color: cor.preto,
    letterSpacing: -0.6,
  },
  compactaOrigem: { fontSize: 16, fontWeight: "800", letterSpacing: -0.3 },
});
