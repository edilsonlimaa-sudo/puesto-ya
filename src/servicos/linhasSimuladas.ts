// Traços de teste compartilhados com o simulador de choferes (ferramentas/simulador).
import centroEste from "../../ferramentas/simulador/linhas/centro-este.json";
import centroNorte from "../../ferramentas/simulador/linhas/centro-norte.json";
import surCentro from "../../ferramentas/simulador/linhas/sur-centro.json";

import type { Linha, Ponto } from "./simulacao";

function linha(j: { id: string; nome: string; pontos: number[][] }): Linha {
  return {
    id: j.id,
    nome: j.nome,
    pontos: j.pontos.map(([lat, lng]) => [lat, lng] as Ponto),
  };
}

export const LINHAS_SIMULADAS: Linha[] = [
  centroNorte,
  centroEste,
  surCentro,
].map(linha);

export function acharLinha(id: string): Linha | undefined {
  return LINHAS_SIMULADAS.find((l) => l.id === id);
}
