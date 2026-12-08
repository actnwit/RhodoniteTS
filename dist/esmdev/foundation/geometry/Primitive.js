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
    this.Ol = PrimitiveMode.Unknown;
    this.Rl = /* @__PURE__ */ new Map();
    this.dm = "";
    this.Kl = /* @__PURE__ */ new Map();
    this.Ml = new None();
    this.Sl = -1;
    // start ID from zero
    this.Ul = new AABB();
    this.Wl = [];
    this.Vl = -1;
    this._sortkey = 0;
    this._viewDepth = 0;
    this.am = 0;
    this.bm = 0;
    this.ae = "";
    this.c = engine;
    if (_Primitive.Tl == null) {
      _Primitive.Tl = createClassicUberMaterial(this.c, {
        isSkinning: true,
        isLighting: true
      });
    }
    this.Pl = _Primitive.Tl;
    this._prevMaterial = new WeakRef(_Primitive.Tl);
  }
  /**
   * Calculates a unique fingerprint string for the primitive based on its properties.
   * The fingerprint includes mode, indices, targets, and attributes configuration.
   * This is used for efficient primitive comparison and caching.
   */
  calcFingerPrint() {
    let str = "";
    str += this.Ol.index;
    if (this.Ml.has()) {
      str += this.getRenderIndexBitSize();
    }
    str += this.targets.length;
    str += _Primitive.getPrimitiveIdxHasMorph(this.Sl);
    for (const [semantic, accessor] of this.Kl) {
      str += semantic;
      str += accessor.componentType.webgpu + accessor.compositionType.webgpu;
      str += accessor.actualByteStride;
    }
    this.ae = str;
  }
  /**
   * Gets the cached fingerprint string of the primitive.
   * @returns The fingerprint string used for primitive identification
   */
  _getFingerPrint() {
    return this.ae;
  }
  /**
   * Gets the index bit size used for rendering. Primitives merged into a multi-draw
   * group use the shared uint32 index buffer regardless of their source accessor type.
   */
  getRenderIndexBitSize() {
    if (!this.Ml.has()) {
      return "uint16";
    }
    if (this.Nl != null) {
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
    return this.Nl;
  }
  /** The entry of this primitive inside its multi-draw group. */
  get _multiDrawEntry() {
    if (this.Nl == null || this.Vl < 0) {
      return void 0;
    }
    return this.Nl.entries[this.Vl];
  }
  /**
   * Associates this primitive with a multi-draw group entry and shares the group's
   * GPU handles. The caller is responsible for the group's GPU resources.
   * @internal
   */
  _setMultiDrawGroup(group, entryIndex) {
    this.Nl = group;
    this.Vl = entryIndex;
    this.Ll = group.vertexHandles;
    this.calcFingerPrint();
  }
  /**
   * Detaches this primitive from its multi-draw group.
   * @internal
   */
  _clearMultiDrawGroup() {
    this.Nl = void 0;
    this.Vl = -1;
    this.Ll = void 0;
    this.calcFingerPrint();
  }
  /**
   * Gets the index of a primitive with morph targets by its UID.
   * @param primitiveUid - The unique identifier of the primitive
   * @returns The index if the primitive has morph targets, otherwise undefined
   */
  static getPrimitiveIdxHasMorph(primitiveUid) {
    return this._l.get(primitiveUid);
  }
  /**
   * Gets a primitive with morph targets by its index.
   * @param primitiveIdx - The index of the primitive in the morph targets collection
   * @returns The primitive if found and still exists, otherwise undefined
   */
  static getPrimitiveHasMorph(primitiveIdx) {
    return this.$l.get(primitiveIdx);
  }
  /**
   * Determines the bit size required for indices based on the index accessor type.
   * @returns 'uint16' for unsigned short/byte indices, 'uint32' for unsigned int indices
   * @throws Error if no index accessor exists or the component type is unsupported
   */
  getIndexBitSize() {
    const indexAccessor = this.Ml.unwrapOrUndefined();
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
    return this.Ll;
  }
  /**
   * Gets the current count of material variant updates across all primitives.
   * This counter is incremented whenever material variants are modified.
   * @returns The number of material variant updates since application start
   */
  static get variantUpdateCount() {
    return this.Yl;
  }
  /**
   * Registers a material variant for this primitive with a specific name.
   * Material variants allow switching between different materials at runtime.
   * @param variantName - The unique name for this material variant
   * @param material - The material to associate with the variant name
   */
  setMaterialVariant(variantName, material) {
    this.Rl.set(variantName, material);
    _Primitive.Yl++;
  }
  /**
   * Applies a previously registered material variant by its name.
   * Changes the current material to the variant if it exists.
   * @param variantName - The name of the variant to apply
   */
  applyMaterialVariant(variantName) {
    const variant = this.Rl.get(variantName);
    if (variant) {
      this.material = variant;
      this.dm = variantName;
      _Primitive.Yl++;
    }
  }
  /**
   * Gets the name of the currently applied material variant.
   * @returns The name of the active variant, or an empty string if no variant is active
   */
  getCurrentVariantName() {
    for (const [name, material] of this.Rl) {
      if (material === this.Pl) {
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
    return Array.from(this.Rl.keys());
  }
  /**
   * Gets the material associated with a specific variant name.
   * @param variantName - The name of the variant to look up
   * @returns The material for the variant, or undefined if the variant doesn't exist
   */
  getVariantMaterial(variantName) {
    return this.Rl.get(variantName);
  }
  /**
   * Sets the material for this primitive and updates rendering sort keys.
   * The sort key is updated based on material properties for efficient rendering order.
   * @param mat - The material to assign to this primitive
   */
  set material(mat) {
    this.Pl = mat;
    this.setSortKey(PrimitiveSortKey_BitOffset_Material, PrimitiveSortKey_BitLength_Material, mat.materialUID);
    let translucencyType = 0;
    if (mat.isTranslucentOpaque()) {
      translucencyType = 1;
    } else if (mat.isBlend()) {
      if (mat.zWriteWhenBlend) {
        translucencyType = 2;
      } else {
        translucencyType = 3;
      }
    }
    this.setSortKey(
      PrimitiveSortKey_BitOffset_TranslucencyType,
      PrimitiveSortKey_BitLength_TranslucencyType,
      translucencyType
    );
    mat._addBelongPrimitive(this);
    this.Ql();
  }
  /**
   * Gets the current material assigned to this primitive.
   * @returns The material currently in use
   */
  get material() {
    return this.Pl;
  }
  /**
   * Updates the sort key by setting a specific bit range with a value.
   * Sort keys are used to optimize rendering order for transparency and material batching.
   * @param offset - The bit offset position where to start writing
   * @param length - The number of bits to write
   * @param value - The value to encode in the specified bit range
   */
  setSortKey(offset, length, value) {
    const offsetValue = value << offset;
    this._sortkey |= offsetValue;
    let mask = (1 << length) - 1;
    this._sortkey &= ~(mask << offset);
    this._sortkey |= (value & mask) << offset;
  }
  /**
   * Sets the render queue value of this primitive.
   * Higher values draw later within the same translucency bucket.
   * The queue is encoded into the viewport-layer bits of the sort key.
   * @param queue - Value between 0 and 2^3-1 representing relative draw order
   */
  setRenderQueue(queue) {
    const maxQueue = (1 << PrimitiveSortKey_BitLength_RenderQueue) - 1;
    const clamped = Math.max(0, Math.min(maxQueue, queue | 0));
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
    this._prevMaterial = new WeakRef(this.Pl);
  }
  /**
   * Restores the previously backed-up material if it still exists.
   * Used internally for reverting material changes.
   * @internal
   */
  _restoreMaterial() {
    const material = this._prevMaterial.deref();
    if (material != null) {
      this.Pl = material;
    }
  }
  /**
   * Retrieves a primitive instance by its unique identifier.
   * @param primitiveUid - The unique identifier of the primitive to find
   * @returns The primitive if found and still exists, otherwise undefined
   */
  static getPrimitive(primitiveUid) {
    var _a;
    return (_a = this.Rk[primitiveUid]) == null ? void 0 : _a.deref();
  }
  /**
   * Iterates over all live primitives created in this application.
   * @param callback - Called for each live primitive
   */
  static forEachPrimitive(callback) {
    var _a;
    for (let i = 0; i < this.Rk.length; i++) {
      const primitive = (_a = this.Rk[i]) == null ? void 0 : _a.deref();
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
    return this.Zl;
  }
  /**
   * Notifies the primitive that its position accessor has been updated.
   * This triggers recalculation of bounding boxes and mesh updates.
   * @param accessorVersion - The new version number of the updated accessor
   */
  onAccessorUpdated(accessorVersion) {
    this.bm = accessorVersion;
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
      this.Ml = new Some(indicesAccessor);
    } else {
      this.Ml = new None();
    }
    this.Kl = attributes;
    const positionAccessor = this.Kl.get(VertexAttribute.Position.XYZ);
    positionAccessor._primitive = new WeakRef(this);
    if (material != null) {
      this.material = material;
    } else {
      this.material = createClassicUberMaterial(this.c, {
        isSkinning: true,
        isLighting: true
      });
    }
    this.Ol = mode;
    this.setSortKey(PrimitiveSortKey_BitOffset_PrimitiveType, PrimitiveSortKey_BitLength_PrimitiveType, mode.index);
    this.Sl = _Primitive.Zl++;
    _Primitive.Rk[this.Sl] = new WeakRef(this);
    this.calcFingerPrint();
    this.Ql();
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
    return this.Ml.unwrapOrUndefined();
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
    for (const accessor of this.Kl.values()) {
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
      switch (this.Ol) {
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
    for (const accessor of this.Kl.values()) {
      switch (this.Ol) {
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
    return this.Ml.has();
  }
  /**
   * Gets all vertex attribute accessors for this primitive.
   * @returns An array of all attribute accessors
   */
  get attributeAccessors() {
    const accessors = [];
    this.Kl.forEach((accessor) => {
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
    return this.Kl.get(semantic);
  }
  /**
   * Gets all vertex attribute semantic identifiers.
   * @returns An array of all attribute semantic strings
   */
  get attributeSemantics() {
    const semantics = [];
    this.Kl.forEach((_accessor, semantic) => {
      semantics.push(semantic);
    });
    return semantics;
  }
  /**
   * Gets an iterator for all attribute entries (semantic, accessor pairs).
   * @returns An iterator over attribute map entries
   */
  get attributeEntries() {
    return this.Kl.entries();
  }
  /**
   * Gets the composition types of all vertex attributes.
   * @returns An array of composition types (Vec2, Vec3, Vec4, Scalar, etc.)
   */
  get attributeCompositionTypes() {
    const types = [];
    this.Kl.forEach((accessor) => {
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
    this.Kl.forEach((accessor) => {
      types.push(accessor.componentType);
    });
    return types;
  }
  /**
   * Gets the primitive rendering mode.
   * @returns The primitive mode enum (Triangles, TriangleStrip, etc.)
   */
  get primitiveMode() {
    return this.Ol;
  }
  /**
   * Gets the unique identifier for this primitive.
   * @returns The primitive's UID
   */
  get primitiveUid() {
    return this.Sl;
  }
  /**
   * Gets the version number of the position accessor.
   * Used to track when position data has been updated.
   * @returns The current position accessor version
   */
  get positionAccessorVersion() {
    return this.bm;
  }
  /**
   * Gets the axis-aligned bounding box for this primitive.
   * The AABB is calculated from position data and cached until positions change.
   * @returns The bounding box containing all vertices
   */
  get AABB() {
    if (this.Ul.isVanilla() || this.positionAccessorVersion !== this.am) {
      const positionAccessor = this.Kl.get(VertexAttribute.Position.XYZ);
      const min = positionAccessor.min;
      this.Ul.minPoint = _Primitive.ta.setComponents(min[0], min[1], min[2]);
      const max = positionAccessor.max;
      this.Ul.maxPoint = _Primitive.ta.setComponents(max[0], max[1], max[2]);
      this.am = positionAccessor.version;
    }
    return this.Ul;
  }
  /**
   * Sets or updates a vertex attribute for this primitive.
   * @param accessor - The accessor containing the attribute data
   * @param vertexSemantic - The semantic meaning of the attribute
   */
  Ql() {
    const mesh = this.Sd;
    if (mesh != null) {
      mesh._invalidateMultiDrawStructure();
    }
  }
  setVertexAttribute(accessor, vertexSemantic) {
    this.Kl.set(vertexSemantic, accessor);
    this.calcFingerPrint();
    this.Ql();
  }
  /**
   * Removes the index buffer from this primitive, converting it to non-indexed rendering.
   */
  removeIndices() {
    this.Ml = new None();
    this.calcFingerPrint();
    this.Ql();
  }
  /**
   * Sets the index buffer for this primitive, enabling indexed rendering.
   * @param accessor - The accessor containing index data
   */
  setIndices(accessor) {
    this.Ml = new Some(accessor);
    this.calcFingerPrint();
    this.Ql();
  }
  /**
   * Sets blend shape (morph) targets for this primitive.
   * Blend shapes allow vertex animation by interpolating between target positions.
   * @param targets - Array of attribute maps representing morph targets
   */
  setBlendShapeTargets(targets) {
    _Primitive.$l.set(_Primitive.Xl, this);
    _Primitive._l.set(this.Sl, _Primitive.Xl++);
    this.Wl = targets;
    this.calcFingerPrint();
    this.Ql();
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
    return this.Xl;
  }
  /**
   * Gets a copy of the blend shape targets for this primitive.
   * @returns A copy of the morph target array
   */
  getBlendShapeTargets() {
    return this.Wl.concat();
  }
  /**
   * Gets the blend shape targets array.
   * @returns The array of morph target attributes
   */
  get targets() {
    return this.Wl;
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
    if (this.Nl != null) {
      return false;
    }
    if (this.Ll != null) {
      return false;
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    this.Ll = cgApiResourceRepository.createVertexBufferAndIndexBuffer(this);
    return true;
  }
  /**
   * Updates the GPU vertex and index buffers with current data.
   * Used when vertex data has been modified and needs to be re-uploaded.
   * @returns True if buffers were updated, false if no buffers exist
   */
  update3DAPIVertexData() {
    if (this.Nl != null) {
      return true;
    }
    const vertexHandles = this.Ll;
    if (Is.not.exist(this.Ll)) {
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
    if (this.Nl != null) {
      return false;
    }
    if (this.Ll == null) {
      return false;
    }
    const cgApiResourceRepository = this.c.cgApiResourceRepository;
    cgApiResourceRepository.deleteVertexDataResources(this.Ll);
    this.Ll = void 0;
    return true;
  }
  /**
   * Gets the GPU resource handles for this primitive.
   * @returns The vertex handles for GPU resources, or undefined if not created
   */
  get vertexHandles() {
    return this.Ll;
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
    for (const [semantic, accessorOld] of this.Kl) {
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
    if (this.Ol === PrimitiveMode.TriangleStrip) {
      incrementNum = 1;
    } else if (this.Ol === PrimitiveMode.Points) {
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
      const indices = this.Ml.unwrapForce();
      for (let i = 0; i < indices.elementCount - 2; i++) {
        const j = i * incrementNum;
        if (j + 2 > indices.elementCount - 1) {
          break;
        }
        const pos0IndexBase = indices.getScalar(j, {});
        const pos1IndexBase = indices.getScalar(j + 1, {});
        const pos2IndexBase = indices.getScalar(j + 2, {});
        const result = this.cm(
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
      for (const accessor of this.Kl.values()) {
        elementCount = accessor.elementCount;
        break;
      }
      for (let i = 0; i + 2 < elementCount; i += incrementNum) {
        const pos0IndexBase = i;
        const pos1IndexBase = i + 1;
        const pos2IndexBase = i + 2;
        const result = this.cm(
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
  cm(origVec3, dirVec3, i, pos0IndexBase, pos1IndexBase, pos2IndexBase, isFrontFacePickable, isBackFacePickable, dotThreshold, hasFaceNormal) {
    if (hasFaceNormal) {
      const normalAccessor = this.Kl.get(VertexAttribute.Normal.XYZ);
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
    const positionAccessor = this.Kl.get(VertexAttribute.Position.XYZ);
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
  em(pos0IndexBase, pos1IndexBase, pos2IndexBase, u, v) {
    const fDat = 1 - u - v;
    const positionAccessor = this.Kl.get(VertexAttribute.Position.XYZ);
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
_Primitive.Zl = 0;
_Primitive.Rk = [];
_Primitive._l = /* @__PURE__ */ new Map();
_Primitive.$l = /* @__PURE__ */ new Map();
_Primitive.Xl = 0;
_Primitive.ta = MutableVector3.zero();
_Primitive.Yl = 0;
var Primitive = _Primitive;
export {
  Primitive
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgT2Zmc2V0LCBQcmltaXRpdmVVSUQsIFR5cGVkQXJyYXkgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE11bHRpRHJhd0VudHJ5LCBNdWx0aURyYXdHcm91cCB9IGZyb20gJy4uLy4uL3dlYmdsL2RyYXcvTXVsdGlEcmF3JztcbmltcG9ydCB7IFJuT2JqZWN0IH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlLCB0eXBlIENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlLCB0eXBlIFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZyB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgQUFCQiB9IGZyb20gJy4uL21hdGgvQUFCQic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBOb25lLCB0eXBlIE9wdGlvbiwgU29tZSB9IGZyb20gJy4uL21pc2MvT3B0aW9uJztcbmltcG9ydCB7IFJuRXhjZXB0aW9uIH0gZnJvbSAnLi4vbWlzYy9SbkV4Y2VwdGlvbic7XG5pbXBvcnQgdHlwZSB7IFZlcnRleEhhbmRsZXMgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi9NZXNoJztcbmltcG9ydCB7XG4gIHR5cGUgSU1lc2gsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRMZW5ndGhfTWF0ZXJpYWwsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1ByaW1pdGl2ZVR5cGUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9UcmFuc2x1Y2VuY3lUeXBlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdE9mZnNldF9NYXRlcmlhbCxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUHJpbWl0aXZlVHlwZSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUmVuZGVyUXVldWUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1RyYW5zbHVjZW5jeVR5cGUsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleUxlbmd0aCxcbiAgdHlwZSBQcmltaXRpdmVTb3J0S2V5T2Zmc2V0LFxuICB0eXBlIFJheWNhc3RSZXN1bHQsXG4gIHR5cGUgUmF5Y2FzdFJlc3VsdEV4MSxcbn0gZnJvbSAnLi90eXBlcy9HZW9tZXRyeVR5cGVzJztcblxuZXhwb3J0IHR5cGUgQXR0cmlidXRlcyA9IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPjtcblxuZXhwb3J0IGludGVyZmFjZSBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIC8qKiBhdHRhY2ggYSByaG9kb25pdGUgbWF0ZXJpYWwgdG8gdGhpcyBwbGFuZSh0aGUgZGVmYXVsdCBtYXRlcmlhbCBpcyB0aGUgY2xhc3NpY1ViZXJNYXRlcmlhbCAqL1xuICBtYXRlcmlhbD86IE1hdGVyaWFsO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFByaW1pdGl2ZURlc2NyaXB0b3IgZXh0ZW5kcyBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIGF0dHJpYnV0ZXM6IFR5cGVkQXJyYXlbXTtcbiAgYXR0cmlidXRlU2VtYW50aWNzOiBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmdbXTtcbiAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZUVudW07XG4gIGluZGljZXM/OiBUeXBlZEFycmF5O1xufVxuXG4vKipcbiAqIFJlcHJlc2VudHMgYSBnZW9tZXRyaWMgcHJpbWl0aXZlIHdpdGggdmVydGV4IGF0dHJpYnV0ZXMsIG1hdGVyaWFscywgYW5kIHJlbmRlcmluZyBkYXRhLlxuICogQSBwcmltaXRpdmUgaXMgdGhlIGJhc2ljIGJ1aWxkaW5nIGJsb2NrIGZvciByZW5kZXJpbmcgM0QgZ2VvbWV0cnkuXG4gKi9cbmV4cG9ydCBjbGFzcyBQcmltaXRpdmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX21vZGU6IFByaW1pdGl2ZU1vZGVFbnVtID0gUHJpbWl0aXZlTW9kZS5Vbmtub3duO1xuICBwcml2YXRlIHN0YXRpYyBfX2RlZmF1bHRNYXRlcmlhbD86IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxWYXJpYW50czogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fY3VycmVudFZhcmlhbnROYW1lID0gJyc7XG4gIHB1YmxpYyBfcHJldk1hdGVyaWFsOiBXZWFrUmVmPE1hdGVyaWFsPjtcbiAgcHJpdmF0ZSBfX2F0dHJpYnV0ZXM6IEF0dHJpYnV0ZXMgPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19vSW5kaWNlczogT3B0aW9uPEFjY2Vzc29yPiA9IG5ldyBOb25lKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlQ291bnQ6IENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEID0gLTE7IC8vIHN0YXJ0IElEIGZyb20gemVyb1xuICBwcml2YXRlIF9fYWFiYiA9IG5ldyBBQUJCKCk7XG4gIHByaXZhdGUgX190YXJnZXRzOiBBcnJheTxBdHRyaWJ1dGVzPiA9IFtdO1xuICBwcml2YXRlIF9fdmVydGV4SGFuZGxlcz86IFZlcnRleEhhbmRsZXM7XG4gIHByaXZhdGUgX19tZXNoPzogTWVzaDtcbiAgcHJpdmF0ZSBfX211bHRpRHJhd0dyb3VwPzogTXVsdGlEcmF3R3JvdXA7XG4gIHByaXZhdGUgX19tdWx0aURyYXdFbnRyeUluZGV4ID0gLTE7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlczogV2Vha1JlZjxQcmltaXRpdmU+W10gPSBbXTtcbiAgcHVibGljIF9zb3J0a2V5OiBQcmltaXRpdmVTb3J0S2V5ID0gMDtcbiAgcHVibGljIF92aWV3RGVwdGggPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGg6IE1hcDxQcmltaXRpdmVVSUQsIEluZGV4PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19pZHhQcmltaXRpdmVVaWRIYXNNb3JwaDogTWFwPEluZGV4LCBQcmltaXRpdmU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGggPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICBwcml2YXRlIF9fbGF0ZXN0UG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3ZhcmlhbnRVcGRhdGVDb3VudCA9IDA7XG5cbiAgcHJpdmF0ZSBfX2ZpbmdlclByaW50ID0gJyc7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgUHJpbWl0aXZlIGluc3RhbmNlLlxuICAgKiBJbml0aWFsaXplcyB0aGUgcHJpbWl0aXZlIHdpdGggYSBkZWZhdWx0IG1hdGVyaWFsIGlmIG5vbmUgZXhpc3RzLlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgaWYgKFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICBQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgaXNTa2lubmluZzogdHJ1ZSxcbiAgICAgICAgaXNMaWdodGluZzogdHJ1ZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuX19tYXRlcmlhbCA9IFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbDtcbiAgICB0aGlzLl9wcmV2TWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgYSB1bmlxdWUgZmluZ2VycHJpbnQgc3RyaW5nIGZvciB0aGUgcHJpbWl0aXZlIGJhc2VkIG9uIGl0cyBwcm9wZXJ0aWVzLlxuICAgKiBUaGUgZmluZ2VycHJpbnQgaW5jbHVkZXMgbW9kZSwgaW5kaWNlcywgdGFyZ2V0cywgYW5kIGF0dHJpYnV0ZXMgY29uZmlndXJhdGlvbi5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBlZmZpY2llbnQgcHJpbWl0aXZlIGNvbXBhcmlzb24gYW5kIGNhY2hpbmcuXG4gICAqL1xuICBjYWxjRmluZ2VyUHJpbnQoKSB7XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIHN0ciArPSB0aGlzLl9fbW9kZS5pbmRleDtcbiAgICBpZiAodGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICBzdHIgKz0gdGhpcy5nZXRSZW5kZXJJbmRleEJpdFNpemUoKTtcbiAgICB9XG4gICAgc3RyICs9IHRoaXMudGFyZ2V0cy5sZW5ndGg7XG4gICAgc3RyICs9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaCh0aGlzLl9fcHJpbWl0aXZlVWlkKTtcbiAgICBmb3IgKGNvbnN0IFtzZW1hbnRpYywgYWNjZXNzb3JdIG9mIHRoaXMuX19hdHRyaWJ1dGVzKSB7XG4gICAgICBzdHIgKz0gc2VtYW50aWM7XG4gICAgICBzdHIgKz0gYWNjZXNzb3IuY29tcG9uZW50VHlwZS53ZWJncHUgKyBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUud2ViZ3B1O1xuICAgICAgc3RyICs9IGFjY2Vzc29yLmFjdHVhbEJ5dGVTdHJpZGU7XG4gICAgfVxuXG4gICAgdGhpcy5fX2ZpbmdlclByaW50ID0gc3RyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhY2hlZCBmaW5nZXJwcmludCBzdHJpbmcgb2YgdGhlIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIGZpbmdlcnByaW50IHN0cmluZyB1c2VkIGZvciBwcmltaXRpdmUgaWRlbnRpZmljYXRpb25cbiAgICovXG4gIF9nZXRGaW5nZXJQcmludCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbmdlclByaW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluZGV4IGJpdCBzaXplIHVzZWQgZm9yIHJlbmRlcmluZy4gUHJpbWl0aXZlcyBtZXJnZWQgaW50byBhIG11bHRpLWRyYXdcbiAgICogZ3JvdXAgdXNlIHRoZSBzaGFyZWQgdWludDMyIGluZGV4IGJ1ZmZlciByZWdhcmRsZXNzIG9mIHRoZWlyIHNvdXJjZSBhY2Nlc3NvciB0eXBlLlxuICAgKi9cbiAgZ2V0UmVuZGVySW5kZXhCaXRTaXplKCk6ICd1aW50MTYnIHwgJ3VpbnQzMicge1xuICAgIGlmICghdGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuICd1aW50MzInO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5nZXRJbmRleEJpdFNpemUoKTtcbiAgfVxuXG4gIC8qKiBUaGUgZW5naW5lIHRoYXQgb3ducyB0aGlzIHByaW1pdGl2ZSAodXNlZCB0byBzY29wZSBlbmdpbmUtd2lkZSBzY2FucykuICovXG4gIGdldCBfZW5naW5lKCk6IEVuZ2luZSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmU7XG4gIH1cblxuICAvKiogVGhlIG11bHRpLWRyYXcgZ3JvdXAgdGhpcyBwcmltaXRpdmUgYmVsb25ncyB0bywgaWYgYW55LiAqL1xuICBnZXQgX211bHRpRHJhd0dyb3VwKCk6IE11bHRpRHJhd0dyb3VwIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd0dyb3VwO1xuICB9XG5cbiAgLyoqIFRoZSBlbnRyeSBvZiB0aGlzIHByaW1pdGl2ZSBpbnNpZGUgaXRzIG11bHRpLWRyYXcgZ3JvdXAuICovXG4gIGdldCBfbXVsdGlEcmF3RW50cnkoKTogTXVsdGlEcmF3RW50cnkgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCB8fCB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fbXVsdGlEcmF3R3JvdXAuZW50cmllc1t0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleF07XG4gIH1cblxuICAvKipcbiAgICogQXNzb2NpYXRlcyB0aGlzIHByaW1pdGl2ZSB3aXRoIGEgbXVsdGktZHJhdyBncm91cCBlbnRyeSBhbmQgc2hhcmVzIHRoZSBncm91cCdzXG4gICAqIEdQVSBoYW5kbGVzLiBUaGUgY2FsbGVyIGlzIHJlc3BvbnNpYmxlIGZvciB0aGUgZ3JvdXAncyBHUFUgcmVzb3VyY2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9zZXRNdWx0aURyYXdHcm91cChncm91cDogTXVsdGlEcmF3R3JvdXAsIGVudHJ5SW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IGdyb3VwO1xuICAgIHRoaXMuX19tdWx0aURyYXdFbnRyeUluZGV4ID0gZW50cnlJbmRleDtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IGdyb3VwLnZlcnRleEhhbmRsZXM7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRhY2hlcyB0aGlzIHByaW1pdGl2ZSBmcm9tIGl0cyBtdWx0aS1kcmF3IGdyb3VwLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jbGVhck11bHRpRHJhd0dyb3VwKCk6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA9IC0xO1xuICAgIHRoaXMuX192ZXJ0ZXhIYW5kbGVzID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgYSBwcmltaXRpdmUgd2l0aCBtb3JwaCB0YXJnZXRzIGJ5IGl0cyBVSUQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBUaGUgdW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgaW5kZXggaWYgdGhlIHByaW1pdGl2ZSBoYXMgbW9ycGggdGFyZ2V0cywgb3RoZXJ3aXNlIHVuZGVmaW5lZFxuICAgKi9cbiAgc3RhdGljIGdldFByaW1pdGl2ZUlkeEhhc01vcnBoKHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEKTogSW5kZXggfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGguZ2V0KHByaW1pdGl2ZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIHByaW1pdGl2ZSB3aXRoIG1vcnBoIHRhcmdldHMgYnkgaXRzIGluZGV4LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlSWR4IC0gVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmUgaW4gdGhlIG1vcnBoIHRhcmdldHMgY29sbGVjdGlvblxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGlmIGZvdW5kIGFuZCBzdGlsbCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmVIYXNNb3JwaChwcmltaXRpdmVJZHg6IEluZGV4KTogUHJpbWl0aXZlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoLmdldChwcmltaXRpdmVJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGJpdCBzaXplIHJlcXVpcmVkIGZvciBpbmRpY2VzIGJhc2VkIG9uIHRoZSBpbmRleCBhY2Nlc3NvciB0eXBlLlxuICAgKiBAcmV0dXJucyAndWludDE2JyBmb3IgdW5zaWduZWQgc2hvcnQvYnl0ZSBpbmRpY2VzLCAndWludDMyJyBmb3IgdW5zaWduZWQgaW50IGluZGljZXNcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBpbmRleCBhY2Nlc3NvciBleGlzdHMgb3IgdGhlIGNvbXBvbmVudCB0eXBlIGlzIHVuc3VwcG9ydGVkXG4gICAqL1xuICBnZXRJbmRleEJpdFNpemUoKTogJ3VpbnQxNicgfCAndWludDMyJyB7XG4gICAgY29uc3QgaW5kZXhBY2Nlc3NvciA9IHRoaXMuX19vSW5kaWNlcy51bndyYXBPclVuZGVmaW5lZCgpO1xuICAgIGlmIChpbmRleEFjY2Vzc29yID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignaW5kZXhBY2Nlc3NvciBpcyBudWxsJyk7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRTaG9ydCkge1xuICAgICAgcmV0dXJuICd1aW50MTYnO1xuICAgIH1cbiAgICBpZiAoaW5kZXhBY2Nlc3Nvci5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50KSB7XG4gICAgICByZXR1cm4gJ3VpbnQzMic7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIHRocm93IG5ldyBFcnJvcigndW5rbm93biBpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggaGFuZGxlcyBhc3NvY2lhdGVkIHdpdGggdGhpcyBwcmltaXRpdmUgZm9yIEdQVSByZXNvdXJjZXMuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggaGFuZGxlcyBpZiB0aGV5IGV4aXN0LCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgX3ZlcnRleEhhbmRsZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhIYW5kbGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgY291bnQgb2YgbWF0ZXJpYWwgdmFyaWFudCB1cGRhdGVzIGFjcm9zcyBhbGwgcHJpbWl0aXZlcy5cbiAgICogVGhpcyBjb3VudGVyIGlzIGluY3JlbWVudGVkIHdoZW5ldmVyIG1hdGVyaWFsIHZhcmlhbnRzIGFyZSBtb2RpZmllZC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBtYXRlcmlhbCB2YXJpYW50IHVwZGF0ZXMgc2luY2UgYXBwbGljYXRpb24gc3RhcnRcbiAgICovXG4gIHN0YXRpYyBnZXQgdmFyaWFudFVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWFudFVwZGF0ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIG1hdGVyaWFsIHZhcmlhbnQgZm9yIHRoaXMgcHJpbWl0aXZlIHdpdGggYSBzcGVjaWZpYyBuYW1lLlxuICAgKiBNYXRlcmlhbCB2YXJpYW50cyBhbGxvdyBzd2l0Y2hpbmcgYmV0d2VlbiBkaWZmZXJlbnQgbWF0ZXJpYWxzIGF0IHJ1bnRpbWUuXG4gICAqIEBwYXJhbSB2YXJpYW50TmFtZSAtIFRoZSB1bmlxdWUgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbCB2YXJpYW50XG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBhc3NvY2lhdGUgd2l0aCB0aGUgdmFyaWFudCBuYW1lXG4gICAqL1xuICBzZXRNYXRlcmlhbFZhcmlhbnQodmFyaWFudE5hbWU6IHN0cmluZywgbWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuc2V0KHZhcmlhbnROYW1lLCBtYXRlcmlhbCk7XG4gICAgUHJpbWl0aXZlLl9fdmFyaWFudFVwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyBhIHByZXZpb3VzbHkgcmVnaXN0ZXJlZCBtYXRlcmlhbCB2YXJpYW50IGJ5IGl0cyBuYW1lLlxuICAgKiBDaGFuZ2VzIHRoZSBjdXJyZW50IG1hdGVyaWFsIHRvIHRoZSB2YXJpYW50IGlmIGl0IGV4aXN0cy5cbiAgICogQHBhcmFtIHZhcmlhbnROYW1lIC0gVGhlIG5hbWUgb2YgdGhlIHZhcmlhbnQgdG8gYXBwbHlcbiAgICovXG4gIGFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCB2YXJpYW50ID0gdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuZ2V0KHZhcmlhbnROYW1lKTtcbiAgICBpZiAodmFyaWFudCkge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IHZhcmlhbnQ7XG4gICAgICB0aGlzLl9fY3VycmVudFZhcmlhbnROYW1lID0gdmFyaWFudE5hbWU7XG4gICAgICBQcmltaXRpdmUuX192YXJpYW50VXBkYXRlQ291bnQrKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbmFtZSBvZiB0aGUgY3VycmVudGx5IGFwcGxpZWQgbWF0ZXJpYWwgdmFyaWFudC5cbiAgICogQHJldHVybnMgVGhlIG5hbWUgb2YgdGhlIGFjdGl2ZSB2YXJpYW50LCBvciBhbiBlbXB0eSBzdHJpbmcgaWYgbm8gdmFyaWFudCBpcyBhY3RpdmVcbiAgICovXG4gIGdldEN1cnJlbnRWYXJpYW50TmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IFtuYW1lLCBtYXRlcmlhbF0gb2YgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMpIHtcbiAgICAgIGlmIChtYXRlcmlhbCA9PT0gdGhpcy5fX21hdGVyaWFsKSB7XG4gICAgICAgIHJldHVybiBuYW1lO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgcmVnaXN0ZXJlZCB2YXJpYW50IG5hbWVzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgY29udGFpbmluZyBhbGwgdmFyaWFudCBuYW1lc1xuICAgKi9cbiAgZ2V0VmFyaWFudE5hbWVzKCkge1xuICAgIHJldHVybiBBcnJheS5mcm9tKHRoaXMuX19tYXRlcmlhbFZhcmlhbnRzLmtleXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgYXNzb2NpYXRlZCB3aXRoIGEgc3BlY2lmaWMgdmFyaWFudCBuYW1lLlxuICAgKiBAcGFyYW0gdmFyaWFudE5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgdmFyaWFudCB0byBsb29rIHVwXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBmb3IgdGhlIHZhcmlhbnQsIG9yIHVuZGVmaW5lZCBpZiB0aGUgdmFyaWFudCBkb2Vzbid0IGV4aXN0XG4gICAqL1xuICBnZXRWYXJpYW50TWF0ZXJpYWwodmFyaWFudE5hbWU6IHN0cmluZykge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxWYXJpYW50cy5nZXQodmFyaWFudE5hbWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG1hdGVyaWFsIGZvciB0aGlzIHByaW1pdGl2ZSBhbmQgdXBkYXRlcyByZW5kZXJpbmcgc29ydCBrZXlzLlxuICAgKiBUaGUgc29ydCBrZXkgaXMgdXBkYXRlZCBiYXNlZCBvbiBtYXRlcmlhbCBwcm9wZXJ0aWVzIGZvciBlZmZpY2llbnQgcmVuZGVyaW5nIG9yZGVyLlxuICAgKiBAcGFyYW0gbWF0IC0gVGhlIG1hdGVyaWFsIHRvIGFzc2lnbiB0byB0aGlzIHByaW1pdGl2ZVxuICAgKi9cbiAgc2V0IG1hdGVyaWFsKG1hdDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXQ7XG4gICAgdGhpcy5zZXRTb3J0S2V5KFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X01hdGVyaWFsLCBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9NYXRlcmlhbCwgbWF0Lm1hdGVyaWFsVUlEKTtcblxuICAgIGxldCB0cmFuc2x1Y2VuY3lUeXBlID0gMDsgLy8gb3BhcXVlXG4gICAgaWYgKG1hdC5pc1RyYW5zbHVjZW50T3BhcXVlKCkpIHtcbiAgICAgIHRyYW5zbHVjZW5jeVR5cGUgPSAxOyAvLyB0cmFuc2x1Y2VudFxuICAgIH0gZWxzZSBpZiAobWF0LmlzQmxlbmQoKSkge1xuICAgICAgaWYgKG1hdC56V3JpdGVXaGVuQmxlbmQpIHtcbiAgICAgICAgdHJhbnNsdWNlbmN5VHlwZSA9IDI7IC8vIGJsZW5kIHdpdGggWldyaXRlXG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0cmFuc2x1Y2VuY3lUeXBlID0gMzsgLy8gYmxlbmQgd2l0aG91dCBaV3JpdGVcbiAgICAgIH1cbiAgICB9XG4gICAgdGhpcy5zZXRTb3J0S2V5KFxuICAgICAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfVHJhbnNsdWNlbmN5VHlwZSxcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1RyYW5zbHVjZW5jeVR5cGUsXG4gICAgICB0cmFuc2x1Y2VuY3lUeXBlXG4gICAgKTtcbiAgICBtYXQuX2FkZEJlbG9uZ1ByaW1pdGl2ZSh0aGlzKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY3VycmVudCBtYXRlcmlhbCBhc3NpZ25lZCB0byB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIG1hdGVyaWFsIGN1cnJlbnRseSBpbiB1c2VcbiAgICovXG4gIGdldCBtYXRlcmlhbCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX21hdGVyaWFsO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIHNvcnQga2V5IGJ5IHNldHRpbmcgYSBzcGVjaWZpYyBiaXQgcmFuZ2Ugd2l0aCBhIHZhbHVlLlxuICAgKiBTb3J0IGtleXMgYXJlIHVzZWQgdG8gb3B0aW1pemUgcmVuZGVyaW5nIG9yZGVyIGZvciB0cmFuc3BhcmVuY3kgYW5kIG1hdGVyaWFsIGJhdGNoaW5nLlxuICAgKiBAcGFyYW0gb2Zmc2V0IC0gVGhlIGJpdCBvZmZzZXQgcG9zaXRpb24gd2hlcmUgdG8gc3RhcnQgd3JpdGluZ1xuICAgKiBAcGFyYW0gbGVuZ3RoIC0gVGhlIG51bWJlciBvZiBiaXRzIHRvIHdyaXRlXG4gICAqIEBwYXJhbSB2YWx1ZSAtIFRoZSB2YWx1ZSB0byBlbmNvZGUgaW4gdGhlIHNwZWNpZmllZCBiaXQgcmFuZ2VcbiAgICovXG4gIHNldFNvcnRLZXkob2Zmc2V0OiBQcmltaXRpdmVTb3J0S2V5T2Zmc2V0LCBsZW5ndGg6IFByaW1pdGl2ZVNvcnRLZXlMZW5ndGgsIHZhbHVlOiBudW1iZXIpIHtcbiAgICBjb25zdCBvZmZzZXRWYWx1ZSA9IHZhbHVlIDw8IG9mZnNldDtcbiAgICB0aGlzLl9zb3J0a2V5IHw9IG9mZnNldFZhbHVlO1xuXG4gICAgLy8gQ3JlYXRlcyBhIG1hc2sgd2l0aCB0aGUgc3BlY2lmaWVkIGJpdCBsZW5ndGhcbiAgICBsZXQgbWFzayA9ICgxIDw8IGxlbmd0aCkgLSAxO1xuICAgIC8vIENsZWFyIGRlc2lnbmF0ZWQgb2Zmc2V0IGJpdHNcbiAgICB0aGlzLl9zb3J0a2V5ICY9IH4obWFzayA8PCBvZmZzZXQpO1xuICAgIC8vIFdyaXRlcyBhIHZhbHVlIHRvIHRoZSBzcGVjaWZpZWQgb2Zmc2V0XG4gICAgdGhpcy5fc29ydGtleSB8PSAodmFsdWUgJiBtYXNrKSA8PCBvZmZzZXQ7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgcmVuZGVyIHF1ZXVlIHZhbHVlIG9mIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBIaWdoZXIgdmFsdWVzIGRyYXcgbGF0ZXIgd2l0aGluIHRoZSBzYW1lIHRyYW5zbHVjZW5jeSBidWNrZXQuXG4gICAqIFRoZSBxdWV1ZSBpcyBlbmNvZGVkIGludG8gdGhlIHZpZXdwb3J0LWxheWVyIGJpdHMgb2YgdGhlIHNvcnQga2V5LlxuICAgKiBAcGFyYW0gcXVldWUgLSBWYWx1ZSBiZXR3ZWVuIDAgYW5kIDJeMy0xIHJlcHJlc2VudGluZyByZWxhdGl2ZSBkcmF3IG9yZGVyXG4gICAqL1xuICBzZXRSZW5kZXJRdWV1ZShxdWV1ZTogbnVtYmVyKSB7XG4gICAgY29uc3QgbWF4UXVldWUgPSAoMSA8PCBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9SZW5kZXJRdWV1ZSkgLSAxO1xuICAgIGNvbnN0IGNsYW1wZWQgPSBNYXRoLm1heCgwLCBNYXRoLm1pbihtYXhRdWV1ZSwgcXVldWUgfCAwKSk7XG4gICAgdGhpcy5zZXRTb3J0S2V5KFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1JlbmRlclF1ZXVlLCBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9SZW5kZXJRdWV1ZSwgY2xhbXBlZCk7XG4gIH1cblxuICAvKipcbiAgICogQXNzb2NpYXRlcyB0aGlzIHByaW1pdGl2ZSB3aXRoIGEgcGFyZW50IG1lc2guXG4gICAqIFRoaXMgZXN0YWJsaXNoZXMgdGhlIGhpZXJhcmNoaWNhbCByZWxhdGlvbnNoaXAgYmV0d2VlbiBtZXNoIGFuZCBwcmltaXRpdmUuXG4gICAqIEBwYXJhbSBtZXNoIC0gVGhlIG1lc2ggdGhhdCB0aGlzIHByaW1pdGl2ZSBiZWxvbmdzIHRvXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2JlbG9uZ1RvTWVzaChtZXNoOiBNZXNoKSB7XG4gICAgdGhpcy5fX21lc2ggPSBtZXNoO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIG1lc2ggdGhhdCB0aGlzIHByaW1pdGl2ZSBiZWxvbmdzIHRvLlxuICAgKiBAcmV0dXJucyBUaGUgcGFyZW50IG1lc2ggaWYgaXQgZXhpc3RzLCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgbWVzaCgpOiBJTWVzaCB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19tZXNoO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBiYWNrdXAgb2YgdGhlIGN1cnJlbnQgbWF0ZXJpYWwgZm9yIGxhdGVyIHJlc3RvcmF0aW9uLlxuICAgKiBVc2VkIGludGVybmFsbHkgZm9yIG1hdGVyaWFsIHN3aXRjaGluZyBvcGVyYXRpb25zLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9iYWNrdXBNYXRlcmlhbCgpIHtcbiAgICB0aGlzLl9wcmV2TWF0ZXJpYWwgPSBuZXcgV2Vha1JlZih0aGlzLl9fbWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlc3RvcmVzIHRoZSBwcmV2aW91c2x5IGJhY2tlZC11cCBtYXRlcmlhbCBpZiBpdCBzdGlsbCBleGlzdHMuXG4gICAqIFVzZWQgaW50ZXJuYWxseSBmb3IgcmV2ZXJ0aW5nIG1hdGVyaWFsIGNoYW5nZXMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX3Jlc3RvcmVNYXRlcmlhbCgpIHtcbiAgICBjb25zdCBtYXRlcmlhbCA9IHRoaXMuX3ByZXZNYXRlcmlhbC5kZXJlZigpO1xuICAgIGlmIChtYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXRlcmlhbDtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGEgcHJpbWl0aXZlIGluc3RhbmNlIGJ5IGl0cyB1bmlxdWUgaWRlbnRpZmllci5cbiAgICogQHBhcmFtIHByaW1pdGl2ZVVpZCAtIFRoZSB1bmlxdWUgaWRlbnRpZmllciBvZiB0aGUgcHJpbWl0aXZlIHRvIGZpbmRcbiAgICogQHJldHVybnMgVGhlIHByaW1pdGl2ZSBpZiBmb3VuZCBhbmQgc3RpbGwgZXhpc3RzLCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBzdGF0aWMgZ2V0UHJpbWl0aXZlKHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVzW3ByaW1pdGl2ZVVpZF0/LmRlcmVmKCk7XG4gIH1cblxuICAvKipcbiAgICogSXRlcmF0ZXMgb3ZlciBhbGwgbGl2ZSBwcmltaXRpdmVzIGNyZWF0ZWQgaW4gdGhpcyBhcHBsaWNhdGlvbi5cbiAgICogQHBhcmFtIGNhbGxiYWNrIC0gQ2FsbGVkIGZvciBlYWNoIGxpdmUgcHJpbWl0aXZlXG4gICAqL1xuICBzdGF0aWMgZm9yRWFjaFByaW1pdGl2ZShjYWxsYmFjazogKHByaW1pdGl2ZTogUHJpbWl0aXZlKSA9PiB2b2lkKTogdm9pZCB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCB0aGlzLl9fcHJpbWl0aXZlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gdGhpcy5fX3ByaW1pdGl2ZXNbaV0/LmRlcmVmKCk7XG4gICAgICBpZiAocHJpbWl0aXZlICE9IG51bGwpIHtcbiAgICAgICAgY2FsbGJhY2socHJpbWl0aXZlKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdG90YWwgbnVtYmVyIG9mIHByaW1pdGl2ZXMgY3JlYXRlZCBpbiB0aGUgYXBwbGljYXRpb24uXG4gICAqIEByZXR1cm5zIFRoZSB0b3RhbCBjb3VudCBvZiBwcmltaXRpdmVzXG4gICAqL1xuICBzdGF0aWMgZ2V0UHJpbWl0aXZlQ291bnQoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVDb3VudDtcbiAgfVxuXG4gIC8qKlxuICAgKiBOb3RpZmllcyB0aGUgcHJpbWl0aXZlIHRoYXQgaXRzIHBvc2l0aW9uIGFjY2Vzc29yIGhhcyBiZWVuIHVwZGF0ZWQuXG4gICAqIFRoaXMgdHJpZ2dlcnMgcmVjYWxjdWxhdGlvbiBvZiBib3VuZGluZyBib3hlcyBhbmQgbWVzaCB1cGRhdGVzLlxuICAgKiBAcGFyYW0gYWNjZXNzb3JWZXJzaW9uIC0gVGhlIG5ldyB2ZXJzaW9uIG51bWJlciBvZiB0aGUgdXBkYXRlZCBhY2Nlc3NvclxuICAgKi9cbiAgb25BY2Nlc3NvclVwZGF0ZWQoYWNjZXNzb3JWZXJzaW9uOiBudW1iZXIpIHtcbiAgICB0aGlzLl9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSBhY2Nlc3NvclZlcnNpb247XG4gICAgaWYgKHRoaXMuX19tZXNoICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19tZXNoLl9vblByaW1pdGl2ZVBvc2l0aW9uVXBkYXRlZCgpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSB2ZXJ0ZXggYW5kIGluZGV4IGRhdGEgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBUaGlzIGlzIHRoZSBtYWluIG1ldGhvZCBmb3IgY29uZmlndXJpbmcgcHJpbWl0aXZlIGdlb21ldHJ5IGFuZCByZW5kZXJpbmcgcHJvcGVydGllcy5cbiAgICogQHBhcmFtIGF0dHJpYnV0ZXMgLSBNYXAgb2YgdmVydGV4IGF0dHJpYnV0ZXMgd2l0aCB0aGVpciBzZW1hbnRpYyBtZWFuaW5nc1xuICAgKiBAcGFyYW0gbW9kZSAtIFRoZSBwcmltaXRpdmUgcmVuZGVyaW5nIG1vZGUgKHRyaWFuZ2xlcywgdHJpYW5nbGUgc3RyaXAsIGV0Yy4pXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIE9wdGlvbmFsIG1hdGVyaWFsIHRvIGFzc2lnbiAodXNlcyBkZWZhdWx0IGlmIG5vdCBwcm92aWRlZClcbiAgICogQHBhcmFtIGluZGljZXNBY2Nlc3NvciAtIE9wdGlvbmFsIGluZGV4IGFjY2Vzc29yIGZvciBpbmRleGVkIHJlbmRlcmluZ1xuICAgKi9cbiAgc2V0RGF0YShhdHRyaWJ1dGVzOiBBdHRyaWJ1dGVzLCBtb2RlOiBQcmltaXRpdmVNb2RlRW51bSwgbWF0ZXJpYWw/OiBNYXRlcmlhbCwgaW5kaWNlc0FjY2Vzc29yPzogQWNjZXNzb3IpIHtcbiAgICBpZiAoaW5kaWNlc0FjY2Vzc29yICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19vSW5kaWNlcyA9IG5ldyBTb21lKGluZGljZXNBY2Nlc3Nvcik7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuX19vSW5kaWNlcyA9IG5ldyBOb25lKCk7XG4gICAgfVxuICAgIHRoaXMuX19hdHRyaWJ1dGVzID0gYXR0cmlidXRlcztcblxuICAgIGNvbnN0IHBvc2l0aW9uQWNjZXNzb3IgPSB0aGlzLl9fYXR0cmlidXRlcy5nZXQoVmVydGV4QXR0cmlidXRlLlBvc2l0aW9uLlhZWikhO1xuICAgIHBvc2l0aW9uQWNjZXNzb3IuX3ByaW1pdGl2ZSA9IG5ldyBXZWFrUmVmKHRoaXMpO1xuXG4gICAgaWYgKG1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIHRoaXMubWF0ZXJpYWwgPSBtYXRlcmlhbDtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IGNyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICBpc1NraW5uaW5nOiB0cnVlLFxuICAgICAgICBpc0xpZ2h0aW5nOiB0cnVlLFxuICAgICAgfSk7XG4gICAgfVxuICAgIHRoaXMuX19tb2RlID0gbW9kZTtcbiAgICB0aGlzLnNldFNvcnRLZXkoUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUHJpbWl0aXZlVHlwZSwgUHJpbWl0aXZlU29ydEtleV9CaXRMZW5ndGhfUHJpbWl0aXZlVHlwZSwgbW9kZS5pbmRleCk7XG5cbiAgICB0aGlzLl9fcHJpbWl0aXZlVWlkID0gUHJpbWl0aXZlLl9fcHJpbWl0aXZlQ291bnQrKztcbiAgICBQcmltaXRpdmUuX19wcmltaXRpdmVzW3RoaXMuX19wcmltaXRpdmVVaWRdID0gbmV3IFdlYWtSZWYodGhpcyk7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogQ29waWVzIHZlcnRleCBkYXRhIGZyb20gYSBkZXNjcmlwdG9yIGludG8gdGhpcyBwcmltaXRpdmUuXG4gICAqIENyZWF0ZXMgYXBwcm9wcmlhdGUgYnVmZmVycyBhbmQgYWNjZXNzb3JzIGZvciB0aGUgcHJvdmlkZWQgZGF0YS5cbiAgICogQHBhcmFtIGRlc2MgLSBEZXNjcmlwdG9yIGNvbnRhaW5pbmcgYXJyYXlzIG9mIHZlcnRleCBkYXRhIGFuZCBjb25maWd1cmF0aW9uXG4gICAqL1xuICBjb3B5VmVydGV4RGF0YSh7IGF0dHJpYnV0ZXMsIGF0dHJpYnV0ZVNlbWFudGljcywgcHJpbWl0aXZlTW9kZSwgaW5kaWNlcywgbWF0ZXJpYWwgfTogUHJpbWl0aXZlRGVzY3JpcHRvcikge1xuICAgIGxldCBzdW1PZkF0dHJpYnV0ZXNCeXRlU2l6ZSA9IDA7XG4gICAgY29uc3QgYnl0ZUFsaWduID0gNDtcbiAgICBhdHRyaWJ1dGVzLmZvckVhY2goYXR0cmlidXRlID0+IHtcbiAgICAgIHN1bU9mQXR0cmlidXRlc0J5dGVTaXplICs9IGF0dHJpYnV0ZS5ieXRlTGVuZ3RoO1xuICAgIH0pO1xuXG4gICAgbGV0IGJ1ZmZlclNpemUgPSBzdW1PZkF0dHJpYnV0ZXNCeXRlU2l6ZTtcbiAgICBpZiAoaW5kaWNlcyAhPSBudWxsKSB7XG4gICAgICBidWZmZXJTaXplICs9IERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhpbmRpY2VzLmJ5dGVMZW5ndGgsIGJ5dGVBbGlnbik7XG4gICAgfVxuXG4gICAgY29uc3QgYnVmZmVyID0gdGhpcy5fX2VuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKEJ1ZmZlclVzZS5DUFVHZW5lcmljLCBidWZmZXJTaXplLCBieXRlQWxpZ24pO1xuXG4gICAgbGV0IGluZGljZXNDb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlRW51bTtcbiAgICBsZXQgaW5kaWNlc0FjY2Vzc29yOiBBY2Nlc3NvcjtcbiAgICBpZiAoaW5kaWNlcyAhPSBudWxsKSB7XG4gICAgICBpbmRpY2VzQ29tcG9uZW50VHlwZSA9IENvbXBvbmVudFR5cGUuZnJvbVR5cGVkQXJyYXkoaW5kaWNlcyk7XG4gICAgICBjb25zdCBpbmRpY2VzQnVmZmVyVmlld1Jlc3VsdCA9IGJ1ZmZlci50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IGluZGljZXMuYnl0ZUxlbmd0aCxcbiAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgIH0pO1xuICAgICAgaWYgKGluZGljZXNCdWZmZXJWaWV3UmVzdWx0LmlzRXJyKCkpIHtcbiAgICAgICAgdGhyb3cgbmV3IFJuRXhjZXB0aW9uKGluZGljZXNCdWZmZXJWaWV3UmVzdWx0LmdldFJuRXJyb3IoKSk7XG4gICAgICB9XG4gICAgICBjb25zdCBpbmRpY2VzQWNjZXNzb3JSZXN1bHQgPSBpbmRpY2VzQnVmZmVyVmlld1Jlc3VsdC5nZXQoKS50YWtlQWNjZXNzb3Ioe1xuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IGluZGljZXNDb21wb25lbnRUeXBlLFxuICAgICAgICBjb3VudDogaW5kaWNlcy5ieXRlTGVuZ3RoIC8gaW5kaWNlc0NvbXBvbmVudFR5cGUuZ2V0U2l6ZUluQnl0ZXMoKSxcbiAgICAgIH0pO1xuICAgICAgaWYgKGluZGljZXNBY2Nlc3NvclJlc3VsdC5pc0VycigpKSB7XG4gICAgICAgIHRocm93IG5ldyBSbkV4Y2VwdGlvbihpbmRpY2VzQWNjZXNzb3JSZXN1bHQuZ2V0Um5FcnJvcigpKTtcbiAgICAgIH1cbiAgICAgIGluZGljZXNBY2Nlc3NvciA9IGluZGljZXNBY2Nlc3NvclJlc3VsdC5nZXQoKTtcbiAgICAgIC8vIGNvcHkgaW5kaWNlc1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbmRpY2VzIS5ieXRlTGVuZ3RoIC8gaW5kaWNlc0FjY2Vzc29yIS5jb21wb25lbnRTaXplSW5CeXRlczsgaSsrKSB7XG4gICAgICAgIGluZGljZXNBY2Nlc3NvciEuc2V0U2NhbGFyKGksIGluZGljZXMhW2ldLCB7fSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgYXR0cmlidXRlc0J1ZmZlclZpZXcgPSBidWZmZXJcbiAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IHN1bU9mQXR0cmlidXRlc0J5dGVTaXplLFxuICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgfSlcbiAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgY29uc3QgYXR0cmlidXRlQWNjZXNzb3JzOiBBcnJheTxBY2Nlc3Nvcj4gPSBbXTtcbiAgICBjb25zdCBhdHRyaWJ1dGVDb21wb25lbnRUeXBlczogQXJyYXk8Q29tcG9uZW50VHlwZUVudW0+ID0gW107XG5cbiAgICBhdHRyaWJ1dGVzLmZvckVhY2goKHR5cGVkQXJyYXksIGkpID0+IHtcbiAgICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IENvbXBvc2l0aW9uVHlwZS52ZWN0b3JGcm9tKFZlcnRleEF0dHJpYnV0ZS50b1ZlY3RvckNvbXBvbmVudE4oYXR0cmlidXRlU2VtYW50aWNzW2ldKSk7XG4gICAgICBhdHRyaWJ1dGVDb21wb25lbnRUeXBlc1tpXSA9IENvbXBvbmVudFR5cGUuZnJvbVR5cGVkQXJyYXkoYXR0cmlidXRlc1tpXSk7XG4gICAgICBjb25zdCBhY2Nlc3NvcjogQWNjZXNzb3IgPSBhdHRyaWJ1dGVzQnVmZmVyVmlld1xuICAgICAgICAudGFrZUFjY2Vzc29yKHtcbiAgICAgICAgICBjb21wb3NpdGlvblR5cGUsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5mcm9tVHlwZWRBcnJheShhdHRyaWJ1dGVzW2ldKSxcbiAgICAgICAgICBjb3VudDpcbiAgICAgICAgICAgIHR5cGVkQXJyYXkuYnl0ZUxlbmd0aCAvXG4gICAgICAgICAgICBjb21wb3NpdGlvblR5cGUuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCkgL1xuICAgICAgICAgICAgYXR0cmlidXRlQ29tcG9uZW50VHlwZXNbaV0uZ2V0U2l6ZUluQnl0ZXMoKSxcbiAgICAgICAgfSlcbiAgICAgICAgLnVud3JhcEZvcmNlKCk7XG4gICAgICBhY2Nlc3Nvci5jb3B5RnJvbVR5cGVkQXJyYXkodHlwZWRBcnJheSk7XG4gICAgICBhdHRyaWJ1dGVBY2Nlc3NvcnMucHVzaChhY2Nlc3Nvcik7XG4gICAgfSk7XG5cbiAgICBjb25zdCBhdHRyaWJ1dGVNYXA6IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPiA9IG5ldyBNYXAoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGF0dHJpYnV0ZVNlbWFudGljcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYXR0cmlidXRlU2VtYW50aWMgPSBhdHRyaWJ1dGVTZW1hbnRpY3NbaV07XG4gICAgICBhdHRyaWJ1dGVNYXAuc2V0KGF0dHJpYnV0ZVNlbWFudGljLCBhdHRyaWJ1dGVBY2Nlc3NvcnNbaV0pO1xuICAgIH1cblxuICAgIHRoaXMuc2V0RGF0YShhdHRyaWJ1dGVNYXAsIHByaW1pdGl2ZU1vZGUsIG1hdGVyaWFsLCBpbmRpY2VzQWNjZXNzb3IhKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IHByaW1pdGl2ZSBmcm9tIGEgZGVzY3JpcHRvciBjb250YWluaW5nIHZlcnRleCBkYXRhLlxuICAgKiBUaGlzIGlzIGEgZmFjdG9yeSBtZXRob2QgdGhhdCBjcmVhdGVzIGFuZCBpbml0aWFsaXplcyBhIHByaW1pdGl2ZSBpbiBvbmUgc3RlcC5cbiAgICogQHBhcmFtIGRlc2MgLSBUaGUgcHJpbWl0aXZlIGRlc2NyaXB0b3Igd2l0aCB2ZXJ0ZXggZGF0YSBhbmQgY29uZmlndXJhdGlvblxuICAgKiBAcmV0dXJucyBBIG5ldyBwcmltaXRpdmUgaW5zdGFuY2Ugd2l0aCB0aGUgc3BlY2lmaWVkIGRhdGFcbiAgICovXG4gIHN0YXRpYyBjcmVhdGVQcmltaXRpdmUoZW5naW5lOiBFbmdpbmUsIGRlc2M6IFByaW1pdGl2ZURlc2NyaXB0b3IpIHtcbiAgICBjb25zdCBwcmltaXRpdmUgPSBuZXcgUHJpbWl0aXZlKGVuZ2luZSk7XG4gICAgcHJpbWl0aXZlLmNvcHlWZXJ0ZXhEYXRhKGRlc2MpO1xuICAgIHJldHVybiBwcmltaXRpdmU7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggYWNjZXNzb3IgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcmV0dXJucyBUaGUgaW5kZXggYWNjZXNzb3IgaWYgaW5kaWNlcyBhcmUgdXNlZCwgb3RoZXJ3aXNlIHVuZGVmaW5lZFxuICAgKi9cbiAgZ2V0IGluZGljZXNBY2Nlc3NvcigpOiBBY2Nlc3NvciB8IHVuZGVmaW5lZCB7XG4gICAgcmV0dXJuIHRoaXMuX19vSW5kaWNlcy51bndyYXBPclVuZGVmaW5lZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBjb3VudCBmb3IgaW5kZXhlZCBwcmltaXRpdmVzLlxuICAgKiBGb3IgaW5kZXhlZCByZW5kZXJpbmcsIHRoaXMgcmV0dXJucyB0aGUgbnVtYmVyIG9mIGluZGljZXMuXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgaW5kaWNlcyBpZiBpbmRleGVkLCBvdGhlcndpc2UgdGhlIHZlcnRleCBjb3VudFxuICAgKi9cbiAgZ2V0VmVydGV4Q291bnRBc0luZGljZXNCYXNlZCgpIHtcbiAgICBpZiAodGhpcy5pbmRpY2VzQWNjZXNzb3IpIHtcbiAgICAgIHJldHVybiB0aGlzLmluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmdldFZlcnRleENvdW50QXNWZXJ0aWNlc0Jhc2VkKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVydGV4IGNvdW50IGJhc2VkIG9uIHZlcnRleCBidWZmZXIgZGF0YS5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiB2ZXJ0aWNlcyBpbiB0aGUgdmVydGV4IGJ1ZmZlcnNcbiAgICovXG4gIGdldFZlcnRleENvdW50QXNWZXJ0aWNlc0Jhc2VkKCk6IENvdW50IHtcbiAgICBmb3IgKGNvbnN0IGFjY2Vzc29yIG9mIHRoaXMuX19hdHRyaWJ1dGVzLnZhbHVlcygpKSB7XG4gICAgICByZXR1cm4gYWNjZXNzb3IuZWxlbWVudENvdW50O1xuICAgIH1cbiAgICByZXR1cm4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB0cmlhbmdsZSBjb3VudCBmb3IgaW5kZXhlZCBwcmltaXRpdmVzLlxuICAgKiBUaGUgY291bnQgZGVwZW5kcyBvbiB0aGUgcHJpbWl0aXZlIG1vZGUgKHRyaWFuZ2xlcywgdHJpYW5nbGUgc3RyaXAsIGV0Yy4pLlxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHRyaWFuZ2xlcyB0aGF0IHdpbGwgYmUgcmVuZGVyZWQgd2l0aCBpbmRpY2VzXG4gICAqL1xuICBnZXRUcmlhbmdsZUNvdW50QXNJbmRpY2VzQmFzZWQoKTogQ291bnQge1xuICAgIGlmICh0aGlzLmluZGljZXNBY2Nlc3Nvcikge1xuICAgICAgc3dpdGNoICh0aGlzLl9fbW9kZSkge1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzOlxuICAgICAgICAgIHJldHVybiB0aGlzLmluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQgLyAzO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcDpcbiAgICAgICAgICByZXR1cm4gdGhpcy5pbmRpY2VzQWNjZXNzb3IuZWxlbWVudENvdW50IC0gMjtcbiAgICAgICAgY2FzZSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlRmFuOlxuICAgICAgICAgIHJldHVybiB0aGlzLmluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHJldHVybiAwO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gdGhpcy5nZXRUcmlhbmdsZUNvdW50QXNWZXJ0aWNlc0Jhc2VkKCk7XG4gIH1cblxuICAvKipcbiAgICogQ2FsY3VsYXRlcyB0aGUgdHJpYW5nbGUgY291bnQgZm9yIG5vbi1pbmRleGVkIHByaW1pdGl2ZXMuXG4gICAqIFRoZSBjb3VudCBkZXBlbmRzIG9uIHRoZSBwcmltaXRpdmUgbW9kZSBhbmQgdmVydGV4IGNvdW50LlxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHRyaWFuZ2xlcyB0aGF0IHdpbGwgYmUgcmVuZGVyZWQgZnJvbSB2ZXJ0aWNlc1xuICAgKi9cbiAgZ2V0VHJpYW5nbGVDb3VudEFzVmVydGljZXNCYXNlZCgpOiBDb3VudCB7XG4gICAgZm9yIChjb25zdCBhY2Nlc3NvciBvZiB0aGlzLl9fYXR0cmlidXRlcy52YWx1ZXMoKSkge1xuICAgICAgc3dpdGNoICh0aGlzLl9fbW9kZSkge1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVzOlxuICAgICAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQgLyAzO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcDpcbiAgICAgICAgICByZXR1cm4gYWNjZXNzb3IuZWxlbWVudENvdW50IC0gMjtcbiAgICAgICAgY2FzZSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlRmFuOlxuICAgICAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBkZWZhdWx0OlxuICAgICAgICAgIHJldHVybiAwO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gMDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBwcmltaXRpdmUgdXNlcyBpbmRleC1iYXNlZCByZW5kZXJpbmcuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHByaW1pdGl2ZSBoYXMgYW4gaW5kZXggYnVmZmVyLCBmYWxzZSBvdGhlcndpc2VcbiAgICovXG4gIGhhc0luZGljZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19vSW5kaWNlcy5oYXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlIGFjY2Vzc29ycyBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGFsbCBhdHRyaWJ1dGUgYWNjZXNzb3JzXG4gICAqL1xuICBnZXQgYXR0cmlidXRlQWNjZXNzb3JzKCk6IEFycmF5PEFjY2Vzc29yPiB7XG4gICAgY29uc3QgYWNjZXNzb3JzOiBBcnJheTxBY2Nlc3Nvcj4gPSBbXTtcbiAgICB0aGlzLl9fYXR0cmlidXRlcy5mb3JFYWNoKGFjY2Vzc29yID0+IHtcbiAgICAgIGFjY2Vzc29ycy5wdXNoKGFjY2Vzc29yKTtcbiAgICB9KTtcbiAgICByZXR1cm4gYWNjZXNzb3JzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYSBzcGVjaWZpYyB2ZXJ0ZXggYXR0cmlidXRlIGJ5IGl0cyBzZW1hbnRpYyBtZWFuaW5nLlxuICAgKiBAcGFyYW0gc2VtYW50aWMgLSBUaGUgc2VtYW50aWMgaWRlbnRpZmllciBmb3IgdGhlIGF0dHJpYnV0ZVxuICAgKiBAcmV0dXJucyBUaGUgYWNjZXNzb3IgZm9yIHRoZSBhdHRyaWJ1dGUsIG9yIHVuZGVmaW5lZCBpZiBub3QgZm91bmRcbiAgICovXG4gIGdldEF0dHJpYnV0ZShzZW1hbnRpYzogVmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nKSB7XG4gICAgcmV0dXJuIHRoaXMuX19hdHRyaWJ1dGVzLmdldChzZW1hbnRpYyk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgdmVydGV4IGF0dHJpYnV0ZSBzZW1hbnRpYyBpZGVudGlmaWVycy5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgYWxsIGF0dHJpYnV0ZSBzZW1hbnRpYyBzdHJpbmdzXG4gICAqL1xuICBnZXQgYXR0cmlidXRlU2VtYW50aWNzKCk6IEFycmF5PFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZz4ge1xuICAgIGNvbnN0IHNlbWFudGljczogQXJyYXk8VmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goKF9hY2Nlc3Nvciwgc2VtYW50aWMpID0+IHtcbiAgICAgIHNlbWFudGljcy5wdXNoKHNlbWFudGljKTtcbiAgICB9KTtcbiAgICByZXR1cm4gc2VtYW50aWNzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYW4gaXRlcmF0b3IgZm9yIGFsbCBhdHRyaWJ1dGUgZW50cmllcyAoc2VtYW50aWMsIGFjY2Vzc29yIHBhaXJzKS5cbiAgICogQHJldHVybnMgQW4gaXRlcmF0b3Igb3ZlciBhdHRyaWJ1dGUgbWFwIGVudHJpZXNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVFbnRyaWVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fYXR0cmlidXRlcy5lbnRyaWVzKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9zaXRpb24gdHlwZXMgb2YgYWxsIHZlcnRleCBhdHRyaWJ1dGVzLlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBjb21wb3NpdGlvbiB0eXBlcyAoVmVjMiwgVmVjMywgVmVjNCwgU2NhbGFyLCBldGMuKVxuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZUNvbXBvc2l0aW9uVHlwZXMoKTogQXJyYXk8Q29tcG9zaXRpb25UeXBlRW51bT4ge1xuICAgIGNvbnN0IHR5cGVzOiBBcnJheTxDb21wb3NpdGlvblR5cGVFbnVtPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goYWNjZXNzb3IgPT4ge1xuICAgICAgdHlwZXMucHVzaChhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUpO1xuICAgIH0pO1xuXG4gICAgcmV0dXJuIHR5cGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNvbXBvbmVudCB0eXBlcyBvZiBhbGwgdmVydGV4IGF0dHJpYnV0ZXMuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGNvbXBvbmVudCB0eXBlcyAoRmxvYXQsIFVuc2lnbmVkQnl0ZSwgZXRjLilcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVDb21wb25lbnRUeXBlcygpOiBBcnJheTxDb21wb25lbnRUeXBlRW51bT4ge1xuICAgIGNvbnN0IHR5cGVzOiBBcnJheTxDb21wb25lbnRUeXBlRW51bT4gPSBbXTtcbiAgICB0aGlzLl9fYXR0cmlidXRlcy5mb3JFYWNoKGFjY2Vzc29yID0+IHtcbiAgICAgIHR5cGVzLnB1c2goYWNjZXNzb3IuY29tcG9uZW50VHlwZSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gdHlwZXM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcHJpbWl0aXZlIHJlbmRlcmluZyBtb2RlLlxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIG1vZGUgZW51bSAoVHJpYW5nbGVzLCBUcmlhbmdsZVN0cmlwLCBldGMuKVxuICAgKi9cbiAgZ2V0IHByaW1pdGl2ZU1vZGUoKTogUHJpbWl0aXZlTW9kZUVudW0ge1xuICAgIHJldHVybiB0aGlzLl9fbW9kZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB1bmlxdWUgaWRlbnRpZmllciBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIFRoZSBwcmltaXRpdmUncyBVSURcbiAgICovXG4gIGdldCBwcmltaXRpdmVVaWQoKTogUHJpbWl0aXZlVUlEIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZVVpZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJzaW9uIG51bWJlciBvZiB0aGUgcG9zaXRpb24gYWNjZXNzb3IuXG4gICAqIFVzZWQgdG8gdHJhY2sgd2hlbiBwb3NpdGlvbiBkYXRhIGhhcyBiZWVuIHVwZGF0ZWQuXG4gICAqIEByZXR1cm5zIFRoZSBjdXJyZW50IHBvc2l0aW9uIGFjY2Vzc29yIHZlcnNpb25cbiAgICovXG4gIGdldCBwb3NpdGlvbkFjY2Vzc29yVmVyc2lvbigpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLl9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb247XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgYXhpcy1hbGlnbmVkIGJvdW5kaW5nIGJveCBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIFRoZSBBQUJCIGlzIGNhbGN1bGF0ZWQgZnJvbSBwb3NpdGlvbiBkYXRhIGFuZCBjYWNoZWQgdW50aWwgcG9zaXRpb25zIGNoYW5nZS5cbiAgICogQHJldHVybnMgVGhlIGJvdW5kaW5nIGJveCBjb250YWluaW5nIGFsbCB2ZXJ0aWNlc1xuICAgKi9cbiAgZ2V0IEFBQkIoKSB7XG4gICAgaWYgKHRoaXMuX19hYWJiLmlzVmFuaWxsYSgpIHx8IHRoaXMucG9zaXRpb25BY2Nlc3NvclZlcnNpb24gIT09IHRoaXMuX19sYXRlc3RQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbikge1xuICAgICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKSE7XG5cbiAgICAgIGNvbnN0IG1pbiA9IHBvc2l0aW9uQWNjZXNzb3IubWluIGFzIG51bWJlcltdO1xuICAgICAgdGhpcy5fX2FhYmIubWluUG9pbnQgPSBQcmltaXRpdmUuX190bXBWZWMzXzAuc2V0Q29tcG9uZW50cyhtaW5bMF0sIG1pblsxXSwgbWluWzJdKTtcbiAgICAgIGNvbnN0IG1heCA9IHBvc2l0aW9uQWNjZXNzb3IubWF4IGFzIG51bWJlcltdO1xuICAgICAgdGhpcy5fX2FhYmIubWF4UG9pbnQgPSBQcmltaXRpdmUuX190bXBWZWMzXzAuc2V0Q29tcG9uZW50cyhtYXhbMF0sIG1heFsxXSwgbWF4WzJdKTtcbiAgICAgIHRoaXMuX19sYXRlc3RQb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiA9IHBvc2l0aW9uQWNjZXNzb3IudmVyc2lvbjtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX2FhYmI7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBvciB1cGRhdGVzIGEgdmVydGV4IGF0dHJpYnV0ZSBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIHRoZSBhdHRyaWJ1dGUgZGF0YVxuICAgKiBAcGFyYW0gdmVydGV4U2VtYW50aWMgLSBUaGUgc2VtYW50aWMgbWVhbmluZyBvZiB0aGUgYXR0cmlidXRlXG4gICAqL1xuICBwcml2YXRlIF9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk6IHZvaWQge1xuICAgIGNvbnN0IG1lc2ggPSB0aGlzLl9fbWVzaDtcbiAgICBpZiAobWVzaCAhPSBudWxsKSB7XG4gICAgICBtZXNoLl9pbnZhbGlkYXRlTXVsdGlEcmF3U3RydWN0dXJlKCk7XG4gICAgfVxuICB9XG5cbiAgc2V0VmVydGV4QXR0cmlidXRlKGFjY2Vzc29yOiBBY2Nlc3NvciwgdmVydGV4U2VtYW50aWM6IFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZykge1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLnNldCh2ZXJ0ZXhTZW1hbnRpYywgYWNjZXNzb3IpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gICAgdGhpcy5fX2ludmFsaWRhdGVNdWx0aURyYXdHcm91cCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFJlbW92ZXMgdGhlIGluZGV4IGJ1ZmZlciBmcm9tIHRoaXMgcHJpbWl0aXZlLCBjb252ZXJ0aW5nIGl0IHRvIG5vbi1pbmRleGVkIHJlbmRlcmluZy5cbiAgICovXG4gIHJlbW92ZUluZGljZXMoKSB7XG4gICAgdGhpcy5fX29JbmRpY2VzID0gbmV3IE5vbmUoKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSBpbmRleCBidWZmZXIgZm9yIHRoaXMgcHJpbWl0aXZlLCBlbmFibGluZyBpbmRleGVkIHJlbmRlcmluZy5cbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgaW5kZXggZGF0YVxuICAgKi9cbiAgc2V0SW5kaWNlcyhhY2Nlc3NvcjogQWNjZXNzb3IpIHtcbiAgICB0aGlzLl9fb0luZGljZXMgPSBuZXcgU29tZShhY2Nlc3Nvcik7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBibGVuZCBzaGFwZSAobW9ycGgpIHRhcmdldHMgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBCbGVuZCBzaGFwZXMgYWxsb3cgdmVydGV4IGFuaW1hdGlvbiBieSBpbnRlcnBvbGF0aW5nIGJldHdlZW4gdGFyZ2V0IHBvc2l0aW9ucy5cbiAgICogQHBhcmFtIHRhcmdldHMgLSBBcnJheSBvZiBhdHRyaWJ1dGUgbWFwcyByZXByZXNlbnRpbmcgbW9ycGggdGFyZ2V0c1xuICAgKi9cbiAgc2V0QmxlbmRTaGFwZVRhcmdldHModGFyZ2V0czogQXJyYXk8QXR0cmlidXRlcz4pIHtcbiAgICBQcmltaXRpdmUuX19pZHhQcmltaXRpdmVVaWRIYXNNb3JwaC5zZXQoUHJpbWl0aXZlLl9fcHJpbWl0aXZlQ291bnRIYXNNb3JwaCwgdGhpcyk7XG4gICAgUHJpbWl0aXZlLl9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGguc2V0KHRoaXMuX19wcmltaXRpdmVVaWQsIFByaW1pdGl2ZS5fX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGgrKyk7XG5cbiAgICB0aGlzLl9fdGFyZ2V0cyA9IHRhcmdldHM7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICBzdGF0aWMgZ2V0TW9ycGhVbmlmb3JtRGF0YVRhcmdldE51bWJlcnMoKTogQ291bnRbXSB7XG4gICAgY29uc3QgdGFyZ2V0TnVtYmVyczogQ291bnRbXSA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlSGFzTW9ycGgoaSkhO1xuICAgICAgdGFyZ2V0TnVtYmVycy5wdXNoKHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCk7XG4gICAgfVxuXG4gICAgaWYgKHRhcmdldE51bWJlcnMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm4gWzBdO1xuICAgIH1cblxuICAgIHJldHVybiB0YXJnZXROdW1iZXJzO1xuICB9XG5cbiAgc3RhdGljIGdldE1vcnBoVW5pZm9ybURhdGFPZmZzZXRzKCk6IE9mZnNldFtdIHtcbiAgICBjb25zdCBvZmZzZXRzOiBPZmZzZXRbXSA9IFswXTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVDb3VudEhhc01vcnBoKCk7IGkrKykge1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gUHJpbWl0aXZlLmdldFByaW1pdGl2ZUhhc01vcnBoKGkpITtcbiAgICAgIG9mZnNldHMucHVzaChvZmZzZXRzW29mZnNldHMubGVuZ3RoIC0gMV0gKyBwcmltaXRpdmUudGFyZ2V0cy5sZW5ndGgpO1xuICAgIH1cblxuICAgIHJldHVybiBvZmZzZXRzO1xuICB9XG5cbiAgc3RhdGljIGdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19wcmltaXRpdmVDb3VudEhhc01vcnBoO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYSBjb3B5IG9mIHRoZSBibGVuZCBzaGFwZSB0YXJnZXRzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQSBjb3B5IG9mIHRoZSBtb3JwaCB0YXJnZXQgYXJyYXlcbiAgICovXG4gIGdldEJsZW5kU2hhcGVUYXJnZXRzKCkge1xuICAgIHJldHVybiB0aGlzLl9fdGFyZ2V0cy5jb25jYXQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBibGVuZCBzaGFwZSB0YXJnZXRzIGFycmF5LlxuICAgKiBAcmV0dXJucyBUaGUgYXJyYXkgb2YgbW9ycGggdGFyZ2V0IGF0dHJpYnV0ZXNcbiAgICovXG4gIGdldCB0YXJnZXRzKCk6IEFycmF5PEF0dHJpYnV0ZXM+IHtcbiAgICByZXR1cm4gdGhpcy5fX3RhcmdldHM7XG4gIH1cblxuICAvKipcbiAgICogQ2hlY2tzIGlmIHRoaXMgcHJpbWl0aXZlIHVzZXMgYmxlbmRpbmcgKHRyYW5zcGFyZW5jeSkgZm9yIHJlbmRlcmluZy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgbWF0ZXJpYWwgaGFzIGJsZW5kaW5nIGVuYWJsZWQsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaXNCbGVuZCgpIHtcbiAgICBpZiAodGhpcy5tYXRlcmlhbCA9PSBudWxsIHx8ICF0aGlzLm1hdGVyaWFsLmlzQmxlbmQoKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBwcmltaXRpdmUgaXMgb3BhcXVlIChub3QgdHJhbnNwYXJlbnQpLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBwcmltaXRpdmUgaXMgb3BhcXVlLCBmYWxzZSBpZiBpdCB1c2VzIGJsZW5kaW5nXG4gICAqL1xuICBpc09wYXF1ZSgpIHtcbiAgICByZXR1cm4gIXRoaXMuaXNCbGVuZCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgR1BVIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIFRoaXMgcHJlcGFyZXMgdGhlIHByaW1pdGl2ZSBmb3IgcmVuZGVyaW5nIGJ5IHVwbG9hZGluZyBkYXRhIHRvIHRoZSBHUFUuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYnVmZmVycyB3ZXJlIGNyZWF0ZWQsIGZhbHNlIGlmIHRoZXkgYWxyZWFkeSBleGlzdFxuICAgKi9cbiAgY3JlYXRlM0RBUElWZXJ0ZXhEYXRhKCkge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX3ZlcnRleEhhbmRsZXMgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgdGhpcy5fX3ZlcnRleEhhbmRsZXMgPSBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5jcmVhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcih0aGlzKTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgdGhlIEdQVSB2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMgd2l0aCBjdXJyZW50IGRhdGEuXG4gICAqIFVzZWQgd2hlbiB2ZXJ0ZXggZGF0YSBoYXMgYmVlbiBtb2RpZmllZCBhbmQgbmVlZHMgdG8gYmUgcmUtdXBsb2FkZWQuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgYnVmZmVycyB3ZXJlIHVwZGF0ZWQsIGZhbHNlIGlmIG5vIGJ1ZmZlcnMgZXhpc3RcbiAgICovXG4gIHVwZGF0ZTNEQVBJVmVydGV4RGF0YSgpIHtcbiAgICBpZiAodGhpcy5fX211bHRpRHJhd0dyb3VwICE9IG51bGwpIHtcbiAgICAgIC8vIFRoZSBtdWx0aS1kcmF3IGdyb3VwIG93bnMgdGhlIG1lcmdlZCBidWZmZXJzIGFuZCBpcyByZWJ1aWx0IGJ5IE11bHRpRHJhd1JlcG9zaXRvcnkuXG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgY29uc3QgdmVydGV4SGFuZGxlcyA9IHRoaXMuX192ZXJ0ZXhIYW5kbGVzIGFzIFZlcnRleEhhbmRsZXM7XG4gICAgaWYgKElzLm5vdC5leGlzdCh0aGlzLl9fdmVydGV4SGFuZGxlcykpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG5cbiAgICAvLyBUaGUgYXR0cmlidXRlcyBvciB0aGUgaW5kaWNlcyBjYW4gY2hhbmdlIGFmdGVyIHRoZSBHUFUgYnVmZmVycyB3ZXJlIGNyZWF0ZWQgKGZvclxuICAgIC8vIGV4YW1wbGUgd2hlbiBmYWNlIG5vcm1hbHMgYXJlIGFkZGVkIHRvIGEgbWVzaCB0aGF0IGFub3RoZXIgY29tcG9uZW50IGFscmVhZHkgbG9hZGVkKS5cbiAgICAvLyBUaGUgZXhpc3RpbmcgaGFuZGxlcyB0aGVuIGRlc2NyaWJlIGEgZGlmZmVyZW50IHZlcnRleCBsYXlvdXQsIHNvIHRoZSBidWZmZXJzIGhhdmUgdG9cbiAgICAvLyBiZSByZWNyZWF0ZWQgaW5zdGVhZCBvZiB1cGRhdGVkIHRocm91Z2ggdGhlIHN0YWxlIGhhbmRsZSBhcnJheS5cbiAgICBjb25zdCBhdHRyaWJ1dGVDb3VudENoYW5nZWQgPSB2ZXJ0ZXhIYW5kbGVzLnZib0hhbmRsZXMubGVuZ3RoICE9PSB0aGlzLmF0dHJpYnV0ZUFjY2Vzc29ycy5sZW5ndGg7XG4gICAgY29uc3QgaW5kaWNlc0NoYW5nZWQgPSBJcy5leGlzdCh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSkgIT09IHRoaXMuaGFzSW5kaWNlcygpO1xuICAgIGlmIChhdHRyaWJ1dGVDb3VudENoYW5nZWQgfHwgaW5kaWNlc0NoYW5nZWQpIHtcbiAgICAgIHRoaXMuZGVsZXRlM0RBUElWZXJ0ZXhEYXRhKCk7XG4gICAgICByZXR1cm4gdGhpcy5jcmVhdGUzREFQSVZlcnRleERhdGEoKTtcbiAgICB9XG5cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkudXBkYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIodGhpcywgdmVydGV4SGFuZGxlcyk7XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIHRoZSBHUFUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogRnJlZXMgR1BVIG1lbW9yeSB3aGVuIHRoZSBwcmltaXRpdmUgaXMgbm8gbG9uZ2VyIG5lZWRlZC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXJzIHdlcmUgZGVsZXRlZCwgZmFsc2UgaWYgbm8gYnVmZmVycyBleGlzdFxuICAgKi9cbiAgZGVsZXRlM0RBUElWZXJ0ZXhEYXRhKCkge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgLy8gVGhlIGdyb3VwIG93bnMgdGhlIHNoYXJlZCBHUFUgcmVzb3VyY2VzLlxuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBpZiAodGhpcy5fX3ZlcnRleEhhbmRsZXMgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeSA9IHRoaXMuX19lbmdpbmUuY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnk7XG4gICAgY2dBcGlSZXNvdXJjZVJlcG9zaXRvcnkuZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh0aGlzLl9fdmVydGV4SGFuZGxlcyk7XG4gICAgdGhpcy5fX3ZlcnRleEhhbmRsZXMgPSB1bmRlZmluZWQ7XG5cbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBHUFUgcmVzb3VyY2UgaGFuZGxlcyBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggaGFuZGxlcyBmb3IgR1BVIHJlc291cmNlcywgb3IgdW5kZWZpbmVkIGlmIG5vdCBjcmVhdGVkXG4gICAqL1xuICBnZXQgdmVydGV4SGFuZGxlcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ZlcnRleEhhbmRsZXM7XG4gIH1cblxuICAvKipcbiAgICogQ29udmVydHMgdGhpcyBpbmRleGVkIHByaW1pdGl2ZSB0byBub24taW5kZXhlZCBnZW9tZXRyeS5cbiAgICogRXhwYW5kcyB2ZXJ0ZXggZGF0YSBieSBkdXBsaWNhdGluZyB2ZXJ0aWNlcyBhY2NvcmRpbmcgdG8gaW5kaWNlcy5cbiAgICogVGhpcyBjYW4gaW5jcmVhc2UgbWVtb3J5IHVzYWdlIGJ1dCBzaW1wbGlmaWVzIHNvbWUgcmVuZGVyaW5nIG9wZXJhdGlvbnMuXG4gICAqL1xuICBjb252ZXJ0VG9VbmluZGV4ZWRHZW9tZXRyeSgpIHtcbiAgICBjb25zdCBpbmRleEFjY2Vzc29yID0gdGhpcy5pbmRpY2VzQWNjZXNzb3I7XG4gICAgaWYgKGluZGV4QWNjZXNzb3IgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGluZGljZXMgPSBpbmRleEFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKTtcblxuICAgIGxldCBidWZmZXJTaXplID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuYXR0cmlidXRlQWNjZXNzb3JzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBhY2Nlc3NvciA9IHRoaXMuYXR0cmlidXRlQWNjZXNzb3JzW2ldO1xuICAgICAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gYWNjZXNzb3IuY29tcG9zaXRpb25UeXBlO1xuICAgICAgbGV0IGNvbXBvc2l0aW9uTiA9IDA7XG4gICAgICBpZiAoY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSBDb21wb3NpdGlvblR5cGUuVmVjNC5pbmRleCkge1xuICAgICAgICBjb21wb3NpdGlvbk4gPSA0O1xuICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWMzLmluZGV4KSB7XG4gICAgICAgIGNvbXBvc2l0aW9uTiA9IDM7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzIuaW5kZXgpIHtcbiAgICAgICAgY29tcG9zaXRpb25OID0gMjtcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSBDb21wb3NpdGlvblR5cGUuU2NhbGFyLmluZGV4KSB7XG4gICAgICAgIGNvbXBvc2l0aW9uTiA9IDE7XG4gICAgICB9XG4gICAgICBidWZmZXJTaXplICs9IGluZGljZXMubGVuZ3RoICogY29tcG9zaXRpb25OICogNCAvKiBieXRlcyAqLztcbiAgICB9XG5cbiAgICBjb25zdCBidWZmZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuY3JlYXRlQnVmZmVyT25EZW1hbmQoQnVmZmVyVXNlLkNQVUdlbmVyaWMsIGJ1ZmZlclNpemUsIDQgLyogYnl0ZXMgKi8pO1xuICAgIGNvbnN0IGJ1ZmZlclZpZXcgPSBidWZmZXJcbiAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IGJ1ZmZlclNpemUsXG4gICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICB9KVxuICAgICAgLnVud3JhcEZvcmNlKCk7XG5cbiAgICBmb3IgKGNvbnN0IFtzZW1hbnRpYywgYWNjZXNzb3JPbGRdIG9mIHRoaXMuX19hdHRyaWJ1dGVzKSB7XG4gICAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBhY2Nlc3Nvck9sZC5jb21wb3NpdGlvblR5cGU7XG5cbiAgICAgIGNvbnN0IGFjY2Vzc29yTmV3OiBBY2Nlc3NvciA9IGJ1ZmZlclZpZXdcbiAgICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgICAgY29tcG9zaXRpb25UeXBlLFxuICAgICAgICAgIGNvbXBvbmVudFR5cGU6IGFjY2Vzc29yT2xkLmNvbXBvbmVudFR5cGUsXG4gICAgICAgICAgY291bnQ6IGluZGljZXMubGVuZ3RoLFxuICAgICAgICB9KVxuICAgICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbmRpY2VzLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgIGNvbnN0IGlkeCA9IGluZGljZXNbaV07XG4gICAgICAgIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWM0LmluZGV4KSB7XG4gICAgICAgICAgY29uc3QgdmVjNCA9IGFjY2Vzc29yT2xkLmdldFZlYzQoaWR4LCB7fSk7XG4gICAgICAgICAgYWNjZXNzb3JOZXcuc2V0VmVjNChpLCB2ZWM0LngsIHZlYzQueSwgdmVjNC56LCB2ZWM0LncsIHt9KTtcbiAgICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWMzLmluZGV4KSB7XG4gICAgICAgICAgY29uc3QgdmVjMyA9IGFjY2Vzc29yT2xkLmdldFZlYzMoaWR4LCB7fSk7XG4gICAgICAgICAgYWNjZXNzb3JOZXcuc2V0VmVjMyhpLCB2ZWMzLngsIHZlYzMueSwgdmVjMy56LCB7fSk7XG4gICAgICAgIH0gZWxzZSBpZiAoY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSBDb21wb3NpdGlvblR5cGUuVmVjMi5pbmRleCkge1xuICAgICAgICAgIGNvbnN0IHZlYzIgPSBhY2Nlc3Nvck9sZC5nZXRWZWMyKGlkeCwge30pO1xuICAgICAgICAgIGFjY2Vzc29yTmV3LnNldFZlYzIoaSwgdmVjMi54LCB2ZWMyLnksIHt9KTtcbiAgICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIuaW5kZXgpIHtcbiAgICAgICAgICBjb25zdCBzY2FsYXIgPSBhY2Nlc3Nvck9sZC5nZXRTY2FsYXIoaWR4LCB7fSk7XG4gICAgICAgICAgYWNjZXNzb3JOZXcuc2V0U2NhbGFyKGksIHNjYWxhciwge30pO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIHRoaXMuc2V0VmVydGV4QXR0cmlidXRlKGFjY2Vzc29yTmV3LCBzZW1hbnRpYyk7XG4gICAgfVxuXG4gICAgdGhpcy5yZW1vdmVJbmRpY2VzKCk7XG4gIH1cblxuICAvKipcbiAgICogUGVyZm9ybXMgcmF5IGNhc3RpbmcgYWdhaW5zdCB0aGlzIHByaW1pdGl2ZSdzIGdlb21ldHJ5LlxuICAgKiBUZXN0cyBpbnRlcnNlY3Rpb24gYmV0d2VlbiBhIHJheSBhbmQgdGhlIHRyaWFuZ2xlcyBvZiB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHBhcmFtIG9yaWdWZWMzIC0gVGhlIG9yaWdpbiBwb2ludCBvZiB0aGUgcmF5XG4gICAqIEBwYXJhbSBkaXJWZWMzIC0gVGhlIGRpcmVjdGlvbiB2ZWN0b3Igb2YgdGhlIHJheSAoc2hvdWxkIGJlIG5vcm1hbGl6ZWQpXG4gICAqIEBwYXJhbSBpc0Zyb250RmFjZVBpY2thYmxlIC0gV2hldGhlciBmcm9udC1mYWNpbmcgdHJpYW5nbGVzIGNhbiBiZSBoaXRcbiAgICogQHBhcmFtIGlzQmFja0ZhY2VQaWNrYWJsZSAtIFdoZXRoZXIgYmFjay1mYWNpbmcgdHJpYW5nbGVzIGNhbiBiZSBoaXRcbiAgICogQHBhcmFtIGRvdFRocmVzaG9sZCAtIFRocmVzaG9sZCBmb3IgZGV0ZXJtaW5pbmcgZnJvbnQvYmFjayBmYWNlIG9yaWVudGF0aW9uXG4gICAqIEBwYXJhbSBoYXNGYWNlTm9ybWFsIC0gV2hldGhlciB0byB1c2UgZmFjZSBub3JtYWxzIGZvciBjdWxsaW5nXG4gICAqIEByZXR1cm5zIFJheSBjYXN0aW5nIHJlc3VsdCB3aXRoIGludGVyc2VjdGlvbiBkYXRhIG9yIGZhaWx1cmUgaW5kaWNhdGlvblxuICAgKi9cbiAgY2FzdFJheShcbiAgICBvcmlnVmVjMzogSVZlY3RvcjMsXG4gICAgZGlyVmVjMzogSVZlY3RvcjMsXG4gICAgaXNGcm9udEZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBpc0JhY2tGYWNlUGlja2FibGU6IGJvb2xlYW4sXG4gICAgZG90VGhyZXNob2xkOiBudW1iZXIsXG4gICAgaGFzRmFjZU5vcm1hbDogYm9vbGVhblxuICApOiBSYXljYXN0UmVzdWx0RXgxIHtcbiAgICBsZXQgY3VycmVudFNob3J0ZXN0VCA9IE51bWJlci5NQVhfVkFMVUU7XG4gICAgbGV0IGluY3JlbWVudE51bSA9IDM7IC8vIGdsLlRSSUFOR0xFU1xuICAgIGlmICh0aGlzLl9fbW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwKSB7XG4gICAgICAvLyBnbC5UUklBTkdMRV9TVFJJUFxuICAgICAgaW5jcmVtZW50TnVtID0gMTtcbiAgICB9IGVsc2UgaWYgKHRoaXMuX19tb2RlID09PSBQcmltaXRpdmVNb2RlLlBvaW50cykge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgbGV0IF9oaXRQb3MwSW5kZXhCYXNlID0gMDtcbiAgICBsZXQgX2hpdFBvczFJbmRleEJhc2UgPSAwO1xuICAgIGxldCBfaGl0UG9zMkluZGV4QmFzZSA9IDA7XG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcbiAgICBpZiAodGhpcy5oYXNJbmRpY2VzKCkpIHtcbiAgICAgIGNvbnN0IGluZGljZXMgPSB0aGlzLl9fb0luZGljZXMudW53cmFwRm9yY2UoKTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgaW5kaWNlcy5lbGVtZW50Q291bnQgLSAyOyBpKyspIHtcbiAgICAgICAgY29uc3QgaiA9IGkgKiBpbmNyZW1lbnROdW07XG4gICAgICAgIGlmIChqICsgMiA+IGluZGljZXMuZWxlbWVudENvdW50IC0gMSkge1xuICAgICAgICAgIC8vIGdsLlRSSUFOR0xFU1xuICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IHBvczBJbmRleEJhc2UgPSBpbmRpY2VzLmdldFNjYWxhcihqLCB7fSk7XG4gICAgICAgIGNvbnN0IHBvczFJbmRleEJhc2UgPSBpbmRpY2VzLmdldFNjYWxhcihqICsgMSwge30pO1xuICAgICAgICBjb25zdCBwb3MySW5kZXhCYXNlID0gaW5kaWNlcy5nZXRTY2FsYXIoaiArIDIsIHt9KTtcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy5fX2Nhc3RSYXlJbm5lclRvbWFzTW9sbGVyKFxuICAgICAgICAgIG9yaWdWZWMzLFxuICAgICAgICAgIGRpclZlYzMsXG4gICAgICAgICAgaSxcbiAgICAgICAgICBwb3MwSW5kZXhCYXNlLFxuICAgICAgICAgIHBvczFJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMkluZGV4QmFzZSxcbiAgICAgICAgICBpc0Zyb250RmFjZVBpY2thYmxlLFxuICAgICAgICAgIGlzQmFja0ZhY2VQaWNrYWJsZSxcbiAgICAgICAgICBkb3RUaHJlc2hvbGQsXG4gICAgICAgICAgaGFzRmFjZU5vcm1hbFxuICAgICAgICApO1xuICAgICAgICBpZiAoSXMuZmFsc2UocmVzdWx0KSB8fCBJcy5ub3QuZXhpc3QocmVzdWx0LmRhdGEpKSB7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgaWYgKHJlc3VsdC5kYXRhLnQgPCBjdXJyZW50U2hvcnRlc3RUKSB7XG4gICAgICAgICAgICBjdXJyZW50U2hvcnRlc3RUID0gcmVzdWx0LmRhdGEudDtcbiAgICAgICAgICAgIHUgPSByZXN1bHQuZGF0YS51O1xuICAgICAgICAgICAgdiA9IHJlc3VsdC5kYXRhLnY7XG4gICAgICAgICAgICBfaGl0UG9zMEluZGV4QmFzZSA9IHBvczBJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMUluZGV4QmFzZSA9IHBvczFJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMkluZGV4QmFzZSA9IHBvczJJbmRleEJhc2U7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGxldCBlbGVtZW50Q291bnQgPSAwO1xuICAgICAgZm9yIChjb25zdCBhY2Nlc3NvciBvZiB0aGlzLl9fYXR0cmlidXRlcy52YWx1ZXMoKSkge1xuICAgICAgICBlbGVtZW50Q291bnQgPSBhY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgICAgIGJyZWFrO1xuICAgICAgfVxuXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSArIDIgPCBlbGVtZW50Q291bnQ7IGkgKz0gaW5jcmVtZW50TnVtKSB7XG4gICAgICAgIGNvbnN0IHBvczBJbmRleEJhc2UgPSBpO1xuICAgICAgICBjb25zdCBwb3MxSW5kZXhCYXNlID0gaSArIDE7XG4gICAgICAgIGNvbnN0IHBvczJJbmRleEJhc2UgPSBpICsgMjtcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gdGhpcy5fX2Nhc3RSYXlJbm5lclRvbWFzTW9sbGVyKFxuICAgICAgICAgIG9yaWdWZWMzLFxuICAgICAgICAgIGRpclZlYzMsXG4gICAgICAgICAgaSxcbiAgICAgICAgICBwb3MwSW5kZXhCYXNlLFxuICAgICAgICAgIHBvczFJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMkluZGV4QmFzZSxcbiAgICAgICAgICBpc0Zyb250RmFjZVBpY2thYmxlLFxuICAgICAgICAgIGlzQmFja0ZhY2VQaWNrYWJsZSxcbiAgICAgICAgICBkb3RUaHJlc2hvbGQsXG4gICAgICAgICAgaGFzRmFjZU5vcm1hbFxuICAgICAgICApO1xuICAgICAgICBpZiAocmVzdWx0LnJlc3VsdCAmJiBJcy5kZWZpbmVkKHJlc3VsdC5kYXRhKSkge1xuICAgICAgICAgIGNvbnN0IHQgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICAgIGlmICh0IDwgY3VycmVudFNob3J0ZXN0VCkge1xuICAgICAgICAgICAgY3VycmVudFNob3J0ZXN0VCA9IHQ7XG4gICAgICAgICAgICB1ID0gcmVzdWx0LmRhdGEudTtcbiAgICAgICAgICAgIHYgPSByZXN1bHQuZGF0YS52O1xuICAgICAgICAgICAgX2hpdFBvczBJbmRleEJhc2UgPSBwb3MwSW5kZXhCYXNlO1xuICAgICAgICAgICAgX2hpdFBvczFJbmRleEJhc2UgPSBwb3MxSW5kZXhCYXNlO1xuICAgICAgICAgICAgX2hpdFBvczJJbmRleEJhc2UgPSBwb3MySW5kZXhCYXNlO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIGlmIChjdXJyZW50U2hvcnRlc3RUID09PSBOdW1iZXIuTUFYX1ZBTFVFKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG4gICAgY29uc3QgY3VycmVudFNob3J0ZXN0SW50ZXJzZWN0ZWRQb3NWZWMzID0gVmVjdG9yMy5mcm9tQ29weTMoXG4gICAgICBkaXJWZWMzLnggKiBjdXJyZW50U2hvcnRlc3RUICsgb3JpZ1ZlYzMueCxcbiAgICAgIGRpclZlYzMueSAqIGN1cnJlbnRTaG9ydGVzdFQgKyBvcmlnVmVjMy55LFxuICAgICAgZGlyVmVjMy56ICogY3VycmVudFNob3J0ZXN0VCArIG9yaWdWZWMzLnpcbiAgICApO1xuICAgIHJldHVybiB7XG4gICAgICByZXN1bHQ6IHRydWUsXG4gICAgICBkYXRhOiB7XG4gICAgICAgIHQ6IGN1cnJlbnRTaG9ydGVzdFQsXG4gICAgICAgIHUsXG4gICAgICAgIHYsXG4gICAgICAgIHBvc2l0aW9uOiBjdXJyZW50U2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMsXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgcmF5LXRyaWFuZ2xlIGludGVyc2VjdGlvbiB0ZXN0IHVzaW5nIFRvbWFzIE1cdTAwRjZsbGVyIGFsZ29yaXRobS5cbiAgICogQHBhcmFtIG9yaWdWZWMzIC0gUmF5IG9yaWdpblxuICAgKiBAcGFyYW0gZGlyVmVjMyAtIFJheSBkaXJlY3Rpb25cbiAgICogQHBhcmFtIGkgLSBUcmlhbmdsZSBpbmRleFxuICAgKiBAcGFyYW0gcG9zMEluZGV4QmFzZSAtIEZpcnN0IHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMUluZGV4QmFzZSAtIFNlY29uZCB2ZXJ0ZXggaW5kZXhcbiAgICogQHBhcmFtIHBvczJJbmRleEJhc2UgLSBUaGlyZCB2ZXJ0ZXggaW5kZXhcbiAgICogQHBhcmFtIGlzRnJvbnRGYWNlUGlja2FibGUgLSBXaGV0aGVyIGZyb250IGZhY2VzIGFyZSBwaWNrYWJsZVxuICAgKiBAcGFyYW0gaXNCYWNrRmFjZVBpY2thYmxlIC0gV2hldGhlciBiYWNrIGZhY2VzIGFyZSBwaWNrYWJsZVxuICAgKiBAcGFyYW0gZG90VGhyZXNob2xkIC0gTm9ybWFsIGRvdCBwcm9kdWN0IHRocmVzaG9sZFxuICAgKiBAcGFyYW0gaGFzRmFjZU5vcm1hbCAtIFdoZXRoZXIgdG8gdXNlIGZhY2Ugbm9ybWFsc1xuICAgKiBAcmV0dXJucyBJbnRlcnNlY3Rpb24gcmVzdWx0IHdpdGggYmFyeWNlbnRyaWMgY29vcmRpbmF0ZXNcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jYXN0UmF5SW5uZXJUb21hc01vbGxlcihcbiAgICBvcmlnVmVjMzogSVZlY3RvcjMsXG4gICAgZGlyVmVjMzogSVZlY3RvcjMsXG4gICAgaTogSW5kZXgsXG4gICAgcG9zMEluZGV4QmFzZTogSW5kZXgsXG4gICAgcG9zMUluZGV4QmFzZTogSW5kZXgsXG4gICAgcG9zMkluZGV4QmFzZTogSW5kZXgsXG4gICAgaXNGcm9udEZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBpc0JhY2tGYWNlUGlja2FibGU6IGJvb2xlYW4sXG4gICAgZG90VGhyZXNob2xkOiBudW1iZXIsXG4gICAgaGFzRmFjZU5vcm1hbDogYm9vbGVhblxuICApOiBSYXljYXN0UmVzdWx0IHtcbiAgICBpZiAoaGFzRmFjZU5vcm1hbCkge1xuICAgICAgY29uc3Qgbm9ybWFsQWNjZXNzb3IgPSB0aGlzLl9fYXR0cmlidXRlcy5nZXQoVmVydGV4QXR0cmlidXRlLk5vcm1hbC5YWVopO1xuICAgICAgaWYgKG5vcm1hbEFjY2Vzc29yKSB7XG4gICAgICAgIGNvbnN0IG5vcm1hbCA9IG5vcm1hbEFjY2Vzc29yLmdldFZlYzMoaSwge30pO1xuICAgICAgICBpZiAobm9ybWFsLmRvdChkaXJWZWMzKSA8IGRvdFRocmVzaG9sZCAmJiAhaXNGcm9udEZhY2VQaWNrYWJsZSkge1xuICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG5vcm1hbC5kb3QoZGlyVmVjMykgPiAtZG90VGhyZXNob2xkICYmICFpc0JhY2tGYWNlUGlja2FibGUpIHtcbiAgICAgICAgICByZXR1cm4ge1xuICAgICAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKSE7XG4gICAgY29uc3QgcG9zMFZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMEluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczFWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczFJbmRleEJhc2UsIHt9KTtcbiAgICBjb25zdCBwb3MyVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MySW5kZXhCYXNlLCB7fSk7XG5cbiAgICBjb25zdCBlMSA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgICBjb25zdCBlMiA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgICBjb25zdCBwdmVjID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIGNvbnN0IHR2ZWMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gICAgY29uc3QgcXZlYyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICAgIGxldCB1ID0gMDtcbiAgICBsZXQgdiA9IDA7XG5cbiAgICBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKHBvczFWZWMzLCBwb3MwVmVjMywgZTEpO1xuICAgIE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8ocG9zMlZlYzMsIHBvczBWZWMzLCBlMik7XG5cbiAgICBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKGRpclZlYzMsIGUyLCBwdmVjKTtcbiAgICBjb25zdCBkZXQgPSBWZWN0b3IzLmRvdChlMSwgcHZlYyk7XG5cbiAgICBpZiAoZGV0ID4gMC4wMDAxKSB7XG4gICAgICBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKG9yaWdWZWMzLCBwb3MwVmVjMywgdHZlYyk7XG4gICAgICB1ID0gVmVjdG9yMy5kb3QodHZlYywgcHZlYyk7XG4gICAgICBpZiAodSA8IDAuMCB8fCB1ID4gZGV0KSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8odHZlYywgZTEsIHF2ZWMpO1xuICAgICAgdiA9IFZlY3RvcjMuZG90KGRpclZlYzMsIHF2ZWMpO1xuICAgICAgaWYgKHYgPCAwLjAgfHwgdSArIHYgPiBkZXQpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICB9O1xuICAgICAgfVxuICAgIH0gZWxzZSBpZiAoZGV0IDwgLTAuMDAwMSkge1xuICAgICAgTXV0YWJsZVZlY3RvcjMuc3VidHJhY3RUbyhvcmlnVmVjMywgcG9zMFZlYzMsIHR2ZWMpO1xuICAgICAgdSA9IFZlY3RvcjMuZG90KHR2ZWMsIHB2ZWMpO1xuICAgICAgaWYgKHUgPiAwLjAgfHwgdSA8IGRldCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgICBNdXRhYmxlVmVjdG9yMy5jcm9zc1RvKHR2ZWMsIGUxLCBxdmVjKTtcbiAgICAgIHYgPSBWZWN0b3IzLmRvdChkaXJWZWMzLCBxdmVjKTtcbiAgICAgIGlmICh2ID4gMC4wIHx8IHUgKyB2IDwgZGV0KSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgcmV0dXJuIHtcbiAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgY29uc3QgaW52X2RldCA9IDEuMCAvIGRldDtcblxuICAgIGxldCB0ID0gVmVjdG9yMy5kb3QoZTIsIHF2ZWMpO1xuICAgIHQgKj0gaW52X2RldDtcbiAgICB1ICo9IGludl9kZXQ7XG4gICAgdiAqPSBpbnZfZGV0O1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3VsdDogdHJ1ZSxcbiAgICAgIGRhdGE6IHtcbiAgICAgICAgdCxcbiAgICAgICAgdSxcbiAgICAgICAgdixcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSBub3JtYWwgdmVjdG9yIGZyb20gVVYgY29vcmRpbmF0ZXNcbiAgICogQHBhcmFtIHBvczBJbmRleEJhc2UgSW5kZXggb2YgZmlyc3QgcG9zaXRpb25cbiAgICogQHBhcmFtIHBvczFJbmRleEJhc2UgSW5kZXggb2Ygc2Vjb25kIHBvc2l0aW9uXG4gICAqIEBwYXJhbSBwb3MySW5kZXhCYXNlIEluZGV4IG9mIHRoaXJkIHBvc2l0aW9uXG4gICAqIEBwYXJhbSB1IFUgY29vcmRpbmF0ZVxuICAgKiBAcGFyYW0gdiBWIGNvb3JkaW5hdGVcbiAgICogQHJldHVybnMgVGhlIGNhbGN1bGF0ZWQgbm9ybWFsIHZlY3RvclxuICAgKi9cbiAgcHJpdmF0ZSBfX2NhbGNOb3JtYWxGcm9tVVYoXG4gICAgcG9zMEluZGV4QmFzZTogSW5kZXgsXG4gICAgcG9zMUluZGV4QmFzZTogSW5kZXgsXG4gICAgcG9zMkluZGV4QmFzZTogSW5kZXgsXG4gICAgdTogbnVtYmVyLFxuICAgIHY6IG51bWJlclxuICApOiBJVmVjdG9yMyB7XG4gICAgY29uc3QgZkRhdCA9IDEuMCAtIHUgLSB2O1xuXG4gICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKSE7XG4gICAgY29uc3QgcG9zMFZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMEluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczFWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczFJbmRleEJhc2UsIHt9KTtcbiAgICBjb25zdCBwb3MyVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MySW5kZXhCYXNlLCB7fSk7XG5cbiAgICBjb25zdCBwb3MwID0gVmVjdG9yMy5tdWx0aXBseShwb3MwVmVjMywgZkRhdCk7XG4gICAgY29uc3QgcG9zMSA9IFZlY3RvcjMubXVsdGlwbHkocG9zMVZlYzMsIHUpO1xuICAgIGNvbnN0IHBvczIgPSBWZWN0b3IzLm11bHRpcGx5KHBvczJWZWMzLCB2KTtcbiAgICBjb25zdCBpbnRlcnNlY3RlZFBvc1ZlYzMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCkuYWRkKHBvczApLmFkZChwb3MxKS5hZGQocG9zMik7XG4gICAgcmV0dXJuIGludGVyc2VjdGVkUG9zVmVjMztcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUVBLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsaUJBQWlCO0FBQzFCLFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQWlEO0FBQzFELFNBQVMscUJBQTZDO0FBQ3RELFNBQVMsdUJBQWtFO0FBQzNFLFNBQVMsaUNBQWlDO0FBRTFDLFNBQVMsWUFBWTtBQUVyQixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGVBQWU7QUFFeEIsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxVQUFVO0FBQ25CLFNBQVMsTUFBbUIsWUFBWTtBQUN4QyxTQUFTLG1CQUFtQjtBQUk1QjtBQUFBLEVBR0U7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FLSztBQW9CQSxJQUFNLGFBQU4sTUFBTSxtQkFBa0IsU0FBUztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFzQ3RDLFlBQVksUUFBZ0I7QUFDMUIsVUFBTTtBQXJDUixTQUFRQSxLQUE0QixjQUFjO0FBR2xELFNBQVFDLEtBQTRDLG9CQUFJLElBQUk7QUFDNUQsU0FBUUMsS0FBdUI7QUFFL0IsU0FBUUMsS0FBMkIsb0JBQUksSUFBSTtBQUMzQyxTQUFRQyxLQUErQixJQUFJLEtBQUs7QUFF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O0FBQUEsTUFDRjtBQUFBLElBQ0Y7QUFBQSxFQUNGO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFXUXdCLEdBQ04sZUFDQSxlQUNBLGVBQ0EsR0FDQSxHQUNVO0FBQ1YsVUFBTSxPQUFPLElBQU0sSUFBSTtBQUV2QixVQUFNLG1CQUFtQixLQUFLeEIsR0FBYSxJQUFJLGdCQUFnQixTQUFTLEdBQUc7QUFDM0UsVUFBTSxXQUFXLGlCQUFpQixRQUFRLGVBQWUsQ0FBQyxDQUFDO0FBQzNELFVBQU0sV0FBVyxpQkFBaUIsUUFBUSxlQUFlLENBQUMsQ0FBQztBQUMzRCxVQUFNLFdBQVcsaUJBQWlCLFFBQVEsZUFBZSxDQUFDLENBQUM7QUFFM0QsVUFBTSxPQUFPLFFBQVEsU0FBUyxVQUFVLElBQUk7QUFDNUMsVUFBTSxPQUFPLFFBQVEsU0FBUyxVQUFVLENBQUM7QUFDekMsVUFBTSxPQUFPLFFBQVEsU0FBUyxVQUFVLENBQUM7QUFDekMsVUFBTSxxQkFBcUIsZUFBZSxLQUFLLEVBQUUsSUFBSSxJQUFJLEVBQUUsSUFBSSxJQUFJLEVBQUUsSUFBSSxJQUFJO0FBQzdFLFdBQU87QUFBQSxFQUNUO0FBQ0Y7QUF4dUNhLFdBVUlvQixLQUEwQjtBQVY5QixXQWtCSUQsS0FBcUMsQ0FBQztBQWxCMUMsV0FzQklMLEtBQXNELG9CQUFJLElBQUk7QUF0QmxFLFdBdUJJQyxLQUFtRCxvQkFBSSxJQUFJO0FBdkIvRCxXQXdCSU8sS0FBMkI7QUF4Qi9CLFdBMEJJRCxLQUE4QixlQUFlLEtBQUs7QUExQnRELFdBOEJJTCxLQUF1QjtBQTlCakMsSUFBTSxZQUFOOyIsCiAgIm5hbWVzIjogWyJfX21vZGUiLCAiX19tYXRlcmlhbFZhcmlhbnRzIiwgIl9fY3VycmVudFZhcmlhbnROYW1lIiwgIl9fYXR0cmlidXRlcyIsICJfX29JbmRpY2VzIiwgIl9fcHJpbWl0aXZlVWlkIiwgIl9fYWFiYiIsICJfX3RhcmdldHMiLCAiX19tdWx0aURyYXdFbnRyeUluZGV4IiwgIl9fbGF0ZXN0UG9zaXRpb25BY2Nlc3NvclZlcnNpb24iLCAiX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiIsICJfX2ZpbmdlclByaW50IiwgIl9fZW5naW5lIiwgIl9fZGVmYXVsdE1hdGVyaWFsIiwgIl9fbWF0ZXJpYWwiLCAiX19tdWx0aURyYXdHcm91cCIsICJfX3ZlcnRleEhhbmRsZXMiLCAiX19wcmltaXRpdmVVaWRJZHhIYXNNb3JwaCIsICJfX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoIiwgIl9fdmFyaWFudFVwZGF0ZUNvdW50IiwgIl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwIiwgIl9fbWVzaCIsICJfX3ByaW1pdGl2ZXMiLCAiX19wcmltaXRpdmVDb3VudCIsICJfX3RtcFZlYzNfMCIsICJfX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGgiLCAiX19jYXN0UmF5SW5uZXJUb21hc01vbGxlciIsICJfX2NhbGNOb3JtYWxGcm9tVVYiXQp9Cg==
