// Cenas para as trilhas testarem sozinhas no modo LOCAL (base, 2026-12-06).
// Faz o papel do "outro lado" pelas RPCs reais, como o app dele faria.
//
// Para a trilha Passageiro (o chofer de teste José, +584140000011, faz o outro lado):
//   npm run cena -- chofer-perto <tel-passageira> [metros=600] [--manter <min>]
//                                                   José rodando no trayecto e no sentido da
//                                                   busca aberta dela (entra nele se precisar),
//                                                   vindo do sul a N metros; com --manter,
//                                                   segue mandando ping e se aproximando
//   npm run cena -- atender <si|no> [espera_s=3]    espera o próximo pedido para o José (até 90 s),
//                                                   dá o recibo na hora e responde depois de N s
//   npm run cena -- andar <m> [<m> …]               o José manda pings a essas distâncias da
//                                                   esquina do apartado dele, 4 s entre eles
//                                                   (≤ 400 m: B4; o B5 vem do [Llegué], D-089)
//   npm run cena -- chofer <acao>                   ação do José no apartado: subiu, nao_estava,
//                                                   nao_vou_poder_passar, vencido_si, vencido_no,
//                                                   deixar (deixa de rodar)
// Para a trilha Chofer (uma passageira de teste faz o outro lado):
//   npm run push:teste -- pedido <tel-chofer>      pedido de verdade para você (já existia)
//   npm run cena -- passageira <acao> <tel-chofer>  ação da passageira no seu pedido/apartado:
//                                                   cancelar (Ya no lo necesito), nao_chegou
//                                                   (José no llegó), ja_subi, cancelar-pedido
//   npm run cena -- andar <m> [<m> …] --chofer <tel> pings da SUA conta (com o app parado)
// Geral:
//   npm run cena -- estado <tel>                    sessão, pedido e apartado abertos
//
// Só contas de teste e as faixas das trilhas. Nada daqui existe fora do modo local.
import {
  comoUsuario,
  esperar,
  lit,
  mensagemDeErro,
  sql,
  uid,
} from "./banco-local.mjs";

const JOSE = "+584140000011";
const SUL = 110600; // m por grau de latitude, aqui

const args = process.argv.slice(2);
const iChofer = args.indexOf("--chofer");
const telChofer = iChofer >= 0 ? args.splice(iChofer, 2)[1] : JOSE;
const iManter = args.indexOf("--manter");
const manterMin = iManter >= 0 ? Number(args.splice(iManter, 2)[1] ?? 5) : 0;
const [cmd, ...resto] = args;

function exigirOk(r, oque) {
  if (!r?.ok) throw new Error(`${oque}: ${JSON.stringify(r?.erro ?? r)}`);
  return r;
}

function apartadoDoChofer(ch) {
  const linha =
    sql(`select a.id, extensions.st_y(a.esquina::extensions.geometry), extensions.st_x(a.esquina::extensions.geometry)
                       from public.apartados a where a.chofer_id = ${lit(ch)} and a.estado <> 'fechado'
                      order by a.aceito_em desc limit 1`);
  if (!linha) throw new Error("Esse chofer não tem apartado aberto.");
  const [id, lat, lng] = linha.split("|");
  return { id, lat: Number(lat), lng: Number(lng) };
}

/**
 * O alvo da busca aberta (trayecto e sentido) e a esquina. A busca ainda guarda só a ponta
 * de destino: usa o trayecto de teste "Centro ⇄ <ponta>" (ou "Tipuro ⇄ Centro"), indo
 * para ela.
 */
function alvoDaBusca(pa) {
  const b =
    sql(`select testes.trayecto(case when interno.normalizar(b.ponta) = 'centro' then 'Tipuro' else 'Centro' end,
                                 btrim(b.ponta))::text || '_b',
                 extensions.st_y(b.esquina::extensions.geometry), extensions.st_x(b.esquina::extensions.geometry)
            from public.buscas b where b.passageiro_id = ${lit(pa)} and b.encerrada_em is null
           order by b.criada_em desc limit 1`);
  if (!b)
    throw new Error(
      "Essa passageira não tem busca aberta (marque a esquina na P2 antes).",
    );
  const [alvo, lat, lng] = b.split("|");
  const [trayecto, sentido] = alvo.split("_");
  return { trayecto, sentido, lat: Number(lat), lng: Number(lng) };
}

