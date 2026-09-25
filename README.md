# EquiPets — Sistema de Controle de Adoção Pet

Projeto de TCC — Centro Paula Souza / ETEC de Lins
Ensino Médio Integrado ao Técnico em Desenvolvimento de Sistemas

Autores: Lucas Chiarapa Firmino, Lucas Gabriel Campos

## Sobre o projeto

Sistema web para apoiar ONGs, protetores independentes e adotantes no processo de
adoção responsável de animais, com:

- Listagem pública de pets disponíveis, com filtros (espécie, porte, sexo, cidade) e paginação.
- Cadastro de adotantes e de ONGs/protetores.
- Painel da ONG para **cadastrar, editar e excluir** pets, com **upload real de
  fotos**, e gerenciar solicitações recebidas.
- Formulário de solicitação de adoção com cálculo automático de um **score de
  compatibilidade** entre o perfil do adotante (moradia, rotina, experiência) e as
  necessidades do pet — inspirado no diferencial de triagem citado na análise
  comparativa do TCC (sistema AdoteJá).
- Fluxo de aprovação/recusa pela ONG, com atualização automática do status do pet.
- **Testes automatizados** cobrindo os principais fluxos da API (cadastro, login,
  cadastro de pet, solicitação de adoção, aprovação).

## Tecnologias

- **Frontend:** HTML5, Tailwind CSS (via CDN) e JavaScript puro (sem frameworks).
- **Backend:** Node.js + Express.
- **Banco de dados:** SQLite, usando o módulo nativo `node:sqlite` (embutido no
  Node.js a partir da versão 22 — não exige nenhuma instalação extra nem
  compilação de código nativo, como Python/Visual Studio Build Tools).
- **Upload de arquivos:** `multer` (fotos de pets salvas em `backend/uploads/`
  e servidas publicamente em `/uploads/...`).
- **Autenticação:** JWT (JSON Web Token) + senhas com hash `bcryptjs`.
- **Testes:** test runner nativo do Node.js (`node:test`), sem dependências extras.

> **Requisito:** Node.js 22.5 ou superior (recomendado 22.12+/24.x). Ao rodar,
> o terminal pode mostrar um aviso `ExperimentalWarning: SQLite is an
> experimental feature` — isso é normal e não impede o funcionamento.

## Estrutura de pastas

```
equipets/
├── backend/
│   ├── db/
│   │   ├── database.js     # conexão e criação das tabelas (schema)
│   │   └── seed.js         # dados de exemplo (ONG, adotante e 3 pets)
│   ├── middleware/
│   │   ├── auth.js         # verificação de token JWT e permissão por papel
│   │   └── upload.js       # configuração do multer (upload de fotos)
│   ├── routes/
│   │   ├── auth.js         # cadastro, login, perfil
│   │   ├── pets.js         # CRUD de pets (com upload de foto)
│   │   ├── adocoes.js      # solicitações de adoção
│   │   └── ong.js          # estatísticas do painel da ONG
│   ├── utils/
│   │   └── compatibilidade.js  # cálculo do score adotante x pet
│   ├── tests/
│   │   └── api.test.js     # testes automatizados da API
│   ├── uploads/             # fotos enviadas pelas ONGs (criada automaticamente)
│   ├── app.js               # configuração do Express (rotas e middlewares)
│   ├── server.js            # ponto de entrada: só liga o servidor na porta
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── index.html               # página inicial
    ├── js/
    │   ├── api.js                # chamadas à API e sessão do usuário
    │   └── cartoes-pets.js       # renderização dos cards de pets
    └── pages/
        ├── pets.html             # listagem com filtros
        ├── pet-detalhe.html      # detalhe do pet + solicitar adoção
        ├── login.html
        ├── cadastro.html         # cadastro de adotante ou ONG
        ├── ong-dashboard.html    # painel da ONG (cadastrar/excluir/editar)
        ├── pet-editar.html       # edição de um pet já cadastrado
        └── minhas-solicitacoes.html  # painel do adotante
```

## Como rodar o projeto

Pré-requisitos: [Node.js](https://nodejs.org/) instalado (versão 22.5 ou superior).

1. Abra um terminal na pasta `backend`:
   ```bash
   cd backend
   npm install
   ```

2. Copie o arquivo de variáveis de ambiente:
   ```bash
   cp .env.example .env
   ```
   (No Windows, pode copiar manualmente ou usar `copy .env.example .env`)

3. (Opcional, mas recomendado para a apresentação) Popule o banco com dados de
   exemplo — uma ONG, um adotante e 3 pets:
   ```bash
   npm run seed
   ```

4. Inicie o servidor:
   ```bash
   npm start
   ```

5. Abra o navegador em: **http://localhost:3000**

   O próprio backend já serve o frontend (pasta `frontend`), então não é
   necessário configurar um servidor separado.

### Contas de teste (após rodar `npm run seed`)

| Papel     | E-mail                  | Senha  |
|-----------|--------------------------|--------|
| ONG       | ong@equipets.com          | 123456 |
| Adotante  | adotante@equipets.com     | 123456 |

## Rodando os testes automatizados

```bash
cd backend
npm test
```

Os testes usam um banco SQLite **em memória** (isolado do seu banco real) e
sobem uma cópia temporária do servidor numa porta livre, então é seguro rodar
`npm test` a qualquer momento, mesmo com `npm start` aberto em outro terminal.
Eles cobrem: cadastro e login, permissões por papel (ONG x adotante), cadastro
de pet, envio de solicitação de adoção, cálculo do score, aprovação da
solicitação e atualização das estatísticas do painel.

## Upload de fotos

No painel da ONG, tanto ao cadastrar um pet novo quanto ao editar um já
existente, é possível escolher um arquivo de imagem (JPG, PNG, WEBP ou GIF,
até 5MB) no lugar de digitar uma URL. Os arquivos ficam salvos em
`backend/uploads/` e são servidos automaticamente em `/uploads/nome-do-arquivo`.
Ao trocar a foto de um pet ou excluir o pet, a foto antiga é removida do disco
automaticamente.

## Próximos passos sugeridos (para o TCC)

- Notificações por e-mail quando uma solicitação é aprovada/recusada.
- Login de administrador do sistema, para visualizar solicitações de todas as ONGs.
