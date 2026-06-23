# RHBK Demo - Biblioteca Digital com Autorização via RHBK

Aplicação de demonstração para validar a autorização de usuários utilizando o **Red Hat Build of Keycloak (RHBK) 26.0.17**. As roles do usuário são obtidas via endpoint **userinfo** (e não pelo access token) para reduzir o tamanho do cabeçalho `Authorization`.

O tema da aplicação é uma **Biblioteca Digital** fictícia, utilizada apenas como exemplo para demonstrar o modelo de autorização baseado em roles.

## Arquitetura

```
┌──────────────┐     ┌──────────────────┐     ┌──────────────────────────┐
│   Frontend   │────▶│     Backend      │────▶│          RHBK            │
│  React :3000 │     │  PHP Slim :8081  │     │     Keycloak :8080       │
│              │     │                  │     │                          │
│ 1. Login via │     │ 3. Valida token  │     │ Realm: rhbk-demo         │
│    Keycloak  │     │    via userinfo  │     │ Client: rhbk-demo-app    │
│ 2. Obtém     │     │ 4. Verifica      │     │                          │
│    userinfo  │     │    roles         │     │                          │
│    (roles)   │     │ 5. Autoriza/Nega │     │                          │
└──────────────┘     └──────────────────┘     └──────────────────────────┘
```

**Fluxo de autorização (resumo):**

1. O frontend redireciona para o Keycloak para login (OIDC)
2. Após autenticação, o frontend chama o endpoint `userinfo` para obter as roles do client `rhbk-demo-app`
3. As roles NÃO estão no access token (para manter o cabeçalho pequeno)
4. O backend recebe o access token, consulta o `userinfo` no Keycloak, e usa as roles para autorizar o acesso

### Linha do Tempo Completa de Requisições

#### Fase 1 — Autenticação (OIDC Authorization Code Flow com PKCE)

```
┌──────────┐          ┌──────────────┐          ┌──────────────────────────┐
│ Navegador│          │   Frontend   │          │      RHBK (Keycloak)     │
│          │          │   :3000      │          │      :8080               │
└─────┬────┘          └──────┬───────┘          └────────────┬─────────────┘
      │  1. Acessa localhost:3000                             │
      │──────────────────────▶│                               │
      │                       │                               │
      │  2. keycloak.init() detecta que não há sessão         │
      │     Redireciona (HTTP 302) para:                      │
      │◀──────────────────────│                               │
      │                                                       │
      │  3. GET /realms/rhbk-demo/protocol/openid-connect/auth│
      │      ?client_id=rhbk-demo-app                         │
      │      &redirect_uri=http://localhost:3000/              │
      │      &response_type=code                              │
      │      &scope=openid                                    │
      │      &code_challenge=<PKCE_CHALLENGE>                 │
      │      &code_challenge_method=S256                      │
      │──────────────────────────────────────────────────────▶│
      │                                                       │
      │  4. RHBK retorna página de login                      │
      │◀──────────────────────────────────────────────────────│
      │                                                       │
      │  5. Usuário submete credenciais (POST form)           │
      │      username=demo-user                               │
      │      password=****                                    │
      │──────────────────────────────────────────────────────▶│
      │                                                       │
      │  6. RHBK valida credenciais, cria sessão SSO          │
      │     Redireciona (HTTP 302) para:                      │
      │     http://localhost:3000/?code=<AUTH_CODE>&...        │
      │◀──────────────────────────────────────────────────────│
      │                                                       │
```

**O que obtém:** Um `authorization_code` temporário na URL (válido por poucos segundos).

#### Fase 2 — Troca do Code por Tokens (Token Exchange)

