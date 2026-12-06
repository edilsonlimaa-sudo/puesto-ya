// Cliente Supabase do app (arq §8.3). Sessão no AsyncStorage, legível pelas tasks de fundo.
//
// Refresh: o automático do supabase-js fica desligado; toda renovação passa pela
// trava de sessao.ts (app na frente aqui; task do GPS no PY-065). Limite conhecido:
// se a sessão já venceu quando o app abre, o próprio getSession renova sem a trava.
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

import { precisaRenovar, renovarComTrava, type Contexto } from "./sessao";
import type { Database } from "./tipos-db";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// a chave pública do projeto ("publishable key" no Supabase; antes "anon")
const chaveAnon = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!url || !chaveAnon) {
  throw new Error(
    "Faltam EXPO_PUBLIC_SUPABASE_URL/KEY. No modo local: npm run env:local.",
  );
}

export const supabase = createClient<Database>(url, chaveAnon, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

/** Renova se faltam < 5 min, com a trava entre contextos. */
export async function renovarSeNecessario(
  contexto: Contexto,
  dono: string,
): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session || !precisaRenovar(data.session.expires_at, Date.now()))
    return;
  await renovarComTrava({
    arm: AsyncStorage,
    dono,
    contexto,
    renovar: async () => {
      const { error } = await supabase.auth.refreshSession();
      if (error) throw error;
    },
    reler: async () => {
      await supabase.auth.getSession();
    },
  });
}

const DONO_FRENTE = `frente-${Math.random().toString(36).slice(2)}`;

/** Com o app na frente, confere a cada minuto. No fundo os timers param (arq §1.2). */
export function iniciarRenovacaoNaFrente(): () => void {
  let timer: ReturnType<typeof setInterval> | null = null;
  const conferir = () =>
    void renovarSeNecessario("frente", DONO_FRENTE).catch(() => {});
  const ligar = () => {
    if (timer) return;
    conferir();
    timer = setInterval(conferir, 60_000);
  };
  const desligar = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  if (AppState.currentState === "active") ligar();
  const sub = AppState.addEventListener("change", (s) =>
    s === "active" ? ligar() : desligar(),
  );
  return () => {
    desligar();
    sub.remove();
  };
}
