// Todas as frases das telas (arq §9.7). Sem biblioteca de i18n: só espanhol.
// O servidor nunca manda frase; os avisos também se montam daqui.
// Um arquivo por dono, para as trilhas não se pisarem: es/comum.ts, es/pasajero.ts, es/chofer.ts.
// es/trayectos.ts: o que chofer e passageira dividem nos trayectos (R12).
import { avisos } from "./es/avisos";
import { chofer } from "./es/chofer";
import { confianca } from "./es/confianca";
import { c1, c2, c3, c4, c5, c6, c7, c8, geral } from "./es/comum";
import { pasajero } from "./es/pasajero";
import { trayectos } from "./es/trayectos";
import { verificacao } from "./es/verificacao";

export const t = {
  geral,
  c1,
  c2,
  c3,
  c4,
  c5,
  c6,
  c7,
  c8,
  pasajero,
  chofer,
  avisos,
  verificacao,
  confianca,
  trayectos,
};
