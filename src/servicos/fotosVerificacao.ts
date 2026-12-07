// Fotos da verificação no celular e o envio (spec V, V6; D-080).
// - Cada foto fica na área privada do app (nunca na galeria) até o [Enviar] dar certo.
// - [Enviar]: marca o envio pendente, sobe as peças que o servidor ainda não tem (upsert no
//   bucket privado) e chama enviar_verificacao. Caiu no meio: as fotos ficam, a marca fica,
//   a rotaPara reabre a V6 em "Sin señal…" e o próximo [Enviar] completa o que falta.
// - Não é fila automática (R7, D-053): só envia no toque.
// Na web (prints da trilha) as fotos ficam só em memória.
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";

import { CHAVES, queryClient } from "@/api/consultas";
import { rpc } from "@/api/rpc";
import { supabase } from "@/api/supabase";
import type { Peca, Verificacao } from "@/api/tipos";
import { marcarEnvioPendente, marcarV7Vista } from "@/local/verificacao";

import {
  BUCKET,
  caminhoNoBucket,
  planoEnvio,
  tipoFalhaEnvio,
} from "./fotosLogica";

const PECAS: Peca[] = ["cedula", "selfie", "licencia", "carro", "perfil"];

// ── Onde as fotos ficam até o envio ─────────────────────────────────────────
interface Armazem {
  guardar(vid: string, peca: Peca, uriTemp: string): Promise<string>;
  uri(vid: string, peca: Peca): string | null;
  listar(vid: string): Peca[];
  bytes(vid: string, peca: Peca): Promise<ArrayBuffer>;
  apagar(vid: string): void;
}

const nativo: Armazem = {
  async guardar(vid, peca, uriTemp) {
    const pasta = new Directory(Paths.document, "verificacao", vid);
    pasta.create({ intermediates: true, idempotent: true });
    const destino = new File(pasta, `${peca}.jpg`);
    if (destino.exists) destino.delete();
    new File(uriTemp).move(destino);
    return destino.uri;
  },
  uri(vid, peca) {
    const f = new File(Paths.document, "verificacao", vid, `${peca}.jpg`);
    return f.exists ? f.uri : null;
  },
  listar(vid) {
    return PECAS.filter((p) => nativo.uri(vid, p) !== null);
  },
  bytes(vid, peca) {
    return new File(
      Paths.document,
      "verificacao",
      vid,
      `${peca}.jpg`,
    ).arrayBuffer();
  },
  apagar(vid) {
    const pasta = new Directory(Paths.document, "verificacao", vid);
    if (pasta.exists) pasta.delete();
  },
};

const memoria = new Map<string, string>();
const web: Armazem = {
  async guardar(vid, peca, uriTemp) {
    memoria.set(`${vid}/${peca}`, uriTemp);
    return uriTemp;
  },
  uri: (vid, peca) => memoria.get(`${vid}/${peca}`) ?? null,
  listar: (vid) => PECAS.filter((p) => memoria.has(`${vid}/${p}`)),
  async bytes(vid, peca) {
    return (await fetch(memoria.get(`${vid}/${peca}`)!)).arrayBuffer();
  },
  apagar(vid) {
    for (const p of PECAS) memoria.delete(`${vid}/${p}`);
  },
};

const armazem: Armazem = Platform.OS === "web" ? web : nativo;

// ── API das telas ────────────────────────────────────────────────────────────
/** [Usar esta]: guarda a foto já reduzida (servicos/camera.prepararFoto) para esta verificação. */
export function guardarFoto(
  verificacaoId: string,
  peca: Peca,
  uri: string,
): Promise<string> {
  return armazem.guardar(verificacaoId, peca, uri);
}

/** URI local para a prévia ou null. */
export function fotoLocal(verificacaoId: string, peca: Peca): string | null {
  return armazem.uri(verificacaoId, peca);
}

/** Peças já tiradas neste celular (para "Te faltan 2 fotos." e retomar na primeira que falta). */
export function fotosLocais(verificacaoId: string): Peca[] {
  return armazem.listar(verificacaoId);
}

export type ResultadoEnvio =
  | { ok: true; verificacao: Verificacao }
  /** Peças pedidas que o celular não tem (app reinstalado, troca de celular): refazer. */
  | { ok: false; motivo: "faltam"; pecas: Peca[] }
  | { ok: false; motivo: "semSinal" | "erroServidor" }
  /** A verificação já não está em rascunho (outro aparelho enviou, ou foi decidida). */
  | { ok: false; motivo: "estadoMudou" };

function atualizarEstado() {
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  void queryClient.invalidateQueries({ queryKey: ["verificacaoLocal"] });
}

/**
 * [Enviar] da V6 (e da V5/V6 nas trocas). `v` é a verificação em rascunho do estado_atual.
 * `aoProgredir(n, total)` alimenta "Enviando tus fotos… 2 de 5".
 */
export async function enviarFotos(
  v: Verificacao,
  aoProgredir: (n: number, total: number) => void = () => {},
): Promise<ResultadoEnvio> {
  if (v.estado !== "rascunho") return { ok: false, motivo: "estadoMudou" };
  const plano = planoEnvio(v.pecas_faltando ?? [], armazem.listar(v.id));
  if (plano.tipo === "faltamNoCelular")
    return { ok: false, motivo: "faltam", pecas: plano.pecas };

  await marcarEnvioPendente(v.id);
  void queryClient.invalidateQueries({ queryKey: ["verificacaoLocal"] });
  try {
    const total = plano.pecas.length;
    aoProgredir(0, total);
    for (const [i, peca] of plano.pecas.entries()) {
      const bytes = await armazem.bytes(v.id, peca);
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(caminhoNoBucket(v.pasta, peca), bytes, {
          contentType: "image/jpeg",
          upsert: true,
        });
      if (error) return { ok: false, motivo: tipoFalhaEnvio(error) };
      aoProgredir(i + 1, total);
    }
    const r = await rpc.enviarVerificacao(v.id);
    if (!r.ok) {
      if (r.erro === "estado_mudou") {
        await marcarEnvioPendente(null);
        atualizarEstado();
        return { ok: false, motivo: "estadoMudou" };
      }
      return { ok: false, motivo: "erroServidor" };
    }
    armazem.apagar(v.id);
    await marcarEnvioPendente(null);
    atualizarEstado();
    return { ok: true, verificacao: r.verificacao };
  } catch (e) {
    return { ok: false, motivo: tipoFalhaEnvio(e) };
  }
}

/** A V7 foi vista: na próxima abertura, só a faixa (spec §1.4 item 5). */
export async function registrarV7Vista(
  v: Pick<Verificacao, "id" | "tentativa">,
): Promise<void> {
  await marcarV7Vista(v);
  void queryClient.invalidateQueries({ queryKey: ["verificacaoLocal"] });
}
