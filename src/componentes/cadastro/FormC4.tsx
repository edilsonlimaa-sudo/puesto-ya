// C4 · Tu carro / Cambiar carro (spec C4; D-080, D-082, D-083). Uma tela para o cadastro
// (/carro, antes da V1) e para a troca pela C6 ou CH1 (/cuenta/carro). As cinco caixas são
// marcadas de novo a cada vez; modelo, cor ou placa novos numa conta aprovada pedem a V5.
import { type Href, router, useCanGoBack } from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { CaixaMarcar } from "@/componentes/CaixaMarcar";
import { Icone } from "@/componentes/Icone";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import {
  avisoPlaca,
  type CampoCadastro,
  erroDoServidor,
  limitarPuestos,
  normalizarPlaca,
  PUESTOS_MAX,
  PUESTOS_MIN,
} from "@/estado/cadastro";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

import {
  c4Pronto,
  declaracaoCompleta,
  depoisDeGuardar,
  type FormC4 as Form,
  inicialC4,
} from "./c4";

export function FormC4({ editar }: { editar?: boolean }) {
  const estado = useEstado().data;
  const podeVoltar = useCanGoBack();
  const [f, setF] = useState<Form>(() => inicialC4(estado));
  const { modelo, cor: corCarro, placa, puestos, caixas } = f;
  const [saiuPlaca, setSaiuPlaca] = useState(false);
  const [erro, setErro] = useState<{
    campo: CampoCadastro;
    texto: string;
  } | null>(null);

  useEffect(() => {
    if (!editar)
      void registrarEvento("cadastro_passo", { tela: "C4", acao: "vista" });
  }, [editar]);

  const avisoP =
    erro?.campo === "placa" ? erro.texto : avisoPlaca(placa, saiuPlaca);
  const pronto = c4Pronto(f);

  function mudar(campo: Partial<Form>) {
    setF((x) => ({ ...x, ...campo }));
    setErro(null);
  }

  function marcar(i: number, v: boolean) {
    setF((x) => ({ ...x, caixas: x.caixas.map((c, j) => (j === i ? v : c)) }));
  }

  async function guardar() {
    setErro(null);
    // Primeira vez no cadastro: o estado ainda está na C4 (antes do [Guardar]).
    const primeiraVez = estado?.cadastro === "C4";
    try {
      const r = await rpc.salvarCarro({
        modelo: modelo.trim(),
        cor: corCarro.trim(),
        placa,
        puestos,
        declaracao: declaracaoCompleta(caixas),
      });
      if (!r.ok) {
        setErro(erroDoServidor(r));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      if (!editar)
        void registrarEvento("cadastro_passo", {
          tela: "C4",
          acao: "completa",
        });
      const d = depoisDeGuardar({
        editar: !!editar,
        primeiraVez,
        emRevisao: r.em_revisao,
        podeVoltar,
      });
      if (d.tipo === "voltar") router.back();
      else if (d.tipo === "sairPara") {
        // V5 da troca por cima da C6: o [Enviar] e a seta voltam à C6.
        router.back();
        router.push(d.rota as Href);
      } else router.replace(d.rota as Href);
    } catch (e) {
      setErro({
        campo: "geral",
        texto:
          e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      });
    }
  }

  return (
    <SafeAreaView style={s.tela}>
      <KeyboardAvoidingView
        style={s.tela}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={s.conteudo}
          keyboardShouldPersistTaps="handled"
        >
          {podeVoltar && <BotaoVoltar onPress={() => router.back()} />}
          <Text style={s.titulo}>
            {editar ? t.c4.tituloEditar : t.c4.titulo}
          </Text>
          <Text style={s.subtitulo}>{t.c4.subtitulo}</Text>

          <View style={[s.linha2, s.bloco]}>
            <Campo
              testID="c4-modelo"
              rotulo={t.c4.modelo.rotulo}
              placeholder={t.c4.modelo.exemplo}
              value={modelo}
              onChangeText={(v) => mudar({ modelo: v })}
              erro={erro?.campo === "modelo" ? erro.texto : null}
              maxLength={30}
            />
            <Campo
              testID="c4-cor"
              rotulo={t.c4.cor.rotulo}
              placeholder={t.c4.cor.exemplo}
              value={corCarro}
              onChangeText={(v) => mudar({ cor: v })}
              erro={erro?.campo === "cor" ? erro.texto : null}
              maxLength={20}
            />
          </View>

          <View style={s.bloco}>
            <Campo
              testID="c4-placa"
              rotulo={t.c4.placa.rotulo}
              placeholder={t.c4.placa.exemplo}
              value={placa}
              onChangeText={(v) => mudar({ placa: normalizarPlaca(v) })}
              onBlur={() => setSaiuPlaca(true)}
              erro={avisoP}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={9}
              estiloTexto={s.placa}
            />
          </View>

          <View style={[s.puestos, s.bloco]}>
            <Text style={s.puestosRotulo}>{t.c4.puestos}</Text>
            <View style={s.contador}>
              <BotaoPasso
                icone="minus"
                rotulo="−"
                desligado={puestos <= PUESTOS_MIN}
                onPress={() => mudar({ puestos: limitarPuestos(puestos - 1) })}
              />
              <Text style={s.puestosValor} testID="c4-puestos">
                {puestos}
              </Text>
              <BotaoPasso
                icone="plus"
                rotulo="+"
                desligado={puestos >= PUESTOS_MAX}
                onPress={() => mudar({ puestos: limitarPuestos(puestos + 1) })}
              />
            </View>
          </View>

          <View style={s.divisor} />

          <View style={s.caixas}>
            {t.c4.caixas.map((texto, i) => (
              <CaixaMarcar
                key={texto}
                testID={`c4-caixa-${i}`}
                chofer
                marcada={caixas[i]}
                onChange={(v) => marcar(i, v)}
              >
                <Text style={s.declaracao}>{texto}</Text>
              </CaixaMarcar>
            ))}
          </View>
          <Text style={s.apoio}>{t.c4.apoioNovo}</Text>
          <Text style={s.apoio}>{t.c4.rastro}</Text>
        </ScrollView>

        <View style={s.acao}>
          {erro &&
            erro.campo !== "placa" &&
            erro.campo !== "modelo" &&
            erro.campo !== "cor" && (
              <Text style={s.erroGeral} accessibilityRole="alert">
                {erro.texto}
              </Text>
            )}
          <BotaoAcao
            testID="c4-guardar"
            variante="chofer"
            titulo={t.c4.botao}
            desligado={!pronto}
            onPress={guardar}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Campo({
  rotulo,
  erro,
  estiloTexto,
  ...props
}: TextInputProps & {
  rotulo: string;
  erro: string | null;
  estiloTexto?: object;
}) {
  const [focado, setFocado] = useState(false);
  return (
    <View style={s.campoCaixa}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocado(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocado(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={cor.cinza300}
        style={[
          s.campo,
          estiloTexto,
          focado && s.campoFoco,
          erro !== null && s.campoErro,
        ]}
      />
      {erro && (
        <Text style={s.erro} accessibilityRole="alert">
          {erro}
        </Text>
      )}
    </View>
  );
}

function BotaoPasso({
  icone,
  rotulo,
  desligado,
  onPress,
}: {
  icone: "minus" | "plus";
  rotulo: string;
  desligado: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: desligado }}
      disabled={desligado}
      onPress={onPress}
      style={({ pressed }) => [
        s.passo,
        desligado && { opacity: 0.38 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Icone nome={icone} tamanho={26} traco={2.6} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 32 },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 28 },
  subtitulo: { ...texto.lead, color: cor.cinza500, marginTop: espaco.s2 },
  bloco: { marginTop: 24 },
  linha2: { flexDirection: "row", gap: 12 },
  campoCaixa: { flex: 1, minWidth: 0 },
  rotulo: {
    fontSize: 15,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.preto,
    marginBottom: 8,
  },
  campo: {
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
    paddingHorizontal: 18,
    fontSize: 18,
    color: cor.preto,
    minWidth: 0,
  },
  campoFoco: {
    backgroundColor: cor.branco,
    borderWidth: 2,
    borderColor: cor.azul,
  },
  campoErro: { borderWidth: 2, borderColor: cor.vermelho },
  placa: { fontWeight: "600", letterSpacing: 1.5 },
  erro: {
    ...texto.pequeno,
    color: cor.vermelho,
    marginTop: 6,
  },
  puestos: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  puestosRotulo: {
    flex: 1,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: "600",
    color: cor.preto,
  },
  contador: { flexDirection: "row", alignItems: "center", gap: 6 },
  passo: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: cor.cinza100,
    alignItems: "center",
    justifyContent: "center",
  },
  puestosValor: {
    width: 44,
    textAlign: "center",
    fontSize: 30,
    fontWeight: "700",
    color: cor.preto,
  },
  divisor: { height: 1, backgroundColor: cor.cinza200, marginVertical: 16 },
  caixas: { gap: espaco.s3 },
  declaracao: { fontSize: 16, lineHeight: 22, color: cor.preto },
  apoio: {
    ...texto.pequeno,
    fontWeight: "400",
    color: cor.cinza500,
    marginTop: espaco.s4,
  },
  erroGeral: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: espaco.s3,
  },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
  },
});
