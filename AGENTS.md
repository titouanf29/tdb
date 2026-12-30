# Capten : CaptenTDB, CaptenBOT, CaptenStudio

Ce fichier décrit le projet à un agent de code (Codex, Claude Code ou autre).
Il dit ce qu'est le produit, comment le dépôt est organisé, comment le faire
tourner, et les règles à respecter avant de toucher au code. Lisez-le en
entier avant la première modification.

Langue de travail : le français, en vouvoyant l'utilisateur. Le code est
commenté en français (le code plus ancien l'est parfois en anglais : on ne le
retraduit pas, on écrit en français ce qu'on ajoute).

---

## 1. Le produit

**Capten** est une famille de trois marques, créées par une seule personne qui
monte une micro-entreprise pour les exploiter.

| Marque | Ce que c'est | Où est le code |
|---|---|---|
| **CaptenTDB** | Le site captentdb.fr : une école de trading en argent fictif, en français. On y apprend en 37 leçons, on y suit de vrais actifs, on s'entraîne avec 10 000 € fictifs, on y crée et on y teste sa stratégie sur le passé. Un abonnement Premium est prévu (code prêt, ouverture sous contrôle). | `web/` de ce dépôt |
| **CaptenBOT** | Le bot Telegram d'origine (« TDB »), trading virtuel et analyse IA, qui a précédé le site. Il tourne à part et partage la base `trading_bot.db` en développement. | Racine de ce dépôt : `tdb.py`, `modules/`, `services/`, `ai/`, `config.py` |
| **CaptenStudio** | La production de contenus : les vidéos TikTok qui reprennent les leçons du site, leur programmation et leur publication. C'est un dépôt séparé (« JarvisPC »), sur un VPS. Il parle au site par un pont authentifié (`/api/pont`). | Autre dépôt ; côté site : `web/backend/api/routes/pont_tiktok.py` |

Le site est public et vise d'abord des débutants. Il ne donne **jamais de
conseil en investissement** : il dit ce que lit un moteur d'analyse, et ce qui
s'est passé en vrai sur des cas comparables. Tout ce qui s'achète est en argent
fictif. Il n'envoie aucun e-mail marketing : seulement des e-mails de compte
(confirmation d'adresse, mot de passe oublié, confirmation d'un abonnement
Premium, annonce d'un changement de prix aux abonnés). Ces deux engagements
sont écrits dans les pages légales et ne se négocient pas.

**Nord** est le personnage du site : une petite boussole vivante, au foulard,
qui parle à la première personne, vouvoie, explique, et ne recommande jamais.
Il accueille, fait visiter, commente un graphique, lit la presse, répond aux
questions. Dans le code, l'ancien guide s'appelait Nimbo : des noms techniques
en gardent la trace (route `/api/nimbo/suivi`, clé JSON `nimbo`, adresse
`/nimbo`, condition `score_nimbo`…). **On ne les renomme pas**, des données
enregistrées en dépendent ; on ne les affiche plus.

**Trois profils, un seul réglage** (`niveau` : 0, 1, 2). Celui qui débute voit
l'essentiel, en mots simples. Celui qui a les bases voit plus de choses et les
premiers mots du métier. Celui qui trade déjà a un affichage brut : tableaux,
chiffres, sans Nord qui le tienne par la main. Tout nouvel écran se pense, et
se vérifie, dans les trois.

---

## 2. Le dépôt

```
tdb/
├── tdb.py, modules/, services/, ai/, config.py, backuptdb.py   ← CaptenBOT (Telegram). NE PAS TOUCHER.
├── trading_bot.db          ← base SQLite de développement, partagée. NE JAMAIS COMMITTER ses changements.
├── web/
│   ├── backend/            ← API FastAPI (Python 3.11)
│   │   ├── main.py         ← point d'entrée (lifespan, middlewares, routeurs, boucles de fond)
│   │   ├── api/
│   │   │   ├── database.py     ← SQLite en dev, PostgreSQL en prod (asyncpg), traduction des « ? » en « $n »
│   │   │   ├── email_service.py, legal.py, limite.py, temps.py (heure de Paris), websocket.py
│   │   │   ├── routes/         ← une route par sujet ; les fichiers `_xxx.py` sont le moteur d'analyse et les cours
│   │   │   └── services/       ← dossier d'un actif, tableau des marchés, notifications, veilles, bilan, usages…
│   │   ├── tests/          ← pytest (environ 1 270 tests), tournent sous SQLite et sous PostgreSQL
│   │   └── Dockerfile      ← `uvicorn main:app --host 0.0.0.0 --port 8000`
│   ├── frontend/           ← Next.js 15.5 (App Router), React 19, TypeScript, Tailwind 3
│   │   ├── src/facade/     ← LA FAÇADE : la présentation, l'inscription et l'espace. JavaScript simple, sans React (voir `web/docs/facade.md`)
│   │   │   ├── espace/     ← un fichier par écran ou par sujet ; `donnees/` parle au serveur
│   │   │   └── espace-*.css, style.css, page.html, img/
│   │   ├── src/app/        ← les pages React : leçons et actifs publics, réglages, communauté, analyse complète, portefeuille, `admin`, pages légales…
│   │   ├── src/components/ ← `design-system/` (Panel, Button, Text, Nord…), `app/` (le cadre), `cours/`, `admin/`, `analysis/`…
│   │   ├── src/lib/        ← `api.ts` (client de l'API, GITIGNORÉ : `git add -f`), `cours/` (les 37 leçons), `seances.ts`, `typo.ts`…
│   │   ├── src/styles/     ← `capten.css` (couleurs et composants), `cadre.css`, `nord.css`
│   │   ├── scripts/        ← `facade.mjs` (fabrique la façade), `prix.py` (les prix du jeu), `logo.mjs`, `partage.mjs`
│   │   ├── essais/         ← les essais de la façade dans un navigateur : `node essais/tous.mjs`
│   │   ├── atelier3d/      ← les objets 3D et de quoi les refaire (Blender)
│   │   └── Dockerfile      ← build `standalone`, `node server.js`
│   └── docs/
│       ├── identite.md     ← LA CHARTE. À lire avant de toucher à un écran.
│       ├── facade.md       ← comment la façade est faite, bâtie et essayée
│       ├── mise-en-ligne.md ← ce qu'il faut régler et vérifier avant d'ouvrir une version
│       ├── evenements.md   ← les faits du jeu « Remonter le temps » et leurs sources
│       └── ouvrir-le-premium.md ← la liste de contrôle du jour J du Premium
├── CLAUDE.md               ← consignes pour Claude Code (graphify, charte) ; AGENTS.md les reprend pour Codex
└── docs/, tests/, scripts/ ← documentation et tests du bot
```

Le moteur d'analyse (`web/backend/api/routes/_scoring.py`, `_risque.py`,
`_structure.py`, `_calibrage.py`, `_rejeu.py`…) calcule pour un actif un
score sur 100, une tendance, un plan (stop, objectif) et décide s'il y a
quelque chose à regarder. Ses seuils sont **mesurés** (rejeu sur 40 actifs) et
les commentaires citent les mesures : on ne change pas un seuil sans mesurer.

---

## 3. Faire tourner le projet

Prérequis : Python 3.11, Node 20, et pour le site public un accès réseau
(les cours viennent de Yahoo Finance via `yfinance`).

```bash
# Backend (depuis web/backend)
pip install -r requirements.txt
python -m uvicorn main:app --port 8000          # SQLite ../../trading_bot.db par défaut
python -m pytest -q                              # les tests, sous SQLite
DATABASE_URL=postgresql://user:pass@127.0.0.1:5432/tdb python -m pytest -q   # les mêmes, sous PostgreSQL

# Frontend (depuis web/frontend)
npm install
npm run dev                                      # http://localhost:3000, l'API via le proxy du middleware
node scripts/facade.mjs --veille                 # à côté : refait la façade à chaque modification de src/facade
npx tsc --noEmit -p .                            # contrôle des types (à passer avant tout commit)
npm run build && npx next start -p 3000          # comme en production

# Les essais de la façade, dans un navigateur (depuis web/frontend)
python3 scripts/prix.py                          # une fois : les prix du jeu (non versionnés), pour la page seule
node scripts/facade.mjs --seule seule            # la façade en page seule, avec un compte d'exemple
node essais/tous.mjs                             # tous les essais ; « node essais/tous.mjs "presse.js" » pour un sujet
```

Le frontend parle à l'API par des URL relatives (`/api/...`) que le middleware
Next (`src/middleware.ts`) relaie vers `BACKEND_URL` (défaut
`http://localhost:8000`). Les pages rendues côté serveur lisent
`BACKEND_URL` ou `NEXT_PUBLIC_API_URL`.

Un lancement local avec `python main.py` écoute sur 127.0.0.1 ; la production
démarre par le Dockerfile.

### Variables d'environnement

Les noms sont dans `web/backend/.env.example` et `web/frontend/.env.example`.
Les valeurs vivent dans Railway, jamais dans le dépôt ni dans une
conversation. Les principales : `JWT_SECRET`, `DATABASE_URL` (PostgreSQL),
`FRONTEND_URL` (`https://captentdb.fr`, première adresse d'une liste CORS),
`API_PUBLIC_URL`, `STRIPE_*`, `GROQ_API_KEY` ou `MISTRAL_API_KEY` (un seul
fournisseur d'IA), `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUJET`
(notifications push), `ADMIN_EMAILS`, `EDITEUR_*` (mentions légales),
`PONT_TIKTOK_CLE` (clé partagée avec CaptenStudio), `BREVO_API_KEY` ou SMTP
pour les e-mails. Sans fournisseur d'e-mail configuré, les comptes sont
vérifiés d'office (développement).

### Production

Railway, trois services : `web/backend` (Docker), `web/frontend` (Docker) et
PostgreSQL. Le domaine est captentdb.fr. Une pull request vers `main`
déclenche l'analyse SonarCloud (quality gate : notes A exigées sur le nouveau
code en sécurité, fiabilité et maintenabilité) ; la fusion déclenche le
déploiement. Un envoi sur `claude/add-portfolio-ai-chat-3av2X` met lui aussi le
site en ligne, sans pull request : ne rien y pousser sans l'accord du propriétaire.

---

## 4. Les règles avant de toucher au code

1. **Ne jamais modifier le bot** : `tdb.py`, `backuptdb.py`, `config.py` à la
   racine, `modules/`, `services/` à la racine, `ai/`. Tout le travail se fait
   dans `web/`.
2. **Ne jamais committer `trading_bot.db`** ni `web/frontend/next-env.d.ts`.
   Avant chaque commit : `git checkout -- trading_bot.db web/frontend/next-env.d.ts`.
   Les serveurs locaux et les tests écrivent dans cette base.
3. **`web/frontend/src/lib/api.ts` est gitignoré** : il se commit avec
   `git add -f web/frontend/src/lib/api.ts`.
4. **PostgreSQL d'abord.** La production est sous PostgreSQL ; SQLite ne sert
   qu'en développement. Donc : jamais `AUTOINCREMENT` en dur (utiliser
   `"SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"`),
   jamais `datetime('now')` ni une autre fonction propre à SQLite dans une
   requête, toutes les colonnes sélectionnées dans un `GROUP BY`, et un `?`
   dans un texte entre apostrophes ne compte pas comme paramètre. Faire tourner
   les tests sous les deux bases quand une requête change.
5. **Lire `web/docs/identite.md` avant de toucher à un écran.** En résumé :
   la page prend la couleur du monde de la personne, une feuille ivoire porte
   le contenu, Nord se tient à son bord ; Red Hat Display pour les titres, Red
   Hat Text ailleurs, jamais sous 15 px, sans italique ; vert et rouge
   seulement pour une hausse ou une baisse ; cibles de 44 px au moins,
   contraste 4,5:1 ; aucun emoji dans l'interface.
6. **Le français du site** : vouvoiement, phrases courtes, pas de tiret
   cadratin (virgule, deux-points ou point), nombres à la française
   (`10 000 €`, `1,42 %`, vrai signe moins `−`). L'aide `_fr.py` /
   `nombre_fr()` côté serveur, `toLocaleString("fr-FR")` côté client.
7. **Jamais de conseil, jamais de newsletter, jamais de traceur tiers.** Le
   site n'a ni analytics ni bandeau cookies parce qu'il n'en a pas besoin : ne
   pas ajouter de script tiers. Tout chargement depuis un tiers (TradingView)
   se fait sur demande explicite de la personne, et figure dans la politique
   de confidentialité.
8. **Secrets** : ne jamais demander une clé ou un mot de passe dans la
   conversation, ne jamais en générer un ; dire à l'utilisateur de la poser
   dans Railway.
9. **Vérifier avant de livrer** : `npx tsc --noEmit`, `python -m pytest -q`,
   et un passage dans un navigateur (Playwright est disponible) sur
   téléphone (390 px) et sur ordinateur. Les écrans principaux passent
   axe-core sans erreur : ne pas régresser.
10. **Commits** : un message clair en anglais ou en français, sans
    identifiant de modèle ; chaque groupe vérifié est poussé sur la branche de
    travail. Les pull requests décrivent ce qui change pour l'utilisateur.

---

## 5. Ce que le site sait faire (pour se repérer)

- **La présentation** (`/`), **la connexion** et **l'inscription guidée**
  (`/login`, `/register`), **la visite** sans compte (`/visite`).
- **L'espace** (`/espace`) : l'accueil et ses blocs, les marchés et leurs 793
  actifs, la page d'un actif (prix, bougies, analyse, presse, agenda, achat et
  vente en argent fictif), Nord, les leçons, les stratégies (les créer avec
  Nord, en une phrase ou à la main, les rejouer sur le passé, les surveiller),
  le jeu « Remonter le temps », la presse du matin, la séance rejouée, les
  messages avec l'équipe, « Mon espace ».
