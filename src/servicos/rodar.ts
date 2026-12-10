// Ciclo do chofer rodando (arq §9.5; spec CH1, CH3, §1.4 item 6; D-058). Dono: trilha Chofer.
// O GPS, o ping e a notificação fixa são da base (servicoRodando.ts): daqui só se
// chama ligarEnvio / desligarEnvio / estaRodandoAqui. Nunca rpc.ping nem expo-location.
// atualizarFixa depois de cada atualizar_rodar (sentido, assentos).
import { useEffect, useRef } from "react";
import * as Speech from "expo-speech";
import { AppState } from "react-native";
import { create } from "zustand";

import { CHAVES, queryClient } from "@/api/consultas";
import { ErroSemSinal, ErroSuspenso } from "@/api/resposta";
import type {
  EstadoAtual,
  ApartadoChofer,
  OperacaoRodar,
  PedidoChofer,
  RespostaErro,
  RespostaOk,
  SessaoEstado,
  Sentido,
} from "@/api/tipos";
import { falhaTrayecto, type FalhaTrayecto } from "@/api/resposta";
import { faltaPassoEssencial } from "@/componentes/chofer/letreiro";
import {
  DESHACER_MS,
  movsDoDelta,
  somarMov,
  type MovAssento,
} from "@/componentes/chofer/assentos";
import type { FimPedido } from "@/componentes/chofer/pedido";
import { decidirReabertura } from "@/componentes/chofer/rodarLogica";
import { fabricante, passoLocalizacao } from "@/estado/preparar";
import { t } from "@/textos/es";
import { avisos } from "@/textos/es/avisos";

import { aoDecidir } from "./caixaAvisos";
import { lerPosicaoAtual } from "./localizacao";
import {
  lerAvisos,
  lerBateria,
  lerLocalizacao,
  nomeFabricante,
} from "./permissoes";
import { semAvenida } from "./notificacaoAviso";
import { tirarAviso } from "./notificacoes";
import { sessaoAcabou } from "./rodandoLogica";
import {
  aoPing,
  atualizarFixa,
  desligarEnvio,
  estaRodandoAqui,
  ligarEnvio,
} from "./servicoRodando";

/** Este JS já ligou o envio (Salir a rodar ou reabertura): sem "Volviste". */
let rodandoNesteJs = false;

export type ResultadoIniciar =
  | { tipo: "ok" }
  /** falta um passo essencial da C5 (spec CH1 "Falta permissão") */
  | { tipo: "c5" }
  /** o servidor recusou: a tela lê com falhaTrayecto (api/resposta.ts) */
  | { tipo: "recusa"; resposta: RespostaErro }
  | { tipo: "semSinal" }
  /** permissão dada e o GPS sem leitura (desligado no aparelho) */
  | { tipo: "semPosicao" }
  | { tipo: "erro" };

/** Os passos essenciais da C5 continuam valendo agora? (relê as permissões) */
export async function faltaC5(): Promise<boolean> {
  const [localizacao, avisos, bateria] = await Promise.all([
    lerLocalizacao(),
    lerAvisos(),
    lerBateria(),
  ]);
  return faltaPassoEssencial({
    localizacao,
    avisos,
    bateria,
    marca: fabricante(nomeFabricante()),
  });
}

/** Grava a sessão no estado do Query: a rotaPara leva à tela certa (CH3/CH1). */
function gravarSessao(sessao: SessaoEstado | null): void {
  queryClient.setQueryData<RespostaOk<EstadoAtual>>(CHAVES.estado, (antes) =>
    antes ? { ...antes, sessao } : antes,
  );
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
}

/**
 * [Salir a rodar] (CH1): confere a C5 → posição → sair_a_rodar → liga o envio.
 * Com a sessão no estado, a guarda de rota leva à CH3. D-090: com um trayecto da lista dele.
 */
export async function iniciarRodar(l: {
  trayectoId: string;
  sentido: Sentido;
  livres: number;
}): Promise<ResultadoIniciar> {
  if (await faltaC5()) return { tipo: "c5" };
  const pos = await lerPosicaoAtual();
  if (!pos) return { tipo: "semPosicao" };

  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.sairARodar({
      trayectoId: l.trayectoId,
      sentido: l.sentido,
      livres: l.livres,
      lat: pos.lat,
      lng: pos.lng,
    });
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" }; // o estado leva à C8
    return { tipo: "erro" };
  }
  if (!r.ok) return { tipo: "recusa", resposta: r };

  rodandoNesteJs = true;
  useVolviste.setState({ volviste: false }); // Salir novo: sem faixa velha
  useLocalizacaoPerdida.setState({ perdida: false });
  await ligarEnvio(r.sessao, r.proximo_intervalo);
  gravarSessao(r.sessao);
  return { tipo: "ok" };
}

