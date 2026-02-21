import { mat4 } from 'wgpu-matrix';

/**
 * Mesh data for rendering
 */
export interface MeshData {
    vertices: Float32Array;
    indices: Uint16Array;
    vertexCount: number;
    indexCount: number;
}

// Re-export for convenience
export type { MeshData };

/**
 * Generate a quad (billboard sprite)
 */
export function createQuad(width: number, height: number): MeshData {
    const vertices = new Float32Array([
        // position (x, y, z), normal (nx, ny, nz), uv (u, v)
        -width / 2, -height / 2, 0,  0, 0, 1,  0, 1,  // bottom left
         width / 2, -height / 2, 0,  0, 0, 1,  1, 1,  // bottom right
         width / 2,  height / 2, 0,  0, 0, 1,  1, 0,  // top right
        -width / 2,  height / 2, 0,  0, 0, 1,  0, 0,  // top left
    ]);

    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

    return {
        vertices,
        indices,
        vertexCount: 4,
        indexCount: 6
    };
}

/**
 * Generate a ground plane
 */
export function createGroundPlane(size: number, segments: number): MeshData {
    const vertices: number[] = [];
    const indices: number[] = [];
    const halfSize = size / 2;
    const step = size / segments;

    // Generate vertices
    for (let z = 0; z <= segments; z++) {
        for (let x = 0; x <= segments; x++) {
            const posX = x * step - halfSize;
            const posZ = z * step - halfSize;

            // Position
            vertices.push(posX, 0, posZ);

            // Normal (up)
            vertices.push(0, 1, 0);

            // Color (grass green with variation)
            const variation = Math.random() * 0.1;
            vertices.push(0.3 + variation, 0.6 + variation, 0.2 + variation);
        }
    }

    // Generate indices
    for (let z = 0; z < segments; z++) {
        for (let x = 0; x < segments; x++) {
            const topLeft = z * (segments + 1) + x;
            const topRight = topLeft + 1;
            const bottomLeft = (z + 1) * (segments + 1) + x;
            const bottomRight = bottomLeft + 1;

            // First triangle
            indices.push(topLeft, bottomLeft, topRight);

            // Second triangle
            indices.push(topRight, bottomLeft, bottomRight);
        }
    }

    return {
        vertices: new Float32Array(vertices),
        indices: new Uint16Array(indices),
        vertexCount: (segments + 1) * (segments + 1),
        indexCount: segments * segments * 6
    };
}

/**
 * Generate a simple cube
 */
export function createCube(size: number = 1): MeshData {
    const h = size / 2;

    const vertices = new Float32Array([
        // Front face
        -h, -h,  h,  0, 0, 1,   h, -h,  h,  0, 0, 1,   h,  h,  h,  0, 0, 1,
        -h,  h,  h,  0, 0, 1,
        // Back face
         h, -h, -h,  0, 0, -1,  -h, -h, -h,  0, 0, -1,  -h,  h, -h,  0, 0, -1,
         h,  h, -h,  0, 0, -1,
        // Top face
        -h,  h,  h,  0, 1, 0,   h,  h,  h,  0, 1, 0,   h,  h, -h,  0, 1, 0,
        -h,  h, -h,  0, 1, 0,
        // Bottom face
        -h, -h, -h,  0, -1, 0,   h, -h, -h,  0, -1, 0,   h, -h,  h,  0, -1, 0,
        -h, -h,  h,  0, -1, 0,
        // Right face
         h, -h,  h,  1, 0, 0,   h, -h, -h,  1, 0, 0,   h,  h, -h,  1, 0, 0,
         h,  h,  h,  1, 0, 0,
        // Left face
        -h, -h, -h,  -1, 0, 0,  -h, -h,  h,  -1, 0, 0,  -h,  h,  h,  -1, 0, 0,
        -h,  h, -h,  -1, 0, 0,
    ]);

    const indices = new Uint16Array([
        0, 1, 2,  0, 2, 3,   // Front
        4, 5, 6,  4, 6, 7,   // Back
        8, 9, 10, 8, 10, 11, // Top
        12, 13, 14, 12, 14, 15, // Bottom
        16, 17, 18, 16, 18, 19, // Right
        20, 21, 22, 20, 22, 23  // Left
    ]);

    return {
        vertices,
        indices,
        vertexCount: 24,
        indexCount: 36
    };
}

/**
 * Create translation matrix
 */
export function createTranslationMatrix(x: number, y: number, z: number): Float32Array {
    return mat4.translation([x, y, z]);
}

/**
 * Create scale matrix
 */
export function createScaleMatrix(x: number, y: number, z: number): Float32Array {
    return mat4.scaling([x, y, z]);
}

/**
 * Create rotation matrix around Y axis
 */
export function createRotationYMatrix(angle: number): Float32Array {
    return mat4.rotationY(angle);
}
