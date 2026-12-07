// Frases faladas (PY-113; spec CH2): números por extenso, para o motor de voz do
// aparelho não ler "600 m" como "seiscientos eme" nem variar entre marcas.

const UNIDADES = [
  "cero",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
  "veintiuno",
  "veintidós",
  "veintitrés",
  "veinticuatro",
  "veinticinco",
  "veintiséis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
];
const DEZENAS = [
  "",
  "",
  "",
  "treinta",
  "cuarenta",
  "cincuenta",
  "sesenta",
  "setenta",
  "ochenta",
  "noventa",
];
const CENTENAS = [
  "",
  "ciento",
  "doscientos",
  "trescientos",
  "cuatrocientos",
  "quinientos",
  "seiscientos",
  "setecientos",
  "ochocientos",
  "novecientos",
];

function ate999(n: number): string {
  if (n < 30) return UNIDADES[n];
  if (n < 100) {
    const u = n % 10;
    return DEZENAS[Math.floor(n / 10)] + (u ? ` y ${UNIDADES[u]}` : "");
  }
  if (n === 100) return "cien";
  const resto = n % 100;
  return CENTENAS[Math.floor(n / 100)] + (resto ? ` ${ate999(resto)}` : "");
}

/** "uno" antes de substantivo vira "un": "veintiún mil", "un metro". */
const apocope = (s: string) =>
  s.replace(/veintiuno$/, "veintiún").replace(/(^|\s)uno$/, "$1un");

/** 0 a 999 999 por extenso, na forma que vem antes de um substantivo ("un", "veintiún"). */
export function porExtenso(n: number): string {
  const i = Math.max(0, Math.min(999_999, Math.round(n)));
  if (i < 1000) return apocope(ate999(i));
  const mil = Math.floor(i / 1000);
  const resto = i % 1000;
  const parteMil = mil === 1 ? "mil" : `${apocope(ate999(mil))} mil`;
  return resto ? `${parteMil} ${apocope(ate999(resto))}` : parteMil;
}

/**
 * Distância falada. Abaixo de 1 km, em metros como na tela (50 m): "seiscientos metros".
 * De 1 km em diante, em quilômetros de meio em meio (D-075): "un kilómetro",
 * "un kilómetro y medio", "tres kilómetros".
 */
export function distanciaFalada(m: number, passo = 50): string {
  const r = Math.max(passo, Math.round(m / passo) * passo);
  if (r < 1000) return `${porExtenso(r)} metros`;
  const meios = Math.max(2, Math.round(m / 500));
  const km = Math.floor(meios / 2);
  const medio = meios % 2 === 1 ? " y medio" : "";
  return `${porExtenso(km)} ${km === 1 ? "kilómetro" : "kilómetros"}${medio}`;
}
