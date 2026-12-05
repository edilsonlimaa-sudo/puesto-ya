import { agoraServidor, calcularDiferenca, segundosAte } from "../relogio";

describe("relógio do servidor", () => {
  it("desconta metade da ida e volta", () => {
    // enviado em 1000, recebido em 1200 → o servidor respondeu por volta de 1100
    expect(calcularDiferenca(new Date(6100).toISOString(), 1000, 1200)).toBe(
      5000,
    );
  });

  it("agora ilegível não mexe no relógio", () => {
    expect(calcularDiferenca("lixo", 1000, 1200)).toBe(0);
  });

  it("conta os segundos até o prazo pelo horário do servidor", () => {
    const celular = 10_000;
    const diferenca = 5_000; // servidor adiantado 5 s → agora no servidor = 15 000
    expect(agoraServidor(diferenca, celular)).toBe(15_000);
    expect(
      segundosAte(new Date(75_000).toISOString(), diferenca, celular),
    ).toBe(60);
    expect(segundosAte(new Date(1_000).toISOString(), diferenca, celular)).toBe(
      0,
    );
  });
});
