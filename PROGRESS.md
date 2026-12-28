# PROGRESS — HILL CLIMB 07 (TT CLIMB 8J)

## État global
- **Statut** : **TERMINÉ — BUILD FINAL VALIDÉ (0 erreur TS, 0 erreur console, 0 erreur 404)**
- **Dernier commit** : Checkpoint 4 (final)
- **Lancer sur iPhone en réseau local (Wi-Fi)** :
  - PowerShell Windows : `npm.cmd run dev -- --host`
  - Terminal classique : `npm run dev -- --host`
  - Ouvrir l'URL réseau affichée par Vite (ex. `http://192.168.1.159:5173/`) dans Safari iOS → *Partager → Sur l'écran d'accueil* pour l'installer en PWA plein écran paysage.

## Checklist des étapes

### Étape 0 : Sauvegarde, Git & Initialisation
- [x] Inspection du dossier & lecture de `reference-style.jpg`
- [x] Création de `SPEC.md`, `git init`, `.gitignore`, `PROGRESS.md`
- [x] Vite + React + TS + Tailwind + `planck` + `lucide-react` + `sharp`
- [x] PWA iOS (`index.html`, `public/manifest.json`, `src/index.css`)
- [x] Checkpoint 0 committé (`22e1a7f`)

### Étape 1 : Assets Prioritaires & Pipeline `sharp`
- [x] 6 sprites HD générés par IA et détourés au pixel près (`car/tt-body.png`, `car/driver-torso.png`, `car/driver-head.png`, `wheels/wheel-stock.png`, `wheels/wheel-rotor.png`, `wheels/wheel-rally.png`)
- [x] 20 PNG haute qualité générés via `scripts/generate-procedural-assets.mjs` suite au HTTP 429 quota image (`wheel-bbs`, `wheel-sport5`, 3 ailerons carbone, 4 pièces, `fuel-can`, `loot-crate`, 4 sols strates géologiques angulaires seamless, 4 panoramas parallaxe seamless, `public/icon-512.png`, `public/apple-touch-icon.png`)
- [x] `scripts/process-assets.mjs` (`sharp`) + `src/game/assetsManifest.ts` (26 assets enregistrés)
- [x] Vérification visuelle `?debug=assets` (détourage transparent, trous rayons, recoloration sélective Rouge Misano Nacré sans baver sur feux/arceaux/trappe/vitres)

### Étape 2 : Physique Planck.js, Terrain Texturé & Rendu de Course
- [x] `src/game/types.ts`, `catalog.ts`, `storage.ts`, `carAnchors.ts`, `assetLoader.ts`
- [x] `src/game/PhysicsWorld.ts` (fixed timestep 1/60, WheelJoints, Quattro progressif, downforce v², tête pilote physique)
- [x] `src/game/TerrainGenerator.ts` (Catmull-Rom, collectibles calibrés, milestones, clôtures, glissières, herbe/fleurs/racines)
- [x] `src/game/CarRenderer.ts` (recoloration sélective OffscreenCanvas, ressorts/étriers derrière les jantes, aileron actif rétractable, écharpe fine animée, flammes, phares xénon)
- [x] `src/game/EnvironmentRenderer.ts` (parallaxe 5 plans, strates géologiques angulaires seamless, ruban route 2.5D, particules, pluie nuit)
- [x] `src/game/GameEngine.ts` (fixed timestep + interpolation linéaire + caméra adaptative + screen shake)

### Étape 3 : Gameplay Complet, Garage Interactif, Persistance & Biomes 2–4
- [x] Collectibles, essence calibrée, caisses pièces détachées, figures/combos, drapeau record, `RunSummary.tsx`
- [x] `src/components/Garage.tsx` (showroom canvas interactif avec halo doux, 6 catégories mécaniques × 5 niveaux, onglet esthétique complet)
- [x] `src/components/BiomeSelect.tsx` (4 biomes : Col Alpin, Côte Atlantique, Canyon Rouge, Col de Nuit)
- [x] Test fonctionnel `localStorage` validé (achat Moteur Stage 1 : 1 200 → 300 cr., conservé après rechargement)

### Étape 4 : Audio Web Audio API, HUD Audi TT, Polish iOS & Build Final
- [x] `src/game/SoundEngine.ts` (moteur multi-oscillateurs RPM, turbo/dump-valve, pops & bangs, pièces, essence, alarme, chocs, mute)
- [x] `src/components/HUD.tsx` (pédales alu brossé perforées multi-touch `pointerId`, compte-tours Audi TT + LCD km/h + jauge FUEL/Turbo)
- [x] `src/components/RotateOverlay.tsx` (overlay paysage obligatoire + pause auto)
- [x] Audit production `npm run preview` (844×390 paysage & 390×844 portrait) : **0 erreur console, 0 HTTP 404, 50/50 requêtes OK**

## Fichiers clés validés
- `SPEC.md`, `PROGRESS.md`
- `scripts/process-assets.mjs`, `scripts/generate-procedural-assets.mjs`
- `public/assets/*` (26 sprites/textures PNG) + `public/icon-512.png` + `public/apple-touch-icon.png` + `public/manifest.json`
- `src/game/*` (PhysicsWorld, TerrainGenerator, CarRenderer, EnvironmentRenderer, GameEngine, SoundEngine, catalog, carAnchors, storage, assetsManifest, assetLoader, types)
- `src/components/*` (HUD, Garage, BiomeSelect, RunSummary, RotateOverlay, DebugAssets)
- `src/App.tsx`

## PROCHAINE ACTION EXACTE
Aucune action requise — projet livré et prêt à jouer sur iPhone / PC. (Optionnel après reset du quota image : remplacer les 20 PNG procéduraux dans `raw-assets/` par des variantes IA et relancer `node scripts/process-assets.mjs`.)
