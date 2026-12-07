// Diálogo de quem ainda não foi aprovado (spec "Estados da revisão"; D-080): ao tocar
// [Salir a rodar] na CH1 ou [Apartar] na P3, ou quando o servidor responde `nao_aprovado`.
// Os textos e os botões vêm de dialogoNaoAprovado (@/estado/verificacao).
import { type Href, router } from "expo-router";
import { Linking } from "react-native";

import { useConfig } from "@/api/consultas";
import type { VerificacaoEstado } from "@/api/tipos";
import { linkWhatsApp } from "@/componentes/chofer/conta";
import { type BotaoDialogo, Dialogo } from "@/componentes/Dialogo";
import {
  type BotaoDialogo as Botao,
  dialogoNaoAprovado,
} from "@/estado/verificacao";
import { t } from "@/textos/es";

export function DialogoNaoAprovado({
  visivel,
  verificacao,
  acao,
  onFechar,
}: {
  visivel: boolean;
  verificacao: Pick<VerificacaoEstado, "estado">;
  acao: "apartar" | "rodar";
  onFechar: () => void;
}) {
  const whatsapp = linkWhatsApp(useConfig().data?.config.contato_suporte);
  const d = dialogoNaoAprovado(verificacao, acao);
  const td = t.verificacao.dialogo;
  const variante = acao === "rodar" ? "chofer" : "primario";
  const botao: Record<Botao, BotaoDialogo> = {
    entendido: { titulo: td.entendido, onPress: onFechar, variante },
    verQue: {
      titulo: td.verQue,
      variante,
      onPress: () => {
        onFechar();
        router.push("/verifica/falta" as Href);
      },
    },
    ahoraNo: { titulo: td.ahoraNo, onPress: onFechar, local: true },
    escribirWhatsapp: {
      titulo: td.escribirWhatsapp,
      variante,
      onPress: () => {
        onFechar();
        if (whatsapp) void Linking.openURL(whatsapp);
      },
    },
  };
  return (
    <Dialogo
      visivel={visivel}
      titulo={d.texto}
      botoes={d.botoes.map((b) => botao[b])}
      onFechar={onFechar}
    />
  );
}
