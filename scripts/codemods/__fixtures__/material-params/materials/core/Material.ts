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
  cullFace = true;
  cullFaceBack = true;
  cullFrontFaceCCW = true;
  colorWriteMask = [true, true, true, true];
  zWriteWhenBlend = false;
  alphaToCoverage = false;
  get blendFuncSrcFactor(): number {
    return 1;
  }
  get blendEquationModeAlpha(): number {
    return 1;
  }
  setBlendFuncFactor(_src: number, _dst: number): void {}
  setBlendFuncSeparateFactor(_src: number, _dst: number, _alphaSrc: number, _alphaDst: number): void {}
  setBlendEquationMode(_mode: number, _modeAlpha?: number): void {}
  calcFingerPrint(): void {}
}

export type TypedMaterial<P> = Material & { readonly params: P };
