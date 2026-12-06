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
    const shaderProgramUid = _ShaderParameterDebugger.gG(material, primitive);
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
      sharedProgramMaterialMismatch: !isWebGPU && shaderProgramUid >= 0 ? _ShaderParameterDebugger.hG(engine, shaderProgramUid, material) : false,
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
  static gG(material, primitive) {
    if (primitive != null) {
      return material.getShaderProgramUid(primitive);
    }
    for (const belongPrimitive of material.getBelongPrimitives().values()) {
      return material.getShaderProgramUid(belongPrimitive);
    }
    return -1;
  }
  static hG(engine, shaderProgramUid, material) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2RlYnVnL1NoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgSUVudGl0eSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0xQcm9ncmFtIH0gZnJvbSAnLi4vV2ViR0xFeHRlbmRlZFR5cGVzJztcbmltcG9ydCB7XG4gIHR5cGUgQnVmZmVyTGF5b3V0U291cmNlLFxuICBkZWNvZGVDb21wb25lbnRNZW1iZXIsXG4gIGRlY29kZUdsb2JhbFByb3BlcnR5LFxuICBkZWNvZGVNYXRlcmlhbFByb3BlcnR5LFxuICBkZWNvZGVWYXJpYWJsZUxlbmd0aENvbXBvbmVudE1lbWJlcixcbn0gZnJvbSAnLi9CdWZmZXJMYXlvdXREZWNvZGVyJztcbmltcG9ydCB0eXBlIHtcbiAgQWxsUGFyYW1ldGVyUmVwb3J0LFxuICBCdWZmZXJMb2NhdGlvbixcbiAgQ29tcG9uZW50UGFyYW1ldGVyUmVwb3J0LFxuICBFbnRpdHlQYXJhbWV0ZXJSZXBvcnQsXG4gIEdsb2JhbFBhcmFtZXRlclJlcG9ydCxcbiAgTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQsXG4gIFJhd1ZlYzQsXG4gIFJlYWxVbmlmb3JtSW5mbyxcbiAgU2hhZGVyUGFyYW1ldGVyQmFja2VuZCxcbiAgU2hhZGVyUGFyYW1ldGVyRW50cnksXG4gIFNoYWRlclBhcmFtZXRlclNvdXJjZSxcbiAgVGV4dHVyZUJpbmRpbmdJbmZvLFxufSBmcm9tICcuL3R5cGVzJztcblxuY29uc3QgTUFYX0FSUkFZX0VMRU1FTlRTID0gNDtcbmNvbnN0IE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCA9IDE2O1xuXG5mdW5jdGlvbiBnZXRCYWNrZW5kKGVuZ2luZTogRW5naW5lKTogU2hhZGVyUGFyYW1ldGVyQmFja2VuZCB7XG4gIGlmIChSZW5kZXJCYWNrZW5kLmlzV2ViR0wyQmFja2VuZChlbmdpbmUucmVuZGVyQmFja2VuZCkpIHtcbiAgICByZXR1cm4gJ1dlYkdMMic7XG4gIH1cbiAgaWYgKFJlbmRlckJhY2tlbmQuaXNXZWJHcHVCYWNrZW5kKGVuZ2luZS5yZW5kZXJCYWNrZW5kKSkge1xuICAgIHJldHVybiAnV2ViR1BVJztcbiAgfVxuICByZXR1cm4gJ05vbmUnO1xufVxuXG5mdW5jdGlvbiBnZXRCdWZmZXJXaWR0aChlbmdpbmU6IEVuZ2luZSwgYmFja2VuZDogU2hhZGVyUGFyYW1ldGVyQmFja2VuZCk6IG51bWJlciB7XG4gIGlmIChiYWNrZW5kICE9PSAnV2ViR0wyJykge1xuICAgIHJldHVybiAwO1xuICB9XG4gIHRyeSB7XG4gICAgcmV0dXJuIGVuZ2luZS5nZXRDdXJyZW50V2ViR0xDb250ZXh0V3JhcHBlcigpPy5nZXRNYXhUZXh0dXJlU2l6ZSgpID8/IDA7XG4gIH0gY2F0Y2ggKF9lKSB7XG4gICAgcmV0dXJuIDA7XG4gIH1cbn1cblxuZnVuY3Rpb24gY3JlYXRlTGF5b3V0U291cmNlKGVuZ2luZTogRW5naW5lLCB3aWR0aDogbnVtYmVyKTogQnVmZmVyTGF5b3V0U291cmNlIHtcbiAgY29uc3QgcmVhZCA9IChieXRlT2Zmc2V0OiBudW1iZXIsIGNvdW50OiBudW1iZXIpID0+XG4gICAgZW5naW5lLm1lbW9yeU1hbmFnZXIucmVhZEZsb2F0MzJBcnJheShCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhLCBieXRlT2Zmc2V0LCBjb3VudCk7XG4gIHJldHVybiB7XG4gICAgd2lkdGgsXG4gICAgcmVhZFZlYzQ6ICh2ZWM0SW5kZXg6IG51bWJlcik6IFJhd1ZlYzQgfCBudWxsID0+IHtcbiAgICAgIGNvbnN0IHZhbHVlcyA9IHJlYWQodmVjNEluZGV4ICogMTYsIDQpO1xuICAgICAgaWYgKHZhbHVlcyA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiBudWxsO1xuICAgICAgfVxuICAgICAgcmV0dXJuIFt2YWx1ZXNbMF0sIHZhbHVlc1sxXSwgdmFsdWVzWzJdLCB2YWx1ZXNbM11dO1xuICAgIH0sXG4gICAgcmVhZFNjYWxhcjogKHNjYWxhckluZGV4OiBudW1iZXIpOiBudW1iZXIgfCBudWxsID0+IHtcbiAgICAgIGNvbnN0IHZhbHVlcyA9IHJlYWQoc2NhbGFySW5kZXggKiA0LCAxKTtcbiAgICAgIHJldHVybiB2YWx1ZXMgPT0gbnVsbCA/IG51bGwgOiB2YWx1ZXNbMF07XG4gICAgfSxcbiAgfTtcbn1cblxuZnVuY3Rpb24gc2VyaWFsaXplVHlwZWRBcnJheShhcnJheTogQXJyYXlMaWtlPG51bWJlcj4pOiB1bmtub3duIHtcbiAgY29uc3QgbGVuZ3RoID0gTWF0aC5taW4oYXJyYXkubGVuZ3RoLCBNQVhfU0VSSUFMSVpFRF9BUlJBWV9MRU5HVEgpO1xuICBjb25zdCB2YWx1ZXM6IG51bWJlcltdID0gW107XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgbGVuZ3RoOyBpKyspIHtcbiAgICB2YWx1ZXMucHVzaChhcnJheVtpXSk7XG4gIH1cbiAgaWYgKGFycmF5Lmxlbmd0aCA+IE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCkge1xuICAgIHJldHVybiB7IHZhbHVlcywgbGVuZ3RoOiBhcnJheS5sZW5ndGgsIHRydW5jYXRlZDogdHJ1ZSB9O1xuICB9XG4gIHJldHVybiB2YWx1ZXM7XG59XG5cbmZ1bmN0aW9uIHNlcmlhbGl6ZUFycmF5KGFycmF5OiB1bmtub3duW10pOiB1bmtub3duIHtcbiAgY29uc3QgbGVuZ3RoID0gTWF0aC5taW4oYXJyYXkubGVuZ3RoLCBNQVhfU0VSSUFMSVpFRF9BUlJBWV9MRU5HVEgpO1xuICBjb25zdCB2YWx1ZXM6IHVua25vd25bXSA9IFtdO1xuICBmb3IgKGxldCBpID0gMDsgaSA8IGxlbmd0aDsgaSsrKSB7XG4gICAgdmFsdWVzLnB1c2goc2VyaWFsaXplVmFsdWUoYXJyYXlbaV0pKTtcbiAgfVxuICBpZiAoYXJyYXkubGVuZ3RoID4gTUFYX1NFUklBTElaRURfQVJSQVlfTEVOR1RIKSB7XG4gICAgcmV0dXJuIHsgdmFsdWVzLCBsZW5ndGg6IGFycmF5Lmxlbmd0aCwgdHJ1bmNhdGVkOiB0cnVlIH07XG4gIH1cbiAgcmV0dXJuIHZhbHVlcztcbn1cblxuLyoqXG4gKiBDb252ZXJ0cyBtYXRoIGNsYXNzZXMsIHR5cGVkIGFycmF5cyBhbmQgdGV4dHVyZSB0dXBsZXMgdG8gcGxhaW4gSlNPTiB2YWx1ZXMuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBzZXJpYWxpemVWYWx1ZSh2YWx1ZTogdW5rbm93bik6IHVua25vd24ge1xuICBpZiAodmFsdWUgPT0gbnVsbCkge1xuICAgIHJldHVybiBudWxsO1xuICB9XG4gIGlmICh0eXBlb2YgdmFsdWUgPT09ICdudW1iZXInIHx8IHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycgfHwgdHlwZW9mIHZhbHVlID09PSAnYm9vbGVhbicpIHtcbiAgICByZXR1cm4gdmFsdWU7XG4gIH1cbiAgaWYgKEFycmF5QnVmZmVyLmlzVmlldyh2YWx1ZSkpIHtcbiAgICByZXR1cm4gc2VyaWFsaXplVHlwZWRBcnJheSh2YWx1ZSBhcyB1bmtub3duIGFzIEFycmF5TGlrZTxudW1iZXI+KTtcbiAgfVxuICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHtcbiAgICByZXR1cm4gc2VyaWFsaXplQXJyYXkodmFsdWUpO1xuICB9XG4gIGlmICh0eXBlb2YgdmFsdWUgPT09ICdvYmplY3QnKSB7XG4gICAgY29uc3QgYW55VmFsdWUgPSB2YWx1ZSBhcyBhbnk7XG4gICAgaWYgKEFycmF5QnVmZmVyLmlzVmlldyhhbnlWYWx1ZS5fdikpIHtcbiAgICAgIHJldHVybiBzZXJpYWxpemVUeXBlZEFycmF5KGFueVZhbHVlLl92IGFzIEFycmF5TGlrZTxudW1iZXI+KTtcbiAgICB9XG4gICAgaWYgKEFycmF5LmlzQXJyYXkoYW55VmFsdWUuX3YpKSB7XG4gICAgICByZXR1cm4gc2VyaWFsaXplQXJyYXkoYW55VmFsdWUuX3YpO1xuICAgIH1cbiAgICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KGFueVZhbHVlLmVsZW1lbnRzKSkge1xuICAgICAgcmV0dXJuIHNlcmlhbGl6ZVR5cGVkQXJyYXkoYW55VmFsdWUuZWxlbWVudHMgYXMgQXJyYXlMaWtlPG51bWJlcj4pO1xuICAgIH1cbiAgICBpZiAoQXJyYXkuaXNBcnJheShhbnlWYWx1ZS5lbGVtZW50cykpIHtcbiAgICAgIHJldHVybiBzZXJpYWxpemVBcnJheShhbnlWYWx1ZS5lbGVtZW50cyk7XG4gICAgfVxuICAgIGNvbnN0IG51bWVyaWM6IFJlY29yZDxzdHJpbmcsIG51bWJlcj4gPSB7fTtcbiAgICBmb3IgKGNvbnN0IGtleSBvZiBbJ3gnLCAneScsICd6JywgJ3cnLCAncicsICdnJywgJ2InLCAnYSddKSB7XG4gICAgICBpZiAodHlwZW9mIGFueVZhbHVlW2tleV0gPT09ICdudW1iZXInKSB7XG4gICAgICAgIG51bWVyaWNba2V5XSA9IGFueVZhbHVlW2tleV07XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChPYmplY3Qua2V5cyhudW1lcmljKS5sZW5ndGggPiAwKSB7XG4gICAgICByZXR1cm4gbnVtZXJpYztcbiAgICB9XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IGpzb24gPSBKU09OLnN0cmluZ2lmeSh2YWx1ZSk7XG4gICAgICBpZiAoanNvbiAhPSBudWxsICYmIGpzb24ubGVuZ3RoIDw9IDIwMDApIHtcbiAgICAgICAgcmV0dXJuIEpTT04ucGFyc2UoanNvbik7XG4gICAgICB9XG4gICAgfSBjYXRjaCAoX2UpIHtcbiAgICAgIC8vIEZhbGwgdGhyb3VnaCB0byBTdHJpbmcoKS5cbiAgICB9XG4gICAgcmV0dXJuIFN0cmluZyh2YWx1ZSk7XG4gIH1cbiAgcmV0dXJuIFN0cmluZyh2YWx1ZSk7XG59XG5cbmZ1bmN0aW9uIGdldFRleHR1cmVCaW5kaW5nSW5mbyh2YWx1ZTogdW5rbm93biwgYmFja2VuZDogU2hhZGVyUGFyYW1ldGVyQmFja2VuZCk6IFRleHR1cmVCaW5kaW5nSW5mbyB8IHVuZGVmaW5lZCB7XG4gIGlmICghQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG4gIGNvbnN0IHNsb3QgPSB0eXBlb2YgdmFsdWVbMF0gPT09ICdudW1iZXInID8gdmFsdWVbMF0gOiBudWxsO1xuICBjb25zdCB0ZXh0dXJlID0gdmFsdWVbMV0gYXMgYW55O1xuICBjb25zdCBzYW1wbGVyID0gdmFsdWVbMl0gYXMgYW55O1xuICByZXR1cm4ge1xuICAgIHVuaXQ6IGJhY2tlbmQgPT09ICdXZWJHTDInID8gc2xvdCA6IG51bGwsXG4gICAgYmluZGluZzogc2xvdCxcbiAgICB0ZXh0dXJlVWlkOiB0ZXh0dXJlPy5vYmplY3RVSUQgPz8gdGV4dHVyZT8udWlkID8/IG51bGwsXG4gICAgc2FtcGxlclVpZDogc2FtcGxlcj8ub2JqZWN0VUlEID8/IHNhbXBsZXI/LnVpZCA/PyBudWxsLFxuICB9O1xufVxuXG5mdW5jdGlvbiBpbnRlcnByZXRUZXhlbHMobG9jYXRpb246IEJ1ZmZlckxvY2F0aW9uIHwgdW5kZWZpbmVkKTogdW5rbm93biB7XG4gIGlmIChsb2NhdGlvbiA9PSBudWxsIHx8IGxvY2F0aW9uLnZlYzRzLmxlbmd0aCA9PT0gMCkge1xuICAgIHJldHVybiBudWxsO1xuICB9XG4gIGNvbnN0IGZsYXQgPSBsb2NhdGlvbi52ZWM0cy5mbGF0KCk7XG4gIGNvbnN0IG9mZnNldCA9IGxvY2F0aW9uLnNjYWxhckluZGV4ICE9IG51bGwgPyBsb2NhdGlvbi5zY2FsYXJJbmRleCAlIDQgOiAwO1xuICBzd2l0Y2ggKGxvY2F0aW9uLmZldGNoRnVuY3Rpb24pIHtcbiAgICBjYXNlICdmZXRjaEVsZW1lbnQnOlxuICAgIGNhc2UgJ2ZldGNoVmVjNCc6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHNbMF07XG4gICAgY2FzZSAnZmV0Y2hTY2FsYXJObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBmbGF0W29mZnNldF0gPz8gbnVsbDtcbiAgICBjYXNlICdmZXRjaFZlYzJObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBmbGF0LnNsaWNlKG9mZnNldCwgb2Zmc2V0ICsgMik7XG4gICAgY2FzZSAnZmV0Y2hWZWMzTm8xNkJ5dGVzQWxpZ25lZCc6XG4gICAgICByZXR1cm4gZmxhdC5zbGljZShvZmZzZXQsIG9mZnNldCArIDMpO1xuICAgIGNhc2UgJ2ZldGNoTWF0M05vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXQuc2xpY2Uob2Zmc2V0LCBvZmZzZXQgKyA5KTtcbiAgICBjYXNlICdmZXRjaE1hdDRObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBmbGF0LnNsaWNlKG9mZnNldCwgb2Zmc2V0ICsgMTYpO1xuICAgIGNhc2UgJ2ZldGNoTWF0NCc6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHM7XG4gICAgY2FzZSAnZmV0Y2hNYXQzJzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0cy5tYXAodmVjNCA9PiBbdmVjNFswXSwgdmVjNFsxXSwgdmVjNFsyXV0pO1xuICAgIGNhc2UgJ2ZldGNoTWF0Mic6XG4gICAgY2FzZSAnZmV0Y2hNYXQyTm8xNkJ5dGVzQWxpZ25lZCc6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHNbMF07XG4gICAgY2FzZSAnZmV0Y2hNYXQ0eDMnOlxuICAgICAgcmV0dXJuIGxvY2F0aW9uLnZlYzRzO1xuICAgIGRlZmF1bHQ6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHM7XG4gIH1cbn1cblxuLyoqXG4gKiBJbnNwZWN0b3IgZm9yIHRoZSB2YWx1ZXMgUmhvZG9uaXRlIHVwbG9hZHMgdG8gV2ViR0wyIG9yIFdlYkdQVSBzaGFkZXJzLlxuICpcbiAqIEl0IHJlcG9ydHMgYm90aCB0aGUgQ1BVLXNpZGUgdmFsdWUgb2YgYSBzaGFkZXIgc2VtYW50aWMgYW5kIHRoZSBsb2NhdGlvbi92YWx1ZSB0aGVcbiAqIHNoYWRlciByZWFkcyBmcm9tIHRoZSBXZWJHTDIgZGF0YSB0ZXh0dXJlIG9yIHRoZSBXZWJHUFUgc3RvcmFnZSBidWZmZXIsIHBsdXMgdGhlXG4gKiByZWFsIHVuaWZvcm0gdmFsdWUgd2hlbiB0aGUgV2ViR0wyIHNoYWRlciB1c2VzIG9uZSAoZm9yXG4gKiBgbmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZWAgYW5kIHNhbXBsZXIgdW5pZm9ybXMpLlxuICpcbiAqIFRoZSBkZWNvZGVyIHJlYWRzIHRoZSBDUFUtc2lkZSBHUFVJbnN0YW5jZURhdGEgYnVmZmVycywgd2hpY2ggYXJlIHRoZSBzYW1lIGJ5dGVzXG4gKiB0aGF0IGFyZSB1cGxvYWRlZCB0byB0aGUgR1BVLiBJdCBkb2VzIG5vdCByZWFkIGJhY2sgR1BVIG1lbW9yeS5cbiAqL1xuZXhwb3J0IGNsYXNzIFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyIHtcbiAgc3RhdGljIHJlcG9ydE1hdGVyaWFsKGVuZ2luZTogRW5naW5lLCBtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZT86IFByaW1pdGl2ZSk6IE1hdGVyaWFsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCBiYWNrZW5kID0gZ2V0QmFja2VuZChlbmdpbmUpO1xuICAgIGNvbnN0IHJlbmRlckJhY2tlbmQgPSBlbmdpbmUucmVuZGVyQmFja2VuZC5zdHI7XG4gICAgY29uc3QgYXZhaWxhYmxlID0gYmFja2VuZCAhPT0gJ05vbmUnO1xuICAgIGlmICghYXZhaWxhYmxlKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBhdmFpbGFibGU6IGZhbHNlLFxuICAgICAgICByZWFzb246IGBTaGFkZXIgcGFyYW1ldGVyIGluc3BlY3Rpb24gaXMgYXZhaWxhYmxlIGluIFdlYkdMMiBhbmQgV2ViR1BVIChjdXJyZW50OiAke3JlbmRlckJhY2tlbmR9KS5gLFxuICAgICAgICBiYWNrZW5kLFxuICAgICAgICByZW5kZXJCYWNrZW5kLFxuICAgICAgICBtYXRlcmlhbFR5cGVOYW1lOiBtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgICBtYXRlcmlhbFVJRDogbWF0ZXJpYWwubWF0ZXJpYWxVSUQsXG4gICAgICAgIG1hdGVyaWFsU0lEOiBtYXRlcmlhbC5tYXRlcmlhbFNJRCxcbiAgICAgICAgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXc6IDAsXG4gICAgICAgIGJ1ZmZlclZpZXdJbmRleDogMCxcbiAgICAgICAgc2hhZGVyUHJvZ3JhbVVpZDogLTEsXG4gICAgICAgIGJ1ZmZlcldpZHRoOiAwLFxuICAgICAgICBzaGFyZWRQcm9ncmFtTWF0ZXJpYWxNaXNtYXRjaDogZmFsc2UsXG4gICAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBidWZmZXJXaWR0aCA9IGdldEJ1ZmZlcldpZHRoKGVuZ2luZSwgYmFja2VuZCk7XG4gICAgY29uc3QgbGF5b3V0ID0gY3JlYXRlTGF5b3V0U291cmNlKGVuZ2luZSwgYnVmZmVyV2lkdGgpO1xuICAgIGNvbnN0IGlzV2ViR1BVID0gYmFja2VuZCA9PT0gJ1dlYkdQVSc7XG4gICAgY29uc3QgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcgPVxuICAgICAgZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5nZXRNYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyhtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lKSA/PyAxO1xuICAgIGNvbnN0IGJ1ZmZlclZpZXdJbmRleCA9IE1hdGguZmxvb3IobWF0ZXJpYWwubWF0ZXJpYWxTSUQgLyBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyk7XG4gICAgY29uc3Qgc2hhZGVyUHJvZ3JhbVVpZCA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLl9fZ2V0U2hhZGVyUHJvZ3JhbVVpZChtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICBjb25zdCByZWFsVW5pZm9ybXMgPVxuICAgICAgIWlzV2ViR1BVICYmIHNoYWRlclByb2dyYW1VaWQgPj0gMCA/IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlYWRSZWFsVW5pZm9ybXMoZW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkKSA6IG51bGw7XG5cbiAgICBjb25zdCBlbnRyaWVzOiBTaGFkZXJQYXJhbWV0ZXJFbnRyeVtdID0gW107XG4gICAgZm9yIChjb25zdCBpbmZvIG9mIG1hdGVyaWFsLmZpZWxkc0luZm9BcnJheSkge1xuICAgICAgY29uc3QgaXNUZXh0dXJlID0gQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSk7XG4gICAgICBjb25zdCBzb3VyY2U6IFNoYWRlclBhcmFtZXRlclNvdXJjZSA9IGlzVGV4dHVyZVxuICAgICAgICA/ICd0ZXh0dXJlJ1xuICAgICAgICA6IGlzV2ViR1BVXG4gICAgICAgICAgPyBpbmZvLnNvbG9EYXR1bVxuICAgICAgICAgICAgPyAnc29sb0RhdHVtJ1xuICAgICAgICAgICAgOiAnc3RvcmFnZUJ1ZmZlcidcbiAgICAgICAgICA6IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZVxuICAgICAgICAgICAgPyAndW5pZm9ybSdcbiAgICAgICAgICAgIDogaW5mby5zb2xvRGF0dW1cbiAgICAgICAgICAgICAgPyAnc29sb0RhdHVtJ1xuICAgICAgICAgICAgICA6ICdkYXRhVGV4dHVyZSc7XG5cbiAgICAgIGNvbnN0IGVudHJ5OiBTaGFkZXJQYXJhbWV0ZXJFbnRyeSA9IHtcbiAgICAgICAgc2VtYW50aWM6IGluZm8uc2VtYW50aWMsXG4gICAgICAgIHN0YWdlOiBpbmZvLnN0YWdlLnN0cixcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBpbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IGluZm8uY29tcG9uZW50VHlwZS5zdHIsXG4gICAgICAgIGFycmF5TGVuZ3RoOiBpbmZvLmFycmF5TGVuZ3RoLFxuICAgICAgICBpc1RleHR1cmUsXG4gICAgICAgIGlzSW50ZXJuYWxTZXR0aW5nOiBpbmZvLmlzSW50ZXJuYWxTZXR0aW5nID09PSB0cnVlLFxuICAgICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlOiBpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGUgPT09IHRydWUsXG4gICAgICAgIHNvbG9EYXR1bTogaW5mby5zb2xvRGF0dW0gPT09IHRydWUsXG4gICAgICAgIHNvdXJjZSxcbiAgICAgICAgdmFsdWVQcmV2aWV3OiBpc1RleHR1cmUgPyBudWxsIDogc2VyaWFsaXplVmFsdWUobWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKGluZm8uc2VtYW50aWMpKSxcbiAgICAgIH07XG5cbiAgICAgIGlmIChpc1RleHR1cmUpIHtcbiAgICAgICAgZW50cnkudGV4dHVyZSA9IGdldFRleHR1cmVCaW5kaW5nSW5mbyhtYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKGluZm8uc2VtYW50aWMpLCBiYWNrZW5kKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGNvbnN0IG9mZnNldHMgPSBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZk1hdGVyaWFsKFxuICAgICAgICAgIGVuZ2luZSxcbiAgICAgICAgICBtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgICAgIGluZm8uc2VtYW50aWNcbiAgICAgICAgKTtcbiAgICAgICAgZW50cnkuYnVmZmVyID0gZGVjb2RlTWF0ZXJpYWxQcm9wZXJ0eSh7XG4gICAgICAgICAgaW5mbyxcbiAgICAgICAgICBvZmZzZXRzLFxuICAgICAgICAgIG1hdGVyaWFsU0lEOiBtYXRlcmlhbC5tYXRlcmlhbFNJRCxcbiAgICAgICAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyxcbiAgICAgICAgICBsYXlvdXQsXG4gICAgICAgICAgbWF4QXJyYXlFbGVtZW50czogTUFYX0FSUkFZX0VMRU1FTlRTLFxuICAgICAgICB9KTtcbiAgICAgICAgaWYgKHNvdXJjZSA9PT0gJ3VuaWZvcm0nKSB7XG4gICAgICAgICAgZm9yIChjb25zdCBsb2NhdGlvbiBvZiBlbnRyeS5idWZmZXIubG9jYXRpb25zKSB7XG4gICAgICAgICAgICBsb2NhdGlvbi53YXJuaW5ncy5wdXNoKCdUaGUgc2hhZGVyIHJlYWRzIHRoaXMgdmFsdWUgZnJvbSBhIHJlYWwgdW5pZm9ybSwgbm90IGZyb20gdGhlIGRhdGEgdGV4dHVyZS4nKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKHJlYWxVbmlmb3JtcyAhPSBudWxsKSB7XG4gICAgICAgIGVudHJ5LnJlYWxVbmlmb3JtID0gcmVhbFVuaWZvcm1zLmdldChpbmZvLnNlbWFudGljKSA/PyB7IGxvY2F0aW9uRm91bmQ6IGZhbHNlLCB2YWx1ZTogbnVsbCB9O1xuICAgICAgfVxuXG4gICAgICBlbnRyaWVzLnB1c2goZW50cnkpO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBhdmFpbGFibGU6IHRydWUsXG4gICAgICBiYWNrZW5kLFxuICAgICAgcmVuZGVyQmFja2VuZCxcbiAgICAgIG1hdGVyaWFsVHlwZU5hbWU6IG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICBtYXRlcmlhbFVJRDogbWF0ZXJpYWwubWF0ZXJpYWxVSUQsXG4gICAgICBtYXRlcmlhbFNJRDogbWF0ZXJpYWwubWF0ZXJpYWxTSUQsXG4gICAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyxcbiAgICAgIGJ1ZmZlclZpZXdJbmRleCxcbiAgICAgIHNoYWRlclByb2dyYW1VaWQsXG4gICAgICBidWZmZXJXaWR0aCxcbiAgICAgIHNoYXJlZFByb2dyYW1NYXRlcmlhbE1pc21hdGNoOlxuICAgICAgICAhaXNXZWJHUFUgJiYgc2hhZGVyUHJvZ3JhbVVpZCA+PSAwXG4gICAgICAgICAgPyBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5fX2lzUHJvZ3JhbU1hdGVyaWFsTWlzbWF0Y2goZW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkLCBtYXRlcmlhbClcbiAgICAgICAgICA6IGZhbHNlLFxuICAgICAgZW50cmllcyxcbiAgICB9O1xuICB9XG5cbiAgc3RhdGljIHJlcG9ydEdsb2JhbHMoZW5naW5lOiBFbmdpbmUsIHNoYWRlclByb2dyYW1VaWQ/OiBDR0FQSVJlc291cmNlSGFuZGxlKTogR2xvYmFsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCBiYWNrZW5kID0gZ2V0QmFja2VuZChlbmdpbmUpO1xuICAgIGNvbnN0IHJlbmRlckJhY2tlbmQgPSBlbmdpbmUucmVuZGVyQmFja2VuZC5zdHI7XG4gICAgY29uc3QgYXZhaWxhYmxlID0gYmFja2VuZCAhPT0gJ05vbmUnO1xuICAgIGlmICghYXZhaWxhYmxlKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBhdmFpbGFibGU6IGZhbHNlLFxuICAgICAgICByZWFzb246IGBTaGFkZXIgcGFyYW1ldGVyIGluc3BlY3Rpb24gaXMgYXZhaWxhYmxlIGluIFdlYkdMMiBhbmQgV2ViR1BVIChjdXJyZW50OiAke3JlbmRlckJhY2tlbmR9KS5gLFxuICAgICAgICBiYWNrZW5kLFxuICAgICAgICByZW5kZXJCYWNrZW5kLFxuICAgICAgICBidWZmZXJXaWR0aDogMCxcbiAgICAgICAgc2hhZGVyUHJvZ3JhbVVpZDogLTEsXG4gICAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBidWZmZXJXaWR0aCA9IGdldEJ1ZmZlcldpZHRoKGVuZ2luZSwgYmFja2VuZCk7XG4gICAgY29uc3QgbGF5b3V0ID0gY3JlYXRlTGF5b3V0U291cmNlKGVuZ2luZSwgYnVmZmVyV2lkdGgpO1xuICAgIGNvbnN0IGlzV2ViR1BVID0gYmFja2VuZCA9PT0gJ1dlYkdQVSc7XG4gICAgY29uc3QgcmVhbFVuaWZvcm1zID1cbiAgICAgICFpc1dlYkdQVSAmJiBzaGFkZXJQcm9ncmFtVWlkICE9IG51bGwgJiYgc2hhZGVyUHJvZ3JhbVVpZCA+PSAwXG4gICAgICAgID8gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVhZFJlYWxVbmlmb3JtcyhlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQpXG4gICAgICAgIDogbnVsbDtcblxuICAgIGNvbnN0IGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckVudHJ5W10gPSBlbmdpbmUuZ2xvYmFsRGF0YVJlcG9zaXRvcnkuZ2V0UHJvcGVydHlUYWJsZSgpLm1hcChwcm9wZXJ0eSA9PiB7XG4gICAgICBjb25zdCBpbmZvOiBTaGFkZXJTZW1hbnRpY3NJbmZvID0gcHJvcGVydHkuaW5mbztcbiAgICAgIGNvbnN0IHNvdXJjZTogU2hhZGVyUGFyYW1ldGVyU291cmNlID0gaXNXZWJHUFVcbiAgICAgICAgPyAnc3RvcmFnZUJ1ZmZlcidcbiAgICAgICAgOiBpbmZvLm5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGVcbiAgICAgICAgICA/ICd1bmlmb3JtJ1xuICAgICAgICAgIDogJ2RhdGFUZXh0dXJlJztcbiAgICAgIGNvbnN0IGVudHJ5OiBTaGFkZXJQYXJhbWV0ZXJFbnRyeSA9IHtcbiAgICAgICAgc2VtYW50aWM6IGluZm8uc2VtYW50aWMsXG4gICAgICAgIHN0YWdlOiBpbmZvLnN0YWdlLnN0cixcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBpbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IGluZm8uY29tcG9uZW50VHlwZS5zdHIsXG4gICAgICAgIGFycmF5TGVuZ3RoOiBpbmZvLmFycmF5TGVuZ3RoLFxuICAgICAgICBpc1RleHR1cmU6IGZhbHNlLFxuICAgICAgICBpc0ludGVybmFsU2V0dGluZzogaW5mby5pc0ludGVybmFsU2V0dGluZyA9PT0gdHJ1ZSxcbiAgICAgICAgbmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZTogaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlID09PSB0cnVlLFxuICAgICAgICBzb2xvRGF0dW06IGZhbHNlLFxuICAgICAgICBzb3VyY2UsXG4gICAgICAgIHZhbHVlUHJldmlldzogc2VyaWFsaXplVmFsdWUocHJvcGVydHkudmFsdWUpLFxuICAgICAgfTtcbiAgICAgIGVudHJ5LmJ1ZmZlciA9IGRlY29kZUdsb2JhbFByb3BlcnR5KHtcbiAgICAgICAgaW5mbyxcbiAgICAgICAgb2Zmc2V0OiBwcm9wZXJ0eS52ZWM0SW5kZXgsXG4gICAgICAgIGxheW91dCxcbiAgICAgICAgbWF4QXJyYXlFbGVtZW50czogTUFYX0FSUkFZX0VMRU1FTlRTLFxuICAgICAgfSk7XG4gICAgICBpZiAoc291cmNlID09PSAndW5pZm9ybScpIHtcbiAgICAgICAgZm9yIChjb25zdCBsb2NhdGlvbiBvZiBlbnRyeS5idWZmZXIubG9jYXRpb25zKSB7XG4gICAgICAgICAgbG9jYXRpb24ud2FybmluZ3MucHVzaCgnVGhlIHNoYWRlciByZWFkcyB0aGlzIHZhbHVlIGZyb20gYSByZWFsIHVuaWZvcm0sIG5vdCBmcm9tIHRoZSBkYXRhIHRleHR1cmUuJyk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChyZWFsVW5pZm9ybXMgIT0gbnVsbCkge1xuICAgICAgICBlbnRyeS5yZWFsVW5pZm9ybSA9IHJlYWxVbmlmb3Jtcy5nZXQoaW5mby5zZW1hbnRpYykgPz8geyBsb2NhdGlvbkZvdW5kOiBmYWxzZSwgdmFsdWU6IG51bGwgfTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBlbnRyeTtcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICBhdmFpbGFibGU6IHRydWUsXG4gICAgICBiYWNrZW5kLFxuICAgICAgcmVuZGVyQmFja2VuZCxcbiAgICAgIGJ1ZmZlcldpZHRoLFxuICAgICAgc2hhZGVyUHJvZ3JhbVVpZDogc2hhZGVyUHJvZ3JhbVVpZCA/PyAtMSxcbiAgICAgIGVudHJpZXMsXG4gICAgfTtcbiAgfVxuXG4gIHN0YXRpYyByZXBvcnRDb21wb25lbnQoZW5naW5lOiBFbmdpbmUsIGNvbXBvbmVudDogQ29tcG9uZW50KTogQ29tcG9uZW50UGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCBjb21wb25lbnRDbGFzcyA9IGNvbXBvbmVudC5jb25zdHJ1Y3RvciBhcyB0eXBlb2YgQ29tcG9uZW50O1xuICAgIGNvbnN0IGNvbXBvbmVudENsYXNzTmFtZSA9IGNvbXBvbmVudENsYXNzLm5hbWU7XG4gICAgY29uc3QgYmFja2VuZCA9IGdldEJhY2tlbmQoZW5naW5lKTtcbiAgICBjb25zdCBhdmFpbGFibGUgPSBiYWNrZW5kICE9PSAnTm9uZSc7XG4gICAgaWYgKCFhdmFpbGFibGUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2YWlsYWJsZTogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogYFNoYWRlciBwYXJhbWV0ZXIgaW5zcGVjdGlvbiBpcyBhdmFpbGFibGUgaW4gV2ViR0wyIGFuZCBXZWJHUFUgKGN1cnJlbnQ6ICR7ZW5naW5lLnJlbmRlckJhY2tlbmQuc3RyfSkuYCxcbiAgICAgICAgYmFja2VuZCxcbiAgICAgICAgY29tcG9uZW50Q2xhc3NOYW1lLFxuICAgICAgICBjb21wb25lbnRTSUQ6IGNvbXBvbmVudC5jb21wb25lbnRTSUQsXG4gICAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldzogMCxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IG1lbWJlckluZm9NYXAgPSBDb21wb25lbnQuZ2V0TWVtYmVySW5mbyhlbmdpbmUpLmdldChjb21wb25lbnRDbGFzcyk7XG4gICAgaWYgKG1lbWJlckluZm9NYXAgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgYXZhaWxhYmxlOiBmYWxzZSxcbiAgICAgICAgcmVhc29uOiBgTm8gbWVtYmVyIGluZm9ybWF0aW9uIGlzIHJlZ2lzdGVyZWQgZm9yICR7Y29tcG9uZW50Q2xhc3NOYW1lfS5gLFxuICAgICAgICBiYWNrZW5kLFxuICAgICAgICBjb21wb25lbnRDbGFzc05hbWUsXG4gICAgICAgIGNvbXBvbmVudFNJRDogY29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3OiAwLFxuICAgICAgICBlbnRyaWVzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgaXNXZWJHUFUgPSBiYWNrZW5kID09PSAnV2ViR1BVJztcbiAgICBjb25zdCBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcgPSBDb21wb25lbnQuZ2V0Q29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3KGVuZ2luZSkuZ2V0KGNvbXBvbmVudENsYXNzKSA/PyAxO1xuICAgIGNvbnN0IGFycmF5TGVuZ3RoTWFwID0gQ29tcG9uZW50LmdldEFycmF5TGVuZ3RoT2ZNZW1iZXIoZW5naW5lKS5nZXQoY29tcG9uZW50Q2xhc3MpO1xuICAgIGNvbnN0IGJ1ZmZlcldpZHRoID0gZ2V0QnVmZmVyV2lkdGgoZW5naW5lLCBiYWNrZW5kKTtcbiAgICBjb25zdCBsYXlvdXQgPSBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lLCBidWZmZXJXaWR0aCk7XG4gICAgY29uc3QgZW50cmllczogU2hhZGVyUGFyYW1ldGVyRW50cnlbXSA9IFtdO1xuXG4gICAgZm9yIChjb25zdCBbbWVtYmVyTmFtZSwgbWVtYmVySW5mb10gb2YgbWVtYmVySW5mb01hcCkge1xuICAgICAgaWYgKG1lbWJlckluZm8uYnVmZmVyVXNlICE9PSBCdWZmZXJVc2UuR1BVSW5zdGFuY2VEYXRhKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3Qgb2Zmc2V0cyA9IENvbXBvbmVudC5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZDb21wb25lbnQoZW5naW5lLCBjb21wb25lbnRDbGFzcywgbWVtYmVyTmFtZSk7XG4gICAgICBjb25zdCBhcnJheUxlbmd0aCA9IGFycmF5TGVuZ3RoTWFwPy5nZXQobWVtYmVyTmFtZSk7XG4gICAgICBsZXQgYnVmZmVyO1xuICAgICAgaWYgKG1lbWJlckluZm8uaXNWYXJpYWJsZUxlbmd0aCA9PT0gdHJ1ZSkge1xuICAgICAgICBjb25zdCBsb2NhdGlvbk1lbWJlck5hbWUgPSBDb21wb25lbnQuX2dldFZhcmlhYmxlTGVuZ3RoTG9jYXRpb25NZW1iZXJOYW1lKG1lbWJlck5hbWUpO1xuICAgICAgICBjb25zdCBsb2NhdGlvbk9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KFxuICAgICAgICAgIGVuZ2luZSxcbiAgICAgICAgICBjb21wb25lbnRDbGFzcyxcbiAgICAgICAgICBsb2NhdGlvbk1lbWJlck5hbWVcbiAgICAgICAgKTtcbiAgICAgICAgYnVmZmVyID0gZGVjb2RlVmFyaWFibGVMZW5ndGhDb21wb25lbnRNZW1iZXIoe1xuICAgICAgICAgIG1lbWJlckluZm86IHsgY29tcG9zaXRpb25UeXBlOiBtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZSwgYXJyYXlMZW5ndGgsIGlzVmFyaWFibGVMZW5ndGg6IHRydWUgfSxcbiAgICAgICAgICBvZmZzZXRzLFxuICAgICAgICAgIGxvY2F0aW9uTWVtYmVyT2Zmc2V0czogbG9jYXRpb25PZmZzZXRzLFxuICAgICAgICAgIGNvbXBvbmVudFNJRDogY29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcsXG4gICAgICAgICAgbGF5b3V0LFxuICAgICAgICAgIG1heEFycmF5RWxlbWVudHM6IE1BWF9BUlJBWV9FTEVNRU5UUyxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBidWZmZXIgPSBkZWNvZGVDb21wb25lbnRNZW1iZXIoe1xuICAgICAgICAgIG1lbWJlckluZm86IHsgY29tcG9zaXRpb25UeXBlOiBtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZSwgYXJyYXlMZW5ndGggfSxcbiAgICAgICAgICBvZmZzZXRzLFxuICAgICAgICAgIGNvbXBvbmVudFNJRDogY29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXcsXG4gICAgICAgICAgbGF5b3V0LFxuICAgICAgICAgIG1heEFycmF5RWxlbWVudHM6IE1BWF9BUlJBWV9FTEVNRU5UUyxcbiAgICAgICAgfSk7XG4gICAgICB9XG5cbiAgICAgIGVudHJpZXMucHVzaCh7XG4gICAgICAgIHNlbWFudGljOiBtZW1iZXJOYW1lLFxuICAgICAgICBzdGFnZTogbWVtYmVySW5mby5zaGFkZXJUeXBlLnN0cixcbiAgICAgICAgY29tcG9zaXRpb25UeXBlOiBtZW1iZXJJbmZvLmNvbXBvc2l0aW9uVHlwZS5zdHIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IG1lbWJlckluZm8uY29tcG9uZW50VHlwZS5zdHIsXG4gICAgICAgIGFycmF5TGVuZ3RoLFxuICAgICAgICBpc1RleHR1cmU6IGZhbHNlLFxuICAgICAgICBpc0ludGVybmFsU2V0dGluZzogZmFsc2UsXG4gICAgICAgIG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGU6IGZhbHNlLFxuICAgICAgICBzb2xvRGF0dW06IGZhbHNlLFxuICAgICAgICBzb3VyY2U6IGlzV2ViR1BVID8gJ3N0b3JhZ2VCdWZmZXInIDogJ2RhdGFUZXh0dXJlJyxcbiAgICAgICAgdmFsdWVQcmV2aWV3OiBpbnRlcnByZXRUZXhlbHMoYnVmZmVyLmxvY2F0aW9uc1swXSksXG4gICAgICAgIGJ1ZmZlcixcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHJldHVybiB7XG4gICAgICBhdmFpbGFibGU6IHRydWUsXG4gICAgICBiYWNrZW5kLFxuICAgICAgY29tcG9uZW50Q2xhc3NOYW1lLFxuICAgICAgY29tcG9uZW50U0lEOiBjb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3LFxuICAgICAgZW50cmllcyxcbiAgICB9O1xuICB9XG5cbiAgc3RhdGljIHJlcG9ydEVudGl0eShlbmdpbmU6IEVuZ2luZSwgZW50aXR5OiBJRW50aXR5KTogRW50aXR5UGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCBtYXRlcmlhbHM6IE1hdGVyaWFsUGFyYW1ldGVyUmVwb3J0W10gPSBbXTtcbiAgICBjb25zdCBtZXNoID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpPy5tZXNoO1xuICAgIGlmIChtZXNoICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3QgcHJpbWl0aXZlIG9mIG1lc2gucHJpbWl0aXZlcykge1xuICAgICAgICBtYXRlcmlhbHMucHVzaChTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRNYXRlcmlhbChlbmdpbmUsIHByaW1pdGl2ZS5tYXRlcmlhbCwgcHJpbWl0aXZlKSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgY29tcG9uZW50czogQ29tcG9uZW50UGFyYW1ldGVyUmVwb3J0W10gPSBbXTtcbiAgICBjb25zdCBjYW5kaWRhdGVzID0gW1xuICAgICAgZW50aXR5LnRyeVRvR2V0U2NlbmVHcmFwaD8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRUcmFuc2Zvcm0/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0Q2FtZXJhPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldExpZ2h0Py4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldFNrZWxldGFsPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldEJsZW5kU2hhcGU/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0TWVzaFJlbmRlcmVyPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldFBoeXNpY3M/LigpLFxuICAgIF07XG4gICAgZm9yIChjb25zdCBjb21wb25lbnQgb2YgY2FuZGlkYXRlcykge1xuICAgICAgaWYgKGNvbXBvbmVudCAhPSBudWxsKSB7XG4gICAgICAgIGNvbXBvbmVudHMucHVzaChTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRDb21wb25lbnQoZW5naW5lLCBjb21wb25lbnQpKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4geyBlbnRpdHlVSUQ6IGVudGl0eS5lbnRpdHlVSUQsIG1hdGVyaWFscywgY29tcG9uZW50cyB9O1xuICB9XG5cbiAgc3RhdGljIHJlcG9ydEFsbChlbmdpbmU6IEVuZ2luZSk6IEFsbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgbGl2ZU1hdGVyaWFscyA9IGVuZ2luZS5tYXRlcmlhbFJlcG9zaXRvcnlcbiAgICAgIC5nZXRBbGxNYXRlcmlhbHMoKVxuICAgICAgLm1hcChyZWYgPT4gcmVmLmRlcmVmKCkpXG4gICAgICAuZmlsdGVyKChtYXRlcmlhbCk6IG1hdGVyaWFsIGlzIE1hdGVyaWFsID0+IG1hdGVyaWFsICE9IG51bGwpO1xuICAgIGNvbnN0IG1hdGVyaWFscyA9IGxpdmVNYXRlcmlhbHMubWFwKG1hdGVyaWFsID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydE1hdGVyaWFsKGVuZ2luZSwgbWF0ZXJpYWwpKTtcbiAgICBjb25zdCBmaXJzdFByb2dyYW0gPSBtYXRlcmlhbHMuZmluZChyZXBvcnQgPT4gcmVwb3J0LnNoYWRlclByb2dyYW1VaWQgPj0gMCk/LnNoYWRlclByb2dyYW1VaWQ7XG4gICAgY29uc3QgZ2xvYmFscyA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEdsb2JhbHMoZW5naW5lLCBmaXJzdFByb2dyYW0pO1xuICAgIHJldHVybiB7IGdsb2JhbHMsIG1hdGVyaWFscyB9O1xuICB9XG5cbiAgc3RhdGljIHJlYWRSZWFsVW5pZm9ybXMoZW5naW5lOiBFbmdpbmUsIHNoYWRlclByb2dyYW1VaWQ6IENHQVBJUmVzb3VyY2VIYW5kbGUpOiBNYXA8c3RyaW5nLCBSZWFsVW5pZm9ybUluZm8+IHwgbnVsbCB7XG4gICAgaWYgKGdldEJhY2tlbmQoZW5naW5lKSAhPT0gJ1dlYkdMMicpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCBwcm9ncmFtID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkgYXMgUm5XZWJHTFByb2dyYW0gfCBudWxsO1xuICAgIGlmIChwcm9ncmFtID09IG51bGwpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCBnbHcgPSBlbmdpbmUuZ2V0Q3VycmVudFdlYkdMQ29udGV4dFdyYXBwZXIoKTtcbiAgICBpZiAoZ2x3ID09IG51bGwpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgY29uc3QgcmVzdWx0ID0gbmV3IE1hcDxzdHJpbmcsIFJlYWxVbmlmb3JtSW5mbz4oKTtcblxuICAgIGNvbnN0IGluZm9NYXAgPSBwcm9ncmFtLl9zaGFkZXJTZW1hbnRpY3NJbmZvTWFwO1xuICAgIGlmIChpbmZvTWFwICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3Qgc2VtYW50aWMgb2YgaW5mb01hcC5rZXlzKCkpIHtcbiAgICAgICAgY29uc3QgbG9jYXRpb24gPSAocHJvZ3JhbSBhcyBhbnkpW3NlbWFudGljXTtcbiAgICAgICAgaWYgKGxvY2F0aW9uID09IG51bGwpIHtcbiAgICAgICAgICByZXN1bHQuc2V0KHNlbWFudGljLCB7IGxvY2F0aW9uRm91bmQ6IGZhbHNlLCB2YWx1ZTogbnVsbCB9KTtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICB0cnkge1xuICAgICAgICAgIHJlc3VsdC5zZXQoc2VtYW50aWMsIHtcbiAgICAgICAgICAgIGxvY2F0aW9uRm91bmQ6IHRydWUsXG4gICAgICAgICAgICB2YWx1ZTogc2VyaWFsaXplVmFsdWUoZ2wuZ2V0VW5pZm9ybShwcm9ncmFtLCBsb2NhdGlvbikpLFxuICAgICAgICAgIH0pO1xuICAgICAgICB9IGNhdGNoIChfZSkge1xuICAgICAgICAgIHJlc3VsdC5zZXQoc2VtYW50aWMsIHsgbG9jYXRpb25Gb3VuZDogZmFsc2UsIHZhbHVlOiBudWxsIH0pO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gVGhlc2UgdHdvIHVuaWZvcm1zIGFyZSBzdG9yZWQgb24gdGhlIHByb2dyYW0gYnkgc2V0dXBCYXNpY1VuaWZvcm1Mb2NhdGlvbnMoKSBhbmRcbiAgICAvLyBhcmUgbm90IHBhcnQgb2YgX3NoYWRlclNlbWFudGljc0luZm9NYXAuXG4gICAgZm9yIChjb25zdCBiYXNpY05hbWUgb2YgWydkYXRhVGV4dHVyZScsICdjdXJyZW50Q29tcG9uZW50U0lEcyddIGFzIGNvbnN0KSB7XG4gICAgICBjb25zdCBsb2NhdGlvbiA9IChwcm9ncmFtIGFzIGFueSlbYmFzaWNOYW1lXTtcbiAgICAgIGlmIChsb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdHJ5IHtcbiAgICAgICAgcmVzdWx0LnNldChiYXNpY05hbWUsIHtcbiAgICAgICAgICBsb2NhdGlvbkZvdW5kOiB0cnVlLFxuICAgICAgICAgIHZhbHVlOiBzZXJpYWxpemVWYWx1ZShnbC5nZXRVbmlmb3JtKHByb2dyYW0sIGxvY2F0aW9uKSksXG4gICAgICAgIH0pO1xuICAgICAgfSBjYXRjaCAoX2UpIHtcbiAgICAgICAgcmVzdWx0LnNldChiYXNpY05hbWUsIHsgbG9jYXRpb25Gb3VuZDogZmFsc2UsIHZhbHVlOiBudWxsIH0pO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICBzdGF0aWMgZGVjb2RlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHZlYzRJbmRleDogbnVtYmVyXG4gICk6IHsgdmVjNEluZGV4OiBudW1iZXI7IGJ5dGVPZmZzZXQ6IG51bWJlcjsgcm93OiBudW1iZXI7IGNvbDogbnVtYmVyOyB2ZWM0OiBSYXdWZWM0IHwgbnVsbCB9IHwgbnVsbCB7XG4gICAgY29uc3QgYmFja2VuZCA9IGdldEJhY2tlbmQoZW5naW5lKTtcbiAgICBpZiAoYmFja2VuZCA9PT0gJ05vbmUnKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3Qgd2lkdGggPSBnZXRCdWZmZXJXaWR0aChlbmdpbmUsIGJhY2tlbmQpO1xuICAgIGNvbnN0IGxheW91dCA9IGNyZWF0ZUxheW91dFNvdXJjZShlbmdpbmUsIHdpZHRoKTtcbiAgICByZXR1cm4ge1xuICAgICAgdmVjNEluZGV4LFxuICAgICAgYnl0ZU9mZnNldDogdmVjNEluZGV4ICogMTYsXG4gICAgICByb3c6IHdpZHRoID4gMCA/IE1hdGguZmxvb3IodmVjNEluZGV4IC8gd2lkdGgpIDogLTEsXG4gICAgICBjb2w6IHdpZHRoID4gMCA/IHZlYzRJbmRleCAlIHdpZHRoIDogLTEsXG4gICAgICB2ZWM0OiBsYXlvdXQucmVhZFZlYzQodmVjNEluZGV4KSxcbiAgICB9O1xuICB9XG5cbiAgc3RhdGljIGZvcm1hdEVudHJpZXMoZW50cmllczogU2hhZGVyUGFyYW1ldGVyRW50cnlbXSk6IEFycmF5PFJlY29yZDxzdHJpbmcsIHVua25vd24+PiB7XG4gICAgY29uc3Qgcm93czogQXJyYXk8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+ID0gW107XG4gICAgZm9yIChjb25zdCBlbnRyeSBvZiBlbnRyaWVzKSB7XG4gICAgICBpZiAoZW50cnkuYnVmZmVyID09IG51bGwgfHwgZW50cnkuYnVmZmVyLmxvY2F0aW9ucy5sZW5ndGggPT09IDApIHtcbiAgICAgICAgcm93cy5wdXNoKHtcbiAgICAgICAgICBzZW1hbnRpYzogZW50cnkuc2VtYW50aWMsXG4gICAgICAgICAgYXJyYXlFbGVtZW50OiAnJyxcbiAgICAgICAgICBzb3VyY2U6IGVudHJ5LnNvdXJjZSxcbiAgICAgICAgICB2YWx1ZTogZW50cnkudmFsdWVQcmV2aWV3LFxuICAgICAgICAgIGZldGNoOiAnJyxcbiAgICAgICAgICB2ZWM0OiAnJyxcbiAgICAgICAgICBieXRlT2Zmc2V0OiAnJyxcbiAgICAgICAgICByb3c6ICcnLFxuICAgICAgICAgIGNvbDogJycsXG4gICAgICAgICAgdmVjNHM6ICcnLFxuICAgICAgICAgIHVuaWZvcm06IGVudHJ5LnJlYWxVbmlmb3JtPy5sb2NhdGlvbkZvdW5kID8gZW50cnkucmVhbFVuaWZvcm0udmFsdWUgOiAnJyxcbiAgICAgICAgICB3YXJuaW5nczogJycsXG4gICAgICAgIH0pO1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGZvciAoY29uc3QgbG9jYXRpb24gb2YgZW50cnkuYnVmZmVyLmxvY2F0aW9ucykge1xuICAgICAgICByb3dzLnB1c2goe1xuICAgICAgICAgIHNlbWFudGljOiBlbnRyeS5zZW1hbnRpYyxcbiAgICAgICAgICBhcnJheUVsZW1lbnQ6IGxvY2F0aW9uLmFycmF5RWxlbWVudCA/PyAnJyxcbiAgICAgICAgICBzb3VyY2U6IGVudHJ5LnNvdXJjZSxcbiAgICAgICAgICB2YWx1ZTogZW50cnkudmFsdWVQcmV2aWV3LFxuICAgICAgICAgIGZldGNoOiBsb2NhdGlvbi5mZXRjaEZ1bmN0aW9uLFxuICAgICAgICAgIHZlYzQ6IGxvY2F0aW9uLnZlYzRJbmRleCxcbiAgICAgICAgICBieXRlT2Zmc2V0OiBsb2NhdGlvbi5ieXRlT2Zmc2V0LFxuICAgICAgICAgIHJvdzogbG9jYXRpb24ucm93ID49IDAgPyBsb2NhdGlvbi5yb3cgOiAnJyxcbiAgICAgICAgICBjb2w6IGxvY2F0aW9uLmNvbCA+PSAwID8gbG9jYXRpb24uY29sIDogJycsXG4gICAgICAgICAgdmVjNHM6IGxvY2F0aW9uLnZlYzRzLm1hcCh2ZWM0ID0+IHZlYzQuam9pbignLCcpKS5qb2luKCcgfCAnKSxcbiAgICAgICAgICB1bmlmb3JtOiBlbnRyeS5yZWFsVW5pZm9ybT8ubG9jYXRpb25Gb3VuZCA/IGVudHJ5LnJlYWxVbmlmb3JtLnZhbHVlIDogJycsXG4gICAgICAgICAgd2FybmluZ3M6IGxvY2F0aW9uLndhcm5pbmdzLmpvaW4oJzsgJyksXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gcm93cztcbiAgfVxuXG4gIHN0YXRpYyBmb3JtYXQocmVwb3J0OiBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydCB8IEdsb2JhbFBhcmFtZXRlclJlcG9ydCB8IENvbXBvbmVudFBhcmFtZXRlclJlcG9ydCk6IHVua25vd24ge1xuICAgIHJldHVybiB7XG4gICAgICAuLi5yZXBvcnQsXG4gICAgICBlbnRyaWVzOiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKHJlcG9ydC5lbnRyaWVzKSxcbiAgICB9O1xuICB9XG5cbiAgc3RhdGljIGR1bXBNYXRlcmlhbChlbmdpbmU6IEVuZ2luZSwgbWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU/OiBQcmltaXRpdmUpOiBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgcmVwb3J0ID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0TWF0ZXJpYWwoZW5naW5lLCBtYXRlcmlhbCwgcHJpbWl0aXZlKTtcbiAgICBjb25zb2xlLnRhYmxlKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMocmVwb3J0LmVudHJpZXMpKTtcbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgc3RhdGljIGR1bXBQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUsIHByaW1pdGl2ZTogUHJpbWl0aXZlKTogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIHJldHVybiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5kdW1wTWF0ZXJpYWwoZW5naW5lLCBwcmltaXRpdmUubWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gIH1cblxuICBzdGF0aWMgZHVtcEdsb2JhbHMoZW5naW5lOiBFbmdpbmUsIHNoYWRlclByb2dyYW1VaWQ/OiBDR0FQSVJlc291cmNlSGFuZGxlKTogR2xvYmFsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCByZXBvcnQgPSBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRHbG9iYWxzKGVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZCk7XG4gICAgY29uc29sZS50YWJsZShTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKHJlcG9ydC5lbnRyaWVzKSk7XG4gICAgcmV0dXJuIHJlcG9ydDtcbiAgfVxuXG4gIHN0YXRpYyBkdW1wRW50aXR5KGVuZ2luZTogRW5naW5lLCBlbnRpdHk6IElFbnRpdHkpOiBFbnRpdHlQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IHJlcG9ydCA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEVudGl0eShlbmdpbmUsIGVudGl0eSk7XG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiByZXBvcnQubWF0ZXJpYWxzKSB7XG4gICAgICBjb25zb2xlLmxvZyhgTWF0ZXJpYWw6ICR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX0gKFNJRCAke21hdGVyaWFsLm1hdGVyaWFsU0lEfSlgKTtcbiAgICAgIGNvbnNvbGUudGFibGUoU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhtYXRlcmlhbC5lbnRyaWVzKSk7XG4gICAgfVxuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICBzdGF0aWMgZHVtcEFsbChlbmdpbmU6IEVuZ2luZSk6IEFsbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgcmVwb3J0ID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0QWxsKGVuZ2luZSk7XG4gICAgY29uc29sZS5sb2coJ0dsb2JhbHMnKTtcbiAgICBjb25zb2xlLnRhYmxlKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMocmVwb3J0Lmdsb2JhbHMuZW50cmllcykpO1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgcmVwb3J0Lm1hdGVyaWFscykge1xuICAgICAgY29uc29sZS5sb2coYE1hdGVyaWFsOiAke21hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWV9IChTSUQgJHttYXRlcmlhbC5tYXRlcmlhbFNJRH0pYCk7XG4gICAgICBjb25zb2xlLnRhYmxlKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMobWF0ZXJpYWwuZW50cmllcykpO1xuICAgIH1cbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgc3RhdGljIGluc3RhbGxDb25zb2xlSGVscGVycyhlbmdpbmU6IEVuZ2luZSwgdGFyZ2V0OiBhbnkgPSB0eXBlb2Ygd2luZG93ICE9PSAndW5kZWZpbmVkJyA/IHdpbmRvdyA6IHVuZGVmaW5lZCk6IHZvaWQge1xuICAgIGlmICh0YXJnZXQgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICB0YXJnZXQuUm5TaGFkZXJQYXJhbWV0ZXJzID0ge1xuICAgICAgcmVwb3J0QWxsOiAoKSA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRBbGwoZW5naW5lKSxcbiAgICAgIHJlcG9ydE1hdGVyaWFsOiAobWF0ZXJpYWw6IE1hdGVyaWFsLCBwcmltaXRpdmU/OiBQcmltaXRpdmUpID0+XG4gICAgICAgIFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydE1hdGVyaWFsKGVuZ2luZSwgbWF0ZXJpYWwsIHByaW1pdGl2ZSksXG4gICAgICByZXBvcnRFbnRpdHk6IChlbnRpdHk6IElFbnRpdHkpID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEVudGl0eShlbmdpbmUsIGVudGl0eSksXG4gICAgICBnbG9iYWxzOiAoc2hhZGVyUHJvZ3JhbVVpZD86IENHQVBJUmVzb3VyY2VIYW5kbGUpID0+XG4gICAgICAgIFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEdsb2JhbHMoZW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkKSxcbiAgICAgIGRlY29kZTogKHZlYzRJbmRleDogbnVtYmVyKSA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5kZWNvZGUoZW5naW5lLCB2ZWM0SW5kZXgpLFxuICAgICAgZHVtcEFsbDogKCkgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZHVtcEFsbChlbmdpbmUpLFxuICAgICAgZHVtcFByaW1pdGl2ZTogKHByaW1pdGl2ZTogUHJpbWl0aXZlKSA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5kdW1wUHJpbWl0aXZlKGVuZ2luZSwgcHJpbWl0aXZlKSxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRTaGFkZXJQcm9ncmFtVWlkKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlPzogUHJpbWl0aXZlKTogQ0dBUElSZXNvdXJjZUhhbmRsZSB7XG4gICAgaWYgKHByaW1pdGl2ZSAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChwcmltaXRpdmUpO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IGJlbG9uZ1ByaW1pdGl2ZSBvZiBtYXRlcmlhbC5nZXRCZWxvbmdQcmltaXRpdmVzKCkudmFsdWVzKCkpIHtcbiAgICAgIHJldHVybiBtYXRlcmlhbC5nZXRTaGFkZXJQcm9ncmFtVWlkKGJlbG9uZ1ByaW1pdGl2ZSk7XG4gICAgfVxuICAgIHJldHVybiAtMTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9faXNQcm9ncmFtTWF0ZXJpYWxNaXNtYXRjaChcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBzaGFkZXJQcm9ncmFtVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbFxuICApOiBib29sZWFuIHtcbiAgICBjb25zdCBwcm9ncmFtID0gZW5naW5lLndlYmdsUmVzb3VyY2VSZXBvc2l0b3J5LmdldFdlYkdMUmVzb3VyY2Uoc2hhZGVyUHJvZ3JhbVVpZCkgYXMgUm5XZWJHTFByb2dyYW0gfCBudWxsO1xuICAgIGlmIChwcm9ncmFtID09IG51bGwgfHwgcHJvZ3JhbS5fbWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gcHJvZ3JhbS5fbWF0ZXJpYWwuZGVyZWYoKSAhPT0gbWF0ZXJpYWw7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLGlCQUFpQjtBQUUxQixTQUFTLGlCQUFpQjtBQUMxQixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHFCQUFxQjtBQU85QjtBQUFBLEVBRUU7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxPQUNLO0FBZ0JQLElBQU0scUJBQXFCO0FBQzNCLElBQU0sOEJBQThCO0FBRXBDLFNBQVMsV0FBVyxRQUF3QztBQUMxRCxNQUFJLGNBQWMsZ0JBQWdCLE9BQU8sYUFBYSxHQUFHO0FBQ3ZELFdBQU87QUFBQSxFQUNUO0FBQ0EsTUFBSSxjQUFjLGdCQUFnQixPQUFPLGFBQWEsR0FBRztBQUN2RCxXQUFPO0FBQUEsRUFDVDtBQUNBLFNBQU87QUFDVDtBQUVBLFNBQVMsZUFBZSxRQUFnQixTQUF5QztBQTlDakY7QUErQ0UsTUFBSSxZQUFZLFVBQVU7QUFDeEIsV0FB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
