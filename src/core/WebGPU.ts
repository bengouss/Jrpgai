/**
 * WebGPU initialization and core context management
 */
export class WebGPU {
    adapter: GPUAdapter | null = null;
    device: GPUDevice | null = null;
    context: GPUCanvasContext | null = null;
    presentationFormat: GPUTextureFormat;
    private canvas: HTMLCanvasElement | null = null;

    constructor() {
        this.presentationFormat = 'bgra8unorm';
    }

    async initialize(canvas: HTMLCanvasElement): Promise<void> {
        this.canvas = canvas;

        // Check browser support
        if (!navigator.gpu) {
            throw new Error("WebGPU not supported");
        }

        // Request adapter with browser-specific configs
        this.adapter = await navigator.gpu.requestAdapter({
            powerPreference: "high-performance"
        });

        if (!this.adapter) {
            throw new Error("No appropriate GPU adapter found");
        }

        // Request device
        this.device = await this.adapter.requestDevice({});

        if (!this.device) {
            throw new Error("Failed to create GPU device");
        }

        // Get canvas context
        this.context = canvas.getContext("webgpu");
        if (!this.context) {
            throw new Error("Failed to get WebGPU context");
        }

        // Configure context
        this.presentationFormat = navigator.gpu.getPreferredCanvasFormat();
        this.context.configure({
            device: this.device,
            format: this.presentationFormat,
            alphaMode: "premultiplied"
        });
    }

    getCanvas(): HTMLCanvasElement | null {
        return this.canvas;
    }

    resize(): void {
        if (this.canvas) {
            const dpr = Math.min(window.devicePixelRatio, 2);
            const width = this.canvas.clientWidth * dpr;
            const height = this.canvas.clientHeight * dpr;
            if (this.canvas.width !== width || this.canvas.height !== height) {
                this.canvas.width = width;
                this.canvas.height = height;
            }
        }
    }

    createBuffer(size: number, usage: GPUBufferUsageFlags): GPUBuffer {
        if (!this.device) throw new Error("Device not initialized");
        return this.device.createBuffer({
            size,
            usage,
            mappedAtCreation: false
        });
    }

    createTexture(descriptor: GPUTextureDescriptor): GPUTexture {
        if (!this.device) throw new Error("Device not initialized");
        return this.device.createTexture(descriptor);
    }

    async loadTexture(imageUrl: string): Promise<GPUTexture> {
        if (!this.device) throw new Error("Device not initialized");

        const response = await fetch(imageUrl);
        const blob = await response.blob();
        const imageBitmap = await createImageBitmap(blob);

        const texture = this.createTexture({
            size: [imageBitmap.width, imageBitmap.height, 1],
            format: 'rgba8unorm',
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
        });

        this.device.queue.copyExternalImageToTexture(
            { source: imageBitmap },
            { texture },
            [imageBitmap.width, imageBitmap.height]
        );

        return texture;
    }

    createSampler(descriptor?: GPUSamplerDescriptor): GPUSampler {
        if (!this.device) throw new Error("Device not initialized");
        return this.device.createSampler({
            magFilter: 'linear',
            minFilter: 'linear',
            ...descriptor
        });
    }
}
