// Boot: pergunta ao servidor e vai para a tela do estado (spec §1.4, arq §9.2).
// Tocar num aviso também abre "/" e cai aqui: nunca uma tela velha.
import { Redirect, type Href } from "expo-router";

import { EstadoTela } from "@/componentes/EstadoTela";
import { useDestino } from "@/estado/useDestino";

export default function Inicio() {
  const d = useDestino();
  if (d.status === "carregando") return <EstadoTela tipo="carregando" />;
  if (d.status === "erro") return <EstadoTela tipo={d.tipo} />;
  return <Redirect href={d.destino.rota as Href} />;
}
