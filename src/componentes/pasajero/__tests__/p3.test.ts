import type { CarroLista, Resposta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import {
  aplicarResposta,
  CARTAO_CINZA_MS,
  cartoes,
  comecouAVir,
  estadoLista,
  exibidos,
  falhaApartar,
  focoValido,
  idadeDados,
  inicioDosOutros,
  LISTA_VAZIA,
  marcadoresLista,
  nomeCarro,
  proximoVencimento,
  quadroP3,
  revisadoHa,
  ZOOM_MIN_FOCO,
  ZOOM_MIN_P3,
} from "../p3";

const carro = (
  id: string,
  distancia_m: number,
  livres = 2,
  direcao: CarroLista["direcao"] = "vem",
  perto = false,
): CarroLista => ({
  chofer_id: id,
  sessao_id: `s-${id}`,
  nome: "José",
  modelo: "Malibu",
  cor: "blanco",
  ponta_origem: "Zona Industrial",
  ponta_destino: "Centro",
  livres,
  distancia_m,
  lat: 9.74,
  lng: -63.2,
  direcao,
  perto,
});

const T0 = 1_000_000;

describe("aplicarResposta", () => {
  it("a primeira resposta vira a lista", () => {
    const l = aplicarResposta(
      LISTA_VAZIA,
      { carros: [carro("a", 420), carro("b", 600)], saidas: [] },
      T0,
    );
    expect(exibidos(l)).toEqual(["a", "b"]);
    expect(l.saindo).toEqual([]);
  });

  it("carro que sai com motivo vira cartão cinza de 5 s com os últimos dados", () => {
    const antes = aplicarResposta(
      LISTA_VAZIA,
      { carros: [carro("a", 420), carro("c", 850)], saidas: [] },
      T0,
    );
    const depois = aplicarResposta(
      antes,
      {
        carros: [carro("a", 400)],
        saidas: [{ chofer_id: "c", motivo: "lotou" }],
      },
      T0 + 10_000,
    );
    expect(exibidos(depois)).toEqual(["a"]);
    expect(depois.saindo).toEqual([
      { carro: carro("c", 850), motivo: "lotou", ate: T0 + 10_000 + 5_000 },
    ]);
    const vis = cartoes(depois, T0 + 12_000);
    expect(vis.map((c) => [c.tipo, c.carro.chofer_id])).toEqual([
      ["carro", "a"],
      ["saindo", "c"],
    ]);
    // passou dos 5 s: some
    expect(cartoes(depois, T0 + 10_000 + CARTAO_CINZA_MS)).toHaveLength(1);
  });

  it("os 5 motivos ganham cartão; outro código só some (D-055, D-075)", () => {
    const motivos = [
      "trocou_sentido",
      "sem_sinal",
      "lotou",
      "outro_pedido",
      "deixou_de_rodar",
    ] as const;
    for (const motivo of motivos) {
      expect(pasajero.p3.motivo[motivo]).toBeTruthy();
      const l = aplicarResposta(
        { carros: [carro("x", 500)], saindo: [] },
        { carros: [], saidas: [{ chofer_id: "x", motivo }] },
        T0,
      );
      expect(l.saindo).toHaveLength(1);
    }
    const suspenso = aplicarResposta(
      { carros: [carro("x", 500)], saindo: [] },
      { carros: [], saidas: [{ chofer_id: "x", motivo: "suspenso" as any }] },
      T0,
    );
    expect(suspenso).toEqual({ carros: [], saindo: [] });
    // ja_passou e chegando saíram com a D-075: um servidor velho que mande, o cartão só some
    for (const velho of ["ja_passou", "chegando"])
      expect(
        aplicarResposta(
          { carros: [carro("x", 500)], saindo: [] },
          { carros: [], saidas: [{ chofer_id: "x", motivo: velho as any }] },
          T0,
        ).saindo,
      ).toEqual([]);
  });

  it("carro que some sem motivo não vira cinza", () => {
    const l = aplicarResposta(
      { carros: [carro("x", 500)], saindo: [] },
      { carros: [], saidas: [] },
      T0,
    );
    expect(estadoLista(l)).toBe("vazia");
  });

  it("saída de quem nunca esteve na tela é ignorada", () => {
    const l = aplicarResposta(
      LISTA_VAZIA,
      { carros: [], saidas: [{ chofer_id: "z", motivo: "lotou" }] },
      T0,
    );
    expect(l.saindo).toEqual([]);
  });

  it("carro cinza que volta à lista deixa de ser cinza; não duplica a saída", () => {
    const cinza = {
      carros: [],
      saindo: [
        {
          carro: carro("c", 850),
          motivo: "sem_sinal" as const,
          ate: T0 + 5_000,
        },
      ],
    };
    const volta = aplicarResposta(
      cinza,
      { carros: [carro("c", 800)], saidas: [] },
      T0 + 1_000,
    );
    expect(volta.saindo).toEqual([]);
    expect(exibidos(volta)).toEqual(["c"]);

    const repetida = aplicarResposta(
      { carros: [carro("c", 850)], saindo: cinza.saindo },
      { carros: [], saidas: [{ chofer_id: "c", motivo: "lotou" }] },
      T0 + 1_000,
    );
    expect(repetida.saindo).toHaveLength(1);
    expect(repetida.saindo[0].motivo).toBe("sem_sinal");
  });

  it("corta em 8 carros (D-075)", () => {
    const l = aplicarResposta(
      LISTA_VAZIA,
      {
        carros: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => carro(`c${i}`, i * 100)),
        saidas: [],
      },
      T0,
    );
    expect(l.carros).toHaveLength(8);
  });
});

