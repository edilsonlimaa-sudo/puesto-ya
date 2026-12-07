// Regras puras da verificação (spec V1–V7, estados da revisão; D-080).
import type { VerificacaoEstado } from "@/api/tipos";

import {
  contaLiberada,
  dialogoNaoAprovado,
  estadoTroca,
  faixaVerificacao,
  indicadorFoto,
  passosDoReenvio,
  pecasConta,
  proximaPeca,
} from "../verificacao";

const v = (mais: Partial<VerificacaoEstado>): VerificacaoEstado => ({
  estado: "en_revision",
  obrigatoria: true,
  conta: null,
  carro: null,
  perfil: null,
  carro_pendente: null,
  ...mais,
});

describe("peças e passos", () => {
  it("passageiro 3 fotos, chofer 5, na ordem das telas", () => {
    expect(pecasConta("passageiro")).toEqual(["cedula", "selfie", "perfil"]);
    expect(pecasConta("chofer")).toHaveLength(5);
    expect(indicadorFoto("chofer", "licencia")).toEqual({ n: 3, total: 5 });
    expect(indicadorFoto("passageiro", "perfil")).toEqual({ n: 3, total: 3 });
  });
  it("retoma na primeira foto que falta", () => {
    expect(proximaPeca(["cedula", "selfie", "perfil"], ["cedula"])).toBe(
      "selfie",
    );
    expect(proximaPeca(["cedula"], ["cedula"])).toBeNull();
  });
  it("[Enviar de nuevo]: só os motivos, na ordem C3 → V2 → … → V6", () => {
    expect(passosDoReenvio(["perfil", "datos", "placa"], "chofer")).toEqual([
      "/datos",
      "/verifica/carro",
      "/verifica/perfil",
    ]);
    expect(passosDoReenvio(["selfie"], "passageiro")).toEqual([
      "/verifica/selfie",
    ]);
  });
});

describe("estados da revisão", () => {
  const agora = Date.parse("2027-01-11T12:00:00Z");
  it("faixa: en revisión, demorada depois de 24 h, rechazada, bloqueada", () => {
    const conta = (enviado: string) => ({
      id: "v",
      tipo: "conta" as const,
      estado: "en_revision" as const,
      tentativa: 1,
      gesto: null,
      motivos: [],
      pecas_faltando: null,
      pasta: "u/v",
      enviado_em: enviado,
      decidido_em: null,
    });
    expect(
      faixaVerificacao(v({ conta: conta("2027-01-11T00:00:00Z") }), agora),
    ).toBe("en_revision");
    expect(
      faixaVerificacao(v({ conta: conta("2027-01-10T11:00:00Z") }), agora),
    ).toBe("demorada");
    expect(faixaVerificacao(v({ estado: "rechazada" }), agora)).toBe(
      "rechazada",
    );
    expect(faixaVerificacao(v({ estado: "bloqueada" }), agora)).toBe(
      "bloqueada",
    );
    expect(faixaVerificacao(v({ estado: "aprobada" }), agora)).toBeNull();
    expect(faixaVerificacao(v({ obrigatoria: false }), agora)).toBeNull();
  });
  it("só aprovada (ou parâmetro desligado) libera", () => {
    expect(contaLiberada(v({ estado: "aprobada" }))).toBe(true);
    expect(contaLiberada(v({ estado: "en_revision" }))).toBe(false);
    expect(contaLiberada(v({ obrigatoria: false }))).toBe(true);
  });
  it("diálogo do nao_aprovado com o texto da spec", () => {
    expect(dialogoNaoAprovado({ estado: "en_revision" }, "apartar")).toEqual({
      texto: "Podrás apartar cuando aprobemos tus datos.",
      botoes: ["entendido"],
    });
    expect(dialogoNaoAprovado({ estado: "en_revision" }, "rodar").texto).toBe(
      "Podrás salir a rodar cuando aprobemos tus datos.",
    );
    expect(dialogoNaoAprovado({ estado: "rechazada" }, "rodar").botoes).toEqual(
      ["verQue", "ahoraNo"],
    );
    expect(
      dialogoNaoAprovado({ estado: "bloqueada" }, "apartar").botoes,
    ).toEqual(["escribirWhatsapp"]);
  });
  it("trocas de carro e de foto", () => {
    expect(estadoTroca(null)).toBe("nenhuma");
    expect(
      estadoTroca({
        id: "c",
        tipo: "carro",
        estado: "rechazada",
        tentativa: 1,
        gesto: null,
        motivos: ["placa"],
        pecas_faltando: null,
        pasta: "u/c",
        enviado_em: null,
        decidido_em: null,
      }),
    ).toBe("recusada");
  });
});
