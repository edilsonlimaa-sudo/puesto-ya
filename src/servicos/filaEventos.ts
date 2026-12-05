// Fila de eventos de métrica (arq §9.6, D-055). Só métrica: ações nunca entram
// numa fila (D-053). Sem React Native aqui: o armazenamento e o envio chegam por
// parâmetro (servicos/eventos.ts), para o Jest testar sem aparelho.
//
// - até 200 itens; passou disso, saem os mais velhos;
// - item com mais de 24 h sai (o servidor também recusaria);
// - envio em lotes de 50; o lote sai da fila quando o servidor responde, mesmo
//   com itens recusados (não há reenvio de item recusado);
// - sem sinal ou sem sessão: fica tudo e tenta de novo no próximo gatilho.
import type { EventoCliente } from "@/api/tipos";

export const FILA_MAX = 200;
export const FILA_VALIDADE_MS = 24 * 60 * 60 * 1000;
export const FILA_LOTE = 50;

export interface ItemFila extends EventoCliente {
  /** Só local: tira do buffer exatamente o que foi enviado. */
  id: string;
}

/** Tira os vencidos (ou com data ilegível) e corta nos 200 mais novos. */
export function podar(fila: ItemFila[], agoraMs: number): ItemFila[] {
  const limite = agoraMs - FILA_VALIDADE_MS;
  const validos = fila.filter((i) => {
    const ts = Date.parse(i.ts_cliente);
    return Number.isFinite(ts) && ts >= limite;
  });
  return validos.slice(-FILA_MAX);
}

export function adicionar(
  fila: ItemFila[],
  item: ItemFila,
  agoraMs: number,
): ItemFila[] {
  return podar([...fila, item], agoraMs);
}

export function semEnviados(fila: ItemFila[], ids: Set<string>): ItemFila[] {
  return fila.filter((i) => !ids.has(i.id));
}

export function paraEnvio(lote: ItemFila[]): EventoCliente[] {
  return lote.map(({ id: _id, ...evento }) => evento);
}

/** O que fazer com o lote quando o envio falha. */
export type Falha = "manter" | "descartar";

export interface DepsFila {
  ler: () => Promise<ItemFila[]>;
  gravar: (fila: ItemFila[]) => Promise<void>;
  /** Manda um lote; lança em falha. */
  enviar: (lote: EventoCliente[]) => Promise<void>;
  /** Rede, sessão e app na frente. */
  podeEnviar: () => Promise<boolean>;
  /** Sem sinal ou sem sessão → "manter"; lote que o servidor nunca aceitará → "descartar". */
  classificarFalha: (e: unknown) => Falha;
  agora: () => number;
  novoId: () => string;
}

export function criarFila(deps: DepsFila) {
  // Uma mudança por vez no armazenamento: registrar e enviar não se atropelam.
  let fio: Promise<unknown> = Promise.resolve();
  function emSerie<T>(f: () => Promise<T>): Promise<T> {
    const p = fio.then(f, f);
    fio = p.catch(() => undefined);
    return p;
  }

  let enviando: Promise<void> | null = null;

  async function registrar(evento: EventoCliente): Promise<void> {
    await emSerie(async () => {
      const item = { ...evento, id: deps.novoId() };
      await deps.gravar(adicionar(await deps.ler(), item, deps.agora()));
    });
  }

  async function enviarTudo(): Promise<void> {
    for (;;) {
      if (!(await deps.podeEnviar())) return;
      const fila = await emSerie(async () => {
        const podada = podar(await deps.ler(), deps.agora());
        await deps.gravar(podada);
        return podada;
      });
      const lote = fila.slice(0, FILA_LOTE);
      if (lote.length === 0) return;
      try {
        await deps.enviar(paraEnvio(lote));
      } catch (e) {
        if (deps.classificarFalha(e) === "manter") return;
      }
      const ids = new Set(lote.map((i) => i.id));
      await emSerie(async () =>
        deps.gravar(semEnviados(await deps.ler(), ids)),
      );
    }
  }

  let denovo = false;

  /**
   * Um envio por vez. Quem chama durante um envio espera o mesmo, e ele dá
   * mais uma volta no fim (o evento novo pode ter chegado depois da leitura).
   */
  function enviar(): Promise<void> {
    if (enviando) {
      denovo = true;
      return enviando;
    }
    enviando = (async () => {
      do {
        denovo = false;
        await enviarTudo();
      } while (denovo);
    })().finally(() => {
      enviando = null;
    });
    return enviando;
  }

  return { registrar, enviar };
}
