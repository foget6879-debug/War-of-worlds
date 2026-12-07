(function () {
      'use strict';

      // --- Map ---
      var canvasRenderer = L.canvas({ padding: 0.5, tolerance: 2 });
      var map = L.map('map', {
        center: [20, 10], zoom: 3, minZoom: 1, maxZoom: 15,
        worldCopyJump: false, zoomControl: true, preferCanvas: true, renderer: canvasRenderer,
        fadeAnimation: false, markerZoomAnimation: true, zoomAnimation: true,
        updateWhenIdle: true, updateWhenZooming: false, inertia: true, maxBoundsViscosity: 1.0
      });
      var WORLD_BOUNDS = L.latLngBounds(L.latLng(-85, -180), L.latLng(85, 180));
      map.setMaxBounds(WORLD_BOUNDS);
      function clampToBounds() {
        var size = map.getSize();
        if (!size || !size.x || !size.y) return;
        var c = map.getCenter();
        var lat = Math.max(-60, Math.min(60, c.lat || 0));
        var span = Math.max(200, Math.min(size.x, size.y));
        var maxZoom = Math.floor(Math.log2((156543.03392 * Math.cos(lat * Math.PI / 180)) / (3000 / span)));
        maxZoom = Math.max(2, Math.min(22, maxZoom));
        if (map.getMaxZoom() !== maxZoom) map.setMaxZoom(maxZoom);
        if (map.getZoom() > maxZoom) map.setZoom(maxZoom, { animate: false });
        map.panInsideBounds(WORLD_BOUNDS, { animate: false });
      }
      map.whenReady(clampToBounds);
      map.on('resize', function () { map.invalidateSize(); clampToBounds(); });
      map.on('moveend', clampToBounds);
      map.on('zoomend', clampToBounds);

      var terrainBase = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19, maxNativeZoom: 8, updateWhenIdle: false, updateWhenZooming: true, keepBuffer: 8, crossOrigin: true,
        className: 'terrain-base',
        attribution: 'Tiles &copy; Esri - World Physical Map'
      });
      var terrainHillshade = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19, maxNativeZoom: 13, updateWhenIdle: false, updateWhenZooming: true, keepBuffer: 8, crossOrigin: true,
        opacity: 0.55, className: 'terrain-hillshade',
        attribution: 'Tiles &copy; Esri - World Shaded Relief'
      });
      var tileBackup = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17, maxNativeZoom: 17, subdomains: 'abc', updateWhenIdle: false, updateWhenZooming: true, keepBuffer: 8, crossOrigin: true,
        attribution: 'Tiles &copy; OpenTopoMap (CC-BY-SA)'
      });
      var activeTerrainMode = null;
      function setTerrainMode(mode) {
        if (activeTerrainMode === mode) return;
        try { map.removeLayer(terrainBase); } catch (e) {}
        try { map.removeLayer(terrainHillshade); } catch (e) {}
        try { map.removeLayer(tileBackup); } catch (e) {}
        activeTerrainMode = mode;
        if (mode === 'relief') {
          terrainBase.addTo(map);
          terrainHillshade.addTo(map);
          terrainBase.bringToBack();
          terrainHillshade.bringToBack();
        } else {
          tileBackup.addTo(map);
          tileBackup.bringToBack();
        }
      }
      setTerrainMode('relief');
      var terrainErrorCount = 0;
      terrainBase.on('tileerror', function () { terrainErrorCount++; if (terrainErrorCount > 6) setTerrainMode('topo'); });
      terrainHillshade.on('tileerror', function () { terrainErrorCount++; if (terrainErrorCount > 8) setTerrainMode('topo'); });
      tileBackup.on('tileerror', function () { /* keep topo; if persistent, base stays */ });
      map.getContainer().addEventListener('contextmenu', function (e) { e.preventDefault(); });

      // --- Utils ---
      function getName(p) { return p.name || p.ADMIN || p.admin || p.NAME || 'Unknown'; }
      function getCode(p, f) { var c = String(p['ISO3166-1-Alpha-3'] || p.ISO_A3 || p.iso_a3 || p.ADM0_A3 || p.id || (f && f.id) || '').toUpperCase(); return c === '-99' ? '' : c; }
      function getCca2(p) { return String(p['ISO3166-1-Alpha-2'] || p.ISO_A2 || p.iso_a2 || '').toUpperCase(); }
      function fmt(n) { return Math.floor(n).toLocaleString('en-US'); }
      function money(n) { return '$' + fmt(n); }
      function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) { h = ((h << 5) - h) + s.charCodeAt(i); h |= 0; } return Math.abs(h); }
      function flagEmoji(cca2) { if (!cca2 || cca2.length !== 2 || /[^A-Z]/.test(cca2)) return 'вЂ”'; return cca2; }
      function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
      function uid() { return 'id_' + Math.random().toString(36).slice(2, 10); }
      function distKm(a, b) { return map.distance(a, b) / 1000; }

      // --- DOM ---
      var dayNightOverlay = document.getElementById('dayNightOverlay');
      var hudFlag = document.getElementById('hudFlag');
      var hudNation = document.getElementById('hudNation');
      var hudTreasury = document.getElementById('hudTreasury');
      var hudIncome = document.getElementById('hudIncome');
      var hudManpower = document.getElementById('hudManpower');
      var hudControl = document.getElementById('hudControl');
      var hudOwned = document.getElementById('hudOwned');
      var hudClock = document.getElementById('hudClock');
      var hudPhase = document.getElementById('hudPhase');
      var hudModifier = document.getElementById('hudModifier');
      var pauseBtn = document.getElementById('pauseBtn');
      var s1Btn = document.getElementById('s1Btn');
      var s2Btn = document.getElementById('s2Btn');
      var s3Btn = document.getElementById('s3Btn');
      var selectionPanel = document.getElementById('selectionPanel');
      var selectionInfo = document.getElementById('selectionInfo');
      var playBtn = document.getElementById('playBtn');
      var cancelSelectBtn = document.getElementById('cancelSelectBtn');
      var cityPanel = document.getElementById('cityPanel');
      var cityViewOverlay = document.getElementById('cityViewOverlay');
      var cityViewCanvas = document.getElementById('cityViewCanvas');
      var cityViewClose = document.getElementById('cityViewClose');
      var cityViewTitle = document.getElementById('cityViewTitle');
      var cityViewSub = document.getElementById('cityViewSub');
      var cityViewStats = document.getElementById('cityViewStats');
      var cityViewQueue = document.getElementById('cityViewQueue');
      var cityViewBrigades = document.getElementById('cityViewBrigades');
      var cityViewUpgradeBtn = document.getElementById('cityViewUpgradeBtn');
      var countryHoverPanel = document.getElementById('countryHoverPanel');
      var countryHoverName = document.getElementById('countryHoverName');
      var countryHoverSub = document.getElementById('countryHoverSub');
      var countryHoverFacts = document.getElementById('countryHoverFacts');
      var cityTitle = document.getElementById('cityTitle');
      var cityDesc = document.getElementById('cityDesc');
      var cityStats = document.getElementById('cityStats');
      var brigadeNameInput = document.getElementById('brigadeNameInput');
      var brigadeTypeInput = document.getElementById('brigadeTypeInput');
      var brigadeSizeInput = document.getElementById('brigadeSizeInput');
      var createBrigadeBtn = document.getElementById('createBrigadeBtn');
      var createCostText = document.getElementById('createCostText');
      var queueList = document.getElementById('queueList');
      var brigadeTitle = document.getElementById('brigadeTitle');
      var brigadeDesc = document.getElementById('brigadeDesc');
      var brigadeInfo = document.getElementById('brigadeInfo');
      var brigadeEditor = document.getElementById('brigadeEditor');
      var editBrigadeName = document.getElementById('editBrigadeName');
      var renameBrigadeBtn = document.getElementById('renameBrigadeBtn');
      var mergeTargetSelect = document.getElementById('mergeTargetSelect');
      var mergeBrigadeBtn = document.getElementById('mergeBrigadeBtn');
      var splitSizeInput = document.getElementById('splitSizeInput');
      var splitBrigadeBtn = document.getElementById('splitBrigadeBtn');
      var cancelMoveBtn = document.getElementById('cancelMoveBtn');
      var brigadeList = document.getElementById('brigadeList');
      var logList = document.getElementById('logList');
      var openHangarBtn = document.getElementById('openHangarBtn');
      var closeHangarBtn = document.getElementById('closeHangarBtn');
      var hangarOverlay = document.getElementById('hangarOverlay');
      var hangarGrid = document.getElementById('hangarGrid');
      var hangarFilters = document.getElementById('hangarFilters');
      var hangarLog = document.getElementById('hangarLog');
      var hangarCurrentOp = document.getElementById('hangarCurrentOp');
      var hangarCurrentMeta = document.getElementById('hangarCurrentMeta');
      var stockTanks = document.getElementById('stockTanks');
      var stockEquipment = document.getElementById('stockEquipment');
      var stockPersonnel = document.getElementById('stockPersonnel');
      var stockAmmo = document.getElementById('stockAmmo');
      // Auth / Loading / Audio refs
      var authScreen = document.getElementById('authScreen');
      var loadingScreen = document.getElementById('loadingScreen');
      var authTabLogin = document.getElementById('authTabLogin');
      var authTabRegister = document.getElementById('authTabRegister');
      var authUsername = document.getElementById('authUsername');
      var authPassword = document.getElementById('authPassword');
      var authSubmit = document.getElementById('authSubmit');
      var authClear = document.getElementById('authClear');
      var authStatus = document.getElementById('authStatus');
      var syncBadge = document.getElementById('syncBadge');
      var ghOwner = document.getElementById('ghOwner');
      var ghRepo = document.getElementById('ghRepo');
      var ghBranch = document.getElementById('ghBranch');
      var ghPath = document.getElementById('ghPath');
      var ghToken = document.getElementById('ghToken');
      var ghSaveConfig = document.getElementById('ghSaveConfig');
      var ghTestConfig = document.getElementById('ghTestConfig');
      var loadingBg = document.getElementById('loadingBg');
      var loadingStatus = document.getElementById('loadingStatus');
      var loadingBar = document.getElementById('loadingBar');
      var loadingPct = document.getElementById('loadingPct');
      var loadingDetail = document.getElementById('loadingDetail');
      var loadingBrief = document.getElementById('loadingBrief');
      var audioToggle = document.getElementById('audioToggle');
      var audioMuteBtn = document.getElementById('audioMuteBtn');
      var audioStatus = document.getElementById('audioStatus');
      var audioVolume = document.getElementById('audioVolume');
      var audioTrackMenuBtn = document.getElementById('audioTrackMenuBtn');
      var audioTrackAmbientBtn = document.getElementById('audioTrackAmbientBtn');

      // --- State ---
      var PHASE = { SELECT: 'select', PLAY: 'play' };
      var phase = PHASE.SELECT;
      var countriesLayer = null;
      var selectedCountryCode = null;
      var playerCode = null;
      var selectedCityId = null;
      var selectedBrigadeId = null;
      var countries = {}; // code -> {code,name,cca2,owner,cities:[]}
      var cities = {}; // id -> city
      var brigades = {}; // id -> brigade
      var queues = []; // production queue items
      var logs = [];
      var totalCountries = 0;
      var game = { treasury: 5000, manpower: 1000, income: 0, paused: false, speed: 1, lastTs: 0, daySeconds: 6 * 3600, day: 1 }; // start 06:00
      var DAY_LENGTH = 480; // seconds at 1x
      var cityLayer = L.layerGroup().addTo(map);
      var brigadeLayer = L.layerGroup().addTo(map);
      var pathLayer = L.layerGroup().addTo(map);

      function log(msg) {
        logs.unshift({ t: formatClock(game.daySeconds, game.day), msg: msg });
        logs = logs.slice(0, 8);
        renderLogs();
      }
      function renderLogs() {
        logList.innerHTML = logs.length ? logs.map(function (l) {
          return '<div class="item"><div class="item-sub">' + l.t + '</div><div class="item-name" style="font-size:.78rem;font-weight:600;">' + l.msg + '</div></div>';
        }).join('') : '<div class="hint">No events yet.</div>';
      }

      function getDayPhase(sec) {
        var h = (sec % 86400) / 3600;
        if (h >= 5 && h < 7) return { name: 'Dawn', cls: 'phase-day', move: 0.95, atk: 1.0, prod: 1.0 };
        if (h >= 7 && h < 18) return { name: 'Day', cls: 'phase-day', move: 1.0, atk: 1.0, prod: 1.0 };
        if (h >= 18 && h < 20) return { name: 'Dusk', cls: 'phase-day', move: 0.95, atk: 0.98, prod: 1.0 };
        return { name: 'Night', cls: 'phase-night', move: 0.75, atk: 0.9, prod: 0.9 };
      }
      function formatClock(sec, day) {
        var s = ((sec % 86400) + 86400) % 86400;
        var h = Math.floor(s / 3600);
        var m = Math.floor((s % 3600) / 60);
        return 'Day ' + day + ' ' + String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
      }

      function updateDayNightVisual() {
        var p = getDayPhase(game.daySeconds);
        hudClock.textContent = formatClock(game.daySeconds, game.day);
        hudPhase.textContent = p.name;
        hudPhase.className = 'phase-badge ' + p.cls;
        hudModifier.textContent = 'Movement x' + p.move.toFixed(2) + ' В· Combat x' + p.atk.toFixed(2) + ' В· Production x' + p.prod.toFixed(2);
        var overlay = 'rgba(0,0,0,0)';
        if (p.name === 'Night') overlay = 'rgba(28, 36, 52, 0.22)';
        else if (p.name === 'Dawn') overlay = 'rgba(120, 95, 70, 0.08)';
        else if (p.name === 'Dusk') overlay = 'rgba(110, 78, 58, 0.10)';
        else overlay = 'rgba(255, 248, 230, 0.02)';
        dayNightOverlay.style.background = overlay;
      }

      // --- Data setup ---
      function ensureCountry(feature) {
        var p = feature.properties || {};
        var code = getCode(p, feature);
        if (!code) return null;
        if (countries[code]) return countries[code];
        var name = getName(p);
        var pop = Number(p.POP_EST || p.POP2005 || p.pop_est || p.population || 0) || 0;
        var area = Number(p.AREA || p.area || p.SQKM || p.sqkm || 0) || 0;
        var sub = p.SUBREGION || p.subregion || p.REGION_WB || p.region || '';
        var cont = p.CONTINENT || p.continent || p.REGION_UN || '';
        var gdp = Number(p.GDP_MD || p.GDP_MD_EST || p.gdp_md || 0) || 0;
        var capital = p.CAPITAL || p.capital || p.NAME_EN || '';
        var c = { code: code, name: name, cca2: getCca2(p), owner: 'neutral', cityIds: [], feature: feature, pop: pop, area: area, subregion: sub, continent: cont, gdp: gdp, capital: capital };
        countries[code] = c;
        return c;
      }

      function makeCity(countryCode, name, latlng, isCapital) {
        var id = uid();
        var city = {
          id: id, countryCode: countryCode, name: name, latlng: latlng, isCapital: !!isCapital,
          owner: 'neutral', garrison: isCapital ? 180 : 100, defense: isCapital ? 1.2 : 1.0,
          income: isCapital ? 35 : 18, captureProgress: 0, siegeBy: null, marker: null
        };
        cities[id] = city;
        countries[countryCode].cityIds.push(id);
        return city;
      }

      function createCitiesForFeature(feature, layer) {
        var c = ensureCountry(feature);
        if (!c) return;
        var bounds = layer.getBounds();
        var center = bounds.getCenter();
        // Capital at center
        makeCity(c.code, c.name + ' Capital', [center.lat, center.lng], true);
        // One secondary city offset deterministically
        var h = hash(c.code);
        var latOff = ((h % 100) / 100 - 0.5) * Math.min(6, (bounds.getNorth() - bounds.getSouth()) * 0.4);
        var lngOff = (((h / 100) % 100) / 100 - 0.5) * Math.min(8, (bounds.getEast() - bounds.getWest()) * 0.4);
        var c2 = L.latLng(clamp(center.lat + latOff, -70, 80), clamp(center.lng + lngOff, -179, 179));
        makeCity(c.code, c.name + ' City', [c2.lat, c2.lng], false);
      }

      function addCityMarkers() {
        cityLayer.clearLayers();
        Object.keys(cities).forEach(function (id) {
          var city = cities[id];
          var ownerColor = city.owner === 'player' ? '#4f7a5a' : city.owner === 'enemy' ? '#8f4a43' : '#8b949e';
          var icon = L.divIcon({
            className: 'city-icon',
            html: '<div style="position:relative"><div class="city-dot ' + (city.isCapital ? 'capital' : '') + '" style="background:' + ownerColor + '"></div><div class="city-label">' + city.name.replace(/"/g,'&quot;') + '</div></div>',
            iconSize: [0,0]
          });
          var m = L.marker(city.latlng, { icon: icon, interactive: true, keyboard: false });
          m.on('click', function (e) { L.DomEvent.stopPropagation(e); onCityClick(city.id); });
          m.on('contextmenu', function (e) { L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); onCityClick(city.id); });
          m.addTo(cityLayer);
          city.marker = m;
        });
        scheduleCityDraw();
      }

      function updateCityMarker(city) {
        if (!city.marker) return;
        var ownerColor = city.owner === 'player' ? '#4f7a5a' : city.owner === 'enemy' ? '#8f4a43' : '#8b949e';
        city.marker.setIcon(L.divIcon({
          className: 'city-icon',
          html: '<div style="position:relative"><div class="city-dot ' + (city.isCapital ? 'capital' : '') + '" style="background:' + ownerColor + '"></div><div class="city-label">' + city.name.replace(/"/g,'&quot;') + '</div></div>',
          iconSize: [0,0]
        }));
        scheduleCityDraw();
      }

      // --- 3D City structures (isometric canvas) ---
      var cityCanvas = document.createElement('canvas');
      cityCanvas.id = 'cityCanvas';
      cityCanvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:455;';
      map.getContainer().appendChild(cityCanvas);
      function resizeCityCanvas() {
        var el = map.getContainer();
        var dpr = window.devicePixelRatio || 1;
        cityCanvas.width = Math.max(1, Math.floor(el.clientWidth * dpr));
        cityCanvas.height = Math.max(1, Math.floor(el.clientHeight * dpr));
        cityCanvas.style.width = el.clientWidth + 'px';
        cityCanvas.style.height = el.clientHeight + 'px';
      }
      map.whenReady(resizeCityCanvas);
      window.addEventListener('resize', function(){ resizeCityCanvas(); scheduleCityDraw(); });
      var cityDrawPending = false;
      function scheduleCityDraw() {
        if (cityDrawPending) return;
        cityDrawPending = true;
        window.requestAnimationFrame(function () { cityDrawPending = false; drawCityCanvas(); });
      }
      map.on('move zoom moveend zoomend zoomanim', scheduleCityDraw);

      var ISO_COS = Math.cos(Math.PI / 6);
      var ISO_SIN = Math.sin(Math.PI / 6);
      function isoX(x, y) { return (x - y) * ISO_COS; }
      function isoY(x, y, z) { return (x + y) * ISO_SIN - z; }
      function shade(rgb, k) { return 'rgb(' + Math.max(0,Math.min(255,Math.round(rgb[0]*k))) + ',' + Math.max(0,Math.min(255,Math.round(rgb[1]*k))) + ',' + Math.max(0,Math.min(255,Math.round(rgb[2]*k))) + ')'; }

      // Procedural textures (generated once)
      var texCache = {};
      function makeTex(key, w, h, drawFn) {
        if (texCache[key]) return texCache[key];
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var g = c.getContext('2d');
        drawFn(g, w, h);
        texCache[key] = c;
        return c;
      }
      function cityWallTex() {
        return makeTex('cityWall', 64, 64, function(g,w,h){
          g.fillStyle = '#8b8f96'; g.fillRect(0,0,w,h);
          for (var y=0;y<h;y+=16){ for (var x=(y%32===0?0:8); x<w; x+=16){ g.fillStyle='rgba(255,255,255,0.07)'; g.fillRect(x,y,15,7); g.strokeStyle='rgba(0,0,0,0.18)'; g.strokeRect(x,y,15,7); }}
          for (var i=0;i<120;i++){ g.fillStyle='rgba(0,0,0,'+(Math.random()*0.08)+')'; g.fillRect(Math.random()*w,Math.random()*h,1,1); }
          // windows
          g.fillStyle = 'rgba(180,210,230,0.35)';
          for (var wy=10; wy<h; wy+=16){ for (var wx=4; wx<w; wx+=16){ g.fillRect(wx,wy,4,5); } }
        });
      }
      function cityRoofTex() {
        return makeTex('cityRoof', 32, 32, function(g,w,h){
          g.fillStyle = '#6e747d'; g.fillRect(0,0,w,h);
          g.strokeStyle = 'rgba(0,0,0,0.12)';
          for (var x=0;x<=w;x+=8){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,h); g.stroke(); }
          for (var y=0;y<=h;y+=8){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
          for (var i=0;i<60;i++){ g.fillStyle='rgba(255,255,255,'+(Math.random()*0.06)+')'; g.fillRect(Math.random()*w,Math.random()*h,1,1); }
        });
      }

      function fillFace(ctx, pts, texCanvas, tintRgba, shadeK) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (var i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.clip();
        // base tint
        ctx.fillStyle = tintRgba;
        ctx.fill();
        // texture
        if (texCanvas) {
          var p = ctx.createPattern(texCanvas, 'repeat');
          if (p) { ctx.globalAlpha = 0.45; ctx.fillStyle = p; ctx.fill(); ctx.globalAlpha = 1; }
        }
        // shading overlay
        ctx.fillStyle = 'rgba(0,0,0,' + (1 - shadeK) * 0.35 + ')';
        ctx.fill();
        ctx.restore();
        // edge
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (var i=1;i<pts.length;i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      function drawIsoPrism(ctx, cx, cy, w, d, h, baseRgb) {
        var x1 = -w/2, x2 = w/2, y1 = -d/2, y2 = d/2;
        var wallTex = cityWallTex();
        var roofTex = cityRoofTex();
        var tint = 'rgba(' + baseRgb[0] + ',' + baseRgb[1] + ',' + baseRgb[2] + ',0.95)';
        // ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.moveTo(cx + isoX(x1, y2), cy + isoY(x1, y2, 0) + 2);
        ctx.lineTo(cx + isoX(x2, y2), cy + isoY(x2, y2, 0) + 2);
        ctx.lineTo(cx + isoX(x2, y1), cy + isoY(x2, y1, 0) + 2);
        ctx.lineTo(cx + isoX(x1, y1), cy + isoY(x1, y1, 0) + 2);
        ctx.closePath();
        ctx.fill();
        // right face (x = x2)
        fillFace(ctx, [
          {x: cx + isoX(x2, y1), y: cy + isoY(x2, y1, 0)},
          {x: cx + isoX(x2, y2), y: cy + isoY(x2, y2, 0)},
          {x: cx + isoX(x2, y2), y: cy + isoY(x2, y2, h)},
          {x: cx + isoX(x2, y1), y: cy + isoY(x2, y1, h)}
        ], wallTex, tint, 0.55);
        // left face (y = y2)
        fillFace(ctx, [
          {x: cx + isoX(x1, y2), y: cy + isoY(x1, y2, 0)},
          {x: cx + isoX(x2, y2), y: cy + isoY(x2, y2, 0)},
          {x: cx + isoX(x2, y2), y: cy + isoY(x2, y2, h)},
          {x: cx + isoX(x1, y2), y: cy + isoY(x1, y2, h)}
        ], wallTex, tint, 0.72);
        // top face
        fillFace(ctx, [
          {x: cx + isoX(x1, y1), y: cy + isoY(x1, y1, h)},
          {x: cx + isoX(x2, y1), y: cy + isoY(x2, y1, h)},
          {x: cx + isoX(x2, y2), y: cy + isoY(x2, y2, h)},
          {x: cx + isoX(x1, y2), y: cy + isoY(x1, y2, h)}
        ], roofTex, tint, 0.95);
        // roof ridge highlight
        ctx.beginPath();
        ctx.moveTo(cx + isoX(x1, y1), cy + isoY(x1, y1, h));
        ctx.lineTo(cx + isoX(x2, y1), cy + isoY(x2, y1, h));
        ctx.lineTo(cx + isoX(x2, y2), cy + isoY(x2, y2, h));
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      function drawCityIso(ctx, city, cx, cy, scale, col) {
        var base = col;
        var w = (city.isCapital ? 18 : 14) * scale;
        var d = (city.isCapital ? 14 : 11) * scale;
        var h = (city.isCapital ? 38 : 24) * scale;
        drawIsoPrism(ctx, cx, cy, w, d, h, base);
        // side cluster - keep same shape/layout
        if (city.isCapital) {
          drawIsoPrism(ctx, cx - w * 0.95, cy + 2 * scale, w * 0.55, d * 0.7, h * 0.65, base);
          drawIsoPrism(ctx, cx + w * 0.95, cy + 2 * scale, w * 0.55, d * 0.7, h * 0.6, base);
          drawIsoPrism(ctx, cx, cy - 2 * scale, w * 0.45, d * 0.55, h * 1.18, base);
        } else {
          drawIsoPrism(ctx, cx - w * 0.75, cy + 1 * scale, w * 0.6, d * 0.65, h * 0.68, base);
          drawIsoPrism(ctx, cx + w * 0.75, cy + 1 * scale, w * 0.55, d * 0.6, h * 0.55, base);
        }
        // siege ring
        if (city.siegeBy) {
          ctx.strokeStyle = 'rgba(180,140,90,0.95)';
          ctx.lineWidth = Math.max(1, 1.4 * scale);
          ctx.setLineDash([5 * scale, 4 * scale]);
          ctx.strokeRect(cx - w * 1.1, cy - h - 6 * scale, w * 2.2, h + 12 * scale);
          ctx.setLineDash([]);
        }
      }

      function drawCityCanvas() {
        var ctx = cityCanvas.getContext('2d');
        if (!ctx) return;
        var dpr = window.devicePixelRatio || 1;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var w = cityCanvas.width / dpr;
        var h = cityCanvas.height / dpr;
        ctx.clearRect(0, 0, w, h);
        var size = map.getSize();
        if (!size) return;
        var pad = 60;
        var zoom = map.getZoom();
        var scale = Math.max(0.45, Math.min(1.8, (zoom - 2) * 0.32));
        Object.keys(cities).forEach(function (id) {
          var city = cities[id];
          if (!city || !city.latlng) return;
          var pt = map.latLngToContainerPoint(city.latlng);
          if (pt.x < -pad || pt.x > size.x + pad || pt.y < -pad || pt.y > size.y + pad) return;
          var col = city.owner === 'player' ? [79, 122, 90] : city.owner === 'enemy' ? [143, 74, 67] : [139, 148, 158];
          drawCityIso(ctx, city, pt.x, pt.y, scale, col);
        });
      }

      // --- Brigades ---
      function brigadeSpeed(type) {
        if (type === 'Mechanized') return 55; // km per game-hour base
        if (type === 'Recon') return 75;
        return 45; // Infantry
      }
      function brigadeCost(type, size) {
        var base = type === 'Mechanized' ? 2.2 : type === 'Recon' ? 1.6 : 1.2;
        return { money: Math.floor(120 + size * base), manpower: Math.floor(size), time: Math.floor(12 + size * 0.08 + (type === 'Mechanized' ? 8 : type === 'Recon' ? 4 : 0)) };
      }

      function createBrigade(opts) {
        var id = uid();
        var b = {
          id: id, name: opts.name, type: opts.type, owner: opts.owner, troops: opts.troops,
          latlng: L.latLng(opts.latlng[0], opts.latlng[1]), targetLatLng: null, targetCityId: null,
          moving: false, marker: null, pathLine: null
        };
        brigades[id] = b;
        renderBrigade(b);
        return b;
      }

      function renderBrigade(b) {
        if (b.marker) brigadeLayer.removeLayer(b.marker);
        var cls = b.owner === 'player' ? 'player' : 'enemy';
        var sel = selectedBrigadeId === b.id ? ' selected' : '';
        var icon = L.divIcon({
          className: 'brigade-icon',
          html: '<div class="brigade-marker ' + cls + sel + '"><span class="unit-chevron"></span>' + b.name.replace(/</g,'&lt;') + '<small>' + b.type + ' В· ' + fmt(b.troops) + '</small></div>',
          iconSize: [0,0]
        });
        b.marker = L.marker(b.latlng, { icon: icon, interactive: true, keyboard: false });
        b.marker.on('click', function (e) { L.DomEvent.stopPropagation(e); onBrigadeClick(b.id); });
        b.marker.on('contextmenu', function (e) { L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); onBrigadeClick(b.id); });
        b.marker.addTo(brigadeLayer);
        renderBrigadePath(b);
      }

      function renderBrigadePath(b) {
        if (b.pathLine) { pathLayer.removeLayer(b.pathLine); b.pathLine = null; }
        if (b.moving && b.targetLatLng) {
          b.pathLine = L.polyline([b.latlng, b.targetLatLng], { color: b.owner === 'player' ? '#5f8a68' : '#a05a53', weight: 2, dashArray: '6 6', opacity: 0.85 }).addTo(pathLayer);
        }
      }

      function removeBrigade(id) {
        var b = brigades[id]; if (!b) return;
        if (b.marker) brigadeLayer.removeLayer(b.marker);
        if (b.pathLine) pathLayer.removeLayer(b.pathLine);
        delete brigades[id];
        if (selectedBrigadeId === id) selectedBrigadeId = null;
      }

      // --- UI rendering ---
      function renderSelection() {
        if (phase !== PHASE.SELECT) { selectionPanel.style.display = 'none'; return; }
        selectionPanel.style.display = 'block';
        if (!selectedCountryCode || !countries[selectedCountryCode]) {
          selectionInfo.innerHTML = 'No nation selected. Select a country on the map to review its dossier.';
          playBtn.disabled = true; playBtn.textContent = 'Assume Command';
          return;
        }
        var c = countries[selectedCountryCode];
        var ownedCities = c.cityIds.length;
        selectionInfo.innerHTML =
          '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">' +
            '<div><div style="font-size:1rem;font-weight:700;color:#e7ecef;">' + c.name + '</div>' +
            '<div style="font-size:.72rem;color:#a3adb7;margin-top:2px;">National Dossier В· ' + (c.cca2 ? c.cca2 : c.code) + '</div></div>' +
            '<div class="pill player">Ready</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">' +
            '<div class="item" style="padding:8px;"><div class="k">Starting Treasury</div><div class="v">$5,000</div></div>' +
            '<div class="item" style="padding:8px;"><div class="k">Active Personnel</div><div class="v">1,200</div></div>' +
            '<div class="item" style="padding:8px;"><div class="k">Cities</div><div class="v">' + ownedCities + '</div></div>' +
            '<div class="item" style="padding:8px;"><div class="k">Classification</div><div class="v" style="font-size:.78rem;font-family:Segoe UI,Arial,sans-serif;">Regional Power</div></div>' +
          '</div>' +
          '<div style="margin-top:8px;font-size:.74rem;color:#c2ccd5;"><span style="color:#a3adb7;text-transform:uppercase;letter-spacing:.05em;font-weight:700;font-size:.64rem;">National Doctrine</span><br>Balanced command structure with standard logistics and defensive readiness.</div>';
        playBtn.disabled = false;
        playBtn.textContent = 'Assume Command of ' + c.name;
      }

      function renderCityPanel() {
        if (phase !== PHASE.PLAY || !selectedCityId || !cities[selectedCityId]) { cityPanel.style.display = 'none'; return; }
        var city = cities[selectedCityId];
        cityPanel.style.display = 'block';
        cityTitle.textContent = city.name;
        var ownerLabel = city.owner === 'player' ? 'Your city' : city.owner === 'enemy' ? 'Enemy city' : 'Neutral city';
        cityDesc.textContent = ownerLabel + (city.isCapital ? ' В· Capital' : '');
        cityStats.innerHTML = 'Garrison: <strong class="num">' + fmt(city.garrison) + '</strong> В· Defense: <strong class="num">x' + city.defense.toFixed(1) + '</strong> В· Income: <strong class="num">+$' + city.income + '/s</strong>' + (city.captureProgress > 0 ? '<br>Capture progress: <strong class="num">' + Math.floor(city.captureProgress) + '%</strong>' : '');
        var canBuild = city.owner === 'player';
        createBrigadeBtn.disabled = !canBuild;
        brigadeNameInput.disabled = !canBuild;
        brigadeTypeInput.disabled = !canBuild;
        brigadeSizeInput.disabled = !canBuild;
        updateCreateCostText();
        renderQueue();
      }

      function updateCreateCostText() {
        var type = brigadeTypeInput.value;
        var size = clamp(parseInt(brigadeSizeInput.value || '150', 10) || 150, 50, 500);
        var cost = brigadeCost(type, size);
        var p = getDayPhase(game.daySeconds);
        var adjTime = Math.ceil(cost.time / p.prod);
        createCostText.textContent = 'Cost: ' + money(cost.money) + ' В· ' + fmt(cost.manpower) + ' manpower В· ' + adjTime + 's';
      }

      function renderQueue() {
        var cityQueues = queues.filter(function (q) { return q.cityId === selectedCityId; });
        if (!cityQueues.length) { queueList.innerHTML = '<div class="hint">No active production.</div>'; return; }
        queueList.innerHTML = cityQueues.map(function (q) {
          var pct = clamp(((q.total - q.remaining) / q.total) * 100, 0, 100);
          return '<div class="item"><div class="item-head"><div class="item-name">' + q.label + '</div><div class="pill">' + Math.ceil(q.remaining) + 's</div></div><div class="progress"><span style="width:' + pct + '%"></span></div><div class="timer-text">' + Math.floor(pct) + '% complete</div></div>';
        }).join('');
      }

      function renderBrigadePanel() {
        var playerBrigades = Object.keys(brigades).map(function (id) { return brigades[id]; }).filter(function (b) { return b.owner === 'player'; });
        brigadeList.innerHTML = playerBrigades.length ? playerBrigades.map(function (b) {
          var sel = b.id === selectedBrigadeId;
          return '<div class="item" style="border-color:' + (sel ? '#b88b3a' : '#3a424b') + '"><div class="item-head"><div class="item-name">' + b.name + '</div><div class="pill ' + (b.owner==='player'?'player':'') + '">' + b.type + '</div></div><div class="item-sub num">' + fmt(b.troops) + ' personnel В· ' + (b.moving ? 'En route' : 'Standing by') + '</div><div class="btn-row"><button class="btn interactive" data-bsel="' + b.id + '">Select</button></div></div>';
        }).join('') : '<div class="hint">No active units. Deploy a brigade from a friendly city.</div>';
        brigadeList.querySelectorAll('[data-bsel]').forEach(function (btn) {
          btn.addEventListener('click', function () { playUiClick(); selectBrigade(btn.getAttribute('data-bsel')); });
        });

        var b = brigades[selectedBrigadeId];
        if (!b || b.owner !== 'player') {
          brigadeInfo.innerHTML = 'No unit selected. Select a unit to issue movement or edit orders.';
          brigadeEditor.style.display = 'none';
          return;
        }
        brigadeInfo.innerHTML = '<strong>' + b.name + '</strong> В· ' + b.type + ' В· <span class="num">' + fmt(b.troops) + '</span> personnel<br>' + (b.moving ? 'En route to assigned objective' : 'Standing by (click map or enemy city to issue move/attack order)');
        brigadeEditor.style.display = 'block';
        editBrigadeName.value = b.name;
        // merge targets: other player brigades nearby
        var targets = playerBrigades.filter(function (x) { return x.id !== b.id && distKm(x.latlng, b.latlng) < 120; });
        mergeTargetSelect.innerHTML = targets.length ? targets.map(function (x) { return '<option value="' + x.id + '">' + x.name + ' (' + fmt(x.troops) + ')</option>'; }).join('') : '<option value="">No nearby brigade</option>';
      }

      function selectBrigade(id) {
        selectedBrigadeId = id;
        Object.keys(brigades).forEach(renderBrigade);
        renderBrigadePanel();
      }

      function onBrigadeClick(id) {
        var b = brigades[id]; if (!b) return;
        if (b.owner === 'player') { selectBrigade(id); return; }
        // enemy brigade clicked - if player brigade selected, target it
        if (selectedBrigadeId && brigades[selectedBrigadeId] && brigades[selectedBrigadeId].owner === 'player') {
          setBrigadeTarget(selectedBrigadeId, b.latlng, null);
        }
      }

      // --- Full-screen procedural city view ---
      var cityViewAnim = null;
      var cityViewCityId = null;
      function resizeCityViewCanvas() {
        if (!cityViewCanvas) return;
        var dpr = window.devicePixelRatio || 1;
        var w = cityViewCanvas.clientWidth || window.innerWidth;
        var h = cityViewCanvas.clientHeight || window.innerHeight;
        cityViewCanvas.width = Math.max(1, Math.floor(w * dpr));
        cityViewCanvas.height = Math.max(1, Math.floor(h * dpr));
      }
      function openCityView(cityId) {
        var city = cities[cityId];
        if (!city || !cityViewOverlay) return;
        cityViewCityId = cityId;
        renderCityView();
        cityViewOverlay.classList.add('visible');
        cityViewOverlay.setAttribute('aria-hidden', 'false');
        resizeCityViewCanvas();
        startCityViewAnim();
      }
      function closeCityView() {
        if (!cityViewOverlay) return;
        cityViewOverlay.classList.remove('visible');
        cityViewOverlay.setAttribute('aria-hidden', 'true');
        cityViewCityId = null;
        stopCityViewAnim();
      }
      function renderCityView() {
        var city = cities[cityViewCityId];
        if (!city) return;
        cityViewTitle.textContent = city.name;
        var ownerLabel = city.owner === 'player' ? 'Controlled by you' : city.owner === 'enemy' ? 'Enemy controlled' : 'Neutral';
        cityViewSub.textContent = ownerLabel + (city.isCapital ? ' В· Capital' : '') + ' В· Garrison ' + fmt(city.garrison);
        cityViewStats.innerHTML = 'Defense: <strong class="num">x' + city.defense.toFixed(1) + '</strong> В· Income: <strong class="num">+$' + city.income + '/s</strong>' + (city.captureProgress > 0 ? '<br>Capture progress: <strong class="num">' + Math.floor(city.captureProgress) + '%</strong>' : '');
        var cityQueues = queues.filter(function (q) { return q.cityId === city.id; });
        cityViewQueue.innerHTML = cityQueues.length ? cityQueues.map(function (q) {
          var pct = clamp(((q.total - q.remaining) / q.total) * 100, 0, 100);
          return '<div class="item"><div class="item-head"><div class="item-name">' + q.label + '</div><div class="pill">' + Math.ceil(q.remaining) + 's</div></div><div class="progress"><span style="width:' + pct + '%"></span></div><div class="timer-text">' + Math.floor(pct) + '% complete</div></div>';
        }).join('') : '<div class="hint">No active production.</div>';
        var brigadesHere = Object.keys(brigades).map(function(id){ return brigades[id]; }).filter(function(b){ return b.owner === 'player' && distKm(b.latlng, city.latlng) < 30; }).slice(0,6);
        cityViewBrigades.innerHTML = brigadesHere.length ? brigadesHere.map(function(b){
          return '<div class="item"><div class="item-head"><div class="item-name">' + b.name + '</div><div class="pill player">' + b.type + '</div></div><div class="item-sub num">' + fmt(b.troops) + ' personnel</div></div>';
        }).join('') : '<div class="hint">No friendly brigades nearby.</div>';
        cityViewUpgradeBtn.disabled = city.owner !== 'player';
      }
      function stopCityViewAnim() { if (cityViewAnim) { cancelAnimationFrame(cityViewAnim); cityViewAnim = null; } }
      function startCityViewAnim() {
        stopCityViewAnim();
        if (!cityViewCanvas) return;
        resizeCityViewCanvas();
        var ctx = cityViewCanvas.getContext('2d');
        if (!ctx) return;
        var t0 = performance.now();
        function frame(now) {
          if (!cityViewOverlay || !cityViewOverlay.classList.contains('visible')) { cityViewAnim = null; return; }
          var t = (now - t0) / 1000;
          var dpr = window.devicePixelRatio || 1;
          var w = cityViewCanvas.width / dpr;
          var h = cityViewCanvas.height / dpr;
          ctx.setTransform(dpr,0,0,dpr,0,0);
          // sky gradient (animated)
          var sky = ctx.createLinearGradient(0,0,0,h);
          var shift = Math.sin(t * 0.25) * 20;
          sky.addColorStop(0, 'rgb(' + Math.floor(18+shift) + ',' + Math.floor(24+shift*0.5) + ',' + Math.floor(44+shift) + ')');
          sky.addColorStop(0.45, 'rgb(' + Math.floor(30+shift*0.3) + ',' + Math.floor(38+Math.sin(t*0.2)*10) + ',' + Math.floor(62+shift*0.2) + ')');
          sky.addColorStop(1, 'rgb(12,16,22)');
          ctx.fillStyle = sky; ctx.fillRect(0,0,w,h);
          // horizon glow
          var glow = ctx.createRadialGradient(w*0.5, h*0.62, 10, w*0.5, h*0.62, w*0.6);
          glow.addColorStop(0, 'rgba(120,90,180,0.18)');
          glow.addColorStop(0.5, 'rgba(60,140,160,0.08)');
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow; ctx.fillRect(0,0,w,h);
          // stars / particles
          for (var i=0;i<80;i++) {
            var sx = (i * 97 % 1000) / 1000 * w;
            var sy = (i * 53 % 1000) / 1000 * h * 0.45;
            var tw = (Math.sin(t*1.5 + i) + 1) * 0.5;
            ctx.fillStyle = 'rgba(200,220,255,' + (0.15 + tw*0.55) + ')';
            ctx.fillRect(sx, sy, 1.5, 1.5);
          }
          // ground
          ctx.fillStyle = '#121820'; ctx.fillRect(0,h*0.68,w,h*0.32);
          // district buildings (procedural)
          var baseY = h * 0.7;
          for (var b=0;b<28;b++) {
            var bx = (b / 28) * w - 20;
            var bw = 30 + (b*37 % 50);
            var bh = 60 + (b*53 % 180) + Math.sin(t*0.4 + b)*4;
            var hue = (b * 47 + t*12) % 360;
            // building body
            ctx.fillStyle = 'rgba(24,30,38,0.95)';
            ctx.fillRect(bx, baseY-bh, bw, bh);
            // colored window lights (multi-colored)
            for (var wy=baseY-bh+8; wy<baseY-6; wy+=12) {
              for (var wx=bx+4; wx<bx+bw-4; wx+=10) {
                var on = ((Math.sin(t*0.8 + wx*0.1 + wy*0.07) + 1) / 2) > 0.35;
                if (on) {
                  var wh = (hue + wx*0.5) % 360;
                  ctx.fillStyle = 'hsla(' + wh + ',70%,62%,' + (0.35 + 0.45*Math.abs(Math.sin(t*0.9+wx))) + ')';
                  ctx.fillRect(wx, wy, 5, 6);
                } else {
                  ctx.fillStyle = 'rgba(50,60,75,0.4)';
                  ctx.fillRect(wx, wy, 5, 6);
                }
              }
            }
            // rooftop accent
            ctx.fillStyle = 'hsla(' + ((hue+180)%360) + ',80%,60%,0.6)';
            ctx.fillRect(bx, baseY-bh-2, bw, 2);
          }
          // animated energy/pulse wave
          ctx.strokeStyle = 'rgba(80,200,255,0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (var x=0;x<=w;x+=8) { var y = baseY - 20 + Math.sin(x*0.01 + t*1.6)*10; if (x===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); }
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,120,80,0.18)';
          ctx.beginPath();
          for (var x=0;x<=w;x+=8) { var y = baseY - 35 + Math.sin(x*0.008 + t*1.2 + 1.5)*14; if (x===0) ctx.moveTo(x,y); else ctx.lineTo(x,y); }
          ctx.stroke();
          cityViewAnim = requestAnimationFrame(frame);
        }
        cityViewAnim = requestAnimationFrame(frame);
      }
      if (cityViewClose) cityViewClose.addEventListener('click', function(){ closeCityView(); });
      window.addEventListener('resize', function(){ if (cityViewOverlay && cityViewOverlay.classList.contains('visible')) { resizeCityViewCanvas(); } });
      if (cityViewUpgradeBtn) cityViewUpgradeBtn.addEventListener('click', function(){
        var city = cities[cityViewCityId]; if (!city || city.owner !== 'player') return;
        if (game.treasury < 400) { log('Insufficient treasury for garrison upgrade.'); return; }
        game.treasury -= 400; city.garrison += 80; city.defense = Math.min(2.5, city.defense + 0.05);
        log('Garrison upgraded at ' + city.name + '.');
        renderCityView(); renderCityPanel(); updateHUD();
      });

      function onCityClick(cityId) {
        var city = cities[cityId]; if (!city) return;
        selectedCityId = cityId;
        renderCityPanel();
        if (phase === PHASE.PLAY && selectedBrigadeId && brigades[selectedBrigadeId] && brigades[selectedBrigadeId].owner === 'player') {
          var b = brigades[selectedBrigadeId];
          if (city.owner !== 'player' || distKm(b.latlng, city.latlng) > 5) {
            setBrigadeTarget(selectedBrigadeId, city.latlng, cityId);
          }
        }
        if (city.owner === 'player') {
          var targetZoom = Math.max(map.getZoom(), Math.min(map.getMaxZoom(), 8));
          map.flyTo(city.latlng, targetZoom, { animate: true, duration: 1.2 });
          var opened = false;
          var openOnce = function () { if (opened) return; opened = true; openCityView(cityId); };
          map.once('moveend', openOnce);
          setTimeout(openOnce, 1400);
        }
      }

      function setBrigadeTarget(brigadeId, latlng, cityId) {
        var b = brigades[brigadeId]; if (!b || b.owner !== 'player') return;
        b.targetLatLng = L.latLng(latlng[0] || latlng.lat, latlng[1] || latlng.lng);
        b.targetCityId = cityId || null;
        b.moving = true;
        renderBrigade(b);
        renderBrigadePanel();
        log(b.name + ' en route to ' + (cityId && cities[cityId] ? cities[cityId].name : 'designated coordinates') + '.');
        playRadioComm();
      }

      // --- Production ---
      createBrigadeBtn.addEventListener('click', function () {
        if (phase !== PHASE.PLAY || !selectedCityId) return;
        var city = cities[selectedCityId];
        if (!city || city.owner !== 'player') return;
        var type = brigadeTypeInput.value;
        var size = clamp(parseInt(brigadeSizeInput.value || '150', 10) || 150, 50, 500);
        var cost = brigadeCost(type, size);
        if (game.treasury < cost.money) { log('Insufficient treasury for deployment.'); return; }
        if (game.manpower < cost.manpower) { log('Insufficient manpower for deployment.'); return; }
        var name = (brigadeNameInput.value || '').trim() || (type + ' Unit ' + (Object.keys(brigades).filter(function(id){return brigades[id].owner==='player';}).length + 1));
        game.treasury -= cost.money;
        game.manpower -= cost.manpower;
        var p = getDayPhase(game.daySeconds);
        var total = Math.ceil(cost.time / p.prod);
        queues.push({ id: uid(), cityId: city.id, type: 'brigade', name: name, brigadeType: type, size: size, total: total, remaining: total, label: 'Deploy ' + name + ' (' + type + ')' });
        log('Deployment queued: ' + name + ' at ' + city.name + ' (' + total + 's).');
        updateHUD(); renderCityPanel();
      });
      brigadeTypeInput.addEventListener('change', updateCreateCostText);
      brigadeSizeInput.addEventListener('input', updateCreateCostText);

      renameBrigadeBtn.addEventListener('click', function () {
        var b = brigades[selectedBrigadeId]; if (!b) return;
        var name = (editBrigadeName.value || '').trim();
        if (!name) return;
        b.name = name.slice(0,24);
        renderBrigade(b); renderBrigadePanel();
      });
      mergeBrigadeBtn.addEventListener('click', function () {
        var b = brigades[selectedBrigadeId]; if (!b) return;
        var targetId = mergeTargetSelect.value;
        var t = brigades[targetId];
        if (!t || t.owner !== 'player') return;
        if (distKm(b.latlng, t.latlng) > 120) { log('Units are too far apart to merge.'); return; }
        t.troops += b.troops;
        t.moving = false; t.targetLatLng = null; t.targetCityId = null;
        removeBrigade(b.id);
        renderBrigade(t);
        selectBrigade(t.id);
        playRadioComm();
        log('Units merged into ' + t.name + '.');
      });
      splitBrigadeBtn.addEventListener('click', function () {
        var b = brigades[selectedBrigadeId]; if (!b) return;
        var size = clamp(parseInt(splitSizeInput.value || '50', 10) || 50, 25, b.troops - 25);
        if (b.troops <= 50) { log('Unit is too small to split.'); return; }
        b.troops -= size;
        var nb = createBrigade({ name: b.name + ' B', type: b.type, owner: 'player', troops: size, latlng: [b.latlng.lat + 0.2, b.latlng.lng + 0.2] });
        renderBrigade(b);
        renderBrigadePanel();
        log('Detached ' + size + ' personnel into ' + nb.name + '.');
        playRadioComm();
      });
      cancelMoveBtn.addEventListener('click', function () {
        var b = brigades[selectedBrigadeId]; if (!b) return;
        b.moving = false; b.targetLatLng = null; b.targetCityId = null;
        renderBrigade(b); renderBrigadePanel();
      });

      // --- Selection / start ---
      function onCountryClick(code) {
        if (phase !== PHASE.PLAY) {
          selectedCountryCode = code;
          renderSelection();
          refreshStyles();
        }
      }
      playBtn.addEventListener('click', function () {
        if (!selectedCountryCode || !countries[selectedCountryCode]) return;
        playUiClick();
        startGame(selectedCountryCode);
      });
      cancelSelectBtn.addEventListener('click', function () { selectedCountryCode = null; renderSelection(); refreshStyles(); });

      function startGame(code) {
        playerCode = code;
        phase = PHASE.PLAY;
        stopBattleAudio();
        selectionPanel.style.display = 'none';
        cityPanel.style.display = 'block';
        var c = countries[code];
        c.owner = 'player';
        c.cityIds.forEach(function (id) { cities[id].owner = 'player'; cities[id].garrison = Math.max(cities[id].garrison, 220); updateCityMarker(cities[id]); });
        // Seed a few enemies
        var codes = Object.keys(countries).filter(function (x) { return x !== code; });
        for (var i = 0; i < Math.min(10, codes.length); i++) {
          var ec = countries[codes[Math.floor(Math.random()*codes.length)]];
          ec.owner = 'enemy';
          ec.cityIds.forEach(function (id) { cities[id].owner = 'enemy'; updateCityMarker(cities[id]); });
        }
        hudFlag.textContent = flagEmoji(c.cca2);
        hudNation.textContent = c.name;
        game.treasury = 5000; game.manpower = 1200;
        recalcIncome();
        updateHUD();
        renderCityPanel();
        renderBrigadePanel();
        log('Command established in ' + c.name + '.');
        refreshStyles();
      }

      function recalcIncome() {
        var inc = 0;
        Object.keys(cities).forEach(function (id) { if (cities[id].owner === 'player') inc += cities[id].income; });
        game.income = inc;
      }

      var hudAnim = { el: null, from: 0, to: 0, raf: null };
      function animateNum(el, target, formatter) {
        if (!el) return;
        cancelAnimationFrame(hudAnim.raf);
        var ms = 300;
        var from = parseFloat(String(el.textContent || '').replace(/[^0-9.\-]/g, '')) || 0;
        var to = Number(target) || 0;
        var start = null;
        function step(ts) {
          if (!start) start = ts;
          var t = Math.min(1, (ts - start) / ms);
          var e = 1 - Math.pow(1 - t, 3);
          var val = from + (to - from) * e;
          el.textContent = formatter ? formatter(val) : Math.round(val * 10) / 10 + '';
          if (t < 1) hudAnim.raf = requestAnimationFrame(step); else hudAnim.raf = null;
        }
        hudAnim.raf = requestAnimationFrame(step);
      }
      function updateHUD() {
        animateNum(hudTreasury, game.treasury, function (v) { return '$' + fmt(v); });
        hudIncome.textContent = '+$' + fmt(game.income) + ' / sec';
        animateNum(hudManpower, game.manpower, fmt);
        var owned = 0;
        Object.keys(countries).forEach(function (c) { if (countries[c].owner === 'player') owned++; });
        var pct = totalCountries ? (owned / totalCountries * 100) : 0;
        animateNum(hudControl, pct, function (v) { return v.toFixed(1); });
        hudOwned.textContent = owned + ' territories';
        pauseBtn.classList.toggle('active', game.paused);
        s1Btn.classList.toggle('active', !game.paused && game.speed === 1);
        s2Btn.classList.toggle('active', !game.paused && game.speed === 2);
        s3Btn.classList.toggle('active', !game.paused && game.speed === 3);
        updateDayNightVisual();
      }

      pauseBtn.addEventListener('click', function(){ game.paused=!game.paused; updateHUD(); });
      s1Btn.addEventListener('click', function(){ game.paused=false; game.speed=1; updateHUD(); });
      s2Btn.addEventListener('click', function(){ game.paused=false; game.speed=2; updateHUD(); });
      s3Btn.addEventListener('click', function(){ game.paused=false; game.speed=3; updateHUD(); });

      // --- Hangar / R&D ---
      var hangarFilter = 'all';
      var hangarLogs = [];
      var hangarItems = [
        { id:'tanks', cat:'armor', name:'Main Battle Tanks', desc:'Armored vehicle program requiring research before assembly.', researchTime:30, produceTime:24, produceLabel:'Assemble Tank', researchLabel:'Research Tanks', produceCost:600, produceManpower:80, produceYield:1, stockKey:'tanks', unit:'units' },
        { id:'equipment', cat:'equipment', name:'Combat Equipment Sets', desc:'Standardized gear kits for field personnel and logistics.', researchTime:20, produceTime:14, produceLabel:'Procure Gear', researchLabel:'Research Equipment', produceCost:220, produceManpower:20, produceYield:5, stockKey:'equipment', unit:'sets' },
        { id:'personnel', cat:'personnel', name:'Personnel Readiness', desc:'Training pipeline for soldiers and support personnel.', researchTime:18, produceTime:12, produceLabel:'Train Personnel', researchLabel:'Establish Training Program', produceCost:180, produceManpower:0, produceYield:25, stockKey:'personnel', unit:'personnel' },
        { id:'ammunition', cat:'ammunition', name:'Munitions Supply', desc:'Ammunition development and controlled production for operations.', researchTime:16, produceTime:10, produceLabel:'Produce Munitions', researchLabel:'Develop Ammunition', produceCost:150, produceManpower:10, produceYield:40, stockKey:'ammo', unit:'rounds' }
      ];
      var hangarState = {};
      hangarItems.forEach(function (it) {
        hangarState[it.id] = { researched: false, researchRemaining: 0, researchTotal: 0, produceRemaining: 0, produceTotal: 0, researching: false, producing: false, stock: 0 };
      });

      function hangarLogAdd(msg) {
        hangarLogs.unshift({ t: formatClock(game.daySeconds, game.day), msg: msg });
        hangarLogs = hangarLogs.slice(0, 12);
        renderHangarLog();
      }
      function renderHangarLog() {
        if (!hangarLog) return;
        hangarLog.innerHTML = hangarLogs.length ? hangarLogs.map(function (e) {
          return '<div class="log-entry hangar-flash"><div class="time">' + e.t + '</div><div>' + e.msg + '</div></div>';
        }).join('') : '<div class="hint">No hangar activity recorded.</div>';
      }
      function hangarStatus(it, st) {
        if (st.researching) return { text: 'Researching', cls: 'researching' };
        if (st.producing) return { text: 'In Production / Supply', cls: 'producing' };
        if (st.researched && st.stock > 0) return { text: 'Ready / Stocked', cls: 'ready' };
        if (st.researched) return { text: 'Researched', cls: 'ready' };
        return { text: 'Locked / Unresearched', cls: 'locked' };
      }
      function currentHangarOp() {
        for (var i = 0; i < hangarItems.length; i++) {
          var it = hangarItems[i], st = hangarState[it.id];
          if (st.researching) return it.name + ' вЂ” Research in progress';
          if (st.producing) return it.name + ' вЂ” Production in progress';
        }
        return 'No active operation selected.';
      }
      function currentHangarMeta() {
        for (var i = 0; i < hangarItems.length; i++) {
          var it = hangarItems[i], st = hangarState[it.id];
          if (st.researching) return Math.ceil(st.researchRemaining) + 's remaining В· ' + Math.floor(((st.researchTotal-st.researchRemaining)/st.researchTotal)*100) + '% complete';
          if (st.producing) return Math.ceil(st.produceRemaining) + 's remaining В· ' + Math.floor(((st.produceTotal-st.produceRemaining)/st.produceTotal)*100) + '% complete';
        }
        return 'Standby. Select an action to begin.';
      }
      function renderHangar() {
        if (!hangarGrid) return;
        var items = hangarItems.filter(function (it) { return hangarFilter === 'all' || it.cat === hangarFilter; });
        hangarGrid.innerHTML = items.map(function (it) {
          var st = hangarState[it.id];
          var status = hangarStatus(it, st);
          var researchPct = st.researchTotal ? ((st.researchTotal - st.researchRemaining) / st.researchTotal) * 100 : (st.researched ? 100 : 0);
          var producePct = st.produceTotal ? ((st.produceTotal - st.produceRemaining) / st.produceTotal) * 100 : 0;
          var canResearch = !st.researched && !st.researching && !st.producing;
          var canProduce = st.researched && !st.researching && !st.producing;
          var produceLabel = it.produceLabel;
          return '' +
            '<div class="hangar-item" data-hangar-item="' + it.id + '">' +
              '<div class="hangar-item-head"><div><h4>' + it.name + '</h4></div><span class="status-pill ' + status.cls + '">' + status.text + '</span></div>' +
              '<div class="desc">' + it.desc + '</div>' +
              '<div class="hangar-actions">' +
                '<button class="btn ' + (canResearch ? 'warn' : '') + ' interactive" data-hangar-action="research" data-id="' + it.id + '" ' + (canResearch ? '' : 'disabled') + '>' + it.researchLabel + '</button>' +
                '<button class="btn ' + (canProduce ? 'good' : '') + ' interactive" data-hangar-action="produce" data-id="' + it.id + '" ' + (canProduce ? '' : 'disabled') + '>' + produceLabel + '</button>' +
              '</div>' +
              '<div class="hangar-progress"><div class="k" style="margin-bottom:4px;">Research</div><div class="bar"><span style="width:' + researchPct + '%"></span></div><div class="meta">' + (st.researching ? Math.ceil(st.researchRemaining) + 's remaining' : (st.researched ? 'Complete' : 'Not started')) + '</div></div>' +
              '<div class="hangar-progress"><div class="k" style="margin-bottom:4px;">Production / Supply</div><div class="bar green"><span style="width:' + producePct + '%"></span></div><div class="meta">' + (st.producing ? Math.ceil(st.produceRemaining) + 's remaining' : ('Stock: ' + fmt(st.stock) + ' ' + it.unit)) + '</div></div>' +
            '</div>';
        }).join('');

        hangarGrid.querySelectorAll('[data-hangar-action]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            var action = btn.getAttribute('data-hangar-action');
            if (action === 'research') { playUiClick(); startHangarResearch(id); }
            if (action === 'produce') { playUiClick(); startHangarProduction(id); }
          });
        });

        stockTanks.textContent = fmt(hangarState.tanks.stock);
        stockEquipment.textContent = fmt(hangarState.equipment.stock);
        stockPersonnel.textContent = fmt(hangarState.personnel.stock);
        stockAmmo.textContent = fmt(hangarState.ammo.stock);
        hangarCurrentOp.textContent = currentHangarOp();
        hangarCurrentMeta.textContent = currentHangarMeta();
      }

      function startHangarResearch(id) {
        var it = hangarItems.find(function (x) { return x.id === id; });
        var st = hangarState[id];
        if (!it || !st) return;
        if (phase !== PHASE.PLAY) { hangarLogAdd(it.name + ': research unavailable вЂ” assume command of a nation first.'); renderHangar(); return; }
        if (st.researched || st.researching || st.producing) { hangarLogAdd(it.name + ': research action blocked by current state.'); renderHangar(); return; }
        st.researching = true;
        st.researchTotal = it.researchTime;
        st.researchRemaining = it.researchTime;
        hangarLogAdd('Research initiated: ' + it.name + ' (' + it.researchTime + 's baseline).');
        renderHangar();
      }

      function startHangarProduction(id) {
        var it = hangarItems.find(function (x) { return x.id === id; });
        var st = hangarState[id];
        if (!it || !st) return;
        if (phase !== PHASE.PLAY) { hangarLogAdd(it.name + ': production unavailable вЂ” assume command of a nation first.'); renderHangar(); return; }
        if (!st.researched) { hangarLogAdd(it.name + ': production blocked вЂ” research prerequisite not met.'); renderHangar(); return; }
        if (st.researching || st.producing) { hangarLogAdd(it.name + ': action blocked вЂ” another operation is already in progress.'); renderHangar(); return; }
        if (game.treasury < it.produceCost) { hangarLogAdd(it.name + ': production blocked вЂ” insufficient treasury (' + money(it.produceCost) + ' required).'); renderHangar(); return; }
        if (game.manpower < it.produceManpower) { hangarLogAdd(it.name + ': production blocked вЂ” insufficient manpower (' + fmt(it.produceManpower) + ' required).'); renderHangar(); return; }
        game.treasury -= it.produceCost;
        game.manpower -= it.produceManpower;
        updateHUD();
        st.producing = true;
        st.produceTotal = it.produceTime;
        st.produceRemaining = it.produceTime;
        hangarLogAdd('Production queued: ' + it.produceLabel + ' вЂ” ' + it.name + ' (' + it.produceTime + 's baseline).');
        renderHangar();
      }

      function updateHangar(dtReal) {
        var visible = hangarOverlay.classList.contains('visible');
        if (game.paused) return;
        var dt = dtReal * game.speed;
        var phaseInfo = getDayPhase(game.daySeconds);
        var changed = false;
        hangarItems.forEach(function (it) {
          var st = hangarState[it.id];
          if (st.researching) {
            st.researchRemaining -= dt * phaseInfo.prod;
            if (st.researchRemaining <= 0) {
              st.researching = false; st.researched = true; st.researchRemaining = 0;
              hangarLogAdd('Research complete: ' + it.name + ' is now available for production.');
            }
            changed = true;
          } else if (st.producing) {
            st.produceRemaining -= dt * phaseInfo.prod;
            if (st.produceRemaining <= 0) {
              st.producing = false; st.produceRemaining = 0; st.stock += it.produceYield;
              if (it.stockKey === 'personnel') { game.manpower += it.produceYield; updateHUD(); }
              hangarLogAdd('Production complete: +' + fmt(it.produceYield) + ' ' + it.unit + ' (' + it.name + ').');
            }
            changed = true;
          }
        });
        if (changed || visible) renderHangar();
      }

      openHangarBtn.addEventListener('click', function () {
        hangarOverlay.classList.add('visible');
        hangarOverlay.setAttribute('aria-hidden', 'false');
        renderHangar();
        renderHangarLog();
      });
      closeHangarBtn.addEventListener('click', function () {
        hangarOverlay.classList.remove('visible');
        hangarOverlay.setAttribute('aria-hidden', 'true');
      });
      hangarOverlay.addEventListener('click', function (e) { if (e.target === hangarOverlay) { hangarOverlay.classList.remove('visible'); hangarOverlay.setAttribute('aria-hidden', 'true'); } });
      hangarFilters.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-filter]');
        if (!btn) return;
        hangarFilter = btn.getAttribute('data-filter');
        hangarFilters.querySelectorAll('.filter-btn').forEach(function (b) { b.classList.toggle('active', b === btn); });
        renderHangar();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          if (hangarOverlay.classList.contains('visible')) { hangarOverlay.classList.remove('visible'); hangarOverlay.setAttribute('aria-hidden', 'true'); }
          if (cityViewOverlay && cityViewOverlay.classList.contains('visible')) { closeCityView(); }
        }
      });

      // --- Game loop ---
      var battleActive = false;
      function tick(dtReal) {
        if (phase === PHASE.PLAY) updateHangar(dtReal);
        if (phase !== PHASE.PLAY || game.paused) return;
        var dt = dtReal * game.speed;
        // Day/night: 480s real at 1x = 86400 game seconds
        var gameSecondsPerReal = 86400 / DAY_LENGTH;
        game.daySeconds += dt * gameSecondsPerReal;
        while (game.daySeconds >= 86400) { game.daySeconds -= 86400; game.day += 1; log('Day ' + game.day + ' begins.'); }

        var phaseInfo = getDayPhase(game.daySeconds);

        // Background battle ambience intentionally disabled.


        // Economy tick (per real second scaled)
        game.treasury += game.income * dt;
        game.manpower += (5 + game.income * 0.02) * dt;

        // Production queues
        for (var i = queues.length - 1; i >= 0; i--) {
          var q = queues[i];
          q.remaining -= dt * phaseInfo.prod;
          if (q.remaining <= 0) {
            var city = cities[q.cityId];
            if (q.type === 'brigade' && city) {
              var b = createBrigade({ name: q.name, type: q.brigadeType, owner: 'player', troops: q.size, latlng: [city.latlng[0] || city.latlng.lat, (city.latlng[1] || city.latlng.lng) + 0.3] });
              log(q.name + ' deployed and ready at ' + city.name + '.');
              playRadioComm();
              if (!selectedBrigadeId) selectBrigade(b.id);
            }
            queues.splice(i, 1);
          }
        }

        // Brigade movement and combat
        Object.keys(brigades).forEach(function (id) {
          var b = brigades[id];
          if (!b.moving || !b.targetLatLng) return;
          var speedKmh = brigadeSpeed(b.type) * phaseInfo.move; // km per game-hour
          var kmPerGameSec = speedKmh / 3600;
          var kmPerRealSec = kmPerGameSec * gameSecondsPerReal;
          var stepKm = kmPerRealSec * dt;
          var d = distKm(b.latlng, b.targetLatLng);
          if (d <= Math.max(2, stepKm)) {
            b.latlng = L.latLng(b.targetLatLng.lat, b.targetLatLng.lng);
            b.moving = false;
            renderBrigade(b);
            if (b.targetCityId && cities[b.targetCityId]) {
              handleBrigadeArrivesCity(b, cities[b.targetCityId]);
            }
          } else {
            var ratio = stepKm / d;
            b.latlng = L.latLng(
              b.latlng.lat + (b.targetLatLng.lat - b.latlng.lat) * ratio,
              b.latlng.lng + (b.targetLatLng.lng - b.latlng.lng) * ratio
            );
            renderBrigade(b);
          }
        });

        // Sieges
        Object.keys(cities).forEach(function (id) {
          var city = cities[id];
          if (city.owner === 'player') return;
          // find player brigades near city
          var attackers = Object.keys(brigades).map(function(bid){return brigades[bid];}).filter(function(b){
            return b.owner === 'player' && !b.moving && distKm(b.latlng, city.latlng) < 8;
          });
          if (!attackers.length) { city.captureProgress = Math.max(0, city.captureProgress - dt * 5); return; }
          var atkPower = attackers.reduce(function(sum,b){ return sum + b.troops; }, 0) * phaseInfo.atk;
          var defPower = city.garrison * city.defense * 1.1;
          // combat over time
          var dmgToCity = Math.max(0, (atkPower - defPower * 0.6) * 0.002 * dt);
          var dmgToAttackers = Math.max(0, defPower * 0.0015 * dt);
          city.captureProgress = clamp(city.captureProgress + dmgToCity, 0, 100);
          // distribute damage
          attackers.forEach(function(b){ b.troops = Math.max(0, b.troops - dmgToAttackers / attackers.length); });
          // remove destroyed brigades
          attackers.forEach(function(b){ if (b.troops < 20) { log(b.name + ' was lost during operations at ' + city.name + '.'); removeBrigade(b.id); } else { renderBrigade(b); } });
          if (city.captureProgress >= 100 && city.garrison <= 20) {
            captureCity(city, 'player');
          } else if (city.captureProgress > 50) {
            city.garrison = Math.max(0, city.garrison - dt * 2);
          }
        });

        updateHUD();
        if (selectedCityId) renderCityPanel();
        renderBrigadePanel();
        scheduleCityDraw();
        if (cityViewOverlay && cityViewOverlay.classList.contains('visible')) renderCityView();
      }

      function handleBrigadeArrivesCity(b, city) {
        if (b.owner === 'player' && city.owner !== 'player') {
          log(b.name + ' arrived at ' + city.name + ' and began siege.');
          city.siegeBy = b.id;
          try { playSfxById('cannon_fire'); } catch (e) {}
        } else {
          log(b.name + ' arrived at ' + city.name + '.');
        }
        renderBrigadePanel();
        if (selectedCityId === city.id) renderCityPanel();
      }

      function captureCity(city, owner) {
        city.owner = owner;
        city.captureProgress = 0;
        city.garrison = 120;
        updateCityMarker(city);
        log(city.name + ' captured!');
        // Check country control: if capital captured, take country
        var country = countries[city.countryCode];
        var cap = country.cityIds.map(function(id){return cities[id];}).find(function(c){return c.isCapital;});
        if (cap && cap.owner === owner) {
          country.owner = owner;
          country.cityIds.forEach(function(id){ if (cities[id].owner !== owner) { cities[id].owner = owner; cities[id].captureProgress = 0; updateCityMarker(cities[id]); } });
          log(country.name + ' is now under your control!');
          refreshStyles();
        }
        recalcIncome();
        updateHUD();
      }

      function fmtNum(n) { if (!n || !isFinite(n)) return 'вЂ”'; if (n >= 1000000000) return (n/1000000000).toFixed(2) + 'B'; if (n >= 1000000) return (n/1000000).toFixed(1) + 'M'; if (n >= 1000) return Math.round(n).toLocaleString('en-US'); return String(Math.round(n)); }
      var hoverCountryCode = null;
      var lockedCountryCode = null;
      function getCountryFacts(c) {
        var facts = [];
        var cap = c.capital || (c.cityIds && c.cityIds[0] && cities[c.cityIds[0]] ? cities[c.cityIds[0]].name : 'вЂ”');
        if (cap && cap === c.name) cap = 'вЂ”';
        facts.push(['Capital', cap || 'вЂ”']);
        facts.push(['Population', c.pop ? fmtNum(c.pop) : 'вЂ”']);
        facts.push(['Area', c.area ? (fmtNum(c.area) + ' kmВІ') : 'вЂ”']);
        facts.push(['Region', c.subregion || c.continent || 'вЂ”']);
        if (c.gdp) facts.push(['GDP (est.)', '$' + fmtNum(c.gdp) + 'M']);
        facts.push(['Status', c.owner === 'player' ? 'Controlled' : c.owner === 'enemy' ? 'Hostile' : 'Neutral']);
        return facts.slice(0, 6);
      }
      function renderCountryHoverPanel(code, locked) {
        var c = countries[code];
        if (!c || !countryHoverPanel) return;
        countryHoverName.textContent = c.name;
        countryHoverSub.textContent = (locked ? 'Selected nation' : 'Hovered nation') + ' В· ' + (c.cca2 || c.code);
        var facts = getCountryFacts(c);
        countryHoverFacts.innerHTML = facts.map(function (f) {
          return '<div class="country-fact"><span class="k">' + f[0] + '</span><span class="v">' + f[1] + '</span></div>';
        }).join('');
        countryHoverPanel.classList.add('visible');
        countryHoverPanel.setAttribute('aria-hidden', 'false');
      }
      function hideCountryHoverPanel() {
        if (!countryHoverPanel) return;
        if (lockedCountryCode) { renderCountryHoverPanel(lockedCountryCode, true); return; }
        countryHoverPanel.classList.remove('visible');
        countryHoverPanel.setAttribute('aria-hidden', 'true');
      }

      // --- Map interactions ---
      function styleFor(feature) {
        var c = ensureCountry(feature);
        var code = c ? c.code : '';
        var fill = '#7a8794', op = 0.14, stroke = 'rgba(210,218,226,0.45)', w = 0.9;
        if (phase === PHASE.PLAY && c) {
          if (c.owner === 'player') { fill = '#365c43'; op = 0.30; stroke = 'rgba(170,196,178,0.85)'; }
          else if (c.owner === 'enemy') { fill = '#7d322b'; op = 0.24; stroke = 'rgba(196,156,152,0.75)'; }
        }
        if (phase === PHASE.SELECT && selectedCountryCode === code) { fill = '#9c7832'; op = 0.38; stroke = '#c4a45a'; w = 2.0; }
        if (lockedCountryCode === code && phase !== PHASE.SELECT) { stroke = '#d7c28a'; w = 1.6; op = Math.max(op, 0.22); }
        return { renderer: canvasRenderer, color: stroke, weight: w, opacity: 1, fillColor: fill, fillOpacity: op, interactive: true, smoothFactor: 0.8 };
      }
      function refreshStyles() { if (countriesLayer) countriesLayer.eachLayer(function (l) { countriesLayer.resetStyle(l); }); }

      function onEachCountry(feature, layer) {
        var c = ensureCountry(feature);
        if (!c) return;
        createCitiesForFeature(feature, layer);
        layer.on({
          click: function (e) {
            L.DomEvent.stopPropagation(e);
            if (phase === PHASE.SELECT) { onCountryClick(c.code); lockedCountryCode = c.code; renderCountryHoverPanel(c.code, true); refreshStyles(); return; }
            // if brigade selected, move to clicked point
            lockedCountryCode = c.code;
            renderCountryHoverPanel(c.code, true);
            refreshStyles();
            if (selectedBrigadeId && brigades[selectedBrigadeId] && brigades[selectedBrigadeId].owner === 'player') {
              // find nearest city in that country
              var nearest = null, nd = Infinity;
              c.cityIds.forEach(function (id) {
                var city = cities[id];
                var d = distKm(e.latlng, city.latlng);
                if (d < nd) { nd = d; nearest = city; }
              });
              if (nearest && nd < 120) setBrigadeTarget(selectedBrigadeId, nearest.latlng, nearest.id);
              else setBrigadeTarget(selectedBrigadeId, e.latlng, null);
            }
          },
          contextmenu: function (e) { L.DomEvent.preventDefault(e); L.DomEvent.stopPropagation(e); if (phase === PHASE.SELECT) { onCountryClick(c.code); lockedCountryCode = c.code; renderCountryHoverPanel(c.code, true); } },
          mouseover: function (e) {
            hoverCountryCode = c.code;
            if (phase === PHASE.SELECT && selectedCountryCode !== c.code) e.target.setStyle({ weight: 1.8, fillOpacity: 0.28, color: 'rgba(255,255,255,0.9)' });
            if (!lockedCountryCode || lockedCountryCode !== c.code) renderCountryHoverPanel(c.code, !!(lockedCountryCode === c.code));
            if (lockedCountryCode && lockedCountryCode !== c.code) renderCountryHoverPanel(c.code, false);
          },
          mouseout: function (e) {
            if (hoverCountryCode === c.code) hoverCountryCode = null;
            if (countriesLayer) countriesLayer.resetStyle(e.target);
            if (phase === PHASE.SELECT && selectedCountryCode === c.code) refreshStyles();
            hideCountryHoverPanel();
          }
        });
      }

      map.on('click', function (e) {
        if (phase === PHASE.PLAY && selectedBrigadeId && brigades[selectedBrigadeId] && brigades[selectedBrigadeId].owner === 'player') {
          // move to empty point if no country handler caught it? country click handles; this is fallback
        }
        // clicking empty map clears locked country info panel
        lockedCountryCode = null;
        hideCountryHoverPanel();
        refreshStyles();
      });

      // --- Auth / GitHub persistence / Loading / Audio ---
      var AUTH_MODE = 'login';
      var currentUser = null;
      var appReady = false;
      var mapDataReady = false;
      var GH_DEFAULT = { owner: '', repo: '', branch: 'main', path: 'world-map', token: '' };
      var GH_CFG_KEY = 'wm_gh_config';
      var LOCAL_USERS_KEY = 'wm_local_users';
      var LOCAL_SESSION_KEY = 'wm_local_session';

      function loadGhConfig() {
        try { var raw = localStorage.getItem(GH_CFG_KEY); if (raw) return Object.assign({}, GH_DEFAULT, JSON.parse(raw)); } catch (e) {}
        return Object.assign({}, GH_DEFAULT);
      }
      function saveGhConfig(cfg) { localStorage.setItem(GH_CFG_KEY, JSON.stringify(cfg)); }
      var ghConfig = loadGhConfig();
      ghOwner.value = ghConfig.owner || '';
      ghRepo.value = ghConfig.repo || '';
      ghBranch.value = ghConfig.branch || 'main';
      ghPath.value = ghConfig.path || 'world-map';
      ghToken.value = ghConfig.token || '';

      function setAuthStatus(msg, type) {
        authStatus.textContent = msg;
        authStatus.className = 'auth-status' + (type ? ' ' + type : '');
      }
      function setSync(status, text) {
        syncBadge.textContent = text;
        syncBadge.className = 'sync-badge ' + (status || 'offline');
      }
      function ghConfigured() { return !!(ghConfig.owner && ghConfig.repo); }
      function ghHeaders() {
        var h = { 'Accept': 'application/vnd.github+json' };
        if (ghConfig.token) h['Authorization'] = 'Bearer ' + ghConfig.token;
        return h;
      }
      function ghPathJoin(file) {
        var p = (ghConfig.path || '').replace(/^\/+|\/+$/g, '');
        return p ? (p + '/' + file) : file;
      }
      function utf8ToB64(str) {
        return btoa(unescape(encodeURIComponent(str)));
      }
      function b64ToUtf8(b64) {
        return decodeURIComponent(escape(atob((b64 || '').replace(/\n/g, ''))));
      }
      async function sha256Hex(str) {
        if (window.crypto && crypto.subtle && crypto.subtle.digest) {
          try {
            var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
            return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
          } catch (e) {}
        }
        // Fallback non-crypto hash for non-secure contexts (not cryptographically strong, but avoids plaintext storage)
        var h = 2166136261;
        for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        return 'fallback-' + (h >>> 0).toString(16);
      }
      async function ghGetFile(path) {
        var url = 'https://api.github.com/repos/' + encodeURIComponent(ghConfig.owner) + '/' + encodeURIComponent(ghConfig.repo) + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(ghConfig.branch || 'main');
        var res = await fetch(url, { headers: ghHeaders() });
        if (res.status === 404) return { exists: false };
        if (!res.ok) throw new Error('GitHub GET ' + res.status);
        var data = await res.json();
        return { exists: true, sha: data.sha, text: b64ToUtf8(data.content || '') };
      }
      async function ghPutFile(path, text, message, sha) {
        var url = 'https://api.github.com/repos/' + encodeURIComponent(ghConfig.owner) + '/' + encodeURIComponent(ghConfig.repo) + '/contents/' + path.split('/').map(encodeURIComponent).join('/');
        var body = { message: message, content: utf8ToB64(text), branch: ghConfig.branch || 'main' };
        if (sha) body.sha = sha;
        var res = await fetch(url, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders()), body: JSON.stringify(body) });
        if (!res.ok) { var t = ''; try { t = await res.text(); } catch(e){} throw new Error('GitHub PUT ' + res.status + ' ' + t.slice(0,120)); }
        return await res.json();
      }
      function loadLocalUsers() { try { return JSON.parse(localStorage.getItem(LOCAL_USERS_KEY) || '{}'); } catch(e){ return {}; } }
      function saveLocalUsers(users) { localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users)); }

      async function loadUsersRecord() {
        var localUsers = loadLocalUsers();
        if (!ghConfigured()) { setSync('offline', 'Local Offline Mode'); return { users: localUsers, source: 'local', sha: null }; }
        try {
          var file = await ghGetFile(ghPathJoin('users.json'));
          if (!file.exists) { setSync('ok', 'GitHub Connected'); return { users: localUsers, source: 'github', sha: null }; }
          var remote = JSON.parse(file.text || '{}');
          var merged = Object.assign({}, localUsers, remote.users || remote);
          setSync('ok', 'Synced with GitHub');
          return { users: merged, source: 'github', sha: file.sha };
        } catch (e) {
          console.warn('GitHub load failed', e);
          setSync('offline', 'Local Offline Mode');
          return { users: localUsers, source: 'local', sha: null };
        }
      }
      async function saveUsersRecord(users, sha) {
        saveLocalUsers(users);
        if (!ghConfigured()) return { source: 'local', sha: null };
        try {
          var path = ghPathJoin('users.json');
          var current = await ghGetFile(path);
          var res = await ghPutFile(path, JSON.stringify({ users: users, updatedAt: new Date().toISOString() }, null, 2), 'Update users.json', current.exists ? current.sha : sha);
          setSync('ok', 'Synced with GitHub');
          return { source: 'github', sha: (res.content && res.content.sha) ? res.content.sha : null };
        } catch (e) {
          console.warn('GitHub save failed', e);
          setSync('offline', 'Local Offline Mode');
          return { source: 'local', sha: sha || null };
        }
      }
      async function saveUserProfile(username, profile) {
        var key = 'wm_save_' + username;
        localStorage.setItem(key, JSON.stringify(profile));
        if (!ghConfigured()) return;
        try {
          var path = ghPathJoin('saves/' + encodeURIComponent(username) + '.json');
          var current = await ghGetFile(path);
          await ghPutFile(path, JSON.stringify(profile, null, 2), 'Update save for ' + username, current.exists ? current.sha : null);
        } catch (e) { console.warn('Save sync failed', e); }
      }

      function setAuthMode(mode) {
        AUTH_MODE = mode;
        authTabLogin.classList.toggle('active', mode === 'login');
        authTabRegister.classList.toggle('active', mode === 'register');
        authSubmit.textContent = mode === 'login' ? 'Sign In' : 'Create Account';
        authPassword.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
        setAuthStatus(mode === 'login' ? 'Enter credentials to sign in.' : 'Create a new command profile.', '');
      }
      authTabLogin.addEventListener('click', function () { setAuthMode('login'); });
      authTabRegister.addEventListener('click', function () { setAuthMode('register'); });
      authClear.addEventListener('click', function () { authUsername.value=''; authPassword.value=''; setAuthStatus('Fields cleared.', ''); });
      ghSaveConfig.addEventListener('click', function () {
        ghConfig = { owner: ghOwner.value.trim(), repo: ghRepo.value.trim(), branch: ghBranch.value.trim() || 'main', path: ghPath.value.trim().replace(/^\/+|\/+$/g,''), token: ghToken.value.trim() };
        saveGhConfig(ghConfig);
        setSync(ghConfigured() ? 'ok' : 'offline', ghConfigured() ? 'GitHub Configured' : 'Local Offline Mode');
        setAuthStatus('GitHub configuration saved locally on this device.', 'ok');
      });
      ghTestConfig.addEventListener('click', async function () {
        ghConfig = { owner: ghOwner.value.trim(), repo: ghRepo.value.trim(), branch: ghBranch.value.trim() || 'main', path: ghPath.value.trim().replace(/^\/+|\/+$/g,''), token: ghToken.value.trim() };
        saveGhConfig(ghConfig);
        if (!ghConfigured()) { setSync('offline', 'Local Offline Mode'); setAuthStatus('GitHub owner/repo not configured. Using local offline mode.', ''); return; }
        setAuthStatus('Testing GitHub connection...', '');
        try { await loadUsersRecord(); setAuthStatus('GitHub repository reachable. Sync available.', 'ok'); }
        catch (e) { setSync('offline', 'Local Offline Mode'); setAuthStatus('GitHub test failed. Local fallback remains available. ' + e.message, 'error'); }
      });

      // --- Audio Manager (background music/ambience disabled; SFX/radio only) ---
      var AUDIO_BACKGROUND_DISABLED = true;
      var audioCtx = null;
      var audioMasterGain = null;
      var audioSfxGain = null;
      var audioEl = null;
      var audioSfxEl = null;
      var audioPaused = false;
      var audioMasterMuted = false;
      var audioSfxVolume = 0.7;
      var audioMode = 'disabled';
      var musicMode = 'disabled';
      var currentTrackId = null;
      var currentTrackKind = 'sfx';
      var currentTrack = null;
      var proceduralNodes = [];
      var proceduralTimer = null;
      var audioStarted = false;
      var audioSfxActive = false;
      var battleEnabled = false;

      var AUDIO_SFX = [
        { id: 'ui_click', kind: 'sfx', label: 'UI / Confirm Cue', candidates: [
          { src: './assets/audio/mechanical-switch-click.ogg' },
          { src: 'https://upload.wikimedia.org/wikipedia/commons/transcoded/5/5b/Mechanical_switch_click.ogg/Mechanical_switch_click.ogg.mp3' }
        ]},
        { id: 'cannon_fire', kind: 'sfx', label: 'Cannon / Artillery Cue', candidates: [
          { src: './assets/audio/cannon-fire.mp3' },
          { src: 'https://archive.org/download/CannonFireSoundEffect/Cannon%20Fire.mp3' }
        ]},
        { id: 'military_radio', kind: 'sfx', label: 'Military Radio Comms', candidates: [
          { src: './assets/audio/military-radio-comm.mp3' }
        ]}
      ];

      function ensureAudioContext() {
        if (AUDIO_BACKGROUND_DISABLED && !audioCtx) {
          // Create context lazily only for SFX; no background nodes.
        }
        if (!audioCtx) {
          var Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return null;
          audioCtx = new Ctx();
          audioMasterGain = audioCtx.createGain();
          audioMasterGain.gain.value = audioMasterMuted ? 0 : 1;
          audioMasterGain.connect(audioCtx.destination);
          audioSfxGain = audioCtx.createGain();
          audioSfxGain.gain.value = audioMasterMuted ? 0 : audioSfxVolume;
          audioSfxGain.connect(audioMasterGain);
        }
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(function(){});
        return audioCtx;
      }

      function getAudioGainNode() { return audioMasterGain; }
      function getAudioBus(kind) { return audioSfxGain; }

      function applyAudioLevels() {
        if (audioMasterGain) audioMasterGain.gain.value = audioMasterMuted ? 0 : 1;
        if (audioSfxGain) audioSfxGain.gain.value = audioMasterMuted ? 0 : audioSfxVolume;
      }

      function stopProceduralAudio() {
        if (proceduralTimer) { clearInterval(proceduralTimer); proceduralTimer = null; }
        proceduralNodes.forEach(function (n) { try { if (n.stop) n.stop(); } catch (e) {} try { if (n.disconnect) n.disconnect(); } catch (e) {} });
        proceduralNodes = [];
      }

      function stopMusicAudio() {
        if (audioEl) { try { audioEl.pause(); audioEl.src = ''; } catch (e) {} audioEl = null; }
        stopProceduralAudio();
      }
      function stopSfxAudio() { if (audioSfxEl) { try { audioSfxEl.pause(); audioSfxEl.src = ''; } catch (e) {} audioSfxEl = null; } }
      function stopBattleAudio() { /* background ambience disabled */ }
      function stopCurrentAudio() { stopMusicAudio(); stopSfxAudio(); stopBattleAudio(); }

      function playSfxById(id) {
        if (!id) return;
        var track = null;
        for (var i = 0; i < AUDIO_SFX.length; i++) { if (AUDIO_SFX[i].id === id) { track = AUDIO_SFX[i]; break; } }
        if (!track) return;
        stopSfxAudio();
        var candidates = track.candidates || [];
        var idx = 0;
        function tryNext() {
          if (idx >= candidates.length) { return; }
          var c = candidates[idx++];
          var src = (c && c.src) ? c.src : c;
          if (!src) { tryNext(); return; }
          try {
            var a = new Audio(src);
            a.preload = 'auto';
            a.volume = audioMasterMuted ? 0 : Math.min(1, audioSfxVolume);
            audioSfxEl = a;
            a.addEventListener('error', function () { if (audioSfxEl === a) { audioSfxEl = null; } tryNext(); }, { once: true });
            var p = a.play();
            if (p && p.catch) p.catch(function () { if (audioSfxEl === a) { audioSfxEl = null; } tryNext(); });
          } catch (e) { tryNext(); }
        }
        tryNext();
      }

      function playRadioComm() { playSfxById('military_radio'); }
      function playUiClick() { playSfxById('ui_click'); }

      // Background music/ambience intentionally disabled.
      function startAudioMusic() { stopMusicAudio(); audioMode = 'disabled'; updateAudioUI(); return false; }
      function playMusicMode() { stopMusicAudio(); audioMode = 'disabled'; updateAudioUI(); return false; }
      function playBattleAmbience() { stopBattleAudio(); updateAudioUI(); return false; }
      function setAudioBattleEnabled() { battleEnabled = false; stopBattleAudio(); updateAudioUI(); }
      function setAudioPaused() { audioPaused = false; updateAudioUI(); }
      function toggleAudioPlayback() { updateAudioUI(); return false; }

      function setAudioMuted(muted) {
        audioMasterMuted = !!muted;
        applyAudioLevels();
        if (audioSfxEl) audioSfxEl.volume = audioMasterMuted ? 0 : Math.min(1, audioSfxVolume);
        updateAudioUI();
      }
      function setAudioMusicVolume() { updateAudioUI(); }
      function setAudioSfxVolume(value) {
        audioSfxVolume = Math.min(1, Math.max(0, Number(value) / 100));
        if (audioSfxGain) audioSfxGain.gain.value = audioMasterMuted ? 0 : audioSfxVolume;
        if (audioSfxEl) audioSfxEl.volume = audioMasterMuted ? 0 : Math.min(1, audioSfxVolume);
        updateAudioUI();
      }

      function tryStartAudio() {
        // No background audio. Just ensure SFX context is ready on user gesture.
        ensureAudioContext();
        updateAudioUI();
      }

      function updateAudioUI() {
        var stateText = AUDIO_BACKGROUND_DISABLED ? 'Background audio disabled' : 'Standby';
        if (audioStatus) audioStatus.textContent = audioMasterMuted ? 'Muted - ' + stateText : stateText;
        if (audioToggle) { audioToggle.textContent = 'Music: OFF'; audioToggle.disabled = true; }
        if (audioMuteBtn) audioMuteBtn.textContent = audioMasterMuted ? 'Unmute' : 'Mute';
        if (battleAmbienceBtn) { battleAmbienceBtn.textContent = 'Battle Ambience: OFF'; battleAmbienceBtn.disabled = true; }
        if (masterMuteBtnEl) masterMuteBtnEl.textContent = audioMasterMuted ? 'Unmute All' : 'Master Mute';
        if (musicVolumeEl) { musicVolumeEl.value = 0; musicVolumeEl.disabled = true; }
        if (sfxVolumeEl) { sfxVolumeEl.value = Math.round(audioSfxVolume * 100); }
      }

      if (audioToggle) audioToggle.addEventListener('click', function () { updateAudioUI(); });
      if (audioMuteBtn) audioMuteBtn.addEventListener('click', function () { setAudioMuted(!audioMasterMuted); });
      if (audioTrackMenuBtn) audioTrackMenuBtn.addEventListener('click', function () { updateAudioUI(); });
      if (audioTrackAmbientBtn) audioTrackAmbientBtn.addEventListener('click', function () { updateAudioUI(); });
      var musicVolumeEl = document.getElementById('musicVolume');
      var sfxVolumeEl = document.getElementById('sfxVolume');
      if (musicVolumeEl) musicVolumeEl.addEventListener('input', function () { setAudioMusicVolume(Number(musicVolumeEl.value)); });
      if (sfxVolumeEl) sfxVolumeEl.addEventListener('input', function () { setAudioSfxVolume(Number(sfxVolumeEl.value)); });
      var masterMuteBtnEl = document.getElementById('masterMuteBtn');
      if (masterMuteBtnEl) masterMuteBtnEl.addEventListener('click', function () { setAudioMuted(!audioMasterMuted); });
      var battleAmbienceBtn = document.getElementById('battleAmbienceBtn');
      if (battleAmbienceBtn) battleAmbienceBtn.addEventListener('click', function () { setAudioBattleEnabled(false); });
      updateAudioUI();

      // --- Loading screen ---
      var loadingSlides = [];
      var loadingSlideTimer = null;
      function makeWWIISlideSVG(label, scene) {
        var bg1 = scene === 0 ? '#4b4f52' : scene === 1 ? '#3f4a52' : scene === 2 ? '#4a463f' : '#3f4540';
        var bg2 = scene === 0 ? '#23272b' : scene === 1 ? '#20262b' : scene === 2 ? '#26231f' : '#1f2420';
        var accent = '#8a8f94';
        var shapes = '';
        if (scene === 0) shapes = '<g fill="#2f3438"><rect x="0" y="320" width="1200" height="180"/><rect x="70" y="250" width="260" height="60"/><circle cx="130" cy="320" r="34"/><circle cx="270" cy="320" r="34"/><rect x="390" y="265" width="300" height="50"/><circle cx="460" cy="320" r="34"/><circle cx="630" cy="320" r="34"/></g><g stroke="#5a6066" stroke-width="4"><path d="M0 360 L1200 360"/></g>';
        if (scene === 1) shapes = '<g fill="#283038"><path d="M0 350 L220 300 L460 330 L720 290 L980 325 L1200 305 L1200 500 L0 500 Z"/></g><g fill="#39444e"><rect x="520" y="180" width="160" height="90"/><rect x="560" y="140" width="80" height="40"/></g>';
        if (scene === 2) shapes = '<g fill="#302c27"><rect x="0" y="330" width="1200" height="170"/></g><g stroke="#6a665f" stroke-width="3" fill="none"><rect x="120" y="140" width="420" height="260"/><path d="M120 210h420M330 140v260"/></g><g fill="#5f574f"><circle cx="880" cy="250" r="46"/><rect x="860" y="296" width="40" height="80"/></g>';
        if (scene === 3) shapes = '<g fill="#2b312c"><rect x="0" y="340" width="1200" height="160"/></g><g fill="#3a433c"><path d="M80 340 L180 240 L280 340 Z M300 340 L420 220 L540 340 Z M560 340 L700 250 L840 340 Z"/></g><g stroke="#70786f" stroke-width="4"><path d="M0 360h1200"/></g>';
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 500"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + bg1 + '"/><stop offset="100%" stop-color="' + bg2 + '"/></linearGradient><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .08 0"/><feBlend in="SourceGraphic" mode="overlay"/></filter></defs><rect width="1200" height="500" fill="url(#g)"/><g filter="url(#n)">' + shapes + '</g><rect width="1200" height="500" fill="rgba(20,20,20,.18)"/><text x="48" y="456" fill="' + accent + '" font-size="24" font-family="Arial, sans-serif" letter-spacing="2">' + label + '</text></svg>';
        return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
      }
      function initLoadingSlides() {
        var sources = [
          { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/89/Into_the_Jaws_of_Death_23-0455M_edit.jpg/1280px-Into_the_Jaws_of_Death_23-0455M_edit.jpg', label: 'ARCHIVAL THEATER RECORD', fallback: makeWWIISlideSVG('ARCHIVAL THEATER RECORD', 0) },
          { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Bundesarchiv_Bild_183-J31305%2C_Auszeichnung_des_Hitlerjungen_Willi_H%C3%BCbner.jpg/1280px-Bundesarchiv_Bild_183-J31305%2C_Auszeichnung_des_Hitlerjungen_Willi_H%C3%BCbner.jpg', label: 'OPERATIONAL ARCHIVE', fallback: makeWWIISlideSVG('OPERATIONAL ARCHIVE', 1) },
          { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/36/Approaching_Omaha.jpg/1280px-Approaching_Omaha.jpg', label: 'AMPHIBIOUS OPERATIONS', fallback: makeWWIISlideSVG('AMPHIBIOUS OPERATIONS', 2) },
          { src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Into_the_Jaws_of_Death_23-0455M_edit.jpg/1280px-Into_the_Jaws_of_Death_23-0455M_edit.jpg', label: 'COMMAND PREPARATION', fallback: makeWWIISlideSVG('COMMAND PREPARATION', 3) }
        ];
        loadingBg.innerHTML = '';
        loadingSlides = sources.map(function (s, i) {
          var d = document.createElement('div');
          d.className = 'loading-slide' + (i === 0 ? ' active' : '');
          var img = new Image();
          img.onload = function () { d.style.backgroundImage = 'url("' + s.src + '")'; };
          img.onerror = function () { d.style.backgroundImage = 'url("' + s.fallback + '")'; };
          img.src = s.src;
          d.style.backgroundImage = 'url("' + s.fallback + '")';
          loadingBg.appendChild(d);
          return d;
        });
        var idx = 0;
        clearInterval(loadingSlideTimer);
        loadingSlideTimer = setInterval(function () {
          if (!loadingSlides.length) return;
          loadingSlides[idx].classList.remove('active');
          idx = (idx + 1) % loadingSlides.length;
          loadingSlides[idx].classList.add('active');
        }, 4200);
      }

      function runLoadingSequence() {
        loadingScreen.classList.add('visible');
        initLoadingSlides();
        var steps = [
          'Authenticating Command Profile...',
          'Synchronizing Strategic Records...',
          'Loading Cartographic Borders & Cities...',
          'Initializing Logistics & Hangar Systems...',
          'Finalizing Country Selection Briefing...'
        ];
        var start = performance.now();
        var duration = 5200;
        function anim(now) {
          var t = Math.min(1, (now - start) / duration);
          var pct = Math.floor(t * 100);
          loadingBar.style.width = pct + '%';
          loadingPct.textContent = pct + '%';
          var si = Math.min(steps.length - 1, Math.floor(t * steps.length));
          loadingStatus.textContent = steps[si];
          loadingDetail.textContent = mapDataReady ? 'Map data ready' : 'Loading theater data';
          if (t < 1) { requestAnimationFrame(anim); return; }
          loadingStatus.textContent = 'Command theater ready.';
          loadingPct.textContent = '100%';
          loadingBar.style.width = '100%';
          setTimeout(function () {
            loadingScreen.classList.remove('visible');
            appReady = true;
          }, 450);
        }
        requestAnimationFrame(anim);
      }

      async function handleAuthSubmit() {
        var username = (authUsername.value || '').trim();
        var password = authPassword.value || '';
        if (!username || !password) { setAuthStatus('Username/Callsign and password are required.', 'error'); return; }
        if (!/^[A-Za-z0-9_\- ]{3,32}$/.test(username)) { setAuthStatus('Use 3-32 characters: letters, numbers, spaces, underscore, dash.', 'error'); return; }
        if (password.length < 4) { setAuthStatus('Password must be at least 4 characters.', 'error'); return; }
        authSubmit.disabled = true;
        tryStartAudio();
        setAuthStatus('Processing credentials...', '');
        try {
          ghConfig = { owner: ghOwner.value.trim(), repo: ghRepo.value.trim(), branch: ghBranch.value.trim() || 'main', path: ghPath.value.trim().replace(/^\/+|\/+$/g,''), token: ghToken.value.trim() };
          saveGhConfig(ghConfig);
          var passHash = await sha256Hex(password);
          var rec = await loadUsersRecord();
          var users = rec.users || {};
          var key = username.toLowerCase();
          if (AUTH_MODE === 'register') {
            if (users[key]) { setAuthStatus('Account already exists. Sign in or choose another callsign.', 'error'); return; }
            users[key] = { username: username, passHash: passHash, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
            await saveUsersRecord(users, rec.sha);
            await saveUserProfile(key, { username: username, createdAt: new Date().toISOString(), lastLogin: new Date().toISOString() });
            currentUser = users[key];
            localStorage.setItem(LOCAL_SESSION_KEY, key);
            setAuthStatus('Account created. ' + (ghConfigured() ? 'GitHub sync attempted.' : 'Stored in local offline mode.'), 'ok');
          } else {
            var u = users[key];
            if (!u || u.passHash !== passHash) { setAuthStatus('Invalid credentials. Verify callsign/password or register a new account.', 'error'); return; }
            u.lastLogin = new Date().toISOString();
            users[key] = u;
            await saveUsersRecord(users, rec.sha);
            await saveUserProfile(key, { username: u.username, lastLogin: u.lastLogin });
            currentUser = u;
            localStorage.setItem(LOCAL_SESSION_KEY, key);
            setAuthStatus('Authentication successful. Preparing theater...', 'ok');
          }
          authScreen.classList.remove('visible');
          runLoadingSequence();
        } catch (e) {
          console.error(e);
          setAuthStatus('Authentication failed: ' + (e && e.message ? e.message : 'unknown error'), 'error');
        } finally {
          authSubmit.disabled = false;
        }
      }
      authSubmit.addEventListener('click', handleAuthSubmit);
      authPassword.addEventListener('keydown', function (e) { if (e.key === 'Enter') handleAuthSubmit(); });
      authUsername.addEventListener('keydown', function (e) { if (e.key === 'Enter') handleAuthSubmit(); });
      setAuthMode('login');
      setSync(ghConfigured() ? 'ok' : 'offline', ghConfigured() ? 'GitHub Configured' : 'Local Offline Mode');

      // --- Load map ---
      fetch('https://cdn.jsdelivr.net/gh/johan/world.geo.json/countries.geo.json')
        .then(function (r) { if (!r.ok) throw new Error('load'); return r.json(); })
        .then(function (data) {
          (data.features || []).forEach(ensureCountry);
          totalCountries = Object.keys(countries).length;
          mapDataReady = true;
          countriesLayer = L.geoJSON(data, { renderer: canvasRenderer, style: styleFor, smoothFactor: 0.8, onEachFeature: onEachCountry }).addTo(map);
          addCityMarkers();
          renderSelection(); renderBrigadePanel(); renderLogs(); updateHUD();
        })
        .catch(function (err) { console.error(err); selectionInfo.textContent = 'Failed to load map data. Reload.'; });

      // --- Animation loop ---
      var last = performance.now();
      function frame(now) {
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        tick(dt);
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);

      setTimeout(function () { map.invalidateSize(); clampToBounds(); }, 250);
    })();
  

