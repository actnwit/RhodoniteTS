import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { getVertexFormat, WebGpuVertexBuffers } from './WebGpuVertexBuffers';

const BUFFER_USAGE = { VERTEX: 1, INDEX: 2, COPY_DST: 4 };

/** Creates the module over a fake device that records its buffer creation and uploads. */
function setup() {
  let nextBuffer = 0;
  const device = {
    limits: { maxBufferSize: 256 * 1024 * 1024 },
    createBuffer: vi.fn((desc: any) => ({ id: `buffer#${++nextBuffer}`, desc, destroy: vi.fn() })),
    queue: { writeBuffer: vi.fn() },
  };
  let nextHandle = 100;
  const clearRenderBundleCache = vi.fn();
  const vertexBuffers = new WebGpuVertexBuffers({
    getDeviceWrapper: () => ({ gpuDevice: device }) as unknown as WebGpuDeviceWrapper,
    getResourceNumber: () => ++nextHandle,
    clearRenderBundleCache,
  });
  return { vertexBuffers, device, clearRenderBundleCache };
}

/** An accessor stand-in with the members the vertex buffer code reads. */
function accessor({
  componentType = ComponentType.Float,
  compositionType = CompositionType.Vec3,
  data = new Float32Array([1, 2, 3]) as ArrayLike<number> & {
    buffer: ArrayBuffer;
    byteOffset: number;
    byteLength: number;
  },
  typedArray,
  normalized = false,
  byteStride = 12,
  byteOffset = 0,
}: {
  componentType?: any;
  compositionType?: any;
  data?: any;
  typedArray?: any;
  normalized?: boolean;
  byteStride?: number;
  byteOffset?: number;
} = {}) {
  return {
    componentType,
    compositionType,
    normalized,
    byteStride,
    byteOffsetInBufferView: byteOffset,
    getUint8Array: () => new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    getTypedArray: () => typedArray ?? data,
  } as any;
}

/** The bytes written by the last queue.writeBuffer call. */
const lastWrite = (device: ReturnType<typeof setup>['device']) => {
  const call = device.queue.writeBuffer.mock.calls.at(-1)!;
  return {
    buffer: call[0],
    offset: call[1],
    data: Array.from(new Uint8Array((call[2] as Uint8Array).buffer, (call[2] as Uint8Array).byteOffset, call[4])),
    size: call[4] as number,
  };
};

