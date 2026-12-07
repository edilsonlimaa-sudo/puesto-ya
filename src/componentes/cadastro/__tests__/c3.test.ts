import type { EstadoAtual, Verificacao } from "@/api/tipos";
import { t } from "@/textos/es";

import {
  avisoCedula,
  avisoNascimento,
  avisoNomeCompleto,
  c3Pronto,
  cedulaParaEnvio,
  cedulaValida,
  erroC3,
  type FormC3,
  letraDaMascara,
  lerNascimento,
  limparNome,
  modoC3,
  nomeCompletoValido,
  primeiroNome,
} from "../c3";

const HOJE = { ano: 2026, mes: 12, dia: 7 };

describe("nombres e apellidos", () => {
  it("aceita acento, espaço, hífen e apóstrofo", () => {
    for (const n of [
      "María José",
      "Pérez-Rodríguez",
      "D'Angelo",
      "Ñañez",
      "O’Neil",
    ])
      expect(nomeCompletoValido(n)).toBe(true);
  });
  it("recusa número, símbolo, vazio e mais de 40", () => {
    for (const n of ["", "  ", "María2", "José!", "Ana -", "a".repeat(41)])
      expect(nomeCompletoValido(n)).toBe(false);
  });
  it("limpa espaços e o apóstrofo tipográfico como o servidor", () => {
    expect(limparNome("  María   José ")).toBe("María José");
    expect(limparNome("O’Neil")).toBe("O'Neil");
  });
  it("avisa número na hora e hífen solto só ao sair do campo", () => {
    expect(avisoNomeCompleto("María2", false)).toBe(t.c3.nombresInvalido);
    expect(avisoNomeCompleto("María-", false)).toBeNull();
    expect(avisoNomeCompleto("María-", true)).toBe(t.c3.nombresInvalido);
    expect(avisoNomeCompleto("", true)).toBeNull();
  });
  it("primeiro nome = 1ª palavra de Nombres", () => {
    expect(primeiroNome(" María José ")).toBe("María");
    expect(primeiroNome("Ana-Luisa")).toBe("Ana");
  });
});

describe("cédula", () => {
  it("6 a 9 dígitos, pontos e espaços ignorados", () => {
    expect(cedulaValida("12345")).toBe(false);
    expect(cedulaValida("123456")).toBe(true);
    expect(cedulaValida("12.345.678")).toBe(true);
    expect(cedulaValida("1234567890")).toBe(false);
    expect(cedulaValida("12a456")).toBe(false);
  });
  it("letra avisa na hora; curta só ao sair do campo", () => {
    expect(avisoCedula("12a", false)).toBe(t.c3.cedulaInvalida);
    expect(avisoCedula("123", false)).toBeNull();
    expect(avisoCedula("123", true)).toBe(t.c3.cedulaInvalida);
    expect(avisoCedula("1234567890", false)).toBe(t.c3.cedulaInvalida);
  });
  it("vai ao servidor com a letra e só dígitos", () => {
    expect(cedulaParaEnvio("E", "12.345.678")).toBe("E12345678");
  });
  it("letra da máscara do servidor", () => {
    expect(letraDaMascara("E-••••5678")).toBe("E");
    expect(letraDaMascara("V-••••5678")).toBe("V");
    expect(letraDaMascara(null)).toBe("V");
  });
});

describe("fecha de nacimiento", () => {
  it("incompleta até ter dia, mês e ano de 4 dígitos", () => {
    expect(lerNascimento("", "1", "1990", HOJE).tipo).toBe("incompleta");
    expect(lerNascimento("1", "1", "199", HOJE).tipo).toBe("incompleta");
  });
  it("31/02, mês 13 e data futura são impossíveis", () => {
    expect(lerNascimento("31", "2", "1990", HOJE).tipo).toBe("invalida");
    expect(lerNascimento("29", "2", "1991", HOJE).tipo).toBe("invalida");
    expect(lerNascimento("1", "13", "1990", HOJE).tipo).toBe("invalida");
    expect(lerNascimento("8", "12", "2026", HOJE).tipo).toBe("invalida");
    expect(lerNascimento("1", "1", "1899", HOJE).tipo).toBe("invalida");
  });
  it("29/02 de ano bissexto vale", () => {
    expect(lerNascimento("29", "2", "1992", HOJE)).toEqual({
      tipo: "ok",
      iso: "1992-02-29",
    });
  });
  it("18 anos completos hoje vale; um dia a menos, menor", () => {
    expect(lerNascimento("7", "12", "2008", HOJE)).toEqual({
      tipo: "ok",
      iso: "2008-12-07",
    });
    expect(lerNascimento("8", "12", "2008", HOJE).tipo).toBe("menor");
  });
  it("frases da spec", () => {
    expect(avisoNascimento({ tipo: "invalida" })).toBe(t.c3.dataInvalida);
    expect(avisoNascimento({ tipo: "menor", iso: "" })).toBe(t.c3.menor);
    expect(avisoNascimento({ tipo: "incompleta" })).toBeNull();
  });
});

