import { describe, expect, test } from 'vitest';
import { ENVIRONMENT_SEMANTICS } from '../core/GlobalDataRepository';
import { HdriFormat } from '../definitions/HdriFormat';
import { RenderBackend } from '../definitions/RenderBackend';
import type { Scalar } from '../math/Scalar';
import type { Vector2 } from '../math/Vector2';
import type { Vector4 } from '../math/Vector4';
import { Engine } from '../system/Engine';
import { Environment, type EnvironmentCubeTexture } from './Environment';

const engine = await Engine.init({
  backend: RenderBackend.None,
  canvas: document.createElement('canvas'),
  notToDisplayRnInfoAtInit: true,
});

let textureUidCounter = 1000;
/** A cube texture with only the members the environment reads. */
function fakeCube({
  mipmapLevelNumber = 6,
  hdriFormat = HdriFormat.HDR_LINEAR,
  iblMipLevelSkip = 0,
  isTextureReady = true,
} = {}): EnvironmentCubeTexture {
  return {
    textureUID: textureUidCounter++,
    mipmapLevelNumber,
    hdriFormat,
    iblMipLevelSkip,
    isTextureReady,
  } as unknown as EnvironmentCubeTexture;
}

function slotValues(sid: number) {
  const repo = engine.globalDataRepository;
  return {
    iblParameter: Array.from((repo.getValue(ENVIRONMENT_SEMANTICS.iblParameter, sid) as Vector4)._v),
    hdriFormat: Array.from((repo.getValue(ENVIRONMENT_SEMANTICS.hdriFormat, sid) as Vector2)._v),
    iblMipLevelSkip: (repo.getValue(ENVIRONMENT_SEMANTICS.iblMipLevelSkip, sid) as Scalar)._v[0],
  };
}

describe('EnvironmentRepository', () => {
  test('slot 0 holds the read-only empty environment', () => {
    const empty = engine.environmentRepository.empty;
    expect(empty.environmentSID).toBe(0);
    expect(engine.environmentRepository.getEnvironment(0)).toBe(empty);
    expect(() => {
      empty.diffuseContribution = 0.5;
    }).toThrow();
    expect(() => empty.setCubeMaps(fakeCube(), fakeCube())).toThrow();
    // Destroying the empty environment is ignored.
    empty.destroy();
    expect(empty.isDestroyed).toBe(false);
  });

  test('the empty environment writes no contribution', () => {
    engine.environmentRepository._update();
    const values = slotValues(0);
    expect(values.iblParameter).toEqual([1, 0, 0, 0]);
  });

  test('allocates a slot per environment and frees it on destroy', () => {
    const a = new Environment(engine);
    const b = new Environment(engine);
    expect(a.environmentSID).toBeGreaterThan(0);
    expect(b.environmentSID).not.toBe(a.environmentSID);
    expect(engine.environmentRepository.getEnvironment(a.environmentSID)).toBe(a);

    const sid = a.environmentSID;
    a.destroy();
    expect(a.isDestroyed).toBe(true);
    expect(engine.environmentRepository.getEnvironment(sid)).toBeUndefined();

    // The freed slot is reused.
    const c = new Environment(engine);
    expect(c.environmentSID).toBe(sid);
    b.destroy();
    c.destroy();
  });

  test('throws when the table is full', () => {
    const created: Environment[] = [];
    try {
      expect(() => {
        for (let i = 0; i < engine.environmentRepository.capacity; i++) {
          created.push(new Environment(engine));
        }
      }).toThrow(/maxEnvironmentNumber/);
    } finally {
      for (const environment of created) {
        environment.destroy();
      }
    }
  });

  test('writes the values of each environment into its own slot', () => {
    const diffuse = fakeCube({ hdriFormat: HdriFormat.RGBE_PNG });
    const specular = fakeCube({ mipmapLevelNumber: 9, hdriFormat: HdriFormat.HDR_LINEAR, iblMipLevelSkip: 2 });
    const a = new Environment(engine, {
      diffuse,
      specular,
      diffuseContribution: 0.5,
      specularContribution: 0.25,
      rotation: 1.5,
    });
    const b = new Environment(engine, { diffuse: fakeCube(), specular: fakeCube({ mipmapLevelNumber: 4 }) });

    engine.environmentRepository._update();

    expect(slotValues(a.environmentSID)).toEqual({
      iblParameter: [9, 0.5, 0.25, 1.5],
      hdriFormat: [HdriFormat.RGBE_PNG.index, HdriFormat.HDR_LINEAR.index],
      iblMipLevelSkip: 2,
    });
    expect(slotValues(b.environmentSID).iblParameter).toEqual([4, 1, 1, 0]);

    // A change is picked up by the next update.
    a.rotation = 0.5;
    engine.environmentRepository._update();
    expect(slotValues(a.environmentSID).iblParameter[3]).toBe(0.5);

    // A destroyed environment's slot draws without image-based lighting.
    const sid = a.environmentSID;
    a.destroy();
    expect(slotValues(sid).iblParameter).toEqual([1, 0, 0, 0]);
    b.destroy();
  });

  test('a missing cube map has no contribution', () => {
    const environment = new Environment(engine, { specular: fakeCube({ mipmapLevelNumber: 5 }) });
    engine.environmentRepository._update();
    expect(slotValues(environment.environmentSID).iblParameter).toEqual([5, 0, 1, 0]);
    environment.destroy();
  });

  test('bumps the binding version when the bound cube maps change or become ready', () => {
    const repository = engine.environmentRepository;
    const specular = fakeCube({ isTextureReady: false });
    const environment = new Environment(engine, { diffuse: fakeCube(), specular });
    repository._update();
    const afterCreate = repository.bindingVersion;

    // Nothing changed.
    repository._update();
    expect(repository.bindingVersion).toBe(afterCreate);

    // The specular cube map finished loading.
    (specular as unknown as { isTextureReady: boolean }).isTextureReady = true;
    repository._update();
    expect(repository.bindingVersion).toBeGreaterThan(afterCreate);

    const afterReady = repository.bindingVersion;
    environment.setCubeMaps(fakeCube(), fakeCube());
    repository._update();
    expect(repository.bindingVersion).toBeGreaterThan(afterReady);

    // Contributions are data, not bindings.
    const afterSet = repository.bindingVersion;
    environment.specularContribution = 0.1;
    repository._update();
    expect(repository.bindingVersion).toBe(afterSet);
    environment.destroy();
  });
});
