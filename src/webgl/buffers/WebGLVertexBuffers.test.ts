import { describe, expect, test } from 'vitest';
import type { ComponentTypeEnum } from '../../foundation/definitions/ComponentType';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType, type CompositionTypeEnum } from '../../foundation/definitions/CompositionType';
import {
  VertexAttribute,
  type VertexAttributeSemanticsJoinedString,
} from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { VertexHandles } from '../../foundation/renderer/CGAPIResourceRepository';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { MultiDrawGroup } from '../draw/MultiDraw';
import { WebGLVertexBuffers } from './WebGLVertexBuffers';

const ARRAY_BUFFER = 0x8892;
const ELEMENT_ARRAY_BUFFER = 0x8893;
const STATIC_DRAW = 0x88e4;

const name = (o: unknown) => (o != null && typeof o === 'object' && 'id' in o ? (o as { id: string }).id : o);

/**
 * A WebGL2 context and context wrapper that record their calls; WebGL objects are shown by their ids. Resources are
 * registered from handle 0, as the repository does.
 */
function setup({ withContext = true } = {}) {
  const calls: unknown[][] = [];
  let next = 0;
  const gl = new Proxy({ ARRAY_BUFFER, ELEMENT_ARRAY_BUFFER, STATIC_DRAW } as Record<string, unknown>, {
    get: (target, property: string) => {
      if (property in target) {
        return target[property];
      }
      return (...args: unknown[]) => {
        if (property === 'createBuffer') {
          const buffer = { id: `buffer#${++next}` };
          calls.push(['createBuffer', buffer.id]);
          return buffer;
        }
        calls.push([property, ...args.map(name)]);
        return undefined;
      };
    },
  });
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    bindVertexArray: (vao: unknown) => calls.push(['bindVertexArray', name(vao)]),
    vertexAttribDivisor: (slot: number, divisor: number) => calls.push(['vertexAttribDivisor', slot, divisor]),
    createVertexArray: () => {
      const vao = { id: `vao#${++next}` };
      calls.push(['createVertexArray', vao.id]);
      return vao;
    },
    deleteVertexArray: (vao: unknown) => calls.push(['deleteVertexArray', name(vao)]),
  } as unknown as WebGLContextWrapper;
  const resources = new Map<number, unknown>();
  let counter = -1;
  const vertexBuffers = new WebGLVertexBuffers({
    getContextWrapper: () => (withContext ? glw : undefined),
    registerResource: obj => {
      resources.set(++counter, obj);
      return counter;
    },
    getWebGLResource: handle => (resources.get(handle) ?? null) as any,
    deleteWebGLResource: handle => {
      resources.delete(handle);
    },
  });
  return { vertexBuffers, calls, resources };
}

const callsNamed = (calls: unknown[][], ...names: string[]) => calls.filter(call => names.includes(call[0] as string));

const accessor = (bytes: number[], { normalized = false, byteStride = 12 } = {}) => ({
  normalized,
  byteStride,
  getUint8Array: () => Uint8Array.from(bytes),
  getTypedArray: () => Uint16Array.from(bytes),
});

type AttributeSpec = [VertexAttributeSemanticsJoinedString, CompositionTypeEnum, ComponentTypeEnum, boolean, number];
const POSITION: AttributeSpec = [VertexAttribute.Position.XYZ, CompositionType.Vec3, ComponentType.Float, false, 12];
const COLOR: AttributeSpec = [VertexAttribute.Color0.XYZ, CompositionType.Vec3, ComponentType.UnsignedByte, true, 4];
const JOINTS: AttributeSpec = [
  VertexAttribute.Joints0.XYZW,
  CompositionType.Vec4,
  ComponentType.UnsignedShort,
  false,
  8,
];

function primitive(attributes: AttributeSpec[], indices?: number[]) {
  return {
    hasIndices: () => indices != null,
    indicesAccessor: indices != null ? accessor(indices) : undefined,
    attributeSemantics: attributes.map(a => a[0]),
    attributeCompositionTypes: attributes.map(a => a[1]),
    attributeComponentTypes: attributes.map(a => a[2]),
    attributeAccessors: attributes.map((a, i) => accessor([i, i + 1], { normalized: a[3], byteStride: a[4] })),
  } as unknown as Primitive;
}

