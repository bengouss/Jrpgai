import { WebGPU } from './core/WebGPU.js';
import { loadShaderSync } from './core/Shader.js';
import { Camera } from './render/Camera.js';
import { InputManager } from './input/InputManager.js';
import { Player } from './player/Player.js';
import { createGroundPlane, createCube, createTranslationMatrix, MeshData } from './geometry/MeshGenerator.js';
import { mat4 } from 'wgpu-matrix';
import { loadMesh, parseGLB } from './loader/GLTFLoader.js';

// Lighting configuration (mutable for runtime adjustment)
const LIGHT_CONFIG: {
    ambientColor: [number, number, number];
    ambientIntensity: number;
    lightDirection: [number, number, number];
    lightColor: [number, number, number];
    lightIntensity: number;
    shadowBias: number;
    shadowNear: number;
    shadowFar: number;
} = {
    ambientColor: [0.4, 0.45, 0.5],
    ambientIntensity: 0.4,
    lightDirection: [-0.5, 1.0, -0.3], // Adjusted for better shadow coverage
    lightColor: [1.0, 0.95, 0.9],
    lightIntensity: 0.8,
    shadowBias: 0.001, // Reduced bias for sharper shadows
    shadowNear: 1.0, // Increased near plane
    shadowFar: 100.0, // Increased far plane for larger coverage
};

// Terrain shader for 3D ground plane with ambient lighting and shadows
const terrainShaderSource = `
struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    _padding1: f32,
    _padding2: f32,
}

struct TerrainUniforms {
    model: mat4x4<f32>,
    time: f32,
    _padding: f32,
    _padding2: f32,
    _padding3: f32,
}

// Light uniforms (std140 layout)
struct LightUniforms {
    lightDir: vec3<f32>,
    _pad1: f32,
    lightColor: vec3<f32>,
    _pad2: f32,
    ambientColor: vec3<f32>,
    _pad3: f32,
    ambientIntensity: f32,
    lightIntensity: f32,
    _pad4: f32,
    _pad5: f32,
    shadowBias: f32,
    _pad6: f32,
    _pad7: f32,
    lightViewMatrix: mat4x4<f32>,
    lightProjMatrix: mat4x4<f32>,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> terrain: TerrainUniforms;
@group(2) @binding(0) var<uniform> light: LightUniforms;
@group(2) @binding(1) var shadowSampler: sampler_comparison;
@group(2) @binding(2) var shadowMap: texture_depth_2d;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) normal: vec3<f32>,
    @location(1) worldPos: vec3<f32>,
    @location(2) color: vec3<f32>,
    @location(3) shadowPos: vec4<f32>,
}

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    let worldPos = terrain.model * vec4<f32>(position, 1.0);
    let viewPos = camera.view * worldPos;
    output.position = camera.projection * viewPos;
    output.normal = normal;
    output.worldPos = worldPos.xyz;
    output.color = color;

    // Compute shadow map position
    let shadowClipPos = light.lightProjMatrix * light.lightViewMatrix * worldPos;
    output.shadowPos = shadowClipPos;

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let normal = normalize(input.normal);
    let lightDir = normalize(light.lightDir);

    // Ambient lighting (fills shadows and unlit areas)
    let ambient = light.ambientColor * light.ambientIntensity;

    // Shadow calculation using PCF-like approach
    var shadowFactor = 1.0;
    let shadowNDC = input.shadowPos.xyz / input.shadowPos.w;

    // Use derivative to compute ddx/ddy for uniform control flow
    let ddxShadow = dpdx(shadowNDC.xyz);
    let ddyShadow = dpdy(shadowNDC.xyz);

    // Simple shadow sampling with bias
    let shadowUV = shadowNDC.xy * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5, 0.5);
    let shadowDepthRef = shadowNDC.z - light.shadowBias;

    // Use textureSampleCompare which is valid for comparison samplers
    let inShadow = textureSampleCompare(shadowMap, shadowSampler, shadowUV, shadowDepthRef);
    // inShadow is 0.0 if in shadow, 1.0 if lit (reversed due to 'less' comparison)
    shadowFactor = inShadow * 0.85 + 0.15; // Only 15% light when in shadow

    // Diffuse lighting (directional)
    let NdotL = max(dot(normal, lightDir), 0.0);
    let diffuse = light.lightColor * NdotL * light.lightIntensity;

    // Combine lighting with shadow factor
    var lighting = ambient + diffuse * shadowFactor;

    // Fallback for black/unlit areas - ensure minimum brightness
    let minLight = max(lighting.r, max(lighting.g, lighting.b));
    lighting = max(lighting, vec3<f32>(minLight, minLight, minLight));

    return vec4<f32>(input.color * lighting, 1.0);
}
`;

// Simple cube shader for player with ambient lighting and shadows
const cubeShaderSource = `
struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    _padding1: f32,
    _padding2: f32,
}

struct MeshUniforms {
    model: mat4x4<f32>,
    color: vec4<f32>,
}

// Light uniforms (std140 layout)
struct LightUniforms {
    lightDir: vec3<f32>,
    _pad1: f32,
    lightColor: vec3<f32>,
    _pad2: f32,
    ambientColor: vec3<f32>,
    _pad3: f32,
    ambientIntensity: f32,
    lightIntensity: f32,
    _pad4: f32,
    _pad5: f32,
    shadowBias: f32,
    _pad6: f32,
    _pad7: f32,
    lightViewMatrix: mat4x4<f32>,
    lightProjMatrix: mat4x4<f32>,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;
@group(2) @binding(0) var<uniform> light: LightUniforms;
@group(2) @binding(1) var shadowSampler: sampler_comparison;
@group(2) @binding(2) var shadowMap: texture_depth_2d;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) normal: vec3<f32>,
    @location(1) worldPos: vec3<f32>,
    @location(2) shadowPos: vec4<f32>,
}

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    let worldPos = mesh.model * vec4<f32>(position, 1.0);
    let viewPos = camera.view * worldPos;
    output.position = camera.projection * viewPos;
    output.normal = normal;
    output.worldPos = worldPos.xyz;

    // Compute shadow map position
    let shadowClipPos = light.lightProjMatrix * light.lightViewMatrix * worldPos;
    output.shadowPos = shadowClipPos;

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let normal = normalize(input.normal);
    let lightDir = normalize(light.lightDir);

    // Ambient lighting
    let ambient = light.ambientColor * light.ambientIntensity;

    // Shadow calculation using comparison sampling
    var shadowFactor = 1.0;
    let shadowNDC = input.shadowPos.xyz / input.shadowPos.w;

    // Transform to shadow UV space
    let shadowUV = shadowNDC.xy * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5, 0.5);
    let shadowDepthRef = shadowNDC.z - light.shadowBias;

    // Use textureSampleCompare for PCF-style shadow
    let inShadow = textureSampleCompare(shadowMap, shadowSampler, shadowUV, shadowDepthRef);
    // inShadow is 0.0 if in shadow, 1.0 if lit (reversed due to 'less' comparison)
    shadowFactor = inShadow * 0.7 + 0.3;

    // Diffuse lighting
    let NdotL = max(dot(normal, lightDir), 0.0);
    let diffuse = light.lightColor * NdotL * light.lightIntensity;

    // Combine with mesh color and shadow
    var lighting = ambient + diffuse * shadowFactor;

    // Fallback for black/unlit areas
    let minLight = max(lighting.r, max(lighting.g, lighting.b));
    lighting = max(lighting, vec3<f32>(minLight, minLight, minLight));

    return mesh.color * vec4<f32>(lighting, 1.0);
}
`;

