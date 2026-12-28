# PROGRESS — HILL CLIMB 07 (TT CLIMB 8J)

## État global
- **Phase actuelle** : Étape 1 — Génération & détourage des assets prioritaires (TT + Collectibles + Icône + Biome 1)
- **Dernier commit** : Checkpoint 0 (init + SPEC + Vite/React/TS/Tailwind/Planck/Sharp + PWA)
- **Commande iPhone réseau local** : `npm.cmd run dev -- --host` (ou `npm run dev -- --host`)

## Checklist des étapes

### Étape 0 : Sauvegarde, Git & Initialisation
- [x] Inspection du dossier & lecture de `reference-style.jpg`
- [x] Création de `SPEC.md`
- [x] `git init` + `.gitignore` + `PROGRESS.md`
- [x] Configuration Vite + React + TS + Tailwind + `planck` + `lucide-react` + `sharp`
- [x] Configuration PWA iOS (`index.html`, `public/manifest.json`, `src/index.css`)
- [x] Vérification `npm.cmd run build` (0 erreur) & commit Checkpoint 0

### Étape 1 : Assets Prioritaires (TT + Collectibles + Icône + Biome 1)
- [ ] Génération `car/tt-body.png`, `car/driver-torso.png`, `car/driver-head.png`
- [x] Génération `wheels/wheel-rotor.png` & `wheels/wheel-rally.png` (validés visuellement)
- [ ] Génération `wheels/wheel-stock.png`, `wheel-bbs.png`, `wheel-sport5.png`
- [ ] Génération des 3 ailerons (`spoiler-lip`, `spoiler-ttrs`, `spoiler-gt3`)
- [ ] Génération collectibles (`coin-gold`, `coin-silver`, `coin-copper`, `coin-ruby`, `fuel-can`, `loot-crate`)
- [ ] Génération icône PWA + textures/parallaxe Biome 1 (Col Alpin)
- [x] Script `scripts/process-assets.mjs` (`sharp`) prêt (support `.png`/`.jpg`/`.webp`, détourage chroma + despill + roue centrée)
- [ ] Exécution `process-assets.mjs` + génération `src/game/assetsManifest.ts`
- [ ] Vue `?debug=assets` + vérification visuelle détourage, alignement roues & recoloration
- [ ] Commit Checkpoint 1

### Étape 2 : Physique Planck.js, Terrain Texturé & Rendu de Course (Col Alpin)
- [ ] `src/game/types.ts`, `src/game/catalog.ts`, `src/game/carAnchors.ts`
- [ ] `src/game/PhysicsWorld.ts`
- [ ] `src/game/TerrainGenerator.ts`
- [ ] `src/game/CarRenderer.ts`
- [ ] `src/game/EnvironmentRenderer.ts`
- [ ] `src/game/GameEngine.ts`
- [ ] Vérification `tsc` + `build` + conduite dans le navigateur & commit Checkpoint 2

### Étape 3 : Gameplay Complet, Garage Interactif, Persistance & Biomes 2–4
- [ ] Collectibles, essence, caisses, figures/combos, drapeau record, `RunSummary`
- [ ] `src/game/storage.ts` (`localStorage` complet)
- [ ] `src/components/Garage.tsx`
- [ ] Génération & détourage Biomes 2, 3, 4
- [ ] `src/components/BiomeSelect.tsx`
- [ ] Vérification `tsc` + `build` + test Garage/persistance/biomes & commit Checkpoint 3

### Étape 4 : Audio Web Audio API, HUD Audi TT, Polish iOS & Build Final
- [ ] `src/game/SoundEngine.ts`
- [ ] `src/components/HUD.tsx`
- [ ] `src/components/RotateOverlay.tsx`
- [ ] Test final `tsc --noEmit` + `npm run build` + `npm run preview` (844×390 & 390×844) & commit Checkpoint 4

## Fichiers & assets déjà validés
- `reference-style.jpg` (référence artistique inspectée)
- `SPEC.md`, `.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html`, `public/manifest.json`, `src/index.css`, `src/main.tsx`, `src/App.tsx`
- `scripts/process-assets.mjs`
- `raw-assets/wheels/wheel-rotor.jpg` (copié)
- `raw-assets/wheels/wheel-rally.jpg` (copié)

## PROCHAINE ACTION EXACTE
Générer par lots de 2–3 (pour éviter les 503 de capacité) les assets `tt-body`, `driver-torso`, `driver-head`, puis les 3 jantes restantes, les 3 ailerons, les collectibles, l'icône PWA et le Biome 1 (Col Alpin).
