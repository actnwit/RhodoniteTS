import { describe, expect, test } from 'vitest';
import { BufferUse } from '../../foundation/definitions/BufferUse';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { Engine } from '../../foundation/system/Engine';
import type { InstanceSidTable } from '../draw/InstanceSidTable';
import { WebGLDataTexture } from './WebGLDataTexture';

const INVALID = CGAPIResourceRepository.InvalidCGAPIResourceUid;

/** The width of the data texture in the tests: 4 texels, so a row holds 64 bytes. */
const WIDTH = 4;

type Call = [string, ...unknown[]];

/** A memory buffer of `byteLength` bytes, of which `takenSizeInByte` are in use. Float `i` holds the value `i`. */
function createBuffer(byteLength: number, takenSizeInByte = byteLength) {
  const array = new Float32Array(byteLength / 4).map((_, i) => i);
  return { byteLength, takenSizeInByte, getArrayBuffer: () => array.buffer };
}

type TestBuffer = ReturnType<typeof createBuffer>;

/** An instance SID table stub whose writers fill the texels with `sid` / `remap` markers. */
function createSidTable(usedEnd: number) {
  const calls: string[] = [];
  const table = {
    usedEnd,
    sidDirty: true,
    remapDirty: true,
    markAllDirty: () => calls.push('markAllDirty'),
    clearSidDirty: () => {
      table.sidDirty = false;
      calls.push('clearSidDirty');
    },
    clearRemapDirty: () => {
      table.remapDirty = false;
      calls.push('clearRemapDirty');
    },
    writeSidTexels: (dst: Float32Array, texelOffset: number, count: number) => {
      dst.fill(1000 + texelOffset);
      calls.push(`writeSid ${texelOffset} ${count}`);
    },
    writeRemapTexels: (dst: Float32Array, texelOffset: number, count: number) => {
      dst.fill(2000 + texelOffset);
      calls.push(`writeRemap ${texelOffset} ${count}`);
    },
  };
  return { table, calls };
}

/**
 * An engine whose WebGL repository records the texture calls in `calls`. Textures get the uids 10, 11, ... in
 * creation order, and `updateTexture` records the region and the first float of the uploaded data.
 */
function createEngine(
  calls: Call[],
  {
    instanceBuffers = [createBuffer(128, 48), createBuffer(64, 16)] as TestBuffer[],
    morphBuffers = [createBuffer(32)] as TestBuffer[],
    multiDraw = false,
    sidTable = createSidTable(5).table,
    excludedByteRanges = [] as [number, number][],
    dirtyByteRanges = [] as [number, number][],
  } = {}
) {
  let nextUid = 10;
  const engine = {
    config: { isMultiDrawEnabled: multiDraw },
    engineState: { totalSizeOfGPUShaderDataStorageExceptMorphData: -1 },
    memoryManager: {
      getSizesOfTheBuffers: () => engine.instanceBuffers.map(buffer => buffer.byteLength),
      getBuffers: (use: unknown) => (use === BufferUse.GPUInstanceData ? engine.instanceBuffers : engine.morphBuffers),
    },
    instanceBuffers,
    morphBuffers,
    lightClusterSystem: {
      _getExcludedByteRanges: () => excludedByteRanges,
      _takeDirtyByteRanges: () => {
        const ranges = [...dirtyByteRanges];
        dirtyByteRanges.length = 0;
        calls.push(['takeDirtyByteRanges']);
        return ranges;
      },
    },
    webglResourceRepository: {
      currentWebGLContextWrapper: { getMaxTextureSize: () => WIDTH },
      isInstanceSidTextureCapable: true,
      instanceSidTable: sidTable,
      createTexStorage2D: (descriptor: { width: number; height: number }) => {
        const uid = nextUid++;
        calls.push(['create', uid, descriptor.width, descriptor.height]);
        return uid;
      },
      updateTexture: (
        uid: number,
        data: Float32Array,
        region: { offsetX: number; offsetY: number; width: number; height: number }
      ) =>
        calls.push(['update', uid, region.offsetX, region.offsetY, region.width, region.height, data[0], data.length]),
      deleteTexture: (uid: number) => calls.push(['delete', uid]),
    },
  };
  return engine as unknown as Engine & typeof engine;
}

function createDataTexture(engine: Engine, calls: Call[]) {
  return new WebGLDataTexture(engine, () => calls.push(['onDeleted']));
}

