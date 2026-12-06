// Botão redondo da conta (C6) no canto da CH1 (kit v4 `.btn-round--dark` com o ícone "user").
import { Pressable, StyleSheet } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

import { cor } from "@/componentes/tema";

export function BotaoConta({
  onPress,
  rotulo,
}: {
  onPress: () => void;
  rotulo: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      testID="ch1-conta"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.botao, pressed && { opacity: 0.7 }]}
    >
      <Svg
        width={24}
        height={24}
        viewBox="0 0 24 24"
        fill="none"
        stroke={cor.branco}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Circle cx="12" cy="8" r="4" />
        <Path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5" />
      </Svg>
    </Pressable>
  );
}

const s = StyleSheet.create({
  botao: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.noite2,
    alignItems: "center",
    justifyContent: "center",
  },
});
