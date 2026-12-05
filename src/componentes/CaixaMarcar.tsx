// Caixa de aceite do kit v4 (`.check-row`): azul na C3, preta com ✓ amarelo na C4 (chofer).
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icone } from "./Icone";
import { cor } from "./tema";

export function CaixaMarcar({
  marcada,
  onChange,
  chofer,
  children,
  testID,
}: {
  marcada: boolean;
  onChange: (v: boolean) => void;
  chofer?: boolean;
  children: ReactNode;
  testID?: string;
}) {
  const fundo = chofer ? cor.preto : cor.azul;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      onPress={() => onChange(!marcada)}
      style={s.linha}
    >
      <View style={[s.caixa, marcada ? { backgroundColor: fundo } : s.vazia]}>
        {marcada && (
          <Icone
            nome="check"
            tamanho={18}
            cor={chofer ? cor.amarelo : cor.branco}
            traco={2.6}
          />
        )}
      </View>
      <View style={s.texto}>{children}</View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  linha: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  caixa: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -1,
  },
  vazia: {
    borderWidth: 2,
    borderColor: cor.cinza300,
    backgroundColor: cor.branco,
  },
  texto: { flex: 1 },
});