// ── [Dejar de rodar] ────────────────────────────────────────────────────────

export type ResultadoParar =
  | { tipo: "ok" }
  /** alguém espera e não houve confirmação: a CH3 pergunta (spec CH3) */
  | { tipo: "temApartados" }
  | { tipo: "semSinal" }
  | { tipo: "erro" };

/**
 * [Dejar de rodar] (CH3, A9): deixar_de_rodar → desliga o GPS e a fixa → a sessão
 * `fora` no estado leva à CH1. `motivoSigues` só no [Dejar de rodar] do A9.
 */
export async function pararRodar(
  confirmado: boolean,
  motivoSigues?: "silencios" | "parado",
): Promise<ResultadoParar> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.deixarDeRodar(confirmado, motivoSigues);
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) {
      await desligarEnvio();
      rodandoNesteJs = false;
      useVolviste.setState({ volviste: false });
      limparPendente();
      return { tipo: "ok" }; // o estado leva à C8
    }
    return { tipo: "erro" };
  }
  if (!r.ok)
    return r.erro === "tem_apartados"
      ? { tipo: "temApartados" }
      : { tipo: "erro" };

  await desligarEnvio();
  rodandoNesteJs = false;
  useVolviste.setState({ volviste: false });
  limparPendente();
  gravarSessao(r.sessao);
  return { tipo: "ok" };
}

// ── Reabertura (spec §1.4 item 6; A11, D-058) ───────────────────────────────

/** "Volviste. Sigues rodando." pendente para a CH3. */
export const useVolviste = create<{
  volviste: boolean;
  limpar: () => void;
}>()((set) => ({
  volviste: false,
  limpar: () => set({ volviste: false }),
}));

/**
 * Acerta o envio com o estado do servidor: religa depois de o app ser morto (ou do
 * toque no A11) e quando volta à frente; desliga se a sessão acabou noutro lugar.
 */
export async function sincronizarEnvio(
  sessao: SessaoEstado | null,
  voltouAFrente = false,
): Promise<void> {
  const d = decidirReabertura({
    sessao,
    aqui: await estaRodandoAqui(),
    nesteJs: rodandoNesteJs,
    voltouAFrente,
  });
  if (d.acao === "ligar" && sessao) {
    rodandoNesteJs = true;
    if (d.volviste) useVolviste.setState({ volviste: true });
    await ligarComLocalizacao(sessao);
  } else if (d.acao === "desligar") {
    rodandoNesteJs = false;
    useVolviste.setState({ volviste: false });
    limparPendente();
    await desligarEnvio();
  }
}

// ── Localização perdida (PY-180; spec CH3 "Perdimos tu ubicación"; arq §9.5) ──

/** A permissão de localização sumiu com a sessão rodando: a CH3 mostra a faixa → C5. */
export const useLocalizacaoPerdida = create<{ perdida: boolean }>()(() => ({
  perdida: false,
}));

async function localizacaoOk(): Promise<boolean> {
  return passoLocalizacao(await lerLocalizacao(), "chofer") === "feito";
}

/** Liga o envio; sem permissão (revogada nos ajustes) o serviço não sobe: faixa. */
async function ligarComLocalizacao(sessao: SessaoEstado): Promise<void> {
  if (!(await localizacaoOk())) {
    useLocalizacaoPerdida.setState({ perdida: true });
    useVolviste.setState({ volviste: false }); // sem envio, "Sigues rodando" engana
    return;
  }
  try {
    await ligarEnvio(sessao);
    useLocalizacaoPerdida.setState({ perdida: false });
  } catch {
    useLocalizacaoPerdida.setState({ perdida: true });
  }
}

/**
 * Relê a permissão com a sessão rodando (voltar à frente, voltar da C5). Se ela voltou
 * depois de perdida, religa o envio aqui mesmo.
 */
