/**
 * ==================================================================
 * SOLSTICE — MOTEUR DE RECOMMANDATIONS & CYCLE DE VIE (V7.4)
 * CALCUL THERMODYNAMIQUE DYNAMIQUE DES KWH (Béton / DPE 3CL)
 * ==================================================================
 */

document.addEventListener('DOMContentLoaded', function() {
    // Initialisation forcée de la source de données
    if (window.SolsticeStore && typeof window.SolsticeStore.init === 'function') {
        window.SolsticeStore.init();
    }
    
    try {
        // Accès sécurisé avec fallbacks
        const store = window.SolsticeStore || {};
        const engine = window.SolsticeEngine || {};

        const houseConfig = (store.getZones && store.getZones()) || {};
        const donneesHabitat = (store.getScanData && store.getScanData()) || {};
        
        function loadCurrentEnvData() {
            let tExt = 15, rhExt = 60, sunStatus = 'clear', windSpeed = null, windDeg = null;

            // 1. SessionStorage (passé au clic depuis index.html)
            const sessT = sessionStorage.getItem('outdoorTemp');
            const sessRh = sessionStorage.getItem('outdoorHumidity');
            const sessSun = sessionStorage.getItem('sunshineStatus');
            if (sessT !== null && !isNaN(parseFloat(sessT))) tExt = parseFloat(sessT);
            if (sessRh !== null && !isNaN(parseFloat(sessRh))) rhExt = parseFloat(sessRh);
            if (sessSun) sunStatus = sessSun;

            // 2. LocalStorage SOLSTICE_ENV_DATA
            try {
                const rawEnv = localStorage.getItem('SOLSTICE_ENV_DATA');
                if (rawEnv) {
                    const p = JSON.parse(rawEnv);
                    if (typeof p.t_ext === 'number') tExt = p.t_ext;
                    if (typeof p.rh_ext === 'number') rhExt = p.rh_ext;
                    if (typeof p.wind_speed === 'number') windSpeed = p.wind_speed;
                    if (typeof p.wind_deg === 'number') windDeg = p.wind_deg;
                    if (p.sun_status) sunStatus = p.sun_status;
                }
            } catch (e) {}

            // 3. Direct outdoorTemp / outdoorHumidity
            const locT = localStorage.getItem('outdoorTemp');
            const locRh = localStorage.getItem('outdoorHumidity');
            const locW = localStorage.getItem('outdoorWind');
            const locWDeg = localStorage.getItem('outdoorWindDeg');
            if (locT !== null && !isNaN(parseFloat(locT))) tExt = parseFloat(locT);
            if (locRh !== null && !isNaN(parseFloat(locRh))) rhExt = parseFloat(locRh);
            if (locW !== null && !isNaN(parseFloat(locW))) windSpeed = parseFloat(locW);
            if (locWDeg !== null && locWDeg !== '' && !isNaN(parseFloat(locWDeg))) windDeg = parseFloat(locWDeg);
            if (localStorage.getItem('sunshineStatus')) sunStatus = localStorage.getItem('sunshineStatus');

            // 4. Scan Data __ENV__ et détection directe in situ
            const scanData = (store.getScanData && store.getScanData()) || {};
            if (scanData['__ENV__']) {
                const env = scanData['__ENV__'];
                if (typeof env.outdoorTemp === 'number') tExt = env.outdoorTemp;
                if (typeof env.outdoorHumidity === 'number') rhExt = env.outdoorHumidity;
                if (typeof env.outdoorWind === 'number') windSpeed = env.outdoorWind;
                if (typeof env.outdoorWindDeg === 'number') windDeg = env.outdoorWindDeg;
                if (env.sunshineStatus) sunStatus = env.sunshineStatus;
            }

            let gardenT = null, gardenRh = null, streetT = null, streetRh = null;
            for (const [nom, d] of Object.entries(scanData)) {
                if (nom.startsWith('__')) continue;
                const low = nom.toLowerCase();
                if ((low.includes('jardin') || low.includes('gouttiere') || low.includes('gouttière')) && d && typeof d.ta === 'number' && !isNaN(d.ta)) {
                    gardenT = d.ta;
                    gardenRh = d.rh;
                }
                if ((low.includes('rue') || low.includes('appui') || low.includes('fenetre rue') || low.includes('fenêtre rue')) && d && typeof d.ta === 'number' && !isNaN(d.ta)) {
                    streetT = d.ta;
                    streetRh = d.rh;
                }
            }

            if (gardenT !== null) {
                tExt = gardenT;
                if (gardenRh !== null) rhExt = gardenRh;
            }

            let deltaTSun = 0;
            if (gardenT !== null && streetT !== null) {
                deltaTSun = parseFloat((streetT - gardenT).toFixed(1));
                if (deltaTSun >= 4.0) sunStatus = 'clear';
                else if (deltaTSun >= 2.0) sunStatus = 'partlycloudy';
            }

            return {
                t_ext: tExt,
                rh_ext: rhExt,
                wind_speed: windSpeed,
                wind_deg: windDeg,
                sun_status: sunStatus,
                delta_t_sun: deltaTSun,
                t_ext_garden: gardenT,
                t_ext_street: streetT,
                t_ext_max: tExt + 3,
                t_ext_min: tExt - 5
            };
        }

        const envDataGlobal = loadCurrentEnvData();

        let currentZoneId = 'all';
        sessionStorage.setItem('currentZoneId', 'all');

        const containerImmediate = document.getElementById('container-immediate');
        const containerAnticipated = document.getElementById('container-anticipated');
        const containerStrategic = document.getElementById('container-strategic');
        const containerCompleted = document.getElementById('container-completed');
        const profileIndicator = document.getElementById('profileIndicator');

        const TODAY_KEY = new Date().toISOString().slice(0, 10);
        
        function getRecoLifecycleState() {
            try {
                const raw = localStorage.getItem('SOLSTICE_RECO_LIFECYCLE');
                const state = raw ? JSON.parse(raw) : { lastDate: TODAY_KEY, recos: {} };
                if (state.lastDate !== TODAY_KEY) {
                    // 1. Archiver les points et gains (ou coûts d'appoint) de la veille dans la cagnotte historique permanente
                    let prevDayPts = 0;
                    let prevDayEur = 0;
                    if (state.recos) {
                        Object.values(state.recos).forEach(item => {
                            if (item.status === 'completed') {
                                const pts = item.earnedPoints !== undefined ? item.earnedPoints : (item.impactWeight || 15);
                                prevDayPts += pts;
                                const rf = (item.reactivityPercent !== undefined ? item.reactivityPercent / 100 : 1.0);
                                if (typeof item.savedEur === 'number') {
                                    prevDayEur += item.savedEur;
                                } else if (item.unitImpact && typeof item.unitImpact.eur100 === 'number') {
                                    prevDayEur += (item.unitImpact.eur100 * rf);
                                }
                            }
                        });
                    }
                    if (prevDayPts > 0) {
                        const curPts = parseInt(localStorage.getItem('SOLSTICE_CAGNOTTE_SCORE_PTS')) || 0;
                        localStorage.setItem('SOLSTICE_CAGNOTTE_SCORE_PTS', curPts + prevDayPts);
                    }
                    if (Math.abs(prevDayEur) > 0.001) {
                        const curEur = parseFloat(localStorage.getItem('SOLSTICE_CAGNOTTE_EUR')) || 0;
                        localStorage.setItem('SOLSTICE_CAGNOTTE_EUR', (curEur + prevDayEur).toFixed(2));
                    }

                    // 2. Nouveau jour : vider les actions effectuées du jour précédent
                    state.lastDate = TODAY_KEY;
                    state.recos = {};
                    localStorage.setItem('SOLSTICE_RECO_LIFECYCLE', JSON.stringify(state));
                } else if (state.recos) {
                    // Nettoyage des anciennes clés remplacées ou supprimées (Habillement/Chauffage/Clim) non complétées
                    const deprecatedActionKeys = new Set([
                        'vmc_reduce_cold',
                        'clothing_adjust_warm',
                        'clothing_adjust_cool',
                        'heating_cut',
                        'heating_boost_comfort',
                        'floor_inertia',
                        'bedroom_temp',
                        'cooling_setpoint_eco',
                        'fan_on',
                        'fan_destrat'
                    ]);
                    let cleaned = false;
                    Object.keys(state.recos).forEach(k => {
                        const it = state.recos[k];
                        if (!it || it.status === 'completed') return;
                        const idStr = String(it.id || k);
                        if (deprecatedActionKeys.has(it.actionKey) || idStr.includes('heatwave_preventive_flush') || idStr.includes('winter_night_shutters')) {
                            delete state.recos[k];
                            cleaned = true;
                        }
                    });
                    if (cleaned) localStorage.setItem('SOLSTICE_RECO_LIFECYCLE', JSON.stringify(state));
                }
                return state;
            } catch (e) {
                return { lastDate: TODAY_KEY, recos: {} };
            }
        }

        function saveRecoLifecycleState(state) {
            localStorage.setItem('SOLSTICE_RECO_LIFECYCLE', JSON.stringify(state));
        }

        let lifecycleState = getRecoLifecycleState();

        // Formatage humain du délai écoulé
        function formatElapsedTime(elapsedMs) {
            const min = Math.max(0, Math.round(elapsedMs / 60000));
            if (min < 2) return "À l'instant";
            if (min < 60) return `Il y a ${min} min`;
            const h = Math.floor(min / 60);
            const remMin = min % 60;
            if (h < 24) return `Il y a ${h}h${remMin > 0 ? (remMin < 10 ? '0' : '') + remMin : ''}`;
            const d = Math.floor(h / 24);
            return `Il y a ${d} jour${d > 1 ? 's' : ''}`;
        }

        // Calcul dynamique du facteur de réactivité et points selon le niveau
        function getActionTimeInfo(rec, lifecycleItem) {
            const now = Date.now();
            const appearedAt = (lifecycleItem && lifecycleItem.appearedAt) || rec.appearedAt || now;
            const isCompleted = lifecycleItem && lifecycleItem.status === 'completed';
            const refTime = isCompleted ? (lifecycleItem.completedAt || now) : now;
            const elapsedMs = Math.max(0, refTime - appearedAt);
            const elapsedMin = Math.round(elapsedMs / 60000);
            const elapsedText = formatElapsedTime(elapsedMs);

            let factor = 1.0;
            const level = rec.level || 1;

            if (level === 1) {
                // Niveau 1 : Immédiat / Flash (optimal < 45 min)
                if (elapsedMin <= 45) factor = 1.0;
                else if (elapsedMin <= 120) factor = 0.80;
                else if (elapsedMin <= 240) factor = 0.60;
                else factor = 0.50;
            } else if (level === 2) {
                // Niveau 2 : Anticipation 24h (optimal < 3h)
                if (elapsedMin <= 180) factor = 1.0;
                else if (elapsedMin <= 360) factor = 0.80;
                else factor = 0.60;
            } else {
                // Niveau 3 : Stratégie météo 48-72h (optimal < 12h)
                if (elapsedMin <= 720) factor = 1.0;
                else factor = 0.75;
            }

            const currentPoints = Math.max(1, Math.round((rec.impactWeight || 15) * factor));
            const percent = Math.round(factor * 100);

            let delayClass = 'delay-fast';
            if (percent < 70) delayClass = 'delay-slow';
            else if (percent < 90) delayClass = 'delay-medium';

            return {
                elapsedMs,
                elapsedMin,
                elapsedText,
                factor,
                percent,
                currentPoints,
                delayClass
            };
        }

        // Gestion des réitérations et multi-occurrences dans la journée
        function resolveOccurrenceForRec(baseId, actionKey) {
            const matchingCompleted = Object.values(lifecycleState.recos || {}).filter(item => {
                const matchBase = item.baseId === baseId || (item.id && (item.id === baseId || item.id.startsWith(baseId + '#')));
                return matchBase && item.status === 'completed';
            });

            const countCompleted = matchingCompleted.length;
            if (countCompleted > 0) {
                // Vérifier le délai écoulé depuis la dernière réalisation
                const last = matchingCompleted.slice().sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))[0];
                const cooldownMs = 45 * 60 * 1000; // Cooldown minimal de 45 minutes
                const timeSinceLast = Date.now() - (last.completedAt || 0);

                if (timeSinceLast < cooldownMs) {
                    // L'action vient d'être faite, ambiance en cours d'ajustement
                    return { shouldEmit: false, occurrence: countCompleted };
                }

                return {
                    shouldEmit: true,
                    occurrence: countCompleted + 1,
                    id: `${baseId}#${countCompleted + 1}`,
                    baseId
                };
            }

            return {
                shouldEmit: true,
                occurrence: 1,
                id: `${baseId}#1`,
                baseId
            };
        }

        const globalConfig = houseConfig.global || {};
        const forcedSeason = globalConfig.forcedSeason;
        const manualHeating = globalConfig.heatingSeasonActive;
        const autoHeating = envDataGlobal.t_ext < 15;
        const isHeatingSeasonActive = (forcedSeason === 'heating') 
            ? true 
            : ((forcedSeason === 'auto') 
                ? autoHeating 
                : (manualHeating !== undefined && manualHeating !== null ? manualHeating : autoHeating));

        if (profileIndicator) {
            profileIndicator.textContent = `⚖️ Arbitrage Court Terme ↔ Long Terme intégré directement sur chaque action (Ouvrants, VMC, Fermetures)`;
        }

        const nowDate = new Date();
        const currentHour = nowDate.getHours();
        const nowFloat = currentHour + (nowDate.getMinutes() / 60);
        const currentMonth = nowDate.getMonth();
        let savedEphem = window.solsticeEphemeris || null;
        if (!savedEphem) {
            try {
                const rawEphem = localStorage.getItem('SOLSTICE_EPHEMERIS');
                if (rawEphem) savedEphem = JSON.parse(rawEphem);
            } catch (e) {}
        }
        const defaultSunriseByMonth = [8, 8, 7, 7, 6, 6, 6, 7, 7, 8, 8, 8];
        const defaultSunsetByMonth  = [17, 18, 19, 20, 21, 21, 21, 20, 19, 18, 17, 17];
        const parseEphemFloat = (hVal, mVal, sVal, fallbackH) => {
            if (typeof hVal === 'number' && typeof mVal === 'number') return hVal + (mVal / 60);
            if (typeof sVal === 'string' && sVal.includes(':')) {
                const p = sVal.split(':').map(n => parseInt(n, 10));
                if (p.length >= 2 && !isNaN(p[0]) && !isNaN(p[1])) return p[0] + (p[1] / 60);
            }
            return (typeof hVal === 'number') ? hVal : fallbackH;
        };
        const sunriseFloat = parseEphemFloat(savedEphem?.sunriseHour, savedEphem?.sunriseMin, savedEphem?.sunriseStr, defaultSunriseByMonth[currentMonth]);
        const sunsetFloat  = parseEphemFloat(savedEphem?.sunsetHour, savedEphem?.sunsetMin, savedEphem?.sunsetStr, defaultSunsetByMonth[currentMonth]);
        const sunriseHour = Math.floor(sunriseFloat);
        const sunsetHour  = Math.floor(sunsetFloat);
        const sunsetHDisp = Math.floor(sunsetFloat);
        const sunsetMDisp = Math.round((sunsetFloat - sunsetHDisp) * 60);
        const sunsetDisplayStr = `${String(sunsetHDisp).padStart(2, '0')}h${String(sunsetMDisp).padStart(2, '0')}`;

        const isNight = nowFloat >= sunsetFloat || nowFloat < sunriseFloat;
        const isDuskNow = isNight || (nowFloat >= (sunsetFloat - 0.25));
        const isMorning = !isNight && nowFloat >= sunriseFloat && nowFloat < 12;
        const isAfternoon = !isNight && nowFloat >= 12 && nowFloat < sunsetFloat;
        const isEvening = isDuskNow && currentHour < 23;

        const tExtMaxDay = envDataGlobal.t_ext_max || (envDataGlobal.t_ext + 3);
        const tExtMinDay = envDataGlobal.t_ext_min || (envDataGlobal.t_ext - 5);

        // Analyseur météo multi-horizon 24h / 48h basé sur les prévisions horaires réelles
        function analyzeForecast48h() {
            let slots = [];
            if (Array.isArray(window.futureHourlyForecast) && window.futureHourlyForecast.length > 0) {
                slots = window.futureHourlyForecast;
            } else {
                try {
                    const rawFut = localStorage.getItem('SOLSTICE_FUTURE_FORECAST');
                    if (rawFut) {
                        const parsed = JSON.parse(rawFut);
                        if (Array.isArray(parsed) && parsed.length > 0) slots = parsed;
                    }
                } catch (e) {}
            }

            if (slots.length === 0) {
                const isSunnyBase = (envDataGlobal.sun_status || '').toLowerCase().includes('clear') || (envDataGlobal.sun_status || '').toLowerCase().includes('sun');
                const amp = Math.max(2.5, (tExtMaxDay - tExtMinDay) * 0.5);
                const tMoy = envDataGlobal.t_ext - (amp * Math.cos(((currentHour - 15) * 2 * Math.PI) / 24));
                for (let step = 0; step < 48; step++) {
                    const h = (currentHour + step) % 24;
                    const tempVal = parseFloat((tMoy + amp * Math.cos(((h - 15) * 2 * Math.PI) / 24)).toFixed(1));
                    slots.push({
                        hour: h,
                        temp: tempVal,
                        humidity: Math.round(envDataGlobal.rh_ext || 60),
                        isSunny: (h >= sunriseHour && h < sunsetHour) && isSunnyBase
                    });
                }
            }

            const normalized = slots.slice(0, 48).map((s, idx) => {
                const h = (typeof s.hour === 'number') ? s.hour : (s.dt ? new Date(s.dt * 1000).getHours() : ((currentHour + idx) % 24));
                const t = (typeof s.temp === 'number') ? s.temp : envDataGlobal.t_ext;
                const rhVal = (typeof s.humidity === 'number') ? s.humidity : (envDataGlobal.rh_ext || 60);
                const isSun = (typeof s.isSunny === 'boolean')
                    ? s.isSunny
                    : ((h >= sunriseHour && h < sunsetHour) && String(s.weatherMain || '').toLowerCase().includes('clear'));
                return {
                    idx,
                    hour: h,
                    hourLabel: `${String(h).padStart(2, '0')}h00${idx >= 24 ? ' (J+1)' : ''}`,
                    temp: t,
                    humidity: rhVal,
                    isSunny: isSun
                };
            });

            const slots24 = normalized.slice(0, Math.min(24, normalized.length));
            const slots48 = normalized;
            const temps24 = slots24.map(s => s.temp);
            const temps48 = slots48.map(s => s.temp);

            const tExtMax24h = temps24.length ? Math.max(...temps24) : tExtMaxDay;
            const tExtMin24h = temps24.length ? Math.min(...temps24) : tExtMinDay;
            const tExtMax48h = temps48.length ? Math.max(...temps48) : tExtMax24h;
            const tExtMin48h = temps48.length ? Math.min(...temps48) : tExtMin24h;

            const tonightSlots = normalized.slice(0, 16).filter(s => s.hour >= sunsetHour || s.hour <= sunriseHour + 1);
            const tExtMinTonight = tonightSlots.length ? Math.min(...tonightSlots.map(s => s.temp)) : tExtMin24h;
            const next6Slots = normalized.slice(1, 7);
            const sunnyHoursNext6h = next6Slots.filter(s => s.isSunny).length;
            const tExtMax6h = next6Slots.length ? Math.max(...next6Slots.map(s => s.temp)) : tExtMax24h;

            const currentHouseMode = (window.SolsticeInsights && typeof window.SolsticeInsights.getEffectiveHouseMode === 'function')
                ? window.SolsticeInsights.getEffectiveHouseMode(normalized, envDataGlobal)
                : ((window.SolsticeInsights && typeof window.SolsticeInsights.getHouseMode === 'function')
                    ? window.SolsticeInsights.getHouseMode()
                    : 'normal');
            const buildingProfile = (window.SolsticeInsights && typeof window.SolsticeInsights.getBuildingProfile === 'function')
                ? window.SolsticeInsights.getBuildingProfile(houseConfig)
                : { buildingType: 'logement', isOccupiedNow: () => true };

            return {
                slots24,
                slots48,
                tExtMax24h,
                tExtMin24h,
                tExtMax48h,
                tExtMin48h,
                tExtMinTonight,
                sunnyHoursNext6h,
                tExtMax6h,
                isHeatwaveAhead48h: tExtMax48h >= (currentHouseMode === 'canicule' ? 25.0 : 27.0),
                isColdSnapAhead48h: tExtMin48h <= (currentHouseMode === 'grand_froid' ? 9.0 : 6.0),
                findNextSlotBelow(tempThreshold, maxHours = 24) {
                    const lim = Math.min(maxHours, normalized.length - 1);
                    for (let i = 1; i <= lim; i++) {
                        if (normalized[i].temp <= tempThreshold) return normalized[i];
                    }
                    return null;
                },
                findNextSlotAbove(tempThreshold, maxHours = 24) {
                    const lim = Math.min(maxHours, normalized.length - 1);
                    for (let i = 1; i <= lim; i++) {
                        if (normalized[i].temp >= tempThreshold) return normalized[i];
                    }
                    return null;
                },
                findNextSunnyHour(maxHours = 18) {
                    const lim = Math.min(maxHours, normalized.length - 1);
                    for (let i = 1; i <= lim; i++) {
                        if (normalized[i].isSunny) return normalized[i];
                    }
                    return null;
                }
            };
        }

        const forecast48h = analyzeForecast48h();

        // État présumé des volets : Fermés entre coucher et lever+2h, Ouverts entre lever+2h et coucher,
        // surchargé par la dernière action volet/rideau validée par l'occupant aujourd'hui.
        function getAssumedShutterState(zoneId, zoneName, roomDataOpt) {
            if (roomDataOpt && typeof roomDataOpt.actualShutterClosed === 'boolean') {
                return {
                    state: roomDataOpt.actualShutterClosed ? 'closed' : 'open',
                    source: 'magnetic_sensor',
                    lastActionKey: null
                };
            }
            const defaultClosed = (nowFloat >= sunsetFloat || nowFloat < (sunriseFloat + 2));
            let state = defaultClosed ? 'closed' : 'open';
            let source = 'solar_schedule';
            let lastActionKey = null;

            const roomDone = Object.values(lifecycleState.recos || {})
                .filter(item => item && item.status === 'completed' && (item.zoneId === zoneId || item.zoneName === zoneName))
                .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));

            for (const item of roomDone) {
                // Anti-ping-pong : une fermeture anticipée du soir (niveau 2) cochée en journée ne signifie pas que le volet est déjà fermé maintenant.
                if (['shutter_close_night', 'thermal_curtain'].includes(item.actionKey) && (item.level === 2 || item.timing === 'anticipated') && nowFloat < (sunsetFloat - 0.5)) {
                    continue;
                }
                if (['shutter_close', 'shutter_close_night', 'thermal_curtain', 'anticipate_sun'].includes(item.actionKey)) {
                    state = 'closed';
                    source = 'user_action';
                    lastActionKey = item.actionKey;
                    break;
                }
                if (['sun_heat', 'shutter_reopen_shade', 'shutter_open_night'].includes(item.actionKey)) {
                    state = 'open';
                    source = 'user_action';
                    lastActionKey = item.actionKey;
                    break;
                }
            }
            return { state, source, lastActionKey };
        }

        // Vérifie si une pièce possède réellement au moins un vitrage exposé au soleil à l'heure actuelle (ou dans la journée)
        function getZoneSolarExposure(zone, checkHour = currentHour, wholeAfternoon = false) {
            if (!zone || !Array.isArray(zone.windows) || zone.windows.length === 0) {
                return { isExposedNow: false, hasSouthOrWest: false, exposedLabel: '', minutesUntilShade: 120 };
            }
            const activeSectorsNow = checkHour < 11
                ? ['E', 'SE', 'S']
                : (checkHour <= 14 ? ['E', 'SE', 'S', 'SW'] : ['S', 'SW', 'W']);
            const targetSectors = wholeAfternoon ? ['S', 'SE', 'SW', 'W'] : activeSectorsNow;
            const endHourBySector = { E: 12, SE: 14, S: 16, SW: sunsetHour, W: sunsetHour };

            const matchingOrients = new Set();
            let hasSouthOrWest = false;
            let maxEndHour = checkHour + 2;

            zone.windows.forEach(w => {
                if (!w || w.mask === 'heavy') return;
                const rawOr = w.orient || w.orientation || 'S';
                const orients = Array.isArray(rawOr) ? rawOr : [rawOr];
                orients.forEach(o => {
                    const up = String(o).toUpperCase().trim();
                    if (['S', 'SE', 'SW', 'W'].includes(up)) hasSouthOrWest = true;
                    if (targetSectors.includes(up)) {
                        matchingOrients.add(up);
                        const endH = endHourBySector[up] || sunsetHour;
                        if (endH > maxEndHour) maxEndHour = endH;
                    }
                });
            });

            const minutesUntilShade = Math.min(240, Math.max(30, Math.round((maxEndHour - checkHour) * 60)));

            return {
                isExposedNow: matchingOrients.size > 0,
                hasSouthOrWest,
                exposedLabel: Array.from(matchingOrients).join(' / '),
                minutesUntilShade
            };
        }

        // Irradiance solaire estimée (W/m²) selon statut météo
        function getSolarIrradiance() {
            const status = (envDataGlobal.sun_status || '').toLowerCase();
            if (status.includes('clear') || status.includes('sun') || status.includes('ensoleillé')) return 700;
            if (status.includes('partly') || status.includes('éclaircies')) return 350;
            return 120;
        }

        function isExteriorZone(zId, zone) {
            const id = (zId || '').toLowerCase();
            const name = (zone?.name || '').toLowerCase();
            return id.includes('exterieur') || id.includes('jardin') || id.includes('rue') ||
                   name.includes('extérieur') || name.includes('jardin') || name.includes('rue') ||
                   zone?.usages?.includes('outdoor');
        }

        function isBufferZone(zId, zone) {
            if (engine.isBufferZone) return engine.isBufferZone(zone?.name || zId, zone);
            const id = (zId || '').toLowerCase();
            const name = (zone?.name || '').toLowerCase();
            const isSolarBuf = (Array.isArray(zone?.usages) && (zone.usages.includes('veranda') || zone.usages.includes('loggia'))) ||
                id.includes('veranda') || name.includes('véranda') || name.includes('veranda') || id.includes('loggia') || name.includes('loggia');
            if (isSolarBuf) {
                const heatSys = zone?.equipment?.heating?.system || 'none';
                return !heatSys || heatSys === 'none';
            }
            return id.includes('garage') || id.includes('cave') || id.includes('cellier') || id.includes('grenier') ||
                   name.includes('garage') || name.includes('cave') || name.includes('cellier') || name.includes('grenier') ||
                   zone?.usages?.includes('buffer') || zone?.usages?.includes('unheated');
        }

        function getAbsoluteHumidity(ta, rh) {
            if (engine.calculateAbsoluteHumidity) return engine.calculateAbsoluteHumidity(ta, rh);
            const pSat = 6.112 * Math.exp((17.67 * ta) / (ta + 243.5));
            const pv = pSat * (rh / 100);
            return (216.7 * pv) / (ta + 273.15);
        }

        function getEnergyCostPerKwh(zoneConfig) {
            const energyType = zoneConfig?.equipment?.heating?.energySource || globalConfig?.mainEnergySource || 'elec_direct';
            if (engine.getEnergyRawPricePerKwh) return engine.getEnergyRawPricePerKwh(energyType);
            const rawPrices = {
                elec_direct: 0.2516,
                pac_air_eau: 0.2516,
                pac_air_air: 0.2516,
                gaz_condens: 0.1180,
                gaz_basse_temp: 0.1180,
                gaz_classique: 0.1180,
                granules: 0.0890,
                fioul: 0.1350
            };
            return rawPrices[energyType] || 0.2516;
        }

        function getGeneratorEfficiency(zoneConfig) {
            const energyType = zoneConfig?.equipment?.heating?.energySource || globalConfig?.mainEnergySource || 'elec_direct';
            if (engine.getGeneratorEfficiency) return engine.getGeneratorEfficiency(energyType);
            const efficiencies = {
                elec_direct: 1.0,
                pac_air_eau: 3.2,
                pac_air_air: 3.0,
                gaz_condens: 0.95,
                gaz_basse_temp: 0.87,
                gaz_classique: 0.78,
                granules: 0.88,
                fioul: 0.85
            };
            return efficiencies[energyType] || 1.0;
        }

        function getAvailableZonesMap() {
            const zonesMap = {};
            Object.keys(houseConfig).forEach(zId => {
                if (zId !== 'global' && !isExteriorZone(zId, houseConfig[zId])) {
                    zonesMap[zId] = houseConfig[zId].name || zId;
                }
            });
            Object.keys(donneesHabitat).forEach(roomName => {
                if (roomName.startsWith('__')) return;
                const zId = roomName.toLowerCase().replace(/[^a-z0-9]/g, '_');
                if (!isExteriorZone(zId, houseConfig[zId]) && !zonesMap[zId] && !Object.values(zonesMap).includes(roomName)) {
                    zonesMap[zId] = roomName;
                }
            });
            if (Object.keys(zonesMap).length === 0) zonesMap['salon'] = 'Salon';
            return zonesMap;
        }

        // ============================================================
        // GENERATION DES RECOMMANDATIONS CONDITIONNEES (PMV-FIRST)
        // ============================================================
        function generateRecommendationsForZone(zone, zoneId, roomData, avgHouseAhOpt = null) {
            const recs = [];
            if (isExteriorZone(zoneId, zone)) return recs;

            const isBuffer = isBufferZone(zoneId, zone);
            const isWetRoom = zone?.usages?.includes('kitchen') || zone?.usages?.includes('bath');
            const zoneName = zone ? (zone.name || zoneId) : zoneId;
            const ta = roomData ? (roomData.ta ?? 20) : 20;
            const rh = roomData ? (roomData.rh ?? 50) : 50;

            const area = parseFloat(zone?.area) || 15;
            const height = parseFloat(zone?.height) || 2.5;
            const volume = area * height;
            const tau = engine.calculateDynamicTau ? engine.calculateDynamicTau(zone) : 18;

            const params2R2C = engine.calculateZone2R2CParams ? engine.calculateZone2R2CParams(zone) : null;
            const tStruct = engine.updateStructureTemperature ? engine.updateStructureTemperature(zoneName, ta) : ta;
            const rawReserve = engine.calculateStructureReserve
                ? engine.calculateStructureReserve(tStruct, ta, volume, tau, params2R2C ? { hTotalWPerK: params2R2C.hTotal, hCiWPerK: params2R2C.hCi } : {})
                : {};

            const chargeCalories = Math.max(0, Math.min(100, Math.round(((tStruct - 15) / (22 - 15)) * 100)));
            const chargeFrigories = Math.max(0, Math.min(100, Math.round(((26 - tStruct) / (26 - 18)) * 100)));

            const reserve = {
                ...rawReserve,
                chargeCalories: isNaN(chargeCalories) ? 50 : chargeCalories,
                chargeFrigories: isNaN(chargeFrigories) ? 50 : chargeFrigories
            };

            const tExtNow = envDataGlobal.t_ext;
            const rhExtNow = envDataGlobal.rh_ext || 60;
            const ahInt = getAbsoluteHumidity(ta, rh);
            const ahExt = getAbsoluteHumidity(tExtNow, rhExtNow);
            const deltaAh = ahInt - ahExt; // > 0 : ext plus sec en HA ; < 0 : ext plus humide en HA
            const avgHouseAh = (typeof avgHouseAhOpt === 'number' && !isNaN(avgHouseAhOpt)) ? avgHouseAhOpt : ahInt;

            const dewPointExt = engine.calculateDewPoint
                ? engine.calculateDewPoint(tExtNow, rhExtNow)
                : (tExtNow - ((100 - rhExtNow) / 5));
            const eqRhExtAtTa = engine.calculateEquivalentIndoorRH
                ? engine.calculateEquivalentIndoorRH(ahExt, ta)
                : Math.min(100, Math.round((ahExt / Math.max(0.1, getAbsoluteHumidity(ta, 100))) * 100));

            const safeCondensationHeat = (dewPointExt < (tStruct - 1.5)) && (eqRhExtAtTa <= 65);
            const safeCondensationCool = (dewPointExt < (tStruct - 1.0)) && (eqRhExtAtTa <= 70);

            const mEau = Math.max(0, Math.round(Math.abs(deltaAh) * volume));
            const nbVerres = Math.max(1, Math.round(mEau / 150));
            const verresTxt = `~${nbVerres} verre${nbVerres > 1 ? 's' : ''} d'eau`;

            const tr = engine.calculateMeanRadiantTemp ? engine.calculateMeanRadiantTemp(zone, ta, tStruct) : ta;
            const vel = engine.calculateAirVelocity ? engine.calculateAirVelocity(zone, zoneName) : 0.1;
            const { met, totalClo } = engine.getBaseCloAndMet ? engine.getBaseCloAndMet(zone) : { met: 1.2, totalClo: 1.0 };

            const roomPmv = engine.calculatePMV ? engine.calculatePMV(ta, tr, vel, rh, met, totalClo) : 0;

            // PORTE D'ENTRÉE N°1 : PMV de la pièce (avec garde-fou anti-refroidissement à froid)
            const isColdPmv = roomPmv < -0.25;
            const isHotPmv = (roomPmv > 0.30) && (ta >= 22.0 || tStruct >= 22.5);
            const isNeutralPmv = !isColdPmv && !isHotPmv;

            // Seuils existants pour les actionnables Tenue / Chauffage / Brasseur / Clim (conservés intacts)
            const needsHeat = roomPmv < -0.4;
            const needsCooling = roomPmv > 0.4;

            // La nuit, jamais d'ensoleillement direct. Si les 2 sondes extérieures (Jardin + Rue) sont fraîches, elles priment sur l'API météo.
            const effOutNow = (engine.getEffectiveOutdoorAir ? engine.getEffectiveOutdoorAir() : null);
            const hasOutdoorDuoNow = Boolean(
                (effOutNow && effOutNow.hasOutdoorDuo) ||
                (!effOutNow && typeof envDataGlobal.t_ext_garden === 'number' && typeof envDataGlobal.t_ext_street === 'number')
            );
            const duoDeltaNow = (effOutNow && typeof effOutNow.deltaSun === 'number')
                ? effOutNow.deltaSun
                : (envDataGlobal.delta_t_sun || 0);
            const isSunny = !isNight && (
                hasOutdoorDuoNow
                    ? (duoDeltaNow >= 2.0)
                    : (
                        (envDataGlobal.sun_status || '').toLowerCase().includes('clear') ||
                        (envDataGlobal.sun_status || '').toLowerCase().includes('sun') ||
                        duoDeltaNow >= 2.0
                    )
            );
            const solarExp = getZoneSolarExposure(zone, currentHour, false);
            const solarExpDay = getZoneSolarExposure(zone, currentHour, true);

            const winSummary = engine.getOpenableWindowsSummary ? engine.getOpenableWindowsSummary(zone) : {
                count: (Array.isArray(zone?.windows) ? zone.windows.filter(w => w && w.vent && w.vent !== 'fixe' && w.vent !== 'fixed').length : 0),
                hasCrossVent: false,
                orientLabels: []
            };
            const canOpenWindows = winSummary.count > 0;
            const openableWinCount = winSummary.count;
            const mainVentType = zone?.windows?.find(w => w.vent && w.vent !== 'fixe' && w.vent !== 'fixed')?.vent || 'battante';

            const shutterCaps = engine.getShutterCapabilities ? engine.getShutterCapabilities(zone) : (() => {
                const isolatingExtTypes = ['roulant_pvc', 'roulant_metal', 'battant_bois', 'persienne'];
                const solarOnlyExtTypes = ['store_banne'];
                const intTypes = ['rideau_interieur', 'store_interieur'];
                const wins = Array.isArray(zone?.windows) ? zone.windows : [];
                let hasIsolatingExt = false;
                let hasSolarOnlyExt = false;
                let hasInterior = false;
                wins.forEach(w => {
                    if (!w || !w.shutter || w.shutter === 'aucun') return;
                    if (isolatingExtTypes.includes(w.shutter)) hasIsolatingExt = true;
                    else if (solarOnlyExtTypes.includes(w.shutter)) hasSolarOnlyExt = true;
                    else if (intTypes.includes(w.shutter)) hasInterior = true;
                });
                return {
                    hasIsolatingExt,
                    hasSolarOnlyExt,
                    hasInterior,
                    hasSolarProtection: hasIsolatingExt || hasSolarOnlyExt || hasInterior,
                    hasNightInsulation: hasIsolatingExt || hasInterior,
                    solarReductionFactor: hasIsolatingExt ? 0.88 : (hasSolarOnlyExt ? 0.80 : (hasInterior ? 0.35 : 0.0))
                };
            })();

            const hasExteriorShutters = shutterCaps.hasIsolatingExt || shutterCaps.hasSolarOnlyExt;
            const hasInteriorCurtains = shutterCaps.hasInterior;
            const hasSolarProtection = shutterCaps.hasSolarProtection;
            const hasNightInsulation = shutterCaps.hasNightInsulation;
            const assumedShutter = getAssumedShutterState(zoneId, zoneName, roomData);

            const protName = shutterCaps.hasIsolatingExt
                ? (hasInteriorCurtains ? 'les volets et rideaux' : 'les volets')
                : (shutterCaps.hasSolarOnlyExt ? 'le store banne' : 'les rideaux / stores');
            const nightProtName = shutterCaps.hasIsolatingExt
                ? (hasInteriorCurtains ? 'les volets et rideaux' : 'les volets')
                : 'les rideaux / stores';

            // VMC réellement actionnable par l'occupant (marche forcée ou trappe réglable)
            const vmcSys = zone?.equipment?.vmcSystem || 'none';
            const vmcType = zone?.equipment?.vmcType || 'none';
            const hasActionableVmc = (vmcSys === 'marche_forcee' || vmcSys === 'trappe');
            const vmcActionLabel = (vmcSys === 'trappe') ? 'Ouvrir la bouche/trappe VMC' : 'Activer la VMC (marche forcée)';
            const vmcReduceLabel = (vmcSys === 'trappe') ? 'Réduire la trappe VMC au minimal' : 'Couper la marche forcée VMC (Débit minimal)';
            const isDoubleFlux = (vmcType === 'df_eff');

            const heatingSys = zone?.equipment?.heating?.system || 'none';
            const hasHeating = heatingSys !== 'none' && heatingSys !== 'aucun';
            const heatingRegs = Array.isArray(zone?.equipment?.heating?.regulation) ? zone.equipment.heating.regulation : [];
            const regDeviceLabel = heatingRegs.includes('thermostatic_valve')
                ? 'le robinet thermostatique'
                : (heatingRegs.includes('thermostat_central') ? 'le thermostat central' : 'la consigne de chauffage');

            const coolingSys = zone?.equipment?.cooling?.system || 'aucun';
            const hasCooling = coolingSys !== 'aucun' && coolingSys !== 'none';
            const fanSys = zone?.equipment?.fanSystem || 'aucun';
            const hasFan = fanSys !== 'aucun' && fanSys !== 'none';
            const hasRoofWin = Array.isArray(zone?.windows) && zone.windows.some(w => w.tilt === 'inclinee' || w.tilt === 'horizontale');

            // Paramètres physiques 2R2C réels de la pièce
            const hTotalRoomWPerK = (params2R2C && params2R2C.hTotal > 0) ? params2R2C.hTotal : (volume * 0.75);
            const glassUMap = { single: 5.7, double_old: 2.8, double_standard: 1.5, double_recent: 1.2, triple: 0.7 };
            const shutterDeltaRMap = {
                roulant_pvc: 0.22,
                battant_bois: 0.20,
                roulant_metal: 0.15,
                persienne: 0.12,
                store_banne: 0.0,
                rideau_interieur: 0.09,
                store_interieur: 0.07
            };

            let realWindowAreaM2 = 0;
            let deltaHShuttersWPerK = 0;
            if (Array.isArray(zone?.windows)) {
                zone.windows.forEach(w => {
                    const wA = parseFloat(w.area) || 0;
                    if (wA <= 0) return;
                    realWindowAreaM2 += wA;
                    const uW = glassUMap[w.glass] || 1.5;
                    const dR = shutterDeltaRMap[w.shutter] !== undefined ? shutterDeltaRMap[w.shutter] : (w.shutter && w.shutter !== 'aucun' ? 0.15 : 0);
                    if (dR > 0) {
                        const uClosed = 1 / ((1 / uW) + dR);
                        deltaHShuttersWPerK += wA * Math.max(0.15, uW - uClosed);
                    }
                });
            } else if (!zone) {
                realWindowAreaM2 = area * 0.16;
                deltaHShuttersWPerK = realWindowAreaM2 * 0.35;
            }

            // Métadonnées visuelles de l'actionnable équipé pour l'affichage direct (Thème sombre)
            function getActionableVisualMeta(actionKey) {
                const map = {
                    open_win_humidity:    { icon: '🪟', equip: 'FENÊTRE', bg: 'rgba(14, 165, 233, 0.15)', color: '#7DD3FC', border: 'rgba(56, 189, 248, 0.35)' },
                    open_win_humidify:    { icon: '💧', equip: 'FENÊTRE', bg: 'rgba(6, 182, 212, 0.15)', color: '#67E8F9', border: 'rgba(34, 211, 238, 0.35)' },
                    free_cooling:         { icon: '🪟', equip: 'FENÊTRES', bg: 'rgba(59, 130, 246, 0.16)', color: '#93C5FD', border: 'rgba(96, 165, 250, 0.35)' },
                    free_heating:         { icon: '☀️', equip: 'FENÊTRES', bg: 'rgba(249, 115, 22, 0.16)', color: '#FDBA74', border: 'rgba(251, 146, 60, 0.38)' },
                    wall_precool:         { icon: '🌙', equip: 'FENÊTRES (PAROIS)', bg: 'rgba(99, 102, 241, 0.18)', color: '#A5B4FC', border: 'rgba(129, 140, 248, 0.38)' },
                    wall_preheat:         { icon: '🧱', equip: 'FENÊTRES (PAROIS)', bg: 'rgba(245, 158, 11, 0.16)', color: '#FCD34D', border: 'rgba(251, 191, 36, 0.38)' },
                    vmc_boost:            { icon: '🌀', equip: 'VMC PILOTABLE', bg: 'rgba(20, 184, 166, 0.16)', color: '#5EEAD4', border: 'rgba(45, 212, 191, 0.35)' },
                    vmc_reduce:           { icon: '🌀', equip: 'VMC PILOTABLE', bg: 'rgba(16, 185, 129, 0.14)', color: '#6EE7B7', border: 'rgba(52, 211, 153, 0.35)' },
                    vmc_reduce_cold:      { icon: '🌀', equip: 'VMC PILOTABLE', bg: 'rgba(16, 185, 129, 0.14)', color: '#6EE7B7', border: 'rgba(52, 211, 153, 0.35)' },
                    vmc_humidify:         { icon: '🌀', equip: 'VMC PILOTABLE', bg: 'rgba(14, 165, 233, 0.15)', color: '#7DD3FC', border: 'rgba(56, 189, 248, 0.35)' },
                    vmc_night_cool:       { icon: '🌀', equip: 'VMC NOCTURNE', bg: 'rgba(59, 130, 246, 0.16)', color: '#93C5FD', border: 'rgba(96, 165, 250, 0.35)' },
                    shutter_close:        { icon: '🛡️', equip: 'VOLETS / STORES', bg: 'rgba(245, 158, 11, 0.16)', color: '#FCD34D', border: 'rgba(251, 191, 36, 0.38)' },
                    shutter_reopen_shade: { icon: '🌤️', equip: 'VOLETS / STORES', bg: 'rgba(234, 179, 8, 0.16)', color: '#FDE047', border: 'rgba(250, 204, 21, 0.35)' },
                    shutter_open_night:   { icon: '🌬️', equip: 'VOLETS', bg: 'rgba(14, 165, 233, 0.15)', color: '#7DD3FC', border: 'rgba(56, 189, 248, 0.35)' },
                    anticipate_sun:       { icon: '🛡️', equip: 'VOLETS / STORES', bg: 'rgba(249, 115, 22, 0.16)', color: '#FDBA74', border: 'rgba(251, 146, 60, 0.38)' },
                    sun_heat:             { icon: '☀️', equip: 'VOLETS / RIDEAUX', bg: 'rgba(234, 179, 8, 0.16)', color: '#FDE047', border: 'rgba(250, 204, 21, 0.35)' },
                    shutter_close_night:  { icon: '🌙', equip: 'VOLETS', bg: 'rgba(99, 102, 241, 0.18)', color: '#A5B4FC', border: 'rgba(129, 140, 248, 0.38)' },
                    thermal_curtain:      { icon: '🪟', equip: 'RIDEAUX ÉPAIS', bg: 'rgba(139, 92, 246, 0.18)', color: '#C4B5FD', border: 'rgba(167, 139, 250, 0.38)' },
                    heating_boost:        { icon: '🔥', equip: 'CHAUFFAGE', bg: 'rgba(239, 68, 68, 0.16)', color: '#FCA5A5', border: 'rgba(248, 113, 113, 0.35)' },
                    heating_trim:         { icon: '🌡️', equip: 'CHAUFFAGE', bg: 'rgba(16, 185, 129, 0.15)', color: '#6EE7B7', border: 'rgba(52, 211, 153, 0.35)' },
                    heating_inertia_cut:  { icon: '♨️', equip: 'INERTIE CHAUFF.', bg: 'rgba(245, 158, 11, 0.16)', color: '#FCD34D', border: 'rgba(251, 191, 36, 0.38)' },
                    heating_setback_night:{ icon: '🌙', equip: 'RÉDUIT NUIT', bg: 'rgba(99, 102, 241, 0.18)', color: '#A5B4FC', border: 'rgba(129, 140, 248, 0.38)' },
                    cooling_eco_guard:    { icon: '❄️', equip: 'CLIMATISATION', bg: 'rgba(14, 165, 233, 0.15)', color: '#7DD3FC', border: 'rgba(56, 189, 248, 0.35)' },
                    fan_assist:           { icon: '💨', equip: 'BRASSEUR D\'AIR', bg: 'rgba(14, 165, 233, 0.15)', color: '#7DD3FC', border: 'rgba(56, 189, 248, 0.35)' }
                };
                return map[actionKey] || { icon: '⚙️', equip: 'ÉQUIPEMENT', bg: 'rgba(30, 41, 59, 0.85)', color: '#CBD5E1', border: '#334155' };
            }

            // Résolution numérique exacte par dichotomie Fanger ISO 7730 :
            // Trouve l'écart exact de température opérative ΔT_op (en °C) que le système de chauffage/clim
            // devrait produire dans CETTE pièce pour obtenir le même gain de PMV qu'une action passive.
            function solveFangerEquivalentDeltaT(targetPmv, currentPmvVal) {
                if (!engine.calculatePMV) return Math.abs(targetPmv - currentPmvVal) * 2.1;
                const targetDiff = targetPmv - currentPmvVal;
                if (Math.abs(targetDiff) < 0.01) return 0.15;
                let low = -5.0, high = 5.0;
                for (let iter = 0; iter < 12; iter++) {
                    const mid = 0.5 * (low + high);
                    const pMid = engine.calculatePMV(ta + mid, tr + mid, vel, rh, met, totalClo);
                    if (pMid < targetPmv) low = mid;
                    else high = mid;
                }
                return Math.max(0.15, Math.abs(0.5 * (low + high)));
            }

            // Calcul dynamique de la durée restante d'occupation active de la pièce selon son usage réel et sa constante d'inertie τ
            function getDynamicOccupationHours() {
                const usages = Array.isArray(zone?.usages) ? zone.usages : [];
                let endOccHour = 22.5;
                if (usages.includes('office') && !usages.includes('living') && !usages.includes('bedroom')) {
                    endOccHour = 19.0;
                } else if (usages.includes('kitchen') && !usages.includes('living')) {
                    endOccHour = 21.5;
                } else if (usages.includes('bath')) {
                    endOccHour = currentHour + 2.0;
                }
                const rawRem = (currentHour < endOccHour) ? (endOccHour - currentHour) : 3.5;
                // Borné par la constante de temps dynamique τ (2R2C) de la pièce
                return parseFloat(Math.min(tau * 0.45, Math.max(1.5, Math.min(10.0, rawRem))).toFixed(1));
            }

            // Intégration horaire astronomique et météo réelle de la nuit en heures fractionnaires (décroît continûment selon l'heure de consultation)
            function integrateNightDegreeHours(fromNowIfNight = true) {
                const nightLen = Math.max(6.0, (24 - sunsetFloat) + sunriseFloat);
                const effNightHours = (fromNowIfNight && isNight)
                    ? (nowFloat >= sunsetFloat ? ((24 - nowFloat) + sunriseFloat) : Math.max(0.5, sunriseFloat - nowFloat))
                    : nightLen;
                let sumDeltaT = 0;
                const forecastArr = Array.isArray(window.futureHourlyForecast) ? window.futureHourlyForecast : [];
                const fullHours = Math.floor(effNightHours);
                const fracTail = effNightHours - fullHours;
                const totalSteps = fullHours + (fracTail > 0.01 ? 1 : 0);
                for (let h = 0; h < totalSteps; h++) {
                    const weight = (h < fullHours) ? 1.0 : fracTail;
                    const slot = forecastArr[h];
                    const nightProg = (h + weight * 0.5) / Math.max(0.5, effNightHours);
                    const tExtH = (slot && typeof slot.temp === 'number')
                        ? slot.temp
                        : (envDataGlobal.t_ext - ((envDataGlobal.t_ext - tExtMinDay) * Math.sin(nightProg * Math.PI * 0.5)));
                    sumDeltaT += Math.max(1.0, ta - tExtH) * weight;
                }
                return { nightHours: parseFloat(effNightHours.toFixed(1)), degreeHours: sumDeltaT, avgDeltaT: sumDeltaT / Math.max(0.5, effNightHours) };
            }

            // Intégration horaire astronomique des apports solaires restants sur les vitrages orientés de CETTE pièce jusqu'au coucher du soleil
            function integrateRemainingSolarWh() {
                const startH = isNight ? sunriseHour : Math.max(sunriseHour, currentHour);
                const remSunH = Math.max(1.0, sunsetHour - startH);
                const dayLen = Math.max(6.0, sunsetHour - sunriseHour);
                let totalWh = 0;
                for (let h = startH; h < sunsetHour; h++) {
                    const sinElev = Math.max(0.20, Math.sin(((h - sunriseHour + 0.5) / dayLen) * Math.PI));
                    // Facteur d'azimut selon les orientations réelles des fenêtres de la pièce à l'heure h
                    const expAtH = getZoneSolarExposure(zone, h, false);
                    const azimFactor = expAtH.isExposedNow ? 1.0 : 0.35;
                    let powerAtHW = 0;
                    if (engine.calculateWindowSolarGainW) {
                        powerAtHW = engine.calculateWindowSolarGainW(zone, true, sinElev * azimFactor).totalW;
                    } else {
                        powerAtHW = realWindowAreaM2 * getSolarIrradiance() * 0.52 * sinElev * azimFactor;
                    }
                    totalWh += Math.max(40, powerAtHW);
                }
                return { remSunHours: remSunH, totalSolarWh: totalWh, avgPowerW: Math.round(totalWh / remSunH) };
            }

            // Calcul physique 2R2C & Fanger 100% spécifique à la pièce (zéro constante arbitraire)
            function computeUnitImpactForAction(actionKey, isAnticipatedOpt = false) {
                const baseState = { ta, tr, vel, rh, met, clo: totalClo, reactivityFactor: 1.0, zoneConfig: zone };
                const simRes = engine.evaluateSimulatedPMV
                    ? engine.evaluateSimulatedPMV(baseState, [actionKey], envDataGlobal, zone)
                    : { pmv: roomPmv, simTa: ta, simTr: tr, simVel: vel, simRh: rh, simClo: totalClo };

                const rawImprovement = Math.abs(roomPmv) - Math.abs(simRes.pmv);
                const deltaPmv100 = Math.max(0.05, parseFloat(Math.abs(rawImprovement || (simRes.pmv - roomPmv)).toFixed(2)));

                const etaGen = getGeneratorEfficiency(zone);
                const costPerKwh = getEnergyCostPerKwh(zone);
                const eerClim = 3.0;
                const deltaTExtNow = Math.max(1.5, ta - envDataGlobal.t_ext);
                const occHours = getDynamicOccupationHours();
                const cCoupledWhPerK = (volume * 3.5) + ((params2R2C?.cMassWhPerK || (area * 45)) * ((params2R2C?.hCi || 100) / Math.max(100, (params2R2C?.hCi || 100) + hTotalRoomWPerK)));

                let kwh100 = 0;
                let physicsProof = "";

                if (actionKey === 'sun_heat') {
                    const solInt = integrateRemainingSolarWh();
                    kwh100 = (solInt.totalSolarWh / 1000) / etaGen;
                    physicsProof = `Vitrages ${realWindowAreaM2.toFixed(1)} m² (${solInt.avgPowerW} W solaires moyens × ${solInt.remSunHours}h jusqu'à ${sunsetHour}h, η=${etaGen.toFixed(1)})`;
                } else if (actionKey === 'shutter_close_night' || actionKey === 'thermal_curtain') {
                    const nightInt = integrateNightDegreeHours(!isAnticipatedOpt);
                    const effDeltaH = Math.max(0.4, deltaHShuttersWPerK);
                    kwh100 = ((effDeltaH * nightInt.degreeHours) / 1000) / etaGen;
                    const dTmrGain = Math.max(0.08, simRes.simTr - tr);
                    const fromTxt = isAnticipatedOpt ? `valable à partir de ${sunsetDisplayStr} (sans priver du soleil de la journée), ` : '';
                    physicsProof = `${fromTxt}ΔH_volets = ${effDeltaH.toFixed(2)} W/K sur ${realWindowAreaM2.toFixed(1)} m² vitrés × ${nightInt.nightHours}h de nuit (ΔT_moy ${nightInt.avgDeltaT.toFixed(1)}°C, +${dTmrGain.toFixed(2)}°C Tmr)`;
                } else if (actionKey === 'shutter_close' || actionKey === 'anticipate_sun') {
                    const solInt = integrateRemainingSolarWh();
                    const sFactor = Math.max(0.30, shutterCaps.solarReductionFactor || 0.80);
                    kwh100 = ((solInt.totalSolarWh * sFactor) / 1000) / eerClim;
                    physicsProof = `Blocage ${Math.round(sFactor * 100)}% de ${solInt.avgPowerW} W solaires sur ${realWindowAreaM2.toFixed(1)} m² pendant ${solInt.remSunHours}h (EER ${eerClim.toFixed(1)})`;
                } else if (actionKey === 'shutter_reopen_shade' || actionKey === 'shutter_open_night') {
                    const nightInt = integrateNightDegreeHours(true);
                    const radReleaseH = actionKey === 'shutter_open_night' ? Math.min(8, nightInt.nightHours) : 2.5;
                    const effDeltaH = Math.max(0.4, deltaHShuttersWPerK);
                    const deltaTRel = Math.max(1.0, ta - tExtNow);
                    kwh100 = ((effDeltaH * deltaTRel * radReleaseH) / 1000) / eerClim;
                    physicsProof = `Libération vitrage ΔH=${effDeltaH.toFixed(2)} W/K × ΔT=${deltaTRel.toFixed(1)}°C × ${radReleaseH}h (EER ${eerClim.toFixed(1)})`;
                } else if (actionKey === 'open_win_humidity' || actionKey === 'vmc_boost') {
                    const ventCalc = (engine.calculateDifferentialVentilation)
                        ? engine.calculateDifferentialVentilation(zone, roomData, envDataGlobal)
                        : { optimalDurationMin: 6, qWindowM3h: 220, waterMassGrams: mEau };
                    const purgeMin = ventCalc.optimalDurationMin || 6;
                    const qFlow = (actionKey === 'open_win_humidity')
                        ? (ventCalc.qWindowM3h || 220)
                        : Math.max(45, (params2R2C?.hVentilation || 15) / 0.34 * 1.8);
                    const dfLossFactor = (actionKey === 'vmc_boost' && isDoubleFlux) ? 0.15 : 1.0;
                    // Comparaison physique entre la purge contrôlée (1 vol en purgeMin) et une dérive aéraulique/hygrométrique sur le cycle
                    const avoidedDriftHours = parseFloat(Math.max(0.6, (purgeMin / 60) * 12.0).toFixed(2));
                    const latentAndSensibleWh = 0.34 * Math.min(qFlow * (purgeMin / 60) * 1.4, volume * 1.6) * deltaTExtNow * avoidedDriftHours * dfLossFactor;
                    kwh100 = (latentAndSensibleWh / 1000) / etaGen;
                    const ventTag = (actionKey === 'open_win_humidity' && ventCalc.venturi?.isVenturiActive) ? `, Effet Venturi ×${ventCalc.venturi.factor}` : '';
                    physicsProof = `Débit EN 16798-7 : ${Math.round(qFlow)} m³/h (${purgeMin} min, HA ${ahInt.toFixed(1)}→${ahExt.toFixed(1)} g/m³, ΔT=${deltaTExtNow.toFixed(1)}°C${actionKey === 'vmc_boost' && isDoubleFlux ? ', DF 85%' : ''}${ventTag})`;
                } else if (actionKey === 'open_win_humidify' || actionKey === 'vmc_humidify') {
                    const ventCalc = (engine.calculateDifferentialVentilation)
                        ? engine.calculateDifferentialVentilation(zone, roomData, envDataGlobal)
                        : { optimalDurationMin: 8, qWindowM3h: 180 };
                    const durMin = ventCalc.optimalDurationMin || 8;
                    const qFlow = (actionKey === 'open_win_humidify')
                        ? (ventCalc.qWindowM3h || 180)
                        : Math.max(40, (params2R2C?.hVentilation || 15) / 0.34 * 1.4);
                    const dTempSign = tExtNow - ta;
                    const sensibleWh = 0.34 * qFlow * (durMin / 60) * dTempSign * (actionKey === 'vmc_humidify' && isDoubleFlux ? 0.15 : 1.0);
                    const motorKwh = (actionKey === 'vmc_humidify') ? (0.035 * (durMin / 60)) : 0;
                    kwh100 = parseFloat((((sensibleWh / 1000) / etaGen) - motorKwh).toFixed(2));
                    physicsProof = `Apport HA +${Math.abs(deltaAh).toFixed(1)} g/m³ (${durMin} min à ${Math.round(qFlow)} m³/h, HR ${rh}%→${simRes.simRh}%)`;
                } else if (actionKey === 'vmc_reduce' || actionKey === 'vmc_reduce_cold') {
                    const hVentNow = (params2R2C && params2R2C.hVentilation > 0) ? params2R2C.hVentilation : (0.34 * volume * 0.6);
                    const dfFactor = isDoubleFlux ? 0.15 : 1.0;
                    const deltaHVentSaved = hVentNow * 0.45 * dfFactor;
                    const dTAbs = Math.max(1.5, Math.abs(ta - tExtNow));
                    const divEff = (tExtNow > ta) ? eerClim : etaGen;
                    kwh100 = ((deltaHVentSaved * dTAbs * occHours) / 1000) / divEff;
                    physicsProof = `Réduction débit VMC (-${Math.round(deltaHVentSaved / 0.34)} m³/h, ΔH=${deltaHVentSaved.toFixed(1)} W/K) × ΔT=${dTAbs.toFixed(1)}°C × ${occHours}h`;
                } else if (actionKey === 'vmc_night_cool') {
                    const deltaQVmc = Math.max(40, ((params2R2C?.hVentilation || 15) / 0.34) * 0.8);
                    const dTCool = Math.max(2.0, ta - tExtNow);
                    const coolH = 3.0;
                    const motorKwh = 0.035 * coolH;
                    kwh100 = Math.max(0.05, (((0.34 * deltaQVmc * dTCool * coolH) / 1000) / eerClim) - motorKwh);
                    physicsProof = `Sur-débit VMC nocturne +${Math.round(deltaQVmc)} m³/h × ΔT=${dTCool.toFixed(1)}°C × ${coolH}h (déduit 35W moteur)`;
                } else if (actionKey === 'free_heating') {
                    const ventCalc = (engine.calculateDifferentialVentilation)
                        ? engine.calculateDifferentialVentilation(zone, roomData, envDataGlobal)
                        : { qWindowM3h: 220 };
                    const qWin = ventCalc.qWindowM3h || 220;
                    const deltaTHeat = Math.max(1.5, tExtNow - ta);
                    const heatDurH = 1.0;
                    kwh100 = ((0.34 * qWin * deltaTHeat * heatDurH) / 1000) / etaGen;
                    physicsProof = `Apport gratuit ${Math.round(qWin)} m³/h × ΔT=+${deltaTHeat.toFixed(1)}°C × ${heatDurH}h (η=${etaGen.toFixed(1)})`;
                } else if (actionKey === 'wall_preheat') {
                    const cMassWh = params2R2C?.cMassWhPerK || (area * 45);
                    const dTmGain = Math.min(1.5, Math.max(0.4, Math.max(1.5, (forecast48h.tExtMax24h - tStruct)) * 0.35));
                    kwh100 = ((cMassWh * dTmGain) / 1000) / etaGen;
                    physicsProof = `Pré-charge parois (${Math.round(cMassWh)} Wh/K × +${dTmGain.toFixed(2)}°C sur masse Tm ${tStruct.toFixed(1)}°C, η=${etaGen.toFixed(1)})`;
                } else if (actionKey === 'wall_precool') {
                    const cMassWh = params2R2C?.cMassWhPerK || (area * 45);
                    const dTmLoss = Math.min(1.8, Math.max(0.5, Math.max(1.5, (tStruct - forecast48h.tExtMin24h)) * 0.35));
                    kwh100 = ((cMassWh * dTmLoss) / 1000) / eerClim;
                    physicsProof = `Décharge parois (${Math.round(cMassWh)} Wh/K × -${dTmLoss.toFixed(2)}°C sur masse Tm ${tStruct.toFixed(1)}°C, EER ${eerClim.toFixed(1)})`;
                } else if (actionKey === 'free_cooling') {
                    const ventCalc = (engine.calculateDifferentialVentilation)
                        ? engine.calculateDifferentialVentilation(zone, roomData, envDataGlobal)
                        : { qWindowM3h: 240 };
                    const qWin = ventCalc.qWindowM3h || 240;
                    const deltaTCool = Math.max(1.0, ta - tExtNow);
                    const coolDurH = (tStruct >= 23.5) ? 2.5 : 1.2;
                    kwh100 = ((0.34 * qWin * deltaTCool * coolDurH) / 1000) / eerClim;
                    physicsProof = `Tirage naturel ${Math.round(qWin)} m³/h × ΔT=${deltaTCool.toFixed(1)}°C × ${coolDurH}h (EER ${eerClim.toFixed(1)})`;
                } else if (actionKey === 'heating_boost') {
                    const dTopBoost = Math.max(0.45, ((simRes.simTa - ta) + (simRes.simTr - tr)) * 0.5);
                    const boostWh = (cCoupledWhPerK * dTopBoost * 0.45) + (hTotalRoomWPerK * dTopBoost * occHours);
                    kwh100 = -((boostWh / 1000) / etaGen);
                    physicsProof = `Appoint +${dTopBoost.toFixed(2)}°C : relance (${Math.round(cCoupledWhPerK)} Wh/K) + maintien H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) sur ${occHours}h (η=${etaGen.toFixed(2)})`;
                } else if (actionKey === 'heating_trim') {
                    const excessTa = Math.max(0.6, (ta > 20.5 ? (ta - 20.0) : 0.8) + Math.max(0, (tStruct - 20.0) * 0.35));
                    const durInertiaH = parseFloat(Math.min(10.0, Math.max(3.0, tau * 0.35)).toFixed(1));
                    kwh100 = ((hTotalRoomWPerK * excessTa * durInertiaH) / 1000) / etaGen;
                    physicsProof = `Écrêtage -1°C : H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) × ΔT=${excessTa.toFixed(2)}°C × ${durInertiaH}h (τ=${tau.toFixed(0)}h, η=${etaGen.toFixed(2)})`;
                } else if (actionKey === 'heating_inertia_cut') {
                    const dOverheatAvoided = Math.max(0.5, (18.0 / Math.max(10.0, tau)) * 0.75);
                    const slabHours = parseFloat(Math.min(8.0, Math.max(3.5, tau * 0.25)).toFixed(1));
                    kwh100 = ((hTotalRoomWPerK * dOverheatAvoided * slabHours) / 1000) / etaGen;
                    physicsProof = `Anticipation émetteur lourd (τ=${tau.toFixed(0)}h) évitant +${dOverheatAvoided.toFixed(2)}°C × H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) sur ${slabHours}h`;
                } else if (actionKey === 'heating_setback_night') {
                    const nightInt = integrateNightDegreeHours(false);
                    const deltaSleep = Math.max(0.8, ta - 17.8);
                    kwh100 = ((hTotalRoomWPerK * deltaSleep * nightInt.nightHours) / 1000) / etaGen;
                    physicsProof = `Réduit nuit (-${deltaSleep.toFixed(1)}°C vers 17,8°C) × H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) × ${nightInt.nightHours}h de nuit`;
                } else if (actionKey === 'cooling_eco_guard') {
                    const deltaCoolSetpoint = Math.max(1.0, 26.0 - Math.min(25.0, ta));
                    kwh100 = ((hTotalRoomWPerK * deltaCoolSetpoint * occHours) / 1000) / eerClim;
                    physicsProof = `Consigne clim éco (écart ≤6°C) : H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) × ${deltaCoolSetpoint.toFixed(1)}°C × ${occHours}h (EER ${eerClim.toFixed(1)})`;
                } else if (actionKey === 'fan_assist') {
                    const dTopEquiv = solveFangerEquivalentDeltaT(simRes.pmv, roomPmv);
                    const fanElecKwh = 0.025 * occHours;
                    kwh100 = Math.max(0.05, (((hTotalRoomWPerK * dTopEquiv * occHours) / 1000) / eerClim) - fanElecKwh);
                    physicsProof = `Brassage d'air +${(simRes.simVel - vel).toFixed(2)} m/s ≡ -${dTopEquiv.toFixed(2)}°C Fanger × H_2R2C (${hTotalRoomWPerK.toFixed(1)} W/K) sur ${occHours}h (déduit 25W)`;
                }

                return {
                    deltaPmv100: parseFloat(deltaPmv100.toFixed(2)),
                    kwh100: parseFloat(kwh100.toFixed(2)),
                    eur100: parseFloat((kwh100 * costPerKwh).toFixed(2)),
                    physicsProof: physicsProof
                };
            }

            // Helper unifié d'enregistrement avec cycle de vie, occurrence, dépréciation temporelle et visuel d'actionnable
            function pushRec(recData) {
                const baseId = recData.id;
                const occInfo = resolveOccurrenceForRec(baseId, recData.actionKey);
                if (!occInfo.shouldEmit) return;

                const finalId = occInfo.id;
                const occurrence = occInfo.occurrence;

                let displayTitle = recData.title;
                if (occurrence > 1) {
                    displayTitle += ` (🔁 ${occurrence}ᵉ intervention)`;
                }

                const isAntic = (recData.timing === 'anticipated' || recData.level === 2);
                const unitImpact = computeUnitImpactForAction(recData.actionKey, isAntic);
                const visualMeta = getActionableVisualMeta(recData.actionKey);

                const rawDurMin = recData.timerDurationMin || recData.ventDurationMin || 0;
                const durFactor = (rawDurMin > 0 && window.SolsticeInsights && typeof window.SolsticeInsights.getLearnedDurationFactor === 'function')
                    ? window.SolsticeInsights.getLearnedDurationFactor(zoneName, recData.actionKey)
                    : 1.0;
                const scaledDurMin = rawDurMin > 0 ? Math.max(3, Math.round(rawDurMin * durFactor)) : 0;

                // Horizon de maintien vendu pour le calcul des gains (garde-fou anti-annulation)
                let expectedDurationMin = scaledDurMin;
                if (recData.actionKey === 'sun_heat') {
                    const solIntH = integrateRemainingSolarWh().remSunHours || 2;
                    expectedDurationMin = Math.max(60, Math.round(solIntH * 60));
                } else if (recData.actionKey === 'shutter_close_night' || recData.actionKey === 'thermal_curtain') {
                    const nightH = integrateNightDegreeHours(!isAntic).nightHours || 10;
                    expectedDurationMin = Math.max(180, Math.round(nightH * 60));
                } else if (recData.actionKey === 'shutter_close' || recData.actionKey === 'anticipate_sun') {
                    const solIntH = integrateRemainingSolarWh().remSunHours || 2;
                    expectedDurationMin = Math.max(60, Math.round(solIntH * 60));
                }

                let appearedAt = Date.now();
                if (lifecycleState.recos[finalId]) {
                    appearedAt = lifecycleState.recos[finalId].appearedAt || appearedAt;
                    lifecycleState.recos[finalId].unitImpact = unitImpact;
                    lifecycleState.recos[finalId].visualMeta = visualMeta;
                    lifecycleState.recos[finalId].title = displayTitle;
                    lifecycleState.recos[finalId].text = recData.text;
                    lifecycleState.recos[finalId].ventDurationMin = scaledDurMin || lifecycleState.recos[finalId].ventDurationMin || 0;
                    lifecycleState.recos[finalId].timerDurationMin = scaledDurMin || lifecycleState.recos[finalId].timerDurationMin || 0;
                    lifecycleState.recos[finalId].expectedDurationMin = expectedDurationMin;
                } else {
                    lifecycleState.recos[finalId] = {
                        id: finalId,
                        baseId: baseId,
                        occurrence: occurrence,
                        actionKey: recData.actionKey,
                        zoneId: recData.zoneId,
                        zoneName: recData.zoneName,
                        title: displayTitle,
                        text: recData.text,
                        level: recData.level,
                        timing: recData.timing,
                        type: recData.type,
                        impactWeight: recData.impactWeight,
                        appearedAt: appearedAt,
                        completedAt: null,
                        status: 'active',
                        nbVerres: recData.nbVerres || 0,
                        ventDurationMin: scaledDurMin,
                        timerDurationMin: scaledDurMin,
                        expectedDurationMin: expectedDurationMin,
                        unitImpact: unitImpact,
                        visualMeta: visualMeta
                    };
                }

                const timeInfo = getActionTimeInfo({ ...recData, appearedAt }, lifecycleState.recos[finalId]);

                recs.push({
                    ...recData,
                    id: finalId,
                    baseId: baseId,
                    occurrence: occurrence,
                    title: displayTitle,
                    appearedAt: appearedAt,
                    timeInfo: timeInfo,
                    unitImpact: unitImpact,
                    visualMeta: visualMeta,
                    ventDurationMin: scaledDurMin,
                    timerDurationMin: scaledDurMin
                });
            }

            // =========================================================================
            // CATALOGUE D'ACTIONS UNIFIÉ PMV-FIRST (ZÉRO DOUBLON — 3 ACTIONNABLES COUPLÉS)
            // =========================================================================
            const vent = (engine.calculateDifferentialVentilation ? engine.calculateDifferentialVentilation(zone, roomData, envDataGlobal) : null) || {
                status: (rh > 60 && deltaAh >= 0.4 && ahExt < ahInt) ? 'recommended_dry' : (ahExt >= ahInt ? 'blocked_humid' : 'comfort'),
                verresTxt,
                nbVerres,
                mEau,
                optimalDurationMin: (mainVentType === 'oscillante' || mainVentType === 'oscillo_battante' || mainVentType === 'partial') ? 12 : 6,
                openableCount: openableWinCount,
                recommendedWindowCount: openableWinCount > 0 ? 1 : 0,
                hasCrossVent: winSummary.hasCrossVent,
                hasVmc: hasActionableVmc,
                canOpenWin: canOpenWindows
            };

            const ventDurationMin = vent.optimalDurationMin || 6;
            const effectiveVerresTxt = vent.verresTxt || verresTxt;
            const effectiveNbVerres = vent.nbVerres || nbVerres;
            const effectiveMEau = vent.mEau !== undefined ? vent.mEau : mEau;

            const winLabel = (n) => (n > 1 ? `${n} fenêtres` : '1 fenêtre');
            const crossVentNote = (vent.venturi?.isVenturiActive)
                ? ` (💨 Effet Venturi ×${vent.venturi.factor} : ${vent.venturi.explanation})`
                : ((winSummary.hasCrossVent && openableWinCount >= 2) ? ' (privilégiez le tirage traversant)' : '');

            // Verrous d'exclusivité mutuelle stricte par actionnable et par pièce
            let winImmediateEmitted = false;
            let winPlannedEmitted = false;
            let vmcEmitted = false;
            let shutterImmediateEmitted = false;
            let shutterPlannedEmitted = false;

            const vmcDurMin = Math.min(45, Math.max(15, Math.round(volume / 1.5)));
            const vmcCanExtractLocally = (deltaAh >= 0.4) || (isWetRoom && (ahInt - avgHouseAh) >= 0.6);

            function emitNightShutterClose(isAnticipated) {
                if (!hasNightInsulation) return;
                // Unification : volets extérieurs et rideaux/stores thermiques partagent la même actionKey
                // tout en conservant le calcul physique ΔR / ΔH propre à chaque pièce.
                const actKeyNight = 'shutter_close_night';
                if (isAnticipated) {
                    if (shutterPlannedEmitted) return;
                    // Garde-fou : ne proposer la fermeture anticipée du soir que dans les 3h avant le coucher du soleil,
                    // et jamais tant que la façade reçoit encore du soleil direct (évite 10h24 le matin).
                    if (nowFloat < (sunsetFloat - 3.0) || solarExp.isExposedNow) return;
                    shutterPlannedEmitted = true;
                    pushRec({
                        id: `${zoneId}_anticipate_night_shutters`,
                        level: 2,
                        actionKey: actKeyNight,
                        zoneId,
                        zoneName,
                        timing: 'anticipated',
                        type: 'type-heat',
                        title: `À ${sunsetDisplayStr} : Fermer ${nightProtName} dès le crépuscule`,
                        text: `Rendez-vous thermique à ${sunsetDisplayStr} (coucher du soleil, sans vous priver de la lumière du jour) : verrouillez ${nightProtName} pour piéger la chaleur de vos parois (${tStruct.toFixed(1)} °C) avant la nuit fraîche (${forecast48h.tExtMinTonight.toFixed(1)} °C min).`,
                        impactWeight: 15
                    });
                } else {
                    if (shutterImmediateEmitted) return;
                    shutterImmediateEmitted = true;
                    pushRec({
                        id: `${zoneId}_shutter_close_night`,
                        level: 1,
                        actionKey: actKeyNight,
                        zoneId,
                        zoneName,
                        timing: 'immediate',
                        type: 'type-heat',
                        title: `Fermer ${nightProtName} pour la nuit (Bouclier isolant)`,
                        text: `Soir / nuit tombée (${tExtNow.toFixed(1)} °C dehors) : fermez ${nightProtName} pour couper l'effet paroi froide des vitres et garder la chaleur des parois (${tStruct.toFixed(1)} °C).`,
                        impactWeight: 18
                    });
                }
            }

            // =========================================================================
            // ESPACES TAMPONS NON CHAUFFÉS (Cave, Garage, Cellier) :
            // Aucune action confort PMV ni volet ; uniquement alerte hygrométrique sévère si équipé.
            // =========================================================================
            if (isBuffer) {
                if (rh > 68 && deltaAh >= 0.4) {
                    if (canOpenWindows) {
                        winImmediateEmitted = true;
                        const nWin = Math.max(1, openableWinCount);
                        const durPurge = Math.min(15, Math.max(3, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidity`,
                            level: 1,
                            actionKey: 'open_win_humidity',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir ${winLabel(nWin)} ${durPurge} min — Purge humidité (${effectiveVerresTxt})`,
                            text: `Zone tampon très humide (${rh} %, HA ext. plus sèche : ${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³). Aération flash pour assainir sans refroidir les parois.`,
                            impactWeight: 14,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: durPurge,
                            ventDurationMin: durPurge
                        });
                    } else if (hasActionableVmc) {
                        vmcEmitted = true;
                        pushRec({
                            id: `${zoneId}_vmc_boost`,
                            level: 1,
                            actionKey: 'vmc_boost',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `${vmcActionLabel} (${vmcDurMin} min — Zone tampon ${rh} %)`,
                            text: `Humidité élevée (${rh} %) dans cette zone sans ouvrant : extrayez l'humidité (${effectiveVerresTxt}) via la VMC.`,
                            impactWeight: 14,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: vmcDurMin,
                            ventDurationMin: vmcDurMin
                        });
                    }
                }
            }
            // =========================================================================
            // MODE ABSENCE / BÂTIMENT INOCCUPÉ (Écoles/Bureaux hors horaires ou Vacances)
            // Uniquement alertes de protection bâtiment (hygro sévère, gel, canicule extrême)
            // =========================================================================
            else if (
                (window.SolsticeInsights && window.SolsticeInsights.getHouseMode && window.SolsticeInsights.getHouseMode() === 'absence') ||
                (window.SolsticeInsights && window.SolsticeInsights.getBuildingProfile && !window.SolsticeInsights.getBuildingProfile(houseConfig).isOccupiedNow())
            ) {
                if (rh > 68 && deltaAh >= 0.4) {
                    if (canOpenWindows) {
                        winImmediateEmitted = true;
                        const nWin = Math.max(1, openableWinCount);
                        const durPurge = Math.min(15, Math.max(3, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidity`,
                            level: 1,
                            actionKey: 'open_win_humidity',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir ${winLabel(nWin)} ${durPurge} min — Purge humidité (${effectiveVerresTxt})`,
                            text: `Pièce inoccupée très humide (${rh} %, HA ext. plus sèche : ${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³). Aération sanitaire recommandée.`,
                            impactWeight: 16,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: durPurge,
                            ventDurationMin: durPurge
                        });
                    } else if (hasActionableVmc) {
                        vmcEmitted = true;
                        pushRec({
                            id: `${zoneId}_vmc_boost`,
                            level: 1,
                            actionKey: 'vmc_boost',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `${vmcActionLabel} (${vmcDurMin} min — Inoccupation ${rh} %)`,
                            text: `Humidité critique (${rh} %) en période d'inoccupation : extrayez l'excès d'eau (${effectiveVerresTxt}) via la VMC.`,
                            impactWeight: 16,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: vmcDurMin,
                            ventDurationMin: vmcDurMin
                        });
                    }
                } else if (ta < 10.0 && hasNightInsulation && assumedShutter.state === 'open') {
                    emitNightShutterClose(false);
                } else if (forecast48h.tExtMax48h >= 30.0 && hasSolarProtection && assumedShutter.state === 'open') {
                    shutterPlannedEmitted = true;
                    pushRec({
                        id: `${zoneId}_anticipate_sun`,
                        level: 3,
                        actionKey: 'anticipate_sun',
                        zoneId,
                        zoneName,
                        timing: 'strategic',
                        type: 'type-cool',
                        title: `Anticiper la canicule (Inoccupation) : fermer ${protName}`,
                        text: `Forte chaleur annoncée (${forecast48h.tExtMax48h.toFixed(0)} °C) en période d'inoccupation : fermez ${protName} avant le pic pour garder le bâtiment frais.`,
                        impactWeight: 16
                    });
                }
            }
            // =========================================================================
            // BRANCHE 1 : PMV BAS (TROP FRAIS : PMV < -0.25)
            // =========================================================================
            else if (isColdPmv) {
                // 1A. FERMETURES & SOLAIRE (Hors temps gris en journée)
                if (hasSolarProtection) {
                    if (!isNight && !isDuskNow && isSunny && solarExp.isExposedNow && ta < 22.5 && assumedShutter.state === 'closed') {
                        shutterImmediateEmitted = true;
                        const prechargeNote = (forecast48h.tExtMin24h < 8.0)
                            ? ` Cette recharge gratuite prépare aussi l'inertie de vos parois (${tStruct.toFixed(1)} °C) avant la nuit froide.`
                            : '';
                        pushRec({
                            id: `${zoneId}_sun_heat`,
                            level: 1,
                            actionKey: 'sun_heat',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-sun',
                            title: `Ouvrir ${protName} côté ${solarExp.exposedLabel} (Soleil gratuit)`,
                            text: `Vos protections sont fermées alors que le soleil frappe la façade ${solarExp.exposedLabel} : ouvrez grand pour réchauffer gratuitement l'air et les parois.${prechargeNote}`,
                            impactWeight: 20
                        });
                    } else if (isDuskNow && hasNightInsulation && ta < 22.5 && (assumedShutter.state === 'open' || nowFloat <= (sunsetFloat + 1.0))) {
                        emitNightShutterClose(false);
                    } else if (!isDuskNow && hasNightInsulation && (isHeatingSeasonActive || forecast48h.tExtMinTonight < 14.0)) {
                        emitNightShutterClose(true);
                    }
                }

                // 1B. OUVRANTS FENÊTRES (Couplage Température × HA)
                if (canOpenWindows) {
                    if (tExtNow >= (ta + 1.5) && tExtNow <= 26.0 && safeCondensationHeat) {
                        winImmediateEmitted = true;
                        const nWin = Math.max(1, openableWinCount);
                        const durHeat = 30;
                        const synNote = (rh > 60 && deltaAh >= 0.4)
                            ? ` Double bénéfice : l'air extérieur est aussi plus sec en HA (${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³).`
                            : ((rh < 38 && deltaAh <= -0.4) ? ` Double bénéfice : ré-humidifie doucement la pièce (${rh} % → ~${eqRhExtAtTa} %).` : '');
                        pushRec({
                            id: `${zoneId}_free_heating`,
                            level: 1,
                            actionKey: 'free_heating',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-sun',
                            title: `Ouvrir ${winLabel(nWin)} ${durHeat} min (Free-heating gratuit)`,
                            text: `L'air extérieur est plus doux (${tExtNow.toFixed(1)} °C contre ${ta.toFixed(1)} °C dedans) sans risque de condensation sur parois (${tStruct.toFixed(1)} °C). Ouvrez${crossVentNote} pour réchauffer gratuitement air et parois.${synNote}`,
                            impactWeight: 20,
                            timerDurationMin: durHeat,
                            ventDurationMin: durHeat
                        });
                    } else if (rh > 60 && deltaAh >= 0.4) {
                        winImmediateEmitted = true;
                        const nWin = (tExtNow < 5.0 || rh <= 68) ? 1 : Math.max(1, openableWinCount);
                        const shortDur = (tExtNow < 5.0) ? Math.min(10, Math.max(3, ventDurationMin)) : Math.min(15, Math.max(3, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidity`,
                            level: 1,
                            actionKey: 'open_win_humidity',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir ${winLabel(nWin)} ${shortDur} min — Purge vapeur (${effectiveVerresTxt})`,
                            text: `Humidité à ${rh} % (HA ext. plus sèche : ${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³). Purge flash courte pour évacuer ${effectiveVerresTxt} sans refroidir vos parois (${tStruct.toFixed(1)} °C).`,
                            impactWeight: 15,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: shortDur,
                            ventDurationMin: shortDur
                        });
                    } else if (rh < 38 && deltaAh <= -0.4 && safeCondensationHeat && tExtNow >= (ta - 6.0) && tExtNow <= 26.0) {
                        winImmediateEmitted = true;
                        const humDur = Math.min(10, Math.max(5, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidify`,
                            level: 1,
                            actionKey: 'open_win_humidify',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir 1 fenêtre ${humDur} min — Ré-humidification naturelle`,
                            text: `Air intérieur sec (${rh} %, HA ${ahInt.toFixed(1)} g/m³) et air extérieur doux plus humide (${ahExt.toFixed(1)} g/m³, ~${eqRhExtAtTa} % à ${ta.toFixed(1)} °C). Ouvrez brièvement sans risque de condensation.`,
                            impactWeight: 14,
                            timerDurationMin: humDur,
                            ventDurationMin: humDur
                        });
                    }

                    // Anticipation 24-48h : Pré-charge des parois froides
                    if (!winImmediateEmitted && (tStruct <= 18.5 || (forecast48h.isColdSnapAhead48h && tStruct < 20.0))) {
                        if (tExtNow >= (tStruct + 2.0) && tExtNow <= 25.0 && safeCondensationHeat) {
                            winImmediateEmitted = true;
                            const nWin = Math.max(1, openableWinCount);
                            const preheatMin = 40;
                            pushRec({
                                id: `${zoneId}_wall_preheat`,
                                level: 3,
                                actionKey: 'wall_preheat',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-heat',
                                title: `Ouvrir ${winLabel(nWin)} ${preheatMin} min — Pré-charge des parois`,
                                text: `Parois fraîches (${tStruct.toFixed(1)} °C) avant un coup de froid (${forecast48h.tExtMin48h.toFixed(0)} °C annoncés). Profitez du créneau doux (${tExtNow.toFixed(1)} °C) pour recharger l'inertie avant le crépuscule.`,
                                impactWeight: 22,
                                timerDurationMin: preheatMin,
                                ventDurationMin: preheatMin
                            });
                        } else {
                            const warmSlot = forecast48h.findNextSlotAbove(tStruct + 2.0, 24);
                            if (warmSlot && warmSlot.temp <= 25.0 && !winPlannedEmitted) {
                                winPlannedEmitted = true;
                                pushRec({
                                    id: `${zoneId}_wall_preheat`,
                                    level: 2,
                                    actionKey: 'wall_preheat',
                                    zoneId,
                                    zoneName,
                                    timing: 'anticipated',
                                    type: 'type-heat',
                                    title: `À ${warmSlot.hourLabel} : Aération douce (Pré-charge parois)`,
                                    text: `Parois à ${tStruct.toFixed(1)} °C et froid annoncé (${forecast48h.tExtMin48h.toFixed(0)} °C). Ouvrez à ${warmSlot.hourLabel} (${warmSlot.temp.toFixed(1)} °C prévus) pour recharger vos murs gratuitement.`,
                                    impactWeight: 18
                                });
                            }
                        }
                    }
                }

                // 1C. VMC PILOTABLE (Relais ou sobriété)
                if (hasActionableVmc) {
                    if (rh > 60 && vmcCanExtractLocally && (!canOpenWindows || tExtNow < 2.0 || (isWetRoom && rh > 68) || !winImmediateEmitted)) {
                        vmcEmitted = true;
                        pushRec({
                            id: `${zoneId}_vmc_boost`,
                            level: 1,
                            actionKey: 'vmc_boost',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `${vmcActionLabel} (${vmcDurMin} min — ${effectiveVerresTxt})`,
                            text: `Humidité à ${rh} % par temps frais (${tExtNow.toFixed(1)} °C) : utilisez la VMC en extraction ciblée pendant ${vmcDurMin} min pour évacuer ${effectiveVerresTxt}.`,
                            impactWeight: 15,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: vmcDurMin,
                            ventDurationMin: vmcDurMin
                        });
                    } else if ((rh < 38 && deltaAh >= -0.4) || (rh > 55 && deltaAh <= -0.4 && !(isWetRoom && (ahInt - avgHouseAh) >= 0.6)) || (!isDoubleFlux && tExtNow < 5.0 && rh <= 60)) {
                        vmcEmitted = true;
                        const reasonVmc = (rh < 38)
                            ? `air déjà sec (${rh} %)`
                            : ((deltaAh <= -0.4) ? `HA ext. plus humide (${ahExt.toFixed(1)} ≥ ${ahInt.toFixed(1)} g/m³)` : `grand froid (${tExtNow.toFixed(1)} °C)`);
                        pushRec({
                            id: `${zoneId}_vmc_reduce`,
                            level: 1,
                            actionKey: 'vmc_reduce',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-eco',
                            title: vmcReduceLabel,
                            text: `PMV frais et ${reasonVmc} : passez la VMC au débit minimal pour stopper les pertes de chaleur et stabiliser l'hygrométrie.`,
                            impactWeight: 14
                        });
                    } else if (!vmcEmitted && !winImmediateEmitted && !canOpenWindows && rh < 38 && deltaAh <= -0.4 && safeCondensationHeat && tExtNow >= 10.0 && tExtNow <= 25.0) {
                        // Bonus 1 : Ré-humidification douce par VMC si pièce sans fenêtre ouvrable
                        vmcEmitted = true;
                        const humVmcMin = 20;
                        pushRec({
                            id: `${zoneId}_vmc_humidify`,
                            level: 1,
                            actionKey: 'vmc_humidify',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Courte activation VMC (${humVmcMin} min — Ré-humidification)`,
                            text: `Pièce sans ouvrant à ${rh} % HR et air extérieur doux plus humide (${ahExt.toFixed(1)} g/m³) : renouvelez brièvement l'air pour remonter l'hygrométrie.`,
                            impactWeight: 12,
                            timerDurationMin: humVmcMin,
                            ventDurationMin: humVmcMin
                        });
                    }
                }
            }

            // =========================================================================
            // BRANCHE 2 : PMV HAUT (TROP CHAUD : PMV > +0.30)
            // =========================================================================
            else if (isHotPmv) {
                // 2A. FERMETURES & PROTECTIONS SOLAIRES
                if (hasSolarProtection) {
                    if (!isNight && isSunny && (solarExp.isExposedNow || hasRoofWin) && assumedShutter.state === 'open') {
                        shutterImmediateEmitted = true;
                        const targetLabel = hasRoofWin
                            ? (solarExp.exposedLabel ? `${solarExp.exposedLabel} & fenêtres de toit` : 'fenêtres de toit (Velux)')
                            : solarExp.exposedLabel;
                        const shadeDurMin = solarExp.minutesUntilShade || 120;
                        pushRec({
                            id: `${zoneId}_shutter_close`,
                            level: 1,
                            actionKey: 'shutter_close',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-sun',
                            title: `Fermer ${protName} côté ${targetLabel} (Anti-surchauffe)`,
                            text: `Bloquez le rayonnement solaire direct sur vos vitrages (${targetLabel}) avant qu'il ne surchauffe la pièce (${ta.toFixed(1)} °C). Un rappel vous préviendra au passage à l'ombre (~${shadeDurMin} min).`,
                            impactWeight: 24,
                            timerDurationMin: shadeDurMin,
                            ventDurationMin: shadeDurMin
                        });
                    } else if (!isNight && (!isSunny || !solarExp.isExposedNow) && !hasRoofWin && tExtNow <= (ta + 1.0) && assumedShutter.state === 'closed') {
                        shutterImmediateEmitted = true;
                        pushRec({
                            id: `${zoneId}_shutter_reopen_shade`,
                            level: 1,
                            actionKey: 'shutter_reopen_shade',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-sun',
                            title: `Rouvrir ${protName} côté ombre (Lumière & décharge)`,
                            text: `La façade n'est plus au soleil direct et l'extérieur reste modéré (${tExtNow.toFixed(1)} °C). Rouvrez pour retrouver la lumière naturelle et libérer le rayonnement sortant.`,
                            impactWeight: 14
                        });
                    } else if ((currentHour >= sunsetHour || isNight) && assumedShutter.state === 'closed') {
                        if (tExtNow < (ta - 1.0)) {
                            shutterImmediateEmitted = true;
                            pushRec({
                                id: `${zoneId}_shutter_open_night`,
                                level: 1,
                                actionKey: 'shutter_open_night',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-cool',
                                title: `Ouvrir ${protName} pour la nuit (Libérer la chaleur)`,
                                text: `L'air nocturne est plus frais (${tExtNow.toFixed(1)} °C < ${ta.toFixed(1)} °C). Ouvrez vos protections pour dissiper la chaleur et permettre le free-cooling.`,
                                impactWeight: 18
                            });
                        } else {
                            const coolSlot = forecast48h.findNextSlotBelow(ta - 1.0, 14);
                            if (coolSlot) {
                                shutterPlannedEmitted = true;
                                pushRec({
                                    id: `${zoneId}_shutter_open_night`,
                                    level: 2,
                                    actionKey: 'shutter_open_night',
                                    zoneId,
                                    zoneName,
                                    timing: 'anticipated',
                                    type: 'type-cool',
                                    title: `À ${coolSlot.hourLabel} : Ouvrir ${protName} (Soirée fraîche)`,
                                    text: `Air encore chaud (${tExtNow.toFixed(1)} °C) : gardez fermé pour l'instant puis ouvrez dès ${coolSlot.hourLabel} (${coolSlot.temp.toFixed(1)} °C prévus).`,
                                    impactWeight: 16
                                });
                            }
                        }
                    }

                    if (!shutterImmediateEmitted && !shutterPlannedEmitted && !isNight && isMorning && solarExpDay.hasSouthOrWest && !solarExp.isExposedNow) {
                        const sunAhead = isSunny || forecast48h.findNextSunnyHour(8) !== null;
                        if (sunAhead) {
                            shutterPlannedEmitted = true;
                            pushRec({
                                id: `${zoneId}_anticipate_sun`,
                                level: 2,
                                actionKey: 'anticipate_sun',
                                zoneId,
                                zoneName,
                                timing: 'anticipated',
                                type: 'type-sun',
                                title: `Anticiper la fermeture de ${protName} (Sud / Ouest)`,
                                text: `Fermez ${protName} avant que le soleil ne tourne sur vos vitrages Sud/Ouest cet après-midi.`,
                                impactWeight: 16
                            });
                        }
                    }
                }

                // 2B. OUVRANTS FENÊTRES (Couplage Température × HA)
                if (canOpenWindows) {
                    if (tExtNow <= (ta - 1.0) && safeCondensationCool) {
                        winImmediateEmitted = true;
                        const nWin = Math.max(1, openableWinCount);
                        const isDeepWallCool = (tStruct >= 23.5 || isNight);
                        const coolDurMin = isDeepWallCool ? 45 : 20;
                        const synDryNote = (rh > 60 && deltaAh >= 0.4)
                            ? ` Double synergie : chasse aussi l'excès d'humidité (${effectiveVerresTxt}).`
                            : '';
                        const wallNote = (tStruct >= 23.5)
                            ? ` Décharge également la masse de vos parois (${tStruct.toFixed(1)} °C).`
                            : '';
                        pushRec({
                            id: `${zoneId}_free_cooling`,
                            level: 1,
                            actionKey: 'free_cooling',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-cool',
                            title: `Ouvrir ${winLabel(nWin)} ${coolDurMin} min (Rafraîchissement gratuit)`,
                            text: `L'air extérieur est plus frais (${tExtNow.toFixed(1)} °C contre ${ta.toFixed(1)} °C dedans). Ouvrez${crossVentNote} côté ombre pour évacuer la chaleur gratuitement.${wallNote}${synDryNote}`,
                            impactWeight: 22,
                            timerDurationMin: coolDurMin,
                            ventDurationMin: coolDurMin
                        });
                    } else if (deltaAh >= 0.4 && ((rh > 60 && tExtNow <= (ta + 1.0)) || (rh > 68 && tExtNow > (ta + 1.0)))) {
                        winImmediateEmitted = true;
                        const isHotOutside = (tExtNow > (ta + 1.0));
                        const nWin = isHotOutside ? 1 : (rh > 68 ? Math.max(1, openableWinCount) : 1);
                        const purgeDur = isHotOutside ? Math.min(5, Math.max(3, ventDurationMin)) : Math.min(12, Math.max(3, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidity`,
                            level: 1,
                            actionKey: 'open_win_humidity',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir ${winLabel(nWin)} ${purgeDur} min — Purge vapeur${isHotOutside ? ' express' : ''}`,
                            text: isHotOutside
                                ? `Humidité critique (${rh} %) avec air extérieur plus sec en HA (${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³), mais chaud (${tExtNow.toFixed(1)} °C) : purge ultra-courte de ${purgeDur} min max.`
                                : `Humidité à ${rh} % et air extérieur plus sec en HA (${ahExt.toFixed(1)} g/m³) : ouvrez ${purgeDur} min pour évacuer ${effectiveVerresTxt}.`,
                            impactWeight: 16,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: purgeDur,
                            ventDurationMin: purgeDur
                        });
                    } else if (rh < 38 && deltaAh <= -0.4 && safeCondensationCool && tExtNow <= (ta + 1.0)) {
                        winImmediateEmitted = true;
                        const humDur = Math.min(10, Math.max(5, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidify`,
                            level: 1,
                            actionKey: 'open_win_humidify',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir 1 fenêtre ${humDur} min — Ré-humidification douce`,
                            text: `Air intérieur sec (${rh} %) et extérieur plus humide sans excès thermique (${tExtNow.toFixed(1)} °C, ~${eqRhExtAtTa} % à ${ta.toFixed(1)} °C) : ouvrez brièvement.`,
                            impactWeight: 13,
                            timerDurationMin: humDur,
                            ventDurationMin: humDur
                        });
                    }

                    // Anticipation 24-48h : Décharge des parois chaudes si pas déjà en free-cooling immédiat
                    if (!winImmediateEmitted && (tStruct >= 23.5 || (forecast48h.isHeatwaveAhead48h && tStruct >= 21.5))) {
                        if (tExtNow <= (tStruct - 1.5) && safeCondensationCool) {
                            winImmediateEmitted = true;
                            const nWin = Math.max(1, openableWinCount);
                            const flushMin = 60;
                            pushRec({
                                id: `${zoneId}_wall_precool`,
                                level: 3,
                                actionKey: 'wall_precool',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-cool',
                                title: `Ouvrir ${winLabel(nWin)} ${flushMin} min — Décharge nocturne des parois`,
                                text: `Chaleur prévue (${forecast48h.tExtMax48h.toFixed(0)} °C) et parois à ${tStruct.toFixed(1)} °C : sur-ventilez maintenant (${tExtNow.toFixed(1)} °C) pour recharger le stock de fraîcheur.`,
                                impactWeight: 24,
                                timerDurationMin: flushMin,
                                ventDurationMin: flushMin
                            });
                        } else {
                            const nightCoolSlot = forecast48h.findNextSlotBelow(tStruct - 1.5, 24);
                            if (nightCoolSlot && !winPlannedEmitted) {
                                winPlannedEmitted = true;
                                pushRec({
                                    id: `${zoneId}_wall_precool`,
                                    level: 2,
                                    actionKey: 'wall_precool',
                                    zoneId,
                                    zoneName,
                                    timing: 'anticipated',
                                    type: 'type-cool',
                                    title: `À ${nightCoolSlot.hourLabel} : Sur-ventilation des parois`,
                                    text: `Air extérieur trop chaud pour l'instant (${tExtNow.toFixed(1)} °C). Rendez-vous à ${nightCoolSlot.hourLabel} (${nightCoolSlot.temp.toFixed(1)} °C prévus) pour décharger vos parois (${tStruct.toFixed(1)} °C).`,
                                    impactWeight: 20
                                });
                            }
                        }
                    }
                }

                // 2C. VMC PILOTABLE (Bonus free-cooling nuit sans ouvrant / humidité / coupure canicule)
                if (hasActionableVmc) {
                    if (!canOpenWindows && !isDoubleFlux && (isNight || currentHour >= sunsetHour) && tExtNow < (ta - 2.0) && (tStruct >= 23.5 || roomPmv > 0.30) && safeCondensationCool) {
                        vmcEmitted = true;
                        const nightVmcMin = 120;
                        pushRec({
                            id: `${zoneId}_vmc_night_cool`,
                            level: 1,
                            actionKey: 'vmc_night_cool',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-cool',
                            title: `VMC en marche forcée nocturne (${nightVmcMin} min — Secours)`,
                            text: `Pièce sans fenêtre ouvrable et nuit plus fraîche (${tExtNow.toFixed(1)} °C < ${ta.toFixed(1)} °C) : activez la VMC pour rafraîchir l'air et décharger les parois (${tStruct.toFixed(1)} °C).`,
                            impactWeight: 18,
                            timerDurationMin: nightVmcMin,
                            ventDurationMin: nightVmcMin
                        });
                    } else if (rh > 60 && vmcCanExtractLocally && (!canOpenWindows || tExtNow > (ta + 1.0) || !winImmediateEmitted)) {
                        vmcEmitted = true;
                        pushRec({
                            id: `${zoneId}_vmc_boost`,
                            level: 1,
                            actionKey: 'vmc_boost',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `${vmcActionLabel} (${vmcDurMin} min — ${effectiveVerresTxt})`,
                            text: `Humidité à ${rh} % sans ouverture prolongée souhaitable : extrayez la vapeur (${effectiveVerresTxt}) via la VMC.`,
                            impactWeight: 15,
                            nbVerres: effectiveNbVerres,
                            mEau: effectiveMEau,
                            timerDurationMin: vmcDurMin,
                            ventDurationMin: vmcDurMin
                        });
                    } else if ((!isDoubleFlux && tExtNow > (ta + 3.0) && rh <= 60) || (rh > 55 && deltaAh <= -0.4 && !(isWetRoom && (ahInt - avgHouseAh) >= 0.6))) {
                        vmcEmitted = true;
                        const reasonHotVmc = (tExtNow > (ta + 3.0))
                            ? `canicule extérieure (${tExtNow.toFixed(1)} °C)`
                            : `HA extérieure plus humide (${ahExt.toFixed(1)} ≥ ${ahInt.toFixed(1)} g/m³)`;
                        pushRec({
                            id: `${zoneId}_vmc_reduce`,
                            level: 1,
                            actionKey: 'vmc_reduce',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-eco',
                            title: vmcReduceLabel,
                            text: `Pour contrer la ${reasonHotVmc}, maintenez la VMC au débit minimal afin d'éviter de faire entrer chaleur ou humidité.`,
                            impactWeight: 14
                        });
                    }
                }
            }

            // =========================================================================
            // BRANCHE 3 : PMV NEUTRE (-0.25 ≤ PMV ≤ +0.30)
            // Aucune action thermique immédiate : uniquement Hygro sanitaire sévère & Anticipation 24-48h
            // =========================================================================
            else if (isNeutralPmv) {
                // 3A. Exception sanitaire hygrométrique sévère (HR > 68 % ou HR < 32 %)
                if (rh > 68) {
                    if (deltaAh >= 0.4) {
                        if (canOpenWindows) {
                            winImmediateEmitted = true;
                            const nWin = (tExtNow < 5.0) ? 1 : Math.max(1, openableWinCount);
                            const durPurge = (tExtNow < 5.0) ? Math.min(10, Math.max(3, ventDurationMin)) : Math.min(15, Math.max(3, ventDurationMin));
                            pushRec({
                                id: `${zoneId}_open_win_humidity`,
                                level: 1,
                                actionKey: 'open_win_humidity',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-air',
                                title: `Ouvrir ${winLabel(nWin)} ${durPurge} min — Alerte humidité (${effectiveVerresTxt})`,
                                text: `Confort thermique neutre, mais humidité critique à ${rh} % (HA ext. plus sèche : ${ahExt.toFixed(1)} < ${ahInt.toFixed(1)} g/m³). Purge flash recommandée pour protéger le bâti.`,
                                impactWeight: 15,
                                nbVerres: effectiveNbVerres,
                                mEau: effectiveMEau,
                                timerDurationMin: durPurge,
                                ventDurationMin: durPurge
                            });
                        } else if (hasActionableVmc) {
                            vmcEmitted = true;
                            pushRec({
                                id: `${zoneId}_vmc_boost`,
                                level: 1,
                                actionKey: 'vmc_boost',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-air',
                                title: `${vmcActionLabel} (${vmcDurMin} min — Alerte ${rh} %)`,
                                text: `Humidité critique à ${rh} % dans cette pièce sans fenêtre ouvrable : extrayez ${effectiveVerresTxt} via la VMC.`,
                                impactWeight: 15,
                                nbVerres: effectiveNbVerres,
                                mEau: effectiveMEau,
                                timerDurationMin: vmcDurMin,
                                ventDurationMin: vmcDurMin
                            });
                        }
                    } else if (hasActionableVmc) {
                        if (isWetRoom && (ahInt - avgHouseAh) >= 0.6) {
                            vmcEmitted = true;
                            pushRec({
                                id: `${zoneId}_vmc_boost`,
                                level: 1,
                                actionKey: 'vmc_boost',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-air',
                                title: `${vmcActionLabel} (${vmcDurMin} min — Pièce humide)`,
                                text: `Pic d'humidité local (${rh} %, HA ${ahInt.toFixed(1)} g/m³) : la VMC évacue vers l'air plus sec du logement (${avgHouseAh.toFixed(1)} g/m³) sans ouvrir sur l'extérieur.`,
                                impactWeight: 15,
                                nbVerres: effectiveNbVerres,
                                mEau: effectiveMEau,
                                timerDurationMin: vmcDurMin,
                                ventDurationMin: vmcDurMin
                            });
                        } else if (deltaAh <= -0.4) {
                            vmcEmitted = true;
                            pushRec({
                                id: `${zoneId}_vmc_reduce`,
                                level: 1,
                                actionKey: 'vmc_reduce',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-eco',
                                title: vmcReduceLabel,
                                text: `L'air extérieur est plus chargé en eau (${ahExt.toFixed(1)} ≥ ${ahInt.toFixed(1)} g/m³) : réduisez la VMC pour ne pas humidifier davantage la pièce.`,
                                impactWeight: 14
                            });
                        }
                    }
                } else if (rh < 32 && deltaAh <= -0.4 && safeCondensationHeat && tExtNow >= 10.0 && tExtNow <= 25.0) {
                    if (canOpenWindows) {
                        winImmediateEmitted = true;
                        const humDur = Math.min(15, Math.max(5, ventDurationMin));
                        pushRec({
                            id: `${zoneId}_open_win_humidify`,
                            level: 1,
                            actionKey: 'open_win_humidify',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Ouvrir 1 fenêtre ${humDur} min — Air très sec (${rh} %)`,
                            text: `Air intérieur très sec (${rh} %) et air extérieur doux plus humide (${ahExt.toFixed(1)} g/m³) : ouvrez brièvement pour rééquilibrer l'hygrométrie.`,
                            impactWeight: 13,
                            timerDurationMin: humDur,
                            ventDurationMin: humDur
                        });
                    } else if (hasActionableVmc) {
                        vmcEmitted = true;
                        const humVmcMin = 20;
                        pushRec({
                            id: `${zoneId}_vmc_humidify`,
                            level: 1,
                            actionKey: 'vmc_humidify',
                            zoneId,
                            zoneName,
                            timing: 'immediate',
                            type: 'type-air',
                            title: `Courte activation VMC (${humVmcMin} min — Air très sec)`,
                            text: `Air très sec (${rh} %) sans fenêtre ouvrable : profitez de l'air extérieur doux plus humide (${ahExt.toFixed(1)} g/m³).`,
                            impactWeight: 12,
                            timerDurationMin: humVmcMin,
                            ventDurationMin: humVmcMin
                        });
                    }
                }

                // 3B. Anticipation 24h-48h selon Parois Tm & Météo à venir
                if (forecast48h.isHeatwaveAhead48h && tStruct >= 21.5) {
                    // Canicule / Pic chaud 24-48h
                    if (hasSolarProtection && !isNight && solarExpDay.hasSouthOrWest && assumedShutter.state === 'open') {
                        shutterPlannedEmitted = true;
                        pushRec({
                            id: `${zoneId}_anticipate_sun`,
                            level: 3,
                            actionKey: 'anticipate_sun',
                            zoneId,
                            zoneName,
                            timing: 'strategic',
                            type: 'type-sun',
                            title: `Stratégie 48h : Fermer ${protName} avant le pic (${forecast48h.tExtMax48h.toFixed(0)} °C)`,
                            text: `Confort actuel neutre, mais forte chaleur prévue (${forecast48h.tExtMax48h.toFixed(0)} °C). Protégez vos vitrages exposés pour garder la fraîcheur des parois (${tStruct.toFixed(1)} °C).`,
                            impactWeight: 18
                        });
                    } else if (hasSolarProtection && isNight && assumedShutter.state === 'closed' && tExtNow < (ta - 1.0)) {
                        shutterPlannedEmitted = true;
                        pushRec({
                            id: `${zoneId}_shutter_open_night`,
                            level: 2,
                            actionKey: 'shutter_open_night',
                            zoneId,
                            zoneName,
                            timing: 'anticipated',
                            type: 'type-cool',
                            title: `Ouvrir ${protName} cette nuit (Préparer le rafraîchissement)`,
                            text: `Pic chaud prévu (${forecast48h.tExtMax48h.toFixed(0)} °C). Ouvrez vos protections nocturnes dès maintenant (${tExtNow.toFixed(1)} °C) pour préparer le refroidissement des parois.`,
                            impactWeight: 16
                        });
                    }

                    if (canOpenWindows && !winImmediateEmitted) {
                        if (tExtNow <= (tStruct - 1.5) && safeCondensationCool) {
                            winPlannedEmitted = true;
                            const nWin = Math.max(1, openableWinCount);
                            const flushMin = 45;
                            pushRec({
                                id: `${zoneId}_wall_precool`,
                                level: 3,
                                actionKey: 'wall_precool',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-cool',
                                title: `Ouvrir ${winLabel(nWin)} ${flushMin} min — Anticiper la chaleur (${forecast48h.tExtMax48h.toFixed(0)} °C)`,
                                text: `Confort neutre maintenant, mais chaleur annoncée (${forecast48h.tExtMax48h.toFixed(0)} °C). Profitez de l'air plus frais (${tExtNow.toFixed(1)} °C) pour refroidir les parois (${tStruct.toFixed(1)} °C).`,
                                impactWeight: 22,
                                timerDurationMin: flushMin,
                                ventDurationMin: flushMin
                            });
                        } else {
                            const coolSlot = forecast48h.findNextSlotBelow(tStruct - 1.5, 24);
                            if (coolSlot) {
                                winPlannedEmitted = true;
                                pushRec({
                                    id: `${zoneId}_wall_precool`,
                                    level: 3,
                                    actionKey: 'wall_precool',
                                    zoneId,
                                    zoneName,
                                    timing: 'strategic',
                                    type: 'type-cool',
                                    title: `À ${coolSlot.hourLabel} : Sur-ventiler les parois (Anticipation 48h)`,
                                    text: `Chaleur prévue (${forecast48h.tExtMax48h.toFixed(0)} °C). Programmez une sur-ventilation à ${coolSlot.hourLabel} (${coolSlot.temp.toFixed(1)} °C) pour refroidir la masse des murs (${tStruct.toFixed(1)} °C).`,
                                    impactWeight: 20
                                });
                            }
                        }
                    }
                } else if (forecast48h.isColdSnapAhead48h && tStruct < 20.0) {
                    // Vague de froid 24-48h
                    if (hasSolarProtection) {
                        if (!isNight && !isDuskNow && isSunny && solarExp.isExposedNow && assumedShutter.state === 'closed') {
                            shutterPlannedEmitted = true;
                            pushRec({
                                id: `${zoneId}_sun_heat`,
                                level: 3,
                                actionKey: 'sun_heat',
                                zoneId,
                                zoneName,
                                timing: 'strategic',
                                type: 'type-sun',
                                title: `Pré-charge solaire : Ouvrir ${protName} côté ${solarExp.exposedLabel}`,
                                text: `Froid marqué annoncé (${forecast48h.tExtMin48h.toFixed(0)} °C). Ouvrez vos volets pour charger gratuitement vos parois (${tStruct.toFixed(1)} °C) avant la baisse.`,
                                impactWeight: 18
                            });
                        } else if (!isDuskNow && hasNightInsulation) {
                            emitNightShutterClose(true);
                        }
                    }

                    if (canOpenWindows && !winImmediateEmitted) {
                        if (tExtNow >= (tStruct + 2.0) && tExtNow <= 25.0 && safeCondensationHeat) {
                            winPlannedEmitted = true;
                            const nWin = Math.max(1, openableWinCount);
                            const preheatMin = 35;
                            pushRec({
                                id: `${zoneId}_wall_preheat`,
                                level: 3,
                                actionKey: 'wall_preheat',
                                zoneId,
                                zoneName,
                                timing: 'immediate',
                                type: 'type-heat',
                                title: `Ouvrir ${winLabel(nWin)} ${preheatMin} min — Pré-charge parois avant froid`,
                                text: `Coup de froid annoncé (${forecast48h.tExtMin48h.toFixed(0)} °C) et parois à ${tStruct.toFixed(1)} °C : profitez de la douceur actuelle (${tExtNow.toFixed(1)} °C) pour pré-charger la masse.`,
                                impactWeight: 20,
                                timerDurationMin: preheatMin,
                                ventDurationMin: preheatMin
                            });
                        } else {
                            const warmSlot = forecast48h.findNextSlotAbove(tStruct + 2.0, 24);
                            if (warmSlot && warmSlot.temp <= 25.0) {
                                winPlannedEmitted = true;
                                pushRec({
                                    id: `${zoneId}_wall_preheat`,
                                    level: 3,
                                    actionKey: 'wall_preheat',
                                    zoneId,
                                    zoneName,
                                    timing: 'strategic',
                                    type: 'type-heat',
                                    title: `À ${warmSlot.hourLabel} : Aération douce (Pré-charge parois)`,
                                    text: `Froid prévu (${forecast48h.tExtMin48h.toFixed(0)} °C). Ouvrez brièvement à ${warmSlot.hourLabel} (${warmSlot.temp.toFixed(1)} °C) pour pré-chauffer vos parois (${tStruct.toFixed(1)} °C).`,
                                    impactWeight: 18
                                });
                            }
                        }
                    }
                } else if (!isDuskNow && hasNightInsulation && (isHeatingSeasonActive || forecast48h.tExtMinTonight < 14.0)) {
                    // Rendez-vous crépuscule standard en journée fraîche
                    emitNightShutterClose(true);
                }
            }

            // =========================================================================
            // 4e ACTIONNABLE HIÉRARCHISÉ : CHAUFFAGE & REFROIDISSEMENT ("PASSIF D'ABORD")
            // =========================================================================
            if (!isBuffer && !isExteriorZone(zoneId, zone)) {
                const isAbsenceMode = Boolean(
                    (window.SolsticeInsights?.getHouseMode?.() === 'absence') ||
                    (window.SolsticeInsights?.getBuildingProfile && !window.SolsticeInsights.getBuildingProfile(houseConfig).isOccupiedNow())
                );
                const heatSys = zone?.equipment?.heating?.system || 'none';
                const hasHeating = heatSys && heatSys !== 'none';
                const coolSys = zone?.equipment?.cooling?.system || 'aucun';
                const hasCooling = coolSys && coolSys !== 'none' && coolSys !== 'aucun';
                const fanSys = zone?.equipment?.fanSystem || 'aucun';
                const hasFan = (fanSys === 'plafond' || fanSys === 'mobile');
                const isBedroomRoom = Boolean(zone?.usages?.includes('bedroom')) || zoneName.toLowerCase().includes('chambre');
                const hasAutoSetback = zone?.equipment?.heating?.intermittency === 'yes';
                const hasPassiveWarmAction = recs.some(r => r.level === 1 && ['sun_heat', 'free_heating', 'shutter_close_night'].includes(r.actionKey));
                let hvacEmitted = false;

                if (isHeatingSeasonActive && hasHeating) {
                    if (ta < 7.0) {
                        hvacEmitted = true;
                        pushRec({
                            id: `${zoneId}_heating_boost`,
                            level: 1,
                            actionKey: 'heating_boost',
                            zoneId, zoneName, timing: 'immediate', type: 'type-heat',
                            title: `Sécurité hors-gel (${ta.toFixed(1)} °C) : Activer un appoint`,
                            text: `Température critique dans ${zoneName} : maintenez un minimum hors-gel pour protéger les canalisations et les parois.`,
                            impactWeight: 26
                        });
                    } else if (!isAbsenceMode && !hasPassiveWarmAction && roomPmv < -0.35 && ta < 19.0) {
                        hvacEmitted = true;
                        pushRec({
                            id: `${zoneId}_heating_boost`,
                            level: 1,
                            actionKey: 'heating_boost',
                            zoneId, zoneName, timing: 'immediate', type: 'type-heat',
                            title: `Appoint chauffage ciblé (+0,5 °C — aucun relais passif)`,
                            text: `Inconfort frais sans apport solaire ni free-heating possible (PMV ${roomPmv.toFixed(2)}, Air ${ta.toFixed(1)} °C, Parois ${tStruct.toFixed(1)} °C) : relevez légèrement le thermostat (coût estimé déduit de la cagnotte).`,
                            impactWeight: 18
                        });
                    } else if (!isAbsenceMode && roomPmv > 0.35 && ta >= 21.2) {
                        hvacEmitted = true;
                        pushRec({
                            id: `${zoneId}_heating_trim`,
                            level: 1,
                            actionKey: 'heating_trim',
                            zoneId, zoneName, timing: 'immediate', type: 'type-eco',
                            title: `Baisser le chauffage d'un cran (-1 °C)`,
                            text: `Surchauffe en saison de chauffe (PMV +${roomPmv.toFixed(2)}, ${ta.toFixed(1)} °C) : réduisez le thermostat ou le robinet pour économiser sans perdre en confort.`,
                            impactWeight: 20
                        });
                    } else if (!isAbsenceMode && !hvacEmitted && (heatSys === 'floor' || heatSys === 'radiator_cast') && roomPmv >= -0.10 && ta >= 19.5 && (forecast48h.sunnyHoursNext6h >= 2 || forecast48h.tExtMax6h >= (ta - 6.0))) {
                        hvacEmitted = true;
                        pushRec({
                            id: `${zoneId}_heating_inertia_cut`,
                            level: 2,
                            actionKey: 'heating_inertia_cut',
                            zoneId, zoneName, timing: 'anticipated', type: 'type-eco',
                            title: `Anticiper l'inertie (${heatSys === 'floor' ? 'Plancher chauffant' : 'Fonte'}) : abaisser dès maintenant`,
                            text: `Émetteur à forte inertie (τ ${tau.toFixed(0)}h) et soleil/douceur prévus dans les 6h : baissez dès maintenant pour éviter la surchauffe et profiter de la chaleur stockée.`,
                            impactWeight: 16
                        });
                    } else if (!isAbsenceMode && !hvacEmitted && isBedroomRoom && !hasAutoSetback && nowFloat >= 19.5 && nowFloat <= 23.0 && ta >= 19.2) {
                        hvacEmitted = true;
                        const nightRes = engine.simulateRoomTargetHour2R2C
                            ? engine.simulateRoomTargetHour2R2C(zone, Math.min(ta, 18.0), tStruct, 4, tExtNow, rhExtNow, isSunny)
                            : null;
                        const proj04Note = nightRes ? ` (projection 04h 2R2C : ~${nightRes.projTemp} °C)` : '';
                        pushRec({
                            id: `${zoneId}_heating_setback_night`,
                            level: 2,
                            actionKey: 'heating_setback_night',
                            zoneId, zoneName, timing: 'anticipated', type: 'type-eco',
                            title: `Passage en consigne nuit (17,5–18 °C)`,
                            text: `Chambre à ${ta.toFixed(1)} °C sans programmation automatique : baissez pour optimiser le sommeil${proj04Note} et économiser durant la nuit.`,
                            impactWeight: 17
                        });
                    }
                } else if (!isHeatingSeasonActive && !isAbsenceMode && isHotPmv) {
                    if (hasCooling && ta >= 24.5 && tExtNow >= (ta - 1.5)) {
                        hvacEmitted = true;
                        const ecoTarget = Math.max(25, Math.round(tExtNow - 6));
                        const openSolarWarn = (isSunny && shutterCaps.hasSolarProtection && solarExp.isExposedNow && assumedShutter.state === 'open')
                            ? ` Fermez d'abord ${protName} côté ${solarExp.exposedLabel} pour ne pas climatiser le soleil !`
                            : '';
                        pushRec({
                            id: `${zoneId}_cooling_eco_guard`,
                            level: 1,
                            actionKey: 'cooling_eco_guard',
                            zoneId, zoneName, timing: 'immediate', type: 'type-cool',
                            title: `Consigne climatisation éco à ${ecoTarget} °C`,
                            text: `Maintenez un écart ≤ 6 °C avec l'extérieur (${tExtNow.toFixed(1)} °C) pour préserver santé et sobriété.${openSolarWarn}`,
                            impactWeight: 20
                        });
                    } else if (!hasCooling && hasFan && ta >= 24.0 && ta < 31.0 && tExtNow >= (ta - 1.5)) {
                        hvacEmitted = true;
                        pushRec({
                            id: `${zoneId}_fan_assist`,
                            level: 1,
                            actionKey: 'fan_assist',
                            zoneId, zoneName, timing: 'immediate', type: 'type-cool',
                            title: `Activer le brasseur d'air (~25 W)`,
                            text: `Sans air frais extérieur disponible (${tExtNow.toFixed(1)} °C), le brassage d'air abaisse la température ressentie d'environ -2 °C sans climatiseur.`,
                            impactWeight: 18
                        });
                    }
                }
            }

            return recs;
        }

        function getAllRecommendations() {
            let allRecs = [];
            const zonesMap = getAvailableZonesMap();

            // Calcul de l'HA moyenne des pièces sèches de l'habitat (référence VMC en pièce humide)
            let sumDryAh = 0;
            let countDry = 0;
            Object.keys(zonesMap).forEach(zId => {
                const roomName = zonesMap[zId];
                const zone = (engine.getZoneConfigByName ? engine.getZoneConfigByName(roomName) : null)
                          || houseConfig[zId]
                          || Object.values(houseConfig).find(z => z && z.name === roomName)
                          || { id: zId, name: roomName };
                if (isExteriorZone(zId, zone) || isBufferZone(zId, zone)) return;
                const isWet = zone?.usages?.includes('kitchen') || zone?.usages?.includes('bath');
                const rData = donneesHabitat[roomName];
                if (!isWet && rData && typeof rData.ta === 'number' && typeof rData.rh === 'number') {
                    sumDryAh += getAbsoluteHumidity(rData.ta, rData.rh);
                    countDry++;
                }
            });
            const avgHouseAh = countDry > 0 ? (sumDryAh / countDry) : null;

            Object.keys(zonesMap).forEach(zId => {
                const roomName = zonesMap[zId];
                const zone = (engine.getZoneConfigByName ? engine.getZoneConfigByName(roomName) : null)
                          || houseConfig[zId] 
                          || Object.values(houseConfig).find(z => z && z.name === roomName)
                          || { id: zId, name: roomName };
                const roomData = donneesHabitat[roomName] || { ta: 20, rh: 50 };
                allRecs = allRecs.concat(generateRecommendationsForZone(zone, zId, roomData, avgHouseAh));
            });

            syncRecommendationsLifecycle(allRecs);
            return allRecs;
        }

        function syncRecommendationsLifecycle(activeGeneratedRecos) {
            const now = Date.now();
            const activeIds = new Set(activeGeneratedRecos.map(r => r.id));

            activeGeneratedRecos.forEach(r => {
                if (!lifecycleState.recos[r.id]) {
                    lifecycleState.recos[r.id] = { id: r.id, appearedAt: now, completedAt: null, status: 'active' };
                } else {
                    const item = lifecycleState.recos[r.id];
                    if (item.status === 'expired') {
                        item.status = 'active';
                        item.appearedAt = now;
                    }
                }
            });

            Object.keys(lifecycleState.recos).forEach(id => {
                const item = lifecycleState.recos[id];
                if (!activeIds.has(id) && item.status === 'active') {
                    item.status = 'expired';
                }
            });

            saveRecoLifecycleState(lifecycleState);
        }

        function render() {
            const recs = getAllRecommendations();
            if (containerImmediate) containerImmediate.innerHTML = '';
            if (containerAnticipated) containerAnticipated.innerHTML = '';
            if (containerStrategic) containerStrategic.innerHTML = '';
            if (containerCompleted) containerCompleted.innerHTML = '';

            // Regroupement visuel des recommandations EN ATTENTE (non effectuées)
            const groupsMap = new Map();
            const pendingRecs = recs.filter(rec => lifecycleState.recos[rec.id]?.status !== 'completed');

            pendingRecs.forEach(rec => {
                const groupKey = `${rec.actionKey}__${rec.level}__${rec.timing}`;
                if (!groupsMap.has(groupKey)) {
                    groupsMap.set(groupKey, {
                        groupKey,
                        actionKey: rec.actionKey,
                        level: rec.level,
                        timing: rec.timing,
                        type: rec.type,
                        title: rec.title.replace(/\s*\([^)]*Cuisine[^)]*\)/i, '').trim(),
                        text: rec.text,
                        impactWeightPerRoom: rec.impactWeight,
                        items: []
                    });
                }
                groupsMap.get(groupKey).items.push(rec);
            });

            const groups = Array.from(groupsMap.values());

            const immediatePending = [];
            const anticipatedPending = [];
            const strategicPending = [];

            groups.forEach(group => {
                if (group.timing === 'immediate' || group.level === 1) {
                    immediatePending.push(group);
                } else if (group.timing === 'anticipated' || group.level === 2) {
                    anticipatedPending.push(group);
                } else if (group.timing === 'strategic' || group.level === 3) {
                    strategicPending.push(group);
                }
            });

            renderGroupedCards(immediatePending, containerImmediate, "Aucune action immédiate requise.");
            
            if (containerStrategic) {
                renderGroupedCards(anticipatedPending, containerAnticipated, "Aucune action anticipée 24h requise.");
                renderGroupedCards(strategicPending, containerStrategic, "Aucune action stratégique météo 48-72h requise.");
            } else {
                renderGroupedCards([...anticipatedPending, ...strategicPending], containerAnticipated, "Aucune action anticipée ou stratégique requise.");
            }

            // Rendu dédié des actions effectuées enregistrées aujourd'hui
            const completedItems = Object.values(lifecycleState.recos || {}).filter(item => item.status === 'completed');
            completedItems.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
            renderCompletedCards(completedItems, containerCompleted, "Aucune action réalisée pour le moment.");

            const proofsEl = document.getElementById('reco-proofs-container');
            if (proofsEl && window.SolsticeInsights && typeof window.SolsticeInsights.renderCompletedProofsHtml === 'function') {
                proofsEl.innerHTML = window.SolsticeInsights.renderCompletedProofsHtml();
            }

            const modeBadgeEl = document.getElementById('reco-mode-badge');
            if (modeBadgeEl && window.SolsticeInsights) {
                const effMode = (typeof window.SolsticeInsights.getEffectiveHouseMode === 'function')
                    ? window.SolsticeInsights.getEffectiveHouseMode(forecast48h.slots48, envDataGlobal)
                    : (window.SolsticeInsights.getHouseMode ? window.SolsticeInsights.getHouseMode() : 'normal');
                const bp = window.SolsticeInsights.getBuildingProfile ? window.SolsticeInsights.getBuildingProfile(houseConfig) : { buildingType: 'logement', isOccupiedNow: () => true };
                const modeLabels = {
                    normal: '🏠 Normal',
                    absence: '🧳 Absence',
                    canicule: '🔥 Canicule (météo auto)',
                    grand_froid: '❄️ Grand froid (météo auto)'
                };
                const bTypeBadge = (bp.buildingType && bp.buildingType !== 'logement') ? ` • ${bp.buildingType === 'ecole' ? '🏫 École' : '🏢 Bureau'}${bp.isOccupiedNow() ? ' (Ouvert)' : ' (Fermé)'}` : '';
                modeBadgeEl.textContent = (modeLabels[effMode] || '🏠 Normal') + bTypeBadge;
            }

            renderActiveWindowTimers();
            renderNotificationHub(pendingRecs);
            renderArbitrageCard(recs);
            updateMetrics(recs);
            window.SolsticeInsights?.maybeTriggerSmartNotification?.(pendingRecs, window.SolsticeInsights?.getBuildingProfile?.(houseConfig));
        }

        window.solsticeRefreshReco = render;

        // ============================================================
        // CENTRE DE NOTIFICATION DIRECT & ALERTES ÉQUIPEMENTS
        // ============================================================
        window.solsticeEnableActionNotifications = function() {
            playWindowAlertChime();
            if ('Notification' in window) {
                Notification.requestPermission().then(perm => {
                    if (perm === 'granted') {
                        try {
                            new Notification("🔔 SOLSTICE — Notifications Thermiques Activées", {
                                body: "Vous serez alerté en direct dès qu'une action sur vos fenêtres, volets ou chauffage est recommandée."
                            });
                        } catch (e) {}
                    }
                    render();
                });
            }
        };

        function renderNotificationHub(pendingRecs) {
            const hubEl = document.getElementById('live-reco-notification-hub');
            if (!hubEl) return;

            const immediateList = (pendingRecs || []).filter(r => r.level === 1);
            const scheduledList = (pendingRecs || []).filter(r => r.level >= 2);
            try {
                const todayKey = new Date().toISOString().slice(0, 10);
                const roomSig = Object.entries(donneesHabitat || {}).filter(([k]) => !k.startsWith('__')).sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => `${k}:${Math.round((v?.ta || 0) * 10)}:${Math.round(v?.rh || 0)}`).join('|');
                localStorage.setItem('SOLSTICE_LIVE_ACTIONS_SCAN_SIG', `${todayKey}::${roomSig}`);
            } catch (e) {}
            window.SolsticeInsights?.updateGlobalActionBadge?.(immediateList.length);

            if (immediateList.length === 0) {
                hubEl.innerHTML = `
                    <div class="notif-hub-banner notif-hub-calm">
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <span style="font-size: 1.5rem;">✅</span>
                                <div>
                                    <div style="font-weight: 800; color: #A7F3D0; font-size: 0.98rem;">
                                        Aucune manipulation immédiate requise sur vos équipements
                                    </div>
                                    <div style="font-size: 0.84rem; color: #6EE7B7; margin-top: 2px;">
                                        ${scheduledList.length > 0 ? `${scheduledList.length} rendez-vous d'anticipation sont programmés plus bas (24h-48h).` : `Tous les équipements de vos pièces sont dans leur configuration optimale.`}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
                return;
            }

            // Résumé des actionnables à manipuler maintenant
            const equipSummaryMap = new Map();
            let totalImmediateEur = 0;
            let avgImmediatePmv = 0;

            immediateList.forEach(r => {
                const vMeta = r.visualMeta || { icon: '⚙️', equip: 'ÉQUIPEMENT' };
                const key = `${vMeta.icon} ${vMeta.equip}`;
                if (!equipSummaryMap.has(key)) equipSummaryMap.set(key, new Set());
                equipSummaryMap.get(key).add(r.zoneName);

                const u = r.unitImpact || { deltaPmv100: 0.15, eur100: 0 };
                const f = r.timeInfo ? r.timeInfo.factor : 1.0;
                avgImmediatePmv += (u.deltaPmv100 * f);
                if (u.eur100 > 0) totalImmediateEur += (u.eur100 * f);
            });
            avgImmediatePmv = avgImmediatePmv / Math.max(1, immediateList.length);

            const equipPillsHtml = Array.from(equipSummaryMap.entries()).map(([eqName, roomsSet]) => {
                const rArr = Array.from(roomsSet);
                return `<span style="background: #070D19; border: 1px solid rgba(245, 158, 11, 0.55); color: #FDE68A; font-size: 0.78rem; font-weight: 800; padding: 4px 10px; border-radius: 999px; display: inline-flex; align-items: center; gap: 5px;">
                    <strong>${eqName}</strong> <span style="color: #94A3B8; font-weight: 600;">(${rArr.join(', ')})</span>
                </span>`;
            }).join('');

            const routineLabel = currentHour < 11
                ? '🌅 Routine Matin'
                : (currentHour < 17 ? '☀️ Créneau Journée' : (currentHour < 22 ? '🌇 Routine Soir' : '🌙 Veille Nocturne'));
            const batchBtnHtml = (immediateList.length >= 2)
                ? `<button type="button" id="btn-validate-all-immediate" onclick="window.solsticeValidateAllImmediate()" style="background: #10B981; color: #052E16; border: none; border-radius: 8px; padding: 7px 12px; font-weight: 800; font-size: 0.78rem; cursor: pointer; white-space: nowrap;">⚡ Tout valider (${immediateList.length} gestes)</button>`
                : '';

            hubEl.innerHTML = `
                <div class="notif-hub-banner notif-hub-active">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="font-size: 1.5rem; line-height: 1;">⚡</span>
                            <div>
                                <div style="font-weight: 900; color: #FDE68A; font-size: 1rem;">
                                    ${routineLabel} · ${immediateList.length} geste${immediateList.length > 1 ? 's' : ''} utile${immediateList.length > 1 ? 's' : ''} maintenant
                                </div>
                                <div style="font-size: 0.82rem; color: #FCD34D; margin-top: 4px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                                    <span style="background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.4); color:#7DD3FC; padding:2px 8px; border-radius:999px; font-weight:800;">🎯 Confort : +${avgImmediatePmv.toFixed(2).replace('.', ',')} PMV</span>
                                    ${totalImmediateEur > 0.01 ? `<span style="background:rgba(16,185,129,0.16); border:1px solid rgba(16,185,129,0.45); color:#6EE7B7; padding:2px 8px; border-radius:999px; font-weight:800;">💶 Économie : ${totalImmediateEur.toFixed(2).replace('.', ',')} €</span>` : ''}
                                </div>
                            </div>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                            ${batchBtnHtml}
                        </div>
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding-top: 2px;">
                        ${equipPillsHtml}
                    </div>
                </div>
            `;
        }

        // ============================================================
        // CARTE D'ARBITRAGE COURT TERME VS LONG TERME
        // ============================================================
        const SHORT_TERM_KEYS = new Set([
            'open_win_humidity',
            'open_win_humidify',
            'free_heating',
            'vmc_boost',
            'vmc_humidify',
            'shutter_close',
            'shutter_reopen_shade',
            'heating_boost',
            'heating_trim',
            'cooling_eco_guard',
            'fan_assist'
        ]);
        const LONG_TERM_KEYS = new Set([
            'sun_heat',
            'shutter_close_night',
            'shutter_open_night',
            'thermal_curtain',
            'anticipate_sun',
            'free_cooling',
            'wall_precool',
            'wall_preheat',
            'vmc_reduce',
            'vmc_reduce_cold',
            'vmc_night_cool',
            'heating_inertia_cut',
            'heating_setback_night'
        ]);

        window.solsticeApplyArbitrageOption = function(mode) {
            const now = Date.now();
            const allRecs = getAllRecommendations();
            const targetRecs = allRecs.filter(r => {
                if (mode === 'short_term') {
                    return r.level === 1 && (SHORT_TERM_KEYS.has(r.actionKey) || !LONG_TERM_KEYS.has(r.actionKey));
                } else {
                    return r.level >= 2 || LONG_TERM_KEYS.has(r.actionKey);
                }
            });

            const listToApply = targetRecs.length > 0 ? targetRecs : allRecs;
            listToApply.forEach(rec => {
                let item = lifecycleState.recos[rec.id];
                if (!item) {
                    item = {
                        id: rec.id,
                        baseId: rec.baseId,
                        occurrence: rec.occurrence || 1,
                        actionKey: rec.actionKey,
                        zoneId: rec.zoneId,
                        zoneName: rec.zoneName,
                        title: rec.title,
                        text: rec.text,
                        level: rec.level,
                        timing: rec.timing,
                        type: rec.type,
                        impactWeight: rec.impactWeight,
                        ventDurationMin: rec.ventDurationMin || rec.timerDurationMin || 0,
                        timerDurationMin: rec.timerDurationMin || rec.ventDurationMin || 0,
                        unitImpact: rec.unitImpact,
                        appearedAt: rec.appearedAt || now,
                        status: 'active'
                    };
                    lifecycleState.recos[rec.id] = item;
                }
                if (item.status !== 'completed') {
                    const timeInfo = getActionTimeInfo(rec, item);
                    item.status = 'completed';
                    item.completedAt = now;
                    item.earnedPoints = timeInfo.currentPoints;
                    item.reactivityPercent = timeInfo.percent;
                    item.elapsedMin = timeInfo.elapsedMin;
                    item.elapsedMs = timeInfo.elapsedMs;
                    if (window.SolsticeInsights && typeof window.SolsticeInsights.registerActionBaseline === 'function') {
                        window.SolsticeInsights.registerActionBaseline(item, donneesHabitat[item.zoneName], envDataGlobal);
                    }
                    startWindowCloseTimerForItem(item);
                }
            });

            localStorage.setItem('SOLSTICE_ARBITRAGE_LAST_CHOICE', mode);

            const completedMap = {};
            Object.values(lifecycleState.recos || {}).forEach(i => {
                if (i.status === 'completed') completedMap[i.id] = true;
            });
            localStorage.setItem('SOLSTICE_CHECKED_RECOS', JSON.stringify(completedMap));

            saveRecoLifecycleState(lifecycleState);
            render();
        };

        window.solsticeValidateAllImmediate = function() {
            const now = Date.now();
            const allRecs = getAllRecommendations();
            const immPending = allRecs.filter(r => {
                const it = lifecycleState.recos[r.id];
                return r.level === 1 && (!it || it.status !== 'completed');
            });
            if (immPending.length === 0) return 0;

            immPending.forEach(rec => {
                let item = lifecycleState.recos[rec.id];
                if (!item) {
                    item = { ...rec, appearedAt: rec.appearedAt || now, status: 'active' };
                    lifecycleState.recos[rec.id] = item;
                }
                const timeInfo = getActionTimeInfo(rec, item);
                item.status = 'completed';
                item.completedAt = now;
                item.earnedPoints = timeInfo.currentPoints;
                item.reactivityPercent = timeInfo.percent;
                item.elapsedMin = timeInfo.elapsedMin;
                item.elapsedMs = timeInfo.elapsedMs;
                if (window.SolsticeInsights && typeof window.SolsticeInsights.registerActionBaseline === 'function') {
                    window.SolsticeInsights.registerActionBaseline(item, donneesHabitat[item.zoneName], envDataGlobal);
                }
                window.SolsticeInsights?.recordNotificationEngagement?.('done', {
                    actionKey: item.actionKey,
                    zoneName: item.zoneName,
                    elapsedMin: item.elapsedMin ?? 0,
                    reactivityPercent: item.reactivityPercent ?? 100
                });
                window.SolsticeInsights?.labelManualGestureForCalibration?.(item.actionKey, item.zoneName, { source: 'manual_batch' });
                startWindowCloseTimerForItem(item);
            });

            const completedMap = {};
            Object.values(lifecycleState.recos || {}).forEach(i => {
                if (i.status === 'completed') completedMap[i.id] = true;
            });
            localStorage.setItem('SOLSTICE_CHECKED_RECOS', JSON.stringify(completedMap));
            saveRecoLifecycleState(lifecycleState);
            render();
            window.showSolsticeToast?.(`✅ ${immPending.length} geste(s) validé(s) d'un coup !`, 'success');
            return immPending.length;
        };

        function renderArbitrageCard(allRecs) {
            const container = document.getElementById('arbitrage-card-container');
            if (!container) return;
            // L'arbitrage Court Terme vs Long Terme est désormais intégré directement dans chaque carte d'action
            container.innerHTML = '';
            container.style.display = 'none';
        }

        // Arbitrage réservé aux vrais compromis où attendre / ne pas agir peut avoir un intérêt à long terme
        // (open_win_humidity et vmc_reduce retirés : aucune raison de conserver de la vapeur d'eau à long terme).
        const ARBITRAGE_ACTIONS = new Set([
            'free_cooling',
            'shutter_close',
            'anticipate_sun',
            'wall_precool',
            'wall_preheat',
            'heating_boost',
            'cooling_eco_guard'
        ]);

        function hasActionArbitrage(actionKey) {
            return ARBITRAGE_ACTIONS.has(actionKey);
        }

        function buildActionArbitrageHtml(actionKey, unitImpact, factor, itemOrGroup) {
            if (!hasActionArbitrage(actionKey)) return '';
            const u = unitImpact || { deltaPmv100: 0.15, kwh100: 0.10, eur100: 0.02 };
            const f = (typeof factor === 'number' && !isNaN(factor)) ? factor : 1.0;
            const pmvGain = (u.deltaPmv100 * f).toFixed(2);
            const eurGain = Math.abs(u.eur100 * f).toFixed(2).replace('.', ',');
            const durMin = itemOrGroup?.timerDurationMin || itemOrGroup?.ventDurationMin || 10;

            const views = {
                free_cooling: {
                    short: `Rafraîchit tout de suite (+${pmvGain} PMV, ${durMin} min) et évite ~+${eurGain} € de refroidissement.`,
                    long: `Attendre si un air plus humide ou une nuit beaucoup plus fraîche arrive : vous évitez de refroidir inutilement si le confort redevient neutre ou si une baisse météo est prévue.`
                },
                wall_precool: {
                    short: `Demande d'ouvrir au créneau frais (${durMin} min) pour décharger la chaleur des parois (+${pmvGain} PMV).`,
                    long: `Si aucune vague de chaleur ne dure au-delà de demain, ne pas sur-ventiler préserve le confort matinal sans refroidir excessivement les murs.`
                },
                wall_preheat: {
                    short: `Ouvrir ${durMin} min pendant la douceur pour pré-charger les parois (+${pmvGain} PMV).`,
                    long: `Si le pic doux est très court ou venteux, s'abstenir évite des courants d'air et la perte d'humidité intérieure.`
                },
                shutter_close: {
                    short: `Bloque le soleil direct tout de suite (+${pmvGain} PMV) et limite la surchauffe (+${eurGain} €).`,
                    long: `Ne pas fermer peut être utile en intersaison si une baisse de température arrive sous 24–48h : la lumière naturelle et l'appoint solaire rechargent gratuitement vos parois.`
                },
                anticipate_sun: {
                    short: `Fermer avant le pic réduit la luminosité cet après-midi mais évite ~+${eurGain} € de surchauffe.`,
                    long: `Rester ouvert conserve la lumière du jour et un apport gratuit si les nuits à venir restent fraîches (< 15 °C).`
                },
                heating_boost: {
                    short: `Remonte vite le confort (+${pmvGain} PMV) mais coûte ~-${eurGain} € d'énergie active.`,
                    long: `Attendre (ou ajouter un vêtement) permet d'économiser ces ${eurGain} € si un apport solaire ou un redoux est attendu prochainement.`
                },
                cooling_eco_guard: {
                    short: `Garde une fraîcheur maîtrisée (+${pmvGain} PMV, écart ≤ 6 °C) tout en économisant ~+${eurGain} €.`,
                    long: `Une consigne trop basse consomme beaucoup et accentue le choc thermique ; patienter jusqu'à la fraîcheur nocturne limite durablement la facture.`
                }
            };

            const v = views[actionKey] || {
                short: `Effet immédiat sur le confort (+${pmvGain} PMV).`,
                long: `Évaluer la météo à 24–48h avant d'agir si le confort est déjà proche de l'équilibre.`
            };

            return `
                <div class="action-arbitrage-box" style="margin-top: 0.65rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; background: #070D19; border: 1px solid #1E293B; border-radius: 10px; padding: 8px 10px;">
                    <div style="background: rgba(120, 53, 15, 0.25); border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 8px; padding: 7px 10px;">
                        <div style="font-size: 0.72rem; font-weight: 800; color: #FCD34D; text-transform: uppercase; margin-bottom: 2px;">⚡ Si vous agissez maintenant (Court terme)</div>
                        <div style="font-size: 0.78rem; color: #FDE68A; line-height: 1.38;">${v.short}</div>
                    </div>
                    <div style="background: rgba(6, 78, 59, 0.28); border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 8px; padding: 7px 10px;">
                        <div style="font-size: 0.72rem; font-weight: 800; color: #6EE7B7; text-transform: uppercase; margin-bottom: 2px;">⏳ Intérêt d'attendre / ne pas agir (Long terme)</div>
                        <div style="font-size: 0.78rem; color: #A7F3D0; line-height: 1.38;">${v.long}</div>
                    </div>
                </div>
            `;
        }

        // Formatage clair des gains : libellés explicites (aucune ambiguïté +/- entre économie et coût)
        function formatGainBadgeHtml(unitImpact, factor) {
            if (!unitImpact) return '';
            const f = (typeof factor === 'number' && !isNaN(factor)) ? factor : 1.0;
            const effPmvNum = (unitImpact.deltaPmv100 || 0) * f;
            const effEurNum = (unitImpact.eur100 || 0) * f;
            const proofTip = unitImpact.physicsProof ? `Calcul physique 2R2C : ${unitImpact.physicsProof}` : '';

            const pills = [];
            if (effPmvNum > 0.01) {
                pills.push(`<span class="impact-pill-pmv" title="${proofTip}">🎯 Confort : +${effPmvNum.toFixed(2).replace('.', ',')} PMV</span>`);
            }
            if (effEurNum > 0.005) {
                pills.push(`<span class="impact-pill-eur-pos" title="${proofTip}">💶 Économie : ${effEurNum.toFixed(2).replace('.', ',')} €</span>`);
            } else if (effEurNum < -0.005) {
                pills.push(`<span class="impact-pill-eur-neg" title="${proofTip}">⚡ Coût appoint : ${Math.abs(effEurNum).toFixed(2).replace('.', ',')} €</span>`);
            }
            return pills.join('');
        }

        function renderGroupedCards(groupList, container, emptyText) {
            if (!container) return;
            if (groupList.length === 0) {
                container.innerHTML = `<div style="color: #94A3B8; font-style: italic; padding: 0.5rem 0;">${emptyText}</div>`;
                return;
            }

            groupList.forEach(group => {
                const totalRooms = group.items.length;
                const firstItem = group.items[0];
                const vMeta = firstItem?.visualMeta || lifecycleState.recos[firstItem?.id]?.visualMeta || {
                    icon: '⚙️', equip: 'ÉQUIPEMENT', bg: 'rgba(30, 41, 59, 0.85)', color: '#CBD5E1', border: '#334155'
                };
                const timingBadgeHtml = group.level === 2
                    ? '<span class="level-badge level-2">🕒 Anticipation 24h</span>'
                    : (group.level === 3 ? '<span class="level-badge level-3">📅 Stratégie 48–72h</span>' : '');

                // ============================================================
                // CAS 1 : UNE SEULE PIÈCE CONCERNÉE
                // ============================================================
                if (totalRooms === 1) {
                    const item = group.items[0];
                    const tInfo = item.timeInfo || getActionTimeInfo(item, lifecycleState.recos[item.id]);
                    const uImp = item.unitImpact || lifecycleState.recos[item.id]?.unitImpact;
                    const gainPills = formatGainBadgeHtml(uImp, tInfo.factor);
                    const timerDur = item.timerDurationMin || item.ventDurationMin || 0;
                    const timerMeta = TIMED_ACTIONS_META[item.actionKey];
                    let btnActionText = '✅ Fait';
                    if (timerMeta && item.level !== 2 && item.timing !== 'anticipated' && timerDur > 0) {
                        const durTxt = `${timerDur} min`;
                        btnActionText = (item.actionKey === 'shutter_close')
                            ? `${timerMeta.icon} ${timerMeta.verb} (rappel ${durTxt})`
                            : `${timerMeta.icon} ${timerMeta.verb} (${durTxt})`;
                    }

                    const card = document.createElement('div');
                    card.className = `reco-card reco-card-single ${item.type || group.type || ''}`;
                    card.style.cssText = "display: flex; align-items: stretch; gap: 14px;";
                    card.onclick = (e) => {
                        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
                            window.solsticeToggleSingle(item.id, e);
                        }
                    };

                    card.innerHTML = `
                        <div class="actionable-visual-box" style="background: ${vMeta.bg}; color: ${vMeta.color}; border: 1px solid ${vMeta.border};">
                            <span class="actionable-icon-big">${vMeta.icon}</span>
                            <span class="actionable-name-tag">${vMeta.equip}</span>
                        </div>
                        <div style="flex: 1; min-width: 0;">
                            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 0.4rem;">
                                <div style="display: flex; gap: 7px; align-items: center; flex-wrap: wrap;">
                                    <span class="room-badge-bold">📍 ${item.zoneName}</span>
                                    ${timingBadgeHtml}
                                    ${item.occurrence > 1 ? `<span class="badge-occurrence">🔁 #${item.occurrence}</span>` : ''}
                                </div>
                                <button type="button" class="btn-validate-direct" onclick="window.solsticeToggleSingle('${item.id}', event)">
                                    ${btnActionText}
                                </button>
                            </div>
                            <div class="reco-title" style="margin-bottom: 0.25rem;">${item.title}</div>
                            <div class="reco-text">${item.text}</div>
                            <div class="impact-pills-row">
                                ${gainPills}
                            </div>
                            <details class="action-details-drawer" onclick="event.stopPropagation()" style="margin-top: 8px;">
                                <summary style="cursor: pointer; font-size: 0.76rem; font-weight: 700; color: #94A3B8; user-select: none;">
                                    ${hasActionArbitrage(item.actionKey) ? '⚖️ Arbitrage Court/Long terme &amp; Preuve 2R2C ▾' : '📐 Détail physique 2R2C ▾'}
                                </summary>
                                <div style="margin-top: 6px;">
                                    ${uImp?.physicsProof ? `<div style="font-size: 0.72rem; font-weight: 600; color: #CBD5E1; background: #070D19; border: 1px solid #334155; border-radius: 6px; padding: 5px 9px; margin-bottom: 6px;">📐 ${uImp.physicsProof}</div>` : ''}
                                    ${buildActionArbitrageHtml(item.actionKey, uImp, tInfo.factor, item)}
                                </div>
                            </details>
                        </div>
                    `;

                    container.appendChild(card);
                    return;
                }

                // ============================================================
                // CAS 2 : PLUSIEURS PIÈCES CONCERNÉES (Pièces & validation EN PREMIER)
                // ============================================================
                const totalVerres = group.items.reduce((sum, item) => sum + (item.nbVerres || 0), 0);
                const verresGroupTxt = `~${totalVerres} verre${totalVerres > 1 ? 's' : ''} d'eau au total`;

                let groupTitle = group.title;
                let groupText = group.text;

                if (group.actionKey === 'open_win_humidity') {
                    groupTitle = `Ouvrir les fenêtres (${totalRooms} pièces — ${verresGroupTxt})`;
                    groupText = `Ouvrez les fenêtres dans les ${totalRooms} pièces concernées (minuteur automatique) pour évacuer ${verresGroupTxt} sans refroidir les parois.`;
                } else if (group.actionKey === 'open_win_humidify') {
                    groupTitle = `Ré-humidifier naturellement (${totalRooms} pièces)`;
                    groupText = `Ouvrez brièvement 1 fenêtre dans ces ${totalRooms} pièces (avec minuteur).`;
                } else if (group.actionKey === 'free_heating') {
                    groupTitle = `Free-heating gratuit par les fenêtres (${totalRooms} pièces)`;
                    groupText = `L'air extérieur est plus doux (${envDataGlobal.t_ext.toFixed(1)} °C). Ouvrez dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'wall_preheat') {
                    groupTitle = (group.level === 2 || group.timing === 'anticipated' || group.timing === 'strategic')
                        ? `Anticiper la pré-charge des parois (${totalRooms} pièces)`
                        : `Pré-charger les parois par les fenêtres (${totalRooms} pièces)`;
                    groupText = `Profitez du créneau doux prévu pour recharger la masse thermique de vos parois.`;
                } else if (group.actionKey === 'wall_precool') {
                    groupTitle = (group.level === 2 || group.timing === 'anticipated' || group.timing === 'strategic')
                        ? `Anticiper la sur-ventilation des parois (${totalRooms} pièces)`
                        : `Décharger les parois par les fenêtres (${totalRooms} pièces)`;
                    groupText = `Profitez de la fraîcheur nocturne pour décharger la chaleur accumulée dans les parois.`;
                } else if (group.actionKey === 'vmc_boost') {
                    groupTitle = `Activer la VMC anti-humidité (${totalRooms} pièces)`;
                    groupText = `Passez la VMC en extraction ciblée dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'vmc_reduce' || group.actionKey === 'vmc_reduce_cold') {
                    groupTitle = `Réduire la VMC au débit minimal (${totalRooms} pièces)`;
                    groupText = `Limitez les pertes ou apports indésirables depuis l'extérieur dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'vmc_humidify') {
                    groupTitle = `Courte activation VMC — Ré-humidification (${totalRooms} pièces)`;
                    groupText = `Renouvelez brièvement l'air via la VMC dans ces ${totalRooms} pièces sans ouvrant.`;
                } else if (group.actionKey === 'vmc_night_cool') {
                    groupTitle = `VMC nocturne — Free-cooling de secours (${totalRooms} pièces)`;
                    groupText = `Pièces sans ouvrant disponible : activez la VMC pour profiter de la fraîcheur nocturne.`;
                } else if (group.actionKey === 'shutter_close') {
                    groupTitle = `Fermer les protections solaires (${totalRooms} pièces exposées)`;
                    groupText = `Bloquez le rayonnement direct avant le vitrage dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'shutter_reopen_shade') {
                    groupTitle = `Rouvrir les volets côté ombre (${totalRooms} pièces)`;
                    groupText = `Retrouvez la lumière naturelle et libérez la chaleur dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'shutter_open_night') {
                    groupTitle = (group.level === 2)
                        ? `À prévoir ce soir : Ouvrir les volets (${totalRooms} pièces)`
                        : `Ouvrir les volets pour la nuit (${totalRooms} pièces)`;
                    groupText = `Libérez la chaleur et facilitez le rafraîchissement nocturne dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'shutter_close_night' || group.actionKey === 'thermal_curtain') {
                    groupTitle = (group.level === 2)
                        ? `À ${sunsetDisplayStr} : Fermer volets et rideaux (${totalRooms} pièces)`
                        : `Fermer volets et rideaux pour la nuit (${totalRooms} pièces)`;
                    groupText = (group.level === 2)
                        ? `Rendez-vous thermique au coucher du soleil (${sunsetDisplayStr}) : fermez les protections dans ces ${totalRooms} pièces pour piéger la chaleur avant la nuit.`
                        : `Nuit tombée : fermez les volets/rideaux dans ces ${totalRooms} pièces pour couper l'effet paroi froide des vitrages.`;
                } else if (group.actionKey === 'free_cooling') {
                    groupTitle = `Ouvrir les fenêtres — Rafraîchissement gratuit (${totalRooms} pièces)`;
                    groupText = `Il fait plus frais dehors (${envDataGlobal.t_ext.toFixed(1)} °C). Ouvrez dans ces ${totalRooms} pièces.`;
                } else if (group.actionKey === 'sun_heat') {
                    groupTitle = `Ouvrir volets/rideaux au soleil (${totalRooms} pièces exposées)`;
                    groupText = `Captez le soleil gratuit dans ces ${totalRooms} pièces ensoleillées.`;
                } else if (group.actionKey === 'heating_boost') {
                    groupTitle = `Appoint chauffage ciblé (${totalRooms} pièces)`;
                    groupText = `Aucun apport gratuit disponible : relevez légèrement le thermostat (coût déduit des économies).`;
                } else if (group.actionKey === 'heating_trim') {
                    groupTitle = `Baisser le chauffage de -1 °C (${totalRooms} pièces)`;
                    groupText = `Surchauffe en saison de chauffe dans ces ${totalRooms} pièces : baissez d'un cran.`;
                } else if (group.actionKey === 'heating_inertia_cut') {
                    groupTitle = `Anticiper l'inertie chauffage (${totalRooms} pièces)`;
                    groupText = `Soleil ou douceur à venir sous 6h : abaissez dès maintenant.`;
                } else if (group.actionKey === 'heating_setback_night') {
                    groupTitle = `Passer en réduit nuit (${totalRooms} chambres)`;
                    groupText = `Abaissez la consigne vers 17,5–18 °C pour la nuit.`;
                } else if (group.actionKey === 'cooling_eco_guard') {
                    groupTitle = `Consigne climatisation éco (${totalRooms} pièces)`;
                    groupText = `Limitez l'écart à ≤ 6 °C avec l'extérieur et gardez les volets fermés côté soleil.`;
                } else if (group.actionKey === 'fan_assist') {
                    groupTitle = `Activer les brasseurs d'air (${totalRooms} pièces)`;
                    groupText = `Le brassage d'air abaisse la sensation de chaleur d'environ -2 °C (~25 W).`;
                }

                const avgGroupPmvGain = group.items.reduce((sum, item) => {
                    const itInfo = item.timeInfo || getActionTimeInfo(item, lifecycleState.recos[item.id]);
                    const uImp = item.unitImpact || lifecycleState.recos[item.id]?.unitImpact || { deltaPmv100: 0.15, kwh100: 0, eur100: 0 };
                    return sum + (uImp.deltaPmv100 * itInfo.factor);
                }, 0) / Math.max(1, totalRooms);

                const sumGroupKwh = group.items.reduce((sum, item) => {
                    const itInfo = item.timeInfo || getActionTimeInfo(item, lifecycleState.recos[item.id]);
                    const uImp = item.unitImpact || lifecycleState.recos[item.id]?.unitImpact || { deltaPmv100: 0.15, kwh100: 0, eur100: 0 };
                    return sum + (uImp.kwh100 * itInfo.factor);
                }, 0);

                const sumGroupEur = group.items.reduce((sum, item) => {
                    const itInfo = item.timeInfo || getActionTimeInfo(item, lifecycleState.recos[item.id]);
                    const uImp = item.unitImpact || lifecycleState.recos[item.id]?.unitImpact || { deltaPmv100: 0.15, kwh100: 0, eur100: 0 };
                    return sum + (uImp.eur100 * itInfo.factor);
                }, 0);

                const groupGainPills = formatGainBadgeHtml(
                    { deltaPmv100: avgGroupPmvGain, kwh100: sumGroupKwh, eur100: sumGroupEur },
                    1.0
                );

                const card = document.createElement('div');
                card.className = `reco-card ${group.type || ''}`;
                card.style.cssText = "display: flex; align-items: stretch; gap: 14px; width: 100%; box-sizing: border-box;";

                card.innerHTML = `
                    <div class="actionable-visual-box" style="background: ${vMeta.bg}; color: ${vMeta.color}; border: 1px solid ${vMeta.border};">
                        <span class="actionable-icon-big">${vMeta.icon}</span>
                        <span class="actionable-name-tag">${vMeta.equip}</span>
                    </div>
                    <div style="flex: 1; min-width: 0;">
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 0.45rem; flex-wrap: wrap;">
                            <div class="room-chips-container" style="flex: 1;">
                                ${timingBadgeHtml}
                                ${group.items.map(item => {
                                    const chipVerres = item.nbVerres ? `~${item.nbVerres} v.` : '';
                                    return `
                                        <button type="button"
                                                class="room-chip chip-pending"
                                                onclick="window.solsticeToggleSingle('${item.id}', event)"
                                                title="Valider dans ${item.zoneName}">
                                            <span class="chip-check">⬜</span>
                                            <span class="chip-name">📍 ${item.zoneName}</span>
                                            ${chipVerres ? `<span class="chip-pts">${chipVerres}</span>` : ''}
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                            <button type="button" class="btn-validate-direct" onclick="window.solsticeToggleGroup('${group.groupKey}', true)">
                                ⚡ Tout valider (${totalRooms})
                            </button>
                        </div>

                        <div class="reco-title" style="margin-bottom: 0.25rem;">${groupTitle}</div>
                        <div class="reco-text" style="margin-bottom: 0.45rem;">${groupText}</div>

                        <div class="impact-pills-row">
                            ${groupGainPills}
                        </div>
                        <details class="action-details-drawer" style="margin-top: 8px;">
                            <summary style="cursor: pointer; font-size: 0.76rem; font-weight: 700; color: #94A3B8; user-select: none;">
                                ${hasActionArbitrage(group.actionKey) ? '⚖️ Arbitrage Court/Long terme &amp; Preuve 2R2C ▾' : '📐 Détail physique 2R2C ▾'}
                            </summary>
                            <div style="margin-top: 6px;">
                                ${group.items[0]?.unitImpact?.physicsProof ? `<div style="font-size: 0.72rem; font-weight: 600; color: #CBD5E1; background: #070D19; border: 1px solid #334155; border-radius: 6px; padding: 5px 9px; margin-bottom: 6px;">📐 ${group.items[0].unitImpact.physicsProof}</div>` : ''}
                                ${buildActionArbitrageHtml(group.actionKey, { deltaPmv100: avgGroupPmvGain, kwh100: sumGroupKwh, eur100: sumGroupEur }, 1.0, group.items[0])}
                            </div>
                        </details>
                    </div>
                `;

                container.appendChild(card);
            });
        }

        // Rendu dédié des actions complétées
        function renderCompletedCards(completedList, container, emptyText) {
            if (!container) return;
            if (!completedList || completedList.length === 0) {
                container.innerHTML = `<div style="color: #94A3B8; font-style: italic; padding: 0.5rem 0;">${emptyText}</div>`;
                return;
            }

            completedList.forEach(item => {
                const card = document.createElement('div');
                card.className = `reco-card reco-card-single checked ${item.type || ''}`;
                card.style.cssText = "display: flex; gap: 12px; align-items: flex-start; opacity: 0.95;";
                card.onclick = (e) => {
                    if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'BUTTON') {
                        window.solsticeToggleSingle(item.id, e);
                    }
                };

                const compDate = item.completedAt ? new Date(item.completedAt) : new Date();
                const compHour = `${String(compDate.getHours()).padStart(2, '0')}h${String(compDate.getMinutes()).padStart(2, '0')}`;
                const delayTxt = formatElapsedTime(item.elapsedMs || ((item.elapsedMin || 0) * 60000));
                const pts = item.earnedPoints ?? item.basePoints ?? item.impactWeight ?? 15;
                const pct = item.reactivityPercent ?? 100;
                const factor = pct / 100;
                const gainBadge = formatGainBadgeHtml(item.unitImpact, factor);

                card.innerHTML = `
                    <div style="padding-top: 2px;">
                        <input type="checkbox"
                               checked
                               onchange="window.solsticeToggleSingle('${item.id}', event)"
                               style="width: 20px; height: 20px; cursor: pointer; accent-color: #10B981;">
                    </div>
                    <div style="flex: 1;">
                        <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 0.35rem; flex-wrap: wrap;">
                            <span class="room-badge-bold">📍 ${item.zoneName || 'Habitat'}</span>
                            ${item.occurrence > 1 ? `<span class="badge-occurrence">🔁 #${item.occurrence}</span>` : ''}
                            <span class="completed-meta">✅ ${compHour}</span>
                            ${gainBadge}
                        </div>
                        <div class="reco-title" style="margin-bottom: 0.25rem; text-decoration: line-through; opacity: 0.85;">${item.title}</div>
                        <div class="reco-text" style="font-size: 0.82rem; color: #94A3B8;">${item.text}</div>
                    </div>
                `;

                container.appendChild(card);
            });
        }

        // ============================================================
        // MINUTEURS ACTIFS POUR ACTIONS TEMPORAIRES (FENÊTRES, VMC, FERMETURES)
        // ============================================================
        const TIMED_ACTIONS_META = {
            open_win_humidity: {
                icon: '🪟', verb: 'Ouvrir', activeVerb: 'Aération en cours',
                endTitle: 'TEMPS D\'AÉRATION ÉCOULÉ',
                endBody: 'Refermez la/les fenêtre(s) maintenant pour préserver vos parois !',
                btnDone: '✅ J\'ai refermé la/les fenêtre(s)', btnShort: '✕ Refermée', defaultMin: 6
            },
            open_win_humidify: {
                icon: '💧', verb: 'Ouvrir', activeVerb: 'Ré-humidification en cours',
                endTitle: 'RÉ-HUMIDIFICATION TERMINÉE',
                endBody: 'Refermez la fenêtre maintenant pour stabiliser l\'hygrométrie.',
                btnDone: '✅ J\'ai refermé la fenêtre', btnShort: '✕ Refermée', defaultMin: 8
            },
            free_cooling: {
                icon: '🪟', verb: 'Ouvrir', activeVerb: 'Rafraîchissement en cours',
                endTitle: 'FIN DU RAFRAÎCHISSEMENT GRATUIT',
                endBody: 'Refermez les fenêtres avant que la température extérieure ne remonte.',
                btnDone: '✅ J\'ai refermé les fenêtres', btnShort: '✕ Refermées', defaultMin: 20
            },
            free_heating: {
                icon: '☀️', verb: 'Ouvrir', activeVerb: 'Free-heating en cours',
                endTitle: 'FIN DU FREE-HEATING',
                endBody: 'Refermez les fenêtres maintenant pour piéger la chaleur gratuite accumulée.',
                btnDone: '✅ J\'ai refermé les fenêtres', btnShort: '✕ Refermées', defaultMin: 30
            },
            wall_precool: {
                icon: '🌙', verb: 'Ouvrir', activeVerb: 'Décharge des parois en cours',
                endTitle: 'DÉCHARGE DES PAROIS TERMINÉE',
                endBody: 'Refermez les fenêtres avant la remontée thermique extérieure.',
                btnDone: '✅ J\'ai refermé les fenêtres', btnShort: '✕ Refermées', defaultMin: 45
            },
            wall_preheat: {
                icon: '🧱', verb: 'Ouvrir', activeVerb: 'Pré-charge des parois en cours',
                endTitle: 'PRÉ-CHARGE DES PAROIS TERMINÉE',
                endBody: 'Refermez les fenêtres avant le refroidissement extérieur.',
                btnDone: '✅ J\'ai refermé les fenêtres', btnShort: '✕ Refermées', defaultMin: 35
            },
            vmc_boost: {
                icon: '🌀', verb: 'Activer', activeVerb: 'Marche forcée VMC en cours',
                endTitle: 'FIN DE MARCHE FORCÉE VMC',
                endBody: 'Repassez la VMC en débit normal / refermez la trappe d\'extraction.',
                btnDone: '✅ VMC remise en débit normal', btnShort: '✕ Normal', defaultMin: 25
            },
            vmc_humidify: {
                icon: '🌀', verb: 'Activer', activeVerb: 'VMC ré-humidification en cours',
                endTitle: 'FIN VMC RÉ-HUMIDIFICATION',
                endBody: 'Repassez la VMC en débit normal maintenant.',
                btnDone: '✅ VMC remise en débit normal', btnShort: '✕ Normal', defaultMin: 20
            },
            vmc_night_cool: {
                icon: '🌀', verb: 'Activer', activeVerb: 'VMC nocturne en cours',
                endTitle: 'FIN VMC NOCTURNE',
                endBody: 'Coupez la marche forcée VMC avant le réchauffement diurne.',
                btnDone: '✅ VMC remise en débit normal', btnShort: '✕ Normal', defaultMin: 120
            },
            shutter_close: {
                icon: '🛡️', verb: 'Fermer', activeVerb: 'Protection solaire active',
                endTitle: 'SOLEIL PARTI DE LA FAÇADE',
                endBody: 'Le soleil n\'est plus direct sur cette façade : rouvrez les volets/stores pour retrouver la lumière.',
                btnDone: '✅ J\'ai rouvert les volets/stores', btnShort: '✕ Rouvert', defaultMin: 120
            }
        };

        function getActiveWindowTimers() {
            try {
                const raw = localStorage.getItem('SOLSTICE_WINDOW_TIMERS');
                return raw ? JSON.parse(raw) : {};
            } catch (e) {
                return {};
            }
        }

        function saveActiveWindowTimers(timers) {
            try {
                localStorage.setItem('SOLSTICE_WINDOW_TIMERS', JSON.stringify(timers));
            } catch (e) {}
        }

        function playWindowAlertChime() {
            try {
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                if (!AudioCtx) return;
                const ctx = new AudioCtx();
                const playTone = (freq, startOffset, duration) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
                    gain.gain.setValueAtTime(0.18, ctx.currentTime + startOffset);
                    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(ctx.currentTime + startOffset);
                    osc.stop(ctx.currentTime + startOffset + duration);
                };
                playTone(587.33, 0.0, 0.22); // Ré5
                playTone(880.00, 0.25, 0.38); // La5
            } catch (e) {}
        }

        function triggerWindowCloseNotification(timerObj) {
            playWindowAlertChime();
            const meta = TIMED_ACTIONS_META[timerObj.actionKey] || TIMED_ACTIONS_META.open_win_humidity;
            if ('Notification' in window && Notification.permission === 'granted') {
                try {
                    new Notification(`${meta.icon} SOLSTICE — ${meta.endTitle} (${timerObj.zoneName})`, {
                        body: `Les ${timerObj.durationMin} min dans ${timerObj.zoneName} sont écoulées. ${meta.endBody}`,
                        icon: 'https://cdn-icons-png.flaticon.com/512/869/869869.png'
                    });
                } catch (e) {}
            }
        }

        function startWindowCloseTimerForItem(item) {
            if (!item || !TIMED_ACTIONS_META[item.actionKey]) return;
            if (item.level === 2 || item.timing === 'anticipated') return;
            const meta = TIMED_ACTIONS_META[item.actionKey];
            const durationMin = item.timerDurationMin || item.ventDurationMin || meta.defaultMin;
            if (!durationMin || durationMin <= 0) return;
            if ('Notification' in window && Notification.permission === 'default') {
                try { Notification.requestPermission(); } catch (e) {}
            }
            const timers = getActiveWindowTimers();
            timers[item.id] = {
                id: item.id,
                zoneName: item.zoneName || 'Pièce',
                actionKey: item.actionKey,
                durationMin: durationMin,
                startedAt: Date.now(),
                endsAt: Date.now() + (durationMin * 60 * 1000),
                notified: false
            };
            saveActiveWindowTimers(timers);
            renderActiveWindowTimers();
        }

        function removeWindowCloseTimerForId(id) {
            const timers = getActiveWindowTimers();
            if (timers[id]) {
                delete timers[id];
                saveActiveWindowTimers(timers);
                renderActiveWindowTimers();
            }
        }

        window.solsticeDismissWindowTimer = function(id) {
            removeWindowCloseTimerForId(id);
        };

        window.solsticeTestWindowTimerAlert = function(id) {
            const timers = getActiveWindowTimers();
            if (timers[id]) {
                timers[id].endsAt = Date.now() + 2000;
                timers[id].notified = false;
                saveActiveWindowTimers(timers);
                renderActiveWindowTimers();
            }
        };

        function renderActiveWindowTimers() {
            const banner = document.getElementById('active-window-timers-banner');
            if (!banner) return;
            const timers = getActiveWindowTimers();
            const keys = Object.keys(timers);
            if (keys.length === 0) {
                banner.style.display = 'none';
                banner.innerHTML = '';
                return;
            }

            const now = Date.now();
            let updatedStore = false;

            const cardsHtml = keys.map(k => {
                const t = timers[k];
                const meta = TIMED_ACTIONS_META[t.actionKey] || TIMED_ACTIONS_META.open_win_humidity;
                const remMs = t.endsAt - now;
                const isExpired = remMs <= 0;

                if (isExpired && !t.notified) {
                    t.notified = true;
                    updatedStore = true;
                    triggerWindowCloseNotification(t);
                }

                if (isExpired) {
                    return `
                        <div style="background: rgba(127, 29, 29, 0.4); border: 2px solid #EF4444; border-radius: 12px; padding: 14px 16px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; box-shadow: 0 4px 14px rgba(239, 68, 68, 0.25);">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <span style="font-size: 1.5rem;">🔔</span>
                                <div>
                                    <div style="font-weight: 800; color: #FECACA; font-size: 0.98rem;">
                                        ${meta.endTitle} — 📍 ${t.zoneName}
                                    </div>
                                    <div style="font-size: 0.85rem; color: #FCA5A5; margin-top: 2px;">
                                        Les ${t.durationMin} min sont terminées : <strong>${meta.endBody}</strong>
                                    </div>
                                </div>
                            </div>
                            <button type="button" onclick="window.solsticeDismissWindowTimer('${t.id}')" style="background: #10B981; color: #052E16; border: none; border-radius: 8px; padding: 8px 14px; font-weight: 800; font-size: 0.85rem; cursor: pointer;">
                                ${meta.btnDone}
                            </button>
                        </div>
                    `;
                } else {
                    const totalSec = Math.ceil(remMs / 1000);
                    const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
                    const ss = String(totalSec % 60).padStart(2, '0');
                    return `
                        <div style="background: rgba(12, 74, 110, 0.35); border: 1px solid #38BDF8; border-radius: 12px; padding: 12px 16px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;">
                            <div style="display: flex; align-items: center; gap: 10px;">
                                <span style="font-size: 1.35rem;">${meta.icon}</span>
                                <div>
                                    <div style="font-weight: 800; color: #BAE6FD; font-size: 0.92rem;">
                                        ${meta.activeVerb} dans 📍 ${t.zoneName} — Rappel dans <span style="font-family: monospace; font-size: 1.05rem; background: rgba(14, 165, 233, 0.25); padding: 2px 7px; border-radius: 6px; color: #7DD3FC;">${mm}:${ss}</span>
                                    </div>
                                    <div style="font-size: 0.8rem; color: #94A3B8; margin-top: 2px;">
                                        Vous serez notifié automatiquement dès la fin du compte à rebours (${t.durationMin} min).
                                    </div>
                                </div>
                            </div>
                            <div style="display: flex; gap: 6px; align-items: center;">
                                <button type="button" onclick="window.solsticeTestWindowTimerAlert('${t.id}')" style="background: rgba(14, 165, 233, 0.2); color: #7DD3FC; border: 1px solid rgba(56, 189, 248, 0.45); border-radius: 6px; padding: 5px 10px; font-weight: 700; font-size: 0.75rem; cursor: pointer;" title="Tester l'alerte de fin de chrono dans 2 secondes">
                                    🔔 Tester alerte (2s)
                                </button>
                                <button type="button" onclick="window.solsticeDismissWindowTimer('${t.id}')" style="background: #1E293B; color: #E2E8F0; border: 1px solid #334155; border-radius: 6px; padding: 5px 10px; font-weight: 700; font-size: 0.75rem; cursor: pointer;">
                                    ${meta.btnShort}
                                </button>
                            </div>
                        </div>
                    `;
                }
            }).join('');

            if (updatedStore) saveActiveWindowTimers(timers);
            banner.style.display = 'block';
            banner.innerHTML = cardsHtml;
        }

        setInterval(renderActiveWindowTimers, 1000);

        window.solsticeToggleSingle = function(id, event) {
            if (event) {
                event.preventDefault();
                event.stopPropagation();
            }
            const now = Date.now();
            let item = lifecycleState.recos[id];
            if (!item) {
                item = { id, appearedAt: now, status: 'active' };
                lifecycleState.recos[id] = item;
            }

            if (item.status === 'completed') {
                // Décochage : Restauration de l'état actif (réversibilité stricte)
                item.status = 'active';
                item.completedAt = null;
                item.earnedPoints = null;
                item.reactivityPercent = null;
                removeWindowCloseTimerForId(item.id);

                // Nettoyer les occurrences actives ultérieures redondantes pour ce même baseId
                const baseId = item.baseId || item.id.split('#')[0];
                Object.values(lifecycleState.recos || {}).forEach(other => {
                    if (other.id !== item.id && (other.baseId === baseId || other.id.startsWith(baseId + '#'))) {
                        if (other.status === 'active') {
                            delete lifecycleState.recos[other.id];
                        }
                    }
                });
            } else {
                // Cochage : Calcul précis des points avec dépréciation temporelle
                const timeInfo = getActionTimeInfo(item, item);
                item.status = 'completed';
                item.completedAt = now;
                item.earnedPoints = timeInfo.currentPoints;
                item.reactivityPercent = timeInfo.percent;
                item.elapsedMin = timeInfo.elapsedMin;
                item.elapsedMs = timeInfo.elapsedMs;
                if (window.SolsticeInsights && typeof window.SolsticeInsights.registerActionBaseline === 'function') {
                    window.SolsticeInsights.registerActionBaseline(item, donneesHabitat[item.zoneName], envDataGlobal);
                }
                window.SolsticeInsights?.recordNotificationEngagement?.('done', {
                    actionKey: item.actionKey,
                    zoneName: item.zoneName,
                    elapsedMin: item.elapsedMin ?? 0,
                    reactivityPercent: item.reactivityPercent ?? 100
                });
                window.SolsticeInsights?.labelManualGestureForCalibration?.(item.actionKey, item.zoneName, { source: 'manual_batch' });
                startWindowCloseTimerForItem(item);
            }

            const completedMap = {};
            Object.values(lifecycleState.recos || {}).forEach(i => {
                if (i.status === 'completed') completedMap[i.id] = true;
            });
            localStorage.setItem('SOLSTICE_CHECKED_RECOS', JSON.stringify(completedMap));

            saveRecoLifecycleState(lifecycleState);
            render();
        };

        window.solsticeToggleGroup = function(groupKey, targetState) {
            const now = Date.now();
            const allRecs = getAllRecommendations();
            allRecs.filter(r => `${r.actionKey}__${r.level}__${r.timing}` === groupKey).forEach(rec => {
                let item = lifecycleState.recos[rec.id];
                if (!item) {
                    item = { 
                        id: rec.id, 
                        baseId: rec.baseId,
                        occurrence: rec.occurrence || 1,
                        actionKey: rec.actionKey,
                        zoneId: rec.zoneId,
                        zoneName: rec.zoneName,
                        title: rec.title,
                        text: rec.text,
                        level: rec.level,
                        timing: rec.timing,
                        type: rec.type,
                        impactWeight: rec.impactWeight,
                        ventDurationMin: rec.ventDurationMin || rec.timerDurationMin || 0,
                        timerDurationMin: rec.timerDurationMin || rec.ventDurationMin || 0,
                        unitImpact: rec.unitImpact,
                        appearedAt: rec.appearedAt || now, 
                        status: 'active' 
                    };
                    lifecycleState.recos[rec.id] = item;
                }

                if (targetState) {
                    const timeInfo = getActionTimeInfo(rec, item);
                    item.status = 'completed';
                    item.completedAt = now;
                    item.earnedPoints = timeInfo.currentPoints;
                    item.reactivityPercent = timeInfo.percent;
                    item.elapsedMin = timeInfo.elapsedMin;
                    item.elapsedMs = timeInfo.elapsedMs;
                    if (window.SolsticeInsights && typeof window.SolsticeInsights.registerActionBaseline === 'function') {
                        window.SolsticeInsights.registerActionBaseline(item, donneesHabitat[item.zoneName], envDataGlobal);
                    }
                    window.SolsticeInsights?.recordNotificationEngagement?.('done', {
                        actionKey: item.actionKey,
                        zoneName: item.zoneName,
                        elapsedMin: item.elapsedMin ?? 0,
                        reactivityPercent: item.reactivityPercent ?? 100
                    });
                    window.SolsticeInsights?.labelManualGestureForCalibration?.(item.actionKey, item.zoneName, { source: 'manual_group' });
                    startWindowCloseTimerForItem(item);
                } else {
                    item.status = 'active';
                    item.completedAt = null;
                    item.earnedPoints = null;
                    item.reactivityPercent = null;
                    removeWindowCloseTimerForId(item.id);
                }
            });

            const completedMap = {};
            Object.values(lifecycleState.recos || {}).forEach(i => {
                if (i.status === 'completed') completedMap[i.id] = true;
            });
            localStorage.setItem('SOLSTICE_CHECKED_RECOS', JSON.stringify(completedMap));

            saveRecoLifecycleState(lifecycleState);
            render();
        };

        // ============================================================
        // MOTEUR DE CALCUL THERMODYNAMIQUE DYNAMIQUE
        // ============================================================
        // Anti-ping-pong : réduit ou annule le gain des actions opposées enchaînées trop rapidement sur le même équipement/pièce
        function getOppositeActionFactorMap(completedItems) {
            const factors = {};
            const familyOf = (k) => {
                if (['shutter_close', 'shutter_close_night', 'thermal_curtain', 'anticipate_sun'].includes(k)) return { fam: 'shutter', pol: 'close' };
                if (['sun_heat', 'shutter_reopen_shade', 'shutter_open_night'].includes(k)) return { fam: 'shutter', pol: 'open' };
                if (['vmc_boost', 'vmc_humidify', 'vmc_night_cool'].includes(k)) return { fam: 'vmc', pol: 'on' };
                if (k === 'vmc_reduce' || k === 'vmc_reduce_cold') return { fam: 'vmc', pol: 'off' };
                if (k === 'heating_boost') return { fam: 'heat', pol: 'up' };
                if (['heating_trim', 'heating_inertia_cut', 'heating_setback_night'].includes(k)) return { fam: 'heat', pol: 'down' };
                return null;
            };
            const byRoomFam = {};
            completedItems.forEach(it => {
                if (!it || !it.id) return;
                factors[it.id] = 1.0;
                const info = familyOf(it.actionKey);
                if (!info) return;
                const roomKey = it.zoneId || it.zoneName || 'global';
                const gKey = `${roomKey}::${info.fam}`;
                if (!byRoomFam[gKey]) byRoomFam[gKey] = [];
                byRoomFam[gKey].push({ it, pol: info.pol, ts: it.completedAt || 0 });
            });
            Object.values(byRoomFam).forEach(list => {
                list.sort((a, b) => a.ts - b.ts);
                for (let i = 1; i < list.length; i++) {
                    const prev = list[i - 1];
                    const cur = list[i];
                    if (prev.pol === cur.pol) continue;
                    const dtMin = Math.max(0, (cur.ts - prev.ts) / 60000);
                    const soldHorizonMin = Math.max(60, Number(prev.it.expectedDurationMin) || 60);
                    // Action anticipée (level 2) inversée avant même son créneau -> aucun gain
                    if ((prev.it.level === 2 || prev.it.timing === 'anticipated') && dtMin < 180) {
                        factors[prev.it.id] = 0;
                        factors[cur.it.id] = 0;
                    } else if (dtMin < 15) {
                        factors[prev.it.id] = 0;
                        factors[cur.it.id] = 0;
                    } else if (dtMin < soldHorizonMin) {
                        const pr = Math.max(0, Math.min(1, dtMin / soldHorizonMin));
                        factors[prev.it.id] = Math.min(factors[prev.it.id], pr);
                    }
                }
            });
            return factors;
        }

        function calculateFinancialImpact(allRecs) {
            let savedKwhDay = 0;
            let savedEurDay = 0;
            let earnedPointsToday = 0;

            const selectedZone = currentZoneId;
            const defaultCostPerKwh = getEnergyCostPerKwh(houseConfig[selectedZone] || null);

            const completedItems = Object.values(lifecycleState.recos || {}).filter(item => item.status === 'completed');
            const antiPingPongFactors = getOppositeActionFactorMap(completedItems);

            completedItems.forEach(item => {
                const oppFactor = (antiPingPongFactors[item.id] !== undefined) ? antiPingPongFactors[item.id] : 1.0;
                earnedPointsToday += Math.round((item.earnedPoints ?? item.basePoints ?? item.impactWeight ?? 15) * oppFactor);
                const reactivityFactor = (item.reactivityPercent !== undefined ? item.reactivityPercent / 100 : 1.0) * oppFactor;

                if (item.unitImpact && typeof item.unitImpact.kwh100 === 'number') {
                    const itemKwh = item.unitImpact.kwh100 * reactivityFactor;
                    const itemEur = (typeof item.unitImpact.eur100 === 'number')
                        ? (item.unitImpact.eur100 * reactivityFactor)
                        : (itemKwh * defaultCostPerKwh);
                    savedKwhDay += itemKwh;
                    savedEurDay += itemEur;
                    return;
                }
            });

            return { savedKwhDay, savedEurDay, earnedPointsToday };
        }

        function updateMetrics(allRecs) {
            const { savedKwhDay, savedEurDay, earnedPointsToday } = calculateFinancialImpact(allRecs);

            let pendingPossiblePoints = 0;
            allRecs.forEach(r => {
                const item = lifecycleState.recos[r.id];
                if (!item || item.status !== 'completed') {
                    pendingPossiblePoints += (r.timeInfo?.currentPoints || r.impactWeight || 15);
                }
            });

            const totalPossiblePointsToday = earnedPointsToday + pendingPossiblePoints;

            let totalHistoricalScorePts = parseInt(localStorage.getItem('SOLSTICE_CAGNOTTE_SCORE_PTS')) || 0;
            let totalCagnotteEur = parseFloat(localStorage.getItem('SOLSTICE_CAGNOTTE_EUR')) || 0.0;

            const todayScoreEl = document.getElementById('disp-today-score');
            const scoreBarEl = document.getElementById('scoreBar');
            if (todayScoreEl) {
                todayScoreEl.textContent = `+${earnedPointsToday} / +${totalPossiblePointsToday} pts`;
            }
            if (scoreBarEl) {
                const pctToday = totalPossiblePointsToday > 0 ? Math.round((earnedPointsToday / totalPossiblePointsToday) * 100) : 100;
                scoreBarEl.style.width = `${pctToday}%`;
            }

            const totalXpEl = document.getElementById('disp-total-xp');
            if (totalXpEl) {
                totalXpEl.textContent = `${totalHistoricalScorePts + earnedPointsToday} pts XP`;
            }

            const eurDayEl = document.getElementById('disp-daily-savings-eur');
            const kwhDayEl = document.getElementById('disp-daily-savings-kwh');
            const totalEurEl = document.getElementById('disp-cagnotte-total');

            if (eurDayEl) {
                eurDayEl.textContent = savedEurDay < -0.005
                    ? `Coût ${Math.abs(savedEurDay).toFixed(2).replace('.', ',')} €`
                    : `${savedEurDay.toFixed(2).replace('.', ',')} €`;
                eurDayEl.style.color = savedEurDay < -0.005 ? '#FB923C' : (savedEurDay > 0.005 ? '#34D399' : '#F8FAFC');
            }
            // Cumul du mois calendaire (YYYY-MM)
            try {
                const nowDt = new Date();
                const monthKey = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}`;
                const dayKey = `${monthKey}-${String(nowDt.getDate()).padStart(2, '0')}`;
                const rawM = localStorage.getItem('SOLSTICE_MONTHLY_SAVINGS');
                const monthlyMap = rawM ? JSON.parse(rawM) : {};
                if (!monthlyMap[monthKey] || typeof monthlyMap[monthKey] !== 'object') monthlyMap[monthKey] = {};
                monthlyMap[monthKey][dayKey] = parseFloat(savedEurDay.toFixed(4));
                localStorage.setItem('SOLSTICE_MONTHLY_SAVINGS', JSON.stringify(monthlyMap));
                const monthTotal = Object.values(monthlyMap[monthKey]).reduce((s, v) => s + (Number(v) || 0), 0);
                const monthEl = document.getElementById('disp-monthly-savings-eur');
                if (monthEl) {
                    const monthLabel = nowDt.toLocaleDateString('fr-FR', { month: 'long' });
                    monthEl.innerHTML = `Cumul ${monthLabel} : <strong style="color:${monthTotal < -0.005 ? '#FB923C' : '#6EE7B7'};">${monthTotal.toFixed(2).replace('.', ',')} €</strong>`;
                }
            } catch (e) {}
            if (kwhDayEl) {
                if (savedKwhDay >= 0) {
                    kwhDayEl.textContent = `${savedKwhDay.toFixed(2)} kWh/j évités aujourd'hui`;
                    kwhDayEl.style.color = '#64748b';
                } else {
                    kwhDayEl.textContent = `${savedKwhDay.toFixed(2)} kWh/j (appoint déduit)`;
                    kwhDayEl.style.color = '#c2410c';
                }
            }
            if (totalEurEl) {
                const netCagnotte = totalCagnotteEur + savedEurDay;
                totalEurEl.textContent = `${netCagnotte.toFixed(2).replace('.', ',')} €`;
                totalEurEl.style.color = netCagnotte < -0.005 ? '#c2410c' : '#15803d';
            }

            const dispInitEl = document.getElementById('disp-pmv-init');
            const simEl = document.getElementById('disp-pmv-sim');
            const selectedZone = currentZoneId;
            const zonesMap = getAvailableZonesMap();

            // Alignement strict avec le Tableau de Bord (engine.js) + prise en compte de tStruct et de la physique 2R2C de chaque pièce
            if (selectedZone === 'all') {
                let totalVol = 0;
                let weightedPmvInit = 0;
                let weightedPmvSim = 0;

                const includeBuffer = localStorage.getItem('SOLSTICE_INCLUDE_BUFFER') !== 'false';
                const scanData = (store.getScanData && store.getScanData()) || {};

                Object.keys(scanData).forEach(nomPiece => {
                    if (nomPiece.startsWith('__')) return;
                    const rData = scanData[nomPiece];
                    if (!rData || rData.ta === undefined || isNaN(rData.ta) || rData.rh === undefined || isNaN(rData.rh)) return;

                    const zConfig = (engine.getZoneConfigByName ? engine.getZoneConfigByName(nomPiece) : null) 
                                 || houseConfig[nomPiece] 
                                 || Object.values(houseConfig).find(z => z && z.name === nomPiece)
                                 || { area: 15, height: 2.5 };

                    const zId = Object.keys(houseConfig).find(k => houseConfig[k]?.name === nomPiece) || nomPiece.toLowerCase().replace(/[^a-z0-9]/g, '_');

                    if (engine.isOutdoorZone ? engine.isOutdoorZone(nomPiece, zConfig) : isExteriorZone(zId, zConfig)) return;
                    if (!includeBuffer && (engine.isBufferZone ? engine.isBufferZone(nomPiece, zConfig) : isBufferZone(zId, zConfig))) return;

                    const area = parseFloat(zConfig.area) || 15;
                    const height = parseFloat(zConfig.height) || 2.5;
                    const vol = area * height;

                    const baseTa = rData.ta;
                    const baseRh = rData.rh ?? 50;
                    const tStruct = engine.updateStructureTemperature ? engine.updateStructureTemperature(nomPiece, baseTa) : baseTa;
                    const baseTr = engine.calculateMeanRadiantTemp ? engine.calculateMeanRadiantTemp(zConfig, baseTa, tStruct) : baseTa;
                    const baseVel = engine.calculateAirVelocity ? engine.calculateAirVelocity(zConfig, nomPiece) : 0.1;
                    const { met, totalClo } = engine.getBaseCloAndMet ? engine.getBaseCloAndMet(zConfig) : { met: 1.2, totalClo: 1.0 };

                    const pmvI = engine.calculatePMV ? engine.calculatePMV(baseTa, baseTr, baseVel, baseRh, met, totalClo) : 0;

                    // Actions cochées pour cette pièce et réactivité moyenne
                    const checkedActionKeys = [];
                    let sumRf = 0;
                    Object.values(lifecycleState.recos || {}).forEach(item => {
                        if (item.status === 'completed' && (item.zoneId === zId || item.zoneName === nomPiece)) {
                            checkedActionKeys.push(item.actionKey);
                            sumRf += ((item.reactivityPercent ?? 100) / 100);
                        }
                    });
                    const avgRf = checkedActionKeys.length > 0 ? (sumRf / checkedActionKeys.length) : 1.0;

                    const baseState = { ta: baseTa, tr: baseTr, vel: baseVel, rh: baseRh, met, clo: totalClo, reactivityFactor: avgRf, zoneConfig: zConfig };
                    const simRes = engine.evaluateSimulatedPMV ? engine.evaluateSimulatedPMV(baseState, checkedActionKeys, envDataGlobal, zConfig) : { pmv: pmvI };

                    totalVol += vol;
                    weightedPmvInit += pmvI * vol;
                    weightedPmvSim += simRes.pmv * vol;
                });

                const finalPmvInit = totalVol > 0 ? (weightedPmvInit / totalVol) : 0;
                const finalPmvSim = totalVol > 0 ? (weightedPmvSim / totalVol) : 0;

                const pmvToHuman = (v) => v < -0.75 ? 'Froid' : (v < -0.25 ? 'Frais' : (v > 0.75 ? 'Chaud' : (v > 0.30 ? 'Doux' : 'Confort')));
                if (dispInitEl) {
                    dispInitEl.textContent = pmvToHuman(finalPmvInit);
                    dispInitEl.title = `PMV estimé : ${(finalPmvInit > 0 ? '+' : '') + finalPmvInit.toFixed(2)}`;
                }
                if (simEl) {
                    simEl.textContent = pmvToHuman(finalPmvSim);
                    simEl.title = `PMV simulé : ${(finalPmvSim > 0 ? '+' : '') + finalPmvSim.toFixed(2)}`;
                    simEl.style.color = Math.abs(finalPmvSim) <= 0.35 ? '#4ade80' : (finalPmvSim > 0.35 ? '#f87171' : '#38bdf8');
                }
            } else {
                const roomName = zonesMap[selectedZone] || selectedZone;
                const targetZoneConfig = houseConfig[selectedZone] || null;
                const roomData = donneesHabitat[roomName] || { ta: 20, rh: 50 };

                const baseTa = roomData.ta;
                const tStruct = engine.updateStructureTemperature ? engine.updateStructureTemperature(roomName, baseTa) : baseTa;
                const baseTr = engine.calculateMeanRadiantTemp ? engine.calculateMeanRadiantTemp(targetZoneConfig, baseTa, tStruct) : baseTa;
                const baseVel = engine.calculateAirVelocity ? engine.calculateAirVelocity(targetZoneConfig, roomName) : 0.1;
                const { met, totalClo } = engine.getBaseCloAndMet ? engine.getBaseCloAndMet(targetZoneConfig) : { met: 1.2, totalClo: 1.0 };

                const checkedActionKeys = [];
                let sumRf = 0;
                Object.values(lifecycleState.recos || {}).forEach(item => {
                    if (item.status === 'completed' && (item.zoneId === selectedZone || item.zoneName === roomName)) {
                        checkedActionKeys.push(item.actionKey);
                        sumRf += ((item.reactivityPercent ?? 100) / 100);
                    }
                });
                const avgRf = checkedActionKeys.length > 0 ? (sumRf / checkedActionKeys.length) : 1.0;

                const baseState = { ta: baseTa, tr: baseTr, vel: baseVel, rh: roomData.rh, met, clo: totalClo, reactivityFactor: avgRf };
                const pmvInit = engine.calculatePMV ? engine.calculatePMV(baseTa, baseTr, baseVel, roomData.rh, met, totalClo) : 0;
                const simulation = engine.evaluateSimulatedPMV ? engine.evaluateSimulatedPMV(baseState, checkedActionKeys, envDataGlobal) : { pmv: pmvInit };

                const pmvToHumanOne = (v) => v < -0.75 ? 'Froid' : (v < -0.25 ? 'Frais' : (v > 0.75 ? 'Chaud' : (v > 0.30 ? 'Doux' : 'Confort')));
                if (dispInitEl) {
                    dispInitEl.textContent = pmvToHumanOne(pmvInit);
                    dispInitEl.title = `PMV estimé : ${(pmvInit > 0 ? '+' : '') + pmvInit.toFixed(2)}`;
                }
                if (simEl) {
                    const pmvSimulated = simulation.pmv;
                    simEl.textContent = pmvToHumanOne(pmvSimulated);
                    simEl.title = `PMV simulé : ${(pmvSimulated > 0 ? '+' : '') + pmvSimulated.toFixed(2)}`;
                    simEl.style.color = Math.abs(pmvSimulated) <= 0.35 ? 'var(--eco, #2ecc71)' : (pmvSimulated > 0.35 ? 'var(--hot, #e74c3c)' : 'var(--cold, #3498db)');
                }
            }

            // Mise à jour dynamique du Score de Régularité du Confort (70% temps confort + 30% réactivité)
            const regScore = window.SolsticeInsights?.computeComfortRegularityScore?.(null, lifecycleState);
            const completedRatio = totalPossiblePointsToday > 0 ? (earnedPointsToday / totalPossiblePointsToday) : 0.0;
            const habitatMetrics = (engine.calculateGlobalHabitatMetrics ? engine.calculateGlobalHabitatMetrics() : null) || {
                avgPMV: 0,
                avgRH: 50,
                avgTau: 20,
                totalBilanNetKwh: 0
            };
            const harmonyFn = engine.calculateHabitatHarmonyScore || engine.calculateHabitatAccordageScore;
            const harmony = (harmonyFn ? harmonyFn(habitatMetrics, completedRatio) : null) || {
                score: Math.min(100, Math.round(70 + (completedRatio * 30))),
                badge: "Maîtrise Optimale",
                color: "#10B981"
            };

            const regEl = document.getElementById('disp-regularity-score');
            const regSubEl = document.getElementById('disp-regularity-sub');
            const regExplainEl = document.getElementById('disp-regularity-explain');
            const accordageScoreEl = document.getElementById('disp-accordage-score');
            const accordageBadgeEl = document.getElementById('disp-accordage-badge');
            const accordageBarEl = document.getElementById('accordageBar');

            const displayScore = (regScore && (regScore.totalSamples > 0 || regScore.actionsEvaluated > 0)) ? regScore.score100 : harmony.score;
            const displayLabel = (regScore && (regScore.totalSamples > 0 || regScore.actionsEvaluated > 0)) ? regScore.label : harmony.badge;

            if (regEl) regEl.innerHTML = `${displayScore} <span class="hud-unit">/ 100</span>`;
            if (regSubEl && regScore) {
                const reactPart = regScore.avgResponseMin !== null ? ` · réactivité moy. ${regScore.avgResponseMin} min` : ' · agissez vite pour booster le score';
                regSubEl.textContent = `${regScore.comfortTimePct} % en zone confort${reactPart}`;
            }
            if (regExplainEl) {
                let advice = '';
                if (displayScore >= 75) {
                    advice = 'Bravo ! Vos pièces restent stables en zone de confort et vous réagissez rapidement aux gestes utiles.';
                } else if (displayScore >= 50) {
                    advice = 'Bon équilibre. Pour progresser : réalisez les gestes recommandés plus tôt et vérifiez les pièces qui s\'écartent du confort.';
                } else {
                    advice = 'Marge de progression importante : agir dès les premiers rappels évite que les parois ne refroidissent ou ne surchauffent.';
                }
                const statTxt = (regScore && regScore.totalSamples > 0)
                    ? ` (${regScore.comfortTimePct} % du temps en confort${regScore.avgResponseMin !== null ? `, délai moyen ${regScore.avgResponseMin} min` : ''})`
                    : '';
                regExplainEl.textContent = advice + statTxt;
            }
            if (accordageScoreEl) accordageScoreEl.innerHTML = `${displayScore} <span class="unit" style="font-size: 1rem; color: #94A3B8;">/ 100</span>`;
            if (accordageBadgeEl) {
                accordageBadgeEl.textContent = displayLabel;
                accordageBadgeEl.style.color = displayScore >= 75 ? '#6EE7B7' : (displayScore >= 50 ? '#FCD34D' : '#FCA5A5');
            }
            if (accordageBarEl) accordageBarEl.style.width = `${displayScore}%`;
        }

        window.resetCagnotte = function() {
            localStorage.removeItem('SOLSTICE_CAGNOTTE_EUR');
            localStorage.removeItem('SOLSTICE_CAGNOTTE_SCORE_PTS');
            localStorage.removeItem('SOLSTICE_RECO_LIFECYCLE');
            lifecycleState = { lastDate: TODAY_KEY, recos: {} };
            render();
        };

        render();

    } catch (err) {
        console.error("Erreur d'initialisation Solstice Recos :", err);
    }
});
