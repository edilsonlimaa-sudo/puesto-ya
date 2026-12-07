// C4 · Cambiar carro, pela C6 ou pela CH1 (spec C4). Com o chofer rodando, o servidor
// recusa (`rodando`, PY-060) e a tela mostra a frase da spec; carro novo numa conta
// aprovada segue para a V5 da troca.
import { FormC4 } from "@/componentes/cadastro/FormC4";

export default function C4Editar() {
  return <FormC4 editar />;
}
