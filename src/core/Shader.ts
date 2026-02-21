/**
 * Shader module loader
 */
export class Shader {
    private module: GPUShaderModule;
    private code: string;

    constructor(device: GPUDevice, code: string) {
        this.code = code;
        this.module = device.createShaderModule({ code });
    }

    getModule(): GPUShaderModule {
        return this.module;
    }
}

/**
 * Load WGSL shader from string or file
 */
export async function loadShader(device: GPUDevice, source: string): Promise<Shader> {
    return new Shader(device, source);
}

export function loadShaderSync(device: GPUDevice, source: string): Shader {
    return new Shader(device, source);
}
