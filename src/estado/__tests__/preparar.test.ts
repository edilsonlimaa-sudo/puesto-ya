import {
  choferPronto,
  fabricante,
  mostraYaLoHice,
  passoAvisos,
  passoBateria,
  passoLocalizacao,
  resultadoPermissao,
} from "../preparar";

describe("C5 · localização", () => {
  it("chofer exige a precisa", () => {
    expect(passoLocalizacao("precisa", "chofer")).toBe("feito");
    expect(passoLocalizacao("aproximada", "chofer")).toBe("aproximada");
  });

  it("passageiro aceita a aproximada", () => {
    expect(passoLocalizacao("aproximada", "passageiro")).toBe("feito");
  });

  it("negada uma vez → Abrir ajustes", () => {
    expect(passoLocalizacao("negada", "passageiro")).toBe("negado");
    expect(passoLocalizacao("naoPerguntada", "chofer")).toBe("pendente");
  });
});

describe("C5 · avisos", () => {
  it("três estados", () => {
    expect(passoAvisos("concedida")).toBe("feito");
    expect(passoAvisos("negada")).toBe("negado");
    expect(passoAvisos("naoPerguntada")).toBe("pendente");
  });
});

describe("C5 · bateria", () => {
  it("reconhece as marcas com ajuste próprio", () => {
    expect(fabricante("Xiaomi")).toBe("xiaomi");
    expect(fabricante("Redmi")).toBe("xiaomi");
    expect(fabricante("TECNO MOBILE LIMITED")).toBe("tecno");
    expect(fabricante("INFINIX MOBILITY")).toBe("infinix");
    expect(fabricante("samsung")).toBe("outro");
    expect(fabricante(null)).toBe("outro");
  });

  it("Android comum: vale a checagem", () => {
    expect(passoBateria(true, "outro", false)).toBe("pendente");
    expect(passoBateria(false, "outro", false)).toBe("feito");
    expect(mostraYaLoHice(true, "outro")).toBe(false);
  });

  it("sem checagem ou marca com ajuste próprio: vale Ya lo hice", () => {
    expect(passoBateria(null, "outro", false)).toBe("pendente");
    expect(passoBateria(null, "outro", true)).toBe("feito");
    expect(passoBateria(false, "xiaomi", false)).toBe("pendente");
    expect(passoBateria(true, "tecno", true)).toBe("feito");
  });
});

describe("C5 · Listo do chofer", () => {
  it("só com os 3 essenciais", () => {
    const ok = {
      localizacao: "feito",
      avisos: "feito",
      bateria: "feito",
    } as const;
    expect(choferPronto(ok)).toBe(true);
    expect(choferPronto({ ...ok, bateria: "pendente" })).toBe(false);
    expect(choferPronto({ ...ok, localizacao: "aproximada" })).toBe(false);
  });
});

describe("evento permissao", () => {
  it("resultado da spec §6", () => {
    expect(resultadoPermissao("precisa")).toBe("concedida");
    expect(resultadoPermissao("concedida")).toBe("concedida");
    expect(resultadoPermissao("aproximada")).toBe("aproximada");
    expect(resultadoPermissao("negada")).toBe("negada");
    expect(resultadoPermissao("naoPerguntada")).toBe("pulada");
  });
});
