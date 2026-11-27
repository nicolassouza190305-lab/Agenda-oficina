// ============================================================
// remoto.js - mesma interface do db.js, mas falando com o servidor (banco compartilhado).
// Cada função vira um POST /api/rpc. O login devolve um token, guardado no aparelho
// (AsyncStorage), que prova quem está logado nas chamadas seguintes.
// ============================================================

const CHAVE_TOKEN = "agenda.token";

function erroApp(mensagem) {
  const e = new Error(mensagem);
  e.erroApp = true;
  return e;
}

export function criarRemoto(baseUrl, armazenamento) {
  const url = String(baseUrl).replace(/\/+$/, "");
  let token = null;
  let lido = false;

  async function lerToken() {
    if (!lido) {
      try { token = await armazenamento.getItem(CHAVE_TOKEN); } catch (e) { token = null; }
      lido = true;
    }
    return token;
  }
  async function guardarToken(novo) {
    token = novo || null;
    lido = true;
    try {
      if (token) await armazenamento.setItem(CHAVE_TOKEN, token);
      else await armazenamento.removeItem(CHAVE_TOKEN);
    } catch (e) { /* sem armazenamento: vale só até fechar o app */ }
  }

  async function chamar(fn, args) {
    const tk = await lerToken();
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 15000);
    let resp;
    try {
      resp = await fetch(`${url}/api/rpc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fn, args, token: tk }),
        signal: controle.signal,
      });
    } catch (e) {
      throw erroApp("Sem conexão com o servidor da oficina. Confira o Wi-Fi e o endereço configurado.");
    } finally {
      clearTimeout(limite);
    }
    let corpo = null;
    try { corpo = await resp.json(); } catch (e) { /* sem corpo */ }
    if (!resp.ok) {
      if (resp.status === 401) await guardarToken(null);
      const msg = corpo?.erro || `O servidor respondeu com erro ${resp.status}.`;
      throw corpo?.erroApp ? erroApp(msg) : new Error(msg);
    }
    if (corpo && "token" in corpo) await guardarToken(corpo.token);
    return corpo?.resultado;
  }

  return {
    // sem token guardado não há ninguém logado
    async obterUsuarioLogado() {
      if (!(await lerToken())) return null;
      try {
        return (await chamar("obterUsuarioLogado", [])) ?? null;
      } catch (e) {
        if (e.erroApp && /Sess/.test(e.message)) return null; // token vencido
        throw e;
      }
    },
    buscarOficinas: (...a) => chamar("buscarOficinas", a),
    buscarOficinasPorPrefixo: (...a) => chamar("buscarOficinasPorPrefixo", a),
    cadastrarCliente: (...a) => chamar("cadastrarCliente", a),
    cadastrarOficina: (...a) => chamar("cadastrarOficina", a),
    login: (...a) => chamar("login", a),
    async encerrarSessao() {
      if (!(await lerToken())) return;
      try { await chamar("encerrarSessao", []); } finally { await guardarToken(null); }
    },
    listarVeiculos: (...a) => chamar("listarVeiculos", a),
    inserirVeiculo: (...a) => chamar("inserirVeiculo", a),
    atualizarVeiculo: (...a) => chamar("atualizarVeiculo", a),
    excluirVeiculo: (...a) => chamar("excluirVeiculo", a),
    listarAgendamentos: (...a) => chamar("listarAgendamentos", a),
    atualizarStatus: (...a) => chamar("atualizarStatus", a),
    listarHorariosOcupados: (...a) => chamar("listarHorariosOcupados", a),
    solicitarAgendamento: (...a) => chamar("solicitarAgendamento", a),
    listarMeusAgendamentos: (...a) => chamar("listarMeusAgendamentos", a),
    cancelarMeuAgendamento: (...a) => chamar("cancelarMeuAgendamento", a),
  };
}
