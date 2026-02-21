# WebGPU Pokémon-Style Game Boilerplate

A browser-based 3D JRPG game using WebGPU with turn-based combat.

## Features

- **WebGPU Rendering**: Modern GPU-accelerated 3D graphics
- **3D World Navigation**: WASD/Arrow key movement in a 3D environment
- **Random Encounter System**: Zone-based enemy encounters with configurable rates
- **Turn-Based Combat**: Attack, Defend, and Flee options
- **Entity-Component-System (ECS)**: Modular game architecture
- **Multiple Enemy Types**: Slime, Goblin, Skeleton, Dragon with different stats
- **External 3D Model Loading**: Import GLB/GLTF models into your scene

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
- **Mouse Drag + Rotate camera around player
- **Mouse Scroll**: Zoom in/out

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
│   ├── loader/
│   │   └── GLTFLoader.ts   # GLB/GLTF model loader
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

## Loading External 3D Models

You can load external 3D models (GLB format recommended) into the game:

### Using the In-Game UI

1. Run the game with `npm run dev`
2. Use the "Load 3D Model" panel in the top-right corner
3. Select a `.glb` or `.gltf` file
4. Enter a name for the model
5. Click "Load Model"
6. Click "Spawn" to place the model in the scene

### Programmatically Loading Models

```typescript
import { loadMesh } from './loader/GLTFLoader.js';

// Load a model from URL
const meshes = await loadMesh('/models/my-model.glb');

// Access the mesh data
const mesh = meshes[0];
console.log(`Loaded ${mesh.vertexCount} vertices`);
```

### Supported Formats

- **GLB**: Binary GLTF (recommended, single file)
- **GLTF**: JSON-based GLTF (with external buffers)

### Limitations

- Currently supports: POSITION and NORMAL attributes
- Textures are not yet supported (models use vertex colors)
- Draco compression is not supported

### Drawing Loaded Meshes

```typescript
// Load and create GPU buffers
await game.loadExternalMesh('/models/my-model.glb', 'my_model');

// Draw the mesh
game.drawExternalMesh(
    renderPass,         // The render pass encoder
    'my_model',        // Name of loaded mesh
    [0, 0, 0],        // Position [x, y, z]
    [1, 1, 1, 1],     // Color [r, g, b, a]
    1.0,               // Scale
    0                  // Rotation Y (radians)
);
```

## License

MIT