const SLOT = {
  position: VertexAttribute.Position.getAttributeSlot(),
  color: VertexAttribute.Color0.getAttributeSlot(),
  joints: VertexAttribute.Joints0.getAttributeSlot(),
  instance: VertexAttribute.Instance.getAttributeSlot(),
  materialSid: VertexAttribute.MaterialSid.getAttributeSlot(),
};

describe('WebGLVertexBuffers buffer creation', () => {
  test.each([
    [
      'createIndexBuffer',
      ELEMENT_ARRAY_BUFFER,
      (vb: WebGLVertexBuffers) => vb.createIndexBuffer(accessor([1, 2]) as any),
      Uint16Array,
    ],
    [
      'createVertexBuffer',
      ARRAY_BUFFER,
      (vb: WebGLVertexBuffers) => vb.createVertexBuffer(accessor([1, 2]) as any),
      Uint8Array,
    ],
    [
      'createVertexBufferFromTypedArray',
      ARRAY_BUFFER,
      (vb: WebGLVertexBuffers) => vb.createVertexBufferFromTypedArray(new Float32Array([1, 2])),
      Float32Array,
    ],
    [
      'createIndexBufferFromTypedArray',
      ELEMENT_ARRAY_BUFFER,
      (vb: WebGLVertexBuffers) => vb.createIndexBufferFromTypedArray(new Uint32Array([1, 2])),
      Uint32Array,
    ],
  ] as const)(
    '%s unbinds the VAO, uploads STATIC_DRAW data and returns the handle',
    (_name, target, create, dataType) => {
      const { vertexBuffers, calls, resources } = setup();

      const handle = create(vertexBuffers);

      expect(handle).toBe(0);
      expect(name(resources.get(0))).toBe('buffer#1');
      expect(calls.map(call => call.slice(0, 2))).toEqual([
        ['bindVertexArray', null],
        ['createBuffer', 'buffer#1'],
        ['bindBuffer', target],
        ['bufferData', target],
        ['bindBuffer', target],
      ]);
      expect(calls[2][2]).toBe('buffer#1');
      expect(calls[3][2]).toBeInstanceOf(dataType);
      expect(Array.from(calls[3][2] as ArrayLike<number>)).toEqual([1, 2]);
      expect(calls[3][3]).toBe(STATIC_DRAW);
      expect(calls[4][2]).toBe(null);
    }
  );

  test('throws when no context has been added', () => {
    const { vertexBuffers } = setup({ withContext: false });

    expect(() => vertexBuffers.createVertexBufferFromTypedArray(new Uint8Array(1))).toThrow(
      'No WebGLRenderingContext set as Default.'
    );
    expect(() => vertexBuffers.createVertexArray()).toThrow('No WebGLRenderingContext set as Default.');
  });
});

describe('WebGLVertexBuffers buffer updates', () => {
  test('updateIndexBuffer unbinds the VAO, because the ELEMENT_ARRAY_BUFFER binding is VAO state', () => {
    const { vertexBuffers, calls } = setup();
    const handle = vertexBuffers.createIndexBufferFromTypedArray(new Uint16Array(4));
    calls.length = 0;

    vertexBuffers.updateIndexBuffer(accessor([7, 8]) as any, handle);

    expect(calls).toEqual([
      ['bindVertexArray', null],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, 'buffer#1'],
      ['bufferSubData', ELEMENT_ARRAY_BUFFER, 0, Uint16Array.from([7, 8])],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, null],
    ]);
  });

  test('updateVertexBuffer writes the bytes of the accessor', () => {
    const { vertexBuffers, calls } = setup();
    const handle = vertexBuffers.createVertexBufferFromTypedArray(new Uint8Array(4));
    calls.length = 0;

    vertexBuffers.updateVertexBuffer(accessor([7, 8]) as any, handle);

    expect(calls).toEqual([
      ['bindVertexArray', null],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#1'],
      ['bufferSubData', ARRAY_BUFFER, 0, Uint8Array.from([7, 8])],
      ['bindBuffer', ARRAY_BUFFER, null],
    ]);
  });

  test('updateVertexBufferWithTypedArray leaves the bound VAO alone', () => {
    const { vertexBuffers, calls } = setup();
    const handle = vertexBuffers.createVertexBufferFromTypedArray(new Uint8Array(4));
    calls.length = 0;

    vertexBuffers.updateVertexBufferWithTypedArray(handle, new Float32Array([3]));

    expect(calls).toEqual([
      ['bindBuffer', ARRAY_BUFFER, 'buffer#1'],
      ['bufferSubData', ARRAY_BUFFER, 0, new Float32Array([3])],
      ['bindBuffer', ARRAY_BUFFER, null],
    ]);
  });

  test.each([
    ['updateIndexBuffer', (vb: WebGLVertexBuffers) => vb.updateIndexBuffer(accessor([1]) as any, 42), 'Not found IBO.'],
    [
      'updateVertexBuffer',
      (vb: WebGLVertexBuffers) => vb.updateVertexBuffer(accessor([1]) as any, 42),
      'Not found VBO.',
    ],
    [
      'updateVertexBufferWithTypedArray',
      (vb: WebGLVertexBuffers) => vb.updateVertexBufferWithTypedArray(42, new Uint8Array(1)),
      'Not found VBO.',
    ],
  ] as const)('%s throws for an unknown handle without touching GL', (_name, update, message) => {
    const { vertexBuffers, calls } = setup();

    expect(() => update(vertexBuffers)).toThrow(message);
    expect(calls).toEqual([]);
  });
});

