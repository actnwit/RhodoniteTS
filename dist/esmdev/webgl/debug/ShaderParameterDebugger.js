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
    const shaderProgramUid = _ShaderParameterDebugger.pE(material, primitive);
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
        valuePreview: isTexture ? null : serializeValue(material._getParameterValue(info.semantic))
      };
      if (isTexture) {
        entry.texture = getTextureBindingInfo(material._getTextureBinding(info.semantic), backend);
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
      sharedProgramMaterialMismatch: !isWebGPU && shaderProgramUid >= 0 ? _ShaderParameterDebugger.qE(engine, shaderProgramUid, material) : false,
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
  static pE(material, primitive) {
    if (primitive != null) {
      return material.getShaderProgramUid(primitive);
    }
    for (const belongPrimitive of material.getBelongPrimitives().values()) {
      return material.getShaderProgramUid(belongPrimitive);
    }
    return -1;
  }
  static qE(engine, shaderProgramUid, material) {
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2RlYnVnL1NoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgeyBDb21wb25lbnQgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2NvcmUvQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgSUVudGl0eSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vY29yZS9FbnRpdHknO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgdHlwZSB7IFNoYWRlclNlbWFudGljc0luZm8gfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljc0luZm8nO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi8uLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9tYXRlcmlhbHMvY29yZS9NYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgdHlwZSB7IENHQVBJUmVzb3VyY2VIYW5kbGUgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IFJuV2ViR0xQcm9ncmFtIH0gZnJvbSAnLi4vY29udGV4dC9XZWJHTEV4dGVuZGVkVHlwZXMnO1xuaW1wb3J0IHtcbiAgdHlwZSBCdWZmZXJMYXlvdXRTb3VyY2UsXG4gIGRlY29kZUNvbXBvbmVudE1lbWJlcixcbiAgZGVjb2RlR2xvYmFsUHJvcGVydHksXG4gIGRlY29kZU1hdGVyaWFsUHJvcGVydHksXG4gIGRlY29kZVZhcmlhYmxlTGVuZ3RoQ29tcG9uZW50TWVtYmVyLFxufSBmcm9tICcuL0J1ZmZlckxheW91dERlY29kZXInO1xuaW1wb3J0IHR5cGUge1xuICBBbGxQYXJhbWV0ZXJSZXBvcnQsXG4gIEJ1ZmZlckxvY2F0aW9uLFxuICBDb21wb25lbnRQYXJhbWV0ZXJSZXBvcnQsXG4gIEVudGl0eVBhcmFtZXRlclJlcG9ydCxcbiAgR2xvYmFsUGFyYW1ldGVyUmVwb3J0LFxuICBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydCxcbiAgUmF3VmVjNCxcbiAgUmVhbFVuaWZvcm1JbmZvLFxuICBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kLFxuICBTaGFkZXJQYXJhbWV0ZXJFbnRyeSxcbiAgU2hhZGVyUGFyYW1ldGVyU291cmNlLFxuICBUZXh0dXJlQmluZGluZ0luZm8sXG59IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBNQVhfQVJSQVlfRUxFTUVOVFMgPSA0O1xuY29uc3QgTUFYX1NFUklBTElaRURfQVJSQVlfTEVOR1RIID0gMTY7XG5cbmZ1bmN0aW9uIGdldEJhY2tlbmQoZW5naW5lOiBFbmdpbmUpOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kIHtcbiAgaWYgKFJlbmRlckJhY2tlbmQuaXNXZWJHTDJCYWNrZW5kKGVuZ2luZS5yZW5kZXJCYWNrZW5kKSkge1xuICAgIHJldHVybiAnV2ViR0wyJztcbiAgfVxuICBpZiAoUmVuZGVyQmFja2VuZC5pc1dlYkdwdUJhY2tlbmQoZW5naW5lLnJlbmRlckJhY2tlbmQpKSB7XG4gICAgcmV0dXJuICdXZWJHUFUnO1xuICB9XG4gIHJldHVybiAnTm9uZSc7XG59XG5cbmZ1bmN0aW9uIGdldEJ1ZmZlcldpZHRoKGVuZ2luZTogRW5naW5lLCBiYWNrZW5kOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kKTogbnVtYmVyIHtcbiAgaWYgKGJhY2tlbmQgIT09ICdXZWJHTDInKSB7XG4gICAgcmV0dXJuIDA7XG4gIH1cbiAgdHJ5IHtcbiAgICByZXR1cm4gZW5naW5lLmdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCk/LmdldE1heFRleHR1cmVTaXplKCkgPz8gMDtcbiAgfSBjYXRjaCAoX2UpIHtcbiAgICByZXR1cm4gMDtcbiAgfVxufVxuXG5mdW5jdGlvbiBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lOiBFbmdpbmUsIHdpZHRoOiBudW1iZXIpOiBCdWZmZXJMYXlvdXRTb3VyY2Uge1xuICBjb25zdCByZWFkID0gKGJ5dGVPZmZzZXQ6IG51bWJlciwgY291bnQ6IG51bWJlcikgPT5cbiAgICBlbmdpbmUubWVtb3J5TWFuYWdlci5yZWFkRmxvYXQzMkFycmF5KEJ1ZmZlclVzZS5HUFVJbnN0YW5jZURhdGEsIGJ5dGVPZmZzZXQsIGNvdW50KTtcbiAgcmV0dXJuIHtcbiAgICB3aWR0aCxcbiAgICByZWFkVmVjNDogKHZlYzRJbmRleDogbnVtYmVyKTogUmF3VmVjNCB8IG51bGwgPT4ge1xuICAgICAgY29uc3QgdmFsdWVzID0gcmVhZCh2ZWM0SW5kZXggKiAxNiwgNCk7XG4gICAgICBpZiAodmFsdWVzID09IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9XG4gICAgICByZXR1cm4gW3ZhbHVlc1swXSwgdmFsdWVzWzFdLCB2YWx1ZXNbMl0sIHZhbHVlc1szXV07XG4gICAgfSxcbiAgICByZWFkU2NhbGFyOiAoc2NhbGFySW5kZXg6IG51bWJlcik6IG51bWJlciB8IG51bGwgPT4ge1xuICAgICAgY29uc3QgdmFsdWVzID0gcmVhZChzY2FsYXJJbmRleCAqIDQsIDEpO1xuICAgICAgcmV0dXJuIHZhbHVlcyA9PSBudWxsID8gbnVsbCA6IHZhbHVlc1swXTtcbiAgICB9LFxuICB9O1xufVxuXG5mdW5jdGlvbiBzZXJpYWxpemVUeXBlZEFycmF5KGFycmF5OiBBcnJheUxpa2U8bnVtYmVyPik6IHVua25vd24ge1xuICBjb25zdCBsZW5ndGggPSBNYXRoLm1pbihhcnJheS5sZW5ndGgsIE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCk7XG4gIGNvbnN0IHZhbHVlczogbnVtYmVyW10gPSBbXTtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgIHZhbHVlcy5wdXNoKGFycmF5W2ldKTtcbiAgfVxuICBpZiAoYXJyYXkubGVuZ3RoID4gTUFYX1NFUklBTElaRURfQVJSQVlfTEVOR1RIKSB7XG4gICAgcmV0dXJuIHsgdmFsdWVzLCBsZW5ndGg6IGFycmF5Lmxlbmd0aCwgdHJ1bmNhdGVkOiB0cnVlIH07XG4gIH1cbiAgcmV0dXJuIHZhbHVlcztcbn1cblxuZnVuY3Rpb24gc2VyaWFsaXplQXJyYXkoYXJyYXk6IHVua25vd25bXSk6IHVua25vd24ge1xuICBjb25zdCBsZW5ndGggPSBNYXRoLm1pbihhcnJheS5sZW5ndGgsIE1BWF9TRVJJQUxJWkVEX0FSUkFZX0xFTkdUSCk7XG4gIGNvbnN0IHZhbHVlczogdW5rbm93bltdID0gW107XG4gIGZvciAobGV0IGkgPSAwOyBpIDwgbGVuZ3RoOyBpKyspIHtcbiAgICB2YWx1ZXMucHVzaChzZXJpYWxpemVWYWx1ZShhcnJheVtpXSkpO1xuICB9XG4gIGlmIChhcnJheS5sZW5ndGggPiBNQVhfU0VSSUFMSVpFRF9BUlJBWV9MRU5HVEgpIHtcbiAgICByZXR1cm4geyB2YWx1ZXMsIGxlbmd0aDogYXJyYXkubGVuZ3RoLCB0cnVuY2F0ZWQ6IHRydWUgfTtcbiAgfVxuICByZXR1cm4gdmFsdWVzO1xufVxuXG4vKipcbiAqIENvbnZlcnRzIG1hdGggY2xhc3NlcywgdHlwZWQgYXJyYXlzIGFuZCB0ZXh0dXJlIHR1cGxlcyB0byBwbGFpbiBKU09OIHZhbHVlcy5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHNlcmlhbGl6ZVZhbHVlKHZhbHVlOiB1bmtub3duKTogdW5rbm93biB7XG4gIGlmICh2YWx1ZSA9PSBudWxsKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ251bWJlcicgfHwgdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJyB8fCB0eXBlb2YgdmFsdWUgPT09ICdib29sZWFuJykge1xuICAgIHJldHVybiB2YWx1ZTtcbiAgfVxuICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KHZhbHVlKSkge1xuICAgIHJldHVybiBzZXJpYWxpemVUeXBlZEFycmF5KHZhbHVlIGFzIHVua25vd24gYXMgQXJyYXlMaWtlPG51bWJlcj4pO1xuICB9XG4gIGlmIChBcnJheS5pc0FycmF5KHZhbHVlKSkge1xuICAgIHJldHVybiBzZXJpYWxpemVBcnJheSh2YWx1ZSk7XG4gIH1cbiAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcpIHtcbiAgICBjb25zdCBhbnlWYWx1ZSA9IHZhbHVlIGFzIGFueTtcbiAgICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KGFueVZhbHVlLl92KSkge1xuICAgICAgcmV0dXJuIHNlcmlhbGl6ZVR5cGVkQXJyYXkoYW55VmFsdWUuX3YgYXMgQXJyYXlMaWtlPG51bWJlcj4pO1xuICAgIH1cbiAgICBpZiAoQXJyYXkuaXNBcnJheShhbnlWYWx1ZS5fdikpIHtcbiAgICAgIHJldHVybiBzZXJpYWxpemVBcnJheShhbnlWYWx1ZS5fdik7XG4gICAgfVxuICAgIGlmIChBcnJheUJ1ZmZlci5pc1ZpZXcoYW55VmFsdWUuZWxlbWVudHMpKSB7XG4gICAgICByZXR1cm4gc2VyaWFsaXplVHlwZWRBcnJheShhbnlWYWx1ZS5lbGVtZW50cyBhcyBBcnJheUxpa2U8bnVtYmVyPik7XG4gICAgfVxuICAgIGlmIChBcnJheS5pc0FycmF5KGFueVZhbHVlLmVsZW1lbnRzKSkge1xuICAgICAgcmV0dXJuIHNlcmlhbGl6ZUFycmF5KGFueVZhbHVlLmVsZW1lbnRzKTtcbiAgICB9XG4gICAgY29uc3QgbnVtZXJpYzogUmVjb3JkPHN0cmluZywgbnVtYmVyPiA9IHt9O1xuICAgIGZvciAoY29uc3Qga2V5IG9mIFsneCcsICd5JywgJ3onLCAndycsICdyJywgJ2cnLCAnYicsICdhJ10pIHtcbiAgICAgIGlmICh0eXBlb2YgYW55VmFsdWVba2V5XSA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgbnVtZXJpY1trZXldID0gYW55VmFsdWVba2V5XTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKE9iamVjdC5rZXlzKG51bWVyaWMpLmxlbmd0aCA+IDApIHtcbiAgICAgIHJldHVybiBudW1lcmljO1xuICAgIH1cbiAgICB0cnkge1xuICAgICAgY29uc3QganNvbiA9IEpTT04uc3RyaW5naWZ5KHZhbHVlKTtcbiAgICAgIGlmIChqc29uICE9IG51bGwgJiYganNvbi5sZW5ndGggPD0gMjAwMCkge1xuICAgICAgICByZXR1cm4gSlNPTi5wYXJzZShqc29uKTtcbiAgICAgIH1cbiAgICB9IGNhdGNoIChfZSkge1xuICAgICAgLy8gRmFsbCB0aHJvdWdoIHRvIFN0cmluZygpLlxuICAgIH1cbiAgICByZXR1cm4gU3RyaW5nKHZhbHVlKTtcbiAgfVxuICByZXR1cm4gU3RyaW5nKHZhbHVlKTtcbn1cblxuZnVuY3Rpb24gZ2V0VGV4dHVyZUJpbmRpbmdJbmZvKHZhbHVlOiB1bmtub3duLCBiYWNrZW5kOiBTaGFkZXJQYXJhbWV0ZXJCYWNrZW5kKTogVGV4dHVyZUJpbmRpbmdJbmZvIHwgdW5kZWZpbmVkIHtcbiAgaWYgKCFBcnJheS5pc0FycmF5KHZhbHVlKSkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cbiAgY29uc3Qgc2xvdCA9IHR5cGVvZiB2YWx1ZVswXSA9PT0gJ251bWJlcicgPyB2YWx1ZVswXSA6IG51bGw7XG4gIGNvbnN0IHRleHR1cmUgPSB2YWx1ZVsxXSBhcyBhbnk7XG4gIGNvbnN0IHNhbXBsZXIgPSB2YWx1ZVsyXSBhcyBhbnk7XG4gIHJldHVybiB7XG4gICAgdW5pdDogYmFja2VuZCA9PT0gJ1dlYkdMMicgPyBzbG90IDogbnVsbCxcbiAgICBiaW5kaW5nOiBzbG90LFxuICAgIHRleHR1cmVVaWQ6IHRleHR1cmU/Lm9iamVjdFVJRCA/PyB0ZXh0dXJlPy51aWQgPz8gbnVsbCxcbiAgICBzYW1wbGVyVWlkOiBzYW1wbGVyPy5vYmplY3RVSUQgPz8gc2FtcGxlcj8udWlkID8/IG51bGwsXG4gIH07XG59XG5cbmZ1bmN0aW9uIGludGVycHJldFRleGVscyhsb2NhdGlvbjogQnVmZmVyTG9jYXRpb24gfCB1bmRlZmluZWQpOiB1bmtub3duIHtcbiAgaWYgKGxvY2F0aW9uID09IG51bGwgfHwgbG9jYXRpb24udmVjNHMubGVuZ3RoID09PSAwKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgY29uc3QgZmxhdCA9IGxvY2F0aW9uLnZlYzRzLmZsYXQoKTtcbiAgY29uc3Qgb2Zmc2V0ID0gbG9jYXRpb24uc2NhbGFySW5kZXggIT0gbnVsbCA/IGxvY2F0aW9uLnNjYWxhckluZGV4ICUgNCA6IDA7XG4gIHN3aXRjaCAobG9jYXRpb24uZmV0Y2hGdW5jdGlvbikge1xuICAgIGNhc2UgJ2ZldGNoRWxlbWVudCc6XG4gICAgY2FzZSAnZmV0Y2hWZWM0JzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0c1swXTtcbiAgICBjYXNlICdmZXRjaFNjYWxhck5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXRbb2Zmc2V0XSA/PyBudWxsO1xuICAgIGNhc2UgJ2ZldGNoVmVjMk5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXQuc2xpY2Uob2Zmc2V0LCBvZmZzZXQgKyAyKTtcbiAgICBjYXNlICdmZXRjaFZlYzNObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBmbGF0LnNsaWNlKG9mZnNldCwgb2Zmc2V0ICsgMyk7XG4gICAgY2FzZSAnZmV0Y2hNYXQzTm8xNkJ5dGVzQWxpZ25lZCc6XG4gICAgICByZXR1cm4gZmxhdC5zbGljZShvZmZzZXQsIG9mZnNldCArIDkpO1xuICAgIGNhc2UgJ2ZldGNoTWF0NE5vMTZCeXRlc0FsaWduZWQnOlxuICAgICAgcmV0dXJuIGZsYXQuc2xpY2Uob2Zmc2V0LCBvZmZzZXQgKyAxNik7XG4gICAgY2FzZSAnZmV0Y2hNYXQ0JzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0cztcbiAgICBjYXNlICdmZXRjaE1hdDMnOlxuICAgICAgcmV0dXJuIGxvY2F0aW9uLnZlYzRzLm1hcCh2ZWM0ID0+IFt2ZWM0WzBdLCB2ZWM0WzFdLCB2ZWM0WzJdXSk7XG4gICAgY2FzZSAnZmV0Y2hNYXQyJzpcbiAgICBjYXNlICdmZXRjaE1hdDJObzE2Qnl0ZXNBbGlnbmVkJzpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0c1swXTtcbiAgICBjYXNlICdmZXRjaE1hdDR4Myc6XG4gICAgICByZXR1cm4gbG9jYXRpb24udmVjNHM7XG4gICAgZGVmYXVsdDpcbiAgICAgIHJldHVybiBsb2NhdGlvbi52ZWM0cztcbiAgfVxufVxuXG4vKipcbiAqIEluc3BlY3RvciBmb3IgdGhlIHZhbHVlcyBSaG9kb25pdGUgdXBsb2FkcyB0byBXZWJHTDIgb3IgV2ViR1BVIHNoYWRlcnMuXG4gKlxuICogSXQgcmVwb3J0cyBib3RoIHRoZSBDUFUtc2lkZSB2YWx1ZSBvZiBhIHNoYWRlciBzZW1hbnRpYyBhbmQgdGhlIGxvY2F0aW9uL3ZhbHVlIHRoZVxuICogc2hhZGVyIHJlYWRzIGZyb20gdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUgb3IgdGhlIFdlYkdQVSBzdG9yYWdlIGJ1ZmZlciwgcGx1cyB0aGVcbiAqIHJlYWwgdW5pZm9ybSB2YWx1ZSB3aGVuIHRoZSBXZWJHTDIgc2hhZGVyIHVzZXMgb25lIChmb3JcbiAqIGBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlYCBhbmQgc2FtcGxlciB1bmlmb3JtcykuXG4gKlxuICogVGhlIGRlY29kZXIgcmVhZHMgdGhlIENQVS1zaWRlIEdQVUluc3RhbmNlRGF0YSBidWZmZXJzLCB3aGljaCBhcmUgdGhlIHNhbWUgYnl0ZXNcbiAqIHRoYXQgYXJlIHVwbG9hZGVkIHRvIHRoZSBHUFUuIEl0IGRvZXMgbm90IHJlYWQgYmFjayBHUFUgbWVtb3J5LlxuICovXG5leHBvcnQgY2xhc3MgU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIge1xuICBzdGF0aWMgcmVwb3J0TWF0ZXJpYWwoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlPzogUHJpbWl0aXZlKTogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IGJhY2tlbmQgPSBnZXRCYWNrZW5kKGVuZ2luZSk7XG4gICAgY29uc3QgcmVuZGVyQmFja2VuZCA9IGVuZ2luZS5yZW5kZXJCYWNrZW5kLnN0cjtcbiAgICBjb25zdCBhdmFpbGFibGUgPSBiYWNrZW5kICE9PSAnTm9uZSc7XG4gICAgaWYgKCFhdmFpbGFibGUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2YWlsYWJsZTogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogYFNoYWRlciBwYXJhbWV0ZXIgaW5zcGVjdGlvbiBpcyBhdmFpbGFibGUgaW4gV2ViR0wyIGFuZCBXZWJHUFUgKGN1cnJlbnQ6ICR7cmVuZGVyQmFja2VuZH0pLmAsXG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIHJlbmRlckJhY2tlbmQsXG4gICAgICAgIG1hdGVyaWFsVHlwZU5hbWU6IG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUsXG4gICAgICAgIG1hdGVyaWFsVUlEOiBtYXRlcmlhbC5tYXRlcmlhbFVJRCxcbiAgICAgICAgbWF0ZXJpYWxTSUQ6IG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgICBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldzogMCxcbiAgICAgICAgYnVmZmVyVmlld0luZGV4OiAwLFxuICAgICAgICBzaGFkZXJQcm9ncmFtVWlkOiAtMSxcbiAgICAgICAgYnVmZmVyV2lkdGg6IDAsXG4gICAgICAgIHNoYXJlZFByb2dyYW1NYXRlcmlhbE1pc21hdGNoOiBmYWxzZSxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlcldpZHRoID0gZ2V0QnVmZmVyV2lkdGgoZW5naW5lLCBiYWNrZW5kKTtcbiAgICBjb25zdCBsYXlvdXQgPSBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lLCBidWZmZXJXaWR0aCk7XG4gICAgY29uc3QgaXNXZWJHUFUgPSBiYWNrZW5kID09PSAnV2ViR1BVJztcbiAgICBjb25zdCBtYXRlcmlhbENvdW50UGVyQnVmZmVyVmlldyA9XG4gICAgICBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5LmdldE1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KG1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWUpID8/IDE7XG4gICAgY29uc3QgYnVmZmVyVmlld0luZGV4ID0gTWF0aC5mbG9vcihtYXRlcmlhbC5tYXRlcmlhbFNJRCAvIG1hdGVyaWFsQ291bnRQZXJCdWZmZXJWaWV3KTtcbiAgICBjb25zdCBzaGFkZXJQcm9ncmFtVWlkID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuX19nZXRTaGFkZXJQcm9ncmFtVWlkKG1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICAgIGNvbnN0IHJlYWxVbmlmb3JtcyA9XG4gICAgICAhaXNXZWJHUFUgJiYgc2hhZGVyUHJvZ3JhbVVpZCA+PSAwID8gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVhZFJlYWxVbmlmb3JtcyhlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQpIDogbnVsbDtcblxuICAgIGNvbnN0IGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckVudHJ5W10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IGluZm8gb2YgbWF0ZXJpYWwuZmllbGRzSW5mb0FycmF5KSB7XG4gICAgICBjb25zdCBpc1RleHR1cmUgPSBDb21wb3NpdGlvblR5cGUuaXNUZXh0dXJlKGluZm8uY29tcG9zaXRpb25UeXBlKTtcbiAgICAgIGNvbnN0IHNvdXJjZTogU2hhZGVyUGFyYW1ldGVyU291cmNlID0gaXNUZXh0dXJlXG4gICAgICAgID8gJ3RleHR1cmUnXG4gICAgICAgIDogaXNXZWJHUFVcbiAgICAgICAgICA/IGluZm8uc29sb0RhdHVtXG4gICAgICAgICAgICA/ICdzb2xvRGF0dW0nXG4gICAgICAgICAgICA6ICdzdG9yYWdlQnVmZmVyJ1xuICAgICAgICAgIDogaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlXG4gICAgICAgICAgICA/ICd1bmlmb3JtJ1xuICAgICAgICAgICAgOiBpbmZvLnNvbG9EYXR1bVxuICAgICAgICAgICAgICA/ICdzb2xvRGF0dW0nXG4gICAgICAgICAgICAgIDogJ2RhdGFUZXh0dXJlJztcblxuICAgICAgY29uc3QgZW50cnk6IFNoYWRlclBhcmFtZXRlckVudHJ5ID0ge1xuICAgICAgICBzZW1hbnRpYzogaW5mby5zZW1hbnRpYyxcbiAgICAgICAgc3RhZ2U6IGluZm8uc3RhZ2Uuc3RyLFxuICAgICAgICBjb21wb3NpdGlvblR5cGU6IGluZm8uY29tcG9zaXRpb25UeXBlLnN0cixcbiAgICAgICAgY29tcG9uZW50VHlwZTogaW5mby5jb21wb25lbnRUeXBlLnN0cixcbiAgICAgICAgYXJyYXlMZW5ndGg6IGluZm8uYXJyYXlMZW5ndGgsXG4gICAgICAgIGlzVGV4dHVyZSxcbiAgICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IGluZm8uaXNJbnRlcm5hbFNldHRpbmcgPT09IHRydWUsXG4gICAgICAgIG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGU6IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSA9PT0gdHJ1ZSxcbiAgICAgICAgc29sb0RhdHVtOiBpbmZvLnNvbG9EYXR1bSA9PT0gdHJ1ZSxcbiAgICAgICAgc291cmNlLFxuICAgICAgICB2YWx1ZVByZXZpZXc6IGlzVGV4dHVyZSA/IG51bGwgOiBzZXJpYWxpemVWYWx1ZShtYXRlcmlhbC5fZ2V0UGFyYW1ldGVyVmFsdWUoaW5mby5zZW1hbnRpYykpLFxuICAgICAgfTtcblxuICAgICAgaWYgKGlzVGV4dHVyZSkge1xuICAgICAgICBlbnRyeS50ZXh0dXJlID0gZ2V0VGV4dHVyZUJpbmRpbmdJbmZvKG1hdGVyaWFsLl9nZXRUZXh0dXJlQmluZGluZyhpbmZvLnNlbWFudGljKSwgYmFja2VuZCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBvZmZzZXRzID0gZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5nZXRMb2NhdGlvbk9mZnNldE9mTWVtYmVyT2ZNYXRlcmlhbChcbiAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgbWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZSxcbiAgICAgICAgICBpbmZvLnNlbWFudGljXG4gICAgICAgICk7XG4gICAgICAgIGVudHJ5LmJ1ZmZlciA9IGRlY29kZU1hdGVyaWFsUHJvcGVydHkoe1xuICAgICAgICAgIGluZm8sXG4gICAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgICBtYXRlcmlhbFNJRDogbWF0ZXJpYWwubWF0ZXJpYWxTSUQsXG4gICAgICAgICAgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcsXG4gICAgICAgICAgbGF5b3V0LFxuICAgICAgICAgIG1heEFycmF5RWxlbWVudHM6IE1BWF9BUlJBWV9FTEVNRU5UUyxcbiAgICAgICAgfSk7XG4gICAgICAgIGlmIChzb3VyY2UgPT09ICd1bmlmb3JtJykge1xuICAgICAgICAgIGZvciAoY29uc3QgbG9jYXRpb24gb2YgZW50cnkuYnVmZmVyLmxvY2F0aW9ucykge1xuICAgICAgICAgICAgbG9jYXRpb24ud2FybmluZ3MucHVzaCgnVGhlIHNoYWRlciByZWFkcyB0aGlzIHZhbHVlIGZyb20gYSByZWFsIHVuaWZvcm0sIG5vdCBmcm9tIHRoZSBkYXRhIHRleHR1cmUuJyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChyZWFsVW5pZm9ybXMgIT0gbnVsbCkge1xuICAgICAgICBlbnRyeS5yZWFsVW5pZm9ybSA9IHJlYWxVbmlmb3Jtcy5nZXQoaW5mby5zZW1hbnRpYykgPz8geyBsb2NhdGlvbkZvdW5kOiBmYWxzZSwgdmFsdWU6IG51bGwgfTtcbiAgICAgIH1cblxuICAgICAgZW50cmllcy5wdXNoKGVudHJ5KTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgYXZhaWxhYmxlOiB0cnVlLFxuICAgICAgYmFja2VuZCxcbiAgICAgIHJlbmRlckJhY2tlbmQsXG4gICAgICBtYXRlcmlhbFR5cGVOYW1lOiBtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lLFxuICAgICAgbWF0ZXJpYWxVSUQ6IG1hdGVyaWFsLm1hdGVyaWFsVUlELFxuICAgICAgbWF0ZXJpYWxTSUQ6IG1hdGVyaWFsLm1hdGVyaWFsU0lELFxuICAgICAgbWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXcsXG4gICAgICBidWZmZXJWaWV3SW5kZXgsXG4gICAgICBzaGFkZXJQcm9ncmFtVWlkLFxuICAgICAgYnVmZmVyV2lkdGgsXG4gICAgICBzaGFyZWRQcm9ncmFtTWF0ZXJpYWxNaXNtYXRjaDpcbiAgICAgICAgIWlzV2ViR1BVICYmIHNoYWRlclByb2dyYW1VaWQgPj0gMFxuICAgICAgICAgID8gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuX19pc1Byb2dyYW1NYXRlcmlhbE1pc21hdGNoKGVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZCwgbWF0ZXJpYWwpXG4gICAgICAgICAgOiBmYWxzZSxcbiAgICAgIGVudHJpZXMsXG4gICAgfTtcbiAgfVxuXG4gIHN0YXRpYyByZXBvcnRHbG9iYWxzKGVuZ2luZTogRW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkPzogQ0dBUElSZXNvdXJjZUhhbmRsZSk6IEdsb2JhbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgYmFja2VuZCA9IGdldEJhY2tlbmQoZW5naW5lKTtcbiAgICBjb25zdCByZW5kZXJCYWNrZW5kID0gZW5naW5lLnJlbmRlckJhY2tlbmQuc3RyO1xuICAgIGNvbnN0IGF2YWlsYWJsZSA9IGJhY2tlbmQgIT09ICdOb25lJztcbiAgICBpZiAoIWF2YWlsYWJsZSkge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgYXZhaWxhYmxlOiBmYWxzZSxcbiAgICAgICAgcmVhc29uOiBgU2hhZGVyIHBhcmFtZXRlciBpbnNwZWN0aW9uIGlzIGF2YWlsYWJsZSBpbiBXZWJHTDIgYW5kIFdlYkdQVSAoY3VycmVudDogJHtyZW5kZXJCYWNrZW5kfSkuYCxcbiAgICAgICAgYmFja2VuZCxcbiAgICAgICAgcmVuZGVyQmFja2VuZCxcbiAgICAgICAgYnVmZmVyV2lkdGg6IDAsXG4gICAgICAgIHNoYWRlclByb2dyYW1VaWQ6IC0xLFxuICAgICAgICBlbnRyaWVzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgYnVmZmVyV2lkdGggPSBnZXRCdWZmZXJXaWR0aChlbmdpbmUsIGJhY2tlbmQpO1xuICAgIGNvbnN0IGxheW91dCA9IGNyZWF0ZUxheW91dFNvdXJjZShlbmdpbmUsIGJ1ZmZlcldpZHRoKTtcbiAgICBjb25zdCBpc1dlYkdQVSA9IGJhY2tlbmQgPT09ICdXZWJHUFUnO1xuICAgIGNvbnN0IHJlYWxVbmlmb3JtcyA9XG4gICAgICAhaXNXZWJHUFUgJiYgc2hhZGVyUHJvZ3JhbVVpZCAhPSBudWxsICYmIHNoYWRlclByb2dyYW1VaWQgPj0gMFxuICAgICAgICA/IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlYWRSZWFsVW5pZm9ybXMoZW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkKVxuICAgICAgICA6IG51bGw7XG5cbiAgICBjb25zdCBlbnRyaWVzOiBTaGFkZXJQYXJhbWV0ZXJFbnRyeVtdID0gZW5naW5lLmdsb2JhbERhdGFSZXBvc2l0b3J5LmdldFByb3BlcnR5VGFibGUoKS5tYXAocHJvcGVydHkgPT4ge1xuICAgICAgY29uc3QgaW5mbzogU2hhZGVyU2VtYW50aWNzSW5mbyA9IHByb3BlcnR5LmluZm87XG4gICAgICBjb25zdCBzb3VyY2U6IFNoYWRlclBhcmFtZXRlclNvdXJjZSA9IGlzV2ViR1BVXG4gICAgICAgID8gJ3N0b3JhZ2VCdWZmZXInXG4gICAgICAgIDogaW5mby5uZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlXG4gICAgICAgICAgPyAndW5pZm9ybSdcbiAgICAgICAgICA6ICdkYXRhVGV4dHVyZSc7XG4gICAgICBjb25zdCBlbnRyeTogU2hhZGVyUGFyYW1ldGVyRW50cnkgPSB7XG4gICAgICAgIHNlbWFudGljOiBpbmZvLnNlbWFudGljLFxuICAgICAgICBzdGFnZTogaW5mby5zdGFnZS5zdHIsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogaW5mby5jb21wb3NpdGlvblR5cGUuc3RyLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBpbmZvLmNvbXBvbmVudFR5cGUuc3RyLFxuICAgICAgICBhcnJheUxlbmd0aDogaW5mby5hcnJheUxlbmd0aCxcbiAgICAgICAgaXNUZXh0dXJlOiBmYWxzZSxcbiAgICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IGluZm8uaXNJbnRlcm5hbFNldHRpbmcgPT09IHRydWUsXG4gICAgICAgIG5lZWRVbmlmb3JtSW5EYXRhVGV4dHVyZU1vZGU6IGluZm8ubmVlZFVuaWZvcm1JbkRhdGFUZXh0dXJlTW9kZSA9PT0gdHJ1ZSxcbiAgICAgICAgc29sb0RhdHVtOiBmYWxzZSxcbiAgICAgICAgc291cmNlLFxuICAgICAgICB2YWx1ZVByZXZpZXc6IHNlcmlhbGl6ZVZhbHVlKHByb3BlcnR5LnZhbHVlKSxcbiAgICAgIH07XG4gICAgICBlbnRyeS5idWZmZXIgPSBkZWNvZGVHbG9iYWxQcm9wZXJ0eSh7XG4gICAgICAgIGluZm8sXG4gICAgICAgIG9mZnNldDogcHJvcGVydHkudmVjNEluZGV4LFxuICAgICAgICBsYXlvdXQsXG4gICAgICAgIG1heEFycmF5RWxlbWVudHM6IE1BWF9BUlJBWV9FTEVNRU5UUyxcbiAgICAgIH0pO1xuICAgICAgaWYgKHNvdXJjZSA9PT0gJ3VuaWZvcm0nKSB7XG4gICAgICAgIGZvciAoY29uc3QgbG9jYXRpb24gb2YgZW50cnkuYnVmZmVyLmxvY2F0aW9ucykge1xuICAgICAgICAgIGxvY2F0aW9uLndhcm5pbmdzLnB1c2goJ1RoZSBzaGFkZXIgcmVhZHMgdGhpcyB2YWx1ZSBmcm9tIGEgcmVhbCB1bmlmb3JtLCBub3QgZnJvbSB0aGUgZGF0YSB0ZXh0dXJlLicpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAocmVhbFVuaWZvcm1zICE9IG51bGwpIHtcbiAgICAgICAgZW50cnkucmVhbFVuaWZvcm0gPSByZWFsVW5pZm9ybXMuZ2V0KGluZm8uc2VtYW50aWMpID8/IHsgbG9jYXRpb25Gb3VuZDogZmFsc2UsIHZhbHVlOiBudWxsIH07XG4gICAgICB9XG4gICAgICByZXR1cm4gZW50cnk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgYXZhaWxhYmxlOiB0cnVlLFxuICAgICAgYmFja2VuZCxcbiAgICAgIHJlbmRlckJhY2tlbmQsXG4gICAgICBidWZmZXJXaWR0aCxcbiAgICAgIHNoYWRlclByb2dyYW1VaWQ6IHNoYWRlclByb2dyYW1VaWQgPz8gLTEsXG4gICAgICBlbnRyaWVzLFxuICAgIH07XG4gIH1cblxuICBzdGF0aWMgcmVwb3J0Q29tcG9uZW50KGVuZ2luZTogRW5naW5lLCBjb21wb25lbnQ6IENvbXBvbmVudCk6IENvbXBvbmVudFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgY29tcG9uZW50Q2xhc3MgPSBjb21wb25lbnQuY29uc3RydWN0b3IgYXMgdHlwZW9mIENvbXBvbmVudDtcbiAgICBjb25zdCBjb21wb25lbnRDbGFzc05hbWUgPSBjb21wb25lbnRDbGFzcy5uYW1lO1xuICAgIGNvbnN0IGJhY2tlbmQgPSBnZXRCYWNrZW5kKGVuZ2luZSk7XG4gICAgY29uc3QgYXZhaWxhYmxlID0gYmFja2VuZCAhPT0gJ05vbmUnO1xuICAgIGlmICghYXZhaWxhYmxlKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICBhdmFpbGFibGU6IGZhbHNlLFxuICAgICAgICByZWFzb246IGBTaGFkZXIgcGFyYW1ldGVyIGluc3BlY3Rpb24gaXMgYXZhaWxhYmxlIGluIFdlYkdMMiBhbmQgV2ViR1BVIChjdXJyZW50OiAke2VuZ2luZS5yZW5kZXJCYWNrZW5kLnN0cn0pLmAsXG4gICAgICAgIGJhY2tlbmQsXG4gICAgICAgIGNvbXBvbmVudENsYXNzTmFtZSxcbiAgICAgICAgY29tcG9uZW50U0lEOiBjb21wb25lbnQuY29tcG9uZW50U0lELFxuICAgICAgICBjb21wb25lbnRDb3VudFBlckJ1ZmZlclZpZXc6IDAsXG4gICAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBtZW1iZXJJbmZvTWFwID0gQ29tcG9uZW50LmdldE1lbWJlckluZm8oZW5naW5lKS5nZXQoY29tcG9uZW50Q2xhc3MpO1xuICAgIGlmIChtZW1iZXJJbmZvTWFwID09IG51bGwpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF2YWlsYWJsZTogZmFsc2UsXG4gICAgICAgIHJlYXNvbjogYE5vIG1lbWJlciBpbmZvcm1hdGlvbiBpcyByZWdpc3RlcmVkIGZvciAke2NvbXBvbmVudENsYXNzTmFtZX0uYCxcbiAgICAgICAgYmFja2VuZCxcbiAgICAgICAgY29tcG9uZW50Q2xhc3NOYW1lLFxuICAgICAgICBjb21wb25lbnRTSUQ6IGNvbXBvbmVudC5jb21wb25lbnRTSUQsXG4gICAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldzogMCxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICB9O1xuICAgIH1cblxuICAgIGNvbnN0IGlzV2ViR1BVID0gYmFja2VuZCA9PT0gJ1dlYkdQVSc7XG4gICAgY29uc3QgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3ID0gQ29tcG9uZW50LmdldENvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyhlbmdpbmUpLmdldChjb21wb25lbnRDbGFzcykgPz8gMTtcbiAgICBjb25zdCBhcnJheUxlbmd0aE1hcCA9IENvbXBvbmVudC5nZXRBcnJheUxlbmd0aE9mTWVtYmVyKGVuZ2luZSkuZ2V0KGNvbXBvbmVudENsYXNzKTtcbiAgICBjb25zdCBidWZmZXJXaWR0aCA9IGdldEJ1ZmZlcldpZHRoKGVuZ2luZSwgYmFja2VuZCk7XG4gICAgY29uc3QgbGF5b3V0ID0gY3JlYXRlTGF5b3V0U291cmNlKGVuZ2luZSwgYnVmZmVyV2lkdGgpO1xuICAgIGNvbnN0IGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckVudHJ5W10gPSBbXTtcblxuICAgIGZvciAoY29uc3QgW21lbWJlck5hbWUsIG1lbWJlckluZm9dIG9mIG1lbWJlckluZm9NYXApIHtcbiAgICAgIGlmIChtZW1iZXJJbmZvLmJ1ZmZlclVzZSAhPT0gQnVmZmVyVXNlLkdQVUluc3RhbmNlRGF0YSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG9mZnNldHMgPSBDb21wb25lbnQuZ2V0TG9jYXRpb25PZmZzZXRPZk1lbWJlck9mQ29tcG9uZW50KGVuZ2luZSwgY29tcG9uZW50Q2xhc3MsIG1lbWJlck5hbWUpO1xuICAgICAgY29uc3QgYXJyYXlMZW5ndGggPSBhcnJheUxlbmd0aE1hcD8uZ2V0KG1lbWJlck5hbWUpO1xuICAgICAgbGV0IGJ1ZmZlcjtcbiAgICAgIGlmIChtZW1iZXJJbmZvLmlzVmFyaWFibGVMZW5ndGggPT09IHRydWUpIHtcbiAgICAgICAgY29uc3QgbG9jYXRpb25NZW1iZXJOYW1lID0gQ29tcG9uZW50Ll9nZXRWYXJpYWJsZUxlbmd0aExvY2F0aW9uTWVtYmVyTmFtZShtZW1iZXJOYW1lKTtcbiAgICAgICAgY29uc3QgbG9jYXRpb25PZmZzZXRzID0gQ29tcG9uZW50LmdldExvY2F0aW9uT2Zmc2V0T2ZNZW1iZXJPZkNvbXBvbmVudChcbiAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgY29tcG9uZW50Q2xhc3MsXG4gICAgICAgICAgbG9jYXRpb25NZW1iZXJOYW1lXG4gICAgICAgICk7XG4gICAgICAgIGJ1ZmZlciA9IGRlY29kZVZhcmlhYmxlTGVuZ3RoQ29tcG9uZW50TWVtYmVyKHtcbiAgICAgICAgICBtZW1iZXJJbmZvOiB7IGNvbXBvc2l0aW9uVHlwZTogbWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUsIGFycmF5TGVuZ3RoLCBpc1ZhcmlhYmxlTGVuZ3RoOiB0cnVlIH0sXG4gICAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgICBsb2NhdGlvbk1lbWJlck9mZnNldHM6IGxvY2F0aW9uT2Zmc2V0cyxcbiAgICAgICAgICBjb21wb25lbnRTSUQ6IGNvbXBvbmVudC5jb21wb25lbnRTSUQsXG4gICAgICAgICAgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3LFxuICAgICAgICAgIGxheW91dCxcbiAgICAgICAgICBtYXhBcnJheUVsZW1lbnRzOiBNQVhfQVJSQVlfRUxFTUVOVFMsXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYnVmZmVyID0gZGVjb2RlQ29tcG9uZW50TWVtYmVyKHtcbiAgICAgICAgICBtZW1iZXJJbmZvOiB7IGNvbXBvc2l0aW9uVHlwZTogbWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUsIGFycmF5TGVuZ3RoIH0sXG4gICAgICAgICAgb2Zmc2V0cyxcbiAgICAgICAgICBjb21wb25lbnRTSUQ6IGNvbXBvbmVudC5jb21wb25lbnRTSUQsXG4gICAgICAgICAgY29tcG9uZW50Q291bnRQZXJCdWZmZXJWaWV3LFxuICAgICAgICAgIGxheW91dCxcbiAgICAgICAgICBtYXhBcnJheUVsZW1lbnRzOiBNQVhfQVJSQVlfRUxFTUVOVFMsXG4gICAgICAgIH0pO1xuICAgICAgfVxuXG4gICAgICBlbnRyaWVzLnB1c2goe1xuICAgICAgICBzZW1hbnRpYzogbWVtYmVyTmFtZSxcbiAgICAgICAgc3RhZ2U6IG1lbWJlckluZm8uc2hhZGVyVHlwZS5zdHIsXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogbWVtYmVySW5mby5jb21wb3NpdGlvblR5cGUuc3RyLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBtZW1iZXJJbmZvLmNvbXBvbmVudFR5cGUuc3RyLFxuICAgICAgICBhcnJheUxlbmd0aCxcbiAgICAgICAgaXNUZXh0dXJlOiBmYWxzZSxcbiAgICAgICAgaXNJbnRlcm5hbFNldHRpbmc6IGZhbHNlLFxuICAgICAgICBuZWVkVW5pZm9ybUluRGF0YVRleHR1cmVNb2RlOiBmYWxzZSxcbiAgICAgICAgc29sb0RhdHVtOiBmYWxzZSxcbiAgICAgICAgc291cmNlOiBpc1dlYkdQVSA/ICdzdG9yYWdlQnVmZmVyJyA6ICdkYXRhVGV4dHVyZScsXG4gICAgICAgIHZhbHVlUHJldmlldzogaW50ZXJwcmV0VGV4ZWxzKGJ1ZmZlci5sb2NhdGlvbnNbMF0pLFxuICAgICAgICBidWZmZXIsXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgYXZhaWxhYmxlOiB0cnVlLFxuICAgICAgYmFja2VuZCxcbiAgICAgIGNvbXBvbmVudENsYXNzTmFtZSxcbiAgICAgIGNvbXBvbmVudFNJRDogY29tcG9uZW50LmNvbXBvbmVudFNJRCxcbiAgICAgIGNvbXBvbmVudENvdW50UGVyQnVmZmVyVmlldyxcbiAgICAgIGVudHJpZXMsXG4gICAgfTtcbiAgfVxuXG4gIHN0YXRpYyByZXBvcnRFbnRpdHkoZW5naW5lOiBFbmdpbmUsIGVudGl0eTogSUVudGl0eSk6IEVudGl0eVBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgbWF0ZXJpYWxzOiBNYXRlcmlhbFBhcmFtZXRlclJlcG9ydFtdID0gW107XG4gICAgY29uc3QgbWVzaCA9IGVudGl0eS50cnlUb0dldE1lc2goKT8ubWVzaDtcbiAgICBpZiAobWVzaCAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiBtZXNoLnByaW1pdGl2ZXMpIHtcbiAgICAgICAgbWF0ZXJpYWxzLnB1c2goU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0TWF0ZXJpYWwoZW5naW5lLCBwcmltaXRpdmUubWF0ZXJpYWwsIHByaW1pdGl2ZSkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGNvbXBvbmVudHM6IENvbXBvbmVudFBhcmFtZXRlclJlcG9ydFtdID0gW107XG4gICAgY29uc3QgY2FuZGlkYXRlcyA9IFtcbiAgICAgIGVudGl0eS50cnlUb0dldFNjZW5lR3JhcGg/LigpLFxuICAgICAgZW50aXR5LnRyeVRvR2V0VHJhbnNmb3JtPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldENhbWVyYT8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRMaWdodD8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRTa2VsZXRhbD8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRCbGVuZFNoYXBlPy4oKSxcbiAgICAgIGVudGl0eS50cnlUb0dldE1lc2hSZW5kZXJlcj8uKCksXG4gICAgICBlbnRpdHkudHJ5VG9HZXRQaHlzaWNzPy4oKSxcbiAgICBdO1xuICAgIGZvciAoY29uc3QgY29tcG9uZW50IG9mIGNhbmRpZGF0ZXMpIHtcbiAgICAgIGlmIChjb21wb25lbnQgIT0gbnVsbCkge1xuICAgICAgICBjb21wb25lbnRzLnB1c2goU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0Q29tcG9uZW50KGVuZ2luZSwgY29tcG9uZW50KSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgZW50aXR5VUlEOiBlbnRpdHkuZW50aXR5VUlELCBtYXRlcmlhbHMsIGNvbXBvbmVudHMgfTtcbiAgfVxuXG4gIHN0YXRpYyByZXBvcnRBbGwoZW5naW5lOiBFbmdpbmUpOiBBbGxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IGxpdmVNYXRlcmlhbHMgPSBlbmdpbmUubWF0ZXJpYWxSZXBvc2l0b3J5XG4gICAgICAuZ2V0QWxsTWF0ZXJpYWxzKClcbiAgICAgIC5tYXAocmVmID0+IHJlZi5kZXJlZigpKVxuICAgICAgLmZpbHRlcigobWF0ZXJpYWwpOiBtYXRlcmlhbCBpcyBNYXRlcmlhbCA9PiBtYXRlcmlhbCAhPSBudWxsKTtcbiAgICBjb25zdCBtYXRlcmlhbHMgPSBsaXZlTWF0ZXJpYWxzLm1hcChtYXRlcmlhbCA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRNYXRlcmlhbChlbmdpbmUsIG1hdGVyaWFsKSk7XG4gICAgY29uc3QgZmlyc3RQcm9ncmFtID0gbWF0ZXJpYWxzLmZpbmQocmVwb3J0ID0+IHJlcG9ydC5zaGFkZXJQcm9ncmFtVWlkID49IDApPy5zaGFkZXJQcm9ncmFtVWlkO1xuICAgIGNvbnN0IGdsb2JhbHMgPSBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRHbG9iYWxzKGVuZ2luZSwgZmlyc3RQcm9ncmFtKTtcbiAgICByZXR1cm4geyBnbG9iYWxzLCBtYXRlcmlhbHMgfTtcbiAgfVxuXG4gIHN0YXRpYyByZWFkUmVhbFVuaWZvcm1zKGVuZ2luZTogRW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkOiBDR0FQSVJlc291cmNlSGFuZGxlKTogTWFwPHN0cmluZywgUmVhbFVuaWZvcm1JbmZvPiB8IG51bGwge1xuICAgIGlmIChnZXRCYWNrZW5kKGVuZ2luZSkgIT09ICdXZWJHTDInKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgcHJvZ3JhbSA9IGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKHNoYWRlclByb2dyYW1VaWQpIGFzIFJuV2ViR0xQcm9ncmFtIHwgbnVsbDtcbiAgICBpZiAocHJvZ3JhbSA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgZ2x3ID0gZW5naW5lLmdldEN1cnJlbnRXZWJHTENvbnRleHRXcmFwcGVyKCk7XG4gICAgaWYgKGdsdyA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIGNvbnN0IHJlc3VsdCA9IG5ldyBNYXA8c3RyaW5nLCBSZWFsVW5pZm9ybUluZm8+KCk7XG5cbiAgICBjb25zdCBpbmZvTWFwID0gcHJvZ3JhbS5fc2hhZGVyU2VtYW50aWNzSW5mb01hcDtcbiAgICBpZiAoaW5mb01hcCAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IHNlbWFudGljIG9mIGluZm9NYXAua2V5cygpKSB7XG4gICAgICAgIGNvbnN0IGxvY2F0aW9uID0gKHByb2dyYW0gYXMgYW55KVtzZW1hbnRpY107XG4gICAgICAgIGlmIChsb2NhdGlvbiA9PSBudWxsKSB7XG4gICAgICAgICAgcmVzdWx0LnNldChzZW1hbnRpYywgeyBsb2NhdGlvbkZvdW5kOiBmYWxzZSwgdmFsdWU6IG51bGwgfSk7XG4gICAgICAgICAgY29udGludWU7XG4gICAgICAgIH1cbiAgICAgICAgdHJ5IHtcbiAgICAgICAgICByZXN1bHQuc2V0KHNlbWFudGljLCB7XG4gICAgICAgICAgICBsb2NhdGlvbkZvdW5kOiB0cnVlLFxuICAgICAgICAgICAgdmFsdWU6IHNlcmlhbGl6ZVZhbHVlKGdsLmdldFVuaWZvcm0ocHJvZ3JhbSwgbG9jYXRpb24pKSxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfSBjYXRjaCAoX2UpIHtcbiAgICAgICAgICByZXN1bHQuc2V0KHNlbWFudGljLCB7IGxvY2F0aW9uRm91bmQ6IGZhbHNlLCB2YWx1ZTogbnVsbCB9KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFRoZXNlIHR3byB1bmlmb3JtcyBhcmUgc3RvcmVkIG9uIHRoZSBwcm9ncmFtIGJ5IHNldHVwQmFzaWNVbmlmb3JtTG9jYXRpb25zKCkgYW5kXG4gICAgLy8gYXJlIG5vdCBwYXJ0IG9mIF9zaGFkZXJTZW1hbnRpY3NJbmZvTWFwLlxuICAgIGZvciAoY29uc3QgYmFzaWNOYW1lIG9mIFsnZGF0YVRleHR1cmUnLCAnY3VycmVudENvbXBvbmVudFNJRHMnXSBhcyBjb25zdCkge1xuICAgICAgY29uc3QgbG9jYXRpb24gPSAocHJvZ3JhbSBhcyBhbnkpW2Jhc2ljTmFtZV07XG4gICAgICBpZiAobG9jYXRpb24gPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHRyeSB7XG4gICAgICAgIHJlc3VsdC5zZXQoYmFzaWNOYW1lLCB7XG4gICAgICAgICAgbG9jYXRpb25Gb3VuZDogdHJ1ZSxcbiAgICAgICAgICB2YWx1ZTogc2VyaWFsaXplVmFsdWUoZ2wuZ2V0VW5pZm9ybShwcm9ncmFtLCBsb2NhdGlvbikpLFxuICAgICAgICB9KTtcbiAgICAgIH0gY2F0Y2ggKF9lKSB7XG4gICAgICAgIHJlc3VsdC5zZXQoYmFzaWNOYW1lLCB7IGxvY2F0aW9uRm91bmQ6IGZhbHNlLCB2YWx1ZTogbnVsbCB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gcmVzdWx0O1xuICB9XG5cbiAgc3RhdGljIGRlY29kZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICB2ZWM0SW5kZXg6IG51bWJlclxuICApOiB7IHZlYzRJbmRleDogbnVtYmVyOyBieXRlT2Zmc2V0OiBudW1iZXI7IHJvdzogbnVtYmVyOyBjb2w6IG51bWJlcjsgdmVjNDogUmF3VmVjNCB8IG51bGwgfSB8IG51bGwge1xuICAgIGNvbnN0IGJhY2tlbmQgPSBnZXRCYWNrZW5kKGVuZ2luZSk7XG4gICAgaWYgKGJhY2tlbmQgPT09ICdOb25lJykge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IHdpZHRoID0gZ2V0QnVmZmVyV2lkdGgoZW5naW5lLCBiYWNrZW5kKTtcbiAgICBjb25zdCBsYXlvdXQgPSBjcmVhdGVMYXlvdXRTb3VyY2UoZW5naW5lLCB3aWR0aCk7XG4gICAgcmV0dXJuIHtcbiAgICAgIHZlYzRJbmRleCxcbiAgICAgIGJ5dGVPZmZzZXQ6IHZlYzRJbmRleCAqIDE2LFxuICAgICAgcm93OiB3aWR0aCA+IDAgPyBNYXRoLmZsb29yKHZlYzRJbmRleCAvIHdpZHRoKSA6IC0xLFxuICAgICAgY29sOiB3aWR0aCA+IDAgPyB2ZWM0SW5kZXggJSB3aWR0aCA6IC0xLFxuICAgICAgdmVjNDogbGF5b3V0LnJlYWRWZWM0KHZlYzRJbmRleCksXG4gICAgfTtcbiAgfVxuXG4gIHN0YXRpYyBmb3JtYXRFbnRyaWVzKGVudHJpZXM6IFNoYWRlclBhcmFtZXRlckVudHJ5W10pOiBBcnJheTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj4ge1xuICAgIGNvbnN0IHJvd3M6IEFycmF5PFJlY29yZDxzdHJpbmcsIHVua25vd24+PiA9IFtdO1xuICAgIGZvciAoY29uc3QgZW50cnkgb2YgZW50cmllcykge1xuICAgICAgaWYgKGVudHJ5LmJ1ZmZlciA9PSBudWxsIHx8IGVudHJ5LmJ1ZmZlci5sb2NhdGlvbnMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIHJvd3MucHVzaCh7XG4gICAgICAgICAgc2VtYW50aWM6IGVudHJ5LnNlbWFudGljLFxuICAgICAgICAgIGFycmF5RWxlbWVudDogJycsXG4gICAgICAgICAgc291cmNlOiBlbnRyeS5zb3VyY2UsXG4gICAgICAgICAgdmFsdWU6IGVudHJ5LnZhbHVlUHJldmlldyxcbiAgICAgICAgICBmZXRjaDogJycsXG4gICAgICAgICAgdmVjNDogJycsXG4gICAgICAgICAgYnl0ZU9mZnNldDogJycsXG4gICAgICAgICAgcm93OiAnJyxcbiAgICAgICAgICBjb2w6ICcnLFxuICAgICAgICAgIHZlYzRzOiAnJyxcbiAgICAgICAgICB1bmlmb3JtOiBlbnRyeS5yZWFsVW5pZm9ybT8ubG9jYXRpb25Gb3VuZCA/IGVudHJ5LnJlYWxVbmlmb3JtLnZhbHVlIDogJycsXG4gICAgICAgICAgd2FybmluZ3M6ICcnLFxuICAgICAgICB9KTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBmb3IgKGNvbnN0IGxvY2F0aW9uIG9mIGVudHJ5LmJ1ZmZlci5sb2NhdGlvbnMpIHtcbiAgICAgICAgcm93cy5wdXNoKHtcbiAgICAgICAgICBzZW1hbnRpYzogZW50cnkuc2VtYW50aWMsXG4gICAgICAgICAgYXJyYXlFbGVtZW50OiBsb2NhdGlvbi5hcnJheUVsZW1lbnQgPz8gJycsXG4gICAgICAgICAgc291cmNlOiBlbnRyeS5zb3VyY2UsXG4gICAgICAgICAgdmFsdWU6IGVudHJ5LnZhbHVlUHJldmlldyxcbiAgICAgICAgICBmZXRjaDogbG9jYXRpb24uZmV0Y2hGdW5jdGlvbixcbiAgICAgICAgICB2ZWM0OiBsb2NhdGlvbi52ZWM0SW5kZXgsXG4gICAgICAgICAgYnl0ZU9mZnNldDogbG9jYXRpb24uYnl0ZU9mZnNldCxcbiAgICAgICAgICByb3c6IGxvY2F0aW9uLnJvdyA+PSAwID8gbG9jYXRpb24ucm93IDogJycsXG4gICAgICAgICAgY29sOiBsb2NhdGlvbi5jb2wgPj0gMCA/IGxvY2F0aW9uLmNvbCA6ICcnLFxuICAgICAgICAgIHZlYzRzOiBsb2NhdGlvbi52ZWM0cy5tYXAodmVjNCA9PiB2ZWM0LmpvaW4oJywnKSkuam9pbignIHwgJyksXG4gICAgICAgICAgdW5pZm9ybTogZW50cnkucmVhbFVuaWZvcm0/LmxvY2F0aW9uRm91bmQgPyBlbnRyeS5yZWFsVW5pZm9ybS52YWx1ZSA6ICcnLFxuICAgICAgICAgIHdhcm5pbmdzOiBsb2NhdGlvbi53YXJuaW5ncy5qb2luKCc7ICcpLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJvd3M7XG4gIH1cblxuICBzdGF0aWMgZm9ybWF0KHJlcG9ydDogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQgfCBHbG9iYWxQYXJhbWV0ZXJSZXBvcnQgfCBDb21wb25lbnRQYXJhbWV0ZXJSZXBvcnQpOiB1bmtub3duIHtcbiAgICByZXR1cm4ge1xuICAgICAgLi4ucmVwb3J0LFxuICAgICAgZW50cmllczogU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhyZXBvcnQuZW50cmllcyksXG4gICAgfTtcbiAgfVxuXG4gIHN0YXRpYyBkdW1wTWF0ZXJpYWwoZW5naW5lOiBFbmdpbmUsIG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlPzogUHJpbWl0aXZlKTogTWF0ZXJpYWxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IHJlcG9ydCA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydE1hdGVyaWFsKGVuZ2luZSwgbWF0ZXJpYWwsIHByaW1pdGl2ZSk7XG4gICAgY29uc29sZS50YWJsZShTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKHJlcG9ydC5lbnRyaWVzKSk7XG4gICAgcmV0dXJuIHJlcG9ydDtcbiAgfVxuXG4gIHN0YXRpYyBkdW1wUHJpbWl0aXZlKGVuZ2luZTogRW5naW5lLCBwcmltaXRpdmU6IFByaW1pdGl2ZSk6IE1hdGVyaWFsUGFyYW1ldGVyUmVwb3J0IHtcbiAgICByZXR1cm4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZHVtcE1hdGVyaWFsKGVuZ2luZSwgcHJpbWl0aXZlLm1hdGVyaWFsLCBwcmltaXRpdmUpO1xuICB9XG5cbiAgc3RhdGljIGR1bXBHbG9iYWxzKGVuZ2luZTogRW5naW5lLCBzaGFkZXJQcm9ncmFtVWlkPzogQ0dBUElSZXNvdXJjZUhhbmRsZSk6IEdsb2JhbFBhcmFtZXRlclJlcG9ydCB7XG4gICAgY29uc3QgcmVwb3J0ID0gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0R2xvYmFscyhlbmdpbmUsIHNoYWRlclByb2dyYW1VaWQpO1xuICAgIGNvbnNvbGUudGFibGUoU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZm9ybWF0RW50cmllcyhyZXBvcnQuZW50cmllcykpO1xuICAgIHJldHVybiByZXBvcnQ7XG4gIH1cblxuICBzdGF0aWMgZHVtcEVudGl0eShlbmdpbmU6IEVuZ2luZSwgZW50aXR5OiBJRW50aXR5KTogRW50aXR5UGFyYW1ldGVyUmVwb3J0IHtcbiAgICBjb25zdCByZXBvcnQgPSBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRFbnRpdHkoZW5naW5lLCBlbnRpdHkpO1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgcmVwb3J0Lm1hdGVyaWFscykge1xuICAgICAgY29uc29sZS5sb2coYE1hdGVyaWFsOiAke21hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWV9IChTSUQgJHttYXRlcmlhbC5tYXRlcmlhbFNJRH0pYCk7XG4gICAgICBjb25zb2xlLnRhYmxlKFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmZvcm1hdEVudHJpZXMobWF0ZXJpYWwuZW50cmllcykpO1xuICAgIH1cbiAgICByZXR1cm4gcmVwb3J0O1xuICB9XG5cbiAgc3RhdGljIGR1bXBBbGwoZW5naW5lOiBFbmdpbmUpOiBBbGxQYXJhbWV0ZXJSZXBvcnQge1xuICAgIGNvbnN0IHJlcG9ydCA9IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLnJlcG9ydEFsbChlbmdpbmUpO1xuICAgIGNvbnNvbGUubG9nKCdHbG9iYWxzJyk7XG4gICAgY29uc29sZS50YWJsZShTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKHJlcG9ydC5nbG9iYWxzLmVudHJpZXMpKTtcbiAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIHJlcG9ydC5tYXRlcmlhbHMpIHtcbiAgICAgIGNvbnNvbGUubG9nKGBNYXRlcmlhbDogJHttYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfSAoU0lEICR7bWF0ZXJpYWwubWF0ZXJpYWxTSUR9KWApO1xuICAgICAgY29uc29sZS50YWJsZShTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5mb3JtYXRFbnRyaWVzKG1hdGVyaWFsLmVudHJpZXMpKTtcbiAgICB9XG4gICAgcmV0dXJuIHJlcG9ydDtcbiAgfVxuXG4gIHN0YXRpYyBpbnN0YWxsQ29uc29sZUhlbHBlcnMoZW5naW5lOiBFbmdpbmUsIHRhcmdldDogYW55ID0gdHlwZW9mIHdpbmRvdyAhPT0gJ3VuZGVmaW5lZCcgPyB3aW5kb3cgOiB1bmRlZmluZWQpOiB2b2lkIHtcbiAgICBpZiAodGFyZ2V0ID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGFyZ2V0LlJuU2hhZGVyUGFyYW1ldGVycyA9IHtcbiAgICAgIHJlcG9ydEFsbDogKCkgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIucmVwb3J0QWxsKGVuZ2luZSksXG4gICAgICByZXBvcnRNYXRlcmlhbDogKG1hdGVyaWFsOiBNYXRlcmlhbCwgcHJpbWl0aXZlPzogUHJpbWl0aXZlKSA9PlxuICAgICAgICBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRNYXRlcmlhbChlbmdpbmUsIG1hdGVyaWFsLCBwcmltaXRpdmUpLFxuICAgICAgcmVwb3J0RW50aXR5OiAoZW50aXR5OiBJRW50aXR5KSA9PiBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRFbnRpdHkoZW5naW5lLCBlbnRpdHkpLFxuICAgICAgZ2xvYmFsczogKHNoYWRlclByb2dyYW1VaWQ/OiBDR0FQSVJlc291cmNlSGFuZGxlKSA9PlxuICAgICAgICBTaGFkZXJQYXJhbWV0ZXJEZWJ1Z2dlci5yZXBvcnRHbG9iYWxzKGVuZ2luZSwgc2hhZGVyUHJvZ3JhbVVpZCksXG4gICAgICBkZWNvZGU6ICh2ZWM0SW5kZXg6IG51bWJlcikgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZGVjb2RlKGVuZ2luZSwgdmVjNEluZGV4KSxcbiAgICAgIGR1bXBBbGw6ICgpID0+IFNoYWRlclBhcmFtZXRlckRlYnVnZ2VyLmR1bXBBbGwoZW5naW5lKSxcbiAgICAgIGR1bXBQcmltaXRpdmU6IChwcmltaXRpdmU6IFByaW1pdGl2ZSkgPT4gU2hhZGVyUGFyYW1ldGVyRGVidWdnZXIuZHVtcFByaW1pdGl2ZShlbmdpbmUsIHByaW1pdGl2ZSksXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0U2hhZGVyUHJvZ3JhbVVpZChtYXRlcmlhbDogTWF0ZXJpYWwsIHByaW1pdGl2ZT86IFByaW1pdGl2ZSk6IENHQVBJUmVzb3VyY2VIYW5kbGUge1xuICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIG1hdGVyaWFsLmdldFNoYWRlclByb2dyYW1VaWQocHJpbWl0aXZlKTtcbiAgICB9XG4gICAgZm9yIChjb25zdCBiZWxvbmdQcmltaXRpdmUgb2YgbWF0ZXJpYWwuZ2V0QmVsb25nUHJpbWl0aXZlcygpLnZhbHVlcygpKSB7XG4gICAgICByZXR1cm4gbWF0ZXJpYWwuZ2V0U2hhZGVyUHJvZ3JhbVVpZChiZWxvbmdQcmltaXRpdmUpO1xuICAgIH1cbiAgICByZXR1cm4gLTE7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2lzUHJvZ3JhbU1hdGVyaWFsTWlzbWF0Y2goXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgc2hhZGVyUHJvZ3JhbVVpZDogQ0dBUElSZXNvdXJjZUhhbmRsZSxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWxcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgcHJvZ3JhbSA9IGVuZ2luZS53ZWJnbFJlc291cmNlUmVwb3NpdG9yeS5nZXRXZWJHTFJlc291cmNlKHNoYWRlclByb2dyYW1VaWQpIGFzIFJuV2ViR0xQcm9ncmFtIHwgbnVsbDtcbiAgICBpZiAocHJvZ3JhbSA9PSBudWxsIHx8IHByb2dyYW0uX21hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgcmV0dXJuIHByb2dyYW0uX21hdGVyaWFsLmRlcmVmKCkgIT09IG1hdGVyaWFsO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxpQkFBaUI7QUFFMUIsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxxQkFBcUI7QUFPOUI7QUFBQSxFQUVFO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQWdCUCxJQUFNLHFCQUFxQjtBQUMzQixJQUFNLDhCQUE4QjtBQUVwQyxTQUFTLFdBQVcsUUFBd0M7QUFDMUQsTUFBSSxjQUFjLGdCQUFnQixPQUFPLGFBQWEsR0FBRztBQUN2RCxXQUFPO0FBQUEsRUFDVDtBQUNBLE1BQUksY0FBYyxnQkFBZ0IsT0FBTyxhQUFhLEdBQUc7QUFDdkQsV0FBTztBQUFBLEVBQ1Q7QUFDQSxTQUFPO0FBQ1Q7QUFFQSxTQUFTLGVBQWUsUUFBZ0IsU0FBeUM7QUE5Q2pGO0FBK0NFLE1BQUksWUFBWSxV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
