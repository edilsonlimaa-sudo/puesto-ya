// V1 · Verifica tu identidad (spec V1; D-080). Intro, permissão da câmera e retomada.
// Abre (ou retoma) a verificação da conta no servidor só no toque de [Empezar]/[Seguir].
import { type Href, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CHAVES, queryClient, useEstado } from "@/api/consultas";
import { ErroSemSinal } from "@/api/resposta";
import { rpc } from "@/api/rpc";
import type { Peca } from "@/api/tipos";
import { BotaoAcao } from "@/componentes/BotaoAcao";
import { BotaoVoltar } from "@/componentes/BotaoVoltar";
import { AvisoCamera } from "@/componentes/cadastro/AvisoCamera";
import {
  estadoV1,
  fotosQueFaltam,
  pecaParaSeguir,
} from "@/componentes/cadastro/fotos";
import { CarroLado } from "@/componentes/CarroLado";
import { EstadoTela } from "@/componentes/EstadoTela";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { cor, espaco, raio, texto } from "@/componentes/tema";
import { pecasConta, ROTA_DA_PECA } from "@/estado/verificacao";
import {
  cameraDisponivel,
  lerPermissaoCamera,
  type PermCamera,
  pedirPermissaoCamera,
} from "@/servicos/camera";
import { registrarEvento } from "@/servicos/eventos";
import { fotosLocais } from "@/servicos/fotosVerificacao";
import { t } from "@/textos/es";

const ICONE: Record<Peca, NomeIcone | "carro"> = {
  cedula: "documento",
  selfie: "user",
  licencia: "documento",
  carro: "carro",
  perfil: "user",
};

