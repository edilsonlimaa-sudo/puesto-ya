// Uma linha por item da spec §1.4 (a E1 vai junto da P1, D-083).
import type { EstadoAtual, SessaoEstado } from "@/api/tipos";

import {
  compararVersao,
  podeFicar,
  rotaPara,
  type EntradaRota,
} from "../rotas";

const estado = (
  mais: Partial<EstadoAtual> = {},
  usuario: Partial<EstadoAtual["usuario"]> = {},
): EstadoAtual => ({
  usuario: {
    id: "u",
    telefone: "+584140000021",
    nome: "María",
    papel: "passageiro",
    suspenso: false,
    ...usuario,
  },
  cadastro: "completo",
  carro: null,
  sessao: null,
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
  ...mais,
});

const base = (mais: Partial<EntradaRota> = {}): EntradaRota => ({
  versaoApp: "1.0.0",
  versaoMinima: "1.0.0",
  temSessao: true,
  estado: estado(),
  c5Ok: true,
  ...mais,
});

const sessao = (mais: Partial<SessaoEstado>): SessaoEstado => ({
  id: "s",
  trayecto_id: "00000000-0000-4000-8000-000000000001",
  estado: "rodando",
  ponta_a: "Centro",
  ponta_b: "Zona Industrial",
  sentido: "a",
  puestos_total: 4,
  livres: 4,
  ocupados: 0,
  apartados_n: 0,
  ultimo_ping_em: null,
  iniciou_em: "2027-01-10T12:00:00Z",
  pedidos_recebidos: 0,
  seq: 1,
  ...mais,
});

const chofer = (mais: Partial<EstadoAtual> = {}) =>
  estado(mais, { papel: "chofer", nome: "José" });

describe("rotaPara (spec §1.4)", () => {
  it("1. versão abaixo da mínima → C8 actualizar, antes de tudo", () => {
    expect(
      rotaPara(base({ versaoMinima: "1.0.1", temSessao: false, estado: null }))
        .rota,
    ).toBe("/actualizar");
    expect(
      rotaPara(
        base({ versaoMinima: "1.1.0", estado: estado({}, { suspenso: true }) }),
      ).rota,
    ).toBe("/actualizar");
  });

  it("2. sem sessão → C1", () => {
    expect(rotaPara(base({ temSessao: false, estado: null })).rota).toBe(
      "/numero",
    );
  });

  it("3. suspenso → C8 suspendida", () => {
    expect(
      rotaPara(base({ estado: estado({ cadastro: "C3" }, { suspenso: true }) }))
        .rota,
    ).toBe("/suspendida");
  });

  it("4. cadastro incompleto → onde parou (C3, C4, C5)", () => {
    expect(rotaPara(base({ estado: estado({ cadastro: "C3" }) })).rota).toBe(
      "/datos",
    );
    expect(rotaPara(base({ estado: chofer({ cadastro: "C4" }) })).rota).toBe(
      "/carro",
    );
    expect(rotaPara(base({ c5Ok: false })).rota).toBe("/prepara");
    expect(rotaPara(base({ c5Ok: false, estado: chofer() })).rota).toBe(
      "/prepara",
    );
  });

  it("5. passageiro com pedido aberto → P4; com apartado ativo → P5", () => {
    // a forma real do estado_atual (PY-108)
    const pedido = {
      id: "p",
      busca_id: "b",
      estado: "entregue" as const,
      cuantos: 1,
      distancia_m: 400,
      origem: "lista" as const,
      criado_em: "x",
      seq: 1,
      chofer: {
        id: "c",
        nome: "José",
        modelo: "Corsa",
        cor: "gris",
        ponta_origem: "Centro",
        ponta_destino: "Tipuro",
      },
    };
    expect(rotaPara(base({ estado: estado({ pedido }) })).rota).toBe(
      "/preguntando",
    );
    const apartado = {
      id: "a",
      pedido_id: "p",
      busca_id: "b",
      estado: "ativo" as const,
      resultado: null,
      puestos: 1,
      esquina_nome: null,
      referencia: null,
      distancia_m: 600,
      tolerancia_fim: null,
      ultima_queda_em: null,
      ultimo_ping_em: null,
      aceito_em: "x",
      fechado_em: null,
      seq: 1,
      carro: {
        chofer_id: "c",
        nome_chofer: "José",
        modelo: "Corsa",
        cor: "gris",
        placa: "AB123CD",
        ponta_origem: "Centro",
        ponta_destino: "Tipuro",
      },
    };
    expect(rotaPara(base({ estado: estado({ apartado }) })).rota).toBe(
      "/apartado",
    );
  });

  it('6. chofer rodando → CH3 com "Volviste"; caiu por falta de ping → CH1 com a faixa', () => {
    expect(rotaPara(base({ estado: chofer({ sessao: sessao({}) }) }))).toEqual({
      rota: "/rodando",
      faixa: "volviste",
    });
    expect(
      rotaPara(
        base({
          estado: chofer({
            sessao: sessao({ estado: "fora", motivo_fim: "sem_ping" }),
          }),
        }),
      ),
    ).toEqual({ rota: "/letrero", faixa: "perdimos_senal" });
  });

  it("7. senão → P1 (passageiro) ou CH1 (chofer)", () => {
    expect(rotaPara(base())).toEqual({ rota: "/destino" });
    expect(
      rotaPara(
        base({
          estado: chofer({
            sessao: sessao({ estado: "fora", motivo_fim: "dejar_de_rodar" }),
          }),
        }),
      ),
    ).toEqual({ rota: "/letrero" });
  });
});