// Shader for external loaded meshes with vertex colors, ambient lighting and shadows
const externalMeshShaderSource = `
struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    _padding1: f32,
    _padding2: f32,
}

struct MeshUniforms {
    model: mat4x4<f32>,
    baseColor: vec4<f32>,
}

// Light uniforms (std140 layout)
struct LightUniforms {
    lightDir: vec3<f32>,
    _pad1: f32,
    lightColor: vec3<f32>,
    _pad2: f32,
    ambientColor: vec3<f32>,
    _pad3: f32,
    ambientIntensity: f32,
    lightIntensity: f32,
    _pad4: f32,
    _pad5: f32,
    shadowBias: f32,
    _pad6: f32,
    _pad7: f32,
    lightViewMatrix: mat4x4<f32>,
    lightProjMatrix: mat4x4<f32>,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;
@group(2) @binding(0) var<uniform> light: LightUniforms;
@group(2) @binding(1) var shadowSampler: sampler_comparison;
@group(2) @binding(2) var shadowMap: texture_depth_2d;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) normal: vec3<f32>,
    @location(1) worldPos: vec3<f32>,
    @location(2) color: vec3<f32>,
    @location(3) shadowPos: vec4<f32>,
}

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    let worldPos = mesh.model * vec4<f32>(position, 1.0);
    let viewPos = camera.view * worldPos;
    output.position = camera.projection * viewPos;
    output.normal = normal;
    output.worldPos = worldPos.xyz;
    output.color = color;

    // Compute shadow map position
    let shadowClipPos = light.lightProjMatrix * light.lightViewMatrix * worldPos;
    output.shadowPos = shadowClipPos;

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let normal = normalize(input.normal);
    let lightDir = normalize(light.lightDir);

    // Ambient lighting
    let ambient = light.ambientColor * light.ambientIntensity;

    // Shadow calculation using comparison sampling
    var shadowFactor = 1.0;
    let shadowNDC = input.shadowPos.xyz / input.shadowPos.w;

    // Transform to shadow UV space
    let shadowUV = shadowNDC.xy * vec2<f32>(0.5, -0.5) + vec2<f32>(0.5, 0.5);
    let shadowDepthRef = shadowNDC.z - light.shadowBias;

    // Use textureSampleCompare for PCF-style shadow
    let inShadow = textureSampleCompare(shadowMap, shadowSampler, shadowUV, shadowDepthRef);
    // inShadow is 0.0 if in shadow, 1.0 if lit (reversed due to 'less' comparison)
    shadowFactor = inShadow * 0.7 + 0.3;

    // Diffuse lighting
    let NdotL = max(dot(normal, lightDir), 0.0);
    let diffuse = light.lightColor * NdotL * light.lightIntensity;

    // Combine lighting with shadow factor
    var lighting = ambient + diffuse * shadowFactor;

    // Fallback for black/unlit areas
    let minLight = max(lighting.r, max(lighting.g, lighting.b));
    lighting = max(lighting, vec3<f32>(minLight, minLight, minLight));

    let finalColor = input.color * mesh.baseColor.rgb * lighting;

    return vec4<f32>(finalColor, mesh.baseColor.a);
}
`;

// Shadow pass shader - renders depth only from light perspective
const shadowPassShaderSource = `
struct ShadowUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    _padding1: f32,
    _padding2: f32,
}

struct MeshUniforms {
    model: mat4x4<f32>,
    _padding: f32,
    _padding2: f32,
    _padding3: f32,
    _padding4: f32,
}

@group(0) @binding(0) var<uniform> shadowCamera: ShadowUniforms;
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
}

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    let worldPos = mesh.model * vec4<f32>(position, 1.0);
    let viewPos = shadowCamera.view * worldPos;
    output.position = shadowCamera.projection * viewPos;

    return output;
}

@fragment
fn fragmentMain() -> @location(0) f32 {
    return 1.0; // Not used, just need depth
}
`;

/**
 * Main Game Class - World with player movement
 */
class Game {
    private webgpu: WebGPU;
    private camera: Camera;
    private input: InputManager;
    private device: GPUDevice;
    private context: GPUCanvasContext;
    private player: Player;

    // Camera uniforms
    private cameraUniformsBuffer: GPUBuffer;
    private cameraBindGroup: GPUBindGroup;
    private cameraBindGroupLayout: GPUBindGroupLayout;

    // Terrain pipeline and resources
    private terrainPipeline: GPURenderPipeline;
    private terrainVertexBuffer: GPUBuffer;
    private terrainIndexBuffer: GPUBuffer;
    private terrainUniformsBuffer: GPUBuffer;
    private terrainBindGroupLayout: GPUBindGroupLayout;

    // Player (cube) pipeline and resources
    private playerPipeline: GPURenderPipeline;
    private playerVertexBuffer: GPUBuffer;
    private playerIndexBuffer: GPUBuffer;
    private playerUniformsBuffer: GPUBuffer;
    private playerBindGroupLayout: GPUBindGroupLayout;

