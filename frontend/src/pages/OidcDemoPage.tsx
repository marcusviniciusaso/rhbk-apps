import React, { useState } from "react";

interface OidcDemoResult {
  etapa1_token: {
    status: number;
    response?: Record<string, unknown>;
    error?: string;
  } | null;
  etapa2_userinfo: {
    status: number;
    response?: Record<string, unknown>;
    error?: string;
  } | null;
  etapa3_roles: Record<string, string[]> | null;
  request_info: {
    token_endpoint: string;
    userinfo_endpoint: string;
  };
}

const API_BASE_URL = "http://localhost:8081";

const OidcDemoPage: React.FC = () => {
  const [host, setHost] = useState("");
  const [realm, setRealm] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [scope, setScope] = useState("openid");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<OidcDemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/oidc-demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          host,
          realm,
          client_id: clientId,
          client_secret: clientSecret,
          scope,
          username,
          password,
        }),
      });

      const data: OidcDemoResult = await response.json();
      setResult(data);
    } catch (err) {
      setError("Erro ao conectar com o backend. Verifique se está rodando na porta 8081.");
    } finally {
      setLoading(false);
    }
  };

  const formatJson = (obj: unknown): string => {
    try {
      return JSON.stringify(obj, null, 2);
    } catch {
      return String(obj);
    }
  };

  return (
    <div>
      <h1 className="page-title">Testar Fluxo OIDC</h1>
      <p style={{ color: "#666", marginBottom: 24 }}>
        Demonstra o fluxo de obtenção de <strong>access_token</strong> (via
        grant_type=password) e consulta ao <strong>userinfo</strong> para obter
        as roles, apontando para qualquer ambiente RHBK.
      </p>

      <div className="card" style={{ marginBottom: 24 }}>
        <form onSubmit={handleSubmit}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <label style={labelStyle}>Host (URL base do Keycloak)</label>
              <input
                type="text"
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="https://seu-keycloak.exemplo.com"
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Realm</label>
              <input
                type="text"
                value={realm}
                onChange={(e) => setRealm(e.target.value)}
                placeholder="meu-realm"
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Client ID</label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="meu-client-id"
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Client Secret (confidencial)</label>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="Deixe vazio se o client for público"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Scope (opcional)</label>
              <input
                type="text"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                placeholder="openid"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Usuário</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="nome.usuario"
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Senha</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="********"
                style={inputStyle}
                required
              />
            </div>
          </div>

          <div style={{ marginTop: 20 }}>
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? "Executando fluxo..." : "Executar Fluxo OIDC"}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="response-section">
          <h3>Erro</h3>
          <div className="response-content response-error">{error}</div>
        </div>
      )}

      {result && (
        <>
          <div className="response-section" style={{ marginBottom: 20 }}>
            <h3>Endpoints Utilizados</h3>
            <div className="response-content" style={{ background: "#f0f2f5" }}>
              <strong>Token Endpoint:</strong> {result.request_info.token_endpoint}
              {"\n"}
              <strong>UserInfo Endpoint:</strong> {result.request_info.userinfo_endpoint}
            </div>
          </div>

          <div className="response-section" style={{ marginBottom: 20 }}>
            <h3>
              Etapa 1 — Obtenção do Access Token{" "}
              {result.etapa1_token && (
                <span
                  className={`status-badge ${
                    result.etapa1_token.status === 200 ? "allowed" : "denied"
                  }`}
                >
                  HTTP {result.etapa1_token.status}
                </span>
              )}
            </h3>
            <p style={{ fontSize: 13, color: "#666", margin: "8px 0" }}>
              POST {result.request_info.token_endpoint} com
              grant_type=password, client_id, client_secret, username, password
            </p>
            <div
              className={`response-content ${
                result.etapa1_token?.status === 200
                  ? "response-success"
                  : "response-error"
              }`}
            >
              {result.etapa1_token?.error
                ? result.etapa1_token.error
                : formatJson(result.etapa1_token?.response)}
            </div>
          </div>

          {result.etapa2_userinfo && (
            <div className="response-section" style={{ marginBottom: 20 }}>
              <h3>
                Etapa 2 — Consulta ao UserInfo{" "}
                <span
                  className={`status-badge ${
                    result.etapa2_userinfo.status === 200 ? "allowed" : "denied"
                  }`}
                >
                  HTTP {result.etapa2_userinfo.status}
                </span>
              </h3>
              <p style={{ fontSize: 13, color: "#666", margin: "8px 0" }}>
                GET {result.request_info.userinfo_endpoint} com Authorization:
                Bearer &lt;access_token&gt;
              </p>
              <div
                className={`response-content ${
                  result.etapa2_userinfo.status === 200
                    ? "response-success"
                    : "response-error"
                }`}
              >
                {result.etapa2_userinfo.error
                  ? result.etapa2_userinfo.error
                  : formatJson(result.etapa2_userinfo.response)}
              </div>
            </div>
          )}

          {result.etapa3_roles && Object.keys(result.etapa3_roles).length > 0 && (
            <div className="roles-section">
              <h3>Etapa 3 — Roles Extraídas do UserInfo</h3>
              {Object.entries(result.etapa3_roles).map(([clientName, roles]) => (
                <div key={clientName} style={{ marginBottom: 16 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                    Client: <code>{clientName}</code> ({roles.length} roles)
                  </p>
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
              ))}
            </div>
          )}

          {result.etapa3_roles && Object.keys(result.etapa3_roles).length === 0 && result.etapa2_userinfo?.status === 200 && (
            <div className="response-section">
              <h3>Etapa 3 — Roles</h3>
              <div className="response-content response-error">
                Nenhuma role encontrada em resource_access no userinfo.
                Verifique se o client scope está configurado para incluir roles no userinfo.
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "#333",
  marginBottom: 4,
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #ddd",
  borderRadius: 8,
  fontSize: 14,
  boxSizing: "border-box",
};

export default OidcDemoPage;
