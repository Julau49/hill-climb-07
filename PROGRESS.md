# PROGRESS — HILL CLIMB 07 (TT CLIMB 8J)

## État global
- **Phase actuelle** : Étape 1–2 — Assets PNG en cours (lot par lot) + Vérification moteur complet dans le navigateur
- **Dernier commit** : Checkpoint 1A (moteur complet Planck.js + rendu hybride + HUD Audi TT + Garage + Audio + 4 sprites détourés validés)
- **Commande iPhone réseau local** : `npm.cmd run dev -- --host` (ou `npm run dev -- --host`)

## Checklist des étapes

### Étape 0 : Sauvegarde, Git & Initialisation
- [x] Inspection du dossier & lecture de `reference-style.jpg`
- [x] Création de `SPEC.md`, `git init`, `.gitignore`, `PROGRESS.md`
- [x] Vite + React + TS + Tailwind + `planck` + `lucide-react` + `sharp`
- [x] PWA iOS (`index.html`, `public/manifest.json`, `src/index.css`)
- [x] Checkpoint 0 committé (`22e1a7f`)

### Étape 1 : Assets Prioritaires (TT + Collectibles + Icône + Biome 1)
- [x] `wheels/wheel-stock.png` (256×256, détourage + trous rayons transparents validés)
- [x] `wheels/wheel-rotor.png` (256×256, détourage + trous rayons transparents validés)
- [x] `wheels/wheel-rally.png` (256×256, détourage + trous rayons transparents validés)
- [x] `car/driver-head.png` (179×240, détourage validé)
- [ ] `car/tt-body.png` (en cours)
- [ ] `car/driver-torso.png`
- [ ] `wheels/wheel-bbs.png`, `wheels/wheel-sport5.png`
- [ ] `spoilers/spoiler-lip.png`, `spoiler-ttrs.png`, `spoiler-gt3.png`
- [ ] `props/coin-gold.png`, `coin-silver.png`, `coin-copper.png`, `coin-ruby.png`, `fuel-can.png`, `loot-crate.png`
- [ ] Icône PWA (`public/icon-512.png`, `public/apple-touch-icon.png`)
- [ ] Biome 1 (`biomes/alpine-bg.png`, `biomes/alpine-ground.png`)
- [x] Script `scripts/process-assets.mjs` (`sharp`) validé et bug trous intérieurs corrigé
- [ ] Contrôle visuel final `?debug=assets` avec `tt-body.png` & calage `carAnchors.ts`

### Étape 2 : Physique Planck.js, Terrain Texturé & Rendu de Course (Col Alpin)
- [x] `src/game/types.ts`, `catalog.ts`, `storage.ts`, `carAnchors.ts`, `assetLoader.ts`
- [x] `src/game/PhysicsWorld.ts` (fixed timestep 1/60, WheelJoints, Quattro bias, downforce v², tête pilote physique)
- [x] `src/game/TerrainGenerator.ts` (Catmull-Rom, collectibles calibrés, milestones, fences, guardrails, herbe/fleurs/racines)
- [x] `src/game/CarRenderer.ts` (recoloration sélective OffscreenCanvas, ressorts/étriers, aileron actif, écharpe, flammes, phares xénon, fallback TT 8J détaillé)
- [x] `src/game/EnvironmentRenderer.ts` (parallaxe 5 plans, strates, ruban route 2.5D, particules, pluie nuit)
- [x] `src/game/GameEngine.ts` (fixed timestep + interpolation + caméra adaptative + shake)
- [ ] Contrôle visuel conduite dans le navigateur

### Étape 3 : Gameplay Complet, Garage Interactif, Persistance & Biomes 2–4
- [x] Collectibles, essence, caisses pièces détachées, figures/combos, drapeau record, `RunSummary.tsx`
- [x] `src/components/Garage.tsx` (showroom canvas interactif + 6 upgrades + onglet esthétique)
- [x] `src/components/BiomeSelect.tsx`
- [ ] Génération & détourage Biomes 2, 3, 4 (PNG)
- [ ] Vérification fonctionnelle Garage / persistance `localStorage` / Biomes dans le navigateur

### Étape 4 : Audio Web Audio API, HUD Audi TT, Polish iOS & Build Final
- [x] `src/game/SoundEngine.ts` (moteur RPM, turbo/dump-valve, pops & bangs, effets, mute)
- [x] `src/components/HUD.tsx` (pédales alu multi-touch, compte-tours Audi TT, FUEL/Turbo)
- [x] `src/components/RotateOverlay.tsx` (mode paysage obligatoire + pause auto)
- [x] `src/App.tsx` intégré + contrôles clavier PC (`D/→`, `A/←`, `R`, `Espace`)
- [ ] Test final `npm run preview` (844×390 & 390×844) & commit Checkpoint 4

## Fichiers & assets déjà validés
- `public/assets/wheels/wheel-stock.png`, `wheel-rotor.png`, `wheel-rally.png`
- `public/assets/car/driver-head.png`
- `src/game/*` (compilé 0 erreur TypeScript + Vite)
- `src/components/*` (compilé 0 erreur TypeScript + Vite)

## PROCHAINE ACTION EXACTE
Récupérer `tt-body` dès qu'il termine, générer progressivement les sprites PNG manquants (1 par tour pour éviter les 503), et lancer la vérification visuelle & conduite dans le navigateur sur `http://localhost:5173`.
