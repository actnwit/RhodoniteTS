import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import {
  VertexAttribute,
  type VertexAttributeSemanticsJoinedString,
} from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Accessor } from '../../foundation/memory/Accessor';
import { CGAPIResourceRepository, type VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Index, TypedArray, WebGLResourceHandle } from '../../types/CommonTypes';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { MultiDrawGroup } from '../draw/MultiDraw';
import type { WebGLResource } from '../resources/WebGLResourceRepository';

/** How one vertex attribute reads its vertex buffer. */
type VertexAttributeLayout = {
  slot: Index;
  componentCount: number;
  componentType: GLenum;
  normalized: boolean;
  byteStride: number;
  /**
   * Whether the shader input is an integer type. The binding kind follows the shader input type, not the accessor
   * storage type: normalized integer accessors (e.g. COLOR_0 as UNSIGNED_BYTE normalized) feed a floating-point
   * shader input and must use vertexAttribPointer.
   */
  isInteger: boolean;
};

/** A tightly packed uint32 per-vertex attribute. */
const PER_VERTEX_UINT_ATTRIBUTE = (slot: Index): VertexAttributeLayout => ({
  slot,
  componentCount: 1,
  componentType: ComponentType.UnsignedInt.index,
  normalized: false,
  byteStride: 4,
  isInteger: true,
});

/** Whether a resource handle refers to a resource. Handles start at 0, so 0 is a valid handle. */
function isValidHandle(handle: WebGLResourceHandle | undefined): handle is WebGLResourceHandle {
  return handle != null && handle >= 0;
}

/** Enables a vertex attribute and points it at offset 0 of the bound ARRAY_BUFFER. */
function enableVertexAttribute(gl: WebGL2RenderingContext, layout: VertexAttributeLayout) {
  gl.enableVertexAttribArray(layout.slot);
  if (layout.isInteger) {
    gl.vertexAttribIPointer(layout.slot, layout.componentCount, layout.componentType, layout.byteStride, 0);
  } else {
    gl.vertexAttribPointer(
      layout.slot,
      layout.componentCount,
      layout.componentType,
      layout.normalized,
      layout.byteStride,
      0
    );
  }
}

/**
 * Sets the generic value (0, 0, 0, 0) for the integer attributes that are not in `semantics`.
 *
 * This is necessary because WebGL's default generic vertex attribute is float type, which causes a type mismatch
 * with integer shader inputs (uvec4, ivec4). disableVertexAttribArray alone does not avoid the type check.
 *
 * @param semantics - The joined semantics of the attributes that have a vertex buffer
 * @param skipInstanceAndMaterialSid - Leave the instance and materialSID slots alone, because the caller sets them
 */
function setDefaultIntegerAttributes(
  gl: WebGL2RenderingContext,
  semantics: readonly VertexAttributeSemanticsJoinedString[],
  skipInstanceAndMaterialSid: boolean
) {
  for (const intAttr of VertexAttribute.integerTypeAttributes) {
    const slot = intAttr.getAttributeSlot();
    if (
      skipInstanceAndMaterialSid &&
      (intAttr === VertexAttribute.Instance || intAttr === VertexAttribute.MaterialSid)
    ) {
      continue;
    }
    const hasAttribute = semantics.some(semantic => VertexAttribute.toAttributeSlotFromJoinedString(semantic) === slot);
    if (!hasAttribute) {
      gl.disableVertexAttribArray(slot);
      gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
    }
  }
}

/**
 * What `WebGLVertexBuffers` needs from the resource repository that owns it.
 */
export interface WebGLVertexBufferResources {
  /** The current context wrapper, which is replaced when a context is added. */
  getContextWrapper(): WebGLContextWrapper | undefined;
  /** Registers a WebGL object and returns its resource handle. */
  registerResource(obj: WebGLResource): WebGLResourceHandle;
  /** Returns the WebGL object of a resource handle. */
  getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null;
  /** Forgets a resource handle (the WebGL object is deleted by the caller). */
  deleteWebGLResource(handle: WebGLResourceHandle): void;
}

/**
 * Creates, updates and deletes the vertex buffers, index buffers and vertex array objects of the WebGL2 backend, and
 * sets up the vertex attributes of a vertex array object.
 *
 * Owned by `WebGLResourceRepository`, which exposes these operations through its public methods.
 */
