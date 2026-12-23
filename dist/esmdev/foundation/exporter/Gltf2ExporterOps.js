// src/foundation/exporter/Gltf2ExporterOps.ts
import { GL_ARRAY_BUFFER, GL_ELEMENT_ARRAY_BUFFER } from "../../types/WebGLConstants.js";
import { BufferUse } from "../definitions/index.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { getParamByName } from "../materials/schema/defineMaterialType.js";
import { Accessor } from "../memory/Accessor.js";
import { Buffer } from "../memory/Buffer.js";
import { BufferView } from "../memory/BufferView.js";
import { DataUtil } from "../misc/DataUtil.js";
import { Is } from "../misc/Is.js";
function createAndAddGltf2BufferView(json, bufferIdx, uint8Array) {
  const bufferViewByteLengthAccumulated = json.extras.bufferViewByteLengthAccumulatedArray[bufferIdx];
  const gltfBufferViewEx = {
    buffer: bufferIdx,
    byteLength: uint8Array.byteLength,
    byteOffset: bufferViewByteLengthAccumulated,
    extras: {
      uint8Array
    }
  };
  const nextBufferViewBytesLengthAccumulated = DataUtil.addPaddingBytes(gltfBufferViewEx.byteLength, 4) + bufferViewByteLengthAccumulated;
  json.bufferViews.push(gltfBufferViewEx);
  json.extras.bufferViewByteLengthAccumulatedArray[bufferIdx] = nextBufferViewBytesLengthAccumulated;
  return gltfBufferViewEx;
}
function accumulateBufferViewByteLength(bufferViewByteLengthAccumulatedArray, bufferIdxToSet, gltf2BufferView) {
  const bufferViewLengthAligned = Is.exist(bufferViewByteLengthAccumulatedArray[bufferIdxToSet]) ? bufferViewByteLengthAccumulatedArray[bufferIdxToSet] + DataUtil.addPaddingBytes(gltf2BufferView.byteLength, 4) : DataUtil.addPaddingBytes(gltf2BufferView.byteLength, 4);
  return bufferViewLengthAligned;
}
function convertToGltfAnimationPathName(path) {
  switch (path) {
    case "translate":
      return "translation";
    case "quaternion":
      return "rotation";
    case "scale":
      return "scale";
    case "weights":
      return "weights";
    // case 'effekseer':
    //   return 'effekseer';
    default:
      throw new Error("Invalid Path Name");
  }
}
function isRuntimeOnlyAnimationPath(path) {
  return path.startsWith("vrmExpression/");
}
function alignAccessorByteOffsetTo4Bytes(byteOffset) {
  const alignSize = 4;
  if (byteOffset % 4 === 0) {
    return byteOffset;
  }
  return byteOffset + (alignSize - byteOffset % alignSize);
}
function alignBufferViewByteStrideTo4Bytes(byteStride) {
  const alignSize = 4;
  if (byteStride % 4 === 0) {
    return byteStride;
  }
  const byteStrideAlgined = byteStride + (alignSize - byteStride % alignSize);
  return byteStrideAlgined;
}
function isNumericArrayBufferView(view) {
  return typeof view.length === "number";
}
function createGltf2AnimationChannel(channel, samplerIdx, animation, entityIdx, targetOverride) {
  const pathName = channel.target.pathName;
  const overrides = Array.isArray(targetOverride) ? targetOverride : targetOverride ? [targetOverride] : void 0;
  if (overrides == null ? void 0 : overrides.length) {
    for (const override of overrides) {
      const target = {
        path: override.path
      };
      if (typeof override.node === "number") {
        target.node = override.node;
      }
      if (Is.exist(override.extensions)) {
        target.extensions = override.extensions;
      }
      animation.channels.push({
        sampler: samplerIdx,
        target
      });
    }
  } else {
    const channelJson = {
      sampler: samplerIdx,
      target: {
        path: convertToGltfAnimationPathName(pathName),
        node: entityIdx
      }
    };
    animation.channels.push(channelJson);
  }
  return samplerIdx + 1;
}
function createGltf2AnimationSampler(inputAccessorIdx, outputAccessorIdx, sampler, animation) {
  const samplerJson = {
    input: inputAccessorIdx,
    output: outputAccessorIdx,
    interpolation: sampler.interpolationMethod.GltfString
  };
  animation.samplers.push(samplerJson);
}
function alignBufferViewByteLength(bufferViewByteLengthAccumulated, bufferView) {
  const bufferViewEnd = bufferView.byteOffset + bufferView.byteLength;
  const alignedEnd = bufferViewEnd + DataUtil.calcPaddingBytes(bufferViewEnd, 4);
  const delta = alignedEnd - bufferViewByteLengthAccumulated;
  return Math.max(delta, 0);
}
function resolveVertexAttributeByteStride(rnBufferView, rnAccessor) {
  const candidates = [];
  const defaultStride = rnBufferView.defaultByteStride;
  if (defaultStride > 0) {
    candidates.push(defaultStride);
  }
  const accessorStride = rnAccessor.byteStride;
  if (accessorStride > 0) {
    candidates.push(accessorStride);
  }
  const elementSize = rnAccessor.elementSizeInBytes;
  if (elementSize > 0) {
    candidates.push(elementSize);
  }
  if (candidates.length === 0) {
    return void 0;
  }
  const resolved = Math.max(...candidates);
  const aligned = alignBufferViewByteStrideTo4Bytes(resolved);
  return Math.max(aligned, elementSize);
}
function generateGlbArrayBuffer(json, arraybuffer) {
  const headerBytes = 12;
  json.buffers[0].uri = void 0;
  let jsonStr = JSON.stringify(json, null, 2);
  let jsonArrayBuffer = DataUtil.stringToBuffer(jsonStr);
  const paddingBytes = DataUtil.calcPaddingBytes(jsonArrayBuffer.byteLength, 4);
  if (paddingBytes > 0) {
    for (let i = 0; i < paddingBytes; i++) {
      jsonStr += " ";
    }
    jsonArrayBuffer = DataUtil.stringToBuffer(jsonStr);
  }
  const jsonChunkLength = jsonArrayBuffer.byteLength;
  const headerAndChunk0 = headerBytes + 4 + 4 + jsonChunkLength;
  const totalBytes = headerAndChunk0 + 4 + 4 + arraybuffer.byteLength;
  const glbArrayBuffer = new ArrayBuffer(totalBytes);
  const dataView = new DataView(glbArrayBuffer);
  dataView.setUint32(0, 1179937895, true);
  dataView.setUint32(4, 2, true);
  dataView.setUint32(8, totalBytes, true);
  dataView.setUint32(12, jsonArrayBuffer.byteLength, true);
  dataView.setUint32(16, 1313821514, true);
  DataUtil.copyArrayBufferAs4Bytes({
    src: jsonArrayBuffer,
    dist: glbArrayBuffer,
    srcByteOffset: 0,
    copyByteLength: jsonArrayBuffer.byteLength,
    distByteOffset: 20
  });
  DataUtil.copyArrayBufferAs4Bytes({
    src: arraybuffer,
    dist: glbArrayBuffer,
    srcByteOffset: 0,
    copyByteLength: arraybuffer.byteLength,
    distByteOffset: 20 + jsonChunkLength + 8
  });
  dataView.setUint32(headerAndChunk0, arraybuffer.byteLength, true);
  dataView.setUint32(headerAndChunk0 + 4, 5130562, true);
  return glbArrayBuffer;
}
function calcBufferViewByteLengthAndByteOffset({
  accessorByteOffset,
  accessorCount,
  bufferViewByteStride,
  bufferViewByteOffset,
  sizeOfComponent,
  numberOfComponents
}) {
  const effectiveByteStride = bufferViewByteStride === 0 ? sizeOfComponent * numberOfComponents : bufferViewByteStride;
  if (bufferViewByteStride % sizeOfComponent !== 0) {
    throw Error(
      "glTF2: When byteStride is defined, it MUST be a multiple of the size of the accessor's component type."
    );
  }
  const effectiveByteStrideAligned = alignBufferViewByteStrideTo4Bytes(effectiveByteStride);
  const alignedAccessorByteOffset = alignAccessorByteOffsetTo4Bytes(accessorByteOffset);
  const bufferViewByteLength = alignedAccessorByteOffset + effectiveByteStrideAligned * (accessorCount - 1) + sizeOfComponent * numberOfComponents;
  const valByteLength = sizeOfComponent * numberOfComponents;
  const sumByteOffset = alignedAccessorByteOffset + bufferViewByteOffset;
  const paddingByte = valByteLength - sumByteOffset % valByteLength;
  const fixedBufferViewByteOffset = bufferViewByteOffset + paddingByte;
  const alignedBufferViewByteOffset = alignAccessorByteOffsetTo4Bytes(fixedBufferViewByteOffset);
  const fixedBufferViewByteLength = bufferViewByteLength;
  return {
    fixedBufferViewByteLength,
    fixedBufferViewByteOffset: alignedBufferViewByteOffset
  };
}
function clampWeight(value) {
  if (value < 0) {
    return 0;
  }
  if (value > 1) {
    return 1;
  }
  return value;
}
function sanitizeSkinWeight(weight) {
  if (!Number.isFinite(weight) || weight < 0) {
    return { value: 0, mutated: weight !== 0 };
  }
  if (weight > 1) {
    return { value: 1, mutated: true };
  }
  return { value: weight, mutated: false };
}
function getNormalizedUnsignedComponentMax(componentType) {
  if (componentType === ComponentType.UnsignedByte) {
    return 255;
  }
  if (componentType === ComponentType.UnsignedShort) {
    return 65535;
  }
  if (componentType === ComponentType.UnsignedInt) {
    return 4294967295;
  }
  return 1;
}
function createUnsignedTypedArray(componentType, length) {
  if (componentType === ComponentType.UnsignedByte) {
    return new Uint8Array(length);
  }
  if (componentType === ComponentType.UnsignedShort) {
    return new Uint16Array(length);
  }
  if (componentType === ComponentType.UnsignedInt) {
    return new Uint32Array(length);
  }
  throw new Error("Unsupported component type for normalized weights");
}
function calcAccessorIdxToSet(existingUniqueRnAccessors, rnAccessor) {
  const accessorIdx = existingUniqueRnAccessors.findIndex((accessor) => {
    return accessor.isSame(rnAccessor);
  });
  return accessorIdx;
}
function findBufferViewIdx(existingUniqueRnBufferViews, rnBufferView) {
  const bufferViewIdx = existingUniqueRnBufferViews.findIndex((bufferView) => bufferView.isSame(rnBufferView));
  return bufferViewIdx;
}
function calcBufferIdxToSet(existingUniqueRnBuffers, rnBuffer) {
  if (existingUniqueRnBuffers.length === 0) {
    existingUniqueRnBuffers.push(rnBuffer);
  }
  const bufferIdx = existingUniqueRnBuffers.findIndex((buffer) => buffer.isSame(rnBuffer));
  const bufferIdxToSet = bufferIdx === -1 ? existingUniqueRnBuffers.length : bufferIdx;
  if (bufferIdx === -1) {
    existingUniqueRnBuffers.push(rnBuffer);
  }
  return bufferIdxToSet;
}
function createGltf2BufferViewForAnimation({
  bufferIdx,
  bufferViewByteOffset,
  accessorByteOffset,
  accessorCount,
  bufferViewByteStride,
  componentType,
  compositionType,
  uint8Array
}) {
  const alignedAccessorByteOffset = alignAccessorByteOffsetTo4Bytes(accessorByteOffset);
  const { fixedBufferViewByteLength, fixedBufferViewByteOffset } = calcBufferViewByteLengthAndByteOffset({
    accessorByteOffset: alignedAccessorByteOffset,
    accessorCount,
    bufferViewByteStride,
    bufferViewByteOffset,
    sizeOfComponent: componentType.getSizeInBytes(),
    numberOfComponents: compositionType.getNumberOfComponents()
  });
  const gltfBufferViewEx = {
    buffer: bufferIdx,
    byteLength: fixedBufferViewByteLength,
    byteOffset: fixedBufferViewByteOffset,
    extras: {
      uint8Array
    }
  };
  return gltfBufferViewEx;
}
function createGltf2AccessorForAnimation({
  bufferViewIdx,
  accessorByteOffset,
  componentType,
  count,
  compositionType,
  min,
  max
}) {
  const alignedAccessorByteOffset = alignAccessorByteOffsetTo4Bytes(accessorByteOffset);
  const gltf2AccessorEx = {
    bufferView: bufferViewIdx,
    byteOffset: alignedAccessorByteOffset,
    componentType: ComponentType.toGltf2AccessorComponentType(componentType),
    count,
    type: compositionType.str,
    min,
    max,
    extras: {}
  };
  return gltf2AccessorEx;
}
var TANGENT_EPSILON = 1e-6;
var SKIN_WEIGHT_SUM_EPSILON = 1e-6;
var SKIN_WEIGHT_DIFF_EPSILON = 1e-6;
var SKIN_WEIGHT_RESIDUAL_TOLERANCE = 1e-6;
function accumulateVector3(array, index, x, y, z) {
  array[index * 3 + 0] += x;
  array[index * 3 + 1] += y;
  array[index * 3 + 2] += z;
}
function buildOrthonormalVector(normal) {
  if (!normal) {
    return { x: 1, y: 0, z: 0 };
  }
  const nx = normal.x;
  const ny = normal.y;
  const nz = normal.z;
  const normalLength = Math.hypot(nx, ny, nz);
  let ux = 0;
  let uy = 0;
  let uz = 1;
  if (normalLength > TANGENT_EPSILON) {
    const invLength = 1 / normalLength;
    const nnx = nx * invLength;
    const nny = ny * invLength;
    const nnz = nz * invLength;
    if (Math.abs(nnx) < 0.999) {
      ux = 1;
      uy = 0;
      uz = 0;
    } else {
      ux = 0;
      uy = 1;
      uz = 0;
    }
    const tx = uy * nnz - uz * nny;
    const ty = uz * nnx - ux * nnz;
    const tz = ux * nny - uy * nnx;
    const tLength = Math.hypot(tx, ty, tz);
    if (tLength > TANGENT_EPSILON) {
      const inv = 1 / tLength;
      return { x: tx * inv, y: ty * inv, z: tz * inv };
    }
  }
  return { x: 1, y: 0, z: 0 };
}
function normalizeTangentVector(tangent, normal, bitangent) {
  let tx = tangent.x;
  let ty = tangent.y;
  let tz = tangent.z;
  if (normal) {
    const dotNT = normal.x * tx + normal.y * ty + normal.z * tz;
    tx -= normal.x * dotNT;
    ty -= normal.y * dotNT;
    tz -= normal.z * dotNT;
  }
  let length = Math.hypot(tx, ty, tz);
  if (length <= TANGENT_EPSILON) {
    const fallback = buildOrthonormalVector(normal);
    tx = fallback.x;
    ty = fallback.y;
    tz = fallback.z;
    length = 1;
  } else {
    tx /= length;
    ty /= length;
    tz /= length;
  }
  let w = tangent.w !== 0 ? tangent.w >= 0 ? 1 : -1 : 1;
  if (normal && bitangent) {
    const crossX = normal.y * tz - normal.z * ty;
    const crossY = normal.z * tx - normal.x * tz;
    const crossZ = normal.x * ty - normal.y * tx;
    const handedness = crossX * bitangent.x + crossY * bitangent.y + crossZ * bitangent.z;
    if (handedness < 0) {
      w = -1;
    }
  }
  return { x: tx, y: ty, z: tz, w };
}
function processSkinWeightElement(accessor, elementIndex, baseIndex, componentCount, treatAsNormalizedUnsignedInt, normalizationDenominator, floatData) {
  let mutated = false;
  let sum = 0;
  for (let componentIndex = 0; componentIndex < componentCount; componentIndex++) {
    const offset = componentIndex * accessor.componentSizeInBytes;
    const rawValue = accessor.getScalarAt(elementIndex, offset, {});
    const scaled = treatAsNormalizedUnsignedInt ? rawValue / normalizationDenominator : rawValue;
    const sanitized = sanitizeSkinWeight(scaled);
    if (sanitized.mutated) {
      mutated = true;
    }
    floatData[baseIndex + componentIndex] = sanitized.value;
    sum += sanitized.value;
  }
  if (normalizeSkinWeightElement(floatData, baseIndex, componentCount, sum)) {
    mutated = true;
  }
  return mutated;
}
function normalizeSkinWeightElement(floatData, baseIndex, componentCount, sum) {
  if (sum > SKIN_WEIGHT_SUM_EPSILON) {
    if (Math.abs(sum - 1) > SKIN_WEIGHT_DIFF_EPSILON) {
      const invSum = 1 / sum;
      let normalizedSum = 0;
      for (let componentIndex = 0; componentIndex < componentCount; componentIndex++) {
        const normalized = Math.fround(floatData[baseIndex + componentIndex] * invSum);
        floatData[baseIndex + componentIndex] = normalized;
        normalizedSum += normalized;
      }
      const residual = 1 - normalizedSum;
      adjustWeightsForResidual(floatData, baseIndex, componentCount, residual, SKIN_WEIGHT_RESIDUAL_TOLERANCE);
      return true;
    }
    return false;
  }
  if (sum !== 0) {
    for (let componentIndex = 0; componentIndex < componentCount; componentIndex++) {
      floatData[baseIndex + componentIndex] = 0;
    }
    return true;
  }
  return false;
}
function scaleSkinWeightElementToUnsigned(floatData, baseIndex, componentCount, typedArray, maxValue) {
  const scaled = new Array(componentCount);
  let total = 0;
  for (let componentIndex = 0; componentIndex < componentCount; componentIndex++) {
    const clamped = Math.max(0, Math.min(floatData[baseIndex + componentIndex], 1));
    const value = Math.round(clamped * maxValue);
    scaled[componentIndex] = value;
    total += value;
  }
  let diff = maxValue - total;
  if (diff !== 0) {
    rebalanceScaledSkinWeights(diff, scaled, componentCount, maxValue, floatData, baseIndex);
  }
  for (let componentIndex = 0; componentIndex < componentCount; componentIndex++) {
    typedArray[baseIndex + componentIndex] = scaled[componentIndex];
  }
}
function rebalanceScaledSkinWeights(diff, scaled, componentCount, maxValue, floatData, baseIndex) {
  const indices = Array.from({ length: componentCount }, (_, idx) => idx).sort(
    (a, b) => floatData[baseIndex + b] - floatData[baseIndex + a]
  );
  for (const idx of indices) {
    if (diff === 0) {
      break;
    }
    if (diff > 0) {
      const available = maxValue - scaled[idx];
      if (available <= 0) {
        continue;
      }
      const delta = Math.min(available, diff);
      scaled[idx] += delta;
      diff -= delta;
    } else {
      const available = scaled[idx];
      if (available <= 0) {
        continue;
      }
      const delta = Math.min(available, -diff);
      scaled[idx] -= delta;
      diff += delta;
    }
  }
  if (diff !== 0 && indices.length > 0) {
    const idx = indices[0];
    const baseValue = scaled[idx];
    const newValue = Math.max(0, Math.min(maxValue, baseValue + diff));
    scaled[idx] = newValue;
  }
}
function adjustWeightsForResidual(data, offset, componentCount, residual, tolerance) {
  if (componentCount === 0 || Math.abs(residual) <= tolerance) {
    return;
  }
  const indices = Array.from({ length: componentCount }, (_, idx) => idx).sort(
    (a, b) => data[offset + b] - data[offset + a]
  );
  let remaining = residual;
  for (const localIndex of indices) {
    if (Math.abs(remaining) <= tolerance) {
      break;
    }
    const idx = offset + localIndex;
    const before = data[idx];
    const candidate = clampWeight(before + remaining);
    data[idx] = candidate;
    remaining -= candidate - before;
  }
  if (Math.abs(remaining) > tolerance) {
    const idx = offset + indices[0];
    const before = data[idx];
    const candidate = clampWeight(before + remaining);
    data[idx] = candidate;
  }
}
function createNormalizedFloatWeights(accessor, componentCount, elementCount, treatAsNormalizedUnsignedInt, normalizationDenominator) {
  const floatData = new Float32Array(elementCount * componentCount);
  let mutated = false;
  for (let elementIndex = 0; elementIndex < elementCount; elementIndex++) {
    const baseIndex = elementIndex * componentCount;
    const elementMutated = processSkinWeightElement(
      accessor,
      elementIndex,
      baseIndex,
      componentCount,
      treatAsNormalizedUnsignedInt,
      normalizationDenominator,
      floatData
    );
    if (elementMutated) {
      mutated = true;
    }
  }
  return { data: floatData, mutated };
}
function convertNormalizedWeightsToUnsigned(floatData, accessor, componentCount, elementCount, normalizationDenominator) {
  const typedArray = createUnsignedTypedArray(accessor.componentType, floatData.length);
  const maxValue = normalizationDenominator;
  for (let elementIndex = 0; elementIndex < elementCount; elementIndex++) {
    const baseIndex = elementIndex * componentCount;
    scaleSkinWeightElementToUnsigned(floatData, baseIndex, componentCount, typedArray, maxValue);
  }
  return createAccessorFromWeightsTypedArray(typedArray, accessor, accessor.componentType, true);
}
function createAccessorFromWeightsTypedArray(typedArray, baseAccessor, componentType, normalized) {
  const arrayBuffer = typedArray.buffer;
  const buffer = new Buffer({
    byteLength: arrayBuffer.byteLength,
    buffer: arrayBuffer,
    name: "NormalizedSkinWeightsBuffer",
    byteAlign: 4,
    bufferUsage: BufferUse.CPUGeneric,
    indexOfTheBufferUsage: 0
  });
  const bufferView = new BufferView({
    buffer,
    byteOffsetInBuffer: 0,
    defaultByteStride: 0,
    byteLength: arrayBuffer.byteLength,
    raw: arrayBuffer
  });
  const newAccessor = new Accessor({
    bufferView,
    byteOffsetInBufferView: 0,
    compositionType: baseAccessor.compositionType,
    componentType,
    byteStride: 0,
    count: baseAccessor.elementCount,
    raw: arrayBuffer,
    arrayLength: 1,
    normalized
  });
  return newAccessor;
}
function findPrimaryTexcoordAccessor(primitive) {
  var _a;
  const semantics = primitive.attributeSemantics;
  for (const semantic of semantics) {
    if (semantic.startsWith("TEXCOORD_")) {
      return (_a = primitive.getAttribute(semantic)) != null ? _a : void 0;
    }
  }
  return void 0;
}
function createTemporaryVec4Accessor(count) {
  const byteLength = count * 4 * 4;
  const buffer = new Buffer({
    byteLength,
    buffer: new ArrayBuffer(byteLength),
    name: "Gltf2Exporter_Tangent",
    byteAlign: 4,
    bufferUsage: BufferUse.CPUGeneric,
    indexOfTheBufferUsage: 0
  });
  const bufferView = buffer.takeBufferView({
    byteLengthToNeed: byteLength,
    byteStride: 0
  }).unwrapForce();
  return bufferView.takeAccessor({
    compositionType: CompositionType.Vec4,
    componentType: ComponentType.Float,
    count
  }).unwrapForce();
}
function normalizeNormals(accessor) {
  const componentCount = accessor.compositionType.getNumberOfComponents();
  const elementCount = accessor.elementCount;
  const normalData = new Float32Array(elementCount * componentCount);
  if (componentCount === 3) {
    for (let i = 0; i < elementCount; i++) {
      const vec = accessor.getVec3(i, {});
      normalData[i * 3 + 0] = vec.x;
      normalData[i * 3 + 1] = vec.y;
      normalData[i * 3 + 2] = vec.z;
    }
  } else if (componentCount === 2) {
    for (let i = 0; i < elementCount; i++) {
      const vec = accessor.getVec2(i, {});
      normalData[i * 2 + 0] = vec.x;
      normalData[i * 2 + 1] = vec.y;
    }
  } else if (componentCount === 4) {
    for (let i = 0; i < elementCount; i++) {
      const vec = accessor.getVec4(i, {});
      normalData[i * 4 + 0] = vec.x;
      normalData[i * 4 + 1] = vec.y;
      normalData[i * 4 + 2] = vec.z;
      normalData[i * 4 + 3] = vec.w;
    }
  } else {
    for (let i = 0; i < elementCount; i++) {
      normalData[i] = accessor.getScalar(i, {});
    }
  }
  for (let i = 0; i < elementCount; i++) {
    const offset = i * componentCount;
    let length = 0;
    for (let j = 0; j < componentCount; j++) {
      const value = normalData[offset + j];
      length += value * value;
    }
    length = Math.sqrt(length);
    if (length > 0) {
      for (let j = 0; j < componentCount; j++) {
        normalData[offset + j] /= length;
      }
    }
  }
  const arrayBuffer = normalData.buffer;
  const newBuffer = new Buffer({
    byteLength: arrayBuffer.byteLength,
    buffer: arrayBuffer,
    name: "NormalizedNormalsBuffer",
    byteAlign: 4,
    bufferUsage: BufferUse.CPUGeneric,
    indexOfTheBufferUsage: 0
  });
  const newBufferView = new BufferView({
    buffer: newBuffer,
    byteOffsetInBuffer: 0,
    defaultByteStride: 0,
    byteLength: normalData.byteLength,
    raw: arrayBuffer
  });
  const newAccessor = new Accessor({
    bufferView: newBufferView,
    byteOffsetInBufferView: 0,
    compositionType: accessor.compositionType,
    componentType: accessor.componentType,
    byteStride: 0,
    count: elementCount,
    raw: arrayBuffer,
    arrayLength: 1,
    normalized: false
  });
  return newAccessor;
}
function normalizeSkinWeights(accessor) {
  const componentCount = accessor.compositionType.getNumberOfComponents();
  const elementCount = accessor.elementCount;
  if (componentCount === 0 || elementCount === 0) {
    return accessor;
  }
  const treatAsNormalizedUnsignedInt = accessor.normalized && (accessor.componentType === ComponentType.UnsignedByte || accessor.componentType === ComponentType.UnsignedShort || accessor.componentType === ComponentType.UnsignedInt);
  const normalizationDenominator = treatAsNormalizedUnsignedInt ? getNormalizedUnsignedComponentMax(accessor.componentType) : 1;
  const normalizationResult = createNormalizedFloatWeights(
    accessor,
    componentCount,
    elementCount,
    treatAsNormalizedUnsignedInt,
    normalizationDenominator
  );
  if (!normalizationResult.mutated) {
    return accessor;
  }
  if (treatAsNormalizedUnsignedInt) {
    return convertNormalizedWeightsToUnsigned(
      normalizationResult.data,
      accessor,
      componentCount,
      elementCount,
      normalizationDenominator
    );
  }
  const componentTypeForFloat = accessor.componentType.isFloatingPoint() ? accessor.componentType : ComponentType.Float;
  const normalizedFlagForFloat = componentTypeForFloat === accessor.componentType ? accessor.normalized : false;
  return createAccessorFromWeightsTypedArray(
    normalizationResult.data,
    accessor,
    componentTypeForFloat,
    normalizedFlagForFloat
  );
}
function createGltf2BufferViewAndGltf2AccessorForInput(json, sampler, bufferIdx, bufferViewByteLengthAccumulated) {
  const componentType = ComponentType.fromTypedArray(
    ArrayBuffer.isView(sampler.input) ? sampler.input : new Float32Array(sampler.input)
  );
  const accessorCount = sampler.input.length;
  const gltf2BufferView = createGltf2BufferViewForAnimation({
    bufferIdx,
    bufferViewByteOffset: bufferViewByteLengthAccumulated,
    accessorByteOffset: 0,
    accessorCount,
    bufferViewByteStride: ComponentType.Float.getSizeInBytes(),
    componentType,
    compositionType: CompositionType.Scalar,
    uint8Array: new Uint8Array(
      ArrayBuffer.isView(sampler.input) ? sampler.input.buffer : new Float32Array(sampler.input).buffer
    )
  });
  json.bufferViews.push(gltf2BufferView);
  const gltf2Accessor = createGltf2AccessorForAnimation({
    bufferViewIdx: json.bufferViews.indexOf(gltf2BufferView),
    accessorByteOffset: 0,
    componentType,
    count: accessorCount,
    compositionType: CompositionType.Scalar,
    min: [sampler.input[0]],
    max: [sampler.input[sampler.input.length - 1]]
  });
  json.accessors.push(gltf2Accessor);
  bufferViewByteLengthAccumulated = alignBufferViewByteLength(bufferViewByteLengthAccumulated, gltf2BufferView);
  const inputAccessorIdx = json.accessors.indexOf(gltf2Accessor);
  return {
    inputAccessorIdx,
    inputBufferViewByteLengthAccumulated: bufferViewByteLengthAccumulated
  };
}
function createGltf2BufferViewAndGltf2AccessorForOutput(json, sampler, pathName, bufferIdx, bufferViewByteLengthAccumulated) {
  const componentType = ComponentType.fromTypedArray(
    ArrayBuffer.isView(sampler.output) ? sampler.output : new Float32Array(sampler.output)
  );
  const compositionType = pathName === "weights" ? CompositionType.Scalar : CompositionType.toGltf2AnimationAccessorCompositionType(sampler.outputComponentN);
  const accessorCount = pathName === "weights" ? sampler.output.length : sampler.output.length / sampler.outputComponentN;
  const gltf2BufferView = createGltf2BufferViewForAnimation({
    bufferIdx,
    bufferViewByteOffset: bufferViewByteLengthAccumulated,
    accessorByteOffset: 0,
    accessorCount,
    bufferViewByteStride: componentType.getSizeInBytes() * sampler.outputComponentN,
    componentType,
    compositionType,
    uint8Array: new Uint8Array(
      ArrayBuffer.isView(sampler.output) ? sampler.output.buffer : new Float32Array(sampler.output).buffer
    )
  });
  json.bufferViews.push(gltf2BufferView);
  const gltf2Accessor = createGltf2AccessorForAnimation({
    bufferViewIdx: json.bufferViews.indexOf(gltf2BufferView),
    accessorByteOffset: 0,
    componentType,
    count: accessorCount,
    compositionType
  });
  json.accessors.push(gltf2Accessor);
  bufferViewByteLengthAccumulated = alignBufferViewByteLength(bufferViewByteLengthAccumulated, gltf2BufferView);
  const outputAccessorIdx = json.accessors.indexOf(gltf2Accessor);
  return {
    outputAccessorIdx,
    outputBufferViewByteLengthAccumulated: bufferViewByteLengthAccumulated
  };
}
function createOrReuseGltf2BufferView(json, existingUniqueRnBuffers, existingUniqueRnBufferViews, rnBufferView, target) {
  const bufferViewIdx = findBufferViewIdx(existingUniqueRnBufferViews, rnBufferView);
  if (bufferViewIdx === -1) {
    const bufferIdxToSet = calcBufferIdxToSet(existingUniqueRnBuffers, rnBufferView.buffer);
    const gltf2BufferView2 = {
      buffer: bufferIdxToSet,
      byteLength: rnBufferView.byteLength,
      byteOffset: rnBufferView.byteOffsetInBuffer,
      extras: {
        uint8Array: rnBufferView.getUint8Array()
      }
    };
    if (Is.exist(target)) {
      gltf2BufferView2.target = target;
    }
    json.extras.bufferViewByteLengthAccumulatedArray[bufferIdxToSet] = accumulateBufferViewByteLength(
      json.extras.bufferViewByteLengthAccumulatedArray,
      bufferIdxToSet,
      gltf2BufferView2
    );
    existingUniqueRnBufferViews.push(rnBufferView);
    json.bufferViews.push(gltf2BufferView2);
    return gltf2BufferView2;
  }
  const gltf2BufferView = json.bufferViews[bufferViewIdx];
  return gltf2BufferView;
}
function createOrReuseGltf2Accessor(json, bufferViewIdxToSet, existingUniqueRnAccessors, rnAccessor) {
  const accessorIdx = calcAccessorIdxToSet(existingUniqueRnAccessors, rnAccessor);
  if (accessorIdx === -1) {
    const gltf2Accessor2 = {
      bufferView: bufferViewIdxToSet,
      byteOffset: rnAccessor.byteOffsetInBufferView,
      componentType: ComponentType.toGltf2AccessorComponentType(rnAccessor.componentType),
      count: rnAccessor.elementCount,
      type: CompositionType.toGltf2AccessorCompositionTypeString(
        rnAccessor.compositionType.getNumberOfComponents()
      ),
      extras: {
        uint8Array: void 0
      }
    };
    if (rnAccessor.compositionType.getNumberOfComponents() <= 4) {
      gltf2Accessor2.max = rnAccessor.max;
      gltf2Accessor2.min = rnAccessor.min;
    }
    existingUniqueRnAccessors.push(rnAccessor);
    json.accessors.push(gltf2Accessor2);
    return gltf2Accessor2;
  }
  const gltf2Accessor = json.accessors[accessorIdx];
  return gltf2Accessor;
}
var exportTangentAccessorCache = /* @__PURE__ */ new WeakMap();
function getExportTangentAccessorForPrimitive(primitive) {
  if (exportTangentAccessorCache.has(primitive)) {
    return exportTangentAccessorCache.get(primitive);
  }
  let accessor;
  const existingTangentAccessor = primitive.getAttribute(VertexAttribute.Tangent.XYZ);
  const normalAccessor = primitive.getAttribute(VertexAttribute.Normal.XYZ);
  if (Is.exist(existingTangentAccessor)) {
    accessor = createNormalizedTangentAccessor(existingTangentAccessor, normalAccessor);
  } else {
    accessor = createComputedTangentAccessor(primitive, normalAccessor);
  }
  if (Is.exist(accessor)) {
    exportTangentAccessorCache.set(primitive, accessor);
  }
  return accessor;
}
function createNormalizedTangentAccessor(source, normalAccessor) {
  const count = source.elementCount;
  const accessor = createTemporaryVec4Accessor(count);
  for (let i = 0; i < count; i++) {
    const tangent = source.getVec4(i, {});
    const normal = normalAccessor == null ? void 0 : normalAccessor.getVec3(i, {});
    const normalized = normalizeTangentVector(
      { x: tangent.x, y: tangent.y, z: tangent.z, w: tangent.w },
      normal ? { x: normal.x, y: normal.y, z: normal.z } : void 0
    );
    accessor.setVec4(i, normalized.x, normalized.y, normalized.z, normalized.w, {});
  }
  return accessor;
}
function createComputedTangentAccessor(primitive, normalAccessor) {
  const positionAccessor = primitive.getAttribute(VertexAttribute.Position.XYZ);
  if (Is.not.exist(positionAccessor)) {
    return void 0;
  }
  const texcoordAccessor = findPrimaryTexcoordAccessor(primitive);
  if (Is.not.exist(texcoordAccessor)) {
    return void 0;
  }
  const vertexCount = positionAccessor.elementCount;
  if (vertexCount === 0) {
    return void 0;
  }
  const accessor = createTemporaryVec4Accessor(vertexCount);
  const tangentSums = new Float32Array(vertexCount * 3);
  const bitangentSums = new Float32Array(vertexCount * 3);
  const indicesAccessor = primitive.indicesAccessor;
  const vertexCountAsIndicesBased = primitive.getVertexCountAsIndicesBased();
  let incrementNum = 3;
  const primitiveMode = primitive.primitiveMode;
  if (primitiveMode === PrimitiveMode.TriangleStrip || primitiveMode === PrimitiveMode.TriangleFan) {
    incrementNum = 1;
  }
  const extractIndex = (i) => indicesAccessor ? indicesAccessor.getScalar(i, {}) : i;
  for (let i = 0; i < vertexCountAsIndicesBased - 2; i += incrementNum) {
    const i0 = extractIndex(i);
    const i1 = extractIndex(i + 1);
    const i2 = extractIndex(i + 2);
    if (i0 === i1 || i1 === i2 || i0 === i2) {
      continue;
    }
    const pos0 = positionAccessor.getVec3(i0, {});
    const pos1 = positionAccessor.getVec3(i1, {});
    const pos2 = positionAccessor.getVec3(i2, {});
    const uv0 = texcoordAccessor.getVec2(i0, {});
    const uv1 = texcoordAccessor.getVec2(i1, {});
    const uv2 = texcoordAccessor.getVec2(i2, {});
    const edge1x = pos1.x - pos0.x;
    const edge1y = pos1.y - pos0.y;
    const edge1z = pos1.z - pos0.z;
    const edge2x = pos2.x - pos0.x;
    const edge2y = pos2.y - pos0.y;
    const edge2z = pos2.z - pos0.z;
    const deltaUv1x = uv1.x - uv0.x;
    const deltaUv1y = uv1.y - uv0.y;
    const deltaUv2x = uv2.x - uv0.x;
    const deltaUv2y = uv2.y - uv0.y;
    const denom = deltaUv1x * deltaUv2y - deltaUv2x * deltaUv1y;
    if (Math.abs(denom) <= TANGENT_EPSILON) {
      continue;
    }
    const r = 1 / denom;
    const tangentX = (deltaUv2y * edge1x - deltaUv1y * edge2x) * r;
    const tangentY = (deltaUv2y * edge1y - deltaUv1y * edge2y) * r;
    const tangentZ = (deltaUv2y * edge1z - deltaUv1y * edge2z) * r;
    const bitangentX = (deltaUv1x * edge2x - deltaUv2x * edge1x) * r;
    const bitangentY = (deltaUv1x * edge2y - deltaUv2x * edge1y) * r;
    const bitangentZ = (deltaUv1x * edge2z - deltaUv2x * edge1z) * r;
    accumulateVector3(tangentSums, i0, tangentX, tangentY, tangentZ);
    accumulateVector3(tangentSums, i1, tangentX, tangentY, tangentZ);
    accumulateVector3(tangentSums, i2, tangentX, tangentY, tangentZ);
    accumulateVector3(bitangentSums, i0, bitangentX, bitangentY, bitangentZ);
    accumulateVector3(bitangentSums, i1, bitangentX, bitangentY, bitangentZ);
    accumulateVector3(bitangentSums, i2, bitangentX, bitangentY, bitangentZ);
  }
  for (let vertexIndex = 0; vertexIndex < vertexCount; vertexIndex++) {
    const tangent = {
      x: tangentSums[vertexIndex * 3 + 0],
      y: tangentSums[vertexIndex * 3 + 1],
      z: tangentSums[vertexIndex * 3 + 2],
      w: 1
    };
    const bitangent = {
      x: bitangentSums[vertexIndex * 3 + 0],
      y: bitangentSums[vertexIndex * 3 + 1],
      z: bitangentSums[vertexIndex * 3 + 2]
    };
    const normal = normalAccessor == null ? void 0 : normalAccessor.getVec3(vertexIndex, {});
    const normalized = normalizeTangentVector(
      tangent,
      normal ? { x: normal.x, y: normal.y, z: normal.z } : void 0,
      bitangent
    );
    accessor.setVec4(vertexIndex, normalized.x, normalized.y, normalized.z, normalized.w, {});
  }
  return accessor;
}
function createOrReuseGltf2BufferViewForVertexAttributeBuffer(json, existingUniqueRnBuffers, existingUniqueRnBufferViews, rnBufferView, rnAccessor) {
  var _a;
  const bufferViewIdx = findBufferViewIdx(existingUniqueRnBufferViews, rnBufferView);
  if (bufferViewIdx === -1) {
    const bufferIdxToSet = calcBufferIdxToSet(existingUniqueRnBuffers, rnBufferView.buffer);
    const gltf2BufferView2 = {
      buffer: bufferIdxToSet,
      byteLength: rnBufferView.byteLength,
      byteOffset: rnBufferView.byteOffsetInBuffer,
      extras: {
        uint8Array: rnBufferView.getUint8Array()
      }
    };
    gltf2BufferView2.target = GL_ARRAY_BUFFER;
    const resolvedByteStride2 = resolveVertexAttributeByteStride(rnBufferView, rnAccessor);
    if (Is.exist(resolvedByteStride2)) {
      gltf2BufferView2.byteStride = resolvedByteStride2;
    }
    json.extras.bufferViewByteLengthAccumulatedArray[bufferIdxToSet] = accumulateBufferViewByteLength(
      json.extras.bufferViewByteLengthAccumulatedArray,
      bufferIdxToSet,
      gltf2BufferView2
    );
    existingUniqueRnBufferViews.push(rnBufferView);
    json.bufferViews.push(gltf2BufferView2);
    return gltf2BufferView2;
  }
  const gltf2BufferView = json.bufferViews[bufferViewIdx];
  const resolvedByteStride = resolveVertexAttributeByteStride(rnBufferView, rnAccessor);
  if (Is.exist(resolvedByteStride)) {
    const currentStride = (_a = gltf2BufferView.byteStride) != null ? _a : 0;
    if (currentStride === 0 || currentStride < resolvedByteStride) {
      gltf2BufferView.byteStride = resolvedByteStride;
    }
  }
  return gltf2BufferView;
}
function doesRhodoniteMaterialRequireTangents(material) {
  if (Is.not.exist(material)) {
    return false;
  }
  const hasTexture = (name) => {
    var _a;
    return Is.exist((_a = getParamByName(material, name)) == null ? void 0 : _a.texture);
  };
  return hasTexture("normalTexture") || hasTexture("clearcoatNormalTexture");
}
function setupBlendShapeData(entity, rnPrimitive, primitive, json, existingUniqueRnBuffers, existingUniqueRnBufferViews, existingUniqueRnAccessors) {
  var _a;
  const blendShapeComponent = entity.tryToGetBlendShape();
  if (Is.exist(blendShapeComponent)) {
    const targets = rnPrimitive.getBlendShapeTargets();
    if (Is.not.exist(primitive.targets)) {
      primitive.targets = [];
    }
    const targetNames = blendShapeComponent.targetNames;
    if (targets.length > 0) {
      const limitedTargetNames = targets.map((_, idx) => {
        var _a2;
        return (_a2 = targetNames[idx]) != null ? _a2 : `MorphTarget_${idx}`;
      });
      primitive.extras = (_a = primitive.extras) != null ? _a : {};
      primitive.extras.targetNames = limitedTargetNames;
    }
    for (const target of targets) {
      const targetJson = {};
      for (const [attributeName, rnAccessor] of target.entries()) {
        const gltf2BufferView = createOrReuseGltf2BufferView(
          json,
          existingUniqueRnBuffers,
          existingUniqueRnBufferViews,
          rnAccessor.bufferView,
          GL_ARRAY_BUFFER
        );
        const gltf2Accessor = createOrReuseGltf2Accessor(
          json,
          json.bufferViews.indexOf(gltf2BufferView),
          existingUniqueRnAccessors,
          rnAccessor
        );
        const accessorIdx = json.accessors.indexOf(gltf2Accessor);
        const attributeJoinedString = attributeName;
        const attribute = attributeJoinedString.split(".")[0];
        targetJson[attribute] = accessorIdx;
      }
      primitive.targets.push(targetJson);
    }
  }
}
async function handleTextureImage(json, bufferIdx, blob, option, glTF2ImageEx, resolve, rejected, gltf2ExportType = "glTF") {
  if (option.type === gltf2ExportType) {
    setTimeout(() => {
      const a = document.createElement("a");
      const e = new MouseEvent("click");
      a.href = URL.createObjectURL(blob);
      a.download = glTF2ImageEx.uri;
      a.dispatchEvent(e);
      URL.revokeObjectURL(a.href);
    }, Math.random() * 5e3);
    resolve();
  } else {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      const arrayBuffer = reader.result;
      const gltf2BufferView = createAndAddGltf2BufferView(
        json,
        bufferIdx,
        new Uint8ClampedArray(arrayBuffer)
      );
      glTF2ImageEx.bufferView = json.bufferViews.indexOf(gltf2BufferView);
      glTF2ImageEx.mimeType = "image/png";
      glTF2ImageEx.uri = void 0;
      resolve();
    });
    reader.addEventListener("error", () => {
      rejected(reader.error);
    });
    reader.readAsArrayBuffer(blob);
  }
}
function __createBufferViewsAndAccessorsOfSkin(json, entities, existingUniqueRnBuffers, existingUniqueRnBufferViews, existingUniqueRnAccessors) {
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    const skeletalComponent = entity.tryToGetSkeletal();
    if (Is.not.exist(skeletalComponent)) {
      continue;
    }
    json.extras.rnSkins.push(skeletalComponent.entity);
    const jointSceneComponentsOfTheEntity = skeletalComponent.getJoints();
    const jointIndicesOfTheEntity = [];
    for (const jointSceneComponent of jointSceneComponentsOfTheEntity) {
      entities.forEach((entityObj, j) => {
        if (jointSceneComponent.entity === entityObj) {
          jointIndicesOfTheEntity.push(j);
        }
      });
    }
    const inverseBindMatRnAccessor = skeletalComponent.getInverseBindMatricesAccessor();
    if (Is.exist(inverseBindMatRnAccessor)) {
      const gltf2BufferView = createOrReuseGltf2BufferView(
        json,
        existingUniqueRnBuffers,
        existingUniqueRnBufferViews,
        inverseBindMatRnAccessor.bufferView
      );
      createOrReuseGltf2Accessor(
        json,
        json.bufferViews.indexOf(gltf2BufferView),
        existingUniqueRnAccessors,
        inverseBindMatRnAccessor
      );
    }
    const topOfJointsSkeletonSceneComponent = skeletalComponent.topOfJointsHierarchy;
    const bindShapeMatrix = skeletalComponent._bindShapeMatrix;
    let skeletalIdx = -1;
    if (Is.exist(topOfJointsSkeletonSceneComponent)) {
      const skeletalEntity = topOfJointsSkeletonSceneComponent.entity;
      skeletalIdx = entities.indexOf(skeletalEntity);
    } else {
      skeletalIdx = jointIndicesOfTheEntity[0];
    }
    const skinJson = {
      joints: jointIndicesOfTheEntity,
      inverseBindMatrices: json.accessors.length - 1,
      skeleton: skeletalIdx >= 0 ? skeletalIdx : void 0,
      bindShapeMatrix: bindShapeMatrix == null ? void 0 : bindShapeMatrix.flattenAsArray()
    };
    json.skins.push(skinJson);
  }
}
function __createBufferViewsAndAccessorsOfMesh(json, entities, existingUniqueRnBuffers, existingUniqueRnBufferViews, existingUniqueRnAccessors) {
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    const meshComponent = entity.tryToGetMesh();
    if (Is.exist(meshComponent) && meshComponent.mesh) {
      const mesh = { primitives: [] };
      const rnMesh = meshComponent.mesh;
      const primitiveCount = rnMesh.getPrimitiveNumber();
      for (let j = 0; j < primitiveCount; j++) {
        const rnPrimitive = rnMesh.getPrimitiveAt(j);
        const primitive = {
          attributes: {},
          mode: rnPrimitive.primitiveMode.index
        };
        const rnIndicesAccessor = rnPrimitive.indicesAccessor;
        if (Is.exist(rnIndicesAccessor)) {
          const rnBufferView = rnIndicesAccessor.bufferView;
          const gltf2BufferView = createOrReuseGltf2BufferView(
            json,
            existingUniqueRnBuffers,
            existingUniqueRnBufferViews,
            rnBufferView,
            GL_ELEMENT_ARRAY_BUFFER
          );
          const gltf2Accessor = createOrReuseGltf2Accessor(
            json,
            json.bufferViews.indexOf(gltf2BufferView),
            existingUniqueRnAccessors,
            rnIndicesAccessor
          );
          const accessorIdx = json.accessors.indexOf(gltf2Accessor);
          primitive.indices = accessorIdx;
        }
        const exportAttributeSemantics = rnPrimitive.attributeSemantics.concat();
        const exportAttributeAccessors = rnPrimitive.attributeAccessors.concat();
        const needsTangents = doesRhodoniteMaterialRequireTangents(rnPrimitive.material);
        if (needsTangents) {
          const tangentSemanticIndex = exportAttributeSemantics.findIndex((semantic) => semantic.startsWith("TANGENT"));
          const exportTangentAccessor = getExportTangentAccessorForPrimitive(rnPrimitive);
          if (Is.exist(exportTangentAccessor)) {
            if (tangentSemanticIndex >= 0) {
              exportAttributeAccessors[tangentSemanticIndex] = exportTangentAccessor;
            } else {
              exportAttributeSemantics.push(VertexAttribute.Tangent.XYZ);
              exportAttributeAccessors.push(exportTangentAccessor);
            }
          }
        }
        for (let attrIndex = 0; attrIndex < exportAttributeAccessors.length; attrIndex++) {
          const attributeJoinedString = exportAttributeSemantics[attrIndex];
          const attributeName = attributeJoinedString.split(".")[0];
          if (attributeName === "BARY_CENTRIC_COORD") {
            continue;
          }
          const rnAttributeAccessor = exportAttributeAccessors[attrIndex];
          let normalizedAccessor = rnAttributeAccessor;
          if (attributeName === "NORMAL") {
            normalizedAccessor = normalizeNormals(rnAttributeAccessor);
          } else if (attributeName === "WEIGHTS_0") {
            normalizedAccessor = normalizeSkinWeights(rnAttributeAccessor);
          }
          const rnBufferView = normalizedAccessor.bufferView;
          const gltf2BufferView = createOrReuseGltf2BufferViewForVertexAttributeBuffer(
            json,
            existingUniqueRnBuffers,
            existingUniqueRnBufferViews,
            rnBufferView,
            normalizedAccessor
          );
          const gltf2Accessor = createOrReuseGltf2Accessor(
            json,
            json.bufferViews.indexOf(gltf2BufferView),
            existingUniqueRnAccessors,
            normalizedAccessor
          );
          const accessorIdx = json.accessors.indexOf(gltf2Accessor);
          primitive.attributes[attributeName] = accessorIdx;
        }
        setupBlendShapeData(
          entity,
          rnPrimitive,
          primitive,
          json,
          existingUniqueRnBuffers,
          existingUniqueRnBufferViews,
          existingUniqueRnAccessors
        );
        mesh.primitives[j] = primitive;
      }
      json.meshes.push(mesh);
    }
  }
}
function __createBufferViewsAndAccessorsOfAnimation(json, entities, options) {
  var _a;
  let sumOfBufferViewByteLengthAccumulated = 0;
  const bufferIdx = json.extras.bufferViewByteLengthAccumulatedArray.length;
  const animationRegistry = /* @__PURE__ */ new Map();
  const acquireAnimation = (trackName) => {
    let entry = animationRegistry.get(trackName);
    if (Is.not.exist(entry)) {
      const animation = {
        name: trackName,
        channels: [],
        samplers: []
      };
      json.animations.push(animation);
      entry = { animation, samplerIdx: 0 };
      animationRegistry.set(trackName, entry);
    }
    return entry;
  };
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    const animationComponent = entity.tryToGetAnimation();
    if (Is.exist(animationComponent)) {
      const rnAnimationTrack = animationComponent.getAnimationChannelsOfTrack();
      const rnChannels = rnAnimationTrack.values();
      for (const rnChannel of rnChannels) {
        if (rnChannel.target.pathName === "effekseer") {
          continue;
        }
        const animatedValue = rnChannel.animatedValue;
        const trackNames = animatedValue.getAllTrackNames();
        for (const trackName of trackNames) {
          const targetOverride = (_a = options == null ? void 0 : options.resolveAnimationTarget) == null ? void 0 : _a.call(options, {
            channel: rnChannel,
            entityIdx: i,
            trackName
          });
          if (targetOverride === null) {
            continue;
          }
          const animationEntry = acquireAnimation(trackName);
          const animation = animationEntry.animation;
          const { inputAccessorIdx, inputBufferViewByteLengthAccumulated } = createGltf2BufferViewAndGltf2AccessorForInput(
            json,
            animatedValue.getAnimationSampler(trackName),
            bufferIdx,
            sumOfBufferViewByteLengthAccumulated
          );
          sumOfBufferViewByteLengthAccumulated += inputBufferViewByteLengthAccumulated;
          const { outputAccessorIdx, outputBufferViewByteLengthAccumulated } = createGltf2BufferViewAndGltf2AccessorForOutput(
            json,
            animatedValue.getAnimationSampler(trackName),
            rnChannel.target.pathName,
            bufferIdx,
            sumOfBufferViewByteLengthAccumulated
          );
          sumOfBufferViewByteLengthAccumulated += outputBufferViewByteLengthAccumulated;
          animationEntry.samplerIdx = createGltf2AnimationChannel(
            rnChannel,
            animationEntry.samplerIdx,
            animation,
            i,
            targetOverride != null ? targetOverride : void 0
          );
          createGltf2AnimationSampler(
            inputAccessorIdx,
            outputAccessorIdx,
            animatedValue.getAnimationSampler(trackName),
            animation
          );
        }
      }
    }
  }
  json.extras.bufferViewByteLengthAccumulatedArray.push(sumOfBufferViewByteLengthAccumulated);
}
function __deleteEmptyArrays(json) {
  if (json.accessors.length === 0) {
    json.accessors = void 0;
  }
  if (json.bufferViews.length === 0) {
    json.bufferViews = void 0;
  }
  if (json.materials.length === 0) {
    json.materials = void 0;
  }
  if (json.meshes.length === 0) {
    json.meshes = void 0;
  }
  if (json.skins.length === 0) {
    json.skins = void 0;
  }
  if (json.textures.length === 0) {
    json.textures = void 0;
  }
  if (json.images.length === 0) {
    json.images = void 0;
  }
  if (json.samplers.length === 0) {
    json.samplers = void 0;
  }
  if (json.animations.length === 0) {
    json.animations = void 0;
  }
  if (Is.exist(json.extensionsUsed) && json.extensionsUsed.length === 0) {
    json.extensionsUsed = void 0;
  }
  if (json.cameras.length === 0) {
    json.cameras = void 0;
  }
  json.extras = void 0;
}
function __doesMaterialRequireTangents(material) {
  if (Is.exist(material.normalTexture)) {
    return true;
  }
  const extensions = material.extensions;
  const clearcoatExtension = extensions == null ? void 0 : extensions.KHR_materials_clearcoat;
  if (Is.exist(clearcoatExtension == null ? void 0 : clearcoatExtension.clearcoatNormalTexture)) {
    return true;
  }
  const anisotropyExtension = extensions == null ? void 0 : extensions.KHR_materials_anisotropy;
  if (Is.exist(anisotropyExtension)) {
    if (Is.exist(anisotropyExtension.anisotropyTexture)) {
      return true;
    }
    if (Is.exist(anisotropyExtension.anisotropyStrength) && anisotropyExtension.anisotropyStrength !== 0) {
      return true;
    }
  }
  return false;
}
function __collectUsedTexCoordSetIndices(material) {
  const usedTexCoords = /* @__PURE__ */ new Set();
  const visit = (node) => {
    var _a, _b;
    if (node == null || typeof node !== "object") {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const info = node;
    if (typeof info.index === "number") {
      usedTexCoords.add(typeof info.texCoord === "number" ? info.texCoord : 0);
      const transformTexCoord = (_b = (_a = info.extensions) == null ? void 0 : _a.KHR_texture_transform) == null ? void 0 : _b.texCoord;
      if (typeof transformTexCoord === "number") {
        usedTexCoords.add(transformTexCoord);
      }
    }
    for (const value of Object.values(node)) {
      visit(value);
    }
  };
  visit(material);
  return usedTexCoords;
}
function __pruneUnusedVertexAttributes(primitive, material) {
  var _a;
  if (((_a = material.extensions) == null ? void 0 : _a.RHODONITE_materials_node) != null) {
    return;
  }
  const attributes = primitive.attributes;
  if (!__doesMaterialRequireTangents(material) && Is.exist(attributes.TANGENT)) {
    attributes.TANGENT = void 0;
  }
  const usedTexCoords = __collectUsedTexCoordSetIndices(material);
  if (usedTexCoords.size === 0) {
    for (const attributeName of Object.keys(attributes)) {
      if (attributeName.startsWith("TEXCOORD_")) {
        delete attributes[attributeName];
      }
    }
    return;
  }
  for (const attributeName of Object.keys(attributes)) {
    if (!attributeName.startsWith("TEXCOORD_")) {
      continue;
    }
    const texCoordIndex = Number(attributeName.substring("TEXCOORD_".length));
    if (Number.isNaN(texCoordIndex) || !usedTexCoords.has(texCoordIndex)) {
      delete attributes[attributeName];
    }
  }
}
function __removeUnusedAccessorsAndBufferViews(json) {
  if (json.accessors.length === 0) {
    __recalculateBufferViewAccumulators(json);
    return;
  }
  __removeUnusedAccessors(json);
  if (json.bufferViews.length === 0) {
    __recalculateBufferViewAccumulators(json);
    return;
  }
  __removeUnusedBufferViews(json);
  __recalculateBufferViewAccumulators(json);
}
function __removeUnusedAccessors(json) {
  const usedAccessorIndices = __collectUsedAccessorIndices(json);
  const result = __filterItemsByUsage(json.accessors, usedAccessorIndices);
  if (!result) {
    return;
  }
  const { filtered, indexMap } = result;
  json.accessors = filtered;
  __remapAccessorReferences(json, indexMap);
}
function __collectUsedAccessorIndices(json) {
  const usedAccessorIndices = /* @__PURE__ */ new Set();
  const registerAccessor = (candidate) => {
    if (typeof candidate === "number" && candidate >= 0) {
      usedAccessorIndices.add(candidate);
    }
  };
  __collectAccessorIndicesFromMeshes(json, registerAccessor);
  __collectAccessorIndicesFromSkins(json, registerAccessor);
  __collectAccessorIndicesFromAnimations(json, registerAccessor);
  return usedAccessorIndices;
}
function __collectAccessorIndicesFromMeshes(json, register) {
  if (Is.not.exist(json.meshes)) {
    return;
  }
  for (const mesh of json.meshes) {
    if (Is.not.exist(mesh == null ? void 0 : mesh.primitives)) {
      continue;
    }
    for (const primitive of mesh.primitives) {
      register(primitive.indices);
      const attributes = primitive.attributes;
      if (Is.exist(attributes)) {
        for (const key of Object.keys(attributes)) {
          register(attributes[key]);
        }
      }
      if (Array.isArray(primitive.targets)) {
        for (const target of primitive.targets) {
          const targetAttributes = target;
          for (const key of Object.keys(targetAttributes)) {
            register(targetAttributes[key]);
          }
        }
      }
    }
  }
}
function __collectAccessorIndicesFromSkins(json, register) {
  if (Is.not.exist(json.skins)) {
    return;
  }
  for (const skin of json.skins) {
    register(skin.inverseBindMatrices);
  }
}
function __collectAccessorIndicesFromAnimations(json, register) {
  if (Is.not.exist(json.animations)) {
    return;
  }
  for (const animation of json.animations) {
    if (Is.not.exist(animation == null ? void 0 : animation.samplers)) {
      continue;
    }
    for (const sampler of animation.samplers) {
      register(sampler.input);
      register(sampler.output);
    }
  }
}
function __remapAccessorReferences(json, indexMap) {
  const mapAccessorIndex = (candidate) => {
    if (typeof candidate !== "number") {
      return void 0;
    }
    return indexMap.get(candidate);
  };
  if (Is.exist(json.meshes)) {
    for (const mesh of json.meshes) {
      if (Is.not.exist(mesh == null ? void 0 : mesh.primitives)) {
        continue;
      }
      for (const primitive of mesh.primitives) {
        if (typeof primitive.indices === "number") {
          const mapped = mapAccessorIndex(primitive.indices);
          primitive.indices = typeof mapped === "number" ? mapped : void 0;
        }
        const attributes = primitive.attributes;
        __remapAccessorAttributeRecord(attributes, mapAccessorIndex);
        if (Array.isArray(primitive.targets)) {
          for (const target of primitive.targets) {
            __remapAccessorAttributeRecord(target, mapAccessorIndex);
          }
        }
      }
    }
  }
  if (Is.exist(json.skins)) {
    for (const skin of json.skins) {
      if (typeof skin.inverseBindMatrices === "number") {
        const mapped = mapAccessorIndex(skin.inverseBindMatrices);
        skin.inverseBindMatrices = typeof mapped === "number" ? mapped : void 0;
      }
    }
  }
  if (Is.exist(json.animations)) {
    for (const animation of json.animations) {
      if (Is.not.exist(animation == null ? void 0 : animation.samplers)) {
        continue;
      }
      for (const sampler of animation.samplers) {
        const mappedInput = mapAccessorIndex(sampler.input);
        const mappedOutput = mapAccessorIndex(sampler.output);
        if (typeof mappedInput === "number") {
          sampler.input = mappedInput;
        }
        if (typeof mappedOutput === "number") {
          sampler.output = mappedOutput;
        }
      }
    }
  }
}
function __remapAccessorAttributeRecord(attributes, mapAccessorIndex) {
  if (Is.not.exist(attributes)) {
    return;
  }
  for (const key of Object.keys(attributes)) {
    const mapped = mapAccessorIndex(attributes[key]);
    if (typeof mapped === "number") {
      attributes[key] = mapped;
    } else {
      delete attributes[key];
    }
  }
}
function __removeUnusedBufferViews(json) {
  const usedBufferViewIndices = __collectUsedBufferViewIndices(json);
  const result = __filterItemsByUsage(json.bufferViews, usedBufferViewIndices);
  if (!result) {
    return;
  }
  const { filtered, indexMap } = result;
  json.bufferViews = filtered;
  __remapBufferViewReferences(json, indexMap);
}
function __collectUsedBufferViewIndices(json) {
  const usedBufferViewIndices = /* @__PURE__ */ new Set();
  for (const accessor of json.accessors) {
    if (typeof accessor.bufferView === "number") {
      usedBufferViewIndices.add(accessor.bufferView);
    }
  }
  if (Is.exist(json.images)) {
    for (const image of json.images) {
      if (typeof image.bufferView === "number") {
        usedBufferViewIndices.add(image.bufferView);
      }
    }
  }
  return usedBufferViewIndices;
}
function __remapBufferViewReferences(json, indexMap) {
  for (const accessor of json.accessors) {
    if (typeof accessor.bufferView === "number") {
      const mapped = indexMap.get(accessor.bufferView);
      accessor.bufferView = typeof mapped === "number" ? mapped : void 0;
    }
  }
  if (Is.exist(json.images)) {
    for (const image of json.images) {
      if (typeof image.bufferView === "number") {
        const mapped = indexMap.get(image.bufferView);
        image.bufferView = typeof mapped === "number" ? mapped : void 0;
      }
    }
  }
}
function __filterItemsByUsage(items, usedIndices) {
  if (usedIndices.size === items.length) {
    return void 0;
  }
  const filtered = [];
  const indexMap = /* @__PURE__ */ new Map();
  items.forEach((item, idx) => {
    if (usedIndices.has(idx)) {
      indexMap.set(idx, filtered.length);
      filtered.push(item);
    }
  });
  return { filtered, indexMap };
}
function __recalculateBufferViewAccumulators(json) {
  var _a, _b;
  if (Is.not.exist(json.buffers) || json.buffers.length === 0) {
    json.extras.bufferViewByteLengthAccumulatedArray = [];
    return;
  }
  const accumulators = new Array(json.buffers.length).fill(0);
  for (const bufferView of json.bufferViews) {
    const bufferIdx = typeof bufferView.buffer === "number" ? bufferView.buffer : 0;
    const sourceLength = (_b = (_a = bufferView.extras) == null ? void 0 : _a.uint8Array) == null ? void 0 : _b.byteLength;
    const effectiveLength = Math.max(bufferView.byteLength, Is.exist(sourceLength) ? sourceLength : 0);
    const alignedLength = DataUtil.addPaddingBytes(effectiveLength, 4);
    accumulators[bufferIdx] += alignedLength;
  }
  json.extras.bufferViewByteLengthAccumulatedArray = accumulators;
}
export {
  SKIN_WEIGHT_DIFF_EPSILON,
  SKIN_WEIGHT_RESIDUAL_TOLERANCE,
  SKIN_WEIGHT_SUM_EPSILON,
  TANGENT_EPSILON,
  __collectAccessorIndicesFromAnimations,
  __collectAccessorIndicesFromMeshes,
  __collectAccessorIndicesFromSkins,
  __collectUsedAccessorIndices,
  __collectUsedBufferViewIndices,
  __collectUsedTexCoordSetIndices,
  __createBufferViewsAndAccessorsOfAnimation,
  __createBufferViewsAndAccessorsOfMesh,
  __createBufferViewsAndAccessorsOfSkin,
  __deleteEmptyArrays,
  __doesMaterialRequireTangents,
  __filterItemsByUsage,
  __pruneUnusedVertexAttributes,
  __recalculateBufferViewAccumulators,
  __remapAccessorAttributeRecord,
  __remapAccessorReferences,
  __remapBufferViewReferences,
  __removeUnusedAccessors,
  __removeUnusedAccessorsAndBufferViews,
  __removeUnusedBufferViews,
  accumulateBufferViewByteLength,
  accumulateVector3,
  adjustWeightsForResidual,
  alignAccessorByteOffsetTo4Bytes,
  alignBufferViewByteLength,
  alignBufferViewByteStrideTo4Bytes,
  buildOrthonormalVector,
  calcAccessorIdxToSet,
  calcBufferIdxToSet,
  calcBufferViewByteLengthAndByteOffset,
  clampWeight,
  convertNormalizedWeightsToUnsigned,
  convertToGltfAnimationPathName,
  createAccessorFromWeightsTypedArray,
  createAndAddGltf2BufferView,
  createComputedTangentAccessor,
  createGltf2AccessorForAnimation,
  createGltf2AnimationChannel,
  createGltf2AnimationSampler,
  createGltf2BufferViewAndGltf2AccessorForInput,
  createGltf2BufferViewAndGltf2AccessorForOutput,
  createGltf2BufferViewForAnimation,
  createNormalizedFloatWeights,
  createNormalizedTangentAccessor,
  createOrReuseGltf2Accessor,
  createOrReuseGltf2BufferView,
  createOrReuseGltf2BufferViewForVertexAttributeBuffer,
  createTemporaryVec4Accessor,
  createUnsignedTypedArray,
  doesRhodoniteMaterialRequireTangents,
  findBufferViewIdx,
  findPrimaryTexcoordAccessor,
  generateGlbArrayBuffer,
  getExportTangentAccessorForPrimitive,
  getNormalizedUnsignedComponentMax,
  handleTextureImage,
  isNumericArrayBufferView,
  isRuntimeOnlyAnimationPath,
  normalizeNormals,
  normalizeSkinWeightElement,
  normalizeSkinWeights,
  normalizeTangentVector,
  processSkinWeightElement,
  rebalanceScaledSkinWeights,
  resolveVertexAttributeByteStride,
  sanitizeSkinWeight,
  scaleSkinWeightElementToUnsigned,
  setupBlendShapeData
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZXhwb3J0ZXIvR2x0ZjJFeHBvcnRlck9wcy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUge1xuICBBbmltYXRpb25DaGFubmVsLFxuICBBbmltYXRpb25QYXRoTmFtZSxcbiAgQW5pbWF0aW9uU2FtcGxlcixcbiAgQW5pbWF0aW9uVHJhY2tOYW1lLFxufSBmcm9tICcuLi8uLi90eXBlcy9BbmltYXRpb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IEFycmF5MXRvNCwgQnl0ZSwgQ291bnQsIEluZGV4LCBWZWN0b3JBbmRTcXVhcmVNYXRyaXhDb21wb25lbnROIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHR5cGUge1xuICBHbHRmMixcbiAgR2x0ZjJBY2Nlc3NvckNvbXBvc2l0aW9uVHlwZVN0cmluZyxcbiAgR2x0ZjJBbmltYXRpb24sXG4gIEdsdGYyQW5pbWF0aW9uQ2hhbm5lbCxcbiAgR2x0ZjJBbmltYXRpb25QYXRoTmFtZSxcbiAgR2x0ZjJBbmltYXRpb25TYW1wbGVyLFxuICBHbHRmMkF0dHJpYnV0ZUJsZW5kU2hhcGVzLFxuICBHbHRmMkF0dHJpYnV0ZXMsXG4gIEdsdGYyTWVzaCxcbiAgR2x0ZjJQcmltaXRpdmUsXG4gIEdsdGYyU2tpbixcbn0gZnJvbSAnLi4vLi4vdHlwZXMvZ2xURjInO1xuaW1wb3J0IHR5cGUge1xuICBHbHRmMkFjY2Vzc29yRXgsXG4gIEdsdGYyQnVmZmVyVmlld0V4LFxuICBHbHRmMkV4LFxuICBHbHRmMkltYWdlRXgsXG4gIEdsdGYyTWF0ZXJpYWxFeCxcbn0gZnJvbSAnLi4vLi4vdHlwZXMvZ2xURjJGb3JPdXRwdXQnO1xuaW1wb3J0IHsgR0xfQVJSQVlfQlVGRkVSLCBHTF9FTEVNRU5UX0FSUkFZX0JVRkZFUiB9IGZyb20gJy4uLy4uL3R5cGVzL1dlYkdMQ29uc3RhbnRzJztcbmltcG9ydCB7IEJ1ZmZlclVzZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSwgdHlwZSBDb21wb3NpdGlvblR5cGVFbnVtIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBHbHRmMkFjY2Vzc29yQ29tcG9uZW50VHlwZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQ29tcG9zaXRpb25UeXBlJztcbmltcG9ydCB7IFByaW1pdGl2ZU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9QcmltaXRpdmVNb2RlJztcbmltcG9ydCB0eXBlIHsgVmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgdHlwZSB7IFByaW1pdGl2ZSB9IGZyb20gJy4uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IElBbmltYXRpb25FbnRpdHksIElNZXNoRW50aXR5LCBJU2tlbGV0YWxFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgZ2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgeyBBY2Nlc3NvciB9IGZyb20gJy4uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgeyBCdWZmZXIgfSBmcm9tICcuLi9tZW1vcnkvQnVmZmVyJztcbmltcG9ydCB7IEJ1ZmZlclZpZXcgfSBmcm9tICcuLi9tZW1vcnkvQnVmZmVyVmlldyc7XG5pbXBvcnQgeyBEYXRhVXRpbCB9IGZyb20gJy4uL21pc2MvRGF0YVV0aWwnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcblxuLyoqXG4gKiBDcmVhdGVzIGEgbmV3IGdsVEYgMi4wIGJ1ZmZlciB2aWV3IGFuZCBhZGRzIGl0IHRvIHRoZSBwcm92aWRlZCBnbFRGIEpTT04gb2JqZWN0LlxuICogVGhpcyBmdW5jdGlvbiBtYW5hZ2VzIGJ1ZmZlciB2aWV3IGNyZWF0aW9uIHdpdGggcHJvcGVyIGJ5dGUgYWxpZ25tZW50IGFuZCBvZmZzZXQgY2FsY3VsYXRpb24uXG4gKlxuICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURiAyLjAgSlNPTiBvYmplY3QgdG8gYWRkIHRoZSBidWZmZXIgdmlldyB0b1xuICogQHBhcmFtIGJ1ZmZlcklkeCAtIFRoZSBpbmRleCBvZiB0aGUgYnVmZmVyIHRoYXQgdGhpcyBidWZmZXIgdmlldyB3aWxsIHJlZmVyZW5jZVxuICogQHBhcmFtIHVpbnQ4QXJyYXkgLSBUaGUgcmF3IGJpbmFyeSBkYXRhIHRvIGJlIHN0b3JlZCBpbiB0aGlzIGJ1ZmZlciB2aWV3XG4gKiBAcmV0dXJucyBUaGUgY3JlYXRlZCBidWZmZXIgdmlldyBvYmplY3Qgd2l0aCBleHRlbmRlZCBwcm9wZXJ0aWVzXG4gKlxuICogQHJlbWFya3NcbiAqIFRoaXMgZnVuY3Rpb24gYXV0b21hdGljYWxseSBoYW5kbGVzOlxuICogLSBDYWxjdWxhdGluZyB0aGUgY29ycmVjdCBieXRlIG9mZnNldCBiYXNlZCBvbiBhY2N1bXVsYXRlZCBidWZmZXIgdmlldyBsZW5ndGhzXG4gKiAtIEFkZGluZyBuZWNlc3NhcnkgcGFkZGluZyBieXRlcyBmb3IgcHJvcGVyIGFsaWdubWVudCAoNC1ieXRlIGFsaWdubWVudClcbiAqIC0gVXBkYXRpbmcgdGhlIGFjY3VtdWxhdGVkIGJ5dGUgbGVuZ3RoIHRyYWNraW5nIGZvciB0aGUgc3BlY2lmaWVkIGJ1ZmZlclxuICogLSBBZGRpbmcgdGhlIGJ1ZmZlciB2aWV3IHRvIHRoZSBnbFRGIEpTT04gc3RydWN0dXJlXG4gKlxuICogQGV4YW1wbGVcbiAqIGBgYHR5cGVzY3JpcHRcbiAqIGNvbnN0IGdsdGYgPSBjcmVhdGVFbXB0eUdsdGYyKCk7XG4gKiBjb25zdCB2ZXJ0ZXhEYXRhID0gbmV3IFVpbnQ4QXJyYXkoWzEsIDIsIDMsIDRdKTtcbiAqIGNvbnN0IGJ1ZmZlclZpZXcgPSBjcmVhdGVBbmRBZGRHbHRmMkJ1ZmZlclZpZXcoZ2x0ZiwgMCwgdmVydGV4RGF0YSk7XG4gKiBgYGBcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUFuZEFkZEdsdGYyQnVmZmVyVmlldyhcbiAganNvbjogR2x0ZjJFeCxcbiAgYnVmZmVySWR4OiBJbmRleCxcbiAgdWludDhBcnJheTogVWludDhBcnJheVxuKTogR2x0ZjJCdWZmZXJWaWV3RXgge1xuICBjb25zdCBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkID0ganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5W2J1ZmZlcklkeF07XG4gIGNvbnN0IGdsdGZCdWZmZXJWaWV3RXg6IEdsdGYyQnVmZmVyVmlld0V4ID0ge1xuICAgIGJ1ZmZlcjogYnVmZmVySWR4LFxuICAgIGJ5dGVMZW5ndGg6IHVpbnQ4QXJyYXkuYnl0ZUxlbmd0aCxcbiAgICBieXRlT2Zmc2V0OiBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkLFxuICAgIGV4dHJhczoge1xuICAgICAgdWludDhBcnJheSxcbiAgICB9LFxuICB9O1xuXG4gIGNvbnN0IG5leHRCdWZmZXJWaWV3Qnl0ZXNMZW5ndGhBY2N1bXVsYXRlZCA9XG4gICAgRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKGdsdGZCdWZmZXJWaWV3RXguYnl0ZUxlbmd0aCwgNCkgKyBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkO1xuXG4gIGpzb24uYnVmZmVyVmlld3MucHVzaChnbHRmQnVmZmVyVmlld0V4KTtcbiAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5W2J1ZmZlcklkeF0gPSBuZXh0QnVmZmVyVmlld0J5dGVzTGVuZ3RoQWNjdW11bGF0ZWQ7XG4gIHJldHVybiBnbHRmQnVmZmVyVmlld0V4O1xufVxuXG4vKipcbiAqIEFjY3VtdWxhdGVzIGJ1ZmZlciB2aWV3IGJ5dGUgbGVuZ3RoIHdpdGggcHJvcGVyIGFsaWdubWVudC5cbiAqXG4gKiBDYWxjdWxhdGVzIHRoZSB0b3RhbCBhY2N1bXVsYXRlZCBieXRlIGxlbmd0aCBmb3IgYSBidWZmZXIgdmlldywgaW5jbHVkaW5nXG4gKiBuZWNlc3NhcnkgcGFkZGluZyBieXRlcyBmb3IgNC1ieXRlIGFsaWdubWVudC4gVXNlZCB0byB0cmFjayBidWZmZXIgb2Zmc2V0c1xuICogd2hlbiBjcmVhdGluZyBtdWx0aXBsZSBidWZmZXIgdmlld3MgaW4gc2VxdWVuY2UuXG4gKlxuICogQHBhcmFtIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheSAtIEFycmF5IHRyYWNraW5nIGFjY3VtdWxhdGVkIGxlbmd0aHMgcGVyIGJ1ZmZlclxuICogQHBhcmFtIGJ1ZmZlcklkeFRvU2V0IC0gSW5kZXggb2YgdGhlIHRhcmdldCBidWZmZXJcbiAqIEBwYXJhbSBnbHRmMkJ1ZmZlclZpZXcgLSBUaGUgYnVmZmVyIHZpZXcgdG8gYWNjdW11bGF0ZVxuICogQHJldHVybnMgVXBkYXRlZCBhY2N1bXVsYXRlZCBieXRlIGxlbmd0aFxuICovXG5leHBvcnQgZnVuY3Rpb24gYWNjdW11bGF0ZUJ1ZmZlclZpZXdCeXRlTGVuZ3RoKFxuICBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXk6IG51bWJlcltdLFxuICBidWZmZXJJZHhUb1NldDogbnVtYmVyLFxuICBnbHRmMkJ1ZmZlclZpZXc6IEdsdGYyQnVmZmVyVmlld0V4XG4pOiBudW1iZXIge1xuICBjb25zdCBidWZmZXJWaWV3TGVuZ3RoQWxpZ25lZCA9IElzLmV4aXN0KGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheVtidWZmZXJJZHhUb1NldF0pXG4gICAgPyBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXlbYnVmZmVySWR4VG9TZXRdICsgRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKGdsdGYyQnVmZmVyVmlldy5ieXRlTGVuZ3RoLCA0KVxuICAgIDogRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKGdsdGYyQnVmZmVyVmlldy5ieXRlTGVuZ3RoLCA0KTtcblxuICByZXR1cm4gYnVmZmVyVmlld0xlbmd0aEFsaWduZWQ7XG59XG5cbi8qKlxuICogQ29udmVydHMgUmhvZG9uaXRlIGFuaW1hdGlvbiBwYXRoIG5hbWVzIHRvIGdsVEYyIGZvcm1hdC5cbiAqXG4gKiBAcGFyYW0gcGF0aCAtIFRoZSBSaG9kb25pdGUgYW5pbWF0aW9uIHBhdGggbmFtZVxuICogQHJldHVybnMgVGhlIGNvcnJlc3BvbmRpbmcgZ2xURjIgYW5pbWF0aW9uIHBhdGggbmFtZVxuICogQHRocm93cyBFcnJvciBpZiB0aGUgcGF0aCBuYW1lIGlzIGludmFsaWRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNvbnZlcnRUb0dsdGZBbmltYXRpb25QYXRoTmFtZShwYXRoOiBBbmltYXRpb25QYXRoTmFtZSk6IEdsdGYyQW5pbWF0aW9uUGF0aE5hbWUge1xuICBzd2l0Y2ggKHBhdGgpIHtcbiAgICBjYXNlICd0cmFuc2xhdGUnOlxuICAgICAgcmV0dXJuICd0cmFuc2xhdGlvbic7XG4gICAgY2FzZSAncXVhdGVybmlvbic6XG4gICAgICByZXR1cm4gJ3JvdGF0aW9uJztcbiAgICBjYXNlICdzY2FsZSc6XG4gICAgICByZXR1cm4gJ3NjYWxlJztcbiAgICBjYXNlICd3ZWlnaHRzJzpcbiAgICAgIHJldHVybiAnd2VpZ2h0cyc7XG4gICAgLy8gY2FzZSAnZWZmZWtzZWVyJzpcbiAgICAvLyAgIHJldHVybiAnZWZmZWtzZWVyJztcbiAgICBkZWZhdWx0OlxuICAgICAgdGhyb3cgbmV3IEVycm9yKCdJbnZhbGlkIFBhdGggTmFtZScpO1xuICB9XG59XG5cbi8qKiBSZXR1cm5zIHdoZXRoZXIgYW4gYW5pbWF0aW9uIHBhdGggb25seSBoYXMgbWVhbmluZyBpbnNpZGUgUmhvZG9uaXRlIGF0IHJ1bnRpbWUuICovXG5leHBvcnQgZnVuY3Rpb24gaXNSdW50aW1lT25seUFuaW1hdGlvblBhdGgocGF0aDogQW5pbWF0aW9uUGF0aE5hbWUpOiBib29sZWFuIHtcbiAgcmV0dXJuIHBhdGguc3RhcnRzV2l0aCgndnJtRXhwcmVzc2lvbi8nKTtcbn1cblxuLyoqXG4gKiBBbGlnbnMgYWNjZXNzb3IgYnl0ZSBvZmZzZXQgdG8gNC1ieXRlIGJvdW5kYXJpZXMuXG4gKlxuICogZ2xURjIgc3BlY2lmaWNhdGlvbiByZXF1aXJlcyB0aGF0IGFjY2Vzc29yIGJ5dGUgb2Zmc2V0cyBiZSBhbGlnbmVkIHRvXG4gKiA0LWJ5dGUgYm91bmRhcmllcyBmb3Igb3B0aW1hbCBwZXJmb3JtYW5jZSBhbmQgY29tcGF0aWJpbGl0eS5cbiAqXG4gKiBAcGFyYW0gYnl0ZU9mZnNldCAtIEJ5dGUgb2Zmc2V0IHRoYXQgbWF5IG5vdCBiZSBhbGlnbmVkXG4gKiBAcmV0dXJucyBBbGlnbmVkIGJ5dGUgb2Zmc2V0XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBhbGlnbkFjY2Vzc29yQnl0ZU9mZnNldFRvNEJ5dGVzKGJ5dGVPZmZzZXQ6IEJ5dGUpOiBCeXRlIHtcbiAgY29uc3QgYWxpZ25TaXplID0gNDtcbiAgaWYgKGJ5dGVPZmZzZXQgJSA0ID09PSAwKSB7XG4gICAgcmV0dXJuIGJ5dGVPZmZzZXQ7XG4gIH1cbiAgcmV0dXJuIGJ5dGVPZmZzZXQgKyAoYWxpZ25TaXplIC0gKGJ5dGVPZmZzZXQgJSBhbGlnblNpemUpKTtcbn1cblxuLyoqXG4gKiBBbGlnbnMgYnVmZmVyIHZpZXcgYnl0ZSBzdHJpZGUgdG8gNC1ieXRlIGJvdW5kYXJpZXMuXG4gKlxuICogRm9yIHBlcmZvcm1hbmNlIGFuZCBjb21wYXRpYmlsaXR5IHJlYXNvbnMsIGJ1ZmZlclZpZXcuYnl0ZVN0cmlkZSBtdXN0IGJlXG4gKiBhIG11bHRpcGxlIG9mIDQgZm9yIHZlcnRleCBhdHRyaWJ1dGVzLlxuICpcbiAqIEBwYXJhbSBieXRlU3RyaWRlIC0gQnl0ZSBzdHJpZGUgdGhhdCBtYXkgbm90IGJlIGFsaWduZWRcbiAqIEByZXR1cm5zIEFsaWduZWQgYnl0ZSBzdHJpZGVcbiAqXG4gKiBAc2VlIGh0dHBzOi8vd3d3Lmtocm9ub3Mub3JnL3JlZ2lzdHJ5L2dsVEYvc3BlY3MvMi4wL2dsVEYtMi4wLmh0bWwjZGF0YS1hbGlnbm1lbnRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFsaWduQnVmZmVyVmlld0J5dGVTdHJpZGVUbzRCeXRlcyhieXRlU3RyaWRlOiBCeXRlKTogQnl0ZSB7XG4gIGNvbnN0IGFsaWduU2l6ZSA9IDQ7XG4gIGlmIChieXRlU3RyaWRlICUgNCA9PT0gMCkge1xuICAgIHJldHVybiBieXRlU3RyaWRlO1xuICB9XG4gIGNvbnN0IGJ5dGVTdHJpZGVBbGdpbmVkID0gYnl0ZVN0cmlkZSArIChhbGlnblNpemUgLSAoYnl0ZVN0cmlkZSAlIGFsaWduU2l6ZSkpO1xuXG4gIHJldHVybiBieXRlU3RyaWRlQWxnaW5lZDtcbn1cblxuLyoqXG4gKiBUeXBlIGd1YXJkIGZvciBjaGVja2luZyBpZiBhbiBBcnJheUJ1ZmZlclZpZXcgaGFzIG51bWVyaWMgYXJyYXkgcHJvcGVydGllcy5cbiAqL1xuZXhwb3J0IHR5cGUgTnVtZXJpY0FycmF5QnVmZmVyVmlldyA9IEFycmF5QnVmZmVyVmlldyAmIHsgbGVuZ3RoOiBudW1iZXI7IFtpbmRleDogbnVtYmVyXTogbnVtYmVyIH07XG5cbi8qKlxuICogVHlwZSBndWFyZCBmdW5jdGlvbiB0byBjaGVjayBpZiBhbiBBcnJheUJ1ZmZlclZpZXcgaXMgYSBudW1lcmljIGFycmF5IGJ1ZmZlciB2aWV3LlxuICpcbiAqIEBwYXJhbSB2aWV3IC0gVGhlIEFycmF5QnVmZmVyVmlldyB0byBjaGVja1xuICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgdmlldyBoYXMgbnVtZXJpYyBhcnJheSBwcm9wZXJ0aWVzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBpc051bWVyaWNBcnJheUJ1ZmZlclZpZXcodmlldzogQXJyYXlCdWZmZXJWaWV3KTogdmlldyBpcyBOdW1lcmljQXJyYXlCdWZmZXJWaWV3IHtcbiAgcmV0dXJuIHR5cGVvZiAodmlldyBhcyBhbnkpLmxlbmd0aCA9PT0gJ251bWJlcic7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb24ge1xuICBwYXRoOiBHbHRmMkFuaW1hdGlvblBhdGhOYW1lO1xuICBub2RlPzogbnVtYmVyO1xuICBleHRlbnNpb25zPzogUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG59XG5cbmV4cG9ydCB0eXBlIEFuaW1hdGlvbkNoYW5uZWxUYXJnZXRPdmVycmlkZSA9IEFuaW1hdGlvbkNoYW5uZWxUYXJnZXRSZXNvbHV0aW9uIHwgQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb25bXTtcblxuZXhwb3J0IGludGVyZmFjZSBBbmltYXRpb25FeHBvcnRPcHRpb25zIHtcbiAgcmVzb2x2ZUFuaW1hdGlvblRhcmdldD86IChhcmdzOiB7XG4gICAgY2hhbm5lbDogQW5pbWF0aW9uQ2hhbm5lbDtcbiAgICBlbnRpdHlJZHg6IEluZGV4O1xuICAgIHRyYWNrTmFtZTogc3RyaW5nO1xuICB9KSA9PiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHwgdW5kZWZpbmVkO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgYSBnbFRGMiBhbmltYXRpb24gY2hhbm5lbCBmcm9tIFJob2Rvbml0ZSBhbmltYXRpb24gZGF0YS5cbiAqXG4gKiBAcGFyYW0gY2hhbm5lbCAtIFRoZSBSaG9kb25pdGUgYW5pbWF0aW9uIGNoYW5uZWxcbiAqIEBwYXJhbSBzYW1wbGVySWR4IC0gQ3VycmVudCBzYW1wbGVyIGluZGV4XG4gKiBAcGFyYW0gYW5pbWF0aW9uIC0gVGhlIGdsVEYyIGFuaW1hdGlvbiB0byBhZGQgdGhlIGNoYW5uZWwgdG9cbiAqIEBwYXJhbSBlbnRpdHlJZHggLSBJbmRleCBvZiB0aGUgdGFyZ2V0IGVudGl0eVxuICogQHJldHVybnMgVXBkYXRlZCBzYW1wbGVyIGluZGV4XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVHbHRmMkFuaW1hdGlvbkNoYW5uZWwoXG4gIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gIHNhbXBsZXJJZHg6IEluZGV4LFxuICBhbmltYXRpb246IEdsdGYyQW5pbWF0aW9uLFxuICBlbnRpdHlJZHg6IEluZGV4LFxuICB0YXJnZXRPdmVycmlkZT86IEFuaW1hdGlvbkNoYW5uZWxUYXJnZXRPdmVycmlkZVxuKTogSW5kZXgge1xuICBjb25zdCBwYXRoTmFtZSA9IGNoYW5uZWwudGFyZ2V0LnBhdGhOYW1lIGFzIEFuaW1hdGlvblBhdGhOYW1lO1xuICBjb25zdCBvdmVycmlkZXMgPSBBcnJheS5pc0FycmF5KHRhcmdldE92ZXJyaWRlKSA/IHRhcmdldE92ZXJyaWRlIDogdGFyZ2V0T3ZlcnJpZGUgPyBbdGFyZ2V0T3ZlcnJpZGVdIDogdW5kZWZpbmVkO1xuXG4gIGlmIChvdmVycmlkZXM/Lmxlbmd0aCkge1xuICAgIGZvciAoY29uc3Qgb3ZlcnJpZGUgb2Ygb3ZlcnJpZGVzKSB7XG4gICAgICBjb25zdCB0YXJnZXQ6IEdsdGYyQW5pbWF0aW9uQ2hhbm5lbFsndGFyZ2V0J10gPSB7XG4gICAgICAgIHBhdGg6IG92ZXJyaWRlLnBhdGgsXG4gICAgICB9O1xuICAgICAgaWYgKHR5cGVvZiBvdmVycmlkZS5ub2RlID09PSAnbnVtYmVyJykge1xuICAgICAgICB0YXJnZXQubm9kZSA9IG92ZXJyaWRlLm5vZGU7XG4gICAgICB9XG4gICAgICBpZiAoSXMuZXhpc3Qob3ZlcnJpZGUuZXh0ZW5zaW9ucykpIHtcbiAgICAgICAgdGFyZ2V0LmV4dGVuc2lvbnMgPSBvdmVycmlkZS5leHRlbnNpb25zO1xuICAgICAgfVxuICAgICAgYW5pbWF0aW9uLmNoYW5uZWxzLnB1c2goe1xuICAgICAgICBzYW1wbGVyOiBzYW1wbGVySWR4LFxuICAgICAgICB0YXJnZXQsXG4gICAgICB9KTtcbiAgICB9XG4gIH0gZWxzZSB7XG4gICAgY29uc3QgY2hhbm5lbEpzb246IEdsdGYyQW5pbWF0aW9uQ2hhbm5lbCA9IHtcbiAgICAgIHNhbXBsZXI6IHNhbXBsZXJJZHgsXG4gICAgICB0YXJnZXQ6IHtcbiAgICAgICAgcGF0aDogY29udmVydFRvR2x0ZkFuaW1hdGlvblBhdGhOYW1lKHBhdGhOYW1lKSxcbiAgICAgICAgbm9kZTogZW50aXR5SWR4LFxuICAgICAgfSxcbiAgICB9O1xuICAgIGFuaW1hdGlvbi5jaGFubmVscy5wdXNoKGNoYW5uZWxKc29uKTtcbiAgfVxuXG4gIHJldHVybiBzYW1wbGVySWR4ICsgMTtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIGEgZ2xURjIgYW5pbWF0aW9uIHNhbXBsZXIgZnJvbSBSaG9kb25pdGUgc2FtcGxlciBkYXRhLlxuICpcbiAqIEBwYXJhbSBpbnB1dEFjY2Vzc29ySWR4IC0gSW5kZXggb2YgdGhlIGlucHV0ICh0aW1lKSBhY2Nlc3NvclxuICogQHBhcmFtIG91dHB1dEFjY2Vzc29ySWR4IC0gSW5kZXggb2YgdGhlIG91dHB1dCAodmFsdWUpIGFjY2Vzc29yXG4gKiBAcGFyYW0gc2FtcGxlciAtIFRoZSBSaG9kb25pdGUgYW5pbWF0aW9uIHNhbXBsZXJcbiAqIEBwYXJhbSBhbmltYXRpb24gLSBUaGUgZ2xURjIgYW5pbWF0aW9uIHRvIGFkZCB0aGUgc2FtcGxlciB0b1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlR2x0ZjJBbmltYXRpb25TYW1wbGVyKFxuICBpbnB1dEFjY2Vzc29ySWR4OiBudW1iZXIsXG4gIG91dHB1dEFjY2Vzc29ySWR4OiBudW1iZXIsXG4gIHNhbXBsZXI6IEFuaW1hdGlvblNhbXBsZXIsXG4gIGFuaW1hdGlvbjogR2x0ZjJBbmltYXRpb25cbik6IHZvaWQge1xuICBjb25zdCBzYW1wbGVySnNvbjogR2x0ZjJBbmltYXRpb25TYW1wbGVyID0ge1xuICAgIGlucHV0OiBpbnB1dEFjY2Vzc29ySWR4LFxuICAgIG91dHB1dDogb3V0cHV0QWNjZXNzb3JJZHgsXG4gICAgaW50ZXJwb2xhdGlvbjogc2FtcGxlci5pbnRlcnBvbGF0aW9uTWV0aG9kLkdsdGZTdHJpbmcsXG4gIH07XG4gIGFuaW1hdGlvbi5zYW1wbGVycy5wdXNoKHNhbXBsZXJKc29uKTtcbn1cblxuLyoqXG4gKiBBbGlnbnMgYnVmZmVyIHZpZXcgYnl0ZSBsZW5ndGggdG8gcHJvcGVyIGJvdW5kYXJpZXMuXG4gKlxuICogQ2FsY3VsYXRlcyB0aGUgYWxpZ25lZCBlbmQgcG9zaXRpb24gb2YgYSBidWZmZXIgdmlldyBhbmQgcmV0dXJucyB0aGUgZGVsdGFcbiAqIG5lZWRlZCB0byBhbGlnbiBpdCBwcm9wZXJseS4gVXNlZCB0byBtYWludGFpbiBwcm9wZXIgbWVtb3J5IGFsaWdubWVudCB3aGVuXG4gKiBjcmVhdGluZyBtdWx0aXBsZSBidWZmZXIgdmlld3Mgc2VxdWVudGlhbGx5LlxuICpcbiAqIEBwYXJhbSBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkIC0gQ3VycmVudCBhY2N1bXVsYXRlZCBieXRlIGxlbmd0aFxuICogQHBhcmFtIGJ1ZmZlclZpZXcgLSBUaGUgYnVmZmVyIHZpZXcgdG8gYWxpZ25cbiAqIEByZXR1cm5zIERlbHRhIHZhbHVlIGZvciBhbGlnbm1lbnQgKG5vbi1uZWdhdGl2ZSlcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFsaWduQnVmZmVyVmlld0J5dGVMZW5ndGgoXG4gIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQ6IG51bWJlcixcbiAgYnVmZmVyVmlldzogR2x0ZjJCdWZmZXJWaWV3RXhcbik6IG51bWJlciB7XG4gIGNvbnN0IGJ1ZmZlclZpZXdFbmQgPSBidWZmZXJWaWV3LmJ5dGVPZmZzZXQgKyBidWZmZXJWaWV3LmJ5dGVMZW5ndGg7XG4gIGNvbnN0IGFsaWduZWRFbmQgPSBidWZmZXJWaWV3RW5kICsgRGF0YVV0aWwuY2FsY1BhZGRpbmdCeXRlcyhidWZmZXJWaWV3RW5kLCA0KTtcbiAgY29uc3QgZGVsdGEgPSBhbGlnbmVkRW5kIC0gYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZDtcbiAgcmV0dXJuIE1hdGgubWF4KGRlbHRhLCAwKTtcbn1cblxuLyoqXG4gKiBSZXNvbHZlcyB0aGUgYnl0ZVN0cmlkZSB0byBiZSB3cml0dGVuIHRvIGEgZ2xURiBidWZmZXJWaWV3IGZvciB2ZXJ0ZXggYXR0cmlidXRlcy5cbiAqXG4gKiBQcmVmZXJzIHRoZSBidWZmZXJWaWV3J3MgZXhwbGljaXQgc3RyaWRlIG9yIGFjY2Vzc29yIHN0cmlkZSB3aGVuIGF2YWlsYWJsZSBhbmRcbiAqIGd1YXJhbnRlZXMgdGhlIHJlc3VsdCBpcyBsYXJnZSBlbm91Z2ggZm9yIHRoZSBhY2Nlc3NvcidzIGVsZW1lbnQgd2lkdGggYW5kIGFsaWduZWRcbiAqIHRvIDQgYnl0ZXMgdG8gc2F0aXNmeSBnbFRGIHJlcXVpcmVtZW50cy5cbiAqXG4gKiBAcGFyYW0gcm5CdWZmZXJWaWV3IC0gU291cmNlIGJ1ZmZlciB2aWV3XG4gKiBAcGFyYW0gcm5BY2Nlc3NvciAtIEFjY2Vzc29yIHRoYXQgcmVmZXJlbmNlcyB0aGUgYnVmZmVyIHZpZXdcbiAqIEByZXR1cm5zIFRoZSByZXNvbHZlZCBzdHJpZGUgaW4gYnl0ZXMgb3IgdW5kZWZpbmVkIHdoZW4gc3RyaWRlIHNob3VsZCBiZSBvbWl0dGVkXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZXNvbHZlVmVydGV4QXR0cmlidXRlQnl0ZVN0cmlkZShybkJ1ZmZlclZpZXc6IEJ1ZmZlclZpZXcsIHJuQWNjZXNzb3I6IEFjY2Vzc29yKTogQnl0ZSB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IGNhbmRpZGF0ZXM6IG51bWJlcltdID0gW107XG4gIGNvbnN0IGRlZmF1bHRTdHJpZGUgPSBybkJ1ZmZlclZpZXcuZGVmYXVsdEJ5dGVTdHJpZGU7XG4gIGlmIChkZWZhdWx0U3RyaWRlID4gMCkge1xuICAgIGNhbmRpZGF0ZXMucHVzaChkZWZhdWx0U3RyaWRlKTtcbiAgfVxuICBjb25zdCBhY2Nlc3NvclN0cmlkZSA9IHJuQWNjZXNzb3IuYnl0ZVN0cmlkZTtcbiAgaWYgKGFjY2Vzc29yU3RyaWRlID4gMCkge1xuICAgIGNhbmRpZGF0ZXMucHVzaChhY2Nlc3NvclN0cmlkZSk7XG4gIH1cbiAgY29uc3QgZWxlbWVudFNpemUgPSBybkFjY2Vzc29yLmVsZW1lbnRTaXplSW5CeXRlcztcbiAgaWYgKGVsZW1lbnRTaXplID4gMCkge1xuICAgIGNhbmRpZGF0ZXMucHVzaChlbGVtZW50U2l6ZSk7XG4gIH1cblxuICBpZiAoY2FuZGlkYXRlcy5sZW5ndGggPT09IDApIHtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgY29uc3QgcmVzb2x2ZWQgPSBNYXRoLm1heCguLi5jYW5kaWRhdGVzKTtcbiAgY29uc3QgYWxpZ25lZCA9IGFsaWduQnVmZmVyVmlld0J5dGVTdHJpZGVUbzRCeXRlcyhyZXNvbHZlZCBhcyBCeXRlKTtcblxuICByZXR1cm4gTWF0aC5tYXgoYWxpZ25lZCwgZWxlbWVudFNpemUpO1xufVxuXG4vKipcbiAqIEdlbmVyYXRlcyBhIGNvbXBsZXRlIGdsVEYyIEJpbmFyeSAoLmdsYikgQXJyYXlCdWZmZXIgZnJvbSBKU09OIGFuZCBiaW5hcnkgZGF0YS5cbiAqXG4gKiBDb21iaW5lcyB0aGUgZ2xURjIgSlNPTiBkb2N1bWVudCBhbmQgYmluYXJ5IGJ1ZmZlciBpbnRvIGEgc2luZ2xlIC5nbGIgZmlsZVxuICogZm9sbG93aW5nIHRoZSBnbFRGMiBiaW5hcnkgZm9ybWF0IHNwZWNpZmljYXRpb24uIEhhbmRsZXMgcHJvcGVyIGNodW5rXG4gKiBhbGlnbm1lbnQgYW5kIGhlYWRlciBjb25zdHJ1Y3Rpb24uXG4gKlxuICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBlbWJlZFxuICogQHBhcmFtIGFycmF5YnVmZmVyIC0gQmluYXJ5IGRhdGEgYnVmZmVyIHRvIGluY2x1ZGVcbiAqIEByZXR1cm5zIENvbXBsZXRlIC5nbGIgZmlsZSBhcyBBcnJheUJ1ZmZlclxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2VuZXJhdGVHbGJBcnJheUJ1ZmZlcihqc29uOiBHbHRmMiwgYXJyYXlidWZmZXI6IEFycmF5QnVmZmVyKTogQXJyYXlCdWZmZXIge1xuICBjb25zdCBoZWFkZXJCeXRlcyA9IDEyOyAvLyAxMmJ5dGUtaGVhZGVyXG5cbiAgLy8gLmdsYiBmaWxlXG4gIGpzb24uYnVmZmVycyFbMF0udXJpID0gdW5kZWZpbmVkO1xuICBsZXQganNvblN0ciA9IEpTT04uc3RyaW5naWZ5KGpzb24sIG51bGwsIDIpO1xuICBsZXQganNvbkFycmF5QnVmZmVyID0gRGF0YVV0aWwuc3RyaW5nVG9CdWZmZXIoanNvblN0cik7XG4gIGNvbnN0IHBhZGRpbmdCeXRlcyA9IERhdGFVdGlsLmNhbGNQYWRkaW5nQnl0ZXMoanNvbkFycmF5QnVmZmVyLmJ5dGVMZW5ndGgsIDQpO1xuICBpZiAocGFkZGluZ0J5dGVzID4gMCkge1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcGFkZGluZ0J5dGVzOyBpKyspIHtcbiAgICAgIGpzb25TdHIgKz0gJyAnO1xuICAgIH1cbiAgICBqc29uQXJyYXlCdWZmZXIgPSBEYXRhVXRpbC5zdHJpbmdUb0J1ZmZlcihqc29uU3RyKTtcbiAgfVxuICBjb25zdCBqc29uQ2h1bmtMZW5ndGggPSBqc29uQXJyYXlCdWZmZXIuYnl0ZUxlbmd0aDtcbiAgY29uc3QgaGVhZGVyQW5kQ2h1bmswID0gaGVhZGVyQnl0ZXMgKyA0ICsgNCArIGpzb25DaHVua0xlbmd0aDsgLy8gQ2h1bmstMFxuICBjb25zdCB0b3RhbEJ5dGVzID0gaGVhZGVyQW5kQ2h1bmswICsgNCArIDQgKyBhcnJheWJ1ZmZlci5ieXRlTGVuZ3RoOyAvLyBDaHVuay0xXG5cbiAgY29uc3QgZ2xiQXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIodG90YWxCeXRlcyk7XG4gIGNvbnN0IGRhdGFWaWV3ID0gbmV3IERhdGFWaWV3KGdsYkFycmF5QnVmZmVyKTtcbiAgZGF0YVZpZXcuc2V0VWludDMyKDAsIDB4NDY1NDZjNjcsIHRydWUpO1xuICBkYXRhVmlldy5zZXRVaW50MzIoNCwgMiwgdHJ1ZSk7XG4gIGRhdGFWaWV3LnNldFVpbnQzMig4LCB0b3RhbEJ5dGVzLCB0cnVlKTtcbiAgZGF0YVZpZXcuc2V0VWludDMyKDEyLCBqc29uQXJyYXlCdWZmZXIuYnl0ZUxlbmd0aCwgdHJ1ZSk7XG4gIGRhdGFWaWV3LnNldFVpbnQzMigxNiwgMHg0ZTRmNTM0YSwgdHJ1ZSk7XG5cbiAgRGF0YVV0aWwuY29weUFycmF5QnVmZmVyQXM0Qnl0ZXMoe1xuICAgIHNyYzoganNvbkFycmF5QnVmZmVyLFxuICAgIGRpc3Q6IGdsYkFycmF5QnVmZmVyLFxuICAgIHNyY0J5dGVPZmZzZXQ6IDAsXG4gICAgY29weUJ5dGVMZW5ndGg6IGpzb25BcnJheUJ1ZmZlci5ieXRlTGVuZ3RoLFxuICAgIGRpc3RCeXRlT2Zmc2V0OiAyMCxcbiAgfSk7XG4gIERhdGFVdGlsLmNvcHlBcnJheUJ1ZmZlckFzNEJ5dGVzKHtcbiAgICBzcmM6IGFycmF5YnVmZmVyLFxuICAgIGRpc3Q6IGdsYkFycmF5QnVmZmVyLFxuICAgIHNyY0J5dGVPZmZzZXQ6IDAsXG4gICAgY29weUJ5dGVMZW5ndGg6IGFycmF5YnVmZmVyLmJ5dGVMZW5ndGgsXG4gICAgZGlzdEJ5dGVPZmZzZXQ6IDIwICsganNvbkNodW5rTGVuZ3RoICsgOCxcbiAgfSk7XG4gIGRhdGFWaWV3LnNldFVpbnQzMihoZWFkZXJBbmRDaHVuazAsIGFycmF5YnVmZmVyLmJ5dGVMZW5ndGgsIHRydWUpO1xuICBkYXRhVmlldy5zZXRVaW50MzIoaGVhZGVyQW5kQ2h1bmswICsgNCwgMHgwMDRlNDk0MiwgdHJ1ZSk7XG4gIHJldHVybiBnbGJBcnJheUJ1ZmZlcjtcbn1cblxuLyoqXG4gKiBUeXBlIGRlZmluaXRpb24gZm9yIGJ1ZmZlciB2aWV3IGJ5dGUgbGVuZ3RoIGNhbGN1bGF0aW9uIHBhcmFtZXRlcnMuXG4gKi9cbmV4cG9ydCB0eXBlIEJ1ZmZlclZpZXdCeXRlTGVuZ3RoRGVzYyA9IHtcbiAgLyoqIEJ5dGUgb2Zmc2V0IG9mIHRoZSBhY2Nlc3NvciB3aXRoaW4gdGhlIGJ1ZmZlciB2aWV3ICovXG4gIGFjY2Vzc29yQnl0ZU9mZnNldDogQnl0ZTtcbiAgLyoqIE51bWJlciBvZiBlbGVtZW50cyBpbiB0aGUgYWNjZXNzb3IgKi9cbiAgYWNjZXNzb3JDb3VudDogQ291bnQ7XG4gIC8qKiBCeXRlIHN0cmlkZSBvZiB0aGUgYnVmZmVyIHZpZXcgKi9cbiAgYnVmZmVyVmlld0J5dGVTdHJpZGU6IEJ5dGU7XG4gIC8qKiBCeXRlIG9mZnNldCBvZiB0aGUgYnVmZmVyIHZpZXcgd2l0aGluIHRoZSBidWZmZXIgKi9cbiAgYnVmZmVyVmlld0J5dGVPZmZzZXQ6IEJ5dGU7XG4gIC8qKiBTaXplIGluIGJ5dGVzIG9mIGVhY2ggY29tcG9uZW50ICovXG4gIHNpemVPZkNvbXBvbmVudDogQnl0ZTtcbiAgLyoqIE51bWJlciBvZiBjb21wb25lbnRzIHBlciBlbGVtZW50ICovXG4gIG51bWJlck9mQ29tcG9uZW50czogbnVtYmVyO1xufTtcblxuLyoqXG4gKiBDYWxjdWxhdGVzIEJ1ZmZlclZpZXcgYnl0ZSBsZW5ndGggYW5kIGJ5dGUgb2Zmc2V0IGFjY29yZGluZyB0byBnbFRGMiBzcGVjaWZpY2F0aW9uLlxuICpcbiAqIEVuc3VyZXMgcHJvcGVyIGRhdGEgYWxpZ25tZW50IGZvciBwZXJmb3JtYW5jZSBhbmQgY29tcGF0aWJpbGl0eS4gRWFjaCBlbGVtZW50XG4gKiBvZiBhIHZlcnRleCBhdHRyaWJ1dGUgbXVzdCBiZSBhbGlnbmVkIHRvIDQtYnl0ZSBib3VuZGFyaWVzIGluc2lkZSBhIGJ1ZmZlclZpZXcuXG4gKlxuICogQHBhcmFtIHBhcmFtcyAtIFBhcmFtZXRlcnMgZm9yIGNhbGN1bGF0aW9uIGluY2x1ZGluZyBvZmZzZXRzIGFuZCBzaXplc1xuICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgZml4ZWQgYnl0ZSBsZW5ndGggYW5kIG9mZnNldCB2YWx1ZXNcbiAqXG4gKiBAc2VlIGh0dHBzOi8vd3d3Lmtocm9ub3Mub3JnL3JlZ2lzdHJ5L2dsVEYvc3BlY3MvMi4wL2dsVEYtMi4wLmh0bWwjZGF0YS1hbGlnbm1lbnRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNhbGNCdWZmZXJWaWV3Qnl0ZUxlbmd0aEFuZEJ5dGVPZmZzZXQoe1xuICBhY2Nlc3NvckJ5dGVPZmZzZXQsXG4gIGFjY2Vzc29yQ291bnQsXG4gIGJ1ZmZlclZpZXdCeXRlU3RyaWRlLFxuICBidWZmZXJWaWV3Qnl0ZU9mZnNldCxcbiAgc2l6ZU9mQ29tcG9uZW50LFxuICBudW1iZXJPZkNvbXBvbmVudHMsXG59OiBCdWZmZXJWaWV3Qnl0ZUxlbmd0aERlc2MpOiB7XG4gIGZpeGVkQnVmZmVyVmlld0J5dGVMZW5ndGg6IEJ5dGU7XG4gIGZpeGVkQnVmZmVyVmlld0J5dGVPZmZzZXQ6IEJ5dGU7XG59IHtcbiAgLy8gV2hlbiBieXRlU3RyaWRlIG9mIHRoZSByZWZlcmVuY2VkIGJ1ZmZlclZpZXcgaXMgbm90IGRlZmluZWQsXG4gIC8vIGl0IG1lYW5zIHRoYXQgYWNjZXNzb3IgZWxlbWVudHMgYXJlIHRpZ2h0bHkgcGFja2VkLFxuICAvLyAgIGkuZS4sIGVmZmVjdGl2ZSBzdHJpZGUgZXF1YWxzIHRoZSBzaXplIG9mIHRoZSBlbGVtZW50LlxuICBjb25zdCBlZmZlY3RpdmVCeXRlU3RyaWRlID0gYnVmZmVyVmlld0J5dGVTdHJpZGUgPT09IDAgPyBzaXplT2ZDb21wb25lbnQgKiBudW1iZXJPZkNvbXBvbmVudHMgOiBidWZmZXJWaWV3Qnl0ZVN0cmlkZTtcblxuICAvLyBXaGVuIGJ5dGVTdHJpZGUgaXMgZGVmaW5lZCxcbiAgLy8gICBpdCBNVVNUIGJlIGEgbXVsdGlwbGUgb2YgdGhlIHNpemUgb2YgdGhlIGFjY2Vzc29yJ3MgY29tcG9uZW50IHR5cGUuXG4gIGlmIChidWZmZXJWaWV3Qnl0ZVN0cmlkZSAlIHNpemVPZkNvbXBvbmVudCAhPT0gMCkge1xuICAgIHRocm93IEVycm9yKFxuICAgICAgXCJnbFRGMjogV2hlbiBieXRlU3RyaWRlIGlzIGRlZmluZWQsIGl0IE1VU1QgYmUgYSBtdWx0aXBsZSBvZiB0aGUgc2l6ZSBvZiB0aGUgYWNjZXNzb3IncyBjb21wb25lbnQgdHlwZS5cIlxuICAgICk7XG4gIH1cblxuICAvLyBNVVNUIGJlIDQgYnl0ZXMgYWxpZ25lZFxuICBjb25zdCBlZmZlY3RpdmVCeXRlU3RyaWRlQWxpZ25lZCA9IGFsaWduQnVmZmVyVmlld0J5dGVTdHJpZGVUbzRCeXRlcyhlZmZlY3RpdmVCeXRlU3RyaWRlKTtcbiAgLy8gTVVTVCBiZSA0IGJ5dGVzIGFsaWduZWRcbiAgY29uc3QgYWxpZ25lZEFjY2Vzc29yQnl0ZU9mZnNldCA9IGFsaWduQWNjZXNzb3JCeXRlT2Zmc2V0VG80Qnl0ZXMoYWNjZXNzb3JCeXRlT2Zmc2V0KTtcblxuICAvLyBjYWxjIEJ1ZmZlclZpZXcgYnl0ZUxlbmd0aCBhcyBmb2xsb3dpbmcsXG4gIC8vXG4gIC8vICBFYWNoIGFjY2Vzc29yIE1VU1QgZml0IGl0cyBidWZmZXJWaWV3LCBpLmUuLFxuICAvLyAgYGBgXG4gIC8vICBhY2Nlc3Nvci5ieXRlT2Zmc2V0ICsgRUZGRUNUSVZFX0JZVEVfU1RSSURFICogKGFjY2Vzc29yLmNvdW50IC0gMSkgKyBTSVpFX09GX0NPTVBPTkVOVCAqIE5VTUJFUl9PRl9DT01QT05FTlRTXG4gIC8vICBgYGBcbiAgLy8gICBNVVNUIGJlIGxlc3MgdGhhbiBvciBlcXVhbCB0byBidWZmZXJWaWV3Lmxlbmd0aC5cbiAgY29uc3QgYnVmZmVyVmlld0J5dGVMZW5ndGggPVxuICAgIGFsaWduZWRBY2Nlc3NvckJ5dGVPZmZzZXQgKyBlZmZlY3RpdmVCeXRlU3RyaWRlQWxpZ25lZCAqIChhY2Nlc3NvckNvdW50IC0gMSkgKyBzaXplT2ZDb21wb25lbnQgKiBudW1iZXJPZkNvbXBvbmVudHM7XG5cbiAgLy8gVGhlIG9mZnNldCBvZiBhbiBhY2Nlc3NvciBpbnRvIGEgYnVmZmVyVmlldyAoaS5lLiwgYWNjZXNzb3IuYnl0ZU9mZnNldClcbiAgLy8gICBhbmQgdGhlIG9mZnNldCBvZiBhbiBhY2Nlc3NvciBpbnRvIGEgYnVmZmVyIChpLmUuLCBhY2Nlc3Nvci5ieXRlT2Zmc2V0ICsgYnVmZmVyVmlldy5ieXRlT2Zmc2V0KVxuICAvLyAgICAgTVVTVCBiZSBhIG11bHRpcGxlIG9mIHRoZSBzaXplIG9mIHRoZSBhY2Nlc3NvcidzIGNvbXBvbmVudCB0eXBlLlxuICBjb25zdCB2YWxCeXRlTGVuZ3RoID0gc2l6ZU9mQ29tcG9uZW50ICogbnVtYmVyT2ZDb21wb25lbnRzO1xuICBjb25zdCBzdW1CeXRlT2Zmc2V0ID0gYWxpZ25lZEFjY2Vzc29yQnl0ZU9mZnNldCArIGJ1ZmZlclZpZXdCeXRlT2Zmc2V0O1xuICBjb25zdCBwYWRkaW5nQnl0ZSA9IHZhbEJ5dGVMZW5ndGggLSAoc3VtQnl0ZU9mZnNldCAlIHZhbEJ5dGVMZW5ndGgpO1xuICBjb25zdCBmaXhlZEJ1ZmZlclZpZXdCeXRlT2Zmc2V0ID0gYnVmZmVyVmlld0J5dGVPZmZzZXQgKyBwYWRkaW5nQnl0ZTtcblxuICAvLyBNVVNUIGJlIDQgYnl0ZXMgYWxpZ25lZFxuICBjb25zdCBhbGlnbmVkQnVmZmVyVmlld0J5dGVPZmZzZXQgPSBhbGlnbkFjY2Vzc29yQnl0ZU9mZnNldFRvNEJ5dGVzKGZpeGVkQnVmZmVyVmlld0J5dGVPZmZzZXQpO1xuXG4gIGNvbnN0IGZpeGVkQnVmZmVyVmlld0J5dGVMZW5ndGggPSBidWZmZXJWaWV3Qnl0ZUxlbmd0aDtcbiAgcmV0dXJuIHtcbiAgICBmaXhlZEJ1ZmZlclZpZXdCeXRlTGVuZ3RoLFxuICAgIGZpeGVkQnVmZmVyVmlld0J5dGVPZmZzZXQ6IGFsaWduZWRCdWZmZXJWaWV3Qnl0ZU9mZnNldCxcbiAgfTtcbn1cblxuLyoqXG4gKiBDbGFtcHMgYSB3ZWlnaHQgdmFsdWUgdG8gdGhlIHZhbGlkIHJhbmdlIFswLCAxXS5cbiAqXG4gKiBAcGFyYW0gdmFsdWUgLSBUaGUgd2VpZ2h0IHZhbHVlIHRvIGNsYW1wXG4gKiBAcmV0dXJucyBDbGFtcGVkIHZhbHVlIGJldHdlZW4gMCBhbmQgMVxuICovXG5leHBvcnQgZnVuY3Rpb24gY2xhbXBXZWlnaHQodmFsdWU6IG51bWJlcik6IG51bWJlciB7XG4gIGlmICh2YWx1ZSA8IDApIHtcbiAgICByZXR1cm4gMDtcbiAgfVxuICBpZiAodmFsdWUgPiAxKSB7XG4gICAgcmV0dXJuIDE7XG4gIH1cbiAgcmV0dXJuIHZhbHVlO1xufVxuXG4vKipcbiAqIFNhbml0aXplcyBhIHNraW4gd2VpZ2h0IHZhbHVlIHRvIGVuc3VyZSBpdCdzIHZhbGlkLlxuICpcbiAqIEVuc3VyZXMgdGhlIHdlaWdodCBpcyBmaW5pdGUsIG5vbi1uZWdhdGl2ZSwgYW5kIHdpdGhpbiB0aGUgdmFsaWQgcmFuZ2UgWzAsIDFdLlxuICpcbiAqIEBwYXJhbSB3ZWlnaHQgLSBUaGUgd2VpZ2h0IHZhbHVlIHRvIHNhbml0aXplXG4gKiBAcmV0dXJucyBPYmplY3QgY29udGFpbmluZyB0aGUgc2FuaXRpemVkIHZhbHVlIGFuZCB3aGV0aGVyIGl0IHdhcyBtdXRhdGVkXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBzYW5pdGl6ZVNraW5XZWlnaHQod2VpZ2h0OiBudW1iZXIpOiB7IHZhbHVlOiBudW1iZXI7IG11dGF0ZWQ6IGJvb2xlYW4gfSB7XG4gIGlmICghTnVtYmVyLmlzRmluaXRlKHdlaWdodCkgfHwgd2VpZ2h0IDwgMCkge1xuICAgIHJldHVybiB7IHZhbHVlOiAwLCBtdXRhdGVkOiB3ZWlnaHQgIT09IDAgfTtcbiAgfVxuICBpZiAod2VpZ2h0ID4gMSkge1xuICAgIHJldHVybiB7IHZhbHVlOiAxLCBtdXRhdGVkOiB0cnVlIH07XG4gIH1cbiAgcmV0dXJuIHsgdmFsdWU6IHdlaWdodCwgbXV0YXRlZDogZmFsc2UgfTtcbn1cblxuLyoqXG4gKiBHZXRzIHRoZSBtYXhpbXVtIHZhbHVlIGZvciBhIG5vcm1hbGl6ZWQgdW5zaWduZWQgY29tcG9uZW50IHR5cGUuXG4gKlxuICogQHBhcmFtIGNvbXBvbmVudFR5cGUgLSBUaGUgY29tcG9uZW50IHR5cGUgZW51bVxuICogQHJldHVybnMgTWF4aW11bSB2YWx1ZSBmb3IgdGhlIGNvbXBvbmVudCB0eXBlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBnZXROb3JtYWxpemVkVW5zaWduZWRDb21wb25lbnRNYXgoY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZUVudW0pOiBudW1iZXIge1xuICBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEJ5dGUpIHtcbiAgICByZXR1cm4gMjU1O1xuICB9XG4gIGlmIChjb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkU2hvcnQpIHtcbiAgICByZXR1cm4gNjU1MzU7XG4gIH1cbiAgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnQpIHtcbiAgICByZXR1cm4gNDI5NDk2NzI5NTtcbiAgfVxuICByZXR1cm4gMTtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIGFuIHVuc2lnbmVkIHR5cGVkIGFycmF5IGJhc2VkIG9uIHRoZSBjb21wb25lbnQgdHlwZS5cbiAqXG4gKiBAcGFyYW0gY29tcG9uZW50VHlwZSAtIFRoZSBjb21wb25lbnQgdHlwZSBlbnVtXG4gKiBAcGFyYW0gbGVuZ3RoIC0gVGhlIGxlbmd0aCBvZiB0aGUgYXJyYXkgdG8gY3JlYXRlXG4gKiBAcmV0dXJucyBUaGUgY3JlYXRlZCB0eXBlZCBhcnJheVxuICogQHRocm93cyBFcnJvciBpZiB0aGUgY29tcG9uZW50IHR5cGUgaXMgbm90IHN1cHBvcnRlZFxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlVW5zaWduZWRUeXBlZEFycmF5KFxuICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlRW51bSxcbiAgbGVuZ3RoOiBudW1iZXJcbik6IFVpbnQ4QXJyYXkgfCBVaW50MTZBcnJheSB8IFVpbnQzMkFycmF5IHtcbiAgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlKSB7XG4gICAgcmV0dXJuIG5ldyBVaW50OEFycmF5KGxlbmd0aCk7XG4gIH1cbiAgaWYgKGNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRTaG9ydCkge1xuICAgIHJldHVybiBuZXcgVWludDE2QXJyYXkobGVuZ3RoKTtcbiAgfVxuICBpZiAoY29tcG9uZW50VHlwZSA9PT0gQ29tcG9uZW50VHlwZS5VbnNpZ25lZEludCkge1xuICAgIHJldHVybiBuZXcgVWludDMyQXJyYXkobGVuZ3RoKTtcbiAgfVxuICB0aHJvdyBuZXcgRXJyb3IoJ1Vuc3VwcG9ydGVkIGNvbXBvbmVudCB0eXBlIGZvciBub3JtYWxpemVkIHdlaWdodHMnKTtcbn1cblxuLyoqXG4gKiBQYXJhbWV0ZXJzIGZvciBjcmVhdGluZyBhIGdsVEYyIGFjY2Vzc29yLlxuICovXG5leHBvcnQgaW50ZXJmYWNlIEdsdGYyQWNjZXNzb3JEZXNjIHtcbiAgLyoqIEluZGV4IG9mIHRoZSBidWZmZXIgdmlldyAqL1xuICBidWZmZXJWaWV3SWR4OiBJbmRleDtcbiAgLyoqIEJ5dGUgb2Zmc2V0IHdpdGhpbiB0aGUgYnVmZmVyIHZpZXcgKi9cbiAgYWNjZXNzb3JCeXRlT2Zmc2V0OiBCeXRlO1xuICAvKiogQ29tcG9uZW50IHR5cGUgKGUuZy4sIEZMT0FULCBVTlNJR05FRF9TSE9SVCkgKi9cbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gIC8qKiBOdW1iZXIgb2YgZWxlbWVudHMgKi9cbiAgY291bnQ6IENvdW50O1xuICAvKiogQ29tcG9zaXRpb24gdHlwZSAoZS5nLiwgVkVDMywgTUFUNCkgKi9cbiAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGVFbnVtO1xuICAvKiogTWluaW11bSB2YWx1ZXMgZm9yIGVhY2ggY29tcG9uZW50ICovXG4gIG1pbj86IEFycmF5MXRvNDxudW1iZXI+O1xuICAvKiogTWF4aW11bSB2YWx1ZXMgZm9yIGVhY2ggY29tcG9uZW50ICovXG4gIG1heD86IEFycmF5MXRvNDxudW1iZXI+O1xufVxuXG4vKipcbiAqIFBhcmFtZXRlcnMgZm9yIGNyZWF0aW5nIGEgZ2xURjIgYnVmZmVyIHZpZXcuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgR2x0ZjJCdWZmZXJWaWV3RGVzYyB7XG4gIC8qKiBJbmRleCBvZiB0aGUgYnVmZmVyICovXG4gIGJ1ZmZlcklkeDogSW5kZXg7XG4gIC8qKiBCeXRlIG9mZnNldCB3aXRoaW4gdGhlIGJ1ZmZlciAqL1xuICBidWZmZXJWaWV3Qnl0ZU9mZnNldDogQnl0ZTtcbiAgLyoqIEFjY2Vzc29yIGJ5dGUgb2Zmc2V0IHdpdGhpbiB0aGUgYnVmZmVyIHZpZXcgKi9cbiAgYWNjZXNzb3JCeXRlT2Zmc2V0OiBCeXRlO1xuICAvKiogTnVtYmVyIG9mIGFjY2Vzc29yIGVsZW1lbnRzICovXG4gIGFjY2Vzc29yQ291bnQ6IENvdW50O1xuICAvKiogQnl0ZSBzdHJpZGUgb2YgdGhlIGJ1ZmZlciB2aWV3ICovXG4gIGJ1ZmZlclZpZXdCeXRlU3RyaWRlOiBCeXRlO1xuICAvKiogQ29tcG9uZW50IHR5cGUgKi9cbiAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZUVudW07XG4gIC8qKiBDb21wb3NpdGlvbiB0eXBlICovXG4gIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlRW51bTtcbiAgLyoqIFJhdyBkYXRhIGFzIFVpbnQ4QXJyYXkgKi9cbiAgdWludDhBcnJheTogVWludDhBcnJheTtcbn1cblxuLyoqXG4gKiBDYWxjdWxhdGVzIHRoZSBhY2Nlc3NvciBpbmRleCBmb3IgZGVkdXBsaWNhdGlvbiBwdXJwb3Nlcy5cbiAqXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29ycyAtIEFycmF5IG9mIHVuaXF1ZSBhY2Nlc3NvcnNcbiAqIEBwYXJhbSBybkFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIHRvIGZpbmRcbiAqIEByZXR1cm5zIEluZGV4IG9mIHRoZSBhY2Nlc3NvciBvciAtMSBpZiBub3QgZm91bmRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNhbGNBY2Nlc3NvcklkeFRvU2V0KGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnM6IEFjY2Vzc29yW10sIHJuQWNjZXNzb3I6IEFjY2Vzc29yKTogbnVtYmVyIHtcbiAgY29uc3QgYWNjZXNzb3JJZHggPSBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzLmZpbmRJbmRleChhY2Nlc3NvciA9PiB7XG4gICAgcmV0dXJuIGFjY2Vzc29yLmlzU2FtZShybkFjY2Vzc29yKTtcbiAgfSk7XG4gIHJldHVybiBhY2Nlc3NvcklkeDtcbn1cblxuLyoqXG4gKiBGaW5kcyB0aGUgaW5kZXggb2YgYW4gZXhpc3RpbmcgYnVmZmVyIHZpZXcgaW4gdGhlIGNhY2hlLlxuICpcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyVmlld3MgLSBBcnJheSBvZiB1bmlxdWUgYnVmZmVyIHZpZXdzXG4gKiBAcGFyYW0gcm5CdWZmZXJWaWV3IC0gVGhlIGJ1ZmZlciB2aWV3IHRvIHNlYXJjaCBmb3JcbiAqIEByZXR1cm5zIEluZGV4IG9mIHRoZSBidWZmZXIgdmlldyBvciAtMSBpZiBub3QgZm91bmRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGZpbmRCdWZmZXJWaWV3SWR4KGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3czogQnVmZmVyVmlld1tdLCBybkJ1ZmZlclZpZXc6IEJ1ZmZlclZpZXcpOiBudW1iZXIge1xuICBjb25zdCBidWZmZXJWaWV3SWR4ID0gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLmZpbmRJbmRleChidWZmZXJWaWV3ID0+IGJ1ZmZlclZpZXcuaXNTYW1lKHJuQnVmZmVyVmlldykpO1xuICByZXR1cm4gYnVmZmVyVmlld0lkeDtcbn1cblxuLyoqXG4gKiBDYWxjdWxhdGVzIHRoZSBidWZmZXIgaW5kZXggZm9yIGRlZHVwbGljYXRpb24gcHVycG9zZXMuXG4gKlxuICogQHBhcmFtIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzIC0gQXJyYXkgb2YgdW5pcXVlIGJ1ZmZlcnNcbiAqIEBwYXJhbSBybkJ1ZmZlciAtIFRoZSBidWZmZXIgdG8gZmluZCBvciBhZGRcbiAqIEByZXR1cm5zIEluZGV4IHdoZXJlIHRoZSBidWZmZXIgc2hvdWxkIGJlIHBsYWNlZFxuICovXG5leHBvcnQgZnVuY3Rpb24gY2FsY0J1ZmZlcklkeFRvU2V0KGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzOiBCdWZmZXJbXSwgcm5CdWZmZXI6IEJ1ZmZlcik6IG51bWJlciB7XG4gIGlmIChleGlzdGluZ1VuaXF1ZVJuQnVmZmVycy5sZW5ndGggPT09IDApIHtcbiAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycy5wdXNoKHJuQnVmZmVyKTtcbiAgfVxuICBjb25zdCBidWZmZXJJZHggPSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycy5maW5kSW5kZXgoYnVmZmVyID0+IGJ1ZmZlci5pc1NhbWUocm5CdWZmZXIpKTtcbiAgY29uc3QgYnVmZmVySWR4VG9TZXQgPSBidWZmZXJJZHggPT09IC0xID8gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnMubGVuZ3RoIDogYnVmZmVySWR4O1xuICBpZiAoYnVmZmVySWR4ID09PSAtMSkge1xuICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzLnB1c2gocm5CdWZmZXIpO1xuICB9XG4gIHJldHVybiBidWZmZXJJZHhUb1NldDtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIGEgZ2xURjIgQnVmZmVyVmlldyBmb3IgYW5pbWF0aW9uIGRhdGEuXG4gKlxuICogQHBhcmFtIHBhcmFtcyAtIFBhcmFtZXRlcnMgZm9yIGJ1ZmZlciB2aWV3IGNyZWF0aW9uXG4gKiBAcmV0dXJucyBDcmVhdGVkIGdsVEYyIGJ1ZmZlciB2aWV3IHdpdGggcHJvcGVyIGFsaWdubWVudFxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlR2x0ZjJCdWZmZXJWaWV3Rm9yQW5pbWF0aW9uKHtcbiAgYnVmZmVySWR4LFxuICBidWZmZXJWaWV3Qnl0ZU9mZnNldCxcbiAgYWNjZXNzb3JCeXRlT2Zmc2V0LFxuICBhY2Nlc3NvckNvdW50LFxuICBidWZmZXJWaWV3Qnl0ZVN0cmlkZSxcbiAgY29tcG9uZW50VHlwZSxcbiAgY29tcG9zaXRpb25UeXBlLFxuICB1aW50OEFycmF5LFxufTogR2x0ZjJCdWZmZXJWaWV3RGVzYyk6IEdsdGYyQnVmZmVyVmlld0V4IHtcbiAgY29uc3QgYWxpZ25lZEFjY2Vzc29yQnl0ZU9mZnNldCA9IGFsaWduQWNjZXNzb3JCeXRlT2Zmc2V0VG80Qnl0ZXMoYWNjZXNzb3JCeXRlT2Zmc2V0KTtcbiAgY29uc3QgeyBmaXhlZEJ1ZmZlclZpZXdCeXRlTGVuZ3RoLCBmaXhlZEJ1ZmZlclZpZXdCeXRlT2Zmc2V0IH0gPSBjYWxjQnVmZmVyVmlld0J5dGVMZW5ndGhBbmRCeXRlT2Zmc2V0KHtcbiAgICBhY2Nlc3NvckJ5dGVPZmZzZXQ6IGFsaWduZWRBY2Nlc3NvckJ5dGVPZmZzZXQsXG4gICAgYWNjZXNzb3JDb3VudDogYWNjZXNzb3JDb3VudCxcbiAgICBidWZmZXJWaWV3Qnl0ZVN0cmlkZSxcbiAgICBidWZmZXJWaWV3Qnl0ZU9mZnNldCxcbiAgICBzaXplT2ZDb21wb25lbnQ6IGNvbXBvbmVudFR5cGUuZ2V0U2l6ZUluQnl0ZXMoKSxcbiAgICBudW1iZXJPZkNvbXBvbmVudHM6IGNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSxcbiAgfSk7XG5cbiAgY29uc3QgZ2x0ZkJ1ZmZlclZpZXdFeDogR2x0ZjJCdWZmZXJWaWV3RXggPSB7XG4gICAgYnVmZmVyOiBidWZmZXJJZHgsXG4gICAgYnl0ZUxlbmd0aDogZml4ZWRCdWZmZXJWaWV3Qnl0ZUxlbmd0aCxcbiAgICBieXRlT2Zmc2V0OiBmaXhlZEJ1ZmZlclZpZXdCeXRlT2Zmc2V0LFxuICAgIGV4dHJhczoge1xuICAgICAgdWludDhBcnJheSxcbiAgICB9LFxuICB9O1xuXG4gIHJldHVybiBnbHRmQnVmZmVyVmlld0V4O1xufVxuXG4vKipcbiAqIENyZWF0ZXMgYSBnbFRGMiBBY2Nlc3NvciBmb3IgYW5pbWF0aW9uIGRhdGEuXG4gKlxuICogQHBhcmFtIHBhcmFtcyAtIFBhcmFtZXRlcnMgZm9yIGFjY2Vzc29yIGNyZWF0aW9uXG4gKiBAcmV0dXJucyBDcmVhdGVkIGdsVEYyIGFjY2Vzc29yIHdpdGggcHJvcGVyIHR5cGUgaW5mb3JtYXRpb25cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUdsdGYyQWNjZXNzb3JGb3JBbmltYXRpb24oe1xuICBidWZmZXJWaWV3SWR4LFxuICBhY2Nlc3NvckJ5dGVPZmZzZXQsXG4gIGNvbXBvbmVudFR5cGUsXG4gIGNvdW50LFxuICBjb21wb3NpdGlvblR5cGUsXG4gIG1pbixcbiAgbWF4LFxufTogR2x0ZjJBY2Nlc3NvckRlc2MpOiBHbHRmMkFjY2Vzc29yRXgge1xuICBjb25zdCBhbGlnbmVkQWNjZXNzb3JCeXRlT2Zmc2V0ID0gYWxpZ25BY2Nlc3NvckJ5dGVPZmZzZXRUbzRCeXRlcyhhY2Nlc3NvckJ5dGVPZmZzZXQpO1xuXG4gIGNvbnN0IGdsdGYyQWNjZXNzb3JFeCA9IHtcbiAgICBidWZmZXJWaWV3OiBidWZmZXJWaWV3SWR4LFxuICAgIGJ5dGVPZmZzZXQ6IGFsaWduZWRBY2Nlc3NvckJ5dGVPZmZzZXQsXG4gICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS50b0dsdGYyQWNjZXNzb3JDb21wb25lbnRUeXBlKGNvbXBvbmVudFR5cGUpLFxuICAgIGNvdW50LFxuICAgIHR5cGU6IGNvbXBvc2l0aW9uVHlwZS5zdHIgYXMgR2x0ZjJBY2Nlc3NvckNvbXBvc2l0aW9uVHlwZVN0cmluZyxcbiAgICBtaW4sXG4gICAgbWF4LFxuICAgIGV4dHJhczoge30sXG4gIH07XG4gIHJldHVybiBnbHRmMkFjY2Vzc29yRXg7XG59XG5cbi8qKlxuICogRXBzaWxvbiB2YWx1ZSBmb3IgdGFuZ2VudCB2ZWN0b3IgY2FsY3VsYXRpb25zLlxuICovXG5leHBvcnQgY29uc3QgVEFOR0VOVF9FUFNJTE9OID0gMWUtNjtcblxuLyoqXG4gKiBFcHNpbG9uIHZhbHVlIGZvciBza2luIHdlaWdodCBzdW0gY2FsY3VsYXRpb25zLlxuICovXG5leHBvcnQgY29uc3QgU0tJTl9XRUlHSFRfU1VNX0VQU0lMT04gPSAxZS02O1xuXG4vKipcbiAqIEVwc2lsb24gdmFsdWUgZm9yIHNraW4gd2VpZ2h0IGRpZmZlcmVuY2UgY2FsY3VsYXRpb25zLlxuICovXG5leHBvcnQgY29uc3QgU0tJTl9XRUlHSFRfRElGRl9FUFNJTE9OID0gMWUtNjtcblxuLyoqXG4gKiBUb2xlcmFuY2UgdmFsdWUgZm9yIHNraW4gd2VpZ2h0IHJlc2lkdWFsIGNhbGN1bGF0aW9ucy5cbiAqL1xuZXhwb3J0IGNvbnN0IFNLSU5fV0VJR0hUX1JFU0lEVUFMX1RPTEVSQU5DRSA9IDFlLTY7XG5cbi8qKlxuICogVHlwZSBkZWZpbml0aW9uIGZvciB3ZWlnaHQgdHlwZWQgYXJyYXlzLlxuICovXG5leHBvcnQgdHlwZSBXZWlnaHRUeXBlZEFycmF5ID0gRmxvYXQzMkFycmF5IHwgVWludDhBcnJheSB8IFVpbnQxNkFycmF5IHwgVWludDMyQXJyYXk7XG5cbi8qKlxuICogQWNjdW11bGF0ZXMgYSAzRCB2ZWN0b3IgaW50byBhIEZsb2F0MzJBcnJheSBhdCB0aGUgc3BlY2lmaWVkIGluZGV4LlxuICpcbiAqIEBwYXJhbSBhcnJheSAtIFRoZSBGbG9hdDMyQXJyYXkgdG8gYWNjdW11bGF0ZSBpbnRvXG4gKiBAcGFyYW0gaW5kZXggLSBUaGUgaW5kZXggb2YgdGhlIHZlY3RvclxuICogQHBhcmFtIHggLSBYIGNvbXBvbmVudFxuICogQHBhcmFtIHkgLSBZIGNvbXBvbmVudFxuICogQHBhcmFtIHogLSBaIGNvbXBvbmVudFxuICovXG5leHBvcnQgZnVuY3Rpb24gYWNjdW11bGF0ZVZlY3RvcjMoYXJyYXk6IEZsb2F0MzJBcnJheSwgaW5kZXg6IG51bWJlciwgeDogbnVtYmVyLCB5OiBudW1iZXIsIHo6IG51bWJlcik6IHZvaWQge1xuICBhcnJheVtpbmRleCAqIDMgKyAwXSArPSB4O1xuICBhcnJheVtpbmRleCAqIDMgKyAxXSArPSB5O1xuICBhcnJheVtpbmRleCAqIDMgKyAyXSArPSB6O1xufVxuXG4vKipcbiAqIEJ1aWxkcyBhbiBvcnRob25vcm1hbCB2ZWN0b3IgcGVycGVuZGljdWxhciB0byB0aGUgZ2l2ZW4gbm9ybWFsLlxuICpcbiAqIENyZWF0ZXMgYSB2ZWN0b3IgdGhhdCBpcyBvcnRob2dvbmFsIHRvIHRoZSBwcm92aWRlZCBub3JtYWwgdmVjdG9yLFxuICogdXNlZCBhcyBhIGZhbGxiYWNrIHdoZW4gdGFuZ2VudCB2ZWN0b3JzIGFyZSBkZWdlbmVyYXRlLlxuICpcbiAqIEBwYXJhbSBub3JtYWwgLSBPcHRpb25hbCBub3JtYWwgdmVjdG9yXG4gKiBAcmV0dXJucyBPcnRob25vcm1hbCB2ZWN0b3JcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGJ1aWxkT3J0aG9ub3JtYWxWZWN0b3Iobm9ybWFsPzogeyB4OiBudW1iZXI7IHk6IG51bWJlcjsgejogbnVtYmVyIH0pOiB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB6OiBudW1iZXI7XG59IHtcbiAgaWYgKCFub3JtYWwpIHtcbiAgICByZXR1cm4geyB4OiAxLCB5OiAwLCB6OiAwIH07XG4gIH1cblxuICBjb25zdCBueCA9IG5vcm1hbC54O1xuICBjb25zdCBueSA9IG5vcm1hbC55O1xuICBjb25zdCBueiA9IG5vcm1hbC56O1xuICBjb25zdCBub3JtYWxMZW5ndGggPSBNYXRoLmh5cG90KG54LCBueSwgbnopO1xuXG4gIGxldCB1eCA9IDA7XG4gIGxldCB1eSA9IDA7XG4gIGxldCB1eiA9IDE7XG5cbiAgaWYgKG5vcm1hbExlbmd0aCA+IFRBTkdFTlRfRVBTSUxPTikge1xuICAgIGNvbnN0IGludkxlbmd0aCA9IDEgLyBub3JtYWxMZW5ndGg7XG4gICAgY29uc3Qgbm54ID0gbnggKiBpbnZMZW5ndGg7XG4gICAgY29uc3Qgbm55ID0gbnkgKiBpbnZMZW5ndGg7XG4gICAgY29uc3Qgbm56ID0gbnogKiBpbnZMZW5ndGg7XG5cbiAgICBpZiAoTWF0aC5hYnMobm54KSA8IDAuOTk5KSB7XG4gICAgICB1eCA9IDE7XG4gICAgICB1eSA9IDA7XG4gICAgICB1eiA9IDA7XG4gICAgfSBlbHNlIHtcbiAgICAgIHV4ID0gMDtcbiAgICAgIHV5ID0gMTtcbiAgICAgIHV6ID0gMDtcbiAgICB9XG5cbiAgICAvLyB0YW5nZW50ID0gbm9ybWFsaXplKGNyb3NzKHVwLCBub3JtYWwpKVxuICAgIGNvbnN0IHR4ID0gdXkgKiBubnogLSB1eiAqIG5ueTtcbiAgICBjb25zdCB0eSA9IHV6ICogbm54IC0gdXggKiBubno7XG4gICAgY29uc3QgdHogPSB1eCAqIG5ueSAtIHV5ICogbm54O1xuICAgIGNvbnN0IHRMZW5ndGggPSBNYXRoLmh5cG90KHR4LCB0eSwgdHopO1xuICAgIGlmICh0TGVuZ3RoID4gVEFOR0VOVF9FUFNJTE9OKSB7XG4gICAgICBjb25zdCBpbnYgPSAxIC8gdExlbmd0aDtcbiAgICAgIHJldHVybiB7IHg6IHR4ICogaW52LCB5OiB0eSAqIGludiwgejogdHogKiBpbnYgfTtcbiAgICB9XG4gIH1cblxuICByZXR1cm4geyB4OiAxLCB5OiAwLCB6OiAwIH07XG59XG5cbi8qKlxuICogTm9ybWFsaXplcyBhIHRhbmdlbnQgdmVjdG9yIGFuZCBlbnN1cmVzIGl0J3Mgb3J0aG9nb25hbCB0byB0aGUgbm9ybWFsLlxuICpcbiAqIEhhbmRsZXMgZGVnZW5lcmF0ZSBjYXNlcyB3aGVyZSB0aGUgdGFuZ2VudCB2ZWN0b3IgaXMgdG9vIHNtYWxsIG9yIHBhcmFsbGVsXG4gKiB0byB0aGUgbm9ybWFsIHZlY3RvciBieSB1c2luZyBhIGZhbGxiYWNrIG9ydGhvbm9ybWFsIHZlY3Rvci5cbiAqXG4gKiBAcGFyYW0gdGFuZ2VudCAtIFRoZSB0YW5nZW50IHZlY3RvciB0byBub3JtYWxpemVcbiAqIEBwYXJhbSBub3JtYWwgLSBPcHRpb25hbCBub3JtYWwgdmVjdG9yIGZvciBvcnRob2dvbmFsaXphdGlvblxuICogQHBhcmFtIGJpdGFuZ2VudCAtIE9wdGlvbmFsIGJpdGFuZ2VudCB2ZWN0b3IgZm9yIGhhbmRlZG5lc3MgY2FsY3VsYXRpb25cbiAqIEByZXR1cm5zIE5vcm1hbGl6ZWQgdGFuZ2VudCB2ZWN0b3Igd2l0aCB3IGNvbXBvbmVudCBpbmRpY2F0aW5nIGhhbmRlZG5lc3NcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZVRhbmdlbnRWZWN0b3IoXG4gIHRhbmdlbnQ6IHsgeDogbnVtYmVyOyB5OiBudW1iZXI7IHo6IG51bWJlcjsgdzogbnVtYmVyIH0sXG4gIG5vcm1hbD86IHsgeDogbnVtYmVyOyB5OiBudW1iZXI7IHo6IG51bWJlciB9LFxuICBiaXRhbmdlbnQ/OiB7IHg6IG51bWJlcjsgeTogbnVtYmVyOyB6OiBudW1iZXIgfVxuKTogeyB4OiBudW1iZXI7IHk6IG51bWJlcjsgejogbnVtYmVyOyB3OiBudW1iZXIgfSB7XG4gIGxldCB0eCA9IHRhbmdlbnQueDtcbiAgbGV0IHR5ID0gdGFuZ2VudC55O1xuICBsZXQgdHogPSB0YW5nZW50Lno7XG5cbiAgaWYgKG5vcm1hbCkge1xuICAgIGNvbnN0IGRvdE5UID0gbm9ybWFsLnggKiB0eCArIG5vcm1hbC55ICogdHkgKyBub3JtYWwueiAqIHR6O1xuICAgIHR4IC09IG5vcm1hbC54ICogZG90TlQ7XG4gICAgdHkgLT0gbm9ybWFsLnkgKiBkb3ROVDtcbiAgICB0eiAtPSBub3JtYWwueiAqIGRvdE5UO1xuICB9XG5cbiAgbGV0IGxlbmd0aCA9IE1hdGguaHlwb3QodHgsIHR5LCB0eik7XG4gIGlmIChsZW5ndGggPD0gVEFOR0VOVF9FUFNJTE9OKSB7XG4gICAgY29uc3QgZmFsbGJhY2sgPSBidWlsZE9ydGhvbm9ybWFsVmVjdG9yKG5vcm1hbCk7XG4gICAgdHggPSBmYWxsYmFjay54O1xuICAgIHR5ID0gZmFsbGJhY2sueTtcbiAgICB0eiA9IGZhbGxiYWNrLno7XG4gICAgbGVuZ3RoID0gMTtcbiAgfSBlbHNlIHtcbiAgICB0eCAvPSBsZW5ndGg7XG4gICAgdHkgLz0gbGVuZ3RoO1xuICAgIHR6IC89IGxlbmd0aDtcbiAgfVxuXG4gIGxldCB3ID0gdGFuZ2VudC53ICE9PSAwID8gKHRhbmdlbnQudyA+PSAwID8gMSA6IC0xKSA6IDE7XG4gIGlmIChub3JtYWwgJiYgYml0YW5nZW50KSB7XG4gICAgY29uc3QgY3Jvc3NYID0gbm9ybWFsLnkgKiB0eiAtIG5vcm1hbC56ICogdHk7XG4gICAgY29uc3QgY3Jvc3NZID0gbm9ybWFsLnogKiB0eCAtIG5vcm1hbC54ICogdHo7XG4gICAgY29uc3QgY3Jvc3NaID0gbm9ybWFsLnggKiB0eSAtIG5vcm1hbC55ICogdHg7XG4gICAgY29uc3QgaGFuZGVkbmVzcyA9IGNyb3NzWCAqIGJpdGFuZ2VudC54ICsgY3Jvc3NZICogYml0YW5nZW50LnkgKyBjcm9zc1ogKiBiaXRhbmdlbnQuejtcbiAgICBpZiAoaGFuZGVkbmVzcyA8IDApIHtcbiAgICAgIHcgPSAtMTtcbiAgICB9XG4gIH1cblxuICByZXR1cm4geyB4OiB0eCwgeTogdHksIHo6IHR6LCB3IH07XG59XG5cbi8qKlxuICogUHJvY2Vzc2VzIGEgc2luZ2xlIHNraW4gd2VpZ2h0IGVsZW1lbnQsIHNhbml0aXppbmcgYW5kIG5vcm1hbGl6aW5nIHZhbHVlcy5cbiAqXG4gKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyB3ZWlnaHQgZGF0YVxuICogQHBhcmFtIGVsZW1lbnRJbmRleCAtIEluZGV4IG9mIHRoZSBlbGVtZW50IHRvIHByb2Nlc3NcbiAqIEBwYXJhbSBiYXNlSW5kZXggLSBCYXNlIGluZGV4IGluIHRoZSBmbG9hdCBkYXRhIGFycmF5XG4gKiBAcGFyYW0gY29tcG9uZW50Q291bnQgLSBOdW1iZXIgb2YgY29tcG9uZW50cyBwZXIgZWxlbWVudFxuICogQHBhcmFtIHRyZWF0QXNOb3JtYWxpemVkVW5zaWduZWRJbnQgLSBXaGV0aGVyIHRvIHRyZWF0IHZhbHVlcyBhcyBub3JtYWxpemVkIHVuc2lnbmVkIGludGVnZXJzXG4gKiBAcGFyYW0gbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yIC0gRGVub21pbmF0b3IgZm9yIG5vcm1hbGl6YXRpb25cbiAqIEBwYXJhbSBmbG9hdERhdGEgLSBGbG9hdDMyQXJyYXkgdG8gc3RvcmUgcHJvY2Vzc2VkIGRhdGFcbiAqIEByZXR1cm5zIFRydWUgaWYgYW55IHZhbHVlcyB3ZXJlIG11dGF0ZWRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHByb2Nlc3NTa2luV2VpZ2h0RWxlbWVudChcbiAgYWNjZXNzb3I6IEFjY2Vzc29yLFxuICBlbGVtZW50SW5kZXg6IG51bWJlcixcbiAgYmFzZUluZGV4OiBudW1iZXIsXG4gIGNvbXBvbmVudENvdW50OiBudW1iZXIsXG4gIHRyZWF0QXNOb3JtYWxpemVkVW5zaWduZWRJbnQ6IGJvb2xlYW4sXG4gIG5vcm1hbGl6YXRpb25EZW5vbWluYXRvcjogbnVtYmVyLFxuICBmbG9hdERhdGE6IEZsb2F0MzJBcnJheVxuKTogYm9vbGVhbiB7XG4gIGxldCBtdXRhdGVkID0gZmFsc2U7XG4gIGxldCBzdW0gPSAwO1xuXG4gIGZvciAobGV0IGNvbXBvbmVudEluZGV4ID0gMDsgY29tcG9uZW50SW5kZXggPCBjb21wb25lbnRDb3VudDsgY29tcG9uZW50SW5kZXgrKykge1xuICAgIGNvbnN0IG9mZnNldCA9IGNvbXBvbmVudEluZGV4ICogYWNjZXNzb3IuY29tcG9uZW50U2l6ZUluQnl0ZXM7XG4gICAgY29uc3QgcmF3VmFsdWUgPSBhY2Nlc3Nvci5nZXRTY2FsYXJBdChlbGVtZW50SW5kZXgsIG9mZnNldCwge30pO1xuICAgIGNvbnN0IHNjYWxlZCA9IHRyZWF0QXNOb3JtYWxpemVkVW5zaWduZWRJbnQgPyByYXdWYWx1ZSAvIG5vcm1hbGl6YXRpb25EZW5vbWluYXRvciA6IHJhd1ZhbHVlO1xuICAgIGNvbnN0IHNhbml0aXplZCA9IHNhbml0aXplU2tpbldlaWdodChzY2FsZWQpO1xuICAgIGlmIChzYW5pdGl6ZWQubXV0YXRlZCkge1xuICAgICAgbXV0YXRlZCA9IHRydWU7XG4gICAgfVxuICAgIGZsb2F0RGF0YVtiYXNlSW5kZXggKyBjb21wb25lbnRJbmRleF0gPSBzYW5pdGl6ZWQudmFsdWU7XG4gICAgc3VtICs9IHNhbml0aXplZC52YWx1ZTtcbiAgfVxuXG4gIGlmIChub3JtYWxpemVTa2luV2VpZ2h0RWxlbWVudChmbG9hdERhdGEsIGJhc2VJbmRleCwgY29tcG9uZW50Q291bnQsIHN1bSkpIHtcbiAgICBtdXRhdGVkID0gdHJ1ZTtcbiAgfVxuXG4gIHJldHVybiBtdXRhdGVkO1xufVxuXG4vKipcbiAqIE5vcm1hbGl6ZXMgc2tpbiB3ZWlnaHQgZWxlbWVudHMgdG8gc3VtIHRvIDEuMC5cbiAqXG4gKiBAcGFyYW0gZmxvYXREYXRhIC0gRmxvYXQzMkFycmF5IGNvbnRhaW5pbmcgd2VpZ2h0IGRhdGFcbiAqIEBwYXJhbSBiYXNlSW5kZXggLSBCYXNlIGluZGV4IG9mIHRoZSBlbGVtZW50XG4gKiBAcGFyYW0gY29tcG9uZW50Q291bnQgLSBOdW1iZXIgb2YgY29tcG9uZW50cyBwZXIgZWxlbWVudFxuICogQHBhcmFtIHN1bSAtIEN1cnJlbnQgc3VtIG9mIHdlaWdodHNcbiAqIEByZXR1cm5zIFRydWUgaWYgbm9ybWFsaXphdGlvbiB3YXMgcGVyZm9ybWVkXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVTa2luV2VpZ2h0RWxlbWVudChcbiAgZmxvYXREYXRhOiBGbG9hdDMyQXJyYXksXG4gIGJhc2VJbmRleDogbnVtYmVyLFxuICBjb21wb25lbnRDb3VudDogbnVtYmVyLFxuICBzdW06IG51bWJlclxuKTogYm9vbGVhbiB7XG4gIGlmIChzdW0gPiBTS0lOX1dFSUdIVF9TVU1fRVBTSUxPTikge1xuICAgIGlmIChNYXRoLmFicyhzdW0gLSAxKSA+IFNLSU5fV0VJR0hUX0RJRkZfRVBTSUxPTikge1xuICAgICAgY29uc3QgaW52U3VtID0gMSAvIHN1bTtcbiAgICAgIGxldCBub3JtYWxpemVkU3VtID0gMDtcbiAgICAgIGZvciAobGV0IGNvbXBvbmVudEluZGV4ID0gMDsgY29tcG9uZW50SW5kZXggPCBjb21wb25lbnRDb3VudDsgY29tcG9uZW50SW5kZXgrKykge1xuICAgICAgICBjb25zdCBub3JtYWxpemVkID0gTWF0aC5mcm91bmQoZmxvYXREYXRhW2Jhc2VJbmRleCArIGNvbXBvbmVudEluZGV4XSAqIGludlN1bSk7XG4gICAgICAgIGZsb2F0RGF0YVtiYXNlSW5kZXggKyBjb21wb25lbnRJbmRleF0gPSBub3JtYWxpemVkO1xuICAgICAgICBub3JtYWxpemVkU3VtICs9IG5vcm1hbGl6ZWQ7XG4gICAgICB9XG4gICAgICBjb25zdCByZXNpZHVhbCA9IDEgLSBub3JtYWxpemVkU3VtO1xuICAgICAgYWRqdXN0V2VpZ2h0c0ZvclJlc2lkdWFsKGZsb2F0RGF0YSwgYmFzZUluZGV4LCBjb21wb25lbnRDb3VudCwgcmVzaWR1YWwsIFNLSU5fV0VJR0hUX1JFU0lEVUFMX1RPTEVSQU5DRSk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG4gIGlmIChzdW0gIT09IDApIHtcbiAgICBmb3IgKGxldCBjb21wb25lbnRJbmRleCA9IDA7IGNvbXBvbmVudEluZGV4IDwgY29tcG9uZW50Q291bnQ7IGNvbXBvbmVudEluZGV4KyspIHtcbiAgICAgIGZsb2F0RGF0YVtiYXNlSW5kZXggKyBjb21wb25lbnRJbmRleF0gPSAwO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuICByZXR1cm4gZmFsc2U7XG59XG5cbi8qKlxuICogU2NhbGVzIHNraW4gd2VpZ2h0IGVsZW1lbnRzIHRvIHVuc2lnbmVkIGludGVnZXIgcmFuZ2UuXG4gKlxuICogQHBhcmFtIGZsb2F0RGF0YSAtIEZsb2F0MzJBcnJheSBjb250YWluaW5nIG5vcm1hbGl6ZWQgd2VpZ2h0IGRhdGFcbiAqIEBwYXJhbSBiYXNlSW5kZXggLSBCYXNlIGluZGV4IG9mIHRoZSBlbGVtZW50XG4gKiBAcGFyYW0gY29tcG9uZW50Q291bnQgLSBOdW1iZXIgb2YgY29tcG9uZW50cyBwZXIgZWxlbWVudFxuICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUYXJnZXQgdHlwZWQgYXJyYXkgZm9yIHNjYWxlZCB2YWx1ZXNcbiAqIEBwYXJhbSBtYXhWYWx1ZSAtIE1heGltdW0gdmFsdWUgZm9yIHRoZSBjb21wb25lbnQgdHlwZVxuICovXG5leHBvcnQgZnVuY3Rpb24gc2NhbGVTa2luV2VpZ2h0RWxlbWVudFRvVW5zaWduZWQoXG4gIGZsb2F0RGF0YTogRmxvYXQzMkFycmF5LFxuICBiYXNlSW5kZXg6IG51bWJlcixcbiAgY29tcG9uZW50Q291bnQ6IG51bWJlcixcbiAgdHlwZWRBcnJheTogV2VpZ2h0VHlwZWRBcnJheSxcbiAgbWF4VmFsdWU6IG51bWJlclxuKTogdm9pZCB7XG4gIGNvbnN0IHNjYWxlZCA9IG5ldyBBcnJheTxudW1iZXI+KGNvbXBvbmVudENvdW50KTtcbiAgbGV0IHRvdGFsID0gMDtcblxuICBmb3IgKGxldCBjb21wb25lbnRJbmRleCA9IDA7IGNvbXBvbmVudEluZGV4IDwgY29tcG9uZW50Q291bnQ7IGNvbXBvbmVudEluZGV4KyspIHtcbiAgICBjb25zdCBjbGFtcGVkID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oZmxvYXREYXRhW2Jhc2VJbmRleCArIGNvbXBvbmVudEluZGV4XSwgMSkpO1xuICAgIGNvbnN0IHZhbHVlID0gTWF0aC5yb3VuZChjbGFtcGVkICogbWF4VmFsdWUpO1xuICAgIHNjYWxlZFtjb21wb25lbnRJbmRleF0gPSB2YWx1ZTtcbiAgICB0b3RhbCArPSB2YWx1ZTtcbiAgfVxuXG4gIGxldCBkaWZmID0gbWF4VmFsdWUgLSB0b3RhbDtcbiAgaWYgKGRpZmYgIT09IDApIHtcbiAgICByZWJhbGFuY2VTY2FsZWRTa2luV2VpZ2h0cyhkaWZmLCBzY2FsZWQsIGNvbXBvbmVudENvdW50LCBtYXhWYWx1ZSwgZmxvYXREYXRhLCBiYXNlSW5kZXgpO1xuICB9XG5cbiAgZm9yIChsZXQgY29tcG9uZW50SW5kZXggPSAwOyBjb21wb25lbnRJbmRleCA8IGNvbXBvbmVudENvdW50OyBjb21wb25lbnRJbmRleCsrKSB7XG4gICAgdHlwZWRBcnJheVtiYXNlSW5kZXggKyBjb21wb25lbnRJbmRleF0gPSBzY2FsZWRbY29tcG9uZW50SW5kZXhdO1xuICB9XG59XG5cbi8qKlxuICogUmViYWxhbmNlcyBzY2FsZWQgc2tpbiB3ZWlnaHRzIHRvIHN1bSB0byB0aGUgbWF4aW11bSB2YWx1ZS5cbiAqXG4gKiBAcGFyYW0gZGlmZiAtIERpZmZlcmVuY2UgdG8gZGlzdHJpYnV0ZVxuICogQHBhcmFtIHNjYWxlZCAtIEFycmF5IG9mIHNjYWxlZCB3ZWlnaHQgdmFsdWVzXG4gKiBAcGFyYW0gY29tcG9uZW50Q291bnQgLSBOdW1iZXIgb2YgY29tcG9uZW50c1xuICogQHBhcmFtIG1heFZhbHVlIC0gTWF4aW11bSB2YWx1ZSBmb3IgdGhlIGNvbXBvbmVudCB0eXBlXG4gKiBAcGFyYW0gZmxvYXREYXRhIC0gT3JpZ2luYWwgZmxvYXQgZGF0YSBmb3IgcmVmZXJlbmNlXG4gKiBAcGFyYW0gYmFzZUluZGV4IC0gQmFzZSBpbmRleCBvZiB0aGUgZWxlbWVudFxuICovXG5leHBvcnQgZnVuY3Rpb24gcmViYWxhbmNlU2NhbGVkU2tpbldlaWdodHMoXG4gIGRpZmY6IG51bWJlcixcbiAgc2NhbGVkOiBudW1iZXJbXSxcbiAgY29tcG9uZW50Q291bnQ6IG51bWJlcixcbiAgbWF4VmFsdWU6IG51bWJlcixcbiAgZmxvYXREYXRhOiBGbG9hdDMyQXJyYXksXG4gIGJhc2VJbmRleDogbnVtYmVyXG4pOiB2b2lkIHtcbiAgY29uc3QgaW5kaWNlcyA9IEFycmF5LmZyb20oeyBsZW5ndGg6IGNvbXBvbmVudENvdW50IH0sIChfLCBpZHgpID0+IGlkeCkuc29ydChcbiAgICAoYSwgYikgPT4gZmxvYXREYXRhW2Jhc2VJbmRleCArIGJdIC0gZmxvYXREYXRhW2Jhc2VJbmRleCArIGFdXG4gICk7XG5cbiAgZm9yIChjb25zdCBpZHggb2YgaW5kaWNlcykge1xuICAgIGlmIChkaWZmID09PSAwKSB7XG4gICAgICBicmVhaztcbiAgICB9XG4gICAgaWYgKGRpZmYgPiAwKSB7XG4gICAgICBjb25zdCBhdmFpbGFibGUgPSBtYXhWYWx1ZSAtIHNjYWxlZFtpZHhdO1xuICAgICAgaWYgKGF2YWlsYWJsZSA8PSAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgZGVsdGEgPSBNYXRoLm1pbihhdmFpbGFibGUsIGRpZmYpO1xuICAgICAgc2NhbGVkW2lkeF0gKz0gZGVsdGE7XG4gICAgICBkaWZmIC09IGRlbHRhO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBhdmFpbGFibGUgPSBzY2FsZWRbaWR4XTtcbiAgICAgIGlmIChhdmFpbGFibGUgPD0gMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGRlbHRhID0gTWF0aC5taW4oYXZhaWxhYmxlLCAtZGlmZik7XG4gICAgICBzY2FsZWRbaWR4XSAtPSBkZWx0YTtcbiAgICAgIGRpZmYgKz0gZGVsdGE7XG4gICAgfVxuICB9XG5cbiAgaWYgKGRpZmYgIT09IDAgJiYgaW5kaWNlcy5sZW5ndGggPiAwKSB7XG4gICAgY29uc3QgaWR4ID0gaW5kaWNlc1swXTtcbiAgICBjb25zdCBiYXNlVmFsdWUgPSBzY2FsZWRbaWR4XTtcbiAgICBjb25zdCBuZXdWYWx1ZSA9IE1hdGgubWF4KDAsIE1hdGgubWluKG1heFZhbHVlLCBiYXNlVmFsdWUgKyBkaWZmKSk7XG4gICAgc2NhbGVkW2lkeF0gPSBuZXdWYWx1ZTtcbiAgfVxufVxuXG4vKipcbiAqIEFkanVzdHMgd2VpZ2h0cyB0byBhY2NvdW50IGZvciByZXNpZHVhbCBlcnJvciBhZnRlciBub3JtYWxpemF0aW9uLlxuICpcbiAqIERpc3RyaWJ1dGVzIHJlc2lkdWFsIGVycm9yIGFjcm9zcyB3ZWlnaHRzLCBwcmlvcml0aXppbmcgbGFyZ2VyIHdlaWdodHMuXG4gKlxuICogQHBhcmFtIGRhdGEgLSBGbG9hdDMyQXJyYXkgY29udGFpbmluZyB3ZWlnaHQgZGF0YVxuICogQHBhcmFtIG9mZnNldCAtIE9mZnNldCBpbmRleCBpbiB0aGUgYXJyYXlcbiAqIEBwYXJhbSBjb21wb25lbnRDb3VudCAtIE51bWJlciBvZiBjb21wb25lbnRzXG4gKiBAcGFyYW0gcmVzaWR1YWwgLSBSZXNpZHVhbCBlcnJvciB0byBkaXN0cmlidXRlXG4gKiBAcGFyYW0gdG9sZXJhbmNlIC0gVG9sZXJhbmNlIGZvciByZXNpZHVhbCBlcnJvclxuICovXG5leHBvcnQgZnVuY3Rpb24gYWRqdXN0V2VpZ2h0c0ZvclJlc2lkdWFsKFxuICBkYXRhOiBGbG9hdDMyQXJyYXksXG4gIG9mZnNldDogbnVtYmVyLFxuICBjb21wb25lbnRDb3VudDogbnVtYmVyLFxuICByZXNpZHVhbDogbnVtYmVyLFxuICB0b2xlcmFuY2U6IG51bWJlclxuKTogdm9pZCB7XG4gIGlmIChjb21wb25lbnRDb3VudCA9PT0gMCB8fCBNYXRoLmFicyhyZXNpZHVhbCkgPD0gdG9sZXJhbmNlKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgY29uc3QgaW5kaWNlcyA9IEFycmF5LmZyb20oeyBsZW5ndGg6IGNvbXBvbmVudENvdW50IH0sIChfLCBpZHgpID0+IGlkeCkuc29ydChcbiAgICAoYSwgYikgPT4gZGF0YVtvZmZzZXQgKyBiXSAtIGRhdGFbb2Zmc2V0ICsgYV1cbiAgKTtcblxuICBsZXQgcmVtYWluaW5nID0gcmVzaWR1YWw7XG4gIGZvciAoY29uc3QgbG9jYWxJbmRleCBvZiBpbmRpY2VzKSB7XG4gICAgaWYgKE1hdGguYWJzKHJlbWFpbmluZykgPD0gdG9sZXJhbmNlKSB7XG4gICAgICBicmVhaztcbiAgICB9XG4gICAgY29uc3QgaWR4ID0gb2Zmc2V0ICsgbG9jYWxJbmRleDtcbiAgICBjb25zdCBiZWZvcmUgPSBkYXRhW2lkeF07XG4gICAgY29uc3QgY2FuZGlkYXRlID0gY2xhbXBXZWlnaHQoYmVmb3JlICsgcmVtYWluaW5nKTtcbiAgICBkYXRhW2lkeF0gPSBjYW5kaWRhdGU7XG4gICAgcmVtYWluaW5nIC09IGNhbmRpZGF0ZSAtIGJlZm9yZTtcbiAgfVxuXG4gIGlmIChNYXRoLmFicyhyZW1haW5pbmcpID4gdG9sZXJhbmNlKSB7XG4gICAgY29uc3QgaWR4ID0gb2Zmc2V0ICsgaW5kaWNlc1swXTtcbiAgICBjb25zdCBiZWZvcmUgPSBkYXRhW2lkeF07XG4gICAgY29uc3QgY2FuZGlkYXRlID0gY2xhbXBXZWlnaHQoYmVmb3JlICsgcmVtYWluaW5nKTtcbiAgICBkYXRhW2lkeF0gPSBjYW5kaWRhdGU7XG4gIH1cbn1cblxuLyoqXG4gKiBDcmVhdGVzIG5vcm1hbGl6ZWQgZmxvYXQgd2VpZ2h0cyBmcm9tIGFuIGFjY2Vzc29yLlxuICpcbiAqIFByb2Nlc3NlcyBza2luIHdlaWdodCBkYXRhIGZyb20gYW4gYWNjZXNzb3IsIHNhbml0aXppbmcgYW5kIG5vcm1hbGl6aW5nXG4gKiB2YWx1ZXMgdG8gZW5zdXJlIHRoZXkgc3VtIHRvIDEuMCBmb3IgZWFjaCBlbGVtZW50LlxuICpcbiAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIHdlaWdodCBkYXRhXG4gKiBAcGFyYW0gY29tcG9uZW50Q291bnQgLSBOdW1iZXIgb2YgY29tcG9uZW50cyBwZXIgZWxlbWVudFxuICogQHBhcmFtIGVsZW1lbnRDb3VudCAtIE51bWJlciBvZiBlbGVtZW50c1xuICogQHBhcmFtIHRyZWF0QXNOb3JtYWxpemVkVW5zaWduZWRJbnQgLSBXaGV0aGVyIHRvIHRyZWF0IHZhbHVlcyBhcyBub3JtYWxpemVkIHVuc2lnbmVkIGludGVnZXJzXG4gKiBAcGFyYW0gbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yIC0gRGVub21pbmF0b3IgZm9yIG5vcm1hbGl6YXRpb25cbiAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIG5vcm1hbGl6ZWQgZmxvYXQgZGF0YSBhbmQgbXV0YXRpb24gZmxhZ1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlTm9ybWFsaXplZEZsb2F0V2VpZ2h0cyhcbiAgYWNjZXNzb3I6IEFjY2Vzc29yLFxuICBjb21wb25lbnRDb3VudDogbnVtYmVyLFxuICBlbGVtZW50Q291bnQ6IG51bWJlcixcbiAgdHJlYXRBc05vcm1hbGl6ZWRVbnNpZ25lZEludDogYm9vbGVhbixcbiAgbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yOiBudW1iZXJcbik6IHsgZGF0YTogRmxvYXQzMkFycmF5OyBtdXRhdGVkOiBib29sZWFuIH0ge1xuICBjb25zdCBmbG9hdERhdGEgPSBuZXcgRmxvYXQzMkFycmF5KGVsZW1lbnRDb3VudCAqIGNvbXBvbmVudENvdW50KTtcbiAgbGV0IG11dGF0ZWQgPSBmYWxzZTtcblxuICBmb3IgKGxldCBlbGVtZW50SW5kZXggPSAwOyBlbGVtZW50SW5kZXggPCBlbGVtZW50Q291bnQ7IGVsZW1lbnRJbmRleCsrKSB7XG4gICAgY29uc3QgYmFzZUluZGV4ID0gZWxlbWVudEluZGV4ICogY29tcG9uZW50Q291bnQ7XG4gICAgY29uc3QgZWxlbWVudE11dGF0ZWQgPSBwcm9jZXNzU2tpbldlaWdodEVsZW1lbnQoXG4gICAgICBhY2Nlc3NvcixcbiAgICAgIGVsZW1lbnRJbmRleCxcbiAgICAgIGJhc2VJbmRleCxcbiAgICAgIGNvbXBvbmVudENvdW50LFxuICAgICAgdHJlYXRBc05vcm1hbGl6ZWRVbnNpZ25lZEludCxcbiAgICAgIG5vcm1hbGl6YXRpb25EZW5vbWluYXRvcixcbiAgICAgIGZsb2F0RGF0YVxuICAgICk7XG4gICAgaWYgKGVsZW1lbnRNdXRhdGVkKSB7XG4gICAgICBtdXRhdGVkID0gdHJ1ZTtcbiAgICB9XG4gIH1cblxuICByZXR1cm4geyBkYXRhOiBmbG9hdERhdGEsIG11dGF0ZWQgfTtcbn1cblxuLyoqXG4gKiBDb252ZXJ0cyBub3JtYWxpemVkIGZsb2F0IHdlaWdodHMgdG8gdW5zaWduZWQgaW50ZWdlciBmb3JtYXQuXG4gKlxuICogU2NhbGVzIG5vcm1hbGl6ZWQgZmxvYXQgd2VpZ2h0cyB0byB0aGUgYXBwcm9wcmlhdGUgdW5zaWduZWQgaW50ZWdlciByYW5nZVxuICogYmFzZWQgb24gdGhlIGNvbXBvbmVudCB0eXBlLCBlbnN1cmluZyBwcm9wZXIgcXVhbnRpemF0aW9uLlxuICpcbiAqIEBwYXJhbSBmbG9hdERhdGEgLSBGbG9hdDMyQXJyYXkgY29udGFpbmluZyBub3JtYWxpemVkIHdlaWdodCBkYXRhXG4gKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgb3JpZ2luYWwgYWNjZXNzb3JcbiAqIEBwYXJhbSBjb21wb25lbnRDb3VudCAtIE51bWJlciBvZiBjb21wb25lbnRzIHBlciBlbGVtZW50XG4gKiBAcGFyYW0gZWxlbWVudENvdW50IC0gTnVtYmVyIG9mIGVsZW1lbnRzXG4gKiBAcGFyYW0gbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yIC0gRGVub21pbmF0b3IgZm9yIG5vcm1hbGl6YXRpb25cbiAqIEByZXR1cm5zIE5ldyBhY2Nlc3NvciB3aXRoIHVuc2lnbmVkIGludGVnZXIgd2VpZ2h0c1xuICovXG5leHBvcnQgZnVuY3Rpb24gY29udmVydE5vcm1hbGl6ZWRXZWlnaHRzVG9VbnNpZ25lZChcbiAgZmxvYXREYXRhOiBGbG9hdDMyQXJyYXksXG4gIGFjY2Vzc29yOiBBY2Nlc3NvcixcbiAgY29tcG9uZW50Q291bnQ6IG51bWJlcixcbiAgZWxlbWVudENvdW50OiBudW1iZXIsXG4gIG5vcm1hbGl6YXRpb25EZW5vbWluYXRvcjogbnVtYmVyXG4pOiBBY2Nlc3NvciB7XG4gIGNvbnN0IHR5cGVkQXJyYXkgPSBjcmVhdGVVbnNpZ25lZFR5cGVkQXJyYXkoYWNjZXNzb3IuY29tcG9uZW50VHlwZSwgZmxvYXREYXRhLmxlbmd0aCk7XG4gIGNvbnN0IG1heFZhbHVlID0gbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yO1xuXG4gIGZvciAobGV0IGVsZW1lbnRJbmRleCA9IDA7IGVsZW1lbnRJbmRleCA8IGVsZW1lbnRDb3VudDsgZWxlbWVudEluZGV4KyspIHtcbiAgICBjb25zdCBiYXNlSW5kZXggPSBlbGVtZW50SW5kZXggKiBjb21wb25lbnRDb3VudDtcbiAgICBzY2FsZVNraW5XZWlnaHRFbGVtZW50VG9VbnNpZ25lZChmbG9hdERhdGEsIGJhc2VJbmRleCwgY29tcG9uZW50Q291bnQsIHR5cGVkQXJyYXksIG1heFZhbHVlKTtcbiAgfVxuXG4gIHJldHVybiBjcmVhdGVBY2Nlc3NvckZyb21XZWlnaHRzVHlwZWRBcnJheSh0eXBlZEFycmF5LCBhY2Nlc3NvciwgYWNjZXNzb3IuY29tcG9uZW50VHlwZSwgdHJ1ZSk7XG59XG5cbi8qKlxuICogQ3JlYXRlcyBhbiBBY2Nlc3NvciBmcm9tIGEgd2VpZ2h0IHR5cGVkIGFycmF5LlxuICpcbiAqIENvbnN0cnVjdHMgYSBuZXcgQWNjZXNzb3Igd2l0aCB0aGUgcHJvdmlkZWQgdHlwZWQgYXJyYXkgZGF0YSwgY3JlYXRpbmdcbiAqIHRoZSBuZWNlc3NhcnkgQnVmZmVyIGFuZCBCdWZmZXJWaWV3IHN0cnVjdHVyZXMuXG4gKlxuICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyB3ZWlnaHQgZGF0YVxuICogQHBhcmFtIGJhc2VBY2Nlc3NvciAtIFRoZSBiYXNlIGFjY2Vzc29yIHRvIGNvcHkgcHJvcGVydGllcyBmcm9tXG4gKiBAcGFyYW0gY29tcG9uZW50VHlwZSAtIFRoZSBjb21wb25lbnQgdHlwZSBmb3IgdGhlIG5ldyBhY2Nlc3NvclxuICogQHBhcmFtIG5vcm1hbGl6ZWQgLSBXaGV0aGVyIHRoZSBhY2Nlc3NvciB2YWx1ZXMgYXJlIG5vcm1hbGl6ZWRcbiAqIEByZXR1cm5zIE5ldyBBY2Nlc3NvciBpbnN0YW5jZVxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlQWNjZXNzb3JGcm9tV2VpZ2h0c1R5cGVkQXJyYXkoXG4gIHR5cGVkQXJyYXk6IFdlaWdodFR5cGVkQXJyYXksXG4gIGJhc2VBY2Nlc3NvcjogQWNjZXNzb3IsXG4gIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtLFxuICBub3JtYWxpemVkOiBib29sZWFuXG4pOiBBY2Nlc3NvciB7XG4gIGNvbnN0IGFycmF5QnVmZmVyID0gdHlwZWRBcnJheS5idWZmZXIgYXMgQXJyYXlCdWZmZXI7XG4gIGNvbnN0IGJ1ZmZlciA9IG5ldyBCdWZmZXIoe1xuICAgIGJ5dGVMZW5ndGg6IGFycmF5QnVmZmVyLmJ5dGVMZW5ndGgsXG4gICAgYnVmZmVyOiBhcnJheUJ1ZmZlcixcbiAgICBuYW1lOiAnTm9ybWFsaXplZFNraW5XZWlnaHRzQnVmZmVyJyxcbiAgICBieXRlQWxpZ246IDQsXG4gICAgYnVmZmVyVXNhZ2U6IEJ1ZmZlclVzZS5DUFVHZW5lcmljLFxuICAgIGluZGV4T2ZUaGVCdWZmZXJVc2FnZTogMCxcbiAgfSk7XG4gIGNvbnN0IGJ1ZmZlclZpZXcgPSBuZXcgQnVmZmVyVmlldyh7XG4gICAgYnVmZmVyLFxuICAgIGJ5dGVPZmZzZXRJbkJ1ZmZlcjogMCxcbiAgICBkZWZhdWx0Qnl0ZVN0cmlkZTogMCxcbiAgICBieXRlTGVuZ3RoOiBhcnJheUJ1ZmZlci5ieXRlTGVuZ3RoLFxuICAgIHJhdzogYXJyYXlCdWZmZXIsXG4gIH0pO1xuXG4gIGNvbnN0IG5ld0FjY2Vzc29yID0gbmV3IEFjY2Vzc29yKHtcbiAgICBidWZmZXJWaWV3LFxuICAgIGJ5dGVPZmZzZXRJbkJ1ZmZlclZpZXc6IDAsXG4gICAgY29tcG9zaXRpb25UeXBlOiBiYXNlQWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLFxuICAgIGNvbXBvbmVudFR5cGUsXG4gICAgYnl0ZVN0cmlkZTogMCxcbiAgICBjb3VudDogYmFzZUFjY2Vzc29yLmVsZW1lbnRDb3VudCxcbiAgICByYXc6IGFycmF5QnVmZmVyLFxuICAgIGFycmF5TGVuZ3RoOiAxLFxuICAgIG5vcm1hbGl6ZWQsXG4gIH0pO1xuXG4gIHJldHVybiBuZXdBY2Nlc3Nvcjtcbn1cblxuLyoqXG4gKiBGaW5kcyB0aGUgcHJpbWFyeSB0ZXh0dXJlIGNvb3JkaW5hdGUgYWNjZXNzb3IgZnJvbSBhIHByaW1pdGl2ZS5cbiAqXG4gKiBTZWFyY2hlcyBmb3IgdGhlIGZpcnN0IFRFWENPT1JEIGF0dHJpYnV0ZSBpbiB0aGUgcHJpbWl0aXZlJ3Mgc2VtYW50aWNzLlxuICpcbiAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIHNlYXJjaFxuICogQHJldHVybnMgVGhlIHByaW1hcnkgdGV4dHVyZSBjb29yZGluYXRlIGFjY2Vzc29yIG9yIHVuZGVmaW5lZCBpZiBub3QgZm91bmRcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGZpbmRQcmltYXJ5VGV4Y29vcmRBY2Nlc3NvcihwcmltaXRpdmU6IFByaW1pdGl2ZSk6IEFjY2Vzc29yIHwgdW5kZWZpbmVkIHtcbiAgY29uc3Qgc2VtYW50aWNzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcztcbiAgZm9yIChjb25zdCBzZW1hbnRpYyBvZiBzZW1hbnRpY3MpIHtcbiAgICBpZiAoc2VtYW50aWMuc3RhcnRzV2l0aCgnVEVYQ09PUkRfJykpIHtcbiAgICAgIHJldHVybiBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKHNlbWFudGljIGFzIFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZykgPz8gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuICByZXR1cm4gdW5kZWZpbmVkO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgYSB0ZW1wb3JhcnkgVmVjNCBhY2Nlc3NvciBmb3IgdGFuZ2VudCBjYWxjdWxhdGlvbnMuXG4gKlxuICogQ3JlYXRlcyBhIHRlbXBvcmFyeSBidWZmZXIsIGJ1ZmZlciB2aWV3LCBhbmQgYWNjZXNzb3IgZm9yIHN0b3JpbmdcbiAqIFZlYzQgdGFuZ2VudCBkYXRhIGR1cmluZyBleHBvcnQgcHJvY2Vzc2luZy5cbiAqXG4gKiBAcGFyYW0gY291bnQgLSBOdW1iZXIgb2YgZWxlbWVudHMgaW4gdGhlIGFjY2Vzc29yXG4gKiBAcmV0dXJucyBOZXcgQWNjZXNzb3IgaW5zdGFuY2Ugd2l0aCBWZWM0IGNvbXBvc2l0aW9uIHR5cGVcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZVRlbXBvcmFyeVZlYzRBY2Nlc3Nvcihjb3VudDogbnVtYmVyKTogQWNjZXNzb3Ige1xuICBjb25zdCBieXRlTGVuZ3RoID0gY291bnQgKiA0ICogNDtcbiAgY29uc3QgYnVmZmVyID0gbmV3IEJ1ZmZlcih7XG4gICAgYnl0ZUxlbmd0aCxcbiAgICBidWZmZXI6IG5ldyBBcnJheUJ1ZmZlcihieXRlTGVuZ3RoKSxcbiAgICBuYW1lOiAnR2x0ZjJFeHBvcnRlcl9UYW5nZW50JyxcbiAgICBieXRlQWxpZ246IDQsXG4gICAgYnVmZmVyVXNhZ2U6IEJ1ZmZlclVzZS5DUFVHZW5lcmljLFxuICAgIGluZGV4T2ZUaGVCdWZmZXJVc2FnZTogMCxcbiAgfSk7XG4gIGNvbnN0IGJ1ZmZlclZpZXcgPSBidWZmZXJcbiAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogYnl0ZUxlbmd0aCxcbiAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgfSlcbiAgICAudW53cmFwRm9yY2UoKTtcblxuICByZXR1cm4gYnVmZmVyVmlld1xuICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuVmVjNCxcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICBjb3VudCxcbiAgICB9KVxuICAgIC51bndyYXBGb3JjZSgpO1xufVxuXG4vKipcbiAqIE5vcm1hbGl6ZXMgbm9ybWFsIHZlY3RvcnMgaW4gYW4gYWNjZXNzb3IuXG4gKlxuICogUmVhZHMgbm9ybWFsIGRhdGEgZnJvbSB0aGUgYWNjZXNzb3IsIG5vcm1hbGl6ZXMgZWFjaCB2ZWN0b3IgdG8gdW5pdCBsZW5ndGgsXG4gKiBhbmQgY3JlYXRlcyBhIG5ldyBhY2Nlc3NvciB3aXRoIHRoZSBub3JtYWxpemVkIGRhdGEuXG4gKlxuICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgbm9ybWFsIGRhdGFcbiAqIEByZXR1cm5zIE5ldyBBY2Nlc3NvciB3aXRoIG5vcm1hbGl6ZWQgbm9ybWFsIHZlY3RvcnNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZU5vcm1hbHMoYWNjZXNzb3I6IEFjY2Vzc29yKTogQWNjZXNzb3Ige1xuICBjb25zdCBjb21wb25lbnRDb3VudCA9IGFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKTtcbiAgY29uc3QgZWxlbWVudENvdW50ID0gYWNjZXNzb3IuZWxlbWVudENvdW50O1xuXG4gIC8vIFJlYWQgdGhlIG5vcm1hbCBkYXRhXG4gIGNvbnN0IG5vcm1hbERhdGEgPSBuZXcgRmxvYXQzMkFycmF5KGVsZW1lbnRDb3VudCAqIGNvbXBvbmVudENvdW50KTtcbiAgaWYgKGNvbXBvbmVudENvdW50ID09PSAzKSB7XG4gICAgLy8gVkVDM1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZWxlbWVudENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHZlYyA9IGFjY2Vzc29yLmdldFZlYzMoaSwge30pO1xuICAgICAgbm9ybWFsRGF0YVtpICogMyArIDBdID0gdmVjLng7XG4gICAgICBub3JtYWxEYXRhW2kgKiAzICsgMV0gPSB2ZWMueTtcbiAgICAgIG5vcm1hbERhdGFbaSAqIDMgKyAyXSA9IHZlYy56O1xuICAgIH1cbiAgfSBlbHNlIGlmIChjb21wb25lbnRDb3VudCA9PT0gMikge1xuICAgIC8vIFZFQzJcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVsZW1lbnRDb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCB2ZWMgPSBhY2Nlc3Nvci5nZXRWZWMyKGksIHt9KTtcbiAgICAgIG5vcm1hbERhdGFbaSAqIDIgKyAwXSA9IHZlYy54O1xuICAgICAgbm9ybWFsRGF0YVtpICogMiArIDFdID0gdmVjLnk7XG4gICAgfVxuICB9IGVsc2UgaWYgKGNvbXBvbmVudENvdW50ID09PSA0KSB7XG4gICAgLy8gVkVDNFxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZWxlbWVudENvdW50OyBpKyspIHtcbiAgICAgIGNvbnN0IHZlYyA9IGFjY2Vzc29yLmdldFZlYzQoaSwge30pO1xuICAgICAgbm9ybWFsRGF0YVtpICogNCArIDBdID0gdmVjLng7XG4gICAgICBub3JtYWxEYXRhW2kgKiA0ICsgMV0gPSB2ZWMueTtcbiAgICAgIG5vcm1hbERhdGFbaSAqIDQgKyAyXSA9IHZlYy56O1xuICAgICAgbm9ybWFsRGF0YVtpICogNCArIDNdID0gdmVjLnc7XG4gICAgfVxuICB9IGVsc2Uge1xuICAgIC8vIEZhbGxiYWNrOiBzY2FsYXJcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVsZW1lbnRDb3VudDsgaSsrKSB7XG4gICAgICBub3JtYWxEYXRhW2ldID0gYWNjZXNzb3IuZ2V0U2NhbGFyKGksIHt9KTtcbiAgICB9XG4gIH1cblxuICAvLyBOb3JtYWxpemUgZWFjaCBub3JtYWwgdmVjdG9yXG4gIGZvciAobGV0IGkgPSAwOyBpIDwgZWxlbWVudENvdW50OyBpKyspIHtcbiAgICBjb25zdCBvZmZzZXQgPSBpICogY29tcG9uZW50Q291bnQ7XG4gICAgbGV0IGxlbmd0aCA9IDA7XG5cbiAgICAvLyBDYWxjdWxhdGUgbGVuZ3RoXG4gICAgZm9yIChsZXQgaiA9IDA7IGogPCBjb21wb25lbnRDb3VudDsgaisrKSB7XG4gICAgICBjb25zdCB2YWx1ZSA9IG5vcm1hbERhdGFbb2Zmc2V0ICsgal07XG4gICAgICBsZW5ndGggKz0gdmFsdWUgKiB2YWx1ZTtcbiAgICB9XG4gICAgbGVuZ3RoID0gTWF0aC5zcXJ0KGxlbmd0aCk7XG5cbiAgICAvLyBOb3JtYWxpemUgaWYgbGVuZ3RoIGlzIG5vdCB6ZXJvXG4gICAgaWYgKGxlbmd0aCA+IDApIHtcbiAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgY29tcG9uZW50Q291bnQ7IGorKykge1xuICAgICAgICBub3JtYWxEYXRhW29mZnNldCArIGpdIC89IGxlbmd0aDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvLyBDcmVhdGUgbmV3IGJ1ZmZlciBhbmQgYnVmZmVyIHZpZXcgd2l0aCBub3JtYWxpemVkIGRhdGFcbiAgY29uc3QgYXJyYXlCdWZmZXIgPSBub3JtYWxEYXRhLmJ1ZmZlcjtcbiAgY29uc3QgbmV3QnVmZmVyID0gbmV3IEJ1ZmZlcih7XG4gICAgYnl0ZUxlbmd0aDogYXJyYXlCdWZmZXIuYnl0ZUxlbmd0aCxcbiAgICBidWZmZXI6IGFycmF5QnVmZmVyLFxuICAgIG5hbWU6ICdOb3JtYWxpemVkTm9ybWFsc0J1ZmZlcicsXG4gICAgYnl0ZUFsaWduOiA0LFxuICAgIGJ1ZmZlclVzYWdlOiBCdWZmZXJVc2UuQ1BVR2VuZXJpYyxcbiAgICBpbmRleE9mVGhlQnVmZmVyVXNhZ2U6IDAsXG4gIH0pO1xuICBjb25zdCBuZXdCdWZmZXJWaWV3ID0gbmV3IEJ1ZmZlclZpZXcoe1xuICAgIGJ1ZmZlcjogbmV3QnVmZmVyLFxuICAgIGJ5dGVPZmZzZXRJbkJ1ZmZlcjogMCxcbiAgICBkZWZhdWx0Qnl0ZVN0cmlkZTogMCxcbiAgICBieXRlTGVuZ3RoOiBub3JtYWxEYXRhLmJ5dGVMZW5ndGgsXG4gICAgcmF3OiBhcnJheUJ1ZmZlcixcbiAgfSk7XG5cbiAgLy8gQ3JlYXRlIG5ldyBhY2Nlc3NvciB3aXRoIHRoZSBzYW1lIHByb3BlcnRpZXMgYnV0IGRpZmZlcmVudCBkYXRhXG4gIGNvbnN0IG5ld0FjY2Vzc29yID0gbmV3IEFjY2Vzc29yKHtcbiAgICBidWZmZXJWaWV3OiBuZXdCdWZmZXJWaWV3LFxuICAgIGJ5dGVPZmZzZXRJbkJ1ZmZlclZpZXc6IDAsXG4gICAgY29tcG9zaXRpb25UeXBlOiBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUsXG4gICAgY29tcG9uZW50VHlwZTogYWNjZXNzb3IuY29tcG9uZW50VHlwZSxcbiAgICBieXRlU3RyaWRlOiAwLFxuICAgIGNvdW50OiBlbGVtZW50Q291bnQsXG4gICAgcmF3OiBhcnJheUJ1ZmZlcixcbiAgICBhcnJheUxlbmd0aDogMSxcbiAgICBub3JtYWxpemVkOiBmYWxzZSxcbiAgfSk7XG5cbiAgcmV0dXJuIG5ld0FjY2Vzc29yO1xufVxuXG4vKipcbiAqIE5vcm1hbGl6ZXMgc2tpbiB3ZWlnaHRzIGluIGFuIGFjY2Vzc29yLlxuICpcbiAqIFByb2Nlc3NlcyBza2luIHdlaWdodCBkYXRhIHRvIGVuc3VyZSB2YWx1ZXMgYXJlIHByb3Blcmx5IG5vcm1hbGl6ZWQsXG4gKiBzYW5pdGl6ZWQsIGFuZCBjb252ZXJ0ZWQgdG8gdGhlIGFwcHJvcHJpYXRlIGZvcm1hdC5cbiAqXG4gKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBza2luIHdlaWdodCBkYXRhXG4gKiBAcmV0dXJucyBOZXcgQWNjZXNzb3Igd2l0aCBub3JtYWxpemVkIHNraW4gd2VpZ2h0cywgb3Igb3JpZ2luYWwgaWYgdW5jaGFuZ2VkXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVTa2luV2VpZ2h0cyhhY2Nlc3NvcjogQWNjZXNzb3IpOiBBY2Nlc3NvciB7XG4gIGNvbnN0IGNvbXBvbmVudENvdW50ID0gYWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLmdldE51bWJlck9mQ29tcG9uZW50cygpO1xuICBjb25zdCBlbGVtZW50Q291bnQgPSBhY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gIGlmIChjb21wb25lbnRDb3VudCA9PT0gMCB8fCBlbGVtZW50Q291bnQgPT09IDApIHtcbiAgICByZXR1cm4gYWNjZXNzb3I7XG4gIH1cblxuICBjb25zdCB0cmVhdEFzTm9ybWFsaXplZFVuc2lnbmVkSW50ID1cbiAgICBhY2Nlc3Nvci5ub3JtYWxpemVkICYmXG4gICAgKGFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlIHx8XG4gICAgICBhY2Nlc3Nvci5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkU2hvcnQgfHxcbiAgICAgIGFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRJbnQpO1xuXG4gIGNvbnN0IG5vcm1hbGl6YXRpb25EZW5vbWluYXRvciA9IHRyZWF0QXNOb3JtYWxpemVkVW5zaWduZWRJbnRcbiAgICA/IGdldE5vcm1hbGl6ZWRVbnNpZ25lZENvbXBvbmVudE1heChhY2Nlc3Nvci5jb21wb25lbnRUeXBlKVxuICAgIDogMTtcblxuICBjb25zdCBub3JtYWxpemF0aW9uUmVzdWx0ID0gY3JlYXRlTm9ybWFsaXplZEZsb2F0V2VpZ2h0cyhcbiAgICBhY2Nlc3NvcixcbiAgICBjb21wb25lbnRDb3VudCxcbiAgICBlbGVtZW50Q291bnQsXG4gICAgdHJlYXRBc05vcm1hbGl6ZWRVbnNpZ25lZEludCxcbiAgICBub3JtYWxpemF0aW9uRGVub21pbmF0b3JcbiAgKTtcblxuICBpZiAoIW5vcm1hbGl6YXRpb25SZXN1bHQubXV0YXRlZCkge1xuICAgIHJldHVybiBhY2Nlc3NvcjtcbiAgfVxuXG4gIGlmICh0cmVhdEFzTm9ybWFsaXplZFVuc2lnbmVkSW50KSB7XG4gICAgcmV0dXJuIGNvbnZlcnROb3JtYWxpemVkV2VpZ2h0c1RvVW5zaWduZWQoXG4gICAgICBub3JtYWxpemF0aW9uUmVzdWx0LmRhdGEsXG4gICAgICBhY2Nlc3NvcixcbiAgICAgIGNvbXBvbmVudENvdW50LFxuICAgICAgZWxlbWVudENvdW50LFxuICAgICAgbm9ybWFsaXphdGlvbkRlbm9taW5hdG9yXG4gICAgKTtcbiAgfVxuXG4gIGNvbnN0IGNvbXBvbmVudFR5cGVGb3JGbG9hdCA9IGFjY2Vzc29yLmNvbXBvbmVudFR5cGUuaXNGbG9hdGluZ1BvaW50KCkgPyBhY2Nlc3Nvci5jb21wb25lbnRUeXBlIDogQ29tcG9uZW50VHlwZS5GbG9hdDtcbiAgY29uc3Qgbm9ybWFsaXplZEZsYWdGb3JGbG9hdCA9IGNvbXBvbmVudFR5cGVGb3JGbG9hdCA9PT0gYWNjZXNzb3IuY29tcG9uZW50VHlwZSA/IGFjY2Vzc29yLm5vcm1hbGl6ZWQgOiBmYWxzZTtcbiAgcmV0dXJuIGNyZWF0ZUFjY2Vzc29yRnJvbVdlaWdodHNUeXBlZEFycmF5KFxuICAgIG5vcm1hbGl6YXRpb25SZXN1bHQuZGF0YSxcbiAgICBhY2Nlc3NvcixcbiAgICBjb21wb25lbnRUeXBlRm9yRmxvYXQsXG4gICAgbm9ybWFsaXplZEZsYWdGb3JGbG9hdFxuICApO1xufVxuXG4vKipcbiAqIENyZWF0ZXMgQnVmZmVyVmlldyBhbmQgQWNjZXNzb3IgZm9yIGFuaW1hdGlvbiBpbnB1dCAodGltZSkgZGF0YS5cbiAqXG4gKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50XG4gKiBAcGFyYW0gc2FtcGxlciAtIFRoZSBhbmltYXRpb24gc2FtcGxlciBjb250YWluaW5nIGlucHV0IGRhdGFcbiAqIEBwYXJhbSBidWZmZXJJZHggLSBJbmRleCBvZiB0aGUgdGFyZ2V0IGJ1ZmZlclxuICogQHBhcmFtIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQgLSBDdXJyZW50IGFjY3VtdWxhdGVkIGJ5dGUgbGVuZ3RoXG4gKiBAcmV0dXJucyBPYmplY3QgY29udGFpbmluZyBhY2Nlc3NvciBpbmRleCBhbmQgdXBkYXRlZCBieXRlIGxlbmd0aFxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlR2x0ZjJCdWZmZXJWaWV3QW5kR2x0ZjJBY2Nlc3NvckZvcklucHV0KFxuICBqc29uOiBHbHRmMkV4LFxuICBzYW1wbGVyOiBBbmltYXRpb25TYW1wbGVyLFxuICBidWZmZXJJZHg6IEluZGV4LFxuICBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkOiBCeXRlXG4pOiB7XG4gIGlucHV0QWNjZXNzb3JJZHg6IEluZGV4O1xuICBpbnB1dEJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQ6IEJ5dGU7XG59IHtcbiAgY29uc3QgY29tcG9uZW50VHlwZSA9IENvbXBvbmVudFR5cGUuZnJvbVR5cGVkQXJyYXkoXG4gICAgQXJyYXlCdWZmZXIuaXNWaWV3KHNhbXBsZXIuaW5wdXQpID8gc2FtcGxlci5pbnB1dCA6IG5ldyBGbG9hdDMyQXJyYXkoc2FtcGxlci5pbnB1dClcbiAgKTtcbiAgY29uc3QgYWNjZXNzb3JDb3VudCA9IHNhbXBsZXIuaW5wdXQubGVuZ3RoO1xuICAvLyBjcmVhdGUgYSBHbHRmMkJ1ZmZlclZpZXdcbiAgY29uc3QgZ2x0ZjJCdWZmZXJWaWV3OiBHbHRmMkJ1ZmZlclZpZXdFeCA9IGNyZWF0ZUdsdGYyQnVmZmVyVmlld0ZvckFuaW1hdGlvbih7XG4gICAgYnVmZmVySWR4LFxuICAgIGJ1ZmZlclZpZXdCeXRlT2Zmc2V0OiBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkLFxuICAgIGFjY2Vzc29yQnl0ZU9mZnNldDogMCxcbiAgICBhY2Nlc3NvckNvdW50LFxuICAgIGJ1ZmZlclZpZXdCeXRlU3RyaWRlOiBDb21wb25lbnRUeXBlLkZsb2F0LmdldFNpemVJbkJ5dGVzKCksXG4gICAgY29tcG9uZW50VHlwZSxcbiAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgdWludDhBcnJheTogbmV3IFVpbnQ4QXJyYXkoXG4gICAgICBBcnJheUJ1ZmZlci5pc1ZpZXcoc2FtcGxlci5pbnB1dCkgPyBzYW1wbGVyLmlucHV0LmJ1ZmZlciA6IG5ldyBGbG9hdDMyQXJyYXkoc2FtcGxlci5pbnB1dCkuYnVmZmVyXG4gICAgKSxcbiAgfSk7XG4gIGpzb24uYnVmZmVyVmlld3MucHVzaChnbHRmMkJ1ZmZlclZpZXcpO1xuXG4gIC8vIGNyZWF0ZSBhIEdsdGYyQWNjZXNzb3JcbiAgY29uc3QgZ2x0ZjJBY2Nlc3NvcjogR2x0ZjJBY2Nlc3NvckV4ID0gY3JlYXRlR2x0ZjJBY2Nlc3NvckZvckFuaW1hdGlvbih7XG4gICAgYnVmZmVyVmlld0lkeDoganNvbi5idWZmZXJWaWV3cy5pbmRleE9mKGdsdGYyQnVmZmVyVmlldyksXG4gICAgYWNjZXNzb3JCeXRlT2Zmc2V0OiAwLFxuICAgIGNvbXBvbmVudFR5cGUsXG4gICAgY291bnQ6IGFjY2Vzc29yQ291bnQsXG4gICAgY29tcG9zaXRpb25UeXBlOiBDb21wb3NpdGlvblR5cGUuU2NhbGFyLFxuICAgIG1pbjogW3NhbXBsZXIuaW5wdXRbMF1dLFxuICAgIG1heDogW3NhbXBsZXIuaW5wdXRbc2FtcGxlci5pbnB1dC5sZW5ndGggLSAxXV0sXG4gIH0pO1xuICBqc29uLmFjY2Vzc29ycy5wdXNoKGdsdGYyQWNjZXNzb3IpO1xuXG4gIC8vIHJlZ2lzdGVyXG4gIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQgPSBhbGlnbkJ1ZmZlclZpZXdCeXRlTGVuZ3RoKGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQsIGdsdGYyQnVmZmVyVmlldyk7XG4gIGNvbnN0IGlucHV0QWNjZXNzb3JJZHggPSBqc29uLmFjY2Vzc29ycy5pbmRleE9mKGdsdGYyQWNjZXNzb3IpO1xuICByZXR1cm4ge1xuICAgIGlucHV0QWNjZXNzb3JJZHgsXG4gICAgaW5wdXRCdWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkOiBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkLFxuICB9O1xufVxuXG4vKipcbiAqIENyZWF0ZXMgQnVmZmVyVmlldyBhbmQgQWNjZXNzb3IgZm9yIGFuaW1hdGlvbiBvdXRwdXQgKHZhbHVlKSBkYXRhLlxuICpcbiAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnRcbiAqIEBwYXJhbSBzYW1wbGVyIC0gVGhlIGFuaW1hdGlvbiBzYW1wbGVyIGNvbnRhaW5pbmcgb3V0cHV0IGRhdGFcbiAqIEBwYXJhbSBwYXRoTmFtZSAtIFRoZSBhbmltYXRpb24gcGF0aCBuYW1lXG4gKiBAcGFyYW0gYnVmZmVySWR4IC0gSW5kZXggb2YgdGhlIHRhcmdldCBidWZmZXJcbiAqIEBwYXJhbSBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkIC0gQ3VycmVudCBhY2N1bXVsYXRlZCBieXRlIGxlbmd0aFxuICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgYWNjZXNzb3IgaW5kZXggYW5kIHVwZGF0ZWQgYnl0ZSBsZW5ndGhcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUdsdGYyQnVmZmVyVmlld0FuZEdsdGYyQWNjZXNzb3JGb3JPdXRwdXQoXG4gIGpzb246IEdsdGYyRXgsXG4gIHNhbXBsZXI6IEFuaW1hdGlvblNhbXBsZXIsXG4gIHBhdGhOYW1lOiBBbmltYXRpb25QYXRoTmFtZSxcbiAgYnVmZmVySWR4OiBJbmRleCxcbiAgYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZDogQnl0ZVxuKToge1xuICBvdXRwdXRBY2Nlc3NvcklkeDogSW5kZXg7XG4gIG91dHB1dEJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQ6IEJ5dGU7XG59IHtcbiAgY29uc3QgY29tcG9uZW50VHlwZSA9IENvbXBvbmVudFR5cGUuZnJvbVR5cGVkQXJyYXkoXG4gICAgQXJyYXlCdWZmZXIuaXNWaWV3KHNhbXBsZXIub3V0cHV0KSA/IHNhbXBsZXIub3V0cHV0IDogbmV3IEZsb2F0MzJBcnJheShzYW1wbGVyLm91dHB1dClcbiAgKTtcblxuICBjb25zdCBjb21wb3NpdGlvblR5cGUgPVxuICAgIHBhdGhOYW1lID09PSAnd2VpZ2h0cydcbiAgICAgID8gQ29tcG9zaXRpb25UeXBlLlNjYWxhclxuICAgICAgOiBDb21wb3NpdGlvblR5cGUudG9HbHRmMkFuaW1hdGlvbkFjY2Vzc29yQ29tcG9zaXRpb25UeXBlKHNhbXBsZXIub3V0cHV0Q29tcG9uZW50Tik7XG4gIGNvbnN0IGFjY2Vzc29yQ291bnQgPVxuICAgIHBhdGhOYW1lID09PSAnd2VpZ2h0cycgPyBzYW1wbGVyLm91dHB1dC5sZW5ndGggOiBzYW1wbGVyLm91dHB1dC5sZW5ndGggLyBzYW1wbGVyLm91dHB1dENvbXBvbmVudE47XG5cbiAgLy8gY3JlYXRlIGEgR2x0ZjJCdWZmZXJWaWV3XG4gIGNvbnN0IGdsdGYyQnVmZmVyVmlldyA9IGNyZWF0ZUdsdGYyQnVmZmVyVmlld0ZvckFuaW1hdGlvbih7XG4gICAgYnVmZmVySWR4LFxuICAgIGJ1ZmZlclZpZXdCeXRlT2Zmc2V0OiBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkLFxuICAgIGFjY2Vzc29yQnl0ZU9mZnNldDogMCxcbiAgICBhY2Nlc3NvckNvdW50LFxuICAgIGJ1ZmZlclZpZXdCeXRlU3RyaWRlOiBjb21wb25lbnRUeXBlLmdldFNpemVJbkJ5dGVzKCkgKiBzYW1wbGVyLm91dHB1dENvbXBvbmVudE4sXG4gICAgY29tcG9uZW50VHlwZSxcbiAgICBjb21wb3NpdGlvblR5cGUsXG4gICAgdWludDhBcnJheTogbmV3IFVpbnQ4QXJyYXkoXG4gICAgICBBcnJheUJ1ZmZlci5pc1ZpZXcoc2FtcGxlci5vdXRwdXQpID8gc2FtcGxlci5vdXRwdXQuYnVmZmVyIDogbmV3IEZsb2F0MzJBcnJheShzYW1wbGVyLm91dHB1dCkuYnVmZmVyXG4gICAgKSxcbiAgfSk7XG4gIGpzb24uYnVmZmVyVmlld3MucHVzaChnbHRmMkJ1ZmZlclZpZXcpO1xuXG4gIC8vIGNyZWF0ZSBhIEdsdGYyQWNjZXNzb3JcbiAgY29uc3QgZ2x0ZjJBY2Nlc3NvcjogR2x0ZjJBY2Nlc3NvckV4ID0gY3JlYXRlR2x0ZjJBY2Nlc3NvckZvckFuaW1hdGlvbih7XG4gICAgYnVmZmVyVmlld0lkeDoganNvbi5idWZmZXJWaWV3cy5pbmRleE9mKGdsdGYyQnVmZmVyVmlldyksXG4gICAgYWNjZXNzb3JCeXRlT2Zmc2V0OiAwLFxuICAgIGNvbXBvbmVudFR5cGUsXG4gICAgY291bnQ6IGFjY2Vzc29yQ291bnQsXG4gICAgY29tcG9zaXRpb25UeXBlLFxuICB9KTtcbiAganNvbi5hY2Nlc3NvcnMucHVzaChnbHRmMkFjY2Vzc29yKTtcblxuICAvLyByZWdpc3RlclxuICBidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkID0gYWxpZ25CdWZmZXJWaWV3Qnl0ZUxlbmd0aChidWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkLCBnbHRmMkJ1ZmZlclZpZXcpO1xuICBjb25zdCBvdXRwdXRBY2Nlc3NvcklkeCA9IGpzb24uYWNjZXNzb3JzLmluZGV4T2YoZ2x0ZjJBY2Nlc3Nvcik7XG4gIHJldHVybiB7XG4gICAgb3V0cHV0QWNjZXNzb3JJZHgsXG4gICAgb3V0cHV0QnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZDogYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZCxcbiAgfTtcbn1cblxuLyoqXG4gKiBDcmVhdGVzIG9yIHJldXNlcyBhIGdsVEYyIEJ1ZmZlclZpZXcgZm9yIGdlbmVyYWwgdXNlLlxuICpcbiAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnRcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyAtIEJ1ZmZlciBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzIC0gQnVmZmVyVmlldyBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gcm5CdWZmZXJWaWV3IC0gVGhlIFJob2Rvbml0ZSBidWZmZXIgdmlldyB0byBjb252ZXJ0XG4gKiBAcGFyYW0gdGFyZ2V0IC0gT3B0aW9uYWwgdGFyZ2V0IGJpbmRpbmcgKGUuZy4sIEFSUkFZX0JVRkZFUilcbiAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIG9yIGV4aXN0aW5nIGdsVEYyIGJ1ZmZlciB2aWV3XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVPclJldXNlR2x0ZjJCdWZmZXJWaWV3KFxuICBqc29uOiBHbHRmMkV4LFxuICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyczogQnVmZmVyW10sXG4gIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3czogQnVmZmVyVmlld1tdLFxuICBybkJ1ZmZlclZpZXc6IEJ1ZmZlclZpZXcsXG4gIHRhcmdldD86IG51bWJlclxuKTogR2x0ZjJCdWZmZXJWaWV3RXgge1xuICBjb25zdCBidWZmZXJWaWV3SWR4ID0gZmluZEJ1ZmZlclZpZXdJZHgoZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLCBybkJ1ZmZlclZpZXcpO1xuICBpZiAoYnVmZmVyVmlld0lkeCA9PT0gLTEpIHtcbiAgICBjb25zdCBidWZmZXJJZHhUb1NldCA9IGNhbGNCdWZmZXJJZHhUb1NldChleGlzdGluZ1VuaXF1ZVJuQnVmZmVycywgcm5CdWZmZXJWaWV3LmJ1ZmZlcik7XG4gICAgY29uc3QgZ2x0ZjJCdWZmZXJWaWV3OiBHbHRmMkJ1ZmZlclZpZXdFeCA9IHtcbiAgICAgIGJ1ZmZlcjogYnVmZmVySWR4VG9TZXQsXG4gICAgICBieXRlTGVuZ3RoOiBybkJ1ZmZlclZpZXcuYnl0ZUxlbmd0aCxcbiAgICAgIGJ5dGVPZmZzZXQ6IHJuQnVmZmVyVmlldy5ieXRlT2Zmc2V0SW5CdWZmZXIsXG4gICAgICBleHRyYXM6IHtcbiAgICAgICAgdWludDhBcnJheTogcm5CdWZmZXJWaWV3LmdldFVpbnQ4QXJyYXkoKSxcbiAgICAgIH0sXG4gICAgfTtcbiAgICBpZiAoSXMuZXhpc3QodGFyZ2V0KSkge1xuICAgICAgZ2x0ZjJCdWZmZXJWaWV3LnRhcmdldCA9IHRhcmdldDtcbiAgICB9XG5cbiAgICBqc29uLmV4dHJhcy5idWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXlbYnVmZmVySWR4VG9TZXRdID0gYWNjdW11bGF0ZUJ1ZmZlclZpZXdCeXRlTGVuZ3RoKFxuICAgICAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5LFxuICAgICAgYnVmZmVySWR4VG9TZXQsXG4gICAgICBnbHRmMkJ1ZmZlclZpZXdcbiAgICApO1xuICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cy5wdXNoKHJuQnVmZmVyVmlldyk7XG4gICAganNvbi5idWZmZXJWaWV3cy5wdXNoKGdsdGYyQnVmZmVyVmlldyk7XG4gICAgcmV0dXJuIGdsdGYyQnVmZmVyVmlldztcbiAgfVxuICBjb25zdCBnbHRmMkJ1ZmZlclZpZXcgPSBqc29uLmJ1ZmZlclZpZXdzW2J1ZmZlclZpZXdJZHhdO1xuICByZXR1cm4gZ2x0ZjJCdWZmZXJWaWV3O1xufVxuXG4vKipcbiAqIENyZWF0ZXMgb3IgcmV1c2VzIGEgZ2xURjIgQWNjZXNzb3Igd2l0aCBkZWR1cGxpY2F0aW9uLlxuICpcbiAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnRcbiAqIEBwYXJhbSBidWZmZXJWaWV3SWR4VG9TZXQgLSBJbmRleCBvZiB0aGUgYnVmZmVyIHZpZXcgdG8gdXNlXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29ycyAtIEFjY2Vzc29yIGRlZHVwbGljYXRpb24gY2FjaGVcbiAqIEBwYXJhbSBybkFjY2Vzc29yIC0gVGhlIFJob2Rvbml0ZSBhY2Nlc3NvciB0byBjb252ZXJ0XG4gKiBAcmV0dXJucyBUaGUgY3JlYXRlZCBvciBleGlzdGluZyBnbFRGMiBhY2Nlc3NvclxuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlT3JSZXVzZUdsdGYyQWNjZXNzb3IoXG4gIGpzb246IEdsdGYyRXgsXG4gIGJ1ZmZlclZpZXdJZHhUb1NldDogSW5kZXgsXG4gIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnM6IEFjY2Vzc29yW10sXG4gIHJuQWNjZXNzb3I6IEFjY2Vzc29yXG4pOiBHbHRmMkFjY2Vzc29yRXgge1xuICBjb25zdCBhY2Nlc3NvcklkeCA9IGNhbGNBY2Nlc3NvcklkeFRvU2V0KGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnMsIHJuQWNjZXNzb3IpO1xuICBpZiAoYWNjZXNzb3JJZHggPT09IC0xKSB7XG4gICAgLy8gY3JlYXRlIGEgR2x0ZjJBY2Nlc3NvclxuICAgIGNvbnN0IGdsdGYyQWNjZXNzb3I6IEdsdGYyQWNjZXNzb3JFeCA9IHtcbiAgICAgIGJ1ZmZlclZpZXc6IGJ1ZmZlclZpZXdJZHhUb1NldCxcbiAgICAgIGJ5dGVPZmZzZXQ6IHJuQWNjZXNzb3IuYnl0ZU9mZnNldEluQnVmZmVyVmlldyxcbiAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUudG9HbHRmMkFjY2Vzc29yQ29tcG9uZW50VHlwZShybkFjY2Vzc29yLmNvbXBvbmVudFR5cGUgYXMgR2x0ZjJBY2Nlc3NvckNvbXBvbmVudFR5cGUpLFxuICAgICAgY291bnQ6IHJuQWNjZXNzb3IuZWxlbWVudENvdW50LFxuICAgICAgdHlwZTogQ29tcG9zaXRpb25UeXBlLnRvR2x0ZjJBY2Nlc3NvckNvbXBvc2l0aW9uVHlwZVN0cmluZyhcbiAgICAgICAgcm5BY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCkgYXMgVmVjdG9yQW5kU3F1YXJlTWF0cml4Q29tcG9uZW50TlxuICAgICAgKSxcbiAgICAgIGV4dHJhczoge1xuICAgICAgICB1aW50OEFycmF5OiB1bmRlZmluZWQsXG4gICAgICB9LFxuICAgIH07XG4gICAgaWYgKHJuQWNjZXNzb3IuY29tcG9zaXRpb25UeXBlLmdldE51bWJlck9mQ29tcG9uZW50cygpIDw9IDQpIHtcbiAgICAgIGdsdGYyQWNjZXNzb3IubWF4ID0gcm5BY2Nlc3Nvci5tYXg7XG4gICAgICBnbHRmMkFjY2Vzc29yLm1pbiA9IHJuQWNjZXNzb3IubWluO1xuICAgIH1cbiAgICBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzLnB1c2gocm5BY2Nlc3Nvcik7XG4gICAganNvbi5hY2Nlc3NvcnMucHVzaChnbHRmMkFjY2Vzc29yKTtcbiAgICByZXR1cm4gZ2x0ZjJBY2Nlc3NvcjtcbiAgfVxuICBjb25zdCBnbHRmMkFjY2Vzc29yID0ganNvbi5hY2Nlc3NvcnNbYWNjZXNzb3JJZHhdO1xuICByZXR1cm4gZ2x0ZjJBY2Nlc3Nvcjtcbn1cblxuY29uc3QgZXhwb3J0VGFuZ2VudEFjY2Vzc29yQ2FjaGUgPSBuZXcgV2Vha01hcDxQcmltaXRpdmUsIEFjY2Vzc29yPigpO1xuXG4vKipcbiAqIEdldHMgb3IgY3JlYXRlcyB0aGUgZXhwb3J0IHRhbmdlbnQgYWNjZXNzb3IgZm9yIGEgcHJpbWl0aXZlLlxuICpcbiAqIFVzZXMgY2FjaGluZyB0byBhdm9pZCByZWNvbXB1dGluZyB0YW5nZW50IGFjY2Vzc29ycyBmb3IgdGhlIHNhbWUgcHJpbWl0aXZlLlxuICogSWYgYW4gZXhpc3RpbmcgdGFuZ2VudCBhY2Nlc3NvciBleGlzdHMsIGl0IG5vcm1hbGl6ZXMgaXQuIE90aGVyd2lzZSwgY29tcHV0ZXNcbiAqIHRhbmdlbnRzIGZyb20gcG9zaXRpb24gYW5kIHRleHR1cmUgY29vcmRpbmF0ZSBkYXRhLlxuICpcbiAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIHRvIGdldC9jcmVhdGUgdGFuZ2VudCBhY2Nlc3NvciBmb3JcbiAqIEByZXR1cm5zIFRoZSB0YW5nZW50IGFjY2Vzc29yIG9yIHVuZGVmaW5lZCBpZiBpdCBjYW5ub3QgYmUgY3JlYXRlZFxuICovXG5leHBvcnQgZnVuY3Rpb24gZ2V0RXhwb3J0VGFuZ2VudEFjY2Vzc29yRm9yUHJpbWl0aXZlKHByaW1pdGl2ZTogUHJpbWl0aXZlKTogQWNjZXNzb3IgfCB1bmRlZmluZWQge1xuICBpZiAoZXhwb3J0VGFuZ2VudEFjY2Vzc29yQ2FjaGUuaGFzKHByaW1pdGl2ZSkpIHtcbiAgICByZXR1cm4gZXhwb3J0VGFuZ2VudEFjY2Vzc29yQ2FjaGUuZ2V0KHByaW1pdGl2ZSk7XG4gIH1cblxuICBsZXQgYWNjZXNzb3I6IEFjY2Vzc29yIHwgdW5kZWZpbmVkO1xuICBjb25zdCBleGlzdGluZ1RhbmdlbnRBY2Nlc3NvciA9IHByaW1pdGl2ZS5nZXRBdHRyaWJ1dGUoVmVydGV4QXR0cmlidXRlLlRhbmdlbnQuWFlaKTtcbiAgY29uc3Qgbm9ybWFsQWNjZXNzb3IgPSBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKFZlcnRleEF0dHJpYnV0ZS5Ob3JtYWwuWFlaKTtcblxuICBpZiAoSXMuZXhpc3QoZXhpc3RpbmdUYW5nZW50QWNjZXNzb3IpKSB7XG4gICAgYWNjZXNzb3IgPSBjcmVhdGVOb3JtYWxpemVkVGFuZ2VudEFjY2Vzc29yKGV4aXN0aW5nVGFuZ2VudEFjY2Vzc29yLCBub3JtYWxBY2Nlc3Nvcik7XG4gIH0gZWxzZSB7XG4gICAgYWNjZXNzb3IgPSBjcmVhdGVDb21wdXRlZFRhbmdlbnRBY2Nlc3NvcihwcmltaXRpdmUsIG5vcm1hbEFjY2Vzc29yKTtcbiAgfVxuXG4gIGlmIChJcy5leGlzdChhY2Nlc3NvcikpIHtcbiAgICBleHBvcnRUYW5nZW50QWNjZXNzb3JDYWNoZS5zZXQocHJpbWl0aXZlLCBhY2Nlc3Nvcik7XG4gIH1cblxuICByZXR1cm4gYWNjZXNzb3I7XG59XG5cbi8qKlxuICogQ3JlYXRlcyBhIG5vcm1hbGl6ZWQgdGFuZ2VudCBhY2Nlc3NvciBmcm9tIGFuIGV4aXN0aW5nIHNvdXJjZSBhY2Nlc3Nvci5cbiAqXG4gKiBOb3JtYWxpemVzIGVhY2ggdGFuZ2VudCB2ZWN0b3IgdXNpbmcgdGhlIHByb3ZpZGVkIG5vcm1hbCB2ZWN0b3JzIHRvIGVuc3VyZVxuICogb3J0aG9nb25hbGl0eSBhbmQgcHJvcGVyIG9yaWVudGF0aW9uLlxuICpcbiAqIEBwYXJhbSBzb3VyY2UgLSBUaGUgc291cmNlIHRhbmdlbnQgYWNjZXNzb3JcbiAqIEBwYXJhbSBub3JtYWxBY2Nlc3NvciAtIE9wdGlvbmFsIG5vcm1hbCBhY2Nlc3NvciBmb3Igb3J0aG9ub3JtYWxpemF0aW9uXG4gKiBAcmV0dXJucyBOZXcgQWNjZXNzb3Igd2l0aCBub3JtYWxpemVkIHRhbmdlbnQgdmVjdG9yc1xuICovXG5leHBvcnQgZnVuY3Rpb24gY3JlYXRlTm9ybWFsaXplZFRhbmdlbnRBY2Nlc3Nvcihzb3VyY2U6IEFjY2Vzc29yLCBub3JtYWxBY2Nlc3NvcjogQWNjZXNzb3IgfCB1bmRlZmluZWQpOiBBY2Nlc3NvciB7XG4gIGNvbnN0IGNvdW50ID0gc291cmNlLmVsZW1lbnRDb3VudDtcbiAgY29uc3QgYWNjZXNzb3IgPSBjcmVhdGVUZW1wb3JhcnlWZWM0QWNjZXNzb3IoY291bnQpO1xuXG4gIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgIGNvbnN0IHRhbmdlbnQgPSBzb3VyY2UuZ2V0VmVjNChpLCB7fSk7XG4gICAgY29uc3Qgbm9ybWFsID0gbm9ybWFsQWNjZXNzb3I/LmdldFZlYzMoaSwge30pO1xuICAgIGNvbnN0IG5vcm1hbGl6ZWQgPSBub3JtYWxpemVUYW5nZW50VmVjdG9yKFxuICAgICAgeyB4OiB0YW5nZW50LngsIHk6IHRhbmdlbnQueSwgejogdGFuZ2VudC56LCB3OiB0YW5nZW50LncgfSxcbiAgICAgIG5vcm1hbCA/IHsgeDogbm9ybWFsLngsIHk6IG5vcm1hbC55LCB6OiBub3JtYWwueiB9IDogdW5kZWZpbmVkXG4gICAgKTtcbiAgICBhY2Nlc3Nvci5zZXRWZWM0KGksIG5vcm1hbGl6ZWQueCwgbm9ybWFsaXplZC55LCBub3JtYWxpemVkLnosIG5vcm1hbGl6ZWQudywge30pO1xuICB9XG5cbiAgcmV0dXJuIGFjY2Vzc29yO1xufVxuXG4vKipcbiAqIENvbXB1dGVzIHRhbmdlbnQgdmVjdG9ycyBmb3IgYSBwcmltaXRpdmUgZnJvbSBwb3NpdGlvbiBhbmQgdGV4dHVyZSBjb29yZGluYXRlcy5cbiAqXG4gKiBDYWxjdWxhdGVzIHRhbmdlbnRzIHVzaW5nIHRoZSBNaWtrZWxzZW4gdGFuZ2VudCBzcGFjZSBhbGdvcml0aG0sIGFjY3VtdWxhdGluZ1xuICogdGFuZ2VudCBhbmQgYml0YW5nZW50IHZlY3RvcnMgYWNyb3NzIGFsbCB0cmlhbmdsZXMgYW5kIHRoZW4gbm9ybWFsaXppbmcgdGhlbS5cbiAqXG4gKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSB0byBjb21wdXRlIHRhbmdlbnRzIGZvclxuICogQHBhcmFtIG5vcm1hbEFjY2Vzc29yIC0gT3B0aW9uYWwgbm9ybWFsIGFjY2Vzc29yIGZvciBvcnRob25vcm1hbGl6YXRpb25cbiAqIEByZXR1cm5zIE5ldyBBY2Nlc3NvciB3aXRoIGNvbXB1dGVkIHRhbmdlbnQgdmVjdG9ycyBvciB1bmRlZmluZWQgaWYgY29tcHV0YXRpb24gZmFpbHNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUNvbXB1dGVkVGFuZ2VudEFjY2Vzc29yKFxuICBwcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgbm9ybWFsQWNjZXNzb3I6IEFjY2Vzc29yIHwgdW5kZWZpbmVkXG4pOiBBY2Nlc3NvciB8IHVuZGVmaW5lZCB7XG4gIGNvbnN0IHBvc2l0aW9uQWNjZXNzb3IgPSBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICBpZiAoSXMubm90LmV4aXN0KHBvc2l0aW9uQWNjZXNzb3IpKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIGNvbnN0IHRleGNvb3JkQWNjZXNzb3IgPSBmaW5kUHJpbWFyeVRleGNvb3JkQWNjZXNzb3IocHJpbWl0aXZlKTtcbiAgaWYgKElzLm5vdC5leGlzdCh0ZXhjb29yZEFjY2Vzc29yKSkge1xuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBjb25zdCB2ZXJ0ZXhDb3VudCA9IHBvc2l0aW9uQWNjZXNzb3IuZWxlbWVudENvdW50O1xuICBpZiAodmVydGV4Q291bnQgPT09IDApIHtcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgY29uc3QgYWNjZXNzb3IgPSBjcmVhdGVUZW1wb3JhcnlWZWM0QWNjZXNzb3IodmVydGV4Q291bnQpO1xuICBjb25zdCB0YW5nZW50U3VtcyA9IG5ldyBGbG9hdDMyQXJyYXkodmVydGV4Q291bnQgKiAzKTtcbiAgY29uc3QgYml0YW5nZW50U3VtcyA9IG5ldyBGbG9hdDMyQXJyYXkodmVydGV4Q291bnQgKiAzKTtcblxuICBjb25zdCBpbmRpY2VzQWNjZXNzb3IgPSBwcmltaXRpdmUuaW5kaWNlc0FjY2Vzc29yO1xuICBjb25zdCB2ZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkID0gcHJpbWl0aXZlLmdldFZlcnRleENvdW50QXNJbmRpY2VzQmFzZWQoKTtcblxuICBsZXQgaW5jcmVtZW50TnVtID0gMztcbiAgY29uc3QgcHJpbWl0aXZlTW9kZSA9IHByaW1pdGl2ZS5wcmltaXRpdmVNb2RlO1xuICBpZiAocHJpbWl0aXZlTW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwIHx8IHByaW1pdGl2ZU1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW4pIHtcbiAgICBpbmNyZW1lbnROdW0gPSAxO1xuICB9XG5cbiAgY29uc3QgZXh0cmFjdEluZGV4ID0gKGk6IG51bWJlcikgPT4gKGluZGljZXNBY2Nlc3NvciA/IGluZGljZXNBY2Nlc3Nvci5nZXRTY2FsYXIoaSwge30pIDogaSk7XG5cbiAgZm9yIChsZXQgaSA9IDA7IGkgPCB2ZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkIC0gMjsgaSArPSBpbmNyZW1lbnROdW0pIHtcbiAgICBjb25zdCBpMCA9IGV4dHJhY3RJbmRleChpKTtcbiAgICBjb25zdCBpMSA9IGV4dHJhY3RJbmRleChpICsgMSk7XG4gICAgY29uc3QgaTIgPSBleHRyYWN0SW5kZXgoaSArIDIpO1xuXG4gICAgaWYgKGkwID09PSBpMSB8fCBpMSA9PT0gaTIgfHwgaTAgPT09IGkyKSB7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG5cbiAgICBjb25zdCBwb3MwID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKGkwLCB7fSk7XG4gICAgY29uc3QgcG9zMSA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhpMSwge30pO1xuICAgIGNvbnN0IHBvczIgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaTIsIHt9KTtcblxuICAgIGNvbnN0IHV2MCA9IHRleGNvb3JkQWNjZXNzb3IuZ2V0VmVjMihpMCwge30pO1xuICAgIGNvbnN0IHV2MSA9IHRleGNvb3JkQWNjZXNzb3IuZ2V0VmVjMihpMSwge30pO1xuICAgIGNvbnN0IHV2MiA9IHRleGNvb3JkQWNjZXNzb3IuZ2V0VmVjMihpMiwge30pO1xuXG4gICAgY29uc3QgZWRnZTF4ID0gcG9zMS54IC0gcG9zMC54O1xuICAgIGNvbnN0IGVkZ2UxeSA9IHBvczEueSAtIHBvczAueTtcbiAgICBjb25zdCBlZGdlMXogPSBwb3MxLnogLSBwb3MwLno7XG5cbiAgICBjb25zdCBlZGdlMnggPSBwb3MyLnggLSBwb3MwLng7XG4gICAgY29uc3QgZWRnZTJ5ID0gcG9zMi55IC0gcG9zMC55O1xuICAgIGNvbnN0IGVkZ2UyeiA9IHBvczIueiAtIHBvczAuejtcblxuICAgIGNvbnN0IGRlbHRhVXYxeCA9IHV2MS54IC0gdXYwLng7XG4gICAgY29uc3QgZGVsdGFVdjF5ID0gdXYxLnkgLSB1djAueTtcbiAgICBjb25zdCBkZWx0YVV2MnggPSB1djIueCAtIHV2MC54O1xuICAgIGNvbnN0IGRlbHRhVXYyeSA9IHV2Mi55IC0gdXYwLnk7XG5cbiAgICBjb25zdCBkZW5vbSA9IGRlbHRhVXYxeCAqIGRlbHRhVXYyeSAtIGRlbHRhVXYyeCAqIGRlbHRhVXYxeTtcbiAgICBpZiAoTWF0aC5hYnMoZGVub20pIDw9IFRBTkdFTlRfRVBTSUxPTikge1xuICAgICAgY29udGludWU7XG4gICAgfVxuXG4gICAgY29uc3QgciA9IDEuMCAvIGRlbm9tO1xuXG4gICAgY29uc3QgdGFuZ2VudFggPSAoZGVsdGFVdjJ5ICogZWRnZTF4IC0gZGVsdGFVdjF5ICogZWRnZTJ4KSAqIHI7XG4gICAgY29uc3QgdGFuZ2VudFkgPSAoZGVsdGFVdjJ5ICogZWRnZTF5IC0gZGVsdGFVdjF5ICogZWRnZTJ5KSAqIHI7XG4gICAgY29uc3QgdGFuZ2VudFogPSAoZGVsdGFVdjJ5ICogZWRnZTF6IC0gZGVsdGFVdjF5ICogZWRnZTJ6KSAqIHI7XG5cbiAgICBjb25zdCBiaXRhbmdlbnRYID0gKGRlbHRhVXYxeCAqIGVkZ2UyeCAtIGRlbHRhVXYyeCAqIGVkZ2UxeCkgKiByO1xuICAgIGNvbnN0IGJpdGFuZ2VudFkgPSAoZGVsdGFVdjF4ICogZWRnZTJ5IC0gZGVsdGFVdjJ4ICogZWRnZTF5KSAqIHI7XG4gICAgY29uc3QgYml0YW5nZW50WiA9IChkZWx0YVV2MXggKiBlZGdlMnogLSBkZWx0YVV2MnggKiBlZGdlMXopICogcjtcblxuICAgIGFjY3VtdWxhdGVWZWN0b3IzKHRhbmdlbnRTdW1zLCBpMCwgdGFuZ2VudFgsIHRhbmdlbnRZLCB0YW5nZW50Wik7XG4gICAgYWNjdW11bGF0ZVZlY3RvcjModGFuZ2VudFN1bXMsIGkxLCB0YW5nZW50WCwgdGFuZ2VudFksIHRhbmdlbnRaKTtcbiAgICBhY2N1bXVsYXRlVmVjdG9yMyh0YW5nZW50U3VtcywgaTIsIHRhbmdlbnRYLCB0YW5nZW50WSwgdGFuZ2VudFopO1xuXG4gICAgYWNjdW11bGF0ZVZlY3RvcjMoYml0YW5nZW50U3VtcywgaTAsIGJpdGFuZ2VudFgsIGJpdGFuZ2VudFksIGJpdGFuZ2VudFopO1xuICAgIGFjY3VtdWxhdGVWZWN0b3IzKGJpdGFuZ2VudFN1bXMsIGkxLCBiaXRhbmdlbnRYLCBiaXRhbmdlbnRZLCBiaXRhbmdlbnRaKTtcbiAgICBhY2N1bXVsYXRlVmVjdG9yMyhiaXRhbmdlbnRTdW1zLCBpMiwgYml0YW5nZW50WCwgYml0YW5nZW50WSwgYml0YW5nZW50Wik7XG4gIH1cblxuICBmb3IgKGxldCB2ZXJ0ZXhJbmRleCA9IDA7IHZlcnRleEluZGV4IDwgdmVydGV4Q291bnQ7IHZlcnRleEluZGV4KyspIHtcbiAgICBjb25zdCB0YW5nZW50ID0ge1xuICAgICAgeDogdGFuZ2VudFN1bXNbdmVydGV4SW5kZXggKiAzICsgMF0sXG4gICAgICB5OiB0YW5nZW50U3Vtc1t2ZXJ0ZXhJbmRleCAqIDMgKyAxXSxcbiAgICAgIHo6IHRhbmdlbnRTdW1zW3ZlcnRleEluZGV4ICogMyArIDJdLFxuICAgICAgdzogMSxcbiAgICB9O1xuICAgIGNvbnN0IGJpdGFuZ2VudCA9IHtcbiAgICAgIHg6IGJpdGFuZ2VudFN1bXNbdmVydGV4SW5kZXggKiAzICsgMF0sXG4gICAgICB5OiBiaXRhbmdlbnRTdW1zW3ZlcnRleEluZGV4ICogMyArIDFdLFxuICAgICAgejogYml0YW5nZW50U3Vtc1t2ZXJ0ZXhJbmRleCAqIDMgKyAyXSxcbiAgICB9O1xuICAgIGNvbnN0IG5vcm1hbCA9IG5vcm1hbEFjY2Vzc29yPy5nZXRWZWMzKHZlcnRleEluZGV4LCB7fSk7XG5cbiAgICBjb25zdCBub3JtYWxpemVkID0gbm9ybWFsaXplVGFuZ2VudFZlY3RvcihcbiAgICAgIHRhbmdlbnQsXG4gICAgICBub3JtYWwgPyB7IHg6IG5vcm1hbC54LCB5OiBub3JtYWwueSwgejogbm9ybWFsLnogfSA6IHVuZGVmaW5lZCxcbiAgICAgIGJpdGFuZ2VudFxuICAgICk7XG4gICAgYWNjZXNzb3Iuc2V0VmVjNCh2ZXJ0ZXhJbmRleCwgbm9ybWFsaXplZC54LCBub3JtYWxpemVkLnksIG5vcm1hbGl6ZWQueiwgbm9ybWFsaXplZC53LCB7fSk7XG4gIH1cblxuICByZXR1cm4gYWNjZXNzb3I7XG59XG5cbi8qKlxuICogQ3JlYXRlcyBvciByZXVzZXMgYSBnbFRGMiBCdWZmZXJWaWV3IGZvciB2ZXJ0ZXggYXR0cmlidXRlIGRhdGEuXG4gKlxuICogT3B0aW1pemVzIGJ1ZmZlciB2aWV3IGNyZWF0aW9uIGJ5IGNoZWNraW5nIGZvciBleGlzdGluZyBjb21wYXRpYmxlIGJ1ZmZlciB2aWV3c1xuICogYW5kIGNyZWF0aW5nIG5ldyBvbmVzIG9ubHkgd2hlbiBuZWNlc3NhcnkuIEhhbmRsZXMgcHJvcGVyIHN0cmlkZSBjYWxjdWxhdGlvblxuICogZm9yIHZlcnRleCBhdHRyaWJ1dGVzLlxuICpcbiAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnRcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyAtIEJ1ZmZlciBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzIC0gQnVmZmVyVmlldyBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gcm5CdWZmZXJWaWV3IC0gVGhlIFJob2Rvbml0ZSBidWZmZXIgdmlldyB0byBjb252ZXJ0XG4gKiBAcGFyYW0gcm5BY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciB0aGF0IHdpbGwgdXNlIHRoaXMgYnVmZmVyIHZpZXdcbiAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIG9yIGV4aXN0aW5nIGdsVEYyIGJ1ZmZlciB2aWV3XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjcmVhdGVPclJldXNlR2x0ZjJCdWZmZXJWaWV3Rm9yVmVydGV4QXR0cmlidXRlQnVmZmVyKFxuICBqc29uOiBHbHRmMkV4LFxuICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyczogQnVmZmVyW10sXG4gIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3czogQnVmZmVyVmlld1tdLFxuICBybkJ1ZmZlclZpZXc6IEJ1ZmZlclZpZXcsXG4gIHJuQWNjZXNzb3I6IEFjY2Vzc29yXG4pOiBHbHRmMkJ1ZmZlclZpZXdFeCB7XG4gIGNvbnN0IGJ1ZmZlclZpZXdJZHggPSBmaW5kQnVmZmVyVmlld0lkeChleGlzdGluZ1VuaXF1ZVJuQnVmZmVyVmlld3MsIHJuQnVmZmVyVmlldyk7XG4gIGlmIChidWZmZXJWaWV3SWR4ID09PSAtMSkge1xuICAgIGNvbnN0IGJ1ZmZlcklkeFRvU2V0ID0gY2FsY0J1ZmZlcklkeFRvU2V0KGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzLCBybkJ1ZmZlclZpZXcuYnVmZmVyKTtcbiAgICBjb25zdCBnbHRmMkJ1ZmZlclZpZXc6IEdsdGYyQnVmZmVyVmlld0V4ID0ge1xuICAgICAgYnVmZmVyOiBidWZmZXJJZHhUb1NldCxcbiAgICAgIGJ5dGVMZW5ndGg6IHJuQnVmZmVyVmlldy5ieXRlTGVuZ3RoLFxuICAgICAgYnl0ZU9mZnNldDogcm5CdWZmZXJWaWV3LmJ5dGVPZmZzZXRJbkJ1ZmZlcixcbiAgICAgIGV4dHJhczoge1xuICAgICAgICB1aW50OEFycmF5OiBybkJ1ZmZlclZpZXcuZ2V0VWludDhBcnJheSgpLFxuICAgICAgfSxcbiAgICB9O1xuICAgIGdsdGYyQnVmZmVyVmlldy50YXJnZXQgPSBHTF9BUlJBWV9CVUZGRVI7XG5cbiAgICBjb25zdCByZXNvbHZlZEJ5dGVTdHJpZGUgPSByZXNvbHZlVmVydGV4QXR0cmlidXRlQnl0ZVN0cmlkZShybkJ1ZmZlclZpZXcsIHJuQWNjZXNzb3IpO1xuICAgIGlmIChJcy5leGlzdChyZXNvbHZlZEJ5dGVTdHJpZGUpKSB7XG4gICAgICBnbHRmMkJ1ZmZlclZpZXcuYnl0ZVN0cmlkZSA9IHJlc29sdmVkQnl0ZVN0cmlkZTtcbiAgICB9XG5cbiAgICBqc29uLmV4dHJhcy5idWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXlbYnVmZmVySWR4VG9TZXRdID0gYWNjdW11bGF0ZUJ1ZmZlclZpZXdCeXRlTGVuZ3RoKFxuICAgICAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5LFxuICAgICAgYnVmZmVySWR4VG9TZXQsXG4gICAgICBnbHRmMkJ1ZmZlclZpZXdcbiAgICApO1xuXG4gICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLnB1c2gocm5CdWZmZXJWaWV3KTtcbiAgICBqc29uLmJ1ZmZlclZpZXdzLnB1c2goZ2x0ZjJCdWZmZXJWaWV3KTtcbiAgICByZXR1cm4gZ2x0ZjJCdWZmZXJWaWV3O1xuICB9XG4gIGNvbnN0IGdsdGYyQnVmZmVyVmlldyA9IGpzb24uYnVmZmVyVmlld3NbYnVmZmVyVmlld0lkeF0gYXMgR2x0ZjJCdWZmZXJWaWV3RXg7XG4gIGNvbnN0IHJlc29sdmVkQnl0ZVN0cmlkZSA9IHJlc29sdmVWZXJ0ZXhBdHRyaWJ1dGVCeXRlU3RyaWRlKHJuQnVmZmVyVmlldywgcm5BY2Nlc3Nvcik7XG4gIGlmIChJcy5leGlzdChyZXNvbHZlZEJ5dGVTdHJpZGUpKSB7XG4gICAgY29uc3QgY3VycmVudFN0cmlkZSA9IGdsdGYyQnVmZmVyVmlldy5ieXRlU3RyaWRlID8/IDA7XG4gICAgaWYgKGN1cnJlbnRTdHJpZGUgPT09IDAgfHwgY3VycmVudFN0cmlkZSA8IHJlc29sdmVkQnl0ZVN0cmlkZSkge1xuICAgICAgZ2x0ZjJCdWZmZXJWaWV3LmJ5dGVTdHJpZGUgPSByZXNvbHZlZEJ5dGVTdHJpZGU7XG4gICAgfVxuICB9XG4gIHJldHVybiBnbHRmMkJ1ZmZlclZpZXc7XG59XG5cbi8qKlxuICogQ2hlY2tzIGlmIGEgUmhvZG9uaXRlIG1hdGVyaWFsIHJlcXVpcmVzIHRhbmdlbnQgdmVjdG9ycy5cbiAqXG4gKiBEZXRlcm1pbmVzIGlmIHRoZSBtYXRlcmlhbCB1c2VzIG5vcm1hbCBtYXBwaW5nIG9yIGNsZWFyY29hdCBub3JtYWwgbWFwcGluZyxcbiAqIHdoaWNoIHJlcXVpcmUgdGFuZ2VudCB2ZWN0b3JzIGZvciBwcm9wZXIgcmVuZGVyaW5nLlxuICpcbiAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBjaGVjaywgb3IgdW5kZWZpbmVkXG4gKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBtYXRlcmlhbCByZXF1aXJlcyB0YW5nZW50cywgZmFsc2Ugb3RoZXJ3aXNlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBkb2VzUmhvZG9uaXRlTWF0ZXJpYWxSZXF1aXJlVGFuZ2VudHMobWF0ZXJpYWw6IE1hdGVyaWFsIHwgdW5kZWZpbmVkKTogYm9vbGVhbiB7XG4gIGlmIChJcy5ub3QuZXhpc3QobWF0ZXJpYWwpKSB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgY29uc3QgaGFzVGV4dHVyZSA9IChuYW1lOiBzdHJpbmcpID0+XG4gICAgSXMuZXhpc3QoKGdldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCBuYW1lKSBhcyB7IHRleHR1cmU/OiB1bmtub3duIH0gfCB1bmRlZmluZWQpPy50ZXh0dXJlKTtcbiAgcmV0dXJuIGhhc1RleHR1cmUoJ25vcm1hbFRleHR1cmUnKSB8fCBoYXNUZXh0dXJlKCdjbGVhcmNvYXROb3JtYWxUZXh0dXJlJyk7XG59XG5cbi8qKlxuICogU2V0cyB1cCBibGVuZCBzaGFwZSAobW9ycGggdGFyZ2V0KSBkYXRhIGZvciBhIHByaW1pdGl2ZS5cbiAqXG4gKiBQcm9jZXNzZXMgYmxlbmQgc2hhcGUgdGFyZ2V0cyBmcm9tIFJob2Rvbml0ZSBmb3JtYXQgdG8gZ2xURjIgbW9ycGggdGFyZ2V0cyxcbiAqIGNyZWF0aW5nIHRoZSBuZWNlc3NhcnkgYWNjZXNzb3JzIGFuZCBidWZmZXIgdmlld3MgZm9yIHZlcnRleCBhdHRyaWJ1dGUgZGVsdGFzLlxuICpcbiAqIEBwYXJhbSBlbnRpdHkgLSBUaGUgbWVzaCBlbnRpdHkgY29udGFpbmluZyBibGVuZCBzaGFwZSBkYXRhXG4gKiBAcGFyYW0gcm5QcmltaXRpdmUgLSBUaGUgUmhvZG9uaXRlIHByaW1pdGl2ZSB3aXRoIGJsZW5kIHNoYXBlIHRhcmdldHNcbiAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgZ2xURjIgcHJpbWl0aXZlIHRvIHBvcHVsYXRlIHdpdGggbW9ycGggdGFyZ2V0c1xuICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudFxuICogQHBhcmFtIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzIC0gQnVmZmVyIGRlZHVwbGljYXRpb24gY2FjaGVcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyVmlld3MgLSBCdWZmZXJWaWV3IGRlZHVwbGljYXRpb24gY2FjaGVcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzIC0gQWNjZXNzb3IgZGVkdXBsaWNhdGlvbiBjYWNoZVxuICovXG5leHBvcnQgZnVuY3Rpb24gc2V0dXBCbGVuZFNoYXBlRGF0YShcbiAgZW50aXR5OiBJTWVzaEVudGl0eSxcbiAgcm5QcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgcHJpbWl0aXZlOiBHbHRmMlByaW1pdGl2ZSxcbiAganNvbjogR2x0ZjJFeCxcbiAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnM6IEJ1ZmZlcltdLFxuICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyVmlld3M6IEJ1ZmZlclZpZXdbXSxcbiAgZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29yczogQWNjZXNzb3JbXVxuKTogdm9pZCB7XG4gIGNvbnN0IGJsZW5kU2hhcGVDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRCbGVuZFNoYXBlKCk7XG4gIGlmIChJcy5leGlzdChibGVuZFNoYXBlQ29tcG9uZW50KSkge1xuICAgIGNvbnN0IHRhcmdldHMgPSByblByaW1pdGl2ZS5nZXRCbGVuZFNoYXBlVGFyZ2V0cygpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QocHJpbWl0aXZlLnRhcmdldHMpKSB7XG4gICAgICBwcmltaXRpdmUudGFyZ2V0cyA9IFtdIGFzIEdsdGYyQXR0cmlidXRlQmxlbmRTaGFwZXM7XG4gICAgfVxuXG4gICAgY29uc3QgdGFyZ2V0TmFtZXMgPSBibGVuZFNoYXBlQ29tcG9uZW50LnRhcmdldE5hbWVzO1xuICAgIGlmICh0YXJnZXRzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnN0IGxpbWl0ZWRUYXJnZXROYW1lcyA9IHRhcmdldHMubWFwKChfLCBpZHgpID0+IHRhcmdldE5hbWVzW2lkeF0gPz8gYE1vcnBoVGFyZ2V0XyR7aWR4fWApO1xuICAgICAgcHJpbWl0aXZlLmV4dHJhcyA9IHByaW1pdGl2ZS5leHRyYXMgPz8ge307XG4gICAgICBwcmltaXRpdmUuZXh0cmFzLnRhcmdldE5hbWVzID0gbGltaXRlZFRhcmdldE5hbWVzO1xuICAgIH1cblxuICAgIGZvciAoY29uc3QgdGFyZ2V0IG9mIHRhcmdldHMpIHtcbiAgICAgIGNvbnN0IHRhcmdldEpzb24gPSB7fSBhcyBHbHRmMkF0dHJpYnV0ZXM7XG4gICAgICBmb3IgKGNvbnN0IFthdHRyaWJ1dGVOYW1lLCBybkFjY2Vzc29yXSBvZiB0YXJnZXQuZW50cmllcygpKSB7XG4gICAgICAgIGNvbnN0IGdsdGYyQnVmZmVyVmlldyA9IGNyZWF0ZU9yUmV1c2VHbHRmMkJ1ZmZlclZpZXcoXG4gICAgICAgICAganNvbixcbiAgICAgICAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyxcbiAgICAgICAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyVmlld3MsXG4gICAgICAgICAgcm5BY2Nlc3Nvci5idWZmZXJWaWV3LFxuICAgICAgICAgIEdMX0FSUkFZX0JVRkZFUlxuICAgICAgICApO1xuXG4gICAgICAgIGNvbnN0IGdsdGYyQWNjZXNzb3IgPSBjcmVhdGVPclJldXNlR2x0ZjJBY2Nlc3NvcihcbiAgICAgICAgICBqc29uLFxuICAgICAgICAgIGpzb24uYnVmZmVyVmlld3MuaW5kZXhPZihnbHRmMkJ1ZmZlclZpZXcpLFxuICAgICAgICAgIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnMsXG4gICAgICAgICAgcm5BY2Nlc3NvclxuICAgICAgICApO1xuICAgICAgICBjb25zdCBhY2Nlc3NvcklkeCA9IGpzb24uYWNjZXNzb3JzLmluZGV4T2YoZ2x0ZjJBY2Nlc3Nvcik7XG4gICAgICAgIGNvbnN0IGF0dHJpYnV0ZUpvaW5lZFN0cmluZyA9IGF0dHJpYnV0ZU5hbWU7XG4gICAgICAgIGNvbnN0IGF0dHJpYnV0ZSA9IGF0dHJpYnV0ZUpvaW5lZFN0cmluZy5zcGxpdCgnLicpWzBdO1xuICAgICAgICB0YXJnZXRKc29uW2F0dHJpYnV0ZV0gPSBhY2Nlc3NvcklkeDtcbiAgICAgIH1cbiAgICAgIHByaW1pdGl2ZS50YXJnZXRzLnB1c2godGFyZ2V0SnNvbik7XG4gICAgfVxuICB9XG59XG5cbi8qKlxuICogSGFuZGxlcyB0ZXh0dXJlIGltYWdlIHByb2Nlc3NpbmcgZm9yIGRpZmZlcmVudCBleHBvcnQgZm9ybWF0cy5cbiAqXG4gKiBQcm9jZXNzZXMgdGV4dHVyZSBpbWFnZXMgZm9yIGluY2x1c2lvbiBpbiBnbFRGMiBleHBvcnQsIGhhbmRsaW5nIGJvdGhcbiAqIHNlcGFyYXRlIGZpbGUgZG93bmxvYWRzIGFuZCBlbWJlZGRlZCBiaW5hcnkgZm9ybWF0cyBkZXBlbmRpbmcgb24gZXhwb3J0IHR5cGUuXG4gKlxuICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudFxuICogQHBhcmFtIGJ1ZmZlcklkeCAtIEluZGV4IG9mIHRoZSB0YXJnZXQgYnVmZmVyXG4gKiBAcGFyYW0gYmxvYiAtIEltYWdlIGRhdGEgYXMgYSBCbG9iXG4gKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnMgYWZmZWN0aW5nIGltYWdlIGhhbmRsaW5nXG4gKiBAcGFyYW0gZ2xURjJJbWFnZUV4IC0gVGhlIGdsVEYyIGltYWdlIG9iamVjdCB0byBwb3B1bGF0ZVxuICogQHBhcmFtIHJlc29sdmUgLSBQcm9taXNlIHJlc29sdmUgY2FsbGJhY2tcbiAqIEBwYXJhbSByZWplY3RlZCAtIFByb21pc2UgcmVqZWN0IGNhbGxiYWNrXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBoYW5kbGVUZXh0dXJlSW1hZ2UoXG4gIGpzb246IEdsdGYyRXgsXG4gIGJ1ZmZlcklkeDogSW5kZXgsXG4gIGJsb2I6IEJsb2IsXG4gIG9wdGlvbjogeyB0eXBlOiBzdHJpbmcgfSxcbiAgZ2xURjJJbWFnZUV4OiBHbHRmMkltYWdlRXgsXG4gIHJlc29sdmU6ICh2PzogQXJyYXlCdWZmZXIpID0+IHZvaWQsXG4gIHJlamVjdGVkOiAocmVhc29uPzogRE9NRXhjZXB0aW9uKSA9PiB2b2lkLFxuICBnbHRmMkV4cG9ydFR5cGUgPSAnZ2xURidcbik6IFByb21pc2U8dm9pZD4ge1xuICBpZiAob3B0aW9uLnR5cGUgPT09IGdsdGYyRXhwb3J0VHlwZSkge1xuICAgIHNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgY29uc3QgYSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2EnKTtcbiAgICAgIGNvbnN0IGUgPSBuZXcgTW91c2VFdmVudCgnY2xpY2snKTtcbiAgICAgIGEuaHJlZiA9IFVSTC5jcmVhdGVPYmplY3RVUkwoYmxvYiEpO1xuICAgICAgYS5kb3dubG9hZCA9IGdsVEYySW1hZ2VFeC51cmkhO1xuICAgICAgYS5kaXNwYXRjaEV2ZW50KGUpO1xuICAgICAgVVJMLnJldm9rZU9iamVjdFVSTChhLmhyZWYpO1xuICAgIH0sIE1hdGgucmFuZG9tKCkgKiA1MDAwKTtcbiAgICByZXNvbHZlKCk7XG4gIH0gZWxzZSB7XG4gICAgY29uc3QgcmVhZGVyID0gbmV3IEZpbGVSZWFkZXIoKTtcbiAgICByZWFkZXIuYWRkRXZlbnRMaXN0ZW5lcignbG9hZCcsICgpID0+IHtcbiAgICAgIGNvbnN0IGFycmF5QnVmZmVyID0gcmVhZGVyLnJlc3VsdCBhcyBBcnJheUJ1ZmZlcjtcbiAgICAgIGNvbnN0IGdsdGYyQnVmZmVyVmlldyA9IGNyZWF0ZUFuZEFkZEdsdGYyQnVmZmVyVmlldyhcbiAgICAgICAganNvbixcbiAgICAgICAgYnVmZmVySWR4LFxuICAgICAgICBuZXcgVWludDhDbGFtcGVkQXJyYXkoYXJyYXlCdWZmZXIpIGFzIHVua25vd24gYXMgVWludDhBcnJheVxuICAgICAgKTtcbiAgICAgIGdsVEYySW1hZ2VFeC5idWZmZXJWaWV3ID0ganNvbi5idWZmZXJWaWV3cy5pbmRleE9mKGdsdGYyQnVmZmVyVmlldyk7XG4gICAgICBnbFRGMkltYWdlRXgubWltZVR5cGUgPSAnaW1hZ2UvcG5nJztcbiAgICAgIGdsVEYySW1hZ2VFeC51cmkgPSB1bmRlZmluZWQ7XG4gICAgICByZXNvbHZlKCk7XG4gICAgfSk7XG4gICAgcmVhZGVyLmFkZEV2ZW50TGlzdGVuZXIoJ2Vycm9yJywgKCkgPT4ge1xuICAgICAgcmVqZWN0ZWQocmVhZGVyLmVycm9yIGFzIERPTUV4Y2VwdGlvbik7XG4gICAgfSk7XG4gICAgcmVhZGVyLnJlYWRBc0FycmF5QnVmZmVyKGJsb2IpO1xuICB9XG59XG5cbi8qKlxuICogQ3JlYXRlcyBCdWZmZXJWaWV3cyBhbmQgQWNjZXNzb3JzIGZvciBza2luIChza2VsZXRhbCkgZGF0YS5cbiAqXG4gKiBQcm9jZXNzZXMgc2tlbGV0YWwgZW50aXRpZXMgdG8gZXh0cmFjdCBpbnZlcnNlIGJpbmQgbWF0cmljZXMgYW5kIGpvaW50XG4gKiBoaWVyYXJjaGllcywgY3JlYXRpbmcgdGhlIG5lY2Vzc2FyeSBnbFRGMiBidWZmZXIgdmlld3MgYW5kIGFjY2Vzc29ycy5cbiAqXG4gKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50IHRvIHBvcHVsYXRlXG4gKiBAcGFyYW0gZW50aXRpZXMgLSBTa2VsZXRhbCBlbnRpdGllcyB0byBwcm9jZXNzXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnMgLSBCdWZmZXIgZGVkdXBsaWNhdGlvbiBjYWNoZVxuICogQHBhcmFtIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cyAtIEJ1ZmZlclZpZXcgZGVkdXBsaWNhdGlvbiBjYWNoZVxuICogQHBhcmFtIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnMgLSBBY2Nlc3NvciBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZTa2luKFxuICBqc29uOiBHbHRmMkV4LFxuICBlbnRpdGllczogSVNrZWxldGFsRW50aXR5W10sXG4gIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzOiBCdWZmZXJbXSxcbiAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzOiBCdWZmZXJWaWV3W10sXG4gIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnM6IEFjY2Vzc29yW11cbik6IHZvaWQge1xuICBmb3IgKGxldCBpID0gMDsgaSA8IGVudGl0aWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgY29uc3Qgc2tlbGV0YWxDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRTa2VsZXRhbCgpO1xuICAgIGlmIChJcy5ub3QuZXhpc3Qoc2tlbGV0YWxDb21wb25lbnQpKSB7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAganNvbi5leHRyYXMucm5Ta2lucy5wdXNoKHNrZWxldGFsQ29tcG9uZW50LmVudGl0eSBhcyBhbnkpO1xuICAgIGNvbnN0IGpvaW50U2NlbmVDb21wb25lbnRzT2ZUaGVFbnRpdHkgPSBza2VsZXRhbENvbXBvbmVudC5nZXRKb2ludHMoKTtcbiAgICBjb25zdCBqb2ludEluZGljZXNPZlRoZUVudGl0eTogSW5kZXhbXSA9IFtdO1xuICAgIGZvciAoY29uc3Qgam9pbnRTY2VuZUNvbXBvbmVudCBvZiBqb2ludFNjZW5lQ29tcG9uZW50c09mVGhlRW50aXR5KSB7XG4gICAgICBlbnRpdGllcy5mb3JFYWNoKChlbnRpdHlPYmosIGopID0+IHtcbiAgICAgICAgaWYgKGpvaW50U2NlbmVDb21wb25lbnQuZW50aXR5ID09PSBlbnRpdHlPYmopIHtcbiAgICAgICAgICBqb2ludEluZGljZXNPZlRoZUVudGl0eS5wdXNoKGopO1xuICAgICAgICB9XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBjb25zdCBpbnZlcnNlQmluZE1hdFJuQWNjZXNzb3IgPSBza2VsZXRhbENvbXBvbmVudC5nZXRJbnZlcnNlQmluZE1hdHJpY2VzQWNjZXNzb3IoKTtcbiAgICBpZiAoSXMuZXhpc3QoaW52ZXJzZUJpbmRNYXRSbkFjY2Vzc29yKSkge1xuICAgICAgY29uc3QgZ2x0ZjJCdWZmZXJWaWV3ID0gY3JlYXRlT3JSZXVzZUdsdGYyQnVmZmVyVmlldyhcbiAgICAgICAganNvbixcbiAgICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnMsXG4gICAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cyxcbiAgICAgICAgaW52ZXJzZUJpbmRNYXRSbkFjY2Vzc29yLmJ1ZmZlclZpZXdcbiAgICAgICk7XG5cbiAgICAgIGNyZWF0ZU9yUmV1c2VHbHRmMkFjY2Vzc29yKFxuICAgICAgICBqc29uLFxuICAgICAgICBqc29uLmJ1ZmZlclZpZXdzLmluZGV4T2YoZ2x0ZjJCdWZmZXJWaWV3KSxcbiAgICAgICAgZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29ycyxcbiAgICAgICAgaW52ZXJzZUJpbmRNYXRSbkFjY2Vzc29yXG4gICAgICApO1xuICAgIH1cblxuICAgIGNvbnN0IHRvcE9mSm9pbnRzU2tlbGV0b25TY2VuZUNvbXBvbmVudCA9IHNrZWxldGFsQ29tcG9uZW50LnRvcE9mSm9pbnRzSGllcmFyY2h5O1xuICAgIGNvbnN0IGJpbmRTaGFwZU1hdHJpeCA9IHNrZWxldGFsQ29tcG9uZW50Ll9iaW5kU2hhcGVNYXRyaXg7XG4gICAgbGV0IHNrZWxldGFsSWR4ID0gLTE7XG4gICAgaWYgKElzLmV4aXN0KHRvcE9mSm9pbnRzU2tlbGV0b25TY2VuZUNvbXBvbmVudCkpIHtcbiAgICAgIGNvbnN0IHNrZWxldGFsRW50aXR5ID0gdG9wT2ZKb2ludHNTa2VsZXRvblNjZW5lQ29tcG9uZW50LmVudGl0eSBhcyBJU2tlbGV0YWxFbnRpdHk7XG4gICAgICBza2VsZXRhbElkeCA9IGVudGl0aWVzLmluZGV4T2Yoc2tlbGV0YWxFbnRpdHkpO1xuICAgIH0gZWxzZSB7XG4gICAgICBza2VsZXRhbElkeCA9IGpvaW50SW5kaWNlc09mVGhlRW50aXR5WzBdO1xuICAgIH1cbiAgICBjb25zdCBza2luSnNvbjogR2x0ZjJTa2luID0ge1xuICAgICAgam9pbnRzOiBqb2ludEluZGljZXNPZlRoZUVudGl0eSxcbiAgICAgIGludmVyc2VCaW5kTWF0cmljZXM6IGpzb24uYWNjZXNzb3JzLmxlbmd0aCAtIDEsXG4gICAgICBza2VsZXRvbjogc2tlbGV0YWxJZHggPj0gMCA/IHNrZWxldGFsSWR4IDogdW5kZWZpbmVkLFxuICAgICAgYmluZFNoYXBlTWF0cml4OiBiaW5kU2hhcGVNYXRyaXg/LmZsYXR0ZW5Bc0FycmF5KCksXG4gICAgfTtcblxuICAgIGpzb24uc2tpbnMucHVzaChza2luSnNvbik7XG4gIH1cbn1cblxuLyoqXG4gKiBDcmVhdGVzIEJ1ZmZlclZpZXdzIGFuZCBBY2Nlc3NvcnMgZm9yIG1lc2ggZ2VvbWV0cnkgZGF0YS5cbiAqXG4gKiBQcm9jZXNzZXMgbWVzaCBlbnRpdGllcyB0byBleHRyYWN0IHZlcnRleCBhdHRyaWJ1dGVzLCBpbmRpY2VzLCBhbmQgYmxlbmQgc2hhcGVcbiAqIGRhdGEsIGNyZWF0aW5nIHRoZSBuZWNlc3NhcnkgZ2xURjIgYnVmZmVyIHZpZXdzIGFuZCBhY2Nlc3NvcnMuIEhhbmRsZXNcbiAqIGRlZHVwbGljYXRpb24gYW5kIHByb3BlciBtZW1vcnkgbGF5b3V0IGZvciBlZmZpY2llbnQgc3RvcmFnZS5cbiAqXG4gKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50IHRvIHBvcHVsYXRlXG4gKiBAcGFyYW0gZW50aXRpZXMgLSBNZXNoIGVudGl0aWVzIHRvIHByb2Nlc3NcbiAqIEBwYXJhbSBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyAtIEJ1ZmZlciBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzIC0gQnVmZmVyVmlldyBkZWR1cGxpY2F0aW9uIGNhY2hlXG4gKiBAcGFyYW0gZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29ycyAtIEFjY2Vzc29yIGRlZHVwbGljYXRpb24gY2FjaGVcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIF9fY3JlYXRlQnVmZmVyVmlld3NBbmRBY2Nlc3NvcnNPZk1lc2goXG4gIGpzb246IEdsdGYyRXgsXG4gIGVudGl0aWVzOiBJTWVzaEVudGl0eVtdLFxuICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVyczogQnVmZmVyW10sXG4gIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3czogQnVmZmVyVmlld1tdLFxuICBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzOiBBY2Nlc3NvcltdXG4pOiB2b2lkIHtcbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgIGNvbnN0IGVudGl0eSA9IGVudGl0aWVzW2ldO1xuICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgaWYgKElzLmV4aXN0KG1lc2hDb21wb25lbnQpICYmIG1lc2hDb21wb25lbnQubWVzaCkge1xuICAgICAgY29uc3QgbWVzaDogR2x0ZjJNZXNoID0geyBwcmltaXRpdmVzOiBbXSB9O1xuICAgICAgY29uc3Qgcm5NZXNoID0gbWVzaENvbXBvbmVudC5tZXNoO1xuICAgICAgY29uc3QgcHJpbWl0aXZlQ291bnQgPSBybk1lc2guZ2V0UHJpbWl0aXZlTnVtYmVyKCk7XG4gICAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZUNvdW50OyBqKyspIHtcbiAgICAgICAgY29uc3Qgcm5QcmltaXRpdmUgPSBybk1lc2guZ2V0UHJpbWl0aXZlQXQoaik7XG4gICAgICAgIGNvbnN0IHByaW1pdGl2ZTogR2x0ZjJQcmltaXRpdmUgPSB7XG4gICAgICAgICAgYXR0cmlidXRlczoge30sXG4gICAgICAgICAgbW9kZTogcm5QcmltaXRpdmUucHJpbWl0aXZlTW9kZS5pbmRleCxcbiAgICAgICAgfTtcblxuICAgICAgICAvLyBWZXJ0ZXggSW5kaWNlc1xuICAgICAgICAvLyBGb3IgaW5kaWNlcyBhY2Nlc3NvclxuICAgICAgICBjb25zdCBybkluZGljZXNBY2Nlc3NvciA9IHJuUHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcbiAgICAgICAgaWYgKElzLmV4aXN0KHJuSW5kaWNlc0FjY2Vzc29yKSkge1xuICAgICAgICAgIGNvbnN0IHJuQnVmZmVyVmlldyA9IHJuSW5kaWNlc0FjY2Vzc29yLmJ1ZmZlclZpZXc7XG4gICAgICAgICAgY29uc3QgZ2x0ZjJCdWZmZXJWaWV3ID0gY3JlYXRlT3JSZXVzZUdsdGYyQnVmZmVyVmlldyhcbiAgICAgICAgICAgIGpzb24sXG4gICAgICAgICAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyxcbiAgICAgICAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cyxcbiAgICAgICAgICAgIHJuQnVmZmVyVmlldyxcbiAgICAgICAgICAgIEdMX0VMRU1FTlRfQVJSQVlfQlVGRkVSXG4gICAgICAgICAgKTtcblxuICAgICAgICAgIGNvbnN0IGdsdGYyQWNjZXNzb3IgPSBjcmVhdGVPclJldXNlR2x0ZjJBY2Nlc3NvcihcbiAgICAgICAgICAgIGpzb24sXG4gICAgICAgICAgICBqc29uLmJ1ZmZlclZpZXdzLmluZGV4T2YoZ2x0ZjJCdWZmZXJWaWV3KSxcbiAgICAgICAgICAgIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnMsXG4gICAgICAgICAgICBybkluZGljZXNBY2Nlc3NvclxuICAgICAgICAgICk7XG4gICAgICAgICAgY29uc3QgYWNjZXNzb3JJZHggPSBqc29uLmFjY2Vzc29ycy5pbmRleE9mKGdsdGYyQWNjZXNzb3IpO1xuICAgICAgICAgIHByaW1pdGl2ZS5pbmRpY2VzID0gYWNjZXNzb3JJZHg7XG4gICAgICAgIH1cblxuICAgICAgICAvLyBWZXJ0ZXggQXR0cmlidXRlc1xuICAgICAgICAvLyBGb3IgZWFjaCBhdHRyaWJ1dGUgYWNjZXNzb3JcbiAgICAgICAgY29uc3QgZXhwb3J0QXR0cmlidXRlU2VtYW50aWNzID0gcm5QcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzLmNvbmNhdCgpO1xuICAgICAgICBjb25zdCBleHBvcnRBdHRyaWJ1dGVBY2Nlc3NvcnMgPSByblByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMuY29uY2F0KCk7XG5cbiAgICAgICAgY29uc3QgbmVlZHNUYW5nZW50cyA9IGRvZXNSaG9kb25pdGVNYXRlcmlhbFJlcXVpcmVUYW5nZW50cyhyblByaW1pdGl2ZS5tYXRlcmlhbCk7XG4gICAgICAgIGlmIChuZWVkc1RhbmdlbnRzKSB7XG4gICAgICAgICAgY29uc3QgdGFuZ2VudFNlbWFudGljSW5kZXggPSBleHBvcnRBdHRyaWJ1dGVTZW1hbnRpY3MuZmluZEluZGV4KHNlbWFudGljID0+IHNlbWFudGljLnN0YXJ0c1dpdGgoJ1RBTkdFTlQnKSk7XG4gICAgICAgICAgY29uc3QgZXhwb3J0VGFuZ2VudEFjY2Vzc29yID0gZ2V0RXhwb3J0VGFuZ2VudEFjY2Vzc29yRm9yUHJpbWl0aXZlKHJuUHJpbWl0aXZlKTtcbiAgICAgICAgICBpZiAoSXMuZXhpc3QoZXhwb3J0VGFuZ2VudEFjY2Vzc29yKSkge1xuICAgICAgICAgICAgaWYgKHRhbmdlbnRTZW1hbnRpY0luZGV4ID49IDApIHtcbiAgICAgICAgICAgICAgZXhwb3J0QXR0cmlidXRlQWNjZXNzb3JzW3RhbmdlbnRTZW1hbnRpY0luZGV4XSA9IGV4cG9ydFRhbmdlbnRBY2Nlc3NvcjtcbiAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgIGV4cG9ydEF0dHJpYnV0ZVNlbWFudGljcy5wdXNoKFZlcnRleEF0dHJpYnV0ZS5UYW5nZW50LlhZWik7XG4gICAgICAgICAgICAgIGV4cG9ydEF0dHJpYnV0ZUFjY2Vzc29ycy5wdXNoKGV4cG9ydFRhbmdlbnRBY2Nlc3Nvcik7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgZm9yIChsZXQgYXR0ckluZGV4ID0gMDsgYXR0ckluZGV4IDwgZXhwb3J0QXR0cmlidXRlQWNjZXNzb3JzLmxlbmd0aDsgYXR0ckluZGV4KyspIHtcbiAgICAgICAgICBjb25zdCBhdHRyaWJ1dGVKb2luZWRTdHJpbmcgPSBleHBvcnRBdHRyaWJ1dGVTZW1hbnRpY3NbYXR0ckluZGV4XSBhcyBzdHJpbmc7XG4gICAgICAgICAgY29uc3QgYXR0cmlidXRlTmFtZSA9IGF0dHJpYnV0ZUpvaW5lZFN0cmluZy5zcGxpdCgnLicpWzBdO1xuICAgICAgICAgIGlmIChhdHRyaWJ1dGVOYW1lID09PSAnQkFSWV9DRU5UUklDX0NPT1JEJykge1xuICAgICAgICAgICAgY29udGludWU7XG4gICAgICAgICAgfVxuICAgICAgICAgIC8vIGNyZWF0ZSBhIEdsdGYyQnVmZmVyVmlld1xuICAgICAgICAgIGNvbnN0IHJuQXR0cmlidXRlQWNjZXNzb3IgPSBleHBvcnRBdHRyaWJ1dGVBY2Nlc3NvcnNbYXR0ckluZGV4XTtcblxuICAgICAgICAgIC8vIE5vcm1hbGl6ZSBub3JtYWxzIGlmIG5lZWRlZFxuICAgICAgICAgIGxldCBub3JtYWxpemVkQWNjZXNzb3IgPSBybkF0dHJpYnV0ZUFjY2Vzc29yO1xuICAgICAgICAgIGlmIChhdHRyaWJ1dGVOYW1lID09PSAnTk9STUFMJykge1xuICAgICAgICAgICAgbm9ybWFsaXplZEFjY2Vzc29yID0gbm9ybWFsaXplTm9ybWFscyhybkF0dHJpYnV0ZUFjY2Vzc29yKTtcbiAgICAgICAgICB9IGVsc2UgaWYgKGF0dHJpYnV0ZU5hbWUgPT09ICdXRUlHSFRTXzAnKSB7XG4gICAgICAgICAgICBub3JtYWxpemVkQWNjZXNzb3IgPSBub3JtYWxpemVTa2luV2VpZ2h0cyhybkF0dHJpYnV0ZUFjY2Vzc29yKTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICBjb25zdCBybkJ1ZmZlclZpZXcgPSBub3JtYWxpemVkQWNjZXNzb3IuYnVmZmVyVmlldztcbiAgICAgICAgICBjb25zdCBnbHRmMkJ1ZmZlclZpZXcgPSBjcmVhdGVPclJldXNlR2x0ZjJCdWZmZXJWaWV3Rm9yVmVydGV4QXR0cmlidXRlQnVmZmVyKFxuICAgICAgICAgICAganNvbixcbiAgICAgICAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzLFxuICAgICAgICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLFxuICAgICAgICAgICAgcm5CdWZmZXJWaWV3LFxuICAgICAgICAgICAgbm9ybWFsaXplZEFjY2Vzc29yXG4gICAgICAgICAgKTtcbiAgICAgICAgICBjb25zdCBnbHRmMkFjY2Vzc29yID0gY3JlYXRlT3JSZXVzZUdsdGYyQWNjZXNzb3IoXG4gICAgICAgICAgICBqc29uLFxuICAgICAgICAgICAganNvbi5idWZmZXJWaWV3cy5pbmRleE9mKGdsdGYyQnVmZmVyVmlldyksXG4gICAgICAgICAgICBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzLFxuICAgICAgICAgICAgbm9ybWFsaXplZEFjY2Vzc29yXG4gICAgICAgICAgKTtcblxuICAgICAgICAgIGNvbnN0IGFjY2Vzc29ySWR4ID0ganNvbi5hY2Nlc3NvcnMuaW5kZXhPZihnbHRmMkFjY2Vzc29yKTtcbiAgICAgICAgICBwcmltaXRpdmUuYXR0cmlidXRlc1thdHRyaWJ1dGVOYW1lXSA9IGFjY2Vzc29ySWR4O1xuICAgICAgICB9XG4gICAgICAgIC8vIEJsZW5kU2hhcGVcbiAgICAgICAgc2V0dXBCbGVuZFNoYXBlRGF0YShcbiAgICAgICAgICBlbnRpdHksXG4gICAgICAgICAgcm5QcmltaXRpdmUsXG4gICAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICAgIGpzb24sXG4gICAgICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnMsXG4gICAgICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLFxuICAgICAgICAgIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnNcbiAgICAgICAgKTtcbiAgICAgICAgbWVzaC5wcmltaXRpdmVzW2pdID0gcHJpbWl0aXZlO1xuICAgICAgfVxuICAgICAganNvbi5tZXNoZXMucHVzaChtZXNoKTtcbiAgICB9XG4gIH1cbn1cblxuLyoqXG4gKiBDcmVhdGVzIEJ1ZmZlclZpZXdzIGFuZCBBY2Nlc3NvcnMgZm9yIGFuaW1hdGlvbiBkYXRhLlxuICpcbiAqIFByb2Nlc3NlcyBhbmltYXRpb24gZW50aXRpZXMgdG8gZXh0cmFjdCBrZXlmcmFtZSBkYXRhLCBjcmVhdGluZyB0aGUgbmVjZXNzYXJ5XG4gKiBnbFRGMiBhbmltYXRpb24gc2FtcGxlcnMsIGNoYW5uZWxzLCBhbmQgYXNzb2NpYXRlZCBidWZmZXIgdmlld3MgYW5kIGFjY2Vzc29yc1xuICogZm9yIHByb3BlciBhbmltYXRpb24gcGxheWJhY2suXG4gKlxuICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBwb3B1bGF0ZSB3aXRoIGFuaW1hdGlvbiBkYXRhXG4gKiBAcGFyYW0gZW50aXRpZXMgLSBBbmltYXRpb24gZW50aXRpZXMgdG8gcHJvY2Vzc1xuICovXG5leHBvcnQgZnVuY3Rpb24gX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mQW5pbWF0aW9uKFxuICBqc29uOiBHbHRmMkV4LFxuICBlbnRpdGllczogSUFuaW1hdGlvbkVudGl0eVtdLFxuICBvcHRpb25zPzogQW5pbWF0aW9uRXhwb3J0T3B0aW9uc1xuKTogdm9pZCB7XG4gIGxldCBzdW1PZkJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQgPSAwO1xuICBjb25zdCBidWZmZXJJZHggPSBqc29uLmV4dHJhcy5idWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXkubGVuZ3RoO1xuICBjb25zdCBhbmltYXRpb25SZWdpc3RyeSA9IG5ldyBNYXA8QW5pbWF0aW9uVHJhY2tOYW1lLCB7IGFuaW1hdGlvbjogR2x0ZjJBbmltYXRpb247IHNhbXBsZXJJZHg6IG51bWJlciB9PigpO1xuXG4gIGNvbnN0IGFjcXVpcmVBbmltYXRpb24gPSAodHJhY2tOYW1lOiBBbmltYXRpb25UcmFja05hbWUpID0+IHtcbiAgICBsZXQgZW50cnkgPSBhbmltYXRpb25SZWdpc3RyeS5nZXQodHJhY2tOYW1lKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGVudHJ5KSkge1xuICAgICAgY29uc3QgYW5pbWF0aW9uOiBHbHRmMkFuaW1hdGlvbiA9IHtcbiAgICAgICAgbmFtZTogdHJhY2tOYW1lLFxuICAgICAgICBjaGFubmVsczogW10sXG4gICAgICAgIHNhbXBsZXJzOiBbXSxcbiAgICAgIH07XG4gICAgICBqc29uLmFuaW1hdGlvbnMucHVzaChhbmltYXRpb24pO1xuICAgICAgZW50cnkgPSB7IGFuaW1hdGlvbiwgc2FtcGxlcklkeDogMCB9O1xuICAgICAgYW5pbWF0aW9uUmVnaXN0cnkuc2V0KHRyYWNrTmFtZSwgZW50cnkpO1xuICAgIH1cbiAgICByZXR1cm4gZW50cnk7XG4gIH07XG5cbiAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgIGNvbnN0IGVudGl0eSA9IGVudGl0aWVzW2ldO1xuICAgIGNvbnN0IGFuaW1hdGlvbkNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldEFuaW1hdGlvbigpO1xuICAgIGlmIChJcy5leGlzdChhbmltYXRpb25Db21wb25lbnQpKSB7XG4gICAgICBjb25zdCBybkFuaW1hdGlvblRyYWNrID0gYW5pbWF0aW9uQ29tcG9uZW50LmdldEFuaW1hdGlvbkNoYW5uZWxzT2ZUcmFjaygpO1xuICAgICAgY29uc3Qgcm5DaGFubmVscyA9IHJuQW5pbWF0aW9uVHJhY2sudmFsdWVzKCk7XG4gICAgICBmb3IgKGNvbnN0IHJuQ2hhbm5lbCBvZiBybkNoYW5uZWxzKSB7XG4gICAgICAgIGlmIChybkNoYW5uZWwudGFyZ2V0LnBhdGhOYW1lID09PSAnZWZmZWtzZWVyJykge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgY29uc3QgYW5pbWF0ZWRWYWx1ZSA9IHJuQ2hhbm5lbC5hbmltYXRlZFZhbHVlO1xuICAgICAgICBjb25zdCB0cmFja05hbWVzID0gYW5pbWF0ZWRWYWx1ZS5nZXRBbGxUcmFja05hbWVzKCk7XG4gICAgICAgIGZvciAoY29uc3QgdHJhY2tOYW1lIG9mIHRyYWNrTmFtZXMpIHtcbiAgICAgICAgICBjb25zdCB0YXJnZXRPdmVycmlkZSA9IG9wdGlvbnM/LnJlc29sdmVBbmltYXRpb25UYXJnZXQ/Lih7XG4gICAgICAgICAgICBjaGFubmVsOiBybkNoYW5uZWwsXG4gICAgICAgICAgICBlbnRpdHlJZHg6IGksXG4gICAgICAgICAgICB0cmFja05hbWUsXG4gICAgICAgICAgfSk7XG5cbiAgICAgICAgICBpZiAodGFyZ2V0T3ZlcnJpZGUgPT09IG51bGwpIHtcbiAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGFuaW1hdGlvbkVudHJ5ID0gYWNxdWlyZUFuaW1hdGlvbih0cmFja05hbWUpO1xuICAgICAgICAgIGNvbnN0IGFuaW1hdGlvbiA9IGFuaW1hdGlvbkVudHJ5LmFuaW1hdGlvbjtcblxuICAgICAgICAgIC8vIGNyZWF0ZSBhbmQgcmVnaXN0ZXIgR2x0ZjJCdWZmZXJWaWV3IGFuZCBHbHRmMkFjY2Vzc29yXG4gICAgICAgICAgLy8gICBhbmQgc2V0IElucHV0IGFuaW1hdGlvbiBkYXRhIGFzIFVpbnQ4QXJyYXkgdG8gdGhlIEdsdGYyQWNjZXNzb3JcbiAgICAgICAgICBjb25zdCB7IGlucHV0QWNjZXNzb3JJZHgsIGlucHV0QnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZCB9ID1cbiAgICAgICAgICAgIGNyZWF0ZUdsdGYyQnVmZmVyVmlld0FuZEdsdGYyQWNjZXNzb3JGb3JJbnB1dChcbiAgICAgICAgICAgICAganNvbixcbiAgICAgICAgICAgICAgYW5pbWF0ZWRWYWx1ZS5nZXRBbmltYXRpb25TYW1wbGVyKHRyYWNrTmFtZSksXG4gICAgICAgICAgICAgIGJ1ZmZlcklkeCxcbiAgICAgICAgICAgICAgc3VtT2ZCdWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkXG4gICAgICAgICAgICApO1xuXG4gICAgICAgICAgc3VtT2ZCdWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkICs9IGlucHV0QnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZDtcblxuICAgICAgICAgIC8vIGNyZWF0ZSBhbmQgcmVnaXN0ZXIgR2x0ZjJCdWZmZXJWaWV3IGFuZCBHbHRmMkFjY2Vzc29yXG4gICAgICAgICAgLy8gICBhbmQgc2V0IE91dHB1dCBhbmltYXRpb24gZGF0YSBhcyBVaW50OEFycmF5IHRvIHRoZSBHbHRmMkFjY2Vzc29yXG4gICAgICAgICAgY29uc3QgeyBvdXRwdXRBY2Nlc3NvcklkeCwgb3V0cHV0QnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZCB9ID1cbiAgICAgICAgICAgIGNyZWF0ZUdsdGYyQnVmZmVyVmlld0FuZEdsdGYyQWNjZXNzb3JGb3JPdXRwdXQoXG4gICAgICAgICAgICAgIGpzb24sXG4gICAgICAgICAgICAgIGFuaW1hdGVkVmFsdWUuZ2V0QW5pbWF0aW9uU2FtcGxlcih0cmFja05hbWUpLFxuICAgICAgICAgICAgICBybkNoYW5uZWwudGFyZ2V0LnBhdGhOYW1lLFxuICAgICAgICAgICAgICBidWZmZXJJZHgsXG4gICAgICAgICAgICAgIHN1bU9mQnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZFxuICAgICAgICAgICAgKTtcbiAgICAgICAgICBzdW1PZkJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQgKz0gb3V0cHV0QnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZDtcblxuICAgICAgICAgIC8vIENyZWF0ZSBHbHRmMkFuaW1hdGlvbkNoYW5uZWxcbiAgICAgICAgICBhbmltYXRpb25FbnRyeS5zYW1wbGVySWR4ID0gY3JlYXRlR2x0ZjJBbmltYXRpb25DaGFubmVsKFxuICAgICAgICAgICAgcm5DaGFubmVsLFxuICAgICAgICAgICAgYW5pbWF0aW9uRW50cnkuc2FtcGxlcklkeCxcbiAgICAgICAgICAgIGFuaW1hdGlvbixcbiAgICAgICAgICAgIGksXG4gICAgICAgICAgICB0YXJnZXRPdmVycmlkZSA/PyB1bmRlZmluZWRcbiAgICAgICAgICApO1xuXG4gICAgICAgICAgLy8gQ3JlYXRlIEdsdGYyQW5pbWF0aW9uU2FtcGxlclxuICAgICAgICAgIGNyZWF0ZUdsdGYyQW5pbWF0aW9uU2FtcGxlcihcbiAgICAgICAgICAgIGlucHV0QWNjZXNzb3JJZHgsXG4gICAgICAgICAgICBvdXRwdXRBY2Nlc3NvcklkeCxcbiAgICAgICAgICAgIGFuaW1hdGVkVmFsdWUuZ2V0QW5pbWF0aW9uU2FtcGxlcih0cmFja05hbWUpLFxuICAgICAgICAgICAgYW5pbWF0aW9uXG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuICBqc29uLmV4dHJhcy5idWZmZXJWaWV3Qnl0ZUxlbmd0aEFjY3VtdWxhdGVkQXJyYXkucHVzaChzdW1PZkJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWQpO1xufVxuXG4vKipcbiAqIFJlbW92ZXMgZW1wdHkgYXJyYXlzIGZyb20gdGhlIGdsVEYyIEpTT04gdG8gb3B0aW1pemUgb3V0cHV0IHNpemUuXG4gKlxuICogQWNjb3JkaW5nIHRvIGdsVEYyIHNwZWNpZmljYXRpb24sIGVtcHR5IGFycmF5cyBzaG91bGQgYmUgb21pdHRlZCByYXRoZXIgdGhhblxuICogaW5jbHVkZWQgYXMgZW1wdHkgYXJyYXlzIHRvIHJlZHVjZSBmaWxlIHNpemUgYW5kIGltcHJvdmUgcGFyc2luZyBwZXJmb3JtYW5jZS5cbiAqXG4gKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIG9iamVjdCB0byBjbGVhbiB1cFxuICovXG5leHBvcnQgZnVuY3Rpb24gX19kZWxldGVFbXB0eUFycmF5cyhqc29uOiBHbHRmMkV4KTogdm9pZCB7XG4gIGlmIChqc29uLmFjY2Vzc29ycy5sZW5ndGggPT09IDApIHtcbiAgICAoanNvbiBhcyBHbHRmMikuYWNjZXNzb3JzID0gdW5kZWZpbmVkO1xuICB9XG4gIGlmIChqc29uLmJ1ZmZlclZpZXdzLmxlbmd0aCA9PT0gMCkge1xuICAgIChqc29uIGFzIEdsdGYyKS5idWZmZXJWaWV3cyA9IHVuZGVmaW5lZDtcbiAgfVxuICBpZiAoanNvbi5tYXRlcmlhbHMubGVuZ3RoID09PSAwKSB7XG4gICAgKGpzb24gYXMgR2x0ZjIpLm1hdGVyaWFscyA9IHVuZGVmaW5lZDtcbiAgfVxuICBpZiAoanNvbi5tZXNoZXMubGVuZ3RoID09PSAwKSB7XG4gICAgKGpzb24gYXMgR2x0ZjIpLm1lc2hlcyA9IHVuZGVmaW5lZDtcbiAgfVxuICBpZiAoanNvbi5za2lucy5sZW5ndGggPT09IDApIHtcbiAgICAoanNvbiBhcyBHbHRmMikuc2tpbnMgPSB1bmRlZmluZWQ7XG4gIH1cbiAgaWYgKGpzb24udGV4dHVyZXMubGVuZ3RoID09PSAwKSB7XG4gICAgKGpzb24gYXMgR2x0ZjIpLnRleHR1cmVzID0gdW5kZWZpbmVkO1xuICB9XG4gIGlmIChqc29uLmltYWdlcy5sZW5ndGggPT09IDApIHtcbiAgICAoanNvbiBhcyBHbHRmMikuaW1hZ2VzID0gdW5kZWZpbmVkO1xuICB9XG4gIGlmIChqc29uLnNhbXBsZXJzLmxlbmd0aCA9PT0gMCkge1xuICAgIChqc29uIGFzIEdsdGYyKS5zYW1wbGVycyA9IHVuZGVmaW5lZDtcbiAgfVxuICBpZiAoanNvbi5hbmltYXRpb25zLmxlbmd0aCA9PT0gMCkge1xuICAgIChqc29uIGFzIEdsdGYyKS5hbmltYXRpb25zID0gdW5kZWZpbmVkO1xuICB9XG4gIGlmIChJcy5leGlzdChqc29uLmV4dGVuc2lvbnNVc2VkKSAmJiBqc29uLmV4dGVuc2lvbnNVc2VkLmxlbmd0aCA9PT0gMCkge1xuICAgIChqc29uIGFzIEdsdGYyKS5leHRlbnNpb25zVXNlZCA9IHVuZGVmaW5lZDtcbiAgfVxuICBpZiAoanNvbi5jYW1lcmFzLmxlbmd0aCA9PT0gMCkge1xuICAgIChqc29uIGFzIEdsdGYyKS5jYW1lcmFzID0gdW5kZWZpbmVkO1xuICB9XG4gIChqc29uIGFzIEdsdGYyKS5leHRyYXMgPSB1bmRlZmluZWQ7XG59XG5cbi8qKlxuICogQ2hlY2tzIGlmIGEgZ2xURjIgbWF0ZXJpYWwgcmVxdWlyZXMgdGFuZ2VudCB2ZWN0b3JzLlxuICpcbiAqIERldGVybWluZXMgaWYgdGhlIG1hdGVyaWFsIHVzZXMgbm9ybWFsIG1hcHBpbmcsIGNsZWFyY29hdCBub3JtYWwgbWFwcGluZyxcbiAqIG9yIGFuaXNvdHJvcHkgZmVhdHVyZXMgdGhhdCByZXF1aXJlIHRhbmdlbnQgdmVjdG9ycyBmb3IgcHJvcGVyIHJlbmRlcmluZy5cbiAqXG4gKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgZ2xURjIgbWF0ZXJpYWwgdG8gY2hlY2tcbiAqIEByZXR1cm5zIFRydWUgaWYgdGhlIG1hdGVyaWFsIHJlcXVpcmVzIHRhbmdlbnRzLCBmYWxzZSBvdGhlcndpc2VcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIF9fZG9lc01hdGVyaWFsUmVxdWlyZVRhbmdlbnRzKG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXgpOiBib29sZWFuIHtcbiAgaWYgKElzLmV4aXN0KG1hdGVyaWFsLm5vcm1hbFRleHR1cmUpKSB7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cbiAgY29uc3QgZXh0ZW5zaW9ucyA9IG1hdGVyaWFsLmV4dGVuc2lvbnMgYXMgUmVjb3JkPHN0cmluZywgYW55PiB8IHVuZGVmaW5lZDtcbiAgY29uc3QgY2xlYXJjb2F0RXh0ZW5zaW9uID0gZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc19jbGVhcmNvYXQgYXMgeyBjbGVhcmNvYXROb3JtYWxUZXh0dXJlPzogdW5rbm93biB9IHwgdW5kZWZpbmVkO1xuICBpZiAoSXMuZXhpc3QoY2xlYXJjb2F0RXh0ZW5zaW9uPy5jbGVhcmNvYXROb3JtYWxUZXh0dXJlKSkge1xuICAgIHJldHVybiB0cnVlO1xuICB9XG4gIGNvbnN0IGFuaXNvdHJvcHlFeHRlbnNpb24gPSBleHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX2FuaXNvdHJvcHkgYXMge1xuICAgIGFuaXNvdHJvcHlUZXh0dXJlPzogdW5rbm93bjtcbiAgICBhbmlzb3Ryb3B5U3RyZW5ndGg/OiBudW1iZXI7XG4gIH07XG4gIGlmIChJcy5leGlzdChhbmlzb3Ryb3B5RXh0ZW5zaW9uKSkge1xuICAgIGlmIChJcy5leGlzdChhbmlzb3Ryb3B5RXh0ZW5zaW9uLmFuaXNvdHJvcHlUZXh0dXJlKSkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIGlmIChJcy5leGlzdChhbmlzb3Ryb3B5RXh0ZW5zaW9uLmFuaXNvdHJvcHlTdHJlbmd0aCkgJiYgYW5pc290cm9weUV4dGVuc2lvbi5hbmlzb3Ryb3B5U3RyZW5ndGggIT09IDApIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgfVxuICByZXR1cm4gZmFsc2U7XG59XG5cbi8qKlxuICogQ29sbGVjdHMgdXNlZCB0ZXh0dXJlIGNvb3JkaW5hdGUgc2V0IGluZGljZXMgZnJvbSBhIGdsVEYyIG1hdGVyaWFsLlxuICpcbiAqIFdhbGtzIHRoZSB3aG9sZSBtYXRlcmlhbCwgc28gdGhhdCBldmVyeSB0ZXh0dXJlSW5mbyBjb3VudHMgKGNvcmUsIGBLSFJfbWF0ZXJpYWxzXypgIGFuZCBhbnkgb3RoZXIgZXh0ZW5zaW9uIGFcbiAqIG1hdGVyaWFsIHR5cGUncyBnbFRGIGJpbmRpbmdzIHdyaXRlKTogYW4gb2JqZWN0IHdpdGggYSBudW1lcmljIGBpbmRleGAgdXNlcyBpdHMgYHRleENvb3JkYCAoZGVmYXVsdCAwKSBhbmQgdGhlXG4gKiBgdGV4Q29vcmRgIG92ZXJyaWRlIG9mIGl0cyBgS0hSX3RleHR1cmVfdHJhbnNmb3JtYC5cbiAqXG4gKiBAcGFyYW0gbWF0ZXJpYWwgLSBUaGUgZ2xURjIgbWF0ZXJpYWwgdG8gYW5hbHl6ZVxuICogQHJldHVybnMgU2V0IG9mIHVzZWQgdGV4dHVyZSBjb29yZGluYXRlIHNldCBpbmRpY2VzXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfX2NvbGxlY3RVc2VkVGV4Q29vcmRTZXRJbmRpY2VzKG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXgpOiBTZXQ8bnVtYmVyPiB7XG4gIGNvbnN0IHVzZWRUZXhDb29yZHMgPSBuZXcgU2V0PG51bWJlcj4oKTtcbiAgY29uc3QgdmlzaXQgPSAobm9kZTogdW5rbm93bikgPT4ge1xuICAgIGlmIChub2RlID09IG51bGwgfHwgdHlwZW9mIG5vZGUgIT09ICdvYmplY3QnKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGlmIChBcnJheS5pc0FycmF5KG5vZGUpKSB7XG4gICAgICBub2RlLmZvckVhY2godmlzaXQpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBpbmZvID0gbm9kZSBhcyB7XG4gICAgICBpbmRleD86IHVua25vd247XG4gICAgICB0ZXhDb29yZD86IHVua25vd247XG4gICAgICBleHRlbnNpb25zPzogeyBLSFJfdGV4dHVyZV90cmFuc2Zvcm0/OiB7IHRleENvb3JkPzogdW5rbm93biB9IH07XG4gICAgfTtcbiAgICBpZiAodHlwZW9mIGluZm8uaW5kZXggPT09ICdudW1iZXInKSB7XG4gICAgICB1c2VkVGV4Q29vcmRzLmFkZCh0eXBlb2YgaW5mby50ZXhDb29yZCA9PT0gJ251bWJlcicgPyBpbmZvLnRleENvb3JkIDogMCk7XG4gICAgICBjb25zdCB0cmFuc2Zvcm1UZXhDb29yZCA9IGluZm8uZXh0ZW5zaW9ucz8uS0hSX3RleHR1cmVfdHJhbnNmb3JtPy50ZXhDb29yZDtcbiAgICAgIGlmICh0eXBlb2YgdHJhbnNmb3JtVGV4Q29vcmQgPT09ICdudW1iZXInKSB7XG4gICAgICAgIHVzZWRUZXhDb29yZHMuYWRkKHRyYW5zZm9ybVRleENvb3JkKTtcbiAgICAgIH1cbiAgICB9XG4gICAgZm9yIChjb25zdCB2YWx1ZSBvZiBPYmplY3QudmFsdWVzKG5vZGUpKSB7XG4gICAgICB2aXNpdCh2YWx1ZSk7XG4gICAgfVxuICB9O1xuICB2aXNpdChtYXRlcmlhbCk7XG4gIHJldHVybiB1c2VkVGV4Q29vcmRzO1xufVxuXG4vKipcbiAqIFBydW5lcyB1bnVzZWQgdmVydGV4IGF0dHJpYnV0ZXMgZnJvbSBhIHByaW1pdGl2ZSBiYXNlZCBvbiBtYXRlcmlhbCByZXF1aXJlbWVudHMuXG4gKlxuICogUmVtb3ZlcyB2ZXJ0ZXggYXR0cmlidXRlcyB0aGF0IGFyZSBub3QgbmVlZGVkIGJ5IHRoZSBtYXRlcmlhbCwgc3VjaCBhc1xuICogVEFOR0VOVCBpZiBub3QgcmVxdWlyZWQsIGFuZCB1bnVzZWQgVEVYQ09PUkQgc2V0cyB0byBvcHRpbWl6ZSB0aGUgb3V0cHV0LlxuICpcbiAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgZ2xURjIgcHJpbWl0aXZlIHRvIHBydW5lIGF0dHJpYnV0ZXMgZnJvbVxuICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIGdsVEYyIG1hdGVyaWFsIHRvIGNoZWNrIHJlcXVpcmVtZW50cyBhZ2FpbnN0XG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBfX3BydW5lVW51c2VkVmVydGV4QXR0cmlidXRlcyhwcmltaXRpdmU6IEdsdGYyUHJpbWl0aXZlLCBtYXRlcmlhbDogR2x0ZjJNYXRlcmlhbEV4KTogdm9pZCB7XG4gIC8vIFNraXAgcHJ1bmluZyBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHMgYXMgdGhleSBtYXkgcmVxdWlyZSBhbnkgdmVydGV4IGF0dHJpYnV0ZXNcbiAgaWYgKG1hdGVyaWFsLmV4dGVuc2lvbnM/LlJIT0RPTklURV9tYXRlcmlhbHNfbm9kZSAhPSBudWxsKSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgY29uc3QgYXR0cmlidXRlcyA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVzIGFzIFJlY29yZDxzdHJpbmcsIG51bWJlciB8IHVuZGVmaW5lZD47XG5cbiAgaWYgKCFfX2RvZXNNYXRlcmlhbFJlcXVpcmVUYW5nZW50cyhtYXRlcmlhbCkgJiYgSXMuZXhpc3QoYXR0cmlidXRlcy5UQU5HRU5UKSkge1xuICAgIGF0dHJpYnV0ZXMuVEFOR0VOVCA9IHVuZGVmaW5lZDtcbiAgfVxuXG4gIGNvbnN0IHVzZWRUZXhDb29yZHMgPSBfX2NvbGxlY3RVc2VkVGV4Q29vcmRTZXRJbmRpY2VzKG1hdGVyaWFsKTtcbiAgaWYgKHVzZWRUZXhDb29yZHMuc2l6ZSA9PT0gMCkge1xuICAgIGZvciAoY29uc3QgYXR0cmlidXRlTmFtZSBvZiBPYmplY3Qua2V5cyhhdHRyaWJ1dGVzKSkge1xuICAgICAgaWYgKGF0dHJpYnV0ZU5hbWUuc3RhcnRzV2l0aCgnVEVYQ09PUkRfJykpIHtcbiAgICAgICAgZGVsZXRlIGF0dHJpYnV0ZXNbYXR0cmlidXRlTmFtZV07XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybjtcbiAgfVxuXG4gIGZvciAoY29uc3QgYXR0cmlidXRlTmFtZSBvZiBPYmplY3Qua2V5cyhhdHRyaWJ1dGVzKSkge1xuICAgIGlmICghYXR0cmlidXRlTmFtZS5zdGFydHNXaXRoKCdURVhDT09SRF8nKSkge1xuICAgICAgY29udGludWU7XG4gICAgfVxuICAgIGNvbnN0IHRleENvb3JkSW5kZXggPSBOdW1iZXIoYXR0cmlidXRlTmFtZS5zdWJzdHJpbmcoJ1RFWENPT1JEXycubGVuZ3RoKSk7XG4gICAgaWYgKE51bWJlci5pc05hTih0ZXhDb29yZEluZGV4KSB8fCAhdXNlZFRleENvb3Jkcy5oYXModGV4Q29vcmRJbmRleCkpIHtcbiAgICAgIGRlbGV0ZSBhdHRyaWJ1dGVzW2F0dHJpYnV0ZU5hbWVdO1xuICAgIH1cbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gX19yZW1vdmVVbnVzZWRBY2Nlc3NvcnNBbmRCdWZmZXJWaWV3cyhqc29uOiBHbHRmMkV4KSB7XG4gIGlmIChqc29uLmFjY2Vzc29ycy5sZW5ndGggPT09IDApIHtcbiAgICBfX3JlY2FsY3VsYXRlQnVmZmVyVmlld0FjY3VtdWxhdG9ycyhqc29uKTtcbiAgICByZXR1cm47XG4gIH1cblxuICBfX3JlbW92ZVVudXNlZEFjY2Vzc29ycyhqc29uKTtcblxuICBpZiAoanNvbi5idWZmZXJWaWV3cy5sZW5ndGggPT09IDApIHtcbiAgICBfX3JlY2FsY3VsYXRlQnVmZmVyVmlld0FjY3VtdWxhdG9ycyhqc29uKTtcbiAgICByZXR1cm47XG4gIH1cblxuICBfX3JlbW92ZVVudXNlZEJ1ZmZlclZpZXdzKGpzb24pO1xuICBfX3JlY2FsY3VsYXRlQnVmZmVyVmlld0FjY3VtdWxhdG9ycyhqc29uKTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fcmVtb3ZlVW51c2VkQWNjZXNzb3JzKGpzb246IEdsdGYyRXgpIHtcbiAgY29uc3QgdXNlZEFjY2Vzc29ySW5kaWNlcyA9IF9fY29sbGVjdFVzZWRBY2Nlc3NvckluZGljZXMoanNvbik7XG4gIGNvbnN0IHJlc3VsdCA9IF9fZmlsdGVySXRlbXNCeVVzYWdlKGpzb24uYWNjZXNzb3JzLCB1c2VkQWNjZXNzb3JJbmRpY2VzKTtcbiAgaWYgKCFyZXN1bHQpIHtcbiAgICByZXR1cm47XG4gIH1cblxuICBjb25zdCB7IGZpbHRlcmVkLCBpbmRleE1hcCB9ID0gcmVzdWx0O1xuICBqc29uLmFjY2Vzc29ycyA9IGZpbHRlcmVkO1xuICBfX3JlbWFwQWNjZXNzb3JSZWZlcmVuY2VzKGpzb24sIGluZGV4TWFwKTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fY29sbGVjdFVzZWRBY2Nlc3NvckluZGljZXMoanNvbjogR2x0ZjJFeCkge1xuICBjb25zdCB1c2VkQWNjZXNzb3JJbmRpY2VzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gIGNvbnN0IHJlZ2lzdGVyQWNjZXNzb3IgPSAoY2FuZGlkYXRlOiB1bmtub3duKSA9PiB7XG4gICAgaWYgKHR5cGVvZiBjYW5kaWRhdGUgPT09ICdudW1iZXInICYmIGNhbmRpZGF0ZSA+PSAwKSB7XG4gICAgICB1c2VkQWNjZXNzb3JJbmRpY2VzLmFkZChjYW5kaWRhdGUpO1xuICAgIH1cbiAgfTtcblxuICBfX2NvbGxlY3RBY2Nlc3NvckluZGljZXNGcm9tTWVzaGVzKGpzb24sIHJlZ2lzdGVyQWNjZXNzb3IpO1xuICBfX2NvbGxlY3RBY2Nlc3NvckluZGljZXNGcm9tU2tpbnMoanNvbiwgcmVnaXN0ZXJBY2Nlc3Nvcik7XG4gIF9fY29sbGVjdEFjY2Vzc29ySW5kaWNlc0Zyb21BbmltYXRpb25zKGpzb24sIHJlZ2lzdGVyQWNjZXNzb3IpO1xuXG4gIHJldHVybiB1c2VkQWNjZXNzb3JJbmRpY2VzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gX19jb2xsZWN0QWNjZXNzb3JJbmRpY2VzRnJvbU1lc2hlcyhqc29uOiBHbHRmMkV4LCByZWdpc3RlcjogKGNhbmRpZGF0ZTogdW5rbm93bikgPT4gdm9pZCkge1xuICBpZiAoSXMubm90LmV4aXN0KGpzb24ubWVzaGVzKSkge1xuICAgIHJldHVybjtcbiAgfVxuICBmb3IgKGNvbnN0IG1lc2ggb2YganNvbi5tZXNoZXMpIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KG1lc2g/LnByaW1pdGl2ZXMpKSB7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgbWVzaC5wcmltaXRpdmVzKSB7XG4gICAgICByZWdpc3RlcihwcmltaXRpdmUuaW5kaWNlcyk7XG4gICAgICBjb25zdCBhdHRyaWJ1dGVzID0gcHJpbWl0aXZlLmF0dHJpYnV0ZXMgYXMgUmVjb3JkPHN0cmluZywgbnVtYmVyIHwgdW5kZWZpbmVkPiB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChJcy5leGlzdChhdHRyaWJ1dGVzKSkge1xuICAgICAgICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhhdHRyaWJ1dGVzKSkge1xuICAgICAgICAgIHJlZ2lzdGVyKGF0dHJpYnV0ZXNba2V5XSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChBcnJheS5pc0FycmF5KHByaW1pdGl2ZS50YXJnZXRzKSkge1xuICAgICAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiBwcmltaXRpdmUudGFyZ2V0cykge1xuICAgICAgICAgIGNvbnN0IHRhcmdldEF0dHJpYnV0ZXMgPSB0YXJnZXQgYXMgUmVjb3JkPHN0cmluZywgbnVtYmVyIHwgdW5kZWZpbmVkPjtcbiAgICAgICAgICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyh0YXJnZXRBdHRyaWJ1dGVzKSkge1xuICAgICAgICAgICAgcmVnaXN0ZXIodGFyZ2V0QXR0cmlidXRlc1trZXldKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fY29sbGVjdEFjY2Vzc29ySW5kaWNlc0Zyb21Ta2lucyhqc29uOiBHbHRmMkV4LCByZWdpc3RlcjogKGNhbmRpZGF0ZTogdW5rbm93bikgPT4gdm9pZCkge1xuICBpZiAoSXMubm90LmV4aXN0KGpzb24uc2tpbnMpKSB7XG4gICAgcmV0dXJuO1xuICB9XG4gIGZvciAoY29uc3Qgc2tpbiBvZiBqc29uLnNraW5zKSB7XG4gICAgcmVnaXN0ZXIoc2tpbi5pbnZlcnNlQmluZE1hdHJpY2VzKTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gX19jb2xsZWN0QWNjZXNzb3JJbmRpY2VzRnJvbUFuaW1hdGlvbnMoanNvbjogR2x0ZjJFeCwgcmVnaXN0ZXI6IChjYW5kaWRhdGU6IHVua25vd24pID0+IHZvaWQpIHtcbiAgaWYgKElzLm5vdC5leGlzdChqc29uLmFuaW1hdGlvbnMpKSB7XG4gICAgcmV0dXJuO1xuICB9XG4gIGZvciAoY29uc3QgYW5pbWF0aW9uIG9mIGpzb24uYW5pbWF0aW9ucykge1xuICAgIGlmIChJcy5ub3QuZXhpc3QoYW5pbWF0aW9uPy5zYW1wbGVycykpIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBmb3IgKGNvbnN0IHNhbXBsZXIgb2YgYW5pbWF0aW9uLnNhbXBsZXJzKSB7XG4gICAgICByZWdpc3RlcihzYW1wbGVyLmlucHV0KTtcbiAgICAgIHJlZ2lzdGVyKHNhbXBsZXIub3V0cHV0KTtcbiAgICB9XG4gIH1cbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fcmVtYXBBY2Nlc3NvclJlZmVyZW5jZXMoanNvbjogR2x0ZjJFeCwgaW5kZXhNYXA6IE1hcDxudW1iZXIsIG51bWJlcj4pIHtcbiAgY29uc3QgbWFwQWNjZXNzb3JJbmRleCA9IChjYW5kaWRhdGU6IHVua25vd24pOiBudW1iZXIgfCB1bmRlZmluZWQgPT4ge1xuICAgIGlmICh0eXBlb2YgY2FuZGlkYXRlICE9PSAnbnVtYmVyJykge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIGluZGV4TWFwLmdldChjYW5kaWRhdGUpO1xuICB9O1xuXG4gIGlmIChJcy5leGlzdChqc29uLm1lc2hlcykpIHtcbiAgICBmb3IgKGNvbnN0IG1lc2ggb2YganNvbi5tZXNoZXMpIHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QobWVzaD8ucHJpbWl0aXZlcykpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiBtZXNoLnByaW1pdGl2ZXMpIHtcbiAgICAgICAgaWYgKHR5cGVvZiBwcmltaXRpdmUuaW5kaWNlcyA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgICBjb25zdCBtYXBwZWQgPSBtYXBBY2Nlc3NvckluZGV4KHByaW1pdGl2ZS5pbmRpY2VzKTtcbiAgICAgICAgICBwcmltaXRpdmUuaW5kaWNlcyA9IHR5cGVvZiBtYXBwZWQgPT09ICdudW1iZXInID8gbWFwcGVkIDogdW5kZWZpbmVkO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGF0dHJpYnV0ZXMgPSBwcmltaXRpdmUuYXR0cmlidXRlcyBhcyBSZWNvcmQ8c3RyaW5nLCBudW1iZXIgfCB1bmRlZmluZWQ+IHwgdW5kZWZpbmVkO1xuICAgICAgICBfX3JlbWFwQWNjZXNzb3JBdHRyaWJ1dGVSZWNvcmQoYXR0cmlidXRlcywgbWFwQWNjZXNzb3JJbmRleCk7XG4gICAgICAgIGlmIChBcnJheS5pc0FycmF5KHByaW1pdGl2ZS50YXJnZXRzKSkge1xuICAgICAgICAgIGZvciAoY29uc3QgdGFyZ2V0IG9mIHByaW1pdGl2ZS50YXJnZXRzKSB7XG4gICAgICAgICAgICBfX3JlbWFwQWNjZXNzb3JBdHRyaWJ1dGVSZWNvcmQodGFyZ2V0IGFzIFJlY29yZDxzdHJpbmcsIG51bWJlciB8IHVuZGVmaW5lZD4sIG1hcEFjY2Vzc29ySW5kZXgpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIGlmIChJcy5leGlzdChqc29uLnNraW5zKSkge1xuICAgIGZvciAoY29uc3Qgc2tpbiBvZiBqc29uLnNraW5zKSB7XG4gICAgICBpZiAodHlwZW9mIHNraW4uaW52ZXJzZUJpbmRNYXRyaWNlcyA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgY29uc3QgbWFwcGVkID0gbWFwQWNjZXNzb3JJbmRleChza2luLmludmVyc2VCaW5kTWF0cmljZXMpO1xuICAgICAgICBza2luLmludmVyc2VCaW5kTWF0cmljZXMgPSB0eXBlb2YgbWFwcGVkID09PSAnbnVtYmVyJyA/IG1hcHBlZCA6IHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBpZiAoSXMuZXhpc3QoanNvbi5hbmltYXRpb25zKSkge1xuICAgIGZvciAoY29uc3QgYW5pbWF0aW9uIG9mIGpzb24uYW5pbWF0aW9ucykge1xuICAgICAgaWYgKElzLm5vdC5leGlzdChhbmltYXRpb24/LnNhbXBsZXJzKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGZvciAoY29uc3Qgc2FtcGxlciBvZiBhbmltYXRpb24uc2FtcGxlcnMpIHtcbiAgICAgICAgY29uc3QgbWFwcGVkSW5wdXQgPSBtYXBBY2Nlc3NvckluZGV4KHNhbXBsZXIuaW5wdXQpO1xuICAgICAgICBjb25zdCBtYXBwZWRPdXRwdXQgPSBtYXBBY2Nlc3NvckluZGV4KHNhbXBsZXIub3V0cHV0KTtcbiAgICAgICAgaWYgKHR5cGVvZiBtYXBwZWRJbnB1dCA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgICBzYW1wbGVyLmlucHV0ID0gbWFwcGVkSW5wdXQ7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKHR5cGVvZiBtYXBwZWRPdXRwdXQgPT09ICdudW1iZXInKSB7XG4gICAgICAgICAgc2FtcGxlci5vdXRwdXQgPSBtYXBwZWRPdXRwdXQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fcmVtYXBBY2Nlc3NvckF0dHJpYnV0ZVJlY29yZChcbiAgYXR0cmlidXRlczogUmVjb3JkPHN0cmluZywgbnVtYmVyIHwgdW5kZWZpbmVkPiB8IHVuZGVmaW5lZCxcbiAgbWFwQWNjZXNzb3JJbmRleDogKGNhbmRpZGF0ZTogdW5rbm93bikgPT4gbnVtYmVyIHwgdW5kZWZpbmVkXG4pIHtcbiAgaWYgKElzLm5vdC5leGlzdChhdHRyaWJ1dGVzKSkge1xuICAgIHJldHVybjtcbiAgfVxuICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhhdHRyaWJ1dGVzKSkge1xuICAgIGNvbnN0IG1hcHBlZCA9IG1hcEFjY2Vzc29ySW5kZXgoYXR0cmlidXRlc1trZXldKTtcbiAgICBpZiAodHlwZW9mIG1hcHBlZCA9PT0gJ251bWJlcicpIHtcbiAgICAgIGF0dHJpYnV0ZXNba2V5XSA9IG1hcHBlZDtcbiAgICB9IGVsc2Uge1xuICAgICAgZGVsZXRlIGF0dHJpYnV0ZXNba2V5XTtcbiAgICB9XG4gIH1cbn1cblxuZXhwb3J0IGZ1bmN0aW9uIF9fcmVtb3ZlVW51c2VkQnVmZmVyVmlld3MoanNvbjogR2x0ZjJFeCkge1xuICBjb25zdCB1c2VkQnVmZmVyVmlld0luZGljZXMgPSBfX2NvbGxlY3RVc2VkQnVmZmVyVmlld0luZGljZXMoanNvbik7XG4gIGNvbnN0IHJlc3VsdCA9IF9fZmlsdGVySXRlbXNCeVVzYWdlKGpzb24uYnVmZmVyVmlld3MsIHVzZWRCdWZmZXJWaWV3SW5kaWNlcyk7XG4gIGlmICghcmVzdWx0KSB7XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgY29uc3QgeyBmaWx0ZXJlZCwgaW5kZXhNYXAgfSA9IHJlc3VsdDtcbiAganNvbi5idWZmZXJWaWV3cyA9IGZpbHRlcmVkO1xuICBfX3JlbWFwQnVmZmVyVmlld1JlZmVyZW5jZXMoanNvbiwgaW5kZXhNYXApO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gX19jb2xsZWN0VXNlZEJ1ZmZlclZpZXdJbmRpY2VzKGpzb246IEdsdGYyRXgpIHtcbiAgY29uc3QgdXNlZEJ1ZmZlclZpZXdJbmRpY2VzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gIGZvciAoY29uc3QgYWNjZXNzb3Igb2YganNvbi5hY2Nlc3NvcnMpIHtcbiAgICBpZiAodHlwZW9mIGFjY2Vzc29yLmJ1ZmZlclZpZXcgPT09ICdudW1iZXInKSB7XG4gICAgICB1c2VkQnVmZmVyVmlld0luZGljZXMuYWRkKGFjY2Vzc29yLmJ1ZmZlclZpZXcpO1xuICAgIH1cbiAgfVxuICBpZiAoSXMuZXhpc3QoanNvbi5pbWFnZXMpKSB7XG4gICAgZm9yIChjb25zdCBpbWFnZSBvZiBqc29uLmltYWdlcykge1xuICAgICAgaWYgKHR5cGVvZiBpbWFnZS5idWZmZXJWaWV3ID09PSAnbnVtYmVyJykge1xuICAgICAgICB1c2VkQnVmZmVyVmlld0luZGljZXMuYWRkKGltYWdlLmJ1ZmZlclZpZXcpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuICByZXR1cm4gdXNlZEJ1ZmZlclZpZXdJbmRpY2VzO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gX19yZW1hcEJ1ZmZlclZpZXdSZWZlcmVuY2VzKGpzb246IEdsdGYyRXgsIGluZGV4TWFwOiBNYXA8bnVtYmVyLCBudW1iZXI+KSB7XG4gIGZvciAoY29uc3QgYWNjZXNzb3Igb2YganNvbi5hY2Nlc3NvcnMpIHtcbiAgICBpZiAodHlwZW9mIGFjY2Vzc29yLmJ1ZmZlclZpZXcgPT09ICdudW1iZXInKSB7XG4gICAgICBjb25zdCBtYXBwZWQgPSBpbmRleE1hcC5nZXQoYWNjZXNzb3IuYnVmZmVyVmlldyk7XG4gICAgICBhY2Nlc3Nvci5idWZmZXJWaWV3ID0gdHlwZW9mIG1hcHBlZCA9PT0gJ251bWJlcicgPyBtYXBwZWQgOiB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG5cbiAgaWYgKElzLmV4aXN0KGpzb24uaW1hZ2VzKSkge1xuICAgIGZvciAoY29uc3QgaW1hZ2Ugb2YganNvbi5pbWFnZXMpIHtcbiAgICAgIGlmICh0eXBlb2YgaW1hZ2UuYnVmZmVyVmlldyA9PT0gJ251bWJlcicpIHtcbiAgICAgICAgY29uc3QgbWFwcGVkID0gaW5kZXhNYXAuZ2V0KGltYWdlLmJ1ZmZlclZpZXcpO1xuICAgICAgICBpbWFnZS5idWZmZXJWaWV3ID0gdHlwZW9mIG1hcHBlZCA9PT0gJ251bWJlcicgPyBtYXBwZWQgOiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBfX2ZpbHRlckl0ZW1zQnlVc2FnZTxUPihcbiAgaXRlbXM6IFRbXSxcbiAgdXNlZEluZGljZXM6IFNldDxudW1iZXI+XG4pOiB7IGZpbHRlcmVkOiBUW107IGluZGV4TWFwOiBNYXA8bnVtYmVyLCBudW1iZXI+IH0gfCB1bmRlZmluZWQge1xuICBpZiAodXNlZEluZGljZXMuc2l6ZSA9PT0gaXRlbXMubGVuZ3RoKSB7XG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIGNvbnN0IGZpbHRlcmVkOiBUW10gPSBbXTtcbiAgY29uc3QgaW5kZXhNYXAgPSBuZXcgTWFwPG51bWJlciwgbnVtYmVyPigpO1xuICBpdGVtcy5mb3JFYWNoKChpdGVtLCBpZHgpID0+IHtcbiAgICBpZiAodXNlZEluZGljZXMuaGFzKGlkeCkpIHtcbiAgICAgIGluZGV4TWFwLnNldChpZHgsIGZpbHRlcmVkLmxlbmd0aCk7XG4gICAgICBmaWx0ZXJlZC5wdXNoKGl0ZW0pO1xuICAgIH1cbiAgfSk7XG5cbiAgcmV0dXJuIHsgZmlsdGVyZWQsIGluZGV4TWFwIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBfX3JlY2FsY3VsYXRlQnVmZmVyVmlld0FjY3VtdWxhdG9ycyhqc29uOiBHbHRmMkV4KSB7XG4gIGlmIChJcy5ub3QuZXhpc3QoanNvbi5idWZmZXJzKSB8fCBqc29uLmJ1ZmZlcnMubGVuZ3RoID09PSAwKSB7XG4gICAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5ID0gW107XG4gICAgcmV0dXJuO1xuICB9XG5cbiAgY29uc3QgYWNjdW11bGF0b3JzID0gbmV3IEFycmF5KGpzb24uYnVmZmVycy5sZW5ndGgpLmZpbGwoMCk7XG4gIGZvciAoY29uc3QgYnVmZmVyVmlldyBvZiBqc29uLmJ1ZmZlclZpZXdzKSB7XG4gICAgY29uc3QgYnVmZmVySWR4ID0gdHlwZW9mIGJ1ZmZlclZpZXcuYnVmZmVyID09PSAnbnVtYmVyJyA/IGJ1ZmZlclZpZXcuYnVmZmVyIDogMDtcbiAgICBjb25zdCBzb3VyY2VMZW5ndGggPSBidWZmZXJWaWV3LmV4dHJhcz8udWludDhBcnJheT8uYnl0ZUxlbmd0aDtcbiAgICBjb25zdCBlZmZlY3RpdmVMZW5ndGggPSBNYXRoLm1heChidWZmZXJWaWV3LmJ5dGVMZW5ndGgsIElzLmV4aXN0KHNvdXJjZUxlbmd0aCkgPyBzb3VyY2VMZW5ndGghIDogMCk7XG4gICAgY29uc3QgYWxpZ25lZExlbmd0aCA9IERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhlZmZlY3RpdmVMZW5ndGgsIDQpO1xuICAgIGFjY3VtdWxhdG9yc1tidWZmZXJJZHhdICs9IGFsaWduZWRMZW5ndGg7XG4gIH1cbiAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5ID0gYWNjdW11bGF0b3JzO1xufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQTJCQSxTQUFTLGlCQUFpQiwrQkFBK0I7QUFDekQsU0FBUyxpQkFBbUU7QUFDNUUsU0FBUyxxQkFBc0Q7QUFDL0QsU0FBUyx1QkFBdUI7QUFDaEMsU0FBUyxxQkFBcUI7QUFFOUIsU0FBUyx1QkFBdUI7QUFJaEMsU0FBUyxzQkFBc0I7QUFDL0IsU0FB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O0FBQ3pDLFFBQU0sUUFBUSxDQUFDLE1BQU0sUUFBUTtBQUMzQixRQUFJLFlBQVksSUFBSSxHQUFHLEdBQUc7QUFDeEIsZUFBUyxJQUFJLEtBQUssU0FBUyxNQUFNO0FBQ2pDLGVBQVMsS0FBSyxJQUFJO0FBQUEsSUFDcEI7QUFBQSxFQUNGLENBQUM7QUFFRCxTQUFPLEVBQUUsVUFBVSxTQUFTO0FBQzlCO0FBRU8sU0FBUyxvQ0FBb0MsTUFBZTtBQTFwRm5FO0FBMnBGRSxNQUFJLEdBQUcsSUFBSSxNQUFNLEtBQUssT0FBTyxLQUFLLEtBQUssUUFBUSxXQUFXLEdBQUc7QUFDM0QsU0FBSyxPQUFPLHVDQUF1QyxDQUFDO0FBQ3BEO0FBQUEsRUFDRjtBQUVBLFFBQU0sZUFBZSxJQUFJLE1BQU0sS0FBSyxRQUFRLE1BQU0sRUFBRSxLQUFLLENBQUM7QUFDMUQsYUFBVyxjQUFjLEtBQUssYUFBYTtBQUN6QyxVQUFNLFlBQVksT0FBTyxXQUFXLFdBQVcsV0FBVyxXQUFXLFNBQVM7QUFDOUUsVUFBTSxnQkFBZSxzQkFBVyxXQUFYLG1CQUFtQixlQUFuQixtQkFBK0I7QUFDcEQsVUFBTSxrQkFBa0IsS0FBSyxJQUFJLFdBQVcsWUFBWSxHQUFHLE1BQU0sWUFBWSxJQUFJLGVBQWdCLENBQUM7QUFDbEcsVUFBTSxnQkFBZ0IsU0FBUyxnQkFBZ0IsaUJBQWlCLENBQUM7QUFDakUsaUJBQWEsU0FBUyxLQUFLO0FBQUEsRUFDN0I7QUFDQSxPQUFLLE9BQU8sdUNBQXVDO0FBQ3JEOyIsCiAgIm5hbWVzIjogWyJnbHRmMkJ1ZmZlclZpZXciLCAiZ2x0ZjJBY2Nlc3NvciIsICJyZXNvbHZlZEJ5dGVTdHJpZGUiLCAiX2EiXQp9Cg==