    // External mesh pipeline
    private externalMeshPipeline: GPURenderPipeline;
    private externalMeshBindGroupLayout: GPUBindGroupLayout;

    // Light uniforms (shared across all shaders)
    private lightUniformsBuffer: GPUBuffer;
    private lightBindGroupLayout: GPUBindGroupLayout;
    private lightBindGroup: GPUBindGroup;

    // Shadow mapping resources
    private shadowTexture: GPUTexture;
    private shadowSampler: GPUSampler;
    private shadowBindGroupLayout: GPUBindGroupLayout;
    private shadowBindGroup: GPUBindGroup;

    // Shadow pass pipelines (depth-only from light perspective)
    private shadowTerrainPipeline: GPURenderPipeline;
    private shadowPlayerPipeline: GPURenderPipeline;
    private shadowExternalMeshPipeline: GPURenderPipeline;

    // Light view/projection matrices for shadows
    private lightViewMatrix: Float32Array;
    private lightProjMatrix: Float32Array;

    // Shadow camera uniforms buffer
    private shadowCameraUniformsBuffer: GPUBuffer;
    private shadowCameraBindGroupLayout: GPUBindGroupLayout;

    private depthTexture: GPUTexture | null = null;

    // Store loaded external meshes
    private loadedMeshes: Map<string, { vertexBuffer: GPUBuffer; indexBuffer: GPUBuffer; indexCount: number }> = new Map();

    // Player mesh - can be the default cube or a loaded mesh
    private playerMeshName: string | null = null; // null = use default cube
    private playerScale: number = 0.05; // Scale for loaded player model
    private playerRotation: number = 0; // Player rotation

    constructor() {
        this.webgpu = new WebGPU();
        this.camera = new Camera();
        this.input = new InputManager();
        this.player = new Player(0, 0.5, 0); // Player starts at origin, slightly elevated
    }

    /**
     * Load an external 3D mesh file (GLTF or GLB) from URL
     * Creates GPU buffers for the mesh and stores it for rendering
     * @param url - URL to the mesh file
     * @param name - Name to identify this mesh
     * @param options - Optional parameters: color, position, rotation, scale
     */
    async loadExternalMesh(
        url: string,
        name: string,
        options: {
            color?: [number, number, number, number];
            position?: [number, number, number];
            rotation?: number;
            scale?: number;
        } = {}
    ): Promise<void> {
        try {
            const meshes = await loadMesh(url);
            if (meshes.length === 0) {
                console.warn(`No meshes found in ${url}`);
                return;
            }

            // Use the first mesh (can extend to support multiple meshes per file)
            const mesh = meshes[0];

            const vertexBuffer = this.device.createBuffer({
                size: mesh.vertices.byteLength,
                usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
            });
            this.device.queue.writeBuffer(vertexBuffer, 0, mesh.vertices);

            const indexBuffer = this.device.createBuffer({
                size: mesh.indices.byteLength,
                usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
            });
            this.device.queue.writeBuffer(indexBuffer, 0, mesh.indices);

            this.loadedMeshes.set(name, {
                vertexBuffer,
                indexBuffer,
                indexCount: mesh.indexCount
            });

            console.log(`Loaded mesh "${name}" with ${mesh.vertexCount} vertices and ${mesh.indexCount} indices`);

            // Debug: verify first few vertex values
            const firstVertex = [
                mesh.vertices[0], mesh.vertices[1], mesh.vertices[2],  // position
                mesh.vertices[3], mesh.vertices[4], mesh.vertices[5],  // normal
                mesh.vertices[6], mesh.vertices[7], mesh.vertices[8]   // color
            ];
            console.log(`First vertex data:`, firstVertex);
        } catch (error) {
            console.error(`Failed to load mesh from ${url}:`, error);
            throw error;
        }
    }

    /**
     * Check if a mesh is loaded
     */
    hasMesh(name: string): boolean {
        return this.loadedMeshes.has(name);
    }

    /**
     * Get loaded mesh data
     */
    getMesh(name: string): { vertexBuffer: GPUBuffer; indexBuffer: GPUBuffer; indexCount: number } | undefined {
        return this.loadedMeshes.get(name);
    }

