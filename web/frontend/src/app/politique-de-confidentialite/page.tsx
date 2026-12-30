import Link from "next/link";
import { Lien } from "@/components/design-system";
import { ExternalLink } from "lucide-react";
import { LegalEntete, LegalSommaire, LegalSectionTitle, InfoBox, Dl } from "@/components/legal/LegalNav";
import { LegalTableau } from "@/components/legal/LegalTableau";

export const metadata = {
  title: { absolute: "Politique de confidentialité, CaptenTDB" },
  description: "Politique de confidentialité de CaptenTDB, conforme au RGPD (Règlement UE 2016/679) et à la loi Informatique et Libertés.",
};

const TOC = [
  { id: "responsable", label: "Responsable du traitement" },
  { id: "donnees", label: "Données collectées" },
  { id: "finalites", label: "Finalités & bases légales" },
  { id: "sous-traitants", label: "Sous-traitants & transferts hors UE" },
  { id: "cookies", label: "Cookies & stockage local" },
  { id: "droits", label: "Vos droits RGPD" },
  { id: "securite", label: "Sécurité" },
  { id: "automatise", label: "Traitement automatisé (IA)" },
  { id: "mineurs", label: "Mineurs" },
  { id: "violations", label: "Violations de données" },
  { id: "modifications", label: "Mises à jour" },
];

