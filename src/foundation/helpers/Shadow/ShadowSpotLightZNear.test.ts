import { describe, expect, test, vi } from 'vitest';
import { LightComponent } from '../../components/Light/LightComponent';
import { RaymarchingComponent } from '../../components/Raymarching/RaymarchingComponent';
import { LightType } from '../../definitions/LightType';
import type { Engine } from '../../system/Engine';
import { updateSpotLightShadowZNear } from './ShadowSpotLightZNear';

const aabb = ({ min = { x: 0, y: 0, z: 0 }, max = { x: 0, y: 0, z: 0 }, vanilla = false } = {}) => ({
  isVanilla: () => vanilla,
  minPoint: min,
  maxPoint: max,
});

/** An entity with a scene graph; a light accessor is added only when given. */
function entityOf({
  tag = '',
  aabb: mergedAABB = null as any,
  position = { x: 0, y: 0, z: 0 },
  getLight = undefined as any,
} = {}) {
  const entity: any = {
    getTagValue: () => tag,
    getSceneGraph: () => ({ worldMergedAABB: mergedAABB, worldPosition: position, isVisible: true }),
  };
  if (getLight !== undefined) {
    entity.getLight = getLight;
  }
  return entity;
}

function lightOf({ range = 10, type = LightType.Spot, enable = true, castShadow = true } = {}) {
  return {
    type,
    enable,
    castShadow,
    range,
    _lightPositionForGpu: { _v: [0, 0, 0] },
    _setShadowZNearForSpotLightAuto: vi.fn(),
  } as any;
}

function setup({ lights = [] as any[], sdfs = [] as any[] } = {}) {
  const engine = {
    componentRepository: {
      getComponentsWithType: vi.fn((cls: any) =>
        cls === LightComponent ? lights : cls === RaymarchingComponent ? sdfs : []
      ),
    },
  } as unknown as Engine;
  return { engine };
}

describe('updateSpotLightShadowZNear', () => {
  test('sets the zNear from the nearest caster AABB', () => {
    const light = lightOf({ range: 10 });
    const near = entityOf({ aabb: aabb({ min: { x: 2, y: 0, z: 0 }, max: { x: 3, y: 1, z: 1 } }) });
    const far = entityOf({ aabb: aabb({ min: { x: 8, y: 0, z: 0 }, max: { x: 9, y: 1, z: 1 } }) });
    const context = setup({ lights: [light] });

    updateSpotLightShadowZNear(context.engine, [near, far]);

    // nearest distance 2 -> 1, capped by range * 0.05 = 0.5
    expect(light._setShadowZNearForSpotLightAuto).toHaveBeenCalledWith(0.5);
  });

  test('skips a caster that encloses the light', () => {
    const light = lightOf({ range: 10 });
    const enclosing = entityOf({ aabb: aabb({ min: { x: -1, y: -1, z: -1 }, max: { x: 1, y: 1, z: 1 } }) });
    const context = setup({ lights: [light] });

    updateSpotLightShadowZNear(context.engine, [enclosing]);

    // The enclosed light keeps the range cap (nearest distance stays unbounded).
    expect(light._setShadowZNearForSpotLightAuto).toHaveBeenCalledWith(0.5);
  });

  test('uses the world position of a caster without a merged AABB', () => {
    const light = lightOf({ range: 10 });
    const caster = entityOf({ aabb: aabb({ vanilla: true }), position: { x: 0, y: 0, z: 4 } });
    const context = setup({ lights: [light] });

    updateSpotLightShadowZNear(context.engine, [caster]);

    // nearest distance 4 -> 2, capped by range * 0.05 = 0.5
    expect(light._setShadowZNearForSpotLightAuto).toHaveBeenCalledWith(0.5);
  });

  test('ignores the light entities and the background assets', () => {
    const light = lightOf({ range: 100 });
    const lightEntity = entityOf({
      aabb: aabb({ min: { x: 0.1, y: 0, z: 0 }, max: { x: 0.2, y: 1, z: 1 } }),
      getLight: () => ({}),
    });
    const background = entityOf({
      tag: 'background-assets',
      aabb: aabb({ min: { x: 0.1, y: 0, z: 0 }, max: { x: 0.2, y: 1, z: 1 } }),
    });
    const far = entityOf({ aabb: aabb({ min: { x: 8, y: 0, z: 0 }, max: { x: 9, y: 1, z: 1 } }) });
    const context = setup({ lights: [light] });

    updateSpotLightShadowZNear(context.engine, [lightEntity, background, far]);

    // Only the far caster bounds zNear: sqrt(64) * 0.5 = 4, clamped to the 1.0 cap.
    expect(light._setShadowZNearForSpotLightAuto).toHaveBeenCalledWith(1);
  });

  test('includes the bounds of the SDF entities', () => {
    const light = lightOf({ range: 100 });
    const raymarchingComponent = {
      entity: {
        getTagValue: () => '',
        tryToGetSceneGraph: () => ({
          isVisible: true,
          worldMergedAABB: aabb({ min: { x: 4, y: 0, z: 0 }, max: { x: 5, y: 1, z: 1 } }),
        }),
      },
    };
    const context = setup({ lights: [light], sdfs: [raymarchingComponent] });

    updateSpotLightShadowZNear(context.engine, []);

    // nearest distance 4 -> 2, clamped to the 1.0 cap.
    expect(light._setShadowZNearForSpotLightAuto).toHaveBeenCalledWith(1);
  });

  test('ignores the lights that do not cast shadows', () => {
    const disabled = lightOf({ enable: false });
    const noShadow = lightOf({ castShadow: false });
    const directional = lightOf({ type: LightType.Directional });
    const context = setup({ lights: [disabled, noShadow, directional] });

    updateSpotLightShadowZNear(context.engine, []);

    expect(disabled._setShadowZNearForSpotLightAuto).not.toHaveBeenCalled();
    expect(noShadow._setShadowZNearForSpotLightAuto).not.toHaveBeenCalled();
    expect(directional._setShadowZNearForSpotLightAuto).not.toHaveBeenCalled();
  });
});
