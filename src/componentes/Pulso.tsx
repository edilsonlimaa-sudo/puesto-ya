// Pulso azul de "estamos procurando" (D-075, "vazio vivo"): P3 com lista vazia e
// P1 sem carros perto. Onda que cresce e some a cada 1,6 s em volta de um ponto fixo.
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

import { cor } from "./tema";

export function Pulso() {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={s.pulso}>
      <Animated.View
        style={[
          s.onda,
          {
            opacity: v.interpolate({
              inputRange: [0, 1],
              outputRange: [0.5, 0],
            }),
            transform: [
              {
                scale: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 2.6],
                }),
              },
            ],
          },
        ]}
      />
      <View style={s.miolo} />
    </View>
  );
}

const s = StyleSheet.create({
  pulso: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  onda: {
    position: "absolute",
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: cor.azul,
  },
  miolo: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: cor.azul,
  },
});
