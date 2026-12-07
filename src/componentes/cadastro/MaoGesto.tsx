// Desenho da mão do gesto sorteado na V3 ("texto + desenho da mão", spec V3).
// Mão cheia de frente: os dedos levantados sobem; os dobrados (e o polegar) ficam na palma.
// "pulgar": punho fechado com o polegar para cima. As linhas de dobra usam a cor do fundo.
import Svg, { Line, Rect } from "react-native-svg";

import type { Gesto } from "@/api/tipos";

const LEVANTADOS: Record<Gesto, number> = {
  uno: 1,
  dos: 2,
  tres: 3,
  pulgar: 0,
};

// x de cada dedo (indicador → mínimo) e o topo quando levantado
const DEDOS = [
  { x: 15, topo: 5 },
  { x: 23.5, topo: 2 },
  { x: 32, topo: 4 },
  { x: 40.5, topo: 10 },
];
const LARGURA_DEDO = 7.5;

export function MaoGesto({
  gesto,
  tamanho = 64,
  cor = "#fff",
  fundo = "#1b1b1b",
}: {
  gesto: Gesto;
  tamanho?: number;
  cor?: string;
  /** Cor atrás do desenho, para as linhas de dobra. */
  fundo?: string;
}) {
  if (gesto === "pulgar") {
    return (
      <Svg width={tamanho} height={tamanho} viewBox="0 0 56 56">
        {/* punho */}
        <Rect x={14} y={24} width={30} height={28} rx={8} fill={cor} />
        {/* polegar para cima */}
        <Rect x={12} y={3} width={11} height={30} rx={5.5} fill={cor} />
        <Line x1={12} y1={32} x2={23} y2={32} stroke={fundo} strokeWidth={2} />
        {/* dedos dobrados */}
        {[31, 38, 45].map((y) => (
          <Line
            key={y}
            x1={26}
            y1={y}
            x2={44}
            y2={y}
            stroke={fundo}
            strokeWidth={2}
          />
        ))}
      </Svg>
    );
  }
  const n = LEVANTADOS[gesto];
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 56 56">
      {DEDOS.map((d, i) => {
        const topo = i < n ? d.topo : 21;
        return (
          <Rect
            key={i}
            x={d.x - LARGURA_DEDO / 2}
            y={topo}
            width={LARGURA_DEDO}
            height={34 - topo}
            rx={LARGURA_DEDO / 2}
            fill={cor}
          />
        );
      })}
      {/* palma */}
      <Rect x={10.5} y={27} width={34.5} height={26} rx={8} fill={cor} />
      {/* separação entre os dedos dobrados */}
      {DEDOS.slice(n, 3).map((d) => (
        <Line
          key={d.x}
          x1={d.x + 4.25}
          y1={22}
          x2={d.x + 4.25}
          y2={30}
          stroke={fundo}
          strokeWidth={1.5}
        />
      ))}
    </Svg>
  );
}
