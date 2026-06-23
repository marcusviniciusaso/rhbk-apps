import React, { useState } from "react";
import { fetchAdminData } from "../services/api";

interface AdminPageProps {
  roles: string[];
  token: string;
}

const AdminPage: React.FC<AdminPageProps> = ({ roles, token }) => {
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isAdmin = roles.includes("app_admin");
  const canManageCollections = roles.includes("app_admin_collections");
  const canManageCategories = roles.includes("app_admin_categories");
  const canManageGenres = roles.includes("app_admin_genres");

  const handleFetchAdminData = async () => {
    setLoading(true);
    setError(null);
    const result = await fetchAdminData(token);
    if (result.status === 200) {
      setResponse(result.data);
    } else {
      setError(
        (result.data as any)?.error || result.error || "Erro ao buscar dados admin"
      );
    }
    setLoading(false);
  };

  if (!isAdmin) {
    return (
      <div className="access-denied">
        <h2>Acesso Negado</h2>
        <p>
          Você não possui a role <code>app_admin</code> para acessar a
          área administrativa.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Administração</h1>

      <div className="cards-grid">
        <div className="card">
          <div className="card-icon red">⚙️</div>
          <div className="card-title">Gerenciar Coleções</div>
          <div className="card-description">
            <span
              className={`status-badge ${canManageCollections ? "allowed" : "denied"}`}
            >
              {canManageCollections ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Gerenciar as coleções de livros da biblioteca.
          </div>
        </div>

        <div className="card">
          <div className="card-icon orange">🏷️</div>
          <div className="card-title">Gerenciar Categorias</div>
          <div className="card-description">
            <span
              className={`status-badge ${canManageCategories ? "allowed" : "denied"}`}
            >
              {canManageCategories ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Gerenciar categorias de livros.
          </div>
        </div>

        <div className="card">
          <div className="card-icon blue">📚</div>
          <div className="card-title">Gerenciar Gêneros</div>
          <div className="card-description">
            <span
              className={`status-badge ${canManageGenres ? "allowed" : "denied"}`}
            >
              {canManageGenres ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Gerenciar gêneros literários do catálogo.
          </div>
        </div>
      </div>

      <div className="btn-group">
        <button className="btn btn-danger" onClick={handleFetchAdminData} disabled={loading}>
          {loading ? "Carregando..." : "Testar Acesso Admin (Backend)"}
        </button>
      </div>

      {response && (
        <div className="response-section">
          <h3>Resposta do Backend (/api/admin/gerenciar-colecoes)</h3>
          <div className="response-content response-success">
            {JSON.stringify(response, null, 2)}
          </div>
        </div>
      )}

      {error && (
        <div className="response-section">
          <h3>Erro</h3>
          <div className="response-content response-error">{error}</div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