describe("ordem e grupos (D-075)", () => {
  const l = {
    carros: [
      carro("longeVem", 3500),
      carro("outra", 800, 2, "outra"),
      carro("parado", 400, 2, "parado"),
      carro("pertoVem", 1500),
      carro("chegando", 100, 2, "outra", true),
    ],
    saindo: [
      {
        carro: carro("cinza", 900, 2, "outra"),
        motivo: "lotou" as const,
        ate: T0 + 5_000,
      },
    ],
  };
  it("chegando, depois os que vêm, depois os outros, cada grupo por distância", () => {
    expect(cartoes(l, T0).map((c) => c.carro.chofer_id)).toEqual([
      "chegando",
      "pertoVem",
      "longeVem",
      "parado",
      "outra",
      "cinza",
    ]);
  });
  it('"Por ahora van en otra dirección" antes do primeiro outro, se veio alguém antes', () => {
    expect(inicioDosOutros(cartoes(l, T0))).toBe(3);
    const soOutros = {
      carros: [carro("a", 500, 2, "outra"), carro("b", 900, 2, "parado")],
      saindo: [],
    };
    expect(inicioDosOutros(cartoes(soOutros, T0))).toBe(-1);
    expect(
      inicioDosOutros(cartoes({ carros: [carro("a", 500)], saindo: [] }, T0)),
    ).toBe(-1);
  });
});

describe("comecouAVir", () => {
  const antes = {
    carros: [carro("a", 2000, 2, "outra"), carro("b", 900)],
    saindo: [],
  };
  it("na primeira lista da tela, nenhum", () => {
    expect(comecouAVir(null, antes)).toBeNull();
  });
  it("o carro que passou a vir (ou chegou já vindo), o mais perto", () => {
    const nova = {
      carros: [carro("a", 1500), carro("b", 800), carro("c", 1200)],
      saindo: [],
    };
    expect(comecouAVir(antes, nova)?.chofer_id).toBe("c");
    expect(
      comecouAVir(antes, {
        carros: [carro("a", 1500), carro("b", 800)],
        saindo: [],
      })?.chofer_id,
    ).toBe("a");
  });
  it("quem já vinha, quem está chegando ou vai para outro lado não dá faixa", () => {
    const nova = {
      carros: [
        carro("a", 120, 2, "vem", true),
        carro("b", 800),
        carro("d", 700, 2, "parado"),
      ],
      saindo: [],
    };
    expect(comecouAVir(antes, nova)).toBeNull();
  });
});

describe("proximoVencimento", () => {
  it("o cinza que vence primeiro; null sem cinza", () => {
    expect(proximoVencimento(LISTA_VAZIA, T0)).toBeNull();
    expect(
      proximoVencimento(
        {
          carros: [],
          saindo: [
            { carro: carro("a", 1), motivo: "lotou", ate: T0 + 3_000 },
            { carro: carro("b", 1), motivo: "lotou", ate: T0 + 1_000 },
          ],
        },
        T0,
      ),
    ).toBe(T0 + 1_000);
  });
});