describe('WebGLDataTexture.update', () => {
  test('creates the texture with the instance data regions and the morph data, uploading only the data in use', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);
    const dataTexture = createDataTexture(engine, calls);

    dataTexture.update();

    expect(calls).toEqual([
      // The buffer count changed from the initial state, so the (not yet created) texture is deleted first.
      ['delete', INVALID],
      ['onDeleted'],
      // Regions of 128 and 64 bytes (whole rows) and 32 bytes of morph data: ceil(224 / 64) = 4 rows.
      ['create', 10, WIDTH, 4],
      // The 48 bytes in use of the first buffer: texels 0 to 2, from float 0.
      ['update', 10, 0, 0, 3, 1, 0, 12],
      // The 16 bytes in use of the second buffer, at its region (byte 128 = row 2): float 0 of the buffer.
      ['update', 10, 0, 2, 1, 1, 0, 4],
      // The morph data after the regions (byte 192 = row 3).
      ['update', 10, 0, 3, 2, 1, 0, 8],
      ['takeDirtyByteRanges'],
    ]);
    expect(dataTexture.textureUid).toBe(10);
    expect(engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData).toBe(192);
  });

  test('aligns the region of each instance data buffer to whole rows', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls, {
      instanceBuffers: [createBuffer(80, 16), createBuffer(64, 16)],
      morphBuffers: [createBuffer(16)],
    });
    const dataTexture = createDataTexture(engine, calls);

    dataTexture.update();

    expect(calls.slice(2, 6)).toEqual([
      // Regions of 128 (80 bytes rounded up to 2 rows) and 64 bytes, and 16 bytes of morph data: 4 rows.
      ['create', 10, WIDTH, 4],
      ['update', 10, 0, 0, 1, 1, 0, 4],
      // The second buffer starts at row 2, not at byte 80.
      ['update', 10, 0, 2, 1, 1, 0, 4],
      ['update', 10, 0, 3, 1, 1, 0, 4],
    ]);
    expect(engine.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData).toBe(192);
  });

  test('reserves the instance SID and remap rows after the data for multi-draw rendering', () => {
    const calls: Call[] = [];
    const { table, calls: tableCalls } = createSidTable(5);
    const dataTexture = createDataTexture(createEngine(calls, { multiDraw: true, sidTable: table }), calls);

    dataTexture.update();

    // 4 data rows, ceil(5 / 4) = 2 SID rows and ceil(ceil(5 / 4) / 4) = 1 remap row.
    expect(calls[2]).toEqual(['create', 10, WIDTH, 7]);
    expect(dataTexture.instanceSidBaseVec4).toBe(4 * WIDTH);
    expect(dataTexture.instanceRemapBaseVec4).toBe(6 * WIDTH);
    // The new texture is empty, so the tables have to be uploaded again.
    expect(tableCalls).toEqual(['markAllDirty']);
  });

  test('later, uploads the data in use except the light cluster ranges, and then the dirty light cluster ranges', () => {
    const calls: Call[] = [];
    const excludedByteRanges: [number, number][] = [[16, 32]];
    const dirtyByteRanges: [number, number][] = [];
    const engine = createEngine(calls, { excludedByteRanges, dirtyByteRanges });
    const dataTexture = createDataTexture(engine, calls);
    dataTexture.update();
    calls.length = 0;

    dirtyByteRanges.push([16, 32], [128, 144]);
    dataTexture.update();

    expect(calls).toEqual([
      // The first buffer without bytes 16 to 32: texel 0, then texel 2.
      ['update', 10, 0, 0, 1, 1, 0, 4],
      ['update', 10, 2, 0, 1, 1, 8, 4],
      // The second buffer.
      ['update', 10, 0, 2, 1, 1, 0, 4],
      ['takeDirtyByteRanges'],
      // The dirty ranges, each in the layer that contains it.
      ['update', 10, 1, 0, 1, 1, 4, 4],
      ['update', 10, 0, 2, 1, 1, 0, 4],
    ]);
  });

  test('uploads a range of several rows as a partial first row, full rows and a partial last row', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls, { instanceBuffers: [createBuffer(256, 240)], morphBuffers: [] });
    const dataTexture = createDataTexture(engine, calls);
    dataTexture.update();
    calls.length = 0;

    engine.lightClusterSystem._getExcludedByteRanges = () => [[0, 32]];
    dataTexture.update();

    // Bytes 32 to 240: texels 2 to 14.
    expect(calls.slice(0, 3)).toEqual([
      ['update', 10, 2, 0, 2, 1, 8, 8],
      ['update', 10, 0, 1, 4, 2, 16, 32],
      ['update', 10, 0, 3, 3, 1, 48, 12],
    ]);
  });

  test('recreates the texture when the number of instance data buffers changed', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);
    const dataTexture = createDataTexture(engine, calls);
    dataTexture.update();
    calls.length = 0;

    engine.instanceBuffers = [...engine.instanceBuffers, createBuffer(64, 16)];
    dataTexture.update();

    expect(calls.slice(0, 3)).toEqual([['delete', 10], ['onDeleted'], ['create', 11, WIDTH, 5]]);
  });
});

describe('WebGLDataTexture.recreateIfMorphDataGrew', () => {
  test('deletes the texture only when the morph data changed after its creation', () => {
    const calls: Call[] = [];
    const engine = createEngine(calls);
    const dataTexture = createDataTexture(engine, calls);

    dataTexture.recreateIfMorphDataGrew();
    expect(calls).toEqual([]);

    dataTexture.update();
    calls.length = 0;
    dataTexture.recreateIfMorphDataGrew();
    expect(calls).toEqual([]);

    engine.morphBuffers = [createBuffer(32), createBuffer(16)];
    dataTexture.recreateIfMorphDataGrew();
    expect(calls).toEqual([['delete', 10], ['onDeleted']]);
    expect(dataTexture.textureUid).toBe(INVALID);
  });
});

