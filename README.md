# 🚀 Tunnel Roll

**A 3D futuristic tunnel racing and survival game built with Three.js and Web Audio.**

Pilot 6 customizable futuristic aircraft through evolving 3D tunnel geometries, shifting dimensional environments, dynamic obstacles, collectible power-ups, and mid-flight random events.

🌐 **Live Demo:** https://gdd-game-main.vercel.app/

---

## ✨ Key Features

- **6 Customizable 3D Aircraft:** Classic Fighter Jet, Stealth Falcon, Cyber Interceptor, Alien Spaceship, Quantum Racer, and Legendary Phoenix — with a live rotatable 3D Hangar preview, custom colors, materials (Metallic, Carbon, Holographic), and exhaust trail styles.
- **9 Morphing Tunnel Geometries:** Progress smoothly from Circular to Hexagonal, Square, Triangular, Octagonal, Spiral, Twisted, Irregular, and Open-Space sections with accurate surface-hugging collision.
- **7 Distinct Environments:** Deep Cyber, Crimson Reactor, Emerald Matrix, Frozen Dimension, Solar Core, Cosmic Void, and Quantum Reality with synchronized lighting, textures, fog, and music scales.
- **7 Game Modes & 4 Difficulties:** Endless, Time Attack, Survival, Crystal Rush, Hyperdrive, Adventure (7 sectors), and Zen modes across Easy, Normal, Hard, and Nightmare difficulties.
- **10 Procedural Obstacle Types:** Hazard barriers, moving blocks, rotating gates, laser gates, closing mechanical doors, energy walls, proximity mines, spinning blades, pulsating holo-barriers, and meteor showers — always leaving a navigable escape path.
- **7 Power-Ups & 8 Random Events:** Shield, Nitro Boost, Crystal Magnet, Slow Motion, Phase Shift, Double Score, and Repair Kit, plus pre-warned events like Tunnel Blackout, Gravity Reversal, Crystal Storm, Hyperdrive Zone, Reactor Shutdown, Tunnel Collapse, Zero Gravity, and Quantum Distortion.
- **5 Camera Perspectives:** Third-Person, Cockpit View, Cinematic Chase, Wide Racing, and Dynamic Orbit (`C` key or HUD button).
- **Missions, Achievements & Leaderboard:** Daily missions, multi-milestone achievements, career statistics, and persistent `localStorage` progression.
- **Adaptive Audio & Scalable Graphics:** Procedural Web Audio soundtrack & SFX with separate Music/SFX controls, plus Low, Medium, High, and Ultra graphics presets.

---

## 🕹️ Controls

| Action | Control |
|---|---|
| Steer Left / Right | `A` / `D` or `←` / `→` (or hold left/right side of screen) |
| Speed Up / Speed Down | `W` / `S`, `↑` / `↓`, or on-screen `▲ Speed Up` / `▼ Speed Down` buttons |
| Switch Camera | `C` or `📷 Cam` HUD button |
| Pause / Resume | `P` or `Esc` or `⏸` HUD button |
| Quick Restart (Game Over) | `Enter` or `Space` |

---

## 📁 Project Structure

```text
GDD-Game-/
├── tunnel-roll.html
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── config.js
    ├── storage.js
    ├── audio.js
    ├── textures.js
    ├── environments.js
    ├── tunnel.js
    ├── aircraft.js
    ├── obstacles.js
    ├── powerups.js
    ├── events.js
    ├── missions.js
    ├── effects.js
    ├── ui.js
    └── game.js
```

---

## 🚀 Getting Started

No build step is required.

1. Open `tunnel-roll.html` directly in your browser (or serve the folder with VS Code Live Server / `python3 -m http.server`).
2. **Note:** An internet connection is required to load Three.js (`r128`) and Google Fonts (`Syne`).