/** José rodando no trayecto e sentido da busca aberta da passageira, vindo do sul a `metros`. */
function choferPerto(telPass, metros = 600) {
  const pa = uid(telPass);
  const ch = uid(telChofer);
  const { trayecto, sentido, lat, lng } = alvoDaBusca(pa);
  // sessão nova no trayecto dela (a de antes, se houver, sai); ele entra no trayecto
  // sem passar pelo limite de 3 (fica com os 3 mais recentes)
  sql(
    `select testes.chamar(${lit(ch)}, 'select public.deixar_de_rodar(true)')`,
  );
  sql(`insert into public.trayecto_choferes (chofer_id, trayecto_id, ultima_vez)
       values (${lit(ch)}, ${lit(trayecto)}, now())
       on conflict (chofer_id, trayecto_id) do update set ultima_vez = now();
       delete from public.trayecto_choferes x where x.chofer_id = ${lit(ch)}
          and x.trayecto_id not in (select y.trayecto_id from public.trayecto_choferes y
                                     where y.chofer_id = ${lit(ch)} order by y.ultima_vez desc limit 3);`);
  exigirOk(
    comoUsuario(
      ch,
      `select public.sair_a_rodar(${lit(trayecto)}, ${lit(sentido)}, 3, ${lat - 0.02}, ${lng})`,
    ),
    "sair_a_rodar",
  );
  const letreiro = sql(`select case ${lit(sentido)} when 'a' then ponta_a else ponta_b end
                         from public.trayectos where id = ${lit(trayecto)}`);
  sql(`
    do $$
    declare
      v_ses uuid := (select id from public.sessoes_rodar where chofer_id = ${lit(ch)} and estado = 'rodando');
      ag timestamptz := interno.agora();
      p0 extensions.geography := extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat} - ${metros} / ${SUL}.0), 4326)::extensions.geography;
    begin
      insert into public.posicoes_chofer (sessao_id, chofer_id, geo, precisao_m, atualizado_em,
                                          m1_geo, m1_em, m2_geo, m2_em, m3_geo, m3_em)
      values (v_ses, ${lit(ch)}, p0, 10, ag - interval '5 seconds', p0, ag - interval '5 seconds',
              extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat} - (${metros} + 100) / ${SUL}.0), 4326)::extensions.geography,
              ag - interval '25 seconds',
              extensions.st_setsrid(extensions.st_makepoint(${lng}, ${lat} - (${metros} + 200) / ${SUL}.0), 4326)::extensions.geography,
              ag - interval '45 seconds')
      on conflict (sessao_id) do update set geo = excluded.geo, atualizado_em = excluded.atualizado_em,
         m1_geo = excluded.m1_geo, m1_em = excluded.m1_em, m2_geo = excluded.m2_geo, m2_em = excluded.m2_em,
         m3_geo = excluded.m3_geo, m3_em = excluded.m3_em;
      update public.sessoes_rodar set ultimo_ping_em = ag - interval '5 seconds' where id = v_ses;
    end $$;`);
  console.log(
    `✔ ${telChofer} rodando para "${letreiro}", a ${metros} m da esquina, vindo na direção dela.`,
  );
  console.log(
    "  Ele aparece na lista da P3 na próxima atualização. Antes de tocar [Apartar]: npm run cena -- atender si",
  );
}

/**
 * Com `--manter <min>`: o chofer continua mandando ping a cada 10 s, chegando 25 m mais
 * perto da esquina da busca a cada vez (≈ 9 km/h), sem passar de 200 m. Sem isso, com um
 * ping só, ele sai da lista por "sem sinal" depois de ~40 s. Ctrl+C para parar antes.
 */
