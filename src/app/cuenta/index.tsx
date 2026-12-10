// C6 · Mi cuenta (spec C6; D-080 a D-083). PY-057 + PY-206 + PY-323.
// Foto de perfil + [Cambiar foto] (V6 da troca), "María González · V-••••5678 · Datos
// aprobados ✓" (nome sem [Cambiar], D-082), telefone, carro + [Cambiar] (C4) com a troca em
// revisão, calificación do chofer, "Reportar un viaje de hoy" → C7, termos, Escríbenos,
// "Cerrar sesión", "Borrar mi cuenta".
import { type Href, router, useCanGoBack } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useConfig, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { supabase } from "@/api/supabase";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import {
  estadoDados,
  linhaDados,
  nomeDaConta,
  podeTrocarFoto,
  trocaCarro,
  trocaFoto,
} from "@/componentes/cadastro/conta";
import { CarroLado } from "@/componentes/CarroLado";
import {
  desfechoApagar,
  linkWhatsApp,
  rotuloViagem,
} from "@/componentes/chofer/conta";
import { useViagens } from "@/componentes/chofer/useViagens";
import { Dialogo } from "@/componentes/Dialogo";
import { FotoPerfil } from "@/componentes/FotoPerfil";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { cor, espaco } from "@/componentes/tema";
import { formatarPlaca, telefoneLocal } from "@/estado/conta";
import { useLocal } from "@/estado/store";
import { apagarLinkPendente } from "@/local/linkPendente";
import { apagarSeguidos, CHAVE_SEGUIDOS } from "@/local/trayectosSeguidos";
import { enviarEventos, registrarEvento } from "@/servicos/eventos";
import { versaoAtiva } from "@/servicos/versaoAtiva";
import { abrirWeb } from "@/servicos/web";
import { t } from "@/textos/es";

/** Sem sessão: a GuardaRota leva à C1. Os seguidos saem do celular (spec C6, D-093). */
function limparLocal() {
  useLocal.getState().definirPedidoCodigo(null);
  void apagarSeguidos();
  void apagarLinkPendente();
  queryClient.removeQueries({ queryKey: CHAVE_SEGUIDOS });
  queryClient.removeQueries({ queryKey: CHAVES.estado });
  queryClient.removeQueries({ queryKey: ["viagens"] });
}

function falhaDe(e: unknown): string {
  return e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor;
}