export default function PolitiqueConfidentialitePage() {
  return (
    <>
      <LegalEntete
        current="/politique-de-confidentialite"
        titre={<>Politique de confidentialité</>}
        sous={<>Règlement (UE) 2016/679 du 27 avril 2016 (RGPD), Loi n°78-17 du 6 janvier 1978 modifiée</>}
        marques={[<>RGPD Art. 13-22</>, <>Loi Informatique & Libertés</>, <>Version 1.2</>, <>Janvier 2027</>]}
      />
      <div className="cap-legal page-legale">

      {/* TOC */}
      <LegalSommaire titre={<>Sommaire</>} toc={TOC} />

      <div className="space-y-5 text-sm leading-relaxed">

        {/* 1. Responsable */}
        <section id="responsable" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="1" id="responsable-title" title="Responsable du traitement" />
          <p className="text-muted-foreground">
            Au sens de l'article 4(7) du RGPD, le responsable du traitement des données à caractère personnel collectées via CaptenTDB est :
          </p>
          <Dl items={[
            { label: "Identité", value: "CaptenQwark (personne physique)" },
            { label: "Qualité", value: "Éditeur du site" },
            { label: "Pays", value: "France" },
            { label: "Contact RGPD", value: <span>« Écrire à l'équipe », en bas de la page d'accueil ou dans « Mon espace », une fois connecté à votre compte</span> },
          ]} />
          <InfoBox variant="info">
            <strong>DPO (Délégué à la Protection des Données) :</strong> La désignation d'un DPO n'est pas obligatoire pour un traitement de faible envergure. Aucun DPO n'est formellement désigné pour CaptenTDB. Le responsable du traitement assume directement les obligations du RGPD.
          </InfoBox>
        </section>

        {/* 2. Données collectées */}
        <section id="donnees" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="2" id="donnees-title" title="Données collectées" />
          <p className="text-muted-foreground">Nous collectons uniquement les données strictement nécessaires au fonctionnement du service :</p>

          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-white/5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-primary/20 text-primary text-xs flex items-center justify-center">A</span>
                Données d'identification (obligatoires à l'inscription)
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                <li>Adresse e-mail (identifiant unique, vérifiée par confirmation)</li>
                <li>Nom public. À l'inscription, le site le fabrique avec votre prénom et des chiffres. Les autres membres le voient dans la Communauté et, si vous participez, dans le classement du défi.</li>
                <li>Prénom ou pseudo, au choix. Aucun nom de famille n'est demandé.</li>
                <li>Mot de passe, stocké exclusivement sous forme hachée (bcrypt), jamais en clair</li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-white/5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-green-500/20 text-xs flex items-center justify-center" style={{ color: "var(--cap-up)" }}>B</span>
                Données générées par l'utilisation du service
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                <li>Historique des ordres et positions de paper trading (achats/ventes virtuels)</li>
                <li>Portefeuille virtuel (solde en argent fictif)</li>
                <li>Listes de favoris (symboles boursiers sauvegardés)</li>
                <li>Historique des conversations avec l'assistant IA</li>
                <li>Alertes de prix configurées</li>
                <li>Préférences et paramètres d'affichage</li>
                <li>Messages publiés dans la section Communauté</li>
                <li>Messages échangés dans les tickets de support</li>
                <li>Les avis reçus dans la cloche (positions, alertes, vérifications de Nord, stratégie, point du matin, journal, bilan, annonces, rappels, Communauté, réponses de l'équipe, compte)</li>
                <li>Votre profil : niveau, rythme, marchés suivis, ce qui vous amène et, si vous répondez, la somme que vous engagez, la perte que vous acceptez, vos disponibilités, votre réaction à une perte et les indicateurs que vous connaissez. Vos stratégies, vos notes, vos leçons et vos parties au jeu</li>
                <li>Les placements réels que vous choisissez de noter (actif, achat ou vente, quantité, prix, dates, courtier)</li>
                <li>La preuve de votre accord à l'inscription, vos missions, vos points et vos badges, vos « j'aime », vos signalements, vos participations au défi, le marché et l'heure de vos recherches dans le Scanner à critères et, s'il y en a une, la suspension du compte avec son motif</li>
                <li>Les dernières analyses que vous avez ouvertes, pour vous dire ce qui a changé depuis</li>
                <li>Les jours où vous venez et les parties du site que vous utilisez</li>
              </ul>
            </div>

            <div className="p-4 rounded-xl bg-white/5 space-y-2">
              <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-neon-purple/20 text-neon-purple text-xs flex items-center justify-center">C</span>
                Données techniques de connexion
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                <li>Date et heure de la dernière connexion et de la dernière visite</li>
                <li>Statut du compte (actif, vérifié)</li>
                <li>Les appareils où vous avez activé les notifications. Elles passent, chiffrées, par le service de votre navigateur (Google, Apple, Mozilla ou Microsoft)</li>
                <li>Données d'abonnement Premium, si vous en prenez un (identifiants Stripe, statut, dates, accord aux conditions de vente)</li>
              </ul>
            </div>
          </div>

          <InfoBox variant="success">
            CaptenTDB ne collecte pas votre adresse IP, votre navigateur ou votre localisation à des fins de profilage. Aucun outil extérieur de mesure ou de suivi n'est utilisé. Le site compte lui-même les jours où vous venez et les parties que vous utilisez (leçons, analyses, achats fictifs), sans noter le détail. Rien n'est transmis à un tiers.
          </InfoBox>
        </section>

        {/* 3. Finalités */}
        <section id="finalites" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="3" id="finalites-title" title="Finalités du traitement & bases légales" />
          <InfoBox variant="success">
            <strong className="text-foreground">Votre adresse e-mail ne sert qu'à votre compte.</strong> Nous vous écrivons seulement pour confirmer l'adresse à l'inscription, vous envoyer un lien si vous oubliez votre mot de passe, la confirmation d'un abonnement Premium et, si vous êtes abonné, l'annonce d'un changement de prix. Aucune newsletter, aucune prospection commerciale, aucune publicité : votre adresse n'est jamais vendue ni cédée. Elle passe par notre prestataire d'envoi (Brevo), qui la traite pour notre compte et pour ces seuls messages, et par Stripe si vous prenez le Premium.
          </InfoBox>
          <p className="text-muted-foreground">Conformément à l'article 6 du RGPD, chaque traitement repose sur une base légale identifiée :</p>
          <LegalTableau nom="Finalités, bases légales et durées" titres={["Finalité", "Base légale (Art. 6 RGPD)", "Durée de conservation"]} lignes={[
            ["Création et gestion du compte utilisateur", "Exécution du contrat (§1.b)", "Durée de vie du compte. Effacé de notre base dès que vous le supprimez."],
            ["Fourniture des fonctionnalités (paper trading, favoris, alertes)", "Exécution du contrat (§1.b)", "Durée de vie du compte. Messages de la Communauté : durée du compte. Un message supprimé n'est plus montré, mais il reste gardé jusqu'à la suppression du compte."],
            ["Historique des conversations IA", "Exécution du contrat (§1.b)", "90 jours glissants (purge automatique)"],
            ["Vérification de l'adresse e-mail", "Exécution du contrat (§1.b)", "Token : 24h, E-mail : durée du compte"],
            ["Gestion de l'abonnement Premium & facturation", "Exécution du contrat (§1.b)", "Dates et identifiants : durée du compte. Les factures restent chez Stripe."],
            ["Sécurité, détection des abus et de la fraude", "Intérêt légitime (§1.f)", "Durée du compte. Ensuite, le journal de l'équipe garde seulement le numéro du compte, la date, le geste et le motif."],
            ["Envoi de notifications de la plateforme", "Consentement ou intérêt légitime (§1.f)", "Avis : 90 jours. Appareils : jusqu'à ce que vous coupiez les notifications ou que vous vous déconnectiez. Vos choix d'avis : durée du compte."],
            ["Amélioration du service (jours de visite et parties utilisées, comptés par le site)", "Intérêt légitime (§1.f)", "Durée du compte"],
            ["Gestion des tickets de support utilisateur", "Exécution du contrat (§1.b)", "Durée du compte. Effacés avec lui, réponses comprises."],
            ["Notifications utilisateur (réponses tickets)", "Intérêt légitime (§1.f)", "90 jours, lus ou non. Vous pouvez les effacer avant."],
          ]} />
        </section>

        {/* 4. Sous-traitants & transferts */}
        <section id="sous-traitants" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="4" id="sous-traitants-title" title="Sous-traitants & transferts hors UE" />
          <p className="text-muted-foreground font-semibold text-foreground">Nous ne vendons, ne louons et ne cédons jamais vos données personnelles à des tiers à des fins commerciales.</p>
          <p className="text-muted-foreground">Vos données peuvent être transmises aux seuls sous-traitants techniques listés ci-dessous, dans le cadre strict de la fourniture du service :</p>

          <div className="space-y-3">
            {[
              {
                name: "Railway Corp.",
                role: "Hébergement serveurs & base de données",
                country: "États-Unis 🇺🇸",
                data: "Toutes les données utilisateur (stockées dans la base de données)",
                guarantee: "Standard Contractual Clauses (SCC/CCT) UE-USA, Data Processing Agreement",
              },
              {
                name: "Groq, Inc.",
                role: "Moteur IA de Nord, des questions posées sous une analyse et du mot du week-end, essayé en premier quand il est branché",
                country: "États-Unis 🇺🇸",
                data: "Votre question, vos derniers échanges et ce qui aide à répondre : l'analyse ou l'écran ouvert, votre niveau, vos positions fictives en cours, votre argent fictif arrondi, vos leçons lues et votre stratégie. Le site n'y ajoute ni prénom ni e-mail. Non conservé par Groq, selon sa politique.",
                semaine: "Le week-end, la page « Préparer la semaine » envoie aussi à ce fournisseur vos résultats et votre solde fictifs, vos positions ouvertes, le nom des actifs que vous suivez ou que vous avez notés comme placements réels, et votre horizon, pour écrire « Le mot du week-end ». Ni prénom ni e-mail. Ce texte est gardé par le site jusqu'à la suppression du compte.",
                guarantee: "Standard Contractual Clauses (SCC/CCT), Privacy Policy Groq",
              },
              {
                name: "Mistral AI SAS",
                role: "Moteur IA de Nord, des questions posées sous une analyse et du mot du week-end, quand Groq ne répond pas ou n'est pas branché",
                country: "France 🇫🇷",
                data: "Votre question, vos derniers échanges et ce qui aide à répondre : l'analyse ou l'écran ouvert, votre niveau, vos positions fictives en cours, votre argent fictif arrondi, vos leçons lues et votre stratégie. Le site n'y ajoute ni prénom ni e-mail.",
                semaine: "Le week-end, la page « Préparer la semaine » envoie aussi à ce fournisseur vos résultats et votre solde fictifs, vos positions ouvertes, le nom des actifs que vous suivez ou que vous avez notés comme placements réels, et votre horizon, pour écrire « Le mot du week-end ». Ni prénom ni e-mail. Ce texte est gardé par le site jusqu'à la suppression du compte.",
                guarantee: "Société de droit français, données traitées dans l'Union européenne, Mistral AI Privacy Policy",
              },
              {
                name: "Stripe, Inc.",
                role: "Traitement des paiements Premium",
                country: "États-Unis 🇺🇸",
                data: "E-mail, nom public et numéro de compte. Vos données bancaires vont directement chez Stripe, jamais chez CaptenTDB.",
                guarantee: "Certifié PCI-DSS Level 1, SCC UE-USA, Stripe Privacy Policy",
              },
              {
                name: "TradingView, Inc.",
                role: "Graphique de TradingView sur la page Analyse (onglet « Complet » ou « TradingView », selon la version affichée), seulement si vous choisissez de le charger",
                country: "États-Unis 🇺🇸",
                data: "Adresse IP, symbole consulté, unité de temps et adresse du site, transmis à TradingView au chargement de son graphique. Rien n'est transmis tant que vous n'avez pas cliqué sur « Charger le graphique TradingView » ; le graphique « Commenté » ne sort pas du site",
                guarantee: "Cadre isolé (sandbox), sans accès aux données du site ; chargement sur votre demande, retenu dans votre navigateur ; TradingView Privacy Policy",
              },
              {
                name: "Brevo (Sendinblue SAS)",
                role: "Envoi des e-mails du compte (confirmation de l'adresse, mot de passe oublié, confirmation d'un abonnement Premium)",
                country: "France 🇫🇷",
                data: "Adresse e-mail, prénom ou pseudo, et le contenu de ces seuls messages. Aucune liste de diffusion, aucune newsletter",
                guarantee: "Société de droit français, données hébergées dans l'Union européenne, accord de sous-traitance (DPA) Brevo",
              },
            ].map(({ name, role, country, data, semaine, guarantee }) => (
              <div key={name} className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{name}</span>
                  <span className="text-xs text-muted-foreground">{country}</span>
                </div>
                <p className="text-xs text-muted-foreground"><span className="text-foreground">Rôle :</span> {role}</p>
                <p className="text-xs text-muted-foreground"><span className="text-foreground">Données transmises :</span> {data}</p>
                {semaine && <p className="text-xs text-muted-foreground">{semaine}</p>}
                <p className="text-xs text-muted-foreground"><span className="text-foreground">Garantie RGPD :</span> {guarantee}</p>
              </div>
            ))}
            <div className="p-4 rounded-xl bg-white/5 border border-white/10">
              <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">Google, Apple, Mozilla ou Microsoft</span>, selon votre navigateur : envoi des notifications, si vous les activez. Le contenu est chiffré.</p>
            </div>
          </div>

          <InfoBox variant="info">
            <strong>Transferts hors UE (Art. 46 RGPD) :</strong> Railway, Groq, Stripe et TradingView sont établis aux États-Unis. Ces transferts sont encadrés par les Clauses Contractuelles Types (CCT) adoptées par la Commission européenne, conformément à l'article 46§2.c du RGPD.
          </InfoBox>
        </section>

        {/* 5. Cookies */}
        <section id="cookies" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="5" id="cookies-title" title="Cookies & stockage local" />
          <p className="text-muted-foreground">
            CaptenTDB dépose un seul cookie, celui qui garde votre session ouverte. La plupart de vos réglages sont gardés avec votre compte, pour les retrouver sur un autre appareil. Quelques-uns (animations, lecture confortable, félicitations) restent seulement dans ce navigateur. Une copie de ces réglages, et ce que vous avez déjà vu, restent dans le <strong className="text-foreground">stockage local</strong> de votre navigateur.
          </p>
          <LegalTableau nom="Cookie et stockage du navigateur" titres={["Nom / Clé", "Contenu", "Durée", "Nécessaire"]} lignes={[
            [
              "tdb_sess (cookie)",
              "Votre session de connexion. Illisible par les scripts de la page (httpOnly), jamais envoyé à un autre site (SameSite=Lax), seulement en HTTPS.",
              "1 heure, ou 30 jours avec « Rester connecté sur cet appareil ». Renouvelé tant que le site est ouvert.",
              "✓ Oui",
            ],
            [
              "tdb_token",
              "Token JWT d'authentification (signé, non chiffré)",
              "Jusqu'à déconnexion",
              "✓ Oui",
            ],
            [
              "tdb_settings et autres",
              "Une copie de votre identité (e-mail, prénom, nom public, numéro de compte), de votre profil et de vos réglages, ce que vous avez déjà vu et, en visite, vos essais",
              "Identité, profil et réglages du compte : jusqu'à la déconnexion. Le reste (choix propres à ce navigateur, écrans déjà vus, essais en visite) : jusqu'à ce que vous effaciez les données du site dans votre navigateur.",
              "✓ Oui",
            ],
          ]} />
          <InfoBox variant="success">
            Aucun cookie publicitaire, aucune mesure d'audience par un service extérieur, aucun traceur tiers (Google Analytics, Meta Pixel, Hotjar, etc.) : les polices sont servies par le site lui-même et le paiement se fait sur la page de Stripe. Le cookie de session et le stockage local servent uniquement à faire fonctionner le service que vous demandez ; ils sont exemptés de consentement (article 82 de la loi Informatique et Libertés, lignes directrices de la CNIL du 17 septembre 2020). C'est pourquoi le site n'affiche pas de bandeau cookies.
          </InfoBox>
        </section>

        {/* 6. Droits */}
        <section id="droits" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="6" id="droits-title" title="Vos droits sur vos données (RGPD Art. 15-22)" />
          <p className="text-muted-foreground">Conformément au chapitre III du RGPD, vous bénéficiez des droits suivants :</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { art: "Art. 15", right: "Droit d'accès", desc: "Obtenir confirmation que nous traitons vos données et en recevoir une copie complète." },
              { art: "Art. 16", right: "Droit de rectification", desc: "Corriger des données inexactes ou incomplètes vous concernant." },
              { art: "Art. 17", right: "Droit à l'effacement", desc: "Demander la suppression de vos données (« droit à l'oubli »). Disponible directement dans « Mon espace » : ouvrez « Compte », puis la ligne « Mot de passe et données », puis « Supprimer mon compte »." },
              { art: "Art. 18", right: "Droit à la limitation", desc: "Suspendre le traitement de vos données dans certains cas (contestation, opposition en cours, etc.)." },
              { art: "Art. 20", right: "Droit à la portabilité", desc: "Recevoir vos données dans un format structuré, couramment utilisé et lisible par machine." },
              { art: "Art. 21", right: "Droit d'opposition", desc: "Vous opposer à un traitement fondé sur l'intérêt légitime ou à tout moment pour le marketing." },
            ].map(({ art, right, desc }) => (
              <div key={art} className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center gap-2 mb-1">
                  <span className="px-1.5 py-0.5 rounded bg-primary/20 text-primary text-xs font-mono">{art}</span>
                  <span className="font-semibold text-foreground text-sm">{right}</span>
                </div>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
            <p className="font-semibold text-foreground text-sm">Comment exercer vos droits ?</p>
            <p className="text-muted-foreground text-xs">
              Envoyez votre demande avec « Écrire à l'équipe », en bas de la page d'accueil ou dans « Mon espace », une fois connecté à votre compte. Précisez le droit exercé. Votre message part de votre compte : aucune pièce n'est à joindre. Nous vous répondrons dans un délai maximum de <strong className="text-foreground">30 jours</strong> (délai extensible à 90 jours pour les demandes complexes, avec notification motivée).
            </p>
          </div>

          <InfoBox variant="warning">
            <strong>Droit de réclamation auprès de la CNIL :</strong> Si vous estimez que le traitement de vos données ne respecte pas le RGPD, vous avez le droit d'introduire une réclamation auprès de la Commission Nationale de l'Informatique et des Libertés (CNIL), <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1">cnil.fr <ExternalLink className="w-3 h-3" /></a>, ou de toute autre autorité de contrôle européenne compétente (Art. 77 RGPD).
          </InfoBox>
        </section>

        {/* 7. Sécurité */}
        <section id="securite" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="7" id="securite-title" title="Sécurité des données" />
          <p className="text-muted-foreground">
            Nous mettons en œuvre les mesures techniques et organisationnelles suivantes pour protéger vos données personnelles contre tout accès non autorisé, perte, altération ou divulgation (Art. 32 RGPD) :
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: "Chiffrement des mots de passe", desc: "Algorithme bcrypt avec salt, les mots de passe ne sont jamais stockés en clair et sont non réversibles." },
              { title: "Chiffrement des communications", desc: "Toutes les communications entre votre navigateur et nos serveurs sont chiffrées via HTTPS/TLS 1.3." },
              { title: "Authentification par JWT", desc: "Jetons signés, à durée de vie limitée, effacés de l'appareil à la déconnexion et annulés partout quand vous changez de mot de passe." },
              { title: "Accès restreint", desc: "Accès à la base de données limité au serveur applicatif uniquement (pas d'exposition directe)." },
            ].map(({ title, desc }) => (
              <div key={title} className="p-3 rounded-xl bg-white/5 border border-white/10">
                <p className="font-semibold text-foreground text-sm mb-1">🔒 {title}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Traitement automatisé */}
        <section id="automatise" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="8" id="automatise-title" title="Traitement automatisé & assistant IA" />
          <p className="text-muted-foreground">
            L'IA de CaptenTDB utilise Groq, puis Mistral quand Groq ne répond pas ou n'est pas branché (article 4). Ce traitement est soumis aux dispositions de l'article 22 du RGPD relatif aux décisions automatisées.
          </p>
          <InfoBox variant="info">
            <strong>Art. 22 RGPD, Décisions automatisées :</strong> L'assistant IA de CaptenTDB est un outil éducatif et conversationnel. Il ne produit aucune décision automatisée ayant un effet juridique ou significatif sur vous (aucune note donnée aux personnes, pas d'évaluation de solvabilité, pas de décision d'accès au service). Il génère des réponses textuelles à but informatif uniquement. L'article 22 dans son sens restrictif ne s'applique donc pas.
          </InfoBox>
          <p className="text-muted-foreground">
            Vos questions, et les informations citées à l'article 4, sont transmises au fournisseur sollicité pour traitement. Quand il s'agit de Groq, il déclare ne pas utiliser les données de l'API pour entraîner ses modèles, selon sa politique de confidentialité. Les garanties sont celles de l'article 4.
          </p>
        </section>

        {/* 9. Mineurs */}
        <section id="mineurs" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="9" id="mineurs-title" title="Personnes mineures" />
          <p className="text-muted-foreground">
            La création d'un compte CaptenTDB est strictement réservée aux personnes physiques âgées d'au moins <strong className="text-foreground">18 ans</strong>, en raison de la nature financière du contenu éducatif proposé. Cette limite d'âge est confirmée lors de l'inscription.
          </p>
          <p className="text-muted-foreground">
            Nous ne collectons pas sciemment de données personnelles concernant des mineurs. Si votre enfant mineur a créé un compte, supprimez ce compte depuis « Mon espace », ou écrivez-nous depuis ce compte avec « Écrire à l'équipe » : nous le supprimerons avec ses données.
          </p>
        </section>

        {/* 10. Violations */}
        <section id="violations" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="10" id="violations-title" title="Violations de données personnelles" />
          <p className="text-muted-foreground">
            En cas de violation de données personnelles susceptible d'engendrer un risque pour vos droits et libertés, nous nous engageons à :
          </p>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            <li>Notifier la CNIL dans un délai de <strong className="text-foreground">72 heures</strong> après en avoir pris connaissance (Art. 33 RGPD)</li>
            <li>Vous en informer dans les meilleurs délais si la violation est susceptible d'engendrer un risque élevé pour vos droits (Art. 34 RGPD)</li>
            <li>Documenter l'incident et les mesures correctives prises</li>
          </ul>
        </section>

        {/* 11. Modifications */}
        <section id="modifications" className="glass-card p-6 space-y-4 scroll-mt-6">
          <LegalSectionTitle num="11" id="modifications-title" title="Mises à jour de la politique" />
          <p className="text-muted-foreground">
            La présente politique peut être modifiée pour refléter des évolutions légales, réglementaires ou techniques. En cas de modification substantielle affectant vos droits, vous en serez informé via une notification sur la plateforme au moins 15 jours avant l'entrée en vigueur des nouvelles dispositions.
          </p>
          <p className="text-muted-foreground">
            La date de dernière mise à jour figure en haut de cette page. L'utilisation continue du service après notification vaut acceptation des nouvelles dispositions.
          </p>
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-white/10">
            <span>Version 1.2, Dernière mise à jour : janvier 2027</span>
            <a href="#" className="hover:text-primary transition-colors">↑ Haut de page</a>
          </div>
        </section>

      </div>

      {/* Footer navigation */}
      <div className="flex flex-wrap gap-4 justify-center text-xs text-muted-foreground pt-4 border-t border-white/10">
        <Link href="/mentions-legales" className="hover:text-primary hover:underline">Mentions légales</Link>
        <span>·</span>
        <Link href="/cgu" className="hover:text-primary hover:underline">Conditions générales d'utilisation</Link>
        <span>·</span>
        <Lien href="/">Retour à l'accueil</Lien>
      </div>
      </div>
    </>
  );
}
