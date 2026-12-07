// Moldura sobre a câmera (spec V2–V6): escurece fora do recorte e desenha o contorno.
// Cédula e licença: horizontal, no tamanho do cartão; carro: larga; V3: oval do rosto e o
// retângulo da cédula ao lado; V6: só o oval do rosto.
import { StyleSheet } from "react-native";
import Svg, { Defs, Ellipse, Mask, Rect } from "react-native-svg";

import type { Peca } from "@/api/tipos";

const CARTAO = 85.6 / 54; // cédula e licença (ISO/IEC 7810 ID-1)

type Forma =
  | { tipo: "ret"; x: number; y: number; w: number; h: number; r: number }
  | { tipo: "oval"; cx: number; cy: number; rx: number; ry: number };

/** Recortes de cada peça num quadro de largura `w` e altura `h` (puro, para os prints). */
export function formasDaMoldura(peca: Peca, w: number, h: number): Forma[] {
  const cy = h * 0.47;
  switch (peca) {
    case "cedula":
    case "licencia": {
      const lw = w * 0.86;
      const lh = lw / CARTAO;
      return [
        { tipo: "ret", x: (w - lw) / 2, y: cy - lh / 2, w: lw, h: lh, r: 14 },
      ];
    }
    case "carro": {
      const lw = w * 0.92;
      const lh = lw * 0.62;
      return [
        { tipo: "ret", x: (w - lw) / 2, y: cy - lh / 2, w: lw, h: lh, r: 18 },
      ];
    }
    case "selfie": {
      const rx = w * 0.23;
      const ry = rx * 1.32;
      const cw = w * 0.34;
      const ch = cw / CARTAO;
      return [
        { tipo: "oval", cx: w * 0.31, cy, rx, ry },
        { tipo: "ret", x: w * 0.6, y: cy + ry * 0.15, w: cw, h: ch, r: 8 },
      ];
    }
    case "perfil": {
      const rx = w * 0.34;
      return [{ tipo: "oval", cx: w / 2, cy, rx, ry: rx * 1.3 }];
    }
  }
}

function Recorte({
  f,
  ...props
}: {
  f: Forma;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  return f.tipo === "ret" ? (
    <Rect
      x={f.x}
      y={f.y}
      width={f.w}
      height={f.h}
      rx={f.r}
      ry={f.r}
      {...props}
    />
  ) : (
    <Ellipse cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} {...props} />
  );
}

export function Moldura({
  peca,
  largura,
  altura,
}: {
  peca: Peca;
  largura: number;
  altura: number;
}) {
  if (!largura || !altura) return null;
  const formas = formasDaMoldura(peca, largura, altura);
  return (
    <Svg
      width={largura}
      height={altura}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Defs>
        <Mask
          id={`moldura-${peca}`}
          x={0}
          y={0}
          width={largura}
          height={altura}
        >
          <Rect x={0} y={0} width={largura} height={altura} fill="#fff" />
          {formas.map((f, i) => (
            <Recorte key={i} f={f} fill="#000" />
          ))}
        </Mask>
      </Defs>
      <Rect
        x={0}
        y={0}
        width={largura}
        height={altura}
        fill="rgba(0,0,0,0.55)"
        mask={`url(#moldura-${peca})`}
      />
      {formas.map((f, i) => (
        <Recorte key={i} f={f} fill="none" stroke="#fff" strokeWidth={3} />
      ))}
    </Svg>
  );
}
