# MISSION AUTONOME — "HILL CLIMB 07" (TT CLIMB 8J — PWA iOS)

Cahier des charges sauvegardé intégralement dans `SPEC.md`.
Direction artistique alignée strictement sur `reference-style.jpg` : illustration 2D semi-réaliste mobile haut de gamme (style *Hill Climb Racing 2* × *Alto's Odyssey*, traits fins nets, lumière chaude dorée, Audi TT Roadster 2007 gris argent profil droit, strates géologiques texturées, parallaxe atmosphérique, pédales alu brossé perforées, compte-tours analogique Audi TT + jauge FUEL accolée).

## RÈGLE D'EXÉCUTION ABSOLUE & SÉCURITÉ ANTI-COUPURE
1. Sauvegarde dans `SPEC.md`, `git init`, `.gitignore`, `PROGRESS.md`.
2. Checkpoints fréquents (`PROGRESS.md` + `git commit` local).
3. Priorité au jeu jouable : assets TT + collectibles + icône PWA + Biome 1 (Col Alpin) à l'Étape 1 ; Biomes 2–4 à l'Étape 3.
4. Exécution autonome & tests obligatoires (`npx tsc --noEmit` + `npm run build` + contrôle visuel navigateur).
5. Environnement Windows : commandes PowerShell / Node.js portables uniquement.

## 1. STACK TECHNIQUE & ARCHITECTURE HYBRIDE
- App & UI : Vite + React + TypeScript + Tailwind CSS + `lucide-react`.
- Physique (OBLIGATOIRE) : `planck` (Planck.js / portage officiel Box2D).
- Rendu hybride Canvas 2D Hi-DPI (`devicePixelRatio` plafonné à 2) + Sprites PNG illustrés dans `public/assets/`.
- Interdiction Three.js / WebGL 3D basique / SVG pour la voiture et le terrain.
- Pipeline post-traitement : `sharp` en devDependency + `scripts/process-assets.mjs` (suppression fond uni avec anti-aliasing bords alpha, `trim()`, redimensionnement optimisé, génération `src/game/assetsManifest.ts`).
- Audio : Web Audio API 100 % procédural (`SoundEngine.ts`).

## 2. DIRECTION ARTISTIQUE & ASSETS PNG (`public/assets/`)
1. Voiture (Audi TT Roadster 2007 Type 8J, profil droit strict) :
   - `car/tt-body.png` (gris argent métallisé, passages de roues évidés, sans roues, sans aileron, sans pilote)
   - `car/driver-torso.png` + `car/driver-head.png` (pilote de profil en 2 parties, tête avec lunettes de soleil sur joint physique ressort)
2. Jantes (5 modèles circulaires de face, fond transparent) :
   - `wheels/wheel-stock.png`, `wheel-rotor.png`, `wheel-bbs.png`, `wheel-sport5.png`, `wheel-rally.png`
3. Ailerons tuning (profil droit, fond transparent) :
   - `spoilers/spoiler-lip.png`, `spoiler-ttrs.png`, `spoiler-gt3.png`
   - (Aileron rétractable d'origine dessiné et animé en Canvas 2D selon la vitesse)
4. Collectibles & Props (`props/`) :
   - `coin-gold.png`, `coin-silver.png`, `coin-copper.png`, `coin-ruby.png`, `fuel-can.png`, `loot-crate.png`
5. Icône PWA : `public/icon-512.png` et `public/apple-touch-icon.png` (180x180)
6. Biomes (`biomes/`) — texture sous-sol seamless + panorama parallaxe horizontalement raccordable :
   - Biome 1 (Étape 1) : Col Alpin (débloqué par défaut)
   - Biome 2 (Étape 3) : Côte Atlantique
   - Biome 3 (Étape 3) : Canyon Rouge
   - Biome 4 (Étape 3) : Col de Nuit (Pluie + phares xénon dynamiques)
7. Recoloration sélective réaliste (8 peintures) sur `OffscreenCanvas` (ne teinte que la carrosserie gris métallisé neutre).
8. Anchors centralisés dans `src/game/carAnchors.ts`.

## 3. MOTEUR PHYSIQUE (PLANCK.JS / BOX2D)
- Fixed Timestep `STEP = 1 / 60`, accumulateur plafonné à `0.1s`, interpolation linéaire.
- Châssis polygone composite centre de gravité bas, 2 `planck.WheelJoint` pilotés par upgrades.
- Traction nerveuse → Quattro à haut niveau.
- Contrôle aérien : Gaz = cabrage arrière, Frein = piqué avant.
- Downforce proportionnelle à `v²` selon l'aileron.
- Tête pilote physique sur ressort + sensor (Game Over si choc sol ou essence = 0 et immobilisé 2,5 s).
- Terrain procédural Catmull-Rom / Cosine, `Chain` / `Edge` créés devant et détruits derrière.

## 4. GAMEPLAY & GARAGE COMPLET
- Collectibles : Cuivre 5, Argent 25, Or 100, Rubis 500, essence tous les ~130–160 m, caisses rares de pièces détachées.
- Figures : Air Time, Big Air, Wheelie, Backflip, Frontflip, Atterrissage Parfait, textes flottants, drapeau record personnel, micro screen-shake, flammes échappement (Moteur Niv. 3+).
- Garage interactif showroom (tap = vrombissement + secousse, press = compression suspensions).
  - Mécanique (6 catégories × Niv. 1–5) : Moteur, Freins, Suspensions, Pneus, Turbo/Admission, Réservoir.
  - Esthétique : 5 jantes, Origine actif + 3 ailerons, 8 peintures carrosserie, arceaux (Alu brossé / Noir brillant / Carbone), Capote ouverte / fermée.
- Persistance `localStorage`.

## 5. HUD AUDI TT, AUDIO & OPTIMISATION iOS (PWA)
- Haut gauche : distance + mini barre + pièces.
- Haut droite : Pause + badge RECORD doré.
- Bas gauche/droite : pédales alu brossé perforées BRAKE / GAS multi-touch indépendant (`pointerId`).
- Bas centre : compte-tours analogique Audi TT (0–8k RPM, zone rouge 6.5–8k, aiguille rouge, vitesse digitale km/h) + jauge `FUEL` (+ mini jauge Turbo si débloquée).
- Web Audio API procédural (RPM, turbo/dump-valve, pops & bangs, pièces, carburant, alarme, chocs, mute).
- iOS PWA : manifest, apple-mobile-web-app-capable, black-translucent, viewport-fit=cover, safe-area-inset, mode paysage obligatoire (`RotateOverlay`), clavier bonus PC (D/→, A/←, R, Espace).

## 6. PLAN EN 5 ÉTAPES (CHECKPOINTS 0 → 4)
- Étape 0 : Sauvegarde, Git, Vite/React/TS/Tailwind/Planck/Sharp, PWA iOS → Build & Commit.
- Étape 1 : Génération & détourage assets TT + collectibles + icône PWA + Biome 1 + `?debug=assets` → Vérif navigateur & Commit.
- Étape 2 : Physique Planck.js, Terrain texturé, CarRenderer, EnvironmentRenderer, GameEngine → Build, vérif conduite & Commit.
- Étape 3 : Gameplay complet, Garage interactif, `localStorage`, Biomes 2–4, `BiomeSelect` → Build, vérif fonctionnelle & Commit.
- Étape 4 : `SoundEngine.ts`, HUD Audi TT complet, `RotateOverlay`, test iPhone paysage (844×390) et portrait (390×844) → Build final & Commit.
