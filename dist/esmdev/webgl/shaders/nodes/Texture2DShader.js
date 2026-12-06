// src/webgl/shaders/nodes/Texture2DShader.ts
import { RenderBackend } from "../../../foundation/definitions/RenderBackend.js";
import { getTextureAndSamplerNames } from "../../../foundation/helpers/ShaderHelper.js";
import { StandardShaderPart } from "../StandardShaderPart.js";
var Texture2DShader = class extends StandardShaderPart {
  constructor(__functionName) {
    super();
    this.rG = __functionName;
    this.uG = "";
    this.vG = true;
  }
  setVariableName(name) {
    this.uG = name;
  }
  setSrgbFlag(sRGB) {
    this.vG = sRGB;
  }
  getVertexShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const { textureName, samplerName } = getTextureAndSamplerNames(this.uG);
      return `
fn ${this.rG}(uv: vec2f, scale: vec2f, offset: vec2f, rotation: f32, lod: f32, rgba: ptr<function, vec4<f32>>, rgb: ptr<function, vec3<f32>>, r: ptr<function, f32>, g: ptr<function, f32>, b: ptr<function, f32>, a: ptr<function, f32>, uvOut: ptr<function, vec2f>) {
  let materialSID = uniformDrawParameters.materialSid;
  let ${textureName}TexUv = uvTransform(scale, offset, rotation, uv);
  var lodFloat = lod;
  if (lodFloat < 0.0) {
    lodFloat = 0.0;
  }
  var rgbaValue = textureSampleLevel(${textureName}, ${samplerName}, ${textureName}TexUv, lodFloat);
  ${this.vG ? "rgbaValue = vec4f(srgbToLinear(rgbaValue.rgb), rgbaValue.a);" : ""}
  *rgba = rgbaValue;
  *rgb = rgbaValue.rgb;
  *r = rgbaValue.r;
  *g = rgbaValue.g;
  *b = rgbaValue.b;
  *a = rgbaValue.a;
  *uvOut = ${textureName}TexUv;
}
`;
    }
    return `
void ${this.rG}(vec2 uv, vec2 scale, vec2 offset, float rotation, float lod, out vec4 rgba, out vec3 rgb, out float r, out float g, out float b, out float a, out vec2 uvOut) {
  ${this.getMaterialSIDForWebGL()}
  vec2 ${this.uG}TexUv = uvTransform(scale, offset, rotation, uv);
  float lodFloat = lod;
  vec4 rgbaValue;
  if (lodFloat < 0.0) {
    rgbaValue = texture(u_${this.uG}, ${this.uG}TexUv);
  } else {
    rgbaValue = textureLod(u_${this.uG}, ${this.uG}TexUv, lodFloat);
  }
  ${this.vG ? "rgbaValue.rgb = srgbToLinear(rgbaValue.rgb);" : ""}
  rgba = rgbaValue;
  rgb = rgbaValue.rgb;
  r = rgbaValue.r;
  g = rgbaValue.g;
  b = rgbaValue.b;
  a = rgbaValue.a;
  uvOut = ${this.uG}TexUv;
}
`;
  }
  getPixelShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      const { textureName, samplerName } = getTextureAndSamplerNames(this.uG);
      return `
fn ${this.rG}(uv: vec2f, scale: vec2f, offset: vec2f, rotation: f32, lod: f32, rgba: ptr<function, vec4<f32>>, rgb: ptr<function, vec3<f32>>, r: ptr<function, f32>, g: ptr<function, f32>, b: ptr<function, f32>, a: ptr<function, f32>, uvOut: ptr<function, vec2f>) {
  let materialSID = uniformDrawParameters.materialSid;
  let ${textureName}TexUv = uvTransform(scale, offset, rotation, uv);
  var lodFloat = lod;
  var rgbaValue: vec4<f32>;
  #ifdef RN_RAYMARCHING_SHADING
    // The raymarching shading section runs in non-uniform control flow, where implicit
    // derivatives (textureSample) are not allowed in WGSL.
    rgbaValue = textureSampleLevel(${textureName}, ${samplerName}, ${textureName}TexUv, max(lodFloat, 0.0));
  #else
    if (lodFloat < 0.0) {
      rgbaValue = textureSample(${textureName}, ${samplerName}, ${textureName}TexUv);
    } else {
      rgbaValue = textureSampleLevel(${textureName}, ${samplerName}, ${textureName}TexUv, lodFloat);
    }
  #endif
  ${this.vG ? "rgbaValue = vec4f(srgbToLinear(rgbaValue.rgb), rgbaValue.a);" : ""}
  *rgba = rgbaValue;
  *rgb = rgbaValue.rgb;
  *r = rgbaValue.r;
  *g = rgbaValue.g;
  *b = rgbaValue.b;
  *a = rgbaValue.a;
  *uvOut = ${textureName}TexUv;
}
`;
    }
    return `
void ${this.rG}(vec2 uv, vec2 scale, vec2 offset, float rotation, float lod, out vec4 rgba, out vec3 rgb, out float r, out float g, out float b, out float a, out vec2 uvOut) {
  ${this.getMaterialSIDForWebGL()}
  vec2 ${this.uG}TexUv = uvTransform(scale, offset, rotation, uv);
  float lodFloat = lod;
  vec4 rgbaValue;
  if (lodFloat < 0.0) {
    rgbaValue = texture(u_${this.uG}, ${this.uG}TexUv);
  } else {
    rgbaValue = textureLod(u_${this.uG}, ${this.uG}TexUv, lodFloat);
  }
  ${this.vG ? "rgbaValue.rgb = srgbToLinear(rgbaValue.rgb);" : ""}
  rgba = rgbaValue;
  rgb = rgbaValue.rgb;
  r = rgbaValue.r;
  g = rgbaValue.g;
  b = rgbaValue.b;
  a = rgbaValue.a;
  uvOut = ${this.uG}TexUv;
}
`;
  }
  get attributeNames() {
    return [];
  }
  get attributeSemantics() {
    return [];
  }
  get attributeCompositions() {
    return [];
  }
};
export {
  Texture2DShader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvbm9kZXMvVGV4dHVyZTJEU2hhZGVyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9SZW5kZXJCYWNrZW5kJztcbmltcG9ydCB0eXBlIHsgVmVydGV4QXR0cmlidXRlRW51bSB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IGdldFRleHR1cmVBbmRTYW1wbGVyTmFtZXMgfSBmcm9tICcuLi8uLi8uLi9mb3VuZGF0aW9uL2hlbHBlcnMvU2hhZGVySGVscGVyJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQXR0cmlidXRlTmFtZXMgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBTdGFuZGFyZFNoYWRlclBhcnQgfSBmcm9tICcuLi9TdGFuZGFyZFNoYWRlclBhcnQnO1xuXG5leHBvcnQgY2xhc3MgVGV4dHVyZTJEU2hhZGVyIGV4dGVuZHMgU3RhbmRhcmRTaGFkZXJQYXJ0IHtcbiAgcHJpdmF0ZSBfX3ZhcmlhYmxlTmFtZSA9ICcnO1xuICBwcml2YXRlIF9fc1JHQiA9IHRydWU7XG4gIGNvbnN0cnVjdG9yKHByaXZhdGUgX19mdW5jdGlvbk5hbWU6IHN0cmluZykge1xuICAgIHN1cGVyKCk7XG4gIH1cblxuICBzZXRWYXJpYWJsZU5hbWUobmFtZTogYW55KSB7XG4gICAgdGhpcy5fX3ZhcmlhYmxlTmFtZSA9IG5hbWU7XG4gIH1cblxuICBzZXRTcmdiRmxhZyhzUkdCOiBib29sZWFuKSB7XG4gICAgdGhpcy5fX3NSR0IgPSBzUkdCO1xuICB9XG5cbiAgZ2V0VmVydGV4U2hhZGVyRGVmaW5pdGlvbnMoZW5naW5lOiBFbmdpbmUpIHtcbiAgICAvLyBXZWJHUFVcbiAgICAvLyBOb3RlOiBJbiB2ZXJ0ZXggc2hhZGVycywgd2UgbXVzdCB1c2UgdGV4dHVyZVNhbXBsZUxldmVsIGluc3RlYWQgb2YgdGV4dHVyZVNhbXBsZVxuICAgIC8vIGJlY2F1c2UgdGV4dHVyZVNhbXBsZSByZXF1aXJlcyBpbXBsaWNpdCBkZXJpdmF0aXZlcyB3aGljaCBhcmUgb25seSBhdmFpbGFibGUgaW4gZnJhZ21lbnQgc2hhZGVyc1xuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCB7IHRleHR1cmVOYW1lLCBzYW1wbGVyTmFtZSB9ID0gZ2V0VGV4dHVyZUFuZFNhbXBsZXJOYW1lcyh0aGlzLl9fdmFyaWFibGVOYW1lKTtcbiAgICAgIHJldHVybiBgXG5mbiAke3RoaXMuX19mdW5jdGlvbk5hbWV9KHV2OiB2ZWMyZiwgc2NhbGU6IHZlYzJmLCBvZmZzZXQ6IHZlYzJmLCByb3RhdGlvbjogZjMyLCBsb2Q6IGYzMiwgcmdiYTogcHRyPGZ1bmN0aW9uLCB2ZWM0PGYzMj4+LCByZ2I6IHB0cjxmdW5jdGlvbiwgdmVjMzxmMzI+PiwgcjogcHRyPGZ1bmN0aW9uLCBmMzI+LCBnOiBwdHI8ZnVuY3Rpb24sIGYzMj4sIGI6IHB0cjxmdW5jdGlvbiwgZjMyPiwgYTogcHRyPGZ1bmN0aW9uLCBmMzI+LCB1dk91dDogcHRyPGZ1bmN0aW9uLCB2ZWMyZj4pIHtcbiAgbGV0IG1hdGVyaWFsU0lEID0gdW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkO1xuICBsZXQgJHt0ZXh0dXJlTmFtZX1UZXhVdiA9IHV2VHJhbnNmb3JtKHNjYWxlLCBvZmZzZXQsIHJvdGF0aW9uLCB1dik7XG4gIHZhciBsb2RGbG9hdCA9IGxvZDtcbiAgaWYgKGxvZEZsb2F0IDwgMC4wKSB7XG4gICAgbG9kRmxvYXQgPSAwLjA7XG4gIH1cbiAgdmFyIHJnYmFWYWx1ZSA9IHRleHR1cmVTYW1wbGVMZXZlbCgke3RleHR1cmVOYW1lfSwgJHtzYW1wbGVyTmFtZX0sICR7dGV4dHVyZU5hbWV9VGV4VXYsIGxvZEZsb2F0KTtcbiAgJHt0aGlzLl9fc1JHQiA/ICdyZ2JhVmFsdWUgPSB2ZWM0ZihzcmdiVG9MaW5lYXIocmdiYVZhbHVlLnJnYiksIHJnYmFWYWx1ZS5hKTsnIDogJyd9XG4gICpyZ2JhID0gcmdiYVZhbHVlO1xuICAqcmdiID0gcmdiYVZhbHVlLnJnYjtcbiAgKnIgPSByZ2JhVmFsdWUucjtcbiAgKmcgPSByZ2JhVmFsdWUuZztcbiAgKmIgPSByZ2JhVmFsdWUuYjtcbiAgKmEgPSByZ2JhVmFsdWUuYTtcbiAgKnV2T3V0ID0gJHt0ZXh0dXJlTmFtZX1UZXhVdjtcbn1cbmA7XG4gICAgfVxuXG4gICAgLy8gV2ViR0xcbiAgICByZXR1cm4gYFxudm9pZCAke3RoaXMuX19mdW5jdGlvbk5hbWV9KHZlYzIgdXYsIHZlYzIgc2NhbGUsIHZlYzIgb2Zmc2V0LCBmbG9hdCByb3RhdGlvbiwgZmxvYXQgbG9kLCBvdXQgdmVjNCByZ2JhLCBvdXQgdmVjMyByZ2IsIG91dCBmbG9hdCByLCBvdXQgZmxvYXQgZywgb3V0IGZsb2F0IGIsIG91dCBmbG9hdCBhLCBvdXQgdmVjMiB1dk91dCkge1xuICAke3RoaXMuZ2V0TWF0ZXJpYWxTSURGb3JXZWJHTCgpfVxuICB2ZWMyICR7dGhpcy5fX3ZhcmlhYmxlTmFtZX1UZXhVdiA9IHV2VHJhbnNmb3JtKHNjYWxlLCBvZmZzZXQsIHJvdGF0aW9uLCB1dik7XG4gIGZsb2F0IGxvZEZsb2F0ID0gbG9kO1xuICB2ZWM0IHJnYmFWYWx1ZTtcbiAgaWYgKGxvZEZsb2F0IDwgMC4wKSB7XG4gICAgcmdiYVZhbHVlID0gdGV4dHVyZSh1XyR7dGhpcy5fX3ZhcmlhYmxlTmFtZX0sICR7dGhpcy5fX3ZhcmlhYmxlTmFtZX1UZXhVdik7XG4gIH0gZWxzZSB7XG4gICAgcmdiYVZhbHVlID0gdGV4dHVyZUxvZCh1XyR7dGhpcy5fX3ZhcmlhYmxlTmFtZX0sICR7dGhpcy5fX3ZhcmlhYmxlTmFtZX1UZXhVdiwgbG9kRmxvYXQpO1xuICB9XG4gICR7dGhpcy5fX3NSR0IgPyAncmdiYVZhbHVlLnJnYiA9IHNyZ2JUb0xpbmVhcihyZ2JhVmFsdWUucmdiKTsnIDogJyd9XG4gIHJnYmEgPSByZ2JhVmFsdWU7XG4gIHJnYiA9IHJnYmFWYWx1ZS5yZ2I7XG4gIHIgPSByZ2JhVmFsdWUucjtcbiAgZyA9IHJnYmFWYWx1ZS5nO1xuICBiID0gcmdiYVZhbHVlLmI7XG4gIGEgPSByZ2JhVmFsdWUuYTtcbiAgdXZPdXQgPSAke3RoaXMuX192YXJpYWJsZU5hbWV9VGV4VXY7XG59XG5gO1xuICB9XG5cbiAgZ2V0UGl4ZWxTaGFkZXJEZWZpbml0aW9ucyhlbmdpbmU6IEVuZ2luZSkge1xuICAgIC8vIFdlYkdQVVxuICAgIGlmIChlbmdpbmUuZW5naW5lU3RhdGUuY3VycmVudFJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCB7IHRleHR1cmVOYW1lLCBzYW1wbGVyTmFtZSB9ID0gZ2V0VGV4dHVyZUFuZFNhbXBsZXJOYW1lcyh0aGlzLl9fdmFyaWFibGVOYW1lKTtcbiAgICAgIHJldHVybiBgXG5mbiAke3RoaXMuX19mdW5jdGlvbk5hbWV9KHV2OiB2ZWMyZiwgc2NhbGU6IHZlYzJmLCBvZmZzZXQ6IHZlYzJmLCByb3RhdGlvbjogZjMyLCBsb2Q6IGYzMiwgcmdiYTogcHRyPGZ1bmN0aW9uLCB2ZWM0PGYzMj4+LCByZ2I6IHB0cjxmdW5jdGlvbiwgdmVjMzxmMzI+PiwgcjogcHRyPGZ1bmN0aW9uLCBmMzI+LCBnOiBwdHI8ZnVuY3Rpb24sIGYzMj4sIGI6IHB0cjxmdW5jdGlvbiwgZjMyPiwgYTogcHRyPGZ1bmN0aW9uLCBmMzI+LCB1dk91dDogcHRyPGZ1bmN0aW9uLCB2ZWMyZj4pIHtcbiAgbGV0IG1hdGVyaWFsU0lEID0gdW5pZm9ybURyYXdQYXJhbWV0ZXJzLm1hdGVyaWFsU2lkO1xuICBsZXQgJHt0ZXh0dXJlTmFtZX1UZXhVdiA9IHV2VHJhbnNmb3JtKHNjYWxlLCBvZmZzZXQsIHJvdGF0aW9uLCB1dik7XG4gIHZhciBsb2RGbG9hdCA9IGxvZDtcbiAgdmFyIHJnYmFWYWx1ZTogdmVjNDxmMzI+O1xuICAjaWZkZWYgUk5fUkFZTUFSQ0hJTkdfU0hBRElOR1xuICAgIC8vIFRoZSByYXltYXJjaGluZyBzaGFkaW5nIHNlY3Rpb24gcnVucyBpbiBub24tdW5pZm9ybSBjb250cm9sIGZsb3csIHdoZXJlIGltcGxpY2l0XG4gICAgLy8gZGVyaXZhdGl2ZXMgKHRleHR1cmVTYW1wbGUpIGFyZSBub3QgYWxsb3dlZCBpbiBXR1NMLlxuICAgIHJnYmFWYWx1ZSA9IHRleHR1cmVTYW1wbGVMZXZlbCgke3RleHR1cmVOYW1lfSwgJHtzYW1wbGVyTmFtZX0sICR7dGV4dHVyZU5hbWV9VGV4VXYsIG1heChsb2RGbG9hdCwgMC4wKSk7XG4gICNlbHNlXG4gICAgaWYgKGxvZEZsb2F0IDwgMC4wKSB7XG4gICAgICByZ2JhVmFsdWUgPSB0ZXh0dXJlU2FtcGxlKCR7dGV4dHVyZU5hbWV9LCAke3NhbXBsZXJOYW1lfSwgJHt0ZXh0dXJlTmFtZX1UZXhVdik7XG4gICAgfSBlbHNlIHtcbiAgICAgIHJnYmFWYWx1ZSA9IHRleHR1cmVTYW1wbGVMZXZlbCgke3RleHR1cmVOYW1lfSwgJHtzYW1wbGVyTmFtZX0sICR7dGV4dHVyZU5hbWV9VGV4VXYsIGxvZEZsb2F0KTtcbiAgICB9XG4gICNlbmRpZlxuICAke3RoaXMuX19zUkdCID8gJ3JnYmFWYWx1ZSA9IHZlYzRmKHNyZ2JUb0xpbmVhcihyZ2JhVmFsdWUucmdiKSwgcmdiYVZhbHVlLmEpOycgOiAnJ31cbiAgKnJnYmEgPSByZ2JhVmFsdWU7XG4gICpyZ2IgPSByZ2JhVmFsdWUucmdiO1xuICAqciA9IHJnYmFWYWx1ZS5yO1xuICAqZyA9IHJnYmFWYWx1ZS5nO1xuICAqYiA9IHJnYmFWYWx1ZS5iO1xuICAqYSA9IHJnYmFWYWx1ZS5hO1xuICAqdXZPdXQgPSAke3RleHR1cmVOYW1lfVRleFV2O1xufVxuYDtcbiAgICB9XG5cbiAgICAvLyBXZWJHTFxuICAgIHJldHVybiBgXG52b2lkICR7dGhpcy5fX2Z1bmN0aW9uTmFtZX0odmVjMiB1diwgdmVjMiBzY2FsZSwgdmVjMiBvZmZzZXQsIGZsb2F0IHJvdGF0aW9uLCBmbG9hdCBsb2QsIG91dCB2ZWM0IHJnYmEsIG91dCB2ZWMzIHJnYiwgb3V0IGZsb2F0IHIsIG91dCBmbG9hdCBnLCBvdXQgZmxvYXQgYiwgb3V0IGZsb2F0IGEsIG91dCB2ZWMyIHV2T3V0KSB7XG4gICR7dGhpcy5nZXRNYXRlcmlhbFNJREZvcldlYkdMKCl9XG4gIHZlYzIgJHt0aGlzLl9fdmFyaWFibGVOYW1lfVRleFV2ID0gdXZUcmFuc2Zvcm0oc2NhbGUsIG9mZnNldCwgcm90YXRpb24sIHV2KTtcbiAgZmxvYXQgbG9kRmxvYXQgPSBsb2Q7XG4gIHZlYzQgcmdiYVZhbHVlO1xuICBpZiAobG9kRmxvYXQgPCAwLjApIHtcbiAgICByZ2JhVmFsdWUgPSB0ZXh0dXJlKHVfJHt0aGlzLl9fdmFyaWFibGVOYW1lfSwgJHt0aGlzLl9fdmFyaWFibGVOYW1lfVRleFV2KTtcbiAgfSBlbHNlIHtcbiAgICByZ2JhVmFsdWUgPSB0ZXh0dXJlTG9kKHVfJHt0aGlzLl9fdmFyaWFibGVOYW1lfSwgJHt0aGlzLl9fdmFyaWFibGVOYW1lfVRleFV2LCBsb2RGbG9hdCk7XG4gIH1cbiAgJHt0aGlzLl9fc1JHQiA/ICdyZ2JhVmFsdWUucmdiID0gc3JnYlRvTGluZWFyKHJnYmFWYWx1ZS5yZ2IpOycgOiAnJ31cbiAgcmdiYSA9IHJnYmFWYWx1ZTtcbiAgcmdiID0gcmdiYVZhbHVlLnJnYjtcbiAgciA9IHJnYmFWYWx1ZS5yO1xuICBnID0gcmdiYVZhbHVlLmc7XG4gIGIgPSByZ2JhVmFsdWUuYjtcbiAgYSA9IHJnYmFWYWx1ZS5hO1xuICB1dk91dCA9ICR7dGhpcy5fX3ZhcmlhYmxlTmFtZX1UZXhVdjtcbn1cbmA7XG4gIH1cblxuICBnZXQgYXR0cmlidXRlTmFtZXMoKTogQXR0cmlidXRlTmFtZXMge1xuICAgIHJldHVybiBbXTtcbiAgfVxuXG4gIGdldCBhdHRyaWJ1dGVTZW1hbnRpY3MoKTogQXJyYXk8VmVydGV4QXR0cmlidXRlRW51bT4ge1xuICAgIHJldHVybiBbXTtcbiAgfVxuXG4gIGdldCBhdHRyaWJ1dGVDb21wb3NpdGlvbnMoKTogQXJyYXk8Q29tcG9zaXRpb25UeXBlRW51bT4ge1xuICAgIHJldHVybiBbXTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMscUJBQXFCO0FBRTlCLFNBQVMsaUNBQWlDO0FBRzFDLFNBQVMsMEJBQTBCO0FBRTVCLElBQU0sa0JBQU4sY0FBOEIsbUJBQW1CO0FBQUEsRUFHdEQsWUFBb0IsZ0JBQXdCO0FBQzFDLFVBQU07QUFEWSxTQUFBQSxLQUFBO0FBRnBCLFNBQVFDLEtBQWlCO0FBQ3pCLFNBQVFDLEtBQVM7QUFBQSxFQUdqQjtBQUFBLEVBRUEsZ0JBQWdCLE1BQVc7QUFDekIsU0FBS0QsS0FBaUI7QUFBQSxFQUN4QjtBQUFBLEVBRUEsWUFBWSxNQUFlO0FBQ3pCLFNBQUtDLEtBQVM7QUFBQSxFQUNoQjtBQUFBLEVBRUEsMkJBQTJCLFFBQWdCO0FBSXpDLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsWUFBTSxFQUFFLGFBQWEsWUFBWSxJQUFJLDBCQUEwQixLQUFLRCxFQUFjO0FBQ2xGLGFBQU87QUFBQSxLQUNSLEtBQUtELEVBQWM7QUFBQTtBQUFBLFFBRWhCLFdBQVc7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLHVDQUtvQixXQUFXLEtBQUssV0FBVyxLQUFLLFdBQVc7QUFBQSxJQUM5RSxLQUFLRSxLQUFTLGlFQUFpRSxFQUFFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsYUFPeEUsV0FBVztBQUFBO0FBQUE7QUFBQSxJQUdwQjtBQUdBLFdBQU87QUFBQSxPQUNKLEtBQUtGLEVBQWM7QUFBQSxJQUN0QixLQUFLLHVCQUF1QixDQUFDO0FBQUEsU0FDeEIsS0FBS0MsRUFBYztBQUFBO0FBQUE7QUFBQTtBQUFBLDRCQUlBLEtBQUtBLEVBQWMsS0FBSyxLQUFLQSxFQUFjO0FBQUE7QUFBQSwrQkFFeEMsS0FBS0EsRUFBYyxLQUFLLEtBQUtBLEVBQWM7QUFBQTtBQUFBLElBRXRFLEtBQUtDLEtBQVMsaURBQWlELEVBQUU7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxZQU96RCxLQUFLRCxFQUFjO0FBQUE7QUFBQTtBQUFBLEVBRzdCO0FBQUEsRUFFQSwwQkFBMEIsUUFBZ0I7QUFFeEMsUUFBSSxPQUFPLFlBQVkseUJBQXlCLGNBQWMsUUFBUTtBQUNwRSxZQUFNLEVBQUUsYUFBYSxZQUFZLElBQUksMEJBQTBCLEtBQUtBLEVBQWM7QUFDbEYsYUFBTztBQUFBLEtBQ1IsS0FBS0QsRUFBYztBQUFBO0FBQUEsUUFFaEIsV0FBVztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxxQ0FNa0IsV0FBVyxLQUFLLFdBQVcsS0FBSyxXQUFXO0FBQUE7QUFBQTtBQUFBLGtDQUc5QyxXQUFXLEtBQUssV0FBVyxLQUFLLFdBQVc7QUFBQTtBQUFBLHVDQUV0QyxXQUFXLEtBQUssV0FBVyxLQUFLLFdBQVc7QUFBQTtBQUFBO0FBQUEsSUFHOUUsS0FBS0UsS0FBUyxpRUFBaUUsRUFBRTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLGFBT3hFLFdBQVc7QUFBQTtBQUFBO0FBQUEsSUFHcEI7QUFHQSxXQUFPO0FBQUEsT0FDSixLQUFLRixFQUFjO0FBQUEsSUFDdEIsS0FBSyx1QkFBdUIsQ0FBQztBQUFBLFNBQ3hCLEtBQUtDLEVBQWM7QUFBQTtBQUFBO0FBQUE7QUFBQSw0QkFJQSxLQUFLQSxFQUFjLEtBQUssS0FBS0EsRUFBYztBQUFBO0FBQUEsK0JBRXhDLEtBQUtBLEVBQWMsS0FBSyxLQUFLQSxFQUFjO0FBQUE7QUFBQSxJQUV0RSxLQUFLQyxLQUFTLGlEQUFpRCxFQUFFO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsWUFPekQsS0FBS0QsRUFBYztBQUFBO0FBQUE7QUFBQSxFQUc3QjtBQUFBLEVBRUEsSUFBSSxpQkFBaUM7QUFDbkMsV0FBTyxDQUFDO0FBQUEsRUFDVjtBQUFBLEVBRUEsSUFBSSxxQkFBaUQ7QUFDbkQsV0FBTyxDQUFDO0FBQUEsRUFDVjtBQUFBLEVBRUEsSUFBSSx3QkFBb0Q7QUFDdEQsV0FBTyxDQUFDO0FBQUEsRUFDVjtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2Z1bmN0aW9uTmFtZSIsICJfX3ZhcmlhYmxlTmFtZSIsICJfX3NSR0IiXQp9Cg==
