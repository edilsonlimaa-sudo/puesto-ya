import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configurarConsultas, queryClient } from "@/api/consultas";
import { iniciarRenovacaoNaFrente } from "@/api/supabase";
import { SeloLocal } from "@/componentes/SeloLocal";
import { ambienteAtual } from "@/config/ambiente";

const AMBIENTE = ambienteAtual();

export default function RootLayout() {
  useEffect(() => {
    const desligarConsultas = configurarConsultas();
    const desligarRenovacao = iniciarRenovacaoNaFrente();
    return () => {
      desligarConsultas();
      desligarRenovacao();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false }} />
        {AMBIENTE === "local" && <SeloLocal />}
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}
