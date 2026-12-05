// Botão redondo de voltar do kit v4 (`.btn-round` com o ícone "back").
import { Pressable, StyleSheet } from "react-native";

import { Icone } from "./Icone";
import { cor } from "./tema";

export function BotaoVoltar({
  onPress,
  escuro,
}: {
  onPress: () => void;
  escuro?: boolean;
}) {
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
      <Icone nome="back" traco={2.4} cor={escuro ? cor.branco : cor.preto} />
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
