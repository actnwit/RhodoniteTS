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
    this.Fl = PrimitiveMode.Unknown;
    this.Il = /* @__PURE__ */ new Map();
    this.Yl = "";
    this.Bl = /* @__PURE__ */ new Map();
    this.Dl = new None();
    this.Jl = -1;
    // start ID from zero
    this.Ll = new AABB();
    this.Nl = [];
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
    return this.Pl;
  }
  /**
   * Registers a material variant for this primitive with a specific name.
   * Material variants allow switching between different materials at runtime.
   * @param variantName - The unique name for this material variant
   * @param material - The material to associate with the variant name
   */
  setMaterialVariant(variantName, material) {
    this.Il.set(variantName, material);
    _Primitive.Pl++;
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
      _Primitive.Pl++;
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
    const mask = (1 << length) - 1;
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
    _Primitive.Sl.set(_Primitive.Ol, this);
    _Primitive.Rl.set(this.Jl, _Primitive.Ol++);
    this.Nl = targets;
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
    return this.Ol;
  }
  /**
   * Gets a copy of the blend shape targets for this primitive.
   * @returns A copy of the morph target array
   */
  getBlendShapeTargets() {
    return this.Nl.concat();
  }
  /**
   * Gets the blend shape targets array.
   * @returns The array of morph target attributes
   */
  get targets() {
    return this.Nl;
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
_Primitive.Rl = /* @__PURE__ */ new Map();
_Primitive.Sl = /* @__PURE__ */ new Map();
_Primitive.Ol = 0;
_Primitive.ta = MutableVector3.zero();
_Primitive.Pl = 0;
var Primitive = _Primitive;
export {
  Primitive
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZ2VvbWV0cnkvUHJpbWl0aXZlLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJpbXBvcnQgdHlwZSB7IENvdW50LCBJbmRleCwgT2Zmc2V0LCBQcmltaXRpdmVVSUQsIFR5cGVkQXJyYXkgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgdHlwZSB7IE11bHRpRHJhd0VudHJ5LCBNdWx0aURyYXdHcm91cCB9IGZyb20gJy4uLy4uL3dlYmdsL2RyYXcvTXVsdGlEcmF3JztcbmltcG9ydCB7IFJuT2JqZWN0IH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBCdWZmZXJVc2UgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9CdWZmZXJVc2UnO1xuaW1wb3J0IHsgQ29tcG9uZW50VHlwZSwgdHlwZSBDb21wb25lbnRUeXBlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvbmVudFR5cGUnO1xuaW1wb3J0IHsgQ29tcG9zaXRpb25UeXBlLCB0eXBlIENvbXBvc2l0aW9uVHlwZUVudW0gfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSwgdHlwZSBQcmltaXRpdmVNb2RlRW51bSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgVmVydGV4QXR0cmlidXRlLCB0eXBlIFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZyB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ZlcnRleEF0dHJpYnV0ZSc7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgQUFCQiB9IGZyb20gJy4uL21hdGgvQUFCQic7XG5pbXBvcnQgdHlwZSB7IElWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9JVmVjdG9yJztcbmltcG9ydCB7IE11dGFibGVWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9NdXRhYmxlVmVjdG9yMyc7XG5pbXBvcnQgeyBWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IzJztcbmltcG9ydCB0eXBlIHsgQWNjZXNzb3IgfSBmcm9tICcuLi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBOb25lLCB0eXBlIE9wdGlvbiwgU29tZSB9IGZyb20gJy4uL21pc2MvT3B0aW9uJztcbmltcG9ydCB7IFJuRXhjZXB0aW9uIH0gZnJvbSAnLi4vbWlzYy9SbkV4Y2VwdGlvbic7XG5pbXBvcnQgdHlwZSB7IFZlcnRleEhhbmRsZXMgfSBmcm9tICcuLi9yZW5kZXJlci9DR0FQSVJlc291cmNlUmVwb3NpdG9yeSc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBNZXNoIH0gZnJvbSAnLi9NZXNoJztcbmltcG9ydCB7XG4gIHR5cGUgSU1lc2gsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRMZW5ndGhfTWF0ZXJpYWwsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1ByaW1pdGl2ZVR5cGUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9UcmFuc2x1Y2VuY3lUeXBlLFxuICBQcmltaXRpdmVTb3J0S2V5X0JpdE9mZnNldF9NYXRlcmlhbCxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUHJpbWl0aXZlVHlwZSxcbiAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUmVuZGVyUXVldWUsXG4gIFByaW1pdGl2ZVNvcnRLZXlfQml0T2Zmc2V0X1RyYW5zbHVjZW5jeVR5cGUsXG4gIHR5cGUgUHJpbWl0aXZlU29ydEtleUxlbmd0aCxcbiAgdHlwZSBQcmltaXRpdmVTb3J0S2V5T2Zmc2V0LFxuICB0eXBlIFJheWNhc3RSZXN1bHQsXG4gIHR5cGUgUmF5Y2FzdFJlc3VsdEV4MSxcbn0gZnJvbSAnLi90eXBlcy9HZW9tZXRyeVR5cGVzJztcblxuZXhwb3J0IHR5cGUgQXR0cmlidXRlcyA9IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPjtcblxuZXhwb3J0IGludGVyZmFjZSBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIC8qKiBhdHRhY2ggYSByaG9kb25pdGUgbWF0ZXJpYWwgdG8gdGhpcyBwbGFuZSh0aGUgZGVmYXVsdCBtYXRlcmlhbCBpcyB0aGUgY2xhc3NpY1ViZXJNYXRlcmlhbCAqL1xuICBtYXRlcmlhbD86IE1hdGVyaWFsO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFByaW1pdGl2ZURlc2NyaXB0b3IgZXh0ZW5kcyBJQW55UHJpbWl0aXZlRGVzY3JpcHRvciB7XG4gIGF0dHJpYnV0ZXM6IFR5cGVkQXJyYXlbXTtcbiAgYXR0cmlidXRlU2VtYW50aWNzOiBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmdbXTtcbiAgcHJpbWl0aXZlTW9kZTogUHJpbWl0aXZlTW9kZUVudW07XG4gIGluZGljZXM/OiBUeXBlZEFycmF5O1xufVxuXG4vKipcbiAqIFJlcHJlc2VudHMgYSBnZW9tZXRyaWMgcHJpbWl0aXZlIHdpdGggdmVydGV4IGF0dHJpYnV0ZXMsIG1hdGVyaWFscywgYW5kIHJlbmRlcmluZyBkYXRhLlxuICogQSBwcmltaXRpdmUgaXMgdGhlIGJhc2ljIGJ1aWxkaW5nIGJsb2NrIGZvciByZW5kZXJpbmcgM0QgZ2VvbWV0cnkuXG4gKi9cbmV4cG9ydCBjbGFzcyBQcmltaXRpdmUgZXh0ZW5kcyBSbk9iamVjdCB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX21vZGU6IFByaW1pdGl2ZU1vZGVFbnVtID0gUHJpbWl0aXZlTW9kZS5Vbmtub3duO1xuICBwcml2YXRlIHN0YXRpYyBfX2RlZmF1bHRNYXRlcmlhbD86IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWw6IE1hdGVyaWFsO1xuICBwcml2YXRlIF9fbWF0ZXJpYWxWYXJpYW50czogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fY3VycmVudFZhcmlhbnROYW1lID0gJyc7XG4gIHB1YmxpYyBfcHJldk1hdGVyaWFsOiBXZWFrUmVmPE1hdGVyaWFsPjtcbiAgcHJpdmF0ZSBfX2F0dHJpYnV0ZXM6IEF0dHJpYnV0ZXMgPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19vSW5kaWNlczogT3B0aW9uPEFjY2Vzc29yPiA9IG5ldyBOb25lKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlQ291bnQ6IENvdW50ID0gMDtcbiAgcHJpdmF0ZSBfX3ByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEID0gLTE7IC8vIHN0YXJ0IElEIGZyb20gemVyb1xuICBwcml2YXRlIF9fYWFiYiA9IG5ldyBBQUJCKCk7XG4gIHByaXZhdGUgX190YXJnZXRzOiBBcnJheTxBdHRyaWJ1dGVzPiA9IFtdO1xuICBwcml2YXRlIF9fdmVydGV4SGFuZGxlcz86IFZlcnRleEhhbmRsZXM7XG4gIHByaXZhdGUgX19tZXNoPzogTWVzaDtcbiAgcHJpdmF0ZSBfX211bHRpRHJhd0dyb3VwPzogTXVsdGlEcmF3R3JvdXA7XG4gIHByaXZhdGUgX19tdWx0aURyYXdFbnRyeUluZGV4ID0gLTE7XG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlczogV2Vha1JlZjxQcmltaXRpdmU+W10gPSBbXTtcbiAgcHVibGljIF9zb3J0a2V5OiBQcmltaXRpdmVTb3J0S2V5ID0gMDtcbiAgcHVibGljIF92aWV3RGVwdGggPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGg6IE1hcDxQcmltaXRpdmVVSUQsIEluZGV4PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19pZHhQcmltaXRpdmVVaWRIYXNNb3JwaDogTWFwPEluZGV4LCBQcmltaXRpdmU+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGggPSAwO1xuXG4gIHByaXZhdGUgc3RhdGljIF9fdG1wVmVjM18wOiBNdXRhYmxlVmVjdG9yMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcblxuICBwcml2YXRlIF9fbGF0ZXN0UG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIF9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb24gPSAwO1xuICBwcml2YXRlIHN0YXRpYyBfX3ZhcmlhbnRVcGRhdGVDb3VudCA9IDA7XG5cbiAgcHJpdmF0ZSBfX2ZpbmdlclByaW50ID0gJyc7XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgUHJpbWl0aXZlIGluc3RhbmNlLlxuICAgKiBJbml0aWFsaXplcyB0aGUgcHJpbWl0aXZlIHdpdGggYSBkZWZhdWx0IG1hdGVyaWFsIGlmIG5vbmUgZXhpc3RzLlxuICAgKi9cbiAgY29uc3RydWN0b3IoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBzdXBlcigpO1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gICAgaWYgKFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICBQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwgPSBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgaXNTa2lubmluZzogdHJ1ZSxcbiAgICAgICAgaXNMaWdodGluZzogdHJ1ZSxcbiAgICAgIH0pO1xuICAgIH1cblxuICAgIHRoaXMuX19tYXRlcmlhbCA9IFByaW1pdGl2ZS5fX2RlZmF1bHRNYXRlcmlhbDtcbiAgICB0aGlzLl9wcmV2TWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihQcmltaXRpdmUuX19kZWZhdWx0TWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgYSB1bmlxdWUgZmluZ2VycHJpbnQgc3RyaW5nIGZvciB0aGUgcHJpbWl0aXZlIGJhc2VkIG9uIGl0cyBwcm9wZXJ0aWVzLlxuICAgKiBUaGUgZmluZ2VycHJpbnQgaW5jbHVkZXMgbW9kZSwgaW5kaWNlcywgdGFyZ2V0cywgYW5kIGF0dHJpYnV0ZXMgY29uZmlndXJhdGlvbi5cbiAgICogVGhpcyBpcyB1c2VkIGZvciBlZmZpY2llbnQgcHJpbWl0aXZlIGNvbXBhcmlzb24gYW5kIGNhY2hpbmcuXG4gICAqL1xuICBjYWxjRmluZ2VyUHJpbnQoKSB7XG4gICAgbGV0IHN0ciA9ICcnO1xuICAgIHN0ciArPSB0aGlzLl9fbW9kZS5pbmRleDtcbiAgICBpZiAodGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICBzdHIgKz0gdGhpcy5nZXRSZW5kZXJJbmRleEJpdFNpemUoKTtcbiAgICB9XG4gICAgc3RyICs9IHRoaXMudGFyZ2V0cy5sZW5ndGg7XG4gICAgc3RyICs9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVJZHhIYXNNb3JwaCh0aGlzLl9fcHJpbWl0aXZlVWlkKTtcbiAgICBmb3IgKGNvbnN0IFtzZW1hbnRpYywgYWNjZXNzb3JdIG9mIHRoaXMuX19hdHRyaWJ1dGVzKSB7XG4gICAgICBzdHIgKz0gc2VtYW50aWM7XG4gICAgICBzdHIgKz0gYWNjZXNzb3IuY29tcG9uZW50VHlwZS53ZWJncHUgKyBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGUud2ViZ3B1O1xuICAgICAgc3RyICs9IGFjY2Vzc29yLmFjdHVhbEJ5dGVTdHJpZGU7XG4gICAgfVxuXG4gICAgdGhpcy5fX2ZpbmdlclByaW50ID0gc3RyO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGNhY2hlZCBmaW5nZXJwcmludCBzdHJpbmcgb2YgdGhlIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIGZpbmdlcnByaW50IHN0cmluZyB1c2VkIGZvciBwcmltaXRpdmUgaWRlbnRpZmljYXRpb25cbiAgICovXG4gIF9nZXRGaW5nZXJQcmludCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX2ZpbmdlclByaW50O1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGluZGV4IGJpdCBzaXplIHVzZWQgZm9yIHJlbmRlcmluZy4gUHJpbWl0aXZlcyBtZXJnZWQgaW50byBhIG11bHRpLWRyYXdcbiAgICogZ3JvdXAgdXNlIHRoZSBzaGFyZWQgdWludDMyIGluZGV4IGJ1ZmZlciByZWdhcmRsZXNzIG9mIHRoZWlyIHNvdXJjZSBhY2Nlc3NvciB0eXBlLlxuICAgKi9cbiAgZ2V0UmVuZGVySW5kZXhCaXRTaXplKCk6ICd1aW50MTYnIHwgJ3VpbnQzMicge1xuICAgIGlmICghdGhpcy5fX29JbmRpY2VzLmhhcygpKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgcmV0dXJuICd1aW50MzInO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5nZXRJbmRleEJpdFNpemUoKTtcbiAgfVxuXG4gIC8qKiBUaGUgZW5naW5lIHRoYXQgb3ducyB0aGlzIHByaW1pdGl2ZSAodXNlZCB0byBzY29wZSBlbmdpbmUtd2lkZSBzY2FucykuICovXG4gIGdldCBfZW5naW5lKCk6IEVuZ2luZSB7XG4gICAgcmV0dXJuIHRoaXMuX19lbmdpbmU7XG4gIH1cblxuICAvKiogVGhlIG11bHRpLWRyYXcgZ3JvdXAgdGhpcyBwcmltaXRpdmUgYmVsb25ncyB0bywgaWYgYW55LiAqL1xuICBnZXQgX211bHRpRHJhd0dyb3VwKCk6IE11bHRpRHJhd0dyb3VwIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX211bHRpRHJhd0dyb3VwO1xuICB9XG5cbiAgLyoqIFRoZSBlbnRyeSBvZiB0aGlzIHByaW1pdGl2ZSBpbnNpZGUgaXRzIG11bHRpLWRyYXcgZ3JvdXAuICovXG4gIGdldCBfbXVsdGlEcmF3RW50cnkoKTogTXVsdGlEcmF3RW50cnkgfCB1bmRlZmluZWQge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgPT0gbnVsbCB8fCB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA8IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLl9fbXVsdGlEcmF3R3JvdXAuZW50cmllc1t0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleF07XG4gIH1cblxuICAvKipcbiAgICogQXNzb2NpYXRlcyB0aGlzIHByaW1pdGl2ZSB3aXRoIGEgbXVsdGktZHJhdyBncm91cCBlbnRyeSBhbmQgc2hhcmVzIHRoZSBncm91cCdzXG4gICAqIEdQVSBoYW5kbGVzLiBUaGUgY2FsbGVyIGlzIHJlc3BvbnNpYmxlIGZvciB0aGUgZ3JvdXAncyBHUFUgcmVzb3VyY2VzLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9zZXRNdWx0aURyYXdHcm91cChncm91cDogTXVsdGlEcmF3R3JvdXAsIGVudHJ5SW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IGdyb3VwO1xuICAgIHRoaXMuX19tdWx0aURyYXdFbnRyeUluZGV4ID0gZW50cnlJbmRleDtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IGdyb3VwLnZlcnRleEhhbmRsZXM7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRhY2hlcyB0aGlzIHByaW1pdGl2ZSBmcm9tIGl0cyBtdWx0aS1kcmF3IGdyb3VwLlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIF9jbGVhck11bHRpRHJhd0dyb3VwKCk6IHZvaWQge1xuICAgIHRoaXMuX19tdWx0aURyYXdHcm91cCA9IHVuZGVmaW5lZDtcbiAgICB0aGlzLl9fbXVsdGlEcmF3RW50cnlJbmRleCA9IC0xO1xuICAgIHRoaXMuX192ZXJ0ZXhIYW5kbGVzID0gdW5kZWZpbmVkO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgaW5kZXggb2YgYSBwcmltaXRpdmUgd2l0aCBtb3JwaCB0YXJnZXRzIGJ5IGl0cyBVSUQuXG4gICAqIEBwYXJhbSBwcmltaXRpdmVVaWQgLSBUaGUgdW5pcXVlIGlkZW50aWZpZXIgb2YgdGhlIHByaW1pdGl2ZVxuICAgKiBAcmV0dXJucyBUaGUgaW5kZXggaWYgdGhlIHByaW1pdGl2ZSBoYXMgbW9ycGggdGFyZ2V0cywgb3RoZXJ3aXNlIHVuZGVmaW5lZFxuICAgKi9cbiAgc3RhdGljIGdldFByaW1pdGl2ZUlkeEhhc01vcnBoKHByaW1pdGl2ZVVpZDogUHJpbWl0aXZlVUlEKTogSW5kZXggfCB1bmRlZmluZWQge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGguZ2V0KHByaW1pdGl2ZVVpZCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIHByaW1pdGl2ZSB3aXRoIG1vcnBoIHRhcmdldHMgYnkgaXRzIGluZGV4LlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlSWR4IC0gVGhlIGluZGV4IG9mIHRoZSBwcmltaXRpdmUgaW4gdGhlIG1vcnBoIHRhcmdldHMgY29sbGVjdGlvblxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGlmIGZvdW5kIGFuZCBzdGlsbCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmVIYXNNb3JwaChwcmltaXRpdmVJZHg6IEluZGV4KTogUHJpbWl0aXZlIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoLmdldChwcmltaXRpdmVJZHgpO1xuICB9XG5cbiAgLyoqXG4gICAqIERldGVybWluZXMgdGhlIGJpdCBzaXplIHJlcXVpcmVkIGZvciBpbmRpY2VzIGJhc2VkIG9uIHRoZSBpbmRleCBhY2Nlc3NvciB0eXBlLlxuICAgKiBAcmV0dXJucyAndWludDE2JyBmb3IgdW5zaWduZWQgc2hvcnQvYnl0ZSBpbmRpY2VzLCAndWludDMyJyBmb3IgdW5zaWduZWQgaW50IGluZGljZXNcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBpbmRleCBhY2Nlc3NvciBleGlzdHMgb3IgdGhlIGNvbXBvbmVudCB0eXBlIGlzIHVuc3VwcG9ydGVkXG4gICAqL1xuICBnZXRJbmRleEJpdFNpemUoKTogJ3VpbnQxNicgfCAndWludDMyJyB7XG4gICAgY29uc3QgaW5kZXhBY2Nlc3NvciA9IHRoaXMuX19vSW5kaWNlcy51bndyYXBPclVuZGVmaW5lZCgpO1xuICAgIGlmIChpbmRleEFjY2Vzc29yID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignaW5kZXhBY2Nlc3NvciBpcyBudWxsJyk7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRTaG9ydCkge1xuICAgICAgcmV0dXJuICd1aW50MTYnO1xuICAgIH1cbiAgICBpZiAoaW5kZXhBY2Nlc3Nvci5jb21wb25lbnRUeXBlID09PSBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50KSB7XG4gICAgICByZXR1cm4gJ3VpbnQzMic7XG4gICAgfVxuICAgIGlmIChpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUgPT09IENvbXBvbmVudFR5cGUuVW5zaWduZWRCeXRlKSB7XG4gICAgICByZXR1cm4gJ3VpbnQxNic7XG4gICAgfVxuICAgIHRocm93IG5ldyBFcnJvcigndW5rbm93biBpbmRleEFjY2Vzc29yLmNvbXBvbmVudFR5cGUnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggaGFuZGxlcyBhc3NvY2lhdGVkIHdpdGggdGhpcyBwcmltaXRpdmUgZm9yIEdQVSByZXNvdXJjZXMuXG4gICAqIEByZXR1cm5zIFRoZSB2ZXJ0ZXggaGFuZGxlcyBpZiB0aGV5IGV4aXN0LCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgX3ZlcnRleEhhbmRsZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX192ZXJ0ZXhIYW5kbGVzO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgY291bnQgb2YgbWF0ZXJpYWwgdmFyaWFudCB1cGRhdGVzIGFjcm9zcyBhbGwgcHJpbWl0aXZlcy5cbiAgICogVGhpcyBjb3VudGVyIGlzIGluY3JlbWVudGVkIHdoZW5ldmVyIG1hdGVyaWFsIHZhcmlhbnRzIGFyZSBtb2RpZmllZC5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBtYXRlcmlhbCB2YXJpYW50IHVwZGF0ZXMgc2luY2UgYXBwbGljYXRpb24gc3RhcnRcbiAgICovXG4gIHN0YXRpYyBnZXQgdmFyaWFudFVwZGF0ZUNvdW50KCkge1xuICAgIHJldHVybiB0aGlzLl9fdmFyaWFudFVwZGF0ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIFJlZ2lzdGVycyBhIG1hdGVyaWFsIHZhcmlhbnQgZm9yIHRoaXMgcHJpbWl0aXZlIHdpdGggYSBzcGVjaWZpYyBuYW1lLlxuICAgKiBNYXRlcmlhbCB2YXJpYW50cyBhbGxvdyBzd2l0Y2hpbmcgYmV0d2VlbiBkaWZmZXJlbnQgbWF0ZXJpYWxzIGF0IHJ1bnRpbWUuXG4gICAqIEBwYXJhbSB2YXJpYW50TmFtZSAtIFRoZSB1bmlxdWUgbmFtZSBmb3IgdGhpcyBtYXRlcmlhbCB2YXJpYW50XG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB0byBhc3NvY2lhdGUgd2l0aCB0aGUgdmFyaWFudCBuYW1lXG4gICAqL1xuICBzZXRNYXRlcmlhbFZhcmlhbnQodmFyaWFudE5hbWU6IHN0cmluZywgbWF0ZXJpYWw6IE1hdGVyaWFsKSB7XG4gICAgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuc2V0KHZhcmlhbnROYW1lLCBtYXRlcmlhbCk7XG4gICAgUHJpbWl0aXZlLl9fdmFyaWFudFVwZGF0ZUNvdW50Kys7XG4gIH1cblxuICAvKipcbiAgICogQXBwbGllcyBhIHByZXZpb3VzbHkgcmVnaXN0ZXJlZCBtYXRlcmlhbCB2YXJpYW50IGJ5IGl0cyBuYW1lLlxuICAgKiBDaGFuZ2VzIHRoZSBjdXJyZW50IG1hdGVyaWFsIHRvIHRoZSB2YXJpYW50IGlmIGl0IGV4aXN0cy5cbiAgICogQHBhcmFtIHZhcmlhbnROYW1lIC0gVGhlIG5hbWUgb2YgdGhlIHZhcmlhbnQgdG8gYXBwbHlcbiAgICovXG4gIGFwcGx5TWF0ZXJpYWxWYXJpYW50KHZhcmlhbnROYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCB2YXJpYW50ID0gdGhpcy5fX21hdGVyaWFsVmFyaWFudHMuZ2V0KHZhcmlhbnROYW1lKTtcbiAgICBpZiAodmFyaWFudCkge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IHZhcmlhbnQ7XG4gICAgICB0aGlzLl9fY3VycmVudFZhcmlhbnROYW1lID0gdmFyaWFudE5hbWU7XG4gICAgICBQcmltaXRpdmUuX192YXJpYW50VXBkYXRlQ291bnQrKztcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbmFtZSBvZiB0aGUgY3VycmVudGx5IGFwcGxpZWQgbWF0ZXJpYWwgdmFyaWFudC5cbiAgICogQHJldHVybnMgVGhlIG5hbWUgb2YgdGhlIGFjdGl2ZSB2YXJpYW50LCBvciBhbiBlbXB0eSBzdHJpbmcgaWYgbm8gdmFyaWFudCBpcyBhY3RpdmVcbiAgICovXG4gIGdldEN1cnJlbnRWYXJpYW50TmFtZSgpIHtcbiAgICBmb3IgKGNvbnN0IFtuYW1lLCBtYXRlcmlhbF0gb2YgdGhpcy5fX21hdGVyaWFsVmFyaWFudHMpIHtcbiAgICAgIGlmIChtYXRlcmlhbCA9PT0gdGhpcy5fX21hdGVyaWFsKSB7XG4gICAgICAgIHJldHVybiBuYW1lO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gJyc7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbGwgcmVnaXN0ZXJlZCB2YXJpYW50IG5hbWVzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgY29udGFpbmluZyBhbGwgdmFyaWFudCBuYW1lc1xuICAgKi9cbiAgZ2V0VmFyaWFudE5hbWVzKCkge1xuICAgIHJldHVybiBBcnJheS5mcm9tKHRoaXMuX19tYXRlcmlhbFZhcmlhbnRzLmtleXMoKSk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWF0ZXJpYWwgYXNzb2NpYXRlZCB3aXRoIGEgc3BlY2lmaWMgdmFyaWFudCBuYW1lLlxuICAgKiBAcGFyYW0gdmFyaWFudE5hbWUgLSBUaGUgbmFtZSBvZiB0aGUgdmFyaWFudCB0byBsb29rIHVwXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBmb3IgdGhlIHZhcmlhbnQsIG9yIHVuZGVmaW5lZCBpZiB0aGUgdmFyaWFudCBkb2Vzbid0IGV4aXN0XG4gICAqL1xuICBnZXRWYXJpYW50TWF0ZXJpYWwodmFyaWFudE5hbWU6IHN0cmluZykge1xuICAgIHJldHVybiB0aGlzLl9fbWF0ZXJpYWxWYXJpYW50cy5nZXQodmFyaWFudE5hbWUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIG1hdGVyaWFsIGZvciB0aGlzIHByaW1pdGl2ZSBhbmQgdXBkYXRlcyByZW5kZXJpbmcgc29ydCBrZXlzLlxuICAgKiBUaGUgc29ydCBrZXkgaXMgdXBkYXRlZCBiYXNlZCBvbiBtYXRlcmlhbCBwcm9wZXJ0aWVzIGZvciBlZmZpY2llbnQgcmVuZGVyaW5nIG9yZGVyLlxuICAgKiBAcGFyYW0gbWF0IC0gVGhlIG1hdGVyaWFsIHRvIGFzc2lnbiB0byB0aGlzIHByaW1pdGl2ZVxuICAgKi9cbiAgc2V0IG1hdGVyaWFsKG1hdDogTWF0ZXJpYWwpIHtcbiAgICB0aGlzLl9fbWF0ZXJpYWwgPSBtYXQ7XG4gICAgY29uc3QgaXNCbGVuZCA9IG1hdC5pc0JsZW5kKCk7XG4gICAgLy8gQmxlbmQgcHJpbWl0aXZlcyBhcmUgb3JkZXJlZCBieSB2aWV3IGRlcHRoLCB3aGljaCBsaXZlcyBvdXRzaWRlIHRoZSBzb3J0XG4gICAgLy8ga2V5LiBLZWVwIHRoZWlyIE1hdGVyaWFsIFVJRCBiaXRzIHplcm8gc28gdGhhdCB0aGUgc29ydCBrZXkgY29tcGFyaXNvblxuICAgIC8vIGZhbGxzIHRocm91Z2ggdG8gdGhlIGRlcHRoIHRpZWJyZWFrIGluc2lkZSB0aGUgc2FtZSB0cmFuc2x1Y2VuY3kgYnVja2V0LlxuICAgIC8vIFRoZSBSZW5kZXIgUXVldWUgYml0cyBhcmUgbGVmdCB1bnRvdWNoZWQgYXMgYW4gZXhwbGljaXQgb3ZlcnJpZGUuXG4gICAgdGhpcy5zZXRTb3J0S2V5KFxuICAgICAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfTWF0ZXJpYWwsXG4gICAgICBQcmltaXRpdmVTb3J0S2V5X0JpdExlbmd0aF9NYXRlcmlhbCxcbiAgICAgIGlzQmxlbmQgPyAwIDogbWF0Lm1hdGVyaWFsVUlEXG4gICAgKTtcblxuICAgIGxldCB0cmFuc2x1Y2VuY3lUeXBlID0gMDsgLy8gb3BhcXVlXG4gICAgaWYgKG1hdC5pc1RyYW5zbHVjZW50T3BhcXVlKCkpIHtcbiAgICAgIHRyYW5zbHVjZW5jeVR5cGUgPSAxOyAvLyB0cmFuc2x1Y2VudFxuICAgIH0gZWxzZSBpZiAoaXNCbGVuZCkge1xuICAgICAgdHJhbnNsdWNlbmN5VHlwZSA9IG1hdC5yZW5kZXJTdGF0ZS5kZXB0aFdyaXRlV2hlbkJsZW5kID8gMiA6IDM7IC8vIGJsZW5kIHdpdGgvd2l0aG91dCBaV3JpdGVcbiAgICB9XG4gICAgdGhpcy5zZXRTb3J0S2V5KFxuICAgICAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfVHJhbnNsdWNlbmN5VHlwZSxcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1RyYW5zbHVjZW5jeVR5cGUsXG4gICAgICB0cmFuc2x1Y2VuY3lUeXBlXG4gICAgKTtcbiAgICB0aGlzLl9fc2V0UHJpbWl0aXZlVHlwZVNvcnRLZXkodGhpcy5fX21vZGUpO1xuICAgIG1hdC5fYWRkQmVsb25nUHJpbWl0aXZlKHRoaXMpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBXcml0ZXMgdGhlIHByaW1pdGl2ZSB0eXBlIGJpdHMgb2YgdGhlIHNvcnQga2V5LiBCbGVuZCBwcmltaXRpdmVzIHplcm8gdGhlbVxuICAgKiBmb3IgdGhlIHNhbWUgcmVhc29uIGFzIHRoZSBNYXRlcmlhbCBVSUQgYml0czogd2l0aGluIGEgYmxlbmQgYnVja2V0IHRoZVxuICAgKiBwcmltaXRpdmVzIG11c3QgYmUgb3JkZXJlZCBieSB2aWV3IGRlcHRoLCBub3QgYnkgcHJpbWl0aXZlIHR5cGUuXG4gICAqIEBwYXJhbSBtb2RlIC0gVGhlIHByaW1pdGl2ZSBtb2RlIG9mIHRoaXMgcHJpbWl0aXZlXG4gICAqL1xuICBwcml2YXRlIF9fc2V0UHJpbWl0aXZlVHlwZVNvcnRLZXkobW9kZTogUHJpbWl0aXZlTW9kZUVudW0pIHtcbiAgICAvLyBUaGUgbWF0ZXJpYWwgc2V0dGVyIHJ1bnMgYmVmb3JlIHNldERhdGEgYXNzaWducyB0aGUgcmVhbCBtb2RlLCBzbyB0aGVcbiAgICAvLyBtb2RlIGNhbiBzdGlsbCBiZSBQcmltaXRpdmVNb2RlLlVua25vd24gKGluZGV4IC0xKSBoZXJlLiBzZXREYXRhIHdyaXRlc1xuICAgIC8vIHRoZSB0eXBlIGJpdHMgYWdhaW4gb25jZSB0aGUgbW9kZSBpcyBrbm93bi5cbiAgICBjb25zdCBwcmltaXRpdmVUeXBlID0gbW9kZS5pbmRleCA+PSAwID8gbW9kZS5pbmRleCA6IDA7XG4gICAgdGhpcy5zZXRTb3J0S2V5KFxuICAgICAgUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUHJpbWl0aXZlVHlwZSxcbiAgICAgIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1ByaW1pdGl2ZVR5cGUsXG4gICAgICB0aGlzLl9fbWF0ZXJpYWwuaXNCbGVuZCgpID8gMCA6IHByaW1pdGl2ZVR5cGVcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGN1cnJlbnQgbWF0ZXJpYWwgYXNzaWduZWQgdG8gdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIFRoZSBtYXRlcmlhbCBjdXJyZW50bHkgaW4gdXNlXG4gICAqL1xuICBnZXQgbWF0ZXJpYWwoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19tYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIHRoZSBzb3J0IGtleSBieSBzZXR0aW5nIGEgc3BlY2lmaWMgYml0IHJhbmdlIHdpdGggYSB2YWx1ZS5cbiAgICogU29ydCBrZXlzIGFyZSB1c2VkIHRvIG9wdGltaXplIHJlbmRlcmluZyBvcmRlciBmb3IgdHJhbnNwYXJlbmN5IGFuZCBtYXRlcmlhbCBiYXRjaGluZy5cbiAgICogQHBhcmFtIG9mZnNldCAtIFRoZSBiaXQgb2Zmc2V0IHBvc2l0aW9uIHdoZXJlIHRvIHN0YXJ0IHdyaXRpbmdcbiAgICogQHBhcmFtIGxlbmd0aCAtIFRoZSBudW1iZXIgb2YgYml0cyB0byB3cml0ZVxuICAgKiBAcGFyYW0gdmFsdWUgLSBUaGUgdmFsdWUgdG8gZW5jb2RlIGluIHRoZSBzcGVjaWZpZWQgYml0IHJhbmdlXG4gICAqL1xuICBzZXRTb3J0S2V5KG9mZnNldDogUHJpbWl0aXZlU29ydEtleU9mZnNldCwgbGVuZ3RoOiBQcmltaXRpdmVTb3J0S2V5TGVuZ3RoLCB2YWx1ZTogbnVtYmVyKSB7XG4gICAgLy8gQ3JlYXRlcyBhIG1hc2sgd2l0aCB0aGUgc3BlY2lmaWVkIGJpdCBsZW5ndGhcbiAgICBjb25zdCBtYXNrID0gKDEgPDwgbGVuZ3RoKSAtIDE7XG4gICAgLy8gQ2xlYXIgZGVzaWduYXRlZCBvZmZzZXQgYml0c1xuICAgIHRoaXMuX3NvcnRrZXkgJj0gfihtYXNrIDw8IG9mZnNldCk7XG4gICAgLy8gV3JpdGVzIGEgdmFsdWUgdG8gdGhlIHNwZWNpZmllZCBvZmZzZXRcbiAgICB0aGlzLl9zb3J0a2V5IHw9ICh2YWx1ZSAmIG1hc2spIDw8IG9mZnNldDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHRoZSByZW5kZXIgcXVldWUgdmFsdWUgb2YgdGhpcyBwcmltaXRpdmUuXG4gICAqIEhpZ2hlciB2YWx1ZXMgZHJhdyBsYXRlciB3aXRoaW4gdGhlIHNhbWUgdHJhbnNsdWNlbmN5IGJ1Y2tldC5cbiAgICogVGhlIHF1ZXVlIGlzIGVuY29kZWQgaW50byB0aGUgdmlld3BvcnQtbGF5ZXIgYml0cyBvZiB0aGUgc29ydCBrZXkuXG4gICAqIEBwYXJhbSBxdWV1ZSAtIFZhbHVlIGJldHdlZW4gMCBhbmQgMl4zLTEgcmVwcmVzZW50aW5nIHJlbGF0aXZlIGRyYXcgb3JkZXJcbiAgICovXG4gIHNldFJlbmRlclF1ZXVlKHF1ZXVlOiBudW1iZXIpIHtcbiAgICBjb25zdCBtYXhRdWV1ZSA9ICgxIDw8IFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlKSAtIDE7XG4gICAgY29uc3QgY2xhbXBlZCA9IE1hdGgubWF4KDAsIE1hdGgubWluKG1heFF1ZXVlLCBxdWV1ZSB8IDApKTtcbiAgICB0aGlzLnNldFNvcnRLZXkoUHJpbWl0aXZlU29ydEtleV9CaXRPZmZzZXRfUmVuZGVyUXVldWUsIFByaW1pdGl2ZVNvcnRLZXlfQml0TGVuZ3RoX1JlbmRlclF1ZXVlLCBjbGFtcGVkKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBc3NvY2lhdGVzIHRoaXMgcHJpbWl0aXZlIHdpdGggYSBwYXJlbnQgbWVzaC5cbiAgICogVGhpcyBlc3RhYmxpc2hlcyB0aGUgaGllcmFyY2hpY2FsIHJlbGF0aW9uc2hpcCBiZXR3ZWVuIG1lc2ggYW5kIHByaW1pdGl2ZS5cbiAgICogQHBhcmFtIG1lc2ggLSBUaGUgbWVzaCB0aGF0IHRoaXMgcHJpbWl0aXZlIGJlbG9uZ3MgdG9cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfYmVsb25nVG9NZXNoKG1lc2g6IE1lc2gpIHtcbiAgICB0aGlzLl9fbWVzaCA9IG1lc2g7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgbWVzaCB0aGF0IHRoaXMgcHJpbWl0aXZlIGJlbG9uZ3MgdG8uXG4gICAqIEByZXR1cm5zIFRoZSBwYXJlbnQgbWVzaCBpZiBpdCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIGdldCBtZXNoKCk6IElNZXNoIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX21lc2g7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGJhY2t1cCBvZiB0aGUgY3VycmVudCBtYXRlcmlhbCBmb3IgbGF0ZXIgcmVzdG9yYXRpb24uXG4gICAqIFVzZWQgaW50ZXJuYWxseSBmb3IgbWF0ZXJpYWwgc3dpdGNoaW5nIG9wZXJhdGlvbnMuXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgX2JhY2t1cE1hdGVyaWFsKCkge1xuICAgIHRoaXMuX3ByZXZNYXRlcmlhbCA9IG5ldyBXZWFrUmVmKHRoaXMuX19tYXRlcmlhbCk7XG4gIH1cblxuICAvKipcbiAgICogUmVzdG9yZXMgdGhlIHByZXZpb3VzbHkgYmFja2VkLXVwIG1hdGVyaWFsIGlmIGl0IHN0aWxsIGV4aXN0cy5cbiAgICogVXNlZCBpbnRlcm5hbGx5IGZvciByZXZlcnRpbmcgbWF0ZXJpYWwgY2hhbmdlcy5cbiAgICogQGludGVybmFsXG4gICAqL1xuICBfcmVzdG9yZU1hdGVyaWFsKCkge1xuICAgIGNvbnN0IG1hdGVyaWFsID0gdGhpcy5fcHJldk1hdGVyaWFsLmRlcmVmKCk7XG4gICAgaWYgKG1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgIHRoaXMuX19tYXRlcmlhbCA9IG1hdGVyaWFsO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXRyaWV2ZXMgYSBwcmltaXRpdmUgaW5zdGFuY2UgYnkgaXRzIHVuaXF1ZSBpZGVudGlmaWVyLlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlVWlkIC0gVGhlIHVuaXF1ZSBpZGVudGlmaWVyIG9mIHRoZSBwcmltaXRpdmUgdG8gZmluZFxuICAgKiBAcmV0dXJucyBUaGUgcHJpbWl0aXZlIGlmIGZvdW5kIGFuZCBzdGlsbCBleGlzdHMsIG90aGVyd2lzZSB1bmRlZmluZWRcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmUocHJpbWl0aXZlVWlkOiBQcmltaXRpdmVVSUQpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZXNbcHJpbWl0aXZlVWlkXT8uZGVyZWYoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJdGVyYXRlcyBvdmVyIGFsbCBsaXZlIHByaW1pdGl2ZXMgY3JlYXRlZCBpbiB0aGlzIGFwcGxpY2F0aW9uLlxuICAgKiBAcGFyYW0gY2FsbGJhY2sgLSBDYWxsZWQgZm9yIGVhY2ggbGl2ZSBwcmltaXRpdmVcbiAgICovXG4gIHN0YXRpYyBmb3JFYWNoUHJpbWl0aXZlKGNhbGxiYWNrOiAocHJpbWl0aXZlOiBQcmltaXRpdmUpID0+IHZvaWQpOiB2b2lkIHtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHRoaXMuX19wcmltaXRpdmVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSB0aGlzLl9fcHJpbWl0aXZlc1tpXT8uZGVyZWYoKTtcbiAgICAgIGlmIChwcmltaXRpdmUgIT0gbnVsbCkge1xuICAgICAgICBjYWxsYmFjayhwcmltaXRpdmUpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB0b3RhbCBudW1iZXIgb2YgcHJpbWl0aXZlcyBjcmVhdGVkIGluIHRoZSBhcHBsaWNhdGlvbi5cbiAgICogQHJldHVybnMgVGhlIHRvdGFsIGNvdW50IG9mIHByaW1pdGl2ZXNcbiAgICovXG4gIHN0YXRpYyBnZXRQcmltaXRpdmVDb3VudCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZUNvdW50O1xuICB9XG5cbiAgLyoqXG4gICAqIE5vdGlmaWVzIHRoZSBwcmltaXRpdmUgdGhhdCBpdHMgcG9zaXRpb24gYWNjZXNzb3IgaGFzIGJlZW4gdXBkYXRlZC5cbiAgICogVGhpcyB0cmlnZ2VycyByZWNhbGN1bGF0aW9uIG9mIGJvdW5kaW5nIGJveGVzIGFuZCBtZXNoIHVwZGF0ZXMuXG4gICAqIEBwYXJhbSBhY2Nlc3NvclZlcnNpb24gLSBUaGUgbmV3IHZlcnNpb24gbnVtYmVyIG9mIHRoZSB1cGRhdGVkIGFjY2Vzc29yXG4gICAqL1xuICBvbkFjY2Vzc29yVXBkYXRlZChhY2Nlc3NvclZlcnNpb246IG51bWJlcikge1xuICAgIHRoaXMuX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiA9IGFjY2Vzc29yVmVyc2lvbjtcbiAgICBpZiAodGhpcy5fX21lc2ggIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX21lc2guX29uUHJpbWl0aXZlUG9zaXRpb25VcGRhdGVkKCk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIHZlcnRleCBhbmQgaW5kZXggZGF0YSBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIFRoaXMgaXMgdGhlIG1haW4gbWV0aG9kIGZvciBjb25maWd1cmluZyBwcmltaXRpdmUgZ2VvbWV0cnkgYW5kIHJlbmRlcmluZyBwcm9wZXJ0aWVzLlxuICAgKiBAcGFyYW0gYXR0cmlidXRlcyAtIE1hcCBvZiB2ZXJ0ZXggYXR0cmlidXRlcyB3aXRoIHRoZWlyIHNlbWFudGljIG1lYW5pbmdzXG4gICAqIEBwYXJhbSBtb2RlIC0gVGhlIHByaW1pdGl2ZSByZW5kZXJpbmcgbW9kZSAodHJpYW5nbGVzLCB0cmlhbmdsZSBzdHJpcCwgZXRjLilcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gT3B0aW9uYWwgbWF0ZXJpYWwgdG8gYXNzaWduICh1c2VzIGRlZmF1bHQgaWYgbm90IHByb3ZpZGVkKVxuICAgKiBAcGFyYW0gaW5kaWNlc0FjY2Vzc29yIC0gT3B0aW9uYWwgaW5kZXggYWNjZXNzb3IgZm9yIGluZGV4ZWQgcmVuZGVyaW5nXG4gICAqL1xuICBzZXREYXRhKGF0dHJpYnV0ZXM6IEF0dHJpYnV0ZXMsIG1vZGU6IFByaW1pdGl2ZU1vZGVFbnVtLCBtYXRlcmlhbD86IE1hdGVyaWFsLCBpbmRpY2VzQWNjZXNzb3I/OiBBY2Nlc3Nvcikge1xuICAgIGlmIChpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbCkge1xuICAgICAgdGhpcy5fX29JbmRpY2VzID0gbmV3IFNvbWUoaW5kaWNlc0FjY2Vzc29yKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5fX29JbmRpY2VzID0gbmV3IE5vbmUoKTtcbiAgICB9XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMgPSBhdHRyaWJ1dGVzO1xuXG4gICAgY29uc3QgcG9zaXRpb25BY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuUG9zaXRpb24uWFlaKSE7XG4gICAgcG9zaXRpb25BY2Nlc3Nvci5fcHJpbWl0aXZlID0gbmV3IFdlYWtSZWYodGhpcyk7XG5cbiAgICBpZiAobWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgdGhpcy5tYXRlcmlhbCA9IG1hdGVyaWFsO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLm1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCh0aGlzLl9fZW5naW5lLCB7XG4gICAgICAgIGlzU2tpbm5pbmc6IHRydWUsXG4gICAgICAgIGlzTGlnaHRpbmc6IHRydWUsXG4gICAgICB9KTtcbiAgICB9XG4gICAgdGhpcy5fX21vZGUgPSBtb2RlO1xuICAgIHRoaXMuX19zZXRQcmltaXRpdmVUeXBlU29ydEtleShtb2RlKTtcblxuICAgIHRoaXMuX19wcmltaXRpdmVVaWQgPSBQcmltaXRpdmUuX19wcmltaXRpdmVDb3VudCsrO1xuICAgIFByaW1pdGl2ZS5fX3ByaW1pdGl2ZXNbdGhpcy5fX3ByaW1pdGl2ZVVpZF0gPSBuZXcgV2Vha1JlZih0aGlzKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDb3BpZXMgdmVydGV4IGRhdGEgZnJvbSBhIGRlc2NyaXB0b3IgaW50byB0aGlzIHByaW1pdGl2ZS5cbiAgICogQ3JlYXRlcyBhcHByb3ByaWF0ZSBidWZmZXJzIGFuZCBhY2Nlc3NvcnMgZm9yIHRoZSBwcm92aWRlZCBkYXRhLlxuICAgKiBAcGFyYW0gZGVzYyAtIERlc2NyaXB0b3IgY29udGFpbmluZyBhcnJheXMgb2YgdmVydGV4IGRhdGEgYW5kIGNvbmZpZ3VyYXRpb25cbiAgICovXG4gIGNvcHlWZXJ0ZXhEYXRhKHsgYXR0cmlidXRlcywgYXR0cmlidXRlU2VtYW50aWNzLCBwcmltaXRpdmVNb2RlLCBpbmRpY2VzLCBtYXRlcmlhbCB9OiBQcmltaXRpdmVEZXNjcmlwdG9yKSB7XG4gICAgbGV0IHN1bU9mQXR0cmlidXRlc0J5dGVTaXplID0gMDtcbiAgICBjb25zdCBieXRlQWxpZ24gPSA0O1xuICAgIGF0dHJpYnV0ZXMuZm9yRWFjaChhdHRyaWJ1dGUgPT4ge1xuICAgICAgc3VtT2ZBdHRyaWJ1dGVzQnl0ZVNpemUgKz0gYXR0cmlidXRlLmJ5dGVMZW5ndGg7XG4gICAgfSk7XG5cbiAgICBsZXQgYnVmZmVyU2l6ZSA9IHN1bU9mQXR0cmlidXRlc0J5dGVTaXplO1xuICAgIGlmIChpbmRpY2VzICE9IG51bGwpIHtcbiAgICAgIGJ1ZmZlclNpemUgKz0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKGluZGljZXMuYnl0ZUxlbmd0aCwgYnl0ZUFsaWduKTtcbiAgICB9XG5cbiAgICBjb25zdCBidWZmZXIgPSB0aGlzLl9fZW5naW5lLm1lbW9yeU1hbmFnZXIuY3JlYXRlQnVmZmVyT25EZW1hbmQoQnVmZmVyVXNlLkNQVUdlbmVyaWMsIGJ1ZmZlclNpemUsIGJ5dGVBbGlnbik7XG5cbiAgICBsZXQgaW5kaWNlc0NvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGVFbnVtO1xuICAgIGxldCBpbmRpY2VzQWNjZXNzb3I6IEFjY2Vzc29yO1xuICAgIGlmIChpbmRpY2VzICE9IG51bGwpIHtcbiAgICAgIGluZGljZXNDb21wb25lbnRUeXBlID0gQ29tcG9uZW50VHlwZS5mcm9tVHlwZWRBcnJheShpbmRpY2VzKTtcbiAgICAgIGNvbnN0IGluZGljZXNCdWZmZXJWaWV3UmVzdWx0ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogaW5kaWNlcy5ieXRlTGVuZ3RoLFxuICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgfSk7XG4gICAgICBpZiAoaW5kaWNlc0J1ZmZlclZpZXdSZXN1bHQuaXNFcnIoKSkge1xuICAgICAgICB0aHJvdyBuZXcgUm5FeGNlcHRpb24oaW5kaWNlc0J1ZmZlclZpZXdSZXN1bHQuZ2V0Um5FcnJvcigpKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGluZGljZXNBY2Nlc3NvclJlc3VsdCA9IGluZGljZXNCdWZmZXJWaWV3UmVzdWx0LmdldCgpLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlNjYWxhcixcbiAgICAgICAgY29tcG9uZW50VHlwZTogaW5kaWNlc0NvbXBvbmVudFR5cGUsXG4gICAgICAgIGNvdW50OiBpbmRpY2VzLmJ5dGVMZW5ndGggLyBpbmRpY2VzQ29tcG9uZW50VHlwZS5nZXRTaXplSW5CeXRlcygpLFxuICAgICAgfSk7XG4gICAgICBpZiAoaW5kaWNlc0FjY2Vzc29yUmVzdWx0LmlzRXJyKCkpIHtcbiAgICAgICAgdGhyb3cgbmV3IFJuRXhjZXB0aW9uKGluZGljZXNBY2Nlc3NvclJlc3VsdC5nZXRSbkVycm9yKCkpO1xuICAgICAgfVxuICAgICAgaW5kaWNlc0FjY2Vzc29yID0gaW5kaWNlc0FjY2Vzc29yUmVzdWx0LmdldCgpO1xuICAgICAgLy8gY29weSBpbmRpY2VzXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluZGljZXMhLmJ5dGVMZW5ndGggLyBpbmRpY2VzQWNjZXNzb3IhLmNvbXBvbmVudFNpemVJbkJ5dGVzOyBpKyspIHtcbiAgICAgICAgaW5kaWNlc0FjY2Vzc29yIS5zZXRTY2FsYXIoaSwgaW5kaWNlcyFbaV0sIHt9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBhdHRyaWJ1dGVzQnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogc3VtT2ZBdHRyaWJ1dGVzQnl0ZVNpemUsXG4gICAgICAgIGJ5dGVTdHJpZGU6IDAsXG4gICAgICB9KVxuICAgICAgLnVud3JhcEZvcmNlKCk7XG5cbiAgICBjb25zdCBhdHRyaWJ1dGVBY2Nlc3NvcnM6IEFycmF5PEFjY2Vzc29yPiA9IFtdO1xuICAgIGNvbnN0IGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzOiBBcnJheTxDb21wb25lbnRUeXBlRW51bT4gPSBbXTtcblxuICAgIGF0dHJpYnV0ZXMuZm9yRWFjaCgodHlwZWRBcnJheSwgaSkgPT4ge1xuICAgICAgY29uc3QgY29tcG9zaXRpb25UeXBlID0gQ29tcG9zaXRpb25UeXBlLnZlY3RvckZyb20oVmVydGV4QXR0cmlidXRlLnRvVmVjdG9yQ29tcG9uZW50TihhdHRyaWJ1dGVTZW1hbnRpY3NbaV0pKTtcbiAgICAgIGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzW2ldID0gQ29tcG9uZW50VHlwZS5mcm9tVHlwZWRBcnJheShhdHRyaWJ1dGVzW2ldKTtcbiAgICAgIGNvbnN0IGFjY2Vzc29yOiBBY2Nlc3NvciA9IGF0dHJpYnV0ZXNCdWZmZXJWaWV3XG4gICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZSxcbiAgICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLmZyb21UeXBlZEFycmF5KGF0dHJpYnV0ZXNbaV0pLFxuICAgICAgICAgIGNvdW50OlxuICAgICAgICAgICAgdHlwZWRBcnJheS5ieXRlTGVuZ3RoIC9cbiAgICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSAvXG4gICAgICAgICAgICBhdHRyaWJ1dGVDb21wb25lbnRUeXBlc1tpXS5nZXRTaXplSW5CeXRlcygpLFxuICAgICAgICB9KVxuICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICAgIGFjY2Vzc29yLmNvcHlGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5KTtcbiAgICAgIGF0dHJpYnV0ZUFjY2Vzc29ycy5wdXNoKGFjY2Vzc29yKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IGF0dHJpYnV0ZU1hcDogTWFwPFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZywgQWNjZXNzb3I+ID0gbmV3IE1hcCgpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgYXR0cmlidXRlU2VtYW50aWNzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBhdHRyaWJ1dGVTZW1hbnRpYyA9IGF0dHJpYnV0ZVNlbWFudGljc1tpXTtcbiAgICAgIGF0dHJpYnV0ZU1hcC5zZXQoYXR0cmlidXRlU2VtYW50aWMsIGF0dHJpYnV0ZUFjY2Vzc29yc1tpXSk7XG4gICAgfVxuXG4gICAgdGhpcy5zZXREYXRhKGF0dHJpYnV0ZU1hcCwgcHJpbWl0aXZlTW9kZSwgbWF0ZXJpYWwsIGluZGljZXNBY2Nlc3NvciEpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgcHJpbWl0aXZlIGZyb20gYSBkZXNjcmlwdG9yIGNvbnRhaW5pbmcgdmVydGV4IGRhdGEuXG4gICAqIFRoaXMgaXMgYSBmYWN0b3J5IG1ldGhvZCB0aGF0IGNyZWF0ZXMgYW5kIGluaXRpYWxpemVzIGEgcHJpbWl0aXZlIGluIG9uZSBzdGVwLlxuICAgKiBAcGFyYW0gZGVzYyAtIFRoZSBwcmltaXRpdmUgZGVzY3JpcHRvciB3aXRoIHZlcnRleCBkYXRhIGFuZCBjb25maWd1cmF0aW9uXG4gICAqIEByZXR1cm5zIEEgbmV3IHByaW1pdGl2ZSBpbnN0YW5jZSB3aXRoIHRoZSBzcGVjaWZpZWQgZGF0YVxuICAgKi9cbiAgc3RhdGljIGNyZWF0ZVByaW1pdGl2ZShlbmdpbmU6IEVuZ2luZSwgZGVzYzogUHJpbWl0aXZlRGVzY3JpcHRvcikge1xuICAgIGNvbnN0IHByaW1pdGl2ZSA9IG5ldyBQcmltaXRpdmUoZW5naW5lKTtcbiAgICBwcmltaXRpdmUuY29weVZlcnRleERhdGEoZGVzYyk7XG4gICAgcmV0dXJuIHByaW1pdGl2ZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBpbmRleCBhY2Nlc3NvciBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEByZXR1cm5zIFRoZSBpbmRleCBhY2Nlc3NvciBpZiBpbmRpY2VzIGFyZSB1c2VkLCBvdGhlcndpc2UgdW5kZWZpbmVkXG4gICAqL1xuICBnZXQgaW5kaWNlc0FjY2Vzc29yKCk6IEFjY2Vzc29yIHwgdW5kZWZpbmVkIHtcbiAgICByZXR1cm4gdGhpcy5fX29JbmRpY2VzLnVud3JhcE9yVW5kZWZpbmVkKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgdmVydGV4IGNvdW50IGZvciBpbmRleGVkIHByaW1pdGl2ZXMuXG4gICAqIEZvciBpbmRleGVkIHJlbmRlcmluZywgdGhpcyByZXR1cm5zIHRoZSBudW1iZXIgb2YgaW5kaWNlcy5cbiAgICogQHJldHVybnMgVGhlIG51bWJlciBvZiBpbmRpY2VzIGlmIGluZGV4ZWQsIG90aGVyd2lzZSB0aGUgdmVydGV4IGNvdW50XG4gICAqL1xuICBnZXRWZXJ0ZXhDb3VudEFzSW5kaWNlc0Jhc2VkKCkge1xuICAgIGlmICh0aGlzLmluZGljZXNBY2Nlc3Nvcikge1xuICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggY291bnQgYmFzZWQgb24gdmVydGV4IGJ1ZmZlciBkYXRhLlxuICAgKiBAcmV0dXJucyBUaGUgbnVtYmVyIG9mIHZlcnRpY2VzIGluIHRoZSB2ZXJ0ZXggYnVmZmVyc1xuICAgKi9cbiAgZ2V0VmVydGV4Q291bnRBc1ZlcnRpY2VzQmFzZWQoKTogQ291bnQge1xuICAgIGZvciAoY29uc3QgYWNjZXNzb3Igb2YgdGhpcy5fX2F0dHJpYnV0ZXMudmFsdWVzKCkpIHtcbiAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgfVxuICAgIHJldHVybiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgdGhlIHRyaWFuZ2xlIGNvdW50IGZvciBpbmRleGVkIHByaW1pdGl2ZXMuXG4gICAqIFRoZSBjb3VudCBkZXBlbmRzIG9uIHRoZSBwcmltaXRpdmUgbW9kZSAodHJpYW5nbGVzLCB0cmlhbmdsZSBzdHJpcCwgZXRjLikuXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgdHJpYW5nbGVzIHRoYXQgd2lsbCBiZSByZW5kZXJlZCB3aXRoIGluZGljZXNcbiAgICovXG4gIGdldFRyaWFuZ2xlQ291bnRBc0luZGljZXNCYXNlZCgpOiBDb3VudCB7XG4gICAgaWYgKHRoaXMuaW5kaWNlc0FjY2Vzc29yKSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19tb2RlKSB7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXM6XG4gICAgICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudCAvIDM7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwOlxuICAgICAgICAgIHJldHVybiB0aGlzLmluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW46XG4gICAgICAgICAgcmV0dXJuIHRoaXMuaW5kaWNlc0FjY2Vzc29yLmVsZW1lbnRDb3VudCAtIDI7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgcmV0dXJuIDA7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmdldFRyaWFuZ2xlQ291bnRBc1ZlcnRpY2VzQmFzZWQoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDYWxjdWxhdGVzIHRoZSB0cmlhbmdsZSBjb3VudCBmb3Igbm9uLWluZGV4ZWQgcHJpbWl0aXZlcy5cbiAgICogVGhlIGNvdW50IGRlcGVuZHMgb24gdGhlIHByaW1pdGl2ZSBtb2RlIGFuZCB2ZXJ0ZXggY291bnQuXG4gICAqIEByZXR1cm5zIFRoZSBudW1iZXIgb2YgdHJpYW5nbGVzIHRoYXQgd2lsbCBiZSByZW5kZXJlZCBmcm9tIHZlcnRpY2VzXG4gICAqL1xuICBnZXRUcmlhbmdsZUNvdW50QXNWZXJ0aWNlc0Jhc2VkKCk6IENvdW50IHtcbiAgICBmb3IgKGNvbnN0IGFjY2Vzc29yIG9mIHRoaXMuX19hdHRyaWJ1dGVzLnZhbHVlcygpKSB7XG4gICAgICBzd2l0Y2ggKHRoaXMuX19tb2RlKSB7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXM6XG4gICAgICAgICAgcmV0dXJuIGFjY2Vzc29yLmVsZW1lbnRDb3VudCAvIDM7XG4gICAgICAgIGNhc2UgUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwOlxuICAgICAgICAgIHJldHVybiBhY2Nlc3Nvci5lbGVtZW50Q291bnQgLSAyO1xuICAgICAgICBjYXNlIFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVGYW46XG4gICAgICAgICAgcmV0dXJuIGFjY2Vzc29yLmVsZW1lbnRDb3VudCAtIDI7XG4gICAgICAgIGRlZmF1bHQ6XG4gICAgICAgICAgcmV0dXJuIDA7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiAwO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIHByaW1pdGl2ZSB1c2VzIGluZGV4LWJhc2VkIHJlbmRlcmluZy5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgcHJpbWl0aXZlIGhhcyBhbiBpbmRleCBidWZmZXIsIGZhbHNlIG90aGVyd2lzZVxuICAgKi9cbiAgaGFzSW5kaWNlcygpIHtcbiAgICByZXR1cm4gdGhpcy5fX29JbmRpY2VzLmhhcygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgYWxsIHZlcnRleCBhdHRyaWJ1dGUgYWNjZXNzb3JzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgYWxsIGF0dHJpYnV0ZSBhY2Nlc3NvcnNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVBY2Nlc3NvcnMoKTogQXJyYXk8QWNjZXNzb3I+IHtcbiAgICBjb25zdCBhY2Nlc3NvcnM6IEFycmF5PEFjY2Vzc29yPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goYWNjZXNzb3IgPT4ge1xuICAgICAgYWNjZXNzb3JzLnB1c2goYWNjZXNzb3IpO1xuICAgIH0pO1xuICAgIHJldHVybiBhY2Nlc3NvcnM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIHNwZWNpZmljIHZlcnRleCBhdHRyaWJ1dGUgYnkgaXRzIHNlbWFudGljIG1lYW5pbmcuXG4gICAqIEBwYXJhbSBzZW1hbnRpYyAtIFRoZSBzZW1hbnRpYyBpZGVudGlmaWVyIGZvciB0aGUgYXR0cmlidXRlXG4gICAqIEByZXR1cm5zIFRoZSBhY2Nlc3NvciBmb3IgdGhlIGF0dHJpYnV0ZSwgb3IgdW5kZWZpbmVkIGlmIG5vdCBmb3VuZFxuICAgKi9cbiAgZ2V0QXR0cmlidXRlKHNlbWFudGljOiBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcpIHtcbiAgICByZXR1cm4gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KHNlbWFudGljKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlIHNlbWFudGljIGlkZW50aWZpZXJzLlxuICAgKiBAcmV0dXJucyBBbiBhcnJheSBvZiBhbGwgYXR0cmlidXRlIHNlbWFudGljIHN0cmluZ3NcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVTZW1hbnRpY3MoKTogQXJyYXk8VmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nPiB7XG4gICAgY29uc3Qgc2VtYW50aWNzOiBBcnJheTxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmc+ID0gW107XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuZm9yRWFjaCgoX2FjY2Vzc29yLCBzZW1hbnRpYykgPT4ge1xuICAgICAgc2VtYW50aWNzLnB1c2goc2VtYW50aWMpO1xuICAgIH0pO1xuICAgIHJldHVybiBzZW1hbnRpY3M7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhbiBpdGVyYXRvciBmb3IgYWxsIGF0dHJpYnV0ZSBlbnRyaWVzIChzZW1hbnRpYywgYWNjZXNzb3IgcGFpcnMpLlxuICAgKiBAcmV0dXJucyBBbiBpdGVyYXRvciBvdmVyIGF0dHJpYnV0ZSBtYXAgZW50cmllc1xuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZUVudHJpZXMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX19hdHRyaWJ1dGVzLmVudHJpZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBjb21wb3NpdGlvbiB0eXBlcyBvZiBhbGwgdmVydGV4IGF0dHJpYnV0ZXMuXG4gICAqIEByZXR1cm5zIEFuIGFycmF5IG9mIGNvbXBvc2l0aW9uIHR5cGVzIChWZWMyLCBWZWMzLCBWZWM0LCBTY2FsYXIsIGV0Yy4pXG4gICAqL1xuICBnZXQgYXR0cmlidXRlQ29tcG9zaXRpb25UeXBlcygpOiBBcnJheTxDb21wb3NpdGlvblR5cGVFbnVtPiB7XG4gICAgY29uc3QgdHlwZXM6IEFycmF5PENvbXBvc2l0aW9uVHlwZUVudW0+ID0gW107XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuZm9yRWFjaChhY2Nlc3NvciA9PiB7XG4gICAgICB0eXBlcy5wdXNoKGFjY2Vzc29yLmNvbXBvc2l0aW9uVHlwZSk7XG4gICAgfSk7XG5cbiAgICByZXR1cm4gdHlwZXM7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgY29tcG9uZW50IHR5cGVzIG9mIGFsbCB2ZXJ0ZXggYXR0cmlidXRlcy5cbiAgICogQHJldHVybnMgQW4gYXJyYXkgb2YgY29tcG9uZW50IHR5cGVzIChGbG9hdCwgVW5zaWduZWRCeXRlLCBldGMuKVxuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzKCk6IEFycmF5PENvbXBvbmVudFR5cGVFbnVtPiB7XG4gICAgY29uc3QgdHlwZXM6IEFycmF5PENvbXBvbmVudFR5cGVFbnVtPiA9IFtdO1xuICAgIHRoaXMuX19hdHRyaWJ1dGVzLmZvckVhY2goYWNjZXNzb3IgPT4ge1xuICAgICAgdHlwZXMucHVzaChhY2Nlc3Nvci5jb21wb25lbnRUeXBlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB0eXBlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwcmltaXRpdmUgcmVuZGVyaW5nIG1vZGUuXG4gICAqIEByZXR1cm5zIFRoZSBwcmltaXRpdmUgbW9kZSBlbnVtIChUcmlhbmdsZXMsIFRyaWFuZ2xlU3RyaXAsIGV0Yy4pXG4gICAqL1xuICBnZXQgcHJpbWl0aXZlTW9kZSgpOiBQcmltaXRpdmVNb2RlRW51bSB7XG4gICAgcmV0dXJuIHRoaXMuX19tb2RlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHVuaXF1ZSBpZGVudGlmaWVyIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIHByaW1pdGl2ZSdzIFVJRFxuICAgKi9cbiAgZ2V0IHByaW1pdGl2ZVVpZCgpOiBQcmltaXRpdmVVSUQge1xuICAgIHJldHVybiB0aGlzLl9fcHJpbWl0aXZlVWlkO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnNpb24gbnVtYmVyIG9mIHRoZSBwb3NpdGlvbiBhY2Nlc3Nvci5cbiAgICogVXNlZCB0byB0cmFjayB3aGVuIHBvc2l0aW9uIGRhdGEgaGFzIGJlZW4gdXBkYXRlZC5cbiAgICogQHJldHVybnMgVGhlIGN1cnJlbnQgcG9zaXRpb24gYWNjZXNzb3IgdmVyc2lvblxuICAgKi9cbiAgZ2V0IHBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuX19wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBheGlzLWFsaWduZWQgYm91bmRpbmcgYm94IGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogVGhlIEFBQkIgaXMgY2FsY3VsYXRlZCBmcm9tIHBvc2l0aW9uIGRhdGEgYW5kIGNhY2hlZCB1bnRpbCBwb3NpdGlvbnMgY2hhbmdlLlxuICAgKiBAcmV0dXJucyBUaGUgYm91bmRpbmcgYm94IGNvbnRhaW5pbmcgYWxsIHZlcnRpY2VzXG4gICAqL1xuICBnZXQgQUFCQigpIHtcbiAgICBpZiAodGhpcy5fX2FhYmIuaXNWYW5pbGxhKCkgfHwgdGhpcy5wb3NpdGlvbkFjY2Vzc29yVmVyc2lvbiAhPT0gdGhpcy5fX2xhdGVzdFBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uKSB7XG4gICAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcblxuICAgICAgY29uc3QgbWluID0gcG9zaXRpb25BY2Nlc3Nvci5taW4gYXMgbnVtYmVyW107XG4gICAgICB0aGlzLl9fYWFiYi5taW5Qb2ludCA9IFByaW1pdGl2ZS5fX3RtcFZlYzNfMC5zZXRDb21wb25lbnRzKG1pblswXSwgbWluWzFdLCBtaW5bMl0pO1xuICAgICAgY29uc3QgbWF4ID0gcG9zaXRpb25BY2Nlc3Nvci5tYXggYXMgbnVtYmVyW107XG4gICAgICB0aGlzLl9fYWFiYi5tYXhQb2ludCA9IFByaW1pdGl2ZS5fX3RtcFZlYzNfMC5zZXRDb21wb25lbnRzKG1heFswXSwgbWF4WzFdLCBtYXhbMl0pO1xuICAgICAgdGhpcy5fX2xhdGVzdFBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uID0gcG9zaXRpb25BY2Nlc3Nvci52ZXJzaW9uO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9fYWFiYjtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIG9yIHVwZGF0ZXMgYSB2ZXJ0ZXggYXR0cmlidXRlIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgdGhlIGF0dHJpYnV0ZSBkYXRhXG4gICAqIEBwYXJhbSB2ZXJ0ZXhTZW1hbnRpYyAtIFRoZSBzZW1hbnRpYyBtZWFuaW5nIG9mIHRoZSBhdHRyaWJ1dGVcbiAgICovXG4gIHByaXZhdGUgX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTogdm9pZCB7XG4gICAgY29uc3QgbWVzaCA9IHRoaXMuX19tZXNoO1xuICAgIGlmIChtZXNoICE9IG51bGwpIHtcbiAgICAgIG1lc2guX2ludmFsaWRhdGVNdWx0aURyYXdTdHJ1Y3R1cmUoKTtcbiAgICB9XG4gIH1cblxuICBzZXRWZXJ0ZXhBdHRyaWJ1dGUoYWNjZXNzb3I6IEFjY2Vzc29yLCB2ZXJ0ZXhTZW1hbnRpYzogVmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nKSB7XG4gICAgdGhpcy5fX2F0dHJpYnV0ZXMuc2V0KHZlcnRleFNlbWFudGljLCBhY2Nlc3Nvcik7XG4gICAgdGhpcy5jYWxjRmluZ2VyUHJpbnQoKTtcbiAgICB0aGlzLl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwKCk7XG4gIH1cblxuICAvKipcbiAgICogUmVtb3ZlcyB0aGUgaW5kZXggYnVmZmVyIGZyb20gdGhpcyBwcmltaXRpdmUsIGNvbnZlcnRpbmcgaXQgdG8gbm9uLWluZGV4ZWQgcmVuZGVyaW5nLlxuICAgKi9cbiAgcmVtb3ZlSW5kaWNlcygpIHtcbiAgICB0aGlzLl9fb0luZGljZXMgPSBuZXcgTm9uZSgpO1xuICAgIHRoaXMuY2FsY0ZpbmdlclByaW50KCk7XG4gICAgdGhpcy5fX2ludmFsaWRhdGVNdWx0aURyYXdHcm91cCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdGhlIGluZGV4IGJ1ZmZlciBmb3IgdGhpcyBwcmltaXRpdmUsIGVuYWJsaW5nIGluZGV4ZWQgcmVuZGVyaW5nLlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqL1xuICBzZXRJbmRpY2VzKGFjY2Vzc29yOiBBY2Nlc3Nvcikge1xuICAgIHRoaXMuX19vSW5kaWNlcyA9IG5ldyBTb21lKGFjY2Vzc29yKTtcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIGJsZW5kIHNoYXBlIChtb3JwaCkgdGFyZ2V0cyBmb3IgdGhpcyBwcmltaXRpdmUuXG4gICAqIEJsZW5kIHNoYXBlcyBhbGxvdyB2ZXJ0ZXggYW5pbWF0aW9uIGJ5IGludGVycG9sYXRpbmcgYmV0d2VlbiB0YXJnZXQgcG9zaXRpb25zLlxuICAgKiBAcGFyYW0gdGFyZ2V0cyAtIEFycmF5IG9mIGF0dHJpYnV0ZSBtYXBzIHJlcHJlc2VudGluZyBtb3JwaCB0YXJnZXRzXG4gICAqL1xuICBzZXRCbGVuZFNoYXBlVGFyZ2V0cyh0YXJnZXRzOiBBcnJheTxBdHRyaWJ1dGVzPikge1xuICAgIFByaW1pdGl2ZS5fX2lkeFByaW1pdGl2ZVVpZEhhc01vcnBoLnNldChQcmltaXRpdmUuX19wcmltaXRpdmVDb3VudEhhc01vcnBoLCB0aGlzKTtcbiAgICBQcmltaXRpdmUuX19wcmltaXRpdmVVaWRJZHhIYXNNb3JwaC5zZXQodGhpcy5fX3ByaW1pdGl2ZVVpZCwgUHJpbWl0aXZlLl9fcHJpbWl0aXZlQ291bnRIYXNNb3JwaCsrKTtcblxuICAgIHRoaXMuX190YXJnZXRzID0gdGFyZ2V0cztcbiAgICB0aGlzLmNhbGNGaW5nZXJQcmludCgpO1xuICAgIHRoaXMuX19pbnZhbGlkYXRlTXVsdGlEcmF3R3JvdXAoKTtcbiAgfVxuXG4gIHN0YXRpYyBnZXRNb3JwaFVuaWZvcm1EYXRhVGFyZ2V0TnVtYmVycygpOiBDb3VudFtdIHtcbiAgICBjb25zdCB0YXJnZXROdW1iZXJzOiBDb3VudFtdID0gW107XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpOyBpKyspIHtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IFByaW1pdGl2ZS5nZXRQcmltaXRpdmVIYXNNb3JwaChpKSE7XG4gICAgICB0YXJnZXROdW1iZXJzLnB1c2gocHJpbWl0aXZlLnRhcmdldHMubGVuZ3RoKTtcbiAgICB9XG5cbiAgICBpZiAodGFyZ2V0TnVtYmVycy5sZW5ndGggPT09IDApIHtcbiAgICAgIHJldHVybiBbMF07XG4gICAgfVxuXG4gICAgcmV0dXJuIHRhcmdldE51bWJlcnM7XG4gIH1cblxuICBzdGF0aWMgZ2V0TW9ycGhVbmlmb3JtRGF0YU9mZnNldHMoKTogT2Zmc2V0W10ge1xuICAgIGNvbnN0IG9mZnNldHM6IE9mZnNldFtdID0gWzBdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgUHJpbWl0aXZlLmdldFByaW1pdGl2ZUNvdW50SGFzTW9ycGgoKTsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBQcmltaXRpdmUuZ2V0UHJpbWl0aXZlSGFzTW9ycGgoaSkhO1xuICAgICAgb2Zmc2V0cy5wdXNoKG9mZnNldHNbb2Zmc2V0cy5sZW5ndGggLSAxXSArIHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG9mZnNldHM7XG4gIH1cblxuICBzdGF0aWMgZ2V0UHJpbWl0aXZlQ291bnRIYXNNb3JwaCgpIHtcbiAgICByZXR1cm4gdGhpcy5fX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGg7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyBhIGNvcHkgb2YgdGhlIGJsZW5kIHNoYXBlIHRhcmdldHMgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcmV0dXJucyBBIGNvcHkgb2YgdGhlIG1vcnBoIHRhcmdldCBhcnJheVxuICAgKi9cbiAgZ2V0QmxlbmRTaGFwZVRhcmdldHMoKSB7XG4gICAgcmV0dXJuIHRoaXMuX190YXJnZXRzLmNvbmNhdCgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGJsZW5kIHNoYXBlIHRhcmdldHMgYXJyYXkuXG4gICAqIEByZXR1cm5zIFRoZSBhcnJheSBvZiBtb3JwaCB0YXJnZXQgYXR0cmlidXRlc1xuICAgKi9cbiAgZ2V0IHRhcmdldHMoKTogQXJyYXk8QXR0cmlidXRlcz4ge1xuICAgIHJldHVybiB0aGlzLl9fdGFyZ2V0cztcbiAgfVxuXG4gIC8qKlxuICAgKiBDaGVja3MgaWYgdGhpcyBwcmltaXRpdmUgdXNlcyBibGVuZGluZyAodHJhbnNwYXJlbmN5KSBmb3IgcmVuZGVyaW5nLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBtYXRlcmlhbCBoYXMgYmxlbmRpbmcgZW5hYmxlZCwgZmFsc2Ugb3RoZXJ3aXNlXG4gICAqL1xuICBpc0JsZW5kKCkge1xuICAgIGlmICh0aGlzLm1hdGVyaWFsID09IG51bGwgfHwgIXRoaXMubWF0ZXJpYWwuaXNCbGVuZCgpKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGlzIHByaW1pdGl2ZSBpcyBvcGFxdWUgKG5vdCB0cmFuc3BhcmVudCkuXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGhlIHByaW1pdGl2ZSBpcyBvcGFxdWUsIGZhbHNlIGlmIGl0IHVzZXMgYmxlbmRpbmdcbiAgICovXG4gIGlzT3BhcXVlKCkge1xuICAgIHJldHVybiAhdGhpcy5pc0JsZW5kKCk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBHUFUgdmVydGV4IGFuZCBpbmRleCBidWZmZXJzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogVGhpcyBwcmVwYXJlcyB0aGUgcHJpbWl0aXZlIGZvciByZW5kZXJpbmcgYnkgdXBsb2FkaW5nIGRhdGEgdG8gdGhlIEdQVS5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXJzIHdlcmUgY3JlYXRlZCwgZmFsc2UgaWYgdGhleSBhbHJlYWR5IGV4aXN0XG4gICAqL1xuICBjcmVhdGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdHcm91cCAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdmVydGV4SGFuZGxlcyAhPSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5LmNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyKHRoaXMpO1xuXG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyB0aGUgR1BVIHZlcnRleCBhbmQgaW5kZXggYnVmZmVycyB3aXRoIGN1cnJlbnQgZGF0YS5cbiAgICogVXNlZCB3aGVuIHZlcnRleCBkYXRhIGhhcyBiZWVuIG1vZGlmaWVkIGFuZCBuZWVkcyB0byBiZSByZS11cGxvYWRlZC5cbiAgICogQHJldHVybnMgVHJ1ZSBpZiBidWZmZXJzIHdlcmUgdXBkYXRlZCwgZmFsc2UgaWYgbm8gYnVmZmVycyBleGlzdFxuICAgKi9cbiAgdXBkYXRlM0RBUElWZXJ0ZXhEYXRhKCkge1xuICAgIGlmICh0aGlzLl9fbXVsdGlEcmF3R3JvdXAgIT0gbnVsbCkge1xuICAgICAgLy8gVGhlIG11bHRpLWRyYXcgZ3JvdXAgb3ducyB0aGUgbWVyZ2VkIGJ1ZmZlcnMgYW5kIGlzIHJlYnVpbHQgYnkgTXVsdGlEcmF3UmVwb3NpdG9yeS5cbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICBjb25zdCB2ZXJ0ZXhIYW5kbGVzID0gdGhpcy5fX3ZlcnRleEhhbmRsZXMgYXMgVmVydGV4SGFuZGxlcztcbiAgICBpZiAoSXMubm90LmV4aXN0KHRoaXMuX192ZXJ0ZXhIYW5kbGVzKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIC8vIFRoZSBhdHRyaWJ1dGVzIG9yIHRoZSBpbmRpY2VzIGNhbiBjaGFuZ2UgYWZ0ZXIgdGhlIEdQVSBidWZmZXJzIHdlcmUgY3JlYXRlZCAoZm9yXG4gICAgLy8gZXhhbXBsZSB3aGVuIGZhY2Ugbm9ybWFscyBhcmUgYWRkZWQgdG8gYSBtZXNoIHRoYXQgYW5vdGhlciBjb21wb25lbnQgYWxyZWFkeSBsb2FkZWQpLlxuICAgIC8vIFRoZSBleGlzdGluZyBoYW5kbGVzIHRoZW4gZGVzY3JpYmUgYSBkaWZmZXJlbnQgdmVydGV4IGxheW91dCwgc28gdGhlIGJ1ZmZlcnMgaGF2ZSB0b1xuICAgIC8vIGJlIHJlY3JlYXRlZCBpbnN0ZWFkIG9mIHVwZGF0ZWQgdGhyb3VnaCB0aGUgc3RhbGUgaGFuZGxlIGFycmF5LlxuICAgIGNvbnN0IGF0dHJpYnV0ZUNvdW50Q2hhbmdlZCA9IHZlcnRleEhhbmRsZXMudmJvSGFuZGxlcy5sZW5ndGggIT09IHRoaXMuYXR0cmlidXRlQWNjZXNzb3JzLmxlbmd0aDtcbiAgICBjb25zdCBpbmRpY2VzQ2hhbmdlZCA9IElzLmV4aXN0KHZlcnRleEhhbmRsZXMuaWJvSGFuZGxlKSAhPT0gdGhpcy5oYXNJbmRpY2VzKCk7XG4gICAgaWYgKGF0dHJpYnV0ZUNvdW50Q2hhbmdlZCB8fCBpbmRpY2VzQ2hhbmdlZCkge1xuICAgICAgdGhpcy5kZWxldGUzREFQSVZlcnRleERhdGEoKTtcbiAgICAgIHJldHVybiB0aGlzLmNyZWF0ZTNEQVBJVmVydGV4RGF0YSgpO1xuICAgIH1cblxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS51cGRhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcih0aGlzLCB2ZXJ0ZXhIYW5kbGVzKTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgdGhlIEdQVSB2ZXJ0ZXggYW5kIGluZGV4IGJ1ZmZlcnMgZm9yIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBGcmVlcyBHUFUgbWVtb3J5IHdoZW4gdGhlIHByaW1pdGl2ZSBpcyBubyBsb25nZXIgbmVlZGVkLlxuICAgKiBAcmV0dXJucyBUcnVlIGlmIGJ1ZmZlcnMgd2VyZSBkZWxldGVkLCBmYWxzZSBpZiBubyBidWZmZXJzIGV4aXN0XG4gICAqL1xuICBkZWxldGUzREFQSVZlcnRleERhdGEoKSB7XG4gICAgaWYgKHRoaXMuX19tdWx0aURyYXdHcm91cCAhPSBudWxsKSB7XG4gICAgICAvLyBUaGUgZ3JvdXAgb3ducyB0aGUgc2hhcmVkIEdQVSByZXNvdXJjZXMuXG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGlmICh0aGlzLl9fdmVydGV4SGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGNnQXBpUmVzb3VyY2VSZXBvc2l0b3J5ID0gdGhpcy5fX2VuZ2luZS5jZ0FwaVJlc291cmNlUmVwb3NpdG9yeTtcbiAgICBjZ0FwaVJlc291cmNlUmVwb3NpdG9yeS5kZWxldGVWZXJ0ZXhEYXRhUmVzb3VyY2VzKHRoaXMuX192ZXJ0ZXhIYW5kbGVzKTtcbiAgICB0aGlzLl9fdmVydGV4SGFuZGxlcyA9IHVuZGVmaW5lZDtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIEdQVSByZXNvdXJjZSBoYW5kbGVzIGZvciB0aGlzIHByaW1pdGl2ZS5cbiAgICogQHJldHVybnMgVGhlIHZlcnRleCBoYW5kbGVzIGZvciBHUFUgcmVzb3VyY2VzLCBvciB1bmRlZmluZWQgaWYgbm90IGNyZWF0ZWRcbiAgICovXG4gIGdldCB2ZXJ0ZXhIYW5kbGVzKCkge1xuICAgIHJldHVybiB0aGlzLl9fdmVydGV4SGFuZGxlcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDb252ZXJ0cyB0aGlzIGluZGV4ZWQgcHJpbWl0aXZlIHRvIG5vbi1pbmRleGVkIGdlb21ldHJ5LlxuICAgKiBFeHBhbmRzIHZlcnRleCBkYXRhIGJ5IGR1cGxpY2F0aW5nIHZlcnRpY2VzIGFjY29yZGluZyB0byBpbmRpY2VzLlxuICAgKiBUaGlzIGNhbiBpbmNyZWFzZSBtZW1vcnkgdXNhZ2UgYnV0IHNpbXBsaWZpZXMgc29tZSByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAgICovXG4gIGNvbnZlcnRUb1VuaW5kZXhlZEdlb21ldHJ5KCkge1xuICAgIGNvbnN0IGluZGV4QWNjZXNzb3IgPSB0aGlzLmluZGljZXNBY2Nlc3NvcjtcbiAgICBpZiAoaW5kZXhBY2Nlc3NvciA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgaW5kaWNlcyA9IGluZGV4QWNjZXNzb3IuZ2V0VHlwZWRBcnJheSgpO1xuXG4gICAgbGV0IGJ1ZmZlclNpemUgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdGhpcy5hdHRyaWJ1dGVBY2Nlc3NvcnMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGFjY2Vzc29yID0gdGhpcy5hdHRyaWJ1dGVBY2Nlc3NvcnNbaV07XG4gICAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBhY2Nlc3Nvci5jb21wb3NpdGlvblR5cGU7XG4gICAgICBsZXQgY29tcG9zaXRpb25OID0gMDtcbiAgICAgIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWM0LmluZGV4KSB7XG4gICAgICAgIGNvbXBvc2l0aW9uTiA9IDQ7XG4gICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzMuaW5kZXgpIHtcbiAgICAgICAgY29tcG9zaXRpb25OID0gMztcbiAgICAgIH0gZWxzZSBpZiAoY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSBDb21wb3NpdGlvblR5cGUuVmVjMi5pbmRleCkge1xuICAgICAgICBjb21wb3NpdGlvbk4gPSAyO1xuICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5TY2FsYXIuaW5kZXgpIHtcbiAgICAgICAgY29tcG9zaXRpb25OID0gMTtcbiAgICAgIH1cbiAgICAgIGJ1ZmZlclNpemUgKz0gaW5kaWNlcy5sZW5ndGggKiBjb21wb3NpdGlvbk4gKiA0IC8qIGJ5dGVzICovO1xuICAgIH1cblxuICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuX19lbmdpbmUubWVtb3J5TWFuYWdlci5jcmVhdGVCdWZmZXJPbkRlbWFuZChCdWZmZXJVc2UuQ1BVR2VuZXJpYywgYnVmZmVyU2l6ZSwgNCAvKiBieXRlcyAqLyk7XG4gICAgY29uc3QgYnVmZmVyVmlldyA9IGJ1ZmZlclxuICAgICAgLnRha2VCdWZmZXJWaWV3KHtcbiAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogYnVmZmVyU2l6ZSxcbiAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgIGZvciAoY29uc3QgW3NlbWFudGljLCBhY2Nlc3Nvck9sZF0gb2YgdGhpcy5fX2F0dHJpYnV0ZXMpIHtcbiAgICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGFjY2Vzc29yT2xkLmNvbXBvc2l0aW9uVHlwZTtcblxuICAgICAgY29uc3QgYWNjZXNzb3JOZXc6IEFjY2Vzc29yID0gYnVmZmVyVmlld1xuICAgICAgICAudGFrZUFjY2Vzc29yKHtcbiAgICAgICAgICBjb21wb3NpdGlvblR5cGUsXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogYWNjZXNzb3JPbGQuY29tcG9uZW50VHlwZSxcbiAgICAgICAgICBjb3VudDogaW5kaWNlcy5sZW5ndGgsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluZGljZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgICAgY29uc3QgaWR4ID0gaW5kaWNlc1tpXTtcbiAgICAgICAgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzQuaW5kZXgpIHtcbiAgICAgICAgICBjb25zdCB2ZWM0ID0gYWNjZXNzb3JPbGQuZ2V0VmVjNChpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRWZWM0KGksIHZlYzQueCwgdmVjNC55LCB2ZWM0LnosIHZlYzQudywge30pO1xuICAgICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlZlYzMuaW5kZXgpIHtcbiAgICAgICAgICBjb25zdCB2ZWMzID0gYWNjZXNzb3JPbGQuZ2V0VmVjMyhpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRWZWMzKGksIHZlYzMueCwgdmVjMy55LCB2ZWMzLnosIHt9KTtcbiAgICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IENvbXBvc2l0aW9uVHlwZS5WZWMyLmluZGV4KSB7XG4gICAgICAgICAgY29uc3QgdmVjMiA9IGFjY2Vzc29yT2xkLmdldFZlYzIoaWR4LCB7fSk7XG4gICAgICAgICAgYWNjZXNzb3JOZXcuc2V0VmVjMihpLCB2ZWMyLngsIHZlYzIueSwge30pO1xuICAgICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gQ29tcG9zaXRpb25UeXBlLlNjYWxhci5pbmRleCkge1xuICAgICAgICAgIGNvbnN0IHNjYWxhciA9IGFjY2Vzc29yT2xkLmdldFNjYWxhcihpZHgsIHt9KTtcbiAgICAgICAgICBhY2Nlc3Nvck5ldy5zZXRTY2FsYXIoaSwgc2NhbGFyLCB7fSk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgdGhpcy5zZXRWZXJ0ZXhBdHRyaWJ1dGUoYWNjZXNzb3JOZXcsIHNlbWFudGljKTtcbiAgICB9XG5cbiAgICB0aGlzLnJlbW92ZUluZGljZXMoKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQZXJmb3JtcyByYXkgY2FzdGluZyBhZ2FpbnN0IHRoaXMgcHJpbWl0aXZlJ3MgZ2VvbWV0cnkuXG4gICAqIFRlc3RzIGludGVyc2VjdGlvbiBiZXR3ZWVuIGEgcmF5IGFuZCB0aGUgdHJpYW5nbGVzIG9mIHRoaXMgcHJpbWl0aXZlLlxuICAgKiBAcGFyYW0gb3JpZ1ZlYzMgLSBUaGUgb3JpZ2luIHBvaW50IG9mIHRoZSByYXlcbiAgICogQHBhcmFtIGRpclZlYzMgLSBUaGUgZGlyZWN0aW9uIHZlY3RvciBvZiB0aGUgcmF5IChzaG91bGQgYmUgbm9ybWFsaXplZClcbiAgICogQHBhcmFtIGlzRnJvbnRGYWNlUGlja2FibGUgLSBXaGV0aGVyIGZyb250LWZhY2luZyB0cmlhbmdsZXMgY2FuIGJlIGhpdFxuICAgKiBAcGFyYW0gaXNCYWNrRmFjZVBpY2thYmxlIC0gV2hldGhlciBiYWNrLWZhY2luZyB0cmlhbmdsZXMgY2FuIGJlIGhpdFxuICAgKiBAcGFyYW0gZG90VGhyZXNob2xkIC0gVGhyZXNob2xkIGZvciBkZXRlcm1pbmluZyBmcm9udC9iYWNrIGZhY2Ugb3JpZW50YXRpb25cbiAgICogQHBhcmFtIGhhc0ZhY2VOb3JtYWwgLSBXaGV0aGVyIHRvIHVzZSBmYWNlIG5vcm1hbHMgZm9yIGN1bGxpbmdcbiAgICogQHJldHVybnMgUmF5IGNhc3RpbmcgcmVzdWx0IHdpdGggaW50ZXJzZWN0aW9uIGRhdGEgb3IgZmFpbHVyZSBpbmRpY2F0aW9uXG4gICAqL1xuICBjYXN0UmF5KFxuICAgIG9yaWdWZWMzOiBJVmVjdG9yMyxcbiAgICBkaXJWZWMzOiBJVmVjdG9yMyxcbiAgICBpc0Zyb250RmFjZVBpY2thYmxlOiBib29sZWFuLFxuICAgIGlzQmFja0ZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBkb3RUaHJlc2hvbGQ6IG51bWJlcixcbiAgICBoYXNGYWNlTm9ybWFsOiBib29sZWFuXG4gICk6IFJheWNhc3RSZXN1bHRFeDEge1xuICAgIGxldCBjdXJyZW50U2hvcnRlc3RUID0gTnVtYmVyLk1BWF9WQUxVRTtcbiAgICBsZXQgaW5jcmVtZW50TnVtID0gMzsgLy8gZ2wuVFJJQU5HTEVTXG4gICAgaWYgKHRoaXMuX19tb2RlID09PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlU3RyaXApIHtcbiAgICAgIC8vIGdsLlRSSUFOR0xFX1NUUklQXG4gICAgICBpbmNyZW1lbnROdW0gPSAxO1xuICAgIH0gZWxzZSBpZiAodGhpcy5fX21vZGUgPT09IFByaW1pdGl2ZU1vZGUuUG9pbnRzKSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBsZXQgX2hpdFBvczBJbmRleEJhc2UgPSAwO1xuICAgIGxldCBfaGl0UG9zMUluZGV4QmFzZSA9IDA7XG4gICAgbGV0IF9oaXRQb3MySW5kZXhCYXNlID0gMDtcbiAgICBsZXQgdSA9IDA7XG4gICAgbGV0IHYgPSAwO1xuICAgIGlmICh0aGlzLmhhc0luZGljZXMoKSkge1xuICAgICAgY29uc3QgaW5kaWNlcyA9IHRoaXMuX19vSW5kaWNlcy51bndyYXBGb3JjZSgpO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBpbmRpY2VzLmVsZW1lbnRDb3VudCAtIDI7IGkrKykge1xuICAgICAgICBjb25zdCBqID0gaSAqIGluY3JlbWVudE51bTtcbiAgICAgICAgaWYgKGogKyAyID4gaW5kaWNlcy5lbGVtZW50Q291bnQgLSAxKSB7XG4gICAgICAgICAgLy8gZ2wuVFJJQU5HTEVTXG4gICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgcG9zMEluZGV4QmFzZSA9IGluZGljZXMuZ2V0U2NhbGFyKGosIHt9KTtcbiAgICAgICAgY29uc3QgcG9zMUluZGV4QmFzZSA9IGluZGljZXMuZ2V0U2NhbGFyKGogKyAxLCB7fSk7XG4gICAgICAgIGNvbnN0IHBvczJJbmRleEJhc2UgPSBpbmRpY2VzLmdldFNjYWxhcihqICsgMiwge30pO1xuICAgICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2FzdFJheUlubmVyVG9tYXNNb2xsZXIoXG4gICAgICAgICAgb3JpZ1ZlYzMsXG4gICAgICAgICAgZGlyVmVjMyxcbiAgICAgICAgICBpLFxuICAgICAgICAgIHBvczBJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMUluZGV4QmFzZSxcbiAgICAgICAgICBwb3MySW5kZXhCYXNlLFxuICAgICAgICAgIGlzRnJvbnRGYWNlUGlja2FibGUsXG4gICAgICAgICAgaXNCYWNrRmFjZVBpY2thYmxlLFxuICAgICAgICAgIGRvdFRocmVzaG9sZCxcbiAgICAgICAgICBoYXNGYWNlTm9ybWFsXG4gICAgICAgICk7XG4gICAgICAgIGlmIChJcy5mYWxzZShyZXN1bHQpIHx8IElzLm5vdC5leGlzdChyZXN1bHQuZGF0YSkpIHtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBpZiAocmVzdWx0LmRhdGEudCA8IGN1cnJlbnRTaG9ydGVzdFQpIHtcbiAgICAgICAgICAgIGN1cnJlbnRTaG9ydGVzdFQgPSByZXN1bHQuZGF0YS50O1xuICAgICAgICAgICAgdSA9IHJlc3VsdC5kYXRhLnU7XG4gICAgICAgICAgICB2ID0gcmVzdWx0LmRhdGEudjtcbiAgICAgICAgICAgIF9oaXRQb3MwSW5kZXhCYXNlID0gcG9zMEluZGV4QmFzZTtcbiAgICAgICAgICAgIF9oaXRQb3MxSW5kZXhCYXNlID0gcG9zMUluZGV4QmFzZTtcbiAgICAgICAgICAgIF9oaXRQb3MySW5kZXhCYXNlID0gcG9zMkluZGV4QmFzZTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgbGV0IGVsZW1lbnRDb3VudCA9IDA7XG4gICAgICBmb3IgKGNvbnN0IGFjY2Vzc29yIG9mIHRoaXMuX19hdHRyaWJ1dGVzLnZhbHVlcygpKSB7XG4gICAgICAgIGVsZW1lbnRDb3VudCA9IGFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGZvciAobGV0IGkgPSAwOyBpICsgMiA8IGVsZW1lbnRDb3VudDsgaSArPSBpbmNyZW1lbnROdW0pIHtcbiAgICAgICAgY29uc3QgcG9zMEluZGV4QmFzZSA9IGk7XG4gICAgICAgIGNvbnN0IHBvczFJbmRleEJhc2UgPSBpICsgMTtcbiAgICAgICAgY29uc3QgcG9zMkluZGV4QmFzZSA9IGkgKyAyO1xuICAgICAgICBjb25zdCByZXN1bHQgPSB0aGlzLl9fY2FzdFJheUlubmVyVG9tYXNNb2xsZXIoXG4gICAgICAgICAgb3JpZ1ZlYzMsXG4gICAgICAgICAgZGlyVmVjMyxcbiAgICAgICAgICBpLFxuICAgICAgICAgIHBvczBJbmRleEJhc2UsXG4gICAgICAgICAgcG9zMUluZGV4QmFzZSxcbiAgICAgICAgICBwb3MySW5kZXhCYXNlLFxuICAgICAgICAgIGlzRnJvbnRGYWNlUGlja2FibGUsXG4gICAgICAgICAgaXNCYWNrRmFjZVBpY2thYmxlLFxuICAgICAgICAgIGRvdFRocmVzaG9sZCxcbiAgICAgICAgICBoYXNGYWNlTm9ybWFsXG4gICAgICAgICk7XG4gICAgICAgIGlmIChyZXN1bHQucmVzdWx0ICYmIElzLmRlZmluZWQocmVzdWx0LmRhdGEpKSB7XG4gICAgICAgICAgY29uc3QgdCA9IHJlc3VsdC5kYXRhLnQ7XG4gICAgICAgICAgaWYgKHQgPCBjdXJyZW50U2hvcnRlc3RUKSB7XG4gICAgICAgICAgICBjdXJyZW50U2hvcnRlc3RUID0gdDtcbiAgICAgICAgICAgIHUgPSByZXN1bHQuZGF0YS51O1xuICAgICAgICAgICAgdiA9IHJlc3VsdC5kYXRhLnY7XG4gICAgICAgICAgICBfaGl0UG9zMEluZGV4QmFzZSA9IHBvczBJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMUluZGV4QmFzZSA9IHBvczFJbmRleEJhc2U7XG4gICAgICAgICAgICBfaGl0UG9zMkluZGV4QmFzZSA9IHBvczJJbmRleEJhc2U7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKGN1cnJlbnRTaG9ydGVzdFQgPT09IE51bWJlci5NQVhfVkFMVUUpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICB9O1xuICAgIH1cbiAgICBjb25zdCBjdXJyZW50U2hvcnRlc3RJbnRlcnNlY3RlZFBvc1ZlYzMgPSBWZWN0b3IzLmZyb21Db3B5MyhcbiAgICAgIGRpclZlYzMueCAqIGN1cnJlbnRTaG9ydGVzdFQgKyBvcmlnVmVjMy54LFxuICAgICAgZGlyVmVjMy55ICogY3VycmVudFNob3J0ZXN0VCArIG9yaWdWZWMzLnksXG4gICAgICBkaXJWZWMzLnogKiBjdXJyZW50U2hvcnRlc3RUICsgb3JpZ1ZlYzMuelxuICAgICk7XG4gICAgcmV0dXJuIHtcbiAgICAgIHJlc3VsdDogdHJ1ZSxcbiAgICAgIGRhdGE6IHtcbiAgICAgICAgdDogY3VycmVudFNob3J0ZXN0VCxcbiAgICAgICAgdSxcbiAgICAgICAgdixcbiAgICAgICAgcG9zaXRpb246IGN1cnJlbnRTaG9ydGVzdEludGVyc2VjdGVkUG9zVmVjMyxcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbnRlcm5hbCByYXktdHJpYW5nbGUgaW50ZXJzZWN0aW9uIHRlc3QgdXNpbmcgVG9tYXMgTVx1MDBGNmxsZXIgYWxnb3JpdGhtLlxuICAgKiBAcGFyYW0gb3JpZ1ZlYzMgLSBSYXkgb3JpZ2luXG4gICAqIEBwYXJhbSBkaXJWZWMzIC0gUmF5IGRpcmVjdGlvblxuICAgKiBAcGFyYW0gaSAtIFRyaWFuZ2xlIGluZGV4XG4gICAqIEBwYXJhbSBwb3MwSW5kZXhCYXNlIC0gRmlyc3QgdmVydGV4IGluZGV4XG4gICAqIEBwYXJhbSBwb3MxSW5kZXhCYXNlIC0gU2Vjb25kIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gcG9zMkluZGV4QmFzZSAtIFRoaXJkIHZlcnRleCBpbmRleFxuICAgKiBAcGFyYW0gaXNGcm9udEZhY2VQaWNrYWJsZSAtIFdoZXRoZXIgZnJvbnQgZmFjZXMgYXJlIHBpY2thYmxlXG4gICAqIEBwYXJhbSBpc0JhY2tGYWNlUGlja2FibGUgLSBXaGV0aGVyIGJhY2sgZmFjZXMgYXJlIHBpY2thYmxlXG4gICAqIEBwYXJhbSBkb3RUaHJlc2hvbGQgLSBOb3JtYWwgZG90IHByb2R1Y3QgdGhyZXNob2xkXG4gICAqIEBwYXJhbSBoYXNGYWNlTm9ybWFsIC0gV2hldGhlciB0byB1c2UgZmFjZSBub3JtYWxzXG4gICAqIEByZXR1cm5zIEludGVyc2VjdGlvbiByZXN1bHQgd2l0aCBiYXJ5Y2VudHJpYyBjb29yZGluYXRlc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2Nhc3RSYXlJbm5lclRvbWFzTW9sbGVyKFxuICAgIG9yaWdWZWMzOiBJVmVjdG9yMyxcbiAgICBkaXJWZWMzOiBJVmVjdG9yMyxcbiAgICBpOiBJbmRleCxcbiAgICBwb3MwSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MxSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MySW5kZXhCYXNlOiBJbmRleCxcbiAgICBpc0Zyb250RmFjZVBpY2thYmxlOiBib29sZWFuLFxuICAgIGlzQmFja0ZhY2VQaWNrYWJsZTogYm9vbGVhbixcbiAgICBkb3RUaHJlc2hvbGQ6IG51bWJlcixcbiAgICBoYXNGYWNlTm9ybWFsOiBib29sZWFuXG4gICk6IFJheWNhc3RSZXN1bHQge1xuICAgIGlmIChoYXNGYWNlTm9ybWFsKSB7XG4gICAgICBjb25zdCBub3JtYWxBY2Nlc3NvciA9IHRoaXMuX19hdHRyaWJ1dGVzLmdldChWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWik7XG4gICAgICBpZiAobm9ybWFsQWNjZXNzb3IpIHtcbiAgICAgICAgY29uc3Qgbm9ybWFsID0gbm9ybWFsQWNjZXNzb3IuZ2V0VmVjMyhpLCB7fSk7XG4gICAgICAgIGlmIChub3JtYWwuZG90KGRpclZlYzMpIDwgZG90VGhyZXNob2xkICYmICFpc0Zyb250RmFjZVBpY2thYmxlKSB7XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgICAgfTtcbiAgICAgICAgfVxuICAgICAgICBpZiAobm9ybWFsLmRvdChkaXJWZWMzKSA+IC1kb3RUaHJlc2hvbGQgJiYgIWlzQmFja0ZhY2VQaWNrYWJsZSkge1xuICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICAgIH07XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcbiAgICBjb25zdCBwb3MwVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MwSW5kZXhCYXNlLCB7fSk7XG4gICAgY29uc3QgcG9zMVZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMUluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczJWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczJJbmRleEJhc2UsIHt9KTtcblxuICAgIGNvbnN0IGUxID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIGNvbnN0IGUyID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuICAgIGNvbnN0IHB2ZWMgPSBNdXRhYmxlVmVjdG9yMy56ZXJvKCk7XG4gICAgY29uc3QgdHZlYyA9IE11dGFibGVWZWN0b3IzLnplcm8oKTtcbiAgICBjb25zdCBxdmVjID0gTXV0YWJsZVZlY3RvcjMuemVybygpO1xuXG4gICAgbGV0IHUgPSAwO1xuICAgIGxldCB2ID0gMDtcblxuICAgIE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8ocG9zMVZlYzMsIHBvczBWZWMzLCBlMSk7XG4gICAgTXV0YWJsZVZlY3RvcjMuc3VidHJhY3RUbyhwb3MyVmVjMywgcG9zMFZlYzMsIGUyKTtcblxuICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8oZGlyVmVjMywgZTIsIHB2ZWMpO1xuICAgIGNvbnN0IGRldCA9IFZlY3RvcjMuZG90KGUxLCBwdmVjKTtcblxuICAgIGlmIChkZXQgPiAwLjAwMDEpIHtcbiAgICAgIE11dGFibGVWZWN0b3IzLnN1YnRyYWN0VG8ob3JpZ1ZlYzMsIHBvczBWZWMzLCB0dmVjKTtcbiAgICAgIHUgPSBWZWN0b3IzLmRvdCh0dmVjLCBwdmVjKTtcbiAgICAgIGlmICh1IDwgMC4wIHx8IHUgPiBkZXQpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICB9O1xuICAgICAgfVxuICAgICAgTXV0YWJsZVZlY3RvcjMuY3Jvc3NUbyh0dmVjLCBlMSwgcXZlYyk7XG4gICAgICB2ID0gVmVjdG9yMy5kb3QoZGlyVmVjMywgcXZlYyk7XG4gICAgICBpZiAodiA8IDAuMCB8fCB1ICsgdiA+IGRldCkge1xuICAgICAgICByZXR1cm4ge1xuICAgICAgICAgIHJlc3VsdDogZmFsc2UsXG4gICAgICAgIH07XG4gICAgICB9XG4gICAgfSBlbHNlIGlmIChkZXQgPCAtMC4wMDAxKSB7XG4gICAgICBNdXRhYmxlVmVjdG9yMy5zdWJ0cmFjdFRvKG9yaWdWZWMzLCBwb3MwVmVjMywgdHZlYyk7XG4gICAgICB1ID0gVmVjdG9yMy5kb3QodHZlYywgcHZlYyk7XG4gICAgICBpZiAodSA+IDAuMCB8fCB1IDwgZGV0KSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgcmVzdWx0OiBmYWxzZSxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICAgIE11dGFibGVWZWN0b3IzLmNyb3NzVG8odHZlYywgZTEsIHF2ZWMpO1xuICAgICAgdiA9IFZlY3RvcjMuZG90KGRpclZlYzMsIHF2ZWMpO1xuICAgICAgaWYgKHYgPiAwLjAgfHwgdSArIHYgPCBkZXQpIHtcbiAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgICB9O1xuICAgICAgfVxuICAgIH0gZWxzZSB7XG4gICAgICByZXR1cm4ge1xuICAgICAgICByZXN1bHQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBpbnZfZGV0ID0gMS4wIC8gZGV0O1xuXG4gICAgbGV0IHQgPSBWZWN0b3IzLmRvdChlMiwgcXZlYyk7XG4gICAgdCAqPSBpbnZfZGV0O1xuICAgIHUgKj0gaW52X2RldDtcbiAgICB2ICo9IGludl9kZXQ7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcmVzdWx0OiB0cnVlLFxuICAgICAgZGF0YToge1xuICAgICAgICB0LFxuICAgICAgICB1LFxuICAgICAgICB2LFxuICAgICAgfSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIENhbGN1bGF0ZXMgdGhlIG5vcm1hbCB2ZWN0b3IgZnJvbSBVViBjb29yZGluYXRlc1xuICAgKiBAcGFyYW0gcG9zMEluZGV4QmFzZSBJbmRleCBvZiBmaXJzdCBwb3NpdGlvblxuICAgKiBAcGFyYW0gcG9zMUluZGV4QmFzZSBJbmRleCBvZiBzZWNvbmQgcG9zaXRpb25cbiAgICogQHBhcmFtIHBvczJJbmRleEJhc2UgSW5kZXggb2YgdGhpcmQgcG9zaXRpb25cbiAgICogQHBhcmFtIHUgVSBjb29yZGluYXRlXG4gICAqIEBwYXJhbSB2IFYgY29vcmRpbmF0ZVxuICAgKiBAcmV0dXJucyBUaGUgY2FsY3VsYXRlZCBub3JtYWwgdmVjdG9yXG4gICAqL1xuICBwcml2YXRlIF9fY2FsY05vcm1hbEZyb21VVihcbiAgICBwb3MwSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MxSW5kZXhCYXNlOiBJbmRleCxcbiAgICBwb3MySW5kZXhCYXNlOiBJbmRleCxcbiAgICB1OiBudW1iZXIsXG4gICAgdjogbnVtYmVyXG4gICk6IElWZWN0b3IzIHtcbiAgICBjb25zdCBmRGF0ID0gMS4wIC0gdSAtIHY7XG5cbiAgICBjb25zdCBwb3NpdGlvbkFjY2Vzc29yID0gdGhpcy5fX2F0dHJpYnV0ZXMuZ2V0KFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopITtcbiAgICBjb25zdCBwb3MwVmVjMyA9IHBvc2l0aW9uQWNjZXNzb3IuZ2V0VmVjMyhwb3MwSW5kZXhCYXNlLCB7fSk7XG4gICAgY29uc3QgcG9zMVZlYzMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMocG9zMUluZGV4QmFzZSwge30pO1xuICAgIGNvbnN0IHBvczJWZWMzID0gcG9zaXRpb25BY2Nlc3Nvci5nZXRWZWMzKHBvczJJbmRleEJhc2UsIHt9KTtcblxuICAgIGNvbnN0IHBvczAgPSBWZWN0b3IzLm11bHRpcGx5KHBvczBWZWMzLCBmRGF0KTtcbiAgICBjb25zdCBwb3MxID0gVmVjdG9yMy5tdWx0aXBseShwb3MxVmVjMywgdSk7XG4gICAgY29uc3QgcG9zMiA9IFZlY3RvcjMubXVsdGlwbHkocG9zMlZlYzMsIHYpO1xuICAgIGNvbnN0IGludGVyc2VjdGVkUG9zVmVjMyA9IE11dGFibGVWZWN0b3IzLnplcm8oKS5hZGQocG9zMCkuYWRkKHBvczEpLmFkZChwb3MyKTtcbiAgICByZXR1cm4gaW50ZXJzZWN0ZWRQb3NWZWMzO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBRUEsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxpQkFBaUI7QUFDMUIsU0FBUyxxQkFBNkM7QUFDdEQsU0FBUyx1QkFBaUQ7QUFDMUQsU0FBUyxxQkFBNkM7QUFDdEQsU0FBUyx1QkFBa0U7QUFDM0UsU0FBUyxpQ0FBaUM7QUFFMUMsU0FBUyxZQUFZO0FBRXJCLFNBQVMsc0JBQXNCO0FBQy9CLFNBQVMsZUFBZTtBQUV4QixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxNQUFtQixZQUFZO0FBQ3hDLFNBQVMsbUJBQW1CO0FBSTVCO0FBQUEsRUFHRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxPQUtLO0FBb0JBLElBQU0sYUFBTixNQUFNLG1CQUFrQixTQUFTO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQXNDdEMsWUFBWSxRQUFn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QUFzRCxvQkFBSSxJQUFJO0FBdEJsRSxXQXVCSUMsS0FBbUQsb0JBQUksSUFBSTtBQXZCL0QsV0F3QklRLEtBQTJCO0FBeEIvQixXQTBCSUQsS0FBOEIsZUFBZSxLQUFLO0FBMUJ0RCxXQThCSU4sS0FBdUI7QUE5QmpDLElBQU0sWUFBTjsiLAogICJuYW1lcyI6IFsiX19tb2RlIiwgIl9fbWF0ZXJpYWxWYXJpYW50cyIsICJfX2N1cnJlbnRWYXJpYW50TmFtZSIsICJfX2F0dHJpYnV0ZXMiLCAiX19vSW5kaWNlcyIsICJfX3ByaW1pdGl2ZVVpZCIsICJfX2FhYmIiLCAiX190YXJnZXRzIiwgIl9fbXVsdGlEcmF3RW50cnlJbmRleCIsICJfX2xhdGVzdFBvc2l0aW9uQWNjZXNzb3JWZXJzaW9uIiwgIl9fcG9zaXRpb25BY2Nlc3NvclZlcnNpb24iLCAiX19maW5nZXJQcmludCIsICJfX2VuZ2luZSIsICJfX2RlZmF1bHRNYXRlcmlhbCIsICJfX21hdGVyaWFsIiwgIl9fbXVsdGlEcmF3R3JvdXAiLCAiX192ZXJ0ZXhIYW5kbGVzIiwgIl9fcHJpbWl0aXZlVWlkSWR4SGFzTW9ycGgiLCAiX19pZHhQcmltaXRpdmVVaWRIYXNNb3JwaCIsICJfX3ZhcmlhbnRVcGRhdGVDb3VudCIsICJfX3NldFByaW1pdGl2ZVR5cGVTb3J0S2V5IiwgIl9faW52YWxpZGF0ZU11bHRpRHJhd0dyb3VwIiwgIl9fbWVzaCIsICJfX3ByaW1pdGl2ZXMiLCAiX19wcmltaXRpdmVDb3VudCIsICJfX3RtcFZlYzNfMCIsICJfX3ByaW1pdGl2ZUNvdW50SGFzTW9ycGgiLCAiX19jYXN0UmF5SW5uZXJUb21hc01vbGxlciIsICJfX2NhbGNOb3JtYWxGcm9tVVYiXQp9Cg==