describe("idadeDados", () => {
  it('só depois de 20 s, de 10 em 10: "Actualizado hace 40 s"', () => {
    expect(idadeDados(0, T0)).toBeNull();
    expect(idadeDados(T0, T0 + 20_000)).toBeNull();
    expect(idadeDados(T0, T0 + 21_000)).toBe(20);
    expect(idadeDados(T0, T0 + 44_000)).toBe(40);
    expect(pasajero.p3.actualizado(40)).toBe("Actualizado hace 40 s");
    expect(pasajero.p3.actualizado(120)).toBe("Actualizado hace 2 min");
  });
});

describe("revisadoHa", () => {
  it("de 5 em 5 s; null antes da primeira consulta", () => {
    expect(revisadoHa(0, T0)).toBeNull();
    expect(revisadoHa(T0, T0 + 3_000)).toBe(0);
    expect(revisadoHa(T0, T0 + 12_000)).toBe(10);
    expect(pasajero.p3.revisado(0)).toBe("Revisado ahora mismo");
    expect(pasajero.p3.revisado(10)).toBe("Revisado hace 10 s");
    expect(pasajero.p3.revisado(130)).toBe("Revisado hace 2 min");
  });
});

describe("estadoLista", () => {
  it("carregando sem dados; vazia; com carros", () => {
    expect(estadoLista(null)).toBe("carregando");
    expect(estadoLista(LISTA_VAZIA)).toBe("vazia");
    // só o cartão cinza: vazia (o cinza continua na tela até os 5 s)
    expect(
      estadoLista({
        carros: [],
        saindo: [{ carro: carro("c", 850), motivo: "lotou", ate: T0 + 5_000 }],
      }),
    ).toBe("vazia");
    expect(estadoLista({ carros: [carro("a", 1)], saindo: [] })).toBe(
      "comCarros",
    );
  });
});

describe("textos", () => {
  it("singular e plural", () => {
    expect(pasajero.p3.titulo("Centro")).toBe("Carros para CENTRO");
    expect(pasajero.p3.rodando(1)).toBe("1 rodando cerca de ti.");
    expect(pasajero.p3.rodando(4)).toBe("4 rodando cerca de ti.");
    expect(pasajero.p3.direcao.vem).toBe("Viene hacia ti");
    expect(pasajero.p3.direcao.outra).toBe("Va en otra dirección");
    expect(pasajero.p3.puestos(1)).toBe("1 puesto");
    expect(pasajero.p3.puestos(2)).toBe("2 puestos");
    expect(nomeCarro({ modelo: "Corsa", cor: "gris" })).toBe("Corsa gris");
  });
});

describe("falhaApartar", () => {
  const erro = (erro: string) =>
    ({ ok: false, agora: "", erro }) as unknown as Resposta<unknown>;
  it("mapeia os erros do apartar", () => {
    expect(
      falhaApartar({ ok: true, agora: "" } as Resposta<unknown>),
    ).toBeNull();
    expect(falhaApartar(erro("limite"))).toBe("limite");
    expect(falhaApartar(erro("indisponivel"))).toBe("indisponivel");
    expect(falhaApartar(erro("muito_perto"))).toBe("muitoPerto");
    expect(falhaApartar(erro("estado_mudou"))).toBe("estadoMudou");
    expect(falhaApartar(erro("invalido"))).toBe("erro");
  });
});

describe("mapa da P3", () => {
  const l = {
    carros: [carro("a", 420)],
    saindo: [
      { carro: carro("c", 850), motivo: "lotou" as const, ate: T0 + 5_000 },
    ],
  };
  it("Tú na esquina e os carros dos cartões com a distância; o que saiu, apagado", () => {
    const ms = marcadoresLista(
      { lat: 9.74, lng: -63.18 },
      cartoes(l, T0),
      "Tú",
      (m) => `${m} m`,
    );
    expect(ms).toEqual([
      {
        id: "a",
        coord: { lat: 9.74, lng: -63.2 },
        tipo: "carro",
        rotulo: "420 m",
      },
      {
        id: "c",
        coord: { lat: 9.74, lng: -63.2 },
        tipo: "carro",
        rotulo: "850 m",
        apagado: true,
      },
      {
        id: "tu",
        coord: { lat: 9.74, lng: -63.18 },
        tipo: "voce",
        rotulo: "Tú",
      },
    ]);
    expect(marcadoresLista(null, [], "Tú", String)).toEqual([]);
  });

  it("D-097: o que vai para outro lado ou está parado é secundário; o que chega não", () => {
    const lista = {
      ...LISTA_VAZIA,
      carros: [
        carro("vem", 300),
        carro("outra", 400, 2, "outra"),
        carro("parado", 500, 2, "parado"),
      ],
    };
    const ms = marcadoresLista(null, cartoes(lista, T0), "Tú", String);
    expect(ms.map((m) => [m.id, m.secundario ?? false])).toEqual([
      ["vem", false],
      ["outra", true],
      ["parado", true],
    ]);
    const chegando = carro("perto", 150, 2, "outra", true);
    expect(
      marcadoresLista(
        null,
        cartoes({ ...LISTA_VAZIA, carros: [chegando] }, T0),
        "Tú",
        String,
      )[0].secundario,
    ).toBeUndefined();
  });
  it("só os 3 primeiros cartões vão para o mapa, mais o Tú", () => {
    const quatro = {
      carros: [
        carro("a", 300),
        carro("b", 400),
        carro("c", 500),
        carro("d", 600),
      ],
      saindo: [],
    };
    const ms = marcadoresLista(
      { lat: 1, lng: 1 },
      cartoes(quatro, T0),
      "Tú",
      String,
    );
    expect(ms.map((m) => m.id)).toEqual(["a", "b", "c", "tu"]);
  });
});

