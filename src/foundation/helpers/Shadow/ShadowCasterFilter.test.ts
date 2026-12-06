import { describe, expect, test, vi } from 'vitest';
import type { ISceneGraphEntity } from '../EntityHelper';
import { isLightEntity, isShadowCaster } from './ShadowCasterFilter';

describe('ShadowCasterFilter', () => {
  test('excludes the background assets from the shadow casters', () => {
    const background = { getTagValue: vi.fn(() => 'background-assets') } as unknown as ISceneGraphEntity;
    const mesh = { getTagValue: vi.fn(() => '') } as unknown as ISceneGraphEntity;

    expect(isShadowCaster(background)).toBe(false);
    expect(isShadowCaster(mesh)).toBe(true);
  });

  test('detects the entities that expose a light', () => {
    const light = {
      getTagValue: vi.fn(() => ''),
      getLight: vi.fn(() => ({ id: 'light' })),
    } as unknown as ISceneGraphEntity;
    const mesh = {
      getTagValue: vi.fn(() => ''),
      getLight: vi.fn(() => null),
    } as unknown as ISceneGraphEntity;

    expect(isLightEntity(light)).toBe(true);
    expect(isLightEntity(mesh)).toBe(false);
  });

  test('treats an entity without a light accessor as a non-light', () => {
    const entity = { getTagValue: vi.fn(() => '') } as unknown as ISceneGraphEntity;
    const throwing = {
      getTagValue: vi.fn(() => ''),
      getLight: vi.fn(() => {
        throw new Error('not a light');
      }),
    } as unknown as ISceneGraphEntity;

    expect(isLightEntity(entity)).toBe(false);
    expect(isLightEntity(throwing)).toBe(false);
  });
});
