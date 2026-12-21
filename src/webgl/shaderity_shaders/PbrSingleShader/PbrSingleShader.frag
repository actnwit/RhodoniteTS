

/* shaderity: @{glslPrecision} */

/* shaderity: @{definitions} */

/* shaderity: @{vertexIn} */

/* shaderity: @{prerequisites} */

// The material parameters are declared by the PbrUber material type (helpers/materials/PbrUberMaterialType.ts).

/* shaderity: @{renderTargetBegin} */

/* shaderity: @{getters} */

/* shaderity: @{matricesGetters} */

/* shaderity: @{opticalDefinition} */

/* shaderity: @{shadowDefinition} */

/* shaderity: @{pbrDefinition} */
/* shaderity: @{iblDefinition} */

vec2 getTexcoord(int texcoordIndex) {
  vec2 texcoord;
  if(texcoordIndex == 2){
    texcoord = v_texcoord_2;
  } else if(texcoordIndex == 1){
    texcoord = v_texcoord_1;
  }else{
    texcoord = v_texcoord_0;
  }
  return texcoord;
}

#pragma shaderity: require(../nodes/PbrShader.glsl)

void main ()
{

/* shaderity: @{mainPrerequisites} */

  // View direction
  vec3 viewPosition = get_viewPosition(cameraSID);
  vec3 viewVector = viewPosition - v_position_inWorld.xyz;
  vec3 viewDirection = normalize(viewVector);

  // BaseColor
  vec4 baseColor = vec4(1.0, 1.0, 1.0, 1.0);
  vec4 baseColorFactor = get_baseColorFactor(materialSID, 0u);
  if (v_color != baseColor && baseColorFactor != baseColor) {
    baseColor = v_color * baseColorFactor;
  } else if (v_color == baseColor) {
    baseColor = baseColorFactor;
  } else if (baseColorFactor == baseColor) {
    baseColor = v_color;
  } else {
    baseColor = vec4(1.0, 1.0, 1.0, 1.0);
  }
  vec2 baseColorTextureTransformScale = get_baseColorTextureTransformScale(materialSID, 0u);
  vec2 baseColorTextureTransformOffset = get_baseColorTextureTransformOffset(materialSID, 0u);
  float baseColorTextureTransformRotation = get_baseColorTextureTransformRotation(materialSID, 0u);
  int baseColorTexcoordIndex = get_baseColorTexcoordIndex(materialSID, 0u);
  vec2 baseColorTexcoord = getTexcoord(baseColorTexcoordIndex);
  vec2 baseColorTexUv = uvTransform(baseColorTextureTransformScale, baseColorTextureTransformOffset, baseColorTextureTransformRotation, baseColorTexcoord);
  vec4 textureColor = texture(u_baseColorTexture, baseColorTexUv);
  baseColor.rgb *= srgbTexelToLinear(textureColor.rgb, get_baseColorTextureIsSrgbFormat(materialSID, 0u));
  baseColor.a *= textureColor.a;

  float alpha = baseColor.a;
/* shaderity: @{alphaProcess} */
  baseColor.a = alpha;

  // Normal
  vec3 normal_inWorld = normalize(v_normal_inWorld);
  vec3 geomNormal_inWorld = normal_inWorld;
  vec2 normalTextureTransformScale = get_normalTextureTransformScale(materialSID, 0u);
  vec2 normalTextureTransformOffset = get_normalTextureTransformOffset(materialSID, 0u);
  float normalTextureTransformRotation = get_normalTextureTransformRotation(materialSID, 0u);
  int normalTexcoordIndex = get_normalTexcoordIndex(materialSID, 0u);
  vec2 normalTexcoord = getTexcoord(normalTexcoordIndex);
  vec2 normalTexUv = uvTransform(normalTextureTransformScale, normalTextureTransformOffset, normalTextureTransformRotation, normalTexcoord);
  mat3 TBN = getTBN(normal_inWorld, v_tangent_inWorld, v_bitangent_inWorld, viewVector, normalTexUv);
  #ifdef RN_USE_NORMAL_TEXTURE
    vec3 normalTexValue = texture(u_normalTexture, normalTexUv).xyz;
    if(normalTexValue.b >= 128.0 / 255.0) {
      // normal texture is existence
      vec3 normalTex = normalTexValue * 2.0 - 1.0;
      float normalScale = get_normalScale(materialSID, 0u);
      vec3 scaledNormal = normalize(normalTex * vec3(normalScale, normalScale, 1.0));
      normal_inWorld = normalize(TBN * scaledNormal);
    }
  #endif

#ifdef RN_IS_LIGHTING
  // Metallic & Roughness
  vec2 metallicRoughnessTextureTransformScale = get_metallicRoughnessTextureTransformScale(materialSID, 0u);
  vec2 metallicRoughnessTextureTransformOffset = get_metallicRoughnessTextureTransformOffset(materialSID, 0u);
  float metallicRoughnessTextureTransformRotation = get_metallicRoughnessTextureTransformRotation(materialSID, 0u);
  int metallicRoughnessTexcoordIndex = get_metallicRoughnessTexcoordIndex(materialSID, 0u);
  vec2 metallicRoughnessTexcoord = getTexcoord(metallicRoughnessTexcoordIndex);
  vec2 metallicRoughnessTexUv = uvTransform(metallicRoughnessTextureTransformScale, metallicRoughnessTextureTransformOffset, metallicRoughnessTextureTransformRotation, metallicRoughnessTexcoord);
  vec4 ormTexel = texture(u_metallicRoughnessTexture, metallicRoughnessTexUv);
  float perceptualRoughness = ormTexel.g * get_roughnessFactor(materialSID, 0u);
  float metallic = ormTexel.b * get_metallicFactor(materialSID, 0u);
  metallic = clamp(metallic, 0.0, 1.0);
  perceptualRoughness = clamp(perceptualRoughness, c_MinRoughness, 1.0);

  // NdotV
  float NdotV = saturate(dot(normal_inWorld, viewDirection));

  AnisotropyProps anisotropyProps;
  #ifdef RN_USE_ANISOTROPY
    float anisotropy = get_anisotropyStrength(materialSID, 0u);
    vec2 anisotropyRotation = get_anisotropyRotation(materialSID, 0u);
    vec2 direction = anisotropyRotation;
    #ifdef RN_USE_ANISOTROPY_TEXTURE
    vec2 anisotropyTextureTransformScale = get_anisotropyTextureTransformScale(materialSID, 0u);
    vec2 anisotropyTextureTransformOffset = get_anisotropyTextureTransformOffset(materialSID, 0u);
    float anisotropyTextureTransformRotation = get_anisotropyTextureTransformRotation(materialSID, 0u);
    int anisotropyTexcoordIndex = get_anisotropyTexcoordIndex(materialSID, 0u);
    vec2 anisotropyTexcoord = getTexcoord(anisotropyTexcoordIndex);
    vec2 anisotropyTexUv = uvTransform(anisotropyTextureTransformScale, anisotropyTextureTransformOffset, anisotropyTextureTransformRotation, anisotropyTexcoord);
    vec3 anisotropyTex = texture(u_anisotropyTexture, anisotropyTexUv).rgb;
    #else
    vec3 anisotropyTex = vec3(1.0, 0.5, 1.0);
    #endif // RN_USE_ANISOTROPY_TEXTURE
    direction = anisotropyTex.rg * 2.0 - vec2(1.0);
    direction = mat2(anisotropyRotation.x, anisotropyRotation.y, -anisotropyRotation.y, anisotropyRotation.x) * normalize(direction);
    anisotropy *= anisotropyTex.b;
    anisotropyProps.anisotropy = anisotropy;
    anisotropyProps.direction = direction;
  #else
    anisotropyProps.anisotropy = 0.0;
    anisotropyProps.direction = vec2(0.0, 0.0);
  #endif

  float ior = get_ior(materialSID, 0u);

    // Transmission
  #ifdef RN_USE_TRANSMISSION
    float transmissionFactor = get_transmissionFactor(materialSID, 0u);
    #ifdef RN_USE_TRANSMISSION_TEXTURE
    vec2 transmissionTextureTransformScale = get_transmissionTextureTransformScale(materialSID, 0u);
    vec2 transmissionTextureTransformOffset = get_transmissionTextureTransformOffset(materialSID, 0u);
    float transmissionTextureTransformRotation = get_transmissionTextureTransformRotation(materialSID, 0u);
    int transmissionTexcoordIndex = get_transmissionTexcoordIndex(materialSID, 0u);
    vec2 transmissionTexcoord = getTexcoord(transmissionTexcoordIndex);
    vec2 transmissionTexUv = uvTransform(transmissionTextureTransformScale, transmissionTextureTransformOffset, transmissionTextureTransformRotation, transmissionTexcoord);
    float transmissionTexture = texture(u_transmissionTexture, transmissionTexUv).r;
    #else
    float transmissionTexture = 1.0;
    #endif // RN_USE_TRANSMISSION_TEXTURE
    float transmission = transmissionFactor * transmissionTexture;
    // alpha *= transmission;
  #else
    float transmission = 0.0;
  #endif // RN_USE_TRANSMISSION

  SpecularProps specularProps;
  #ifdef RN_USE_SPECULAR
    #ifdef RN_USE_SPECULAR_TEXTURE
    vec2 specularTextureTransformScale = get_specularTextureTransformScale(materialSID, 0u);
    vec2 specularTextureTransformOffset = get_specularTextureTransformOffset(materialSID, 0u);
    float specularTextureTransformRotation = get_specularTextureTransformRotation(materialSID, 0u);
    int specularTexcoordIndex = get_specularTexcoordIndex(materialSID, 0u);
    vec2 specularTexcoord = getTexcoord(specularTexcoordIndex);
    vec2 specularTexUv = uvTransform(specularTextureTransformScale, specularTextureTransformOffset, specularTextureTransformRotation, specularTexcoord);
    float specularTexture = texture(u_specularTexture, specularTexUv).a;
    #else
    float specularTexture = 1.0;
    #endif // RN_USE_SPECULAR_TEXTURE
    float specularWeight = get_specularFactor(materialSID, 0u) * specularTexture;
    #ifdef RN_USE_SPECULAR_COLOR_TEXTURE
    vec2 specularColorTextureTransformScale = get_specularColorTextureTransformScale(materialSID, 0u);
    vec2 specularColorTextureTransformOffset = get_specularColorTextureTransformOffset(materialSID, 0u);
    float specularColorTextureTransformRotation = get_specularColorTextureTransformRotation(materialSID, 0u);
    int specularColorTexcoordIndex = get_specularColorTexcoordIndex(materialSID, 0u);
    vec2 specularColorTexcoord = getTexcoord(specularColorTexcoordIndex);
    vec2 specularColorTexUv = uvTransform(specularColorTextureTransformScale, specularColorTextureTransformOffset, specularColorTextureTransformRotation, specularColorTexcoord);
    vec3 specularColorTexture = srgbTexelToLinear(texture(u_specularColorTexture, specularColorTexUv).rgb, get_specularColorTextureIsSrgbFormat(materialSID, 0u));
    #else
    vec3 specularColorTexture = vec3(1.0);
    #endif // RN_USE_SPECULAR_COLOR_TEXTURE
    vec3 specularColor = get_specularColorFactor(materialSID, 0u) * specularColorTexture;
    specularProps.specularWeight = specularWeight;
    specularProps.specularColor = specularColor;
  #else
    specularProps.specularWeight = 1.0;
    specularProps.specularColor = vec3(1.0, 1.0, 1.0);
  #endif // RN_USE_SPECULAR

  // F0, F90
  float outsideIor = 1.0;
  vec3 dielectricF0 = vec3(sq((ior - outsideIor) / (ior + outsideIor)));
  dielectricF0 = min(dielectricF0 * specularProps.specularColor, vec3(1.0));
  vec3 dielectricF90 = vec3(specularProps.specularWeight);

  // Iridescence
  IridescenceProps iridescenceProps;
  #ifdef RN_USE_IRIDESCENCE
    float iridescenceFactor = get_iridescenceFactor(materialSID, 0u);
    #ifdef RN_USE_IRIDESCENCE_TEXTURE
    vec2 iridescenceTextureTransformScale = get_iridescenceTextureTransformScale(materialSID, 0u);
    vec2 iridescenceTextureTransformOffset = get_iridescenceTextureTransformOffset(materialSID, 0u);
    float iridescenceTextureTransformRotation = get_iridescenceTextureTransformRotation(materialSID, 0u);
    int iridescenceTexcoordIndex = get_iridescenceTexcoordIndex(materialSID, 0u);
    vec2 iridescenceTexcoord = getTexcoord(iridescenceTexcoordIndex);
    vec2 iridescenceTexUv = uvTransform(iridescenceTextureTransformScale, iridescenceTextureTransformOffset, iridescenceTextureTransformRotation, iridescenceTexcoord);
    float iridescenceTexture = texture(u_iridescenceTexture, iridescenceTexUv).r;
    #else
    float iridescenceTexture = 1.0;
    #endif // RN_USE_IRIDESCENCE_TEXTURE
    float iridescence = iridescenceFactor * iridescenceTexture;
    iridescenceProps.iridescence = iridescence;

    #ifdef RN_USE_IRIDESCENCE_THICKNESS_TEXTURE
    vec2 iridescenceThicknessTextureTransformScale = get_iridescenceThicknessTextureTransformScale(materialSID, 0u);
    vec2 iridescenceThicknessTextureTransformOffset = get_iridescenceThicknessTextureTransformOffset(materialSID, 0u);
    float iridescenceThicknessTextureTransformRotation = get_iridescenceThicknessTextureTransformRotation(materialSID, 0u);
    int iridescenceThicknessTexcoordIndex = get_iridescenceThicknessTexcoordIndex(materialSID, 0u);
    vec2 iridescenceThicknessTexcoord = getTexcoord(iridescenceThicknessTexcoordIndex);
    vec2 iridescenceThicknessTexUv = uvTransform(iridescenceThicknessTextureTransformScale, iridescenceThicknessTextureTransformOffset, iridescenceThicknessTextureTransformRotation, iridescenceThicknessTexcoord);
    float thicknessRatio = texture(u_iridescenceThicknessTexture, iridescenceThicknessTexUv).g;
    #else
    float thicknessRatio = 1.0;
    #endif // RN_USE_IRIDESCENCE_THICKNESS_TEXTURE
    float iridescenceThicknessMinimum = get_iridescenceThicknessMinimum(materialSID, 0u);
    float iridescenceThicknessMaximum = get_iridescenceThicknessMaximum(materialSID, 0u);
    float iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, thicknessRatio);

    float iridescenceIor = get_iridescenceIor(materialSID, 0u);
    iridescenceProps.iridescenceIor = iridescenceIor;
    iridescenceProps.iridescenceThickness = iridescenceThickness;
    if (iridescenceThickness == 0.0) {
      iridescenceProps.iridescence = 0.0;
    }
  #else
    iridescenceProps.iridescence = 0.0;
    iridescenceProps.iridescenceIor = 0.0;
    iridescenceProps.iridescenceThickness = 0.0;
  #endif // RN_USE_IRIDESCENCE

  ClearcoatProps clearcoatProps;
  #ifdef RN_USE_CLEARCOAT
    // Clearcoat
    float clearcoatFactor = get_clearcoatFactor(materialSID, 0u);
    #ifdef RN_USE_CLEARCOAT_TEXTURE
    vec2 clearcoatTextureTransformScale = get_clearcoatTextureTransformScale(materialSID, 0u);
    vec2 clearcoatTextureTransformOffset = get_clearcoatTextureTransformOffset(materialSID, 0u);
    float clearcoatTextureTransformRotation = get_clearcoatTextureTransformRotation(materialSID, 0u);
    int clearcoatTexcoordIndex = get_clearcoatTexcoordIndex(materialSID, 0u);
    vec2 clearcoatTexcoord = getTexcoord(clearcoatTexcoordIndex);
    vec2 clearcoatTexUv = uvTransform(clearcoatTextureTransformScale, clearcoatTextureTransformOffset, clearcoatTextureTransformRotation, clearcoatTexcoord);
    float clearcoatTexture = texture(u_clearcoatTexture, clearcoatTexUv).r;
    #else
    float clearcoatTexture = 1.0;
    #endif // RN_USE_CLEARCOAT_TEXTURE
    clearcoatProps.clearcoat = clearcoatFactor * clearcoatTexture;

    float clearcoatRoughnessFactor = get_clearcoatRoughnessFactor(materialSID, 0u);
    #ifdef RN_USE_CLEARCOAT_ROUGHNESS_TEXTURE
    int clearcoatRoughnessTexcoordIndex = get_clearcoatRoughnessTexcoordIndex(materialSID, 0u);
    vec2 clearcoatRoughnessTexcoord = getTexcoord(clearcoatRoughnessTexcoordIndex);
    vec2 clearcoatRoughnessTextureTransformScale = get_clearcoatRoughnessTextureTransformScale(materialSID, 0u);
    vec2 clearcoatRoughnessTextureTransformOffset = get_clearcoatRoughnessTextureTransformOffset(materialSID, 0u);
    float clearcoatRoughnessTextureTransformRotation = get_clearcoatRoughnessTextureTransformRotation(materialSID, 0u);
    vec2 clearcoatRoughnessTexUv = uvTransform(clearcoatRoughnessTextureTransformScale, clearcoatRoughnessTextureTransformOffset, clearcoatRoughnessTextureTransformRotation, clearcoatRoughnessTexcoord);
    float textureRoughnessTexture = texture(u_clearcoatRoughnessTexture, clearcoatRoughnessTexUv).g;
    #else
    float textureRoughnessTexture = 1.0;
    #endif // RN_USE_CLEARCOAT_ROUGHNESS_TEXTURE
    clearcoatProps.clearcoatRoughness = clearcoatRoughnessFactor * textureRoughnessTexture;

    #ifdef RN_USE_CLEARCOAT_NORMAL_TEXTURE
    int clearcoatNormalTexcoordIndex = get_clearcoatNormalTexcoordIndex(materialSID, 0u);
    vec2 clearcoatNormalTexcoord = getTexcoord(clearcoatNormalTexcoordIndex);
    vec2 clearcoatNormalTextureTransformScale = get_clearcoatNormalTextureTransformScale(materialSID, 0u);
    vec2 clearcoatNormalTextureTransformOffset = get_clearcoatNormalTextureTransformOffset(materialSID, 0u);
    float clearcoatNormalTextureTransformRotation = get_clearcoatNormalTextureTransformRotation(materialSID, 0u);
    vec2 clearcoatNormalTexUv = uvTransform(clearcoatNormalTextureTransformScale, clearcoatNormalTextureTransformOffset, clearcoatNormalTextureTransformRotation, clearcoatNormalTexcoord);
    vec3 textureNormal_tangent = texture(u_clearcoatNormalTexture, clearcoatNormalTexUv).xyz * vec3(2.0) - vec3(1.0);
    #else
    vec3 textureNormal_tangent = vec3(0.0, 0.0, 1.0);
    #endif // RN_USE_CLEARCOAT_NORMAL_TEXTURE
    clearcoatProps.clearcoatNormal_inTangent = textureNormal_tangent;
  #else
    clearcoatProps.clearcoat = 0.0;
    clearcoatProps.clearcoatRoughness = 0.0;
    clearcoatProps.clearcoatNormal_inTangent = vec3(0.0, 0.0, 0.0);
  #endif // RN_USE_CLEARCOAT

  VolumeProps volumeProps;
  #ifdef RN_USE_VOLUME
    // Volume
    float thicknessFactor = get_thicknessFactor(materialSID, 0u);
    #ifdef RN_USE_THICKNESS_TEXTURE
    vec2 thicknessTextureTransformScale = get_thicknessTextureTransformScale(materialSID, 0u);
    vec2 thicknessTextureTransformOffset = get_thicknessTextureTransformOffset(materialSID, 0u);
    float thicknessTextureTransformRotation = get_thicknessTextureTransformRotation(materialSID, 0u);
    int thicknessTexcoordIndex = get_thicknessTexcoordIndex(materialSID, 0u);
    vec2 thicknessTexcoord = getTexcoord(thicknessTexcoordIndex);
    vec2 thicknessTexUv = uvTransform(thicknessTextureTransformScale, thicknessTextureTransformOffset, thicknessTextureTransformRotation, thicknessTexcoord);
    float thicknessTexture = texture(u_thicknessTexture, thicknessTexUv).g;
    #else
    float thicknessTexture = 1.0;
    #endif // RN_USE_THICKNESS_TEXTURE
    volumeProps.attenuationDistance = get_attenuationDistance(materialSID, 0u);
    volumeProps.attenuationColor = get_attenuationColor(materialSID, 0u);
    volumeProps.thickness = thicknessFactor * thicknessTexture;
  #else
    volumeProps.thickness = 0.0;
    volumeProps.attenuationColor = vec3(1.0);
    volumeProps.attenuationDistance = 1e20;
  #endif // RN_USE_VOLUME

  SheenProps sheenProps;
  #ifdef RN_USE_SHEEN
    // Sheen
    vec3 sheenColorFactor = get_sheenColorFactor(materialSID, 0u);
    #ifdef RN_USE_SHEEN_COLOR_TEXTURE
    vec2 sheenColorTextureTransformScale = get_sheenColorTextureTransformScale(materialSID, 0u);
    vec2 sheenColorTextureTransformOffset = get_sheenColorTextureTransformOffset(materialSID, 0u);
    float sheenColorTextureTransformRotation = get_sheenColorTextureTransformRotation(materialSID, 0u);
    int sheenColorTexcoordIndex = get_sheenColorTexcoordIndex(materialSID, 0u);
    vec2 sheenColorTexcoord = getTexcoord(sheenColorTexcoordIndex);
    vec2 sheenColorTexUv = uvTransform(sheenColorTextureTransformScale, sheenColorTextureTransformOffset, sheenColorTextureTransformRotation, sheenColorTexcoord);
    // KHR_materials_sheen: the sheen color texture is sRGB encoded.
    vec3 sheenColorTexture = srgbTexelToLinear(texture(u_sheenColorTexture, sheenColorTexUv).rgb, get_sheenColorTextureIsSrgbFormat(materialSID, 0u));
    #else
    vec3 sheenColorTexture = vec3(1.0);
    #endif // RN_USE_SHEEN_COLOR_TEXTURE

    float sheenRoughnessFactor = get_sheenRoughnessFactor(materialSID, 0u);
    #ifdef RN_USE_SHEEN_ROUGHNESS_TEXTURE
    vec2 sheenRoughnessTextureTransformScale = get_sheenRoughnessTextureTransformScale(materialSID, 0u);
    vec2 sheenRoughnessTextureTransformOffset = get_sheenRoughnessTextureTransformOffset(materialSID, 0u);
    float sheenRoughnessTextureTransformRotation = get_sheenRoughnessTextureTransformRotation(materialSID, 0u);
    int sheenRoughnessTexcoordIndex = get_sheenRoughnessTexcoordIndex(materialSID, 0u);
    vec2 sheenRoughnessTexcoord = getTexcoord(sheenRoughnessTexcoordIndex);
    vec2 sheenRoughnessTexUv = uvTransform(sheenRoughnessTextureTransformScale, sheenRoughnessTextureTransformOffset, sheenRoughnessTextureTransformRotation, sheenRoughnessTexcoord);
    float sheenRoughnessTexture = texture(u_sheenRoughnessTexture, sheenRoughnessTexUv).a;
    #else
    float sheenRoughnessTexture = 1.0;
    #endif // RN_USE_SHEEN_ROUGHNESS_TEXTURE

    sheenProps.sheenColor = sheenColorFactor * sheenColorTexture;
    sheenProps.sheenRoughness = clamp(sheenRoughnessFactor * sheenRoughnessTexture, 0.000001, 1.0);
  #else
    sheenProps.sheenColor = vec3(0.0);
    sheenProps.sheenRoughness = 0.000001;
  #endif // RN_USE_SHEEN

  DiffuseTransmissionProps diffuseTransmissionProps;
  #ifdef RN_USE_DIFFUSE_TRANSMISSION
    float diffuseTransmissionFactor = get_diffuseTransmissionFactor(materialSID, 0u);
    #ifdef RN_USE_DIFFUSE_TRANSMISSION_TEXTURE
    vec2 diffuseTransmissionTextureTransformScale = get_diffuseTransmissionTextureTransformScale(materialSID, 0u);
    vec2 diffuseTransmissionTextureTransformOffset = get_diffuseTransmissionTextureTransformOffset(materialSID, 0u);
    float diffuseTransmissionTextureTransformRotation = get_diffuseTransmissionTextureTransformRotation(materialSID, 0u);
    int diffuseTransmissionTexcoordIndex = get_diffuseTransmissionTexcoordIndex(materialSID, 0u);
    vec2 diffuseTransmissionTexcoord = getTexcoord(diffuseTransmissionTexcoordIndex);
    vec2 diffuseTransmissionTexUv = uvTransform(diffuseTransmissionTextureTransformScale, diffuseTransmissionTextureTransformOffset, diffuseTransmissionTextureTransformRotation, diffuseTransmissionTexcoord);
    float diffuseTransmissionTexture = texture(u_diffuseTransmissionTexture, diffuseTransmissionTexUv).a;
    #else
    float diffuseTransmissionTexture = 1.0;
    #endif // RN_USE_DIFFUSE_TRANSMISSION_TEXTURE
    diffuseTransmissionProps.diffuseTransmission = diffuseTransmissionFactor * diffuseTransmissionTexture;

    vec3 diffuseTransmissionColorFactor = get_diffuseTransmissionColorFactor(materialSID, 0u);
    #ifdef RN_USE_DIFFUSE_TRANSMISSION_COLOR_TEXTURE
    vec2 diffuseTransmissionColorTextureTransformScale = get_diffuseTransmissionColorTextureTransformScale(materialSID, 0u);
    vec2 diffuseTransmissionColorTextureTransformOffset = get_diffuseTransmissionColorTextureTransformOffset(materialSID, 0u);
    float diffuseTransmissionColorTextureTransformRotation = get_diffuseTransmissionColorTextureTransformRotation(materialSID, 0u);
    int diffuseTransmissionColorTexcoordIndex = get_diffuseTransmissionColorTexcoordIndex(materialSID, 0u);
    vec2 diffuseTransmissionColorTexcoord = getTexcoord(diffuseTransmissionColorTexcoordIndex);
    vec2 diffuseTransmissionColorTexUv = uvTransform(diffuseTransmissionColorTextureTransformScale, diffuseTransmissionColorTextureTransformOffset, diffuseTransmissionColorTextureTransformRotation, diffuseTransmissionColorTexcoord);
    // KHR_materials_diffuse_transmission: the color texture is sRGB encoded.
    vec3 diffuseTransmissionColorTexture = srgbTexelToLinear(texture(u_diffuseTransmissionColorTexture, diffuseTransmissionColorTexUv).rgb, get_diffuseTransmissionColorTextureIsSrgbFormat(materialSID, 0u));
    #else
    vec3 diffuseTransmissionColorTexture = vec3(1.0);
    #endif // RN_USE_DIFFUSE_TRANSMISSION_COLOR_TEXTURE
    diffuseTransmissionProps.diffuseTransmissionColor = diffuseTransmissionColorFactor * diffuseTransmissionColorTexture;

    diffuseTransmissionProps.diffuseTransmissionThickness = 1.0;
  #ifdef RN_USE_VOLUME
    mat4 worldMatrix = get_worldMatrix(v_instanceIds.x);
    diffuseTransmissionProps.diffuseTransmissionThickness = volumeProps.thickness * (length(worldMatrix[0].xyz) * length(worldMatrix[1].xyz) * length(worldMatrix[2].xyz)) / 3.0;
  #endif // RN_USE_VOLUME

  #else
    diffuseTransmissionProps.diffuseTransmission = 0.0;
    diffuseTransmissionProps.diffuseTransmissionColor = vec3(0.0);
    diffuseTransmissionProps.diffuseTransmissionThickness = 0.0;
  #endif // RN_USE_DIFFUSE_TRANSMISSION

