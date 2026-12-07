// C3 · Cuéntanos de ti (spec C3; D-080, D-082). Três modos (componentes/cadastro/c3.ts):
// primeiro cadastro (com papel e termos), só os dados (conta antiga ou correção antes do
// primeiro envio) e o reenvio da V7 "Los datos no coinciden con tu cédula.".
import { type Href, router, useCanGoBack } from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Linking,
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

import { CHAVES, queryClient, useConfig, useEstado } from "@/api/consultas";
import { ErroSemSinal, ErroSuspenso } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import type { EstadoAtual, Papel } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { CaixaMarcar } from "@/componentes/CaixaMarcar";
import { CarroLado } from "@/componentes/CarroLado";
import {
  avisoCedula,
  avisoNascimento,
  avisoNomeCompleto,
  c3Pronto,
  cedulaParaEnvio,
  type ErroC3,
  erroC3,
  type FormC3,
  hojeDe,
  type LetraCedula,
  letraDaMascara,
  lerNascimento,
  limparNome,
  modoC3,
  soDigitos,
} from "@/componentes/cadastro/c3";
import { linkWhatsApp } from "@/componentes/chofer/conta";
import { Icone } from "@/componentes/Icone";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { passosDoReenvio } from "@/estado/verificacao";
import { registrarEvento } from "@/servicos/eventos";
import { enviarFotos } from "@/servicos/fotosVerificacao";
import { abrirWeb } from "@/servicos/web";
import { t } from "@/textos/es";

// O número da cédula e a data nunca voltam do servidor: se a pessoa volta da V1 para
// corrigir, o que digitou nesta abertura do app continua aqui.
let rascunho: FormC3 | null = null;

function inicial(e: EstadoAtual | undefined): FormC3 {
  if (rascunho) return rascunho;
  const id = e?.identidade;
  return {
    nombres: id?.nombres ?? "",
    apellidos: id?.apellidos ?? "",
    letra: letraDaMascara(id?.cedula),
    numero: "",
    dia: "",
    mes: "",
    ano: "",
  };
}

