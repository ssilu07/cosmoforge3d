# 🌌 CosmoForge 3D — The Gravity & Cosmos Sandbox

[![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs)](https://threejs.org/)
[![React](https://img.shields.io/badge/React-18.3.1-61DAFB?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.5.3-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4.2-646CFF?logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4.4-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)
[![Unity 6](https://img.shields.io/badge/Unity-6000.0.6f1-black?logo=unity)](https://unity.com/)
[![Universal Render Pipeline](https://img.shields.io/badge/URP-17.2.6-blue?logo=unity)](https://unity.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**CosmoForge 3D** is an interactive, scientifically rigorous 3D astrophysics sandbox, orbital mechanics laboratory, and space-mission simulator. Built with dual implementations—a **True 3D WebGL (Three.js) + React 18 + TypeScript Web Simulation** and a **Unity 6 URP 3D / Android Engine**—CosmoForge simulates N-body gravitational dynamics with symplectic integrators, deformed 3D spacetime curvature funnels, procedural PBR planetary surfaces, relativistic phenomena, interactive STEM labs, historical aerospace missions, and gamified orbital puzzles.

---

## 🌟 Key Features

### 1. 🪐 True 3D WebGL Engine (Three.js) & Procedural PBR Worlds
- **Interactive 3D Orbit Camera**: Smooth yaw, pitch, zoom, pan, automatic body-follow tracking, and one-click camera presets (`cinema`, `funnel`, `top`, `closeup`).
- **Procedural Equirectangular Planet Textures (`ProceduralPlanetTextures.ts`)**: Deterministic FBM noise generates albedo maps, bump/terrain maps, rotating cloud layers, and ring textures for terrestrial planets, gas giants, moons, asteroids, stars, hypergiants, pulsars, and black holes.
- **3D Deformed Spacetime Gravity Funnel**: Real-time vertex-displaced 3D spacetime mesh with heatmap vertex coloring visualizing gravitational potential wells.
- **Relativistic & Cataclysmic Visuals**: Volumetric solar coronas, Schwarzschild black hole accretion disks, precessing pulsar synchrotron beams, 3D particle collision explosions, and expanding shockwave rings.
- **Tactical 3D-to-2D Projected HUD & Raycast Slingshot**: Razor-sharp projected orbital labels, velocity vectors, habitable zone rings, Roche limit overlays, and direct 3D slingshot launch targeting.

### 2. 📐 Precision N-Body Physics & Conservation Laws
- **Symplectic Velocity Verlet Integrator**: Time-reversible, sub-stepped orbital integration preserving energy and angular momentum across thousands of orbits.
- **Plummer Softening ($\epsilon$)**: Prevents unphysical singularities during close gravitational encounters and slingshot flybys.
- **Osculating Keplerian & Habitability Solver**: Real-time analytical computation of semi-major axis ($a$), eccentricity ($e$), periapsis ($r_p$), apoapsis ($r_a$), orbital period ($T$), specific orbital energy ($\varepsilon$), and Goldilocks habitable zone temperature/score assessment.
- **500-Step Ghost Trajectory Predictor**: Forward numerical trajectory preview for slingshot targeting and encounter planning.
- **Unity 6 Double-Precision (`Vector3d`) Core**: 64-bit coordinates with floating-origin camera translation in the Unity engine.

### 3. 🧪 Interactive Guided Physics Labs
Explore live astrophysical equations with interactive parameter sliders and real-time telemetry (`GuidedLabsOverlay.tsx`):
1. **Lab 1 — Vis-Viva & Orbital Energy**: $v^2 = GM\left(\frac{2}{r} - \frac{1}{a}\right)$ — vary central star mass and test circular, elliptical, and hyperbolic escape trajectories.
2. **Lab 2 — Kepler’s Harmonic Law**: $\frac{T^2}{a^3} = \frac{4\pi^2}{GM}$ — adjust inner and outer orbital radii ($a_1, a_2$) and verify orbital period invariance.
3. **Lab 3 — Fluid Roche Limit & Ring Formation**: $d_{\text{Roche}} \approx 2.44 R_M \left(\frac{\rho_M}{\rho_m}\right)^{1/3}$ — explore tidal disruption thresholds and planetary ring forging.

### 4. 🛰️ Historical Real Space Missions
Scientifically calibrated N-body aerospace recreations with phase tracking, live metrics, and $\Delta v$ burn controls (`realMissions.ts` & `RealMissionsOverlay.tsx`):
1. **Chandrayaan-3 (ISRO, 2023)**: Translunar Injection & Retrograde Lunar Orbit Insertion (LOI) capture burn.
2. **Apollo 8 (NASA, 1968)**: Free-Return Figure-8 Lunar Flyby & gravitational slingshot back to Earth.
3. **James Webb Space Telescope (NASA / ESA / CSA, 2021)**: Sun–Earth $L_2$ outer Lagrange saddle-point station-keeping.

### 5. 🚀 5 Gamified Orbital Puzzle Missions
Self-evaluating orbital mechanics challenges with 1-to-3 star ratings, live progress diagnostics, and celebration confetti (`PuzzleOverlay.tsx`):
1. **The Orbital Injection**: Launch a satellite into a stable circular orbit ($e < 0.1$) without surface impact or escape.
2. **Lagrange Parking**: Park a deep-space probe in a gravitational equilibrium zone ($L_1$ or $L_4/L_5$).
3. **Planetary Defense**: Divert a hazardous asteroid away from an inhabited world using gravitational deflection.
4. **Barycentric Ballet**: Establish a stable circumbinary orbit around a mutual binary star system.
5. **The Ring Smith**: Decelerate an icy moon inside a gas giant's Roche limit to forge a planetary ring system.

### 6. 🎬 Director Mode, Live Δv Thrusters & Shareable Universe URLs
- **Director Mode (`DirectorDock.tsx`)**: HUD-free cinematic capture with auto-orbit camera drift, editable lower-third broadcast captions, one-click PNG snapshots, and WebM video recording.
- **Live $\Delta v$ Thrusters & Orbit Tools (`TelemetryInspector.tsx`)**: Execute prograde, retrograde, radial-in, or radial-out burns, auto-circularize orbits, spawn moons, or trigger supernovae on demand.
- **Compressed Shareable Universe Links (`UniverseSerializer.ts` & `ShareDialog.tsx`)**: Encodes complete N-body state, mode, overlays, and captions into compact deflated URLs with a snapshot card dialog.
- **PWA & Android Ready**: Includes web app manifest and multi-resolution app icons (`public/`), plus automated signed Android `.apk`/`.aab` build tooling for Unity (`Assets/Editor/CosmoForgeAndroidBuilder.cs`).

### 7. 🔊 Procedural Cosmic Audio DSP
- Pure procedural sound synthesizer using **Web Audio API** (`CosmicAudioSynth.ts`) and **Unity `OnAudioFilterRead`** (`ProceduralAudioSynthesizer.cs`).
- Sub-bass spacetime curvature drone, pulsar radio click trains, slingshot release bursts, and supernova shockwaves.

---

## 📐 Mathematical Foundations

| Phenomenon | Formula / Implementation |
|---|---|
| **Gravitational Acceleration** | $\vec{a}_i = \sum_{j \neq i} \frac{G m_j (\vec{r}_j - \vec{r}_i)}{(|\vec{r}_j - \vec{r}_i|^2 + \epsilon^2)^{3/2}}$ |
| **Velocity Verlet Step** | $\vec{r}(t + \Delta t) = \vec{r}(t) + \vec{v}(t)\Delta t + \frac{1}{2}\vec{a}(t)\Delta t^2$<br>$\vec{v}(t + \Delta t) = \vec{v}(t) + \frac{1}{2}(\vec{a}(t) + \vec{a}(t + \Delta t))\Delta t$ |
| **Vis-Viva Equation** | $v^2 = G(M + m)\left(\frac{2}{r} - \frac{1}{a}\right)$ |
| **Orbital Eccentricity** | $e = \sqrt{1 + \frac{2\varepsilon h^2}{\mu^2}}$ |
| **Schwarzschild Radius** | $R_s = \frac{2GM}{c^2}$ |
| **Fluid Roche Limit** | $d_{\text{Roche}} \approx 2.44 R_M \left(\frac{\rho_M}{\rho_m}\right)^{1/3}$ |

---

## 📁 Repository Structure

```
cosmoforge3d/
├── src/                                  # React 18 + TypeScript + Three.js 3D Web App
│   ├── components/
│   │   ├── SpacetimeCanvas.tsx           # Three.js 3D WebGL renderer, camera, HUD & slingshot
│   │   ├── CelestialDrawer.tsx           # Celestial body spawner with 3D tactile icons
│   │   ├── TelemetryInspector.tsx        # Live orbital telemetry, habitability & Δv thrusters
│   │   ├── GuidedLabsOverlay.tsx         # 3 interactive STEM physics labs
│   │   ├── RealMissionsOverlay.tsx       # Historical mission telemetry & burn controls
│   │   ├── PuzzleOverlay.tsx             # 5 gamified orbital puzzle missions
│   │   ├── DirectorDock.tsx              # Cinematic capture, captions & WebM recorder
│   │   ├── ShareDialog.tsx               # Shareable URL & cosmic snapshot card modal
│   │   ├── TopHeader.tsx                 # Mode switcher, time-warp & overlay toggles
│   │   └── Icon3D.tsx                    # Animated 3D celestial icon previews
│   ├── data/
│   │   └── realMissions.ts               # Chandrayaan-3, Apollo 8, JWST L2 definitions
│   ├── engine/
│   │   ├── GravityEngine.ts              # Symplectic Velocity Verlet, Kepler & habitability solver
│   │   ├── ProceduralPlanetTextures.ts   # Equirectangular albedo, bump, cloud & ring textures
│   │   ├── UniverseSerializer.ts         # Deflate-compressed URL universe state serializer
│   │   └── CosmicAudioSynth.ts           # Procedural Web Audio synthesizer
│   ├── App.tsx                           # Master simulation state & mode orchestrator
│   ├── main.tsx                          # Web entrypoint
│   └── types.ts                          # TypeScript interfaces & data models
├── public/                               # PWA manifest & multi-size app/favicon icons
├── Assets/                               # Unity 6 URP 3D & Android Project
│   ├── Editor/                           # Scene builder, icon setter & Android release builder
│   ├── Icons/                            # Adaptive Android foreground/background & app icons
│   ├── Scenes/                           # MainSandbox.unity
│   ├── Scripts/                          # Core, Physics, Celestial, Puzzles, UI & Audio C# scripts
│   ├── Shaders/                          # Spacetime curvature, lensing, accretion disk & pulsar beams
│   └── Tests/                            # Automated E2E & EditMode test suites (Tiers 1–4)
├── Packages/                             # Unity package manifest
├── ProjectSettings/                      # Unity project & Android build configuration
├── index.html                            # Web application shell
├── package.json                          # Node dependencies & build scripts
├── vite.config.ts                        # Vite build configuration
├── tailwind.config.js                    # Tailwind CSS configuration
├── tsconfig.json                         # TypeScript configuration
├── PROJECT.md                            # Architectural specification & feature inventory
├── TEST_INFRA.md                         # E2E test suite framework documentation
└── README.md                             # Project documentation
```

---

## 🚀 Getting Started

### 🌐 Running the 3D Web Simulation

Prerequisites: **Node.js** (v18 or later) & **npm**.

1. **Clone the repository**:
   ```bash
   git clone https://github.com/ssilu07/cosmoforge3d.git
   cd cosmoforge3d
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open your browser at `http://localhost:5173`.

4. **Build for production**:
   ```bash
   npm run build
   ```

---

### 🎮 Running the Unity 3D Engine

Prerequisites: **Unity 6 (6000.0.6f1 or later)** with **Universal Render Pipeline (URP)** and **Android Build Support** (optional for mobile deployment).

1. Launch **Unity Hub**.
2. Click **Open** -> **Add project from disk**.
3. Select the `CosmoForge` root folder.
4. Open the main scene located at `Assets/Scenes/MainSandbox.unity`.
5. Press **Play** in the Unity Editor to interact with the full 3D simulation.

---

## 🎮 Controls & Interaction Guide

| Control | Action |
|---|---|
| **Left Click / Drag Canvas** | Orbit 3D camera (yaw & pitch) around focus point |
| **Right Click / Shift + Drag** | Pan across spacetime coordinates |
| **Scroll Wheel / Pinch Zoom** | Exponential 3D camera zoom in and out |
| **Click Celestial Body** | Select & follow body to inspect live telemetry & $\Delta v$ thrusters |
| **Slingshot Mode (Drag from point)** | Pull back and release to launch body with live ghost trajectory preview |
| **Time Warp / Rewind** | Scale time progression or step backward through history buffer |
| **Mode Tabs (Top Header)** | Switch between Sandbox, Solar System, Guided Labs, Real Missions, and Puzzles |
| **Director Mode / Share** | Capture HUD-free PNG/WebM clips or generate a compressed shareable universe URL |

---

## 🧪 Testing & Quality Assurance

CosmoForge features a multi-tiered automated test suite covering physics invariants, orbital mathematics, cataclysms, and UI behaviors:
- **Tier 1 (Feature Coverage)**: Gravity integration, Kepler osculating elements, ghost trajectories, body states.
- **Tier 2 (Boundary & Corner Cases)**: Extreme mass ratios ($10^6:1$), zero distance softening, near-$c$ velocities.
- **Tier 3 (Cross-Feature Pairwise)**: Collisions during time warp, Roche disruptions under relativistic curvature.
- **Tier 4 (Real-World Scenarios)**: Earth-Moon-Sun 3-body stability, Lagrange point station-keeping, Hohmann transfers.

---

## 📜 License

This project is licensed under the [MIT License](LICENSE). Contributions, feedback, and astrophysics discussions are warmly welcome!
