// shaderity:/Users/emadurandal/ghq/github.com/actnwit/RhodoniteEditor2/submodules/RhodoniteTS/src/webgpu/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.frag
var code = "/* shaderity: @{definitions} */\n/* shaderity: @{vertexOutput} */\n/* shaderity: @{prerequisites} */\n\n/* shaderity: @{getters} */\n\n\n\n\n\n@fragment\nfn main (\n  input: VertexOutput,\n) -> @location(0) vec4<f32> {\n/* shaderity: @{mainPrerequisites} */\n\n  var baseColor = textureSampleLevel(baseColorTexture, baseColorSampler, input.texcoord_0, 0.0);\n\n  if (get_enableLinearToSrgb(materialSID, 0)) {\n    baseColor = vec4f(linearToSrgb(baseColor.rgb), baseColor.a);\n  }\n\n  return baseColor;\n\n}\n";
var shaderStage = "fragment";
var isFragmentShader = true;
var GammaCorrectionShader_default = { code, shaderStage, isFragmentShader };
export {
  code,
  GammaCorrectionShader_default as default,
  isFragmentShader,
  shaderStage
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic2hhZGVyaXR5Oi9Vc2Vycy9lbWFkdXJhbmRhbC9naHEvZ2l0aHViLmNvbS9hY3Rud2l0L1Job2Rvbml0ZUVkaXRvcjIvc3VibW9kdWxlcy9SaG9kb25pdGVUUy9zcmMvd2ViZ3B1L3NoYWRlcml0eV9zaGFkZXJzL0dhbW1hQ29ycmVjdGlvblNoYWRlci9HYW1tYUNvcnJlY3Rpb25TaGFkZXIuZnJhZyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsie1wiY29kZVwiOlwiLyogc2hhZGVyaXR5OiBAe2RlZmluaXRpb25zfSAqL1xcbi8qIHNoYWRlcml0eTogQHt2ZXJ0ZXhPdXRwdXR9ICovXFxuLyogc2hhZGVyaXR5OiBAe3ByZXJlcXVpc2l0ZXN9ICovXFxuXFxuLyogc2hhZGVyaXR5OiBAe2dldHRlcnN9ICovXFxuXFxuXFxuXFxuXFxuXFxuQGZyYWdtZW50XFxuZm4gbWFpbiAoXFxuICBpbnB1dDogVmVydGV4T3V0cHV0LFxcbikgLT4gQGxvY2F0aW9uKDApIHZlYzQ8ZjMyPiB7XFxuLyogc2hhZGVyaXR5OiBAe21haW5QcmVyZXF1aXNpdGVzfSAqL1xcblxcbiAgdmFyIGJhc2VDb2xvciA9IHRleHR1cmVTYW1wbGVMZXZlbChiYXNlQ29sb3JUZXh0dXJlLCBiYXNlQ29sb3JTYW1wbGVyLCBpbnB1dC50ZXhjb29yZF8wLCAwLjApO1xcblxcbiAgaWYgKGdldF9lbmFibGVMaW5lYXJUb1NyZ2IobWF0ZXJpYWxTSUQsIDApKSB7XFxuICAgIGJhc2VDb2xvciA9IHZlYzRmKGxpbmVhclRvU3JnYihiYXNlQ29sb3IucmdiKSwgYmFzZUNvbG9yLmEpO1xcbiAgfVxcblxcbiAgcmV0dXJuIGJhc2VDb2xvcjtcXG5cXG59XFxuXCIsXCJzaGFkZXJTdGFnZVwiOlwiZnJhZ21lbnRcIixcImlzRnJhZ21lbnRTaGFkZXJcIjp0cnVlfSJdLAogICJtYXBwaW5ncyI6ICI7QUFBQyxXQUFPO0FBQWdnQixrQkFBYztBQUFXLHVCQUFtQjtBQUFwakIsc0NBQUMsTUFBdWdCLGFBQXlCLGlCQUF1QjsiLAogICJuYW1lcyI6IFtdCn0K
