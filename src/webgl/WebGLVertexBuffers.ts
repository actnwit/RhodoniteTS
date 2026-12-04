import { ComponentType } from '../foundation/definitions/ComponentType';
import { CompositionType } from '../foundation/definitions/CompositionType';
import { VertexAttribute } from '../foundation/definitions/VertexAttribute';
import type { Primitive } from '../foundation/geometry/Primitive';
import type { Accessor } from '../foundation/memory/Accessor';
import { Is } from '../foundation/misc/Is';
import { CGAPIResourceRepository, type VertexHandles } from '../foundation/renderer/CGAPIResourceRepository';
import type { TypedArray, WebGLResourceHandle } from '../types/CommonTypes';
import type { MultiDrawGroup } from './MultiDraw';
import type { WebGLContextWrapper } from './WebGLContextWrapper';
import type { WebGLResource } from './WebGLResourceRepository';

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

  private get __glw(): WebGLContextWrapper | undefined {
    return this.__resources.getContextWrapper();
  }

  private __registerResource(obj: WebGLResource): WebGLResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private getWebGLResource(handle: WebGLResourceHandle): WebGLResource | null {
    return this.__resources.getWebGLResource(handle);
  }

  private __deleteWebGLResource(handle: WebGLResourceHandle): void {
    this.__resources.deleteWebGLResource(handle);
  }

  /**
   * Creates an index buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing index data
   * @returns The handle of the created index buffer
   * @throws Error if no WebGL context is available
   */
  createIndexBuffer(accessor: Accessor) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    this.__glw!.bindVertexArray(null);
    const ibo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ibo!);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    //    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, accessor.bufferView.buffer.getArrayBuffer(), gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, accessor.getTypedArray(), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);

    return resourceHandle;
  }

  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor: Accessor, resourceHandle: number) {
    const glw = this.__glw as WebGLContextWrapper;
    const gl = glw?.getRawContext() as WebGLRenderingContext | WebGL2RenderingContext;
    if (Is.not.exist(gl)) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const ibo = this.getWebGLResource(resourceHandle) as WebGLBuffer;
    if (Is.not.exist(ibo)) {
      throw new Error('Not found IBO.');
    }

    glw.bindVertexArray(null);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, accessor.getTypedArray());
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor: Accessor) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    this.__glw!.bindVertexArray(null);
    const vbo = gl.createBuffer();
    const resourceHandle = this.__registerResource(vbo!);

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, accessor.getUint8Array(), gl.STATIC_DRAW);
    //    gl.bufferData(gl.ARRAY_BUFFER, accessor.getTypedArray(), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    return resourceHandle;
  }

  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray: TypedArray) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    this.__glw!.bindVertexArray(null);
    const vbo = gl.createBuffer();
    const resourceHandle = this.__registerResource(vbo!);

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, typedArray, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);

    return resourceHandle;
  }

  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray: TypedArray) {
    const gl = this.__glw!.getRawContext();

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    this.__glw!.bindVertexArray(null);
    const ibo = gl.createBuffer();
    const resourceHandle = this.__registerResource(ibo!);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, typedArray, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);

    return resourceHandle;
  }

  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor: Accessor, resourceHandle: number) {
    const glw = this.__glw as WebGLContextWrapper;
    const gl = glw?.getRawContext() as WebGLRenderingContext | WebGL2RenderingContext;
    if (!Is.exist(gl)) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const vbo = this.getWebGLResource(resourceHandle) as WebGLBuffer;
    if (!Is.exist(vbo)) {
      throw new Error('Not found VBO.');
    }

    glw.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    // The GPU buffer was created from the accessor's data, not from the whole buffer view.
    // Using the buffer view here could write past the end of the buffer when the view is
    // shared with other accessors (or is otherwise larger than the accessor).
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, accessor.getUint8Array());
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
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
    const gl = this.__glw?.getRawContext();
    if (!Is.exist(gl)) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const vbo = this.getWebGLResource(resourceHandle) as WebGLBuffer;
    if (!Is.exist(vbo)) {
      throw new Error('Not found VBO.');
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, typedArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    const gl = this.__glw;

    if (gl == null) {
      throw new Error('No WebGLRenderingContext set as Default.');
    }

    const vao = this.__glw!.createVertexArray();
    if (Is.not.exist(vao)) {
      return undefined;
    }

    const resourceHandle = this.__registerResource(vao);

    return resourceHandle;
  }

  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive: Primitive): VertexHandles {
    let iboHandle: WebGLResourceHandle;
    if (primitive.hasIndices()) {
      iboHandle = this.createIndexBuffer(primitive.indicesAccessor!);
    }

    const attributesFlags: boolean[] = [];
    for (let i = 0; i < VertexAttribute.AttributeTypeNumber; i++) {
      attributesFlags[i] = false;
    }
    const vboHandles: Array<WebGLResourceHandle> = [];
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const vboHandle = this.createVertexBuffer(accessor);
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      attributesFlags[slotIdx] = true;
      vboHandles.push(vboHandle);
    });

    return {
      vaoHandle: -1,
      iboHandle: iboHandle!,
      vboHandles: vboHandles,
      attributesFlags: attributesFlags,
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
    if (vertexHandles.iboHandle) {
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
    const gl = this.__glw!.getRawContextAsWebGL2();

    const vao = this.getWebGLResource(vaoHandle) as WebGLVertexArrayObjectOES;

    // VAO bind
    this.__glw!.bindVertexArray(vao!);

    // IBO bind
    if (iboHandle != null) {
      const ibo = this.getWebGLResource(iboHandle) as WebGLBuffer;
      if (ibo != null) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      } else {
        throw new Error('Nothing Element Array Buffer!');
      }
    }

    // bind vertex attributes to VBO's
    vboHandles.forEach((vboHandle, i) => {
      const vbo = this.getWebGLResource(vboHandle) as WebGLBuffer;
      if (vbo != null) {
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      } else {
        throw new Error(`Nothing Element Array Buffer at index ${i}`);
      }
      gl.enableVertexAttribArray(VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]));
      // The binding kind follows the shader input type, not the accessor storage type.
      // Normalized integer accessors (e.g. COLOR_0 as UNSIGNED_BYTE normalized) feed a
      // floating-point shader input and must use vertexAttribPointer.
      const isIntegerShaderAttribute = VertexAttribute.fromString(
        primitive.attributeSemantics[i].split('.')[0]
      ).isIntegerType;
      if (isIntegerShaderAttribute) {
        gl.vertexAttribIPointer(
          VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]),
          primitive.attributeCompositionTypes[i].getNumberOfComponents(),
          primitive.attributeComponentTypes[i].index,
          primitive.attributeAccessors[i].byteStride,
          0
        );
      } else {
        gl.vertexAttribPointer(
          VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]),
          primitive.attributeCompositionTypes[i].getNumberOfComponents(),
          primitive.attributeComponentTypes[i].index,
          primitive.attributeAccessors[i].normalized,
          primitive.attributeAccessors[i].byteStride,
          0
        );
      }
    });

    // Set default integer values for integer attributes not present in the primitive.
    // This is necessary because WebGL's default generic vertex attribute is float type,
    // which causes type mismatch with integer shader inputs (uvec4, ivec4).
    // Note: disableVertexAttribArray alone does not avoid the type check.
    for (const intAttr of VertexAttribute.integerTypeAttributes) {
      const slot = intAttr.getAttributeSlot();
      const hasAttribute = primitive.attributeSemantics.some(
        semantic => VertexAttribute.toAttributeSlotFromJoinedString(semantic) === slot
      );
      if (!hasAttribute) {
        gl.disableVertexAttribArray(slot);
        gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
      }
    }

    /// for InstanceIDBuffer
    if (instanceIDBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const instanceIDBuffer = this.getWebGLResource(instanceIDBufferUid) as WebGLBuffer;
      if (instanceIDBuffer != null) {
        gl.bindBuffer(gl.ARRAY_BUFFER, instanceIDBuffer);
      } else {
        throw new Error('Nothing Element Array Buffer at index');
      }
      gl.enableVertexAttribArray(VertexAttribute.Instance.getAttributeSlot());
      gl.vertexAttribIPointer(
        VertexAttribute.Instance.getAttributeSlot(),
        CompositionType.Vec4.getNumberOfComponents(),
        ComponentType.UnsignedInt.index,
        0,
        0
      );
      this.__glw!.vertexAttribDivisor(VertexAttribute.Instance.getAttributeSlot(), 1);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.__glw!.bindVertexArray(null);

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
    const gl = this.__glw!.getRawContextAsWebGL2();
    const vao = this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject;
    this.__glw!.bindVertexArray(vao);

    if (handles.iboHandle != null) {
      const ibo = this.getWebGLResource(handles.iboHandle) as WebGLBuffer;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }

    for (let i = 0; i < group.attributes.length; i++) {
      const attribute = group.attributes[i];
      const vbo = this.getWebGLResource(handles.vboHandles[i]) as WebGLBuffer;
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      const slot = VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic);
      gl.enableVertexAttribArray(slot);
      // See setVertexDataToPipeline: the binding kind follows the shader input type so
      // normalized integer accessors can feed floating-point shader inputs.
      if (attribute.isIntegerType) {
        gl.vertexAttribIPointer(
          slot,
          attribute.compositionType.getNumberOfComponents(),
          attribute.componentType.index,
          attribute.byteStride,
          0
        );
      } else {
        gl.vertexAttribPointer(
          slot,
          attribute.compositionType.getNumberOfComponents(),
          attribute.componentType.index,
          attribute.normalized,
          attribute.byteStride,
          0
        );
      }
    }

    // Set default integer values for integer attributes not present in this layout.
    for (const intAttr of VertexAttribute.integerTypeAttributes) {
      const slot = intAttr.getAttributeSlot();
      if (intAttr === VertexAttribute.Instance || intAttr === VertexAttribute.MaterialSid) {
        continue;
      }
      const hasAttribute = group.attributes.some(
        attribute => VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic) === slot
      );
      if (!hasAttribute) {
        gl.disableVertexAttribArray(slot);
        gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
      }
    }

    // Per-vertex instance base (uint32, divisor 0).
    const instanceBaseVbo = this.getWebGLResource(group.instanceBaseVboHandle!) as WebGLBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBaseVbo);
    const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
    gl.enableVertexAttribArray(instanceSlot);
    gl.vertexAttribIPointer(instanceSlot, 1, ComponentType.UnsignedInt.index, 4, 0);
    this.__glw!.vertexAttribDivisor(instanceSlot, 0);

    // Per-vertex materialSID (uint32, divisor 0) or a disabled generic slot for
    // material-override passes.
    const materialSidSlot = VertexAttribute.MaterialSid.getAttributeSlot();
    if (useMaterialSidAttribute) {
      const materialSidVbo = this.getWebGLResource(group.materialSidVboHandle!) as WebGLBuffer;
      gl.bindBuffer(gl.ARRAY_BUFFER, materialSidVbo);
      gl.enableVertexAttribArray(materialSidSlot);
      gl.vertexAttribIPointer(materialSidSlot, 1, ComponentType.UnsignedInt.index, 4, 0);
      this.__glw!.vertexAttribDivisor(materialSidSlot, 0);
    } else {
      gl.disableVertexAttribArray(materialSidSlot);
      gl.vertexAttribI4ui(materialSidSlot, 0, 0, 0, 0);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.__glw!.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  }

  deleteVertexDataResources(vertexHandles: VertexHandles) {
    const gl = this.__glw!.getRawContext();

    const iboHandle = vertexHandles.iboHandle;
    if (iboHandle) {
      const ibo = this.getWebGLResource(iboHandle) as WebGLBuffer;
      gl.deleteBuffer(ibo);
      this.__deleteWebGLResource(iboHandle);
    }

    const vboHandles = vertexHandles.vboHandles;
    for (const vboHandle of vboHandles) {
      const vbo = this.getWebGLResource(vboHandle) as WebGLBuffer;
      gl.deleteBuffer(vbo);
      this.__deleteWebGLResource(vboHandle);
    }

    const vaoHandle = vertexHandles.vaoHandle;
    const vao = this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject;
    this.__glw!.deleteVertexArray(vao);
    this.__deleteWebGLResource(vaoHandle);
  }

  deleteVertexArray(vaoHandle: WebGLResourceHandle) {
    const vao = this.getWebGLResource(vaoHandle) as WebGLVertexArrayObject;
    this.__glw!.deleteVertexArray(vao);
    this.__deleteWebGLResource(vaoHandle);
  }

  deleteVertexBuffer(vboUid: WebGLResourceHandle) {
    const gl = this.__glw!.getRawContext();
    const vbo = this.getWebGLResource(vboUid) as WebGLBuffer;
    gl.deleteBuffer(vbo);
    this.__deleteWebGLResource(vboUid);
  }
}