```
      │  7. keycloak-js intercepta o code na URL              │
      │     e faz POST para o Token Endpoint:                 │
      │                                                       │
      │  POST /realms/rhbk-demo/protocol/openid-connect/token │
      │      grant_type=authorization_code                    │
      │      code=<AUTH_CODE>                                 │
      │      redirect_uri=http://localhost:3000/               │
      │      client_id=rhbk-demo-app                          │
      │      code_verifier=<PKCE_VERIFIER>                    │
      │──────────────────────────────────────────────────────▶│
      │                                                       │
      │  8. RHBK valida o code + PKCE verifier                │
      │     Retorna JSON:                                     │
      │     {                                                 │
      │       "access_token": "<JWT pequeno, SEM roles>",     │
      │       "refresh_token": "<JWT>",                       │
      │       "id_token": "<JWT>",                            │
      │       "expires_in": 300,                              │
      │       "token_type": "Bearer"                          │
      │     }                                                 │
      │◀──────────────────────────────────────────────────────│
      │                                                       │
```

**O que obtém:**

- `access_token` — JWT usado para autenticar requisições (pequeno, **sem roles**)
- `refresh_token` — para renovar o access_token sem novo login
- `id_token` — informações básicas de identidade
- `expires_in` — tempo de vida do access_token (em segundos)

#### Fase 3 — Obtenção das Roles via UserInfo (Autorização)

```
      │  9. Frontend chama keycloak.loadUserInfo()            │
      │                                                       │
      │  GET /realms/rhbk-demo/protocol/openid-connect/userinfo
      │      Authorization: Bearer <access_token>             │
      │──────────────────────────────────────────────────────▶│
      │                                                       │
      │  10. RHBK valida o access_token, busca dados          │
      │      do usuário + mappers configurados                │
      │      Retorna JSON:                                    │
      │      {                                                │
      │        "sub": "c97301cc-...",                          │
      │        "preferred_username": "demo-user",             │
      │        "resource_access": {                           │
      │          "rhbk-demo-app": {                           │
      │            "roles": [                                 │
      │              "app_books_view",                        │
      │              "app_books_create",                      │
      │              "app_books_download",                    │
      │              "app_user"                               │
      │            ]                                          │
      │          }                                            │
      │        }                                              │
      │      }                                                │
      │◀──────────────────────────────────────────────────────│
      │                                                       │
```

**O que obtém:** As **roles do client** (funcionalidades) associadas ao usuário. Essas roles vêm dos grupos/composite roles configurados no RHBK e determinam o que o usuário pode ou não fazer na aplicação.

#### Fase 4 — Requisição ao Backend (API protegida)

```
      │                       │                               │
      │  11. Frontend chama   │                               │
      │      backend com token│                               │
      │──────────────────────▶│                               │
      │                       │                               │
      │      GET /api/dados-protegidos                        │
      │      Authorization: Bearer <access_token>             │
      │                       │                               │
      │                       │  12. Backend extrai o token   │
      │                       │      e chama userinfo:        │
      │                       │                               │
      │                       │  GET /realms/rhbk-demo/protocol/openid-connect/userinfo
      │                       │      Authorization: Bearer <access_token>
      │                       │──────────────────────────────▶│
      │                       │                               │
      │                       │  13. RHBK retorna userinfo    │
      │                       │      (mesmo JSON com roles)   │
      │                       │◀──────────────────────────────│
      │                       │                               │
      │                       │  14. Backend verifica se      │
      │                       │      roles incluem            │
      │                       │      "app_books_view"         │
      │                       │                               │
      │  15. Retorna dados    │      ✓ Autorizado → 200      │
      │      ou 403 Forbidden │      ✗ Negado → 403          │
      │◀──────────────────────│                               │
      │                       │                               │
```

**O que obtém:** O backend faz sua própria chamada ao userinfo para validar que o token é legítimo **e** obter as roles (já que elas não estão no token). Compara as roles do usuário com as roles exigidas pelo endpoint.

#### Fase 5 — Renovação de Token (periódica, a cada 60 segundos)

