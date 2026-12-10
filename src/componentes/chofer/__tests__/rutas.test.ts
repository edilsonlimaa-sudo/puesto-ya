// D-103: início do chofer por ruta
import type { EstadoAtual, Ruta } from "@/api/tipos";
import { t } from "@/textos/es";

import {
  casaRuta,
  estadoRutas,
  linhasEsperando,
  pontaDaBusca,
  rutaInicial,
} from "../rutas";

const r = (a: string, b: string, rodando = 0): Ruta => ({
  id: `${a}-${b}`,
  ponta_a: a,
  ponta_b: b,
  rodando,
});
const TODAS = [
  r("Zona Industrial", "Centro", 2),
  r("Los Guaritos", "Centro", 1),
  r("Tipuro", "Centro"),
];

describe("casaRuta", () => {
  it("casa o começo de qualquer palavra de qualquer ponta, sem acento", () => {
    expect(casaRuta(TODAS[0], "indus")).toBe(true);
    expect(casaRuta(TODAS[0], "CENT")).toBe(true);
    expect(casaRuta(TODAS[1], "guaritos")).toBe(true);
    expect(casaRuta(r("Tipuro", "Maturín"), "maturin")).toBe(true);
    expect(casaRuta(TODAS[0], "ustrial")).toBe(false);
  });
  it("texto vazio casa tudo", () => {
    expect(casaRuta(TODAS[2], "  ")).toBe(true);
  });
});

describe("estadoRutas", () => {
  it("sem resposta: carregando; com falha: erro", () => {
    expect(estadoRutas({ rutas: undefined, falha: null, filtro: "" })).toEqual({
      tipo: "carregando",
    });
    expect(
      estadoRutas({ rutas: undefined, falha: "semSinal", filtro: "" }),
    ).toEqual({ tipo: "erro", semSinal: true });
  });
  it("lista vazia: convida a agregar (mesmo com texto)", () => {
    expect(estadoRutas({ rutas: [], falha: null, filtro: "x" })).toEqual({
      tipo: "vazia",
    });
  });
  it("a busca filtra, mantendo a ordem do servidor", () => {
    expect(
      estadoRutas({ rutas: TODAS, falha: null, filtro: "centro" }),
    ).toEqual({ tipo: "comRutas", rutas: TODAS });
    expect(estadoRutas({ rutas: TODAS, falha: null, filtro: "tip" })).toEqual({
      tipo: "comRutas",
      rutas: [TODAS[2]],
    });
  });
  it("nada casa: semResultado com todas de perto (sem beco)", () => {
    expect(
      estadoRutas({ rutas: TODAS, falha: null, filtro: "  Juanico " }),
    ).toEqual({ tipo: "semResultado", texto: "Juanico", rutas: TODAS });
  });
  it("com dados velhos, uma falha nova não apaga a lista", () => {
    expect(estadoRutas({ rutas: TODAS, falha: "erro", filtro: "" }).tipo).toBe(
      "comRutas",
    );
  });
});

describe("rutaInicial", () => {
  it("Volta: a última saída vira a ruta escolhida", () => {
    const e = {
      sessao: { ponta_a: "Zona Industrial", ponta_b: "Centro", sentido: "a" },
    } as unknown as EstadoAtual;
    expect(rutaInicial(e)).toEqual({
      pontaA: "Zona Industrial",
      pontaB: "Centro",
    });
  });
  it("primeira vez: sem ruta (abre na lista)", () => {
    expect(rutaInicial({ sessao: null } as unknown as EstadoAtual)).toBeNull();
  });
});

describe("pontaDaBusca e textos", () => {
  it("o texto buscado vira a primeira ponta, limpo e com até 30", () => {
    expect(pontaDaBusca("  Juanico   Viejo ")).toBe("Juanico Viejo");
    expect(pontaDaBusca("x".repeat(40))).toHaveLength(30);
  });
  it("contagem de choferes rodando", () => {
    const tx = t.chofer.ch1;
    expect(tx.rodando(0)).toBe("Nadie rodando ahora");
    expect(tx.rodando(1)).toBe("1 chofer rodando");
    expect(tx.rodando(3)).toBe("3 choferes rodando");
  });
});

describe("linhasEsperando (fase 2)", () => {
  it("só os sentidos com gente, o maior primeiro", () => {
    expect(
      linhasEsperando({
        ponta_a: "Juanico",
        ponta_b: "Centro",
        esperando_a: 1,
        esperando_b: 3,
      }),
    ).toEqual([
      { n: 3, hacia: "Centro" },
      { n: 1, hacia: "Juanico" },
    ]);
    expect(linhasEsperando({ ponta_a: "A", ponta_b: "B" })).toEqual([]);
    expect(t.chofer.ch1.esperando(1, "Centro")).toBe(
      "1 esperando hacia Centro",
    );
  });
});
