import type { ReactNode } from "react";
import "./style.css";

export const metadata = { title: "Cowork Pilot · Administration", robots: { index: false, follow: false } };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="fr"><body>{children}</body></html>;
}
