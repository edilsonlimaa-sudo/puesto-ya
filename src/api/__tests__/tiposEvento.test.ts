// PY-360: a lista de eventos do app é a mesma da última migração que define
// interno.tipos_evento_cliente (um tipo só no app seria recusado em silêncio).
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

import { TIPOS_EVENTO_CLIENTE } from "../tipos";

const PASTA = join(__dirname, "..", "..", "..", "supabase", "migrations");

function tiposDoServidor(): string[] {
  const ultima = readdirSync(PASTA)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(PASTA, f), "utf8"))
    .filter((s) => s.includes("function interno.tipos_evento_cliente()"))
    .pop();
  const lista = /tipos_evento_cliente\(\)[\s\S]*?array\[([\s\S]*?)\]/.exec(
    ultima ?? "",
  );
  return (
    (lista?.[1] ?? "").match(/'[a-z0-9_]+'/g)?.map((t) => t.slice(1, -1)) ?? []
  );
}

it("o app e o servidor aceitam os mesmos tipos de evento", () => {
  expect([...TIPOS_EVENTO_CLIENTE].sort()).toEqual(tiposDoServidor().sort());
  expect(TIPOS_EVENTO_CLIENTE).toContain("mapa_gesto");
});
