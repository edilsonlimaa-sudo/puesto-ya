// PY-353/PY-354: "Tus trayectos", "Rodando cerca", [Ver los N…], topo da P2 e o link.
import type { AlvoBusca, Sentido, TrayectoRodando } from "@/api/tipos";
import {
  incluirLoDeSiempre,
  type LoDeSiempre,
  type Seguido,
} from "@/local/regrasTrayectos";

import {
  filtrarTus,
  gruposVerLosN,
  MAX_CARTOES,
  MAX_TUS,
  montarRodandoCerca,
  montarTusTrayectos,
  sentidosDoLink,
  tocavel,
  trayectoDoAlvo,
} from "../p1";
import { topoP2 } from "../p2";

const id = (n: number) =>
  `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

function alvo(
  n: number,
  origem: string,
  destino: string,
  sentido: Sentido = "b",
  pasa_por: string | null = null,
): AlvoBusca {
  return {
    trayecto_id: id(n),
    sentido,
    ponta_origem: origem,
    ponta_destino: destino,
    pasa_por,
  };
}
const rod = (a: AlvoBusca, carros: number): TrayectoRodando => ({
  ...a,
  carros,
});
const seg = (a: AlvoBusca): Seguido => ({ ...a, desde: "2026-12-09" });
const lds = (
  a: AlvoBusca,
  esquina = "Av. Orinoco con Av. Juncal",
): LoDeSiempre => ({
  ...a,
  lat: 9.75,
  lng: -63.18,
  esquina_nome: esquina,
  referencia: null,
});

const ZI_CENTRO = alvo(1, "Zona Industrial", "Centro", "b", "Av. Bolívar");
const TIPURO_CENTRO = alvo(2, "Tipuro", "Centro");
const CENTRO_UDO = alvo(3, "Centro", "UDO");
const GUARITOS_CENTRO = alvo(4, "Los Guaritos", "centro");
const CENTRO_ZI = alvo(1, "Centro", "Zona Industrial", "a", "Av. Bolívar");

describe("montarTusTrayectos (spec P1, item 4)", () => {
  it("com carro primeiro (por carros), depois os sem carro; empate: seguidos antes", () => {
    const r = montarTusTrayectos({
      seguidos: [seg(CENTRO_UDO), seg(ZI_CENTRO)],
      loDeSiempre: [lds(TIPURO_CENTRO)],
      rodando: [rod(ZI_CENTRO, 3), rod(TIPURO_CENTRO, 3)],
    });
    expect(r.map((c) => [c.tipo, c.alvo.trayecto_id, c.carros])).toEqual([
      ["seguido", id(1), 3],
      ["lds", id(2), 3],
      ["seguido", id(3), 0],
    ]);
  });

  it(`até ${MAX_TUS} cartões no total`, () => {
    const r = montarTusTrayectos({
      seguidos: [1, 2, 3, 4, 5].map((n) => seg(alvo(n, "A", `B${n}`))),
      loDeSiempre: [lds(alvo(9, "X", "Y"))],
      rodando: [rod(alvo(9, "X", "Y"), 1)],
    });
    expect(r).toHaveLength(MAX_TUS);
    // o "Lo de siempre" com carro sobe; o 5º seguido (sem carro) fica só na C6
    expect(r[0].tipo).toBe("lds");
    expect(r.map((c) => c.alvo.trayecto_id)).not.toContain(id(4));
  });

  it("sem resposta do servidor: sem número (null) e a ordem guardada", () => {
    const r = montarTusTrayectos({
      seguidos: [seg(CENTRO_UDO)],
      loDeSiempre: [lds(ZI_CENTRO)],
      rodando: null,
    });
    expect(r.map((c) => c.carros)).toEqual([null, null]);
    expect(r.map((c) => c.tipo)).toEqual(["seguido", "lds"]);
  });

  it("o mesmo sentido do outro lado não conta (seguir é por trayecto e sentido)", () => {
    const r = montarTusTrayectos({
      seguidos: [seg(CENTRO_ZI)],
      loDeSiempre: [],
      rodando: [rod(ZI_CENTRO, 4)],
    });
    expect(r[0].carros).toBe(0);
  });

  it('"Lo de siempre" que também é seguido tem ☆ cheia', () => {
    const r = montarTusTrayectos({
      seguidos: [seg(ZI_CENTRO)],
      loDeSiempre: [lds(ZI_CENTRO), lds(TIPURO_CENTRO)],
      rodando: [],
    });
    expect(
      r
        .filter((c) => c.tipo === "lds")
        .map((c) => c.tipo === "lds" && c.seguido),
    ).toEqual([true, false]);
  });

  it("cinza (0 carros) não leva a lugar nenhum; sem contagem, leva", () => {
    expect(tocavel(0)).toBe(false);
    expect(tocavel(2)).toBe(true);
    expect(tocavel(null)).toBe(true);
  });

  it('o filtro vale também para "Tus trayectos" (pontas e Pasa por)', () => {
    const tus = montarTusTrayectos({
      seguidos: [seg(ZI_CENTRO), seg(CENTRO_UDO)],
      loDeSiempre: [],
      rodando: null,
    });
    expect(filtrarTus(tus, "bolivar").map((c) => c.alvo.trayecto_id)).toEqual([
      id(1),
    ]);
    expect(filtrarTus(tus, "")).toHaveLength(2);
  });
});

describe('"Lo de siempre" (spec P1; arq §9.6)', () => {
  it("as 2 mais recentes e diferentes, a nova na frente", () => {
    let l: LoDeSiempre[] = [];
    l = incluirLoDeSiempre(l, lds(ZI_CENTRO));
    l = incluirLoDeSiempre(l, lds(TIPURO_CENTRO));
    l = incluirLoDeSiempre(l, lds(ZI_CENTRO));
    expect(l.map((x) => x.trayecto_id)).toEqual([id(1), id(2)]);
    l = incluirLoDeSiempre(l, lds(CENTRO_UDO));
    expect(l.map((x) => x.trayecto_id)).toEqual([id(3), id(1)]);
  });

  it('aparece em "Tus trayectos" com a esquina guardada', () => {
    const r = montarTusTrayectos({
      seguidos: [],
      loDeSiempre: [lds(ZI_CENTRO)],
      rodando: [rod(ZI_CENTRO, 2)],
    });
    expect(r).toHaveLength(1);
    expect(r[0].tipo === "lds" && r[0].alvo.esquina_nome).toBe(
      "Av. Orinoco con Av. Juncal",
    );
  });
});

describe("montarRodandoCerca (spec P1, item 5)", () => {
  it("por carros; empate fica na ordem do servidor (o mais perto primeiro)", () => {
    const r = montarRodandoCerca(
      [rod(CENTRO_UDO, 1), rod(TIPURO_CENTRO, 2), rod(GUARITOS_CENTRO, 2)],
      [],
    );
    expect(r.map((x) => x.trayecto_id)).toEqual([id(2), id(4), id(3)]);
  });

  it('os que estão em "Tus trayectos" não se repetem', () => {
    const r = montarRodandoCerca(
      [rod(ZI_CENTRO, 3), rod(CENTRO_ZI, 2)],
      [ZI_CENTRO],
    );
    expect(r.map((x) => x.sentido)).toEqual(["a"]);
  });

  it(`até ${MAX_CARTOES}`, () => {
    const muitos = Array.from({ length: 12 }, (_, i) =>
      rod(alvo(i + 1, "A", `B${i}`), 12 - i),
    );
    expect(montarRodandoCerca(muitos, [])).toHaveLength(MAX_CARTOES);
  });
});

describe("[Ver los N trayectos que van a …] (D-094 item 4)", () => {
  const lista = [
    rod(ZI_CENTRO, 3),
    rod(TIPURO_CENTRO, 1),
    rod(GUARITOS_CENTRO, 2),
    rod(CENTRO_UDO, 5),
  ];

  it("só com o filtro ativo", () => {
    expect(gruposVerLosN(lista, "")).toEqual([]);
    expect(gruposVerLosN(lista, "   ")).toEqual([]);
  });

  it("2 ou mais para a mesma ponta (normalizada), do que tem mais carros", () => {
    const g = gruposVerLosN(lista, "centro");
    expect(g).toHaveLength(1);
    expect(g[0].destino).toBe("Centro");
    expect(g[0].alvos.map((x) => x.trayecto_id)).toEqual([id(1), id(4), id(2)]);
  });

  it("com mais de 3, os 3 com mais carros", () => {
    const g = gruposVerLosN(
      [...lista, rod(alvo(7, "Muelle", "Centro"), 9)],
      "centro",
    );
    expect(g[0].alvos.map((x) => x.carros)).toEqual([9, 3, 2]);
  });

  it("um só para a ponta: sem botão", () => {
    expect(gruposVerLosN([rod(ZI_CENTRO, 3), rod(CENTRO_UDO, 1)], "c")).toEqual(
      [],
    );
  });
});

describe("trayecto do alvo, link e topo da P2", () => {
  it("refaz as pontas na ordem do trayecto, nos dois sentidos", () => {
    expect(trayectoDoAlvo(ZI_CENTRO)).toEqual({
      id: id(1),
      ponta_a: "Zona Industrial",
      ponta_b: "Centro",
      pasa_por: "Av. Bolívar",
    });
    expect(trayectoDoAlvo(CENTRO_ZI)).toEqual(trayectoDoAlvo(ZI_CENTRO));
  });

  it("o link não leva sentido: oferece os dois, → ponta_b primeiro", () => {
    const [b, a] = sentidosDoLink(trayectoDoAlvo(ZI_CENTRO));
    expect([b.ponta_destino, a.ponta_destino]).toEqual([
      "Centro",
      "Zona Industrial",
    ]);
  });

  it("topo: → CENTRO · nome do trayecto, ou · N trayectos", () => {
    expect(topoP2([ZI_CENTRO])).toEqual({
      destino: "→ CENTRO",
      resto: "· Zona Industrial ⇄ Centro",
    });
    expect(topoP2([CENTRO_ZI])).toEqual({
      destino: "→ ZONA INDUSTRIAL",
      resto: "· Zona Industrial ⇄ Centro",
    });
    expect(topoP2([ZI_CENTRO, TIPURO_CENTRO, GUARITOS_CENTRO])).toEqual({
      destino: "→ CENTRO",
      resto: "· 3 trayectos",
    });
    expect(topoP2([])).toBeNull();
  });
});
