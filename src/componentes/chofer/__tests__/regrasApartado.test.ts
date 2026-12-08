import type { ApartadoChofer } from "@/api/tipos";

import {
  comApartadoFechado,
  donosDosApartados,
  indiceEntreApartados,
} from "../assentos";
import {
  cartoes,
  chegou,
  emDestaque,
  fotoAtiva,
  modoCartao,
  podeAquiEstoy,
  podeSeMonto,
  temDicaNoEstaba,
} from "../regrasApartado";

const ap = (
  id: string,
  d: number | null,
  extra: Partial<ApartadoChofer> = {},
) =>
  ({
    id,
    nome: id,
    esquina_nome: null,
    referencia: null,
    puestos: 1,
    estado: "ativo",
    resultado: null,
    resposta_vencido: null,
    distancia_m: d,
    tolerancia_fim: null,
    seq: 1,
    ...extra,
  }) as ApartadoChofer;

describe("cartão Te espera", () => {
  it("do mais perto ao mais longe, com a distância do ping", () => {
    const l = cartoes([ap("Ana", 800), ap("María", 300), ap("Sem", null)], {
      Ana: 200,
    });
    expect(l.map((a) => a.id)).toEqual(["Ana", "María", "Sem"]);
    expect(l[0].distancia_m).toBe(200);
  });

  it("some o fechado e o que espera o Deshacer", () => {
    expect(
      cartoes(
        [ap("a", 1, { estado: "fechado" }), ap("b", 2), ap("c", 3)],
        {},
        "c",
      ).map((a) => a.id),
    ).toEqual(["b"]);
  });

  it("chegou: estado chegando em diante ou ≤ 150 m", () => {
    expect(chegou(ap("x", 151))).toBe(false);
    expect(chegou(ap("x", 150))).toBe(true);
    expect(chegou(ap("x", 400, { estado: "tolerancia" }))).toBe(true);
    expect(chegou(ap("x", null))).toBe(false);
  });
});

describe("assentos dos apartados", () => {
  const c = { livres: 1, ocupados: 1, apartados_n: 3 };

  it("fechar o apartado vira os N assentos em Ocupado", () => {
    expect(comApartadoFechado(c, 2)).toEqual({
      livres: 1,
      ocupados: 3,
      apartados_n: 1,
    });
    expect(comApartadoFechado(c, 9).apartados_n).toBe(0);
  });

  it("um dono por puesto, sem o pendente", () => {
    const l = [ap("María", 1, { puestos: 2 }), ap("Ana", 2)];
    expect(donosDosApartados(l, null).map((d) => d.nome)).toEqual([
      "María",
      "María",
      "Ana",
    ]);
    expect(donosDosApartados(l, "María").map((d) => d.nome)).toEqual(["Ana"]);
  });

  it("índice do assento entre os apartados", () => {
    const a = ["ocupado", "apartado", "livre", "apartado"] as const;
    expect(indiceEntreApartados([...a], 1)).toBe(0);
    expect(indiceEntreApartados([...a], 3)).toBe(1);
  });
});

describe("modo do cartão (A7)", () => {
  it("normal até a tolerância acabar", () => {
    expect(modoCartao(ap("m", 100, { estado: "tolerancia" }), {})).toBe(
      "normal",
    );
  });
  it("tolerância vencida: pergunta; depois do Espero, link No estaba", () => {
    const m = ap("m", 50, { estado: "tolerancia_vencida" });
    expect(modoCartao(m, {})).toBe("naoAparece");
    expect(modoCartao(m, { m: true })).toBe("esperando");
  });
  it("o que não aparece passa na frente do mais perto", () => {
    const l = [ap("a", 100), ap("m", 300, { estado: "tolerancia_vencida" })];
    expect(emDestaque(l, {}).map((a) => a.id)).toEqual(["m", "a"]);
    expect(emDestaque(l, { m: true }).map((a) => a.id)).toEqual(["a", "m"]);
  });
});

describe("[Aquí estoy] (D-077)", () => {
  it("só no embarque e a ≤ 150 m", () => {
    expect(podeAquiEstoy({ estado: "perto", distancia_m: 150 })).toBe(true);
    expect(podeAquiEstoy({ estado: "chegando", distancia_m: 40 })).toBe(true);
    expect(podeAquiEstoy({ estado: "tolerancia", distancia_m: 10 })).toBe(true);
    expect(podeAquiEstoy({ estado: "perto", distancia_m: 151 })).toBe(false);
    expect(podeAquiEstoy({ estado: "ativo", distancia_m: 100 })).toBe(false);
    expect(
      podeAquiEstoy({ estado: "tolerancia_vencida", distancia_m: 10 }),
    ).toBe(false);
    expect(podeAquiEstoy({ estado: "perto", distancia_m: null })).toBe(false);
  });
});

describe("fotoAtiva (D-081, PY-324)", () => {
  it("mostra o caminho com o apartado aberto, em qualquer estado ativo", () => {
    for (const estado of [
      "ativo",
      "perto",
      "chegando",
      "tolerancia",
      "tolerancia_vencida",
    ] as const)
      expect(fotoAtiva({ estado, foto: "u/v/perfil.jpg" })).toBe(
        "u/v/perfil.jpg",
      );
  });
  it("some quando o apartado fecha, mesmo com o caminho velho na tela", () => {
    expect(fotoAtiva({ estado: "fechado", foto: "u/v/perfil.jpg" })).toBeNull();
  });
  it("sem foto (ou servidor velho): null, a tela mostra a inicial", () => {
    expect(fotoAtiva({ estado: "ativo", foto: null })).toBeNull();
    expect(fotoAtiva({ estado: "ativo" })).toBeNull();
  });
});

describe("[María se montó] e a dica do No estaba (D-087)", () => {
  it("aparece a ≤ 150 m e em todo o minuto dela, até fechar", () => {
    expect(podeSeMonto(ap("a", 400))).toBe(false);
    expect(podeSeMonto(ap("a", 150))).toBe(true);
    expect(podeSeMonto(ap("a", null, { estado: "chegando" }))).toBe(true);
    expect(podeSeMonto(ap("a", 900, { estado: "tolerancia_vencida" }))).toBe(
      true,
    );
    expect(podeSeMonto(ap("a", 50, { estado: "fechado" }))).toBe(false);
  });
  it("a dica só com o minuto correndo", () => {
    expect(temDicaNoEstaba(ap("a", 100, { estado: "perto" }))).toBe(false);
    expect(temDicaNoEstaba(ap("a", 100, { estado: "chegando" }))).toBe(true);
    expect(temDicaNoEstaba(ap("a", 100, { estado: "tolerancia" }))).toBe(true);
    expect(
      temDicaNoEstaba(ap("a", 100, { estado: "tolerancia_vencida" })),
    ).toBe(false);
  });
});