export default function C6() {
  const estado = useEstado().data;
  const contato = useConfig().data?.config.contato_suporte;
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [verViagens, setVerViagens] = useState(false);
  const viagens = useViagens(verViagens);
  const podeVoltar = useCanGoBack();
  // borrar
  const [borrar, setBorrar] = useState<"confirmar" | "pendente" | null>(null);
  const [falhaBorrar, setFalhaBorrar] = useState<string | null>(null);

  if (!estado) return <SafeAreaView style={s.tela} />;
  const { usuario, carro, verificacao, calificacao } = estado;
  const chofer = usuario.papel === "chofer";
  const whatsapp = linkWhatsApp(contato);
  const nome = nomeDaConta(estado);
  const dados = estadoDados(verificacao);
  const foto = trocaFoto(verificacao);
  const troca = trocaCarro(verificacao);
  const tc = t.confianca.c6;

  async function sair() {
    // O evento sai antes do signOut: sem sessão ele esperaria o próximo login.
    await registrarEvento("sessao_encerrada");
    await enviarEventos();
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
    setConfirmarSaida(false);
    limparLocal();
  }

  async function apagar() {
    setFalhaBorrar(null);
    try {
      const { rpc } = await import("@/api/rpc");
      const d = desfechoApagar(await rpc.apagarConta());
      if (d === "pendente") return setBorrar("pendente");
      if (d === "erro") return setFalhaBorrar(t.geral.erroServidor);
      // O servidor já apagou o usuário (e gravou conta_apagada): só falta o aparelho.
      await supabase.auth.signOut({ scope: "local" });
      setBorrar(null);
      limparLocal();
    } catch (e) {
      setFalhaBorrar(falhaDe(e));
    }
  }

  function reportar(apartado: string) {
    setVerViagens(false);
    router.push({ pathname: "/cuenta/reportar", params: { apartado } });
  }

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView
        contentContainerStyle={s.conteudo}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.cabeca}>
          <BotaoVoltar
            onPress={() => (podeVoltar ? router.back() : router.replace("/"))}
          />
          <Text style={s.titulo}>{t.c6.titulo}</Text>
        </View>

        <View style={s.perfil}>
          <View style={s.linha}>
            <FotoPerfil
              caminho={estado.identidade?.foto ?? null}
              nome={nome}
              tamanho={64}
            />
            <View style={s.linhaTexto}>
              <Text style={s.nome} testID="c6-dados">
                {linhaDados(estado)}
              </Text>
              <Text style={s.sub} testID="c6-telefone">
                {telefoneLocal(usuario.telefone)}
              </Text>
            </View>
          </View>
          <View style={s.botoesPerfil}>
            {verificacao.estado === "aprobada" && (
              <Botaozinho
                testID="c6-cambiar-foto"
                titulo={
                  foto?.tipo === "recusada"
                    ? t.verificacao.tomarOtra
                    : t.c6.cambiarFoto
                }
                desligado={!podeTrocarFoto(verificacao)}
                onPress={() => router.push("/verifica/perfil" as Href)}
              />
            )}
            {dados === "rechazada" && (
              <Botaozinho
                testID="c6-ver-que"
                titulo={t.c6.verQue}
                onPress={() => router.push("/verifica/falta" as Href)}
              />
            )}
          </View>
          {foto && (
            <Text
              style={[s.aviso, foto.tipo === "recusada" && s.avisoRecusa]}
              testID="c6-foto-troca"
            >
              {foto.texto}
            </Text>
          )}
          {whatsapp && (
            <Text
              style={s.link}
              accessibilityRole="link"
              testID="c6-dado-errado"
              onPress={() => void Linking.openURL(whatsapp)}
            >
              {t.c6.dadoErrado}
            </Text>
          )}
          {chofer && carro && (
            <View style={[s.linha, s.linhaComDivisorTopo]}>
              <View style={[s.avatar, s.avatarCarro]}>
                <CarroLado largura={44} />
              </View>
              <View
                style={s.linhaTexto}
                accessible
                accessibilityLabel={t.c6.tuCarro(
                  `${carro.modelo} ${carro.cor}`,
                  formatarPlaca(carro.placa),
                )}
              >
                <Text style={s.sub}>{t.c6.tuCarroRotulo}</Text>
                <Text style={s.carro} testID="c6-carro">
                  {carro.modelo} {carro.cor} · {formatarPlaca(carro.placa)}
                </Text>
              </View>
              <Botaozinho
                testID="c6-cambiar-carro"
                titulo={t.c6.cambiar}
                onPress={() => router.push("/cuenta/carro")}
              />
            </View>
          )}
          {chofer && troca && (
            <Text
              style={[s.aviso, troca.tipo === "recusada" && s.avisoRecusa]}
              testID="c6-carro-troca"
            >
              {troca.texto}
            </Text>
          )}
          {chofer && (
            <View style={[s.linhaCalificacion, s.linhaComDivisorTopo]}>
              <Text style={s.calificacion} testID="c6-calificacion">
                {calificacao && calificacao.media !== null
                  ? tc.calificacion(calificacao.media, calificacao.n)
                  : tc.semCalificacion}
              </Text>
            </View>
          )}
        </View>

        <View style={s.menu}>
          {chofer ? (
            <Item
              testID="c6-mis-trayectos"
              icone="volante"
              titulo={t.c6.misTrayectos.titulo}
              seta
              onPress={() => router.push("/cuenta/mis-trayectos" as Href)}
            />
          ) : (
            <Item
              testID="c6-trayectos-que-sigo"
              icone="bandeira"
              titulo={t.c6.trayectosQueSigo.titulo}
              seta
              onPress={() => router.push("/cuenta/trayectos-que-sigo" as Href)}
            />
          )}
          <Item
            testID="c6-reportar"
            icone="bandeira"
            titulo={t.c6.reportarViaje}
            seta
            onPress={() => setVerViagens(true)}
          />
          <Item
            testID="c6-terminos"
            icone="documento"
            titulo={t.c6.terminos}
            seta
            onPress={() => abrirWeb("terminos")}
          />
          <Item
            testID="c6-escribenos"
            icone="telefone"
            titulo={t.c6.escribenos}
            seta
            desligado={!whatsapp}
            onPress={() => whatsapp && void Linking.openURL(whatsapp)}
          />
          <Item
            testID="c6-cerrar-sesion"
            icone="sair"
            titulo={t.c6.cerrarSesion}
            onPress={() => setConfirmarSaida(true)}
          />
          <Item
            testID="c6-borrar"
            icone="lixeira"
            titulo={t.c6.borrarCuenta}
            perigo
            ultimo
            onPress={() => {
              setFalhaBorrar(null);
              setBorrar("confirmar");
            }}
          />
        </View>
      </ScrollView>

      <Text style={s.versao} testID="c6-versao">
        {versaoAtiva()}
      </Text>

      <Dialogo
        visivel={confirmarSaida}
        titulo={t.c6.sair.titulo}
        botoes={[
          { titulo: t.c6.sair.sim, onPress: sair },
          {
            titulo: t.c6.sair.cancelar,
            local: true,
            onPress: () => setConfirmarSaida(false),
          },
        ]}
        onFechar={() => setConfirmarSaida(false)}
      />

      <Dialogo
        visivel={borrar === "confirmar"}
        titulo={t.c6.borrar.titulo}
        texto={falhaBorrar ?? t.c6.borrar.texto}
        botoes={[
          { titulo: t.c6.borrar.sim, variante: "perigo", onPress: apagar },
          {
            titulo: t.c6.borrar.cancelar,
            local: true,
            onPress: () => setBorrar(null),
          },
        ]}
        onFechar={() => setBorrar(null)}
      />

      <Dialogo
        visivel={borrar === "pendente"}
        titulo={t.c6.borrar.pendente}
        botoes={[
          {
            titulo: t.c6.borrar.entendido,
            local: true,
            onPress: () => setBorrar(null),
          },
        ]}
        onFechar={() => setBorrar(null)}
      />

      <Modal
        transparent
        visible={verViagens}
        animationType="slide"
        onRequestClose={() => setVerViagens(false)}
      >
        <Pressable
          style={s.fundo}
          onPress={() => setVerViagens(false)}
          accessibilityLabel={t.chofer.conta.cerrar}
        >
          <Pressable
            style={s.folha}
            accessibilityRole="none"
            onPress={() => {}}
          >
            <View style={s.alca} />
            <Text style={s.folhaTitulo}>{t.c6.reportarViaje}</Text>
            {viagens.isPending ? (
              <ActivityIndicator style={s.carregando} color={cor.preto} />
            ) : viagens.isError ? (
              <Text style={s.folhaVazia}>{t.geral.erroServidor}</Text>
            ) : viagens.data.length === 0 ? (
              <Text style={s.folhaVazia} testID="c6-sem-viagens">
                {t.chofer.conta.semViagens}
              </Text>
            ) : (
              <ScrollView style={s.lista}>
                {viagens.data.map((v) => (
                  <Pressable
                    key={v.apartado_id}
                    testID={`c6-viagem-${v.apartado_id}`}
                    accessibilityRole="button"
                    onPress={() => reportar(v.apartado_id)}
                    style={({ pressed }) => [
                      s.viagem,
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text style={s.viagemTexto} numberOfLines={1}>
                      {rotuloViagem(v)}
                    </Text>
                    <Seta />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

/** [Cambiar] / [Cambiar foto] / [Ver qué] dentro do cartão do perfil */
function Botaozinho({
  testID,
  titulo,
  desligado,
  onPress,
}: {
  testID: string;
  titulo: string;
  desligado?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      disabled={desligado}
      onPress={onPress}
      style={({ pressed }) => [
        s.mudar,
        desligado && { opacity: 0.45 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={s.mudarTexto}>{titulo}</Text>
    </Pressable>
  );
}

/** › à direita do item */
function Seta() {
  return <Icone nome="seguir" cor={cor.cinza500} tamanho={22} traco={2.2} />;
}

function Item({
  testID,
  icone,
  titulo,
  seta,
  perigo,
  ultimo,
  desligado,
  onPress,
}: {
  testID: string;
  icone?: NomeIcone;
  titulo: string;
  seta?: boolean;
  perigo?: boolean;
  ultimo?: boolean;
  desligado?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      disabled={desligado}
      onPress={onPress}
      style={({ pressed }) => [
        s.item,
        ultimo && s.itemUltimo,
        desligado && { opacity: 0.45 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={s.itemIcone}>
        {icone && (
          <Icone nome={icone} cor={perigo ? cor.vermelho : cor.cinza500} />
        )}
      </View>
      <Text style={[s.itemTexto, perigo && s.itemPerigo]}>{titulo}</Text>
      {seta && <Seta />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 24 },
  cabeca: { flexDirection: "row", alignItems: "center", gap: 14 },
  titulo: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: "700",
    letterSpacing: -0.9,
    color: cor.preto,
  },
  perfil: {
    marginTop: 20,
    borderRadius: 24,
    backgroundColor: cor.cinza100,
    paddingVertical: 4,
    paddingHorizontal: 18,
  },
  linha: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 72,
    paddingVertical: 8,
  },
  linhaComDivisorTopo: { borderTopWidth: 1, borderTopColor: cor.cinza200 },
  botoesPerfil: { flexDirection: "row", gap: 10, paddingBottom: 10 },
  aviso: {
    fontSize: 15,
    lineHeight: 20,
    color: cor.cinza500,
    paddingBottom: 10,
  },
  avisoRecusa: { color: cor.vermelho },
  link: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
    color: cor.azul,
    paddingBottom: 12,
  },
  linhaCalificacion: { paddingVertical: 16 },
  calificacion: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "600",
    color: cor.preto,
  },
  linhaTexto: { flex: 1, minWidth: 0 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: cor.preto,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarCarro: { backgroundColor: cor.branco, overflow: "hidden" },
  nome: { fontSize: 17, lineHeight: 22, fontWeight: "700", color: cor.preto },
  sub: { fontSize: 15, lineHeight: 20, color: cor.cinza500, marginTop: 2 },
  carro: { fontSize: 17, lineHeight: 21, fontWeight: "700", color: cor.preto },
  mudar: {
    backgroundColor: cor.branco,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  mudarTexto: { fontSize: 16, fontWeight: "700", color: cor.preto },
  menu: { marginTop: 12 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  itemUltimo: { borderBottomWidth: 0 },
  itemIcone: { width: 24, alignItems: "center" },
  itemTexto: { flex: 1, fontSize: 18, fontWeight: "500", color: cor.preto },
  itemPerigo: { fontWeight: "700", color: cor.vermelho },
  versao: {
    textAlign: "center",
    fontSize: 14,
    color: cor.cinza500,
    paddingBottom: 30,
  },
  fundo: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  folha: {
    backgroundColor: cor.branco,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: espaco.margem,
    paddingTop: 10,
    paddingBottom: 30,
    maxHeight: "70%",
  },
  alca: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: cor.cinza200,
    marginBottom: 14,
  },
  folhaTitulo: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "700",
    color: cor.preto,
    marginBottom: 6,
  },
  folhaVazia: {
    fontSize: 17,
    lineHeight: 23,
    color: cor.cinza500,
    paddingVertical: 18,
  },
  carregando: { paddingVertical: 24 },
  lista: { flexGrow: 0 },
  viagem: {
    flexDirection: "row",
    alignItems: "center",
    height: 58,
    borderBottomWidth: 1,
    borderBottomColor: cor.cinza200,
  },
  viagemTexto: { flex: 1, fontSize: 18, fontWeight: "500", color: cor.preto },
});
