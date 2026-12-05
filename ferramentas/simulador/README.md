# Simulador (só `local`)

`linhas/*.json`: traços desenhados à mão sobre Maturín, **só coordenadas de teste**
(não são rotas de ninguém: o app nunca conhece rotas). Formato:

```json
{ "id": "centro-norte", "nome": "Centro → norte", "pontos": [[lat, lng], ...] }
```

Quem usa:

- o app, no modo local (PY-304): tocar no selo LOCAL e escolher um traço; o celular
  "anda" nele a 30 km/h, indo e voltando, e os pings vão com `simulado = true`;
- o simulador de choferes falsos (PY-070).

Traço novo: crie o JSON aqui e acrescente-o em `src/servicos/linhasSimuladas.ts`.
