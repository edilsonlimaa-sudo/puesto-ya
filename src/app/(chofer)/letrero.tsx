// CH1 · Início do chofer por ruta (D-103), no molde da P1 do passageiro.
// Três passos na mesma tela:
//  · lista: "¿Qué ruta vas a rodar?", busca e o catálogo de rutas, sem raio (as mais
//    usadas primeiro); rodapé "¿No está tu ruta? Agrégala" (cadastro sem destaque);
//  · nova: as duas pontas, como no letreiro, com autocompletar; o servidor confere;
//  · pronto: o letreiro (ruta + sentido), sentido, puestos libres, carro e
//    [Salir a rodar]. Quem já rodou abre aqui, na última ruta ("Volta").
// Fase 2: cada placa mostra quanta gente espera agora em cada sentido; as com gente
// esperando vêm primeiro (ordem do servidor).
// Até aprovar a verificação (D-080), [Salir a rodar] fica desligado e o toque explica por quê.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal, ErroServidor } from "@/api/resposta";
import type { Ruta } from "@/api/tipos";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { BotaoTravado } from "@/componentes/cadastro/BotaoTravado";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import {
  type Campo,
  errosLocais,
  type ErroPonta,
  falhaDoServidor,
  type Letreiro,
  limitarLivres,
  linhaCarro,
  podeSair,
  sugestoesVisiveis,
} from "@/componentes/chofer/letreiro";
import { PlacaLetreiro } from "@/componentes/chofer/PlacaLetreiro";
import {
  estadoRutas,
  linhasEsperando,
  pontaDaBusca,
  type RutaEscolhida,
  rutaInicial,
} from "@/componentes/chofer/rutas";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import { Logo } from "@/componentes/Logo";
import { cor, espaco, raio } from "@/componentes/tema";
import { useLocal } from "@/estado/store";
import { contaLiberada } from "@/estado/verificacao";
import { lerPosicaoAtual } from "@/servicos/localizacao";
import { lerLocalizacao } from "@/servicos/permissoes";
import { iniciarRodar } from "@/servicos/rodar";
import { t } from "@/textos/es";

const tx = t.chofer.ch1;
const FRASE_ERRO: Record<ErroPonta, string> = {
  iguais: tx.iguais,
  longa: tx.longa,
  bloqueado: tx.bloqueado,
};
const ATUALIZA_RUTAS_MS = 30_000;

type Estado = NonNullable<ReturnType<typeof useEstado>["data"]>;
type Passo = "lista" | "nova" | "pronto";

/** Posição para o autocompletar e o lugar da ruta nova: só se já há permissão ou simulação. */
async function posicaoParaLista() {
  const perm = await lerLocalizacao();
  const temPermissao = perm === "precisa" || perm === "aproximada";
  if (!temPermissao && !useLocal.getState().simulacao) return null;
  return lerPosicaoAtual();
}

/** Trocar a simulação no selo LOCAL lê de novo. */
function usePosicaoLista() {
  const linhaSimulada = useLocal((x) => x.simulacao?.linha ?? null);
  return useQuery({
    queryKey: ["ch1-posicao", linhaSimulada],
    queryFn: posicaoParaLista,
    staleTime: 5 * 60_000,
  });
}

function useAtrasado<T>(valor: T, ms: number): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const id = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(id);
  }, [valor, ms]);
  return v;
}

export default function CH1() {
  const estado = useEstado().data;
  if (!estado) return <SafeAreaView style={s.tela} />;
  return <Inicio estado={estado} />;
}

