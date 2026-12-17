import { describe, expect, test, vi } from 'vitest';
import { BufferUse } from '../definitions/BufferUse';
import { PrimitiveMode } from '../definitions/PrimitiveMode';
import { RenderBackend } from '../definitions/RenderBackend';
import { VertexAttribute } from '../definitions/VertexAttribute';
import { Primitive } from '../geometry/Primitive';
import { Engine } from '../system/Engine';
import { Config } from './Config';
import { ENVIRONMENT_SEMANTICS } from './GlobalDataRepository';

// Creating a material parses shader sources, which are only inlined in the dist bundle. The memory
// bookkeeping under test does not depend on the material, so replace the factory with a minimal stub.
vi.mock('../helpers/materials/createClassicUberMaterial', () => ({
  createClassicUberMaterial: () => ({
    materialUID: 0,
    isTranslucentOpaque: () => false,
    isBlend: () => false,
    _addBelongPrimitive: () => {},
  }),
}));

async function createEngine(config?: Config) {
  return await Engine.init({
    backend: RenderBackend.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
    config,
  });
}

describe('MemoryManager', () => {
  test('createBufferOnDemand does not register a CPUGeneric buffer as a layer', async () => {
    const engine = await createEngine();
    const layerCountBefore = engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.CPUGeneric);

    const buffer = engine.memoryManager.createBufferOnDemand(BufferUse.CPUGeneric, 64, 4);

    // The buffer is owned by its BufferViews / Accessors, so the memory manager must not keep it.
    expect(buffer.byteLength).toBe(64);
    expect(engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.CPUGeneric)).toBe(layerCountBefore);
    expect(engine.memoryManager.getBuffers(BufferUse.CPUGeneric)).not.toContain(buffer);
  });

  test('createBufferOnDemand keeps a GPUVertexData buffer addressable by its layer', async () => {
    const engine = await createEngine();
    const layer = engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.GPUVertexData);

    const buffer = engine.memoryManager.createBufferOnDemand(BufferUse.GPUVertexData, 80, 16);

    // The data texture layout addresses morph data by layer, so this buffer must stay registered.
    expect(buffer.indexOfTheBufferUsage).toBe(layer);
    expect(engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.GPUVertexData)).toBe(layer + 1);
    expect(engine.memoryManager.getBuffer(BufferUse.GPUVertexData, layer)).toBe(buffer);
  });

  test('copyVertexData leaves no CPUGeneric layer behind and keeps the data readable', async () => {
    const engine = await createEngine();
    const layerCountBefore = engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.CPUGeneric);

    const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    const primitive = Primitive.createPrimitive(engine, {
      attributes: [positions],
      attributeSemantics: [VertexAttribute.Position.XYZ],
      primitiveMode: PrimitiveMode.Triangles,
      indices,
    });

    expect(engine.memoryManager.getLayerCountOfTheBufferUsage(BufferUse.CPUGeneric)).toBe(layerCountBefore);

    const positionAccessor = primitive.getAttribute(VertexAttribute.Position.XYZ)!;
    const position = positionAccessor.getVec3(2, {});
    expect(position.x).toBe(1);
    expect(position.y).toBe(1);
    expect(position.z).toBe(0);
    expect(primitive.indicesAccessor!.getScalar(5, {})).toBe(3);
  });

  test('createOrGetBuffer creates no GPUInstanceData layer past the configured ratios', async () => {
    const engine = await createEngine();
    const memoryManager = engine.memoryManager;
    const configuredLayerCount = memoryManager.getConfiguredLayerCount(BufferUse.GPUInstanceData)!;
    expect(configuredLayerCount).toBe(engine.config.bufferSizeDivisionRatiosForGPUInstanceDataUsage.length);

    for (let layer = 0; layer < configuredLayerCount; layer++) {
      expect(memoryManager.createOrGetBuffer(BufferUse.GPUInstanceData, layer).byteLength).toBeGreaterThan(0);
    }
    expect(() => memoryManager.createOrGetBuffer(BufferUse.GPUInstanceData, configuredLayerCount)).toThrow();
    expect(memoryManager.getLayerCountOfTheBufferUsage(BufferUse.GPUInstanceData)).toBe(configuredLayerCount);
  });

  test('an environment table larger than the first layer is placed in a later layer', async () => {
    // The None backend has 16 MiB of GPU data; the first layer (1/32) has 512 KiB and one environment column with
    // 65536 slots needs 1 MiB, so it has to skip the first layer.
    const engine = await createEngine(new Config({ maxEnvironmentNumber: 65536 }));
    const firstLayerByteLength = engine.memoryManager.getBuffer(BufferUse.GPUInstanceData, 0)!.byteLength;

    const vec4Index = engine.globalDataRepository.getLocationOffsetOfProperty(ENVIRONMENT_SEMANTICS.iblParameter);
    expect(vec4Index * 16).toBeGreaterThanOrEqual(firstLayerByteLength);
    expect(engine.globalDataRepository.getValue(ENVIRONMENT_SEMANTICS.iblParameter, 65535)).toBeDefined();
  });

  test('Engine.init rejects an environment table that fits in no layer instead of retrying forever', async () => {
    // One environment column with 524289 slots needs 8 MiB + 16 bytes; the largest layer (12/32 of 16 MiB) has 6 MiB.
    await expect(createEngine(new Config({ maxEnvironmentNumber: 524289 }))).rejects.toThrow(/maxEnvironmentNumber/);
  }, 10000);
});
