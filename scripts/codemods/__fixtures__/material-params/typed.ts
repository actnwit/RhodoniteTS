import { AnimatedScalar, type Material, Sampler, Texture, type TypedMaterial } from './materials/core/Material';

type Params = {
  roughness: number;
  useFog: boolean;
  'odd-name': number;
  normalTexture: Texture | { readonly texture: Texture; readonly sampler?: Sampler };
  baseColorTexture: Texture | { readonly texture: Texture; readonly sampler?: Sampler };
  clearcoatFactor?: number;
};

declare const typed: TypedMaterial<Params>;
declare const untyped: Material;
declare const maybe: TypedMaterial<Params> | undefined;
declare function getMaterial(): Material | undefined;
declare const gl: { getParameter(name: number): unknown };
declare const track: { setFloat32Array(array: Float32Array): void };
const texture = new Texture();
const sampler = new Sampler();

typed.setParameter('roughness', 0.5);
typed.setParameter('odd-name', 1);
typed.setParameter('useFog', 1);
typed.setParameter('clearcoatFactor', 0.25);
typed.setTextureParameter('normalTexture', texture, sampler);
typed.setTextureParameter('normalTexture', texture);
typed.setTextureParameter('baseColorTexture', texture);
untyped.setParameter('roughness', 0.5);
untyped.setTextureParameter('normalTexture', texture);
maybe?.setParameter('roughness', 0.5);
getMaterial()?.setParameter('roughness', 0.5);
untyped.setParameter('roughness', new AnimatedScalar());
untyped.setParameter('roughness', track);
const read = typed.getParameter('roughness');
const result = untyped.setParameter('roughness', 1);
gl.getParameter(1);
export { read, result };
