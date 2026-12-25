// src/foundation/geometry/Primitive.ts
import { RnObject } from "../core/RnObject.js";
import { BufferUse } from "../definitions/BufferUse.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { createClassicUberMaterial } from "../helpers/materials/createClassicUberMaterial.js";
import { AABB } from "../math/AABB.js";
import { MutableVector3 } from "../math/MutableVector3.js";
import { Vector3 } from "../math/Vector3.js";
import { DataUtil } from "../misc/DataUtil.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { None, Some } from "../misc/Option.js";
import { RnException } from "../misc/RnException.js";
import {
  PrimitiveSortKey_BitLength_Material,
  PrimitiveSortKey_BitLength_PrimitiveType,
  PrimitiveSortKey_BitLength_RenderQueue,
  PrimitiveSortKey_BitLength_TranslucencyType,
  PrimitiveSortKey_BitOffset_Material,
  PrimitiveSortKey_BitOffset_PrimitiveType,
  PrimitiveSortKey_BitOffset_RenderQueue,
  PrimitiveSortKey_BitOffset_TranslucencyType
} from "./types/GeometryTypes.js";
var _Primitive = class _Primitive extends RnObject {
  /**
   * Creates a new Primitive instance.
   * Initializes the primitive with a default material if none exists.
   */
  constructor(engine) {
    super();
    this.Fl = PrimitiveMode.Unknown;
    this.Il = /* @__PURE__ */ new Map();
    this.Yl = "";
    this.Bl = /* @__PURE__ */ new Map();
    this.Dl = new None();
    this.Jl = -1;
    // start ID from zero
    this.Ll = new AABB();
    this.Ol = [];
    this.Ml = -1;
    this._sortkey = 0;
    this._viewDepth = 0;
    this.Tl = 0;
    this.Ul = 0;
    this.Vl = "";
    this.c = engine;
    if (_Primitive.Kl == null) {
      _Primitive.Kl = createClassicUberMaterial(this.c, {
        isSkinning: true,
        isLighting: true
      });
    }
    this.Gl = _Primitive.Kl;
    this._prevMaterial = new WeakRef(_Primitive.Kl);
  }
  /**
   * Calculates a unique fingerprint string for the primitive based on its properties.
   * The fingerprint includes mode, indices, targets, and attributes configuration.
   * This is used for efficient primitive comparison and caching.
   */
  calcFingerPrint() {
    let str = "";
    str += this.Fl.index;
    if (this.Dl.has()) {
      str += this.getRenderIndexBitSize();
    }
    str += this.targets.length;
    str += _Primitive.getPrimitiveIdxHasMorph(this.Jl);
    for (const [semantic, accessor] of this.Bl) {
      str += semantic;
      str += accessor.componentType.webgpu + accessor.compositionType.webgpu;
      str += accessor.actualByteStride;
    }
    this.Vl = str;
  }
  /**
   * Gets the cached fingerprint string of the primitive.
   * @returns The fingerprint string used for primitive identification
   */
  _getFingerPrint() {
    return this.Vl;
  }
  /**
   * Gets the index bit size used for rendering. Primitives merged into a multi-draw
   * group use the shared uint32 index buffer regardless of their source accessor type.
   */
  getRenderIndexBitSize() {
    if (!this.Dl.has()) {
      return "uint16";
    }
    if (this.El != null) {
      return "uint32";
    }
    return this.getIndexBitSize();
  }
  /** The engine that owns this primitive (used to scope engine-wide scans). */
  get _engine() {
    return this.c;
  }
  /** The multi-draw group this primitive belongs to, if any. */
  get _multiDrawGroup() {
    return this.El;
  }
  /** The entry of this primitive inside its multi-draw group. */
  get _multiDrawEntry() {
    if (this.El == null || this.Ml < 0) {
      return void 0;
    }
    return this.El.entries[this.Ml];
  }
  /**
   * Associates this primitive with a multi-draw group entry and shares the group's
   * GPU handles. The caller is responsible for the group's GPU resources.
   * @internal
   */
  _setMultiDrawGroup(group, entryIndex) {
    this.El = group;
    this.Ml = entryIndex;
    this.Cl = group.vertexHandles;
    this.calcFingerPrint();
  }
  /**
   * Detaches this primitive from its multi-draw group.
   * @internal
   */
  _clearMultiDrawGroup() {
    this.El = void 0;
    this.Ml = -1;
    this.Cl = void 0;
    this.calcFingerPrint();
  }
  /**
   * Gets the index of a primitive with morph targets by its UID.
   * @param primitiveUid - The unique identifier of the primitive
   * @returns The index if the primitive has morph targets, otherwise undefined
   */
  static getPrimitiveIdxHasMorph(primitiveUid) {
    return this.Rl.get(primitiveUid);
  }
  /**
   * Gets a primitive with morph targets by its index.
   * @param primitiveIdx - The index of the primitive in the morph targets collection
   * @returns The primitive if found and still exists, otherwise undefined
   */
  static getPrimitiveHasMorph(primitiveIdx) {
    return this.Sl.get(primitiveIdx);
  }
  /**
   * Determines the bit size required for indices based on the index accessor type.
   * @returns 'uint16' for unsigned short/byte indices, 'uint32' for unsigned int indices
   * @throws Error if no index accessor exists or the component type is unsupported
   */
  getIndexBitSize() {
    const indexAccessor = this.Dl.unwrapOrUndefined();
    if (indexAccessor == null) {
      throw new Error("indexAccessor is null");
    }
    if (indexAccessor.componentType === ComponentType.UnsignedShort) {
      return "uint16";
    }
    if (indexAccessor.componentType === ComponentType.UnsignedInt) {
      return "uint32";
    }
    if (indexAccessor.componentType === ComponentType.UnsignedByte) {
      return "uint16";
    }
    throw new Error("unknown indexAccessor.componentType");
  }
  /**
   * Gets the vertex handles associated with this primitive for GPU resources.
   * @returns The vertex handles if they exist, otherwise undefined
   */
  get _vertexHandles() {
    return this.Cl;
  }
  /**
   * Gets the current count of material variant updates across all primitives.
   * This counter is incremented whenever material variants are modified.
   * @returns The number of material variant updates since application start
   */
  static get variantUpdateCount() {
    return this.Nl;
  }
  /**
   * Registers a material variant for this primitive with a specific name.
   * Material variants allow switching between different materials at runtime.
   * @param variantName - The unique name for this material variant
   * @param material - The material to associate with the variant name
   */
  setMaterialVariant(variantName, material) {
    this.Il.set(variantName, material);
    _Primitive.Nl++;
  }
  /**
   * Applies a previously registered material variant by its name.
   * Changes the current material to the variant if it exists.
   * @param variantName - The name of the variant to apply
   */
  applyMaterialVariant(variantName) {
    const variant = this.Il.get(variantName);
    if (variant) {
      this.material = variant;
      this.Yl = variantName;
      _Primitive.Nl++;
    }
  }
  /**
   * Gets the name of the currently applied material variant.
   * @returns The name of the active variant, or an empty string if no variant is active
   */
  getCurrentVariantName() {
    for (const [name, material] of this.Il) {
      if (material === this.Gl) {
        return name;
      }
    }
    return "";
  }
  /**
   * Gets all registered variant names for this primitive.
   * @returns An array containing all variant names
   */
  getVariantNames() {
    return Array.from(this.Il.keys());
  }
  /**
   * Gets the material associated with a specific variant name.
   * @param variantName - The name of the variant to look up
   * @returns The material for the variant, or undefined if the variant doesn't exist
   */
  getVariantMaterial(variantName) {
    return this.Il.get(variantName);
  }
  /**
   * Sets the material for this primitive and updates rendering sort keys.
   * The sort key is updated based on material properties for efficient rendering order.
   * @param mat - The material to assign to this primitive
   */
  set material(mat) {
    if (this.Cl != null && this.Gl !== mat) {
      _Primitive.Nl++;
    }
    this.Gl = mat;
    const isBlend = mat.isBlend();
    this.setSortKey(
      PrimitiveSortKey_BitOffset_Material,
      PrimitiveSortKey_BitLength_Material,
      isBlend ? 0 : mat.materialUID
    );
    let translucencyType = 0;
    if (mat.isTranslucentOpaque()) {
      translucencyType = 1;
    } else if (isBlend) {
      translucencyType = mat.renderState.depthWriteWhenBlend ? 2 : 3;
    }
    this.setSortKey(
      PrimitiveSortKey_BitOffset_TranslucencyType,
      PrimitiveSortKey_BitLength_TranslucencyType,
      translucencyType
    );
    this.Wl(this.Fl);
    mat._addBelongPrimitive(this);
    this.Hl();
  }
  /**
   * Writes the primitive type bits of the sort key. Blend primitives zero them
   * for the same reason as the Material UID bits: within a blend bucket the
   * primitives must be ordered by view depth, not by primitive type.
   * @param mode - The primitive mode of this primitive
   */
  Wl(mode) {
    const primitiveType = mode.index >= 0 ? mode.index : 0;
    this.setSortKey(
      PrimitiveSortKey_BitOffset_PrimitiveType,
      PrimitiveSortKey_BitLength_PrimitiveType,
      this.Gl.isBlend() ? 0 : primitiveType
    );
  }
  /**
   * Gets the current material assigned to this primitive.
   * @returns The material currently in use
   */
  get material() {
    return this.Gl;
  }
  /**
   * Updates the sort key by setting a specific bit range with a value.
   * Sort keys are used to optimize rendering order for transparency and material batching.
   * @param offset - The bit offset position where to start writing
   * @param length - The number of bits to write
   * @param value - The value to encode in the specified bit range
   */
  setSortKey(offset, length, value) {
    const formerSortKey = this._sortkey;
    const mask = (1 << length) - 1;
    this._sortkey &= ~(mask << offset);
    this._sortkey |= (value & mask) << offset;
    if (this._sortkey !== formerSortKey) {
      this.c.materialRepository._incrementDrawOrderVersion();
    }
  }
  /**
   * Sets the render queue value of this primitive.
   * Higher values draw later within the same translucency bucket.
   *
   * Blended primitives with the same queue are sorted by view depth, so they can change places when they or the camera
   * move, and WebGPU then records the blended draws of the render pass again. Giving them different queues keeps their
   * order fixed, where the distance does not matter.
   * @param queue - An integer between 0 and `Primitive.maxRenderQueue` representing the relative draw order. A value out
   *   of the range is clamped with a warning
   */
  setRenderQueue(queue) {
    const clamped = Math.max(0, Math.min(_Primitive.maxRenderQueue, Math.trunc(queue) || 0));
    if (clamped !== queue) {
      Logger.default.warn(
        `Primitive.setRenderQueue: ${queue} is not an integer between 0 and ${_Primitive.maxRenderQueue}. ${clamped} is used instead.`
      );
    }
    this.setSortKey(PrimitiveSortKey_BitOffset_RenderQueue, PrimitiveSortKey_BitLength_RenderQueue, clamped);
  }
  /**
   * Associates this primitive with a parent mesh.
   * This establishes the hierarchical relationship between mesh and primitive.
   * @param mesh - The mesh that this primitive belongs to
   * @internal
   */
  _belongToMesh(mesh) {
    this.Sd = mesh;
  }
  /**
   * Gets the mesh that this primitive belongs to.
   * @returns The parent mesh if it exists, otherwise undefined
   */
  get mesh() {
    return this.Sd;
  }
  /**
   * Creates a backup of the current material for later restoration.
   * Used internally for material switching operations.
   * @internal
   */
  _backupMaterial() {
    this._prevMaterial = new WeakRef(this.Gl);
  }
  /**
   * Restores the previously backed-up material if it still exists.
   * Used internally for reverting material changes.
   * @internal
   */
  _restoreMaterial() {
    const material = this._prevMaterial.deref();
    if (material != null) {
      this.Gl = material;
    }
  }
  /**
   * Retrieves a primitive instance by its unique identifier.
   * @param primitiveUid - The unique identifier of the primitive to find
   * @returns The primitive if found and still exists, otherwise undefined
   */
  static getPrimitive(primitiveUid) {
    var _a;
    return (_a = this.Ik[primitiveUid]) == null ? void 0 : _a.deref();
  }
  /**
   * Iterates over all live primitives created in this application.
   * @param callback - Called for each live primitive
   */
  static forEachPrimitive(callback) {
    var _a;
    for (let i = 0; i < this.Ik.length; i++) {
      const primitive = (_a = this.Ik[i]) == null ? void 0 : _a.deref();
      if (primitive != null) {
        callback(primitive);
      }
    }
  }
  /**
   * Gets the total number of primitives created in the application.
   * @returns The total count of primitives
   */
  static getPrimitiveCount() {
    return this.Ql;
  }
  /**
   * Notifies the primitive that its position accessor has been updated.
   * This triggers recalculation of bounding boxes and mesh updates.
   * @param accessorVersion - The new version number of the updated accessor
   */
  onAccessorUpdated(accessorVersion) {
    this.Ul = accessorVersion;
    if (this.Sd != null) {
      this.Sd._onPrimitivePositionUpdated();
    }
  }
  /**
   * Sets the vertex and index data for this primitive.
   * This is the main method for configuring primitive geometry and rendering properties.
   * @param attributes - Map of vertex attributes with their semantic meanings
   * @param mode - The primitive rendering mode (triangles, triangle strip, etc.)
   * @param material - Optional material to assign (uses default if not provided)
   * @param indicesAccessor - Optional index accessor for indexed rendering
   */
  setData(attributes, mode, material, indicesAccessor) {
    if (indicesAccessor != null) {
      this.Dl = new Some(indicesAccessor);
    } else {
      this.Dl = new None();
    }
    this.Bl = attributes;
    const positionAccessor = this.Bl.get(VertexAttribute.Position.XYZ);
    positionAccessor._primitive = new WeakRef(this);
    if (material != null) {
      this.material = material;
    } else {
      this.material = createClassicUberMaterial(this.c, {
        isSkinning: true,
        isLighting: true
      });
    }
    this.Fl = mode;
    this.Wl(mode);
    this.Jl = _Primitive.Ql++;
    _Primitive.Ik[this.Jl] = new WeakRef(this);
    this.calcFingerPrint();
    this.Hl();
  }
  /**
   * Copies vertex data from a descriptor into this primitive.
   * Creates appropriate buffers and accessors for the provided data.
   * @param desc - Descriptor containing arrays of vertex data and configuration
   */
  copyVertexData({ attributes, attributeSemantics, primitiveMode, indices, material }) {
    let sumOfAttributesByteSize = 0;
    const byteAlign = 4;
    attributes.forEach((attribute) => {
      sumOfAttributesByteSize += attribute.byteLength;
    });
    let bufferSize = sumOfAttributesByteSize;
    if (indices != null) {
      bufferSize += DataUtil.addPaddingBytes(indices.byteLength, byteAlign);
    }
    const buffer = this.c.memoryManager.createBufferOnDemand(BufferUse.CPUGeneric, bufferSize, byteAlign);
    let indicesComponentType;
    let indicesAccessor;
    if (indices != null) {
      indicesComponentType = ComponentType.fromTypedArray(indices);
      const indicesBufferViewResult = buffer.takeBufferView({
        byteLengthToNeed: indices.byteLength,
        byteStride: 0
      });
      if (indicesBufferViewResult.isErr()) {
        throw new RnException(indicesBufferViewResult.getRnError());
      }
      const indicesAccessorResult = indicesBufferViewResult.get().takeAccessor({
        compositionType: CompositionType.Scalar,
        componentType: indicesComponentType,
        count: indices.byteLength / indicesComponentType.getSizeInBytes()
      });
      if (indicesAccessorResult.isErr()) {
        throw new RnException(indicesAccessorResult.getRnError());
      }
      indicesAccessor = indicesAccessorResult.get();
      for (let i = 0; i < indices.byteLength / indicesAccessor.componentSizeInBytes; i++) {
        indicesAccessor.setScalar(i, indices[i], {});
      }
    }
    const attributesBufferView = buffer.takeBufferView({
      byteLengthToNeed: sumOfAttributesByteSize,
      byteStride: 0
    }).unwrapForce();
    const attributeAccessors = [];
    const attributeComponentTypes = [];
    attributes.forEach((typedArray, i) => {
      const compositionType = CompositionType.vectorFrom(VertexAttribute.toVectorComponentN(attributeSemantics[i]));
      attributeComponentTypes[i] = ComponentType.fromTypedArray(attributes[i]);
      const accessor = attributesBufferView.takeAccessor({
        compositionType,
        componentType: ComponentType.fromTypedArray(attributes[i]),
        count: typedArray.byteLength / compositionType.getNumberOfComponents() / attributeComponentTypes[i].getSizeInBytes()
      }).unwrapForce();
      accessor.copyFromTypedArray(typedArray);
      attributeAccessors.push(accessor);
    });
    const attributeMap = /* @__PURE__ */ new Map();
    for (let i = 0; i < attributeSemantics.length; i++) {
      const attributeSemantic = attributeSemantics[i];
      attributeMap.set(attributeSemantic, attributeAccessors[i]);
    }
    this.setData(attributeMap, primitiveMode, material, indicesAccessor);
  }
  /**
   * Creates a new primitive from a descriptor containing vertex data.
   * This is a factory method that creates and initializes a primitive in one step.
   * @param desc - The primitive descriptor with vertex data and configuration
   * @returns A new primitive instance with the specified data
   */
  static createPrimitive(engine, desc) {
    const primitive = new _Primitive(engine);
    primitive.copyVertexData(desc);
    return primitive;
  }
  /**
   * Gets the index accessor for this primitive.
   * @returns The index accessor if indices are used, otherwise undefined
   */
  get indicesAccessor() {
    return this.Dl.unwrapOrUndefined();
  }
  /**
   * Gets the vertex count for indexed primitives.
   * For indexed rendering, this returns the number of indices.
   * @returns The number of indices if indexed, otherwise the vertex count
   */
  getVertexCountAsIndicesBased() {
    if (this.indicesAccessor) {
      return this.indicesAccessor.elementCount;
    }
    return this.getVertexCountAsVerticesBased();
  }
  /**
   * Gets the vertex count based on vertex buffer data.
   * @returns The number of vertices in the vertex buffers
   */
  getVertexCountAsVerticesBased() {
    for (const accessor of this.Bl.values()) {
      return accessor.elementCount;
    }
    return 0;
  }
  /**
   * Calculates the triangle count for indexed primitives.
   * The count depends on the primitive mode (triangles, triangle strip, etc.).
   * @returns The number of triangles that will be rendered with indices
   */
  getTriangleCountAsIndicesBased() {
    if (this.indicesAccessor) {
      switch (this.Fl) {
        case PrimitiveMode.Triangles:
          return this.indicesAccessor.elementCount / 3;
        case PrimitiveMode.TriangleStrip:
          return this.indicesAccessor.elementCount - 2;
        case PrimitiveMode.TriangleFan:
          return this.indicesAccessor.elementCount - 2;
        default:
          return 0;
      }
    }
    return this.getTriangleCountAsVerticesBased();
  }
  /**
   * Calculates the triangle count for non-indexed primitives.
   * The count depends on the primitive mode and vertex count.
   * @returns The number of triangles that will be rendered from vertices
   */
  getTriangleCountAsVerticesBased() {
    for (const accessor of this.Bl.values()) {
      switch (this.Fl) {
        case PrimitiveMode.Triangles:
          return accessor.elementCount / 3;
        case PrimitiveMode.TriangleStrip:
          return accessor.elementCount - 2;
        case PrimitiveMode.TriangleFan:
          return accessor.elementCount - 2;
        default:
          return 0;
      }
    }
    return 0;
  }
  /**
   * Checks if this primitive uses index-based rendering.
   * @returns True if the primitive has an index buffer, false otherwise
   */
  hasIndices() {
    return this.Dl.has();
  }
  /**
   * Gets all vertex attribute accessors for this primitive.
   * @returns An array of all attribute accessors
   */
  get attributeAccessors() {
    const accessors = [];
    this.Bl.forEach((accessor) => {
      accessors.push(accessor);
    });
    return accessors;
  }
  /**
   * Gets a specific vertex attribute by its semantic meaning.
   * @param semantic - The semantic identifier for the attribute
   * @returns The accessor for the attribute, or undefined if not found
   */
  getAttribute(semantic) {
    return this.Bl.get(semantic);
  }
  /**
   * Gets all vertex attribute semantic identifiers.
   * @returns An array of all attribute semantic strings
   */
  get attributeSemantics() {
    const semantics = [];
    this.Bl.forEach((_accessor, semantic) => {
      semantics.push(semantic);
    });
    return semantics;
  }
  /**
   * Gets an iterator for all attribute entries (semantic, accessor pairs).
   * @returns An iterator over attribute map entries
   */
  get attributeEntries() {
    return this.Bl.entries();
  }
  /**
   * Gets the composition types of all vertex attributes.
   * @returns An array of composition types (Vec2, Vec3, Vec4, Scalar, etc.)
   */
  get attributeCompositionTypes() {
    const types = [];
    this.Bl.forEach((accessor) => {
      types.push(accessor.compositionType);
    });
    return types;
  }
  /**
   * Gets the component types of all vertex attributes.
   * @returns An array of component types (Float, UnsignedByte, etc.)
   */
  get attributeComponentTypes() {
    const types = [];
    this.Bl.forEach((accessor) => {
      types.push(accessor.componentType);
    });
    return types;
  }
  /**
   * Gets the primitive rendering mode.
   * @returns The primitive mode enum (Triangles, TriangleStrip, etc.)
   */
  get primitiveMode() {
    return this.Fl;
  }
  /**
   * Gets the unique identifier for this primitive.
   * @returns The primitive's UID
   */
  get primitiveUid() {
    return this.Jl;
  }
  /**
   * Gets the version number of the position accessor.
   * Used to track when position data has been updated.
   * @returns The current position accessor version
   */
  get positionAccessorVersion() {
    return this.Ul;
  }
  /**
   * Gets the axis-aligned bounding box for this primitive.
   * The AABB is calculated from position data and cached until positions change.
   * @returns The bounding box containing all vertices
   */
  get AABB() {
    if (this.Ll.isVanilla() || this.positionAccessorVersion !== this.Tl) {
      const positionAccessor = this.Bl.get(VertexAttribute.Position.XYZ);
      const min = positionAccessor.min;
      this.Ll.minPoint = _Primitive.ta.setComponents(min[0], min[1], min[2]);
      const max = positionAccessor.max;
      this.Ll.maxPoint = _Primitive.ta.setComponents(max[0], max[1], max[2]);
      this.Tl = positionAccessor.version;
    }
    return this.Ll;
  }
  /**
   * Sets or updates a vertex attribute for this primitive.
   * @param accessor - The accessor containing the attribute data
   * @param vertexSemantic - The semantic meaning of the attribute
   */
  Hl() {
    const mesh = this.Sd;
    if (mesh != null) {
      mesh._invalidateMultiDrawStructure();
    }
  }
  setVertexAttribute(accessor, vertexSemantic) {
    this.Bl.set(vertexSemantic, accessor);
    this.calcFingerPrint();
    this.Hl();
  }
  /**
   * Removes the index buffer from this primitive, converting it to non-indexed rendering.
   */
  removeIndices() {
    this.Dl = new None();
    this.calcFingerPrint();
    this.Hl();
  }
  /**
   * Sets the index buffer for this primitive, enabling indexed rendering.
   * @param accessor - The accessor containing index data
   */
  setIndices(accessor) {
    this.Dl = new Some(accessor);
    this.calcFingerPrint();
    this.Hl();
  }
  /**
   * Sets blend shape (morph) targets for this primitive.
   * Blend shapes allow vertex animation by interpolating between target positions.
   * @param targets - Array of attribute maps representing morph targets
   */
  setBlendShapeTargets(targets) {
    _Primitive.Sl.set(_Primitive.Pl, this);
    _Primitive.Rl.set(this.Jl, _Primitive.Pl++);
    this.Ol = targets;
    this.calcFingerPrint();
    this.Hl();
  }
  static getMorphUniformDataTargetNumbers() {
    const targetNumbers = [];
    for (let i = 0; i < _Primitive.getPrimitiveCountHasMorph(); i++) {
      const primitive = _Primitive.getPrimitiveHasMorph(i);
      targetNumbers.push(primitive.targets.length);
    }
    if (targetNumbers.length === 0) {
      return [0];
    }
    return targetNumbers;
  }
  static getMorphUniformDataOffsets() {
    const offsets = [0];
    for (let i = 0; i < _Primitive.getPrimitiveCountHasMorph(); i++) {
      const primitive = _Primitive.getPrimitiveHasMorph(i);
      offsets.push(offsets[offsets.length - 1] + primitive.targets.length);
    }
    return offsets;
  }
  static getPrimitiveCountHasMorph() {
    return this.Pl;
  }
  /**
   * Gets a copy of the blend shape targets for this primitive.
   * @returns A copy of the morph target array
   */
  getBlendShapeTargets() {
    return this.Ol.concat();
  }
  /**
   * Gets the blend shape targets array.
   * @returns The array of morph target attributes
   */
  get targets() {
    return this.Ol;
  }
  /**
   * Checks if this primitive uses blending (transparency) for rendering.
   * @returns True if the material has blending enabled, false otherwise
   */
  isBlend() {
    if (this.material == null || !this.material.isBlend()) {
      return false;
    }
    return true;
  }
  /**
   * Checks if this primitive is opaque (not transparent).
   * @returns True if the primitive is opaque, false if it uses blending
   */
  isOpaque() {
    return !this.isBlend();
  }
  /**
   * Creates GPU vertex and index buffers for this primitive.
   * This prepares the primitive for rendering by uploading data to the GPU.
   * @returns True if buffers were created, false if they already exist
   */
  create3DAPIVertexData() {
    if (this.El != null) {
      return false;
    }
    if (this.Cl != null) {
      return false;
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    this.Cl = cgApiResourceRepository.createVertexBufferAndIndexBuffer(this);
    return true;
  }
  /**
   * Updates the GPU vertex and index buffers with current data.
   * Used when vertex data has been modified and needs to be re-uploaded.
   * @returns True if buffers were updated, false if no buffers exist
   */
  update3DAPIVertexData() {
    if (this.El != null) {
      return true;
    }
    const vertexHandles = this.Cl;
    if (Is.not.exist(this.Cl)) {
      return false;
    }
    const attributeCountChanged = vertexHandles.vboHandles.length !== this.attributeAccessors.length;
    const indicesChanged = Is.exist(vertexHandles.iboHandle) !== this.hasIndices();
    if (attributeCountChanged || indicesChanged) {
      this.delete3DAPIVertexData();
      return this.create3DAPIVertexData();
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    cgApiResourceRepository.updateVertexBufferAndIndexBuffer(this, vertexHandles);
    return true;
  }
  /**
   * Deletes the GPU vertex and index buffers for this primitive.
   * Frees GPU memory when the primitive is no longer needed.
   * @returns True if buffers were deleted, false if no buffers exist
   */
  delete3DAPIVertexData() {
    if (this.El != null) {
      return false;
    }
    if (this.Cl == null) {
      return false;
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    cgApiResourceRepository.deleteVertexDataResources(this.Cl);
    this.Cl = void 0;
    return true;
  }
  /**
   * Gets the GPU resource handles for this primitive.
   * @returns The vertex handles for GPU resources, or undefined if not created
   */
  get vertexHandles() {
    return this.Cl;
  }
  /**
   * Converts this indexed primitive to non-indexed geometry.
   * Expands vertex data by duplicating vertices according to indices.
   * This can increase memory usage but simplifies some rendering operations.
   */
  convertToUnindexedGeometry() {
    const indexAccessor = this.indicesAccessor;
    if (indexAccessor == null) {
      return;
    }
    const indices = indexAccessor.getTypedArray();
    let bufferSize = 0;
    for (let i = 0; i < this.attributeAccessors.length; i++) {
      const accessor = this.attributeAccessors[i];
      const compositionType = accessor.compositionType;
      let compositionN = 0;
      if (compositionType.index === CompositionType.Vec4.index) {
        compositionN = 4;
      } else if (compositionType.index === CompositionType.Vec3.index) {
        compositionN = 3;
      } else if (compositionType.index === CompositionType.Vec2.index) {
        compositionN = 2;
      } else if (compositionType.index === CompositionType.Scalar.index) {
        compositionN = 1;
      }
      bufferSize += indices.length * compositionN * 4;
    }
    const buffer = this.c.memoryManager.createBufferOnDemand(
      BufferUse.CPUGeneric,
      bufferSize,
      4
      /* bytes */
    );
    const bufferView = buffer.takeBufferView({
      byteLengthToNeed: bufferSize,
      byteStride: 0
    }).unwrapForce();
    for (const [semantic, accessorOld] of this.Bl) {
      const compositionType = accessorOld.compositionType;
      const accessorNew = bufferView.takeAccessor({
        compositionType,
        componentType: accessorOld.componentType,
        count: indices.length
      }).unwrapForce();
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        if (compositionType.index === CompositionType.Vec4.index) {
          const vec4 = accessorOld.getVec4(idx, {});
          accessorNew.setVec4(i, vec4.x, vec4.y, vec4.z, vec4.w, {});
        } else if (compositionType.index === CompositionType.Vec3.index) {
          const vec3 = accessorOld.getVec3(idx, {});
          accessorNew.setVec3(i, vec3.x, vec3.y, vec3.z, {});
        } else if (compositionType.index === CompositionType.Vec2.index) {
          const vec2 = accessorOld.getVec2(idx, {});
          accessorNew.setVec2(i, vec2.x, vec2.y, {});
        } else if (compositionType.index === CompositionType.Scalar.index) {
          const scalar = accessorOld.getScalar(idx, {});
          accessorNew.setScalar(i, scalar, {});
        }
      }
      this.setVertexAttribute(accessorNew, semantic);
    }
    this.removeIndices();
  }
  /**
   * Performs ray casting against this primitive's geometry.
   * Tests intersection between a ray and the triangles of this primitive.
   * @param origVec3 - The origin point of the ray
   * @param dirVec3 - The direction vector of the ray (should be normalized)
   * @param isFrontFacePickable - Whether front-facing triangles can be hit
   * @param isBackFacePickable - Whether back-facing triangles can be hit
   * @param dotThreshold - Threshold for determining front/back face orientation
   * @param hasFaceNormal - Whether to use face normals for culling
   * @returns Ray casting result with intersection data or failure indication
   */
  castRay(origVec3, dirVec3, isFrontFacePickable, isBackFacePickable, dotThreshold, hasFaceNormal) {
    let currentShortestT = Number.MAX_VALUE;
    let incrementNum = 3;
    if (this.Fl === PrimitiveMode.TriangleStrip) {
      incrementNum = 1;
    } else if (this.Fl === PrimitiveMode.Points) {
      return {
        result: false
      };
    }
    let _hitPos0IndexBase = 0;
    let _hitPos1IndexBase = 0;
    let _hitPos2IndexBase = 0;
    let u = 0;
    let v = 0;
    if (this.hasIndices()) {
      const indices = this.Dl.unwrapForce();
      for (let i = 0; i < indices.elementCount - 2; i++) {
        const j = i * incrementNum;
        if (j + 2 > indices.elementCount - 1) {
          break;
        }
        const pos0IndexBase = indices.getScalar(j, {});
        const pos1IndexBase = indices.getScalar(j + 1, {});
        const pos2IndexBase = indices.getScalar(j + 2, {});
        const result = this.Xl(
          origVec3,
          dirVec3,
          i,
          pos0IndexBase,
          pos1IndexBase,
          pos2IndexBase,
          isFrontFacePickable,
          isBackFacePickable,
          dotThreshold,
          hasFaceNormal
        );
        if (Is.false(result) || Is.not.exist(result.data)) {
        } else {
          if (result.data.t < currentShortestT) {
            currentShortestT = result.data.t;
            u = result.data.u;
            v = result.data.v;
            _hitPos0IndexBase = pos0IndexBase;
            _hitPos1IndexBase = pos1IndexBase;
            _hitPos2IndexBase = pos2IndexBase;
          }
        }
      }
    } else {
      let elementCount = 0;
      for (const accessor of this.Bl.values()) {
        elementCount = accessor.elementCount;
        break;
      }
      for (let i = 0; i + 2 < elementCount; i += incrementNum) {
        const pos0IndexBase = i;
        const pos1IndexBase = i + 1;
        const pos2IndexBase = i + 2;
        const result = this.Xl(
          origVec3,
          dirVec3,
          i,
          pos0IndexBase,
          pos1IndexBase,
          pos2IndexBase,
          isFrontFacePickable,
          isBackFacePickable,
          dotThreshold,
          hasFaceNormal
        );
        if (result.result && Is.defined(result.data)) {
          const t = result.data.t;
          if (t < currentShortestT) {
            currentShortestT = t;
            u = result.data.u;
            v = result.data.v;
            _hitPos0IndexBase = pos0IndexBase;
            _hitPos1IndexBase = pos1IndexBase;
            _hitPos2IndexBase = pos2IndexBase;
          }
        }
      }
    }
    if (currentShortestT === Number.MAX_VALUE) {
      return {
        result: false
      };
    }
    const currentShortestIntersectedPosVec3 = Vector3.fromCopy3(
      dirVec3.x * currentShortestT + origVec3.x,
      dirVec3.y * currentShortestT + origVec3.y,
      dirVec3.z * currentShortestT + origVec3.z
    );
    return {
      result: true,
      data: {
        t: currentShortestT,
        u,
        v,
        position: currentShortestIntersectedPosVec3
      }
    };
  }
  /**
   * Internal ray-triangle intersection test using Tomas Möller algorithm.
   * @param origVec3 - Ray origin
   * @param dirVec3 - Ray direction
   * @param i - Triangle index
   * @param pos0IndexBase - First vertex index
   * @param pos1IndexBase - Second vertex index
   * @param pos2IndexBase - Third vertex index
   * @param isFrontFacePickable - Whether front faces are pickable
   * @param isBackFacePickable - Whether back faces are pickable
   * @param dotThreshold - Normal dot product threshold
   * @param hasFaceNormal - Whether to use face normals
   * @returns Intersection result with barycentric coordinates
   * @private
   */
  Xl(origVec3, dirVec3, i, pos0IndexBase, pos1IndexBase, pos2IndexBase, isFrontFacePickable, isBackFacePickable, dotThreshold, hasFaceNormal) {
    if (hasFaceNormal) {
      const normalAccessor = this.Bl.get(VertexAttribute.Normal.XYZ);
      if (normalAccessor) {
        const normal = normalAccessor.getVec3(i, {});
        if (normal.dot(dirVec3) < dotThreshold && !isFrontFacePickable) {
          return {
            result: false
          };
        }
        if (normal.dot(dirVec3) > -dotThreshold && !isBackFacePickable) {
          return {
            result: false
          };
        }
      }
    }
    const positionAccessor = this.Bl.get(VertexAttribute.Position.XYZ);
    const pos0Vec3 = positionAccessor.getVec3(pos0IndexBase, {});
    const pos1Vec3 = positionAccessor.getVec3(pos1IndexBase, {});
    const pos2Vec3 = positionAccessor.getVec3(pos2IndexBase, {});
    const e1 = MutableVector3.zero();
    const e2 = MutableVector3.zero();
    const pvec = MutableVector3.zero();
    const tvec = MutableVector3.zero();
    const qvec = MutableVector3.zero();
    let u = 0;
    let v = 0;
    MutableVector3.subtractTo(pos1Vec3, pos0Vec3, e1);
    MutableVector3.subtractTo(pos2Vec3, pos0Vec3, e2);
    MutableVector3.crossTo(dirVec3, e2, pvec);
    const det = Vector3.dot(e1, pvec);
    if (det > 1e-4) {
      MutableVector3.subtractTo(origVec3, pos0Vec3, tvec);
      u = Vector3.dot(tvec, pvec);
      if (u < 0 || u > det) {
        return {
          result: false
        };
      }
      MutableVector3.crossTo(tvec, e1, qvec);
      v = Vector3.dot(dirVec3, qvec);
      if (v < 0 || u + v > det) {
        return {
          result: false
        };
      }
    } else if (det < -1e-4) {
      MutableVector3.subtractTo(origVec3, pos0Vec3, tvec);
      u = Vector3.dot(tvec, pvec);
      if (u > 0 || u < det) {
        return {
          result: false
        };
      }
      MutableVector3.crossTo(tvec, e1, qvec);
      v = Vector3.dot(dirVec3, qvec);
      if (v > 0 || u + v < det) {
        return {
          result: false
        };
      }
    } else {
      return {
        result: false
      };
    }
    const inv_det = 1 / det;
    let t = Vector3.dot(e2, qvec);
    t *= inv_det;
    u *= inv_det;
    v *= inv_det;
    return {
      result: true,
      data: {
        t,
        u,
        v
      }
    };
  }
  /**
   * Calculates the normal vector from UV coordinates
   * @param pos0IndexBase Index of first position
   * @param pos1IndexBase Index of second position
   * @param pos2IndexBase Index of third position
   * @param u U coordinate
   * @param v V coordinate
   * @returns The calculated normal vector
   */
  Zl(pos0IndexBase, pos1IndexBase, pos2IndexBase, u, v) {
    const fDat = 1 - u - v;
    const positionAccessor = this.Bl.get(VertexAttribute.Position.XYZ);
    const pos0Vec3 = positionAccessor.getVec3(pos0IndexBase, {});
    const pos1Vec3 = positionAccessor.getVec3(pos1IndexBase, {});
    const pos2Vec3 = positionAccessor.getVec3(pos2IndexBase, {});
    const pos0 = Vector3.multiply(pos0Vec3, fDat);
    const pos1 = Vector3.multiply(pos1Vec3, u);
    const pos2 = Vector3.multiply(pos2Vec3, v);
    const intersectedPosVec3 = MutableVector3.zero().add(pos0).add(pos1).add(pos2);
    return intersectedPosVec3;
  }
};
_Primitive.Ql = 0;
_Primitive.Ik = [];
/** The largest value of `setRenderQueue`, which draws last within a translucency bucket. */
_Primitive.maxRenderQueue = (1 << PrimitiveSortKey_BitLength_RenderQueue) - 1;
_Primitive.Rl = /* @__PURE__ */ new Map();
_Primitive.Sl = /* @__PURE__ */ new Map();
_Primitive.Pl = 0;
_Primitive.ta = MutableVector3.zero();
_Primitive.Nl = 0;
var Primitive = _Primitive;
export {
  Primitive
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgT2Zmc2V0LCBQcmltaXRpdmVVSUQsIFR5cGVkQXJyYXkgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE11bHRpRHJhd0VudHJ5LCBNdWx0aURyYXdHcm91cCB9IGZyb20gJy4uLy4uL3dlYmdsL2RyYXcvTXVsdGlEcmF3JztcbmltcG9ydCB7IFJuT2JqZWN0IH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlLCB0eXBlIENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlLCB0eXBlIFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZyB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgQUFCQiB9IGZyb20gJy4uL21hdGgvQUFCQic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgeyBOb25lLCB0eXBlIE9wdGlvbiwgU29tZSB9IGZyb20gJy4uL21pc2MvT3B0aW9uJztcbmltcG9ydCB7IFJuRXhjZXB0aW9uIH0gZnJvbSAnLi4vbWlzYy9SbkV4Y2VwdGlvbic7XG5pbXBvcnQgdHlwZSB7IFZlcnRleEhhbmRsZXMgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi9NZXNoJztcbmltcG9ydCB7XG4gIHR5cGUgSU1lc2gsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRMZW5ndGhfTWF0ZXJpYWwsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1ByaW1pdGl2ZVR5cGUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9UcmFuc2x1Y2VuY3lUeXBlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdE9mZnNldF9NYXRlcmlhbCxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUHJpbWl0aXZlVHlwZSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUmVuZGVyUXVldWUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1RyYW5zbHVjZW5jeVR5cGUsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleUxlbmd0aCxcbiAgdHlwZSBQcmltaXRpdmVTb3J0S2V5T2Zmc2V0LFxuICB0eXBlIFJheWNhc3RSZXN1bHQsXG4gIHR5cGUgUmF5Y2FzdFJlc3VsdEV4MSxcbn0gZnJvbSAnLi90eXBlcy9HZW9tZXRyeVR5cGVzJztcblxuZXhwb3J0IHR5cGUgQXR0cmlidXRlcyA9IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPjtcblxuZXhwb3J0IGludGVyZmFjZSBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIC8qKiBhdHRhY2ggYSByaG9kb25pdGUgbWF0ZXJpYWwgdG8gdGhpcyBwbGFuZSh0aGUgZGVmYXVsdCBtYXRlcmlhbCBpcyB0aGUgY2xhc3NpY1ViZXJNYXRlcmlhbCAqL1xuICBtYXRlcmlhbD86IE1hdGVyaWFsO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFByaW1pdGl2ZURlc2NyaXB0b3IgZXh0ZW5kcyBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIGF0dHJpYnV0ZXM6IFR5cGVkQXJyYXlbXTtcbiAgYXR0cmlidXRlU2VtYW50aWNzOiBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmdbXTtcbiAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZUVudW07XG4gIGluZGljZXM/OiBUeXBlZEFycmF5O1xufVxuXG4vKipcbiAqIFJlcHJlc2VudHMgYSBnZW9tZXRyaWMgcHJpbWl0aXZlIHdpdGggdmVydGV4IGF0dHJpYnV0ZXMsIG1hdGVyaWFscywgYW5kIHJlbmRlcmluZyBkYXRhLlxuICogQSBwcmltaXRpdmUgaXMgdGhlIGJhc2ljIGJ1aWxkaW5nIGJsb2NrIGZvciByZW5kZXJpbmcgM0QgZ2VvbWV0cnkuXG4gKi9cbmV4cG9ydCBjbGFzcyBQcmltaXRpdmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX21vZGU6IFByaW1pdGl2ZU1vZGVFbnVtID0gUHJpbWl0aXZlTW9kZS5Vbmtub3duO1xuICBwcml2YXRlIHN0YXRpYyBfX2RlZmF1bHRNYXRlcmlhbD86IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxWYXJpYW50czogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fY3VycmVudFZhcmlhbnROYW1lID0gJyc7XG4gIHB1YmxpYyBfcHJldk1hdGVyaWFsOiBXZWFrUmVmPE1hdGVyaWFsPjtcbiAgcHJpdmF0ZSBfX2F0dHJpYnV0ZXM6IEF0dHJpYnV0ZXMgPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19vSW5kaWNlczogT3B0aW9uPEFjY2Vzc29yPiA9IG5ldyBOb25lKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlQ291bnQ6IENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEID0gLTE7IC8vIHN0YXJ0IElEIGZyb20gemVyb1xuICBwcml2YXRlIF9fYWFiYiA9IG5ldyBBQUJCKCk7XG4gIHByaXZhdGUgX190YXJnZXRzOiBBcnJheTxBdHRyaWJ1dGVzPiA9IFtdO1xuICBwcml2YXRlIF9fdmVydGV4SGFuZGxlcz86IFZlcnRleEhhbmRsZXM7XG4gIHByaXZhdGUgX19tZXNoPzogTWVzaDtcbiAgcHJpdmF0ZSBfX211bHRpRHJhd0dyb3VwPzogTXVsdGlEcmF3R3JvdXA7XG4gIHByaXZhdGUgX19tdWx0aURyYXdFbnRyeUluZGV4ID0gLTE7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlczogV2Vha1JlZjxQcmltaXRpdmU+W10gPSBbXTtcbiAgcHVibGljIF9zb3J0a2V5OiBQcmltaXRpdmVTb3J0S2V5ID0gMDtcbiAgcHVibGljIF92aWV3RGVwdGggPSAwO1xuICAvKiogVGhlIGxhcmdlc3QgdmFsdWUgb2YgYHNldFJlbmRlclF1ZXVlYCwgd2hpY2ggZHJhd3MgbGFzdCB3aXRoaW4gYSB0cmFuc2x1Y2VuY3kgYnVja2V0LiAqL1xuICBzdGF0aWMgcmVhZG9ubHkgbWF4UmVuZGVyUXVldWUgPSAoMSA8PCBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9SZW5kZXJRdWV1ZSkgLSAxO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGg6IE1hcDxQcmltaXRpdmVVSUQsIEluZGV4PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19pZHhQcmltaXRpdmVVaWRIYXNNb3JwaDogTWFwPEluZGV4LCBQcmltaXRpdmU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGggPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICBwcml2YXRlIF9fbGF0ZXN0UG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3ZhcmlhbnRVcGRhdGVDb3VudCA9IDA7XG5cbiAgcHJpdmF0ZSBfX2ZpbmdlclByaW50ID0gJyc7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgUHJpbWl0aXZlIGluc3RhbmNlLlxuICAgKiBJbml0aWFsaXplcyB0aGUgcHJpbWl0aXZlIHdpdGggYSBkZWZhdWx0IG1hdGVyaWFsIGlmIG5vbmUgZXhpc3RzLlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgaWYgKFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICBQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgaXNTa2lubmluZzogdHJ1ZSxcbiAgICAgICAgaXNMaWdodGluZzogdHJ1ZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuX19tYXRlcmlhbCA9IFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbDtcbiAgICB0aGlzLl9wcmV2TWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgYSB1bmlxdWUgZmluZ2VycHJpbnQgc3RyaW5nIGZvciB0aGUgcHJpbWl0aXZlIGJhc2VkIG9uIGl0cyBwcm9wZXJ0aWVzLlxuICAgKiBUaGUgZmluZ2VycHJpbnQgaW5jbHVkZXMgbW9kZSwgaW5kaWNlcywgdGFyZ2V0cywgYW5kIGF0dHJpYnV0ZXMgY29uZmlndXJhdGlvbi5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBlZmZpY2llbnQgcHJpbWl0aXZlIGNvbXBhcmlzb24gYW5kIGNhY2hpbmcuXG4gICAqL1xuICBjYWxjRmluZ2VyUHJpbnQoKSB7XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIHN0ciArPSB0aGlzLl9fbW9kZS5pbmRleDtcbiAgICBpZiAodGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICBzdHIgKz0gdGhpcy5nZXRSZW5kZXJJbmRleEJpdFNpemUoKTtcbiAgICB9XG4gICAgc3RyICs9IHRoaXMudGFyZ2V0cy5sZW5ndGg7XG4gICAgc3RyICs9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaCh0aGlzLl9fcHJpbWl0aXZlVWlkKTtcbiAgICBmb3IgKGNvbnN0IFtzZW1hbnRpYywgYWNjZXNzb3JdIG9mIHRoaXMuX19hdHRyaWJ1dGVzKSB7XG4gICAgICBzdHIgKz0gc2VtYW50aWM7XG4gICAgICBzdHIgKz0gYWNjZXNzb3IuY29tcG9uZW50VHlwZS53ZWJncHUgKyBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUud2ViZ3B1O1xuICAgICAgc3RyICs9IGFjY2Vzc29yLmFjdHVhbEJ5dGVTdHJpZGU7XG4gICAgfVxuXG4gICAgdGhpcy5fX2ZpbmdlclByaW50ID0gc3RyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhY2hlZCBmaW5nZXJwcmludCBzdHJpbmcgb2YgdGhlIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIGZpbmdlcnByaW50IHN0cmluZyB1c2VkIGZvciBwcmltaXRpdmUgaWRlbnRpZmljYXRpb25cbiAgICovXG4gIF9nZXRGaW5nZXJQcmludCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbmdlclByaW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluZGV4IGJpdCBzaXplIHVzZWQgZm9yIHJlbmRlcmluZy4gUHJpbWl0aXZlcyBtZXJnZWQgaW50byBhIG11bHRpLWRyYXdcbiAgICogZ3JvdXAgdXNlIHRoZSBzaGFyZWQgdWludDMyIGluZGV4IGJ1ZmZlciByZWdhcmRsZXNzIG9mIHRoZWlyIHNvdXJjZSBhY2Nlc3NvciB0eXBlLlxuICAgKi9cbiAgZ2V0UmVuZGVySW5kZXhCaXRTaXplKCk6ICd1aW50MTYnIHwgJ3VpbnQzMicge1xuICAgIGlmICghdGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuICd1aW50MzInO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5nZXRJbmRleEJpdFNpemUoKTtcbiAgfVxuXG4gIC8qKiBUaGUgZW5naW5lIHRoYXQgb3ducyB0aGlzIHByaW1pdGl2ZSAodXNlZCB0byBzY29wZSBlbmdpbmUtd2lkZSBzY2FucykuICovXG4gIGdldCBfZW5naW5lKCk6IEVuZ2luZSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmU7XG4gIH1cblxuICAvKiogVGhlIG11bHRpLWRyYXcgZ3JvdXAgdGhpcyBwcmltaXRpdmUgYmVsb25ncyB0bywgaWYgYW55LiAqL1xuICBnZXQgX211bHRpRHJhd0dyb3VwKCk6IE11bHRpRHJhd0dyb3VwIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd0dyb3VwO1xuICB9XG5cbiAgLyoqIFRoZSBlbnRyeSBvZiB0aGlzIHByaW1pdGl2ZSBpbnNpZGUgaXRzIG11bHRpLWRyYXcgZ3JvdXAuICovXG4gIGdldCBfbXVsdGlEcmF3RW50cnkoKTogTXVsdGlEcmF3RW50cnkgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCB8fCB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fbXVsdGlEcmF3R3JvdXAuZW50cmllc1t0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleF07XG4gIH1cblxuICAvKipcbiAgICogQXNzb2NpYXRlcyB0aGlzIHByaW1pdGl2ZSB3aXRoIGEgbXVsdGktZHJhdyBncm91cCBlbnRyeSBhbmQgc2hhcmVzIHRoZSBncm91cCdzXG4gICAqIEdQVSBoYW5kbGVzLiBUaGUgY2FsbGVyIGlzIHJlc3BvbnNpYmxlIGZvciB0aGUgZ3JvdXAncyBHUFUgcmVzb3VyY2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9zZXRNdWx0aURyYXdHcm91cChncm91cDogTXVsdGlEcmF3R3JvdXAsIGVudHJ5SW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IGdyb3VwO1xuICAgIHRoaXMuX19tdWx0aURyYXdFbnRyeUluZGV4ID0gZW50cnlJbmRleDtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IGdyb3VwLnZlcnRleEhhbmRsZXM7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRhY2hlcyB0aGlzIHByaW1pdGl2ZSBmcm9tIGl0cyBtdWx0aS1kcmF3IGdyb3VwLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jbGVhck11bHRpRHJhd0dyb3VwKCk6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA9IC0xO1xuICAgIHRoaXMuX192ZXJ0ZXhIYW5kbGVzID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgYSBwcmltaXRpdmUgd2l0aCBtb3JwaCB0YXJnZXRzIGJ5IGl0cyBVSUQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBUaGUgdW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgaW5kZXggaWYgdGhlIHByaW1pdGl2ZSBoYXMgbW9ycGggdGFyZ2V0cywgb3RoZXJ3aXNlIHVuZGVmaW5lZFxuICAgKi9cbiAgc3RhdGljIGdldFByaW1pdGl2ZUlkeEhhc01vcnBoKHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEKTogSW5kZXggfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGguZ2V0KHByaW1pdGl2ZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIHByaW1pdGl2ZSB3aXRoIG1vcnBoIHRhcmdldHMgYnkgaXRzIGluZGV4LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlSWR4IC0gVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmUgaW4gdGhlIG1vcnBoIHRhcmdldHMgY29sbGVjdGlvblxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGlmIGZvdW5kIGFuZCBzdGlsbCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmVIYXNNb3JwaChwcmltaXRpdmVJZHg6IEluZGV4KTogUHJpbWl0aXZlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoLmdldChwcmltaXRpdmVJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGJpdCBzaXplIHJlcXVpcmVkIGZvciBpbmRpY2VzIGJhc2VkIG9uIHRoZSBpbmRleCBhY2Nlc3NvciB0eXBlLlxuICAgKiBAcmV0dXJucyAndWludDE2JyBmb3IgdW5zaWduZWQgc2hvcnQvYnl0ZSBpbmRpY2VzLCAndWludDMyJyBmb3IgdW5zaWduZWQgaW50IGluZGljZXNcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBpbmRleCBhY2Nlc3NvciBleGlzdHMgb3IgdGhlIGNvbXBvbmVudCB0eXBlIGlzIHVuc3VwcG9ydGVkXG4gICAqL1xuICBnZXRJbmRleEJpdFNpemUoKTogJ3VpbnQxNicgfCAndWludDMyJyB7XG4gICAgY29uc3QgaW5kZXhBY2Nlc3NvciA9IHRoaXMuX19vSW5kaWNlcy51bndyYXBPclVuZGVmaW5lZCgpO1xuICAgIGlmIChpbmRleEFjY2Vzc29yID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignaW5kZXhBY2Nlc3NvciBpcyBudWxsJyk7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRTaG9ydCkge1xuICAgICAgcmV0dXJuICd1aW50MTYnO1xuICAgIH1cbiAgICBpZiAoaW5kZXhBY2Nlc3Nvci5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50KSB7XG4gICAgICByZXR1cm4gJ3VpbnQzMic7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIHRocm93IG5ldyBFcnJvcigndW5rbm93biBpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggaGFuZGxlcyBhc3NvY2lhdGVkIHdpdGggdGhpcyBwcmltaXRpdmUgZm9yIEdQVSByZXNvdXJjZXMuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggaGFuZGxlcyBpZiB0aGV5IGV4aXN0LCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgX3ZlcnRleEhhbmRsZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhIYW5kbGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgY291bnQgb2YgbWF0ZXJpYWwgdmFyaWFudCB1cGRhdGVzIGFjcm9zcyBhbGwgcHJpbWl0aXZlcy5cbiAgICogVGhpcyBjb3VudGVyIGlzIGluY3JlbWVudGVkIHdoZW5ldmVyIG1hdGVyaWFsIHZhcmlhbnRzIGFyZSBtb2RpZmllZC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBtYXRlcmlhbCB2YXJpYW50IHVwZGF0ZXMgc2luY2UgYXBwbGljYXRpb24gc3RhcnRcbiAgICovXG4gIHN0YXRpYyBnZXQgdmFyaWFudFVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWFudFVwZGF0ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIG1hdGVyaWFsIHZhcmlhbnQgZm9yIHRoaXMgcHJpbWl0aXZlIHdpdGggYSBzcGVjaWZpYyBuYW1lLlxuICAgKiBNYXRlcmlhbCB2YXJpYW50cyBhbGxvdyBzd2l0Y2hpbmcgYmV0d2VlbiBkaWZmZXJlbnQgbWF0ZXJpYWxzIGF0IHJ1bnRpbWUuXG4gICAqIEBwYXJhbSB2YXJpYW50TmFtZSAtIFRoZSB1bmlxdWUgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbCB2YXJpYW50XG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBhc3NvY2lhdGUgd2l0aCB0aGUgdmFyaWFudCBuYW1lXG4gICAqL1xuICBzZXRNYXRlcmlhbFZhcmlhbnQodmFyaWFudE5hbWU6IHN0cmluZywgbWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuc2V0KHZhcmlhbnROYW1lLCBtYXRlcmlhbCk7XG4gICAgUHJpbWl0aXZlLl9fdmFyaWFudFVwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyBhIHByZXZpb3VzbHkgcmVnaXN0ZXJlZCBtYXRlcmlhbCB2YXJpYW50IGJ5IGl0cyBuYW1lLlxuICAgKiBDaGFuZ2VzIHRoZSBjdXJyZW50IG1hdGVyaWFsIHRvIHRoZSB2YXJpYW50IGlmIGl0IGV4aXN0cy5cbiAgICogQHBhcmFtIHZhcmlhbnROYW1lIC0gVGhlIG5hbWUgb2YgdGhlIHZhcmlhbnQgdG8gYXBwbHlcbiAgICovXG4gIGFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCB2YXJpYW50ID0gdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuZ2V0KHZhcmlhbnROYW1lKTtcbiAgICBpZiAodmFyaWFudCkge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IHZhcmlhbnQ7XG4gICAgICB0aGlzLl9fY3VycmVudFZhcmlhbnROYW1lID0gdmFyaWFudE5hbWU7XG4gICAgICBQcmltaXRpdmUuX192YXJpYW50VXBkYXRlQ291bnQrKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbmFtZSBvZiB0aGUgY3VycmVudGx5IGFwcGxpZWQgbWF0ZXJpYWwgdmFyaWFudC5cbiAgICogQHJldHVybnMgVGhlIG5hbWUgb2YgdGhlIGFjdGl2ZSB2YXJpYW50LCBvciBhbiBlbXB0eSBzdHJpbmcgaWYgbm8gdmFyaWFudCBpcyBhY3RpdmVcbiAgICovXG4gIGdldEN1cnJlbnRWYXJpYW50TmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IFtuYW1lLCBtYXRlcmlhbF0gb2YgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMpIHtcbiAgICAgIGlmIChtYXRlcmlhbCA9PT0gdGhpcy5fX21hdGVyaWFsKSB7XG4gICAgICAgIHJldHVybiBuYW1lO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgcmVnaXN0ZXJlZCB2YXJpYW50IG5hbWVzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgY29udGFpbmluZyBhbGwgdmFyaWFudCBuYW1lc1xuICAgKi9cbiAgZ2V0VmFyaWFudE5hbWVzKCkge1xuICAgIHJldHVybiBBcnJheS5mcm9tKHRoaXMuX19tYXRlcmlhbFZhcmlhbnRzLmtleXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgYXNzb2NpYXRlZCB3aXRoIGEgc3BlY2lmaWMgdmFyaWFudCBuYW1lLlxuICAgKiBAcGFyYW0gdmFyaWFudE5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgdmFyaWFudCB0byBsb29rIHVwXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBmb3IgdGhlIHZhcmlhbnQsIG9yIHVuZGVmaW5lZCBpZiB0aGUgdmFyaWFudCBkb2Vzbid0IGV4aXN0XG4gICAqL1xuICBnZXRWYXJpYW50TWF0ZXJpYWwodmFyaWFudE5hbWU6IHN0cmluZykge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxWYXJpYW50cy5nZXQodmFyaWFudE5hbWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG1hdGVyaWFsIGZvciB0aGlzIHByaW1pdGl2ZSBhbmQgdXBkYXRlcyByZW5kZXJpbmcgc29ydCBrZXlzLlxuICAgKiBUaGUgc29ydCBrZXkgaXMgdXBkYXRlZCBiYXNlZCBvbiBtYXRlcmlhbCBwcm9wZXJ0aWVzIGZvciBlZmZpY2llbnQgcmVuZGVyaW5nIG9yZGVyLlxuICAgKiBAcGFyYW0gbWF0IC0gVGhlIG1hdGVyaWFsIHRvIGFzc2lnbiB0byB0aGlzIHByaW1pdGl2ZVxuICAgKi9cbiAgc2V0IG1hdGVyaWFsKG1hdDogTWF0ZXJpYWwpIHtcbiAgICBpZiAodGhpcy5fX3ZlcnRleEhhbmRsZXMgIT0gbnVsbCAmJiB0aGlzLl9fbWF0ZXJpYWwgIT09IG1hdCkge1xuICAgICAgLy8gVGhlIHByaW1pdGl2ZSBtYXkgYWxyZWFkeSBiZSBkcmF3bjogdGhlIFdlYkdQVSByZW5kZXIgYnVuZGxlcyByZWNvcmRlZCB3aXRoIHRoZSBmb3JtZXIgbWF0ZXJpYWwgYXJlIGRyb3BwZWQuXG4gICAgICBQcmltaXRpdmUuX192YXJpYW50VXBkYXRlQ291bnQrKztcbiAgICB9XG4gICAgdGhpcy5fX21hdGVyaWFsID0gbWF0O1xuICAgIGNvbnN0IGlzQmxlbmQgPSBtYXQuaXNCbGVuZCgpO1xuICAgIC8vIEJsZW5kIHByaW1pdGl2ZXMgYXJlIG9yZGVyZWQgYnkgdmlldyBkZXB0aCwgd2hpY2ggbGl2ZXMgb3V0c2lkZSB0aGUgc29ydFxuICAgIC8vIGtleS4gS2VlcCB0aGVpciBNYXRlcmlhbCBVSUQgYml0cyB6ZXJvIHNvIHRoYXQgdGhlIHNvcnQga2V5IGNvbXBhcmlzb25cbiAgICAvLyBmYWxscyB0aHJvdWdoIHRvIHRoZSBkZXB0aCB0aWVicmVhayBpbnNpZGUgdGhlIHNhbWUgdHJhbnNsdWNlbmN5IGJ1Y2tldC5cbiAgICAvLyBUaGUgUmVuZGVyIFF1ZXVlIGJpdHMgYXJlIGxlZnQgdW50b3VjaGVkIGFzIGFuIGV4cGxpY2l0IG92ZXJyaWRlLlxuICAgIHRoaXMuc2V0U29ydEtleShcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X01hdGVyaWFsLFxuICAgICAgUHJpbWl0aXZlU29ydEtleV9CaXRMZW5ndGhfTWF0ZXJpYWwsXG4gICAgICBpc0JsZW5kID8gMCA6IG1hdC5tYXRlcmlhbFVJRFxuICAgICk7XG5cbiAgICBsZXQgdHJhbnNsdWNlbmN5VHlwZSA9IDA7IC8vIG9wYXF1ZVxuICAgIGlmIChtYXQuaXNUcmFuc2x1Y2VudE9wYXF1ZSgpKSB7XG4gICAgICB0cmFuc2x1Y2VuY3lUeXBlID0gMTsgLy8gdHJhbnNsdWNlbnRcbiAgICB9IGVsc2UgaWYgKGlzQmxlbmQpIHtcbiAgICAgIHRyYW5zbHVjZW5jeVR5cGUgPSBtYXQucmVuZGVyU3RhdGUuZGVwdGhXcml0ZVdoZW5CbGVuZCA/IDIgOiAzOyAvLyBibGVuZCB3aXRoL3dpdGhvdXQgWldyaXRlXG4gICAgfVxuICAgIHRoaXMuc2V0U29ydEtleShcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1RyYW5zbHVjZW5jeVR5cGUsXG4gICAgICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9UcmFuc2x1Y2VuY3lUeXBlLFxuICAgICAgdHJhbnNsdWNlbmN5VHlwZVxuICAgICk7XG4gICAgdGhpcy5fX3NldFByaW1pdGl2ZVR5cGVTb3J0S2V5KHRoaXMuX19tb2RlKTtcbiAgICBtYXQuX2FkZEJlbG9uZ1ByaW1pdGl2ZSh0aGlzKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogV3JpdGVzIHRoZSBwcmltaXRpdmUgdHlwZSBiaXRzIG9mIHRoZSBzb3J0IGtleS4gQmxlbmQgcHJpbWl0aXZlcyB6ZXJvIHRoZW1cbiAgICogZm9yIHRoZSBzYW1lIHJlYXNvbiBhcyB0aGUgTWF0ZXJpYWwgVUlEIGJpdHM6IHdpdGhpbiBhIGJsZW5kIGJ1Y2tldCB0aGVcbiAgICogcHJpbWl0aXZlcyBtdXN0IGJlIG9yZGVyZWQgYnkgdmlldyBkZXB0aCwgbm90IGJ5IHByaW1pdGl2ZSB0eXBlLlxuICAgKiBAcGFyYW0gbW9kZSAtIFRoZSBwcmltaXRpdmUgbW9kZSBvZiB0aGlzIHByaW1pdGl2ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX3NldFByaW1pdGl2ZVR5cGVTb3J0S2V5KG1vZGU6IFByaW1pdGl2ZU1vZGVFbnVtKSB7XG4gICAgLy8gVGhlIG1hdGVyaWFsIHNldHRlciBydW5zIGJlZm9yZSBzZXREYXRhIGFzc2lnbnMgdGhlIHJlYWwgbW9kZSwgc28gdGhlXG4gICAgLy8gbW9kZSBjYW4gc3RpbGwgYmUgUHJpbWl0aXZlTW9kZS5Vbmtub3duIChpbmRleCAtMSkgaGVyZS4gc2V0RGF0YSB3cml0ZXNcbiAgICAvLyB0aGUgdHlwZSBiaXRzIGFnYWluIG9uY2UgdGhlIG1vZGUgaXMga25vd24uXG4gICAgY29uc3QgcHJpbWl0aXZlVHlwZSA9IG1vZGUuaW5kZXggPj0gMCA/IG1vZGUuaW5kZXggOiAwO1xuICAgIHRoaXMuc2V0U29ydEtleShcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1ByaW1pdGl2ZVR5cGUsXG4gICAgICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9QcmltaXRpdmVUeXBlLFxuICAgICAgdGhpcy5fX21hdGVyaWFsLmlzQmxlbmQoKSA/IDAgOiBwcmltaXRpdmVUeXBlXG4gICAgKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjdXJyZW50IG1hdGVyaWFsIGFzc2lnbmVkIHRvIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcmV0dXJucyBUaGUgbWF0ZXJpYWwgY3VycmVudGx5IGluIHVzZVxuICAgKi9cbiAgZ2V0IG1hdGVyaWFsKCkge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgc29ydCBrZXkgYnkgc2V0dGluZyBhIHNwZWNpZmljIGJpdCByYW5nZSB3aXRoIGEgdmFsdWUuXG4gICAqIFNvcnQga2V5cyBhcmUgdXNlZCB0byBvcHRpbWl6ZSByZW5kZXJpbmcgb3JkZXIgZm9yIHRyYW5zcGFyZW5jeSBhbmQgbWF0ZXJpYWwgYmF0Y2hpbmcuXG4gICAqIEBwYXJhbSBvZmZzZXQgLSBUaGUgYml0IG9mZnNldCBwb3NpdGlvbiB3aGVyZSB0byBzdGFydCB3cml0aW5nXG4gICAqIEBwYXJhbSBsZW5ndGggLSBUaGUgbnVtYmVyIG9mIGJpdHMgdG8gd3JpdGVcbiAgICogQHBhcmFtIHZhbHVlIC0gVGhlIHZhbHVlIHRvIGVuY29kZSBpbiB0aGUgc3BlY2lmaWVkIGJpdCByYW5nZVxuICAgKi9cbiAgc2V0U29ydEtleShvZmZzZXQ6IFByaW1pdGl2ZVNvcnRLZXlPZmZzZXQsIGxlbmd0aDogUHJpbWl0aXZlU29ydEtleUxlbmd0aCwgdmFsdWU6IG51bWJlcikge1xuICAgIGNvbnN0IGZvcm1lclNvcnRLZXkgPSB0aGlzLl9zb3J0a2V5O1xuICAgIC8vIENyZWF0ZXMgYSBtYXNrIHdpdGggdGhlIHNwZWNpZmllZCBiaXQgbGVuZ3RoXG4gICAgY29uc3QgbWFzayA9ICgxIDw8IGxlbmd0aCkgLSAxO1xuICAgIC8vIENsZWFyIGRlc2lnbmF0ZWQgb2Zmc2V0IGJpdHNcbiAgICB0aGlzLl9zb3J0a2V5ICY9IH4obWFzayA8PCBvZmZzZXQpO1xuICAgIC8vIFdyaXRlcyBhIHZhbHVlIHRvIHRoZSBzcGVjaWZpZWQgb2Zmc2V0XG4gICAgdGhpcy5fc29ydGtleSB8PSAodmFsdWUgJiBtYXNrKSA8PCBvZmZzZXQ7XG4gICAgaWYgKHRoaXMuX3NvcnRrZXkgIT09IGZvcm1lclNvcnRLZXkpIHtcbiAgICAgIC8vIFRoZSByZW5kZXIgcGFzc2VzIHJldXNlIHRoZWlyIHNvcnRlZCBwcmltaXRpdmVzLCBhbmQgdGhlIGJvdW5kcyBvZiB0aGUgdHJhbnNsdWNlbmN5IHR5cGVzIGluIHRoZW0sIHVudGlsIHRoaXMuXG4gICAgICB0aGlzLl9fZW5naW5lLm1hdGVyaWFsUmVwb3NpdG9yeS5faW5jcmVtZW50RHJhd09yZGVyVmVyc2lvbigpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByZW5kZXIgcXVldWUgdmFsdWUgb2YgdGhpcyBwcmltaXRpdmUuXG4gICAqIEhpZ2hlciB2YWx1ZXMgZHJhdyBsYXRlciB3aXRoaW4gdGhlIHNhbWUgdHJhbnNsdWNlbmN5IGJ1Y2tldC5cbiAgICpcbiAgICogQmxlbmRlZCBwcmltaXRpdmVzIHdpdGggdGhlIHNhbWUgcXVldWUgYXJlIHNvcnRlZCBieSB2aWV3IGRlcHRoLCBzbyB0aGV5IGNhbiBjaGFuZ2UgcGxhY2VzIHdoZW4gdGhleSBvciB0aGUgY2FtZXJhXG4gICAqIG1vdmUsIGFuZCBXZWJHUFUgdGhlbiByZWNvcmRzIHRoZSBibGVuZGVkIGRyYXdzIG9mIHRoZSByZW5kZXIgcGFzcyBhZ2Fpbi4gR2l2aW5nIHRoZW0gZGlmZmVyZW50IHF1ZXVlcyBrZWVwcyB0aGVpclxuICAgKiBvcmRlciBmaXhlZCwgd2hlcmUgdGhlIGRpc3RhbmNlIGRvZXMgbm90IG1hdHRlci5cbiAgICogQHBhcmFtIHF1ZXVlIC0gQW4gaW50ZWdlciBiZXR3ZWVuIDAgYW5kIGBQcmltaXRpdmUubWF4UmVuZGVyUXVldWVgIHJlcHJlc2VudGluZyB0aGUgcmVsYXRpdmUgZHJhdyBvcmRlci4gQSB2YWx1ZSBvdXRcbiAgICogICBvZiB0aGUgcmFuZ2UgaXMgY2xhbXBlZCB3aXRoIGEgd2FybmluZ1xuICAgKi9cbiAgc2V0UmVuZGVyUXVldWUocXVldWU6IG51bWJlcikge1xuICAgIC8vIGBxdWV1ZSB8IDBgIHdvdWxkIHdyYXAgbGFyZ2UgdmFsdWVzIGFyb3VuZCB0byBhIHdyb25nIHBsYWNlLiBOYU4gYmVjb21lcyAwLlxuICAgIGNvbnN0IGNsYW1wZWQgPSBNYXRoLm1heCgwLCBNYXRoLm1pbihQcmltaXRpdmUubWF4UmVuZGVyUXVldWUsIE1hdGgudHJ1bmMocXVldWUpIHx8IDApKTtcbiAgICBpZiAoY2xhbXBlZCAhPT0gcXVldWUpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgIGBQcmltaXRpdmUuc2V0UmVuZGVyUXVldWU6ICR7cXVldWV9IGlzIG5vdCBhbiBpbnRlZ2VyIGJldHdlZW4gMCBhbmQgJHtQcmltaXRpdmUubWF4UmVuZGVyUXVldWV9LiAke2NsYW1wZWR9IGlzIHVzZWQgaW5zdGVhZC5gXG4gICAgICApO1xuICAgIH1cbiAgICB0aGlzLnNldFNvcnRLZXkoUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUmVuZGVyUXVldWUsIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlLCBjbGFtcGVkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBc3NvY2lhdGVzIHRoaXMgcHJpbWl0aXZlIHdpdGggYSBwYXJlbnQgbWVzaC5cbiAgICogVGhpcyBlc3RhYmxpc2hlcyB0aGUgaGllcmFyY2hpY2FsIHJlbGF0aW9uc2hpcCBiZXR3ZWVuIG1lc2ggYW5kIHByaW1pdGl2ZS5cbiAgICogQHBhcmFtIG1lc2ggLSBUaGUgbWVzaCB0aGF0IHRoaXMgcHJpbWl0aXZlIGJlbG9uZ3MgdG9cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfYmVsb25nVG9NZXNoKG1lc2g6IE1lc2gpIHtcbiAgICB0aGlzLl9fbWVzaCA9IG1lc2g7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWVzaCB0aGF0IHRoaXMgcHJpbWl0aXZlIGJlbG9uZ3MgdG8uXG4gICAqIEByZXR1cm5zIFRoZSBwYXJlbnQgbWVzaCBpZiBpdCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIGdldCBtZXNoKCk6IElNZXNoIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX21lc2g7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGJhY2t1cCBvZiB0aGUgY3VycmVudCBtYXRlcmlhbCBmb3IgbGF0ZXIgcmVzdG9yYXRpb24uXG4gICAqIFVzZWQgaW50ZXJuYWxseSBmb3IgbWF0ZXJpYWwgc3dpdGNoaW5nIG9wZXJhdGlvbnMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2JhY2t1cE1hdGVyaWFsKCkge1xuICAgIHRoaXMuX3ByZXZNYXRlcmlhbCA9IG5ldyBXZWFrUmVmKHRoaXMuX19tYXRlcmlhbCk7XG4gIH1cblxuICAvKipcbiAgICogUmVzdG9yZXMgdGhlIHByZXZpb3VzbHkgYmFja2VkLXVwIG1hdGVyaWFsIGlmIGl0IHN0aWxsIGV4aXN0cy5cbiAgICogVXNlZCBpbnRlcm5hbGx5IGZvciByZXZlcnRpbmcgbWF0ZXJpYWwgY2hhbmdlcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcmVzdG9yZU1hdGVyaWFsKCkge1xuICAgIGNvbnN0IG1hdGVyaWFsID0gdGhpcy5fcHJldk1hdGVyaWFsLmRlcmVmKCk7XG4gICAgaWYgKG1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19tYXRlcmlhbCA9IG1hdGVyaWFsO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYSBwcmltaXRpdmUgaW5zdGFuY2UgYnkgaXRzIHVuaXF1ZSBpZGVudGlmaWVyLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBwcmltaXRpdmUgdG8gZmluZFxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGlmIGZvdW5kIGFuZCBzdGlsbCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZXNbcHJpbWl0aXZlVWlkXT8uZGVyZWYoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJdGVyYXRlcyBvdmVyIGFsbCBsaXZlIHByaW1pdGl2ZXMgY3JlYXRlZCBpbiB0aGlzIGFwcGxpY2F0aW9uLlxuICAgKiBAcGFyYW0gY2FsbGJhY2sgLSBDYWxsZWQgZm9yIGVhY2ggbGl2ZSBwcmltaXRpdmVcbiAgICovXG4gIHN0YXRpYyBmb3JFYWNoUHJpbWl0aXZlKGNhbGxiYWNrOiAocHJpbWl0aXZlOiBQcmltaXRpdmUpID0+IHZvaWQpOiB2b2lkIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSB0aGlzLl9fcHJpbWl0aXZlc1tpXT8uZGVyZWYoKTtcbiAgICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgICBjYWxsYmFjayhwcmltaXRpdmUpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b3RhbCBudW1iZXIgb2YgcHJpbWl0aXZlcyBjcmVhdGVkIGluIHRoZSBhcHBsaWNhdGlvbi5cbiAgICogQHJldHVybnMgVGhlIHRvdGFsIGNvdW50IG9mIHByaW1pdGl2ZXNcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIE5vdGlmaWVzIHRoZSBwcmltaXRpdmUgdGhhdCBpdHMgcG9zaXRpb24gYWNjZXNzb3IgaGFzIGJlZW4gdXBkYXRlZC5cbiAgICogVGhpcyB0cmlnZ2VycyByZWNhbGN1bGF0aW9uIG9mIGJvdW5kaW5nIGJveGVzIGFuZCBtZXNoIHVwZGF0ZXMuXG4gICAqIEBwYXJhbSBhY2Nlc3NvclZlcnNpb24gLSBUaGUgbmV3IHZlcnNpb24gbnVtYmVyIG9mIHRoZSB1cGRhdGVkIGFjY2Vzc29yXG4gICAqL1xuICBvbkFjY2Vzc29yVXBkYXRlZChhY2Nlc3NvclZlcnNpb246IG51bWJlcikge1xuICAgIHRoaXMuX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiA9IGFjY2Vzc29yVmVyc2lvbjtcbiAgICBpZiAodGhpcy5fX21lc2ggIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX21lc2guX29uUHJpbWl0aXZlUG9zaXRpb25VcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZlcnRleCBhbmQgaW5kZXggZGF0YSBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIFRoaXMgaXMgdGhlIG1haW4gbWV0aG9kIGZvciBjb25maWd1cmluZyBwcmltaXRpdmUgZ2VvbWV0cnkgYW5kIHJlbmRlcmluZyBwcm9wZXJ0aWVzLlxuICAgKiBAcGFyYW0gYXR0cmlidXRlcyAtIE1hcCBvZiB2ZXJ0ZXggYXR0cmlidXRlcyB3aXRoIHRoZWlyIHNlbWFudGljIG1lYW5pbmdzXG4gICAqIEBwYXJhbSBtb2RlIC0gVGhlIHByaW1pdGl2ZSByZW5kZXJpbmcgbW9kZSAodHJpYW5nbGVzLCB0cmlhbmdsZSBzdHJpcCwgZXRjLilcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gT3B0aW9uYWwgbWF0ZXJpYWwgdG8gYXNzaWduICh1c2VzIGRlZmF1bHQgaWYgbm90IHByb3ZpZGVkKVxuICAgKiBAcGFyYW0gaW5kaWNlc0FjY2Vzc29yIC0gT3B0aW9uYWwgaW5kZXggYWNjZXNzb3IgZm9yIGluZGV4ZWQgcmVuZGVyaW5nXG4gICAqL1xuICBzZXREYXRhKGF0dHJpYnV0ZXM6IEF0dHJpYnV0ZXMsIG1vZGU6IFByaW1pdGl2ZU1vZGVFbnVtLCBtYXRlcmlhbD86IE1hdGVyaWFsLCBpbmRpY2VzQWNjZXNzb3I/OiBBY2Nlc3Nvcikge1xuICAgIGlmIChpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX29JbmRpY2VzID0gbmV3IFNvbWUoaW5kaWNlc0FjY2Vzc29yKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX29JbmRpY2VzID0gbmV3IE5vbmUoKTtcbiAgICB9XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMgPSBhdHRyaWJ1dGVzO1xuXG4gICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKSE7XG4gICAgcG9zaXRpb25BY2Nlc3Nvci5fcHJpbWl0aXZlID0gbmV3IFdlYWtSZWYodGhpcyk7XG5cbiAgICBpZiAobWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IG1hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLm1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIGlzU2tpbm5pbmc6IHRydWUsXG4gICAgICAgIGlzTGlnaHRpbmc6IHRydWUsXG4gICAgICB9KTtcbiAgICB9XG4gICAgdGhpcy5fX21vZGUgPSBtb2RlO1xuICAgIHRoaXMuX19zZXRQcmltaXRpdmVUeXBlU29ydEtleShtb2RlKTtcblxuICAgIHRoaXMuX19wcmltaXRpdmVVaWQgPSBQcmltaXRpdmUuX19wcmltaXRpdmVDb3VudCsrO1xuICAgIFByaW1pdGl2ZS5fX3ByaW1pdGl2ZXNbdGhpcy5fX3ByaW1pdGl2ZVVpZF0gPSBuZXcgV2Vha1JlZih0aGlzKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdmVydGV4IGRhdGEgZnJvbSBhIGRlc2NyaXB0b3IgaW50byB0aGlzIHByaW1pdGl2ZS5cbiAgICogQ3JlYXRlcyBhcHByb3ByaWF0ZSBidWZmZXJzIGFuZCBhY2Nlc3NvcnMgZm9yIHRoZSBwcm92aWRlZCBkYXRhLlxuICAgKiBAcGFyYW0gZGVzYyAtIERlc2NyaXB0b3IgY29udGFpbmluZyBhcnJheXMgb2YgdmVydGV4IGRhdGEgYW5kIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIGNvcHlWZXJ0ZXhEYXRhKHsgYXR0cmlidXRlcywgYXR0cmlidXRlU2VtYW50aWNzLCBwcmltaXRpdmVNb2RlLCBpbmRpY2VzLCBtYXRlcmlhbCB9OiBQcmltaXRpdmVEZXNjcmlwdG9yKSB7XG4gICAgbGV0IHN1bU9mQXR0cmlidXRlc0J5dGVTaXplID0gMDtcbiAgICBjb25zdCBieXRlQWxpZ24gPSA0O1xuICAgIGF0dHJpYnV0ZXMuZm9yRWFjaChhdHRyaWJ1dGUgPT4ge1xuICAgICAgc3VtT2ZBdHRyaWJ1dGVzQnl0ZVNpemUgKz0gYXR0cmlidXRlLmJ5dGVMZW5ndGg7XG4gICAgfSk7XG5cbiAgICBsZXQgYnVmZmVyU2l6ZSA9IHN1bU9mQXR0cmlidXRlc0J5dGVTaXplO1xuICAgIGlmIChpbmRpY2VzICE9IG51bGwpIHtcbiAgICAgIGJ1ZmZlclNpemUgKz0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKGluZGljZXMuYnl0ZUxlbmd0aCwgYnl0ZUFsaWduKTtcbiAgICB9XG5cbiAgICBjb25zdCBidWZmZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuY3JlYXRlQnVmZmVyT25EZW1hbmQoQnVmZmVyVXNlLkNQVUdlbmVyaWMsIGJ1ZmZlclNpemUsIGJ5dGVBbGlnbik7XG5cbiAgICBsZXQgaW5kaWNlc0NvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIGxldCBpbmRpY2VzQWNjZXNzb3I6IEFjY2Vzc29yO1xuICAgIGlmIChpbmRpY2VzICE9IG51bGwpIHtcbiAgICAgIGluZGljZXNDb21wb25lbnRUeXBlID0gQ29tcG9uZW50VHlwZS5mcm9tVHlwZWRBcnJheShpbmRpY2VzKTtcbiAgICAgIGNvbnN0IGluZGljZXNCdWZmZXJWaWV3UmVzdWx0ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogaW5kaWNlcy5ieXRlTGVuZ3RoLFxuICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgfSk7XG4gICAgICBpZiAoaW5kaWNlc0J1ZmZlclZpZXdSZXN1bHQuaXNFcnIoKSkge1xuICAgICAgICB0aHJvdyBuZXcgUm5FeGNlcHRpb24oaW5kaWNlc0J1ZmZlclZpZXdSZXN1bHQuZ2V0Um5FcnJvcigpKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGluZGljZXNBY2Nlc3NvclJlc3VsdCA9IGluZGljZXNCdWZmZXJWaWV3UmVzdWx0LmdldCgpLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgY29tcG9uZW50VHlwZTogaW5kaWNlc0NvbXBvbmVudFR5cGUsXG4gICAgICAgIGNvdW50OiBpbmRpY2VzLmJ5dGVMZW5ndGggLyBpbmRpY2VzQ29tcG9uZW50VHlwZS5nZXRTaXplSW5CeXRlcygpLFxuICAgICAgfSk7XG4gICAgICBpZiAoaW5kaWNlc0FjY2Vzc29yUmVzdWx0LmlzRXJyKCkpIHtcbiAgICAgICAgdGhyb3cgbmV3IFJuRXhjZXB0aW9uKGluZGljZXNBY2Nlc3NvclJlc3VsdC5nZXRSbkVycm9yKCkpO1xuICAgICAgfVxuICAgICAgaW5kaWNlc0FjY2Vzc29yID0gaW5kaWNlc0FjY2Vzc29yUmVzdWx0LmdldCgpO1xuICAgICAgLy8gY29weSBpbmRpY2VzXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluZGljZXMhLmJ5dGVMZW5ndGggLyBpbmRpY2VzQWNjZXNzb3IhLmNvbXBvbmVudFNpemVJbkJ5dGVzOyBpKyspIHtcbiAgICAgICAgaW5kaWNlc0FjY2Vzc29yIS5zZXRTY2FsYXIoaSwgaW5kaWNlcyFbaV0sIHt9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBhdHRyaWJ1dGVzQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogc3VtT2ZBdHRyaWJ1dGVzQnl0ZVNpemUsXG4gICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICB9KVxuICAgICAgLnVud3JhcEZvcmNlKCk7XG5cbiAgICBjb25zdCBhdHRyaWJ1dGVBY2Nlc3NvcnM6IEFycmF5PEFjY2Vzc29yPiA9IFtdO1xuICAgIGNvbnN0IGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzOiBBcnJheTxDb21wb25lbnRUeXBlRW51bT4gPSBbXTtcblxuICAgIGF0dHJpYnV0ZXMuZm9yRWFjaCgodHlwZWRBcnJheSwgaSkgPT4ge1xuICAgICAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gQ29tcG9zaXRpb25UeXBlLnZlY3RvckZyb20oVmVydGV4QXR0cmlidXRlLnRvVmVjdG9yQ29tcG9uZW50TihhdHRyaWJ1dGVTZW1hbnRpY3NbaV0pKTtcbiAgICAgIGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzW2ldID0gQ29tcG9uZW50VHlwZS5mcm9tVHlwZWRBcnJheShhdHRyaWJ1dGVzW2ldKTtcbiAgICAgIGNvbnN0IGFjY2Vzc29yOiBBY2Nlc3NvciA9IGF0dHJpYnV0ZXNCdWZmZXJWaWV3XG4gICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZSxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLmZyb21UeXBlZEFycmF5KGF0dHJpYnV0ZXNbaV0pLFxuICAgICAgICAgIGNvdW50OlxuICAgICAgICAgICAgdHlwZWRBcnJheS5ieXRlTGVuZ3RoIC9cbiAgICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSAvXG4gICAgICAgICAgICBhdHRyaWJ1dGVDb21wb25lbnRUeXBlc1tpXS5nZXRTaXplSW5CeXRlcygpLFxuICAgICAgICB9KVxuICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICAgIGFjY2Vzc29yLmNvcHlGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5KTtcbiAgICAgIGF0dHJpYnV0ZUFjY2Vzc29ycy5wdXNoKGFjY2Vzc29yKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IGF0dHJpYnV0ZU1hcDogTWFwPFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZywgQWNjZXNzb3I+ID0gbmV3IE1hcCgpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYXR0cmlidXRlU2VtYW50aWNzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBhdHRyaWJ1dGVTZW1hbnRpYyA9IGF0dHJpYnV0ZVNlbWFudGljc1tpXTtcbiAgICAgIGF0dHJpYnV0ZU1hcC5zZXQoYXR0cmlidXRlU2VtYW50aWMsIGF0dHJpYnV0ZUFjY2Vzc29yc1tpXSk7XG4gICAgfVxuXG4gICAgdGhpcy5zZXREYXRhKGF0dHJpYnV0ZU1hcCwgcHJpbWl0aXZlTW9kZSwgbWF0ZXJpYWwsIGluZGljZXNBY2Nlc3NvciEpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgcHJpbWl0aXZlIGZyb20gYSBkZXNjcmlwdG9yIGNvbnRhaW5pbmcgdmVydGV4IGRhdGEuXG4gICAqIFRoaXMgaXMgYSBmYWN0b3J5IG1ldGhvZCB0aGF0IGNyZWF0ZXMgYW5kIGluaXRpYWxpemVzIGEgcHJpbWl0aXZlIGluIG9uZSBzdGVwLlxuICAgKiBAcGFyYW0gZGVzYyAtIFRoZSBwcmltaXRpdmUgZGVzY3JpcHRvciB3aXRoIHZlcnRleCBkYXRhIGFuZCBjb25maWd1cmF0aW9uXG4gICAqIEByZXR1cm5zIEEgbmV3IHByaW1pdGl2ZSBpbnN0YW5jZSB3aXRoIHRoZSBzcGVjaWZpZWQgZGF0YVxuICAgKi9cbiAgc3RhdGljIGNyZWF0ZVByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSwgZGVzYzogUHJpbWl0aXZlRGVzY3JpcHRvcikge1xuICAgIGNvbnN0IHByaW1pdGl2ZSA9IG5ldyBQcmltaXRpdmUoZW5naW5lKTtcbiAgICBwcmltaXRpdmUuY29weVZlcnRleERhdGEoZGVzYyk7XG4gICAgcmV0dXJuIHByaW1pdGl2ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbmRleCBhY2Nlc3NvciBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBhY2Nlc3NvciBpZiBpbmRpY2VzIGFyZSB1c2VkLCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgaW5kaWNlc0FjY2Vzc29yKCk6IEFjY2Vzc29yIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX29JbmRpY2VzLnVud3JhcE9yVW5kZWZpbmVkKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVydGV4IGNvdW50IGZvciBpbmRleGVkIHByaW1pdGl2ZXMuXG4gICAqIEZvciBpbmRleGVkIHJlbmRlcmluZywgdGhpcyByZXR1cm5zIHRoZSBudW1iZXIgb2YgaW5kaWNlcy5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBpbmRpY2VzIGlmIGluZGV4ZWQsIG90aGVyd2lzZSB0aGUgdmVydGV4IGNvdW50XG4gICAqL1xuICBnZXRWZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkKCkge1xuICAgIGlmICh0aGlzLmluZGljZXNBY2Nlc3Nvcikge1xuICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggY291bnQgYmFzZWQgb24gdmVydGV4IGJ1ZmZlciBkYXRhLlxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHZlcnRpY2VzIGluIHRoZSB2ZXJ0ZXggYnVmZmVyc1xuICAgKi9cbiAgZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKTogQ291bnQge1xuICAgIGZvciAoY29uc3QgYWNjZXNzb3Igb2YgdGhpcy5fX2F0dHJpYnV0ZXMudmFsdWVzKCkpIHtcbiAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgfVxuICAgIHJldHVybiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgdGhlIHRyaWFuZ2xlIGNvdW50IGZvciBpbmRleGVkIHByaW1pdGl2ZXMuXG4gICAqIFRoZSBjb3VudCBkZXBlbmRzIG9uIHRoZSBwcmltaXRpdmUgbW9kZSAodHJpYW5nbGVzLCB0cmlhbmdsZSBzdHJpcCwgZXRjLikuXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgdHJpYW5nbGVzIHRoYXQgd2lsbCBiZSByZW5kZXJlZCB3aXRoIGluZGljZXNcbiAgICovXG4gIGdldFRyaWFuZ2xlQ291bnRBc0luZGljZXNCYXNlZCgpOiBDb3VudCB7XG4gICAgaWYgKHRoaXMuaW5kaWNlc0FjY2Vzc29yKSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19tb2RlKSB7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXM6XG4gICAgICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudCAvIDM7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwOlxuICAgICAgICAgIHJldHVybiB0aGlzLmluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW46XG4gICAgICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudCAtIDI7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgcmV0dXJuIDA7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmdldFRyaWFuZ2xlQ291bnRBc1ZlcnRpY2VzQmFzZWQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB0cmlhbmdsZSBjb3VudCBmb3Igbm9uLWluZGV4ZWQgcHJpbWl0aXZlcy5cbiAgICogVGhlIGNvdW50IGRlcGVuZHMgb24gdGhlIHByaW1pdGl2ZSBtb2RlIGFuZCB2ZXJ0ZXggY291bnQuXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgdHJpYW5nbGVzIHRoYXQgd2lsbCBiZSByZW5kZXJlZCBmcm9tIHZlcnRpY2VzXG4gICAqL1xuICBnZXRUcmlhbmdsZUNvdW50QXNWZXJ0aWNlc0Jhc2VkKCk6IENvdW50IHtcbiAgICBmb3IgKGNvbnN0IGFjY2Vzc29yIG9mIHRoaXMuX19hdHRyaWJ1dGVzLnZhbHVlcygpKSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19tb2RlKSB7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXM6XG4gICAgICAgICAgcmV0dXJuIGFjY2Vzc29yLmVsZW1lbnRDb3VudCAvIDM7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwOlxuICAgICAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW46XG4gICAgICAgICAgcmV0dXJuIGFjY2Vzc29yLmVsZW1lbnRDb3VudCAtIDI7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgcmV0dXJuIDA7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIHByaW1pdGl2ZSB1c2VzIGluZGV4LWJhc2VkIHJlbmRlcmluZy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgcHJpbWl0aXZlIGhhcyBhbiBpbmRleCBidWZmZXIsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaGFzSW5kaWNlcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX29JbmRpY2VzLmhhcygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYWxsIHZlcnRleCBhdHRyaWJ1dGUgYWNjZXNzb3JzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgYWxsIGF0dHJpYnV0ZSBhY2Nlc3NvcnNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVBY2Nlc3NvcnMoKTogQXJyYXk8QWNjZXNzb3I+IHtcbiAgICBjb25zdCBhY2Nlc3NvcnM6IEFycmF5PEFjY2Vzc29yPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goYWNjZXNzb3IgPT4ge1xuICAgICAgYWNjZXNzb3JzLnB1c2goYWNjZXNzb3IpO1xuICAgIH0pO1xuICAgIHJldHVybiBhY2Nlc3NvcnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIHNwZWNpZmljIHZlcnRleCBhdHRyaWJ1dGUgYnkgaXRzIHNlbWFudGljIG1lYW5pbmcuXG4gICAqIEBwYXJhbSBzZW1hbnRpYyAtIFRoZSBzZW1hbnRpYyBpZGVudGlmaWVyIGZvciB0aGUgYXR0cmlidXRlXG4gICAqIEByZXR1cm5zIFRoZSBhY2Nlc3NvciBmb3IgdGhlIGF0dHJpYnV0ZSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgZ2V0QXR0cmlidXRlKHNlbWFudGljOiBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcpIHtcbiAgICByZXR1cm4gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KHNlbWFudGljKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlIHNlbWFudGljIGlkZW50aWZpZXJzLlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBhbGwgYXR0cmlidXRlIHNlbWFudGljIHN0cmluZ3NcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVTZW1hbnRpY3MoKTogQXJyYXk8VmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nPiB7XG4gICAgY29uc3Qgc2VtYW50aWNzOiBBcnJheTxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmc+ID0gW107XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuZm9yRWFjaCgoX2FjY2Vzc29yLCBzZW1hbnRpYykgPT4ge1xuICAgICAgc2VtYW50aWNzLnB1c2goc2VtYW50aWMpO1xuICAgIH0pO1xuICAgIHJldHVybiBzZW1hbnRpY3M7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbiBpdGVyYXRvciBmb3IgYWxsIGF0dHJpYnV0ZSBlbnRyaWVzIChzZW1hbnRpYywgYWNjZXNzb3IgcGFpcnMpLlxuICAgKiBAcmV0dXJucyBBbiBpdGVyYXRvciBvdmVyIGF0dHJpYnV0ZSBtYXAgZW50cmllc1xuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZUVudHJpZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19hdHRyaWJ1dGVzLmVudHJpZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb3NpdGlvbiB0eXBlcyBvZiBhbGwgdmVydGV4IGF0dHJpYnV0ZXMuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGNvbXBvc2l0aW9uIHR5cGVzIChWZWMyLCBWZWMzLCBWZWM0LCBTY2FsYXIsIGV0Yy4pXG4gICAqL1xuICBnZXQgYXR0cmlidXRlQ29tcG9zaXRpb25UeXBlcygpOiBBcnJheTxDb21wb3NpdGlvblR5cGVFbnVtPiB7XG4gICAgY29uc3QgdHlwZXM6IEFycmF5PENvbXBvc2l0aW9uVHlwZUVudW0+ID0gW107XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuZm9yRWFjaChhY2Nlc3NvciA9PiB7XG4gICAgICB0eXBlcy5wdXNoKGFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gdHlwZXM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGVzIG9mIGFsbCB2ZXJ0ZXggYXR0cmlidXRlcy5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgY29tcG9uZW50IHR5cGVzIChGbG9hdCwgVW5zaWduZWRCeXRlLCBldGMuKVxuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzKCk6IEFycmF5PENvbXBvbmVudFR5cGVFbnVtPiB7XG4gICAgY29uc3QgdHlwZXM6IEFycmF5PENvbXBvbmVudFR5cGVFbnVtPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goYWNjZXNzb3IgPT4ge1xuICAgICAgdHlwZXMucHVzaChhY2Nlc3Nvci5jb21wb25lbnRUeXBlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB0eXBlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcmltaXRpdmUgcmVuZGVyaW5nIG1vZGUuXG4gICAqIEByZXR1cm5zIFRoZSBwcmltaXRpdmUgbW9kZSBlbnVtIChUcmlhbmdsZXMsIFRyaWFuZ2xlU3RyaXAsIGV0Yy4pXG4gICAqL1xuICBnZXQgcHJpbWl0aXZlTW9kZSgpOiBQcmltaXRpdmVNb2RlRW51bSB7XG4gICAgcmV0dXJuIHRoaXMuX19tb2RlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIHByaW1pdGl2ZSdzIFVJRFxuICAgKi9cbiAgZ2V0IHByaW1pdGl2ZVVpZCgpOiBQcmltaXRpdmVVSUQge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnNpb24gbnVtYmVyIG9mIHRoZSBwb3NpdGlvbiBhY2Nlc3Nvci5cbiAgICogVXNlZCB0byB0cmFjayB3aGVuIHBvc2l0aW9uIGRhdGEgaGFzIGJlZW4gdXBkYXRlZC5cbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgcG9zaXRpb24gYWNjZXNzb3IgdmVyc2lvblxuICAgKi9cbiAgZ2V0IHBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBheGlzLWFsaWduZWQgYm91bmRpbmcgYm94IGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogVGhlIEFBQkIgaXMgY2FsY3VsYXRlZCBmcm9tIHBvc2l0aW9uIGRhdGEgYW5kIGNhY2hlZCB1bnRpbCBwb3NpdGlvbnMgY2hhbmdlLlxuICAgKiBAcmV0dXJucyBUaGUgYm91bmRpbmcgYm94IGNvbnRhaW5pbmcgYWxsIHZlcnRpY2VzXG4gICAqL1xuICBnZXQgQUFCQigpIHtcbiAgICBpZiAodGhpcy5fX2FhYmIuaXNWYW5pbGxhKCkgfHwgdGhpcy5wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiAhPT0gdGhpcy5fX2xhdGVzdFBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uKSB7XG4gICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcblxuICAgICAgY29uc3QgbWluID0gcG9zaXRpb25BY2Nlc3Nvci5taW4gYXMgbnVtYmVyW107XG4gICAgICB0aGlzLl9fYWFiYi5taW5Qb2ludCA9IFByaW1pdGl2ZS5fX3RtcFZlYzNfMC5zZXRDb21wb25lbnRzKG1pblswXSwgbWluWzFdLCBtaW5bMl0pO1xuICAgICAgY29uc3QgbWF4ID0gcG9zaXRpb25BY2Nlc3Nvci5tYXggYXMgbnVtYmVyW107XG4gICAgICB0aGlzLl9fYWFiYi5tYXhQb2ludCA9IFByaW1pdGl2ZS5fX3RtcFZlYzNfMC5zZXRDb21wb25lbnRzKG1heFswXSwgbWF4WzFdLCBtYXhbMl0pO1xuICAgICAgdGhpcy5fX2xhdGVzdFBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uID0gcG9zaXRpb25BY2Nlc3Nvci52ZXJzaW9uO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9fYWFiYjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIG9yIHVwZGF0ZXMgYSB2ZXJ0ZXggYXR0cmlidXRlIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIGF0dHJpYnV0ZSBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTZW1hbnRpYyAtIFRoZSBzZW1hbnRpYyBtZWFuaW5nIG9mIHRoZSBhdHRyaWJ1dGVcbiAgICovXG4gIHByaXZhdGUgX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTogdm9pZCB7XG4gICAgY29uc3QgbWVzaCA9IHRoaXMuX19tZXNoO1xuICAgIGlmIChtZXNoICE9IG51bGwpIHtcbiAgICAgIG1lc2guX2ludmFsaWRhdGVNdWx0aURyYXdTdHJ1Y3R1cmUoKTtcbiAgICB9XG4gIH1cblxuICBzZXRWZXJ0ZXhBdHRyaWJ1dGUoYWNjZXNzb3I6IEFjY2Vzc29yLCB2ZXJ0ZXhTZW1hbnRpYzogVmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nKSB7XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuc2V0KHZlcnRleFNlbWFudGljLCBhY2Nlc3Nvcik7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgaW5kZXggYnVmZmVyIGZyb20gdGhpcyBwcmltaXRpdmUsIGNvbnZlcnRpbmcgaXQgdG8gbm9uLWluZGV4ZWQgcmVuZGVyaW5nLlxuICAgKi9cbiAgcmVtb3ZlSW5kaWNlcygpIHtcbiAgICB0aGlzLl9fb0luZGljZXMgPSBuZXcgTm9uZSgpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gICAgdGhpcy5fX2ludmFsaWRhdGVNdWx0aURyYXdHcm91cCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGluZGV4IGJ1ZmZlciBmb3IgdGhpcyBwcmltaXRpdmUsIGVuYWJsaW5nIGluZGV4ZWQgcmVuZGVyaW5nLlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqL1xuICBzZXRJbmRpY2VzKGFjY2Vzc29yOiBBY2Nlc3Nvcikge1xuICAgIHRoaXMuX19vSW5kaWNlcyA9IG5ldyBTb21lKGFjY2Vzc29yKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGJsZW5kIHNoYXBlIChtb3JwaCkgdGFyZ2V0cyBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEJsZW5kIHNoYXBlcyBhbGxvdyB2ZXJ0ZXggYW5pbWF0aW9uIGJ5IGludGVycG9sYXRpbmcgYmV0d2VlbiB0YXJnZXQgcG9zaXRpb25zLlxuICAgKiBAcGFyYW0gdGFyZ2V0cyAtIEFycmF5IG9mIGF0dHJpYnV0ZSBtYXBzIHJlcHJlc2VudGluZyBtb3JwaCB0YXJnZXRzXG4gICAqL1xuICBzZXRCbGVuZFNoYXBlVGFyZ2V0cyh0YXJnZXRzOiBBcnJheTxBdHRyaWJ1dGVzPikge1xuICAgIFByaW1pdGl2ZS5fX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoLnNldChQcmltaXRpdmUuX19wcmltaXRpdmVDb3VudEhhc01vcnBoLCB0aGlzKTtcbiAgICBQcmltaXRpdmUuX19wcmltaXRpdmVVaWRJZHhIYXNNb3JwaC5zZXQodGhpcy5fX3ByaW1pdGl2ZVVpZCwgUHJpbWl0aXZlLl9fcHJpbWl0aXZlQ291bnRIYXNNb3JwaCsrKTtcblxuICAgIHRoaXMuX190YXJnZXRzID0gdGFyZ2V0cztcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIHN0YXRpYyBnZXRNb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycygpOiBDb3VudFtdIHtcbiAgICBjb25zdCB0YXJnZXROdW1iZXJzOiBDb3VudFtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVIYXNNb3JwaChpKSE7XG4gICAgICB0YXJnZXROdW1iZXJzLnB1c2gocHJpbWl0aXZlLnRhcmdldHMubGVuZ3RoKTtcbiAgICB9XG5cbiAgICBpZiAodGFyZ2V0TnVtYmVycy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiBbMF07XG4gICAgfVxuXG4gICAgcmV0dXJuIHRhcmdldE51bWJlcnM7XG4gIH1cblxuICBzdGF0aWMgZ2V0TW9ycGhVbmlmb3JtRGF0YU9mZnNldHMoKTogT2Zmc2V0W10ge1xuICAgIGNvbnN0IG9mZnNldHM6IE9mZnNldFtdID0gWzBdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlSGFzTW9ycGgoaSkhO1xuICAgICAgb2Zmc2V0cy5wdXNoKG9mZnNldHNbb2Zmc2V0cy5sZW5ndGggLSAxXSArIHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG9mZnNldHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGg7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIGNvcHkgb2YgdGhlIGJsZW5kIHNoYXBlIHRhcmdldHMgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcmV0dXJucyBBIGNvcHkgb2YgdGhlIG1vcnBoIHRhcmdldCBhcnJheVxuICAgKi9cbiAgZ2V0QmxlbmRTaGFwZVRhcmdldHMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX190YXJnZXRzLmNvbmNhdCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGJsZW5kIHNoYXBlIHRhcmdldHMgYXJyYXkuXG4gICAqIEByZXR1cm5zIFRoZSBhcnJheSBvZiBtb3JwaCB0YXJnZXQgYXR0cmlidXRlc1xuICAgKi9cbiAgZ2V0IHRhcmdldHMoKTogQXJyYXk8QXR0cmlidXRlcz4ge1xuICAgIHJldHVybiB0aGlzLl9fdGFyZ2V0cztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBwcmltaXRpdmUgdXNlcyBibGVuZGluZyAodHJhbnNwYXJlbmN5KSBmb3IgcmVuZGVyaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBtYXRlcmlhbCBoYXMgYmxlbmRpbmcgZW5hYmxlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc0JsZW5kKCkge1xuICAgIGlmICh0aGlzLm1hdGVyaWFsID09IG51bGwgfHwgIXRoaXMubWF0ZXJpYWwuaXNCbGVuZCgpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIHByaW1pdGl2ZSBpcyBvcGFxdWUgKG5vdCB0cmFuc3BhcmVudCkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHByaW1pdGl2ZSBpcyBvcGFxdWUsIGZhbHNlIGlmIGl0IHVzZXMgYmxlbmRpbmdcbiAgICovXG4gIGlzT3BhcXVlKCkge1xuICAgIHJldHVybiAhdGhpcy5pc0JsZW5kKCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBHUFUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogVGhpcyBwcmVwYXJlcyB0aGUgcHJpbWl0aXZlIGZvciByZW5kZXJpbmcgYnkgdXBsb2FkaW5nIGRhdGEgdG8gdGhlIEdQVS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXJzIHdlcmUgY3JlYXRlZCwgZmFsc2UgaWYgdGhleSBhbHJlYWR5IGV4aXN0XG4gICAqL1xuICBjcmVhdGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdHcm91cCAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdmVydGV4SGFuZGxlcyAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHRoaXMpO1xuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgR1BVIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyB3aXRoIGN1cnJlbnQgZGF0YS5cbiAgICogVXNlZCB3aGVuIHZlcnRleCBkYXRhIGhhcyBiZWVuIG1vZGlmaWVkIGFuZCBuZWVkcyB0byBiZSByZS11cGxvYWRlZC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXJzIHdlcmUgdXBkYXRlZCwgZmFsc2UgaWYgbm8gYnVmZmVycyBleGlzdFxuICAgKi9cbiAgdXBkYXRlM0RBUElWZXJ0ZXhEYXRhKCkge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgLy8gVGhlIG11bHRpLWRyYXcgZ3JvdXAgb3ducyB0aGUgbWVyZ2VkIGJ1ZmZlcnMgYW5kIGlzIHJlYnVpbHQgYnkgTXVsdGlEcmF3UmVwb3NpdG9yeS5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICBjb25zdCB2ZXJ0ZXhIYW5kbGVzID0gdGhpcy5fX3ZlcnRleEhhbmRsZXMgYXMgVmVydGV4SGFuZGxlcztcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX192ZXJ0ZXhIYW5kbGVzKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIC8vIFRoZSBhdHRyaWJ1dGVzIG9yIHRoZSBpbmRpY2VzIGNhbiBjaGFuZ2UgYWZ0ZXIgdGhlIEdQVSBidWZmZXJzIHdlcmUgY3JlYXRlZCAoZm9yXG4gICAgLy8gZXhhbXBsZSB3aGVuIGZhY2Ugbm9ybWFscyBhcmUgYWRkZWQgdG8gYSBtZXNoIHRoYXQgYW5vdGhlciBjb21wb25lbnQgYWxyZWFkeSBsb2FkZWQpLlxuICAgIC8vIFRoZSBleGlzdGluZyBoYW5kbGVzIHRoZW4gZGVzY3JpYmUgYSBkaWZmZXJlbnQgdmVydGV4IGxheW91dCwgc28gdGhlIGJ1ZmZlcnMgaGF2ZSB0b1xuICAgIC8vIGJlIHJlY3JlYXRlZCBpbnN0ZWFkIG9mIHVwZGF0ZWQgdGhyb3VnaCB0aGUgc3RhbGUgaGFuZGxlIGFycmF5LlxuICAgIGNvbnN0IGF0dHJpYnV0ZUNvdW50Q2hhbmdlZCA9IHZlcnRleEhhbmRsZXMudmJvSGFuZGxlcy5sZW5ndGggIT09IHRoaXMuYXR0cmlidXRlQWNjZXNzb3JzLmxlbmd0aDtcbiAgICBjb25zdCBpbmRpY2VzQ2hhbmdlZCA9IElzLmV4aXN0KHZlcnRleEhhbmRsZXMuaWJvSGFuZGxlKSAhPT0gdGhpcy5oYXNJbmRpY2VzKCk7XG4gICAgaWYgKGF0dHJpYnV0ZUNvdW50Q2hhbmdlZCB8fCBpbmRpY2VzQ2hhbmdlZCkge1xuICAgICAgdGhpcy5kZWxldGUzREFQSVZlcnRleERhdGEoKTtcbiAgICAgIHJldHVybiB0aGlzLmNyZWF0ZTNEQVBJVmVydGV4RGF0YSgpO1xuICAgIH1cblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcih0aGlzLCB2ZXJ0ZXhIYW5kbGVzKTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgdGhlIEdQVSB2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBGcmVlcyBHUFUgbWVtb3J5IHdoZW4gdGhlIHByaW1pdGl2ZSBpcyBubyBsb25nZXIgbmVlZGVkLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGJ1ZmZlcnMgd2VyZSBkZWxldGVkLCBmYWxzZSBpZiBubyBidWZmZXJzIGV4aXN0XG4gICAqL1xuICBkZWxldGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdHcm91cCAhPSBudWxsKSB7XG4gICAgICAvLyBUaGUgZ3JvdXAgb3ducyB0aGUgc2hhcmVkIEdQVSByZXNvdXJjZXMuXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHRoaXMuX192ZXJ0ZXhIYW5kbGVzKTtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IHVuZGVmaW5lZDtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIEdQVSByZXNvdXJjZSBoYW5kbGVzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIHZlcnRleCBoYW5kbGVzIGZvciBHUFUgcmVzb3VyY2VzLCBvciB1bmRlZmluZWQgaWYgbm90IGNyZWF0ZWRcbiAgICovXG4gIGdldCB2ZXJ0ZXhIYW5kbGVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4SGFuZGxlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb252ZXJ0cyB0aGlzIGluZGV4ZWQgcHJpbWl0aXZlIHRvIG5vbi1pbmRleGVkIGdlb21ldHJ5LlxuICAgKiBFeHBhbmRzIHZlcnRleCBkYXRhIGJ5IGR1cGxpY2F0aW5nIHZlcnRpY2VzIGFjY29yZGluZyB0byBpbmRpY2VzLlxuICAgKiBUaGlzIGNhbiBpbmNyZWFzZSBtZW1vcnkgdXNhZ2UgYnV0IHNpbXBsaWZpZXMgc29tZSByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAgICovXG4gIGNvbnZlcnRUb1VuaW5kZXhlZEdlb21ldHJ5KCkge1xuICAgIGNvbnN0IGluZGV4QWNjZXNzb3IgPSB0aGlzLmluZGljZXNBY2Nlc3NvcjtcbiAgICBpZiAoaW5kZXhBY2Nlc3NvciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgaW5kaWNlcyA9IGluZGV4QWNjZXNzb3IuZ2V0VHlwZWRBcnJheSgpO1xuXG4gICAgbGV0IGJ1ZmZlclNpemUgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5hdHRyaWJ1dGVBY2Nlc3NvcnMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGFjY2Vzc29yID0gdGhpcy5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV07XG4gICAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGU7XG4gICAgICBsZXQgY29tcG9zaXRpb25OID0gMDtcbiAgICAgIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWM0LmluZGV4KSB7XG4gICAgICAgIGNvbXBvc2l0aW9uTiA9IDQ7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzMuaW5kZXgpIHtcbiAgICAgICAgY29tcG9zaXRpb25OID0gMztcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSBDb21wb3NpdGlvblR5cGUuVmVjMi5pbmRleCkge1xuICAgICAgICBjb21wb3NpdGlvbk4gPSAyO1xuICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIuaW5kZXgpIHtcbiAgICAgICAgY29tcG9zaXRpb25OID0gMTtcbiAgICAgIH1cbiAgICAgIGJ1ZmZlclNpemUgKz0gaW5kaWNlcy5sZW5ndGggKiBjb21wb3NpdGlvbk4gKiA0IC8qIGJ5dGVzICovO1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChCdWZmZXJVc2UuQ1BVR2VuZXJpYywgYnVmZmVyU2l6ZSwgNCAvKiBieXRlcyAqLyk7XG4gICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogYnVmZmVyU2l6ZSxcbiAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBhY2Nlc3Nvck9sZF0gb2YgdGhpcy5fX2F0dHJpYnV0ZXMpIHtcbiAgICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGFjY2Vzc29yT2xkLmNvbXBvc2l0aW9uVHlwZTtcblxuICAgICAgY29uc3QgYWNjZXNzb3JOZXc6IEFjY2Vzc29yID0gYnVmZmVyVmlld1xuICAgICAgICAudGFrZUFjY2Vzc29yKHtcbiAgICAgICAgICBjb21wb3NpdGlvblR5cGUsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogYWNjZXNzb3JPbGQuY29tcG9uZW50VHlwZSxcbiAgICAgICAgICBjb3VudDogaW5kaWNlcy5sZW5ndGgsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluZGljZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgaWR4ID0gaW5kaWNlc1tpXTtcbiAgICAgICAgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzQuaW5kZXgpIHtcbiAgICAgICAgICBjb25zdCB2ZWM0ID0gYWNjZXNzb3JPbGQuZ2V0VmVjNChpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRWZWM0KGksIHZlYzQueCwgdmVjNC55LCB2ZWM0LnosIHZlYzQudywge30pO1xuICAgICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzMuaW5kZXgpIHtcbiAgICAgICAgICBjb25zdCB2ZWMzID0gYWNjZXNzb3JPbGQuZ2V0VmVjMyhpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRWZWMzKGksIHZlYzMueCwgdmVjMy55LCB2ZWMzLnosIHt9KTtcbiAgICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWMyLmluZGV4KSB7XG4gICAgICAgICAgY29uc3QgdmVjMiA9IGFjY2Vzc29yT2xkLmdldFZlYzIoaWR4LCB7fSk7XG4gICAgICAgICAgYWNjZXNzb3JOZXcuc2V0VmVjMihpLCB2ZWMyLngsIHZlYzIueSwge30pO1xuICAgICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlNjYWxhci5pbmRleCkge1xuICAgICAgICAgIGNvbnN0IHNjYWxhciA9IGFjY2Vzc29yT2xkLmdldFNjYWxhcihpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRTY2FsYXIoaSwgc2NhbGFyLCB7fSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgdGhpcy5zZXRWZXJ0ZXhBdHRyaWJ1dGUoYWNjZXNzb3JOZXcsIHNlbWFudGljKTtcbiAgICB9XG5cbiAgICB0aGlzLnJlbW92ZUluZGljZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBhZ2FpbnN0IHRoaXMgcHJpbWl0aXZlJ3MgZ2VvbWV0cnkuXG4gICAqIFRlc3RzIGludGVyc2VjdGlvbiBiZXR3ZWVuIGEgcmF5IGFuZCB0aGUgdHJpYW5nbGVzIG9mIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gb3JpZ1ZlYzMgLSBUaGUgb3JpZ2luIHBvaW50IG9mIHRoZSByYXlcbiAgICogQHBhcmFtIGRpclZlYzMgLSBUaGUgZGlyZWN0aW9uIHZlY3RvciBvZiB0aGUgcmF5IChzaG91bGQgYmUgbm9ybWFsaXplZClcbiAgICogQHBhcmFtIGlzRnJvbnRGYWNlUGlja2FibGUgLSBXaGV0aGVyIGZyb250LWZhY2luZyB0cmlhbmdsZXMgY2FuIGJlIGhpdFxuICAgKiBAcGFyYW0gaXNCYWNrRmFjZVBpY2thYmxlIC0gV2hldGhlciBiYWNrLWZhY2luZyB0cmlhbmdsZXMgY2FuIGJlIGhpdFxuICAgKiBAcGFyYW0gZG90VGhyZXNob2xkIC0gVGhyZXNob2xkIGZvciBkZXRlcm1pbmluZyBmcm9udC9iYWNrIGZhY2Ugb3JpZW50YXRpb25cbiAgICogQHBhcmFtIGhhc0ZhY2VOb3JtYWwgLSBXaGV0aGVyIHRvIHVzZSBmYWNlIG5vcm1hbHMgZm9yIGN1bGxpbmdcbiAgICogQHJldHVybnMgUmF5IGNhc3RpbmcgcmVzdWx0IHdpdGggaW50ZXJzZWN0aW9uIGRhdGEgb3IgZmFpbHVyZSBpbmRpY2F0aW9uXG4gICAqL1xuICBjYXN0UmF5KFxuICAgIG9yaWdWZWMzOiBJVmVjdG9yMyxcbiAgICBkaXJWZWMzOiBJVmVjdG9yMyxcbiAgICBpc0Zyb250RmFjZVBpY2thYmxlOiBib29sZWFuLFxuICAgIGlzQmFja0ZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBkb3RUaHJlc2hvbGQ6IG51bWJlcixcbiAgICBoYXNGYWNlTm9ybWFsOiBib29sZWFuXG4gICk6IFJheWNhc3RSZXN1bHRFeDEge1xuICAgIGxldCBjdXJyZW50U2hvcnRlc3RUID0gTnVtYmVyLk1BWF9WQUxVRTtcbiAgICBsZXQgaW5jcmVtZW50TnVtID0gMzsgLy8gZ2wuVFJJQU5HTEVTXG4gICAgaWYgKHRoaXMuX19tb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlU3RyaXApIHtcbiAgICAgIC8vIGdsLlRSSUFOR0xFX1NUUklQXG4gICAgICBpbmNyZW1lbnROdW0gPSAxO1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX21vZGUgPT09IFByaW1pdGl2ZU1vZGUuUG9pbnRzKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBsZXQgX2hpdFBvczBJbmRleEJhc2UgPSAwO1xuICAgIGxldCBfaGl0UG9zMUluZGV4QmFzZSA9IDA7XG4gICAgbGV0IF9oaXRQb3MySW5kZXhCYXNlID0gMDtcbiAgICBsZXQgdSA9IDA7XG4gICAgbGV0IHYgPSAwO1xuICAgIGlmICh0aGlzLmhhc0luZGljZXMoKSkge1xuICAgICAgY29uc3QgaW5kaWNlcyA9IHRoaXMuX19vSW5kaWNlcy51bndyYXBGb3JjZSgpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbmRpY2VzLmVsZW1lbnRDb3VudCAtIDI7IGkrKykge1xuICAgICAgICBjb25zdCBqID0gaSAqIGluY3JlbWVudE51bTtcbiAgICAgICAgaWYgKGogKyAyID4gaW5kaWNlcy5lbGVtZW50Q291bnQgLSAxKSB7XG4gICAgICAgICAgLy8gZ2wuVFJJQU5HTEVTXG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgcG9zMEluZGV4QmFzZSA9IGluZGljZXMuZ2V0U2NhbGFyKGosIHt9KTtcbiAgICAgICAgY29uc3QgcG9zMUluZGV4QmFzZSA9IGluZGljZXMuZ2V0U2NhbGFyKGogKyAxLCB7fSk7XG4gICAgICAgIGNvbnN0IHBvczJJbmRleEJhc2UgPSBpbmRpY2VzLmdldFNjYWxhcihqICsgMiwge30pO1xuICAgICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2FzdFJheUlubmVyVG9tYXNNb2xsZXIoXG4gICAgICAgICAgb3JpZ1ZlYzMsXG4gICAgICAgICAgZGlyVmVjMyxcbiAgICAgICAgICBpLFxuICAgICAgICAgIHBvczBJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMUluZGV4QmFzZSxcbiAgICAgICAgICBwb3MySW5kZXhCYXNlLFxuICAgICAgICAgIGlzRnJvbnRGYWNlUGlja2FibGUsXG4gICAgICAgICAgaXNCYWNrRmFjZVBpY2thYmxlLFxuICAgICAgICAgIGRvdFRocmVzaG9sZCxcbiAgICAgICAgICBoYXNGYWNlTm9ybWFsXG4gICAgICAgICk7XG4gICAgICAgIGlmIChJcy5mYWxzZShyZXN1bHQpIHx8IElzLm5vdC5leGlzdChyZXN1bHQuZGF0YSkpIHtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBpZiAocmVzdWx0LmRhdGEudCA8IGN1cnJlbnRTaG9ydGVzdFQpIHtcbiAgICAgICAgICAgIGN1cnJlbnRTaG9ydGVzdFQgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICAgICAgdSA9IHJlc3VsdC5kYXRhLnU7XG4gICAgICAgICAgICB2ID0gcmVzdWx0LmRhdGEudjtcbiAgICAgICAgICAgIF9oaXRQb3MwSW5kZXhCYXNlID0gcG9zMEluZGV4QmFzZTtcbiAgICAgICAgICAgIF9oaXRQb3MxSW5kZXhCYXNlID0gcG9zMUluZGV4QmFzZTtcbiAgICAgICAgICAgIF9oaXRQb3MySW5kZXhCYXNlID0gcG9zMkluZGV4QmFzZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgbGV0IGVsZW1lbnRDb3VudCA9IDA7XG4gICAgICBmb3IgKGNvbnN0IGFjY2Vzc29yIG9mIHRoaXMuX19hdHRyaWJ1dGVzLnZhbHVlcygpKSB7XG4gICAgICAgIGVsZW1lbnRDb3VudCA9IGFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGZvciAobGV0IGkgPSAwOyBpICsgMiA8IGVsZW1lbnRDb3VudDsgaSArPSBpbmNyZW1lbnROdW0pIHtcbiAgICAgICAgY29uc3QgcG9zMEluZGV4QmFzZSA9IGk7XG4gICAgICAgIGNvbnN0IHBvczFJbmRleEJhc2UgPSBpICsgMTtcbiAgICAgICAgY29uc3QgcG9zMkluZGV4QmFzZSA9IGkgKyAyO1xuICAgICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2FzdFJheUlubmVyVG9tYXNNb2xsZXIoXG4gICAgICAgICAgb3JpZ1ZlYzMsXG4gICAgICAgICAgZGlyVmVjMyxcbiAgICAgICAgICBpLFxuICAgICAgICAgIHBvczBJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMUluZGV4QmFzZSxcbiAgICAgICAgICBwb3MySW5kZXhCYXNlLFxuICAgICAgICAgIGlzRnJvbnRGYWNlUGlja2FibGUsXG4gICAgICAgICAgaXNCYWNrRmFjZVBpY2thYmxlLFxuICAgICAgICAgIGRvdFRocmVzaG9sZCxcbiAgICAgICAgICBoYXNGYWNlTm9ybWFsXG4gICAgICAgICk7XG4gICAgICAgIGlmIChyZXN1bHQucmVzdWx0ICYmIElzLmRlZmluZWQocmVzdWx0LmRhdGEpKSB7XG4gICAgICAgICAgY29uc3QgdCA9IHJlc3VsdC5kYXRhLnQ7XG4gICAgICAgICAgaWYgKHQgPCBjdXJyZW50U2hvcnRlc3RUKSB7XG4gICAgICAgICAgICBjdXJyZW50U2hvcnRlc3RUID0gdDtcbiAgICAgICAgICAgIHUgPSByZXN1bHQuZGF0YS51O1xuICAgICAgICAgICAgdiA9IHJlc3VsdC5kYXRhLnY7XG4gICAgICAgICAgICBfaGl0UG9zMEluZGV4QmFzZSA9IHBvczBJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMUluZGV4QmFzZSA9IHBvczFJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMkluZGV4QmFzZSA9IHBvczJJbmRleEJhc2U7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKGN1cnJlbnRTaG9ydGVzdFQgPT09IE51bWJlci5NQVhfVkFMVUUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICB9O1xuICAgIH1cbiAgICBjb25zdCBjdXJyZW50U2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMgPSBWZWN0b3IzLmZyb21Db3B5MyhcbiAgICAgIGRpclZlYzMueCAqIGN1cnJlbnRTaG9ydGVzdFQgKyBvcmlnVmVjMy54LFxuICAgICAgZGlyVmVjMy55ICogY3VycmVudFNob3J0ZXN0VCArIG9yaWdWZWMzLnksXG4gICAgICBkaXJWZWMzLnogKiBjdXJyZW50U2hvcnRlc3RUICsgb3JpZ1ZlYzMuelxuICAgICk7XG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3VsdDogdHJ1ZSxcbiAgICAgIGRhdGE6IHtcbiAgICAgICAgdDogY3VycmVudFNob3J0ZXN0VCxcbiAgICAgICAgdSxcbiAgICAgICAgdixcbiAgICAgICAgcG9zaXRpb246IGN1cnJlbnRTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMyxcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCByYXktdHJpYW5nbGUgaW50ZXJzZWN0aW9uIHRlc3QgdXNpbmcgVG9tYXMgTVx1MDBGNmxsZXIgYWxnb3JpdGhtLlxuICAgKiBAcGFyYW0gb3JpZ1ZlYzMgLSBSYXkgb3JpZ2luXG4gICAqIEBwYXJhbSBkaXJWZWMzIC0gUmF5IGRpcmVjdGlvblxuICAgKiBAcGFyYW0gaSAtIFRyaWFuZ2xlIGluZGV4XG4gICAqIEBwYXJhbSBwb3MwSW5kZXhCYXNlIC0gRmlyc3QgdmVydGV4IGluZGV4XG4gICAqIEBwYXJhbSBwb3MxSW5kZXhCYXNlIC0gU2Vjb25kIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMkluZGV4QmFzZSAtIFRoaXJkIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gaXNGcm9udEZhY2VQaWNrYWJsZSAtIFdoZXRoZXIgZnJvbnQgZmFjZXMgYXJlIHBpY2thYmxlXG4gICAqIEBwYXJhbSBpc0JhY2tGYWNlUGlja2FibGUgLSBXaGV0aGVyIGJhY2sgZmFjZXMgYXJlIHBpY2thYmxlXG4gICAqIEBwYXJhbSBkb3RUaHJlc2hvbGQgLSBOb3JtYWwgZG90IHByb2R1Y3QgdGhyZXNob2xkXG4gICAqIEBwYXJhbSBoYXNGYWNlTm9ybWFsIC0gV2hldGhlciB0byB1c2UgZmFjZSBub3JtYWxzXG4gICAqIEByZXR1cm5zIEludGVyc2VjdGlvbiByZXN1bHQgd2l0aCBiYXJ5Y2VudHJpYyBjb29yZGluYXRlc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2Nhc3RSYXlJbm5lclRvbWFzTW9sbGVyKFxuICAgIG9yaWdWZWMzOiBJVmVjdG9yMyxcbiAgICBkaXJWZWMzOiBJVmVjdG9yMyxcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MxSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MySW5kZXhCYXNlOiBJbmRleCxcbiAgICBpc0Zyb250RmFjZVBpY2thYmxlOiBib29sZWFuLFxuICAgIGlzQmFja0ZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBkb3RUaHJlc2hvbGQ6IG51bWJlcixcbiAgICBoYXNGYWNlTm9ybWFsOiBib29sZWFuXG4gICk6IFJheWNhc3RSZXN1bHQge1xuICAgIGlmIChoYXNGYWNlTm9ybWFsKSB7XG4gICAgICBjb25zdCBub3JtYWxBY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgICBpZiAobm9ybWFsQWNjZXNzb3IpIHtcbiAgICAgICAgY29uc3Qgbm9ybWFsID0gbm9ybWFsQWNjZXNzb3IuZ2V0VmVjMyhpLCB7fSk7XG4gICAgICAgIGlmIChub3JtYWwuZG90KGRpclZlYzMpIDwgZG90VGhyZXNob2xkICYmICFpc0Zyb250RmFjZVBpY2thYmxlKSB7XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgICAgICBpZiAobm9ybWFsLmRvdChkaXJWZWMzKSA+IC1kb3RUaHJlc2hvbGQgJiYgIWlzQmFja0ZhY2VQaWNrYWJsZSkge1xuICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcbiAgICBjb25zdCBwb3MwVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MwSW5kZXhCYXNlLCB7fSk7XG4gICAgY29uc3QgcG9zMVZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMUluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczJWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczJJbmRleEJhc2UsIHt9KTtcblxuICAgIGNvbnN0IGUxID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIGNvbnN0IGUyID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIGNvbnN0IHB2ZWMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gICAgY29uc3QgdHZlYyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgICBjb25zdCBxdmVjID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuXG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcblxuICAgIE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8ocG9zMVZlYzMsIHBvczBWZWMzLCBlMSk7XG4gICAgTXV0YWJsZVZlY3RvcjMuc3VidHJhY3RUbyhwb3MyVmVjMywgcG9zMFZlYzMsIGUyKTtcblxuICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8oZGlyVmVjMywgZTIsIHB2ZWMpO1xuICAgIGNvbnN0IGRldCA9IFZlY3RvcjMuZG90KGUxLCBwdmVjKTtcblxuICAgIGlmIChkZXQgPiAwLjAwMDEpIHtcbiAgICAgIE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8ob3JpZ1ZlYzMsIHBvczBWZWMzLCB0dmVjKTtcbiAgICAgIHUgPSBWZWN0b3IzLmRvdCh0dmVjLCBwdmVjKTtcbiAgICAgIGlmICh1IDwgMC4wIHx8IHUgPiBkZXQpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICB9O1xuICAgICAgfVxuICAgICAgTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyh0dmVjLCBlMSwgcXZlYyk7XG4gICAgICB2ID0gVmVjdG9yMy5kb3QoZGlyVmVjMywgcXZlYyk7XG4gICAgICBpZiAodiA8IDAuMCB8fCB1ICsgdiA+IGRldCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChkZXQgPCAtMC4wMDAxKSB7XG4gICAgICBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKG9yaWdWZWMzLCBwb3MwVmVjMywgdHZlYyk7XG4gICAgICB1ID0gVmVjdG9yMy5kb3QodHZlYywgcHZlYyk7XG4gICAgICBpZiAodSA+IDAuMCB8fCB1IDwgZGV0KSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8odHZlYywgZTEsIHF2ZWMpO1xuICAgICAgdiA9IFZlY3RvcjMuZG90KGRpclZlYzMsIHF2ZWMpO1xuICAgICAgaWYgKHYgPiAwLjAgfHwgdSArIHYgPCBkZXQpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICB9O1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBpbnZfZGV0ID0gMS4wIC8gZGV0O1xuXG4gICAgbGV0IHQgPSBWZWN0b3IzLmRvdChlMiwgcXZlYyk7XG4gICAgdCAqPSBpbnZfZGV0O1xuICAgIHUgKj0gaW52X2RldDtcbiAgICB2ICo9IGludl9kZXQ7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiB0cnVlLFxuICAgICAgZGF0YToge1xuICAgICAgICB0LFxuICAgICAgICB1LFxuICAgICAgICB2LFxuICAgICAgfSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgdGhlIG5vcm1hbCB2ZWN0b3IgZnJvbSBVViBjb29yZGluYXRlc1xuICAgKiBAcGFyYW0gcG9zMEluZGV4QmFzZSBJbmRleCBvZiBmaXJzdCBwb3NpdGlvblxuICAgKiBAcGFyYW0gcG9zMUluZGV4QmFzZSBJbmRleCBvZiBzZWNvbmQgcG9zaXRpb25cbiAgICogQHBhcmFtIHBvczJJbmRleEJhc2UgSW5kZXggb2YgdGhpcmQgcG9zaXRpb25cbiAgICogQHBhcmFtIHUgVSBjb29yZGluYXRlXG4gICAqIEBwYXJhbSB2IFYgY29vcmRpbmF0ZVxuICAgKiBAcmV0dXJucyBUaGUgY2FsY3VsYXRlZCBub3JtYWwgdmVjdG9yXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY05vcm1hbEZyb21VVihcbiAgICBwb3MwSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MxSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MySW5kZXhCYXNlOiBJbmRleCxcbiAgICB1OiBudW1iZXIsXG4gICAgdjogbnVtYmVyXG4gICk6IElWZWN0b3IzIHtcbiAgICBjb25zdCBmRGF0ID0gMS4wIC0gdSAtIHY7XG5cbiAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcbiAgICBjb25zdCBwb3MwVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MwSW5kZXhCYXNlLCB7fSk7XG4gICAgY29uc3QgcG9zMVZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMUluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczJWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczJJbmRleEJhc2UsIHt9KTtcblxuICAgIGNvbnN0IHBvczAgPSBWZWN0b3IzLm11bHRpcGx5KHBvczBWZWMzLCBmRGF0KTtcbiAgICBjb25zdCBwb3MxID0gVmVjdG9yMy5tdWx0aXBseShwb3MxVmVjMywgdSk7XG4gICAgY29uc3QgcG9zMiA9IFZlY3RvcjMubXVsdGlwbHkocG9zMlZlYzMsIHYpO1xuICAgIGNvbnN0IGludGVyc2VjdGVkUG9zVmVjMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKS5hZGQocG9zMCkuYWRkKHBvczEpLmFkZChwb3MyKTtcbiAgICByZXR1cm4gaW50ZXJzZWN0ZWRQb3NWZWMzO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEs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LCAiX19tYXRlcmlhbFZhcmlhbnRzIiwgIl9fY3VycmVudFZhcmlhbnROYW1lIiwgIl9fYXR0cmlidXRlcyIsICJfX29JbmRpY2VzIiwgIl9fcHJpbWl0aXZlVWlkIiwgIl9fYWFiYiIsICJfX3RhcmdldHMiLCAiX19tdWx0aURyYXdFbnRyeUluZGV4IiwgIl9fbGF0ZXN0UG9zaXRpb25BY2Nlc3NvclZlcnNpb24iLCAiX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiIsICJfX2ZpbmdlclByaW50IiwgIl9fZW5naW5lIiwgIl9fZGVmYXVsdE1hdGVyaWFsIiwgIl9fbWF0ZXJpYWwiLCAiX19tdWx0aURyYXdHcm91cCIsICJfX3ZlcnRleEhhbmRsZXMiLCAiX19wcmltaXRpdmVVaWRJZHhIYXNNb3JwaCIsICJfX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoIiwgIl9fdmFyaWFudFVwZGF0ZUNvdW50IiwgIl9fc2V0UHJpbWl0aXZlVHlwZVNvcnRLZXkiLCAiX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAiLCAiX19tZXNoIiwgIl9fcHJpbWl0aXZlcyIsICJfX3ByaW1pdGl2ZUNvdW50IiwgIl9fdG1wVmVjM18wIiwgIl9fcHJpbWl0aXZlQ291bnRIYXNNb3JwaCIsICJfX2Nhc3RSYXlJbm5lclRvbWFzTW9sbGVyIiwgIl9fY2FsY05vcm1hbEZyb21VViJdCn0K
