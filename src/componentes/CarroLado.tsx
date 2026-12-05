// Sedã de lado do kit v4 (telas/versao-4/_fonte/svg/carro-lado.svg), cor branca.
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

const CORPO = "#F4F5F6";
const SOMBRA = "#D3D7DC";
const BORDA = "#AEB4BB";

export function CarroLado({ largura = 64 }: { largura?: number }) {
  return (
    <Svg width={largura} height={(largura * 44) / 122} viewBox="0 0 122 44">
      <Ellipse cx="61" cy="40.6" rx="57" ry="2.4" fill="#000" opacity={0.13} />
      <Path
        d="M4 25.5 Q4 21.2 8.6 20.7 L36.5 18.6 L48.6 7.6 Q50.6 6 53.6 6 L80 6 Q83.2 6 85.4 7.8 L97 18.3 L114 19.8 Q118 20.3 118 24.4 L118 31 Q118 34.4 114.6 34.4 L7 34.4 Q4 34.4 4 31 Z"
        fill={CORPO}
        stroke={BORDA}
        strokeWidth={1}
      />
      <Path
        d="M4.5 27.6 L117.5 27.6 L117.5 31 Q117.5 33.9 114.6 33.9 L7 33.9 Q4.5 33.9 4.5 31 Z"
        fill={SOMBRA}
      />
      <Path d="M84 9 L94.2 18.4 L71.6 18.4 L71.6 9 Z" fill="#262A33" />
      <Path d="M52.4 9 L68.4 9 L68.4 18.4 L41.4 18.4 Z" fill="#262A33" />
      <G stroke={BORDA} strokeWidth={0.8} fill="none">
        <Path d="M70 9 V32" />
        <Path d="M40.5 19.2 V32" />
        <Path d="M97.4 19 V31" />
      </G>
      <Rect x="61" y="21.3" width="5" height="1.4" rx="0.7" fill={BORDA} />
      <Rect x="89" y="21.3" width="5" height="1.4" rx="0.7" fill={BORDA} />
      <Rect
        x="114.6"
        y="21.4"
        width="3.2"
        height="3.8"
        rx="1.2"
        fill="#FFE27A"
        stroke="#C9B25A"
        strokeWidth={0.4}
      />
      <Rect x="4.2" y="21.6" width="2.8" height="3.8" rx="1" fill="#D7263D" />
      {[29, 95].map((cx) => (
        <G key={cx}>
          <Circle cx={cx} cy="33.4" r="7.4" fill="#1C1E23" />
          <Circle cx={cx} cy="33.4" r="3.4" fill="#C8CCD2" />
          <Circle cx={cx} cy="33.4" r="1.1" fill="#5A5F68" />
        </G>
      ))}
    </Svg>
  );
}
