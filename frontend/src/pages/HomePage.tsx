import React, { useEffect, useState } from "react";
import { fetchUserRoles } from "../services/api";

interface HomePageProps {
  username: string;
  roles: string[];
  token: string;
}

const HomePage: React.FC<HomePageProps> = ({ username, roles, token }) => {
  const [backendRoles, setBackendRoles] = useState<string[] | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [loadingBackend, setLoadingBackend] = useState(false);

  const isAdmin = roles.includes("app_admin");

  const handleFetchBackendRoles = async () => {
    setLoadingBackend(true);
    setBackendError(null);
    const result = await fetchUserRoles(token);
    if (result.status === 200 && result.data) {
      setBackendRoles(result.data.roles);
    } else {
      setBackendError(result.error || "Erro ao buscar roles no backend");
    }
    setLoadingBackend(false);
  };

  useEffect(() => {
    if (token) {
      handleFetchBackendRoles();
    }
  }, [token]); // eslint-disable-line

  const permissoes = [
    {
      funcionalidade: "Visualizar Catálogo de Livros",
      role: "app_books_view",
    },
    {
      funcionalidade: "Incluir Livros no Catálogo",
      role: "app_books_create",
    },
    {
      funcionalidade: "Download de Livros",
      role: "app_books_download",
    },
    {
      funcionalidade: "Gerenciar Coleções",
      role: "app_admin_collections",
    },
    {
      funcionalidade: "Gerenciar Categorias",
      role: "app_admin_categories",
    },
    {
      funcionalidade: "Gerenciar Gêneros",
      role: "app_admin_genres",
    },
  ];

  return (
    <div>
      <h1 className="page-title">Bem-vindo, {username}</h1>

      <div className="cards-grid">
        <div className="card">
          <div className="card-icon blue">👤</div>
          <div className="card-title">Perfil</div>
          <div className="card-description">
            Usuário: <strong>{username}</strong>
            <br />
            Tipo:{" "}
            <span className={`status-badge ${isAdmin ? "denied" : "allowed"}`}>
              {isAdmin ? "Administrador" : "Usuário Padrão"}
            </span>
          </div>
        </div>

        <div className="card">
          <div className="card-icon green">🔑</div>
          <div className="card-title">Roles (via UserInfo)</div>
          <div className="card-description">
            As roles foram obtidas do endpoint <strong>userinfo</strong> do
            Keycloak e não estão no access token.
            <br />
            <br />
            Total: <strong>{roles.length}</strong> roles
          </div>
        </div>

        <div className="card">
          <div className="card-icon red">🛡️</div>
          <div className="card-title">Validação Backend</div>
          <div className="card-description">
            O backend valida o token e busca as roles no userinfo para autorizar
            as requisições.
            <br />
            <br />
            Status:{" "}
            {loadingBackend ? (
              "Verificando..."
            ) : backendRoles ? (
              <span className="status-badge allowed">Conectado</span>
            ) : (
              <span className="status-badge denied">
                {backendError || "Desconectado"}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="roles-section">
        <h3>Suas Roles (obtidas do UserInfo)</h3>
        <div className="roles-list">
          {roles.map((role) => (
            <span
              key={role}
              className={`role-badge ${role.includes("admin") ? "admin" : ""}`}
            >
              {role}
            </span>
          ))}
        </div>
      </div>

      <div className="roles-section">
        <h3>Mapa de Permissões</h3>
        <table className="permissions-table">
          <thead>
            <tr>
              <th>Funcionalidade</th>
              <th>Role Necessária</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {permissoes.map((p) => (
              <tr key={p.role}>
                <td>{p.funcionalidade}</td>
                <td>
                  <code>{p.role}</code>
                </td>
                <td>
                  <span
                    className={`status-badge ${
                      roles.includes(p.role) ? "allowed" : "denied"
                    }`}
                  >
                    {roles.includes(p.role) ? "Permitido" : "Negado"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {backendRoles && (
        <div className="response-section">
          <h3>Resposta do Backend (/api/minhas-roles)</h3>
          <div className="response-content response-success">
            {JSON.stringify({ username, roles: backendRoles }, null, 2)}
          </div>
        </div>
      )}

      {backendError && (
        <div className="response-section">
          <h3>Erro do Backend</h3>
          <div className="response-content response-error">{backendError}</div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
