var o=`/* shaderity: @{definitions} */
/* shaderity: @{vertexOutput} */
/* shaderity: @{prerequisites} */

/* shaderity: @{getters} */
/* shaderity: @{matricesGetters} */

fn flatShader(vertexColor: vec4<f32>, diffuseColorFactor: vec4<f32>, diffuseTextureColor: vec4<f32>, outColor: ptr<function, vec4<f32>>) {
  *outColor = vertexColor * diffuseColorFactor * diffuseTextureColor;
}


@fragment
fn main(
  input: VertexOutput
) -> @location(0) vec4<f32> {
/* shaderity: @{mainPrerequisites} */

  let diffuseColorFactor = get_diffuseColorFactor(materialSID, 0);

  // diffuseColorTexture (Considered to be premultiplied alpha)
  let diffuseColorTextureTransformScale = get_diffuseColorTextureTransformScale(materialSID, 0);
  let diffuseColorTextureTransformOffset = get_diffuseColorTextureTransformOffset(materialSID, 0);
  let diffuseColorTextureRotation = get_diffuseColorTextureRotation(materialSID, 0);
  let diffuseColorTexUv = uvTransform(diffuseColorTextureTransformScale, diffuseColorTextureTransformOffset, diffuseColorTextureRotation, input.texcoord_0);
  let textureColor = textureSample(diffuseColorTexture, diffuseColorSampler, diffuseColorTexUv);

  var diffuseColor = vec4<f32>(0.0, 0.0, 0.0, 1.0);
#ifdef RN_USE_TEXCOORD_0
  flatShader(input.color_0, diffuseColorFactor, textureColor, &diffuseColor);
#else
  diffuseColor = input.color_0 * diffuseColorFactor;
#endif

  var alpha = diffuseColor.a;
  /* shaderity: @{alphaProcess} */
  diffuseColor.a = alpha;

  return vec4<f32>(diffuseColor.rgb * diffuseColor.a, diffuseColor.a);
}
`,f="fragment",t=!0,n={code:o,shaderStage:f,isFragmentShader:t};export{o as code,n as default,t as isFragmentShader,f as shaderStage};
