// ☆ / ★ do seguir (spec P1, folha Seguir; D-093, D-095). Desenho de 24×24 no traço do kit v4.
import { Pressable, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";

import { t } from "@/textos/es";

import { cor } from "../tema";

const ESTRELA =
  "M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z";

export function DesenhoEstrela({
  cheia,
  tamanho = 26,
  corLinha = cor.preto,
}: {
  cheia: boolean;
  tamanho?: number;
  corLinha?: string;
}) {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24">
      <Path
        d={ESTRELA}
        fill={cheia ? corLinha : "none"}
        stroke={corLinha}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Botão ☆ do cartão: abre a folha Seguir (cheia = já segue). */
export function BotaoEstrela({
  cheia,
  onPress,
  corLinha,
  testID,
}: {
  cheia: boolean;
  onPress: () => void;
  corLinha?: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={
        cheia ? t.pasajero.seguir.yaSigues : t.pasajero.seguir.seguir
      }
      accessibilityState={{ selected: cheia }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [s.botao, pressed && { opacity: 0.6 }]}
    >
      <DesenhoEstrela cheia={cheia} corLinha={corLinha} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  botao: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginRight: -6,
  },
});
