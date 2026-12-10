// CH1 · ¿Qué dice tu letrero? (spec CH1; tela ch1-letrero.png; D-026, D-028).
// Pontas em texto livre com autocompletar, sentido, puestos libres, carro + [Cambiar]
// e [Salir a rodar]. O servidor confere tudo de novo; a tela mostra a recusa no campo.
// Até aprovar a verificação (D-080), [Salir a rodar] fica desligado e o toque explica por quê.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { BotaoAcao, useSemSinal } from "@/componentes/BotaoAcao";
import { BotaoTravado } from "@/componentes/cadastro/BotaoTravado";
import { DialogoNaoAprovado } from "@/componentes/cadastro/DialogoNaoAprovado";
import {
  type Campo,
  errosLocais,
  type ErroPonta,
  falhaDoServidor,
  type Letreiro,
  letreiroInicial,
  limitarLivres,
  linhaCarro,
  podeSair,
  sugestoesVisiveis,
} from "@/componentes/chofer/letreiro";
import { PlacaLetreiro } from "@/componentes/chofer/PlacaLetreiro";
import { Faixa } from "@/componentes/Faixa";
import { Icone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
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

/** Posição para o autocompletar (14 dias, 20 km): só se já há permissão ou simulação. */
async function posicaoParaSugestoes() {
  const perm = await lerLocalizacao();
  const temPermissao = perm === "precisa" || perm === "aproximada";
  if (!temPermissao && !useLocal.getState().simulacao) return null;
  return lerPosicaoAtual();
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
  return <Letrero estado={estado} />;
}

function Letrero({
  estado,
}: {
  estado: NonNullable<ReturnType<typeof useEstado>["data"]>;
}) {
  const [l, setL] = useState<Letreiro>(() => letreiroInicial(estado));
  const [editando, setEditando] = useState<Campo | null>(null);
  const [erroServidor, setErroServidor] = useState<{
    campo: Campo;
    erro: ErroPonta;
  } | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const semSinal = useSemSinal();
  const [naoAprovado, setNaoAprovado] = useState(false);
  const liberada = contaLiberada(estado.verificacao);
  const saida = useRef<ReturnType<typeof setTimeout> | null>(null);

  const total = estado.carro?.puestos ?? 0;
  const perdimosSenal =
    estado.sessao?.estado === "fora" && estado.sessao.motivo_fim === "sem_ping";

  // ── autocompletar ────────────────────────────────────────────────────────
  // Trocar a simulação no selo LOCAL lê de novo.
  const linhaSimulada = useLocal((x) => x.simulacao?.linha ?? null);
  const posicao = useQuery({
    queryKey: ["ch1-posicao", linhaSimulada],
    queryFn: posicaoParaSugestoes,
    staleTime: 5 * 60_000,
  });
  const textoAtivo =
    editando === "a" ? l.pontaA : editando === "b" ? l.pontaB : "";
  const textoBusca = useAtrasado(textoAtivo.trim(), 250);
  // Sem posição o servidor sugere assim mesmo, só não ordena por perto.
  const pos = posicao.data ?? null;
  const sugestoes = useQuery({
    queryKey: ["ch1-sugestoes", textoBusca, pos?.lat, pos?.lng],
    enabled: editando !== null && !posicao.isPending && !semSinal,
    staleTime: 60_000,
    queryFn: async () => {
      const { rpc } = await import("@/api/rpc");
      const r = await rpc.sugerirPontas({
        texto: textoBusca,
        lat: pos?.lat,
        lng: pos?.lng,
      });
      return r.ok ? r.pontas : [];
    },
  });
  const visiveis =
    editando !== null
      ? sugestoesVisiveis(sugestoes.data ?? [], textoAtivo)
      : [];

  // ── erros ────────────────────────────────────────────────────────────────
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

  function escolher(sugestao: string) {
    if (!editando) return;
    mudar(editando, sugestao);
    setEditando(null);
  }

  useEffect(
    () => () => {
      if (saida.current) clearTimeout(saida.current);
    },
    [],
  );

  // ── [Salir a rodar] ──────────────────────────────────────────────────────
  async function salir() {
    setErroGeral(null);
    setEditando(null);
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
      if (f.tipo === "ponta") setErroServidor({ campo: f.campo, erro: f.erro });
      else setErroGeral(t.geral.erroServidor);
    }
    // ok: a sessão entrou no estado e a guarda leva à CH3
  }

  const nomeSentido = (sentido: "a" | "b") =>
    (sentido === "a" ? l.pontaA : l.pontaB).trim() || tx.sentidoVazio[sentido];

  return (
    <SafeAreaView style={s.tela} edges={["top", "bottom"]}>
      <ScrollView
        contentContainerStyle={s.conteudo}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.cabeca}>
          <Text style={s.titulo} accessibilityRole="header">
            {tx.titulo}
          </Text>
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
        </View>

        {perdimosSenal && (
          <Faixa
            texto={tx.perdimosSenal}
            tipo="aviso"
            estilo={s.faixa}
            icone={<Icone nome="warn" cor={cor.preto} />}
          />
        )}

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

        {visiveis.length > 0 && (
          <View style={s.sugestoes} testID="ch1-sugestoes">
            {visiveis.map((p) => (
              <Pressable
                key={p}
                accessibilityRole="button"
                onPress={() => escolher(p)}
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

        <Text style={s.pergunta}>{tx.sentido}</Text>
        <View style={s.seg} accessibilityRole="radiogroup">
          {(["a", "b"] as const).map((sentido) => {
            const on = l.sentido === sentido;
            const nome = nomeSentido(sentido);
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
            desligado={!podeSair(l, erros)}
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
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 16,
    paddingBottom: 24,
  },
  cabeca: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 16,
  },
  titulo: {
    flex: 1,
    fontSize: 36,
    lineHeight: 39,
    fontWeight: "700",
    letterSpacing: -1.08,
    color: cor.branco,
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
