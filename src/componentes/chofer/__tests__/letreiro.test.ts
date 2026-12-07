import type { EstadoAtual, RespostaErro, SessaoEstado } from "@/api/tipos";

import {
  errosLocais,
  faltaPassoEssencial,
  falhaDoServidor,
  letreiroInicial,
  limitarLivres,
  linhaCarro,
  normalizarPonta,
  podeSair,
  sugestoesVisiveis,
  tamanhoPonta,
} from "../letreiro";

const carro = { modelo: "Malibu", cor: "blanco", placa: "AB123CD", puestos: 4 };

function estado(sessao: Partial<SessaoEstado> | null): EstadoAtual {
  return {
    usuario: {
      id: "u",
      telefone: "+584145552001",
      nome: "José",
      papel: "chofer",
      suspenso: false,
    },
    cadastro: "completo",
    carro,
    sessao: sessao as SessaoEstado | null,
    pedido: null,
    apartado: null,
    busca: null,
    apartados: [],
    identidade: {
      nombres: "María José",
      apellidos: "Pérez",
      cedula: "V-••••5678",
      tem_foto: true,
      foto: null,
    },
    verificacao: {
      estado: "aprobada",
      obrigatoria: true,
      conta: null,
      carro: null,
      perfil: null,
      carro_pendente: null,
    },
  };
}

const erro = (e: Partial<RespostaErro> & Record<string, unknown>) =>
  ({ ok: false, agora: "", erro: "invalido", ...e }) as RespostaErro;

describe("letreiroInicial", () => {
  it("primeira vez: campos vazios, carro vazio", () => {
    expect(letreiroInicial(estado(null))).toEqual({
      pontaA: "",
      pontaB: "",
      sentido: "b",
      livres: 4,
    });
  });

  it("volta: último letreiro e sentido", () => {
    const l = letreiroInicial(
      estado({
        estado: "fora",
        ponta_a: "Zona Industrial",
        ponta_b: "Centro",
        sentido: "a",
        livres: 1,
      }),
    );
    expect(l).toEqual({
      pontaA: "Zona Industrial",
      pontaB: "Centro",
      sentido: "a",
      livres: 4,
    });
  });
});

describe("errosLocais e podeSair", () => {
  it("normaliza como o servidor", () => {
    expect(normalizarPonta("  Zona   Indústrial ")).toBe("zona industrial");
  });

  it("pontas iguais (sem acento, maiúsculas, espaços) marcam a segunda", () => {
    const l = { pontaA: "Centro", pontaB: " CÉNTRO " };
    expect(errosLocais(l)).toEqual({ b: "iguais" });
    expect(podeSair(l, errosLocais(l))).toBe(false);
  });

  it("mais de 30 caracteres", () => {
    const l = { pontaA: "x".repeat(31), pontaB: "Centro" };
    expect(errosLocais(l)).toEqual({ a: "longa" });
    expect(errosLocais({ pontaA: "x".repeat(30), pontaB: "y" })).toEqual({});
  });

  it("precisa das duas pontas", () => {
    expect(podeSair({ pontaA: "Centro", pontaB: " " }, {})).toBe(false);
    expect(podeSair({ pontaA: "", pontaB: "" }, {})).toBe(false);
    expect(podeSair({ pontaA: "Centro", pontaB: "Los Guaritos" }, {})).toBe(
      true,
    );
  });

  it("vazias não são iguais", () => {
    expect(errosLocais({ pontaA: "", pontaB: "" })).toEqual({});
  });
});

it("limitarLivres fica entre 0 e os puestos do carro", () => {
  expect(limitarLivres(-1, 4)).toBe(0);
  expect(limitarLivres(5, 4)).toBe(4);
  expect(limitarLivres(2, 4)).toBe(2);
});

it("linhaCarro", () => {
  expect(linhaCarro(carro)).toBe("Malibu blanco · AB 123 CD");
});

describe("falhaDoServidor", () => {
  it("texto bloqueado no campo certo", () => {
    expect(
      falhaDoServidor(erro({ erro: "texto_bloqueado", campo: "ponta_b" })),
    ).toEqual({ tipo: "ponta", campo: "b", erro: "bloqueado" });
  });

  it("iguais e longa pelo motivo", () => {
    expect(
      falhaDoServidor(erro({ campo: "ponta_b", motivo: "iguais" })),
    ).toEqual({ tipo: "ponta", campo: "b", erro: "iguais" });
    expect(
      falhaDoServidor(erro({ campo: "ponta_a", motivo: "longa" })),
    ).toEqual({ tipo: "ponta", campo: "a", erro: "longa" });
  });

  it("o resto é geral", () => {
    expect(falhaDoServidor(erro({ campo: "livres" }))).toEqual({
      tipo: "geral",
    });
    expect(
      falhaDoServidor(erro({ campo: "ponta_a", motivo: "vazia" })),
    ).toEqual({ tipo: "geral" });
    expect(falhaDoServidor(erro({ erro: "suspenso" }))).toEqual({
      tipo: "geral",
    });
  });
});

describe("faltaPassoEssencial", () => {
  const ok = {
    localizacao: "precisa",
    avisos: "concedida",
    bateria: false,
    marca: "outro",
  } as const;

  it("tudo feito", () => {
    expect(faltaPassoEssencial(ok)).toBe(false);
  });

  it("localização aproximada ou negada", () => {
    expect(faltaPassoEssencial({ ...ok, localizacao: "aproximada" })).toBe(
      true,
    );
    expect(faltaPassoEssencial({ ...ok, localizacao: "negada" })).toBe(true);
  });

  it("sem avisos", () => {
    expect(faltaPassoEssencial({ ...ok, avisos: "naoPerguntada" })).toBe(true);
  });

  it("bateria otimizada só conta onde dá para conferir", () => {
    expect(faltaPassoEssencial({ ...ok, bateria: true })).toBe(true);
    expect(faltaPassoEssencial({ ...ok, bateria: true, marca: "xiaomi" })).toBe(
      false,
    );
    expect(faltaPassoEssencial({ ...ok, bateria: null })).toBe(false);
  });
});

it("sugestoesVisiveis tira a que já está escrita", () => {
  expect(sugestoesVisiveis(["Centro", "Cementerio"], "centro")).toEqual([
    "Cementerio",
  ]);
});

it("tamanhoPonta encolhe a ponta longa", () => {
  expect(tamanhoPonta("Centro")).toBe(44);
  expect(tamanhoPonta("Zona Industrial")).toBeLessThan(44);
  expect(tamanhoPonta("x".repeat(30))).toBe(22);
});
