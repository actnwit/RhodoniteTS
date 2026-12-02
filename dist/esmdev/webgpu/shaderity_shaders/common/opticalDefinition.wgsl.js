// shaderity:/Users/emadurandal/ghq/github.com/actnwit/RhodoniteEditor2/submodules/RhodoniteTS/src/webgpu/shaderity_shaders/common/opticalDefinition.wgsl
var code = `struct Light {
  lightType: i32, // 0 = directional, 1 = point, 2 = spot
  position: vec3<f32>,
  intensity: vec3<f32>,
  attenuatedIntensity: vec3<f32>,
  directionOfLightObject: vec3<f32>,
  direction: vec3<f32>, // direction of light vector, equal to normalize(light.pointToLight)
  pointToLight: vec3<f32>, // not normalized
  innerConeCos: f32,
  outerConeCos: f32,
  effectiveRange: f32,
};

// https://github.com/KhronosGroup/glTF/blob/master/extensions/2.0/Khronos/KHR_lights_punctual/README.md#range-property
fn getRangeAttenuationAt(distanceSquared: f32, effectiveRange: f32) -> f32
{
  // means no range limit
  if (effectiveRange <= 0.0)
  {
    return 1.0 / distanceSquared;
  }
  // (distance / range)^4 as multiplications: this runs for every light in every fragment.
  let invRangeSquared = 1.0 / (effectiveRange * effectiveRange);
  let ratio4 = distanceSquared * distanceSquared * invRangeSquared * invRangeSquared;
  return max(min(1.0 - ratio4, 1.0), 0.0) / distanceSquared;
}

fn getRangeAttenuation(light: Light) -> f32
{
  return getRangeAttenuationAt(dot(light.pointToLight, light.pointToLight), light.effectiveRange);
}

// https://github.com/KhronosGroup/glTF/blob/master/extensions/2.0/Khronos/KHR_lights_punctual/README.md#inner-and-outer-cone-angles
fn getSpotAttenuation(light: Light) -> f32
{
  let actualCos = dot(light.direction, -light.directionOfLightObject);
  if (actualCos > light.outerConeCos) {
    if (actualCos < light.innerConeCos) {
      let attenuation = (actualCos - light.outerConeCos) / (light.innerConeCos - light.outerConeCos);
      return attenuation * attenuation;
    }
    return 1.0;
  }
  return 0.0;
}

fn getLightAttenuated(light: Light) -> Light {
  var newLight: Light = light;
  newLight.attenuatedIntensity = light.intensity;
  // if (light.lightType == 0) { // Directional Light
    // Directional Light don't attenuate geometically
  // }

  // Point Light && Spot Light
  if (light.lightType != 0)
  {
    newLight.attenuatedIntensity *= getRangeAttenuation(light);
  }
  // Spot Light
  if (light.lightType == 2)
  {
    newLight.attenuatedIntensity *= getSpotAttenuation(light);
  }

  return newLight;
}

fn getLight(lightIdx: u32, v_position_inWorld: vec3<f32>) -> Light {
  let lightPosition: vec3<f32> = get_lightPosition(lightIdx);
  let lightProperty: vec4<f32> = get_lightProperty(lightIdx);
  var light: Light;
  light.directionOfLightObject = vec3<f32>(0.0, 0.0, 0.0);
  let lightType = lightProperty.x;
  light.effectiveRange = lightProperty.y;
  light.innerConeCos = lightProperty.z;
  light.outerConeCos = lightProperty.w;
  light.position = lightPosition;

  // Ambient lights (type 3) are not evaluated per light: the light lists do not contain them, and their sum is
  // added by the shading models (get_ambientLightIntensity). The legacy shaders that loop over all the light
  // components treat them as disabled.
  if (lightType < -0.5 || lightType > 2.5) { // disabled light or ambient light
    light.intensity = vec3f(0.0);
    light.attenuatedIntensity = vec3f(0.0);
    light.lightType = -1;
    return light;
  }

  if (0.75 < lightType) { // is point light or spot light
    light.pointToLight = lightPosition - v_position_inWorld;
    light.direction = normalize(light.pointToLight);
    light.lightType = 1;

    // The attenuation is computed before the intensity and (for spot lights) the object-space direction are
    // read. A light outside its range or cone contributes exactly zero, so those reads are skipped. The callers
    // only use the attenuated intensity and the direction of such a light.
    let rangeAttenuation = getRangeAttenuationAt(
      dot(light.pointToLight, light.pointToLight), light.effectiveRange);
    if (!(rangeAttenuation > 0.0)) {
      light.intensity = vec3f(0.0);
      light.attenuatedIntensity = vec3f(0.0);
      return light;
    }

    if (lightType > 1.75) { // is spot light
      light.lightType = 2;
      light.directionOfLightObject = get_lightDirection(lightIdx);
      let spotAttenuation = getSpotAttenuation(light);
      if (!(spotAttenuation > 0.0)) {
        light.intensity = vec3f(0.0);
        light.attenuatedIntensity = vec3f(0.0);
        return light;
      }
      // Defer the intensity read until the light actually contributes.
      light.intensity = get_lightIntensity(lightIdx) * M_PI; // Punctual Light
      light.attenuatedIntensity = light.intensity * rangeAttenuation * spotAttenuation;
      return light;
    }

    light.intensity = get_lightIntensity(lightIdx) * M_PI; // Punctual Light
    light.attenuatedIntensity = light.intensity * rangeAttenuation;
    return light;
  }

  // is Directional Light
  light.lightType = 0;
  light.directionOfLightObject = get_lightDirection(lightIdx);
  light.direction = normalize(light.directionOfLightObject * -1.0);
  light.intensity = get_lightIntensity(lightIdx) * M_PI; // Punctual Light
  light.attenuatedIntensity = light.intensity;
  return light;
}

// Clustered Forward light list (see src/foundation/renderer/lightCluster/LightClusterLayout.ts).
// The list a fragment iterates is a concatenation of two parts:
// - the "first" part: lights that are always evaluated (directional lights and lights without a range), read from
//   the all-light list in the clusteredLightData global property;
// - the "second" part: the local lights of the cluster of the fragment, read from the light index list of the
//   camera's view region (only when the camera has light clusters).
// Without a view region the list is the all-light list, i.e. all enabled lights.
struct LightList {
  count: u32,      // the number of lights in the list
  firstCount: u32, // the number of lights read from the all-light list
  secondBase: u32, // the vec4 index of the cluster lights in the light index list of the view
};

// The default is the all-light list (no clustering): every fragment evaluates all enabled lights.
fn getLightList(positionInWorld: vec3<f32>, cameraSID: u32) -> LightList {
  let header = get_clusteredLightData(0u, 0u); // (allCount, globalCount, localCount, sphereBase)
  var list: LightList;
  list.count = u32(header.x);
  list.firstCount = u32(header.x);
  list.secondBase = 0u;
#ifdef RN_IS_PIXEL_SHADER
  // The vec4 index of the view region of this camera, -1 when the camera has no clusters (LightClusterSystem
  // sets it on the camera component; the value is read from the GPU instance data).
  let viewBase = get_lightClusterViewInfo(cameraSID).x;
  if (viewBase >= 0.0) {
    let base = u32(viewBase);
    let grid = fetchElement(base + 4u); // (gridX, gridY, gridZ, state)
    if (grid.w == 0.0) {
      let p = vec4<f32>(positionInWorld, 1.0);
      // w is the eye-plane distance: fragments behind the near plane (w <= 0) use the all-light list.
      let w = dot(fetchElement(base + 2u), p);
      if (w > 0.0) {
        let slice = fetchElement(base + 5u); // (sliceScale, sliceBias, zNear, zFar)
        // The tile coordinates are already in grid units (the header rows are scaled by 0.5 * grid), and the
        // depth slice uses the same logarithmic mapping as the cluster build. Clamping is correct because the
        // clusters at the border of the grid extend to infinity.
        let cell = vec3<f32>(
          dot(fetchElement(base), p) / w,
          dot(fetchElement(base + 1u), p) / w,
          log(max(dot(fetchElement(base + 3u), p), 1.0e-30)) * slice.x + slice.y);
        let c = vec3<u32>(clamp(floor(cell), vec3<f32>(0.0), grid.xyz - 1.0));
        let gridX = u32(grid.x);
        let gridY = u32(grid.y);
        // The cluster index layout: (z * gridY + y) * gridX + x.
        let clusterIndex = (c.z * gridY + c.y) * gridX + c.x;
        // The cluster table starts after the 6 header vec4s; the light index list after the table.
        let tableEntry = fetchElement(base + 6u + clusterIndex); // (offset, count, 0, 0)
        let clusterCount = gridX * gridY * u32(grid.z);
        // The first part is only the lights that can not be culled; the local lights of the whole scene are
        // replaced by the local lights of this cluster.
        list.firstCount = u32(header.y);
        list.secondBase = base + 6u + clusterCount + u32(tableEntry.x);
        list.count = list.firstCount + u32(tableEntry.y);
      }
    }
  }
#endif
  return list;
}

// Returns (light component SID, shadow slot (-1: none)) of the n-th light of the list.
// The entries are packed as lightComponentSID + 65536 * (shadowSlot + 1) (see LightClusterLayout.ts), so the SID is
// the low 16 bits and the slot is the next bits minus one. Entries are stored 4 per vec4 in both parts of the list.
fn getLightRef(list: LightList, n: u32) -> vec2<i32> {
  var entry: f32;
  if (n < list.firstCount) {
    // First part: the all-light list, which starts after the global header vec4.
    let entries = get_clusteredLightData(0u, 1u + (n >> 2u));
    entry = entries[n & 3u];
  } else {
    // Second part: the light index list of the cluster, at secondBase (plus the vec4 and the component of n).
    let e = n - list.firstCount;
    let entries = fetchElement(list.secondBase + (e >> 2u));
    entry = entries[e & 3u];
  }
  let packed = i32(entry);
  return vec2<i32>(packed & 0xFFFF, (packed >> 16u) - 1);
}
`;
var shaderStage = "fragment";
var isFragmentShader = true;
var opticalDefinition_default = { code, shaderStage, isFragmentShader };
export {
  code,
  opticalDefinition_default as default,
  isFragmentShader,
  shaderStage
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic2hhZGVyaXR5Oi9Vc2Vycy9lbWFkdXJhbmRhbC9naHEvZ2l0aHViLmNvbS9hY3Rud2l0L1Job2Rvbml0ZUVkaXRvcjIvc3VibW9kdWxlcy9SaG9kb25pdGVUUy9zcmMvd2ViZ3B1L3NoYWRlcml0eV9zaGFkZXJzL2NvbW1vbi9vcHRpY2FsRGVmaW5pdGlvbi53Z3NsIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJ7XCJjb2RlXCI6XCJzdHJ1Y3QgTGlnaHQge1xcbiAgbGlnaHRUeXBlOiBpMzIsIC8vIDAgPSBkaXJlY3Rpb25hbCwgMSA9IHBvaW50LCAyID0gc3BvdFxcbiAgcG9zaXRpb246IHZlYzM8ZjMyPixcXG4gIGludGVuc2l0eTogdmVjMzxmMzI+LFxcbiAgYXR0ZW51YXRlZEludGVuc2l0eTogdmVjMzxmMzI+LFxcbiAgZGlyZWN0aW9uT2ZMaWdodE9iamVjdDogdmVjMzxmMzI+LFxcbiAgZGlyZWN0aW9uOiB2ZWMzPGYzMj4sIC8vIGRpcmVjdGlvbiBvZiBsaWdodCB2ZWN0b3IsIGVxdWFsIHRvIG5vcm1hbGl6ZShsaWdodC5wb2ludFRvTGlnaHQpXFxuICBwb2ludFRvTGlnaHQ6IHZlYzM8ZjMyPiwgLy8gbm90IG5vcm1hbGl6ZWRcXG4gIGlubmVyQ29uZUNvczogZjMyLFxcbiAgb3V0ZXJDb25lQ29zOiBmMzIsXFxuICBlZmZlY3RpdmVSYW5nZTogZjMyLFxcbn07XFxuXFxuLy8gaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGL2Jsb2IvbWFzdGVyL2V4dGVuc2lvbnMvMi4wL0tocm9ub3MvS0hSX2xpZ2h0c19wdW5jdHVhbC9SRUFETUUubWQjcmFuZ2UtcHJvcGVydHlcXG5mbiBnZXRSYW5nZUF0dGVudWF0aW9uQXQoZGlzdGFuY2VTcXVhcmVkOiBmMzIsIGVmZmVjdGl2ZVJhbmdlOiBmMzIpIC0+IGYzMlxcbntcXG4gIC8vIG1lYW5zIG5vIHJhbmdlIGxpbWl0XFxuICBpZiAoZWZmZWN0aXZlUmFuZ2UgPD0gMC4wKVxcbiAge1xcbiAgICByZXR1cm4gMS4wIC8gZGlzdGFuY2VTcXVhcmVkO1xcbiAgfVxcbiAgLy8gKGRpc3RhbmNlIC8gcmFuZ2UpXjQgYXMgbXVsdGlwbGljYXRpb25zOiB0aGlzIHJ1bnMgZm9yIGV2ZXJ5IGxpZ2h0IGluIGV2ZXJ5IGZyYWdtZW50LlxcbiAgbGV0IGludlJhbmdlU3F1YXJlZCA9IDEuMCAvIChlZmZlY3RpdmVSYW5nZSAqIGVmZmVjdGl2ZVJhbmdlKTtcXG4gIGxldCByYXRpbzQgPSBkaXN0YW5jZVNxdWFyZWQgKiBkaXN0YW5jZVNxdWFyZWQgKiBpbnZSYW5nZVNxdWFyZWQgKiBpbnZSYW5nZVNxdWFyZWQ7XFxuICByZXR1cm4gbWF4KG1pbigxLjAgLSByYXRpbzQsIDEuMCksIDAuMCkgLyBkaXN0YW5jZVNxdWFyZWQ7XFxufVxcblxcbmZuIGdldFJhbmdlQXR0ZW51YXRpb24obGlnaHQ6IExpZ2h0KSAtPiBmMzJcXG57XFxuICByZXR1cm4gZ2V0UmFuZ2VBdHRlbnVhdGlvbkF0KGRvdChsaWdodC5wb2ludFRvTGlnaHQsIGxpZ2h0LnBvaW50VG9MaWdodCksIGxpZ2h0LmVmZmVjdGl2ZVJhbmdlKTtcXG59XFxuXFxuLy8gaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGL2Jsb2IvbWFzdGVyL2V4dGVuc2lvbnMvMi4wL0tocm9ub3MvS0hSX2xpZ2h0c19wdW5jdHVhbC9SRUFETUUubWQjaW5uZXItYW5kLW91dGVyLWNvbmUtYW5nbGVzXFxuZm4gZ2V0U3BvdEF0dGVudWF0aW9uKGxpZ2h0OiBMaWdodCkgLT4gZjMyXFxue1xcbiAgbGV0IGFjdHVhbENvcyA9IGRvdChsaWdodC5kaXJlY3Rpb24sIC1saWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0KTtcXG4gIGlmIChhY3R1YWxDb3MgPiBsaWdodC5vdXRlckNvbmVDb3MpIHtcXG4gICAgaWYgKGFjdHVhbENvcyA8IGxpZ2h0LmlubmVyQ29uZUNvcykge1xcbiAgICAgIGxldCBhdHRlbnVhdGlvbiA9IChhY3R1YWxDb3MgLSBsaWdodC5vdXRlckNvbmVDb3MpIC8gKGxpZ2h0LmlubmVyQ29uZUNvcyAtIGxpZ2h0Lm91dGVyQ29uZUNvcyk7XFxuICAgICAgcmV0dXJuIGF0dGVudWF0aW9uICogYXR0ZW51YXRpb247XFxuICAgIH1cXG4gICAgcmV0dXJuIDEuMDtcXG4gIH1cXG4gIHJldHVybiAwLjA7XFxufVxcblxcbmZuIGdldExpZ2h0QXR0ZW51YXRlZChsaWdodDogTGlnaHQpIC0+IExpZ2h0IHtcXG4gIHZhciBuZXdMaWdodDogTGlnaHQgPSBsaWdodDtcXG4gIG5ld0xpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSBsaWdodC5pbnRlbnNpdHk7XFxuICAvLyBpZiAobGlnaHQubGlnaHRUeXBlID09IDApIHsgLy8gRGlyZWN0aW9uYWwgTGlnaHRcXG4gICAgLy8gRGlyZWN0aW9uYWwgTGlnaHQgZG9uJ3QgYXR0ZW51YXRlIGdlb21ldGljYWxseVxcbiAgLy8gfVxcblxcbiAgLy8gUG9pbnQgTGlnaHQgJiYgU3BvdCBMaWdodFxcbiAgaWYgKGxpZ2h0LmxpZ2h0VHlwZSAhPSAwKVxcbiAge1xcbiAgICBuZXdMaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5ICo9IGdldFJhbmdlQXR0ZW51YXRpb24obGlnaHQpO1xcbiAgfVxcbiAgLy8gU3BvdCBMaWdodFxcbiAgaWYgKGxpZ2h0LmxpZ2h0VHlwZSA9PSAyKVxcbiAge1xcbiAgICBuZXdMaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5ICo9IGdldFNwb3RBdHRlbnVhdGlvbihsaWdodCk7XFxuICB9XFxuXFxuICByZXR1cm4gbmV3TGlnaHQ7XFxufVxcblxcbmZuIGdldExpZ2h0KGxpZ2h0SWR4OiB1MzIsIHZfcG9zaXRpb25faW5Xb3JsZDogdmVjMzxmMzI+KSAtPiBMaWdodCB7XFxuICBsZXQgbGlnaHRQb3NpdGlvbjogdmVjMzxmMzI+ID0gZ2V0X2xpZ2h0UG9zaXRpb24obGlnaHRJZHgpO1xcbiAgbGV0IGxpZ2h0UHJvcGVydHk6IHZlYzQ8ZjMyPiA9IGdldF9saWdodFByb3BlcnR5KGxpZ2h0SWR4KTtcXG4gIHZhciBsaWdodDogTGlnaHQ7XFxuICBsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ID0gdmVjMzxmMzI+KDAuMCwgMC4wLCAwLjApO1xcbiAgbGV0IGxpZ2h0VHlwZSA9IGxpZ2h0UHJvcGVydHkueDtcXG4gIGxpZ2h0LmVmZmVjdGl2ZVJhbmdlID0gbGlnaHRQcm9wZXJ0eS55O1xcbiAgbGlnaHQuaW5uZXJDb25lQ29zID0gbGlnaHRQcm9wZXJ0eS56O1xcbiAgbGlnaHQub3V0ZXJDb25lQ29zID0gbGlnaHRQcm9wZXJ0eS53O1xcbiAgbGlnaHQucG9zaXRpb24gPSBsaWdodFBvc2l0aW9uO1xcblxcbiAgLy8gQW1iaWVudCBsaWdodHMgKHR5cGUgMykgYXJlIG5vdCBldmFsdWF0ZWQgcGVyIGxpZ2h0OiB0aGUgbGlnaHQgbGlzdHMgZG8gbm90IGNvbnRhaW4gdGhlbSwgYW5kIHRoZWlyIHN1bSBpc1xcbiAgLy8gYWRkZWQgYnkgdGhlIHNoYWRpbmcgbW9kZWxzIChnZXRfYW1iaWVudExpZ2h0SW50ZW5zaXR5KS4gVGhlIGxlZ2FjeSBzaGFkZXJzIHRoYXQgbG9vcCBvdmVyIGFsbCB0aGUgbGlnaHRcXG4gIC8vIGNvbXBvbmVudHMgdHJlYXQgdGhlbSBhcyBkaXNhYmxlZC5cXG4gIGlmIChsaWdodFR5cGUgPCAtMC41IHx8IGxpZ2h0VHlwZSA+IDIuNSkgeyAvLyBkaXNhYmxlZCBsaWdodCBvciBhbWJpZW50IGxpZ2h0XFxuICAgIGxpZ2h0LmludGVuc2l0eSA9IHZlYzNmKDAuMCk7XFxuICAgIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSB2ZWMzZigwLjApO1xcbiAgICBsaWdodC5saWdodFR5cGUgPSAtMTtcXG4gICAgcmV0dXJuIGxpZ2h0O1xcbiAgfVxcblxcbiAgaWYgKDAuNzUgPCBsaWdodFR5cGUpIHsgLy8gaXMgcG9pbnQgbGlnaHQgb3Igc3BvdCBsaWdodFxcbiAgICBsaWdodC5wb2ludFRvTGlnaHQgPSBsaWdodFBvc2l0aW9uIC0gdl9wb3NpdGlvbl9pbldvcmxkO1xcbiAgICBsaWdodC5kaXJlY3Rpb24gPSBub3JtYWxpemUobGlnaHQucG9pbnRUb0xpZ2h0KTtcXG4gICAgbGlnaHQubGlnaHRUeXBlID0gMTtcXG5cXG4gICAgLy8gVGhlIGF0dGVudWF0aW9uIGlzIGNvbXB1dGVkIGJlZm9yZSB0aGUgaW50ZW5zaXR5IGFuZCAoZm9yIHNwb3QgbGlnaHRzKSB0aGUgb2JqZWN0LXNwYWNlIGRpcmVjdGlvbiBhcmVcXG4gICAgLy8gcmVhZC4gQSBsaWdodCBvdXRzaWRlIGl0cyByYW5nZSBvciBjb25lIGNvbnRyaWJ1dGVzIGV4YWN0bHkgemVybywgc28gdGhvc2UgcmVhZHMgYXJlIHNraXBwZWQuIFRoZSBjYWxsZXJzXFxuICAgIC8vIG9ubHkgdXNlIHRoZSBhdHRlbnVhdGVkIGludGVuc2l0eSBhbmQgdGhlIGRpcmVjdGlvbiBvZiBzdWNoIGEgbGlnaHQuXFxuICAgIGxldCByYW5nZUF0dGVudWF0aW9uID0gZ2V0UmFuZ2VBdHRlbnVhdGlvbkF0KFxcbiAgICAgIGRvdChsaWdodC5wb2ludFRvTGlnaHQsIGxpZ2h0LnBvaW50VG9MaWdodCksIGxpZ2h0LmVmZmVjdGl2ZVJhbmdlKTtcXG4gICAgaWYgKCEocmFuZ2VBdHRlbnVhdGlvbiA+IDAuMCkpIHtcXG4gICAgICBsaWdodC5pbnRlbnNpdHkgPSB2ZWMzZigwLjApO1xcbiAgICAgIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSB2ZWMzZigwLjApO1xcbiAgICAgIHJldHVybiBsaWdodDtcXG4gICAgfVxcblxcbiAgICBpZiAobGlnaHRUeXBlID4gMS43NSkgeyAvLyBpcyBzcG90IGxpZ2h0XFxuICAgICAgbGlnaHQubGlnaHRUeXBlID0gMjtcXG4gICAgICBsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ID0gZ2V0X2xpZ2h0RGlyZWN0aW9uKGxpZ2h0SWR4KTtcXG4gICAgICBsZXQgc3BvdEF0dGVudWF0aW9uID0gZ2V0U3BvdEF0dGVudWF0aW9uKGxpZ2h0KTtcXG4gICAgICBpZiAoIShzcG90QXR0ZW51YXRpb24gPiAwLjApKSB7XFxuICAgICAgICBsaWdodC5pbnRlbnNpdHkgPSB2ZWMzZigwLjApO1xcbiAgICAgICAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9IHZlYzNmKDAuMCk7XFxuICAgICAgICByZXR1cm4gbGlnaHQ7XFxuICAgICAgfVxcbiAgICAgIC8vIERlZmVyIHRoZSBpbnRlbnNpdHkgcmVhZCB1bnRpbCB0aGUgbGlnaHQgYWN0dWFsbHkgY29udHJpYnV0ZXMuXFxuICAgICAgbGlnaHQuaW50ZW5zaXR5ID0gZ2V0X2xpZ2h0SW50ZW5zaXR5KGxpZ2h0SWR4KSAqIE1fUEk7IC8vIFB1bmN0dWFsIExpZ2h0XFxuICAgICAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9IGxpZ2h0LmludGVuc2l0eSAqIHJhbmdlQXR0ZW51YXRpb24gKiBzcG90QXR0ZW51YXRpb247XFxuICAgICAgcmV0dXJuIGxpZ2h0O1xcbiAgICB9XFxuXFxuICAgIGxpZ2h0LmludGVuc2l0eSA9IGdldF9saWdodEludGVuc2l0eShsaWdodElkeCkgKiBNX1BJOyAvLyBQdW5jdHVhbCBMaWdodFxcbiAgICBsaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5ID0gbGlnaHQuaW50ZW5zaXR5ICogcmFuZ2VBdHRlbnVhdGlvbjtcXG4gICAgcmV0dXJuIGxpZ2h0O1xcbiAgfVxcblxcbiAgLy8gaXMgRGlyZWN0aW9uYWwgTGlnaHRcXG4gIGxpZ2h0LmxpZ2h0VHlwZSA9IDA7XFxuICBsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ID0gZ2V0X2xpZ2h0RGlyZWN0aW9uKGxpZ2h0SWR4KTtcXG4gIGxpZ2h0LmRpcmVjdGlvbiA9IG5vcm1hbGl6ZShsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ICogLTEuMCk7XFxuICBsaWdodC5pbnRlbnNpdHkgPSBnZXRfbGlnaHRJbnRlbnNpdHkobGlnaHRJZHgpICogTV9QSTsgLy8gUHVuY3R1YWwgTGlnaHRcXG4gIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSBsaWdodC5pbnRlbnNpdHk7XFxuICByZXR1cm4gbGlnaHQ7XFxufVxcblxcbi8vIENsdXN0ZXJlZCBGb3J3YXJkIGxpZ2h0IGxpc3QgKHNlZSBzcmMvZm91bmRhdGlvbi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyTGF5b3V0LnRzKS5cXG4vLyBUaGUgbGlzdCBhIGZyYWdtZW50IGl0ZXJhdGVzIGlzIGEgY29uY2F0ZW5hdGlvbiBvZiB0d28gcGFydHM6XFxuLy8gLSB0aGUgXFxcImZpcnN0XFxcIiBwYXJ0OiBsaWdodHMgdGhhdCBhcmUgYWx3YXlzIGV2YWx1YXRlZCAoZGlyZWN0aW9uYWwgbGlnaHRzIGFuZCBsaWdodHMgd2l0aG91dCBhIHJhbmdlKSwgcmVhZCBmcm9tXFxuLy8gICB0aGUgYWxsLWxpZ2h0IGxpc3QgaW4gdGhlIGNsdXN0ZXJlZExpZ2h0RGF0YSBnbG9iYWwgcHJvcGVydHk7XFxuLy8gLSB0aGUgXFxcInNlY29uZFxcXCIgcGFydDogdGhlIGxvY2FsIGxpZ2h0cyBvZiB0aGUgY2x1c3RlciBvZiB0aGUgZnJhZ21lbnQsIHJlYWQgZnJvbSB0aGUgbGlnaHQgaW5kZXggbGlzdCBvZiB0aGVcXG4vLyAgIGNhbWVyYSdzIHZpZXcgcmVnaW9uIChvbmx5IHdoZW4gdGhlIGNhbWVyYSBoYXMgbGlnaHQgY2x1c3RlcnMpLlxcbi8vIFdpdGhvdXQgYSB2aWV3IHJlZ2lvbiB0aGUgbGlzdCBpcyB0aGUgYWxsLWxpZ2h0IGxpc3QsIGkuZS4gYWxsIGVuYWJsZWQgbGlnaHRzLlxcbnN0cnVjdCBMaWdodExpc3Qge1xcbiAgY291bnQ6IHUzMiwgICAgICAvLyB0aGUgbnVtYmVyIG9mIGxpZ2h0cyBpbiB0aGUgbGlzdFxcbiAgZmlyc3RDb3VudDogdTMyLCAvLyB0aGUgbnVtYmVyIG9mIGxpZ2h0cyByZWFkIGZyb20gdGhlIGFsbC1saWdodCBsaXN0XFxuICBzZWNvbmRCYXNlOiB1MzIsIC8vIHRoZSB2ZWM0IGluZGV4IG9mIHRoZSBjbHVzdGVyIGxpZ2h0cyBpbiB0aGUgbGlnaHQgaW5kZXggbGlzdCBvZiB0aGUgdmlld1xcbn07XFxuXFxuLy8gVGhlIGRlZmF1bHQgaXMgdGhlIGFsbC1saWdodCBsaXN0IChubyBjbHVzdGVyaW5nKTogZXZlcnkgZnJhZ21lbnQgZXZhbHVhdGVzIGFsbCBlbmFibGVkIGxpZ2h0cy5cXG5mbiBnZXRMaWdodExpc3QocG9zaXRpb25JbldvcmxkOiB2ZWMzPGYzMj4sIGNhbWVyYVNJRDogdTMyKSAtPiBMaWdodExpc3Qge1xcbiAgbGV0IGhlYWRlciA9IGdldF9jbHVzdGVyZWRMaWdodERhdGEoMHUsIDB1KTsgLy8gKGFsbENvdW50LCBnbG9iYWxDb3VudCwgbG9jYWxDb3VudCwgc3BoZXJlQmFzZSlcXG4gIHZhciBsaXN0OiBMaWdodExpc3Q7XFxuICBsaXN0LmNvdW50ID0gdTMyKGhlYWRlci54KTtcXG4gIGxpc3QuZmlyc3RDb3VudCA9IHUzMihoZWFkZXIueCk7XFxuICBsaXN0LnNlY29uZEJhc2UgPSAwdTtcXG4jaWZkZWYgUk5fSVNfUElYRUxfU0hBREVSXFxuICAvLyBUaGUgdmVjNCBpbmRleCBvZiB0aGUgdmlldyByZWdpb24gb2YgdGhpcyBjYW1lcmEsIC0xIHdoZW4gdGhlIGNhbWVyYSBoYXMgbm8gY2x1c3RlcnMgKExpZ2h0Q2x1c3RlclN5c3RlbVxcbiAgLy8gc2V0cyBpdCBvbiB0aGUgY2FtZXJhIGNvbXBvbmVudDsgdGhlIHZhbHVlIGlzIHJlYWQgZnJvbSB0aGUgR1BVIGluc3RhbmNlIGRhdGEpLlxcbiAgbGV0IHZpZXdCYXNlID0gZ2V0X2xpZ2h0Q2x1c3RlclZpZXdJbmZvKGNhbWVyYVNJRCkueDtcXG4gIGlmICh2aWV3QmFzZSA+PSAwLjApIHtcXG4gICAgbGV0IGJhc2UgPSB1MzIodmlld0Jhc2UpO1xcbiAgICBsZXQgZ3JpZCA9IGZldGNoRWxlbWVudChiYXNlICsgNHUpOyAvLyAoZ3JpZFgsIGdyaWRZLCBncmlkWiwgc3RhdGUpXFxuICAgIGlmIChncmlkLncgPT0gMC4wKSB7XFxuICAgICAgbGV0IHAgPSB2ZWM0PGYzMj4ocG9zaXRpb25JbldvcmxkLCAxLjApO1xcbiAgICAgIC8vIHcgaXMgdGhlIGV5ZS1wbGFuZSBkaXN0YW5jZTogZnJhZ21lbnRzIGJlaGluZCB0aGUgbmVhciBwbGFuZSAodyA8PSAwKSB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxcbiAgICAgIGxldCB3ID0gZG90KGZldGNoRWxlbWVudChiYXNlICsgMnUpLCBwKTtcXG4gICAgICBpZiAodyA+IDAuMCkge1xcbiAgICAgICAgbGV0IHNsaWNlID0gZmV0Y2hFbGVtZW50KGJhc2UgKyA1dSk7IC8vIChzbGljZVNjYWxlLCBzbGljZUJpYXMsIHpOZWFyLCB6RmFyKVxcbiAgICAgICAgLy8gVGhlIHRpbGUgY29vcmRpbmF0ZXMgYXJlIGFscmVhZHkgaW4gZ3JpZCB1bml0cyAodGhlIGhlYWRlciByb3dzIGFyZSBzY2FsZWQgYnkgMC41ICogZ3JpZCksIGFuZCB0aGVcXG4gICAgICAgIC8vIGRlcHRoIHNsaWNlIHVzZXMgdGhlIHNhbWUgbG9nYXJpdGhtaWMgbWFwcGluZyBhcyB0aGUgY2x1c3RlciBidWlsZC4gQ2xhbXBpbmcgaXMgY29ycmVjdCBiZWNhdXNlIHRoZVxcbiAgICAgICAgLy8gY2x1c3RlcnMgYXQgdGhlIGJvcmRlciBvZiB0aGUgZ3JpZCBleHRlbmQgdG8gaW5maW5pdHkuXFxuICAgICAgICBsZXQgY2VsbCA9IHZlYzM8ZjMyPihcXG4gICAgICAgICAgZG90KGZldGNoRWxlbWVudChiYXNlKSwgcCkgLyB3LFxcbiAgICAgICAgICBkb3QoZmV0Y2hFbGVtZW50KGJhc2UgKyAxdSksIHApIC8gdyxcXG4gICAgICAgICAgbG9nKG1heChkb3QoZmV0Y2hFbGVtZW50KGJhc2UgKyAzdSksIHApLCAxLjBlLTMwKSkgKiBzbGljZS54ICsgc2xpY2UueSk7XFxuICAgICAgICBsZXQgYyA9IHZlYzM8dTMyPihjbGFtcChmbG9vcihjZWxsKSwgdmVjMzxmMzI+KDAuMCksIGdyaWQueHl6IC0gMS4wKSk7XFxuICAgICAgICBsZXQgZ3JpZFggPSB1MzIoZ3JpZC54KTtcXG4gICAgICAgIGxldCBncmlkWSA9IHUzMihncmlkLnkpO1xcbiAgICAgICAgLy8gVGhlIGNsdXN0ZXIgaW5kZXggbGF5b3V0OiAoeiAqIGdyaWRZICsgeSkgKiBncmlkWCArIHguXFxuICAgICAgICBsZXQgY2x1c3RlckluZGV4ID0gKGMueiAqIGdyaWRZICsgYy55KSAqIGdyaWRYICsgYy54O1xcbiAgICAgICAgLy8gVGhlIGNsdXN0ZXIgdGFibGUgc3RhcnRzIGFmdGVyIHRoZSA2IGhlYWRlciB2ZWM0czsgdGhlIGxpZ2h0IGluZGV4IGxpc3QgYWZ0ZXIgdGhlIHRhYmxlLlxcbiAgICAgICAgbGV0IHRhYmxlRW50cnkgPSBmZXRjaEVsZW1lbnQoYmFzZSArIDZ1ICsgY2x1c3RlckluZGV4KTsgLy8gKG9mZnNldCwgY291bnQsIDAsIDApXFxuICAgICAgICBsZXQgY2x1c3RlckNvdW50ID0gZ3JpZFggKiBncmlkWSAqIHUzMihncmlkLnopO1xcbiAgICAgICAgLy8gVGhlIGZpcnN0IHBhcnQgaXMgb25seSB0aGUgbGlnaHRzIHRoYXQgY2FuIG5vdCBiZSBjdWxsZWQ7IHRoZSBsb2NhbCBsaWdodHMgb2YgdGhlIHdob2xlIHNjZW5lIGFyZVxcbiAgICAgICAgLy8gcmVwbGFjZWQgYnkgdGhlIGxvY2FsIGxpZ2h0cyBvZiB0aGlzIGNsdXN0ZXIuXFxuICAgICAgICBsaXN0LmZpcnN0Q291bnQgPSB1MzIoaGVhZGVyLnkpO1xcbiAgICAgICAgbGlzdC5zZWNvbmRCYXNlID0gYmFzZSArIDZ1ICsgY2x1c3RlckNvdW50ICsgdTMyKHRhYmxlRW50cnkueCk7XFxuICAgICAgICBsaXN0LmNvdW50ID0gbGlzdC5maXJzdENvdW50ICsgdTMyKHRhYmxlRW50cnkueSk7XFxuICAgICAgfVxcbiAgICB9XFxuICB9XFxuI2VuZGlmXFxuICByZXR1cm4gbGlzdDtcXG59XFxuXFxuLy8gUmV0dXJucyAobGlnaHQgY29tcG9uZW50IFNJRCwgc2hhZG93IHNsb3QgKC0xOiBub25lKSkgb2YgdGhlIG4tdGggbGlnaHQgb2YgdGhlIGxpc3QuXFxuLy8gVGhlIGVudHJpZXMgYXJlIHBhY2tlZCBhcyBsaWdodENvbXBvbmVudFNJRCArIDY1NTM2ICogKHNoYWRvd1Nsb3QgKyAxKSAoc2VlIExpZ2h0Q2x1c3RlckxheW91dC50cyksIHNvIHRoZSBTSUQgaXNcXG4vLyB0aGUgbG93IDE2IGJpdHMgYW5kIHRoZSBzbG90IGlzIHRoZSBuZXh0IGJpdHMgbWludXMgb25lLiBFbnRyaWVzIGFyZSBzdG9yZWQgNCBwZXIgdmVjNCBpbiBib3RoIHBhcnRzIG9mIHRoZSBsaXN0LlxcbmZuIGdldExpZ2h0UmVmKGxpc3Q6IExpZ2h0TGlzdCwgbjogdTMyKSAtPiB2ZWMyPGkzMj4ge1xcbiAgdmFyIGVudHJ5OiBmMzI7XFxuICBpZiAobiA8IGxpc3QuZmlyc3RDb3VudCkge1xcbiAgICAvLyBGaXJzdCBwYXJ0OiB0aGUgYWxsLWxpZ2h0IGxpc3QsIHdoaWNoIHN0YXJ0cyBhZnRlciB0aGUgZ2xvYmFsIGhlYWRlciB2ZWM0LlxcbiAgICBsZXQgZW50cmllcyA9IGdldF9jbHVzdGVyZWRMaWdodERhdGEoMHUsIDF1ICsgKG4gPj4gMnUpKTtcXG4gICAgZW50cnkgPSBlbnRyaWVzW24gJiAzdV07XFxuICB9IGVsc2Uge1xcbiAgICAvLyBTZWNvbmQgcGFydDogdGhlIGxpZ2h0IGluZGV4IGxpc3Qgb2YgdGhlIGNsdXN0ZXIsIGF0IHNlY29uZEJhc2UgKHBsdXMgdGhlIHZlYzQgYW5kIHRoZSBjb21wb25lbnQgb2YgbikuXFxuICAgIGxldCBlID0gbiAtIGxpc3QuZmlyc3RDb3VudDtcXG4gICAgbGV0IGVudHJpZXMgPSBmZXRjaEVsZW1lbnQobGlzdC5zZWNvbmRCYXNlICsgKGUgPj4gMnUpKTtcXG4gICAgZW50cnkgPSBlbnRyaWVzW2UgJiAzdV07XFxuICB9XFxuICBsZXQgcGFja2VkID0gaTMyKGVudHJ5KTtcXG4gIHJldHVybiB2ZWMyPGkzMj4ocGFja2VkICYgMHhGRkZGLCAocGFja2VkID4+IDE2dSkgLSAxKTtcXG59XFxuXCIsXCJzaGFkZXJTdGFnZVwiOlwiZnJhZ21lbnRcIixcImlzRnJhZ21lbnRTaGFkZXJcIjp0cnVlfSJdLAogICJtYXBwaW5ncyI6ICI7QUFBQyxXQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBNHdTLGtCQUFjO0FBQVcsdUJBQW1CO0FBQWgwUyxrQ0FBQyxNQUFteFMsYUFBeUIsaUJBQXVCOyIsCiAgIm5hbWVzIjogW10KfQo=
