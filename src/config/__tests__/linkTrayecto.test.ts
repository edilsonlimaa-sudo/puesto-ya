import { readFileSync } from "fs";
import { join } from "path";

import {
  ESQUEMA_APP,
  idDoLinkTrayecto,
  intentDoTrayecto,
  PACOTE_ANDROID,
  URL_PLAY,
  urlLinkTrayecto,
} from "../linkTrayecto";

const ID = "3ed6eee0-489d-43dd-84b3-524b91e6f3ef";

describe("link do trayecto (arq §9.9)", () => {
  it("é o do app.json: esquema puestoya, pacote com.puestoya.app", () => {
    const app = JSON.parse(
      readFileSync(join(__dirname, "../../../app.json"), "utf8"),
    ).expo;
    expect(app.scheme).toBe(ESQUEMA_APP);
    expect(app.android.package).toBe(PACOTE_ANDROID);
  });

  it("URL: a página <base>/t/<id>; sem base, o esquema", () => {
    expect(urlLinkTrayecto(ID, "https://puestoya.app")).toBe(
      `https://puestoya.app/t/${ID}`,
    );
    expect(urlLinkTrayecto(ID, null)).toBe(`puestoya://t/${ID}`);
  });

  it.each([
    `puestoya://t/${ID}`,
    `PUESTOYA://t/${ID.toUpperCase()}`,
    `https://puestoya.app/t/${ID}`,
    `https://puestoya.app/t/${ID}/`,
    `https://puestoya.app/t/${ID}?utm=x#y`,
    `https://usuario.github.io/repo/t/${ID}`,
    `/t/${ID}`,
  ])("lê o id de %s", (url) => {
    expect(idDoLinkTrayecto(url)).toBe(ID);
  });

  it.each([
    null,
    "",
    "puestoya://t/",
    "puestoya://t/123",
    `https://puestoya.app/x/${ID}`,
    `https://puestoya.app/t/${ID}/mas`,
    `puestoya://destino`,
  ])("recusa %p", (url) => {
    expect(idDoLinkTrayecto(url)).toBeNull();
  });

  it("intent do [Abrir en la app] com a Play de reserva", () => {
    expect(intentDoTrayecto(ID)).toBe(
      `intent://t/${ID}#Intent;scheme=puestoya;package=com.puestoya.app;` +
        `S.browser_fallback_url=${encodeURIComponent(URL_PLAY)};end`,
    );
  });
});

describe("web/404.html (a página do link)", () => {
  const html = readFileSync(join(__dirname, "../../../web/404.html"), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  const janela: {
    linkTrayecto?: {
      idDoCaminho: (c: string) => string | null;
      intentPara: (id: string) => string;
      PLAY: string;
    };
  } = {};
  new Function("window", script)(janela);
  const pagina = janela.linkTrayecto!;

  it("lê o id do fim do caminho, igual ao app", () => {
    for (const c of [
      `/t/${ID}`,
      `/t/${ID}/`,
      `/repo/t/${ID}`,
      `/t/${ID.toUpperCase()}`,
      "/t/123",
      "/terminos/",
      "/",
    ])
      expect(pagina.idDoCaminho(c)).toBe(idDoLinkTrayecto(c));
  });

  it("o mesmo intent e a mesma Play do app", () => {
    expect(pagina.intentPara(ID)).toBe(intentDoTrayecto(ID));
    expect(pagina.PLAY).toBe(URL_PLAY);
    expect(html).toContain(`href="${URL_PLAY}"`);
  });

  it("estática: sem API, sem cookie, sem analytics, sem nome", () => {
    expect(html.replace(/<!--[\s\S]*?-->/g, "")).not.toMatch(
      /fetch\(|XMLHttpRequest|supabase|cookie|gtag|analytics/i,
    );
    expect(html).toContain("Abre Puesto Ya para ver este trayecto.");
    expect(html).toContain("Para seguir este trayecto, instala Puesto Ya.");
    expect(html).toContain(">Abrir en la app<");
    expect(html).toContain(">Descargar en Google Play<");
  });
});
