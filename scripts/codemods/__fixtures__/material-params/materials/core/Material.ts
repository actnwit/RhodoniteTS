// A stand-in for Rhodonite's Material: the codemod recognizes the methods by the path of their declaration.
export class Texture {
  readonly isTexture = true;
}
export class Sampler {
  readonly isSampler = true;
}
export class AnimatedScalar {
  readonly isAnimated = true;
}

export class Material {
  get params(): unknown {
    return undefined;
  }
  setParameter(_name: string, _value: unknown): void {}
  setTextureParameter(_name: string, _texture: Texture, _sampler?: Sampler): void {}
  getParameter(_name: string): unknown {
    return undefined;
  }
}

export type TypedMaterial<P> = Material & { readonly params: P };
