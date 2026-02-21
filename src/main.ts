import { WebGPU } from './core/WebGPU.js';
import { loadShaderSync } from './core/Shader.js';
import { Camera } from './render/Camera.js';
import { mat4 } from 'wgpu-matrix';

// Simple cube shader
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
    output.normal = normalize((mesh.model * vec4<f32>(normal, 0.0)).xyz);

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
 * Simple Game Class - Just displays a rotating cube
 */
class Game {
    private webgpu: WebGPU;
    private camera: Camera;
    private device: GPUDevice;
    private context: GPUCanvasContext;

    private pipeline: GPURenderPipeline;
    private vertexBuffer: GPUBuffer;
    private indexBuffer: GPUBuffer;
    private cameraUniformsBuffer: GPUBuffer;
    private meshUniformsBuffer: GPUBuffer;
    private cameraBindGroup: GPUBindGroup;
    private meshBindGroup: GPUBindGroup;

    private cameraBindGroupLayout: GPUBindGroupLayout;
    private meshBindGroupLayout: GPUBindGroupLayout;

    private rotation: number = 0;

    constructor() {
        this.webgpu = new WebGPU();
        this.camera = new Camera();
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

        // Load shader
        const shader = loadShaderSync(this.device, cubeShaderSource);

        // Create cube geometry
        const cubeVertices = new Float32Array([
            // Front face
            -1, -1,  1,   0,  0,  1,
             1, -1,  1,   0,  0,  1,
             1,  1,  1,   0,  0,  1,
            -1,  1,  1,   0,  0,  1,
            // Back face
            -1, -1, -1,   0,  0, -1,
            -1,  1, -1,   0,  0, -1,
             1,  1, -1,   0,  0, -1,
             1, -1, -1,   0,  0, -1,
            // Top face
            -1,  1, -1,   0,  1,  0,
            -1,  1,  1,   0,  1,  0,
             1,  1,  1,   0,  1,  0,
             1,  1, -1,   0,  1,  0,
            // Bottom face
            -1, -1, -1,   0, -1,  0,
             1, -1, -1,   0, -1,  0,
             1, -1,  1,   0, -1,  0,
            -1, -1,  1,   0, -1,  0,
            // Right face
             1, -1, -1,   1,  0,  0,
             1,  1, -1,   1,  0,  0,
             1,  1,  1,   1,  0,  0,
             1, -1,  1,   1,  0,  0,
            // Left face
            -1, -1, -1,  -1,  0,  0,
            -1, -1,  1,  -1,  0,  0,
            -1,  1,  1,  -1,  0,  0,
            -1,  1, -1,  -1,  0,  0,
        ]);

        const cubeIndices = new Uint16Array([
            0,  1,  2,   0,  2,  3,   // front
            4,  5,  6,   4,  6,  7,   // back
            8,  9,  10,   8,  10, 11,  // top
            12, 13, 14,  12, 14, 15,  // bottom
            16, 17, 18,  16, 18, 19,  // right
            20, 21, 22,  20, 22, 23,  // left
        ]);

        this.vertexBuffer = this.device.createBuffer({
            size: cubeVertices.byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.vertexBuffer, 0, cubeVertices);

        this.indexBuffer = this.device.createBuffer({
            size: cubeIndices.byteLength,
            usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
        });
        this.device.queue.writeBuffer(this.indexBuffer, 0, cubeIndices);

        // Create bind group layouts
        this.cameraBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        this.meshBindGroupLayout = this.device.createBindGroupLayout({
            entries: [
                { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }
            ]
        });

        // Create pipeline
        const pipelineLayout = this.device.createPipelineLayout({
            bindGroupLayouts: [this.cameraBindGroupLayout, this.meshBindGroupLayout]
        });

        this.pipeline = this.device.createRenderPipeline({
            layout: pipelineLayout,
            vertex: {
                module: shader.getModule(),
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
                module: shader.getModule(),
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

        // Create uniform buffers
        this.cameraUniformsBuffer = this.device.createBuffer({
            size: 144, // 64 for view + 64 for projection + 16 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        this.meshUniformsBuffer = this.device.createBuffer({
            size: 128, // 64 for model + 16 for color + 48 padding
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        // Create camera bind group
        this.cameraBindGroup = this.device.createBindGroup({
            layout: this.cameraBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.cameraUniformsBuffer } }
            ]
        });

        // Create mesh bind group
        this.meshBindGroup = this.device.createBindGroup({
            layout: this.meshBindGroupLayout,
            entries: [
                { binding: 0, resource: { buffer: this.meshUniformsBuffer } }
            ]
        });

        // Set camera position
        this.camera.setPosition(0, 2, 5);
        this.camera.setTarget(0, 0, 0);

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
        this.rotation += 0.01;
    }

    private render(): void {
        const canvas = this.webgpu.getCanvas()!;
        this.webgpu.resize();

        // Update camera uniforms
        const aspect = canvas.width / canvas.height;
        const viewMatrix = this.camera.getViewMatrix();
        const projectionMatrix = this.camera.getProjectionMatrix(aspect);

        const cameraData = new Float32Array(36);
        cameraData.set(viewMatrix, 0);
        cameraData.set(projectionMatrix, 16);
        this.device.queue.writeBuffer(this.cameraUniformsBuffer, 0, cameraData);

        // Update mesh uniforms (rotation)
        const rotationX = mat4.rotationX(this.rotation * 0.5);
        const rotationY = mat4.rotationY(this.rotation);
        const modelMatrix = mat4.multiply(rotationY, rotationX);

        const meshData = new Float32Array(32);
        meshData.set(modelMatrix, 0);
        meshData.set([0.8, 0.3, 0.2, 1.0], 16); // Orange color
        this.device.queue.writeBuffer(this.meshUniformsBuffer, 0, meshData);

        // Create depth texture
        const depthTexture = this.device.createTexture({
            size: [canvas.width, canvas.height],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });

        const commandEncoder = this.device.createCommandEncoder();

        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: this.context.getCurrentTexture().createView(),
                clearValue: { r: 0.1, g: 0.1, b: 0.15, a: 1.0 },
                loadOp: 'clear',
                storeOp: 'store'
            }],
            depthStencilAttachment: {
                view: depthTexture.createView(),
                depthClearValue: 1.0,
                depthLoadOp: 'clear',
                depthStoreOp: 'store'
            }
        });

        renderPass.setPipeline(this.pipeline);
        renderPass.setBindGroup(0, this.cameraBindGroup);
        renderPass.setBindGroup(1, this.meshBindGroup);
        renderPass.setVertexBuffer(0, this.vertexBuffer);
        renderPass.setIndexBuffer(this.indexBuffer, 'uint16');
        renderPass.drawIndexed(36);

        renderPass.end();

        this.device.queue.submit([commandEncoder.finish()]);
        depthTexture.destroy();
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
