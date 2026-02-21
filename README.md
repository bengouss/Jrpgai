# WebGPU Pokémon-Style Game Boilerplate

A browser-based 3D JRPG game using WebGPU with turn-based combat.

## Features

- **WebGPU Rendering**: Modern GPU-accelerated 3D graphics
- **3D World Navigation**: WASD/Arrow key movement in a 3D environment
- **Random Encounter System**: Zone-based enemy encounters with configurable rates
- **Turn-Based Combat**: Attack, Defend, and Flee options
- **Entity-Component-System (ECS)**: Modular game architecture
- **Multiple Enemy Types**: Slime, Goblin, Skeleton, Dragon with different stats

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

The dev server will run at `http://localhost:3000`

## Controls

- **W / Arrow Up**: Move forward
- **S / Arrow Down**: Move backward
- **A / Arrow Left**: Move left
- **D / Arrow Right**: Move right

## Gameplay

1. **Explore**: Move around the 3D world using WASD or arrow keys
2. **Encounters**: Walk around to trigger random enemy encounters
3. **Combat**:
   - **Attack**: Deal damage to enemies
   - **Defend**: Reduce incoming damage
   - **Flee**: Attempt to escape (50% success rate)

## Project Structure

```
Jrpgai/
├── public/
│   └── index.html          # Game HTML with combat UI
├── src/
│   ├── core/
│   │   ├── WebGPU.ts       # WebGPU initialization
│   │   └── Shader.ts       # Shader loader
│   ├── render/
│   │   ├── Camera.ts        # 3D camera controller
│   │   ├── Renderer.ts     # Main render loop
│   │   └── Pipeline.ts      # Render pipelines
│   ├── shaders/
│   │   ├── sprite.wgsl     # Sprite billboard shader
│   │   ├── terrain.wgsl    # Terrain/world shader
│   │   └── combat.wgsl     # Combat scene shader
│   ├── game/
│   │   ├── Components.ts    # ECS components
│   │   ├── Entity.ts        # Entity class
│   │   └── World.ts         # Entity management
│   ├── player/
│   │   └── Player.ts        # Player character
│   ├── enemy/
│   │   └── Enemy.ts         # Enemy data and instances
│   ├── encounter/
│   │   └── RandomEncounter.ts # Encounter system
│   ├── combat/
│   │   ├── CombatSystem.ts  # Combat logic
│   │   └── CombatUI.ts     # Combat UI
│   ├── input/
│   │   └── InputManager.ts  # Keyboard input
│   ├── geometry/
│   │   └── MeshGenerator.ts # Mesh generation utilities
│   └── main.ts             # Entry point
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Browser Support

WebGPU requires modern browsers:

- Chrome 113+ ✅
- Edge 113+ ✅
- Firefox 141+ ✅
- Safari 18+ ✅

## Enemy Types

| Enemy | Health | Attack | Defense | Weight |
|-------|---------|---------|----------|--------|
| Slime | 30 | 8 | 3 | 60% |
| Goblin | 45 | 12 | 6 | 25% |
| Skeleton | 50 | 14 | 5 | 10% |
| Dragon | 80 | 20 | 12 | 5% |

## Extending

### Adding New Enemies

Edit `src/enemy/Enemy.ts` and add to `EnemyDatabase.initialize()`:

```typescript
this.enemies.set('new_enemy', {
    id: 'new_enemy',
    name: 'New Enemy',
    health: 50,
    attack: 15,
    defense: 8,
    speed: 10,
    color: [0.5, 0.5, 0.5],
    weight: 20
});
```

### Adding New Combat Actions

1. Add to `CombatActionType` enum in `src/combat/CombatSystem.ts`
2. Add handler in `executePlayerAction()`
3. Add UI button in `public/index.html`

## License

MIT
