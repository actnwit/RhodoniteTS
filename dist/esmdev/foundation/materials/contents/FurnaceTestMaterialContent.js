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
  /**
   * Sets internal rendering parameters to GPU for WebGL per material.
   * This method configures shader uniforms including matrices, camera information,
   * and lighting data required for furnace test rendering.
   *
   * @param params - The rendering parameters object
   * @param params.engine - The engine instance
   * @param params.material - The material instance being rendered
   * @param params.shaderProgram - The WebGL shader program to configure
   * @param params.firstTime - Whether this is the first time setting up this shader program
   * @param params.args - WebGL rendering arguments containing matrices, camera, and lighting data
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial({
    engine,
    material,
    shaderProgram,
    firstTime,
    args
  }) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvbnRlbnRzL0Z1cm5hY2VUZXN0TWF0ZXJpYWxDb250ZW50LnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgRnVybmFjZVRlc3RTaGFkZXJGcmFnbWVudF8gZnJvbSAnLi4vLi4vLi4vd2ViZ2wvc2hhZGVyaXR5X3NoYWRlcnMvRnVybmFjZVRlc3RTaGFkZXIvRnVybmFjZVRlc3RTaGFkZXIuZnJhZyc7XG5pbXBvcnQgRnVybmFjZVRlc3RTaGFkZXJWZXJ0ZXhfIGZyb20gJy4uLy4uLy4uL3dlYmdsL3NoYWRlcml0eV9zaGFkZXJzL0Z1cm5hY2VUZXN0U2hhZGVyL0Z1cm5hY2VUZXN0U2hhZGVyLnZlcnQnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJpbmdBcmdXZWJHTCB9IGZyb20gJy4uLy4uLy4uL3dlYmdsL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBTaGFkZXJTZW1hbnRpY3NDbGFzcyB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFNoYWRlclR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJUeXBlJztcbmltcG9ydCB7IFNjYWxhciB9IGZyb20gJy4uLy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tICcuLi8uLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IH0gZnJvbSAnLi4vY29yZS9BYnN0cmFjdE1hdGVyaWFsQ29udGVudCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vY29yZS9NYXRlcmlhbCc7XG5cbi8vIFNoYWRlcnMgb2YgYSBiYWNrZW5kIGV4Y2x1ZGVkIGF0IGJ1aWxkIHRpbWUgKHNlZSBzcmMvYmFja2VuZEZsYWdzLmQudHMpIGFyZSBkcm9wcGVkIGJ5IHRoZSBidW5kbGVyLlxuY29uc3QgRnVybmFjZVRlc3RTaGFkZXJGcmFnbWVudCA9XG4gIHR5cGVvZiBfX1JOX1dFQkdMX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR0xfXyA/IEZ1cm5hY2VUZXN0U2hhZGVyRnJhZ21lbnRfIDogdW5kZWZpbmVkO1xuY29uc3QgRnVybmFjZVRlc3RTaGFkZXJWZXJ0ZXggPVxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBGdXJuYWNlVGVzdFNoYWRlclZlcnRleF8gOiB1bmRlZmluZWQ7XG5cbi8qKlxuICogTWF0ZXJpYWwgY29udGVudCBmb3IgZnVybmFjZSB0ZXN0IHJlbmRlcmluZy5cbiAqIFRoaXMgbWF0ZXJpYWwgaXMgdXNlZCBmb3IgdGVzdGluZyBQQlIgKFBoeXNpY2FsbHkgQmFzZWQgUmVuZGVyaW5nKSBtYXRlcmlhbHNcbiAqIHdpdGggY29udHJvbGxlZCBsaWdodGluZyBjb25kaXRpb25zIHNpbWlsYXIgdG8gYSBmdXJuYWNlIHRlc3QgZW52aXJvbm1lbnQuXG4gKi9cbmV4cG9ydCBjbGFzcyBGdXJuYWNlVGVzdE1hdGVyaWFsQ29udGVudCBleHRlbmRzIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IHtcbiAgc3RhdGljIG1vZGUgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdtb2RlJyB9KTtcbiAgc3RhdGljIGRlYnVnVmlldyA9IG5ldyBTaGFkZXJTZW1hbnRpY3NDbGFzcyh7IHN0cjogJ2RlYnVnVmlldycgfSk7XG4gIHN0YXRpYyBnX3R5cGUgPSBuZXcgU2hhZGVyU2VtYW50aWNzQ2xhc3MoeyBzdHI6ICdnX3R5cGUnIH0pO1xuICBzdGF0aWMgZGlzYWJsZV9mcmVzbmVsID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnZGlzYWJsZV9mcmVzbmVsJyB9KTtcbiAgc3RhdGljIGYwID0gbmV3IFNoYWRlclNlbWFudGljc0NsYXNzKHsgc3RyOiAnZjAnIH0pO1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IEZ1cm5hY2VUZXN0TWF0ZXJpYWxDb250ZW50IGluc3RhbmNlLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOYW1lIC0gVGhlIG5hbWUgaWRlbnRpZmllciBmb3IgdGhpcyBtYXRlcmlhbFxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsTmFtZTogc3RyaW5nKSB7XG4gICAgc3VwZXIobWF0ZXJpYWxOYW1lLCB7fSwgRnVybmFjZVRlc3RTaGFkZXJWZXJ0ZXgsIEZ1cm5hY2VUZXN0U2hhZGVyRnJhZ21lbnQsIGVuZ2luZSk7XG5cbiAgICBjb25zdCBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXSA9IFtcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdkZWJ1Z1ZpZXcnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkludCxcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgICAgICBzdGFnZTogU2hhZGVyVHlwZS5QaXhlbFNoYWRlcixcbiAgICAgICAgaW5pdGlhbFZhbHVlOiBTY2FsYXIuZnJvbUNvcHlOdW1iZXIoMCksXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiAxLFxuICAgICAgICB2YWx1ZVN0ZXA6IDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ2Rpc2FibGVfZnJlc25lbCcsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnZjAnLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigxKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ2dfdHlwZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDMsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnbW9kZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFNjYWxhci5mcm9tQ29weU51bWJlcigwKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDEsXG4gICAgICAgIHZhbHVlU3RlcDogMSxcbiAgICAgIH0sXG4gICAgICB7XG4gICAgICAgIHNlbWFudGljOiAnc2NyZWVuSW5mbycsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpc0hpZGRlbkluRWRpdG9yOiB0cnVlLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjIuZnJvbUNvcHlBcnJheTIoWzAsIDBdKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IE51bWJlci5NQVhfU0FGRV9JTlRFR0VSLFxuICAgICAgICB2YWx1ZVN0ZXA6IDAuMDAxLFxuICAgICAgfSxcbiAgICAgIHtcbiAgICAgICAgc2VtYW50aWM6ICdtZXRhbGxpY1JvdWdobmVzc0ZhY3RvcicsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzIsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFZlY3RvcjIuZnJvbUNvcHlBcnJheTIoWzEsIDFdKSxcbiAgICAgICAgbWluOiAwLFxuICAgICAgICBtYXg6IDIsXG4gICAgICAgIHZhbHVlU3RlcDogMC4wMDEsXG4gICAgICB9LFxuICAgICAge1xuICAgICAgICBzZW1hbnRpYzogJ21ldGFsbGljUm91Z2huZXNzVGV4dHVyZScsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuSW50LFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5UZXh0dXJlMkQsXG4gICAgICAgIHN0YWdlOiBTaGFkZXJUeXBlLlBpeGVsU2hhZGVyLFxuICAgICAgICBpbml0aWFsVmFsdWU6IFsxLCBlbmdpbmUuZHVtbXlUZXh0dXJlcy5kdW1teVdoaXRlVGV4dHVyZV0sXG4gICAgICAgIG1pbjogMCxcbiAgICAgICAgbWF4OiBOdW1iZXIuTUFYX1NBRkVfSU5URUdFUixcbiAgICAgIH0sXG4gICAgXTtcbiAgICB0aGlzLnNldFNoYWRlclNlbWFudGljc0luZm9BcnJheShzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgaW50ZXJuYWwgcmVuZGVyaW5nIHBhcmFtZXRlcnMgdG8gR1BVIGZvciBXZWJHTCBwZXIgbWF0ZXJpYWwuXG4gICAqIFRoaXMgbWV0aG9kIGNvbmZpZ3VyZXMgc2hhZGVyIHVuaWZvcm1zIGluY2x1ZGluZyBtYXRyaWNlcywgY2FtZXJhIGluZm9ybWF0aW9uLFxuICAgKiBhbmQgbGlnaHRpbmcgZGF0YSByZXF1aXJlZCBmb3IgZnVybmFjZSB0ZXN0IHJlbmRlcmluZy5cbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIFRoZSByZW5kZXJpbmcgcGFyYW1ldGVycyBvYmplY3RcbiAgICogQHBhcmFtIHBhcmFtcy5lbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBwYXJhbXMubWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWwgaW5zdGFuY2UgYmVpbmcgcmVuZGVyZWRcbiAgICogQHBhcmFtIHBhcmFtcy5zaGFkZXJQcm9ncmFtIC0gVGhlIFdlYkdMIHNoYWRlciBwcm9ncmFtIHRvIGNvbmZpZ3VyZVxuICAgKiBAcGFyYW0gcGFyYW1zLmZpcnN0VGltZSAtIFdoZXRoZXIgdGhpcyBpcyB0aGUgZmlyc3QgdGltZSBzZXR0aW5nIHVwIHRoaXMgc2hhZGVyIHByb2dyYW1cbiAgICogQHBhcmFtIHBhcmFtcy5hcmdzIC0gV2ViR0wgcmVuZGVyaW5nIGFyZ3VtZW50cyBjb250YWluaW5nIG1hdHJpY2VzLCBjYW1lcmEsIGFuZCBsaWdodGluZyBkYXRhXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJNYXRlcmlhbCh7XG4gICAgZW5naW5lLFxuICAgIG1hdGVyaWFsLFxuICAgIHNoYWRlclByb2dyYW0sXG4gICAgZmlyc3RUaW1lLFxuICAgIGFyZ3MsXG4gIH06IHtcbiAgICBlbmdpbmU6IEVuZ2luZTtcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWw7XG4gICAgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtO1xuICAgIGZpcnN0VGltZTogYm9vbGVhbjtcbiAgICBhcmdzOiBSZW5kZXJpbmdBcmdXZWJHTDtcbiAgfSkge1xuICAgIC8vIFBhcmFtZXRlcnMgYXJlIHVwbG9hZGVkIHRocm91Z2ggdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUuXG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLGdDQUFnQztBQUN2QyxPQUFPLDhCQUE4QjtBQUVyQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLDRCQUE0QjtBQUVyQyxTQUFTLGtCQUFrQjtBQUMzQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxlQUFlO0FBRXhCLFNBQVMsK0JBQStCO0FBSXhDLElBQU0sNEJBQ0osT0FBTyxpQkFBaUIsZUFBZSxlQUFlLDZCQUE2QjtBQUNyRixJQUFNLDBCQUNKLE9BQU8saUJBQWlCLGVBQWUsZUFBZSwyQkFBMkI7QUFPNUUsSUFBTSw2QkFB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
