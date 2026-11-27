# 🔧 Agenda de Serviços da Oficina

Aplicativo mobile desenvolvido em **React Native + Expo** para a disciplina de **Programação para Dispositivos Móveis em Android**.

**Dupla:** Nicolas Gabriel & Luiz Eduardo
**Entregas:** Checkpoint 2 – Interface funcional (16/10) · Checkpoint 3 – Persistência (23/10) · Avaliação 2 – CRUD (30/10) · **Pré-entrega – Release Candidate (13/11)**

---

## 📱 Sobre o projeto

O app conecta **clientes** e **oficinas mecânicas**:

- Cada **oficina** tem o seu cadastro, a sua agenda e os **seus clientes, com exclusividade**: o cliente pertence a uma única oficina e só agenda nela (ex.: o cliente *Nicolas* é da *Oficina GS* e só agenda na GS).
- O **cliente** cria sua conta informando o **nome fantasia** da sua oficina (só com um nome válido ele ganha acesso à agenda), cadastra seus veículos, consulta os dias e horários disponíveis **da sua oficina**, **solicita um horário** e acompanha o status do pedido. Também pode pedir uma pré-análise de problemas com um assistente de IA.
- A **oficina** (dono) vê só a agenda dos seus clientes e é a única que **confirma ou cancela** esses agendamentos.

O tema visual é *dark-first* com destaque laranja industrial.

## 🚦 Release Candidate (pré-entrega 13/11)

