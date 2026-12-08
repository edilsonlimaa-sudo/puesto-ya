// Ícones de linha do kit v4 (telas/versao-4/_fonte/kit.js, ICONS): 24×24, traço 2,2.
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { cor as cores } from "./tema";

const DESENHOS = {
  back: <Path d="M15 5l-7 7 7 7" />,
  check: <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  // close: o [No] da CH2 (ch2-pedido.html)
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  pin: (
    <>
      <Path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <Circle cx="12" cy="10" r="2.4" />
    </>
  ),
  search: (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="M16 16l4.5 4.5" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="4" />
      <Path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5" />
    </>
  ),
  // trocar: "swap" do kit, no [Cambiar a …] da CH3
  trocar: <Path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4" />,
  // volante: assento "Tú" da ch3-rodando.html
  volante: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Circle cx="12" cy="12" r="2" />
      <Path d="M3.8 10.5h6.3M13.9 10.5h6.3M12 14v6.5" />
    </>
  ),
  // proibido: "No voy a poder pasar" do menu ⋮ (ch3-menu-apartado.html)
  proibido: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M6 6l12 12" />
    </>
  ),
  // bandeira: "flag" do kit ("Reportar")
  bandeira: <Path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
  // opcoes: "more" do kit (o ⋮ do cartão)
  opcoes: (
    <>
      <Circle cx="12" cy="5.5" r="1.3" />
      <Circle cx="12" cy="12" r="1.3" />
      <Circle cx="12" cy="18.5" r="1.3" />
    </>
  ),
  // C6 (c6-mi-cuenta-chofer.html): documento, telefone (phone do kit), lixeira, seguir (chevron do kit)
  documento: (
    <>
      <Path d="M6 3h8.5L19 7.5V21H6z" />
      <Path d="M14 3v5h5M9 12.5h7M9 16.5h7" />
    </>
  ),
  telefone: (
    <Path d="M6.5 3.5h3l1.5 4.5-2.2 1.4a11 11 0 0 0 5.8 5.8l1.4-2.2 4.5 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z" />
  ),
  lixeira: <Path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 14h9l1-14" />,
  seguir: <Path d="M9 5l7 7-7 7" />,
  // P5: compartir e sem sinal (share e nosignal do kit)
  compartir: (
    <>
      <Circle cx="18" cy="5.5" r="2.5" />
      <Circle cx="6" cy="12" r="2.5" />
      <Circle cx="18" cy="18.5" r="2.5" />
      <Path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1" />
    </>
  ),
  semSinal: (
    <>
      <Path d="M3 20h2M8 20v-4M13 20v-8M18 20V7" />
      <Path d="M4 4l16 16" />
    </>
  ),
  // centrar: volta o mapa a enquadrar Tú e o carro (P5, D-086)
  centrar: (
    <>
      <Circle cx="12" cy="12" r="7" />
      <Circle cx="12" cy="12" r="1.2" />
      <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  minus: <Path d="M5 12h14" />,
  bell: (
    <>
      <Path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <Path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  warn: (
    <>
      <Path d="M12 4l9 16H3z" />
      <Path d="M12 10v4.5M12 17.4v.1" />
    </>
  ),
  // sair: desenho da c6-mi-cuenta-chofer.html
  sair: (
    <>
      <Path d="M14 4H6v16h8" />
      <Path d="M11 12h10M17.5 8.5L21 12l-3.5 3.5" />
    </>
  ),
  // bateria e voz: desenhos da c5-prepara-chofer.html
  bateria: (
    <>
      <Rect x="3" y="7" width="16" height="10" rx="2.5" />
      <Path d="M21 10.5v3" />
      <Path d="M6.5 10.2v3.6M9.5 10.2v3.6" />
    </>
  ),
  voz: (
    <>
      <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <Path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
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
