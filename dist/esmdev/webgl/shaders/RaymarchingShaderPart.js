// src/webgl/shaders/RaymarchingShaderPart.ts
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import PbrShaderityObjectWGSL_ from "../../webgpu/shaderity_shaders/nodes/PbrShader.wgsl.js";
import PbrShaderityObjectGLSL from "../shaderity_shaders/nodes/PbrShader.glsl.js";
import { CommonShaderPart } from "./CommonShaderPart.js";
var PbrShaderityObjectWGSL = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? PbrShaderityObjectWGSL_ : void 0;
var RaymarchingShaderPart = class _RaymarchingShaderPart extends CommonShaderPart {
  /**
   * Generates the main function beginning code for vertex or fragment shaders.
   * Handles differences between WebGL (GLSL) and WebGPU (WGSL) shader languages.
   *
   * @param isVertexStage - True if generating code for vertex shader, false for fragment shader
   * @returns The shader code string for the main function beginning
   */
  getMainBegin(engine, isVertexStage) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (isVertexStage) {
        let str2 = `
var<private> output : VertexOutput;
@vertex
fn main(
  @builtin(vertex_index) vertexIdx : u32,
) -> VertexOutput {
  /* shaderity: @{fullscreen} */
  return output;
}
`;
        return str2;
      }
      let str = `
fn map(p: vec3f) -> f32 {
    g_rayPosition = p;
    g_distance = 1e20;
`;
      return str;
    }
    if (isVertexStage) {
      return `
void main() {
  /* shaderity: @{fullscreen} */
}
`;
    }
    return `
float map(vec3 p){
    g_rayPosition = p;
    g_distance = 1e20;
  `;
  }
  get hasShadingSection() {
    return true;
  }
  getShadingFunctionNamePrefix() {
    return "shade";
  }
  /**
   * Opens one per-object shading function emitted from the graph nodes of a
   * component that are reachable to its OutShadingColor node.
   */
  getShadingSectionBegin(engine, functionName) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
fn ${functionName}() {
`;
    }
    return `
void ${functionName}() {
`;
  }
  /** Closes the shading function opened by getShadingSectionBegin. */
  getShadingSectionEnd(_engine) {
    return `}
`;
  }
  /**
   * Generates the main function ending code for vertex or fragment shaders.
   * Handles differences between WebGL (GLSL) and WebGPU (WGSL) shader languages.
   *
   * @param engine - The engine instance
   * @param isVertexStage - True if generating code for vertex shader, false for fragment shader
   * @param shadingSections - Per-object shading functions selected by the hit object id
   * @returns The shader code string for the main function ending
   */
  getMainEnd(engine, isVertexStage, shadingSections) {
    const sections = shadingSections != null ? shadingSections : [];
    const sectionsCode = sections.map(
      (section) => this.getShadingSectionBegin(engine, section.functionName) + section.body + this.getShadingSectionEnd(engine)
    ).join("");
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      if (isVertexStage) {
        return `
`;
      }
      const fallbackCode2 = `
      #ifdef RN_USE_PBR
        color = raymarchingPbr(p, normal).rgb;
      #else
        let lightList = getLightList(p, cameraSID);
        for(var n=0u; n<lightList.count; n++){
          let lightRef = getLightRef(lightList, n);
          let light = getLight(u32(lightRef.x), p);
          if (all(light.attenuatedIntensity == vec3f(0.0))) { continue; }
          let NdotL = max(dot(normal, light.direction), 0.0);
          color += light.attenuatedIntensity * NdotL * RECIPROCAL_PI;
        }
        // Ambient lights (a white Lambertian surface, like the lights above)
        color += get_ambientLightIntensity(0, 0);
      #endif // RN_USE_PBR
`;
      const hitShading2 = sections.length === 0 ? `
    var color = vec3f(0.0);
${fallbackCode2}` : `
    g_hitPosition = p;
    g_hitNormal = normal;
    let hitObjectId = i32(g_hitObjectId + 0.5);
    var color = vec3f(0.0);
${sections.map(
        (section, index) => `    ${index === 0 ? "if" : "else if"} (hitObjectId == ${section.objectId}) {
      ${section.functionName}();
      color = g_shadingColor.rgb;
    }
`
      ).join("")}    else {
${fallbackCode2}    }
`;
      return `
  return g_distance;
}
fn calcNormal(p: vec3f) -> vec3f {
  let e = vec2f(1.0,-1.0)*.0005;
  return vec3f(
    normalize(
      e.xyy*map(p+e.xyy)+
      e.yyx*map(p+e.yyx)+
      e.yxy*map(p+e.yxy)+
      e.xxx*map(p+e.xxx)
    )
  );
}
${sectionsCode}
struct FragmentOutput {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
}

var<private> rt0: vec4<f32> = vec4<f32>(0.0, 0.0, 0.0, 1.0);
@fragment
fn main(
  input: VertexOutput,
) -> FragmentOutput {
  var output: FragmentOutput;
  let cameraSID = uniformDrawParameters.cameraSID;
  let viewMatrix = get_viewMatrix(cameraSID);
  let projectionMatrix = get_projectionMatrix(cameraSID);

  // Calculate inverse matrices for ray generation
  let invViewMatrix = inverseMat4(viewMatrix);
  let invProjectionMatrix = inverseMat4(projectionMatrix);

  // Ray origin is the camera position in world space (extracted from inverse view matrix)
  let ro = invViewMatrix[3].xyz;

  // Calculate ray direction from screen coordinates
  var uv = (input.texcoord_0 - 0.5) * 2.0; // NDC coordinates (-1 to 1)
  uv.y = -uv.y; // flip y coordinate in WebGPU because of the coordinate system difference between WebGL and WebGPU
  // Transform from NDC to view space using inverse projection matrix
  let rayClip = vec4f(uv, -1.0, 1.0);
  var rayView = invProjectionMatrix * rayClip;
  rayView = vec4f(rayView.xy, -1.0, 0.0); // Set z to -1 (forward direction in view space)
  // Transform from view space to world space
  let rd = normalize((invViewMatrix * rayView).xyz);

  // March the distance field inside the conservative world AABB of the SDF (supplied
  // per component by the pipeline). Rays that miss the box exit immediately instead
  // of running the full step budget. The march starts at the camera position;
  // starting one unit away used to skip small / near SDF shapes depending on the
  // camera distance. The shadow camera passes already start at 0.
  let aabbInterval = rnRayAabbInterval(
    ro,
    rd,
    get_raymarchAabbMin(uniformDrawParameters.materialSid, 0u),
    get_raymarchAabbMax(uniformDrawParameters.materialSid, 0u)
  );
  var h: f32 = 1.0;
  var t: f32 = 0.0;
  if (aabbInterval.hits) {
    t = max(aabbInterval.tEnter, 0.0);
    for(var i=0;i<256;i++){
      h=map(ro+rd*t);
      t+=h;
      if(h<.01) { break; }
      if(t > aabbInterval.tExit) { h = 1.0; break; }
    }
  }

  if(h<.01){
    let p = ro+rd*t;
    let normal=calcNormal(p);
${hitShading2}
    rt0=vec4f(pow(color, vec3f(0.4545)),1.0);// Gamma correction

    // Calculate depth from raymarching hit position. Hits beyond the camera's far
    // plane are clamped just below the cleared depth (1.0), which the LESS depth
    // test would otherwise reject. Geometry beyond the far plane is clipped during
    // rasterization, so it cannot be depth-ordered against these hits anyway.
    let clipPos = projectionMatrix * viewMatrix * vec4f(p, 1.0);
    output.depth = min(clipPos.z / clipPos.w, 0.999999); // WebGPU depth range is [0, 1]
  }else{
    // The ray missed the SDF: write neither color nor depth, so the background and
    // the geometry behind the SDF stay intact.
    discard;
  }

  output.color = rt0;
  return output;
}
`;
    }
    if (isVertexStage) {
      return "";
    }
    const fallbackCode = `
      #ifdef RN_USE_PBR
      color = raymarchingPbr(p, normal).rgb;
      #else
      LightList lightList = getLightList(p, cameraSID);
      for (int n = 0; n < lightList.count; n++) {
        ivec2 lightRef = getLightRef(lightList, n);
        Light light = getLight(lightRef.x, p);
        if (all(equal(light.attenuatedIntensity, vec3(0.0)))) {
          continue;
        }
        float NdotL = max(dot(normal, light.direction), 0.0);
        color += light.attenuatedIntensity * NdotL * RECIPROCAL_PI;
      }
      // Ambient lights (a white Lambertian surface, like the lights above)
      color += get_ambientLightIntensity(0u, 0u);
      #endif // RN_USE_PBR
`;
    const hitShading = sections.length === 0 ? `
    vec3 color = vec3(0.0);
${fallbackCode}` : `
    g_hitPosition = p;
    g_hitNormal = normal;
    int hitObjectId = int(g_hitObjectId + 0.5);
    vec3 color = vec3(0.0);
${sections.map(
      (section, index) => `    ${index === 0 ? "if" : "else if"} (hitObjectId == ${section.objectId}) {
      ${section.functionName}();
      color = g_shadingColor.rgb;
    }
`
    ).join("")}    else {
${fallbackCode}    }
`;
    return `
  return g_distance;
}
vec3 calcNormal(vec3 p){
  vec2 e=vec2(1.,-1.)*.0005;
  return normalize(
      e.xyy*map(p+e.xyy)+
      e.yyx*map(p+e.yyx)+
      e.yxy*map(p+e.yxy)+
      e.xxx*map(p+e.xxx)
  );
}
${sectionsCode}
void main() {
  uint cameraSID = uint(u_currentComponentSIDs[/* shaderity: @{WellKnownComponentTIDs.CameraComponentTID} */]);
  #if defined(WEBGL2_MULTI_VIEW) && defined(RN_IS_VERTEX_SHADER)
    cameraSID += uint(gl_ViewID_OVR);
  #endif
  ${this.getMaterialSIDForWebGL()}

  mat4 viewMatrix = get_viewMatrix(cameraSID);
  mat4 projectionMatrix = get_projectionMatrix(cameraSID);

  // Calculate inverse matrices for ray generation
  mat4 invViewMatrix = inverse(viewMatrix);
  mat4 invProjectionMatrix = inverse(projectionMatrix);

  // Ray origin is the camera position in world space (extracted from inverse view matrix)
  vec3 ro = invViewMatrix[3].xyz;

  // Calculate ray direction from screen coordinates
  vec2 uv = (v_texcoord_0 - 0.5) * 2.0; // NDC coordinates (-1 to 1)
  // Transform from NDC to view space using inverse projection matrix
  vec4 rayClip = vec4(uv, -1.0, 1.0);
  vec4 rayView = invProjectionMatrix * rayClip;
  rayView = vec4(rayView.xy, -1.0, 0.0); // Set z to -1 (forward direction in view space)
  // Transform from view space to world space
  vec3 rd = normalize((invViewMatrix * rayView).xyz);

  // March the distance field inside the conservative world AABB of the SDF (supplied
  // per component by the pipeline). Rays that miss the box exit immediately instead
  // of running the full step budget. The march starts at the camera position;
  // starting one unit away used to skip small / near SDF shapes depending on the
  // camera distance. The shadow camera passes already start at 0.
  float aabbTEnter;
  float aabbTExit;
  bool aabbHits = rnRayAabbInterval(
    ro,
    rd,
    get_raymarchAabbMin(materialSID, 0u),
    get_raymarchAabbMax(materialSID, 0u),
    aabbTEnter,
    aabbTExit
  );
  float h = 1.0;
  float t = 0.0;
  if (aabbHits) {
    t = max(aabbTEnter, 0.0);
    for(int i=0;i<256;i++){
      h=map(ro+rd*t);
      t+=h;
      if(h<.01)break;
      if(t > aabbTExit) { h = 1.0; break; }
    }
  }

  if(h<.01){
    vec3 p=ro+rd*t;
    vec3 normal=calcNormal(p);
${hitShading}
    rt0=vec4(pow(color, vec3(0.4545)),1);// Gamma correction

    // Calculate depth from raymarching hit position. Hits beyond the camera's far
    // plane are clamped just below the cleared depth (1.0), which the LESS depth
    // test would otherwise reject. Geometry beyond the far plane is clipped during
    // rasterization, so it cannot be depth-ordered against these hits anyway.
    vec4 clipPos = projectionMatrix * viewMatrix * vec4(p, 1.0);
    // Convert from NDC [-1, 1] to depth buffer range [0, 1]
    gl_FragDepth = min((clipPos.z / clipPos.w) * 0.5 + 0.5, 0.999999);
  }else{
    // The ray missed the SDF: write neither color nor depth, so the background and
    // the geometry behind the SDF stay intact.
    discard;
  }
}
`;
  }
  getMaterialSIDForWebGL() {
    return `
  uint materialSID = uint(u_currentComponentSIDs[0]); // index 0 data is the materialSID
`;
  }
  /**
   * Generates vertex shader prerequisites for Raymarching shader.
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes used to generate varying variables for Raymarching shader
   * @returns The complete vertex shader prerequisites code string for Raymarching shader
   */
  getVertexPrerequisites(engine, _shaderNodes) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      let vertexShaderPrerequisites2 = "";
      vertexShaderPrerequisites2 += `
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER
// Shading runs only for hit points (non-uniform control flow), where WGSL forbids derivatives.
#define RN_DISABLE_SPECULAR_AA
#define RN_RAYMARCHING_SHADING

struct VertexOutput {
  @builtin(position) position : vec4<f32>,
  @location(0) texcoord_0 : vec2<f32>,
}

/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

`;
      return vertexShaderPrerequisites2;
    }
    let vertexShaderPrerequisites = "";
    vertexShaderPrerequisites += `
#version 300 es
precision highp float;
precision highp int;
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER
// Shading runs only for hit points (non-uniform control flow); keep both backends consistent.
#define RN_DISABLE_SPECULAR_AA
#define RN_RAYMARCHING_SHADING
/* shaderity: @{prerequisites} */

out vec2 v_texcoord_0;
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */
`;
    return vertexShaderPrerequisites;
  }
  /**
   * Generates fragment/pixel shader prerequisites including definitions and varying variable declarations.
   * Creates appropriate code for both WebGL (GLSL) and WebGPU (WGSL) based on the current render backend.
   *
   * @param engine - The engine instance
   * @param shaderNodes - Array of shader nodes used to generate varying variables for WebGPU
   * @returns The complete fragment shader prerequisites code string
   */
  /**
   * The PBR shader function is embedded in the prerequisites below. The resolver
   * skips the duplicate definition emitted by a PbrShader node in a shading graph.
   */
  getEmbeddedShaderFunctionNames() {
    return ["pbrShader"];
  }
  getPixelPrerequisites(engine, _shaderNodes) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      let pixelShaderPrerequisites2 = "";
      pixelShaderPrerequisites2 += `
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER
// Shading runs only for hit points (non-uniform control flow), where WGSL forbids derivatives.
#define RN_DISABLE_SPECULAR_AA
#define RN_RAYMARCHING_SHADING

struct VertexOutput {
  @builtin(position) position : vec4<f32>,
  @location(0) texcoord_0 : vec2<f32>,
}

/* shaderity: @{prerequisites} */
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */
/* shaderity: @{opticalDefinition} */
/* shaderity: @{shadowDefinition} */
/* shaderity: @{pbrDefinition} */
/* shaderity: @{iblDefinition} */
var<private> g_distance: f32 = 1e20; // distance to the surface
var<private> g_rayPosition: vec3<f32> = vec3f(0.0, 0.0, 0.0);
var<private> g_hitPosition: vec3<f32> = vec3f(0.0, 0.0, 0.0);
var<private> g_hitNormal: vec3<f32> = vec3f(0.0, 0.0, 1.0);
var<private> g_hitObjectId: f32 = 0.0;
var<private> g_shadingColor: vec4<f32> = vec4f(0.0, 0.0, 0.0, 1.0);

fn rotateX(angle: f32) -> mat3x3<f32> {
  let c=cos(angle);
  let s=sin(angle);
  return mat3x3f(
      1.,0.,0.,
      0.,c,-s,
      0.,s,c
  );
}

fn rotateY(angle: f32) -> mat3x3<f32> {
  let c=cos(angle);
  let s=sin(angle);
  return mat3x3f(
      c,0.,s,
      0.,1.,0.,
      -s,0.,c
  );
}

fn rotateZ(angle: f32) -> mat3x3<f32> {
  let c=cos(angle);
  let s=sin(angle);
  return mat3x3f(
      c,-s,0.,
      s,c,0.,
      0.,0.,1.
  );
}

fn rotateXYZ(euler: vec3<f32>) -> mat3x3<f32> {
  return rotateX(euler.x)*rotateY(euler.y)*rotateZ(euler.z);
}

fn createTransformMatrix(position: vec3<f32>, rotation: vec3<f32>, scale: vec3<f32>) -> mat4x4<f32> {
  let rot = rotateXYZ(rotation);
  var transform = mat4x4f(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0);

  transform[0] = vec4f(rot[0]*scale.x, transform[0].w);
  transform[1] = vec4f(rot[1]*scale.y, transform[1].w);
  transform[2] = vec4f(rot[2]*scale.z, transform[2].w);

  transform[3] = vec4f(position, transform[3].w);

  return transform;
}

fn inverseTransform(m: mat4x4<f32>) -> mat4x4<f32> {
  // For M = R * S, the inverse is M^(-1) = S^(-1) * R^T
  // Each column of M has length s[i], so 1/s[i]^2 = 1/dot(m[i], m[i])
  let invSqLen = vec3f(
      1.0 / dot(m[0].xyz, m[0].xyz),
      1.0 / dot(m[1].xyz, m[1].xyz),
      1.0 / dot(m[2].xyz, m[2].xyz)
  );

  let inv_rot_scale = mat3x3f(
      vec3f(m[0].x, m[1].x, m[2].x) * invSqLen,
      vec3f(m[0].y, m[1].y, m[2].y) * invSqLen,
      vec3f(m[0].z, m[1].z, m[2].z) * invSqLen
  );

  let inv_translation = -(inv_rot_scale * m[3].xyz);

  var inv = mat4x4f(1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0);
  inv[0] = vec4f(inv_rot_scale[0], inv[0].w);
  inv[1] = vec4f(inv_rot_scale[1], inv[1].w);
  inv[2] = vec4f(inv_rot_scale[2], inv[2].w);
  inv[3] = vec4f(inv_translation, inv[3].w);

  return inv;
}

