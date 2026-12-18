import type { Material } from './materials/core/Material';
import { setParamByName } from './other';

declare const material: Material;
material.setParameter('roughness', setParamByName(1));