describe("compararVersao", () => {
  it("compara por partes numéricas", () => {
    expect(compararVersao("1.2.10", "1.10.0")).toBe(-1);
    expect(compararVersao("1.0", "1.0.0")).toBe(0);
    expect(compararVersao("2.0.0", "1.9.9")).toBe(1);
  });
});

describe("podeFicar", () => {
  it("da P1 dá para andar até a P3 e abrir a conta", () => {
    expect(podeFicar("/carros", "/destino")).toBe(true);
    expect(podeFicar("/cuenta", "/destino")).toBe(true);
  });
  it("P4 e P5 seguram o fim do pedido/apartado com a rotaPara já na P1", () => {
    expect(podeFicar("/preguntando", "/destino")).toBe(true);
    expect(podeFicar("/apartado", "/destino")).toBe(true);
    expect(podeFicar("/rodando", "/destino")).toBe(false);
  });
  it("P4 é forçada: estar na P3 com pedido aberto não vale", () => {
    expect(podeFicar("/carros", "/preguntando")).toBe(false);
  });
  it("da C1 dá para ir à C2", () => {
    expect(podeFicar("/codigo", "/numero")).toBe(true);
  });
  it("chofer rodando só sai da CH3 para reportar", () => {
    expect(podeFicar("/cuenta/reportar", "/rodando")).toBe(true);
    expect(podeFicar("/letrero", "/rodando")).toBe(false);
  });
  it("R12: CH1a/CH1b só da CH1; as listas de trayectos pela conta", () => {
    expect(podeFicar("/trayecto-nuevo", "/letrero")).toBe(true);
    expect(podeFicar("/trayecto-parecidos", "/letrero")).toBe(true);
    expect(podeFicar("/trayecto-nuevo", "/rodando")).toBe(false);
    expect(podeFicar("/trayecto-nuevo", "/destino")).toBe(false);
    expect(podeFicar("/cuenta/mis-trayectos", "/letrero")).toBe(true);
    expect(podeFicar("/cuenta/trayectos-que-sigo", "/destino")).toBe(true);
  });
  it("o chofer volta à C5 para arrumar uma permissão", () => {
    expect(podeFicar("/prepara", "/letrero")).toBe(true);
    expect(podeFicar("/prepara", "/rodando")).toBe(true);
    expect(podeFicar("/prepara", "/destino")).toBe(false);
  });
});

