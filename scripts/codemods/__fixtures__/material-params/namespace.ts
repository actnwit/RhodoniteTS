import type { Material } from './materials/core/Material';
import Rn from './rn';

declare const material: Material;
material.setParameter('roughness', 0.5);
export function shadowed(Rn: unknown) {
  material.setParameter('roughness', Rn);
}
export { Rn };
