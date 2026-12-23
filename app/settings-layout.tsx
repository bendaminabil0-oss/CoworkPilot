"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Building2,
  CreditCard,
  FileText,
  Layers3,
  MessageCircle,
  PanelsTopLeft,
  QrCode,
  Settings2,
  UserRound,
  UsersRound,
} from "lucide-react";

const pages = {
  space: {
    title: "Profil du coworking",
    description: "Nom, logo, horaires et préférences de réception",
    icon: Building2,
  },
  invoices: {
    title: "Factures",
    description: "Modèle, couleur et contenu des PDF",
    icon: FileText,
  },
  billing: {
    title: "Abonnement",
    description: "Statut et échéance de l’espace",
    icon: CreditCard,
  },
  catalogue: {
    title: "Formules et salles",
    description: "Tarifs et réservations",
    icon: Layers3,
  },
  access: {
    title: "Pointage et admissions",
    description: "Scanner et affiche QR",
    icon: QrCode,
  },
  team: {
    title: "Équipe et habilitations",
    description: "Invitations et permissions",
    icon: UsersRound,
  },
  whatsapp: {
    title: "WhatsApp Business",
    description: "État de la connexion",
    icon: MessageCircle,
  },
  account: {
    title: "Mon profil",
    description: "Compte et mot de passe",
    icon: UserRound,
  },
} as const;

export type SettingsSection = keyof typeof pages;

export function SettingsLayout({
  initialSection,
  space,
  profile,
  sections,
  loading,
  error,
  onRetry,
  onBack,
}: {
  initialSection: SettingsSection;
  space: string;
  profile?: string;
  sections: Record<keyof typeof pages, ReactNode>;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onBack: () => void;
}) {
  const [selected, select] = useState<SettingsSection>(initialSection);
  const heading = useRef<HTMLHeadingElement>(null);
  const changed = useRef(false);
  const { title, description, icon: SectionIcon } = pages[selected];
  const initials =
    profile
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join("") || "CP";
  useEffect(() => {
    if (changed.current) heading.current?.focus({ preventScroll: true });
  }, [selected]);

  const back = (
    <button type="button" className="settings-back" onClick={onBack}>
      <ArrowLeft size={18} aria-hidden="true" /> Retour à l’application
    </button>
  );
  return (
    <>
      <header className="settings-header">
        {back}
        <div className="settings-brand">
          <PanelsTopLeft size={23} aria-hidden="true" />
          <strong>Cowork Pilot</strong>
        </div>
        <div className="settings-identity">
          <span className="settings-avatar" aria-hidden="true">
            {initials}
          </span>
          <span>{profile || space}</span>
        </div>
      </header>
      <div className="settings-grid">
        <aside className="settings-menu">
          <div className="settings-menu-heading">
            <Settings2 size={20} aria-hidden="true" />
            <div>
              <strong>Paramètres</strong>
              <p>{space}</p>
            </div>
          </div>
          <nav aria-label="Rubriques des paramètres">
            {(
              Object.entries(pages) as [
                keyof typeof pages,
                (typeof pages)[keyof typeof pages],
              ][]
            ).map(([id, entry]) => {
              const Icon = entry.icon;
              return (
                <button
                  type="button"
                  key={id}
                  aria-current={selected === id ? "page" : undefined}
                  onClick={() => {
                    changed.current = true;
                    select(id);
                    window.scrollTo(0, 0);
                  }}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    <strong>{entry.title}</strong>
                    <small>{entry.description}</small>
                  </span>
                </button>
              );
            })}
          </nav>
          {back}
        </aside>
        <section
          className="settings-section"
          aria-labelledby="settings-section-title"
        >
          <div className="settings-section-heading">
            <span>
              <SectionIcon size={27} aria-hidden="true" />
            </span>
            <div>
              <h1 id="settings-section-title" tabIndex={-1} ref={heading}>
                {title}
              </h1>
              <p>{description}</p>
            </div>
          </div>
          <div className="settings-section-body" key={selected}>
            {error ? (
              <div className="settings-panel">
                <p role="alert">{error}</p>
                <button type="button" onClick={onRetry}>
                  Réessayer
                </button>
              </div>
            ) : loading ? (
              <div className="settings-panel skeleton" role="status">
                Chargement des paramètres…
              </div>
            ) : (
              sections[selected]
            )}
          </div>
        </section>
      </div>
    </>
  );
}
