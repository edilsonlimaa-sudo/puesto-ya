// Tela provisória de uma rota que ainda não foi feita. Some quando a trilha entrega a tela.
import { EstadoTela } from "./EstadoTela";

export function EmConstrucao({
  codigo,
  escuro,
}: {
  codigo: string;
  escuro?: boolean;
}) {
  return (
    <EstadoTela tipo="vazio" titulo={codigo} texto="(LOCAL)" escuro={escuro} />
  );
}
