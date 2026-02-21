import { mat4 } from 'wgpu-matrix';
import type { WebGPU } from '../core/WebGPU.js';
import { Shader } from '../core/Shader.js';

/**
 * Camera uniforms structure matching WGSL shader
 */
export interface CameraUniforms {
    view: Float32Array;
    projection: Float32Array;
    viewPos: Float32Array;
}

/**
 * Sprite uniforms structure matching WGSL shader
 */
export interface SpriteUniforms {
    worldMatrix: Float32Array;
    uvOffset: Float32Array;
    uvSize: Float32Array;
}

/**
 * Mesh uniforms for 3D objects
 */
export interface MeshUniforms {
    model: Float32Array;
    color: Float32Array;
}

/**
 * Terrain uniforms
 */
export interface TerrainUniforms {
    model: Float32Array;
    time: number;
}

/**
 * Base pipeline class for WebGPU render pipelines
 */
export class Pipeline {
    protected webgpu: WebGPU;
    protected pipeline: GPURenderPipeline;
    protected device: GPUDevice;

    constructor(webgpu: WebGPU, pipeline: GPURenderPipeline) {
        this.webgpu = webgpu;
        this.pipeline = pipeline;
        this.device = webgpu.device as GPUDevice;
    }

    getPipeline(): GPURenderPipeline {
        return this.pipeline;
    }

    createCameraUniformsBuffer(): GPUBuffer {
        const size = 144; // 64 (view) + 64 (projection) + 12 (viewPos) + 4 (padding)
        return this.webgpu.createBuffer(size, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    }

    updateCameraUniforms(buffer: GPUBuffer, camera: CameraUniforms): void {
        const data = new Float32Array(36); // 16*2 for matrices + 3 for position + 1 padding
        data.set(camera.view, 0);
        data.set(camera.projection, 16);
        data.set(camera.viewPos, 32);
        this.device.queue.writeBuffer(buffer, 0, data);
    }

    createSpriteUniformsBuffer(): GPUBuffer {
        const size = 128; // 64 (worldMatrix) + 8 (uvOffset) + 8 (uvSize) + 48 padding
        return this.webgpu.createBuffer(size, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    }

    updateSpriteUniforms(buffer: GPUBuffer, uniforms: SpriteUniforms): void {
        const data = new Float32Array(32);
        data.set(uniforms.worldMatrix, 0);
        data.set(uniforms.uvOffset, 16);
        data.set(uniforms.uvSize, 18);
        this.device.queue.writeBuffer(buffer, 0, data);
    }

    createMeshUniformsBuffer(): GPUBuffer {
        const size = 128; // 64 (model) + 16 (color) + 48 padding
        return this.webgpu.createBuffer(size, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    }

    updateMeshUniforms(buffer: GPUBuffer, uniforms: MeshUniforms): void {
        const data = new Float32Array(32);
        data.set(uniforms.model, 0);
        data.set(uniforms.color, 16);
        this.device.queue.writeBuffer(buffer, 0, data);
    }

    createTerrainUniformsBuffer(): GPUBuffer {
        const size = 128; // 64 (model) + 4 (time) + 60 padding
        return this.webgpu.createBuffer(size, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    }

    updateTerrainUniforms(buffer: GPUBuffer, uniforms: TerrainUniforms): void {
        const data = new Float32Array(32);
        data.set(uniforms.model, 0);
        data[16] = uniforms.time;
        this.device.queue.writeBuffer(buffer, 0, data);
    }

    createBindGroup(layout: GPUBindGroupLayout, entries: GPUBindGroupEntry[]): GPUBindGroup {
        return this.device.createBindGroup({ layout, entries });
    }
}

/**
 * Create sprite pipeline
 */
export async function createSpritePipeline(
    webgpu: WebGPU,
    shader: Shader
): Promise<Pipeline> {
    const device = webgpu.device as GPUDevice;

    // Bind group 0: Camera uniforms
    const cameraBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        ]
    });

    // Bind group 1: Sprite uniforms, texture, sampler
    const spriteBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
            { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
            { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
        ]
    });

    const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [cameraBindGroupLayout, spriteBindGroupLayout]
    });

    const pipeline = device.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
            module: shader.getModule(),
            entryPoint: 'vertexMain',
            buffers: [
                {
                    arrayStride: 20, // 3*4 (position) + 2*4 (uv)
                    attributes: [
                        { shaderLocation: 0, offset: 0, format: 'float32x3' },
                        { shaderLocation: 1, offset: 12, format: 'float32x2' }
                    ]
                }
            ]
        },
        fragment: {
            module: shader.getModule(),
            entryPoint: 'fragmentMain',
            targets: [{ format: webgpu.presentationFormat }]
        },
        primitive: {
            topology: 'triangle-list',
            cullMode: 'none'
        },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: 'less',
            format: 'depth24plus'
        }
    });

    return new Pipeline(webgpu, pipeline);
}

/**
 * Create terrain pipeline
 */
export async function createTerrainPipeline(
    webgpu: WebGPU,
    shader: Shader
): Promise<Pipeline> {
    const device = webgpu.device as GPUDevice;

    // Bind group 0: Camera uniforms
    const cameraBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        ]
    });

    // Bind group 1: Terrain uniforms
    const terrainBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        ]
    });

    const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [cameraBindGroupLayout, terrainBindGroupLayout]
    });

    const pipeline = device.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
            module: shader.getModule(),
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
            module: shader.getModule(),
            entryPoint: 'fragmentMain',
            targets: [{ format: webgpu.presentationFormat }]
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

    return new Pipeline(webgpu, pipeline);
}

/**
 * Create combat pipeline
 */
export async function createCombatPipeline(
    webgpu: WebGPU,
    shader: Shader
): Promise<Pipeline> {
    const device = webgpu.device as GPUDevice;

    // Bind group 0: Camera uniforms
    const cameraBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        ]
    });

    // Bind group 1: Mesh uniforms
    const meshBindGroupLayout = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        ]
    });

    const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [cameraBindGroupLayout, meshBindGroupLayout]
    });

    const pipeline = device.createRenderPipeline({
        layout: pipelineLayout,
        vertex: {
            module: shader.getModule(),
            entryPoint: 'vertexMain',
            buffers: [
                {
                    arrayStride: 24, // 3*4 (position) + 3*4 (normal)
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
            targets: [{ format: webgpu.presentationFormat }]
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

    return new Pipeline(webgpu, pipeline);
}