describe('WebGLVertexBuffers primitive buffers', () => {
  test('createVertexBufferAndIndexBuffer creates the IBO and one VBO per attribute and flags their slots', () => {
    const { vertexBuffers } = setup();

    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(primitive([POSITION, JOINTS], [0, 1, 2]));

    expect(handles.iboHandle).toBe(0);
    expect(handles.vboHandles).toEqual([1, 2]);
    expect(handles.vaoHandle).toBe(-1);
    expect(handles.setComplete).toBe(false);
    expect(handles.attributesFlags).toHaveLength(VertexAttribute.AttributeTypeNumber);
    expect(handles.attributesFlags.flatMap((flag, slot) => (flag ? [slot] : []))).toEqual(
      [SLOT.position, SLOT.joints].sort((a, b) => a - b)
    );
  });

  test('createVertexBufferAndIndexBuffer leaves iboHandle undefined for a primitive without indices', () => {
    const { vertexBuffers } = setup();

    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(primitive([POSITION]));

    expect(handles.iboHandle).toBeUndefined();
    expect(handles.vboHandles).toEqual([0]);
  });

  test('updateVertexBufferAndIndexBuffer and deleteVertexDataResources handle an index buffer whose handle is 0', () => {
    const { vertexBuffers, calls, resources } = setup();
    const prim = primitive([POSITION], [0, 1, 2]);
    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(prim);
    handles.vaoHandle = vertexBuffers.createVertexArray()!;
    expect(handles.iboHandle).toBe(0);
    calls.length = 0;

    vertexBuffers.updateVertexBufferAndIndexBuffer(prim, handles);
    vertexBuffers.deleteVertexDataResources(handles);

    expect(callsNamed(calls, 'bufferSubData').map(call => call[1])).toEqual([ELEMENT_ARRAY_BUFFER, ARRAY_BUFFER]);
    expect(callsNamed(calls, 'deleteBuffer', 'deleteVertexArray')).toEqual([
      ['deleteBuffer', 'buffer#1'],
      ['deleteBuffer', 'buffer#2'],
      ['deleteVertexArray', 'vao#3'],
    ]);
    expect(resources.size).toBe(0);
  });

  test('a primitive without indices updates and deletes only its VBOs and VAO', () => {
    const { vertexBuffers, calls, resources } = setup();
    const prim = primitive([POSITION]);
    const handles: VertexHandles = vertexBuffers.createVertexBufferAndIndexBuffer(prim);
    handles.vaoHandle = vertexBuffers.createVertexArray()!;
    calls.length = 0;

    vertexBuffers.updateVertexBufferAndIndexBuffer(prim, handles);
    vertexBuffers.deleteVertexDataResources(handles);

    expect(callsNamed(calls, 'bufferSubData').map(call => call[1])).toEqual([ARRAY_BUFFER]);
    expect(callsNamed(calls, 'deleteBuffer', 'deleteVertexArray')).toEqual([
      ['deleteBuffer', 'buffer#1'],
      ['deleteVertexArray', 'vao#2'],
    ]);
    expect(resources.size).toBe(0);
  });

  test('deleteVertexBuffer and deleteVertexArray delete the object and forget the handle', () => {
    const { vertexBuffers, calls, resources } = setup();
    const vbo = vertexBuffers.createVertexBufferFromTypedArray(new Uint8Array(1));
    const vao = vertexBuffers.createVertexArray()!;
    calls.length = 0;

    vertexBuffers.deleteVertexBuffer(vbo);
    vertexBuffers.deleteVertexArray(vao);

    expect(calls).toEqual([
      ['deleteBuffer', 'buffer#1'],
      ['deleteVertexArray', 'vao#2'],
    ]);
    expect(resources.size).toBe(0);
  });
});

