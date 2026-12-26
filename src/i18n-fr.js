// French version of the configure page. The page is written in English; when
// French is chosen, this script translates every text, placeholder and tooltip,
// including text added later (check lines, windows, messages from the server).
import { FR_ROWS } from './config.js';

const EXACT = {
  // App shell and screens
  'Anime Catalogs': 'Anime Catalogs', 'Home': 'Accueil', 'Accounts': 'Comptes', 'Rows': 'Rangées', 'Addons': 'Addons', 'Settings': 'Réglages',
  'Your addon': 'Votre addon', 'Anime-only rows for Stremio and Nuvio.': 'Des rangées 100 % anime pour Stremio et Nuvio.',
  'Connections': 'Connexions', 'Tap a card to connect it or change its settings. All of them are optional.': 'Touchez une carte pour la connecter ou la régler. Toutes sont facultatives.',
  'Trackers': 'Suivi', 'Lists': 'Listes', 'Playback': 'Lecture',
  'Home screen': "Écran d'accueil", 'Choose which rows appear in Nuvio and Stremio, and in what order.': 'Choisissez les rangées affichées dans Nuvio et Stremio, et leur ordre.',
  'Your rows': 'Vos rangées', 'Add rows': 'Ajouter des rangées', 'Import': 'Importer', 'Other addons': 'Autres addons',
  'Bring in catalogs from other catalog addons. Their rows show up under Rows, Add rows.': "Importez les catalogues d'autres addons. Leurs rangées apparaissent dans Rangées, Ajouter des rangées.",
  'Preferences': 'Préférences', 'How titles and details appear, and this page itself.': 'Affichage des titres et des fiches, et réglages de cette page.',
  // Home
  'Install': 'Installation', 'Pick your accounts and rows, then tap Save to get your permanent install link.': "Choisissez vos comptes et vos rangées, puis touchez Enregistrer pour obtenir votre lien d'installation permanent.",
  'Your permanent link. Saved changes reach your apps by themselves.': 'Votre lien permanent. Les changements enregistrés arrivent tout seuls dans vos apps.',
  'Send to Nuvio': 'Envoyer vers Nuvio', 'Install in Stremio': 'Installer dans Stremio', 'Copy link': 'Copier le lien', 'Stremio Web': 'Stremio Web', 'Edit code': 'Code de modification',
  'Manage rows': 'Gérer les rangées', 'rows on your home screen': "rangées sur votre écran d'accueil", 'Status': 'État',
  'Started from a shared template': 'Créé à partir d\u2019un modèle partagé',
  'The rows and preferences were copied for you. Connect your own accounts under Accounts, then tap Save to get your own link.': 'Les rangées et les préférences ont été copiées pour vous. Connectez vos propres comptes dans Comptes, puis touchez Enregistrer pour obtenir votre lien.',
  'Have an older long link? Import it': 'Vous avez un ancien lien long ? Importez-le',
  'Paste the old install link (the long one ending in /manifest.json). Its settings become a short link that you never have to change again.': "Collez l'ancien lien d'installation (le long, qui finit par /manifest.json). Ses réglages deviennent un lien court que vous n'aurez plus jamais à changer.",
  // Save bar and toasts
  'Unsaved changes': 'Modifications non enregistrées', 'Not saved yet': 'Pas encore enregistré', 'Save': 'Enregistrer', 'Save and get my link': 'Enregistrer et obtenir mon lien', 'Saving…': 'Enregistrement…',
  'Saved. Your apps get the changes on their next refresh.': 'Enregistré. Vos apps recevront les changements à leur prochaine actualisation.',
  'Copied. In Nuvio: Settings, Addons, paste.': 'Copié. Dans Nuvio : Paramètres, Addons, coller.', 'Code copied': 'Code copié', 'Link copied': 'Lien copié',
  'Select the code and copy it': 'Sélectionnez le code et copiez-le', 'Select the link and copy it': 'Sélectionnez le lien et copiez-le',
  'Row added at the end of your rows': 'Rangée ajoutée à la fin de vos rangées', 'Row updated': 'Rangée mise à jour',
  'Tap Save first, then send to Nuvio.': "Touchez d'abord Enregistrer, puis envoyez vers Nuvio.",
  // Account cards
  'Not connected': 'Non connecté', 'Checking…': 'Vérification…', 'Nothing imported': 'Rien d\u2019importé', 'Loading…': 'Chargement…',
  'Type your username. No key needed; your list must be public.': "Tapez votre nom d'utilisateur. Aucune clé nécessaire ; votre liste doit être publique.",
  'Username': "Nom d'utilisateur", 'Private list?': 'Liste privée ?', 'Access token': "Jeton d'accès", 'how to get one': 'comment en obtenir un',
  'Paste an AniList access token instead (': "Collez plutôt un jeton d'accès AniList (", 'Use your own API key': 'Utiliser votre propre clé API',
  'Not needed. With a': 'Pas nécessaire. Avec un', 'the official API is used, with the keyless route as backup.': "l'API officielle est utilisée, avec l'accès sans clé en secours.",
  'Client ID': 'Client ID', 'Connect Simkl': 'Connecter Simkl', 'Reconnect Simkl': 'Reconnecter Simkl', 'Disconnect': 'Déconnecter',
  'Trending works without an account. Connect to add your Watching and Plan to Watch lists. Nuvio syncs your history to Simkl, so this also feeds "Because you watched".': 'Les tendances marchent sans compte. Connectez-vous pour ajouter vos listes En cours et À regarder. Nuvio synchronise votre historique avec Simkl, ce qui alimente aussi « Parce que vous avez regardé ».',
  'Sync my Simkl history with AIOStreams': "Synchroniser mon historique Simkl avec AIOStreams",
  'Continue Watching, watched episodes and Plan to Watch show up in AIOStreams, and what you watch there is saved to this Simkl account. Works in the AIOStreams app and other Jellyfin apps.': "Reprendre la lecture, les épisodes vus et À regarder apparaissent dans AIOStreams, et ce que vous y regardez est enregistré sur ce compte Simkl. Fonctionne dans l'app AIOStreams et les autres apps Jellyfin.",
  'Tap Reconnect Simkl to allow the AIOStreams sync to record what you watch': "Touchez Reconnecter Simkl pour que la synchronisation AIOStreams puisse enregistrer ce que vous regardez",
  'Use your own Simkl app': 'Utiliser votre propre app Simkl', 'Only needed if Connect asks for it. Create one at': 'Seulement si la connexion le demande. Créez-en une sur', 'and paste its Client ID.': 'et collez son Client ID.',
  'Connect WeTrakr': 'Connecter WeTrakr', 'Reconnect WeTrakr': 'Reconnecter WeTrakr',
  'Popular and top rated anime work without an account. Connect to add your Watching, Plan to Watch, Recently Watched and On Hold lists (anime only).': 'Les anime populaires et les mieux notés marchent sans compte. Connectez-vous pour ajouter vos listes En cours, À regarder, Vus récemment et En pause (anime uniquement).',
  'WeTrakr is not set up on this server yet.': "WeTrakr n'est pas encore configuré sur ce serveur.", 'WeTrakr is not set up on this server yet': "WeTrakr n'est pas encore configuré sur ce serveur",
  'Your MDBList lists and watchlist as rows, plus any public list. Key:': 'Vos listes MDBList et votre watchlist en rangées, plus toute liste publique. Clé :',
  ', API key.': ', clé API.', 'API key': 'Clé API', 'Load my lists': 'Charger mes listes', 'Add a public list (its mdblist.com link)': 'Ajouter une liste publique (son lien mdblist.com)', 'Add': 'Ajouter',
  'Keep only anime from these lists': 'Ne garder que les anime de ces listes',
  'Plays what is already in your TorBox library: when you open an episode, matching files from your downloads are offered. Nothing is searched for or added. Key:': "Lit ce qui est déjà dans votre bibliothèque TorBox : quand vous ouvrez un épisode, les fichiers correspondants de vos téléchargements sont proposés. Rien n'est cherché ni ajouté. Clé :",
  'Offer my TorBox files when I open an episode': "Proposer mes fichiers TorBox quand j'ouvre un épisode",
  'Preferred audio': 'Audio préféré', 'Preferred subtitles': 'Sous-titres préférés', 'Any': 'Peu importe', 'Japanese (original)': 'Japonais (VO)', 'French (VF)': 'Français (VF)', 'English dub': 'Doublage anglais',
  'French (VOSTFR)': 'Français (VOSTFR)', 'English': 'Anglais', 'Only show files in my languages': 'Afficher seulement les fichiers dans mes langues',
  'Languages are read from file names (VF, VOSTFR, MULTI, ENG, known fansub groups) and shown on each file. Your languages come first. If no file matches, all of them stay visible.': "Les langues sont lues dans les noms de fichiers (VF, VOSTFR, MULTI, ENG, groupes de fansub connus) et affichées sur chaque fichier. Vos langues passent en premier. Si aucun fichier ne correspond, tous restent visibles.",
  "Adds TVDB's anime rankings. Needs an": "Ajoute les classements d'anime de TVDB. Nécessite une", '; TVDB has no account to link.': ' ; TVDB n\u2019a pas de compte à lier.',
  'Subscriber PIN (only for user-supported keys)': 'PIN abonné (uniquement pour les clés « user-supported »)', 'Ready: uses the TVDB key saved on the server.': 'Prêt : utilise la clé TVDB enregistrée sur le serveur.',
  'Another addon': 'Autre addon',
  'Import the catalogs of any other catalog addon, for example Xperience, Cinemeta or an MDBList addon. Paste its manifest link and tap Add. Each addon gets its own group under "Add rows"; anime-looking catalogs are switched on for you.': "Importez les catalogues de n'importe quel autre addon de catalogues, par exemple Xperience, Cinemeta ou un addon MDBList. Collez son lien manifest et touchez Ajouter. Chaque addon a son propre groupe dans « Ajouter des rangées » ; les catalogues qui ressemblent à de l'anime sont activés pour vous.",
  'Addon link (ends in /manifest.json)': "Lien de l'addon (finit par /manifest.json)", 'Keep their collection tiles working': 'Garder leurs tuiles de collection fonctionnelles',
  "Also serves each addon's filter-only catalogs (for example Prime Video or Top Rated by genre), so Nuvio collection tiles built on them keep working. They never appear as rows. If Xperience goes down, built-in equivalents and a daily saved copy take over.": "Sert aussi les catalogues à filtre de chaque addon (par exemple Prime Video ou Mieux notés par genre), pour que les tuiles de collection Nuvio qui les utilisent continuent de marcher. Ils n'apparaissent jamais comme rangées. Si Xperience tombe, des équivalents intégrés et une copie quotidienne prennent le relais.",
  'Paste the addon link first.': "Collez d'abord le lien de l'addon.", 'This addon is already in the list.': 'Cet addon est déjà dans la liste.', 'Six addons at most. Remove one first.': "Six addons au maximum. Retirez-en un d'abord.",
  'Add your MDBList API key first.': "Ajoutez d'abord votre clé API MDBList.", 'You have no lists on MDBList yet.': "Vous n'avez pas encore de liste sur MDBList.",
  'Getting a code…': "Obtention d'un code…", 'Approve on simkl.com': 'Approuver sur simkl.com', 'Open wetrakr.com/activate': 'Ouvrir wetrakr.com/activate',
  'The code expired. Tap Connect again.': 'Le code a expiré. Touchez Connecter à nouveau.', 'Code expired. Try again.': 'Code expiré. Réessayez.', 'Access was refused on WeTrakr.': "L'accès a été refusé sur WeTrakr.",
  'This server has no Simkl app yet. Paste a Simkl Client ID under "Use your own Simkl app" first.': "Ce serveur n'a pas encore d'app Simkl. Collez d'abord un Client ID Simkl dans « Utiliser votre propre app Simkl ».",
  // Rows
  'Search rows, for example Top Rated': 'Chercher une rangée, par exemple Top Rated', 'Create your own row': 'Créer votre propre rangée', 'New': 'Nouveau',
  'Pick a genre, a theme such as Isekai, a sort order and a season.': 'Choisissez un genre, un thème comme Isekai, un tri et une saison.',
  'No rows yet. Add some under Add rows.': "Pas encore de rangée. Ajoutez-en dans Ajouter des rangées.", 'Nothing in this row right now.': 'Rien dans cette rangée pour le moment.',
  'Could not load the preview.': "Impossible de charger l'aperçu.", 'Drag to move': 'Glisser pour déplacer', 'Remove': 'Retirer', 'Edit': 'Modifier', 'Set up': 'Configurer',
  'Add to your rows': 'Ajouter à vos rangées', 'Remove from your rows': 'Retirer de vos rangées', 'Series': 'Séries', 'Movies': 'Films', 'tap to preview': 'touchez pour un aperçu',
  'Your shows': 'Vos séries', 'Your own rows': 'Vos propres rangées', 'Because you watched': 'Parce que vous avez regardé', 'MDBList lists': 'Listes MDBList', 'Search': 'Recherche',
  'Imported addon': 'Addon importé', 'Because you watched (1)': 'Parce que vous avez regardé (1)', 'Because you watched (2)': 'Parce que vous avez regardé (2)', 'Because you watched (3)': 'Parce que vous avez regardé (3)',
  'Anime Search (series)': 'Recherche anime (séries)', 'Anime Search (movies)': 'Recherche anime (films)',
  'Because you watched rows: connect an account under Accounts to turn them on': 'Rangées « Parce que vous avez regardé » : connectez un compte dans Comptes pour les activer',
  'Because you watched rows: no watched titles found on the linked account yet': 'Rangées « Parce que vous avez regardé » : aucun titre vu sur le compte lié pour le moment',
  'connect AniList, MAL, Simkl or WeTrakr': 'connectez AniList, MAL, Simkl ou WeTrakr',
  // Builder
  'Edit your row': 'Modifier votre rangée', 'Genre': 'Genre', 'Theme': 'Thème', 'Sort by': 'Trier par', 'When': 'Quand', 'Row name': 'Nom de la rangée',
  'Any genre': 'Tous les genres', 'Any theme': 'Tous les thèmes', 'Trending now': 'Tendance', 'Most popular': 'Les plus populaires', 'Highest rated': 'Les mieux notés', 'Newest': 'Les plus récents',
  'Any time': 'Toutes périodes', 'This season': 'Cette saison', 'Next season': 'Saison prochaine', 'A specific year': 'Une année précise', 'Year, for example 2019': 'Année, par exemple 2019',
  'Add row': 'Ajouter la rangée', 'Save row': 'Enregistrer la rangée', 'Delete': 'Supprimer', 'Cancel': 'Annuler', 'Type a year, for example 2019.': 'Tapez une année, par exemple 2019.', 'My row': 'Ma rangée',
  // Settings
  'Changes this page and what you see in your apps: titles and summaries (from TMDB; titles without a translation keep their English name) and, in French, row names. This page itself exists in English and French.': "Change cette page et ce que vous voyez dans vos apps : titres et résumés (via TMDB ; les titres non traduits gardent leur nom anglais) et, en français, les noms des rangées. Cette page existe en anglais et en français.",
  'Japanese titles in romaji': 'Titres japonais en romaji', 'Display': 'Affichage', 'Titles and summaries': 'Titres et résumés', 'Language': 'Langue', 'Romaji (Japanese titles)': 'Romaji (titres japonais)',
  'Other languages come from TMDB. When a title has no translation, the English title and summary stay. In French, row names are in French too.': "Les autres langues viennent de TMDB. Quand un titre n'est pas traduit, le titre et le résumé anglais restent. En français, les noms des rangées sont aussi en français.",
  'ID format': "Format d'identifiant", 'IMDb, Kitsu as fallback': 'IMDb, Kitsu en secours', 'Kitsu, IMDb as fallback': 'Kitsu, IMDb en secours',
  'IMDb works with Cinemeta out of the box. Kitsu gives anime-style episode numbering and needs the Anime Kitsu addon for details.': "IMDb fonctionne tel quel avec Cinemeta. Kitsu donne une numérotation d'épisodes façon anime et nécessite l'addon Anime Kitsu pour les fiches.",
  'Content': 'Contenu', 'Provide title details pages': 'Fournir les fiches des titres',
  'Lets Nuvio and Stremio open every title without Cinemeta or another details addon. Turn it off only if another addon already does this.': "Permet à Nuvio et Stremio d'ouvrir chaque titre sans Cinemeta ni autre addon de fiches. Ne le désactivez que si un autre addon s'en charge déjà.",
  'Include adult (18+) titles': 'Inclure les titres pour adultes (18+)', 'Filters': 'Filtres',
  'Apply to discovery rows (trending, popular, seasonal, imported rows…). Your own lists are never filtered.': "S'appliquent aux rangées de découverte (tendances, populaires, saison, rangées importées…). Vos propres listes ne sont jamais filtrées.",
  "Hide titles I've completed or dropped": "Masquer les titres terminés ou abandonnés", "Hide kids' shows": 'Masquer les séries pour enfants', 'Minimum score': 'Note minimale', 'Off': 'Désactivé',
  'Hiding seen titles uses your Simkl, WeTrakr, AniList and MAL lists. Titles without a score yet (new shows) are kept.': "Le masquage utilise vos listes Simkl, WeTrakr, AniList et MAL. Les titres encore sans note (nouveautés) sont gardés.",
  'Share a template': 'Partager un modèle',
  'A link that copies your rows, your own rows and your preferences, with none of your keys or accounts. The other person connects their own accounts and saves.': "Un lien qui copie vos rangées, vos rangées personnalisées et vos préférences, sans aucune de vos clés ni de vos comptes. L'autre personne connecte ses propres comptes et enregistre.",
  'Include my imported addons': 'Inclure mes addons importés', 'Some addon links (Xperience, for example) are tied to your account there.': "Certains liens d'addon (Xperience, par exemple) sont liés à votre compte chez eux.",
  'Include my AniList and MAL usernames': "Inclure mes noms d'utilisateur AniList et MAL", 'Make the link': 'Créer le lien', 'Link ready. It reflects your saved settings.': 'Lien prêt. Il reprend vos réglages enregistrés.',
  'Use this page as an app': 'Utiliser cette page comme une app',
  'On iPhone: open this page in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon. The app keeps its own storage, so it asks for your edit code once.': "Sur iPhone : ouvrez cette page dans Safari, touchez Partager, puis Sur l'écran d'accueil. Elle s'ouvre en plein écran avec sa propre icône. L'app a son propre stockage, elle vous demandera donc une fois votre code de modification.",
  'Needed to change these settings from another phone, browser or the home screen app.': "Nécessaire pour modifier ces réglages depuis un autre téléphone, un autre navigateur ou l'app de l'écran d'accueil.",
  'Show my edit code': 'Afficher mon code', 'Start new settings': 'Repartir de zéro',
  // Windows
  'Your edit code': 'Votre code de modification',
  'Your link is saved. Keep this code somewhere safe, for example in your notes or password manager. You need it to change these settings from another phone or browser. Anyone who has it can change your settings.': "Votre lien est enregistré. Gardez ce code en lieu sûr, par exemple dans vos notes ou votre gestionnaire de mots de passe. Il vous faut pour modifier ces réglages depuis un autre téléphone ou navigateur. Toute personne qui l'a peut modifier vos réglages.",
  'Copy code': 'Copier le code', 'Done': 'Terminé', 'Enter your edit code': 'Entrez votre code de modification', 'Unlock': 'Déverrouiller',
  'This browser has not been used to edit these settings yet. Enter the edit code you got when you saved them. The addon keeps working in your apps either way.': "Ce navigateur n'a pas encore servi à modifier ces réglages. Entrez le code reçu lors de l'enregistrement. L'addon continue de fonctionner dans vos apps quoi qu'il arrive.",
  'This link does not exist (any more). Start new settings to make a new one.': "Ce lien n'existe pas (ou plus). Repartez de zéro pour en créer un.",
  'That edit code does not match this link': 'Ce code ne correspond pas à ce lien',
  'Sign in with your Nuvio account. Your email and password go straight from this page to Nuvio; the addon server never sees them. Only Nuvio\'s sign-in token is kept on this device, so next time you can send in one tap.': "Connectez-vous avec votre compte Nuvio. Votre e-mail et votre mot de passe vont directement de cette page à Nuvio ; le serveur de l'addon ne les voit jamais. Seul le jeton de connexion de Nuvio est gardé sur cet appareil, pour envoyer en un geste la prochaine fois.",
  'Nuvio email': 'E-mail Nuvio', 'Nuvio password': 'Mot de passe Nuvio', 'Sign in': 'Se connecter', 'Close': 'Fermer', 'Add to Nuvio': 'Ajouter à Nuvio', 'Replace in Nuvio': 'Remplacer dans Nuvio', 'Installed ✓': 'Installé ✓',
  'Sign out of Nuvio on this device': 'Se déconnecter de Nuvio sur cet appareil', 'Loading your profiles…': 'Chargement de vos profils…', "Reading this profile's addons…": 'Lecture des addons de ce profil…', 'Sending…': 'Envoi…',
  'Nuvio did not accept this email and password.': "Nuvio n'a pas accepté cet e-mail et ce mot de passe.", 'Your Nuvio sign-in expired. Sign in again.': 'Votre connexion Nuvio a expiré. Reconnectez-vous.',
  'Nuvio did not keep the addon. Try again.': "Nuvio n'a pas gardé l'addon. Réessayez.", "uses the main profile's addons": 'utilise les addons du profil principal',
  'Anime collection': 'Collection Anime', "Adds a collection to this profile's home screen, with one folder per row, in your order. Your other collections stay as they are.": "Ajoute une collection à l'écran d'accueil de ce profil, avec un dossier par rangée, dans votre ordre. Vos autres collections ne changent pas.",
  'Pin it to the top of the home screen': "L'épingler en haut de l'écran d'accueil", 'Folders': 'Dossiers', 'First 6 rows': 'Les 6 premières rangées', 'First 10 rows': 'Les 10 premières rangées', 'First 15 rows': 'Les 15 premières rangées', 'All rows': 'Toutes les rangées',
  'Create collection': 'Créer la collection', 'Update collection': 'Mettre à jour la collection', 'Building the collection…': 'Création de la collection…', 'Your saved settings have no rows yet.': "Vos réglages enregistrés n'ont pas encore de rangée.",
  "What Nuvio has saved for this profile. Changes here go straight to your Nuvio account.": 'Ce que Nuvio a enregistré pour ce profil. Les changements faits ici vont directement sur votre compte Nuvio.',
  'Collections in': 'Collections dans', 'this profile': 'ce profil',
  'No collections in this profile.': 'Aucune collection dans ce profil.', 'Unpin': 'Désépingler', 'Pin': 'Épingler', 'Remove this collection from Nuvio?': 'Retirer cette collection de Nuvio ?',
  'Done. Close Nuvio completely (swipe it away) and open it again: it only reloads collections when it starts.': "Terminé. Fermez complètement Nuvio (balayez-le) et rouvrez-le : il ne recharge les collections qu'au démarrage.",
  'Show': 'Afficher', 'Hide': 'Masquer', 'Show password': 'Afficher le mot de passe',
  // Account check lines (from the server)
  'Public catalogs work without an account. Add your username for your lists': "Les catalogues publics marchent sans compte. Ajoutez votre nom d'utilisateur pour vos listes",
  'Rankings work without a key. Add your username for your lists': "Les classements marchent sans clé. Ajoutez votre nom d'utilisateur pour vos listes",
  'Trending works without an account. Connect to add your watchlists': 'Les tendances marchent sans compte. Connectez-vous pour ajouter vos listes',
  'Popular and top rated anime work without an account. Connect to add your lists and history': 'Les anime populaires et les mieux notés marchent sans compte. Connectez-vous pour ajouter vos listes et votre historique',
  'Optional. Add a key for the TVDB catalogs': 'Facultatif. Ajoutez une clé pour les catalogues TVDB', 'Optional. Add your API key to play what is already in your TorBox': 'Facultatif. Ajoutez votre clé API pour lire ce qui est déjà dans votre TorBox',
  'Optional. Add your API key to use your MDBList lists': 'Facultatif. Ajoutez votre clé API pour utiliser vos listes MDBList', 'Missing Simkl app ID': "ID d'app Simkl manquant",
  'This AniList token was rejected': 'Ce jeton AniList a été refusé', 'Simkl does not recognise this app ID': "Simkl ne reconnaît pas cet ID d'app", 'Simkl login expired. Tap Reconnect': 'Connexion Simkl expirée. Touchez Reconnecter',
  'WeTrakr sign-in expired. Tap Connect WeTrakr again': 'Connexion WeTrakr expirée. Touchez à nouveau Connecter WeTrakr', 'WeTrakr daily request limit reached; it resets at midnight UTC': 'Limite quotidienne de WeTrakr atteinte ; elle se réinitialise à minuit UTC',
  'MyAnimeList rejected this Client ID': 'MyAnimeList a refusé ce Client ID', 'TVDB rejected this key or PIN': 'TVDB a refusé cette clé ou ce PIN', 'TorBox rejected this API key': 'TorBox a refusé cette clé API',
  'MDBList rejected this API key': 'MDBList a refusé cette clé API', 'API key works': 'La clé API fonctionne', 'Unknown service': 'Service inconnu',
  'no backup': 'pas de sauvegarde', 'Working': 'Fonctionne', 'Connected': 'Connecté', 'Not answering': 'Ne répond pas', 'less than an hour ago': "il y a moins d'une heure",
  'Could not save right now. Try again in a minute.': "Impossible d'enregistrer pour le moment. Réessayez dans une minute.", 'Could not make the link right now': 'Impossible de créer le lien pour le moment',
  'This is not an Anime Catalogs link': "Ce n'est pas un lien Anime Catalogs", 'Could not read that addon. Check the link, or try again if the addon is down.': "Impossible de lire cet addon. Vérifiez le lien, ou réessayez si l'addon est en panne.",
  'Paste an https link that ends in /manifest.json': 'Collez un lien https qui finit par /manifest.json',
  // Genres and themes (shown in French; AniList still gets the English value)
  'Adventure': 'Aventure', 'Comedy': 'Comédie', 'Drama': 'Drame', 'Horror': 'Horreur', 'Music': 'Musique', 'Mystery': 'Mystère', 'Psychological': 'Psychologique',
  'Sci-Fi': 'Science-fiction', 'Slice of Life': 'Tranche de vie', 'Sports': 'Sport', 'Supernatural': 'Surnaturel',
  'Reincarnation': 'Réincarnation', 'Time Travel': 'Voyage dans le temps', 'Cute Girls Doing Cute Things': 'Filles mignonnes (CGDCT)', 'School': 'École', 'Super Power': 'Super-pouvoirs',
  'Magic': 'Magie', 'Martial Arts': 'Arts martiaux', 'Military': 'Militaire', 'Survival': 'Survie', 'Vampire': 'Vampires', 'Villainess': 'Méchante (villainess)',
  'Love Triangle': 'Triangle amoureux', 'Female Protagonist': 'Héroïne', 'Anti-Hero': 'Anti-héros', 'Revenge': 'Vengeance', 'Tragedy': 'Tragédie', 'Space': 'Espace',
  'Post-Apocalyptic': 'Post-apocalyptique', 'Dungeon': 'Donjon', 'Video Games': 'Jeux vidéo', 'Band': 'Groupe de musique', 'Cooking': 'Cuisine', 'Workplace': 'Monde du travail',
  'Detective': 'Détective', 'Mythology': 'Mythologie', 'Historical': 'Historique', 'Ghost': 'Fantômes', 'Demons': 'Démons', 'Gods': 'Dieux',
  'Primarily Adult Cast': 'Personnages adultes', 'Coming of Age': "Passage à l'âge adulte",
  // Fields named in "Needs …"
  'your AniList username': "votre nom d'utilisateur AniList", 'your MAL username': "votre nom d'utilisateur MAL", 'AniList token': 'jeton AniList', 'Simkl connected': 'Simkl connecté', 'Simkl app ID': "ID d'app Simkl",
  'WeTrakr connected': 'WeTrakr connecté', 'a TVDB key': 'une clé TVDB', 'a TorBox key': 'une clé TorBox', 'an MDBList key': 'une clé MDBList', 'an imported addon': 'un addon importé', 'server setup': 'configuration du serveur', 'MAL Client ID': 'Client ID MAL',
};

