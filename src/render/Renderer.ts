import type { WebGPU } from '../core/WebGPU.js';
import type { Camera } from './Camera.js';
import type { Pipeline } from './Pipeline.js';

/**
 * Main renderer class handling to render loop and draw calls
 */
export class Renderer {
    private webgpu: WebGPU;
    private camera: Camera;
    private device: GPUDevice;
    private context: GPUCanvasContext;
    private depthTexture: GPUTexture | null = null;
    private depthTextureView: GPUTextureView | null = null;

    // Pipelines
    private spritePipeline: Pipeline | null = null;
    private terrainPipeline: Pipeline | null = null;
    private combatPipeline: Pipeline | null = null;

    // Bind groups for sprite pipeline (4 entries: camera, uniforms, texture, sampler)
    private spriteCameraBindGroup: GPUBindGroup | null = null;
    private cameraUniformsBuffer: GPUBuffer | null = null;
    private sampler: GPUSampler | null = null;

    // Bind groups for terrain pipeline (2 entries: camera, uniforms)
    private terrainCameraBindGroup: GPUBindGroup | null = null;
    private terrainUniformsBuffer: GPUBuffer | null = null;

    // Bind groups for combat pipeline (2 entries: camera, uniforms)
    private combatCameraBindGroup: GPUBindGroup | null = null;
    private combatUniformsBuffer: GPUBuffer | null = null;

    // Draw data storage
    private drawCommands: DrawCommand[] = [];

    constructor(webgpu: WebGPU, camera: Camera) {
        this.webgpu = webgpu;
        this.camera = camera;
        this.device = webgpu.device as GPUDevice;
        this.context = webgpu.context as GPUCanvasContext;
    }

    setSpritePipeline(pipeline: Pipeline): void {
        this.spritePipeline = pipeline;
    }

    setTerrainPipeline(pipeline: Pipeline): void {
        this.terrainPipeline = pipeline;
    }

    setCombatPipeline(pipeline: Pipeline): void {
        this.combatPipeline = pipeline;
    }

    setSpriteBindGroups(cameraBindGroup: GPUBindGroup, cameraBuffer: GPUBuffer, sampler: GPUSampler): void {
        this.spriteCameraBindGroup = cameraBindGroup;
        this.cameraUniformsBuffer = cameraBuffer;
        this.sampler = sampler;
    }

    setTerrainBindGroups(cameraBindGroup: GPUBindGroup, cameraBuffer: GPUBuffer): void {
        this.terrainCameraBindGroup = cameraBindGroup;
        this.cameraUniformsBuffer = cameraBuffer;
    }

    setCombatBindGroups(cameraBindGroup: GPUBindGroup, cameraBuffer: GPUBuffer): void {
        this.combatCameraBindGroup = cameraBindGroup;
        this.cameraUniformsBuffer = cameraBuffer;
    }

    getCameraUniformsBuffer(): GPUBuffer | null {
        return this.cameraUniformsBuffer;
    }

    getSampler(): GPUSampler | null {
        return this.sampler;
    }

    beginFrame(commandEncoder: GPUCommandEncoder): void {
        this.drawCommands = [];
    }

    addDrawCommand(command: DrawCommand): void {
        this.drawCommands.push(command);
    }

    render(): void {
        const canvas = this.webgpu.getCanvas();
        if (!canvas) return;

        this.webgpu.resize();

        // Update depth texture
        this.updateDepthTexture(canvas.width, canvas.height);

        const commandEncoder = this.device.createCommandEncoder();

        // Update camera uniforms
        const aspect = canvas.width / canvas.height;
        const viewMatrix = this.camera.getViewMatrix();
        const projectionMatrix = this.camera.getProjectionMatrix(aspect);

        if (this.cameraUniformsBuffer) {
            const data = new Float32Array(36);
            data.set(viewMatrix, 0);
            data.set(projectionMatrix, 16);
            data.set(this.camera.getViewPosition(), 32);
            this.device.queue.writeBuffer(this.cameraUniformsBuffer, 0, data);
        }

        // Create render pass
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [{
                view: this.context.getCurrentTexture().createView(),
                clearValue: { r: 0.1, g: 0.1, b: 0.2, a: 1.0 },
                loadOp: 'clear',
                storeOp: 'store'
            }],
            depthStencilAttachment: {
                view: this.depthTextureView!,
                depthClearValue: 1.0,
                depthLoadOp: 'clear',
                depthStoreOp: 'store'
            }
        });

        // Execute all draw commands
        for (const command of this.drawCommands) {
            this.executeDrawCommand(renderPass, command);
        }

        renderPass.end();
        this.device.queue.submit([commandEncoder.finish()]);
    }

    private executeDrawCommand(renderPass: GPURenderPassEncoder, command: DrawCommand): void {
        let pipeline: Pipeline | null = null;
        let cameraBindGroup: GPUBindGroup | null = null;

        switch (command.type) {
            case 'terrain':
                pipeline = this.terrainPipeline;
                cameraBindGroup = this.terrainCameraBindGroup;
                break;
            case 'combat':
                pipeline = this.combatPipeline;
                cameraBindGroup = this.combatCameraBindGroup;
                break;
            case 'sprite':
                pipeline = this.spritePipeline;
                cameraBindGroup = this.spriteCameraBindGroup;
                break;
        }

        if (!pipeline || !cameraBindGroup) return;

        renderPass.setPipeline(pipeline.getPipeline());
        renderPass.setBindGroup(0, cameraBindGroup);

        if (command.meshBindGroup) {
            renderPass.setBindGroup(1, command.meshBindGroup);
        }

        if (command.indexBuffer) {
            renderPass.setIndexBuffer(command.indexBuffer, 'uint16');
            renderPass.drawIndexed(command.indexCount);
        } else {
            renderPass.draw(command.vertexCount!);
        }
    }

    private updateDepthTexture(width: number, height: number): void {
        if (this.depthTexture &&
            this.depthTexture.width === width &&
            this.depthTexture.height === height) {
            this.depthTextureView = this.depthTexture.createView();
            return;
        }

        if (this.depthTexture) {
            this.depthTexture.destroy();
        }

        this.depthTexture = this.device.createTexture({
            size: [width, height, 1],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT
        });

        this.depthTextureView = this.depthTexture.createView();
    }
}

export interface DrawCommand {
    type: 'sprite' | 'terrain' | 'combat';
    vertexCount?: number;
    indexCount?: number;
    indexBuffer?: GPUBuffer;
    meshBindGroup?: GPUBindGroup;
}
