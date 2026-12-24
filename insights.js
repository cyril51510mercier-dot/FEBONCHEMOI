// ============================================================================
// SOLSTICE INSIGHTS — PHASES 1 à 4
// Santé du Bâti (ISO 13788), Outils Quotidiens, Historique & Apprentissage IA,
// Preuve Avant/Après, Simulateur de Travaux 2R2C, Modes & Multi-Bâtiments
// ============================================================================

(function() {
    const STORAGE_MODE = 'SOLSTICE_HOUSE_MODE';
    const STORAGE_DISPLAY_MODE = 'SOLSTICE_DISPLAY_MODE';
    const STORAGE_DEMO_MODE = 'SOLSTICE_DEMO_MODE';
    const STORAGE_REAL_BACKUP = 'SOLSTICE_REAL_BACKUP';
    const STORAGE_DEMO_RETURN_URL = 'SOLSTICE_DEMO_RETURN_URL';
    const STORAGE_CHART_PERIOD = 'SOLSTICE_CHART_PERIOD';
    const STORAGE_CHART_ROOM = 'SOLSTICE_CHART_ROOM';
    const STORAGE_CHART_ZOOM = 'SOLSTICE_CHART_ZOOM';
    const STORAGE_HISTORY = 'SOLSTICE_HISTORY_LOG';
    const STORAGE_DAILY = 'SOLSTICE_DAILY_STATS';
    const STORAGE_AI_MODEL = 'SOLSTICE_AI_MODEL';
    const STORAGE_PROOFS = 'SOLSTICE_ACTION_PROOFS';
    const STORAGE_AI_ANOMALIES = 'SOLSTICE_AI_ANOMALIES';
    const STORAGE_OCCUPANCY_STATUS = 'SOLSTICE_OCCUPANCY_STATUS';
    const STORAGE_NOTIF_PREFS = 'SOLSTICE_NOTIF_PREFS';
    const STORAGE_NOTIF_LOG = 'SOLSTICE_NOTIF_LOG';
    const STORAGE_NOTIF_DECISIONS = 'SOLSTICE_NOTIF_DECISIONS';
    const STORAGE_NOTIF_ENGAGEMENT = 'SOLSTICE_NOTIF_ENGAGEMENT';
    const STORAGE_SENSOR_ACK = 'SOLSTICE_SENSOR_ACK';
    const STORAGE_ROOM_PREFS = 'SOLSTICE_ROOM_PREFS';
    const STORAGE_HERO_SNOOZE = 'SOLSTICE_HERO_SNOOZE';
    const STORAGE_ONBOARDING_DONE = 'SOLSTICE_ONBOARDING_DONE';
    const STORAGE_GESTURE_EVENTS = 'SOLSTICE_GESTURE_EVENTS';
    const STORAGE_GESTURE_LABELS = 'SOLSTICE_GESTURE_LABELS';
    const STORAGE_FIDELITY_PREDS = 'SOLSTICE_WAKEUP_PREDS';
    const MAX_HISTORY_POINTS = 672; // ~14 jours à 30 min
    const DEMO_BACKUP_KEYS = [
        'HOUSE_CONFIG', 'SOLSTICE_DONNEES_HABITAT', 'SOLSTICE_ENV_DATA',
        'SOLSTICE_SELECTION_PIECES', 'SOLSTICE_HISTORY_LOG', 'SOLSTICE_DAILY_STATS',
        'SOLSTICE_AI_MODEL', 'SOLSTICE_ACTION_PROOFS', 'SOLSTICE_AI_ANOMALIES',
        'SOLSTICE_CHECKED_RECOS', 'SOLSTICE_RECO_LIFECYCLE', 'SOLSTICE_HOURLY_FORECAST',
        'SOLSTICE_FUTURE_FORECAST', 'SOLSTICE_HOUSE_MODE', 'SOLSTICE_HEATING_MODE', 'SOLSTICE_INCLUDE_BUFFER',
        'SOLSTICE_OCCUPANCY_STATUS', 'SOLSTICE_NOTIF_PREFS', 'SOLSTICE_NOTIF_LOG',
        'SOLSTICE_NOTIF_DECISIONS', 'SOLSTICE_NOTIF_ENGAGEMENT', 'SOLSTICE_SENSOR_ACK',
        'SOLSTICE_ROOM_PREFS', 'SOLSTICE_HERO_SNOOZE', 'SOLSTICE_ONBOARDING_DONE',
        'SOLSTICE_GESTURE_EVENTS', 'SOLSTICE_GESTURE_LABELS', 'SOLSTICE_WAKEUP_PREDS',
        'outdoorTemp', 'outdoorHumidity', 'outdoorWind', 'outdoorWindDeg', 'sunshineStatus', 'location',
        'SOLSTICE_LAT', 'SOLSTICE_LON', 'SOLSTICE_EPHEMERIS',
        'SOLSTICE_CHART_PERIOD', 'SOLSTICE_CHART_ROOM', 'SOLSTICE_CHART_ZOOM',
        'SOLSTICE_ACTIVE_HOUSE_ID', 'SOLSTICE_LAST_LOADED_HOUSE_ID'
    ];

    function safeJsonGet(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function safeJsonSet(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
            return true;
        } catch (e) {
            return false;
        }
    }

    function calcAH(ta, rh) {
        if (window.SolsticeEngine?.calculateAbsoluteHumidity) {
            return window.SolsticeEngine.calculateAbsoluteHumidity(ta, rh);
        }
        const pSat = 6.112 * Math.exp((17.67 * ta) / (ta + 243.5));
        return (216.7 * pSat * (rh / 100)) / (ta + 273.15);
    }

    function calcDewPoint(ta, rh) {
        if (window.SolsticeEngine?.calculateDewPoint) {
            return window.SolsticeEngine.calculateDewPoint(ta, rh);
        }
        const safeRh = Math.max(1, Math.min(100, rh));
        const gamma = ((17.67 * ta) / (ta + 243.5)) + Math.log(safeRh / 100);
        return parseFloat(((243.5 * gamma) / (17.67 - gamma)).toFixed(1));
    }

    function getEngine() {
        return window.SolsticeEngine || {};
    }

    function isOutdoorOrBuffer(nom, zoneCfg, includeBuffer = false) {
        const eng = getEngine();
        if (eng.isOutdoorZone && eng.isOutdoorZone(nom, zoneCfg)) return true;
        const low = (nom || '').toLowerCase();
        if (low.includes('jardin') || low.includes('rue') || low.includes('extér') || low.includes('exter')) return true;
        if (!includeBuffer) {
            if (eng.isBufferZone && eng.isBufferZone(nom, zoneCfg)) return true;
            if (low.includes('cave') || low.includes('garage') || low.includes('cellier') || low.includes('grenier')) return true;
        }
        return false;
    }

    // ========================================================================
    // 1. MODES CONTEXTUELS, AFFICHAGE SIMPLE/EXPERT & PROFIL MULTI-BÂTIMENTS
    // ========================================================================
    const VALID_MODES = ['normal', 'absence', 'canicule', 'grand_froid'];

    function getDisplayMode() {
        const m = localStorage.getItem(STORAGE_DISPLAY_MODE);
        return (m === 'expert') ? 'expert' : 'simple';
    }

    function isExpertMode() {
        return getDisplayMode() === 'expert';
    }

    function isExpertAccount() {
        if (isDemoMode()) return false;
        try {
            const flag = localStorage.getItem('SOLSTICE_USER_IS_EXPERT');
            if (flag === '1') return true;
            if (typeof window !== 'undefined' && Array.isArray(window.__SOLSTICE_USER_HOUSES__) && window.__SOLSTICE_USER_HOUSES__.length > 0) {
                const expertRoles = new Set(['admin', 'expert', 'installateur', 'installer', 'owner', 'superadmin']);
                const clientOnlyRoles = new Set(['member', 'client', 'habitant', 'viewer', 'user', 'guest']);
                const houses = window.__SOLSTICE_USER_HOUSES__;
                if (houses.length > 1) return true;
                if (houses.some(h => expertRoles.has(String(h?.role || '').trim().toLowerCase()))) return true;
                if (houses.every(h => clientOnlyRoles.has(String(h?.role || '').trim().toLowerCase()))) return false;
            }
            if (flag === '0') return false;
            return true;
        } catch (e) {}
        return true;
    }

    function syncSettingsModalVisibility() {
        if (typeof document === 'undefined') return;
        const isExpAcc = isExpertAccount();
        document.querySelectorAll('[data-expert-only="1"]').forEach(el => {
            el.style.display = isExpAcc ? '' : 'none';
        });
        const fleetHdrBtn = document.getElementById('setup-fleet-nav-btn');
        if (fleetHdrBtn) fleetHdrBtn.style.display = isExpAcc ? '' : 'none';
    }

    function renderUnifiedContextSubbar(houseConfigOpt = null, envDataOpt = null) {
        if (typeof document === 'undefined') return;
        syncSettingsModalVisibility();
        const bar = document.getElementById('solstice-context-subbar');
        if (!bar) return;
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const bp = getBuildingProfile(cfg);
        const houseName = bp.buildingName || 'Habitat principal';
        const isAbs = (getHouseMode() === 'absence');
        const eng = getEngine();
        const isHeating = (typeof eng.isHeatingSeasonActive === 'function')
            ? Boolean(eng.isHeatingSeasonActive())
            : (cfg.global?.forcedSeason === 'heating' || cfg.global?.heatingSeasonActive === true);
        const autoRegime = detectAutoWeatherRegime(null, envDataOpt || {});
        const regimeHtml = autoRegime.regime === 'canicule'
            ? `<span class="px-2 py-0.5 rounded-full bg-rose-950/75 border border-rose-500/45 text-rose-200 text-[10.5px] font-extrabold">${autoRegime.label}</span>`
            : (autoRegime.regime === 'grand_froid'
                ? `<span class="px-2 py-0.5 rounded-full bg-sky-950/75 border border-sky-400/45 text-sky-200 text-[10.5px] font-extrabold">${autoRegime.label}</span>`
                : '');
        const bIco = bp.buildingType === 'ecole' ? '🏫' : (bp.buildingType === 'bureau' ? '🏢' : '🏠');
        const switcherWrap = document.getElementById('house-switcher-wrap');
        const switcherVisible = Boolean(switcherWrap && switcherWrap.style && switcherWrap.style.display !== 'none' && switcherWrap.style.display !== '');
        const target = document.getElementById('solstice-context-subbar-content') || bar;
        const houseNameHtml = switcherVisible
            ? ''
            : `<span class="inline-flex items-center gap-1.5 font-bold text-slate-200">${bIco} <span>${houseName}</span></span><span class="text-slate-700" aria-hidden="true">•</span>`;
        target.innerHTML = `
            ${houseNameHtml}
            <button type="button" onclick="window.SolsticeInsights?.toggleAbsenceMode(window.SolsticeInsights?.getHouseMode?.() !== 'absence'); window.SolsticeInsights?.renderUnifiedContextSubbar?.();" class="bg-transparent border-0 p-0 cursor-pointer font-bold ${isAbs ? 'text-amber-300' : 'text-emerald-300'} hover:underline">${isAbs ? '🧳 Absent' : '🏠 Présent'}</button>
            <span class="text-slate-700" aria-hidden="true">•</span>
            <span class="inline-flex items-center gap-1 font-semibold ${isHeating ? 'text-amber-200/90' : 'text-emerald-200/90'}">${isHeating ? '🔥 Saison de chauffe active' : '🌿 Hors saison de chauffe'}</span>
            ${regimeHtml}
        `;
        bar.style.display = 'flex';
    }

    function applyDisplayModeClass(mode) {
        const isExp = (mode === 'expert');
        if (typeof document !== 'undefined' && document.body && document.body.classList) {
            document.body.classList.toggle('solstice-expert-mode', isExp);
            document.body.classList.toggle('solstice-simple-mode', !isExp);
        }
        if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
            const cb = document.getElementById('expert-mode-checkbox');
            if (cb) cb.checked = isExp;
        }
        return isExp ? 'expert' : 'simple';
    }

    function setDisplayMode(mode) {
        const clean = (mode === 'expert') ? 'expert' : 'simple';
        localStorage.setItem(STORAGE_DISPLAY_MODE, clean);
        return applyDisplayModeClass(clean);
    }

    function toggleExpertMode(isExpert) {
        setDisplayMode(isExpert ? 'expert' : 'simple');
        if (typeof window.recalculerToutLeDashboard === 'function') {
            window.recalculerToutLeDashboard();
        } else if (typeof window.solsticeRefreshReco === 'function') {
            window.solsticeRefreshReco();
        } else if (window.SolsticeInsights && typeof window.SolsticeInsights.refreshIndex === 'function') {
            window.SolsticeInsights.refreshIndex();
        }
    }

    function getHouseMode() {
        const m = localStorage.getItem(STORAGE_MODE) || 'normal';
        return VALID_MODES.includes(m) ? m : 'normal';
    }

    function setHouseMode(mode) {
        const clean = VALID_MODES.includes(mode) ? mode : 'normal';
        localStorage.setItem(STORAGE_MODE, clean);
        return clean;
    }

    function detectAutoWeatherRegime(forecastListOpt = null, envDataOpt = null) {
        const slots = (Array.isArray(forecastListOpt) && forecastListOpt.length > 0)
            ? forecastListOpt
            : (Array.isArray(window.futureHourlyForecast) && window.futureHourlyForecast.length > 0
                ? window.futureHourlyForecast
                : safeJsonGet('SOLSTICE_FUTURE_FORECAST', []));
        const tNow = (envDataOpt && typeof envDataOpt.t_ext === 'number' && !isNaN(envDataOpt.t_ext)) ? envDataOpt.t_ext : null;
        const slots48 = Array.isArray(slots) ? slots.slice(0, 48) : [];
        const slots24 = Array.isArray(slots) ? slots.slice(0, 24) : [];

        const temps48 = slots48.map(s => (typeof s?.temp === 'number' ? s.temp : (typeof s?.t === 'number' ? s.t : null))).filter(v => v !== null && !isNaN(v));
        const temps24 = slots24.map(s => (typeof s?.temp === 'number' ? s.temp : (typeof s?.t === 'number' ? s.t : null))).filter(v => v !== null && !isNaN(v));
        const nightTemps = slots24
            .filter(s => typeof s?.hour === 'number' && (s.hour >= 22 || s.hour <= 6))
            .map(s => (typeof s?.temp === 'number' ? s.temp : (typeof s?.t === 'number' ? s.t : null)))
            .filter(v => v !== null && !isNaN(v));

        const tExtMax48h = temps48.length ? Math.max(...temps48) : (tNow ?? 15);
        const tExtMin48h = temps48.length ? Math.min(...temps48) : (tNow ?? 15);
        const tExtMinNight = nightTemps.length ? Math.min(...nightTemps) : tExtMin48h;
        const avg24h = temps24.length ? (temps24.reduce((a, b) => a + b, 0) / temps24.length) : (tNow ?? 15);

        if (tExtMax48h >= 30.0 || (nightTemps.length > 0 && tExtMinNight >= 20.0) || (tNow !== null && tNow >= 30.0)) {
            return {
                regime: 'canicule',
                label: '🔥 Vigilance Canicule',
                reason: `Pic prévu ${Math.max(tExtMax48h, tNow ?? -99).toFixed(0)} °C (nuit min ${tExtMinNight.toFixed(0)} °C)`
            };
        }
        if (tExtMin48h <= 0.0 || (temps24.length > 0 && avg24h <= 3.0) || (tNow !== null && tNow <= 0.0)) {
            return {
                regime: 'grand_froid',
                label: '❄️ Vigilance Grand froid',
                reason: `Min prévu ${Math.min(tExtMin48h, tNow ?? 99).toFixed(0)} °C (moy. 24h ${avg24h.toFixed(1)} °C)`
            };
        }
        return {
            regime: 'normal',
            label: '🏠 Normal',
            reason: 'Météo tempérée sur les prochaines 48h'
        };
    }

    function getEffectiveHouseMode(forecastListOpt = null, envDataOpt = null) {
        const raw = getHouseMode();
        if (raw === 'absence') return 'absence';
        if (raw === 'canicule' || raw === 'grand_froid') return raw;
        return detectAutoWeatherRegime(forecastListOpt, envDataOpt).regime;
    }

    function getBuildingProfile(houseConfigOpt = null) {
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const g = cfg.global || {};
        const buildingType = ['logement', 'ecole', 'bureau'].includes(g.buildingType) ? g.buildingType : 'logement';
        const occDays = g.occDays === 'weekdays' ? 'weekdays' : 'all';
        const occStartHour = (typeof g.occStartHour === 'number' && !isNaN(g.occStartHour)) ? g.occStartHour : (buildingType === 'logement' ? 0 : 8);
        const occEndHour = (typeof g.occEndHour === 'number' && !isNaN(g.occEndHour)) ? g.occEndHour : (buildingType === 'logement' ? 24 : 18);
        const buildingName = g.buildingName || (buildingType === 'ecole' ? 'Établissement scolaire' : (buildingType === 'bureau' ? 'Bâtiment tertiaire' : 'Habitat principal'));
        const autoScanIntervalMin = Math.max(0, parseInt(g.autoScanIntervalMin || 0, 10) || 0);
        const directSensorsEndpoint = (g.directSensorsEndpoint || '').trim();
        const directSensorsToken = (g.directSensorsToken || '').trim();
        const shellyServerUri = (g.shellyServerUri || '').trim();
        const shellyAuthKey = (g.shellyAuthKey || '').trim();
        let sensorSource = g.sensorSource;
        if (!['shelly_cloud', 'direct_json', 'make_legacy'].includes(sensorSource)) {
            if (shellyServerUri && shellyAuthKey) sensorSource = 'shelly_cloud';
            else if (directSensorsEndpoint) sensorSource = 'direct_json';
            else sensorSource = 'make_legacy';
        }

        function isOccupiedNow(dateObj = new Date()) {
            if (buildingType === 'logement' && occDays === 'all' && occStartHour === 0 && occEndHour >= 24) {
                return true;
            }
            const day = dateObj.getDay(); // 0=dim, 6=sam
            if (occDays === 'weekdays' && (day === 0 || day === 6)) return false;
            const h = dateObj.getHours();
            if (occStartHour < occEndHour) {
                return h >= occStartHour && h < occEndHour;
            }
            return true;
        }

        return {
            buildingName,
            buildingType,
            occDays,
            occStartHour,
            occEndHour,
            autoScanIntervalMin,
            directSensorsEndpoint,
            directSensorsToken,
            shellyServerUri,
            shellyAuthKey,
            sensorSource,
            isOccupiedNow
        };
    }

    // ========================================================================
    // 1B. MODE DÉMO ISOLÉ (PRÉSENTATION CLIENT SANS COMPTE NI ÉCRITURE CLOUD)
    // ========================================================================
    function isDemoMode() {
        return localStorage.getItem(STORAGE_DEMO_MODE) === '1';
    }

    function createDemoDataset(nowMs = Date.now()) {
        const houseConfig = {
            global: {
                __IS_DEMO__: true,
                buildingName: 'Maison Témoin 115 m² (Démo)',
                buildingType: 'logement',
                mainEnergySource: 'gaz_condens',
                forcedSeason: 'auto',
                occDays: 'all',
                occStartHour: 0,
                occEndHour: 24,
                autoScanIntervalMin: 0,
                sensorSource: 'shelly_cloud'
            },
            salon: {
                id: 'salon', name: 'Salon Sud-Ouest', sensorName: 'Shelly BLU Salon', sensorId: 'blu-salon-01',
                area: 32, height: 2.5, wallMat: 'cinderblock', wallThick: 20, insulation: 'iti_recent',
                ceilingMat: 'leger', ceilingInsulation: 'iti_recent', floorMat: 'lourd', floorInsulation: 'iti_recent',
                usages: ['living', 'dining'],
                adj: { wall1: 'outside', wall2: 'outside', wall3: 'heated', wall4: 'heated', ceiling: ['heated'], floor: ['unheated'] },
                windows: [
                    { area: 3.6, orient: ['S'], mask: 'none', glass: 'double_recent', tilt: 'verticale', vent: 'total', shutter: 'roulant_pvc' },
                    { area: 2.2, orient: ['W'], mask: 'partial', glass: 'double_recent', tilt: 'verticale', vent: 'total', shutter: 'roulant_pvc' }
                ],
                equipment: { heating: { system: 'radiator_steel', energySource: 'inherit', regulation: ['thermostat_central'], intermittency: 'yes' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'none', vmcType: 'sf_hygro' }
            },
            cuisine: {
                id: 'cuisine', name: 'Cuisine', sensorName: 'Shelly BLU Cuisine', sensorId: 'blu-cuisine-02',
                area: 14, height: 2.5, wallMat: 'cinderblock', wallThick: 20, insulation: 'iti_recent',
                ceilingMat: 'leger', ceilingInsulation: 'iti_recent', floorMat: 'lourd', floorInsulation: 'iti_recent',
                usages: ['kitchen'],
                adj: { wall1: 'outside', wall2: 'heated', wall3: 'heated', wall4: 'heated', ceiling: ['heated'], floor: ['unheated'] },
                windows: [
                    { area: 1.8, orient: ['N', 'E'], mask: 'none', glass: 'double_recent', tilt: 'verticale', vent: 'oscillo', shutter: 'roulant_pvc' }
                ],
                equipment: { heating: { system: 'radiator_steel', energySource: 'inherit', regulation: ['thermostatic_valve'], intermittency: 'yes' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'marche_forcee', vmcType: 'sf_hygro', vmcAirflow: 45 }
            },
            chambre_parentale: {
                id: 'chambre_parentale', name: 'Chambre Parentale', sensorName: 'Shelly BLU Ch. Parentale', sensorId: 'blu-ch1-03',
                area: 16, height: 2.5, wallMat: 'cinderblock', wallThick: 20, insulation: 'iti_recent',
                ceilingMat: 'leger', ceilingInsulation: 'ite_heavy', floorMat: 'leger', floorInsulation: 'iti_recent',
                usages: ['bedroom'],
                adj: { wall1: 'outside', wall2: 'outside', wall3: 'heated', wall4: 'heated', ceiling: ['unheated'], floor: ['heated'] },
                windows: [
                    { area: 2.0, orient: ['S'], mask: 'none', glass: 'double_recent', tilt: 'verticale', vent: 'total', shutter: 'battant_bois' }
                ],
                equipment: { heating: { system: 'radiator_steel', energySource: 'inherit', regulation: ['thermostatic_valve'], intermittency: 'yes' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'none', vmcType: 'sf_hygro' }
            },
            chambre_enfant: {
                id: 'chambre_enfant', name: 'Chambre Enfant', sensorName: 'Shelly BLU Ch. Enfant', sensorId: 'blu-ch2-04',
                area: 12, height: 2.5, wallMat: 'cinderblock', wallThick: 20, insulation: 'iti_old',
                ceilingMat: 'leger', ceilingInsulation: 'iti_old', floorMat: 'leger', floorInsulation: 'iti_recent',
                usages: ['bedroom', 'office'],
                adj: { wall1: 'outside', wall2: 'outside', wall3: 'heated', wall4: 'heated', ceiling: ['outside'], floor: ['heated'] },
                windows: [
                    { area: 1.8, orient: ['N'], mask: 'none', glass: 'double_old', tilt: 'verticale', vent: 'total', shutter: 'roulant_pvc' }
                ],
                equipment: { heating: { system: 'radiator_steel', energySource: 'inherit', regulation: ['thermostatic_valve'], intermittency: 'yes' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'none', vmcType: 'sf_hygro' }
            },
            sdb: {
                id: 'sdb', name: 'Salle de Bain', sensorName: 'Shelly BLU SDB', sensorId: 'blu-sdb-05',
                area: 8, height: 2.5, wallMat: 'cinderblock', wallThick: 20, insulation: 'iti_recent',
                ceilingMat: 'leger', ceilingInsulation: 'iti_recent', floorMat: 'lourd', floorInsulation: 'iti_recent',
                usages: ['bath'],
                adj: { wall1: 'outside', wall2: 'heated', wall3: 'heated', wall4: 'heated', ceiling: ['outside'], floor: ['heated'] },
                windows: [
                    { area: 0.9, orient: ['E'], mask: 'none', glass: 'double_recent', tilt: 'verticale', vent: 'oscillo', shutter: 'roulant_pvc' }
                ],
                equipment: { heating: { system: 'radiator_steel', energySource: 'inherit', regulation: ['thermostatic_valve'], intermittency: 'yes' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'marche_forcee', vmcType: 'sf_hygro', vmcAirflow: 30 }
            },
            cave: {
                id: 'cave', name: 'Cave', sensorName: 'Shelly BLU Cave', sensorId: 'blu-cave-06',
                area: 22, height: 2.1, wallMat: 'concrete', wallThick: 25, insulation: 'none',
                ceilingMat: 'lourd', ceilingInsulation: 'iti_recent', floorMat: 'lourd', floorInsulation: 'none',
                usages: ['buffer'],
                adj: { wall1: 'outside', wall2: 'outside', wall3: 'outside', wall4: 'outside', ceiling: ['heated'], floor: ['outside'] },
                windows: [],
                equipment: { heating: { system: 'none', energySource: 'inherit', regulation: [], intermittency: 'no' }, cooling: { system: 'aucun', regulation: [], intermittency: 'no' }, fanSystem: 'aucun', vmcSystem: 'none', vmcType: 'none' }
            },
            jardin: { id: 'jardin', name: 'Jardin (Ombre)', sensorName: 'Shelly BLU Jardin', sensorId: 'blu-jardin-01', usages: ['outdoor'], windows: [], equipment: {} },
            rue: { id: 'rue', name: 'Façade Rue (Soleil)', sensorName: 'Shelly BLU Rue', sensorId: 'blu-rue-02', usages: ['outdoor'], windows: [], equipment: {} }
        };

        const envData = {
            t_ext: 11.2, rh_ext: 72, sun_status: 'Clear', wind_speed: 11, p_ext: 1018,
            t_ext_garden: 11.2, rh_ext_garden: 72, t_ext_street: 15.4, rh_ext_street: 58,
            delta_t_sun: 4.2, has_direct_sun: true, source: 'demo_in_situ'
        };

        const scanData = {
            'Salon Sud-Ouest': { ta: 20.8, rh: 52, tStruct: 20.5 },
            'Cuisine': { ta: 19.6, rh: 65, tStruct: 19.3 },
            'Chambre Parentale': { ta: 18.6, rh: 53, tStruct: 18.5 },
            'Chambre Enfant': { ta: 17.4, rh: 66, tStruct: 16.8 },
            'Salle de Bain': { ta: 21.2, rh: 73, tStruct: 20.4 },
            'Cave': { ta: 13.8, rh: 72, tStruct: 13.8 },
            'Jardin (Ombre)': { ta: 11.2, rh: 72 },
            'Façade Rue (Soleil)': { ta: 15.4, rh: 58 },
            '__ENV__': {
                outdoorTemp: 11.2, outdoorHumidity: 72, outdoorWind: 11, sunshineStatus: 'Clear',
                t_ext_garden: 11.2, rh_ext_garden: 72, t_ext_street: 15.4, rh_ext_street: 58,
                delta_t_sun: 4.2, has_direct_sun: true, source: 'demo_in_situ'
            },
            '__BUFFER_TOGGLE__': false,
            '__IS_DEMO__': true
        };

        // 56 points sur 7 jours (pas de 3h) pour alimenter les graphiques 24h & 7 jours
        const historyLog = [];
        for (let i = 55; i >= 0; i--) {
            const ts = nowMs - i * 3 * 3600000;
            const h = new Date(ts).getHours();
            const dayWave = Math.sin(((h - 8) / 24) * 2 * Math.PI);
            const weekShift = Math.sin((i / 56) * Math.PI * 2) * 1.4;
            const tExt = parseFloat((10.8 + dayWave * 3.4 + weekShift).toFixed(1));
            const rhExt = Math.round(Math.max(48, Math.min(88, 72 - dayWave * 11)));
            const makeR = (baseTa, amp, baseRh) => {
                const ta = parseFloat((baseTa + dayWave * amp + weekShift * 0.2).toFixed(2));
                const tStruct = parseFloat((baseTa + dayWave * amp * 0.45 + weekShift * 0.25 - 0.2).toFixed(2));
                const rh = Math.round(baseRh - dayWave * 3);
                return { ta, rh, ah: parseFloat(calcAH(ta, rh).toFixed(2)), pmv: 0, tStruct };
            };
            historyLog.push({
                ts,
                tExt,
                rhExt,
                deltaSun: (h >= 10 && h <= 16) ? 3.8 : 0.2,
                rooms: {
                    'Salon Sud-Ouest': makeR(20.6, 0.9, 52),
                    'Cuisine': makeR(19.5, 0.7, 63),
                    'Chambre Parentale': makeR(18.5, 0.6, 53),
                    'Chambre Enfant': makeR(17.5, 0.9, 65),
                    'Salle de Bain': makeR(20.8, 0.8, 70)
                }
            });
        }

        const dailyStats = {};
        for (let d = 13; d >= 0; d--) {
            const dk = new Date(nowMs - d * 86400000).toISOString().slice(0, 10);
            dailyStats[dk] = { samples: 8, neutralSamples: (d % 3 === 0 ? 6 : 7), sumTa: 158.4, sumRh: 448, sumPmv: -0.64, maxSolarKwh: 3.4 };
        }

        const aiModel = {
            updatedAt: nowMs,
            rooms: {
                'Salon Sud-Ouest': { learnedTauFactor: 1.08, learnedLossFactor: 0.93, observationsCount: 9, confidencePct: 75, eventsDetected: [], anomalies: [], durationFactors: { sun_heat: 0.92 } },
                'Chambre Enfant': { learnedTauFactor: 0.84, learnedLossFactor: 1.19, observationsCount: 8, confidencePct: 67, eventsDetected: [], anomalies: ['Refroidissement nocturne légèrement supérieur à la théorie : vérifier joint fenêtre Nord.'], durationFactors: { open_win_humidity: 1.05 } },
                'Salle de Bain': { learnedTauFactor: 0.98, learnedLossFactor: 1.02, observationsCount: 6, confidencePct: 50, eventsDetected: [], anomalies: [], durationFactors: { vmc_boost: 0.90 } }
            }
        };

        const proofs = [
            {
                id: 'demo_proof_sdb', actionKey: 'vmc_boost', zoneName: 'Salle de Bain',
                startedAt: nowMs - 3600000, evaluatedAt: nowMs - 1800000,
                plannedDurationMin: 20, beforeTa: 21.5, beforeRh: 79, afterTa: 21.1, afterRh: 67,
                status: 'measured', learnedFactorApplied: 0.90
            },
            {
                id: 'demo_proof_cuisine', actionKey: 'open_win_humidity', zoneName: 'Cuisine',
                startedAt: nowMs - 7200000, evaluatedAt: nowMs - 6000000,
                plannedDurationMin: 8, beforeTa: 20.1, beforeRh: 72, afterTa: 19.5, afterRh: 61,
                status: 'measured', learnedFactorApplied: 1.00
            }
        ];

        const forecast48h = [];
        for (let h = 1; h <= 48; h++) {
            const slotDt = Math.floor((nowMs + h * 3600000) / 1000);
            const hour = new Date(slotDt * 1000).getHours();
            const wave = Math.sin(((hour - 8) / 24) * 2 * Math.PI);
            const temp = parseFloat((10.5 + wave * 3.8).toFixed(1));
            const rh = Math.round(Math.max(48, Math.min(86, 70 - wave * 12)));
            const isSunny = hour >= 9 && hour <= 17 && (h % 5 !== 0);
            forecast48h.push({ dt: slotDt, hour, temp, humidity: rh, wind: 11, isSunny });
        }

        const demoAnomalies = [
            {
                id: 'demo_anom_ch2',
                roomName: 'Chambre Enfant',
                ts: nowMs - 6 * 3600000,
                kind: 'fast_cooling',
                observedRate: -0.42,
                expectedRate: -0.24,
                ratio: 0.72,
                status: 'pending',
                cause: null,
                message: 'Refroidissement nocturne plus rapide que prévu (-0,42 °C/h vs -0,24 °C/h attendu).'
            }
        ];

        const demoWakeupPreds = [
            {
                id: 'demo_wp_1',
                roomName: 'Salon Sud-Ouest',
                targetDateKey: new Date(nowMs - 86400000).toISOString().slice(0, 10),
                predictedAt: nowMs - 34 * 3600000,
                predicted07: 18.4,
                measured07: 18.2,
                errorC: -0.2,
                absErrorC: 0.2,
                status: 'evaluated'
            },
            {
                id: 'demo_wp_2',
                roomName: 'Chambre Parentale',
                targetDateKey: new Date(nowMs - 86400000).toISOString().slice(0, 10),
                predictedAt: nowMs - 34 * 3600000,
                predicted07: 17.6,
                measured07: 17.5,
                errorC: -0.1,
                absErrorC: 0.1,
                status: 'evaluated'
            }
        ];

        return { houseConfig, scanData, envData, historyLog, dailyStats, aiModel, proofs, forecast48h, demoAnomalies, demoWakeupPreds };
    }

    function enterDemoMode(options = {}) {
        const shouldReset = Boolean(options && options.reset);
        if (!isDemoMode() && !localStorage.getItem(STORAGE_REAL_BACKUP)) {
            const backup = {};
            DEMO_BACKUP_KEYS.forEach(k => {
                backup[k] = localStorage.getItem(k);
            });
            safeJsonSet(STORAGE_REAL_BACKUP, backup);
            // Mémoriser le retour vers le logement si on entre en démo depuis une session authentifiée
            try {
                const rawCfg = backup['HOUSE_CONFIG'];
                const parsedCfg = rawCfg ? JSON.parse(rawCfg) : null;
                const isRealHouse = Boolean(parsedCfg && typeof parsedCfg === 'object' && !parsedCfg.global?.__IS_DEMO__ && Object.keys(parsedCfg).some(k => k !== 'global'));
                const curPath = (typeof window !== 'undefined' && window.location?.pathname) ? window.location.pathname : '';
                const cameFromApp = /(index|pieces|reco|analyse|setup)\.html$/i.test(curPath);
                if (isRealHouse || cameFromApp) {
                    localStorage.setItem(STORAGE_DEMO_RETURN_URL, 'index.html');
                } else {
                    localStorage.removeItem(STORAGE_DEMO_RETURN_URL);
                }
            } catch (e) {}
        }
        if (shouldReset || !isDemoMode()) {
            const ds = createDemoDataset();
            safeJsonSet('HOUSE_CONFIG', ds.houseConfig);
            safeJsonSet('SOLSTICE_DONNEES_HABITAT', ds.scanData);
            safeJsonSet('SOLSTICE_ENV_DATA', ds.envData);
            const demoSelection = Object.entries(ds.houseConfig)
                .filter(([k, z]) => k !== 'global' && z && z.name)
                .map(([, z]) => z.name);
            safeJsonSet('SOLSTICE_SELECTION_PIECES', demoSelection);
            safeJsonSet(STORAGE_HISTORY, ds.historyLog);
            safeJsonSet(STORAGE_DAILY, ds.dailyStats);
            safeJsonSet(STORAGE_AI_MODEL, ds.aiModel);
            safeJsonSet(STORAGE_PROOFS, ds.proofs);
            safeJsonSet(STORAGE_AI_ANOMALIES, ds.demoAnomalies);
            safeJsonSet(STORAGE_FIDELITY_PREDS, ds.demoWakeupPreds);
            safeJsonSet('SOLSTICE_FUTURE_FORECAST', ds.forecast48h);
            localStorage.removeItem('SOLSTICE_HOURLY_FORECAST');
            localStorage.removeItem(STORAGE_CHART_ROOM);
            safeJsonSet('SOLSTICE_CHECKED_RECOS', {});
            localStorage.removeItem('SOLSTICE_RECO_LIFECYCLE');
            localStorage.setItem('SOLSTICE_HOUSE_MODE', 'normal');
            localStorage.setItem('outdoorTemp', String(ds.envData.t_ext));
            localStorage.setItem('outdoorHumidity', String(ds.envData.rh_ext));
            localStorage.setItem('sunshineStatus', ds.envData.sun_status);
            localStorage.setItem('location', 'Reims');
            safeJsonSet('SOLSTICE_EPHEMERIS', { sunriseHour: 7, sunsetHour: 18, sunriseStr: '07:00', sunsetStr: '18:00' });
        }
        localStorage.setItem(STORAGE_DEMO_MODE, '1');
        return true;
    }

    function exitDemoMode(options = {}) {
        const returnUrl = localStorage.getItem(STORAGE_DEMO_RETURN_URL) || '';
        localStorage.removeItem(STORAGE_DEMO_MODE);
        localStorage.removeItem(STORAGE_DEMO_RETURN_URL);
        const backup = safeJsonGet(STORAGE_REAL_BACKUP, null);
        const hasRealHouseBackup = Boolean(backup && typeof backup === 'object' && backup['HOUSE_CONFIG']);
        if (backup && typeof backup === 'object') {
            DEMO_BACKUP_KEYS.forEach(k => {
                const v = backup[k];
                if (v === null || v === undefined) localStorage.removeItem(k);
                else localStorage.setItem(k, v);
            });
            localStorage.removeItem(STORAGE_REAL_BACKUP);
        } else {
            DEMO_BACKUP_KEYS.forEach(k => localStorage.removeItem(k));
        }
        try {
            if (typeof sessionStorage !== 'undefined' && sessionStorage.removeItem) {
                sessionStorage.removeItem('SOLSTICE_DONNEES_HABITAT');
            }
        } catch (e) {}
        if (options && options.redirect && typeof window !== 'undefined' && window.location) {
            window.location.href = (returnUrl || (hasRealHouseBackup ? 'index.html' : 'login.html'));
        }
        return true;
    }

    function renderDemoBanner() {
        if (typeof document === 'undefined' || !document.body) return;
        const existing = document.getElementById('solstice-demo-banner');
        if (!isDemoMode()) {
            if (existing) existing.remove();
            return;
        }
        if (existing) return;
        const bar = document.createElement('div');
        bar.id = 'solstice-demo-banner';
        bar.style.cssText = 'background: linear-gradient(90deg, #1E1B4B 0%, #312E81 55%, #78350F 100%); border-bottom: 1px solid rgba(251, 191, 36, 0.45); color: #F8FAFC; padding: 8px 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; font-size: 0.8rem; font-family: system-ui, -apple-system, sans-serif; z-index: 40; position: relative;';
        bar.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span style="background:#F59E0B; color:#0F172A; font-weight:900; font-size:0.7rem; padding:2px 8px; border-radius:999px; letter-spacing:0.04em;">MODE DÉMO</span>
                <span><strong>Maison Témoin 115 m²</strong> — Données simulées en local (aucun impact sur vos vraies données).</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                <button type="button" onclick="window.SolsticeInsights?.enterDemoMode({reset:true}); window.location.reload();" style="background:rgba(255,255,255,0.12); color:#F8FAFC; border:1px solid rgba(255,255,255,0.25); border-radius:8px; padding:4px 10px; font-weight:700; font-size:0.75rem; cursor:pointer;">🔄 Réinitialiser</button>
                <button type="button" onclick="window.SolsticeInsights?.exitDemoMode({redirect:true});" style="background:#EF4444; color:#FFFFFF; border:none; border-radius:8px; padding:4px 10px; font-weight:800; font-size:0.75rem; cursor:pointer;">🚪 Quitter la démo</button>
            </div>
        `;
        document.body.insertBefore(bar, document.body.firstChild);
    }

    // ========================================================================
    // 2. SANTÉ DU BÂTI (ISO 13788, PASSOIRE/FORTERESSE, SOMMEIL, SIMULATEUR)
    // ========================================================================
    function getZoneWallU(zoneConfig) {
        if (!zoneConfig) return 0.55;
        const manualU = parseFloat(zoneConfig.uWall ?? zoneConfig.customWallU);
        if (!isNaN(manualU) && manualU > 0) {
            return manualU;
        }
        const mapInsR = { ite_heavy: 4.2, ite_recent: 3.8, iti_recent: 3.2, ite_old: 1.8, iti_old: 1.4, low: 0.6, none: 0.0 };
        const mapLam = { cinderblock: 1.3, brick: 0.45, concrete: 1.7, stone: 2.3, wood: 0.13, leger: 0.15, lourd: 1.8 };
        const rIns = mapInsR[zoneConfig.insulation] ?? 2.0;
        const lam = mapLam[zoneConfig.wallMat] ?? 1.0;
        const thM = (parseFloat(zoneConfig.wallThick) || 20) / 100;
        return 1 / (0.17 + (thM / lam) + rIns);
    }

    function calculateCondensationRisk(zoneConfig, ta = 20, rh = 50, tExt = 10, tStruct = null) {
        const dewPointInt = calcDewPoint(ta, rh);
        const glassUMap = { single: 5.7, double_old: 2.8, double_standard: 1.5, double_recent: 1.2, triple: 0.7 };
        const windows = Array.isArray(zoneConfig?.windows) ? zoneConfig.windows : [];
        let maxGlassU = 0;
        windows.forEach(w => {
            if (!w) return;
            const u = glassUMap[w.glass] || 1.5;
            if (u > maxGlassU) maxGlassU = u;
        });

        const deltaT = Math.max(0, ta - tExt);
        const tSurfGlass = windows.length > 0
            ? parseFloat((ta - (0.13 * maxGlassU * deltaT)).toFixed(1))
            : null;

        const uWall = getZoneWallU(zoneConfig);
        // Pont thermique d'angle pris en compte via R_si = 0.25 (ISO 13788) + étalonnage IR Expert éventuel
        const wallAdjExt = [zoneConfig?.adj?.wall1, zoneConfig?.adj?.wall2, zoneConfig?.adj?.wall3, zoneConfig?.adj?.wall4].some(a => a === 'outside');
        const wallFactor = wallAdjExt || !zoneConfig ? 1.0 : 0.45;
        const rawSurfOffset = parseFloat(zoneConfig?.surfaceCalibration?.tempOffsetC);
        const surfOffset = isNaN(rawSurfOffset) ? 0 : Math.max(-5, Math.min(5, rawSurfOffset));
        const tSurfWallRaw = ta - (0.25 * uWall * deltaT * wallFactor) + surfOffset;
        // tStruct (nœud Masse 2R2C) inclut déjà 1x surfOffset : ne pas le doubler dans la moyenne.
        const tSurfWall = parseFloat(((tStruct !== null && !isNaN(tStruct)) ? Math.min(tSurfWallRaw, (tStruct + tSurfWallRaw) * 0.5) : tSurfWallRaw).toFixed(1));

        const minSurfTemp = (tSurfGlass !== null) ? Math.min(tSurfGlass, tSurfWall) : tSurfWall;
        const pSatAir = 6.112 * Math.exp((17.67 * ta) / (ta + 243.5));
        const pVap = pSatAir * (rh / 100);
        const pSatSurf = 6.112 * Math.exp((17.67 * minSurfTemp) / (minSurfTemp + 243.5));
        const rhSurfacePct = Math.min(100, Math.max(0, Math.round((pVap / Math.max(0.1, pSatSurf)) * 100)));

        let status = 'sain';
        let label = 'Sain';
        let color = '#10B981';
        if (minSurfTemp <= dewPointInt + 0.5 || rhSurfacePct >= 95) {
            status = 'condensation';
            label = 'Condensation directe';
            color = '#EF4444';
        } else if (rhSurfacePct >= 80) {
            status = 'moisissure';
            label = 'Risque moisissure (≥80%)';
            color = '#F97316';
        } else if (rhSurfacePct >= 72) {
            status = 'vigilance';
            label = 'Vigilance surface';
            color = '#F59E0B';
        }

        return {
            dewPointInt,
            tSurfGlass,
            tSurfWall,
            minSurfTemp: parseFloat(minSurfTemp.toFixed(1)),
            rhSurfacePct,
            status,
            label,
            color
        };
    }

    function calculateRoomThermalProfile(zoneConfig, ta = 20, tExt = 10) {
        const eng = getEngine();
        const p = (eng.calculateZone2R2CParams && zoneConfig)
            ? eng.calculateZone2R2CParams(zoneConfig)
            : { area: 15, hWindows: 3, hOpaque: 8, hVentilation: 5, hTotal: 16, tauHours: 18 };
        const area = Math.max(4, p.area || parseFloat(zoneConfig?.area) || 15);
        const dT = Math.max(1, ta - tExt);

        const wWin = Math.round((p.hWindows || 0) * dT);
        const wOpaque = Math.round((p.hOpaque || 0) * dT);
        const wVent = Math.round((p.hVentilation || 0) * dT);
        const totalW = Math.max(1, wWin + wOpaque + wVent);

        const pctWindows = Math.round((wWin / totalW) * 100);
        const pctOpaque = Math.round((wOpaque / totalW) * 100);
        const pctVent = Math.max(0, 100 - pctWindows - pctOpaque);

        const hPerM2 = (p.hTotal || 1) / area;
        const tauHours = p.tauHours || 18;

        let classification = 'equilibree';
        let badge = '⚖️ Équilibrée';
        let badgeColor = '#0284C7';
        if (hPerM2 >= 1.45 || (hPerM2 >= 1.15 && tauHours < 14)) {
            classification = 'passoire';
            badge = '🔥 Pièce passoire';
            badgeColor = '#DC2626';
        } else if (hPerM2 <= 0.85 && tauHours >= 22) {
            classification = 'forteresse';
            badge = '🏰 Pièce forteresse';
            badgeColor = '#059669';
        }

        const dominantPost = (pctWindows >= pctOpaque && pctWindows >= pctVent)
            ? 'Vitrages'
            : (pctOpaque >= pctVent ? 'Parois opaques' : 'Ventilation');

        const dominantCause = (pctWindows >= pctOpaque && pctWindows >= pctVent)
            ? `les vitrages (${pctWindows}%)`
            : (pctOpaque >= pctVent ? `les parois (${pctOpaque}%)` : `la ventilation (${pctVent}%)`);
        let reasonPlain = `Comportement équilibré (${hPerM2.toFixed(2)} W/m²·K) : pertes principales par ${dominantCause}.`;
        if (classification === 'passoire') {
            reasonPlain = `Perd vite sa chaleur (${hPerM2.toFixed(2)} W/m²·K), surtout via ${dominantCause}${tauHours < 14 ? ' et faible inertie des parois' : ''}.`;
        } else if (classification === 'forteresse') {
            reasonPlain = `Garde très bien la chaleur : faibles pertes (${hPerM2.toFixed(2)} W/m²·K) et forte inertie (parois qui stockent longtemps).`;
        }

        return {
            area,
            hTotal: p.hTotal || 0,
            hPerM2: parseFloat(hPerM2.toFixed(2)),
            tauHours,
            wWin,
            wOpaque,
            wVent,
            totalW,
            pctWindows,
            pctOpaque,
            pctVent,
            dominantPost,
            reasonPlain,
            classification,
            badge,
            badgeColor
        };
    }

    function calculateSleepComfort(zoneConfig, ta = 19, rh = 50, tr = 19, tExtNight = 8, opts = {}) {
        const isBedroom = (Array.isArray(zoneConfig?.usages) && zoneConfig.usages.includes('bedroom')) ||
            (zoneConfig?.name || '').toLowerCase().includes('chambre');
        if (!isBedroom) return null;

        const eng = getEngine();
        const tau = (eng.calculateDynamicTau && zoneConfig) ? eng.calculateDynamicTau(zoneConfig) : 18;
        const tOp = (ta + tr) * 0.5;

        // Température projetée à 04h via le solveur dynamique 2R2C (ou repli exponentiel si moteur absent)
        let proj04h;
        let model = 'exp';
        if (typeof eng.simulateRoomTargetHour2R2C === 'function') {
            const tStructIn = (typeof opts.tStruct === 'number' && !isNaN(opts.tStruct)) ? opts.tStruct : tr;
            const tExtNowIn = (typeof opts.tExtNow === 'number' && !isNaN(opts.tExtNow)) ? opts.tExtNow : (tExtNight + 3);
            const rhExtIn = (typeof opts.rhExtNow === 'number' && !isNaN(opts.rhExtNow)) ? opts.rhExtNow : 65;
            const sim04 = eng.simulateRoomTargetHour2R2C(zoneConfig, ta, tStructIn, 4, tExtNowIn, rhExtIn, Boolean(opts.isSunnyNow), opts.forecastSlots);
            proj04h = sim04.projTemp;
            model = '2R2C';
        } else {
            proj04h = parseFloat((tExtNight + (tOp - tExtNight) * Math.exp(-6 / Math.max(8, tau))).toFixed(1));
        }

        let score = 100;
        // Cible sommeil optimale : 16.5°C - 19.0°C, HR 40% - 58%
        if (tOp < 16.0) score -= Math.min(45, (16.0 - tOp) * 14);
        else if (tOp > 19.5) score -= Math.min(50, (tOp - 19.5) * 11);

        if (rh < 38) score -= Math.min(20, (38 - rh) * 1.5);
        else if (rh > 60) score -= Math.min(25, (rh - 60) * 1.6);

        if (proj04h < 15.5) score -= 10;
        if (proj04h > 22.0) score -= 12;

        score = Math.max(0, Math.min(100, Math.round(score)));
        let verdict = 'Sommeil optimal';
        let color = '#10B981';
        if (score < 55) {
            verdict = tOp > 21 ? 'Chambre trop chaude' : (tOp < 15.5 ? 'Chambre trop fraîche' : 'Hygrométrie défavorable');
            color = '#EF4444';
        } else if (score < 78) {
            verdict = tOp > 19.5 ? 'Légèrement tiède' : 'Correct (perfectible)';
            color = '#F59E0B';
        }

        return {
            score,
            proj04h,
            model,
            tOp: parseFloat(tOp.toFixed(1)),
            verdict,
            color
        };
    }

    const RENOVATION_SCENARIOS = {
        triple_glazing: { label: 'Passer en Triple Vitrage (Uw 0,7)', desc: 'Remplace tous les vitrages par du triple vitrage haute performance.', audience: 'owner' },
        double_recent: { label: 'Passer en Double Vitrage Récent (Uw 1,2)', desc: 'Remplace les vitrages anciens/simples par du double vitrage VIR.', audience: 'owner' },
        ite_heavy: { label: 'Isolation Murs Extérieurs (ITE Lourde)', desc: 'Passe les murs en ITE performante (R=4,2) tout en gardant l\'inertie intérieure.', audience: 'owner' },
        ceiling_insulation: { label: 'Isoler Plafond / Combles (ITE/R=4,2)', desc: 'Renforce l\'isolation des plafonds donnant sur l\'extérieur ou les combles.', audience: 'owner' },
        shutters_pvc: { label: 'Installer Volets Roulants PVC', desc: 'Ajoute des volets roulants PVC isolants sur toutes les menuiseries sans volet.', audience: 'owner' },
        vmc_df: { label: 'Installer VMC Double Flux (85 %)', desc: 'Remplace l\'extraction simple par une VMC Double Flux haute efficacité.', audience: 'owner' },
        thermal_curtains_thick: { label: 'Poser des Rideaux Thermiques Épais (Locataire)', desc: 'Pose sans perçage : réduit fortement l\'effet paroi froide des vitrages la nuit.', audience: 'tenant' },
        window_seals: { label: 'Joints d\'étanchéité & Bas de porte (Locataire)', desc: 'Supprime les infiltrations d\'air parasite autour des anciennes menuiseries (~15 %).', audience: 'tenant' },
        solar_film_summer: { label: 'Film Solaire / Stores Intérieurs Été (Locataire)', desc: 'Freine les apports solaires directs sur les baies exposées sans travaux lourds.', audience: 'tenant' },
        vmc_hygro_adjust: { label: 'Entrées d\'air hygroréglables / Réglage VMC (Locataire)', desc: 'Limite les débits de renouvellement inutiles par temps sec ou très froid.', audience: 'tenant' }
    };

    function getOccupancyStatus(houseConfigOpt = null) {
        const stored = localStorage.getItem(STORAGE_OCCUPANCY_STATUS);
        if (stored === 'tenant' || stored === 'owner') return stored;
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {});
        return (cfg?.global?.occupancyStatus === 'tenant') ? 'tenant' : 'owner';
    }

    function setOccupancyStatus(status) {
        const clean = (status === 'tenant') ? 'tenant' : 'owner';
        localStorage.setItem(STORAGE_OCCUPANCY_STATUS, clean);
        const cfg = safeJsonGet('HOUSE_CONFIG', {});
        cfg.global = cfg.global || {};
        cfg.global.occupancyStatus = clean;
        safeJsonSet('HOUSE_CONFIG', cfg);
        const simEl = (typeof document !== 'undefined') ? document.getElementById('renovation-simulator-container') : null;
        if (simEl) {
            delete simEl.dataset.initialized;
            delete simEl.dataset.occStatus;
        }
        renderPiecesInsights(cfg, safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}), {});
        return clean;
    }

    function applyScenarioToZone(zoneClone, scenarioId) {
        const z = JSON.parse(JSON.stringify(zoneClone));
        z.equipment = z.equipment || {};
        z.windows = Array.isArray(z.windows) ? z.windows : [];
        if (scenarioId === 'triple_glazing') {
            z.windows.forEach(w => { if (w) w.glass = 'triple'; });
        } else if (scenarioId === 'double_recent') {
            z.windows.forEach(w => { if (w && (w.glass === 'single' || w.glass === 'double_old' || w.glass === 'double_standard')) w.glass = 'double_recent'; });
        } else if (scenarioId === 'ite_heavy') {
            z.insulation = 'ite_heavy';
            z.uWall = null;
            z.customWallU = null;
        } else if (scenarioId === 'ceiling_insulation') {
            z.ceilingInsulation = 'ite_heavy';
            z.ceilingIns = 'ite_heavy';
        } else if (scenarioId === 'shutters_pvc') {
            z.windows.forEach(w => { if (w && (!w.shutter || w.shutter === 'aucun' || w.shutter === 'rideau_interieur')) w.shutter = 'roulant_pvc'; });
        } else if (scenarioId === 'vmc_df') {
            z.equipment.vmcType = 'df_eff';
        } else if (scenarioId === 'thermal_curtains_thick') {
            z.windows.forEach(w => { if (w && (!w.shutter || w.shutter === 'aucun')) w.shutter = 'rideau_interieur'; });
        } else if (scenarioId === 'window_seals') {
            z._infiltrationReductionFactor = 0.85;
            z.windows.forEach(w => { if (w && (w.glass === 'single' || w.glass === 'double_old')) w.glass = 'double_standard'; });
        } else if (scenarioId === 'solar_film_summer') {
            z.windows.forEach(w => { if (w && (!w.shutter || w.shutter === 'aucun')) w.shutter = 'store_interieur'; });
        } else if (scenarioId === 'vmc_hygro_adjust') {
            if (!z.equipment.vmcType || z.equipment.vmcType === 'none' || z.equipment.vmcType === 'sf_auto') {
                z.equipment.vmcType = 'sf_hygro';
            }
        }
        return z;
    }

    function simulateRenovationScenario(houseConfig, scanData, scenarioId, targetZoneId = 'all', envData = {}) {
        const eng = getEngine();
        if (!houseConfig || !eng.calculateZone2R2CParams) return null;

        const djuHours = 2200 * 24; // Degrés-heures annuels typiques France tempérée
        const tExtRef = (typeof envData.t_ext === 'number') ? envData.t_ext : 8;
        let beforeH = 0, afterH = 0;
        let beforeKwhYr = 0, afterKwhYr = 0;
        let beforeEurYr = 0, afterEurYr = 0;
        let beforeTauSum = 0, afterTauSum = 0, areaSum = 0;
        let beforeRiskCount = 0, afterRiskCount = 0;
        let beforeWakeupSum = 0, afterWakeupSum = 0;
        let zonesCount = 0;

        const fallbackCosts = {
            elec_direct: 0.2516, pac_air_eau: 0.2516 / 3.2, pac_air_air: 0.2516 / 3.0,
            gaz_condens: 0.1180 / 0.95, gaz_basse_temp: 0.1180 / 0.87, gaz_classique: 0.1180 / 0.78,
            granules: 0.0890, fioul: 0.1350
        };
        const globalEnergy = houseConfig.global?.mainEnergySource || 'elec_direct';

        Object.entries(houseConfig).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object') return;
            const zName = zone.name || zId;
            if (isOutdoorOrBuffer(zName, zone, false)) return;
            if (targetZoneId !== 'all' && zId !== targetZoneId && zName !== targetZoneId) return;

            const pBefore = eng.calculateZone2R2CParams(zone);
            const modZone = applyScenarioToZone(zone, scenarioId);
            const pAfter = eng.calculateZone2R2CParams(modZone);

            // Prise en compte d'un gain nocturne réaliste pour les volets/rideaux/films sans perçage
            let shutterGainWPerK = 0;
            if ((scenarioId === 'shutters_pvc' || scenarioId === 'thermal_curtains_thick' || scenarioId === 'solar_film_summer') && Array.isArray(zone.windows)) {
                const gainPerM2 = scenarioId === 'shutters_pvc' ? (0.45 * 0.46) : (scenarioId === 'thermal_curtains_thick' ? (0.28 * 0.46) : (0.18 * 0.42));
                zone.windows.forEach(w => {
                    if (w && (!w.shutter || w.shutter === 'aucun')) {
                        shutterGainWPerK += (parseFloat(w.area) || 1.5) * gainPerM2;
                    }
                });
            }

            const infFactor = modZone._infiltrationReductionFactor || 1.0;
            const effHBefore = pBefore.hTotal;
            const effHAfter = Math.max(1, (pAfter.hTotal * infFactor) - shutterGainWPerK);

            const area = pBefore.area || 15;
            const rData = (scanData && scanData[zName]) || { ta: 20, rh: 50 };
            const eSrc = zone.equipment?.heating?.energySource || globalEnergy;
            const costKwh = eng.getEnergyEffectivePricePerKwh
                ? eng.getEnergyEffectivePricePerKwh(eSrc)
                : (eng.ENERGY_COSTS?.[eSrc]?.pricePerKwh ?? fallbackCosts[eSrc] ?? 0.2516);

            const kwhB = (effHBefore * djuHours) / 1000 * 0.72;
            const kwhA = (effHAfter * djuHours) / 1000 * 0.72;

            beforeH += effHBefore;
            afterH += effHAfter;
            beforeKwhYr += kwhB;
            afterKwhYr += kwhA;
            beforeEurYr += kwhB * costKwh;
            afterEurYr += kwhA * costKwh;

            beforeTauSum += (pBefore.tauHours * area);
            afterTauSum += (pAfter.tauHours * area);
            areaSum += area;

            const tNight = tExtRef - 3;
            const wB = tNight + (rData.ta - tNight) * Math.exp(-10 / Math.max(8, pBefore.tauHours));
            const wA = tNight + (rData.ta - tNight) * Math.exp(-10 / Math.max(8, pAfter.tauHours));
            beforeWakeupSum += wB * area;
            afterWakeupSum += wA * area;

            const rB = calculateCondensationRisk(zone, rData.ta, rData.rh, tExtRef);
            const rA = calculateCondensationRisk(modZone, rData.ta, rData.rh, tExtRef);
            if (rB.status !== 'sain') beforeRiskCount++;
            if (rA.status !== 'sain') afterRiskCount++;
            zonesCount++;
        });

        if (zonesCount === 0) return null;

        return {
            scenarioId,
            scenarioLabel: RENOVATION_SCENARIOS[scenarioId]?.label || scenarioId,
            scenarioDesc: RENOVATION_SCENARIOS[scenarioId]?.desc || '',
            zonesCount,
            beforeH: parseFloat(beforeH.toFixed(1)),
            afterH: parseFloat(afterH.toFixed(1)),
            deltaH: parseFloat((beforeH - afterH).toFixed(1)),
            savedKwhYear: Math.max(0, Math.round(beforeKwhYr - afterKwhYr)),
            savedEurYear: Math.max(0, Math.round(beforeEurYr - afterEurYr)),
            beforeTau: parseFloat((beforeTauSum / Math.max(1, areaSum)).toFixed(1)),
            afterTau: parseFloat((afterTauSum / Math.max(1, areaSum)).toFixed(1)),
            deltaWakeup07h: parseFloat(((afterWakeupSum - beforeWakeupSum) / Math.max(1, areaSum)).toFixed(2)),
            beforeRiskCount,
            afterRiskCount
        };
    }

    // ========================================================================
    // 3. OUTILS QUOTIDIENS (FRISE 48H, DUO JARDIN/RUE, AUTONOMIE)
    // ========================================================================
    function buildTimeline48h(houseConfig, scanData, envData = {}, forecastListOpt = null) {
        const eng = getEngine();
        const slots = (Array.isArray(forecastListOpt) && forecastListOpt.length > 0)
            ? forecastListOpt
            : (Array.isArray(window.futureHourlyForecast) && window.futureHourlyForecast.length > 0
                ? window.futureHourlyForecast
                : safeJsonGet('SOLSTICE_FUTURE_FORECAST', []));

        const now = new Date();
        const sunriseH = window.solsticeEphemeris?.sunriseHour || 7;
        const sunsetH = window.solsticeEphemeris?.sunsetHour || 19;

        // Calcul moyenne intérieure des pièces de vie
        let taAvg = 20, rhAvg = 50, countRooms = 0;
        const wakeupByRoom = [];
        const orientSet = new Set();

        Object.entries(houseConfig || {}).forEach(([zId, z]) => {
            if (zId === 'global' || !z || typeof z !== 'object') return;
            const zName = z.name || zId;
            if (isOutdoorOrBuffer(zName, z, false)) return;
            const rData = (scanData && scanData[zName]) || { ta: 20, rh: 50 };
            taAvg += rData.ta;
            rhAvg += rData.rh;
            countRooms++;

            if (Array.isArray(z.windows)) {
                z.windows.forEach(w => {
                    const ors = Array.isArray(w?.orient) ? w.orient : (w?.orient ? [w.orient] : []);
                    ors.forEach(o => orientSet.add(String(o).toUpperCase()));
                });
            }

            // Projection 07h par pièce alignée sur le solveur horaire 2R2C (+ confort sommeil Option A si chambre)
            const tStructRoom = (typeof rData.tStruct === 'number' && !isNaN(rData.tStruct))
                ? rData.tStruct
                : (eng.updateStructureTemperature ? eng.updateStructureTemperature(zName, rData.ta) : rData.ta);
            const trRoom = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(z, rData.ta, tStructRoom) : rData.ta;
            const isSunnyNow = (envData?.sun_status || '').toLowerCase().includes('clear') || (envData?.delta_t_sun || 0) >= 3.0;
            const sleepObj = calculateSleepComfort(z, rData.ta, rData.rh ?? 50, trRoom, (envData.t_ext ?? 10) - 3, {
                tStruct: tStructRoom,
                tExtNow: envData.t_ext,
                rhExtNow: envData.rh_ext,
                isSunnyNow,
                forecastSlots: slots
            });
            if (eng.simulateRoomWakeup07h2R2C) {
                const simW = eng.simulateRoomWakeup07h2R2C(z, rData.ta, tStructRoom, envData.t_ext, envData.rh_ext, isSunnyNow, slots);
                wakeupByRoom.push({ name: zName, taNow: rData.ta, proj07: simW.proj07, projWall07: simW.projWall07, tau: simW.tau, sleep: sleepObj || null });
            } else {
                const tau = (eng.calculateDynamicTau) ? eng.calculateDynamicTau(z) : 18;
                const curH = now.getHours();
                const hTo07 = (curH < 7) ? (7 - curH) : ((24 - curH) + 7);
                const tNight = (typeof envData.t_ext === 'number' ? envData.t_ext : 10) - 3;
                const proj07 = parseFloat((tNight + (rData.ta - tNight) * Math.exp(-hTo07 / Math.max(8, tau))).toFixed(1));
                wakeupByRoom.push({ name: zName, taNow: rData.ta, proj07, tau: Math.round(tau), sleep: sleepObj || null });
            }
        });

        if (countRooms > 0) {
            taAvg = (taAvg - 20) / countRooms;
            rhAvg = (rhAvg - 50) / countRooms;
        }
        const ahInt = calcAH(taAvg, rhAvg);

        // Analyser slots 24h-48h
        const formatDurationHoursMinutes = (hoursDec) => {
            const totalMin = Math.max(30, Math.round(hoursDec * 60));
            const hh = Math.floor(totalMin / 60);
            const mm = totalMin % 60;
            return `${hh}h${String(mm).padStart(2, '0')}`;
        };

        let bestVentSlot = null;
        let bestVentScore = -999;
        const dryVentCandidates = [];
        let bestDryingSlot = null;
        let bestDryScore = -999;

        const effectiveSlots = (Array.isArray(slots) && slots.length > 0)
            ? slots.slice(0, 36)
            : [{ hour: (now.getHours() + 1) % 24, temp: envData.t_ext ?? 15, humidity: envData.rh_ext ?? 60, isSunny: false }];

        const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const minDryHour = Math.ceil(sunriseH + 0.5);
        const maxDryHour = Math.floor(sunsetH - 1.5);

        effectiveSlots.forEach((s, idx) => {
            const slotMs = (typeof s.dt === 'number' && s.dt > 0)
                ? (s.dt * 1000)
                : (now.getTime() + (idx * 3600000));
            const slotDate = new Date(slotMs);
            const h = (typeof s.hour === 'number') ? s.hour : slotDate.getHours();
            const t = (typeof s.temp === 'number') ? s.temp : (envData.t_ext ?? 15);
            const rh = (typeof s.humidity === 'number') ? s.humidity : (envData.rh_ext ?? 60);
            const ahExt = calcAH(t, rh);
            const slotMidnight = new Date(slotDate.getFullYear(), slotDate.getMonth(), slotDate.getDate()).getTime();
            const dayDiff = Math.round((slotMidnight - todayMidnight) / 86400000);
            const dayTag = dayDiff === 1 ? ' (Demain)' : (dayDiff >= 2 ? ` (J+${dayDiff})` : '');
            const label = `${String(h).padStart(2, '0')}h00${dayTag}`;
            const wMain = String(s.weather || s.main || s.sun_status || '').toLowerCase();
            const isRainy = (wMain.includes('rain') || wMain.includes('drizzle') || wMain.includes('snow') || wMain.includes('thunder') || (typeof s.pop === 'number' && s.pop >= 0.5));

            // Meilleurs créneaux d'aération : STRICTEMENT plus sec que l'intérieur en Humidité Absolue (ΔHA ≥ 0,5 g/m³)
            const deltaAhDry = ahInt - ahExt;
            const ventScore = (deltaAhDry * 3.0) - (Math.abs(taAvg - t) * 0.25) + ((h >= 8 && h <= 21) ? 1.5 : 0);
            if (deltaAhDry >= 0.5 && idx < 28) {
                dryVentCandidates.push({
                    idx, h, dayDiff, dayTag, hourLabel: label, temp: t, rh,
                    ahExt: parseFloat(ahExt.toFixed(1)),
                    deltaAhDry: parseFloat(deltaAhDry.toFixed(1)),
                    score: ventScore
                });
            }

            // Meilleur créneau séchage extérieur : STRICTEMENT EN JOURNÉE (entre lever+0h30 et coucher-1h30) et hors pluie
            const isDaytimeForDrying = (h >= minDryHour && h <= maxDryHour);
            if (isDaytimeForDrying && !isRainy) {
                const dryRes = eng.calculateDryingPotential
                    ? eng.calculateDryingPotential(t, rh, 2.0, { isOutdoor: true, hour: h, isSunny: s.isSunny })
                    : { scorePercent: Math.max(10, Math.min(95, Math.round((100 - rh) * 0.9 + t))) };
                if (dryRes.scorePercent > bestDryScore) {
                    bestDryScore = dryRes.scorePercent;
                    const estHours = parseFloat(Math.max(1.8, Math.min(14, 12.0 - (dryRes.scorePercent / 11))).toFixed(2));
                    bestDryingSlot = {
                        hourLabel: label,
                        scorePercent: dryRes.scorePercent,
                        estHours,
                        durationFormatted: formatDurationHoursMinutes(estHours),
                        temp: t,
                        rh
                    };
                }
            }
        });

        // Regrouper les créneaux secs consécutifs en 1 à 3 plages horaires lisibles
        const bestVentSlots = [];
        if (dryVentCandidates.length > 0) {
            const byChrono = [...dryVentCandidates].sort((a, b) => a.idx - b.idx);
            const ranges = [];
            let cur = null;
            byChrono.forEach(c => {
                if (!cur) {
                    cur = { startH: c.h, endH: c.h, dayDiff: c.dayDiff, dayTag: c.dayTag, best: c, tempSum: c.temp, rhSum: c.rh, count: 1 };
                } else if (c.dayDiff === cur.dayDiff && c.h === cur.endH + 1) {
                    cur.endH = c.h;
                    cur.tempSum += c.temp;
                    cur.rhSum += c.rh;
                    cur.count++;
                    if (c.score > cur.best.score) cur.best = c;
                } else {
                    ranges.push(cur);
                    cur = { startH: c.h, endH: c.h, dayDiff: c.dayDiff, dayTag: c.dayTag, best: c, tempSum: c.temp, rhSum: c.rh, count: 1 };
                }
            });
            if (cur) ranges.push(cur);

            // Trier les plages par meilleure pertinence et conserver les 3 meilleures
            ranges.sort((a, b) => b.best.score - a.best.score);
            ranges.slice(0, 3).forEach(rg => {
                let rangeLabel = '';
                if (rg.count >= 18) {
                    rangeLabel = `Toute la journée${rg.dayTag}`;
                } else {
                    const startStr = `${String(rg.startH).padStart(2, '0')}h`;
                    const endStr = `${String(Math.min(24, rg.endH + 1)).padStart(2, '0')}h`;
                    rangeLabel = rg.count >= 2 ? `${startStr}–${endStr}${rg.dayTag}` : `${startStr}00${rg.dayTag}`;
                }
                bestVentSlots.push({
                    hourLabel: rangeLabel,
                    temp: parseFloat((rg.tempSum / rg.count).toFixed(1)),
                    rh: Math.round(rg.rhSum / rg.count),
                    ahExt: rg.best.ahExt,
                    deltaAhDry: rg.best.deltaAhDry
                });
            });
            bestVentSlot = bestVentSlots[0];
        }

        // Feuille de route volets par façade
        const isWarm = taAvg >= 23.5 || (envData.t_ext ?? 15) >= 22;
        const shutterRoadmap = [];
        if (orientSet.has('E') || orientSet.has('SE')) {
            shutterRoadmap.push({ facade: 'Est / SE', windowHours: `${String(sunriseH).padStart(2, '0')}h–12h`, action: isWarm ? 'Fermer le matin (anti-surchauffe)' : 'Ouvrir dès le matin (soleil gratuit)' });
        }
        if (orientSet.has('S') || orientSet.has('SE') || orientSet.has('SW')) {
            shutterRoadmap.push({ facade: 'Sud', windowHours: '12h–16h', action: isWarm ? 'Protéger au zénith' : 'Capter le pic solaire' });
        }
        if (orientSet.has('W') || orientSet.has('SW')) {
            shutterRoadmap.push({ facade: 'Ouest / SO', windowHours: `15h–${String(sunsetH).padStart(2, '0')}h`, action: isWarm ? 'Fermer l\'après-midi' : 'Profiter du soleil couchant' });
        }
        if (shutterRoadmap.length === 0) {
            shutterRoadmap.push({ facade: 'Habitat', windowHours: `${String(sunriseH + 2).padStart(2, '0')}h–${String(sunsetH).padStart(2, '0')}h`, action: isWarm ? 'Protéger façades exposées' : 'Fermer au coucher du soleil' });
        }

        if (bestDryingSlot) {
            bestDryingSlot.isWorthwhile = (bestDryingSlot.scorePercent >= 35);
        }

        return {
            bestVentSlot,
            bestVentSlots,
            bestDryingSlot,
            shutterRoadmap,
            wakeupByRoom,
            ahInt: parseFloat(ahInt.toFixed(1))
        };
    }

    function hasIndoorRoomName(lowName) {
        if (!lowName) return false;
        return /\b(chambre|salon|s[ée]jour|cuisine|bureau|salle|sdb|bain|couloir|entr[ée]e|wc|toilette|grenier|combles|cave|garage|cellier|buanderie|v[ée]randa|loggia|dressing|palier)\b/i.test(lowName);
    }

    function analyzeOutdoorDuo(houseConfig, scanData, envData = {}, nowMs = Date.now()) {
        const eng = getEngine();
        const isStrictOutdoor = (nom, zCfg) => {
            const usages = (zCfg && Array.isArray(zCfg.usages)) ? zCfg.usages : [];
            if (usages.includes('outdoor')) return true;
            if (usages.some(u => ['living', 'bedroom', 'kitchen', 'bathroom', 'office', 'buffer', 'veranda', 'loggia', 'dining', 'corridor'].includes(u))) return false;
            if (hasIndoorRoomName(String(nom || '').toLowerCase())) return false;
            if (eng.isOutdoorZone) return Boolean(eng.isOutdoorZone(nom, zCfg));
            const low = String(nom || '').toLowerCase();
            return low.includes('jardin') || low.includes('rue') || low.includes('extér') || low.includes('exter') || low.includes('goutti') || low.includes('appui');
        };
        const findZoneByName = (nom) => Object.values(houseConfig || {}).find(z => z && typeof z === 'object' && z.name === nom) || null;

        let tGarden = envData.t_ext_garden ?? envData.t_ext ?? 12;
        let rhGarden = envData.rh_ext_garden ?? envData.rh_ext ?? 65;
        let tStreet = envData.t_ext_street ?? null;
        let hasGardenSensor = (typeof envData.t_ext_garden === 'number');
        const MAX_OUTDOOR_AGE_MS = 2 * 3600 * 1000;
        const isFreshReading = (d) => (typeof d?.lastSeenTs !== 'number' || isNaN(d.lastSeenTs) || (nowMs - d.lastSeenTs) <= MAX_OUTDOOR_AGE_MS);

        Object.entries(scanData || {}).forEach(([nom, d]) => {
            if (!d || typeof d.ta !== 'number' || nom.startsWith('__')) return;
            const zCfg = findZoneByName(nom);
            if (!isStrictOutdoor(nom, zCfg)) return;
            if (!isFreshReading(d)) return;
            const low = nom.toLowerCase();
            if (low.includes('jardin') || low.includes('goutti')) {
                tGarden = d.ta;
                hasGardenSensor = true;
                if (typeof d.rh === 'number') rhGarden = d.rh;
            } else if (low.includes('rue') || low.includes('appui')) {
                tStreet = d.ta;
            }
        });

        const refDate = new Date(nowMs);
        const nowHFloat = refDate.getHours() + (refDate.getMinutes() / 60);
        const nowH = refDate.getHours();
        const sunriseH = window.solsticeEphemeris?.sunriseHour ?? 7.5;
        const sunsetH = window.solsticeEphemeris?.sunsetHour ?? 17.5;
        const isDay = nowHFloat >= sunriseH && nowHFloat < sunsetH;

        // La nuit, jamais de soleil direct : on ignore tout écart résiduel entre sondes extérieures.
        const rawDelta = (tStreet !== null && hasGardenSensor) ? parseFloat((tStreet - tGarden).toFixed(1)) : 0;
        const deltaSun = isDay ? Math.max(0, rawDelta) : 0;
        const dewExt = calcDewPoint(tGarden, rhGarden);

        let frostRisk = 'aucun';
        let frostLabel = 'Conditions extérieures saines';
        let frostColor = '#10B981';
        if (tGarden <= 0.5) {
            frostRisk = 'gel';
            frostLabel = `Gel actif (${tGarden.toFixed(1)} °C)`;
            frostColor = '#38BDF8';
        } else if (tGarden <= 3.5 && (tGarden - dewExt) <= 2.0) {
            frostRisk = 'givre';
            frostLabel = `Risque de givre (${tGarden.toFixed(1)} °C · pare-brise)`;
            frostColor = '#F59E0B';
        } else if ((tGarden - dewExt) <= 1.2) {
            frostRisk = 'rosee';
            frostLabel = `Rosée extérieure forte (air très humide)`;
            frostColor = '#60A5FA';
        }

        // Soleil capté en Watts instantané & estimation kWh du jour
        const sunMod = isDay ? (deltaSun >= 4 ? 1.0 : (deltaSun >= 2 ? 0.45 : ((envData.sun_status || '').toLowerCase().includes('clear') ? 0.5 : 0.12))) : 0;

        let instantSolarW = 0;
        Object.entries(houseConfig || {}).forEach(([zId, z]) => {
            if (zId === 'global' || !z || typeof z !== 'object') return;
            if (isOutdoorOrBuffer(z.name || zId, z, false)) return;
            if (eng.calculateWindowSolarGainW) {
                instantSolarW += eng.calculateWindowSolarGainW(z, sunMod > 0, sunMod).totalW;
            }
        });
        instantSolarW = Math.round(instantSolarW);
        const elapsedSunHours = isDay ? Math.max(1, nowH - Math.floor(sunriseH)) : Math.max(0, Math.floor(sunsetH) - Math.floor(sunriseH));
        const solarCapturedKwhToday = parseFloat(((instantSolarW * Math.min(6, elapsedSunHours * 0.65)) / 1000).toFixed(2));

        return {
            hasGardenSensor,
            isDay,
            tGarden,
            rhGarden,
            tStreet,
            deltaSun,
            dewExt,
            frostRisk,
            frostLabel,
            frostColor,
            instantSolarW,
            solarCapturedKwhToday
        };
    }

    function calculateThermalAutonomy(metrics, envData = {}) {
        const ta = metrics?.avgTemp ?? 20;
        const tau = Math.max(8, metrics?.avgTau ?? 18);
        const tExt = envData.t_ext ?? 12;
        const isCold = tExt < ta - 2 && ta < 23;

        if (isCold) {
            const targetMin = 17.0;
            if (ta <= targetMin) {
                return { mode: 'cold', hours: 0, targetTemp: targetMin, label: `Seuil ${targetMin}°C atteint`, color: '#EF4444' };
            }
            const ratio = (targetMin - tExt) / Math.max(0.5, ta - tExt);
            const h = (ratio > 0 && ratio < 1) ? Math.min(72, Math.max(1, Math.round(-tau * Math.log(ratio)))) : 48;
            return {
                mode: 'cold',
                hours: h,
                targetTemp: targetMin,
                label: `~${h}h avant ${targetMin} °C sans chauffage`,
                color: h <= 6 ? '#F59E0B' : '#38BDF8'
            };
        } else {
            const targetMax = 26.0;
            if (ta >= targetMax) {
                return { mode: 'hot', hours: 0, targetTemp: targetMax, label: `Seuil ${targetMax}°C dépassé`, color: '#EF4444' };
            }
            const tEquil = Math.max(ta + 1.5, tExt);
            const ratio = (tEquil - targetMax) / Math.max(0.5, tEquil - ta);
            const h = (ratio > 0 && ratio < 1) ? Math.min(72, Math.max(1, Math.round(-tau * Math.log(ratio)))) : 36;
            return {
                mode: 'hot',
                hours: h,
                targetTemp: targetMax,
                label: `~${h}h d'autonomie sous ${targetMax} °C`,
                color: h <= 5 ? '#F59E0B' : '#10B981'
            };
        }
    }

    // ========================================================================
    // 4. HISTORIQUE SUPABASE + APPRENTISSAGE IA HYBRIDE + AVANT/APRÈS + BILANS
    // ========================================================================
    function recordHistorySnapshot(scanData, envData = {}, houseConfigOpt = null, supabaseClientOpt = null, options = {}) {
        if (!scanData || typeof scanData !== 'object') return false;
        const now = Date.now();
        const history = safeJsonGet(STORAGE_HISTORY, []);
        const last = history.length > 0 ? history[history.length - 1] : null;
        const minIntervalMs = options && options.force ? 60000 : (20 * 60 * 1000);
        if (last && (now - last.ts) < minIntervalMs) {
            return false;
        }

        const eng = getEngine();
        const houseCfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const roomsSnap = {};
        let sumTa = 0, sumRh = 0, sumPmv = 0, cnt = 0;

        Object.entries(scanData).forEach(([nom, d]) => {
            if (!nom || nom.startsWith('__') || !d || typeof d.ta !== 'number' || isNaN(d.ta)) return;
            const zCfg = Object.values(houseCfg).find(z => z && z.name === nom) || { area: 15, height: 2.5 };
            if (isOutdoorOrBuffer(nom, zCfg, true)) return;
            const rh = (typeof d.rh === 'number' && !isNaN(d.rh)) ? d.rh : 50;
            const tS = (typeof d.tStruct === 'number') ? d.tStruct : d.ta;
            const tr = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(zCfg, d.ta, tS) : d.ta;
            const vel = eng.calculateAirVelocity ? eng.calculateAirVelocity(zCfg, nom) : 0.1;
            const { met, totalClo } = eng.getBaseCloAndMet ? eng.getBaseCloAndMet(zCfg) : { met: 1.2, totalClo: 1.0 };
            const pmv = eng.calculatePMV ? eng.calculatePMV(d.ta, tr, vel, rh, met, totalClo) : 0;

            roomsSnap[nom] = {
                ta: parseFloat(d.ta.toFixed(2)),
                rh: Math.round(rh),
                ah: parseFloat(calcAH(d.ta, rh).toFixed(2)),
                pmv: parseFloat(pmv.toFixed(2)),
                tStruct: parseFloat(tS.toFixed(2))
            };
            if (!isOutdoorOrBuffer(nom, zCfg, false)) {
                sumTa += d.ta;
                sumRh += rh;
                sumPmv += pmv;
                cnt++;
            }
        });

        if (Object.keys(roomsSnap).length === 0) return false;

        const duo = analyzeOutdoorDuo(houseCfg, scanData, envData);
        const point = {
            ts: now,
            tExt: parseFloat((envData.t_ext ?? duo.tGarden ?? 12).toFixed(1)),
            rhExt: Math.round(envData.rh_ext ?? duo.rhGarden ?? 65),
            deltaSun: duo.deltaSun,
            rooms: roomsSnap
        };

        history.push(point);
        if (history.length > MAX_HISTORY_POINTS) {
            history.splice(0, history.length - MAX_HISTORY_POINTS);
        }
        safeJsonSet(STORAGE_HISTORY, history);

        // Agrégation journalière (365 jours) pour bilans mensuels & annuels
        const dayKey = new Date(now).toISOString().slice(0, 10);
        const daily = safeJsonGet(STORAGE_DAILY, {});
        const dEntry = daily[dayKey] || { samples: 0, neutralSamples: 0, sumTa: 0, sumRh: 0, sumPmv: 0, maxSolarKwh: 0 };
        const avgPmv = cnt > 0 ? (sumPmv / cnt) : 0;
        dEntry.samples++;
        if (avgPmv >= -0.25 && avgPmv <= 0.30) dEntry.neutralSamples++;
        dEntry.sumTa += cnt > 0 ? (sumTa / cnt) : 20;
        dEntry.sumRh += cnt > 0 ? (sumRh / cnt) : 50;
        dEntry.sumPmv += avgPmv;
        dEntry.maxSolarKwh = Math.max(dEntry.maxSolarKwh || 0, duo.solarCapturedKwhToday || 0);
        daily[dayKey] = dEntry;

        const dayKeys = Object.keys(daily).sort();
        if (dayKeys.length > 365) {
            dayKeys.slice(0, dayKeys.length - 365).forEach(k => delete daily[k]);
        }
        safeJsonSet(STORAGE_DAILY, daily);

        // Relancer apprentissage IA hybride à chaque nouveau point
        learnRoomThermalParameters(houseCfg);

        // Lot 3 : Détection automatique de gestes (HA + OLS fenêtres / CUSUM volets)
        try { evaluateRoomGestures(houseCfg, scanData, envData, history, now); } catch (e) {}

        // Backtesting automatique Modèle vs Réalité (prévision Réveil 07h enregistrée le soir et vérifiée le matin)
        try { recordWakeupPredictionIfDue(houseCfg, scanData, envData, now); } catch (e) {}

        // Synchronisation non bloquante vers Supabase (désactivée en mode démo)
        if (!isDemoMode() && supabaseClientOpt && typeof supabaseClientOpt.from === 'function') {
            try {
                const resolvedHouseId = (options && options.houseId) || window.__SOLSTICE_HOUSE_ID__ || 'foyer_principal';
                const rowPayload = {
                    house_id: String(resolvedHouseId),
                    recorded_at: new Date(now).toISOString(),
                    t_ext: point.tExt,
                    rh_ext: point.rhExt,
                    delta_sun: point.deltaSun,
                    rooms_payload: roomsSnap
                };
                supabaseClientOpt.from('solstice_history').insert(rowPayload).then((res) => {
                    if (res && res.error) {
                        console.warn('[Solstice History] Échec insert Supabase :', res.error.message || res.error);
                    } else {
                        console.info('[Solstice History] Relevé archivé dans Supabase :', rowPayload.house_id, rowPayload.recorded_at);
                    }
                }).catch((err) => {
                    console.warn('[Solstice History] Exception insert Supabase :', err);
                });
            } catch (e) {
                console.warn('[Solstice History] Erreur synchro cloud :', e);
            }
        }

        return true;
    }

    async function hydrateHistoryFromCloud(supabaseClientOpt, houseIdOpt = null, houseConfigOpt = null) {
        if (isDemoMode() || !supabaseClientOpt || typeof supabaseClientOpt.from !== 'function') {
            return { loadedCount: 0, mergedCount: 0 };
        }
        try {
            const resolvedHouseId = String(houseIdOpt || window.__SOLSTICE_HOUSE_ID__ || 'foyer_principal');
            const { data, error } = await supabaseClientOpt
                .from('solstice_history')
                .select('recorded_at, t_ext, rh_ext, delta_sun, rooms_payload')
                .eq('house_id', resolvedHouseId)
                .order('recorded_at', { ascending: false })
                .limit(300);

            if (error) {
                console.warn('[Solstice History] Relecture cloud ignorée :', error.message || error);
                return { loadedCount: 0, mergedCount: 0 };
            }
            if (!Array.isArray(data) || data.length === 0) {
                return { loadedCount: 0, mergedCount: 0 };
            }

            const cloudPoints = [];
            data.forEach(row => {
                const ts = Date.parse(row.recorded_at);
                if (isNaN(ts) || !row.rooms_payload || typeof row.rooms_payload !== 'object') return;
                cloudPoints.push({
                    ts,
                    tExt: typeof row.t_ext === 'number' ? row.t_ext : 12,
                    rhExt: typeof row.rh_ext === 'number' ? Math.round(row.rh_ext) : 65,
                    deltaSun: typeof row.delta_sun === 'number' ? row.delta_sun : 0,
                    rooms: row.rooms_payload
                });
            });

            const localHistory = safeJsonGet(STORAGE_HISTORY, []);
            const merged = [...localHistory];
            let added = 0;
            const FIVE_MIN_MS = 5 * 60 * 1000;

            cloudPoints.forEach(cp => {
                const exists = merged.some(lp => Math.abs((lp.ts || 0) - cp.ts) < FIVE_MIN_MS);
                if (!exists) {
                    merged.push(cp);
                    added++;
                }
            });

            merged.sort((a, b) => (a.ts || 0) - (b.ts || 0));
            if (merged.length > MAX_HISTORY_POINTS) {
                merged.splice(0, merged.length - MAX_HISTORY_POINTS);
            }
            safeJsonSet(STORAGE_HISTORY, merged);

            // Reconstruire / compléter SOLSTICE_DAILY_STATS à partir des points cloud sans écraser les jours déjà plus riches
            const daily = safeJsonGet(STORAGE_DAILY, {});
            const houseCfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
            const cloudDailyAgg = {};

            merged.forEach(pt => {
                if (!pt.ts || !pt.rooms) return;
                const dayKey = new Date(pt.ts).toISOString().slice(0, 10);
                let sTa = 0, sRh = 0, sPmv = 0, cR = 0;
                Object.entries(pt.rooms).forEach(([rName, rVal]) => {
                    if (!rVal || typeof rVal.ta !== 'number') return;
                    const zCfg = Object.values(houseCfg).find(z => z && z.name === rName);
                    if (isOutdoorOrBuffer(rName, zCfg, false)) return;
                    sTa += rVal.ta;
                    sRh += (typeof rVal.rh === 'number' ? rVal.rh : 50);
                    sPmv += (typeof rVal.pmv === 'number' ? rVal.pmv : 0);
                    cR++;
                });
                if (cR === 0) return;
                if (!cloudDailyAgg[dayKey]) {
                    cloudDailyAgg[dayKey] = { samples: 0, neutralSamples: 0, sumTa: 0, sumRh: 0, sumPmv: 0, maxSolarKwh: 0 };
                }
                const agg = cloudDailyAgg[dayKey];
                const avgPmv = sPmv / cR;
                agg.samples++;
                if (avgPmv >= -0.25 && avgPmv <= 0.30) agg.neutralSamples++;
                agg.sumTa += (sTa / cR);
                agg.sumRh += (sRh / cR);
                agg.sumPmv += avgPmv;
            });

            Object.entries(cloudDailyAgg).forEach(([dayKey, agg]) => {
                if (!daily[dayKey] || (daily[dayKey].samples || 0) < agg.samples) {
                    const prevMaxSolar = daily[dayKey]?.maxSolarKwh || 0;
                    daily[dayKey] = { ...agg, maxSolarKwh: Math.max(prevMaxSolar, agg.maxSolarKwh || 0) };
                }
            });

            const dayKeys = Object.keys(daily).sort();
            if (dayKeys.length > 365) {
                dayKeys.slice(0, dayKeys.length - 365).forEach(k => delete daily[k]);
            }
            safeJsonSet(STORAGE_DAILY, daily);

            learnRoomThermalParameters(houseCfg);
            return { loadedCount: cloudPoints.length, mergedCount: merged.length, addedCount: added };
        } catch (e) {
            console.warn('[Solstice History] Erreur hydrateHistoryFromCloud :', e);
            return { loadedCount: 0, mergedCount: 0 };
        }
    }

    function exportCloudAIState() {
        return {
            model: safeJsonGet(STORAGE_AI_MODEL, null),
            proofs: safeJsonGet(STORAGE_PROOFS, []),
            anomalies: safeJsonGet(STORAGE_AI_ANOMALIES, []),
            exportedAt: Date.now()
        };
    }

    function importCloudAIState(aiState) {
        if (!aiState || typeof aiState !== 'object') return false;
        let updated = false;

        if (aiState.model && typeof aiState.model === 'object') {
            const localModel = safeJsonGet(STORAGE_AI_MODEL, { rooms: {}, updatedAt: 0 });
            if ((aiState.model.updatedAt || 0) >= (localModel.updatedAt || 0)) {
                safeJsonSet(STORAGE_AI_MODEL, aiState.model);
                updated = true;
            }
        }

        if (Array.isArray(aiState.proofs) && aiState.proofs.length > 0) {
            const localProofs = safeJsonGet(STORAGE_PROOFS, []);
            const byId = new Map();
            localProofs.forEach(p => { if (p && p.id) byId.set(p.id, p); });
            aiState.proofs.forEach(cp => {
                if (!cp || !cp.id) return;
                const existing = byId.get(cp.id);
                if (!existing || (cp.status === 'measured' && existing.status !== 'measured')) {
                    byId.set(cp.id, cp);
                }
            });
            const mergedProofs = Array.from(byId.values()).slice(-40);
            safeJsonSet(STORAGE_PROOFS, mergedProofs);
            updated = true;
        }

        if (Array.isArray(aiState.anomalies) && aiState.anomalies.length > 0) {
            const localAnom = safeJsonGet(STORAGE_AI_ANOMALIES, []);
            const byIdA = new Map();
            localAnom.forEach(a => { if (a && a.id) byIdA.set(a.id, a); });
            aiState.anomalies.forEach(ca => {
                if (!ca || !ca.id) return;
                const existing = byIdA.get(ca.id);
                if (!existing || (ca.status !== 'pending' && existing.status === 'pending')) {
                    byIdA.set(ca.id, ca);
                }
            });
            safeJsonSet(STORAGE_AI_ANOMALIES, Array.from(byIdA.values()).slice(-25));
            updated = true;
        }
        return updated;
    }

    function getAIAnomalies(statusFilter = null) {
        const list = safeJsonGet(STORAGE_AI_ANOMALIES, []);
        if (!Array.isArray(list)) return [];
        return statusFilter ? list.filter(a => a && a.status === statusFilter) : list;
    }

    function resolveAIAnomaly(anomalyId, cause) {
        const list = safeJsonGet(STORAGE_AI_ANOMALIES, []);
        if (!Array.isArray(list)) return null;
        const target = list.find(a => a && a.id === anomalyId);
        if (!target) return null;

        target.resolvedAt = Date.now();
        if (cause === 'real_envelope') {
            target.status = 'confirmed_real';
            target.cause = 'real_envelope';
        } else {
            target.status = 'explained';
            target.cause = cause || 'other';
        }
        safeJsonSet(STORAGE_AI_ANOMALIES, list);

        const updatedModel = learnRoomThermalParameters();
        if (!isDemoMode() && window.SolsticeStore && typeof window.SolsticeStore.syncAllToCloud === 'function') {
            window.SolsticeStore.syncAllToCloud();
        }
        if (typeof window.recalculerToutLeDashboard === 'function') {
            window.recalculerToutLeDashboard();
        } else if (window.SolsticeInsights && typeof window.SolsticeInsights.refreshIndex === 'function') {
            window.SolsticeInsights.refreshIndex();
        }
        return { anomaly: target, model: updatedModel };
    }

    function learnRoomThermalParameters(houseConfigOpt = null) {
        const history = safeJsonGet(STORAGE_HISTORY, []);
        const houseCfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const eng = getEngine();
        const existingModel = safeJsonGet(STORAGE_AI_MODEL, { rooms: {}, updatedAt: 0 });
        const model = { rooms: existingModel.rooms || {}, updatedAt: Date.now() };
        const storedAnomalies = safeJsonGet(STORAGE_AI_ANOMALIES, []);
        const anomById = new Map();
        (Array.isArray(storedAnomalies) ? storedAnomalies : []).forEach(a => {
            if (a && a.id) anomById.set(a.id, a);
        });

        // Fenêtres ±90 min expliquées par une action utilisateur (fenêtre, invités, cuisson, autre) à exclure du calcul
        const explainedByRoom = {};
        anomById.forEach(a => {
            if (a.status === 'explained' && a.roomName && typeof a.ts === 'number') {
                if (!explainedByRoom[a.roomName]) explainedByRoom[a.roomName] = [];
                explainedByRoom[a.roomName].push(a.ts);
            }
        });

        const roomObs = {};
        if (history.length >= 2) {
            for (let i = 1; i < history.length; i++) {
                const prev = history[i - 1];
                const curr = history[i];
                const dtHours = (curr.ts - prev.ts) / 3600000;
                if (dtHours < 0.25 || dtHours > 3.5) continue;

                const hCurr = new Date(curr.ts).getHours();
                const isNightSlot = (hCurr >= 21 || hCurr <= 6);

                Object.keys(curr.rooms || {}).forEach(rName => {
                    const pR = prev.rooms?.[rName];
                    const cR = curr.rooms[rName];
                    if (!pR || !cR) return;

                    if (!roomObs[rName]) {
                        roomObs[rName] = { tauRatios: [], events: [], anomalies: [], lastRate: null };
                    }
                    const dTa = cR.ta - pR.ta;
                    const dAh = cR.ah - pR.ah;
                    const ratePerHour = dTa / dtHours;
                    roomObs[rName].lastRate = parseFloat(ratePerHour.toFixed(2));

                    const isExplainedEpisode = (explainedByRoom[rName] || []).some(exTs => Math.abs(curr.ts - exTs) <= 90 * 60000);
                    if (isExplainedEpisode) return;

                    // Détection d'ouverture de fenêtre ou pic vapeur
                    if (dTa <= -0.7 && Math.abs(dAh) >= 0.8 && dtHours <= 1.2) {
                        roomObs[rName].events.push({ ts: curr.ts, type: 'window_open', label: `Ouverture fenêtre détectée (${dTa.toFixed(1)} °C, ΔHA ${dAh.toFixed(1)} g/m³)` });
                    } else if (dAh >= 1.5 && dtHours <= 1.2) {
                        roomObs[rName].events.push({ ts: curr.ts, type: 'vapor_peak', label: `Pic vapeur détecté (+${dAh.toFixed(1)} g/m³)` });
                    }

                    // Estimation nocturne du tau réel (sans chauffage apparent et écart ext suffisant)
                    const zCfg = Object.values(houseCfg).find(z => z && z.name === rName);
                    const tauTheo = (eng.calculateDynamicTau && zCfg) ? eng.calculateDynamicTau(zCfg) : 18;
                    const dTExt = pR.ta - ((prev.tExt + curr.tExt) * 0.5);

                    if (isNightSlot && dTExt >= 4.0 && dTa < -0.05 && dTa > -1.2 * dtHours) {
                        const predictedDrop = -dTExt * (1 - Math.exp(-dtHours / Math.max(8, tauTheo)));
                        if (predictedDrop < -0.04) {
                            const ratio = Math.max(0.55, Math.min(1.65, predictedDrop / dTa));
                            roomObs[rName].tauRatios.push(ratio);
                            // Détection dérive anormale (> 35% plus rapide que la théorie)
                            if (dTa < predictedDrop * 1.35 && Math.abs(dTa) >= 0.35) {
                                const msg = `Refroidissement rapide (${ratePerHour.toFixed(2)} °C/h vs ${(predictedDrop / dtHours).toFixed(2)} attendu) : vérifier ouvrant ou entrée d'air.`;
                                roomObs[rName].anomalies.push(msg);
                                const bucket6h = Math.floor(curr.ts / (6 * 3600000));
                                const anomId = `anom_${rName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${bucket6h}`;
                                if (!anomById.has(anomId)) {
                                    anomById.set(anomId, {
                                        id: anomId,
                                        roomName: rName,
                                        ts: curr.ts,
                                        kind: 'fast_cooling',
                                        observedRate: parseFloat(ratePerHour.toFixed(2)),
                                        expectedRate: parseFloat((predictedDrop / dtHours).toFixed(2)),
                                        ratio: parseFloat(ratio.toFixed(2)),
                                        status: 'pending',
                                        cause: null,
                                        message: msg
                                    });
                                }
                            }
                        }
                    }
                });
            }
        }

        // Réinjecter avec poids renforcé (×3) les anomalies confirmées comme représentatives du logement
        anomById.forEach(a => {
            if (a.status === 'confirmed_real' && a.roomName && typeof a.ratio === 'number') {
                if (!roomObs[a.roomName]) {
                    roomObs[a.roomName] = { tauRatios: [], events: [], anomalies: [], lastRate: a.observedRate ?? null };
                }
                roomObs[a.roomName].tauRatios.push(a.ratio, a.ratio, a.ratio);
            }
        });

        safeJsonSet(STORAGE_AI_ANOMALIES, Array.from(anomById.values()).slice(-25));

        Object.entries(roomObs).forEach(([rName, obs]) => {
            const prevRoom = model.rooms[rName] || {};
            const n = obs.tauRatios.length;
            const avgRatio = n > 0 ? (obs.tauRatios.reduce((a, b) => a + b, 0) / n) : 1.0;
            const learnedTauFactor = parseFloat(Math.max(0.65, Math.min(1.45, avgRatio)).toFixed(2));
            const learnedLossFactor = parseFloat(Math.max(0.75, Math.min(1.35, 1 / Math.max(0.65, learnedTauFactor))).toFixed(2));
            const confidencePct = Math.min(100, Math.round((n / 12) * 100));

            model.rooms[rName] = {
                ...prevRoom,
                learnedTauFactor,
                learnedLossFactor,
                observationsCount: n,
                confidencePct,
                eventsDetected: obs.events.slice(-5),
                anomalies: obs.anomalies.slice(-2),
                lastRatePerHour: obs.lastRate
            };
        });

        safeJsonSet(STORAGE_AI_MODEL, model);
        return model;
    }

    function getLearnedRoomFactors(zoneName) {
        if (!zoneName) return null;
        const model = safeJsonGet(STORAGE_AI_MODEL, null);
        return model?.rooms?.[zoneName] || null;
    }

    function registerActionBaseline(recItem, roomData = {}, envData = {}) {
        if (!recItem || !recItem.id) return;
        const proofs = safeJsonGet(STORAGE_PROOFS, []);
        if (proofs.some(p => p.id === recItem.id && p.status === 'pending')) return;

        const ta = typeof roomData.ta === 'number' ? roomData.ta : 20;
        const rh = typeof roomData.rh === 'number' ? roomData.rh : 50;
        const tStruct = typeof roomData.tStruct === 'number' ? roomData.tStruct : ta;

        proofs.push({
            id: recItem.id,
            actionKey: recItem.actionKey,
            zoneName: recItem.zoneName || 'Pièce',
            startedAt: Date.now(),
            plannedDurationMin: recItem.timerDurationMin || recItem.ventDurationMin || 15,
            beforeTa: parseFloat(ta.toFixed(1)),
            beforeRh: Math.round(rh),
            beforeAH: parseFloat(calcAH(ta, rh).toFixed(2)),
            beforeTStruct: parseFloat(tStruct.toFixed(1)),
            beforeTExt: envData.t_ext ?? 12,
            status: 'pending'
        });

        if (proofs.length > 40) proofs.splice(0, proofs.length - 40);
        safeJsonSet(STORAGE_PROOFS, proofs);
    }

    function evaluateActionBeforeAfter(scanData, nowTs = Date.now()) {
        if (!scanData || typeof scanData !== 'object') return [];
        const proofs = safeJsonGet(STORAGE_PROOFS, []);
        const model = safeJsonGet(STORAGE_AI_MODEL, { rooms: {}, updatedAt: 0 });
        let changed = false;

        proofs.forEach(p => {
            if (p.status !== 'pending') return;
            const elapsedMin = (nowTs - p.startedAt) / 60000;
            const targetEvalMin = Math.max(15, Math.min(90, p.plannedDurationMin || 15));
            if (elapsedMin < targetEvalMin) return;

            const rData = scanData[p.zoneName];
            if (!rData || typeof rData.ta !== 'number') return;

            const afterTa = parseFloat(rData.ta.toFixed(1));
            const afterRh = Math.round(rData.rh ?? p.beforeRh);
            const afterAH = parseFloat(calcAH(afterTa, afterRh).toFixed(2));

            p.afterTa = afterTa;
            p.afterRh = afterRh;
            p.afterAH = afterAH;
            p.measuredDeltaTa = parseFloat((afterTa - p.beforeTa).toFixed(1));
            p.measuredDeltaRh = afterRh - p.beforeRh;
            p.evaluatedAt = nowTs;
            p.status = 'measured';
            changed = true;

            // Ajustement automatique du facteur de durée par pièce & type d'action
            let factor = 1.0;
            if (p.actionKey === 'open_win_humidity' || p.actionKey === 'vmc_boost') {
                const drop = p.beforeRh - afterRh;
                if (drop < 3) factor = 1.25; // Moins efficace que prévu -> allonger légèrement la durée
                else if (drop >= 9) factor = 0.85; // Très efficace -> raccourcir pour économiser les parois
            } else if (p.actionKey === 'free_cooling' || p.actionKey === 'wall_precool') {
                const dropT = p.beforeTa - afterTa;
                if (dropT < 0.4) factor = 1.20;
                else if (dropT >= 1.8) factor = 0.85;
            } else if (p.actionKey === 'free_heating' || p.actionKey === 'wall_preheat') {
                const riseT = afterTa - p.beforeTa;
                if (riseT < 0.4) factor = 1.20;
                else if (riseT >= 1.5) factor = 0.85;
            }

            if (!model.rooms[p.zoneName]) model.rooms[p.zoneName] = { learnedTauFactor: 1.0, learnedLossFactor: 1.0, confidencePct: 10, durationFactors: {} };
            if (!model.rooms[p.zoneName].durationFactors) model.rooms[p.zoneName].durationFactors = {};
            const prevF = model.rooms[p.zoneName].durationFactors[p.actionKey] || 1.0;
            const blended = parseFloat(Math.max(0.70, Math.min(1.60, (prevF * 0.6) + (factor * 0.4))).toFixed(2));
            model.rooms[p.zoneName].durationFactors[p.actionKey] = blended;
            p.learnedFactorApplied = blended;
        });

        if (changed) {
            model.updatedAt = nowTs;
            safeJsonSet(STORAGE_PROOFS, proofs);
            safeJsonSet(STORAGE_AI_MODEL, model);
        }
        return proofs;
    }

    function getLearnedDurationFactor(zoneName, actionKey) {
        const model = safeJsonGet(STORAGE_AI_MODEL, null);
        const f = model?.rooms?.[zoneName]?.durationFactors?.[actionKey];
        return (typeof f === 'number' && !isNaN(f)) ? f : 1.0;
    }

    function computePeriodicReports(period = 'monthly') {
        const daily = safeJsonGet(STORAGE_DAILY, {});
        const now = new Date();
        const cutoffDays = period === 'annual' ? 365 : 30;
        const cutoffMs = now.getTime() - (cutoffDays * 86400000);

        let samples = 0, neutralSamples = 0, sumTa = 0, sumRh = 0, sumPmv = 0, solarKwhFree = 0, daysCount = 0;
        Object.entries(daily).forEach(([dayStr, d]) => {
            const ts = Date.parse(dayStr);
            if (isNaN(ts) || ts < cutoffMs) return;
            daysCount++;
            samples += (d.samples || 0);
            neutralSamples += (d.neutralSamples || 0);
            sumTa += (d.sumTa || 0);
            sumRh += (d.sumRh || 0);
            sumPmv += (d.sumPmv || 0);
            solarKwhFree += (d.maxSolarKwh || 0);
        });

        const lifecycle = safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { recos: {} });
        const todayCompleted = Object.values(lifecycle.recos || {}).filter(r => r && r.status === 'completed');
        let savedEurToday = 0;
        todayCompleted.forEach(item => {
            const rf = (item.reactivityPercent !== undefined ? item.reactivityPercent / 100 : 1.0);
            if (item.unitImpact && typeof item.unitImpact.eur100 === 'number') {
                savedEurToday += (item.unitImpact.eur100 * rf);
            }
        });
        const cagnotteEur = (parseFloat(localStorage.getItem('SOLSTICE_CAGNOTTE_EUR')) || 0) + savedEurToday;

        return {
            period,
            daysCount,
            samplesCount: samples,
            neutralComfortPct: samples > 0 ? Math.round((neutralSamples / samples) * 100) : null,
            avgTa: samples > 0 ? parseFloat((sumTa / samples).toFixed(1)) : null,
            avgRh: samples > 0 ? Math.round(sumRh / samples) : null,
            avgPmv: samples > 0 ? parseFloat((sumPmv / samples).toFixed(2)) : null,
            solarKwhFree: parseFloat(solarKwhFree.toFixed(1)),
            actionsCompletedToday: todayCompleted.length,
            totalSavedEur: parseFloat(cagnotteEur.toFixed(2))
        };
    }

    function resetAILearning() {
        localStorage.removeItem(STORAGE_HISTORY);
        localStorage.removeItem(STORAGE_DAILY);
        localStorage.removeItem(STORAGE_AI_MODEL);
        localStorage.removeItem(STORAGE_PROOFS);
        localStorage.removeItem(STORAGE_AI_ANOMALIES);
    }

    function getSupabaseHistorySql() {
        return `-- 1. Table d'archivage horaire / périodique des capteurs
CREATE TABLE IF NOT EXISTS public.solstice_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    house_id text NOT NULL DEFAULT 'foyer_principal',
    recorded_at timestamptz NOT NULL DEFAULT now(),
    t_ext double precision,
    rh_ext integer,
    delta_sun double precision,
    rooms_payload jsonb NOT NULL
);

-- 2. Index pour lecture rapide par bâtiment et par date
CREATE INDEX IF NOT EXISTS idx_solstice_history_house_date
    ON public.solstice_history (house_id, recorded_at DESC);

-- 3. Sécurité (Row Level Security) avec conversion explicite ::text
ALTER TABLE public.solstice_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "solstice_history_auth" ON public.solstice_history;
CREATE POLICY "solstice_history_auth" ON public.solstice_history
    FOR ALL
    USING (
        auth.role() = 'authenticated'
        AND (
            solstice_history.house_id = 'foyer_principal'
            OR EXISTS (
                SELECT 1 FROM public.house_members hm
                WHERE hm.user_id::text = auth.uid()::text
                  AND hm.house_id::text = solstice_history.house_id::text
            )
        )
    )
    WITH CHECK (
        auth.role() = 'authenticated'
        AND (
            solstice_history.house_id = 'foyer_principal'
            OR EXISTS (
                SELECT 1 FROM public.house_members hm
                WHERE hm.user_id::text = auth.uid()::text
                  AND hm.house_id::text = solstice_history.house_id::text
            )
        )
    );`;
    }

    function getMultiHouseSetupSql() {
        return `-- ============================================================
-- SOLSTICE MULTI-MAISONS (EXPERT MULTI-CLIENTS + CLIENT ISOLÉ)
-- À exécuter dans Supabase -> SQL Editor
-- ============================================================

-- 1. Créer un nouveau logement client
INSERT INTO public.houses (id, name)
VALUES ('client_dupont_01', 'Maison Dupont — Reims')
ON CONFLICT (id) DO NOTHING;

-- 2. Donner l'accès Expert (plusieurs maisons possibles pour votre compte)
-- Remplacez <VOTRE_USER_UUID_EXPERT> et <CLIENT_USER_UUID> depuis Authentication -> Users
INSERT INTO public.house_members (house_id, user_id, role)
VALUES
    ('client_dupont_01', '<VOTRE_USER_UUID_EXPERT>', 'admin'),
    ('client_dupont_01', '<CLIENT_USER_UUID>', 'member')
ON CONFLICT DO NOTHING;

-- 3. RLS stricte sur solstice_store (chaque utilisateur ne voit que ses maisons)
ALTER TABLE public.solstice_store ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "solstice_store_auth" ON public.solstice_store;
CREATE POLICY "solstice_store_auth" ON public.solstice_store
    FOR ALL
    USING (
        auth.role() = 'authenticated'
        AND (
            solstice_store.house_id = 'foyer_principal'
            OR EXISTS (
                SELECT 1 FROM public.house_members hm
                WHERE hm.user_id::text = auth.uid()::text
                  AND hm.house_id::text = solstice_store.house_id::text
            )
        )
    )
    WITH CHECK (
        auth.role() = 'authenticated'
        AND (
            solstice_store.house_id = 'foyer_principal'
            OR EXISTS (
                SELECT 1 FROM public.house_members hm
                WHERE hm.user_id::text = auth.uid()::text
                  AND hm.house_id::text = solstice_store.house_id::text
            )
        )
    );`;
    }

    function getShellyBluGatewayGuide() {
        return `// Script à coller sur votre Passerelle Shelly (Shelly BLU Gateway / Plus Plug S)
// Remonte les capteurs Shelly BLU H&T (Bluetooth BTHome v2) SANS Make.com
let ENDPOINT_URL = "https://VOTRE_PROJET.supabase.co/functions/v1/solstice-shelly-ingest";
let HOUSE_TOKEN  = "VOTRE_TOKEN_MAISON";
let latest = {};

BLE.Scanner.Subscribe(function (ev, res) {
  if (ev !== BLE.Scanner.SCAN_RESULT || !res || !res.service_data || !res.service_data.fcd2) return;
  let bth = BTHome.parse(res.service_data.fcd2);
  if (!bth) return;
  let mac = res.addr.toLowerCase();
  if (!latest[mac]) latest[mac] = { id: mac, mac: mac };
  if (typeof bth.temperature === "number") latest[mac].temperature = bth.temperature;
  if (typeof bth.humidity === "number") latest[mac].humidity = bth.humidity;
  if (typeof bth.battery === "number") latest[mac].battery = bth.battery;
  if (typeof bth.window === "boolean") latest[mac].actualWindowOpen = bth.window;
});
BLE.Scanner.Start({ duration_ms: BLE.Scanner.INFINITE_SCAN, active: false });

Timer.set(60000, true, function () {
  let list = [];
  for (let k in latest) list.push(latest[k]);
  if (list.length === 0) return;
  Shelly.call("HTTP.POST", {
    url: ENDPOINT_URL,
    headers: { "Authorization": "Bearer " + HOUSE_TOKEN },
    body: JSON.stringify({ sensors: list })
  });
});`;
    }

    function getWeatherProxyEdgeFunctionGuide() {
        return `// Edge Function Supabase (Deno) — Proxy Météo sécurisé (masque OPENWEATHER_API_KEY côté serveur)
// Déploiement :
//   supabase secrets set OPENWEATHER_API_KEY=VOTRE_CLE_OPENWEATHER
//   supabase functions deploy solstice-weather-proxy --no-verify-jwt
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const apiKey = Deno.env.get("OPENWEATHER_API_KEY");
    if (!apiKey) return new Response(JSON.stringify({ error: "OPENWEATHER_API_KEY missing" }), { status: 500, headers: corsHeaders });
    const url = new URL(req.url);
    const mode = url.searchParams.get("mode") || "onecall";
    let targetUrl = "";
    if (mode === "geo") {
      const q = url.searchParams.get("q") || "Paris";
      targetUrl = \`https://api.openweathermap.org/geo/1.0/direct?q=\${encodeURIComponent(q)}&limit=1&appid=\${apiKey}\`;
    } else {
      const lat = url.searchParams.get("lat") || "49.2583";
      const lon = url.searchParams.get("lon") || "4.0317";
      targetUrl = \`https://api.openweathermap.org/data/3.0/onecall?lat=\${encodeURIComponent(lat)}&lon=\${encodeURIComponent(lon)}&appid=\${apiKey}&units=metric&lang=fr\`;
    }
    const upstream = await fetch(targetUrl);
    const data = await upstream.text();
    return new Response(data, { status: upstream.status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});`;
    }

    // ========================================================================
    // 4A-bis. SANTÉ CAPTEURS SHELLY, COLLECTE 24H/24, NOTIFS, ONBOARDING & PDF
    // ========================================================================
    function detectTelemetryCadence(historyOpt = null, houseConfigOpt = null) {
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {});
        const history = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const slice = Array.isArray(history) ? history.slice(-13) : [];
        const intervals = [];
        for (let i = 1; i < slice.length; i++) {
            const p = slice[i - 1];
            const c = slice[i];
            if (!p || !c || typeof p.ts !== 'number' || typeof c.ts !== 'number') continue;
            const dtMin = (c.ts - p.ts) / 60000;
            if (dtMin >= 1 && dtMin <= 720) intervals.push(dtMin);
        }
        intervals.sort((a, b) => a - b);
        let medianIntervalMin = null;
        if (intervals.length > 0) {
            const mid = Math.floor(intervals.length / 2);
            const med = (intervals.length % 2 === 0) ? ((intervals[mid - 1] + intervals[mid]) / 2) : intervals[mid];
            medianIntervalMin = parseFloat(med.toFixed(1));
        }
        const cfgAutoMin = parseFloat(cfg?.global?.autoScanIntervalMin);
        const isAuto = Boolean(
            (cfgAutoMin > 0 && cfgAutoMin <= 20) ||
            cfg?.global?.autoIngestActive === true ||
            (medianIntervalMin !== null && medianIntervalMin <= 20)
        );
        return {
            mode: isAuto ? 'auto' : 'manual',
            medianIntervalMin,
            isAutoReady: isAuto
        };
    }

    function getSensorAckMap() {
        const raw = safeJsonGet(STORAGE_SENSOR_ACK, {});
        return (raw && typeof raw === 'object') ? raw : {};
    }

    function isSensorWarningAcked(roomName, nowMs = Date.now()) {
        if (!roomName) return false;
        const map = getSensorAckMap();
        const exp = map[roomName];
        return (typeof exp === 'number' && exp > nowMs);
    }

    function acknowledgeSensorWarning(roomName, hours = 24, nowMs = Date.now()) {
        if (!roomName) return false;
        const map = getSensorAckMap();
        map[roomName] = nowMs + (Math.max(1, hours) * 3600000);
        safeJsonSet(STORAGE_SENSOR_ACK, map);
        if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
            window.showSolsticeToast(`✓ Relevé de « ${roomName} » marqué normal pendant ${hours}h.`, 'success', 3500);
        }
        if (typeof window !== 'undefined' && typeof window.recalculerToutLeDashboard === 'function') {
            window.recalculerToutLeDashboard();
        } else if (window.SolsticeInsights && typeof window.SolsticeInsights.refreshIndex === 'function') {
            window.SolsticeInsights.refreshIndex();
        }
        return true;
    }

    const SENSOR_FLAG_LABELS_FR = {
        missing: 'Aucune mesure reçue',
        stale: 'Relevé ancien (> 4h)',
        stale_manual: 'Dernier scan ancien',
        low_battery: 'Pile faible',
        sun_spike: 'Surchauffe soleil direct suspectée',
        rh_saturation: 'Humidité élevée durable',
        cold_wall_bias: 'Biais paroi froide suspecté'
    };

    function computeSensorConfidence(zoneConfig, roomData, historyOpt = null, envDataOpt = null, nowMs = Date.now(), telemetryModeOpt = null) {
        const history = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const telemetryMode = telemetryModeOpt || detectTelemetryCadence(history).mode;
        const flags = [];

        if (!roomData || typeof roomData.ta !== 'number' || isNaN(roomData.ta)) {
            return {
                score: 0,
                level: 'low',
                flags: ['missing'],
                reasonFr: [SENSOR_FLAG_LABELS_FR.missing],
                breakdown: { age: 0, battery: 1, sun: 1, saturation: 1, wall: 1 },
                telemetryMode
            };
        }

        const rName = zoneConfig?.name || '';
        const rh = (typeof roomData.rh === 'number' && !isNaN(roomData.rh)) ? roomData.rh : 50;
        const bat = (typeof roomData.battery === 'number' && !isNaN(roomData.battery)) ? roomData.battery : null;
        const lastSeenTs = (typeof roomData.lastSeenTs === 'number' && !isNaN(roomData.lastSeenTs)) ? roomData.lastSeenTs : null;

        // 1. Fraîcheur / Âge de la mesure
        let fAge = 0.75;
        if (lastSeenTs !== null) {
            const ageMin = Math.max(0, (nowMs - lastSeenTs) / 60000);
            if (telemetryMode === 'auto') {
                if (ageMin <= 20) fAge = 1.0;
                else if (ageMin <= 60) fAge = 0.85;
                else if (ageMin <= 240) fAge = 0.55;
                else { fAge = 0.15; flags.push('stale'); }
            } else {
                if (ageMin <= 90) fAge = 1.0;
                else if (ageMin <= 240) fAge = 0.80;
                else if (ageMin <= 720) fAge = 0.50;
                else { fAge = 0.20; flags.push('stale_manual'); }
            }
        }

        // 2. Batterie
        let fBat = 1.0;
        if (bat !== null && bat <= 5) {
            fBat = 0.65;
            flags.push('low_battery');
        } else if (bat !== null && bat <= 15) {
            fBat = 0.85;
            flags.push('low_battery');
        }

        // Environnement extérieur de référence
        const eng = getEngine();
        const storedEnv = safeJsonGet('SOLSTICE_ENV_DATA', {}) || {};
        const effOut = (eng.getEffectiveOutdoorAir) ? eng.getEffectiveOutdoorAir() : null;
        const tExtRaw = envDataOpt?.t_ext ?? envDataOpt?.outdoorTemp ?? storedEnv.t_ext ?? effOut?.tAir;
        const tExt = (typeof tExtRaw === 'number' && !isNaN(tExtRaw)) ? tExtRaw : null;
        const sunFactorRaw = envDataOpt?.sunFactor ?? envDataOpt?.sun_factor ?? effOut?.sunFactor;
        const sunFactor = (typeof sunFactorRaw === 'number' && !isNaN(sunFactorRaw)) ? sunFactorRaw : 0;

        // Historique propre à la pièce
        const roomHist = [];
        if (rName && Array.isArray(history)) {
            for (let i = Math.max(0, history.length - 12); i < history.length; i++) {
                const pt = history[i];
                const rr = pt?.rooms?.[rName];
                if (pt && typeof pt.ts === 'number' && rr && typeof rr.ta === 'number') {
                    roomHist.push({
                        ts: pt.ts,
                        ta: rr.ta,
                        rh: (typeof rr.rh === 'number') ? rr.rh : 50,
                        ah: (typeof rr.ah === 'number') ? rr.ah : calcAH(rr.ta, (typeof rr.rh === 'number') ? rr.rh : 50)
                    });
                }
            }
        }

        // 3. Pic soleil direct sur capteur
        let fSun = 1.0;
        let hasSunSpike = false;
        const usages = Array.isArray(zoneConfig?.usages) ? zoneConfig.usages : [];
        const lowName = rName.toLowerCase();
        const isSolarRoom = usages.includes('veranda') || usages.includes('loggia') || lowName.includes('veranda') || lowName.includes('véranda') || lowName.includes('loggia');
        if (roomData.ta >= 38) {
            hasSunSpike = true;
        } else if (!isSolarRoom && tExt !== null && tExt >= 18 && sunFactor >= 0.4 && roomData.ta >= (tExt + 16)) {
            hasSunSpike = true;
        } else if (roomHist.length >= 2) {
            const p = roomHist[roomHist.length - 2];
            const c = roomHist[roomHist.length - 1];
            const dtMin = (c.ts - p.ts) / 60000;
            const dTa = c.ta - p.ta;
            const dAh = c.ah - p.ah;
            if (dtMin >= 2 && dtMin <= 35 && dTa >= 3.5 && Math.abs(dAh) <= 1.2) {
                hasSunSpike = true;
            }
        }
        if (hasSunSpike) {
            fSun = 0.45;
            flags.push('sun_spike');
        }

        // 4. Saturation HR capteur (70–75 %+ durable ou >= 92 %)
        let fSat = 1.0;
        if (rh >= 92) {
            fSat = 0.60;
            flags.push('rh_saturation');
        } else if (rh >= 75) {
            const recentRh = roomHist.slice(-3);
            if (recentRh.length >= 3 && recentRh.every(x => x.rh >= 75)) {
                fSat = 0.75;
                flags.push('rh_saturation');
            }
        }

        // 5. Biais mur froid
        let fWall = 1.0;
        const tempOffset = parseFloat(zoneConfig?.surfaceCalibration?.tempOffsetC);
        const insStr = String(zoneConfig?.insulation || 'none').toLowerCase().trim();
        const isUninsulated = !zoneConfig?.insulation || insStr === 'none' || insStr === 'aucune' || insStr === 'uninsulated';
        if ((!isNaN(tempOffset) && tempOffset <= -3.5 && isUninsulated) || (tExt !== null && tExt < 12 && roomData.ta < (tExt - 2))) {
            fWall = 0.80;
            flags.push('cold_wall_bias');
        }

        const score = parseFloat(Math.max(0, Math.min(1, fAge * fBat * fSun * fSat * fWall)).toFixed(2));
        const level = score >= 0.75 ? 'high' : (score >= 0.50 ? 'medium' : 'low');
        const reasonFr = flags.map(fl => SENSOR_FLAG_LABELS_FR[fl] || fl);

        return {
            score,
            level,
            flags,
            reasonFr,
            breakdown: { age: fAge, battery: fBat, sun: fSun, saturation: fSat, wall: fWall },
            telemetryMode
        };
    }

    function evaluateSensorsHealth(houseConfig, scanData, nowMs = Date.now()) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {});
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {});
        const history = safeJsonGet(STORAGE_HISTORY, []);
        const cadence = detectTelemetryCadence(history, cfg);
        const items = [];
        const lowBatteryRooms = [];
        const staleRooms = [];
        const missingRooms = [];
        const lowConfidenceRooms = [];
        let okCount = 0;
        let confSum = 0;
        const BIAS_FLAGS = new Set(['sun_spike', 'rh_saturation', 'cold_wall_bias']);

        Object.entries(cfg).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object') return;
            const zName = zone.name || zId;
            if (!zone.sensorId && !(scan && scan[zName])) return;
            const rd = (scan && scan[zName]) || null;
            const hasMeasure = Boolean(rd && typeof rd.ta === 'number' && !isNaN(rd.ta));
            const lastSeenTs = rd?.lastSeenTs || null;
            const ageHours = lastSeenTs ? parseFloat(((nowMs - lastSeenTs) / 3600000).toFixed(1)) : null;
            const isStale = Boolean(lastSeenTs && (nowMs - lastSeenTs) > (4 * 3600 * 1000));
            const bat = (typeof rd?.battery === 'number' && !isNaN(rd.battery)) ? Math.round(rd.battery) : null;
            const isLowBat = Boolean(bat !== null && bat <= 15);
            const conf = computeSensorConfidence(zone, rd, history, scan?.__ENV__ || null, nowMs, cadence.mode);
            const acked = isSensorWarningAcked(zName, nowMs);
            const hasOnlyAckableBias = conf.flags.length > 0 && conf.flags.every(fl => BIAS_FLAGS.has(fl));

            let status = 'ok';
            if (!hasMeasure) {
                status = 'missing';
                missingRooms.push(zName);
            } else if (isStale) {
                status = 'stale';
                staleRooms.push(zName);
            } else if (isLowBat) {
                status = 'low_battery';
                lowBatteryRooms.push(zName);
            } else {
                okCount++;
            }

            if (hasMeasure && conf.score < 0.50 && !(acked && hasOnlyAckableBias)) {
                lowConfidenceRooms.push(zName);
            }
            confSum += conf.score;

            items.push({
                zoneId: zId,
                roomName: zName,
                sensorId: zone.sensorId || '',
                status,
                battery: bat,
                rssi: (typeof rd?.rssi === 'number') ? rd.rssi : null,
                ageHours,
                lastSeenTs,
                ta: hasMeasure ? rd.ta : null,
                rh: hasMeasure ? rd.rh : null,
                confidence: conf.score,
                confidenceLevel: conf.level,
                confidenceFlags: conf.flags,
                reasonFr: conf.reasonFr,
                acked
            });
        });

        const overallStatus = (staleRooms.length > 0 || missingRooms.length > 0)
            ? 'error'
            : ((lowBatteryRooms.length > 0 || lowConfidenceRooms.length > 0) ? 'warn' : 'ok');

        const avgConfidence = items.length > 0 ? parseFloat((confSum / items.length).toFixed(2)) : 0;

        return {
            total: items.length,
            okCount,
            lowBatteryRooms,
            staleRooms,
            missingRooms,
            lowConfidenceRooms,
            avgConfidence,
            telemetryMode: cadence.mode,
            overallStatus,
            items
        };
    }

    function getShellyCloudCronIngestGuide() {
        return `// 1. Edge Function Supabase (Deno) : solstice-shelly-ingest
// Supporte : (A) Push passerelle Shelly BLU Gateway (POST Bearer) OU (B) Cron Cloud Shelly 15 min
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const houseId = body.house_id || "foyer_principal";
  const nowTs = Date.now();
  let sensors = Array.isArray(body.sensors) ? body.sensors : [];

  // Fallback Cron : interrogation directe de Shelly Cloud (/device/all_status)
  if (sensors.length === 0 && Deno.env.get("SHELLY_SERVER_URI") && Deno.env.get("SHELLY_AUTH_KEY")) {
    const r = await fetch(\`\${Deno.env.get("SHELLY_SERVER_URI")}/device/all_status\`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: \`auth_key=\${encodeURIComponent(Deno.env.get("SHELLY_AUTH_KEY")!)}\`
    });
    const raw = await r.json();
    const devs = raw?.data?.devices_status || {};
    Object.values(devs).forEach((d: any) => {
      Object.entries(d || {}).forEach(([k, v]: [string, any]) => {
        if (k.startsWith("bthomesensor:") && v?.addr) {
          sensors.push({ id: v.addr, mac: v.addr, temperature: v.temperature, humidity: v.humidity, battery: v.battery, lastSeenTs: nowTs });
        }
      });
    });
  }

  // Mise à jour solstice_store + archivage dans solstice_history (collecte 24h/24)
  const { data: storeRow } = await sb.from("solstice_store").select("house_config, donnees_habitat").eq("house_id", houseId).single();
  const cfg = storeRow?.house_config || {};
  const scan = { ...(storeRow?.donnees_habitat || {}) };
  Object.values(cfg).forEach((z: any) => {
    if (!z || typeof z !== "object" || !z.sensorId || !z.name) return;
    const normZ = String(z.sensorId).toLowerCase().replace(/[:\\-\\s]/g, "");
    const match = sensors.find((s: any) => String(s.mac || s.id || "").toLowerCase().replace(/[:\\-\\s]/g, "") === normZ);
    if (match && typeof match.temperature === "number") {
      scan[z.name] = { ...(scan[z.name] || {}), ta: match.temperature, rh: match.humidity, battery: match.battery ?? null, lastSeenTs: nowTs };
    }
  });
  await sb.from("solstice_store").update({ donnees_habitat: scan, updated_at: new Date().toISOString() }).eq("house_id", houseId);
  await sb.from("solstice_history").insert({ house_id: houseId, recorded_at: new Date().toISOString(), rooms_json: scan });
  return new Response(JSON.stringify({ ok: true, count: sensors.length }), { headers: { "Content-Type": "application/json" } });
});

-- 2. Planification pg_cron toutes les 15 min dans Supabase SQL Editor :
-- SELECT cron.schedule('solstice-shelly-15m', '*/15 * * * *', $$
--   SELECT net.http_post(url:='https://VOTRE_PROJET.supabase.co/functions/v1/solstice-shelly-ingest', headers:='{"Authorization":"Bearer SERVICE_ROLE_KEY"}'::jsonb, body:='{"house_id":"foyer_principal"}'::jsonb);
-- $$);`;
    }

    // ------------------------------------------------------------------------
    // MOTEUR D'ALERTES P0–P3, SCORE S_P1, AUTO-ADAPTATION, PREVIEW 7J & SCORE
    // ------------------------------------------------------------------------
    const NOTIF_PROFILE_THRESHOLDS = { discret: 45, equilibre: 30, expert: 22 };
    const ACTION_EFFORT_MAP = {
        heating_trim: 0.15,
        heating_boost: 0.15,
        heating_setback_night: 0.15,
        heating_inertia_cut: 0.15,
        cooling_eco_guard: 0.15,
        fan_assist: 0.15,
        vmc_boost: 0.15,
        vmc_reduce: 0.15,
        vmc_humidify: 0.15,
        vmc_night_cool: 0.15,
        shutter_close: 0.25,
        shutter_close_night: 0.25,
        sun_heat: 0.25,
        shutter_reopen_shade: 0.25,
        shutter_open_night: 0.25,
        thermal_curtain: 0.25,
        anticipate_sun: 0.25,
        open_win_humidity: 0.60,
        open_win_humidify: 0.60,
        free_cooling: 0.60,
        free_heating: 0.60,
        wall_precool: 0.60,
        wall_preheat: 0.60
    };
    const SHUTTER_ACTION_KEYS = new Set([
        'shutter_close', 'shutter_close_night', 'sun_heat',
        'shutter_reopen_shade', 'shutter_open_night', 'thermal_curtain', 'anticipate_sun'
    ]);
    const COST_PENALTY_KEYS = new Set(['heating_boost', 'cooling_eco_guard']);

    function clampNum(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function getNotificationPrefs() {
        const def = {
            enabled: true,
            profile: 'discret',
            adaptiveThetaP1: 45,
            autoAdapt: true,
            maxPerDay: 2,
            minIntervalHours: 2,
            quietStartHour: 22,
            quietEndMin: 450, // 07h30
            briefingSlot: 'morning',
            pauseUntilTs: null,
            pauseMode: null,
            disabledActions: {}
        };
        const raw = safeJsonGet(STORAGE_NOTIF_PREFS, null);
        if (!raw || typeof raw !== 'object') return def;
        const merged = { ...def, ...raw };
        if (!Object.prototype.hasOwnProperty.call(NOTIF_PROFILE_THRESHOLDS, merged.profile)) {
            merged.profile = 'discret';
        }
        if (typeof merged.adaptiveThetaP1 !== 'number' || isNaN(merged.adaptiveThetaP1)) {
            merged.adaptiveThetaP1 = NOTIF_PROFILE_THRESHOLDS[merged.profile];
        }
        if (!merged.disabledActions || typeof merged.disabledActions !== 'object') {
            merged.disabledActions = {};
        }
        return merged;
    }

    function setNotificationPrefs(prefs) {
        const current = getNotificationPrefs();
        const patch = (prefs && typeof prefs === 'object') ? { ...prefs } : {};
        if (patch.profile && Object.prototype.hasOwnProperty.call(NOTIF_PROFILE_THRESHOLDS, patch.profile) && patch.adaptiveThetaP1 === undefined) {
            patch.adaptiveThetaP1 = NOTIF_PROFILE_THRESHOLDS[patch.profile];
        }
        const merged = { ...current, ...patch };
        if (patch.disabledActions && typeof patch.disabledActions === 'object') {
            merged.disabledActions = { ...(current.disabledActions || {}), ...patch.disabledActions };
        }
        safeJsonSet(STORAGE_NOTIF_PREFS, merged);
        return merged;
    }

    function setNotificationPause(mode, nowMs = Date.now()) {
        if (mode === '24h') {
            return setNotificationPrefs({ pauseUntilTs: nowMs + (24 * 3600000), pauseMode: '24h' });
        }
        if (mode === '7d') {
            return setNotificationPrefs({ pauseUntilTs: nowMs + (7 * 86400000), pauseMode: '7d' });
        }
        if (mode === 'intersaison') {
            return setNotificationPrefs({ pauseUntilTs: nowMs + (45 * 86400000), pauseMode: 'intersaison' });
        }
        return setNotificationPrefs({ pauseUntilTs: null, pauseMode: null });
    }

    function getNotificationEngagement() {
        const def = { events: [], ignoredStreak: 0, notRelevantByType: {}, lastAutoAdjustTs: 0, lastAutoAdjustCount: 0 };
        const raw = safeJsonGet(STORAGE_NOTIF_ENGAGEMENT, null);
        if (!raw || typeof raw !== 'object') return def;
        return {
            events: Array.isArray(raw.events) ? raw.events : [],
            ignoredStreak: (typeof raw.ignoredStreak === 'number' && !isNaN(raw.ignoredStreak)) ? Math.max(0, raw.ignoredStreak) : 0,
            notRelevantByType: (raw.notRelevantByType && typeof raw.notRelevantByType === 'object') ? raw.notRelevantByType : {},
            lastAutoAdjustTs: (typeof raw.lastAutoAdjustTs === 'number') ? raw.lastAutoAdjustTs : 0,
            lastAutoAdjustCount: (typeof raw.lastAutoAdjustCount === 'number') ? raw.lastAutoAdjustCount : 0
        };
    }

    function recalculateAdaptiveThetaP1(engState = null, nowMs = Date.now()) {
        const prefs = getNotificationPrefs();
        if (prefs.autoAdapt === false) {
            return { adjusted: false, prevTheta: prefs.adaptiveThetaP1, newTheta: prefs.adaptiveThetaP1, actionRate: null };
        }
        const eng = engState || getNotificationEngagement();
        const resolved = (eng.events || []).filter(ev => ev && (ev.outcome === 'done' || ev.outcome === 'ignored' || ev.outcome === 'not_relevant'));
        if (resolved.length < 5) {
            return { adjusted: false, prevTheta: prefs.adaptiveThetaP1, newTheta: prefs.adaptiveThetaP1, actionRate: null };
        }
        const sinceLast = resolved.length - (eng.lastAutoAdjustCount || 0);
        if (eng.lastAutoAdjustCount > 0 && sinceLast < 5) {
            return { adjusted: false, prevTheta: prefs.adaptiveThetaP1, newTheta: prefs.adaptiveThetaP1, actionRate: null };
        }

        const recent = resolved.slice(-10);
        const doneEvents = recent.filter(ev => ev.outcome === 'done');
        const actionRate = doneEvents.length / Math.max(1, recent.length);
        const fastDoneCount = doneEvents.filter(ev => typeof ev.elapsedMin === 'number' && ev.elapsedMin <= 20).length;
        const fastDoneRate = fastDoneCount / Math.max(1, doneEvents.length);

        const prevTheta = prefs.adaptiveThetaP1;
        let newTheta = prevTheta;
        if (actionRate > 0.70 || (actionRate >= 0.70 && fastDoneRate >= 0.60)) {
            newTheta = Math.max(22, prevTheta - 3);
        } else if (actionRate < 0.30) {
            newTheta = Math.min(60, prevTheta + 5);
        }

        eng.lastAutoAdjustTs = nowMs;
        eng.lastAutoAdjustCount = resolved.length;
        safeJsonSet(STORAGE_NOTIF_ENGAGEMENT, eng);

        if (newTheta !== prevTheta) {
            setNotificationPrefs({ adaptiveThetaP1: newTheta });
            return { adjusted: true, prevTheta, newTheta, actionRate: parseFloat(actionRate.toFixed(2)), fastDoneRate: parseFloat(fastDoneRate.toFixed(2)) };
        }
        return { adjusted: false, prevTheta, newTheta, actionRate: parseFloat(actionRate.toFixed(2)), fastDoneRate: parseFloat(fastDoneRate.toFixed(2)) };
    }

    function recordNotificationEngagement(outcome, meta = {}, nowMs = Date.now()) {
        const validOutcomes = ['done', 'later', 'ignored', 'not_relevant', 'away'];
        const cleanOutcome = validOutcomes.includes(outcome) ? outcome : 'ignored';
        const eng = getNotificationEngagement();

        eng.events.push({
            ts: nowMs,
            outcome: cleanOutcome,
            actionKey: meta.actionKey || null,
            zoneName: meta.zoneName || null,
            elapsedMin: (typeof meta.elapsedMin === 'number' && !isNaN(meta.elapsedMin)) ? meta.elapsedMin : null,
            reactivityPercent: (typeof meta.reactivityPercent === 'number' && !isNaN(meta.reactivityPercent)) ? meta.reactivityPercent : null
        });
        if (eng.events.length > 30) {
            eng.events.splice(0, eng.events.length - 30);
        }

        if (cleanOutcome === 'done') {
            eng.ignoredStreak = 0;
        } else if (cleanOutcome === 'ignored') {
            eng.ignoredStreak = (eng.ignoredStreak || 0) + 1;
        } else if (cleanOutcome === 'not_relevant') {
            eng.ignoredStreak = (eng.ignoredStreak || 0) + 1;
            if (meta.actionKey) {
                eng.notRelevantByType[meta.actionKey] = nowMs + (7 * 86400000);
            }
        } else if (cleanOutcome === 'away') {
            setHouseMode('absence');
        }

        safeJsonSet(STORAGE_NOTIF_ENGAGEMENT, eng);
        const adapt = recalculateAdaptiveThetaP1(eng, nowMs);
        return { engagement: eng, adapt };
    }

    function computeAlertScoreP1(candidate, context = {}) {
        const prefs = context.prefs || getNotificationPrefs();
        const eng = context.engagement || getNotificationEngagement();
        const nowMs = context.nowMs ?? Date.now();

        const deltaT = Math.abs(typeof candidate?.deltaT === 'number' && !isNaN(candidate.deltaT) ? candidate.deltaT : 0);
        const deltaAH = Math.abs(typeof candidate?.deltaAH === 'number' && !isNaN(candidate.deltaAH) ? candidate.deltaAH : 0);
        const gTh = clampNum(deltaT / 3.0, 0, 1);
        const gHum = clampNum(deltaAH / 3.0, 0, 1);
        const defaultCost = COST_PENALTY_KEYS.has(candidate?.actionKey) ? 0.15 : 0;
        const gCost = clampNum((typeof candidate?.gCost === 'number' ? candidate.gCost : defaultCost), 0, 0.25);
        const G = clampNum(1 - ((1 - gTh) * (1 - gHum)) - gCost, 0, 1);

        const marginMin = Math.max(0, typeof candidate?.marginMin === 'number' && !isNaN(candidate.marginMin) ? candidate.marginMin : 0);
        const U = Math.exp(-marginMin / 90);

        const E = clampNum((typeof candidate?.effort === 'number' && !isNaN(candidate.effort)) ? candidate.effort : (ACTION_EFFORT_MAP[candidate?.actionKey] ?? 0.40), 0, 1);
        const lambda = 1.0;

        let minsSinceLastPush = Infinity;
        if (typeof context.minsSinceLastPush === 'number' && !isNaN(context.minsSinceLastPush)) {
            minsSinceLastPush = Math.max(0, context.minsSinceLastPush);
        } else if (typeof context.lastP1Ts === 'number' && context.lastP1Ts > 0) {
            minsSinceLastPush = Math.max(0, (nowMs - context.lastP1Ts) / 60000);
        }
        const nP1Today = (typeof context.nP1Today === 'number' && !isNaN(context.nP1Today)) ? Math.max(0, context.nP1Today) : 0;
        const ignoredStreak = (typeof context.ignoredStreak === 'number' && !isNaN(context.ignoredStreak)) ? Math.max(0, context.ignoredStreak) : (eng.ignoredStreak || 0);
        const fType = (typeof context.fType === 'number' && !isNaN(context.fType))
            ? context.fType
            : ((candidate?.actionKey && eng.notRelevantByType?.[candidate.actionKey] > nowMs) ? 15 : 0);
        const recencyPenalty = Number.isFinite(minsSinceLastPush) ? (25 * Math.exp(-minsSinceLastPush / 120)) : 0;
        const F = recencyPenalty + (10 * nP1Today) + (10 * ignoredStreak) + fType;

        const C = clampNum((typeof candidate?.confidence === 'number' && !isNaN(candidate.confidence)) ? candidate.confidence : 1.0, 0, 1);
        const scoreP1 = parseFloat(((100 * C * ((G * U) / (1 + lambda * E))) - F).toFixed(1));
        const thetaP1 = (typeof context.thetaP1 === 'number' && !isNaN(context.thetaP1)) ? context.thetaP1 : (prefs.adaptiveThetaP1 ?? 45);

        return {
            scoreP1,
            thetaP1,
            passesThreshold: scoreP1 >= thetaP1,
            C: parseFloat(C.toFixed(2)),
            G: parseFloat(G.toFixed(3)),
            gTh: parseFloat(gTh.toFixed(3)),
            gHum: parseFloat(gHum.toFixed(3)),
            gCost: parseFloat(gCost.toFixed(3)),
            U: parseFloat(U.toFixed(3)),
            E: parseFloat(E.toFixed(2)),
            F: parseFloat(F.toFixed(1))
        };
    }

    function detectCriticalP0Alerts(houseConfig, scanData, envData = {}, nowMs = Date.now()) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {});
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {});
        const tExt = (typeof envData?.t_ext === 'number') ? envData.t_ext : (typeof scan?.__ENV__?.outdoorTemp === 'number' ? scan.__ENV__.outdoorTemp : 10);
        const eng = getEngine();
        const alerts = [];

        Object.entries(cfg || {}).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object') return;
            const zName = zone.name || zId;
            if (isOutdoorOrBuffer(zName, zone, false)) return;
            const rd = scan[zName];
            if (!rd || typeof rd.ta !== 'number' || isNaN(rd.ta)) return;

            if (rd.ta < 7.0) {
                alerts.push({
                    channel: 'P0',
                    kind: 'frost_risk',
                    zoneName: zName,
                    title: `Risque de gel (${rd.ta.toFixed(1)} °C)`,
                    body: `${zName} est descendue sous 7 °C. Protégez la pièce ou relancez le hors-gel.`
                });
            }
            const rh = (typeof rd.rh === 'number' && !isNaN(rd.rh)) ? rd.rh : 50;
            const tStruct = (eng.updateStructureTemperature) ? eng.updateStructureTemperature(zName, rd.ta) : rd.ta;
            const cond = calculateCondensationRisk(zone, rd.ta, rh, tExt, tStruct);
            if (cond.status === 'condensation' || (cond.status === 'moisissure' && cond.rhSurfacePct >= 85)) {
                alerts.push({
                    channel: 'P0',
                    kind: cond.status,
                    zoneName: zName,
                    title: cond.status === 'condensation' ? `Condensation critique (${cond.rhSurfacePct}%)` : `Risque moisissure élevé (${cond.rhSurfacePct}%)`,
                    body: `${zName} : paroi froide à ${cond.minSurfTemp} °C (rosée ${cond.dewPointInt} °C). Aérez ou chauffez légèrement.`
                });
            }
        });

        const health = evaluateSensorsHealth(cfg, scan, nowMs);
        if (health.telemetryMode === 'auto' && health.staleRooms.length > 0) {
            alerts.push({
                channel: 'P0',
                kind: 'sensor_stale',
                zoneName: health.staleRooms.join(', '),
                title: `Capteur muet (>4h)`,
                body: `Plus aucune mesure reçue depuis plus de 4h pour : ${health.staleRooms.join(', ')}.`
            });
        }
        return alerts;
    }

    function aggregateAlertCandidates(recs, houseConfig, scanData, envData = {}, nowMs = Date.now()) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {});
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {});
        const history = safeJsonGet(STORAGE_HISTORY, []);
        const cadence = detectTelemetryCadence(history, cfg);
        const storedEnv = safeJsonGet('SOLSTICE_ENV_DATA', {}) || {};
        const tExt = (typeof envData?.t_ext === 'number') ? envData.t_ext : (typeof storedEnv.t_ext === 'number' ? storedEnv.t_ext : (typeof scan?.__ENV__?.outdoorTemp === 'number' ? scan.__ENV__.outdoorTemp : null));
        const rhExt = (typeof envData?.rh_ext === 'number') ? envData.rh_ext : (typeof storedEnv.rh_ext === 'number' ? storedEnv.rh_ext : (typeof scan?.__ENV__?.outdoorHumidity === 'number' ? scan.__ENV__.outdoorHumidity : null));

        const groups = new Map();
        (recs || []).forEach(r => {
            if (!r || r.level !== 1) return;
            const key = r.actionKey || 'generic_action';
            const zName = r.zoneName || 'Logement';
            const zCfg = Object.values(cfg || {}).find(z => z && z.name === zName) || { name: zName };
            const rd = scan[zName] || null;
            const conf = (typeof r.confidence === 'number')
                ? r.confidence
                : (rd ? computeSensorConfidence(zCfg, rd, history, envData, nowMs, cadence.mode).score : 0.80);

            let dT = (typeof r.deltaT === 'number' && !isNaN(r.deltaT)) ? Math.abs(r.deltaT) : null;
            if (dT === null) {
                if (SHUTTER_ACTION_KEYS.has(key)) {
                    dT = Math.max(1.5, Math.abs(typeof r.deltaTempEst === 'number' ? r.deltaTempEst : 2.2));
                } else if (rd && typeof rd.ta === 'number' && tExt !== null) {
                    dT = Math.abs(rd.ta - tExt);
                } else {
                    dT = 1.5;
                }
            }

            let dAH = (typeof r.deltaAH === 'number' && !isNaN(r.deltaAH)) ? Math.abs(r.deltaAH) : null;
            if (dAH === null) {
                if (rd && typeof rd.ta === 'number' && typeof rd.rh === 'number' && tExt !== null && rhExt !== null) {
                    dAH = Math.abs(calcAH(rd.ta, rd.rh) - calcAH(tExt, rhExt));
                } else {
                    dAH = 0;
                }
            }

            if (!groups.has(key)) {
                groups.set(key, {
                    actionKey: key,
                    title: r.title || 'Action recommandée',
                    rooms: [],
                    deltaT: 0,
                    deltaAH: 0,
                    confSum: 0,
                    confCount: 0,
                    marginMin: (typeof r.marginMin === 'number' ? r.marginMin : 0),
                    remainingMin: (typeof r.remainingMin === 'number' ? r.remainingMin : null),
                    bypassHysteresis: Boolean(r.bypassHysteresis),
                    gCost: (typeof r.gCost === 'number' ? r.gCost : (COST_PENALTY_KEYS.has(key) ? 0.15 : 0))
                });
            }
            const g = groups.get(key);
            if (!g.rooms.includes(zName)) g.rooms.push(zName);
            g.deltaT = Math.max(g.deltaT, dT);
            g.deltaAH = Math.max(g.deltaAH, dAH);
            g.confSum += conf;
            g.confCount += 1;
            if (typeof r.marginMin === 'number') g.marginMin = Math.min(g.marginMin, r.marginMin);
            if (typeof r.remainingMin === 'number') {
                g.remainingMin = (g.remainingMin === null) ? r.remainingMin : Math.min(g.remainingMin, r.remainingMin);
            }
            if (r.bypassHysteresis) g.bypassHysteresis = true;
        });

        return Array.from(groups.values()).map(g => {
            let effort = ACTION_EFFORT_MAP[g.actionKey] ?? 0.40;
            if (SHUTTER_ACTION_KEYS.has(g.actionKey) && g.rooms.length >= 2) {
                effort = 0.40;
            }
            const avgConf = g.confCount > 0 ? (g.confSum / g.confCount) : 0.80;
            const zoneLabel = g.rooms.length > 1 ? `${g.rooms.length} pièces (${g.rooms.slice(0, 2).join(', ')}${g.rooms.length > 2 ? '…' : ''})` : g.rooms[0];
            return {
                actionKey: g.actionKey,
                zoneName: zoneLabel,
                rooms: g.rooms,
                title: g.title,
                deltaT: parseFloat(g.deltaT.toFixed(2)),
                deltaAH: parseFloat(g.deltaAH.toFixed(2)),
                confidence: parseFloat(avgConf.toFixed(2)),
                effort,
                marginMin: g.marginMin,
                remainingMin: g.remainingMin,
                bypassHysteresis: g.bypassHysteresis,
                gCost: g.gCost
            };
        });
    }

    function evaluateAlertHardGates(candidate, prefs, context = {}) {
        const nowMs = context.nowMs ?? Date.now();
        if (!prefs || !prefs.enabled) {
            return { passed: false, blockedBy: 'disabled', reasonFr: 'Notifications désactivées dans les réglages.' };
        }
        if (prefs.pauseUntilTs && nowMs < prefs.pauseUntilTs) {
            return { passed: false, blockedBy: 'paused', reasonFr: `Notifications en pause (${prefs.pauseMode || 'temporaire'}).` };
        }
        if (candidate?.actionKey && prefs.disabledActions?.[candidate.actionKey] === true) {
            return { passed: false, blockedBy: 'action_disabled', reasonFr: `Type de geste désactivé (${candidate.actionKey}).` };
        }
        const d = new Date(nowMs);
        const hour = d.getHours();
        const minsOfDay = hour * 60 + d.getMinutes();
        const qStart = typeof prefs.quietStartHour === 'number' ? prefs.quietStartHour : 22;
        const qEndMin = typeof prefs.quietEndMin === 'number' ? prefs.quietEndMin : 450;
        const isQuiet = (qStart * 60 > qEndMin)
            ? (minsOfDay >= qStart * 60 || minsOfDay < qEndMin)
            : (minsOfDay >= qStart * 60 && minsOfDay < qEndMin);
        if (isQuiet) {
            return { passed: false, blockedBy: 'quiet_hours', reasonFr: 'Plage silencieuse active (nuit).' };
        }
        const bp = context.buildingProfile;
        if (getHouseMode() === 'absence' || (bp && typeof bp.isOccupiedNow === 'function' && !bp.isOccupiedNow())) {
            return { passed: false, blockedBy: 'absent_or_unoccupied', reasonFr: 'Logement absent ou hors créneau d\'occupation.' };
        }
        const nP1Today = context.nP1Today ?? 0;
        if (nP1Today >= (prefs.maxPerDay || 2)) {
            return { passed: false, blockedBy: 'daily_cap_reached', reasonFr: `Plafond quotidien atteint (${prefs.maxPerDay || 2}/j).` };
        }
        if ((candidate?.confidence ?? 1) < 0.50) {
            return { passed: false, blockedBy: 'low_confidence', reasonFr: `Confiance capteur trop faible (${candidate.confidence}).` };
        }
        if (typeof candidate?.remainingMin === 'number' && candidate.remainingMin < 10) {
            return { passed: false, blockedBy: 'window_too_short', reasonFr: 'Fenêtre d\'opportunité trop courte (< 10 min).' };
        }
        const dT = Math.abs(candidate?.deltaT ?? 0);
        const dAH = Math.abs(candidate?.deltaAH ?? 0);
        if (!candidate?.bypassHysteresis && dT < 1.0 && dAH < 0.8) {
            return { passed: false, blockedBy: 'hysteresis_not_crossed', reasonFr: 'Écart insuffisant (hystérésis non franchie).' };
        }
        return { passed: true, blockedBy: null, reasonFr: 'Tous les garde-fous sont validés.' };
    }

    function appendNotificationDecision(decision) {
        if (!decision) return;
        const log = safeJsonGet(STORAGE_NOTIF_DECISIONS, []);
        const list = Array.isArray(log) ? log : [];
        list.push(decision);
        if (list.length > 60) list.splice(0, list.length - 60);
        safeJsonSet(STORAGE_NOTIF_DECISIONS, list);
    }

    function getNotificationDecisionLog(limit = 30) {
        const log = safeJsonGet(STORAGE_NOTIF_DECISIONS, []);
        const list = Array.isArray(log) ? log : [];
        return list.slice(-Math.max(1, limit)).reverse();
    }

    function evaluateNotificationAlerts(recs, options = {}) {
        const nowMs = options.nowMs ?? Date.now();
        const prefs = options.prefs || getNotificationPrefs();
        const houseConfig = options.houseConfig || safeJsonGet('HOUSE_CONFIG', {});
        const scanData = options.scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {});
        const envData = options.envData || {};
        const bp = options.buildingProfile || getBuildingProfile(houseConfig);
        const engagement = getNotificationEngagement();

        const todayStr = new Date(nowMs).toISOString().slice(0, 10);
        const rawLog = safeJsonGet(STORAGE_NOTIF_LOG, { date: todayStr, sentTimestamps: [] });
        const dayLog = (rawLog.date === todayStr && Array.isArray(rawLog.sentTimestamps)) ? rawLog.sentTimestamps : [];
        const nP1Today = dayLog.length;
        const lastP1Ts = dayLog.length > 0 ? Math.max(...dayLog) : 0;

        // 0. Aucune pièce habitable mesurée -> état explicite (jamais bloqué sur « Analyse en cours »)
        const measuredCount = Object.entries(cfg).filter(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return false;
            if (isOutdoorOrBuffer(zone.name, zone, false)) return false;
            const rd = scan[zone.name];
            return Boolean(rd && typeof rd.ta === 'number' && !isNaN(rd.ta));
        }).length;
        if (measuredCount === 0) {
            const cadence = detectTelemetryCadence(null, cfg);
            return {
                state: 'no_data',
                icon: '📡',
                headline: 'En attente des mesures de vos capteurs',
                detail: cadence.mode === 'auto'
                    ? 'Vos capteurs transmettront bientôt leur prochain relevé automatique, ou lancez une actualisation manuelle.'
                    : 'Aucune mesure récente en mémoire sur cet appareil : appuyez sur Super Scan pour lire vos capteurs.',
                telemetryMode: cadence.mode,
                actionKey: null,
                rooms: []
            };
        }

        // 1. P0 Critique (hors quota P1)
        const p0Alerts = detectCriticalP0Alerts(houseConfig, scanData, envData, nowMs);
        if (p0Alerts.length > 0 && prefs.enabled) {
            const top0 = p0Alerts[0];
            const dec0 = {
                ts: nowMs,
                channel: 'P0',
                shouldSend: true,
                reason: top0.kind,
                reasonFr: `Alerte critique prioritaire (hors quota) : ${top0.title}`,
                actionKey: top0.kind,
                zoneName: top0.zoneName,
                title: `SOLSTICE • Urgence (${top0.zoneName})`,
                body: top0.body,
                scoreP1: null,
                thetaP1: prefs.adaptiveThetaP1
            };
            appendNotificationDecision(dec0);
            return dec0;
        }

        // 2. P1 Fort levier (agrégé + Hard Gates + score S_P1)
        const candidates = aggregateAlertCandidates(recs, houseConfig, scanData, envData, nowMs);
        if (candidates.length === 0) {
            const hasLevel2 = (recs || []).some(r => r && r.level >= 2);
            const decCalm = {
                ts: nowMs,
                channel: hasLevel2 ? 'P2' : 'P3',
                shouldSend: false,
                reason: hasLevel2 ? 'briefing_queued' : 'no_urgent_trigger',
                reasonFr: hasLevel2 ? 'Actions d\'anticipation mises au briefing P2.' : 'Aucun geste immédiat nécessaire.',
                actionKey: null,
                zoneName: null,
                scoreP1: null,
                thetaP1: prefs.adaptiveThetaP1
            };
            appendNotificationDecision(decCalm);
            return decCalm;
        }

        const evaluated = [];
        for (const cand of candidates) {
            const gate = evaluateAlertHardGates(cand, prefs, { nowMs, buildingProfile: bp, nP1Today });
            const scoreObj = computeAlertScoreP1(cand, { prefs, engagement, nowMs, nP1Today, lastP1Ts });
            evaluated.push({ cand, gate, scoreObj });
        }

        const eligible = evaluated.filter(x => x.gate.passed).sort((a, b) => b.scoreObj.scoreP1 - a.scoreObj.scoreP1);
        if (eligible.length === 0) {
            const firstBlocked = evaluated[0];
            const decBlocked = {
                ts: nowMs,
                channel: 'P2',
                shouldSend: false,
                reason: firstBlocked.gate.blockedBy || 'blocked',
                reasonFr: firstBlocked.gate.reasonFr,
                actionKey: firstBlocked.cand.actionKey,
                zoneName: firstBlocked.cand.zoneName,
                scoreP1: firstBlocked.scoreObj.scoreP1,
                thetaP1: firstBlocked.scoreObj.thetaP1
            };
            appendNotificationDecision(decBlocked);
            return decBlocked;
        }

        const best = eligible[0];
        if (best.scoreObj.passesThreshold) {
            const decSend = {
                ts: nowMs,
                channel: 'P1',
                shouldSend: true,
                reason: 'score_above_threshold',
                reasonFr: `Score ${best.scoreObj.scoreP1} ≥ seuil ${best.scoreObj.thetaP1} (${best.cand.zoneName}).`,
                actionKey: best.cand.actionKey,
                zoneName: best.cand.zoneName,
                title: `SOLSTICE • ${best.cand.zoneName}`,
                body: best.cand.title,
                scoreP1: best.scoreObj.scoreP1,
                thetaP1: best.scoreObj.thetaP1,
                scoreDetail: best.scoreObj
            };
            appendNotificationDecision(decSend);
            return decSend;
        }

        const decP2 = {
            ts: nowMs,
            channel: 'P2',
            shouldSend: false,
            reason: 'score_below_threshold',
            reasonFr: `Score ${best.scoreObj.scoreP1} < seuil ${best.scoreObj.thetaP1} : regroupé dans le briefing P2.`,
            actionKey: best.cand.actionKey,
            zoneName: best.cand.zoneName,
            scoreP1: best.scoreObj.scoreP1,
            thetaP1: best.scoreObj.thetaP1,
            scoreDetail: best.scoreObj
        };
        appendNotificationDecision(decP2);
        return decP2;
    }

    function maybeTriggerSmartNotification(recs, buildingProfileOpt = null, nowMs = Date.now(), options = {}) {
        const prefs = getNotificationPrefs();
        const decision = evaluateNotificationAlerts(recs, {
            nowMs,
            prefs,
            buildingProfile: buildingProfileOpt,
            houseConfig: options.houseConfig,
            scanData: options.scanData,
            envData: options.envData
        });

        const todayStr = new Date(nowMs).toISOString().slice(0, 10);
        const log = safeJsonGet(STORAGE_NOTIF_LOG, { date: todayStr, sentTimestamps: [] });
        const dayLog = (log.date === todayStr && Array.isArray(log.sentTimestamps)) ? log.sentTimestamps : [];

        if (!decision.shouldSend) {
            return {
                sent: false,
                channel: decision.channel,
                reason: decision.reason,
                reasonFr: decision.reasonFr,
                scoreP1: decision.scoreP1,
                thetaP1: decision.thetaP1,
                countToday: dayLog.length,
                decision
            };
        }

        const title = decision.title || 'SOLSTICE';
        const body = decision.body || 'Action recommandée pour votre confort.';
        if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
            window.showSolsticeToast(`🔔 ${title} : ${body}`, decision.channel === 'P0' ? 'error' : 'info', 6000);
        }
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification(title, { body }); } catch (e) {}
        }

        // Les alertes P0 ne consomment pas le quota P1
        if (decision.channel === 'P1') {
            dayLog.push(nowMs);
            safeJsonSet(STORAGE_NOTIF_LOG, { date: todayStr, sentTimestamps: dayLog });
        }
        return {
            sent: true,
            channel: decision.channel,
            reason: decision.reason,
            reasonFr: decision.reasonFr,
            scoreP1: decision.scoreP1,
            thetaP1: decision.thetaP1,
            title,
            body,
            countToday: dayLog.length,
            decision
        };
    }

    function simulateNotificationsPreview7d(profileOrTheta = 'discret', houseConfigOpt = null, historyOpt = null, nowMs = Date.now()) {
        const thetaP1 = (typeof profileOrTheta === 'number' && !isNaN(profileOrTheta))
            ? profileOrTheta
            : (NOTIF_PROFILE_THRESHOLDS[profileOrTheta] ?? 45);
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {});
        const history = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const cutoffMs = nowMs - (7 * 86400000);
        const points = (history || []).filter(p => p && typeof p.ts === 'number' && p.ts >= cutoffMs && p.rooms).sort((a, b) => a.ts - b.ts);

        const daySet = new Set();
        const sentByDay = {};
        let lastP1Ts = 0;
        let p0Count = 0, p1Count = 0, p2Count = 0;
        const sampleAlerts = [];

        points.forEach(pt => {
            const dObj = new Date(pt.ts);
            const dayKey = dObj.toISOString().slice(0, 10);
            daySet.add(dayKey);
            const hour = dObj.getHours();
            const minsOfDay = hour * 60 + dObj.getMinutes();
            const isQuiet = (hour >= 22 || minsOfDay < 450);

            const tExt = (typeof pt.tExt === 'number') ? pt.tExt : 12;
            const rhExt = (typeof pt.rhExt === 'number') ? pt.rhExt : 65;
            const ahExt = calcAH(tExt, rhExt);
            let bestDeltaT = 0, bestDeltaAH = 0, bestRoom = null, bestKey = null;

            Object.entries(pt.rooms).forEach(([rName, rr]) => {
                if (!rr || typeof rr.ta !== 'number') return;
                const zCfg = Object.values(cfg || {}).find(z => z && z.name === rName);
                if (isOutdoorOrBuffer(rName, zCfg, false)) return;
                const rh = (typeof rr.rh === 'number') ? rr.rh : 50;
                const ah = (typeof rr.ah === 'number') ? rr.ah : calcAH(rr.ta, rh);
                if (rr.ta < 7.0) {
                    p0Count++;
                } else {
                    const cond = calculateCondensationRisk(zCfg, rr.ta, rh, tExt, rr.tStruct ?? rr.ta);
                    if (cond.status === 'condensation') p0Count++;
                }
                const dT = Math.abs(rr.ta - tExt);
                const dAH = Math.abs(ah - ahExt);
                if ((dT + dAH) > (bestDeltaT + bestDeltaAH)) {
                    bestDeltaT = dT;
                    bestDeltaAH = dAH;
                    bestRoom = rName;
                    bestKey = (dAH >= 1.5 && rh > 60) ? 'open_win_humidity' : ((rr.ta > 23 && tExt < rr.ta - 2) ? 'free_cooling' : 'shutter_close');
                }
            });

            if (!bestRoom || isQuiet) {
                if (bestRoom && (bestDeltaT >= 1.0 || bestDeltaAH >= 0.8)) p2Count++;
                return;
            }
            const nDay = sentByDay[dayKey] || 0;
            if (nDay >= 2 || (bestDeltaT < 1.0 && bestDeltaAH < 0.8)) {
                if (bestDeltaT >= 1.0 || bestDeltaAH >= 0.8) p2Count++;
                return;
            }

            const scoreObj = computeAlertScoreP1(
                { actionKey: bestKey, deltaT: bestDeltaT, deltaAH: bestDeltaAH, confidence: 0.90, marginMin: 15 },
                { thetaP1, nowMs: pt.ts, nP1Today: nDay, lastP1Ts, ignoredStreak: 0, fType: 0 }
            );
            if (scoreObj.passesThreshold) {
                p1Count++;
                sentByDay[dayKey] = nDay + 1;
                lastP1Ts = pt.ts;
                if (sampleAlerts.length < 5) {
                    sampleAlerts.push({
                        ts: pt.ts,
                        day: dayKey,
                        room: bestRoom,
                        actionKey: bestKey,
                        scoreP1: scoreObj.scoreP1
                    });
                }
            } else {
                p2Count++;
            }
        });

        const daysCovered = Math.max(1, daySet.size);
        return {
            thetaP1,
            profile: typeof profileOrTheta === 'string' ? profileOrTheta : 'custom',
            pointsAnalyzed: points.length,
            daysCovered: daySet.size,
            p0Count,
            p1Count,
            p2Count,
            avgP1PerDay: parseFloat((p1Count / daysCovered).toFixed(2)),
            sampleAlerts
        };
    }

    function computeComfortRegularityScore(historyOpt = null, lifecycleOpt = null, nowMs = Date.now()) {
        const cfg = safeJsonGet('HOUSE_CONFIG', {});
        const history = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const lifecycle = lifecycleOpt || safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { recos: {} });
        const cutoffMs = nowMs - (7 * 86400000);

        let totalSamples = 0, comfortSamples = 0;
        (history || []).forEach(pt => {
            if (!pt || typeof pt.ts !== 'number' || pt.ts < cutoffMs || !pt.rooms) return;
            Object.entries(pt.rooms).forEach(([rName, rr]) => {
                if (!rr || typeof rr.ta !== 'number') return;
                const zCfg = Object.values(cfg || {}).find(z => z && z.name === rName);
                if (isOutdoorOrBuffer(rName, zCfg, false)) return;
                totalSamples++;
                const inComfort = (typeof rr.pmv === 'number' && !isNaN(rr.pmv))
                    ? (rr.pmv >= -0.35 && rr.pmv <= 0.35)
                    : (rr.ta >= 19.0 && rr.ta <= 22.5);
                if (inComfort) comfortSamples++;
            });
        });

        const comfortTimePct = totalSamples > 0 ? Math.round((comfortSamples / totalSamples) * 100) : 0;

        const completed = Object.values(lifecycle?.recos || {}).filter(it => it && it.status === 'completed');
        let respSum = 0, respCount = 0, reactSum = 0;
        completed.forEach(it => {
            let react = (typeof it.reactivityPercent === 'number' && !isNaN(it.reactivityPercent)) ? it.reactivityPercent : null;
            if (typeof it.elapsedMin === 'number' && !isNaN(it.elapsedMin)) {
                respSum += Math.max(0, it.elapsedMin);
                respCount++;
                if (react === null) {
                    react = it.elapsedMin <= 10 ? 100 : (it.elapsedMin <= 30 ? 80 : (it.elapsedMin <= 60 ? 60 : 35));
                }
            }
            if (react !== null) reactSum += clampNum(react, 0, 100);
        });

        const actionsEvaluated = completed.length;
        const reactivityScorePct = actionsEvaluated > 0 ? Math.round(reactSum / actionsEvaluated) : null;
        const avgResponseMin = respCount > 0 ? parseFloat((respSum / respCount).toFixed(1)) : null;

        const score100 = (totalSamples === 0 && actionsEvaluated === 0)
            ? 0
            : (actionsEvaluated > 0
                ? Math.round((comfortTimePct * 0.70) + (reactivityScorePct * 0.30))
                : comfortTimePct);

        let label = 'Collecte en cours';
        if (totalSamples > 0 || actionsEvaluated > 0) {
            if (score100 >= 85) label = 'Excellent';
            else if (score100 >= 70) label = 'Régulier';
            else if (score100 >= 50) label = 'À affiner';
            else label = 'Irrégulier';
        }

        return {
            score100,
            comfortTimePct,
            reactivityScorePct,
            avgResponseMin,
            actionsEvaluated,
            totalSamples,
            label
        };
    }

    // ========================================================================
    // 4A-quater. LOT 3 — DÉTECTION AUTOMATIQUE DE GESTES (HA + OLS + CUSUM)
    // ========================================================================
    const WINDOW_GESTURE_KEYS = new Set([
        'open_win_humidity', 'open_win_humidify', 'free_cooling',
        'free_heating', 'wall_precool', 'wall_preheat'
    ]);
    const SHUTTER_GESTURE_KEYS = new Set([
        'shutter_close', 'shutter_close_night', 'thermal_curtain', 'anticipate_sun'
    ]);

    function computeAbsoluteHumidityMT(ta, rh) {
        const t = Number(ta);
        const h = clampNum(Number(rh), 0, 100);
        if (isNaN(t) || isNaN(h)) return 0;
        const pSat = 6.1078 * Math.exp((17.27 * t) / (t + 237.3));
        return parseFloat(((216.7 * ((h / 100) * pSat)) / (t + 273.15)).toFixed(3));
    }

    function olsLinearFit(xs, ys) {
        const n = Math.min(xs.length, ys.length);
        if (n < 2) return { slope: 0, intercept: ys[0] ?? 0, r2: 0 };
        let sumX = 0, sumY = 0;
        for (let i = 0; i < n; i++) { sumX += xs[i]; sumY += ys[i]; }
        const meanX = sumX / n;
        const meanY = sumY / n;
        let num = 0, denX = 0, denY = 0;
        for (let i = 0; i < n; i++) {
            const dx = xs[i] - meanX;
            const dy = ys[i] - meanY;
            num += dx * dy;
            denX += dx * dx;
            denY += dy * dy;
        }
        const slope = denX > 1e-9 ? (num / denX) : 0;
        const intercept = meanY - slope * meanX;
        const r2 = (denX > 1e-9 && denY > 1e-9) ? clampNum((num * num) / (denX * denY), 0, 1) : 0;
        return { slope, intercept, r2 };
    }

    function computeRollingOLS(samples, windowMin = 15, nowMs = null) {
        const arr = (Array.isArray(samples) ? samples : [])
            .filter(s => s && typeof s.ts === 'number' && !isNaN(s.ts) && typeof s.ta === 'number' && !isNaN(s.ta))
            .sort((a, b) => a.ts - b.ts);
        if (arr.length === 0) {
            return { n: 0, spanMin: 0, maxGapMin: Infinity, medianGapMin: Infinity, observableCadence: false, slopeT: 0, slopeAH: 0, r2T: 0, r2AH: 0, tStart: null, tEnd: null, ahStart: null, ahEnd: null };
        }
        const refTs = (typeof nowMs === 'number' && !isNaN(nowMs)) ? nowMs : arr[arr.length - 1].ts;
        const minTs = refTs - (Math.max(2, windowMin) * 60000);
        const win = arr.filter(s => s.ts >= minTs && s.ts <= refTs + 60000);
        if (win.length < 2) {
            const s0 = win[0] || arr[arr.length - 1];
            const ah0 = (typeof s0.ah === 'number' && !isNaN(s0.ah)) ? s0.ah : computeAbsoluteHumidityMT(s0.ta, s0.rh ?? 50);
            return { n: win.length, spanMin: 0, maxGapMin: Infinity, medianGapMin: Infinity, observableCadence: false, slopeT: 0, slopeAH: 0, r2T: 0, r2AH: 0, tStart: s0.ta, tEnd: s0.ta, ahStart: ah0, ahEnd: ah0 };
        }
        const t0 = win[0].ts;
        const xs = [];
        const ysT = [];
        const ysAH = [];
        const gaps = [];
        for (let i = 0; i < win.length; i++) {
            const s = win[i];
            xs.push((s.ts - t0) / 60000);
            ysT.push(s.ta);
            ysAH.push((typeof s.ah === 'number' && !isNaN(s.ah)) ? s.ah : computeAbsoluteHumidityMT(s.ta, s.rh ?? 50));
            if (i > 0) gaps.push((s.ts - win[i - 1].ts) / 60000);
        }
        const spanMin = xs[xs.length - 1];
        const sortedGaps = gaps.slice().sort((a, b) => a - b);
        const maxGapMin = sortedGaps.length ? sortedGaps[sortedGaps.length - 1] : Infinity;
        const medianGapMin = sortedGaps.length ? sortedGaps[Math.floor(sortedGaps.length / 2)] : Infinity;
        const fitT = olsLinearFit(xs, ysT);
        const fitAH = olsLinearFit(xs, ysAH);
        // Garde-fou Arbitrage 5 : si l'intervalle dépasse 20 min (mode manuel / long silence), geste inobservable
        const observableCadence = (win.length >= 2 && maxGapMin <= 20 && spanMin >= 2);
        return {
            n: win.length,
            spanMin: parseFloat(spanMin.toFixed(2)),
            maxGapMin: parseFloat(maxGapMin.toFixed(2)),
            medianGapMin: parseFloat(medianGapMin.toFixed(2)),
            observableCadence,
            slopeT: parseFloat(fitT.slope.toFixed(5)),
            slopeAH: parseFloat(fitAH.slope.toFixed(5)),
            r2T: parseFloat(fitT.r2.toFixed(3)),
            r2AH: parseFloat(fitAH.r2.toFixed(3)),
            tStart: ysT[0],
            tEnd: ysT[ysT.length - 1],
            ahStart: ysAH[0],
            ahEnd: ysAH[ysAH.length - 1],
            startTs: win[0].ts,
            endTs: win[win.length - 1].ts
        };
    }

    function classifyGestureDetection(probability, observable = true) {
        if (!observable || typeof probability !== 'number' || isNaN(probability) || probability < 0.45) {
            return 'INOBSERVABLE';
        }
        if (probability >= 0.75) return 'DETECTED';
        return 'ASK_CONFIRM';
    }

    function rangeScore(val, idealMin, idealMax, lowMin, highMax) {
        if (val === null || val === undefined || isNaN(val)) return null;
        if (val >= idealMin && val <= idealMax) return 1.0;
        if (val >= lowMin && val < idealMin) return clampNum((val - lowMin) / Math.max(1e-6, idealMin - lowMin), 0, 1);
        if (val > idealMax && val <= highMax) return clampNum((highMax - val) / Math.max(1e-6, highMax - idealMax), 0, 1);
        return 0;
    }

    function detectWindowOpeningOLS(roomName, samples, envData = {}, options = {}) {
        const windowMin = options.windowMin || 15;
        const ols = computeRollingOLS(samples, windowMin, options.nowMs ?? null);
        if (!ols.observableCadence) {
            return {
                gesture: 'window_open',
                roomName,
                status: 'INOBSERVABLE',
                probability: 0,
                reason: 'cadence_too_slow',
                reasonFr: 'Cadence capteur > 20 min (mode manuel ou mesures trop espacées)',
                maxGapMin: ols.maxGapMin
            };
        }

        const tExt = (typeof envData.t_ext === 'number') ? envData.t_ext : 12;
        const rhExt = (typeof envData.rh_ext === 'number') ? envData.rh_ext : 65;
        const ahExt = (typeof envData.ah_ext === 'number') ? envData.ah_ext : computeAbsoluteHumidityMT(tExt, rhExt);
        const deltaT = parseFloat((tExt - ols.tStart).toFixed(2));
        const deltaAH = parseFloat((ahExt - ols.ahStart).toFixed(2));
        const tObs = Math.abs(deltaT) >= 1.5;
        const ahObs = Math.abs(deltaAH) >= 1.0;

        if (!tObs && !ahObs) {
            return {
                gesture: 'window_open',
                roomName,
                status: 'INOBSERVABLE',
                probability: 0,
                deltaT,
                deltaAH,
                reason: 'insufficient_gradient',
                reasonFr: 'Écart intérieur/extérieur trop faible (|ΔT| < 1,5 °C et |ΔAH| < 1,0 g/m³)'
            };
        }

        const kT = tObs ? parseFloat((ols.slopeT / deltaT).toFixed(4)) : null;
        const kAH = ahObs ? parseFloat((ols.slopeAH / deltaAH).toFixed(4)) : null;

        // Rejet des 3 faux positifs classiques
        if ((kAH !== null && kAH < -0.015) || (ahExt <= ols.ahStart && ols.slopeAH > 0.08)) {
            return {
                gesture: 'window_open', roomName, status: 'INOBSERVABLE', probability: 0,
                kT, kAH, slopeT: ols.slopeT, slopeAH: ols.slopeAH, deltaT, deltaAH,
                falsePositive: 'shower_or_cooking',
                reason: 'false_positive_shower_or_cooking',
                reasonFr: 'Hausse d\'humidité interne (douche / cuisson probable)'
            };
        }
        if (tExt < ols.tStart && ols.slopeT > 0.03 && Math.abs(ols.slopeAH) < 0.015) {
            return {
                gesture: 'window_open', roomName, status: 'INOBSERVABLE', probability: 0,
                kT, kAH, slopeT: ols.slopeT, slopeAH: ols.slopeAH, deltaT, deltaAH,
                falsePositive: 'heating_ramp',
                reason: 'false_positive_heating_ramp',
                reasonFr: 'Montée en température avec humidité stable (relance chauffage probable)'
            };
        }
        if (ols.slopeT > 0.05 && kT !== null && kT < 0 && Math.abs(ols.slopeAH) < 0.015) {
            return {
                gesture: 'window_open', roomName, status: 'INOBSERVABLE', probability: 0,
                kT, kAH, slopeT: ols.slopeT, slopeAH: ols.slopeAH, deltaT, deltaAH,
                falsePositive: 'solar_spike',
                reason: 'false_positive_solar_spike',
                reasonFr: 'Pic thermique sans variation d\'humidité (soleil direct sur capteur probable)'
            };
        }

        const sAH = ahObs ? rangeScore(kAH, 0.015, 0.08, 0.008, 0.14) : null;
        const sT = tObs ? rangeScore(kT, 0.008, 0.04, 0.004, 0.08) : null;
        let baseP = 0;
        if (ahObs && tObs) baseP = (0.60 * sAH) + (0.40 * sT);
        else if (ahObs) baseP = 0.78 * sAH;
        else baseP = 0.72 * sT;

        if (kT !== null && kAH !== null && kT > 0.006 && kAH > 0.012) baseP += 0.10;
        const recentP1BoostApplied = Boolean(options.recentP1Match);
        if (recentP1BoostApplied && baseP > 0.15) baseP += 0.15;

        const probability = parseFloat(clampNum(baseP, 0, 0.98).toFixed(2));
        const status = classifyGestureDetection(probability, true);

        // Détection du rebond post-fermeture sur l'historique étendu (jusqu'à 45 min) pour dater la durée d'ouverture
        const sortedAll = (Array.isArray(samples) ? samples : [])
            .filter(s => s && typeof s.ts === 'number' && typeof s.ta === 'number')
            .sort((a, b) => a.ts - b.ts);
        let estimatedDurationMin = Math.round(ols.spanMin);
        let reboundDetected = false;
        if (sortedAll.length >= 4) {
            const convSignT = Math.sign(deltaT);
            const convSignAH = Math.sign(deltaAH);
            let openStartTs = null;
            let closeTs = null;
            for (let i = 1; i < sortedAll.length; i++) {
                const dt = (sortedAll[i].ts - sortedAll[i - 1].ts) / 60000;
                if (dt <= 0.1 || dt > 20) continue;
                const dTstep = (sortedAll[i].ta - sortedAll[i - 1].ta) / dt;
                const ahPrev = (typeof sortedAll[i - 1].ah === 'number') ? sortedAll[i - 1].ah : computeAbsoluteHumidityMT(sortedAll[i - 1].ta, sortedAll[i - 1].rh ?? 50);
                const ahCur = (typeof sortedAll[i].ah === 'number') ? sortedAll[i].ah : computeAbsoluteHumidityMT(sortedAll[i].ta, sortedAll[i].rh ?? 50);
                const dAHstep = (ahCur - ahPrev) / dt;
                const isConverging = (tObs && dTstep * convSignT > 0.015) || (ahObs && dAHstep * convSignAH > 0.015);
                const isRebounding = (tObs && dTstep * convSignT < -0.005) || (ahObs && dAHstep * convSignAH < -0.005);
                if (openStartTs === null && isConverging) {
                    openStartTs = sortedAll[i - 1].ts;
                } else if (openStartTs !== null && isRebounding) {
                    closeTs = sortedAll[i - 1].ts;
                    reboundDetected = true;
                    break;
                }
            }
            if (openStartTs !== null) {
                const endTs = closeTs ?? sortedAll[sortedAll.length - 1].ts;
                estimatedDurationMin = Math.max(2, Math.round((endTs - openStartTs) / 60000));
            }
        }

        return {
            gesture: 'window_open',
            roomName,
            status,
            probability,
            kT,
            kAH,
            slopeT: ols.slopeT,
            slopeAH: ols.slopeAH,
            deltaT,
            deltaAH,
            estimatedDurationMin,
            reboundDetected,
            recentP1BoostApplied,
            ts: ols.endTs,
            reason: status === 'DETECTED' ? 'ols_convergence_confirmed' : (status === 'ASK_CONFIRM' ? 'ols_convergence_partial' : 'ols_below_threshold')
        };
    }

    function detectShutterClosureCUSUM(roomName, zoneConfig, samples, envData = {}, options = {}) {
        const delta = 0.006; // °C/min
        const thresholdH = 0.25; // °C
        const zCfg = zoneConfig || { name: roomName, windows: [] };
        if (!Array.isArray(zCfg.windows) || zCfg.windows.length === 0) {
            return { gesture: 'shutter_close', roomName, status: 'INOBSERVABLE', probability: 0, reason: 'no_windows' };
        }
        const arr = (Array.isArray(samples) ? samples : [])
            .filter(s => s && typeof s.ts === 'number' && !isNaN(s.ts) && typeof s.ta === 'number' && !isNaN(s.ta))
            .sort((a, b) => a.ts - b.ts);
        if (arr.length < 3) {
            return { gesture: 'shutter_close', roomName, status: 'INOBSERVABLE', probability: 0, reason: 'cadence_too_slow' };
        }
        const refTs = (typeof options.nowMs === 'number') ? options.nowMs : arr[arr.length - 1].ts;
        const win = arr.filter(s => s.ts >= refTs - (60 * 60000) && s.ts <= refTs + 60000);
        if (win.length < 3) {
            return { gesture: 'shutter_close', roomName, status: 'INOBSERVABLE', probability: 0, reason: 'cadence_too_slow' };
        }
        let maxGap = 0;
        for (let i = 1; i < win.length; i++) {
            maxGap = Math.max(maxGap, (win[i].ts - win[i - 1].ts) / 60000);
        }
        if (maxGap > 20) {
            return { gesture: 'shutter_close', roomName, status: 'INOBSERVABLE', probability: 0, maxGapMin: parseFloat(maxGap.toFixed(2)), reason: 'cadence_too_slow' };
        }

        const tExt = (typeof envData.t_ext === 'number') ? envData.t_ext : 12;
        const eng = getEngine();
        const refDate = new Date(refTs);
        const nowHFloat = refDate.getHours() + (refDate.getMinutes() / 60);
        const sunriseH = window.solsticeEphemeris?.sunriseHour ?? 7.5;
        const sunsetH = window.solsticeEphemeris?.sunsetHour ?? 17.5;
        const isDay = (typeof options.isDay === 'boolean') ? options.isDay : (nowHFloat >= sunriseH && nowHFloat < sunsetH);

        let expectedOpenSlope = (typeof options.expectedOpenSlopeCPerMin === 'number') ? options.expectedOpenSlopeCPerMin : null;
        if (expectedOpenSlope === null) {
            const area = parseFloat(zCfg.area) || 16;
            const height = parseFloat(zCfg.height) || 2.5;
            const cEffWhPerK = Math.max(250, area * height * 19);
            const solStatus = String(envData.sun_status || '').toLowerCase();
            const isSunny = isDay && (solStatus.includes('clear') || solStatus.includes('sun') || (envData.delta_t_sun || 0) >= 3);
            if (isSunny && eng.calculateWindowSolarGainW) {
                const solW = eng.calculateWindowSolarGainW(zCfg, true, 0.85).totalW || 0;
                expectedOpenSlope = (solW / cEffWhPerK) / 60;
            } else {
                expectedOpenSlope = 0;
            }
        }
        if (typeof options.shadedRefSlopeCPerMin === 'number') {
            expectedOpenSlope += options.shadedRefSlopeCPerMin;
        }

        const hasSolarSignal = expectedOpenSlope >= 0.008;
        const hasNightGradient = !isDay && (win[0].ta - tExt) >= 8.0 && typeof options.expectedOpenSlopeCPerMin === 'number';
        if (!hasSolarSignal && !hasNightGradient) {
            return { gesture: 'shutter_close', roomName, status: 'INOBSERVABLE', probability: 0, expectedOpenSlope: parseFloat(expectedOpenSlope.toFixed(4)), reason: 'insufficient_solar_signal' };
        }

        // CUSUM / Page-Hinkley sur le résidu thermique r(t) = pente_mes - pente_prévue_ouvert
        let S = 0;
        let cusumMax = 0;
        let triggerTs = win[win.length - 1].ts;
        for (let i = 1; i < win.length; i++) {
            const dt = (win[i].ts - win[i - 1].ts) / 60000;
            if (dt <= 0.1) continue;
            const slopeMes = (win[i].ta - win[i - 1].ta) / dt;
            const r = slopeMes - expectedOpenSlope;
            S = Math.max(0, S + (-r - delta) * dt);
            if (S > cusumMax) {
                cusumMax = S;
                triggerTs = win[i].ts;
            }
        }

        const ratio = cusumMax / thresholdH;
        let baseP = clampNum(ratio * 0.65, 0, 0.82);
        const recentP1BoostApplied = Boolean(options.recentP1Match);
        if (recentP1BoostApplied && ratio >= 0.65) baseP += 0.15;

        const probability = parseFloat(clampNum(baseP, 0, 0.95).toFixed(2));
        const status = classifyGestureDetection(probability, true);
        return {
            gesture: 'shutter_close',
            roomName,
            status,
            probability,
            cusumMax: parseFloat(cusumMax.toFixed(3)),
            delta,
            thresholdH,
            expectedOpenSlope: parseFloat(expectedOpenSlope.toFixed(4)),
            recentP1BoostApplied,
            ts: triggerTs,
            reason: status === 'DETECTED' ? 'cusum_closure_confirmed' : (status === 'ASK_CONFIRM' ? 'cusum_closure_partial' : 'cusum_below_threshold')
        };
    }

    function getGestureEvents(statusFilter = null) {
        const list = safeJsonGet(STORAGE_GESTURE_EVENTS, []);
        const arr = Array.isArray(list) ? list : [];
        if (!statusFilter) return arr;
        return arr.filter(e => e && e.status === statusFilter);
    }

    function labelManualGestureForCalibration(actionKey, roomName, contextOpt = {}) {
        if (!actionKey || !roomName) return null;
        const isWin = WINDOW_GESTURE_KEYS.has(actionKey) || actionKey === 'window_open';
        const isShut = SHUTTER_GESTURE_KEYS.has(actionKey) || actionKey === 'shutter_close';
        if (!isWin && !isShut) return null;

        const now = contextOpt.nowMs || Date.now();
        const labels = safeJsonGet(STORAGE_GESTURE_LABELS, []);
        const arr = Array.isArray(labels) ? labels : [];
        const entry = {
            ts: now,
            roomName,
            actionKey,
            gesture: isWin ? 'window_open' : 'shutter_close',
            source: contextOpt.source || 'manual'
        };
        arr.push(entry);
        if (arr.length > 80) arr.splice(0, arr.length - 80);
        safeJsonSet(STORAGE_GESTURE_LABELS, arr);

        // Mise à jour progressive des facteurs d'étalonnage air / solaire de la pièce
        const model = safeJsonGet(STORAGE_AI_MODEL, { rooms: {} });
        model.rooms = model.rooms || {};
        const r = model.rooms[roomName] || { samples: 0, learnedTauFactor: 1.0, confidencePct: 0, actionFactors: {} };
        if (isWin) {
            r.airExchangeLabels = (r.airExchangeLabels || 0) + 1;
            const prevAir = (typeof r.learnedAirFactor === 'number') ? r.learnedAirFactor : 1.0;
            const obsFactor = (typeof contextOpt.obsFactor === 'number' && !isNaN(contextOpt.obsFactor)) ? clampNum(contextOpt.obsFactor, 0.6, 1.5) : 1.0;
            r.learnedAirFactor = parseFloat(((prevAir * 0.8) + (obsFactor * 0.2)).toFixed(3));
        } else {
            r.solarShutterLabels = (r.solarShutterLabels || 0) + 1;
            const prevSol = (typeof r.learnedSolarFactor === 'number') ? r.learnedSolarFactor : 1.0;
            const obsSol = (typeof contextOpt.obsFactor === 'number' && !isNaN(contextOpt.obsFactor)) ? clampNum(contextOpt.obsFactor, 0.6, 1.5) : 1.0;
            r.learnedSolarFactor = parseFloat(((prevSol * 0.8) + (obsSol * 0.2)).toFixed(3));
        }
        model.rooms[roomName] = r;
        safeJsonSet(STORAGE_AI_MODEL, model);
        return entry;
    }

    function autoCompleteMatchingLifecycleAction(roomName, gestureType, nowMs, extraMeta = {}) {
        const keySet = gestureType === 'window_open' ? WINDOW_GESTURE_KEYS : SHUTTER_GESTURE_KEYS;
        const lifecycle = safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { lastDate: new Date(nowMs).toISOString().slice(0, 10), recos: {} });
        const checked = safeJsonGet('SOLSTICE_CHECKED_RECOS', {}) || {};
        const scan = safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        let matchedItem = null;
        Object.values(lifecycle.recos || {}).forEach(it => {
            if (matchedItem || !it || it.status === 'completed') return;
            if (it.zoneName === roomName && keySet.has(it.actionKey)) matchedItem = it;
        });
        if (!matchedItem) return null;
        matchedItem.status = 'completed';
        matchedItem.completedAt = nowMs;
        matchedItem.autoDetected = true;
        matchedItem.elapsedMin = matchedItem.appearedAt ? Math.max(0, Math.round((nowMs - matchedItem.appearedAt) / 60000)) : 0;
        matchedItem.reactivityPercent = matchedItem.elapsedMin <= 15 ? 100 : (matchedItem.elapsedMin <= 30 ? 80 : 60);
        if (extraMeta.estimatedDurationMin) matchedItem.detectedDurationMin = extraMeta.estimatedDurationMin;
        checked[matchedItem.id] = true;
        safeJsonSet('SOLSTICE_RECO_LIFECYCLE', lifecycle);
        safeJsonSet('SOLSTICE_CHECKED_RECOS', checked);
        try { registerActionBaseline(matchedItem, scan[roomName] || {}, scan.__ENV__ || {}); } catch (e) {}
        recordNotificationEngagement('done', { actionKey: matchedItem.actionKey, zoneName: roomName, elapsedMin: matchedItem.elapsedMin, reactivityPercent: matchedItem.reactivityPercent, autoDetected: true }, nowMs);
        return matchedItem;
    }

    function evaluateRoomGestures(houseConfig, scanData, envData = {}, historyOpt = null, nowMs = Date.now()) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const hist = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const cutoffMs = nowMs - (60 * 60000);
        const events = getGestureEvents();
        const engState = safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { recos: {} });
        const notifLog = safeJsonGet(STORAGE_NOTIF_LOG, []);
        const results = [];

        Object.entries(cfg).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
            if (isOutdoorOrBuffer(zone.name, zone, false)) return;
            const rName = zone.name;

            const samples = [];
            (hist || []).forEach(pt => {
                if (!pt || typeof pt.ts !== 'number' || pt.ts < cutoffMs || pt.ts > nowMs) return;
                const rr = pt.rooms?.[rName];
                if (rr && typeof rr.ta === 'number') {
                    samples.push({ ts: pt.ts, ta: rr.ta, rh: rr.rh ?? 50, ah: rr.ah });
                }
            });
            const cur = scan[rName];
            if (cur && typeof cur.ta === 'number') {
                const curTs = (typeof cur.lastSeenTs === 'number' && cur.lastSeenTs <= nowMs + 60000) ? cur.lastSeenTs : nowMs;
                if (!samples.length || Math.abs(curTs - samples[samples.length - 1].ts) > 30000) {
                    samples.push({ ts: curTs, ta: cur.ta, rh: cur.rh ?? 50 });
                }
            }

            const hasRecentP1 = (keySet) => {
                const hasPending = Object.values(engState?.recos || {}).some(it => it && it.status !== 'completed' && it.level === 1 && it.zoneName === rName && keySet.has(it.actionKey));
                const hasRecentNotif = (Array.isArray(notifLog) ? notifLog : []).some(n => n && (nowMs - (n.ts || 0)) < 3600000 && keySet.has(n.actionKey));
                return hasPending || hasRecentNotif;
            };

            const winRes = detectWindowOpeningOLS(rName, samples, envData, { nowMs, recentP1Match: hasRecentP1(WINDOW_GESTURE_KEYS) });
            const shutRes = detectShutterClosureCUSUM(rName, zone, samples, envData, { nowMs, recentP1Match: hasRecentP1(SHUTTER_GESTURE_KEYS) });

            [winRes, shutRes].forEach(res => {
                results.push(res);
                if (res.status === 'INOBSERVABLE') return;
                // Déduplication 45 min par pièce + geste
                const dup = events.some(ev => ev && ev.roomName === rName && ev.gesture === res.gesture && (nowMs - (ev.ts || 0)) < 45 * 60000);
                if (dup) return;

                const evObj = {
                    id: `gst_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
                    ts: res.ts || nowMs,
                    roomName: rName,
                    gesture: res.gesture,
                    probability: res.probability,
                    status: res.status === 'DETECTED' ? 'auto_detected' : 'ask_confirm',
                    estimatedDurationMin: res.estimatedDurationMin || null,
                    reboundDetected: Boolean(res.reboundDetected),
                    autoValidatedActionId: null
                };
                if (res.status === 'DETECTED') {
                    const matched = autoCompleteMatchingLifecycleAction(rName, res.gesture, nowMs, { estimatedDurationMin: res.estimatedDurationMin });
                    if (matched) evObj.autoValidatedActionId = matched.id;
                    labelManualGestureForCalibration(res.gesture, rName, { source: 'auto_detected', nowMs });
                }
                events.push(evObj);
            });
        });

        if (events.length > 60) events.splice(0, events.length - 60);
        safeJsonSet(STORAGE_GESTURE_EVENTS, events);
        return results;
    }

    function resolveGestureConfirmation(eventId, decision = 'dismiss', nowMs = Date.now()) {
        const events = getGestureEvents();
        const ev = events.find(e => e && e.id === eventId);
        if (!ev) return null;
        if (decision === 'yes') {
            ev.status = 'confirmed';
            ev.resolvedAt = nowMs;
            const matched = autoCompleteMatchingLifecycleAction(ev.roomName, ev.gesture, nowMs, { estimatedDurationMin: ev.estimatedDurationMin });
            if (matched) ev.autoValidatedActionId = matched.id;
            labelManualGestureForCalibration(ev.gesture, ev.roomName, { source: 'user_confirmed', nowMs });
            if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
                window.showSolsticeToast(`✅ Merci ! Geste confirmé dans ${ev.roomName}.`, 'success', 3000);
            }
        } else if (decision === 'no') {
            ev.status = 'rejected';
            ev.resolvedAt = nowMs;
        } else {
            ev.status = 'dismissed';
            ev.resolvedAt = nowMs;
        }
        safeJsonSet(STORAGE_GESTURE_EVENTS, events);
        if (typeof document !== 'undefined') {
            renderTodayGestureConfirmations(nowMs);
            try { updateGlobalActionBadge(); } catch (e) {}
        }
        return ev;
    }

    function renderTodayGestureConfirmations(nowMs = Date.now()) {
        const el = document.getElementById('today-gesture-confirm-section');
        if (!el) return [];
        const cutoff = nowMs - (2 * 3600000);
        const recent = getGestureEvents().filter(e => e && (e.ts || 0) >= cutoff && (e.status === 'ask_confirm' || e.status === 'auto_detected')).slice(-3).reverse();
        if (recent.length === 0) {
            el.style.display = 'none';
            el.innerHTML = '';
            return [];
        }
        el.style.display = 'flex';
        el.className = 'rounded-3xl bg-slate-900/75 border border-sky-500/35 p-4 flex flex-col gap-2.5';
        const cardsHtml = recent.map(e => {
            const eid = String(e.id).replace(/'/g, "\\'");
            const isWin = e.gesture === 'window_open';
            const gIco = isWin ? '🪟' : '🛡️';
            const gTxt = isWin ? `Fenêtre ouverte${e.estimatedDurationMin ? ` (~${e.estimatedDurationMin} min)` : ''}` : 'Fermeture de volets';
            if (e.status === 'auto_detected') {
                return `<div class="rounded-2xl bg-emerald-950/35 border border-emerald-500/40 px-4 py-2.5 text-xs text-emerald-100 flex items-center justify-between gap-2">
                    <span>✨ ${gIco} <strong>${e.roomName}</strong> — ${gTxt} · Validé &amp; preuve en cours</span>
                </div>`;
            }
            return `<div class="rounded-2xl bg-sky-950/45 border border-sky-400/45 px-4 py-3 text-xs text-sky-100 flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="text-xl shrink-0">${gIco}</span>
                    <span><strong>${e.roomName}</strong> : avez-vous fait <strong>${gTxt.toLowerCase()}</strong> ? <span class="text-sky-300/80">(${Math.round((e.probability || 0) * 100)}%)</span></span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="window.SolsticeInsights?.resolveGestureConfirmation('${eid}','yes')" class="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] border-0 cursor-pointer">✅ Oui</button>
                    <button type="button" onclick="window.SolsticeInsights?.resolveGestureConfirmation('${eid}','no')" class="px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-[11px] border border-slate-600 cursor-pointer">✕ Non</button>
                    <button type="button" onclick="window.SolsticeInsights?.resolveGestureConfirmation('${eid}','dismiss')" class="px-2 py-1 rounded-full bg-transparent text-slate-400 hover:text-white font-bold text-xs border-0 cursor-pointer" aria-label="Ignorer">×</button>
                </div>
            </div>`;
        }).join('');
        el.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold text-sky-300">🤖 Gestes détectés automatiquement — <span class="font-semibold text-slate-300">paramètre l'application au plus près de votre habitat</span></span>
            </div>
            <div class="flex flex-col gap-2">${cardsHtml}</div>`;
        return recent;
    }

    // ========================================================================
    // 4A-ter. ONBOARDING 4 ÉTAPES (AVEC CAPTEURS PHYSIQUES) & RÉGLAGES NOTIFS
    // ========================================================================
    let onboardingStep = 1;

    function completeOnboardingGuide() {
        localStorage.setItem(STORAGE_ONBOARDING_DONE, '1');
        onboardingStep = 1;
        if (typeof document !== 'undefined') {
            const m = document.getElementById('solstice-onboarding-modal');
            if (m) m.remove();
            const inline = document.getElementById('today-onboarding-card');
            if (inline) { inline.style.display = 'none'; inline.innerHTML = ''; }
        }
    }

    function renderOnboardingStepContent(step) {
        const cfg = safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const health = evaluateSensorsHealth(cfg, scan);
        const eng = getEngine();
        let indoorCount = 0;
        let outdoorCount = 0;
        const livingCandidates = [];
        Object.entries(cfg).forEach(([zId, z]) => {
            if (zId === 'global' || !z || typeof z !== 'object' || !z.name) return;
            const isOut = eng.isOutdoorZone ? Boolean(eng.isOutdoorZone(z.name, z)) : isOutdoorOrBuffer(z.name, z, true);
            if (isOut) {
                outdoorCount++;
            } else {
                indoorCount++;
                const isBuf = isOutdoorOrBuffer(z.name, z, false);
                if (!isBuf && !/\b(cave|garage|cellier|grenier)\b/i.test(z.name)) {
                    const rd = scan[z.name];
                    const hasMeas = Boolean(rd && typeof rd.ta === 'number');
                    const isMain = Array.isArray(z.usages) && (z.usages.includes('living') || z.usages.includes('dining') || z.usages.includes('bedroom'));
                    livingCandidates.push({ name: z.name, hasMeas, isMain, hasHeat: Boolean(z.equipment?.heating?.system && z.equipment.heating.system !== 'none') });
                }
            }
        });
        livingCandidates.sort((a, b) => ((b.hasMeas ? 4 : 0) + (b.isMain ? 2 : 0) + (b.hasHeat ? 1 : 0)) - ((a.hasMeas ? 4 : 0) + (a.isMain ? 2 : 0) + (a.hasHeat ? 1 : 0)));
        const sampleRoom = livingCandidates[0]?.name || 'Votre pièce principale';
        const sampleRd = scan[sampleRoom] || null;
        const sampleTxt = (sampleRd && typeof sampleRd.ta === 'number')
            ? `${sampleRd.ta.toFixed(1)} °C · ${Math.round(sampleRd.rh ?? 50)} % d'humidité`
            : 'En attente de votre première mesure capteur';

        const dots = [1, 2, 3, 4].map(n => `<span style="display:inline-block; width:${n === step ? 22 : 8}px; height:8px; border-radius:99px; background:${n <= step ? '#38BDF8' : '#334155'}; transition:all 0.2s;"></span>`).join('');

        let bodyHtml = '';
        let footerHtml = '';

        if (step === 1) {
            bodyHtml = `
                <div style="padding:14px; border-radius:14px; background:rgba(2,6,23,0.75); border:1px solid #1E293B;">
                    <strong style="font-size:0.9rem; color:#FDE68A;">1/4 · Votre logement connecté</strong>
                    <p style="margin:6px 0 0 0; font-size:0.82rem; color:#CBD5E1; line-height:1.5;">
                        Votre jumeau numérique s'appuie sur <strong>${indoorCount} capteur(s) intérieur(s)</strong> et <strong>${outdoorCount} capteur(s) extérieur(s)</strong> (dont <strong>${health.okCount}/${health.total} actif(s)</strong>).
                    </p>
                    <p style="margin:6px 0 0 0; font-size:0.76rem; color:#94A3B8;">
                        📍 Conseil d'emplacement : évitez le soleil direct, le dessus d'un radiateur et les murs extérieurs glacés pour garder une mesure fiable.
                    </p>
                </div>`;
            footerHtml = `<button type="button" onclick="window.SolsticeInsights?.goOnboardingStep(2)" style="background:linear-gradient(135deg,#0EA5E9,#2563EB); color:#FFFFFF; border:none; border-radius:12px; padding:11px 16px; font-weight:800; font-size:0.86rem; cursor:pointer;">Continuer →</button>`;
        } else if (step === 2) {
            bodyHtml = `
                <div class="solstice-settings-block" style="gap:9px;">
                    <strong style="font-size:0.9rem; color:#7DD3FC;">2/4 · 3 réflexes pour un confort durable</strong>
                    <div style="padding:9px 11px; border-radius:10px; background:rgba(2,6,23,0.7); border:1px solid #1E293B; font-size:0.8rem; color:#CBD5E1;">
                        🧱 <strong>Vos parois font votre ressenti :</strong> aérez court (5–10 min) en hiver pour renouveler l'air sans refroidir les murs.
                    </div>
                    <div style="padding:9px 11px; border-radius:10px; background:rgba(2,6,23,0.7); border:1px solid #1E293B; font-size:0.8rem; color:#CBD5E1;">
                        💧 <strong>L'humidité en % peut tromper :</strong> en hiver, un air froid à 80 % dehors contient souvent moins d'eau que votre salon à 55 %. SOLSTICE compare la vraie quantité d'eau dans l'air pour n'aérer que quand cela assèche réellement la pièce.
                    </div>
                    <div style="padding:9px 11px; border-radius:10px; background:rgba(2,6,23,0.7); border:1px solid #1E293B; font-size:0.8rem; color:#CBD5E1;">
                        🛡️ <strong>Passif d'abord :</strong> fenêtres, volets et VMC passent avant le chauffage ou la clim.
                    </div>
                </div>`;
            footerHtml = `<div style="display:flex; gap:8px;">
                <button type="button" onclick="window.SolsticeInsights?.goOnboardingStep(1)" style="flex:1; background:#1E293B; color:#E2E8F0; border:1px solid #334155; border-radius:12px; padding:10px; font-weight:700; cursor:pointer;">← Retour</button>
                <button type="button" onclick="window.SolsticeInsights?.goOnboardingStep(3)" style="flex:2; background:linear-gradient(135deg,#0EA5E9,#2563EB); color:#FFFFFF; border:none; border-radius:12px; padding:10px; font-weight:800; cursor:pointer;">Continuer →</button>
            </div>`;
        } else if (step === 3) {
            const hero = buildTodayHeroState(null, null, cfg, scan);
            const safeHeroHeadline = (hero && hero.actionKey === 'heating_boost' && !(livingCandidates[0]?.hasHeat))
                ? 'Suivez vos gestes du jour'
                : (hero.headline || 'Suivez vos gestes du jour');
            bodyHtml = `
                <div style="padding:14px; border-radius:14px; background:rgba(6,78,59,0.28); border:1px solid rgba(16,185,129,0.45);">
                    <strong style="font-size:0.9rem; color:#6EE7B7;">3/4 · Votre première lecture en direct</strong>
                    <div style="margin-top:8px; font-size:1.15rem; font-weight:900; color:#FFFFFF;">${sampleRoom} : ${sampleTxt}</div>
                    <p style="margin:6px 0 0 0; font-size:0.8rem; color:#D1FAE5;">
                        ${safeHeroHeadline} — votre écran <strong>Accueil</strong> vous montre un seul geste utile à la fois, et votre score de régularité progresse dès que vous agissez vite.
                    </p>
                </div>`;
            footerHtml = `<div style="display:flex; gap:8px;">
                <button type="button" onclick="window.SolsticeInsights?.goOnboardingStep(2)" style="flex:1; background:#1E293B; color:#E2E8F0; border:1px solid #334155; border-radius:12px; padding:10px; font-weight:700; cursor:pointer;">← Retour</button>
                <button type="button" onclick="window.SolsticeInsights?.goOnboardingStep(4)" style="flex:2; background:linear-gradient(135deg,#10B981,#059669); color:#022C22; border:none; border-radius:12px; padding:10px; font-weight:800; cursor:pointer;">Régler mes alertes →</button>
            </div>`;
        } else {
            const preview = simulateNotificationsPreview7d('discret', cfg);
            const estTxt = preview.pointsAnalyzed >= 2
                ? `Environ <strong>${preview.avgP1PerDay} alerte/jour</strong> d'après vos 7 derniers jours réels.`
                : `Au maximum <strong>0 à 2 alertes/jour</strong>, jamais entre 22h et 7h30.`;
            bodyHtml = `
                <div style="padding:14px; border-radius:14px; background:rgba(15,23,42,0.85); border:1px solid #334155;">
                    <strong style="font-size:0.9rem; color:#FDE68A;">4/4 · Contrat de confiance notifications</strong>
                    <p style="margin:6px 0 0 0; font-size:0.82rem; color:#CBD5E1; line-height:1.5;">
                        Vous démarrez en mode <strong>🤫 Discret</strong> (zéro bruit la nuit, zéro spam). ${estTxt}
                    </p>
                    <p style="margin:6px 0 0 0; font-size:0.78rem; color:#94A3B8;">
                        L'application s'adapte progressivement à votre rythme : plus vous validez vite, plus elle vous prévient tôt ; si vous ignorez, elle se fait plus discrète.
                    </p>
                </div>`;
            footerHtml = `<div style="display:flex; flex-direction:column; gap:8px;">
                <button type="button" onclick="window.SolsticeInsights?.enableNotificationsFromOnboarding()" style="background:linear-gradient(135deg,#F59E0B,#D97706); color:#0F172A; border:none; border-radius:12px; padding:11px 16px; font-weight:900; font-size:0.86rem; cursor:pointer;">🔔 Activer en mode Discret</button>
                <button type="button" onclick="window.SolsticeInsights?.completeOnboardingGuide()" style="background:#1E293B; color:#CBD5E1; border:1px solid #334155; border-radius:12px; padding:9px 14px; font-weight:700; font-size:0.8rem; cursor:pointer;">Continuer sans notifications push</button>
            </div>`;
        }

        return `
            <div class="solstice-settings-card" style="max-width:540px;">
                <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #1E293B; padding-bottom:12px;">
                    <div>
                        <h2 style="margin:0; font-size:1.1rem; font-weight:900; color:#FFFFFF;">☀️ Bienvenue dans SOLSTICE</h2>
                        <div style="display:flex; align-items:center; gap:6px; margin-top:7px;">${dots}</div>
                    </div>
                    <button type="button" onclick="window.SolsticeInsights?.completeOnboardingGuide()" style="background:#1E293B; color:#E2E8F0; border:1px solid #334155; border-radius:10px; width:32px; height:32px; font-weight:800; cursor:pointer;" aria-label="Fermer">✕</button>
                </div>
                ${bodyHtml}
                ${footerHtml}
            </div>`;
    }

    function goOnboardingStep(step) {
        onboardingStep = Math.max(1, Math.min(4, step));
        const overlay = document.getElementById('solstice-onboarding-modal');
        if (overlay) overlay.innerHTML = renderOnboardingStepContent(onboardingStep);
    }

    function enableNotificationsFromOnboarding() {
        setNotificationPrefs({ enabled: true, profile: 'discret', autoAdapt: true });
        if (typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function' && Notification.permission === 'default') {
            try { Notification.requestPermission().catch(() => {}); } catch (e) {}
        }
        if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
            window.showSolsticeToast('🔔 Alertes activées en mode Discret (adaptatif).', 'success', 4000);
        }
        completeOnboardingGuide();
    }

    function openOnboardingGuide(force = false) {
        if (typeof document === 'undefined' || !document.body) return false;
        if (!force && (isDemoMode() || localStorage.getItem(STORAGE_ONBOARDING_DONE) === '1')) return false;
        if (document.getElementById('solstice-onboarding-modal')) return true;
        onboardingStep = 1;
        const overlay = document.createElement('div');
        overlay.id = 'solstice-onboarding-modal';
        overlay.className = 'solstice-settings-overlay';
        overlay.style.zIndex = '120';
        overlay.innerHTML = renderOnboardingStepContent(1);
        document.body.appendChild(overlay);
        return true;
    }

    function closeNotificationSettingsModal() {
        if (typeof document === 'undefined') return;
        const m = document.getElementById('notif-settings-modal');
        if (m) m.remove();
    }

    function renderNotificationSettingsBody() {
        const prefs = getNotificationPrefs();
        const eng = getNotificationEngagement();
        const resolved = (eng.events || []).filter(e => e && (e.outcome === 'done' || e.outcome === 'ignored' || e.outcome === 'not_relevant'));
        const doneCnt = resolved.filter(e => e.outcome === 'done').length;
        const rateTxt = resolved.length > 0 ? `${Math.round((doneCnt / resolved.length) * 100)} % réalisés (${doneCnt}/${resolved.length})` : 'Pas encore de retour';
        const isPaused = Boolean(prefs.pauseUntilTs && Date.now() < prefs.pauseUntilTs);

        const profiles = [
            { id: 'discret', icon: '🤫', label: 'Discret', desc: 'Recommandé pour démarrer · très peu d\'alertes' },
            { id: 'equilibre', icon: '⚖️', label: 'Équilibré', desc: 'Bon compromis confort / tranquillité' },
            { id: 'expert', icon: '🎯', label: 'Réactif', desc: 'Prévient plus tôt dès qu\'un levier apparaît' }
        ];
        const profileCardsHtml = profiles.map(pr => {
            const prev = simulateNotificationsPreview7d(pr.id);
            const active = prefs.profile === pr.id;
            const prevLabel = prev.pointsAnalyzed >= 2
                ? `≈ ${prev.p1Count} alerte${prev.p1Count > 1 ? 's' : ''} par semaine (${prev.avgP1PerDay}/jour)`
                : 'Historique en cours';
            return `<button type="button" onclick="window.SolsticeInsights?.updateNotifModalPref({ profile: '${pr.id}' })" style="text-align:left; padding:10px; border-radius:12px; cursor:pointer; background:${active ? 'rgba(14,165,233,0.18)' : 'rgba(2,6,23,0.75)'}; border:1.5px solid ${active ? '#38BDF8' : '#334155'}; color:#F8FAFC;">
                <div style="font-size:0.84rem; font-weight:800;">${pr.icon} ${pr.label}</div>
                <div style="font-size:0.7rem; color:#94A3B8; margin-top:2px;">${pr.desc}</div>
                <div style="font-size:0.72rem; font-weight:800; color:${active ? '#7DD3FC' : '#CBD5E1'}; margin-top:6px;">${prevLabel}</div>
            </button>`;
        }).join('');

        const gestureFamilies = [
            { key: 'open_win_humidity', label: '🪟 Fenêtres (aération / fraîcheur)' },
            { key: 'shutter_close', label: '🛡️ Volets & stores' },
            { key: 'vmc_boost', label: '🌀 Ventilation / VMC' },
            { key: 'heating_boost', label: '🔥 Chauffage / Climatisation' }
        ];
        const gesturesHtml = gestureFamilies.map(g => {
            const enabled = prefs.disabledActions?.[g.key] !== true;
            return `<label class="solstice-settings-row" style="padding:7px 10px;">
                <span style="font-size:0.78rem; color:#E2E8F0; font-weight:600;">${g.label}</span>
                <span class="solstice-switch">
                    <input type="checkbox" ${enabled ? 'checked' : ''} onchange="window.SolsticeInsights?.toggleNotifGestureFamily('${g.key}', this.checked)">
                    <span class="solstice-switch-track"></span>
                </span>
            </label>`;
        }).join('');

        const logs = getNotificationDecisionLog(10);
        const logHtml = logs.length === 0
            ? `<div style="font-size:0.75rem; color:#64748B; font-style:italic;">Aucune décision enregistrée pour le moment.</div>`
            : logs.map(d => {
                const timeStr = new Date(d.ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
                const col = d.channel === 'P0' ? '#FB7185' : (d.channel === 'P1' ? '#FBBF24' : '#94A3B8');
                return `<div style="font-size:0.73rem; padding:6px 9px; border-radius:8px; background:rgba(2,6,23,0.65); border:1px solid #1E293B; display:flex; justify-content:space-between; gap:8px;">
                    <span><strong style="color:${col};">[${d.channel}]</strong> ${d.shouldSend ? 'Envoyée' : 'Silencieuse'} — ${d.reasonFr || d.reason}</span>
                    <span style="color:#64748B; white-space:nowrap;">${timeStr}</span>
                </div>`;
            }).join('');

        return `
            <div class="solstice-settings-card" style="max-width:620px; max-height:90vh; overflow-y:auto;">
                <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #1E293B; padding-bottom:12px;">
                    <div>
                        <h2 style="margin:0; font-size:1.08rem; font-weight:900; color:#FFFFFF;">🔔 Notifications intelligentes</h2>
                        <p style="margin:2px 0 0 0; font-size:0.74rem; color:#94A3B8;">Estimation sur une semaine d'historique réel &amp; journal transparent</p>
                    </div>
                    <button type="button" onclick="window.SolsticeInsights?.closeNotificationSettingsModal()" style="background:#1E293B; color:#E2E8F0; border:1px solid #334155; border-radius:10px; width:32px; height:32px; font-weight:800; cursor:pointer;" aria-label="Fermer">✕</button>
                </div>

                <div class="solstice-settings-block">
                    <label class="solstice-settings-row">
                        <div>
                            <div style="font-size:0.84rem; font-weight:800; color:#F8FAFC;">Activer les notifications</div>
                            <div style="font-size:0.72rem; color:#94A3B8;">Silence automatique de ${prefs.quietStartHour}h00 à ${String(Math.floor(prefs.quietEndMin / 60)).padStart(2, '0')}h${String(prefs.quietEndMin % 60).padStart(2, '0')}</div>
                        </div>
                        <span class="solstice-switch">
                            <input type="checkbox" ${prefs.enabled ? 'checked' : ''} onchange="window.SolsticeInsights?.updateNotifModalPref({ enabled: this.checked })">
                            <span class="solstice-switch-track"></span>
                        </span>
                    </label>
                </div>

                <div class="solstice-settings-block">
                    <div style="font-size:0.7rem; text-transform:uppercase; letter-spacing:0.06em; font-weight:800; color:#7DD3FC;">Profil &amp; Estimation par semaine</div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px;">${profileCardsHtml}</div>
                    <label class="solstice-settings-row" style="margin-top:4px;">
                        <div>
                            <div style="font-size:0.8rem; font-weight:700; color:#F8FAFC;">Auto-adaptation à mon implication</div>
                            <div style="font-size:0.71rem; color:#94A3B8;">Seuil actif : <strong>${prefs.adaptiveThetaP1}</strong> · Implication : ${rateTxt}</div>
                        </div>
                        <span class="solstice-switch">
                            <input type="checkbox" ${prefs.autoAdapt !== false ? 'checked' : ''} onchange="window.SolsticeInsights?.updateNotifModalPref({ autoAdapt: this.checked })">
                            <span class="solstice-switch-track"></span>
                        </span>
                    </label>
                </div>

                <div class="solstice-settings-block">
                    <div style="font-size:0.7rem; text-transform:uppercase; letter-spacing:0.06em; font-weight:800; color:#FCD34D;">Rythme &amp; Pause rapide</div>
                    <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between;">
                        <label style="font-size:0.78rem; color:#CBD5E1;">Max / jour :
                            <select onchange="window.SolsticeInsights?.updateNotifModalPref({ maxPerDay: Number(this.value) })" style="background:#020617; color:#FFF; border:1px solid #334155; border-radius:8px; padding:4px 8px; margin-left:4px;">
                                <option value="1" ${prefs.maxPerDay === 1 ? 'selected' : ''}>1</option>
                                <option value="2" ${prefs.maxPerDay === 2 ? 'selected' : ''}>2</option>
                                <option value="3" ${prefs.maxPerDay === 3 ? 'selected' : ''}>3</option>
                            </select>
                        </label>
                        <label style="font-size:0.78rem; color:#CBD5E1;">Résumé quotidien :
                            <select onchange="window.SolsticeInsights?.updateNotifModalPref({ briefingSlot: this.value })" style="background:#020617; color:#FFF; border:1px solid #334155; border-radius:8px; padding:4px 8px; margin-left:4px;">
                                <option value="morning" ${prefs.briefingSlot === 'morning' ? 'selected' : ''}>Matin (8h)</option>
                                <option value="evening" ${prefs.briefingSlot === 'evening' ? 'selected' : ''}>Soir (19h)</option>
                            </select>
                        </label>
                    </div>
                    <div style="font-size:0.71rem; color:#94A3B8; margin-top:4px; line-height:1.4;">
                        💡 Le <strong>résumé quotidien</strong> envoie un seul point calme par jour (meilleurs créneaux d'aération &amp; météo) sans vous déranger pendant la journée.
                    </div>
                    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">
                        <button type="button" onclick="window.SolsticeInsights?.pauseNotifAndRefresh('24h')" style="background:#1E293B; color:#E2E8F0; border:1px solid ${prefs.pauseMode === '24h' && isPaused ? '#F59E0B' : '#334155'}; border-radius:9px; padding:6px 10px; font-size:0.75rem; font-weight:700; cursor:pointer;">⏸ Pause 24h</button>
                        <button type="button" onclick="window.SolsticeInsights?.pauseNotifAndRefresh('7d')" style="background:#1E293B; color:#E2E8F0; border:1px solid ${prefs.pauseMode === '7d' && isPaused ? '#F59E0B' : '#334155'}; border-radius:9px; padding:6px 10px; font-size:0.75rem; font-weight:700; cursor:pointer;">⏸ Pause 1 semaine</button>
                        <button type="button" onclick="window.SolsticeInsights?.pauseNotifAndRefresh('intersaison')" style="background:#1E293B; color:#E2E8F0; border:1px solid ${prefs.pauseMode === 'intersaison' && isPaused ? '#F59E0B' : '#334155'}; border-radius:9px; padding:6px 10px; font-size:0.75rem; font-weight:700; cursor:pointer;">🍂 Intersaison</button>
                        ${isPaused ? `<button type="button" onclick="window.SolsticeInsights?.pauseNotifAndRefresh('off')" style="background:#10B981; color:#052E16; border:none; border-radius:9px; padding:6px 10px; font-size:0.75rem; font-weight:800; cursor:pointer;">▶ Reprendre</button>` : ''}
                    </div>
                </div>

                <div class="solstice-settings-block">
                    <div style="font-size:0.7rem; text-transform:uppercase; letter-spacing:0.06em; font-weight:800; color:#6EE7B7;">Types de gestes</div>
                    <div style="display:flex; flex-direction:column; gap:6px;">${gesturesHtml}</div>
                </div>

                <details class="solstice-settings-block">
                    <summary style="cursor:pointer; font-size:0.78rem; font-weight:800; color:#CBD5E1;">🧾 Journal : Pourquoi cette alerte… ou ce silence ?</summary>
                    <div style="display:flex; flex-direction:column; gap:5px; margin-top:8px;">${logHtml}</div>
                </details>
            </div>`;
    }

    function openNotificationSettingsModal() {
        if (typeof document === 'undefined' || !document.body) return false;
        let overlay = document.getElementById('notif-settings-modal');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'notif-settings-modal';
            overlay.className = 'solstice-settings-overlay';
            overlay.style.zIndex = '130';
            overlay.onclick = (e) => { if (e.target === overlay) closeNotificationSettingsModal(); };
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = renderNotificationSettingsBody();
        return true;
    }

    function updateNotifModalPref(patch) {
        setNotificationPrefs(patch);
        if (patch && patch.enabled === true && typeof Notification !== 'undefined' && typeof Notification.requestPermission === 'function' && Notification.permission === 'default') {
            try { Notification.requestPermission().catch(() => {}); } catch (e) {}
        }
        const cb = typeof document !== 'undefined' ? document.getElementById('smart-notif-checkbox') : null;
        if (cb && patch && typeof patch.enabled === 'boolean') cb.checked = patch.enabled;
        const overlay = typeof document !== 'undefined' ? document.getElementById('notif-settings-modal') : null;
        if (overlay) overlay.innerHTML = renderNotificationSettingsBody();
    }

    function pauseNotifAndRefresh(mode) {
        setNotificationPause(mode);
        const overlay = typeof document !== 'undefined' ? document.getElementById('notif-settings-modal') : null;
        if (overlay) overlay.innerHTML = renderNotificationSettingsBody();
    }

    function toggleNotifGestureFamily(key, enabled) {
        const disabled = {};
        if (key === 'open_win_humidity') {
            ['open_win_humidity', 'open_win_humidify', 'free_cooling', 'free_heating', 'wall_precool', 'wall_preheat'].forEach(k => { disabled[k] = !enabled; });
        } else if (key === 'shutter_close') {
            ['shutter_close', 'shutter_close_night', 'sun_heat', 'shutter_reopen_shade', 'shutter_open_night', 'thermal_curtain', 'anticipate_sun'].forEach(k => { disabled[k] = !enabled; });
        } else if (key === 'vmc_boost') {
            ['vmc_boost', 'vmc_reduce', 'vmc_humidify', 'vmc_night_cool'].forEach(k => { disabled[k] = !enabled; });
        } else if (key === 'heating_boost') {
            ['heating_boost', 'heating_trim', 'heating_inertia_cut', 'heating_setback_night', 'cooling_eco_guard', 'fan_assist'].forEach(k => { disabled[k] = !enabled; });
        }
        setNotificationPrefs({ disabledActions: disabled });
    }

    function buildPrintableReportHtml(houseConfigOpt = null, scanDataOpt = null, envDataOpt = null, labelOpt = null) {
        const eng = getEngine();
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {});
        const scan = scanDataOpt || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {});
        const env = envDataOpt || {};
        const bp = getBuildingProfile(cfg);
        const title = labelOpt || bp.buildingName || 'Bâtiment SOLSTICE';
        const period = localStorage.getItem('SOLSTICE_REPORT_PERIOD') || 'monthly';
        const rep = computePeriodicReports(period);
        const health = evaluateSensorsHealth(cfg, scan);
        const tExt = (eng.getEffectiveOutdoorAir ? eng.getEffectiveOutdoorAir().tAir : ((typeof env.t_ext === 'number') ? env.t_ext : ((scan.__ENV__ && typeof scan.__ENV__.outdoorTemp === 'number') ? scan.__ENV__.outdoorTemp : 10)));

        const roomRows = [];
        Object.entries(cfg || {}).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object') return;
            const zName = zone.name || zId;
            if (eng.isOutdoorZone && eng.isOutdoorZone(zName, zone)) return;
            const rd = scan[zName] || { ta: 20, rh: 50 };
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(zName, rd.ta) : rd.ta;
            const cond = calculateCondensationRisk(zone, rd.ta, rd.rh, tExt, tStruct);
            const prof = calculateRoomThermalProfile(zone, rd.ta, tExt);
            const batTxt = (typeof rd.battery === 'number') ? `${rd.battery}%` : '—';
            roomRows.push(`<tr><td>${zName}</td><td>${rd.ta.toFixed(1)} °C</td><td>${rd.rh}%</td><td>${cond.label} (${cond.rhSurfacePct}%)</td><td>${prof.badge} (${prof.totalW} W)</td><td>${batTxt}</td></tr>`);
        });

        const dateStr = new Date().toLocaleDateString('fr-FR');
        return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport SOLSTICE — ${title}</title>
        <style>
            body { font-family: system-ui, -apple-system, sans-serif; color: #0F172A; margin: 28px; line-height: 1.45; }
            h1 { margin: 0; font-size: 20px; }
            .sub { color: #475569; font-size: 12px; margin-bottom: 18px; }
            .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
            .kpi { border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px; background: #F8FAFC; }
            .kpi span { font-size: 11px; color: #64748B; display: block; }
            .kpi strong { font-size: 16px; color: #0F172A; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
            th, td { border: 1px solid #CBD5E1; padding: 7px 9px; text-align: left; }
            th { background: #E2E8F0; font-weight: 700; }
        </style></head><body>
            <h1>☀️ Rapport Thermo-Aéraulique SOLSTICE — ${title}</h1>
            <div class="sub">Généré le ${dateStr} · Période : ${period === 'annual' ? '12 mois' : '30 jours'} · Profil : ${getOccupancyStatus(cfg) === 'tenant' ? 'Locataire' : 'Propriétaire'}</div>
            <div class="kpis">
                <div class="kpi"><span>Confort équilibré</span><strong>${rep.neutralComfortPct !== null ? rep.neutralComfortPct + ' %' : 'En collecte'}</strong></div>
                <div class="kpi"><span>Température moyenne</span><strong>${rep.avgTa !== null ? rep.avgTa + ' °C' : '--'}</strong></div>
                <div class="kpi"><span>Cagnotte / Économies</span><strong>${rep.totalSavedEur.toFixed(2).replace('.', ',')} €</strong></div>
                <div class="kpi"><span>Santé capteurs Shelly</span><strong>${health.okCount}/${health.total} OK</strong></div>
            </div>
            <h3>Diagnostic Pièces, ISO 13788 &amp; Déperditions</h3>
            <table><thead><tr><th>Pièce</th><th>T° Air</th><th>Humidité</th><th>Risque Condensation (ISO 13788)</th><th>Profil Énergétique</th><th>Batterie</th></tr></thead>
            <tbody>${roomRows.join('') || '<tr><td colspan="6">Aucune pièce configurée.</td></tr>'}</tbody></table>
            <p style="margin-top:16px; font-size:11px; color:#64748B;">SOLSTICE Engine v3.8 • Modélisation 2R2C / ISO 7730 / ISO 13788 / EN 16798-7</p>
        </body></html>`;
    }

    function openPrintableReport(customOpt = null) {
        const html = buildPrintableReportHtml(customOpt?.houseConfig, customOpt?.scanData, customOpt?.envData, customOpt?.label);
        if (typeof window === 'undefined' || typeof window.open !== 'function') return html;
        const win = window.open('', '_blank', 'width=920,height=740');
        if (!win) {
            window.showSolsticeToast?.("⚠️ Pop-up bloquée : autorisez l'ouverture pour imprimer en PDF.", 'warn');
            return html;
        }
        win.document.open();
        win.document.write(html);
        win.document.close();
        try { win.focus(); win.print(); } catch (e) {}
        return html;
    }

    function renderExpertFleetHtml(fleetList) {
        if (!Array.isArray(fleetList) || fleetList.length === 0) {
            return '<div style="color:#94A3B8; font-size:0.84rem; padding:12px;">Aucun bâtiment accessible sur ce compte.</div>';
        }
        window.__SOLSTICE_FLEET_CACHE__ = fleetList;
        const rows = fleetList.map((h, idx) => {
            const st = h.sensorHealth?.overallStatus || 'ok';
            const dot = st === 'error' ? '🔴' : (st === 'warn' ? '🟠' : '🟢');
            const capTxt = h.sensorHealth?.total
                ? `${dot} ${h.sensorHealth.okCount}/${h.sensorHealth.total} OK${h.sensorHealth.lowBatteryRooms?.length ? ` (🪫 ${h.sensorHealth.lowBatteryRooms.join(', ')})` : ''}${h.sensorHealth.staleRooms?.length ? ` (⚠️ ${h.sensorHealth.staleRooms.join(', ')})` : ''}`
                : '⚪ Aucun capteur';
            const condTxt = h.condensationRisks > 0
                ? `<span style="color:#FB7185; font-weight:800;">🔴 ${h.condensationRisks} pièce(s)</span>`
                : `<span style="color:#34D399; font-weight:700;">🟢 0 risque</span>`;
            const taTxt = h.avgTa !== null ? `${h.avgTa} °C` : '--';
            const rhTxt = h.avgRh !== null ? `${h.avgRh} %` : '--';
            return `
                <div style="background:rgba(15,23,42,0.85); border:1px solid #1E293B; border-radius:14px; padding:12px 14px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
                    <div style="min-width:210px; flex:1;">
                        <div style="font-size:0.92rem; font-weight:800; color:#FFFFFF;">🏠 ${h.name} <span style="font-size:0.7rem; color:#94A3B8; font-weight:600;">(${h.roomCount} zones)</span></div>
                        <div style="font-size:0.76rem; color:#CBD5E1; margin-top:4px; display:flex; flex-wrap:wrap; gap:10px;">
                            <span>Capteurs : <strong>${capTxt}</strong></span>
                            <span>ISO 13788 : ${condTxt}</span>
                            <span>Moy. : <strong>${taTxt}</strong> · ${rhTxt}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <button type="button" onclick="window.SolsticeInsights?.openPrintableReport(window.__SOLSTICE_FLEET_CACHE__[${idx}])" style="background:#1E293B; color:#BAE6FD; border:1px solid #334155; border-radius:9px; padding:6px 10px; font-size:0.74rem; font-weight:700; cursor:pointer;">📄 PDF</button>
                        <button type="button" onclick="window.switchActiveHouse?.('${String(h.houseId).replace(/'/g, "\\'")}')" style="background:#F59E0B; color:#020617; border:none; border-radius:9px; padding:6px 12px; font-size:0.74rem; font-weight:800; cursor:pointer;">Ouvrir →</button>
                    </div>
                </div>
            `;
        }).join('');
        return `<div style="display:flex; flex-direction:column; gap:10px;">${rows}</div>`;
    }

    async function openExpertFleetModal() {
        if (typeof document === 'undefined' || !document.body) return;
        let overlay = document.getElementById('solstice-fleet-modal');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'solstice-fleet-modal';
            overlay.className = 'solstice-settings-overlay';
            overlay.style.zIndex = '110';
            overlay.onclick = (e) => { if (e.target === overlay) overlay.classList.add('hidden'); };
            overlay.innerHTML = `
                <div class="solstice-settings-card" style="max-width:740px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #1E293B; padding-bottom:12px;">
                        <div>
                            <h2 style="margin:0; font-size:1.12rem; font-weight:900; color:#FFFFFF;">🏘️ Vue Parc Multi-Bâtiments Expert</h2>
                            <p style="margin:3px 0 0 0; font-size:0.76rem; color:#94A3B8;">Supervision rapide : piles Shelly, déconnexions, risques moisissure et rapports PDF</p>
                        </div>
                        <button type="button" onclick="document.getElementById('solstice-fleet-modal')?.classList.add('hidden')" style="background:#1E293B; color:#E2E8F0; border:1px solid #334155; border-radius:10px; width:32px; height:32px; font-weight:800; cursor:pointer;">✕</button>
                    </div>
                    <div id="solstice-fleet-body" style="color:#CBD5E1; font-size:0.84rem;">Chargement du parc...</div>
                </div>`;
            document.body.appendChild(overlay);
        }
        overlay.classList.remove('hidden');
        const body = document.getElementById('solstice-fleet-body');
        if (body) {
            const eng = getEngine();
            const list = eng.fetchExpertFleetSummary ? await eng.fetchExpertFleetSummary() : [];
            body.innerHTML = renderExpertFleetHtml(list);
        }
    }

    // ========================================================================
    // 4B. GRAPHIQUES D'HISTORIQUE 6H / 24H / 7J (2 GRAPHIQUES EMPILÉS T° + HA)
    // ========================================================================
    const CHART_DAYS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

    function formatChartDayName(d, nowRef) {
        const ref = nowRef || new Date();
        const todayStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();
        const dStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const dayDiff = Math.round((todayStart - dStart) / 86400000);
        if (dayDiff === 0) return 'Auj.';
        if (dayDiff === 1) return 'Hier';
        return `${CHART_DAYS_FR[d.getDay()]} ${d.getDate()}`;
    }

    function formatChartTimeLabel(ts, period, includeHourFor7d = false) {
        const d = new Date(ts);
        const nowRef = new Date();
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        const dayTxt = formatChartDayName(d, nowRef);
        if (period === '7d') {
            return includeHourFor7d ? `${dayTxt} · ${hh}h` : dayTxt;
        }
        return `${hh}h${mm}`;
    }

    function buildHistoryChartData(period = '24h', roomFilter = 'all', houseConfigOpt = null, zoomOpt = null) {
        const cleanPeriod = (period === '7d') ? '7d' : (period === '6h' ? '6h' : '24h');
        const zoomMode = (zoomOpt === 'all' || zoomOpt === 'indoor')
            ? zoomOpt
            : ((localStorage.getItem(STORAGE_CHART_ZOOM) === 'all') ? 'all' : 'indoor');
        const history = safeJsonGet(STORAGE_HISTORY, []);
        const houseCfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const now = Date.now();
        const spanMs = cleanPeriod === '7d' ? 7 * 86400000 : (cleanPeriod === '6h' ? 6 * 3600000 : 86400000);
        const cutoffMs = now - spanMs;

        const roomNamesSet = new Set();
        Object.entries(houseCfg).forEach(([zId, z]) => {
            if (zId === 'global' || !z || typeof z !== 'object') return;
            const n = z.name || zId;
            if (!isOutdoorOrBuffer(n, z, true)) roomNamesSet.add(n);
        });
        (Array.isArray(history) ? history : []).forEach(pt => {
            if (!pt || !pt.rooms || typeof pt.rooms !== 'object') return;
            Object.keys(pt.rooms).forEach(rName => {
                const zCfg = Object.values(houseCfg).find(z => z && z.name === rName);
                if (!isOutdoorOrBuffer(rName, zCfg, true)) roomNamesSet.add(rName);
            });
        });
        const availableRooms = Array.from(roomNamesSet).sort((a, b) => a.localeCompare(b, 'fr'));
        const activeFilter = (roomFilter && roomFilter !== 'all' && availableRooms.includes(roomFilter)) ? roomFilter : 'all';

        const points = [];
        const sortedHist = (Array.isArray(history) ? history.slice() : []).sort((a, b) => (a.ts || 0) - (b.ts || 0));

        sortedHist.forEach(pt => {
            if (!pt || typeof pt.ts !== 'number' || pt.ts < cutoffMs || !pt.rooms) return;
            let tAir = null;
            let tWalls = null;
            let ahInt = null;
            const tExt = (typeof pt.tExt === 'number' && !isNaN(pt.tExt)) ? parseFloat(pt.tExt.toFixed(1)) : null;
            const rhExt = (typeof pt.rhExt === 'number' && !isNaN(pt.rhExt)) ? pt.rhExt : null;
            const ahExt = (tExt !== null && rhExt !== null) ? parseFloat(calcAH(tExt, rhExt).toFixed(1)) : null;

            if (activeFilter === 'all') {
                let sAir = 0, sWall = 0, sAh = 0, cAir = 0, cWall = 0, cAh = 0;
                const entries = Object.entries(pt.rooms);
                const collect = (includeBuf) => {
                    entries.forEach(([rName, rVal]) => {
                        if (!rVal || typeof rVal.ta !== 'number' || isNaN(rVal.ta)) return;
                        const zCfg = Object.values(houseCfg).find(z => z && z.name === rName);
                        if (isOutdoorOrBuffer(rName, zCfg, includeBuf)) return;
                        sAir += rVal.ta;
                        cAir++;
                        if (typeof rVal.tStruct === 'number' && !isNaN(rVal.tStruct)) { sWall += rVal.tStruct; cWall++; }
                        const rAh = (typeof rVal.ah === 'number' && !isNaN(rVal.ah)) ? rVal.ah : ((typeof rVal.rh === 'number') ? calcAH(rVal.ta, rVal.rh) : null);
                        if (rAh !== null) { sAh += rAh; cAh++; }
                    });
                };
                collect(false);
                if (cAir === 0) collect(true);
                if (cAir > 0) {
                    tAir = parseFloat((sAir / cAir).toFixed(1));
                    tWalls = cWall > 0 ? parseFloat((sWall / cWall).toFixed(1)) : tAir;
                    ahInt = cAh > 0 ? parseFloat((sAh / cAh).toFixed(1)) : null;
                }
            } else {
                const rVal = pt.rooms[activeFilter];
                if (rVal && typeof rVal.ta === 'number' && !isNaN(rVal.ta)) {
                    tAir = parseFloat(rVal.ta.toFixed(1));
                    tWalls = (typeof rVal.tStruct === 'number' && !isNaN(rVal.tStruct)) ? parseFloat(rVal.tStruct.toFixed(1)) : tAir;
                    ahInt = (typeof rVal.ah === 'number' && !isNaN(rVal.ah)) ? parseFloat(rVal.ah.toFixed(1)) : ((typeof rVal.rh === 'number') ? parseFloat(calcAH(rVal.ta, rVal.rh).toFixed(1)) : null);
                }
            }

            if (tAir !== null) {
                points.push({
                    ts: pt.ts,
                    label: formatChartTimeLabel(pt.ts, cleanPeriod, false),
                    tipLabel: formatChartTimeLabel(pt.ts, cleanPeriod, true),
                    tAir,
                    tWalls,
                    tExt,
                    ahInt,
                    ahExt
                });
            }
        });

        let rawMin = zoomMode === 'all' ? 19 : 999;
        let rawMax = zoomMode === 'all' ? 22 : -999;
        let sumAir = 0, sumWalls = 0, sumExt = 0, cExt = 0;
        let minAir = 999, maxAir = -999;
        let minAh = 999, maxAh = -999;

        points.forEach(p => {
            sumAir += p.tAir;
            sumWalls += (p.tWalls !== null ? p.tWalls : p.tAir);
            if (p.tAir < minAir) minAir = p.tAir;
            if (p.tAir > maxAir) maxAir = p.tAir;
            rawMin = Math.min(rawMin, p.tAir, p.tWalls ?? p.tAir, (zoomMode === 'all' && p.tExt !== null) ? p.tExt : p.tAir);
            rawMax = Math.max(rawMax, p.tAir, p.tWalls ?? p.tAir, (zoomMode === 'all' && p.tExt !== null) ? p.tExt : p.tAir);
            if (p.tExt !== null) { sumExt += p.tExt; cExt++; }
            if (p.ahInt !== null) { minAh = Math.min(minAh, p.ahInt); maxAh = Math.max(maxAh, p.ahInt); }
            if (p.ahExt !== null) { minAh = Math.min(minAh, p.ahExt); maxAh = Math.max(maxAh, p.ahExt); }
        });

        if (rawMin > rawMax) { rawMin = 19; rawMax = 22; }
        let minTemp = zoomMode === 'indoor' ? Math.floor((rawMin - 0.5) * 2) / 2 : Math.floor(rawMin - 1.5);
        let maxTemp = zoomMode === 'indoor' ? Math.ceil((rawMax + 0.5) * 2) / 2 : Math.ceil(rawMax + 1.5);
        if (zoomMode === 'indoor' && (maxTemp - minTemp) < 2.0) {
            const mid = (maxTemp + minTemp) * 0.5;
            minTemp = Math.floor((mid - 1.0) * 2) / 2;
            maxTemp = Math.ceil((mid + 1.0) * 2) / 2;
        }
        if (minAh > maxAh) { minAh = 3; maxAh = 10; }
        else { minAh = Math.max(0, Math.floor(minAh - 0.8)); maxAh = Math.ceil(maxAh + 0.8); }

        // Repères d'événements détectés / preuves Avant-Après dans la fenêtre
        const events = [];
        const model = safeJsonGet(STORAGE_AI_MODEL, { rooms: {} });
        Object.entries(model?.rooms || {}).forEach(([rName, info]) => {
            if (activeFilter !== 'all' && rName !== activeFilter) return;
            (info?.eventsDetected || []).forEach(ev => {
                if (ev && typeof ev.ts === 'number' && ev.ts >= cutoffMs) {
                    events.push({ ts: ev.ts, label: ev.label || ev.type || 'Événement', type: ev.type || 'event', room: rName });
                }
            });
        });
        (safeJsonGet(STORAGE_PROOFS, []) || []).forEach(pr => {
            if (!pr || typeof pr.startedAt !== 'number' || pr.startedAt < cutoffMs) return;
            if (activeFilter !== 'all' && pr.zoneName !== activeFilter) return;
            events.push({ ts: pr.startedAt, label: `${pr.zoneName} · ${pr.actionKey}`, type: 'action', room: pr.zoneName });
        });
        getGestureEvents().forEach(ge => {
            if (!ge || typeof ge.ts !== 'number' || ge.ts < cutoffMs) return;
            if (ge.status !== 'auto_detected' && ge.status !== 'confirmed') return;
            if (activeFilter !== 'all' && ge.roomName !== activeFilter) return;
            const gLabel = ge.gesture === 'window_open' ? 'Fenêtre ouverte' : 'Volets fermés';
            events.push({
                ts: ge.ts,
                label: `${ge.roomName} · ${gLabel} (${ge.status === 'auto_detected' ? 'détecté' : 'confirmé'})`,
                type: ge.gesture === 'window_open' ? 'gesture_window' : 'gesture_shutter',
                room: ge.roomName
            });
        });

        const n = points.length;
        return {
            period: cleanPeriod,
            roomFilter: activeFilter,
            zoomMode,
            points,
            events,
            availableRooms,
            minTemp,
            maxTemp,
            minAh,
            maxAh,
            stats: {
                count: n,
                avgAir: n > 0 ? parseFloat((sumAir / n).toFixed(1)) : null,
                minAir: n > 0 ? parseFloat(minAir.toFixed(1)) : null,
                maxAir: n > 0 ? parseFloat(maxAir.toFixed(1)) : null,
                avgWalls: n > 0 ? parseFloat((sumWalls / n).toFixed(1)) : null,
                avgExt: cExt > 0 ? parseFloat((sumExt / cExt).toFixed(1)) : null
            }
        };
    }

    function renderStackedChartsHtml(periodOpt = null, roomFilterOpt = null, houseConfigOpt = null, zoomOpt = null, options = {}) {
        const lockRoom = Boolean(options && options.lockRoom);
        const period = periodOpt || localStorage.getItem(STORAGE_CHART_PERIOD) || '24h';
        const roomFilter = roomFilterOpt || (lockRoom ? 'all' : (localStorage.getItem(STORAGE_CHART_ROOM) || 'all'));
        const zoomMode = zoomOpt || localStorage.getItem(STORAGE_CHART_ZOOM) || 'indoor';
        const data = buildHistoryChartData(period, roomFilter, houseConfigOpt, zoomMode);

        const roomOptionsHtml = [
            `<option value="all" ${data.roomFilter === 'all' ? 'selected' : ''}>🌐 Moyenne du bâtiment</option>`,
            ...data.availableRooms.map(r => `<option value="${r.replace(/"/g, '&quot;')}" ${data.roomFilter === r ? 'selected' : ''}>🏡 ${r}</option>`)
        ].join('');

        const safeRoomArg = lockRoom ? `'${String(data.roomFilter).replace(/'/g, "\\'")}'` : 'null';
        const periodBtn = (val, lbl) => `<button type="button" onclick="window.SolsticeInsights?.setChartPeriod('${val}', ${safeRoomArg})" class="px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer border-0 ${data.period === val ? 'bg-sky-500 text-slate-950' : 'bg-transparent text-slate-300 hover:text-white'}">${lbl}</button>`;

        const controlsHtml = `
            <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div class="flex flex-wrap items-center gap-2">
                    ${lockRoom ? '' : `<select aria-label="Choisir la pièce du graphique" onchange="window.SolsticeInsights?.setChartRoom(this.value)" class="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-semibold text-slate-100 outline-none cursor-pointer">${roomOptionsHtml}</select>`}
                    <div class="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg p-0.5">
                        <button type="button" onclick="window.SolsticeInsights?.setChartZoom('indoor', ${safeRoomArg})" class="px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer border-0 ${data.zoomMode === 'indoor' ? 'bg-amber-500 text-slate-950' : 'bg-transparent text-slate-300 hover:text-white'}">🔍 Intérieur</button>
                        <button type="button" onclick="window.SolsticeInsights?.setChartZoom('all', ${safeRoomArg})" class="px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer border-0 ${data.zoomMode === 'all' ? 'bg-amber-500 text-slate-950' : 'bg-transparent text-slate-300 hover:text-white'}">🌍 + Extérieur</button>
                    </div>
                </div>
                <div class="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-lg p-0.5">
                    ${periodBtn('6h', '6h')}
                    ${periodBtn('24h', '24h')}
                    ${periodBtn('7d', '7j')}
                </div>
            </div>
        `;

        if (data.points.length < 2) {
            return `${controlsHtml}
                <div class="rounded-xl bg-slate-900/75 border border-slate-800 px-4 py-6 text-center text-xs text-slate-400">
                    📈 Collecte des relevés en cours (${data.points.length}/2 points sur ${data.period}).<br>
                    <span class="text-[11px] text-slate-500">Passez sur <strong>7j</strong> ou actualisez vos capteurs pour tracer Température et Humidité absolue.</span>
                </div>`;
        }

        const W = 760, H1 = 178, H2 = 138;
        const padL = 46, padR = 16, padT = 14, padB = 24;
        const plotW = W - padL - padR;
        const plotH1 = H1 - padT - padB;
        const plotH2 = H2 - padT - padB;

        const minTs = data.points[0].ts;
        const maxTs = data.points[data.points.length - 1].ts;
        const spanTs = Math.max(60000, maxTs - minTs);
        const toX = (ts, idx) => (data.points.length === 1 || maxTs === minTs)
            ? (padL + (idx / Math.max(1, data.points.length - 1)) * plotW)
            : (padL + ((ts - minTs) / spanTs) * plotW);

        // Graphique 1 : Températures (°C)
        const tMin = data.minTemp;
        const tMax = Math.max(tMin + 2, data.maxTemp);
        const spanT = tMax - tMin;
        const toY1 = (t) => padT + plotH1 - (((t - tMin) / spanT) * plotH1);
        const grid1 = [];
        for (let i = 0; i <= 3; i++) {
            const val = tMin + (spanT * i) / 3;
            const y = toY1(val).toFixed(1);
            grid1.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1E293B" stroke-width="1" stroke-dasharray="3 4"/><text x="${padL - 6}" y="${parseFloat(y) + 3}" text-anchor="end" fill="#64748B" font-size="10" font-weight="600">${spanT <= 6 ? val.toFixed(1) : Math.round(val)}°</text>`);
        }
        const y22 = Math.max(padT, Math.min(padT + plotH1, toY1(22)));
        const y19 = Math.max(padT, Math.min(padT + plotH1, toY1(19)));
        const bandH = Math.max(0, y19 - y22);
        const bandHtml = bandH > 4 ? `<rect x="${padL}" y="${y22.toFixed(1)}" width="${plotW}" height="${bandH.toFixed(1)}" fill="rgba(16,185,129,0.11)" stroke="rgba(16,185,129,0.25)" stroke-width="0.8"/>` : '';

        const airPts = [], wallPts = [], extPts = [], ahIntPts = [], ahExtPts = [];
        const stepSample = Math.max(1, Math.ceil(data.points.length / 32));
        const dotTips1 = [];
        data.points.forEach((p, idx) => {
            const x = toX(p.ts, idx).toFixed(1);
            const yAir = toY1(p.tAir).toFixed(1);
            airPts.push(`${x},${yAir}`);
            if (p.tWalls !== null) wallPts.push(`${x},${toY1(p.tWalls).toFixed(1)}`);
            if (data.zoomMode === 'all' && p.tExt !== null) extPts.push(`${x},${toY1(p.tExt).toFixed(1)}`);
            if (idx % stepSample === 0 || idx === data.points.length - 1) {
                dotTips1.push(`<circle cx="${x}" cy="${yAir}" r="3" fill="#38BDF8" stroke="#0B101D" stroke-width="1"><title>${p.tipLabel} · Air ${p.tAir}°C | Parois ${p.tWalls ?? p.tAir}°C</title></circle>`);
            }
        });

        // Graphique 2 : Quantité d'eau dans l'air (HA g/m³) — synchronisé sans double axe Y
        const ahMin = data.minAh;
        const ahMax = Math.max(ahMin + 2, data.maxAh);
        const spanAh = ahMax - ahMin;
        const toY2 = (a) => padT + plotH2 - (((a - ahMin) / spanAh) * plotH2);
        const grid2 = [];
        for (let i = 0; i <= 2; i++) {
            const val = ahMin + (spanAh * i) / 2;
            const y = toY2(val).toFixed(1);
            grid2.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1E293B" stroke-width="1" stroke-dasharray="3 4"/><text x="${padL - 6}" y="${parseFloat(y) + 3}" text-anchor="end" fill="#64748B" font-size="10" font-weight="600">${val.toFixed(1)}</text>`);
        }
        data.points.forEach((p, idx) => {
            const x = toX(p.ts, idx).toFixed(1);
            if (p.ahInt !== null) ahIntPts.push(`${x},${toY2(p.ahInt).toFixed(1)}`);
            if (p.ahExt !== null) ahExtPts.push(`${x},${toY2(p.ahExt).toFixed(1)}`);
        });

        // Repères verticaux événements synchronisés (preuves + gestes Lot 3)
        const evLines1 = [], evLines2 = [];
        (data.events || []).slice(-8).forEach(ev => {
            const x = toX(ev.ts, 0).toFixed(1);
            const col = ev.type === 'action' ? '#10B981' : (ev.type === 'gesture_window' ? '#38BDF8' : (ev.type === 'gesture_shutter' ? '#A78BFA' : '#F59E0B'));
            const iconTxt = ev.type === 'gesture_window' ? '🪟' : (ev.type === 'gesture_shutter' ? '🛡️' : '');
            evLines1.push(`<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH1}" stroke="${col}" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.72"><title>${ev.label}</title></line>${iconTxt ? `<text x="${x}" y="${padT + 9}" text-anchor="middle" font-size="9"><title>${ev.label}</title>${iconTxt}</text>` : ''}`);
            evLines2.push(`<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH2}" stroke="${col}" stroke-width="1.2" stroke-dasharray="2 3" opacity="0.72"><title>${ev.label}</title></line>`);
        });

        // Axe X partagé
        const labelIndices = [];
        if (data.period === '7d') {
            let lastLbl = null;
            data.points.forEach((p, idx) => { if (p.label !== lastLbl) { labelIndices.push(idx); lastLbl = p.label; } });
            while (labelIndices.length > 7) labelIndices.splice(1, 1);
        }
        if (labelIndices.length < 2) {
            labelIndices.length = 0;
            const cnt = Math.min(5, data.points.length);
            for (let i = 0; i < cnt; i++) labelIndices.push(Math.round((i / Math.max(1, cnt - 1)) * (data.points.length - 1)));
        }
        const xLabelsHtml = labelIndices.map((idx, pos) => {
            const p = data.points[idx];
            const x = toX(p.ts, idx).toFixed(1);
            const anchor = pos === 0 ? 'start' : (pos === labelIndices.length - 1 ? 'end' : 'middle');
            return `<text x="${x}" y="${H2 - 6}" text-anchor="${anchor}" fill="#CBD5E1" font-size="10" font-weight="700">${p.label}</text>`;
        }).join('');

        return `
            ${controlsHtml}
            <div class="rounded-xl bg-[#070D19] border border-slate-800 p-2.5 sm:p-3 flex flex-col gap-2">
                <div>
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1">
                        <strong class="text-slate-200">🌡️ Températures (°C)</strong>
                        <div class="flex flex-wrap items-center gap-3">
                            <span class="text-sky-300 font-bold">━ Air (${data.stats.avgAir}°C)</span>
                            <span class="text-amber-300 font-bold">━ Parois (${data.stats.avgWalls}°C)</span>
                            ${data.zoomMode === 'all' && data.stats.avgExt !== null ? `<span class="text-slate-400 font-semibold">╌ Ext. (${data.stats.avgExt}°C)</span>` : ''}
                        </div>
                    </div>
                    <svg viewBox="0 0 ${W} ${H1}" class="w-full h-auto block" role="img" aria-label="Courbe Températures Air, Parois et Extérieur">
                        ${grid1.join('')}${bandHtml}${evLines1.join('')}
                        ${extPts.length >= 2 ? `<polyline fill="none" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="5 4" points="${extPts.join(' ')}"/>` : ''}
                        ${wallPts.length >= 2 ? `<polyline fill="none" stroke="#F59E0B" stroke-width="2.1" points="${wallPts.join(' ')}"/>` : ''}
                        <polyline fill="none" stroke="#38BDF8" stroke-width="2.6" points="${airPts.join(' ')}"/>
                        ${dotTips1.join('')}
                    </svg>
                </div>
                <div class="pt-2 border-t border-slate-800/80">
                    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1">
                        <strong class="text-slate-200">💧 Quantité d'eau dans l'air (g/m³)</strong>
                        <div class="flex flex-wrap items-center gap-3">
                            <span class="text-emerald-300 font-bold">━ Air intérieur</span>
                            <span class="text-indigo-300 font-semibold">╌ Air extérieur</span>
                        </div>
                    </div>
                    <svg viewBox="0 0 ${W} ${H2}" class="w-full h-auto block" role="img" aria-label="Courbe Humidité Absolue Intérieure et Extérieure">
                        ${grid2.join('')}${evLines2.join('')}
                        ${ahExtPts.length >= 2 ? `<polyline fill="none" stroke="#818CF8" stroke-width="1.8" stroke-dasharray="5 4" points="${ahExtPts.join(' ')}"/>` : ''}
                        ${ahIntPts.length >= 2 ? `<polyline fill="none" stroke="#34D399" stroke-width="2.4" points="${ahIntPts.join(' ')}"/>` : ''}
                        ${xLabelsHtml}
                    </svg>
                    <p class="text-[10.5px] text-slate-400 m-0 mt-1">Quand la courbe extérieure est sous la courbe intérieure, ouvrir la fenêtre assèche naturellement la pièce.</p>
                </div>
            </div>`;
    }

    function renderHistoryChartHtml(periodOpt = null, roomFilterOpt = null, houseConfigOpt = null, zoomOpt = null) {
        return renderStackedChartsHtml(periodOpt, roomFilterOpt, houseConfigOpt, zoomOpt, { lockRoom: false });
    }

    function setChartPeriod(period, lockedRoomOpt = null) {
        const clean = (period === '7d') ? '7d' : (period === '6h' ? '6h' : '24h');
        localStorage.setItem(STORAGE_CHART_PERIOD, clean);
        if (lockedRoomOpt && typeof window !== 'undefined' && window.__SOLSTICE_ACTIVE_ROOM_DETAIL__) {
            openRoomDetail(lockedRoomOpt);
            return;
        }
        const el = document.getElementById('history-chart-container');
        if (el) el.innerHTML = renderStackedChartsHtml(clean, null, null, null, { lockRoom: false });
    }

    function setChartRoom(roomName) {
        const clean = roomName || 'all';
        localStorage.setItem(STORAGE_CHART_ROOM, clean);
        const el = document.getElementById('history-chart-container');
        if (el) el.innerHTML = renderStackedChartsHtml(null, clean, null, null, { lockRoom: false });
    }

    function setChartZoom(zoomMode, lockedRoomOpt = null) {
        const clean = (zoomMode === 'all') ? 'all' : 'indoor';
        localStorage.setItem(STORAGE_CHART_ZOOM, clean);
        if (lockedRoomOpt && typeof window !== 'undefined' && window.__SOLSTICE_ACTIVE_ROOM_DETAIL__) {
            openRoomDetail(lockedRoomOpt);
            return;
        }
        const el = document.getElementById('history-chart-container');
        if (el) el.innerHTML = renderStackedChartsHtml(null, null, null, clean, { lockRoom: false });
    }

    // ========================================================================
    // 4C. ÉCRAN 1 (HERO CARD 4 ÉTATS + GRILLE PIÈCES) & ÉCRAN 3 (FICHE PIÈCE)
    // ========================================================================
    function comfortLabelFromPmv(pmv) {
        if (pmv < -0.75) return 'Froid';
        if (pmv < -0.25) return 'Frais';
        if (pmv > 0.75) return 'Chaud';
        if (pmv > 0.30) return 'Doux / Tiède';
        return 'Confort';
    }

    function getRoomPrefs(roomName) {
        const map = safeJsonGet(STORAGE_ROOM_PREFS, {}) || {};
        const p = map[roomName] || {};
        let expertDist = 2;
        if (typeof p.windowDistanceM !== 'number') {
            const cfg = safeJsonGet('HOUSE_CONFIG', {}) || {};
            const zone = Object.values(cfg).find(z => z && typeof z === 'object' && z.name === roomName);
            if (zone && typeof zone.defaultWindowDistanceM === 'number' && !isNaN(zone.defaultWindowDistanceM)) {
                expertDist = zone.defaultWindowDistanceM;
            }
        }
        return {
            windowDistanceM: (typeof p.windowDistanceM === 'number') ? p.windowDistanceM : expertDist,
            cloPreset: (typeof p.cloPreset === 'number') ? p.cloPreset : 1.0,
            airFlow: p.airFlow === 'fan' ? 'fan' : 'calm'
        };
    }

    function setRoomPrefs(roomName, patch) {
        if (!roomName) return null;
        const map = safeJsonGet(STORAGE_ROOM_PREFS, {}) || {};
        map[roomName] = { ...getRoomPrefs(roomName), ...(patch || {}) };
        safeJsonSet(STORAGE_ROOM_PREFS, map);
        if (typeof window !== 'undefined' && window.__SOLSTICE_ACTIVE_ROOM_DETAIL__ === roomName) {
            openRoomDetail(roomName);
        }
        return map[roomName];
    }

    function snoozeHeroAction(actionKey, minutes = 45, nowMs = Date.now()) {
        if (!actionKey) return;
        const map = safeJsonGet(STORAGE_HERO_SNOOZE, {}) || {};
        map[actionKey] = nowMs + (minutes * 60000);
        safeJsonSet(STORAGE_HERO_SNOOZE, map);
        recordNotificationEngagement('later', { actionKey }, nowMs);
        if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
            window.showSolsticeToast(`⏰ Rappel reporté de ${minutes} min.`, 'info', 3000);
        }
        this.refreshIndex?.();
    }

    function isHeroActionSnoozed(actionKey, nowMs = Date.now()) {
        const map = safeJsonGet(STORAGE_HERO_SNOOZE, {}) || {};
        return (typeof map[actionKey] === 'number' && map[actionKey] > nowMs);
    }

    function validateHeroAction(actionKey, roomsCsv) {
        const rooms = String(roomsCsv || '').split('||').map(s => s.trim()).filter(Boolean);
        const now = Date.now();
        const cfg = safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const lifecycle = safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { lastDate: new Date(now).toISOString().slice(0, 10), recos: {} });
        const checked = safeJsonGet('SOLSTICE_CHECKED_RECOS', {}) || {};

        rooms.forEach(rName => {
            const zId = Object.keys(cfg).find(k => cfg[k]?.name === rName) || rName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
            const id = `${zId}_${actionKey}`;
            const item = {
                id,
                baseId: id,
                actionKey,
                zoneId: zId,
                zoneName: rName,
                status: 'completed',
                completedAt: now,
                appearedAt: lifecycle.recos?.[id]?.appearedAt || now,
                elapsedMin: Math.max(0, Math.round((now - (lifecycle.recos?.[id]?.appearedAt || now)) / 60000)),
                reactivityPercent: 100
            };
            lifecycle.recos[id] = item;
            checked[id] = true;
            registerActionBaseline(item, scan[rName] || {}, scan.__ENV__ || {});
            recordNotificationEngagement('done', { actionKey, zoneName: rName, elapsedMin: item.elapsedMin, reactivityPercent: 100 }, now);
            labelManualGestureForCalibration(actionKey, rName, { source: 'manual_hero', nowMs: now });
        });

        safeJsonSet('SOLSTICE_RECO_LIFECYCLE', lifecycle);
        safeJsonSet('SOLSTICE_CHECKED_RECOS', checked);
        if (typeof window !== 'undefined' && typeof window.showSolsticeToast === 'function') {
            window.showSolsticeToast(`✅ Geste validé (${rooms.join(', ')}) !`, 'success', 3500);
        }
        this.refreshIndex?.();
    }

    function estimateHeroActionImpact(actionKey, rooms, houseConfig, scanData, envData) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const roomList = Array.isArray(rooms) && rooms.length > 0 ? rooms : [];

        // 1. Priorité aux impacts déjà calculés par reco.js (cohérence stricte Accueil ↔ Actions)
        const lifecycle = safeJsonGet('SOLSTICE_RECO_LIFECYCLE', { recos: {} });
        const matched = Object.values(lifecycle?.recos || {}).filter(it =>
            it && it.status !== 'completed' && it.actionKey === actionKey &&
            it.unitImpact && typeof it.unitImpact.deltaPmv100 === 'number' &&
            (roomList.length === 0 || roomList.includes(it.zoneName))
        );
        if (matched.length > 0) {
            const avgPmv = matched.reduce((s, it) => s + (it.unitImpact.deltaPmv100 || 0), 0) / matched.length;
            const sumEur = matched.reduce((s, it) => s + (it.unitImpact.eur100 || 0), 0);
            return { deltaPmv: parseFloat(avgPmv.toFixed(2)), eur: parseFloat(sumEur.toFixed(2)), source: 'reco' };
        }

        // 2. Estimation physique directe par pièce (PMV Fanger + coût/économie énergie 2R2C)
        const tExt = (envData && typeof envData.t_ext === 'number') ? envData.t_ext : 12;
        const rhExt = (envData && typeof envData.rh_ext === 'number') ? envData.rh_ext : 65;
        const mainEnergy = cfg?.global?.mainEnergySource || 'elec_direct';
        const rawCostFallback = { elec_direct: 0.2516, pac_air_eau: 0.2516, pac_air_air: 0.2516, gaz_condens: 0.1180, gaz_basse_temp: 0.1180, gaz_classique: 0.1180, granules: 0.0890, fioul: 0.1350 };
        const effMap = eng.ENERGY_EFFICIENCIES || { elec_direct: 1.0, pac_air_eau: 3.2, pac_air_air: 3.0, gaz_condens: 0.95, gaz_basse_temp: 0.87, gaz_classique: 0.78, granules: 0.88, fioul: 0.85 };
        const getRawPrice = (t) => eng.getEnergyRawPricePerKwh ? eng.getEnergyRawPricePerKwh(t) : (rawCostFallback[t] ?? 0.2516);
        const getEta = (t) => eng.getGeneratorEfficiency ? eng.getGeneratorEfficiency(t) : (effMap[t] ?? 1.0);

        let pmvSum = 0;
        let pmvCnt = 0;
        let eurSum = 0;

        roomList.forEach(rName => {
            const zone = Object.values(cfg).find(z => z && z.name === rName) || { name: rName, area: 16, height: 2.5 };
            const rd = scan[rName];
            if (!rd || typeof rd.ta !== 'number') return;
            const rh = (typeof rd.rh === 'number') ? rd.rh : 50;
            const area = parseFloat(zone.area) || 16;
            const height = parseFloat(zone.height) || 2.5;
            const vol = area * height;
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(rName, rd.ta) : rd.ta;
            const tmr = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(zone, rd.ta, tStruct) : rd.ta;
            const vel = eng.calculateAirVelocity ? eng.calculateAirVelocity(zone, rName) : 0.1;
            const { met, totalClo } = eng.getBaseCloAndMet ? eng.getBaseCloAndMet(zone) : { met: 1.2, totalClo: 1.0 };
            const basePmv = eng.calculatePMV ? eng.calculatePMV(rd.ta, tmr, vel, rh, met, totalClo) : 0;

            let dPmv = 0.12;
            let dTop = 0.5;
            if (eng.evaluateSimulatedPMV) {
                const sim = eng.evaluateSimulatedPMV({ ta: rd.ta, tr: tmr, vel, rh, met, clo: totalClo, reactivityFactor: 1.0, zoneConfig: zone }, [actionKey], { t_ext: tExt, rh_ext: rhExt }, zone);
                dPmv = Math.max(0.05, Math.abs(Math.abs(basePmv) - Math.abs(sim.pmv)) || Math.abs(sim.pmv - basePmv));
                dTop = Math.max(0.35, Math.abs(((sim.simTa - rd.ta) + (sim.simTr - tmr)) * 0.5));
            }
            pmvSum += dPmv;
            pmvCnt++;

            const p2r2c = eng.calculateZone2R2CParams ? eng.calculateZone2R2CParams(zone) : null;
            const hTot = p2r2c ? ((p2r2c.hRapide || 10) + (p2r2c.hOpaque || 10)) : (area * 1.4);
            const cCoupled = (vol * 3.5) + ((p2r2c?.cMassWhPerK || area * 45) * 0.4);
            const occH = 3.0;
            const eType = zone.energySource || mainEnergy;
            const zRawPrice = getRawPrice(eType);
            const zEta = Math.max(0.5, getEta(eType));

            let kwh = 0;
            if (actionKey === 'heating_boost') {
                const wh = (cCoupled * dTop * 0.45) + (hTot * dTop * occH);
                kwh = -((wh / 1000) / zEta);
            } else if (actionKey === 'heating_trim' || actionKey === 'heating_setback_night' || actionKey === 'heating_inertia_cut') {
                kwh = ((hTot * Math.max(0.7, dTop) * occH) / 1000) / zEta;
            } else if (actionKey === 'shutter_close_night' || actionKey === 'thermal_curtain') {
                const winArea = Array.isArray(zone.windows) ? zone.windows.reduce((s, w) => s + (parseFloat(w?.area) || 1.5), 0) : 2.0;
                const dH = winArea * 0.9;
                kwh = ((dH * Math.max(3, rd.ta - tExt) * 9.0) / 1000) / zEta;
            } else if (actionKey === 'shutter_close' || actionKey === 'anticipate_sun' || actionKey === 'free_cooling' || actionKey === 'wall_precool') {
                kwh = ((hTot * Math.max(0.5, dTop) * 2.5) / 1000) / 3.0;
            } else if (actionKey === 'sun_heat' || actionKey === 'free_heating' || actionKey === 'wall_preheat') {
                kwh = ((hTot * Math.max(0.6, dTop) * 2.5) / 1000) / zEta;
            } else {
                const dT = Math.max(1.5, Math.abs(rd.ta - tExt));
                kwh = ((0.34 * Math.min(vol * 1.4, 80) * dT * 0.8) / 1000) / zEta;
            }
            eurSum += kwh * zRawPrice;
        });

        return {
            deltaPmv: pmvCnt > 0 ? parseFloat((pmvSum / pmvCnt).toFixed(2)) : 0,
            eur: parseFloat(eurSum.toFixed(2)),
            source: 'physics'
        };
    }

    function updateGlobalActionBadge(countOpt = null, houseConfigOpt = null, scanDataOpt = null, envDataOpt = null) {
        let count = null;
        if (typeof countOpt === 'number' && !isNaN(countOpt)) {
            count = Math.max(0, Math.round(countOpt));
            try { localStorage.setItem('SOLSTICE_LIVE_ACTIONS_COUNT', String(count)); } catch (e) {}
        } else {
            const cached = parseInt(localStorage.getItem('SOLSTICE_LIVE_ACTIONS_COUNT') || '0', 10);
            const cachedSig = localStorage.getItem('SOLSTICE_LIVE_ACTIONS_SCAN_SIG') || '';
            const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
            const scan = scanDataOpt || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
            const todayKey = new Date().toISOString().slice(0, 10);
            const roomSig = Object.entries(scan).filter(([k]) => !k.startsWith('__')).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}:${Math.round((v?.ta || 0) * 10)}:${Math.round(v?.rh || 0)}`).join('|');
            const curSig = `${todayKey}::${roomSig}`;
            if (cachedSig && cachedSig === curSig && !isNaN(cached)) {
                count = Math.max(0, cached);
            } else {
                const eng = getEngine();
                const env = envDataOpt || (scan.__ENV__ ? { t_ext: scan.__ENV__.outdoorTemp, rh_ext: scan.__ENV__.outdoorHumidity } : {});
                if (eng.getRoomActionNudge && Object.keys(cfg).length > 0 && Object.keys(scan).length > 0) {
                    let c = 0;
                    Object.entries(cfg).forEach(([zId, zone]) => {
                        if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
                        if (isOutdoorOrBuffer(zone.name, zone, false)) return;
                        const rd = scan[zone.name];
                        if (!rd || typeof rd.ta !== 'number') return;
                        const nudge = eng.getRoomActionNudge(zone.name, zone, rd, env);
                        if (nudge && nudge.actionKey && !['comfort', 'outdoor'].includes(nudge.actionKey) && nudge.badgeLabel !== 'Fait') c++;
                    });
                    count = c;
                    try { localStorage.setItem('SOLSTICE_LIVE_ACTIONS_COUNT', String(count)); } catch (e) {}
                } else {
                    count = isNaN(cached) ? 0 : Math.max(0, cached);
                }
            }
        }
        if (typeof document !== 'undefined') {
            const badge = document.getElementById('nav-action-badge');
            if (badge) {
                if (count > 0) {
                    badge.textContent = `🔔 ${count}`;
                    badge.classList.remove('hidden');
                } else {
                    badge.classList.add('hidden');
                }
            }
        }
        return count;
    }

    function buildTodayHeroState(metrics, envData, houseConfig, scanData, nowMs = Date.now()) {
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const env = envData || { t_ext: scan.__ENV__?.outdoorTemp ?? 12, rh_ext: scan.__ENV__?.outdoorHumidity ?? 65 };

        // 0. Aucune pièce habitable mesurée -> état explicite (jamais bloqué sur « Analyse en cours »)
        const measuredCount = Object.entries(cfg).filter(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return false;
            if (isOutdoorOrBuffer(zone.name, zone, false)) return false;
            const rd = scan[zone.name];
            return Boolean(rd && typeof rd.ta === 'number' && !isNaN(rd.ta));
        }).length;
        if (measuredCount === 0) {
            const cadence = detectTelemetryCadence(null, cfg);
            return {
                state: 'no_data',
                icon: '📡',
                headline: 'En attente des mesures de vos capteurs',
                detail: cadence.mode === 'auto'
                    ? 'Vos capteurs transmettront bientôt leur prochain relevé automatique, ou lancez une actualisation manuelle.'
                    : 'Aucune mesure récente en mémoire sur cet appareil : appuyez sur Super Scan pour lire vos capteurs.',
                telemetryMode: cadence.mode,
                actionKey: null,
                rooms: []
            };
        }

        // 1. P0 Critique
        const p0 = detectCriticalP0Alerts(cfg, scan, env, nowMs);
        if (p0.length > 0) {
            return {
                state: 'P0',
                icon: '🚨',
                headline: p0[0].title,
                detail: p0[0].body,
                actionKey: p0[0].kind,
                rooms: [p0[0].zoneName]
            };
        }

        // 2. P1 Action immédiate agrégée (hors mode Absence)
        if (getHouseMode() !== 'absence' && eng.getRoomActionNudge) {
            const recs = [];
            Object.entries(cfg).forEach(([zId, zone]) => {
                if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
                if (isOutdoorOrBuffer(zone.name, zone, false)) return;
                const rd = scan[zone.name];
                if (!rd || typeof rd.ta !== 'number') return;
                const nudge = eng.getRoomActionNudge(zone.name, zone, rd, env);
                if (nudge && nudge.actionKey && !['comfort', 'outdoor'].includes(nudge.actionKey) && nudge.badgeLabel !== 'Fait') {
                    recs.push({ actionKey: nudge.actionKey, zoneName: zone.name, title: nudge.badgeLabel, tooltip: nudge.tooltip, level: 1 });
                }
            });
            const agg = aggregateAlertCandidates(recs, cfg, scan, env, nowMs).filter(c => !isHeroActionSnoozed(c.actionKey, nowMs));
            if (agg.length > 0) {
                const top = agg[0];
                const labelMap = {
                    open_win_humidity: 'Aérer court pour assécher l\'air',
                    open_win_humidify: 'Aérer pour ré-humidifier légèrement',
                    free_cooling: 'Rafraîchir naturellement en ouvrant',
                    free_heating: 'Profiter de l\'air doux extérieur',
                    wall_precool: 'Rafraîchir les parois pour demain',
                    wall_preheat: 'Pré-charger la chaleur dans les parois',
                    shutter_close: 'Fermer les volets exposés au soleil',
                    shutter_close_night: 'Fermer volets / rideaux pour la nuit',
                    sun_heat: 'Ouvrir les volets pour capter le soleil',
                    shutter_reopen_shade: 'Rouvrir les volets à l\'ombre',
                    shutter_open_night: 'Ouvrir les volets pour la fraîcheur nocturne',
                    vmc_boost: 'Activer la VMC pour évacuer l\'humidité',
                    vmc_reduce: 'Réduire la VMC pour garder la chaleur',
                    heating_boost: 'Relancer légèrement le chauffage',
                    heating_trim: 'Baisser légèrement le chauffage'
                };
                const headline = labelMap[top.actionKey] || top.title || 'Un geste utile maintenant';
                const roomList = top.rooms || [];
                const impact = estimateHeroActionImpact(top.actionKey, roomList, cfg, scan, env);
                const detail = roomList.join(', ');
                return {
                    state: 'P1',
                    icon: '⚡',
                    headline,
                    detail,
                    impact,
                    actionKey: top.actionKey,
                    rooms: roomList
                };
            }
        }

        // 3. Veille sereine (les créneaux détaillés d'aération et de séchage sont affichés juste dessous dans le Briefing du jour)
        return {
            state: 'calm',
            icon: '😌',
            headline: 'Tout est équilibré',
            detail: 'Confort optimal dans vos pièces — retrouvez vos prochains créneaux dans le briefing du jour ci-dessous.',
            actionKey: null,
            rooms: []
        };
    }

    function renderTodayHeroCard(metrics, envData, houseConfig, scanData) {
        const el = document.getElementById('today-hero-card');
        if (!el) return;
        const hero = buildTodayHeroState(metrics, envData, houseConfig, scanData);
        const safeRooms = (hero.rooms || []).join('||').replace(/'/g, "\\'");

        if (hero.state === 'no_data') {
            el.style.display = 'flex';
            el.className = 'rounded-3xl bg-slate-900/90 border border-sky-500/40 p-5 shadow-md flex flex-col gap-3';
            el.innerHTML = `
                <div class="flex items-start gap-3">
                    <span class="text-3xl leading-none">${hero.icon}</span>
                    <div>
                        <span class="text-[10px] uppercase tracking-wider font-extrabold text-sky-300">Première lecture</span>
                        <h2 class="text-base sm:text-lg font-black text-white m-0 mt-0.5">${hero.headline}</h2>
                        <p class="text-xs sm:text-sm text-slate-300 m-0 mt-1">${hero.detail}</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" onclick="synchroniserTouteLaMaison?.(event)" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs border-0 cursor-pointer">⚡ Lancer le Super Scan</button>
                </div>`;
        } else if (hero.state === 'P0') {
            el.style.display = 'flex';
            el.className = 'rounded-3xl bg-rose-950/55 border-2 border-rose-500/65 p-5 shadow-lg flex flex-col gap-3';
            el.innerHTML = `
                <div class="flex items-start gap-3">
                    <span class="text-3xl leading-none">${hero.icon}</span>
                    <div>
                        <span class="text-[10px] uppercase tracking-wider font-extrabold text-rose-300">Priorité critique</span>
                        <h2 class="text-lg sm:text-xl font-black text-white m-0 mt-0.5">${hero.headline}</h2>
                        <p class="text-sm text-rose-100/90 m-0 mt-1">${hero.detail}</p>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2">
                    <a href="pieces.html" class="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-extrabold text-xs no-underline">Voir la pièce →</a>
                </div>`;
        } else if (hero.state === 'P1') {
            el.style.display = 'flex';
            const imp = hero.impact || { deltaPmv: 0, eur: 0 };
            const impPills = [];
            if (imp.deltaPmv > 0.01) {
                impPills.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-950/70 border border-sky-400/40 text-sky-200 text-xs font-extrabold">🎯 Confort : +${imp.deltaPmv.toFixed(2).replace('.', ',')} PMV</span>`);
            }
            if (imp.eur > 0.005) {
                impPills.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold">💶 Économie : ${imp.eur.toFixed(2).replace('.', ',')} €</span>`);
            } else if (imp.eur < -0.005) {
                impPills.push(`<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-950/70 border border-orange-400/45 text-orange-200 text-xs font-extrabold">⚡ Coût appoint : ${Math.abs(imp.eur).toFixed(2).replace('.', ',')} €</span>`);
            }
            el.className = 'rounded-3xl bg-gradient-to-br from-amber-950/60 to-slate-950 border-2 border-amber-500/55 p-5 shadow-lg flex flex-col gap-3';
            el.innerHTML = `
                <div class="flex items-start gap-3">
                    <span class="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-2xl shrink-0">${hero.icon}</span>
                    <div class="min-w-0">
                        <span class="text-[10px] uppercase tracking-wider font-extrabold text-amber-300">Le bon geste maintenant</span>
                        <h2 class="text-lg sm:text-xl font-black text-white m-0 mt-0.5">${hero.headline}</h2>
                        <p class="text-xs sm:text-sm text-amber-100/85 m-0 mt-1">📍 ${hero.detail}</p>
                        ${impPills.length > 0 ? `<div class="flex flex-wrap gap-2 mt-2">${impPills.join('')}</div>` : ''}
                    </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <button type="button" onclick="window.SolsticeInsights?.validateHeroAction('${hero.actionKey}', '${safeRooms}')" class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs border-0 cursor-pointer">✅ Fait</button>
                    <button type="button" onclick="window.SolsticeInsights?.snoozeHeroAction('${hero.actionKey}', 45)" class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs border border-slate-600 cursor-pointer">⏰ Plus tard</button>
                    <button type="button" onclick="window.SolsticeInsights?.recordNotificationEngagement('away', { actionKey: '${hero.actionKey}' }); window.SolsticeInsights?.toggleAbsenceMode(true);" class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold text-xs border border-slate-700 cursor-pointer">🧳 Pas à la maison</button>
                    <button type="button" onclick="window.SolsticeInsights?.recordNotificationEngagement('not_relevant', { actionKey: '${hero.actionKey}' }); window.SolsticeInsights?.snoozeHeroAction('${hero.actionKey}', 240);" class="ml-auto text-[11px] text-slate-400 hover:text-slate-200 underline bg-transparent border-0 cursor-pointer">Pas pertinent</button>
                </div>`;
        } else {
            // Aucune action prioritaire : masquer complètement pour ne pas contredire l'ambiance affichée au-dessus
            el.style.display = 'none';
            el.innerHTML = '';
        }
    }

    function renderTodayFeedbackStrip(houseConfig, scanData) {
        const el = document.getElementById('today-feedback-strip');
        if (!el) return;
        const proofs = safeJsonGet(STORAGE_PROOFS, []).filter(p => p && p.status === 'measured' && (Date.now() - (p.evaluatedAt || 0)) < 86400000).slice(-2).reverse();
        const timers = safeJsonGet('SOLSTICE_WINDOW_TIMERS', []).filter(t => t && t.endAt > Date.now());

        if (proofs.length === 0 && timers.length === 0) {
            el.style.display = 'none';
            el.innerHTML = '';
            return;
        }
        el.style.display = 'flex';
        el.className = 'rounded-3xl bg-slate-900/75 border border-emerald-500/35 p-4 flex flex-col gap-2';
        const cards = [];
        timers.slice(0, 1).forEach(t => {
            const leftMin = Math.max(1, Math.round((t.endAt - Date.now()) / 60000));
            cards.push(`<div class="rounded-2xl bg-sky-950/45 border border-sky-500/40 px-4 py-2.5 text-xs text-sky-200 flex items-center justify-between gap-2 w-full"><span>⏱️ <strong>${t.zoneName}</strong> : minuteur actif (${leftMin} min restantes)</span><a href="reco.html" class="text-sky-300 font-bold underline">Suivre →</a></div>`);
        });
        proofs.forEach(p => {
            cards.push(`<div class="rounded-2xl bg-emerald-950/35 border border-emerald-500/35 px-4 py-2.5 text-xs text-emerald-200 w-full">✅ <strong>${p.zoneName}</strong> : <strong>${p.beforeTa}°C → ${p.afterTa}°C</strong> · <strong>${p.beforeRh}% → ${p.afterRh}%</strong></div>`);
        });
        el.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] uppercase tracking-wider font-extrabold text-emerald-300">📊 Suivi &amp; mesures après vos gestes</span>
                <span class="text-[10.5px] text-slate-400">Vérifié par vos capteurs</span>
            </div>
            <div class="flex flex-col gap-2">${cards.join('')}</div>`;
    }

    function renderTodayAIAnomalies() {
        const el = document.getElementById('today-ai-anomaly-section');
        if (!el) return [];
        const pendingAnom = getAIAnomalies('pending');
        if (pendingAnom.length === 0) {
            el.style.display = 'none';
            el.innerHTML = '';
            return [];
        }
        el.style.display = 'flex';
        el.className = 'flex flex-col gap-2.5';
        el.innerHTML = pendingAnom.map(a => {
            const dStr = a.ts ? new Date(a.ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
            const aid = String(a.id).replace(/'/g, "\\'");
            return `
                <div class="rounded-3xl bg-gradient-to-br from-indigo-950/65 via-slate-900/95 to-amber-950/35 border-2 border-indigo-400/45 p-4 sm:p-5 shadow-lg flex flex-col gap-3">
                    <div class="flex items-start gap-3">
                        <span class="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-2xl shrink-0">🧠</span>
                        <div class="min-w-0">
                            <span class="text-[10px] uppercase tracking-wider font-extrabold text-indigo-300">Apprentissage de votre maison</span>
                            <h3 class="text-base font-black text-white m-0 mt-0.5">${a.roomName} ${dStr ? `<span class="text-xs font-semibold text-slate-400">(${dStr})</span>` : ''}</h3>
                            <p class="text-xs sm:text-sm text-indigo-100/90 m-0 mt-1 leading-relaxed">${a.message || 'Variation inhabituelle détectée : une action explique-t-elle cet écart ?'}</p>
                        </div>
                    </div>
                    <div class="text-[11px] font-bold text-slate-300">Que s'est-il passé ? Votre réponse aide SOLSTICE à mieux connaître votre logement :</div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','window_open')" class="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-xs font-bold cursor-pointer">🪟 Fenêtre / Porte</button>
                        <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','guests')" class="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-xs font-bold cursor-pointer">👥 Invités</button>
                        <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','cooking')" class="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-xs font-bold cursor-pointer">🍳 Cuisson / Douche</button>
                        <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','other')" class="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 text-xs font-bold cursor-pointer">🔥 Autre action</button>
                        <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','real_envelope')" class="px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-0 text-xs font-extrabold cursor-pointer">🧱 Rien de spécial → Ajuster le modèle</button>
                    </div>
                </div>`;
        }).join('');
        return pendingAnom;
    }

    function renderTodayOnboardingCard() {
        const el = document.getElementById('today-onboarding-card');
        if (!el) return false;
        const done = localStorage.getItem(STORAGE_ONBOARDING_DONE) === '1';
        if (done || isDemoMode()) {
            el.style.display = 'none';
            el.innerHTML = '';
            return false;
        }
        el.style.display = 'flex';
        el.className = 'rounded-2xl bg-sky-950/40 border border-sky-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs';
        el.innerHTML = `
            <div class="flex items-center gap-2.5 min-w-0">
                <span class="text-xl shrink-0">🎓</span>
                <div class="min-w-0">
                    <strong class="text-white font-extrabold block">Guide rapide (4 étapes)</strong>
                    <span class="text-sky-200/85">Prenez en main vos capteurs et réglez vos alertes en 1 minute.</span>
                </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="window.SolsticeInsights?.openOnboardingGuide?.(true)" class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[11px] border-0 cursor-pointer">🚀 Commencer</button>
                <button type="button" onclick="window.SolsticeInsights?.completeOnboardingGuide?.()" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-[11px] border border-slate-700 cursor-pointer">Plus tard</button>
            </div>`;
        return true;
    }

    function renderTodayConciseSummary(metrics, envData) {
        const el = document.getElementById('today-concise-summary');
        if (!el) return '';
        if (!metrics || typeof metrics.avgTemp !== 'number' || isNaN(metrics.avgTemp)) {
            el.style.display = 'none';
            el.textContent = '';
            return '';
        }
        const tExt = (envData && typeof envData.t_ext === 'number') ? envData.t_ext : 12;
        const rhExt = (envData && typeof envData.rh_ext === 'number') ? envData.rh_ext : 65;
        const ahExt = calcAH(tExt, rhExt);
        const rhInt = Math.round(metrics.avgRH ?? 50);
        const ahInt = (typeof metrics.avgAH === 'number' && !isNaN(metrics.avgAH)) ? metrics.avgAH : calcAH(metrics.avgTemp, rhInt);
        const deltaAh = ahInt - ahExt;
        const pmv = metrics.avgPMV || 0;
        const pmvNatural = pmv < -0.75 ? 'frais vif' : (pmv < -0.25 ? 'un peu frais' : (pmv > 0.75 ? 'bien chaud' : (pmv > 0.30 ? 'doux / tiède' : 'très agréable')));
        const badgeCls = Math.abs(pmv) <= 0.30
            ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
            : (pmv < -0.25 ? 'bg-sky-500/20 border-sky-400/45 text-sky-200' : 'bg-amber-500/20 border-amber-400/45 text-amber-200');
        const moodIco = Math.abs(pmv) <= 0.30 ? '😊' : (pmv < -0.25 ? '🧥' : '☀️');
        const fluxWall = (typeof metrics.totalFluxWallKw === 'number') ? metrics.totalFluxWallKw : 0;
        const tAir = metrics.avgTemp.toFixed(1).replace('.', ',');
        const tWall = Number(metrics.avgTStruct ?? metrics.avgTemp).toFixed(1).replace('.', ',');

        let part1 = `L'air intérieur et vos parois sont parfaitement accordés : une ambiance douce et stable chez vous.`;
        if (fluxWall > 0.08) part1 = `Bonne nouvelle : vos parois encore tièdes diffusent doucement leur chaleur et soutiennent le confort naturel.`;
        else if (fluxWall < -0.08) part1 = `Vos parois un peu plus fraîches tempèrent agréablement le ressenti : votre maison garde sa fraîcheur.`;

        let part2 = `L'air intérieur est sain et équilibré.`;
        if (rhInt > 58 && deltaAh >= 0.5) part2 = `L'air est un peu chargé en humidité : une courte aération suffira à le rendre plus léger.`;
        else if (rhInt >= 58 && deltaAh < 0.2) part2 = `Dehors est aussi humide que dedans : garder fermé préserve votre confort.`;
        else if (rhInt < 35) part2 = `L'air est assez sec : évitez d'aérer trop longtemps pour garder une atmosphère agréable.`;

        el.className = 'rounded-3xl bg-gradient-to-br from-slate-900/95 via-slate-900/85 to-indigo-950/45 border border-slate-700/80 p-4 sm:p-5 shadow-md flex flex-col gap-3 m-0';
        el.innerHTML = `
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                    <span class="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-lg">${moodIco}</span>
                    <div>
                        <span class="text-[10px] uppercase tracking-wider font-extrabold text-amber-300 block">L'ambiance de votre maison</span>
                        <strong class="text-sm font-black text-white">Équilibre air &amp; parois en direct</strong>
                    </div>
                </div>
                <span class="px-3 py-1 rounded-full border text-xs font-extrabold ${badgeCls}">${pmvNatural}</span>
            </div>
            <div class="flex flex-wrap gap-2 text-xs">
                <span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-slate-800 text-sky-200 font-bold">🌬️ Air : ${tAir} °C</span>
                <span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-slate-800 text-amber-200 font-bold">🧱 Parois : ${tWall} °C</span>
                <span class="px-2.5 py-1 rounded-xl bg-slate-950/80 border border-slate-800 text-emerald-200 font-bold">💧 Humidité : ${rhInt} %</span>
            </div>
            <p class="text-xs sm:text-[13px] text-slate-200 leading-relaxed m-0">${part1} ${part2}</p>`;
        el.style.display = 'flex';
        return `${part1} ${part2}`;
    }

    function renderTodayBriefingStrip(houseConfig, scanData, envData) {
        const el = document.getElementById('today-briefing-strip');
        if (!el) return null;
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const tl = buildTimeline48h(cfg, scan, envData);
        const ventList = Array.isArray(tl.bestVentSlots) && tl.bestVentSlots.length > 0 ? tl.bestVentSlots : (tl.bestVentSlot ? [tl.bestVentSlot] : []);
        const dryGood = Boolean(tl.bestDryingSlot && tl.bestDryingSlot.isWorthwhile);

        const ventRowsHtml = ventList.length > 0
            ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${ventList.map(v => `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs font-extrabold text-white">${v.hourLabel} <span class="text-[10.5px] font-semibold text-sky-200">${v.temp.toFixed(0)}°C · ${v.rh}%</span></span>`).join('')}</div>
               <span class="text-[11px] text-slate-300 block mt-1">L'air extérieur y sera réellement plus sec que votre maison.</span>`
            : `<span class="text-xs text-slate-300 block mt-1">L'air extérieur reste au moins aussi humide que chez vous sur les prochaines heures : aérez court si besoin.</span>`;

        const dryBlockHtml = dryGood
            ? `
                <div class="rounded-2xl bg-gradient-to-br from-emerald-950/60 to-slate-950 border border-emerald-400/40 p-3.5 flex items-start gap-3">
                    <span class="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-xl shrink-0">👕</span>
                    <div class="min-w-0 flex-1">
                        <span class="text-[10.5px] uppercase tracking-wider font-extrabold text-emerald-300 block">Séchage du linge dehors</span>
                        <div class="flex flex-wrap items-baseline gap-2 mt-1">
                            <strong class="text-base font-black text-white">${tl.bestDryingSlot.hourLabel}</strong>
                            <span class="text-xs font-bold text-emerald-200">Durée de séchage : ${tl.bestDryingSlot.durationFormatted || (tl.bestDryingSlot.estHours + 'h')}</span>
                        </div>
                        <span class="text-[11px] text-slate-300 block mt-0.5">En journée uniquement · efficacité ${tl.bestDryingSlot.scorePercent}% à l'air libre !</span>
                    </div>
                </div>`
            : '';

        el.style.display = 'flex';
        el.className = 'rounded-3xl bg-slate-900/75 border border-slate-700/80 p-4 flex flex-col gap-3 shadow-md';
        el.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <span class="text-xs uppercase tracking-wider font-extrabold text-sky-300">📋 Briefing du jour</span>
            </div>
            <div class="grid ${dryGood ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-2.5">
                <div class="rounded-2xl bg-gradient-to-br from-sky-950/60 to-slate-950 border border-sky-400/40 p-3.5 flex items-start gap-3">
                    <span class="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-xl shrink-0">🪟</span>
                    <div class="min-w-0 flex-1">
                        <span class="text-[10.5px] uppercase tracking-wider font-extrabold text-sky-300 block">Meilleurs créneaux pour aérer les pièces</span>
                        ${ventRowsHtml}
                    </div>
                </div>
                ${dryBlockHtml}
            </div>`;
        return tl;
    }

    function renderTodayHealthAlerts(houseConfig, scanData, envData) {
        const el = document.getElementById('today-health-alerts');
        if (!el) return [];
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const tExt = (eng.getEffectiveOutdoorAir ? eng.getEffectiveOutdoorAir().tAir : ((envData && typeof envData.t_ext === 'number') ? envData.t_ext : (scan.__ENV__?.outdoorTemp ?? 12)));

        const alerts = [];
        Object.entries(cfg).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
            if (eng.isOutdoorZone && eng.isOutdoorZone(zone.name, zone)) return;
            const rd = scan[zone.name];
            if (!rd || typeof rd.ta !== 'number') return;
            const rh = (typeof rd.rh === 'number') ? Math.round(rd.rh) : 50;
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(zone.name, rd.ta) : rd.ta;
            const cond = calculateCondensationRisk(zone, rd.ta, rh, tExt, tStruct);
            if (cond.status === 'moisissure' || cond.status === 'condensation') {
                alerts.push({
                    kind: cond.status,
                    room: zone.name,
                    severity: cond.status === 'moisissure' ? 'high' : 'warn',
                    title: cond.status === 'moisissure' ? 'Risque de moisissure détecté' : 'Condensation sur paroi froide',
                    text: `<strong>${zone.name}</strong> · mur estimé à ~${cond.minSurfTemp} °C (${cond.rhSurfacePct} % d'humidité sur la surface). Une courte aération protège vos murs.`
                });
            } else if (!isOutdoorOrBuffer(zone.name, zone, false) && rh > 70) {
                alerts.push({
                    kind: 'high_rh',
                    room: zone.name,
                    severity: 'warn',
                    title: 'Air très humide',
                    text: `<strong>${zone.name}</strong> atteint ${rh} % d'humidité : pensez à renouveler l'air brièvement.`
                });
            } else if (!isOutdoorOrBuffer(zone.name, zone, false) && rh < 32) {
                alerts.push({
                    kind: 'low_rh',
                    room: zone.name,
                    severity: 'info',
                    title: 'Air très sec',
                    text: `<strong>${zone.name}</strong> est descendue à ${rh} % d'humidité : évitez d'aérer longuement.`
                });
            }
        });
        if (tExt <= 1.0) {
            alerts.push({
                kind: 'frost',
                room: null,
                severity: 'info',
                title: 'Alerte gel / givre dehors',
                text: `Il fait ${tExt.toFixed(1)} °C dehors : protégez les points d'eau et limitez les aérations à 3–5 min.`
            });
        }

        if (alerts.length === 0) {
            el.style.display = 'none';
            el.innerHTML = '';
            return alerts;
        }
        el.style.display = 'flex';
        el.className = 'flex flex-col gap-2.5';
        el.innerHTML = alerts.map(a => {
            const cls = a.severity === 'high'
                ? 'from-rose-950/65 to-slate-950 border-rose-500/55 text-rose-100'
                : (a.severity === 'warn' ? 'from-amber-950/55 to-slate-950 border-amber-500/50 text-amber-100' : 'from-sky-950/50 to-slate-950 border-sky-400/45 text-sky-100');
            const icoBox = a.severity === 'high' ? 'bg-rose-500/20 border-rose-400/45' : (a.severity === 'warn' ? 'bg-amber-500/20 border-amber-400/45' : 'bg-sky-500/20 border-sky-400/45');
            const tagCol = a.severity === 'high' ? 'text-rose-300' : (a.severity === 'warn' ? 'text-amber-300' : 'text-sky-300');
            const btnCls = a.severity === 'high' ? 'bg-rose-500 hover:bg-rose-400 text-slate-950' : (a.severity === 'warn' ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-sky-500 hover:bg-sky-400 text-slate-950');
            const ico = a.kind === 'moisissure' ? '🍄' : (a.kind === 'condensation' ? '💧' : (a.kind === 'frost' ? '❄️' : '💨'));
            const link = a.room ? `<a href="pieces.html?room=${encodeURIComponent(a.room)}" class="px-3.5 py-1.5 rounded-full ${btnCls} font-extrabold text-xs no-underline whitespace-nowrap shrink-0">Voir la pièce →</a>` : '';
            return `
                <div class="rounded-3xl bg-gradient-to-br ${cls} border p-4 shadow-md flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-start gap-3 flex-1 min-w-[200px]">
                        <span class="w-11 h-11 rounded-2xl border ${icoBox} flex items-center justify-center text-2xl shrink-0">${ico}</span>
                        <div class="min-w-0">
                            <span class="text-[10px] uppercase tracking-wider font-extrabold ${tagCol} block">Vigilance maison</span>
                            <h3 class="text-sm sm:text-base font-black text-white m-0 mt-0.5">${a.title}</h3>
                            <p class="text-xs opacity-90 m-0 mt-0.5 leading-relaxed">${a.text}</p>
                        </div>
                    </div>
                    ${link}
                </div>`;
        }).join('');
        return alerts;
    }

    function renderTodayBedtimeSleep(houseConfig, scanData, envData, nowMs = Date.now()) {
        const el = document.getElementById('today-bedtime-sleep');
        if (!el) return [];
        const h = new Date(nowMs).getHours();
        if (h < 19 && h >= 2) {
            el.style.display = 'none';
            el.innerHTML = '';
            return [];
        }
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const tExt = (eng.getEffectiveOutdoorAir ? eng.getEffectiveOutdoorAir().tAir : ((envData && typeof envData.t_ext === 'number') ? envData.t_ext : (scan.__ENV__?.outdoorTemp ?? 12)));
        const rhExt = (envData && typeof envData.rh_ext === 'number') ? envData.rh_ext : (scan.__ENV__?.outdoorHumidity ?? 65);

        const beds = [];
        Object.entries(cfg).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
            const isBed = (Array.isArray(zone.usages) && zone.usages.includes('bedroom')) || zone.name.toLowerCase().includes('chambre');
            if (!isBed) return;
            const rd = scan[zone.name];
            if (!rd || typeof rd.ta !== 'number') return;
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(zone.name, rd.ta) : rd.ta;
            const tmr = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(zone, rd.ta, tStruct) : rd.ta;
            const sleep = calculateSleepComfort(zone, rd.ta, rd.rh ?? 50, tmr, tExt - 3, { tStruct, tExtNow: tExt, rhExtNow: rhExt });
            beds.push({ name: zone.name, score: sleep.score, label: sleep.verdict, color: sleep.color, t04: sleep.proj04h ?? rd.ta });
        });
        if (beds.length === 0) {
            el.style.display = 'none';
            el.innerHTML = '';
            return beds;
        }
        el.style.display = 'flex';
        el.className = 'rounded-2xl bg-indigo-950/35 border border-indigo-500/35 px-4 py-3 flex-col gap-2';
        const pills = beds.map(b => `<a href="pieces.html?room=${encodeURIComponent(b.name)}" class="no-underline rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-indigo-400/30 px-3 py-1.5 text-xs flex items-center gap-2 text-slate-100">
            <span class="font-bold">${b.name}</span>
            <strong style="color:${b.color || '#A5B4FC'}">${b.score}/100</strong>
            <span class="text-[10.5px] text-slate-400">~${Number(b.t04).toFixed(1)}°C à 04h</span>
        </a>`).join('');
        el.innerHTML = `<div class="text-xs font-extrabold text-indigo-200">🌙 Sommeil ce soir (chambres · projection 04h)</div><div class="flex flex-wrap gap-2">${pills}</div>`;
        return beds;
    }

    function renderTodayHighlights(metrics, envData, houseConfig, scanData) {
        const el = document.getElementById('today-highlights-grid');
        if (!el) return;
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const tExt = envData?.t_ext ?? scan.__ENV__?.outdoorTemp ?? 12;

        const buildCard = (snap, kind) => {
            if (!snap) return '';
            const zone = Object.values(cfg).find(z => z && z.name === snap.name) || {};
            const rd = scan[snap.name] || { ta: snap.ta, rh: snap.rh };
            const rh = (typeof rd.rh === 'number') ? Math.round(rd.rh) : Math.round(snap.rh ?? 50);
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(snap.name, rd.ta) : rd.ta;
            const tmr = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(zone, rd.ta, tStruct) : rd.ta;
            const tOp = parseFloat(((rd.ta + tmr) * 0.5).toFixed(1));
            const pmv = (typeof snap.pmv === 'number') ? snap.pmv : 0;
            const cLabel = comfortLabelFromPmv(pmv);
            const cond = calculateCondensationRisk(zone, rd.ta, rh, tExt, tStruct);
            const isTop = (kind === 'best');
            const borderCls = isTop ? 'border-emerald-500/40 hover:border-emerald-400/70' : 'border-amber-500/45 hover:border-amber-400/75';
            const badgeCls = isTop ? 'text-emerald-300 bg-emerald-950/60 border-emerald-500/35' : 'text-amber-300 bg-amber-950/60 border-amber-500/35';
            const headerTxt = isTop ? '🏆 Top confort' : '⚠️ Vigilance';
            const warnDot = (cond.status !== 'sain') ? `<span title="${cond.label}">💧</span>` : '';
            const urlRoom = encodeURIComponent(snap.name);
            return `
                <a href="pieces.html?room=${urlRoom}" class="no-underline rounded-2xl bg-slate-900/80 hover:bg-slate-800/90 border ${borderCls} p-4 flex flex-col justify-between gap-2 transition">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[10.5px] font-extrabold uppercase tracking-wider ${isTop ? 'text-emerald-300' : 'text-amber-300'}">${headerTxt}</span>
                        <span class="text-xs">${warnDot}</span>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-sm font-black text-white truncate">${snap.name}</span>
                        <strong class="text-2xl font-black text-white shrink-0">${tOp.toFixed(1)}<span class="text-xs font-semibold text-slate-400">°C</span></strong>
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span class="px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeCls}">${cLabel}</span>
                        <span>${rh} % hum.</span>
                    </div>
                </a>`;
        };

        let best = metrics?.bestComfortRoom || null;
        let worst = metrics?.worstComfortRoom || null;
        if (best && worst && best.name === worst.name) worst = null;

        const html = [buildCard(best, 'best'), buildCard(worst, 'worst')].filter(Boolean).join('');
        el.innerHTML = html || `<div class="col-span-full rounded-2xl bg-slate-900/60 border border-slate-800 p-4 text-center text-xs text-slate-400">En attente des mesures de vos pièces.</div>`;
    }

    function renderTodayRoomsGrid(metrics, envData, houseConfig, scanData) {
        const el = document.getElementById('today-rooms-grid');
        if (!el) return;
        const cfg = houseConfig || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanData || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const tExt = envData?.t_ext ?? scan.__ENV__?.outdoorTemp ?? 12;

        const cards = [];
        Object.entries(cfg).forEach(([zId, zone]) => {
            if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
            if (isOutdoorOrBuffer(zone.name, zone, false)) return;
            const rd = scan[zone.name];
            if (!rd || typeof rd.ta !== 'number') return;
            const rh = (typeof rd.rh === 'number') ? Math.round(rd.rh) : 50;
            const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(zone.name, rd.ta) : rd.ta;
            const tmr = eng.calculateMeanRadiantTemp ? eng.calculateMeanRadiantTemp(zone, rd.ta, tStruct) : rd.ta;
            const tOp = parseFloat(((rd.ta + tmr) * 0.5).toFixed(1));
            const vel = eng.calculateAirVelocity ? eng.calculateAirVelocity(zone, zone.name) : 0.1;
            const { met, totalClo } = eng.getBaseCloAndMet ? eng.getBaseCloAndMet(zone) : { met: 1.2, totalClo: 1.0 };
            const pmv = eng.calculatePMV ? eng.calculatePMV(rd.ta, tmr, vel, rh, met, totalClo) : 0;
            const cLabel = comfortLabelFromPmv(pmv);
            const cond = calculateCondensationRisk(zone, rd.ta, rh, tExt, tStruct);
            const isBed = (Array.isArray(zone.usages) && zone.usages.includes('bedroom')) || zone.name.toLowerCase().includes('chambre');
            const badgeColor = cLabel === 'Confort' ? 'text-emerald-300 bg-emerald-950/60 border-emerald-500/35' : ((cLabel === 'Froid' || cLabel === 'Frais') ? 'text-sky-300 bg-sky-950/60 border-sky-500/35' : 'text-amber-300 bg-amber-950/60 border-amber-500/35');
            const alertDot = (cond.status !== 'sain') ? `<span title="${cond.label}">💧</span>` : (isBed ? `<span title="Chambre">🌙</span>` : '');
            const urlRoom = encodeURIComponent(zone.name);

            cards.push(`
                <a href="pieces.html?room=${urlRoom}" class="no-underline rounded-2xl bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-sky-500/45 p-3.5 flex flex-col justify-between gap-2 transition">
                    <div class="flex items-center justify-between gap-1">
                        <span class="text-xs font-extrabold text-slate-200 truncate">${zone.name}</span>
                        <span class="text-xs">${alertDot}</span>
                    </div>
                    <div class="flex items-baseline justify-between gap-2">
                        <strong class="text-2xl font-black text-white">${tOp.toFixed(1)}<span class="text-xs font-semibold text-slate-400">°C</span></strong>
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeColor}">${cLabel}</span>
                    </div>
                    <div class="text-[10.5px] text-slate-400 flex justify-between">
                        <span>Ressenti global</span>
                        <span>${rh}% hum.</span>
                    </div>
                </a>`);
        });

        el.innerHTML = cards.length > 0
            ? cards.join('')
            : `<div class="col-span-full rounded-2xl bg-slate-900/60 border border-slate-800 p-4 text-center text-xs text-slate-400">Aucune pièce active détectée. Vérifiez vos capteurs dans la configuration.</div>`;
    }

    function renderRoomDetailHtml(roomName, houseConfigOpt = null, scanDataOpt = null, envDataOpt = null) {
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanDataOpt || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const eng = getEngine();
        const zoneEntry = Object.entries(cfg).find(([k, z]) => k !== 'global' && z && z.name === roomName);
        const zoneId = zoneEntry ? zoneEntry[0] : '';
        const zone = zoneEntry ? zoneEntry[1] : { name: roomName, area: 16, height: 2.5 };
        const rd = scan[roomName] || { ta: 20, rh: 50 };
        const tExt = eng.getEffectiveOutdoorAir
            ? eng.getEffectiveOutdoorAir().tAir
            : (envDataOpt?.t_ext ?? scan.__ENV__?.outdoorTemp ?? 12);
        const rhExt = eng.getEffectiveOutdoorAir
            ? eng.getEffectiveOutdoorAir().rhAir
            : (envDataOpt?.rh_ext ?? scan.__ENV__?.outdoorHumidity ?? 65);

        const prefs = getRoomPrefs(roomName);
        const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(roomName, rd.ta) : rd.ta;
        const envCtx = { t_ext: tExt, rh_ext: rhExt };
        const tmr = eng.calculateMeanRadiantTemp
            ? eng.calculateMeanRadiantTemp(zone, rd.ta, tStruct, { windowDistanceM: prefs.windowDistanceM, includeSolarCal: true, envData: envCtx })
            : rd.ta;
        const tOp = parseFloat(((rd.ta + tmr) * 0.5).toFixed(1));
        const vel = prefs.airFlow === 'fan' ? 0.45 : (eng.calculateAirVelocity ? eng.calculateAirVelocity(zone, roomName) : 0.1);
        const { met } = eng.getBaseCloAndMet ? eng.getBaseCloAndMet(zone) : { met: 1.2 };
        const pmv = eng.calculatePMV ? eng.calculatePMV(rd.ta, tmr, vel, rd.rh ?? 50, met, prefs.cloPreset) : 0;
        const cLabel = comfortLabelFromPmv(pmv);
        const barPct = Math.round(clampNum(((pmv + 1.5) / 3.0) * 100, 4, 96));

        const ahInt = calcAH(rd.ta, rd.rh ?? 50);
        const ahExt = calcAH(tExt, rhExt);
        const dryingMsg = ahExt + 0.5 < ahInt
            ? 'Air extérieur plus sec : aérer assèche cette pièce.'
            : (ahExt > ahInt + 0.5 ? 'Air extérieur plus humide : évitez d\'ouvrir longuement.' : 'Humidité proche entre intérieur et extérieur.');

        const cond = calculateCondensationRisk(zone, rd.ta, rd.rh ?? 50, tExt, tStruct);
        const hasWin = Array.isArray(zone.windows) && zone.windows.length > 0;
        const asym = eng.calculateRadiativeAsymmetry
            ? eng.calculateRadiativeAsymmetry(zone, rd.ta, tExt, prefs.windowDistanceM, { envData: envCtx })
            : { hasAlert: Boolean(hasWin && prefs.windowDistanceM <= 1.5 && cond.tSurfGlass !== null && Math.abs(rd.ta - cond.tSurfGlass) >= 10), kind: 'cold_window', deltaT: cond.tSurfGlass !== null ? Math.abs(rd.ta - cond.tSurfGlass) : 0, tSurfWin: cond.tSurfGlass, fViewTotal: 0, solarCalDeltaTmr: 0 };
        const asymHtml = asym.hasAlert
            ? (asym.kind === 'hot_window'
                ? `<div class="rounded-xl bg-amber-950/50 border border-amber-400/45 px-3.5 py-2 text-xs text-amber-100">☀️ <strong>Vitrage chaud au soleil à proximité</strong> : surface ~${asym.tSurfWin} °C (+${asym.deltaT} °C vs air) à ${prefs.windowDistanceM} m. Fermer un volet/store ou s'éloigner soulage immédiatement le ressenti.</div>`
                : `<div class="rounded-xl bg-sky-950/50 border border-sky-400/45 px-3.5 py-2 text-xs text-sky-100">❄️ <strong>Paroi vitrée froide à proximité</strong> : surface vitrage ~${asym.tSurfWin} °C (−${asym.deltaT} °C vs air) à ${prefs.windowDistanceM} m. Fermer un rideau épais ou s'éloigner améliore vite le ressenti.</div>`)
            : '';

        const hasActiveCooling = Boolean(zone?.equipment?.coolingSystem && zone.equipment.coolingSystem !== 'none');
        const adaptive = eng.calculateAdaptiveComfortEN16798
            ? eng.calculateAdaptiveComfortEN16798(tOp, tExt, { hasActiveCooling, airVelocity: vel })
            : { applicable: false, tRm: tExt, tOptimal: 24, category: 'Hors plage', statusLabel: '' };
        const adaptivePillHtml = (adaptive.applicable && !hasActiveCooling && (tOp >= 23.5 || adaptive.tRm >= 15))
            ? `<div class="rounded-xl bg-emerald-950/40 border border-emerald-500/35 px-3.5 py-2 text-xs text-emerald-100">🌿 <strong>Confort d'été :</strong> ${adaptive.friendlyLabel || adaptive.statusLabel} (idéal autour de ${adaptive.tOptimal} °C${adaptive.fanOffsetC > 0 ? `, bonus ventilateur +${adaptive.fanOffsetC} °C` : ''}).</div>`
            : '';
        const tmrPillTxt = (asym.solarCalDeltaTmr >= 0.3)
            ? `🧱 Parois + Soleil : ${tmr.toFixed(1)} °C (+${asym.solarCalDeltaTmr.toFixed(1)}°)`
            : `🧱 Parois : ${tmr.toFixed(1)} °C`;

        const safeRoomJs = String(roomName).replace(/'/g, "\\'");
        const pill = (active, label, jsCall) => `<button type="button" onclick="${jsCall}" class="px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer border ${active ? 'bg-sky-500 text-slate-950 border-sky-400' : 'bg-slate-950 text-slate-200 border-slate-700 hover:bg-slate-800'}">${label}</button>`;
        const learned = getLearnedRoomFactors(roomName);
        const prof = calculateRoomThermalProfile(zone, rd.ta, tExt);
        const isBufferRoom = isOutdoorOrBuffer(roomName, zone, false);
        const isExpAcc = isExpertAccount();
        const energyBal = eng.calculateDailyThermalBalance ? eng.calculateDailyThermalBalance(zone, rd.ta, tStruct) : null;
        const balTxt = energyBal ? `${energyBal.bilanNetkWh >= 0 ? '+' : ''}${energyBal.bilanNetkWh.toFixed(2)} kWh/j` : '--';
        const batTxt = (typeof rd.battery === 'number') ? `Batterie ${rd.battery}%` : 'Batterie non renseignée';
        const sensorAgeMin = (typeof rd.lastSeenTs === 'number' && !isNaN(rd.lastSeenTs)) ? Math.max(0, Math.round((Date.now() - rd.lastSeenTs) / 60000)) : null;
        const sensorFreshTxt = sensorAgeMin === null ? 'Mesure en mémoire' : (sensorAgeMin <= 60 ? `À jour (il y a ${sensorAgeMin} min)` : `Il y a ${Math.round(sensorAgeMin / 60)}h`);
        const pmvStr = `${pmv > 0 ? '+' : ''}${pmv.toFixed(2).replace('.', ',')}`;
        const expertLinkHtml = isExpAcc
            ? `<a href="setup.html?zone=${encodeURIComponent(zoneId)}" class="text-xs font-semibold text-amber-300 hover:text-amber-200 no-underline">Configurer cette pièce (Expert) →</a>`
            : '';
        const winDistRowHtml = hasWin
            ? `<div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs text-slate-300 font-semibold w-28">Distance fenêtre :</span>
                        ${pill(prefs.windowDistanceM === 1, '1 m', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { windowDistanceM: 1 })`)}
                        ${pill(prefs.windowDistanceM === 2, '2 m', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { windowDistanceM: 2 })`)}
                        ${pill(prefs.windowDistanceM === 3, '3 m+', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { windowDistanceM: 3 })`)}
                    </div>`
            : '';
        const thermalProfileBlockHtml = !isBufferRoom
            ? `<div class="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col gap-2">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <span class="text-xs font-extrabold uppercase tracking-wider text-amber-300">🏰 Isolation : Passoire ou Forteresse</span>
                        <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full text-white" style="background:${prof.badgeColor}">${prof.badge}</span>
                    </div>
                    <div class="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-800">
                        <div style="width:${prof.pctWindows}%; background:#38BDF8;" title="Vitrages ${prof.pctWindows}%"></div>
                        <div style="width:${prof.pctOpaque}%; background:#F59E0B;" title="Parois ${prof.pctOpaque}%"></div>
                        <div style="width:${prof.pctVent}%; background:#10B981;" title="Ventilation ${prof.pctVent}%"></div>
                    </div>
                    <div class="text-xs text-slate-300 flex flex-wrap justify-between gap-2">
                        <span>🪟 Vitres ${prof.pctWindows}% · 🧱 Parois ${prof.pctOpaque}% · 🌀 Air ${prof.pctVent}%</span>
                        <strong>${prof.totalW} W de pertes estimées</strong>
                    </div>
                    <p class="text-xs text-slate-300 m-0 leading-relaxed">${prof.reasonPlain}</p>
                </div>`
            : '';

        return `
            <div class="flex flex-col gap-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onclick="window.SolsticeInsights?.closeRoomDetail()" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer">← Toutes les pièces</button>
                    ${expertLinkHtml}
                </div>

                <!-- STRATE 1 : RESSENTI GLOBAL CLAIR & PMV -->
                <div class="rounded-3xl bg-slate-900/90 border border-slate-800 p-5 flex flex-col gap-3">
                    <div class="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                            <h2 class="text-xl font-black text-white m-0">${roomName}</h2>
                            <span class="text-xs text-slate-400">Température ressentie (air + parois)</span>
                        </div>
                        <strong class="text-4xl font-black text-white">${tOp.toFixed(1)}<span class="text-lg text-slate-400 font-bold"> °C</span></strong>
                    </div>
                    <div class="flex flex-wrap gap-2 text-xs">
                        <span class="px-3 py-1 rounded-full bg-slate-950 border border-sky-500/45 text-sky-200 font-extrabold">🎯 PMV : ${pmvStr} (${cLabel})</span>
                        <span class="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-sky-300 font-bold">🌬️ Air : ${rd.ta.toFixed(1)} °C</span>
                        <span class="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-amber-300 font-bold">${tmrPillTxt}</span>
                        <span class="px-3 py-1 rounded-full bg-slate-950 border border-slate-700 text-emerald-300 font-bold">💧 Humidité : ${Math.round(rd.rh ?? 50)} % · ${ahInt.toFixed(1)} g/m³</span>
                    </div>
                    <p class="text-[11.5px] text-slate-400 m-0">L'indice <strong>PMV</strong> mesure votre confort ressenti (zone idéale entre <strong>−0,25</strong> et <strong>+0,30</strong>). Chaque geste proposé rapproche cette pièce de 0.</p>
                    <div>
                        <div class="flex justify-between text-[11px] font-bold text-slate-400 mb-1"><span>Frais</span><span class="text-emerald-300">Confort · ${cLabel} (${pmvStr})</span><span>Tiède</span></div>
                        <div style="position:relative; height:10px; border-radius:999px; background:linear-gradient(90deg,#0EA5E9 0%,#10B981 50%,#F59E0B 100%);">
                            <span style="position:absolute; top:-4px; left:calc(${barPct}% - 9px); width:18px; height:18px; border-radius:999px; background:#FFFFFF; border:3px solid #0B101D; box-shadow:0 2px 6px rgba(0,0,0,0.5);"></span>
                        </div>
                    </div>
                    <p class="text-xs text-slate-300 m-0">${dryingMsg}</p>
                    ${asymHtml}
                    ${adaptivePillHtml}
                </div>

                <!-- SANTÉ DES PAROIS (ISO 13788) & PROFIL ISOLATION DÉPLACÉS DANS LA FICHE PIÈCE -->
                <div class="grid grid-cols-1 ${!isBufferRoom ? 'md:grid-cols-2' : ''} gap-3">
                    <div class="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col gap-2">
                        <div class="flex items-center justify-between gap-2 flex-wrap">
                            <span class="text-xs font-extrabold uppercase tracking-wider text-sky-300">💧 Santé des parois &amp; moisissure</span>
                            <span class="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full text-white" style="background:${cond.color}">${cond.label}</span>
                        </div>
                        <div class="text-xs text-slate-200 leading-relaxed">
                            Paroi en ce moment : <strong>${cond.minSurfTemp} °C</strong> (seuil rosée à éviter : <strong>${cond.dewPointInt} °C</strong>) · Humidité sur paroi : <strong>${cond.rhSurfacePct} %</strong>
                        </div>
                        <p class="text-[11px] text-slate-400 m-0">La moisissure démarre dès <strong>80 %</strong> d'humidité durable sur la paroi froide.</p>
                    </div>
                    ${thermalProfileBlockHtml}
                </div>

                <!-- CAPTEUR & BILAN NET 24H (DÉPLACÉS DU TABLEAU) -->
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div class="rounded-2xl bg-slate-900/75 border border-slate-800 p-3.5">
                        <span class="text-[10.5px] uppercase tracking-wider font-extrabold text-slate-400 block">📡 Capteur de la pièce</span>
                        <strong class="text-sm text-white block mt-1">${sensorFreshTxt}</strong>
                        <span class="text-[11px] text-slate-400">${batTxt}</span>
                    </div>
                    <div class="rounded-2xl bg-slate-900/75 border border-slate-800 p-3.5">
                        <span class="text-[10.5px] uppercase tracking-wider font-extrabold text-slate-400 block">⚖️ Bilan thermique (24h)</span>
                        <strong class="text-sm ${energyBal && energyBal.bilanNetkWh >= 0 ? 'text-emerald-300' : 'text-rose-300'} block mt-1">${balTxt}</strong>
                        <span class="text-[11px] text-slate-400">Gains solaires − pertes parois/vitres/air</span>
                    </div>
                </div>

                <!-- STRATE 2 : AFFINAGE RAPIDE 1-TAP -->
                <div class="rounded-2xl bg-slate-900/75 border border-slate-800 p-4 flex flex-col gap-3">
                    <div class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Votre position &amp; tenue dans cette pièce</div>
                    ${winDistRowHtml}
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs text-slate-300 font-semibold w-28">Tenue :</span>
                        ${pill(prefs.cloPreset === 0.6, 'Légère', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { cloPreset: 0.6 })`)}
                        ${pill(prefs.cloPreset === 1.0, 'Standard', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { cloPreset: 1.0 })`)}
                        ${pill(prefs.cloPreset === 1.3, 'Chaude', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { cloPreset: 1.3 })`)}
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs text-slate-300 font-semibold w-28">Mouvement d'air :</span>
                        ${pill(prefs.airFlow === 'calm', 'Calme (sans ventilateur)', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { airFlow: 'calm' })`)}
                        ${pill(prefs.airFlow === 'fan', 'Brassé (ventilateur / courant d\'air)', `window.SolsticeInsights?.setRoomPrefs('${safeRoomJs}', { airFlow: 'fan' })`)}
                    </div>
                </div>

                <!-- STRATE 3 : COURBES SYNCHRONISÉES & DÉTAILS TECHNIQUES -->
                <div class="rounded-2xl bg-slate-900/75 border border-slate-800 p-4">
                    <div class="text-xs font-extrabold uppercase tracking-wider text-sky-300 mb-2">📈 Évolution (Températures &amp; Humidité absolue)</div>
                    ${renderStackedChartsHtml(null, roomName, cfg, null, { lockRoom: true })}
                </div>

                <details class="rounded-2xl bg-slate-900/65 border border-slate-800 p-4">
                    <summary class="cursor-pointer text-xs font-extrabold text-slate-300 select-none">🔬 Détails techniques &amp; calibration</summary>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 text-xs text-slate-300">
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">PMV Fanger</span><strong>${pmv > 0 ? '+' : ''}${pmv.toFixed(2)}</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Eau dans l'air (Int / Ext)</span><strong>${ahInt.toFixed(1)} / ${ahExt.toFixed(1)} g/m³</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Inertie τ théorique</span><strong>${prof.tauHours || 18} h</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Déperditions est.</span><strong>${prof.totalW} W</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Correction IR parois</span><strong>${zone?.surfaceCalibration?.tempOffsetC ?? 0} °C</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Apprentissage IA</span><strong>${learned ? `${learned.confidencePct}% fiable` : 'En collecte'}</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Facteur de forme Fp-w</span><strong>${Math.round((asym.fViewTotal || 0) * 100)} % (à ${prefs.windowDistanceM} m)</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Soleil direct (SolarCal)</span><strong>+${(asym.solarCalDeltaTmr || 0).toFixed(1)} °C sur Tmr</strong></div>
                        <div class="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"><span class="text-slate-500 block">Confort adaptatif EN 16798</span><strong>${adaptive.applicable ? `${adaptive.category} · idéal ${adaptive.tOptimal} °C` : 'Hors plage été (PMV actif)'}</strong></div>
                    </div>
                </details>
            </div>`;
    }

    function openRoomDetail(roomName) {
        if (typeof document === 'undefined' || !roomName) return false;
        const listEl = document.getElementById('pieces-list-view');
        const detailEl = document.getElementById('room-detail-view');
        if (!detailEl) return false;
        if (typeof window !== 'undefined') window.__SOLSTICE_ACTIVE_ROOM_DETAIL__ = roomName;
        const cfg = safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        detailEl.innerHTML = renderRoomDetailHtml(roomName, cfg, scan, scan.__ENV__ ? { t_ext: scan.__ENV__.outdoorTemp, rh_ext: scan.__ENV__.outdoorHumidity } : null);
        detailEl.style.display = 'block';
        if (listEl) listEl.style.display = 'none';
        try {
            const url = new URL(window.location.href);
            url.searchParams.set('room', roomName);
            window.history.replaceState({}, '', url.toString());
        } catch (e) {}
        return true;
    }

    function closeRoomDetail() {
        if (typeof document === 'undefined') return;
        const listEl = document.getElementById('pieces-list-view');
        const detailEl = document.getElementById('room-detail-view');
        if (typeof window !== 'undefined') window.__SOLSTICE_ACTIVE_ROOM_DETAIL__ = null;
        if (detailEl) { detailEl.style.display = 'none'; detailEl.innerHTML = ''; }
        if (listEl) listEl.style.display = 'flex';
        try {
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
        } catch (e) {}
    }

    // ========================================================================
    // 5. RENDUS UI PROGRESSIFS (INDEX.HTML, PIECES.HTML, RECO.HTML)
    // ========================================================================
    function renderIndexInsights(metrics, envData, houseConfig, scanData) {
        try {
        const currentMode = getHouseMode();
        const bProfile = getBuildingProfile(houseConfig);
        const isExp = isExpertMode();
        applyDisplayModeClass(isExp ? 'expert' : 'simple');

        // 1. Interrupteur Absence, badge vigilance météo auto & badge bâtiment
        const absCb = document.getElementById('absence-mode-checkbox');
        if (absCb) absCb.checked = (currentMode === 'absence');

        const autoRegime = detectAutoWeatherRegime(null, envData);
        const regimeBadge = document.getElementById('weather-regime-badge');
        if (regimeBadge) {
            if (autoRegime.regime === 'canicule') {
                regimeBadge.style.display = 'inline-flex';
                regimeBadge.textContent = autoRegime.label;
                regimeBadge.title = `Activation automatique météo : ${autoRegime.reason}`;
                regimeBadge.className = 'px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-rose-950/85 border border-rose-500/50 text-rose-200';
            } else if (autoRegime.regime === 'grand_froid') {
                regimeBadge.style.display = 'inline-flex';
                regimeBadge.textContent = autoRegime.label;
                regimeBadge.title = `Activation automatique météo : ${autoRegime.reason}`;
                regimeBadge.className = 'px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-sky-950/85 border border-sky-400/50 text-sky-200';
            } else {
                regimeBadge.style.display = 'none';
            }
        }

        const modeSelect = document.getElementById('house-mode-select');
        if (modeSelect) modeSelect.value = currentMode;

        document.querySelectorAll('[data-house-mode]').forEach(btn => {
            const m = btn.getAttribute('data-house-mode');
            const isAct = (m === currentMode);
            btn.className = isAct
                ? 'px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-amber-500 text-slate-950 border border-amber-400 cursor-pointer shadow-sm'
                : 'px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-800 cursor-pointer';
        });

        const bBadge = document.getElementById('building-profile-badge');
        if (bBadge) {
            const showBadge = (bProfile.buildingType !== 'logement' || (bProfile.buildingName && bProfile.buildingName !== 'Habitat principal'));
            bBadge.style.display = showBadge ? 'inline-flex' : 'none';
            const ico = bProfile.buildingType === 'ecole' ? '🏫' : (bProfile.buildingType === 'bureau' ? '🏢' : '🏠');
            if (bProfile.buildingType === 'logement') {
                bBadge.textContent = `${ico} ${bProfile.buildingName}`;
            } else {
                const occTxt = bProfile.isOccupiedNow() ? 'Occupé' : 'Hors occupation';
                bBadge.textContent = `${ico} ${bProfile.buildingName} • ${occTxt}`;
            }
        }

        // 1B. Alerte compacte Santé des Capteurs Shelly avec actions directes sans cul-de-sac
        const sensorHealth = evaluateSensorsHealth(houseConfig, scanData);
        const liveBadge = document.getElementById('telemetry-live-badge');
        const syncBtn = document.getElementById('btn-sync-all');
        if (liveBadge) {
            if (sensorHealth.telemetryMode === 'auto') {
                liveBadge.style.display = 'inline-flex';
                liveBadge.textContent = '🟢 En direct';
                if (syncBtn) { syncBtn.textContent = '↻'; syncBtn.title = 'Actualiser manuellement'; }
            } else {
                liveBadge.style.display = 'none';
                if (syncBtn) { syncBtn.textContent = '⚡ Super Scan'; syncBtn.title = 'Actualiser les capteurs'; }
            }
        }
        const healthBanner = document.getElementById('sensor-health-alert-banner');
        if (healthBanner) {
            if (sensorHealth.overallStatus === 'ok' || sensorHealth.total === 0) {
                healthBanner.style.display = 'none';
                healthBanner.innerHTML = '';
            } else {
                const issues = sensorHealth.items.filter(it => it.status !== 'ok' || sensorHealth.lowConfidenceRooms.includes(it.roomName));
                const firstIssue = issues[0] || {};
                const needsScan = sensorHealth.staleRooms.length > 0 || sensorHealth.missingRooms.length > 0;
                const ackRooms = (sensorHealth.lowConfidenceRooms || []);
                const detailsHtml = issues.slice(0, 3).map(it => {
                    const causes = (it.reasonFr && it.reasonFr.length > 0) ? it.reasonFr.join(', ') : it.status;
                    return `<strong>${it.roomName}</strong> (${causes})`;
                }).join(' · ');
                const isErr = sensorHealth.overallStatus === 'error';
                const scanBtnHtml = needsScan
                    ? `<button type="button" onclick="synchroniserTouteLaMaison?.(event)" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold border-0 cursor-pointer">⚡ Actualiser les capteurs</button>`
                    : '';
                const ackBtnHtml = ackRooms.length > 0
                    ? `<button type="button" onclick="window.SolsticeInsights?.acknowledgeSensorWarning('${String(ackRooms[0]).replace(/'/g, "\\'")}', 24)" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-200 text-[11px] font-bold border border-emerald-500/40 cursor-pointer">✓ Mesure normale (24h)</button>`
                    : '';
                const setupHref = firstIssue.zoneId ? `setup.html?zone=${encodeURIComponent(firstIssue.zoneId)}` : 'setup.html';
                healthBanner.style.display = 'flex';
                healthBanner.className = isErr
                    ? 'rounded-xl bg-rose-950/50 border border-rose-500/45 px-3.5 py-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2'
                    : 'rounded-xl bg-amber-950/50 border border-amber-500/45 px-3.5 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2';
                healthBanner.innerHTML = `<span><strong>📡 Capteurs :</strong> ${detailsHtml}</span><div class="flex flex-wrap items-center gap-2">${scanBtnHtml}${ackBtnHtml}<a href="${setupHref}" class="underline font-bold text-white whitespace-nowrap">Configurer (Expert) →</a></div>`;
            }
        }

        // 1C. Rendu Écran 1 (Accueil minimaliste & ludique) + Bandeau contextuel unifié
        try { renderUnifiedContextSubbar(houseConfig, envData); } catch (e) {}
        try { updateGlobalActionBadge(null, houseConfig, scanData, envData); } catch (e) {}
        try { renderTodayOnboardingCard(); } catch (e) { console.warn('[SolsticeInsights] onboarding:', e); }
        try { renderTodayConciseSummary(metrics, envData); } catch (e) { console.warn('[SolsticeInsights] concise:', e); }
        try { renderTodayHeroCard(metrics, envData, houseConfig, scanData); } catch (e) { console.warn('[SolsticeInsights] hero:', e); }
        try { renderTodayBriefingStrip(houseConfig, scanData, envData); } catch (e) { console.warn('[SolsticeInsights] briefing:', e); }
        try { renderTodayHealthAlerts(houseConfig, scanData, envData); } catch (e) { console.warn('[SolsticeInsights] health:', e); }
        try { renderTodayBedtimeSleep(houseConfig, scanData, envData); } catch (e) { console.warn('[SolsticeInsights] sleep:', e); }
        try { renderTodayAIAnomalies(); } catch (e) { console.warn('[SolsticeInsights] ai-anomalies:', e); }
        try { renderTodayGestureConfirmations(); } catch (e) { console.warn('[SolsticeInsights] gestures:', e); }
        try { renderTodayFeedbackStrip(houseConfig, scanData); } catch (e) { console.warn('[SolsticeInsights] feedback:', e); }
        try { renderTodayHighlights(metrics, envData, houseConfig, scanData); } catch (e) { console.warn('[SolsticeInsights] highlights:', e); }
        try { renderTodayRoomsGrid(metrics, envData, houseConfig, scanData); } catch (e) { console.warn('[SolsticeInsights] rooms:', e); }

        // 1D. Météo min/max du jour calendaire & Météo Jardin (sans "Soleil façade")
        const mmEl = document.getElementById('today-weather-minmax');
        if (mmEl) {
            const rawFut = (Array.isArray(window.futureHourlyForecast) && window.futureHourlyForecast.length > 0)
                ? window.futureHourlyForecast
                : safeJsonGet('SOLSTICE_FUTURE_FORECAST', []);
            const nowRef = new Date();
            const allFut = Array.isArray(rawFut) ? rawFut : [];
            const todaySlots = allFut.filter(s => {
                if (!s || typeof s.temp !== 'number') return false;
                if (typeof s.dt === 'number' && s.dt > 0) {
                    const sd = new Date(s.dt * 1000);
                    return sd.getDate() === nowRef.getDate() && sd.getMonth() === nowRef.getMonth();
                }
                return false;
            });
            const srcSlots = todaySlots.length >= 2 ? todaySlots : allFut.slice(0, 20);
            const tempsDay = srcSlots.map(s => s?.temp).filter(t => typeof t === 'number' && !isNaN(t));
            if (envData && typeof envData.t_ext === 'number' && !isNaN(envData.t_ext)) tempsDay.push(envData.t_ext);
            if (tempsDay.length >= 2) {
                mmEl.textContent = `(Min ${Math.min(...tempsDay).toFixed(0)}° / Max ${Math.max(...tempsDay).toFixed(0)}°)`;
                mmEl.style.display = 'inline';
            } else {
                mmEl.style.display = 'none';
            }
        }
        const duo = analyzeOutdoorDuo(houseConfig, scanData, envData);
        const gardenPill = document.getElementById('today-garden-pill');
        if (gardenPill) {
            const hasGarden = Boolean(duo && (duo.hasGardenSensor || (envData && typeof envData.t_ext_garden === 'number')));
            const tRefApi = (envData && typeof envData.t_ext === 'number') ? envData.t_ext : 12;
            const usefulFrost = hasGarden && duo.tGarden <= 2.0;
            const usefulDiff = hasGarden && Math.abs(duo.tGarden - tRefApi) >= 2.0;
            if (usefulFrost || usefulDiff) {
                gardenPill.style.display = 'inline-flex';
                if (usefulFrost) {
                    gardenPill.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold border bg-sky-950/75 border-sky-400/50 text-sky-200';
                    gardenPill.textContent = `🌿❄️ Jardin ${duo.tGarden.toFixed(1)}°C (Gel)`;
                } else {
                    gardenPill.className = 'px-2 py-0.5 rounded-md text-[11px] font-bold border bg-emerald-950/65 border-emerald-500/40 text-emerald-200';
                    gardenPill.textContent = `🌿 Jardin ${duo.tGarden.toFixed(1)}°C`;
                }
                gardenPill.title = `Capteur Jardin in situ : ${duo.tGarden.toFixed(1)} °C · ${duo.rhGarden} % d'humidité`;
            } else {
                gardenPill.style.display = 'none';
            }
        }

        // Bascule rapide Présence / Absence sur l'accueil
        const presBtn = document.getElementById('today-presence-toggle');
        if (presBtn) {
            const isAbs = (currentMode === 'absence');
            presBtn.textContent = isAbs ? '🧳 Absent' : '🏠 Présent';
            presBtn.className = isAbs
                ? 'px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/20 border border-amber-400/60 text-amber-200 cursor-pointer'
                : 'px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 border border-emerald-400/45 text-emerald-200 cursor-pointer';
        }

        // 2. Fusion Autonomie dans la carte Réveil 07h + Bandeau Météo Jardin épuré
        const autonomy = calculateThermalAutonomy(metrics, envData);
        const inlineAutEl = document.getElementById('txt-autonomy-inline');
        if (inlineAutEl) {
            inlineAutEl.innerHTML = `⏳ Autonomie : <strong style="color:${autonomy.color}">${autonomy.label}</strong>`;
        }
        const strip = document.getElementById('compact-autonomy-strip');
        if (strip) {
            strip.innerHTML = `
                <div class="rounded-xl bg-slate-900/75 border border-slate-800 px-3.5 py-2 flex items-center justify-between gap-2" title="Capteur Jardin : ${duo.tGarden.toFixed(1)} °C · ${duo.rhGarden} % d'humidité">
                    <span class="text-xs text-slate-300 font-semibold flex items-center gap-1.5"><span>🌿</span><span>Météo Jardin (référence extérieure)</span></span>
                    <strong class="text-xs sm:text-sm font-extrabold" style="color:${duo.frostColor}">${duo.frostLabel}</strong>
                </div>
            `;
        }

        // 3. Meilleurs créneaux (Aération & Séchage extérieur conditionnel)
        const tlEl = document.getElementById('timeline-48h-container');
        if (tlEl) {
            const tl = buildTimeline48h(houseConfig, scanData, envData);
            const dryGood = Boolean(tl.bestDryingSlot && tl.bestDryingSlot.isWorthwhile);
            const drySubTxt = tl.bestDryingSlot
                ? (dryGood
                    ? `Efficacité ${tl.bestDryingSlot.scorePercent}% · séchage en ~${tl.bestDryingSlot.estHours}h`
                    : `Séchage extérieur insuffisant aujourd'hui (max ${tl.bestDryingSlot.scorePercent}%) — privilégiez l'intérieur`)
                : 'En attente des prévisions météo';
            const drySlotBadge = tl.bestDryingSlot
                ? (dryGood ? tl.bestDryingSlot.hourLabel : 'Déconseillé')
                : '--';

            tlEl.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3 flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="text-xl shrink-0">🪟</span>
                            <div class="min-w-0">
                                <div class="text-xs font-bold text-sky-300">Meilleur moment pour aérer</div>
                                <div class="text-[11px] text-slate-400 truncate">${tl.bestVentSlot ? `Air extérieur sec : ${tl.bestVentSlot.temp.toFixed(1)} °C · ${tl.bestVentSlot.rh}% d'humidité` : 'En attente des prévisions météo'}</div>
                            </div>
                        </div>
                        <strong class="text-sm font-black text-white shrink-0">${tl.bestVentSlot ? tl.bestVentSlot.hourLabel : '--'}</strong>
                    </div>
                    <div class="rounded-xl bg-slate-900/75 border border-slate-800 p-3 flex items-center justify-between gap-3">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <span class="text-xl shrink-0">👕</span>
                            <div class="min-w-0">
                                <div class="text-xs font-bold ${dryGood ? 'text-emerald-300' : 'text-amber-300'}">Séchage du linge dehors</div>
                                <div class="text-[11px] text-slate-400 truncate" title="${drySubTxt}">${drySubTxt}</div>
                            </div>
                        </div>
                        <strong class="text-sm font-black ${dryGood ? 'text-white' : 'text-amber-300'} shrink-0">${drySlotBadge}</strong>
                    </div>
                </div>
            `;
        }

        // 3B. Courbes d'évolution 24h / 7 jours
        const chartEl = document.getElementById('history-chart-container');
        if (chartEl) {
            chartEl.innerHTML = renderHistoryChartHtml(null, null, houseConfig);
        }

        // 4. Tiroir Apprentissage IA & Bilans (Mensuel / Annuel)
        const aiEl = document.getElementById('ai-reports-container');
        if (aiEl) {
            const period = localStorage.getItem('SOLSTICE_REPORT_PERIOD') || 'monthly';
            const rep = computePeriodicReports(period);
            const model = safeJsonGet(STORAGE_AI_MODEL, { rooms: {} });
            const proofs = safeJsonGet(STORAGE_PROOFS, []).filter(p => p.status === 'measured').slice(-3).reverse();
            const historyLen = safeJsonGet(STORAGE_HISTORY, []).length;

            const pendingAnomalies = getAIAnomalies('pending');
            const resolvedAnomalies = getAIAnomalies().filter(a => a.status !== 'pending').slice(-2).reverse();
            const calibratedList = [];
            Object.entries(model.rooms || {}).forEach(([rName, info]) => {
                if (info.confidencePct >= 10) {
                    const calTxt = isExp
                        ? `${rName} : τ ×${info.learnedTauFactor} (${info.confidencePct}% conf.)`
                        : `${rName} : inertie apprise (${info.confidencePct}% fiable)`;
                    calibratedList.push(`<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] text-slate-200">${calTxt}</span>`);
                }
            });

            const anomaliesUiHtml = pendingAnomalies.length > 0 ? `
                <div class="rounded-xl bg-amber-950/35 border border-amber-500/45 p-3 space-y-2.5">
                    <div class="text-xs font-extrabold text-amber-200">⚠️ Vérification d'anomalie IA avant ajustement du modèle</div>
                    ${pendingAnomalies.map(a => {
                        const dStr = a.ts ? new Date(a.ts).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
                        const aid = String(a.id).replace(/'/g, "\\'");
                        return `
                            <div class="rounded-lg bg-slate-950/75 border border-slate-800 p-2.5 space-y-2">
                                <div class="text-[11px] text-slate-200"><strong>${a.roomName}</strong> ${dStr ? `(${dStr})` : ''} — ${a.message}</div>
                                <div class="text-[10px] text-slate-400">Une action ponctuelle explique-t-elle cet écart ?</div>
                                <div class="flex flex-wrap gap-1.5">
                                    <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','window_open')" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer">🪟 Fenêtre / Porte</button>
                                    <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','guests')" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer">👥 Invités / Activité</button>
                                    <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','cooking')" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer">🍳 Cuisson / Douche</button>
                                    <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','other')" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-bold cursor-pointer">🔥 Autre action</button>
                                    <button type="button" onclick="window.SolsticeInsights?.resolveAIAnomaly('${aid}','real_envelope')" class="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-slate-950 border-0 text-[10px] font-extrabold cursor-pointer">🧱 Non → Ajuster le modèle</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : '';

            const resolvedAnomHtml = resolvedAnomalies.length > 0 ? `
                <div class="flex flex-wrap gap-1.5">${resolvedAnomalies.map(a => `<span class="text-[10px] px-2 py-0.5 rounded bg-slate-900/70 border border-slate-800 text-slate-400">${a.status === 'confirmed_real' ? `✅ ${a.roomName} : modèle recalibré` : `ℹ️ ${a.roomName} : épisode ignoré (${a.cause})`}</span>`).join('')}</div>
            ` : '';

            const proofsHtml = proofs.length > 0
                ? proofs.map(p => `<div class="text-[11px] text-slate-300 bg-slate-900/70 border border-slate-800 rounded-lg px-2.5 py-1.5">✅ <strong>${p.zoneName}</strong> (${p.actionKey}) : ${p.beforeRh}%→${p.afterRh}% HR, ${p.beforeTa}→${p.afterTa}°C${isExp ? ` (durée IA ×${p.learnedFactorApplied || 1})` : ''}</div>`).join('')
                : `<div class="text-[11px] text-slate-500 italic">Les preuves Avant/Après apparaîtront 15 à 60 min après validation d'une action.</div>`;

            aiEl.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span class="text-xs font-bold text-slate-300">
                        Relevés archivés : <strong class="text-sky-300">${historyLen}</strong>
                        <span class="text-[11px] text-slate-500 font-normal">(${rep.daysCount || 0} jour${(rep.daysCount || 0) > 1 ? 's' : ''} sur ${period === 'annual' ? '12 mois' : '30 jours'})</span>
                    </span>
                    <div class="flex gap-1.5">
                        <button type="button" onclick="localStorage.setItem('SOLSTICE_REPORT_PERIOD','monthly'); if(window.SolsticeInsights) window.SolsticeInsights.refreshIndex();" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${period === 'monthly' ? 'bg-sky-500 text-slate-950 border-0' : 'bg-slate-800 text-slate-300 border border-slate-700'}">Bilan 30 jours</button>
                        <button type="button" onclick="localStorage.setItem('SOLSTICE_REPORT_PERIOD','annual'); if(window.SolsticeInsights) window.SolsticeInsights.refreshIndex();" class="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${period === 'annual' ? 'bg-sky-500 text-slate-950 border-0' : 'bg-slate-800 text-slate-300 border border-slate-700'}">Bilan Annuel</button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-3">
                    <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5" title="Pourcentage de relevés durant lesquels l'habitat était dans la plage de confort équilibrée">
                        <div class="text-[11px] font-bold text-slate-200">🎯 Temps en zone de confort</div>
                        <div class="text-sm font-black text-emerald-300 mt-0.5">${rep.neutralComfortPct !== null ? rep.neutralComfortPct + ' % des relevés' : '--'}</div>
                        <div class="text-[10px] text-slate-500 mt-0.5">${isExp ? 'PMV équilibré (−0,25 à +0,30)' : 'Confort ressenti idéal'}</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5" title="Moyenne des mesures de température d'air et d'humidité relative sur la période sélectionnée">
                        <div class="text-[11px] font-bold text-slate-200">🌡️ Climat intérieur moyen</div>
                        <div class="text-sm font-black text-white mt-0.5">${rep.avgTa !== null ? `${rep.avgTa} °C · ${rep.avgRh} % HR` : '--'}</div>
                        <div class="text-[10px] text-slate-500 mt-0.5">Moyenne des pièces de vie</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5" title="Énergie thermique gratuite apportée par le soleil à travers vos fenêtres et stockée dans les parois">
                        <div class="text-[11px] font-bold text-slate-200">☀️ Chaleur solaire gratuite</div>
                        <div class="text-sm font-black text-amber-300 mt-0.5">${rep.solarKwhFree} kWh captés</div>
                        <div class="text-[10px] text-slate-500 mt-0.5">Via vos vitrages exposés</div>
                    </div>
                    <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5" title="Cumul des économies issues des gestes validés dans le Plan d'Action">
                        <div class="text-[11px] font-bold text-slate-200">💶 Économies validées</div>
                        <div class="text-sm font-black text-emerald-400 mt-0.5">${rep.totalSavedEur.toFixed(2).replace('.', ',')} € <span class="text-[10px] font-semibold text-slate-400">(${rep.actionsCompletedToday} aujourd'hui)</span></div>
                        <div class="text-[10px] text-slate-500 mt-0.5">Actions cochées au Plan d'Action</div>
                    </div>
                </div>
                <div class="space-y-2">
                    <div>
                        <div class="text-[11px] font-bold text-slate-400 mb-1">🤖 Calibration IA des parois (2R2C hybride)</div>
                        <div class="flex flex-wrap gap-1.5">${calibratedList.length > 0 ? calibratedList.join('') : '<span class="text-[11px] text-slate-500 italic">Apprentissage nocturne en cours d\'acquisition...</span>'}</div>
                    </div>
                    ${resolvedAnomHtml}
                    <div>
                        <div class="text-[11px] font-bold text-slate-400 mb-1">📊 Dernières preuves Avant / Après</div>
                        <div class="flex flex-col gap-1.5">${proofsHtml}</div>
                    </div>
                </div>
            `;
        }
        const fidEl = document.getElementById('model-fidelity-container');
        if (fidEl) {
            fidEl.innerHTML = renderModelFidelityHtml(houseConfig);
        }
        } catch (err) {
            console.warn('[SolsticeInsights] renderIndexInsights:', err);
        }
    }

    // ========================================================================
    // 5B. MODULE FIDÉLITÉ DU JUMEAU (BACKTESTING MODÈLE VS RÉALITÉ)
    // ========================================================================
    function recordWakeupPredictionIfDue(houseConfigOpt = null, scanDataOpt = null, envDataOpt = null, nowMs = Date.now()) {
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const scan = scanDataOpt || safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}) || {};
        const env = envDataOpt || {};
        const eng = getEngine();
        const nowDate = new Date(nowMs);
        const h = nowDate.getHours();
        const m = nowDate.getMinutes();
        const hFloat = h + m / 60;
        const preds = safeJsonGet(STORAGE_FIDELITY_PREDS, []);
        const list = Array.isArray(preds) ? preds : [];
        let changed = false;

        // 1. Le soir (20h–23h59), enregistrer la prévision 07h00 du lendemain pour chaque pièce de vie
        if (h >= 20 && h <= 23 && eng.simulateRoomTargetHour2R2C) {
            const tomorrow = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 1);
            const targetDateKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
            const tExtNow = (typeof env.t_ext === 'number') ? env.t_ext : (scan.__ENV__?.outdoorTemp ?? 10);
            const rhExtNow = (typeof env.rh_ext === 'number') ? env.rh_ext : (scan.__ENV__?.outdoorHumidity ?? 70);
            const futureSlots = (Array.isArray(window.futureHourlyForecast) && window.futureHourlyForecast.length > 0)
                ? window.futureHourlyForecast
                : safeJsonGet('SOLSTICE_FUTURE_FORECAST', []);

            Object.entries(cfg).forEach(([zId, zone]) => {
                if (zId === 'global' || !zone || typeof zone !== 'object' || !zone.name) return;
                if (isOutdoorOrBuffer(zone.name, zone, false)) return;
                const rd = scan[zone.name];
                if (!rd || typeof rd.ta !== 'number' || isNaN(rd.ta)) return;
                if (list.some(p => p && p.roomName === zone.name && p.targetDateKey === targetDateKey)) return;

                const tStructNow = eng.updateStructureTemperature ? eng.updateStructureTemperature(zone.name, rd.ta) : rd.ta;
                const sim = eng.simulateRoomTargetHour2R2C(zone, rd.ta, tStructNow, 7, tExtNow, rhExtNow, false, futureSlots);
                if (sim && typeof sim.projTemp === 'number' && !isNaN(sim.projTemp)) {
                    list.push({
                        id: `wp_${targetDateKey}_${zone.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
                        roomName: zone.name,
                        targetDateKey,
                        predictedAt: nowMs,
                        predicted07: parseFloat(sim.projTemp.toFixed(1)),
                        measured07: null,
                        errorC: null,
                        absErrorC: null,
                        status: 'pending'
                    });
                    changed = true;
                }
            });
        }

        // 2. Le matin (06h15–08h30), apparier les prévisions pending du jour avec la mesure directe
        const todayKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
        if (hFloat >= 6.25 && hFloat <= 8.5) {
            list.forEach(p => {
                if (!p || p.status !== 'pending' || p.targetDateKey !== todayKey) return;
                const rd = scan[p.roomName];
                if (!rd || typeof rd.ta !== 'number' || isNaN(rd.ta)) return;
                p.measured07 = parseFloat(rd.ta.toFixed(1));
                p.errorC = parseFloat((p.measured07 - p.predicted07).toFixed(2));
                p.absErrorC = parseFloat(Math.abs(p.errorC).toFixed(2));
                p.evaluatedAt = nowMs;
                p.status = 'evaluated';
                changed = true;
            });
        }

        if (changed) {
            safeJsonSet(STORAGE_FIDELITY_PREDS, list.slice(-60));
        }
        return list.slice(-60);
    }

    function computeModelFidelity(houseConfigOpt = null, historyOpt = null) {
        const cfg = houseConfigOpt || safeJsonGet('HOUSE_CONFIG', {}) || {};
        const history = Array.isArray(historyOpt) ? historyOpt : safeJsonGet(STORAGE_HISTORY, []);
        const eng = getEngine();
        const storedAnomalies = safeJsonGet(STORAGE_AI_ANOMALIES, []);
        const explainedByRoom = {};
        (Array.isArray(storedAnomalies) ? storedAnomalies : []).forEach(a => {
            if (a && a.status === 'explained' && a.roomName && typeof a.ts === 'number') {
                if (!explainedByRoom[a.roomName]) explainedByRoom[a.roomName] = [];
                explainedByRoom[a.roomName].push(a.ts);
            }
        });

        // 1. Backtesting nocturne glissant sur l'historique réel
        const roomStats = {};
        let totalSamples = 0;
        let sumAbsStep = 0;
        let sumAbsRate = 0;

        for (let i = 1; i < history.length; i++) {
            const prev = history[i - 1];
            const curr = history[i];
            if (!prev || !curr || typeof prev.ts !== 'number' || typeof curr.ts !== 'number') continue;
            const dtHours = (curr.ts - prev.ts) / 3600000;
            if (dtHours < 0.5 || dtHours > 4.0) continue;
            const hCurr = new Date(curr.ts).getHours();
            const isNightSlot = (hCurr >= 22 || hCurr <= 6);
            if (!isNightSlot) continue;

            Object.keys(curr.rooms || {}).forEach(rName => {
                const pR = prev.rooms?.[rName];
                const cR = curr.rooms?.[rName];
                if (!pR || !cR || typeof pR.ta !== 'number' || typeof cR.ta !== 'number') return;
                const zCfg = Object.values(cfg).find(z => z && z.name === rName);
                if (zCfg && isOutdoorOrBuffer(rName, zCfg, false)) return;
                const isExplained = (explainedByRoom[rName] || []).some(exTs => Math.abs(curr.ts - exTs) <= 90 * 60000);
                if (isExplained) return;

                const dTExt = pR.ta - ((prev.tExt + curr.tExt) * 0.5);
                const dTa = cR.ta - pR.ta;
                if (dTExt < 4.0 || dTa >= -0.02 || dTa <= -1.2 * dtHours) return;

                const tauTheo = (eng.calculateDynamicTau && zCfg) ? eng.calculateDynamicTau(zCfg) : 18;
                const predictedDrop = -dTExt * (1 - Math.exp(-dtHours / Math.max(6, tauTheo)));
                const errC = dTa - predictedDrop; // < 0 => refroidit plus vite que prévu
                const errRate = errC / dtHours;

                if (!roomStats[rName]) roomStats[rName] = { samples: 0, sumAbsStep: 0, sumAbsRate: 0, sumBiasRate: 0, tauHours: Math.round(tauTheo) };
                roomStats[rName].samples++;
                roomStats[rName].sumAbsStep += Math.abs(errC);
                roomStats[rName].sumAbsRate += Math.abs(errRate);
                roomStats[rName].sumBiasRate += errRate;

                totalSamples++;
                sumAbsStep += Math.abs(errC);
                sumAbsRate += Math.abs(errRate);
            });
        }

        const byRoom = Object.entries(roomStats).map(([roomName, st]) => {
            const maePerHourC = parseFloat((st.sumAbsRate / st.samples).toFixed(2));
            const biasPerHourC = parseFloat((st.sumBiasRate / st.samples).toFixed(2));
            let verdict = 'Fidèle';
            let color = '#10B981';
            let advice = 'Modèle bien calé sur cette pièce.';
            if (maePerHourC >= 0.16) {
                verdict = 'À ajuster';
                color = '#F97316';
                advice = biasPerHourC < 0
                    ? 'Se refroidit plus vite que prévu : vérifier l\'isolation, les vitrages ou une entrée d\'air.'
                    : 'Garde mieux la chaleur que prévu : chauffage nocturne actif ou inertie sous-estimée.';
            } else if (maePerHourC >= 0.08) {
                verdict = 'Correct';
                color = '#FBBF24';
                advice = biasPerHourC < -0.05
                    ? 'Légère déperdition supérieure au modèle : un relevé IR par paroi peut affiner U_mur.'
                    : 'Cohérence satisfaisante avec la réalité.';
            }
            return { roomName, samples: st.samples, maeStepC: parseFloat((st.sumAbsStep / st.samples).toFixed(2)), maePerHourC, biasPerHourC, tauHours: st.tauHours, verdict, color, advice };
        }).sort((a, b) => b.maePerHourC - a.maePerHourC);

        // 2. Évaluer rétroactivement les prévisions Réveil 07h pending depuis l'historique
        const preds = safeJsonGet(STORAGE_FIDELITY_PREDS, []);
        const predList = Array.isArray(preds) ? preds.map(p => ({ ...p })) : [];
        let predChanged = false;
        predList.forEach(p => {
            if (!p || p.status !== 'pending' || !p.targetDateKey || !p.roomName) return;
            const target07 = new Date(`${p.targetDateKey}T07:00:00`).getTime();
            if (isNaN(target07) || Date.now() < target07 + 15 * 60000) return;
            let bestPt = null;
            let bestDiff = 75 * 60000;
            history.forEach(pt => {
                if (!pt || typeof pt.ts !== 'number' || typeof pt.rooms?.[p.roomName]?.ta !== 'number') return;
                const diff = Math.abs(pt.ts - target07);
                if (diff <= bestDiff) { bestDiff = diff; bestPt = pt; }
            });
            if (bestPt) {
                p.measured07 = parseFloat(bestPt.rooms[p.roomName].ta.toFixed(1));
                p.errorC = parseFloat((p.measured07 - p.predicted07).toFixed(2));
                p.absErrorC = parseFloat(Math.abs(p.errorC).toFixed(2));
                p.evaluatedAt = bestPt.ts;
                p.status = 'evaluated';
                predChanged = true;
            }
        });
        if (predChanged) safeJsonSet(STORAGE_FIDELITY_PREDS, predList.slice(-60));

        const evalWakeups = predList.filter(p => p && p.status === 'evaluated' && typeof p.absErrorC === 'number');
        const wakeupEvaluatedCount = evalWakeups.length;
        const wakeupMaeC = wakeupEvaluatedCount > 0
            ? parseFloat((evalWakeups.reduce((s, p) => s + p.absErrorC, 0) / wakeupEvaluatedCount).toFixed(2))
            : null;
        const recentWakeups = evalWakeups.slice(-6).reverse();

        const maePerHourC = totalSamples > 0 ? parseFloat((sumAbsRate / totalSamples).toFixed(2)) : null;
        const maeStepC = totalSamples > 0 ? parseFloat((sumAbsStep / totalSamples).toFixed(2)) : null;

        if (totalSamples === 0 && wakeupEvaluatedCount === 0) {
            return {
                status: 'collecting',
                score100: null,
                badge: 'En collecte',
                badgeColor: '#94A3B8',
                totalSamples: 0,
                maePerHourC: null,
                maeStepC: null,
                wakeupEvaluatedCount: 0,
                wakeupMaeC: null,
                byRoom: [],
                recentWakeups: []
            };
        }

        const maeRef = (wakeupEvaluatedCount >= 2 && maePerHourC !== null)
            ? (0.6 * wakeupMaeC + 0.4 * (maePerHourC * 4))
            : (wakeupEvaluatedCount >= 1 ? wakeupMaeC : (maePerHourC * 4));
        const score100 = Math.round(clampNum(100 - (maeRef * 45), 25, 100));
        let badge = '🟢 Très fidèle';
        let badgeColor = '#10B981';
        if (score100 < 65) { badge = '🟠 À calibrer'; badgeColor = '#F97316'; }
        else if (score100 < 80) { badge = '🟡 Bonne cohérence'; badgeColor = '#FBBF24'; }

        return {
            status: 'ready',
            score100,
            badge,
            badgeColor,
            totalSamples,
            maePerHourC,
            maeStepC,
            wakeupEvaluatedCount,
            wakeupMaeC,
            byRoom,
            recentWakeups
        };
    }

    function renderModelFidelityHtml(houseConfigOpt = null, historyOpt = null) {
        const fid = computeModelFidelity(houseConfigOpt, historyOpt);
        if (fid.status === 'collecting') {
            return `<div class="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 text-xs text-slate-300 leading-relaxed">
                ⏳ <strong>Collecte nocturne en cours :</strong> laissez SOLSTICE enregistrer quelques nuits fraîches (22h–07h). L'outil comparera automatiquement les températures <strong>prévues par le modèle 2R2C</strong> et celles <strong>mesurées par vos capteurs</strong> pour quantifier la précision réelle pièce par pièce.
            </div>`;
        }

        const roomRows = fid.byRoom.length > 0
            ? fid.byRoom.map(r => `
                <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5 flex flex-col gap-1">
                    <div class="flex items-center justify-between gap-2">
                        <strong class="text-xs text-white">${r.roomName}</strong>
                        <span class="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full text-slate-950" style="background:${r.color}">${r.verdict} · ±${r.maePerHourC.toFixed(2).replace('.', ',')} °C/h</span>
                    </div>
                    <div class="text-[11px] text-slate-400">${r.samples} obs. nocturnes · τ=${r.tauHours}h · biais ${r.biasPerHourC > 0 ? '+' : ''}${r.biasPerHourC.toFixed(2).replace('.', ',')} °C/h</div>
                    <div class="text-[11px] text-slate-300">${r.advice}</div>
                </div>`).join('')
            : `<div class="text-[11px] text-slate-400 italic">Pas encore assez de pas nocturnes en refroidissement libre (≥ 4 °C d'écart avec l'extérieur).</div>`;

        const wakeupRows = fid.recentWakeups.length > 0
            ? fid.recentWakeups.map(w => `
                <div class="text-[11.5px] px-3 py-1.5 rounded-lg bg-slate-900/75 border border-slate-800 flex flex-wrap justify-between gap-2">
                    <span><strong class="text-white">${w.roomName}</strong> <span class="text-slate-400">(${w.targetDateKey})</span></span>
                    <span>Prévu <strong class="text-sky-300">${w.predicted07.toFixed(1).replace('.', ',')} °C</strong> · Mesuré <strong class="text-emerald-300">${w.measured07.toFixed(1).replace('.', ',')} °C</strong> · Écart <strong style="color:${w.absErrorC <= 0.4 ? '#34D399' : (w.absErrorC <= 0.8 ? '#FBBF24' : '#FB7185')}">${w.errorC > 0 ? '+' : ''}${w.errorC.toFixed(1).replace('.', ',')} °C</strong></span>
                </div>`).join('')
            : `<div class="text-[11px] text-slate-400 italic">La première comparaison « Réveil 07h prévu vs mesuré » apparaîtra après une nuit complète (relevé pris vers 20h–23h).</div>`;

        return `
            <div class="space-y-3">
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div class="rounded-xl bg-slate-900/85 border border-slate-800 p-3">
                        <div class="text-[10.5px] uppercase tracking-wider font-extrabold text-slate-400">Score de fidélité</div>
                        <div class="flex items-baseline gap-2 mt-1">
                            <strong class="text-2xl font-black text-white">${fid.score100}<span class="text-xs text-slate-400 font-bold"> /100</span></strong>
                            <span class="text-[11px] font-extrabold" style="color:${fid.badgeColor}">${fid.badge}</span>
                        </div>
                    </div>
                    <div class="rounded-xl bg-slate-900/85 border border-slate-800 p-3">
                        <div class="text-[10.5px] uppercase tracking-wider font-extrabold text-slate-400">Erreur moy. nocturne</div>
                        <strong class="text-lg font-black text-sky-300 block mt-1">${fid.maePerHourC !== null ? `±${fid.maePerHourC.toFixed(2).replace('.', ',')} °C/h` : '--'}</strong>
                        <span class="text-[10.5px] text-slate-500">${fid.totalSamples} segment${fid.totalSamples > 1 ? 's' : ''} analysé${fid.totalSamples > 1 ? 's' : ''}</span>
                    </div>
                    <div class="rounded-xl bg-slate-900/85 border border-slate-800 p-3">
                        <div class="text-[10.5px] uppercase tracking-wider font-extrabold text-slate-400">Réveil 07h (Prévu vs Réel)</div>
                        <strong class="text-lg font-black text-emerald-300 block mt-1">${fid.wakeupMaeC !== null ? `±${fid.wakeupMaeC.toFixed(2).replace('.', ',')} °C` : '--'}</strong>
                        <span class="text-[10.5px] text-slate-500">${fid.wakeupEvaluatedCount} nuit${fid.wakeupEvaluatedCount > 1 ? 's' : ''} vérifiée${fid.wakeupEvaluatedCount > 1 ? 's' : ''}</span>
                    </div>
                </div>
                <div>
                    <div class="text-[11px] font-bold text-slate-400 mb-1.5">🔍 Précision par pièce (descente nocturne libre)</div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-2">${roomRows}</div>
                </div>
                <div>
                    <div class="text-[11px] font-bold text-slate-400 mb-1.5">🌅 Derniers contrôles Réveil 07h (Prévu à 22h vs Mesuré à 07h)</div>
                    <div class="flex flex-col gap-1.5">${wakeupRows}</div>
                </div>
            </div>
        `;
    }

    function renderPiecesInsights(houseConfig, scanData, envData = {}) {
        try { renderUnifiedContextSubbar(houseConfig, envData); } catch (e) {}
        try { updateGlobalActionBadge(null, houseConfig, scanData, envData); } catch (e) {}
        const healthEl = document.getElementById('building-health-container');
        const simEl = document.getElementById('renovation-simulator-container');
        const eng = getEngine();
        const tExt = (typeof envData.t_ext === 'number') ? envData.t_ext : 10;
        const isExp = isExpertMode();
        applyDisplayModeClass(isExp ? 'expert' : 'simple');

        if (healthEl) {
            const condCards = [];
            const profileCards = [];

            Object.entries(houseConfig || {}).forEach(([zId, zone]) => {
                if (zId === 'global' || !zone || typeof zone !== 'object') return;
                const zName = zone.name || zId;
                if (eng.isOutdoorZone && eng.isOutdoorZone(zName, zone)) return;

                const rData = (scanData && scanData[zName]) || { ta: 20, rh: 50 };
                const tStruct = eng.updateStructureTemperature ? eng.updateStructureTemperature(zName, rData.ta) : rData.ta;
                const cond = calculateCondensationRisk(zone, rData.ta, rData.rh, tExt, tStruct);

                const condSubHtml = isExp
                    ? `Paroi en ce moment : <strong>${cond.minSurfTemp}°C</strong> · Seuil rosée (à éviter) : <strong>${cond.dewPointInt}°C</strong> · HR paroi : <strong>${cond.rhSurfacePct}%</strong>`
                    : `Paroi en ce moment : <strong>${cond.minSurfTemp}°C</strong> (seuil rosée à éviter : <strong>${cond.dewPointInt}°C</strong>) · Humidité sur paroi : <strong>${cond.rhSurfacePct}%</strong>`;

                condCards.push(`
                    <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 flex flex-col gap-1">
                        <div class="flex items-center justify-between gap-2">
                            <strong class="text-xs text-white">${zName}</strong>
                            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white" style="background:${cond.color}">${cond.label}</span>
                        </div>
                        <div class="text-[11px] text-slate-300 leading-snug">
                            ${condSubHtml}
                        </div>
                    </div>
                `);

                if (!isOutdoorOrBuffer(zName, zone, false)) {
                    const prof = calculateRoomThermalProfile(zone, rData.ta, tExt);
                    profileCards.push(`
                        <div class="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 flex flex-col gap-1.5">
                            <div class="flex items-center justify-between gap-2">
                                <strong class="text-xs text-white">${zName} (${prof.area} m²)</strong>
                                <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white" style="background:${prof.badgeColor}">${prof.badge}</span>
                            </div>
                            <div class="w-full h-2 rounded-full overflow-hidden flex bg-slate-800">
                                <div style="width:${prof.pctWindows}%; background:#38BDF8;" title="Vitrages ${prof.pctWindows}%"></div>
                                <div style="width:${prof.pctOpaque}%; background:#F59E0B;" title="Parois ${prof.pctOpaque}%"></div>
                                <div style="width:${prof.pctVent}%; background:#10B981;" title="VMC ${prof.pctVent}%"></div>
                            </div>
                            <div class="text-[10px] text-slate-300 flex justify-between">
                                <span>🪟 Vitres ${prof.pctWindows}% · 🧱 Parois ${prof.pctOpaque}% · 🌀 Air ${prof.pctVent}%</span>
                                <span>${isExp ? `<strong>${prof.totalW} W</strong> (τ=${prof.tauHours}h)` : `<strong>${prof.totalW} W</strong>`}</span>
                            </div>
                            <div class="text-[11px] text-slate-300 leading-snug border-t border-slate-800/80 pt-1">
                                ${prof.reasonPlain}
                            </div>
                        </div>
                    `);
                }
            });

            healthEl.innerHTML = `
                <div class="space-y-4">
                    <div>
                        <h4 class="text-xs font-extrabold uppercase text-slate-400 m-0 mb-1">${isExp ? '💧 Radar Risque Condensation & Moisissures (ISO 13788)' : '💧 Risque d\'humidité & moisissures sur les parois'}</h4>
                        <p class="text-[11px] text-slate-400 m-0 mb-2">Valeurs estimées <strong>en ce moment (à l'instant T)</strong> : la <strong>rosée</strong> est la température à ne pas atteindre sur la paroi (condensation), et la moisissure démarre dès <strong>80 % d'humidité sur la paroi</strong>.</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">${condCards.join('') || '<span class="text-xs text-slate-400">Aucune pièce configurée.</span>'}</div>
                    </div>
                    <div>
                        <h4 class="text-xs font-extrabold uppercase text-slate-400 m-0 mb-2">${isExp ? '🏰 Décomposition des pertes : Pièce Passoire vs Forteresse' : '🏰 Pourquoi une pièce est Passoire ou Forteresse'}</h4>
                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">${profileCards.join('') || '<span class="text-xs text-slate-400">Aucune pièce habitable.</span>'}</div>
                    </div>
                </div>
            `;
        }

        const curOccStatus = getOccupancyStatus(houseConfig);
        if (simEl && simEl.dataset.initialized && simEl.dataset.occStatus !== curOccStatus) {
            delete simEl.dataset.initialized;
        }
        if (simEl && !simEl.dataset.initialized) {
            simEl.dataset.initialized = '1';
            simEl.dataset.occStatus = curOccStatus;
            const zoneOpts = Object.entries(houseConfig || {})
                .filter(([k, z]) => k !== 'global' && z && typeof z === 'object' && !isOutdoorOrBuffer(z.name || k, z, false))
                .map(([k, z]) => `<option value="${k}">${z.name || k}</option>`).join('');
            const scenOpts = Object.entries(RENOVATION_SCENARIOS)
                .filter(([, s]) => curOccStatus === 'owner' || s.audience === 'tenant' || s.audience === 'both')
                .map(([id, s]) => `<option value="${id}">${s.label}</option>`).join('');

            simEl.innerHTML = `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                    <div>
                        <label class="block text-[11px] font-bold text-slate-300 mb-1">Zone cible</label>
                        <select id="sim-reno-zone" class="w-full px-3 py-2 rounded-xl border border-slate-700 text-xs font-semibold bg-slate-950 text-slate-100 outline-none">
                            <option value="all">🌐 Tout le bâtiment</option>
                            ${zoneOpts}
                        </select>
                    </div>
                    <div>
                        <label class="block text-[11px] font-bold text-slate-300 mb-1">${curOccStatus === 'tenant' ? 'Optimisation sans gros travaux (Locataire)' : 'Scénario de travaux (« Et si... ? »)'}</label>
                        <select id="sim-reno-scenario" class="w-full px-3 py-2 rounded-xl border border-slate-700 text-xs font-semibold bg-slate-950 text-slate-100 outline-none">
                            ${scenOpts}
                        </select>
                    </div>
                </div>
                <div id="sim-reno-result" class="rounded-xl bg-slate-950/75 border border-slate-800 p-3.5 text-xs text-slate-200"></div>
            `;

            const runSimUI = () => {
                const zVal = document.getElementById('sim-reno-zone')?.value || 'all';
                const firstKey = curOccStatus === 'tenant' ? 'thermal_curtains_thick' : 'triple_glazing';
                const sVal = document.getElementById('sim-reno-scenario')?.value || firstKey;
                const out = document.getElementById('sim-reno-result');
                if (!out) return;
                const res = simulateRenovationScenario(safeJsonGet('HOUSE_CONFIG', {}), safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}), sVal, zVal, eng.getEffectiveOutdoorAir ? { t_ext: eng.getEffectiveOutdoorAir().tAir } : {});
                if (!res) {
                    out.innerHTML = '<span class="text-slate-400 italic">Configurez au moins une pièce habitable pour simuler.</span>';
                    return;
                }
                const expNow = isExpertMode();
                const pctGain = Math.round((res.deltaH / Math.max(1, res.beforeH)) * 100);
                out.innerHTML = `
                    <div class="font-extrabold text-white mb-0.5">${res.scenarioLabel}</div>
                    <div class="text-[11px] text-slate-400 mb-2.5">${res.scenarioDesc}</div>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5"><div class="text-[10px] text-slate-400">Déperditions évitées</div><strong class="text-sm text-emerald-400">${expNow ? `-${res.deltaH} W/K` : `-${pctGain}% de fuites`}</strong></div>
                        <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5"><div class="text-[10px] text-slate-400">Économie annuelle</div><strong class="text-sm text-emerald-400">${res.savedKwhYear} kWh (~${res.savedEurYear} €/an)</strong></div>
                        <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5"><div class="text-[10px] text-slate-400">${expNow ? 'Inertie & Réveil 07h' : 'Gain au réveil (07h)'}</div><strong class="text-sm text-sky-400">+${res.deltaWakeup07h} °C${expNow ? ` (τ ${res.beforeTau}→${res.afterTau}h)` : ''}</strong></div>
                        <div class="bg-slate-900/90 border border-slate-800 rounded-xl p-2.5"><div class="text-[10px] text-slate-400">Pièces à risque humidité</div><strong class="text-sm text-indigo-300">${res.beforeRiskCount} → ${res.afterRiskCount}</strong></div>
                    </div>
                `;
            };

            document.getElementById('sim-reno-zone')?.addEventListener('change', runSimUI);
            document.getElementById('sim-reno-scenario')?.addEventListener('change', runSimUI);
            simEl._runSimUI = runSimUI;
            runSimUI();
        } else if (simEl && typeof simEl._runSimUI === 'function') {
            simEl._runSimUI();
        }
    }

    function renderCompletedProofsHtml() {
        const proofs = safeJsonGet(STORAGE_PROOFS, []).slice(-6).reverse();
        if (proofs.length === 0) return '';
        const isExp = isExpertMode();
        const rows = proofs.map(p => {
            if (p.status === 'measured') {
                return `<div style="font-size:0.8rem; padding:7px 11px; background:rgba(6,78,59,0.35); border:1px solid rgba(16,185,129,0.4); border-radius:8px; color:#A7F3D0;">
                    ✅ <strong>${p.zoneName}</strong> (${p.actionKey}) — Mesuré : <strong>${p.beforeRh}% → ${p.afterRh}% HR</strong> | <strong>${p.beforeTa} → ${p.afterTa} °C</strong>${isExp ? ` (durée IA ×${p.learnedFactorApplied || 1})` : ''}
                </div>`;
            }
            return `<div style="font-size:0.8rem; padding:7px 11px; background:rgba(15,23,42,0.85); border:1px solid #334155; border-radius:8px; color:#CBD5E1;">
                ⏳ <strong>${p.zoneName}</strong> (${p.actionKey}) — Référence avant action enregistrée (${p.beforeTa} °C, ${p.beforeRh}% HR), bilan après action en attente...
            </div>`;
        }).join('');
        return `<div style="margin-top:0.75rem; display:flex; flex-direction:column; gap:6px;"><strong style="font-size:0.8rem; color:#CBD5E1;">📊 Preuves Avant / Après mesurées par vos capteurs :</strong>${rows}</div>`;
    }

    if (typeof document !== 'undefined') {
        applyDisplayModeClass(getDisplayMode());
        if (document.body) renderDemoBanner();
        if (typeof document.addEventListener === 'function') {
            document.addEventListener('DOMContentLoaded', () => {
                applyDisplayModeClass(getDisplayMode());
                renderDemoBanner();
                try { renderUnifiedContextSubbar(); } catch (e) {}
                try { syncSettingsModalVisibility(); } catch (e) {}
            });
        }
    }

    window.SolsticeInsights = {
        isDemoMode,
        createDemoDataset,
        enterDemoMode,
        exitDemoMode,
        renderDemoBanner,
        getDisplayMode,
        isExpertMode,
        setDisplayMode,
        toggleExpertMode,
        getHouseMode,
        setHouseMode,
        detectAutoWeatherRegime,
        getEffectiveHouseMode,
        toggleAbsenceMode(isAbsent) {
            this.selectHouseMode(isAbsent ? 'absence' : 'normal');
        },
        selectHouseMode(mode) {
            setHouseMode(mode);
            if (typeof window.recalculerToutLeDashboard === 'function') {
                window.recalculerToutLeDashboard();
            } else {
                this.refreshIndex();
            }
        },
        getBuildingProfile,
        calculateCondensationRisk,
        calculateRoomThermalProfile,
        calculateSleepComfort,
        RENOVATION_SCENARIOS,
        simulateRenovationScenario,
        buildTimeline48h,
        analyzeOutdoorDuo,
        calculateThermalAutonomy,
        recordHistorySnapshot,
        hydrateHistoryFromCloud,
        exportCloudAIState,
        importCloudAIState,
        buildHistoryChartData,
        renderHistoryChartHtml,
        setChartPeriod,
        setChartRoom,
        setChartZoom,
        learnRoomThermalParameters,
        getLearnedRoomFactors,
        getAIAnomalies,
        resolveAIAnomaly,
        registerActionBaseline,
        evaluateActionBeforeAfter,
        getLearnedDurationFactor,
        computePeriodicReports,
        resetAILearning,
        getSupabaseHistorySql,
        getMultiHouseSetupSql,
        getShellyBluGatewayGuide,
        getWeatherProxyEdgeFunctionGuide,
        evaluateSensorsHealth,
        detectTelemetryCadence,
        computeSensorConfidence,
        getSensorAckMap,
        isSensorWarningAcked,
        acknowledgeSensorWarning,
        NOTIF_PROFILE_THRESHOLDS,
        ACTION_EFFORT_MAP,
        getShellyCloudCronIngestGuide,
        getOccupancyStatus,
        setOccupancyStatus,
        getNotificationPrefs,
        setNotificationPrefs,
        setNotificationPause,
        getNotificationEngagement,
        recordNotificationEngagement,
        computeAlertScoreP1,
        detectCriticalP0Alerts,
        aggregateAlertCandidates,
        evaluateAlertHardGates,
        getNotificationDecisionLog,
        evaluateNotificationAlerts,
        maybeTriggerSmartNotification,
        simulateNotificationsPreview7d,
        computeComfortRegularityScore,
        getRoomPrefs,
        setRoomPrefs,
        snoozeHeroAction,
        validateHeroAction,
        buildTodayHeroState,
        renderTodayHeroCard,
        renderTodayFeedbackStrip,
        renderTodayAIAnomalies,
        computeAbsoluteHumidityMT,
        computeRollingOLS,
        classifyGestureDetection,
        detectWindowOpeningOLS,
        detectShutterClosureCUSUM,
        evaluateRoomGestures,
        getGestureEvents,
        resolveGestureConfirmation,
        labelManualGestureForCalibration,
        renderTodayGestureConfirmations,
        estimateHeroActionImpact,
        updateGlobalActionBadge,
        renderTodayOnboardingCard,
        renderTodayConciseSummary,
        renderTodayBriefingStrip,
        renderTodayHealthAlerts,
        isExpertAccount,
        syncSettingsModalVisibility,
        renderUnifiedContextSubbar,
        recordWakeupPredictionIfDue,
        computeModelFidelity,
        renderModelFidelityHtml,
        renderTodayBedtimeSleep,
        renderTodayHighlights,
        renderTodayRoomsGrid,
        renderStackedChartsHtml,
        renderRoomDetailHtml,
        openRoomDetail,
        closeRoomDetail,
        openNotificationSettingsModal,
        closeNotificationSettingsModal,
        updateNotifModalPref,
        pauseNotifAndRefresh,
        toggleNotifGestureFamily,
        goOnboardingStep,
        enableNotificationsFromOnboarding,
        openOnboardingGuide,
        completeOnboardingGuide,
        buildPrintableReportHtml,
        openPrintableReport,
        renderExpertFleetHtml,
        openExpertFleetModal,
        renderIndexInsights,
        renderPiecesInsights,
        renderCompletedProofsHtml,
        refreshIndex() {
            const eng = getEngine();
            const metrics = eng.calculateGlobalHabitatMetrics ? eng.calculateGlobalHabitatMetrics() : {};
            const envOut = eng.getEffectiveOutdoorAir ? eng.getEffectiveOutdoorAir() : {};
            renderIndexInsights(metrics, { t_ext: envOut.tAir ?? 12, rh_ext: envOut.rhAir ?? 65, delta_t_sun: envOut.deltaSun ?? 0 }, safeJsonGet('HOUSE_CONFIG', {}), safeJsonGet('SOLSTICE_DONNEES_HABITAT', {}));
        }
    };
})();