describe("rotaPara · verificação (spec §1.4 item 5, D-080)", () => {
  const conta = {
    id: "v1",
    tipo: "conta" as const,
    estado: "rechazada" as const,
    tentativa: 1,
    gesto: "dos" as const,
    motivos: ["selfie" as const],
    pecas_faltando: null,
    pasta: "u/v1",
    enviado_em: "2027-01-10T12:00:00Z",
    decidido_em: "2027-01-10T13:00:00Z",
  };
  const comV = (
    v: Partial<EstadoAtual["verificacao"]>,
    mais: Partial<EntradaRota> = {},
    ident: Partial<EstadoAtual["identidade"]> = {},
  ) =>
    base({
      estado: estado({
        verificacao: { ...estado().verificacao, ...v },
        identidade: { ...estado().identidade, ...ident },
      }),
      ...mais,
    });

  it("parâmetro desligado (APK sem câmera): nada muda", () => {
    expect(
      rotaPara(comV({ estado: "sem_enviar", obrigatoria: false })).rota,
    ).toBe("/destino");
  });
  it("nem enviada → V1, antes da C5", () => {
    expect(rotaPara(comV({ estado: "sem_enviar" }, { c5Ok: false })).rota).toBe(
      "/verifica",
    );
  });
  it("conta antiga sem os dados novos → C3 primeiro", () => {
    expect(
      rotaPara(comV({ estado: "sem_enviar" }, {}, { nombres: null })).rota,
    ).toBe("/datos");
  });
  it("[Enviar] tocado e não terminou → V6 (Sin señal…)", () => {
    const local = { envioPendente: "v1", v7Vista: null };
    expect(
      rotaPara(comV({ estado: "sem_enviar" }, { verificacaoLocal: local }))
        .rota,
    ).toBe("/verifica/perfil");
  });
  it("rechazada não vista → V7; depois de vista, segue com a faixa", () => {
    expect(rotaPara(comV({ estado: "rechazada", conta })).rota).toBe(
      "/verifica/falta",
    );
    const vista = { envioPendente: null, v7Vista: "v1:1" };
    expect(
      rotaPara(
        comV({ estado: "rechazada", conta }, { verificacaoLocal: vista }),
      ).rota,
    ).toBe("/destino");
  });
  it("nova rejeição (tentativa 2) aparece de novo", () => {
    const vista = { envioPendente: null, v7Vista: "v1:1" };
    expect(
      rotaPara(
        comV(
          { estado: "rechazada", conta: { ...conta, tentativa: 2 } },
          { verificacaoLocal: vista },
        ),
      ).rota,
    ).toBe("/verifica/falta");
  });
  it("en revisión e bloqueada não param: P1/CH1 com a faixa", () => {
    expect(rotaPara(comV({ estado: "en_revision" })).rota).toBe("/destino");
    expect(rotaPara(comV({ estado: "bloqueada" })).rota).toBe("/destino");
  });
  it("da P1/CH1 dá para abrir a V7 e os passos; da V1, corrigir a C3", () => {
    expect(podeFicar("/verifica/falta", "/destino")).toBe(true);
    expect(podeFicar("/verifica/carro", "/letrero")).toBe(true);
    expect(podeFicar("/datos", "/verifica")).toBe(true);
    expect(podeFicar("/destino", "/verifica")).toBe(false);
    expect(podeFicar("/verifica/perfil", "/prepara")).toBe(true);
    // sem C5 depois de uma rejeição: a V7 vista não tira a pessoa do reenvio
    expect(podeFicar("/verifica/falta", "/prepara")).toBe(true);
    expect(podeFicar("/verifica/selfie", "/prepara")).toBe(true);
    expect(podeFicar("/datos", "/prepara")).toBe(true);
    expect(podeFicar("/destino", "/prepara")).toBe(false);
  });
});

describe("rotaPara · E1 (spec §1.4 item 7, D-083)", () => {
  const e1 = {
    apartado_id: "ap1",
    nome_chofer: "José",
    fechado_em: "2027-01-10T12:00:00Z",
  };
  it("viagem recente sem estrelas → P1 com a E1", () => {
    expect(
      rotaPara(base({ estado: estado({ estrelas_pendente: e1 }) })),
    ).toEqual({
      rota: "/destino",
      e1,
    });
  });
  it("uma vez por viagem: já vista neste celular, só a P1", () => {
    expect(
      rotaPara(
        base({ estado: estado({ estrelas_pendente: e1 }), e1Vistas: ["ap1"] }),
      ),
    ).toEqual({ rota: "/destino" });
  });
  it("pedido aberto ou apartado ativo vêm antes", () => {
    const comPedido = estado({
      estrelas_pendente: e1,
      pedido: {} as EstadoAtual["pedido"],
    });
    expect(rotaPara(base({ estado: comPedido })).rota).toBe("/preguntando");
  });
  it("sem nada pendente (ou servidor velho): P1 sem E1", () => {
    expect(
      rotaPara(base({ estado: estado({ estrelas_pendente: null }) })),
    ).toEqual({
      rota: "/destino",
    });
  });
});
