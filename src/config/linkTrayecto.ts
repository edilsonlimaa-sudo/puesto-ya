// Link do trayecto (D-094 item 5, pelo esquema da D-095; arq §9.9; spec §7.4).
// O WhatsApp recebe a URL https da página estática (web/404.html), que chama o app por
// `puestoya://t/<id>`. Sem App Link, sem assetlinks.json, sem intentFilters: o esquema
// já está no app.json (só leitura aqui). O link leva só o id: nada de quem compartilhou.
// Puro: o Jest testa o parse.
import { UUID_RE } from "@/api/trayectos";

/** `scheme` do app.json. */
export const ESQUEMA_APP = "puestoya";
/** `android.package` do app.json. */
export const PACOTE_ANDROID = "com.puestoya.app";
export const URL_PLAY = `https://play.google.com/store/apps/details?id=${PACOTE_ANDROID}`;

/**
 * Endereço da web estática (onde ficam /terminos, /privacidad e o 404.html do link).
 * A hospedagem ainda não foi decidida (pendência 16, spec §8): troque AQUI quando for,
 * ou defina EXPO_PUBLIC_WEB_URL. Sem endereço, o compartilhar manda o link do esquema
 * (abre o app, mas não é tocável em todo lugar).
 */
export const URL_WEB_PADRAO: string | null = null;

export function baseWeb(): string | null {
  const v = process.env.EXPO_PUBLIC_WEB_URL || URL_WEB_PADRAO;
  return v ? v.replace(/\/+$/, "") : null;
}

/** O link que vai no "Sigue … en Puesto Ya": a página `<base>/t/<id>` (ou o esquema). */
export function urlLinkTrayecto(id: string, base = baseWeb()): string {
  return base ? `${base}/t/${id}` : `${ESQUEMA_APP}://t/${id}`;
}

/**
 * O id do trayecto num link: `puestoya://t/<id>` (o app) ou qualquer URL cujo caminho
 * TERMINE em `/t/<id>` (a página, também num site de projeto `usuario.github.io/repo/t/<id>`).
 * Aceita barra final, query e âncora. Id que não é uuid → null.
 */
export function idDoLinkTrayecto(
  url: string | null | undefined,
): string | null {
  if (!url) return null;
  const semResto = url.trim().split(/[?#]/)[0].replace(/\/+$/, "");
  const m = /(?:^|\/)t\/([^/]+)$/.exec(
    semResto.replace(new RegExp(`^${ESQUEMA_APP}://`, "i"), "/"),
  );
  if (!m) return null;
  const id = decodeURIComponent(m[1]).toLowerCase();
  return UUID_RE.test(id) ? id : null;
}

/** O que o [Abrir en la app] da página usa (o mesmo que o web/404.html monta). */
export function intentDoTrayecto(id: string): string {
  return (
    `intent://t/${id}#Intent;scheme=${ESQUEMA_APP};package=${PACOTE_ANDROID};` +
    `S.browser_fallback_url=${encodeURIComponent(URL_PLAY)};end`
  );
}
