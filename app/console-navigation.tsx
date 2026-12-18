"use client";

import { useRef } from "react";
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  PanelsTopLeft,
  Receipt,
  ScanLine,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

export const moduleIcons = {
  Accueil: LayoutDashboard,
  Admissions: Inbox,
  Membres: Users,
  Pointage: ScanLine,
  Réservations: CalendarDays,
  Caisse: Wallet,
  Dépenses: Receipt,
  Annonces: MessageCircle,
  Paramètres: Settings,
};

export type Module = keyof typeof moduleIcons;

type Workspace = { id: string; name: string };

export function ConsoleNavigation({
  active,
  modules,
  workspace,
  workspaces,
  profile,
  role,
  pending,
  onNavigate,
  onWorkspace,
  onLogout,
}: {
  active: Module;
  modules: Module[];
  workspace: string;
  workspaces: Workspace[];
  profile?: string;
  role?: string;
  pending: number;
  onNavigate: (module: Module) => void;
  onWorkspace: (id: string) => void;
  onLogout: () => void;
}) {
  const profileMenu = useRef<HTMLDetailsElement>(null);
  const profileTrigger = useRef<HTMLElement>(null);
  const spaceName = workspaces.find((space) => space.id === workspace)?.name;
  const initials =
    profile
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "CP";

  function closeProfile() {
    if (profileMenu.current) profileMenu.current.open = false;
  }

  return (
    <>
      <nav className="console-rail" aria-label="Modules du coworking">
        <span className="console-rail-mark" aria-hidden="true">
          <PanelsTopLeft size={24} />
        </span>
        <div className="console-rail-links">
          {modules
            .filter((module) => module !== "Paramètres")
            .map((module) => {
              const Icon = moduleIcons[module];
              return (
                <button
                  type="button"
                  key={module}
                  aria-label={module}
                  title={module}
                  aria-current={active === module ? "page" : undefined}
                  data-module={module}
                  onClick={() => onNavigate(module)}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span aria-hidden="true">{module}</span>
                </button>
              );
            })}
        </div>
      </nav>
      <header className="console-navbar">
        <div className="console-brand">
          <PanelsTopLeft size={24} aria-hidden="true" />
          <span>
            Cowork <strong>Pilot</strong>
          </span>
        </div>
        <div className="console-navbar-tools">
          {modules.includes("Admissions") && <button
            type="button"
            className="console-tool"
            aria-label={
              pending
                ? `Demandes d’admission (${pending})`
                : "Demandes d’admission"
            }
            title="Demandes d’admission"
            onClick={() => onNavigate("Admissions")}
          >
            <Bell size={19} aria-hidden="true" />
            {pending > 0 && (
              <span className="console-notification" aria-hidden="true">
                {pending > 9 ? "9+" : pending}
              </span>
            )}
          </button>}
          {modules.includes("Paramètres") && (
            <button
              type="button"
              className="console-tool"
              aria-label="Paramètres de l’espace"
              title="Paramètres de l’espace"
              onClick={() => onNavigate("Paramètres")}
            >
              <Settings size={19} aria-hidden="true" />
            </button>
          )}
          {profile ? (
            <details
              className="workspace console-profile"
              ref={profileMenu}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget))
                  closeProfile();
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && profileMenu.current?.open) {
                  closeProfile();
                  profileTrigger.current?.focus();
                }
              }}
            >
              <summary aria-label="Menu du compte" ref={profileTrigger}>
                <span className="console-avatar" aria-hidden="true">
                  {initials}
                </span>
                <span className="console-account-label">
                  <strong>{profile}</strong>
                  <small>{role}</small>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="console-account-panel">
                <div>
                  <strong>{profile}</strong>
                  <small>{spaceName || role}</small>
                </div>
                {workspaces.length > 1 && (
                  <label>
                    Espace actif
                    <select
                      value={workspace}
                      onChange={(event) => {
                        onWorkspace(event.target.value);
                        closeProfile();
                        profileTrigger.current?.focus();
                      }}
                    >
                      {workspaces.map((space) => (
                        <option key={space.id} value={space.id}>
                          {space.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" onClick={onLogout}>
                  <LogOut size={16} aria-hidden="true" /> Déconnexion
                </button>
              </div>
            </details>
          ) : (
            <a className="console-login" href="/connexion">
              Log In
            </a>
          )}
        </div>
      </header>
    </>
  );
}
