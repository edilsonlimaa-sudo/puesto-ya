import type { ApartadoChofer, ApartadoPassageiro, Viagem } from "@/api/tipos";
import { c7 } from "@/textos/es/comum";

import {
  apartadoDaRota,
  desfecho,
  motivoInicial,
  motivosPara,
  sobreQuem,
  TEXTO_MAX,
  textoParaEnviar,
  voltaParaP5,
} from "../reportar";

const viagem = (id: string, nome: string | null): Viagem => ({
  apartado_id: id,
  aceito_em: "2026-12-06T10:00:00Z",
  fechado_em: null,
  resultado: null,
  esquina_nome: "Av. Bolívar",
  nome,
  modelo: null,
  cor: null,
  placa: null,
});

describe("motivos por papel", () => {
  it("chofer só tem Me trató mal e Otro", () => {
    expect(motivosPara("chofer")).toEqual(["me_tratou_mal", "outro"]);
  });
  it("passageiro tem as 7 opções na ordem da spec C7 (D-081, D-083)", () => {
    expect(motivosPara("passageiro")).toEqual([
      "me_tratou_mal",
      "letreiro_falso",
      "carro_nao_confere",
      "marcou_que_subi",
      "manejo_mal",
      "nao_era_a_pessoa",
      "outro",
    ]);
  });
  it("textos idênticos à spec C7", () => {
    expect(motivosPara("passageiro").map((m) => c7.motivos[m])).toEqual([
      "Me trató mal",
      "El letrero era falso o grosero",
      "El carro o la placa no coinciden",
      "Marcó que me subí, pero no me subí",
      "Manejó mal",
      "No era la persona de la foto",
      "Otro",
    ]);
  });
  it("Manejó mal e No era la persona de la foto nunca para o chofer", () => {
    expect(motivosPara("chofer")).not.toContain("manejo_mal");
    expect(motivoInicial("manejo_mal", "chofer")).toBeNull();
    expect(motivoInicial("manejo_mal", "passageiro")).toBe("manejo_mal");
  });
});

describe("motivoInicial (rota)", () => {
  it("No me he subido abre com marcou_que_subi marcado", () => {
    expect(motivoInicial("marcou_que_subi", "passageiro")).toBe(
      "marcou_que_subi",
    );
  });
  it("motivo que não é do papel não vem marcado", () => {
    expect(motivoInicial("marcou_que_subi", "chofer")).toBeNull();
    expect(motivoInicial("qualquer", "passageiro")).toBeNull();
  });
  it("sem motivo ou lista da rota", () => {
    expect(motivoInicial(undefined, "chofer")).toBeNull();
    expect(motivoInicial(["outro", "x"], "chofer")).toBe("outro");
  });
});

describe("apartadoDaRota", () => {
  it("lê texto ou o primeiro da lista; vazio é nada", () => {
    expect(apartadoDaRota("ap-1")).toBe("ap-1");
    expect(apartadoDaRota(["ap-2"])).toBe("ap-2");
    expect(apartadoDaRota("")).toBeNull();
    expect(apartadoDaRota(undefined)).toBeNull();
  });
});

describe("textoParaEnviar", () => {
  it("vazio ou só espaço vai como nada", () => {
    expect(textoParaEnviar("   ")).toBeUndefined();
  });
  it("corta as pontas e o que passar de 300", () => {
    expect(textoParaEnviar("  hola  ")).toBe("hola");
    expect(textoParaEnviar("a".repeat(TEXTO_MAX + 20))).toHaveLength(300);
  });
});

describe("sobreQuem", () => {
  it("chofer: nome da viagem de hoje", () => {
    expect(
      sobreQuem("ap-1", {
        papel: "chofer",
        viagens: [viagem("ap-1", "María")],
      }),
    ).toEqual({ nome: "María", carro: null });
  });
  it("chofer: sem viagem, o nome do apartado ativo", () => {
    const apartados = [{ id: "ap-1", nome: "Ana" }] as ApartadoChofer[];
    expect(sobreQuem("ap-1", { papel: "chofer", apartados })).toEqual({
      nome: "Ana",
      carro: null,
    });
  });
  it("sem nome conhecido: null", () => {
    expect(
      sobreQuem("ap-1", { papel: "chofer", viagens: [viagem("ap-1", null)] }),
    ).toBeNull();
    expect(sobreQuem("ap-9", { papel: "passageiro", viagens: [] })).toBeNull();
  });
  it("passageiro com o apartado ativo: nome e carro com a placa", () => {
    const apartado = {
      id: "ap-1",
      carro: {
        nome_chofer: "José",
        modelo: "Malibu",
        cor: "blanco",
        placa: "AB123CD",
      },
    } as ApartadoPassageiro;
    const r = sobreQuem("ap-1", {
      papel: "passageiro",
      viagens: [viagem("ap-1", "José")],
      apartado,
    });
    expect(r?.nome).toBe("José");
    expect(r?.carro?.replace(/ /g, " ")).toBe("Malibu blanco AB 123 CD");
  });
  it("passageiro com viagem já fechada: o carro vem da viagem", () => {
    const r = sobreQuem("ap-1", {
      papel: "passageiro",
      viagens: [
        {
          ...viagem("ap-1", "José"),
          modelo: "Aveo",
          cor: "gris",
          placa: "AB123CD",
        },
      ],
      apartado: null,
    });
    expect(r?.carro?.replace(/ /g, " ")).toBe("Aveo gris AB 123 CD");
  });
  it("passageiro sem carro conhecido: só o nome", () => {
    expect(
      sobreQuem("ap-1", {
        papel: "passageiro",
        viagens: [viagem("ap-1", "José")],
        apartado: null,
      }),
    ).toEqual({ nome: "José", carro: null });
  });
});

describe("desfecho", () => {
  const agora = "2026-12-06T10:00:00Z";
  it("ok → enviado; ja_reportado → jaReportado; resto → erro", () => {
    expect(desfecho({ ok: true, agora, report_id: "r1" })).toBe("enviado");
    expect(desfecho({ ok: false, agora, erro: "ja_reportado" })).toBe(
      "jaReportado",
    );
    expect(desfecho({ ok: false, agora, erro: "estado_mudou" })).toBe("erro");
    expect(
      desfecho({ ok: false, agora, erro: "invalido", campo: "motivo" }),
    ).toBe("erro");
  });
});

describe("voltaParaP5 (No me he subido)", () => {
  it("marcou_que_subi enviado ou já reportado volta à P5", () => {
    expect(voltaParaP5("marcou_que_subi", "enviado")).toBe(true);
    expect(voltaParaP5(["marcou_que_subi"], "jaReportado")).toBe(true);
  });
  it("erro fica na C7; outros motivos mostram o fim da C7", () => {
    expect(voltaParaP5("marcou_que_subi", "erro")).toBe(false);
    expect(voltaParaP5("outro", "enviado")).toBe(false);
    expect(voltaParaP5(undefined, "enviado")).toBe(false);
  });
});