async function manterVindo(telPass, metros, minutos) {
  const pa = uid(telPass);
  const ch = uid(telChofer);
  const b =
    sql(`select extensions.st_y(b.esquina::extensions.geometry), extensions.st_x(b.esquina::extensions.geometry)
                   from public.buscas b where b.passageiro_id = ${lit(pa)} and b.encerrada_em is null
                  order by b.criada_em desc limit 1`);
  if (!b) return;
  const [lat, lng] = b.split("|").map(Number);
  const ate = Date.now() + minutos * 60_000;
  let d = metros;
  console.log(
    `… mantendo ${telChofer} vindo por ${minutos} min (Ctrl+C para parar)`,
  );
  while (Date.now() < ate) {
    await esperar(10_000);
    // com apartado, ele anda até a esquina do apartado pelo `andar`; aqui só segue vindo
    if (
      sql(
        `select 1 from public.apartados where chofer_id = ${lit(ch)} and estado <> 'fechado' limit 1`,
      )
    ) {
      console.log(
        "✔ ele já tem apartado: use `andar` para aproximar. Parando o --manter.",
      );
      return;
    }
    d = Math.max(200, d - 25);
    const r = comoUsuario(
      ch,
      `select public.ping(${lat - d / SUL}, ${lng}, 9, 10, ${lit(new Date().toISOString())}, false)`,
    );
    if (!r?.ok || r.sessao_estado !== "rodando") {
      console.log("✖ a sessão dele acabou; parando o --manter.");
      return;
    }
  }
  console.log("✔ --manter terminou.");
}

/** Espera o próximo pedido, dá o recibo na hora (o pedido vence em 5 s sem ele) e responde. */
async function atender(resposta, esperaS = 3) {
  if (resposta !== "si" && resposta !== "no")
    throw new Error("Uso: atender <si|no> [espera_s]");
  const ch = uid(telChofer);
  console.log(`… esperando um pedido para ${telChofer} (até 90 s)`);
  const ate = Date.now() + 90_000;
  while (Date.now() < ate) {
    const id =
      sql(`select id from public.pedidos where chofer_id = ${lit(ch)} and estado = 'criado'
                     and criado_em > now() - interval '10 seconds' order by criado_em desc limit 1`);
    if (id) {
      exigirOk(
        comoUsuario(
          ch,
          `select public.recibo('pedido', ${lit(id)}, 'realtime')`,
        ),
        "recibo",
      );
      console.log(
        `✔ pedido chegou; recibo dado. Respondendo "${resposta}" em ${esperaS} s…`,
      );
      await esperar(Number(esperaS) * 1000);
      const r = comoUsuario(
        ch,
        `select public.responder_pedido(${lit(id)}, ${lit(resposta)})`,
      );
      console.log(
        r?.ok
          ? `✔ respondeu ${resposta}.`
          : `✖ responder_pedido: ${JSON.stringify(r?.erro ?? r)}`,
      );
      return;
    }
    await esperar(400);
  }
  throw new Error("Nenhum pedido chegou em 90 s.");
}

/** Pings do chofer a essas distâncias da esquina do apartado dele, 4 s entre eles. */
async function andar(distancias) {
  if (!distancias.length) throw new Error("Uso: andar <m> [<m> …]");
  const ch = uid(telChofer);
  for (const [i, m] of distancias.entries()) {
    const a = apartadoDoChofer(ch);
    const lat = a.lat - Number(m) / SUL;
    const r = comoUsuario(
      ch,
      `select public.ping(${lat}, ${a.lng}, 20, 10, ${lit(new Date().toISOString())}, false)`,
    );
    const d = r?.distancias?.find((x) => x.apartado_id === a.id);
    console.log(
      r?.ok
        ? `✔ ping a ${m} m: ${d ? `${d.estado}, ${d.distancia_m} m` : "sem apartado no retorno"}`
        : `✖ ping: ${JSON.stringify(r?.erro ?? r)}`,
    );
    if (i < distancias.length - 1) await esperar(4000);
  }
}

function acaoChofer(acao) {
  const ch = uid(telChofer);
  if (acao === "deixar") {
    const r = comoUsuario(ch, "select public.deixar_de_rodar(true)");
    console.log(
      r?.ok ? "✔ deixou de rodar." : `✖ ${JSON.stringify(r?.erro ?? r)}`,
    );
    return;
  }
  const validas = [
    "subiu",
    "nao_estava",
    "nao_vou_poder_passar",
    "vencido_si",
    "vencido_no",
  ];
  if (!validas.includes(acao))
    throw new Error(`Uso: chofer <${validas.join("|")}|deixar>`);
  const a = apartadoDoChofer(ch);
  const r = comoUsuario(
    ch,
    `select public.acao_apartado(${lit(a.id)}, ${lit(acao)})`,
  );
  console.log(r?.ok ? `✔ ${acao}.` : `✖ ${JSON.stringify(r?.erro ?? r)}`);
}

