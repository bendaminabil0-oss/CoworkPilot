import "@fontsource-variable/outfit/wght.css";
import { WordmarkMotion } from "../wordmark-motion";
import { Preview } from "../trends";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowUp,
  ScanLine,
  CalendarDays,
  Wallet,
  Contact,
  MessageCircle,
  Check,
  ChevronDown,
  Command,
  Layers3,
} from "lucide-react";
import { features } from "../../lib/content";
import FeatureStory from "../feature-story";
import { FeatureTour } from "../feature-tour";
import { ScanDemo, Offers } from "../showcase";
import Client from "../ui";
import Auth, { Password } from "../auth";
import { AccessScreen } from "../access-screen";
import { PublicAdmission } from "../controls";
import { notFound, redirect } from "next/navigation";
const icons = [
  Contact,
  ScanLine,
  CalendarDays,
  Wallet,
  MessageCircle,
  Layers3,
  Command,
  ScanLine,
];
function Brand({ large = false }: { large?: boolean }) {
  return (
    <a
      className={large ? "brand landingWordmark mo-lt__type" : "brand"}
      href={large ? "#haut-de-page" : "/"}
      aria-label="Cowork Pilot · Accueil"
    >
      <i aria-hidden="true">
        <span className="pilotMark">P</span>
      </i>
      Cowork<span>Pilot</span>
    </a>
  );
}
function Header({ landing = false }: { landing?: boolean }) {
  const links = [
    {
      href: landing ? "#fonctionnalites" : "/fonctionnalites",
      label: "Fonctionnalités",
    },
    ...(landing ? [{ href: "#carte-membre", label: "Carte membre" }] : []),
    { href: "/tarifs", label: "Tarifs" },
    { href: "/#faq", label: "FAQ" },
  ];
  return (
    <header
      id={landing ? "haut-de-page" : undefined}
      className={landing ? "landingNav" : undefined}
    >
      <Brand />
      <nav aria-label="Navigation principale">
        {links.map(({ href, label }) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>
      <details className="mobileMenu">
        <summary>Menu</summary>
        <div>
          {links.map(({ href, label }) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
          <a href="/connexion">Connexion</a>
        </div>
      </details>
      <div className="navright">
        <a href="/connexion">Connexion</a>
        <a className="btn dark" href="/creer">
          S’inscrire <ArrowUpRight size={15} />
        </a>
      </div>
    </header>
  );
}
function Cards() {
  return (
    <div className="cards">
      {features.map(([slug, name, title, desc], i) => {
        let Icon = icons[i];
        return (
          <a className="feature" href={"/fonctionnalites/" + slug} key={slug}>
            <Icon />
            <h3>{name}</h3>
            <p>{desc}</p>
            <ArrowUpRight size={18} />
          </a>
        );
      })}
    </div>
  );
}
const landingGallery = [
  {
    href: "/fonctionnalites/pointage",
    image: "/studio.jpg",
    title: "Accueil et accès",
  },
  {
    href: "/fonctionnalites/salles",
    image: "/coworking.jpg",
    title: "Réservations de salles",
  },
  { href: "#apercu", image: "/dashboard-apercu.png", title: "Tableau de bord" },
];

const landingFaq = [
  [
    "Faut-il acheter un scanner ?",
    "La caméra d’un téléphone suffit. Un scanner USB 2D peut aussi se connecter au poste de réception.",
  ],
  [
    "Le membre doit-il installer une application ?",
    "Sa carte s’ouvre depuis un lien personnel et se télécharge au format PNG.",
  ],
  [
    "Le QR change-t-il après un renouvellement ?",
    "Le membre garde la même carte et le même QR quand son carnet est renouvelé.",
  ],
  [
    "Peut-on enregistrer un acompte pour une salle ?",
    "Vous pouvez vérifier les disponibilités, confirmer le créneau et enregistrer l’acompte dans la même opération.",
  ],
  [
    "Qui peut consulter les recettes ?",
    "Les opérations sont rattachées au coworking et accessibles selon le rôle attribué à chaque employé.",
  ],
  [
    "Peut-on travailler depuis un téléphone ?",
    "Sur iOS et Android, la réception peut scanner une carte, consulter la fiche du membre et enregistrer un règlement.",
  ],
];

function Home() {
  return (
    <div className="landingPage">
      <a className="landingSkip" href="#contenu">
        Aller au contenu
      </a>
      <Header landing />
      <main className="landingMain" id="contenu">
        <section
          data-enter=""
          className="landingHero"
          aria-labelledby="landing-title"
        >
          <h1 id="landing-title">
            Pilotez votre coworking, <span>de l’entrée à la caisse.</span>
          </h1>
          <p>
            Gérez les accès, les réservations et les paiements de vos membres
            avec Cowork Pilot.
          </p>
          <div className="landingActions">
            <a className="btn landingAction" href="/creer">
              Demander mon essai de 7 jours{" "}
              <ArrowRight size={17} aria-hidden="true" />
            </a>
            <a className="btn landingOutline" href="#fonctionnalites">
              <Layers3 size={18} aria-hidden="true" /> Explorer les écrans
            </a>
          </div>
          <div id="carte-membre" className="landingScene">
            <img
              className="parallax-image"
              src="/coworking.jpg"
              width={1800}
              height={1202}
              alt=""
              fetchPriority="high"
            />
            <video
              className="landingVideo"
              aria-label="Cowork Pilot en une minute, en darija"
              controls
              playsInline
              preload="none"
              poster="/pilot-poster.jpg"
              src="/pilot-demo.mp4"
            >
              <track kind="subtitles" src="/pilot.vtt" srcLang="ar-MA" label="الدارجة المغربية" />
            </video>
            <ScanDemo />
          </div>
        </section>
        <section className="landingJourney landingSplit">
          <div>
            <h2>Une carte pour chaque membre.</h2>
            <p>
              Au premier scan, vous voyez combien de jours il reste à Sara. Si
              vous scannez sa carte deux fois dans la journée, son carnet garde
              le bon solde.
            </p>
            <a className="btn landingOutline" href="#carte-membre">
              Simuler un passage <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <ol>
            <li>
              <strong>Inscription à l’accueil</strong>
              <p>Sara scanne l’affiche et renseigne ses coordonnées.</p>
            </li>
            <li>
              <strong>Validation de la demande</strong>
              <p>La réception vérifie son numéro et confirme sa fiche.</p>
            </li>
            <li>
              <strong>Carte prête à utiliser</strong>
              <p>Sara présente son QR sur son téléphone à chaque visite.</p>
            </li>
          </ol>
        </section>

        <FeatureTour />

        <section className="landingGallery" aria-labelledby="landing-gallery">
          <h2 id="landing-gallery">Découvrez Cowork Pilot en situation.</h2>
          <div className="landingGalleryGrid">
            {landingGallery.map(({ href, image, title }) => (
              <a key={href} href={href}>
                <img src={image} alt="" loading="lazy" />
                <span>
                  {title} <ArrowUpRight size={20} aria-hidden="true" />
                </span>
              </a>
            ))}
          </div>
        </section>

        <section
          className="landingPlans landingPanel"
          aria-labelledby="landing-offers"
        >
          <h2 id="landing-offers">Votre essai de 7 jours</h2>
          <p>
            Envoyez votre demande. Les 7 jours commencent dès que notre équipe
            valide votre espace.
          </p>
          <div className="landingPlanGrid">
            <article className="landingPlanCard">
              <h3>Gestion de votre coworking</h3>
              <ul>
                <li>
                  <Check size={17} aria-hidden="true" /> Admissions, cartes et
                  carnets
                </li>
                <li>
                  <Check size={17} aria-hidden="true" /> Planning des salles et
                  acomptes
                </li>
                <li>
                  <Check size={17} aria-hidden="true" /> Caisse, charges et
                  indicateurs
                </li>
              </ul>
              <Offers />
            </article>
            <article className="landingPlanCard">
              <h3>La réception dans votre poche</h3>
              <p>Retrouvez les outils de réception sur iOS et Android.</p>
              <ul>
                <li>
                  <Check size={17} aria-hidden="true" /> Valider une arrivée
                  avec la caméra
                </li>
                <li>
                  <Check size={17} aria-hidden="true" /> Consulter une fiche
                  membre
                </li>
                <li>
                  <Check size={17} aria-hidden="true" /> Enregistrer un
                  règlement
                </li>
              </ul>
              <a className="btn" href="/fonctionnalites/mobile">
                Voir l’application mobile{" "}
                <ArrowRight size={17} aria-hidden="true" />
              </a>
            </article>
          </div>
        </section>

        <section
          id="faq"
          className="landingFaq landingPanel"
          aria-labelledby="landing-faq"
        >
          <h2 id="landing-faq">Questions fréquentes</h2>
          <div className="landingFaqGrid">
            {landingFaq.map(([question, answer]) => (
              <details key={question} name="landing-faq">
                <summary>
                  {question}
                  <ChevronDown size={19} aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section id="apercu" className="landingPreview landingSplit">
          <div>
            <h2>Suivez les finances de votre espace.</h2>
            <p>
              Retrouvez les encaissements, les charges payées et le montant à
              relancer. Chaque indicateur ouvre le détail des opérations.
            </p>
            <a className="btn landingOutline" href="/fonctionnalites/finances">
              Explorer les finances{" "}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </div>
          <Preview />
        </section>
      </main>
      <footer className="landingFooter">
        <div className="landingFooterLinks">
          <div className="landingFooterIntro">
            <p>
              Admissions, accès, salles et finances pour les coworkings du
              Maroc.
            </p>
            <a href="#carte-membre">
              Essayer la carte membre
              <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </div>
          <nav aria-label="Navigation du pied de page">
            <div>
              <h2>Découvrir</h2>
              <a href="/fonctionnalites">Fonctionnalités</a>
              <a href="/tarifs">Tarifs</a>
              <a href="/fonctionnalites/mobile">Application mobile</a>
            </div>
            <div>
              <h2>À propos</h2>
              <a href="#faq">Questions fréquentes</a>
              <a href="/confidentialite">Confidentialité</a>
              <a href="/mentions-legales">Mentions légales</a>
            </div>
            <div>
              <h2>Mon espace</h2>
              <a href="/connexion">Connexion</a>
              <a href="/creer">Créer mon espace</a>
            </div>
          </nav>
        </div>
        <WordmarkMotion>
          <Brand large />
        </WordmarkMotion>
        <div className="landingFooterEnd">
          <small>© {new Date().getFullYear()} Cowork Pilot</small>
          <a href="#haut-de-page">
            Retour en haut <ArrowUp size={16} aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  let path = (await params).path || [],
    [page, sub] = path;
  if (!page) return <Home />;
  if (["connexion", "creer", "demo", "invitation"].includes(page)) {
    if (page === "invitation" && !sub) notFound();
    return (
      <AccessScreen>
        <Auth
          signup={page !== "connexion"}
          invitation={page === "invitation" ? sub : undefined}
        />
      </AccessScreen>
    );
  }
  if (page === "mot-de-passe")
    return (
      <AccessScreen>
        <section className="accessForm">
          <h1>Choisir un mot de passe</h1>
          <p className="accessDescription">
            Renseignez le nouveau mot de passe de votre compte.
          </p>
          <Password />
          <a className="accessLink" href="/app">
            Ouvrir le tableau de bord
          </a>
        </section>
      </AccessScreen>
    );
  if (page === "i") {
    if (!sub) notFound();
    return (
      <AccessScreen admission>
        <PublicAdmission slug={sub} />
      </AccessScreen>
    );
  }
  if (page === "admin" && process.env.ADMIN_APP_URL)
    redirect(process.env.ADMIN_APP_URL);
  let f = features.find((x) => x[0] === sub);
  return (
    <>
      {page === "admin" ? (
        <header className="appbar">
          <Brand />
          <span>Administration plateforme</span>
        </header>
      ) : (
        page !== "app" && <Header />
      )}
      {page === "fonctionnalites" ? (
        <main className="content">
          <a href="/">Accueil</a>
          <h1>{sub ? f?.[2] || notFound() : "Les outils du coworking"}</h1>
          {f ? <FeatureStory slug={sub} /> : <Cards />}
        </main>
      ) : ["confidentialite", "mentions-legales"].includes(page) ? (
        <main className="content">
          <h1>
            {page === "confidentialite"
              ? "Confidentialité"
              : "Informations légales"}
          </h1>
          <p>
            Les demandes commerciales sont traitées par la plateforme. Les
            admissions sont transmises à l’équipe du coworking indiqué sur le
            formulaire. Pour toute demande concernant votre dossier, contactez
            cet établissement.
          </p>
          <p>
            Version de démonstration. Les coordonnées de l’éditeur et les
            conditions commerciales seront précisées avant publication.
          </p>
        </main>
      ) : ["tarifs", "app", "admin", "carte"].includes(page) ? (
        <Client page={page} slug={sub} />
      ) : (
        notFound()
      )}
      {page !== "app" && (
        <div className="foot">
          <Brand />
          <div>
            <a href="/#faq">FAQ</a>
            <a href="/tarifs">Tarifs</a>
            <a href="/fonctionnalites">Fonctionnalités</a>
            <a href="/confidentialite">Confidentialité</a>
            <a href="/mentions-legales">Mentions légales</a>
          </div>
        </div>
      )}
    </>
  );
}
