// Sprite billboard shader for rendering 2D sprites in 3D world
struct VertexOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) @interpolate(flat) spriteIndex: u32,
}

struct CameraUniforms {
    view: mat4x4<f32>,
    projection: mat4x4<f32>,
    @align(16) viewPos: vec3<f32>,
    _padding: f32,
}

struct SpriteUniforms {
    worldMatrix: mat4x4<f32>,
    uvOffset: vec2<f32>,
    uvSize: vec2<f32>,
}

@group(0) @binding(0) var<uniform> camera: CameraUniforms;
@group(1) @binding(0) var<uniform> sprite: SpriteUniforms;
@group(1) @binding(1) var spriteTexture: texture_2d<f32>;
@group(1) @binding(2) var textureSampler: sampler;

@vertex
fn vertexMain(
    @location(0) position: vec3<f32>,
    @location(1) uv: vec2<f32>
) -> VertexOutput {
    var output: VertexOutput;

    // Apply world position
    let worldPos = sprite.worldMatrix * vec4<f32>(position, 1.0);

    // Billboard: Transform vertices to face camera
    let right = normalize(cross(vec3<f32>(0.0, 1.0, 0.0), camera.viewPos - worldPos.xyz));
    let up = cross(right, camera.viewPos - worldPos.xyz);

    let billboardPos = worldPos.xyz +
        (right * position.x) +
        (up * position.y);

    // Transform to clip space
    let viewPos = camera.view * vec4<f32>(billboardPos, 1.0);
    output.position = camera.projection * viewPos;

    // Calculate UV with offset for sprite atlas
    output.uv = sprite.uvOffset + (uv * sprite.uvSize);
    output.spriteIndex = 0u;

    return output;
}

@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
    // Sample from sprite texture
    let color = textureSample(spriteTexture, textureSampler, input.uv);

    // Discard fully transparent pixels (alpha test for cutout sprites)
    if (color.a < 0.01) {
        discard;
    }

    return color;
}
