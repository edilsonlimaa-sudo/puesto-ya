// Cada grupo de telas confere se a pessoa pode estar ali (arq §9.2).
// Se o estado do servidor aponta para outra tela, redireciona: P4, P5, CH3 e
// CH2 aparecem porque o estado mudou, nunca por navegação à mão.
// Sem tela de erro inventada: o Query tenta de novo ao voltar a rede e o foco.
import { Redirect, Stack, usePathname, type Href } from "expo-router";

import { useDestino } from "@/estado/useDestino";
import { podeFicar } from "@/estado/rotas";

import { EstadoTela } from "./EstadoTela";

export function GuardaRota({ escuro }: { escuro?: boolean }) {
  const d = useDestino();
  const caminho = usePathname();
  if (d.status === "carregando")
    return <EstadoTela tipo="carregando" escuro={escuro} />;
  if (d.status === "erro") return <EstadoTela tipo={d.tipo} escuro={escuro} />;
  if (!podeFicar(caminho, d.destino.rota))
    return <Redirect href={d.destino.rota as Href} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