fn inverseMat4(m: mat4x4<f32>) -> mat4x4<f32> {
  let a00 = m[0][0]; let a01 = m[0][1]; let a02 = m[0][2]; let a03 = m[0][3];
  let a10 = m[1][0]; let a11 = m[1][1]; let a12 = m[1][2]; let a13 = m[1][3];
  let a20 = m[2][0]; let a21 = m[2][1]; let a22 = m[2][2]; let a23 = m[2][3];
  let a30 = m[3][0]; let a31 = m[3][1]; let a32 = m[3][2]; let a33 = m[3][3];

  let b00 = a00 * a11 - a01 * a10;
  let b01 = a00 * a12 - a02 * a10;
  let b02 = a00 * a13 - a03 * a10;
  let b03 = a01 * a12 - a02 * a11;
  let b04 = a01 * a13 - a03 * a11;
  let b05 = a02 * a13 - a03 * a12;
  let b06 = a20 * a31 - a21 * a30;
  let b07 = a20 * a32 - a22 * a30;
  let b08 = a20 * a33 - a23 * a30;
  let b09 = a21 * a32 - a22 * a31;
  let b10 = a21 * a33 - a23 * a31;
  let b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  let invDet = 1.0 / det;

  return mat4x4f(
    vec4f(
      (a11 * b11 - a12 * b10 + a13 * b09) * invDet,
      (a02 * b10 - a01 * b11 - a03 * b09) * invDet,
      (a31 * b05 - a32 * b04 + a33 * b03) * invDet,
      (a22 * b04 - a21 * b05 - a23 * b03) * invDet
    ),
    vec4f(
      (a12 * b08 - a10 * b11 - a13 * b07) * invDet,
      (a00 * b11 - a02 * b08 + a03 * b07) * invDet,
      (a32 * b02 - a30 * b05 - a33 * b01) * invDet,
      (a20 * b05 - a22 * b02 + a23 * b01) * invDet
    ),
    vec4f(
      (a10 * b10 - a11 * b08 + a13 * b06) * invDet,
      (a01 * b08 - a00 * b10 - a03 * b06) * invDet,
      (a30 * b04 - a31 * b02 + a33 * b00) * invDet,
      (a21 * b02 - a20 * b04 - a23 * b00) * invDet
    ),
    vec4f(
      (a11 * b07 - a10 * b09 - a12 * b06) * invDet,
      (a00 * b09 - a01 * b07 + a02 * b06) * invDet,
      (a31 * b01 - a30 * b03 - a32 * b00) * invDet,
      (a20 * b03 - a21 * b01 + a22 * b00) * invDet
    )
  );
}

// Conservative local-to-world scale of an SDF component world matrix. The SDF graph is
// evaluated in the space produced by SdApplyWorldMatrix (the component's local space),
// so its distance has to be multiplied by a lower bound of the smallest singular value
// of the world matrix to become a valid world-space ray marching step. Without it,
// scaling an entity below 1 makes sphere tracing overshoot the surface.
fn rnRaymarchDistanceScale(worldMatrix: mat4x4<f32>) -> f32 {
  let axisX = worldMatrix[0].xyz;
  let axisY = worldMatrix[1].xyz;
  let axisZ = worldMatrix[2].xyz;
  let lenX = length(axisX);
  let lenY = length(axisY);
  let lenZ = length(axisZ);
  let orthoError = abs(dot(axisX, axisY)) + abs(dot(axisX, axisZ)) + abs(dot(axisY, axisZ));
  let orthoTolerance = 0.0001 * (lenX * lenY + lenX * lenZ + lenY * lenZ);
  if (orthoError <= orthoTolerance) {
    // A rotation and a (non-uniform) scale: the column lengths are the singular values.
    return min(lenX, min(lenY, lenZ));
  }
  // A sheared world matrix (a non-uniformly scaled parent with a rotated child):
  // 1 / ||M^-1||_F is a lower bound of the smallest singular value of M.
  let inverseMatrix = inverseMat4(worldMatrix);
  let column0 = inverseMatrix[0].xyz;
  let column1 = inverseMatrix[1].xyz;
  let column2 = inverseMatrix[2].xyz;
  let frobeniusSq = dot(column0, column0) + dot(column1, column1) + dot(column2, column2);
  return 1.0 / sqrt(max(frobeniusSq, 0.00000001));
}

struct RnRayAabbInterval {
  tEnter: f32,
  tExit: f32,
  hits: bool,
}

// Ray interval inside an axis-aligned box (a conservative culling bound for the SDF).
fn rnRayAabbInterval(rayOrigin: vec3f, rayDirection: vec3f, boundsMin: vec3f, boundsMax: vec3f) -> RnRayAabbInterval {
  var interval: RnRayAabbInterval;
  interval.tEnter = 0.0;
  interval.tExit = 1e20;
  interval.hits = true;
  for (var i = 0u; i < 3u; i++) {
    let origin = rayOrigin[i];
    let direction = rayDirection[i];
    let minimum = boundsMin[i];
    let maximum = boundsMax[i];
    if (abs(direction) < 0.00000001) {
      if (origin < minimum || origin > maximum) {
        interval.hits = false;
        return interval;
      }
    } else {
      let inverse = 1.0 / direction;
      var tNear = (minimum - origin) * inverse;
      var tFar = (maximum - origin) * inverse;
      if (tNear > tFar) {
        let tmp = tNear;
        tNear = tFar;
        tFar = tmp;
      }
      interval.tEnter = max(interval.tEnter, tNear);
      interval.tExit = min(interval.tExit, tFar);
      if (interval.tEnter > interval.tExit) {
        interval.hits = false;
        return interval;
      }
    }
  }
  if (interval.tExit < 0.0) {
    interval.hits = false;
  }
  return interval;
}
`;
      pixelShaderPrerequisites2 += _RaymarchingShaderPart.jF();
      return pixelShaderPrerequisites2;
    }
    let pixelShaderPrerequisites = "";
    pixelShaderPrerequisites += `
#version 300 es
precision highp float;
precision highp int;
/* shaderity: @{definitions} */
#define RN_IS_NODE_SHADER
// Shading runs only for hit points (non-uniform control flow); keep both backends consistent.
#define RN_DISABLE_SPECULAR_AA
#define RN_RAYMARCHING_SHADING
/* shaderity: @{prerequisites} */
in vec2 v_texcoord_0;
/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */
/* shaderity: @{opticalDefinition} */
/* shaderity: @{shadowDefinition} */
/* shaderity: @{pbrDefinition} */
/* shaderity: @{iblDefinition} */
layout(location = 0) out vec4 rt0;
float g_distance = 1e20; // distance to the surface
vec3 g_rayPosition = vec3(0,0,0);
vec3 g_hitPosition = vec3(0.0);
vec3 g_hitNormal = vec3(0.0, 0.0, 1.0);
float g_hitObjectId = 0.0;
vec4 g_shadingColor = vec4(0.0, 0.0, 0.0, 1.0);

mat3 rotateX(float angle){
    float c=cos(angle);
    float s=sin(angle);
    return mat3(
        1.,0.,0.,
        0.,c,-s,
        0.,s,c
    );
}

mat3 rotateY(float angle){
    float c=cos(angle);
    float s=sin(angle);
    return mat3(
        c,0.,s,
        0.,1.,0.,
        -s,0.,c
    );
}

mat3 rotateZ(float angle){
    float c=cos(angle);
    float s=sin(angle);
    return mat3(
        c,-s,0.,
        s,c,0.,
        0.,0.,1.
    );
}

mat3 rotateXYZ(vec3 euler){
    return rotateX(euler.x)*rotateY(euler.y)*rotateZ(euler.z);
}

mat4 createTransformMatrix(vec3 position,vec3 rotation,vec3 scale){
    mat3 rot=rotateXYZ(rotation);
    mat4 transform=mat4(1.);

    transform[0].xyz=rot[0]*scale.x;
    transform[1].xyz=rot[1]*scale.y;
    transform[2].xyz=rot[2]*scale.z;

    transform[3].xyz=position;

    return transform;
}

mat4 inverseTransform(mat4 m){
    // For M = R * S, the inverse is M^(-1) = S^(-1) * R^T
    // Each column of M has length s[i], so 1/s[i]^2 = 1/dot(m[i], m[i])
    vec3 invSqLen = vec3(
        1.0 / dot(m[0].xyz, m[0].xyz),
        1.0 / dot(m[1].xyz, m[1].xyz),
        1.0 / dot(m[2].xyz, m[2].xyz)
    );

    mat3 inv_rot_scale=mat3(
        vec3(m[0].x,m[1].x,m[2].x) * invSqLen,
        vec3(m[0].y,m[1].y,m[2].y) * invSqLen,
        vec3(m[0].z,m[1].z,m[2].z) * invSqLen
    );

    vec3 inv_translation=-inv_rot_scale*m[3].xyz;

    mat4 inv=mat4(1.);
    inv[0].xyz=inv_rot_scale[0];
    inv[1].xyz=inv_rot_scale[1];
    inv[2].xyz=inv_rot_scale[2];
    inv[3].xyz=inv_translation;

    return inv;
}

// Conservative local-to-world scale of an SDF component world matrix. The SDF graph is
// evaluated in the space produced by SdApplyWorldMatrix (the component's local space),
// so its distance has to be multiplied by a lower bound of the smallest singular value
// of the world matrix to become a valid world-space ray marching step. Without it,
// scaling an entity below 1 makes sphere tracing overshoot the surface.
float rnRaymarchDistanceScale(mat4 worldMatrix) {
  vec3 axisX = worldMatrix[0].xyz;
  vec3 axisY = worldMatrix[1].xyz;
  vec3 axisZ = worldMatrix[2].xyz;
  float lenX = length(axisX);
  float lenY = length(axisY);
  float lenZ = length(axisZ);
  float orthoError = abs(dot(axisX, axisY)) + abs(dot(axisX, axisZ)) + abs(dot(axisY, axisZ));
  float orthoTolerance = 0.0001 * (lenX * lenY + lenX * lenZ + lenY * lenZ);
  if (orthoError <= orthoTolerance) {
    // A rotation and a (non-uniform) scale: the column lengths are the singular values.
    return min(lenX, min(lenY, lenZ));
  }
  // A sheared world matrix (a non-uniformly scaled parent with a rotated child):
  // 1 / ||M^-1||_F is a lower bound of the smallest singular value of M.
  mat4 inverseMatrix = inverse(worldMatrix);
  vec3 column0 = inverseMatrix[0].xyz;
  vec3 column1 = inverseMatrix[1].xyz;
  vec3 column2 = inverseMatrix[2].xyz;
  float frobeniusSq = dot(column0, column0) + dot(column1, column1) + dot(column2, column2);
  return inversesqrt(max(frobeniusSq, 0.00000001));
}

// Ray interval inside an axis-aligned box (a conservative culling bound for the SDF).
bool rnRayAabbInterval(vec3 rayOrigin, vec3 rayDirection, vec3 boundsMin, vec3 boundsMax, out float tEnter, out float tExit) {
  tEnter = 0.0;
  tExit = 1e20;
  for (int i = 0; i < 3; i++) {
    float origin = rayOrigin[i];
    float direction = rayDirection[i];
    float minimum = boundsMin[i];
    float maximum = boundsMax[i];
    if (abs(direction) < 0.00000001) {
      if (origin < minimum || origin > maximum) {
        return false;
      }
    } else {
      float inverse = 1.0 / direction;
      float tNear = (minimum - origin) * inverse;
      float tFar = (maximum - origin) * inverse;
      if (tNear > tFar) {
        float tmp = tNear;
        tNear = tFar;
        tFar = tmp;
      }
      tEnter = max(tEnter, tNear);
      tExit = min(tExit, tFar);
      if (tEnter > tExit) {
        return false;
      }
    }
  }
  return tExit >= 0.0;
}
`;
    pixelShaderPrerequisites += _RaymarchingShaderPart.kF();
    return pixelShaderPrerequisites;
  }
  /**
   * Returns the PBR shading function definitions shared with the PBR material
   * plus the raymarching PBR wrapper used by the fragment shader.
   */
  static jF() {
    return `
#ifdef RN_USE_PBR
${PbrShaderityObjectWGSL.code}
fn raymarchingPbr(positionInWorld: vec3f, normalInWorld: vec3f) -> vec4f {
  let materialSID = uniformDrawParameters.materialSid;
  let occlusionProps = OcclusionProps(vec4f(1.0), 1.0);
  let emissiveProps = EmissiveProps(
    get_raymarchingEmissive(materialSID, 0u),
    get_raymarchingEmissiveStrength(materialSID, 0u)
  );
  let specularProps = SpecularProps(
    get_raymarchingSpecularWeight(materialSID, 0u),
    get_raymarchingSpecularColor(materialSID, 0u)
  );
  let volumeProps = VolumeProps(0.0, vec3f(1.0), 1e20);
  let clearcoatProps = ClearcoatProps(
    0.0, 0.0, vec3f(0.0), vec3f(0.0), vec3f(0.0), vec3f(0.0, 0.0, 1.0), normalInWorld, 0.0
  );
  let anisotropyProps = AnisotropyProps(0.0, vec3f(0.0), vec3f(0.0), 0.0, 0.0, vec2f(0.0));
  let sheenProps = SheenProps(vec3f(0.0), 0.0, 1.0);
  let iridescenceProps = IridescenceProps(0.0, 1.3, 0.0, vec3f(0.0), vec3f(0.0));
  let diffuseTransmissionProps = DiffuseTransmissionProps(0.0, vec3f(0.0), 0.0);

  var outColor = vec4f(0.0);
  pbrShader(
    vec4f(positionInWorld, 1.0), normalInWorld, normalInWorld,
    mat3x3f(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0),
    get_raymarchingBaseColor(materialSID, 0u),
    get_raymarchingMetallic(materialSID, 0u),
    get_raymarchingRoughness(materialSID, 0u),
    occlusionProps,
    emissiveProps,
    get_raymarchingIor(materialSID, 0u),
    0.0,
    specularProps,
    volumeProps,
    clearcoatProps,
    anisotropyProps,
    sheenProps,
    iridescenceProps,
    diffuseTransmissionProps,
    0.0,
    &outColor
  );
  return outColor;
}
#endif // RN_USE_PBR
`;
  }
  static kF() {
    return `
#ifdef RN_USE_PBR
${PbrShaderityObjectGLSL.code}
vec4 raymarchingPbr(vec3 positionInWorld, vec3 normalInWorld) {
  uint materialSID = uint(u_currentComponentSIDs[0]);
  OcclusionProps occlusionProps;
  occlusionProps.occlusionTexture = vec4(1.0);
  occlusionProps.occlusionStrength = 1.0;
  EmissiveProps emissiveProps;
  emissiveProps.emissive = get_raymarchingEmissive(materialSID, 0u);
  emissiveProps.emissiveStrength = get_raymarchingEmissiveStrength(materialSID, 0u);
  SpecularProps specularProps;
  specularProps.specularWeight = get_raymarchingSpecularWeight(materialSID, 0u);
  specularProps.specularColor = get_raymarchingSpecularColor(materialSID, 0u);
  VolumeProps volumeProps;
  volumeProps.thickness = 0.0;
  volumeProps.attenuationColor = vec3(1.0);
  volumeProps.attenuationDistance = 1e20;
  ClearcoatProps clearcoatProps;
  clearcoatProps.clearcoat = 0.0;
  clearcoatProps.clearcoatRoughness = 0.0;
  clearcoatProps.clearcoatF0 = vec3(0.0);
  clearcoatProps.clearcoatF90 = vec3(0.0);
  clearcoatProps.clearcoatFresnel = vec3(0.0);
  clearcoatProps.clearcoatNormal_inTangent = vec3(0.0, 0.0, 1.0);
  clearcoatProps.clearcoatNormal_inWorld = normalInWorld;
  clearcoatProps.VdotNc = 0.0;
  AnisotropyProps anisotropyProps;
  anisotropyProps.anisotropy = 0.0;
  anisotropyProps.anisotropicT = vec3(0.0);
  anisotropyProps.anisotropicB = vec3(0.0);
  anisotropyProps.BdotV = 0.0;
  anisotropyProps.TdotV = 0.0;
  anisotropyProps.direction = vec2(0.0);
  SheenProps sheenProps;
  sheenProps.sheenColor = vec3(0.0);
  sheenProps.sheenRoughness = 0.0;
  sheenProps.albedoSheenScalingNdotV = 1.0;
  IridescenceProps iridescenceProps;
  iridescenceProps.iridescence = 0.0;
  iridescenceProps.iridescenceIor = 1.3;
  iridescenceProps.iridescenceThickness = 0.0;
  iridescenceProps.fresnelDielectric = vec3(0.0);
  iridescenceProps.fresnelMetal = vec3(0.0);
  DiffuseTransmissionProps diffuseTransmissionProps;
  diffuseTransmissionProps.diffuseTransmission = 0.0;
  diffuseTransmissionProps.diffuseTransmissionColor = vec3(0.0);
  diffuseTransmissionProps.diffuseTransmissionThickness = 0.0;

  vec4 outColor;
  pbrShader(
    vec4(positionInWorld, 1.0), normalInWorld, normalInWorld, mat3(1.0),
    get_raymarchingBaseColor(materialSID, 0u),
    get_raymarchingMetallic(materialSID, 0u),
    get_raymarchingRoughness(materialSID, 0u),
    occlusionProps,
    emissiveProps,
    get_raymarchingIor(materialSID, 0u),
    0.0,
    specularProps,
    volumeProps,
    clearcoatProps,
    anisotropyProps,
    sheenProps,
    iridescenceProps,
    diffuseTransmissionProps,
    0.0,
    outColor
  );
  return outColor;
}
#endif // RN_USE_PBR
`;
  }
  /**
   * Generates variable assignment statement with proper type declaration.
   * Creates appropriate syntax for both WebGL (GLSL) and WebGPU (WGSL) based on the current render backend.
   *
   * @param engine - The engine instance
   * @param varName - The name of the variable to declare
   * @param inputSocket - The socket containing type and default value information
   * @returns The variable assignment statement string
   */
  getAssignmentStatement(engine, varName, inputSocket) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const wgslTypeStr = inputSocket.compositionType.toWGSLType(inputSocket.componentType);
      const wgslInitialValue = inputSocket.compositionType.getWgslInitialValue(inputSocket.componentType);
      let rowStr2;
      if (wgslInitialValue === "unknown") {
        rowStr2 = `var ${varName}: ${wgslTypeStr};
`;
      } else {
        rowStr2 = `var ${varName}: ${wgslTypeStr} = ${wgslInitialValue};
`;
      }
      return rowStr2;
    }
    let glslTypeStr = inputSocket.compositionType.getGlslStr(inputSocket.componentType);
    if (glslTypeStr.startsWith("struct ")) {
      glslTypeStr = glslTypeStr.replace("struct ", "");
    }
    const glslInitialValue = inputSocket.compositionType.getGlslInitialValue(inputSocket.componentType);
    let rowStr;
    if (glslInitialValue === "unknown") {
      rowStr = `${glslTypeStr} ${varName};
`;
    } else {
      rowStr = `${glslTypeStr} ${varName} = ${glslInitialValue};
