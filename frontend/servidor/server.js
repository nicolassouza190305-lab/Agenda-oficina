// ============================================================
// Servidor da agenda (banco compartilhado)
//
//   cd frontend && npm run servidor
//
// Resolve a limitação "cada celular tem o seu próprio banco": cliente e oficina, em
// aparelhos diferentes, passam a usar UM banco só, que fica neste computador.
//
// Como funciona: este servidor executa o MESMO código de regras do app (src/database/db.js)
// sobre um arquivo SQLite (servidor/dados/oficina.db), então as validações e permissões são
// idênticas e já cobertas pelos testes. O app manda "qual função chamar" e os argumentos
// (POST /api/rpc); o servidor devolve o resultado.
//
// Segurança: o login devolve um TOKEN. Nas funções que dependem do usuário, o servidor ignora
// o usuarioId enviado pelo app e usa o dono do token, então um aparelho não consegue se passar
// por outro usuário. Para uso em sala/rede local (HTTP, sem HTTPS).
// ============================================================
const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");

let ts;
try { ts = require("typescript"); } catch (e) {
  console.error("Falta o typescript. Rode 'npm install' na pasta frontend antes."); process.exit(1);
}
let DatabaseSync;
try { ({ DatabaseSync } = require("node:sqlite")); } catch (e) {
  console.error("O servidor precisa do Node 22.5 ou mais novo (módulo node:sqlite). Versão atual: " + process.version);
  process.exit(1);
}

const PORTA = Number(process.env.PORT || 3000);
const ARQUIVO_DB = process.env.AGENDA_DB || path.join(__dirname, "dados", "oficina.db");
if (ARQUIVO_DB !== ":memory:") fs.mkdirSync(path.dirname(ARQUIVO_DB), { recursive: true });

// 1) converte o código do app (mesmo método dos testes) numa pasta temporária
const raiz = path.join(__dirname, "..");
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "agenda-servidor-"));
for (const arq of ["database/db.js", "database/seguranca.js", "mocks/data.js", "utils/datas.js"]) {
  const fonte = fs.readFileSync(path.join(raiz, "src", arq), "utf8");
  const js = ts.transpileModule(fonte, { compilerOptions: { module: "commonjs", target: "es2020", allowJs: true } }).outputText;
  const destino = path.join(pasta, "src", arq);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, js);
}
process.on("exit", () => { try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (e) {} });
process.on("SIGINT", () => process.exit(0));

// 2) adaptador do expo-sqlite sobre o node:sqlite, apontando para o arquivo do servidor
const shim = path.join(pasta, "node_modules", "expo-sqlite");
fs.mkdirSync(shim, { recursive: true });
fs.writeFileSync(path.join(shim, "index.js"), `
const { DatabaseSync } = require("node:sqlite");
exports.openDatabaseAsync = async () => {
  const db = new DatabaseSync(process.env.AGENDA_DB_EFETIVO);
  return {
    async execAsync(sql) { db.exec(sql); },
    async runAsync(sql, p = []) { const r = db.prepare(sql).run(...p); return { lastInsertRowId: Number(r.lastInsertRowid), changes: r.changes }; },
    async getFirstAsync(sql, p = []) { return db.prepare(sql).get(...p) ?? null; },
    async getAllAsync(sql, p = []) { return db.prepare(sql).all(...p); },
    async withTransactionAsync(fn) { db.exec("BEGIN"); try { await fn(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } },
  };
};`);
process.env.AGENDA_DB_EFETIVO = ARQUIVO_DB;
const banco = require(path.join(pasta, "src", "database", "db.js"));

// 3) tokens de login (tabela própria, no mesmo arquivo)
const tokensDb = new DatabaseSync(ARQUIVO_DB);
tokensDb.exec("CREATE TABLE IF NOT EXISTS sessoes_app (token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL, criado_em TEXT NOT NULL)");
const criarToken = (usuarioId) => {
  const token = crypto.randomBytes(24).toString("hex");
  tokensDb.prepare("INSERT INTO sessoes_app (token, usuario_id, criado_em) VALUES (?, ?, ?)").run(token, usuarioId, new Date().toISOString());
  return token;
};
const donoDoToken = (token) =>
  token ? tokensDb.prepare("SELECT usuario_id FROM sessoes_app WHERE token = ?").get(String(token))?.usuario_id ?? null : null;
