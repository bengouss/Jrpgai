import { MeshData } from '../geometry/MeshGenerator.js';

/**
 * GLTF file format interfaces
 */
interface GLTF {
    asset?: { version: string };
    buffers?: GLTFBuffer[];
    bufferViews?: GLTFBufferView[];
    accessors?: GLTFAccessor[];
    meshPrimitives?: GLTFMeshPrimitive[];
    meshes?: GLTFMesh[];
    nodes?: GLTFNode[];
    scenes?: GLTFScene[];
    scene?: number;
}

interface GLTFBuffer {
    uri?: string;
    byteLength: number;
}

interface GLTFBufferView {
    buffer: number;
    byteOffset: number;
    byteLength: number;
    byteStride?: number;
    target?: number;
}

interface GLTFAccessor {
    bufferView: number;
    byteOffset: number;
    componentType: number;
    count: number;
    type: string;
    min?: number[];
    max?: number[];
}

interface GLTFMeshPrimitive {
    attributes: {
        POSITION?: number;
        NORMAL?: number;
        TEXCOORD_0?: number;
    };
    indices?: number;
}

interface GLTFMesh {
    primitives: GLTFMeshPrimitive[];
}

interface GLTFNode {
    mesh?: number;
    translation?: number[];
    rotation?: number[];
    scale?: number[];
}

interface GLTFScene {
    nodes?: number[];
}

/**
 * Component type sizes in bytes
 */
const COMPONENT_TYPE_SIZES: { [key: number]: number } = {
    5120: 1,  // BYTE
    5121: 1,  // UNSIGNED_BYTE
    5122: 2,  // SHORT
    5123: 2,  // UNSIGNED_SHORT
    5125: 4,  // UNSIGNED_INT
    5126: 4,  // FLOAT
};

/**
 * Number of components per type
 */
const TYPE_COMPONENTS: { [key: string]: number } = {
    'SCALAR': 1,
    'VEC2': 2,
    'VEC3': 3,
    'VEC4': 4,
    'MAT2': 4,
    'MAT3': 9,
    'MAT4': 16,
};

/**
 * Load a GLTF file from URL
 */
