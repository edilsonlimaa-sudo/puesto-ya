import type { LetreiroRodando, Ruta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import {
  casaFiltro,
  estadoGrade,
  letreiroTexto,
  limparTexto,
  MAX_LETREIROS,
  MAX_TEXTO,
  normalizar,
  type EntradaGrade,
} from "../p1";

const AQUI = { lat: 9.7393, lng: -63.2026, precisaoM: 10 };
const base: EntradaGrade = {
  posicao: AQUI,
  online: true,
  letreiros: undefined,
  falha: null,
  filtro: "",
};

const ZI_CENTRO: LetreiroRodando = {
  origem: "Zona Industrial",
  destino: "Centro",
  carros: 2,
};
const VIBORAL: LetreiroRodando = {
  origem: "Viboral",
  destino: "Centro",
  carros: 1,
};
const CENTRO_ZI: LetreiroRodando = {
  origem: "Centro",
  destino: "Zona Industrial",
  carros: 1,
};
const TODOS = [VIBORAL, CENTRO_ZI, ZI_CENTRO];
const ruta = (a: string, b: string): Ruta => ({
  id: `${a}-${b}`,
  ponta_a: a,
  ponta_b: b,
  rodando: 0,
});
const JUANICO = ruta("Juanico", "Centro");
const RUTAS = [ruta("zona industrial", "CENTRO"), JUANICO];

describe("estadoGrade (P1)", () => {
  it("carrega enquanto o GPS lê ou a lista não chegou", () => {
    expect(estadoGrade({ ...base, posicao: "carregando" }).tipo).toBe(
      "carregando",
    );
    expect(estadoGrade(base).tipo).toBe("carregando");
  });

  it("sem posição → pede a localização", () => {
    expect(estadoGrade({ ...base, posicao: null }).tipo).toBe("semLocalizacao");
  });

  it("sem internet ganha de tudo, mesmo com lista velha", () => {
    expect(estadoGrade({ ...base, online: false, letreiros: TODOS }).tipo).toBe(
      "semSinal",
    );
  });

  it("falha sem lista anterior: sem sinal ou erro do servidor", () => {
    expect(estadoGrade({ ...base, falha: "semSinal" }).tipo).toBe("semSinal");
    expect(estadoGrade({ ...base, falha: "erro" }).tipo).toBe("erro");
  });

  it("falha numa atualização mantém a lista que já estava", () => {
    const e = estadoGrade({ ...base, falha: "semSinal", letreiros: TODOS });
    expect(e).toEqual({ tipo: "comCarros", letreiros: TODOS, semCarro: [] });
  });

  it("D-103: sem carro perto → vazia com o catálogo (sem rutas: vazia sem lista)", () => {
    expect(estadoGrade({ ...base, letreiros: [] })).toEqual({
      tipo: "vazia",
      semCarro: [],
    });
    expect(estadoGrade({ ...base, letreiros: [], rutas: RUTAS })).toEqual({
      tipo: "vazia",
      semCarro: RUTAS,
    });
  });

  it("D-103: sem carro perto, o texto filtra o catálogo", () => {
    expect(
      estadoGrade({ ...base, letreiros: [], rutas: RUTAS, filtro: "juan" }),
    ).toEqual({ tipo: "vazia", semCarro: [JUANICO] });
    expect(
      estadoGrade({ ...base, letreiros: [], rutas: RUTAS, filtro: "Boquerón" }),
    ).toEqual({ tipo: "semResultado", texto: "Boquerón", letreiros: [] });
  });

  it("D-103: com texto, as rutas sem carro perto vêm depois dos letreiros", () => {
    // Zona Industrial ⇄ Centro já roda perto: não se repete como "sem carro"
    expect(
      estadoGrade({
        ...base,
        letreiros: TODOS,
        rutas: RUTAS,
        filtro: "centro",
      }),
    ).toEqual({ tipo: "comCarros", letreiros: TODOS, semCarro: [JUANICO] });
    expect(
      estadoGrade({
        ...base,
        letreiros: TODOS,
        rutas: RUTAS,
        filtro: "juanico",
      }),
    ).toEqual({ tipo: "comCarros", letreiros: [], semCarro: [JUANICO] });
    // sem texto, só o que roda perto
    expect(estadoGrade({ ...base, letreiros: TODOS, rutas: RUTAS })).toEqual({
      tipo: "comCarros",
      letreiros: TODOS,
      semCarro: [],
    });
  });

  it(`nunca mostra letreiro com 0 carros e corta em ${MAX_LETREIROS}`, () => {
    const muitos = Array.from({ length: 25 }, (_, i) => ({
      origem: `O${i}`,
      destino: `D${i}`,
      carros: 1,
    }));
    muitos.unshift({ origem: "Vazio", destino: "Nada", carros: 0 });
    const e = estadoGrade({ ...base, letreiros: muitos });
    expect(e.tipo).toBe("comCarros");
    if (e.tipo === "comCarros") {
      expect(e.letreiros).toHaveLength(MAX_LETREIROS);
      expect(e.letreiros.map((l) => l.origem)).not.toContain("Vazio");
    }
  });

  it("D-101: o texto só filtra, na ordem do servidor", () => {
    expect(estadoGrade({ ...base, letreiros: TODOS, filtro: "indus" })).toEqual(
      { tipo: "comCarros", letreiros: [CENTRO_ZI, ZI_CENTRO], semCarro: [] },
    );
  });

  it("D-101: nada casa → semResultado com o texto limpo e os letreiros de perto", () => {
    expect(
      estadoGrade({ ...base, letreiros: TODOS, filtro: "  Juanico " }),
    ).toEqual({ tipo: "semResultado", texto: "Juanico", letreiros: TODOS });
  });
});

describe("casaFiltro (D-101)", () => {
  it("campo vazio casa com tudo", () => {
    expect(casaFiltro(ZI_CENTRO, "")).toBe(true);
    expect(casaFiltro(ZI_CENTRO, "   ")).toBe(true);
  });
  it("início de qualquer palavra das duas pontas", () => {
    expect(casaFiltro(ZI_CENTRO, "zona")).toBe(true);
    expect(casaFiltro(ZI_CENTRO, "Indus")).toBe(true);
    expect(casaFiltro(ZI_CENTRO, "cen")).toBe(true);
    expect(casaFiltro(ZI_CENTRO, "zona ind")).toBe(true);
  });
  it("meio de palavra não casa", () => {
    expect(casaFiltro(ZI_CENTRO, "tro")).toBe(false);
    expect(casaFiltro(VIBORAL, "zona")).toBe(false);
  });
  it("sem acento nem maiúscula, nos dois lados", () => {
    expect(
      casaFiltro(
        { origem: "Maturín", destino: "Tipuro", carros: 1 },
        "MATURIN",
      ),
    ).toBe(true);
    expect(casaFiltro(ZI_CENTRO, "céntro")).toBe(true);
  });
});

describe("textos limpos", () => {
  it("limparTexto tira e junta espaços", () => {
    expect(limparTexto("  zona   industrial ")).toBe("zona industrial");
    expect(limparTexto("   ")).toBe("");
  });
  it(`limparTexto corta em ${MAX_TEXTO}`, () => {
    expect(limparTexto("x".repeat(40))).toHaveLength(MAX_TEXTO);
  });
  it("normalizar tira acento, maiúscula e espaço sobrando", () => {
    expect(normalizar("  Maturín   Centro ")).toBe("maturin centro");
  });
});

describe("letreiroTexto (D-101)", () => {
  it("origem → destino em maiúsculas", () => {
    expect(letreiroTexto("Zona Industrial", "Centro")).toBe(
      "ZONA INDUSTRIAL → CENTRO",
    );
  });
  it("busca antiga, sem origem: só o destino", () => {
    expect(letreiroTexto(null, "Centro")).toBe("CENTRO");
    expect(letreiroTexto(undefined, "Centro")).toBe("CENTRO");
  });
});

describe("textos da P1", () => {
  it("singular e plural de carros", () => {
    expect(pasajero.p1.carros(1)).toBe("1 carro");
    expect(pasajero.p1.carros(3)).toBe("3 carros");
  });
  it("filtro sem resultado e leitura do letreiro", () => {
    expect(pasajero.p1.semResultado("Juanico")).toBe(
      "Ninguna ruta dice «Juanico».",
    );
    expect(pasajero.p1.vazia).toBe("Ahora no hay carros cerca.");
    expect(pasajero.p1.voyA("Centro")).toBe("Voy a Centro");
    expect(pasajero.p1.letreroAcessivel("Viboral", "Centro", "1 carro")).toBe(
      "De Viboral a Centro, 1 carro",
    );
  });
});
