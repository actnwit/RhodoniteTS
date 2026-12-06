import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { LightComponent } from '../../components/Light/LightComponent';
import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { TransformComponent } from '../../components/Transform';
import { LightType } from '../../definitions/LightType';
import { AABB } from '../../math/AABB';
import { Matrix44 } from '../../math/Matrix44';
import { Vector3 } from '../../math/Vector3';
import type { Engine } from '../../system/Engine';
import { ShadowDirectionalAutoFit } from './ShadowDirectionalAutoFit';

/** An AABB with the given corners. */
function box(min: [number, number, number], max: [number, number, number]) {
  const aabb = new AABB();
  aabb.addPosition(Vector3.fromCopy3(min[0], min[1], min[2]));
  aabb.addPosition(Vector3.fromCopy3(max[0], max[1], max[2]));
  return aabb;
}

/** A visible mesh entity with the given world AABB. */
function meshEntity(worldAABB: AABB, { tag = '', visible = true } = {}) {
  return {
    getSceneGraph: () => ({ isVisible: visible, worldMergedAABBWithSkeletal: worldAABB }),
    tryToGetMesh: () => ({ mesh: {} }),
    getTagValue: () => tag,
    matchTag: (key: string, value: string) => key === 'type' && tag === value,
  } as any;
}

/** A directional light whose shadow camera looks identity-mapped into the world. */
function directionalLight() {
  const light: any = {
    enable: true,
    castShadow: true,
    type: LightType.Directional,
    range: 1,
    shadowAreaSizeForDirectionalLight: 0,
    shadowZNearForDirectionalLight: 0,
    entity: { getSceneGraph: () => ({ matrixInner: Matrix44.identity() }) },
  };
  return light;
}

function setup({ lights = [] as any[], sdfs = [] as any[] } = {}) {
  const engine = {
    componentRepository: {
      getComponentsWithType: vi.fn((cls: any) => (cls === RaymarchingComponent ? sdfs : [])),
      _getComponents: vi.fn((cls: any) => (cls === LightComponent ? lights : undefined)),
    },
  } as unknown as Engine;
  const autoFit = new ShadowDirectionalAutoFit(engine);
  return { autoFit, engine };
}

beforeEach(() => {
  vi.spyOn(TransformComponent, 'getUpdateCount').mockReturnValue(1);
  vi.spyOn(RaymarchingComponent, 'getAABBVersion').mockReturnValue(1);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ShadowDirectionalAutoFit', () => {
  test('fits the directional light to the merged mesh bounds', () => {
    const light = directionalLight();
    const context = setup({ lights: [light] });

    context.autoFit.update([meshEntity(box([-1, -1, -2], [1, 1, -1]))]);

    // area = 1 * 1.15, zNear = 1 / 1.25, zFar = 2 * 1.25
    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(1.15);
    expect(light.shadowZNearForDirectionalLight).toBeCloseTo(0.8);
    expect(light.range).toBeCloseTo(2.5);
  });

  test('reuses the cached bounds until invalidated', () => {
    const light = directionalLight();
    const context = setup({ lights: [light] });
    const entity: any = meshEntity(box([-1, -1, -2], [1, 1, -1]));

    context.autoFit.update([entity]);
    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(1.15);

    // The bounds change but the transform update count does not: the cached bounds are reused.
    entity.getSceneGraph = () => ({ isVisible: true, worldMergedAABBWithSkeletal: box([-2, -2, -4], [2, 2, -2]) });
    context.autoFit.update([entity]);
    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(1.15);

    context.autoFit.invalidate();
    context.autoFit.update([entity]);
    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(2.3);
    expect(light.shadowZNearForDirectionalLight).toBeCloseTo(1.6);
    expect(light.range).toBeCloseTo(5);
  });

  test('merges the SDF bounds into the fit', () => {
    const light = directionalLight();
    const sdf = {
      entity: {
        tryToGetSceneGraph: () => ({ isVisible: true, worldMergedAABBWithSkeletal: box([-3, -3, -6], [3, 3, -3]) }),
        getTagValue: () => '',
      },
    };
    const context = setup({ lights: [light], sdfs: [sdf] });

    context.autoFit.update([meshEntity(box([-1, -1, -2], [1, 1, -1]))]);

    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(3.45);
    expect(light.shadowZNearForDirectionalLight).toBeCloseTo(0.8);
    expect(light.range).toBeCloseTo(7.5);
  });

  test('ignores the invisible meshes and the background assets', () => {
    const light = directionalLight();
    const context = setup({ lights: [light] });

    context.autoFit.update([
      meshEntity(box([-3, -3, -6], [3, 3, -3]), { visible: false }),
      meshEntity(box([-3, -3, -6], [3, 3, -3]), { tag: 'background-assets' }),
      meshEntity(box([-1, -1, -2], [1, 1, -1])),
    ]);

    expect(light.shadowAreaSizeForDirectionalLight).toBeCloseTo(1.15);
  });
});