describe('WebGLVertexBuffers.setVertexDataToPipeline', () => {
  test('points every attribute at its VBO, sets default integer attributes and the instance ID buffer', () => {
    const { vertexBuffers, calls } = setup();
    const prim = primitive([POSITION, COLOR, JOINTS], [0, 1, 2]);
    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(prim);
    handles.vaoHandle = vertexBuffers.createVertexArray()!;
    const instanceIds = vertexBuffers.createVertexBufferFromTypedArray(new Uint32Array(4));
    calls.length = 0;

    vertexBuffers.setVertexDataToPipeline(handles, prim, instanceIds);

    expect(calls).toEqual([
      ['bindVertexArray', 'vao#5'],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, 'buffer#1'],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#2'],
      ['enableVertexAttribArray', SLOT.position],
      ['vertexAttribPointer', SLOT.position, 3, ComponentType.Float.index, false, 12, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#3'],
      ['enableVertexAttribArray', SLOT.color],
      // A normalized integer accessor feeds a float shader input.
      ['vertexAttribPointer', SLOT.color, 3, ComponentType.UnsignedByte.index, true, 4, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#4'],
      ['enableVertexAttribArray', SLOT.joints],
      ['vertexAttribIPointer', SLOT.joints, 4, ComponentType.UnsignedShort.index, 8, 0],
      // Integer attributes without a VBO: Instance and MaterialSid (Joints0 has one).
      ['disableVertexAttribArray', SLOT.instance],
      ['vertexAttribI4ui', SLOT.instance, 0, 0, 0, 0],
      ['disableVertexAttribArray', SLOT.materialSid],
      ['vertexAttribI4ui', SLOT.materialSid, 0, 0, 0, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#6'],
      ['enableVertexAttribArray', SLOT.instance],
      ['vertexAttribIPointer', SLOT.instance, 4, ComponentType.UnsignedInt.index, 0, 0],
      ['vertexAttribDivisor', SLOT.instance, 1],
      ['bindBuffer', ARRAY_BUFFER, null],
      ['bindVertexArray', null],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, null],
    ]);
  });

  test('without indices or an instance ID buffer it sets every missing integer attribute to 0', () => {
    const { vertexBuffers, calls } = setup();
    const prim = primitive([POSITION]);
    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(prim);
    handles.vaoHandle = vertexBuffers.createVertexArray()!;
    calls.length = 0;

    vertexBuffers.setVertexDataToPipeline(handles, prim);

    expect(callsNamed(calls, 'vertexAttribI4ui').map(call => call[1])).toEqual([
      SLOT.joints,
      SLOT.instance,
      SLOT.materialSid,
    ]);
    expect(callsNamed(calls, 'vertexAttribDivisor')).toEqual([]);
    expect(callsNamed(calls, 'bindBuffer').filter(call => call[1] === ELEMENT_ARRAY_BUFFER)).toEqual([
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, null],
    ]);
  });

  test.each([
    [
      'an index buffer',
      { vaoHandle: 9, iboHandle: 55, vboHandles: [] },
      [],
      undefined,
      'Nothing Element Array Buffer!',
    ],
    [
      'a vertex buffer',
      { vaoHandle: 9, vboHandles: [55] },
      [POSITION],
      undefined,
      'Nothing Element Array Buffer at index 0',
    ],
    ['the instance ID buffer', { vaoHandle: 9, vboHandles: [] }, [], 55, 'Nothing Element Array Buffer at index'],
  ] as const)('throws for a missing %s', (_name, handles, attributes, instanceIds, message) => {
    const { vertexBuffers } = setup();

    expect(() =>
      vertexBuffers.setVertexDataToPipeline(handles as any, primitive([...attributes]), instanceIds)
    ).toThrow(message);
  });
});