describe("foco no cartão (D-100)", () => {
  const cinco = {
    carros: [
      carro("a", 300),
      carro("b", 400),
      carro("c", 500),
      carro("d", 600, 2, "outra"),
    ],
    saindo: [
      { carro: carro("x", 700), motivo: "lotou" as const, ate: T0 + 5_000 },
    ],
  };
  const cs = cartoes(cinco, T0);
  const esquina = { lat: 1, lng: 1 };

  it("o carro em foco entra no mapa mesmo fora dos 3 primeiros e é o único com rótulo", () => {
    const ms = marcadoresLista(esquina, cs, "Tú", (m) => `${m} m`, "d");
    expect(ms.map((m) => m.id)).toEqual(["a", "b", "c", "d", "tu"]);
    const d = ms.find((m) => m.id === "d")!;
    expect(d).toMatchObject({
      destaque: true,
      secundario: true,
      rotulo: "600 m",
    });
    expect(
      ms.filter((m) => m.tipo === "carro" && m.rotulo).map((m) => m.id),
    ).toEqual(["d"]);
    expect(ms.find((m) => m.id === "tu")!.rotulo).toBe("Tú");
  });

  it("sem foco, nada muda: 3 carros com rótulo e sem destaque", () => {
    const ms = marcadoresLista(esquina, cs, "Tú", String);
    expect(ms.map((m) => m.id)).toEqual(["a", "b", "c", "tu"]);
    expect(ms.some((m) => m.destaque)).toBe(false);
    expect(ms.filter((m) => m.rotulo).length).toBe(4);
  });

  it("carro em foco que virou cinza: fica no mapa apagado, sem destaque", () => {
    const ms = marcadoresLista(esquina, cs, "Tú", String, "x");
    const x = ms.find((m) => m.id === "x")!;
    expect(x.apagado).toBe(true);
    expect(x.destaque).toBeUndefined();
  });

  it("focoValido segue o chofer_id: some da lista → null; cartão cinza → saindo", () => {
    expect(focoValido(null, cs)).toBeNull();
    expect(focoValido("zzz", cs)).toBeNull();
    expect(focoValido("d", cs)).toEqual({ id: "d", saindo: false });
    expect(focoValido("x", cs)).toEqual({ id: "x", saindo: true });
    // a lista se reordena e o foco continua no mesmo carro
    const outra = cartoes(
      { ...cinco, carros: [...cinco.carros].reverse() },
      T0,
    );
    expect(focoValido("d", outra)).toEqual({ id: "d", saindo: false });
  });

  it("quadroP3: sem foco, os carros ativos; com foco, Tú + carro e zoom 12; saindo, parado", () => {
    const ms = marcadoresLista(esquina, cs, "Tú", String);
    expect(quadroP3(null, ms)).toEqual({
      ids: ["a", "b", "c", "tu"],
      marco: "",
      zoomMin: ZOOM_MIN_P3,
    });
    expect(quadroP3({ id: "d", saindo: false }, ms)).toEqual({
      ids: ["d", "tu"],
      marco: "foco:d",
      zoomMin: ZOOM_MIN_FOCO,
    });
    expect(quadroP3({ id: "x", saindo: true }, ms)).toBeNull();
  });
});