**Estado:** versão quase final. O fluxo principal está implementado e coberto por testes automatizados das regras do banco (tabela de testes abaixo); a interface foi revisada. O que ainda falta está na [lista de pendências](#-lista-de-pendências).

**Fluxo principal:** a oficina se cadastra → o cliente cria conta escolhendo a oficina → cadastra o veículo → solicita um horário → o dono confirma ou recusa → o cliente vê o resultado.

**Protótipo navegável:** `docs/prototipo/agenda-oficina-prototipo.html` abre direto no navegador (duplo clique, sem instalar nada) e reproduz as telas e regras do app com dados de exemplo. É uma página à parte para demonstração; o app real é o Expo em `frontend/`.

## ✅ Funcionalidades (Checkpoint 2)

| Tela | Perfil | Responsável | O que faz |
|------|--------|-------------|-----------|
| **Login / Cadastro** | Todos | Dupla | Entrar (Cliente ou Oficina) com senha verificada no banco. **Cliente** cria conta informando o **nome fantasia** da sua oficina (precisa existir); **Oficina** cadastra o próprio nome fantasia e a conta do dono |
| **Meus Veículos** | Cliente | Nicolas Gabriel | Lista **somente os veículos do cliente logado**; cadastro via modal com validação (modelo, placa e ano) |
| **Horários** | Cliente | Dupla | Escolhe o dia, vê quais horários da **sua oficina** estão disponíveis ou ocupados (sem dados de outros clientes) e toca em **Solicitar horário** (veículo + serviço). Acompanha o status em *Minhas solicitações* e pode **cancelar** a própria solicitação |
| **Agenda** | Oficina | Luiz Eduardo | Agenda por dia **só dos clientes da própria oficina**, filtros por status, **Confirmar / Recusar / Cancelar** (só o dono daquela oficina) |
| **Diagnóstico IA** | Todos | Dupla | Chat do *Mecânico IA*: sugere causas prováveis, serviços da oficina e urgência. **Modo demonstração** (respostas locais, sem internet nem chave) por padrão; com o backend configurado usa o Claude Haiku 4.5 |

### Validações básicas implementadas
- **Login:** exibe erro se e-mail ou senha estiverem vazios, se a senha estiver errada ou se o perfil escolhido não for o da conta.
- **Dias de atendimento:** a oficina funciona de **segunda a sexta**; sábado e domingo são fechados (não aparecem na lista de dias e o banco recusa pedidos nesses dias).
- **Solicitar horário:** exige um horário livre, um dos seus veículos e a descrição do serviço (3 a 120 caracteres); não aceita horário passado nem já ocupado.
- **Cadastro de cliente:** nome obrigatório, **oficina existente, escolhida nas sugestões ao digitar o nome fantasia** (aceita variações de maiúsculas, acentos e espaços; nome inexistente é recusado e a conta não é criada), e-mail válido e único, senha com no mínimo 6 caracteres e confirmação igual.
- **Cadastro de oficina:** nome fantasia único (sem diferenciar maiúsculas, acentos e espaços extras; mínimo 3 letras), nome do responsável, e-mail único e senha com no mínimo 6 caracteres.
- **Novo veículo:** exige modelo, placa e ano; placa é convertida para maiúsculas; ano e KM aceitam apenas teclado numérico.
- **Diagnóstico IA:** não envia mensagem vazia; limite de 500 caracteres; se o backend estiver configurado e cair, o chat responde no modo demonstração e avisa.

## 💾 Persistência (Checkpoint 3)

Os dados ficam em um banco **SQLite** local (`expo-sqlite`, arquivo `oficina.db`) e continuam no aparelho depois de fechar o app. Código em `frontend/src/database/db.js` (regras). As telas acessam os dados por `database/dados.js`, que usa o banco local ou, se configurado, o servidor compartilhado (veja *Como executar*).

| Tabela | Campos principais | Usada em |
|--------|-------------------|----------|
| `oficinas` | id, nome (nome fantasia, UNIQUE), nome_busca (chave normalizada, UNIQUE) | Cadastro de oficinas e vínculo do cliente pelo nome fantasia |
| `usuarios` | id, nome, e-mail (UNIQUE), senha_hash + salt, perfil (Cliente/Oficina), **oficina_id** | Login e cadastro. Todo usuário pertence a **uma** oficina |
| `sessao` | usuario_id | Mantém o usuário logado ao reabrir o app |
| `veiculos` | id, **usuario_id**, modelo, placa (UNIQUE), ano, km, cor | Meus Veículos |
| `agendamentos` | id, **data**, horário, cliente, veículo, placa, serviço, status, **usuario_id** (quem solicitou), **oficina_id** | Agenda e Horários |

- **Senhas** nunca são guardadas em texto: usa-se SHA-256 com salt aleatório (`seguranca.js`).
- **Cada cliente enxerga só os seus veículos** (`WHERE usuario_id = ?`).
- **Exclusividade por oficina:** o cliente fica ligado à oficina cujo **nome fantasia** informou no cadastro e **só agenda nela**. No cadastro, ao digitar as primeiras letras o app **sugere oficinas** cujo nome começa com o texto (ex.: `eron` → *Eron Auto*) e o cliente toca na desejada. Para não expor a lista completa, as sugestões só aparecem com **2+ letras**, casam só pelo **início** do nome e mostram **no máximo 5**; a validação final continua exigindo uma oficina existente. A busca ignora maiúsculas, acentos e espaços extras (`mecanica  premium` encontra *Mecânica Premium*). A oficina do pedido vem da conta dele, não de dados enviados pelo app. Cada oficina tem a sua agenda: o mesmo dia e horário pode estar livre em uma oficina e ocupado em outra.
- **Permissões aplicadas no banco**, não só na interface:
  - só a **Oficina** lista os agendamentos e altera o status (confirmar/cancelar), e **apenas os da própria oficina**: uma oficina não vê nem altera a agenda de outra;
  - o **Cliente** consulta apenas os horários ocupados de um dia **da sua oficina** (`SELECT horario ...`), sem nome, veículo ou serviço de ninguém, e só vê as **suas próprias** solicitações;
  - só o **Cliente** cadastra veículos.
- **Fluxo de agendamento:** o cliente solicita → entra como *Agendado* (aguardando confirmação) → o dono **confirma ou recusa** na aba Agenda → o cliente vê o resultado em *Minhas solicitações*.
- Um índice único no banco impede **reserva dupla** do mesmo horário **dentro da mesma oficina**; cancelar um agendamento libera o horário.
- Bancos de versões anteriores são atualizados automaticamente (`ALTER TABLE`), sem perder dados: contas, veículos e agenda já existentes passam a pertencer à **Oficina GS**.
- No primeiro uso, o banco é criado com **duas oficinas de exemplo** (cada uma com seu dono, seu cliente, veículos e agenda), em `src/mocks/data.js`.

### Contas de demonstração

| Oficina | Perfil | E-mail | Senha |
|---------|--------|--------|-------|
| **Oficina GS** | Dono | `dono@oficina.com` | `oficina123` |
| **Oficina GS** | Cliente (Nicolas) | `cliente@demo.com` | `cliente123` |
| **Mecânica Premium** | Dono | `dono@premium.com` | `premium123` |
| **Mecânica Premium** | Cliente (Rodrigo) | `cliente@premium.com` | `cliente123` |

Para ver a exclusividade: entre como **Nicolas** (só enxerga e agenda na Oficina GS) e depois como **Rodrigo** (só na Mecânica Premium). O nome da oficina aparece no topo de todas as telas.

Novos clientes criam conta digitando as primeiras letras do **nome fantasia** e escolhendo a oficina na lista (ex.: `ofi` → `Oficina GS`); novas oficinas se cadastram em *Sou Oficina → Cadastrar oficina*. Use **Sair** (canto superior direito) para trocar de conta.

### CRUD de veículos (Avaliação Presencial 2)

| Operação | Tela | Banco |
|---|---|---|
| Create | `+ Adicionar` → *Salvar Veículo* | `inserirVeiculo` |
| Read | lista *Meus Veículos* | `listarVeiculos` |
| Update | *Editar* (mesmo modal, preenchido) | `atualizarVeiculo` (atualiza também os agendamentos futuros do veículo, em transação) |
| Delete | *Excluir* (com confirmação) | `excluirVeiculo` (recusa se houver agendamento futuro ativo) |

Todas checam o dono no banco. Guia de explicação e de pequenas alterações: [`docs/ROTEIRO_AVALIACAO.md`](docs/ROTEIRO_AVALIACAO.md).

## 🖼️ Capturas de tela

| Login | Meus Veículos | Novo Veículo |
|:---:|:---:|:---:|
| ![Login](docs/screenshots/01-login.png) | ![Veículos](docs/screenshots/02-veiculos.png) | ![Novo veículo](docs/screenshots/03-novo-veiculo.png) |

| Agenda do Dia | Diagnóstico IA |
|:---:|:---:|
| ![Agenda](docs/screenshots/04-agenda.png) | ![Diagnóstico IA](docs/screenshots/05-diagnostico.png) |

## 🧰 Tecnologias

- Expo SDK 57 / React Native 0.86
- React Navigation v7 (Native Stack + Bottom Tabs)
- TanStack React Query
- expo-image, expo-linear-gradient, react-native-safe-area-context
- Backend: FastAPI + MongoDB (rota de diagnóstico com IA)
- Persistência local com **SQLite** (`expo-sqlite`); `frontend/src/mocks/data.js` só fornece os dados iniciais

## 🗂️ Estrutura

```
frontend/
├── index.js                  # registerRootComponent(App)
├── App.js                    # providers + navegação
├── tests/                    # testes do banco e do servidor (npm run test:db)
├── servidor/server.js        # banco compartilhado (npm run servidor)
└── src/
    ├── navigation/AppNavigator.js   # Login -> abas por perfil (Cliente / Oficina)
    ├── screens/
    │   ├── LoginScreen.js
    │   ├── VeiculosScreen.js         # Nicolas (cliente)
    │   ├── HorariosScreen.js         # cliente: consulta de horários
    │   ├── AgendaOficinaScreen.js    # Luiz (oficina)
    │   └── DiagnosticoScreen.js
    ├── components/
    │   ├── Header.js
    │   ├── DiaSelector.js
    │   └── CardAgendamento.js        # Luiz
    ├── context/AuthContext.js       # usuário logado (login, cadastro, sair)
    ├── services/diagnostico.js      # chat IA: backend online ou modo demonstração
    ├── database/
    │   ├── db.js                    # SQLite: tabelas, consultas e permissões
    │   ├── dados.js                 # escolhe banco local ou servidor (as telas usam este)
    │   ├── remoto.js                # cliente do servidor (token + chamadas)
    │   └── seguranca.js             # hash de senha (SHA-256 + salt)
    ├── utils/datas.js               # datas e seletor de dias
    ├── utils/diagnosticoLocal.js    # respostas do Mecânico IA (modo demonstração)
    ├── mocks/data.js
    └── theme.ts
docs/                            # capturas de tela e roteiro da avaliação
backend/
└── server.py                 # API FastAPI (/api/diagnostico)
```

## ▶️ Como executar

**Requisitos:** Node.js 22.5 ou mais novo, o app **Expo Go** no celular (ou um emulador Android) e celular e computador na mesma rede Wi-Fi.

```bash
cd frontend
npm install            # ou: yarn install
npx expo install --fix # alinha as versões dos pacotes ao Expo SDK 57
npx expo start -c      # -c limpa o cache do Metro
```

Escaneie o QR Code com o Expo Go (Android) ou pressione `a` para o emulador Android. No primeiro uso o banco é criado sozinho com as contas de demonstração (tabela acima).

**Problemas comuns no Windows**
- *"a execução de scripts foi desabilitada"* no PowerShell: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- *"Unable to resolve module ..."* depois de trocar de versão do projeto: apague a pasta `node_modules` e rode `npm install` e `npx expo start -c` de novo.

**Banco compartilhado entre celulares (cliente e oficina em aparelhos diferentes)**

Por padrão cada celular guarda o seu próprio banco. Para a oficina e o cliente verem a **mesma agenda**, ligue o servidor no computador (Node 22.5+, mesmo Wi-Fi dos celulares):

```bash
cd frontend
npm run servidor       # mostra o endereço, ex.: EXPO_PUBLIC_SERVIDOR_URL=http://192.168.0.10:3000
```

Crie `frontend/.env` com a linha que o servidor mostrou, e reinicie o app com `npx expo start -c`. Todos os celulares com essa linha passam a usar o banco do servidor (`frontend/servidor/dados/oficina.db`); sem ela, o app continua com o banco local. O servidor executa o **mesmo código de regras** do app (`db.js`), então validações e permissões são as mesmas; o login gera um token e o servidor usa o dono do token, ignorando qualquer `usuarioId` enviado pelo app. Se o servidor estiver fora do ar, o app avisa "Sem conexão com o servidor da oficina". Cuidado: dados criados em modo local (antes de definir o endereço) não são enviados ao servidor.

**Aba Diagnóstico IA:** funciona sem configurar nada, em modo demonstração (veja *Chat com IA*). Para usar a IA online (opcional), suba o backend e defina `EXPO_PUBLIC_BACKEND_URL`:

```bash
cd backend
pip install -r requirements.txt
uvicorn server:app --reload --port 8001
```

O backend requer as variáveis `MONGO_URL`, `DB_NAME` e `EMERGENT_LLM_KEY` no arquivo `backend/.env`.

## 🤖 Chat com IA (Mecânico IA)

O chat funciona de dois jeitos, escolhidos automaticamente (`frontend/src/services/diagnostico.js`):

| Modo | Quando | Como responde |
|---|---|---|
| **Demonstração** (padrão) | `EXPO_PUBLIC_BACKEND_URL` não definida, ou backend fora do ar | Base de conhecimento local (`utils/diagnosticoLocal.js`): reconhece 14 assuntos por palavras-chave (freios, injeção, superaquecimento, alinhamento, suspensão, bateria, óleo, fumaça, ar-condicionado, embreagem, consumo, pneus, cheiro de queimado, revisão) e devolve causas, serviço da oficina, urgência (🟢🟡🔴) e uma pergunta para refinar. **Não é IA generativa**: a tela mostra "Modo demonstração" no topo e cada resposta traz o aviso |
| **IA online** | `EXPO_PUBLIC_BACKEND_URL` definida | O app chama `POST /api/diagnostico` do backend FastAPI, que consulta o Claude Haiku 4.5 e guarda a conversa no MongoDB |

Para ligar a IA online é preciso uma chave e o backend rodando (veja *Como executar*). Crie `frontend/.env` com o endereço do computador na rede, por exemplo `EXPO_PUBLIC_BACKEND_URL=http://192.168.0.10:8001`, e reinicie com `npx expo start -c`. A chave de IA fica **só no backend**, nunca dentro do app.

## 🧪 Tabela de testes

### Testes automatizados (regras de negócio e banco)

Rodam sem celular: `cd frontend && npm run test:db` (Node 22.5+). Usam o mesmo `db.js` do app sobre um SQLite em memória e um relógio fixo (quarta, 28/10/2026), então o resultado é repetível. Resultado da última execução: **8/8 arquivos, 56 verificações, todas passaram**.

| Arquivo | O que verifica | Resultado |
|---|---|---|
| `01_base.test.js` | hash de senha (confere com o `crypto` do Node); login (senha errada, perfil trocado, sessão); cadastro de cliente (validações, e-mail único); permissões (cliente não lista agenda nem confirma); solicitar horário e seus bloqueios (reserva dupla, horário passado, serviço curto/longo, veículo de outro cliente); fim de semana fechado; cancelar libera o horário | Passou (15) |
| `02_oficinas.test.js` | cada conta ligada à sua oficina; agenda isolada por oficina; uma oficina não confirma/cancela pedido de outra; mesmo horário em oficinas diferentes; cadastro de oficina (nome e e-mail únicos); sessão restaurada | Passou (10) |
| `03_nome_fantasia.test.js` | vínculo pelo nome fantasia (maiúsculas, acentos, espaços); nome inexistente/parcial/curinga/injeção recusado sem criar conta; nome único; cliente só vê a agenda da própria oficina | Passou (5) |
| `04_sugestoes.test.js` | autocompletar por prefixo: mínimo 2 letras, só início do nome, curingas `%` e `_` não vazam, limite de 5, escolha na lista cadastra na oficina certa | Passou (2) |
| `05_crud_veiculos.test.js` | **C**: cadastro valida ano e km; **U**: edição e propagação aos agendamentos futuros; **D**: exclusão bloqueada com agendamento ativo e liberada depois; outro cliente não edita nem exclui; placa repetida recusada | Passou (6) |
| `06_diagnostico_ia.test.js` | chat no modo demonstração: as 4 frases de exemplo caem no tópico certo; ignora acento/maiúsculas; todos os tópicos trazem causas, serviço, urgência e pergunta em até 180 palavras; itens de segurança saem como 🔴; mensagem sem assunto pede detalhes e usa o histórico | Passou (5) |
| `07_cancelar_pedido.test.js` | cliente cancela a própria solicitação (aguardando ou confirmada): horário volta a ficar livre e outro cliente pode pegá-lo; outro cliente e a oficina não usam a função; cancelar duas vezes e serviço em andamento são recusados | Passou (5) |

### Testes manuais no celular (fluxo principal)

Executar no Expo Go antes de entregar e marcar o resultado:

| # | Passo | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Entrar como `cliente@demo.com` / `cliente123` | Abre as abas Veículos, Horários e IA; topo mostra *OFICINA GS* | ☐ |
| 2 | Entrar com senha errada | Mensagem de erro, não entra | ☐ |
| 3 | Cadastrar cliente novo: digitar `ofi` no nome fantasia | Aparece *Oficina GS* na lista; ao tocar, o campo é preenchido | ☐ |
| 4 | Cadastrar com nome fantasia que não existe | Recusa e não cria a conta | ☐ |
| 5 | Veículos → `+ Adicionar` → salvar com dados válidos | Veículo aparece no topo da lista | ☐ |
| 6 | Salvar veículo com placa já existente | Mensagem "Já existe um veículo com essa placa." | ☐ |
| 7 | Editar um veículo (mudar KM) e salvar | Lista mostra o novo KM | ☐ |
| 8 | Excluir um veículo sem agendamento | Pede confirmação e remove | ☐ |
| 9 | Horários: a lista de dias não tem sábado nem domingo | Só dias úteis | ☐ |
| 10 | Horários: escolher dia/horário livre → *Solicitar horário* (veículo + serviço) | Pedido aparece em *Minhas solicitações* como *Agendado* | ☐ |
| 11 | Excluir o veículo desse pedido | Recusa: "Este veículo tem agendamento ativo..." | ☐ |
| 12 | Sair e entrar como `dono@oficina.com` / `oficina123` → Agenda | Pedido aparece; **Confirmar** muda o status | ☐ |
| 13 | Voltar como cliente | Status do pedido aparece como *Confirmado* | ☐ |
| 14 | Entrar como `cliente@premium.com` | Vê só a agenda e os veículos da Mecânica Premium | ☐ |
| 15 | Fechar o app e reabrir | Continua logado e os dados permanecem | ☐ |
| 16 | Aba IA: tocar em um exemplo ("barulho ao frear") | Resposta com causas, serviço, urgência 🔴 e pergunta; topo mostra "Modo demonstração" | ☐ |
| 17 | Aba IA: digitar "oi tudo bem?" | Pede mais detalhes do problema, sem inventar diagnóstico | ☐ |
| 18 | Horários: em *Minhas solicitações*, tocar em *Cancelar solicitação* e confirmar | Status vira *Cancelado* e o horário volta a ficar livre | ☐ |

## 📋 Lista de pendências

**Não implementado (fora do escopo desta versão)**
- Cliente **remarcar** a solicitação (hoje ele pode cancelar e pedir outro horário).
- **Notificação** ao cliente quando a oficina responde (ele precisa abrir o app).
- **Recuperar ou trocar a senha**.
- **Convite/código da oficina** para o vínculo do cliente: hoje basta digitar o começo do nome fantasia e escolher na lista (que mostra no máximo 5 nomes por vez).

**Limitações conhecidas**
- O **banco compartilhado** (servidor) roda no computador de quem o liga, em HTTP na rede local, sem HTTPS nem hospedagem; funciona enquanto o computador estiver ligado e na mesma rede que os celulares. Sem o servidor, cada celular usa o seu próprio SQLite. Não há limite de tentativas de login.
- O **Diagnóstico IA** roda em modo demonstração (respostas por palavras-chave, não generativas). A IA online (Claude) está implementada no backend, mas **não foi testada com chave real** e o backend não está hospedado.
- O hash de senha (SHA-256 com salt, em JavaScript) serve para o trabalho acadêmico; em produção a verificação ficaria no servidor com bcrypt/argon2.
- Os testes automáticos cobrem regras e banco, **não a interface**; a interface é conferida pela tabela manual acima.
- O teste de migração de bancos de versões antigas foi feito durante o desenvolvimento, mas não está no repositório.

**Para fechar antes da entrega final**
- Preencher a coluna *Resultado* dos testes manuais após rodar no celular.
- Atualizar as capturas de tela em `docs/screenshots/` (as atuais são do Checkpoint 2 e não mostram o autocompletar, o nome da oficina no topo nem os botões Editar/Excluir).

## 👥 Divisão de responsabilidades

- **Nicolas Gabriel:** gerenciamento de veículos (lista, cadastro via modal, persistência).
- **Luiz Eduardo:** manipulação de status da agenda (confirmar, recusar, filtros, timeline).
- **Em conjunto:** login, navegação, tema, componente de cabeçalho e diagnóstico com IA.
