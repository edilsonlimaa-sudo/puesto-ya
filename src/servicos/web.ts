// Páginas da web estática (arq §1: /terminos, /privacidad, /borrar-cuenta).
// O endereço vem de EXPO_PUBLIC_WEB_URL. Enquanto o domínio não existe
// (pendência do fundador), o link aparece mas não abre nada.
import { Linking } from "react-native";

export type PaginaWeb = "terminos" | "privacidad" | "borrar-cuenta";

export function urlWeb(pagina: PaginaWeb): string | null {
  const base = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, "");
  return base ? `${base}/${pagina}` : null;
}

export function abrirWeb(pagina: PaginaWeb): void {
  const url = urlWeb(pagina);
  if (url) void Linking.openURL(url);
  else console.warn(`[web] EXPO_PUBLIC_WEB_URL ausente: /${pagina} não abre.`);
}
