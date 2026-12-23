// src/foundation/materials/core/AbstractMaterialContent.ts
import ShaderityModule from "../../../_deps/shaderity.js";
import { RnObject } from "../../core/RnObject.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { ShaderType } from "../../definitions/ShaderType.js";
import { MutableVector2 } from "../../math/MutableVector2.js";
import { MutableVector4 } from "../../math/MutableVector4.js";
import { Logger } from "../../misc/Logger.js";
import { ShaderityUtilityWebGL as ShaderityUtilityWebGL_ } from "./ShaderityUtilityWebGL.js";
import { ShaderityUtilityWebGPU as ShaderityUtilityWebGPU_ } from "./ShaderityUtilityWebGPU.js";
var ShaderityUtilityWebGL = typeof __RN_WEBGL__ === "undefined" || __RN_WEBGL__ ? ShaderityUtilityWebGL_ : void 0;
var ShaderityUtilityWebGPU = typeof __RN_WEBGPU__ === "undefined" || __RN_WEBGPU__ ? ShaderityUtilityWebGPU_ : void 0;
var Shaderity = ShaderityModule.default || ShaderityModule;
var _AbstractMaterialContent = class _AbstractMaterialContent extends RnObject {
  /**
   * Constructs a new AbstractMaterialContent instance.
   * @param materialName - The unique name identifier for this material
   * @param options - Configuration options for the material
   * @param options.isMorphing - Whether this material supports morph target animation
   * @param options.isSkinning - Whether this material supports skeletal animation
   * @param options.isLighting - Whether this material supports lighting calculations
   * @param vertexShaderityObject - Optional vertex shader object
   * @param pixelShaderityObject - Optional pixel shader object
   * @param engine - Optional engine instance for proper shader caching
   */
  constructor(materialName, { isMorphing = false, isSkinning = false, isLighting = false } = {}, vertexShaderityObject, pixelShaderityObject, engine) {
    super();
    this.wr = [];
    this.Fr = "";
    this.shaderType = ShaderType.VertexAndPixelShader;
    this.Cr = "";
    this.Ar = "";
    this.vr = materialName;
    if (engine) {
      this._engine = engine;
    }
    this._q = isMorphing;
    this.Br = isSkinning;
    this.sq = isLighting;
    this.Hr = _AbstractMaterialContent.Gr++;
    this.setVertexShaderityObject(vertexShaderityObject, engine);
    this.setPixelShaderityObject(pixelShaderityObject, engine);
  }
  /**
   * Whether draws of this material can be batched into one multi-draw call.
   * Material contents that set per-primitive uniforms in the per-primitive hook
   * must override this to false.
   */
  get isMultiDrawCompatible() {
    return true;
  }
  /**
   * Gets the vertex shaderity object map for a specific engine.
   * Creates the map if it doesn't exist.
   */
  static Dr(engineUid) {
    let map = _AbstractMaterialContent.xr.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.xr.set(engineUid, map);
    }
    return map;
  }
  /**
   * Gets the pixel shaderity object map for a specific engine.
   * Creates the map if it doesn't exist.
   */
  static Er(engineUid) {
    let map = _AbstractMaterialContent.yr.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.yr.set(engineUid, map);
    }
    return map;
  }
  /**
   * Gets the reflected shader semantics info map for a specific engine.
   * Creates the map if it doesn't exist.
   */
  static Ir(engineUid) {
    let map = _AbstractMaterialContent.zr.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.zr.set(engineUid, map);
    }
    return map;
  }
  /**
   * Sets the vertex shader object for this material.
   * @param vertexShaderityObject - The vertex shader object to set
   * @param engine - Optional engine instance (uses this._engine if not provided)
   */
  setVertexShaderityObject(vertexShaderityObject, engine) {
    if (vertexShaderityObject) {
      const engineToUse = engine != null ? engine : this._engine;
      if (engineToUse) {
        const map = _AbstractMaterialContent.Dr(engineToUse.objectUID);
        map.set(this.vr, vertexShaderityObject);
      }
    }
  }
  /**
   * Sets the pixel shader object for this material.
   * @param pixelShaderityObject - The pixel shader object to set
   * @param engine - Optional engine instance (uses this._engine if not provided)
   */
  setPixelShaderityObject(pixelShaderityObject, engine) {
    if (pixelShaderityObject) {
      const engineToUse = engine != null ? engine : this._engine;
      if (engineToUse) {
        const map = _AbstractMaterialContent.Er(engineToUse.objectUID);
        map.set(this.vr, pixelShaderityObject);
      }
    }
  }
  /**
   * Generates a unique variant name for this material based on its shader semantics.
   * This name is used to differentiate materials with different semantic configurations.
   */
  makeMaterialSemanticsVariantName() {
    let semantics = "";
    for (const semantic of this.wr) {
      semantics += `${semantic.semantic}_`;
    }
    this.Ar = `semanticsVariation_${semantics}`;
    this.Cr = `${this.vr}_${this.Ar}`;
  }
  /**
   * Gets the material semantics variant name for this material.
   * This is the full identifier combining material name and variation identifier.
   * @returns The unique variant name string
   */
  getMaterialSemanticsVariantName() {
    return this.Cr;
  }
  /**
   * Gets the material variation identifier (without the base material name).
   * This represents only the parameter variation part of the material type.
   * @returns The variation identifier string
   */
  getMaterialVariationIdentifier() {
    return this.Ar;
  }
  /**
   * Gets the base material name (e.g., "PbrUber", "ClassicUber").
   * Double trailing underscores are removed for cleaner display.
   * @returns The base material name string
   */
  getBaseMaterialName() {
    return this.vr.replace(/__$/, "");
  }
  /**
   * Gets the vertex shader object associated with this material.
   * @returns The vertex shader object or undefined if not set
   */
  get vertexShaderityObject() {
    if (this._engine) {
      const map = _AbstractMaterialContent.Dr(this._engine.objectUID);
      return map.get(this.vr);
    }
    return void 0;
  }
  /**
   * Gets the pixel shader object associated with this material.
   * @returns The pixel shader object or undefined if not set
   */
  get pixelShaderityObject() {
    if (this._engine) {
      const map = _AbstractMaterialContent.Er(this._engine.objectUID);
      return map.get(this.vr);
    }
    return void 0;
  }
  /**
   * Gets the shader definitions string for this material.
   * @returns The definitions string
   */
  getDefinitions() {
    return this.Fr;
  }
  /**
   * Retrieves a material node by its unique identifier.
   * @param materialNodeUid - The unique identifier of the material node
   * @returns The material node instance
   */
  static getMaterialNode(materialNodeUid) {
    return _AbstractMaterialContent.materialNodes[materialNodeUid];
  }
  /**
   * Gets the shader semantics information array for this material.
   * @returns Array of shader semantics information
   */
  get _semanticsInfoArray() {
    return this.wr;
  }
  /**
   * Checks if this material supports skeletal animation.
   * @returns True if skinning is enabled
   */
  get isSkinning() {
    return this.Br;
  }
  /**
   * Checks if this material supports morph target animation.
   * @returns True if morphing is enabled
   */
  get isMorphing() {
    return this._q;
  }
  /**
   * Checks if this material supports lighting calculations.
   * @returns True if lighting is enabled
   */
  get isLighting() {
    return this.sq;
  }
  /**
   * Sets the shader semantics information array for this material.
   *
   * A semantic name may arrive more than once: a custom shader can reflect a
   * parameter from its own `// #param` declaration while the material factory
   * declares the same parameter explicitly (for example, the raymarching
   * Uniform nodes). The material's field maps and the buffer view accessors are
   * keyed by the semantic name, so a duplicate leaves a JS-side field pointing
   * at another parameter's memory while the shader reads the first entry's
   * slot, and `setParameter` then updates a value no shader reads. Keep a single
   * definition per semantic: the later definition wins (the explicit factory
   * one over the reflected one) at the position of its first appearance.
   *
   * @param shaderSemanticsInfoArray - Array of shader semantics information to set
   */
  setShaderSemanticsInfoArray(shaderSemanticsInfoArray) {
    const uniqueInfoArray = /* @__PURE__ */ new Map();
    for (const info of shaderSemanticsInfoArray) {
      uniqueInfoArray.set(info.semantic, info);
    }
    const infoArray = [];
    for (const info of uniqueInfoArray.values()) {
      infoArray.push(info);
    }
    const withTextureSlot = (index, slot) => {
      const info = infoArray[index];
      const initialValue = info.initialValue.concat();
      initialValue[0] = slot;
      infoArray[index] = { ...info, initialValue };
    };
    const existingTextureSlotIndices = /* @__PURE__ */ new Set();
    existingTextureSlotIndices.add(0);
    infoArray.forEach((info, index) => {
      if (CompositionType.isTexture(info.compositionType)) {
        const textureSlotIndex = info.initialValue[0];
        if (textureSlotIndex >= 0) {
          if (existingTextureSlotIndices.has(textureSlotIndex)) {
            withTextureSlot(index, -1);
          } else {
            existingTextureSlotIndices.add(textureSlotIndex);
          }
        }
      }
    });
    infoArray.forEach((info, index) => {
      if (CompositionType.isTexture(info.compositionType)) {
        const textureSlotIndex = info.initialValue[0];
        if (textureSlotIndex < 0) {
          let newTextureSlotIndex = -1;
          for (let i = 1; i < 32; i++) {
            if (!existingTextureSlotIndices.has(i)) {
              newTextureSlotIndex = i;
              break;
            }
          }
          if (newTextureSlotIndex === -1) {
            Logger.default.warn(
              `All texture slots (1-31) are occupied. Cannot assign a valid slot for semantic "${info.semantic}". This may cause rendering issues.`
            );
          }
          withTextureSlot(index, newTextureSlotIndex);
          existingTextureSlotIndices.add(newTextureSlotIndex);
        }
      }
    });
    this.wr = infoArray;
    this.makeMaterialSemanticsVariantName();
  }
  /**
   * Sets the index of the primitive among the primitives with morph targets (`u_currentPrimitiveIdx`), with which
   * the WebGL2 vertex shader reads the morph offsets and weights of the primitive.
   * Does nothing unless this material content is morphing and the primitive has morph targets.
   * @param engine - The engine
   * @param shaderProgram - The WebGL shader program
   * @param primitive - The primitive to be drawn
   */
  setMorphInfo(engine, shaderProgram, primitive) {
    if (!this._q) {
      return;
    }
    if (primitive.targets.length === 0) {
      return;
    }
    const primitiveIdx = primitive.constructor.getPrimitiveIdxHasMorph(primitive.primitiveUid);
    engine.webglResourceRepository.setUniformValue(shaderProgram, "currentPrimitiveIdx", true, primitiveIdx);
  }
  /**
   * Sets internal setting parameters to GPU for WebGL per shader program.
   * This method should be overridden by derived classes to provide specific parameter handling.
   * @param params - Object containing material, shader program, firstTime flag, and rendering arguments
   */
  _setInternalSettingParametersToGpuWebGLPerShaderProgram(_params) {
  }
  /**
   * Sets internal setting parameters to GPU for WebGL per material.
   * This method should be overridden by derived classes to provide specific parameter handling.
   * @param params - Object containing material, shader program, firstTime flag, and rendering arguments
   */
  _setInternalSettingParametersToGpuWebGLPerMaterial(_params) {
  }
  /**
   * Sets internal setting parameters to GPU for WebGL per primitive.
   * This method should be overridden by derived classes to provide specific parameter handling.
   * @param params - Object containing material, shader program, firstTime flag, and rendering arguments
   */
  _setInternalSettingParametersToGpuWebGLPerPrimitive(_params) {
  }
  /**
   * Sets internal setting parameters to GPU for WebGPU.
   * This method should be overridden by derived classes to provide specific parameter handling.
   * @param params - Object containing material and WebGPU rendering arguments
   */
  _setInternalSettingParametersToGpuWebGpu(_params) {
  }
  /**
   * Gets the shader definition string for this material.
   * This method should be overridden by derived classes to provide specific definitions.
   * @returns Empty string by default
   */
  getDefinition() {
    return "";
  }
  /**
   * Performs shader reflection to extract semantics information from vertex and pixel shaders.
   * @param vertexShader - The vertex shader object for WebGL
   * @param pixelShader - The pixel shader object for WebGL
   * @param vertexShaderWebGpu - The vertex shader object for WebGPU
   * @param pixelShaderWebGpu - The pixel shader object for WebGPU
   * @param definitions - Array of shader definitions
   * @returns Array of shader semantics information
   */
  doShaderReflection(engine, vertexShader, pixelShader, vertexShaderWebGpu, pixelShaderWebGpu, definitions) {
    this._engine = engine;
    const definitionsStr = definitions.join("");
    const reflectedMap = _AbstractMaterialContent.Ir(engine.objectUID);
    const reflectedShaderSemanticsInfoArray = reflectedMap.get(this.vr + definitionsStr);
    if (reflectedShaderSemanticsInfoArray != null) {
      return reflectedShaderSemanticsInfoArray.concat();
    }
    let preprocessedVertexShaderData;
    let preprocessedPixelShaderData;
    if (engine.renderBackend === RenderBackend.WebGPU) {
      const preprocessedVertexShader = Shaderity.processPragma(vertexShaderWebGpu, false, definitions);
      const preprocessedPixelShader = Shaderity.processPragma(pixelShaderWebGpu, false, definitions);
      preprocessedVertexShaderData = ShaderityUtilityWebGPU.getShaderDataReflection(engine, preprocessedVertexShader);
      preprocessedPixelShaderData = ShaderityUtilityWebGPU.getShaderDataReflection(engine, preprocessedPixelShader);
      const vertexShaderData = ShaderityUtilityWebGPU.getShaderDataReflection(engine, vertexShaderWebGpu);
      const pixelShaderData = ShaderityUtilityWebGPU.getShaderDataReflection(engine, pixelShaderWebGpu);
      this.setVertexShaderityObject(vertexShaderData.shaderityObject, engine);
      this.setPixelShaderityObject(pixelShaderData.shaderityObject, engine);
    } else {
      const preprocessedVertexShader = Shaderity.processPragma(vertexShader, true, definitions);
      const preprocessedPixelShader = Shaderity.processPragma(pixelShader, true, definitions);
      preprocessedVertexShaderData = ShaderityUtilityWebGL.getShaderDataReflection(engine, preprocessedVertexShader);
      preprocessedPixelShaderData = ShaderityUtilityWebGL.getShaderDataReflection(engine, preprocessedPixelShader);
      const vertexShaderData = ShaderityUtilityWebGL.getShaderDataReflection(engine, vertexShader);
      const pixelShaderData = ShaderityUtilityWebGL.getShaderDataReflection(engine, pixelShader);
      this.setVertexShaderityObject(vertexShaderData.shaderityObject, engine);
      this.setPixelShaderityObject(pixelShaderData.shaderityObject, engine);
    }
    const shaderSemanticsInfoArray = [];
    for (const vertexShaderSemanticsInfo of preprocessedVertexShaderData.shaderSemanticsInfoArray) {
      vertexShaderSemanticsInfo.stage = ShaderType.VertexShader;
      shaderSemanticsInfoArray.push(vertexShaderSemanticsInfo);
    }
    for (const pixelShaderSemanticsInfo of preprocessedPixelShaderData.shaderSemanticsInfoArray) {
      const foundShaderSemanticsInfo = shaderSemanticsInfoArray.find((vertexInfo) => {
        if (vertexInfo.semantic === pixelShaderSemanticsInfo.semantic) {
          return true;
        }
        return false;
      });
      if (foundShaderSemanticsInfo) {
        foundShaderSemanticsInfo.stage = ShaderType.VertexAndPixelShader;
      } else {
        pixelShaderSemanticsInfo.stage = ShaderType.PixelShader;
        shaderSemanticsInfoArray.push(pixelShaderSemanticsInfo);
      }
    }
    reflectedMap.set(this.vr + definitionsStr, shaderSemanticsInfoArray);
    return shaderSemanticsInfoArray.concat();
  }
  /**
   * Cleans up static caches for a specific Engine instance.
   * This should be called when the Engine is destroyed to prevent stale references.
   *
   * @param engine - The Engine instance being destroyed
   * @internal Called from Engine.destroy()
   */
  static _cleanupForEngine(engine) {
    _AbstractMaterialContent.xr.delete(engine.objectUID);
    _AbstractMaterialContent.yr.delete(engine.objectUID);
    _AbstractMaterialContent.zr.delete(engine.objectUID);
  }
};
_AbstractMaterialContent.materialNodes = [];
_AbstractMaterialContent.Jr = MutableVector4.zero();
_AbstractMaterialContent.Kr = MutableVector2.zero();
_AbstractMaterialContent.Gr = 0;
/** Shader caches managed per-Engine. Key is Engine.objectUID */
_AbstractMaterialContent.xr = /* @__PURE__ */ new Map();
_AbstractMaterialContent.yr = /* @__PURE__ */ new Map();
_AbstractMaterialContent.zr = /* @__PURE__ */ new Map();
var AbstractMaterialContent = _AbstractMaterialContent;
export {
  AbstractMaterialContent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCBTaGFkZXJpdHlNb2R1bGUsIHsgdHlwZSBTaGFkZXJpdHlPYmplY3QgfSBmcm9tICdzaGFkZXJpdHknO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFNoYWRlclR5cGUsIHR5cGUgU2hhZGVyVHlwZUVudW0gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJUeXBlJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlVmVjdG9yMic7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IFNoYWRlcml0eVV0aWxpdHlXZWJHTCBhcyBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfIH0gZnJvbSAnLi9TaGFkZXJpdHlVdGlsaXR5V2ViR0wnO1xuaW1wb3J0IHsgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSBhcyBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVXyB9IGZyb20gJy4vU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSc7XG5cbi8vIEEgYmFja2VuZCBleGNsdWRlZCBhdCBidWlsZCB0aW1lIChzZWUgc3JjL2JhY2tlbmRGbGFncy5kLnRzKSBpcyBkcm9wcGVkIGJ5IHRoZSBidW5kbGVyLlxuY29uc3QgU2hhZGVyaXR5VXRpbGl0eVdlYkdMID0gKFxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfIDogdW5kZWZpbmVkXG4pIGFzIHR5cGVvZiBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfO1xuY29uc3QgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSA9IChcbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVXyA6IHVuZGVmaW5lZFxuKSBhcyB0eXBlb2YgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVV87XG5cbmNvbnN0IFNoYWRlcml0eSA9IChTaGFkZXJpdHlNb2R1bGUgYXMgYW55KS5kZWZhdWx0IHx8IFNoYWRlcml0eU1vZHVsZTtcblxudHlwZSBNYXRlcmlhbE5vZGVVSUQgPSBudW1iZXI7XG5cbi8qKlxuICogQWJzdHJhY3QgYmFzZSBjbGFzcyBmb3IgbWF0ZXJpYWwgY29udGVudCB0aGF0IHByb3ZpZGVzIGNvbW1vbiBmdW5jdGlvbmFsaXR5IGZvciBtYXRlcmlhbCByZW5kZXJpbmcuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgc2hhZGVyIHNlbWFudGljcywgcmVuZGVyaW5nIHNldHVwLCBhbmQgR1BVIHBhcmFtZXRlciBtYW5hZ2VtZW50IGZvciBtYXRlcmlhbHMuXG4gKi9cbmV4cG9ydCBhYnN0cmFjdCBjbGFzcyBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCBleHRlbmRzIFJuT2JqZWN0IHtcbiAgLyoqXG4gICAqIFdoZXRoZXIgZHJhd3Mgb2YgdGhpcyBtYXRlcmlhbCBjYW4gYmUgYmF0Y2hlZCBpbnRvIG9uZSBtdWx0aS1kcmF3IGNhbGwuXG4gICAqIE1hdGVyaWFsIGNvbnRlbnRzIHRoYXQgc2V0IHBlci1wcmltaXRpdmUgdW5pZm9ybXMgaW4gdGhlIHBlci1wcmltaXRpdmUgaG9va1xuICAgKiBtdXN0IG92ZXJyaWRlIHRoaXMgdG8gZmFsc2UuXG4gICAqL1xuICBnZXQgaXNNdWx0aURyYXdDb21wYXRpYmxlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJvdGVjdGVkIF9fc2VtYW50aWNzOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10gPSBbXTtcbiAgc3RhdGljIG1hdGVyaWFsTm9kZXM6IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50W10gPSBbXTtcbiAgcHJvdGVjdGVkIF9fbWF0ZXJpYWxOYW1lOiBzdHJpbmc7XG5cbiAgLyoqIFRoZSBlbmdpbmUgaW5zdGFuY2UgdGhpcyBtYXRlcmlhbCBjb250ZW50IGlzIGFzc29jaWF0ZWQgd2l0aCAqL1xuICBwcm90ZWN0ZWQgX2VuZ2luZT86IEVuZ2luZTtcblxuICBwcm90ZWN0ZWQgX19kZWZpbml0aW9ucyA9ICcnO1xuICBwcm90ZWN0ZWQgc3RhdGljIF9fdG1wX3ZlY3RvcjQgPSBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gIHByb3RlY3RlZCBzdGF0aWMgX190bXBfdmVjdG9yMiA9IE11dGFibGVWZWN0b3IyLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2lzTW9ycGhpbmc6IGJvb2xlYW47XG4gIHByaXZhdGUgX19pc1NraW5uaW5nOiBib29sZWFuO1xuICBwcml2YXRlIF9faXNMaWdodGluZzogYm9vbGVhbjtcblxuICBwcml2YXRlIHN0YXRpYyBfX21hdGVyaWFsQ29udGVudENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsQ29udGVudFVpZDogbnVtYmVyO1xuXG4gIC8qKiBTaGFkZXIgY2FjaGVzIG1hbmFnZWQgcGVyLUVuZ2luZS4gS2V5IGlzIEVuZ2luZS5vYmplY3RVSUQgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX192ZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXBQZXJFbmdpbmU6IE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIFNoYWRlcml0eU9iamVjdD4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3BpeGVsU2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lOiBNYXA8bnVtYmVyLCBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19yZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXBQZXJFbmdpbmU6IE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIFNoYWRlclNlbWFudGljc0luZm9bXT4+ID1cbiAgICBuZXcgTWFwKCk7XG5cbiAgcHVibGljIHNoYWRlclR5cGU6IFNoYWRlclR5cGVFbnVtID0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcjtcblxuICBwcml2YXRlIF9fbWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSA9ICcnO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyID0gJyc7XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBzaGFkZXJpdHkgb2JqZWN0IG1hcCBmb3IgYSBzcGVjaWZpYyBlbmdpbmUuXG4gICAqIENyZWF0ZXMgdGhlIG1hcCBpZiBpdCBkb2Vzbid0IGV4aXN0LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRWZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXAoZW5naW5lVWlkOiBudW1iZXIpOiBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+IHtcbiAgICBsZXQgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX192ZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXBQZXJFbmdpbmUuZ2V0KGVuZ2luZVVpZCk7XG4gICAgaWYgKCFtYXApIHtcbiAgICAgIG1hcCA9IG5ldyBNYXAoKTtcbiAgICAgIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fdmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lLnNldChlbmdpbmVVaWQsIG1hcCk7XG4gICAgfVxuICAgIHJldHVybiBtYXA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwgc2hhZGVyaXR5IG9iamVjdCBtYXAgZm9yIGEgc3BlY2lmaWMgZW5naW5lLlxuICAgKiBDcmVhdGVzIHRoZSBtYXAgaWYgaXQgZG9lc24ndCBleGlzdC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0UGl4ZWxTaGFkZXJpdHlPYmplY3RNYXAoZW5naW5lVWlkOiBudW1iZXIpOiBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+IHtcbiAgICBsZXQgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5nZXQoZW5naW5lVWlkKTtcbiAgICBpZiAoIW1hcCkge1xuICAgICAgbWFwID0gbmV3IE1hcCgpO1xuICAgICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5zZXQoZW5naW5lVWlkLCBtYXApO1xuICAgIH1cbiAgICByZXR1cm4gbWFwO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJlZmxlY3RlZCBzaGFkZXIgc2VtYW50aWNzIGluZm8gbWFwIGZvciBhIHNwZWNpZmljIGVuZ2luZS5cbiAgICogQ3JlYXRlcyB0aGUgbWFwIGlmIGl0IGRvZXNuJ3QgZXhpc3QuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldFJlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcChlbmdpbmVVaWQ6IG51bWJlcik6IE1hcDxzdHJpbmcsIFNoYWRlclNlbWFudGljc0luZm9bXT4ge1xuICAgIGxldCBtYXAgPSBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3JlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcFBlckVuZ2luZS5nZXQoZW5naW5lVWlkKTtcbiAgICBpZiAoIW1hcCkge1xuICAgICAgbWFwID0gbmV3IE1hcCgpO1xuICAgICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19yZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXBQZXJFbmdpbmUuc2V0KGVuZ2luZVVpZCwgbWFwKTtcbiAgICB9XG4gICAgcmV0dXJuIG1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25zdHJ1Y3RzIGEgbmV3IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IGluc3RhbmNlLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOYW1lIC0gVGhlIHVuaXF1ZSBuYW1lIGlkZW50aWZpZXIgZm9yIHRoaXMgbWF0ZXJpYWxcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRoZSBtYXRlcmlhbFxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc01vcnBoaW5nIC0gV2hldGhlciB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIG1vcnBoIHRhcmdldCBhbmltYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMuaXNTa2lubmluZyAtIFdoZXRoZXIgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBza2VsZXRhbCBhbmltYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMuaXNMaWdodGluZyAtIFdoZXRoZXIgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBsaWdodGluZyBjYWxjdWxhdGlvbnNcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlcml0eU9iamVjdCAtIE9wdGlvbmFsIHZlcnRleCBzaGFkZXIgb2JqZWN0XG4gICAqIEBwYXJhbSBwaXhlbFNoYWRlcml0eU9iamVjdCAtIE9wdGlvbmFsIHBpeGVsIHNoYWRlciBvYmplY3RcbiAgICogQHBhcmFtIGVuZ2luZSAtIE9wdGlvbmFsIGVuZ2luZSBpbnN0YW5jZSBmb3IgcHJvcGVyIHNoYWRlciBjYWNoaW5nXG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBtYXRlcmlhbE5hbWU6IHN0cmluZyxcbiAgICB7IGlzTW9ycGhpbmcgPSBmYWxzZSwgaXNTa2lubmluZyA9IGZhbHNlLCBpc0xpZ2h0aW5nID0gZmFsc2UgfSA9IHt9LFxuICAgIHZlcnRleFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCxcbiAgICBwaXhlbFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCxcbiAgICBlbmdpbmU/OiBFbmdpbmVcbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxOYW1lID0gbWF0ZXJpYWxOYW1lO1xuXG4gICAgLy8gU2V0IGVuZ2luZSBpZiBwcm92aWRlZCAoaW1wb3J0YW50IGZvciBwcm9wZXIgc2hhZGVyIGNhY2hpbmcpXG4gICAgaWYgKGVuZ2luZSkge1xuICAgICAgdGhpcy5fZW5naW5lID0gZW5naW5lO1xuICAgIH1cblxuICAgIHRoaXMuX19pc01vcnBoaW5nID0gaXNNb3JwaGluZztcbiAgICB0aGlzLl9faXNTa2lubmluZyA9IGlzU2tpbm5pbmc7XG4gICAgdGhpcy5fX2lzTGlnaHRpbmcgPSBpc0xpZ2h0aW5nO1xuXG4gICAgdGhpcy5fX21hdGVyaWFsQ29udGVudFVpZCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fbWF0ZXJpYWxDb250ZW50Q291bnQrKztcblxuICAgIHRoaXMuc2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0KHZlcnRleFNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICB0aGlzLnNldFBpeGVsU2hhZGVyaXR5T2JqZWN0KHBpeGVsU2hhZGVyaXR5T2JqZWN0LCBlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZlcnRleCBzaGFkZXIgb2JqZWN0IGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyaXR5T2JqZWN0IC0gVGhlIHZlcnRleCBzaGFkZXIgb2JqZWN0IHRvIHNldFxuICAgKiBAcGFyYW0gZW5naW5lIC0gT3B0aW9uYWwgZW5naW5lIGluc3RhbmNlICh1c2VzIHRoaXMuX2VuZ2luZSBpZiBub3QgcHJvdmlkZWQpXG4gICAqL1xuICBwcm90ZWN0ZWQgc2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0KHZlcnRleFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCwgZW5naW5lPzogRW5naW5lKSB7XG4gICAgaWYgKHZlcnRleFNoYWRlcml0eU9iamVjdCkge1xuICAgICAgY29uc3QgZW5naW5lVG9Vc2UgPSBlbmdpbmUgPz8gdGhpcy5fZW5naW5lO1xuICAgICAgaWYgKGVuZ2luZVRvVXNlKSB7XG4gICAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwKGVuZ2luZVRvVXNlLm9iamVjdFVJRCk7XG4gICAgICAgIG1hcC5zZXQodGhpcy5fX21hdGVyaWFsTmFtZSwgdmVydGV4U2hhZGVyaXR5T2JqZWN0KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcGl4ZWwgc2hhZGVyIG9iamVjdCBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogQHBhcmFtIHBpeGVsU2hhZGVyaXR5T2JqZWN0IC0gVGhlIHBpeGVsIHNoYWRlciBvYmplY3QgdG8gc2V0XG4gICAqIEBwYXJhbSBlbmdpbmUgLSBPcHRpb25hbCBlbmdpbmUgaW5zdGFuY2UgKHVzZXMgdGhpcy5fZW5naW5lIGlmIG5vdCBwcm92aWRlZClcbiAgICovXG4gIHByb3RlY3RlZCBzZXRQaXhlbFNoYWRlcml0eU9iamVjdChwaXhlbFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCwgZW5naW5lPzogRW5naW5lKSB7XG4gICAgaWYgKHBpeGVsU2hhZGVyaXR5T2JqZWN0KSB7XG4gICAgICBjb25zdCBlbmdpbmVUb1VzZSA9IGVuZ2luZSA/PyB0aGlzLl9lbmdpbmU7XG4gICAgICBpZiAoZW5naW5lVG9Vc2UpIHtcbiAgICAgICAgY29uc3QgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19nZXRQaXhlbFNoYWRlcml0eU9iamVjdE1hcChlbmdpbmVUb1VzZS5vYmplY3RVSUQpO1xuICAgICAgICBtYXAuc2V0KHRoaXMuX19tYXRlcmlhbE5hbWUsIHBpeGVsU2hhZGVyaXR5T2JqZWN0KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdW5pcXVlIHZhcmlhbnQgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbCBiYXNlZCBvbiBpdHMgc2hhZGVyIHNlbWFudGljcy5cbiAgICogVGhpcyBuYW1lIGlzIHVzZWQgdG8gZGlmZmVyZW50aWF0ZSBtYXRlcmlhbHMgd2l0aCBkaWZmZXJlbnQgc2VtYW50aWMgY29uZmlndXJhdGlvbnMuXG4gICAqL1xuICBtYWtlTWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSgpIHtcbiAgICBsZXQgc2VtYW50aWNzID0gJyc7XG4gICAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiB0aGlzLl9fc2VtYW50aWNzKSB7XG4gICAgICBzZW1hbnRpY3MgKz0gYCR7c2VtYW50aWMuc2VtYW50aWN9X2A7IC8vJHtzZW1hbnRpYy5zdGFnZS5pbmRleH0gJHtzZW1hbnRpYy5jb21wb25lbnRUeXBlLmluZGV4fSAke3NlbWFudGljLmNvbXBvc2l0aW9uVHlwZS5pbmRleH0gJHtzZW1hbnRpYy5zb2xvRGF0dW19ICR7c2VtYW50aWMuaXNJbnRlcm5hbFNldHRpbmd9ICR7c2VtYW50aWMuYXJyYXlMZW5ndGh9ICR7c2VtYW50aWMubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZX1cXG5gO1xuICAgIH1cblxuICAgIC8vIFN0b3JlIHRoZSB2YXJpYXRpb24gaWRlbnRpZmllciBzZXBhcmF0ZWx5IChqdXN0IHRoZSBzZW1hbnRpY3MgdmFyaWF0aW9uIHBhcnQpXG4gICAgdGhpcy5fX21hdGVyaWFsVmFyaWF0aW9uSWRlbnRpZmllciA9IGBzZW1hbnRpY3NWYXJpYXRpb25fJHtzZW1hbnRpY3N9YDtcbiAgICAvLyBLZWVwIHRoZSBmdWxsIHZhcmlhbnQgbmFtZSBmb3IgYmFja3dhcmQgY29tcGF0aWJpbGl0eVxuICAgIHRoaXMuX19tYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lID0gYCR7dGhpcy5fX21hdGVyaWFsTmFtZX1fJHt0aGlzLl9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyfWA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgc2VtYW50aWNzIHZhcmlhbnQgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogVGhpcyBpcyB0aGUgZnVsbCBpZGVudGlmaWVyIGNvbWJpbmluZyBtYXRlcmlhbCBuYW1lIGFuZCB2YXJpYXRpb24gaWRlbnRpZmllci5cbiAgICogQHJldHVybnMgVGhlIHVuaXF1ZSB2YXJpYW50IG5hbWUgc3RyaW5nXG4gICAqL1xuICBnZXRNYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB2YXJpYXRpb24gaWRlbnRpZmllciAod2l0aG91dCB0aGUgYmFzZSBtYXRlcmlhbCBuYW1lKS5cbiAgICogVGhpcyByZXByZXNlbnRzIG9ubHkgdGhlIHBhcmFtZXRlciB2YXJpYXRpb24gcGFydCBvZiB0aGUgbWF0ZXJpYWwgdHlwZS5cbiAgICogQHJldHVybnMgVGhlIHZhcmlhdGlvbiBpZGVudGlmaWVyIHN0cmluZ1xuICAgKi9cbiAgZ2V0TWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGJhc2UgbWF0ZXJpYWwgbmFtZSAoZS5nLiwgXCJQYnJVYmVyXCIsIFwiQ2xhc3NpY1ViZXJcIikuXG4gICAqIERvdWJsZSB0cmFpbGluZyB1bmRlcnNjb3JlcyBhcmUgcmVtb3ZlZCBmb3IgY2xlYW5lciBkaXNwbGF5LlxuICAgKiBAcmV0dXJucyBUaGUgYmFzZSBtYXRlcmlhbCBuYW1lIHN0cmluZ1xuICAgKi9cbiAgZ2V0QmFzZU1hdGVyaWFsTmFtZSgpIHtcbiAgICAvLyBSZW1vdmUgZG91YmxlIHRyYWlsaW5nIHVuZGVyc2NvcmVzIG9ubHkgKGUuZy4sIFwiUGJyVWJlcl9fXCIgLT4gXCJQYnJVYmVyXCIpXG4gICAgLy8gQnV0IGtlZXAgc2luZ2xlIHRyYWlsaW5nIHVuZGVyc2NvcmUgKGUuZy4sIFwiUGJyVWJlcl9Tb21lTmFtZV9cIiBzdGF5cyBhcyBpcylcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsTmFtZS5yZXBsYWNlKC9fXyQvLCAnJyk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVydGV4IHNoYWRlciBvYmplY3QgYXNzb2NpYXRlZCB3aXRoIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggc2hhZGVyIG9iamVjdCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHZlcnRleFNoYWRlcml0eU9iamVjdCgpOiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9lbmdpbmUpIHtcbiAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwKHRoaXMuX2VuZ2luZS5vYmplY3RVSUQpO1xuICAgICAgcmV0dXJuIG1hcC5nZXQodGhpcy5fX21hdGVyaWFsTmFtZSk7XG4gICAgfVxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwgc2hhZGVyIG9iamVjdCBhc3NvY2lhdGVkIHdpdGggdGhpcyBtYXRlcmlhbC5cbiAgICogQHJldHVybnMgVGhlIHBpeGVsIHNoYWRlciBvYmplY3Qgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldCBwaXhlbFNoYWRlcml0eU9iamVjdCgpOiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9lbmdpbmUpIHtcbiAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0UGl4ZWxTaGFkZXJpdHlPYmplY3RNYXAodGhpcy5fZW5naW5lLm9iamVjdFVJRCk7XG4gICAgICByZXR1cm4gbWFwLmdldCh0aGlzLl9fbWF0ZXJpYWxOYW1lKTtcbiAgICB9XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgZGVmaW5pdGlvbnMgc3RyaW5nIGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBUaGUgZGVmaW5pdGlvbnMgc3RyaW5nXG4gICAqL1xuICBnZXREZWZpbml0aW9ucygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RlZmluaXRpb25zO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhIG1hdGVyaWFsIG5vZGUgYnkgaXRzIHVuaXF1ZSBpZGVudGlmaWVyLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOb2RlVWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBtYXRlcmlhbCBub2RlXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBub2RlIGluc3RhbmNlXG4gICAqL1xuICBzdGF0aWMgZ2V0TWF0ZXJpYWxOb2RlKG1hdGVyaWFsTm9kZVVpZDogTWF0ZXJpYWxOb2RlVUlEKSB7XG4gICAgcmV0dXJuIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Lm1hdGVyaWFsTm9kZXNbbWF0ZXJpYWxOb2RlVWlkXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uIGFycmF5IGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uXG4gICAqL1xuICBnZXQgX3NlbWFudGljc0luZm9BcnJheSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NlbWFudGljcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBza2VsZXRhbCBhbmltYXRpb24uXG4gICAqIEByZXR1cm5zIFRydWUgaWYgc2tpbm5pbmcgaXMgZW5hYmxlZFxuICAgKi9cbiAgZ2V0IGlzU2tpbm5pbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1NraW5uaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIG1vcnBoIHRhcmdldCBhbmltYXRpb24uXG4gICAqIEByZXR1cm5zIFRydWUgaWYgbW9ycGhpbmcgaXMgZW5hYmxlZFxuICAgKi9cbiAgZ2V0IGlzTW9ycGhpbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc01vcnBoaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIGxpZ2h0aW5nIGNhbGN1bGF0aW9ucy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsaWdodGluZyBpcyBlbmFibGVkXG4gICAqL1xuICBnZXQgaXNMaWdodGluZygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzTGlnaHRpbmc7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgc2hhZGVyIHNlbWFudGljcyBpbmZvcm1hdGlvbiBhcnJheSBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICpcbiAgICogQSBzZW1hbnRpYyBuYW1lIG1heSBhcnJpdmUgbW9yZSB0aGFuIG9uY2U6IGEgY3VzdG9tIHNoYWRlciBjYW4gcmVmbGVjdCBhXG4gICAqIHBhcmFtZXRlciBmcm9tIGl0cyBvd24gYC8vICNwYXJhbWAgZGVjbGFyYXRpb24gd2hpbGUgdGhlIG1hdGVyaWFsIGZhY3RvcnlcbiAgICogZGVjbGFyZXMgdGhlIHNhbWUgcGFyYW1ldGVyIGV4cGxpY2l0bHkgKGZvciBleGFtcGxlLCB0aGUgcmF5bWFyY2hpbmdcbiAgICogVW5pZm9ybSBub2RlcykuIFRoZSBtYXRlcmlhbCdzIGZpZWxkIG1hcHMgYW5kIHRoZSBidWZmZXIgdmlldyBhY2Nlc3NvcnMgYXJlXG4gICAqIGtleWVkIGJ5IHRoZSBzZW1hbnRpYyBuYW1lLCBzbyBhIGR1cGxpY2F0ZSBsZWF2ZXMgYSBKUy1zaWRlIGZpZWxkIHBvaW50aW5nXG4gICAqIGF0IGFub3RoZXIgcGFyYW1ldGVyJ3MgbWVtb3J5IHdoaWxlIHRoZSBzaGFkZXIgcmVhZHMgdGhlIGZpcnN0IGVudHJ5J3NcbiAgICogc2xvdCwgYW5kIGBzZXRQYXJhbWV0ZXJgIHRoZW4gdXBkYXRlcyBhIHZhbHVlIG5vIHNoYWRlciByZWFkcy4gS2VlcCBhIHNpbmdsZVxuICAgKiBkZWZpbml0aW9uIHBlciBzZW1hbnRpYzogdGhlIGxhdGVyIGRlZmluaXRpb24gd2lucyAodGhlIGV4cGxpY2l0IGZhY3RvcnlcbiAgICogb25lIG92ZXIgdGhlIHJlZmxlY3RlZCBvbmUpIGF0IHRoZSBwb3NpdGlvbiBvZiBpdHMgZmlyc3QgYXBwZWFyYW5jZS5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljc0luZm9BcnJheSAtIEFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb24gdG8gc2V0XG4gICAqL1xuICBzZXRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW10pIHtcbiAgICBjb25zdCB1bmlxdWVJbmZvQXJyYXkgPSBuZXcgTWFwPHN0cmluZywgU2hhZGVyU2VtYW50aWNzSW5mbz4oKTtcbiAgICBmb3IgKGNvbnN0IGluZm8gb2Ygc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5KSB7XG4gICAgICAvLyBNYXAuc2V0IG9uIGFuIGV4aXN0aW5nIGtleSBrZWVwcyB0aGUgZmlyc3QgaW5zZXJ0aW9uIHBvc2l0aW9uIGFuZFxuICAgICAgLy8gcmVwbGFjZXMgdGhlIHZhbHVlLCB3aGljaCBpcyB0aGUgd2FudGVkIFwibGF0ZXIgZGVmaW5pdGlvbiB3aW5zXCIgcnVsZS5cbiAgICAgIHVuaXF1ZUluZm9BcnJheS5zZXQoaW5mby5zZW1hbnRpYywgaW5mbyk7XG4gICAgfVxuICAgIGNvbnN0IGluZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdID0gW107XG4gICAgZm9yIChjb25zdCBpbmZvIG9mIHVuaXF1ZUluZm9BcnJheS52YWx1ZXMoKSkge1xuICAgICAgaW5mb0FycmF5LnB1c2goaW5mbyk7XG4gICAgfVxuXG4gICAgLy8gVGhlIGluZm9zIG1heSBiZSBzaGFyZWQgKHRoZSByZWZsZWN0ZWQgb25lcyBhcmUgY2FjaGVkIHBlciBlbmdpbmUgYW5kIHNoYWRlciB2YXJpYW50KSwgc28gYSB0ZXh0dXJlIHdob3NlIHNsb3RcbiAgICAvLyBjaGFuZ2VzIGdldHMgYSBjb3B5IG9mIGl0cyBpbmZvIGFuZCBvZiBpdHMgaW5pdGlhbCB2YWx1ZTsgdGhlIHRleHR1cmUgYW5kIHRoZSBzYW1wbGVyIHN0YXkgc2hhcmVkLlxuICAgIGNvbnN0IHdpdGhUZXh0dXJlU2xvdCA9IChpbmRleDogbnVtYmVyLCBzbG90OiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IGluZm8gPSBpbmZvQXJyYXlbaW5kZXhdO1xuICAgICAgY29uc3QgaW5pdGlhbFZhbHVlID0gaW5mby5pbml0aWFsVmFsdWUuY29uY2F0KCk7XG4gICAgICBpbml0aWFsVmFsdWVbMF0gPSBzbG90O1xuICAgICAgaW5mb0FycmF5W2luZGV4XSA9IHsgLi4uaW5mbywgaW5pdGlhbFZhbHVlIH07XG4gICAgfTtcblxuICAgIC8vIENvbnN0cnVjdCBhIHNldCBvZiBleGlzdGluZyB0ZXh0dXJlIHNsb3QgaW5kaWNlcy4gQSB0ZXh0dXJlIHdob3NlIHNsb3QgYW4gZWFybGllciB0ZXh0dXJlIChvciB0aGUgZGF0YSB0ZXh0dXJlLFxuICAgIC8vIGF0IHNsb3QgMCkgYWxyZWFkeSB1c2VzIGlzIG1vdmVkIHRvIGEgZnJlZSBzbG90OiBhIG1hdGVyaWFsIHR5cGUgbnVtYmVycyBpdHMgc2NoZW1hIHRleHR1cmVzIHdpdGhvdXQga25vd2luZyB0aGVcbiAgICAvLyB0ZXh0dXJlcyByZWZsZWN0ZWQgZnJvbSBpdHMgc2hhZGVycyAod2hpY2ggY29tZSBmaXJzdCksIGFuZCB0d28gdGV4dHVyZXMgaW4gb25lIHNsb3Qgd291bGQgc2FtcGxlIHRoZSBzYW1lIHVuaXRcbiAgICAvLyBvbiBXZWJHTDIgYW5kIG1ha2UgYW4gaW52YWxpZCBiaW5kIGdyb3VwIGxheW91dCBvbiBXZWJHUFUuXG4gICAgY29uc3QgZXhpc3RpbmdUZXh0dXJlU2xvdEluZGljZXMgPSBuZXcgU2V0PG51bWJlcj4oKTtcbiAgICBleGlzdGluZ1RleHR1cmVTbG90SW5kaWNlcy5hZGQoMCk7IC8vIERhdGEgdGV4dHVyZSBzbG90IGluZGV4IGlzIDBcbiAgICBpbmZvQXJyYXkuZm9yRWFjaCgoaW5mbywgaW5kZXgpID0+IHtcbiAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlU2xvdEluZGV4ID0gaW5mby5pbml0aWFsVmFsdWVbMF07XG4gICAgICAgIGlmICh0ZXh0dXJlU2xvdEluZGV4ID49IDApIHtcbiAgICAgICAgICBpZiAoZXhpc3RpbmdUZXh0dXJlU2xvdEluZGljZXMuaGFzKHRleHR1cmVTbG90SW5kZXgpKSB7XG4gICAgICAgICAgICB3aXRoVGV4dHVyZVNsb3QoaW5kZXgsIC0xKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgZXhpc3RpbmdUZXh0dXJlU2xvdEluZGljZXMuYWRkKHRleHR1cmVTbG90SW5kZXgpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gQXNzaWduIG5ldyB0ZXh0dXJlIHNsb3QgaW5kaWNlcyB0byB0ZXh0dXJlcyB0aGF0IGhhdmUgbmVnYXRpdmUgc2xvdCBpbmRpY2VzXG4gICAgaW5mb0FycmF5LmZvckVhY2goKGluZm8sIGluZGV4KSA9PiB7XG4gICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVNsb3RJbmRleCA9IGluZm8uaW5pdGlhbFZhbHVlWzBdO1xuICAgICAgICBpZiAodGV4dHVyZVNsb3RJbmRleCA8IDApIHtcbiAgICAgICAgICBsZXQgbmV3VGV4dHVyZVNsb3RJbmRleCA9IC0xO1xuICAgICAgICAgIGZvciAobGV0IGkgPSAxOyBpIDwgMzI7IGkrKykge1xuICAgICAgICAgICAgaWYgKCFleGlzdGluZ1RleHR1cmVTbG90SW5kaWNlcy5oYXMoaSkpIHtcbiAgICAgICAgICAgICAgbmV3VGV4dHVyZVNsb3RJbmRleCA9IGk7XG4gICAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAobmV3VGV4dHVyZVNsb3RJbmRleCA9PT0gLTEpIHtcbiAgICAgICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICAgICAgIGBBbGwgdGV4dHVyZSBzbG90cyAoMS0zMSkgYXJlIG9jY3VwaWVkLiBDYW5ub3QgYXNzaWduIGEgdmFsaWQgc2xvdCBmb3Igc2VtYW50aWMgXCIke2luZm8uc2VtYW50aWN9XCIuIFRoaXMgbWF5IGNhdXNlIHJlbmRlcmluZyBpc3N1ZXMuYFxuICAgICAgICAgICAgKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgd2l0aFRleHR1cmVTbG90KGluZGV4LCBuZXdUZXh0dXJlU2xvdEluZGV4KTtcbiAgICAgICAgICBleGlzdGluZ1RleHR1cmVTbG90SW5kaWNlcy5hZGQobmV3VGV4dHVyZVNsb3RJbmRleCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9KTtcblxuICAgIHRoaXMuX19zZW1hbnRpY3MgPSBpbmZvQXJyYXk7XG4gICAgdGhpcy5tYWtlTWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmUgYW1vbmcgdGhlIHByaW1pdGl2ZXMgd2l0aCBtb3JwaCB0YXJnZXRzIChgdV9jdXJyZW50UHJpbWl0aXZlSWR4YCksIHdpdGggd2hpY2hcbiAgICogdGhlIFdlYkdMMiB2ZXJ0ZXggc2hhZGVyIHJlYWRzIHRoZSBtb3JwaCBvZmZzZXRzIGFuZCB3ZWlnaHRzIG9mIHRoZSBwcmltaXRpdmUuXG4gICAqIERvZXMgbm90aGluZyB1bmxlc3MgdGhpcyBtYXRlcmlhbCBjb250ZW50IGlzIG1vcnBoaW5nIGFuZCB0aGUgcHJpbWl0aXZlIGhhcyBtb3JwaCB0YXJnZXRzLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZVxuICAgKiBAcGFyYW0gc2hhZGVyUHJvZ3JhbSAtIFRoZSBXZWJHTCBzaGFkZXIgcHJvZ3JhbVxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBiZSBkcmF3blxuICAgKi9cbiAgcHJvdGVjdGVkIHNldE1vcnBoSW5mbyhlbmdpbmU6IEVuZ2luZSwgc2hhZGVyUHJvZ3JhbTogV2ViR0xQcm9ncmFtLCBwcmltaXRpdmU6IFByaW1pdGl2ZSkge1xuICAgIGlmICghdGhpcy5fX2lzTW9ycGhpbmcpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHByaW1pdGl2ZUlkeCA9IChwcmltaXRpdmUuY29uc3RydWN0b3IgYXMgdHlwZW9mIFByaW1pdGl2ZSkuZ2V0UHJpbWl0aXZlSWR4SGFzTW9ycGgocHJpbWl0aXZlLnByaW1pdGl2ZVVpZCkhO1xuICAgIGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5zZXRVbmlmb3JtVmFsdWUoc2hhZGVyUHJvZ3JhbSwgJ2N1cnJlbnRQcmltaXRpdmVJZHgnLCB0cnVlLCBwcmltaXRpdmVJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgaW50ZXJuYWwgc2V0dGluZyBwYXJhbWV0ZXJzIHRvIEdQVSBmb3IgV2ViR0wgcGVyIHNoYWRlciBwcm9ncmFtLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgb3ZlcnJpZGRlbiBieSBkZXJpdmVkIGNsYXNzZXMgdG8gcHJvdmlkZSBzcGVjaWZpYyBwYXJhbWV0ZXIgaGFuZGxpbmcuXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBPYmplY3QgY29udGFpbmluZyBtYXRlcmlhbCwgc2hhZGVyIHByb2dyYW0sIGZpcnN0VGltZSBmbGFnLCBhbmQgcmVuZGVyaW5nIGFyZ3VtZW50c1xuICAgKi9cbiAgX3NldEludGVybmFsU2V0dGluZ1BhcmFtZXRlcnNUb0dwdVdlYkdMUGVyU2hhZGVyUHJvZ3JhbShfcGFyYW1zOiB7fSkge31cblxuICAvKipcbiAgICogU2V0cyBpbnRlcm5hbCBzZXR0aW5nIHBhcmFtZXRlcnMgdG8gR1BVIGZvciBXZWJHTCBwZXIgbWF0ZXJpYWwuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBvdmVycmlkZGVuIGJ5IGRlcml2ZWQgY2xhc3NlcyB0byBwcm92aWRlIHNwZWNpZmljIHBhcmFtZXRlciBoYW5kbGluZy5cbiAgICogQHBhcmFtIHBhcmFtcyAtIE9iamVjdCBjb250YWluaW5nIG1hdGVyaWFsLCBzaGFkZXIgcHJvZ3JhbSwgZmlyc3RUaW1lIGZsYWcsIGFuZCByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJNYXRlcmlhbChfcGFyYW1zOiB7fSkge31cblxuICAvKipcbiAgICogU2V0cyBpbnRlcm5hbCBzZXR0aW5nIHBhcmFtZXRlcnMgdG8gR1BVIGZvciBXZWJHTCBwZXIgcHJpbWl0aXZlLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgb3ZlcnJpZGRlbiBieSBkZXJpdmVkIGNsYXNzZXMgdG8gcHJvdmlkZSBzcGVjaWZpYyBwYXJhbWV0ZXIgaGFuZGxpbmcuXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBPYmplY3QgY29udGFpbmluZyBtYXRlcmlhbCwgc2hhZGVyIHByb2dyYW0sIGZpcnN0VGltZSBmbGFnLCBhbmQgcmVuZGVyaW5nIGFyZ3VtZW50c1xuICAgKi9cbiAgX3NldEludGVybmFsU2V0dGluZ1BhcmFtZXRlcnNUb0dwdVdlYkdMUGVyUHJpbWl0aXZlKF9wYXJhbXM6IHt9KSB7fVxuXG4gIC8qKlxuICAgKiBTZXRzIGludGVybmFsIHNldHRpbmcgcGFyYW1ldGVycyB0byBHUFUgZm9yIFdlYkdQVS5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIG92ZXJyaWRkZW4gYnkgZGVyaXZlZCBjbGFzc2VzIHRvIHByb3ZpZGUgc3BlY2lmaWMgcGFyYW1ldGVyIGhhbmRsaW5nLlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gT2JqZWN0IGNvbnRhaW5pbmcgbWF0ZXJpYWwgYW5kIFdlYkdQVSByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR3B1KF9wYXJhbXM6IHt9KSB7fVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgZGVmaW5pdGlvbiBzdHJpbmcgZm9yIHRoaXMgbWF0ZXJpYWwuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBvdmVycmlkZGVuIGJ5IGRlcml2ZWQgY2xhc3NlcyB0byBwcm92aWRlIHNwZWNpZmljIGRlZmluaXRpb25zLlxuICAgKiBAcmV0dXJucyBFbXB0eSBzdHJpbmcgYnkgZGVmYXVsdFxuICAgKi9cbiAgZ2V0RGVmaW5pdGlvbigpIHtcbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgc2hhZGVyIHJlZmxlY3Rpb24gdG8gZXh0cmFjdCBzZW1hbnRpY3MgaW5mb3JtYXRpb24gZnJvbSB2ZXJ0ZXggYW5kIHBpeGVsIHNoYWRlcnMuXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTaGFkZXIgLSBUaGUgdmVydGV4IHNoYWRlciBvYmplY3QgZm9yIFdlYkdMXG4gICAqIEBwYXJhbSBwaXhlbFNoYWRlciAtIFRoZSBwaXhlbCBzaGFkZXIgb2JqZWN0IGZvciBXZWJHTFxuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyV2ViR3B1IC0gVGhlIHZlcnRleCBzaGFkZXIgb2JqZWN0IGZvciBXZWJHUFVcbiAgICogQHBhcmFtIHBpeGVsU2hhZGVyV2ViR3B1IC0gVGhlIHBpeGVsIHNoYWRlciBvYmplY3QgZm9yIFdlYkdQVVxuICAgKiBAcGFyYW0gZGVmaW5pdGlvbnMgLSBBcnJheSBvZiBzaGFkZXIgZGVmaW5pdGlvbnNcbiAgICogQHJldHVybnMgQXJyYXkgb2Ygc2hhZGVyIHNlbWFudGljcyBpbmZvcm1hdGlvblxuICAgKi9cbiAgcHJvdGVjdGVkIGRvU2hhZGVyUmVmbGVjdGlvbihcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB2ZXJ0ZXhTaGFkZXI6IFNoYWRlcml0eU9iamVjdCxcbiAgICBwaXhlbFNoYWRlcjogU2hhZGVyaXR5T2JqZWN0LFxuICAgIHZlcnRleFNoYWRlcldlYkdwdTogU2hhZGVyaXR5T2JqZWN0LFxuICAgIHBpeGVsU2hhZGVyV2ViR3B1OiBTaGFkZXJpdHlPYmplY3QsXG4gICAgZGVmaW5pdGlvbnM6IHN0cmluZ1tdXG4gICkge1xuICAgIC8vIFN0b3JlIHRoZSBlbmdpbmUgcmVmZXJlbmNlIGZvciB0aGlzIG1hdGVyaWFsIGNvbnRlbnRcbiAgICB0aGlzLl9lbmdpbmUgPSBlbmdpbmU7XG5cbiAgICBjb25zdCBkZWZpbml0aW9uc1N0ciA9IGRlZmluaXRpb25zLmpvaW4oJycpO1xuICAgIGNvbnN0IHJlZmxlY3RlZE1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0UmVmbGVjdGVkU2hhZGVyU2VtYW50aWNzSW5mb0FycmF5TWFwKGVuZ2luZS5vYmplY3RVSUQpO1xuICAgIGNvbnN0IHJlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheSA9IHJlZmxlY3RlZE1hcC5nZXQodGhpcy5fX21hdGVyaWFsTmFtZSArIGRlZmluaXRpb25zU3RyKTtcbiAgICBpZiAocmVmbGVjdGVkU2hhZGVyU2VtYW50aWNzSW5mb0FycmF5ICE9IG51bGwpIHtcbiAgICAgIHJldHVybiByZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkuY29uY2F0KCk7XG4gICAgfVxuXG4gICAgbGV0IHByZXByb2Nlc3NlZFZlcnRleFNoYWRlckRhdGE6IHtcbiAgICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdO1xuICAgICAgc2hhZGVyaXR5T2JqZWN0OiBTaGFkZXJpdHlPYmplY3Q7XG4gICAgfTtcbiAgICBsZXQgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXJEYXRhOiB7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXTtcbiAgICAgIHNoYWRlcml0eU9iamVjdDogU2hhZGVyaXR5T2JqZWN0O1xuICAgIH07XG4gICAgaWYgKGVuZ2luZS5yZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgY29uc3QgcHJlcHJvY2Vzc2VkVmVydGV4U2hhZGVyID0gU2hhZGVyaXR5LnByb2Nlc3NQcmFnbWEodmVydGV4U2hhZGVyV2ViR3B1ISwgZmFsc2UsIGRlZmluaXRpb25zKTtcbiAgICAgIGNvbnN0IHByZXByb2Nlc3NlZFBpeGVsU2hhZGVyID0gU2hhZGVyaXR5LnByb2Nlc3NQcmFnbWEocGl4ZWxTaGFkZXJXZWJHcHUhLCBmYWxzZSwgZGVmaW5pdGlvbnMpO1xuXG4gICAgICBwcmVwcm9jZXNzZWRWZXJ0ZXhTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdQVS5nZXRTaGFkZXJEYXRhUmVmbGVjdGlvbihlbmdpbmUsIHByZXByb2Nlc3NlZFZlcnRleFNoYWRlcik7XG4gICAgICBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlckRhdGEgPSBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVLmdldFNoYWRlckRhdGFSZWZsZWN0aW9uKGVuZ2luZSwgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXIpO1xuICAgICAgY29uc3QgdmVydGV4U2hhZGVyRGF0YSA9IFNoYWRlcml0eVV0aWxpdHlXZWJHUFUuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCB2ZXJ0ZXhTaGFkZXJXZWJHcHUhKTtcbiAgICAgIGNvbnN0IHBpeGVsU2hhZGVyRGF0YSA9IFNoYWRlcml0eVV0aWxpdHlXZWJHUFUuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCBwaXhlbFNoYWRlcldlYkdwdSEpO1xuXG4gICAgICB0aGlzLnNldFZlcnRleFNoYWRlcml0eU9iamVjdCh2ZXJ0ZXhTaGFkZXJEYXRhLnNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICAgIHRoaXMuc2V0UGl4ZWxTaGFkZXJpdHlPYmplY3QocGl4ZWxTaGFkZXJEYXRhLnNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgcHJlcHJvY2Vzc2VkVmVydGV4U2hhZGVyID0gU2hhZGVyaXR5LnByb2Nlc3NQcmFnbWEodmVydGV4U2hhZGVyLCB0cnVlLCBkZWZpbml0aW9ucyk7XG4gICAgICBjb25zdCBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlciA9IFNoYWRlcml0eS5wcm9jZXNzUHJhZ21hKHBpeGVsU2hhZGVyLCB0cnVlLCBkZWZpbml0aW9ucyk7XG5cbiAgICAgIHByZXByb2Nlc3NlZFZlcnRleFNoYWRlckRhdGEgPSBTaGFkZXJpdHlVdGlsaXR5V2ViR0wuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCBwcmVwcm9jZXNzZWRWZXJ0ZXhTaGFkZXIpO1xuICAgICAgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdMLmdldFNoYWRlckRhdGFSZWZsZWN0aW9uKGVuZ2luZSwgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXIpO1xuXG4gICAgICBjb25zdCB2ZXJ0ZXhTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdMLmdldFNoYWRlckRhdGFSZWZsZWN0aW9uKGVuZ2luZSwgdmVydGV4U2hhZGVyKTtcbiAgICAgIGNvbnN0IHBpeGVsU2hhZGVyRGF0YSA9IFNoYWRlcml0eVV0aWxpdHlXZWJHTC5nZXRTaGFkZXJEYXRhUmVmbGVjdGlvbihlbmdpbmUsIHBpeGVsU2hhZGVyKTtcblxuICAgICAgdGhpcy5zZXRWZXJ0ZXhTaGFkZXJpdHlPYmplY3QodmVydGV4U2hhZGVyRGF0YS5zaGFkZXJpdHlPYmplY3QsIGVuZ2luZSk7XG4gICAgICB0aGlzLnNldFBpeGVsU2hhZGVyaXR5T2JqZWN0KHBpeGVsU2hhZGVyRGF0YS5zaGFkZXJpdHlPYmplY3QsIGVuZ2luZSk7XG4gICAgfVxuXG4gICAgY29uc3Qgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW10gPSBbXTtcblxuICAgIGZvciAoY29uc3QgdmVydGV4U2hhZGVyU2VtYW50aWNzSW5mbyBvZiBwcmVwcm9jZXNzZWRWZXJ0ZXhTaGFkZXJEYXRhLnNoYWRlclNlbWFudGljc0luZm9BcnJheSkge1xuICAgICAgdmVydGV4U2hhZGVyU2VtYW50aWNzSW5mby5zdGFnZSA9IFNoYWRlclR5cGUuVmVydGV4U2hhZGVyO1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2godmVydGV4U2hhZGVyU2VtYW50aWNzSW5mbyk7XG4gICAgfVxuICAgIGZvciAoY29uc3QgcGl4ZWxTaGFkZXJTZW1hbnRpY3NJbmZvIG9mIHByZXByb2Nlc3NlZFBpeGVsU2hhZGVyRGF0YS5zaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkpIHtcbiAgICAgIGNvbnN0IGZvdW5kU2hhZGVyU2VtYW50aWNzSW5mbyA9IHNoYWRlclNlbWFudGljc0luZm9BcnJheS5maW5kKCh2ZXJ0ZXhJbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvKSA9PiB7XG4gICAgICAgIGlmICh2ZXJ0ZXhJbmZvLnNlbWFudGljID09PSBwaXhlbFNoYWRlclNlbWFudGljc0luZm8uc2VtYW50aWMpIHtcbiAgICAgICAgICByZXR1cm4gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gZmFsc2U7XG4gICAgICB9KTtcbiAgICAgIGlmIChmb3VuZFNoYWRlclNlbWFudGljc0luZm8pIHtcbiAgICAgICAgZm91bmRTaGFkZXJTZW1hbnRpY3NJbmZvLnN0YWdlID0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcjtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHBpeGVsU2hhZGVyU2VtYW50aWNzSW5mby5zdGFnZSA9IFNoYWRlclR5cGUuUGl4ZWxTaGFkZXI7XG4gICAgICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheS5wdXNoKHBpeGVsU2hhZGVyU2VtYW50aWNzSW5mbyk7XG4gICAgICB9XG4gICAgfVxuICAgIHJlZmxlY3RlZE1hcC5zZXQodGhpcy5fX21hdGVyaWFsTmFtZSArIGRlZmluaXRpb25zU3RyLCBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkpO1xuXG4gICAgcmV0dXJuIHNoYWRlclNlbWFudGljc0luZm9BcnJheS5jb25jYXQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDbGVhbnMgdXAgc3RhdGljIGNhY2hlcyBmb3IgYSBzcGVjaWZpYyBFbmdpbmUgaW5zdGFuY2UuXG4gICAqIFRoaXMgc2hvdWxkIGJlIGNhbGxlZCB3aGVuIHRoZSBFbmdpbmUgaXMgZGVzdHJveWVkIHRvIHByZXZlbnQgc3RhbGUgcmVmZXJlbmNlcy5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBFbmdpbmUgaW5zdGFuY2UgYmVpbmcgZGVzdHJveWVkXG4gICAqIEBpbnRlcm5hbCBDYWxsZWQgZnJvbSBFbmdpbmUuZGVzdHJveSgpXG4gICAqL1xuICBzdGF0aWMgX2NsZWFudXBGb3JFbmdpbmUoZW5naW5lOiBFbmdpbmUpOiB2b2lkIHtcbiAgICBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3ZlcnRleFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5kZWxldGUoZW5naW5lLm9iamVjdFVJRCk7XG4gICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5kZWxldGUoZW5naW5lLm9iamVjdFVJRCk7XG4gICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19yZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXBQZXJFbmdpbmUuZGVsZXRlKGVuZ2luZS5vYmplY3RVSUQpO1xuXG4gICAgLy8gTm90ZTogV2UgZG9uJ3QgcmVzZXQgX19tYXRlcmlhbENvbnRlbnRDb3VudCBhcyBVSURzIHNob3VsZCByZW1haW4gdW5pcXVlIGFjcm9zcyBlbmdpbmUgaW5zdGFuY2VzXG4gICAgLy8gTm90ZTogV2UgZG9uJ3QgY2xlYXIgbWF0ZXJpYWxOb2RlcyBhcyB0aGV5IG1heSBzdGlsbCBiZSByZWZlcmVuY2VkXG4gICAgLy8gTm90ZTogTGlnaHQgYXJyYXlzIGFuZCB0bXAgdmVjdG9ycyBhcmUganVzdCByZXVzYWJsZSBidWZmZXJzLCBubyBuZWVkIHRvIGNsZWFyXG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxPQUFPLHFCQUErQztBQUN0RCxTQUFTLGdCQUFnQjtBQUN6QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLGtCQUF1QztBQUVoRCxTQUFTLHNCQUFzQjtBQUMvQixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGNBQWM7QUFFdkIsU0FBUyx5QkFBeUIsOEJBQThCO0FBQ2hFLFNBQVMsMEJBQTBCLCtCQUErQjtBQUdsRSxJQUFNLHdCQUNKLE9BQU8saUJBQWlCLGVBQWUsZUFBZSx5QkFBeUI7QUFFakYsSUFBTSx5QkFDSixPQUFPLGtCQUFrQixlQUFlLGdCQUFnQiwwQkFBMEI7QUFHcEYsSUFBTSxZQUFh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L0IseUJBa0JIQyxLQUFnQixlQUFlLEtBQUs7QUFsQmpDLHlCQW1CSEMsS0FBZ0IsZUFBZSxLQUFLO0FBbkJqQyx5QkF3QkxSLEtBQXlCO0FBQUE7QUF4QnBCLHlCQTRCTEUsS0FBaUYsb0JBQUksSUFBSTtBQTVCcEYseUJBNkJMRSxLQUFnRixvQkFBSSxJQUFJO0FBN0JuRix5QkE4QkxFLEtBQ2Isb0JBQUksSUFBSTtBQS9CTCxJQUFlLDBCQUFmOyIsCiAgIm5hbWVzIjogWyJfX3NlbWFudGljcyIsICJfX2RlZmluaXRpb25zIiwgIl9fbWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSIsICJfX21hdGVyaWFsVmFyaWF0aW9uSWRlbnRpZmllciIsICJfX21hdGVyaWFsTmFtZSIsICJfX2lzTW9ycGhpbmciLCAiX19pc1NraW5uaW5nIiwgIl9faXNMaWdodGluZyIsICJfX21hdGVyaWFsQ29udGVudFVpZCIsICJfX21hdGVyaWFsQ29udGVudENvdW50IiwgIl9fZ2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwIiwgIl9fdmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lIiwgIl9fZ2V0UGl4ZWxTaGFkZXJpdHlPYmplY3RNYXAiLCAiX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZSIsICJfX2dldFJlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcCIsICJfX3JlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcFBlckVuZ2luZSIsICJfX3RtcF92ZWN0b3I0IiwgIl9fdG1wX3ZlY3RvcjIiXQp9Cg==
