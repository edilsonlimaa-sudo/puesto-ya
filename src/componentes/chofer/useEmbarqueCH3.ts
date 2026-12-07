// Posição da passageira no embarque, para a CH3 (D-077): o que chegou pelo canal
// (`useEmbarques`) com um relógio de 2 s, para o "en vivo" virar "Última ubicación".
import { useEffect, useState } from "react";

import { useEmbarques } from "@/servicos/realtime";

import { situacaoEmbarque, type SituacaoEmbarque } from "./mapaChofer";

const RELOGIO_MS = 2000;

export function useEmbarqueCH3(
  ids: string[],
): Record<string, SituacaoEmbarque> {
  const porApartado = useEmbarques((s) => s.porApartado);
  const [agora, setAgora] = useState(() => Date.now());
  const algum = ids.some((id) => porApartado[id]);
  useEffect(() => {
    if (!algum) return;
    const id = setInterval(() => setAgora(Date.now()), RELOGIO_MS);
    return () => clearInterval(id);
  }, [algum]);
  const r: Record<string, SituacaoEmbarque> = {};
  for (const id of ids) {
    const s = situacaoEmbarque(porApartado[id], agora);
    if (s) r[id] = s;
  }
  return r;
}
