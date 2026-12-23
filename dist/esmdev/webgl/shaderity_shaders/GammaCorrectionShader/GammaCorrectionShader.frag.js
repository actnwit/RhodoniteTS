// shaderity:/Users/emadurandal/ghq/github.com/actnwit/RhodoniteEditor2/submodules/RhodoniteTS/src/webgl/shaderity_shaders/GammaCorrectionShader/GammaCorrectionShader.frag
var code = "\n\n/* shaderity: @{glslPrecision} */\n\n/* shaderity: @{definitions} */\n\n/* shaderity: @{prerequisites} */\n\n/* shaderity: @{vertexIn} */\n\n\n/* shaderity: @{renderTargetBegin} */\n\n/* shaderity: @{getters} */\n\n\n\n\nvoid main ()\n{\n\n/* shaderity: @{mainPrerequisites} */\n\nvec4 baseColor = texture(u_baseColorTexture, v_texcoord_0);\n\nif (get_enableLinearToSrgb(materialSID, 0u)) {\n  baseColor.rgb = linearToSrgb(baseColor.rgb);\n}\n\nrt0 = baseColor;\n\n\n\n}\n";
var shaderStage = "fragment";
var isFragmentShader = true;
var GammaCorrectionShader_default = { code, shaderStage, isFragmentShader };
export {
  code,
  GammaCorrectionShader_default as default,
  isFragmentShader,
  shaderStage
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsic2hhZGVyaXR5Oi9Vc2Vycy9lbWFkdXJhbmRhbC9naHEvZ2l0aHViLmNvbS9hY3Rud2l0L1Job2Rvbml0ZUVkaXRvcjIvc3VibW9kdWxlcy9SaG9kb25pdGVUUy9zcmMvd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvR2FtbWFDb3JyZWN0aW9uU2hhZGVyL0dhbW1hQ29ycmVjdGlvblNoYWRlci5mcmFnIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJ7XCJjb2RlXCI6XCJcXG5cXG4vKiBzaGFkZXJpdHk6IEB7Z2xzbFByZWNpc2lvbn0gKi9cXG5cXG4vKiBzaGFkZXJpdHk6IEB7ZGVmaW5pdGlvbnN9ICovXFxuXFxuLyogc2hhZGVyaXR5OiBAe3ByZXJlcXVpc2l0ZXN9ICovXFxuXFxuLyogc2hhZGVyaXR5OiBAe3ZlcnRleElufSAqL1xcblxcblxcbi8qIHNoYWRlcml0eTogQHtyZW5kZXJUYXJnZXRCZWdpbn0gKi9cXG5cXG4vKiBzaGFkZXJpdHk6IEB7Z2V0dGVyc30gKi9cXG5cXG5cXG5cXG5cXG52b2lkIG1haW4gKClcXG57XFxuXFxuLyogc2hhZGVyaXR5OiBAe21haW5QcmVyZXF1aXNpdGVzfSAqL1xcblxcbnZlYzQgYmFzZUNvbG9yID0gdGV4dHVyZSh1X2Jhc2VDb2xvclRleHR1cmUsIHZfdGV4Y29vcmRfMCk7XFxuXFxuaWYgKGdldF9lbmFibGVMaW5lYXJUb1NyZ2IobWF0ZXJpYWxTSUQsIDB1KSkge1xcbiAgYmFzZUNvbG9yLnJnYiA9IGxpbmVhclRvU3JnYihiYXNlQ29sb3IucmdiKTtcXG59XFxuXFxucnQwID0gYmFzZUNvbG9yO1xcblxcblxcblxcbn1cXG5cIixcInNoYWRlclN0YWdlXCI6XCJmcmFnbWVudFwiLFwiaXNGcmFnbWVudFNoYWRlclwiOnRydWV9Il0sCiAgIm1hcHBpbmdzIjogIjtBQUFDLFdBQU87QUFBK2Qsa0JBQWM7QUFBVyx1QkFBbUI7QUFBbmhCLHNDQUFDLE1BQXNlLGFBQXlCLGlCQUF1QjsiLAogICJuYW1lcyI6IFtdCn0K