describe("c3Pronto", () => {
  const f: FormC3 = {
    nombres: "María José",
    apellidos: "González",
    letra: "V",
    numero: "12345678",
    dia: "3",
    mes: "4",
    ano: "1990",
  };
  it("primeiro cadastro precisa de papel e da caixa", () => {
    const sem = { pedePapel: true, papel: null, aceito: true };
    expect(c3Pronto(f, HOJE, sem)).toBe(false);
    expect(c3Pronto(f, HOJE, { ...sem, papel: "chofer", aceito: false })).toBe(
      false,
    );
    expect(c3Pronto(f, HOJE, { ...sem, papel: "chofer" })).toBe(true);
  });
  it("modo dados não pede papel", () => {
    const extra = { pedePapel: false, papel: null, aceito: false };
    expect(c3Pronto(f, HOJE, extra)).toBe(true);
    expect(c3Pronto({ ...f, ano: "2010" }, HOJE, extra)).toBe(false);
    expect(c3Pronto({ ...f, numero: "123" }, HOJE, extra)).toBe(false);
  });
});

describe("erroC3", () => {
  const e = (erro: string, campo?: string, motivo?: string) =>
    erroC3({ erro: erro as never, campo, motivo });
  it("cédula em uso leva o Escríbenos", () => {
    expect(e("cedula_em_uso")).toMatchObject({
      campo: "cedula",
      texto: t.c3.cedulaEmUso,
      escribenos: true,
    });
  });
  it("menor e data inválida", () => {
    expect(e("invalido", "nascimento", "menor").texto).toBe(t.c3.menor);
    expect(e("invalido", "nascimento").texto).toBe(t.c3.dataInvalida);
  });
  it("nome bloqueado e nome inválido no campo certo", () => {
    expect(e("texto_bloqueado", "apellidos")).toEqual({
      campo: "apellidos",
      texto: t.c3.nomeBloqueado,
    });
    expect(e("invalido", "nombres")).toEqual({
      campo: "nombres",
      texto: t.c3.nombresInvalido,
    });
  });
  it("o resto é erro geral", () => {
    expect(e("invalido", "identidade", "travada").campo).toBe("geral");
    expect(e("invalido", "papel").texto).toBe(t.geral.erroServidor);
  });
});

describe("modoC3", () => {
  const conta = (p: Partial<Verificacao>): Verificacao => ({
    id: "v1",
    tipo: "conta",
    estado: "rascunho",
    tentativa: 1,
    gesto: "dos",
    motivos: [],
    pecas_faltando: [],
    pasta: "u/v1",
    enviado_em: null,
    decidido_em: null,
    ...p,
  });
  const est = (papel: "chofer" | null, c: Verificacao | null) =>
    ({
      usuario: { papel },
      verificacao: { conta: c },
    }) as unknown as Pick<EstadoAtual, "usuario" | "verificacao">;

  it("sem papel = primeiro cadastro", () => {
    expect(modoC3(est(null, null))).toBe("novo");
  });
  it("conta antiga ou antes do envio = só os dados", () => {
    expect(modoC3(est("chofer", null))).toBe("dados");
    expect(modoC3(est("chofer", conta({})))).toBe("dados");
  });
  it("reenvio pelo motivo datos", () => {
    const c = conta({
      tentativa: 2,
      decidido_em: "2026-12-07T10:00:00Z",
      motivos: ["datos", "cedula"],
    });
    expect(modoC3(est("chofer", c))).toBe("reenvio");
    expect(modoC3(est("chofer", { ...c, motivos: ["cedula"] }))).toBe("dados");
  });
});
