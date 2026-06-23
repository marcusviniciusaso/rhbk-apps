#!/usr/bin/env bash
#
# setup-rhbk.sh - Configura o RHBK (Red Hat Build of Keycloak) para a aplicação RHBK Demo.
#
# Cria: realm, client, client roles, composite roles, grupos, usuários de teste
# e o client scope mapper para enviar roles via userinfo (não no access token).
#
# Uso:
#   ./setup-rhbk.sh --url http://localhost:8080 --realm rhbk-demo --admin-user admin --admin-password admin
#
# Pré-requisitos:
#   - kcadm.sh disponível no PATH (ou executar dentro do container RHBK)
#   - RHBK rodando e acessível na URL informada
#
# Para executar dentro de um container RHBK (podman/docker):
#   podman exec -it <container> /opt/keycloak/bin/kcadm.sh ...
#   Ou copie este script para dentro do container e execute-o lá.

set -euo pipefail

# ============================================================================
# Valores padrão
# ============================================================================
KEYCLOAK_URL="http://localhost:8080"
REALM="rhbk-demo"
ADMIN_USER="admin"
ADMIN_PASSWORD="admin"
CLIENT_ID="rhbk-demo-app"
KCADM="kcadm.sh"
USER_PASSWORD="demo-user"
ADMIN_TEST_PASSWORD="demo-admin"

# ============================================================================
# Parse de argumentos
# ============================================================================
usage() {
    cat <<EOF
Uso: $0 [opções]

Configura o RHBK para a aplicação RHBK Demo (Biblioteca Digital).

Opções:
  --url URL              URL do RHBK (padrão: http://localhost:8080)
  --realm REALM          Nome do realm a ser criado (padrão: rhbk-demo)
  --admin-user USER      Usuário admin do RHBK (padrão: admin)
  --admin-password PASS  Senha do admin do RHBK (padrão: admin)
  --kcadm PATH           Caminho para o kcadm.sh (padrão: kcadm.sh no PATH)
  -h, --help             Exibe esta ajuda

Exemplo:
  $0 --url http://localhost:8080 --realm rhbk-demo --admin-user admin --admin-password admin
  $0 --kcadm /opt/keycloak/bin/kcadm.sh --url https://sso.exemplo.com
EOF
    exit 0
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --url)          KEYCLOAK_URL="$2"; shift 2 ;;
        --realm)        REALM="$2"; shift 2 ;;
        --admin-user)   ADMIN_USER="$2"; shift 2 ;;
        --admin-password) ADMIN_PASSWORD="$2"; shift 2 ;;
        --kcadm)        KCADM="$2"; shift 2 ;;
        -h|--help)      usage ;;
        *) echo "Opção desconhecida: $1"; usage ;;
    esac
done

# ============================================================================
# Funções auxiliares
# ============================================================================
info()  { echo -e "\033[1;34m[INFO]\033[0m  $*"; }
ok()    { echo -e "\033[1;32m[OK]\033[0m    $*"; }
warn()  { echo -e "\033[1;33m[WARN]\033[0m  $*"; }
error() { echo -e "\033[1;31m[ERROR]\033[0m $*"; exit 1; }

check_kcadm() {
    if ! command -v "$KCADM" &>/dev/null; then
        error "kcadm.sh não encontrado em '$KCADM'. Use --kcadm para informar o caminho correto."
    fi
}

# ============================================================================
# Início
# ============================================================================
info "=== Configuração do RHBK para RHBK Demo ==="
info "URL:    $KEYCLOAK_URL"
info "Realm:  $REALM"
info "Admin:  $ADMIN_USER"
info ""

check_kcadm

# ----------------------------------------------------------------------------
# 1. Login no RHBK
# ----------------------------------------------------------------------------
info "Autenticando no RHBK..."
$KCADM config credentials \
    --server "$KEYCLOAK_URL" \
    --realm master \
    --user "$ADMIN_USER" \
    --password "$ADMIN_PASSWORD"
ok "Autenticado com sucesso"

# ----------------------------------------------------------------------------
# 2. Criar o realm (se não existir)
# ----------------------------------------------------------------------------
info "Criando realm '$REALM'..."
if $KCADM get "realms/$REALM" --fields realm &>/dev/null; then
    warn "Realm '$REALM' já existe, continuando..."
else
    $KCADM create realms \
        -s realm="$REALM" \
        -s enabled=true \
        -s registrationAllowed=false
    ok "Realm '$REALM' criado"
fi