function acaoPassageira(acao, telCh) {
  const ch = uid(telCh);
  if (acao === "cancelar-pedido") {
    const linha =
      sql(`select id, passageiro_id from public.pedidos where chofer_id = ${lit(ch)}
                        and estado in ('criado','entregue') order by criado_em desc limit 1`);
    if (!linha) throw new Error("Nenhum pedido aberto para esse chofer.");
    const [id, pa] = linha.split("|");
    const r = comoUsuario(pa, `select public.cancelar_pedido(${lit(id)})`);
    console.log(
      r?.ok
        ? "✔ a passageira cancelou o pedido."
        : `✖ ${JSON.stringify(r?.erro ?? r)}`,
    );
    return;
  }
  const mapa = {
    cancelar: ["cancelar", "nao_preciso"],
    nao_chegou: ["cancelar", "nao_chegou"],
    ja_subi: ["ja_subi", null],
  };
  if (!mapa[acao])
    throw new Error(
      "Uso: passageira <cancelar|nao_chegou|ja_subi|cancelar-pedido> <tel-chofer>",
    );
  const linha =
    sql(`select id, passageiro_id from public.apartados where chofer_id = ${lit(ch)}
                      and estado <> 'fechado' order by aceito_em desc limit 1`);
  if (!linha) throw new Error("Esse chofer não tem apartado aberto.");
  const [id, pa] = linha.split("|");
  const [a, motivo] = mapa[acao];
  const r = comoUsuario(
    pa,
    `select public.acao_apartado(${lit(id)}, ${lit(a)}${motivo ? `, ${lit(motivo)}` : ""})`,
  );
  console.log(
    r?.ok ? `✔ a passageira fez ${acao}.` : `✖ ${JSON.stringify(r?.erro ?? r)}`,
  );
}

function estado(tel) {
  const id = uid(tel);
  console.log(
    sql(
      `select s.estado as sessao, s.trayecto_id, s.ponta_a, s.ponta_b, s.sentido, s.livres, s.ocupados, s.apartados_n
                     from public.sessoes_rodar s where s.chofer_id = ${lit(id)} order by s.iniciou_em desc limit 1`,
      true,
    ),
  );
  console.log(
    sql(
      `select p.estado as pedido, to_char(p.criado_em, 'HH24:MI:SS') criado, p.recibo_canal, to_char(p.expira_em, 'HH24:MI:SS') expira
                     from public.pedidos p where p.chofer_id = ${lit(id)} or p.passageiro_id = ${lit(id)}
                    order by p.criado_em desc limit 2`,
      true,
    ),
  );
  console.log(
    sql(
      `select a.estado as apartado, a.resultado, a.distancia_atual_m, to_char(a.chegou_em, 'HH24:MI:SS') chegou
                     from public.apartados a where a.chofer_id = ${lit(id)} or a.passageiro_id = ${lit(id)}
                    order by a.aceito_em desc limit 2`,
      true,
    ),
  );
}

try {
  if (cmd === "chofer-perto") {
    const metros = Number(resto[1] ?? 600);
    choferPerto(resto[0], metros);
    if (manterMin > 0) await manterVindo(resto[0], metros, manterMin);
  } else if (cmd === "atender") await atender(resto[0], resto[1] ?? 3);
  else if (cmd === "andar") await andar(resto);
  else if (cmd === "chofer") acaoChofer(resto[0]);
  else if (cmd === "passageira") acaoPassageira(resto[0], resto[1]);
  else if (cmd === "estado") estado(resto[0]);
  else
    console.log(
      "Uso: npm run cena -- chofer-perto | atender | andar | chofer | passageira | estado (veja o topo de ferramentas/cena.mjs)",
    );
} catch (e) {
  console.error(`✖ ${mensagemDeErro(e)}`);
  process.exit(1);
}