describe('WebGLVertexBuffers.setMultiDrawVertexDataToPipeline', () => {
  function multiDrawGroup(vertexBuffers: WebGLVertexBuffers, attributes: AttributeSpec[]) {
    const vboHandles = attributes.map(() => vertexBuffers.createVertexBufferFromTypedArray(new Float32Array(1)));
    const iboHandle = vertexBuffers.createIndexBufferFromTypedArray(new Uint32Array(3));
    const instanceBaseVboHandle = vertexBuffers.createVertexBufferFromTypedArray(new Uint32Array(1));
    const materialSidVboHandle = vertexBuffers.createVertexBufferFromTypedArray(new Uint32Array(1));
    const vaoHandle = vertexBuffers.createVertexArray()!;
    return {
      vertexHandles: { vaoHandle, iboHandle, vboHandles, attributesFlags: [], setComplete: false },
      attributes: attributes.map(([semantic, compositionType, componentType, normalized, byteStride]) => ({
        semantic,
        compositionType,
        componentType,
        normalized,
        byteStride,
        isIntegerType: VertexAttribute.fromString(semantic.split('.')[0]).isIntegerType,
      })),
      instanceBaseVboHandle,
      materialSidVboHandle,
    } as unknown as MultiDrawGroup;
  }

  test('points the merged attributes, the instance base and the materialSID at their VBOs', () => {
    const { vertexBuffers, calls } = setup();
    const group = multiDrawGroup(vertexBuffers, [POSITION, COLOR]);
    calls.length = 0;

    vertexBuffers.setMultiDrawVertexDataToPipeline(group);

    expect(calls).toEqual([
      ['bindVertexArray', 'vao#6'],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, 'buffer#3'],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#1'],
      ['enableVertexAttribArray', SLOT.position],
      ['vertexAttribPointer', SLOT.position, 3, ComponentType.Float.index, false, 12, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#2'],
      ['enableVertexAttribArray', SLOT.color],
      ['vertexAttribPointer', SLOT.color, 3, ComponentType.UnsignedByte.index, true, 4, 0],
      // Only Joints0: the instance and materialSID slots are set below.
      ['disableVertexAttribArray', SLOT.joints],
      ['vertexAttribI4ui', SLOT.joints, 0, 0, 0, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#4'],
      ['enableVertexAttribArray', SLOT.instance],
      ['vertexAttribIPointer', SLOT.instance, 1, ComponentType.UnsignedInt.index, 4, 0],
      ['vertexAttribDivisor', SLOT.instance, 0],
      ['bindBuffer', ARRAY_BUFFER, 'buffer#5'],
      ['enableVertexAttribArray', SLOT.materialSid],
      ['vertexAttribIPointer', SLOT.materialSid, 1, ComponentType.UnsignedInt.index, 4, 0],
      ['vertexAttribDivisor', SLOT.materialSid, 0],
      ['bindBuffer', ARRAY_BUFFER, null],
      ['bindVertexArray', null],
      ['bindBuffer', ELEMENT_ARRAY_BUFFER, null],
    ]);
  });

  test('uses the given VAO and disables the materialSID slot for material-override passes', () => {
    const { vertexBuffers, calls } = setup();
    const group = multiDrawGroup(vertexBuffers, [POSITION, JOINTS]);
    const otherVao = vertexBuffers.createVertexArray()!;
    calls.length = 0;

    vertexBuffers.setMultiDrawVertexDataToPipeline(group, otherVao, false);

    expect(calls[0]).toEqual(['bindVertexArray', 'vao#7']);
    expect(callsNamed(calls, 'vertexAttribIPointer').map(call => call[1])).toEqual([SLOT.joints, SLOT.instance]);
    expect(callsNamed(calls, 'vertexAttribI4ui')).toEqual([['vertexAttribI4ui', SLOT.materialSid, 0, 0, 0, 0]]);
    expect(callsNamed(calls, 'disableVertexAttribArray')).toEqual([['disableVertexAttribArray', SLOT.materialSid]]);
    expect(callsNamed(calls, 'vertexAttribDivisor')).toEqual([['vertexAttribDivisor', SLOT.instance, 0]]);
  });

  test('does nothing for a group without vertex handles', () => {
    const { vertexBuffers, calls } = setup();

    vertexBuffers.setMultiDrawVertexDataToPipeline({ attributes: [] } as unknown as MultiDrawGroup, 3);

    expect(calls).toEqual([]);
  });
});
