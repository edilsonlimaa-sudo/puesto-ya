// Posição simulada do chofer (PY-304, só AMBIENTE=local). Lógica pura: a posição
// é função do relógio, então matar e reabrir o app continua do mesmo ponto.
// O carro anda a VELOCIDADE_SIM_KMH ao longo do traço, indo e voltando.

export type Ponto = [lat: number, lng: number];

export interface Linha {
  id: string;
  nome: string;
  pontos: Ponto[];
}

/** O que fica salvo: qual traço, desde quando e, se parado, desde quando. */
export interface Simulacao {
  linha: string;
  inicioMs: number;
  pausadoEm: number | null;
}

export interface PosicaoSimulada {
  lat: number;
  lng: number;
  velKmh: number;
}

export const VELOCIDADE_SIM_KMH = 30;
const RAIO_TERRA_M = 6_371_000;

export function distanciaM([lat1, lng1]: Ponto, [lat2, lng2]: Ponto): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_M * Math.asin(Math.sqrt(h));
}

export function comprimentoM(pontos: Ponto[]): number {
  let total = 0;
  for (let i = 1; i < pontos.length; i++) {
    total += distanciaM(pontos[i - 1], pontos[i]);
  }
  return total;
}

/** Ponto a `metros` do início do traço (preso entre o primeiro e o último). */
export function pontoAoLongo(pontos: Ponto[], metros: number): Ponto {
  if (pontos.length === 0) throw new Error("traço vazio");
  let resto = Math.max(0, metros);
  for (let i = 1; i < pontos.length; i++) {
    const trecho = distanciaM(pontos[i - 1], pontos[i]);
    if (resto <= trecho) {
      const f = trecho === 0 ? 0 : resto / trecho;
      const [a, b] = [pontos[i - 1], pontos[i]];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    resto -= trecho;
  }
  return pontos[pontos.length - 1];
}

export function posicaoSimulada(
  linha: Linha,
  sim: Simulacao,
  agoraMs: number,
  velKmh: number = VELOCIDADE_SIM_KMH,
): PosicaoSimulada {
  const total = comprimentoM(linha.pontos);
  const decorridoS =
    Math.max(0, (sim.pausadoEm ?? agoraMs) - sim.inicioMs) / 1000;
  const percorrido = (decorridoS * velKmh) / 3.6;
  const ciclo = 2 * total;
  const noCiclo = ciclo === 0 ? 0 : percorrido % ciclo;
  const metros = noCiclo <= total ? noCiclo : ciclo - noCiclo;
  const [lat, lng] = pontoAoLongo(linha.pontos, metros);
  return { lat, lng, velKmh: sim.pausadoEm === null ? velKmh : 0 };
}

export function iniciarSimulacao(linha: string, agoraMs: number): Simulacao {
  return { linha, inicioMs: agoraMs, pausadoEm: null };
}

/** Para o carro onde está (para testar a trava do letreiro). */
export function pausar(sim: Simulacao, agoraMs: number): Simulacao {
  return sim.pausadoEm === null ? { ...sim, pausadoEm: agoraMs } : sim;
}

/** Volta a andar do mesmo ponto: o tempo parado não conta. */
export function retomar(sim: Simulacao, agoraMs: number): Simulacao {
  if (sim.pausadoEm === null) return sim;
  return {
    ...sim,
    inicioMs: sim.inicioMs + (agoraMs - sim.pausadoEm),
    pausadoEm: null,
  };
}