function Inicio({ estado }: { estado: Estado }) {
  const [ruta, setRuta] = useState<RutaEscolhida | null>(() =>
    rutaInicial(estado),
  );
  const [passo, setPasso] = useState<Passo>(() =>
    rutaInicial(estado) ? "pronto" : "lista",
  );
  const [pontaNova, setPontaNova] = useState("");
  const posicao = usePosicaoLista();
  const perdimosSenal =
    estado.sessao?.estado === "fora" && estado.sessao.motivo_fim === "sem_ping";

  // Android: voltar dos passos "nova" e "pronto" leva à lista.
  useEffect(() => {
    if (passo === "lista") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setPasso("lista");
      return true;
    });
    return () => sub.remove();
  }, [passo]);

  function escolher(r: RutaEscolhida) {
    setRuta(r);
    setPasso("pronto");
  }

  const faixa = perdimosSenal ? (
    <Faixa
      texto={tx.perdimosSenal}
      tipo="aviso"
      estilo={s.faixa}
      icone={<Icone nome="warn" cor={cor.preto} />}
    />
  ) : null;

  if (passo === "pronto" && ruta)
    return (
      <Pronto
        estado={estado}
        ruta={ruta}
        faixa={faixa}
        aoCambiar={() => setPasso("lista")}
      />
    );
  if (passo === "nova")
    return (
      <Nova
        pontaInicial={pontaNova}
        posicao={posicao.data ?? null}
        posicaoPronta={!posicao.isPending}
        aoVoltar={() => setPasso("lista")}
        aoCriar={escolher}
      />
    );
  return (
    <Lista
      faixa={faixa}
      aoEscolher={(r) => escolher({ pontaA: r.ponta_a, pontaB: r.ponta_b })}
      aoAgregar={(texto) => {
        setPontaNova(pontaDaBusca(texto));
        setPasso("nova");
      }}
    />
  );
}

// ── lista ─────────────────────────────────────────────────────────────────────