#ifdef RN_USE_DISPERSION
  float dispersion = get_dispersion(materialSID, 0u);
#else
  float dispersion = 0.0;
#endif

  OcclusionProps occlusionProps;
#ifdef RN_USE_OCCLUSION_TEXTURE
  int occlusionTexcoordIndex = get_occlusionTexcoordIndex(materialSID, 0u);
  vec2 occlusionTexcoord = getTexcoord(occlusionTexcoordIndex);
  vec2 occlusionTextureTransformScale = get_occlusionTextureTransformScale(materialSID, 0u);
  vec2 occlusionTextureTransformOffset = get_occlusionTextureTransformOffset(materialSID, 0u);
  float occlusionTextureTransformRotation = get_occlusionTextureTransformRotation(materialSID, 0u);
  vec2 occlusionTexUv = uvTransform(occlusionTextureTransformScale, occlusionTextureTransformOffset, occlusionTextureTransformRotation, occlusionTexcoord);
  occlusionProps.occlusionTexture = texture(u_occlusionTexture, occlusionTexUv);
  occlusionProps.occlusionStrength = get_occlusionStrength(materialSID, 0u);
#else
  occlusionProps.occlusionTexture = vec4(1.0);
  occlusionProps.occlusionStrength = 1.0;
#endif

EmissiveProps emissiveProps;
vec3 emissiveFactor = get_emissiveFactor(materialSID, 0u);
#ifdef RN_USE_EMISSIVE_TEXTURE
  int emissiveTexcoordIndex = get_emissiveTexcoordIndex(materialSID, 0u);
  vec2 emissiveTexcoord = getTexcoord(emissiveTexcoordIndex);
  vec2 emissiveTextureTransformScale = get_emissiveTextureTransformScale(materialSID, 0u);
  vec2 emissiveTextureTransformOffset = get_emissiveTextureTransformOffset(materialSID, 0u);
  float emissiveTextureTransformRotation = get_emissiveTextureTransformRotation(materialSID, 0u);
  vec2 emissiveTexUv = uvTransform(emissiveTextureTransformScale, emissiveTextureTransformOffset, emissiveTextureTransformRotation, emissiveTexcoord);
  vec3 emissive = emissiveFactor * srgbTexelToLinear(texture(u_emissiveTexture, emissiveTexUv).xyz, get_emissiveTextureIsSrgbFormat(materialSID, 0u));
