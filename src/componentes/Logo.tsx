// Logo do kit v4 (telas/versao-4/_fonte/svg/simbolo.svg + "puesto ya").
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, G, Mask, Path, Rect } from "react-native-svg";

import { cor } from "./tema";

export function Simbolo({
  altura = 29,
  escuro,
}: {
  altura?: number;
  escuro?: boolean;
}) {
  const tinta = escuro ? cor.branco : cor.preto;
  return (
    <Svg width={(altura * 89) / 111} height={altura} viewBox="13 8 89 111">
      <Defs>
        <Mask id="furo">
          <Rect x="0" y="0" width="120" height="130" fill="#fff" />
          <Circle cx="30" cy="102" r="6.5" fill="#000" />
        </Mask>
      </Defs>
      <G mask="url(#furo)">
        <Path
          d="M30 102V36A18 18 0 0 1 48 18H67A26 26 0 0 1 67 70"
          fill="none"
          stroke={tinta}
          strokeWidth={16}
          strokeLinecap="round"
        />
        <Circle cx="30" cy="102" r="16" fill={tinta} />
      </G>
      <Circle cx="67" cy="70" r="16" fill={cor.amarelo} />
    </Svg>
  );
}

export function Logo({ escuro }: { escuro?: boolean }) {
  return (
    <View
      style={s.linha}
      accessibilityRole="header"
      accessibilityLabel="Puesto Ya"
    >
      <Simbolo escuro={escuro} />
      <Text style={[s.nome, escuro && { color: cor.branco }]}>puesto ya</Text>
    </View>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", alignItems: "center", gap: 10 },
  nome: {
    fontSize: 31,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -1.1,
    color: cor.preto,
  },
});
