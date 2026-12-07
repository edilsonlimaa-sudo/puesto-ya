import type { EstadoAtual, Verificacao, VerificacaoEstado } from "@/api/tipos";
import { formatarPlaca } from "@/estado/conta";
import { t } from "@/textos/es";

import {
  estadoDados,
  linhaDados,
  nomeDaConta,
  podeTrocarFoto,
  trocaCarro,
  trocaFoto,
} from "../conta";

function verif(p: Partial<Verificacao> = {}): Verificacao {
  return {
    id: "t1",
    tipo: "carro",
    estado: "en_revision",
    tentativa: 1,
    gesto: null,
    motivos: [],
    pasta: "u/t1",
    pecas_faltando: null,
    enviado_em: "2026-12-07T10:00:00Z",
    decidido_em: null,
    ...p,
  };
}

function ve(p: Partial<VerificacaoEstado> = {}): VerificacaoEstado {
  return {
    estado: "aprobada",
    obrigatoria: true,
    conta: null,
    carro: null,
    perfil: null,
    carro_pendente: null,
    ...p,
  };
}

const pessoa = {
  usuario: { nome: "María" },
  identidade: {
    nombres: "María José",
    apellidos: "González",
    cedula: "V-••••5678",
    tem_foto: true,
    foto: "u/v/perfil.jpg",
  },
} as unknown as EstadoAtual;

describe("C6 · dados", () => {
  it("estado de cada verificação", () => {
    expect(estadoDados(ve())).toBe("aprobada");
    expect(estadoDados(ve({ estado: "en_revision" }))).toBe("en_revision");
    expect(estadoDados(ve({ estado: "rechazada" }))).toBe("rechazada");
    expect(estadoDados(ve({ estado: "bloqueada" }))).toBe("rechazada");
    expect(estadoDados(ve({ estado: "sem_enviar" }))).toBeNull();
    expect(estadoDados(ve({ obrigatoria: false }))).toBeNull();
  });

  it("nome completo da C3; conta antiga, o nome antigo", () => {
    expect(nomeDaConta(pessoa)).toBe("María José González");
    expect(
      nomeDaConta({
        ...pessoa,
        identidade: { ...pessoa.identidade, nombres: null, apellidos: null },
      }),
    ).toBe("María");
  });

  it("linha: nome · cédula mascarada · estado", () => {
    expect(linhaDados({ ...pessoa, verificacao: ve() })).toBe(
      "María José González · V-••••5678 · Datos aprobados ✓",
    );
    expect(
      linhaDados({ ...pessoa, verificacao: ve({ obrigatoria: false }) }),
    ).toBe("María José González · V-••••5678");
  });
});

describe("troca de carro", () => {
  const pendente = {
    modelo: "Aveo",
    cor: "gris",
    placa: "AB456CD",
    puestos_total: 4,
  };

  it("em revisão: o carro novo e o aviso do anterior", () => {
    expect(
      trocaCarro(ve({ carro: verif(), carro_pendente: pendente })),
    ).toEqual({
      tipo: "em_revisao",
      texto: `Carro nuevo en revisión: Aveo gris · ${formatarPlaca("AB456CD")}`,
      apoio: t.verificacao.carroAnterior,
    });
  });

  it("recusada: o motivo", () => {
    expect(
      trocaCarro(
        ve({ carro: verif({ estado: "rechazada", motivos: ["placa"] }) }),
      ),
    ).toEqual({
      tipo: "recusada",
      texto: "No aprobamos tu carro nuevo: La placa no se ve o no coincide.",
    });
  });

  it("sem troca ou ainda em rascunho: nada", () => {
    expect(trocaCarro(ve())).toBeNull();
    expect(trocaCarro(ve({ carro: verif({ estado: "rascunho" }) }))).toBeNull();
  });
});

describe("troca de foto", () => {
  it("em revisão desliga o [Cambiar foto]", () => {
    const v = ve({ perfil: verif({ tipo: "perfil" }) });
    expect(trocaFoto(v)?.tipo).toBe("em_revisao");
    expect(podeTrocarFoto(v)).toBe(false);
  });

  it("recusada mostra o motivo e deixa tirar outra", () => {
    const v = ve({
      perfil: verif({
        tipo: "perfil",
        estado: "rechazada",
        motivos: ["perfil"],
      }),
    });
    expect(trocaFoto(v)).toEqual({
      tipo: "recusada",
      texto:
        "No aprobamos tu foto nueva: Tu foto de perfil no muestra bien tu cara.",
    });
    expect(podeTrocarFoto(v)).toBe(true);
  });

  it("só com a conta aprovada", () => {
    expect(podeTrocarFoto(ve())).toBe(true);
    expect(podeTrocarFoto(ve({ estado: "en_revision" }))).toBe(false);
  });
});