`;
    }
    return rowStr;
  }
  /**
   * Generates varying variable assignment statement for fragment/pixel shaders.
   * Creates code to read varying variables passed from vertex shader with proper type declaration.
   *
   * @param engine - The engine instance
   * @param varName - The name of the variable to declare
   * @param inputSocket - The socket containing type information
   * @param inputNode - The shader node that provides the varying variable
   * @returns The varying variable assignment statement string for fragment shader
   */
  getAssignmentVaryingStatementInPixelShader(engine, varName, inputSocket, inputNode, outputNameOfPrev) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const wgslTypeStr = inputSocket.compositionType.toWGSLType(inputSocket.componentType);
      const rowStr2 = `var ${varName}: ${wgslTypeStr} = input.${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${outputNameOfPrev};
`;
      return rowStr2;
    }
    const glslTypeStr = inputSocket.compositionType.getGlslStr(inputSocket.componentType);
    const rowStr = `${glslTypeStr} ${varName} = v_${inputNode.shaderFunctionName}_${inputNode.shaderNodeUid}_${outputNameOfPrev};
`;
    return rowStr;
  }
  getVertexShaderDefinitions(_engine) {
    return "";
  }
  getPixelShaderDefinitions(_engine) {
    return "";
  }
};
export {
  RaymarchingShaderPart
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvUmF5bWFyY2hpbmdTaGFkZXJQYXJ0LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvbXBvbmVudFR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB0eXBlIHsgQ29tcG9zaXRpb25UeXBlRW51bSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFJlbmRlckJhY2tlbmQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHR5cGUgeyBBYnN0cmFjdFNoYWRlck5vZGUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL21hdGVyaWFscy9jb3JlL0Fic3RyYWN0U2hhZGVyTm9kZSc7XG5pbXBvcnQgdHlwZSB7IFNvY2tldCwgU29ja2V0RGVmYXVsdFZhbHVlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9Tb2NrZXQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IFBiclNoYWRlcml0eU9iamVjdFdHU0xfIGZyb20gJy4uLy4uL3dlYmdwdS9zaGFkZXJpdHlfc2hhZGVycy9ub2Rlcy9QYnJTaGFkZXIud2dzbCc7XG5pbXBvcnQgUGJyU2hhZGVyaXR5T2JqZWN0R0xTTCBmcm9tICcuLi9zaGFkZXJpdHlfc2hhZGVycy9ub2Rlcy9QYnJTaGFkZXIuZ2xzbCc7XG5pbXBvcnQgeyBDb21tb25TaGFkZXJQYXJ0LCB0eXBlIFNoYWRpbmdTZWN0aW9uIH0gZnJvbSAnLi9Db21tb25TaGFkZXJQYXJ0JztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCBQYnJTaGFkZXJpdHlPYmplY3RXR1NMID1cbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBQYnJTaGFkZXJpdHlPYmplY3RXR1NMXyA6IHVuZGVmaW5lZDtcblxuLyoqXG4gKiBSYXltYXJjaGluZ1NoYWRlclBhcnQgaXMgYSBjbGFzcyB0aGF0IHByb3ZpZGVzIGNvbW1vbiBzaGFkZXIgZnVuY3Rpb25hbGl0eSBmb3IgYm90aCBXZWJHTCBhbmQgV2ViR1BVIHJlbmRlcmluZyBhcHByb2FjaGVzLlxuICogVGhpcyBjbGFzcyBoYW5kbGVzIHNoYWRlciBjb2RlIGdlbmVyYXRpb24sIHZlcnRleC9mcmFnbWVudCBzaGFkZXIgcHJlcmVxdWlzaXRlcywgYW5kIGNyb3NzLXBsYXRmb3JtIGNvbXBhdGliaWxpdHlcbiAqIGJldHdlZW4gV2ViR0wgYW5kIFdlYkdQVSBzaGFkZXIgbGFuZ3VhZ2VzIChHTFNMIGFuZCBXR1NMKS5cbiAqL1xuZXhwb3J0IGNsYXNzIFJheW1hcmNoaW5nU2hhZGVyUGFydCBleHRlbmRzIENvbW1vblNoYWRlclBhcnQge1xuICAvKipcbiAgICogR2VuZXJhdGVzIHRoZSBtYWluIGZ1bmN0aW9uIGJlZ2lubmluZyBjb2RlIGZvciB2ZXJ0ZXggb3IgZnJhZ21lbnQgc2hhZGVycy5cbiAgICogSGFuZGxlcyBkaWZmZXJlbmNlcyBiZXR3ZWVuIFdlYkdMIChHTFNMKSBhbmQgV2ViR1BVIChXR1NMKSBzaGFkZXIgbGFuZ3VhZ2VzLlxuICAgKlxuICAgKiBAcGFyYW0gaXNWZXJ0ZXhTdGFnZSAtIFRydWUgaWYgZ2VuZXJhdGluZyBjb2RlIGZvciB2ZXJ0ZXggc2hhZGVyLCBmYWxzZSBmb3IgZnJhZ21lbnQgc2hhZGVyXG4gICAqIEByZXR1cm5zIFRoZSBzaGFkZXIgY29kZSBzdHJpbmcgZm9yIHRoZSBtYWluIGZ1bmN0aW9uIGJlZ2lubmluZ1xuICAgKi9cbiAgZ2V0TWFpbkJlZ2luKGVuZ2luZTogRW5naW5lLCBpc1ZlcnRleFN0YWdlOiBib29sZWFuKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGlmIChpc1ZlcnRleFN0YWdlKSB7XG4gICAgICAgIGxldCBzdHIgPSBgXG52YXI8cHJpdmF0ZT4gb3V0cHV0IDogVmVydGV4T3V0cHV0O1xuQHZlcnRleFxuZm4gbWFpbihcbiAgQGJ1aWx0aW4odmVydGV4X2luZGV4KSB2ZXJ0ZXhJZHggOiB1MzIsXG4pIC0+IFZlcnRleE91dHB1dCB7XG4gIC8qIHNoYWRlcml0eTogQHtmdWxsc2NyZWVufSAqL1xuICByZXR1cm4gb3V0cHV0O1xufVxuYDtcbiAgICAgICAgcmV0dXJuIHN0cjtcbiAgICAgIH1cbiAgICAgIGxldCBzdHIgPSBgXG5mbiBtYXAocDogdmVjM2YpIC0+IGYzMiB7XG4gICAgZ19yYXlQb3NpdGlvbiA9IHA7XG4gICAgZ19kaXN0YW5jZSA9IDFlMjA7XG5gO1xuICAgICAgcmV0dXJuIHN0cjtcbiAgICB9XG5cbiAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgcmV0dXJuIGBcbnZvaWQgbWFpbigpIHtcbiAgLyogc2hhZGVyaXR5OiBAe2Z1bGxzY3JlZW59ICovXG59XG5gO1xuICAgIH1cbiAgICByZXR1cm4gYFxuZmxvYXQgbWFwKHZlYzMgcCl7XG4gICAgZ19yYXlQb3NpdGlvbiA9IHA7XG4gICAgZ19kaXN0YW5jZSA9IDFlMjA7XG4gIGA7XG4gIH1cblxuICBnZXQgaGFzU2hhZGluZ1NlY3Rpb24oKSB7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBnZXRTaGFkaW5nRnVuY3Rpb25OYW1lUHJlZml4KCkge1xuICAgIHJldHVybiAnc2hhZGUnO1xuICB9XG5cbiAgLyoqXG4gICAqIE9wZW5zIG9uZSBwZXItb2JqZWN0IHNoYWRpbmcgZnVuY3Rpb24gZW1pdHRlZCBmcm9tIHRoZSBncmFwaCBub2RlcyBvZiBhXG4gICAqIGNvbXBvbmVudCB0aGF0IGFyZSByZWFjaGFibGUgdG8gaXRzIE91dFNoYWRpbmdDb2xvciBub2RlLlxuICAgKi9cbiAgZ2V0U2hhZGluZ1NlY3Rpb25CZWdpbihlbmdpbmU6IEVuZ2luZSwgZnVuY3Rpb25OYW1lOiBzdHJpbmcpOiBzdHJpbmcge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICByZXR1cm4gYFxuZm4gJHtmdW5jdGlvbk5hbWV9KCkge1xuYDtcbiAgICB9XG4gICAgcmV0dXJuIGBcbnZvaWQgJHtmdW5jdGlvbk5hbWV9KCkge1xuYDtcbiAgfVxuXG4gIC8qKiBDbG9zZXMgdGhlIHNoYWRpbmcgZnVuY3Rpb24gb3BlbmVkIGJ5IGdldFNoYWRpbmdTZWN0aW9uQmVnaW4uICovXG4gIGdldFNoYWRpbmdTZWN0aW9uRW5kKF9lbmdpbmU6IEVuZ2luZSk6IHN0cmluZyB7XG4gICAgcmV0dXJuIGB9XG5gO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB0aGUgbWFpbiBmdW5jdGlvbiBlbmRpbmcgY29kZSBmb3IgdmVydGV4IG9yIGZyYWdtZW50IHNoYWRlcnMuXG4gICAqIEhhbmRsZXMgZGlmZmVyZW5jZXMgYmV0d2VlbiBXZWJHTCAoR0xTTCkgYW5kIFdlYkdQVSAoV0dTTCkgc2hhZGVyIGxhbmd1YWdlcy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGlzVmVydGV4U3RhZ2UgLSBUcnVlIGlmIGdlbmVyYXRpbmcgY29kZSBmb3IgdmVydGV4IHNoYWRlciwgZmFsc2UgZm9yIGZyYWdtZW50IHNoYWRlclxuICAgKiBAcGFyYW0gc2hhZGluZ1NlY3Rpb25zIC0gUGVyLW9iamVjdCBzaGFkaW5nIGZ1bmN0aW9ucyBzZWxlY3RlZCBieSB0aGUgaGl0IG9iamVjdCBpZFxuICAgKiBAcmV0dXJucyBUaGUgc2hhZGVyIGNvZGUgc3RyaW5nIGZvciB0aGUgbWFpbiBmdW5jdGlvbiBlbmRpbmdcbiAgICovXG4gIGdldE1haW5FbmQoZW5naW5lOiBFbmdpbmUsIGlzVmVydGV4U3RhZ2U6IGJvb2xlYW4sIHNoYWRpbmdTZWN0aW9ucz86IHJlYWRvbmx5IFNoYWRpbmdTZWN0aW9uW10pIHtcbiAgICBjb25zdCBzZWN0aW9ucyA9IHNoYWRpbmdTZWN0aW9ucyA/PyBbXTtcbiAgICBjb25zdCBzZWN0aW9uc0NvZGUgPSBzZWN0aW9uc1xuICAgICAgLm1hcChcbiAgICAgICAgc2VjdGlvbiA9PlxuICAgICAgICAgIHRoaXMuZ2V0U2hhZGluZ1NlY3Rpb25CZWdpbihlbmdpbmUsIHNlY3Rpb24uZnVuY3Rpb25OYW1lKSArIHNlY3Rpb24uYm9keSArIHRoaXMuZ2V0U2hhZGluZ1NlY3Rpb25FbmQoZW5naW5lKVxuICAgICAgKVxuICAgICAgLmpvaW4oJycpO1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgICByZXR1cm4gYFxuYDtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGZhbGxiYWNrQ29kZSA9IGBcbiAgICAgICNpZmRlZiBSTl9VU0VfUEJSXG4gICAgICAgIGNvbG9yID0gcmF5bWFyY2hpbmdQYnIocCwgbm9ybWFsKS5yZ2I7XG4gICAgICAjZWxzZVxuICAgICAgICBsZXQgbGlnaHRMaXN0ID0gZ2V0TGlnaHRMaXN0KHAsIGNhbWVyYVNJRCk7XG4gICAgICAgIGZvcih2YXIgbj0wdTsgbjxsaWdodExpc3QuY291bnQ7IG4rKyl7XG4gICAgICAgICAgbGV0IGxpZ2h0UmVmID0gZ2V0TGlnaHRSZWYobGlnaHRMaXN0LCBuKTtcbiAgICAgICAgICBsZXQgbGlnaHQgPSBnZXRMaWdodCh1MzIobGlnaHRSZWYueCksIHApO1xuICAgICAgICAgIGlmIChhbGwobGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9PSB2ZWMzZigwLjApKSkgeyBjb250aW51ZTsgfVxuICAgICAgICAgIGxldCBOZG90TCA9IG1heChkb3Qobm9ybWFsLCBsaWdodC5kaXJlY3Rpb24pLCAwLjApO1xuICAgICAgICAgIGNvbG9yICs9IGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgKiBOZG90TCAqIFJFQ0lQUk9DQUxfUEk7XG4gICAgICAgIH1cbiAgICAgICAgLy8gQW1iaWVudCBsaWdodHMgKGEgd2hpdGUgTGFtYmVydGlhbiBzdXJmYWNlLCBsaWtlIHRoZSBsaWdodHMgYWJvdmUpXG4gICAgICAgIGNvbG9yICs9IGdldF9hbWJpZW50TGlnaHRJbnRlbnNpdHkoMCwgMCk7XG4gICAgICAjZW5kaWYgLy8gUk5fVVNFX1BCUlxuYDtcbiAgICAgIGNvbnN0IGhpdFNoYWRpbmcgPVxuICAgICAgICBzZWN0aW9ucy5sZW5ndGggPT09IDBcbiAgICAgICAgICA/IGBcbiAgICB2YXIgY29sb3IgPSB2ZWMzZigwLjApO1xuJHtmYWxsYmFja0NvZGV9YFxuICAgICAgICAgIDogYFxuICAgIGdfaGl0UG9zaXRpb24gPSBwO1xuICAgIGdfaGl0Tm9ybWFsID0gbm9ybWFsO1xuICAgIGxldCBoaXRPYmplY3RJZCA9IGkzMihnX2hpdE9iamVjdElkICsgMC41KTtcbiAgICB2YXIgY29sb3IgPSB2ZWMzZigwLjApO1xuJHtzZWN0aW9uc1xuICAubWFwKFxuICAgIChzZWN0aW9uLCBpbmRleCkgPT5cbiAgICAgIGAgICAgJHtpbmRleCA9PT0gMCA/ICdpZicgOiAnZWxzZSBpZid9IChoaXRPYmplY3RJZCA9PSAke3NlY3Rpb24ub2JqZWN0SWR9KSB7XG4gICAgICAke3NlY3Rpb24uZnVuY3Rpb25OYW1lfSgpO1xuICAgICAgY29sb3IgPSBnX3NoYWRpbmdDb2xvci5yZ2I7XG4gICAgfVxuYFxuICApXG4gIC5qb2luKCcnKX0gICAgZWxzZSB7XG4ke2ZhbGxiYWNrQ29kZX0gICAgfVxuYDtcbiAgICAgIHJldHVybiBgXG4gIHJldHVybiBnX2Rpc3RhbmNlO1xufVxuZm4gY2FsY05vcm1hbChwOiB2ZWMzZikgLT4gdmVjM2Yge1xuICBsZXQgZSA9IHZlYzJmKDEuMCwtMS4wKSouMDAwNTtcbiAgcmV0dXJuIHZlYzNmKFxuICAgIG5vcm1hbGl6ZShcbiAgICAgIGUueHl5Km1hcChwK2UueHl5KStcbiAgICAgIGUueXl4Km1hcChwK2UueXl4KStcbiAgICAgIGUueXh5Km1hcChwK2UueXh5KStcbiAgICAgIGUueHh4Km1hcChwK2UueHh4KVxuICAgIClcbiAgKTtcbn1cbiR7c2VjdGlvbnNDb2RlfVxuc3RydWN0IEZyYWdtZW50T3V0cHV0IHtcbiAgQGxvY2F0aW9uKDApIGNvbG9yOiB2ZWM0PGYzMj4sXG4gIEBidWlsdGluKGZyYWdfZGVwdGgpIGRlcHRoOiBmMzIsXG59XG5cbnZhcjxwcml2YXRlPiBydDA6IHZlYzQ8ZjMyPiA9IHZlYzQ8ZjMyPigwLjAsIDAuMCwgMC4wLCAxLjApO1xuQGZyYWdtZW50XG5mbiBtYWluKFxuICBpbnB1dDogVmVydGV4T3V0cHV0LFxuKSAtPiBGcmFnbWVudE91dHB1dCB7XG4gIHZhciBvdXRwdXQ6IEZyYWdtZW50T3V0cHV0O1xuICBsZXQgY2FtZXJhU0lEID0gdW5pZm9ybURyYXdQYXJhbWV0ZXJzLmNhbWVyYVNJRDtcbiAgbGV0IHZpZXdNYXRyaXggPSBnZXRfdmlld01hdHJpeChjYW1lcmFTSUQpO1xuICBsZXQgcHJvamVjdGlvbk1hdHJpeCA9IGdldF9wcm9qZWN0aW9uTWF0cml4KGNhbWVyYVNJRCk7XG5cbiAgLy8gQ2FsY3VsYXRlIGludmVyc2UgbWF0cmljZXMgZm9yIHJheSBnZW5lcmF0aW9uXG4gIGxldCBpbnZWaWV3TWF0cml4ID0gaW52ZXJzZU1hdDQodmlld01hdHJpeCk7XG4gIGxldCBpbnZQcm9qZWN0aW9uTWF0cml4ID0gaW52ZXJzZU1hdDQocHJvamVjdGlvbk1hdHJpeCk7XG5cbiAgLy8gUmF5IG9yaWdpbiBpcyB0aGUgY2FtZXJhIHBvc2l0aW9uIGluIHdvcmxkIHNwYWNlIChleHRyYWN0ZWQgZnJvbSBpbnZlcnNlIHZpZXcgbWF0cml4KVxuICBsZXQgcm8gPSBpbnZWaWV3TWF0cml4WzNdLnh5ejtcblxuICAvLyBDYWxjdWxhdGUgcmF5IGRpcmVjdGlvbiBmcm9tIHNjcmVlbiBjb29yZGluYXRlc1xuICB2YXIgdXYgPSAoaW5wdXQudGV4Y29vcmRfMCAtIDAuNSkgKiAyLjA7IC8vIE5EQyBjb29yZGluYXRlcyAoLTEgdG8gMSlcbiAgdXYueSA9IC11di55OyAvLyBmbGlwIHkgY29vcmRpbmF0ZSBpbiBXZWJHUFUgYmVjYXVzZSBvZiB0aGUgY29vcmRpbmF0ZSBzeXN0ZW0gZGlmZmVyZW5jZSBiZXR3ZWVuIFdlYkdMIGFuZCBXZWJHUFVcbiAgLy8gVHJhbnNmb3JtIGZyb20gTkRDIHRvIHZpZXcgc3BhY2UgdXNpbmcgaW52ZXJzZSBwcm9qZWN0aW9uIG1hdHJpeFxuICBsZXQgcmF5Q2xpcCA9IHZlYzRmKHV2LCAtMS4wLCAxLjApO1xuICB2YXIgcmF5VmlldyA9IGludlByb2plY3Rpb25NYXRyaXggKiByYXlDbGlwO1xuICByYXlWaWV3ID0gdmVjNGYocmF5Vmlldy54eSwgLTEuMCwgMC4wKTsgLy8gU2V0IHogdG8gLTEgKGZvcndhcmQgZGlyZWN0aW9uIGluIHZpZXcgc3BhY2UpXG4gIC8vIFRyYW5zZm9ybSBmcm9tIHZpZXcgc3BhY2UgdG8gd29ybGQgc3BhY2VcbiAgbGV0IHJkID0gbm9ybWFsaXplKChpbnZWaWV3TWF0cml4ICogcmF5VmlldykueHl6KTtcblxuICAvLyBNYXJjaCB0aGUgZGlzdGFuY2UgZmllbGQgaW5zaWRlIHRoZSBjb25zZXJ2YXRpdmUgd29ybGQgQUFCQiBvZiB0aGUgU0RGIChzdXBwbGllZFxuICAvLyBwZXIgY29tcG9uZW50IGJ5IHRoZSBwaXBlbGluZSkuIFJheXMgdGhhdCBtaXNzIHRoZSBib3ggZXhpdCBpbW1lZGlhdGVseSBpbnN0ZWFkXG4gIC8vIG9mIHJ1bm5pbmcgdGhlIGZ1bGwgc3RlcCBidWRnZXQuIFRoZSBtYXJjaCBzdGFydHMgYXQgdGhlIGNhbWVyYSBwb3NpdGlvbjtcbiAgLy8gc3RhcnRpbmcgb25lIHVuaXQgYXdheSB1c2VkIHRvIHNraXAgc21hbGwgLyBuZWFyIFNERiBzaGFwZXMgZGVwZW5kaW5nIG9uIHRoZVxuICAvLyBjYW1lcmEgZGlzdGFuY2UuIFRoZSBzaGFkb3cgY2FtZXJhIHBhc3NlcyBhbHJlYWR5IHN0YXJ0IGF0IDAuXG4gIGxldCBhYWJiSW50ZXJ2YWwgPSByblJheUFhYmJJbnRlcnZhbChcbiAgICBybyxcbiAgICByZCxcbiAgICBnZXRfcmF5bWFyY2hBYWJiTWluKHVuaWZvcm1EcmF3UGFyYW1ldGVycy5tYXRlcmlhbFNpZCwgMHUpLFxuICAgIGdldF9yYXltYXJjaEFhYmJNYXgodW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkLCAwdSlcbiAgKTtcbiAgdmFyIGg6IGYzMiA9IDEuMDtcbiAgdmFyIHQ6IGYzMiA9IDAuMDtcbiAgaWYgKGFhYmJJbnRlcnZhbC5oaXRzKSB7XG4gICAgdCA9IG1heChhYWJiSW50ZXJ2YWwudEVudGVyLCAwLjApO1xuICAgIGZvcih2YXIgaT0wO2k8MjU2O2krKyl7XG4gICAgICBoPW1hcChybytyZCp0KTtcbiAgICAgIHQrPWg7XG4gICAgICBpZihoPC4wMSkgeyBicmVhazsgfVxuICAgICAgaWYodCA+IGFhYmJJbnRlcnZhbC50RXhpdCkgeyBoID0gMS4wOyBicmVhazsgfVxuICAgIH1cbiAgfVxuXG4gIGlmKGg8LjAxKXtcbiAgICBsZXQgcCA9IHJvK3JkKnQ7XG4gICAgbGV0IG5vcm1hbD1jYWxjTm9ybWFsKHApO1xuJHtoaXRTaGFkaW5nfVxuICAgIHJ0MD12ZWM0Zihwb3coY29sb3IsIHZlYzNmKDAuNDU0NSkpLDEuMCk7Ly8gR2FtbWEgY29ycmVjdGlvblxuXG4gICAgLy8gQ2FsY3VsYXRlIGRlcHRoIGZyb20gcmF5bWFyY2hpbmcgaGl0IHBvc2l0aW9uLiBIaXRzIGJleW9uZCB0aGUgY2FtZXJhJ3MgZmFyXG4gICAgLy8gcGxhbmUgYXJlIGNsYW1wZWQganVzdCBiZWxvdyB0aGUgY2xlYXJlZCBkZXB0aCAoMS4wKSwgd2hpY2ggdGhlIExFU1MgZGVwdGhcbiAgICAvLyB0ZXN0IHdvdWxkIG90aGVyd2lzZSByZWplY3QuIEdlb21ldHJ5IGJleW9uZCB0aGUgZmFyIHBsYW5lIGlzIGNsaXBwZWQgZHVyaW5nXG4gICAgLy8gcmFzdGVyaXphdGlvbiwgc28gaXQgY2Fubm90IGJlIGRlcHRoLW9yZGVyZWQgYWdhaW5zdCB0aGVzZSBoaXRzIGFueXdheS5cbiAgICBsZXQgY2xpcFBvcyA9IHByb2plY3Rpb25NYXRyaXggKiB2aWV3TWF0cml4ICogdmVjNGYocCwgMS4wKTtcbiAgICBvdXRwdXQuZGVwdGggPSBtaW4oY2xpcFBvcy56IC8gY2xpcFBvcy53LCAwLjk5OTk5OSk7IC8vIFdlYkdQVSBkZXB0aCByYW5nZSBpcyBbMCwgMV1cbiAgfWVsc2V7XG4gICAgLy8gVGhlIHJheSBtaXNzZWQgdGhlIFNERjogd3JpdGUgbmVpdGhlciBjb2xvciBub3IgZGVwdGgsIHNvIHRoZSBiYWNrZ3JvdW5kIGFuZFxuICAgIC8vIHRoZSBnZW9tZXRyeSBiZWhpbmQgdGhlIFNERiBzdGF5IGludGFjdC5cbiAgICBkaXNjYXJkO1xuICB9XG5cbiAgb3V0cHV0LmNvbG9yID0gcnQwO1xuICByZXR1cm4gb3V0cHV0O1xufVxuYDtcbiAgICB9XG5cbiAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgcmV0dXJuICcnO1xuICAgIH1cblxuICAgIGNvbnN0IGZhbGxiYWNrQ29kZSA9IGBcbiAgICAgICNpZmRlZiBSTl9VU0VfUEJSXG4gICAgICBjb2xvciA9IHJheW1hcmNoaW5nUGJyKHAsIG5vcm1hbCkucmdiO1xuICAgICAgI2Vsc2VcbiAgICAgIExpZ2h0TGlzdCBsaWdodExpc3QgPSBnZXRMaWdodExpc3QocCwgY2FtZXJhU0lEKTtcbiAgICAgIGZvciAoaW50IG4gPSAwOyBuIDwgbGlnaHRMaXN0LmNvdW50OyBuKyspIHtcbiAgICAgICAgaXZlYzIgbGlnaHRSZWYgPSBnZXRMaWdodFJlZihsaWdodExpc3QsIG4pO1xuICAgICAgICBMaWdodCBsaWdodCA9IGdldExpZ2h0KGxpZ2h0UmVmLngsIHApO1xuICAgICAgICBpZiAoYWxsKGVxdWFsKGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHksIHZlYzMoMC4wKSkpKSB7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgZmxvYXQgTmRvdEwgPSBtYXgoZG90KG5vcm1hbCwgbGlnaHQuZGlyZWN0aW9uKSwgMC4wKTtcbiAgICAgICAgY29sb3IgKz0gbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSAqIE5kb3RMICogUkVDSVBST0NBTF9QSTtcbiAgICAgIH1cbiAgICAgIC8vIEFtYmllbnQgbGlnaHRzIChhIHdoaXRlIExhbWJlcnRpYW4gc3VyZmFjZSwgbGlrZSB0aGUgbGlnaHRzIGFib3ZlKVxuICAgICAgY29sb3IgKz0gZ2V0X2FtYmllbnRMaWdodEludGVuc2l0eSgwdSwgMHUpO1xuICAgICAgI2VuZGlmIC8vIFJOX1VTRV9QQlJcbmA7XG4gICAgY29uc3QgaGl0U2hhZGluZyA9XG4gICAgICBzZWN0aW9ucy5sZW5ndGggPT09IDBcbiAgICAgICAgPyBgXG4gICAgdmVjMyBjb2xvciA9IHZlYzMoMC4wKTtcbiR7ZmFsbGJhY2tDb2RlfWBcbiAgICAgICAgOiBgXG4gICAgZ19oaXRQb3NpdGlvbiA9IHA7XG4gICAgZ19oaXROb3JtYWwgPSBub3JtYWw7XG4gICAgaW50IGhpdE9iamVjdElkID0gaW50KGdfaGl0T2JqZWN0SWQgKyAwLjUpO1xuICAgIHZlYzMgY29sb3IgPSB2ZWMzKDAuMCk7XG4ke3NlY3Rpb25zXG4gIC5tYXAoXG4gICAgKHNlY3Rpb24sIGluZGV4KSA9PlxuICAgICAgYCAgICAke2luZGV4ID09PSAwID8gJ2lmJyA6ICdlbHNlIGlmJ30gKGhpdE9iamVjdElkID09ICR7c2VjdGlvbi5vYmplY3RJZH0pIHtcbiAgICAgICR7c2VjdGlvbi5mdW5jdGlvbk5hbWV9KCk7XG4gICAgICBjb2xvciA9IGdfc2hhZGluZ0NvbG9yLnJnYjtcbiAgICB9XG5gXG4gIClcbiAgLmpvaW4oJycpfSAgICBlbHNlIHtcbiR7ZmFsbGJhY2tDb2RlfSAgICB9XG5gO1xuXG4gICAgcmV0dXJuIGBcbiAgcmV0dXJuIGdfZGlzdGFuY2U7XG59XG52ZWMzIGNhbGNOb3JtYWwodmVjMyBwKXtcbiAgdmVjMiBlPXZlYzIoMS4sLTEuKSouMDAwNTtcbiAgcmV0dXJuIG5vcm1hbGl6ZShcbiAgICAgIGUueHl5Km1hcChwK2UueHl5KStcbiAgICAgIGUueXl4Km1hcChwK2UueXl4KStcbiAgICAgIGUueXh5Km1hcChwK2UueXh5KStcbiAgICAgIGUueHh4Km1hcChwK2UueHh4KVxuICApO1xufVxuJHtzZWN0aW9uc0NvZGV9XG52b2lkIG1haW4oKSB7XG4gIHVpbnQgY2FtZXJhU0lEID0gdWludCh1X2N1cnJlbnRDb21wb25lbnRTSURzWy8qIHNoYWRlcml0eTogQHtXZWxsS25vd25Db21wb25lbnRUSURzLkNhbWVyYUNvbXBvbmVudFRJRH0gKi9dKTtcbiAgI2lmIGRlZmluZWQoV0VCR0wyX01VTFRJX1ZJRVcpICYmIGRlZmluZWQoUk5fSVNfVkVSVEVYX1NIQURFUilcbiAgICBjYW1lcmFTSUQgKz0gdWludChnbF9WaWV3SURfT1ZSKTtcbiAgI2VuZGlmXG4gICR7dGhpcy5nZXRNYXRlcmlhbFNJREZvcldlYkdMKCl9XG5cbiAgbWF0NCB2aWV3TWF0cml4ID0gZ2V0X3ZpZXdNYXRyaXgoY2FtZXJhU0lEKTtcbiAgbWF0NCBwcm9qZWN0aW9uTWF0cml4ID0gZ2V0X3Byb2plY3Rpb25NYXRyaXgoY2FtZXJhU0lEKTtcblxuICAvLyBDYWxjdWxhdGUgaW52ZXJzZSBtYXRyaWNlcyBmb3IgcmF5IGdlbmVyYXRpb25cbiAgbWF0NCBpbnZWaWV3TWF0cml4ID0gaW52ZXJzZSh2aWV3TWF0cml4KTtcbiAgbWF0NCBpbnZQcm9qZWN0aW9uTWF0cml4ID0gaW52ZXJzZShwcm9qZWN0aW9uTWF0cml4KTtcblxuICAvLyBSYXkgb3JpZ2luIGlzIHRoZSBjYW1lcmEgcG9zaXRpb24gaW4gd29ybGQgc3BhY2UgKGV4dHJhY3RlZCBmcm9tIGludmVyc2UgdmlldyBtYXRyaXgpXG4gIHZlYzMgcm8gPSBpbnZWaWV3TWF0cml4WzNdLnh5ejtcblxuICAvLyBDYWxjdWxhdGUgcmF5IGRpcmVjdGlvbiBmcm9tIHNjcmVlbiBjb29yZGluYXRlc1xuICB2ZWMyIHV2ID0gKHZfdGV4Y29vcmRfMCAtIDAuNSkgKiAyLjA7IC8vIE5EQyBjb29yZGluYXRlcyAoLTEgdG8gMSlcbiAgLy8gVHJhbnNmb3JtIGZyb20gTkRDIHRvIHZpZXcgc3BhY2UgdXNpbmcgaW52ZXJzZSBwcm9qZWN0aW9uIG1hdHJpeFxuICB2ZWM0IHJheUNsaXAgPSB2ZWM0KHV2LCAtMS4wLCAxLjApO1xuICB2ZWM0IHJheVZpZXcgPSBpbnZQcm9qZWN0aW9uTWF0cml4ICogcmF5Q2xpcDtcbiAgcmF5VmlldyA9IHZlYzQocmF5Vmlldy54eSwgLTEuMCwgMC4wKTsgLy8gU2V0IHogdG8gLTEgKGZvcndhcmQgZGlyZWN0aW9uIGluIHZpZXcgc3BhY2UpXG4gIC8vIFRyYW5zZm9ybSBmcm9tIHZpZXcgc3BhY2UgdG8gd29ybGQgc3BhY2VcbiAgdmVjMyByZCA9IG5vcm1hbGl6ZSgoaW52Vmlld01hdHJpeCAqIHJheVZpZXcpLnh5eik7XG5cbiAgLy8gTWFyY2ggdGhlIGRpc3RhbmNlIGZpZWxkIGluc2lkZSB0aGUgY29uc2VydmF0aXZlIHdvcmxkIEFBQkIgb2YgdGhlIFNERiAoc3VwcGxpZWRcbiAgLy8gcGVyIGNvbXBvbmVudCBieSB0aGUgcGlwZWxpbmUpLiBSYXlzIHRoYXQgbWlzcyB0aGUgYm94IGV4aXQgaW1tZWRpYXRlbHkgaW5zdGVhZFxuICAvLyBvZiBydW5uaW5nIHRoZSBmdWxsIHN0ZXAgYnVkZ2V0LiBUaGUgbWFyY2ggc3RhcnRzIGF0IHRoZSBjYW1lcmEgcG9zaXRpb247XG4gIC8vIHN0YXJ0aW5nIG9uZSB1bml0IGF3YXkgdXNlZCB0byBza2lwIHNtYWxsIC8gbmVhciBTREYgc2hhcGVzIGRlcGVuZGluZyBvbiB0aGVcbiAgLy8gY2FtZXJhIGRpc3RhbmNlLiBUaGUgc2hhZG93IGNhbWVyYSBwYXNzZXMgYWxyZWFkeSBzdGFydCBhdCAwLlxuICBmbG9hdCBhYWJiVEVudGVyO1xuICBmbG9hdCBhYWJiVEV4aXQ7XG4gIGJvb2wgYWFiYkhpdHMgPSByblJheUFhYmJJbnRlcnZhbChcbiAgICBybyxcbiAgICByZCxcbiAgICBnZXRfcmF5bWFyY2hBYWJiTWluKG1hdGVyaWFsU0lELCAwdSksXG4gICAgZ2V0X3JheW1hcmNoQWFiYk1heChtYXRlcmlhbFNJRCwgMHUpLFxuICAgIGFhYmJURW50ZXIsXG4gICAgYWFiYlRFeGl0XG4gICk7XG4gIGZsb2F0IGggPSAxLjA7XG4gIGZsb2F0IHQgPSAwLjA7XG4gIGlmIChhYWJiSGl0cykge1xuICAgIHQgPSBtYXgoYWFiYlRFbnRlciwgMC4wKTtcbiAgICBmb3IoaW50IGk9MDtpPDI1NjtpKyspe1xuICAgICAgaD1tYXAocm8rcmQqdCk7XG4gICAgICB0Kz1oO1xuICAgICAgaWYoaDwuMDEpYnJlYWs7XG4gICAgICBpZih0ID4gYWFiYlRFeGl0KSB7IGggPSAxLjA7IGJyZWFrOyB9XG4gICAgfVxuICB9XG5cbiAgaWYoaDwuMDEpe1xuICAgIHZlYzMgcD1ybytyZCp0O1xuICAgIHZlYzMgbm9ybWFsPWNhbGNOb3JtYWwocCk7XG4ke2hpdFNoYWRpbmd9XG4gICAgcnQwPXZlYzQocG93KGNvbG9yLCB2ZWMzKDAuNDU0NSkpLDEpOy8vIEdhbW1hIGNvcnJlY3Rpb25cblxuICAgIC8vIENhbGN1bGF0ZSBkZXB0aCBmcm9tIHJheW1hcmNoaW5nIGhpdCBwb3NpdGlvbi4gSGl0cyBiZXlvbmQgdGhlIGNhbWVyYSdzIGZhclxuICAgIC8vIHBsYW5lIGFyZSBjbGFtcGVkIGp1c3QgYmVsb3cgdGhlIGNsZWFyZWQgZGVwdGggKDEuMCksIHdoaWNoIHRoZSBMRVNTIGRlcHRoXG4gICAgLy8gdGVzdCB3b3VsZCBvdGhlcndpc2UgcmVqZWN0LiBHZW9tZXRyeSBiZXlvbmQgdGhlIGZhciBwbGFuZSBpcyBjbGlwcGVkIGR1cmluZ1xuICAgIC8vIHJhc3Rlcml6YXRpb24sIHNvIGl0IGNhbm5vdCBiZSBkZXB0aC1vcmRlcmVkIGFnYWluc3QgdGhlc2UgaGl0cyBhbnl3YXkuXG4gICAgdmVjNCBjbGlwUG9zID0gcHJvamVjdGlvbk1hdHJpeCAqIHZpZXdNYXRyaXggKiB2ZWM0KHAsIDEuMCk7XG4gICAgLy8gQ29udmVydCBmcm9tIE5EQyBbLTEsIDFdIHRvIGRlcHRoIGJ1ZmZlciByYW5nZSBbMCwgMV1cbiAgICBnbF9GcmFnRGVwdGggPSBtaW4oKGNsaXBQb3MueiAvIGNsaXBQb3MudykgKiAwLjUgKyAwLjUsIDAuOTk5OTk5KTtcbiAgfWVsc2V7XG4gICAgLy8gVGhlIHJheSBtaXNzZWQgdGhlIFNERjogd3JpdGUgbmVpdGhlciBjb2xvciBub3IgZGVwdGgsIHNvIHRoZSBiYWNrZ3JvdW5kIGFuZFxuICAgIC8vIHRoZSBnZW9tZXRyeSBiZWhpbmQgdGhlIFNERiBzdGF5IGludGFjdC5cbiAgICBkaXNjYXJkO1xuICB9XG59XG5gO1xuICB9XG5cbiAgZ2V0TWF0ZXJpYWxTSURGb3JXZWJHTCgpIHtcbiAgICByZXR1cm4gYFxuICB1aW50IG1hdGVyaWFsU0lEID0gdWludCh1X2N1cnJlbnRDb21wb25lbnRTSURzWzBdKTsgLy8gaW5kZXggMCBkYXRhIGlzIHRoZSBtYXRlcmlhbFNJRFxuYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdmVydGV4IHNoYWRlciBwcmVyZXF1aXNpdGVzIGZvciBSYXltYXJjaGluZyBzaGFkZXIuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBzaGFkZXJOb2RlcyAtIEFycmF5IG9mIHNoYWRlciBub2RlcyB1c2VkIHRvIGdlbmVyYXRlIHZhcnlpbmcgdmFyaWFibGVzIGZvciBSYXltYXJjaGluZyBzaGFkZXJcbiAgICogQHJldHVybnMgVGhlIGNvbXBsZXRlIHZlcnRleCBzaGFkZXIgcHJlcmVxdWlzaXRlcyBjb2RlIHN0cmluZyBmb3IgUmF5bWFyY2hpbmcgc2hhZGVyXG4gICAqL1xuICBnZXRWZXJ0ZXhQcmVyZXF1aXNpdGVzKGVuZ2luZTogRW5naW5lLCBfc2hhZGVyTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGxldCB2ZXJ0ZXhTaGFkZXJQcmVyZXF1aXNpdGVzID0gJyc7XG4gICAgICB2ZXJ0ZXhTaGFkZXJQcmVyZXF1aXNpdGVzICs9IGBcbi8qIHNoYWRlcml0eTogQHtkZWZpbml0aW9uc30gKi9cbiNkZWZpbmUgUk5fSVNfTk9ERV9TSEFERVJcbi8vIFNoYWRpbmcgcnVucyBvbmx5IGZvciBoaXQgcG9pbnRzIChub24tdW5pZm9ybSBjb250cm9sIGZsb3cpLCB3aGVyZSBXR1NMIGZvcmJpZHMgZGVyaXZhdGl2ZXMuXG4jZGVmaW5lIFJOX0RJU0FCTEVfU1BFQ1VMQVJfQUFcbiNkZWZpbmUgUk5fUkFZTUFSQ0hJTkdfU0hBRElOR1xuXG5zdHJ1Y3QgVmVydGV4T3V0cHV0IHtcbiAgQGJ1aWx0aW4ocG9zaXRpb24pIHBvc2l0aW9uIDogdmVjNDxmMzI+LFxuICBAbG9jYXRpb24oMCkgdGV4Y29vcmRfMCA6IHZlYzI8ZjMyPixcbn1cblxuLyogc2hhZGVyaXR5OiBAe3ByZXJlcXVpc2l0ZXN9ICovXG4vKiBzaGFkZXJpdHk6IEB7Z2V0dGVyc30gKi9cbi8qIHNoYWRlcml0eTogQHttYXRyaWNlc0dldHRlcnN9ICovXG5cbmA7XG4gICAgICByZXR1cm4gdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcztcbiAgICB9XG4gICAgLy8gV2ViR0xcbiAgICBsZXQgdmVydGV4U2hhZGVyUHJlcmVxdWlzaXRlcyA9ICcnO1xuICAgIHZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMgKz0gYFxuI3ZlcnNpb24gMzAwIGVzXG5wcmVjaXNpb24gaGlnaHAgZmxvYXQ7XG5wcmVjaXNpb24gaGlnaHAgaW50O1xuLyogc2hhZGVyaXR5OiBAe2RlZmluaXRpb25zfSAqL1xuI2RlZmluZSBSTl9JU19OT0RFX1NIQURFUlxuLy8gU2hhZGluZyBydW5zIG9ubHkgZm9yIGhpdCBwb2ludHMgKG5vbi11bmlmb3JtIGNvbnRyb2wgZmxvdyk7IGtlZXAgYm90aCBiYWNrZW5kcyBjb25zaXN0ZW50LlxuI2RlZmluZSBSTl9ESVNBQkxFX1NQRUNVTEFSX0FBXG4jZGVmaW5lIFJOX1JBWU1BUkNISU5HX1NIQURJTkdcbi8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuXG5vdXQgdmVjMiB2X3RleGNvb3JkXzA7XG4vKiBzaGFkZXJpdHk6IEB7Z2V0dGVyc30gKi9cbi8qIHNoYWRlcml0eTogQHttYXRyaWNlc0dldHRlcnN9ICovXG5gO1xuICAgIHJldHVybiB2ZXJ0ZXhTaGFkZXJQcmVyZXF1aXNpdGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBmcmFnbWVudC9waXhlbCBzaGFkZXIgcHJlcmVxdWlzaXRlcyBpbmNsdWRpbmcgZGVmaW5pdGlvbnMgYW5kIHZhcnlpbmcgdmFyaWFibGUgZGVjbGFyYXRpb25zLlxuICAgKiBDcmVhdGVzIGFwcHJvcHJpYXRlIGNvZGUgZm9yIGJvdGggV2ViR0wgKEdMU0wpIGFuZCBXZWJHUFUgKFdHU0wpIGJhc2VkIG9uIHRoZSBjdXJyZW50IHJlbmRlciBiYWNrZW5kLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gc2hhZGVyTm9kZXMgLSBBcnJheSBvZiBzaGFkZXIgbm9kZXMgdXNlZCB0byBnZW5lcmF0ZSB2YXJ5aW5nIHZhcmlhYmxlcyBmb3IgV2ViR1BVXG4gICAqIEByZXR1cm5zIFRoZSBjb21wbGV0ZSBmcmFnbWVudCBzaGFkZXIgcHJlcmVxdWlzaXRlcyBjb2RlIHN0cmluZ1xuICAgKi9cbiAgLyoqXG4gICAqIFRoZSBQQlIgc2hhZGVyIGZ1bmN0aW9uIGlzIGVtYmVkZGVkIGluIHRoZSBwcmVyZXF1aXNpdGVzIGJlbG93LiBUaGUgcmVzb2x2ZXJcbiAgICogc2tpcHMgdGhlIGR1cGxpY2F0ZSBkZWZpbml0aW9uIGVtaXR0ZWQgYnkgYSBQYnJTaGFkZXIgbm9kZSBpbiBhIHNoYWRpbmcgZ3JhcGguXG4gICAqL1xuICBnZXRFbWJlZGRlZFNoYWRlckZ1bmN0aW9uTmFtZXMoKTogcmVhZG9ubHkgc3RyaW5nW10ge1xuICAgIHJldHVybiBbJ3BiclNoYWRlciddO1xuICB9XG5cbiAgZ2V0UGl4ZWxQcmVyZXF1aXNpdGVzKGVuZ2luZTogRW5naW5lLCBfc2hhZGVyTm9kZXM6IEFic3RyYWN0U2hhZGVyTm9kZVtdKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIGxldCBwaXhlbFNoYWRlclByZXJlcXVpc2l0ZXMgPSAnJztcbiAgICAgIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArPSBgXG4vKiBzaGFkZXJpdHk6IEB7ZGVmaW5pdGlvbnN9ICovXG4jZGVmaW5lIFJOX0lTX05PREVfU0hBREVSXG4vLyBTaGFkaW5nIHJ1bnMgb25seSBmb3IgaGl0IHBvaW50cyAobm9uLXVuaWZvcm0gY29udHJvbCBmbG93KSwgd2hlcmUgV0dTTCBmb3JiaWRzIGRlcml2YXRpdmVzLlxuI2RlZmluZSBSTl9ESVNBQkxFX1NQRUNVTEFSX0FBXG4jZGVmaW5lIFJOX1JBWU1BUkNISU5HX1NIQURJTkdcblxuc3RydWN0IFZlcnRleE91dHB1dCB7XG4gIEBidWlsdGluKHBvc2l0aW9uKSBwb3NpdGlvbiA6IHZlYzQ8ZjMyPixcbiAgQGxvY2F0aW9uKDApIHRleGNvb3JkXzAgOiB2ZWMyPGYzMj4sXG59XG5cbi8qIHNoYWRlcml0eTogQHtwcmVyZXF1aXNpdGVzfSAqL1xuLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovXG4vKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqL1xuLyogc2hhZGVyaXR5OiBAe29wdGljYWxEZWZpbml0aW9ufSAqL1xuLyogc2hhZGVyaXR5OiBAe3NoYWRvd0RlZmluaXRpb259ICovXG4vKiBzaGFkZXJpdHk6IEB7cGJyRGVmaW5pdGlvbn0gKi9cbi8qIHNoYWRlcml0eTogQHtpYmxEZWZpbml0aW9ufSAqL1xudmFyPHByaXZhdGU+IGdfZGlzdGFuY2U6IGYzMiA9IDFlMjA7IC8vIGRpc3RhbmNlIHRvIHRoZSBzdXJmYWNlXG52YXI8cHJpdmF0ZT4gZ19yYXlQb3NpdGlvbjogdmVjMzxmMzI+ID0gdmVjM2YoMC4wLCAwLjAsIDAuMCk7XG52YXI8cHJpdmF0ZT4gZ19oaXRQb3NpdGlvbjogdmVjMzxmMzI+ID0gdmVjM2YoMC4wLCAwLjAsIDAuMCk7XG52YXI8cHJpdmF0ZT4gZ19oaXROb3JtYWw6IHZlYzM8ZjMyPiA9IHZlYzNmKDAuMCwgMC4wLCAxLjApO1xudmFyPHByaXZhdGU+IGdfaGl0T2JqZWN0SWQ6IGYzMiA9IDAuMDtcbnZhcjxwcml2YXRlPiBnX3NoYWRpbmdDb2xvcjogdmVjNDxmMzI+ID0gdmVjNGYoMC4wLCAwLjAsIDAuMCwgMS4wKTtcblxuZm4gcm90YXRlWChhbmdsZTogZjMyKSAtPiBtYXQzeDM8ZjMyPiB7XG4gIGxldCBjPWNvcyhhbmdsZSk7XG4gIGxldCBzPXNpbihhbmdsZSk7XG4gIHJldHVybiBtYXQzeDNmKFxuICAgICAgMS4sMC4sMC4sXG4gICAgICAwLixjLC1zLFxuICAgICAgMC4scyxjXG4gICk7XG59XG5cbmZuIHJvdGF0ZVkoYW5nbGU6IGYzMikgLT4gbWF0M3gzPGYzMj4ge1xuICBsZXQgYz1jb3MoYW5nbGUpO1xuICBsZXQgcz1zaW4oYW5nbGUpO1xuICByZXR1cm4gbWF0M3gzZihcbiAgICAgIGMsMC4scyxcbiAgICAgIDAuLDEuLDAuLFxuICAgICAgLXMsMC4sY1xuICApO1xufVxuXG5mbiByb3RhdGVaKGFuZ2xlOiBmMzIpIC0+IG1hdDN4MzxmMzI+IHtcbiAgbGV0IGM9Y29zKGFuZ2xlKTtcbiAgbGV0IHM9c2luKGFuZ2xlKTtcbiAgcmV0dXJuIG1hdDN4M2YoXG4gICAgICBjLC1zLDAuLFxuICAgICAgcyxjLDAuLFxuICAgICAgMC4sMC4sMS5cbiAgKTtcbn1cblxuZm4gcm90YXRlWFlaKGV1bGVyOiB2ZWMzPGYzMj4pIC0+IG1hdDN4MzxmMzI+IHtcbiAgcmV0dXJuIHJvdGF0ZVgoZXVsZXIueCkqcm90YXRlWShldWxlci55KSpyb3RhdGVaKGV1bGVyLnopO1xufVxuXG5mbiBjcmVhdGVUcmFuc2Zvcm1NYXRyaXgocG9zaXRpb246IHZlYzM8ZjMyPiwgcm90YXRpb246IHZlYzM8ZjMyPiwgc2NhbGU6IHZlYzM8ZjMyPikgLT4gbWF0NHg0PGYzMj4ge1xuICBsZXQgcm90ID0gcm90YXRlWFlaKHJvdGF0aW9uKTtcbiAgdmFyIHRyYW5zZm9ybSA9IG1hdDR4NGYoMS4wLCAwLjAsIDAuMCwgMC4wLCAwLjAsIDEuMCwgMC4wLCAwLjAsIDAuMCwgMC4wLCAxLjAsIDAuMCwgMC4wLCAwLjAsIDAuMCwgMS4wKTtcblxuICB0cmFuc2Zvcm1bMF0gPSB2ZWM0Zihyb3RbMF0qc2NhbGUueCwgdHJhbnNmb3JtWzBdLncpO1xuICB0cmFuc2Zvcm1bMV0gPSB2ZWM0Zihyb3RbMV0qc2NhbGUueSwgdHJhbnNmb3JtWzFdLncpO1xuICB0cmFuc2Zvcm1bMl0gPSB2ZWM0Zihyb3RbMl0qc2NhbGUueiwgdHJhbnNmb3JtWzJdLncpO1xuXG4gIHRyYW5zZm9ybVszXSA9IHZlYzRmKHBvc2l0aW9uLCB0cmFuc2Zvcm1bM10udyk7XG5cbiAgcmV0dXJuIHRyYW5zZm9ybTtcbn1cblxuZm4gaW52ZXJzZVRyYW5zZm9ybShtOiBtYXQ0eDQ8ZjMyPikgLT4gbWF0NHg0PGYzMj4ge1xuICAvLyBGb3IgTSA9IFIgKiBTLCB0aGUgaW52ZXJzZSBpcyBNXigtMSkgPSBTXigtMSkgKiBSXlRcbiAgLy8gRWFjaCBjb2x1bW4gb2YgTSBoYXMgbGVuZ3RoIHNbaV0sIHNvIDEvc1tpXV4yID0gMS9kb3QobVtpXSwgbVtpXSlcbiAgbGV0IGludlNxTGVuID0gdmVjM2YoXG4gICAgICAxLjAgLyBkb3QobVswXS54eXosIG1bMF0ueHl6KSxcbiAgICAgIDEuMCAvIGRvdChtWzFdLnh5eiwgbVsxXS54eXopLFxuICAgICAgMS4wIC8gZG90KG1bMl0ueHl6LCBtWzJdLnh5eilcbiAgKTtcblxuICBsZXQgaW52X3JvdF9zY2FsZSA9IG1hdDN4M2YoXG4gICAgICB2ZWMzZihtWzBdLngsIG1bMV0ueCwgbVsyXS54KSAqIGludlNxTGVuLFxuICAgICAgdmVjM2YobVswXS55LCBtWzFdLnksIG1bMl0ueSkgKiBpbnZTcUxlbixcbiAgICAgIHZlYzNmKG1bMF0ueiwgbVsxXS56LCBtWzJdLnopICogaW52U3FMZW5cbiAgKTtcblxuICBsZXQgaW52X3RyYW5zbGF0aW9uID0gLShpbnZfcm90X3NjYWxlICogbVszXS54eXopO1xuXG4gIHZhciBpbnYgPSBtYXQ0eDRmKDEuMCwgMC4wLCAwLjAsIDAuMCwgMC4wLCAxLjAsIDAuMCwgMC4wLCAwLjAsIDAuMCwgMS4wLCAwLjAsIDAuMCwgMC4wLCAwLjAsIDEuMCk7XG4gIGludlswXSA9IHZlYzRmKGludl9yb3Rfc2NhbGVbMF0sIGludlswXS53KTtcbiAgaW52WzFdID0gdmVjNGYoaW52X3JvdF9zY2FsZVsxXSwgaW52WzFdLncpO1xuICBpbnZbMl0gPSB2ZWM0ZihpbnZfcm90X3NjYWxlWzJdLCBpbnZbMl0udyk7XG4gIGludlszXSA9IHZlYzRmKGludl90cmFuc2xhdGlvbiwgaW52WzNdLncpO1xuXG4gIHJldHVybiBpbnY7XG59XG5cbmZuIGludmVyc2VNYXQ0KG06IG1hdDR4NDxmMzI+KSAtPiBtYXQ0eDQ8ZjMyPiB7XG4gIGxldCBhMDAgPSBtWzBdWzBdOyBsZXQgYTAxID0gbVswXVsxXTsgbGV0IGEwMiA9IG1bMF1bMl07IGxldCBhMDMgPSBtWzBdWzNdO1xuICBsZXQgYTEwID0gbVsxXVswXTsgbGV0IGExMSA9IG1bMV1bMV07IGxldCBhMTIgPSBtWzFdWzJdOyBsZXQgYTEzID0gbVsxXVszXTtcbiAgbGV0IGEyMCA9IG1bMl1bMF07IGxldCBhMjEgPSBtWzJdWzFdOyBsZXQgYTIyID0gbVsyXVsyXTsgbGV0IGEyMyA9IG1bMl1bM107XG4gIGxldCBhMzAgPSBtWzNdWzBdOyBsZXQgYTMxID0gbVszXVsxXTsgbGV0IGEzMiA9IG1bM11bMl07IGxldCBhMzMgPSBtWzNdWzNdO1xuXG4gIGxldCBiMDAgPSBhMDAgKiBhMTEgLSBhMDEgKiBhMTA7XG4gIGxldCBiMDEgPSBhMDAgKiBhMTIgLSBhMDIgKiBhMTA7XG4gIGxldCBiMDIgPSBhMDAgKiBhMTMgLSBhMDMgKiBhMTA7XG4gIGxldCBiMDMgPSBhMDEgKiBhMTIgLSBhMDIgKiBhMTE7XG4gIGxldCBiMDQgPSBhMDEgKiBhMTMgLSBhMDMgKiBhMTE7XG4gIGxldCBiMDUgPSBhMDIgKiBhMTMgLSBhMDMgKiBhMTI7XG4gIGxldCBiMDYgPSBhMjAgKiBhMzEgLSBhMjEgKiBhMzA7XG4gIGxldCBiMDcgPSBhMjAgKiBhMzIgLSBhMjIgKiBhMzA7XG4gIGxldCBiMDggPSBhMjAgKiBhMzMgLSBhMjMgKiBhMzA7XG4gIGxldCBiMDkgPSBhMjEgKiBhMzIgLSBhMjIgKiBhMzE7XG4gIGxldCBiMTAgPSBhMjEgKiBhMzMgLSBhMjMgKiBhMzE7XG4gIGxldCBiMTEgPSBhMjIgKiBhMzMgLSBhMjMgKiBhMzI7XG5cbiAgbGV0IGRldCA9IGIwMCAqIGIxMSAtIGIwMSAqIGIxMCArIGIwMiAqIGIwOSArIGIwMyAqIGIwOCAtIGIwNCAqIGIwNyArIGIwNSAqIGIwNjtcbiAgbGV0IGludkRldCA9IDEuMCAvIGRldDtcblxuICByZXR1cm4gbWF0NHg0ZihcbiAgICB2ZWM0ZihcbiAgICAgIChhMTEgKiBiMTEgLSBhMTIgKiBiMTAgKyBhMTMgKiBiMDkpICogaW52RGV0LFxuICAgICAgKGEwMiAqIGIxMCAtIGEwMSAqIGIxMSAtIGEwMyAqIGIwOSkgKiBpbnZEZXQsXG4gICAgICAoYTMxICogYjA1IC0gYTMyICogYjA0ICsgYTMzICogYjAzKSAqIGludkRldCxcbiAgICAgIChhMjIgKiBiMDQgLSBhMjEgKiBiMDUgLSBhMjMgKiBiMDMpICogaW52RGV0XG4gICAgKSxcbiAgICB2ZWM0ZihcbiAgICAgIChhMTIgKiBiMDggLSBhMTAgKiBiMTEgLSBhMTMgKiBiMDcpICogaW52RGV0LFxuICAgICAgKGEwMCAqIGIxMSAtIGEwMiAqIGIwOCArIGEwMyAqIGIwNykgKiBpbnZEZXQsXG4gICAgICAoYTMyICogYjAyIC0gYTMwICogYjA1IC0gYTMzICogYjAxKSAqIGludkRldCxcbiAgICAgIChhMjAgKiBiMDUgLSBhMjIgKiBiMDIgKyBhMjMgKiBiMDEpICogaW52RGV0XG4gICAgKSxcbiAgICB2ZWM0ZihcbiAgICAgIChhMTAgKiBiMTAgLSBhMTEgKiBiMDggKyBhMTMgKiBiMDYpICogaW52RGV0LFxuICAgICAgKGEwMSAqIGIwOCAtIGEwMCAqIGIxMCAtIGEwMyAqIGIwNikgKiBpbnZEZXQsXG4gICAgICAoYTMwICogYjA0IC0gYTMxICogYjAyICsgYTMzICogYjAwKSAqIGludkRldCxcbiAgICAgIChhMjEgKiBiMDIgLSBhMjAgKiBiMDQgLSBhMjMgKiBiMDApICogaW52RGV0XG4gICAgKSxcbiAgICB2ZWM0ZihcbiAgICAgIChhMTEgKiBiMDcgLSBhMTAgKiBiMDkgLSBhMTIgKiBiMDYpICogaW52RGV0LFxuICAgICAgKGEwMCAqIGIwOSAtIGEwMSAqIGIwNyArIGEwMiAqIGIwNikgKiBpbnZEZXQsXG4gICAgICAoYTMxICogYjAxIC0gYTMwICogYjAzIC0gYTMyICogYjAwKSAqIGludkRldCxcbiAgICAgIChhMjAgKiBiMDMgLSBhMjEgKiBiMDEgKyBhMjIgKiBiMDApICogaW52RGV0XG4gICAgKVxuICApO1xufVxuXG4vLyBDb25zZXJ2YXRpdmUgbG9jYWwtdG8td29ybGQgc2NhbGUgb2YgYW4gU0RGIGNvbXBvbmVudCB3b3JsZCBtYXRyaXguIFRoZSBTREYgZ3JhcGggaXNcbi8vIGV2YWx1YXRlZCBpbiB0aGUgc3BhY2UgcHJvZHVjZWQgYnkgU2RBcHBseVdvcmxkTWF0cml4ICh0aGUgY29tcG9uZW50J3MgbG9jYWwgc3BhY2UpLFxuLy8gc28gaXRzIGRpc3RhbmNlIGhhcyB0byBiZSBtdWx0aXBsaWVkIGJ5IGEgbG93ZXIgYm91bmQgb2YgdGhlIHNtYWxsZXN0IHNpbmd1bGFyIHZhbHVlXG4vLyBvZiB0aGUgd29ybGQgbWF0cml4IHRvIGJlY29tZSBhIHZhbGlkIHdvcmxkLXNwYWNlIHJheSBtYXJjaGluZyBzdGVwLiBXaXRob3V0IGl0LFxuLy8gc2NhbGluZyBhbiBlbnRpdHkgYmVsb3cgMSBtYWtlcyBzcGhlcmUgdHJhY2luZyBvdmVyc2hvb3QgdGhlIHN1cmZhY2UuXG5mbiByblJheW1hcmNoRGlzdGFuY2VTY2FsZSh3b3JsZE1hdHJpeDogbWF0NHg0PGYzMj4pIC0+IGYzMiB7XG4gIGxldCBheGlzWCA9IHdvcmxkTWF0cml4WzBdLnh5ejtcbiAgbGV0IGF4aXNZID0gd29ybGRNYXRyaXhbMV0ueHl6O1xuICBsZXQgYXhpc1ogPSB3b3JsZE1hdHJpeFsyXS54eXo7XG4gIGxldCBsZW5YID0gbGVuZ3RoKGF4aXNYKTtcbiAgbGV0IGxlblkgPSBsZW5ndGgoYXhpc1kpO1xuICBsZXQgbGVuWiA9IGxlbmd0aChheGlzWik7XG4gIGxldCBvcnRob0Vycm9yID0gYWJzKGRvdChheGlzWCwgYXhpc1kpKSArIGFicyhkb3QoYXhpc1gsIGF4aXNaKSkgKyBhYnMoZG90KGF4aXNZLCBheGlzWikpO1xuICBsZXQgb3J0aG9Ub2xlcmFuY2UgPSAwLjAwMDEgKiAobGVuWCAqIGxlblkgKyBsZW5YICogbGVuWiArIGxlblkgKiBsZW5aKTtcbiAgaWYgKG9ydGhvRXJyb3IgPD0gb3J0aG9Ub2xlcmFuY2UpIHtcbiAgICAvLyBBIHJvdGF0aW9uIGFuZCBhIChub24tdW5pZm9ybSkgc2NhbGU6IHRoZSBjb2x1bW4gbGVuZ3RocyBhcmUgdGhlIHNpbmd1bGFyIHZhbHVlcy5cbiAgICByZXR1cm4gbWluKGxlblgsIG1pbihsZW5ZLCBsZW5aKSk7XG4gIH1cbiAgLy8gQSBzaGVhcmVkIHdvcmxkIG1hdHJpeCAoYSBub24tdW5pZm9ybWx5IHNjYWxlZCBwYXJlbnQgd2l0aCBhIHJvdGF0ZWQgY2hpbGQpOlxuICAvLyAxIC8gfHxNXi0xfHxfRiBpcyBhIGxvd2VyIGJvdW5kIG9mIHRoZSBzbWFsbGVzdCBzaW5ndWxhciB2YWx1ZSBvZiBNLlxuICBsZXQgaW52ZXJzZU1hdHJpeCA9IGludmVyc2VNYXQ0KHdvcmxkTWF0cml4KTtcbiAgbGV0IGNvbHVtbjAgPSBpbnZlcnNlTWF0cml4WzBdLnh5ejtcbiAgbGV0IGNvbHVtbjEgPSBpbnZlcnNlTWF0cml4WzFdLnh5ejtcbiAgbGV0IGNvbHVtbjIgPSBpbnZlcnNlTWF0cml4WzJdLnh5ejtcbiAgbGV0IGZyb2Jlbml1c1NxID0gZG90KGNvbHVtbjAsIGNvbHVtbjApICsgZG90KGNvbHVtbjEsIGNvbHVtbjEpICsgZG90KGNvbHVtbjIsIGNvbHVtbjIpO1xuICByZXR1cm4gMS4wIC8gc3FydChtYXgoZnJvYmVuaXVzU3EsIDAuMDAwMDAwMDEpKTtcbn1cblxuc3RydWN0IFJuUmF5QWFiYkludGVydmFsIHtcbiAgdEVudGVyOiBmMzIsXG4gIHRFeGl0OiBmMzIsXG4gIGhpdHM6IGJvb2wsXG59XG5cbi8vIFJheSBpbnRlcnZhbCBpbnNpZGUgYW4gYXhpcy1hbGlnbmVkIGJveCAoYSBjb25zZXJ2YXRpdmUgY3VsbGluZyBib3VuZCBmb3IgdGhlIFNERikuXG5mbiByblJheUFhYmJJbnRlcnZhbChyYXlPcmlnaW46IHZlYzNmLCByYXlEaXJlY3Rpb246IHZlYzNmLCBib3VuZHNNaW46IHZlYzNmLCBib3VuZHNNYXg6IHZlYzNmKSAtPiBSblJheUFhYmJJbnRlcnZhbCB7XG4gIHZhciBpbnRlcnZhbDogUm5SYXlBYWJiSW50ZXJ2YWw7XG4gIGludGVydmFsLnRFbnRlciA9IDAuMDtcbiAgaW50ZXJ2YWwudEV4aXQgPSAxZTIwO1xuICBpbnRlcnZhbC5oaXRzID0gdHJ1ZTtcbiAgZm9yICh2YXIgaSA9IDB1OyBpIDwgM3U7IGkrKykge1xuICAgIGxldCBvcmlnaW4gPSByYXlPcmlnaW5baV07XG4gICAgbGV0IGRpcmVjdGlvbiA9IHJheURpcmVjdGlvbltpXTtcbiAgICBsZXQgbWluaW11bSA9IGJvdW5kc01pbltpXTtcbiAgICBsZXQgbWF4aW11bSA9IGJvdW5kc01heFtpXTtcbiAgICBpZiAoYWJzKGRpcmVjdGlvbikgPCAwLjAwMDAwMDAxKSB7XG4gICAgICBpZiAob3JpZ2luIDwgbWluaW11bSB8fCBvcmlnaW4gPiBtYXhpbXVtKSB7XG4gICAgICAgIGludGVydmFsLmhpdHMgPSBmYWxzZTtcbiAgICAgICAgcmV0dXJuIGludGVydmFsO1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICBsZXQgaW52ZXJzZSA9IDEuMCAvIGRpcmVjdGlvbjtcbiAgICAgIHZhciB0TmVhciA9IChtaW5pbXVtIC0gb3JpZ2luKSAqIGludmVyc2U7XG4gICAgICB2YXIgdEZhciA9IChtYXhpbXVtIC0gb3JpZ2luKSAqIGludmVyc2U7XG4gICAgICBpZiAodE5lYXIgPiB0RmFyKSB7XG4gICAgICAgIGxldCB0bXAgPSB0TmVhcjtcbiAgICAgICAgdE5lYXIgPSB0RmFyO1xuICAgICAgICB0RmFyID0gdG1wO1xuICAgICAgfVxuICAgICAgaW50ZXJ2YWwudEVudGVyID0gbWF4KGludGVydmFsLnRFbnRlciwgdE5lYXIpO1xuICAgICAgaW50ZXJ2YWwudEV4aXQgPSBtaW4oaW50ZXJ2YWwudEV4aXQsIHRGYXIpO1xuICAgICAgaWYgKGludGVydmFsLnRFbnRlciA+IGludGVydmFsLnRFeGl0KSB7XG4gICAgICAgIGludGVydmFsLmhpdHMgPSBmYWxzZTtcbiAgICAgICAgcmV0dXJuIGludGVydmFsO1xuICAgICAgfVxuICAgIH1cbiAgfVxuICBpZiAoaW50ZXJ2YWwudEV4aXQgPCAwLjApIHtcbiAgICBpbnRlcnZhbC5oaXRzID0gZmFsc2U7XG4gIH1cbiAgcmV0dXJuIGludGVydmFsO1xufVxuYDtcbiAgICAgIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArPSBSYXltYXJjaGluZ1NoYWRlclBhcnQuX19nZXRQYnJGdW5jdGlvbnNXR1NMKCk7XG4gICAgICByZXR1cm4gcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzO1xuICAgIH1cbiAgICBsZXQgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzID0gJyc7XG4gICAgcGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzICs9IGBcbiN2ZXJzaW9uIDMwMCBlc1xucHJlY2lzaW9uIGhpZ2hwIGZsb2F0O1xucHJlY2lzaW9uIGhpZ2hwIGludDtcbi8qIHNoYWRlcml0eTogQHtkZWZpbml0aW9uc30gKi9cbiNkZWZpbmUgUk5fSVNfTk9ERV9TSEFERVJcbi8vIFNoYWRpbmcgcnVucyBvbmx5IGZvciBoaXQgcG9pbnRzIChub24tdW5pZm9ybSBjb250cm9sIGZsb3cpOyBrZWVwIGJvdGggYmFja2VuZHMgY29uc2lzdGVudC5cbiNkZWZpbmUgUk5fRElTQUJMRV9TUEVDVUxBUl9BQVxuI2RlZmluZSBSTl9SQVlNQVJDSElOR19TSEFESU5HXG4vKiBzaGFkZXJpdHk6IEB7cHJlcmVxdWlzaXRlc30gKi9cbmluIHZlYzIgdl90ZXhjb29yZF8wO1xuLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovXG4vKiBzaGFkZXJpdHk6IEB7bWF0cmljZXNHZXR0ZXJzfSAqL1xuLyogc2hhZGVyaXR5OiBAe29wdGljYWxEZWZpbml0aW9ufSAqL1xuLyogc2hhZGVyaXR5OiBAe3NoYWRvd0RlZmluaXRpb259ICovXG4vKiBzaGFkZXJpdHk6IEB7cGJyRGVmaW5pdGlvbn0gKi9cbi8qIHNoYWRlcml0eTogQHtpYmxEZWZpbml0aW9ufSAqL1xubGF5b3V0KGxvY2F0aW9uID0gMCkgb3V0IHZlYzQgcnQwO1xuZmxvYXQgZ19kaXN0YW5jZSA9IDFlMjA7IC8vIGRpc3RhbmNlIHRvIHRoZSBzdXJmYWNlXG52ZWMzIGdfcmF5UG9zaXRpb24gPSB2ZWMzKDAsMCwwKTtcbnZlYzMgZ19oaXRQb3NpdGlvbiA9IHZlYzMoMC4wKTtcbnZlYzMgZ19oaXROb3JtYWwgPSB2ZWMzKDAuMCwgMC4wLCAxLjApO1xuZmxvYXQgZ19oaXRPYmplY3RJZCA9IDAuMDtcbnZlYzQgZ19zaGFkaW5nQ29sb3IgPSB2ZWM0KDAuMCwgMC4wLCAwLjAsIDEuMCk7XG5cbm1hdDMgcm90YXRlWChmbG9hdCBhbmdsZSl7XG4gICAgZmxvYXQgYz1jb3MoYW5nbGUpO1xuICAgIGZsb2F0IHM9c2luKGFuZ2xlKTtcbiAgICByZXR1cm4gbWF0MyhcbiAgICAgICAgMS4sMC4sMC4sXG4gICAgICAgIDAuLGMsLXMsXG4gICAgICAgIDAuLHMsY1xuICAgICk7XG59XG5cbm1hdDMgcm90YXRlWShmbG9hdCBhbmdsZSl7XG4gICAgZmxvYXQgYz1jb3MoYW5nbGUpO1xuICAgIGZsb2F0IHM9c2luKGFuZ2xlKTtcbiAgICByZXR1cm4gbWF0MyhcbiAgICAgICAgYywwLixzLFxuICAgICAgICAwLiwxLiwwLixcbiAgICAgICAgLXMsMC4sY1xuICAgICk7XG59XG5cbm1hdDMgcm90YXRlWihmbG9hdCBhbmdsZSl7XG4gICAgZmxvYXQgYz1jb3MoYW5nbGUpO1xuICAgIGZsb2F0IHM9c2luKGFuZ2xlKTtcbiAgICByZXR1cm4gbWF0MyhcbiAgICAgICAgYywtcywwLixcbiAgICAgICAgcyxjLDAuLFxuICAgICAgICAwLiwwLiwxLlxuICAgICk7XG59XG5cbm1hdDMgcm90YXRlWFlaKHZlYzMgZXVsZXIpe1xuICAgIHJldHVybiByb3RhdGVYKGV1bGVyLngpKnJvdGF0ZVkoZXVsZXIueSkqcm90YXRlWihldWxlci56KTtcbn1cblxubWF0NCBjcmVhdGVUcmFuc2Zvcm1NYXRyaXgodmVjMyBwb3NpdGlvbix2ZWMzIHJvdGF0aW9uLHZlYzMgc2NhbGUpe1xuICAgIG1hdDMgcm90PXJvdGF0ZVhZWihyb3RhdGlvbik7XG4gICAgbWF0NCB0cmFuc2Zvcm09bWF0NCgxLik7XG5cbiAgICB0cmFuc2Zvcm1bMF0ueHl6PXJvdFswXSpzY2FsZS54O1xuICAgIHRyYW5zZm9ybVsxXS54eXo9cm90WzFdKnNjYWxlLnk7XG4gICAgdHJhbnNmb3JtWzJdLnh5ej1yb3RbMl0qc2NhbGUuejtcblxuICAgIHRyYW5zZm9ybVszXS54eXo9cG9zaXRpb247XG5cbiAgICByZXR1cm4gdHJhbnNmb3JtO1xufVxuXG5tYXQ0IGludmVyc2VUcmFuc2Zvcm0obWF0NCBtKXtcbiAgICAvLyBGb3IgTSA9IFIgKiBTLCB0aGUgaW52ZXJzZSBpcyBNXigtMSkgPSBTXigtMSkgKiBSXlRcbiAgICAvLyBFYWNoIGNvbHVtbiBvZiBNIGhhcyBsZW5ndGggc1tpXSwgc28gMS9zW2ldXjIgPSAxL2RvdChtW2ldLCBtW2ldKVxuICAgIHZlYzMgaW52U3FMZW4gPSB2ZWMzKFxuICAgICAgICAxLjAgLyBkb3QobVswXS54eXosIG1bMF0ueHl6KSxcbiAgICAgICAgMS4wIC8gZG90KG1bMV0ueHl6LCBtWzFdLnh5eiksXG4gICAgICAgIDEuMCAvIGRvdChtWzJdLnh5eiwgbVsyXS54eXopXG4gICAgKTtcblxuICAgIG1hdDMgaW52X3JvdF9zY2FsZT1tYXQzKFxuICAgICAgICB2ZWMzKG1bMF0ueCxtWzFdLngsbVsyXS54KSAqIGludlNxTGVuLFxuICAgICAgICB2ZWMzKG1bMF0ueSxtWzFdLnksbVsyXS55KSAqIGludlNxTGVuLFxuICAgICAgICB2ZWMzKG1bMF0ueixtWzFdLnosbVsyXS56KSAqIGludlNxTGVuXG4gICAgKTtcblxuICAgIHZlYzMgaW52X3RyYW5zbGF0aW9uPS1pbnZfcm90X3NjYWxlKm1bM10ueHl6O1xuXG4gICAgbWF0NCBpbnY9bWF0NCgxLik7XG4gICAgaW52WzBdLnh5ej1pbnZfcm90X3NjYWxlWzBdO1xuICAgIGludlsxXS54eXo9aW52X3JvdF9zY2FsZVsxXTtcbiAgICBpbnZbMl0ueHl6PWludl9yb3Rfc2NhbGVbMl07XG4gICAgaW52WzNdLnh5ej1pbnZfdHJhbnNsYXRpb247XG5cbiAgICByZXR1cm4gaW52O1xufVxuXG4vLyBDb25zZXJ2YXRpdmUgbG9jYWwtdG8td29ybGQgc2NhbGUgb2YgYW4gU0RGIGNvbXBvbmVudCB3b3JsZCBtYXRyaXguIFRoZSBTREYgZ3JhcGggaXNcbi8vIGV2YWx1YXRlZCBpbiB0aGUgc3BhY2UgcHJvZHVjZWQgYnkgU2RBcHBseVdvcmxkTWF0cml4ICh0aGUgY29tcG9uZW50J3MgbG9jYWwgc3BhY2UpLFxuLy8gc28gaXRzIGRpc3RhbmNlIGhhcyB0byBiZSBtdWx0aXBsaWVkIGJ5IGEgbG93ZXIgYm91bmQgb2YgdGhlIHNtYWxsZXN0IHNpbmd1bGFyIHZhbHVlXG4vLyBvZiB0aGUgd29ybGQgbWF0cml4IHRvIGJlY29tZSBhIHZhbGlkIHdvcmxkLXNwYWNlIHJheSBtYXJjaGluZyBzdGVwLiBXaXRob3V0IGl0LFxuLy8gc2NhbGluZyBhbiBlbnRpdHkgYmVsb3cgMSBtYWtlcyBzcGhlcmUgdHJhY2luZyBvdmVyc2hvb3QgdGhlIHN1cmZhY2UuXG5mbG9hdCByblJheW1hcmNoRGlzdGFuY2VTY2FsZShtYXQ0IHdvcmxkTWF0cml4KSB7XG4gIHZlYzMgYXhpc1ggPSB3b3JsZE1hdHJpeFswXS54eXo7XG4gIHZlYzMgYXhpc1kgPSB3b3JsZE1hdHJpeFsxXS54eXo7XG4gIHZlYzMgYXhpc1ogPSB3b3JsZE1hdHJpeFsyXS54eXo7XG4gIGZsb2F0IGxlblggPSBsZW5ndGgoYXhpc1gpO1xuICBmbG9hdCBsZW5ZID0gbGVuZ3RoKGF4aXNZKTtcbiAgZmxvYXQgbGVuWiA9IGxlbmd0aChheGlzWik7XG4gIGZsb2F0IG9ydGhvRXJyb3IgPSBhYnMoZG90KGF4aXNYLCBheGlzWSkpICsgYWJzKGRvdChheGlzWCwgYXhpc1opKSArIGFicyhkb3QoYXhpc1ksIGF4aXNaKSk7XG4gIGZsb2F0IG9ydGhvVG9sZXJhbmNlID0gMC4wMDAxICogKGxlblggKiBsZW5ZICsgbGVuWCAqIGxlblogKyBsZW5ZICogbGVuWik7XG4gIGlmIChvcnRob0Vycm9yIDw9IG9ydGhvVG9sZXJhbmNlKSB7XG4gICAgLy8gQSByb3RhdGlvbiBhbmQgYSAobm9uLXVuaWZvcm0pIHNjYWxlOiB0aGUgY29sdW1uIGxlbmd0aHMgYXJlIHRoZSBzaW5ndWxhciB2YWx1ZXMuXG4gICAgcmV0dXJuIG1pbihsZW5YLCBtaW4obGVuWSwgbGVuWikpO1xuICB9XG4gIC8vIEEgc2hlYXJlZCB3b3JsZCBtYXRyaXggKGEgbm9uLXVuaWZvcm1seSBzY2FsZWQgcGFyZW50IHdpdGggYSByb3RhdGVkIGNoaWxkKTpcbiAgLy8gMSAvIHx8TV4tMXx8X0YgaXMgYSBsb3dlciBib3VuZCBvZiB0aGUgc21hbGxlc3Qgc2luZ3VsYXIgdmFsdWUgb2YgTS5cbiAgbWF0NCBpbnZlcnNlTWF0cml4ID0gaW52ZXJzZSh3b3JsZE1hdHJpeCk7XG4gIHZlYzMgY29sdW1uMCA9IGludmVyc2VNYXRyaXhbMF0ueHl6O1xuICB2ZWMzIGNvbHVtbjEgPSBpbnZlcnNlTWF0cml4WzFdLnh5ejtcbiAgdmVjMyBjb2x1bW4yID0gaW52ZXJzZU1hdHJpeFsyXS54eXo7XG4gIGZsb2F0IGZyb2Jlbml1c1NxID0gZG90KGNvbHVtbjAsIGNvbHVtbjApICsgZG90KGNvbHVtbjEsIGNvbHVtbjEpICsgZG90KGNvbHVtbjIsIGNvbHVtbjIpO1xuICByZXR1cm4gaW52ZXJzZXNxcnQobWF4KGZyb2Jlbml1c1NxLCAwLjAwMDAwMDAxKSk7XG59XG5cbi8vIFJheSBpbnRlcnZhbCBpbnNpZGUgYW4gYXhpcy1hbGlnbmVkIGJveCAoYSBjb25zZXJ2YXRpdmUgY3VsbGluZyBib3VuZCBmb3IgdGhlIFNERikuXG5ib29sIHJuUmF5QWFiYkludGVydmFsKHZlYzMgcmF5T3JpZ2luLCB2ZWMzIHJheURpcmVjdGlvbiwgdmVjMyBib3VuZHNNaW4sIHZlYzMgYm91bmRzTWF4LCBvdXQgZmxvYXQgdEVudGVyLCBvdXQgZmxvYXQgdEV4aXQpIHtcbiAgdEVudGVyID0gMC4wO1xuICB0RXhpdCA9IDFlMjA7XG4gIGZvciAoaW50IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgZmxvYXQgb3JpZ2luID0gcmF5T3JpZ2luW2ldO1xuICAgIGZsb2F0IGRpcmVjdGlvbiA9IHJheURpcmVjdGlvbltpXTtcbiAgICBmbG9hdCBtaW5pbXVtID0gYm91bmRzTWluW2ldO1xuICAgIGZsb2F0IG1heGltdW0gPSBib3VuZHNNYXhbaV07XG4gICAgaWYgKGFicyhkaXJlY3Rpb24pIDwgMC4wMDAwMDAwMSkge1xuICAgICAgaWYgKG9yaWdpbiA8IG1pbmltdW0gfHwgb3JpZ2luID4gbWF4aW11bSkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGZsb2F0IGludmVyc2UgPSAxLjAgLyBkaXJlY3Rpb247XG4gICAgICBmbG9hdCB0TmVhciA9IChtaW5pbXVtIC0gb3JpZ2luKSAqIGludmVyc2U7XG4gICAgICBmbG9hdCB0RmFyID0gKG1heGltdW0gLSBvcmlnaW4pICogaW52ZXJzZTtcbiAgICAgIGlmICh0TmVhciA+IHRGYXIpIHtcbiAgICAgICAgZmxvYXQgdG1wID0gdE5lYXI7XG4gICAgICAgIHROZWFyID0gdEZhcjtcbiAgICAgICAgdEZhciA9IHRtcDtcbiAgICAgIH1cbiAgICAgIHRFbnRlciA9IG1heCh0RW50ZXIsIHROZWFyKTtcbiAgICAgIHRFeGl0ID0gbWluKHRFeGl0LCB0RmFyKTtcbiAgICAgIGlmICh0RW50ZXIgPiB0RXhpdCkge1xuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9XG4gICAgfVxuICB9XG4gIHJldHVybiB0RXhpdCA+PSAwLjA7XG59XG5gO1xuICAgIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcyArPSBSYXltYXJjaGluZ1NoYWRlclBhcnQuX19nZXRQYnJGdW5jdGlvbnNHTFNMKCk7XG4gICAgcmV0dXJuIHBpeGVsU2hhZGVyUHJlcmVxdWlzaXRlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBQQlIgc2hhZGluZyBmdW5jdGlvbiBkZWZpbml0aW9ucyBzaGFyZWQgd2l0aCB0aGUgUEJSIG1hdGVyaWFsXG4gICAqIHBsdXMgdGhlIHJheW1hcmNoaW5nIFBCUiB3cmFwcGVyIHVzZWQgYnkgdGhlIGZyYWdtZW50IHNoYWRlci5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0UGJyRnVuY3Rpb25zV0dTTCgpOiBzdHJpbmcge1xuICAgIHJldHVybiBgXG4jaWZkZWYgUk5fVVNFX1BCUlxuJHtQYnJTaGFkZXJpdHlPYmplY3RXR1NMLmNvZGV9XG5mbiByYXltYXJjaGluZ1Bicihwb3NpdGlvbkluV29ybGQ6IHZlYzNmLCBub3JtYWxJbldvcmxkOiB2ZWMzZikgLT4gdmVjNGYge1xuICBsZXQgbWF0ZXJpYWxTSUQgPSB1bmlmb3JtRHJhd1BhcmFtZXRlcnMubWF0ZXJpYWxTaWQ7XG4gIGxldCBvY2NsdXNpb25Qcm9wcyA9IE9jY2x1c2lvblByb3BzKHZlYzRmKDEuMCksIDEuMCk7XG4gIGxldCBlbWlzc2l2ZVByb3BzID0gRW1pc3NpdmVQcm9wcyhcbiAgICBnZXRfcmF5bWFyY2hpbmdFbWlzc2l2ZShtYXRlcmlhbFNJRCwgMHUpLFxuICAgIGdldF9yYXltYXJjaGluZ0VtaXNzaXZlU3RyZW5ndGgobWF0ZXJpYWxTSUQsIDB1KVxuICApO1xuICBsZXQgc3BlY3VsYXJQcm9wcyA9IFNwZWN1bGFyUHJvcHMoXG4gICAgZ2V0X3JheW1hcmNoaW5nU3BlY3VsYXJXZWlnaHQobWF0ZXJpYWxTSUQsIDB1KSxcbiAgICBnZXRfcmF5bWFyY2hpbmdTcGVjdWxhckNvbG9yKG1hdGVyaWFsU0lELCAwdSlcbiAgKTtcbiAgbGV0IHZvbHVtZVByb3BzID0gVm9sdW1lUHJvcHMoMC4wLCB2ZWMzZigxLjApLCAxZTIwKTtcbiAgbGV0IGNsZWFyY29hdFByb3BzID0gQ2xlYXJjb2F0UHJvcHMoXG4gICAgMC4wLCAwLjAsIHZlYzNmKDAuMCksIHZlYzNmKDAuMCksIHZlYzNmKDAuMCksIHZlYzNmKDAuMCwgMC4wLCAxLjApLCBub3JtYWxJbldvcmxkLCAwLjBcbiAgKTtcbiAgbGV0IGFuaXNvdHJvcHlQcm9wcyA9IEFuaXNvdHJvcHlQcm9wcygwLjAsIHZlYzNmKDAuMCksIHZlYzNmKDAuMCksIDAuMCwgMC4wLCB2ZWMyZigwLjApKTtcbiAgbGV0IHNoZWVuUHJvcHMgPSBTaGVlblByb3BzKHZlYzNmKDAuMCksIDAuMCwgMS4wKTtcbiAgbGV0IGlyaWRlc2NlbmNlUHJvcHMgPSBJcmlkZXNjZW5jZVByb3BzKDAuMCwgMS4zLCAwLjAsIHZlYzNmKDAuMCksIHZlYzNmKDAuMCkpO1xuICBsZXQgZGlmZnVzZVRyYW5zbWlzc2lvblByb3BzID0gRGlmZnVzZVRyYW5zbWlzc2lvblByb3BzKDAuMCwgdmVjM2YoMC4wKSwgMC4wKTtcblxuICB2YXIgb3V0Q29sb3IgPSB2ZWM0ZigwLjApO1xuICBwYnJTaGFkZXIoXG4gICAgdmVjNGYocG9zaXRpb25JbldvcmxkLCAxLjApLCBub3JtYWxJbldvcmxkLCBub3JtYWxJbldvcmxkLFxuICAgIG1hdDN4M2YoMS4wLCAwLjAsIDAuMCwgMC4wLCAxLjAsIDAuMCwgMC4wLCAwLjAsIDEuMCksXG4gICAgZ2V0X3JheW1hcmNoaW5nQmFzZUNvbG9yKG1hdGVyaWFsU0lELCAwdSksXG4gICAgZ2V0X3JheW1hcmNoaW5nTWV0YWxsaWMobWF0ZXJpYWxTSUQsIDB1KSxcbiAgICBnZXRfcmF5bWFyY2hpbmdSb3VnaG5lc3MobWF0ZXJpYWxTSUQsIDB1KSxcbiAgICBvY2NsdXNpb25Qcm9wcyxcbiAgICBlbWlzc2l2ZVByb3BzLFxuICAgIGdldF9yYXltYXJjaGluZ0lvcihtYXRlcmlhbFNJRCwgMHUpLFxuICAgIDAuMCxcbiAgICBzcGVjdWxhclByb3BzLFxuICAgIHZvbHVtZVByb3BzLFxuICAgIGNsZWFyY29hdFByb3BzLFxuICAgIGFuaXNvdHJvcHlQcm9wcyxcbiAgICBzaGVlblByb3BzLFxuICAgIGlyaWRlc2NlbmNlUHJvcHMsXG4gICAgZGlmZnVzZVRyYW5zbWlzc2lvblByb3BzLFxuICAgIDAuMCxcbiAgICAmb3V0Q29sb3JcbiAgKTtcbiAgcmV0dXJuIG91dENvbG9yO1xufVxuI2VuZGlmIC8vIFJOX1VTRV9QQlJcbmA7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldFBickZ1bmN0aW9uc0dMU0woKTogc3RyaW5nIHtcbiAgICByZXR1cm4gYFxuI2lmZGVmIFJOX1VTRV9QQlJcbiR7UGJyU2hhZGVyaXR5T2JqZWN0R0xTTC5jb2RlfVxudmVjNCByYXltYXJjaGluZ1Bicih2ZWMzIHBvc2l0aW9uSW5Xb3JsZCwgdmVjMyBub3JtYWxJbldvcmxkKSB7XG4gIHVpbnQgbWF0ZXJpYWxTSUQgPSB1aW50KHVfY3VycmVudENvbXBvbmVudFNJRHNbMF0pO1xuICBPY2NsdXNpb25Qcm9wcyBvY2NsdXNpb25Qcm9wcztcbiAgb2NjbHVzaW9uUHJvcHMub2NjbHVzaW9uVGV4dHVyZSA9IHZlYzQoMS4wKTtcbiAgb2NjbHVzaW9uUHJvcHMub2NjbHVzaW9uU3RyZW5ndGggPSAxLjA7XG4gIEVtaXNzaXZlUHJvcHMgZW1pc3NpdmVQcm9wcztcbiAgZW1pc3NpdmVQcm9wcy5lbWlzc2l2ZSA9IGdldF9yYXltYXJjaGluZ0VtaXNzaXZlKG1hdGVyaWFsU0lELCAwdSk7XG4gIGVtaXNzaXZlUHJvcHMuZW1pc3NpdmVTdHJlbmd0aCA9IGdldF9yYXltYXJjaGluZ0VtaXNzaXZlU3RyZW5ndGgobWF0ZXJpYWxTSUQsIDB1KTtcbiAgU3BlY3VsYXJQcm9wcyBzcGVjdWxhclByb3BzO1xuICBzcGVjdWxhclByb3BzLnNwZWN1bGFyV2VpZ2h0ID0gZ2V0X3JheW1hcmNoaW5nU3BlY3VsYXJXZWlnaHQobWF0ZXJpYWxTSUQsIDB1KTtcbiAgc3BlY3VsYXJQcm9wcy5zcGVjdWxhckNvbG9yID0gZ2V0X3JheW1hcmNoaW5nU3BlY3VsYXJDb2xvcihtYXRlcmlhbFNJRCwgMHUpO1xuICBWb2x1bWVQcm9wcyB2b2x1bWVQcm9wcztcbiAgdm9sdW1lUHJvcHMudGhpY2tuZXNzID0gMC4wO1xuICB2b2x1bWVQcm9wcy5hdHRlbnVhdGlvbkNvbG9yID0gdmVjMygxLjApO1xuICB2b2x1bWVQcm9wcy5hdHRlbnVhdGlvbkRpc3RhbmNlID0gMWUyMDtcbiAgQ2xlYXJjb2F0UHJvcHMgY2xlYXJjb2F0UHJvcHM7XG4gIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdCA9IDAuMDtcbiAgY2xlYXJjb2F0UHJvcHMuY2xlYXJjb2F0Um91Z2huZXNzID0gMC4wO1xuICBjbGVhcmNvYXRQcm9wcy5jbGVhcmNvYXRGMCA9IHZlYzMoMC4wKTtcbiAgY2xlYXJjb2F0UHJvcHMuY2xlYXJjb2F0RjkwID0gdmVjMygwLjApO1xuICBjbGVhcmNvYXRQcm9wcy5jbGVhcmNvYXRGcmVzbmVsID0gdmVjMygwLjApO1xuICBjbGVhcmNvYXRQcm9wcy5jbGVhcmNvYXROb3JtYWxfaW5UYW5nZW50ID0gdmVjMygwLjAsIDAuMCwgMS4wKTtcbiAgY2xlYXJjb2F0UHJvcHMuY2xlYXJjb2F0Tm9ybWFsX2luV29ybGQgPSBub3JtYWxJbldvcmxkO1xuICBjbGVhcmNvYXRQcm9wcy5WZG90TmMgPSAwLjA7XG4gIEFuaXNvdHJvcHlQcm9wcyBhbmlzb3Ryb3B5UHJvcHM7XG4gIGFuaXNvdHJvcHlQcm9wcy5hbmlzb3Ryb3B5ID0gMC4wO1xuICBhbmlzb3Ryb3B5UHJvcHMuYW5pc290cm9waWNUID0gdmVjMygwLjApO1xuICBhbmlzb3Ryb3B5UHJvcHMuYW5pc290cm9waWNCID0gdmVjMygwLjApO1xuICBhbmlzb3Ryb3B5UHJvcHMuQmRvdFYgPSAwLjA7XG4gIGFuaXNvdHJvcHlQcm9wcy5UZG90ViA9IDAuMDtcbiAgYW5pc290cm9weVByb3BzLmRpcmVjdGlvbiA9IHZlYzIoMC4wKTtcbiAgU2hlZW5Qcm9wcyBzaGVlblByb3BzO1xuICBzaGVlblByb3BzLnNoZWVuQ29sb3IgPSB2ZWMzKDAuMCk7XG4gIHNoZWVuUHJvcHMuc2hlZW5Sb3VnaG5lc3MgPSAwLjA7XG4gIHNoZWVuUHJvcHMuYWxiZWRvU2hlZW5TY2FsaW5nTmRvdFYgPSAxLjA7XG4gIElyaWRlc2NlbmNlUHJvcHMgaXJpZGVzY2VuY2VQcm9wcztcbiAgaXJpZGVzY2VuY2VQcm9wcy5pcmlkZXNjZW5jZSA9IDAuMDtcbiAgaXJpZGVzY2VuY2VQcm9wcy5pcmlkZXNjZW5jZUlvciA9IDEuMztcbiAgaXJpZGVzY2VuY2VQcm9wcy5pcmlkZXNjZW5jZVRoaWNrbmVzcyA9IDAuMDtcbiAgaXJpZGVzY2VuY2VQcm9wcy5mcmVzbmVsRGllbGVjdHJpYyA9IHZlYzMoMC4wKTtcbiAgaXJpZGVzY2VuY2VQcm9wcy5mcmVzbmVsTWV0YWwgPSB2ZWMzKDAuMCk7XG4gIERpZmZ1c2VUcmFuc21pc3Npb25Qcm9wcyBkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHM7XG4gIGRpZmZ1c2VUcmFuc21pc3Npb25Qcm9wcy5kaWZmdXNlVHJhbnNtaXNzaW9uID0gMC4wO1xuICBkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHMuZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yID0gdmVjMygwLjApO1xuICBkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHMuZGlmZnVzZVRyYW5zbWlzc2lvblRoaWNrbmVzcyA9IDAuMDtcblxuICB2ZWM0IG91dENvbG9yO1xuICBwYnJTaGFkZXIoXG4gICAgdmVjNChwb3NpdGlvbkluV29ybGQsIDEuMCksIG5vcm1hbEluV29ybGQsIG5vcm1hbEluV29ybGQsIG1hdDMoMS4wKSxcbiAgICBnZXRfcmF5bWFyY2hpbmdCYXNlQ29sb3IobWF0ZXJpYWxTSUQsIDB1KSxcbiAgICBnZXRfcmF5bWFyY2hpbmdNZXRhbGxpYyhtYXRlcmlhbFNJRCwgMHUpLFxuICAgIGdldF9yYXltYXJjaGluZ1JvdWdobmVzcyhtYXRlcmlhbFNJRCwgMHUpLFxuICAgIG9jY2x1c2lvblByb3BzLFxuICAgIGVtaXNzaXZlUHJvcHMsXG4gICAgZ2V0X3JheW1hcmNoaW5nSW9yKG1hdGVyaWFsU0lELCAwdSksXG4gICAgMC4wLFxuICAgIHNwZWN1bGFyUHJvcHMsXG4gICAgdm9sdW1lUHJvcHMsXG4gICAgY2xlYXJjb2F0UHJvcHMsXG4gICAgYW5pc290cm9weVByb3BzLFxuICAgIHNoZWVuUHJvcHMsXG4gICAgaXJpZGVzY2VuY2VQcm9wcyxcbiAgICBkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHMsXG4gICAgMC4wLFxuICAgIG91dENvbG9yXG4gICk7XG4gIHJldHVybiBvdXRDb2xvcjtcbn1cbiNlbmRpZiAvLyBSTl9VU0VfUEJSXG5gO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyB2YXJpYWJsZSBhc3NpZ25tZW50IHN0YXRlbWVudCB3aXRoIHByb3BlciB0eXBlIGRlY2xhcmF0aW9uLlxuICAgKiBDcmVhdGVzIGFwcHJvcHJpYXRlIHN5bnRheCBmb3IgYm90aCBXZWJHTCAoR0xTTCkgYW5kIFdlYkdQVSAoV0dTTCkgYmFzZWQgb24gdGhlIGN1cnJlbnQgcmVuZGVyIGJhY2tlbmQuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSB2YXJOYW1lIC0gVGhlIG5hbWUgb2YgdGhlIHZhcmlhYmxlIHRvIGRlY2xhcmVcbiAgICogQHBhcmFtIGlucHV0U29ja2V0IC0gVGhlIHNvY2tldCBjb250YWluaW5nIHR5cGUgYW5kIGRlZmF1bHQgdmFsdWUgaW5mb3JtYXRpb25cbiAgICogQHJldHVybnMgVGhlIHZhcmlhYmxlIGFzc2lnbm1lbnQgc3RhdGVtZW50IHN0cmluZ1xuICAgKi9cbiAgZ2V0QXNzaWdubWVudFN0YXRlbWVudChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB2YXJOYW1lOiBzdHJpbmcsXG4gICAgaW5wdXRTb2NrZXQ6IFNvY2tldDxzdHJpbmcsIENvbXBvc2l0aW9uVHlwZUVudW0sIENvbXBvbmVudFR5cGVFbnVtLCBTb2NrZXREZWZhdWx0VmFsdWU+XG4gICkge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCB3Z3NsVHlwZVN0ciA9IGlucHV0U29ja2V0IS5jb21wb3NpdGlvblR5cGUudG9XR1NMVHlwZShpbnB1dFNvY2tldCEuY29tcG9uZW50VHlwZSk7XG4gICAgICBjb25zdCB3Z3NsSW5pdGlhbFZhbHVlID0gaW5wdXRTb2NrZXQhLmNvbXBvc2l0aW9uVHlwZS5nZXRXZ3NsSW5pdGlhbFZhbHVlKGlucHV0U29ja2V0IS5jb21wb25lbnRUeXBlKTtcbiAgICAgIC8vIEZvciBzdHJ1Y3QgdHlwZXMgKHdoZXJlIGdldFdnc2xJbml0aWFsVmFsdWUgcmV0dXJucyAndW5rbm93bicpLCBkZWNsYXJlIHdpdGhvdXQgaW5pdGlhbGl6YXRpb25cbiAgICAgIGxldCByb3dTdHI6IHN0cmluZztcbiAgICAgIGlmICh3Z3NsSW5pdGlhbFZhbHVlID09PSAndW5rbm93bicpIHtcbiAgICAgICAgcm93U3RyID0gYHZhciAke3Zhck5hbWV9OiAke3dnc2xUeXBlU3RyfTtcXG5gO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcm93U3RyID0gYHZhciAke3Zhck5hbWV9OiAke3dnc2xUeXBlU3RyfSA9ICR7d2dzbEluaXRpYWxWYWx1ZX07XFxuYDtcbiAgICAgIH1cbiAgICAgIHJldHVybiByb3dTdHI7XG4gICAgfVxuICAgIGxldCBnbHNsVHlwZVN0ciA9IGlucHV0U29ja2V0IS5jb21wb3NpdGlvblR5cGUuZ2V0R2xzbFN0cihpbnB1dFNvY2tldCEuY29tcG9uZW50VHlwZSk7XG4gICAgLy8gRm9yIHN0cnVjdCB0eXBlcywgcmVtb3ZlIHRoZSAnc3RydWN0ICcgcHJlZml4IGZvciBHTFNMIHZhcmlhYmxlIGRlY2xhcmF0aW9uc1xuICAgIGlmIChnbHNsVHlwZVN0ci5zdGFydHNXaXRoKCdzdHJ1Y3QgJykpIHtcbiAgICAgIGdsc2xUeXBlU3RyID0gZ2xzbFR5cGVTdHIucmVwbGFjZSgnc3RydWN0ICcsICcnKTtcbiAgICB9XG4gICAgY29uc3QgZ2xzbEluaXRpYWxWYWx1ZSA9IGlucHV0U29ja2V0IS5jb21wb3NpdGlvblR5cGUuZ2V0R2xzbEluaXRpYWxWYWx1ZShpbnB1dFNvY2tldCEuY29tcG9uZW50VHlwZSk7XG4gICAgLy8gRm9yIHN0cnVjdCB0eXBlcyAod2hlcmUgZ2V0R2xzbEluaXRpYWxWYWx1ZSByZXR1cm5zICd1bmtub3duJyksIGRlY2xhcmUgd2l0aG91dCBpbml0aWFsaXphdGlvblxuICAgIGxldCByb3dTdHI6IHN0cmluZztcbiAgICBpZiAoZ2xzbEluaXRpYWxWYWx1ZSA9PT0gJ3Vua25vd24nKSB7XG4gICAgICByb3dTdHIgPSBgJHtnbHNsVHlwZVN0cn0gJHt2YXJOYW1lfTtcXG5gO1xuICAgIH0gZWxzZSB7XG4gICAgICByb3dTdHIgPSBgJHtnbHNsVHlwZVN0cn0gJHt2YXJOYW1lfSA9ICR7Z2xzbEluaXRpYWxWYWx1ZX07XFxuYDtcbiAgICB9XG4gICAgcmV0dXJuIHJvd1N0cjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgdmFyeWluZyB2YXJpYWJsZSBhc3NpZ25tZW50IHN0YXRlbWVudCBmb3IgZnJhZ21lbnQvcGl4ZWwgc2hhZGVycy5cbiAgICogQ3JlYXRlcyBjb2RlIHRvIHJlYWQgdmFyeWluZyB2YXJpYWJsZXMgcGFzc2VkIGZyb20gdmVydGV4IHNoYWRlciB3aXRoIHByb3BlciB0eXBlIGRlY2xhcmF0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gdmFyTmFtZSAtIFRoZSBuYW1lIG9mIHRoZSB2YXJpYWJsZSB0byBkZWNsYXJlXG4gICAqIEBwYXJhbSBpbnB1dFNvY2tldCAtIFRoZSBzb2NrZXQgY29udGFpbmluZyB0eXBlIGluZm9ybWF0aW9uXG4gICAqIEBwYXJhbSBpbnB1dE5vZGUgLSBUaGUgc2hhZGVyIG5vZGUgdGhhdCBwcm92aWRlcyB0aGUgdmFyeWluZyB2YXJpYWJsZVxuICAgKiBAcmV0dXJucyBUaGUgdmFyeWluZyB2YXJpYWJsZSBhc3NpZ25tZW50IHN0YXRlbWVudCBzdHJpbmcgZm9yIGZyYWdtZW50IHNoYWRlclxuICAgKi9cbiAgZ2V0QXNzaWdubWVudFZhcnlpbmdTdGF0ZW1lbnRJblBpeGVsU2hhZGVyKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHZhck5hbWU6IHN0cmluZyxcbiAgICBpbnB1dFNvY2tldDogU29ja2V0PHN0cmluZywgQ29tcG9zaXRpb25UeXBlRW51bSwgQ29tcG9uZW50VHlwZUVudW0sIFNvY2tldERlZmF1bHRWYWx1ZT4sXG4gICAgaW5wdXROb2RlOiBBYnN0cmFjdFNoYWRlck5vZGUsXG4gICAgb3V0cHV0TmFtZU9mUHJldjogc3RyaW5nXG4gICkge1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCB3Z3NsVHlwZVN0ciA9IGlucHV0U29ja2V0IS5jb21wb3NpdGlvblR5cGUudG9XR1NMVHlwZShpbnB1dFNvY2tldCEuY29tcG9uZW50VHlwZSk7XG4gICAgICBjb25zdCByb3dTdHIgPSBgdmFyICR7dmFyTmFtZX06ICR7d2dzbFR5cGVTdHJ9ID0gaW5wdXQuJHtpbnB1dE5vZGUuc2hhZGVyRnVuY3Rpb25OYW1lfV8ke2lucHV0Tm9kZS5zaGFkZXJOb2RlVWlkfV8ke291dHB1dE5hbWVPZlByZXZ9O1xcbmA7XG4gICAgICByZXR1cm4gcm93U3RyO1xuICAgIH1cbiAgICBjb25zdCBnbHNsVHlwZVN0ciA9IGlucHV0U29ja2V0IS5jb21wb3NpdGlvblR5cGUuZ2V0R2xzbFN0cihpbnB1dFNvY2tldCEuY29tcG9uZW50VHlwZSk7XG4gICAgY29uc3Qgcm93U3RyID0gYCR7Z2xzbFR5cGVTdHJ9ICR7dmFyTmFtZX0gPSB2XyR7aW5wdXROb2RlLnNoYWRlckZ1bmN0aW9uTmFtZX1fJHtpbnB1dE5vZGUuc2hhZGVyTm9kZVVpZH1fJHtvdXRwdXROYW1lT2ZQcmV2fTtcXG5gO1xuICAgIHJldHVybiByb3dTdHI7XG4gIH1cbiAgZ2V0VmVydGV4U2hhZGVyRGVmaW5pdGlvbnMoX2VuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuICcnO1xuICB9XG4gIGdldFBpeGVsU2hhZGVyRGVmaW5pdGlvbnMoX2VuZ2luZTogRW5naW5lKSB7XG4gICAgcmV0dXJuICcnO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyxxQkFBcUI7QUFJOUIsT0FBTyw2QkFBNkI7QUFDcEMsT0FBTyw0QkFBNEI7QUFDbkMsU0FBUyx3QkFBNkM7QUFHdEQsSUFBTSx5QkFDSixPQUFPLGtCQUFrQixlQUFlLGdCQUFnQiwwQkFBMEI7QUFPN0UsSUFBTSx3QkFBTixNQUFNLCtCQUE4QixpQkFBaUI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUTFELGFBQWEsUUFBZ0IsZUFBd0I7QUFDbkQsUUFBSSxPQUFPLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUNwRSxVQUFJLGVBQWU7QUFDakIsWUFBSUEsT0FBTTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQVVWLGVBQU9BO0FBQUEsTUFDVDtBQUNBLFVBQUksTUFBTTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBS1YsYUFBTztBQUFBLElBQ1Q7QUFFQSxRQUFJLGVBQWU7QUFDakIsYUFBTztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsSUFLVDtBQUNBLFdBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBS1Q7QUFBQSxFQUVBLElBQUksb0JBQW9CO0FBQ3RCLFdBQU87QUFBQSxFQUNUO0FBQUEsRUFFQSwrQkFBK0I7QUFDN0IsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsdUJBQXVCLFFBQWdCLGNBQThCO0FBQ25FLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsYUFBTztBQUFBLEtBQ1IsWUFBWTtBQUFBO0FBQUEsSUFFYjtBQUNBLFdBQU87QUFBQSxPQUNKLFlBQVk7QUFBQTtBQUFBLEVBRWpCO0FBQUE7QUFBQSxFQUdBLHFCQUFxQixTQUF5QjtBQUM1QyxXQUFPO0FBQUE7QUFBQSxFQUVUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXQSxXQUFXLFFBQWdCLGVBQXdCLGlCQUE2QztBQUM5RixVQUFNLFdBQVcsNENBQW1CLENBQUM7QUFDckMsVUFBTSxlQUFlLFNBQ2xCO0FBQUEsTUFDQyxhQUNFLEtBQUssdUJBQXVCLFFBQVEsUUFBUSxZQUFZLElBQUksUUFBUSxPQUFPLEtBQUsscUJBQXFCLE1BQU07QUFBQSxJQUMvRyxFQUNDLEtBQUssRUFBRTtBQUNWLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsVUFBSSxlQUFlO0FBQ2pCLGVBQU87QUFBQTtBQUFBLE1BRVQ7QUFDQSxZQUFNQyxnQkFBZTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQWdCckIsWUFBTUMsY0FDSixTQUFTLFdBQVcsSUFDaEI7QUFBQTtBQUFBLEVBRVZELGFBQVksS0FDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLVixTQUNDO0FBQUEsUUFDQyxDQUFDLFNBQVMsVUFDUixPQUFPLFVBQVUsSUFBSSxPQUFPLFNBQVMsb0JBQW9CLFFBQVEsUUFBUTtBQUFBLFFBQ3ZFLFFBQVEsWUFBWTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BSTFCLEVBQ0MsS0FBSyxFQUFFLENBQUM7QUFBQSxFQUNUQSxhQUFZO0FBQUE7QUFFUixhQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWNYLFlBQVk7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBMkRaQyxXQUFVO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsSUFtQlI7QUFFQSxRQUFJLGVBQWU7QUFDakIsYUFBTztBQUFBLElBQ1Q7QUFFQSxVQUFNLGVBQWU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBa0JyQixVQUFNLGFBQ0osU0FBUyxXQUFXLElBQ2hCO0FBQUE7QUFBQSxFQUVSLFlBQVksS0FDSjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFLUixTQUNDO0FBQUEsTUFDQyxDQUFDLFNBQVMsVUFDUixPQUFPLFVBQVUsSUFBSSxPQUFPLFNBQVMsb0JBQW9CLFFBQVEsUUFBUTtBQUFBLFFBQ3ZFLFFBQVEsWUFBWTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBSTFCLEVBQ0MsS0FBSyxFQUFFLENBQUM7QUFBQSxFQUNULFlBQVk7QUFBQTtBQUdWLFdBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFZVCxZQUFZO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBTVYsS0FBSyx1QkFBdUIsQ0FBQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQW1EL0IsVUFBVTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFpQlY7QUFBQSxFQUVBLHlCQUF5QjtBQUN2QixXQUFPO0FBQUE7QUFBQTtBQUFBLEVBR1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsdUJBQXVCLFFBQWdCLGNBQW9DO0FBQ3pFLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsVUFBSUMsNkJBQTRCO0FBQ2hDLE1BQUFBLDhCQUE2QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBaUI3QixhQUFPQTtBQUFBLElBQ1Q7QUFFQSxRQUFJLDRCQUE0QjtBQUNoQyxpQ0FBNkI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBZTdCLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFjQSxpQ0FBb0Q7QUFDbEQsV0FBTyxDQUFDLFdBQVc7QUFBQSxFQUNyQjtBQUFBLEVBRUEsc0JBQXNCLFFBQWdCLGNBQW9DO0FBQ3hFLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsVUFBSUMsNEJBQTJCO0FBQy9CLE1BQUFBLDZCQUE0QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUE4TjVCLE1BQUFBLDZCQUE0Qix1QkFBc0JDLEdBQXNCO0FBQ3hFLGFBQU9EO0FBQUEsSUFDVDtBQUNBLFFBQUksMkJBQTJCO0FBQy9CLGdDQUE0QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBOEo1QixnQ0FBNEIsdUJBQXNCRSxHQUFzQjtBQUN4RSxXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFNQSxPQUFlRCxLQUFnQztBQUM3QyxXQUFPO0FBQUE7QUFBQSxFQUVULHVCQUF1QixJQUFJO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUE4QzNCO0FBQUEsRUFFQSxPQUFlQyxLQUFnQztBQUM3QyxXQUFPO0FBQUE7QUFBQSxFQUVULHVCQUF1QixJQUFJO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXVFM0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVdBLHVCQUNFLFFBQ0EsU0FDQSxhQUNBO0FBQ0EsUUFBSSxPQUFPLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUNwRSxZQUFNLGNBQWMsWUFBYSxnQkFBZ0IsV0FBVyxZQUFhLGFBQWE7QUFDdEYsWUFBTSxtQkFBbUIsWUFBYSxnQkFBZ0Isb0JBQW9CLFlBQWEsYUFBYTtBQUVwRyxVQUFJQztBQUNKLFVBQUkscUJBQXFCLFdBQVc7QUFDbEMsUUFBQUEsVUFBUyxPQUFPLE9BQU8sS0FBSyxXQUFXO0FBQUE7QUFBQSxNQUN6QyxPQUFPO0FBQ0wsUUFBQUEsVUFBUyxPQUFPLE9BQU8sS0FBSyxXQUFXLE1BQU0sZ0JBQWdCO0FBQUE7QUFBQSxNQUMvRDtBQUNBLGFBQU9BO0FBQUEsSUFDVDtBQUNBLFFBQUksY0FBYyxZQUFhLGdCQUFnQixXQUFXLFlBQWEsYUFBYTtBQUVwRixRQUFJLFlBQVksV0FBVyxTQUFTLEdBQUc7QUFDckMsb0JBQWMsWUFBWSxRQUFRLFdBQVcsRUFBRTtBQUFBLElBQ2pEO0FBQ0EsVUFBTSxtQkFBbUIsWUFBYSxnQkFBZ0Isb0JBQW9CLFlBQWEsYUFBYTtBQUVwRyxRQUFJO0FBQ0osUUFBSSxxQkFBcUIsV0FBVztBQUNsQyxlQUFTLEdBQUcsV0FBVyxJQUFJLE9BQU87QUFBQTtBQUFBLElBQ3BDLE9BQU87QUFDTCxlQUFTLEdBQUcsV0FBVyxJQUFJLE9BQU8sTUFBTSxnQkFBZ0I7QUFBQTtBQUFBLElBQzFEO0FBQ0EsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBWUEsMkNBQ0UsUUFDQSxTQUNBLGFBQ0EsV0FDQSxrQkFDQTtBQUNBLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsWUFBTSxjQUFjLFlBQWEsZ0JBQWdCLFdBQVcsWUFBYSxhQUFhO0FBQ3RGLFlBQU1BLFVBQVMsT0FBTyxPQUFPLEtBQUssV0FBVyxZQUFZLFVBQVUsa0JBQWtCLElBQUksVUFBVSxhQUFhLElBQUksZ0JBQWdCO0FBQUE7QUFDcEksYUFBT0E7QUFBQSxJQUNUO0FBQ0EsVUFBTSxjQUFjLFlBQWEsZ0JBQWdCLFdBQVcsWUFBYSxhQUFhO0FBQ3RGLFVBQU0sU0FBUyxHQUFHLFdBQVcsSUFBSSxPQUFPLFFBQVEsVUFBVSxrQkFBa0IsSUFBSSxVQUFVLGFBQWEsSUFBSSxnQkFBZ0I7QUFBQTtBQUMzSCxXQUFPO0FBQUEsRUFDVDtBQUFBLEVBQ0EsMkJBQTJCLFNBQWlCO0FBQzFDLFdBQU87QUFBQSxFQUNUO0FBQUEsRUFDQSwwQkFBMEIsU0FBaUI7QUFDekMsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsic3RyIiwgImZhbGxiYWNrQ29kZSIsICJoaXRTaGFkaW5nIiwgInZlcnRleFNoYWRlclByZXJlcXVpc2l0ZXMiLCAicGl4ZWxTaGFkZXJQcmVyZXF1aXNpdGVzIiwgIl9fZ2V0UGJyRnVuY3Rpb25zV0dTTCIsICJfX2dldFBickZ1bmN0aW9uc0dMU0wiLCAicm93U3RyIl0KfQo=
