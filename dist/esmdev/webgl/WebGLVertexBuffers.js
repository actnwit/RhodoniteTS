// src/webgl/WebGLVertexBuffers.ts
import { ComponentType } from "../foundation/definitions/ComponentType.js";
import { CompositionType } from "../foundation/definitions/CompositionType.js";
import { VertexAttribute } from "../foundation/definitions/VertexAttribute.js";
import { CGAPIResourceRepository } from "../foundation/renderer/CGAPIResourceRepository.js";
var PER_VERTEX_UINT_ATTRIBUTE = (slot) => ({
  slot,
  componentCount: 1,
  componentType: ComponentType.UnsignedInt.index,
  normalized: false,
  byteStride: 4,
  isInteger: true
});
function isValidHandle(handle) {
  return handle != null && handle >= 0;
}
function enableVertexAttribute(gl, layout) {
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
function setDefaultIntegerAttributes(gl, semantics, skipInstanceAndMaterialSid) {
  for (const intAttr of VertexAttribute.integerTypeAttributes) {
    const slot = intAttr.getAttributeSlot();
    if (skipInstanceAndMaterialSid && (intAttr === VertexAttribute.Instance || intAttr === VertexAttribute.MaterialSid)) {
      continue;
    }
    const hasAttribute = semantics.some((semantic) => VertexAttribute.toAttributeSlotFromJoinedString(semantic) === slot);
    if (!hasAttribute) {
      gl.disableVertexAttribArray(slot);
      gl.vertexAttribI4ui(slot, 0, 0, 0, 0);
    }
  }
}
var WebGLVertexBuffers = class {
  constructor(resources) {
    this.fD = resources;
  }
  /** The current context wrapper; throws when no context has been added. */
  get eD() {
    const glw = this.fD.getContextWrapper();
    if (glw == null) {
      throw new Error("No WebGLRenderingContext set as Default.");
    }
    return glw;
  }
  gD(obj) {
    return this.fD.registerResource(obj);
  }
  getWebGLResource(handle) {
    return this.fD.getWebGLResource(handle);
  }
  /**
   * Creates a buffer object for `target` with STATIC_DRAW data and registers it.
   *
   * The vertex array is unbound first, so that binding an ELEMENT_ARRAY_BUFFER does not change the VAO bound by
   * the caller.
   */
  lj(target, data) {
    const glw = this.eD;
    const gl = glw.getRawContext();
    glw.bindVertexArray(null);
    const buffer = gl.createBuffer();
    const resourceHandle = this.gD(buffer);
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
  eG(target, resourceHandle, data, unbindVertexArray, bufferName) {
    const glw = this.eD;
    const gl = glw.getRawContext();
    const buffer = this.getWebGLResource(resourceHandle);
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
  fG(resourceHandle) {
    const buffer = this.getWebGLResource(resourceHandle);
    this.eD.getRawContext().deleteBuffer(buffer);
    this.fD.deleteWebGLResource(resourceHandle);
  }
  /**
   * Creates an index buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing index data
   * @returns The handle of the created index buffer
   * @throws Error if no WebGL context is available
   */
  createIndexBuffer(accessor) {
    const gl = this.eD.getRawContext();
    return this.lj(gl.ELEMENT_ARRAY_BUFFER, accessor.getTypedArray());
  }
  /**
   * Updates an existing index buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new index data
   * @param resourceHandle - The handle of the index buffer to update
   * @throws Error if no WebGL context is available or IBO not found
   */
  updateIndexBuffer(accessor, resourceHandle) {
    const gl = this.eD.getRawContext();
    this.eG(gl.ELEMENT_ARRAY_BUFFER, resourceHandle, accessor.getTypedArray(), true, "IBO");
  }
  /**
   * Creates a vertex buffer from the provided accessor data.
   *
   * @param accessor - The accessor containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBuffer(accessor) {
    const gl = this.eD.getRawContext();
    return this.lj(gl.ARRAY_BUFFER, accessor.getUint8Array());
  }
  /**
   * Creates a vertex buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing vertex data
   * @returns The handle of the created vertex buffer
   * @throws Error if no WebGL context is available
   */
  createVertexBufferFromTypedArray(typedArray) {
    const gl = this.eD.getRawContext();
    return this.lj(gl.ARRAY_BUFFER, typedArray);
  }
  /**
   * Creates an index buffer directly from a typed array.
   *
   * @param typedArray - The typed array containing index data
   * @returns The handle of the created index buffer
   */
  createIndexBufferFromTypedArray(typedArray) {
    const gl = this.eD.getRawContext();
    return this.lj(gl.ELEMENT_ARRAY_BUFFER, typedArray);
  }
  /**
   * Updates an existing vertex buffer with new data from the accessor.
   *
   * @param accessor - The accessor containing new vertex data
   * @param resourceHandle - The handle of the vertex buffer to update
   * @throws Error if no WebGL context is available or VBO not found
   */
  updateVertexBuffer(accessor, resourceHandle) {
    const gl = this.eD.getRawContext();
    this.eG(gl.ARRAY_BUFFER, resourceHandle, accessor.getUint8Array(), true, "VBO");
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
  updateVertexBufferWithTypedArray(resourceHandle, typedArray) {
    const gl = this.eD.getRawContext();
    this.eG(gl.ARRAY_BUFFER, resourceHandle, typedArray, false, "VBO");
  }
  /**
   * Creates a new vertex array object (VAO).
   *
   * @returns The handle of the created VAO or undefined if creation failed
   * @throws Error if no WebGL context is available
   */
  createVertexArray() {
    const vao = this.eD.createVertexArray();
    if (vao == null) {
      return void 0;
    }
    return this.gD(vao);
  }
  /**
   * Creates vertex buffers and index buffers for a primitive and returns handles for them.
   * This method processes all vertex attributes of the primitive and creates corresponding VBOs.
   *
   * @param primitive - The primitive object containing vertex and index data
   * @returns VertexHandles object containing all created buffer handles and metadata
   */
  createVertexBufferAndIndexBuffer(primitive) {
    const iboHandle = primitive.hasIndices() ? this.createIndexBuffer(primitive.indicesAccessor) : void 0;
    const attributesFlags = new Array(VertexAttribute.AttributeTypeNumber).fill(false);
    const vboHandles = [];
    primitive.attributeAccessors.forEach((accessor, i) => {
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
      setComplete: false
    };
  }
  /**
   * Updates existing vertex buffers and index buffers with new data from a primitive.
   *
   * @param primitive - The primitive object containing updated vertex and index data
   * @param vertexHandles - The handles of the buffers to update
   */
  updateVertexBufferAndIndexBuffer(primitive, vertexHandles) {
    if (isValidHandle(vertexHandles.iboHandle)) {
      this.updateIndexBuffer(primitive.indicesAccessor, vertexHandles.iboHandle);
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
  setVertexDataToPipeline({
    vaoHandle,
    iboHandle,
    vboHandles
  }, primitive, instanceIDBufferUid = CGAPIResourceRepository.InvalidCGAPIResourceUid) {
    const glw = this.eD;
    const gl = glw.getRawContextAsWebGL2();
    glw.bindVertexArray(this.getWebGLResource(vaoHandle));
    if (iboHandle != null) {
      const ibo = this.getWebGLResource(iboHandle);
      if (ibo == null) {
        throw new Error("Nothing Element Array Buffer!");
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    }
    vboHandles.forEach((vboHandle, i) => {
      const vbo = this.getWebGLResource(vboHandle);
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
        isInteger: VertexAttribute.fromString(semantic.split(".")[0]).isIntegerType
      });
    });
    setDefaultIntegerAttributes(gl, primitive.attributeSemantics, false);
    if (instanceIDBufferUid !== CGAPIResourceRepository.InvalidCGAPIResourceUid) {
      const instanceIDBuffer = this.getWebGLResource(instanceIDBufferUid);
      if (instanceIDBuffer == null) {
        throw new Error("Nothing Element Array Buffer at index");
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceIDBuffer);
      const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
      enableVertexAttribute(gl, {
        slot: instanceSlot,
        componentCount: CompositionType.Vec4.getNumberOfComponents(),
        componentType: ComponentType.UnsignedInt.index,
        normalized: false,
        byteStride: 0,
        isInteger: true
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
  setMultiDrawVertexDataToPipeline(group, vaoHandle = ((_b) => (_b = ((_a) => (_a = group.vertexHandles) == null ? void 0 : _a.vaoHandle)()) != null ? _b : CGAPIResourceRepository.InvalidCGAPIResourceUid)(), useMaterialSidAttribute = true) {
    const handles = group.vertexHandles;
    if (handles == null) {
      return;
    }
    const glw = this.eD;
    const gl = glw.getRawContextAsWebGL2();
    glw.bindVertexArray(this.getWebGLResource(vaoHandle));
    if (handles.iboHandle != null) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.getWebGLResource(handles.iboHandle));
    }
    for (let i = 0; i < group.attributes.length; i++) {
      const attribute = group.attributes[i];
      gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(handles.vboHandles[i]));
      enableVertexAttribute(gl, {
        slot: VertexAttribute.toAttributeSlotFromJoinedString(attribute.semantic),
        componentCount: attribute.compositionType.getNumberOfComponents(),
        componentType: attribute.componentType.index,
        normalized: attribute.normalized,
        byteStride: attribute.byteStride,
        isInteger: attribute.isIntegerType
      });
    }
    setDefaultIntegerAttributes(
      gl,
      group.attributes.map((attribute) => attribute.semantic),
      true
    );
    gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(group.instanceBaseVboHandle));
    const instanceSlot = VertexAttribute.Instance.getAttributeSlot();
    enableVertexAttribute(gl, PER_VERTEX_UINT_ATTRIBUTE(instanceSlot));
    glw.vertexAttribDivisor(instanceSlot, 0);
    const materialSidSlot = VertexAttribute.MaterialSid.getAttributeSlot();
    if (useMaterialSidAttribute) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.getWebGLResource(group.materialSidVboHandle));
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
  deleteVertexDataResources(vertexHandles) {
    if (isValidHandle(vertexHandles.iboHandle)) {
      this.fG(vertexHandles.iboHandle);
    }
    for (const vboHandle of vertexHandles.vboHandles) {
      this.fG(vboHandle);
    }
    this.deleteVertexArray(vertexHandles.vaoHandle);
  }
  /**
   * Deletes a vertex array object and forgets its handle.
   *
   * @param vaoHandle - The handle of the vertex array object
   */
  deleteVertexArray(vaoHandle) {
    const vao = this.getWebGLResource(vaoHandle);
    this.eD.deleteVertexArray(vao);
    this.fD.deleteWebGLResource(vaoHandle);
  }
  /**
   * Deletes a vertex buffer object and forgets its handle.
   *
   * @param vboUid - The handle of the vertex buffer object
   */
  deleteVertexBuffer(vboUid) {
    this.fG(vboUid);
  }
};
export {
  WebGLVertexBuffers
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vc3JjL3dlYmdsL1dlYkdMVmVydGV4QnVmZmVycy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgQ29tcG9uZW50VHlwZSB9IGZyb20gJy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvQ29tcG9uZW50VHlwZSc7XG5pbXBvcnQgeyBDb21wb3NpdGlvblR5cGUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBWZXJ0ZXhBdHRyaWJ1dGUsIHR5cGUgVmVydGV4QXR0cmlidXRlU2VtYW50aWNzSm9pbmVkU3RyaW5nIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHR5cGUgeyBQcmltaXRpdmUgfSBmcm9tICcuLi9mb3VuZGF0aW9uL2dlb21ldHJ5L1ByaW1pdGl2ZSc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vZm91bmRhdGlvbi9tZW1vcnkvQWNjZXNzb3InO1xuaW1wb3J0IHsgQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnksIHR5cGUgVmVydGV4SGFuZGxlcyB9IGZyb20gJy4uL2ZvdW5kYXRpb24vcmVuZGVyZXIvQ0dBUElSZXNvdXJjZVJlcG9zaXRvcnknO1xuaW1wb3J0IHR5cGUgeyBJbmRleCwgVHlwZWRBcnJheSwgV2ViR0xSZXNvdXJjZUhhbmRsZSB9IGZyb20gJy4uL3R5cGVzL0NvbW1vblR5cGVzJztcbmltcG9ydCB0eXBlIHsgTXVsdGlEcmF3R3JvdXAgfSBmcm9tICcuL011bHRpRHJhdyc7XG5pbXBvcnQgdHlwZSB7IFdlYkdMQ29udGV4dFdyYXBwZXIgfSBmcm9tICcuL1dlYkdMQ29udGV4dFdyYXBwZXInO1xuaW1wb3J0IHR5cGUgeyBXZWJHTFJlc291cmNlIH0gZnJvbSAnLi9XZWJHTFJlc291cmNlUmVwb3NpdG9yeSc7XG5cbi8qKiBIb3cgb25lIHZlcnRleCBhdHRyaWJ1dGUgcmVhZHMgaXRzIHZlcnRleCBidWZmZXIuICovXG50eXBlIFZlcnRleEF0dHJpYnV0ZUxheW91dCA9IHtcbiAgc2xvdDogSW5kZXg7XG4gIGNvbXBvbmVudENvdW50OiBudW1iZXI7XG4gIGNvbXBvbmVudFR5cGU6IEdMZW51bTtcbiAgbm9ybWFsaXplZDogYm9vbGVhbjtcbiAgYnl0ZVN0cmlkZTogbnVtYmVyO1xuICAvKipcbiAgICogV2hldGhlciB0aGUgc2hhZGVyIGlucHV0IGlzIGFuIGludGVnZXIgdHlwZS4gVGhlIGJpbmRpbmcga2luZCBmb2xsb3dzIHRoZSBzaGFkZXIgaW5wdXQgdHlwZSwgbm90IHRoZSBhY2Nlc3NvclxuICAgKiBzdG9yYWdlIHR5cGU6IG5vcm1hbGl6ZWQgaW50ZWdlciBhY2Nlc3NvcnMgKGUuZy4gQ09MT1JfMCBhcyBVTlNJR05FRF9CWVRFIG5vcm1hbGl6ZWQpIGZlZWQgYSBmbG9hdGluZy1wb2ludFxuICAgKiBzaGFkZXIgaW5wdXQgYW5kIG11c3QgdXNlIHZlcnRleEF0dHJpYlBvaW50ZXIuXG4gICAqL1xuICBpc0ludGVnZXI6IGJvb2xlYW47XG59O1xuXG4vKiogQSB0aWdodGx5IHBhY2tlZCB1aW50MzIgcGVyLXZlcnRleCBhdHRyaWJ1dGUuICovXG5jb25zdCBQRVJfVkVSVEVYX1VJTlRfQVRUUklCVVRFID0gKHNsb3Q6IEluZGV4KTogVmVydGV4QXR0cmlidXRlTGF5b3V0ID0+ICh7XG4gIHNsb3QsXG4gIGNvbXBvbmVudENvdW50OiAxLFxuICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50LmluZGV4LFxuICBub3JtYWxpemVkOiBmYWxzZSxcbiAgYnl0ZVN0cmlkZTogNCxcbiAgaXNJbnRlZ2VyOiB0cnVlLFxufSk7XG5cbi8qKiBXaGV0aGVyIGEgcmVzb3VyY2UgaGFuZGxlIHJlZmVycyB0byBhIHJlc291cmNlLiBIYW5kbGVzIHN0YXJ0IGF0IDAsIHNvIDAgaXMgYSB2YWxpZCBoYW5kbGUuICovXG5mdW5jdGlvbiBpc1ZhbGlkSGFuZGxlKGhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSB8IHVuZGVmaW5lZCk6IGhhbmRsZSBpcyBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgcmV0dXJuIGhhbmRsZSAhPSBudWxsICYmIGhhbmRsZSA+PSAwO1xufVxuXG4vKiogRW5hYmxlcyBhIHZlcnRleCBhdHRyaWJ1dGUgYW5kIHBvaW50cyBpdCBhdCBvZmZzZXQgMCBvZiB0aGUgYm91bmQgQVJSQVlfQlVGRkVSLiAqL1xuZnVuY3Rpb24gZW5hYmxlVmVydGV4QXR0cmlidXRlKGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LCBsYXlvdXQ6IFZlcnRleEF0dHJpYnV0ZUxheW91dCkge1xuICBnbC5lbmFibGVWZXJ0ZXhBdHRyaWJBcnJheShsYXlvdXQuc2xvdCk7XG4gIGlmIChsYXlvdXQuaXNJbnRlZ2VyKSB7XG4gICAgZ2wudmVydGV4QXR0cmliSVBvaW50ZXIobGF5b3V0LnNsb3QsIGxheW91dC5jb21wb25lbnRDb3VudCwgbGF5b3V0LmNvbXBvbmVudFR5cGUsIGxheW91dC5ieXRlU3RyaWRlLCAwKTtcbiAgfSBlbHNlIHtcbiAgICBnbC52ZXJ0ZXhBdHRyaWJQb2ludGVyKFxuICAgICAgbGF5b3V0LnNsb3QsXG4gICAgICBsYXlvdXQuY29tcG9uZW50Q291bnQsXG4gICAgICBsYXlvdXQuY29tcG9uZW50VHlwZSxcbiAgICAgIGxheW91dC5ub3JtYWxpemVkLFxuICAgICAgbGF5b3V0LmJ5dGVTdHJpZGUsXG4gICAgICAwXG4gICAgKTtcbiAgfVxufVxuXG4vKipcbiAqIFNldHMgdGhlIGdlbmVyaWMgdmFsdWUgKDAsIDAsIDAsIDApIGZvciB0aGUgaW50ZWdlciBhdHRyaWJ1dGVzIHRoYXQgYXJlIG5vdCBpbiBgc2VtYW50aWNzYC5cbiAqXG4gKiBUaGlzIGlzIG5lY2Vzc2FyeSBiZWNhdXNlIFdlYkdMJ3MgZGVmYXVsdCBnZW5lcmljIHZlcnRleCBhdHRyaWJ1dGUgaXMgZmxvYXQgdHlwZSwgd2hpY2ggY2F1c2VzIGEgdHlwZSBtaXNtYXRjaFxuICogd2l0aCBpbnRlZ2VyIHNoYWRlciBpbnB1dHMgKHV2ZWM0LCBpdmVjNCkuIGRpc2FibGVWZXJ0ZXhBdHRyaWJBcnJheSBhbG9uZSBkb2VzIG5vdCBhdm9pZCB0aGUgdHlwZSBjaGVjay5cbiAqXG4gKiBAcGFyYW0gc2VtYW50aWNzIC0gVGhlIGpvaW5lZCBzZW1hbnRpY3Mgb2YgdGhlIGF0dHJpYnV0ZXMgdGhhdCBoYXZlIGEgdmVydGV4IGJ1ZmZlclxuICogQHBhcmFtIHNraXBJbnN0YW5jZUFuZE1hdGVyaWFsU2lkIC0gTGVhdmUgdGhlIGluc3RhbmNlIGFuZCBtYXRlcmlhbFNJRCBzbG90cyBhbG9uZSwgYmVjYXVzZSB0aGUgY2FsbGVyIHNldHMgdGhlbVxuICovXG5mdW5jdGlvbiBzZXREZWZhdWx0SW50ZWdlckF0dHJpYnV0ZXMoXG4gIGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0LFxuICBzZW1hbnRpY3M6IHJlYWRvbmx5IFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZ1tdLFxuICBza2lwSW5zdGFuY2VBbmRNYXRlcmlhbFNpZDogYm9vbGVhblxuKSB7XG4gIGZvciAoY29uc3QgaW50QXR0ciBvZiBWZXJ0ZXhBdHRyaWJ1dGUuaW50ZWdlclR5cGVBdHRyaWJ1dGVzKSB7XG4gICAgY29uc3Qgc2xvdCA9IGludEF0dHIuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgIGlmIChcbiAgICAgIHNraXBJbnN0YW5jZUFuZE1hdGVyaWFsU2lkICYmXG4gICAgICAoaW50QXR0ciA9PT0gVmVydGV4QXR0cmlidXRlLkluc3RhbmNlIHx8IGludEF0dHIgPT09IFZlcnRleEF0dHJpYnV0ZS5NYXRlcmlhbFNpZClcbiAgICApIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBjb25zdCBoYXNBdHRyaWJ1dGUgPSBzZW1hbnRpY3Muc29tZShzZW1hbnRpYyA9PiBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhzZW1hbnRpYykgPT09IHNsb3QpO1xuICAgIGlmICghaGFzQXR0cmlidXRlKSB7XG4gICAgICBnbC5kaXNhYmxlVmVydGV4QXR0cmliQXJyYXkoc2xvdCk7XG4gICAgICBnbC52ZXJ0ZXhBdHRyaWJJNHVpKHNsb3QsIDAsIDAsIDAsIDApO1xuICAgIH1cbiAgfVxufVxuXG4vKipcbiAqIFdoYXQgYFdlYkdMVmVydGV4QnVmZmVyc2AgbmVlZHMgZnJvbSB0aGUgcmVzb3VyY2UgcmVwb3NpdG9yeSB0aGF0IG93bnMgaXQuXG4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgV2ViR0xWZXJ0ZXhCdWZmZXJSZXNvdXJjZXMge1xuICAvKiogVGhlIGN1cnJlbnQgY29udGV4dCB3cmFwcGVyLCB3aGljaCBpcyByZXBsYWNlZCB3aGVuIGEgY29udGV4dCBpcyBhZGRlZC4gKi9cbiAgZ2V0Q29udGV4dFdyYXBwZXIoKTogV2ViR0xDb250ZXh0V3JhcHBlciB8IHVuZGVmaW5lZDtcbiAgLyoqIFJlZ2lzdGVycyBhIFdlYkdMIG9iamVjdCBhbmQgcmV0dXJucyBpdHMgcmVzb3VyY2UgaGFuZGxlLiAqL1xuICByZWdpc3RlclJlc291cmNlKG9iajogV2ViR0xSZXNvdXJjZSk6IFdlYkdMUmVzb3VyY2VIYW5kbGU7XG4gIC8qKiBSZXR1cm5zIHRoZSBXZWJHTCBvYmplY3Qgb2YgYSByZXNvdXJjZSBoYW5kbGUuICovXG4gIGdldFdlYkdMUmVzb3VyY2UoaGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogV2ViR0xSZXNvdXJjZSB8IG51bGw7XG4gIC8qKiBGb3JnZXRzIGEgcmVzb3VyY2UgaGFuZGxlICh0aGUgV2ViR0wgb2JqZWN0IGlzIGRlbGV0ZWQgYnkgdGhlIGNhbGxlcikuICovXG4gIGRlbGV0ZVdlYkdMUmVzb3VyY2UoaGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlKTogdm9pZDtcbn1cblxuLyoqXG4gKiBDcmVhdGVzLCB1cGRhdGVzIGFuZCBkZWxldGVzIHRoZSB2ZXJ0ZXggYnVmZmVycywgaW5kZXggYnVmZmVycyBhbmQgdmVydGV4IGFycmF5IG9iamVjdHMgb2YgdGhlIFdlYkdMMiBiYWNrZW5kLCBhbmRcbiAqIHNldHMgdXAgdGhlIHZlcnRleCBhdHRyaWJ1dGVzIG9mIGEgdmVydGV4IGFycmF5IG9iamVjdC5cbiAqXG4gKiBPd25lZCBieSBgV2ViR0xSZXNvdXJjZVJlcG9zaXRvcnlgLCB3aGljaCBleHBvc2VzIHRoZXNlIG9wZXJhdGlvbnMgdGhyb3VnaCBpdHMgcHVibGljIG1ldGhvZHMuXG4gKi9cbmV4cG9ydCBjbGFzcyBXZWJHTFZlcnRleEJ1ZmZlcnMge1xuICBwcml2YXRlIF9fcmVzb3VyY2VzOiBXZWJHTFZlcnRleEJ1ZmZlclJlc291cmNlcztcblxuICBjb25zdHJ1Y3RvcihyZXNvdXJjZXM6IFdlYkdMVmVydGV4QnVmZmVyUmVzb3VyY2VzKSB7XG4gICAgdGhpcy5fX3Jlc291cmNlcyA9IHJlc291cmNlcztcbiAgfVxuXG4gIC8qKiBUaGUgY3VycmVudCBjb250ZXh0IHdyYXBwZXI7IHRocm93cyB3aGVuIG5vIGNvbnRleHQgaGFzIGJlZW4gYWRkZWQuICovXG4gIHByaXZhdGUgZ2V0IF9fZ2x3KCk6IFdlYkdMQ29udGV4dFdyYXBwZXIge1xuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19yZXNvdXJjZXMuZ2V0Q29udGV4dFdyYXBwZXIoKTtcbiAgICBpZiAoZ2x3ID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcignTm8gV2ViR0xSZW5kZXJpbmdDb250ZXh0IHNldCBhcyBEZWZhdWx0LicpO1xuICAgIH1cbiAgICByZXR1cm4gZ2x3O1xuICB9XG5cbiAgcHJpdmF0ZSBfX3JlZ2lzdGVyUmVzb3VyY2Uob2JqOiBXZWJHTFJlc291cmNlKTogV2ViR0xSZXNvdXJjZUhhbmRsZSB7XG4gICAgcmV0dXJuIHRoaXMuX19yZXNvdXJjZXMucmVnaXN0ZXJSZXNvdXJjZShvYmopO1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRXZWJHTFJlc291cmNlKGhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSk6IFdlYkdMUmVzb3VyY2UgfCBudWxsIHtcbiAgICByZXR1cm4gdGhpcy5fX3Jlc291cmNlcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIGJ1ZmZlciBvYmplY3QgZm9yIGB0YXJnZXRgIHdpdGggU1RBVElDX0RSQVcgZGF0YSBhbmQgcmVnaXN0ZXJzIGl0LlxuICAgKlxuICAgKiBUaGUgdmVydGV4IGFycmF5IGlzIHVuYm91bmQgZmlyc3QsIHNvIHRoYXQgYmluZGluZyBhbiBFTEVNRU5UX0FSUkFZX0JVRkZFUiBkb2VzIG5vdCBjaGFuZ2UgdGhlIFZBTyBib3VuZCBieVxuICAgKiB0aGUgY2FsbGVyLlxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZUJ1ZmZlcih0YXJnZXQ6IEdMZW51bSwgZGF0YTogQWxsb3dTaGFyZWRCdWZmZXJTb3VyY2UpOiBXZWJHTFJlc291cmNlSGFuZGxlIHtcbiAgICBjb25zdCBnbHcgPSB0aGlzLl9fZ2x3O1xuICAgIGNvbnN0IGdsID0gZ2x3LmdldFJhd0NvbnRleHQoKTtcblxuICAgIGdsdy5iaW5kVmVydGV4QXJyYXkobnVsbCk7XG4gICAgY29uc3QgYnVmZmVyID0gZ2wuY3JlYXRlQnVmZmVyKCk7XG4gICAgY29uc3QgcmVzb3VyY2VIYW5kbGUgPSB0aGlzLl9fcmVnaXN0ZXJSZXNvdXJjZShidWZmZXIhKTtcblxuICAgIGdsLmJpbmRCdWZmZXIodGFyZ2V0LCBidWZmZXIpO1xuICAgIGdsLmJ1ZmZlckRhdGEodGFyZ2V0LCBkYXRhLCBnbC5TVEFUSUNfRFJBVyk7XG4gICAgZ2wuYmluZEJ1ZmZlcih0YXJnZXQsIG51bGwpO1xuXG4gICAgcmV0dXJuIHJlc291cmNlSGFuZGxlO1xuICB9XG5cbiAgLyoqXG4gICAqIE92ZXJ3cml0ZXMgdGhlIGJlZ2lubmluZyBvZiBhIHJlZ2lzdGVyZWQgYnVmZmVyIG9iamVjdCB3aXRoIGBkYXRhYC5cbiAgICpcbiAgICogQHBhcmFtIHVuYmluZFZlcnRleEFycmF5IC0gV2hldGhlciB0byB1bmJpbmQgdGhlIHZlcnRleCBhcnJheSBmaXJzdC4gQW4gRUxFTUVOVF9BUlJBWV9CVUZGRVIgYmluZGluZyBpcyBwYXJ0IG9mXG4gICAqICAgdGhlIFZBTyBzdGF0ZSwgc28gdXBkYXRpbmcgYW4gaW5kZXggYnVmZmVyIG11c3QgdW5iaW5kIGl0OyBhbiBBUlJBWV9CVUZGRVIgYmluZGluZyBpcyBub3QuXG4gICAqL1xuICBwcml2YXRlIF9fdXBkYXRlQnVmZmVyKFxuICAgIHRhcmdldDogR0xlbnVtLFxuICAgIHJlc291cmNlSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlLFxuICAgIGRhdGE6IEFsbG93U2hhcmVkQnVmZmVyU291cmNlLFxuICAgIHVuYmluZFZlcnRleEFycmF5OiBib29sZWFuLFxuICAgIGJ1ZmZlck5hbWU6ICdJQk8nIHwgJ1ZCTydcbiAgKSB7XG4gICAgY29uc3QgZ2x3ID0gdGhpcy5fX2dsdztcbiAgICBjb25zdCBnbCA9IGdsdy5nZXRSYXdDb250ZXh0KCk7XG5cbiAgICBjb25zdCBidWZmZXIgPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UocmVzb3VyY2VIYW5kbGUpIGFzIFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICBpZiAoYnVmZmVyID09IG51bGwpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgTm90IGZvdW5kICR7YnVmZmVyTmFtZX0uYCk7XG4gICAgfVxuXG4gICAgaWYgKHVuYmluZFZlcnRleEFycmF5KSB7XG4gICAgICBnbHcuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIH1cbiAgICBnbC5iaW5kQnVmZmVyKHRhcmdldCwgYnVmZmVyKTtcbiAgICBnbC5idWZmZXJTdWJEYXRhKHRhcmdldCwgMCwgZGF0YSk7XG4gICAgZ2wuYmluZEJ1ZmZlcih0YXJnZXQsIG51bGwpO1xuICB9XG5cbiAgLyoqIERlbGV0ZXMgYSByZWdpc3RlcmVkIGJ1ZmZlciBvYmplY3QgYW5kIGZvcmdldHMgaXRzIGhhbmRsZS4gKi9cbiAgcHJpdmF0ZSBfX2RlbGV0ZUJ1ZmZlcihyZXNvdXJjZUhhbmRsZTogV2ViR0xSZXNvdXJjZUhhbmRsZSkge1xuICAgIGNvbnN0IGJ1ZmZlciA9IHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShyZXNvdXJjZUhhbmRsZSkgYXMgV2ViR0xCdWZmZXI7XG4gICAgdGhpcy5fX2dsdy5nZXRSYXdDb250ZXh0KCkuZGVsZXRlQnVmZmVyKGJ1ZmZlcik7XG4gICAgdGhpcy5fX3Jlc291cmNlcy5kZWxldGVXZWJHTFJlc291cmNlKHJlc291cmNlSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuIGluZGV4IGJ1ZmZlciBmcm9tIHRoZSBwcm92aWRlZCBhY2Nlc3NvciBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gYWNjZXNzb3IgLSBUaGUgYWNjZXNzb3IgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGVcbiAgICovXG4gIGNyZWF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3Nvcikge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgcmV0dXJuIHRoaXMuX19jcmVhdGVCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIGFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKSk7XG4gIH1cblxuICAvKipcbiAgICogVXBkYXRlcyBhbiBleGlzdGluZyBpbmRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIHRoZSBhY2Nlc3Nvci5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgbmV3IGluZGV4IGRhdGFcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgaW5kZXggYnVmZmVyIHRvIHVwZGF0ZVxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlIG9yIElCTyBub3QgZm91bmRcbiAgICovXG4gIHVwZGF0ZUluZGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IG51bWJlcikge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgdGhpcy5fX3VwZGF0ZUJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgcmVzb3VyY2VIYW5kbGUsIGFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKSwgdHJ1ZSwgJ0lCTycpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSB2ZXJ0ZXggYnVmZmVyIGZyb20gdGhlIHByb3ZpZGVkIGFjY2Vzc29yIGRhdGEuXG4gICAqXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBhY2Nlc3NvciBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXIoYWNjZXNzb3I6IEFjY2Vzc29yKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIGFjY2Vzc29yLmdldFVpbnQ4QXJyYXkoKSk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHZlcnRleCBidWZmZXIgZGlyZWN0bHkgZnJvbSBhIHR5cGVkIGFycmF5LlxuICAgKlxuICAgKiBAcGFyYW0gdHlwZWRBcnJheSAtIFRoZSB0eXBlZCBhcnJheSBjb250YWluaW5nIHZlcnRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgdmVydGV4IGJ1ZmZlclxuICAgKiBAdGhyb3dzIEVycm9yIGlmIG5vIFdlYkdMIGNvbnRleHQgaXMgYXZhaWxhYmxlXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJGcm9tVHlwZWRBcnJheSh0eXBlZEFycmF5OiBUeXBlZEFycmF5KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2x3LmdldFJhd0NvbnRleHQoKTtcbiAgICByZXR1cm4gdGhpcy5fX2NyZWF0ZUJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIHR5cGVkQXJyYXkpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYW4gaW5kZXggYnVmZmVyIGRpcmVjdGx5IGZyb20gYSB0eXBlZCBhcnJheS5cbiAgICpcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgdHlwZWQgYXJyYXkgY29udGFpbmluZyBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgaW5kZXggYnVmZmVyXG4gICAqL1xuICBjcmVhdGVJbmRleEJ1ZmZlckZyb21UeXBlZEFycmF5KHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIHJldHVybiB0aGlzLl9fY3JlYXRlQnVmZmVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCB0eXBlZEFycmF5KTtcbiAgfVxuXG4gIC8qKlxuICAgKiBVcGRhdGVzIGFuIGV4aXN0aW5nIHZlcnRleCBidWZmZXIgd2l0aCBuZXcgZGF0YSBmcm9tIHRoZSBhY2Nlc3Nvci5cbiAgICpcbiAgICogQHBhcmFtIGFjY2Vzc29yIC0gVGhlIGFjY2Vzc29yIGNvbnRhaW5pbmcgbmV3IHZlcnRleCBkYXRhXG4gICAqIEBwYXJhbSByZXNvdXJjZUhhbmRsZSAtIFRoZSBoYW5kbGUgb2YgdGhlIHZlcnRleCBidWZmZXIgdG8gdXBkYXRlXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgb3IgVkJPIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yOiBBY2Nlc3NvciwgcmVzb3VyY2VIYW5kbGU6IG51bWJlcikge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsdy5nZXRSYXdDb250ZXh0KCk7XG4gICAgLy8gVGhlIEdQVSBidWZmZXIgd2FzIGNyZWF0ZWQgZnJvbSB0aGUgYWNjZXNzb3IncyBkYXRhLCBub3QgZnJvbSB0aGUgd2hvbGUgYnVmZmVyIHZpZXcuXG4gICAgLy8gVXNpbmcgdGhlIGJ1ZmZlciB2aWV3IGhlcmUgY291bGQgd3JpdGUgcGFzdCB0aGUgZW5kIG9mIHRoZSBidWZmZXIgd2hlbiB0aGUgdmlldyBpc1xuICAgIC8vIHNoYXJlZCB3aXRoIG90aGVyIGFjY2Vzc29ycyAob3IgaXMgb3RoZXJ3aXNlIGxhcmdlciB0aGFuIHRoZSBhY2Nlc3NvcikuXG4gICAgdGhpcy5fX3VwZGF0ZUJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIHJlc291cmNlSGFuZGxlLCBhY2Nlc3Nvci5nZXRVaW50OEFycmF5KCksIHRydWUsICdWQk8nKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBPdmVyd3JpdGVzIHRoZSBiZWdpbm5pbmcgb2YgYW4gZXhpc3RpbmcgdmVydGV4IGJ1ZmZlciB3aXRoIHRoZSBnaXZlbiB0eXBlZCBhcnJheS5cbiAgICpcbiAgICogVGhlIHZlcnRleCBhcnJheSBiaW5kaW5nIGlzIGxlZnQgdW50b3VjaGVkOiB0aGUgQVJSQVlfQlVGRkVSIGJpbmRpbmcgaXMgbm90IHBhcnQgb2YgdGhlIFZBTyBzdGF0ZSxcbiAgICogc28gdGhpcyBjYW4gYmUgY2FsbGVkIGJldHdlZW4gZHJhdyBjYWxscyB3aXRob3V0IGRpc3R1cmJpbmcgdGhlIGJvdW5kIFZBTy5cbiAgICpcbiAgICogQHBhcmFtIHJlc291cmNlSGFuZGxlIC0gVGhlIGhhbmRsZSBvZiB0aGUgdmVydGV4IGJ1ZmZlciB0byB1cGRhdGVcbiAgICogQHBhcmFtIHR5cGVkQXJyYXkgLSBUaGUgZGF0YSB3cml0dGVuIGZyb20gdGhlIGJlZ2lubmluZyBvZiB0aGUgYnVmZmVyXG4gICAqIEB0aHJvd3MgRXJyb3IgaWYgbm8gV2ViR0wgY29udGV4dCBpcyBhdmFpbGFibGUgb3IgVkJPIG5vdCBmb3VuZFxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyV2l0aFR5cGVkQXJyYXkocmVzb3VyY2VIYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUsIHR5cGVkQXJyYXk6IFR5cGVkQXJyYXkpIHtcbiAgICBjb25zdCBnbCA9IHRoaXMuX19nbHcuZ2V0UmF3Q29udGV4dCgpO1xuICAgIHRoaXMuX191cGRhdGVCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCByZXNvdXJjZUhhbmRsZSwgdHlwZWRBcnJheSwgZmFsc2UsICdWQk8nKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IHZlcnRleCBhcnJheSBvYmplY3QgKFZBTykuXG4gICAqXG4gICAqIEByZXR1cm5zIFRoZSBoYW5kbGUgb2YgdGhlIGNyZWF0ZWQgVkFPIG9yIHVuZGVmaW5lZCBpZiBjcmVhdGlvbiBmYWlsZWRcbiAgICogQHRocm93cyBFcnJvciBpZiBubyBXZWJHTCBjb250ZXh0IGlzIGF2YWlsYWJsZVxuICAgKi9cbiAgY3JlYXRlVmVydGV4QXJyYXkoKSB7XG4gICAgY29uc3QgdmFvID0gdGhpcy5fX2dsdy5jcmVhdGVWZXJ0ZXhBcnJheSgpO1xuICAgIGlmICh2YW8gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19yZWdpc3RlclJlc291cmNlKHZhbyk7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyB2ZXJ0ZXggYnVmZmVycyBhbmQgaW5kZXggYnVmZmVycyBmb3IgYSBwcmltaXRpdmUgYW5kIHJldHVybnMgaGFuZGxlcyBmb3IgdGhlbS5cbiAgICogVGhpcyBtZXRob2QgcHJvY2Vzc2VzIGFsbCB2ZXJ0ZXggYXR0cmlidXRlcyBvZiB0aGUgcHJpbWl0aXZlIGFuZCBjcmVhdGVzIGNvcnJlc3BvbmRpbmcgVkJPcy5cbiAgICpcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBwcmltaXRpdmUgb2JqZWN0IGNvbnRhaW5pbmcgdmVydGV4IGFuZCBpbmRleCBkYXRhXG4gICAqIEByZXR1cm5zIFZlcnRleEhhbmRsZXMgb2JqZWN0IGNvbnRhaW5pbmcgYWxsIGNyZWF0ZWQgYnVmZmVyIGhhbmRsZXMgYW5kIG1ldGFkYXRhXG4gICAqL1xuICBjcmVhdGVWZXJ0ZXhCdWZmZXJBbmRJbmRleEJ1ZmZlcihwcmltaXRpdmU6IFByaW1pdGl2ZSk6IFZlcnRleEhhbmRsZXMge1xuICAgIGNvbnN0IGlib0hhbmRsZSA9IHByaW1pdGl2ZS5oYXNJbmRpY2VzKCkgPyB0aGlzLmNyZWF0ZUluZGV4QnVmZmVyKHByaW1pdGl2ZS5pbmRpY2VzQWNjZXNzb3IhKSA6IHVuZGVmaW5lZDtcblxuICAgIGNvbnN0IGF0dHJpYnV0ZXNGbGFnczogYm9vbGVhbltdID0gbmV3IEFycmF5KFZlcnRleEF0dHJpYnV0ZS5BdHRyaWJ1dGVUeXBlTnVtYmVyKS5maWxsKGZhbHNlKTtcbiAgICBjb25zdCB2Ym9IYW5kbGVzOiBBcnJheTxXZWJHTFJlc291cmNlSGFuZGxlPiA9IFtdO1xuICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnMuZm9yRWFjaCgoYWNjZXNzb3I6IEFjY2Vzc29yLCBpOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IHZib0hhbmRsZSA9IHRoaXMuY3JlYXRlVmVydGV4QnVmZmVyKGFjY2Vzc29yKTtcbiAgICAgIGNvbnN0IHNsb3RJZHggPSBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhwcmltaXRpdmUuYXR0cmlidXRlU2VtYW50aWNzW2ldKTtcbiAgICAgIGF0dHJpYnV0ZXNGbGFnc1tzbG90SWR4XSA9IHRydWU7XG4gICAgICB2Ym9IYW5kbGVzLnB1c2godmJvSGFuZGxlKTtcbiAgICB9KTtcblxuICAgIHJldHVybiB7XG4gICAgICB2YW9IYW5kbGU6IC0xLFxuICAgICAgaWJvSGFuZGxlLFxuICAgICAgdmJvSGFuZGxlcyxcbiAgICAgIGF0dHJpYnV0ZXNGbGFncyxcbiAgICAgIHNldENvbXBsZXRlOiBmYWxzZSxcbiAgICB9O1xuICB9XG5cbiAgLyoqXG4gICAqIFVwZGF0ZXMgZXhpc3RpbmcgdmVydGV4IGJ1ZmZlcnMgYW5kIGluZGV4IGJ1ZmZlcnMgd2l0aCBuZXcgZGF0YSBmcm9tIGEgcHJpbWl0aXZlLlxuICAgKlxuICAgKiBAcGFyYW0gcHJpbWl0aXZlIC0gVGhlIHByaW1pdGl2ZSBvYmplY3QgY29udGFpbmluZyB1cGRhdGVkIHZlcnRleCBhbmQgaW5kZXggZGF0YVxuICAgKiBAcGFyYW0gdmVydGV4SGFuZGxlcyAtIFRoZSBoYW5kbGVzIG9mIHRoZSBidWZmZXJzIHRvIHVwZGF0ZVxuICAgKi9cbiAgdXBkYXRlVmVydGV4QnVmZmVyQW5kSW5kZXhCdWZmZXIocHJpbWl0aXZlOiBQcmltaXRpdmUsIHZlcnRleEhhbmRsZXM6IFZlcnRleEhhbmRsZXMpIHtcbiAgICBpZiAoaXNWYWxpZEhhbmRsZSh2ZXJ0ZXhIYW5kbGVzLmlib0hhbmRsZSkpIHtcbiAgICAgIHRoaXMudXBkYXRlSW5kZXhCdWZmZXIocHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvciBhcyBBY2Nlc3NvciwgdmVydGV4SGFuZGxlcy5pYm9IYW5kbGUpO1xuICAgIH1cblxuICAgIGNvbnN0IGF0dHJpYnV0ZUFjY2Vzc29ycyA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVBY2Nlc3NvcnM7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBhdHRyaWJ1dGVBY2Nlc3NvcnMubGVuZ3RoOyBpKyspIHtcbiAgICAgIHRoaXMudXBkYXRlVmVydGV4QnVmZmVyKGF0dHJpYnV0ZUFjY2Vzc29yc1tpXSwgdmVydGV4SGFuZGxlcy52Ym9IYW5kbGVzW2ldKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQ29uZmlndXJlcyB2ZXJ0ZXggZGF0YSBmb3IgcmVuZGVyaW5nIGJ5IHNldHRpbmcgdXAgVkFPIHdpdGggVkJPcyBhbmQgSUJPLlxuICAgKiBUaGlzIG1ldGhvZCBiaW5kcyB2ZXJ0ZXggYXJyYXlzLCBpbmRleCBidWZmZXJzLCBhbmQgY29uZmlndXJlcyB2ZXJ0ZXggYXR0cmlidXRlIHBvaW50ZXJzLlxuICAgKlxuICAgKiBAcGFyYW0gaGFuZGxlcyAtIE9iamVjdCBjb250YWluaW5nIFZBTywgSUJPLCBhbmQgVkJPIGhhbmRsZXNcbiAgICogQHBhcmFtIGhhbmRsZXMudmFvSGFuZGxlIC0gSGFuZGxlIHRvIHRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0XG4gICAqIEBwYXJhbSBoYW5kbGVzLmlib0hhbmRsZSAtIEhhbmRsZSB0byB0aGUgaW5kZXggYnVmZmVyIG9iamVjdCAob3B0aW9uYWwpXG4gICAqIEBwYXJhbSBoYW5kbGVzLnZib0hhbmRsZXMgLSBBcnJheSBvZiB2ZXJ0ZXggYnVmZmVyIG9iamVjdCBoYW5kbGVzXG4gICAqIEBwYXJhbSBwcmltaXRpdmUgLSBUaGUgcHJpbWl0aXZlIG9iamVjdCBjb250YWluaW5nIHZlcnRleCBhdHRyaWJ1dGUgaW5mb3JtYXRpb25cbiAgICogQHBhcmFtIGluc3RhbmNlSURCdWZmZXJVaWQgLSBIYW5kbGUgdG8gaW5zdGFuY2UgSUQgYnVmZmVyIGZvciBpbnN0YW5jZWQgcmVuZGVyaW5nIChvcHRpb25hbClcbiAgICogQHRocm93cyBFcnJvciBpZiByZXF1aXJlZCBidWZmZXJzIGFyZSBub3QgZm91bmRcbiAgICovXG4gIHNldFZlcnRleERhdGFUb1BpcGVsaW5lKFxuICAgIHtcbiAgICAgIHZhb0hhbmRsZSxcbiAgICAgIGlib0hhbmRsZSxcbiAgICAgIHZib0hhbmRsZXMsXG4gICAgfToge1xuICAgICAgdmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlO1xuICAgICAgaWJvSGFuZGxlPzogV2ViR0xSZXNvdXJjZUhhbmRsZTtcbiAgICAgIHZib0hhbmRsZXM6IEFycmF5PFdlYkdMUmVzb3VyY2VIYW5kbGU+O1xuICAgIH0sXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgaW5zdGFuY2VJREJ1ZmZlclVpZDogV2ViR0xSZXNvdXJjZUhhbmRsZSA9IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkXG4gICkge1xuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19nbHc7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG5cbiAgICBnbHcuYmluZFZlcnRleEFycmF5KHRoaXMuZ2V0V2ViR0xSZXNvdXJjZSh2YW9IYW5kbGUpIGFzIFdlYkdMVmVydGV4QXJyYXlPYmplY3QpO1xuXG4gICAgaWYgKGlib0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBjb25zdCBpYm8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaWJvSGFuZGxlKSBhcyBXZWJHTEJ1ZmZlciB8IG51bGw7XG4gICAgICBpZiAoaWJvID09IG51bGwpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3RoaW5nIEVsZW1lbnQgQXJyYXkgQnVmZmVyIScpO1xuICAgICAgfVxuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5FTEVNRU5UX0FSUkFZX0JVRkZFUiwgaWJvKTtcbiAgICB9XG5cbiAgICB2Ym9IYW5kbGVzLmZvckVhY2goKHZib0hhbmRsZSwgaSkgPT4ge1xuICAgICAgY29uc3QgdmJvID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKHZib0hhbmRsZSkgYXMgV2ViR0xCdWZmZXIgfCBudWxsO1xuICAgICAgaWYgKHZibyA9PSBudWxsKSB7XG4gICAgICAgIHRocm93IG5ldyBFcnJvcihgTm90aGluZyBFbGVtZW50IEFycmF5IEJ1ZmZlciBhdCBpbmRleCAke2l9YCk7XG4gICAgICB9XG4gICAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgdmJvKTtcbiAgICAgIGNvbnN0IHNlbWFudGljID0gcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljc1tpXTtcbiAgICAgIGNvbnN0IGFjY2Vzc29yID0gcHJpbWl0aXZlLmF0dHJpYnV0ZUFjY2Vzc29yc1tpXTtcbiAgICAgIGVuYWJsZVZlcnRleEF0dHJpYnV0ZShnbCwge1xuICAgICAgICBzbG90OiBWZXJ0ZXhBdHRyaWJ1dGUudG9BdHRyaWJ1dGVTbG90RnJvbUpvaW5lZFN0cmluZyhzZW1hbnRpYyksXG4gICAgICAgIGNvbXBvbmVudENvdW50OiBwcmltaXRpdmUuYXR0cmlidXRlQ29tcG9zaXRpb25UeXBlc1tpXS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKSxcbiAgICAgICAgY29tcG9uZW50VHlwZTogcHJpbWl0aXZlLmF0dHJpYnV0ZUNvbXBvbmVudFR5cGVzW2ldLmluZGV4LFxuICAgICAgICBub3JtYWxpemVkOiBhY2Nlc3Nvci5ub3JtYWxpemVkLFxuICAgICAgICBieXRlU3RyaWRlOiBhY2Nlc3Nvci5ieXRlU3RyaWRlLFxuICAgICAgICBpc0ludGVnZXI6IFZlcnRleEF0dHJpYnV0ZS5mcm9tU3RyaW5nKHNlbWFudGljLnNwbGl0KCcuJylbMF0pLmlzSW50ZWdlclR5cGUsXG4gICAgICB9KTtcbiAgICB9KTtcblxuICAgIHNldERlZmF1bHRJbnRlZ2VyQXR0cmlidXRlcyhnbCwgcHJpbWl0aXZlLmF0dHJpYnV0ZVNlbWFudGljcywgZmFsc2UpO1xuXG4gICAgaWYgKGluc3RhbmNlSURCdWZmZXJVaWQgIT09IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkKSB7XG4gICAgICBjb25zdCBpbnN0YW5jZUlEQnVmZmVyID0gdGhpcy5nZXRXZWJHTFJlc291cmNlKGluc3RhbmNlSURCdWZmZXJVaWQpIGFzIFdlYkdMQnVmZmVyIHwgbnVsbDtcbiAgICAgIGlmIChpbnN0YW5jZUlEQnVmZmVyID09IG51bGwpIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdOb3RoaW5nIEVsZW1lbnQgQXJyYXkgQnVmZmVyIGF0IGluZGV4Jyk7XG4gICAgICB9XG4gICAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgaW5zdGFuY2VJREJ1ZmZlcik7XG4gICAgICBjb25zdCBpbnN0YW5jZVNsb3QgPSBWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgICAgZW5hYmxlVmVydGV4QXR0cmlidXRlKGdsLCB7XG4gICAgICAgIHNsb3Q6IGluc3RhbmNlU2xvdCxcbiAgICAgICAgY29tcG9uZW50Q291bnQ6IENvbXBvc2l0aW9uVHlwZS5WZWM0LmdldE51bWJlck9mQ29tcG9uZW50cygpLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLlVuc2lnbmVkSW50LmluZGV4LFxuICAgICAgICBub3JtYWxpemVkOiBmYWxzZSxcbiAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgICAgaXNJbnRlZ2VyOiB0cnVlLFxuICAgICAgfSk7XG4gICAgICBnbHcudmVydGV4QXR0cmliRGl2aXNvcihpbnN0YW5jZVNsb3QsIDEpO1xuICAgIH1cblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBudWxsKTtcbiAgICBnbHcuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbmZpZ3VyZXMgYSBtdWx0aS1kcmF3IGdyb3VwJ3MgVkFPIHdpdGggdGhlIG1lcmdlZCB2ZXJ0ZXggYnVmZmVycywgdGhlIG1lcmdlZFxuICAgKiB1aW50MzIgaW5kZXggYnVmZmVyLCBhbmQgdGhlIHBlci12ZXJ0ZXggaW5zdGFuY2VCYXNlIGF0dHJpYnV0ZSAoZGl2aXNvciAwKS5cbiAgICpcbiAgICogQHBhcmFtIGdyb3VwIC0gVGhlIG11bHRpLWRyYXcgZ3JvdXAgd2hvc2UgdmVydGV4SGFuZGxlcy92ZXJ0aWNlcyBhcmUgYWxyZWFkeSBjcmVhdGVkXG4gICAqL1xuICBzZXRNdWx0aURyYXdWZXJ0ZXhEYXRhVG9QaXBlbGluZShcbiAgICBncm91cDogTXVsdGlEcmF3R3JvdXAsXG4gICAgdmFvSGFuZGxlOiBXZWJHTFJlc291cmNlSGFuZGxlID0gZ3JvdXAudmVydGV4SGFuZGxlcz8udmFvSGFuZGxlID8/IENHQVBJUmVzb3VyY2VSZXBvc2l0b3J5LkludmFsaWRDR0FQSVJlc291cmNlVWlkLFxuICAgIHVzZU1hdGVyaWFsU2lkQXR0cmlidXRlID0gdHJ1ZVxuICApOiB2b2lkIHtcbiAgICBjb25zdCBoYW5kbGVzID0gZ3JvdXAudmVydGV4SGFuZGxlcztcbiAgICBpZiAoaGFuZGxlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IGdsdyA9IHRoaXMuX19nbHc7XG4gICAgY29uc3QgZ2wgPSBnbHcuZ2V0UmF3Q29udGV4dEFzV2ViR0wyKCk7XG4gICAgZ2x3LmJpbmRWZXJ0ZXhBcnJheSh0aGlzLmdldFdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKSBhcyBXZWJHTFZlcnRleEFycmF5T2JqZWN0KTtcblxuICAgIGlmIChoYW5kbGVzLmlib0hhbmRsZSAhPSBudWxsKSB7XG4gICAgICBnbC5iaW5kQnVmZmVyKGdsLkVMRU1FTlRfQVJSQVlfQlVGRkVSLCB0aGlzLmdldFdlYkdMUmVzb3VyY2UoaGFuZGxlcy5pYm9IYW5kbGUpIGFzIFdlYkdMQnVmZmVyKTtcbiAgICB9XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGdyb3VwLmF0dHJpYnV0ZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IGF0dHJpYnV0ZSA9IGdyb3VwLmF0dHJpYnV0ZXNbaV07XG4gICAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgdGhpcy5nZXRXZWJHTFJlc291cmNlKGhhbmRsZXMudmJvSGFuZGxlc1tpXSkgYXMgV2ViR0xCdWZmZXIpO1xuICAgICAgZW5hYmxlVmVydGV4QXR0cmlidXRlKGdsLCB7XG4gICAgICAgIHNsb3Q6IFZlcnRleEF0dHJpYnV0ZS50b0F0dHJpYnV0ZVNsb3RGcm9tSm9pbmVkU3RyaW5nKGF0dHJpYnV0ZS5zZW1hbnRpYyksXG4gICAgICAgIGNvbXBvbmVudENvdW50OiBhdHRyaWJ1dGUuY29tcG9zaXRpb25UeXBlLmdldE51bWJlck9mQ29tcG9uZW50cygpLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBhdHRyaWJ1dGUuY29tcG9uZW50VHlwZS5pbmRleCxcbiAgICAgICAgbm9ybWFsaXplZDogYXR0cmlidXRlLm5vcm1hbGl6ZWQsXG4gICAgICAgIGJ5dGVTdHJpZGU6IGF0dHJpYnV0ZS5ieXRlU3RyaWRlLFxuICAgICAgICBpc0ludGVnZXI6IGF0dHJpYnV0ZS5pc0ludGVnZXJUeXBlLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgLy8gVGhlIGluc3RhbmNlQmFzZSBhbmQgbWF0ZXJpYWxTSUQgc2xvdHMgYXJlIHNldCBiZWxvdy5cbiAgICBzZXREZWZhdWx0SW50ZWdlckF0dHJpYnV0ZXMoXG4gICAgICBnbCxcbiAgICAgIGdyb3VwLmF0dHJpYnV0ZXMubWFwKGF0dHJpYnV0ZSA9PiBhdHRyaWJ1dGUuc2VtYW50aWMpLFxuICAgICAgdHJ1ZVxuICAgICk7XG5cbiAgICAvLyBQZXItdmVydGV4IGluc3RhbmNlIGJhc2UgKHVpbnQzMiwgZGl2aXNvciAwKS5cbiAgICBnbC5iaW5kQnVmZmVyKGdsLkFSUkFZX0JVRkZFUiwgdGhpcy5nZXRXZWJHTFJlc291cmNlKGdyb3VwLmluc3RhbmNlQmFzZVZib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyKTtcbiAgICBjb25zdCBpbnN0YW5jZVNsb3QgPSBWZXJ0ZXhBdHRyaWJ1dGUuSW5zdGFuY2UuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgIGVuYWJsZVZlcnRleEF0dHJpYnV0ZShnbCwgUEVSX1ZFUlRFWF9VSU5UX0FUVFJJQlVURShpbnN0YW5jZVNsb3QpKTtcbiAgICBnbHcudmVydGV4QXR0cmliRGl2aXNvcihpbnN0YW5jZVNsb3QsIDApO1xuXG4gICAgLy8gUGVyLXZlcnRleCBtYXRlcmlhbFNJRCAodWludDMyLCBkaXZpc29yIDApIG9yIGEgZGlzYWJsZWQgZ2VuZXJpYyBzbG90IGZvclxuICAgIC8vIG1hdGVyaWFsLW92ZXJyaWRlIHBhc3Nlcy5cbiAgICBjb25zdCBtYXRlcmlhbFNpZFNsb3QgPSBWZXJ0ZXhBdHRyaWJ1dGUuTWF0ZXJpYWxTaWQuZ2V0QXR0cmlidXRlU2xvdCgpO1xuICAgIGlmICh1c2VNYXRlcmlhbFNpZEF0dHJpYnV0ZSkge1xuICAgICAgZ2wuYmluZEJ1ZmZlcihnbC5BUlJBWV9CVUZGRVIsIHRoaXMuZ2V0V2ViR0xSZXNvdXJjZShncm91cC5tYXRlcmlhbFNpZFZib0hhbmRsZSEpIGFzIFdlYkdMQnVmZmVyKTtcbiAgICAgIGVuYWJsZVZlcnRleEF0dHJpYnV0ZShnbCwgUEVSX1ZFUlRFWF9VSU5UX0FUVFJJQlVURShtYXRlcmlhbFNpZFNsb3QpKTtcbiAgICAgIGdsdy52ZXJ0ZXhBdHRyaWJEaXZpc29yKG1hdGVyaWFsU2lkU2xvdCwgMCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGdsLmRpc2FibGVWZXJ0ZXhBdHRyaWJBcnJheShtYXRlcmlhbFNpZFNsb3QpO1xuICAgICAgZ2wudmVydGV4QXR0cmliSTR1aShtYXRlcmlhbFNpZFNsb3QsIDAsIDAsIDAsIDApO1xuICAgIH1cblxuICAgIGdsLmJpbmRCdWZmZXIoZ2wuQVJSQVlfQlVGRkVSLCBudWxsKTtcbiAgICBnbHcuYmluZFZlcnRleEFycmF5KG51bGwpO1xuICAgIGdsLmJpbmRCdWZmZXIoZ2wuRUxFTUVOVF9BUlJBWV9CVUZGRVIsIG51bGwpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgdGhlIGluZGV4IGJ1ZmZlciwgdGhlIHZlcnRleCBidWZmZXJzIGFuZCB0aGUgdmVydGV4IGFycmF5IG9iamVjdCBvZiBhIHByaW1pdGl2ZS5cbiAgICpcbiAgICogQHBhcmFtIHZlcnRleEhhbmRsZXMgLSBUaGUgaGFuZGxlcyBjcmVhdGVkIGJ5IGNyZWF0ZVZlcnRleEJ1ZmZlckFuZEluZGV4QnVmZmVyIGFuZCBjcmVhdGVWZXJ0ZXhBcnJheVxuICAgKi9cbiAgZGVsZXRlVmVydGV4RGF0YVJlc291cmNlcyh2ZXJ0ZXhIYW5kbGVzOiBWZXJ0ZXhIYW5kbGVzKSB7XG4gICAgaWYgKGlzVmFsaWRIYW5kbGUodmVydGV4SGFuZGxlcy5pYm9IYW5kbGUpKSB7XG4gICAgICB0aGlzLl9fZGVsZXRlQnVmZmVyKHZlcnRleEhhbmRsZXMuaWJvSGFuZGxlKTtcbiAgICB9XG4gICAgZm9yIChjb25zdCB2Ym9IYW5kbGUgb2YgdmVydGV4SGFuZGxlcy52Ym9IYW5kbGVzKSB7XG4gICAgICB0aGlzLl9fZGVsZXRlQnVmZmVyKHZib0hhbmRsZSk7XG4gICAgfVxuICAgIHRoaXMuZGVsZXRlVmVydGV4QXJyYXkodmVydGV4SGFuZGxlcy52YW9IYW5kbGUpO1xuICB9XG5cbiAgLyoqXG4gICAqIERlbGV0ZXMgYSB2ZXJ0ZXggYXJyYXkgb2JqZWN0IGFuZCBmb3JnZXRzIGl0cyBoYW5kbGUuXG4gICAqXG4gICAqIEBwYXJhbSB2YW9IYW5kbGUgLSBUaGUgaGFuZGxlIG9mIHRoZSB2ZXJ0ZXggYXJyYXkgb2JqZWN0XG4gICAqL1xuICBkZWxldGVWZXJ0ZXhBcnJheSh2YW9IYW5kbGU6IFdlYkdMUmVzb3VyY2VIYW5kbGUpIHtcbiAgICBjb25zdCB2YW8gPSB0aGlzLmdldFdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKSBhcyBXZWJHTFZlcnRleEFycmF5T2JqZWN0O1xuICAgIHRoaXMuX19nbHcuZGVsZXRlVmVydGV4QXJyYXkodmFvKTtcbiAgICB0aGlzLl9fcmVzb3VyY2VzLmRlbGV0ZVdlYkdMUmVzb3VyY2UodmFvSGFuZGxlKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZWxldGVzIGEgdmVydGV4IGJ1ZmZlciBvYmplY3QgYW5kIGZvcmdldHMgaXRzIGhhbmRsZS5cbiAgICpcbiAgICogQHBhcmFtIHZib1VpZCAtIFRoZSBoYW5kbGUgb2YgdGhlIHZlcnRleCBidWZmZXIgb2JqZWN0XG4gICAqL1xuICBkZWxldGVWZXJ0ZXhCdWZmZXIodmJvVWlkOiBXZWJHTFJlc291cmNlSGFuZGxlKSB7XG4gICAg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