# ----------------------------------------------------------------------------
# 3. Criar o client
# ----------------------------------------------------------------------------
info "Criando client '$CLIENT_ID'..."
EXISTING_CLIENT=$($KCADM get clients -r "$REALM" --fields id,clientId | \
    python3 -c "
import sys, json
clients = json.load(sys.stdin)
for c in clients:
    if c.get('clientId') == '$CLIENT_ID':
        print(c['id'])
        break
" 2>/dev/null || true)

if [[ -n "$EXISTING_CLIENT" ]]; then
    warn "Client '$CLIENT_ID' já existe (id: $EXISTING_CLIENT), atualizando..."
    CLIENT_UUID="$EXISTING_CLIENT"
    $KCADM update "clients/$CLIENT_UUID" -r "$REALM" \
        -s "rootUrl=http://localhost:3000" \
        -s "baseUrl=http://localhost:3000" \
        -s 'redirectUris=["http://localhost:3000/*"]' \
        -s 'webOrigins=["http://localhost:3000"]' \
        -s "publicClient=true" \
        -s "directAccessGrantsEnabled=true" \
        -s "standardFlowEnabled=true"
else
    CLIENT_UUID=$($KCADM create clients -r "$REALM" \
        -s "clientId=$CLIENT_ID" \
        -s "name=RHBK Demo App" \
        -s "description=Aplicação de demonstração - Biblioteca Digital" \
        -s "rootUrl=http://localhost:3000" \
        -s "baseUrl=http://localhost:3000" \
        -s 'redirectUris=["http://localhost:3000/*"]' \
        -s 'webOrigins=["http://localhost:3000"]' \
        -s "publicClient=true" \
        -s "directAccessGrantsEnabled=true" \
        -s "standardFlowEnabled=true" \
        -s "enabled=true" \
        -i)
fi
ok "Client '$CLIENT_ID' configurado (UUID: $CLIENT_UUID)"

# ----------------------------------------------------------------------------
# 4. Criar client roles
# ----------------------------------------------------------------------------
info "Criando client roles..."

ROLES=(
    "app_books_view:Visualizar livros do catálogo"
    "app_books_create:Incluir livros no catálogo"
    "app_books_download:Download de livros"
    "app_admin_collections:Gerenciar coleções"
    "app_admin_categories:Gerenciar categorias"
    "app_admin_genres:Gerenciar gêneros"
    "app_user:Role base de usuário (composite)"
    "app_admin:Role de administrador (composite)"
)

for role_entry in "${ROLES[@]}"; do
    ROLE_NAME="${role_entry%%:*}"
    ROLE_DESC="${role_entry#*:}"

    if $KCADM get "clients/$CLIENT_UUID/roles/$ROLE_NAME" -r "$REALM" &>/dev/null; then
        warn "  Role '$ROLE_NAME' já existe, pulando..."
    else
        $KCADM create "clients/$CLIENT_UUID/roles" -r "$REALM" \
            -s "name=$ROLE_NAME" \
            -s "description=$ROLE_DESC"
        ok "  Role '$ROLE_NAME' criada"
    fi
done

# ----------------------------------------------------------------------------
# 5. Configurar composite roles
# ----------------------------------------------------------------------------
info "Configurando composite role 'app_user'..."

$KCADM update "clients/$CLIENT_UUID/roles/app_user" -r "$REALM" \
    -s "composite=true"

USER_COMPOSITES='[
    {"name":"app_books_view","clientRole":true},
    {"name":"app_books_create","clientRole":true},
    {"name":"app_books_download","clientRole":true}
]'

$KCADM create "clients/$CLIENT_UUID/roles/app_user/composites" -r "$REALM" \
    -f - <<EOF
