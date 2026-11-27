// ============================================================
// dados.js - ponto único de acesso aos dados usado pelas telas.
//  - EXPO_PUBLIC_SERVIDOR_URL definida: banco COMPARTILHADO no servidor (remoto.js);
//    cliente e oficina em aparelhos diferentes veem a mesma agenda.
//  - Sem ela: banco local SQLite deste aparelho (db.js), como antes.
// As duas opções têm exatamente as mesmas funções e regras.
// ============================================================
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as local from "./db";
import { criarRemoto } from "./remoto";

const URL_SERVIDOR = (process.env.EXPO_PUBLIC_SERVIDOR_URL || "").trim();
export const BANCO_COMPARTILHADO = URL_SERVIDOR.length > 0;

const f = BANCO_COMPARTILHADO ? criarRemoto(URL_SERVIDOR, AsyncStorage) : local;

export const obterUsuarioLogado = f.obterUsuarioLogado;
export const buscarOficinas = f.buscarOficinas;
export const buscarOficinasPorPrefixo = f.buscarOficinasPorPrefixo;
export const cadastrarCliente = f.cadastrarCliente;
export const cadastrarOficina = f.cadastrarOficina;
export const login = f.login;
export const encerrarSessao = f.encerrarSessao;
export const listarVeiculos = f.listarVeiculos;
export const inserirVeiculo = f.inserirVeiculo;
export const atualizarVeiculo = f.atualizarVeiculo;
export const excluirVeiculo = f.excluirVeiculo;
export const listarAgendamentos = f.listarAgendamentos;
export const atualizarStatus = f.atualizarStatus;
export const listarHorariosOcupados = f.listarHorariosOcupados;
export const solicitarAgendamento = f.solicitarAgendamento;
export const listarMeusAgendamentos = f.listarMeusAgendamentos;
export const cancelarMeuAgendamento = f.cancelarMeuAgendamento;