export async function loadGLTF(url: string): Promise<MeshData[]> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load GLTF: ${response.statusText}`);
    }

    const gltf: GLTF = await response.json();

    // Load buffers
    const buffers: ArrayBuffer[] = [];
    if (gltf.buffers) {
        for (const buffer of gltf.buffers) {
            if (buffer.uri) {
                // Resolve relative URL
                const bufferUrl = new URL(buffer.uri, url).href;
                const bufferResponse = await fetch(bufferUrl);
                buffers.push(await bufferResponse.arrayBuffer());
            } else if (gltf.asset?.version === '2.0' && buffers.length === 0) {
                // GLB format will be handled separately
                throw new Error('GLB format not supported yet, use GLTF with external buffer');
            }
        }
    }

    // Load meshes
    const meshes: MeshData[] = [];

    if (gltf.meshes) {
        for (const mesh of gltf.meshes) {
            for (const primitive of mesh.primitives) {
                const meshData = parseGLTFPrimitive(primitive, gltf, buffers);
                if (meshData) {
                    meshes.push(meshData);
                }
            }
        }
    }

    return meshes;
}

/**
 * Load a GLB (binary GLTF) file from URL
 */
export async function loadGLB(url: string): Promise<MeshData[]> {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load GLB: ${response.statusText}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return parseGLB(arrayBuffer);
}

/**
 * Parse GLB binary format
 */
export function parseGLB(arrayBuffer: ArrayBuffer): MeshData[] {
    const view = new DataView(arrayBuffer);

    // Read header
    const magic = view.getUint32(0, true);
    if (magic !== 0x46546C67) { // 'glTF'
        throw new Error('Invalid GLB file: wrong magic number');
    }

    const version = view.getUint32(4, true);
    if (version !== 2) {
        throw new Error(`Unsupported GLB version: ${version}`);
    }

    const length = view.getUint32(8, true);

    let offset = 12; // Skip header
    let jsonChunk: { [key: string]: any } | null = null;
    let binaryChunk: ArrayBuffer | null = null;

    // Read chunks
    while (offset < length) {
        const chunkLength = view.getUint32(offset, true);
        const chunkType = view.getUint32(offset + 4, true);

        const chunkData = arrayBuffer.slice(offset + 8, offset + 8 + chunkLength);

        if (chunkType === 0x4E4F534A) { // JSON
            const decoder = new TextDecoder();
            jsonChunk = JSON.parse(decoder.decode(chunkData));
        } else if (chunkType === 0x004E4942) { // BIN
            binaryChunk = chunkData;
        }

        offset += 8 + chunkLength;
    }

    if (!jsonChunk) {
        throw new Error('No JSON chunk found in GLB file');
    }

    const gltf: GLTF = jsonChunk;
    const buffers: ArrayBuffer[] = [binaryChunk || new ArrayBuffer(0)];

    // Load meshes
    const meshes: MeshData[] = [];

    if (gltf.meshes) {
        for (const mesh of gltf.meshes) {
            for (const primitive of mesh.primitives) {
                const meshData = parseGLTFPrimitive(primitive, gltf, buffers);
                if (meshData) {
                    meshes.push(meshData);
                }
            }
        }
    }

    return meshes;
}

/**
 * Parse a GLTF primitive into MeshData
 */
function parseGLTFPrimitive(
    primitive: GLTFMeshPrimitive,
    gltf: GLTF,
    buffers: ArrayBuffer[]
): MeshData | null {
    const positionAccessor = gltf.accessors?.[primitive.attributes.POSITION || -1];
    const normalAccessor = gltf.accessors?.[primitive.attributes.NORMAL || -1];

    if (!positionAccessor) {
        console.warn('Primitive has no position attribute');
        return null;
    }

    // Read position data
    const positions = readAccessor(positionAccessor, gltf, buffers);

    // Read normal data
    let normals: Float32Array;
    if (normalAccessor) {
        normals = readAccessor(normalAccessor, gltf, buffers);
    } else {
        // Generate flat normals
        normals = computeFlatNormals(positions, primitive.indices);
    }

    // Read indices
    let indices: Uint16Array | Uint32Array;
    if (primitive.indices !== undefined) {
        const indexAccessor = gltf.accessors?.[primitive.indices];
        if (indexAccessor) {
            indices = readAccessor(indexAccessor, gltf, buffers) as Uint16Array | Uint32Array;
        } else {
            indices = generateIndices(positions.length / 3);
        }
    } else {
        indices = generateIndices(positions.length / 3);
    }

    // Build vertex buffer (position + normal + color)
    const vertices = new Float32Array((positions.length / 3) * 9); // 3 pos + 3 normal + 3 color

    for (let i = 0; i < positions.length / 3; i++) {
        const vOffset = i * 9;

        // Position
        vertices[vOffset] = positions[i * 3];
        vertices[vOffset + 1] = positions[i * 3 + 1];
        vertices[vOffset + 2] = positions[i * 3 + 2];

        // Normal
        vertices[vOffset + 3] = normals[i * 3];
        vertices[vOffset + 4] = normals[i * 3 + 1];
        vertices[vOffset + 5] = normals[i * 3 + 2];

        // Color (white by default)
        vertices[vOffset + 6] = 1.0;
        vertices[vOffset + 7] = 1.0;
        vertices[vOffset + 8] = 1.0;
    }

    return {
        vertices,
        indices: indices instanceof Uint16Array ? indices : new Uint16Array(indices),
        vertexCount: positions.length / 3,
        indexCount: indices.length
    };
}

/**
 * Read accessor data from buffers
 */
function readAccessor(
    accessor: GLTFAccessor,
    gltf: GLTF,
    buffers: ArrayBuffer[]
): Float32Array | Uint16Array | Uint32Array {
    const bufferView = gltf.bufferViews?.[accessor.bufferView];
    if (!bufferView) {
        throw new Error('Invalid buffer view');
    }

    const buffer = buffers[bufferView.buffer];
    const byteOffset = accessor.byteOffset + bufferView.byteOffset;
    const byteLength = accessor.count * TYPE_COMPONENTS[accessor.type] * COMPONENT_TYPE_SIZES[accessor.componentType];

    const dataView = new DataView(buffer, byteOffset, byteLength);

    switch (accessor.componentType) {
        case 5126: { // FLOAT
            const result = new Float32Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getFloat32(i * 4, true);
            }
            return result;
        }
        case 5123: { // UNSIGNED_SHORT
            const result = new Uint16Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getUint16(i * 2, true);
            }
            return result;
        }
        case 5125: { // UNSIGNED_INT
            const result = new Uint32Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getUint32(i * 4, true);
            }
            return result;
        }
        case 5122: { // SHORT
            const result = new Int16Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getInt16(i * 2, true);
            }
            return new Float32Array(result);
        }
        case 5121: { // UNSIGNED_BYTE
            const result = new Uint8Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getUint8(i);
            }
            return new Float32Array(result);
        }
        case 5120: { // BYTE
            const result = new Int8Array(accessor.count * TYPE_COMPONENTS[accessor.type]);
            for (let i = 0; i < result.length; i++) {
                result[i] = dataView.getInt8(i);
            }
            return new Float32Array(result);
        }
        default:
            throw new Error(`Unsupported component type: ${accessor.componentType}`);
    }
}

/**
 * Generate flat normals from indexed positions
 */
function computeFlatNormals(positions: Float32Array, indicesAccessor?: number): Float32Array {
    const normals = new Float32Array(positions.length);

    // Initialize normals to zero
    for (let i = 0; i < normals.length; i++) {
        normals[i] = 0;
    }

    // Calculate normals for each triangle
    for (let i = 0; i < positions.length / 3; i += 3) {
        const idx1 = i;
        const idx2 = i + 1;
        const idx3 = i + 2;

        const p1 = [positions[idx1 * 3], positions[idx1 * 3 + 1], positions[idx1 * 3 + 2]];
        const p2 = [positions[idx2 * 3], positions[idx2 * 3 + 1], positions[idx2 * 3 + 2]];
        const p3 = [positions[idx3 * 3], positions[idx3 * 3 + 1], positions[idx3 * 3 + 2]];

        // Calculate edge vectors
        const edge1 = [
            p2[0] - p1[0],
            p2[1] - p1[1],
            p2[2] - p1[2]
        ];
        const edge2 = [
            p3[0] - p1[0],
            p3[1] - p1[1],
            p3[2] - p1[2]
        ];

        // Cross product for normal
        const normal = [
            edge1[1] * edge2[2] - edge1[2] * edge2[1],
            edge1[2] * edge2[0] - edge1[0] * edge2[2],
            edge1[0] * edge2[1] - edge1[1] * edge2[0]
        ];

        // Normalize
        const len = Math.sqrt(normal[0] * normal[0] + normal[1] * normal[1] + normal[2] * normal[2]);
        if (len > 0.0001) {
            normal[0] /= len;
            normal[1] /= len;
            normal[2] /= len;
        }

        normals[idx1 * 3] = normal[0];
        normals[idx1 * 3 + 1] = normal[1];
        normals[idx1 * 3 + 2] = normal[2];
        normals[idx2 * 3] = normal[0];
        normals[idx2 * 3 + 1] = normal[1];
        normals[idx2 * 3 + 2] = normal[2];
        normals[idx3 * 3] = normal[0];
        normals[idx3 * 3 + 1] = normal[1];
        normals[idx3 * 3 + 2] = normal[2];
    }

    return normals;
}

/**
 * Generate sequential indices
 */
function generateIndices(vertexCount: number): Uint16Array {
    const indices = new Uint16Array(vertexCount);
    for (let i = 0; i < vertexCount; i++) {
        indices[i] = i;
    }
    return indices;
}

/**
 * Load a mesh from URL (auto-detect GLTF or GLB)
 */
export async function loadMesh(url: string): Promise<MeshData[]> {
    const extension = url.split('.').pop()?.toLowerCase();

    if (extension === 'glb') {
        return loadGLB(url);
    } else if (extension === 'gltf') {
        return loadGLTF(url);
    } else {
        throw new Error(`Unsupported mesh format: ${extension}`);
    }
}
