// Terrain/world shader for 3D ground plane
struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    @align(16) viewPos: vec3<f32>,
    _padding: f32,
}

struct TerrainUniforms {
    model: mat4x4<f32>,
    @align(16) time: f32,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> terrain: TerrainUniforms;

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    // Transform position to world space
    let worldPos = terrain.model * vec4<f32>(position, 1.0);

    // Transform to view space
    let viewPos = camera.view * worldPos;

    // Transform to clip space
    output.position = camera.projection * viewPos;

    // Pass data to fragment shader
    output.worldPos = worldPos.xyz;
    output.normal = normalize((terrain.model * vec4<f32>(normal, 0.0)).xyz);
    output.color = color;

    return output;
}

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) worldPos: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>,
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    // Simple lighting
    let lightDir = normalize(vec3<f32>(0.5, 1.0, 0.3));
    let ambient = 0.4;
    let diffuse = max(dot(input.normal, lightDir), 0.0) * 0.6;

    let lighting = ambient + diffuse;

    // Add subtle variation based on position for grass effect
    let variation = sin(input.worldPos.x * 2.0) * cos(input.worldPos.z * 2.0) * 0.05;

    return vec4<f32>(input.color * (lighting + variation), 1.0);
}
