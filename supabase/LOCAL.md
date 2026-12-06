# Supabase local do Puesto Ya (D-064)

Só para a máquina de desenvolvimento. Nada daqui vale em `dev` ou `prod`.

## Subir

1. `docker ps`: pare o Supabase local de outro projeto (um por vez).
2. `npm run env:local` **antes do primeiro start**: grava o `supabase/.env` (`AMBIENTE=local` e o segredo do Send SMS Hook, gerado uma vez) e o `.env.local` do app com o IP da rede. Se o Supabase ainda não subiu, ele grava o primeiro e avisa; rode de novo depois do start.
3. `npx supabase start` e `npx supabase db reset` (migrações + `seed.sql`).
   **Depois de todo `db reset`:** `npm run env:local` (o Vault da enviar-push) e `npm run osm:local` (as esquinas de Maturín: o reset apaga `cruzamentos` e `ruas`, e sem elas a P2 só mostra "Esquina sin nombre").
4. `npm run verificar` antes de commitar.

## Contas de teste (`config.jsonc` → `auth.sms.test_otp`)

Entram sem SMS, com o código fixo **`123302`** (o mesmo para todas). Já vêm com nome, papel e, no chofer, carro. Estão marcadas `teste = true`, então ficam fora das métricas.

| Telefone | Papel | Nome | Carro |
|---|---|---|---|
| +58 414 000 0011 | chofer | José | Corsa gris · AB123CD · 4 puestos |
| +58 414 000 0012 | chofer | Luis | Aveo blanco · AC456DE · 4 puestos |
| +58 414 000 0013 | chofer | Carlos | Fiesta azul · AD789EF · 4 puestos |
| +58 414 000 0021 | passageiro | María | — |
| +58 414 000 0022 | passageiro | Ana | — |
| +58 414 000 0023 | passageiro | Pedro | — |

`+58 414 000 0001` (passageiro) e `+58 414 000 0002` (chofer) são do revisor da Play (arq §8.3, PY-048): mesmo código fixo, contas sem cadastro (passam pela C3).

## Código por SMS no modo local (PY-047/048)

Número comum: a C1 chama a Edge `pedir-codigo` (limites do `otp_envios`), a Auth gera o código e chama a Edge `hook-sms`, que **não fala com a Twilio**: escreve o código no log.

```
docker logs supabase_edge_runtime_puestoya 2>&1 | grep "[LOCAL]"
```

- Os limites valem: 3 códigos por hora por número, 5 em 24 h por aparelho, teto `sms_teto_hora` (o alerta ao fundador também vai para o log).
- Para zerar os limites: `delete from public.otp_envios;` no Studio.
- Os números de teste acima **não chamam o hook** (confirmado no local).
- Validade do código: o local fica com 6000 s (a CLI ignora `auth.sms.otp_expiry`); em dev/prod vale o `otp_expiry: 600` do `config.jsonc`.
- O provedor `twilio` do `config.jsonc` está ligado com valores de mentira só para a CLI não desligar o login por telefone; com o hook ligado, a Auth nunca o usa.

Esquinas de Maturín: entram pela importação OSM (PY-031, `ferramentas/osm`, Docker).

## Avisos e push no modo local (PY-024)

Todo aviso (`interno.avisar`) vai para o canal Realtime `usuario:{id}` e para a `fila_push`. O trigger chama a Edge `enviar-push` pelo pg_net.

- **Com a conta de serviço** (`supabase/fcm-conta-servico.json`, fora do git): a Edge manda pelo **FCM HTTP v1 de verdade**, também no local. O `npm run env:local` grava a chave em base64 no `supabase/.env` (`FCM_CONTA_SERVICO_B64`); nunca cole o conteúdo em chat nem em issue.
- **Sem ela:** envio a seco (D-064). A Edge escreve o aviso no log e marca enviado com `fila_push.simulado = true`.
- Trocou a chave ou o `supabase/.env`? A Edge só relê com `npx supabase functions serve --env-file supabase/.env` (recria só o contêiner das Edges) ou num stop/start.

```
docker logs supabase_edge_runtime_puestoya 2>&1 | grep "push"
```

No começo do log a Edge diz `FCM ligado (projeto …)` ou `sem conta de serviço (envio a seco)`.

- A URL e o segredo da Edge ficam no Vault do banco. **Depois de todo `npx supabase db reset`, rode `npm run env:local` de novo** (o reset apaga o Vault). Sem eles a fila só espera; nada quebra.
- Só sai push para quem tem token (`registrar_push_token`); sem token o aviso fica marcado `sem_token`.
- Erros do FCM: `UNREGISTERED` (ou 404) apaga o token e não tenta mais; o resto (`FCM_400`, `FCM_503`, `OAuth_…`) tenta até 3 vezes, uma a cada 30 s no mínimo (`repescar-push`).

## Teste de push no celular (PY-025, spikes 2 e 3)

Precisa do dev build mais novo instalado e do celular na mesma Wi-Fi do computador.

1. `npm run env:local` (o `.env.local` pega o IP da rede) e `npx expo start --dev-client --port 8082`.
2. No celular: abrir o app, ler o QR, entrar como **José** (+58 414 000 0011, código das contas de teste acima), aceitar os avisos na C5.
3. Conferir o token: `npm run push:teste -- estado` → `tokens` = 1.
4. Pedido de verdade: `npm run push:teste -- pedido` (uma passageira de teste pede ao José). Repetir com o app na frente, no fundo, com a tela bloqueada e tirado dos recentes.
5. Responder [No] ou [Sí, paso] na notificação e conferir com `npm run push:teste -- estado` (`recibo_canal`, `respondido`).
6. Passageiro (spike 2): entrar como María (+58 414 000 0021) e `npm run push:teste -- aviso +584140000021 B5`.