export async function conferirLocalizacao(): Promise<void> {
  const sessao = queryClient.getQueryData<RespostaOk<EstadoAtual>>(
    CHAVES.estado,
  )?.sessao;
  if (!sessao || sessao.estado !== "rodando" || !rodandoNesteJs) return;
  const estava = useLocalizacaoPerdida.getState().perdida;
  if (!(await localizacaoOk())) {
    useLocalizacaoPerdida.setState({ perdida: true });
    return;
  }
  if (estava) await ligarComLocalizacao(sessao);
}

/**
 * No layout do chofer: a cada mudança da sessão e ao voltar à frente.
 * `undefined` = o estado ainda não chegou: não decide nada.
 */
export function useCicloRodar(sessao: SessaoEstado | null | undefined): void {
  const ref = useRef(sessao);
  useEffect(() => {
    ref.current = sessao; // antes dos efeitos abaixo (mesma ordem)
  });
  const chave =
    sessao === undefined ? undefined : `${sessao?.id}:${sessao?.estado}`;
  useEffect(() => {
    if (chave !== undefined) void sincronizarEnvio(ref.current ?? null);
  }, [chave]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && ref.current !== undefined)
        void sincronizarEnvio(ref.current, true).then(conferirLocalizacao);
    });
    return () => sub.remove();
  }, []);
  // O ping disse que a sessão acabou (suspenso, encerrada noutro lugar): o envio
  // já se desligou; relê o estado para a guarda de rota sair da CH3.
  // Seq mais novo que o do estado (ação da notificação fixa, apartado): relê também.
  useEffect(
    () =>
      aoPing((r) => {
        if (!r.ignorado)
          useDistancias.setState(
            Object.fromEntries(
              r.distancias.map((d) => [d.apartado_id, d.distancia_m]),
            ),
            true,
          );
        if (sessaoAcabou(r)) {
          rodandoNesteJs = false;
          useVolviste.setState({ volviste: false });
          limparPendente();
        } else if (r.ignorado || !ref.current || r.seq <= ref.current.seq) {
          return;
        }
        void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      }),
    [],
  );
  // Avisos do chofer mudam o pedido ou os apartados: relê o estado.
  useEffect(
    () =>
      aoDecidir((d) => {
        const tipo = d.aviso?.tipo;
        // pedido (A2–A4) e apartados (A5–A10): a CH2 e os cartões leem o estado
        if (tipo && /^A([2-9]|10)$/.test(tipo))
          void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
        // A5 e A8 também aparecem escritos na CH3 (a voz é da notificação)
        if (d.aviso && d.rodarEfeitos) {
          const nome =
            typeof d.aviso.dados.nome === "string" ? d.aviso.dados.nome : null;
          if (tipo === "A5") mostrarFaixaCH3(avisos.a5(nome));
          else if (tipo === "A8") mostrarFaixaCH3(avisos.a8(nome));
        }
      }),
    [],
  );
}

// ── CH3: sentido, assentos, [Lleno] (spec CH3; arq §4.2 atualizar_rodar) ───────

export type ResultadoAcao =
  | { tipo: "ok" }
  /** trocar o sentido com alguém esperando: a CH3 pergunta (PY-177) */
  | { tipo: "temApartados" }
  | { tipo: "semSinal" }
  | { tipo: "erro" };

async function atualizar(o: OperacaoRodar): Promise<ResultadoAcao> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.atualizarRodar(o);
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" }; // o estado leva à C8
    return { tipo: "erro" };
  }
  if (!r.ok) {
    if (r.erro === "tem_apartados") return { tipo: "temApartados" };
    // estado_mudou (tela velha): redesenha com o estado real, sem erro na tela
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
    return r.erro === "estado_mudou" ? { tipo: "ok" } : { tipo: "erro" };
  }
  gravarSessao(r.sessao);
  if (r.sessao) void atualizarFixa(r.sessao);
  return { tipo: "ok" };
}

export type ResultadoTrayecto =
  | ResultadoAcao
  /** em_movimento, tem_apartados, indisponivel…: a CH3 mostra a frase de t.chofer.ch3.cambiarTrayecto */
  | { tipo: "recusa"; falha: FalhaTrayecto };

/**
 * CH3, parado: troca para outro trayecto da lista dele (D-094; atualizar_rodar("trayecto")).
 * Quem sabe se está parado é o servidor (em_movimento). Com alguém esperando: tem_apartados.
 */
