// Banco compartilhado: sobe o servidor de verdade (servidor/server.js) e usa o cliente remoto
// (src/database/remoto.js) em DOIS "aparelhos" com armazenamentos separados.
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const { criarRemoto } = require("./src/database/remoto");
const { proximosDias } = require("./src/utils/datas");

const PORTA = 3900 + Math.floor(Math.random() * 90);
const URL = `http://127.0.0.1:${PORTA}`;
const memoria = () => { const m = {}; return { getItem: async (k) => m[k] ?? null, setItem: async (k, v) => { m[k] = v; }, removeItem: async (k) => { delete m[k]; } }; };
const falha = async (fn, msg) => { try { await fn(); } catch (e) { assert(e.message.includes(msg), `esperava "${msg}" veio "${e.message}"`); return e; } assert.fail("deveria falhar: " + msg); };
const post = (corpo) => fetch(`${URL}/api/rpc`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

(async () => {
  const srv = spawn(process.execPath, ["--no-warnings", "-r", "./fixdate.js", path.join(process.env.FRONTEND_DIR, "servidor", "server.js")], {
    env: { ...process.env, PORT: String(PORTA), AGENDA_DB: ":memory:" }, stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(`${URL}/api/saude`)).ok) break; } catch (e) {} await new Promise((r) => setTimeout(r, 100)); }

    const celularDono = criarRemoto(URL, memoria());
    const celularCliente = criarRemoto(URL, memoria());

    // oficina se cadastra no celular A; cliente se cadastra no celular B escolhendo a oficina
    const dono = await celularDono.cadastrarOficina({ nomeOficina: "Oficina Rede", nome: "Dono Rede", email: "dono@rede.com", senha: "abc123" });
    assert.strictEqual(dono.perfil, "Oficina");
    const sugestoes = await celularCliente.buscarOficinasPorPrefixo("oficina r");
    assert(sugestoes.some((o) => o.nome === "Oficina Rede"));
    const cli = await celularCliente.cadastrarCliente({ nome: "Cli Rede", email: "cli@rede.com", senha: "abc123", nomeFantasia: "Oficina Rede" });
    assert.strictEqual(cli.oficina_nome, "Oficina Rede");
    console.log("ok  oficina (aparelho A) e cliente (aparelho B) usam o mesmo banco: a oficina criada no A é achada pelo B");

    // pedido feito no B aparece na agenda do A
    const v = await celularCliente.inserirVeiculo(cli.id, { modelo: "Gol", placa: "RED-0001", ano: 2016 });
    const dia = proximosDias(3)[2].iso;
    const ag = await celularCliente.solicitarAgendamento(cli.id, { data: dia, horario: "09:00", veiculoId: v.id, servico: "Troca de óleo" });
    const agenda = await celularDono.listarAgendamentos(dono.id);
    assert(agenda.some((x) => x.id === ag.id && x.status === "Agendado"));
    console.log("ok  pedido feito no aparelho B aparece na agenda do aparelho A");

    // confirmação no A aparece no B
    await celularDono.atualizarStatus(dono.id, ag.id, "Confirmado");
    assert.strictEqual((await celularCliente.listarMeusAgendamentos(cli.id)).find((x) => x.id === ag.id).status, "Confirmado");
    assert((await celularCliente.listarHorariosOcupados(cli.id, dia)).includes("09:00"));
    console.log("ok  confirmação feita no aparelho A aparece para o cliente no aparelho B");

    // permissões continuam valendo na rede
    await falha(() => celularCliente.listarAgendamentos(cli.id), "apenas para o dono da oficina");
    await falha(() => celularCliente.atualizarStatus(cli.id, ag.id, "Cancelado"), "apenas para o dono da oficina");
    console.log("ok  regras de permissão valem pela rede (cliente não lista agenda nem muda status)");

    // não dá para se passar por outro usuário mandando outro usuarioId
    const intruso = criarRemoto(URL, memoria());
    const r0 = await post({ fn: "listarAgendamentos", args: [dono.id] });
    assert.strictEqual(r0.status, 401);
    const outro = await intruso.cadastrarCliente({ nome: "Intruso", email: "intruso@rede.com", senha: "abc123", nomeFantasia: "Oficina Rede" });
    const falso = await falha(() => intruso.listarAgendamentos(dono.id), "apenas para o dono da oficina"); // o servidor troca pelo id do token
    assert(falso.erroApp);
    assert.deepStrictEqual(await intruso.listarVeiculos(cli.id), []); // vê os veículos DELE, não os do cli
    console.log("ok  sem token é recusado (401) e o usuarioId enviado é ignorado: vale o dono do token");

    // sessão: restaurar depois de reabrir o app (mesmo armazenamento) e sair
    const arm = memoria();
    const a1 = criarRemoto(URL, arm);
    await a1.login({ email: "dono@rede.com", senha: "abc123", perfil: "Oficina" });
    const a2 = criarRemoto(URL, arm); // "app reaberto"
    assert.strictEqual((await a2.obterUsuarioLogado()).email, "dono@rede.com");
    await a2.encerrarSessao();
    assert.strictEqual(await criarRemoto(URL, arm).obterUsuarioLogado(), null);
    console.log("ok  login persiste ao reabrir o app e some ao sair");

    // erros do banco chegam como mensagem amigável
    await falha(() => criarRemoto(URL, memoria()).login({ email: "dono@rede.com", senha: "errada1", perfil: "Oficina" }), "E-mail ou senha inválidos");
    const e = await falha(() => criarRemoto(URL, memoria()).cadastrarCliente({ nome: "X Y", email: "xy@rede.com", senha: "abc123", nomeFantasia: "Não existe" }), "Não encontramos");
    assert(e.erroApp);
    console.log("ok  erros de regra chegam ao app como mensagem amigável (erroApp)");

    // servidor fora do ar
    const fora = criarRemoto("http://127.0.0.1:1", memoria());
    await falha(() => fora.buscarOficinasPorPrefixo("of"), "Sem conexão com o servidor");
    // função inexistente
    assert.strictEqual((await post({ fn: "getDb", args: [] })).status, 404);
    console.log("ok  servidor fora do ar vira aviso claro; funções internas não podem ser chamadas");
  } finally {
    srv.kill();
  }
})().catch((e) => { console.error("FALHOU:", e); process.exit(1); });
