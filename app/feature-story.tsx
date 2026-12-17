import { features } from "../lib/content";
import { ScanDemo } from "./showcase";
const stories: Record<
  string,
  { question: string; steps: string[]; rows: string[][] }
> = {
  abonnements: {
    question: "Comment renouveler un carnet ?",
    steps: [
      "Ouvrez la fiche du membre.",
      "Ajoutez la formule et son règlement.",
      "Conservez le QR déjà distribué.",
    ],
    rows: [
      ["Carnet", "10 jours"],
      ["Utilisés", "7"],
      ["Solde", "3 jours"],
    ],
  },
  statistiques: {
    question: "Quelle période comparer ?",
    steps: [
      "Choisissez vos dates.",
      "Examinez les flux quotidiens.",
      "Ouvrez les opérations derrière chaque total.",
    ],
    rows: [
      ["Encaissé", "30 000 DH"],
      ["Dépensé", "21 000 DH"],
      ["Solde", "9 000 DH"],
    ],
  },
  mobile: {
    question: "Comment valider une entrée ?",
    steps: [
      "Autorisez la caméra ou recherchez le nom.",
      "Vérifiez le solde de jours.",
      "Confirmez le passage à l’accueil.",
    ],
    rows: [
      ["Sara", "Accès autorisé"],
      ["Passage", "09 h 15"],
      ["Solde", "9 jours"],
    ],
  },
  admissions: {
    question: "Comment éviter les doubles fiches ?",
    steps: [
      "Le visiteur dépose ses coordonnées via le QR de l’accueil.",
      "L’agent compare les dossiers qui partagent son numéro.",
      "La carte personnalisée se télécharge en PNG et se partage depuis la fiche.",
    ],
    rows: [
      ["Demande", "Sara El Mansouri"],
      ["Vérification", "Numéro contrôlé"],
      ["Carte membre", "Prête à partager"],
    ],
  },
  pointage: {
    question: "Que se passe-t-il au second scan ?",
    steps: [
      "Le serveur vérifie la carte et le droit du jour.",
      "La confirmation ouvre la visite et décompte une journée.",
      "Après une sortie, le même QR permet de revenir sans deuxième débit.",
    ],
    rows: [],
  },
  salles: {
    question: "Puis-je promettre ce créneau au client ?",
    steps: [
      "Choisissez une salle selon sa capacité et son tarif.",
      "Vérifiez les disponibilités du jour ou de la semaine.",
      "Confirmez la réservation avec acompte. Un conflit laisse le créneau au premier dossier confirmé.",
    ],
    rows: [
      ["Salle Atlas", "8 places"],
      ["10 h – 12 h", "Réunion confirmée"],
      ["Acompte", "100 DH sur 300 DH"],
    ],
  },
  finances: {
    question: "Quelle somme faut-il relancer ?",
    steps: [
      "La vente crée une ligne de 800 DH pour le carnet de Sara.",
      "Le paiement reçu alimente la caisse pour 500 DH.",
      "Le détail de la créance indique les 300 DH encore dus.",
    ],
    rows: [
      ["Carnet de dix jours", "800 DH"],
      ["Paiement reçu", "500 DH"],
      ["Reste à encaisser", "300 DH"],
    ],
  },
  communication: {
    question: "Qui recevra l’annonce de fermeture ?",
    steps: [
      "Rédigez un brouillon et sélectionnez le groupe concerné.",
      "Contrôlez les préférences avant le partage.",
      "Consultez les statuts observés en manuel ou via WhatsApp Business configuré.",
    ],
    rows: [
      ["Message", "Travaux à l’accueil"],
      ["Destinataires", "Membres ayant accepté"],
      ["Suivi manuel", "Ouverture demandée"],
    ],
  },
};
export default function FeatureStory({ slug }: { slug: string }) {
  const s = stories[slug];
  const f = features.find((x) => x[0] === slug)!;
  return (
    <section className="featureStory">
      <div>
        <p>{f[3]}</p>
        <h2>{s.question}</h2>
        <ol>
          {s.steps.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ol>
        <a className="btn dark" href="/creer">
          Sign Up
        </a>
      </div>
      {slug === "pointage" ? (
        <ScanDemo />
      ) : (
        <div className="featureSheet">
          <small>EXEMPLE · {f[1]}</small>
          {s.rows.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
