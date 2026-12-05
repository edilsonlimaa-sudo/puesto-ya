import { LINHAS_SIMULADAS } from "../linhasSimuladas";
import {
  comprimentoM,
  distanciaM,
  iniciarSimulacao,
  type Linha,
  pausar,
  pontoAoLongo,
  posicaoSimulada,
  retomar,
} from "../simulacao";

// ~1,11 km por 0,01° de latitude
const RETA: Linha = {
  id: "reta",
  nome: "Reta",
  pontos: [
    [9.74, -63.18],
    [9.75, -63.18],
  ],
};
const T0 = 1_000_000;
const MIN = 60_000;

describe("simulação da posição do chofer (PY-304)", () => {
  test("distância de 0,01° de latitude ≈ 1112 m", () => {
    expect(distanciaM([9.74, -63.18], [9.75, -63.18])).toBeCloseTo(1112, -1);
  });

  test("pontoAoLongo prende entre o início e o fim", () => {
    expect(pontoAoLongo(RETA.pontos, -5)).toEqual([9.74, -63.18]);
    expect(pontoAoLongo(RETA.pontos, 99_999)).toEqual([9.75, -63.18]);
    expect(
      pontoAoLongo(RETA.pontos, comprimentoM(RETA.pontos) / 2)[0],
    ).toBeCloseTo(9.745, 6);
  });

  test("anda a 30 km/h: 1 min ≈ 500 m", () => {
    const sim = iniciarSimulacao("reta", T0);
    const p = posicaoSimulada(RETA, sim, T0 + MIN);
    expect(distanciaM(RETA.pontos[0], [p.lat, p.lng])).toBeCloseTo(500, -1);
    expect(p.velKmh).toBe(30);
  });

  test("chega no fim e volta pelo mesmo traço", () => {
    const sim = iniciarSimulacao("reta", T0);
    const total = comprimentoM(RETA.pontos);
    const ida = (total / (30 / 3.6)) * 1000; // ms até o fim
    const p = posicaoSimulada(RETA, sim, T0 + ida + MIN);
    expect(distanciaM(RETA.pontos[1], [p.lat, p.lng])).toBeCloseTo(500, -1);
  });

  test("parado fica no mesmo ponto com velocidade 0 e retoma de onde parou", () => {
    const sim = pausar(iniciarSimulacao("reta", T0), T0 + MIN);
    const parado = posicaoSimulada(RETA, sim, T0 + 10 * MIN);
    expect(parado.velKmh).toBe(0);
    expect(parado.lat).toBeCloseTo(posicaoSimulada(RETA, sim, T0 + MIN).lat, 9);

    const andando = retomar(sim, T0 + 10 * MIN);
    expect(andando.pausadoEm).toBeNull();
    // o tempo parado não conta: 1 min depois de retomar = 2 min de caminho
    const p = posicaoSimulada(RETA, andando, T0 + 11 * MIN);
    expect(distanciaM(RETA.pontos[0], [p.lat, p.lng])).toBeCloseTo(1000, -1);
  });

  test("os traços de teste ficam em Maturín", () => {
    expect(LINHAS_SIMULADAS.length).toBeGreaterThan(0);
    for (const l of LINHAS_SIMULADAS) {
      expect(l.pontos.length).toBeGreaterThan(1);
      for (const [lat, lng] of l.pontos) {
        expect(lat).toBeGreaterThan(9.6);
        expect(lat).toBeLessThan(9.9);
        expect(lng).toBeGreaterThan(-63.35);
        expect(lng).toBeLessThan(-63.0);
      }
    }
  });
});