export class WebGLVertexBuffers {
  private __resources: WebGLVertexBufferResources;

  constructor(resources: WebGLVertexBufferResources) {
    this.__resources = resources;
  }

  /** The current context wrapper; throws when no context has been added. */
  private get __glw(): WebGLContextWrapper {
    const glw = this.__resources.getContextWrapper();
    if (glw == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }
    return glw;
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  /**
   * Creates a buffer object for `target` with STATIC_DRAW data and registers it.
   *
   * The vertex array is unbound first, so that binding an ELEMENT_ARRAY_BUFFER does not change the VAO bound by
   * the caller.
   */
  private __createBuffer(target: GLenum, data: AllowSharedBufferSource): WebGLResourceHandle {
    const glw = this.__glw;
    const gl = glw.getRawContext();

    glw.bindVertexArray(null);
    const buffer = gl.createBuffer();
    const resourceHandle = this.__registerResource(buffer!);

    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    gl.bindBuffer(target, null);

    return resourceHandle;
  }

  /**
   * Overwrites the beginning of a registered buffer object with `data`.
   *
   * @param unbindVertexArray - Whether to unbind the vertex array first. An ELEMENT_ARRAY_BUFFER binding is part of
   *   the VAO state, so updating an index buffer must unbind it; an ARRAY_BUFFER binding is not.
   */
  private __updateBuffer(
    target: GLenum,
    resourceHandle: WebGLResourceHandle,
    data: AllowSharedBufferSource,
    unbindVertexArray: boolean,
    bufferName: 'IBO' | 'VBO'
  ) {
    const glw = this.__glw;
    const gl = glw.getRawContext();

    const buffer = this.getWebGLResource(resourceHandle) as WebGLBuffer | null;
    if (buffer == null) {
      throw new Error(`Not found ${bufferName}.`);
    }

    if (unbindVertexArray) {
      glw.bindVertexArray(null);
    }
    gl.bindBuffer(target, buffer);
    gl.bufferSubData(target, 0, data);
    gl.bindBuffer(target, null);
  }

  /** Deletes a registered buffer object and forgets its handle. */
  private __deleteBuffer(resourceHandle: WebGLResourceHandle) {
    const buffer = this.getWebGLResource(resourceHandle) as WebGLBuffer;
    this.__glw.getRawContext().deleteBuffer(buffer);
    this.__resources.deleteWebGLResource(resourceHandle);
  }

  /**
   * Creates an index buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing index data
   * @returns The handle of the created index buffer
   * @throws Error if no WebGL context is available
   */
  createIndexBuffer(accessor: Accessor) {
    const gl = this.__glw.getRawContext();
    return this.__createBuffer(gl.ELEMENT_ARRAY_BUFFER, accessor.getTypedArray());
  }

  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor: Accessor, resourceHandle: number) {
    const gl = this.__glw.getRawContext();
    this.__updateBuffer(gl.ELEMENT_ARRAY_BUFFER, resourceHandle, accessor.getTypedArray(), true, 'IBO');
  }

  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor: Accessor) {
    const gl = this.__glw.getRawContext();
    return this.__createBuffer(gl.ARRAY_BUFFER, accessor.getUint8Array());
  }

  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray: TypedArray) {
    const gl = this.__glw.getRawContext();
    return this.__createBuffer(gl.ARRAY_BUFFER, typedArray);
  }

  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray: TypedArray) {
    const gl = this.__glw.getRawContext();
    return this.__createBuffer(gl.ELEMENT_ARRAY_BUFFER, typedArray);
  }

  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor: Accessor, resourceHandle: number) {
    const gl = this.__glw.getRawContext();
    // The GPU buffer was created from the accessor's data, not from the whole buffer view.
    // Using the buffer view here could write past the end of the buffer when the view is
    // shared with other accessors (or is otherwise larger than the accessor).
    this.__updateBuffer(gl.ARRAY_BUFFER, resourceHandle, accessor.getUint8Array(), true, 'VBO');
  }

  /**
   * Overwrites the beginning of an existing vertex buffer with the given typed array.
   *
   * The vertex array binding is left untouched: the ARRAY_BUFFER binding is not part of the VAO state,
   * so this can be called between draw calls without disturbing the bound VAO.
   *
   * @param resourceHandle - The handle of the vertex buffer to update
   * @param typedArray - The data written from the beginning of the buffer
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBufferWithTypedArray(resourceHandle: WebGLResourceHandle, typedArray: TypedArray) {
    const gl = this.__glw.getRawContext();
    this.__updateBuffer(gl.ARRAY_BUFFER, resourceHandle, typedArray, false, 'VBO');
  }

  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    const vao = this.__glw.createVertexArray();
    if (vao == null) {
      return undefined;
    }
    return this.__registerResource(vao);
  }

  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles {
    const iboHandle = primitive.hasIndices() ? this.createIndexBuffer(primitive.indicesAccessor!) : undefined;

    const attributesFlags: boolean[] = new Array(VertexAttribute.AttributeTypeNumber).fill(false);
    const vboHandles: Array<WebGLResourceHandle> = [];
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const vboHandle = this.createVertexBuffer(accessor);
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      attributesFlags[slotIdx] = true;
      vboHandles.push(vboHandle);
    });

    return {
      vaoHandle: -1,
      iboHandle,
      vboHandles,
      attributesFlags,
      setComplete: false,
    };
  }

  /**
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive: Primitive, vertexHandles: VertexHandles) {
    if (isValidHandle(vertexHandles.iboHandle)) {
      this.updateIndexBuffer(primitive.indicesAccessor as Accessor, vertexHandles.iboHandle);
    }

    const attributeAccessors = primitive.attributeAccessors;
    for (let i = 0; i < attributeAccessors.length; i++) {
      this.updateVertexBuffer(attributeAccessors[i], vertexHandles.vboHandles[i]);
    }
  }

  /**
   * Configures vertex data for rendering by setting up VAO with VBOs and IBO.
   * This method binds vertex arrays, index buffers, and configures vertex attribute pointers.
   *
   * @param handles - Object containing VAO, IBO, and VBO handles
   * @param handles.vaoHandle - Handle to the vertex array object
   * @param handles.iboHandle - Handle to the index buffer object (optional)
   * @param handles.vboHandles - Array of vertex buffer object handles
   * @param primitive - The primitive object containing vertex attribute information
   * @param instanceIDBufferUid - Handle to instance ID buffer for instanced rendering (optional)
   * @throws Error if required buffers are not found
   */
  setVertexDataToPipeline(
    {
      vaoHandle,
      iboHandle,
      vboHandles,
    }: {
      vaoHandle: WebGLResourceHandle;
      iboHandle?: WebGLResourceHandle;
      vboHandles: Array<WebGLResourceHandle>;
    },
    primitive: Primitive,
    instanceIDBufferUid: WebGLResourceHandle = CGAPIResourceRepository.InvalidCGAPIResourceUid
  ) {
    const glw = this.__glw;
    const gl = glw.getRawContextAsWebGL2();

    glw.bindVertexArray(this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject);

    if (iboHandle != null) {
      const ibo = this.getWebGLResource(iboHandle) as WebGLBuffer | null;
      if (ibo == null) {
        throw new Error('Nothing Element Array Buffer!');
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }

    vboHandles.forEach((vboHandle, i) => {
      const vbo = this.getWebGLResource(vboHandle) as WebGLBuffer | null;
      if (vbo == null) {
        throw new Error(`Nothing Element Array Buffer at index ${i}`);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const semantic = primitive.attributeSemantics[i];
      const accessor = primitive.attributeAccessors[i];
      enableVertexAttribute(gl, {
        slot: VertexAttribute.toAttributeSlotFromJoinedString(semantic),
        componentCount: primitive.attributeCompositionTypes[i].getNumberOfComponents(),
        componentType: primitive.attributeComponentTypes[i].index,
        normalized: accessor.normalized,
        byteStride: accessor.byteStride,
        isInteger: VertexAttribute.fromString(semantic.split('.')[0]).isIntegerType,
      });
    });

    setDefaultIntegerAttributes(gl, primitive.attributeSemantics, false);

    if (instanceIDBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const instanceIDBuffer = this.getWebGLResource(instanceIDBufferUid) as WebGLBuffer | null;
      if (instanceIDBuffer == null) {
        throw new Error('Nothing Element Array Buffer at index');
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceIDBuffer);
      const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
      enableVertexAttribute(gl, {
        slot: instanceSlot,
        componentCount: CompositionType.Vec4.getNumberOfComponents(),
        componentType: ComponentType.UnsignedInt.index,
        normalized: false,
        byteStride: 0,
        isInteger: true,
      });
      glw.vertexAttribDivisor(instanceSlot, 1);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  /**
   * Configures a multi-draw group's VAO with the merged vertex buffers, the merged
   * uint32 index buffer, and the per-vertex instanceBase attribute (divisor 0).
   *
   * @param group - The multi-draw group whose vertexHandles/vertices are already created
   */
  setMultiDrawVertexDataToPipeline(
    group: MultiDrawGroup,
    vaoHandle: WebGLResourceHandle = group.vertexHandles?.vaoHandle ?? CGAPIResourceRepository.InvalidCGAPIResourceUid,
    useMaterialSidAttribute = true
  ): void {
    const handles = group.vertexHandles;
    if (handles == null) {
      return;
    }
    const glw = this.__glw;
    const gl = glw.getRawContextAsWebGL2();
    glw.bindVertexArray(this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject);

    if (handles.iboHandle != null) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.getWebGLResource(handles.iboHandle) as WebGLBuffer);
    }

    for (let i = 0; i < group.attributes.length; i++) {
      const attribute = group.attributes[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(handles.vboHandles[i]) as WebGLBuffer);
      enableVertexAttribute(gl, {
        slot: VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic),
        componentCount: attribute.compositionType.getNumberOfComponents(),
        componentType: attribute.componentType.index,
        normalized: attribute.normalized,
        byteStride: attribute.byteStride,
        isInteger: attribute.isIntegerType,
      });
    }

    // The instanceBase and materialSID slots are set below.
    setDefaultIntegerAttributes(
      gl,
      group.attributes.map(attribute => attribute.semantic),
      true
    );

    // Per-vertex instance base (uint32, divisor 0).
    gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(group.instanceBaseVboHandle!) as WebGLBuffer);
    const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
    enableVertexAttribute(gl, PER_VERTEX_UINT_ATTRIBUTE(instanceSlot));
    glw.vertexAttribDivisor(instanceSlot, 0);

    // Per-vertex materialSID (uint32, divisor 0) or a disabled generic slot for
    // material-override passes.
    const materialSidSlot = VertexAttribute.MaterialSid.getAttributeSlot();
    if (useMaterialSidAttribute) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(group.materialSidVboHandle!) as WebGLBuffer);
      enableVertexAttribute(gl, PER_VERTEX_UINT_ATTRIBUTE(materialSidSlot));
      glw.vertexAttribDivisor(materialSidSlot, 0);
    } else {
      gl.disableVertexAttribArray(materialSidSlot);
      gl.vertexAttribI4ui(materialSidSlot, 0, 0, 0, 0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  /**
   * Deletes the index buffer, the vertex buffers and the vertex array object of a primitive.
   *
   * @param vertexHandles - The handles created by createVertexBufferAndIndexBuffer and createVertexArray
   */
  deleteVertexDataResources(vertexHandles: VertexHandles) {
    if (isValidHandle(vertexHandles.iboHandle)) {
      this.__deleteBuffer(vertexHandles.iboHandle);
    }
    for (const vboHandle of vertexHandles.vboHandles) {
      this.__deleteBuffer(vboHandle);
    }
    this.deleteVertexArray(vertexHandles.vaoHandle);
  }

  /**
   * Deletes a vertex array object and forgets its handle.
   *
   * @param vaoHandle - The handle of the vertex array object
   */
  deleteVertexArray(vaoHandle: WebGLResourceHandle) {
    const vao = this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject;
    this.__glw.deleteVertexArray(vao);
    this.__resources.deleteWebGLResource(vaoHandle);
  }

  /**
   * Deletes a vertex buffer object and forgets its handle.
   *
   * @param vboUid - The handle of the vertex buffer object
   */
  deleteVertexBuffer(vboUid: WebGLResourceHandle) {
    this.__deleteBuffer(vboUid);
  }
}
