// src/webgl/shaders/RaymarchingShadowShaderPart.ts
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import { RaymarchingShaderPart } from "./RaymarchingShaderPart.js";
var RaymarchingShadowShaderPart = class _RaymarchingShadowShaderPart extends RaymarchingShaderPart {
  constructor(kind) {
    super();
    this.lF = kind;
  }
  /**
   * The shadow shader shades no visible surface, so no per-object shading functions
   * (OutShadingColor sections) are emitted.
   */
  get hasShadingSection() {
    return false;
  }
  /** The PBR function is not embedded (the shadow shader does not use it). */
  getEmbeddedShaderFunctionNames() {
    return [];
  }
  getMainEnd(engine, isVertexStage, _shadingSections) {
    if (isVertexStage) {
      return "";
    }
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return this.lF === "regular" ? this.nF() : this.oF();
    }
    return this.lF === "regular" ? this.pF() : this.qF();
  }
  /**
   * Spot / directional shadow map main: unprojects the near and far points of the light
   * camera for each pixel (works for both perspective spot and orthographic directional
   * cameras), marches the SDF, and writes the VSM moments of the hit depth.
   */
  pF() {
    return `
  return g_distance;
}
void main() {
  uint cameraSID = uint(u_currentComponentSIDs[/* shaderity: @{WellKnownComponentTIDs.CameraComponentTID} */]);
  ${this.getMaterialSIDForWebGL()}
  mat4 viewMatrix = get_viewMatrix(cameraSID);
  mat4 projectionMatrix = get_projectionMatrix(cameraSID);
  mat4 invViewMatrix = inverse(viewMatrix);
  mat4 invProjectionMatrix = inverse(projectionMatrix);

  vec2 uv = (v_texcoord_0 - 0.5) * 2.0;

  vec4 nearPoint = invProjectionMatrix * vec4(uv, -1.0, 1.0);
  nearPoint /= nearPoint.w;
  vec4 farPoint = invProjectionMatrix * vec4(uv, 1.0, 1.0);
  farPoint /= farPoint.w;
  vec3 ro = (invViewMatrix * vec4(nearPoint.xyz, 1.0)).xyz;
  vec3 farWorld = (invViewMatrix * vec4(farPoint.xyz, 1.0)).xyz;
  vec3 rd = normalize((invViewMatrix * vec4(farPoint.xyz - nearPoint.xyz, 0.0)).xyz);
  float maxDist = length(farWorld - ro);

  // Skip rays that miss the conservative world AABB of the SDF (supplied per
  // component or per merged graph by the pipeline). Rays that intersect it keep the
  // legacy march from the origin, so the sampled surface and its depth moments match
  // the references; only misses are cut short.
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
  if (!aabbHits) {
    discard;
  }

  float h = 1.0;
  float t = 0.0;
  for (int i = 0; i < 256; i++) {
    h = map(ro + rd * t);
    t += h;
    if (h < 0.01 || t > maxDist) {
      break;
    }
    if (t > aabbTExit) {
      h = 1.0;
      break;
    }
  }
  if (h >= 0.01 || t > maxDist) {
    discard;
  }

  vec3 p = ro + rd * t;
  vec4 clipPos = projectionMatrix * viewMatrix * vec4(p, 1.0);
  float depth = clamp(clipPos.z / clipPos.w * 0.5 + 0.5, 0.0, 1.0);
  gl_FragDepth = depth;
  rt0 = vec4(depth, depth * depth + 0.25 * ${_RaymarchingShadowShaderPart.mF()}, 0.0, 1.0);
}
`;
  }
  nF() {
    return `
  return g_distance;
}
struct FragmentOutput {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
}
@fragment
fn main(input: VertexOutput) -> FragmentOutput {
  var output: FragmentOutput;
  let cameraSID = uniformDrawParameters.cameraSID;
  let viewMatrix = get_viewMatrix(cameraSID);
  let projectionMatrix = get_projectionMatrix(cameraSID);
  let invViewMatrix = inverseMat4(viewMatrix);
  let invProjectionMatrix = inverseMat4(projectionMatrix);

  var uv = (input.texcoord_0 - 0.5) * 2.0;
  uv.y = -uv.y;

  var nearPoint = invProjectionMatrix * vec4f(uv, 0.0, 1.0);
  nearPoint = nearPoint / nearPoint.w;
  var farPoint = invProjectionMatrix * vec4f(uv, 1.0, 1.0);
  farPoint = farPoint / farPoint.w;
  let ro = (invViewMatrix * vec4f(nearPoint.xyz, 1.0)).xyz;
  let farWorld = (invViewMatrix * vec4f(farPoint.xyz, 1.0)).xyz;
  let rd = normalize((invViewMatrix * vec4f(farPoint.xyz - nearPoint.xyz, 0.0)).xyz);
  let maxDist = length(farWorld - ro);

  // Skip rays that miss the conservative world AABB of the SDF (supplied per
  // component or per merged graph by the pipeline). Rays that intersect it keep the
  // legacy march from the origin, so the sampled surface and its depth moments match
  // the references; only misses are cut short.
  let aabbInterval = rnRayAabbInterval(
    ro,
    rd,
    get_raymarchAabbMin(uniformDrawParameters.materialSid, 0u),
    get_raymarchAabbMax(uniformDrawParameters.materialSid, 0u)
  );
  if (!aabbInterval.hits) {
    discard;
  }

  var h = 1.0;
  var t = 0.0;
  for (var i = 0; i < 256; i++) {
    h = map(ro + rd * t);
    t += h;
    if (h < 0.01 || t > maxDist) {
      break;
    }
    if (t > aabbInterval.tExit) {
      h = 1.0;
      break;
    }
  }
  if (h >= 0.01 || t > maxDist) {
    discard;
  }

  let p = ro + rd * t;
  let clipPos = projectionMatrix * viewMatrix * vec4f(p, 1.0);
  let depth = clamp(clipPos.z / clipPos.w, 0.0, 1.0);
  output.depth = depth;
  output.color = vec4f(depth, depth * depth + 0.25 * ${_RaymarchingShadowShaderPart.mF()}, 0.0, 1.0);
  return output;
}
`;
  }
  /**
   * Point light paraboloid shadow map main: reconstructs the light-space direction from
   * the paraboloid texture coordinate, marches from the light position, and writes the
   * normalized distance moments into the hemisphere channels.
   */
  qF() {
    const isFront = this.lF === "paraboloidFront";
    const signHemisphere = isFront ? "1.0" : "-1.0";
    const channelWrites = isFront ? "rt0 = vec4(depth, moment, 1.0, 1.0);" : "rt0 = vec4(1.0, 1.0, depth, moment);";
    return `
  return g_distance;
}
void main() {
  uint materialSID = uint(u_currentComponentSIDs[0]);

  vec2 uv = v_texcoord_0 * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) {
    discard;
  }
  float signHemisphere = ${signHemisphere};
  float lz = signHemisphere * (1.0 - r2) / (1.0 + r2);
  vec3 rd = normalize(vec3(uv * (1.0 + signHemisphere * lz), lz));

  int lightIndex = get_lightIndex(materialSID, 0u);
  vec3 ro = get_lightPosition(uint(lightIndex));
  float farPlane = get_shadowFarPlane(materialSID, 0u);

  // Skip rays that miss the conservative world AABB of the SDF. Rays that intersect
  // it keep the legacy march from the light position, so the sampled surface and its
  // moments match the references; only misses are cut short.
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
  if (!aabbHits) {
    discard;
  }

  float h = 1.0;
  float t = 0.0;
  for (int i = 0; i < 256; i++) {
    h = map(ro + rd * t);
    t += h;
    if (h < 0.01 || t > farPlane) {
      break;
    }
    if (t > aabbTExit) {
      h = 1.0;
      break;
    }
  }
  if (h >= 0.01 || t > farPlane) {
    discard;
  }

  vec3 p = ro + rd * t;
  float depth = clamp(length(p - ro) / farPlane, 0.0, 1.0);
  gl_FragDepth = depth;
  float moment = depth * depth + 0.25 * ${_RaymarchingShadowShaderPart.mF()};
  ${channelWrites}
}
`;
  }
  oF() {
    const isFront = this.lF === "paraboloidFront";
    const signHemisphere = isFront ? "1.0" : "-1.0";
    const channelWrites = isFront ? "output.color = vec4f(depth, moment, 1.0, 1.0);" : "output.color = vec4f(1.0, 1.0, depth, moment);";
    return `
  return g_distance;
}
struct FragmentOutput {
  @location(0) color: vec4<f32>,
  @builtin(frag_depth) depth: f32,
}
@fragment
fn main(input: VertexOutput) -> FragmentOutput {
  var output: FragmentOutput;
  let materialSID = uniformDrawParameters.materialSid;

  var uv = input.texcoord_0 * 2.0 - 1.0;
  uv.y = -uv.y;
  let r2 = dot(uv, uv);
  if (r2 > 1.0) {
    discard;
  }
  let signHemisphere = ${signHemisphere};
  let lz = signHemisphere * (1.0 - r2) / (1.0 + r2);
  let rd = normalize(vec3f(uv * (1.0 + signHemisphere * lz), lz));

  let lightIndex = get_lightIndex(materialSID, 0u);
  let ro = get_lightPosition(u32(lightIndex));
  let farPlane = get_shadowFarPlane(materialSID, 0u);

  // Skip rays that miss the conservative world AABB of the SDF. Rays that intersect
  // it keep the legacy march from the light position, so the sampled surface and its
  // moments match the references; only misses are cut short.
  let aabbInterval = rnRayAabbInterval(
    ro,
    rd,
    get_raymarchAabbMin(uniformDrawParameters.materialSid, 0u),
    get_raymarchAabbMax(uniformDrawParameters.materialSid, 0u)
  );
  if (!aabbInterval.hits) {
    discard;
  }

  var h = 1.0;
  var t = 0.0;
  for (var i = 0; i < 256; i++) {
    h = map(ro + rd * t);
    t += h;
    if (h < 0.01 || t > farPlane) {
      break;
    }
    if (t > aabbInterval.tExit) {
      h = 1.0;
      break;
    }
  }
  if (h >= 0.01 || t > farPlane) {
    discard;
  }

  let p = ro + rd * t;
  let depth = clamp(length(p - ro) / farPlane, 0.0, 1.0);
  output.depth = depth;
  let moment = depth * depth + 0.25 * ${_RaymarchingShadowShaderPart.mF()};
  ${channelWrites}
  return output;
}
`;
  }
  /**
   * The mesh caster adds 0.25 * (dFdx(depth)^2 + dFdy(depth)^2) to M2 as a filter term.
   * The raymarching shading runs in non-uniform control flow, where WGSL forbids
   * derivatives, so a small constant term is used instead to keep the same self-shadow
   * acne behavior.
   */
  static mF() {
    return "1e-6";
  }
};
export {
  RaymarchingShadowShaderPart
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvUmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgU2hhZGluZ1NlY3Rpb24gfSBmcm9tICcuL0NvbW1vblNoYWRlclBhcnQnO1xuaW1wb3J0IHsgUmF5bWFyY2hpbmdTaGFkZXJQYXJ0IH0gZnJvbSAnLi9SYXltYXJjaGluZ1NoYWRlclBhcnQnO1xuXG4vKipcbiAqIFdoaWNoIHNoYWRvdyBtYXAgdmFyaWFudCB0aGUgc2hhZGVyIHBhcnQgd3JpdGVzLlxuICpcbiAqIC0gYHJlZ3VsYXJgOiBzcG90IC8gZGlyZWN0aW9uYWwgbGlnaHQgc2hhZG93IG1hcHMgKGxpbmVhciBkZXB0aCBtb21lbnRzKVxuICogLSBgcGFyYWJvbG9pZEZyb250YCAvIGBwYXJhYm9sb2lkQmFja2A6IHBvaW50IGxpZ2h0IHBhcmFib2xvaWQgc2hhZG93IG1hcHMgKGZyb250XG4gKiAgIGhlbWlzcGhlcmUgd3JpdGVzIHIsZzsgYmFjayBoZW1pc3BoZXJlIHdyaXRlcyBiLGEpXG4gKi9cbmV4cG9ydCB0eXBlIFJheW1hcmNoaW5nU2hhZG93U2hhZGVyUGFydEtpbmQgPSAncmVndWxhcicgfCAncGFyYWJvbG9pZEZyb250JyB8ICdwYXJhYm9sb2lkQmFjayc7XG5cbi8qKlxuICogUmF5bWFyY2hpbmcgc2hhZGVyIHBhcnQgZm9yIHRoZSBzaGFkb3ctbWFwIGNhc3RlciBwYXNzZXMgb2YgU0RGIG9iamVjdHMuXG4gKlxuICogSXQgcmV1c2VzIHRoZSBkaXN0YW5jZSBmdW5jdGlvbiBgbWFwKClgIGdlbmVyYXRlZCBieSBSYXltYXJjaGluZ1NoYWRlclBhcnQgZnJvbSB0aGVcbiAqIG1lcmdlZCBTREYgZ3JhcGgsIGFuZCByZXBsYWNlcyB0aGUgZnJhZ21lbnQgbWFpbiB3aXRoIG9uZSB0aGF0IHJheS1tYXJjaGVzIGZyb20gdGhlXG4gKiBzaGFkb3cgY2FtZXJhIChvciBmcm9tIHRoZSBwb2ludCBsaWdodCBwb3NpdGlvbikgYW5kIHdyaXRlcyB0aGUgdmFyaWFuY2Ugc2hhZG93IG1hcFxuICogbW9tZW50cyBwbHVzIHRoZSBmcmFnbWVudCBkZXB0aC4gTWlzc2VzIGFyZSBkaXNjYXJkZWQgc28gdGhlIGRlcHRoIHRlc3Qga2VlcHMgdGhlXG4gKiBtb21lbnRzIG9mIHRoZSBtZXNoIGNhc3RlcnMgdGhhdCB3ZXJlIHJlbmRlcmVkIGJlZm9yZSB0aGlzIHBhc3MuXG4gKi9cbmV4cG9ydCBjbGFzcyBSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnQgZXh0ZW5kcyBSYXltYXJjaGluZ1NoYWRlclBhcnQge1xuICBwcml2YXRlIHJlYWRvbmx5IF9fa2luZDogUmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0S2luZDtcblxuICBjb25zdHJ1Y3RvcihraW5kOiBSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnRLaW5kKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fa2luZCA9IGtpbmQ7XG4gIH1cblxuICAvKipcbiAgICogVGhlIHNoYWRvdyBzaGFkZXIgc2hhZGVzIG5vIHZpc2libGUgc3VyZmFjZSwgc28gbm8gcGVyLW9iamVjdCBzaGFkaW5nIGZ1bmN0aW9uc1xuICAgKiAoT3V0U2hhZGluZ0NvbG9yIHNlY3Rpb25zKSBhcmUgZW1pdHRlZC5cbiAgICovXG4gIGdldCBoYXNTaGFkaW5nU2VjdGlvbigpIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICAvKiogVGhlIFBCUiBmdW5jdGlvbiBpcyBub3QgZW1iZWRkZWQgKHRoZSBzaGFkb3cgc2hhZGVyIGRvZXMgbm90IHVzZSBpdCkuICovXG4gIGdldEVtYmVkZGVkU2hhZGVyRnVuY3Rpb25OYW1lcygpOiByZWFkb25seSBzdHJpbmdbXSB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgZ2V0TWFpbkVuZChlbmdpbmU6IEVuZ2luZSwgaXNWZXJ0ZXhTdGFnZTogYm9vbGVhbiwgX3NoYWRpbmdTZWN0aW9ucz86IHJlYWRvbmx5IFNoYWRpbmdTZWN0aW9uW10pIHtcbiAgICBpZiAoaXNWZXJ0ZXhTdGFnZSkge1xuICAgICAgcmV0dXJuICcnO1xuICAgIH1cbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgcmV0dXJuIHRoaXMuX19raW5kID09PSAncmVndWxhcicgPyB0aGlzLl9fZ2V0UmVndWxhck1haW5XR1NMKCkgOiB0aGlzLl9fZ2V0UGFyYWJvbG9pZE1haW5XR1NMKCk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fa2luZCA9PT0gJ3JlZ3VsYXInID8gdGhpcy5fX2dldFJlZ3VsYXJNYWluR0xTTCgpIDogdGhpcy5fX2dldFBhcmFib2xvaWRNYWluR0xTTCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNwb3QgLyBkaXJlY3Rpb25hbCBzaGFkb3cgbWFwIG1haW46IHVucHJvamVjdHMgdGhlIG5lYXIgYW5kIGZhciBwb2ludHMgb2YgdGhlIGxpZ2h0XG4gICAqIGNhbWVyYSBmb3IgZWFjaCBwaXhlbCAod29ya3MgZm9yIGJvdGggcGVyc3BlY3RpdmUgc3BvdCBhbmQgb3J0aG9ncmFwaGljIGRpcmVjdGlvbmFsXG4gICAqIGNhbWVyYXMpLCBtYXJjaGVzIHRoZSBTREYsIGFuZCB3cml0ZXMgdGhlIFZTTSBtb21lbnRzIG9mIHRoZSBoaXQgZGVwdGguXG4gICAqL1xuICBwcml2YXRlIF9fZ2V0UmVndWxhck1haW5HTFNMKCkge1xuICAgIHJldHVybiBgXG4gIHJldHVybiBnX2Rpc3RhbmNlO1xufVxudm9pZCBtYWluKCkge1xuICB1aW50IGNhbWVyYVNJRCA9IHVpbnQodV9jdXJyZW50Q29tcG9uZW50U0lEc1svKiBzaGFkZXJpdHk6IEB7V2VsbEtub3duQ29tcG9uZW50VElEcy5DYW1lcmFDb21wb25lbnRUSUR9ICovXSk7XG4gICR7dGhpcy5nZXRNYXRlcmlhbFNJREZvcldlYkdMKCl9XG4gIG1hdDQgdmlld01hdHJpeCA9IGdldF92aWV3TWF0cml4KGNhbWVyYVNJRCk7XG4gIG1hdDQgcHJvamVjdGlvbk1hdHJpeCA9IGdldF9wcm9qZWN0aW9uTWF0cml4KGNhbWVyYVNJRCk7XG4gIG1hdDQgaW52Vmlld01hdHJpeCA9IGludmVyc2Uodmlld01hdHJpeCk7XG4gIG1hdDQgaW52UHJvamVjdGlvbk1hdHJpeCA9IGludmVyc2UocHJvamVjdGlvbk1hdHJpeCk7XG5cbiAgdmVjMiB1diA9ICh2X3RleGNvb3JkXzAgLSAwLjUpICogMi4wO1xuXG4gIHZlYzQgbmVhclBvaW50ID0gaW52UHJvamVjdGlvbk1hdHJpeCAqIHZlYzQodXYsIC0xLjAsIDEuMCk7XG4gIG5lYXJQb2ludCAvPSBuZWFyUG9pbnQudztcbiAgdmVjNCBmYXJQb2ludCA9IGludlByb2plY3Rpb25NYXRyaXggKiB2ZWM0KHV2LCAxLjAsIDEuMCk7XG4gIGZhclBvaW50IC89IGZhclBvaW50Lnc7XG4gIHZlYzMgcm8gPSAoaW52Vmlld01hdHJpeCAqIHZlYzQobmVhclBvaW50Lnh5eiwgMS4wKSkueHl6O1xuICB2ZWMzIGZhcldvcmxkID0gKGludlZpZXdNYXRyaXggKiB2ZWM0KGZhclBvaW50Lnh5eiwgMS4wKSkueHl6O1xuICB2ZWMzIHJkID0gbm9ybWFsaXplKChpbnZWaWV3TWF0cml4ICogdmVjNChmYXJQb2ludC54eXogLSBuZWFyUG9pbnQueHl6LCAwLjApKS54eXopO1xuICBmbG9hdCBtYXhEaXN0ID0gbGVuZ3RoKGZhcldvcmxkIC0gcm8pO1xuXG4gIC8vIFNraXAgcmF5cyB0aGF0IG1pc3MgdGhlIGNvbnNlcnZhdGl2ZSB3b3JsZCBBQUJCIG9mIHRoZSBTREYgKHN1cHBsaWVkIHBlclxuICAvLyBjb21wb25lbnQgb3IgcGVyIG1lcmdlZCBncmFwaCBieSB0aGUgcGlwZWxpbmUpLiBSYXlzIHRoYXQgaW50ZXJzZWN0IGl0IGtlZXAgdGhlXG4gIC8vIGxlZ2FjeSBtYXJjaCBmcm9tIHRoZSBvcmlnaW4sIHNvIHRoZSBzYW1wbGVkIHN1cmZhY2UgYW5kIGl0cyBkZXB0aCBtb21lbnRzIG1hdGNoXG4gIC8vIHRoZSByZWZlcmVuY2VzOyBvbmx5IG1pc3NlcyBhcmUgY3V0IHNob3J0LlxuICBmbG9hdCBhYWJiVEVudGVyO1xuICBmbG9hdCBhYWJiVEV4aXQ7XG4gIGJvb2wgYWFiYkhpdHMgPSByblJheUFhYmJJbnRlcnZhbChcbiAgICBybyxcbiAgICByZCxcbiAgICBnZXRfcmF5bWFyY2hBYWJiTWluKG1hdGVyaWFsU0lELCAwdSksXG4gICAgZ2V0X3JheW1hcmNoQWFiYk1heChtYXRlcmlhbFNJRCwgMHUpLFxuICAgIGFhYmJURW50ZXIsXG4gICAgYWFiYlRFeGl0XG4gICk7XG4gIGlmICghYWFiYkhpdHMpIHtcbiAgICBkaXNjYXJkO1xuICB9XG5cbiAgZmxvYXQgaCA9IDEuMDtcbiAgZmxvYXQgdCA9IDAuMDtcbiAgZm9yIChpbnQgaSA9IDA7IGkgPCAyNTY7IGkrKykge1xuICAgIGggPSBtYXAocm8gKyByZCAqIHQpO1xuICAgIHQgKz0gaDtcbiAgICBpZiAoaCA8IDAuMDEgfHwgdCA+IG1heERpc3QpIHtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgICBpZiAodCA+IGFhYmJURXhpdCkge1xuICAgICAgaCA9IDEuMDtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgfVxuICBpZiAoaCA+PSAwLjAxIHx8IHQgPiBtYXhEaXN0KSB7XG4gICAgZGlzY2FyZDtcbiAgfVxuXG4gIHZlYzMgcCA9IHJvICsgcmQgKiB0O1xuICB2ZWM0IGNsaXBQb3MgPSBwcm9qZWN0aW9uTWF0cml4ICogdmlld01hdHJpeCAqIHZlYzQocCwgMS4wKTtcbiAgZmxvYXQgZGVwdGggPSBjbGFtcChjbGlwUG9zLnogLyBjbGlwUG9zLncgKiAwLjUgKyAwLjUsIDAuMCwgMS4wKTtcbiAgZ2xfRnJhZ0RlcHRoID0gZGVwdGg7XG4gIHJ0MCA9IHZlYzQoZGVwdGgsIGRlcHRoICogZGVwdGggKyAwLjI1ICogJHtSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnQuX19tb21lbnRGaWx0ZXJFcHNpbG9uKCl9LCAwLjAsIDEuMCk7XG59XG5gO1xuICB9XG5cbiAgcHJpdmF0ZSBfX2dldFJlZ3VsYXJNYWluV0dTTCgpIHtcbiAgICByZXR1cm4gYFxuICByZXR1cm4gZ19kaXN0YW5jZTtcbn1cbnN0cnVjdCBGcmFnbWVudE91dHB1dCB7XG4gIEBsb2NhdGlvbigwKSBjb2xvcjogdmVjNDxmMzI+LFxuICBAYnVpbHRpbihmcmFnX2RlcHRoKSBkZXB0aDogZjMyLFxufVxuQGZyYWdtZW50XG5mbiBtYWluKGlucHV0OiBWZXJ0ZXhPdXRwdXQpIC0+IEZyYWdtZW50T3V0cHV0IHtcbiAgdmFyIG91dHB1dDogRnJhZ21lbnRPdXRwdXQ7XG4gIGxldCBjYW1lcmFTSUQgPSB1bmlmb3JtRHJhd1BhcmFtZXRlcnMuY2FtZXJhU0lEO1xuICBsZXQgdmlld01hdHJpeCA9IGdldF92aWV3TWF0cml4KGNhbWVyYVNJRCk7XG4gIGxldCBwcm9qZWN0aW9uTWF0cml4ID0gZ2V0X3Byb2plY3Rpb25NYXRyaXgoY2FtZXJhU0lEKTtcbiAgbGV0IGludlZpZXdNYXRyaXggPSBpbnZlcnNlTWF0NCh2aWV3TWF0cml4KTtcbiAgbGV0IGludlByb2plY3Rpb25NYXRyaXggPSBpbnZlcnNlTWF0NChwcm9qZWN0aW9uTWF0cml4KTtcblxuICB2YXIgdXYgPSAoaW5wdXQudGV4Y29vcmRfMCAtIDAuNSkgKiAyLjA7XG4gIHV2LnkgPSAtdXYueTtcblxuICB2YXIgbmVhclBvaW50ID0gaW52UHJvamVjdGlvbk1hdHJpeCAqIHZlYzRmKHV2LCAwLjAsIDEuMCk7XG4gIG5lYXJQb2ludCA9IG5lYXJQb2ludCAvIG5lYXJQb2ludC53O1xuICB2YXIgZmFyUG9pbnQgPSBpbnZQcm9qZWN0aW9uTWF0cml4ICogdmVjNGYodXYsIDEuMCwgMS4wKTtcbiAgZmFyUG9pbnQgPSBmYXJQb2ludCAvIGZhclBvaW50Lnc7XG4gIGxldCBybyA9IChpbnZWaWV3TWF0cml4ICogdmVjNGYobmVhclBvaW50Lnh5eiwgMS4wKSkueHl6O1xuICBsZXQgZmFyV29ybGQgPSAoaW52Vmlld01hdHJpeCAqIHZlYzRmKGZhclBvaW50Lnh5eiwgMS4wKSkueHl6O1xuICBsZXQgcmQgPSBub3JtYWxpemUoKGludlZpZXdNYXRyaXggKiB2ZWM0ZihmYXJQb2ludC54eXogLSBuZWFyUG9pbnQueHl6LCAwLjApKS54eXopO1xuICBsZXQgbWF4RGlzdCA9IGxlbmd0aChmYXJXb3JsZCAtIHJvKTtcblxuICAvLyBTa2lwIHJheXMgdGhhdCBtaXNzIHRoZSBjb25zZXJ2YXRpdmUgd29ybGQgQUFCQiBvZiB0aGUgU0RGIChzdXBwbGllZCBwZXJcbiAgLy8gY29tcG9uZW50IG9yIHBlciBtZXJnZWQgZ3JhcGggYnkgdGhlIHBpcGVsaW5lKS4gUmF5cyB0aGF0IGludGVyc2VjdCBpdCBrZWVwIHRoZVxuICAvLyBsZWdhY3kgbWFyY2ggZnJvbSB0aGUgb3JpZ2luLCBzbyB0aGUgc2FtcGxlZCBzdXJmYWNlIGFuZCBpdHMgZGVwdGggbW9tZW50cyBtYXRjaFxuICAvLyB0aGUgcmVmZXJlbmNlczsgb25seSBtaXNzZXMgYXJlIGN1dCBzaG9ydC5cbiAgbGV0IGFhYmJJbnRlcnZhbCA9IHJuUmF5QWFiYkludGVydmFsKFxuICAgIHJvLFxuICAgIHJkLFxuICAgIGdldF9yYXltYXJjaEFhYmJNaW4odW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkLCAwdSksXG4gICAgZ2V0X3JheW1hcmNoQWFiYk1heCh1bmlmb3JtRHJhd1BhcmFtZXRlcnMubWF0ZXJpYWxTaWQsIDB1KVxuICApO1xuICBpZiAoIWFhYmJJbnRlcnZhbC5oaXRzKSB7XG4gICAgZGlzY2FyZDtcbiAgfVxuXG4gIHZhciBoID0gMS4wO1xuICB2YXIgdCA9IDAuMDtcbiAgZm9yICh2YXIgaSA9IDA7IGkgPCAyNTY7IGkrKykge1xuICAgIGggPSBtYXAocm8gKyByZCAqIHQpO1xuICAgIHQgKz0gaDtcbiAgICBpZiAoaCA8IDAuMDEgfHwgdCA+IG1heERpc3QpIHtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgICBpZiAodCA+IGFhYmJJbnRlcnZhbC50RXhpdCkge1xuICAgICAgaCA9IDEuMDtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgfVxuICBpZiAoaCA+PSAwLjAxIHx8IHQgPiBtYXhEaXN0KSB7XG4gICAgZGlzY2FyZDtcbiAgfVxuXG4gIGxldCBwID0gcm8gKyByZCAqIHQ7XG4gIGxldCBjbGlwUG9zID0gcHJvamVjdGlvbk1hdHJpeCAqIHZpZXdNYXRyaXggKiB2ZWM0ZihwLCAxLjApO1xuICBsZXQgZGVwdGggPSBjbGFtcChjbGlwUG9zLnogLyBjbGlwUG9zLncsIDAuMCwgMS4wKTtcbiAgb3V0cHV0LmRlcHRoID0gZGVwdGg7XG4gIG91dHB1dC5jb2xvciA9IHZlYzRmKGRlcHRoLCBkZXB0aCAqIGRlcHRoICsgMC4yNSAqICR7UmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0Ll9fbW9tZW50RmlsdGVyRXBzaWxvbigpfSwgMC4wLCAxLjApO1xuICByZXR1cm4gb3V0cHV0O1xufVxuYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBQb2ludCBsaWdodCBwYXJhYm9sb2lkIHNoYWRvdyBtYXAgbWFpbjogcmVjb25zdHJ1Y3RzIHRoZSBsaWdodC1zcGFjZSBkaXJlY3Rpb24gZnJvbVxuICAgKiB0aGUgcGFyYWJvbG9pZCB0ZXh0dXJlIGNvb3JkaW5hdGUsIG1hcmNoZXMgZnJvbSB0aGUgbGlnaHQgcG9zaXRpb24sIGFuZCB3cml0ZXMgdGhlXG4gICAqIG5vcm1hbGl6ZWQgZGlzdGFuY2UgbW9tZW50cyBpbnRvIHRoZSBoZW1pc3BoZXJlIGNoYW5uZWxzLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFBhcmFib2xvaWRNYWluR0xTTCgpIHtcbiAgICBjb25zdCBpc0Zyb250ID0gdGhpcy5fX2tpbmQgPT09ICdwYXJhYm9sb2lkRnJvbnQnO1xuICAgIGNvbnN0IHNpZ25IZW1pc3BoZXJlID0gaXNGcm9udCA/ICcxLjAnIDogJy0xLjAnO1xuICAgIGNvbnN0IGNoYW5uZWxXcml0ZXMgPSBpc0Zyb250ID8gJ3J0MCA9IHZlYzQoZGVwdGgsIG1vbWVudCwgMS4wLCAxLjApOycgOiAncnQwID0gdmVjNCgxLjAsIDEuMCwgZGVwdGgsIG1vbWVudCk7JztcbiAgICByZXR1cm4gYFxuICByZXR1cm4gZ19kaXN0YW5jZTtcbn1cbnZvaWQgbWFpbigpIHtcbiAgdWludCBtYXRlcmlhbFNJRCA9IHVpbnQodV9jdXJyZW50Q29tcG9uZW50U0lEc1swXSk7XG5cbiAgdmVjMiB1diA9IHZfdGV4Y29vcmRfMCAqIDIuMCAtIDEuMDtcbiAgZmxvYXQgcjIgPSBkb3QodXYsIHV2KTtcbiAgaWYgKHIyID4gMS4wKSB7XG4gICAgZGlzY2FyZDtcbiAgfVxuICBmbG9hdCBzaWduSGVtaXNwaGVyZSA9ICR7c2lnbkhlbWlzcGhlcmV9O1xuICBmbG9hdCBseiA9IHNpZ25IZW1pc3BoZXJlICogKDEuMCAtIHIyKSAvICgxLjAgKyByMik7XG4gIHZlYzMgcmQgPSBub3JtYWxpemUodmVjMyh1diAqICgxLjAgKyBzaWduSGVtaXNwaGVyZSAqIGx6KSwgbHopKTtcblxuICBpbnQgbGlnaHRJbmRleCA9IGdldF9saWdodEluZGV4KG1hdGVyaWFsU0lELCAwdSk7XG4gIHZlYzMgcm8gPSBnZXRfbGlnaHRQb3NpdGlvbih1aW50KGxpZ2h0SW5kZXgpKTtcbiAgZmxvYXQgZmFyUGxhbmUgPSBnZXRfc2hhZG93RmFyUGxhbmUobWF0ZXJpYWxTSUQsIDB1KTtcblxuICAvLyBTa2lwIHJheXMgdGhhdCBtaXNzIHRoZSBjb25zZXJ2YXRpdmUgd29ybGQgQUFCQiBvZiB0aGUgU0RGLiBSYXlzIHRoYXQgaW50ZXJzZWN0XG4gIC8vIGl0IGtlZXAgdGhlIGxlZ2FjeSBtYXJjaCBmcm9tIHRoZSBsaWdodCBwb3NpdGlvbiwgc28gdGhlIHNhbXBsZWQgc3VyZmFjZSBhbmQgaXRzXG4gIC8vIG1vbWVudHMgbWF0Y2ggdGhlIHJlZmVyZW5jZXM7IG9ubHkgbWlzc2VzIGFyZSBjdXQgc2hvcnQuXG4gIGZsb2F0IGFhYmJURW50ZXI7XG4gIGZsb2F0IGFhYmJURXhpdDtcbiAgYm9vbCBhYWJiSGl0cyA9IHJuUmF5QWFiYkludGVydmFsKFxuICAgIHJvLFxuICAgIHJkLFxuICAgIGdldF9yYXltYXJjaEFhYmJNaW4obWF0ZXJpYWxTSUQsIDB1KSxcbiAgICBnZXRfcmF5bWFyY2hBYWJiTWF4KG1hdGVyaWFsU0lELCAwdSksXG4gICAgYWFiYlRFbnRlcixcbiAgICBhYWJiVEV4aXRcbiAgKTtcbiAgaWYgKCFhYWJiSGl0cykge1xuICAgIGRpc2NhcmQ7XG4gIH1cblxuICBmbG9hdCBoID0gMS4wO1xuICBmbG9hdCB0ID0gMC4wO1xuICBmb3IgKGludCBpID0gMDsgaSA8IDI1NjsgaSsrKSB7XG4gICAgaCA9IG1hcChybyArIHJkICogdCk7XG4gICAgdCArPSBoO1xuICAgIGlmIChoIDwgMC4wMSB8fCB0ID4gZmFyUGxhbmUpIHtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgICBpZiAodCA+IGFhYmJURXhpdCkge1xuICAgICAgaCA9IDEuMDtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgfVxuICBpZiAoaCA+PSAwLjAxIHx8IHQgPiBmYXJQbGFuZSkge1xuICAgIGRpc2NhcmQ7XG4gIH1cblxuICB2ZWMzIHAgPSBybyArIHJkICogdDtcbiAgZmxvYXQgZGVwdGggPSBjbGFtcChsZW5ndGgocCAtIHJvKSAvIGZhclBsYW5lLCAwLjAsIDEuMCk7XG4gIGdsX0ZyYWdEZXB0aCA9IGRlcHRoO1xuICBmbG9hdCBtb21lbnQgPSBkZXB0aCAqIGRlcHRoICsgMC4yNSAqICR7UmF5bWFyY2hpbmdTaGFkb3dTaGFkZXJQYXJ0Ll9fbW9tZW50RmlsdGVyRXBzaWxvbigpfTtcbiAgJHtjaGFubmVsV3JpdGVzfVxufVxuYDtcbiAgfVxuXG4gIHByaXZhdGUgX19nZXRQYXJhYm9sb2lkTWFpbldHU0woKSB7XG4gICAgY29uc3QgaXNGcm9udCA9IHRoaXMuX19raW5kID09PSAncGFyYWJvbG9pZEZyb250JztcbiAgICBjb25zdCBzaWduSGVtaXNwaGVyZSA9IGlzRnJvbnQgPyAnMS4wJyA6ICctMS4wJztcbiAgICBjb25zdCBjaGFubmVsV3JpdGVzID0gaXNGcm9udFxuICAgICAgPyAnb3V0cHV0LmNvbG9yID0gdmVjNGYoZGVwdGgsIG1vbWVudCwgMS4wLCAxLjApOydcbiAgICAgIDogJ291dHB1dC5jb2xvciA9IHZlYzRmKDEuMCwgMS4wLCBkZXB0aCwgbW9tZW50KTsnO1xuICAgIHJldHVybiBgXG4gIHJldHVybiBnX2Rpc3RhbmNlO1xufVxuc3RydWN0IEZyYWdtZW50T3V0cHV0IHtcbiAgQGxvY2F0aW9uKDApIGNvbG9yOiB2ZWM0PGYzMj4sXG4gIEBidWlsdGluKGZyYWdfZGVwdGgpIGRlcHRoOiBmMzIsXG59XG5AZnJhZ21lbnRcbmZuIG1haW4oaW5wdXQ6IFZlcnRleE91dHB1dCkgLT4gRnJhZ21lbnRPdXRwdXQge1xuICB2YXIgb3V0cHV0OiBGcmFnbWVudE91dHB1dDtcbiAgbGV0IG1hdGVyaWFsU0lEID0gdW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkO1xuXG4gIHZhciB1diA9IGlucHV0LnRleGNvb3JkXzAgKiAyLjAgLSAxLjA7XG4gIHV2LnkgPSAtdXYueTtcbiAgbGV0IHIyID0gZG90KHV2LCB1dik7XG4gIGlmIChyMiA+IDEuMCkge1xuICAgIGRpc2NhcmQ7XG4gIH1cbiAgbGV0IHNpZ25IZW1pc3BoZXJlID0gJHtzaWduSGVtaXNwaGVyZX07XG4gIGxldCBseiA9IHNpZ25IZW1pc3BoZXJlICogKDEuMCAtIHIyKSAvICgxLjAgKyByMik7XG4gIGxldCByZCA9IG5vcm1hbGl6ZSh2ZWMzZih1diAqICgxLjAgKyBzaWduSGVtaXNwaGVyZSAqIGx6KSwgbHopKTtcblxuICBsZXQgbGlnaHRJbmRleCA9IGdldF9saWdodEluZGV4KG1hdGVyaWFsU0lELCAwdSk7XG4gIGxldCBybyA9IGdldF9saWdodFBvc2l0aW9uKHUzMihsaWdodEluZGV4KSk7XG4gIGxldCBmYXJQbGFuZSA9IGdldF9zaGFkb3dGYXJQbGFuZShtYXRlcmlhbFNJRCwgMHUpO1xuXG4gIC8vIFNraXAgcmF5cyB0aGF0IG1pc3MgdGhlIGNvbnNlcnZhdGl2ZSB3b3JsZCBBQUJCIG9mIHRoZSBTREYuIFJheXMgdGhhdCBpbnRlcnNlY3RcbiAgLy8gaXQga2VlcCB0aGUgbGVnYWN5IG1hcmNoIGZyb20gdGhlIGxpZ2h0IHBvc2l0aW9uLCBzbyB0aGUgc2FtcGxlZCBzdXJmYWNlIGFuZCBpdHNcbiAgLy8gbW9tZW50cyBtYXRjaCB0aGUgcmVmZXJlbmNlczsgb25seSBtaXNzZXMgYXJlIGN1dCBzaG9ydC5cbiAgbGV0IGFhYmJJbnRlcnZhbCA9IHJuUmF5QWFiYkludGVydmFsKFxuICAgIHJvLFxuICAgIHJkLFxuICAgIGdldF9yYXltYXJjaEFhYmJNaW4odW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkLCAwdSksXG4gICAgZ2V0X3JheW1hcmNoQWFiYk1heCh1bmlmb3JtRHJhd1BhcmFtZXRlcnMubWF0ZXJpYWxTaWQsIDB1KVxuICApO1xuICBpZiAoIWFhYmJJbnRlcnZhbC5oaXRzKSB7XG4gICAgZGlzY2FyZDtcbiAgfVxuXG4gIHZhciBoID0gMS4wO1xuICB2YXIgdCA9IDAuMDtcbiAgZm9yICh2YXIgaSA9IDA7IGkgPCAyNTY7IGkrKykge1xuICAgIGggPSBtYXAocm8gKyByZCAqIHQpO1xuICAgIHQgKz0gaDtcbiAgICBpZiAoaCA8IDAuMDEgfHwgdCA+IGZhclBsYW5lKSB7XG4gICAgICBicmVhaztcbiAgICB9XG4gICAgaWYgKHQgPiBhYWJiSW50ZXJ2YWwudEV4aXQpIHtcbiAgICAgIGggPSAxLjA7XG4gICAgICBicmVhaztcbiAgICB9XG4gIH1cbiAgaWYgKGggPj0gMC4wMSB8fCB0ID4gZmFyUGxhbmUpIHtcbiAgICBkaXNjYXJkO1xuICB9XG5cbiAgbGV0IHAgPSBybyArIHJkICogdDtcbiAgbGV0IGRlcHRoID0gY2xhbXAobGVuZ3RoKHAgLSBybykgLyBmYXJQbGFuZSwgMC4wLCAxLjApO1xuICBvdXRwdXQuZGVwdGggPSBkZXB0aDtcbiAgbGV0IG1vbWVudCA9IGRlcHRoICogZGVwdGggKyAwLjI1ICogJHtSYXltYXJjaGluZ1NoYWRvd1NoYWRlclBhcnQuX19tb21lbnRGaWx0ZXJFcHNpbG9uKCl9O1xuICAke2NoYW5uZWxXcml0ZXN9XG4gIHJldHVybiBvdXRwdXQ7XG59XG5gO1xuICB9XG5cbiAgLyoqXG4gICAqIFRoZSBtZXNoIGNhc3RlciBhZGRzIDAuMjUgKiAoZEZkeChkZXB0aCleMiArIGRGZHkoZGVwdGgpXjIpIHRvIE0yIGFzIGEgZmlsdGVyIHRlcm0uXG4gICAqIFRoZSByYXltYXJjaGluZyBzaGFkaW5nIHJ1bnMgaW4gbm9uLXVuaWZvcm0gY29udHJvbCBmbG93LCB3aGVyZSBXR1NMIGZvcmJpZHNcbiAgICogZGVyaXZhdGl2ZXMsIHNvIGEgc21hbGwgY29uc3RhbnQgdGVybSBpcyB1c2VkIGluc3RlYWQgdG8ga2VlcCB0aGUgc2FtZSBzZWxmLXNoYWRvd1xuICAgKiBhY25lIGJlaGF2aW9yLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19tb21lbnRGaWx0ZXJFcHNpbG9uKCkge1xuICAgIHJldHVybiAnMWUtNic7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUFxQjtBQUc5QixTQUFTLDZCQUE2QjtBQW9CL0IsSUFBTSw4QkFBTixNQUFNLHFDQUFvQyxzQkFBc0I7QUFBQSxFQUdyRSxZQUFZLE1BQXVDO0FBQ2pELFVBQU07QUFDTixTQUFLQSxLQUFTO0FBQUEsRUFDaEI7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBTUEsSUFBSSxvQkFBb0I7QUFDdEIsV0FBTztBQUFBLEVBQ1Q7QUFBQTtBQUFBLEVBR0EsaUNBQW9EO0FBQ2xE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O0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLHdDQXlDQyw2QkFBNEJLLEdBQXNCLENBQUM7QUFBQSxJQUN2RixhQUFhO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFJZjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBZUEsS0FBd0I7QUFDckMsV0FBTztBQUFBLEVBQ1Q7QUFDRjsiLAogICJuYW1lcyI6IFsiX19raW5kIiwgIl9fZ2V0UmVndWxhck1haW5XR1NMIiwgIl9fZ2V0UGFyYWJvbG9pZE1haW5XR1NMIiwgIl9fZ2V0UmVndWxhck1haW5HTFNMIiwgIl9fZ2V0UGFyYWJvbG9pZE1haW5HTFNMIiwgIl9fbW9tZW50RmlsdGVyRXBzaWxvbiJdCn0K
