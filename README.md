# Puesto Ya

Puesto Ya digitaliza o **por puesto**, o transporte compartilhado de carros com letreiro da Venezuela. O chofer mostra no app o que diz o letreiro do carro; o passageiro vê os carros que vêm para a esquina dele e **aparta um puesto**. A divulgação começa em Maturín, mas o app funciona em qualquer cidade pela posição do GPS.

## O problema

- **Passageiro:** espera na esquina sem saber se vem carro para onde ele vai, se vem cheio ou se vai passar por ali.
- **Chofer:** roda com puestos vazios sem saber onde tem gente esperando.

## O que o app é, e o que não é

- É um **quadro de informação** entre chofer e passageiro: quem está rodando, o que diz o letreiro, a distância e quantos puestos livres há.
- **Não conhece rotas.** O destino é o texto livre do letreiro, em duas pontas ("Zona Industrial ⇄ Centro").
- **Não é táxi por app.** O carro faz o caminho de sempre; o passageiro só garante o lugar.
- **Não mexe com dinheiro.** Grátis, sem comissão, sem preço: "Le pagas al chofer como siempre."
- **Não promete horário.** Só distância, nunca minutos.

## Como funciona

**Chofer:** escreve o letreiro, marca o sentido e os puestos livres e sai a rodar. Os pedidos chegam com som e voz ("¿Pasas por Orinoco con Juncal?") e ele responde [Sí, paso] ou [No] em até 60 s. Controla os assentos com toques e vê quem o espera em cada esquina.

**Passageiro:** escolhe o destino e a esquina, vê os carros que vêm vindo (entre 150 m e 1 km) com modelo, cor, puestos e distância, e pede um puesto. Se o chofer diz "No", o app oferece o próximo carro. Com o "Sí", acompanha o carro ao vivo e tem 1 minuto de tolerância ao chegar.

**Confiança:** cadastro por telefone com código, privacidade (o servidor não guarda trajetos), reports revisados por uma pessoa, nunca bloqueio automático.

## Tecnologia

- **App:** Expo (React Native), só Android.
- **Servidor:** Supabase (Postgres + PostGIS, Edge Functions, Realtime, pg_cron).
- **Push:** FCM HTTP v1, só com dados (o texto é sempre do app).
- **Mapa:** MapLibre + OpenFreeMap; esquinas do OpenStreetMap.
- **SMS:** Twilio.
- **Testes:** Jest (lógica do app e das Edges) e pgTAP (banco).

## Rodar no local

Tudo roda contra um Supabase local (modo `AMBIENTE=local`, sem Twilio nem servidores de verdade). O passo a passo, as contas de teste e as ferramentas de teste estão em [`supabase/LOCAL.md`](supabase/LOCAL.md). Em resumo:

```bash
npm ci
npx supabase start
npm run env:local      # .env.local do app e supabase/.env (fora do git)
npm run osm:local      # esquinas de Maturín no banco local
npm run verificar      # typecheck, lint, Jest e pgTAP
npx expo start         # Expo Go / web; no Android, o dev build do EAS
```

Ferramentas de teste no local: `npm run simulador` (choferes falsos rodando), `npm run cena` (o outro lado de um pedido, pelas RPCs reais) e `npm run push:teste` (pedidos e avisos reais para o celular).

## Estado

v1 em desenvolvimento local: servidor e telas prontos; faltam a validação no celular, a nuvem (Supabase `dev`/`prod`, Twilio) e a Play Store. A especificação, a arquitetura, as decisões e o backlog ficam fora deste repositório (pasta `produto/` do projeto).
