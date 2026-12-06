// Apartados das últimas 24 h, com o nome da outra pessoa (estado_atual com viagens).
// Usado pela C6 ("Reportar un viaje de hoy") e pela C7 ("Sobre María").
import { useQuery } from "@tanstack/react-query";

export function useViagens(habilitado = true) {
  return useQuery({
    queryKey: ["viagens"],
    enabled: habilitado,
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.estadoAtual(true);
      if (!r.ok) throw new Error(r.erro);
      return r.viagens ?? [];
    },
  });
}
