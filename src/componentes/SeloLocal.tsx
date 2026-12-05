import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Etiqueta pequena no canto, só com AMBIENTE=local, para nunca confundir com o app de verdade (D-064). */
export function SeloLocal() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[estilos.selo, { top: insets.top + 4 }]}>
      <Text style={estilos.texto}>LOCAL</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  selo: {
    position: "absolute",
    right: 6,
    backgroundColor: "#C62828",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    opacity: 0.85,
    zIndex: 9999,
  },
  texto: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
});
