import React, { useState } from "react";
import { fetchProtectedData } from "../services/api";

interface CatalogoPageProps {
  roles: string[];
  token: string;
}

const CatalogoPage: React.FC<CatalogoPageProps> = ({ roles, token }) => {
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canView = roles.includes("app_books_view");
  const canCreate = roles.includes("app_books_create");
  const canDownload = roles.includes("app_books_download");

  const handleFetch = async () => {
    setLoading(true);
    setError(null);
    const result = await fetchProtectedData(token);
    if (result.status === 200) {
      setResponse(result.data);
    } else {
      setError(
        (result.data as any)?.error || result.error || "Erro ao buscar dados"
      );
    }
    setLoading(false);
  };

  if (!canView) {
    return (
      <div className="access-denied">
        <h2>Acesso Negado</h2>
        <p>
          Você não possui a role{" "}
          <code>app_books_view</code> para acessar esta
          página.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Catálogo de Livros</h1>

      <div className="cards-grid">
        <div className="card">
          <div className="card-icon blue">📋</div>
          <div className="card-title">Visualizar</div>
          <div className="card-description">
            <span className={`status-badge ${canView ? "allowed" : "denied"}`}>
              {canView ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Visualizar livros cadastrados no catálogo.
          </div>
        </div>

        <div className="card">
          <div className="card-icon green">➕</div>
          <div className="card-title">Incluir</div>
          <div className="card-description">
            <span
              className={`status-badge ${canCreate ? "allowed" : "denied"}`}
            >
              {canCreate ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Incluir novos livros no catálogo.
          </div>
        </div>

        <div className="card">
          <div className="card-icon orange">⬇️</div>
          <div className="card-title">Download</div>
          <div className="card-description">
            <span
              className={`status-badge ${canDownload ? "allowed" : "denied"}`}
            >
              {canDownload ? "Permitido" : "Negado"}
            </span>
            <br />
            <br />
            Fazer download de documentos dos livros.
          </div>
        </div>
      </div>

      <div className="btn-group">
        <button className="btn btn-primary" onClick={handleFetch} disabled={loading}>
          {loading ? "Carregando..." : "Buscar Dados Protegidos (Backend)"}
        </button>
      </div>

      {response && (
        <div className="response-section">
          <h3>Resposta do Backend (/api/dados-protegidos)</h3>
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

export default CatalogoPage;