export default function V1() {
  const estado = useEstado().data;
  const [perm, setPerm] = useState<PermCamera | null>(null);
  const [tocou, setTocou] = useState(false);
  const [naoAbre, setNaoAbre] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const papel = estado?.usuario.papel ?? null;
  const voltarPara: Href = papel === "chofer" ? "/carro" : "/datos";

  useEffect(() => {
    void registrarEvento("cadastro_passo", { tela: "V1", acao: "vista" });
  }, []);

  // A permissão é relida ao voltar dos ajustes (spec V1).
  useEffect(() => {
    const ler = () => void lerPermissaoCamera().then(setPerm);
    ler();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") ler();
    });
    return () => sub.remove();
  }, []);

  // Voltar do Android: C4 (chofer) ou C3, só antes do primeiro envio (spec §1.4).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        router.push(voltarPara);
        return true;
      });
      return () => sub.remove();
    }, [voltarPara]),
  );

  if (!estado || !papel) return <EstadoTela tipo="carregando" />;

  const passos = pecasConta(papel);
  const conta = estado.verificacao.conta;
  const locais = conta?.estado === "rascunho" ? fotosLocais(conta.id) : [];
  const faltam = conta ? fotosQueFaltam(conta, passos, locais) : passos.length;
  const situacao = estadoV1({
    cameraDisponivel: cameraDisponivel && !naoAbre,
    perm,
    tocou,
    fotosTiradas: locais.length,
  });
  const chofer = papel === "chofer";
  const variante = chofer ? "chofer" : "primario";
  const v1 = t.verificacao.v1;

  async function seguir() {
    setErro(null);
    const p = await lerPermissaoCamera();
    setPerm(p);
    if (p !== "concedida") {
      setTocou(true);
      return;
    }
    try {
      const r = await rpc.iniciarVerificacao("conta");
      if (!r.ok) {
        if (r.campo === "identidade") router.push("/datos");
        else if (r.campo === "carro") router.push("/carro");
        else {
          await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
          router.replace("/");
        }
        return;
      }
      await queryClient.invalidateQueries({ queryKey: CHAVES.estado });
      const v = r.verificacao;
      const peca = pecaParaSeguir(v, passos, fotosLocais(v.id));
      router.push(ROTA_DA_PECA[peca] as Href);
    } catch (e) {
      setErro(
        e instanceof ErroSemSinal ? t.geral.semSinal : t.geral.erroServidor,
      );
    }
  }

  async function permitir() {
    const p = await pedirPermissaoCamera();
    void registrarEvento("permissao", {
      tipo: "camera",
      resultado: p === "concedida" ? "concedida" : "negada",
    });
    setPerm(p);
    if (p === "concedida") await seguir();
  }

  const aviso =
    situacao === "pedirCamara"
      ? "pedir"
      : situacao === "camaraNegada"
        ? "negada"
        : situacao === "camaraNaoAbre"
          ? "naoAbre"
          : null;

  return (
    <SafeAreaView style={s.tela}>
      <ScrollView contentContainerStyle={s.conteudo}>
        <BotaoVoltar onPress={() => router.push(voltarPara)} />
        <Text style={s.titulo}>{v1.titulo}</Text>
        <Text style={s.lead}>{v1.porque}</Text>
        <Text style={s.corpo}>{v1.quantas(passos.length)}</Text>

        <View style={s.lista}>
          {passos.map((p) => {
            const feita = locais.includes(p);
            return (
              <View key={p} style={s.item}>
                <View style={[s.icone, chofer && s.iconeChofer]}>
                  {ICONE[p] === "carro" ? (
                    <CarroLado largura={34} />
                  ) : (
                    <Icone
                      nome={ICONE[p] as NomeIcone}
                      tamanho={24}
                      cor={chofer ? cor.preto : cor.azul}
                    />
                  )}
                </View>
                <Text style={s.itemTexto}>{v1.lista[p]}</Text>
                {feita && (
                  <Icone
                    nome="check"
                    tamanho={22}
                    cor={cor.verde}
                    traco={2.6}
                  />
                )}
              </View>
            );
          })}
        </View>
        <Text style={s.apoio}>{v1.wifi}</Text>
      </ScrollView>

      <View style={s.acao}>
        {aviso ? (
          <AvisoCamera
            tipo={aviso}
            variante={variante}
            aoPermitir={permitir}
            aoReintentar={() => {
              setNaoAbre(false);
              setTocou(false);
            }}
          />
        ) : (
          <>
            {situacao === "retomando" && (
              <Text style={s.faltam} testID="v1-faltam">
                {v1.faltam(faltam)}
              </Text>
            )}
            {erro && (
              <Text style={s.erro} accessibilityRole="alert">
                {erro}
              </Text>
            )}
            <BotaoAcao
              testID="v1-empezar"
              titulo={situacao === "retomando" ? v1.seguir : v1.empezar}
              variante={variante}
              onPress={seguir}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.branco },
  conteudo: { paddingHorizontal: espaco.margem, paddingTop: 32 },
  titulo: { ...texto.h1, color: cor.preto, marginTop: 28 },
  lead: { ...texto.lead, color: cor.preto, marginTop: espaco.s4 },
  corpo: { ...texto.corpo, color: cor.cinza500, marginTop: espaco.s3 },
  lista: { marginTop: espaco.s6, gap: espaco.s3 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: raio.md,
    backgroundColor: cor.cinza100,
  },
  icone: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: cor.azulClaro,
    alignItems: "center",
    justifyContent: "center",
  },
  iconeChofer: { backgroundColor: cor.faixaAviso },
  itemTexto: {
    flex: 1,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600",
    color: cor.preto,
  },
  apoio: {
    ...texto.pequeno,
    fontWeight: "400",
    color: cor.cinza500,
    marginTop: espaco.s5,
  },
  acao: {
    paddingHorizontal: espaco.margem,
    paddingTop: espaco.s3,
    paddingBottom: 34,
    gap: espaco.s3,
  },
  faltam: {
    ...texto.lead,
    fontWeight: "700",
    color: cor.preto,
    textAlign: "center",
  },
  erro: {
    ...texto.corpo,
    color: cor.vermelho,
    fontWeight: "500",
    textAlign: "center",
  },
});
