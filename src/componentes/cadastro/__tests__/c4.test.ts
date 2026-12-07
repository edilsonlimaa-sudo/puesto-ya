import type { EstadoAtual } from "@/api/tipos";

import {
  c4Pronto,
  caixasVazias,
  declaracaoCompleta,
  depoisDeGuardar,
  inicialC4,
  N_CAIXAS,
} from "../c4";

const cheio = {
  modelo: "Aveo",
  cor: "gris",
  placa: "AB456CD",
  puestos: 4,
  caixas: Array.from({ length: N_CAIXAS }, () => true),
};

describe("C4 · cinco caixas", () => {
  it("são cinco e começam desmarcadas", () => {
    expect(N_CAIXAS).toBe(5);
    expect(caixasVazias()).toEqual([false, false, false, false, false]);
  });

  it("a declaração só vale com todas", () => {
    expect(declaracaoCompleta(cheio.caixas)).toBe(true);
    expect(declaracaoCompleta([true, true, true, true, false])).toBe(false);
    expect(declaracaoCompleta([true, true, true, true])).toBe(false);
  });

  it("[Guardar] pede campos, placa válida e as cinco caixas", () => {
    expect(c4Pronto(cheio)).toBe(true);
    expect(c4Pronto({ ...cheio, modelo: "  " })).toBe(false);
    expect(c4Pronto({ ...cheio, cor: "" })).toBe(false);
    expect(c4Pronto({ ...cheio, placa: "AB-1" })).toBe(false);
    expect(c4Pronto({ ...cheio, caixas: caixasVazias() })).toBe(false);
  });
});

describe("C4 · valores iniciais", () => {
  const base = {
    carro: { modelo: "Malibu", cor: "blanco", placa: "AB123CD", puestos: 4 },
    verificacao: {
      estado: "aprobada",
      obrigatoria: true,
      conta: null,
      carro: null,
      perfil: null,
      carro_pendente: null,
    },
  } as unknown as EstadoAtual;

  it("o carro atual, com as caixas desmarcadas", () => {
    expect(inicialC4(base)).toEqual({
      modelo: "Malibu",
      cor: "blanco",
      placa: "AB123CD",
      puestos: 4,
      caixas: caixasVazias(),
    });
  });

  it("com troca em revisão, o carro novo (uma troca por vez)", () => {
    const e = {
      ...base,
      verificacao: {
        ...base.verificacao,
        carro_pendente: {
          modelo: "Aveo",
          cor: "gris",
          placa: "AB456CD",
          puestos_total: 3,
        },
      },
    };
    expect(inicialC4(e)).toMatchObject({ modelo: "Aveo", puestos: 3 });
  });

  it("no cadastro sem carro: vazio com 4 puestos", () => {
    expect(inicialC4(undefined)).toMatchObject({ modelo: "", puestos: 4 });
  });
});

describe("C4 · depois do [Guardar]", () => {
  it("cadastro, primeira vez: V1", () => {
    expect(
      depoisDeGuardar({
        editar: false,
        primeiraVez: true,
        emRevisao: false,
        podeVoltar: true,
      }),
    ).toEqual({ tipo: "ir", rota: "/verifica" });
  });

  it("cadastro, corrigindo pela V1 ou pela V5: volta", () => {
    expect(
      depoisDeGuardar({
        editar: false,
        primeiraVez: false,
        emRevisao: false,
        podeVoltar: true,
      }),
    ).toEqual({ tipo: "voltar" });
    expect(
      depoisDeGuardar({
        editar: false,
        primeiraVez: false,
        emRevisao: false,
        podeVoltar: false,
      }),
    ).toEqual({ tipo: "ir", rota: "/verifica" });
  });

  it("troca de carro com modelo, cor ou placa novos: V5 da troca", () => {
    expect(
      depoisDeGuardar({
        editar: true,
        primeiraVez: false,
        emRevisao: true,
        podeVoltar: true,
      }),
    ).toEqual({ tipo: "sairPara", rota: "/verifica/carro" });
  });

  it("troca de carro aberta sem tela atrás: V5 no lugar da C4", () => {
    expect(
      depoisDeGuardar({
        editar: true,
        primeiraVez: false,
        emRevisao: true,
        podeVoltar: false,
      }),
    ).toEqual({ tipo: "ir", rota: "/verifica/carro" });
  });

  it("só puestos: volta à C6/CH1", () => {
    expect(
      depoisDeGuardar({
        editar: true,
        primeiraVez: false,
        emRevisao: false,
        podeVoltar: true,
      }),
    ).toEqual({ tipo: "voltar" });
    expect(
      depoisDeGuardar({
        editar: true,
        primeiraVez: false,
        emRevisao: false,
        podeVoltar: false,
      }),
    ).toEqual({ tipo: "ir", rota: "/cuenta" });
  });
});