    /**
     * Draw an external loaded mesh in the render pass
     * @param renderPass - The render pass to draw in
     * @param meshName - Name of the loaded mesh
     * @param spawnId - Unique ID for this spawned instance
     * @param position - [x, y, z] position
     * @param color - [r, g, b, a] color multiplier
     * @param scale - Scale factor (default 1)
     * @param rotationY - Rotation around Y axis in radians (default 0)
     */
    drawExternalMesh(
        renderPass: GPURenderPassEncoder,
        meshName: string,
        spawnId: string,
        position: [number, number, number],
        color: [number, number, number, number] = [1, 1, 1, 1],
        scale: number = 1,
        rotationY: number = 0
    ): void {
        const mesh = this.loadedMeshes.get(meshName);
        if (!mesh) {
            console.warn(`Mesh "${meshName}" not found`);
            return;
        }

        // Get or create uniform buffer for this spawned mesh
        let meshUniformsBuffer = this.externalMeshUniforms.get(spawnId);
        if (!meshUniformsBuffer) {
            meshUniformsBuffer = this.device.createBuffer({
                size: 128, // 64 for model + 16 for color + 48 padding
                usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
            });
            this.externalMeshUniforms.set(spawnId, meshUniformsBuffer);
        }

        // Create model matrix
        let modelMatrix = mat4.identity();
        modelMatrix = mat4.translate(modelMatrix, position);
        if (rotationY !== 0) {
            modelMatrix = mat4.rotate(modelMatrix, [0, 1, 0], rotationY);
        }
        if (scale !== 1) {
            modelMatrix = mat4.scale(modelMatrix, [scale, scale, scale]);
        }

        // Write mesh uniforms
        const meshData = new Float32Array(32);
        meshData.set(modelMatrix, 0);
        meshData.set(color, 16);
        this.device.queue.writeBuffer(meshUniformsBuffer, 0, meshData);

        // Create bind group
        const meshBindGroup = this.device.createBindGroup({
            layout: this.externalMeshBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: meshUniformsBuffer } }
            ]
        });

        // Draw the mesh
        renderPass.setPipeline(this.externalMeshPipeline);
        renderPass.setBindGroup(0, this.cameraBindGroup);
        renderPass.setBindGroup(1, meshBindGroup);
        renderPass.setBindGroup(2, this.lightBindGroup);
        renderPass.setVertexBuffer(0, mesh.vertexBuffer);
        renderPass.setIndexBuffer(mesh.indexBuffer, 'uint16');
        renderPass.drawIndexed(mesh.indexCount);
    }

    /**
     * Remove a loaded mesh from memory
     */
    unloadMesh(name: string): void {
        // Remove any spawned instances using this mesh
        this.spawnedMeshes = this.spawnedMeshes.filter(spawned => {
            if (spawned.name === name) {
                // Clean up uniform buffer
                const buffer = this.externalMeshUniforms.get(spawned.spawnId);
                if (buffer) {
                    buffer.destroy();
                    this.externalMeshUniforms.delete(spawned.spawnId);
                }
                return false; // Remove from array
            }
            return true; // Keep in array
        });

        // Remove the mesh itself
        const mesh = this.loadedMeshes.get(name);
        if (mesh) {
            mesh.vertexBuffer.destroy();
            mesh.indexBuffer.destroy();
            this.loadedMeshes.delete(name);
        }
    }

    /**
     * Get list of all loaded mesh names
     */
    getLoadedMeshNames(): string[] {
        return Array.from(this.loadedMeshes.keys());
    }

    /**
     * Load mesh from file data (ArrayBuffer)
     */
    async loadMeshFromFileData(
        data: ArrayBuffer,
        name: string,
        extension: 'glb' | 'gltf'
    ): Promise<void> {
        try {
            let meshes: MeshData[];

            if (extension === 'glb') {
                meshes = parseGLB(data);
            } else {
                throw new Error('GLTF with external buffers not supported from file input. Use GLB format.');
            }

            if (meshes.length === 0) {
                console.warn(`No meshes found in file`);
                return;
            }

            // Use the first mesh
            const mesh = meshes[0];

            const vertexBuffer = this.device.createBuffer({
                size: mesh.vertices.byteLength,
                usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
            });
            this.device.queue.writeBuffer(vertexBuffer, 0, mesh.vertices);

            const indexBuffer = this.device.createBuffer({
                size: mesh.indices.byteLength,
                usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
            });
            this.device.queue.writeBuffer(indexBuffer, 0, mesh.indices);

            this.loadedMeshes.set(name, {
                vertexBuffer,
                indexBuffer,
                indexCount: mesh.indexCount
            });

            console.log(`Loaded mesh "${name}" with ${mesh.vertexCount} vertices and ${mesh.indexCount} indices`);
        } catch (error) {
            console.error(`Failed to load mesh:`, error);
            throw error;
        }
    }

    /**
     * Update the mesh list UI
     */
    updateMeshListUI(): void {
        const meshList = document.getElementById('mesh-list');
        if (!meshList) return;

        const names = this.getLoadedMeshNames();
        if (names.length === 0) {
            meshList.innerHTML = '<div style="font-size: 12px; color: #888;">No models loaded</div>';
            return;
        }

        const isPlayerMesh = (name: string) => this.playerMeshName === name;

        meshList.innerHTML = names.map(name => `
            <div class="mesh-item">
                <span class="mesh-name">${name}</span>
                <div>
                    <button class="mesh-btn player-btn ${isPlayerMesh(name) ? 'active' : ''}" data-name="${name}">Player</button>
                    <button class="mesh-btn spawn-btn" data-name="${name}">Spawn</button>
                    <button class="mesh-btn" data-name="${name}">Remove</button>
                </div>
            </div>
        `).join('');

        // Add event listeners
        meshList.querySelectorAll('.player-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const name = btn.getAttribute('data-name');
                if (name) {
                    if (this.playerMeshName === name) {
                        this.resetPlayerMesh();
                    } else {
                        this.setPlayerMesh(name, 0.05);
                    }
                    this.updateMeshListUI();
                }
            });
        });

        meshList.querySelectorAll('.spawn-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const name = btn.getAttribute('data-name');
                if (name) {
                    this.spawnLoadedMesh(name);
                }
            });
        });

        meshList.querySelectorAll('.mesh-btn:not(.spawn-btn):not(.player-btn)').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const name = btn.getAttribute('data-name');
                if (name) {
                    this.unloadMesh(name);
                    this.updateMeshListUI();
                }
            });
        });
    }

    // Store spawned meshes for rendering
    private spawnedMeshes: Array<{ spawnId: string; name: string; position: [number, number, number]; color: [number, number, number, number]; scale: number; rotation: number }> = [];

    // Uniform buffers for external meshes (one per spawned mesh)
    private externalMeshUniforms: Map<string, GPUBuffer> = new Map();

    // Next available ID for spawned meshes
    private nextSpawnId: number = 0;

    /**
     * Spawn a loaded mesh in the scene
     */
    spawnLoadedMesh(name: string): void {
        if (!this.hasMesh(name)) {
            console.warn(`Mesh "${name}" not loaded`);
            return;
        }

        const playerPos = this.player.getPosition();
        // Spawn near player with random offset
        const offset = 3;
        const position: [number, number, number] = [
            playerPos.x + (Math.random() - 0.5) * offset * 2,
            0,
            playerPos.z + (Math.random() - 0.5) * offset * 2
        ];

        const color: [number, number, number, number] = [
            0.7 + Math.random() * 0.3,
            0.7 + Math.random() * 0.3,
            0.7 + Math.random() * 0.3,
            1.0
        ];

        const scale = 0.05; // Even smaller scale for imported models
        const rotation = Math.random() * Math.PI * 2;
        const spawnId = `spawn_${this.nextSpawnId++}`;

        this.spawnedMeshes.push({ spawnId, name, position, color, scale, rotation });
        console.log(`Spawned mesh "${name}" at [${position.join(', ')}] with ID ${spawnId}`);
    }

    /**
     * Clear all spawned meshes
     */
    clearSpawnedMeshes(): void {
        // Destroy all uniform buffers
        for (const buffer of this.externalMeshUniforms.values()) {
            buffer.destroy();
        }
        this.externalMeshUniforms.clear();
        this.spawnedMeshes = [];
    }

    /**
     * Set player to use a loaded mesh instead of default cube
     */
    setPlayerMesh(name: string, scale: number = 0.05): void {
        if (this.hasMesh(name)) {
            this.playerMeshName = name;
            this.playerScale = scale;
            console.log(`Player mesh set to "${name}" with scale ${scale}`);
        } else {
            console.warn(`Mesh "${name}" not loaded`);
        }
    }

    /**
     * Reset player to default cube
     */
    resetPlayerMesh(): void {
        this.playerMeshName = null;
        this.playerScale = 1;
        console.log('Player mesh reset to default cube');
    }

    /**
     * Update light uniforms from LIGHT_CONFIG
     */
    private updateLightUniforms(lightViewMatrix: Float32Array, lightProjMatrix: Float32Array): void {
        // WGSL std140 layout requires 16-byte alignment for vec3s
        // New struct with shadow matrices: 16 + 4 (shadow bias + padding) + 64 (mat4 + mat4) = 84 floats = 336 bytes
        const lightData = new Float32Array(84);
        // lightDir: offset 0-2, padding at 3
        lightData.set(LIGHT_CONFIG.lightDirection, 0);
        lightData[3] = 0;
        // lightColor: offset 4-6, padding at 7
        lightData.set(LIGHT_CONFIG.lightColor, 4);
        lightData[7] = 0;
        // ambientColor: offset 8-10, padding at 11
        lightData.set(LIGHT_CONFIG.ambientColor, 8);
        lightData[11] = 0;
        // ambientIntensity: offset 12
        lightData[12] = LIGHT_CONFIG.ambientIntensity;
        // lightIntensity: offset 13
        lightData[13] = LIGHT_CONFIG.lightIntensity;
        // padding at 14-15
        // shadowBias: offset 16
        lightData[16] = LIGHT_CONFIG.shadowBias;
        // padding at 17-19
        // lightViewMatrix: offset 20-35
        lightData.set(lightViewMatrix, 20);
        // lightProjMatrix: offset 36-51
        lightData.set(lightProjMatrix, 36);
        this.device.queue.writeBuffer(this.lightUniformsBuffer, 0, lightData);
    }

    /**
     * Update ambient light intensity
     */
    updateAmbientIntensity(value: number): void {
        LIGHT_CONFIG.ambientIntensity = value;
        this.updateLightUniforms(this.lightViewMatrix, this.lightProjMatrix);
    }

    /**
     * Update directional light intensity
     */
    updateLightIntensity(value: number): void {
        LIGHT_CONFIG.lightIntensity = value;
        this.updateLightUniforms(this.lightViewMatrix, this.lightProjMatrix);
    }

    async init(canvas: HTMLCanvasElement): Promise<void> {
        try {
            await this.webgpu.initialize(canvas);
        } catch (error) {
            document.getElementById('loading')!.style.display = 'none';
            document.getElementById('webgpu-error')!.style.display = 'block';
            console.error('WebGPU initialization failed:', error);
            return;
        }

        this.device = this.webgpu.device!;
        this.context = this.webgpu.context!;

        // Create camera bind group layout (shared)
        this.cameraBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        // Load shaders
        const terrainShader = loadShaderSync(this.device, terrainShaderSource);
        const cubeShader = loadShaderSync(this.device, cubeShaderSource);
        const externalMeshShader = loadShaderSync(this.device, externalMeshShaderSource);

        // Create light bind group layout (shared by all shaders)
        this.lightBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
                { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
                { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d' } }
            ]
        });

        // Create terrain pipeline
        this.terrainBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        const terrainPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.cameraBindGroupLayout, this.terrainBindGroupLayout, this.lightBindGroupLayout]
        });

        this.terrainPipeline = this.device.createRenderPipeline({
            layout: terrainPipelineLayout,
            vertex: {
                module: terrainShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 36, // 3*4 (position) + 3*4 (normal) + 3*4 (color)
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' },
                            { shaderLocation: 1, offset: 12, format: 'float32x3' },
                            { shaderLocation: 2, offset: 24, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: terrainShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: [{ format: this.webgpu.presentationFormat }]
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'none'  // Disable culling for debugging
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create player pipeline
        this.playerBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        const playerPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.cameraBindGroupLayout, this.playerBindGroupLayout, this.lightBindGroupLayout]
        });

        this.playerPipeline = this.device.createRenderPipeline({
            layout: playerPipelineLayout,
            vertex: {
                module: cubeShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 24, // 3 floats for position + 3 floats for normal
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' },
                            { shaderLocation: 1, offset: 12, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: cubeShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: [{ format: this.webgpu.presentationFormat }]
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'none'  // Disable culling for debugging
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create external mesh pipeline (supports vertex colors)
        this.externalMeshBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        const externalMeshPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.cameraBindGroupLayout, this.externalMeshBindGroupLayout, this.lightBindGroupLayout]
        });

        this.externalMeshPipeline = this.device.createRenderPipeline({
            layout: externalMeshPipelineLayout,
            vertex: {
                module: externalMeshShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 36, // 3*4 (position) + 3*4 (normal) + 3*4 (color)
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' },
                            { shaderLocation: 1, offset: 12, format: 'float32x3' },
                            { shaderLocation: 2, offset: 24, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: externalMeshShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: [{ format: this.webgpu.presentationFormat }]
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'none'  // Disable culling for debugging
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create camera uniforms buffer
        this.cameraUniformsBuffer = this.device.createBuffer({
            size: 144, // 64 for view + 64 for projection + 16 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Create camera bind group
        this.cameraBindGroup = this.device.createBindGroup({
            layout: this.cameraBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.cameraUniformsBuffer } }
            ]
        });

        // Create light uniforms buffer (updated for shadows)
        // WGSL std140 layout with matrices:
        // - lightDir, lightColor, ambientColor, intensities, padding: 16 floats (64 bytes)
        // - shadowBias + padding: 4 floats (16 bytes)
        // - lightViewMatrix: 16 floats (64 bytes)
        // - lightProjMatrix: 16 floats (64 bytes)
        // Total: 52 floats = 208 bytes... wait, need to recalculate
        // Actually: vec3+padded=4 floats each, 3 vec3s=12 floats, +2 floats=14, +3 padding=17, +1 float=18, +1 float=19, +padding=20, +shadowBias=21, +padding=24, +32 floats for matrices = 56 floats = 224 bytes
        this.lightUniformsBuffer = this.device.createBuffer({
            size: 336,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Create shadow map texture (2048x2048 depth)
        this.shadowTexture = this.device.createTexture({
            size: [2048, 2048],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });

        // Create shadow sampler
        this.shadowSampler = this.device.createSampler({
            compare: 'less',
            minFilter: 'linear',
            magFilter: 'linear',
        });

        // Create light bind group
        this.lightBindGroup = this.device.createBindGroup({
            layout: this.lightBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.lightUniformsBuffer } },
                { binding: 1, resource: this.shadowSampler },
                { binding: 2, resource: this.shadowTexture.createView() }
            ]
        });

        // Initialize light view/projection matrices
        // Light position high up and offset for good shadow coverage
        const lightDist = 50;
        this.lightViewMatrix = mat4.lookAt(
            [-20, 40, -20], // Fixed light position for consistent shadows
            [0, 0, 0], // look at origin
            [0, 1, 0]  // up
        ) as Float32Array;
        this.lightProjMatrix = mat4.perspective(
            Math.PI / 3,  // 60 degree FOV for wider coverage
            1,  // square shadow map
            LIGHT_CONFIG.shadowNear,
            LIGHT_CONFIG.shadowFar
        ) as Float32Array;

        // Initialize light uniforms
        this.updateLightUniforms(this.lightViewMatrix, this.lightProjMatrix);

        // Create shadow pass shader
        const shadowPassShader = loadShaderSync(this.device, shadowPassShaderSource);

        // Create shadow camera bind group layout
        this.shadowCameraBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }
            ]
        });

        // Create shadow camera uniforms buffer
        this.shadowCameraUniformsBuffer = this.device.createBuffer({
            size: 144, // 64 for view + 64 for projection + 16 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Create shadow terrain pipeline
        const shadowTerrainPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.shadowCameraBindGroupLayout, this.terrainBindGroupLayout]
        });

        this.shadowTerrainPipeline = this.device.createRenderPipeline({
            layout: shadowTerrainPipelineLayout,
            vertex: {
                module: shadowPassShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 36, // 3*4 (position) + 3*4 (normal) + 3*4 (color)
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: shadowPassShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: [] // No color output, depth only
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'back'
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create shadow player pipeline
        const shadowPlayerPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.shadowCameraBindGroupLayout, this.playerBindGroupLayout]
        });

        this.shadowPlayerPipeline = this.device.createRenderPipeline({
            layout: shadowPlayerPipelineLayout,
            vertex: {
                module: shadowPassShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 24, // 3 floats for position + 3 floats for normal
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: shadowPassShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: []
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'back'
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create shadow external mesh pipeline
        const shadowExternalMeshPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.shadowCameraBindGroupLayout, this.externalMeshBindGroupLayout]
        });

        this.shadowExternalMeshPipeline = this.device.createRenderPipeline({
            layout: shadowExternalMeshPipelineLayout,
            vertex: {
                module: shadowPassShader.getModule(),
                entryPoint: 'vertexMain',
                buffers: [
                    {
                        arrayStride: 36,
                        attributes: [
                            { shaderLocation: 0, offset: 0, format: 'float32x3' }
                        ]
                    }
                ]
            },
            fragment: {
                module: shadowPassShader.getModule(),
                entryPoint: 'fragmentMain',
                targets: []
            },
            primitive: {
                topology: 'triangle-list',
                cullMode: 'back'
            },
            depthStencil: {
                depthWriteEnabled: true,
                depthCompare: 'less',
                format: 'depth24plus'
            }
        });

        // Create terrain mesh
        const groundMesh = createGroundPlane(100, 20);
        this.terrainVertexBuffer = this.device.createBuffer({
            size: groundMesh.vertices.byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.terrainVertexBuffer, 0, groundMesh.vertices);

        this.terrainIndexBuffer = this.device.createBuffer({
            size: groundMesh.indices.byteLength,
            usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.terrainIndexBuffer, 0, groundMesh.indices);

        this.terrainUniformsBuffer = this.device.createBuffer({
            size: 128, // 64 for model + 4 for time + 60 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Create player mesh (cube)
        const playerMesh = createCube(1);
        this.playerVertexBuffer = this.device.createBuffer({
            size: playerMesh.vertices.byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.playerVertexBuffer, 0, playerMesh.vertices);

        this.playerIndexBuffer = this.device.createBuffer({
            size: playerMesh.indices.byteLength,
            usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.playerIndexBuffer, 0, playerMesh.indices);

        this.playerUniformsBuffer = this.device.createBuffer({
            size: 128, // 64 for model + 16 for color + 48 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Set camera to follow player
        const playerPos = this.player.getPosition();
        this.camera.followPlayer(playerPos.x, playerPos.z);

        // Add wheel event listener for zoom
        canvas.addEventListener('wheel', (e) => {
            this.input.setWheelDelta(e.deltaY * 0.01);
        }, { passive: true });

        // Hide loading screen
        document.getElementById('loading')!.style.display = 'none';

        // Start game loop
        this.start();
    }

    public start(): void {
        this.gameLoop();
    }

    private gameLoop(): void {
        this.update();
        this.render();
        requestAnimationFrame(() => this.gameLoop());
    }

    private update(): void {
        // Handle player movement
        const movement = this.input.getMovementVector();
        if (movement.x !== 0 || movement.z !== 0) {
            const speed = 5.0 * 0.016; // Assuming ~60fps
            this.player.move(movement.x * speed, movement.z * speed);

            // Update camera to follow player
            const playerPos = this.player.getPosition();
            this.camera.followPlayer(playerPos.x, playerPos.z);
        }

        // Handle camera orbit with mouse drag
        if (this.input.isDragging()) {
            const mouseDelta = this.input.getMouseDelta();
            if (mouseDelta.x !== 0 || mouseDelta.y !== 0) {
                this.camera.orbit(mouseDelta.x, mouseDelta.y);
            }
        }

        // Handle zoom with mouse wheel
        const wheelDelta = this.input.getWheelDelta();
        if (wheelDelta !== 0) {
            this.camera.zoom(wheelDelta);
        }
    }

    private render(): void {
        const canvas = this.webgpu.getCanvas()!;
        this.webgpu.resize();

        // Update depth texture
        this.updateDepthTexture(canvas.width, canvas.height);

        // Update camera uniforms
        const aspect = canvas.width / canvas.height;
        const viewMatrix = this.camera.getViewMatrix();
        const projectionMatrix = this.camera.getProjectionMatrix(aspect);

        const cameraData = new Float32Array(36);
        cameraData.set(viewMatrix, 0);
        cameraData.set(projectionMatrix, 16);
        this.device.queue.writeBuffer(this.cameraUniformsBuffer, 0, cameraData);

        // Update terrain uniforms
        const time = performance.now() / 1000;
        const terrainModel = mat4.identity();
        const terrainData = new Float32Array(32);
        terrainData.set(terrainModel, 0);
        terrainData[16] = time;
        this.device.queue.writeBuffer(this.terrainUniformsBuffer, 0, terrainData);

        const commandEncoder = this.device.createCommandEncoder();

        // ========== SHADOW PASS ==========
        // Render scene from light's perspective to shadow map
        const shadowCameraData = new Float32Array(36);
        shadowCameraData.set(this.lightViewMatrix, 0);
        shadowCameraData.set(this.lightProjMatrix, 16);
        this.device.queue.writeBuffer(this.shadowCameraUniformsBuffer, 0, shadowCameraData);

        const shadowPass = commandEncoder.beginRenderPass({
            colorAttachments: [], // No color output
            depthStencilAttachment: {
                view: this.shadowTexture.createView(),
                depthClearValue: 1.0,
                depthLoadOp: 'clear',
                depthStoreOp: 'store'
            }
        });

        // Draw terrain to shadow map
        const shadowTerrainBindGroup = this.device.createBindGroup({
            layout: this.terrainBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.terrainUniformsBuffer } }
            ]
        });

        const shadowCameraBindGroup = this.device.createBindGroup({
            layout: this.shadowCameraBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.shadowCameraUniformsBuffer } }
            ]
        });

        shadowPass.setPipeline(this.shadowTerrainPipeline);
        shadowPass.setBindGroup(0, shadowCameraBindGroup);
        shadowPass.setBindGroup(1, shadowTerrainBindGroup);
        shadowPass.setVertexBuffer(0, this.terrainVertexBuffer);
        shadowPass.setIndexBuffer(this.terrainIndexBuffer, 'uint16');
        shadowPass.drawIndexed(6 * 20 * 20);

        // Draw player to shadow map
        const playerPos = this.player.getPosition();
        if (this.playerMeshName) {
            // Draw player mesh to shadow
            let playerModel = mat4.identity();
            playerModel = mat4.translate(playerModel, [playerPos.x, playerPos.y, playerPos.z]);
            playerModel = mat4.scale(playerModel, [this.playerScale, this.playerScale, this.playerScale]);
            if (this.playerRotation !== 0) {
                playerModel = mat4.rotate(playerModel, [0, 1, 0], this.playerRotation);
            }

            const shadowPlayerData = new Float32Array(32);
            shadowPlayerData.set(playerModel, 0);
            this.device.queue.writeBuffer(this.playerUniformsBuffer, 0, shadowPlayerData);

            const shadowPlayerBindGroup = this.device.createBindGroup({
                layout: this.playerBindGroupLayout,
                entries: [
                    { binding: 0, resource: { buffer: this.playerUniformsBuffer } }
                ]
            });

            shadowPass.setPipeline(this.shadowExternalMeshPipeline);
            const mesh = this.loadedMeshes.get(this.playerMeshName);
            if (mesh) {
                shadowPass.setBindGroup(0, shadowCameraBindGroup);
                const shadowPlayerMeshBindGroup = this.device.createBindGroup({
                    layout: this.externalMeshBindGroupLayout,
                    entries: [
                        { binding: 0, resource: { buffer: this.playerUniformsBuffer } }
                    ]
                });
                shadowPass.setBindGroup(1, shadowPlayerMeshBindGroup);
                shadowPass.setVertexBuffer(0, mesh.vertexBuffer);
                shadowPass.setIndexBuffer(mesh.indexBuffer, 'uint16');
                shadowPass.drawIndexed(mesh.indexCount);
            }
        } else {
            // Draw player cube to shadow
            const playerModel = createTranslationMatrix(playerPos.x, playerPos.y, playerPos.z);
            const shadowPlayerData = new Float32Array(32);
            shadowPlayerData.set(playerModel, 0);
            this.device.queue.writeBuffer(this.playerUniformsBuffer, 0, shadowPlayerData);

            const shadowPlayerBindGroup = this.device.createBindGroup({
                layout: this.playerBindGroupLayout,
                entries: [
                    { binding: 0, resource: { buffer: this.playerUniformsBuffer } }
                ]
            });

            shadowPass.setPipeline(this.shadowPlayerPipeline);
            shadowPass.setBindGroup(0, shadowCameraBindGroup);
            shadowPass.setBindGroup(1, shadowPlayerBindGroup);
            shadowPass.setVertexBuffer(0, this.playerVertexBuffer);
            shadowPass.setIndexBuffer(this.playerIndexBuffer, 'uint16');
            shadowPass.drawIndexed(36);
        }

        // Draw spawned meshes to shadow map
        for (const spawned of this.spawnedMeshes) {
            const mesh = this.loadedMeshes.get(spawned.name);
            if (!mesh) continue;

            let modelMatrix = mat4.identity();
            modelMatrix = mat4.translate(modelMatrix, spawned.position);
            if (spawned.rotation !== 0) {
                modelMatrix = mat4.rotate(modelMatrix, [0, 1, 0], spawned.rotation);
            }
            modelMatrix = mat4.scale(modelMatrix, [spawned.scale, spawned.scale, spawned.scale]);

            // Use the existing uniform buffer for this spawned mesh
            let shadowMeshBuffer = this.externalMeshUniforms.get(spawned.spawnId);
            if (!shadowMeshBuffer) {
                shadowMeshBuffer = this.device.createBuffer({
                    size: 128,
                    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
                });
                this.externalMeshUniforms.set(spawned.spawnId, shadowMeshBuffer);
            }

            const shadowMeshData = new Float32Array(32);
            shadowMeshData.set(modelMatrix, 0);
            this.device.queue.writeBuffer(shadowMeshBuffer, 0, shadowMeshData);

            const shadowMeshBindGroup = this.device.createBindGroup({
                layout: this.externalMeshBindGroupLayout,
                entries: [
                    { binding: 0, resource: { buffer: shadowMeshBuffer } }
                ]
            });

            shadowPass.setPipeline(this.shadowExternalMeshPipeline);
            shadowPass.setBindGroup(0, shadowCameraBindGroup);
            shadowPass.setBindGroup(1, shadowMeshBindGroup);
            shadowPass.setVertexBuffer(0, mesh.vertexBuffer);
            shadowPass.setIndexBuffer(mesh.indexBuffer, 'uint16');
            shadowPass.drawIndexed(mesh.indexCount);
        }

        shadowPass.end();

        // ========== MAIN RENDER PASS ==========
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: this.context.getCurrentTexture().createView(),
                clearValue: { r: 0.3, g: 0.5, b: 0.7, a: 1.0 }, // Sky blue background
                loadOp: 'clear',
                storeOp: 'store'
            }],
            depthStencilAttachment: {
                view: this.depthTexture!.createView(),
                depthClearValue: 1.0,
                depthLoadOp: 'clear',
                depthStoreOp: 'store'
            }
        });

        // Draw terrain
        const terrainBindGroup = this.device.createBindGroup({
            layout: this.terrainBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.terrainUniformsBuffer } }
            ]
        });

        renderPass.setPipeline(this.terrainPipeline);
        renderPass.setBindGroup(0, this.cameraBindGroup);
        renderPass.setBindGroup(1, terrainBindGroup);
        renderPass.setBindGroup(2, this.lightBindGroup);
        renderPass.setVertexBuffer(0, this.terrainVertexBuffer);
        renderPass.setIndexBuffer(this.terrainIndexBuffer, 'uint16');
        renderPass.drawIndexed(6 * 20 * 20); // Ground plane has 20x20 segments

        // Draw player (use loaded mesh if set, otherwise default cube)
        if (this.playerMeshName) {
            // Draw player using loaded external mesh
            this.drawExternalMesh(
                renderPass,
                this.playerMeshName,
                'player',
                [playerPos.x, playerPos.y, playerPos.z],
                [1, 1, 1, 1], // White color
                this.playerScale,
                this.playerRotation
            );
        } else {
            // Draw player using default cube
            const playerModel = createTranslationMatrix(playerPos.x, playerPos.y, playerPos.z);
            const playerData = new Float32Array(32);
            playerData.set(playerModel, 0);
            playerData.set([0.2, 0.6, 1.0, 1.0], 16); // Blue color for player
            this.device.queue.writeBuffer(this.playerUniformsBuffer, 0, playerData);

            const playerBindGroup = this.device.createBindGroup({
                layout: this.playerBindGroupLayout,
                entries: [
                    { binding: 0, resource: { buffer: this.playerUniformsBuffer } }
                ]
            });

            renderPass.setPipeline(this.playerPipeline);
            renderPass.setBindGroup(0, this.cameraBindGroup);
            renderPass.setBindGroup(1, playerBindGroup);
            renderPass.setBindGroup(2, this.lightBindGroup);
            renderPass.setVertexBuffer(0, this.playerVertexBuffer);
            renderPass.setIndexBuffer(this.playerIndexBuffer, 'uint16');
            renderPass.drawIndexed(36); // Cube has 36 indices
        }

        // Draw spawned external meshes
        for (const spawned of this.spawnedMeshes) {
            this.drawExternalMesh(
                renderPass,
                spawned.name,
                spawned.spawnId,
                spawned.position,
                spawned.color,
                spawned.scale,
                spawned.rotation
            );
        }

        renderPass.end();

        this.device.queue.submit([commandEncoder.finish()]);
    }

    private updateDepthTexture(width: number, height: number): void {
        if (this.depthTexture &&
            this.depthTexture.width === width &&
            this.depthTexture.height === height) {
            return;
        }

        if (this.depthTexture) {
            this.depthTexture.destroy();
        }

        this.depthTexture = this.device.createTexture({
            size: [width, height],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
    }
}

// Initialize game when DOM is ready
document.addEventListener('DOMContentLoaded', async () => {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    if (!canvas) {
        console.error('Canvas element not found');
        return;
    }
    const game = new Game();
    await game.init(canvas);

    // Set up mesh loader UI
    const meshFileInput = document.getElementById('mesh-file-input') as HTMLInputElement;
    const meshNameInput = document.getElementById('mesh-name-input') as HTMLInputElement;
    const loadMeshBtn = document.getElementById('load-mesh-btn') as HTMLButtonElement;
    const meshStatus = document.getElementById('mesh-status')!;

    loadMeshBtn.addEventListener('click', async () => {
        const file = meshFileInput.files?.[0];
        const name = meshNameInput.value.trim() || 'custom_model';

        if (!file) {
            meshStatus.innerHTML = '<span style="color: #f88;">Please select a file</span>';
            return;
        }

        const extension = file.name.split('.').pop()?.toLowerCase() as 'glb' | 'gltf';
        if (extension !== 'glb' && extension !== 'gltf') {
            meshStatus.innerHTML = '<span style="color: #f88;">Only .glb and .gltf files are supported</span>';
            return;
        }

        meshStatus.innerHTML = '<span style="color: #ff8;">Loading...</span>';
        loadMeshBtn.disabled = true;

        try {
            const data = await file.arrayBuffer();
            await game.loadMeshFromFileData(data, name, extension);
            meshStatus.innerHTML = `<span style="color: #8f8;">Loaded "${name}" successfully!</span>`;
            game.updateMeshListUI();
        } catch (error) {
            meshStatus.innerHTML = `<span style="color: #f88;">Error: ${error instanceof Error ? error.message : 'Unknown error'}</span>`;
        } finally {
            loadMeshBtn.disabled = false;
        }
    });

    // Update mesh list on initial load
    game.updateMeshListUI();

    // Set up light controls
    const ambientSlider = document.getElementById('ambient-slider') as HTMLInputElement;
    const lightSlider = document.getElementById('light-slider') as HTMLInputElement;
    const ambientValue = document.getElementById('ambient-value')!;
    const lightValue = document.getElementById('light-value')!;

    ambientSlider.addEventListener('input', () => {
        ambientValue.textContent = ambientSlider.value;
        game.updateAmbientIntensity(parseFloat(ambientSlider.value));
    });

    lightSlider.addEventListener('input', () => {
        lightValue.textContent = lightSlider.value;
        game.updateLightIntensity(parseFloat(lightSlider.value));
    });
});
