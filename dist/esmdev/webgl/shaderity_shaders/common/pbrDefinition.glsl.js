// shaderity:/Users/emadurandal/ghq/github.com/actnwit/RhodoniteEditor2/submodules/RhodoniteTS/src/webgl/shaderity_shaders/common/pbrDefinition.glsl
var code = `
// https://github.com/KhronosGroup/glTF-Sample-Renderer
// Modified by Yuki Shimada

#ifdef RN_USE_PBR


const float c_MinRoughness = 0.04;

float angular_n_h(float NH) {
  return acos(NH);
}

float d_phong(float NH, float c1) {
  return pow(
    cos(acos(NH))
    , c1
  );
}

// this is from https://www.unrealengine.com/blog/physically-based-shading-on-mobile
vec2 envBRDFApprox( float Roughness, float NoV ) {
  const vec4 c0 = vec4(-1, -0.0275, -0.572, 0.022 );
  const vec4 c1 = vec4(1, 0.0425, 1.04, -0.04 );
  vec4 r = Roughness * c0 + c1;
  float a004 = min( r.x * r.x, exp2( -9.28 * NoV ) ) * r.x + r.y;
  vec2 AB = vec2( -1.04, 1.04 ) * a004 + r.zw;

  return AB;
}

// GGX NDF
float d_GGX(float NH, float alphaRoughness) {
  float roughnessSqr = alphaRoughness * alphaRoughness;
  float f = (roughnessSqr - 1.0) * NH * NH + 1.0;
  return roughnessSqr / (M_PI * f * f);
}

float d_torrance_reiz(float NH, float c3) {
  float CosSquared = NH*NH;
  float TanSquared = (1.0 - CosSquared)/CosSquared;
  //return (1.0/M_PI) * sq(c3/(CosSquared * (c3*c3 + TanSquared)));  // gamma = 2, aka GGX
  return (1.0/sqrt(M_PI)) * (sq(c3)/(CosSquared * (c3*c3 + TanSquared))); // gamma = 1, D_Berry
}

float d_beckmann(float NH, float m) {
  float co = 1.0 / (4.0 * m * m * NH * NH * NH * NH);
  float expx = exp((NH * NH - 1.0) / (m * m * NH * NH));
  return co * expx;
}

// the same as glTF WebGL sample
// https://github.com/KhronosGroup/glTF-WebGL-PBR/blob/88eda8c5358efe03128b72b6c5f5f6e5b6d023e1/shaders/pbr-frag.glsl#L188
// That is, Unreal Engine based approach, but modified to use alphaRoughness (squared artist's roughness parameter),
// and based on 'Separable Masking and Shadowing' approximation (propesed by Christophe Schlick)
// https://www.cs.virginia.edu/~jdl/bib/appearance/analytic%20models/schlick94b.pdf
float g_shielding(float NL, float NV, float alphaRoughness) {
  float r = alphaRoughness;

  // Local Shadowing using "Schlick-Smith" Masking Function
  float localShadowing = 2.0 * NL / (NL + sqrt(r * r + (1.0 - r * r) * (NL * NL)));

  // Local Masking using "Schlick-Smith" Masking Function
  float localMasking = 2.0 * NV / (NV + sqrt(r * r + (1.0 - r * r) * (NV * NV)));

  return localShadowing * localMasking;
}

// The code from https://google.github.io/filament/Filament.html#listing_approximatedspecularv
// The idea is from [Heitz14] Eric Heitz. 2014. Understanding the Masking-Shadowing Function in Microfacet-Based BRDFs.
float v_GGXCorrelated(float NL, float NV, float alphaRoughness) {
  float a2 = alphaRoughness * alphaRoughness;
  float GGXV = NL * sqrt(NV * NV * (1.0 - a2) + a2);
  float GGXL = NV * sqrt(NL * NL * (1.0 - a2) + a2);
  float GGX = GGXV + GGXL;
  if (GGX > 0.0) {
    return clamp(0.5 / GGX, 0.0, 1.0);
  }
  return 1.0;
}

float v_GGXCorrelatedFast(float NL, float NV, float alphaRoughness) {
  float a = alphaRoughness;
  float GGXV = NL * (NV * (1.0 - a) + a);
  float GGXL = NV * (NL * (1.0 - a) + a);
  float GGX = GGXV + GGXL;
  if (GGX > 0.0) {
    return 0.5 / GGX;
  }
  return 0.0;
}

// The Schlick Approximation to Fresnel
float fresnelSchlick(float f0, float f90, float VdotH) {
  float x = clamp(1.0 - VdotH, 0.0, 1.0);
  float x2 = x * x;
  float x5 = x * x2 * x2;
  return f0 + (f90 - f0) * x5;
}

vec3 fresnelSchlick(vec3 f0, vec3 f90, float VdotH) {
  float x = clamp(1.0 - VdotH, 0.0, 1.0);
  float x2 = x * x;
  float x5 = x * x2 * x2;
  return f0 + (f90 - f0) * x5;
}

vec3 fresnelSchlick(vec3 f0, float f90, float VdotH)
{
  float x = clamp(1.0 - VdotH, 0.0, 1.0);
  float x2 = x * x;
  float x5 = x * x2 * x2;
  return f0 + (f90 - f0) * x5;
}

float fresnelSchlick(float f0, float VdotH)
{
  float f90 = 1.0; //clamp(50.0 * f0, 0.0, 1.0);
  return fresnelSchlick(f0, f90, VdotH);
}
vec3 fresnelSchlick(vec3 f0, float VdotH)
{
  float f90 = 1.0; //clamp(50.0 * f0, 0.0, 1.0);
  return fresnelSchlick(f0, f90, VdotH);
}

vec3 BRDF_specularGGX(float NH, float NL, float NV, float alphaRoughness) {
  float D = d_GGX(NH, alphaRoughness);
  float V = v_GGXCorrelated(NL, NV, alphaRoughness);
  return vec3(D) * vec3(V);
}

// Variants used by the punctual light loop: the caller hoists the fragment-invariant terms
// (roughnessSqr and the NdotV term of v_GGXCorrelated) out of the loop, so they are not
// recomputed for every light. The arithmetic is the same as d_GGX / v_GGXCorrelated.
float d_GGXWithRoughnessSquared(float NH, float roughnessSqr) {
  float f = (roughnessSqr - 1.0) * NH * NH + 1.0;
  return roughnessSqr / (M_PI * f * f);
}

vec3 BRDF_specularGGXWithTerms(float NH, float NL, float NV, float roughnessSqr, float sqrtNdotVTerm) {
  float D = d_GGXWithRoughnessSquared(NH, roughnessSqr);
  float GGXV = NL * sqrtNdotVTerm;
  float GGXL = NV * sqrt(NL * NL * (1.0 - roughnessSqr) + roughnessSqr);
  float GGX = GGXV + GGXL;
  float V = 1.0;
  if (GGX > 0.0) {
    V = clamp(0.5 / GGX, 0.0, 1.0);
  }
  return vec3(D * V);
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#diffuse-brdf
vec3 BRDF_lambertian(vec3 diffuseAlbedo)
{
  // (1/pi) * diffuseAlbedo
  return diffuseAlbedo * RECIPROCAL_PI;
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#specular-brdf
float specular_brdf(float alphaRoughness, float NdotL, float NdotV, float NdotH) {
  float V = v_GGXCorrelated(NdotL, NdotV, alphaRoughness);
  float D = d_GGX(NdotH, alphaRoughness);
  return V * D;
}

// https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_transmission#implementation-notes
float specular_btdf(float alphaRoughness, float NdotL, float NdotV, float NdotHt) {
  float V = v_GGXCorrelated(NdotL, NdotV, alphaRoughness);
  float D = d_GGX(NdotHt, alphaRoughness);
  return V * D;
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#fresnel
vec3 conductor_fresnel(vec3 f0, float brdf, float alphaRoughness, float VdotH) {
  return vec3(brdf) * (f0.rgb + (vec3(1.0) - f0.rgb) * vec3(pow(1.0 - abs(VdotH), 5.0)));
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#fresnel
vec3 fresnel_mix(float ior, vec3 base, vec3 layer, float VdotH) {
  float f0 = pow((1.0 - ior)/(1.0 + ior), 2.0);
  float fr = f0 + (1.0 - f0) * pow(1.0 - abs(VdotH), 5.0);
  return mix(base, layer, fr);
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#metal-brdf-and-dielectric-brdf
vec3 metal_brdf(float perceptualRoughness, vec3 baseColor, float NdotL, float NdotV, float NdotH, float VdotH) {
  float alphaRoughness = perceptualRoughness * perceptualRoughness;
  return conductor_fresnel(
    baseColor,
    specular_brdf(alphaRoughness, NdotL, NdotV, NdotH),
    alphaRoughness,
    VdotH
  );
}

// https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#metal-brdf-and-dielectric-brdf
// vec3 dielectric_brdf(float ior, vec3 baseColor, float perceptualRoughness, float NdotL, float NdotV, float NdotH, float VdotH) {
//   vec3 base = BRDF_lambertian(baseColor);
//   float alphaRoughness = perceptualRoughness * perceptualRoughness;
//   vec3 layer = vec3(specular_brdf(alphaRoughness, NdotL, NdotV, NdotH));
//   return fresnel_mix(ior, base, layer, VdotH);
// }

// Roughness Dependent Fresnel
// https://www.jcgt.org/published/0008/01/03/paper.pdf
vec3 fresnelSchlickRoughness(vec3 F0, float cosTheta, float roughness)
{
  vec3 Fr = max(vec3(1.0 - roughness), F0) - F0;
  vec3 k_S = F0 + Fr * pow(1.0 - cosTheta, 5.0);
  return k_S;
}

// From: https://github.com/KhronosGroup/glTF-Sample-Viewer/blob/e2c7b8c8bd12916c1a387cd41f9ef061edc718df/source/Renderer/shaders/brdf.glsl#L44-L66
vec3 Schlick_to_F0(vec3 f, vec3 f90, float VdotH) {
    float x = clamp(1.0 - VdotH, 0.0, 1.0);
    float x2 = x * x;
    float x5 = clamp(x * x2 * x2, 0.0, 0.9999);

    return (f - f90 * x5) / (1.0 - x5);
}

float Schlick_to_F0(float f, float f90, float VdotH) {
    float x = clamp(1.0 - VdotH, 0.0, 1.0);
    float x2 = x * x;
    float x5 = clamp(x * x2 * x2, 0.0, 0.9999);

    return (f - f90 * x5) / (1.0 - x5);
}

vec3 Schlick_to_F0(vec3 f, float VdotH) {
    return Schlick_to_F0(f, vec3(1.0), VdotH);
}

float Schlick_to_F0(float f, float VdotH) {
    return Schlick_to_F0(f, 1.0, VdotH);
}

vec3 normalBlendingUDN(sampler2D baseMap, sampler2D detailMap, vec2 baseUv, vec2 detailUv) {
  vec3 t = texture(baseMap,   baseUv).xyz * 2.0 - 1.0;
  vec3 u = texture(detailMap, detailUv).xyz * 2.0 - 1.0;
  vec3 r = normalize(vec3(t.xy + u.xy, t.z));
  return r;
}

#ifdef RN_IS_PIXEL_SHADER
float IsotropicNDFFiltering(vec3 normal, float roughness2) {
  float SIGMA2 = 0.15915494;
  float KAPPA = 0.18;
  vec3 dndu = dFdx(normal);
  vec3 dndv = dFdy(normal);
  float kernelRoughness2 = SIGMA2 * (dot(dndu, dndu) + dot(dndv, dndv));
  float clampedKernelRoughness2 = min(kernelRoughness2, KAPPA);
  float filteredRoughness2 = saturate(roughness2 + clampedKernelRoughness2);
  return filteredRoughness2;
}
#endif

////////////////////////////////////////
// glTF KHR_materials_volume
////////////////////////////////////////

// Used by both transmission and diffuse transmission, so it is declared without either define.
// https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Khronos/KHR_materials_volume/README.md#attenuation
vec3 volumeAttenuation(vec3 attenuationColor, float attenuationDistance, vec3 intensity, float transmissionDistance)
{
  if (attenuationDistance == 0.0) { // means Infinite distance
    return intensity; // No attenuation
  } else {
    // vec3 attenuationCo = -log(attenuationColor) / attenuationDistance;
    // vec3 attenuatedTransmittance = exp(-attenuationCo * transmissionDistance);
    vec3 attenuatedTransmittance = pow(attenuationColor, vec3(transmissionDistance / attenuationDistance));
    return intensity * attenuatedTransmittance;
  }
}

////////////////////////////////////////
// glTF KHR_materials_transmission
////////////////////////////////////////

#ifdef RN_USE_TRANSMISSION
// from glTF Sample Viewer: https://github.com/KhronosGroup/glTF-Sample-Viewer
vec3 getVolumeTransmissionRay(vec3 n, vec3 v, float thickness, float ior)
{
  vec3 refractionVector = refract(-v, normalize(n), 1.0 / ior);
#ifdef RN_RAYMARCHING_SHADING
  // The raymarching draw has no per-instance mesh transform (v_instanceIds is not
  // declared there), and SDF thickness is authored in world units.
  vec3 modelScale = vec3(1.0);
#else
  mat4 worldMatrix = get_worldMatrix(v_instanceIds.x);

  vec3 modelScale;
  modelScale.x = length(vec3(worldMatrix[0].xyz));
  modelScale.y = length(vec3(worldMatrix[1].xyz));
  modelScale.z = length(vec3(worldMatrix[2].xyz));
#endif

  return normalize(refractionVector) * thickness * modelScale;
}

float applyIorToRoughness(float roughness, float ior)
{
  return clamp(roughness * clamp(ior * 2.0 - 2.0, 0.0, 1.0), c_MinRoughness, 1.0);
}

vec3 calculateRadianceTransmission(vec3 normal, vec3 view, vec3 pointToLight, float alphaRoughness, vec3 baseColor, float ior)
{
  float transmissionRoughness = applyIorToRoughness(alphaRoughness, ior);

  vec3 n = normalize(normal);
  vec3 v = normalize(view);
  vec3 l = normalize(pointToLight);
  vec3 mirrorL = normalize(l + 2.0 * n * dot(-l, n));
  vec3 h = normalize(mirrorL + v);

  float D = d_GGX(clamp(dot(n, h), 0.0, 1.0), transmissionRoughness);
  float V = v_GGXCorrelated(clamp(dot(n, mirrorL), 0.0, 1.0), clamp(dot(n, v), 0.0, 1.0), transmissionRoughness);

  return baseColor * D * V;
}

#endif


////////////////////////////////////////
// glTF KHR_materials_anisotropy
////////////////////////////////////////
#ifdef RN_USE_ANISOTROPY
// https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_anisotropy
float D_GGX_anisotropic(float NdotH, float TdotH, float BdotH, float at, float ab)
{
    float a2 = at * ab;
    vec3 f = vec3(ab * TdotH, at * BdotH, a2 * NdotH);
    float w2 = a2 / dot(f, f);
    return a2 * w2 * w2 / M_PI;
}

float V_GGX_anisotropic(float NdotL, float NdotV, float BdotV, float TdotV, float TdotL, float BdotL,
    float at, float ab)
{
    float GGXV = NdotL * length(vec3(at * TdotV, ab * BdotV, NdotV));
    float GGXL = NdotV * length(vec3(at * TdotL, ab * BdotL, NdotL));
    float GGX = GGXV + GGXL;
    if (GGX > 0.0) {
      return clamp(0.5 / GGX, 0.0, 1.0);
    }
    return 1.0;
}

vec3 BRDF_specularAnisotropicGGX(float alphaRoughness,
    float VdotH, float NdotL, float NdotV, float NdotH, float BdotV, float TdotV,
    float TdotL, float BdotL, float TdotH, float BdotH, float anisotropy)
{
    float at = mix(alphaRoughness, 1.0, anisotropy * anisotropy);
    float ab = clamp(alphaRoughness, 0.001, 1.0);

    float V = V_GGX_anisotropic(NdotL, NdotV, BdotV, TdotV, TdotL, BdotL, at, ab);
    float D = D_GGX_anisotropic(NdotH, TdotH, BdotH, at, ab);

    return vec3(V * D);
}
#endif



////////////////////////////////////////
// glTF KHR_materials_sheen
////////////////////////////////////////

#ifdef RN_USE_SHEEN
float d_Charlie(float sheenPerceptualRoughness, float NoH) {
  // Estevez and Kulla 2017, "Production Friendly Microfacet Sheen BRDF"
  float sheenRoughness = max(sheenPerceptualRoughness, 0.000001);
  float alphaG = sheenRoughness * sheenRoughness;
  float invAlpha  = 1.0 / alphaG;
  float cos2h = NoH * NoH;
  float sin2h = 1.0 - cos2h;
  return (2.0 + invAlpha) * pow(sin2h, invAlpha * 0.5) / (2.0 * M_PI);
}

// https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_sheen#sheen-visibility
float sheenSimpleVisibility(float NdotL, float NdotV) {
  return 1.0 / (4.0 * (NdotL + NdotV - NdotL * NdotV));
}

// https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_sheen#sheen-visibility
float charlieL(float x, float alphaG) {
  float oneMinusAlphaSq = (1.0 - alphaG) * (1.0 - alphaG);
  float a = mix(21.5473, 25.3245, oneMinusAlphaSq);
  float b = mix(3.82987, 3.32435, oneMinusAlphaSq);
  float c = mix(0.19823, 0.16801, oneMinusAlphaSq);
  float d = mix(-1.97760, -1.27393, oneMinusAlphaSq);
  float e = mix(-4.32054, -4.85967, oneMinusAlphaSq);
  return a / (1.0 + b * pow(x, c)) + d * x + e;
}

float lambdaSheen(float cosTheta, float alphaG)
{
  return abs(cosTheta) < 0.5 ? exp(charlieL(cosTheta, alphaG)) : exp(2.0 * charlieL(0.5, alphaG) - charlieL(1.0 - cosTheta, alphaG));
}

float sheenCharlieVisibility(float NdotL, float NdotV, float sheenPerceptualRoughness) {
  float sheenRoughness = max(sheenPerceptualRoughness, 0.000001);
  float alphaG = sheenRoughness * sheenRoughness;
  float sheenVisibility = clamp(1.0 / ((1.0 + lambdaSheen(NdotV, alphaG) + lambdaSheen(NdotL, alphaG)) * (4.0 * NdotV * NdotL)), 0.0, 1.0);
  return sheenVisibility;
}

vec3 BRDF_specularSheen(vec3 sheenColor, float sheenPerceptualRoughness, float NdotL, float NdotV, float NdotH) {
  float sheenDistribution = d_Charlie(sheenPerceptualRoughness, NdotH);
  float sheenVisibility = sheenCharlieVisibility(NdotL, NdotV, sheenPerceptualRoughness);
  return sheenColor * sheenDistribution * sheenVisibility;
}
#endif









////////////////////////////////////////
// glTF KHR_materials_irirdescence
////////////////////////////////////////

#ifdef RN_USE_IRIDESCENCE
// XYZ to REC709(sRGB) conversion matrix
const mat3 XYZ_TO_REC709 = mat3(
     3.2404542, -0.9692660,  0.0556434,
    -1.5371385,  1.8760108, -0.2040259,
    -0.4985314,  0.0415560,  1.0572252
);

vec3 fresnelSchlickRoughnessWithIridescence(
  vec3 F0, float cosTheta, float roughness,
  vec3 iridescenceFresnel, float iridescence
  )
{
  vec3 Fr = max(vec3(1.0 - roughness), F0) - F0;
  vec3 k_S = mix(F0 + Fr * pow(1.0 - cosTheta, 5.0), iridescenceFresnel, iridescence);
  return k_S;
}

// Assume air interface for top
vec3 Fresnel0ToIor(vec3 F0) {
    vec3 sqrtF0 = sqrt(F0);
    return (vec3(1.0) + sqrtF0) / (vec3(1.0) - sqrtF0);
}

// Conversion from IOR to F0
// ior is a value between 1.0 and 3.0. 1.0 is air interface
vec3 IorToFresnel0(vec3 transmittedIor, float incidentIor) {
    return sq((transmittedIor - vec3(incidentIor)) / (transmittedIor + vec3(incidentIor)));
}
float IorToFresnel0(float transmittedIor, float incidentIor) {
    return sq((transmittedIor - incidentIor) / (transmittedIor + incidentIor));
}

/**
 * From: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_iridescence#analytic-spectral-integration
 */
vec3 evalSensitivity(float OPD, vec3 shift) {
    float phase = 2.0 * M_PI * OPD * 1.0e-9;
    vec3 val = vec3(5.4856e-13, 4.4201e-13, 5.2481e-13);
    vec3 pos = vec3(1.6810e+06, 1.7953e+06, 2.2084e+06);
    vec3 var = vec3(4.3278e+09, 9.3046e+09, 6.6121e+09);

    vec3 xyz = val * sqrt(2.0 * M_PI * var) * cos(pos * phase + shift) * exp(-(phase * phase) * var);
    xyz.x += 9.7470e-14 * sqrt(2.0 * M_PI * 4.5282e+09) * cos(2.2399e+06 * phase + shift[0]) * exp(-4.5282e+09 * (phase * phase));
    xyz /= 1.0685e-7;

    vec3 rgb = XYZ_TO_REC709 * xyz;
    return rgb;
}

/**
 * From: https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_materials_iridescence#iridescence-fresnel
 */
vec3 calcIridescence(float outsideIor, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0) {


  // iridescenceIor is the index of refraction of the thin-film layer
  // Force iridescenceIor -> outsideIOR when thinFilmThickness -> 0.0
  float iridescenceIor = mix(outsideIor, eta2, smoothstep(0.0, 0.03, thinFilmThickness));

  // To calculate the reflectances R12 and R23 at the viewing angles (angle hitting the thin-film layer)
  // and (angle after refraction in the thin-film) Schlick Fresnel is again used.
  // This approximation allows to eliminate the split into S and P polarization for the exact Fresnel equations.
  // can be calculated using Snell's law (with  being outsideIor and being iridescenceIor):
  float sinTheta2Sq = sq(outsideIor / iridescenceIor) * (1.0 - sq(cosTheta1));
  float cosTheta2Sq = 1.0 - sinTheta2Sq;

  // Handle total internal reflection
  if (cosTheta2Sq < 0.0) {
      return vec3(1.0);
  }

  float cosTheta2 = sqrt(cosTheta2Sq);

  /// Material Interfaces
  // The iridescence model defined by Belcour/Barla models two material interfaces
  // - one from the outside to the thin-film layer
  // and another one from the thin-film to the base material. These two interfaces are defined as follows:

  // First interface (from the outside to the thin-film layer)
  float R0 = IorToFresnel0(iridescenceIor, outsideIor);
  float R12 = fresnelSchlick(R0, cosTheta1);
  float R21 = R12;
  float T121 = 1.0 - R12;

  // Second interface (from the thin-film to the base material)
  vec3 baseIor = Fresnel0ToIor(baseF0 + 0.0001); // guard against 1.0
  vec3 R1 = IorToFresnel0(baseIor, iridescenceIor);
  vec3 R23 = fresnelSchlick(R1, cosTheta2);

  // phi12 and phi23 define the base phases per interface and are approximated with 0.0
  // if the IOR of the hit material (iridescenceIor or baseIor) is higher
  // than the IOR of the previous material (outsideIor or iridescenceIor) and \u03C0 otherwise.
  // Also here, polarization is ignored.  float phi12 = 0.0;

  // First interface (from the outside to the thin-film layer)
  float phi12 = 0.0;
  if (iridescenceIor < outsideIor) phi12 = M_PI;
  float phi21 = M_PI - phi12;

  // Second interface (from the thin-film to the base material)
  vec3 phi23 = vec3(0.0);
  if (baseIor[0] < iridescenceIor) phi23[0] = M_PI;
  if (baseIor[1] < iridescenceIor) phi23[1] = M_PI;
  if (baseIor[2] < iridescenceIor) phi23[2] = M_PI;

  // OPD (optical path difference)
  float OPD = 2.0 * iridescenceIor * thinFilmThickness * cosTheta2;
  // Phase shift
  vec3 phi = vec3(phi21) + phi23;

  // Compound terms
  vec3 R123 = clamp(R12 * R23, 1e-5, 0.9999);
  vec3 r123 = sqrt(R123);
  vec3 Rs = (T121 * T121) * R23 / (vec3(1.0) - R123);

  // Reflectance term for m = 0 (DC term amplitude)
  vec3 C0 = R12 + Rs;
  vec3 I = C0;

  // Reflectance term for m > 0 (pairs of diracs)
  vec3 Cm = Rs - T121;
  for (int m = 1; m <= 2; ++m)
  {
      Cm *= r123;
      vec3 Sm = 2.0 * evalSensitivity(float(m) * OPD, float(m) * phi);
      I += Cm * Sm;
  }

  vec3 F_iridescence = max(I, vec3(0.0));

  return F_iridescence;
}

//https://github.com/KhronosGroup/glTF/tree/master/specification/2.0#acknowledgments AppendixB
vec3 BRDF_lambertianIridescence(vec3 f0, vec3 f90, vec3 iridescenceFresnel, float iridescenceFactor, vec3 diffuseColor, float specularWeight, float VdotH)
{
    vec3 iridescenceFresnelMax = vec3(max(max(iridescenceFresnel.r, iridescenceFresnel.g), iridescenceFresnel.b));
    vec3 schlickFresnel = Schlick_to_F0(f0, f90, VdotH);
    vec3 F = mix(schlickFresnel, iridescenceFresnelMax, iridescenceFactor);

    // see https://seblagarde.wordpress.com/2012/01/08/pi-or-not-to-pi-in-game-lighting-equation/
    return (1.0 - specularWeight * F) * (diffuseColor / M_PI);
}

vec3 BRDF_specularGGXIridescence(vec3 f0, vec3 f90, vec3 iridescenceFresnel, float alphaRoughness, float iridescenceFactor, float specularWeight, float VdotH, float NdotL, float NdotV, float NdotH)
{
    vec3 F = mix(Schlick_to_F0(f0, f90, VdotH), iridescenceFresnel, iridescenceFactor);
    float Vis = v_GGXCorrelated(NdotL, NdotV, alphaRoughness);
    float D = d_GGX(NdotH, alphaRoughness);

    return specularWeight * F * Vis * D;
}

vec3 rgb_mix(vec3 base, vec3 specular_brdf, vec3 rgb_alpha)
{
    float rgb_alpha_max = max(rgb_alpha.r, max(rgb_alpha.g, rgb_alpha.b));
    return (1.0 - rgb_alpha_max) * base + rgb_alpha * specular_brdf;
}

#endif // RN_USE_IRIDESCENCE


struct OcclusionProps
{
  vec4 occlusionTexture;
  float occlusionStrength;
};

struct EmissiveProps
{
  vec3 emissive;
  float emissiveStrength;
};

struct ClearcoatProps
{
  float clearcoat;
  float clearcoatRoughness;
  vec3 clearcoatF0;
  vec3 clearcoatF90;
  vec3 clearcoatFresnel;
  vec3 clearcoatNormal_inTangent;
  vec3 clearcoatNormal_inWorld;
  float VdotNc;
};

struct SheenProps
{
  vec3 sheenColor;
  float sheenRoughness;
  float albedoSheenScalingNdotV;
};

struct IridescenceProps
{
  float iridescence;
  float iridescenceIor;
  float iridescenceThickness;
  vec3 fresnelDielectric;
  vec3 fresnelMetal;
};

struct AnisotropyProps
{
  float anisotropy;
  vec3 anisotropicT;
  vec3 anisotropicB;
  float BdotV;
  float TdotV;
  vec2 direction;
};

struct VolumeProps
{
  float thickness;
  vec3 attenuationColor;
  float attenuationDistance;
};

struct DiffuseTransmissionProps
{
  float diffuseTransmission;
  vec3 diffuseTransmissionColor;
  float diffuseTransmissionThickness;
};

struct SpecularProps
{
  float specularWeight;
  vec3 specularColor;
};

////////////////////////////////////////
// lighting with a punctual light
////////////////////////////////////////
vec3 lightingWithPunctualLight(
  Light light,
  vec3 normal_inWorld,
  vec3 viewDirection,
  float NdotV,
  vec3 baseColor,
  float alphaRoughness,
  float alphaRoughness2,
  float sqrtNdotVTerm,
  vec3 diffuseBrdf,
  float metallic,
  float specularWeight,
  vec3 dielectricF0,
  vec3 dielectricF90,
  float ior,
  float transmission,
  VolumeProps volumeProps,
  ClearcoatProps clearcoatProps,
  AnisotropyProps anisotropyProps,
  SheenProps sheenProps,
  IridescenceProps iridescenceProps,
  DiffuseTransmissionProps diffuseTransmissionProps
  )
{
  // Fresnel
  vec3 halfVector = normalize(light.direction + viewDirection);
  float VdotH = saturate(dot(viewDirection, halfVector));
  // Both Schlick terms share the same polynomial in VdotH.
  float schlickX = clamp(1.0 - VdotH, 0.0, 1.0);
  float schlickX2 = schlickX * schlickX;
  float schlickX5 = schlickX * schlickX2 * schlickX2;
  vec3 dielectricFresnel = dielectricF0 + (dielectricF90 - dielectricF0) * schlickX5;
  vec3 metalFresnel = baseColor + (vec3(1.0) - baseColor) * schlickX5;

  float NdotL = saturateEpsilonToOne(dot(normal_inWorld, light.direction));

  // Diffuse
  vec3 diffuseContrib = diffuseBrdf * vec3(NdotL) * light.attenuatedIntensity;

#ifdef RN_USE_DIFFUSE_TRANSMISSION
  diffuseContrib = diffuseContrib * (vec3(1.0) - diffuseTransmissionProps.diffuseTransmission);
  if (dot(normal_inWorld, light.direction) < 0.0) {
    float diffuseNdotL = saturate(dot(normal_inWorld, -light.direction));
    vec3 diffuseBtdf = BRDF_lambertian(diffuseTransmissionProps.diffuseTransmissionColor) * vec3(diffuseNdotL) * light.attenuatedIntensity;
    vec3 mirrorL = normalize(light.direction + 2.0 * normal_inWorld * dot(normal_inWorld, -light.direction));
    float diffuseVdotH = saturate(dot(viewDirection, normalize(mirrorL + viewDirection)));
    dielectricFresnel = fresnelSchlick(dielectricF0 * specularWeight, dielectricF90, abs(diffuseVdotH));
#ifdef RN_USE_VOLUME
    diffuseBtdf = volumeAttenuation(volumeProps.attenuationColor, volumeProps.attenuationDistance, diffuseBtdf, diffuseTransmissionProps.diffuseTransmissionThickness);
#endif // RN_USE_VOLUME
    diffuseContrib += diffuseBtdf * diffuseTransmissionProps.diffuseTransmission;
  }
#endif // RN_USE_DIFFUSE_TRANSMISSION


#ifdef RN_USE_TRANSMISSION
  vec3 transmittionRay = getVolumeTransmissionRay(normal_inWorld, viewDirection, volumeProps.thickness, ior);
  light.pointToLight -= transmittionRay;
  light.direction = normalize(light.pointToLight);
  vec3 transmittedContrib = calculateRadianceTransmission(normal_inWorld, viewDirection, light.direction, alphaRoughness, baseColor, ior) * light.attenuatedIntensity;

#ifdef RN_USE_VOLUME
  transmittedContrib = volumeAttenuation(volumeProps.attenuationColor, volumeProps.attenuationDistance, transmittedContrib, length(transmittionRay));
#endif // RN_USE_VOLUME

  diffuseContrib = mix(diffuseContrib, vec3(transmittedContrib), transmission);
#endif // RN_USE_TRANSMISSION

  light.attenuatedIntensity = getLightAttenuated(light);
  // Specular
  float NdotH = saturate(dot(normal_inWorld, halfVector));

#ifdef RN_USE_ANISOTROPY
  float TdotL = dot(anisotropyProps.anisotropicT, light.direction);
  float BdotL = dot(anisotropyProps.anisotropicB, light.direction);
  float TdotH = dot(anisotropyProps.anisotropicT, halfVector);
  float BdotH = dot(anisotropyProps.anisotropicB, halfVector);
  vec3 specularMetalContrib = BRDF_specularAnisotropicGGX(alphaRoughness, VdotH, NdotL, NdotV, NdotH, anisotropyProps.BdotV, anisotropyProps.TdotV, TdotL, BdotL, TdotH, BdotH, anisotropyProps.anisotropy) * vec3(NdotL) * light.attenuatedIntensity;
  vec3 specularDielectricContrib = specularMetalContrib;
#else
  vec3 specularMetalContrib = BRDF_specularGGXWithTerms(NdotH, NdotL, NdotV, alphaRoughness2, sqrtNdotVTerm) * vec3(NdotL) * light.attenuatedIntensity;
  vec3 specularDielectricContrib = specularMetalContrib;
#endif // RN_USE_ANISOTROPY

  // Base Layer
  vec3 metal = specularMetalContrib * metalFresnel;
  vec3 dielectric = mix(diffuseContrib, specularDielectricContrib, dielectricFresnel);

#ifdef RN_USE_IRIDESCENCE
  metal = mix(metal, specularMetalContrib * iridescenceProps.fresnelMetal, iridescenceProps.iridescence);
  dielectric = mix(dielectric, rgb_mix(diffuseContrib, specularDielectricContrib, iridescenceProps.fresnelDielectric), iridescenceProps.iridescence);
#endif // RN_USE_IRIDESCENCE

#ifdef RN_USE_CLEARCOAT
  // Clear Coat Layer
  float NdotHc = saturate(dot(clearcoatProps.clearcoatNormal_inWorld, halfVector));
  float LdotNc = saturate(dot(light.direction, clearcoatProps.clearcoatNormal_inWorld));
  vec3 clearcoatContrib = BRDF_specularGGX(NdotHc, LdotNc, clearcoatProps.VdotNc, clearcoatProps.clearcoatRoughness * clearcoatProps.clearcoatRoughness) * vec3(LdotNc) * light.attenuatedIntensity;
#else
  vec3 clearcoatContrib = vec3(0.0);
#endif // RN_USE_CLEARCOAT

#ifdef RN_USE_SHEEN
  // Sheen
  vec3 sheenContrib = BRDF_specularSheen(sheenProps.sheenColor, sheenProps.sheenRoughness, NdotL, NdotV, NdotH) * NdotL * light.attenuatedIntensity;
  // This runs in the light loop, whose trip count is not uniform with Clustered Forward rendering,
  // so the LUT (which has no mipmaps) is sampled with an explicit level.
  float albedoSheenScaling = min(
    sheenProps.albedoSheenScalingNdotV,
    1.0 - max3(sheenProps.sheenColor) * textureLod(u_sheenLutTexture, vec2(NdotL, sheenProps.sheenRoughness), 0.0).r);
#else
  vec3 sheenContrib = vec3(0.0);
  float albedoSheenScaling = 1.0;
#endif // RN_USE_SHEEN

  vec3 color = mix(dielectric, metal, metallic);
  color = sheenContrib + color * albedoSheenScaling;
  color = mix(color, clearcoatContrib, clearcoatProps.clearcoat * clearcoatProps.clearcoatFresnel);

  return color;
}

#endif // RN_USE_PBR
`;
var shaderStage = "fragment";
var isFragmentShader = true;
var pbrDefinition_default = { code, shaderStage, isFragmentShader };
export {
  code,
  pbrDefinition_default as default,
  isFragmentShader,
  shaderStage
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic2hhZGVyaXR5Oi9Vc2Vycy9lbWFkdXJhbmRhbC9naHEvZ2l0aHViLmNvbS9hY3Rud2l0L1Job2Rvbml0ZUVkaXRvcjIvc3VibW9kdWxlcy9SaG9kb25pdGVUUy9zcmMvd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvY29tbW9uL3BickRlZmluaXRpb24uZ2xzbCJdLAogICJzb3VyY2VzQ29udGVudCI6IFsie1wiY29kZVwiOlwiXFxuLy8gaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGLVNhbXBsZS1SZW5kZXJlclxcbi8vIE1vZGlmaWVkIGJ5IFl1a2kgU2hpbWFkYVxcblxcbiNpZmRlZiBSTl9VU0VfUEJSXFxuXFxuXFxuY29uc3QgZmxvYXQgY19NaW5Sb3VnaG5lc3MgPSAwLjA0O1xcblxcbmZsb2F0IGFuZ3VsYXJfbl9oKGZsb2F0IE5IKSB7XFxuICByZXR1cm4gYWNvcyhOSCk7XFxufVxcblxcbmZsb2F0IGRfcGhvbmcoZmxvYXQgTkgsIGZsb2F0IGMxKSB7XFxuICByZXR1cm4gcG93KFxcbiAgICBjb3MoYWNvcyhOSCkpXFxuICAgICwgYzFcXG4gICk7XFxufVxcblxcbi8vIHRoaXMgaXMgZnJvbSBodHRwczovL3d3dy51bnJlYWxlbmdpbmUuY29tL2Jsb2cvcGh5c2ljYWxseS1iYXNlZC1zaGFkaW5nLW9uLW1vYmlsZVxcbnZlYzIgZW52QlJERkFwcHJveCggZmxvYXQgUm91Z2huZXNzLCBmbG9hdCBOb1YgKSB7XFxuICBjb25zdCB2ZWM0IGMwID0gdmVjNCgtMSwgLTAuMDI3NSwgLTAuNTcyLCAwLjAyMiApO1xcbiAgY29uc3QgdmVjNCBjMSA9IHZlYzQoMSwgMC4wNDI1LCAxLjA0LCAtMC4wNCApO1xcbiAgdmVjNCByID0gUm91Z2huZXNzICogYzAgKyBjMTtcXG4gIGZsb2F0IGEwMDQgPSBtaW4oIHIueCAqIHIueCwgZXhwMiggLTkuMjggKiBOb1YgKSApICogci54ICsgci55O1xcbiAgdmVjMiBBQiA9IHZlYzIoIC0xLjA0LCAxLjA0ICkgKiBhMDA0ICsgci56dztcXG5cXG4gIHJldHVybiBBQjtcXG59XFxuXFxuLy8gR0dYIE5ERlxcbmZsb2F0IGRfR0dYKGZsb2F0IE5ILCBmbG9hdCBhbHBoYVJvdWdobmVzcykge1xcbiAgZmxvYXQgcm91Z2huZXNzU3FyID0gYWxwaGFSb3VnaG5lc3MgKiBhbHBoYVJvdWdobmVzcztcXG4gIGZsb2F0IGYgPSAocm91Z2huZXNzU3FyIC0gMS4wKSAqIE5IICogTkggKyAxLjA7XFxuICByZXR1cm4gcm91Z2huZXNzU3FyIC8gKE1fUEkgKiBmICogZik7XFxufVxcblxcbmZsb2F0IGRfdG9ycmFuY2VfcmVpeihmbG9hdCBOSCwgZmxvYXQgYzMpIHtcXG4gIGZsb2F0IENvc1NxdWFyZWQgPSBOSCpOSDtcXG4gIGZsb2F0IFRhblNxdWFyZWQgPSAoMS4wIC0gQ29zU3F1YXJlZCkvQ29zU3F1YXJlZDtcXG4gIC8vcmV0dXJuICgxLjAvTV9QSSkgKiBzcShjMy8oQ29zU3F1YXJlZCAqIChjMypjMyArIFRhblNxdWFyZWQpKSk7ICAvLyBnYW1tYSA9IDIsIGFrYSBHR1hcXG4gIHJldHVybiAoMS4wL3NxcnQoTV9QSSkpICogKHNxKGMzKS8oQ29zU3F1YXJlZCAqIChjMypjMyArIFRhblNxdWFyZWQpKSk7IC8vIGdhbW1hID0gMSwgRF9CZXJyeVxcbn1cXG5cXG5mbG9hdCBkX2JlY2ttYW5uKGZsb2F0IE5ILCBmbG9hdCBtKSB7XFxuICBmbG9hdCBjbyA9IDEuMCAvICg0LjAgKiBtICogbSAqIE5IICogTkggKiBOSCAqIE5IKTtcXG4gIGZsb2F0IGV4cHggPSBleHAoKE5IICogTkggLSAxLjApIC8gKG0gKiBtICogTkggKiBOSCkpO1xcbiAgcmV0dXJuIGNvICogZXhweDtcXG59XFxuXFxuLy8gdGhlIHNhbWUgYXMgZ2xURiBXZWJHTCBzYW1wbGVcXG4vLyBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYtV2ViR0wtUEJSL2Jsb2IvODhlZGE4YzUzNThlZmUwMzEyOGI3MmI2YzVmNWY2ZTViNmQwMjNlMS9zaGFkZXJzL3Bici1mcmFnLmdsc2wjTDE4OFxcbi8vIFRoYXQgaXMsIFVucmVhbCBFbmdpbmUgYmFzZWQgYXBwcm9hY2gsIGJ1dCBtb2RpZmllZCB0byB1c2UgYWxwaGFSb3VnaG5lc3MgKHNxdWFyZWQgYXJ0aXN0J3Mgcm91Z2huZXNzIHBhcmFtZXRlciksXFxuLy8gYW5kIGJhc2VkIG9uICdTZXBhcmFibGUgTWFza2luZyBhbmQgU2hhZG93aW5nJyBhcHByb3hpbWF0aW9uIChwcm9wZXNlZCBieSBDaHJpc3RvcGhlIFNjaGxpY2spXFxuLy8gaHR0cHM6Ly93d3cuY3MudmlyZ2luaWEuZWR1L35qZGwvYmliL2FwcGVhcmFuY2UvYW5hbHl0aWMlMjBtb2RlbHMvc2NobGljazk0Yi5wZGZcXG5mbG9hdCBnX3NoaWVsZGluZyhmbG9hdCBOTCwgZmxvYXQgTlYsIGZsb2F0IGFscGhhUm91Z2huZXNzKSB7XFxuICBmbG9hdCByID0gYWxwaGFSb3VnaG5lc3M7XFxuXFxuICAvLyBMb2NhbCBTaGFkb3dpbmcgdXNpbmcgXFxcIlNjaGxpY2stU21pdGhcXFwiIE1hc2tpbmcgRnVuY3Rpb25cXG4gIGZsb2F0IGxvY2FsU2hhZG93aW5nID0gMi4wICogTkwgLyAoTkwgKyBzcXJ0KHIgKiByICsgKDEuMCAtIHIgKiByKSAqIChOTCAqIE5MKSkpO1xcblxcbiAgLy8gTG9jYWwgTWFza2luZyB1c2luZyBcXFwiU2NobGljay1TbWl0aFxcXCIgTWFza2luZyBGdW5jdGlvblxcbiAgZmxvYXQgbG9jYWxNYXNraW5nID0gMi4wICogTlYgLyAoTlYgKyBzcXJ0KHIgKiByICsgKDEuMCAtIHIgKiByKSAqIChOViAqIE5WKSkpO1xcblxcbiAgcmV0dXJuIGxvY2FsU2hhZG93aW5nICogbG9jYWxNYXNraW5nO1xcbn1cXG5cXG4vLyBUaGUgY29kZSBmcm9tIGh0dHBzOi8vZ29vZ2xlLmdpdGh1Yi5pby9maWxhbWVudC9GaWxhbWVudC5odG1sI2xpc3RpbmdfYXBwcm94aW1hdGVkc3BlY3VsYXJ2XFxuLy8gVGhlIGlkZWEgaXMgZnJvbSBbSGVpdHoxNF0gRXJpYyBIZWl0ei4gMjAxNC4gVW5kZXJzdGFuZGluZyB0aGUgTWFza2luZy1TaGFkb3dpbmcgRnVuY3Rpb24gaW4gTWljcm9mYWNldC1CYXNlZCBCUkRGcy5cXG5mbG9hdCB2X0dHWENvcnJlbGF0ZWQoZmxvYXQgTkwsIGZsb2F0IE5WLCBmbG9hdCBhbHBoYVJvdWdobmVzcykge1xcbiAgZmxvYXQgYTIgPSBhbHBoYVJvdWdobmVzcyAqIGFscGhhUm91Z2huZXNzO1xcbiAgZmxvYXQgR0dYViA9IE5MICogc3FydChOViAqIE5WICogKDEuMCAtIGEyKSArIGEyKTtcXG4gIGZsb2F0IEdHWEwgPSBOViAqIHNxcnQoTkwgKiBOTCAqICgxLjAgLSBhMikgKyBhMik7XFxuICBmbG9hdCBHR1ggPSBHR1hWICsgR0dYTDtcXG4gIGlmIChHR1ggPiAwLjApIHtcXG4gICAgcmV0dXJuIGNsYW1wKDAuNSAvIEdHWCwgMC4wLCAxLjApO1xcbiAgfVxcbiAgcmV0dXJuIDEuMDtcXG59XFxuXFxuZmxvYXQgdl9HR1hDb3JyZWxhdGVkRmFzdChmbG9hdCBOTCwgZmxvYXQgTlYsIGZsb2F0IGFscGhhUm91Z2huZXNzKSB7XFxuICBmbG9hdCBhID0gYWxwaGFSb3VnaG5lc3M7XFxuICBmbG9hdCBHR1hWID0gTkwgKiAoTlYgKiAoMS4wIC0gYSkgKyBhKTtcXG4gIGZsb2F0IEdHWEwgPSBOViAqIChOTCAqICgxLjAgLSBhKSArIGEpO1xcbiAgZmxvYXQgR0dYID0gR0dYViArIEdHWEw7XFxuICBpZiAoR0dYID4gMC4wKSB7XFxuICAgIHJldHVybiAwLjUgLyBHR1g7XFxuICB9XFxuICByZXR1cm4gMC4wO1xcbn1cXG5cXG4vLyBUaGUgU2NobGljayBBcHByb3hpbWF0aW9uIHRvIEZyZXNuZWxcXG5mbG9hdCBmcmVzbmVsU2NobGljayhmbG9hdCBmMCwgZmxvYXQgZjkwLCBmbG9hdCBWZG90SCkge1xcbiAgZmxvYXQgeCA9IGNsYW1wKDEuMCAtIFZkb3RILCAwLjAsIDEuMCk7XFxuICBmbG9hdCB4MiA9IHggKiB4O1xcbiAgZmxvYXQgeDUgPSB4ICogeDIgKiB4MjtcXG4gIHJldHVybiBmMCArIChmOTAgLSBmMCkgKiB4NTtcXG59XFxuXFxudmVjMyBmcmVzbmVsU2NobGljayh2ZWMzIGYwLCB2ZWMzIGY5MCwgZmxvYXQgVmRvdEgpIHtcXG4gIGZsb2F0IHggPSBjbGFtcCgxLjAgLSBWZG90SCwgMC4wLCAxLjApO1xcbiAgZmxvYXQgeDIgPSB4ICogeDtcXG4gIGZsb2F0IHg1ID0geCAqIHgyICogeDI7XFxuICByZXR1cm4gZjAgKyAoZjkwIC0gZjApICogeDU7XFxufVxcblxcbnZlYzMgZnJlc25lbFNjaGxpY2sodmVjMyBmMCwgZmxvYXQgZjkwLCBmbG9hdCBWZG90SClcXG57XFxuICBmbG9hdCB4ID0gY2xhbXAoMS4wIC0gVmRvdEgsIDAuMCwgMS4wKTtcXG4gIGZsb2F0IHgyID0geCAqIHg7XFxuICBmbG9hdCB4NSA9IHggKiB4MiAqIHgyO1xcbiAgcmV0dXJuIGYwICsgKGY5MCAtIGYwKSAqIHg1O1xcbn1cXG5cXG5mbG9hdCBmcmVzbmVsU2NobGljayhmbG9hdCBmMCwgZmxvYXQgVmRvdEgpXFxue1xcbiAgZmxvYXQgZjkwID0gMS4wOyAvL2NsYW1wKDUwLjAgKiBmMCwgMC4wLCAxLjApO1xcbiAgcmV0dXJuIGZyZXNuZWxTY2hsaWNrKGYwLCBmOTAsIFZkb3RIKTtcXG59XFxudmVjMyBmcmVzbmVsU2NobGljayh2ZWMzIGYwLCBmbG9hdCBWZG90SClcXG57XFxuICBmbG9hdCBmOTAgPSAxLjA7IC8vY2xhbXAoNTAuMCAqIGYwLCAwLjAsIDEuMCk7XFxuICByZXR1cm4gZnJlc25lbFNjaGxpY2soZjAsIGY5MCwgVmRvdEgpO1xcbn1cXG5cXG52ZWMzIEJSREZfc3BlY3VsYXJHR1goZmxvYXQgTkgsIGZsb2F0IE5MLCBmbG9hdCBOViwgZmxvYXQgYWxwaGFSb3VnaG5lc3MpIHtcXG4gIGZsb2F0IEQgPSBkX0dHWChOSCwgYWxwaGFSb3VnaG5lc3MpO1xcbiAgZmxvYXQgViA9IHZfR0dYQ29ycmVsYXRlZChOTCwgTlYsIGFscGhhUm91Z2huZXNzKTtcXG4gIHJldHVybiB2ZWMzKEQpICogdmVjMyhWKTtcXG59XFxuXFxuLy8gVmFyaWFudHMgdXNlZCBieSB0aGUgcHVuY3R1YWwgbGlnaHQgbG9vcDogdGhlIGNhbGxlciBob2lzdHMgdGhlIGZyYWdtZW50LWludmFyaWFudCB0ZXJtc1xcbi8vIChyb3VnaG5lc3NTcXIgYW5kIHRoZSBOZG90ViB0ZXJtIG9mIHZfR0dYQ29ycmVsYXRlZCkgb3V0IG9mIHRoZSBsb29wLCBzbyB0aGV5IGFyZSBub3RcXG4vLyByZWNvbXB1dGVkIGZvciBldmVyeSBsaWdodC4gVGhlIGFyaXRobWV0aWMgaXMgdGhlIHNhbWUgYXMgZF9HR1ggLyB2X0dHWENvcnJlbGF0ZWQuXFxuZmxvYXQgZF9HR1hXaXRoUm91Z2huZXNzU3F1YXJlZChmbG9hdCBOSCwgZmxvYXQgcm91Z2huZXNzU3FyKSB7XFxuICBmbG9hdCBmID0gKHJvdWdobmVzc1NxciAtIDEuMCkgKiBOSCAqIE5IICsgMS4wO1xcbiAgcmV0dXJuIHJvdWdobmVzc1NxciAvIChNX1BJICogZiAqIGYpO1xcbn1cXG5cXG52ZWMzIEJSREZfc3BlY3VsYXJHR1hXaXRoVGVybXMoZmxvYXQgTkgsIGZsb2F0IE5MLCBmbG9hdCBOViwgZmxvYXQgcm91Z2huZXNzU3FyLCBmbG9hdCBzcXJ0TmRvdFZUZXJtKSB7XFxuICBmbG9hdCBEID0gZF9HR1hXaXRoUm91Z2huZXNzU3F1YXJlZChOSCwgcm91Z2huZXNzU3FyKTtcXG4gIGZsb2F0IEdHWFYgPSBOTCAqIHNxcnROZG90VlRlcm07XFxuICBmbG9hdCBHR1hMID0gTlYgKiBzcXJ0KE5MICogTkwgKiAoMS4wIC0gcm91Z2huZXNzU3FyKSArIHJvdWdobmVzc1Nxcik7XFxuICBmbG9hdCBHR1ggPSBHR1hWICsgR0dYTDtcXG4gIGZsb2F0IFYgPSAxLjA7XFxuICBpZiAoR0dYID4gMC4wKSB7XFxuICAgIFYgPSBjbGFtcCgwLjUgLyBHR1gsIDAuMCwgMS4wKTtcXG4gIH1cXG4gIHJldHVybiB2ZWMzKEQgKiBWKTtcXG59XFxuXFxuLy8gaHR0cHM6Ly93d3cua2hyb25vcy5vcmcvcmVnaXN0cnkvZ2xURi9zcGVjcy8yLjAvZ2xURi0yLjAuaHRtbCNkaWZmdXNlLWJyZGZcXG52ZWMzIEJSREZfbGFtYmVydGlhbih2ZWMzIGRpZmZ1c2VBbGJlZG8pXFxue1xcbiAgLy8gKDEvcGkpICogZGlmZnVzZUFsYmVkb1xcbiAgcmV0dXJuIGRpZmZ1c2VBbGJlZG8gKiBSRUNJUFJPQ0FMX1BJO1xcbn1cXG5cXG4vLyBodHRwczovL3d3dy5raHJvbm9zLm9yZy9yZWdpc3RyeS9nbFRGL3NwZWNzLzIuMC9nbFRGLTIuMC5odG1sI3NwZWN1bGFyLWJyZGZcXG5mbG9hdCBzcGVjdWxhcl9icmRmKGZsb2F0IGFscGhhUm91Z2huZXNzLCBmbG9hdCBOZG90TCwgZmxvYXQgTmRvdFYsIGZsb2F0IE5kb3RIKSB7XFxuICBmbG9hdCBWID0gdl9HR1hDb3JyZWxhdGVkKE5kb3RMLCBOZG90ViwgYWxwaGFSb3VnaG5lc3MpO1xcbiAgZmxvYXQgRCA9IGRfR0dYKE5kb3RILCBhbHBoYVJvdWdobmVzcyk7XFxuICByZXR1cm4gViAqIEQ7XFxufVxcblxcbi8vIGh0dHBzOi8vZ2l0aHViLmNvbS9LaHJvbm9zR3JvdXAvZ2xURi90cmVlL21haW4vZXh0ZW5zaW9ucy8yLjAvS2hyb25vcy9LSFJfbWF0ZXJpYWxzX3RyYW5zbWlzc2lvbiNpbXBsZW1lbnRhdGlvbi1ub3Rlc1xcbmZsb2F0IHNwZWN1bGFyX2J0ZGYoZmxvYXQgYWxwaGFSb3VnaG5lc3MsIGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgTmRvdEh0KSB7XFxuICBmbG9hdCBWID0gdl9HR1hDb3JyZWxhdGVkKE5kb3RMLCBOZG90ViwgYWxwaGFSb3VnaG5lc3MpO1xcbiAgZmxvYXQgRCA9IGRfR0dYKE5kb3RIdCwgYWxwaGFSb3VnaG5lc3MpO1xcbiAgcmV0dXJuIFYgKiBEO1xcbn1cXG5cXG4vLyBodHRwczovL3d3dy5raHJvbm9zLm9yZy9yZWdpc3RyeS9nbFRGL3NwZWNzLzIuMC9nbFRGLTIuMC5odG1sI2ZyZXNuZWxcXG52ZWMzIGNvbmR1Y3Rvcl9mcmVzbmVsKHZlYzMgZjAsIGZsb2F0IGJyZGYsIGZsb2F0IGFscGhhUm91Z2huZXNzLCBmbG9hdCBWZG90SCkge1xcbiAgcmV0dXJuIHZlYzMoYnJkZikgKiAoZjAucmdiICsgKHZlYzMoMS4wKSAtIGYwLnJnYikgKiB2ZWMzKHBvdygxLjAgLSBhYnMoVmRvdEgpLCA1LjApKSk7XFxufVxcblxcbi8vIGh0dHBzOi8vd3d3Lmtocm9ub3Mub3JnL3JlZ2lzdHJ5L2dsVEYvc3BlY3MvMi4wL2dsVEYtMi4wLmh0bWwjZnJlc25lbFxcbnZlYzMgZnJlc25lbF9taXgoZmxvYXQgaW9yLCB2ZWMzIGJhc2UsIHZlYzMgbGF5ZXIsIGZsb2F0IFZkb3RIKSB7XFxuICBmbG9hdCBmMCA9IHBvdygoMS4wIC0gaW9yKS8oMS4wICsgaW9yKSwgMi4wKTtcXG4gIGZsb2F0IGZyID0gZjAgKyAoMS4wIC0gZjApICogcG93KDEuMCAtIGFicyhWZG90SCksIDUuMCk7XFxuICByZXR1cm4gbWl4KGJhc2UsIGxheWVyLCBmcik7XFxufVxcblxcbi8vIGh0dHBzOi8vd3d3Lmtocm9ub3Mub3JnL3JlZ2lzdHJ5L2dsVEYvc3BlY3MvMi4wL2dsVEYtMi4wLmh0bWwjbWV0YWwtYnJkZi1hbmQtZGllbGVjdHJpYy1icmRmXFxudmVjMyBtZXRhbF9icmRmKGZsb2F0IHBlcmNlcHR1YWxSb3VnaG5lc3MsIHZlYzMgYmFzZUNvbG9yLCBmbG9hdCBOZG90TCwgZmxvYXQgTmRvdFYsIGZsb2F0IE5kb3RILCBmbG9hdCBWZG90SCkge1xcbiAgZmxvYXQgYWxwaGFSb3VnaG5lc3MgPSBwZXJjZXB0dWFsUm91Z2huZXNzICogcGVyY2VwdHVhbFJvdWdobmVzcztcXG4gIHJldHVybiBjb25kdWN0b3JfZnJlc25lbChcXG4gICAgYmFzZUNvbG9yLFxcbiAgICBzcGVjdWxhcl9icmRmKGFscGhhUm91Z2huZXNzLCBOZG90TCwgTmRvdFYsIE5kb3RIKSxcXG4gICAgYWxwaGFSb3VnaG5lc3MsXFxuICAgIFZkb3RIXFxuICApO1xcbn1cXG5cXG4vLyBodHRwczovL3d3dy5raHJvbm9zLm9yZy9yZWdpc3RyeS9nbFRGL3NwZWNzLzIuMC9nbFRGLTIuMC5odG1sI21ldGFsLWJyZGYtYW5kLWRpZWxlY3RyaWMtYnJkZlxcbi8vIHZlYzMgZGllbGVjdHJpY19icmRmKGZsb2F0IGlvciwgdmVjMyBiYXNlQ29sb3IsIGZsb2F0IHBlcmNlcHR1YWxSb3VnaG5lc3MsIGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgTmRvdEgsIGZsb2F0IFZkb3RIKSB7XFxuLy8gICB2ZWMzIGJhc2UgPSBCUkRGX2xhbWJlcnRpYW4oYmFzZUNvbG9yKTtcXG4vLyAgIGZsb2F0IGFscGhhUm91Z2huZXNzID0gcGVyY2VwdHVhbFJvdWdobmVzcyAqIHBlcmNlcHR1YWxSb3VnaG5lc3M7XFxuLy8gICB2ZWMzIGxheWVyID0gdmVjMyhzcGVjdWxhcl9icmRmKGFscGhhUm91Z2huZXNzLCBOZG90TCwgTmRvdFYsIE5kb3RIKSk7XFxuLy8gICByZXR1cm4gZnJlc25lbF9taXgoaW9yLCBiYXNlLCBsYXllciwgVmRvdEgpO1xcbi8vIH1cXG5cXG4vLyBSb3VnaG5lc3MgRGVwZW5kZW50IEZyZXNuZWxcXG4vLyBodHRwczovL3d3dy5qY2d0Lm9yZy9wdWJsaXNoZWQvMDAwOC8wMS8wMy9wYXBlci5wZGZcXG52ZWMzIGZyZXNuZWxTY2hsaWNrUm91Z2huZXNzKHZlYzMgRjAsIGZsb2F0IGNvc1RoZXRhLCBmbG9hdCByb3VnaG5lc3MpXFxue1xcbiAgdmVjMyBGciA9IG1heCh2ZWMzKDEuMCAtIHJvdWdobmVzcyksIEYwKSAtIEYwO1xcbiAgdmVjMyBrX1MgPSBGMCArIEZyICogcG93KDEuMCAtIGNvc1RoZXRhLCA1LjApO1xcbiAgcmV0dXJuIGtfUztcXG59XFxuXFxuLy8gRnJvbTogaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGLVNhbXBsZS1WaWV3ZXIvYmxvYi9lMmM3YjhjOGJkMTI5MTZjMWEzODdjZDQxZjllZjA2MWVkYzcxOGRmL3NvdXJjZS9SZW5kZXJlci9zaGFkZXJzL2JyZGYuZ2xzbCNMNDQtTDY2XFxudmVjMyBTY2hsaWNrX3RvX0YwKHZlYzMgZiwgdmVjMyBmOTAsIGZsb2F0IFZkb3RIKSB7XFxuICAgIGZsb2F0IHggPSBjbGFtcCgxLjAgLSBWZG90SCwgMC4wLCAxLjApO1xcbiAgICBmbG9hdCB4MiA9IHggKiB4O1xcbiAgICBmbG9hdCB4NSA9IGNsYW1wKHggKiB4MiAqIHgyLCAwLjAsIDAuOTk5OSk7XFxuXFxuICAgIHJldHVybiAoZiAtIGY5MCAqIHg1KSAvICgxLjAgLSB4NSk7XFxufVxcblxcbmZsb2F0IFNjaGxpY2tfdG9fRjAoZmxvYXQgZiwgZmxvYXQgZjkwLCBmbG9hdCBWZG90SCkge1xcbiAgICBmbG9hdCB4ID0gY2xhbXAoMS4wIC0gVmRvdEgsIDAuMCwgMS4wKTtcXG4gICAgZmxvYXQgeDIgPSB4ICogeDtcXG4gICAgZmxvYXQgeDUgPSBjbGFtcCh4ICogeDIgKiB4MiwgMC4wLCAwLjk5OTkpO1xcblxcbiAgICByZXR1cm4gKGYgLSBmOTAgKiB4NSkgLyAoMS4wIC0geDUpO1xcbn1cXG5cXG52ZWMzIFNjaGxpY2tfdG9fRjAodmVjMyBmLCBmbG9hdCBWZG90SCkge1xcbiAgICByZXR1cm4gU2NobGlja190b19GMChmLCB2ZWMzKDEuMCksIFZkb3RIKTtcXG59XFxuXFxuZmxvYXQgU2NobGlja190b19GMChmbG9hdCBmLCBmbG9hdCBWZG90SCkge1xcbiAgICByZXR1cm4gU2NobGlja190b19GMChmLCAxLjAsIFZkb3RIKTtcXG59XFxuXFxudmVjMyBub3JtYWxCbGVuZGluZ1VETihzYW1wbGVyMkQgYmFzZU1hcCwgc2FtcGxlcjJEIGRldGFpbE1hcCwgdmVjMiBiYXNlVXYsIHZlYzIgZGV0YWlsVXYpIHtcXG4gIHZlYzMgdCA9IHRleHR1cmUoYmFzZU1hcCwgICBiYXNlVXYpLnh5eiAqIDIuMCAtIDEuMDtcXG4gIHZlYzMgdSA9IHRleHR1cmUoZGV0YWlsTWFwLCBkZXRhaWxVdikueHl6ICogMi4wIC0gMS4wO1xcbiAgdmVjMyByID0gbm9ybWFsaXplKHZlYzModC54eSArIHUueHksIHQueikpO1xcbiAgcmV0dXJuIHI7XFxufVxcblxcbiNpZmRlZiBSTl9JU19QSVhFTF9TSEFERVJcXG5mbG9hdCBJc290cm9waWNOREZGaWx0ZXJpbmcodmVjMyBub3JtYWwsIGZsb2F0IHJvdWdobmVzczIpIHtcXG4gIGZsb2F0IFNJR01BMiA9IDAuMTU5MTU0OTQ7XFxuICBmbG9hdCBLQVBQQSA9IDAuMTg7XFxuICB2ZWMzIGRuZHUgPSBkRmR4KG5vcm1hbCk7XFxuICB2ZWMzIGRuZHYgPSBkRmR5KG5vcm1hbCk7XFxuICBmbG9hdCBrZXJuZWxSb3VnaG5lc3MyID0gU0lHTUEyICogKGRvdChkbmR1LCBkbmR1KSArIGRvdChkbmR2LCBkbmR2KSk7XFxuICBmbG9hdCBjbGFtcGVkS2VybmVsUm91Z2huZXNzMiA9IG1pbihrZXJuZWxSb3VnaG5lc3MyLCBLQVBQQSk7XFxuICBmbG9hdCBmaWx0ZXJlZFJvdWdobmVzczIgPSBzYXR1cmF0ZShyb3VnaG5lc3MyICsgY2xhbXBlZEtlcm5lbFJvdWdobmVzczIpO1xcbiAgcmV0dXJuIGZpbHRlcmVkUm91Z2huZXNzMjtcXG59XFxuI2VuZGlmXFxuXFxuLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1xcbi8vIGdsVEYgS0hSX21hdGVyaWFsc192b2x1bWVcXG4vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vXFxuXFxuLy8gVXNlZCBieSBib3RoIHRyYW5zbWlzc2lvbiBhbmQgZGlmZnVzZSB0cmFuc21pc3Npb24sIHNvIGl0IGlzIGRlY2xhcmVkIHdpdGhvdXQgZWl0aGVyIGRlZmluZS5cXG4vLyBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYvYmxvYi9tYWluL2V4dGVuc2lvbnMvMi4wL0tocm9ub3MvS0hSX21hdGVyaWFsc192b2x1bWUvUkVBRE1FLm1kI2F0dGVudWF0aW9uXFxudmVjMyB2b2x1bWVBdHRlbnVhdGlvbih2ZWMzIGF0dGVudWF0aW9uQ29sb3IsIGZsb2F0IGF0dGVudWF0aW9uRGlzdGFuY2UsIHZlYzMgaW50ZW5zaXR5LCBmbG9hdCB0cmFuc21pc3Npb25EaXN0YW5jZSlcXG57XFxuICBpZiAoYXR0ZW51YXRpb25EaXN0YW5jZSA9PSAwLjApIHsgLy8gbWVhbnMgSW5maW5pdGUgZGlzdGFuY2VcXG4gICAgcmV0dXJuIGludGVuc2l0eTsgLy8gTm8gYXR0ZW51YXRpb25cXG4gIH0gZWxzZSB7XFxuICAgIC8vIHZlYzMgYXR0ZW51YXRpb25DbyA9IC1sb2coYXR0ZW51YXRpb25Db2xvcikgLyBhdHRlbnVhdGlvbkRpc3RhbmNlO1xcbiAgICAvLyB2ZWMzIGF0dGVudWF0ZWRUcmFuc21pdHRhbmNlID0gZXhwKC1hdHRlbnVhdGlvbkNvICogdHJhbnNtaXNzaW9uRGlzdGFuY2UpO1xcbiAgICB2ZWMzIGF0dGVudWF0ZWRUcmFuc21pdHRhbmNlID0gcG93KGF0dGVudWF0aW9uQ29sb3IsIHZlYzModHJhbnNtaXNzaW9uRGlzdGFuY2UgLyBhdHRlbnVhdGlvbkRpc3RhbmNlKSk7XFxuICAgIHJldHVybiBpbnRlbnNpdHkgKiBhdHRlbnVhdGVkVHJhbnNtaXR0YW5jZTtcXG4gIH1cXG59XFxuXFxuLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1xcbi8vIGdsVEYgS0hSX21hdGVyaWFsc190cmFuc21pc3Npb25cXG4vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vXFxuXFxuI2lmZGVmIFJOX1VTRV9UUkFOU01JU1NJT05cXG4vLyBmcm9tIGdsVEYgU2FtcGxlIFZpZXdlcjogaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGLVNhbXBsZS1WaWV3ZXJcXG52ZWMzIGdldFZvbHVtZVRyYW5zbWlzc2lvblJheSh2ZWMzIG4sIHZlYzMgdiwgZmxvYXQgdGhpY2tuZXNzLCBmbG9hdCBpb3IpXFxue1xcbiAgdmVjMyByZWZyYWN0aW9uVmVjdG9yID0gcmVmcmFjdCgtdiwgbm9ybWFsaXplKG4pLCAxLjAgLyBpb3IpO1xcbiNpZmRlZiBSTl9SQVlNQVJDSElOR19TSEFESU5HXFxuICAvLyBUaGUgcmF5bWFyY2hpbmcgZHJhdyBoYXMgbm8gcGVyLWluc3RhbmNlIG1lc2ggdHJhbnNmb3JtICh2X2luc3RhbmNlSWRzIGlzIG5vdFxcbiAgLy8gZGVjbGFyZWQgdGhlcmUpLCBhbmQgU0RGIHRoaWNrbmVzcyBpcyBhdXRob3JlZCBpbiB3b3JsZCB1bml0cy5cXG4gIHZlYzMgbW9kZWxTY2FsZSA9IHZlYzMoMS4wKTtcXG4jZWxzZVxcbiAgbWF0NCB3b3JsZE1hdHJpeCA9IGdldF93b3JsZE1hdHJpeCh2X2luc3RhbmNlSWRzLngpO1xcblxcbiAgdmVjMyBtb2RlbFNjYWxlO1xcbiAgbW9kZWxTY2FsZS54ID0gbGVuZ3RoKHZlYzMod29ybGRNYXRyaXhbMF0ueHl6KSk7XFxuICBtb2RlbFNjYWxlLnkgPSBsZW5ndGgodmVjMyh3b3JsZE1hdHJpeFsxXS54eXopKTtcXG4gIG1vZGVsU2NhbGUueiA9IGxlbmd0aCh2ZWMzKHdvcmxkTWF0cml4WzJdLnh5eikpO1xcbiNlbmRpZlxcblxcbiAgcmV0dXJuIG5vcm1hbGl6ZShyZWZyYWN0aW9uVmVjdG9yKSAqIHRoaWNrbmVzcyAqIG1vZGVsU2NhbGU7XFxufVxcblxcbmZsb2F0IGFwcGx5SW9yVG9Sb3VnaG5lc3MoZmxvYXQgcm91Z2huZXNzLCBmbG9hdCBpb3IpXFxue1xcbiAgcmV0dXJuIGNsYW1wKHJvdWdobmVzcyAqIGNsYW1wKGlvciAqIDIuMCAtIDIuMCwgMC4wLCAxLjApLCBjX01pblJvdWdobmVzcywgMS4wKTtcXG59XFxuXFxudmVjMyBjYWxjdWxhdGVSYWRpYW5jZVRyYW5zbWlzc2lvbih2ZWMzIG5vcm1hbCwgdmVjMyB2aWV3LCB2ZWMzIHBvaW50VG9MaWdodCwgZmxvYXQgYWxwaGFSb3VnaG5lc3MsIHZlYzMgYmFzZUNvbG9yLCBmbG9hdCBpb3IpXFxue1xcbiAgZmxvYXQgdHJhbnNtaXNzaW9uUm91Z2huZXNzID0gYXBwbHlJb3JUb1JvdWdobmVzcyhhbHBoYVJvdWdobmVzcywgaW9yKTtcXG5cXG4gIHZlYzMgbiA9IG5vcm1hbGl6ZShub3JtYWwpO1xcbiAgdmVjMyB2ID0gbm9ybWFsaXplKHZpZXcpO1xcbiAgdmVjMyBsID0gbm9ybWFsaXplKHBvaW50VG9MaWdodCk7XFxuICB2ZWMzIG1pcnJvckwgPSBub3JtYWxpemUobCArIDIuMCAqIG4gKiBkb3QoLWwsIG4pKTtcXG4gIHZlYzMgaCA9IG5vcm1hbGl6ZShtaXJyb3JMICsgdik7XFxuXFxuICBmbG9hdCBEID0gZF9HR1goY2xhbXAoZG90KG4sIGgpLCAwLjAsIDEuMCksIHRyYW5zbWlzc2lvblJvdWdobmVzcyk7XFxuICBmbG9hdCBWID0gdl9HR1hDb3JyZWxhdGVkKGNsYW1wKGRvdChuLCBtaXJyb3JMKSwgMC4wLCAxLjApLCBjbGFtcChkb3QobiwgdiksIDAuMCwgMS4wKSwgdHJhbnNtaXNzaW9uUm91Z2huZXNzKTtcXG5cXG4gIHJldHVybiBiYXNlQ29sb3IgKiBEICogVjtcXG59XFxuXFxuI2VuZGlmXFxuXFxuXFxuLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1xcbi8vIGdsVEYgS0hSX21hdGVyaWFsc19hbmlzb3Ryb3B5XFxuLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1xcbiNpZmRlZiBSTl9VU0VfQU5JU09UUk9QWVxcbi8vIGh0dHBzOi8vZ2l0aHViLmNvbS9LaHJvbm9zR3JvdXAvZ2xURi90cmVlL21haW4vZXh0ZW5zaW9ucy8yLjAvS2hyb25vcy9LSFJfbWF0ZXJpYWxzX2FuaXNvdHJvcHlcXG5mbG9hdCBEX0dHWF9hbmlzb3Ryb3BpYyhmbG9hdCBOZG90SCwgZmxvYXQgVGRvdEgsIGZsb2F0IEJkb3RILCBmbG9hdCBhdCwgZmxvYXQgYWIpXFxue1xcbiAgICBmbG9hdCBhMiA9IGF0ICogYWI7XFxuICAgIHZlYzMgZiA9IHZlYzMoYWIgKiBUZG90SCwgYXQgKiBCZG90SCwgYTIgKiBOZG90SCk7XFxuICAgIGZsb2F0IHcyID0gYTIgLyBkb3QoZiwgZik7XFxuICAgIHJldHVybiBhMiAqIHcyICogdzIgLyBNX1BJO1xcbn1cXG5cXG5mbG9hdCBWX0dHWF9hbmlzb3Ryb3BpYyhmbG9hdCBOZG90TCwgZmxvYXQgTmRvdFYsIGZsb2F0IEJkb3RWLCBmbG9hdCBUZG90ViwgZmxvYXQgVGRvdEwsIGZsb2F0IEJkb3RMLFxcbiAgICBmbG9hdCBhdCwgZmxvYXQgYWIpXFxue1xcbiAgICBmbG9hdCBHR1hWID0gTmRvdEwgKiBsZW5ndGgodmVjMyhhdCAqIFRkb3RWLCBhYiAqIEJkb3RWLCBOZG90VikpO1xcbiAgICBmbG9hdCBHR1hMID0gTmRvdFYgKiBsZW5ndGgodmVjMyhhdCAqIFRkb3RMLCBhYiAqIEJkb3RMLCBOZG90TCkpO1xcbiAgICBmbG9hdCBHR1ggPSBHR1hWICsgR0dYTDtcXG4gICAgaWYgKEdHWCA+IDAuMCkge1xcbiAgICAgIHJldHVybiBjbGFtcCgwLjUgLyBHR1gsIDAuMCwgMS4wKTtcXG4gICAgfVxcbiAgICByZXR1cm4gMS4wO1xcbn1cXG5cXG52ZWMzIEJSREZfc3BlY3VsYXJBbmlzb3Ryb3BpY0dHWChmbG9hdCBhbHBoYVJvdWdobmVzcyxcXG4gICAgZmxvYXQgVmRvdEgsIGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgTmRvdEgsIGZsb2F0IEJkb3RWLCBmbG9hdCBUZG90VixcXG4gICAgZmxvYXQgVGRvdEwsIGZsb2F0IEJkb3RMLCBmbG9hdCBUZG90SCwgZmxvYXQgQmRvdEgsIGZsb2F0IGFuaXNvdHJvcHkpXFxue1xcbiAgICBmbG9hdCBhdCA9IG1peChhbHBoYVJvdWdobmVzcywgMS4wLCBhbmlzb3Ryb3B5ICogYW5pc290cm9weSk7XFxuICAgIGZsb2F0IGFiID0gY2xhbXAoYWxwaGFSb3VnaG5lc3MsIDAuMDAxLCAxLjApO1xcblxcbiAgICBmbG9hdCBWID0gVl9HR1hfYW5pc290cm9waWMoTmRvdEwsIE5kb3RWLCBCZG90ViwgVGRvdFYsIFRkb3RMLCBCZG90TCwgYXQsIGFiKTtcXG4gICAgZmxvYXQgRCA9IERfR0dYX2FuaXNvdHJvcGljKE5kb3RILCBUZG90SCwgQmRvdEgsIGF0LCBhYik7XFxuXFxuICAgIHJldHVybiB2ZWMzKFYgKiBEKTtcXG59XFxuI2VuZGlmXFxuXFxuXFxuXFxuLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL1xcbi8vIGdsVEYgS0hSX21hdGVyaWFsc19zaGVlblxcbi8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy9cXG5cXG4jaWZkZWYgUk5fVVNFX1NIRUVOXFxuZmxvYXQgZF9DaGFybGllKGZsb2F0IHNoZWVuUGVyY2VwdHVhbFJvdWdobmVzcywgZmxvYXQgTm9IKSB7XFxuICAvLyBFc3RldmV6IGFuZCBLdWxsYSAyMDE3LCBcXFwiUHJvZHVjdGlvbiBGcmllbmRseSBNaWNyb2ZhY2V0IFNoZWVuIEJSREZcXFwiXFxuICBmbG9hdCBzaGVlblJvdWdobmVzcyA9IG1heChzaGVlblBlcmNlcHR1YWxSb3VnaG5lc3MsIDAuMDAwMDAxKTtcXG4gIGZsb2F0IGFscGhhRyA9IHNoZWVuUm91Z2huZXNzICogc2hlZW5Sb3VnaG5lc3M7XFxuICBmbG9hdCBpbnZBbHBoYSAgPSAxLjAgLyBhbHBoYUc7XFxuICBmbG9hdCBjb3MyaCA9IE5vSCAqIE5vSDtcXG4gIGZsb2F0IHNpbjJoID0gMS4wIC0gY29zMmg7XFxuICByZXR1cm4gKDIuMCArIGludkFscGhhKSAqIHBvdyhzaW4yaCwgaW52QWxwaGEgKiAwLjUpIC8gKDIuMCAqIE1fUEkpO1xcbn1cXG5cXG4vLyBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYvdHJlZS9tYWluL2V4dGVuc2lvbnMvMi4wL0tocm9ub3MvS0hSX21hdGVyaWFsc19zaGVlbiNzaGVlbi12aXNpYmlsaXR5XFxuZmxvYXQgc2hlZW5TaW1wbGVWaXNpYmlsaXR5KGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90Vikge1xcbiAgcmV0dXJuIDEuMCAvICg0LjAgKiAoTmRvdEwgKyBOZG90ViAtIE5kb3RMICogTmRvdFYpKTtcXG59XFxuXFxuLy8gaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGL3RyZWUvbWFpbi9leHRlbnNpb25zLzIuMC9LaHJvbm9zL0tIUl9tYXRlcmlhbHNfc2hlZW4jc2hlZW4tdmlzaWJpbGl0eVxcbmZsb2F0IGNoYXJsaWVMKGZsb2F0IHgsIGZsb2F0IGFscGhhRykge1xcbiAgZmxvYXQgb25lTWludXNBbHBoYVNxID0gKDEuMCAtIGFscGhhRykgKiAoMS4wIC0gYWxwaGFHKTtcXG4gIGZsb2F0IGEgPSBtaXgoMjEuNTQ3MywgMjUuMzI0NSwgb25lTWludXNBbHBoYVNxKTtcXG4gIGZsb2F0IGIgPSBtaXgoMy44Mjk4NywgMy4zMjQzNSwgb25lTWludXNBbHBoYVNxKTtcXG4gIGZsb2F0IGMgPSBtaXgoMC4xOTgyMywgMC4xNjgwMSwgb25lTWludXNBbHBoYVNxKTtcXG4gIGZsb2F0IGQgPSBtaXgoLTEuOTc3NjAsIC0xLjI3MzkzLCBvbmVNaW51c0FscGhhU3EpO1xcbiAgZmxvYXQgZSA9IG1peCgtNC4zMjA1NCwgLTQuODU5NjcsIG9uZU1pbnVzQWxwaGFTcSk7XFxuICByZXR1cm4gYSAvICgxLjAgKyBiICogcG93KHgsIGMpKSArIGQgKiB4ICsgZTtcXG59XFxuXFxuZmxvYXQgbGFtYmRhU2hlZW4oZmxvYXQgY29zVGhldGEsIGZsb2F0IGFscGhhRylcXG57XFxuICByZXR1cm4gYWJzKGNvc1RoZXRhKSA8IDAuNSA/IGV4cChjaGFybGllTChjb3NUaGV0YSwgYWxwaGFHKSkgOiBleHAoMi4wICogY2hhcmxpZUwoMC41LCBhbHBoYUcpIC0gY2hhcmxpZUwoMS4wIC0gY29zVGhldGEsIGFscGhhRykpO1xcbn1cXG5cXG5mbG9hdCBzaGVlbkNoYXJsaWVWaXNpYmlsaXR5KGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgc2hlZW5QZXJjZXB0dWFsUm91Z2huZXNzKSB7XFxuICBmbG9hdCBzaGVlblJvdWdobmVzcyA9IG1heChzaGVlblBlcmNlcHR1YWxSb3VnaG5lc3MsIDAuMDAwMDAxKTtcXG4gIGZsb2F0IGFscGhhRyA9IHNoZWVuUm91Z2huZXNzICogc2hlZW5Sb3VnaG5lc3M7XFxuICBmbG9hdCBzaGVlblZpc2liaWxpdHkgPSBjbGFtcCgxLjAgLyAoKDEuMCArIGxhbWJkYVNoZWVuKE5kb3RWLCBhbHBoYUcpICsgbGFtYmRhU2hlZW4oTmRvdEwsIGFscGhhRykpICogKDQuMCAqIE5kb3RWICogTmRvdEwpKSwgMC4wLCAxLjApO1xcbiAgcmV0dXJuIHNoZWVuVmlzaWJpbGl0eTtcXG59XFxuXFxudmVjMyBCUkRGX3NwZWN1bGFyU2hlZW4odmVjMyBzaGVlbkNvbG9yLCBmbG9hdCBzaGVlblBlcmNlcHR1YWxSb3VnaG5lc3MsIGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgTmRvdEgpIHtcXG4gIGZsb2F0IHNoZWVuRGlzdHJpYnV0aW9uID0gZF9DaGFybGllKHNoZWVuUGVyY2VwdHVhbFJvdWdobmVzcywgTmRvdEgpO1xcbiAgZmxvYXQgc2hlZW5WaXNpYmlsaXR5ID0gc2hlZW5DaGFybGllVmlzaWJpbGl0eShOZG90TCwgTmRvdFYsIHNoZWVuUGVyY2VwdHVhbFJvdWdobmVzcyk7XFxuICByZXR1cm4gc2hlZW5Db2xvciAqIHNoZWVuRGlzdHJpYnV0aW9uICogc2hlZW5WaXNpYmlsaXR5O1xcbn1cXG4jZW5kaWZcXG5cXG5cXG5cXG5cXG5cXG5cXG5cXG5cXG5cXG4vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vXFxuLy8gZ2xURiBLSFJfbWF0ZXJpYWxzX2lyaXJkZXNjZW5jZVxcbi8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy9cXG5cXG4jaWZkZWYgUk5fVVNFX0lSSURFU0NFTkNFXFxuLy8gWFlaIHRvIFJFQzcwOShzUkdCKSBjb252ZXJzaW9uIG1hdHJpeFxcbmNvbnN0IG1hdDMgWFlaX1RPX1JFQzcwOSA9IG1hdDMoXFxuICAgICAzLjI0MDQ1NDIsIC0wLjk2OTI2NjAsICAwLjA1NTY0MzQsXFxuICAgIC0xLjUzNzEzODUsICAxLjg3NjAxMDgsIC0wLjIwNDAyNTksXFxuICAgIC0wLjQ5ODUzMTQsICAwLjA0MTU1NjAsICAxLjA1NzIyNTJcXG4pO1xcblxcbnZlYzMgZnJlc25lbFNjaGxpY2tSb3VnaG5lc3NXaXRoSXJpZGVzY2VuY2UoXFxuICB2ZWMzIEYwLCBmbG9hdCBjb3NUaGV0YSwgZmxvYXQgcm91Z2huZXNzLFxcbiAgdmVjMyBpcmlkZXNjZW5jZUZyZXNuZWwsIGZsb2F0IGlyaWRlc2NlbmNlXFxuICApXFxue1xcbiAgdmVjMyBGciA9IG1heCh2ZWMzKDEuMCAtIHJvdWdobmVzcyksIEYwKSAtIEYwO1xcbiAgdmVjMyBrX1MgPSBtaXgoRjAgKyBGciAqIHBvdygxLjAgLSBjb3NUaGV0YSwgNS4wKSwgaXJpZGVzY2VuY2VGcmVzbmVsLCBpcmlkZXNjZW5jZSk7XFxuICByZXR1cm4ga19TO1xcbn1cXG5cXG4vLyBBc3N1bWUgYWlyIGludGVyZmFjZSBmb3IgdG9wXFxudmVjMyBGcmVzbmVsMFRvSW9yKHZlYzMgRjApIHtcXG4gICAgdmVjMyBzcXJ0RjAgPSBzcXJ0KEYwKTtcXG4gICAgcmV0dXJuICh2ZWMzKDEuMCkgKyBzcXJ0RjApIC8gKHZlYzMoMS4wKSAtIHNxcnRGMCk7XFxufVxcblxcbi8vIENvbnZlcnNpb24gZnJvbSBJT1IgdG8gRjBcXG4vLyBpb3IgaXMgYSB2YWx1ZSBiZXR3ZWVuIDEuMCBhbmQgMy4wLiAxLjAgaXMgYWlyIGludGVyZmFjZVxcbnZlYzMgSW9yVG9GcmVzbmVsMCh2ZWMzIHRyYW5zbWl0dGVkSW9yLCBmbG9hdCBpbmNpZGVudElvcikge1xcbiAgICByZXR1cm4gc3EoKHRyYW5zbWl0dGVkSW9yIC0gdmVjMyhpbmNpZGVudElvcikpIC8gKHRyYW5zbWl0dGVkSW9yICsgdmVjMyhpbmNpZGVudElvcikpKTtcXG59XFxuZmxvYXQgSW9yVG9GcmVzbmVsMChmbG9hdCB0cmFuc21pdHRlZElvciwgZmxvYXQgaW5jaWRlbnRJb3IpIHtcXG4gICAgcmV0dXJuIHNxKCh0cmFuc21pdHRlZElvciAtIGluY2lkZW50SW9yKSAvICh0cmFuc21pdHRlZElvciArIGluY2lkZW50SW9yKSk7XFxufVxcblxcbi8qKlxcbiAqIEZyb206IGh0dHBzOi8vZ2l0aHViLmNvbS9LaHJvbm9zR3JvdXAvZ2xURi90cmVlL21haW4vZXh0ZW5zaW9ucy8yLjAvS2hyb25vcy9LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlI2FuYWx5dGljLXNwZWN0cmFsLWludGVncmF0aW9uXFxuICovXFxudmVjMyBldmFsU2Vuc2l0aXZpdHkoZmxvYXQgT1BELCB2ZWMzIHNoaWZ0KSB7XFxuICAgIGZsb2F0IHBoYXNlID0gMi4wICogTV9QSSAqIE9QRCAqIDEuMGUtOTtcXG4gICAgdmVjMyB2YWwgPSB2ZWMzKDUuNDg1NmUtMTMsIDQuNDIwMWUtMTMsIDUuMjQ4MWUtMTMpO1xcbiAgICB2ZWMzIHBvcyA9IHZlYzMoMS42ODEwZSswNiwgMS43OTUzZSswNiwgMi4yMDg0ZSswNik7XFxuICAgIHZlYzMgdmFyID0gdmVjMyg0LjMyNzhlKzA5LCA5LjMwNDZlKzA5LCA2LjYxMjFlKzA5KTtcXG5cXG4gICAgdmVjMyB4eXogPSB2YWwgKiBzcXJ0KDIuMCAqIE1fUEkgKiB2YXIpICogY29zKHBvcyAqIHBoYXNlICsgc2hpZnQpICogZXhwKC0ocGhhc2UgKiBwaGFzZSkgKiB2YXIpO1xcbiAgICB4eXoueCArPSA5Ljc0NzBlLTE0ICogc3FydCgyLjAgKiBNX1BJICogNC41MjgyZSswOSkgKiBjb3MoMi4yMzk5ZSswNiAqIHBoYXNlICsgc2hpZnRbMF0pICogZXhwKC00LjUyODJlKzA5ICogKHBoYXNlICogcGhhc2UpKTtcXG4gICAgeHl6IC89IDEuMDY4NWUtNztcXG5cXG4gICAgdmVjMyByZ2IgPSBYWVpfVE9fUkVDNzA5ICogeHl6O1xcbiAgICByZXR1cm4gcmdiO1xcbn1cXG5cXG4vKipcXG4gKiBGcm9tOiBodHRwczovL2dpdGh1Yi5jb20vS2hyb25vc0dyb3VwL2dsVEYvdHJlZS9tYWluL2V4dGVuc2lvbnMvMi4wL0tocm9ub3MvS0hSX21hdGVyaWFsc19pcmlkZXNjZW5jZSNpcmlkZXNjZW5jZS1mcmVzbmVsXFxuICovXFxudmVjMyBjYWxjSXJpZGVzY2VuY2UoZmxvYXQgb3V0c2lkZUlvciwgZmxvYXQgZXRhMiwgZmxvYXQgY29zVGhldGExLCBmbG9hdCB0aGluRmlsbVRoaWNrbmVzcywgdmVjMyBiYXNlRjApIHtcXG5cXG5cXG4gIC8vIGlyaWRlc2NlbmNlSW9yIGlzIHRoZSBpbmRleCBvZiByZWZyYWN0aW9uIG9mIHRoZSB0aGluLWZpbG0gbGF5ZXJcXG4gIC8vIEZvcmNlIGlyaWRlc2NlbmNlSW9yIC0+IG91dHNpZGVJT1Igd2hlbiB0aGluRmlsbVRoaWNrbmVzcyAtPiAwLjBcXG4gIGZsb2F0IGlyaWRlc2NlbmNlSW9yID0gbWl4KG91dHNpZGVJb3IsIGV0YTIsIHNtb290aHN0ZXAoMC4wLCAwLjAzLCB0aGluRmlsbVRoaWNrbmVzcykpO1xcblxcbiAgLy8gVG8gY2FsY3VsYXRlIHRoZSByZWZsZWN0YW5jZXMgUjEyIGFuZCBSMjMgYXQgdGhlIHZpZXdpbmcgYW5nbGVzIChhbmdsZSBoaXR0aW5nIHRoZSB0aGluLWZpbG0gbGF5ZXIpXFxuICAvLyBhbmQgKGFuZ2xlIGFmdGVyIHJlZnJhY3Rpb24gaW4gdGhlIHRoaW4tZmlsbSkgU2NobGljayBGcmVzbmVsIGlzIGFnYWluIHVzZWQuXFxuICAvLyBUaGlzIGFwcHJveGltYXRpb24gYWxsb3dzIHRvIGVsaW1pbmF0ZSB0aGUgc3BsaXQgaW50byBTIGFuZCBQIHBvbGFyaXphdGlvbiBmb3IgdGhlIGV4YWN0IEZyZXNuZWwgZXF1YXRpb25zLlxcbiAgLy8gY2FuIGJlIGNhbGN1bGF0ZWQgdXNpbmcgU25lbGwncyBsYXcgKHdpdGggIGJlaW5nIG91dHNpZGVJb3IgYW5kIGJlaW5nIGlyaWRlc2NlbmNlSW9yKTpcXG4gIGZsb2F0IHNpblRoZXRhMlNxID0gc3Eob3V0c2lkZUlvciAvIGlyaWRlc2NlbmNlSW9yKSAqICgxLjAgLSBzcShjb3NUaGV0YTEpKTtcXG4gIGZsb2F0IGNvc1RoZXRhMlNxID0gMS4wIC0gc2luVGhldGEyU3E7XFxuXFxuICAvLyBIYW5kbGUgdG90YWwgaW50ZXJuYWwgcmVmbGVjdGlvblxcbiAgaWYgKGNvc1RoZXRhMlNxIDwgMC4wKSB7XFxuICAgICAgcmV0dXJuIHZlYzMoMS4wKTtcXG4gIH1cXG5cXG4gIGZsb2F0IGNvc1RoZXRhMiA9IHNxcnQoY29zVGhldGEyU3EpO1xcblxcbiAgLy8vIE1hdGVyaWFsIEludGVyZmFjZXNcXG4gIC8vIFRoZSBpcmlkZXNjZW5jZSBtb2RlbCBkZWZpbmVkIGJ5IEJlbGNvdXIvQmFybGEgbW9kZWxzIHR3byBtYXRlcmlhbCBpbnRlcmZhY2VzXFxuICAvLyAtIG9uZSBmcm9tIHRoZSBvdXRzaWRlIHRvIHRoZSB0aGluLWZpbG0gbGF5ZXJcXG4gIC8vIGFuZCBhbm90aGVyIG9uZSBmcm9tIHRoZSB0aGluLWZpbG0gdG8gdGhlIGJhc2UgbWF0ZXJpYWwuIFRoZXNlIHR3byBpbnRlcmZhY2VzIGFyZSBkZWZpbmVkIGFzIGZvbGxvd3M6XFxuXFxuICAvLyBGaXJzdCBpbnRlcmZhY2UgKGZyb20gdGhlIG91dHNpZGUgdG8gdGhlIHRoaW4tZmlsbSBsYXllcilcXG4gIGZsb2F0IFIwID0gSW9yVG9GcmVzbmVsMChpcmlkZXNjZW5jZUlvciwgb3V0c2lkZUlvcik7XFxuICBmbG9hdCBSMTIgPSBmcmVzbmVsU2NobGljayhSMCwgY29zVGhldGExKTtcXG4gIGZsb2F0IFIyMSA9IFIxMjtcXG4gIGZsb2F0IFQxMjEgPSAxLjAgLSBSMTI7XFxuXFxuICAvLyBTZWNvbmQgaW50ZXJmYWNlIChmcm9tIHRoZSB0aGluLWZpbG0gdG8gdGhlIGJhc2UgbWF0ZXJpYWwpXFxuICB2ZWMzIGJhc2VJb3IgPSBGcmVzbmVsMFRvSW9yKGJhc2VGMCArIDAuMDAwMSk7IC8vIGd1YXJkIGFnYWluc3QgMS4wXFxuICB2ZWMzIFIxID0gSW9yVG9GcmVzbmVsMChiYXNlSW9yLCBpcmlkZXNjZW5jZUlvcik7XFxuICB2ZWMzIFIyMyA9IGZyZXNuZWxTY2hsaWNrKFIxLCBjb3NUaGV0YTIpO1xcblxcbiAgLy8gcGhpMTIgYW5kIHBoaTIzIGRlZmluZSB0aGUgYmFzZSBwaGFzZXMgcGVyIGludGVyZmFjZSBhbmQgYXJlIGFwcHJveGltYXRlZCB3aXRoIDAuMFxcbiAgLy8gaWYgdGhlIElPUiBvZiB0aGUgaGl0IG1hdGVyaWFsIChpcmlkZXNjZW5jZUlvciBvciBiYXNlSW9yKSBpcyBoaWdoZXJcXG4gIC8vIHRoYW4gdGhlIElPUiBvZiB0aGUgcHJldmlvdXMgbWF0ZXJpYWwgKG91dHNpZGVJb3Igb3IgaXJpZGVzY2VuY2VJb3IpIGFuZCBcdTAzQzAgb3RoZXJ3aXNlLlxcbiAgLy8gQWxzbyBoZXJlLCBwb2xhcml6YXRpb24gaXMgaWdub3JlZC4gIGZsb2F0IHBoaTEyID0gMC4wO1xcblxcbiAgLy8gRmlyc3QgaW50ZXJmYWNlIChmcm9tIHRoZSBvdXRzaWRlIHRvIHRoZSB0aGluLWZpbG0gbGF5ZXIpXFxuICBmbG9hdCBwaGkxMiA9IDAuMDtcXG4gIGlmIChpcmlkZXNjZW5jZUlvciA8IG91dHNpZGVJb3IpIHBoaTEyID0gTV9QSTtcXG4gIGZsb2F0IHBoaTIxID0gTV9QSSAtIHBoaTEyO1xcblxcbiAgLy8gU2Vjb25kIGludGVyZmFjZSAoZnJvbSB0aGUgdGhpbi1maWxtIHRvIHRoZSBiYXNlIG1hdGVyaWFsKVxcbiAgdmVjMyBwaGkyMyA9IHZlYzMoMC4wKTtcXG4gIGlmIChiYXNlSW9yWzBdIDwgaXJpZGVzY2VuY2VJb3IpIHBoaTIzWzBdID0gTV9QSTtcXG4gIGlmIChiYXNlSW9yWzFdIDwgaXJpZGVzY2VuY2VJb3IpIHBoaTIzWzFdID0gTV9QSTtcXG4gIGlmIChiYXNlSW9yWzJdIDwgaXJpZGVzY2VuY2VJb3IpIHBoaTIzWzJdID0gTV9QSTtcXG5cXG4gIC8vIE9QRCAob3B0aWNhbCBwYXRoIGRpZmZlcmVuY2UpXFxuICBmbG9hdCBPUEQgPSAyLjAgKiBpcmlkZXNjZW5jZUlvciAqIHRoaW5GaWxtVGhpY2tuZXNzICogY29zVGhldGEyO1xcbiAgLy8gUGhhc2Ugc2hpZnRcXG4gIHZlYzMgcGhpID0gdmVjMyhwaGkyMSkgKyBwaGkyMztcXG5cXG4gIC8vIENvbXBvdW5kIHRlcm1zXFxuICB2ZWMzIFIxMjMgPSBjbGFtcChSMTIgKiBSMjMsIDFlLTUsIDAuOTk5OSk7XFxuICB2ZWMzIHIxMjMgPSBzcXJ0KFIxMjMpO1xcbiAgdmVjMyBScyA9IChUMTIxICogVDEyMSkgKiBSMjMgLyAodmVjMygxLjApIC0gUjEyMyk7XFxuXFxuICAvLyBSZWZsZWN0YW5jZSB0ZXJtIGZvciBtID0gMCAoREMgdGVybSBhbXBsaXR1ZGUpXFxuICB2ZWMzIEMwID0gUjEyICsgUnM7XFxuICB2ZWMzIEkgPSBDMDtcXG5cXG4gIC8vIFJlZmxlY3RhbmNlIHRlcm0gZm9yIG0gPiAwIChwYWlycyBvZiBkaXJhY3MpXFxuICB2ZWMzIENtID0gUnMgLSBUMTIxO1xcbiAgZm9yIChpbnQgbSA9IDE7IG0gPD0gMjsgKyttKVxcbiAge1xcbiAgICAgIENtICo9IHIxMjM7XFxuICAgICAgdmVjMyBTbSA9IDIuMCAqIGV2YWxTZW5zaXRpdml0eShmbG9hdChtKSAqIE9QRCwgZmxvYXQobSkgKiBwaGkpO1xcbiAgICAgIEkgKz0gQ20gKiBTbTtcXG4gIH1cXG5cXG4gIHZlYzMgRl9pcmlkZXNjZW5jZSA9IG1heChJLCB2ZWMzKDAuMCkpO1xcblxcbiAgcmV0dXJuIEZfaXJpZGVzY2VuY2U7XFxufVxcblxcbi8vaHR0cHM6Ly9naXRodWIuY29tL0tocm9ub3NHcm91cC9nbFRGL3RyZWUvbWFzdGVyL3NwZWNpZmljYXRpb24vMi4wI2Fja25vd2xlZGdtZW50cyBBcHBlbmRpeEJcXG52ZWMzIEJSREZfbGFtYmVydGlhbklyaWRlc2NlbmNlKHZlYzMgZjAsIHZlYzMgZjkwLCB2ZWMzIGlyaWRlc2NlbmNlRnJlc25lbCwgZmxvYXQgaXJpZGVzY2VuY2VGYWN0b3IsIHZlYzMgZGlmZnVzZUNvbG9yLCBmbG9hdCBzcGVjdWxhcldlaWdodCwgZmxvYXQgVmRvdEgpXFxue1xcbiAgICB2ZWMzIGlyaWRlc2NlbmNlRnJlc25lbE1heCA9IHZlYzMobWF4KG1heChpcmlkZXNjZW5jZUZyZXNuZWwuciwgaXJpZGVzY2VuY2VGcmVzbmVsLmcpLCBpcmlkZXNjZW5jZUZyZXNuZWwuYikpO1xcbiAgICB2ZWMzIHNjaGxpY2tGcmVzbmVsID0gU2NobGlja190b19GMChmMCwgZjkwLCBWZG90SCk7XFxuICAgIHZlYzMgRiA9IG1peChzY2hsaWNrRnJlc25lbCwgaXJpZGVzY2VuY2VGcmVzbmVsTWF4LCBpcmlkZXNjZW5jZUZhY3Rvcik7XFxuXFxuICAgIC8vIHNlZSBodHRwczovL3NlYmxhZ2FyZGUud29yZHByZXNzLmNvbS8yMDEyLzAxLzA4L3BpLW9yLW5vdC10by1waS1pbi1nYW1lLWxpZ2h0aW5nLWVxdWF0aW9uL1xcbiAgICByZXR1cm4gKDEuMCAtIHNwZWN1bGFyV2VpZ2h0ICogRikgKiAoZGlmZnVzZUNvbG9yIC8gTV9QSSk7XFxufVxcblxcbnZlYzMgQlJERl9zcGVjdWxhckdHWElyaWRlc2NlbmNlKHZlYzMgZjAsIHZlYzMgZjkwLCB2ZWMzIGlyaWRlc2NlbmNlRnJlc25lbCwgZmxvYXQgYWxwaGFSb3VnaG5lc3MsIGZsb2F0IGlyaWRlc2NlbmNlRmFjdG9yLCBmbG9hdCBzcGVjdWxhcldlaWdodCwgZmxvYXQgVmRvdEgsIGZsb2F0IE5kb3RMLCBmbG9hdCBOZG90ViwgZmxvYXQgTmRvdEgpXFxue1xcbiAgICB2ZWMzIEYgPSBtaXgoU2NobGlja190b19GMChmMCwgZjkwLCBWZG90SCksIGlyaWRlc2NlbmNlRnJlc25lbCwgaXJpZGVzY2VuY2VGYWN0b3IpO1xcbiAgICBmbG9hdCBWaXMgPSB2X0dHWENvcnJlbGF0ZWQoTmRvdEwsIE5kb3RWLCBhbHBoYVJvdWdobmVzcyk7XFxuICAgIGZsb2F0IEQgPSBkX0dHWChOZG90SCwgYWxwaGFSb3VnaG5lc3MpO1xcblxcbiAgICByZXR1cm4gc3BlY3VsYXJXZWlnaHQgKiBGICogVmlzICogRDtcXG59XFxuXFxudmVjMyByZ2JfbWl4KHZlYzMgYmFzZSwgdmVjMyBzcGVjdWxhcl9icmRmLCB2ZWMzIHJnYl9hbHBoYSlcXG57XFxuICAgIGZsb2F0IHJnYl9hbHBoYV9tYXggPSBtYXgocmdiX2FscGhhLnIsIG1heChyZ2JfYWxwaGEuZywgcmdiX2FscGhhLmIpKTtcXG4gICAgcmV0dXJuICgxLjAgLSByZ2JfYWxwaGFfbWF4KSAqIGJhc2UgKyByZ2JfYWxwaGEgKiBzcGVjdWxhcl9icmRmO1xcbn1cXG5cXG4jZW5kaWYgLy8gUk5fVVNFX0lSSURFU0NFTkNFXFxuXFxuXFxuc3RydWN0IE9jY2x1c2lvblByb3BzXFxue1xcbiAgdmVjNCBvY2NsdXNpb25UZXh0dXJlO1xcbiAgZmxvYXQgb2NjbHVzaW9uU3RyZW5ndGg7XFxufTtcXG5cXG5zdHJ1Y3QgRW1pc3NpdmVQcm9wc1xcbntcXG4gIHZlYzMgZW1pc3NpdmU7XFxuICBmbG9hdCBlbWlzc2l2ZVN0cmVuZ3RoO1xcbn07XFxuXFxuc3RydWN0IENsZWFyY29hdFByb3BzXFxue1xcbiAgZmxvYXQgY2xlYXJjb2F0O1xcbiAgZmxvYXQgY2xlYXJjb2F0Um91Z2huZXNzO1xcbiAgdmVjMyBjbGVhcmNvYXRGMDtcXG4gIHZlYzMgY2xlYXJjb2F0RjkwO1xcbiAgdmVjMyBjbGVhcmNvYXRGcmVzbmVsO1xcbiAgdmVjMyBjbGVhcmNvYXROb3JtYWxfaW5UYW5nZW50O1xcbiAgdmVjMyBjbGVhcmNvYXROb3JtYWxfaW5Xb3JsZDtcXG4gIGZsb2F0IFZkb3ROYztcXG59O1xcblxcbnN0cnVjdCBTaGVlblByb3BzXFxue1xcbiAgdmVjMyBzaGVlbkNvbG9yO1xcbiAgZmxvYXQgc2hlZW5Sb3VnaG5lc3M7XFxuICBmbG9hdCBhbGJlZG9TaGVlblNjYWxpbmdOZG90VjtcXG59O1xcblxcbnN0cnVjdCBJcmlkZXNjZW5jZVByb3BzXFxue1xcbiAgZmxvYXQgaXJpZGVzY2VuY2U7XFxuICBmbG9hdCBpcmlkZXNjZW5jZUlvcjtcXG4gIGZsb2F0IGlyaWRlc2NlbmNlVGhpY2tuZXNzO1xcbiAgdmVjMyBmcmVzbmVsRGllbGVjdHJpYztcXG4gIHZlYzMgZnJlc25lbE1ldGFsO1xcbn07XFxuXFxuc3RydWN0IEFuaXNvdHJvcHlQcm9wc1xcbntcXG4gIGZsb2F0IGFuaXNvdHJvcHk7XFxuICB2ZWMzIGFuaXNvdHJvcGljVDtcXG4gIHZlYzMgYW5pc290cm9waWNCO1xcbiAgZmxvYXQgQmRvdFY7XFxuICBmbG9hdCBUZG90VjtcXG4gIHZlYzIgZGlyZWN0aW9uO1xcbn07XFxuXFxuc3RydWN0IFZvbHVtZVByb3BzXFxue1xcbiAgZmxvYXQgdGhpY2tuZXNzO1xcbiAgdmVjMyBhdHRlbnVhdGlvbkNvbG9yO1xcbiAgZmxvYXQgYXR0ZW51YXRpb25EaXN0YW5jZTtcXG59O1xcblxcbnN0cnVjdCBEaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHNcXG57XFxuICBmbG9hdCBkaWZmdXNlVHJhbnNtaXNzaW9uO1xcbiAgdmVjMyBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3I7XFxuICBmbG9hdCBkaWZmdXNlVHJhbnNtaXNzaW9uVGhpY2tuZXNzO1xcbn07XFxuXFxuc3RydWN0IFNwZWN1bGFyUHJvcHNcXG57XFxuICBmbG9hdCBzcGVjdWxhcldlaWdodDtcXG4gIHZlYzMgc3BlY3VsYXJDb2xvcjtcXG59O1xcblxcbi8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy9cXG4vLyBsaWdodGluZyB3aXRoIGEgcHVuY3R1YWwgbGlnaHRcXG4vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vXFxudmVjMyBsaWdodGluZ1dpdGhQdW5jdHVhbExpZ2h0KFxcbiAgTGlnaHQgbGlnaHQsXFxuICB2ZWMzIG5vcm1hbF9pbldvcmxkLFxcbiAgdmVjMyB2aWV3RGlyZWN0aW9uLFxcbiAgZmxvYXQgTmRvdFYsXFxuICB2ZWMzIGJhc2VDb2xvcixcXG4gIGZsb2F0IGFscGhhUm91Z2huZXNzLFxcbiAgZmxvYXQgYWxwaGFSb3VnaG5lc3MyLFxcbiAgZmxvYXQgc3FydE5kb3RWVGVybSxcXG4gIHZlYzMgZGlmZnVzZUJyZGYsXFxuICBmbG9hdCBtZXRhbGxpYyxcXG4gIGZsb2F0IHNwZWN1bGFyV2VpZ2h0LFxcbiAgdmVjMyBkaWVsZWN0cmljRjAsXFxuICB2ZWMzIGRpZWxlY3RyaWNGOTAsXFxuICBmbG9hdCBpb3IsXFxuICBmbG9hdCB0cmFuc21pc3Npb24sXFxuICBWb2x1bWVQcm9wcyB2b2x1bWVQcm9wcyxcXG4gIENsZWFyY29hdFByb3BzIGNsZWFyY29hdFByb3BzLFxcbiAgQW5pc290cm9weVByb3BzIGFuaXNvdHJvcHlQcm9wcyxcXG4gIFNoZWVuUHJvcHMgc2hlZW5Qcm9wcyxcXG4gIElyaWRlc2NlbmNlUHJvcHMgaXJpZGVzY2VuY2VQcm9wcyxcXG4gIERpZmZ1c2VUcmFuc21pc3Npb25Qcm9wcyBkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHNcXG4gIClcXG57XFxuICAvLyBGcmVzbmVsXFxuICB2ZWMzIGhhbGZWZWN0b3IgPSBub3JtYWxpemUobGlnaHQuZGlyZWN0aW9uICsgdmlld0RpcmVjdGlvbik7XFxuICBmbG9hdCBWZG90SCA9IHNhdHVyYXRlKGRvdCh2aWV3RGlyZWN0aW9uLCBoYWxmVmVjdG9yKSk7XFxuICAvLyBCb3RoIFNjaGxpY2sgdGVybXMgc2hhcmUgdGhlIHNhbWUgcG9seW5vbWlhbCBpbiBWZG90SC5cXG4gIGZsb2F0IHNjaGxpY2tYID0gY2xhbXAoMS4wIC0gVmRvdEgsIDAuMCwgMS4wKTtcXG4gIGZsb2F0IHNjaGxpY2tYMiA9IHNjaGxpY2tYICogc2NobGlja1g7XFxuICBmbG9hdCBzY2hsaWNrWDUgPSBzY2hsaWNrWCAqIHNjaGxpY2tYMiAqIHNjaGxpY2tYMjtcXG4gIHZlYzMgZGllbGVjdHJpY0ZyZXNuZWwgPSBkaWVsZWN0cmljRjAgKyAoZGllbGVjdHJpY0Y5MCAtIGRpZWxlY3RyaWNGMCkgKiBzY2hsaWNrWDU7XFxuICB2ZWMzIG1ldGFsRnJlc25lbCA9IGJhc2VDb2xvciArICh2ZWMzKDEuMCkgLSBiYXNlQ29sb3IpICogc2NobGlja1g1O1xcblxcbiAgZmxvYXQgTmRvdEwgPSBzYXR1cmF0ZUVwc2lsb25Ub09uZShkb3Qobm9ybWFsX2luV29ybGQsIGxpZ2h0LmRpcmVjdGlvbikpO1xcblxcbiAgLy8gRGlmZnVzZVxcbiAgdmVjMyBkaWZmdXNlQ29udHJpYiA9IGRpZmZ1c2VCcmRmICogdmVjMyhOZG90TCkgKiBsaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5O1xcblxcbiNpZmRlZiBSTl9VU0VfRElGRlVTRV9UUkFOU01JU1NJT05cXG4gIGRpZmZ1c2VDb250cmliID0gZGlmZnVzZUNvbnRyaWIgKiAodmVjMygxLjApIC0gZGlmZnVzZVRyYW5zbWlzc2lvblByb3BzLmRpZmZ1c2VUcmFuc21pc3Npb24pO1xcbiAgaWYgKGRvdChub3JtYWxfaW5Xb3JsZCwgbGlnaHQuZGlyZWN0aW9uKSA8IDAuMCkge1xcbiAgICBmbG9hdCBkaWZmdXNlTmRvdEwgPSBzYXR1cmF0ZShkb3Qobm9ybWFsX2luV29ybGQsIC1saWdodC5kaXJlY3Rpb24pKTtcXG4gICAgdmVjMyBkaWZmdXNlQnRkZiA9IEJSREZfbGFtYmVydGlhbihkaWZmdXNlVHJhbnNtaXNzaW9uUHJvcHMuZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yKSAqIHZlYzMoZGlmZnVzZU5kb3RMKSAqIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHk7XFxuICAgIHZlYzMgbWlycm9yTCA9IG5vcm1hbGl6ZShsaWdodC5kaXJlY3Rpb24gKyAyLjAgKiBub3JtYWxfaW5Xb3JsZCAqIGRvdChub3JtYWxfaW5Xb3JsZCwgLWxpZ2h0LmRpcmVjdGlvbikpO1xcbiAgICBmbG9hdCBkaWZmdXNlVmRvdEggPSBzYXR1cmF0ZShkb3Qodmlld0RpcmVjdGlvbiwgbm9ybWFsaXplKG1pcnJvckwgKyB2aWV3RGlyZWN0aW9uKSkpO1xcbiAgICBkaWVsZWN0cmljRnJlc25lbCA9IGZyZXNuZWxTY2hsaWNrKGRpZWxlY3RyaWNGMCAqIHNwZWN1bGFyV2VpZ2h0LCBkaWVsZWN0cmljRjkwLCBhYnMoZGlmZnVzZVZkb3RIKSk7XFxuI2lmZGVmIFJOX1VTRV9WT0xVTUVcXG4gICAgZGlmZnVzZUJ0ZGYgPSB2b2x1bWVBdHRlbnVhdGlvbih2b2x1bWVQcm9wcy5hdHRlbnVhdGlvbkNvbG9yLCB2b2x1bWVQcm9wcy5hdHRlbnVhdGlvbkRpc3RhbmNlLCBkaWZmdXNlQnRkZiwgZGlmZnVzZVRyYW5zbWlzc2lvblByb3BzLmRpZmZ1c2VUcmFuc21pc3Npb25UaGlja25lc3MpO1xcbiNlbmRpZiAvLyBSTl9VU0VfVk9MVU1FXFxuICAgIGRpZmZ1c2VDb250cmliICs9IGRpZmZ1c2VCdGRmICogZGlmZnVzZVRyYW5zbWlzc2lvblByb3BzLmRpZmZ1c2VUcmFuc21pc3Npb247XFxuICB9XFxuI2VuZGlmIC8vIFJOX1VTRV9ESUZGVVNFX1RSQU5TTUlTU0lPTlxcblxcblxcbiNpZmRlZiBSTl9VU0VfVFJBTlNNSVNTSU9OXFxuICB2ZWMzIHRyYW5zbWl0dGlvblJheSA9IGdldFZvbHVtZVRyYW5zbWlzc2lvblJheShub3JtYWxfaW5Xb3JsZCwgdmlld0RpcmVjdGlvbiwgdm9sdW1lUHJvcHMudGhpY2tuZXNzLCBpb3IpO1xcbiAgbGlnaHQucG9pbnRUb0xpZ2h0IC09IHRyYW5zbWl0dGlvblJheTtcXG4gIGxpZ2h0LmRpcmVjdGlvbiA9IG5vcm1hbGl6ZShsaWdodC5wb2ludFRvTGlnaHQpO1xcbiAgdmVjMyB0cmFuc21pdHRlZENvbnRyaWIgPSBjYWxjdWxhdGVSYWRpYW5jZVRyYW5zbWlzc2lvbihub3JtYWxfaW5Xb3JsZCwgdmlld0RpcmVjdGlvbiwgbGlnaHQuZGlyZWN0aW9uLCBhbHBoYVJvdWdobmVzcywgYmFzZUNvbG9yLCBpb3IpICogbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eTtcXG5cXG4jaWZkZWYgUk5fVVNFX1ZPTFVNRVxcbiAgdHJhbnNtaXR0ZWRDb250cmliID0gdm9sdW1lQXR0ZW51YXRpb24odm9sdW1lUHJvcHMuYXR0ZW51YXRpb25Db2xvciwgdm9sdW1lUHJvcHMuYXR0ZW51YXRpb25EaXN0YW5jZSwgdHJhbnNtaXR0ZWRDb250cmliLCBsZW5ndGgodHJhbnNtaXR0aW9uUmF5KSk7XFxuI2VuZGlmIC8vIFJOX1VTRV9WT0xVTUVcXG5cXG4gIGRpZmZ1c2VDb250cmliID0gbWl4KGRpZmZ1c2VDb250cmliLCB2ZWMzKHRyYW5zbWl0dGVkQ29udHJpYiksIHRyYW5zbWlzc2lvbik7XFxuI2VuZGlmIC8vIFJOX1VTRV9UUkFOU01JU1NJT05cXG5cXG4gIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHkgPSBnZXRMaWdodEF0dGVudWF0ZWQobGlnaHQpO1xcbiAgLy8gU3BlY3VsYXJcXG4gIGZsb2F0IE5kb3RIID0gc2F0dXJhdGUoZG90KG5vcm1hbF9pbldvcmxkLCBoYWxmVmVjdG9yKSk7XFxuXFxuI2lmZGVmIFJOX1VTRV9BTklTT1RST1BZXFxuICBmbG9hdCBUZG90TCA9IGRvdChhbmlzb3Ryb3B5UHJvcHMuYW5pc290cm9waWNULCBsaWdodC5kaXJlY3Rpb24pO1xcbiAgZmxvYXQgQmRvdEwgPSBkb3QoYW5pc290cm9weVByb3BzLmFuaXNvdHJvcGljQiwgbGlnaHQuZGlyZWN0aW9uKTtcXG4gIGZsb2F0IFRkb3RIID0gZG90KGFuaXNvdHJvcHlQcm9wcy5hbmlzb3Ryb3BpY1QsIGhhbGZWZWN0b3IpO1xcbiAgZmxvYXQgQmRvdEggPSBkb3QoYW5pc290cm9weVByb3BzLmFuaXNvdHJvcGljQiwgaGFsZlZlY3Rvcik7XFxuICB2ZWMzIHNwZWN1bGFyTWV0YWxDb250cmliID0gQlJERl9zcGVjdWxhckFuaXNvdHJvcGljR0dYKGFscGhhUm91Z2huZXNzLCBWZG90SCwgTmRvdEwsIE5kb3RWLCBOZG90SCwgYW5pc290cm9weVByb3BzLkJkb3RWLCBhbmlzb3Ryb3B5UHJvcHMuVGRvdFYsIFRkb3RMLCBCZG90TCwgVGRvdEgsIEJkb3RILCBhbmlzb3Ryb3B5UHJvcHMuYW5pc290cm9weSkgKiB2ZWMzKE5kb3RMKSAqIGxpZ2h0LmF0dGVudWF0ZWRJbnRlbnNpdHk7XFxuICB2ZWMzIHNwZWN1bGFyRGllbGVjdHJpY0NvbnRyaWIgPSBzcGVjdWxhck1ldGFsQ29udHJpYjtcXG4jZWxzZVxcbiAgdmVjMyBzcGVjdWxhck1ldGFsQ29udHJpYiA9IEJSREZfc3BlY3VsYXJHR1hXaXRoVGVybXMoTmRvdEgsIE5kb3RMLCBOZG90ViwgYWxwaGFSb3VnaG5lc3MyLCBzcXJ0TmRvdFZUZXJtKSAqIHZlYzMoTmRvdEwpICogbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eTtcXG4gIHZlYzMgc3BlY3VsYXJEaWVsZWN0cmljQ29udHJpYiA9IHNwZWN1bGFyTWV0YWxDb250cmliO1xcbiNlbmRpZiAvLyBSTl9VU0VfQU5JU09UUk9QWVxcblxcbiAgLy8gQmFzZSBMYXllclxcbiAgdmVjMyBtZXRhbCA9IHNwZWN1bGFyTWV0YWxDb250cmliICogbWV0YWxGcmVzbmVsO1xcbiAgdmVjMyBkaWVsZWN0cmljID0gbWl4KGRpZmZ1c2VDb250cmliLCBzcGVjdWxhckRpZWxlY3RyaWNDb250cmliLCBkaWVsZWN0cmljRnJlc25lbCk7XFxuXFxuI2lmZGVmIFJOX1VTRV9JUklERVNDRU5DRVxcbiAgbWV0YWwgPSBtaXgobWV0YWwsIHNwZWN1bGFyTWV0YWxDb250cmliICogaXJpZGVzY2VuY2VQcm9wcy5mcmVzbmVsTWV0YWwsIGlyaWRlc2NlbmNlUHJvcHMuaXJpZGVzY2VuY2UpO1xcbiAgZGllbGVjdHJpYyA9IG1peChkaWVsZWN0cmljLCByZ2JfbWl4KGRpZmZ1c2VDb250cmliLCBzcGVjdWxhckRpZWxlY3RyaWNDb250cmliLCBpcmlkZXNjZW5jZVByb3BzLmZyZXNuZWxEaWVsZWN0cmljKSwgaXJpZGVzY2VuY2VQcm9wcy5pcmlkZXNjZW5jZSk7XFxuI2VuZGlmIC8vIFJOX1VTRV9JUklERVNDRU5DRVxcblxcbiNpZmRlZiBSTl9VU0VfQ0xFQVJDT0FUXFxuICAvLyBDbGVhciBDb2F0IExheWVyXFxuICBmbG9hdCBOZG90SGMgPSBzYXR1cmF0ZShkb3QoY2xlYXJjb2F0UHJvcHMuY2xlYXJjb2F0Tm9ybWFsX2luV29ybGQsIGhhbGZWZWN0b3IpKTtcXG4gIGZsb2F0IExkb3ROYyA9IHNhdHVyYXRlKGRvdChsaWdodC5kaXJlY3Rpb24sIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdE5vcm1hbF9pbldvcmxkKSk7XFxuICB2ZWMzIGNsZWFyY29hdENvbnRyaWIgPSBCUkRGX3NwZWN1bGFyR0dYKE5kb3RIYywgTGRvdE5jLCBjbGVhcmNvYXRQcm9wcy5WZG90TmMsIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdFJvdWdobmVzcyAqIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdFJvdWdobmVzcykgKiB2ZWMzKExkb3ROYykgKiBsaWdodC5hdHRlbnVhdGVkSW50ZW5zaXR5O1xcbiNlbHNlXFxuICB2ZWMzIGNsZWFyY29hdENvbnRyaWIgPSB2ZWMzKDAuMCk7XFxuI2VuZGlmIC8vIFJOX1VTRV9DTEVBUkNPQVRcXG5cXG4jaWZkZWYgUk5fVVNFX1NIRUVOXFxuICAvLyBTaGVlblxcbiAgdmVjMyBzaGVlbkNvbnRyaWIgPSBCUkRGX3NwZWN1bGFyU2hlZW4oc2hlZW5Qcm9wcy5zaGVlbkNvbG9yLCBzaGVlblByb3BzLnNoZWVuUm91Z2huZXNzLCBOZG90TCwgTmRvdFYsIE5kb3RIKSAqIE5kb3RMICogbGlnaHQuYXR0ZW51YXRlZEludGVuc2l0eTtcXG4gIC8vIFRoaXMgcnVucyBpbiB0aGUgbGlnaHQgbG9vcCwgd2hvc2UgdHJpcCBjb3VudCBpcyBub3QgdW5pZm9ybSB3aXRoIENsdXN0ZXJlZCBGb3J3YXJkIHJlbmRlcmluZyxcXG4gIC8vIHNvIHRoZSBMVVQgKHdoaWNoIGhhcyBubyBtaXBtYXBzKSBpcyBzYW1wbGVkIHdpdGggYW4gZXhwbGljaXQgbGV2ZWwuXFxuICBmbG9hdCBhbGJlZG9TaGVlblNjYWxpbmcgPSBtaW4oXFxuICAgIHNoZWVuUHJvcHMuYWxiZWRvU2hlZW5TY2FsaW5nTmRvdFYsXFxuICAgIDEuMCAtIG1heDMoc2hlZW5Qcm9wcy5zaGVlbkNvbG9yKSAqIHRleHR1cmVMb2QodV9zaGVlbkx1dFRleHR1cmUsIHZlYzIoTmRvdEwsIHNoZWVuUHJvcHMuc2hlZW5Sb3VnaG5lc3MpLCAwLjApLnIpO1xcbiNlbHNlXFxuICB2ZWMzIHNoZWVuQ29udHJpYiA9IHZlYzMoMC4wKTtcXG4gIGZsb2F0IGFsYmVkb1NoZWVuU2NhbGluZyA9IDEuMDtcXG4jZW5kaWYgLy8gUk5fVVNFX1NIRUVOXFxuXFxuICB2ZWMzIGNvbG9yID0gbWl4KGRpZWxlY3RyaWMsIG1ldGFsLCBtZXRhbGxpYyk7XFxuICBjb2xvciA9IHNoZWVuQ29udHJpYiArIGNvbG9yICogYWxiZWRvU2hlZW5TY2FsaW5nO1xcbiAgY29sb3IgPSBtaXgoY29sb3IsIGNsZWFyY29hdENvbnRyaWIsIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdCAqIGNsZWFyY29hdFByb3BzLmNsZWFyY29hdEZyZXNuZWwpO1xcblxcbiAgcmV0dXJuIGNvbG9yO1xcbn1cXG5cXG4jZW5kaWYgLy8gUk5fVVNFX1BCUlxcblwiLFwic2hhZGVyU3RhZ2VcIjpcImZyYWdtZW50XCIsXCJpc0ZyYWdtZW50U2hhZGVyXCI6dHJ1ZX0iXSwKICAibWFwcGluZ3MiOiAiO0FBQUMsV0FBTztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQTZnNUIsa0JBQWM7QUFBVyx1QkFBbUI7QUFBams1Qiw4QkFBQyxNQUFvaDVCLGFBQXlCLGlCQUF1QjsiLAogICJuYW1lcyI6IFtdCn0K
