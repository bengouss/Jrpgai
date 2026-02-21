import { WebGPU } from './core/WebGPU.js';
import { loadShaderSync } from './core/Shader.js';
import { Camera } from './render/Camera.js';
import { InputManager } from './input/InputManager.js';
import { Player } from './player/Player.js';
import { createGroundPlane, createCube, createTranslationMatrix } from './geometry/MeshGenerator.js';
import { mat4 } from 'wgpu-matrix';

// Terrain shader for 3D ground plane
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

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> terrain: TerrainUniforms;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) normal: vec3<f32>,
    @location(1) color: vec3<f32>,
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
    output.color = color;

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let lightDir = normalize(vec3<f32>(0.5, 1.0, 0.3));
    let ambient = 0.4;
    let diffuse = max(dot(normalize(input.normal), lightDir), 0.0) * 0.6;
    let lighting = ambient + diffuse;
    return vec4<f32>(input.color * lighting, 1.0);
}
`;

// Simple cube shader for player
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

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) normal: vec3<f32>,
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

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let lightDir = normalize(vec3<f32>(0.5, 1.0, 0.5));
    let ambient = 0.3;
    let diffuse = max(dot(normalize(input.normal), lightDir), 0.0) * 0.7;
    return mesh.color * (ambient + diffuse);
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

    private depthTexture: GPUTexture | null = null;

    constructor() {
        this.webgpu = new WebGPU();
        this.camera = new Camera();
        this.input = new InputManager();
        this.player = new Player(0, 0.5, 0); // Player starts at origin, slightly elevated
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

        // Create terrain pipeline
        this.terrainBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        const terrainPipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.cameraBindGroupLayout, this.terrainBindGroupLayout]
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
                cullMode: 'back'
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
            bindGroupLayouts: [this.cameraBindGroupLayout, this.playerBindGroupLayout]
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
                cullMode: 'back'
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

        // Update player uniforms
        const playerPos = this.player.getPosition();
        const playerModel = createTranslationMatrix(playerPos.x, playerPos.y, playerPos.z);
        const playerData = new Float32Array(32);
        playerData.set(playerModel, 0);
        playerData.set([0.2, 0.6, 1.0, 1.0], 16); // Blue color for player
        this.device.queue.writeBuffer(this.playerUniformsBuffer, 0, playerData);

        const commandEncoder = this.device.createCommandEncoder();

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
        renderPass.setVertexBuffer(0, this.terrainVertexBuffer);
        renderPass.setIndexBuffer(this.terrainIndexBuffer, 'uint16');
        renderPass.drawIndexed(6 * 20 * 20); // Ground plane has 20x20 segments

        // Draw player
        const playerBindGroup = this.device.createBindGroup({
            layout: this.playerBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.playerUniformsBuffer } }
            ]
        });

        renderPass.setPipeline(this.playerPipeline);
        renderPass.setBindGroup(0, this.cameraBindGroup);
        renderPass.setBindGroup(1, playerBindGroup);
        renderPass.setVertexBuffer(0, this.playerVertexBuffer);
        renderPass.setIndexBuffer(this.playerIndexBuffer, 'uint16');
        renderPass.drawIndexed(36); // Cube has 36 indices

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
});
