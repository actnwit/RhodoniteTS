import type { Material } from './materials/core/Material';

declare const material: Material;
declare const holder: { material: Material };
declare function getMaterial(): Material;
declare const doubleSided: boolean;
declare const maybe: Material | undefined;

material.cullFace = false;
material.cullFace = !doubleSided;
material.cullFaceBack = false;
material.cullFrontFaceCCW = false;
material.cullFrontFaceCCW = doubleSided;
material.colorWriteMask = [true, true, false, false];
holder.material.zWriteWhenBlend = true;
material.alphaToCoverage = material.cullFace;
const src = material.blendFuncSrcFactor + material.blendEquationModeAlpha;
const mask = maybe?.colorWriteMask;
material.colorWriteMask[0] = false;
material.setBlendFuncFactor(1, 2);
holder.material.setBlendFuncSeparateFactor(1, 2, 3, 4);
material.setBlendEquationMode(5);
material.setBlendEquationMode(5, 6);
getMaterial().setBlendFuncFactor(1, 2);
material.calcFingerPrint();
const back = material.cullFaceBack;
