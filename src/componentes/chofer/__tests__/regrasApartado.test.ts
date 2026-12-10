import type { ApartadoChofer } from "@/api/tipos";

import {
  comApartadoFechado,
  donosDosApartados,
  indiceEntreApartados,
} from "../assentos";
import {
  cartoes,
  chegou,
  fotoAtiva,
  podeLlegar,
  podeSeMonto,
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

  it("chegou: só depois do [Llegué], nunca pela distância (D-089)", () => {
    expect(chegou(ap("x", 10, { estado: "perto" }))).toBe(false);
    expect(chegou(ap("x", 400, { estado: "chegou" }))).toBe(true);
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

describe("[Llegué] (D-089)", () => {
  it("antes do toque, a ≤ llegue_max_m (padrão 250 m)", () => {
    expect(podeLlegar(ap("a", 250, { estado: "perto" }))).toBe(true);
    expect(podeLlegar(ap("a", 251, { estado: "perto" }))).toBe(false);
    expect(podeLlegar(ap("a", 120))).toBe(true);
    expect(podeLlegar(ap("a", 300, { estado: "perto" }), 400)).toBe(true);
  });
  it("depois do Llegué ou fechado, não", () => {
    expect(podeLlegar(ap("a", 10, { estado: "chegou" }))).toBe(false);
    expect(podeLlegar(ap("a", 10, { estado: "fechado" }))).toBe(false);
  });
  it("sem distância do ping: vale o pode_llegar do servidor", () => {
    expect(podeLlegar(ap("a", null, { pode_llegar: true }))).toBe(true);
    expect(podeLlegar(ap("a", null))).toBe(false);
  });
});

describe("fotoAtiva (D-081, PY-324)", () => {
  it("mostra o caminho com o apartado aberto, em qualquer estado ativo", () => {
    for (const estado of ["ativo", "perto", "chegou"] as const)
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

describe("[María se montó] (D-087, D-089)", () => {
  it("junto do [Llegué] e depois dele, até fechar", () => {
    expect(podeSeMonto(ap("a", 400, { estado: "perto" }))).toBe(false);
    expect(podeSeMonto(ap("a", 200, { estado: "perto" }))).toBe(true);
    expect(podeSeMonto(ap("a", 900, { estado: "chegou" }))).toBe(true);
    expect(podeSeMonto(ap("a", 50, { estado: "fechado" }))).toBe(false);
  });
});
