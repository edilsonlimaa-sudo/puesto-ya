import type { TrayectoPublico } from "@/api/tipos";

import {
  aplicarFusao,
  idsParaConferir,
  incluirLoDeSiempre,
  incluirSeguido,
  lerListaLoDeSiempre,
  lerListaSeguidos,
  type LoDeSiempre,
  MAX_SEGUIDOS,
  mesmoLoDeSiempre,
  precisaConferir,
  quitarLoDeSiempre,
  type RespostasPublico,
  type Seguido,
  tirarSeguido,
} from "../regrasTrayectos";

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// trayecto n: ponta_a "A<n>", ponta_b "B<n>"; sentido "b" vai para B<n>
function seguido(n: number, sentido: "a" | "b" = "b"): Seguido {
  return {
    trayecto_id: ID(n),
    sentido,
    ponta_origem: sentido === "b" ? `A${n}` : `B${n}`,
    ponta_destino: sentido === "b" ? `B${n}` : `A${n}`,
    pasa_por: null,
    desde: "2026-12-09T12:00:00Z",
  };
}

function lds(
  n: number,
  sentido: "a" | "b" = "b",
  lat = 9.7393,
  lng = -63.2026,
): LoDeSiempre {
  const { desde: _d, ...alvo } = seguido(n, sentido);
  return {
    ...alvo,
    lat,
    lng,
    esquina_nome: "Av. Orinoco con Av. Juncal",
    referencia: null,
  };
}

describe("seguidos (D-093, D-095)", () => {
  it(`até ${MAX_SEGUIDOS}; o sexto é recusado`, () => {
    let l: Seguido[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = incluirSeguido(l, seguido(i));
      expect(r.resultado).toBe("ok");
      l = r.lista;
    }
    const sexto = incluirSeguido(l, seguido(6));
    expect(sexto.resultado).toBe("limite");
    expect(sexto.lista).toHaveLength(5);
  });

  it("seguir de novo não duplica; o outro sentido é outro seguido", () => {
    const l = incluirSeguido([], seguido(1)).lista;
    const de_novo = incluirSeguido(l, seguido(1));
    expect(de_novo.resultado).toBe("ja_segue");
    expect(de_novo.lista).toHaveLength(1);
    expect(incluirSeguido(l, seguido(1, "a")).lista).toHaveLength(2);
  });

  it("deixar de seguir tira só aquele par", () => {
    const l = [seguido(1), seguido(1, "a"), seguido(2)];
    expect(tirarSeguido(l, { trayecto_id: ID(1), sentido: "b" })).toEqual([
      seguido(1, "a"),
      seguido(2),
    ]);
  });

  it("lê do disco só válidos, sem repetidos, no máximo 5", () => {
    expect(lerListaSeguidos(null)).toEqual([]);
    expect(
      lerListaSeguidos([
        {
          trayecto_id: "x",
          sentido: "a",
          ponta_origem: "A",
          ponta_destino: "B",
        },
        seguido(1),
        seguido(1),
        seguido(2),
        seguido(3),
        seguido(4),
        seguido(5),
        seguido(6),
      ]).map((x) => x.trayecto_id),
    ).toEqual([ID(1), ID(2), ID(3), ID(4), ID(5)]);
  });
});

describe("¿Lo de siempre? (trayecto + sentido + esquina)", () => {
  it("guarda as 2 mais recentes, a nova na frente", () => {
    let l: LoDeSiempre[] = [];
    l = incluirLoDeSiempre(l, lds(1));
    l = incluirLoDeSiempre(l, lds(2));
    l = incluirLoDeSiempre(l, lds(3));
    expect(l.map((x) => x.trayecto_id)).toEqual([ID(3), ID(2)]);
  });
  it("mesmo par na mesma esquina não se repete: sobe para a frente", () => {
    const l = incluirLoDeSiempre(
      [lds(2), lds(1)],
      lds(1, "b", 9.7394, -63.2027),
    );
    expect(l.map((x) => x.trayecto_id)).toEqual([ID(1), ID(2)]);
  });
  it("outro sentido ou outra esquina: diferentes", () => {
    expect(mesmoLoDeSiempre(lds(1), lds(1, "a"))).toBe(false);
    expect(mesmoLoDeSiempre(lds(1), lds(1, "b", 9.7493))).toBe(false);
  });
  it("Quitar tira só aquela", () => {
    expect(quitarLoDeSiempre([lds(2), lds(1)], lds(1))).toEqual([lds(2)]);
  });
  it("descarta os antigos só com a ponta (antes do R12)", () => {
    expect(
      lerListaLoDeSiempre([
        { ponta: "Centro", lat: 1, lng: 2 },
        { ...lds(1), lat: "x" },
        lds(2),
        lds(3),
        lds(4),
      ]),
    ).toEqual([lds(2), lds(3)]);
  });
});

