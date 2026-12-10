// Teste de vocabulário (arq §9.7, §12.2; spec R1, R2, R5, R6, R10).
// Varre os textos do app, as frases da voz, a web pública e a ficha da loja.
// Comentários de código não contam: só o que pode chegar a uma tela.
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";

const RAIZ = join(__dirname, "..", "..", "..");

const ALVOS = ["src/textos", "web", "loja"]; // os que ainda não existem são pulados

const PROIBIDAS: [RegExp, string][] = [
  [/\brutas?\b/i, "R1: o app não conhece rotas"],
  // D-092 (R12): "trayecto" e "letrero". "Recorrido" só na frase de privacidade
  // "no guardamos (tu) recorrido(s)": o GPS do chofer não fica guardado.
  [
    /(?<!no guardamos (?:tus? )?)\brecorridos?\b/i,
    'D-092: "trayecto", nunca "recorrido"',
  ],
  // A da arq §12.2 com \b não pega "Únete" (o \b do JS não vê letra acentuada):
  // a borda aqui é "nenhuma letra" (\p{L}).
  [
    /(?<!\p{L})(unir(se|te|me)|[úu]nete|miembros?|af[ií]lia(rse|te))(?!\p{L})/iu,
    "D-092: trayecto não é grupo (sem unirse, miembro, afiliarse)",
  ],
  [/\bconductor(es)?\b/i, 'R5: usar "chofer"'],
  [/\bflota\b/i, "R5"],
  [/\bafiliados?\b/i, "R5"],
  [/servicio de transporte/i, "R5"],
  [/te recogemos/i, "R5"],
  [/llega en/i, "R2/R5: sem tempo de chegada"],
  [/\bParar\b/, 'R6: o botão é "Dejar de rodar"'],
  // Só o plural (arq §12.2): a tolerância de 1 minuto do passageiro é o único relógio
  // permitido pela R2 (D-021): "tienes 1 minuto", "Se acabó tu minuto".
  [/\bminutos\b/i, "R2: só distância, nunca minutos"],
  [/\bmaturín\b|\bmaturin\b/i, "R10: nenhum texto diz a cidade"],
];

// Frases da spec que usam uma palavra vigiada fora do sentido proibido.
// Cada uma precisa de justificativa; a lista só cresce com decisão do fundador.
// Vazia desde a D-066 (a C1 trocou "en unos minutos" por "más tarde").
const EXCECOES: string[] = [];

function arquivos(dir: string): string[] {
  let st;
  try {
    st = statSync(dir);
  } catch {
    return [];
  }
  if (st.isFile()) return [dir];
  return readdirSync(dir).flatMap((n) =>
    n === "__tests__" ? [] : arquivos(join(dir, n)),
  );
}

function semComentarios(codigo: string, caminho: string): string {
  if (!/\.(ts|tsx|js)$/.test(caminho)) return codigo;
  return codigo
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'])\/\/.*$/gm, "$1");
}

describe("vocabulário proibido", () => {
  const lista = ALVOS.flatMap((a) => arquivos(join(RAIZ, a)));

  it("encontra os textos do app", () => {
    expect(
      lista.some((f) => f.endsWith(join("textos", "es", "comum.ts"))),
    ).toBe(true);
  });

  it.each(lista.map((f) => [relative(RAIZ, f), f]))("%s", (_nome, caminho) => {
    let texto = semComentarios(readFileSync(caminho, "utf8"), caminho);
    for (const e of EXCECOES) texto = texto.split(e).join("");
    const achados = PROIBIDAS.filter(([re]) => re.test(texto)).map(
      ([re, porque]) => `${re} (${porque})`,
    );
    expect(achados).toEqual([]);
  });

  it("pega uma palavra proibida", () => {
    expect(PROIBIDAS.some(([re]) => re.test("Elige tus rutas"))).toBe(true);
    expect(PROIBIDAS.some(([re]) => re.test("Llega en 2 minutos"))).toBe(true);
  });

  it.each([
    "Elige tu recorrido",
    "Recorridos cerca",
    "Únete a este trayecto",
    "Unirse al trayecto",
    "Ya eres miembro",
    "3 miembros",
    "Afíliate",
    "afiliarse",
    "Tu ruta",
  ])("R12 barra %p", (frase) => {
    expect(PROIBIDAS.some(([re]) => re.test(frase))).toBe(true);
  });

  it.each([
    "No guardamos tu recorrido.",
    "Solo la última posición; no guardamos recorridos",
    "Reunir datos",
    "Comunitario",
  ])("R12 deixa passar %p", (frase) => {
    expect(PROIBIDAS.some(([re]) => re.test(frase))).toBe(false);
  });

  it("deixa passar a tolerância de 1 minuto (R2, D-021)", () => {
    const tolerancia = "Párate en la esquina: tienes 1 minuto.";
    expect(PROIBIDAS.some(([re]) => re.test(tolerancia))).toBe(false);
  });
});