export async function trocarTrayecto(
  trayectoId: string,
  sentido: Sentido,
): Promise<ResultadoTrayecto> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.atualizarRodar({
      op: "trayecto",
      dados: { trayecto_id: trayectoId, sentido },
    });
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" };
    return { tipo: "erro" };
  }
  if (!r.ok) {
    if (r.erro === "estado_mudou") {
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      return { tipo: "ok" };
    }
    return { tipo: "recusa", falha: falhaTrayecto(r) };
  }
  gravarSessao(r.sessao);
  if (r.sessao) void atualizarFixa(r.sessao);
  return { tipo: "ok" };
}

/** [Cambiar a …]: troca o sentido. */
export function trocarSentido(confirmado = false): Promise<ResultadoAcao> {
  return atualizar({ op: "sentido", dados: { confirmado } });
}

/** [Lleno]: todos os Libre → Ocupado; apartados não mudam (D-051). */
export function marcarLleno(): Promise<ResultadoAcao> {
  limparAssentos(); // o Lleno já cobre o toque pendente (apartados não mudam)
  return atualizar({
    op: "assentos",
    dados: { mov: "lleno", origem: "lleno" },
  });
}

// Toque no assento: a tela muda na hora e o envio espera 5 s pelo Deshacer
// (arq §9.6). Deshacer não chama o servidor; ir para o fundo envia na hora.

interface Pendente {
  /** +1 = alguém se montou; ainda não enviado */
  delta: number;
  enviando: boolean;
  /** o envio falhou: o assento voltou ao do servidor */
  falha: "semSinal" | "erro" | null;
}

export const useAssentoPendente = create<Pendente>()(() => ({
  delta: 0,
  enviando: false,
  falha: null,
}));

let relogio: ReturnType<typeof setTimeout> | null = null;

function pararRelogio(): void {
  if (relogio) clearTimeout(relogio);
  relogio = null;
}

function limparAssentos(): void {
  pararRelogio();
  useAssentoPendente.setState({ delta: 0, falha: null });
}

/** Fim do rodar: nada pendente fica para a próxima sessão. */
function limparPendente(): void {
  limparAssentos();
  pararRelogioApartado();
  useApartadoPendente.setState({ apartado: null, falha: null });
}

export function tocarAssento(sessao: SessaoEstado, mov: MovAssento): void {
  const p = useAssentoPendente.getState();
  if (p.enviando) return;
  const delta = somarMov(sessao, p.delta, mov);
  useAssentoPendente.setState({ delta, falha: null });
  pararRelogio();
  if (delta !== 0)
    relogio = setTimeout(() => void enviarAssentos(), DESHACER_MS);
}

export function desfazerAssento(): void {
  if (useAssentoPendente.getState().enviando) return;
  limparPendente();
}

/** Manda o toque pendente agora (venceu o Deshacer ou o app foi para o fundo). */
export async function enviarAssentos(): Promise<void> {
  pararRelogio();
  const p = useAssentoPendente.getState();
  const m = movsDoDelta(p.delta);
  if (!m || p.enviando) return;
  useAssentoPendente.setState({ enviando: true });
  const passo = m.mov === "montou" ? 1 : -1;
  let falha: Pendente["falha"] = null;
  for (let i = 0; i < m.n; i++) {
    const r = await atualizar({
      op: "assentos",
      dados: { mov: m.mov, origem: "tela" },
    });
    if (r.tipo === "semSinal" || r.tipo === "erro") {
      falha = r.tipo;
      break;
    }
    // a sessão gravada já tem este mov: tira do pendente para não contar duas vezes
    useAssentoPendente.setState((s) => ({ delta: s.delta - passo }));
  }
  useAssentoPendente.setState({ delta: 0, enviando: false, falha });
}

// ── CH2: resposta ao pedido dentro do app (spec CH2; arq §4.5) ─────────────────

/** [Sí, paso] / [No] da CH2. O resultado vira a mensagem de 2 s ou fecha. */
export async function responderPedido(
  pedido: PedidoChofer,
  resposta: "si" | "no",
): Promise<FimPedido> {
  void tirarAviso(pedido.id);
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.responderPedido(pedido.id, resposta);
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "some" }; // o estado leva à C8
    return { tipo: "erro" };
  } finally {
    void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  }
  if (!r.ok) {
    if (r.erro === "vencido") return { tipo: "vencidoResposta" };
    if (r.erro === "sem_puestos") return { tipo: "semPuestos" };
    if (r.erro === "estado_mudou") return { tipo: "cancelado" };
    return { tipo: "erro" };
  }
  if (resposta === "no" || !r.apartado) return { tipo: "some" };
  const a = r.apartado;
  repetirApartado(a);
  return {
    tipo: "listo",
    nome: a.nome,
    esquina: a.esquina_nome,
    referencia: a.referencia,
  };
}