const apagarToken = (token) => tokensDb.prepare("DELETE FROM sessoes_app WHERE token = ?").run(String(token));

// 4) quais funções o app pode chamar
const ABERTAS = ["buscarOficinas", "buscarOficinasPorPrefixo"]; // sem login
const ENTRADA = ["login", "cadastrarCliente", "cadastrarOficina"]; // devolvem usuário e criam o token
const DO_USUARIO = [ // exigem token; o 1º argumento (usuarioId) vem do token
  "listarVeiculos", "inserirVeiculo", "atualizarVeiculo", "excluirVeiculo",
  "listarAgendamentos", "atualizarStatus", "listarHorariosOcupados",
  "solicitarAgendamento", "listarMeusAgendamentos", "cancelarMeuAgendamento",
];

class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function tratar({ fn, args, token }) {
  args = Array.isArray(args) ? args : [];
  if (ABERTAS.includes(fn)) return { resultado: await banco[fn](...args) };
  if (ENTRADA.includes(fn)) {
    const usuario = await banco[fn](...args);
    return { resultado: usuario, token: criarToken(usuario.id) };
  }
  if (fn === "obterUsuarioLogado" || fn === "encerrarSessao" || DO_USUARIO.includes(fn)) {
    const usuarioId = donoDoToken(token);
    if (usuarioId == null) throw new ErroHttp(401, "Sessão expirada. Entre novamente.");
    if (fn === "obterUsuarioLogado") return { resultado: await banco.obterUsuarioPorId(usuarioId) };
    if (fn === "encerrarSessao") { apagarToken(token); return { resultado: null, token: null }; }
    return { resultado: (await banco[fn](usuarioId, ...args.slice(1))) ?? null };
  }
  throw new ErroHttp(404, "Operação desconhecida.");
}

// uma operação por vez: a conexão SQLite é única e há transações
let fila = Promise.resolve();
const naFila = (tarefa) => { const r = fila.then(tarefa); fila = r.catch(() => {}); return r; };

function responder(res, status, corpo) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  });
  res.end(JSON.stringify(corpo));
}

const servidor = http.createServer((req, res) => {
  if (req.method === "OPTIONS") return responder(res, 204, {});
  if (req.method === "GET" && req.url === "/api/saude") return responder(res, 200, { ok: true });
  if (req.method !== "POST" || req.url !== "/api/rpc") return responder(res, 404, { erro: "Não encontrado." });
  let texto = "";
  req.on("data", (c) => { texto += c; if (texto.length > 200000) req.destroy(); });
  req.on("end", async () => {
    let pedido;
    try { pedido = JSON.parse(texto); } catch (e) { return responder(res, 400, { erro: "Pedido inválido." }); }
    try {
      responder(res, 200, await naFila(() => tratar(pedido || {})));
    } catch (e) {
      if (e instanceof ErroHttp) return responder(res, e.status, { erro: e.message, erroApp: true });
      if (e && e.erroApp) return responder(res, 400, { erro: e.message, erroApp: true });
      console.error("[erro]", pedido && pedido.fn, e && e.message);
      responder(res, 500, { erro: "Erro interno do servidor." });
    }
  });
});

servidor.listen(PORTA, "0.0.0.0", () => {
  console.log(`Servidor da agenda no ar na porta ${PORTA}  (banco: ${ARQUIVO_DB})`);
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
  console.log("No app, crie frontend/.env com UMA destas linhas (o celular precisa estar no mesmo Wi-Fi):");
  for (const ip of ips) console.log(`  EXPO_PUBLIC_SERVIDOR_URL=http://${ip}:${PORTA}`);
  console.log("Depois reinicie o app com: npx expo start -c");
});
