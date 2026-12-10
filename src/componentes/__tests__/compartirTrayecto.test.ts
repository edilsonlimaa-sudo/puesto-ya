import { mensagemCompartir } from "../BotaoCompartirTrayecto";

jest.mock("@/servicos/eventos", () => ({ registrarEvento: jest.fn() }));

describe("Compartir este trayecto", () => {
  it("texto do contrato + link só com o id", () => {
    const id = "3ed6eee0-489d-43dd-84b3-524b91e6f3ef";
    expect(
      mensagemCompartir({ id, ponta_a: "Zona Industrial", ponta_b: "Centro" }),
    ).toBe(`Sigue Zona Industrial ⇄ Centro en Puesto Ya\npuestoya://t/${id}`);
  });
});
