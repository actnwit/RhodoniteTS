import type { Material } from './materials/core/Material';

declare const material: Material;

export function local(setParamByName: number) {
  material.setParameter('roughness', setParamByName);
}
material.setParameter('roughness', 1);
