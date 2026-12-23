import type { ShaderityObject } from 'shaderity';
import Rn from '../../../dist/esmdev/index.js';

// The shaders of the material, in GLSL (WebGL2) and WGSL (WebGPU).
//
// - The `shaderity` markers are replaced with the shader code Rhodonite generates. `getters` has a `get_<name>` function
//   for each value parameter of the schema below, so the shaders declare no parameters themselves. Textures are
//   declared too: `u_<name>` in GLSL, `<name>` and its sampler (`patternTexture` -> `patternSampler`) in WGSL.
// - The shaders are evaluated as template literals when they are compiled: use no backtick and no dollar sign followed
//   by a brace in them, not even in comments.
// - To keep the sample short, the vertex shaders support neither skinning, morphing nor billboards.

const vertexGlsl = `
/* shaderity: @{enableVertexExtensions} */
/* shaderity: @{glslPrecision} */
/* shaderity: @{definitions} */
/* shaderity: @{vertexInOut} */
/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

void main() {
/* shaderity: @{mainPrerequisites} */

  uint instanceId = uint(a_instanceIds.x);
  v_position_inWorld = get_worldMatrix(instanceId) * vec4(a_position.xyz, 1.0);
  v_normal_inWorld = get_normalMatrix(instanceId) * a_normal;
  v_texcoord_0 = a_texcoord_0;

  gl_Position = get_projectionMatrix(cameraSID) * get_viewMatrix(cameraSID) * v_position_inWorld;
  if (!get_isVisible(instanceId)) {
    gl_Position = vec4(0.0);
  }
}
`;

const pixelGlsl = `
/* shaderity: @{glslPrecision} */
/* shaderity: @{definitions} */
/* shaderity: @{vertexIn} */
/* shaderity: @{prerequisites} */
/* shaderity: @{renderTargetBegin} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

void main() {
/* shaderity: @{mainPrerequisites} */

  vec3 normal = normalize(v_normal_inWorld);
  vec3 lightDirection = normalize(get_toonLightDirection(materialSID, 0u));

  // Quantize the half-Lambert term into the given number of flat bands (0 = shaded, 1 = lit).
  float steps = max(float(get_steps(materialSID, 0u)), 2.0);
  float halfLambert = dot(normal, lightDirection) * 0.5 + 0.5;
  float band = min(floor(halfLambert * steps), steps - 1.0) / (steps - 1.0);

  vec3 color = mix(get_shadeColor(materialSID, 0u), get_baseColor(materialSID, 0u), band);
  color *= texture(u_patternTexture, v_texcoord_0).rgb;

#ifdef TOON_USE_RIM
  vec3 viewDirection = normalize(get_viewPosition(cameraSID) - v_position_inWorld.xyz);
  float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), get_rimPower(materialSID, 0u));
  color = mix(color, get_rimColor(materialSID, 0u), smoothstep(0.3, 0.4, rim));
#endif

  rt0 = vec4(color, 1.0);
}
`;

const vertexWgsl = `
/* shaderity: @{definitions} */
/* shaderity: @{vertexOutput} */
/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

@vertex
fn main(
/* shaderity: @{vertexInput} */
) -> VertexOutput {
/* shaderity: @{mainPrerequisites} */

  let instanceId = instanceIds.x;
  let positionInWorld = get_worldMatrix(instanceId) * vec4f(position.xyz, 1.0);

  var output: VertexOutput;
  output.position_inWorld = positionInWorld;
  output.normal_inWorld = get_normalMatrix(instanceId) * normal;
  output.texcoord_0 = texcoord_0;
  output.instanceIds = instanceIds;

  output.position = get_projectionMatrix(cameraSID) * get_viewMatrix(cameraSID) * positionInWorld;
  if (!get_isVisible(instanceId)) {
    output.position = vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return output;
}
`;

const pixelWgsl = `
/* shaderity: @{definitions} */
/* shaderity: @{vertexOutput} */
/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

@fragment
fn main(input: VertexOutput) -> @location(0) vec4f {
/* shaderity: @{mainPrerequisites} */

  let normal = normalize(input.normal_inWorld);
  let lightDirection = normalize(get_toonLightDirection(materialSID, 0u));

  // Quantize the half-Lambert term into the given number of flat bands (0 = shaded, 1 = lit).
  let steps = max(f32(get_steps(materialSID, 0u)), 2.0);
  let halfLambert = dot(normal, lightDirection) * 0.5 + 0.5;
  let band = min(floor(halfLambert * steps), steps - 1.0) / (steps - 1.0);

  var color = mix(get_shadeColor(materialSID, 0u), get_baseColor(materialSID, 0u), band);
  color *= textureSample(patternTexture, patternSampler, input.texcoord_0).rgb;

#ifdef TOON_USE_RIM
  let viewDirection = normalize(get_viewPosition(cameraSID) - input.position_inWorld.xyz);
  let rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), get_rimPower(materialSID, 0u));
  color = mix(color, get_rimColor(materialSID, 0u), smoothstep(0.3, 0.4, rim));
#endif

  return vec4f(color, 1.0);
}
`;

const vertex = (code: string): ShaderityObject => ({ code, shaderStage: 'vertex', isFragmentShader: false });
const pixel = (code: string): ShaderityObject => ({ code, shaderStage: 'fragment', isFragmentShader: true });

/**
 * A toon material type defined by the application. The parameters are declared once, here: their memory layout, the
 * shader getters and the types of `material.params` are all derived from this schema.
 */
export const Toon = Rn.defineMaterialType({
  name: 'Toon',
  shaders: () => ({
    webgl: { vertex: vertex(vertexGlsl), pixel: pixel(pixelGlsl) },
    webgpu: { vertex: vertex(vertexWgsl), pixel: pixel(pixelWgsl) },
  }),
  features: {
    // Adds the shader define to the variants created with the feature.
    rim: { define: 'TOON_USE_RIM', default: false },
  },
  params: {
    baseColor: Rn.param.vec3([0.9, 0.9, 0.9], { min: 0, max: 1, step: 0.01 }),
    shadeColor: Rn.param.vec3([0.3, 0.3, 0.4], { min: 0, max: 1, step: 0.01 }),
    /**
     * The direction to the light, in world space. Not named `lightDirection`: that name is reserved, because the shaders
     * already have a `get_lightDirection` for the lights of the scene (`defineMaterialType` throws an error).
     */
    toonLightDirection: Rn.param.vec3([1, 1, 1]),
    /** The number of color bands. `min` is only for the material inspector, so the shaders clamp the value to 2. */
    steps: Rn.param.i32(2, { min: 2, max: 8, step: 1 }),
    patternTexture: Rn.param.texture2d('white'),
    // These parameters exist only in the materials created with the rim feature.
    rimColor: Rn.param.vec3([1, 1, 1], { when: 'rim', min: 0, max: 1, step: 0.01 }),
    rimPower: Rn.param.f32(2, { when: 'rim', min: 0.1, max: 10, step: 0.1 }),
  },
});
