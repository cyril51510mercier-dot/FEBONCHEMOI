# SOLSTICE — Mémoire Projet & Règles d'Architecture

## 1. Identité du projet
- **Nom** : SOLSTICE — Diagnostic & Suivi Thermo-Aéraulique de l'Habitat (PWA).
- **Objectif** : Modéliser dynamiquement le comportement thermique d'un logement (jumeau numérique), diagnostiquer le confort (PMV) et guider l'habitant via des actions concrètes sur les équipements de chaque pièce pour améliorer son confort et réduire ses dépenses de chauffage/refroidissement.
- **Stack technique** : HTML5, CSS (`style.css` + Tailwind CSS sans preflight sur `index.html` et `pieces.html`), JavaScript vanilla, authentification et synchronisation temps réel via Supabase, PWA (`manifest.json`, `sw.js`).
- **Évolution future envisagée (en attente)** : Déploiement sur d'autres types de bâtiments (écoles, bureaux, etc.).

---

## 2. Règles impératives de travail (À respecter à CHAQUE session)
1. **Langue & style** : Toujours répondre en **français**, de manière claire, rigoureuse et pédagogique.
2. **Synchronisation miroir stricte (`FEBONCHEMOI` ↔ `SOLSTICE`)** :
   - Le dossier de travail principal est `C:\Users\cyril.mercier\FEBONCHEMOI`.
   - Les dossiers `C:\Users\cyril.mercier\FEBONCHEMOI` et `C:\Users\cyril.mercier\SOLSTICE` doivent **toujours** rester strictement identiques octet par octet pour tous les fichiers de l'application (`index.html`, `pieces.html`, `reco.html`, `reco.js`, `engine.js`, `insights.js`, `setup.html`, `style.css`, `login.html`, `manifest.json`, `sw.js`, `GEMINI.md`).
   - Après chaque série de modifications, copier les fichiers modifiés vers `C:\Users\cyril.mercier\SOLSTICE\` et vérifier l'égalité stricte avec `Get-FileHash -Algorithm SHA256`.
   - **Ne pas supprimer** le sous-dossier `C:\Users\cyril.mercier\SOLSTICE\archive_anciennes_versions`.
3. **Zéro Git en CLI** : Ne **jamais** exécuter `git commit` ou `git push` en ligne de commande (l'utilisateur gère ses commits et push via GitHub Desktop).
4. **Mise à jour obligatoire de `GEMINI.md`** : À la fin de **chaque développement ou décision produit significative**, mettre à jour ce fichier (état actuel, nouvelles fonctionnalités, arbitrages validés, entrée dans le journal des évolutions) puis le synchroniser dans `SOLSTICE`.

---

## 3. Cartographie des fichiers
- **`index.html`** : Page de Synthèse du bâtiment modernisée et lisible par tout public — en-tête à pôles séparés (capsule navigation pages vs action `⚡ Super Scan`, pôle Statut en lecture seule vs pôle Réglages avec toggle switches `Absence`/`Pièces tampons`), coupe architecturale CAD SVG HD, repères `Top confort`/`Point d'attention`, panneau diagnostic (synthèse textuelle remontée sous le titre, `Tendance`, `Bilan 24h` adapté saison/hors-saison, `Réveil demain 07h` air seul, bandeau 2 indicateurs Autonomie & Météo Jardin sans sigle `Td`), et blocs `<details open>` dépliés par défaut (Gestes pratiques + 2 meilleurs créneaux aération/linge, Bilans & Apprentissage).
- **`pieces.html`** : Page dédiée au détail par pièce et capteurs en thème sombre harmonisé (`#0B101D` / pôles navigation & réglages identiques à `index.html`, tableau/cartes responsives sombres avec filtres rapides, badges condensation et confort sommeil `🌙` sur les chambres) et blocs `<details open>` dépliés par défaut pour Santé du bâti (ISO 13788, `Passoire`/`Forteresse`) & Simulateur de travaux 2R2C « Et si... ? » à calcul instantané.
- **`reco.html` & `reco.js`** : Page Plan d'Action & pilotage des équipements — Centre de Notification Direct, minuteurs d'ouverture/VMC/volets avec ajustement de durée IA, badge de mode/bâtiment, tiroir repliable par carte pour la Preuve physique 2R2C et l'Arbitrage Court Terme vs Long Terme, tiroir des actions effectuées avec preuves Avant/Après, HUD.
- **`insights.js`** : Module analytique transversal (`window.SolsticeInsights`) — bascule `Absence` + détection météo automatique 48h (`Canicule` / `Grand froid`), profils multi-bâtiments (`logement`/`ecole`/`bureau`), santé du bâti ISO 13788, classification `passoire`/`forteresse`, confort sommeil (04h sur solveur 2R2C), simulateur de travaux 2R2C, meilleurs créneaux aération & séchage linge, duo `Jardin`/`Rue` en langage clair, autonomie passive, historique local + synchronisation Supabase (`solstice_history`), apprentissage IA hybride ($\tau$, déperditions, anomalies, durées de minuteur), preuves Avant/Après et bilans mensuel/annuel.
- **`engine.js`** : Moteur physique unifié **2R2C** (nœud Air $T_a$ + nœud Masse Parois $T_m$, calibré par l'IA hybride lorsque la confiance est $\ge 25\,\%$), solveur horaire 2R2C par pièce (`simulateRoomTargetHour2R2C` pour 04h/07h), PMV Fanger ISO 7730, température radiante moyenne ($T_{mr}$), EN 16798-7, ISO 6946, potentiel de séchage, éphéméride solaire astronomique réel, auto-scan et passerelle directe optionnelle sans Make.com, synchronisation Supabase.
- **`setup.html`** : Console de configuration BEM par pièce et globale — profil bâtiment (`Nom`, `Type`, jours et heures d'occupation), intervalle d'auto-scan, URL passerelle capteurs directe sans Make.com, bloc SQL `solstice_history` & réinitialisation de l'apprentissage IA.
- **`login.html`, `style.css`, `manifest.json`, `sw.js`** : Authentification Supabase (avec « Mot de passe oublié ? »), styles globaux et service worker PWA (`solstice-v7.26`).

---

## 4. Fondations physiques & Modèle 2R2C (Invariants)
- **Terminologie utilisateur** : Toujours utiliser le terme **« Parois »** (murs, sols, plafonds) plutôt que « Murs » seul.
- **Séparation des nœuds 2R2C** :
  - **Flux rapides (`Vitres & VMC ↔ Ext.`)** : conductance $H_{\text{rapide}}$, convertie en `°C/h` sur la **capacité horaire couplée 2R2C (`cEffAirKwhPerK`)** afin que tous les flux agissant sur l'air intérieur (`Solaire`, `Parois ↔ Air`, `Vitres & VMC ↔ Ext.`) partagent la même base et s'additionnent exactement jusqu'au `Solde net` (l'équivalent sur l'air seul `cAirTotalKwhPerK` reste mentionné en infobulle).
  - **Flux lents (`Parois ↔ Ext.`)** : conductance $H_{\text{opaque}}$, convertie en `°C/h` sur la **vraie capacité thermique agrégée des matériaux** (`totalCMassWhPerK`).
  - **Couplage convectif interne (`Parois ↔ Air`)** : conductance purement convective $H_{ci}$.
- **`Tendance actuelle` (`°C/h`)** : Utilise la capacité horaire couplée 2R2C (`cEffAirKwhPerK`) afin de rester mathématiquement cohérente avec la simulation passive `Réveil demain 07h`. Les puissances exactes en Watts restent affichées au survol.
- **Zéro constante forfaitaire d'arbitrage dans le Plan d'Action** : Tous les gains PMV et financiers (`kWh`, `€`) sont calculés par solveurs physiques propres à chaque pièce et justifiés sur chaque carte via le badge `📐 Preuve physique 2R2C` :
  - Dichotomie Fanger ISO 7730 pour convertir un $\Delta \text{Clo}$ ou brassage d'air en $\Delta T_{\text{opératif}}$ équivalent réel ;
  - Norme ISO 6946 + facteur de forme sur les vrais vitrages et $\Delta R$ des volets/rideaux de la pièce ;
  - Intégration horaire astronomique et météo réelle (heures nocturnes jusqu'au lever du soleil, azimut et ensoleillement restants jusqu'au coucher) ;
  - Loi aéraulique EN 16798-7 (Phaff & De Gids) pour calculer la durée exacte d'ouverture de fenêtre par pièce (3 à 20 min) ;
  - Stratification verticale calculée selon l'émetteur de chauffage et la hauteur sous plafond.

---

## 5. Décisions Produit & Arbitrages Validés
- **Aucune cartographie de portes intérieures entre pièces** : Le modèle ne connaît pas les communications entre pièces. Les cases de portes intérieures ont été supprimées de `setup.html` et aucune action d'ouverture/fermeture de porte intérieure n'est générée (`reco.js` / `engine.js`).
- **Architecture PMV-first & Couplage des 3 actionnables (Ouvrants / VMC / Fermetures)** :
  - **Porte d'entrée PMV** : `PMV < -0,25` (Frais), `-0,25 ≤ PMV ≤ +0,30` (Neutre : aucune action thermique immédiate, uniquement alerte sanitaire hygrométrique sévère `HR > 68 %` ou `< 32 %` et anticipation 24h–48h), `PMV > +0,30` (Chaud).
  - **Humidité : HR pour la pièce, HA (g/m³) partout pour les échanges Int/Ext** : Seuils de confort/santé sur l'HR intérieure (`< 38 %`, `> 60 %`, `> 68 %`) ; toute décision d'échange d'air extérieur (fenêtres, VMC, condensation $T_{\text{rosée,ext}} < T_m - 1{,}5\,^\circ\text{C}$) compare l'Humidité Absolue ($\text{HA}_{\text{ext}}$ vs $\text{HA}_{\text{int}}$) et vérifie l'HR résultante à $T_a$.
  - **Couplage Température × HA & Nombre de fenêtres** : Free-heating (`free_heating`), Free-cooling (`free_cooling`), déshumidification (`open_win_humidity`), ré-humidification (`open_win_humidify`), pré-charge (`wall_preheat`) et décharge (`wall_precool`) des parois $T_m$ sur horizon 24h–48h (`futureHourlyForecast`), avec dimensionnement de `1` à `N_ouv` fenêtres.
  - **VMC pilotable (`marche_forcee` / `trappe`)** : Relais ou coupure selon HA et température (`vmc_boost`, `vmc_reduce` unifié prenant en compte la VMC Double Flux 85 %) + 2 cas bonus activés (`vmc_humidify` en air sec sans ouvrant, `vmc_night_cool` en free-cooling nocturne sans ouvrant).
  - **État présumé des volets & Distinction matérielle** : Volets présumés **fermés** de `coucher` à `lever + 2h` et **ouverts** de `lever + 2h` à `coucher`, surchargés par la dernière action validée du jour (`shutter_close`, `shutter_reopen_shade`, `shutter_open_night`, `sun_heat`, `shutter_close_night`, `anticipate_sun`). Distinction stricte entre fermetures isolantes (`roulant_*`, `battant_bois`, `persienne`), `store_banne` (solaire pur, jamais fermé la nuit en hiver) et protections intérieures (`rideau_interieur`, `store_interieur`).
- **Actionnables réellement équipés & Zéro doublon** : Exclusivité mutuelle stricte par équipement et par pièce (aucun doublon entre court terme immédiat et anticipation 24h–48h sur les mêmes ouvrants/fermetures). Focus exclusif sur les **3 actionnables** (**Ouvrants / Fenêtres**, **VMC pilotable**, **Fermetures & Protections solaires**) : toutes les actions d'habillement (`clothing_adjust_*`), chauffage/régulation (`heating_*`, `floor_inertia`, `bedroom_temp`), brasseur d'air (`fan_*`) et climatisation (`cooling_setpoint_eco`) ont été supprimées.
- **Pièces sans fenêtre & Espaces tampons (`Cave`, `Garage`, pièces aveugles)** : Lorsque `windows.length === 0`, aucune fermeture ni fenêtre n'est supposée (`hasSolarProtection = false`, `hasNightInsulation = false`, `realWindowAreaM2 = 0`). Les espaces tampons non chauffés (`isBuffer`) n'émettent aucune action confort PMV ni volet, uniquement une alerte hygrométrique sévère (`HR > 68 %` avec `HA_ext < HA_int`) si réellement équipés d'ouvrant ou VMC pilotable.
- **Bien-être et lumière naturelle en journée** : Ne jamais recommander de fermer les volets en journée fraîche par temps gris.
- **Arbitrage Court Terme ↔ Long Terme intégré par action** : La carte d'arbitrage globale permanente est masquée (`#arbitrage-card-container` caché). Chaque carte d'action affiche directement sa **Vision Court Terme (< 1h)** et sa **Vision Long Terme (24h–48h)** (`buildActionArbitrageHtml`) afin que l'utilisateur arbitre uniquement lorsqu'une action concrète est proposée.
- **Réactivité & Minuteurs généralisés** : Récompense combinée PMV + € pondérée par la rapidité d'exécution ; minuteurs temps réel avec alerte sonore et notification navigateur pour toutes les actions temporaires (Fenêtres, VMC temporaire, Fermetures solaires côté exposé).

---

## 6. Journal des grandes étapes réalisées
- **2026-12-07 (Référence initiale `GEMINI.md`)** :
  - Modèle dynamique **2R2C** complet (`engine.js`, `setup.html`, `reco.js`, `pieces.html`, `index.html`).
  - Refonte de la page de synthèse (`index.html`) avec coupe architecturale CAD SVG HD, panneau diagnostic unifié (`Tendance`, `Effort de chauffe 24h`, `Réveil demain 07h`, actions prioritaires) et séparation de `pieces.html`.
  - Refonte complète du Plan d'Action (`reco.html`, `reco.js`) : bandeau de notification directe sur Synthèse et Plan d'Action, cartes visuelles par équipement, Carte d'Arbitrage Court/Long terme, 18 actions sans doublon, solveurs physiques 2R2C/Fanger/EN 16798-7/ISO 6946 sans constantes forfaitaires, déduction de l'appoint thermostatique sur la cagnotte.
  - Création et synchronisation de `GEMINI.md` entre `FEBONCHEMOI` et `SOLSTICE`.
- **2026-12-07 (Logigramme unifié PMV-first des 3 actionnables couplés)** :
  - Enrichissement de `engine.js` : helpers `calculateDewPoint`, `calculateEquivalentIndoorRH`, `getOpenableWindowsSummary`, `getShutterCapabilities` (exclusion du `store_banne` en isolation nocturne), mise à jour de `calculateDifferentialVentilation` (comparaison 100 % HA + point de rosée), `evaluateSimulatedPMV`, `getRoomActionNudge` (aligné avec `tStruct`) et `updateLiveActionNotificationBanner`.
  - Refonte de `reco.js` : arbre de décision unifié PMV-first (`isColdPmv` / `isHotPmv` / `isNeutralPmv`), analyseur météo 24h–48h (`analyzeForecast48h`), état présumé des volets (`lever + 2h` ↔ `coucher` + mémoire du jour), nouvelles actions (`free_heating`, `open_win_humidify`, `wall_preheat`, `wall_precool`, `vmc_reduce`, `vmc_humidify`, `vmc_night_cool`, `shutter_reopen_shade`, `shutter_open_night`), généralisation des minuteurs (`TIMED_ACTIONS_META`) aux 3 actionnables et validation V8 sur 10 scénarios 4 saisons sans doublon.
- **2026-12-07 (Recentrage 3 actionnables, correction Cave/Garage & arbitrage par action)** :
  - Suppression complète des actions habillement, chauffage/régulation, brasseur d'air et climatisation (`reco.js` + fallback `clothing_adjust_warm` supprimé de `updateLiveActionNotificationBanner` dans `engine.js`), avec purge des anciennes clés en `localStorage`.
  - Correction des pièces sans fenêtre (`windows.length === 0 => 0 volet, 0 fenêtre`) dans `getShutterCapabilities`, `evaluateSimulatedPMV` et `reco.js`, et filtrage des espaces tampons `isBuffer` (`Cave`, `Garage`) dans `getRoomActionNudge` et `reco.js`.
  - Remplacement de la carte d'arbitrage globale par l'arbitrage **Vision Court Terme (< 1h)** vs **Vision Long Terme (24h–48h)** intégré directement dans chaque carte d'action (`buildActionArbitrageHtml`) et validation V8 sur 12 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-07 (Définition de la feuille de route & orientation UX)** :
  - Cadrage des prochaines phases d'évolution : priorité à l'allègement visuel (`index.html`, `reco.html`), suivi d'historique et apprentissage par pièce (preuve avant/après, IA sur capteurs), santé du bâti (ISO 13788, simulateur de travaux), outils quotidiens et préparation multi-bâtiments/changement de capteurs.
- **2026-12-07 (Déploiement complet des Phases 1 à 4 & module `insights.js`)** :
  - **Phase 1 (Allègement visuel & UX rapide)** : repliage progressif `<details>` sur `index.html` (synthèse détaillée, repères pratiques, frise 48h, bilans IA) et `reco.html` (arbitrage/preuve 2R2C par action et actions effectuées + preuves) ; ajout des filtres rapides sur `pieces.html` et du lien « Mot de passe oublié ? » sur `login.html`.
  - **Phase 2 (Santé du bâti & Outils du quotidien)** : création de `insights.js` intégrant le radar condensation/moisissures (ISO 13788), l'indice `passoire`/`forteresse`, le confort de sommeil en chambres, le simulateur de travaux « Et si... ? » sur 2R2C, la frise horaire 24h–48h, le duo `Jardin`/`Rue` (soleil capté en W/kWh et alerte gel/givre), le compte à rebours d'autonomie thermique et les 4 modes contextuels (`normal`, `absence`, `canicule`, `grand_froid`).
  - **Phase 3 (Historique, IA hybride & Preuves Avant/Après)** : enregistrement périodique local + table SQL `solstice_history` (Supabase), estimation nocturne du $\tau$ réel et calibration dynamique dans `engine.js` lorsque la confiance atteint $\ge 25\,\%$, mesure Avant/Après réelle des actions avec ajustement automatique de la durée des minuteurs par pièce/action, et bilans 30 jours / annuel.
  - **Phase 4 (Multi-bâtiments, Auto-Scan & Capteurs magnétiques)** : configuration du profil bâtiment (`logement`/`ecole`/`bureau`), horaires/jours d'occupation, auto-scan périodique et passerelle capteurs directe sans Make.com dans `setup.html`/`engine.js`/`reco.js`, plus prise en compte optionnelle de l'état réel via capteurs magnétiques (`actualShutterClosed` / `actualWindowOpen`). Mise à jour `sw.js` (`solstice-v7.20`) et validation V8 complète sur 18 scénarios + 13 contrôles syntaxiques (`ALL_TESTS_PASSED`).
- **2026-12-08 (Persistance long terme bidirectionnelle Supabase & Super Scan)** :
  - **Table `solstice_history` créée & SQL durci** : index `(house_id, recorded_at DESC)` et politique RLS avec casts `::text` (`hm.user_id::text = auth.uid()::text`) dans `getSupabaseHistorySql()`.
  - **Synchro bidirectionnelle complète (`insights.js`, `engine.js`, `reco.js`)** : écriture forcée (`force: true`, délai min 60s) et `house_id` dynamique dès chaque **Super Scan** (`synchroniserTouteLaMaison`), relecture au démarrage (`hydrateHistoryFromCloud`) reconstruisant l'historique local + `SOLSTICE_DAILY_STATS` + calibration IA sur tout nouvel appareil, et synchronisation de l'état IA / preuves Avant/Après (`__AI_STATE__` via `exportCloudAIState`/`importCloudAIState`) dans `solstice_store`.
  - **Tests & SW** : `sw.js` passé à `solstice-v7.21` et suite V8 validée sur 19 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-09 (Ergonomie Synthèse, Garde-fou Cuisine, Réveil 07h 2R2C, Tuiles IA & Filtres Pièces)** :
  - **Synthèse (`index.html`)** : en-tête regroupé en capsule de navigation distincte du `⚡ Super Scan`, remplacement des 4 boutons de mode par un menu déroulant `#house-mode-select`, déplacement de `#box-room-extremes` (`Top confort` / `Point d'attention`) sous le dessin de la maison, et suppression des 4 indicateurs de score de séchage sur/sous la maison.
  - **Garde-fou thermique (`reco.js`, `engine.js`)** : `isHotPmv` exige désormais `(ta >= 22.0 || tStruct >= 22.5)` en plus de `PMV > +0.30` pour éviter toute demande de surventilation/refroidissement dans une pièce fraîche active (ex. cuisine à `17,6 °C` et `PMV +0,32`).
  - **Cohérence 2R2C Réveil 07h par pièce (`engine.js`, `insights.js`)** : ajout de `simulateRoomWakeup07h2R2C` reproduisant le solveur horaire 2R2C complet (parois, météo 24h et gains solaires/internes) dans `buildTimeline48h`.
  - **Tuiles IA & Filtres `pieces.html` (`insights.js`, `engine.js`)** : libellés clarifiés des 4 tuiles de bilans IA et correction complète de `applyPiecesFilter` (`comfort_warn`, `condensation`, `passoire`, `forteresse`, `bedrooms` avec détection sur nom ou usage).
  - **Tests & SW** : `sw.js` passé à `solstice-v7.22` et suite V8 validée sur 20 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-09 (Automatisation météo Canicule/Grand froid, Sommeil 04h sur 2R2C & Option A)** :
  - **Régimes météo automatiques (`insights.js`, `index.html`, `reco.js`)** : suppression du sélecteur manuel de `Canicule` et `Grand froid` au profit d'un simple interrupteur `🧳 Absence` (`toggleAbsenceMode`) et d'une détection automatique sur les prévisions 48h (`detectAutoWeatherRegime` + `getEffectiveHouseMode`) affichant `#weather-regime-badge` uniquement lors des épisodes extrêmes.
  - **Confort de sommeil (Option A + solveur 2R2C)** : généralisation de `simulateRoomTargetHour2R2C` dans `engine.js` pour projeter `04h00` en modèle 2R2C dans `calculateSleepComfort` ; suppression de l'indice sommeil du tiroir *Santé du bâti* (`pieces.html`) au profit de badges discrets `🌙 XX/100` sur les lignes des chambres (`pieces.html` / `engine.js`) et dans le bloc `Réveil demain 07h par pièce` (`index.html` / `insights.js`).
  - **Tests & SW** : `sw.js` passé à `solstice-v7.23` et suite V8 validée sur 21 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-09 (Base couplée 2R2C unifiée pour les flux d'air `Vitres & VMC`)** :
  - **`engine.js`** : passage de `depRate` / `condRate` (`Vitres & VMC ↔ Ext.`) sur la même capacité couplée 2R2C (`cEffAirKwhPerK`) que `solRate`, `wallRate` et `netRate`, avec mention secondaire *(air seul sans inertie)* et remplacement de « Murs » par « Parois » dans l'infobulle `Solde net`.
  - **Tests & SW** : `sw.js` passé à `solstice-v7.24` et suite V8 validée sur 21 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-09 (Refonte grand public & modernisation visuelle de `index.html`)** :
  - **En-tête & bandeau supérieur (`index.html`)** : titre renommé en `SOLSTICE | Synthèse du bâtiment` avec sous-titre grand public, capsule de navigation pages distincte du `⚡ Super Scan`, pôle Statut en lecture seule (`#heating-season-badge`, `#weather-regime-badge`, `#building-profile-badge`) séparé du pôle Réglages (ville + toggle switches `🧳 Absence` et `🧱 Pièces tampons`).
  - **Panneau diagnostic & lisibilité (`index.html`, `engine.js`, `insights.js`)** : synthèse textuelle `#txt-summary` remontée sous le titre, carte `#box-heating-effort` adaptée hors saison de chauffe (`Chaleur à évacuer`, `Rafraîchissement naturel`, `Équilibre passif`), carte `#box-wakeup-forecast` simplifiée à la seule température de l'air sans sous-texte, suppression de `Soleil capté` et du sigle `Td` dans `analyzeOutdoorDuo` / `#compact-autonomy-strip`, retrait visuel de la feuille de route volets par façade et du réveil par pièce dans `#timeline-48h-container` (en conservant les données dans `buildTimeline48h()`), et blocs `<details open>` dépliés par défaut.
  - **Tests & SW** : `sw.js` passé à `solstice-v7.25` et suite V8 validée sur 21 scénarios (`ALL_TESTS_PASSED`).
- **2026-12-09 (Créneaux `Demain` / `J+2` & Harmonisation visuelle sombre de `pieces.html`)** :
  - **Créneaux calendaires (`insights.js`)** : calcul de la différence de jours calendaires dans `buildTimeline48h` pour afficher `(Demain)` ou `(J+2)` dès qu'un créneau bascule après minuit (même à moins de 24h d'écart).
  - **Harmonisation visuelle & ergonomie (`pieces.html`, `style.css`, `engine.js`, `insights.js`)** : passage de `pieces.html` au thème sombre `#070B14`/`#0B101D` aligné sur `index.html` (capsule navigation, pôles État/Réglages, chips et filtres sombres, cartes mobiles `.solstice-dark-page` dans `style.css`), dépliage par défaut (`<details open>`) des blocs Santé du bâti et Simulateur de travaux, et suppression du bouton redondant `🔬 Simuler sur 2R2C` (calcul instantané sur changement de liste).
  - **Tests & SW** : `sw.js` passé à `solstice-v7.26` et suite V8 validée sur 21 scénarios (dont test calendaire à 22h30 → `12h00 (Demain)`, `ALL_TESTS_PASSED`).

---

## 7. Feuille de route produit validée & Orientations UX (État actuel)
- **Principe UX impératif — Lisibilité & Modernité (Appliqué)** : `index.html` (Synthèse du bâtiment) distingue visuellement navigation, statut et réglages, utilise un vocabulaire accessible sans sigles techniques, et présente les synthèses dépliées par défaut tout en gardant la possibilité de les replier ; `reco.html` isole l'arbitrage/preuve 2R2C dans des tiroirs par action.
- **Éléments explicitement exclus** :
  - Aucune calibration ou contrainte basée sur les factures/dépenses énergétiques réelles des habitants.
  - Aucun bouton manuel d'état des volets ni passerelle domotique d'actionnement.
- **Fonctionnalités déployées (Phases 1 à 4 + Synchro Cloud)** :
  - **Historique, Apprentissage & IA sur capteurs** : synchronisation bidirectionnelle complète (`solstice_history` + `__AI_STATE__` dans `solstice_store`), schéma SQL durci dans `setup.html`, recalibration 2R2C multi-appareils et bilans mensuel/annuel.
  - **Évolution future différée** : Edge Function Supabase + cron serveur 24h/24 (pour collecte nocturne sans navigateur ouvert), envisagée ultérieurement lors de l'abandon de Make.com.
  - **Santé du bâti & Diagnostic** : radar ISO 13788, `passoire` vs `forteresse` et simulateur de travaux 2R2C intégrés dans `pieces.html` ; confort sommeil Option A intégré sur les chambres (`pieces.html` avec projection 04h sur solveur 2R2C).
  - **Outils du quotidien** : bascule `Absence` + détection météo auto `Canicule`/`Grand froid`, autonomie sans chauffage, Météo Jardin en langage clair et meilleurs créneaux aération/séchage intégrés dans `index.html`.
  - **Architecture & Multi-bâtiments** : auto-scan configurable, URL passerelle capteurs directe (pour transition hors Make.com) et profils `logement`/`ecole`/`bureau` dans `setup.html`.
- **Compatibilité capteurs magnétiques** : `engine.js` et `reco.js` consomment déjà `actualShutterClosed` et `actualWindowOpen` s'ils sont fournis par un capteur magnétique, sans obligation matérielle immédiate.
