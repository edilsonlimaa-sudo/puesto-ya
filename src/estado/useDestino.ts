// Junta o que a rotaPara precisa (config, sessão, estado_atual, C5) e devolve o destino.
// Usado pelo index (boot) e pela guarda de cada grupo de telas.
import { useQuery } from "@tanstack/react-query";
import * as Application from "expo-application";
import Constants from "expo-constants";
import { useEffect, useState } from "react";

import { useConfig, useEstado } from "@/api/consultas";
import { ErroSemSessao, ErroSemSinal } from "@/api/resposta";
import { supabase } from "@/api/supabase";
import { lerC5Ok } from "@/local/c5";
import { lerE1Vistas } from "@/local/estrelas";
import { lerVerificacaoLocal } from "@/local/verificacao";

import { rotaPara, type Destino } from "./rotas";

export type ResultadoDestino =
  | { status: "carregando" }
  | { status: "erro"; tipo: "semSinal" | "erro" }
  | { status: "ok"; destino: Destino };

export const VERSAO_APP =
  Application.nativeApplicationVersion ??
  Constants.expoConfig?.version ??
  "0.0.0";

/** true/false quando o supabase-js respondeu; null antes. */
export function useTemSessao(): boolean | null {
  const [tem, setTem] = useState<boolean | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setTem(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) =>
      setTem(!!sessao),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return tem;
}

function tipoErro(e: unknown): "semSinal" | "erro" {
  return e instanceof ErroSemSinal ? "semSinal" : "erro";
}

export function useDestino(): ResultadoDestino {
  const config = useConfig();
  const temSessao = useTemSessao();
  const estado = useEstado({ habilitado: temSessao === true });
  const c5 = useQuery({
    queryKey: ["c5"],
    queryFn: lerC5Ok,
    staleTime: Infinity,
  });
  // Quem grava as marcas invalida ["verificacaoLocal"] (servicos/fotosVerificacao.ts, V7).
  const vLocal = useQuery({
    queryKey: ["verificacaoLocal"],
    queryFn: lerVerificacaoLocal,
    staleTime: Infinity,
  });
  // Quem mostra a E1 grava com marcarE1Vista e invalida ["e1Vistas"] (PY-326).
  const e1Vistas = useQuery({
    queryKey: ["e1Vistas"],
    queryFn: lerE1Vistas,
    staleTime: Infinity,
  });

  // Conta apagada ou sessão inválida no servidor: sai e volta à C1.
  const semSessaoNoServidor = estado.error instanceof ErroSemSessao;
  useEffect(() => {
    if (semSessaoNoServidor) void supabase.auth.signOut({ scope: "local" });
  }, [semSessaoNoServidor]);

  if (config.isError) return { status: "erro", tipo: tipoErro(config.error) };
  if (config.isPending || temSessao === null || c5.isPending)
    return { status: "carregando" };

  const versaoMinima = config.data.config.versao_minima;
  // A versão vem antes da sessão (spec §1.4 item 1): dá para decidir sem o estado.
  if (!temSessao || semSessaoNoServidor) {
    return {
      status: "ok",
      destino: rotaPara({
        versaoApp: VERSAO_APP,
        versaoMinima,
        temSessao: false,
        estado: null,
        c5Ok: !!c5.data,
      }),
    };
  }
  if (estado.isError) return { status: "erro", tipo: tipoErro(estado.error) };
  if (estado.isPending || vLocal.isPending || e1Vistas.isPending)
    return { status: "carregando" };

  return {
    status: "ok",
    destino: rotaPara({
      versaoApp: VERSAO_APP,
      versaoMinima,
      temSessao: true,
      estado: estado.data,
      c5Ok: !!c5.data,
      verificacaoLocal: vLocal.data,
      e1Vistas: e1Vistas.data,
    }),
  };
}
