// C4 · Tu carro / Cambiar carro (spec C4; tela c4-tu-carro.png).
// Uma tela só para o cadastro (/carro) e para a edição pela C6 ou CH1 (/cuenta/carro).
// A declaração é marcada de novo a cada vez: ela vale para o carro que está sendo salvo.
import { router } from "expo-router";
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
import {
  avisoPlaca,
  type CampoCadastro,
  erroDoServidor,
  limitarPuestos,
  normalizarPlaca,
  placaValida,
  PUESTOS_MAX,
  PUESTOS_MIN,
  PUESTOS_PADRAO,
} from "@/estado/cadastro";
import { registrarEvento } from "@/servicos/eventos";
import { t } from "@/textos/es";

import { BotaoAcao } from "./BotaoAcao";
import { BotaoVoltar } from "./BotaoVoltar";
import { CaixaMarcar } from "./CaixaMarcar";
import { Icone } from "./Icone";
import { cor, espaco, raio, texto } from "./tema";

export function FormCarro({ editar }: { editar?: boolean }) {
  const atual = useEstado().data?.carro ?? null;
  const [modelo, setModelo] = useState(atual?.modelo ?? "");
  const [corCarro, setCorCarro] = useState(atual?.cor ?? "");
  const [placa, setPlaca] = useState(atual?.placa ?? "");
  const [puestos, setPuestos] = useState(atual?.puestos ?? PUESTOS_PADRAO);
  const [declaracao, setDeclaracao] = useState(false);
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
  const pronto =
    modelo.trim() !== "" &&
    corCarro.trim() !== "" &&
    placaValida(placa) &&
    declaracao;

  function mudou<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setErro(null);
    };
  }

  async function guardar() {
    setErro(null);
    try {
      const r = await rpc.salvarCarro({
        modelo: modelo.trim(),
        cor: corCarro.trim(),
        placa,
        puestos,
        declaracao,
      });
      if (!r.ok) {
        setErro(erroDoServidor(r));
        return;
      }
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      if (editar) {
        if (router.canGoBack()) router.back();
        else router.replace("/cuenta");
      } else {
        void registrarEvento("cadastro_passo", {
          tela: "C4",
          acao: "completa",
        });
        // a GuardaRota leva à C5 quando o estado chega
      }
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
          {router.canGoBack() && <BotaoVoltar onPress={() => router.back()} />}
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
              onChangeText={mudou(setModelo)}
              erro={erro?.campo === "modelo" ? erro.texto : null}
              maxLength={30}
            />
            <Campo
              testID="c4-cor"
              rotulo={t.c4.cor.rotulo}
              placeholder={t.c4.cor.exemplo}
              value={corCarro}
              onChangeText={mudou(setCorCarro)}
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
              onChangeText={(v) => mudou(setPlaca)(normalizarPlaca(v))}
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
                onPress={() => setPuestos((n) => limitarPuestos(n - 1))}
              />
              <Text style={s.puestosValor} testID="c4-puestos">
                {puestos}
              </Text>
              <BotaoPasso
                icone="plus"
                rotulo="+"
                desligado={puestos >= PUESTOS_MAX}
                onPress={() => setPuestos((n) => limitarPuestos(n + 1))}
              />
            </View>
          </View>

          <View style={s.divisor} />

          <CaixaMarcar
            testID="c4-declaracao"
            chofer
            marcada={declaracao}
            onChange={setDeclaracao}
          >
            <Text style={s.declaracao}>{t.c4.declaracao}</Text>
          </CaixaMarcar>
          <Text style={s.apoio}>{t.c4.apoio}</Text>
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