- **Les pages React** : réglages, missions, glossaire, analyse complète,
  recherche d'idées, agenda macro, ordre avancé, portefeuille, journal, bilan
  de la semaine, positions réelles, communauté, Premium.
- **Pages publiques, rendues côté serveur pour Google** : la présentation, les
  leçons (`/lecon/[numero]`, `/cours`), les analyses du jour de 31 actifs
  (`/actif/[slug]`, `/actifs`), les pages légales. `robots.ts`, `sitemap.ts`,
  images de partage par page, JSON-LD.
- **Notifications** : une passerelle unique `services/notifications.notifier`
  (catégories, heures calmes, dédoublonnage, push VAPID), des boucles de fond
  dans le `lifespan` de `main.py` (alertes de prix et stops toutes les 3 min,
  stratégies toutes les 2 h, bilan du vendredi 22 h 30 Paris, note du jour,
  défi, macro).
- **Administration** (`/admin`) : vue d'ensemble, comptes (dernière connexion,
  suspension, conversation), messages, rétention (par semaine d'arrivée), usages
  (ce que font les gens, en nombres seulement), exploitation (erreurs,
  réglages, maintenance, annonces).
- **Surveillance** : cinq erreurs serveur en dix minutes préviennent les
  administrateurs (`services/surveillance.py`).

---

## 6. Le pont avec CaptenStudio

CaptenStudio envoie au site la liste des leçons publiées sur TikTok et le
plan de la série (`POST /api/pont/...`, clé `PONT_TIKTOK_CLE`). Le site s'en
sert pour que l'onglet Apprendre couvre ce qui a été vu en vidéo, et pour
qu'un visiteur venu d'une vidéo retrouve sa leçon. Rien de TikTok ne
s'affiche sur le site. Les visuels de contenu suivent la même charte que le
site (`web/docs/identite.md`).

---

## 7. En cas de doute

- Un seuil du moteur, un texte légal, une mention obligatoire, la police, le
  ton : on ne change pas sans demander.
- Une page qui doit être lue par Google : rendue côté serveur, titre et
  description dans `<head>`, pas de « Chargement… » comme seul contenu.
- Un ajout qui envoie des données à un tiers : d'abord la politique de
  confidentialité, ensuite le code, et jamais sans l'accord explicite de la
  personne dans l'interface.