beforeEach(() => {
  vi.stubGlobal('GPUBufferUsage', BUFFER_USAGE);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuVertexBuffers', () => {
  test('createVertexBuffer allocates a range in the arena and uploads the accessor data', () => {
    const { vertexBuffers, device } = setup();

    const handle = vertexBuffers.createVertexBuffer(accessor({ data: new Float32Array([1, 2, 3]) }));

    expect(handle).toBe(101);
    expect(device.createBuffer).toHaveBeenCalledWith({
      size: 64 * 1024 * 1024,
      usage: BUFFER_USAGE.VERTEX | BUFFER_USAGE.INDEX | BUFFER_USAGE.COPY_DST,
    });
    const range = vertexBuffers._getVertexBufferRange(handle)!;
    expect(range.size).toBe(12);
    expect(lastWrite(device)).toMatchObject({ buffer: range.buffer, offset: range.offset, size: 12 });
  });

  test('createVertexBufferFromTypedArray uploads the bytes of the typed array', () => {
    const { vertexBuffers, device } = setup();

    const handle = vertexBuffers.createVertexBufferFromTypedArray(new Uint16Array([7, 8, 9]));

    expect(vertexBuffers._getVertexBufferRange(handle)!.size).toBe(6);
    // queue.writeBuffer requires a multiple of 4 bytes, so the 6 bytes are padded to 8.
    expect(lastWrite(device).size).toBe(8);
  });

  test('createIndexBuffer widens 8-bit indices to 16 bits', () => {
    const { vertexBuffers, device } = setup();
    const indexAccessor = accessor({
      componentType: ComponentType.UnsignedByte,
      typedArray: new Uint8Array([1, 2, 3]),
      data: new Uint8Array([1, 2, 3]),
    });

    const handle = vertexBuffers.createIndexBuffer(indexAccessor);

    // WebGPU has no 8-bit index format, so the three indices become three uint16 values.
    expect(vertexBuffers._getVertexBufferRange(handle)!.size).toBe(6);
    expect(lastWrite(device).data).toEqual([1, 0, 2, 0, 3, 0, 0, 0]);
  });

  test('updateVertexBuffer and updateIndexBuffer write into the existing ranges', () => {
    const { vertexBuffers, device } = setup();
    const vboHandle = vertexBuffers.createVertexBuffer(accessor());
    const iboHandle = vertexBuffers.createIndexBuffer(
      accessor({ componentType: ComponentType.UnsignedShort, typedArray: new Uint16Array([4, 5]) })
    );

    vertexBuffers.updateVertexBuffer(accessor({ data: new Float32Array([9, 9, 9]) }), vboHandle);
    expect(lastWrite(device).data).toEqual(Array.from(new Uint8Array(new Float32Array([9, 9, 9]).buffer)));

    vertexBuffers.updateIndexBuffer(
      accessor({ componentType: ComponentType.UnsignedByte, typedArray: new Uint8Array([8, 9]) }),
      iboHandle
    );
    expect(lastWrite(device).data).toEqual([8, 0, 9, 0]);
  });

  test('rejects updates for unknown handles', () => {
    const { vertexBuffers } = setup();

    expect(() => vertexBuffers.updateVertexBuffer(accessor(), 999)).toThrow('Not found VBO.');
    expect(() => vertexBuffers.updateIndexBuffer(accessor(), 999)).toThrow('Not found IBO.');
  });

  test('deleteVertexBuffer releases the range, drops the render bundles and rejects a second delete', () => {
    const { vertexBuffers, clearRenderBundleCache } = setup();
    const handle = vertexBuffers.createVertexBuffer(accessor());

    vertexBuffers.deleteVertexBuffer(handle);

    expect(vertexBuffers._getVertexBufferRange(handle)).toBeUndefined();
    expect(clearRenderBundleCache).toHaveBeenCalledTimes(1);
    expect(() => vertexBuffers.deleteVertexBuffer(handle)).toThrow('Not found VBO.');
  });

  test('creates and releases the buffers of a primitive', () => {
    const { vertexBuffers, clearRenderBundleCache } = setup();
    const primitive = {
      hasIndices: () => true,
      indicesAccessor: accessor({ componentType: ComponentType.UnsignedShort, typedArray: new Uint16Array([0, 1, 2]) }),
      attributeAccessors: [
        accessor(),
        accessor({ compositionType: CompositionType.Vec2, data: new Float32Array([1, 2]), byteStride: 8 }),
      ],
      attributeSemantics: [VertexAttribute.Position.XYZ, VertexAttribute.Texcoord0.XY],
    } as unknown as Primitive;

    const handles = vertexBuffers.createVertexBufferAndIndexBuffer(primitive);

    expect(handles.vaoHandle).toBe(-1);
    expect(handles.vboHandles).toHaveLength(2);
    expect(handles.attributesFlags[VertexAttribute.Position.getAttributeSlot()]).toBe(true);
    expect(handles.attributesFlags[VertexAttribute.Texcoord0.getAttributeSlot()]).toBe(true);

    vertexBuffers.deleteVertexDataResources(handles);

    expect(clearRenderBundleCache).toHaveBeenCalledTimes(3);
    for (const vboHandle of handles.vboHandles) {
      expect(vertexBuffers._getVertexBufferRange(vboHandle)).toBeUndefined();
    }
    // The primitive has indices, so the create call returned an index buffer handle.
    expect(vertexBuffers._getVertexBufferRange(handles.iboHandle!)).toBeUndefined();
  });
});

describe('getVertexFormat', () => {
  const normalizedAccessor = (componentType: any, compositionType: any) =>
    accessor({ componentType, compositionType, normalized: true });

  test('uses a unorm/snorm format for normalized integer accessors', () => {
    expect(getVertexFormat(normalizedAccessor(ComponentType.UnsignedByte, CompositionType.Vec4))).toBe('unorm8x4');
    expect(getVertexFormat(normalizedAccessor(ComponentType.Byte, CompositionType.Vec2))).toBe('snorm8x2');
    expect(getVertexFormat(normalizedAccessor(ComponentType.UnsignedShort, CompositionType.Vec2))).toBe('unorm16x2');
    expect(getVertexFormat(normalizedAccessor(ComponentType.Short, CompositionType.Vec4))).toBe('snorm16x4');
  });

  test('falls back to the plain component format when the normalized one does not exist', () => {
    // WebGPU only provides unorm/snorm formats for two or four components.
    expect(getVertexFormat(normalizedAccessor(ComponentType.UnsignedByte, CompositionType.Vec3))).toBe(
      `${ComponentType.UnsignedByte.webgpu}${CompositionType.Vec3.webgpu}`
    );
    expect(getVertexFormat(normalizedAccessor(ComponentType.Float, CompositionType.Vec3))).toBe(
      `${ComponentType.Float.webgpu}${CompositionType.Vec3.webgpu}`
    );
  });

  test('uses the plain component format for a non-normalized accessor', () => {
    expect(getVertexFormat(accessor())).toBe(`${ComponentType.Float.webgpu}${CompositionType.Vec3.webgpu}`);
  });
});