```
      │  16. keycloak.updateToken(30)                         │
      │      (renova se faltar < 30s para expirar)            │
      │                                                       │
      │  POST /realms/rhbk-demo/protocol/openid-connect/token │
      │      grant_type=refresh_token                         │
      │      refresh_token=<refresh_token>                    │
      │      client_id=rhbk-demo-app                          │
      │──────────────────────────────────────────────────────▶│
      │                                                       │
      │  17. RHBK retorna novo access_token + refresh_token   │
      │◀──────────────────────────────────────────────────────│
```

**O que obtém:** Novos tokens sem necessidade de novo login do usuário.

#### Resumo dos Endpoints do RHBK Utilizados


| #   | Endpoint RHBK                                        | Método | Quem chama             | Propósito                                  |
| --- | ---------------------------------------------------- | ------ | ---------------------- | ------------------------------------------ |
| 1   | `/realms/rhbk-demo/protocol/openid-connect/auth`     | GET    | Frontend (redirect)    | Iniciar login, exibir tela de autenticação |
| 2   | `/realms/rhbk-demo/protocol/openid-connect/token`    | POST   | Frontend (keycloak-js) | Trocar auth code por tokens                |
| 3   | `/realms/rhbk-demo/protocol/openid-connect/userinfo` | GET    | Frontend               | Obter roles para renderizar a UI           |
| 4   | `/realms/rhbk-demo/protocol/openid-connect/userinfo` | GET    | Backend                | Validar token + obter roles para autorizar |
| 5   | `/realms/rhbk-demo/protocol/openid-connect/token`    | POST   | Frontend (keycloak-js) | Renovar tokens via refresh_token           |
| 6   | `/realms/rhbk-demo/protocol/openid-connect/logout`   | GET    | Frontend (redirect)    | Encerrar sessão SSO                        |


> **Ponto-chave:** A chamada ao `userinfo` acontece **duas vezes** por operação protegida — no frontend (para montar a interface) e no backend (para autorizar server-side). O frontend usa as roles apenas para UX (esconder/mostrar menus), enquanto o backend é quem realmente bloqueia o acesso.

## Estrutura do Projeto

```
rhbk-apps/
├── frontend/          # React (TypeScript)
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── App.tsx
│   │   └── index.tsx
│   ├── package.json
│   └── tsconfig.json
├── backend/           # PHP Slim 4
│   ├── public/
│   │   └── index.php
│   ├── src/
│   │   ├── Middleware/
│   │   │   ├── AuthMiddleware.php
│   │   │   └── CorsMiddleware.php
│   │   └── Routes/
│   │       └── ApiRoutes.php
│   ├── .env
│   ├── .env.example
│   └── composer.json
├── scripts/
│   └── setup-rhbk.sh  # Script para configurar o RHBK via Admin CLI
├── .gitignore
└── README.md
```

## Pré-requisitos

- **Node.js** >= 18.x e **npm** >= 9.x
- **PHP** >= 8.1 com extensões: `json`, `curl`, `mbstring`, `openssl`
- **Composer** >= 2.x
- **RHBK** rodando em `http://localhost:8080/`

## Passo a Passo para Rodar Localmente

### 1. Configuração do RHBK (Keycloak)

Antes de rodar as aplicações, é necessário configurar o realm, client, roles, grupos e usuários no RHBK. Utilize o script automatizado:

```bash
# Executar o script de setup (requer kcadm.sh no PATH ou dentro de um container RHBK)
cd scripts
chmod +x setup-rhbk.sh
./setup-rhbk.sh --url http://localhost:8080 --realm rhbk-demo --admin-user admin --admin-password admin
```

O script cria automaticamente:

- Realm `rhbk-demo`
- Client `rhbk-demo-app` com as configurações necessárias
- Client roles para a aplicação
- Composite roles (`app_user`, `app_admin`)
- Grupos (`App_Dev_User`, `App_Dev_Admin`)
- Usuários de teste (`demo-user`, `demo-admin`)
- Client scope com mapper para roles no userinfo

