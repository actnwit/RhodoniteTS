// shaderity:/Users/emadurandal/ghq/github.com/actnwit/RhodoniteEditor2/submodules/RhodoniteTS/src/webgl/shaderity_shaders/common/opticalDefinition.glsl
var code = `struct Light {
  int type; // 0 = directional, 1 = point, 2 = spot
  vec3 position;
  vec3 intensity;
  vec3 attenuatedIntensity;
  vec3 directionOfLightObject;
  vec3 direction; // direction of light vector, equal to normalize(light.pointToLight)
  vec3 pointToLight; // not normalized
  float innerConeCos;
  float outerConeCos;
  float effectiveRange;
};

// https://github.com/KhronosGroup/glTF/blob/master/extensions/2.0/Khronos/KHR_lights_punctual/README.md#range-property
float getRangeAttenuationAt(float distanceSquared, float effectiveRange)
{
  // means no range limit
  if (effectiveRange <= 0.0)
  {
    return 1.0 / distanceSquared;
  }
  // (distance / range)^4 as multiplications: this runs for every light in every fragment.
  float invRangeSquared = 1.0 / (effectiveRange * effectiveRange);
  float ratio4 = distanceSquared * distanceSquared * invRangeSquared * invRangeSquared;
  return max(min(1.0 - ratio4, 1.0), 0.0) / distanceSquared;
}

float getRangeAttenuation(Light light)
{
  return getRangeAttenuationAt(dot(light.pointToLight, light.pointToLight), light.effectiveRange);
}

// https://github.com/KhronosGroup/glTF/blob/master/extensions/2.0/Khronos/KHR_lights_punctual/README.md#inner-and-outer-cone-angles
float getSpotAttenuation(Light light)
{
  float actualCos = dot(light.direction, -light.directionOfLightObject);
  if (actualCos > light.outerConeCos) {
    if (actualCos < light.innerConeCos) {
      float attenuation = (actualCos - light.outerConeCos) / (light.innerConeCos - light.outerConeCos);
      return attenuation * attenuation;
    }
    return 1.0;
  }
  return 0.0;
}

vec3 getLightAttenuated(Light light) {
  light.attenuatedIntensity = light.intensity;
  // if (light.type == 0) { // Directional Light
    // Directional Light don't attenuate geometically
  // }

  // Point Light && Spot Light
  if (light.type != 0)
  {
    light.attenuatedIntensity *= getRangeAttenuation(light);
  }
  // Spot Light
  if (light.type == 2)
  {
    light.attenuatedIntensity *= getSpotAttenuation(light);
  }

  return light.attenuatedIntensity;
}

Light getLight(int lightIdx, vec3 v_position_inWorld) {
  vec3 lightPosition = get_lightPosition(uint(lightIdx));
  vec4 lightProperty = get_lightProperty(uint(lightIdx));
  Light light;
  light.directionOfLightObject = vec3(0.0);
  float lightType = lightProperty.x;
  light.effectiveRange = lightProperty.y;
  light.innerConeCos = lightProperty.z;
  light.outerConeCos = lightProperty.w;
  light.position = lightPosition;

  // Ambient lights (type 3) are not evaluated per light: the light lists do not contain them, and their sum is
  // added by the shading models (get_ambientLightIntensity). The legacy shaders that loop over all the light
  // components treat them as disabled.
  if (lightType < -0.5 || lightType > 2.5) { // disabled light or ambient light
    light.intensity = vec3(0.0);
    light.attenuatedIntensity = vec3(0.0);
    light.type = -1;
    return light;
  }

  if (0.75 < lightType) { // is point light or spot light
    light.pointToLight = lightPosition - v_position_inWorld;
    light.direction = normalize(light.pointToLight);
    light.type = 1;

    // The attenuation is computed before the intensity and (for spot lights) the object-space direction are
    // read. A light outside its range or cone contributes exactly zero, so those reads are skipped. The callers
    // only use the attenuated intensity and the direction of such a light.
    float rangeAttenuation = getRangeAttenuationAt(dot(light.pointToLight, light.pointToLight), light.effectiveRange);
    if (!(rangeAttenuation > 0.0)) {
      light.intensity = vec3(0.0);
      light.attenuatedIntensity = vec3(0.0);
      return light;
    }

    if (lightType > 1.75) { // is spot light
      light.type = 2;
      light.directionOfLightObject = get_lightDirection(uint(lightIdx));
      float spotAttenuation = getSpotAttenuation(light);
      if (!(spotAttenuation > 0.0)) {
        light.intensity = vec3(0.0);
        light.attenuatedIntensity = vec3(0.0);
        return light;
      }
      // Defer the intensity read until the light actually contributes.
      light.intensity = get_lightIntensity(uint(lightIdx)) * M_PI; // Punctual Light
      light.attenuatedIntensity = light.intensity * rangeAttenuation * spotAttenuation;
      return light;
    }

    light.intensity = get_lightIntensity(uint(lightIdx)) * M_PI; // Punctual Light
    light.attenuatedIntensity = light.intensity * rangeAttenuation;
    return light;
  }

  // is Directional Light
  light.type = 0;
  light.directionOfLightObject = get_lightDirection(uint(lightIdx));
  light.direction = normalize(light.directionOfLightObject * -1.0);
  light.intensity = get_lightIntensity(uint(lightIdx)) * M_PI; // Punctual Light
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
#if defined(RN_IS_PIXEL_SHADER) && !defined(WEBGL2_MULTI_VIEW)
// The light cluster view of the camera of the draw, uploaded per draw by WebGLStrategyWebGL2:
// [0..5] the view header (see LightClusterLayout.ts), [6] (vec4 index of the view in the data texture, 0, 0, 0).
// Reading the header from uniforms is much cheaper than from the data texture.
uniform highp vec4 u_lightClusterView[7]; // skipProcess=true
#endif

// The two-part list above. secondBase is meaningful only for the second part: when the camera has no clusters,
// firstCount == count and the second part is empty.
struct LightList {
  int count;      // the number of lights in the list
  int firstCount; // the number of lights read from the all-light list
  int secondBase; // the vec4 index of the cluster lights in the light index list of the view
};

// The default is the all-light list (no clustering): every fragment evaluates all enabled lights.
LightList getLightList(vec3 positionInWorld, uint cameraSID) {
  vec4 header = get_clusteredLightData(0u, 0u); // (allCount, globalCount, localCount, sphereBase)
  LightList list;
  list.count = int(header.x);
  list.firstCount = int(header.x);
  list.secondBase = 0;
#if defined(RN_IS_PIXEL_SHADER) && !defined(WEBGL2_MULTI_VIEW)
  // The vec4 index of the view region of this camera, -1 when the camera has no clusters (LightClusterSystem
  // sets it on the camera). It is the x component of the last vec4 of the per-draw uniform.
  int viewBase = int(u_lightClusterView[6].x);
  if (viewBase >= 0) {
    vec4 grid = u_lightClusterView[4]; // (gridX, gridY, gridZ, state)
    if (grid.w == 0.0) {
      vec4 p = vec4(positionInWorld, 1.0);
      // w is the eye-plane distance: fragments behind the near plane (w <= 0) use the all-light list.
      float w = dot(u_lightClusterView[2], p);
      if (w > 0.0) {
        vec4 slice = u_lightClusterView[5]; // (sliceScale, sliceBias, zNear, zFar)
        // The tile coordinates are already in grid units (the header rows are scaled by 0.5 * grid), and the
        // depth slice uses the same logarithmic mapping as the cluster build. Clamping is correct because the
        // clusters at the border of the grid extend to infinity.
        vec3 cell = vec3(
          dot(u_lightClusterView[0], p) / w,
          dot(u_lightClusterView[1], p) / w,
          log(max(dot(u_lightClusterView[3], p), 1.0e-30)) * slice.x + slice.y);
        ivec3 c = ivec3(clamp(floor(cell), vec3(0.0), grid.xyz - 1.0));
        int gridX = int(grid.x);
        int gridY = int(grid.y);
        // The cluster index layout: (z * gridY + y) * gridX + x.
        int clusterIndex = (c.z * gridY + c.y) * gridX + c.x;
        // The cluster table starts after the 6 header vec4s; the light index list after the table.
        vec4 tableEntry = fetchElement(viewBase + 6 + clusterIndex); // (offset, count, 0, 0)
        int clusterCount = gridX * gridY * int(grid.z);
        // The first part is only the lights that can not be culled; the local lights of the whole scene are
        // replaced by the local lights of this cluster.
        list.firstCount = int(header.y);
        list.secondBase = viewBase + 6 + clusterCount + int(tableEntry.x);
        list.count = list.firstCount + int(tableEntry.y);
      }
    }
  }
#endif
  return list;
}

// Returns (light component SID, shadow slot (-1: none)) of the n-th light of the list.
// The entries are packed as lightComponentSID + 65536 * (shadowSlot + 1) (see LightClusterLayout.ts), so the SID is
// the low 16 bits and the slot is the next bits minus one. Entries are stored 4 per vec4 in both parts of the list.
ivec2 getLightRef(LightList list, int n) {
  float entry;
  if (n < list.firstCount) {
    // First part: the all-light list, which starts after the global header vec4.
    vec4 entries = get_clusteredLightData(0u, uint(1 + (n >> 2)));
    entry = entries[n & 3];
  } else {
    // Second part: the light index list of the cluster, at secondBase (plus the vec4 and the component of n).
    int e = n - list.firstCount;
    vec4 entries = fetchElement(list.secondBase + (e >> 2));
    entry = entries[e & 3];
  }
  int packed = int(entry);
  return ivec2(packed & 0xFFFF, (packed >> 16) - 1);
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic2hhZGVyaXR5Oi9Vc2Vycy9lbWFkdXJhbmRhbC9naHEvZ2l0aHViLmNvbS9hY3Rud2l0L1Job2Rvbml0ZUVkaXRvcjIvc3VibW9kdWxlcy9SaG9kb25pdGVUUy9zcmMvd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvY29tbW9uL29wdGljYWxEZWZpbml0aW9uLmdsc2wiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIntcImNvZGVcIjpcInN0cnVjdCBMaWdodCB7XFxuICBpbnQgdHlwZTsgLy8gMCA9IGRpcmVjdGlvbmFsLCAxID0gcG9pbnQsIDIgPSBzcG90XFxuICB2ZWMzIHBvc2l0aW9uO1xcbiAgdmVjMyBpbnRlbnNpdHk7XFxuICB2ZWMzIGF0dGVudWF0ZWRJbnRlbnNpdHk7XFxuICB2ZWMzIGRpcmVjdGlvbk9mTGlnaHRPYmplY3Q7XFxuICB2ZWMzIGRpcmVjdGlvbjsgLy8gZGlyZWN0aW9uIG9mIGxpZ2h0IHZlY3RvciwgZXF1YWwgdG8gbm9ybWFsaXplKGxpZ2h0LnBvaW50VG9MaWdodClcXG4gIHZlYzMgcG9pbnRUb0xpZ2h0OyAvLyBub3Qgbm9ybWFsaXplZFxcbiAgZmxvYXQgaW5uZXJDb25lQ29zO1xcbiAgZmxvYXQgb3V0ZXJDb25lQ29zO1xcbiAgZmxvYXQgZWZmZWN0aXZlUmFuZ2U7XFxufTtcXG5cXG4vLyBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYvYmxvYi9tYXN0ZXIvZXh0ZW5zaW9ucy8yLjAvS2hyb25vcy9LSFJfbGlnaHRzX3B1bmN0dWFsL1JFQURNRS5tZCNyYW5nZS1wcm9wZXJ0eVxcbmZsb2F0IGdldFJhbmdlQXR0ZW51YXRpb25BdChmbG9hdCBkaXN0YW5jZVNxdWFyZWQsIGZsb2F0IGVmZmVjdGl2ZVJhbmdlKVxcbntcXG4gIC8vIG1lYW5zIG5vIHJhbmdlIGxpbWl0XFxuICBpZiAoZWZmZWN0aXZlUmFuZ2UgPD0gMC4wKVxcbiAge1xcbiAgICByZXR1cm4gMS4wIC8gZGlzdGFuY2VTcXVhcmVkO1xcbiAgfVxcbiAgLy8gKGRpc3RhbmNlIC8gcmFuZ2UpXjQgYXMgbXVsdGlwbGljYXRpb25zOiB0aGlzIHJ1bnMgZm9yIGV2ZXJ5IGxpZ2h0IGluIGV2ZXJ5IGZyYWdtZW50LlxcbiAgZmxvYXQgaW52UmFuZ2VTcXVhcmVkID0gMS4wIC8gKGVmZmVjdGl2ZVJhbmdlICogZWZmZWN0aXZlUmFuZ2UpO1xcbiAgZmxvYXQgcmF0aW80ID0gZGlzdGFuY2VTcXVhcmVkICogZGlzdGFuY2VTcXVhcmVkICogaW52UmFuZ2VTcXVhcmVkICogaW52UmFuZ2VTcXVhcmVkO1xcbiAgcmV0dXJuIG1heChtaW4oMS4wIC0gcmF0aW80LCAxLjApLCAwLjApIC8gZGlzdGFuY2VTcXVhcmVkO1xcbn1cXG5cXG5mbG9hdCBnZXRSYW5nZUF0dGVudWF0aW9uKExpZ2h0IGxpZ2h0KVxcbntcXG4gIHJldHVybiBnZXRSYW5nZUF0dGVudWF0aW9uQXQoZG90KGxpZ2h0LnBvaW50VG9MaWdodCwgbGlnaHQucG9pbnRUb0xpZ2h0KSwgbGlnaHQuZWZmZWN0aXZlUmFuZ2UpO1xcbn1cXG5cXG4vLyBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYvYmxvYi9tYXN0ZXIvZXh0ZW5zaW9ucy8yLjAvS2hyb25vcy9LSFJfbGlnaHRzX3B1bmN0dWFsL1JFQURNRS5tZCNpbm5lci1hbmQtb3V0ZXItY29uZS1hbmdsZXNcXG5mbG9hdCBnZXRTcG90QXR0ZW51YXRpb24oTGlnaHQgbGlnaHQpXFxue1xcbiAgZmxvYXQgYWN0dWFsQ29zID0gZG90KGxpZ2h0LmRpcmVjdGlvbiwgLWxpZ2h0LmRpcmVjdGlvbk9mTGlnaHRPYmplY3QpO1xcbiAgaWYgKGFjdHVhbENvcyA+IGxpZ2h0Lm91dGVyQ29uZUNvcykge1xcbiAgICBpZiAoYWN0dWFsQ29zIDwgbGlnaHQuaW5uZXJDb25lQ29zKSB7XFxuICAgICAgZmxvYXQgYXR0ZW51YXRpb24gPSAoYWN0dWFsQ29zIC0gbGlnaHQub3V0ZXJDb25lQ29zKSAvIChsaWdodC5pbm5lckNvbmVDb3MgLSBsaWdodC5vdXRlckNvbmVDb3MpO1xcbiAgICAgIHJldHVybiBhdHRlbnVhdGlvbiAqIGF0dGVudWF0aW9uO1xcbiAgICB9XFxuICAgIHJldHVybiAxLjA7XFxuICB9XFxuICByZXR1cm4gMC4wO1xcbn1cXG5cXG52ZWMzIGdldExpZ2h0QXR0ZW51YXRlZChMaWdodCBsaWdodCkge1xcbiAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9IGxpZ2h0LmludGVuc2l0eTtcXG4gIC8vIGlmIChsaWdodC50eXBlID09IDApIHsgLy8gRGlyZWN0aW9uYWwgTGlnaHRcXG4gICAgLy8gRGlyZWN0aW9uYWwgTGlnaHQgZG9uJ3QgYXR0ZW51YXRlIGdlb21ldGljYWxseVxcbiAgLy8gfVxcblxcbiAgLy8gUG9pbnQgTGlnaHQgJiYgU3BvdCBMaWdodFxcbiAgaWYgKGxpZ2h0LnR5cGUgIT0gMClcXG4gIHtcXG4gICAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSAqPSBnZXRSYW5nZUF0dGVudWF0aW9uKGxpZ2h0KTtcXG4gIH1cXG4gIC8vIFNwb3QgTGlnaHRcXG4gIGlmIChsaWdodC50eXBlID09IDIpXFxuICB7XFxuICAgIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgKj0gZ2V0U3BvdEF0dGVudWF0aW9uKGxpZ2h0KTtcXG4gIH1cXG5cXG4gIHJldHVybiBsaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5O1xcbn1cXG5cXG5MaWdodCBnZXRMaWdodChpbnQgbGlnaHRJZHgsIHZlYzMgdl9wb3NpdGlvbl9pbldvcmxkKSB7XFxuICB2ZWMzIGxpZ2h0UG9zaXRpb24gPSBnZXRfbGlnaHRQb3NpdGlvbih1aW50KGxpZ2h0SWR4KSk7XFxuICB2ZWM0IGxpZ2h0UHJvcGVydHkgPSBnZXRfbGlnaHRQcm9wZXJ0eSh1aW50KGxpZ2h0SWR4KSk7XFxuICBMaWdodCBsaWdodDtcXG4gIGxpZ2h0LmRpcmVjdGlvbk9mTGlnaHRPYmplY3QgPSB2ZWMzKDAuMCk7XFxuICBmbG9hdCBsaWdodFR5cGUgPSBsaWdodFByb3BlcnR5Lng7XFxuICBsaWdodC5lZmZlY3RpdmVSYW5nZSA9IGxpZ2h0UHJvcGVydHkueTtcXG4gIGxpZ2h0LmlubmVyQ29uZUNvcyA9IGxpZ2h0UHJvcGVydHkuejtcXG4gIGxpZ2h0Lm91dGVyQ29uZUNvcyA9IGxpZ2h0UHJvcGVydHkudztcXG4gIGxpZ2h0LnBvc2l0aW9uID0gbGlnaHRQb3NpdGlvbjtcXG5cXG4gIC8vIEFtYmllbnQgbGlnaHRzICh0eXBlIDMpIGFyZSBub3QgZXZhbHVhdGVkIHBlciBsaWdodDogdGhlIGxpZ2h0IGxpc3RzIGRvIG5vdCBjb250YWluIHRoZW0sIGFuZCB0aGVpciBzdW0gaXNcXG4gIC8vIGFkZGVkIGJ5IHRoZSBzaGFkaW5nIG1vZGVscyAoZ2V0X2FtYmllbnRMaWdodEludGVuc2l0eSkuIFRoZSBsZWdhY3kgc2hhZGVycyB0aGF0IGxvb3Agb3ZlciBhbGwgdGhlIGxpZ2h0XFxuICAvLyBjb21wb25lbnRzIHRyZWF0IHRoZW0gYXMgZGlzYWJsZWQuXFxuICBpZiAobGlnaHRUeXBlIDwgLTAuNSB8fCBsaWdodFR5cGUgPiAyLjUpIHsgLy8gZGlzYWJsZWQgbGlnaHQgb3IgYW1iaWVudCBsaWdodFxcbiAgICBsaWdodC5pbnRlbnNpdHkgPSB2ZWMzKDAuMCk7XFxuICAgIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSB2ZWMzKDAuMCk7XFxuICAgIGxpZ2h0LnR5cGUgPSAtMTtcXG4gICAgcmV0dXJuIGxpZ2h0O1xcbiAgfVxcblxcbiAgaWYgKDAuNzUgPCBsaWdodFR5cGUpIHsgLy8gaXMgcG9pbnQgbGlnaHQgb3Igc3BvdCBsaWdodFxcbiAgICBsaWdodC5wb2ludFRvTGlnaHQgPSBsaWdodFBvc2l0aW9uIC0gdl9wb3NpdGlvbl9pbldvcmxkO1xcbiAgICBsaWdodC5kaXJlY3Rpb24gPSBub3JtYWxpemUobGlnaHQucG9pbnRUb0xpZ2h0KTtcXG4gICAgbGlnaHQudHlwZSA9IDE7XFxuXFxuICAgIC8vIFRoZSBhdHRlbnVhdGlvbiBpcyBjb21wdXRlZCBiZWZvcmUgdGhlIGludGVuc2l0eSBhbmQgKGZvciBzcG90IGxpZ2h0cykgdGhlIG9iamVjdC1zcGFjZSBkaXJlY3Rpb24gYXJlXFxuICAgIC8vIHJlYWQuIEEgbGlnaHQgb3V0c2lkZSBpdHMgcmFuZ2Ugb3IgY29uZSBjb250cmlidXRlcyBleGFjdGx5IHplcm8sIHNvIHRob3NlIHJlYWRzIGFyZSBza2lwcGVkLiBUaGUgY2FsbGVyc1xcbiAgICAvLyBvbmx5IHVzZSB0aGUgYXR0ZW51YXRlZCBpbnRlbnNpdHkgYW5kIHRoZSBkaXJlY3Rpb24gb2Ygc3VjaCBhIGxpZ2h0LlxcbiAgICBmbG9hdCByYW5nZUF0dGVudWF0aW9uID0gZ2V0UmFuZ2VBdHRlbnVhdGlvbkF0KGRvdChsaWdodC5wb2ludFRvTGlnaHQsIGxpZ2h0LnBvaW50VG9MaWdodCksIGxpZ2h0LmVmZmVjdGl2ZVJhbmdlKTtcXG4gICAgaWYgKCEocmFuZ2VBdHRlbnVhdGlvbiA+IDAuMCkpIHtcXG4gICAgICBsaWdodC5pbnRlbnNpdHkgPSB2ZWMzKDAuMCk7XFxuICAgICAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9IHZlYzMoMC4wKTtcXG4gICAgICByZXR1cm4gbGlnaHQ7XFxuICAgIH1cXG5cXG4gICAgaWYgKGxpZ2h0VHlwZSA+IDEuNzUpIHsgLy8gaXMgc3BvdCBsaWdodFxcbiAgICAgIGxpZ2h0LnR5cGUgPSAyO1xcbiAgICAgIGxpZ2h0LmRpcmVjdGlvbk9mTGlnaHRPYmplY3QgPSBnZXRfbGlnaHREaXJlY3Rpb24odWludChsaWdodElkeCkpO1xcbiAgICAgIGZsb2F0IHNwb3RBdHRlbnVhdGlvbiA9IGdldFNwb3RBdHRlbnVhdGlvbihsaWdodCk7XFxuICAgICAgaWYgKCEoc3BvdEF0dGVudWF0aW9uID4gMC4wKSkge1xcbiAgICAgICAgbGlnaHQuaW50ZW5zaXR5ID0gdmVjMygwLjApO1xcbiAgICAgICAgbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eSA9IHZlYzMoMC4wKTtcXG4gICAgICAgIHJldHVybiBsaWdodDtcXG4gICAgICB9XFxuICAgICAgLy8gRGVmZXIgdGhlIGludGVuc2l0eSByZWFkIHVudGlsIHRoZSBsaWdodCBhY3R1YWxseSBjb250cmlidXRlcy5cXG4gICAgICBsaWdodC5pbnRlbnNpdHkgPSBnZXRfbGlnaHRJbnRlbnNpdHkodWludChsaWdodElkeCkpICogTV9QSTsgLy8gUHVuY3R1YWwgTGlnaHRcXG4gICAgICBsaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5ID0gbGlnaHQuaW50ZW5zaXR5ICogcmFuZ2VBdHRlbnVhdGlvbiAqIHNwb3RBdHRlbnVhdGlvbjtcXG4gICAgICByZXR1cm4gbGlnaHQ7XFxuICAgIH1cXG5cXG4gICAgbGlnaHQuaW50ZW5zaXR5ID0gZ2V0X2xpZ2h0SW50ZW5zaXR5KHVpbnQobGlnaHRJZHgpKSAqIE1fUEk7IC8vIFB1bmN0dWFsIExpZ2h0XFxuICAgIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSBsaWdodC5pbnRlbnNpdHkgKiByYW5nZUF0dGVudWF0aW9uO1xcbiAgICByZXR1cm4gbGlnaHQ7XFxuICB9XFxuXFxuICAvLyBpcyBEaXJlY3Rpb25hbCBMaWdodFxcbiAgbGlnaHQudHlwZSA9IDA7XFxuICBsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ID0gZ2V0X2xpZ2h0RGlyZWN0aW9uKHVpbnQobGlnaHRJZHgpKTtcXG4gIGxpZ2h0LmRpcmVjdGlvbiA9IG5vcm1hbGl6ZShsaWdodC5kaXJlY3Rpb25PZkxpZ2h0T2JqZWN0ICogLTEuMCk7XFxuICBsaWdodC5pbnRlbnNpdHkgPSBnZXRfbGlnaHRJbnRlbnNpdHkodWludChsaWdodElkeCkpICogTV9QSTsgLy8gUHVuY3R1YWwgTGlnaHRcXG4gIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSBsaWdodC5pbnRlbnNpdHk7XFxuICByZXR1cm4gbGlnaHQ7XFxufVxcblxcbi8vIENsdXN0ZXJlZCBGb3J3YXJkIGxpZ2h0IGxpc3QgKHNlZSBzcmMvZm91bmRhdGlvbi9yZW5kZXJlci9saWdodENsdXN0ZXIvTGlnaHRDbHVzdGVyTGF5b3V0LnRzKS5cXG4vLyBUaGUgbGlzdCBhIGZyYWdtZW50IGl0ZXJhdGVzIGlzIGEgY29uY2F0ZW5hdGlvbiBvZiB0d28gcGFydHM6XFxuLy8gLSB0aGUgXFxcImZpcnN0XFxcIiBwYXJ0OiBsaWdodHMgdGhhdCBhcmUgYWx3YXlzIGV2YWx1YXRlZCAoZGlyZWN0aW9uYWwgbGlnaHRzIGFuZCBsaWdodHMgd2l0aG91dCBhIHJhbmdlKSwgcmVhZCBmcm9tXFxuLy8gICB0aGUgYWxsLWxpZ2h0IGxpc3QgaW4gdGhlIGNsdXN0ZXJlZExpZ2h0RGF0YSBnbG9iYWwgcHJvcGVydHk7XFxuLy8gLSB0aGUgXFxcInNlY29uZFxcXCIgcGFydDogdGhlIGxvY2FsIGxpZ2h0cyBvZiB0aGUgY2x1c3RlciBvZiB0aGUgZnJhZ21lbnQsIHJlYWQgZnJvbSB0aGUgbGlnaHQgaW5kZXggbGlzdCBvZiB0aGVcXG4vLyAgIGNhbWVyYSdzIHZpZXcgcmVnaW9uIChvbmx5IHdoZW4gdGhlIGNhbWVyYSBoYXMgbGlnaHQgY2x1c3RlcnMpLlxcbi8vIFdpdGhvdXQgYSB2aWV3IHJlZ2lvbiB0aGUgbGlzdCBpcyB0aGUgYWxsLWxpZ2h0IGxpc3QsIGkuZS4gYWxsIGVuYWJsZWQgbGlnaHRzLlxcbiNpZiBkZWZpbmVkKFJOX0lTX1BJWEVMX1NIQURFUikgJiYgIWRlZmluZWQoV0VCR0wyX01VTFRJX1ZJRVcpXFxuLy8gVGhlIGxpZ2h0IGNsdXN0ZXIgdmlldyBvZiB0aGUgY2FtZXJhIG9mIHRoZSBkcmF3LCB1cGxvYWRlZCBwZXIgZHJhdyBieSBXZWJHTFN0cmF0ZWd5V2ViR0wyOlxcbi8vIFswLi41XSB0aGUgdmlldyBoZWFkZXIgKHNlZSBMaWdodENsdXN0ZXJMYXlvdXQudHMpLCBbNl0gKHZlYzQgaW5kZXggb2YgdGhlIHZpZXcgaW4gdGhlIGRhdGEgdGV4dHVyZSwgMCwgMCwgMCkuXFxuLy8gUmVhZGluZyB0aGUgaGVhZGVyIGZyb20gdW5pZm9ybXMgaXMgbXVjaCBjaGVhcGVyIHRoYW4gZnJvbSB0aGUgZGF0YSB0ZXh0dXJlLlxcbnVuaWZvcm0gaGlnaHAgdmVjNCB1X2xpZ2h0Q2x1c3RlclZpZXdbN107IC8vIHNraXBQcm9jZXNzPXRydWVcXG4jZW5kaWZcXG5cXG4vLyBUaGUgdHdvLXBhcnQgbGlzdCBhYm92ZS4gc2Vjb25kQmFzZSBpcyBtZWFuaW5nZnVsIG9ubHkgZm9yIHRoZSBzZWNvbmQgcGFydDogd2hlbiB0aGUgY2FtZXJhIGhhcyBubyBjbHVzdGVycyxcXG4vLyBmaXJzdENvdW50ID09IGNvdW50IGFuZCB0aGUgc2Vjb25kIHBhcnQgaXMgZW1wdHkuXFxuc3RydWN0IExpZ2h0TGlzdCB7XFxuICBpbnQgY291bnQ7ICAgICAgLy8gdGhlIG51bWJlciBvZiBsaWdodHMgaW4gdGhlIGxpc3RcXG4gIGludCBmaXJzdENvdW50OyAvLyB0aGUgbnVtYmVyIG9mIGxpZ2h0cyByZWFkIGZyb20gdGhlIGFsbC1saWdodCBsaXN0XFxuICBpbnQgc2Vjb25kQmFzZTsgLy8gdGhlIHZlYzQgaW5kZXggb2YgdGhlIGNsdXN0ZXIgbGlnaHRzIGluIHRoZSBsaWdodCBpbmRleCBsaXN0IG9mIHRoZSB2aWV3XFxufTtcXG5cXG4vLyBUaGUgZGVmYXVsdCBpcyB0aGUgYWxsLWxpZ2h0IGxpc3QgKG5vIGNsdXN0ZXJpbmcpOiBldmVyeSBmcmFnbWVudCBldmFsdWF0ZXMgYWxsIGVuYWJsZWQgbGlnaHRzLlxcbkxpZ2h0TGlzdCBnZXRMaWdodExpc3QodmVjMyBwb3NpdGlvbkluV29ybGQsIHVpbnQgY2FtZXJhU0lEKSB7XFxuICB2ZWM0IGhlYWRlciA9IGdldF9jbHVzdGVyZWRMaWdodERhdGEoMHUsIDB1KTsgLy8gKGFsbENvdW50LCBnbG9iYWxDb3VudCwgbG9jYWxDb3VudCwgc3BoZXJlQmFzZSlcXG4gIExpZ2h0TGlzdCBsaXN0O1xcbiAgbGlzdC5jb3VudCA9IGludChoZWFkZXIueCk7XFxuICBsaXN0LmZpcnN0Q291bnQgPSBpbnQoaGVhZGVyLngpO1xcbiAgbGlzdC5zZWNvbmRCYXNlID0gMDtcXG4jaWYgZGVmaW5lZChSTl9JU19QSVhFTF9TSEFERVIpICYmICFkZWZpbmVkKFdFQkdMMl9NVUxUSV9WSUVXKVxcbiAgLy8gVGhlIHZlYzQgaW5kZXggb2YgdGhlIHZpZXcgcmVnaW9uIG9mIHRoaXMgY2FtZXJhLCAtMSB3aGVuIHRoZSBjYW1lcmEgaGFzIG5vIGNsdXN0ZXJzIChMaWdodENsdXN0ZXJTeXN0ZW1cXG4gIC8vIHNldHMgaXQgb24gdGhlIGNhbWVyYSkuIEl0IGlzIHRoZSB4IGNvbXBvbmVudCBvZiB0aGUgbGFzdCB2ZWM0IG9mIHRoZSBwZXItZHJhdyB1bmlmb3JtLlxcbiAgaW50IHZpZXdCYXNlID0gaW50KHVfbGlnaHRDbHVzdGVyVmlld1s2XS54KTtcXG4gIGlmICh2aWV3QmFzZSA+PSAwKSB7XFxuICAgIHZlYzQgZ3JpZCA9IHVfbGlnaHRDbHVzdGVyVmlld1s0XTsgLy8gKGdyaWRYLCBncmlkWSwgZ3JpZFosIHN0YXRlKVxcbiAgICBpZiAoZ3JpZC53ID09IDAuMCkge1xcbiAgICAgIHZlYzQgcCA9IHZlYzQocG9zaXRpb25JbldvcmxkLCAxLjApO1xcbiAgICAgIC8vIHcgaXMgdGhlIGV5ZS1wbGFuZSBkaXN0YW5jZTogZnJhZ21lbnRzIGJlaGluZCB0aGUgbmVhciBwbGFuZSAodyA8PSAwKSB1c2UgdGhlIGFsbC1saWdodCBsaXN0LlxcbiAgICAgIGZsb2F0IHcgPSBkb3QodV9saWdodENsdXN0ZXJWaWV3WzJdLCBwKTtcXG4gICAgICBpZiAodyA+IDAuMCkge1xcbiAgICAgICAgdmVjNCBzbGljZSA9IHVfbGlnaHRDbHVzdGVyVmlld1s1XTsgLy8gKHNsaWNlU2NhbGUsIHNsaWNlQmlhcywgek5lYXIsIHpGYXIpXFxuICAgICAgICAvLyBUaGUgdGlsZSBjb29yZGluYXRlcyBhcmUgYWxyZWFkeSBpbiBncmlkIHVuaXRzICh0aGUgaGVhZGVyIHJvd3MgYXJlIHNjYWxlZCBieSAwLjUgKiBncmlkKSwgYW5kIHRoZVxcbiAgICAgICAgLy8gZGVwdGggc2xpY2UgdXNlcyB0aGUgc2FtZSBsb2dhcml0aG1pYyBtYXBwaW5nIGFzIHRoZSBjbHVzdGVyIGJ1aWxkLiBDbGFtcGluZyBpcyBjb3JyZWN0IGJlY2F1c2UgdGhlXFxuICAgICAgICAvLyBjbHVzdGVycyBhdCB0aGUgYm9yZGVyIG9mIHRoZSBncmlkIGV4dGVuZCB0byBpbmZpbml0eS5cXG4gICAgICAgIHZlYzMgY2VsbCA9IHZlYzMoXFxuICAgICAgICAgIGRvdCh1X2xpZ2h0Q2x1c3RlclZpZXdbMF0sIHApIC8gdyxcXG4gICAgICAgICAgZG90KHVfbGlnaHRDbHVzdGVyVmlld1sxXSwgcCkgLyB3LFxcbiAgICAgICAgICBsb2cobWF4KGRvdCh1X2xpZ2h0Q2x1c3RlclZpZXdbM10sIHApLCAxLjBlLTMwKSkgKiBzbGljZS54ICsgc2xpY2UueSk7XFxuICAgICAgICBpdmVjMyBjID0gaXZlYzMoY2xhbXAoZmxvb3IoY2VsbCksIHZlYzMoMC4wKSwgZ3JpZC54eXogLSAxLjApKTtcXG4gICAgICAgIGludCBncmlkWCA9IGludChncmlkLngpO1xcbiAgICAgICAgaW50IGdyaWRZID0gaW50KGdyaWQueSk7XFxuICAgICAgICAvLyBUaGUgY2x1c3RlciBpbmRleCBsYXlvdXQ6ICh6ICogZ3JpZFkgKyB5KSAqIGdyaWRYICsgeC5cXG4gICAgICAgIGludCBjbHVzdGVySW5kZXggPSAoYy56ICogZ3JpZFkgKyBjLnkpICogZ3JpZFggKyBjLng7XFxuICAgICAgICAvLyBUaGUgY2x1c3RlciB0YWJsZSBzdGFydHMgYWZ0ZXIgdGhlIDYgaGVhZGVyIHZlYzRzOyB0aGUgbGlnaHQgaW5kZXggbGlzdCBhZnRlciB0aGUgdGFibGUuXFxuICAgICAgICB2ZWM0IHRhYmxlRW50cnkgPSBmZXRjaEVsZW1lbnQodmlld0Jhc2UgKyA2ICsgY2x1c3RlckluZGV4KTsgLy8gKG9mZnNldCwgY291bnQsIDAsIDApXFxuICAgICAgICBpbnQgY2x1c3RlckNvdW50ID0gZ3JpZFggKiBncmlkWSAqIGludChncmlkLnopO1xcbiAgICAgICAgLy8gVGhlIGZpcnN0IHBhcnQgaXMgb25seSB0aGUgbGlnaHRzIHRoYXQgY2FuIG5vdCBiZSBjdWxsZWQ7IHRoZSBsb2NhbCBsaWdodHMgb2YgdGhlIHdob2xlIHNjZW5lIGFyZVxcbiAgICAgICAgLy8gcmVwbGFjZWQgYnkgdGhlIGxvY2FsIGxpZ2h0cyBvZiB0aGlzIGNsdXN0ZXIuXFxuICAgICAgICBsaXN0LmZpcnN0Q291bnQgPSBpbnQoaGVhZGVyLnkpO1xcbiAgICAgICAgbGlzdC5zZWNvbmRCYXNlID0gdmlld0Jhc2UgKyA2ICsgY2x1c3RlckNvdW50ICsgaW50KHRhYmxlRW50cnkueCk7XFxuICAgICAgICBsaXN0LmNvdW50ID0gbGlzdC5maXJzdENvdW50ICsgaW50KHRhYmxlRW50cnkueSk7XFxuICAgICAgfVxcbiAgICB9XFxuICB9XFxuI2VuZGlmXFxuICByZXR1cm4gbGlzdDtcXG59XFxuXFxuLy8gUmV0dXJucyAobGlnaHQgY29tcG9uZW50IFNJRCwgc2hhZG93IHNsb3QgKC0xOiBub25lKSkgb2YgdGhlIG4tdGggbGlnaHQgb2YgdGhlIGxpc3QuXFxuLy8gVGhlIGVudHJpZXMgYXJlIHBhY2tlZCBhcyBsaWdodENvbXBvbmVudFNJRCArIDY1NTM2ICogKHNoYWRvd1Nsb3QgKyAxKSAoc2VlIExpZ2h0Q2x1c3RlckxheW91dC50cyksIHNvIHRoZSBTSUQgaXNcXG4vLyB0aGUgbG93IDE2IGJpdHMgYW5kIHRoZSBzbG90IGlzIHRoZSBuZXh0IGJpdHMgbWludXMgb25lLiBFbnRyaWVzIGFyZSBzdG9yZWQgNCBwZXIgdmVjNCBpbiBib3RoIHBhcnRzIG9mIHRoZSBsaXN0Llxcbml2ZWMyIGdldExpZ2h0UmVmKExpZ2h0TGlzdCBsaXN0LCBpbnQgbikge1xcbiAgZmxvYXQgZW50cnk7XFxuICBpZiAobiA8IGxpc3QuZmlyc3RDb3VudCkge1xcbiAgICAvLyBGaXJzdCBwYXJ0OiB0aGUgYWxsLWxpZ2h0IGxpc3QsIHdoaWNoIHN0YXJ0cyBhZnRlciB0aGUgZ2xvYmFsIGhlYWRlciB2ZWM0LlxcbiAgICB2ZWM0IGVudHJpZXMgPSBnZXRfY2x1c3RlcmVkTGlnaHREYXRhKDB1LCB1aW50KDEgKyAobiA+PiAyKSkpO1xcbiAgICBlbnRyeSA9IGVudHJpZXNbbiAmIDNdO1xcbiAgfSBlbHNlIHtcXG4gICAgLy8gU2Vjb25kIHBhcnQ6IHRoZSBsaWdodCBpbmRleCBsaXN0IG9mIHRoZSBjbHVzdGVyLCBhdCBzZWNvbmRCYXNlIChwbHVzIHRoZSB2ZWM0IGFuZCB0aGUgY29tcG9uZW50IG9mIG4pLlxcbiAgICBpbnQgZSA9IG4gLSBsaXN0LmZpcnN0Q291bnQ7XFxuICAgIHZlYzQgZW50cmllcyA9IGZldGNoRWxlbWVudChsaXN0LnNlY29uZEJhc2UgKyAoZSA+PiAyKSk7XFxuICAgIGVudHJ5ID0gZW50cmllc1tlICYgM107XFxuICB9XFxuICBpbnQgcGFja2VkID0gaW50KGVudHJ5KTtcXG4gIHJldHVybiBpdmVjMihwYWNrZWQgJiAweEZGRkYsIChwYWNrZWQgPj4gMTYpIC0gMSk7XFxufVxcblwiLFwic2hhZGVyU3RhZ2VcIjpcImZyYWdtZW50XCIsXCJpc0ZyYWdtZW50U2hhZGVyXCI6dHJ1ZX0iXSwKICAibWFwcGluZ3MiOiAiO0FBQUMsV0FBTztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQWtyVCxrQkFBYztBQUFXLHVCQUFtQjtBQUF0dVQsa0NBQUMsTUFBeXJULGFBQXlCLGlCQUF1QjsiLAogICJuYW1lcyI6IFtdCn0K
