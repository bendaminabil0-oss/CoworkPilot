import "@fontsource-variable/inter/wght.css";
import { Callback } from "./auth";
import "./palette.css";
import "./style.css";
import "./design.css";
import "./console.css";
import "./admissions.css";
import "./members.css";
import "./landing.css";
import "./settings.css";
import "./access.css";
export const metadata = {
  title: "Cowork Pilot · Gestion de coworking",
  description:
    "Admissions, accès, salles et finances pour les coworkings du Maroc.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <Callback />
        {children}
      </body>
    </html>
  );
}
