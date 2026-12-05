import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SeloLocal } from "@/componentes/SeloLocal";
import { ambienteAtual } from "@/config/ambiente";

// Lido no boot: sem EXPO_PUBLIC_AMBIENTE válido o app não abre (D-064).
const AMBIENTE = ambienteAtual();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <Stack />
      {AMBIENTE === "local" && <SeloLocal />}
    </SafeAreaProvider>
  );
}
