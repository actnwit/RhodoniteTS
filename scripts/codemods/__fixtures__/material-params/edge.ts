import type { Material } from './materials/core/Material';

declare const material: Material;
declare const args: [string, number];
material.setParameter(...args);
material.setParameter('roughness', ...([0.5] as const));
material.setParameter(
  'roughness',
  (() => {
    material.setParameter('metallic', 1);
    return 0.5;
  })()
);
import { setParamByName as unrelated } from './other';
unrelated(1);
