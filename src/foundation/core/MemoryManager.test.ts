import { describe, expect, test, vi } from 'vitest';
import { BufferUse } from '../definitions/BufferUse';
import { PrimitiveMode } from '../definitions/PrimitiveMode';
import { ProcessApproach } from '../definitions/ProcessApproach';
import { VertexAttribute } from '../definitions/VertexAttribute';
import { Primitive } from '../geometry/Primitive';
import { Engine } from '../system/Engine';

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

async function createEngine() {
  return await Engine.init({
    approach: ProcessApproach.None,
    canvas: document.createElement('canvas'),
    notToDisplayRnInfoAtInit: true,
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
});
