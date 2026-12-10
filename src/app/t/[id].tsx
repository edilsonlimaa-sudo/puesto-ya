// Link do trayecto (arq §9.9; D-094 item 5, D-095): `puestoya://t/<id>` chega aqui pelo
// expo-router. Grava o id como `link_pendente` e manda para "/": as checagens da §1.4 vêm
// primeiro (login, cadastro, pedido/apartado aberto); a P1 ou a CH1 consome o pendente.
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

import { EstadoTela } from "@/componentes/EstadoTela";
import { idDoLinkTrayecto } from "@/config/linkTrayecto";
import { gravarLinkPendente } from "@/local/linkPendente";

export default function LinkTrayecto() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    const valido = idDoLinkTrayecto(`/t/${id ?? ""}`);
    (valido ? gravarLinkPendente(valido) : Promise.resolve()).finally(() =>
      setPronto(true),
    );
  }, [id]);

  if (!pronto) return <EstadoTela tipo="carregando" />;
  return <Redirect href="/" />;
}