describe("fusão (trayecto_publico sem sessão, arq §9.9)", () => {
  const canonico = (
    id: number,
    extra: Partial<TrayectoPublico> = {},
  ): TrayectoPublico => ({
    id: ID(id),
    ponta_a: `A${id}`,
    ponta_b: `B${id}`,
    pasa_por: "Av. Bolívar",
    unido_a: null,
    invertido: false,
    ...extra,
  });
  const mesmo = (a: Seguido, b: Seguido) =>
    a.trayecto_id === b.trayecto_id && a.sentido === b.sentido;

  it("unido_a: troca pelo canônico, com as pontas e o Pasa por dele", () => {
    const r: RespostasPublico = new Map([
      [ID(1), canonico(9, { unido_a: ID(9) })],
    ]);
    expect(aplicarFusao([seguido(1)], r, mesmo)).toEqual([
      {
        ...seguido(1),
        trayecto_id: ID(9),
        ponta_origem: "A9",
        ponta_destino: "B9",
        pasa_por: "Av. Bolívar",
      },
    ]);
  });

  it("invertido: o sentido vira (quem ia para B1 agora vai para A9)", () => {
    const r: RespostasPublico = new Map([
      [ID(1), canonico(9, { unido_a: ID(9), invertido: true })],
    ]);
    const [x] = aplicarFusao([seguido(1, "b")], r, mesmo);
    expect(x.sentido).toBe("a");
    expect(x.ponta_destino).toBe("A9");
    expect(x.ponta_origem).toBe("B9");
  });

  it("repetidos depois da troca se juntam; indisponível sai; falha fica como está", () => {
    const r: RespostasPublico = new Map<
      string,
      TrayectoPublico | "indisponivel" | undefined
    >([
      [ID(1), canonico(9, { unido_a: ID(9) })],
      [ID(9), canonico(9)],
      [ID(2), "indisponivel"],
      [ID(3), undefined],
    ]);
    const l = aplicarFusao(
      [seguido(1), seguido(9), seguido(2), seguido(3)],
      r,
      mesmo,
    );
    expect(l.map((x) => x.trayecto_id)).toEqual([ID(9), ID(3)]);
    expect(l[1]).toEqual(seguido(3));
  });

  it("vale também para o Lo de siempre (par + esquina)", () => {
    const r: RespostasPublico = new Map([
      [ID(1), canonico(9, { unido_a: ID(9), invertido: true })],
    ]);
    const l = aplicarFusao([lds(1, "a"), lds(9, "b")], r, mesmoLoDeSiempre);
    expect(l).toHaveLength(1);
    expect(l[0].trayecto_id).toBe(ID(9));
    expect(l[0].sentido).toBe("b");
  });

  it("ids sem repetir e uma vez por dia", () => {
    expect(
      idsParaConferir([seguido(1), seguido(1, "a")], [lds(1), lds(2)]),
    ).toEqual([ID(1), ID(2)]);
    const agora = Date.parse("2026-12-10T12:00:00Z");
    expect(precisaConferir(null, agora)).toBe(true);
    expect(precisaConferir("2026-12-10T00:00:00Z", agora)).toBe(false);
    expect(precisaConferir("2026-12-09T11:59:00Z", agora)).toBe(true);
    expect(precisaConferir("lixo", agora)).toBe(true);
    expect(precisaConferir("2026-12-11T00:00:00Z", agora)).toBe(true); // relógio voltou
  });
});
