import { formatarPlaca, inicial, telefoneLocal } from "../conta";

describe("C6", () => {
  it("telefone no formato local", () => {
    expect(telefoneLocal("+584149876543")).toBe("0414 987 6543");
    expect(telefoneLocal("584149876543")).toBe("0414 987 6543");
    expect(telefoneLocal("+1555")).toBe("+1555");
  });

  it("placa com espaços que não quebram", () => {
    expect(formatarPlaca("AB123CD")).toBe("AB 123 CD");
    expect(formatarPlaca("ABC123")).toBe("ABC 123");
    expect(formatarPlaca("A1B2C3D")).toBe("A1B2C3D");
  });

  it("inicial do nome", () => {
    expect(inicial("josé")).toBe("J");
    expect(inicial("Ángel")).toBe("Á");
    expect(inicial(null)).toBe("");
  });
});
