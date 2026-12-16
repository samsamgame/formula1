# F1 APEX 3D — Jeu de Formule 1 Mobile (GitHub Pages & Godot 4)

Jeu de Formule 1 3D photoréaliste (60 FPS sur smartphone) avec **circuit complet de 5,4 km**, **voie des stands interactive (11 garages)**, **11 écuries** (1 joueur + 10 adversaires IA) et pipeline **PBR Clearcoat / HDRI / Draco / Meshopt** pour maillages haute définition `.glb`.

---

## Lancer l'application directement depuis GitHub (GitHub Pages)

1. **Importer ce dépôt sur GitHub :**
   - Créez un nouveau dépôt sur GitHub (ex. `f1-apex-3d`).
   - Importez le contenu de ce dossier `.zip` (ou poussez-le via Git avec `git lfs install`).
2. **Activer GitHub Pages :**
   - Ouvrez **Settings > Pages** dans votre dépôt GitHub.
   - Sous **Build and deployment > Source**, choisissez **Deploy from a branch** (`main` / `/ (root)`) ou **GitHub Actions** (workflow `.github/workflows/pages.yml` déjà inclus).
3. **Jouer depuis l'application GitHub mobile :**
   - Ouvrez votre dépôt dans l'app GitHub, appuyez sur le lien **View deployment / github.io** en haut du dépôt : le jeu 3D se lance en plein écran tactile (`100dvh`) sur votre smartphone.

---

## Importer vos maillages haute définition (`.glb` 150k - 300k+ triangles)

- **Via le dépôt GitHub (Git LFS déjà configuré dans `.gitattributes`) :**
  - `assets/models/cars/f1_2026_chassis.glb` : châssis F1 sculpté (les 11 livrées PBR métallisées + vernis `Clearcoat` s'appliquent automatiquement).
  - `assets/models/track/gp_circuit_main.glb` & `pit_complex.glb` : environnement du circuit et stands.
  - `assets/hdri/circuit_daylight_4k.env` : éclairage HDRI 32-bit.
- **Directement sur votre téléphone en jeu :**
  - Appuyez sur le bouton **`📂 .GLB`** dans l'interface pour charger instantanément n'importe quel modèle `.glb` depuis le stockage de votre smartphone.

---

## Arborescence du dépôt

```text
├── index.html                  # Point d'entrée Mobile WebGPU / WebGL2 (Babylon.js PBR)
├── styles.css                  # Ergonomie tactile mobile-first (100dvh, Safe Area)
├── src/
│   ├── main.js                 # Initialisation moteur, caméras et boucle 60 FPS
│   ├── teams.js                # Base des 11 écuries (couleurs, vernis Clearcoat, specs)
│   ├── pbrPipeline.js          # Décodeurs Draco/Meshopt, IBL HDRI, ACES, asphalte PBR
│   ├── physicsRace.js          # Circuit 5,4 km, stands, physique F1, DRS/ERS, 10 IA
│   ├── mobileHud.js            # Direction pouce gauche, pédales, stratégie gommes
│   └── audioV6.js              # Synthétiseur moteur V6 Turbo Hybride Web Audio API
├── assets/                     # Dossiers prêts pour vos .glb haute poly et .env HDRI
├── godot4/                     # Scripts natifs Godot 4.3 Mobile/Vulkan pour export APK
├── .gitattributes              # Configuration Git LFS (*.glb, *.hdr, *.ktx2, *.env)
└── .github/workflows/pages.yml # Déploiement automatique GitHub Pages
```
