// src/foundation/materials/schema/defineMaterialType.ts
import { ComponentType } from "../../definitions/ComponentType.js";
import { CompositionType } from "../../definitions/CompositionType.js";
import { RenderBackend } from "../../definitions/RenderBackend.js";
import { TextureParameter } from "../../definitions/TextureParameter.js";
import { createMaterial } from "../../helpers/materials/createMaterial.js";
import { Scalar_ } from "../../math/Scalar.js";
import { Err, Ok } from "../../misc/Result.js";
import { AbstractTexture } from "../../textures/AbstractTexture.js";
import { getSharedSampler, Sampler } from "../../textures/Sampler.js";
import { CustomMaterialContent } from "../contents/CustomMaterialContent.js";
import {
  _srgbFormatFlagName
} from "../core/Material.js";
import {
  isTextureParamKind,
  param
} from "./MaterialParams.js";
import { createShaderSemanticsInfo, isParamDeclaredFor } from "./MaterialSemantics.js";
import { isReservedParamName } from "./ReservedParamNames.js";
function getBackend(engine) {
  return engine.renderBackend === RenderBackend.WebGPU ? "webgpu" : "webgl";
}
function getWhenList(def) {
  if (def.when == null) {
    return void 0;
  }
  return typeof def.when === "string" ? [def.when] : def.when;
}
function validateSchema(schema) {
  var _a;
  for (const [name, def] of Object.entries(schema.params)) {
    const getterName = name.replace(".", "_");
    if (!isTextureParamKind(def.kind) && isReservedParamName(getterName)) {
      throw new Error(
        `Material type '${schema.name}': the parameter '${name}' needs another name, because Rhodonite's shaders already define its getter 'get_${getterName}'.`
      );
    }
    const when = getWhenList(def);
    if (when != null && when.length === 0) {
      throw new Error(
        `Material type '${schema.name}': parameter '${name}' has an empty 'when' list; omit 'when' for a parameter that always exists.`
      );
    }
    for (const feature of when != null ? when : []) {
      if (schema.features[feature] == null) {
        throw new Error(
          `Material type '${schema.name}': parameter '${name}' refers to an unknown feature '${feature}'.`
        );
      }
    }
  }
  const featureNames = Object.keys(schema.features);
  for (const [index, [name, def]] of Object.entries(schema.features).entries()) {
    if (def.requires != null && !featureNames.slice(0, index).includes(def.requires)) {
      throw new Error(
        `Material type '${schema.name}': feature '${name}' requires '${def.requires}', which must be a feature declared before it.`
      );
    }
  }
  for (const [flag, feature] of Object.entries((_a = schema.flags) != null ? _a : {})) {
    if (typeof feature === "string" && schema.features[feature] == null) {
      throw new Error(`Material type '${schema.name}': flag '${flag}' refers to an unknown feature '${feature}'.`);
    }
  }
}
function getVariable(material, name) {
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    return void 0;
  }
  if (info.soloDatum) {
    return material._getSoloDatumVariable(name);
  }
  return material._allFieldVariables.get(name);
}
function checkHandle(material, handle) {
  var _a, _b;
  if (material._materialType !== handle._type) {
    throw new Error(
      `The parameter '${handle.name}' of the material type '${handle._type.name}' was used with a material of another type (${(_b = (_a = material._materialType) == null ? void 0 : _a.name) != null ? _b : material.materialTypeName}).`
    );
  }
}
function missingParamError(material, name) {
  return new Error(
    `The material '${material.materialTypeName}' has no parameter '${name}': the feature that declares it is disabled or the backend does not use it.`
  );
}
var MAX_EXACT_FLOAT32_INTEGER = 2 ** 24;
function isArrayLikeOfLength(value) {
  if (value == null || typeof value !== "object" || value instanceof DataView) {
    return false;
  }
  const length = value.length;
  return typeof length === "number" && Number.isInteger(length) && length >= 0;
}
function getSourceArray(value) {
  const source = isArrayLikeOfLength(value) ? value : value == null ? void 0 : value._v;
  if (!isArrayLikeOfLength(source)) {
    throw new TypeError(
      "A vector, matrix or array parameter needs an array, a typed array or a Rhodonite math object."
    );
  }
  return source;
}
function checkNumber(kind, element) {
  if (typeof element !== "number") {
    throw new TypeError(`A ${kind} parameter needs numbers.`);
  }
  if (kind === "i32" || kind === "u32") {
    const min = kind === "u32" ? 0 : -MAX_EXACT_FLOAT32_INTEGER;
    if (!Number.isInteger(element) || element < min || element > MAX_EXACT_FLOAT32_INTEGER) {
      throw new TypeError(
        `A ${kind} parameter needs an integer in [${min}, ${MAX_EXACT_FLOAT32_INTEGER}] (it is stored as a float), but ${element} was given.`
      );
    }
  }
  return element;
}
function writeValue(target, kind, value) {
  return storeElements(target, checkValue(target, kind, value));
}
function checkValue(target, kind, value) {
  let elements;
  if (kind === "bool") {
    if (typeof value !== "boolean") {
      throw new TypeError("A bool parameter needs a boolean.");
    }
    elements = [value ? 1 : 0];
  } else if (kind === "f32" || kind === "i32" || kind === "u32") {
    elements = [checkNumber(kind, value)];
  } else {
    const source = getSourceArray(value);
    const isArrayKind = kind === "f32[]" || kind === "i32[]" || kind === "mat4[]";
    if (!isArrayKind && source.length < target.length) {
      throw new TypeError(`A ${kind} parameter needs ${target.length} numbers, but ${source.length} were given.`);
    }
    const length = Math.min(source.length, target.length);
    const checked = new Array(length);
    for (let i = 0; i < length; i++) {
      checked[i] = checkNumber(kind, source[i]);
    }
    elements = checked;
  }
  return elements;
}
function storeElements(target, elements) {
  let changed = false;
  for (let i = 0; i < elements.length; i++) {
    const before = target[i];
    target[i] = elements[i];
    if (!Object.is(target[i], before)) {
      changed = true;
    }
  }
  return changed;
}
function setParam(material, handle, value) {
  checkHandle(material, handle);
  if (handle.textureInfo) {
    setTextureInfo(material, handle._type._getTextureInfo(handle.name), value);
    return;
  }
  if (isTextureParamKind(handle.kind)) {
    setTextureParam(material, handle.name, value);
    return;
  }
  const variable = getVariable(material, handle.name);
  if (variable == null) {
    throw missingParamError(material, handle.name);
  }
  if (writeValue(variable.value._v, handle.kind, value)) {
    material._notifyParameterValueChanged();
  }
}
function checkTextureBinding(material, name, texture, sampler) {
  if (!(texture instanceof AbstractTexture)) {
    throw new TypeError(`The texture parameter '${name}' needs a texture or { texture, sampler? }.`);
  }
  if (sampler != null && !(sampler instanceof Sampler)) {
    throw new TypeError(`The sampler of the texture parameter '${name}' must be a Sampler.`);
  }
  if (sampler == null) {
    return [
      texture,
      getSharedSampler(material._getEngine(), {
        magFilter: TextureParameter.Linear,
        minFilter: TextureParameter.Linear,
        wrapS: TextureParameter.Repeat,
        wrapT: TextureParameter.Repeat
      })
    ];
  }
  return [texture, sampler];
}
function setTextureParam(material, name, binding) {
  if (!material._allFieldVariables.has(name)) {
    throw missingParamError(material, name);
  }
  const [texture, sampler] = binding instanceof AbstractTexture ? checkTextureBinding(material, name, binding, void 0) : checkTextureBinding(
    material,
    name,
    binding == null ? void 0 : binding.texture,
    binding == null ? void 0 : binding.sampler
  );
  material._setTextureBinding(name, texture, sampler);
}
var TEXTURE_INFO_FIELDS_LIST = ["texture", "sampler", "texCoord", "offset", "scale", "rotation"];
var TEXTURE_INFO_FIELDS = new Set(TEXTURE_INFO_FIELDS_LIST);
var TEXTURE_INFO_MEMBERS = [
  ["texCoord", "i32"],
  ["offset", "vec2"],
  ["scale", "vec2"],
  ["rotation", "f32"]
];
function setTextureInfo(material, names, value) {
  if (!material._allFieldVariables.has(names.texture)) {
    throw missingParamError(material, names.texture);
  }
  if (value instanceof AbstractTexture) {
    setTextureParam(material, names.texture, value);
    return;
  }
  if (value == null || typeof value !== "object") {
    throw new TypeError(
      `The texture parameter '${names.texture}' needs a texture or { texture?, sampler?, texCoord?, offset?, scale?, rotation? }.`
    );
  }
  for (const key of Object.keys(value)) {
    if (!TEXTURE_INFO_FIELDS.has(key)) {
      throw new TypeError(
        `The texture parameter '${names.texture}' has no field '${key}' (texture, sampler, texCoord, offset, scale, rotation).`
      );
    }
  }
  const patch = value;
  if (TEXTURE_INFO_FIELDS_LIST.every((field) => patch[field] === void 0)) {
    throw new TypeError(
      `The texture parameter '${names.texture}' was given no field to change; a TextureInfoView has no own properties, so copy its fields instead of spreading it.`
    );
  }
  let binding;
  if (patch.texture !== void 0) {
    binding = checkTextureBinding(material, names.texture, patch.texture, patch.sampler);
  } else if (patch.sampler !== void 0) {
    const current = material._allFieldVariables.get(names.texture).value[1];
    binding = checkTextureBinding(material, names.texture, current, patch.sampler);
  }
  const writes = [];
  for (const [field, kind] of TEXTURE_INFO_MEMBERS) {
    const fieldValue = patch[field];
    if (fieldValue === void 0) {
      continue;
    }
    const variable = getVariable(material, names[field]);
    if (variable == null) {
      throw missingParamError(material, names[field]);
    }
    const target = variable.value._v;
    writes.push([target, checkValue(target, kind, fieldValue)]);
  }
  if (binding != null) {
    material._setTextureBinding(names.texture, binding[0], binding[1]);
  }
  let changed = false;
  for (const [target, elements] of writes) {
    changed = storeElements(target, elements) || changed;
  }
  if (changed) {
    material._notifyParameterValueChanged();
  }
}
var TextureInfoViewImpl = class {
  constructor(material, names) {
    Object.defineProperty(this, "_material", { value: material });
    Object.defineProperty(this, "_names", { value: names });
    Object.freeze(this);
  }
  get texture() {
    var _a;
    return (_a = getVariable(this._material, this._names.texture)) == null ? void 0 : _a.value[1];
  }
  get sampler() {
    var _a;
    return (_a = getVariable(this._material, this._names.texture)) == null ? void 0 : _a.value[2];
  }
  get texCoord() {
    return readParam(this._material, this._names.texCoord, "i32");
  }
  set texCoord(value) {
    setTextureInfo(this._material, this._names, { texCoord: value });
  }
  get offset() {
    return readParam(this._material, this._names.offset, "vec2");
  }
  set offset(value) {
    setTextureInfo(this._material, this._names, { offset: value });
  }
  get scale() {
    return readParam(this._material, this._names.scale, "vec2");
  }
  set scale(value) {
    setTextureInfo(this._material, this._names, { scale: value });
  }
  get rotation() {
    return readParam(this._material, this._names.rotation, "f32");
  }
  set rotation(value) {
    setTextureInfo(this._material, this._names, { rotation: value });
  }
};
function readTextureInfo(material, names) {
  if (!material._allFieldVariables.has(names.texture)) {
    return void 0;
  }
  return new TextureInfoViewImpl(material, names);
}
function getParam(material, handle) {
  checkHandle(material, handle);
  if (handle.textureInfo) {
    return readTextureInfo(material, handle._type._getTextureInfo(handle.name));
  }
  return readParam(material, handle.name, handle.kind);
}
function readParam(material, name, kind) {
  const variable = getVariable(material, name);
  if (variable == null) {
    return void 0;
  }
  if (isTextureParamKind(kind)) {
    return { texture: variable.value[1], sampler: variable.value[2] };
  }
  switch (kind) {
    case "f32":
    case "i32":
    case "u32":
      return variable.value._v[0];
    case "bool":
      return variable.value._v[0] !== 0;
    case "f32[]":
    case "i32[]":
    case "mat4[]":
      return variable.value._v;
    default:
      return variable.value;
  }
}
function setParamByName(material, name, value) {
  const fail = (kind, message) => new Err({ message, error: { kind, name } });
  const type = material._materialType;
  const def = type != null && Object.hasOwn(type.schema.params, name) ? type.schema.params[name] : void 0;
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    if (def != null) {
      return fail("Absent", missingParamError(material, name).message);
    }
    return fail(
      "UnknownParam",
      type != null ? `The material type '${type.name}' has no parameter '${name}'.` : `The material '${material.materialTypeName}' has no parameter '${name}'.`
    );
  }
  try {
    const textureInfo = type == null ? void 0 : type._getTextureInfo(name);
    if (textureInfo != null) {
      setTextureInfo(material, textureInfo, value);
    } else if (CompositionType.isTexture(info.compositionType)) {
      setTextureParam(material, name, value);
    } else if (def == null) {
      material._setParameterValue(name, value);
    } else {
      const variable = getVariable(material, name);
      if (writeValue(variable.value._v, def.kind, toTypedValue(def.kind, value))) {
        material._notifyParameterValueChanged();
      }
    }
  } catch (error) {
    if (error instanceof TypeError) {
      return fail("TypeMismatch", error.message);
    }
    throw error;
  }
  return new Ok(void 0);
}
function getParamByName(material, name) {
  const info = material._allFieldsInfo.get(name);
  if (info == null) {
    return void 0;
  }
  const type = material._materialType;
  const textureInfo = type == null ? void 0 : type._getTextureInfo(name);
  if (textureInfo != null) {
    return readTextureInfo(material, textureInfo);
  }
  if (type != null && Object.hasOwn(type.schema.params, name)) {
    return readParam(material, name, type.schema.params[name].kind);
  }
  const variable = getVariable(material, name);
  if (variable == null) {
    return void 0;
  }
  if (CompositionType.isTexture(info.compositionType)) {
    return { texture: variable.value[1], sampler: variable.value[2] };
  }
  if (info.compositionType === CompositionType.Scalar) {
    const value = variable.value._v[0];
    return info.componentType === ComponentType.Bool ? value !== 0 : value;
  }
  return variable.value;
}
function bindAnimatedValue(material, name, value) {
  if (!material._isAnimatedValue(value)) {
    return new Err({
      message: `The value bound to '${name}' is not one of the built-in animated values (AnimatedScalar, AnimatedVector2, ...).`,
      error: { kind: "TypeMismatch", name }
    });
  }
  if (material._bindAnimatedValue(name, value)) {
    return new Ok(void 0);
  }
  const type = material._materialType;
  const isDeclared = type != null && Object.hasOwn(type.schema.params, name);
  return new Err({
    message: isDeclared ? missingParamError(material, name).message : `The material '${material.materialTypeName}' has no parameter '${name}'.`,
    error: { kind: isDeclared ? "Absent" : "UnknownParam", name }
  });
}
function toTypedValue(kind, value) {
  if (kind !== "bool" && kind !== "f32" && kind !== "i32" && kind !== "u32") {
    return value;
  }
  const scalar = value instanceof Scalar_ ? value._v[0] : value;
  if (kind === "bool") {
    return typeof scalar === "number" ? scalar !== 0 : scalar;
  }
  return typeof scalar === "boolean" ? scalar ? 1 : 0 : scalar;
}
function createParamsClass(handles) {
  class MaterialParams {
    constructor(material) {
      Object.defineProperty(this, "_material", { value: material });
      Object.preventExtensions(this);
    }
  }
  for (const handle of handles) {
    const textureInfo = handle.textureInfo ? handle._type._getTextureInfo(handle.name) : void 0;
    Object.defineProperty(MaterialParams.prototype, handle.name, {
      enumerable: true,
      get() {
        if (textureInfo != null) {
          return readTextureInfo(this._material, textureInfo);
        }
        return readParam(this._material, handle.name, handle.kind);
      },
      set(value) {
        setParam(this._material, handle, value);
      }
    });
  }
  return MaterialParams;
}
var FIRST_TEXTURE_SLOT = 1;
var LAST_TEXTURE_SLOT = 31;
var reportedTextureLimitVariants = /* @__PURE__ */ new WeakMap();
function checkTextureLimit(engine, typeName, enabled, texturesByStage) {
  const repository = engine.cgApiResourceRepository;
  if (repository == null) {
    return false;
  }
  const limits = repository.getMaxMaterialTexturesPerShaderStage();
  if (limits == null) {
    return false;
  }
  const stages = ["vertex", "pixel"].filter((stage) => texturesByStage[stage].length > limits[stage]);
  if (stages.length === 0) {
    return false;
  }
  const features = Object.keys(enabled).filter((feature) => enabled[feature]);
  const key = `${typeName}:${features.join(",")}`;
  let reported = reportedTextureLimitVariants.get(engine);
  if (reported == null) {
    reported = /* @__PURE__ */ new Set();
    reportedTextureLimitVariants.set(engine, reported);
  }
  if (reported.has(key)) {
    return true;
  }
  reported.add(key);
  for (const stage of stages) {
    const textures = texturesByStage[stage];
    engine.logger.error(
      `Material type '${typeName}': the enabled features (${features.join(", ") || "none"}) read ${textures.length} textures in the ${stage} stage, but this device allows ${limits[stage]} for a material. The material will not be drawn; enable fewer features. Textures: ${textures.join(", ")}.`
    );
  }
  return true;
}
var TEXCOORD_RANGE = { min: 0, max: 7, step: 1 };
var TRANSFORM_SCALE_RANGE = { min: 0, max: 10, step: 1e-3 };
var TRANSFORM_OFFSET_RANGE = { min: -10, max: 10, step: 1e-3 };
var TRANSFORM_ROTATION_RANGE = { min: -6.2832, max: 6.2832, step: 1e-3 };
var generatedParamDefs = /* @__PURE__ */ new WeakSet();
function expandTextureInfos(schema) {
  const textureInfos = /* @__PURE__ */ new Map();
  for (const [name, def] of Object.entries(schema.params)) {
    if (def.textureInfo == null) {
      continue;
    }
    if (!isTextureParamKind(def.kind) || def.owner === "engine" || !name.endsWith("Texture") || name === "Texture") {
      throw new Error(
        `Material type '${schema.name}': 'textureInfo' needs a texture parameter that the material owns and whose name ends with 'Texture' ('${name}').`
      );
    }
    const textureInfo = def.textureInfo;
    if (textureInfo !== true && textureInfo.when !== "always") {
      const memberWhen = typeof textureInfo.when === "string" ? [textureInfo.when] : textureInfo.when;
      const textureWhen = getWhenList(def);
      if (textureWhen == null || textureWhen.some((feature) => !memberWhen.includes(feature))) {
        throw new Error(
          `Material type '${schema.name}': the 'textureInfo' features of '${name}' must include the texture's features ('${(textureWhen != null ? textureWhen : ["always"]).join("', '")}'), so that its parameters exist whenever the texture does.`
        );
      }
    }
    textureInfos.set(name, {
      texture: name,
      texCoord: `${name.slice(0, -"Texture".length)}TexcoordIndex`,
      scale: `${name}TransformScale`,
      offset: `${name}TransformOffset`,
      rotation: `${name}TransformRotation`
    });
  }
  const memberNames = /* @__PURE__ */ new Set();
  for (const names of textureInfos.values()) {
    memberNames.add(names.texCoord).add(names.scale).add(names.offset).add(names.rotation);
  }
  if (textureInfos.size === 0) {
    return { schema, textureInfos, memberNames };
  }
  const isRegenerated = (name, def) => generatedParamDefs.has(def) && memberNames.has(name);
  const params = {};
  const add = (name, def, isAdded) => {
    const isConflict = Object.hasOwn(params, name) || isAdded && Object.hasOwn(schema.params, name) && !isRegenerated(name, schema.params[name]);
    if (isConflict) {
      throw new Error(`Material type '${schema.name}': the parameter '${name}' is declared twice.`);
    }
    if (isAdded) {
      generatedParamDefs.add(def);
    }
    params[name] = def;
  };
  for (const [name, def] of Object.entries(schema.params)) {
    if (isRegenerated(name, def)) {
      continue;
    }
    add(name, def, false);
    const names = textureInfos.get(name);
    if (names == null) {
      continue;
    }
    const textureInfo = def.textureInfo;
    const when = textureInfo === true ? def.when : textureInfo.when === "always" ? void 0 : textureInfo.when;
    const gltf = def.gltf == null ? void 0 : typeof def.gltf === "string" ? { pointer: def.gltf } : def.gltf;
    const gltfFlags = {
      ...(gltf == null ? void 0 : gltf.import) != null ? { import: gltf.import } : {},
      ...(gltf == null ? void 0 : gltf.export) != null ? { export: gltf.export } : {}
    };
    const bind = (path, gltfDefault) => {
      if (gltf == null) {
        return {};
      }
      const pointer = `${gltf.pointer}${path}`;
      if (gltfDefault == null && Object.keys(gltfFlags).length === 0) {
        return { gltf: pointer };
      }
      return { gltf: { pointer, ...gltfDefault != null ? { default: gltfDefault } : {}, ...gltfFlags } };
    };
    const common = {
      ...when != null ? { when } : {},
      ...def.stage != null ? { stage: def.stage } : {},
      ...def.backends != null ? { backends: def.backends } : {}
    };
    const transform = "/extensions/KHR_texture_transform";
    add(
      names.texCoord,
      param.i32(0, { ...TEXCOORD_RANGE, webgpu: { kind: "u32" }, ...common, ...bind("/texCoord") }),
      true
    );
    add(
      names.scale,
      param.vec2([1, 1], { ...TRANSFORM_SCALE_RANGE, ...common, ...bind(`${transform}/scale`, [1, 1]) }),
      true
    );
    add(
      names.offset,
      param.vec2([0, 0], { ...TRANSFORM_OFFSET_RANGE, ...common, ...bind(`${transform}/offset`, [0, 0]) }),
      true
    );
    add(
      names.rotation,
      param.f32(0, { ...TRANSFORM_ROTATION_RANGE, ...common, ...bind(`${transform}/rotation`, 0) }),
      true
    );
  }
  return { schema: { ...schema, params }, textureInfos, memberNames };
}
function defineMaterialType(declaration) {
  const { schema, textureInfos, memberNames } = expandTextureInfos(declaration);
  validateSchema(schema);
  const paramEntries = Object.entries(schema.params);
  const handles = [];
  const p = /* @__PURE__ */ Object.create(null);
  let ParamsClass;
  const runtime = {
    name: schema.name,
    schema,
    _createParams(material) {
      ParamsClass != null ? ParamsClass : ParamsClass = createParamsClass(handles);
      return new ParamsClass(material);
    },
    _getHandle(name) {
      return p[name];
    },
    _getTextureInfo(name) {
      return textureInfos.get(name);
    }
  };
  paramEntries.forEach(([name, def], index) => {
    if (def.owner === "engine" || memberNames.has(name)) {
      return;
    }
    const handle = Object.freeze({
      name,
      kind: def.kind,
      index,
      _type: runtime,
      ...textureInfos.has(name) ? { textureInfo: true } : {}
    });
    handles.push(handle);
    p[name] = handle;
  });
  const resolveFeatures = (engine, options = {}) => {
    var _a;
    const enabled = /* @__PURE__ */ Object.create(null);
    for (const [name, def] of Object.entries(schema.features)) {
      let on = (_a = Object.hasOwn(options, name) ? options[name] : void 0) != null ? _a : def.default;
      if (on && def.available != null && !def.available(engine)) {
        on = false;
      }
      if (on && def.requires != null && !enabled[def.requires]) {
        on = false;
      }
      enabled[name] = on;
    }
    return enabled;
  };
  const create = (engine, options = {}) => {
    var _a, _b, _c, _d, _e, _f, _g;
    const enabled = resolveFeatures(engine, options.features);
    const backend = getBackend(engine);
    const definitions = [...(_a = schema.defines) != null ? _a : []];
    for (const [name, def] of Object.entries(schema.features)) {
      if (!enabled[name]) {
        continue;
      }
      (_b = def.onEnable) == null ? void 0 : _b.call(def, engine);
      if (def.define != null) {
        definitions.push(...typeof def.define === "string" ? [def.define] : def.define);
      }
    }
    const infos = [];
    const texturesByStage = { vertex: [], pixel: [] };
    let nextTextureSlot = FIRST_TEXTURE_SLOT;
    for (const [name, def] of paramEntries) {
      const when = getWhenList(def);
      if (when != null && !when.some((feature) => enabled[feature])) {
        continue;
      }
      let textureSlot = -1;
      if (isTextureParamKind(def.kind)) {
        if (nextTextureSlot > LAST_TEXTURE_SLOT) {
          throw new Error(
            `Material type '${schema.name}': the enabled features declare more than ${LAST_TEXTURE_SLOT} textures (at '${name}').`
          );
        }
        textureSlot = nextTextureSlot++;
      }
      if (!isParamDeclaredFor(def, backend)) {
        continue;
      }
      if (textureSlot >= 0) {
        const stage = backend === "webgpu" ? "pixel" : (_c = def.stage) != null ? _c : "pixel";
        if (stage !== "pixel") {
          texturesByStage.vertex.push(name);
        }
        if (stage !== "vertex") {
          texturesByStage.pixel.push(name);
        }
      }
      const info = createShaderSemanticsInfo(engine, name, def, backend, textureSlot);
      infos.push(info);
      if (info.colorSpace === "srgb") {
        const flagName = _srgbFormatFlagName(name);
        if (Object.hasOwn(schema.params, flagName)) {
          throw new Error(`Material type '${schema.name}': the parameter '${flagName}' is reserved for '${name}'.`);
        }
        infos.push(
          createShaderSemanticsInfo(
            engine,
            flagName,
            param.f32(0, {
              min: 0,
              max: 1,
              step: 1,
              hidden: true,
              uniform: true,
              ...def.stage != null ? { stage: def.stage } : {}
            }),
            backend
          )
        );
      }
    }
    const isOverTextureLimit = checkTextureLimit(engine, schema.name, enabled, texturesByStage);
    const flags = (_d = schema.flags) != null ? _d : {};
    const isFeatureFlagOn = (feature) => feature === true || feature != null && enabled[feature] === true;
    const shaders = schema.shaders();
    const ContentClass = (_e = schema.content) != null ? _e : CustomMaterialContent;
    const materialContent = new ContentClass(engine, {
      name: `${schema.name}_${(_f = options.additionalName) != null ? _f : ""}_`,
      isLighting: isFeatureFlagOn(flags.lighting),
      isSkinning: isFeatureFlagOn(flags.skinning),
      isMorphing: isFeatureFlagOn(flags.morphing),
      vertexShader: shaders.webgl.vertex,
      pixelShader: shaders.webgl.pixel,
      vertexShaderWebGpu: shaders.webgpu.vertex,
      pixelShaderWebGpu: shaders.webgpu.pixel,
      additionalShaderSemanticInfo: infos,
      definitions
    });
    const material = createMaterial(
      engine,
      materialContent,
      (_g = options.maxInstancesNumber) != null ? _g : engine.config.materialCountPerBufferView
    );
    for (const definition of definitions) {
      material.addShaderDefine(definition);
    }
    material._materialType = runtime;
    material._isOverTextureLimit = isOverTextureLimit;
    return material;
  };
  return {
    name: schema.name,
    schema,
    p: Object.freeze(p),
    create,
    resolveFeatures
  };
}
export {
  bindAnimatedValue,
  defineMaterialType,
  getParam,
  getParamByName,
  setParam,
  setParamByName
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL3NjaGVtYS9kZWZpbmVNYXRlcmlhbFR5cGUudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgU2hhZGVyaXR5T2JqZWN0IH0gZnJvbSAnc2hhZGVyaXR5JztcbmltcG9ydCB0eXBlIHsgQ291bnQgfSBmcm9tICcuLi8uLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBDb21wb25lbnRUeXBlIH0gZnJvbSAnLi4vLi4vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi8uLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1JlbmRlckJhY2tlbmQnO1xuaW1wb3J0IHsgVGV4dHVyZVBhcmFtZXRlciB9IGZyb20gJy4uLy4uL2RlZmluaXRpb25zL1RleHR1cmVQYXJhbWV0ZXInO1xuaW1wb3J0IHsgY3JlYXRlTWF0ZXJpYWwgfSBmcm9tICcuLi8uLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IElBbmltYXRlZFZhbHVlIH0gZnJvbSAnLi4vLi4vbWF0aC9JQW5pbWF0ZWRWYWx1ZSc7XG5pbXBvcnQgdHlwZSB7IElNYXRyaXg0NCB9IGZyb20gJy4uLy4uL21hdGgvSU1hdHJpeCc7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IyLCBJVmVjdG9yMywgSVZlY3RvcjQgfSBmcm9tICcuLi8uLi9tYXRoL0lWZWN0b3InO1xuaW1wb3J0IHsgU2NhbGFyXyB9IGZyb20gJy4uLy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IEVyciwgT2ssIHR5cGUgUmVzdWx0IH0gZnJvbSAnLi4vLi4vbWlzYy9SZXN1bHQnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi8uLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB7IEFic3RyYWN0VGV4dHVyZSB9IGZyb20gJy4uLy4uL3RleHR1cmVzL0Fic3RyYWN0VGV4dHVyZSc7XG5pbXBvcnQgeyBnZXRTaGFyZWRTYW1wbGVyLCBTYW1wbGVyIH0gZnJvbSAnLi4vLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgeyBDdXN0b21NYXRlcmlhbENvbnRlbnQsIHR5cGUgQ3VzdG9tTWF0ZXJpYWxDb250ZW50SW5pdCB9IGZyb20gJy4uL2NvbnRlbnRzL0N1c3RvbU1hdGVyaWFsQ29udGVudCc7XG5pbXBvcnQge1xuICBfc3JnYkZvcm1hdEZsYWdOYW1lLFxuICB0eXBlIE1hdGVyaWFsLFxuICB0eXBlIE1hdGVyaWFsVHlwZVJ1bnRpbWUsXG4gIHR5cGUgVGV4dHVyZUluZm9QYXJhbU5hbWVzLFxufSBmcm9tICcuLi9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyVmFyaWFibGUgfSBmcm9tICcuLi9jb3JlL01hdGVyaWFsVHlwZXMnO1xuaW1wb3J0IHtcbiAgdHlwZSBHbHRmUGFyYW1CaW5kaW5nLFxuICBpc1RleHR1cmVQYXJhbUtpbmQsXG4gIHR5cGUgUGFyYW1CYWNrZW5kLFxuICB0eXBlIFBhcmFtRGVmLFxuICB0eXBlIFBhcmFtSGFuZGxlLFxuICB0eXBlIFBhcmFtS2luZCxcbiAgdHlwZSBQYXJhbVZhbHVlT2YsXG4gIHBhcmFtLFxuICB0eXBlIFRleHR1cmVCaW5kaW5nLFxuICB0eXBlIFRleHR1cmVJbmZvUGFyYW1IYW5kbGUsXG4gIHR5cGUgVGV4dHVyZUluZm9WYWx1ZSxcbiAgdHlwZSBUZXh0dXJlSW5mb1ZpZXcsXG4gIHR5cGUgVGV4dHVyZVBhcmFtRGVmLFxuICB0eXBlIFRleHR1cmVQYXJhbUtpbmQsXG59IGZyb20gJy4vTWF0ZXJpYWxQYXJhbXMnO1xuaW1wb3J0IHsgY3JlYXRlU2hhZGVyU2VtYW50aWNzSW5mbywgaXNQYXJhbURlY2xhcmVkRm9yIH0gZnJvbSAnLi9NYXRlcmlhbFNlbWFudGljcyc7XG5pbXBvcnQgeyBpc1Jlc2VydmVkUGFyYW1OYW1lIH0gZnJvbSAnLi9SZXNlcnZlZFBhcmFtTmFtZXMnO1xuXG4vKipcbiAqIE1hdGVyaWFsIHR5cGUgc2NoZW1hczogYSBtYXRlcmlhbCB0eXBlIGlzIGRlY2xhcmVkIG9uY2UgaW4gVHlwZVNjcmlwdCwgYW5kIGl0cyB0eXBlZCBBUEkgKGhhbmRsZXMsIHRoZVxuICogYG1hdGVyaWFsLnBhcmFtc2Agb2JqZWN0LCB0aGUgcGVyLXZhcmlhbnQgdHlwZXMpIGFuZCBpdHMgc2hhZGVyIGRhdGEgKHRoZSBgU2hhZGVyU2VtYW50aWNzSW5mb2AgcmVjb3JkcyBmcm9tIHdoaWNoXG4gKiB0aGUgc2hhZGVyIGRlY2xhcmF0aW9ucyBhbmQgdGhlIG1lbW9yeSBsYXlvdXQgYXJlIGdlbmVyYXRlZCkgYXJlIGRlcml2ZWQgZnJvbSB0aGF0IGRlY2xhcmF0aW9uLlxuICpcbiAqIGBgYHRzXG4gKiBjb25zdCBVbmxpdCA9IGRlZmluZU1hdGVyaWFsVHlwZSh7XG4gKiAgIG5hbWU6ICdVbmxpdCcsXG4gKiAgIHNoYWRlcnM6ICgpID0+ICh7IHdlYmdsOiB7IHZlcnRleCwgcGl4ZWwgfSwgd2ViZ3B1OiB7IHZlcnRleCwgcGl4ZWwgfSB9KSxcbiAqICAgZmVhdHVyZXM6IHsgdmVydGV4Q29sb3I6IHsgZGVmaW5lOiAnUk5fVVNFX1ZFUlRFWF9DT0xPUicsIGRlZmF1bHQ6IGZhbHNlIH0gfSxcbiAqICAgcGFyYW1zOiB7XG4gKiAgICAgYmFzZUNvbG9yRmFjdG9yOiBwYXJhbS52ZWM0KFsxLCAxLCAxLCAxXSksXG4gKiAgICAgdmVydGV4Q29sb3JTdHJlbmd0aDogcGFyYW0uZjMyKDEsIHsgd2hlbjogJ3ZlcnRleENvbG9yJyB9KSxcbiAqICAgfSxcbiAqIH0pO1xuICpcbiAqIGNvbnN0IG1hdGVyaWFsID0gVW5saXQuY3JlYXRlKGVuZ2luZSwgeyBmZWF0dXJlczogeyB2ZXJ0ZXhDb2xvcjogdHJ1ZSB9IH0pO1xuICogbWF0ZXJpYWwucGFyYW1zLmJhc2VDb2xvckZhY3RvciA9IFsxLCAwLCAwLCAxXTtcbiAqIG1hdGVyaWFsLnBhcmFtcy52ZXJ0ZXhDb2xvclN0cmVuZ3RoID0gMC41OyAvLyBhIHR5cGUgZXJyb3Igd2l0aG91dCBgdmVydGV4Q29sb3I6IHRydWVgXG4gKiBzZXRQYXJhbShtYXRlcmlhbCwgVW5saXQucC5iYXNlQ29sb3JGYWN0b3IsIFswLCAxLCAwLCAxXSk7IC8vIHRoZSBmYXN0IHBhdGhcbiAqIGBgYFxuICovXG5cbi8qKiBBIHNoYWRlciB2YXJpYW50IHN3aXRjaCBvZiBhIG1hdGVyaWFsIHR5cGUuICovXG5leHBvcnQgdHlwZSBNYXRlcmlhbEZlYXR1cmVEZWYgPSB7XG4gIC8qKiBUaGUgc2hhZGVyIGRlZmluZShzKSB0aGUgZmVhdHVyZSBhZGRzLiAqL1xuICByZWFkb25seSBkZWZpbmU/OiBzdHJpbmcgfCByZWFkb25seSBzdHJpbmdbXTtcbiAgLyoqIFdoZXRoZXIgdGhlIGZlYXR1cmUgaXMgZW5hYmxlZCB3aGVuIHRoZSBvcHRpb25zIGRvIG5vdCBtZW50aW9uIGl0LiAqL1xuICByZWFkb25seSBkZWZhdWx0OiBib29sZWFuO1xuICAvKipcbiAgICogV2hldGhlciB0aGUgZW5naW5lIHN1cHBvcnRzIHRoZSBmZWF0dXJlOyB3aGVuIGl0IHJldHVybnMgZmFsc2UgdGhlIGZlYXR1cmUgc3RheXMgZGlzYWJsZWQuIFRoZSBwYXJhbWV0ZXJzIG9mIGFcbiAgICogZmVhdHVyZSB3aXRoIHRoaXMgY2hlY2sgYXJlIG9wdGlvbmFsIGluIHRoZSB0eXBlcyBldmVuIHdoZW4gdGhlIG9wdGlvbnMgZW5hYmxlIGl0LlxuICAgKi9cbiAgcmVhZG9ubHkgYXZhaWxhYmxlPzogKGVuZ2luZTogRW5naW5lKSA9PiBib29sZWFuO1xuICAvKiogQ2FsbGVkIHdoZW4gYSBtYXRlcmlhbCBpcyBjcmVhdGVkIHdpdGggdGhlIGZlYXR1cmUgZW5hYmxlZCAoZS5nLiB0byBsb2FkIGEgbG9va3VwIHRleHR1cmUgb24gZGVtYW5kKS4gKi9cbiAgcmVhZG9ubHkgb25FbmFibGU/OiAoZW5naW5lOiBFbmdpbmUpID0+IHZvaWQ7XG4gIC8qKlxuICAgKiBUaGUgZmVhdHVyZSB0aGlzIG9uZSByZWZpbmVzIChkZWNsYXJlZCBiZWZvcmUgaXQpOiB0aGUgZmVhdHVyZSBpcyBkaXNhYmxlZCB3aGVuZXZlciB0aGF0IG9uZSBpcywgd2hhdGV2ZXIgdGhlXG4gICAqIG9wdGlvbnMgc2F5LiBGb3IgZXhhbXBsZSwgYSBmZWF0dXJlIHRoYXQgc2FtcGxlcyBvbmUgdGV4dHVyZSBvZiBhIGdsVEYgZXh0ZW5zaW9uIHJlcXVpcmVzIHRoZSBleHRlbnNpb24ncy5cbiAgICovXG4gIHJlYWRvbmx5IHJlcXVpcmVzPzogc3RyaW5nO1xufTtcblxuLyoqIEEgcGFyYW1ldGVyIGRlZmluaXRpb24gb2YgYSBzY2hlbWE6IGEgcGFyYW1ldGVyIGRlZmluaXRpb24gYW5kIHRoZSBmZWF0dXJlcyB0aGF0IGRlY2xhcmUgaXQuICovXG5leHBvcnQgdHlwZSBTY2hlbWFQYXJhbURlZiA9IFBhcmFtRGVmICYge1xuICAvKipcbiAgICogVGhlIGZlYXR1cmUocykgd2hvc2Ugc2hhZGVyIGNvZGUgZGVjbGFyZXMgdGhlIHBhcmFtZXRlcjsgdGhlIHBhcmFtZXRlciBleGlzdHMgd2hlbiBhbnkgb2YgdGhlbSBpcyBlbmFibGVkLlxuICAgKiBQYXJhbWV0ZXJzIHdpdGhvdXQgYHdoZW5gIGFsd2F5cyBleGlzdC5cbiAgICovXG4gIHJlYWRvbmx5IHdoZW4/OiBzdHJpbmcgfCByZWFkb25seSBzdHJpbmdbXTtcbn07XG5cbi8qKiBUaGUgc2hhZGVycyBvZiBhIG1hdGVyaWFsIHR5cGUsIHBlciBiYWNrZW5kLiBVbmRlZmluZWQgc2hhZGVycyBiZWxvbmcgdG8gYSBiYWNrZW5kIGV4Y2x1ZGVkIGF0IGJ1aWxkIHRpbWUuICovXG5leHBvcnQgdHlwZSBNYXRlcmlhbFR5cGVTaGFkZXJzID0ge1xuICByZWFkb25seSB3ZWJnbDogeyByZWFkb25seSB2ZXJ0ZXg6IFNoYWRlcml0eU9iamVjdCB8IHVuZGVmaW5lZDsgcmVhZG9ubHkgcGl4ZWw6IFNoYWRlcml0eU9iamVjdCB8IHVuZGVmaW5lZCB9O1xuICByZWFkb25seSB3ZWJncHU6IHsgcmVhZG9ubHkgdmVydGV4OiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQ7IHJlYWRvbmx5IHBpeGVsOiBTaGFkZXJpdHlPYmplY3QgfCB1bmRlZmluZWQgfTtcbn07XG5cbi8qKlxuICogQSBtYXRlcmlhbCBjb250ZW50IGNsYXNzIG9mIGEgbWF0ZXJpYWwgdHlwZTogYSB7QGxpbmsgQ3VzdG9tTWF0ZXJpYWxDb250ZW50fSBzdWJjbGFzcyB0aGF0IGFkZHMgcmVuZGVyaW5nIGhvb2tzXG4gKiAoZm9yIGV4YW1wbGUsIHBhcmFtZXRlcnMgdGhlIG1hdGVyaWFsIHNldHMgZnJvbSBhIGNhbWVyYSBiZWZvcmUgaXQgaXMgZHJhd24pLlxuICovXG5leHBvcnQgdHlwZSBNYXRlcmlhbFR5cGVDb250ZW50Q2xhc3MgPSBuZXcgKGVuZ2luZTogRW5naW5lLCBpbml0OiBDdXN0b21NYXRlcmlhbENvbnRlbnRJbml0KSA9PiBDdXN0b21NYXRlcmlhbENvbnRlbnQ7XG5cbi8qKiBUaGUgZGVjbGFyYXRpb24gb2YgYSBtYXRlcmlhbCB0eXBlLiAqL1xuZXhwb3J0IHR5cGUgTWF0ZXJpYWxUeXBlU2NoZW1hID0ge1xuICAvKiogVGhlIG5hbWUgb2YgdGhlIG1hdGVyaWFsIHR5cGU7IG1hdGVyaWFscyBhcmUgcmVnaXN0ZXJlZCBhcyBgPG5hbWU+XzxhZGRpdGlvbmFsTmFtZT5fPHZhcmlhbnQ+YC4gKi9cbiAgcmVhZG9ubHkgbmFtZTogc3RyaW5nO1xuICAvKipcbiAgICogUmV0dXJucyB0aGUgc2hhZGVycy4gQSBmYWN0b3J5LCBiZWNhdXNlIGJhY2tlbmQtZ2F0ZWQgc2hhZGVyIGltcG9ydHMgbXVzdCBub3QgYmUgcmVhZCBhdCBtb2R1bGUgdG9wIGxldmVsXG4gICAqIChzZWUgdGhlIHRyZWUtc2hha2luZyBydWxlcyk7IGl0IGlzIGNhbGxlZCB3aGVuIGEgbWF0ZXJpYWwgaXMgY3JlYXRlZC5cbiAgICovXG4gIHJlYWRvbmx5IHNoYWRlcnM6ICgpID0+IE1hdGVyaWFsVHlwZVNoYWRlcnM7XG4gIC8qKiBUaGUgc2hhZGVyIGRlZmluZXMgb2YgZXZlcnkgdmFyaWFudC4gKi9cbiAgcmVhZG9ubHkgZGVmaW5lcz86IHJlYWRvbmx5IHN0cmluZ1tdO1xuICByZWFkb25seSBmZWF0dXJlczogeyByZWFkb25seSBbbmFtZTogc3RyaW5nXTogTWF0ZXJpYWxGZWF0dXJlRGVmIH07XG4gIC8qKlxuICAgKiBUaGUgcGFyYW1ldGVycywgaW4gdGhlIG9yZGVyIG9mIHRoZWlyIG1lbW9yeSBsYXlvdXQuIFRoZSBzaGFkZXJzIHJlYWQgYSB2YWx1ZSBwYXJhbWV0ZXIgd2l0aCBgZ2V0XzxuYW1lPmAsIHNvIGl0c1xuICAgKiBuYW1lIG11c3Qgbm90IGJlIHRoYXQgb2YgYSBnZXR0ZXIgUmhvZG9uaXRlJ3Mgc2hhZGVycyBhbHJlYWR5IGhhdmUgKGUuZy4gYGxpZ2h0RGlyZWN0aW9uYCwgYHRpbWVgKS5cbiAgICovXG4gIHJlYWRvbmx5IHBhcmFtczogeyByZWFkb25seSBbbmFtZTogc3RyaW5nXTogU2NoZW1hUGFyYW1EZWYgfTtcbiAgLyoqXG4gICAqIFRoZSBmZWF0dXJlcyB0aGF0IG1ha2UgdGhlIG1hdGVyaWFsIGxpdCwgc2tpbm5lZCBhbmQgbW9ycGhlZCAodGhlIG1hdGVyaWFsIGNvbnRlbnQgZmxhZ3MpOyBgdHJ1ZWAgc2V0cyBhIGZsYWdcbiAgICogZm9yIGV2ZXJ5IG1hdGVyaWFsIG9mIHRoZSB0eXBlLlxuICAgKi9cbiAgcmVhZG9ubHkgZmxhZ3M/OiB7XG4gICAgcmVhZG9ubHkgbGlnaHRpbmc/OiBzdHJpbmcgfCB0cnVlO1xuICAgIHJlYWRvbmx5IHNraW5uaW5nPzogc3RyaW5nIHwgdHJ1ZTtcbiAgICByZWFkb25seSBtb3JwaGluZz86IHN0cmluZyB8IHRydWU7XG4gIH07XG4gIC8qKiBUaGUgbWF0ZXJpYWwgY29udGVudCBjbGFzcyBvZiB0aGUgbWF0ZXJpYWxzLiBEZWZhdWx0cyB0byB7QGxpbmsgQ3VzdG9tTWF0ZXJpYWxDb250ZW50fS4gKi9cbiAgcmVhZG9ubHkgY29udGVudD86IE1hdGVyaWFsVHlwZUNvbnRlbnRDbGFzcztcbn07XG5cbi8qKiBUaGUgb3B0aW9ucyBvZiBhIG1hdGVyaWFsIHR5cGUncyBmZWF0dXJlczogYHRydWVgIC8gYGZhbHNlYCBlbmFibGUgLyBkaXNhYmxlIGEgZmVhdHVyZSwgb21pdHRlZCBvbmVzIHVzZSB0aGUgZGVmYXVsdC4gKi9cbmV4cG9ydCB0eXBlIEZlYXR1cmVPcHRpb25zPFMgZXh0ZW5kcyBNYXRlcmlhbFR5cGVTY2hlbWE+ID0geyByZWFkb25seSBbRiBpbiBrZXlvZiBTWydmZWF0dXJlcyddXT86IGJvb2xlYW4gfTtcblxuLyoqIFRoZSBvcHRpb25zIG9mIGBjcmVhdGVgLiAqL1xuZXhwb3J0IHR5cGUgQ3JlYXRlTWF0ZXJpYWxPcHRpb25zPE8+ID0ge1xuICAvKiogRW5hYmxlcyAvIGRpc2FibGVzIHRoZSBmZWF0dXJlcyBvZiB0aGUgbWF0ZXJpYWwgdHlwZS4gKi9cbiAgcmVhZG9ubHkgZmVhdHVyZXM/OiBPO1xuICAvKiogQSBzdWZmaXggb2YgdGhlIG1hdGVyaWFsIHR5cGUgbmFtZSwgdG8gcmVnaXN0ZXIgYSBzZXBhcmF0ZSBtYXRlcmlhbCB0eXBlIChhbmQgbWVtb3J5KSBmb3IgdGhlc2UgbWF0ZXJpYWxzLiAqL1xuICByZWFkb25seSBhZGRpdGlvbmFsTmFtZT86IHN0cmluZztcbiAgLyoqIFRoZSBudW1iZXIgb2YgbWF0ZXJpYWxzIHBlciBidWZmZXIgdmlldyBvZiB0aGUgbWF0ZXJpYWwgdHlwZS4gRGVmYXVsdHMgdG8gYENvbmZpZy5tYXRlcmlhbENvdW50UGVyQnVmZmVyVmlld2AuICovXG4gIHJlYWRvbmx5IG1heEluc3RhbmNlc051bWJlcj86IENvdW50O1xufTtcblxudHlwZSBEZWZhdWx0UHJlc2VuY2U8RD4gPSBEIGV4dGVuZHMgeyByZWFkb25seSBkZWZhdWx0OiB0cnVlIH1cbiAgPyAnb24nXG4gIDogRCBleHRlbmRzIHsgcmVhZG9ubHkgZGVmYXVsdDogZmFsc2UgfVxuICAgID8gJ29mZidcbiAgICA6ICdtYXliZSc7XG5cbi8vIGB1bmRlZmluZWRgIChhbiBvbWl0dGVkIG9wdGlvbikgaXMgdGVzdGVkIGZpcnN0OiB3aXRob3V0IGBzdHJpY3ROdWxsQ2hlY2tzYCBpdCBhbHNvIGV4dGVuZHMgYHRydWVgIGFuZCBgZmFsc2VgLlxudHlwZSBPcHRpb25QcmVzZW5jZTxWLCBEPiA9IFtWXSBleHRlbmRzIFt1bmRlZmluZWRdXG4gID8gRGVmYXVsdFByZXNlbmNlPEQ+XG4gIDogW1ZdIGV4dGVuZHMgW3RydWVdXG4gICAgPyAnb24nXG4gICAgOiBbVl0gZXh0ZW5kcyBbZmFsc2VdXG4gICAgICA/ICdvZmYnXG4gICAgICA6ICdtYXliZSc7XG5cbnR5cGUgQWxsT2Y8QSwgQj4gPSBbQV0gZXh0ZW5kcyBbJ29mZiddID8gJ29mZicgOiBbQl0gZXh0ZW5kcyBbJ29mZiddID8gJ29mZicgOiBbQSB8IEJdIGV4dGVuZHMgWydvbiddID8gJ29uJyA6ICdtYXliZSc7XG5cbi8qKiBXaGV0aGVyIGEgZmVhdHVyZSBpcyBlbmFibGVkIGZvciB0aGUgb3B0aW9ucyBPOiBvbiwgb2ZmLCBvciBub3Qga25vd24gYXQgY29tcGlsZSB0aW1lLiAqL1xudHlwZSBGZWF0dXJlUHJlc2VuY2U8UyBleHRlbmRzIE1hdGVyaWFsVHlwZVNjaGVtYSwgTywgRj4gPSBGIGV4dGVuZHMga2V5b2YgU1snZmVhdHVyZXMnXVxuICA/IFNbJ2ZlYXR1cmVzJ11bRl0gZXh0ZW5kcyB7IHJlYWRvbmx5IHJlcXVpcmVzOiBpbmZlciBSIGV4dGVuZHMgc3RyaW5nIH1cbiAgICA/IEFsbE9mPE93bkZlYXR1cmVQcmVzZW5jZTxTLCBPLCBGPiwgRmVhdHVyZVByZXNlbmNlPFMsIE8sIFI+PlxuICAgIDogT3duRmVhdHVyZVByZXNlbmNlPFMsIE8sIEY+XG4gIDogJ21heWJlJztcblxuLyoqIFdoZXRoZXIgYSBmZWF0dXJlIGlzIGVuYWJsZWQgZm9yIHRoZSBvcHRpb25zIE8sIGlnbm9yaW5nIHRoZSBmZWF0dXJlIGl0IHJlcXVpcmVzLiAqL1xudHlwZSBPd25GZWF0dXJlUHJlc2VuY2U8UyBleHRlbmRzIE1hdGVyaWFsVHlwZVNjaGVtYSwgTywgRj4gPSBGIGV4dGVuZHMga2V5b2YgU1snZmVhdHVyZXMnXVxuICA/IFNbJ2ZlYXR1cmVzJ11bRl0gZXh0ZW5kcyB7IHJlYWRvbmx5IGF2YWlsYWJsZTogKGVuZ2luZTogRW5naW5lKSA9PiBib29sZWFuIH1cbiAgICA/IE9wdGlvblByZXNlbmNlPEYgZXh0ZW5kcyBrZXlvZiBPID8gT1tGXSA6IHVuZGVmaW5lZCwgU1snZmVhdHVyZXMnXVtGXT4gZXh0ZW5kcyAnb2ZmJ1xuICAgICAgPyAnb2ZmJ1xuICAgICAgOiAnbWF5YmUnXG4gICAgOiBPcHRpb25QcmVzZW5jZTxGIGV4dGVuZHMga2V5b2YgTyA/IE9bRl0gOiB1bmRlZmluZWQsIFNbJ2ZlYXR1cmVzJ11bRl0+XG4gIDogJ21heWJlJztcblxudHlwZSBBbnlPZjxQPiA9ICdvbicgZXh0ZW5kcyBQID8gJ29uJyA6IFtQXSBleHRlbmRzIFsnb2ZmJ10gPyAnb2ZmJyA6ICdtYXliZSc7XG5cbnR5cGUgV2hlbk9mPEQ+ID0gRCBleHRlbmRzIHsgcmVhZG9ubHkgd2hlbjogaW5mZXIgVyB9ID8gKFcgZXh0ZW5kcyByZWFkb25seSAoaW5mZXIgVSlbXSA/IFUgOiBXKSA6IG5ldmVyO1xuXG50eXBlIFBhcmFtUHJlc2VuY2U8UyBleHRlbmRzIE1hdGVyaWFsVHlwZVNjaGVtYSwgTywgRD4gPSAoXG4gIFtXaGVuT2Y8RD5dIGV4dGVuZHMgW25ldmVyXVxuICAgID8gJ29uJ1xuICAgIDogQW55T2Y8RmVhdHVyZVByZXNlbmNlPFMsIE8sIFdoZW5PZjxEPj4+XG4pIGV4dGVuZHMgaW5mZXIgUFxuICA/IEQgZXh0ZW5kcyB7IHJlYWRvbmx5IGJhY2tlbmRzOiByZWFkb25seSBQYXJhbUJhY2tlbmRbXSB9XG4gICAgPyBQIGV4dGVuZHMgJ29mZidcbiAgICAgID8gJ29mZidcbiAgICAgIDogJ21heWJlJ1xuICAgIDogUFxuICA6IG5ldmVyO1xuXG4vKiogVGhlIG5hbWVzIG9mIHRoZSBwYXJhbWV0ZXJzIGFuIGFwcGxpY2F0aW9uIHNldHMgKG5vdCB0aGUgZW5naW5lLW93bmVkIG9uZXMpLiAqL1xudHlwZSBNYXRlcmlhbFBhcmFtTmFtZTxTIGV4dGVuZHMgTWF0ZXJpYWxUeXBlU2NoZW1hPiA9IHtcbiAgW0sgaW4ga2V5b2YgU1sncGFyYW1zJ11dOiBTWydwYXJhbXMnXVtLXSBleHRlbmRzIHsgcmVhZG9ubHkgb3duZXI6ICdlbmdpbmUnIH0gPyBuZXZlciA6IEs7XG59W2tleW9mIFNbJ3BhcmFtcyddXTtcblxuLyoqIFRoZSB2YWx1ZSB0eXBlIG9mIGEgcGFyYW1ldGVyIGRlZmluaXRpb24gaW4gdGhlIHR5cGVkIEFQSS4gKi9cbnR5cGUgUGFyYW1WYWx1ZU9mRGVmPEQgZXh0ZW5kcyBQYXJhbURlZj4gPSBEIGV4dGVuZHMgeyByZWFkb25seSB0ZXh0dXJlSW5mbzogdW5rbm93biB9XG4gID8gVGV4dHVyZUluZm9WYWx1ZVxuICA6IFBhcmFtVmFsdWVPZjxEWydraW5kJ10+O1xuXG4vKipcbiAqIFRoZSB0eXBlZCBwYXJhbWV0ZXJzIG9mIGEgbWF0ZXJpYWwgY3JlYXRlZCB3aXRoIHRoZSBmZWF0dXJlIG9wdGlvbnMgTy4gUGFyYW1ldGVycyB0aGF0IGV4aXN0IGluIGV2ZXJ5IG1hdGVyaWFsXG4gKiBvZiB0aGUgdmFyaWFudCBhcmUgcmVxdWlyZWQ7IHBhcmFtZXRlcnMgdGhhdCBleGlzdCBvbmx5IGZvciBzb21lIGVuZ2luZXMgb3IgYmFja2VuZHMgYXJlIG9wdGlvbmFsOyBwYXJhbWV0ZXJzIG9mXG4gKiBkaXNhYmxlZCBmZWF0dXJlcyBhcmUgYWJzZW50LiBUaGUgcGFyYW1ldGVycyBvZiBhIHRleHR1cmUncyBnbFRGIGB0ZXh0dXJlSW5mb2AgYXJlIG5vdCBsaXN0ZWQ6IHRoZXkgYXJlIHNldFxuICogdGhyb3VnaCB0aGUgdGV4dHVyZSdzIHZhbHVlICh7QGxpbmsgVGV4dHVyZUluZm9WYWx1ZX0pLlxuICovXG5leHBvcnQgdHlwZSBNYXRlcmlhbFBhcmFtc09mPFMgZXh0ZW5kcyBNYXRlcmlhbFR5cGVTY2hlbWEsIE8+ID0ge1xuICAtcmVhZG9ubHkgW0sgaW4gTWF0ZXJpYWxQYXJhbU5hbWU8Uz4gYXMgUGFyYW1QcmVzZW5jZTxTLCBPLCBTWydwYXJhbXMnXVtLXT4gZXh0ZW5kcyAnb24nXG4gICAgPyBLXG4gICAgOiBuZXZlcl06IFBhcmFtVmFsdWVPZkRlZjxTWydwYXJhbXMnXVtLXT47XG59ICYge1xuICAtcmVhZG9ubHkgW0sgaW4gTWF0ZXJpYWxQYXJhbU5hbWU8Uz4gYXMgUGFyYW1QcmVzZW5jZTxTLCBPLCBTWydwYXJhbXMnXVtLXT4gZXh0ZW5kcyAnbWF5YmUnID8gSyA6IG5ldmVyXT86XG4gICAgfCBQYXJhbVZhbHVlT2ZEZWY8U1sncGFyYW1zJ11bS10+XG4gICAgfCB1bmRlZmluZWQ7XG59O1xuXG4vKiogQSBtYXRlcmlhbCBjcmVhdGVkIGZyb20gYSBtYXRlcmlhbCB0eXBlIHNjaGVtYSwgd2l0aCBpdHMgdHlwZWQgcGFyYW1ldGVycy4gKi9cbmV4cG9ydCB0eXBlIFR5cGVkTWF0ZXJpYWw8UD4gPSBNYXRlcmlhbCAmIHsgcmVhZG9ubHkgcGFyYW1zOiBQIH07XG5cbi8qKlxuICogVGhlIG1hdGVyaWFsIG9mIGEgbWF0ZXJpYWwgdHlwZSB3aG9zZSBmZWF0dXJlcyBhcmUgY2hvc2VuIGF0IHJ1biB0aW1lLCBhcyB0aGUgYGNyZWF0ZSpNYXRlcmlhbGAgZmFjdG9yaWVzIHJldHVybjpcbiAqIHRoZSBwYXJhbWV0ZXJzIG9mIHRoZSBmZWF0dXJlcyBhcmUgb3B0aW9uYWwsIHRoZSBvdGhlcnMgcmVxdWlyZWQuIFVzZSBpdCB0byB0eXBlIGEgZmllbGQgdGhhdCBob2xkcyBzdWNoIGEgbWF0ZXJpYWwuXG4gKi9cbmV4cG9ydCB0eXBlIE1hdGVyaWFsT2ZUeXBlPFQgZXh0ZW5kcyB7IHJlYWRvbmx5IHNjaGVtYTogTWF0ZXJpYWxUeXBlU2NoZW1hIH0+ID0gVHlwZWRNYXRlcmlhbDxcbiAgTWF0ZXJpYWxQYXJhbXNPZjxUWydzY2hlbWEnXSwgRmVhdHVyZU9wdGlvbnM8VFsnc2NoZW1hJ10+PlxuPjtcblxuLyoqIFRoZSBoYW5kbGVzIG9mIHRoZSBwYXJhbWV0ZXJzIGFuIGFwcGxpY2F0aW9uIHNldHMuICovXG5leHBvcnQgdHlwZSBNYXRlcmlhbFBhcmFtSGFuZGxlczxTIGV4dGVuZHMgTWF0ZXJpYWxUeXBlU2NoZW1hPiA9IHtcbiAgcmVhZG9ubHkgW0sgaW4gTWF0ZXJpYWxQYXJhbU5hbWU8Uz5dOiBTWydwYXJhbXMnXVtLXSBleHRlbmRzIHsgcmVhZG9ubHkgdGV4dHVyZUluZm86IHVua25vd24gfVxuICAgID8gVGV4dHVyZUluZm9QYXJhbUhhbmRsZTxTWydwYXJhbXMnXVtLXVsna2luZCddICYgVGV4dHVyZVBhcmFtS2luZD5cbiAgICA6IFBhcmFtSGFuZGxlPFNbJ3BhcmFtcyddW0tdWydraW5kJ10+O1xufTtcblxuLyoqIEEgbWF0ZXJpYWwgdHlwZSBkZWNsYXJlZCB3aXRoIHtAbGluayBkZWZpbmVNYXRlcmlhbFR5cGV9LiAqL1xuZXhwb3J0IHR5cGUgTWF0ZXJpYWxUeXBlPFMgZXh0ZW5kcyBNYXRlcmlhbFR5cGVTY2hlbWE+ID0ge1xuICByZWFkb25seSBuYW1lOiBTWyduYW1lJ107XG4gIHJlYWRvbmx5IHNjaGVtYTogUztcbiAgLyoqIFRoZSBoYW5kbGVzIG9mIHRoZSBwYXJhbWV0ZXJzLCBmb3Ige0BsaW5rIHNldFBhcmFtfSAvIHtAbGluayBnZXRQYXJhbX0uICovXG4gIHJlYWRvbmx5IHA6IE1hdGVyaWFsUGFyYW1IYW5kbGVzPFM+O1xuICAvKipcbiAgICogQ3JlYXRlcyBhIG1hdGVyaWFsLiBUaGUgZmVhdHVyZXMgZ2l2ZW4gYXMgbGl0ZXJhbHMgZGVjaWRlIHdoaWNoIHBhcmFtZXRlcnMgdGhlIG1hdGVyaWFsJ3MgdHlwZSBoYXMuXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gVGhlIGZlYXR1cmVzIGFuZCB0aGUgcmVnaXN0cmF0aW9uIG9wdGlvbnNcbiAgICovXG4gIGNyZWF0ZTxjb25zdCBPIGV4dGVuZHMgRmVhdHVyZU9wdGlvbnM8Uz4gPSB7fT4oXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgb3B0aW9ucz86IENyZWF0ZU1hdGVyaWFsT3B0aW9uczxPPlxuICApOiBUeXBlZE1hdGVyaWFsPE1hdGVyaWFsUGFyYW1zT2Y8UywgTz4+O1xuICAvKipcbiAgICogUmV0dXJucyB3aGljaCBmZWF0dXJlcyBhIG1hdGVyaWFsIG9mIHRoaXMgdHlwZSBpcyBjcmVhdGVkIHdpdGggZm9yIHRoZSBvcHRpb25zIChhZnRlciB0aGUgZGVmYXVsdHMgYW5kIHRoZVxuICAgKiBhdmFpbGFiaWxpdHkgY2hlY2tzKS5cbiAgICovXG4gIHJlc29sdmVGZWF0dXJlcyhlbmdpbmU6IEVuZ2luZSwgZmVhdHVyZXM/OiBGZWF0dXJlT3B0aW9uczxTPik6IFJlY29yZDxrZXlvZiBTWydmZWF0dXJlcyddICYgc3RyaW5nLCBib29sZWFuPjtcbn07XG5cbnR5cGUgSGFuZGxlSW50ZXJuYWwgPSBQYXJhbUhhbmRsZSAmIHtcbiAgLyoqIFRoZSBtYXRlcmlhbCB0eXBlIHRoZSBoYW5kbGUgYmVsb25ncyB0by4gKi9cbiAgcmVhZG9ubHkgX3R5cGU6IE1hdGVyaWFsVHlwZVJ1bnRpbWU7XG4gIC8qKiBXaGV0aGVyIHRoZSBoYW5kbGUgaXMgYSB0ZXh0dXJlIHdpdGggYSBnbFRGIGB0ZXh0dXJlSW5mb2AuICovXG4gIHJlYWRvbmx5IHRleHR1cmVJbmZvPzogdHJ1ZTtcbn07XG5cbi8qKiBUaGUgdmFsdWUgcmVhZCBiYWNrIGZyb20gYSBwYXJhbWV0ZXIuICovXG5leHBvcnQgdHlwZSBQYXJhbVJlYWRPZjxLIGV4dGVuZHMgUGFyYW1LaW5kPiA9IEsgZXh0ZW5kcyAnZjMyJyB8ICdpMzInIHwgJ3UzMidcbiAgPyBudW1iZXJcbiAgOiBLIGV4dGVuZHMgJ2Jvb2wnXG4gICAgPyBib29sZWFuXG4gICAgOiBLIGV4dGVuZHMgJ3ZlYzInXG4gICAgICA/IElWZWN0b3IyXG4gICAgICA6IEsgZXh0ZW5kcyAndmVjMydcbiAgICAgICAgPyBJVmVjdG9yM1xuICAgICAgICA6IEsgZXh0ZW5kcyAndmVjNCdcbiAgICAgICAgICA/IElWZWN0b3I0XG4gICAgICAgICAgOiBLIGV4dGVuZHMgJ21hdDQnXG4gICAgICAgICAgICA/IElNYXRyaXg0NFxuICAgICAgICAgICAgOiBLIGV4dGVuZHMgJ2YzMltdJyB8ICdpMzJbXScgfCAnbWF0NFtdJ1xuICAgICAgICAgICAgICA/IEFycmF5TGlrZTxudW1iZXI+XG4gICAgICAgICAgICAgIDogeyByZWFkb25seSB0ZXh0dXJlOiBBYnN0cmFjdFRleHR1cmU7IHJlYWRvbmx5IHNhbXBsZXI6IFNhbXBsZXIgfCB1bmRlZmluZWQgfTtcblxuZnVuY3Rpb24gZ2V0QmFja2VuZChlbmdpbmU6IEVuZ2luZSk6IFBhcmFtQmFja2VuZCB7XG4gIHJldHVybiBlbmdpbmUucmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUgPyAnd2ViZ3B1JyA6ICd3ZWJnbCc7XG59XG5cbmZ1bmN0aW9uIGdldFdoZW5MaXN0KGRlZjogU2NoZW1hUGFyYW1EZWYpOiByZWFkb25seSBzdHJpbmdbXSB8IHVuZGVmaW5lZCB7XG4gIGlmIChkZWYud2hlbiA9PSBudWxsKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuICByZXR1cm4gdHlwZW9mIGRlZi53aGVuID09PSAnc3RyaW5nJyA/IFtkZWYud2hlbl0gOiBkZWYud2hlbjtcbn1cblxuZnVuY3Rpb24gdmFsaWRhdGVTY2hlbWEoc2NoZW1hOiBNYXRlcmlhbFR5cGVTY2hlbWEpIHtcbiAgZm9yIChjb25zdCBbbmFtZSwgZGVmXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEucGFyYW1zKSkge1xuICAgIC8vIFRleHR1cmVzIGFyZSByZWFkIGZyb20gdGhlaXIgdmFyaWFibGVzIGFuZCBoYXZlIG5vIGdldHRlci4gVGhlIGFjY2Vzc29yIGdlbmVyYXRvcnMgcmVwbGFjZSBhICcuJyBpbiB0aGUgc2FtZSB3YXkuXG4gICAgY29uc3QgZ2V0dGVyTmFtZSA9IG5hbWUucmVwbGFjZSgnLicsICdfJyk7XG4gICAgaWYgKCFpc1RleHR1cmVQYXJhbUtpbmQoZGVmLmtpbmQpICYmIGlzUmVzZXJ2ZWRQYXJhbU5hbWUoZ2V0dGVyTmFtZSkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgYE1hdGVyaWFsIHR5cGUgJyR7c2NoZW1hLm5hbWV9JzogdGhlIHBhcmFtZXRlciAnJHtuYW1lfScgbmVlZHMgYW5vdGhlciBuYW1lLCBiZWNhdXNlIFJob2Rvbml0ZSdzIHNoYWRlcnMgYWxyZWFkeSBkZWZpbmUgaXRzIGdldHRlciAnZ2V0XyR7Z2V0dGVyTmFtZX0nLmBcbiAgICAgICk7XG4gICAgfVxuICAgIGNvbnN0IHdoZW4gPSBnZXRXaGVuTGlzdChkZWYpO1xuICAgIGlmICh3aGVuICE9IG51bGwgJiYgd2hlbi5sZW5ndGggPT09IDApIHtcbiAgICAgIC8vIEFuIGVtcHR5IGxpc3Qgd291bGQgbWFrZSB0aGUgcGFyYW1ldGVyIGFic2VudCBhdCBydW4gdGltZSBidXQgcmVxdWlyZWQgaW4gdGhlIHR5cGVzLlxuICAgICAgdGhyb3cgbmV3IEVycm9yKFxuICAgICAgICBgTWF0ZXJpYWwgdHlwZSAnJHtzY2hlbWEubmFtZX0nOiBwYXJhbWV0ZXIgJyR7bmFtZX0nIGhhcyBhbiBlbXB0eSAnd2hlbicgbGlzdDsgb21pdCAnd2hlbicgZm9yIGEgcGFyYW1ldGVyIHRoYXQgYWx3YXlzIGV4aXN0cy5gXG4gICAgICApO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IGZlYXR1cmUgb2Ygd2hlbiA/PyBbXSkge1xuICAgICAgaWYgKHNjaGVtYS5mZWF0dXJlc1tmZWF0dXJlXSA9PSBudWxsKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgICBgTWF0ZXJpYWwgdHlwZSAnJHtzY2hlbWEubmFtZX0nOiBwYXJhbWV0ZXIgJyR7bmFtZX0nIHJlZmVycyB0byBhbiB1bmtub3duIGZlYXR1cmUgJyR7ZmVhdHVyZX0nLmBcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cbiAgY29uc3QgZmVhdHVyZU5hbWVzID0gT2JqZWN0LmtleXMoc2NoZW1hLmZlYXR1cmVzKTtcbiAgZm9yIChjb25zdCBbaW5kZXgsIFtuYW1lLCBkZWZdXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEuZmVhdHVyZXMpLmVudHJpZXMoKSkge1xuICAgIGlmIChkZWYucmVxdWlyZXMgIT0gbnVsbCAmJiAhZmVhdHVyZU5hbWVzLnNsaWNlKDAsIGluZGV4KS5pbmNsdWRlcyhkZWYucmVxdWlyZXMpKSB7XG4gICAgICAvLyBEZWNsYXJlZCBiZWZvcmUsIHNvIHRoYXQgdGhlIGZlYXR1cmVzIGFyZSByZXNvbHZlZCBpbiBvbmUgcGFzcyBpbiBkZWNsYXJhdGlvbiBvcmRlci5cbiAgICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgICAgYE1hdGVyaWFsIHR5cGUgJyR7c2NoZW1hLm5hbWV9JzogZmVhdHVyZSAnJHtuYW1lfScgcmVxdWlyZXMgJyR7ZGVmLnJlcXVpcmVzfScsIHdoaWNoIG11c3QgYmUgYSBmZWF0dXJlIGRlY2xhcmVkIGJlZm9yZSBpdC5gXG4gICAgICApO1xuICAgIH1cbiAgfVxuICBmb3IgKGNvbnN0IFtmbGFnLCBmZWF0dXJlXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEuZmxhZ3MgPz8ge30pKSB7XG4gICAgaWYgKHR5cGVvZiBmZWF0dXJlID09PSAnc3RyaW5nJyAmJiBzY2hlbWEuZmVhdHVyZXNbZmVhdHVyZV0gPT0gbnVsbCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKGBNYXRlcmlhbCB0eXBlICcke3NjaGVtYS5uYW1lfSc6IGZsYWcgJyR7ZmxhZ30nIHJlZmVycyB0byBhbiB1bmtub3duIGZlYXR1cmUgJyR7ZmVhdHVyZX0nLmApO1xuICAgIH1cbiAgfVxufVxuXG5mdW5jdGlvbiBnZXRWYXJpYWJsZShtYXRlcmlhbDogTWF0ZXJpYWwsIG5hbWU6IHN0cmluZyk6IFNoYWRlclZhcmlhYmxlIHwgdW5kZWZpbmVkIHtcbiAgY29uc3QgaW5mbyA9IG1hdGVyaWFsLl9hbGxGaWVsZHNJbmZvLmdldChuYW1lKTtcbiAgaWYgKGluZm8gPT0gbnVsbCkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cbiAgaWYgKGluZm8uc29sb0RhdHVtKSB7XG4gICAgcmV0dXJuIG1hdGVyaWFsLl9nZXRTb2xvRGF0dW1WYXJpYWJsZShuYW1lKTtcbiAgfVxuICByZXR1cm4gbWF0ZXJpYWwuX2FsbEZpZWxkVmFyaWFibGVzLmdldChuYW1lKTtcbn1cblxuZnVuY3Rpb24gY2hlY2tIYW5kbGUobWF0ZXJpYWw6IE1hdGVyaWFsLCBoYW5kbGU6IFBhcmFtSGFuZGxlKTogdm9pZCB7XG4gIGlmIChtYXRlcmlhbC5fbWF0ZXJpYWxUeXBlICE9PSAoaGFuZGxlIGFzIEhhbmRsZUludGVybmFsKS5fdHlwZSkge1xuICAgIHRocm93IG5ldyBFcnJvcihcbiAgICAgIGBUaGUgcGFyYW1ldGVyICcke2hhbmRsZS5uYW1lfScgb2YgdGhlIG1hdGVyaWFsIHR5cGUgJyR7KGhhbmRsZSBhcyBIYW5kbGVJbnRlcm5hbCkuX3R5cGUubmFtZX0nIHdhcyB1c2VkIHdpdGggYSBtYXRlcmlhbCBvZiBhbm90aGVyIHR5cGUgKCR7bWF0ZXJpYWwuX21hdGVyaWFsVHlwZT8ubmFtZSA/PyBtYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfSkuYFxuICAgICk7XG4gIH1cbn1cblxuZnVuY3Rpb24gbWlzc2luZ1BhcmFtRXJyb3IobWF0ZXJpYWw6IE1hdGVyaWFsLCBuYW1lOiBzdHJpbmcpOiBFcnJvciB7XG4gIHJldHVybiBuZXcgRXJyb3IoXG4gICAgYFRoZSBtYXRlcmlhbCAnJHttYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfScgaGFzIG5vIHBhcmFtZXRlciAnJHtuYW1lfSc6IHRoZSBmZWF0dXJlIHRoYXQgZGVjbGFyZXMgaXQgaXMgZGlzYWJsZWQgb3IgdGhlIGJhY2tlbmQgZG9lcyBub3QgdXNlIGl0LmBcbiAgKTtcbn1cblxuLyoqIFRoZSBsYXJnZXN0IGludGVnZXIgbWFnbml0dWRlIGEgMzItYml0IGZsb2F0IHN0b3JlcyBleGFjdGx5LiAqL1xuY29uc3QgTUFYX0VYQUNUX0ZMT0FUMzJfSU5URUdFUiA9IDIgKiogMjQ7XG5cbmZ1bmN0aW9uIGlzQXJyYXlMaWtlT2ZMZW5ndGgodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBBcnJheUxpa2U8dW5rbm93bj4ge1xuICBpZiAodmFsdWUgPT0gbnVsbCB8fCB0eXBlb2YgdmFsdWUgIT09ICdvYmplY3QnIHx8IHZhbHVlIGluc3RhbmNlb2YgRGF0YVZpZXcpIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbiAgY29uc3QgbGVuZ3RoID0gKHZhbHVlIGFzIHsgbGVuZ3RoPzogdW5rbm93biB9KS5sZW5ndGg7XG4gIHJldHVybiB0eXBlb2YgbGVuZ3RoID09PSAnbnVtYmVyJyAmJiBOdW1iZXIuaXNJbnRlZ2VyKGxlbmd0aCkgJiYgbGVuZ3RoID49IDA7XG59XG5cbmZ1bmN0aW9uIGdldFNvdXJjZUFycmF5KHZhbHVlOiB1bmtub3duKTogQXJyYXlMaWtlPHVua25vd24+IHtcbiAgLy8gQXJyYXlzLCB0eXBlZCBhcnJheXMgKG5vdCBEYXRhVmlldykgYW5kIG90aGVyIGluZGV4ZWQgYXJyYXktbGlrZXMsIG9yIGEgUmhvZG9uaXRlIG1hdGggb2JqZWN0IChpdHMgYF92YCkuXG4gIGNvbnN0IHNvdXJjZSA9IGlzQXJyYXlMaWtlT2ZMZW5ndGgodmFsdWUpID8gdmFsdWUgOiAodmFsdWUgYXMgeyBfdj86IHVua25vd24gfSB8IG51bGwgfCB1bmRlZmluZWQpPy5fdjtcbiAgaWYgKCFpc0FycmF5TGlrZU9mTGVuZ3RoKHNvdXJjZSkpIHtcbiAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxuICAgICAgJ0EgdmVjdG9yLCBtYXRyaXggb3IgYXJyYXkgcGFyYW1ldGVyIG5lZWRzIGFuIGFycmF5LCBhIHR5cGVkIGFycmF5IG9yIGEgUmhvZG9uaXRlIG1hdGggb2JqZWN0LidcbiAgICApO1xuICB9XG4gIHJldHVybiBzb3VyY2U7XG59XG5cbmZ1bmN0aW9uIGNoZWNrTnVtYmVyKGtpbmQ6IFBhcmFtS2luZCwgZWxlbWVudDogdW5rbm93bik6IG51bWJlciB7XG4gIGlmICh0eXBlb2YgZWxlbWVudCAhPT0gJ251bWJlcicpIHtcbiAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBBICR7a2luZH0gcGFyYW1ldGVyIG5lZWRzIG51bWJlcnMuYCk7XG4gIH1cbiAgaWYgKGtpbmQgPT09ICdpMzInIHx8IGtpbmQgPT09ICd1MzInKSB7XG4gICAgY29uc3QgbWluID0ga2luZCA9PT0gJ3UzMicgPyAwIDogLU1BWF9FWEFDVF9GTE9BVDMyX0lOVEVHRVI7XG4gICAgaWYgKCFOdW1iZXIuaXNJbnRlZ2VyKGVsZW1lbnQpIHx8IGVsZW1lbnQgPCBtaW4gfHwgZWxlbWVudCA+IE1BWF9FWEFDVF9GTE9BVDMyX0lOVEVHRVIpIHtcbiAgICAgIHRocm93IG5ldyBUeXBlRXJyb3IoXG4gICAgICAgIGBBICR7a2luZH0gcGFyYW1ldGVyIG5lZWRzIGFuIGludGVnZXIgaW4gWyR7bWlufSwgJHtNQVhfRVhBQ1RfRkxPQVQzMl9JTlRFR0VSfV0gKGl0IGlzIHN0b3JlZCBhcyBhIGZsb2F0KSwgYnV0ICR7ZWxlbWVudH0gd2FzIGdpdmVuLmBcbiAgICAgICk7XG4gICAgfVxuICB9XG4gIHJldHVybiBlbGVtZW50O1xufVxuXG4vKipcbiAqIFdyaXRlcyBhIHZhbHVlIGludG8gdGhlIG1lbW9yeSBvZiBhIHBhcmFtZXRlci4gVGhlIHdob2xlIHZhbHVlIGlzIHZhbGlkYXRlZCBiZWZvcmUgYW55dGhpbmcgaXMgd3JpdHRlbiwgc28gYVxuICogZmFpbHVyZSBsZWF2ZXMgdGhlIHBhcmFtZXRlciB1bmNoYW5nZWQuIEEgY2hhbmdlIGlzIGRldGVjdGVkIGJ5IHJlYWRpbmcgdGhlIHN0b3JlZCBlbGVtZW50IGJhY2ssIHNvIGEgdmFsdWUgdGhhdFxuICogcm91bmRzIHRvIHRoZSBzdG9yZWQgb25lIChlLmcuIGEgZmxvYXQ2NCB3cml0dGVuIGludG8gYSBmbG9hdDMyKSBkb2VzIG5vdCBjb3VudCBhcyBhIGNoYW5nZS5cbiAqL1xuZnVuY3Rpb24gd3JpdGVWYWx1ZSh0YXJnZXQ6IEZsb2F0MzJBcnJheSB8IEludDMyQXJyYXksIGtpbmQ6IFBhcmFtS2luZCwgdmFsdWU6IHVua25vd24pOiBib29sZWFuIHtcbiAgcmV0dXJuIHN0b3JlRWxlbWVudHModGFyZ2V0LCBjaGVja1ZhbHVlKHRhcmdldCwga2luZCwgdmFsdWUpKTtcbn1cblxuLyoqIFZhbGlkYXRlcyBhIHZhbHVlIGZvciB0aGUgbWVtb3J5IG9mIGEgcGFyYW1ldGVyIGFuZCByZXR1cm5zIHRoZSBlbGVtZW50cyB0byBzdG9yZS4gKi9cbmZ1bmN0aW9uIGNoZWNrVmFsdWUodGFyZ2V0OiBGbG9hdDMyQXJyYXkgfCBJbnQzMkFycmF5LCBraW5kOiBQYXJhbUtpbmQsIHZhbHVlOiB1bmtub3duKTogQXJyYXlMaWtlPG51bWJlcj4ge1xuICBsZXQgZWxlbWVudHM6IEFycmF5TGlrZTxudW1iZXI+O1xuICBpZiAoa2luZCA9PT0gJ2Jvb2wnKSB7XG4gICAgaWYgKHR5cGVvZiB2YWx1ZSAhPT0gJ2Jvb2xlYW4nKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKCdBIGJvb2wgcGFyYW1ldGVyIG5lZWRzIGEgYm9vbGVhbi4nKTtcbiAgICB9XG4gICAgZWxlbWVudHMgPSBbdmFsdWUgPyAxIDogMF07XG4gIH0gZWxzZSBpZiAoa2luZCA9PT0gJ2YzMicgfHwga2luZCA9PT0gJ2kzMicgfHwga2luZCA9PT0gJ3UzMicpIHtcbiAgICBlbGVtZW50cyA9IFtjaGVja051bWJlcihraW5kLCB2YWx1ZSldO1xuICB9IGVsc2Uge1xuICAgIGNvbnN0IHNvdXJjZSA9IGdldFNvdXJjZUFycmF5KHZhbHVlKTtcbiAgICBjb25zdCBpc0FycmF5S2luZCA9IGtpbmQgPT09ICdmMzJbXScgfHwga2luZCA9PT0gJ2kzMltdJyB8fCBraW5kID09PSAnbWF0NFtdJztcbiAgICBpZiAoIWlzQXJyYXlLaW5kICYmIHNvdXJjZS5sZW5ndGggPCB0YXJnZXQubGVuZ3RoKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKGBBICR7a2luZH0gcGFyYW1ldGVyIG5lZWRzICR7dGFyZ2V0Lmxlbmd0aH0gbnVtYmVycywgYnV0ICR7c291cmNlLmxlbmd0aH0gd2VyZSBnaXZlbi5gKTtcbiAgICB9XG4gICAgY29uc3QgbGVuZ3RoID0gTWF0aC5taW4oc291cmNlLmxlbmd0aCwgdGFyZ2V0Lmxlbmd0aCk7XG4gICAgY29uc3QgY2hlY2tlZCA9IG5ldyBBcnJheTxudW1iZXI+KGxlbmd0aCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBsZW5ndGg7IGkrKykge1xuICAgICAgY2hlY2tlZFtpXSA9IGNoZWNrTnVtYmVyKGtpbmQsIHNvdXJjZVtpXSk7XG4gICAgfVxuICAgIGVsZW1lbnRzID0gY2hlY2tlZDtcbiAgfVxuICByZXR1cm4gZWxlbWVudHM7XG59XG5cbi8qKiBTdG9yZXMgdmFsaWRhdGVkIGVsZW1lbnRzIGludG8gdGhlIG1lbW9yeSBvZiBhIHBhcmFtZXRlciBhbmQgcmV0dXJucyB3aGV0aGVyIGEgc3RvcmVkIGVsZW1lbnQgY2hhbmdlZC4gKi9cbmZ1bmN0aW9uIHN0b3JlRWxlbWVudHModGFyZ2V0OiBGbG9hdDMyQXJyYXkgfCBJbnQzMkFycmF5LCBlbGVtZW50czogQXJyYXlMaWtlPG51bWJlcj4pOiBib29sZWFuIHtcbiAgbGV0IGNoYW5nZWQgPSBmYWxzZTtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbGVtZW50cy5sZW5ndGg7IGkrKykge1xuICAgIGNvbnN0IGJlZm9yZSA9IHRhcmdldFtpXTtcbiAgICB0YXJnZXRbaV0gPSBlbGVtZW50c1tpXTtcbiAgICBpZiAoIU9iamVjdC5pcyh0YXJnZXRbaV0sIGJlZm9yZSkpIHtcbiAgICAgIGNoYW5nZWQgPSB0cnVlO1xuICAgIH1cbiAgfVxuICByZXR1cm4gY2hhbmdlZDtcbn1cblxuLyoqXG4gKiBTZXRzIGEgcGFyYW1ldGVyIG9mIGEgbWF0ZXJpYWwgdGhyb3VnaCBpdHMgaGFuZGxlLiBUaGlzIGlzIHRoZSBmYXN0IHBhdGggb2YgdGhlIHR5cGVkIEFQSTogdGhlIHZhbHVlIGlzIHdyaXR0ZW5cbiAqIHN0cmFpZ2h0IGludG8gdGhlIG1hdGVyaWFsJ3MgbWVtb3J5LCB3aXRob3V0IGEgbG9va3VwIG9mIHRoZSBwYXJhbWV0ZXIgZGVmaW5pdGlvbiBieSBuYW1lIG9yIGEgcGlwZWxpbmUgc3RhdGVcbiAqIHVwZGF0ZS4gVGV4dHVyZSBwYXJhbWV0ZXJzIGJpbmQgdGhlIHRleHR1cmUgYW5kIHRoZSBzYW1wbGVyIChhIGJhcmUgdGV4dHVyZSB1c2VzIGEgc2hhcmVkIGxpbmVhciwgcmVwZWF0aW5nXG4gKiBzYW1wbGVyKSBhbmQgbmV2ZXIgY2hhbmdlIHRoZSBhbHBoYSBtb2RlLiBBIHRleHR1cmUgd2l0aCBhIGdsVEYgYHRleHR1cmVJbmZvYCBhbHNvIHRha2VzIHRoZSBmaWVsZHMgb2YgaXRzXG4gKiBgdGV4dHVyZUluZm9gIHRvIGNoYW5nZSAoe0BsaW5rIFRleHR1cmVJbmZvVmFsdWV9KS5cbiAqXG4gKiBAcGFyYW0gbWF0ZXJpYWwgLSBBIG1hdGVyaWFsIG9mIHRoZSBoYW5kbGUncyBtYXRlcmlhbCB0eXBlXG4gKiBAcGFyYW0gaGFuZGxlIC0gVGhlIHBhcmFtZXRlciAoZS5nLiBgUGJyVWJlci5wLmJhc2VDb2xvckZhY3RvcmApXG4gKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWVcbiAqIEB0aHJvd3MgV2hlbiB0aGUgbWF0ZXJpYWwgaXMgb2YgYW5vdGhlciB0eXBlLCBkb2VzIG5vdCBoYXZlIHRoZSBwYXJhbWV0ZXIgKGEgZGlzYWJsZWQgZmVhdHVyZSksIG9yIHRoZSB2YWx1ZVxuICogICBkb2VzIG5vdCBmaXQgdGhlIHBhcmFtZXRlclxuICovXG5leHBvcnQgZnVuY3Rpb24gc2V0UGFyYW08SyBleHRlbmRzIFRleHR1cmVQYXJhbUtpbmQ+KFxuICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gIGhhbmRsZTogVGV4dHVyZUluZm9QYXJhbUhhbmRsZTxLPixcbiAgdmFsdWU6IFRleHR1cmVJbmZvVmFsdWVcbik6IHZvaWQ7XG5leHBvcnQgZnVuY3Rpb24gc2V0UGFyYW08SyBleHRlbmRzIFBhcmFtS2luZD4obWF0ZXJpYWw6IE1hdGVyaWFsLCBoYW5kbGU6IFBhcmFtSGFuZGxlPEs+LCB2YWx1ZTogUGFyYW1WYWx1ZU9mPEs+KTogdm9pZDtcbmV4cG9ydCBmdW5jdGlvbiBzZXRQYXJhbShtYXRlcmlhbDogTWF0ZXJpYWwsIGhhbmRsZTogUGFyYW1IYW5kbGUsIHZhbHVlOiB1bmtub3duKTogdm9pZCB7XG4gIGNoZWNrSGFuZGxlKG1hdGVyaWFsLCBoYW5kbGUpO1xuICBpZiAoKGhhbmRsZSBhcyBIYW5kbGVJbnRlcm5hbCkudGV4dHVyZUluZm8pIHtcbiAgICBzZXRUZXh0dXJlSW5mbyhtYXRlcmlhbCwgKGhhbmRsZSBhcyBIYW5kbGVJbnRlcm5hbCkuX3R5cGUuX2dldFRleHR1cmVJbmZvKGhhbmRsZS5uYW1lKSEsIHZhbHVlKTtcbiAgICByZXR1cm47XG4gIH1cbiAgaWYgKGlzVGV4dHVyZVBhcmFtS2luZChoYW5kbGUua2luZCkpIHtcbiAgICBzZXRUZXh0dXJlUGFyYW0obWF0ZXJpYWwsIGhhbmRsZS5uYW1lLCB2YWx1ZSBhcyBUZXh0dXJlQmluZGluZyk7XG4gICAgcmV0dXJuO1xuICB9XG4gIGNvbnN0IHZhcmlhYmxlID0gZ2V0VmFyaWFibGUobWF0ZXJpYWwsIGhhbmRsZS5uYW1lKTtcbiAgaWYgKHZhcmlhYmxlID09IG51bGwpIHtcbiAgICB0aHJvdyBtaXNzaW5nUGFyYW1FcnJvcihtYXRlcmlhbCwgaGFuZGxlLm5hbWUpO1xuICB9XG4gIGlmICh3cml0ZVZhbHVlKHZhcmlhYmxlLnZhbHVlLl92IGFzIEZsb2F0MzJBcnJheSB8IEludDMyQXJyYXksIGhhbmRsZS5raW5kLCB2YWx1ZSkpIHtcbiAgICBtYXRlcmlhbC5fbm90aWZ5UGFyYW1ldGVyVmFsdWVDaGFuZ2VkKCk7XG4gIH1cbn1cblxuLyoqIFZhbGlkYXRlcyBhIHRleHR1cmUgYmluZGluZyBhbmQgcmV0dXJucyB0aGUgdGV4dHVyZSBhbmQgdGhlIHNhbXBsZXIgdG8gYmluZCAoYSBzaGFyZWQgb25lIHdoZW4gbm9uZSBpcyBnaXZlbikuICovXG5mdW5jdGlvbiBjaGVja1RleHR1cmVCaW5kaW5nKFxuICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gIG5hbWU6IHN0cmluZyxcbiAgdGV4dHVyZTogdW5rbm93bixcbiAgc2FtcGxlcjogdW5rbm93blxuKTogW0Fic3RyYWN0VGV4dHVyZSwgU2FtcGxlcl0ge1xuICBpZiAoISh0ZXh0dXJlIGluc3RhbmNlb2YgQWJzdHJhY3RUZXh0dXJlKSkge1xuICAgIHRocm93IG5ldyBUeXBlRXJyb3IoYFRoZSB0ZXh0dXJlIHBhcmFtZXRlciAnJHtuYW1lfScgbmVlZHMgYSB0ZXh0dXJlIG9yIHsgdGV4dHVyZSwgc2FtcGxlcj8gfS5gKTtcbiAgfVxuICBpZiAoc2FtcGxlciAhPSBudWxsICYmICEoc2FtcGxlciBpbnN0YW5jZW9mIFNhbXBsZXIpKSB7XG4gICAgdGhyb3cgbmV3IFR5cGVFcnJvcihgVGhlIHNhbXBsZXIgb2YgdGhlIHRleHR1cmUgcGFyYW1ldGVyICcke25hbWV9JyBtdXN0IGJlIGEgU2FtcGxlci5gKTtcbiAgfVxuICBpZiAoc2FtcGxlciA9PSBudWxsKSB7XG4gICAgcmV0dXJuIFtcbiAgICAgIHRleHR1cmUsXG4gICAgICBnZXRTaGFyZWRTYW1wbGVyKG1hdGVyaWFsLl9nZXRFbmdpbmUoKSwge1xuICAgICAgICBtYWdGaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgICBtaW5GaWx0ZXI6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgICB3cmFwUzogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICAgIHdyYXBUOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICAgIH0pLFxuICAgIF07XG4gIH1cbiAgcmV0dXJuIFt0ZXh0dXJlLCBzYW1wbGVyXTtcbn1cblxuZnVuY3Rpb24gc2V0VGV4dHVyZVBhcmFtKG1hdGVyaWFsOiBNYXRlcmlhbCwgbmFtZTogc3RyaW5nLCBiaW5kaW5nOiBUZXh0dXJlQmluZGluZyk6IHZvaWQge1xuICBpZiAoIW1hdGVyaWFsLl9hbGxGaWVsZFZhcmlhYmxlcy5oYXMobmFtZSkpIHtcbiAgICB0aHJvdyBtaXNzaW5nUGFyYW1FcnJvcihtYXRlcmlhbCwgbmFtZSk7XG4gIH1cbiAgLy8gVmFsaWRhdGVkIGJlZm9yZSBhbnl0aGluZyBpcyBib3VuZDogYW4gaW52YWxpZCBiaW5kaW5nIG11c3QgbGVhdmUgdGhlIHByZXZpb3VzIG9uZSBpbiBwbGFjZS5cbiAgY29uc3QgW3RleHR1cmUsIHNhbXBsZXJdID1cbiAgICBiaW5kaW5nIGluc3RhbmNlb2YgQWJzdHJhY3RUZXh0dXJlXG4gICAgICA/IGNoZWNrVGV4dHVyZUJpbmRpbmcobWF0ZXJpYWwsIG5hbWUsIGJpbmRpbmcsIHVuZGVmaW5lZClcbiAgICAgIDogY2hlY2tUZXh0dXJlQmluZGluZyhcbiAgICAgICAgICBtYXRlcmlhbCxcbiAgICAgICAgICBuYW1lLFxuICAgICAgICAgIChiaW5kaW5nIGFzIHsgdGV4dHVyZT86IHVua25vd24gfSB8IG51bGwgfCB1bmRlZmluZWQpPy50ZXh0dXJlLFxuICAgICAgICAgIChiaW5kaW5nIGFzIHsgc2FtcGxlcj86IHVua25vd24gfSB8IG51bGwgfCB1bmRlZmluZWQpPy5zYW1wbGVyXG4gICAgICAgICk7XG4gIG1hdGVyaWFsLl9zZXRUZXh0dXJlQmluZGluZyhuYW1lLCB0ZXh0dXJlLCBzYW1wbGVyKTtcbn1cblxuLyoqIFRoZSBmaWVsZHMgb2YgYSB7QGxpbmsgVGV4dHVyZUluZm9QYXRjaH0uICovXG5jb25zdCBURVhUVVJFX0lORk9fRklFTERTX0xJU1QgPSBbJ3RleHR1cmUnLCAnc2FtcGxlcicsICd0ZXhDb29yZCcsICdvZmZzZXQnLCAnc2NhbGUnLCAncm90YXRpb24nXSBhcyBjb25zdDtcbmNvbnN0IFRFWFRVUkVfSU5GT19GSUVMRFMgPSBuZXcgU2V0PHN0cmluZz4oVEVYVFVSRV9JTkZPX0ZJRUxEU19MSVNUKTtcblxuLyoqIFRoZSBtZW1iZXIgZmllbGRzIG9mIGEgdGV4dHVyZSdzIGdsVEYgYHRleHR1cmVJbmZvYCwgd2l0aCB0aGVpciBwYXJhbWV0ZXIga2luZHMuICovXG5jb25zdCBURVhUVVJFX0lORk9fTUVNQkVSUyA9IFtcbiAgWyd0ZXhDb29yZCcsICdpMzInXSxcbiAgWydvZmZzZXQnLCAndmVjMiddLFxuICBbJ3NjYWxlJywgJ3ZlYzInXSxcbiAgWydyb3RhdGlvbicsICdmMzInXSxcbl0gYXMgY29uc3Q7XG5cbi8qKlxuICogU2V0cyBhIHRleHR1cmUgd2l0aCBhIGdsVEYgYHRleHR1cmVJbmZvYCBmcm9tIGEge0BsaW5rIFRleHR1cmVJbmZvVmFsdWV9OiBiaW5kcyBhIGdpdmVuIHRleHR1cmUgKHdpdGggdGhlIGdpdmVuXG4gKiBzYW1wbGVyLCBvciBhIHNoYXJlZCBsaW5lYXIsIHJlcGVhdGluZyBvbmUpLCByZWJpbmRzIHRoZSBjdXJyZW50IHRleHR1cmUgd2l0aCBhIHNhbXBsZXIgZ2l2ZW4gYWxvbmUsIGFuZCB3cml0ZXNcbiAqIHRoZSBnaXZlbiBtZW1iZXIgZmllbGRzLiBFdmVyeXRoaW5nIGlzIHZhbGlkYXRlZCBiZWZvcmUgYW55dGhpbmcgaXMgd3JpdHRlbi5cbiAqL1xuZnVuY3Rpb24gc2V0VGV4dHVyZUluZm8obWF0ZXJpYWw6IE1hdGVyaWFsLCBuYW1lczogVGV4dHVyZUluZm9QYXJhbU5hbWVzLCB2YWx1ZTogdW5rbm93bik6IHZvaWQge1xuICBpZiAoIW1hdGVyaWFsLl9hbGxGaWVsZFZhcmlhYmxlcy5oYXMobmFtZXMudGV4dHVyZSkpIHtcbiAgICB0aHJvdyBtaXNzaW5nUGFyYW1FcnJvcihtYXRlcmlhbCwgbmFtZXMudGV4dHVyZSk7XG4gIH1cbiAgaWYgKHZhbHVlIGluc3RhbmNlb2YgQWJzdHJhY3RUZXh0dXJlKSB7XG4gICAgc2V0VGV4dHVyZVBhcmFtKG1hdGVyaWFsLCBuYW1lcy50ZXh0dXJlLCB2YWx1ZSk7XG4gICAgcmV0dXJuO1xuICB9XG4gIGlmICh2YWx1ZSA9PSBudWxsIHx8IHR5cGVvZiB2YWx1ZSAhPT0gJ29iamVjdCcpIHtcbiAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxuICAgICAgYFRoZSB0ZXh0dXJlIHBhcmFtZXRlciAnJHtuYW1lcy50ZXh0dXJlfScgbmVlZHMgYSB0ZXh0dXJlIG9yIHsgdGV4dHVyZT8sIHNhbXBsZXI/LCB0ZXhDb29yZD8sIG9mZnNldD8sIHNjYWxlPywgcm90YXRpb24/IH0uYFxuICAgICk7XG4gIH1cbiAgZm9yIChjb25zdCBrZXkgb2YgT2JqZWN0LmtleXModmFsdWUpKSB7XG4gICAgaWYgKCFURVhUVVJFX0lORk9fRklFTERTLmhhcyhrZXkpKSB7XG4gICAgICB0aHJvdyBuZXcgVHlwZUVycm9yKFxuICAgICAgICBgVGhlIHRleHR1cmUgcGFyYW1ldGVyICcke25hbWVzLnRleHR1cmV9JyBoYXMgbm8gZmllbGQgJyR7a2V5fScgKHRleHR1cmUsIHNhbXBsZXIsIHRleENvb3JkLCBvZmZzZXQsIHNjYWxlLCByb3RhdGlvbikuYFxuICAgICAgKTtcbiAgICB9XG4gIH1cbiAgY29uc3QgcGF0Y2ggPSB2YWx1ZSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgLy8gRmllbGRzIGFyZSByZWFkIHRocm91Z2ggcHJvcGVydHkgYWNjZXNzLCBzbyB0aGF0IGEgVGV4dHVyZUluZm9WaWV3IChwcm90b3R5cGUgYWNjZXNzb3JzKSBpcyBhIHBhdGNoIHRvby4gQW5cbiAgLy8gZW1wdHkgcGF0Y2ggaXMgcmVqZWN0ZWQ6IGl0IGlzIGFsbW9zdCBhbHdheXMgYSBzcHJlYWQgVGV4dHVyZUluZm9WaWV3LCB3aGljaCBoYXMgbm8gb3duIHByb3BlcnRpZXMuXG4gIGlmIChURVhUVVJFX0lORk9fRklFTERTX0xJU1QuZXZlcnkoZmllbGQgPT4gcGF0Y2hbZmllbGRdID09PSB1bmRlZmluZWQpKSB7XG4gICAgdGhyb3cgbmV3IFR5cGVFcnJvcihcbiAgICAgIGBUaGUgdGV4dHVyZSBwYXJhbWV0ZXIgJyR7bmFtZXMudGV4dHVyZX0nIHdhcyBnaXZlbiBubyBmaWVsZCB0byBjaGFuZ2U7IGEgVGV4dHVyZUluZm9WaWV3IGhhcyBubyBvd24gcHJvcGVydGllcywgc28gY29weSBpdHMgZmllbGRzIGluc3RlYWQgb2Ygc3ByZWFkaW5nIGl0LmBcbiAgICApO1xuICB9XG4gIGxldCBiaW5kaW5nOiBbQWJzdHJhY3RUZXh0dXJlLCBTYW1wbGVyXSB8IHVuZGVmaW5lZDtcbiAgaWYgKHBhdGNoLnRleHR1cmUgIT09IHVuZGVmaW5lZCkge1xuICAgIGJpbmRpbmcgPSBjaGVja1RleHR1cmVCaW5kaW5nKG1hdGVyaWFsLCBuYW1lcy50ZXh0dXJlLCBwYXRjaC50ZXh0dXJlLCBwYXRjaC5zYW1wbGVyKTtcbiAgfSBlbHNlIGlmIChwYXRjaC5zYW1wbGVyICE9PSB1bmRlZmluZWQpIHtcbiAgICBjb25zdCBjdXJyZW50ID0gbWF0ZXJpYWwuX2FsbEZpZWxkVmFyaWFibGVzLmdldChuYW1lcy50ZXh0dXJlKSEudmFsdWVbMV07XG4gICAgYmluZGluZyA9IGNoZWNrVGV4dHVyZUJpbmRpbmcobWF0ZXJpYWwsIG5hbWVzLnRleHR1cmUsIGN1cnJlbnQsIHBhdGNoLnNhbXBsZXIpO1xuICB9XG4gIGNvbnN0IHdyaXRlczogW0Zsb2F0MzJBcnJheSB8IEludDMyQXJyYXksIEFycmF5TGlrZTxudW1iZXI+XVtdID0gW107XG4gIGZvciAoY29uc3QgW2ZpZWxkLCBraW5kXSBvZiBURVhUVVJFX0lORk9fTUVNQkVSUykge1xuICAgIGNvbnN0IGZpZWxkVmFsdWUgPSBwYXRjaFtmaWVsZF07XG4gICAgaWYgKGZpZWxkVmFsdWUgPT09IHVuZGVmaW5lZCkge1xuICAgICAgY29udGludWU7XG4gICAgfVxuICAgIGNvbnN0IHZhcmlhYmxlID0gZ2V0VmFyaWFibGUobWF0ZXJpYWwsIG5hbWVzW2ZpZWxkXSk7XG4gICAgaWYgKHZhcmlhYmxlID09IG51bGwpIHtcbiAgICAgIHRocm93IG1pc3NpbmdQYXJhbUVycm9yKG1hdGVyaWFsLCBuYW1lc1tmaWVsZF0pO1xuICAgIH1cbiAgICBjb25zdCB0YXJnZXQgPSB2YXJpYWJsZS52YWx1ZS5fdiBhcyBGbG9hdDMyQXJyYXkgfCBJbnQzMkFycmF5O1xuICAgIHdyaXRlcy5wdXNoKFt0YXJnZXQsIGNoZWNrVmFsdWUodGFyZ2V0LCBraW5kLCBmaWVsZFZhbHVlKV0pO1xuICB9XG4gIGlmIChiaW5kaW5nICE9IG51bGwpIHtcbiAgICBtYXRlcmlhbC5fc2V0VGV4dHVyZUJpbmRpbmcobmFtZXMudGV4dHVyZSwgYmluZGluZ1swXSwgYmluZGluZ1sxXSk7XG4gIH1cbiAgbGV0IGNoYW5nZWQgPSBmYWxzZTtcbiAgZm9yIChjb25zdCBbdGFyZ2V0LCBlbGVtZW50c10gb2Ygd3JpdGVzKSB7XG4gICAgY2hhbmdlZCA9IHN0b3JlRWxlbWVudHModGFyZ2V0LCBlbGVtZW50cykgfHwgY2hhbmdlZDtcbiAgfVxuICBpZiAoY2hhbmdlZCkge1xuICAgIG1hdGVyaWFsLl9ub3RpZnlQYXJhbWV0ZXJWYWx1ZUNoYW5nZWQoKTtcbiAgfVxufVxuXG4vKiogVGhlIGltcGxlbWVudGF0aW9uIG9mIHtAbGluayBUZXh0dXJlSW5mb1ZpZXd9OiBhY2Nlc3NvcnMgb3ZlciB0aGUgbWF0ZXJpYWwncyBwYXJhbWV0ZXJzLCBjcmVhdGVkIG9uIGFjY2Vzcy4gKi9cbmNsYXNzIFRleHR1cmVJbmZvVmlld0ltcGwge1xuICBkZWNsYXJlIHJlYWRvbmx5IF9tYXRlcmlhbDogTWF0ZXJpYWw7XG4gIGRlY2xhcmUgcmVhZG9ubHkgX25hbWVzOiBUZXh0dXJlSW5mb1BhcmFtTmFtZXM7XG4gIGNvbnN0cnVjdG9yKG1hdGVyaWFsOiBNYXRlcmlhbCwgbmFtZXM6IFRleHR1cmVJbmZvUGFyYW1OYW1lcykge1xuICAgIC8vIE5vdCBlbnVtZXJhYmxlLCBzbyB0aGF0IHRoZSB2aWV3IGhhcyBubyBvd24ga2V5cyBhbmQgY2FuIGJlIGdpdmVuIHRvIHNldFBhcmFtIGFzIGEgcGF0Y2guXG4gICAgT2JqZWN0LmRlZmluZVByb3BlcnR5KHRoaXMsICdfbWF0ZXJpYWwnLCB7IHZhbHVlOiBtYXRlcmlhbCB9KTtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkodGhpcywgJ19uYW1lcycsIHsgdmFsdWU6IG5hbWVzIH0pO1xuICAgIE9iamVjdC5mcmVlemUodGhpcyk7XG4gIH1cbiAgZ2V0IHRleHR1cmUoKSB7XG4gICAgcmV0dXJuIGdldFZhcmlhYmxlKHRoaXMuX21hdGVyaWFsLCB0aGlzLl9uYW1lcy50ZXh0dXJlKT8udmFsdWVbMV07XG4gIH1cbiAgZ2V0IHNhbXBsZXIoKSB7XG4gICAgcmV0dXJuIGdldFZhcmlhYmxlKHRoaXMuX21hdGVyaWFsLCB0aGlzLl9uYW1lcy50ZXh0dXJlKT8udmFsdWVbMl07XG4gIH1cbiAgZ2V0IHRleENvb3JkKCkge1xuICAgIHJldHVybiByZWFkUGFyYW0odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLnRleENvb3JkLCAnaTMyJyk7XG4gIH1cbiAgc2V0IHRleENvb3JkKHZhbHVlOiB1bmtub3duKSB7XG4gICAgc2V0VGV4dHVyZUluZm8odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLCB7IHRleENvb3JkOiB2YWx1ZSB9KTtcbiAgfVxuICBnZXQgb2Zmc2V0KCkge1xuICAgIHJldHVybiByZWFkUGFyYW0odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLm9mZnNldCwgJ3ZlYzInKTtcbiAgfVxuICBzZXQgb2Zmc2V0KHZhbHVlOiB1bmtub3duKSB7XG4gICAgc2V0VGV4dHVyZUluZm8odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLCB7IG9mZnNldDogdmFsdWUgfSk7XG4gIH1cbiAgZ2V0IHNjYWxlKCkge1xuICAgIHJldHVybiByZWFkUGFyYW0odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLnNjYWxlLCAndmVjMicpO1xuICB9XG4gIHNldCBzY2FsZSh2YWx1ZTogdW5rbm93bikge1xuICAgIHNldFRleHR1cmVJbmZvKHRoaXMuX21hdGVyaWFsLCB0aGlzLl9uYW1lcywgeyBzY2FsZTogdmFsdWUgfSk7XG4gIH1cbiAgZ2V0IHJvdGF0aW9uKCkge1xuICAgIHJldHVybiByZWFkUGFyYW0odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLnJvdGF0aW9uLCAnZjMyJyk7XG4gIH1cbiAgc2V0IHJvdGF0aW9uKHZhbHVlOiB1bmtub3duKSB7XG4gICAgc2V0VGV4dHVyZUluZm8odGhpcy5fbWF0ZXJpYWwsIHRoaXMuX25hbWVzLCB7IHJvdGF0aW9uOiB2YWx1ZSB9KTtcbiAgfVxufVxuXG5mdW5jdGlvbiByZWFkVGV4dHVyZUluZm8obWF0ZXJpYWw6IE1hdGVyaWFsLCBuYW1lczogVGV4dHVyZUluZm9QYXJhbU5hbWVzKTogVGV4dHVyZUluZm9WaWV3IHwgdW5kZWZpbmVkIHtcbiAgaWYgKCFtYXRlcmlhbC5fYWxsRmllbGRWYXJpYWJsZXMuaGFzKG5hbWVzLnRleHR1cmUpKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuICByZXR1cm4gbmV3IFRleHR1cmVJbmZvVmlld0ltcGwobWF0ZXJpYWwsIG5hbWVzKSBhcyB1bmtub3duIGFzIFRleHR1cmVJbmZvVmlldztcbn1cblxuLyoqXG4gKiBSZWFkcyBhIHBhcmFtZXRlciBvZiBhIG1hdGVyaWFsIHRocm91Z2ggaXRzIGhhbmRsZS4gVmVjdG9ycyBhbmQgbWF0cmljZXMgYXJlIHJldHVybmVkIGFzIHJlYWQtb25seSB2aWV3cyBvZiB0aGVcbiAqIG1hdGVyaWFsJ3MgbWVtb3J5OyB0aGV5IGNoYW5nZSB3aGVuIHRoZSBwYXJhbWV0ZXIgaXMgc2V0LiBBIHRleHR1cmUgd2l0aCBhIGdsVEYgYHRleHR1cmVJbmZvYCBpcyByZXR1cm5lZCBhcyBhXG4gKiBsaXZlIHtAbGluayBUZXh0dXJlSW5mb1ZpZXd9LlxuICpcbiAqIEBwYXJhbSBtYXRlcmlhbCAtIEEgbWF0ZXJpYWwgb2YgdGhlIGhhbmRsZSdzIG1hdGVyaWFsIHR5cGVcbiAqIEBwYXJhbSBoYW5kbGUgLSBUaGUgcGFyYW1ldGVyXG4gKiBAcmV0dXJucyBUaGUgdmFsdWUsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBtYXRlcmlhbCBkb2VzIG5vdCBoYXZlIHRoZSBwYXJhbWV0ZXJcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGdldFBhcmFtPEsgZXh0ZW5kcyBUZXh0dXJlUGFyYW1LaW5kPihcbiAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICBoYW5kbGU6IFRleHR1cmVJbmZvUGFyYW1IYW5kbGU8Sz5cbik6IFRleHR1cmVJbmZvVmlldyB8IHVuZGVmaW5lZDtcbmV4cG9ydCBmdW5jdGlvbiBnZXRQYXJhbTxLIGV4dGVuZHMgUGFyYW1LaW5kPihtYXRlcmlhbDogTWF0ZXJpYWwsIGhhbmRsZTogUGFyYW1IYW5kbGU8Sz4pOiBQYXJhbVJlYWRPZjxLPiB8IHVuZGVmaW5lZDtcbmV4cG9ydCBmdW5jdGlvbiBnZXRQYXJhbShtYXRlcmlhbDogTWF0ZXJpYWwsIGhhbmRsZTogUGFyYW1IYW5kbGUpOiB1bmtub3duIHtcbiAgY2hlY2tIYW5kbGUobWF0ZXJpYWwsIGhhbmRsZSk7XG4gIGlmICgoaGFuZGxlIGFzIEhhbmRsZUludGVybmFsKS50ZXh0dXJlSW5mbykge1xuICAgIHJldHVybiByZWFkVGV4dHVyZUluZm8obWF0ZXJpYWwsIChoYW5kbGUgYXMgSGFuZGxlSW50ZXJuYWwpLl90eXBlLl9nZXRUZXh0dXJlSW5mbyhoYW5kbGUubmFtZSkhKTtcbiAgfVxuICByZXR1cm4gcmVhZFBhcmFtKG1hdGVyaWFsLCBoYW5kbGUubmFtZSwgaGFuZGxlLmtpbmQpO1xufVxuXG5mdW5jdGlvbiByZWFkUGFyYW0obWF0ZXJpYWw6IE1hdGVyaWFsLCBuYW1lOiBzdHJpbmcsIGtpbmQ6IFBhcmFtS2luZCk6IHVua25vd24ge1xuICBjb25zdCB2YXJpYWJsZSA9IGdldFZhcmlhYmxlKG1hdGVyaWFsLCBuYW1lKTtcbiAgaWYgKHZhcmlhYmxlID09IG51bGwpIHtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG4gIGlmIChpc1RleHR1cmVQYXJhbUtpbmQoa2luZCkpIHtcbiAgICByZXR1cm4geyB0ZXh0dXJlOiB2YXJpYWJsZS52YWx1ZVsxXSwgc2FtcGxlcjogdmFyaWFibGUudmFsdWVbMl0gfTtcbiAgfVxuICBzd2l0Y2ggKGtpbmQpIHtcbiAgICBjYXNlICdmMzInOlxuICAgIGNhc2UgJ2kzMic6XG4gICAgY2FzZSAndTMyJzpcbiAgICAgIHJldHVybiB2YXJpYWJsZS52YWx1ZS5fdlswXTtcbiAgICBjYXNlICdib29sJzpcbiAgICAgIHJldHVybiB2YXJpYWJsZS52YWx1ZS5fdlswXSAhPT0gMDtcbiAgICBjYXNlICdmMzJbXSc6XG4gICAgY2FzZSAnaTMyW10nOlxuICAgIGNhc2UgJ21hdDRbXSc6XG4gICAgICByZXR1cm4gdmFyaWFibGUudmFsdWUuX3Y7XG4gICAgZGVmYXVsdDpcbiAgICAgIHJldHVybiB2YXJpYWJsZS52YWx1ZTtcbiAgfVxufVxuXG4vKiogV2h5IHtAbGluayBzZXRQYXJhbUJ5TmFtZX0gY291bGQgbm90IHNldCBhIHBhcmFtZXRlci4gKi9cbmV4cG9ydCB0eXBlIFNldFBhcmFtRXJyb3IgPSB7XG4gIC8qKlxuICAgKiAtIGBVbmtub3duUGFyYW1gOiBuZWl0aGVyIHRoZSBtYXRlcmlhbCBub3IgaXRzIG1hdGVyaWFsIHR5cGUgaGFzIGEgcGFyYW1ldGVyIG9mIHRoaXMgbmFtZVxuICAgKiAtIGBBYnNlbnRgOiB0aGUgbWF0ZXJpYWwgdHlwZSBkZWNsYXJlcyB0aGUgcGFyYW1ldGVyLCBidXQgZm9yIGEgZGlzYWJsZWQgZmVhdHVyZSBvciBmb3IgYW5vdGhlciBiYWNrZW5kXG4gICAqIC0gYFR5cGVNaXNtYXRjaGA6IHRoZSB2YWx1ZSBkb2VzIG5vdCBmaXQgdGhlIHBhcmFtZXRlclxuICAgKi9cbiAgcmVhZG9ubHkga2luZDogJ1Vua25vd25QYXJhbScgfCAnQWJzZW50JyB8ICdUeXBlTWlzbWF0Y2gnO1xuICByZWFkb25seSBuYW1lOiBzdHJpbmc7XG59O1xuXG4vKipcbiAqIFNldHMgYSBwYXJhbWV0ZXIgYnkgaXRzIG5hbWUsIGZvciBjYWxsZXJzIHRoYXQgZ2V0IHRoZSBuYW1lIGF0IHJ1biB0aW1lIChhbiBlZGl0b3IsIGEgZ2xURiBgS0hSX2FuaW1hdGlvbl9wb2ludGVyYFxuICogdGFyZ2V0KSBvciBkbyBub3Qga25vdyB0aGUgbWF0ZXJpYWwncyB0eXBlIChhbnkgbWF0ZXJpYWwgb2YgYSBwcmltaXRpdmUpLiBJdCByZXBsYWNlcyBgTWF0ZXJpYWwuc2V0UGFyYW1ldGVyYCBhbmRcbiAqIGBNYXRlcmlhbC5zZXRUZXh0dXJlUGFyYW1ldGVyYC4gVW5saWtlIHtAbGluayBzZXRQYXJhbX0sIGl0IHJlcG9ydHMgYSBmYWlsdXJlIGFzIGEgcmVzdWx0IGluc3RlYWQgb2YgdGhyb3dpbmcsIHNvIGFcbiAqIGNhbGxlciB0aGF0IGlnbm9yZXMgdGhlIHJlc3VsdCBza2lwcyB0aGUgbWF0ZXJpYWxzIHdpdGhvdXQgdGhlIHBhcmFtZXRlciwgYXMgYHNldFBhcmFtZXRlcmAgZGlkLlxuICpcbiAqIERpZmZlcmVuY2VzIGZyb20gdGhlIHR5cGVkIEFQSSwgZm9yIGNvZGUgdGhhdCB1c2VkIGBzZXRQYXJhbWV0ZXJgOlxuICogLSBJdCBhbHNvIHNldHMgdGhlIHBhcmFtZXRlcnMgdGhlIGVuZ2luZSBvd25zICh3aGljaCB0aGUgZW5naW5lIG92ZXJ3cml0ZXMgd2hlbiBpdCBkcmF3cykuXG4gKiAtIEEgYGJvb2xgIHBhcmFtZXRlciBhbHNvIHRha2VzIGEgbnVtYmVyIChub24temVybyBpcyB0cnVlKSwgYW5kIGEgbnVtYmVyIHBhcmFtZXRlciBhIGJvb2xlYW4gKDEgb3IgMCkgb3IgYSBgU2NhbGFyYC5cbiAqIC0gQSBtYXRlcmlhbCB3aXRob3V0IGEgc2NoZW1hIChub2RlLWJhc2VkIG1hdGVyaWFscyksIGFuZCBhIHBhcmFtZXRlciB0aGUgbWF0ZXJpYWwgaGFzIGJ1dCBpdHMgc2NoZW1hIGRvZXMgbm90XG4gKiAgIGRlY2xhcmUgKGEgdW5pZm9ybSBvZiBhIHNoYWRlciBjaHVuayksIGFyZSB3cml0dGVuIGFzIGBzZXRQYXJhbWV0ZXJgIGRpZCwgd2l0aG91dCB0aGUgdHlwZSBjaGVja3MuXG4gKiAtIEEgdGV4dHVyZSBwYXJhbWV0ZXIgdGFrZXMgYSB0ZXh0dXJlIG9yIGB7IHRleHR1cmUsIHNhbXBsZXIgfWAgKGEgdGV4dHVyZSB3aXRoIGEgZ2xURiBgdGV4dHVyZUluZm9gIGFsc28gdGhlXG4gKiAgIGZpZWxkcyBvZiBhIHtAbGluayBUZXh0dXJlSW5mb1BhdGNofSk7IGl0IGRvZXMgbm90IGNoYW5nZSB0aGUgYWxwaGEgbW9kZSAoYHNldFRleHR1cmVQYXJhbWV0ZXJgIHNldCBgQmxlbmRgIGZvciBhXG4gKiAgIHRyYW5zcGFyZW50IGJhc2UgY29sb3IgdGV4dHVyZSkuXG4gKlxuICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsXG4gKiBAcGFyYW0gbmFtZSAtIFRoZSBwYXJhbWV0ZXIgbmFtZVxuICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlXG4gKiBAcmV0dXJucyBPaywgb3IgRXJyIHdpdGggYSB7QGxpbmsgU2V0UGFyYW1FcnJvcn1cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsOiBNYXRlcmlhbCwgbmFtZTogc3RyaW5nLCB2YWx1ZTogdW5rbm93bik6IFJlc3VsdDx2b2lkLCBTZXRQYXJhbUVycm9yPiB7XG4gIGNvbnN0IGZhaWwgPSAoa2luZDogU2V0UGFyYW1FcnJvclsna2luZCddLCBtZXNzYWdlOiBzdHJpbmcpID0+XG4gICAgbmV3IEVycjx2b2lkLCBTZXRQYXJhbUVycm9yPih7IG1lc3NhZ2UsIGVycm9yOiB7IGtpbmQsIG5hbWUgfSB9KTtcbiAgY29uc3QgdHlwZSA9IG1hdGVyaWFsLl9tYXRlcmlhbFR5cGU7XG4gIGNvbnN0IGRlZiA9IHR5cGUgIT0gbnVsbCAmJiBPYmplY3QuaGFzT3duKHR5cGUuc2NoZW1hLnBhcmFtcywgbmFtZSkgPyB0eXBlLnNjaGVtYS5wYXJhbXNbbmFtZV0gOiB1bmRlZmluZWQ7XG4gIGNvbnN0IGluZm8gPSBtYXRlcmlhbC5fYWxsRmllbGRzSW5mby5nZXQobmFtZSk7XG4gIGlmIChpbmZvID09IG51bGwpIHtcbiAgICBpZiAoZGVmICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWlsKCdBYnNlbnQnLCBtaXNzaW5nUGFyYW1FcnJvcihtYXRlcmlhbCwgbmFtZSkubWVzc2FnZSk7XG4gICAgfVxuICAgIHJldHVybiBmYWlsKFxuICAgICAgJ1Vua25vd25QYXJhbScsXG4gICAgICB0eXBlICE9IG51bGxcbiAgICAgICAgPyBgVGhlIG1hdGVyaWFsIHR5cGUgJyR7dHlwZS5uYW1lfScgaGFzIG5vIHBhcmFtZXRlciAnJHtuYW1lfScuYFxuICAgICAgICA6IGBUaGUgbWF0ZXJpYWwgJyR7bWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZX0nIGhhcyBubyBwYXJhbWV0ZXIgJyR7bmFtZX0nLmBcbiAgICApO1xuICB9XG4gIHRyeSB7XG4gICAgY29uc3QgdGV4dHVyZUluZm8gPSB0eXBlPy5fZ2V0VGV4dHVyZUluZm8obmFtZSk7XG4gICAgaWYgKHRleHR1cmVJbmZvICE9IG51bGwpIHtcbiAgICAgIHNldFRleHR1cmVJbmZvKG1hdGVyaWFsLCB0ZXh0dXJlSW5mbywgdmFsdWUpO1xuICAgIH0gZWxzZSBpZiAoQ29tcG9zaXRpb25UeXBlLmlzVGV4dHVyZShpbmZvLmNvbXBvc2l0aW9uVHlwZSkpIHtcbiAgICAgIHNldFRleHR1cmVQYXJhbShtYXRlcmlhbCwgbmFtZSwgdmFsdWUgYXMgVGV4dHVyZUJpbmRpbmcpO1xuICAgIH0gZWxzZSBpZiAoZGVmID09IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsLl9zZXRQYXJhbWV0ZXJWYWx1ZShuYW1lLCB2YWx1ZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHZhcmlhYmxlID0gZ2V0VmFyaWFibGUobWF0ZXJpYWwsIG5hbWUpITtcbiAgICAgIGlmICh3cml0ZVZhbHVlKHZhcmlhYmxlLnZhbHVlLl92IGFzIEZsb2F0MzJBcnJheSB8IEludDMyQXJyYXksIGRlZi5raW5kLCB0b1R5cGVkVmFsdWUoZGVmLmtpbmQsIHZhbHVlKSkpIHtcbiAgICAgICAgbWF0ZXJpYWwuX25vdGlmeVBhcmFtZXRlclZhbHVlQ2hhbmdlZCgpO1xuICAgICAgfVxuICAgIH1cbiAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICBpZiAoZXJyb3IgaW5zdGFuY2VvZiBUeXBlRXJyb3IpIHtcbiAgICAgIHJldHVybiBmYWlsKCdUeXBlTWlzbWF0Y2gnLCBlcnJvci5tZXNzYWdlKTtcbiAgICB9XG4gICAgdGhyb3cgZXJyb3I7XG4gIH1cbiAgcmV0dXJuIG5ldyBPazx2b2lkLCBTZXRQYXJhbUVycm9yPih1bmRlZmluZWQpO1xufVxuXG4vKipcbiAqIFJlYWRzIGEgcGFyYW1ldGVyIGJ5IGl0cyBuYW1lLCBmb3IgY2FsbGVycyB0aGF0IGdldCB0aGUgbmFtZSBhdCBydW4gdGltZSBvciBkbyBub3Qga25vdyB0aGUgbWF0ZXJpYWwncyB0eXBlLiBJdFxuICogcmVwbGFjZXMgYE1hdGVyaWFsLmdldFBhcmFtZXRlcmAgYW5kIGBNYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyYCwgYW5kIHJldHVybnMgd2hhdCBgbWF0ZXJpYWwucGFyYW1zLjxuYW1lPmBcbiAqIHJldHVybnM6XG4gKiAtIGEgbnVtYmVyIGZvciBhIG51bWJlciBwYXJhbWV0ZXIsIGEgYm9vbGVhbiBmb3IgYSBib29sIHBhcmFtZXRlcjtcbiAqIC0gYSByZWFkLW9ubHkgdmlldyBvZiB0aGUgbWF0ZXJpYWwncyBtZW1vcnkgZm9yIGEgdmVjdG9yIG9yIG1hdHJpeCAodGhlIG1hdGggb2JqZWN0KSBhbmQgZm9yIGFuIGFycmF5ICh0aGUgdHlwZWRcbiAqICAgYXJyYXkpOyBpdCBjaGFuZ2VzIHdoZW4gdGhlIHBhcmFtZXRlciBpcyBzZXQ7XG4gKiAtIGB7IHRleHR1cmUsIHNhbXBsZXIgfWAgZm9yIGEgdGV4dHVyZSBwYXJhbWV0ZXIsIGFuZCBhIGxpdmUge0BsaW5rIFRleHR1cmVJbmZvVmlld30gZm9yIGEgdGV4dHVyZSB3aXRoIGEgZ2xURlxuICogICBgdGV4dHVyZUluZm9gLlxuICpcbiAqIEEgcGFyYW1ldGVyIHRoZSBtYXRlcmlhbCdzIHNjaGVtYSBkb2VzIG5vdCBkZWNsYXJlIChhIG1hdGVyaWFsIHdpdGhvdXQgYSBzY2hlbWEsIGEgdW5pZm9ybSBvZiBhIHNoYWRlciBjaHVuaykgaXNcbiAqIHJlYWQgZnJvbSBpdHMgdmFsdWUgb2JqZWN0OiBhIHNjYWxhciBhcyBhIG51bWJlciAoYSBib29sZWFuIGZvciBhIGJvb2wpLCB0aGUgb3RoZXJzIGFzIHRoZSB2YWx1ZSBvYmplY3QuXG4gKlxuICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsXG4gKiBAcGFyYW0gbmFtZSAtIFRoZSBwYXJhbWV0ZXIgbmFtZVxuICogQHJldHVybnMgVGhlIHZhbHVlLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgbWF0ZXJpYWwgZG9lcyBub3QgaGF2ZSB0aGUgcGFyYW1ldGVyXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXRQYXJhbUJ5TmFtZShtYXRlcmlhbDogTWF0ZXJpYWwsIG5hbWU6IHN0cmluZyk6IHVua25vd24ge1xuICBjb25zdCBpbmZvID0gbWF0ZXJpYWwuX2FsbEZpZWxkc0luZm8uZ2V0KG5hbWUpO1xuICBpZiAoaW5mbyA9PSBudWxsKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuICBjb25zdCB0eXBlID0gbWF0ZXJpYWwuX21hdGVyaWFsVHlwZTtcbiAgY29uc3QgdGV4dHVyZUluZm8gPSB0eXBlPy5fZ2V0VGV4dHVyZUluZm8obmFtZSk7XG4gIGlmICh0ZXh0dXJlSW5mbyAhPSBudWxsKSB7XG4gICAgcmV0dXJuIHJlYWRUZXh0dXJlSW5mbyhtYXRlcmlhbCwgdGV4dHVyZUluZm8pO1xuICB9XG4gIGlmICh0eXBlICE9IG51bGwgJiYgT2JqZWN0Lmhhc093bih0eXBlLnNjaGVtYS5wYXJhbXMsIG5hbWUpKSB7XG4gICAgcmV0dXJuIHJlYWRQYXJhbShtYXRlcmlhbCwgbmFtZSwgdHlwZS5zY2hlbWEucGFyYW1zW25hbWVdLmtpbmQpO1xuICB9XG4gIGNvbnN0IHZhcmlhYmxlID0gZ2V0VmFyaWFibGUobWF0ZXJpYWwsIG5hbWUpO1xuICBpZiAodmFyaWFibGUgPT0gbnVsbCkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cbiAgaWYgKENvbXBvc2l0aW9uVHlwZS5pc1RleHR1cmUoaW5mby5jb21wb3NpdGlvblR5cGUpKSB7XG4gICAgcmV0dXJuIHsgdGV4dHVyZTogdmFyaWFibGUudmFsdWVbMV0sIHNhbXBsZXI6IHZhcmlhYmxlLnZhbHVlWzJdIH07XG4gIH1cbiAgaWYgKGluZm8uY29tcG9zaXRpb25UeXBlID09PSBDb21wb3NpdGlvblR5cGUuU2NhbGFyKSB7XG4gICAgY29uc3QgdmFsdWUgPSB2YXJpYWJsZS52YWx1ZS5fdlswXTtcbiAgICByZXR1cm4gaW5mby5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLkJvb2wgPyB2YWx1ZSAhPT0gMCA6IHZhbHVlO1xuICB9XG4gIHJldHVybiB2YXJpYWJsZS52YWx1ZTtcbn1cblxuLyoqXG4gKiBCaW5kcyBhbiBhbmltYXRlZCB2YWx1ZSAoYEFuaW1hdGVkU2NhbGFyYCwgYEFuaW1hdGVkVmVjdG9yMmAsIGBBbmltYXRlZFZlY3RvcjNgLCBgQW5pbWF0ZWRWZWN0b3I0YCxcbiAqIGBBbmltYXRlZFF1YXRlcm5pb25gIG9yIGBBbmltYXRlZFZlY3Rvck5gKSB0byBhIHBhcmFtZXRlcjogdGhlIGFuaW1hdGVkIHZhbHVlIHRoZW4gd3JpdGVzIGl0cyB2YWx1ZXMgaW50byB0aGVcbiAqIG1hdGVyaWFsJ3MgbWVtb3J5IHdoZW4gdGhlIGFuaW1hdGlvbiBldmFsdWF0ZXMgaXQuIEl0IHJlcGxhY2VzIHBhc3NpbmcgYW4gYW5pbWF0ZWQgdmFsdWUgdG9cbiAqIGBNYXRlcmlhbC5zZXRQYXJhbWV0ZXJgLlxuICpcbiAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbFxuICogQHBhcmFtIG5hbWUgLSBUaGUgcGFyYW1ldGVyIG5hbWVcbiAqIEBwYXJhbSB2YWx1ZSAtIFRoZSBhbmltYXRlZCB2YWx1ZVxuICogQHJldHVybnMgT2ssIG9yIEVyciB3aXRoIGEge0BsaW5rIFNldFBhcmFtRXJyb3J9OiBgVW5rbm93blBhcmFtYCBvciBgQWJzZW50YCB3aGVuIHRoZSBtYXRlcmlhbCBkb2VzIG5vdCBoYXZlIHRoZVxuICogICBwYXJhbWV0ZXIsIGBUeXBlTWlzbWF0Y2hgIGZvciBhbiBgSUFuaW1hdGVkVmFsdWVgIHRoYXQgaXMgbm90IG9uZSBvZiB0aGUgYnVpbHQtaW4gYW5pbWF0ZWQgdmFsdWVzICh0aGUgcmVuZGVyZXJzXG4gKiAgIHJlYWQgYSBwYXJhbWV0ZXIncyB2YWx1ZXMgZnJvbSB0aGUgbWF0aCBvYmplY3QgdGhlIGJ1aWx0LWluIG9uZXMgZXh0ZW5kKVxuICovXG5leHBvcnQgZnVuY3Rpb24gYmluZEFuaW1hdGVkVmFsdWUoXG4gIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgbmFtZTogc3RyaW5nLFxuICB2YWx1ZTogSUFuaW1hdGVkVmFsdWVcbik6IFJlc3VsdDx2b2lkLCBTZXRQYXJhbUVycm9yPiB7XG4gIGlmICghbWF0ZXJpYWwuX2lzQW5pbWF0ZWRWYWx1ZSh2YWx1ZSkpIHtcbiAgICByZXR1cm4gbmV3IEVycjx2b2lkLCBTZXRQYXJhbUVycm9yPih7XG4gICAgICBtZXNzYWdlOiBgVGhlIHZhbHVlIGJvdW5kIHRvICcke25hbWV9JyBpcyBub3Qgb25lIG9mIHRoZSBidWlsdC1pbiBhbmltYXRlZCB2YWx1ZXMgKEFuaW1hdGVkU2NhbGFyLCBBbmltYXRlZFZlY3RvcjIsIC4uLikuYCxcbiAgICAgIGVycm9yOiB7IGtpbmQ6ICdUeXBlTWlzbWF0Y2gnLCBuYW1lIH0sXG4gICAgfSk7XG4gIH1cbiAgaWYgKG1hdGVyaWFsLl9iaW5kQW5pbWF0ZWRWYWx1ZShuYW1lLCB2YWx1ZSkpIHtcbiAgICByZXR1cm4gbmV3IE9rPHZvaWQsIFNldFBhcmFtRXJyb3I+KHVuZGVmaW5lZCk7XG4gIH1cbiAgY29uc3QgdHlwZSA9IG1hdGVyaWFsLl9tYXRlcmlhbFR5cGU7XG4gIGNvbnN0IGlzRGVjbGFyZWQgPSB0eXBlICE9IG51bGwgJiYgT2JqZWN0Lmhhc093bih0eXBlLnNjaGVtYS5wYXJhbXMsIG5hbWUpO1xuICByZXR1cm4gbmV3IEVycjx2b2lkLCBTZXRQYXJhbUVycm9yPih7XG4gICAgbWVzc2FnZTogaXNEZWNsYXJlZFxuICAgICAgPyBtaXNzaW5nUGFyYW1FcnJvcihtYXRlcmlhbCwgbmFtZSkubWVzc2FnZVxuICAgICAgOiBgVGhlIG1hdGVyaWFsICcke21hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWV9JyBoYXMgbm8gcGFyYW1ldGVyICcke25hbWV9Jy5gLFxuICAgIGVycm9yOiB7IGtpbmQ6IGlzRGVjbGFyZWQgPyAnQWJzZW50JyA6ICdVbmtub3duUGFyYW0nLCBuYW1lIH0sXG4gIH0pO1xufVxuXG4vKipcbiAqIENvbnZlcnRzIHRoZSB2YWx1ZXMgYHNldFBhcmFtZXRlcmAgdG9vayBmb3IgYSBzY2FsYXIgcGFyYW1ldGVyIHRvIHR5cGVkIHZhbHVlczogYSBgU2NhbGFyYCAoaXRzIGZpcnN0IGVsZW1lbnQsXG4gKiB3aGF0ZXZlciB0aGUgbGVuZ3RoIG9mIGl0cyBiYWNraW5nIGFycmF5KSwgYSBudW1iZXIgZm9yIGEgYm9vbCAobm9uLXplcm8gaXMgdHJ1ZSkgYW5kIGEgYm9vbGVhbiBmb3IgYSBudW1iZXJcbiAqICgxIG9yIDApLiBPdGhlciBvYmplY3RzLCBzdWNoIGFzIHZlY3RvcnMsIGFyZSBsZWZ0IGFzIHRoZXkgYXJlIGFuZCByZWplY3RlZC5cbiAqL1xuZnVuY3Rpb24gdG9UeXBlZFZhbHVlKGtpbmQ6IFBhcmFtS2luZCwgdmFsdWU6IHVua25vd24pOiB1bmtub3duIHtcbiAgaWYgKGtpbmQgIT09ICdib29sJyAmJiBraW5kICE9PSAnZjMyJyAmJiBraW5kICE9PSAnaTMyJyAmJiBraW5kICE9PSAndTMyJykge1xuICAgIHJldHVybiB2YWx1ZTtcbiAgfVxuICBjb25zdCBzY2FsYXIgPSB2YWx1ZSBpbnN0YW5jZW9mIFNjYWxhcl8gPyB2YWx1ZS5fdlswXSA6IHZhbHVlO1xuICBpZiAoa2luZCA9PT0gJ2Jvb2wnKSB7XG4gICAgcmV0dXJuIHR5cGVvZiBzY2FsYXIgPT09ICdudW1iZXInID8gc2NhbGFyICE9PSAwIDogc2NhbGFyO1xuICB9XG4gIHJldHVybiB0eXBlb2Ygc2NhbGFyID09PSAnYm9vbGVhbicgPyAoc2NhbGFyID8gMSA6IDApIDogc2NhbGFyO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgdGhlIGNsYXNzIG9mIHRoZSBgcGFyYW1zYCBvYmplY3Qgb2YgYSBtYXRlcmlhbCB0eXBlOiBvbmUgYWNjZXNzb3IgcGVyIHBhcmFtZXRlciBvbiB0aGUgcHJvdG90eXBlLCBzbyBhXG4gKiBgcGFyYW1zYCBvYmplY3QgaG9sZHMgb25seSBpdHMgbWF0ZXJpYWwuXG4gKi9cbmZ1bmN0aW9uIGNyZWF0ZVBhcmFtc0NsYXNzKGhhbmRsZXM6IHJlYWRvbmx5IEhhbmRsZUludGVybmFsW10pIHtcbiAgY2xhc3MgTWF0ZXJpYWxQYXJhbXMge1xuICAgIGRlY2xhcmUgcmVhZG9ubHkgX21hdGVyaWFsOiBNYXRlcmlhbDtcbiAgICBjb25zdHJ1Y3RvcihtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICAgIC8vIE5vdCBlbnVtZXJhYmxlLCBzbyB0aGF0IGBmb3IuLi5pbmAgb3ZlciB0aGUgcGFyYW1zIGxpc3RzIHRoZSBwYXJhbWV0ZXJzIG9ubHkuXG4gICAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkodGhpcywgJ19tYXRlcmlhbCcsIHsgdmFsdWU6IG1hdGVyaWFsIH0pO1xuICAgICAgT2JqZWN0LnByZXZlbnRFeHRlbnNpb25zKHRoaXMpO1xuICAgIH1cbiAgfVxuICBmb3IgKGNvbnN0IGhhbmRsZSBvZiBoYW5kbGVzKSB7XG4gICAgY29uc3QgdGV4dHVyZUluZm8gPSBoYW5kbGUudGV4dHVyZUluZm8gPyBoYW5kbGUuX3R5cGUuX2dldFRleHR1cmVJbmZvKGhhbmRsZS5uYW1lKSA6IHVuZGVmaW5lZDtcbiAgICBPYmplY3QuZGVmaW5lUHJvcGVydHkoTWF0ZXJpYWxQYXJhbXMucHJvdG90eXBlLCBoYW5kbGUubmFtZSwge1xuICAgICAgZW51bWVyYWJsZTogdHJ1ZSxcbiAgICAgIGdldCh0aGlzOiBNYXRlcmlhbFBhcmFtcykge1xuICAgICAgICBpZiAodGV4dHVyZUluZm8gIT0gbnVsbCkge1xuICAgICAgICAgIHJldHVybiByZWFkVGV4dHVyZUluZm8odGhpcy5fbWF0ZXJpYWwsIHRleHR1cmVJbmZvKTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gcmVhZFBhcmFtKHRoaXMuX21hdGVyaWFsLCBoYW5kbGUubmFtZSwgaGFuZGxlLmtpbmQpO1xuICAgICAgfSxcbiAgICAgIHNldCh0aGlzOiBNYXRlcmlhbFBhcmFtcywgdmFsdWU6IHVua25vd24pIHtcbiAgICAgICAgc2V0UGFyYW0odGhpcy5fbWF0ZXJpYWwsIGhhbmRsZSwgdmFsdWUgYXMgbmV2ZXIpO1xuICAgICAgfSxcbiAgICB9KTtcbiAgfVxuICByZXR1cm4gTWF0ZXJpYWxQYXJhbXM7XG59XG5cbi8qKiBUaGUgZmlyc3QgdGV4dHVyZSBzbG90IG9mIGEgbWF0ZXJpYWwgdHlwZSB2YXJpYW50OyBzbG90IDAgaXMgdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUuICovXG5jb25zdCBGSVJTVF9URVhUVVJFX1NMT1QgPSAxO1xuLyoqIFRoZSBsYXN0IHRleHR1cmUgc2xvdDogV2ViR0wyIGd1YXJhbnRlZXMgMzIgY29tYmluZWQgdGV4dHVyZSB1bml0cyAoMC4uMzEpLiAqL1xuY29uc3QgTEFTVF9URVhUVVJFX1NMT1QgPSAzMTtcblxuLyoqIFRoZSB2YXJpYW50cyAobWF0ZXJpYWwgdHlwZSBhbmQgZW5hYmxlZCBmZWF0dXJlcykgd2hvc2UgdGV4dHVyZSBjb3VudCBvdmVyIHRoZSBkZXZpY2UgbGltaXQgd2FzIHJlcG9ydGVkLiAqL1xuY29uc3QgcmVwb3J0ZWRUZXh0dXJlTGltaXRWYXJpYW50cyA9IG5ldyBXZWFrTWFwPEVuZ2luZSwgU2V0PHN0cmluZz4+KCk7XG5cbi8qKlxuICogUmV0dXJucyB3aGV0aGVyIGEgdmFyaWFudCByZWFkcyBtb3JlIHRleHR1cmVzIGluIGEgc2hhZGVyIHN0YWdlIHRoYW4gdGhlIGRldmljZSBhbGxvd3MsIGFuZCBsb2dzIGFuIGVycm9yLCBvbmNlIHBlclxuICogZW5naW5lIGFuZCB2YXJpYW50LCB3aGVuIGl0IGRvZXMuIFN1Y2ggYSBtYXRlcmlhbCBjYW5ub3QgYmUgZHJhd246IGl0cyBzaGFkZXIgZmFpbHMgdG8gbGluayBvbiBXZWJHTDIgKHNpbGVudGx5XG4gKiB1bmxlc3MgYENvbmZpZy5jZ0FwaURlYnVnQ29uc29sZU91dHB1dGAgaXMgb24pLCBhbmQgaXRzIGJpbmQgZ3JvdXAgbGF5b3V0IGlzIGludmFsaWQgb24gV2ViR1BVLCB3aGljaCBpbnZhbGlkYXRlc1xuICogdGhlIGNvbW1hbmQgYnVmZmVyIHRoYXQgZHJhd3MgaXQuIFRoZSByZW5kZXJlcnMgc2tpcCBpdCAoYE1hdGVyaWFsLl9pc092ZXJUZXh0dXJlTGltaXRgKS5cbiAqL1xuZnVuY3Rpb24gY2hlY2tUZXh0dXJlTGltaXQoXG4gIGVuZ2luZTogRW5naW5lLFxuICB0eXBlTmFtZTogc3RyaW5nLFxuICBlbmFibGVkOiB7IHJlYWRvbmx5IFtmZWF0dXJlOiBzdHJpbmddOiBib29sZWFuIH0sXG4gIHRleHR1cmVzQnlTdGFnZTogeyByZWFkb25seSB2ZXJ0ZXg6IHJlYWRvbmx5IHN0cmluZ1tdOyByZWFkb25seSBwaXhlbDogcmVhZG9ubHkgc3RyaW5nW10gfVxuKTogYm9vbGVhbiB7XG4gIC8vIFVuZGVmaW5lZCB3aGVuIHRoZXJlIGlzIG5vIGdyYXBoaWNzIEFQSSAoUmVuZGVyQmFja2VuZC5Ob25lKS5cbiAgY29uc3QgcmVwb3NpdG9yeSA9IGVuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeSBhcyB0eXBlb2YgZW5naW5lLmNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5IHwgdW5kZWZpbmVkO1xuICBpZiAocmVwb3NpdG9yeSA9PSBudWxsKSB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG4gIC8vIFVua25vd24gd2hpbGUgdGhlIFdlYkdMMiBjb250ZXh0IGlzIGxvc3Q6IHRoZSBtYXRlcmlhbCBpcyBub3QgbWFya2VkLCBhcyBpZiB0aGUgbGltaXRzIHdlcmUgbm90IGV4Y2VlZGVkIChpdHNcbiAgLy8gcHJvZ3JhbSB3b3VsZCB0aGVuIGZhaWwgdG8gbGluayBhcyBiZWZvcmUsIGJ1dCBhIG1hdGVyaWFsIGNyZWF0ZWQgdGhlbiBpcyBub3QgdmV0b2VkIGZvciBnb29kKS5cbiAgY29uc3QgbGltaXRzID0gcmVwb3NpdG9yeS5nZXRNYXhNYXRlcmlhbFRleHR1cmVzUGVyU2hhZGVyU3RhZ2UoKTtcbiAgaWYgKGxpbWl0cyA9PSBudWxsKSB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG4gIGNvbnN0IHN0YWdlcyA9IChbJ3ZlcnRleCcsICdwaXhlbCddIGFzIGNvbnN0KS5maWx0ZXIoc3RhZ2UgPT4gdGV4dHVyZXNCeVN0YWdlW3N0YWdlXS5sZW5ndGggPiBsaW1pdHNbc3RhZ2VdKTtcbiAgaWYgKHN0YWdlcy5sZW5ndGggPT09IDApIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbiAgY29uc3QgZmVhdHVyZXMgPSBPYmplY3Qua2V5cyhlbmFibGVkKS5maWx0ZXIoZmVhdHVyZSA9PiBlbmFibGVkW2ZlYXR1cmVdKTtcbiAgY29uc3Qga2V5ID0gYCR7dHlwZU5hbWV9OiR7ZmVhdHVyZXMuam9pbignLCcpfWA7XG4gIGxldCByZXBvcnRlZCA9IHJlcG9ydGVkVGV4dHVyZUxpbWl0VmFyaWFudHMuZ2V0KGVuZ2luZSk7XG4gIGlmIChyZXBvcnRlZCA9PSBudWxsKSB7XG4gICAgcmVwb3J0ZWQgPSBuZXcgU2V0KCk7XG4gICAgcmVwb3J0ZWRUZXh0dXJlTGltaXRWYXJpYW50cy5zZXQoZW5naW5lLCByZXBvcnRlZCk7XG4gIH1cbiAgaWYgKHJlcG9ydGVkLmhhcyhrZXkpKSB7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cbiAgcmVwb3J0ZWQuYWRkKGtleSk7XG4gIGZvciAoY29uc3Qgc3RhZ2Ugb2Ygc3RhZ2VzKSB7XG4gICAgY29uc3QgdGV4dHVyZXMgPSB0ZXh0dXJlc0J5U3RhZ2Vbc3RhZ2VdO1xuICAgIGVuZ2luZS5sb2dnZXIuZXJyb3IoXG4gICAgICBgTWF0ZXJpYWwgdHlwZSAnJHt0eXBlTmFtZX0nOiB0aGUgZW5hYmxlZCBmZWF0dXJlcyAoJHtmZWF0dXJlcy5qb2luKCcsICcpIHx8ICdub25lJ30pIHJlYWQgJHt0ZXh0dXJlcy5sZW5ndGh9IHRleHR1cmVzIGluIHRoZSAke3N0YWdlfSBzdGFnZSwgYnV0IHRoaXMgZGV2aWNlIGFsbG93cyAke2xpbWl0c1tzdGFnZV19IGZvciBhIG1hdGVyaWFsLiBUaGUgbWF0ZXJpYWwgd2lsbCBub3QgYmUgZHJhd247IGVuYWJsZSBmZXdlciBmZWF0dXJlcy4gVGV4dHVyZXM6ICR7dGV4dHVyZXMuam9pbignLCAnKX0uYFxuICAgICk7XG4gIH1cbiAgcmV0dXJuIHRydWU7XG59XG5cbi8qKiBUaGUgbWF0ZXJpYWwgaW5zcGVjdG9yIHJhbmdlcyBvZiB0aGUgcGFyYW1ldGVycyBvZiBhIHRleHR1cmUncyBnbFRGIGB0ZXh0dXJlSW5mb2AuICovXG5jb25zdCBURVhDT09SRF9SQU5HRSA9IHsgbWluOiAwLCBtYXg6IDcsIHN0ZXA6IDEgfSBhcyBjb25zdDtcbmNvbnN0IFRSQU5TRk9STV9TQ0FMRV9SQU5HRSA9IHsgbWluOiAwLCBtYXg6IDEwLCBzdGVwOiAwLjAwMSB9IGFzIGNvbnN0O1xuY29uc3QgVFJBTlNGT1JNX09GRlNFVF9SQU5HRSA9IHsgbWluOiAtMTAsIG1heDogMTAsIHN0ZXA6IDAuMDAxIH0gYXMgY29uc3Q7XG5jb25zdCBUUkFOU0ZPUk1fUk9UQVRJT05fUkFOR0UgPSB7IG1pbjogLTYuMjgzMiwgbWF4OiA2LjI4MzIsIHN0ZXA6IDAuMDAxIH0gYXMgY29uc3Q7XG5cbi8qKlxuICogVGhlIHBhcmFtZXRlciBkZWZpbml0aW9ucyB0aGF0IHtAbGluayBleHBhbmRUZXh0dXJlSW5mb3N9IGFkZGVkIGZvciBhIHRleHR1cmUncyBgdGV4dHVyZUluZm9gLiBBIG1hdGVyaWFsIHR5cGUgY2FuIGJlXG4gKiBkZWNsYXJlZCB3aXRoIChhIHNwcmVhZCBvZikgdGhlIGBzY2hlbWEucGFyYW1zYCBvZiBhbm90aGVyIG9uZTogdGhlc2UgZGVmaW5pdGlvbnMgYXJlIHRoZW4gYWRkZWQgYWdhaW4gYWZ0ZXIgdGhlaXJcbiAqIHRleHR1cmUsIG5vdCB0YWtlbiBhcyBkZWNsYXJlZCBwYXJhbWV0ZXJzLlxuICovXG5jb25zdCBnZW5lcmF0ZWRQYXJhbURlZnMgPSBuZXcgV2Vha1NldDxTY2hlbWFQYXJhbURlZj4oKTtcblxuLyoqXG4gKiBSZXR1cm5zIHRoZSBzY2hlbWEgd2l0aCB0aGUgcGFyYW1ldGVycyBvZiBlYWNoIHRleHR1cmUncyBnbFRGIGB0ZXh0dXJlSW5mb2AgKGB0ZXh0dXJlSW5mb2AgaW5cbiAqIGBUZXh0dXJlUGFyYW1PcHRpb25zYCkgYWRkZWQgYWZ0ZXIgdGhlIHRleHR1cmUsIHRoZSBuYW1lcyBvZiB0aGVzZSBwYXJhbWV0ZXJzIHBlciB0ZXh0dXJlLCBhbmQgYWxsIHRoZWlyIG5hbWVzLlxuICovXG5mdW5jdGlvbiBleHBhbmRUZXh0dXJlSW5mb3Moc2NoZW1hOiBNYXRlcmlhbFR5cGVTY2hlbWEpOiB7XG4gIHJlYWRvbmx5IHNjaGVtYTogTWF0ZXJpYWxUeXBlU2NoZW1hO1xuICByZWFkb25seSB0ZXh0dXJlSW5mb3M6IFJlYWRvbmx5TWFwPHN0cmluZywgVGV4dHVyZUluZm9QYXJhbU5hbWVzPjtcbiAgcmVhZG9ubHkgbWVtYmVyTmFtZXM6IFJlYWRvbmx5U2V0PHN0cmluZz47XG59IHtcbiAgY29uc3QgdGV4dHVyZUluZm9zID0gbmV3IE1hcDxzdHJpbmcsIFRleHR1cmVJbmZvUGFyYW1OYW1lcz4oKTtcbiAgZm9yIChjb25zdCBbbmFtZSwgZGVmXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEucGFyYW1zKSkge1xuICAgIGlmICgoZGVmIGFzIFRleHR1cmVQYXJhbURlZikudGV4dHVyZUluZm8gPT0gbnVsbCkge1xuICAgICAgY29udGludWU7XG4gICAgfVxuICAgIGlmICghaXNUZXh0dXJlUGFyYW1LaW5kKGRlZi5raW5kKSB8fCBkZWYub3duZXIgPT09ICdlbmdpbmUnIHx8ICFuYW1lLmVuZHNXaXRoKCdUZXh0dXJlJykgfHwgbmFtZSA9PT0gJ1RleHR1cmUnKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgIGBNYXRlcmlhbCB0eXBlICcke3NjaGVtYS5uYW1lfSc6ICd0ZXh0dXJlSW5mbycgbmVlZHMgYSB0ZXh0dXJlIHBhcmFtZXRlciB0aGF0IHRoZSBtYXRlcmlhbCBvd25zIGFuZCB3aG9zZSBuYW1lIGVuZHMgd2l0aCAnVGV4dHVyZScgKCcke25hbWV9JykuYFxuICAgICAgKTtcbiAgICB9XG4gICAgLy8gVGhlIHBhcmFtZXRlcnMgbXVzdCBleGlzdCB3aGVuZXZlciB0aGUgdGV4dHVyZSBkb2VzLCBzbyB0aGF0IGV2ZXJ5IGZpZWxkIG9mIGl0cyB2YWx1ZSBjYW4gYmUgc2V0OiB0aGVpclxuICAgIC8vIGZlYXR1cmVzIG11c3QgaW5jbHVkZSB0aGUgdGV4dHVyZSdzLlxuICAgIGNvbnN0IHRleHR1cmVJbmZvID0gKGRlZiBhcyBUZXh0dXJlUGFyYW1EZWYpLnRleHR1cmVJbmZvITtcbiAgICBpZiAodGV4dHVyZUluZm8gIT09IHRydWUgJiYgdGV4dHVyZUluZm8ud2hlbiAhPT0gJ2Fsd2F5cycpIHtcbiAgICAgIGNvbnN0IG1lbWJlcldoZW4gPSB0eXBlb2YgdGV4dHVyZUluZm8ud2hlbiA9PT0gJ3N0cmluZycgPyBbdGV4dHVyZUluZm8ud2hlbl0gOiB0ZXh0dXJlSW5mby53aGVuO1xuICAgICAgY29uc3QgdGV4dHVyZVdoZW4gPSBnZXRXaGVuTGlzdChkZWYpO1xuICAgICAgaWYgKHRleHR1cmVXaGVuID09IG51bGwgfHwgdGV4dHVyZVdoZW4uc29tZShmZWF0dXJlID0+ICFtZW1iZXJXaGVuLmluY2x1ZGVzKGZlYXR1cmUpKSkge1xuICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgICAgYE1hdGVyaWFsIHR5cGUgJyR7c2NoZW1hLm5hbWV9JzogdGhlICd0ZXh0dXJlSW5mbycgZmVhdHVyZXMgb2YgJyR7bmFtZX0nIG11c3QgaW5jbHVkZSB0aGUgdGV4dHVyZSdzIGZlYXR1cmVzICgnJHsodGV4dHVyZVdoZW4gPz8gWydhbHdheXMnXSkuam9pbihcIicsICdcIil9JyksIHNvIHRoYXQgaXRzIHBhcmFtZXRlcnMgZXhpc3Qgd2hlbmV2ZXIgdGhlIHRleHR1cmUgZG9lcy5gXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgfVxuICAgIHRleHR1cmVJbmZvcy5zZXQobmFtZSwge1xuICAgICAgdGV4dHVyZTogbmFtZSxcbiAgICAgIHRleENvb3JkOiBgJHtuYW1lLnNsaWNlKDAsIC0nVGV4dHVyZScubGVuZ3RoKX1UZXhjb29yZEluZGV4YCxcbiAgICAgIHNjYWxlOiBgJHtuYW1lfVRyYW5zZm9ybVNjYWxlYCxcbiAgICAgIG9mZnNldDogYCR7bmFtZX1UcmFuc2Zvcm1PZmZzZXRgLFxuICAgICAgcm90YXRpb246IGAke25hbWV9VHJhbnNmb3JtUm90YXRpb25gLFxuICAgIH0pO1xuICB9XG4gIGNvbnN0IG1lbWJlck5hbWVzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIGZvciAoY29uc3QgbmFtZXMgb2YgdGV4dHVyZUluZm9zLnZhbHVlcygpKSB7XG4gICAgbWVtYmVyTmFtZXMuYWRkKG5hbWVzLnRleENvb3JkKS5hZGQobmFtZXMuc2NhbGUpLmFkZChuYW1lcy5vZmZzZXQpLmFkZChuYW1lcy5yb3RhdGlvbik7XG4gIH1cbiAgaWYgKHRleHR1cmVJbmZvcy5zaXplID09PSAwKSB7XG4gICAgcmV0dXJuIHsgc2NoZW1hLCB0ZXh0dXJlSW5mb3MsIG1lbWJlck5hbWVzIH07XG4gIH1cbiAgLy8gQSBwYXJhbWV0ZXIgYWRkZWQgZm9yIGEgdGV4dHVyZSdzIGB0ZXh0dXJlSW5mb2AgaW4gYW4gZWFybGllciBleHBhbnNpb246IGl0IGlzIGFkZGVkIGFnYWluIGFmdGVyIGl0cyB0ZXh0dXJlLlxuICBjb25zdCBpc1JlZ2VuZXJhdGVkID0gKG5hbWU6IHN0cmluZywgZGVmOiBTY2hlbWFQYXJhbURlZikgPT4gZ2VuZXJhdGVkUGFyYW1EZWZzLmhhcyhkZWYpICYmIG1lbWJlck5hbWVzLmhhcyhuYW1lKTtcblxuICBjb25zdCBwYXJhbXM6IFJlY29yZDxzdHJpbmcsIFNjaGVtYVBhcmFtRGVmPiA9IHt9O1xuICAvLyBBIHBhcmFtZXRlciBvZiBhIHRleHR1cmUncyBgdGV4dHVyZUluZm9gIG11c3Qgbm90IGhhdmUgdGhlIG5hbWUgb2YgYW5vdGhlciBwYXJhbWV0ZXIsIGRlY2xhcmVkIG9yIGFkZGVkLlxuICBjb25zdCBhZGQgPSAobmFtZTogc3RyaW5nLCBkZWY6IFNjaGVtYVBhcmFtRGVmLCBpc0FkZGVkOiBib29sZWFuKSA9PiB7XG4gICAgY29uc3QgaXNDb25mbGljdCA9XG4gICAgICBPYmplY3QuaGFzT3duKHBhcmFtcywgbmFtZSkgfHxcbiAgICAgIChpc0FkZGVkICYmIE9iamVjdC5oYXNPd24oc2NoZW1hLnBhcmFtcywgbmFtZSkgJiYgIWlzUmVnZW5lcmF0ZWQobmFtZSwgc2NoZW1hLnBhcmFtc1tuYW1lXSkpO1xuICAgIGlmIChpc0NvbmZsaWN0KSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYE1hdGVyaWFsIHR5cGUgJyR7c2NoZW1hLm5hbWV9JzogdGhlIHBhcmFtZXRlciAnJHtuYW1lfScgaXMgZGVjbGFyZWQgdHdpY2UuYCk7XG4gICAgfVxuICAgIGlmIChpc0FkZGVkKSB7XG4gICAgICBnZW5lcmF0ZWRQYXJhbURlZnMuYWRkKGRlZik7XG4gICAgfVxuICAgIHBhcmFtc1tuYW1lXSA9IGRlZjtcbiAgfTtcbiAgZm9yIChjb25zdCBbbmFtZSwgZGVmXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEucGFyYW1zKSkge1xuICAgIGlmIChpc1JlZ2VuZXJhdGVkKG5hbWUsIGRlZikpIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBhZGQobmFtZSwgZGVmLCBmYWxzZSk7XG4gICAgY29uc3QgbmFtZXMgPSB0ZXh0dXJlSW5mb3MuZ2V0KG5hbWUpO1xuICAgIGlmIChuYW1lcyA9PSBudWxsKSB7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAgY29uc3QgdGV4dHVyZUluZm8gPSAoZGVmIGFzIFRleHR1cmVQYXJhbURlZikudGV4dHVyZUluZm8hO1xuICAgIGNvbnN0IHdoZW4gPSB0ZXh0dXJlSW5mbyA9PT0gdHJ1ZSA/IGRlZi53aGVuIDogdGV4dHVyZUluZm8ud2hlbiA9PT0gJ2Fsd2F5cycgPyB1bmRlZmluZWQgOiB0ZXh0dXJlSW5mby53aGVuO1xuICAgIGNvbnN0IGdsdGYgPSBkZWYuZ2x0ZiA9PSBudWxsID8gdW5kZWZpbmVkIDogdHlwZW9mIGRlZi5nbHRmID09PSAnc3RyaW5nJyA/IHsgcG9pbnRlcjogZGVmLmdsdGYgfSA6IGRlZi5nbHRmO1xuICAgIGNvbnN0IGdsdGZGbGFncyA9IHtcbiAgICAgIC4uLihnbHRmPy5pbXBvcnQgIT0gbnVsbCA/IHsgaW1wb3J0OiBnbHRmLmltcG9ydCB9IDoge30pLFxuICAgICAgLi4uKGdsdGY/LmV4cG9ydCAhPSBudWxsID8geyBleHBvcnQ6IGdsdGYuZXhwb3J0IH0gOiB7fSksXG4gICAgfTtcbiAgICBjb25zdCBiaW5kID0gKHBhdGg6IHN0cmluZywgZ2x0ZkRlZmF1bHQ/OiBudW1iZXIgfCByZWFkb25seSBudW1iZXJbXSk6IHsgZ2x0Zj86IEdsdGZQYXJhbUJpbmRpbmcgfSA9PiB7XG4gICAgICBpZiAoZ2x0ZiA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB7fTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHBvaW50ZXIgPSBgJHtnbHRmLnBvaW50ZXJ9JHtwYXRofWA7XG4gICAgICBpZiAoZ2x0ZkRlZmF1bHQgPT0gbnVsbCAmJiBPYmplY3Qua2V5cyhnbHRmRmxhZ3MpLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICByZXR1cm4geyBnbHRmOiBwb2ludGVyIH07XG4gICAgICB9XG4gICAgICByZXR1cm4geyBnbHRmOiB7IHBvaW50ZXIsIC4uLihnbHRmRGVmYXVsdCAhPSBudWxsID8geyBkZWZhdWx0OiBnbHRmRGVmYXVsdCB9IDoge30pLCAuLi5nbHRmRmxhZ3MgfSB9O1xuICAgIH07XG4gICAgY29uc3QgY29tbW9uID0ge1xuICAgICAgLi4uKHdoZW4gIT0gbnVsbCA/IHsgd2hlbiB9IDoge30pLFxuICAgICAgLi4uKGRlZi5zdGFnZSAhPSBudWxsID8geyBzdGFnZTogZGVmLnN0YWdlIH0gOiB7fSksXG4gICAgICAuLi4oZGVmLmJhY2tlbmRzICE9IG51bGwgPyB7IGJhY2tlbmRzOiBkZWYuYmFja2VuZHMgfSA6IHt9KSxcbiAgICB9O1xuICAgIGNvbnN0IHRyYW5zZm9ybSA9ICcvZXh0ZW5zaW9ucy9LSFJfdGV4dHVyZV90cmFuc2Zvcm0nO1xuICAgIGFkZChcbiAgICAgIG5hbWVzLnRleENvb3JkLFxuICAgICAgcGFyYW0uaTMyKDAsIHsgLi4uVEVYQ09PUkRfUkFOR0UsIHdlYmdwdTogeyBraW5kOiAndTMyJyB9LCAuLi5jb21tb24sIC4uLmJpbmQoJy90ZXhDb29yZCcpIH0pLFxuICAgICAgdHJ1ZVxuICAgICk7XG4gICAgYWRkKFxuICAgICAgbmFtZXMuc2NhbGUsXG4gICAgICBwYXJhbS52ZWMyKFsxLCAxXSwgeyAuLi5UUkFOU0ZPUk1fU0NBTEVfUkFOR0UsIC4uLmNvbW1vbiwgLi4uYmluZChgJHt0cmFuc2Zvcm19L3NjYWxlYCwgWzEsIDFdKSB9KSxcbiAgICAgIHRydWVcbiAgICApO1xuICAgIGFkZChcbiAgICAgIG5hbWVzLm9mZnNldCxcbiAgICAgIHBhcmFtLnZlYzIoWzAsIDBdLCB7IC4uLlRSQU5TRk9STV9PRkZTRVRfUkFOR0UsIC4uLmNvbW1vbiwgLi4uYmluZChgJHt0cmFuc2Zvcm19L29mZnNldGAsIFswLCAwXSkgfSksXG4gICAgICB0cnVlXG4gICAgKTtcbiAgICBhZGQoXG4gICAgICBuYW1lcy5yb3RhdGlvbixcbiAgICAgIHBhcmFtLmYzMigwLCB7IC4uLlRSQU5TRk9STV9ST1RBVElPTl9SQU5HRSwgLi4uY29tbW9uLCAuLi5iaW5kKGAke3RyYW5zZm9ybX0vcm90YXRpb25gLCAwKSB9KSxcbiAgICAgIHRydWVcbiAgICApO1xuICB9XG4gIHJldHVybiB7IHNjaGVtYTogeyAuLi5zY2hlbWEsIHBhcmFtcyB9LCB0ZXh0dXJlSW5mb3MsIG1lbWJlck5hbWVzIH07XG59XG5cbi8qKlxuICogRGVjbGFyZXMgYSBtYXRlcmlhbCB0eXBlLiBTZWUgdGhlIG1vZHVsZSBkb2N1bWVudGF0aW9uIGZvciBhbiBleGFtcGxlLlxuICpcbiAqIEBwYXJhbSBzY2hlbWEgLSBUaGUgZGVjbGFyYXRpb24gb2YgdGhlIG1hdGVyaWFsIHR5cGVcbiAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCB0eXBlOiBpdHMgcGFyYW1ldGVyIGhhbmRsZXMgYW5kIGl0cyBgY3JlYXRlYCBmdW5jdGlvblxuICovXG5leHBvcnQgZnVuY3Rpb24gZGVmaW5lTWF0ZXJpYWxUeXBlPGNvbnN0IFMgZXh0ZW5kcyBNYXRlcmlhbFR5cGVTY2hlbWE+KGRlY2xhcmF0aW9uOiBTKTogTWF0ZXJpYWxUeXBlPFM+IHtcbiAgLy8gVGhlIHJ1bnRpbWUgc2NoZW1hOiB0aGUgZGVjbGFyYXRpb24gd2l0aCB0aGUgcGFyYW1ldGVycyBvZiB0aGUgdGV4dHVyZXMnIGdsVEYgYHRleHR1cmVJbmZvYC5cbiAgY29uc3QgeyBzY2hlbWEsIHRleHR1cmVJbmZvcywgbWVtYmVyTmFtZXMgfSA9IGV4cGFuZFRleHR1cmVJbmZvcyhkZWNsYXJhdGlvbik7XG4gIHZhbGlkYXRlU2NoZW1hKHNjaGVtYSk7XG5cbiAgY29uc3QgcGFyYW1FbnRyaWVzID0gT2JqZWN0LmVudHJpZXMoc2NoZW1hLnBhcmFtcyk7XG4gIGNvbnN0IGhhbmRsZXM6IEhhbmRsZUludGVybmFsW10gPSBbXTtcbiAgLy8gQSBudWxsLXByb3RvdHlwZSByZWNvcmQsIHNvIHRoYXQgbmFtZXMgc3VjaCBhcyAndG9TdHJpbmcnIGFyZSBub3QgZm91bmQgYXMgaGFuZGxlcy5cbiAgY29uc3QgcDogUmVjb3JkPHN0cmluZywgSGFuZGxlSW50ZXJuYWw+ID0gT2JqZWN0LmNyZWF0ZShudWxsKTtcbiAgbGV0IFBhcmFtc0NsYXNzOiBSZXR1cm5UeXBlPHR5cGVvZiBjcmVhdGVQYXJhbXNDbGFzcz4gfCB1bmRlZmluZWQ7XG5cbiAgY29uc3QgcnVudGltZTogTWF0ZXJpYWxUeXBlUnVudGltZSA9IHtcbiAgICBuYW1lOiBzY2hlbWEubmFtZSxcbiAgICBzY2hlbWEsXG4gICAgX2NyZWF0ZVBhcmFtcyhtYXRlcmlhbDogTWF0ZXJpYWwpIHtcbiAgICAgIFBhcmFtc0NsYXNzID8/PSBjcmVhdGVQYXJhbXNDbGFzcyhoYW5kbGVzKTtcbiAgICAgIHJldHVybiBuZXcgUGFyYW1zQ2xhc3MobWF0ZXJpYWwpO1xuICAgIH0sXG4gICAgX2dldEhhbmRsZShuYW1lOiBzdHJpbmcpIHtcbiAgICAgIHJldHVybiBwW25hbWVdO1xuICAgIH0sXG4gICAgX2dldFRleHR1cmVJbmZvKG5hbWU6IHN0cmluZykge1xuICAgICAgcmV0dXJuIHRleHR1cmVJbmZvcy5nZXQobmFtZSk7XG4gICAgfSxcbiAgfTtcblxuICAvLyBIYW5kbGVzIGZvciB0aGUgZGVjbGFyZWQgcGFyYW1ldGVycyBvbmx5ICh0aGUgcGFyYW1ldGVycyBvZiBhIHRleHR1cmUncyBgdGV4dHVyZUluZm9gIGFyZSBzZXQgdGhyb3VnaCB0aGVcbiAgLy8gdGV4dHVyZSksIHdpdGggdGhlaXIgaW5kZXggaW4gdGhlIGV4cGFuZGVkIHNjaGVtYS5cbiAgcGFyYW1FbnRyaWVzLmZvckVhY2goKFtuYW1lLCBkZWZdLCBpbmRleCkgPT4ge1xuICAgIGlmIChkZWYub3duZXIgPT09ICdlbmdpbmUnIHx8IG1lbWJlck5hbWVzLmhhcyhuYW1lKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBoYW5kbGU6IEhhbmRsZUludGVybmFsID0gT2JqZWN0LmZyZWV6ZSh7XG4gICAgICBuYW1lLFxuICAgICAga2luZDogZGVmLmtpbmQsXG4gICAgICBpbmRleCxcbiAgICAgIF90eXBlOiBydW50aW1lLFxuICAgICAgLi4uKHRleHR1cmVJbmZvcy5oYXMobmFtZSkgPyB7IHRleHR1cmVJbmZvOiB0cnVlIGFzIGNvbnN0IH0gOiB7fSksXG4gICAgfSk7XG4gICAgaGFuZGxlcy5wdXNoKGhhbmRsZSk7XG4gICAgcFtuYW1lXSA9IGhhbmRsZTtcbiAgfSk7XG5cbiAgY29uc3QgcmVzb2x2ZUZlYXR1cmVzID0gKGVuZ2luZTogRW5naW5lLCBvcHRpb25zOiB7IHJlYWRvbmx5IFtuYW1lOiBzdHJpbmddOiBib29sZWFuIHwgdW5kZWZpbmVkIH0gPSB7fSkgPT4ge1xuICAgIC8vIEEgbnVsbC1wcm90b3R5cGUgcmVjb3JkLCBhbmQgb3duIG9wdGlvbnMgb25seSwgc28gdGhhdCBhIGZlYXR1cmUgbmFtZWQgbGlrZSBhbiBPYmplY3QucHJvdG90eXBlIG1lbWJlclxuICAgIC8vICgnX19wcm90b19fJywgJ2NvbnN0cnVjdG9yJykgaXMgc3RvcmVkIGFuZCByZWFkIGFzIGEgYm9vbGVhbi5cbiAgICBjb25zdCBlbmFibGVkOiBSZWNvcmQ8c3RyaW5nLCBib29sZWFuPiA9IE9iamVjdC5jcmVhdGUobnVsbCk7XG4gICAgZm9yIChjb25zdCBbbmFtZSwgZGVmXSBvZiBPYmplY3QuZW50cmllcyhzY2hlbWEuZmVhdHVyZXMpKSB7XG4gICAgICBsZXQgb24gPSAoT2JqZWN0Lmhhc093bihvcHRpb25zLCBuYW1lKSA/IG9wdGlvbnNbbmFtZV0gOiB1bmRlZmluZWQpID8/IGRlZi5kZWZhdWx0O1xuICAgICAgaWYgKG9uICYmIGRlZi5hdmFpbGFibGUgIT0gbnVsbCAmJiAhZGVmLmF2YWlsYWJsZShlbmdpbmUpKSB7XG4gICAgICAgIG9uID0gZmFsc2U7XG4gICAgICB9XG4gICAgICAvLyBUaGUgcmVxdWlyZWQgZmVhdHVyZSBpcyBkZWNsYXJlZCBiZWZvcmUgKHNlZSB2YWxpZGF0ZVNjaGVtYSksIHNvIGl0IGlzIGFscmVhZHkgcmVzb2x2ZWQuXG4gICAgICBpZiAob24gJiYgZGVmLnJlcXVpcmVzICE9IG51bGwgJiYgIWVuYWJsZWRbZGVmLnJlcXVpcmVzXSkge1xuICAgICAgICBvbiA9IGZhbHNlO1xuICAgICAgfVxuICAgICAgZW5hYmxlZFtuYW1lXSA9IG9uO1xuICAgIH1cbiAgICByZXR1cm4gZW5hYmxlZDtcbiAgfTtcblxuICBjb25zdCBjcmVhdGUgPSAoZW5naW5lOiBFbmdpbmUsIG9wdGlvbnM6IENyZWF0ZU1hdGVyaWFsT3B0aW9uczx7IHJlYWRvbmx5IFtuYW1lOiBzdHJpbmddOiBib29sZWFuIH0+ID0ge30pID0+IHtcbiAgICBjb25zdCBlbmFibGVkID0gcmVzb2x2ZUZlYXR1cmVzKGVuZ2luZSwgb3B0aW9ucy5mZWF0dXJlcyk7XG4gICAgY29uc3QgYmFja2VuZCA9IGdldEJhY2tlbmQoZW5naW5lKTtcblxuICAgIGNvbnN0IGRlZmluaXRpb25zOiBzdHJpbmdbXSA9IFsuLi4oc2NoZW1hLmRlZmluZXMgPz8gW10pXTtcbiAgICBmb3IgKGNvbnN0IFtuYW1lLCBkZWZdIG9mIE9iamVjdC5lbnRyaWVzKHNjaGVtYS5mZWF0dXJlcykpIHtcbiAgICAgIGlmICghZW5hYmxlZFtuYW1lXSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGRlZi5vbkVuYWJsZT8uKGVuZ2luZSk7XG4gICAgICBpZiAoZGVmLmRlZmluZSAhPSBudWxsKSB7XG4gICAgICAgIGRlZmluaXRpb25zLnB1c2goLi4uKHR5cGVvZiBkZWYuZGVmaW5lID09PSAnc3RyaW5nJyA/IFtkZWYuZGVmaW5lXSA6IGRlZi5kZWZpbmUpKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBUaGUgdGV4dHVyZXMgb2YgdGhlIHZhcmlhbnQgdGFrZSB0aGUgc2xvdHMgMSwgMiwgLi4uIGluIGRlY2xhcmF0aW9uIG9yZGVyIChzbG90IDAgaXMgdGhlIFdlYkdMMiBkYXRhIHRleHR1cmUpLlxuICAgIC8vIFRleHR1cmVzIHRoYXQgb25seSB0aGUgb3RoZXIgYmFja2VuZCBkZWNsYXJlcyBhcmUgY291bnRlZCB0b28sIHNvIGEgdGV4dHVyZSBoYXMgdGhlIHNhbWUgc2xvdCBvbiBib3RoIGJhY2tlbmRzLlxuICAgIGNvbnN0IGluZm9zID0gW107XG4gICAgY29uc3QgdGV4dHVyZXNCeVN0YWdlOiB7IHZlcnRleDogc3RyaW5nW107IHBpeGVsOiBzdHJpbmdbXSB9ID0geyB2ZXJ0ZXg6IFtdLCBwaXhlbDogW10gfTtcbiAgICBsZXQgbmV4dFRleHR1cmVTbG90ID0gRklSU1RfVEVYVFVSRV9TTE9UO1xuICAgIGZvciAoY29uc3QgW25hbWUsIGRlZl0gb2YgcGFyYW1FbnRyaWVzKSB7XG4gICAgICBjb25zdCB3aGVuID0gZ2V0V2hlbkxpc3QoZGVmKTtcbiAgICAgIGlmICh3aGVuICE9IG51bGwgJiYgIXdoZW4uc29tZShmZWF0dXJlID0+IGVuYWJsZWRbZmVhdHVyZV0pKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgbGV0IHRleHR1cmVTbG90ID0gLTE7XG4gICAgICBpZiAoaXNUZXh0dXJlUGFyYW1LaW5kKGRlZi5raW5kKSkge1xuICAgICAgICBpZiAobmV4dFRleHR1cmVTbG90ID4gTEFTVF9URVhUVVJFX1NMT1QpIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoXG4gICAgICAgICAgICBgTWF0ZXJpYWwgdHlwZSAnJHtzY2hlbWEubmFtZX0nOiB0aGUgZW5hYmxlZCBmZWF0dXJlcyBkZWNsYXJlIG1vcmUgdGhhbiAke0xBU1RfVEVYVFVSRV9TTE9UfSB0ZXh0dXJlcyAoYXQgJyR7bmFtZX0nKS5gXG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgICB0ZXh0dXJlU2xvdCA9IG5leHRUZXh0dXJlU2xvdCsrO1xuICAgICAgfVxuICAgICAgaWYgKCFpc1BhcmFtRGVjbGFyZWRGb3IoZGVmLCBiYWNrZW5kKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGlmICh0ZXh0dXJlU2xvdCA+PSAwKSB7XG4gICAgICAgIC8vIFdlYkdQVSBtYWtlcyBldmVyeSB0ZXh0dXJlIG9mIGEgbWF0ZXJpYWwgdmlzaWJsZSB0byB0aGUgZnJhZ21lbnQgc3RhZ2UgKGFuZCBtb3N0IHRvIHRoZSB2ZXJ0ZXggc3RhZ2UgdG9vKSxcbiAgICAgICAgLy8gc28gdGhlIGZyYWdtZW50IHN0YWdlIHJlYWRzIHRoZSBtb3N0LlxuICAgICAgICBjb25zdCBzdGFnZSA9IGJhY2tlbmQgPT09ICd3ZWJncHUnID8gJ3BpeGVsJyA6IChkZWYuc3RhZ2UgPz8gJ3BpeGVsJyk7XG4gICAgICAgIGlmIChzdGFnZSAhPT0gJ3BpeGVsJykge1xuICAgICAgICAgIHRleHR1cmVzQnlTdGFnZS52ZXJ0ZXgucHVzaChuYW1lKTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoc3RhZ2UgIT09ICd2ZXJ0ZXgnKSB7XG4gICAgICAgICAgdGV4dHVyZXNCeVN0YWdlLnBpeGVsLnB1c2gobmFtZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGNvbnN0IGluZm8gPSBjcmVhdGVTaGFkZXJTZW1hbnRpY3NJbmZvKGVuZ2luZSwgbmFtZSwgZGVmLCBiYWNrZW5kLCB0ZXh0dXJlU2xvdCk7XG4gICAgICBpbmZvcy5wdXNoKGluZm8pO1xuICAgICAgLy8gQSB0ZXh0dXJlIHBhcmFtZXRlciB0aGF0IGV4cGVjdHMgc1JHQiBkYXRhIGlzIGRlY29kZWQgcGVyIGJpbmRpbmc6IGJ5IHRoZSBzYW1wbGVyIHdoZW4gdGhlIGJvdW5kIHRleHR1cmUgaXNcbiAgICAgIC8vIHN0b3JlZCBpbiBhbiBzUkdCIGZvcm1hdCwgYnkgdGhlIHNoYWRlciBvdGhlcndpc2UgKHRoZSBzaGFkZXIgcmVhZHMgPHRleHR1cmU+SXNTcmdiRm9ybWF0IGFuZCBkZWNvZGVzIG9ubHlcbiAgICAgIC8vIHdoZW4gaXQgaXMgMCkuIFRoZSBtYXRlcmlhbCBzZXRzIHRoZSBmbGFnIHdoZW4gYSB0ZXh0dXJlIGlzIGJvdW5kIChzZWUgTWF0ZXJpYWwuX3NldFRleHR1cmVCaW5kaW5nKS5cbiAgICAgIGlmIChpbmZvLmNvbG9yU3BhY2UgPT09ICdzcmdiJykge1xuICAgICAgICBjb25zdCBmbGFnTmFtZSA9IF9zcmdiRm9ybWF0RmxhZ05hbWUobmFtZSk7XG4gICAgICAgIGlmIChPYmplY3QuaGFzT3duKHNjaGVtYS5wYXJhbXMsIGZsYWdOYW1lKSkge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgTWF0ZXJpYWwgdHlwZSAnJHtzY2hlbWEubmFtZX0nOiB0aGUgcGFyYW1ldGVyICcke2ZsYWdOYW1lfScgaXMgcmVzZXJ2ZWQgZm9yICcke25hbWV9Jy5gKTtcbiAgICAgICAgfVxuICAgICAgICBpbmZvcy5wdXNoKFxuICAgICAgICAgIGNyZWF0ZVNoYWRlclNlbWFudGljc0luZm8oXG4gICAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgICBmbGFnTmFtZSxcbiAgICAgICAgICAgIHBhcmFtLmYzMigwLCB7XG4gICAgICAgICAgICAgIG1pbjogMCxcbiAgICAgICAgICAgICAgbWF4OiAxLFxuICAgICAgICAgICAgICBzdGVwOiAxLFxuICAgICAgICAgICAgICBoaWRkZW46IHRydWUsXG4gICAgICAgICAgICAgIHVuaWZvcm06IHRydWUsXG4gICAgICAgICAgICAgIC4uLihkZWYuc3RhZ2UgIT0gbnVsbCA/IHsgc3RhZ2U6IGRlZi5zdGFnZSB9IDoge30pLFxuICAgICAgICAgICAgfSksXG4gICAgICAgICAgICBiYWNrZW5kXG4gICAgICAgICAgKVxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGlzT3ZlclRleHR1cmVMaW1pdCA9IGNoZWNrVGV4dHVyZUxpbWl0KGVuZ2luZSwgc2NoZW1hLm5hbWUsIGVuYWJsZWQsIHRleHR1cmVzQnlTdGFnZSk7XG5cbiAgICBjb25zdCBmbGFncyA9IHNjaGVtYS5mbGFncyA/PyB7fTtcbiAgICBjb25zdCBpc0ZlYXR1cmVGbGFnT24gPSAoZmVhdHVyZTogc3RyaW5nIHwgdHJ1ZSB8IHVuZGVmaW5lZCkgPT5cbiAgICAgIGZlYXR1cmUgPT09IHRydWUgfHwgKGZlYXR1cmUgIT0gbnVsbCAmJiBlbmFibGVkW2ZlYXR1cmVdID09PSB0cnVlKTtcbiAgICBjb25zdCBzaGFkZXJzID0gc2NoZW1hLnNoYWRlcnMoKTtcbiAgICBjb25zdCBDb250ZW50Q2xhc3MgPSBzY2hlbWEuY29udGVudCA/PyBDdXN0b21NYXRlcmlhbENvbnRlbnQ7XG4gICAgY29uc3QgbWF0ZXJpYWxDb250ZW50ID0gbmV3IENvbnRlbnRDbGFzcyhlbmdpbmUsIHtcbiAgICAgIG5hbWU6IGAke3NjaGVtYS5uYW1lfV8ke29wdGlvbnMuYWRkaXRpb25hbE5hbWUgPz8gJyd9X2AsXG4gICAgICBpc0xpZ2h0aW5nOiBpc0ZlYXR1cmVGbGFnT24oZmxhZ3MubGlnaHRpbmcpLFxuICAgICAgaXNTa2lubmluZzogaXNGZWF0dXJlRmxhZ09uKGZsYWdzLnNraW5uaW5nKSxcbiAgICAgIGlzTW9ycGhpbmc6IGlzRmVhdHVyZUZsYWdPbihmbGFncy5tb3JwaGluZyksXG4gICAgICB2ZXJ0ZXhTaGFkZXI6IHNoYWRlcnMud2ViZ2wudmVydGV4LFxuICAgICAgcGl4ZWxTaGFkZXI6IHNoYWRlcnMud2ViZ2wucGl4ZWwsXG4gICAgICB2ZXJ0ZXhTaGFkZXJXZWJHcHU6IHNoYWRlcnMud2ViZ3B1LnZlcnRleCxcbiAgICAgIHBpeGVsU2hhZGVyV2ViR3B1OiBzaGFkZXJzLndlYmdwdS5waXhlbCxcbiAgICAgIGFkZGl0aW9uYWxTaGFkZXJTZW1hbnRpY0luZm86IGluZm9zLFxuICAgICAgZGVmaW5pdGlvbnMsXG4gICAgfSk7XG5cbiAgICBjb25zdCBtYXRlcmlhbCA9IGNyZWF0ZU1hdGVyaWFsKFxuICAgICAgZW5naW5lLFxuICAgICAgbWF0ZXJpYWxDb250ZW50LFxuICAgICAgb3B0aW9ucy5tYXhJbnN0YW5jZXNOdW1iZXIgPz8gZW5naW5lLmNvbmZpZy5tYXRlcmlhbENvdW50UGVyQnVmZmVyVmlld1xuICAgICk7XG4gICAgZm9yIChjb25zdCBkZWZpbml0aW9uIG9mIGRlZmluaXRpb25zKSB7XG4gICAgICBtYXRlcmlhbC5hZGRTaGFkZXJEZWZpbmUoZGVmaW5pdGlvbik7XG4gICAgfVxuICAgIG1hdGVyaWFsLl9tYXRlcmlhbFR5cGUgPSBydW50aW1lO1xuICAgIG1hdGVyaWFsLl9pc092ZXJUZXh0dXJlTGltaXQgPSBpc092ZXJUZXh0dXJlTGltaXQ7XG4gICAgcmV0dXJuIG1hdGVyaWFsO1xuICB9O1xuXG4gIHJldHVybiB7XG4gICAgbmFtZTogc2NoZW1hLm5hbWUsXG4gICAgc2NoZW1hLFxuICAgIHA6IE9iamVjdC5mcmVlemUocCksXG4gICAgY3JlYXRlLFxuICAgIHJlc29sdmVGZWF0dXJlcyxcbiAgfSBhcyB1bmtub3duIGFzIE1hdGVyaWFsVHlwZTxTPjtcbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFFQSxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHVCQUF1QjtBQUNoQyxTQUFTLHFCQUFxQjtBQUM5QixTQUFTLHdCQUF3QjtBQUNqQyxTQUFTLHNCQUFzQjtBQUkvQixTQUFTLGVBQWU7QUFDeEIsU0FBUyxLQUFLLFVBQXVCO0FBRXJDLFNBQVMsdUJBQXVCO0FBQ2hDLFNBQVMsa0JBQWtCLGVBQWU7QUFDMUMsU0FBUyw2QkFBNkQ7QUFDdEU7QUFBQSxFQUNFO0FBQUEsT0FJSztBQUVQO0FBQUEsRUFFRTtBQUFBLEVBTUE7QUFBQSxPQU9LO0FBQ1AsU0FBUywyQkFBMkIsMEJBQTBCO0FBQzlELFNBQVMsMkJBQTJCO0FBd1BwQyxTQUFTLFdBQVcsUUFBOEI7QUFDaEQsU0FBTyxPQUFPLGtCQUFrQixjQUFjLFNBQVMsV0FBVztBQUNwRTtBQUVBLFNBQVMsWUFBWSxLQUFvRDtBQUN2RSxNQUFJLElBQUksUUFBUSxNQUFNO0FBQ3BCLFdBQU87QUFBQSxFQUNUO0FBQ0EsU0FBTyxPQUFPLElBQUksU0FBUyxXQUFXLENBQUMsSUFBSSxJQUFJLElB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
