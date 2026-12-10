// TanStack Query (arq §9.3): o estado do servidor mora aqui, e só aqui.
// Realtime e push (trilhas) só fazem setQueryData/invalidate em CHAVES.estado.
import NetInfo from "@react-native-community/netinfo";
import {
  focusManager,
  onlineManager,
  QueryClient,
  useQuery,
} from "@tanstack/react-query";
import { AppState, Platform } from "react-native";

import { useLocal } from "@/estado/store";

export const CHAVES = {
  estado: ["estado"] as const,
  config: ["config"] as const,
  /** R12: os trayectos do chofer (CH1, CH1a/CH1b, CH3, C6 "Mis trayectos") */
  meusTrayectos: ["chofer", "meusTrayectos"] as const,
};

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 5_000 },
    mutations: { retry: 0 }, // sem filas nem repetição de ações (R7, D-053)
  },
});

/** Liga foco (AppState) e rede (NetInfo) ao Query e ao store. Devolve o desligar. */
export function configurarConsultas(): () => void {
  const desligarRede = NetInfo.addEventListener((s) => {
    const online = s.isConnected !== false && s.isInternetReachable !== false;
    useLocal.getState().definirOnline(online);
    onlineManager.setOnline(online);
  });
  const subFoco =
    Platform.OS === "web"
      ? null
      : AppState.addEventListener("change", (s) =>
          focusManager.setFocused(s === "active"),
        );
  return () => {
    desligarRede();
    subFoco?.remove();
  };
}

// Os hooks importam rpc.ts sob demanda para este módulo não puxar o cliente
// Supabase (e a exigência de variáveis de ambiente) nos testes.
export function useEstado(opcoes: { habilitado?: boolean } = {}) {
  return useQuery({
    queryKey: CHAVES.estado,
    enabled: opcoes.habilitado ?? true,
    queryFn: async () => {
      const { rpc } = await import("./rpc");
      const r = await rpc.estadoAtual();
      if (!r.ok) throw new Error(r.erro);
      return r;
    },
  });
}

export function useConfig() {
  return useQuery({
    queryKey: CHAVES.config,
    refetchInterval: 10 * 60_000, // spec §5.1: ao abrir e a cada 10 min
    queryFn: async () => {
      const { rpc } = await import("./rpc");
      const r = await rpc.configApp();
      if (!r.ok) throw new Error(r.erro);
      return r;
    },
  });
}

/**
 * R12 · os trayectos do chofer, do último usado para o mais antigo, SEM os ocultos pelo
 * fundador (somem sem aviso, spec CH1). Quem cria, entra, sai ou roda invalida
 * CHAVES.meusTrayectos.
 */
export function useMeusTrayectos(opcoes: { habilitado?: boolean } = {}) {
  return useQuery({
    queryKey: CHAVES.meusTrayectos,
    enabled: opcoes.habilitado ?? true,
    queryFn: async () => {
      const { rpc } = await import("./rpc");
      const r = await rpc.meusTrayectos();
      if (!r.ok) throw new Error(r.erro);
      return r.trayectos.filter((x) => !x.oculto);
    },
  });
}
