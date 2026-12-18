import type { Material } from './materials/core/Material';

declare const maybe: Material | undefined;
declare const holder: { readonly material?: Material };
declare const ready: boolean;

if (ready) maybe?.setParameter('roughness', 0.5);
else maybe?.setParameter('roughness', 1);
if (ready) {
  maybe?.setParameter('roughness', 0.25);
}
holder.material?.setParameter('roughness', 0.75);
