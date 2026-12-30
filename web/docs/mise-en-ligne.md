# Mettre la nouvelle version en ligne

La nouvelle version vit sur la branche `claude/version-de-developpement`. Elle ne
part pas toute seule : tant que personne ne la fusionne, captentdb.fr ne change pas.

Cette fiche dit quoi décider, quoi régler et quoi vérifier, dans l'ordre.

## 1. À décider avant d'ouvrir

La date de l'ouverture et celle de l'annonce aux inscrits se décident avec le propriétaire du
site.

Deux choses disparaissent avec la nouvelle version : le fond sombre et l'anglais. Le site a
un seul thème, clair, et une seule langue.

## 2. À régler sur Railway

Dans le service **backend**, onglet Variables. Ne copiez jamais une de ces valeurs
dans une conversation ni dans le dépôt.

| Réglage | Ce qu'il fait | Sans lui |
|---|---|---|
| `DONNEES_DIR` et un volume | Garde le tableau des actifs (plus de 900) et les prix du jeu « Remonter le temps ». Créer un volume sur le service, par exemple monté sur `/donnees`, puis poser `DONNEES_DIR=/donnees`. | Tout marche, mais après chaque redémarrage le tableau met une dizaine de minutes à se remplir. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUJET` | Les notifications sur le téléphone, même site fermé. `python scripts/generer_cles_vapid.py` les fabrique. | Les avis restent dans la cloche du site. Le réglage « Sur cet appareil » n'apparaît pas. |
| `GROQ_API_KEY` et `MISTRAL_API_KEY` | Nord répond aux questions libres. L'une ou les deux : Groq d'abord, Mistral en secours. | Il répond quand même aux mots, aux prix, aux ordres et aux leçons : tout cela est écrit d'avance. |
| `BREVO_API_KEY` et `EMAIL_FROM` | Les e-mails de compte : confirmer l'adresse, retrouver un mot de passe oublié. | Aucun e-mail ne part. Les comptes sont confirmés d'office, et un mot de passe oublié ne se retrouve pas. |
| `FRONTEND_URL`, `API_PUBLIC_URL`, `JWT_SECRET`, `DATABASE_URL` | Servent déjà au site actuel. À vérifier, sans les changer. | |

Dans le service **frontend** : `BACKEND_URL` et `NEXT_PUBLIC_SITE_URL`, à vérifier de la même façon.

Vos droits d'administrateur sont gardés dans la base : rien à régler pour les conserver.
Un administrateur peut en nommer un autre : fiche d'une personne, « Ajouter à l'équipe ». Si
plus personne ne peut entrer, poser `ADMIN_BOOTSTRAP_EMAIL` et `ADMIN_BOOTSTRAP_PASSWORD`, redémarrer, se
connecter, puis les retirer tout de suite.

Pour les cours, les bougies et les crypto, il n'y a **aucune clé à fournir**.

### Avant, si vous voulez : l'essayer à part

Railway sait [copier un projet dans un environnement séparé](https://docs.railway.com/reference/environments).
Le vrai site n'est pas touché. C'est le moyen d'essayer la nouvelle version sur un vrai iPhone
avant de l'ouvrir.

1. Dans le projet du site, menu des environnements, en haut : « + New Environment », puis
   « Duplicate Environment ». Rien ne démarre tout de suite : la copie attend un accord.
2. Dans la copie, backend, onglet Variables, avant de valider : `DATABASE_URL` doit désigner la
   base **de la copie**. Si c'est celle du vrai site, s'arrêter là : la copie écrirait dans les
   vrais comptes. Retirer aussi `BREVO_API_KEY` et les clés `VAPID_…` : la copie ne pourra
   écrire à personne par erreur.
3. Backend et frontend, onglet Settings : choisir la branche `claude/version-de-developpement`
   ([la documentation](https://docs.railway.com/guides/github-autodeploys)).
4. Donner à chacun sa propre adresse, puis l'écrire dans `FRONTEND_URL`, `API_PUBLIC_URL`,
   `BACKEND_URL` et `NEXT_PUBLIC_SITE_URL` de la copie.
5. S'il y a d'autres services que le backend, le frontend et la base, ne pas les lancer : un même
   bot ne doit pas tourner deux fois.
6. Valider, créer un compte, essayer. Puis supprimer la copie, qui coûte comme un second site.

Ces étapes viennent de la documentation de Railway. Elles n'ont pas été essayées ici.

## 3. Le jour de l'ouverture

Si les textes du site changent, les inscrits en ont été prévenus au moins 15 jours avant, par une
annonce : la politique de confidentialité le promet.

1. Sauvegarder la base : dans Railway, service PostgreSQL, faire une sauvegarde.
2. Fermer le site depuis l'administration (maintenance). Les administrateurs y entrent encore.
3. Fusionner la nouvelle version dans la branche que suit le site : elle est écrite dans
   Railway, service, onglet Settings, Source. Deux projets Railway suivent ce dépôt :
   `alluring-courage` se met à jour à chaque envoi sur `claude/add-portfolio-ai-chat-3av2X`
   (la version en ligne depuis le 17 novembre 2026), `heartfelt-purpose` à chaque fusion
   dans `main`. Les deux branches sont contenues dans la nouvelle : la fusion ne demande
   aucun arbitrage. Elle lance le déploiement des deux services.
4. Attendre que les deux soient verts dans Railway. `/health` répond `healthy`.
5. Faire le tour ci-dessous, connecté en administrateur.
6. Rouvrir le site.

La base se met à jour d'elle-même au démarrage : des tables et des colonnes s'ajoutent,
rien n'est retiré. Les comptes, les favoris, les positions, les leçons lues et les
stratégies de vos utilisateurs restent en place.

Une chose s'efface, dix minutes après le démarrage puis chaque jour : les conversations avec
l'assistant et les avis de la cloche qui ont plus de 90 jours. La politique de confidentialité
l'annonce.

Cela a été répété le 27 décembre 2026, sur une base remplie par la version en ligne
aujourd'hui, puis ouverte par la nouvelle : aucune ligne perdue, les mêmes soldes, les
mêmes positions, les mêmes leçons. Des lignes volontairement abîmées n'empêchent plus un
compte de s'ouvrir. Les personnes connectées le restent.

Celles qui n'avaient jamais choisi leurs marchés voient une fois « Quel est votre
monde ? », avec « Plus tard ».

Une seule chose peut surprendre : l'ancien site montrait parfois deux prix pour une même matière
première, selon l'heure. Le nouveau n'en suit qu'un. Ce jour-là, une position fictive ouverte sur le gaz,
le Brent, l'aluminium ou le bétail peut donc changer de valeur, et son stop partir.

### Le tour à faire

- La présentation, puis « Commencer » : la création de compte avec Nord, jusqu'à l'accueil.
- L'e-mail de confirmation arrive.
- Un compte de chaque profil : « Je débute », « J'ai les bases », « Je trade déjà ». Le réglage est dans « Mon espace ».
- Les Marchés : les prix bougent, l'heure est juste, les marchés fermés le disent.
- Acheter 100 € fictifs d'un actif, poser un stop, vendre.
- Une alerte sur le téléphone, si les clés sont posées.
- Une leçon et ses cinq questions.
- Écrire à l'équipe depuis le site, répondre depuis l'administration.
- L'administration (le bouclier, en haut à droite, ou l'adresse `/admin`) : les visites du jour, la fiche d'une personne.
- La même chose sur un vrai iPhone, avec Safari : c'est le seul navigateur qui n'a pas pu être essayé ici.

Les premiers soirs, regarder « Erreurs du site » dans l'administration, onglet « Le site ».
Quand une page casse chez quelqu'un, elle y laisse une ligne : l'adresse, l'erreur et le
genre de navigateur (« Safari, iPhone », « TikTok, Android »). Jamais qui, ni ce qu'il faisait.

## 4. Revenir en arrière

Dans Railway, chaque service garde ses déploiements : ouvrir le précédent et choisir
« Redeploy », sur le frontend puis sur le backend. L'ancienne version ignore les
tables et les colonnes ajoutées : rien n'est à défaire dans la base.
Ce retour a été répété lui aussi, sur la même base : l'ancienne version relit et écrit tout.
Seules les conversations et les avis de plus de 90 jours, effacés entre-temps, ne reviennent
pas : ils restent dans la sauvegarde de l'étape 1, tant que vous la gardez.

Une fois la nouvelle version bien installée, supprimer cette sauvegarde, trois mois après
l'ouverture au plus tard : son contenu suit les mêmes durées que celui du site.
