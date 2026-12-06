import { pasajero } from "@/textos/es/pasajero";

import {
  estadoBusca,
  estadoGrade,
  incluirLoDeSiempre,
  lerListaLoDeSiempre,
  type LoDeSiempre,
  mesmoLoDeSiempre,
  quitarLoDeSiempre,
  limparTexto,
  MAX_TEXTO,
  type EntradaGrade,
} from "../p1";

const AQUI = { lat: 9.7393, lng: -63.2026, precisaoM: 10 };
const base: EntradaGrade = {
  posicao: AQUI,
  online: true,
  pontas: undefined,
  falha: null,
};

describe("estadoGrade (P1)", () => {
  it("carrega enquanto o GPS lê ou a grade não chegou", () => {
    expect(estadoGrade({ ...base, posicao: "carregando" }).tipo).toBe(
      "carregando",
    );
    expect(estadoGrade(base).tipo).toBe("carregando");
  });

  it("sem posição → pede a localização", () => {
    expect(estadoGrade({ ...base, posicao: null }).tipo).toBe("semLocalizacao");
  });

  it("sem internet ganha de tudo, mesmo com grade velha", () => {
    expect(
      estadoGrade({
        ...base,
        online: false,
        pontas: [{ ponta: "Centro", carros: 3 }],
      }).tipo,
    ).toBe("semSinal");
  });

  it("falha sem grade anterior: sem sinal ou erro do servidor", () => {
    expect(estadoGrade({ ...base, falha: "semSinal" }).tipo).toBe("semSinal");
    expect(estadoGrade({ ...base, falha: "erro" }).tipo).toBe("erro");
  });

  it("falha numa atualização mantém a grade que já estava", () => {
    const e = estadoGrade({
      ...base,
      falha: "semSinal",
      pontas: [{ ponta: "UDO", carros: 5 }],
    });
    expect(e).toEqual({
      tipo: "comCarros",
      pontas: [{ ponta: "UDO", carros: 5 }],
    });
  });

  it("lista vazia → grade vazia (D-050)", () => {
    expect(estadoGrade({ ...base, pontas: [] }).tipo).toBe("vazia");
  });

  it("nunca mostra ponta com 0 carros e corta em 8", () => {
    const pontas = Array.from({ length: 10 }, (_, i) => ({
      ponta: `P${i}`,
      carros: 10 - i,
    }));
    pontas.push({ ponta: "Vazia", carros: 0 });
    const e = estadoGrade({ ...base, pontas });
    expect(e.tipo).toBe("comCarros");
    if (e.tipo === "comCarros") {
      expect(e.pontas).toHaveLength(8);
      expect(e.pontas.map((p) => p.ponta)).not.toContain("Vazia");
    }
  });
});

describe("limparTexto", () => {
  it("tira e junta espaços", () => {
    expect(limparTexto("  zona   industrial ")).toBe("zona industrial");
    expect(limparTexto("   ")).toBe("");
  });
  it(`corta em ${MAX_TEXTO}`, () => {
    expect(limparTexto("x".repeat(40))).toHaveLength(MAX_TEXTO);
  });
});

describe("estadoBusca", () => {
  it("campo vazio não mostra nada", () => {
    expect(estadoBusca({ texto: "  ", pontas: ["Centro"] }).tipo).toBe(
      "inativa",
    );
  });
  it("sem resposta ainda: só o [Buscar]", () => {
    expect(estadoBusca({ texto: "Juan", pontas: undefined })).toEqual({
      tipo: "soBuscar",
      texto: "Juan",
    });
  });
  it("resposta vazia: texto sem sugestão", () => {
    expect(estadoBusca({ texto: " Juanico ", pontas: [] })).toEqual({
      tipo: "semSugestao",
      texto: "Juanico",
    });
  });
  it("com sugestões", () => {
    expect(estadoBusca({ texto: "ce", pontas: ["Centro"] })).toEqual({
      tipo: "sugestoes",
      pontas: ["Centro"],
    });
  });
});

describe("textos da P1", () => {
  it("singular e plural de carros", () => {
    expect(pasajero.p1.carros(1)).toBe("1 carro");
    expect(pasajero.p1.carros(3)).toBe("3 carros");
  });
  it("botão de buscar com o texto", () => {
    expect(pasajero.p1.buscar("Juanico")).toBe('Buscar "Juanico"');
  });
});

describe("¿Lo de siempre? (PY-207)", () => {
  const item = (
    ponta: string,
    lat = 9.7393,
    lng = -63.2026,
    esquina_nome: string | null = "Av. Orinoco con Av. Juncal",
  ): LoDeSiempre => ({ ponta, lat, lng, esquina_nome, referencia: null });

  it("guarda as 2 mais recentes, a nova na frente", () => {
    let l: LoDeSiempre[] = [];
    l = incluirLoDeSiempre(l, item("Centro"));
    l = incluirLoDeSiempre(l, item("UDO"));
    l = incluirLoDeSiempre(l, item("Los Godos"));
    expect(l.map((x) => x.ponta)).toEqual(["Los Godos", "UDO"]);
  });
  it("a mesma combinação não se repete: sobe para a frente", () => {
    let l = [item("UDO"), item("Centro")];
    // mesma ponta (outra caixa e acento) a ~20 m: é a mesma
    l = incluirLoDeSiempre(l, item("céntro", 9.7394, -63.2027));
    expect(l.map((x) => x.ponta)).toEqual(["céntro", "UDO"]);
  });
  it("mesma ponta em outra esquina, ou outra ponta na mesma esquina: diferentes", () => {
    expect(
      mesmoLoDeSiempre(item("Centro"), item("Centro", 9.7493, -63.2026)),
    ).toBe(false);
    expect(mesmoLoDeSiempre(item("Centro"), item("UDO"))).toBe(false);
    const l = incluirLoDeSiempre(
      [item("Centro")],
      item("Centro", 9.7493, -63.2026),
    );
    expect(l).toHaveLength(2);
  });
  it("Quitar tira só aquela", () => {
    const l = quitarLoDeSiempre([item("UDO"), item("Centro")], item("centro"));
    expect(l.map((x) => x.ponta)).toEqual(["UDO"]);
  });
  it("lê do disco só itens válidos, no máximo 2", () => {
    expect(lerListaLoDeSiempre(null)).toEqual([]);
    expect(lerListaLoDeSiempre({})).toEqual([]);
    expect(
      lerListaLoDeSiempre([
        { ponta: "", lat: 1, lng: 1 },
        { ponta: "Centro", lat: "x", lng: 1 },
        { ponta: "UDO", lat: 1, lng: 2 },
        item("Centro"),
        item("Los Godos"),
      ]),
    ).toEqual([
      { ponta: "UDO", lat: 1, lng: 2, esquina_nome: null, referencia: null },
      item("Centro"),
    ]);
  });
  it("textos da spec", () => {
    expect(pasajero.p1.loDeSiempre).toBe("¿Lo de siempre?");
    expect(pasajero.p1.enEsquina("Av. Orinoco con Av. Juncal")).toBe(
      "en Av. Orinoco con Av. Juncal",
    );
    expect(pasajero.p1.quitar).toBe("Quitar");
  });
});
