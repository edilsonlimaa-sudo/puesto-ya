import {
  fileiras,
  limitarDelta,
  listaAssentos,
  livresNaTela,
  movDoToque,
  movsDoDelta,
  reconciliar,
  somarMov,
} from "../assentos";

const c = { livres: 2, ocupados: 1, apartados_n: 1 };

describe("assentos", () => {
  it("lista ocupados, apartados e livres", () => {
    expect(listaAssentos(c)).toEqual(["ocupado", "apartado", "livre", "livre"]);
  });

  it("o toque pendente já aparece na tela", () => {
    expect(listaAssentos(c, 1)).toEqual([
      "ocupado",
      "ocupado",
      "apartado",
      "livre",
    ]);
    expect(livresNaTela(c, 1)).toBe(1);
    expect(listaAssentos(c, -1)).toEqual([
      "apartado",
      "livre",
      "livre",
      "livre",
    ]);
  });

  it("o delta não passa dos livres nem dos ocupados", () => {
    expect(limitarDelta(c, 5)).toBe(2);
    expect(limitarDelta(c, -5)).toBe(-1);
    expect(somarMov(c, 2, "montou")).toBe(2);
    expect(somarMov(c, -1, "baixou")).toBe(-1);
  });

  it("toque: Libre monta, Ocupado baixa, Apartado não é daqui", () => {
    expect(movDoToque("livre")).toBe("montou");
    expect(movDoToque("ocupado")).toBe("baixou");
    expect(movDoToque("apartado")).toBeNull();
  });

  it("montou e baixou se anulam: nada vai ao servidor", () => {
    expect(movsDoDelta(somarMov(c, 1, "baixou"))).toBeNull();
    expect(movsDoDelta(2)).toEqual({ mov: "montou", n: 2 });
    expect(movsDoDelta(-1)).toEqual({ mov: "baixou", n: 1 });
  });

  it("fileiras: Tú e o carona na frente, de 3 em 3 atrás", () => {
    expect(fileiras([1, 2, 3, 4])).toEqual([
      ["tu", null, 1],
      [2, 3, 4],
    ]);
    expect(fileiras([1, 2, 3, 4, 5, 6])).toEqual([
      ["tu", null, 1],
      [2, 3, 4],
      [5, 6],
    ]);
    expect(fileiras([])).toEqual([["tu", null, null]]);
  });
});

describe("reconciliar", () => {
  const c2 = { livres: 2, ocupados: 2, apartados_n: 0 };

  it("sem ordem anterior: a ordem padrão", () => {
    expect(reconciliar([], c2)).toEqual(listaAssentos(c2));
  });

  it("o assento tocado é o que muda", () => {
    const antes = reconciliar([], c2); // ocupado, ocupado, livre, livre
    const tocado = [...antes];
    tocado[3] = "ocupado"; // tocou o último Libre
    expect(reconciliar(tocado, c2, 1)).toEqual([
      "ocupado",
      "ocupado",
      "livre",
      "ocupado",
    ]);
    // o servidor confirma (delta zerado, contagem nova): nada pula de lugar
    expect(
      reconciliar(tocado, { livres: 1, ocupados: 3, apartados_n: 0 }),
    ).toEqual(["ocupado", "ocupado", "livre", "ocupado"]);
  });

  it("mudança de fora (notificação) troca o primeiro que sobra", () => {
    const ordem = ["livre", "ocupado", "livre", "ocupado"] as const;
    expect(
      reconciliar([...ordem], { livres: 1, ocupados: 3, apartados_n: 0 }),
    ).toEqual(["livre", "ocupado", "ocupado", "ocupado"]);
  });
});
