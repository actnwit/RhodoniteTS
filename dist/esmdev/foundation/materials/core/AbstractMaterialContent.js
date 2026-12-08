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
    this.Sr = [];
    this.Kr = "";
    this.shaderType = ShaderType.VertexAndPixelShader;
    this.Yr = "";
    this.Wr = "";
    this.Rr = materialName;
    if (engine) {
      this._engine = engine;
    }
    this.er = isMorphing;
    this.Xr = isSkinning;
    this.Aq = isLighting;
    this.as = _AbstractMaterialContent.$r++;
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
  static Zr(engineUid) {
    let map = _AbstractMaterialContent.Tr.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.Tr.set(engineUid, map);
    }
    return map;
  }
  /**
   * Gets the pixel shaderity object map for a specific engine.
   * Creates the map if it doesn't exist.
   */
  static _r(engineUid) {
    let map = _AbstractMaterialContent.Ur.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.Ur.set(engineUid, map);
    }
    return map;
  }
  /**
   * Gets the reflected shader semantics info map for a specific engine.
   * Creates the map if it doesn't exist.
   */
  static bs(engineUid) {
    let map = _AbstractMaterialContent.Vr.get(engineUid);
    if (!map) {
      map = /* @__PURE__ */ new Map();
      _AbstractMaterialContent.Vr.set(engineUid, map);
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
        const map = _AbstractMaterialContent.Zr(engineToUse.objectUID);
        map.set(this.Rr, vertexShaderityObject);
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
        const map = _AbstractMaterialContent._r(engineToUse.objectUID);
        map.set(this.Rr, pixelShaderityObject);
      }
    }
  }
  /**
   * Generates a unique variant name for this material based on its shader semantics.
   * This name is used to differentiate materials with different semantic configurations.
   */
  makeMaterialSemanticsVariantName() {
    let semantics = "";
    for (const semantic of this.Sr) {
      semantics += `${semantic.semantic}_`;
    }
    this.Wr = `semanticsVariation_${semantics}`;
    this.Yr = `${this.Rr}_${this.Wr}`;
  }
  /**
   * Gets the material semantics variant name for this material.
   * This is the full identifier combining material name and variation identifier.
   * @returns The unique variant name string
   */
  getMaterialSemanticsVariantName() {
    return this.Yr;
  }
  /**
   * Gets the material variation identifier (without the base material name).
   * This represents only the parameter variation part of the material type.
   * @returns The variation identifier string
   */
  getMaterialVariationIdentifier() {
    return this.Wr;
  }
  /**
   * Gets the base material name (e.g., "PbrUber", "ClassicUber").
   * Double trailing underscores are removed for cleaner display.
   * @returns The base material name string
   */
  getBaseMaterialName() {
    return this.Rr.replace(/__$/, "");
  }
  /**
   * Gets the vertex shader object associated with this material.
   * @returns The vertex shader object or undefined if not set
   */
  get vertexShaderityObject() {
    if (this._engine) {
      const map = _AbstractMaterialContent.Zr(this._engine.objectUID);
      return map.get(this.Rr);
    }
    return void 0;
  }
  /**
   * Gets the pixel shader object associated with this material.
   * @returns The pixel shader object or undefined if not set
   */
  get pixelShaderityObject() {
    if (this._engine) {
      const map = _AbstractMaterialContent._r(this._engine.objectUID);
      return map.get(this.Rr);
    }
    return void 0;
  }
  /**
   * Gets the shader definitions string for this material.
   * @returns The definitions string
   */
  getDefinitions() {
    return this.Kr;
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
    return this.Sr;
  }
  /**
   * Checks if this material supports skeletal animation.
   * @returns True if skinning is enabled
   */
  get isSkinning() {
    return this.Xr;
  }
  /**
   * Checks if this material supports morph target animation.
   * @returns True if morphing is enabled
   */
  get isMorphing() {
    return this.er;
  }
  /**
   * Checks if this material supports lighting calculations.
   * @returns True if lighting is enabled
   */
  get isLighting() {
    return this.Aq;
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
    const existingTextureSlotIndices = /* @__PURE__ */ new Set();
    existingTextureSlotIndices.add(0);
    infoArray.forEach((info) => {
      if (CompositionType.isTexture(info.compositionType)) {
        const textureSlotIndex = info.initialValue[0];
        if (textureSlotIndex > 0) {
          existingTextureSlotIndices.add(textureSlotIndex);
        }
      }
    });
    infoArray.forEach((info) => {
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
          info.initialValue[0] = newTextureSlotIndex;
          existingTextureSlotIndices.add(newTextureSlotIndex);
        }
      }
    });
    this.Sr = infoArray;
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
    if (!this.er) {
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
    const reflectedMap = _AbstractMaterialContent.bs(engine.objectUID);
    const reflectedShaderSemanticsInfoArray = reflectedMap.get(this.Rr + definitionsStr);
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
    reflectedMap.set(this.Rr + definitionsStr, shaderSemanticsInfoArray);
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
    _AbstractMaterialContent.Tr.delete(engine.objectUID);
    _AbstractMaterialContent.Ur.delete(engine.objectUID);
    _AbstractMaterialContent.Vr.delete(engine.objectUID);
  }
};
_AbstractMaterialContent.materialNodes = [];
_AbstractMaterialContent.Er = MutableVector4.zero();
_AbstractMaterialContent.Fr = MutableVector2.zero();
_AbstractMaterialContent.$r = 0;
/** Shader caches managed per-Engine. Key is Engine.objectUID */
_AbstractMaterialContent.Tr = /* @__PURE__ */ new Map();
_AbstractMaterialContent.Ur = /* @__PURE__ */ new Map();
_AbstractMaterialContent.Vr = /* @__PURE__ */ new Map();
var AbstractMaterialContent = _AbstractMaterialContent;
export {
  AbstractMaterialContent
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCBTaGFkZXJpdHlNb2R1bGUsIHsgdHlwZSBTaGFkZXJpdHlPYmplY3QgfSBmcm9tICdzaGFkZXJpdHknO1xuaW1wb3J0IHsgUm5PYmplY3QgfSBmcm9tICcuLi8uLi9jb3JlL1JuT2JqZWN0JztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBSZW5kZXJCYWNrZW5kIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJTZW1hbnRpY3NJbmZvJztcbmltcG9ydCB7IFNoYWRlclR5cGUsIHR5cGUgU2hhZGVyVHlwZUVudW0gfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9TaGFkZXJUeXBlJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IyIH0gZnJvbSAnLi4vLi4vbWF0aC9NdXRhYmxlVmVjdG9yMic7XG5pbXBvcnQgeyBNdXRhYmxlVmVjdG9yNCB9IGZyb20gJy4uLy4uL21hdGgvTXV0YWJsZVZlY3RvcjQnO1xuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vbWlzYy9Mb2dnZXInO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IFNoYWRlcml0eVV0aWxpdHlXZWJHTCBhcyBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfIH0gZnJvbSAnLi9TaGFkZXJpdHlVdGlsaXR5V2ViR0wnO1xuaW1wb3J0IHsgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSBhcyBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVXyB9IGZyb20gJy4vU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSc7XG5cbi8vIEEgYmFja2VuZCBleGNsdWRlZCBhdCBidWlsZCB0aW1lIChzZWUgc3JjL2JhY2tlbmRGbGFncy5kLnRzKSBpcyBkcm9wcGVkIGJ5IHRoZSBidW5kbGVyLlxuY29uc3QgU2hhZGVyaXR5VXRpbGl0eVdlYkdMID0gKFxuICB0eXBlb2YgX19STl9XRUJHTF9fID09PSAndW5kZWZpbmVkJyB8fCBfX1JOX1dFQkdMX18gPyBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfIDogdW5kZWZpbmVkXG4pIGFzIHR5cGVvZiBTaGFkZXJpdHlVdGlsaXR5V2ViR0xfO1xuY29uc3QgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVSA9IChcbiAgdHlwZW9mIF9fUk5fV0VCR1BVX18gPT09ICd1bmRlZmluZWQnIHx8IF9fUk5fV0VCR1BVX18gPyBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVXyA6IHVuZGVmaW5lZFxuKSBhcyB0eXBlb2YgU2hhZGVyaXR5VXRpbGl0eVdlYkdQVV87XG5cbmNvbnN0IFNoYWRlcml0eSA9IChTaGFkZXJpdHlNb2R1bGUgYXMgYW55KS5kZWZhdWx0IHx8IFNoYWRlcml0eU1vZHVsZTtcblxudHlwZSBNYXRlcmlhbE5vZGVVSUQgPSBudW1iZXI7XG5cbi8qKlxuICogQWJzdHJhY3QgYmFzZSBjbGFzcyBmb3IgbWF0ZXJpYWwgY29udGVudCB0aGF0IHByb3ZpZGVzIGNvbW1vbiBmdW5jdGlvbmFsaXR5IGZvciBtYXRlcmlhbCByZW5kZXJpbmcuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgc2hhZGVyIHNlbWFudGljcywgcmVuZGVyaW5nIHNldHVwLCBhbmQgR1BVIHBhcmFtZXRlciBtYW5hZ2VtZW50IGZvciBtYXRlcmlhbHMuXG4gKi9cbmV4cG9ydCBhYnN0cmFjdCBjbGFzcyBBYnN0cmFjdE1hdGVyaWFsQ29udGVudCBleHRlbmRzIFJuT2JqZWN0IHtcbiAgLyoqXG4gICAqIFdoZXRoZXIgZHJhd3Mgb2YgdGhpcyBtYXRlcmlhbCBjYW4gYmUgYmF0Y2hlZCBpbnRvIG9uZSBtdWx0aS1kcmF3IGNhbGwuXG4gICAqIE1hdGVyaWFsIGNvbnRlbnRzIHRoYXQgc2V0IHBlci1wcmltaXRpdmUgdW5pZm9ybXMgaW4gdGhlIHBlci1wcmltaXRpdmUgaG9va1xuICAgKiBtdXN0IG92ZXJyaWRlIHRoaXMgdG8gZmFsc2UuXG4gICAqL1xuICBnZXQgaXNNdWx0aURyYXdDb21wYXRpYmxlKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJvdGVjdGVkIF9fc2VtYW50aWNzOiBTaGFkZXJTZW1hbnRpY3NJbmZvW10gPSBbXTtcbiAgc3RhdGljIG1hdGVyaWFsTm9kZXM6IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50W10gPSBbXTtcbiAgcHJvdGVjdGVkIF9fbWF0ZXJpYWxOYW1lOiBzdHJpbmc7XG5cbiAgLyoqIFRoZSBlbmdpbmUgaW5zdGFuY2UgdGhpcyBtYXRlcmlhbCBjb250ZW50IGlzIGFzc29jaWF0ZWQgd2l0aCAqL1xuICBwcm90ZWN0ZWQgX2VuZ2luZT86IEVuZ2luZTtcblxuICBwcm90ZWN0ZWQgX19kZWZpbml0aW9ucyA9ICcnO1xuICBwcm90ZWN0ZWQgc3RhdGljIF9fdG1wX3ZlY3RvcjQgPSBNdXRhYmxlVmVjdG9yNC56ZXJvKCk7XG4gIHByb3RlY3RlZCBzdGF0aWMgX190bXBfdmVjdG9yMiA9IE11dGFibGVWZWN0b3IyLnplcm8oKTtcbiAgcHJpdmF0ZSBfX2lzTW9ycGhpbmc6IGJvb2xlYW47XG4gIHByaXZhdGUgX19pc1NraW5uaW5nOiBib29sZWFuO1xuICBwcml2YXRlIF9faXNMaWdodGluZzogYm9vbGVhbjtcblxuICBwcml2YXRlIHN0YXRpYyBfX21hdGVyaWFsQ29udGVudENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX21hdGVyaWFsQ29udGVudFVpZDogbnVtYmVyO1xuXG4gIC8qKiBTaGFkZXIgY2FjaGVzIG1hbmFnZWQgcGVyLUVuZ2luZS4gS2V5IGlzIEVuZ2luZS5vYmplY3RVSUQgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX192ZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXBQZXJFbmdpbmU6IE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIFNoYWRlcml0eU9iamVjdD4+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3BpeGVsU2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lOiBNYXA8bnVtYmVyLCBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19yZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXBQZXJFbmdpbmU6IE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIFNoYWRlclNlbWFudGljc0luZm9bXT4+ID1cbiAgICBuZXcgTWFwKCk7XG5cbiAgcHVibGljIHNoYWRlclR5cGU6IFNoYWRlclR5cGVFbnVtID0gU2hhZGVyVHlwZS5WZXJ0ZXhBbmRQaXhlbFNoYWRlcjtcblxuICBwcml2YXRlIF9fbWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSA9ICcnO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyID0gJyc7XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBzaGFkZXJpdHkgb2JqZWN0IG1hcCBmb3IgYSBzcGVjaWZpYyBlbmdpbmUuXG4gICAqIENyZWF0ZXMgdGhlIG1hcCBpZiBpdCBkb2Vzbid0IGV4aXN0LlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRWZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXAoZW5naW5lVWlkOiBudW1iZXIpOiBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+IHtcbiAgICBsZXQgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX192ZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXBQZXJFbmdpbmUuZ2V0KGVuZ2luZVVpZCk7XG4gICAgaWYgKCFtYXApIHtcbiAgICAgIG1hcCA9IG5ldyBNYXAoKTtcbiAgICAgIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fdmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lLnNldChlbmdpbmVVaWQsIG1hcCk7XG4gICAgfVxuICAgIHJldHVybiBtYXA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwgc2hhZGVyaXR5IG9iamVjdCBtYXAgZm9yIGEgc3BlY2lmaWMgZW5naW5lLlxuICAgKiBDcmVhdGVzIHRoZSBtYXAgaWYgaXQgZG9lc24ndCBleGlzdC5cbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0UGl4ZWxTaGFkZXJpdHlPYmplY3RNYXAoZW5naW5lVWlkOiBudW1iZXIpOiBNYXA8c3RyaW5nLCBTaGFkZXJpdHlPYmplY3Q+IHtcbiAgICBsZXQgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5nZXQoZW5naW5lVWlkKTtcbiAgICBpZiAoIW1hcCkge1xuICAgICAgbWFwID0gbmV3IE1hcCgpO1xuICAgICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19waXhlbFNoYWRlcml0eU9iamVjdE1hcFBlckVuZ2luZS5zZXQoZW5naW5lVWlkLCBtYXApO1xuICAgIH1cbiAgICByZXR1cm4gbWFwO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHJlZmxlY3RlZCBzaGFkZXIgc2VtYW50aWNzIGluZm8gbWFwIGZvciBhIHNwZWNpZmljIGVuZ2luZS5cbiAgICogQ3JlYXRlcyB0aGUgbWFwIGlmIGl0IGRvZXNuJ3QgZXhpc3QuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldFJlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcChlbmdpbmVVaWQ6IG51bWJlcik6IE1hcDxzdHJpbmcsIFNoYWRlclNlbWFudGljc0luZm9bXT4ge1xuICAgIGxldCBtYXAgPSBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3JlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcFBlckVuZ2luZS5nZXQoZW5naW5lVWlkKTtcbiAgICBpZiAoIW1hcCkge1xuICAgICAgbWFwID0gbmV3IE1hcCgpO1xuICAgICAgQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19yZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXBQZXJFbmdpbmUuc2V0KGVuZ2luZVVpZCwgbWFwKTtcbiAgICB9XG4gICAgcmV0dXJuIG1hcDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb25zdHJ1Y3RzIGEgbmV3IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50IGluc3RhbmNlLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOYW1lIC0gVGhlIHVuaXF1ZSBuYW1lIGlkZW50aWZpZXIgZm9yIHRoaXMgbWF0ZXJpYWxcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRoZSBtYXRlcmlhbFxuICAgKiBAcGFyYW0gb3B0aW9ucy5pc01vcnBoaW5nIC0gV2hldGhlciB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIG1vcnBoIHRhcmdldCBhbmltYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMuaXNTa2lubmluZyAtIFdoZXRoZXIgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBza2VsZXRhbCBhbmltYXRpb25cbiAgICogQHBhcmFtIG9wdGlvbnMuaXNMaWdodGluZyAtIFdoZXRoZXIgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBsaWdodGluZyBjYWxjdWxhdGlvbnNcbiAgICogQHBhcmFtIHZlcnRleFNoYWRlcml0eU9iamVjdCAtIE9wdGlvbmFsIHZlcnRleCBzaGFkZXIgb2JqZWN0XG4gICAqIEBwYXJhbSBwaXhlbFNoYWRlcml0eU9iamVjdCAtIE9wdGlvbmFsIHBpeGVsIHNoYWRlciBvYmplY3RcbiAgICogQHBhcmFtIGVuZ2luZSAtIE9wdGlvbmFsIGVuZ2luZSBpbnN0YW5jZSBmb3IgcHJvcGVyIHNoYWRlciBjYWNoaW5nXG4gICAqL1xuICBjb25zdHJ1Y3RvcihcbiAgICBtYXRlcmlhbE5hbWU6IHN0cmluZyxcbiAgICB7IGlzTW9ycGhpbmcgPSBmYWxzZSwgaXNTa2lubmluZyA9IGZhbHNlLCBpc0xpZ2h0aW5nID0gZmFsc2UgfSA9IHt9LFxuICAgIHZlcnRleFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCxcbiAgICBwaXhlbFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCxcbiAgICBlbmdpbmU/OiBFbmdpbmVcbiAgKSB7XG4gICAgc3VwZXIoKTtcbiAgICB0aGlzLl9fbWF0ZXJpYWxOYW1lID0gbWF0ZXJpYWxOYW1lO1xuXG4gICAgLy8gU2V0IGVuZ2luZSBpZiBwcm92aWRlZCAoaW1wb3J0YW50IGZvciBwcm9wZXIgc2hhZGVyIGNhY2hpbmcpXG4gICAgaWYgKGVuZ2luZSkge1xuICAgICAgdGhpcy5fZW5naW5lID0gZW5naW5lO1xuICAgIH1cblxuICAgIHRoaXMuX19pc01vcnBoaW5nID0gaXNNb3JwaGluZztcbiAgICB0aGlzLl9faXNTa2lubmluZyA9IGlzU2tpbm5pbmc7XG4gICAgdGhpcy5fX2lzTGlnaHRpbmcgPSBpc0xpZ2h0aW5nO1xuXG4gICAgdGhpcy5fX21hdGVyaWFsQ29udGVudFVpZCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fbWF0ZXJpYWxDb250ZW50Q291bnQrKztcblxuICAgIHRoaXMuc2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0KHZlcnRleFNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICB0aGlzLnNldFBpeGVsU2hhZGVyaXR5T2JqZWN0KHBpeGVsU2hhZGVyaXR5T2JqZWN0LCBlbmdpbmUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZlcnRleCBzaGFkZXIgb2JqZWN0IGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcGFyYW0gdmVydGV4U2hhZGVyaXR5T2JqZWN0IC0gVGhlIHZlcnRleCBzaGFkZXIgb2JqZWN0IHRvIHNldFxuICAgKiBAcGFyYW0gZW5naW5lIC0gT3B0aW9uYWwgZW5naW5lIGluc3RhbmNlICh1c2VzIHRoaXMuX2VuZ2luZSBpZiBub3QgcHJvdmlkZWQpXG4gICAqL1xuICBwcm90ZWN0ZWQgc2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0KHZlcnRleFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCwgZW5naW5lPzogRW5naW5lKSB7XG4gICAgaWYgKHZlcnRleFNoYWRlcml0eU9iamVjdCkge1xuICAgICAgY29uc3QgZW5naW5lVG9Vc2UgPSBlbmdpbmUgPz8gdGhpcy5fZW5naW5lO1xuICAgICAgaWYgKGVuZ2luZVRvVXNlKSB7XG4gICAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwKGVuZ2luZVRvVXNlLm9iamVjdFVJRCk7XG4gICAgICAgIG1hcC5zZXQodGhpcy5fX21hdGVyaWFsTmFtZSwgdmVydGV4U2hhZGVyaXR5T2JqZWN0KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcGl4ZWwgc2hhZGVyIG9iamVjdCBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogQHBhcmFtIHBpeGVsU2hhZGVyaXR5T2JqZWN0IC0gVGhlIHBpeGVsIHNoYWRlciBvYmplY3QgdG8gc2V0XG4gICAqIEBwYXJhbSBlbmdpbmUgLSBPcHRpb25hbCBlbmdpbmUgaW5zdGFuY2UgKHVzZXMgdGhpcy5fZW5naW5lIGlmIG5vdCBwcm92aWRlZClcbiAgICovXG4gIHByb3RlY3RlZCBzZXRQaXhlbFNoYWRlcml0eU9iamVjdChwaXhlbFNoYWRlcml0eU9iamVjdD86IFNoYWRlcml0eU9iamVjdCwgZW5naW5lPzogRW5naW5lKSB7XG4gICAgaWYgKHBpeGVsU2hhZGVyaXR5T2JqZWN0KSB7XG4gICAgICBjb25zdCBlbmdpbmVUb1VzZSA9IGVuZ2luZSA/PyB0aGlzLl9lbmdpbmU7XG4gICAgICBpZiAoZW5naW5lVG9Vc2UpIHtcbiAgICAgICAgY29uc3QgbWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19nZXRQaXhlbFNoYWRlcml0eU9iamVjdE1hcChlbmdpbmVUb1VzZS5vYmplY3RVSUQpO1xuICAgICAgICBtYXAuc2V0KHRoaXMuX19tYXRlcmlhbE5hbWUsIHBpeGVsU2hhZGVyaXR5T2JqZWN0KTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgdW5pcXVlIHZhcmlhbnQgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbCBiYXNlZCBvbiBpdHMgc2hhZGVyIHNlbWFudGljcy5cbiAgICogVGhpcyBuYW1lIGlzIHVzZWQgdG8gZGlmZmVyZW50aWF0ZSBtYXRlcmlhbHMgd2l0aCBkaWZmZXJlbnQgc2VtYW50aWMgY29uZmlndXJhdGlvbnMuXG4gICAqL1xuICBtYWtlTWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZSgpIHtcbiAgICBsZXQgc2VtYW50aWNzID0gJyc7XG4gICAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiB0aGlzLl9fc2VtYW50aWNzKSB7XG4gICAgICBzZW1hbnRpY3MgKz0gYCR7c2VtYW50aWMuc2VtYW50aWN9X2A7IC8vJHtzZW1hbnRpYy5zdGFnZS5pbmRleH0gJHtzZW1hbnRpYy5jb21wb25lbnRUeXBlLmluZGV4fSAke3NlbWFudGljLmNvbXBvc2l0aW9uVHlwZS5pbmRleH0gJHtzZW1hbnRpYy5zb2xvRGF0dW19ICR7c2VtYW50aWMuaXNJbnRlcm5hbFNldHRpbmd9ICR7c2VtYW50aWMuYXJyYXlMZW5ndGh9ICR7c2VtYW50aWMubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZX1cXG5gO1xuICAgIH1cblxuICAgIC8vIFN0b3JlIHRoZSB2YXJpYXRpb24gaWRlbnRpZmllciBzZXBhcmF0ZWx5IChqdXN0IHRoZSBzZW1hbnRpY3MgdmFyaWF0aW9uIHBhcnQpXG4gICAgdGhpcy5fX21hdGVyaWFsVmFyaWF0aW9uSWRlbnRpZmllciA9IGBzZW1hbnRpY3NWYXJpYXRpb25fJHtzZW1hbnRpY3N9YDtcbiAgICAvLyBLZWVwIHRoZSBmdWxsIHZhcmlhbnQgbmFtZSBmb3IgYmFja3dhcmQgY29tcGF0aWJpbGl0eVxuICAgIHRoaXMuX19tYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lID0gYCR7dGhpcy5fX21hdGVyaWFsTmFtZX1fJHt0aGlzLl9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyfWA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgc2VtYW50aWNzIHZhcmlhbnQgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogVGhpcyBpcyB0aGUgZnVsbCBpZGVudGlmaWVyIGNvbWJpbmluZyBtYXRlcmlhbCBuYW1lIGFuZCB2YXJpYXRpb24gaWRlbnRpZmllci5cbiAgICogQHJldHVybnMgVGhlIHVuaXF1ZSB2YXJpYW50IG5hbWUgc3RyaW5nXG4gICAqL1xuICBnZXRNYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxTZW1hbnRpY3NWYXJpYW50TmFtZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBtYXRlcmlhbCB2YXJpYXRpb24gaWRlbnRpZmllciAod2l0aG91dCB0aGUgYmFzZSBtYXRlcmlhbCBuYW1lKS5cbiAgICogVGhpcyByZXByZXNlbnRzIG9ubHkgdGhlIHBhcmFtZXRlciB2YXJpYXRpb24gcGFydCBvZiB0aGUgbWF0ZXJpYWwgdHlwZS5cbiAgICogQHJldHVybnMgVGhlIHZhcmlhdGlvbiBpZGVudGlmaWVyIHN0cmluZ1xuICAgKi9cbiAgZ2V0TWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGJhc2UgbWF0ZXJpYWwgbmFtZSAoZS5nLiwgXCJQYnJVYmVyXCIsIFwiQ2xhc3NpY1ViZXJcIikuXG4gICAqIERvdWJsZSB0cmFpbGluZyB1bmRlcnNjb3JlcyBhcmUgcmVtb3ZlZCBmb3IgY2xlYW5lciBkaXNwbGF5LlxuICAgKiBAcmV0dXJucyBUaGUgYmFzZSBtYXRlcmlhbCBuYW1lIHN0cmluZ1xuICAgKi9cbiAgZ2V0QmFzZU1hdGVyaWFsTmFtZSgpIHtcbiAgICAvLyBSZW1vdmUgZG91YmxlIHRyYWlsaW5nIHVuZGVyc2NvcmVzIG9ubHkgKGUuZy4sIFwiUGJyVWJlcl9fXCIgLT4gXCJQYnJVYmVyXCIpXG4gICAgLy8gQnV0IGtlZXAgc2luZ2xlIHRyYWlsaW5nIHVuZGVyc2NvcmUgKGUuZy4sIFwiUGJyVWJlcl9Tb21lTmFtZV9cIiBzdGF5cyBhcyBpcylcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsTmFtZS5yZXBsYWNlKC9fXyQvLCAnJyk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVydGV4IHNoYWRlciBvYmplY3QgYXNzb2NpYXRlZCB3aXRoIHRoaXMgbWF0ZXJpYWwuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggc2hhZGVyIG9iamVjdCBvciB1bmRlZmluZWQgaWYgbm90IHNldFxuICAgKi9cbiAgZ2V0IHZlcnRleFNoYWRlcml0eU9iamVjdCgpOiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9lbmdpbmUpIHtcbiAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwKHRoaXMuX2VuZ2luZS5vYmplY3RVSUQpO1xuICAgICAgcmV0dXJuIG1hcC5nZXQodGhpcy5fX21hdGVyaWFsTmFtZSk7XG4gICAgfVxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwgc2hhZGVyIG9iamVjdCBhc3NvY2lhdGVkIHdpdGggdGhpcyBtYXRlcmlhbC5cbiAgICogQHJldHVybnMgVGhlIHBpeGVsIHNoYWRlciBvYmplY3Qgb3IgdW5kZWZpbmVkIGlmIG5vdCBzZXRcbiAgICovXG4gIGdldCBwaXhlbFNoYWRlcml0eU9iamVjdCgpOiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9lbmdpbmUpIHtcbiAgICAgIGNvbnN0IG1hcCA9IEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fZ2V0UGl4ZWxTaGFkZXJpdHlPYmplY3RNYXAodGhpcy5fZW5naW5lLm9iamVjdFVJRCk7XG4gICAgICByZXR1cm4gbWFwLmdldCh0aGlzLl9fbWF0ZXJpYWxOYW1lKTtcbiAgICB9XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgZGVmaW5pdGlvbnMgc3RyaW5nIGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBUaGUgZGVmaW5pdGlvbnMgc3RyaW5nXG4gICAqL1xuICBnZXREZWZpbml0aW9ucygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2RlZmluaXRpb25zO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhIG1hdGVyaWFsIG5vZGUgYnkgaXRzIHVuaXF1ZSBpZGVudGlmaWVyLlxuICAgKiBAcGFyYW0gbWF0ZXJpYWxOb2RlVWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBtYXRlcmlhbCBub2RlXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBub2RlIGluc3RhbmNlXG4gICAqL1xuICBzdGF0aWMgZ2V0TWF0ZXJpYWxOb2RlKG1hdGVyaWFsTm9kZVVpZDogTWF0ZXJpYWxOb2RlVUlEKSB7XG4gICAgcmV0dXJuIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Lm1hdGVyaWFsTm9kZXNbbWF0ZXJpYWxOb2RlVWlkXTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uIGFycmF5IGZvciB0aGlzIG1hdGVyaWFsLlxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uXG4gICAqL1xuICBnZXQgX3NlbWFudGljc0luZm9BcnJheSgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3NlbWFudGljcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBtYXRlcmlhbCBzdXBwb3J0cyBza2VsZXRhbCBhbmltYXRpb24uXG4gICAqIEByZXR1cm5zIFRydWUgaWYgc2tpbm5pbmcgaXMgZW5hYmxlZFxuICAgKi9cbiAgZ2V0IGlzU2tpbm5pbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc1NraW5uaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIG1vcnBoIHRhcmdldCBhbmltYXRpb24uXG4gICAqIEByZXR1cm5zIFRydWUgaWYgbW9ycGhpbmcgaXMgZW5hYmxlZFxuICAgKi9cbiAgZ2V0IGlzTW9ycGhpbmcoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19pc01vcnBoaW5nO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIG1hdGVyaWFsIHN1cHBvcnRzIGxpZ2h0aW5nIGNhbGN1bGF0aW9ucy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsaWdodGluZyBpcyBlbmFibGVkXG4gICAqL1xuICBnZXQgaXNMaWdodGluZygpIHtcbiAgICByZXR1cm4gdGhpcy5fX2lzTGlnaHRpbmc7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgc2hhZGVyIHNlbWFudGljcyBpbmZvcm1hdGlvbiBhcnJheSBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICpcbiAgICogQSBzZW1hbnRpYyBuYW1lIG1heSBhcnJpdmUgbW9yZSB0aGFuIG9uY2U6IGEgY3VzdG9tIHNoYWRlciBjYW4gcmVmbGVjdCBhXG4gICAqIHBhcmFtZXRlciBmcm9tIGl0cyBvd24gYC8vICNwYXJhbWAgZGVjbGFyYXRpb24gd2hpbGUgdGhlIG1hdGVyaWFsIGZhY3RvcnlcbiAgICogZGVjbGFyZXMgdGhlIHNhbWUgcGFyYW1ldGVyIGV4cGxpY2l0bHkgKGZvciBleGFtcGxlLCB0aGUgcmF5bWFyY2hpbmdcbiAgICogVW5pZm9ybSBub2RlcykuIFRoZSBtYXRlcmlhbCdzIGZpZWxkIG1hcHMgYW5kIHRoZSBidWZmZXIgdmlldyBhY2Nlc3NvcnMgYXJlXG4gICAqIGtleWVkIGJ5IHRoZSBzZW1hbnRpYyBuYW1lLCBzbyBhIGR1cGxpY2F0ZSBsZWF2ZXMgYSBKUy1zaWRlIGZpZWxkIHBvaW50aW5nXG4gICAqIGF0IGFub3RoZXIgcGFyYW1ldGVyJ3MgbWVtb3J5IHdoaWxlIHRoZSBzaGFkZXIgcmVhZHMgdGhlIGZpcnN0IGVudHJ5J3NcbiAgICogc2xvdCwgYW5kIGBzZXRQYXJhbWV0ZXJgIHRoZW4gdXBkYXRlcyBhIHZhbHVlIG5vIHNoYWRlciByZWFkcy4gS2VlcCBhIHNpbmdsZVxuICAgKiBkZWZpbml0aW9uIHBlciBzZW1hbnRpYzogdGhlIGxhdGVyIGRlZmluaXRpb24gd2lucyAodGhlIGV4cGxpY2l0IGZhY3RvcnlcbiAgICogb25lIG92ZXIgdGhlIHJlZmxlY3RlZCBvbmUpIGF0IHRoZSBwb3NpdGlvbiBvZiBpdHMgZmlyc3QgYXBwZWFyYW5jZS5cbiAgICpcbiAgICogQHBhcmFtIHNoYWRlclNlbWFudGljc0luZm9BcnJheSAtIEFycmF5IG9mIHNoYWRlciBzZW1hbnRpY3MgaW5mb3JtYXRpb24gdG8gc2V0XG4gICAqL1xuICBzZXRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkoc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW10pIHtcbiAgICBjb25zdCB1bmlxdWVJbmZvQXJyYXkgPSBuZXcgTWFwPHN0cmluZywgU2hhZGVyU2VtYW50aWNzSW5mbz4oKTtcbiAgICBmb3IgKGNvbnN0IGluZm8gb2Ygc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5KSB7XG4gICAgICAvLyBNYXAuc2V0IG9uIGFuIGV4aXN0aW5nIGtleSBrZWVwcyB0aGUgZmlyc3QgaW5zZXJ0aW9uIHBvc2l0aW9uIGFuZFxuICAgICAgLy8gcmVwbGFjZXMgdGhlIHZhbHVlLCB3aGljaCBpcyB0aGUgd2FudGVkIFwibGF0ZXIgZGVmaW5pdGlvbiB3aW5zXCIgcnVsZS5cbiAgICAgIHVuaXF1ZUluZm9BcnJheS5zZXQoaW5mby5zZW1hbnRpYywgaW5mbyk7XG4gICAgfVxuICAgIGNvbnN0IGluZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdID0gW107XG4gICAgZm9yIChjb25zdCBpbmZvIG9mIHVuaXF1ZUluZm9BcnJheS52YWx1ZXMoKSkge1xuICAgICAgaW5mb0FycmF5LnB1c2goaW5mbyk7XG4gICAgfVxuXG4gICAgLy8gQ29uc3RydWN0IGEgc2V0IG9mIGV4aXN0aW5nIHRleHR1cmUgc2xvdCBpbmRpY2VzXG4gICAgY29uc3QgZXhpc3RpbmdUZXh0dXJlU2xvdEluZGljZXMgPSBuZXcgU2V0PG51bWJlcj4oKTtcbiAgICBleGlzdGluZ1RleHR1cmVTbG90SW5kaWNlcy5hZGQoMCk7IC8vIERhdGEgdGV4dHVyZSBzbG90IGluZGV4IGlzIDBcbiAgICBpbmZvQXJyYXkuZm9yRWFjaChpbmZvID0+IHtcbiAgICAgIGlmIChDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKSkge1xuICAgICAgICBjb25zdCB0ZXh0dXJlU2xvdEluZGV4ID0gaW5mby5pbml0aWFsVmFsdWVbMF07XG4gICAgICAgIGlmICh0ZXh0dXJlU2xvdEluZGV4ID4gMCkge1xuICAgICAgICAgIGV4aXN0aW5nVGV4dHVyZVNsb3RJbmRpY2VzLmFkZCh0ZXh0dXJlU2xvdEluZGV4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gQXNzaWduIG5ldyB0ZXh0dXJlIHNsb3QgaW5kaWNlcyB0byB0ZXh0dXJlcyB0aGF0IGhhdmUgbmVnYXRpdmUgc2xvdCBpbmRpY2VzXG4gICAgaW5mb0FycmF5LmZvckVhY2goaW5mbyA9PiB7XG4gICAgICBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVNsb3RJbmRleCA9IGluZm8uaW5pdGlhbFZhbHVlWzBdO1xuICAgICAgICBpZiAodGV4dHVyZVNsb3RJbmRleCA8IDApIHtcbiAgICAgICAgICBsZXQgbmV3VGV4dHVyZVNsb3RJbmRleCA9IC0xO1xuICAgICAgICAgIGZvciAobGV0IGkgPSAxOyBpIDwgMzI7IGkrKykge1xuICAgICAgICAgICAgaWYgKCFleGlzdGluZ1RleHR1cmVTbG90SW5kaWNlcy5oYXMoaSkpIHtcbiAgICAgICAgICAgICAgbmV3VGV4dHVyZVNsb3RJbmRleCA9IGk7XG4gICAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAobmV3VGV4dHVyZVNsb3RJbmRleCA9PT0gLTEpIHtcbiAgICAgICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICAgICAgIGBBbGwgdGV4dHVyZSBzbG90cyAoMS0zMSkgYXJlIG9jY3VwaWVkLiBDYW5ub3QgYXNzaWduIGEgdmFsaWQgc2xvdCBmb3Igc2VtYW50aWMgXCIke2luZm8uc2VtYW50aWN9XCIuIFRoaXMgbWF5IGNhdXNlIHJlbmRlcmluZyBpc3N1ZXMuYFxuICAgICAgICAgICAgKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgaW5mby5pbml0aWFsVmFsdWVbMF0gPSBuZXdUZXh0dXJlU2xvdEluZGV4O1xuICAgICAgICAgIGV4aXN0aW5nVGV4dHVyZVNsb3RJbmRpY2VzLmFkZChuZXdUZXh0dXJlU2xvdEluZGV4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5fX3NlbWFudGljcyA9IGluZm9BcnJheTtcbiAgICB0aGlzLm1ha2VNYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgaW5kZXggb2YgdGhlIHByaW1pdGl2ZSBhbW9uZyB0aGUgcHJpbWl0aXZlcyB3aXRoIG1vcnBoIHRhcmdldHMgKGB1X2N1cnJlbnRQcmltaXRpdmVJZHhgKSwgd2l0aCB3aGljaFxuICAgKiB0aGUgV2ViR0wyIHZlcnRleCBzaGFkZXIgcmVhZHMgdGhlIG1vcnBoIG9mZnNldHMgYW5kIHdlaWdodHMgb2YgdGhlIHByaW1pdGl2ZS5cbiAgICogRG9lcyBub3RoaW5nIHVubGVzcyB0aGlzIG1hdGVyaWFsIGNvbnRlbnQgaXMgbW9ycGhpbmcgYW5kIHRoZSBwcmltaXRpdmUgaGFzIG1vcnBoIHRhcmdldHMuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lXG4gICAqIEBwYXJhbSBzaGFkZXJQcm9ncmFtIC0gVGhlIFdlYkdMIHNoYWRlciBwcm9ncmFtXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGJlIGRyYXduXG4gICAqL1xuICBwcm90ZWN0ZWQgc2V0TW9ycGhJbmZvKGVuZ2luZTogRW5naW5lLCBzaGFkZXJQcm9ncmFtOiBXZWJHTFByb2dyYW0sIHByaW1pdGl2ZTogUHJpbWl0aXZlKSB7XG4gICAgaWYgKCF0aGlzLl9faXNNb3JwaGluZykge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBpZiAocHJpbWl0aXZlLnRhcmdldHMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcHJpbWl0aXZlSWR4ID0gKHByaW1pdGl2ZS5jb25zdHJ1Y3RvciBhcyB0eXBlb2YgUHJpbWl0aXZlKS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaChwcmltaXRpdmUucHJpbWl0aXZlVWlkKSE7XG4gICAgZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LnNldFVuaWZvcm1WYWx1ZShzaGFkZXJQcm9ncmFtLCAnY3VycmVudFByaW1pdGl2ZUlkeCcsIHRydWUsIHByaW1pdGl2ZUlkeCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBpbnRlcm5hbCBzZXR0aW5nIHBhcmFtZXRlcnMgdG8gR1BVIGZvciBXZWJHTCBwZXIgc2hhZGVyIHByb2dyYW0uXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBvdmVycmlkZGVuIGJ5IGRlcml2ZWQgY2xhc3NlcyB0byBwcm92aWRlIHNwZWNpZmljIHBhcmFtZXRlciBoYW5kbGluZy5cbiAgICogQHBhcmFtIHBhcmFtcyAtIE9iamVjdCBjb250YWluaW5nIG1hdGVyaWFsLCBzaGFkZXIgcHJvZ3JhbSwgZmlyc3RUaW1lIGZsYWcsIGFuZCByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJTaGFkZXJQcm9ncmFtKF9wYXJhbXM6IHt9KSB7fVxuXG4gIC8qKlxuICAgKiBTZXRzIGludGVybmFsIHNldHRpbmcgcGFyYW1ldGVycyB0byBHUFUgZm9yIFdlYkdMIHBlciBtYXRlcmlhbC5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIG92ZXJyaWRkZW4gYnkgZGVyaXZlZCBjbGFzc2VzIHRvIHByb3ZpZGUgc3BlY2lmaWMgcGFyYW1ldGVyIGhhbmRsaW5nLlxuICAgKiBAcGFyYW0gcGFyYW1zIC0gT2JqZWN0IGNvbnRhaW5pbmcgbWF0ZXJpYWwsIHNoYWRlciBwcm9ncmFtLCBmaXJzdFRpbWUgZmxhZywgYW5kIHJlbmRlcmluZyBhcmd1bWVudHNcbiAgICovXG4gIF9zZXRJbnRlcm5hbFNldHRpbmdQYXJhbWV0ZXJzVG9HcHVXZWJHTFBlck1hdGVyaWFsKF9wYXJhbXM6IHt9KSB7fVxuXG4gIC8qKlxuICAgKiBTZXRzIGludGVybmFsIHNldHRpbmcgcGFyYW1ldGVycyB0byBHUFUgZm9yIFdlYkdMIHBlciBwcmltaXRpdmUuXG4gICAqIFRoaXMgbWV0aG9kIHNob3VsZCBiZSBvdmVycmlkZGVuIGJ5IGRlcml2ZWQgY2xhc3NlcyB0byBwcm92aWRlIHNwZWNpZmljIHBhcmFtZXRlciBoYW5kbGluZy5cbiAgICogQHBhcmFtIHBhcmFtcyAtIE9iamVjdCBjb250YWluaW5nIG1hdGVyaWFsLCBzaGFkZXIgcHJvZ3JhbSwgZmlyc3RUaW1lIGZsYWcsIGFuZCByZW5kZXJpbmcgYXJndW1lbnRzXG4gICAqL1xuICBfc2V0SW50ZXJuYWxTZXR0aW5nUGFyYW1ldGVyc1RvR3B1V2ViR0xQZXJQcmltaXRpdmUoX3BhcmFtczoge30pIHt9XG5cbiAgLyoqXG4gICAqIFNldHMgaW50ZXJuYWwgc2V0dGluZyBwYXJhbWV0ZXJzIHRvIEdQVSBmb3IgV2ViR1BVLlxuICAgKiBUaGlzIG1ldGhvZCBzaG91bGQgYmUgb3ZlcnJpZGRlbiBieSBkZXJpdmVkIGNsYXNzZXMgdG8gcHJvdmlkZSBzcGVjaWZpYyBwYXJhbWV0ZXIgaGFuZGxpbmcuXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBPYmplY3QgY29udGFpbmluZyBtYXRlcmlhbCBhbmQgV2ViR1BVIHJlbmRlcmluZyBhcmd1bWVudHNcbiAgICovXG4gIF9zZXRJbnRlcm5hbFNldHRpbmdQYXJhbWV0ZXJzVG9HcHVXZWJHcHUoX3BhcmFtczoge30pIHt9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNoYWRlciBkZWZpbml0aW9uIHN0cmluZyBmb3IgdGhpcyBtYXRlcmlhbC5cbiAgICogVGhpcyBtZXRob2Qgc2hvdWxkIGJlIG92ZXJyaWRkZW4gYnkgZGVyaXZlZCBjbGFzc2VzIHRvIHByb3ZpZGUgc3BlY2lmaWMgZGVmaW5pdGlvbnMuXG4gICAqIEByZXR1cm5zIEVtcHR5IHN0cmluZyBieSBkZWZhdWx0XG4gICAqL1xuICBnZXREZWZpbml0aW9uKCkge1xuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyBzaGFkZXIgcmVmbGVjdGlvbiB0byBleHRyYWN0IHNlbWFudGljcyBpbmZvcm1hdGlvbiBmcm9tIHZlcnRleCBhbmQgcGl4ZWwgc2hhZGVycy5cbiAgICogQHBhcmFtIHZlcnRleFNoYWRlciAtIFRoZSB2ZXJ0ZXggc2hhZGVyIG9iamVjdCBmb3IgV2ViR0xcbiAgICogQHBhcmFtIHBpeGVsU2hhZGVyIC0gVGhlIHBpeGVsIHNoYWRlciBvYmplY3QgZm9yIFdlYkdMXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTaGFkZXJXZWJHcHUgLSBUaGUgdmVydGV4IHNoYWRlciBvYmplY3QgZm9yIFdlYkdQVVxuICAgKiBAcGFyYW0gcGl4ZWxTaGFkZXJXZWJHcHUgLSBUaGUgcGl4ZWwgc2hhZGVyIG9iamVjdCBmb3IgV2ViR1BVXG4gICAqIEBwYXJhbSBkZWZpbml0aW9ucyAtIEFycmF5IG9mIHNoYWRlciBkZWZpbml0aW9uc1xuICAgKiBAcmV0dXJucyBBcnJheSBvZiBzaGFkZXIgc2VtYW50aWNzIGluZm9ybWF0aW9uXG4gICAqL1xuICBwcm90ZWN0ZWQgZG9TaGFkZXJSZWZsZWN0aW9uKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHZlcnRleFNoYWRlcjogU2hhZGVyaXR5T2JqZWN0LFxuICAgIHBpeGVsU2hhZGVyOiBTaGFkZXJpdHlPYmplY3QsXG4gICAgdmVydGV4U2hhZGVyV2ViR3B1OiBTaGFkZXJpdHlPYmplY3QsXG4gICAgcGl4ZWxTaGFkZXJXZWJHcHU6IFNoYWRlcml0eU9iamVjdCxcbiAgICBkZWZpbml0aW9uczogc3RyaW5nW11cbiAgKSB7XG4gICAgLy8gU3RvcmUgdGhlIGVuZ2luZSByZWZlcmVuY2UgZm9yIHRoaXMgbWF0ZXJpYWwgY29udGVudFxuICAgIHRoaXMuX2VuZ2luZSA9IGVuZ2luZTtcblxuICAgIGNvbnN0IGRlZmluaXRpb25zU3RyID0gZGVmaW5pdGlvbnMuam9pbignJyk7XG4gICAgY29uc3QgcmVmbGVjdGVkTWFwID0gQWJzdHJhY3RNYXRlcmlhbENvbnRlbnQuX19nZXRSZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXlNYXAoZW5naW5lLm9iamVjdFVJRCk7XG4gICAgY29uc3QgcmVmbGVjdGVkU2hhZGVyU2VtYW50aWNzSW5mb0FycmF5ID0gcmVmbGVjdGVkTWFwLmdldCh0aGlzLl9fbWF0ZXJpYWxOYW1lICsgZGVmaW5pdGlvbnNTdHIpO1xuICAgIGlmIChyZWZsZWN0ZWRTaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHJlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheS5jb25jYXQoKTtcbiAgICB9XG5cbiAgICBsZXQgcHJlcHJvY2Vzc2VkVmVydGV4U2hhZGVyRGF0YToge1xuICAgICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5OiBTaGFkZXJTZW1hbnRpY3NJbmZvW107XG4gICAgICBzaGFkZXJpdHlPYmplY3Q6IFNoYWRlcml0eU9iamVjdDtcbiAgICB9O1xuICAgIGxldCBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlckRhdGE6IHtcbiAgICAgIHNoYWRlclNlbWFudGljc0luZm9BcnJheTogU2hhZGVyU2VtYW50aWNzSW5mb1tdO1xuICAgICAgc2hhZGVyaXR5T2JqZWN0OiBTaGFkZXJpdHlPYmplY3Q7XG4gICAgfTtcbiAgICBpZiAoZW5naW5lLnJlbmRlckJhY2tlbmQgPT09IFJlbmRlckJhY2tlbmQuV2ViR1BVKSB7XG4gICAgICBjb25zdCBwcmVwcm9jZXNzZWRWZXJ0ZXhTaGFkZXIgPSBTaGFkZXJpdHkucHJvY2Vzc1ByYWdtYSh2ZXJ0ZXhTaGFkZXJXZWJHcHUhLCBmYWxzZSwgZGVmaW5pdGlvbnMpO1xuICAgICAgY29uc3QgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXIgPSBTaGFkZXJpdHkucHJvY2Vzc1ByYWdtYShwaXhlbFNoYWRlcldlYkdwdSEsIGZhbHNlLCBkZWZpbml0aW9ucyk7XG5cbiAgICAgIHByZXByb2Nlc3NlZFZlcnRleFNoYWRlckRhdGEgPSBTaGFkZXJpdHlVdGlsaXR5V2ViR1BVLmdldFNoYWRlckRhdGFSZWZsZWN0aW9uKGVuZ2luZSwgcHJlcHJvY2Vzc2VkVmVydGV4U2hhZGVyKTtcbiAgICAgIHByZXByb2Nlc3NlZFBpeGVsU2hhZGVyRGF0YSA9IFNoYWRlcml0eVV0aWxpdHlXZWJHUFUuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlcik7XG4gICAgICBjb25zdCB2ZXJ0ZXhTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdQVS5nZXRTaGFkZXJEYXRhUmVmbGVjdGlvbihlbmdpbmUsIHZlcnRleFNoYWRlcldlYkdwdSEpO1xuICAgICAgY29uc3QgcGl4ZWxTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdQVS5nZXRTaGFkZXJEYXRhUmVmbGVjdGlvbihlbmdpbmUsIHBpeGVsU2hhZGVyV2ViR3B1ISk7XG5cbiAgICAgIHRoaXMuc2V0VmVydGV4U2hhZGVyaXR5T2JqZWN0KHZlcnRleFNoYWRlckRhdGEuc2hhZGVyaXR5T2JqZWN0LCBlbmdpbmUpO1xuICAgICAgdGhpcy5zZXRQaXhlbFNoYWRlcml0eU9iamVjdChwaXhlbFNoYWRlckRhdGEuc2hhZGVyaXR5T2JqZWN0LCBlbmdpbmUpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBwcmVwcm9jZXNzZWRWZXJ0ZXhTaGFkZXIgPSBTaGFkZXJpdHkucHJvY2Vzc1ByYWdtYSh2ZXJ0ZXhTaGFkZXIsIHRydWUsIGRlZmluaXRpb25zKTtcbiAgICAgIGNvbnN0IHByZXByb2Nlc3NlZFBpeGVsU2hhZGVyID0gU2hhZGVyaXR5LnByb2Nlc3NQcmFnbWEocGl4ZWxTaGFkZXIsIHRydWUsIGRlZmluaXRpb25zKTtcblxuICAgICAgcHJlcHJvY2Vzc2VkVmVydGV4U2hhZGVyRGF0YSA9IFNoYWRlcml0eVV0aWxpdHlXZWJHTC5nZXRTaGFkZXJEYXRhUmVmbGVjdGlvbihlbmdpbmUsIHByZXByb2Nlc3NlZFZlcnRleFNoYWRlcik7XG4gICAgICBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlckRhdGEgPSBTaGFkZXJpdHlVdGlsaXR5V2ViR0wuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCBwcmVwcm9jZXNzZWRQaXhlbFNoYWRlcik7XG5cbiAgICAgIGNvbnN0IHZlcnRleFNoYWRlckRhdGEgPSBTaGFkZXJpdHlVdGlsaXR5V2ViR0wuZ2V0U2hhZGVyRGF0YVJlZmxlY3Rpb24oZW5naW5lLCB2ZXJ0ZXhTaGFkZXIpO1xuICAgICAgY29uc3QgcGl4ZWxTaGFkZXJEYXRhID0gU2hhZGVyaXR5VXRpbGl0eVdlYkdMLmdldFNoYWRlckRhdGFSZWZsZWN0aW9uKGVuZ2luZSwgcGl4ZWxTaGFkZXIpO1xuXG4gICAgICB0aGlzLnNldFZlcnRleFNoYWRlcml0eU9iamVjdCh2ZXJ0ZXhTaGFkZXJEYXRhLnNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICAgIHRoaXMuc2V0UGl4ZWxTaGFkZXJpdHlPYmplY3QocGl4ZWxTaGFkZXJEYXRhLnNoYWRlcml0eU9iamVjdCwgZW5naW5lKTtcbiAgICB9XG5cbiAgICBjb25zdCBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXk6IFNoYWRlclNlbWFudGljc0luZm9bXSA9IFtdO1xuXG4gICAgZm9yIChjb25zdCB2ZXJ0ZXhTaGFkZXJTZW1hbnRpY3NJbmZvIG9mIHByZXByb2Nlc3NlZFZlcnRleFNoYWRlckRhdGEuc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5KSB7XG4gICAgICB2ZXJ0ZXhTaGFkZXJTZW1hbnRpY3NJbmZvLnN0YWdlID0gU2hhZGVyVHlwZS5WZXJ0ZXhTaGFkZXI7XG4gICAgICBzaGFkZXJTZW1hbnRpY3NJbmZvQXJyYXkucHVzaCh2ZXJ0ZXhTaGFkZXJTZW1hbnRpY3NJbmZvKTtcbiAgICB9XG4gICAgZm9yIChjb25zdCBwaXhlbFNoYWRlclNlbWFudGljc0luZm8gb2YgcHJlcHJvY2Vzc2VkUGl4ZWxTaGFkZXJEYXRhLnNoYWRlclNlbWFudGljc0luZm9BcnJheSkge1xuICAgICAgY29uc3QgZm91bmRTaGFkZXJTZW1hbnRpY3NJbmZvID0gc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LmZpbmQoKHZlcnRleEluZm86IFNoYWRlclNlbWFudGljc0luZm8pID0+IHtcbiAgICAgICAgaWYgKHZlcnRleEluZm8uc2VtYW50aWMgPT09IHBpeGVsU2hhZGVyU2VtYW50aWNzSW5mby5zZW1hbnRpYykge1xuICAgICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH0pO1xuICAgICAgaWYgKGZvdW5kU2hhZGVyU2VtYW50aWNzSW5mbykge1xuICAgICAgICBmb3VuZFNoYWRlclNlbWFudGljc0luZm8uc3RhZ2UgPSBTaGFkZXJUeXBlLlZlcnRleEFuZFBpeGVsU2hhZGVyO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcGl4ZWxTaGFkZXJTZW1hbnRpY3NJbmZvLnN0YWdlID0gU2hhZGVyVHlwZS5QaXhlbFNoYWRlcjtcbiAgICAgICAgc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LnB1c2gocGl4ZWxTaGFkZXJTZW1hbnRpY3NJbmZvKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmVmbGVjdGVkTWFwLnNldCh0aGlzLl9fbWF0ZXJpYWxOYW1lICsgZGVmaW5pdGlvbnNTdHIsIHNoYWRlclNlbWFudGljc0luZm9BcnJheSk7XG5cbiAgICByZXR1cm4gc2hhZGVyU2VtYW50aWNzSW5mb0FycmF5LmNvbmNhdCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENsZWFucyB1cCBzdGF0aWMgY2FjaGVzIGZvciBhIHNwZWNpZmljIEVuZ2luZSBpbnN0YW5jZS5cbiAgICogVGhpcyBzaG91bGQgYmUgY2FsbGVkIHdoZW4gdGhlIEVuZ2luZSBpcyBkZXN0cm95ZWQgdG8gcHJldmVudCBzdGFsZSByZWZlcmVuY2VzLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIEVuZ2luZSBpbnN0YW5jZSBiZWluZyBkZXN0cm95ZWRcbiAgICogQGludGVybmFsIENhbGxlZCBmcm9tIEVuZ2luZS5kZXN0cm95KClcbiAgICovXG4gIHN0YXRpYyBfY2xlYW51cEZvckVuZ2luZShlbmdpbmU6IEVuZ2luZSk6IHZvaWQge1xuICAgIEFic3RyYWN0TWF0ZXJpYWxDb250ZW50Ll9fdmVydGV4U2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3BpeGVsU2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lLmRlbGV0ZShlbmdpbmUub2JqZWN0VUlEKTtcbiAgICBBYnN0cmFjdE1hdGVyaWFsQ29udGVudC5fX3JlZmxlY3RlZFNoYWRlclNlbWFudGljc0luZm9BcnJheU1hcFBlckVuZ2luZS5kZWxldGUoZW5naW5lLm9iamVjdFVJRCk7XG5cbiAgICAvLyBOb3RlOiBXZSBkb24ndCByZXNldCBfX21hdGVyaWFsQ29udGVudENvdW50IGFzIFVJRHMgc2hvdWxkIHJlbWFpbiB1bmlxdWUgYWNyb3NzIGVuZ2luZSBpbnN0YW5jZXNcbiAgICAvLyBOb3RlOiBXZSBkb24ndCBjbGVhciBtYXRlcmlhbE5vZGVzIGFzIHRoZXkgbWF5IHN0aWxsIGJlIHJlZmVyZW5jZWRcbiAgICAvLyBOb3RlOiBMaWdodCBhcnJheXMgYW5kIHRtcCB2ZWN0b3JzIGFyZSBqdXN0IHJldXNhYmxlIGJ1ZmZlcnMsIG5vIG5lZWQgdG8gY2xlYXJcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLE9BQU8scUJBQStDO0FBQ3RELFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQXFCO0FBRTlCLFNBQVMsa0JBQXVDO0FBRWhELFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsY0FBYztBQUV2QixTQUFTLHlCQUF5Qiw4QkFBOEI7QUFDaEUsU0FBUywwQkFBMEIsK0JBQStCO0FBR2xFLElBQU0sd0JBQ0osT0FBTyxpQkFBaUIsZUFBZSxlQUFlLHlCQUF5QjtBQUVqRixJQUFNLHlCQUNKLE9BQU8sa0JBQWtCLGVBQWUsZ0JBQWdCLDBCQUEwQjtBQUdwRixJQUFNLFlBQWEsZ0JBQXdCLFdBQVc7QUFRL0MsSUFBZSwyQkFBZixNQUFlLGlDQUFnQyxTQUFTO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBd0Y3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QkFBMkIseUJBQXlCLEtBQUssQ0FBQyxlQUFvQztBQUNsRyxZQUFJLFdBQVcsYUFBYSx5QkFBeUIsVUFBVTtBQUM3RCxpQkFBTztBQUFBLFFBQ1Q7QUFDQSxlQUFPO0FBQUEsTUFDVCxDQUFDO0FBQ0QsVUFBSSwwQkFBMEI7QUFDNUIsaUNBQXlCLFFBQVEsV0FBVztBQUFBLE1BQzlDLE9BQU87QUFDTCxpQ0FBeUIsUUFBUSxXQUFXO0FBQzVDLGlDQUF5QixLQUFLLHdCQUF3QjtBQUFBLE1BQ3hEO0FBQUEsSUFDRjtBQUNBLGlCQUFhLElBQUksS0FBS0EsS0FBaUIsZ0JBQWdCLHdCQUF3QjtBQUUvRSxXQUFPLHlCQUF5QixPQUFPO0FBQUEsRUFDekM7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsT0FBTyxrQkFBa0IsUUFBc0I7QUFDN0MsNkJBQXdCTyxHQUFvQyxPQUFPLE9BQU8sU0FBUztBQUNuRiw2QkFBd0JFLEdBQW1DLE9BQU8sT0FBTyxTQUFTO0FBQ2xGLDZCQUF3QkUsR0FBZ0QsT0FBTyxPQUFPLFNBQVM7QUFBQSxFQUtqRztBQUNGO0FBcmVzQix5QkFXYixnQkFBMkMsQ0FBQztBQVgvQix5QkFrQkhDLEtBQWdCLGVBQWUsS0FBSztBQWxCakMseUJBbUJIQyxLQUFnQixlQUFlLEtBQUs7QUFuQmpDLHlCQXdCTFIsS0FBeUI7QUFBQTtBQXhCcEIseUJBNEJMRSxLQUFpRixvQkFBSSxJQUFJO0FBNUJwRix5QkE2QkxFLEtBQWdGLG9CQUFJLElBQUk7QUE3Qm5GLHlCQThCTEUsS0FDYixvQkFBSSxJQUFJO0FBL0JMLElBQWUsMEJBQWY7IiwKICAibmFtZXMiOiBbIl9fc2VtYW50aWNzIiwgIl9fZGVmaW5pdGlvbnMiLCAiX19tYXRlcmlhbFNlbWFudGljc1ZhcmlhbnROYW1lIiwgIl9fbWF0ZXJpYWxWYXJpYXRpb25JZGVudGlmaWVyIiwgIl9fbWF0ZXJpYWxOYW1lIiwgIl9faXNNb3JwaGluZyIsICJfX2lzU2tpbm5pbmciLCAiX19pc0xpZ2h0aW5nIiwgIl9fbWF0ZXJpYWxDb250ZW50VWlkIiwgIl9fbWF0ZXJpYWxDb250ZW50Q291bnQiLCAiX19nZXRWZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXAiLCAiX192ZXJ0ZXhTaGFkZXJpdHlPYmplY3RNYXBQZXJFbmdpbmUiLCAiX19nZXRQaXhlbFNoYWRlcml0eU9iamVjdE1hcCIsICJfX3BpeGVsU2hhZGVyaXR5T2JqZWN0TWFwUGVyRW5naW5lIiwgIl9fZ2V0UmVmbGVjdGVkU2hhZGVyU2VtYW50aWNzSW5mb0FycmF5TWFwIiwgIl9fcmVmbGVjdGVkU2hhZGVyU2VtYW50aWNzSW5mb0FycmF5TWFwUGVyRW5naW5lIiwgIl9fdG1wX3ZlY3RvcjQiLCAiX190bXBfdmVjdG9yMiJdCn0K
