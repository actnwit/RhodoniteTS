// src/webgl/debug/ShaderParameterDebugger.ts
import { Component } from "../../foundation/core/Component.js";
import { BufferUse } from "../../foundation/definitions/BufferUse.js";
import { CompositionType } from "../../foundation/definitions/CompositionType.js";
import { RenderBackend } from "../../foundation/definitions/RenderBackend.js";
import {
  decodeComponentMember,
  decodeGlobalProperty,
  decodeMaterialProperty,
  decodeVariableLengthComponentMember
} from "./BufferLayoutDecoder.js";
var MAX_ARRAY_ELEMENTS = 4;
var MAX_SERIALIZED_ARRAY_LENGTH = 16;
function getBackend(engine) {
  if (RenderBackend.isWebGL2Backend(engine.renderBackend)) {
    return "WebGL2";
  }
  if (RenderBackend.isWebGpuBackend(engine.renderBackend)) {
    return "WebGPU";
  }
  return "None";
}
function getBufferWidth(engine, backend) {
  var _a, _b;
  if (backend !== "WebGL2") {
    return 0;
  }
  try {
    return (_b = (_a = engine.getCurrentWebGLContextWrapper()) == null ? void 0 : _a.getMaxTextureSize()) != null ? _b : 0;
  } catch (_e) {
    return 0;
  }
}
function createLayoutSource(engine, width) {
  const read = (byteOffset, count) => engine.memoryManager.readFloat32Array(BufferUse.GPUInstanceData, byteOffset, count);
  return {
    width,
    readVec4: (vec4Index) => {
      const values = read(vec4Index * 16, 4);
      if (values == null) {
        return null;
      }
      return [values[0], values[1], values[2], values[3]];
    },
    readScalar: (scalarIndex) => {
      const values = read(scalarIndex * 4, 1);
      return values == null ? null : values[0];
    }
  };
}
function serializeTypedArray(array) {
  const length = Math.min(array.length, MAX_SERIALIZED_ARRAY_LENGTH);
  const values = [];
  for (let i = 0; i < length; i++) {
    values.push(array[i]);
  }
  if (array.length > MAX_SERIALIZED_ARRAY_LENGTH) {
    return { values, length: array.length, truncated: true };
  }
  return values;
}
function serializeArray(array) {
  const length = Math.min(array.length, MAX_SERIALIZED_ARRAY_LENGTH);
  const values = [];
  for (let i = 0; i < length; i++) {
    values.push(serializeValue(array[i]));
  }
  if (array.length > MAX_SERIALIZED_ARRAY_LENGTH) {
    return { values, length: array.length, truncated: true };
  }
  return values;
}
function serializeValue(value) {
  if (value == null) {
    return null;
  }
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (ArrayBuffer.isView(value)) {
    return serializeTypedArray(value);
  }
  if (Array.isArray(value)) {
    return serializeArray(value);
  }
  if (typeof value === "object") {
    const anyValue = value;
    if (ArrayBuffer.isView(anyValue._v)) {
      return serializeTypedArray(anyValue._v);
    }
    if (Array.isArray(anyValue._v)) {
      return serializeArray(anyValue._v);
    }
    if (ArrayBuffer.isView(anyValue.elements)) {
      return serializeTypedArray(anyValue.elements);
    }
    if (Array.isArray(anyValue.elements)) {
      return serializeArray(anyValue.elements);
    }
    const numeric = {};
    for (const key of ["x", "y", "z", "w", "r", "g", "b", "a"]) {
      if (typeof anyValue[key] === "number") {
        numeric[key] = anyValue[key];
      }
    }
    if (Object.keys(numeric).length > 0) {
      return numeric;
    }
    try {
      const json = JSON.stringify(value);
      if (json != null && json.length <= 2e3) {
        return JSON.parse(json);
      }
    } catch (_e) {
    }
    return String(value);
  }
  return String(value);
}
function getTextureBindingInfo(value, backend) {
  var _a, _b, _c, _d;
  if (!Array.isArray(value)) {
    return void 0;
  }
  const slot = typeof value[0] === "number" ? value[0] : null;
  const texture = value[1];
  const sampler = value[2];
  return {
    unit: backend === "WebGL2" ? slot : null,
    binding: slot,
    textureUid: (_b = (_a = texture == null ? void 0 : texture.objectUID) != null ? _a : texture == null ? void 0 : texture.uid) != null ? _b : null,
    samplerUid: (_d = (_c = sampler == null ? void 0 : sampler.objectUID) != null ? _c : sampler == null ? void 0 : sampler.uid) != null ? _d : null
  };
}
function interpretTexels(location) {
  var _a;
  if (location == null || location.vec4s.length === 0) {
    return null;
  }
  const flat = location.vec4s.flat();
  const offset = location.scalarIndex != null ? location.scalarIndex % 4 : 0;
  switch (location.fetchFunction) {
    case "fetchElement":
    case "fetchVec4":
      return location.vec4s[0];
    case "fetchScalarNo16BytesAligned":
      return (_a = flat[offset]) != null ? _a : null;
    case "fetchVec2No16BytesAligned":
      return flat.slice(offset, offset + 2);
    case "fetchVec3No16BytesAligned":
      return flat.slice(offset, offset + 3);
    case "fetchMat3No16BytesAligned":
      return flat.slice(offset, offset + 9);
    case "fetchMat4No16BytesAligned":
      return flat.slice(offset, offset + 16);
    case "fetchMat4":
      return location.vec4s;
    case "fetchMat3":
      return location.vec4s.map((vec4) => [vec4[0], vec4[1], vec4[2]]);
    case "fetchMat2":
    case "fetchMat2No16BytesAligned":
      return location.vec4s[0];
    case "fetchMat4x3":
      return location.vec4s;
    default:
      return location.vec4s;
  }
}
var ShaderParameterDebugger = class _ShaderParameterDebugger {
  static reportMaterial(engine, material, primitive) {
    var _a, _b;
    const backend = getBackend(engine);
    const renderBackend = engine.renderBackend.str;
    const available = backend !== "None";
    if (!available) {
      return {
        available: false,
        reason: `Shader parameter inspection is available in WebGL2 and WebGPU (current: ${renderBackend}).`,
        backend,
        renderBackend,
        materialTypeName: material.materialTypeName,
        materialUID: material.materialUID,
        materialSID: material.materialSID,
        materialCountPerBufferView: 0,
        bufferViewIndex: 0,
        shaderProgramUid: -1,
        bufferWidth: 0,
        sharedProgramMaterialMismatch: false,
        entries: []
      };
    }
    const bufferWidth = getBufferWidth(engine, backend);
    const layout = createLayoutSource(engine, bufferWidth);
    const isWebGPU = backend === "WebGPU";
    const materialCountPerBufferView = (_a = engine.materialRepository.getMaterialCountPerBufferView(material.materialTypeName)) != null ? _a : 1;
    const bufferViewIndex = Math.floor(material.materialSID / materialCountPerBufferView);
    const shaderProgramUid = _ShaderParameterDebugger.$D(material, primitive);
    const realUniforms = !isWebGPU && shaderProgramUid >= 0 ? _ShaderParameterDebugger.readRealUniforms(engine, shaderProgramUid) : null;
    const entries = [];
    for (const info of material.fieldsInfoArray) {
      const isTexture = CompositionType.isTexture(info.compositionType);
      const source = isTexture ? "texture" : isWebGPU ? info.soloDatum ? "soloDatum" : "storageBuffer" : info.needUniformInDataTextureMode ? "uniform" : info.soloDatum ? "soloDatum" : "dataTexture";
      const entry = {
        semantic: info.semantic,
        stage: info.stage.str,
        compositionType: info.compositionType.str,
        componentType: info.componentType.str,
        arrayLength: info.arrayLength,
        isTexture,
        isInternalSetting: info.isInternalSetting === true,
        needUniformInDataTextureMode: info.needUniformInDataTextureMode === true,
        soloDatum: info.soloDatum === true,
        source,
        valuePreview: isTexture ? null : serializeValue(material.getParameter(info.semantic))
      };
      if (isTexture) {
        entry.texture = getTextureBindingInfo(material.getTextureParameter(info.semantic), backend);
      } else {
        const offsets = engine.materialRepository.getLocationOffsetOfMemberOfMaterial(
          engine,
          material.materialTypeName,
          info.semantic
        );
        entry.buffer = decodeMaterialProperty({
          info,
          offsets,
          materialSID: material.materialSID,
          materialCountPerBufferView,
          layout,
          maxArrayElements: MAX_ARRAY_ELEMENTS
        });
        if (source === "uniform") {
          for (const location of entry.buffer.locations) {
            location.warnings.push("The shader reads this value from a real uniform, not from the data texture.");
          }
        }
      }
      if (realUniforms != null) {
        entry.realUniform = (_b = realUniforms.get(info.semantic)) != null ? _b : { locationFound: false, value: null };
      }
      entries.push(entry);
    }
    return {
      available: true,
      backend,
      renderBackend,
      materialTypeName: material.materialTypeName,
      materialUID: material.materialUID,
      materialSID: material.materialSID,
      materialCountPerBufferView,
      bufferViewIndex,
      shaderProgramUid,
      bufferWidth,
      sharedProgramMaterialMismatch: !isWebGPU && shaderProgramUid >= 0 ? _ShaderParameterDebugger.aE(engine, shaderProgramUid, material) : false,
      entries
    };
  }
  static reportGlobals(engine, shaderProgramUid) {
    const backend = getBackend(engine);
    const renderBackend = engine.renderBackend.str;
    const available = backend !== "None";
    if (!available) {
      return {
        available: false,
        reason: `Shader parameter inspection is available in WebGL2 and WebGPU (current: ${renderBackend}).`,
        backend,
        renderBackend,
        bufferWidth: 0,
        shaderProgramUid: -1,
        entries: []
      };
    }
    const bufferWidth = getBufferWidth(engine, backend);
    const layout = createLayoutSource(engine, bufferWidth);
    const isWebGPU = backend === "WebGPU";
    const realUniforms = !isWebGPU && shaderProgramUid != null && shaderProgramUid >= 0 ? _ShaderParameterDebugger.readRealUniforms(engine, shaderProgramUid) : null;
    const entries = engine.globalDataRepository.getPropertyTable().map((property) => {
      var _a;
      const info = property.info;
      const source = isWebGPU ? "storageBuffer" : info.needUniformInDataTextureMode ? "uniform" : "dataTexture";
      const entry = {
        semantic: info.semantic,
        stage: info.stage.str,
        compositionType: info.compositionType.str,
        componentType: info.componentType.str,
        arrayLength: info.arrayLength,
        isTexture: false,
        isInternalSetting: info.isInternalSetting === true,
        needUniformInDataTextureMode: info.needUniformInDataTextureMode === true,
        soloDatum: false,
        source,
        valuePreview: serializeValue(property.value)
      };
      entry.buffer = decodeGlobalProperty({
        info,
        offset: property.vec4Index,
        layout,
        maxArrayElements: MAX_ARRAY_ELEMENTS
      });
      if (source === "uniform") {
        for (const location of entry.buffer.locations) {
          location.warnings.push("The shader reads this value from a real uniform, not from the data texture.");
        }
      }
      if (realUniforms != null) {
        entry.realUniform = (_a = realUniforms.get(info.semantic)) != null ? _a : { locationFound: false, value: null };
      }
      return entry;
    });
    return {
      available: true,
      backend,
      renderBackend,
      bufferWidth,
      shaderProgramUid: shaderProgramUid != null ? shaderProgramUid : -1,
      entries
    };
  }
  static reportComponent(engine, component) {
    var _a;
    const componentClass = component.constructor;
    const componentClassName = componentClass.name;
    const backend = getBackend(engine);
    const available = backend !== "None";
    if (!available) {
      return {
        available: false,
        reason: `Shader parameter inspection is available in WebGL2 and WebGPU (current: ${engine.renderBackend.str}).`,
        backend,
        componentClassName,
        componentSID: component.componentSID,
        componentCountPerBufferView: 0,
        entries: []
      };
    }
    const memberInfoMap = Component.getMemberInfo(engine).get(componentClass);
    if (memberInfoMap == null) {
      return {
        available: false,
        reason: `No member information is registered for ${componentClassName}.`,
        backend,
        componentClassName,
        componentSID: component.componentSID,
        componentCountPerBufferView: 0,
        entries: []
      };
    }
    const isWebGPU = backend === "WebGPU";
    const componentCountPerBufferView = (_a = Component.getComponentCountPerBufferView(engine).get(componentClass)) != null ? _a : 1;
    const arrayLengthMap = Component.getArrayLengthOfMember(engine).get(componentClass);
    const bufferWidth = getBufferWidth(engine, backend);
    const layout = createLayoutSource(engine, bufferWidth);
    const entries = [];
    for (const [memberName, memberInfo] of memberInfoMap) {
      if (memberInfo.bufferUse !== BufferUse.GPUInstanceData) {
        continue;
      }
      const offsets = Component.getLocationOffsetOfMemberOfComponent(engine, componentClass, memberName);
      const arrayLength = arrayLengthMap == null ? void 0 : arrayLengthMap.get(memberName);
      let buffer;
      if (memberInfo.isVariableLength === true) {
        const locationMemberName = Component._getVariableLengthLocationMemberName(memberName);
        const locationOffsets = Component.getLocationOffsetOfMemberOfComponent(
          engine,
          componentClass,
          locationMemberName
        );
        buffer = decodeVariableLengthComponentMember({
          memberInfo: { compositionType: memberInfo.compositionType, arrayLength, isVariableLength: true },
          offsets,
          locationMemberOffsets: locationOffsets,
          componentSID: component.componentSID,
          componentCountPerBufferView,
          layout,
          maxArrayElements: MAX_ARRAY_ELEMENTS
        });
      } else {
        buffer = decodeComponentMember({
          memberInfo: { compositionType: memberInfo.compositionType, arrayLength },
          offsets,
          componentSID: component.componentSID,
          componentCountPerBufferView,
          layout,
          maxArrayElements: MAX_ARRAY_ELEMENTS
        });
      }
      entries.push({
        semantic: memberName,
        stage: memberInfo.shaderType.str,
        compositionType: memberInfo.compositionType.str,
        componentType: memberInfo.componentType.str,
        arrayLength,
        isTexture: false,
        isInternalSetting: false,
        needUniformInDataTextureMode: false,
        soloDatum: false,
        source: isWebGPU ? "storageBuffer" : "dataTexture",
        valuePreview: interpretTexels(buffer.locations[0]),
        buffer
      });
    }
    return {
      available: true,
      backend,
      componentClassName,
      componentSID: component.componentSID,
      componentCountPerBufferView,
      entries
    };
  }
  static reportEntity(engine, entity) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    const materials = [];
    const mesh = (_a = entity.tryToGetMesh()) == null ? void 0 : _a.mesh;
    if (mesh != null) {
      for (const primitive of mesh.primitives) {
        materials.push(_ShaderParameterDebugger.reportMaterial(engine, primitive.material, primitive));
      }
    }
    const components = [];
    const candidates = [
      (_b = entity.tryToGetSceneGraph) == null ? void 0 : _b.call(entity),
      (_c = entity.tryToGetTransform) == null ? void 0 : _c.call(entity),
      (_d = entity.tryToGetCamera) == null ? void 0 : _d.call(entity),
      (_e = entity.tryToGetLight) == null ? void 0 : _e.call(entity),
      (_f = entity.tryToGetSkeletal) == null ? void 0 : _f.call(entity),
      (_g = entity.tryToGetBlendShape) == null ? void 0 : _g.call(entity),
      (_h = entity.tryToGetMeshRenderer) == null ? void 0 : _h.call(entity),
      (_i = entity.tryToGetPhysics) == null ? void 0 : _i.call(entity)
    ];
    for (const component of candidates) {
      if (component != null) {
        components.push(_ShaderParameterDebugger.reportComponent(engine, component));
      }
    }
    return { entityUID: entity.entityUID, materials, components };
  }
  static reportAll(engine) {
    var _a;
    const liveMaterials = engine.materialRepository.getAllMaterials().map((ref) => ref.deref()).filter((material) => material != null);
    const materials = liveMaterials.map((material) => _ShaderParameterDebugger.reportMaterial(engine, material));
    const firstProgram = (_a = materials.find((report) => report.shaderProgramUid >= 0)) == null ? void 0 : _a.shaderProgramUid;
    const globals = _ShaderParameterDebugger.reportGlobals(engine, firstProgram);
    return { globals, materials };
  }
  static readRealUniforms(engine, shaderProgramUid) {
    if (getBackend(engine) !== "WebGL2") {
      return null;
    }
    const program = engine.webglResourceRepository.getWebGLResource(shaderProgramUid);
    if (program == null) {
      return null;
    }
    const glw = engine.getCurrentWebGLContextWrapper();
    if (glw == null) {
      return null;
    }
    const gl = glw.getRawContext();
    const result = /* @__PURE__ */ new Map();
    const infoMap = program._shaderSemanticsInfoMap;
    if (infoMap != null) {
      for (const semantic of infoMap.keys()) {
        const location = program[semantic];
        if (location == null) {
          result.set(semantic, { locationFound: false, value: null });
          continue;
        }
        try {
          result.set(semantic, {
            locationFound: true,
            value: serializeValue(gl.getUniform(program, location))
          });
        } catch (_e) {
          result.set(semantic, { locationFound: false, value: null });
        }
      }
    }
    for (const basicName of ["dataTexture", "currentComponentSIDs"]) {
      const location = program[basicName];
      if (location == null) {
        continue;
      }
      try {
        result.set(basicName, {
          locationFound: true,
          value: serializeValue(gl.getUniform(program, location))
        });
      } catch (_e) {
        result.set(basicName, { locationFound: false, value: null });
      }
    }
    return result;
  }
  static decode(engine, vec4Index) {
    const backend = getBackend(engine);
    if (backend === "None") {
      return null;
    }
    const width = getBufferWidth(engine, backend);
    const layout = createLayoutSource(engine, width);
    return {
      vec4Index,
      byteOffset: vec4Index * 16,
      row: width > 0 ? Math.floor(vec4Index / width) : -1,
      col: width > 0 ? vec4Index % width : -1,
      vec4: layout.readVec4(vec4Index)
    };
  }
  static formatEntries(entries) {
    var _a, _b, _c;
    const rows = [];
    for (const entry of entries) {
      if (entry.buffer == null || entry.buffer.locations.length === 0) {
        rows.push({
          semantic: entry.semantic,
          arrayElement: "",
          source: entry.source,
          value: entry.valuePreview,
          fetch: "",
          vec4: "",
          byteOffset: "",
          row: "",
          col: "",
          vec4s: "",
          uniform: ((_a = entry.realUniform) == null ? void 0 : _a.locationFound) ? entry.realUniform.value : "",
          warnings: ""
        });
        continue;
      }
      for (const location of entry.buffer.locations) {
        rows.push({
          semantic: entry.semantic,
          arrayElement: (_b = location.arrayElement) != null ? _b : "",
          source: entry.source,
          value: entry.valuePreview,
          fetch: location.fetchFunction,
          vec4: location.vec4Index,
          byteOffset: location.byteOffset,
          row: location.row >= 0 ? location.row : "",
          col: location.col >= 0 ? location.col : "",
          vec4s: location.vec4s.map((vec4) => vec4.join(",")).join(" | "),
          uniform: ((_c = entry.realUniform) == null ? void 0 : _c.locationFound) ? entry.realUniform.value : "",
          warnings: location.warnings.join("; ")
        });
      }
    }
    return rows;
  }
  static format(report) {
    return {
      ...report,
      entries: _ShaderParameterDebugger.formatEntries(report.entries)
    };
  }
  static dumpMaterial(engine, material, primitive) {
    const report = _ShaderParameterDebugger.reportMaterial(engine, material, primitive);
    console.table(_ShaderParameterDebugger.formatEntries(report.entries));
    return report;
  }
  static dumpPrimitive(engine, primitive) {
    return _ShaderParameterDebugger.dumpMaterial(engine, primitive.material, primitive);
  }
  static dumpGlobals(engine, shaderProgramUid) {
    const report = _ShaderParameterDebugger.reportGlobals(engine, shaderProgramUid);
    console.table(_ShaderParameterDebugger.formatEntries(report.entries));
    return report;
  }
  static dumpEntity(engine, entity) {
    const report = _ShaderParameterDebugger.reportEntity(engine, entity);
    for (const material of report.materials) {
      console.log(`Material: ${material.materialTypeName} (SID ${material.materialSID})`);
      console.table(_ShaderParameterDebugger.formatEntries(material.entries));
    }
    return report;
  }
  static dumpAll(engine) {
    const report = _ShaderParameterDebugger.reportAll(engine);
    console.log("Globals");
    console.table(_ShaderParameterDebugger.formatEntries(report.globals.entries));
    for (const material of report.materials) {
      console.log(`Material: ${material.materialTypeName} (SID ${material.materialSID})`);
      console.table(_ShaderParameterDebugger.formatEntries(material.entries));
    }
    return report;
  }
  static installConsoleHelpers(engine, target = typeof window !== "undefined" ? window : void 0) {
    if (target == null) {
      return;
    }
    target.RnShaderParameters = {
      reportAll: () => _ShaderParameterDebugger.reportAll(engine),
      reportMaterial: (material, primitive) => _ShaderParameterDebugger.reportMaterial(engine, material, primitive),
      reportEntity: (entity) => _ShaderParameterDebugger.reportEntity(engine, entity),
      globals: (shaderProgramUid) => _ShaderParameterDebugger.reportGlobals(engine, shaderProgramUid),
      decode: (vec4Index) => _ShaderParameterDebugger.decode(engine, vec4Index),
      dumpAll: () => _ShaderParameterDebugger.dumpAll(engine),
      dumpPrimitive: (primitive) => _ShaderParameterDebugger.dumpPrimitive(engine, primitive)
    };
  }
  static $D(material, primitive) {
    if (primitive != null) {
      return material.getShaderProgramUid(primitive);
    }
    for (const belongPrimitive of material.getBelongPrimitives().values()) {
      return material.getShaderProgramUid(belongPrimitive);
    }
    return -1;
  }
  static aE(engine, shaderProgramUid, material) {
    const program = engine.webglResourceRepository.getWebGLResource(shaderProgramUid);
    if (program == null || program._material == null) {
      return false;
    }
    return program._material.deref() !== material;
  }
};
export {
  ShaderParameterDebugger,
  serializeValue
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2RlYnVnL1NoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgSUVudGl0eSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0xQcm9ncmFtIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTEV4dGVuZGVkVHlwZXMnO1xuaW1wb3J0IHtcbiAgdHlwZSBCdWZmZXJMYXlvdXRTb3VyY2UsXG4gIGRlY29kZUNvbXBvbmVudE1lbWJlcixcbiAgZGVjb2RlR2xvYmFsUHJvcGVydHksXG4gIGRlY29kZU1hdGVyaWFsUHJvcGVydHksXG4gIGRlY29kZVZhcmlhYmxlTGVuZ3RoQ29tcG9uZW50TWVtYmVyLFxufSBmcm9tICcuL0J1ZmZlckxheW91dERlY29kZXInO1xuaW1wb3J0IHR5cGUge1xuICBBbGxQYXJhbWV0ZXJSZXBvcnQsXG4gIEJ1ZmZlckxvY2F0aW9uLFxuICBDb21wb25lbnRQYXJhbWV0ZXJSZXBvcnQsXG4gIEVudGl0eVBhcmFtZXRlclJlcG9ydCxcbiAgR2xvYmFsUGFyYW1ldGVyUmVwb3J0LFxuICBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydCxcbiAgUmF3VmVjNCxcbiAgUmVhbFVuaWZvcm1JbmZvLFxuICBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kLFxuICBTaGFkZXJQYXJhbWV0ZXJFbnRyeSxcbiAgU2hhZGVyUGFyYW1ldGVyU291cmNlLFxuICBUZXh0dXJlQmluZGluZ0luZm8sXG59IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBNQVhfQVJSQVlfRUxFTUVOVFMgPSA0O1xuY29uc3QgTUFYX1NFUklBTElaRURfQVJSQVlfTEVOR1RIID0gMTY7XG5cbmZ1bmN0aW9uIGdldEJhY2tlbmQoZW5naW5lOiBFbmdpbmUpOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kIHtcbiAgaWYgKFJlbmRlckJhY2tlbmQuaXNXZWJHTDJCYWNrZW5kKGVuZ2luZS5yZW5kZXJCYWNrZW5kKSkge1xuICAgIHJldHVybiAnV2ViR0wyJztcbiAgfVxuICBpZiAoUmVuZGVyQmFja2VuZC5pc1dlYkdwdUJhY2tlbmQoZW5naW5lLnJlbmRlckJhY2tlbmQpKSB7XG4gICAgcmV0dXJuICdXZWJHUFUnO1xuICB9XG4gIHJldHVybiAnTm9uZSc7XG59XG5cbmZ1bmN0aW9uIGdldEJ1ZmZlcldpZHRoKGVuZ2luZTogRW5naW5lLCBiYWNrZW5kOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kKTogbnVtYmVyIHtcbiAgaWYgKGJhY2tlbmQgIT09ICdXZWJHTDInKSB7XG4gICAgcmV0dXJuIDA7XG4gIH1cbiAgdHJ5IHtcbiAgICByZXR1cm4gZW5naW5lLmdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCk/LmdldE1heFRleHR1cmVTaXplKCkgPz8gMDtcbiAgfSBjYXRjaCAoX2UpIHtcbiAgICByZXR1cm4gMDtcbiAgfVxufVxuXG5mdW5jdGlvbiBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lOiBFbmdpbmUsIHdpZHRoOiBudW1iZXIpOiBCdWZmZXJMYXlvdXRTb3VyY2Uge1xuICBjb25zdCByZWFkID0gKGJ5dGVPZmZzZXQ6IG51bWJlciwgY291bnQ6IG51bWJlcikgPT5cbiAgICBlbmdpbmUubWVtb3J5TWFuYWdlci5yZWFkRmxvYXQzMkFycmF5KEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsIGJ5dGVPZmZzZXQsIGNvdW50KTtcbiAgcmV0dXJuIHtcbiAgICB3aWR0aCxcbiAgICByZWFkVmVjNDogKHZlYzRJbmRleDogbnVtYmVyKTogUmF3VmVjNCB8IG51bGwgPT4ge1xuICAgICAgY29uc3QgdmFsdWVzID0gcmVhZCh2ZWM0SW5kZXggKiAxNiwgNCk7XG4gICAgICBpZiAodmFsdWVzID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICByZXR1cm4gW3ZhbHVlc1swXSwgdmFsdWVzWzFdLCB2YWx1ZXNbMl0sIHZhbHVlc1szXV07XG4gICAgfSxcbiAgICByZWFkU2NhbGFyOiAoc2NhbGFySW5kZXg6IG51bWJlcik6IG51bWJlciB8IG51bGwgPT4ge1xuICAgICAgY29uc3QgdmFsdWVzID0gcmVhZChzY2FsYXJJbmRleCAqIDQsIDEpO1xuICAgICAgcmV0dXJuIHZhbHVlcyA9PSBudWxsID8gbnVsbCA6IHZhbHVlc1swXTtcbiAgICB9LFxuICB9O1xufVxuXG5mdW5jdGlvbiBzZXJpYWxpemVUeXBlZEFycmF5KGFycmF5OiBBcnJheUxpa2U8bnVtYmVyPik6IHVua25vd24ge1xuICBjb25zdCBsZW5ndGggPSBNYXRoLm1pbihhcnJheS5sZW5ndGgsIE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCk7XG4gIGNvbnN0IHZhbHVlczogbnVtYmVyW10gPSBbXTtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgIHZhbHVlcy5wdXNoKGFycmF5W2ldKTtcbiAgfVxuICBpZiAoYXJyYXkubGVuZ3RoID4gTUFYX1NFUklBTElaRURfQVJSQVlfTEVOR1RIKSB7XG4gICAgcmV0dXJuIHsgdmFsdWVzLCBsZW5ndGg6IGFycmF5Lmxlbmd0aCwgdHJ1bmNhdGVkOiB0cnVlIH07XG4gIH1cbiAgcmV0dXJuIHZhbHVlcztcbn1cblxuZnVuY3Rpb24gc2VyaWFsaXplQXJyYXkoYXJyYXk6IHVua25vd25bXSk6IHVua25vd24ge1xuICBjb25zdCBsZW5ndGggPSBNYXRoLm1pbihhcnJheS5sZW5ndGgsIE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCk7XG4gIGNvbnN0IHZhbHVlczogdW5rbm93bltdID0gW107XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgbGVuZ3RoOyBpKyspIHtcbiAgICB2YWx1ZXMucHVzaChzZXJpYWxpemVWYWx1ZShhcnJheVtpXSkpO1xuICB9XG4gIGlmIChhcnJheS5sZW5ndGggPiBNQVhfU0VSSUFMSVpFRF9BUlJBWV9MRU5HVEgpIHtcbiAgICByZXR1cm4geyB2YWx1ZXMsIGxlbmd0aDogYXJyYXkubGVuZ3RoLCB0cnVuY2F0ZWQ6IHRydWUgfTtcbiAgfVxuICByZXR1cm4gdmFsdWVzO1xufVxuXG4vKipcbiAqIENvbnZlcnRzIG1hdGggY2xhc3NlcywgdHlwZWQgYXJyYXlzIGFuZCB0ZXh0dXJlIHR1cGxlcyB0byBwbGFpbiBKU09OIHZhbHVlcy5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHNlcmlhbGl6ZVZhbHVlKHZhbHVlOiB1bmtub3duKTogdW5rbm93biB7XG4gIGlmICh2YWx1ZSA9PSBudWxsKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ251bWJlcicgfHwgdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJyB8fCB0eXBlb2YgdmFsdWUgPT09ICdib29sZWFuJykge1xuICAgIHJldHVybiB2YWx1ZTtcbiAgfVxuICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KHZhbHVlKSkge1xuICAgIHJldHVybiBzZXJpYWxpemVUeXBlZEFycmF5KHZhbHVlIGFzIHVua25vd24gYXMgQXJyYXlMaWtlPG51bWJlcj4pO1xuICB9XG4gIGlmIChBcnJheS5pc0FycmF5KHZhbHVlKSkge1xuICAgIHJldHVybiBzZXJpYWxpemVBcnJheSh2YWx1ZSk7XG4gIH1cbiAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcpIHtcbiAgICBjb25zdCBhbnlWYWx1ZSA9IHZhbHVlIGFzIGFueTtcbiAgICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KGFueVZhbHVlLl92KSkge1xuICAgICAgcmV0dXJuIHNlcmlhbGl6ZVR5cGVkQXJyYXkoYW55VmFsdWUuX3YgYXMgQXJyYXlMaWtlPG51bWJlcj4pO1xuICAgIH1cbiAgICBpZiAoQXJyYXkuaXNBcnJheShhbnlWYWx1ZS5fdikpIHtcbiAgICAgIHJldHVybiBzZXJpYWxpemVBcnJheShhbnlWYWx1ZS5fdik7XG4gICAgfVxuICAgIGlmIChBcnJheUJ1ZmZlci5pc1ZpZXcoYW55VmFsdWUuZWxlbWVudHMpKSB7XG4gICAgICByZXR1cm4gc2VyaWFsaXplVHlwZWRBcnJheShhbnlWYWx1ZS5lbGVtZW50cyBhcyBBcnJheUxpa2U8bnVtYmVyPik7XG4gICAgfVxuICAgIGlmIChBcnJheS5pc0FycmF5KGFueVZhbHVlLmVsZW1lbnRzKSkge1xuICAgICAgcmV0dXJuIHNlcmlhbGl6ZUFycmF5KGFueVZhbHVlLmVsZW1lbnRzKTtcbiAgICB9XG4gICAgY29uc3QgbnVtZXJpYzogUmVjb3JkPHN0cmluZywgbnVtYmVyPiA9IHt9O1xuICAgIGZvciAoY29uc3Qga2V5IG9mIFsneCcsICd5JywgJ3onLCAndycsICdyJywgJ2cnLCAnYicsICdhJ10pIHtcbiAgICAgIGlmICh0eXBlb2YgYW55VmFsdWVba2V5XSA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgbnVtZXJpY1trZXldID0gYW55VmFsdWVba2V5XTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKE9iamVjdC5rZXlzKG51bWVyaWMpLmxlbmd0aCA+IDApIHtcbiAgICAgIHJldHVybiBudW1lcmljO1xuICAgIH1cbiAgICB0cnkge1xuICAgICAgY29uc3QganNvbiA9IEpTT04uc3RyaW5naWZ5KHZhbHVlKTtcbiAgICAgIGlmIChqc29uICE9IG51bGwgJiYganNvbi5sZW5ndGggPD0gMjAwMCkge1xuICAgICAgICByZXR1cm4gSlNPTi5wYXJzZShqc29uKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChfZSkge1xuICAgICAgLy8gRmFsbCB0aHJvdWdoIHRvIFN0cmluZygpLlxuICAgIH1cbiAgICByZXR1cm4gU3RyaW5nKHZhbHVlKTtcbiAgfVxuICByZXR1cm4gU3RyaW5nKHZhbHVlKTtcbn1cblxuZnVuY3Rpb24gZ2V0VGV4dHVyZUJpbmRpbmdJbmZvKHZhbHVlOiB1bmtub3duLCBiYWNrZW5kOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kKTogVGV4dHVyZUJpbmRpbmdJbmZvIHwgdW5kZWZpbmVkIHtcbiAgaWYgKCFBcnJheS5pc0FycmF5KHZhbHVlKSkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cbiAgY29uc3Qgc2xvdCA9IHR5cGVvZiB2YWx1ZVswXSA9PT0gJ251bWJlcicgPyB2YWx1ZVswXSA6IG51bGw7XG4gIGNvbnN0IHRleHR1cmUgPSB2YWx1ZVsxXSBhcyBhbnk7XG4gIGNvbnN0IHNhbXBsZXIgPSB2YWx1ZVsyXSBhcyBhbnk7XG4gIHJldHVybiB7XG4gICAgdW5pdDogYmFja2VuZCA9PT0gJ1dlYkdMMicgPyBzbG90IDogbnVsbCxcbiAgICBiaW5kaW5nOiBzbG90LFxuICAgIHRleHR1cmVVaWQ6IHRleHR1cmU/Lm9iamVjdFVJRCA/PyB0ZXh0dXJlPy51aWQgPz8gbnVsbCxcbiAgICBzYW1wbGVyVWlkOiBzYW1wbGVyPy5vYmplY3RVSUQgPz8gc2FtcGxlcj8udWlkID8/IG51bGwsXG4gIH07XG59XG5cbmZ1bmN0aW9uIGludGVycHJldFRleGVscyhsb2NhdGlvbjogQnVmZmVyTG9jYXRpb24gfCB1bmRlZmluZWQpOiB1bmtub3duIHtcbiAgaWYgKGxvY2F0aW9uID09IG51bGwgfHwgbG9jYXRpb24udmVjNHMubGVuZ3RoID09PSAwKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgY29uc3QgZmxhdCA9IGxvY2F0aW9uLnZlYzRzLmZsYXQoKTtcbiAgY29uc3Qgb2Zmc2V0ID0gbG9jYXRpb24uc2NhbGFySW5kZXggIT0gbnVsbCA/IGxvY2F0aW9uLnNjYWxhckluZGV4ICUgNCA6IDA7XG4gIHN3aXRjaCAobG9jYXRpb24uZmV0Y2hGdW5jdGlvbikge1xuICAgIGNhc2UgJ2ZldGNoRWxlbWVudCc6XG4gICAgY2FzZSAnZmV0Y2hWZWM0JzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0c1swXTtcbiAgICBjYXNlICdmZXRjaFNjYWxhck5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXRbb2Zmc2V0XSA/PyBudWxsO1xuICAgIGNhc2UgJ2ZldGNoVmVjMk5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXQuc2xpY2Uob2Zmc2V0LCBvZmZzZXQgKyAyKTtcbiAgICBjYXNlICdmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBmbGF0LnNsaWNlKG9mZnNldCwgb2Zmc2V0ICsgMyk7XG4gICAgY2FzZSAnZmV0Y2hNYXQzTm8xNkJ5dGVzQWxpZ25lZCc6XG4gICAgICByZXR1cm4gZmxhdC5zbGljZShvZmZzZXQsIG9mZnNldCArIDkpO1xuICAgIGNhc2UgJ2ZldGNoTWF0NE5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXQuc2xpY2Uob2Zmc2V0LCBvZmZzZXQgKyAxNik7XG4gICAgY2FzZSAnZmV0Y2hNYXQ0JzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0cztcbiAgICBjYXNlICdmZXRjaE1hdDMnOlxuICAgICAgcmV0dXJuIGxvY2F0aW9uLnZlYzRzLm1hcCh2ZWM0ID0+IFt2ZWM0WzBdLCB2ZWM0WzFdLCB2ZWM0WzJdXSk7XG4gICAgY2FzZSAnZmV0Y2hNYXQyJzpcbiAgICBjYXNlICdmZXRjaE1hdDJObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0c1swXTtcbiAgICBjYXNlICdmZXRjaE1hdDR4Myc6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHM7XG4gICAgZGVmYXVsdDpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0cztcbiAgfVxufVxuXG4vKipcbiAqIEluc3BlY3RvciBmb3IgdGhlIHZhbHVlcyBSaG9kb25pdGUgdXBsb2FkcyB0byBXZWJHTDIgb3IgV2ViR1BVIHNoYWRlcnMuXG4gKlxuICogSXQgcmVwb3J0cyBib3RoIHRoZSBDUFUtc2lkZSB2YWx1ZSBvZiBhIHNoYWRlciBzZW1hbnRpYyBhbmQgdGhlIGxvY2F0aW9uL3ZhbHVlIHRoZVxuICogc2hhZGVyIHJlYWRzIGZyb20gdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUgb3IgdGhlIFdlYkdQVSBzdG9yYWdlIGJ1ZmZlciwgcGx1cyB0aGVcbiAqIHJlYWwgdW5pZm9ybSB2YWx1ZSB3aGVuIHRoZSBXZWJHTDIgc2hhZGVyIHVzZXMgb25lIChmb3JcbiAqIGBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlYCBhbmQgc2FtcGxlciB1bmlmb3JtcykuXG4gKlxuICogVGhlIGRlY29kZXIgcmVhZHMgdGhlIENQVS1zaWRlIEdQVUluc3RhbmNlRGF0YSBidWZmZXJzLCB3aGljaCBhcmUgdGhlIHNhbWUgYnl0ZXNcbiAqIHRoYXQgYXJlIHVwbG9hZGVkIHRvIHRoZSBHUFUuIEl0IGRvZXMgbm90IHJlYWQgYmFjayBHUFUgbWVtb3J5LlxuICovXG5leHBvcnQgY2xhc3MgU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIge1xuICBzdGF0aWMgcmVwb3J0TWF0ZXJpYWwoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlPzogUHJpbWl0aXZlKTogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IGJhY2tlbmQgPSBnZXRCYWNrZW5kKGVuZ2luZSk7XG4gICAgY29uc3QgcmVuZGVyQmFja2VuZCA9IGVuZ2luZS5yZW5kZXJCYWNrZW5kLnN0cjtcbiAgICBjb25zdCBhdmFpbGFibGUgPSBiYWNrZW5kICE9PSAnTm9uZSc7XG4gICAgaWYgKCFhdmFpbGFibGUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2YWlsYWJsZTogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogYFNoYWRlciBwYXJhbWV0ZXIgaW5zcGVjdGlvbiBpcyBhdmFpbGFibGUgaW4gV2ViR0wyIGFuZCBXZWJHUFUgKGN1cnJlbnQ6ICR7cmVuZGVyQmFja2VuZH0pLmAsXG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIHJlbmRlckJhY2tlbmQsXG4gICAgICAgIG1hdGVyaWFsVHlwZU5hbWU6IG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICAgIG1hdGVyaWFsVUlEOiBtYXRlcmlhbC5tYXRlcmlhbFVJRCxcbiAgICAgICAgbWF0ZXJpYWxTSUQ6IG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldzogMCxcbiAgICAgICAgYnVmZmVyVmlld0luZGV4OiAwLFxuICAgICAgICBzaGFkZXJQcm9ncmFtVWlkOiAtMSxcbiAgICAgICAgYnVmZmVyV2lkdGg6IDAsXG4gICAgICAgIHNoYXJlZFByb2dyYW1NYXRlcmlhbE1pc21hdGNoOiBmYWxzZSxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlcldpZHRoID0gZ2V0QnVmZmVyV2lkdGgoZW5naW5lLCBiYWNrZW5kKTtcbiAgICBjb25zdCBsYXlvdXQgPSBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lLCBidWZmZXJXaWR0aCk7XG4gICAgY29uc3QgaXNXZWJHUFUgPSBiYWNrZW5kID09PSAnV2ViR1BVJztcbiAgICBjb25zdCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyA9XG4gICAgICBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LmdldE1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUpID8/IDE7XG4gICAgY29uc3QgYnVmZmVyVmlld0luZGV4ID0gTWF0aC5mbG9vcihtYXRlcmlhbC5tYXRlcmlhbFNJRCAvIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuX19nZXRTaGFkZXJQcm9ncmFtVWlkKG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgIGNvbnN0IHJlYWxVbmlmb3JtcyA9XG4gICAgICAhaXNXZWJHUFUgJiYgc2hhZGVyUHJvZ3JhbVVpZCA+PSAwID8gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVhZFJlYWxVbmlmb3JtcyhlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQpIDogbnVsbDtcblxuICAgIGNvbnN0IGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckVudHJ5W10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IGluZm8gb2YgbWF0ZXJpYWwuZmllbGRzSW5mb0FycmF5KSB7XG4gICAgICBjb25zdCBpc1RleHR1cmUgPSBDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKTtcbiAgICAgIGNvbnN0IHNvdXJjZTogU2hhZGVyUGFyYW1ldGVyU291cmNlID0gaXNUZXh0dXJlXG4gICAgICAgID8gJ3RleHR1cmUnXG4gICAgICAgIDogaXNXZWJHUFVcbiAgICAgICAgICA/IGluZm8uc29sb0RhdHVtXG4gICAgICAgICAgICA/ICdzb2xvRGF0dW0nXG4gICAgICAgICAgICA6ICdzdG9yYWdlQnVmZmVyJ1xuICAgICAgICAgIDogaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlXG4gICAgICAgICAgICA/ICd1bmlmb3JtJ1xuICAgICAgICAgICAgOiBpbmZvLnNvbG9EYXR1bVxuICAgICAgICAgICAgICA/ICdzb2xvRGF0dW0nXG4gICAgICAgICAgICAgIDogJ2RhdGFUZXh0dXJlJztcblxuICAgICAgY29uc3QgZW50cnk6IFNoYWRlclBhcmFtZXRlckVudHJ5ID0ge1xuICAgICAgICBzZW1hbnRpYzogaW5mby5zZW1hbnRpYyxcbiAgICAgICAgc3RhZ2U6IGluZm8uc3RhZ2Uuc3RyLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IGluZm8uY29tcG9zaXRpb25UeXBlLnN0cixcbiAgICAgICAgY29tcG9uZW50VHlwZTogaW5mby5jb21wb25lbnRUeXBlLnN0cixcbiAgICAgICAgYXJyYXlMZW5ndGg6IGluZm8uYXJyYXlMZW5ndGgsXG4gICAgICAgIGlzVGV4dHVyZSxcbiAgICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IGluZm8uaXNJbnRlcm5hbFNldHRpbmcgPT09IHRydWUsXG4gICAgICAgIG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGU6IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSA9PT0gdHJ1ZSxcbiAgICAgICAgc29sb0RhdHVtOiBpbmZvLnNvbG9EYXR1bSA9PT0gdHJ1ZSxcbiAgICAgICAgc291cmNlLFxuICAgICAgICB2YWx1ZVByZXZpZXc6IGlzVGV4dHVyZSA/IG51bGwgOiBzZXJpYWxpemVWYWx1ZShtYXRlcmlhbC5nZXRQYXJhbWV0ZXIoaW5mby5zZW1hbnRpYykpLFxuICAgICAgfTtcblxuICAgICAgaWYgKGlzVGV4dHVyZSkge1xuICAgICAgICBlbnRyeS50ZXh0dXJlID0gZ2V0VGV4dHVyZUJpbmRpbmdJbmZvKG1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIoaW5mby5zZW1hbnRpYyksIGJhY2tlbmQpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3Qgb2Zmc2V0cyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnkuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mTWF0ZXJpYWwoXG4gICAgICAgICAgZW5naW5lLFxuICAgICAgICAgIG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICAgICAgaW5mby5zZW1hbnRpY1xuICAgICAgICApO1xuICAgICAgICBlbnRyeS5idWZmZXIgPSBkZWNvZGVNYXRlcmlhbFByb3BlcnR5KHtcbiAgICAgICAgICBpbmZvLFxuICAgICAgICAgIG9mZnNldHMsXG4gICAgICAgICAgbWF0ZXJpYWxTSUQ6IG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgICAgIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3LFxuICAgICAgICAgIGxheW91dCxcbiAgICAgICAgICBtYXhBcnJheUVsZW1lbnRzOiBNQVhfQVJSQVlfRUxFTUVOVFMsXG4gICAgICAgIH0pO1xuICAgICAgICBpZiAoc291cmNlID09PSAndW5pZm9ybScpIHtcbiAgICAgICAgICBmb3IgKGNvbnN0IGxvY2F0aW9uIG9mIGVudHJ5LmJ1ZmZlci5sb2NhdGlvbnMpIHtcbiAgICAgICAgICAgIGxvY2F0aW9uLndhcm5pbmdzLnB1c2goJ1RoZSBzaGFkZXIgcmVhZHMgdGhpcyB2YWx1ZSBmcm9tIGEgcmVhbCB1bmlmb3JtLCBub3QgZnJvbSB0aGUgZGF0YSB0ZXh0dXJlLicpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAocmVhbFVuaWZvcm1zICE9IG51bGwpIHtcbiAgICAgICAgZW50cnkucmVhbFVuaWZvcm0gPSByZWFsVW5pZm9ybXMuZ2V0KGluZm8uc2VtYW50aWMpID8/IHsgbG9jYXRpb25Gb3VuZDogZmFsc2UsIHZhbHVlOiBudWxsIH07XG4gICAgICB9XG5cbiAgICAgIGVudHJpZXMucHVzaChlbnRyeSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF2YWlsYWJsZTogdHJ1ZSxcbiAgICAgIGJhY2tlbmQsXG4gICAgICByZW5kZXJCYWNrZW5kLFxuICAgICAgbWF0ZXJpYWxUeXBlTmFtZTogbWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZSxcbiAgICAgIG1hdGVyaWFsVUlEOiBtYXRlcmlhbC5tYXRlcmlhbFVJRCxcbiAgICAgIG1hdGVyaWFsU0lEOiBtYXRlcmlhbC5tYXRlcmlhbFNJRCxcbiAgICAgIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3LFxuICAgICAgYnVmZmVyVmlld0luZGV4LFxuICAgICAgc2hhZGVyUHJvZ3JhbVVpZCxcbiAgICAgIGJ1ZmZlcldpZHRoLFxuICAgICAgc2hhcmVkUHJvZ3JhbU1hdGVyaWFsTWlzbWF0Y2g6XG4gICAgICAgICFpc1dlYkdQVSAmJiBzaGFkZXJQcm9ncmFtVWlkID49IDBcbiAgICAgICAgICA/IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLl9faXNQcm9ncmFtTWF0ZXJpYWxNaXNtYXRjaChlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQsIG1hdGVyaWFsKVxuICAgICAgICAgIDogZmFsc2UsXG4gICAgICBlbnRyaWVzLFxuICAgIH07XG4gIH1cblxuICBzdGF0aWMgcmVwb3J0R2xvYmFscyhlbmdpbmU6IEVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZD86IENHQVBJUmVzb3VyY2VIYW5kbGUpOiBHbG9iYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IGJhY2tlbmQgPSBnZXRCYWNrZW5kKGVuZ2luZSk7XG4gICAgY29uc3QgcmVuZGVyQmFja2VuZCA9IGVuZ2luZS5yZW5kZXJCYWNrZW5kLnN0cjtcbiAgICBjb25zdCBhdmFpbGFibGUgPSBiYWNrZW5kICE9PSAnTm9uZSc7XG4gICAgaWYgKCFhdmFpbGFibGUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2YWlsYWJsZTogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogYFNoYWRlciBwYXJhbWV0ZXIgaW5zcGVjdGlvbiBpcyBhdmFpbGFibGUgaW4gV2ViR0wyIGFuZCBXZWJHUFUgKGN1cnJlbnQ6ICR7cmVuZGVyQmFja2VuZH0pLmAsXG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIHJlbmRlckJhY2tlbmQsXG4gICAgICAgIGJ1ZmZlcldpZHRoOiAwLFxuICAgICAgICBzaGFkZXJQcm9ncmFtVWlkOiAtMSxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlcldpZHRoID0gZ2V0QnVmZmVyV2lkdGgoZW5naW5lLCBiYWNrZW5kKTtcbiAgICBjb25zdCBsYXlvdXQgPSBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lLCBidWZmZXJXaWR0aCk7XG4gICAgY29uc3QgaXNXZWJHUFUgPSBiYWNrZW5kID09PSAnV2ViR1BVJztcbiAgICBjb25zdCByZWFsVW5pZm9ybXMgPVxuICAgICAgIWlzV2ViR1BVICYmIHNoYWRlclByb2dyYW1VaWQgIT0gbnVsbCAmJiBzaGFkZXJQcm9ncmFtVWlkID49IDBcbiAgICAgICAgPyBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZWFkUmVhbFVuaWZvcm1zKGVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZClcbiAgICAgICAgOiBudWxsO1xuXG4gICAgY29uc3QgZW50cmllczogU2hhZGVyUGFyYW1ldGVyRW50cnlbXSA9IGVuZ2luZS5nbG9iYWxEYXRhUmVwb3NpdG9yeS5nZXRQcm9wZXJ0eVRhYmxlKCkubWFwKHByb3BlcnR5ID0+IHtcbiAgICAgIGNvbnN0IGluZm86IFNoYWRlclNlbWFudGljc0luZm8gPSBwcm9wZXJ0eS5pbmZvO1xuICAgICAgY29uc3Qgc291cmNlOiBTaGFkZXJQYXJhbWV0ZXJTb3VyY2UgPSBpc1dlYkdQVVxuICAgICAgICA/ICdzdG9yYWdlQnVmZmVyJ1xuICAgICAgICA6IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZVxuICAgICAgICAgID8gJ3VuaWZvcm0nXG4gICAgICAgICAgOiAnZGF0YVRleHR1cmUnO1xuICAgICAgY29uc3QgZW50cnk6IFNoYWRlclBhcmFtZXRlckVudHJ5ID0ge1xuICAgICAgICBzZW1hbnRpYzogaW5mby5zZW1hbnRpYyxcbiAgICAgICAgc3RhZ2U6IGluZm8uc3RhZ2Uuc3RyLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IGluZm8uY29tcG9zaXRpb25UeXBlLnN0cixcbiAgICAgICAgY29tcG9uZW50VHlwZTogaW5mby5jb21wb25lbnRUeXBlLnN0cixcbiAgICAgICAgYXJyYXlMZW5ndGg6IGluZm8uYXJyYXlMZW5ndGgsXG4gICAgICAgIGlzVGV4dHVyZTogZmFsc2UsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBpbmZvLmlzSW50ZXJuYWxTZXR0aW5nID09PSB0cnVlLFxuICAgICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlOiBpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUgPT09IHRydWUsXG4gICAgICAgIHNvbG9EYXR1bTogZmFsc2UsXG4gICAgICAgIHNvdXJjZSxcbiAgICAgICAgdmFsdWVQcmV2aWV3OiBzZXJpYWxpemVWYWx1ZShwcm9wZXJ0eS52YWx1ZSksXG4gICAgICB9O1xuICAgICAgZW50cnkuYnVmZmVyID0gZGVjb2RlR2xvYmFsUHJvcGVydHkoe1xuICAgICAgICBpbmZvLFxuICAgICAgICBvZmZzZXQ6IHByb3BlcnR5LnZlYzRJbmRleCxcbiAgICAgICAgbGF5b3V0LFxuICAgICAgICBtYXhBcnJheUVsZW1lbnRzOiBNQVhfQVJSQVlfRUxFTUVOVFMsXG4gICAgICB9KTtcbiAgICAgIGlmIChzb3VyY2UgPT09ICd1bmlmb3JtJykge1xuICAgICAgICBmb3IgKGNvbnN0IGxvY2F0aW9uIG9mIGVudHJ5LmJ1ZmZlci5sb2NhdGlvbnMpIHtcbiAgICAgICAgICBsb2NhdGlvbi53YXJuaW5ncy5wdXNoKCdUaGUgc2hhZGVyIHJlYWRzIHRoaXMgdmFsdWUgZnJvbSBhIHJlYWwgdW5pZm9ybSwgbm90IGZyb20gdGhlIGRhdGEgdGV4dHVyZS4nKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHJlYWxVbmlmb3JtcyAhPSBudWxsKSB7XG4gICAgICAgIGVudHJ5LnJlYWxVbmlmb3JtID0gcmVhbFVuaWZvcm1zLmdldChpbmZvLnNlbWFudGljKSA/PyB7IGxvY2F0aW9uRm91bmQ6IGZhbHNlLCB2YWx1ZTogbnVsbCB9O1xuICAgICAgfVxuICAgICAgcmV0dXJuIGVudHJ5O1xuICAgIH0pO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF2YWlsYWJsZTogdHJ1ZSxcbiAgICAgIGJhY2tlbmQsXG4gICAgICByZW5kZXJCYWNrZW5kLFxuICAgICAgYnVmZmVyV2lkdGgsXG4gICAgICBzaGFkZXJQcm9ncmFtVWlkOiBzaGFkZXJQcm9ncmFtVWlkID8/IC0xLFxuICAgICAgZW50cmllcyxcbiAgICB9O1xuICB9XG5cbiAgc3RhdGljIHJlcG9ydENvbXBvbmVudChlbmdpbmU6IEVuZ2luZSwgY29tcG9uZW50OiBDb21wb25lbnQpOiBDb21wb25lbnRQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IGNvbXBvbmVudENsYXNzID0gY29tcG9uZW50LmNvbnN0cnVjdG9yIGFzIHR5cGVvZiBDb21wb25lbnQ7XG4gICAgY29uc3QgY29tcG9uZW50Q2xhc3NOYW1lID0gY29tcG9uZW50Q2xhc3MubmFtZTtcbiAgICBjb25zdCBiYWNrZW5kID0gZ2V0QmFja2VuZChlbmdpbmUpO1xuICAgIGNvbnN0IGF2YWlsYWJsZSA9IGJhY2tlbmQgIT09ICdOb25lJztcbiAgICBpZiAoIWF2YWlsYWJsZSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgYXZhaWxhYmxlOiBmYWxzZSxcbiAgICAgICAgcmVhc29uOiBgU2hhZGVyIHBhcmFtZXRlciBpbnNwZWN0aW9uIGlzIGF2YWlsYWJsZSBpbiBXZWJHTDIgYW5kIFdlYkdQVSAoY3VycmVudDogJHtlbmdpbmUucmVuZGVyQmFja2VuZC5zdHJ9KS5gLFxuICAgICAgICBiYWNrZW5kLFxuICAgICAgICBjb21wb25lbnRDbGFzc05hbWUsXG4gICAgICAgIGNvbXBvbmVudFNJRDogY29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3OiAwLFxuICAgICAgICBlbnRyaWVzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgbWVtYmVySW5mb01hcCA9IENvbXBvbmVudC5nZXRNZW1iZXJJbmZvKGVuZ2luZSkuZ2V0KGNvbXBvbmVudENsYXNzKTtcbiAgICBpZiAobWVtYmVySW5mb01hcCA9PSBudWxsKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBhdmFpbGFibGU6IGZhbHNlLFxuICAgICAgICByZWFzb246IGBObyBtZW1iZXIgaW5mb3JtYXRpb24gaXMgcmVnaXN0ZXJlZCBmb3IgJHtjb21wb25lbnRDbGFzc05hbWV9LmAsXG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIGNvbXBvbmVudENsYXNzTmFtZSxcbiAgICAgICAgY29tcG9uZW50U0lEOiBjb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXc6IDAsXG4gICAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBpc1dlYkdQVSA9IGJhY2tlbmQgPT09ICdXZWJHUFUnO1xuICAgIGNvbnN0IGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyA9IENvbXBvbmVudC5nZXRDb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcoZW5naW5lKS5nZXQoY29tcG9uZW50Q2xhc3MpID8/IDE7XG4gICAgY29uc3QgYXJyYXlMZW5ndGhNYXAgPSBDb21wb25lbnQuZ2V0QXJyYXlMZW5ndGhPZk1lbWJlcihlbmdpbmUpLmdldChjb21wb25lbnRDbGFzcyk7XG4gICAgY29uc3QgYnVmZmVyV2lkdGggPSBnZXRCdWZmZXJXaWR0aChlbmdpbmUsIGJhY2tlbmQpO1xuICAgIGNvbnN0IGxheW91dCA9IGNyZWF0ZUxheW91dFNvdXJjZShlbmdpbmUsIGJ1ZmZlcldpZHRoKTtcbiAgICBjb25zdCBlbnRyaWVzOiBTaGFkZXJQYXJhbWV0ZXJFbnRyeVtdID0gW107XG5cbiAgICBmb3IgKGNvbnN0IFttZW1iZXJOYW1lLCBtZW1iZXJJbmZvXSBvZiBtZW1iZXJJbmZvTWFwKSB7XG4gICAgICBpZiAobWVtYmVySW5mby5idWZmZXJVc2UgIT09IEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBvZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChlbmdpbmUsIGNvbXBvbmVudENsYXNzLCBtZW1iZXJOYW1lKTtcbiAgICAgIGNvbnN0IGFycmF5TGVuZ3RoID0gYXJyYXlMZW5ndGhNYXA/LmdldChtZW1iZXJOYW1lKTtcbiAgICAgIGxldCBidWZmZXI7XG4gICAgICBpZiAobWVtYmVySW5mby5pc1ZhcmlhYmxlTGVuZ3RoID09PSB0cnVlKSB7XG4gICAgICAgIGNvbnN0IGxvY2F0aW9uTWVtYmVyTmFtZSA9IENvbXBvbmVudC5fZ2V0VmFyaWFibGVMZW5ndGhMb2NhdGlvbk1lbWJlck5hbWUobWVtYmVyTmFtZSk7XG4gICAgICAgIGNvbnN0IGxvY2F0aW9uT2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoXG4gICAgICAgICAgZW5naW5lLFxuICAgICAgICAgIGNvbXBvbmVudENsYXNzLFxuICAgICAgICAgIGxvY2F0aW9uTWVtYmVyTmFtZVxuICAgICAgICApO1xuICAgICAgICBidWZmZXIgPSBkZWNvZGVWYXJpYWJsZUxlbmd0aENvbXBvbmVudE1lbWJlcih7XG4gICAgICAgICAgbWVtYmVySW5mbzogeyBjb21wb3NpdGlvblR5cGU6IG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlLCBhcnJheUxlbmd0aCwgaXNWYXJpYWJsZUxlbmd0aDogdHJ1ZSB9LFxuICAgICAgICAgIG9mZnNldHMsXG4gICAgICAgICAgbG9jYXRpb25NZW1iZXJPZmZzZXRzOiBsb2NhdGlvbk9mZnNldHMsXG4gICAgICAgICAgY29tcG9uZW50U0lEOiBjb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyxcbiAgICAgICAgICBsYXlvdXQsXG4gICAgICAgICAgbWF4QXJyYXlFbGVtZW50czogTUFYX0FSUkFZX0VMRU1FTlRTLFxuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGJ1ZmZlciA9IGRlY29kZUNvbXBvbmVudE1lbWJlcih7XG4gICAgICAgICAgbWVtYmVySW5mbzogeyBjb21wb3NpdGlvblR5cGU6IG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlLCBhcnJheUxlbmd0aCB9LFxuICAgICAgICAgIG9mZnNldHMsXG4gICAgICAgICAgY29tcG9uZW50U0lEOiBjb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyxcbiAgICAgICAgICBsYXlvdXQsXG4gICAgICAgICAgbWF4QXJyYXlFbGVtZW50czogTUFYX0FSUkFZX0VMRU1FTlRTLFxuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgZW50cmllcy5wdXNoKHtcbiAgICAgICAgc2VtYW50aWM6IG1lbWJlck5hbWUsXG4gICAgICAgIHN0YWdlOiBtZW1iZXJJbmZvLnNoYWRlclR5cGUuc3RyLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IG1lbWJlckluZm8uY29tcG9zaXRpb25UeXBlLnN0cixcbiAgICAgICAgY29tcG9uZW50VHlwZTogbWVtYmVySW5mby5jb21wb25lbnRUeXBlLnN0cixcbiAgICAgICAgYXJyYXlMZW5ndGgsXG4gICAgICAgIGlzVGV4dHVyZTogZmFsc2UsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBmYWxzZSxcbiAgICAgICAgbmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZTogZmFsc2UsXG4gICAgICAgIHNvbG9EYXR1bTogZmFsc2UsXG4gICAgICAgIHNvdXJjZTogaXNXZWJHUFUgPyAnc3RvcmFnZUJ1ZmZlcicgOiAnZGF0YVRleHR1cmUnLFxuICAgICAgICB2YWx1ZVByZXZpZXc6IGludGVycHJldFRleGVscyhidWZmZXIubG9jYXRpb25zWzBdKSxcbiAgICAgICAgYnVmZmVyLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF2YWlsYWJsZTogdHJ1ZSxcbiAgICAgIGJhY2tlbmQsXG4gICAgICBjb21wb25lbnRDbGFzc05hbWUsXG4gICAgICBjb21wb25lbnRTSUQ6IGNvbXBvbmVudC5jb21wb25lbnRTSUQsXG4gICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcsXG4gICAgICBlbnRyaWVzLFxuICAgIH07XG4gIH1cblxuICBzdGF0aWMgcmVwb3J0RW50aXR5KGVuZ2luZTogRW5naW5lLCBlbnRpdHk6IElFbnRpdHkpOiBFbnRpdHlQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IG1hdGVyaWFsczogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnRbXSA9IFtdO1xuICAgIGNvbnN0IG1lc2ggPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk/Lm1lc2g7XG4gICAgaWYgKG1lc2ggIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgbWVzaC5wcmltaXRpdmVzKSB7XG4gICAgICAgIG1hdGVyaWFscy5wdXNoKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydE1hdGVyaWFsKGVuZ2luZSwgcHJpbWl0aXZlLm1hdGVyaWFsLCBwcmltaXRpdmUpKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBjb21wb25lbnRzOiBDb21wb25lbnRQYXJhbWV0ZXJSZXBvcnRbXSA9IFtdO1xuICAgIGNvbnN0IGNhbmRpZGF0ZXMgPSBbXG4gICAgICBlbnRpdHkudHJ5VG9HZXRTY2VuZUdyYXBoPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldFRyYW5zZm9ybT8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRDYW1lcmE/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0TGlnaHQ/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0U2tlbGV0YWw/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0QmxlbmRTaGFwZT8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRNZXNoUmVuZGVyZXI/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0UGh5c2ljcz8uKCksXG4gICAgXTtcbiAgICBmb3IgKGNvbnN0IGNvbXBvbmVudCBvZiBjYW5kaWRhdGVzKSB7XG4gICAgICBpZiAoY29tcG9uZW50ICE9IG51bGwpIHtcbiAgICAgICAgY29tcG9uZW50cy5wdXNoKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydENvbXBvbmVudChlbmdpbmUsIGNvbXBvbmVudCkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB7IGVudGl0eVVJRDogZW50aXR5LmVudGl0eVVJRCwgbWF0ZXJpYWxzLCBjb21wb25lbnRzIH07XG4gIH1cblxuICBzdGF0aWMgcmVwb3J0QWxsKGVuZ2luZTogRW5naW5lKTogQWxsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCBsaXZlTWF0ZXJpYWxzID0gZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeVxuICAgICAgLmdldEFsbE1hdGVyaWFscygpXG4gICAgICAubWFwKHJlZiA9PiByZWYuZGVyZWYoKSlcbiAgICAgIC5maWx0ZXIoKG1hdGVyaWFsKTogbWF0ZXJpYWwgaXMgTWF0ZXJpYWwgPT4gbWF0ZXJpYWwgIT0gbnVsbCk7XG4gICAgY29uc3QgbWF0ZXJpYWxzID0gbGl2ZU1hdGVyaWFscy5tYXAobWF0ZXJpYWwgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0TWF0ZXJpYWwoZW5naW5lLCBtYXRlcmlhbCkpO1xuICAgIGNvbnN0IGZpcnN0UHJvZ3JhbSA9IG1hdGVyaWFscy5maW5kKHJlcG9ydCA9PiByZXBvcnQuc2hhZGVyUHJvZ3JhbVVpZCA+PSAwKT8uc2hhZGVyUHJvZ3JhbVVpZDtcbiAgICBjb25zdCBnbG9iYWxzID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0R2xvYmFscyhlbmdpbmUsIGZpcnN0UHJvZ3JhbSk7XG4gICAgcmV0dXJuIHsgZ2xvYmFscywgbWF0ZXJpYWxzIH07XG4gIH1cblxuICBzdGF0aWMgcmVhZFJlYWxVbmlmb3JtcyhlbmdpbmU6IEVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSk6IE1hcDxzdHJpbmcsIFJlYWxVbmlmb3JtSW5mbz4gfCBudWxsIHtcbiAgICBpZiAoZ2V0QmFja2VuZChlbmdpbmUpICE9PSAnV2ViR0wyJykge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IHByb2dyYW0gPSBlbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZShzaGFkZXJQcm9ncmFtVWlkKSBhcyBSbldlYkdMUHJvZ3JhbSB8IG51bGw7XG4gICAgaWYgKHByb2dyYW0gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IGdsdyA9IGVuZ2luZS5nZXRDdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcigpO1xuICAgIGlmIChnbHcgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICBjb25zdCByZXN1bHQgPSBuZXcgTWFwPHN0cmluZywgUmVhbFVuaWZvcm1JbmZvPigpO1xuXG4gICAgY29uc3QgaW5mb01hcCA9IHByb2dyYW0uX3NoYWRlclNlbWFudGljc0luZm9NYXA7XG4gICAgaWYgKGluZm9NYXAgIT0gbnVsbCkge1xuICAgICAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiBpbmZvTWFwLmtleXMoKSkge1xuICAgICAgICBjb25zdCBsb2NhdGlvbiA9IChwcm9ncmFtIGFzIGFueSlbc2VtYW50aWNdO1xuICAgICAgICBpZiAobG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgICAgIHJlc3VsdC5zZXQoc2VtYW50aWMsIHsgbG9jYXRpb25Gb3VuZDogZmFsc2UsIHZhbHVlOiBudWxsIH0pO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIHRyeSB7XG4gICAgICAgICAgcmVzdWx0LnNldChzZW1hbnRpYywge1xuICAgICAgICAgICAgbG9jYXRpb25Gb3VuZDogdHJ1ZSxcbiAgICAgICAgICAgIHZhbHVlOiBzZXJpYWxpemVWYWx1ZShnbC5nZXRVbmlmb3JtKHByb2dyYW0sIGxvY2F0aW9uKSksXG4gICAgICAgICAgfSk7XG4gICAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgICAgcmVzdWx0LnNldChzZW1hbnRpYywgeyBsb2NhdGlvbkZvdW5kOiBmYWxzZSwgdmFsdWU6IG51bGwgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBUaGVzZSB0d28gdW5pZm9ybXMgYXJlIHN0b3JlZCBvbiB0aGUgcHJvZ3JhbSBieSBzZXR1cEJhc2ljVW5pZm9ybUxvY2F0aW9ucygpIGFuZFxuICAgIC8vIGFyZSBub3QgcGFydCBvZiBfc2hhZGVyU2VtYW50aWNzSW5mb01hcC5cbiAgICBmb3IgKGNvbnN0IGJhc2ljTmFtZSBvZiBbJ2RhdGFUZXh0dXJlJywgJ2N1cnJlbnRDb21wb25lbnRTSURzJ10gYXMgY29uc3QpIHtcbiAgICAgIGNvbnN0IGxvY2F0aW9uID0gKHByb2dyYW0gYXMgYW55KVtiYXNpY05hbWVdO1xuICAgICAgaWYgKGxvY2F0aW9uID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICB0cnkge1xuICAgICAgICByZXN1bHQuc2V0KGJhc2ljTmFtZSwge1xuICAgICAgICAgIGxvY2F0aW9uRm91bmQ6IHRydWUsXG4gICAgICAgICAgdmFsdWU6IHNlcmlhbGl6ZVZhbHVlKGdsLmdldFVuaWZvcm0ocHJvZ3JhbSwgbG9jYXRpb24pKSxcbiAgICAgICAgfSk7XG4gICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICByZXN1bHQuc2V0KGJhc2ljTmFtZSwgeyBsb2NhdGlvbkZvdW5kOiBmYWxzZSwgdmFsdWU6IG51bGwgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIHN0YXRpYyBkZWNvZGUoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgdmVjNEluZGV4OiBudW1iZXJcbiAgKTogeyB2ZWM0SW5kZXg6IG51bWJlcjsgYnl0ZU9mZnNldDogbnVtYmVyOyByb3c6IG51bWJlcjsgY29sOiBudW1iZXI7IHZlYzQ6IFJhd1ZlYzQgfCBudWxsIH0gfCBudWxsIHtcbiAgICBjb25zdCBiYWNrZW5kID0gZ2V0QmFja2VuZChlbmdpbmUpO1xuICAgIGlmIChiYWNrZW5kID09PSAnTm9uZScpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCB3aWR0aCA9IGdldEJ1ZmZlcldpZHRoKGVuZ2luZSwgYmFja2VuZCk7XG4gICAgY29uc3QgbGF5b3V0ID0gY3JlYXRlTGF5b3V0U291cmNlKGVuZ2luZSwgd2lkdGgpO1xuICAgIHJldHVybiB7XG4gICAgICB2ZWM0SW5kZXgsXG4gICAgICBieXRlT2Zmc2V0OiB2ZWM0SW5kZXggKiAxNixcbiAgICAgIHJvdzogd2lkdGggPiAwID8gTWF0aC5mbG9vcih2ZWM0SW5kZXggLyB3aWR0aCkgOiAtMSxcbiAgICAgIGNvbDogd2lkdGggPiAwID8gdmVjNEluZGV4ICUgd2lkdGggOiAtMSxcbiAgICAgIHZlYzQ6IGxheW91dC5yZWFkVmVjNCh2ZWM0SW5kZXgpLFxuICAgIH07XG4gIH1cblxuICBzdGF0aWMgZm9ybWF0RW50cmllcyhlbnRyaWVzOiBTaGFkZXJQYXJhbWV0ZXJFbnRyeVtdKTogQXJyYXk8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+IHtcbiAgICBjb25zdCByb3dzOiBBcnJheTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj4gPSBbXTtcbiAgICBmb3IgKGNvbnN0IGVudHJ5IG9mIGVudHJpZXMpIHtcbiAgICAgIGlmIChlbnRyeS5idWZmZXIgPT0gbnVsbCB8fCBlbnRyeS5idWZmZXIubG9jYXRpb25zLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICByb3dzLnB1c2goe1xuICAgICAgICAgIHNlbWFudGljOiBlbnRyeS5zZW1hbnRpYyxcbiAgICAgICAgICBhcnJheUVsZW1lbnQ6ICcnLFxuICAgICAgICAgIHNvdXJjZTogZW50cnkuc291cmNlLFxuICAgICAgICAgIHZhbHVlOiBlbnRyeS52YWx1ZVByZXZpZXcsXG4gICAgICAgICAgZmV0Y2g6ICcnLFxuICAgICAgICAgIHZlYzQ6ICcnLFxuICAgICAgICAgIGJ5dGVPZmZzZXQ6ICcnLFxuICAgICAgICAgIHJvdzogJycsXG4gICAgICAgICAgY29sOiAnJyxcbiAgICAgICAgICB2ZWM0czogJycsXG4gICAgICAgICAgdW5pZm9ybTogZW50cnkucmVhbFVuaWZvcm0/LmxvY2F0aW9uRm91bmQgPyBlbnRyeS5yZWFsVW5pZm9ybS52YWx1ZSA6ICcnLFxuICAgICAgICAgIHdhcm5pbmdzOiAnJyxcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgZm9yIChjb25zdCBsb2NhdGlvbiBvZiBlbnRyeS5idWZmZXIubG9jYXRpb25zKSB7XG4gICAgICAgIHJvd3MucHVzaCh7XG4gICAgICAgICAgc2VtYW50aWM6IGVudHJ5LnNlbWFudGljLFxuICAgICAgICAgIGFycmF5RWxlbWVudDogbG9jYXRpb24uYXJyYXlFbGVtZW50ID8/ICcnLFxuICAgICAgICAgIHNvdXJjZTogZW50cnkuc291cmNlLFxuICAgICAgICAgIHZhbHVlOiBlbnRyeS52YWx1ZVByZXZpZXcsXG4gICAgICAgICAgZmV0Y2g6IGxvY2F0aW9uLmZldGNoRnVuY3Rpb24sXG4gICAgICAgICAgdmVjNDogbG9jYXRpb24udmVjNEluZGV4LFxuICAgICAgICAgIGJ5dGVPZmZzZXQ6IGxvY2F0aW9uLmJ5dGVPZmZzZXQsXG4gICAgICAgICAgcm93OiBsb2NhdGlvbi5yb3cgPj0gMCA/IGxvY2F0aW9uLnJvdyA6ICcnLFxuICAgICAgICAgIGNvbDogbG9jYXRpb24uY29sID49IDAgPyBsb2NhdGlvbi5jb2wgOiAnJyxcbiAgICAgICAgICB2ZWM0czogbG9jYXRpb24udmVjNHMubWFwKHZlYzQgPT4gdmVjNC5qb2luKCcsJykpLmpvaW4oJyB8ICcpLFxuICAgICAgICAgIHVuaWZvcm06IGVudHJ5LnJlYWxVbmlmb3JtPy5sb2NhdGlvbkZvdW5kID8gZW50cnkucmVhbFVuaWZvcm0udmFsdWUgOiAnJyxcbiAgICAgICAgICB3YXJuaW5nczogbG9jYXRpb24ud2FybmluZ3Muam9pbignOyAnKSxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiByb3dzO1xuICB9XG5cbiAgc3RhdGljIGZvcm1hdChyZXBvcnQ6IE1hdGVyaWFsUGFyYW1ldGVyUmVwb3J0IHwgR2xvYmFsUGFyYW1ldGVyUmVwb3J0IHwgQ29tcG9uZW50UGFyYW1ldGVyUmVwb3J0KTogdW5rbm93biB7XG4gICAgcmV0dXJuIHtcbiAgICAgIC4uLnJlcG9ydCxcbiAgICAgIGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMocmVwb3J0LmVudHJpZXMpLFxuICAgIH07XG4gIH1cblxuICBzdGF0aWMgZHVtcE1hdGVyaWFsKGVuZ2luZTogRW5naW5lLCBtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZT86IFByaW1pdGl2ZSk6IE1hdGVyaWFsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCByZXBvcnQgPSBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRNYXRlcmlhbChlbmdpbmUsIG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgIGNvbnNvbGUudGFibGUoU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhyZXBvcnQuZW50cmllcykpO1xuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICBzdGF0aWMgZHVtcFByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSwgcHJpbWl0aXZlOiBQcmltaXRpdmUpOiBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgcmV0dXJuIFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmR1bXBNYXRlcmlhbChlbmdpbmUsIHByaW1pdGl2ZS5tYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgfVxuXG4gIHN0YXRpYyBkdW1wR2xvYmFscyhlbmdpbmU6IEVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZD86IENHQVBJUmVzb3VyY2VIYW5kbGUpOiBHbG9iYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IHJlcG9ydCA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEdsb2JhbHMoZW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkKTtcbiAgICBjb25zb2xlLnRhYmxlKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMocmVwb3J0LmVudHJpZXMpKTtcbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgc3RhdGljIGR1bXBFbnRpdHkoZW5naW5lOiBFbmdpbmUsIGVudGl0eTogSUVudGl0eSk6IEVudGl0eVBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgcmVwb3J0ID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0RW50aXR5KGVuZ2luZSwgZW50aXR5KTtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHJlcG9ydC5tYXRlcmlhbHMpIHtcbiAgICAgIGNvbnNvbGUubG9nKGBNYXRlcmlhbDogJHttYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfSAoU0lEICR7bWF0ZXJpYWwubWF0ZXJpYWxTSUR9KWApO1xuICAgICAgY29uc29sZS50YWJsZShTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKG1hdGVyaWFsLmVudHJpZXMpKTtcbiAgICB9XG4gICAgcmV0dXJuIHJlcG9ydDtcbiAgfVxuXG4gIHN0YXRpYyBkdW1wQWxsKGVuZ2luZTogRW5naW5lKTogQWxsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCByZXBvcnQgPSBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRBbGwoZW5naW5lKTtcbiAgICBjb25zb2xlLmxvZygnR2xvYmFscycpO1xuICAgIGNvbnNvbGUudGFibGUoU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhyZXBvcnQuZ2xvYmFscy5lbnRyaWVzKSk7XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiByZXBvcnQubWF0ZXJpYWxzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgTWF0ZXJpYWw6ICR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX0gKFNJRCAke21hdGVyaWFsLm1hdGVyaWFsU0lEfSlgKTtcbiAgICAgIGNvbnNvbGUudGFibGUoU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhtYXRlcmlhbC5lbnRyaWVzKSk7XG4gICAgfVxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICBzdGF0aWMgaW5zdGFsbENvbnNvbGVIZWxwZXJzKGVuZ2luZTogRW5naW5lLCB0YXJnZXQ6IGFueSA9IHR5cGVvZiB3aW5kb3cgIT09ICd1bmRlZmluZWQnID8gd2luZG93IDogdW5kZWZpbmVkKTogdm9pZCB7XG4gICAgaWYgKHRhcmdldCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRhcmdldC5SblNoYWRlclBhcmFtZXRlcnMgPSB7XG4gICAgICByZXBvcnRBbGw6ICgpID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEFsbChlbmdpbmUpLFxuICAgICAgcmVwb3J0TWF0ZXJpYWw6IChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZT86IFByaW1pdGl2ZSkgPT5cbiAgICAgICAgU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0TWF0ZXJpYWwoZW5naW5lLCBtYXRlcmlhbCwgcHJpbWl0aXZlKSxcbiAgICAgIHJlcG9ydEVudGl0eTogKGVudGl0eTogSUVudGl0eSkgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0RW50aXR5KGVuZ2luZSwgZW50aXR5KSxcbiAgICAgIGdsb2JhbHM6IChzaGFkZXJQcm9ncmFtVWlkPzogQ0dBUElSZXNvdXJjZUhhbmRsZSkgPT5cbiAgICAgICAgU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0R2xvYmFscyhlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQpLFxuICAgICAgZGVjb2RlOiAodmVjNEluZGV4OiBudW1iZXIpID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmRlY29kZShlbmdpbmUsIHZlYzRJbmRleCksXG4gICAgICBkdW1wQWxsOiAoKSA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5kdW1wQWxsKGVuZ2luZSksXG4gICAgICBkdW1wUHJpbWl0aXZlOiAocHJpbWl0aXZlOiBQcmltaXRpdmUpID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmR1bXBQcmltaXRpdmUoZW5naW5lLCBwcmltaXRpdmUpLFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldFNoYWRlclByb2dyYW1VaWQobWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU/OiBQcmltaXRpdmUpOiBDR0FQSVJlc291cmNlSGFuZGxlIHtcbiAgICBpZiAocHJpbWl0aXZlICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKHByaW1pdGl2ZSk7XG4gICAgfVxuICAgIGZvciAoY29uc3QgYmVsb25nUHJpbWl0aXZlIG9mIG1hdGVyaWFsLmdldEJlbG9uZ1ByaW1pdGl2ZXMoKS52YWx1ZXMoKSkge1xuICAgICAgcmV0dXJuIG1hdGVyaWFsLmdldFNoYWRlclByb2dyYW1VaWQoYmVsb25nUHJpbWl0aXZlKTtcbiAgICB9XG4gICAgcmV0dXJuIC0xO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc1Byb2dyYW1NYXRlcmlhbE1pc21hdGNoKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHNoYWRlclByb2dyYW1VaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsXG4gICk6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHByb2dyYW0gPSBlbmdpbmUud2ViZ2xSZXNvdXJjZVJlcG9zaXRvcnkuZ2V0V2ViR0xSZXNvdXJjZShzaGFkZXJQcm9ncmFtVWlkKSBhcyBSbldlYkdMUHJvZ3JhbSB8IG51bGw7XG4gICAgaWYgKHByb2dyYW0gPT0gbnVsbCB8fCBwcm9ncmFtLl9tYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiBwcm9ncmFtLl9tYXRlcmlhbC5kZXJlZigpICE9PSBtYXRlcmlhbDtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFBLFNBQVMsaUJBQWlCO0FBRTFCLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMscUJBQXFCO0FBTzlCO0FBQUEsRUFFRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLE9BQ0s7QUFnQlAsSUFBTSxxQkFBcUI7QUFDM0IsSUFBTSw4QkFBOEI7QUFFcEMsU0FBUyxXQUFXLFFBQXdDO0FBQzFELE1BQUksY0FBYyxnQkFBZ0IsT0FBTyxhQUFhLEdBQUc7QUFDdkQsV0FBTztBQUFBLEVBQ1Q7QUFDQSxNQUFJLGNBQWMsZ0JBQWdCLE9BQU8sYUFBYSxHQUFHO0FBQ3ZELFdBQU87QUFBQSxFQUNUO0FBQ0EsU0FBTztBQUNUO0FBRUEsU0FBUyxlQUFlLFFBQWdCLFNBQXlDO0FBOUNqRjtBQStDRSxNQUFJLFlBQVksVUFBVTtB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QUFpQjtBQUNuSCxRQUFJLFVBQVUsTUFBTTtBQUNsQjtBQUFBLElBQ0Y7QUFDQSxXQUFPLHFCQUFxQjtBQUFBLE1BQzFCLFdBQVcsTUFBTSx5QkFBd0IsVUFBVSxNQUFNO0FBQUEsTUFDekQsZ0JBQWdCLENBQUMsVUFBb0IsY0FDbkMseUJBQXdCLGVBQWUsUUFBUSxVQUFVLFNBQVM7QUFBQSxNQUNwRSxjQUFjLENBQUMsV0FBb0IseUJBQXdCLGFBQWEsUUFBUSxNQUFNO0FBQUEsTUFDdEYsU0FBUyxDQUFDLHFCQUNSLHlCQUF3QixjQUFjLFFBQVEsZ0JBQWdCO0FBQUEsTUFDaEUsUUFBUSxDQUFDLGNBQXNCLHlCQUF3QixPQUFPLFFBQVEsU0FBUztBQUFBLE1BQy9FLFNBQVMsTUFBTSx5QkFBd0IsUUFBUSxNQUFNO0FBQUEsTUFDckQsZUFBZSxDQUFDLGNBQXlCLHlCQUF3QixjQUFjLFFBQVEsU0FBUztBQUFBLElBQ2xHO0FBQUEsRUFDRjtBQUFBLEVBRUEsT0FBZUQsR0FBc0IsVUFBb0IsV0FBNEM7QUFDbkcsUUFBSSxhQUFhLE1BQU07QUFDckIsYUFBTyxTQUFTLG9CQUFvQixTQUFTO0FBQUEsSUFDL0M7QUFDQSxlQUFXLG1CQUFtQixTQUFTLG9CQUFvQixFQUFFLE9BQU8sR0FBRztBQUNyRSxhQUFPLFNBQVMsb0JBQW9CLGVBQWU7QUFBQSxJQUNyRDtBQUNBLFdBQU87QUFBQSxFQUNUO0FBQUEsRUFFQSxPQUFlQyxHQUNiLFFBQ0Esa0JBQ0EsVUFDUztBQUNULFVBQU0sVUFBVSxPQUFPLHdCQUF3QixpQkFBaUIsZ0JBQWdCO0FBQ2hGLFFBQUksV0FBVyxRQUFRLFFBQVEsYUFBYSxNQUFNO0FBQ2hELGFBQU87QUFBQSxJQUNUO0FBQ0EsV0FBTyxRQUFRLFVBQVUsTUFBTSxNQUFNO0FBQUEsRUFDdkM7QUFDRjsiLAogICJuYW1lcyI6IFsiX19nZXRTaGFkZXJQcm9ncmFtVWlkIiwgIl9faXNQcm9ncmFtTWF0ZXJpYWxNaXNtYXRjaCJdCn0K
