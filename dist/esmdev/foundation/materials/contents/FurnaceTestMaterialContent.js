// src/foundation/materials/contents/FurnaceTestMaterialContent.ts
import FurnaceTestShaderFragment_ from "../../../webgl/shaderity_shaders/FurnaceTestShader/FurnaceTestShader.frag.js";
import FurnaceTestShaderVertex_ from "../../../webgl/shaderity_shaders/FurnaceTestShader/FurnaceTestShader.vert.js";
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { ShaderSemanticsClass } from "../../definitions/ShaderSemantics.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { Scalar } from "../../math/Scalar.js";
import { Vector2 } from "../../math/Vector2.js";
import { AbstractMaterialContent } from "../core/AbstractMaterialContent.js";
var FurnaceTestShaderFragment = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? FurnaceTestShaderFragment_ : void 0;
var FurnaceTestShaderVertex = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? FurnaceTestShaderVertex_ : void 0;
var FurnaceTestMaterialContent = class extends AbstractMaterialContent {
  /**
   * Creates a new FurnaceTestMaterialContent instance.
   *
   * @param engine - The engine instance
   * @param materialName - The name identifier for this material
   */
  constructor(engine, materialName) {
    super(materialName, {}, FurnaceTestShaderVertex, FurnaceTestShaderFragment, engine);
    const shaderSemanticsInfoArray = [
      {
        semantic: "debugView",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(0),
        min: 0,
        max: 1,
        valueStep: 1
      },
      {
        semantic: "disable_fresnel",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(0),
        min: 0,
        max: 1,
        valueStep: 1
      },
      {
        semantic: "f0",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(1),
        min: 0,
        max: 1,
        valueStep: 1e-3
      },
      {
        semantic: "g_type",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(0),
        min: 0,
        max: 3,
        valueStep: 1
      },
      {
        semantic: "mode",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Scalar,
        stage: ShaderType.PixelShader,
        initialValue: Scalar.fromCopyNumber(0),
        min: 0,
        max: 1,
        valueStep: 1
      },
      {
        semantic: "screenInfo",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec2,
        stage: ShaderType.PixelShader,
        isHiddenInEditor: true,
        initialValue: Vector2.fromCopyArray2([0, 0]),
        min: 0,
        max: Number.MAX_SAFE_INTEGER,
        valueStep: 1e-3
      },
      {
        semantic: "metallicRoughnessFactor",
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec2,
        stage: ShaderType.PixelShader,
        initialValue: Vector2.fromCopyArray2([1, 1]),
        min: 0,
        max: 2,
        valueStep: 1e-3
      },
      {
        semantic: "metallicRoughnessTexture",
        componentType: ComponentType.Int,
        compositionType: CompositionType.Texture2D,
        stage: ShaderType.PixelShader,
        initialValue: [1, engine.dummyTextures.dummyWhiteTexture],
        min: 0,
        max: Number.MAX_SAFE_INTEGER
      }
    ];
    this.setShaderSemanticsInfoArray(shaderSemanticsInfoArray);
  }
};
FurnaceTestMaterialContent.mode = new ShaderSemanticsClass({ str: "mode" });
FurnaceTestMaterialContent.debugView = new ShaderSemanticsClass({ str: "debugView" });
FurnaceTestMaterialContent.g_type = new ShaderSemanticsClass({ str: "g_type" });
FurnaceTestMaterialContent.disable_fresnel = new ShaderSemanticsClass({ str: "disable_fresnel" });
FurnaceTestMaterialContent.f0 = new ShaderSemanticsClass({ str: "f0" });
export {
  FurnaceTestMaterialContent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvbnRlbnRzL0Z1cm5hY2VUZXN0TWF0ZXJpYWxDb250ZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgRnVybmFjZVRlc3RTaGFkZXJGcmFnbWVudF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvRnVybmFjZVRlc3RTaGFkZXIvRnVybmFjZVRlc3RTaGFkZXIuZnJhZyc7XG5pbXBvcnQgRnVybmFjZVRlc3RTaGFkZXJWZXJ0ZXhfIGZyb20gJy4uLy4uLy4uL3dlYmdsL3NoYWRlcml0eV9zaGFkZXJzL0Z1cm5hY2VUZXN0U2hhZGVyL0Z1cm5hY2VUZXN0U2hhZGVyLnZlcnQnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFNoYWRlclNlbWFudGljc0NsYXNzIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvU2hhZGVyU2VtYW50aWNzJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU2VtYW50aWNzSW5mbyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHsgU2hhZGVyVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclR5cGUnO1xuaW1wb3J0IHsgU2NhbGFyIH0gZnJvbSAnLi4vLi4vbWF0aC9TY2FsYXInO1xuaW1wb3J0IHsgVmVjdG9yMiB9IGZyb20gJy4uLy4uL21hdGgvVmVjdG9yMic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHsgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQgfSBmcm9tICcuLi9jb3JlL0Fic3RyYWN0TWF0ZXJpYWxDb250ZW50JztcblxuLy8gU2hhZGVycyBvZiBhIGJhY2tlbmQgZXhjbHVkZWQgYXQgYnVpbGQgdGltZSAoc2VlIHNyYy9iYWNrZW5kRmxhZ3MuZC50cykgYXJlIGRyb3BwZWQgYnkgdGhlIGJ1bmRsZXIuXG5jb25zdCBGdXJuYWNlVGVzdFNoYWRlckZyYWdtZW50ID1cbiAgdHlwZW9mIF9fUk5fV0VCR0xfXyA9PT0gJ3VuZGVmaW5lZCcgfHwgX19STl9XRUJHTF9fID8gRnVybmFjZVRlc3RTaGFkZXJGcmFnbWVudF8gOiB1bmRlZmluZWQ7XG5jb25zdCBGdXJuYWNlVGVzdFNoYWRlclZlcnRleCA9XG4gIHR5cGVvZiBfX1JOX1dFQkdMX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR0xfXyA/IEZ1cm5hY2VUZXN0U2hhZGVyVmVydGV4XyA6IHVuZGVmaW5lZDtcblxuLyoqXG4gKiBNYXRlcmlhbCBjb250ZW50IGZvciBmdXJuYWNlIHRlc3QgcmVuZGVyaW5nLlxuICogVGhpcyBtYXRlcmlhbCBpcyB1c2VkIGZvciB0ZXN0aW5nIFBCUiAoUGh5c2ljYWxseSBCYXNlZCBSZW5kZXJpbmcpIG1hdGVyaWFsc1xuICogd2l0aCBjb250cm9sbGVkIGxpZ2h0aW5nIGNvbmRpdGlvbnMgc2ltaWxhciB0byBhIGZ1cm5hY2UgdGVzdCBlbnZpcm9ubWVudC5cbiAqL1xuZXhwb3J0IGNsYXNzIEZ1cm5hY2VUZXN0TWF0ZXJpYWxDb250ZW50IGV4dGVuZHMgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQge1xuICBzdGF0aWMgbW9kZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ21vZGUnIH0pO1xuICBzdGF0aWMgZGVidWdWaWV3ID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnZGVidWdWaWV3JyB9KTtcbiAgc3RhdGljIGdfdHlwZSA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2dfdHlwZScgfSk7XG4gIHN0YXRpYyBkaXNhYmxlX2ZyZXNuZWwgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdkaXNhYmxlX2ZyZXNuZWwnIH0pO1xuICBzdGF0aWMgZjAgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdmMCcgfSk7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgRnVybmFjZVRlc3RNYXRlcmlhbENvbnRlbnQgaW5zdGFuY2UuXG4gICAqXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBtYXRlcmlhbE5hbWUgLSBUaGUgbmFtZSBpZGVudGlmaWVyIGZvciB0aGlzIG1hdGVyaWFsXG4gICAqL1xuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSwgbWF0ZXJpYWxOYW1lOiBzdHJpbmcpIHtcbiAgICBzdXBlcihtYXRlcmlhbE5hbWUsIHt9LCBGdXJuYWNlVGVzdFNoYWRlclZlcnRleCwgRnVybmFjZVRlc3RTaGFkZXJGcmFnbWVudCwgZW5naW5lKTtcblxuICAgIGNvbnN0IHNoYWRlclNlbWFudGljc0luZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdID0gW1xuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ2RlYnVnVmlldycsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnZGlzYWJsZV9mcmVzbmVsJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdmMCcsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDEpLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnZ190eXBlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMyxcbiAgICAgICAgdmFsdWVTdGVwOiAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdtb2RlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogU2NhbGFyLmZyb21Db3B5TnVtYmVyKDApLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMSxcbiAgICAgICAgdmFsdWVTdGVwOiAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdzY3JlZW5JbmZvJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGlzSGlkZGVuSW5FZGl0b3I6IHRydWUsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMi5mcm9tQ29weUFycmF5MihbMCwgMF0pLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogTnVtYmVyLk1BWF9TQUZFX0lOVEVHRVIsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ21ldGFsbGljUm91Z2huZXNzRmFjdG9yJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5GbG9hdCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjMixcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogVmVjdG9yMi5mcm9tQ29weUFycmF5MihbMSwgMV0pLFxuICAgICAgICBtaW46IDAsXG4gICAgICAgIG1heDogMixcbiAgICAgICAgdmFsdWVTdGVwOiAwLjAwMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnbWV0YWxsaWNSb3VnaG5lc3NUZXh0dXJlJyxcbiAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5JbnQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlRleHR1cmUyRCxcbiAgICAgICAgc3RhZ2U6IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXIsXG4gICAgICAgIGluaXRpYWxWYWx1ZTogWzEsIGVuZ2luZS5kdW1teVRleHR1cmVzLmR1bW15V2hpdGVUZXh0dXJlXSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgfSxcbiAgICBdO1xuICAgIHRoaXMuc2V0U2hhZGVyU2VtYW50aWNzSW5mb0FycmF5KHNoYWRlclNlbWFudGljc0luZm9BcnJheSk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLGdDQUFnQztBQUN2QyxPQUFPLDhCQUE4QjtBQUNyQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDRCQUE0QjtBQUVyQyxTQUFTLGtCQUFrQjtBQUMzQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxlQUFlO0FBRXhCLFNBQVMsK0JBQStCO0FBR3hDLElBQU0sNEJBQ0osT0FBTyxpQkFBaUIsZUFBZSxlQUFlLDZCQUE2QjtBQUNyRixJQUFNLDBCQUNKLE9BQU8saUJBQWlCLGVBQWUsZUFBZSwyQkFBMkI7QUFPNUUsSUFBTSw2QkFBTixjQUF5Qyx3QkFBd0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQWF0RSxZQUFZLFFBQWdCLGNBQXNCO0FBQ2hELFVBQU0sY0FBYyxDQUFDLEdBQUcseUJBQXlCLDJCQUEyQixNQUFNO0FBRWxGLFVBQU0sMkJBQWtEO0FBQUEsTUFDdEQ7QUFBQSxRQUNFLFVBQVU7QUFBQSxRQUNWLGVBQWUsY0FBYztBQUFBLFFBQzdCLGlCQUFpQixnQkFBZ0I7QUFBQSxRQUNqQyxPQUFPLFdBQVc7QUFBQSxRQUNsQixjQUFjLE9BQU8sZUFBZSxDQUFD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