#else
  vec3 emissive = emissiveFactor;
#endif
  emissiveProps.emissive = emissive;
#ifdef RN_USE_EMISSIVE_STRENGTH
  float emissiveStrength = get_emissiveStrength(materialSID, 0u);
  emissiveProps.emissiveStrength = emissiveStrength;
#else
  emissiveProps.emissiveStrength = 1.0;
#endif // RN_USE_EMISSIVE_STRENGTH

  rt0 = vec4(0.0, 0.0, 0.0, baseColor.a);

  pbrShader(
    v_position_inWorld, normal_inWorld, geomNormal_inWorld, TBN,
    baseColor, metallic, perceptualRoughness,
    occlusionProps, emissiveProps,
    ior,
    transmission,
    specularProps,
    volumeProps,
    clearcoatProps,
    anisotropyProps,
    sheenProps,
    iridescenceProps,
    diffuseTransmissionProps,
    dispersion,
    rt0);
#else
  rt0 = baseColor;
#endif // RN_IS_LIGHTING

  bool isOutputHDR = get_isOutputHDR(materialSID, 0u);
  if(isOutputHDR){

    return;
  }


  // Wireframe
  /* shaderity: @{wireframe} */

  /* shaderity: @{outputSrgb} */

rt0.rgb = rt0.rgb * rt0.a; // alpha premultiplied
rt1 = rt0;
rt2 = rt0;
rt3 = rt0;


}
