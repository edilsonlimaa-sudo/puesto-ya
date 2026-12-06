import type { CarroLista, Resposta } from "@/api/tipos";
import { pasajero } from "@/textos/es/pasajero";

import {
  aplicarResposta,
  CARTAO_CINZA_MS,
  cartoes,
  estadoLista,
  exibidos,
  falhaApartar,
  idadeDados,
  LISTA_VAZIA,
  marcadoresLista,
  nomeCarro,
  proximoVencimento,
  zoomLista,
} from "../p3";

const carro = (id: string, distancia_m: number, livres = 2): CarroLista => ({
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

  it("os 7 motivos ganham cartão; outro código só some (D-055)", () => {
    const motivos = [
      "trocou_sentido",
      "sem_sinal",
      "lotou",
      "ja_passou",
      "outro_pedido",
      "deixou_de_rodar",
      "chegando",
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

  it("corta em 5 carros", () => {
    const l = aplicarResposta(
      LISTA_VAZIA,
      {
        carros: [1, 2, 3, 4, 5, 6].map((i) => carro(`c${i}`, i * 100)),
        saidas: [],
      },
      T0,
    );
    expect(l.carros).toHaveLength(5);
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
    expect(pasajero.p3.titulo(1)).toBe("1 carro viene hacia ti");
    expect(pasajero.p3.titulo(3)).toBe("3 carros vienen hacia ti");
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
  it("zoom 14 quando algum carro passa de 650 m", () => {
    expect(zoomLista(cartoes(l, T0))).toBe(14);
    expect(
      zoomLista(cartoes({ carros: [carro("a", 600)], saindo: [] }, T0)),
    ).toBe(15);
    expect(zoomLista([])).toBe(15);
  });
});