function Lista({
  faixa,
  aoEscolher,
  aoAgregar,
}: {
  faixa: ReactNode;
  aoEscolher: (r: Ruta) => void;
  aoAgregar: (texto: string) => void;
}) {
  const [digitado, setDigitado] = useState("");
  const [foco, setFoco] = useState(false);
  const rutas = useQuery({
    queryKey: ["chofer", "rutasCatalogo"],
    refetchInterval: ATUALIZA_RUTAS_MS,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.rutasCatalogo();
      if (!r.ok) throw new ErroServidor(r.erro);
      return r.rutas;
    },
  });
  const estado = estadoRutas({
    rutas: rutas.data,
    falha: rutas.isError
      ? rutas.error instanceof ErroSemSinal
        ? "semSinal"
        : "erro"
      : null,
    filtro: digitado,
  });

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={s.rolagem}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.cabecalho}>
          <Logo escuro />
          <BotaoConta />
        </View>
        {faixa}

        <Text style={s.titulo} accessibilityRole="header">
          {tx.titulo}
        </Text>

        <View style={[s.campo, foco && s.campoFoco]}>
          <Icone nome="search" cor={cor.noiteTexto2} />
          <TextInput
            testID="ch1-busca"
            style={s.entrada}
            value={digitado}
            onChangeText={setDigitado}
            onFocus={() => setFoco(true)}
            onBlur={() => setFoco(false)}
            placeholder={tx.busca}
            placeholderTextColor={cor.noiteTexto2}
            maxLength={30}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>

        <Text style={s.secao}>{tx.rutas}</Text>
        {estado.tipo === "carregando" && (
          <View style={s.grade} testID="ch1-esqueleto">
            {[1, 2, 3, 4].map((i) => (
              <View key={i} style={[s.placa, s.esqueleto]} />
            ))}
          </View>
        )}
        {estado.tipo === "comRutas" && (
          <Placas rutas={estado.rutas} aoEscolher={aoEscolher} />
        )}
        {estado.tipo === "semResultado" && (
          <View testID="ch1-sem-resultado">
            <Text style={s.forte}>{tx.semResultado(estado.texto)}</Text>
            <BotaoSecundario
              testID="ch1-agregar-busca"
              titulo={tx.agregar}
              aoTocar={() => aoAgregar(estado.texto)}
            />
            <Text style={s.apoioLista}>{tx.outras}</Text>
            <Placas rutas={estado.rutas} aoEscolher={aoEscolher} />
          </View>
        )}
        {estado.tipo === "vazia" && (
          <View testID="ch1-vazia">
            <Text style={s.forte}>{tx.vazia}</Text>
            <Text style={s.apoioVazia}>{tx.vaziaApoio}</Text>
            <BotaoSecundario
              testID="ch1-agregar-primeira"
              titulo={tx.agregar}
              aoTocar={() => aoAgregar(digitado)}
            />
          </View>
        )}
        {estado.tipo === "erro" && (
          <View testID="ch1-erro-lista">
            <Text style={s.forte}>
              {estado.semSinal ? tx.semSinalLista : tx.erroLista}
            </Text>
            <BotaoSecundario
              titulo={tx.reintentar}
              aoTocar={() => void rutas.refetch()}
            />
          </View>
        )}

        {estado.tipo !== "vazia" && (
          <Pressable
            testID="ch1-agregar"
            accessibilityRole="button"
            onPress={() => aoAgregar(digitado)}
            hitSlop={8}
            style={({ pressed }) => [s.rodape, pressed && { opacity: 0.7 }]}
          >
            <Text style={s.rodapeTexto}>{tx.agregarLink}</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Uma placa amarela por ruta: "ZONA INDUSTRIAL ⇄ CENTRO" · "2 choferes rodando". */
function Placas({
  rutas,
  aoEscolher,
}: {
  rutas: Ruta[];
  aoEscolher: (r: Ruta) => void;
}) {
  return (
    <View style={s.grade} testID="ch1-rutas">
      {rutas.map((r) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          accessibilityLabel={tx.rutaAcessivel(
            r.ponta_a,
            r.ponta_b,
            tx.rodando(r.rodando),
          )}
          onPress={() => aoEscolher(r)}
          style={({ pressed }) => [s.placa, pressed && s.apertado]}
        >
          <View style={s.filete} pointerEvents="none" />
          <Text style={s.placaNome} numberOfLines={2}>
            {r.ponta_a.toUpperCase()} ⇄ {r.ponta_b.toUpperCase()}
          </Text>
          {linhasEsperando(r).map((x) => (
            <View key={x.hacia} style={s.esperando}>
              <Icone nome="user" cor={cor.branco} tamanho={14} />
              <Text style={s.esperandoTexto}>{tx.esperando(x.n, x.hacia)}</Text>
            </View>
          ))}
          <Text style={[s.placaN, r.rodando === 0 && s.placaNVazia]}>
            {tx.rodando(r.rodando)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function BotaoConta() {
  return (
    <Pressable
      testID="ch1-conta"
      accessibilityRole="button"
      accessibilityLabel={t.c6.titulo}
      onPress={() => router.push("/cuenta")}
      hitSlop={8}
      style={({ pressed }) => [s.conta, pressed && { opacity: 0.7 }]}
    >
      <Icone nome="user" cor={cor.branco} />
    </Pressable>
  );
}

function BotaoSecundario({
  titulo,
  aoTocar,
  testID,
}: {
  titulo: string;
  aoTocar: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={aoTocar}
      style={({ pressed }) => [s.secundario, pressed && { opacity: 0.7 }]}
    >
      <Icone nome="plus" cor={cor.amarelo} tamanho={22} />
      <Text style={s.secundarioTexto}>{titulo}</Text>
    </Pressable>
  );
}

// ── nova ruta ─────────────────────────────────────────────────────────────────

function Nova({
  pontaInicial,
  posicao,
  posicaoPronta,
  aoVoltar,
  aoCriar,
}: {
  pontaInicial: string;
  posicao: { lat: number; lng: number } | null;
  posicaoPronta: boolean;
  aoVoltar: () => void;
  aoCriar: (r: RutaEscolhida) => void;
}) {
  const [l, setL] = useState({ pontaA: pontaInicial, pontaB: "" });
  const [editando, setEditando] = useState<Campo | null>(null);
  const [erroServidor, setErroServidor] = useState<{
    campo: Campo;
    erro: ErroPonta;
  } | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const semSinal = useSemSinal();
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);

  // autocompletar: as pontas usadas perto nos últimos 14 dias
  const textoAtivo =
    editando === "a" ? l.pontaA : editando === "b" ? l.pontaB : "";
  const textoBusca = useAtrasado(textoAtivo.trim(), 250);
  const sugestoes = useQuery({
    queryKey: ["ch1-sugestoes", textoBusca, posicao?.lat, posicao?.lng],
    enabled: editando !== null && posicaoPronta && !semSinal,
    staleTime: 60_000,
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.sugerirPontas({
        texto: textoBusca,
        lat: posicao?.lat,
        lng: posicao?.lng,
      });
      return r.ok ? r.pontas : [];
    },
  });
  const visiveis =
    editando !== null
      ? sugestoesVisiveis(sugestoes.data ?? [], textoAtivo)
      : [];

  const erros = useMemo(() => {
    const e = errosLocais(l);
    if (erroServidor && !e[erroServidor.campo])
      e[erroServidor.campo] = erroServidor.erro;
    return e;
  }, [l, erroServidor]);
  const fraseErro = erros.a
    ? FRASE_ERRO[erros.a]
    : erros.b
      ? FRASE_ERRO[erros.b]
      : null;

  function mudar(campo: Campo, texto: string) {
    setL((x) =>
      campo === "a" ? { ...x, pontaA: texto } : { ...x, pontaB: texto },
    );
    if (erroServidor?.campo === campo) setErroServidor(null);
    setErroGeral(null);
  }
  function editar(campo: Campo) {
    if (saida.current) clearTimeout(saida.current);
    setEditando(campo);
  }
  // Atrasa um pouco: o toque numa sugestão chega depois do blur do campo (web).
  function sair(campo: Campo) {
    if (saida.current) clearTimeout(saida.current);
    saida.current = setTimeout(
      () => setEditando((e) => (e === campo ? null : e)),
      250,
    );
  }
  function escolherSugestao(p: string) {
    if (!editando) return;
    mudar(editando, p);
    setEditando(null);
  }
  useEffect(
    () => () => {
      if (saida.current) clearTimeout(saida.current);
    },
    [],
  );

  async function agregar() {
    setErroGeral(null);
    setEditando(null);
    const { rpc } = await import("@/api/rpc");
    let r;
    try {
      r = await rpc.criarRuta({
        pontaA: l.pontaA.trim(),
        pontaB: l.pontaB.trim(),
        lat: posicao?.lat,
        lng: posicao?.lng,
      });
    } catch (e) {
      setErroGeral(
        e instanceof ErroSemSinal ? tx.semSinal : t.geral.erroServidor,
      );
      return;
    }
    if (r.ok) {
      void queryClient.invalidateQueries({
        queryKey: ["chofer", "rutasCatalogo"],
      });
      aoCriar({ pontaA: r.ruta.ponta_a, pontaB: r.ruta.ponta_b });
      return;
    }
    if (r.erro === "limite") return setErroGeral(tx.limite);
    const f = falhaDoServidor(r);
    if (f.tipo === "ponta") setErroServidor({ campo: f.campo, erro: f.erro });
    else setErroGeral(t.geral.erroServidor);
  }

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={s.rolagem}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.cabecalho}>
          <BotaoVoltar escuro onPress={aoVoltar} />
        </View>
        <Text style={s.titulo} accessibilityRole="header">
          {tx.novaTitulo}
        </Text>
        <Text style={s.apoioTitulo}>{tx.novaApoio}</Text>

        <View style={{ marginTop: 22 }}>
          <PlacaLetreiro
            pontaA={l.pontaA}
            pontaB={l.pontaB}
            placeholderA={tx.pontaA}
            placeholderB={tx.pontaB}
            editando={editando}
            aoEditar={editar}
            aoMudar={mudar}
            aoSair={sair}
          />
        </View>

        {visiveis.length > 0 && (
          <View style={s.sugestoes} testID="ch1-sugestoes">
            {visiveis.map((p) => (
              <Pressable
                key={p}
                accessibilityRole="button"
                onPress={() => escolherSugestao(p)}
                style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
              >
                <Text style={s.chipTexto}>{p}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {fraseErro && (
          <Text style={s.erro} testID="ch1-erro" accessibilityRole="alert">
            {fraseErro}
          </Text>
        )}
      </ScrollView>

      <View style={s.acao}>
        {erroGeral && !semSinal && (
          <Text style={s.erroGeral} accessibilityRole="alert">
            {erroGeral}
          </Text>
        )}
        <BotaoAcao
          testID="ch1-agregar-ruta"
          titulo={tx.novaBotao}
          tituloOcupado={tx.agregando}
          variante="chofer"
          escuro
          desligado={!podeSair(l, erros)}
          avisoSemSinal={tx.semSinal}
          onPress={agregar}
        />
      </View>
    </SafeAreaView>
  );
}

// ── ruta escolhida: sentido, puestos, carro e [Salir a rodar] ─────────────────

function Pronto({
  estado,
  ruta,
  faixa,
  aoCambiar,
}: {
  estado: Estado;
  ruta: RutaEscolhida;
  faixa: ReactNode;
  aoCambiar: () => void;
}) {
  const total = estado.carro?.puestos ?? 0;
  const [l, setL] = useState<Letreiro>(() => {
    const s0 = estado.sessao;
    const mesma = s0?.ponta_a === ruta.pontaA && s0?.ponta_b === ruta.pontaB;
    return {
      pontaA: ruta.pontaA,
      pontaB: ruta.pontaB,
      sentido: mesma && s0?.sentido ? s0.sentido : "b",
      livres: total,
    };
  });
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const semSinal = useSemSinal();
  const [naoAprovado, setNaoAprovado] = useState(false);
  const liberada = contaLiberada(estado.verificacao);

  const destino = l.sentido === "a" ? l.pontaA : l.pontaB;
  const origem = l.sentido === "a" ? l.pontaB : l.pontaA;

  async function salir() {
    setErroGeral(null);
    const r = await iniciarRodar(l);
    if (r.tipo === "c5") router.push("/prepara");
    else if (r.tipo === "semSinal") setErroGeral(tx.semSinal);
    else if (r.tipo === "semPosicao") setErroGeral(tx.semPosicao);
    else if (r.tipo === "erro") setErroGeral(t.geral.erroServidor);
    else if (r.tipo === "recusa" && r.resposta.erro === "nao_aprovado") {
      // O app achava que estava liberada: o servidor manda (R7).
      void queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      setNaoAprovado(true);
    } else if (r.tipo === "recusa") {
      const f = falhaDoServidor(r.resposta);
      setErroGeral(
        f.tipo === "ponta" ? FRASE_ERRO[f.erro] : t.geral.erroServidor,
      );
    }
    // ok: a sessão entrou no estado e a guarda leva à CH3
  }

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={s.rolagem}>
        <View style={s.cabecalho}>
          <Logo escuro />
          <BotaoConta />
        </View>
        {faixa}

        <View style={s.rutaLinha}>
          <Text style={s.rotulo}>{tx.tuRuta}</Text>
          <Pressable
            testID="ch1-cambiar-ruta"
            accessibilityRole="button"
            onPress={aoCambiar}
            hitSlop={8}
            style={({ pressed }) => [s.mudar, pressed && { opacity: 0.7 }]}
          >
            <Text style={s.mudarTexto}>{tx.cambiarRuta}</Text>
          </Pressable>
        </View>
        {/* o letreiro é consequência: ruta + sentido */}
        <View style={s.letreiro} testID="ch1-letreiro">
          <View style={s.filete} pointerEvents="none" />
          <Text style={s.letreiroOrigem} numberOfLines={1}>
            {origem.toUpperCase()}
          </Text>
          <Text style={s.letreiroDestino} numberOfLines={2}>
            → {destino.toUpperCase()}
          </Text>
        </View>

        <Text style={s.pergunta}>{tx.sentido}</Text>
        <View style={s.seg} accessibilityRole="radiogroup">
          {(["a", "b"] as const).map((sentido) => {
            const on = l.sentido === sentido;
            const nome = sentido === "a" ? l.pontaA : l.pontaB;
            return (
              <Pressable
                key={sentido}
                testID={`ch1-sentido-${sentido}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setL((x) => ({ ...x, sentido }))}
                style={[s.segItem, on && s.segOn]}
              >
                <Text
                  numberOfLines={1}
                  style={[s.segTexto, on && { color: cor.preto }]}
                >
                  {on ? `→ ${nome}` : nome}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.libres}>
          <Text style={s.libresRotulo}>{tx.livres}</Text>
          <View style={s.stepper}>
            <Pressable
              testID="ch1-menos"
              accessibilityRole="button"
              accessibilityLabel={tx.menos}
              disabled={l.livres <= 0}
              onPress={() =>
                setL((x) => ({
                  ...x,
                  livres: limitarLivres(x.livres - 1, total),
                }))
              }
              style={({ pressed }) => [
                s.stepBtn,
                l.livres <= 0 && s.stepOff,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Icone nome="minus" cor={cor.branco} tamanho={28} />
            </Pressable>
            <Text style={s.stepVal} testID="ch1-livres">
              {l.livres}
            </Text>
            <Pressable
              testID="ch1-mais"
              accessibilityRole="button"
              accessibilityLabel={tx.mais}
              disabled={l.livres >= total}
              onPress={() =>
                setL((x) => ({
                  ...x,
                  livres: limitarLivres(x.livres + 1, total),
                }))
              }
              style={({ pressed }) => [
                s.stepBtn,
                l.livres >= total && s.stepOff,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Icone nome="plus" cor={cor.branco} tamanho={28} />
            </Pressable>
          </View>
        </View>
        {l.livres === 0 && <Text style={s.apoio}>{tx.zeroLivres}</Text>}

        {estado.carro && (
          <View style={s.carro}>
            <Text style={s.carroTexto} numberOfLines={1} testID="ch1-carro">
              {linhaCarro(estado.carro)}
            </Text>
            <Pressable
              testID="ch1-cambiar-carro"
              accessibilityRole="button"
              onPress={() => router.push("/cuenta/carro")}
              style={({ pressed }) => [s.mudar, pressed && { opacity: 0.7 }]}
            >
              <Text style={s.mudarTexto}>{tx.cambiar}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <View style={s.acao}>
        {erroGeral && !semSinal && (
          <Text style={s.erroGeral} accessibilityRole="alert">
            {erroGeral}
          </Text>
        )}
        {liberada ? (
          <BotaoAcao
            testID="ch1-salir"
            titulo={tx.salir}
            tituloOcupado={tx.saliendo}
            variante="chofer"
            escuro
            avisoSemSinal={tx.semSinal}
            onPress={salir}
          />
        ) : (
          <BotaoTravado
            testID="ch1-salir-travado"
            rotulo={tx.salir}
            aoTocar={() => setNaoAprovado(true)}
          >
            <BotaoAcao
              titulo={tx.salir}
              variante="chofer"
              escuro
              local
              desligado
              onPress={() => {}}
            />
          </BotaoTravado>
        )}
        <DialogoNaoAprovado
          visivel={naoAprovado}
          verificacao={estado.verificacao}
          acao="rodar"
          onFechar={() => setNaoAprovado(false)}
        />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.noite },
  rolagem: {
    flexGrow: 1,
    paddingHorizontal: espaco.margem,
    paddingTop: 16,
    paddingBottom: 28,
  },
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  conta: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.noite2,
    alignItems: "center",
    justifyContent: "center",
  },
  faixa: { marginTop: 18 },
  titulo: {
    fontSize: 36,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1.08,
    color: cor.branco,
    marginTop: 22,
  },
  apoioTitulo: {
    fontSize: 17,
    lineHeight: 23,
    color: cor.noiteTexto2,
    marginTop: 8,
  },
  // busca (molde da P1, no escuro)
  campo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    height: 56,
    marginTop: 16,
    paddingHorizontal: 18,
    borderRadius: raio.md,
    backgroundColor: cor.noite2,
  },
  campoFoco: {
    borderWidth: 2,
    borderColor: cor.amarelo,
    paddingHorizontal: 16,
  },
  entrada: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    fontSize: 18,
    color: cor.branco,
    // web: sem o anel de foco do navegador (o foco já pinta a borda do campo)
    outlineStyle: "solid",
    outlineWidth: 0,
  },
  secao: {
    fontSize: 17,
    lineHeight: 20,
    fontWeight: "700",
    color: cor.branco,
    marginTop: 22,
    marginBottom: 10,
  },
  grade: { gap: 10 },
  placa: {
    minHeight: 78,
    gap: 6,
    borderRadius: 18,
    backgroundColor: cor.amarelo,
    paddingVertical: 12,
    paddingHorizontal: 14,
    justifyContent: "space-between",
  },
  apertado: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  filete: {
    position: "absolute",
    top: 4,
    left: 4,
    right: 4,
    bottom: 4,
    borderWidth: 1.5,
    borderColor: "#9C7C00", // --amarelo-linha do kit
    borderRadius: 14,
  },
  placaNome: {
    fontSize: 20,
    lineHeight: 23,
    fontWeight: "900",
    letterSpacing: -0.6,
    color: cor.preto,
  },
  placaN: { fontSize: 14, fontWeight: "700", color: "#4A3D00" },
  // demanda: selo escuro sobre a placa, o que mais chama a atenção do chofer
  esperando: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: cor.preto,
  },
  esperandoTexto: { fontSize: 14, fontWeight: "700", color: cor.branco },
  placaNVazia: { fontWeight: "500", color: "#7A6500" },
  esqueleto: { backgroundColor: cor.noite2 },
  forte: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: "700",
    color: cor.branco,
  },
  apoioVazia: {
    fontSize: 16,
    lineHeight: 22,
    color: cor.noiteTexto2,
    marginTop: 4,
  },
  apoioLista: {
    fontSize: 16,
    lineHeight: 22,
    color: cor.noiteTexto2,
    marginTop: 22,
    marginBottom: 10,
  },
  secundario: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    marginTop: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: cor.noiteLinha,
  },
  secundarioTexto: { fontSize: 17, fontWeight: "700", color: cor.branco },
  rodape: { marginTop: "auto", paddingTop: 28, alignSelf: "center" },
  rodapeTexto: {
    fontSize: 15,
    fontWeight: "600",
    color: cor.noiteTexto2,
    textDecorationLine: "underline",
    textAlign: "center",
  },
  // ruta escolhida
  rutaLinha: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 26,
    marginBottom: 10,
  },
  rotulo: { fontSize: 17, fontWeight: "600", color: cor.noiteTexto2 },
  letreiro: {
    borderRadius: 22,
    backgroundColor: cor.amarelo,
    paddingVertical: 18,
    paddingHorizontal: 20,
    gap: 2,
  },
  letreiroOrigem: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.3,
    color: "#4A3D00",
  },
  letreiroDestino: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "900",
    letterSpacing: -0.9,
    color: cor.preto,
  },
  sugestoes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: cor.noite3,
    justifyContent: "center",
  },
  chipTexto: { fontSize: 16, fontWeight: "600", color: cor.branco },
  erro: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: "#FF8A8F",
  },
  pergunta: {
    marginTop: 26,
    marginBottom: 10,
    fontSize: 17,
    fontWeight: "600",
    color: cor.noiteTexto2,
  },
  seg: {
    flexDirection: "row",
    gap: 6,
    padding: 6,
    borderRadius: 22,
    backgroundColor: cor.noite2,
  },
  segItem: {
    flex: 1,
    height: 56,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  segOn: { backgroundColor: cor.amarelo },
  segTexto: { fontSize: 17, fontWeight: "700", color: cor.branco },
  libres: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
  },
  libresRotulo: { fontSize: 20, fontWeight: "700", color: cor.branco },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: cor.noite3,
    alignItems: "center",
    justifyContent: "center",
  },
  stepOff: { opacity: 0.38 },
  stepVal: {
    width: 52,
    textAlign: "center",
    fontSize: 40,
    fontWeight: "700",
    color: cor.branco,
  },
  apoio: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "500",
    color: cor.noiteTexto2,
  },
  carro: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 20,
    paddingVertical: 8,
    paddingRight: 8,
    paddingLeft: 18,
    borderRadius: 20,
    backgroundColor: cor.noite2,
  },
  carroTexto: { flex: 1, fontSize: 17, fontWeight: "600", color: cor.branco },
  mudar: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: cor.noite3,
    justifyContent: "center",
  },
  mudarTexto: { fontSize: 16, fontWeight: "700", color: cor.branco },
  acao: { paddingHorizontal: espaco.margem, paddingBottom: 12, paddingTop: 8 },
  erroGeral: {
    marginBottom: 10,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    color: "#FF8A8F",
  },
});