describe('WebGLDataTexture.recreateIfInstanceSidCapacityExceeded', () => {
  test('deletes the texture when the instance slots outgrew the reserved rows', () => {
    const calls: Call[] = [];
    const { table } = createSidTable(5);
    const dataTexture = createDataTexture(createEngine(calls, { multiDraw: true, sidTable: table }), calls);
    dataTexture.update();
    calls.length = 0;

    dataTexture.recreateIfInstanceSidCapacityExceeded();
    expect(calls).toEqual([]);

    table.usedEnd = 6;
    dataTexture.recreateIfInstanceSidCapacityExceeded();
    expect(calls).toEqual([['delete', 10], ['onDeleted']]);
  });

  test('does nothing without multi-draw rendering', () => {
    const calls: Call[] = [];
    const { table } = createSidTable(5);
    const dataTexture = createDataTexture(createEngine(calls, { sidTable: table }), calls);
    dataTexture.update();
    calls.length = 0;

    table.usedEnd = 100;
    dataTexture.recreateIfInstanceSidCapacityExceeded();

    expect(calls).toEqual([]);
  });
});

describe('WebGLDataTexture.uploadInstanceSidTables', () => {
  function setup(usedEnd: number) {
    const calls: Call[] = [];
    const { table, calls: tableCalls } = createSidTable(usedEnd);
    const dataTexture = createDataTexture(createEngine(calls, { multiDraw: true, sidTable: table }), calls);
    dataTexture.update();
    calls.length = 0;
    tableCalls.length = 0;
    table.sidDirty = true;
    table.remapDirty = true;
    return { calls, table, tableCalls, dataTexture };
  }

  test('uploads the dirty SID rows, and the remap rows only when an instance is culled', () => {
    const { calls, table, tableCalls, dataTexture } = setup(5);

    dataTexture.uploadInstanceSidTables(table as unknown as InstanceSidTable, 1);

    // The SID region starts at row 4: a full row and a partial row.
    expect(calls).toEqual([
      ['update', 10, 0, 4, 4, 1, 1000, 16],
      ['update', 10, 0, 5, 1, 1, 1004, 4],
    ]);
    expect(tableCalls).toEqual(['writeSid 0 4', 'writeSid 4 1', 'clearSidDirty']);

    calls.length = 0;
    tableCalls.length = 0;
    dataTexture.uploadInstanceSidTables(table as unknown as InstanceSidTable, 0);

    // The remap region starts at row 6, with ceil(5 / 4) = 2 texels.
    expect(calls).toEqual([['update', 10, 0, 6, 2, 1, 2000, 8]]);
    expect(tableCalls).toEqual(['writeRemap 0 2', 'clearRemapDirty']);
  });

  test('clears the dirty flags without uploading when no slot is used', () => {
    const { calls, table, tableCalls, dataTexture } = setup(5);
    table.usedEnd = 0;

    dataTexture.uploadInstanceSidTables(table as unknown as InstanceSidTable, 0);

    expect(calls).toEqual([]);
    expect(tableCalls).toEqual(['clearSidDirty', 'clearRemapDirty']);
  });

  test('does nothing before the texture is created', () => {
    const calls: Call[] = [];
    const { table, calls: tableCalls } = createSidTable(5);
    const dataTexture = createDataTexture(createEngine(calls, { multiDraw: true, sidTable: table }), calls);

    dataTexture.uploadInstanceSidTables(table as unknown as InstanceSidTable, 0);

    expect(calls).toEqual([]);
    expect(tableCalls).toEqual([]);
  });
});

describe('WebGLDataTexture.delete and destroy', () => {
  test('delete resets the layout so that the next update creates the texture again', () => {
    const calls: Call[] = [];
    const { table } = createSidTable(5);
    const dataTexture = createDataTexture(createEngine(calls, { multiDraw: true, sidTable: table }), calls);
    dataTexture.update();
    calls.length = 0;

    dataTexture.delete();
    dataTexture.uploadInstanceSidTables(table as unknown as InstanceSidTable, 0);
    dataTexture.update();

    expect(calls.slice(0, 3)).toEqual([['delete', 10], ['onDeleted'], ['create', 11, WIDTH, 7]]);
  });

  test('destroy deletes the texture once, without notifying the owner', () => {
    const calls: Call[] = [];
    const dataTexture = createDataTexture(createEngine(calls), calls);
    dataTexture.update();
    calls.length = 0;

    dataTexture.destroy();
    dataTexture.destroy();

    expect(calls).toEqual([['delete', 10]]);
    expect(dataTexture.textureUid).toBe(INVALID);
  });
});
