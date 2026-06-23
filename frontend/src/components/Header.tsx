import React from "react";
import { Link, useLocation } from "react-router-dom";

interface HeaderProps {
  username: string;
  roles: string[];
  isAdmin: boolean;
  onLogout: () => void;
}

const Header: React.FC<HeaderProps> = ({ username, isAdmin, onLogout }) => {
  const location = useLocation();

  const isActive = (path: string) =>
    location.pathname === path ? "active" : "";

  return (
    <header className="header">
      <div className="header-left">
        <div className="header-logo">
          <span>RHBK</span> Demo
        </div>
        <nav className="header-nav">
          <Link to="/" className={isActive("/")}>
            Início
          </Link>
          <Link to="/catalogo" className={isActive("/catalogo")}>
            Catálogo de Livros
          </Link>
          {isAdmin && (
            <Link to="/admin" className={isActive("/admin")}>
              Administração
            </Link>
          )}
          <Link to="/oidc-demo" className={isActive("/oidc-demo")}>
            Testar Fluxo
          </Link>
        </nav>
      </div>
      <div className="header-right">
        <div className="user-info">
          <div className="user-name">{username}</div>
          <div className="user-role">{isAdmin ? "Administrador" : "Usuário"}</div>
        </div>
        <button className="btn-logout" onClick={onLogout}>
          Sair
        </button>
      </div>
    </header>
  );
};

export default Header;
