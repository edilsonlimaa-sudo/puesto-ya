// C4 · Cambiar carro, pela C6 ou pela CH1 (spec C4). Com o chofer rodando,
// o servidor recusa (`rodando`, PY-060) e a tela mostra a frase da spec.
import { FormCarro } from "@/componentes/FormCarro";

export default function C4Editar() {
  return <FormCarro editar />;
}
