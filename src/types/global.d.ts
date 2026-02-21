/// <reference types="@webgpu/types" />

// Extend Navigator interface
interface Navigator {
    gpu: GPU;
}

// Matrix imports
import * as mat4 from 'wgpu-matrix';
import * as vec3 from 'wgpu-matrix';

declare global {
    // Export matrix functions as global for ease of use
    const mat4: typeof mat4;
    const vec3: typeof vec3;
}