Para configuração manual, veja a seção [Configuração do RHBK](#configuração-do-rhbk-keycloak---detalhada) abaixo.

### 2. Backend (PHP Slim)

```bash
# Entrar no diretório do backend
cd backend

# Instalar dependências
composer install

# Copiar e ajustar o arquivo .env
cp .env.example .env
# Edite o .env se necessário:
# KEYCLOAK_URL=http://localhost:8080
# KEYCLOAK_REALM=rhbk-demo
# KEYCLOAK_CLIENT_ID=rhbk-demo-app
# FRONTEND_URL=http://localhost:3000

# Iniciar o servidor PHP na porta 8081
php -S localhost:8081 -t public
```

O backend ficará disponível em **[http://localhost:8081](http://localhost:8081)**.

Para testar se está funcionando:

```bash
curl http://localhost:8081/api/health
```

### 3. Frontend (React)

```bash
# Em outro terminal, entrar no diretório do frontend
cd frontend

# Instalar dependências
npm install

# Iniciar a aplicação React na porta 3000
npm start
```

O frontend ficará disponível em **[http://localhost:3000](http://localhost:3000)**.

### 4. Testar

1. Acesse `http://localhost:3000` no navegador
2. Você será redirecionado para o login do Keycloak
3. Faça login com um dos usuários:
  - **Usuário padrão:** `demo-user` / `demo-user`
  - **Administrador:** `demo-admin` / `demo-admin`
4. Após o login, a aplicação exibirá:
  - As roles obtidas do `userinfo`
  - O mapa de permissões do usuário
  - Botões para testar chamadas ao backend

### Comportamento esperado


| Funcionalidade        | demo-user  | demo-admin |
| --------------------- | ---------- | ---------- |
| Visualizar Catálogo   | Permitido  | Permitido  |
| Incluir Livros        | Permitido  | Permitido  |
| Download Livros       | Permitido  | Permitido  |
| Área de Administração | **Negado** | Permitido  |
| Gerenciar Coleções    | **Negado** | Permitido  |
| Gerenciar Categorias  | **Negado** | Permitido  |
| Gerenciar Gêneros     | **Negado** | Permitido  |


---

## Configuração do RHBK (Keycloak) - Detalhada

> **Nota:** Se você utilizou o script `scripts/setup-rhbk.sh`, esta configuração já foi aplicada automaticamente.

O realm `rhbk-demo` e o client `rhbk-demo-app` precisam ser criados. Abaixo estão as configurações necessárias para que as aplicações funcionem corretamente.

### 1. Configurar URLs do Client

No console de administração do Keycloak (`http://localhost:8080/admin`), acesse:

**Clients → rhbk-demo-app → Settings**

Configure os seguintes campos:


| Campo                               | Valor                     |
| ----------------------------------- | ------------------------- |
| **Root URL**                        | `http://localhost:3000`   |
| **Home URL**                        | `http://localhost:3000`   |
| **Valid Redirect URIs**             | `http://localhost:3000/`* |
| **Valid Post Logout Redirect URIs** | `http://localhost:3000/`* |
| **Web Origins**                     | `http://localhost:3000`   |


> **Importante:** O campo **Web Origins** é essencial para permitir requisições CORS do frontend para o Keycloak. Sem ele, o navegador bloqueará as requisições ao endpoint `userinfo`.

Clique em **Save**.

### 2. Configurar Client Scopes - Remover roles do Access Token

O objetivo é mover as roles do access token para o userinfo:

1. Acessar **Clients → rhbk-demo-app → Client scopes**
2. No scope `rhbk-demo-app-dedicated`, editar os mappers para **não incluir** roles no access token
3. Criar um mapper para incluir as `resource_access` (client roles) no **userinfo**

#### 2.1 Remover roles do Access Token

Acesse **Client scopes → rhbk-demo-app-dedicated → Mappers**

Para o mapper `client roles` (se existir, ou crie um novo):

1. Clique em **Add mapper → By configuration → User Client Role**
2. Configure:
  - **Name:** `client roles in userinfo`
  - **Client ID:** `rhbk-demo-app`
  - **Multivalued:** `ON`
  - **Token Claim Name:** `resource_access.rhbk-demo-app.roles`
  - **Add to ID token:** `OFF`
  - **Add to access token:** `OFF`
  - **Add to userinfo:** `ON`
  - **Add to token introspection:** `OFF`
3. Clique em **Save**

> **Nota:** Se já existir um mapper padrão `client roles` que adiciona roles ao access token, desative-o ou edite-o para marcar **Add to access token** como `OFF`.

#### 2.2 Verificar a configuração

Após salvar, teste obtendo o userinfo:

```bash
# Obter um token
TOKEN=$(curl -s -X POST \
  "http://localhost:8080/realms/rhbk-demo/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password" \
  -d "client_id=rhbk-demo-app" \
  -d "username=demo-user" \
  -d "password=demo-user" | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# Consultar userinfo
curl -s -X GET \
  "http://localhost:8080/realms/rhbk-demo/protocol/openid-connect/userinfo" \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

O resultado deve conter `resource_access.rhbk-demo-app.roles` no userinfo e **não** no access token decodificado.

### 3. Resumo das Roles (Client Roles do rhbk-demo-app)

A estrutura de autorização:

```
Funcionalidade  →  Client Role
Perfil          →  Composite Role
Grupo           →  Group (com roles associadas)
```


| Client Role             | Tipo      | Descrição                     |
| ----------------------- | --------- | ----------------------------- |
| `app_user`              | Composite | Role base de usuário          |
| `app_admin`             | Composite | Role de administrador         |
| `app_books_view`        | Role      | Visualizar livros do catálogo |
| `app_books_create`      | Role      | Incluir livros no catálogo    |
| `app_books_download`    | Role      | Download de livros            |
| `app_admin_collections` | Role      | Gerenciar coleções            |
| `app_admin_categories`  | Role      | Gerenciar categorias          |
| `app_admin_genres`      | Role      | Gerenciar gêneros             |


**Grupos e associações:**


| Grupo           | Composite Role | Roles incluídas                                                                                    |
| --------------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `App_Dev_User`  | `app_user`     | `app_books_view`, `app_books_create`, `app_books_download`                                         |
| `App_Dev_Admin` | `app_admin`    | Todas as roles do `app_user` + `app_admin_collections`, `app_admin_categories`, `app_admin_genres` |


---

## Endpoints da API (Backend)


| Método | Endpoint                          | Autenticação | Roles Necessárias                                           |
| ------ | --------------------------------- | ------------ | ----------------------------------------------------------- |
| GET    | `/api/health`                     | Não          | -                                                           |
| GET    | `/api/minhas-roles`               | Sim          | Qualquer usuário autenticado                                |
| GET    | `/api/dados-protegidos`           | Sim          | `app_books_view`                                            |
| GET    | `/api/admin/gerenciar-colecoes`   | Sim          | `app_admin` ou `app_admin_collections`                      |
| GET    | `/api/admin/gerenciar-categorias` | Sim          | `app_admin` ou `app_admin_categories`                       |
| GET    | `/api/admin/gerenciar-generos`    | Sim          | `app_admin` ou `app_admin_genres`                           |
| POST   | `/api/oidc-demo`                  | Não          | Proxy para testar fluxo token+userinfo em qualquer ambiente |


---

## Testar Fluxo OIDC via Terminal

Para testar a obtenção do access_token e das roles via userinfo diretamente pelo terminal, substitua os placeholders pelos valores do seu ambiente:

```bash
# Passo 1 - Obter access_token
TOKEN=$(curl -s -X POST \
  "https://SEU_HOST/realms/SEU_REALM/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=password" \
  -d "client_id=SEU_CLIENT_ID" \
  -d "client_secret=SEU_CLIENT_SECRET" \
  -d "scope=openid" \
  -d "username=SEU_USUARIO" \
  -d "password=SUA_SENHA" | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

echo "Token obtido: ${TOKEN:0:50}..."

# Passo 2 - Consultar userinfo para obter as roles
curl -s -X GET \
  "https://SEU_HOST/realms/SEU_REALM/protocol/openid-connect/userinfo" \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

**Parâmetros:**

- `SEU_HOST` — endereço do servidor Keycloak (ex: `sso.exemplo.com`)
- `SEU_REALM` — nome do realm configurado
- `SEU_CLIENT_ID` — identificador do client
- `client_secret` — obrigatório se o client for confidencial (Client authentication = ON)
- `grant_type=password` — Resource Owner Password Credentials (ROPC), permite autenticação direta com usuário e senha
- O `userinfo` retorna as roles em `resource_access.<client>.roles`

> **Nota:** Se o client for público (Client authentication = OFF), basta omitir o parâmetro `client_secret`.

### Testar via Interface Web

A aplicação também disponibiliza a tela **"Testar Fluxo"** no menu principal (rota `/oidc-demo`), onde é possível informar host, realm, client, secret, usuário e senha para demonstrar visualmente o fluxo completo de obtenção do token e consulta ao userinfo em qualquer ambiente RHBK.

---

## Script de Setup Automatizado (`scripts/setup-rhbk.sh`)

O script `scripts/setup-rhbk.sh` utiliza o **Admin CLI** do RHBK (`kcadm.sh`) para criar toda a configuração necessária em uma instância do Keycloak, deixando o ambiente pronto para rodar e testar a aplicação.

### Pré-requisitos do script

- **RHBK rodando** e acessível (ex: `http://localhost:8080`)
- `**kcadm.sh` disponível** — o Admin CLI vem junto com a instalação do Keycloak/RHBK, normalmente em `/opt/keycloak/bin/kcadm.sh`
- **python3** instalado (usado para parsing de JSON nas respostas da API)
- **Credenciais de admin** do RHBK (usuário com permissão para criar realms, clients e usuários)

### Como executar

**Opção 1 — `kcadm.sh` no PATH (instalação local do RHBK):**

```bash
cd scripts
chmod +x setup-rhbk.sh
./setup-rhbk.sh \
  --url http://localhost:8080 \
  --realm rhbk-demo \
  --admin-user admin \
  --admin-password admin
```

**Opção 2 — RHBK rodando em container (podman/docker):**

Se o RHBK estiver rodando em um container, copie o script para dentro dele e execute:

```bash
# Copiar o script para dentro do container
podman cp scripts/setup-rhbk.sh <container>:/tmp/setup-rhbk.sh

# Executar dentro do container (kcadm.sh já está no PATH)
podman exec -it <container> bash /tmp/setup-rhbk.sh \
  --url http://localhost:8080 \
  --realm rhbk-demo \
  --admin-user admin \
  --admin-password admin
```

Substitua `podman` por `docker` se estiver usando Docker.

**Opção 3 — Apontar para `kcadm.sh` com caminho absoluto:**

```bash
./scripts/setup-rhbk.sh \
  --kcadm /opt/keycloak/bin/kcadm.sh \
  --url https://sso.exemplo.com \
  --realm rhbk-demo \
  --admin-user admin \
  --admin-password admin
```

### Parâmetros disponíveis


| Parâmetro          | Descrição                            | Valor padrão               |
| ------------------ | ------------------------------------ | -------------------------- |
| `--url`            | URL base do RHBK                     | `http://localhost:8080`    |
| `--realm`          | Nome do realm a ser criado           | `rhbk-demo`                |
| `--admin-user`     | Usuário administrador do RHBK        | `admin`                    |
| `--admin-password` | Senha do administrador do RHBK       | `admin`                    |
| `--kcadm`          | Caminho para o executável `kcadm.sh` | `kcadm.sh` (busca no PATH) |
| `-h`, `--help`     | Exibe a ajuda do script              | —                          |


### O que o script cria

1. **Realm** `rhbk-demo` (habilitado, sem auto-registro)
2. **Client** `rhbk-demo-app` (público, Authorization Code + PKCE, Direct Access Grants habilitado)
  - Root/Home URL: `http://localhost:3000`
  - Redirect URIs: `http://localhost:3000/`*
  - Web Origins: `http://localhost:3000`
3. **Client Roles:**

  | Role                    | Descrição                     |
  | ----------------------- | ----------------------------- |
  | `app_books_view`        | Visualizar livros do catálogo |
  | `app_books_create`      | Incluir livros no catálogo    |
  | `app_books_download`    | Download de livros            |
  | `app_admin_collections` | Gerenciar coleções            |
  | `app_admin_categories`  | Gerenciar categorias          |
  | `app_admin_genres`      | Gerenciar gêneros             |
  | `app_user` (composite)  | Inclui as 3 roles de livros   |
  | `app_admin` (composite) | Inclui todas as roles         |

4. **Grupos** com roles associadas:
  - `App_Dev_User` → recebe `app_user`
  - `App_Dev_Admin` → recebe `app_admin`
5. **Usuários de teste:**
  - `demo-user` / `demo-user` — adicionado ao grupo `App_Dev_User`
  - `demo-admin` / `demo-admin` — adicionado ao grupo `App_Dev_Admin`
6. **Client scope mapper** — configura o mapper `client roles in userinfo` no scope dedicado do client, para que as roles sejam enviadas no endpoint `userinfo` e **não** no access token

### Idempotência

O script é **idempotente**: se executado mais de uma vez, ele detecta recursos que já existem (realm, client, roles, grupos, usuários) e pula a criação, atualizando apenas o necessário. É seguro re-executar o script sem efeitos colaterais.

### Exemplo de saída

```
[INFO]  === Configuração do RHBK para RHBK Demo ===
[INFO]  URL:    http://localhost:8080
[INFO]  Realm:  rhbk-demo
[INFO]  Admin:  admin

[INFO]  Autenticando no RHBK...
[OK]    Autenticado com sucesso
[INFO]  Criando realm 'rhbk-demo'...
[OK]    Realm 'rhbk-demo' criado
[INFO]  Criando client 'rhbk-demo-app'...
[OK]    Client 'rhbk-demo-app' configurado (UUID: ...)
[INFO]  Criando client roles...
[OK]      Role 'app_books_view' criada
[OK]      Role 'app_books_create' criada
...
[INFO]  ============================================
[INFO]    Configuração concluída com sucesso!
[INFO]  ============================================

[INFO]  Usuários de teste:
[INFO]    demo-user  / demo-user   (perfil: usuário)
[INFO]    demo-admin / demo-admin  (perfil: administrador)
```

---

## Por que as roles estão no UserInfo e não no Access Token?

Quando uma aplicação possui muitas funcionalidades (e consequentemente muitas roles), incluí-las no access token (JWT) faz o cabeçalho `Authorization` ficar muito grande. Isso pode causar:

1. **Rejeição pelo servidor web** (limite de tamanho de cabeçalhos HTTP)
2. **Overhead em todas as requisições** (o token grande é enviado em cada request)
3. **Problemas com proxies e load balancers** que têm limites de tamanho de headers

A solução adotada foi:

- **Remover** as roles do access token (mantendo-o pequeno)
- **Adicionar** as roles ao endpoint `userinfo`
- O backend faz uma **segunda chamada** ao Keycloak (`/userinfo`) para obter as roles e validar as permissões

Essa abordagem troca uma requisição extra por um token significativamente menor, o que é vantajoso em cenários com muitas roles/funcionalidades.