// Velocidade do carro pela leitura do GPS (com a simulação do selo LOCAL aplicada), para a
// CH3 desligar a troca de trayecto andando (spec CH3; D-094). Só memória, nada guardado
// (D-019). null enquanto não houve leitura ou quando o GPS não informa (a web real).
import { useEffect, useState } from "react";

import { observarPosicao } from "@/servicos/localizacao";

export function useVelocidadeKmh(ativo = true): number | null {
  const [vel, setVel] = useState<number | null>(null);
  useEffect(() => {
    if (!ativo) return;
    return observarPosicao((l) => setVel(l.velKmh));
  }, [ativo]);
  return vel;
}