function falar(frase: string): void {
  try {
    Speech.stop();
    Speech.speak(frase, { language: "es-419" });
  } catch {
    // sem motor de voz: a tela já mostra
  }
}

/** "María te espera en Orinoco con Juncal, frente a la farmacia." (Sí e [Repetir]) */
export function repetirApartado(
  a: Pick<ApartadoChofer, "nome" | "esquina_nome" | "referencia">,
): void {
  falar(
    t.chofer.ch2.vozTeEspera(
      a.nome,
      a.esquina_nome ? semAvenida(a.esquina_nome) : avisos.voz.semEsquina,
      a.referencia
        ? a.referencia.charAt(0).toLowerCase() + a.referencia.slice(1)
        : null,
    ),
  );
}

// ── CH3: apartados (PY-117; spec CH3; D-044/L-07) ──────────────────────────────

/** Distâncias do último ping (mais novas que as do estado). */
export const useDistancias = create<Record<string, number | null>>()(
  () => ({}),
);

interface ApartadoPendente {
  /** apartado fechado pelo toque, esperando o Deshacer */
  apartado: { id: string; nome: string | null; puestos: number } | null;
  enviando: boolean;
  falha: "semSinal" | "erro" | null;
}

export const useApartadoPendente = create<ApartadoPendente>()(() => ({
  apartado: null,
  enviando: false,
  falha: null,
}));

let relogioApartado: ReturnType<typeof setTimeout> | null = null;

function pararRelogioApartado(): void {
  if (relogioApartado) clearTimeout(relogioApartado);
  relogioApartado = null;
}

/**
 * Toque no assento Apartado: fecha o apartado inteiro (os N assentos viram Ocupado
 * na hora). O envio espera 5 s; Deshacer cancela sem chamar o servidor.
 */
export function tocarApartado(a: ApartadoChofer): void {
  const p = useApartadoPendente.getState();
  if (p.enviando) return;
  // outro apartado já esperando: manda esse antes (um Deshacer por vez)
  if (p.apartado && p.apartado.id !== a.id) void enviarApartado();
  if (useApartadoPendente.getState().enviando) return;
  pararRelogioApartado();
  useApartadoPendente.setState({
    apartado: { id: a.id, nome: a.nome, puestos: a.puestos },
    falha: null,
  });
  relogioApartado = setTimeout(() => void enviarApartado(), DESHACER_MS);
}

export function desfazerApartado(): void {
  if (useApartadoPendente.getState().enviando) return;
  pararRelogioApartado();
  useApartadoPendente.setState({ apartado: null, falha: null });
}

/** Venceu o Deshacer (ou o app foi para o fundo): acao_apartado(subiu). */
export async function enviarApartado(): Promise<void> {
  pararRelogioApartado();
  const { apartado, enviando } = useApartadoPendente.getState();
  if (!apartado || enviando) return;
  useApartadoPendente.setState({ enviando: true });
  const { rpc } = await import("@/api/rpc");
  let falha: ApartadoPendente["falha"] = null;
  try {
    const r = await rpc.acaoApartado(apartado.id, { acao: "subiu" });
    if (r.ok && r.sessao) {
      gravarSessao(r.sessao);
      void atualizarFixa(r.sessao);
    }
    // estado_mudou (já fechado por ela, cancelado): o estado relido mostra o real
  } catch (e) {
    if (e instanceof ErroSemSinal) falha = "semSinal";
    else if (!(e instanceof ErroSuspenso)) falha = "erro";
  }
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  useApartadoPendente.setState({ apartado: null, enviando: false, falha });
}

// ── CH3: ⋮, [Llegué] e A10 (PY-177, PY-335; spec CH3; D-048, D-089) ──────────────

