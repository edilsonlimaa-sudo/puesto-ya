# Simulador (só `local`)

## Choferes falsos (PY-029/PY-070)

```
npm run simulador                 # 30 choferes andando nos traços de linhas/
npm run simulador -- --n 10       # outra quantidade (até 99)
npm run simulador -- --limpar     # apaga as contas falsas
```

- Roda em Node 24 (TypeScript direto, sem Deno), **só contra o Supabase local**: se o
  `supabase status` não apontar para `127.0.0.1`, ele para.
- Contas `+58 414 555 9001…9099`, criadas pela API de admin local. Entram com um JWT
  assinado com o segredo local: sem SMS e sem gastar o limite de logins.
- Usa as RPCs de verdade: `salvar_perfil`, `salvar_carro`, `sair_a_rodar`, `ping`
  (`simulado = true`), `atualizar_rodar` (vira o sentido no fim do traço; de vez em
  quando alguém sobe ou desce) e `deixar_de_rodar` no Ctrl+C.
- Responder pedidos (Sí/No/silêncio) entra com o PY-103.
- Rodar de novo reaproveita as contas e as sessões (reabertura ≤ 30 min).
- Pare com **Ctrl+C**: ele chama `deixar_de_rodar` para todos. Matar o processo de outro
  jeito deixa as sessões abertas; elas saem da grade em 40 s e fecham na próxima rodada.

## Traços (`linhas/*.json`)

Desenhados à mão sobre Maturín, **só coordenadas de teste** (não são rotas de ninguém:
o app nunca conhece rotas). Formato:

```json
{ "id": "centro-norte", "nome": "Centro → norte", "pontos": [[lat, lng], ...] }
```

Quem usa:

- o app, no modo local (PY-304): tocar no selo LOCAL e escolher um traço;
- o simulador acima, que dá a cada traço um letreiro de teste (`PONTAS` em `simulador.ts`).

Traço novo: crie o JSON aqui, acrescente-o em `src/servicos/linhasSimuladas.ts` e
dê a ele um letreiro em `PONTAS`.
