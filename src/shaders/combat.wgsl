// Combat scene shader - renders combat background and UI elements
struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    @align(16) viewPos: vec3<f32>,
    _padding: f32,
}

struct MeshUniforms {
    model: mat4x4<f32>,
    @align(16) color: vec4<f32>,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> mesh: MeshUniforms;

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>
) -> VertexOutput {
    var output: VertexOutput;

    let worldPos = mesh.model * vec4<f32>(position, 1.0);
    let viewPos = camera.view * worldPos;
    output.position = camera.projection * viewPos;

    output.worldPos = worldPos.xyz;
    output.normal = (mesh.model * vec4<f32>(normal, 0.0)).xyz;

    return output;
}

struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) worldPos: vec3<f32>,
    @location(1) normal: vec3<f32>,
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    let lightDir = normalize(vec3<f32>(0.3, 0.8, 0.5));
    let ambient = 0.3;
    let diffuse = max(dot(normalize(input.normal), lightDir), 0.0) * 0.7;

    return mesh.color * (ambient + diffuse);
}
