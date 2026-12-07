// Botão que aparece desligado mas responde ao toque (spec "Estados da revisão": [Salir a rodar]
// e [Apartar] até aprovar). O toque abre o DialogoNaoAprovado.
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

export function BotaoTravado({
  children,
  rotulo,
  aoTocar,
  testID,
}: {
  /** O botão em si, já com `desligado`. */
  children: ReactNode;
  rotulo: string;
  aoTocar: () => void;
  testID?: string;
}) {
  return (
    <View>
      {children}
      <Pressable
        testID={testID}
        style={StyleSheet.absoluteFill}
        accessibilityRole="button"
        accessibilityLabel={rotulo}
        accessibilityState={{ disabled: true }}
        onPress={aoTocar}
      />
    </View>
  );
}
