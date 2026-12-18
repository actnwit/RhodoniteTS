

/* shaderity: @{glslPrecision} */

/* shaderity: @{definitions} */

/* shaderity: @{prerequisites} */

/* shaderity: @{vertexIn} */

/* shaderity: @{renderTargetBegin} */

/* shaderity: @{getters} */

/* shaderity: @{matricesGetters} */

/* shaderity: @{opticalDefinition} */

#pragma shaderity: require(../nodes/FlatShader.glsl)

void main ()
{

/* shaderity: @{mainPrerequisites} */

  vec4 diffuseColorFactor = get_diffuseColorFactor(materialSID, 0u);

  // diffuseColorTexture (Considered to be premultiplied alpha)
  vec2 diffuseColorTextureTransformScale = get_diffuseColorTextureTransformScale(materialSID, 0u);
  vec2 diffuseColorTextureTransformOffset = get_diffuseColorTextureTransformOffset(materialSID, 0u);
  float diffuseColorTextureRotation = get_diffuseColorTextureRotation(materialSID, 0u);
  vec2 diffuseColorTexUv = uvTransform(diffuseColorTextureTransformScale, diffuseColorTextureTransformOffset, diffuseColorTextureRotation, v_texcoord_0);
  vec4 textureColor = texture(u_diffuseColorTexture, diffuseColorTexUv);

  vec4 diffuseColor = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef RN_USE_TEXCOORD_0
  flatShader(v_color, diffuseColorFactor, textureColor, diffuseColor);
#else
  diffuseColor = v_color * diffuseColorFactor;
#endif

  // Alpha Test
  float alpha = diffuseColor.a;
  /* shaderity: @{alphaProcess} */
  diffuseColor.a = alpha;

  // Pre-multiplied alpha
  rt0 = vec4(diffuseColor.rgb * diffuseColor.a, diffuseColor.a);
}
