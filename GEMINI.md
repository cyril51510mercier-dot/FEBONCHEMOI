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
   - Les dossiers `C:\Users\cyril.mercier\FEBONCHEMOI` et `C:\Users\cyril.mercier\SOLSTICE` doivent **toujours** rester strictement identiques octet par octet pour tous les fichiers de l'application (`index.html`, `pieces.html`, `reco.html`, `reco.js`, `engine.js`, `setup.html`, `style.css`, `login.html`, `manifest.json`, `sw.js`, `GEMINI.md`).
   - Après chaque série de modifications, copier les fichiers modifiés vers `C:\Users\cyril.mercier\SOLSTICE\` et vérifier l'égalité stricte avec `Get-FileHash -Algorithm SHA256`.
   - **Ne pas supprimer** le sous-dossier `C:\Users\cyril.mercier\SOLSTICE\archive_anciennes_versions`.
3. **Zéro Git en CLI** : Ne **jamais** exécuter `git commit` ou `git push` en ligne de commande (l'utilisateur gère ses commits et push via GitHub Desktop).
4. **Mise à jour obligatoire de `GEMINI.md`** : À la fin de **chaque développement ou décision produit significative**, mettre à jour ce fichier (état actuel, nouvelles fonctionnalités, arbitrages validés, entrée dans le journal des évolutions) puis le synchroniser dans `SOLSTICE`.

---

## 3. Cartographie des fichiers
- **`index.html`** : Page de Synthèse globale — coupe architecturale CAD SVG HD, bandeau de notification directe des actions (`#live-action-notification-bar` + pastille `#nav-action-badge`), panneau unifié *« Diagnostic & évolution thermique de votre maison »* (synthèse narrative, Tendance actuelle en `°C/h` + Watts au survol, Effort de chauffe sur 24h, Réveil demain 07h, cartes pratiques Volets / Séchage / Tenue).
- **`pieces.html`** : Page dédiée au détail par pièce et capteurs (tableau/cartes par pièce accessible depuis `index.html` et `reco.html`).
- **`reco.html` & `reco.js`** : Page Plan d'Action & pilotage des équipements — Centre de Notification Direct (`#live-reco-notification-hub`), minuteurs d'ouverture de fenêtre avec alerte sonore et notification navigateur, **Carte d'Arbitrage Court Terme vs Long Terme**, cartes visuelles d'actionnables groupées avec pilules Confort/Économie/Preuve physique, HUD (Maîtrise Confort, PMV mesuré vs simulé, Économies & Cagnotte, Éco-Score XP).
- **`engine.js`** : Moteur physique unifié **2R2C** (nœud Air $T_a$ + nœud Masse Parois $T_m$), PMV Fanger ISO 7730, température radiante moyenne ($T_{mr}$), EN 16798-7 (débit naturel d'ouverture des fenêtres), ISO 6946 (température de surface vitrée), potentiel de séchage (vent + HR + crépuscule/nuit/rosée), éphéméride solaire astronomique réel, synchronisation Supabase.
- **`setup.html`** : Console de configuration BEM par pièce (usages, géométrie, matériaux/isolations, adjacences, fenêtres détaillées, équipements chauffage/clim/VMC/brassage, source d'énergie, saison de chauffe).
- **`login.html`, `style.css`, `manifest.json`, `sw.js`** : Authentification Supabase, styles globaux et service worker PWA.

---

## 4. Fondations physiques & Modèle 2R2C (Invariants)
- **Terminologie utilisateur** : Toujours utiliser le terme **« Parois »** (murs, sols, plafonds) plutôt que « Murs » seul.
- **Séparation des nœuds 2R2C** :
  - **Flux rapides (`Vitres & VMC ↔ Ext.`)** : conductance $H_{\text{rapide}}$, convertie en `°C/h` sur la **capacité propre de l'air seul** (`cAirTotalKwhPerK`, sans la capacité thermique des parois).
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

---

## 7. Feuille de route produit validée & Orientations UX
- **Principe UX impératif — Allègement visuel** : `index.html` (Synthèse) et `reco.html` (Plan d'Action) affichent actuellement trop d'informations simultanément. Tout développement futur doit privilégier une interface épurée à lecture progressive (vue essentielle immédiatement lisible + détails techniques/statistiques dans des blocs dépliables ou onglets/pages dédiés).
- **Éléments explicitement exclus** :
  - Aucune calibration ou contrainte basée sur les factures/dépenses énergétiques réelles des habitants.
  - Aucun bouton manuel d'état des volets ni passerelle domotique d'actionnement.
- **Fonctionnalités retenues (à planifier par phases)** :
  - **Historique, Apprentissage & IA sur capteurs** : enregistrement périodique dans Supabase pour apprendre le comportement thermique réel de chaque pièce au fil des saisons ; preuve « Avant / Après » des actions pour optimiser leur durée selon l'efficacité mesurée ; bilans mensuel et annuel ; apprentissage IA sur données capteurs pour orienter l'aide à la décision et les remontées utilisateur pertinentes.
  - **Santé du bâti & Diagnostic** : radar risque condensation et moisissures (ISO 13788) ; décomposition des pertes par pièce (classement « pièce passoire » vs « pièce forteresse ») ; simulateur de travaux « Et si... ? » sur le modèle 2R2C.
  - **Outils du quotidien** : frise horaire 24h–48h, indice confort de sommeil (chambres), exploitation avancée du duo `Jardin` / `Rue` (soleil capté, alerte gel/givre), compte à rebours d'autonomie thermique, modes contextuels (Absence/Vacances, Canicule/Vague de froid).
  - **Architecture, Capteurs & Confort d'usage** : scan automatique (avec évolution prévue vers de nouveaux capteurs sans Make.com) ; lien « Mot de passe oublié ? » sur `login.html` ; filtres rapides sur `pieces.html` ; préparation du mode multi-bâtiments (écoles, bureaux, etc.).
- **Piste lointaine à garder compatible (sans engagement)** : capteurs magnétiques d'ouverture sur ouvrants et fermetures (garder le modèle prêt à consommer un état ouvert/fermé réel si installé ultérieurement).
