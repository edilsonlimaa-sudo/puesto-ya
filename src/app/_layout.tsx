import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configurarConsultas, queryClient } from "@/api/consultas";
import { iniciarRenovacaoNaFrente } from "@/api/supabase";
import { SeloLocal } from "@/componentes/SeloLocal";
import { ambienteAtual } from "@/config/ambiente";
import { iniciarEnvioEventos } from "@/servicos/eventos";
import { carregarSimulacao } from "@/servicos/localizacao";
import { iniciarNotificacoes } from "@/servicos/notificacoes";
import { iniciarRealtime } from "@/servicos/realtime";

const AMBIENTE = ambienteAtual();
if (AMBIENTE === "local") void carregarSimulacao();

export default function RootLayout() {
  useEffect(() => {
    const desligarConsultas = configurarConsultas();
    const desligarRenovacao = iniciarRenovacaoNaFrente();
    const desligarEventos = iniciarEnvioEventos();
    const desligarRealtime = iniciarRealtime();
    const desligarNotificacoes = iniciarNotificacoes();
    return () => {
      desligarNotificacoes();
      desligarRealtime();
      desligarEventos();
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