[
    $(for role in app_books_view app_books_create app_books_download; do
        ROLE_ID=$($KCADM get "clients/$CLIENT_UUID/roles/$role" -r "$REALM" --fields id | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
        echo "{\"id\":\"$ROLE_ID\",\"name\":\"$role\",\"clientRole\":true,\"containerId\":\"$CLIENT_UUID\"}"
    done | paste -sd, -)
]
EOF
ok "Composite role 'app_user' configurada"

info "Configurando composite role 'app_admin'..."

$KCADM update "clients/$CLIENT_UUID/roles/app_admin" -r "$REALM" \
    -s "composite=true"

$KCADM create "clients/$CLIENT_UUID/roles/app_admin/composites" -r "$REALM" \
    -f - <<EOF
[
    $(for role in app_user app_books_view app_books_create app_books_download app_admin_collections app_admin_categories app_admin_genres; do
        ROLE_ID=$($KCADM get "clients/$CLIENT_UUID/roles/$role" -r "$REALM" --fields id | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
        echo "{\"id\":\"$ROLE_ID\",\"name\":\"$role\",\"clientRole\":true,\"containerId\":\"$CLIENT_UUID\"}"
    done | paste -sd, -)
]
EOF
ok "Composite role 'app_admin' configurada"

# ----------------------------------------------------------------------------
# 6. Criar grupos
# ----------------------------------------------------------------------------
info "Criando grupos..."

for GROUP_NAME in App_Dev_User App_Dev_Admin; do
    EXISTING_GROUP=$($KCADM get groups -r "$REALM" --fields id,name | \
        python3 -c "
import sys, json
groups = json.load(sys.stdin)
for g in groups:
    if g.get('name') == '$GROUP_NAME':
        print(g['id'])
        break
" 2>/dev/null || true)

    if [[ -n "$EXISTING_GROUP" ]]; then
        warn "  Grupo '$GROUP_NAME' já existe (id: $EXISTING_GROUP)"
        eval "${GROUP_NAME//-/_}_ID=$EXISTING_GROUP"
    else
        GROUP_ID=$($KCADM create groups -r "$REALM" \
            -s "name=$GROUP_NAME" \
            -i)
        eval "${GROUP_NAME//-/_}_ID=$GROUP_ID"
        ok "  Grupo '$GROUP_NAME' criado (id: $GROUP_ID)"
    fi
done

# ----------------------------------------------------------------------------
# 7. Associar roles aos grupos
# ----------------------------------------------------------------------------
info "Associando roles ao grupo 'App_Dev_User'..."
APP_USER_ROLE_ID=$($KCADM get "clients/$CLIENT_UUID/roles/app_user" -r "$REALM" --fields id | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

$KCADM create "groups/$App_Dev_User_ID/role-mappings/clients/$CLIENT_UUID" -r "$REALM" \
    -f - <<EOF
[{"id":"$APP_USER_ROLE_ID","name":"app_user","clientRole":true,"containerId":"$CLIENT_UUID"}]
EOF
ok "Roles associadas ao grupo 'App_Dev_User'"

info "Associando roles ao grupo 'App_Dev_Admin'..."
APP_ADMIN_ROLE_ID=$($KCADM get "clients/$CLIENT_UUID/roles/app_admin" -r "$REALM" --fields id | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")

$KCADM create "groups/$App_Dev_Admin_ID/role-mappings/clients/$CLIENT_UUID" -r "$REALM" \
    -f - <<EOF
[{"id":"$APP_ADMIN_ROLE_ID","name":"app_admin","clientRole":true,"containerId":"$CLIENT_UUID"}]
EOF
ok "Roles associadas ao grupo 'App_Dev_Admin'"

# ----------------------------------------------------------------------------
# 8. Criar usuários de teste
# ----------------------------------------------------------------------------
info "Criando usuários de teste..."

create_user() {
    local USERNAME="$1"
    local PASSWORD="$2"
    local GROUP_ID="$3"
    local FIRST_NAME="$4"
    local LAST_NAME="$5"

    EXISTING_USER=$($KCADM get users -r "$REALM" -q "username=$USERNAME" --fields id | \
        python3 -c "
import sys, json
users = json.load(sys.stdin)
if users:
    print(users[0]['id'])
" 2>/dev/null || true)

    if [[ -n "$EXISTING_USER" ]]; then
        warn "  Usuário '$USERNAME' já existe (id: $EXISTING_USER)"
        USER_ID="$EXISTING_USER"
    else
        USER_ID=$($KCADM create users -r "$REALM" \
            -s "username=$USERNAME" \
            -s "firstName=$FIRST_NAME" \
            -s "lastName=$LAST_NAME" \
            -s "email=${USERNAME}@example.com" \
            -s "enabled=true" \
            -s "emailVerified=true" \
            -i)
        ok "  Usuário '$USERNAME' criado (id: $USER_ID)"
    fi

    $KCADM set-password -r "$REALM" \
        --username "$USERNAME" \
        --new-password "$PASSWORD"
    ok "  Senha definida para '$USERNAME'"

    $KCADM update "users/$USER_ID/groups/$GROUP_ID" -r "$REALM" \
        -s "realm=$REALM" \
        -s "userId=$USER_ID" \
        -s "groupId=$GROUP_ID" \
        -n
    ok "  Usuário '$USERNAME' adicionado ao grupo"
}

create_user "demo-user" "$USER_PASSWORD" "$App_Dev_User_ID" "Demo" "User"
create_user "demo-admin" "$ADMIN_TEST_PASSWORD" "$App_Dev_Admin_ID" "Demo" "Admin"

# ----------------------------------------------------------------------------
# 9. Configurar client scope mapper (roles no userinfo)
# ----------------------------------------------------------------------------
info "Configurando client scope para enviar roles no userinfo..."

DEDICATED_SCOPE_ID=$($KCADM get "clients/$CLIENT_UUID/default-client-scopes" -r "$REALM" | \
    python3 -c "
import sys, json
scopes = json.load(sys.stdin)
for s in scopes:
    if 'dedicated' in s.get('name', '').lower():
        print(s['id'])
        break
" 2>/dev/null || true)

if [[ -z "$DEDICATED_SCOPE_ID" ]]; then
    info "Scope dedicado não encontrado, usando ID do client como escopo..."
    DEDICATED_SCOPE_NAME="${CLIENT_ID}-dedicated"
    DEDICATED_SCOPE_ID=$($KCADM get client-scopes -r "$REALM" | \
        python3 -c "
import sys, json
scopes = json.load(sys.stdin)
for s in scopes:
    if s.get('name') == '$DEDICATED_SCOPE_NAME':
        print(s['id'])
        break
" 2>/dev/null || true)
fi

if [[ -n "$DEDICATED_SCOPE_ID" ]]; then
    EXISTING_MAPPER=$($KCADM get "client-scopes/$DEDICATED_SCOPE_ID/protocol-mappers/models" -r "$REALM" | \
        python3 -c "
import sys, json
mappers = json.load(sys.stdin)
for m in mappers:
    if m.get('name') == 'client roles in userinfo':
        print(m['id'])
        break
" 2>/dev/null || true)

    if [[ -n "$EXISTING_MAPPER" ]]; then
        warn "Mapper 'client roles in userinfo' já existe, atualizando..."
        $KCADM update "client-scopes/$DEDICATED_SCOPE_ID/protocol-mappers/models/$EXISTING_MAPPER" -r "$REALM" \
            -s "name=client roles in userinfo" \
            -s "protocol=openid-connect" \
            -s "protocolMapper=oidc-usermodel-client-role-mapper" \
            -s 'config.multivalued=true' \
            -s "config.\"client.id\"=$CLIENT_ID" \
            -s "config.\"claim.name\"=resource_access.${CLIENT_ID}.roles" \
            -s 'config."jsonType.label"=String' \
            -s 'config."id.token.claim"=false' \
            -s 'config."access.token.claim"=false' \
            -s 'config."userinfo.token.claim"=true' \
            -s 'config."introspection.token.claim"=false'
    else
        $KCADM create "client-scopes/$DEDICATED_SCOPE_ID/protocol-mappers/models" -r "$REALM" \
            -s "name=client roles in userinfo" \
            -s "protocol=openid-connect" \
            -s "protocolMapper=oidc-usermodel-client-role-mapper" \
            -s 'config.multivalued=true' \
            -s "config.\"client.id\"=$CLIENT_ID" \
            -s "config.\"claim.name\"=resource_access.${CLIENT_ID}.roles" \
            -s 'config."jsonType.label"=String' \
            -s 'config."id.token.claim"=false' \
            -s 'config."access.token.claim"=false' \
            -s 'config."userinfo.token.claim"=true' \
            -s 'config."introspection.token.claim"=false'
    fi
    ok "Mapper 'client roles in userinfo' configurado"
else
    warn "Não foi possível encontrar o client scope dedicado."
    warn "Configure manualmente o mapper 'client roles in userinfo' conforme o README."
fi

# ----------------------------------------------------------------------------
# 10. Resumo
# ----------------------------------------------------------------------------
echo ""
info "============================================"
info "  Configuração concluída com sucesso!"
info "============================================"
echo ""
info "Realm:      $REALM"
info "Client:     $CLIENT_ID"
info ""
info "Usuários de teste:"
info "  demo-user  / $USER_PASSWORD   (perfil: usuário)"
info "  demo-admin / $ADMIN_TEST_PASSWORD  (perfil: administrador)"
echo ""
info "Próximos passos:"
info "  1. Inicie o backend:  cd backend && composer install && php -S localhost:8081 -t public"
info "  2. Inicie o frontend: cd frontend && npm install && npm start"
info "  3. Acesse http://localhost:3000 e faça login com um dos usuários acima"
echo ""
