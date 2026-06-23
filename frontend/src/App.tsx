import React, { useEffect, useState, useCallback, useRef } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import keycloak from "./services/keycloak";
import Header from "./components/Header";
import HomePage from "./pages/HomePage";
import AdminPage from "./pages/AdminPage";
import CatalogoPage from "./pages/CatalogoPage";
import OidcDemoPage from "./pages/OidcDemoPage";
import "./App.css";

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<string[]>([]);
  const [username, setUsername] = useState("");
  const initCalled = useRef(false);

  const fetchUserInfo = useCallback(async () => {
    try {
      const userInfo = (await keycloak.loadUserInfo()) as Record<string, any>;
      setUsername(userInfo.preferred_username || "");

      const clientRoles =
        userInfo.resource_access?.["rhbk-demo-app"]?.roles || [];
      setRoles(clientRoles);
    } catch (err) {
      console.error("Erro ao carregar userinfo:", err);
    }
  }, []);

  useEffect(() => {
    if (initCalled.current) return;
    initCalled.current = true;

    keycloak
      .init({ onLoad: "login-required", checkLoginIframe: false })
      .then((auth: boolean) => {
        setAuthenticated(auth);
        if (auth) {
          fetchUserInfo();
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        console.error("Erro ao inicializar Keycloak:", err);
        setLoading(false);
      });
  }, [fetchUserInfo]);

  useEffect(() => {
    if (!authenticated) return;

    const interval = setInterval(async () => {
      try {
        const refreshed = await keycloak.updateToken(30);
        if (refreshed) {
          console.log("Token atualizado");
        }
      } catch {
        console.error("Falha ao atualizar token, redirecionando para login");
        keycloak.login();
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [authenticated]);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner" />
        <p>Carregando...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="loading-container">
        <p>Não autenticado. Redirecionando...</p>
      </div>
    );
  }

  const isAdmin = roles.includes("app_admin");
  const token = keycloak.token || "";

  const handleLogout = () => {
    keycloak.logout({ redirectUri: window.location.origin });
  };

  return (
    <Router>
      <div className="app">
        <Header
          username={username}
          roles={roles}
          isAdmin={isAdmin}
          onLogout={handleLogout}
        />
        <main className="main-content">
          <Routes>
            <Route
              path="/"
              element={<HomePage username={username} roles={roles} token={token} />}
            />
            <Route
              path="/catalogo"
              element={<CatalogoPage roles={roles} token={token} />}
            />
            <Route
              path="/admin/*"
              element={
                isAdmin ? (
                  <AdminPage roles={roles} token={token} />
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="/oidc-demo" element={<OidcDemoPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