/** Faixa de um momento na CH3 (A5, A8, "Listo. Ese puesto quedó libre."). */
export const useFaixaCH3 = create<{ texto: string | null }>()(() => ({
  texto: null,
}));
let relogioFaixa: ReturnType<typeof setTimeout> | null = null;
/** 10 s, como a do pedido perdido (a spec não diz quanto). */
export function mostrarFaixaCH3(texto: string): void {
  if (relogioFaixa) clearTimeout(relogioFaixa);
  useFaixaCH3.setState({ texto });
  relogioFaixa = setTimeout(
    () => useFaixaCH3.setState({ texto: null }),
    10_000,
  );
}

/**
 * [Llegué] (D-089): a passageira recebe "José llegó" e o cartão passa a "Llegaste…" com
 * [María se montó] e [No estaba]. `longe`: o servidor ainda vê o carro longe do pino.
 */
export async function llegue(
  apartadoId: string,
): Promise<ResultadoAcao | { tipo: "longe" }> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.llegue(apartadoId);
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" }; // o estado leva à C8
    return { tipo: "erro" };
  }
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  if (r.ok || r.erro === "estado_mudou") return { tipo: "ok" };
  return r.erro === "longe" ? { tipo: "longe" } : { tipo: "erro" };
}

/** A9 e A10 já respondidos aqui, por `aviso_id` (o aviso continua na caixa até vencer). */
export const useRespondidos = create<Record<string, true>>()(() => ({}));
function marcarRespondido(avisoId: string): void {
  useRespondidos.setState({ [avisoId]: true });
}

/**
 * A9 "¿Sigues rodando?" dentro do app (spec CH3): [Sí] zera os silêncios;
 * [Dejar de rodar] confirma (é a resposta ao A9, sem perguntar de novo).
 */
export async function responderSigues(
  a9: { avisoId: string; entidadeId: string; motivo?: "silencios" | "parado" },
  resposta: "si" | "dejar",
): Promise<ResultadoAcao> {
  const r =
    resposta === "si"
      ? await atualizar({ op: "sigues", dados: { motivo: a9.motivo } })
      : await pararRodar(true, a9.motivo);
  if (r.tipo === "semSinal" || r.tipo === "erro") return r;
  marcarRespondido(a9.avisoId);
  void tirarAviso(a9.entidadeId);
  return { tipo: "ok" };
}

export type AcaoChofer =
  "nao_estava" | "nao_vou_poder_passar" | "vencido_si" | "vencido_no";

/**
 * [No estaba], ⋮ [Sí, avisar] e o A10 [Sí]/[No]. `estado_mudou` (ela já se montou,
 * cancelou, o apartado venceu) não é erro: o estado relido mostra o que houve.
 */
export async function acaoChofer(
  apartadoId: string,
  acao: AcaoChofer,
  /** do A10, para não perguntar de novo */
  avisoId?: string,
): Promise<ResultadoAcao> {
  const { rpc } = await import("@/api/rpc");
  let r;
  try {
    r = await rpc.acaoApartado(apartadoId, { acao });
  } catch (e) {
    if (e instanceof ErroSemSinal) return { tipo: "semSinal" };
    if (e instanceof ErroSuspenso) return { tipo: "ok" }; // o estado leva à C8
    return { tipo: "erro" };
  }
  if (avisoId) marcarRespondido(avisoId);
  void tirarAviso(apartadoId);
  void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
  if (!r.ok)
    return r.erro === "estado_mudou" ? { tipo: "ok" } : { tipo: "erro" };
  if (r.sessao) {
    gravarSessao(r.sessao);
    void atualizarFixa(r.sessao);
  }
  if (acao === "nao_estava" || acao === "nao_vou_poder_passar")
    mostrarFaixaCH3(t.chofer.ch3.puestoLibre);
  return { tipo: "ok" };
}

/** "Se te pasó un pedido. No pasa nada." na CH3 depois que o tempo acabou. */
export const usePedidoPerdido = create<{ visivel: boolean }>()(() => ({
  visivel: false,
}));
let relogioPerdido: ReturnType<typeof setTimeout> | null = null;
/** Faixa por 10 s (a spec não diz quanto; some antes se outro pedido chegar). */
export function marcarPedidoPerdido(): void {
  if (relogioPerdido) clearTimeout(relogioPerdido);
  usePedidoPerdido.setState({ visivel: true });
  relogioPerdido = setTimeout(
    () => usePedidoPerdido.setState({ visivel: false }),
    10_000,
  );
}
