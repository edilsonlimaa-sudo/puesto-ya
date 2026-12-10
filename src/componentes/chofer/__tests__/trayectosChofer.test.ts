import {
  consumirFalhaCH1a,
  consumirTrayectoNovo,
  avisarTrayectoNovo,
  devolverFalhaCH1a,
  falhaEhDaCH1a,
} from "../fluxoTrayecto";
import {
  emMovimento,
  erroLocalCH1a,
  outrosTrayectos,
  podeSeguirCH1a,
  toqueEtiqueta,
  visiveis,
} from "../trayectosChofer";

describe("CH1a: erros sem rede", () => {
  it("ponta de 31 letras é comprida; 30 passa", () => {
    expect(erroLocalCH1a("a".repeat(31), "Centro", "")).toEqual({
      tipo: "longa",
      campo: "ponta_a",
    });
    expect(erroLocalCH1a("a".repeat(30), "Centro", "")).toBeNull();
    expect(erroLocalCH1a("Centro", "b".repeat(31), "")).toEqual({
      tipo: "longa",
      campo: "ponta_b",
    });
  });

  it("'Pasa por' até 60", () => {
    expect(erroLocalCH1a("A", "B", "x".repeat(60))).toBeNull();
    expect(erroLocalCH1a("A", "B", "x".repeat(61))).toEqual({
      tipo: "longa",
      campo: "pasa_por",
    });
  });

  it("pontas iguais sem acento nem maiúscula", () => {
    expect(erroLocalCH1a("Maturín ", "maturin", "")).toEqual({
      tipo: "iguais",
    });
    expect(erroLocalCH1a("Centro", "", "")).toBeNull();
  });

  it("[Seguir] só com as duas pontas e nada errado", () => {
    expect(podeSeguirCH1a("Centro", "", "")).toBe(false);
    expect(podeSeguirCH1a(" ", "Tipuro", "")).toBe(false);
    expect(podeSeguirCH1a("Centro", "centro", "")).toBe(false);
    expect(podeSeguirCH1a("Zona Industrial", "Centro", "")).toBe(true);
  });
});

describe("carro andando", () => {
  it("5 km/h ou mais é andando; sem velocidade não se sabe", () => {
    expect(emMovimento(5)).toBe(true);
    expect(emMovimento(4.9)).toBe(false);
    expect(emMovimento(0)).toBe(false);
    expect(emMovimento(null)).toBeNull();
    expect(emMovimento(8, 10)).toBe(false);
  });
});

describe("CH3: toque na etiqueta", () => {
  const base = { andando: false, apartados: [], nTrayectos: 2 };

  it("andando: a troca fica desligada", () => {
    expect(toqueEtiqueta({ ...base, andando: true })).toEqual({
      tipo: "andando",
    });
  });

  it("com alguém esperando: termina o puesto antes", () => {
    expect(toqueEtiqueta({ ...base, apartados: [{ nome: "María" }] })).toEqual({
      tipo: "comApartado",
      nome: "María",
    });
  });

  it("com um trayecto só", () => {
    expect(toqueEtiqueta({ ...base, nTrayectos: 1 })).toEqual({
      tipo: "soUm",
    });
  });

  it("parado, sem ninguém e com outro trayecto: a folha", () => {
    expect(toqueEtiqueta(base)).toEqual({ tipo: "folha" });
    // velocidade desconhecida (web sem simulação): deixa tentar, o servidor decide
    expect(toqueEtiqueta({ ...base, andando: null })).toEqual({
      tipo: "folha",
    });
  });

  it("a folha não mostra o atual nem os ocultos", () => {
    const lista = [
      { id: "a", oculto: false },
      { id: "b", oculto: true },
      { id: "c", oculto: false },
    ];
    expect(outrosTrayectos(lista, "a").map((x) => x.id)).toEqual(["c"]);
    expect(visiveis(lista).map((x) => x.id)).toEqual(["a", "c"]);
  });
});

describe("recados entre as telas", () => {
  it("o trayecto novo é lido uma vez só", () => {
    avisarTrayectoNovo("x");
    expect(consumirTrayectoNovo()).toBe("x");
    expect(consumirTrayectoNovo()).toBeNull();
  });

  it("a recusa de texto volta à CH1a uma vez só", () => {
    devolverFalhaCH1a({ tipo: "texto_bloqueado", campo: "ponta_a" });
    expect(consumirFalhaCH1a()).toEqual({
      tipo: "texto_bloqueado",
      campo: "ponta_a",
    });
    expect(consumirFalhaCH1a()).toBeNull();
  });

  it("texto, posição e carro andando são da CH1a; limites ficam na CH1b", () => {
    expect(falhaEhDaCH1a({ tipo: "texto_bloqueado", campo: null })).toBe(true);
    expect(falhaEhDaCH1a({ tipo: "iguais" })).toBe(true);
    expect(falhaEhDaCH1a({ tipo: "em_movimento" })).toBe(true);
    expect(falhaEhDaCH1a({ tipo: "limite_dia" })).toBe(false);
    expect(falhaEhDaCH1a({ tipo: "limite_trayectos" })).toBe(false);
  });
});
