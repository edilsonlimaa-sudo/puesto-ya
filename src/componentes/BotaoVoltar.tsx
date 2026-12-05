// Botão redondo de voltar do kit v4 (`.btn-round` com o ícone "back").
import { Pressable, StyleSheet } from "react-native";
import Svg, { Path } from "react-native-svg";

import { cor } from "./tema";

export function BotaoVoltar({
  onPress,
  escuro,
}: {
  onPress: () => void;
  escuro?: boolean;
}) {
  const tinta = escuro ? cor.branco : cor.preto;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        s.botao,
        escuro && { backgroundColor: cor.noite2 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Svg width={24} height={24} viewBox="0 0 24 24">
        <Path
          d="M15 5l-7 7 7 7"
          fill="none"
          stroke={tinta}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

const s = StyleSheet.create({
  botao: {
    width: 44,
    height: 44,
    marginLeft: -8,
    borderRadius: 22,
    backgroundColor: cor.branco,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
