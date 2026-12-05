// Ícones de linha do kit v4 (telas/versao-4/_fonte/kit.js, ICONS): 24×24, traço 2,2.
import Svg, { Circle, Path } from "react-native-svg";

import { cor as cores } from "./tema";

const DESENHOS = {
  back: <Path d="M15 5l-7 7 7 7" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  pin: (
    <>
      <Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <Circle cx="12" cy="10" r="2.4" />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  minus: <Path d="M5 12h14" />,
} as const;

export type NomeIcone = keyof typeof DESENHOS;

export function Icone({
  nome,
  tamanho = 24,
  cor = cores.preto,
  traco = 2.2,
}: {
  nome: NomeIcone;
  tamanho?: number;
  cor?: string;
  traco?: number;
}) {
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke={cor}
      strokeWidth={traco}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DESENHOS[nome]}
    </Svg>
  );
}
