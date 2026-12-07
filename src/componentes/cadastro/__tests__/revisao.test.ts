import type { EstadoAtual, Verificacao, VerificacaoEstado } from "@/api/tipos";
import { t } from "@/textos/es";

import {
  conteudoFaixa,
  estadoV7,
  faixaDoTopo,
  mostraFaixa,
  motivosEmOrdem,
  rejeicaoVista,
} from "../revisao";

function conta(p: Partial<Verificacao> = {}): Verificacao {
  return {
    id: "v1",
    tipo: "conta",
    estado: "rechazada",
    tentativa: 1,
    gesto: "dos",
    motivos: ["perfil", "cedula"],
    pecas_faltando: null,
    pasta: "u/v1",
    enviado_em: "2026-12-07T10:00:00Z",
    decidido_em: "2026-12-07T12:00:00Z",
    ...p,
  };
}

function ver(
  estado: VerificacaoEstado["estado"],
  c: Verificacao | null = conta(),
): Pick<VerificacaoEstado, "estado" | "conta"> {
  return { estado, conta: c };
}

describe("faixa da revisão", () => {
  it("só na P1 e na CH1", () => {
    expect(mostraFaixa("/destino")).toBe(true);
    expect(mostraFaixa("/letrero")).toBe(true);
    for (const r of ["/carros", "/esquina", "/rodando", "/cuenta", "/"])
      expect(mostraFaixa(r)).toBe(false);
  });

  it("em revisão: só o texto, sem botão", () => {
    expect(conteudoFaixa("en_revision")).toEqual({
      texto: t.verificacao.faixa.enRevision,
      acao: null,
    });
  });

  it("cada estado com a sua ação", () => {
    expect(conteudoFaixa("demorada").acao?.tipo).toBe("escribenos");
    expect(conteudoFaixa("rechazada").acao?.tipo).toBe("verQue");
    expect(conteudoFaixa("bloqueada").acao?.tipo).toBe("whatsapp");
    expect(conteudoFaixa("bloqueada").texto).toBe(
      t.verificacao.faixa.bloqueada,
    );
  });
});

describe("V7", () => {
  it("motivos na ordem dos passos (C3 → V2 → … → V6)", () => {
    expect(
      motivosEmOrdem(["perfil", "placa", "datos", "selfie", "cedula"]),
    ).toEqual(["datos", "cedula", "selfie", "placa", "perfil"]);
  });

  it("rechazada mostra os motivos em ordem", () => {
    const e = estadoV7(ver("rechazada"));
    expect(e).toEqual({
      tipo: "rechazada",
      conta: conta(),
      motivos: ["cedula", "perfil"],
    });
  });

  it("com o reenvio já aberto (rascunho, tentativa 2) continua a mesma V7", () => {
    const c = conta({ estado: "rascunho", tentativa: 2 });
    const e = estadoV7(ver("rechazada", c));
    expect(e.tipo).toBe("rechazada");
  });

  it("3ª rejeição: bloqueada", () => {
    expect(estadoV7(ver("bloqueada", conta({ estado: "bloqueada" })))).toEqual({
      tipo: "bloqueada",
    });
  });

  it("aprovada, em revisão ou sem conta: nada", () => {
    expect(estadoV7(ver("aprobada")).tipo).toBe("nada");
    expect(estadoV7(ver("en_revision")).tipo).toBe("nada");
    expect(estadoV7(ver("rechazada", null)).tipo).toBe("nada");
    expect(estadoV7(ver("rechazada", conta({ motivos: [] }))).tipo).toBe(
      "nada",
    );
  });

  it("marca vista só a rejeição em si, nunca o reenvio já aberto", () => {
    const rejeitada = conta({ tentativa: 2 });
    expect(rejeicaoVista(estadoV7(ver("rechazada", rejeitada)))).toBe(
      rejeitada,
    );
    const reenvio = conta({ estado: "rascunho", tentativa: 2 });
    expect(rejeicaoVista(estadoV7(ver("rechazada", reenvio)))).toBeNull();
    expect(rejeicaoVista({ tipo: "bloqueada" })).toBeNull();
  });
});

describe("faixa do topo (P1/CH1)", () => {
  const agora = Date.parse("2026-12-07T12:00:00Z");
  function e(
    papel: "chofer" | "passageiro",
    v: Partial<VerificacaoEstado>,
  ): Pick<EstadoAtual, "verificacao" | "usuario"> {
    return {
      usuario: { papel } as EstadoAtual["usuario"],
      verificacao: {
        estado: "aprobada",
        obrigatoria: true,
        conta: null,
        carro: null,
        perfil: null,
        carro_pendente: null,
        ...v,
      },
    };
  }
  const trocaEmRevisao = {
    carro: conta({ tipo: "carro", estado: "en_revision", motivos: [] }),
    carro_pendente: {
      modelo: "Aveo",
      cor: "gris",
      placa: "AB456CD",
      puestos_total: 4,
    },
  };

  it("fora da P1/CH1, nada", () => {
    expect(
      faixaDoTopo(e("passageiro", { estado: "en_revision" }), "/carros", agora),
    ).toBeNull();
  });

  it("a da verificação vem primeiro", () => {
    const f = faixaDoTopo(
      e("chofer", { estado: "rechazada", ...trocaEmRevisao }),
      "/letrero",
      agora,
    );
    expect(f).toMatchObject({
      texto: t.verificacao.faixa.rechazada,
      alerta: true,
    });
  });

  it("troca de carro em revisão: só na CH1, com o aviso do carro anterior", () => {
    const f = faixaDoTopo(e("chofer", trocaEmRevisao), "/letrero", agora);
    expect(f?.texto).toMatch(/^Carro nuevo en revisión: Aveo gris/);
    expect(f?.apoio).toBe(t.verificacao.carroAnterior);
    expect(f?.acao).toBeNull();
    expect(
      faixaDoTopo(e("chofer", trocaEmRevisao), "/destino", agora),
    ).toBeNull();
  });

  it("troca de carro recusada: [Tomar otra foto]", () => {
    const f = faixaDoTopo(
      e("chofer", {
        carro: conta({
          tipo: "carro",
          estado: "rechazada",
          motivos: ["placa"],
        }),
      }),
      "/letrero",
      agora,
    );
    expect(f).toMatchObject({
      acao: { tipo: "fotoCarro", rotulo: t.verificacao.tomarOtraFoto },
      alerta: true,
    });
  });

  it("aprovada e sem troca: nada", () => {
    expect(faixaDoTopo(e("chofer", {}), "/letrero", agora)).toBeNull();
  });
});