// Text built from pieces: [pattern, function returning the French text].
const RULES = [
  [/^Not shown yet: (.+)$/, (m, t) => 'Pas encore affichée : ' + t(m[1])],
  [/^Needs (.+)$/, (m, t) => 'Nécessite ' + m[1].split(' or ').map((x) => x.split(' + ').map(t).join(' + ')).join(' ou ')],
  [/^needs (.+)$/, (m, t) => 'nécessite ' + m[1].split(' or ').map((x) => x.split(' + ').map(t).join(' + ')).join(' ou ')],
  [/^(\d+) of (\d+) on$/, (m) => m[1] + ' sur ' + m[2] + ' actives'],
  [/^(\d+) catalogs, (\d+) on$/, (m) => m[1] + ' catalogues, ' + m[2] + ' actifs'],
  [/^(\d+) not working$/, (m) => m[1] + ' en panne'],
  [/^Connected as (.+?)(: .+)?$/, (m, t) => 'Connecté en tant que ' + m[1] + (m[2] ? ' : ' + t(m[2].slice(2)) : '')],
  [/^Connected: (.+)$/, (m, t) => 'Connecté : ' + t(m[1])],
  [/^(\d+) downloads, (\d+) video files$/, (m) => m[1] + ' téléchargements, ' + m[2] + ' fichiers vidéo'],
  [/^(\d+) lists(, (\d+)\/(\d+) requests used today)?$/, (m) => m[1] + ' listes' + (m[2] ? ', ' + m[3] + '/' + m[4] + " requêtes utilisées aujourd'hui" : '')],
  [/^Found (.+?): (\d+) anime on the list$/, (m) => m[1] + ' trouvé : ' + m[2] + ' anime dans la liste'],
  [/^Found (.+), but the list is private\. Make it public in AniList settings$/, (m) => m[1] + ' trouvé, mais la liste est privée. Rendez-la publique dans les réglages AniList'],
  [/^No AniList user called "(.+)"$/, (m) => 'Aucun utilisateur AniList nommé « ' + m[1] + ' »'],
  [/^(.+) did not answer \((.+)\)$/, (m) => m[1] + ' ne répond pas (' + m[2] + ')'],
  [/^Simkl did not accept this login \((.+)\)$/, (m) => "Simkl n'a pas accepté cette connexion (" + m[1] + ')'],
  [/^Key works \(anime genre #(\d+)\)$/, (m) => 'La clé fonctionne (genre anime n°' + m[1] + ')'],
  [/^Because you watched rows: (.+)$/, (m) => 'Rangées « Parce que vous avez regardé » : ' + m[1]],
  [/^Because you watched (.+)$/, (m) => 'Parce que vous avez regardé ' + m[1]],
  [/^Not working: (.+)$/, (m, t) => 'Ne fonctionne pas : ' + t(m[1])],
  [/^(.+) added: (\d+) catalogs, (\d+) switched on\. Find them under Add rows\.$/, (m) => m[1] + ' ajouté : ' + m[2] + ' catalogues, ' + m[3] + ' activés. Retrouvez-les dans Ajouter des rangées.'],
  [/^Could not load: (.+)$/, (m) => 'Chargement impossible : ' + m[1]],
  [/^(\d+) lists added under Rows, Add rows, MDBList lists\. Switch on the ones you want\.$/, (m) => m[1] + ' listes ajoutées dans Rangées, Ajouter des rangées, Listes MDBList. Activez celles que vous voulez.'],
  [/^Added "(.+)" at the end of your rows\.$/, (m) => '« ' + m[1] + ' » ajoutée à la fin de vos rangées.'],
  [/^(Simkl|WeTrakr) login failed: (.+)$/, (m) => 'Échec de la connexion ' + m[1] + ' : ' + m[2]],
  [/^Signed in as (.+)\. Pick the profile to add Anime Catalogs to:$/, (m) => 'Connecté en tant que ' + (m[1] === 'your Nuvio account' ? 'votre compte Nuvio' : m[1]) + '. Choisissez le profil où ajouter Anime Catalogs :'],
  [/^(This profile uses the main profile's addons, so the change goes to the main profile\. )?(.+)$/s, null], // placeholder, handled below
  [/^Your permanent link is already installed in this profile\. Saved changes reach Nuvio by themselves; close and reopen Nuvio to see them\.$/, () => 'Votre lien permanent est déjà installé dans ce profil. Les changements enregistrés arrivent seuls dans Nuvio ; fermez et rouvrez Nuvio pour les voir.'],
  [/^An older Anime Catalogs link is installed here\. It will be replaced by your permanent link, in the same place\. Your (.+) as they are\.$/, (m, t) => 'Un ancien lien Anime Catalogs est installé ici. Il sera remplacé par votre lien permanent, au même endroit. ' + others(m[1])],
  [/^Anime Catalogs will be added at the end of this profile's addons\. Your (.+) as they are\.$/, (m) => 'Anime Catalogs sera ajouté à la fin des addons de ce profil. ' + others(m[1])],
  [/^Done\. Anime Catalogs is in this profile with (\d+) other addons?\. Close Nuvio completely and open it again to see your rows\.$/, (m) => 'Terminé. Anime Catalogs est dans ce profil avec ' + m[1] + (m[1] === '1' ? ' autre addon' : ' autres addons') + '. Fermez complètement Nuvio et rouvrez-le pour voir vos rangées.'],
  [/^Collection (created|updated) with (\d+) folders(.*)\. Close Nuvio completely \(swipe it away\) and open it again\.$/, (m) => 'Collection ' + (m[1] === 'created' ? 'créée' : 'mise à jour') + ' avec ' + m[2] + ' dossiers' + (m[3].includes('other collection') ? (/(\d+) other/.test(m[3]) ? ', à côté de vos ' + /(\d+) other/.exec(m[3])[1] + ' autres collections' : ', à côté de votre autre collection') : '') + '. Fermez complètement Nuvio et rouvrez-le.'],
  [/^Collections in (.+)$/, (m) => 'Collections dans ' + (m[1] === 'this profile' ? 'ce profil' : m[1])],
  [/^(\d+) folders?(.*)$/, (m) => m[1] + (m[1] === '1' ? ' dossier' : ' dossiers') + m[2].replace(' · pinned to the top', ' · épinglée en haut').replace(' · made here', ' · créée ici')],
  [/^Could not change the collection: (.+)$/, (m, t) => 'Impossible de modifier la collection : ' + t(m[1])],
  [/^Could not create the collection: (.+)$/, (m, t) => 'Impossible de créer la collection : ' + t(m[1])],
  [/^Working · (.+)$/, (m, t) => 'Fonctionne · ' + t(m[1])],
  [/^Not answering \((.+)\), stand-ins in use · (.+)$/, (m, t) => 'Ne répond pas (' + m[1] + '), remplaçants utilisés · ' + t(m[2])],
  [/^backup (.+)$/, (m, t) => 'sauvegarde ' + t(m[1])],
  [/^(\d+) h ago$/, (m) => 'il y a ' + m[1] + ' h'],
  [/^(\d+) days ago$/, (m) => 'il y a ' + m[1] + ' jours'],
  [/^(\d+) of (\d+) requests left today$/, (m) => m[1] + ' requêtes sur ' + m[2] + " restantes aujourd'hui"],
  [/^No row matches "(.*)"\.$/, (m) => 'Aucune rangée ne correspond à « ' + m[1] + ' ».'],
];
function others(s) {
  const m = /^(\d+) other addons? stays?$/.exec(s);
  if (!m) return '';
  return m[1] === '1' ? 'Votre autre addon ne change pas.' : 'Vos ' + m[1] + ' autres addons ne changent pas.';
}
RULES.splice(RULES.findIndex((r) => r[1] === null), 1);

export const FR_DATA = { exact: { ...FR_ROWS, ...EXACT } };

// Runs in the browser. Serialised with the rules above (functions included).
export function frClientScript() {
  const rules = '[' + RULES.map(([re, fn]) => `[${re.toString()}, ${fn.toString()}]`).join(',\n') + ']';
  return `(() => {
  // Page language: the saved setting decides (see __setLang); until it is known,
  // the last choice on this device, else the phone's language.
  let lang = null;
  try { lang = localStorage.getItem('ac-ui-lang'); } catch {}
  if (!lang) lang = /^fr/i.test(navigator.language || '') ? 'fr' : 'en';
  const EXACT = ${JSON.stringify(FR_DATA.exact)};
  const others = ${others.toString()};
  const RULES = ${rules};
  const tr = (s) => {
    if (s == null) return s;
    const k = String(s).trim();
    if (!k) return s;
    if (Object.prototype.hasOwnProperty.call(EXACT, k)) return String(s).replace(k, EXACT[k]);
    for (const [re, fn] of RULES) { const m = re.exec(k); if (m) return String(s).replace(k, fn(m, (x) => tr(x))); }
    if (k.includes(' · ')) { const parts = k.split(' · '); const out = parts.map((p) => tr(p)); if (out.some((p, i) => p !== parts[i])) return String(s).replace(k, out.join(' · ')); }
    return s;
  };
  // Originals are kept so the page can switch back to English without reloading.
  const origText = new WeakMap(), setText = new WeakMap(), origAttr = new WeakMap();
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const doText = (n) => {
    if (lang !== 'fr' || n.parentElement?.closest('script,style')) return;
    if (setText.get(n) === n.nodeValue) return; // our own translation
    const orig = n.nodeValue;
    const t = tr(orig);
    if (t !== orig) { origText.set(n, orig); setText.set(n, t); n.nodeValue = t; }
  };
  const doEl = (el) => {
    if (lang !== 'fr' || !el.getAttribute) return;
    const saved = origAttr.get(el) || {};
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (!v || (saved[a] && saved[a][1] === v)) continue;
      const t = tr(v);
      if (t !== v) { saved[a] = [v, t]; el.setAttribute(a, t); }
    }
    origAttr.set(el, saved);
  };
  const walk = (root) => {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 || root.closest('script,style')) return;
    doEl(root);
    root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(doEl);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) doText(n);
  };
  const restore = () => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) if (origText.has(n) && setText.get(n) === n.nodeValue) { n.nodeValue = origText.get(n); origText.delete(n); setText.delete(n); }
    document.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => {
      const saved = origAttr.get(el);
      if (!saved) return;
      for (const a of ATTRS) if (saved[a] && el.getAttribute(a) === saved[a][1]) el.setAttribute(a, saved[a][0]);
      origAttr.delete(el);
    });
  };
  window.__tr = (s) => (lang === 'fr' ? tr(s) : s);
  window.__setLang = (l) => {
    l = l === 'fr' ? 'fr' : 'en';
    try { localStorage.setItem('ac-ui-lang', l); } catch {}
    window.__uiLang = l;
    document.documentElement.lang = l;
    if (l === lang) return;
    lang = l;
    if (l === 'fr') walk(document.body); else restore();
  };
  window.__uiLang = lang;
  document.documentElement.lang = lang;
  const start = () => {
    if (lang === 'fr') walk(document.body);
    new MutationObserver((list) => {
      if (lang !== 'fr') return;
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();`;
}
