# WebGPU 3D RPG with Shadow Mapping

A browser-based 3D JRPG game using WebGPU with real-time shadow mapping.

## Features

- **WebGPU Rendering**: Modern GPU-accelerated 3D graphics
- **Real-Time Shadow Mapping**: Directional light shadows with PCF-style sampling
- **Dynamic Lighting System**: Ambient and directional lighting with adjustable intensities
- **3D World Navigation**: WASD/Arrow key movement in a 3D environment
- **Random Encounter System**: Zone-based enemy encounters with configurable rates
- **Turn-Based Combat**: Attack, Defend, and Flee options
- **Entity-Component-System (ECS)**: Modular game architecture
- **Multiple Enemy Types**: Slime, Goblin, Skeleton, Dragon with different stats
- **External 3D Model Loading**: Import GLB/GLTF models into your scene
- **Player Character Customization**: Replace default cube with loaded 3D models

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
- **Mouse Drag**: Rotate camera around player
- **Mouse Scroll**: Zoom in/out

## Gameplay

1. **Explore**: Move around the 3D world using WASD or arrow keys
2. **Encounters**: Walk around to trigger random enemy encounters
3. **Combat**:
   - **Attack**: Deal damage to enemies
   - **Defend**: Reduce incoming damage
   - **Flee**: Attempt to escape (50% success rate)

## Lighting System

The game features a configurable lighting system with ambient and directional components:

### Light Configuration

```typescript
const LIGHT_CONFIG = {
    ambientColor: [0.4, 0.45, 0.5],      // Ambient light color (bluish-gray)
    ambientIntensity: 0.4,                    // Ambient light brightness
    lightDirection: [-0.5, 1.0, -0.3],     // Directional light direction
    lightColor: [1.0, 0.95, 0.9],           // Directional light color (warm white)
    lightIntensity: 0.8,                       // Directional light brightness
    shadowBias: 0.001,                        // Shadow depth bias for avoiding acne
    shadowNear: 1.0,                          // Shadow near clipping plane
    shadowFar: 100.0,                         // Shadow far clipping plane
};
```

### Runtime Lighting Controls

Use the UI sliders in the top-right corner:
- **Ambient Intensity**: Controls the fill light (0.0 - 1.0)
- **Light Intensity**: Controls directional light brightness (0.0 - 2.0)

## Shadow Mapping Implementation

The shadow system uses a two-pass rendering approach:

### Shadow Pass

1. Render the scene from the light's perspective to a 2048x2048 depth texture
2. Only depth values are written (no color output)
3. All objects (terrain, player, spawned meshes) are rendered

### Main Render Pass

1. Render the scene from the camera's perspective
2. Each fragment samples the shadow map using `textureSampleCompare`
3. If the fragment is behind the shadow map depth, it's in shadow
4. Shadowed areas receive only 15% of the directional light (ambient light remains full)

### Shadow Shader Details

```wgsl
// Transform shadow position to NDC
let shadowNDC = input.shadowPos.xyz / input.shadowPos.w;

// Transform to shadow UV space (flip Y for depth texture)
let shadowUV = shadowNDC.xy * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5, 0.5);
let shadowDepthRef = shadowNDC.z - light.shadowBias;

// PCF-style comparison sampling
let inShadow = textureSampleCompare(shadowMap, shadowSampler, shadowUV, shadowDepthRef);

// Apply shadow factor to lighting
shadowFactor = inShadow * 0.85 + 0.15; // 15% light when in shadow
```

### Light Camera Configuration

```typescript
// Fixed light position for consistent shadows
const lightPosition = [-20, 40, -20];

// Look-at matrix focused on origin
const lightViewMatrix = mat4.lookAt(lightPosition, [0, 0, 0], [0, 1, 0]);

// Perspective projection for shadow mapping
const lightProjMatrix = mat4.perspective(Math.PI / 3, 1, 1.0, 100.0);
```

## Project Structure

```
Jrpgai/
├── index.html            # Game HTML with combat UI and lighting controls
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.ts             # Entry point with all shader definitions
    ├── core/
    │   ├── WebGPU.ts       # WebGPU initialization
    │   └── Shader.ts       # Shader loader
    ├── render/
    │   └── Camera.ts        # 3D camera controller
    ├── player/
    │   └── Player.ts        # Player character
    ├── input/
    │   └── InputManager.ts  # Keyboard input
    ├── geometry/
    │   └── MeshGenerator.ts # Mesh generation utilities
    └── loader/
        └── GLTFLoader.ts   # GLB/GLTF model loader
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

### Adjusting Shadow Quality

To change shadow resolution, modify the shadow texture size in `src/main.ts`:

```typescript
this.shadowTexture = this.device.createTexture({
    size: [2048, 2048], // Increase for sharper shadows (e.g., 4096)
    format: 'depth24plus',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
});
```

### Adjusting Light Position

To change shadow direction, modify the light view matrix in `src/main.ts`:

```typescript
this.lightViewMatrix = mat4.lookAt(
    [x, y, z],  // Light position
    [0, 0, 0],   // Target position
    [0, 1, 0]     // Up vector
) as Float32Array;
```

## Loading External 3D Models

### Using the In-Game UI

1. Run the game with `npm run dev`
2. Use the "Load 3D Model" panel in the top-right corner
3. Select a `.glb` or `.gltf` file
4. Enter a name for the model
5. Click "Load Model"
6. Click "Spawn" to place the model in the scene
7. Click "Player" to replace the default player character

### Programmatically Loading Models

```typescript
import { loadMesh } from './loader/GLTFLoader.js';

// Load a model from URL
const meshes = await loadMesh('/models/my-model.glb');

// Access the mesh data
const mesh = meshes[0];
console.log(`Loaded ${mesh.vertexCount} vertices and ${mesh.indexCount} indices`);
```

### Supported Formats

- **GLB**: Binary GLTF (recommended, single file)
- **GLTF**: JSON-based GLTF (with external buffers)

### Limitations

- Currently supports: POSITION and NORMAL attributes
- Textures are not yet supported (models use vertex colors)
- Draco compression is not supported

## Technical Details

### WGSL Shader Structure

The game uses three main shader types:

1. **Terrain Shader**: Renders the ground plane with vertex colors
2. **Cube Shader**: Renders the player cube
3. **External Mesh Shader**: Renders loaded GLTF/GLB models

Each shader includes:
- Light uniform bind group (light parameters, shadow matrices, sampler, shadow map)
- Shadow position calculation in vertex shader
- Shadow sampling in fragment shader using `textureSampleCompare`

### Buffer Layout (std140)

The light uniforms buffer uses std140 layout for proper GPU alignment:

```wgsl
struct LightUniforms {
    lightDir: vec3<f32>,      // 0-11 bytes
    _pad1: f32,                // 12-15 bytes
    lightColor: vec3<f32>,     // 16-27 bytes
    _pad2: f32,                // 28-31 bytes
    ambientColor: vec3<f32>,   // 32-43 bytes
    _pad3: f32,                // 44-47 bytes
    ambientIntensity: f32,       // 48-51 bytes
    lightIntensity: f32,         // 52-55 bytes
    _pad4: f32,                // 56-59 bytes
    _pad5: f32,                // 60-63 bytes
    shadowBias: f32,            // 64-67 bytes
    _pad6: f32,                // 68-71 bytes
    _pad7: f32,                // 72-75 bytes
    lightViewMatrix: mat4x4<f32>, // 76-139 bytes
    lightProjMatrix: mat4x4<f32>, // 140-203 bytes
}
```

## License

MIT