export default function C3() {
  const estado = useEstado().data;
  const config = useConfig().data;
  const modo = estado ? modoC3(estado) : "novo";
  const [f, setF] = useState<FormC3>(() => inicial(estado));
  const podeVoltar = useCanGoBack();
  const [papel, setPapel] = useState<Papel | null>(null);
  const [aceito, setAceito] = useState(false);
  const [saiu, setSaiu] = useState<Record<string, boolean>>({});
  const [erro, setErro] = useState<ErroC3 | null>(null);

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "C3", acao: "vista" });
  }, []);

  const nasc = lerNascimento(f.dia, f.mes, f.ano, hojeDe(new Date()));
  const dataCompleta = nasc.tipo !== "incompleta";
  const erroDo = (c: ErroC3["campo"]) =>
    erro?.campo === c ? erro.texto : null;
  const avisos = {
    nombres: erroDo("nombres") ?? avisoNomeCompleto(f.nombres, !!saiu.nombres),
    apellidos:
      erroDo("apellidos") ?? avisoNomeCompleto(f.apellidos, !!saiu.apellidos),
    cedula: erroDo("cedula") ?? avisoCedula(f.numero, !!saiu.cedula),
    nascimento:
      erroDo("nascimento") ?? (dataCompleta ? avisoNascimento(nasc) : null),
  };
  const pronto = c3Pronto(f, hojeDe(new Date()), {
    pedePapel: modo === "novo",
    papel,
    aceito,
  });

  // Reenvio da V7: os passos que vêm depois da C3; sem nenhum, a C3 termina em [Enviar].
  const papelConta = estado?.usuario.papel ?? null;
  const conta = estado?.verificacao.conta ?? null;
  const depois =
    modo === "reenvio" && papelConta && conta
      ? passosDoReenvio(conta.motivos, papelConta).filter((r) => r !== "/datos")
      : [];
  const terminaEmEnviar = modo === "reenvio" && depois.length === 0;

  function mudar(campo: keyof FormC3) {
    return (v: string) => {
      setF((x) => ({ ...x, [campo]: v }));
      setErro(null);
    };
  }

  async function seguir() {
    setErro(null);
    const iso = nasc.tipo === "ok" ? nasc.iso : null;
    if (!iso) return;
    rascunho = f;
    try {
      const r = await rpc.salvarIdentidade({
        nombres: limparNome(f.nombres),
        apellidos: limparNome(f.apellidos),
        cedula: cedulaParaEnvio(f.letra, f.numero),
        nascimento: iso,
        ...(modo === "novo" && papel ? { papel, aceito } : {}),
      });
      if (!r.ok) {
        setErro(erroC3(r));
        return;
      }
      void registrarEvento("cadastro_passo", { tela: "C3", acao: "completa" });

      if (modo === "reenvio") {
        if (!terminaEmEnviar) {
          router.push(depois[0] as Href);
          return;
        }
        if (!conta) return;
        const env = await enviarFotos(conta);
        if (!env.ok && env.motivo !== "estadoMudou") {
          setErro({
            campo: "geral",
            texto:
              env.motivo === "semSinal"
                ? t.geral.semSinal
                : t.geral.erroServidor,
          });
          return;
        }
        rascunho = null;
        router.replace("/");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      // chofer no primeiro cadastro: a GuardaRota leva à C4 quando o estado chega
      if (modo === "novo" && papel === "chofer") return;
      if (router.canGoBack()) router.back();
      else router.replace("/verifica");
    } catch (e) {
      if (e instanceof ErroSuspenso) {
        await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
        router.replace("/suspendida");
        return;
      }
      setErro({
        campo: "geral",
        texto:
          e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      });
    }
  }

  const whatsapp = linkWhatsApp(config?.config.contato_suporte);

  return (
    <SafeAreaView style={s.tela}>
      <KeyboardAvoidingView
        style={s.tela}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            s.conteudo,
            modo === "novo" && { paddingTop: 70 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {modo !== "novo" && podeVoltar && (
            <BotaoVoltar onPress={() => router.back()} />
          )}
          <Text style={[s.titulo, modo !== "novo" && { marginTop: 28 }]}>
            {t.c3.titulo}
          </Text>

          <Campo
            testID="c3-nombres"
            rotulo={t.c3.nombres.rotulo}
            placeholder={t.c3.nombres.placeholder}
            value={f.nombres}
            onChangeText={mudar("nombres")}
            onBlur={() => setSaiu((x) => ({ ...x, nombres: true }))}
            erro={avisos.nombres}
            autoCapitalize="words"
            autoComplete="name-given"
            textContentType="givenName"
            maxLength={45}
          />
          <Campo
            testID="c3-apellidos"
            rotulo={t.c3.apellidos.rotulo}
            placeholder={t.c3.apellidos.placeholder}
            value={f.apellidos}
            onChangeText={mudar("apellidos")}
            onBlur={() => setSaiu((x) => ({ ...x, apellidos: true }))}
            erro={avisos.apellidos}
            autoCapitalize="words"
            autoComplete="name-family"
            textContentType="familyName"
            maxLength={45}
          />

          <Text style={[s.rotulo, s.bloco]}>{t.c3.cedula.rotulo}</Text>
          <View style={s.linha}>
            <SeletorLetra
              valor={f.letra}
              onChange={(l) => {
                setF((x) => ({ ...x, letra: l }));
                setErro(null);
              }}
            />
            <View style={{ flex: 1 }}>
              <Entrada
                testID="c3-cedula"
                value={f.numero}
                onChangeText={(v) => mudar("numero")(soDigitos(v))}
                onBlur={() => setSaiu((x) => ({ ...x, cedula: true }))}
                comErro={avisos.cedula !== null}
                keyboardType="number-pad"
                maxLength={10}
                estilo={s.cedula}
              />
            </View>
          </View>
          {avisos.cedula && (
            <Text style={s.erro} accessibilityRole="alert">
              {avisos.cedula}
              {erro?.escribenos && whatsapp && (
                <>
                  {" "}
                  <Text
                    style={s.link}
                    onPress={() => void Linking.openURL(whatsapp)}
                  >
                    {t.c3.escribenos}
                  </Text>
                </>
              )}
            </Text>
          )}

          <Text style={[s.rotulo, s.bloco]}>{t.c3.nascimento.rotulo}</Text>
          <View style={s.linha}>
            <View style={{ flex: 1 }}>
              <Entrada
                testID="c3-dia"
                placeholder={t.c3.nascimento.dia}
                value={f.dia}
                onChangeText={mudar("dia")}
                comErro={avisos.nascimento !== null}
                keyboardType="number-pad"
                maxLength={2}
                estilo={s.centro}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Entrada
                testID="c3-mes"
                placeholder={t.c3.nascimento.mes}
                value={f.mes}
                onChangeText={mudar("mes")}
                comErro={avisos.nascimento !== null}
                keyboardType="number-pad"
                maxLength={2}
                estilo={s.centro}
              />
            </View>
            <View style={{ flex: 1.5 }}>
              <Entrada
                testID="c3-ano"
                placeholder={t.c3.nascimento.ano}
                value={f.ano}
                onChangeText={mudar("ano")}
                comErro={avisos.nascimento !== null}
                keyboardType="number-pad"
                maxLength={4}
                estilo={s.centro}
              />
            </View>
          </View>
          {avisos.nascimento && (
            <Text style={s.erro} accessibilityRole="alert">
              {avisos.nascimento}
            </Text>
          )}

          <Text style={[s.apoio, s.bloco]}>{t.c3.apoioNome}</Text>

          {modo === "novo" && (
            <>
              <Text style={[s.pergunta, s.blocoGrande]}>
                {t.c3.papelPergunta}
              </Text>
              <View style={s.papeis}>
                <CartaoPapel
                  testID="c3-passageiro"
                  ligado={papel === "passageiro"}
                  onPress={() => setPapel("passageiro")}
                  icone={
                    <Icone
                      nome="pin"
                      tamanho={34}
                      cor={papel === "passageiro" ? cor.azul : cor.preto}
                    />
                  }
                  titulo={t.c3.passageiro.titulo}
                  apoio={t.c3.passageiro.apoio}
                />
                <CartaoPapel
                  testID="c3-chofer"
                  ligado={papel === "chofer"}
                  onPress={() => setPapel("chofer")}
                  icone={<CarroLado largura={64} />}
                  titulo={t.c3.chofer.titulo}
                  apoio={t.c3.chofer.apoio}
                />
              </View>
              <Text style={[s.apoio, { marginTop: espaco.s3 }]}>
                {t.c3.papelAviso}
              </Text>

              <View style={s.blocoGrande}>
                <CaixaMarcar
                  testID="c3-aceito"
                  marcada={aceito}
                  onChange={setAceito}
                >
                  <Text style={s.termos}>
                    {t.c3.termosNovos[0]}
                    <Text style={s.link} onPress={() => abrirWeb("terminos")}>
                      {t.c3.termosNovos[1]}
                    </Text>
                    {t.c3.termosNovos[2]}
                    <Text style={s.link} onPress={() => abrirWeb("privacidad")}>
                      {t.c3.termosNovos[3]}
                    </Text>
                    {t.c3.termosNovos[4]}
                  </Text>
                </CaixaMarcar>
              </View>
            </>
          )}
        </ScrollView>

        <View style={s.acao}>
          {erro?.campo === "geral" && (
            <Text style={s.erroGeral} accessibilityRole="alert">
              {erro.texto}
            </Text>
          )}
          <BotaoAcao
            testID="c3-seguir"
            titulo={terminaEmEnviar ? t.verificacao.enviar : t.c3.botao}
            desligado={!pronto}
            onPress={seguir}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Entrada({
  comErro,
  estilo,
  ...props
}: TextInputProps & { comErro: boolean; estilo?: object }) {
  const [focado, setFocado] = useState(false);
  return (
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
      style={[s.campo, estilo, focado && s.campoFoco, comErro && s.campoErro]}
    />
  );
}

function Campo({
  rotulo,
  erro,
  ...props
}: TextInputProps & { rotulo: string; erro: string | null }) {
  return (
    <View style={s.bloco}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <Entrada {...props} comErro={erro !== null} />
      {erro && (
        <Text style={s.erro} accessibilityRole="alert">
          {erro}
        </Text>
      )}
    </View>
  );
}

function SeletorLetra({
  valor,
  onChange,
}: {
  valor: LetraCedula;
  onChange: (l: LetraCedula) => void;
}) {
  return (
    <View style={s.seletor} accessibilityRole="radiogroup">
      {t.c3.cedula.letras.map((l) => {
        const ligado = valor === l;
        return (
          <Pressable
            key={l}
            testID={`c3-letra-${l}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: ligado }}
            onPress={() => onChange(l)}
            style={[s.letra, ligado && s.letraLigada]}
          >
            <Text style={[s.letraTexto, ligado && s.letraTextoLigada]}>
              {l}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CartaoPapel({
  ligado,
  onPress,
  icone,
  titulo,
  apoio,
  testID,
}: {
  ligado: boolean;
  onPress: () => void;
  icone: React.ReactNode;
  titulo: string;
  apoio: string;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: ligado }}
      onPress={onPress}
      style={[s.papel, ligado && s.papelLigado]}
    >
      <View style={s.papelIcone}>{icone}</View>
      <View style={s.papelTexto}>
        <Text style={s.papelTitulo}>{titulo}</Text>
        <Text style={s.papelApoio}>{apoio}</Text>
      </View>
      <View style={[s.marca, ligado && s.marcaLigada]}>
        {ligado && (
          <Icone nome="check" tamanho={17} cor={cor.branco} traco={2.6} />
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: {
    paddingHorizontal: espaco.margem,
    paddingTop: 32,
    paddingBottom: espaco.s6,
  },
  titulo: { ...texto.h1, color: cor.preto },
  bloco: { marginTop: 20 },
  blocoGrande: { marginTop: 28 },
  pergunta: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: cor.preto,
    marginBottom: 10,
  },
  rotulo: {
    fontSize: 15,
    lineHeight: 18,
    fontWeight: "600",
    color: cor.preto,
    marginBottom: 8,
  },
  linha: { flexDirection: "row", gap: 10 },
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
  centro: { textAlign: "center", paddingHorizontal: 8 },
  cedula: { letterSpacing: 1 },
  seletor: {
    flexDirection: "row",
    height: 56,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
    padding: 4,
    gap: 4,
  },
  letra: {
    width: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  letraLigada: { backgroundColor: cor.azul },
  letraTexto: { fontSize: 18, fontWeight: "700", color: cor.cinza500 },
  letraTextoLigada: { color: cor.branco },
  apoio: {
    ...texto.pequeno,
    fontWeight: "400",
    color: cor.cinza500,
  },
  erro: { ...texto.pequeno, color: cor.vermelho, marginTop: 6 },
  erroGeral: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: espaco.s3,
  },
  papeis: { gap: 12 },
  papel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 84,
    borderRadius: 22,
    backgroundColor: cor.cinza100,
    paddingLeft: 12,
    paddingRight: 18,
  },
  papelLigado: {
    backgroundColor: cor.azulClaro,
    borderWidth: 2.5,
    borderColor: cor.azul,
  },
  papelIcone: { width: 64, alignItems: "center", justifyContent: "center" },
  papelTexto: { flex: 1, minWidth: 0 },
  papelTitulo: {
    fontSize: 19,
    lineHeight: 23,
    fontWeight: "700",
    color: cor.preto,
  },
  papelApoio: {
    fontSize: 15,
    lineHeight: 20,
    color: cor.cinza500,
    marginTop: 3,
  },
  marca: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: cor.cinza300,
    alignItems: "center",
    justifyContent: "center",
  },
  marcaLigada: { backgroundColor: cor.azul, borderWidth: 0 },
  termos: { fontSize: 16, lineHeight: 22, color: cor.preto },
  link: { color: cor.azul, fontWeight: "700", textDecorationLine: "underline" },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
  },
});
