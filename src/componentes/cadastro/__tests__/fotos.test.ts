import type { Verificacao, VerificacaoEstado } from "@/api/tipos";
import { t } from "@/textos/es";

import {
  contextoFoto,
  desfechoEnvio,
  destinoDepoisDoEnvio,
  estadoV1,
  fotosQueFaltam,
  pecaParaSeguir,
  pecasDosMotivos,
  textoFalha,
} from "../fotos";

const ver = (p: Partial<Verificacao> = {}): Verificacao => ({
  id: "v1",
  tipo: "conta",
  estado: "rascunho",
  tentativa: 1,
  gesto: "dos",
  motivos: [],
  pecas_faltando: null,
  pasta: "u/v1",
  enviado_em: null,
  decidido_em: null,
  ...p,
});
const est = (p: Partial<VerificacaoEstado> = {}): VerificacaoEstado => ({
  estado: "sem_enviar",
  obrigatoria: true,
  conta: ver(),
  carro: null,
  perfil: null,
  carro_pendente: null,
  ...p,
});

describe("contextoFoto", () => {
  it("passageira: V2 → V3 → V6, com Foto n de 3", () => {
    const c = contextoFoto(est(), "passageiro", "cedula");
    expect(c).toMatchObject({
      modo: "conta",
      passos: ["cedula", "selfie", "perfil"],
      indicador: { n: 1, total: 3 },
      proxima: "selfie",
      voltar: "/verifica",
    });
    const v6 = contextoFoto(est(), "passageiro", "perfil");
    expect(v6.proxima).toBeNull();
    expect(v6.voltar).toBe("/verifica/selfie");
  });
  it("chofer: V3 → V4, Foto 4 de 5 na V5", () => {
    expect(contextoFoto(est(), "chofer", "selfie").proxima).toBe("licencia");
    expect(contextoFoto(est(), "chofer", "carro").indicador).toEqual({
      n: 4,
      total: 5,
    });
  });
  it("reenvio: só as peças dos motivos, sem indicador; o último tem [Enviar]", () => {
    const conta = ver({
      tentativa: 2,
      decidido_em: "2026-12-07T10:00:00Z",
      motivos: ["perfil", "cedula"],
    });
    const v2 = contextoFoto(
      est({ estado: "rechazada", conta }),
      "chofer",
      "cedula",
    );
    expect(v2).toMatchObject({
      modo: "reenvio",
      passos: ["cedula", "perfil"],
      indicador: null,
      proxima: "perfil",
      voltar: "/verifica/falta",
    });
    const comDados = ver({ ...conta, motivos: ["datos", "placa"] });
    const v5 = contextoFoto(
      est({ estado: "rechazada", conta: comDados }),
      "chofer",
      "carro",
    );
    expect(v5.proxima).toBeNull();
    expect(v5.voltar).toBe("/datos");
  });
  it("conta aprovada: V5 e V6 são as trocas", () => {
    const carro = ver({ id: "c1", tipo: "carro" });
    const e = est({ estado: "aprobada", carro });
    expect(contextoFoto(e, "chofer", "carro")).toMatchObject({
      modo: "trocaCarro",
      tipo: "carro",
      v: carro,
      indicador: null,
      proxima: null,
    });
    expect(contextoFoto(e, "chofer", "perfil")).toMatchObject({
      modo: "trocaPerfil",
      v: null,
    });
  });
});

describe("V1", () => {
  const passos = ["cedula", "selfie", "perfil"] as const;
  it("segue na primeira que falta no servidor e no celular", () => {
    expect(pecaParaSeguir(ver(), [...passos], ["cedula"])).toBe("selfie");
    expect(
      pecaParaSeguir(ver({ pecas_faltando: ["perfil"] }), [...passos], []),
    ).toBe("perfil");
    expect(
      pecaParaSeguir(ver(), [...passos], ["cedula", "selfie", "perfil"]),
    ).toBe("perfil");
  });
  it("conta as que faltam", () => {
    expect(fotosQueFaltam(ver(), [...passos], ["cedula"])).toBe(2);
    expect(
      fotosQueFaltam(ver({ pecas_faltando: ["perfil"] }), [...passos], []),
    ).toBe(1);
  });
  it("estados da tabela da V1", () => {
    const a = {
      cameraDisponivel: true,
      perm: "naoPerguntada" as const,
      tocou: false,
      fotosTiradas: 0,
    };
    expect(estadoV1(a)).toBe("primeiraVez");
    expect(estadoV1({ ...a, fotosTiradas: 2 })).toBe("retomando");
    expect(estadoV1({ ...a, tocou: true })).toBe("pedirCamara");
    expect(estadoV1({ ...a, perm: "negada" })).toBe("primeiraVez");
    expect(estadoV1({ ...a, perm: "negada", tocou: true })).toBe(
      "camaraNegada",
    );
    expect(estadoV1({ ...a, perm: "concedida", tocou: true })).toBe(
      "primeiraVez",
    );
    expect(estadoV1({ ...a, cameraDisponivel: false })).toBe("camaraNaoAbre");
  });
});

describe("envio", () => {
  it("cada resultado do enviarFotos", () => {
    expect(desfechoEnvio({ ok: true, verificacao: ver() })).toEqual({
      tipo: "enviado",
    });
    expect(desfechoEnvio({ ok: false, motivo: "semSinal" })).toEqual({
      tipo: "falhou",
      falha: "semSinal",
    });
    expect(
      desfechoEnvio({
        ok: false,
        motivo: "faltam",
        pecas: ["selfie", "perfil"],
      }),
    ).toEqual({ tipo: "refazer", peca: "selfie" });
    expect(desfechoEnvio({ ok: false, motivo: "estadoMudou" })).toEqual({
      tipo: "recomecar",
    });
  });
  it("textos da V6", () => {
    expect(textoFalha("semSinal")).toBe(t.verificacao.v6.semSinal);
    expect(textoFalha("erroServidor")).toBe(t.verificacao.v6.erroServidor);
  });
  it("troca de foto volta à C6", () => {
    expect(destinoDepoisDoEnvio("trocaPerfil")).toBe("/cuenta");
    expect(destinoDepoisDoEnvio("conta")).toBe("/");
  });
  it("datos não pede foto", () => {
    expect(pecasDosMotivos(["datos", "placa", "cedula"], "chofer")).toEqual([
      "cedula",
      "carro",
    ]);
  });
});
