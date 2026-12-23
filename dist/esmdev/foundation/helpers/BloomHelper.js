// src/foundation/helpers/BloomHelper.ts
import { TextureFormat } from "../definitions/TextureFormat.js";
import { setParamByName } from "../materials/schema/defineMaterialType.js";
import { MathUtil } from "../math/MathUtil.js";
import { Vector2 } from "../math/Vector2.js";
import { VectorN } from "../math/VectorN.js";
import { Expression } from "../renderer/Expression.js";
import { createDetectHighLuminanceMaterial } from "./materials/createDetectHighLuminanceMaterial.js";
import { createGaussianBlurMaterial } from "./materials/createGaussianBlurMaterial.js";
import { createSynthesizeHDRMaterial } from "./materials/createSynthesizeHDRMaterial.js";
import { RenderableHelper } from "./RenderableHelper.js";
import { RenderPassHelper } from "./RenderPassHelper.js";
var Bloom = class {
  /**
   * Constructor for the Bloom helper.
   *
   * @param engine - The engine instance to use for creating the bloom effect
   */
  constructor(engine) {
    this.xo = /* @__PURE__ */ new Map();
    this.yo = /* @__PURE__ */ new Map();
    this.zo = /* @__PURE__ */ new Map();
    this.to = /* @__PURE__ */ new Map();
    this.uo = /* @__PURE__ */ new Map();
    this.vo = /* @__PURE__ */ new Map();
    this.c = engine;
  }
  /**
   * Creates a complete bloom effect expression with all required render passes.
   *
   * The bloom effect consists of three main stages:
   * 1. Detect high luminance areas in the input texture
   * 2. Apply multiple levels of Gaussian blur to create a glow effect
   * 3. Synthesize the original texture with the blurred high luminance areas
   *
   * @param params - Configuration object for the bloom effect
   * @param params.textureToBloom - The source texture to apply bloom effect to
   * @param params.parameters - Bloom effect parameters
   * @param params.parameters.luminanceCriterion - Threshold for detecting high luminance areas (default: 1.0)
   * @param params.parameters.gaussianBlurLevelHighLuminance - Number of blur levels to apply (default: 4)
   * @param params.parameters.gaussianKernelSize - Size of the Gaussian blur kernel (default: 10)
   * @param params.parameters.gaussianVariance - Variance of the Gaussian distribution (default: 10)
   * @param params.parameters.synthesizeCoefficient - Blend coefficients for combining blur levels (default: computed array)
   * @returns Object containing the bloom expression and the final render target texture
   */
  createBloomExpression({
    textureToBloom,
    parameters: {
      luminanceCriterion = 1,
      gaussianBlurLevelHighLuminance = 4,
      gaussianKernelSize = 10,
      gaussianVariance = 10,
      synthesizeCoefficient = [
        1,
        1 / gaussianBlurLevelHighLuminance,
        1 / gaussianBlurLevelHighLuminance,
        1 / gaussianBlurLevelHighLuminance,
        1 / gaussianBlurLevelHighLuminance,
        1 / gaussianBlurLevelHighLuminance
      ]
      // synthesizeCoefficient = [1.0 / 2, 1.0 / 4, 1.0 / 8, 1.0 / 16, 1.0 / 32, 1.0 / 64],
    }
  }) {
    const renderPassDetectHighLuminance = this.Ao(
      textureToBloom,
      luminanceCriterion
    );
    const renderPassesBlurredHighLuminance = this.Bo(
      renderPassDetectHighLuminance,
      gaussianBlurLevelHighLuminance,
      gaussianKernelSize,
      gaussianVariance,
      textureToBloom.width,
      textureToBloom.height
    );
    const renderPassSynthesizeImage = this.Co(
      textureToBloom,
      renderPassesBlurredHighLuminance,
      synthesizeCoefficient
    );
    const renderPasses = [
      renderPassDetectHighLuminance,
      ...renderPassesBlurredHighLuminance,
      renderPassSynthesizeImage
    ];
    for (const renderPass of renderPasses) {
      renderPass.isVrRendering = false;
    }
    const expression = new Expression();
    expression.addRenderPasses(renderPasses);
    return {
      bloomExpression: expression,
      bloomedRenderTarget: renderPassSynthesizeImage.getFramebuffer().colorAttachments[0]
    };
  }
  /**
   * Creates a render pass that detects high luminance areas in the input texture.
   *
   * This is the first stage of the bloom effect where pixels with luminance above
   * the specified criterion are extracted for further processing.
   *
   * @param texture - The input texture to analyze for high luminance areas
   * @param luminanceCriterion - The threshold value for detecting high luminance pixels
   * @returns A render pass configured to detect high luminance areas
   * @private
   */
  Ao(texture, luminanceCriterion) {
    const materialKey = `${texture.width}_${texture.height}`;
    let materialDetectHighLuminance = this.xo.get(materialKey);
    if (materialDetectHighLuminance == null) {
      materialDetectHighLuminance = createDetectHighLuminanceMaterial(
        this.c,
        { maxInstancesNumber: 1 },
        texture
      );
      this.xo.set(materialKey, materialDetectHighLuminance);
    } else {
      setParamByName(materialDetectHighLuminance, "baseColorTexture", texture);
    }
    setParamByName(materialDetectHighLuminance, "luminanceCriterion", luminanceCriterion);
    const renderPassDetectHighLuminance = RenderPassHelper.createScreenDrawRenderPass(
      this.c,
      materialDetectHighLuminance
    );
    renderPassDetectHighLuminance.tryToSetUniqueName("renderPassDetectHighLuminance", true);
    const key = `${texture.width}_${texture.height}`;
    let framebufferDetectHighLuminance = this.uo.get(key);
    if (framebufferDetectHighLuminance == null) {
      framebufferDetectHighLuminance = RenderableHelper.createFrameBuffer(this.c, {
        width: texture.width,
        height: texture.height,
        textureNum: 1,
        textureFormats: [TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      this.uo.set(key, framebufferDetectHighLuminance);
    }
    renderPassDetectHighLuminance.setFramebuffer(framebufferDetectHighLuminance);
    return renderPassDetectHighLuminance;
  }
  /**
   * Creates multiple render passes for applying Gaussian blur to high luminance areas.
   *
   * This method generates a series of blur passes with progressively reduced resolution
   * to create a multi-level bloom effect. Each level applies horizontal and vertical
   * blur passes to achieve a 2D Gaussian blur.
   *
   * @param renderPassHighLuminance - The render pass containing high luminance detection results
   * @param gaussianBlurLevelHighLuminance - Number of blur levels to generate
   * @param gaussianKernelSize - Size of the Gaussian blur kernel
   * @param gaussianVariance - Variance parameter for the Gaussian distribution
   * @param maxResolutionWidth - Maximum width for blur calculations
   * @param maxResolutionHeight - Maximum height for blur calculations
   * @returns Array of render passes for multi-level Gaussian blur
   * @private
   */
  Bo(renderPassHighLuminance, gaussianBlurLevelHighLuminance, gaussianKernelSize, gaussianVariance, maxResolutionWidth, maxResolutionHeight) {
    const renderPasses = [];
    for (let i = 0; i < gaussianBlurLevelHighLuminance; i++) {
      const resolutionWidthBlur = Math.max(maxResolutionWidth >> i + 1, 1);
      const resolutionHeightBlur = Math.max(maxResolutionHeight >> i + 1, 1);
      let renderPassBlurH;
      if (i === 0) {
        renderPassBlurH = this.wo(
          renderPassHighLuminance,
          gaussianKernelSize,
          gaussianVariance,
          true,
          resolutionWidthBlur,
          resolutionHeightBlur
        );
      } else {
        renderPassBlurH = this.wo(
          renderPasses[renderPasses.length - 1],
          gaussianKernelSize,
          gaussianVariance,
          true,
          resolutionWidthBlur,
          resolutionHeightBlur
        );
      }
      renderPassBlurH.tryToSetUniqueName(`renderPassBlurH_${i}`, true);
      const renderPassBlurHV = this.wo(
        renderPassBlurH,
        gaussianKernelSize,
        gaussianVariance,
        false,
        resolutionWidthBlur,
        resolutionHeightBlur
      );
      renderPassBlurHV.tryToSetUniqueName(`renderPassBlurHV_${i}`, true);
      renderPasses.push(renderPassBlurH, renderPassBlurHV);
    }
    return renderPasses;
  }
  /**
   * Creates a single Gaussian blur render pass.
   *
   * This method creates either a horizontal or vertical blur pass using a Gaussian
   * kernel. Two passes (horizontal + vertical) are typically combined to achieve
   * a full 2D Gaussian blur effect.
   *
   * @param renderPassBlurTarget - The source render pass to blur
   * @param gaussianKernelSize - Size of the Gaussian blur kernel
   * @param gaussianVariance - Variance parameter for the Gaussian distribution
   * @param isHorizontal - Whether this is a horizontal (true) or vertical (false) blur pass
   * @param resolutionWidthBlur - Width of the blur render target
   * @param resolutionHeightBlur - Height of the blur render target
   * @returns A configured Gaussian blur render pass
   * @private
   */
  wo(renderPassBlurTarget, gaussianKernelSize, gaussianVariance, isHorizontal, resolutionWidthBlur, resolutionHeightBlur) {
    const materialKey = `${resolutionWidthBlur}_${resolutionHeightBlur}_${isHorizontal}`;
    let material = this.yo.get(materialKey);
    if (material == null) {
      material = createGaussianBlurMaterial(this.c);
      this.yo.set(materialKey, material);
    }
    const gaussianDistributionRatio = MathUtil.computeGaussianDistributionRatioWhoseSumIsOne({
      kernelSize: gaussianKernelSize,
      variance: gaussianVariance
    });
    setParamByName(material, "gaussianKernelSize", gaussianKernelSize);
    setParamByName(material, "gaussianRatio", new VectorN(new Float32Array(gaussianDistributionRatio)));
    setParamByName(material, "framebufferSize", Vector2.fromCopy2(resolutionWidthBlur, resolutionHeightBlur));
    if (isHorizontal === false) {
      setParamByName(material, "isHorizontal", false);
    }
    const framebufferTarget = renderPassBlurTarget.getFramebuffer();
    const TextureTarget = framebufferTarget.colorAttachments[0];
    const renderPass = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.c,
      material,
      TextureTarget
    );
    const key = `${resolutionWidthBlur}_${resolutionHeightBlur}_${isHorizontal}`;
    let framebuffer = this.to.get(key);
    if (framebuffer == null) {
      framebuffer = RenderableHelper.createFrameBuffer(this.c, {
        width: resolutionWidthBlur,
        height: resolutionHeightBlur,
        textureNum: 1,
        textureFormats: [TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      this.to.set(key, framebuffer);
    }
    renderPass.setFramebuffer(framebuffer);
    return renderPass;
  }
  /**
   * Creates a render pass that synthesizes the original texture with blurred high luminance areas.
   *
   * This is the final stage of the bloom effect where the original image is combined
   * with multiple levels of blurred high luminance areas using specified blend coefficients.
   * The result is a bloomed image with HDR-like glow effects.
   *
   * @param texture - The original input texture
   * @param renderPassesBlurredHighLuminance - Array of render passes containing blurred luminance data
   * @param synthesizeCoefficient - Blend coefficients for combining different blur levels
   * @returns A render pass that produces the final bloomed image
   * @private
   */
  Co(texture, renderPassesBlurredHighLuminance, synthesizeCoefficient) {
    const texturesSynthesize = [texture];
    for (let i = 1; i < renderPassesBlurredHighLuminance.length; i += 2) {
      texturesSynthesize.push(
        renderPassesBlurredHighLuminance[i].getFramebuffer().colorAttachments[0]
        // blurred textures
      );
    }
    const materialKey = `${texture.width}_${texture.height}_${texturesSynthesize.length}`;
    let materialSynthesizeTextures = this.zo.get(materialKey);
    if (materialSynthesizeTextures == null) {
      materialSynthesizeTextures = createSynthesizeHDRMaterial(
        this.c,
        {
          maxInstancesNumber: 1
        },
        texturesSynthesize
      );
      this.zo.set(materialKey, materialSynthesizeTextures);
    } else {
      texturesSynthesize.forEach((tex, idx) => {
        setParamByName(materialSynthesizeTextures, `synthesize${idx}Texture`, tex);
      });
    }
    setParamByName(materialSynthesizeTextures, "synthesizeCoefficient", synthesizeCoefficient);
    const renderPassSynthesizeGlare = RenderPassHelper.createScreenDrawRenderPass(
      this.c,
      materialSynthesizeTextures
    );
    renderPassSynthesizeGlare.tryToSetUniqueName("renderPassSynthesizeGlare", true);
    const key = `${texture.width}_${texture.height}`;
    let framebufferSynthesizeImages = this.vo.get(key);
    if (framebufferSynthesizeImages == null) {
      framebufferSynthesizeImages = RenderableHelper.createFrameBuffer(this.c, {
        width: texture.width,
        height: texture.height,
        textureNum: 1,
        textureFormats: [TextureFormat.R11F_G11F_B10F],
        createDepthBuffer: false
      });
      this.vo.set(key, framebufferSynthesizeImages);
    }
    renderPassSynthesizeGlare.setFramebuffer(framebufferSynthesizeImages);
    return renderPassSynthesizeGlare;
  }
  /**
   * Destroys all 3D API resources used by this Bloom instance.
   *
   * This method cleans up all cached framebuffers and their associated GPU resources.
   * It should be called when the Bloom instance is no longer needed to prevent
   * memory leaks and properly release graphics resources.
   *
   * @public
   */
  destroy3DAPIResources() {
    this.to.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.uo.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.vo.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.to.clear();
    this.uo.clear();
    this.vo.clear();
  }
};
export {
  Bloom
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9CbG9vbUhlbHBlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgVGV4dHVyZUZvcm1hdCB9IGZyb20gJy4uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IHNldFBhcmFtQnlOYW1lIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL3NjaGVtYS9kZWZpbmVNYXRlcmlhbFR5cGUnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHsgVmVjdG9yTiB9IGZyb20gJy4uL21hdGgvVmVjdG9yTic7XG5pbXBvcnQgeyBFeHByZXNzaW9uIH0gZnJvbSAnLi4vcmVuZGVyZXIvRXhwcmVzc2lvbic7XG5pbXBvcnQgdHlwZSB7IEZyYW1lQnVmZmVyIH0gZnJvbSAnLi4vcmVuZGVyZXIvRnJhbWVCdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJQYXNzIH0gZnJvbSAnLi4vcmVuZGVyZXIvUmVuZGVyUGFzcyc7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBBYnN0cmFjdFRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBSZW5kZXJUYXJnZXRUZXh0dXJlIH0gZnJvbSAnLi4vdGV4dHVyZXMvUmVuZGVyVGFyZ2V0VGV4dHVyZSc7XG5pbXBvcnQgeyBjcmVhdGVEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWwgfSBmcm9tICcuL21hdGVyaWFscy9jcmVhdGVEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWwnO1xuaW1wb3J0IHsgY3JlYXRlR2F1c3NpYW5CbHVyTWF0ZXJpYWwgfSBmcm9tICcuL21hdGVyaWFscy9jcmVhdGVHYXVzc2lhbkJsdXJNYXRlcmlhbCc7XG5pbXBvcnQgeyBjcmVhdGVTeW50aGVzaXplSERSTWF0ZXJpYWwgfSBmcm9tICcuL21hdGVyaWFscy9jcmVhdGVTeW50aGVzaXplSERSTWF0ZXJpYWwnO1xuaW1wb3J0IHsgUmVuZGVyYWJsZUhlbHBlciB9IGZyb20gJy4vUmVuZGVyYWJsZUhlbHBlcic7XG5pbXBvcnQgeyBSZW5kZXJQYXNzSGVscGVyIH0gZnJvbSAnLi9SZW5kZXJQYXNzSGVscGVyJztcblxuZXhwb3J0IGNsYXNzIEJsb29tIHtcbiAgcHJpdmF0ZSBfX2VuZ2luZTogRW5naW5lO1xuICBwcml2YXRlIF9fbWFwRGV0ZWN0SGlnaEx1bWluYW5jZU1hdGVyaWFsOiBNYXA8c3RyaW5nLCBNYXRlcmlhbD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19tYXBHYXVzc2lhbkJsdXJNYXRlcmlhbDogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWFwU3ludGhlc2l6ZU1hdGVyaWFsOiBNYXA8c3RyaW5nLCBNYXRlcmlhbD4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19tYXBSZWR1Y2VkRnJhbWVidWZmZXI6IE1hcDxzdHJpbmcsIEZyYW1lQnVmZmVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX21hcERldGVjdEhpZ2hMdW1pbmFuY2VGcmFtZWJ1ZmZlcjogTWFwPHN0cmluZywgRnJhbWVCdWZmZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyOiBNYXA8c3RyaW5nLCBGcmFtZUJ1ZmZlcj4gPSBuZXcgTWFwKCk7XG5cbiAgLyoqXG4gICAqIENvbnN0cnVjdG9yIGZvciB0aGUgQmxvb20gaGVscGVyLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZSB0byB1c2UgZm9yIGNyZWF0aW5nIHRoZSBibG9vbSBlZmZlY3RcbiAgICovXG4gIGNvbnN0cnVjdG9yKGVuZ2luZTogRW5naW5lKSB7XG4gICAgdGhpcy5fX2VuZ2luZSA9IGVuZ2luZTtcbiAgfVxuICAvKipcbiAgICogQ3JlYXRlcyBhIGNvbXBsZXRlIGJsb29tIGVmZmVjdCBleHByZXNzaW9uIHdpdGggYWxsIHJlcXVpcmVkIHJlbmRlciBwYXNzZXMuXG4gICAqXG4gICAqIFRoZSBibG9vbSBlZmZlY3QgY29uc2lzdHMgb2YgdGhyZWUgbWFpbiBzdGFnZXM6XG4gICAqIDEuIERldGVjdCBoaWdoIGx1bWluYW5jZSBhcmVhcyBpbiB0aGUgaW5wdXQgdGV4dHVyZVxuICAgKiAyLiBBcHBseSBtdWx0aXBsZSBsZXZlbHMgb2YgR2F1c3NpYW4gYmx1ciB0byBjcmVhdGUgYSBnbG93IGVmZmVjdFxuICAgKiAzLiBTeW50aGVzaXplIHRoZSBvcmlnaW5hbCB0ZXh0dXJlIHdpdGggdGhlIGJsdXJyZWQgaGlnaCBsdW1pbmFuY2UgYXJlYXNcbiAgICpcbiAgICogQHBhcmFtIHBhcmFtcyAtIENvbmZpZ3VyYXRpb24gb2JqZWN0IGZvciB0aGUgYmxvb20gZWZmZWN0XG4gICAqIEBwYXJhbSBwYXJhbXMudGV4dHVyZVRvQmxvb20gLSBUaGUgc291cmNlIHRleHR1cmUgdG8gYXBwbHkgYmxvb20gZWZmZWN0IHRvXG4gICAqIEBwYXJhbSBwYXJhbXMucGFyYW1ldGVycyAtIEJsb29tIGVmZmVjdCBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBwYXJhbXMucGFyYW1ldGVycy5sdW1pbmFuY2VDcml0ZXJpb24gLSBUaHJlc2hvbGQgZm9yIGRldGVjdGluZyBoaWdoIGx1bWluYW5jZSBhcmVhcyAoZGVmYXVsdDogMS4wKVxuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMuZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlIC0gTnVtYmVyIG9mIGJsdXIgbGV2ZWxzIHRvIGFwcGx5IChkZWZhdWx0OiA0KVxuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMuZ2F1c3NpYW5LZXJuZWxTaXplIC0gU2l6ZSBvZiB0aGUgR2F1c3NpYW4gYmx1ciBrZXJuZWwgKGRlZmF1bHQ6IDEwKVxuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMuZ2F1c3NpYW5WYXJpYW5jZSAtIFZhcmlhbmNlIG9mIHRoZSBHYXVzc2lhbiBkaXN0cmlidXRpb24gKGRlZmF1bHQ6IDEwKVxuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMuc3ludGhlc2l6ZUNvZWZmaWNpZW50IC0gQmxlbmQgY29lZmZpY2llbnRzIGZvciBjb21iaW5pbmcgYmx1ciBsZXZlbHMgKGRlZmF1bHQ6IGNvbXB1dGVkIGFycmF5KVxuICAgKiBAcmV0dXJucyBPYmplY3QgY29udGFpbmluZyB0aGUgYmxvb20gZXhwcmVzc2lvbiBhbmQgdGhlIGZpbmFsIHJlbmRlciB0YXJnZXQgdGV4dHVyZVxuICAgKi9cbiAgcHVibGljIGNyZWF0ZUJsb29tRXhwcmVzc2lvbih7XG4gICAgdGV4dHVyZVRvQmxvb20sXG4gICAgcGFyYW1ldGVyczoge1xuICAgICAgbHVtaW5hbmNlQ3JpdGVyaW9uID0gMS4wLFxuICAgICAgZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlID0gNCxcbiAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZSA9IDEwLFxuICAgICAgZ2F1c3NpYW5WYXJpYW5jZSA9IDEwLFxuICAgICAgc3ludGhlc2l6ZUNvZWZmaWNpZW50ID0gW1xuICAgICAgICAxLjAsXG4gICAgICAgIDEuMCAvIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSxcbiAgICAgICAgMS4wIC8gZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlLFxuICAgICAgICAxLjAgLyBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2UsXG4gICAgICAgIDEuMCAvIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSxcbiAgICAgICAgMS4wIC8gZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlLFxuICAgICAgXSxcbiAgICAgIC8vIHN5bnRoZXNpemVDb2VmZmljaWVudCA9IFsxLjAgLyAyLCAxLjAgLyA0LCAxLjAgLyA4LCAxLjAgLyAxNiwgMS4wIC8gMzIsIDEuMCAvIDY0XSxcbiAgICB9LFxuICB9OiB7XG4gICAgdGV4dHVyZVRvQmxvb206IEFic3RyYWN0VGV4dHVyZTtcbiAgICBwYXJhbWV0ZXJzOiB7XG4gICAgICBsdW1pbmFuY2VDcml0ZXJpb24/OiBudW1iZXI7XG4gICAgICBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2U/OiBudW1iZXI7XG4gICAgICBnYXVzc2lhbktlcm5lbFNpemU/OiBudW1iZXI7XG4gICAgICBnYXVzc2lhblZhcmlhbmNlPzogbnVtYmVyO1xuICAgICAgc3ludGhlc2l6ZUNvZWZmaWNpZW50PzogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdO1xuICAgIH07XG4gIH0pOiB7XG4gICAgYmxvb21FeHByZXNzaW9uOiBFeHByZXNzaW9uO1xuICAgIGJsb29tZWRSZW5kZXJUYXJnZXQ6IFJlbmRlclRhcmdldFRleHR1cmU7XG4gIH0ge1xuICAgIC8vIFNldHVwIERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbFxuICAgIGNvbnN0IHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlID0gdGhpcy5fX2NyZWF0ZVJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlKFxuICAgICAgdGV4dHVyZVRvQmxvb20sXG4gICAgICBsdW1pbmFuY2VDcml0ZXJpb25cbiAgICApO1xuXG4gICAgLy8gU2V0dXAgUmVuZGVyUGFzc2VzIGZvciBHYXVzc2lhbkJsdXJcbiAgICBjb25zdCByZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZSA9IHRoaXMuX19jcmVhdGVSZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZShcbiAgICAgIHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlLFxuICAgICAgZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlLFxuICAgICAgZ2F1c3NpYW5LZXJuZWxTaXplLFxuICAgICAgZ2F1c3NpYW5WYXJpYW5jZSxcbiAgICAgIHRleHR1cmVUb0Jsb29tLndpZHRoLFxuICAgICAgdGV4dHVyZVRvQmxvb20uaGVpZ2h0XG4gICAgKTtcblxuICAgIC8vIFNldHVwIFN5bnRoZXNpemVNYXRlcmlhbFxuICAgIGNvbnN0IHJlbmRlclBhc3NTeW50aGVzaXplSW1hZ2UgPSB0aGlzLl9fY3JlYXRlUmVuZGVyUGFzc1N5bnRoZXNpemVJbWFnZShcbiAgICAgIHRleHR1cmVUb0Jsb29tLFxuICAgICAgcmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UsXG4gICAgICBzeW50aGVzaXplQ29lZmZpY2llbnRcbiAgICApO1xuXG4gICAgLy8gU2V0dXAgRXhwcmVzc2lvblxuICAgIGNvbnN0IHJlbmRlclBhc3NlcyA9IFtcbiAgICAgIHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlLFxuICAgICAgLi4ucmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UsXG4gICAgICByZW5kZXJQYXNzU3ludGhlc2l6ZUltYWdlLFxuICAgIF07XG4gICAgZm9yIChjb25zdCByZW5kZXJQYXNzIG9mIHJlbmRlclBhc3Nlcykge1xuICAgICAgLy8gQmxvb20gaXMgYSBzY3JlZW4tc3BhY2UgZWZmZWN0IG92ZXIgdGhlIHdob2xlIHNjZW5lIHRleHR1cmUgKHdoaWNoIGlzIHNpZGUgYnkgc2lkZSBpblxuICAgICAgLy8gc3RlcmVvIFZSKSwgbm90IGEgcGVyLWV5ZSBzY2VuZSBwYXNzLCBzbyB0aGUgVlIgcmVuZGVyZXIgbXVzdCBkcmF3IGl0IG9uY2UuIERyYXdpbmcgaXRcbiAgICAgIC8vIHBlciBleWUgd3JvdGUgaGFsZi13aWR0aCBjb3BpZXMgaW50byB0aGUgZnVsbC1zaXplIGJsb29tIHRhcmdldHMgYW5kIHRyaXBsZWQgdGhlIGltYWdlLlxuICAgICAgcmVuZGVyUGFzcy5pc1ZyUmVuZGVyaW5nID0gZmFsc2U7XG4gICAgfVxuICAgIGNvbnN0IGV4cHJlc3Npb24gPSBuZXcgRXhwcmVzc2lvbigpO1xuICAgIGV4cHJlc3Npb24uYWRkUmVuZGVyUGFzc2VzKHJlbmRlclBhc3Nlcyk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgYmxvb21FeHByZXNzaW9uOiBleHByZXNzaW9uLFxuICAgICAgYmxvb21lZFJlbmRlclRhcmdldDogcmVuZGVyUGFzc1N5bnRoZXNpemVJbWFnZS5nZXRGcmFtZWJ1ZmZlcigpIS5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlclRhcmdldFRleHR1cmUsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIHBhc3MgdGhhdCBkZXRlY3RzIGhpZ2ggbHVtaW5hbmNlIGFyZWFzIGluIHRoZSBpbnB1dCB0ZXh0dXJlLlxuICAgKlxuICAgKiBUaGlzIGlzIHRoZSBmaXJzdCBzdGFnZSBvZiB0aGUgYmxvb20gZWZmZWN0IHdoZXJlIHBpeGVscyB3aXRoIGx1bWluYW5jZSBhYm92ZVxuICAgKiB0aGUgc3BlY2lmaWVkIGNyaXRlcmlvbiBhcmUgZXh0cmFjdGVkIGZvciBmdXJ0aGVyIHByb2Nlc3NpbmcuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlIC0gVGhlIGlucHV0IHRleHR1cmUgdG8gYW5hbHl6ZSBmb3IgaGlnaCBsdW1pbmFuY2UgYXJlYXNcbiAgICogQHBhcmFtIGx1bWluYW5jZUNyaXRlcmlvbiAtIFRoZSB0aHJlc2hvbGQgdmFsdWUgZm9yIGRldGVjdGluZyBoaWdoIGx1bWluYW5jZSBwaXhlbHNcbiAgICogQHJldHVybnMgQSByZW5kZXIgcGFzcyBjb25maWd1cmVkIHRvIGRldGVjdCBoaWdoIGx1bWluYW5jZSBhcmVhc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZVJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlKHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSwgbHVtaW5hbmNlQ3JpdGVyaW9uOiBudW1iZXIpIHtcbiAgICBjb25zdCBtYXRlcmlhbEtleSA9IGAke3RleHR1cmUud2lkdGh9XyR7dGV4dHVyZS5oZWlnaHR9YDtcbiAgICBsZXQgbWF0ZXJpYWxEZXRlY3RIaWdoTHVtaW5hbmNlID0gdGhpcy5fX21hcERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbC5nZXQobWF0ZXJpYWxLZXkpO1xuICAgIGlmIChtYXRlcmlhbERldGVjdEhpZ2hMdW1pbmFuY2UgPT0gbnVsbCkge1xuICAgICAgbWF0ZXJpYWxEZXRlY3RIaWdoTHVtaW5hbmNlID0gY3JlYXRlRGV0ZWN0SGlnaEx1bWluYW5jZU1hdGVyaWFsKFxuICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICB7IG1heEluc3RhbmNlc051bWJlcjogMSB9LFxuICAgICAgICB0ZXh0dXJlXG4gICAgICApO1xuICAgICAgdGhpcy5fX21hcERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbC5zZXQobWF0ZXJpYWxLZXksIG1hdGVyaWFsRGV0ZWN0SGlnaEx1bWluYW5jZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsRGV0ZWN0SGlnaEx1bWluYW5jZSwgJ2Jhc2VDb2xvclRleHR1cmUnLCB0ZXh0dXJlKTtcbiAgICB9XG4gICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWxEZXRlY3RIaWdoTHVtaW5hbmNlLCAnbHVtaW5hbmNlQ3JpdGVyaW9uJywgbHVtaW5hbmNlQ3JpdGVyaW9uKTtcblxuICAgIGNvbnN0IHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlID0gUmVuZGVyUGFzc0hlbHBlci5jcmVhdGVTY3JlZW5EcmF3UmVuZGVyUGFzcyhcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBtYXRlcmlhbERldGVjdEhpZ2hMdW1pbmFuY2VcbiAgICApO1xuICAgIHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlLnRyeVRvU2V0VW5pcXVlTmFtZSgncmVuZGVyUGFzc0RldGVjdEhpZ2hMdW1pbmFuY2UnLCB0cnVlKTtcblxuICAgIGNvbnN0IGtleSA9IGAke3RleHR1cmUud2lkdGh9XyR7dGV4dHVyZS5oZWlnaHR9YDtcbiAgICBsZXQgZnJhbWVidWZmZXJEZXRlY3RIaWdoTHVtaW5hbmNlID0gdGhpcy5fX21hcERldGVjdEhpZ2hMdW1pbmFuY2VGcmFtZWJ1ZmZlci5nZXQoa2V5KTtcbiAgICBpZiAoZnJhbWVidWZmZXJEZXRlY3RIaWdoTHVtaW5hbmNlID09IG51bGwpIHtcbiAgICAgIGZyYW1lYnVmZmVyRGV0ZWN0SGlnaEx1bWluYW5jZSA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogdGV4dHVyZS53aWR0aCxcbiAgICAgICAgaGVpZ2h0OiB0ZXh0dXJlLmhlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFtUZXh0dXJlRm9ybWF0LlJHQkE4XSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fbWFwRGV0ZWN0SGlnaEx1bWluYW5jZUZyYW1lYnVmZmVyLnNldChrZXksIGZyYW1lYnVmZmVyRGV0ZWN0SGlnaEx1bWluYW5jZSk7XG4gICAgfVxuXG4gICAgcmVuZGVyUGFzc0RldGVjdEhpZ2hMdW1pbmFuY2Uuc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXJEZXRlY3RIaWdoTHVtaW5hbmNlKTtcbiAgICByZXR1cm4gcmVuZGVyUGFzc0RldGVjdEhpZ2hMdW1pbmFuY2U7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBtdWx0aXBsZSByZW5kZXIgcGFzc2VzIGZvciBhcHBseWluZyBHYXVzc2lhbiBibHVyIHRvIGhpZ2ggbHVtaW5hbmNlIGFyZWFzLlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBnZW5lcmF0ZXMgYSBzZXJpZXMgb2YgYmx1ciBwYXNzZXMgd2l0aCBwcm9ncmVzc2l2ZWx5IHJlZHVjZWQgcmVzb2x1dGlvblxuICAgKiB0byBjcmVhdGUgYSBtdWx0aS1sZXZlbCBibG9vbSBlZmZlY3QuIEVhY2ggbGV2ZWwgYXBwbGllcyBob3Jpem9udGFsIGFuZCB2ZXJ0aWNhbFxuICAgKiBibHVyIHBhc3NlcyB0byBhY2hpZXZlIGEgMkQgR2F1c3NpYW4gYmx1ci5cbiAgICpcbiAgICogQHBhcmFtIHJlbmRlclBhc3NIaWdoTHVtaW5hbmNlIC0gVGhlIHJlbmRlciBwYXNzIGNvbnRhaW5pbmcgaGlnaCBsdW1pbmFuY2UgZGV0ZWN0aW9uIHJlc3VsdHNcbiAgICogQHBhcmFtIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSAtIE51bWJlciBvZiBibHVyIGxldmVscyB0byBnZW5lcmF0ZVxuICAgKiBAcGFyYW0gZ2F1c3NpYW5LZXJuZWxTaXplIC0gU2l6ZSBvZiB0aGUgR2F1c3NpYW4gYmx1ciBrZXJuZWxcbiAgICogQHBhcmFtIGdhdXNzaWFuVmFyaWFuY2UgLSBWYXJpYW5jZSBwYXJhbWV0ZXIgZm9yIHRoZSBHYXVzc2lhbiBkaXN0cmlidXRpb25cbiAgICogQHBhcmFtIG1heFJlc29sdXRpb25XaWR0aCAtIE1heGltdW0gd2lkdGggZm9yIGJsdXIgY2FsY3VsYXRpb25zXG4gICAqIEBwYXJhbSBtYXhSZXNvbHV0aW9uSGVpZ2h0IC0gTWF4aW11bSBoZWlnaHQgZm9yIGJsdXIgY2FsY3VsYXRpb25zXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIHJlbmRlciBwYXNzZXMgZm9yIG11bHRpLWxldmVsIEdhdXNzaWFuIGJsdXJcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVSZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZShcbiAgICByZW5kZXJQYXNzSGlnaEx1bWluYW5jZTogUmVuZGVyUGFzcyxcbiAgICBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2U6IG51bWJlcixcbiAgICBnYXVzc2lhbktlcm5lbFNpemU6IG51bWJlcixcbiAgICBnYXVzc2lhblZhcmlhbmNlOiBudW1iZXIsXG4gICAgbWF4UmVzb2x1dGlvbldpZHRoOiBudW1iZXIsXG4gICAgbWF4UmVzb2x1dGlvbkhlaWdodDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IHJlbmRlclBhc3NlczogUmVuZGVyUGFzc1tdID0gW107XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZTsgaSsrKSB7XG4gICAgICBjb25zdCByZXNvbHV0aW9uV2lkdGhCbHVyID0gTWF0aC5tYXgobWF4UmVzb2x1dGlvbldpZHRoID4+IChpICsgMSksIDEpO1xuICAgICAgY29uc3QgcmVzb2x1dGlvbkhlaWdodEJsdXIgPSBNYXRoLm1heChtYXhSZXNvbHV0aW9uSGVpZ2h0ID4+IChpICsgMSksIDEpO1xuXG4gICAgICBsZXQgcmVuZGVyUGFzc0JsdXJIOiBSZW5kZXJQYXNzO1xuICAgICAgaWYgKGkgPT09IDApIHtcbiAgICAgICAgcmVuZGVyUGFzc0JsdXJIID0gdGhpcy5fX2NyZWF0ZVJlbmRlclBhc3NHYXVzc2lhbkJsdXIoXG4gICAgICAgICAgcmVuZGVyUGFzc0hpZ2hMdW1pbmFuY2UsXG4gICAgICAgICAgZ2F1c3NpYW5LZXJuZWxTaXplLFxuICAgICAgICAgIGdhdXNzaWFuVmFyaWFuY2UsXG4gICAgICAgICAgdHJ1ZSxcbiAgICAgICAgICByZXNvbHV0aW9uV2lkdGhCbHVyLFxuICAgICAgICAgIHJlc29sdXRpb25IZWlnaHRCbHVyXG4gICAgICAgICk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICByZW5kZXJQYXNzQmx1ckggPSB0aGlzLl9fY3JlYXRlUmVuZGVyUGFzc0dhdXNzaWFuQmx1cihcbiAgICAgICAgICByZW5kZXJQYXNzZXNbcmVuZGVyUGFzc2VzLmxlbmd0aCAtIDFdLFxuICAgICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZSxcbiAgICAgICAgICBnYXVzc2lhblZhcmlhbmNlLFxuICAgICAgICAgIHRydWUsXG4gICAgICAgICAgcmVzb2x1dGlvbldpZHRoQmx1cixcbiAgICAgICAgICByZXNvbHV0aW9uSGVpZ2h0Qmx1clxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgcmVuZGVyUGFzc0JsdXJILnRyeVRvU2V0VW5pcXVlTmFtZShgcmVuZGVyUGFzc0JsdXJIXyR7aX1gLCB0cnVlKTtcblxuICAgICAgY29uc3QgcmVuZGVyUGFzc0JsdXJIViA9IHRoaXMuX19jcmVhdGVSZW5kZXJQYXNzR2F1c3NpYW5CbHVyKFxuICAgICAgICByZW5kZXJQYXNzQmx1ckgsXG4gICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZSxcbiAgICAgICAgZ2F1c3NpYW5WYXJpYW5jZSxcbiAgICAgICAgZmFsc2UsXG4gICAgICAgIHJlc29sdXRpb25XaWR0aEJsdXIsXG4gICAgICAgIHJlc29sdXRpb25IZWlnaHRCbHVyXG4gICAgICApO1xuICAgICAgcmVuZGVyUGFzc0JsdXJIVi50cnlUb1NldFVuaXF1ZU5hbWUoYHJlbmRlclBhc3NCbHVySFZfJHtpfWAsIHRydWUpO1xuXG4gICAgICByZW5kZXJQYXNzZXMucHVzaChyZW5kZXJQYXNzQmx1ckgsIHJlbmRlclBhc3NCbHVySFYpO1xuICAgIH1cblxuICAgIHJldHVybiByZW5kZXJQYXNzZXM7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHNpbmdsZSBHYXVzc2lhbiBibHVyIHJlbmRlciBwYXNzLlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBjcmVhdGVzIGVpdGhlciBhIGhvcml6b250YWwgb3IgdmVydGljYWwgYmx1ciBwYXNzIHVzaW5nIGEgR2F1c3NpYW5cbiAgICoga2VybmVsLiBUd28gcGFzc2VzIChob3Jpem9udGFsICsgdmVydGljYWwpIGFyZSB0eXBpY2FsbHkgY29tYmluZWQgdG8gYWNoaWV2ZVxuICAgKiBhIGZ1bGwgMkQgR2F1c3NpYW4gYmx1ciBlZmZlY3QuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzQmx1clRhcmdldCAtIFRoZSBzb3VyY2UgcmVuZGVyIHBhc3MgdG8gYmx1clxuICAgKiBAcGFyYW0gZ2F1c3NpYW5LZXJuZWxTaXplIC0gU2l6ZSBvZiB0aGUgR2F1c3NpYW4gYmx1ciBrZXJuZWxcbiAgICogQHBhcmFtIGdhdXNzaWFuVmFyaWFuY2UgLSBWYXJpYW5jZSBwYXJhbWV0ZXIgZm9yIHRoZSBHYXVzc2lhbiBkaXN0cmlidXRpb25cbiAgICogQHBhcmFtIGlzSG9yaXpvbnRhbCAtIFdoZXRoZXIgdGhpcyBpcyBhIGhvcml6b250YWwgKHRydWUpIG9yIHZlcnRpY2FsIChmYWxzZSkgYmx1ciBwYXNzXG4gICAqIEBwYXJhbSByZXNvbHV0aW9uV2lkdGhCbHVyIC0gV2lkdGggb2YgdGhlIGJsdXIgcmVuZGVyIHRhcmdldFxuICAgKiBAcGFyYW0gcmVzb2x1dGlvbkhlaWdodEJsdXIgLSBIZWlnaHQgb2YgdGhlIGJsdXIgcmVuZGVyIHRhcmdldFxuICAgKiBAcmV0dXJucyBBIGNvbmZpZ3VyZWQgR2F1c3NpYW4gYmx1ciByZW5kZXIgcGFzc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2NyZWF0ZVJlbmRlclBhc3NHYXVzc2lhbkJsdXIoXG4gICAgcmVuZGVyUGFzc0JsdXJUYXJnZXQ6IFJlbmRlclBhc3MsXG4gICAgZ2F1c3NpYW5LZXJuZWxTaXplOiBudW1iZXIsXG4gICAgZ2F1c3NpYW5WYXJpYW5jZTogbnVtYmVyLFxuICAgIGlzSG9yaXpvbnRhbDogYm9vbGVhbixcbiAgICByZXNvbHV0aW9uV2lkdGhCbHVyOiBudW1iZXIsXG4gICAgcmVzb2x1dGlvbkhlaWdodEJsdXI6IG51bWJlclxuICApIHtcbiAgICBjb25zdCBtYXRlcmlhbEtleSA9IGAke3Jlc29sdXRpb25XaWR0aEJsdXJ9XyR7cmVzb2x1dGlvbkhlaWdodEJsdXJ9XyR7aXNIb3Jpem9udGFsfWA7XG4gICAgbGV0IG1hdGVyaWFsID0gdGhpcy5fX21hcEdhdXNzaWFuQmx1ck1hdGVyaWFsLmdldChtYXRlcmlhbEtleSk7XG4gICAgaWYgKG1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsID0gY3JlYXRlR2F1c3NpYW5CbHVyTWF0ZXJpYWwodGhpcy5fX2VuZ2luZSk7XG4gICAgICB0aGlzLl9fbWFwR2F1c3NpYW5CbHVyTWF0ZXJpYWwuc2V0KG1hdGVyaWFsS2V5LCBtYXRlcmlhbCk7XG4gICAgfVxuXG4gICAgY29uc3QgZ2F1c3NpYW5EaXN0cmlidXRpb25SYXRpbyA9IE1hdGhVdGlsLmNvbXB1dGVHYXVzc2lhbkRpc3RyaWJ1dGlvblJhdGlvV2hvc2VTdW1Jc09uZSh7XG4gICAgICBrZXJuZWxTaXplOiBnYXVzc2lhbktlcm5lbFNpemUsXG4gICAgICB2YXJpYW5jZTogZ2F1c3NpYW5WYXJpYW5jZSxcbiAgICB9KTtcbiAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2dhdXNzaWFuS2VybmVsU2l6ZScsIGdhdXNzaWFuS2VybmVsU2l6ZSk7XG4gICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdnYXVzc2lhblJhdGlvJywgbmV3IFZlY3Rvck4obmV3IEZsb2F0MzJBcnJheShnYXVzc2lhbkRpc3RyaWJ1dGlvblJhdGlvKSkpO1xuICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnZnJhbWVidWZmZXJTaXplJywgVmVjdG9yMi5mcm9tQ29weTIocmVzb2x1dGlvbldpZHRoQmx1ciwgcmVzb2x1dGlvbkhlaWdodEJsdXIpKTtcblxuICAgIGlmIChpc0hvcml6b250YWwgPT09IGZhbHNlKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2lzSG9yaXpvbnRhbCcsIGZhbHNlKTtcbiAgICB9XG5cbiAgICBjb25zdCBmcmFtZWJ1ZmZlclRhcmdldCA9IHJlbmRlclBhc3NCbHVyVGFyZ2V0LmdldEZyYW1lYnVmZmVyKCkhO1xuICAgIGNvbnN0IFRleHR1cmVUYXJnZXQgPSBmcmFtZWJ1ZmZlclRhcmdldC5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIFJlbmRlclRhcmdldFRleHR1cmU7XG4gICAgY29uc3QgcmVuZGVyUGFzcyA9IFJlbmRlclBhc3NIZWxwZXIuY3JlYXRlU2NyZWVuRHJhd1JlbmRlclBhc3NXaXRoQmFzZUNvbG9yVGV4dHVyZShcbiAgICAgIHRoaXMuX19lbmdpbmUsXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIFRleHR1cmVUYXJnZXRcbiAgICApO1xuXG4gICAgY29uc3Qga2V5ID0gYCR7cmVzb2x1dGlvbldpZHRoQmx1cn1fJHtyZXNvbHV0aW9uSGVpZ2h0Qmx1cn1fJHtpc0hvcml6b250YWx9YDtcbiAgICBsZXQgZnJhbWVidWZmZXIgPSB0aGlzLl9fbWFwUmVkdWNlZEZyYW1lYnVmZmVyLmdldChrZXkpO1xuICAgIGlmIChmcmFtZWJ1ZmZlciA9PSBudWxsKSB7XG4gICAgICBmcmFtZWJ1ZmZlciA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogcmVzb2x1dGlvbldpZHRoQmx1cixcbiAgICAgICAgaGVpZ2h0OiByZXNvbHV0aW9uSGVpZ2h0Qmx1cixcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFtUZXh0dXJlRm9ybWF0LlJHQkE4XSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fbWFwUmVkdWNlZEZyYW1lYnVmZmVyLnNldChrZXksIGZyYW1lYnVmZmVyKTtcbiAgICB9XG4gICAgcmVuZGVyUGFzcy5zZXRGcmFtZWJ1ZmZlcihmcmFtZWJ1ZmZlcik7XG5cbiAgICByZXR1cm4gcmVuZGVyUGFzcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgcmVuZGVyIHBhc3MgdGhhdCBzeW50aGVzaXplcyB0aGUgb3JpZ2luYWwgdGV4dHVyZSB3aXRoIGJsdXJyZWQgaGlnaCBsdW1pbmFuY2UgYXJlYXMuXG4gICAqXG4gICAqIFRoaXMgaXMgdGhlIGZpbmFsIHN0YWdlIG9mIHRoZSBibG9vbSBlZmZlY3Qgd2hlcmUgdGhlIG9yaWdpbmFsIGltYWdlIGlzIGNvbWJpbmVkXG4gICAqIHdpdGggbXVsdGlwbGUgbGV2ZWxzIG9mIGJsdXJyZWQgaGlnaCBsdW1pbmFuY2UgYXJlYXMgdXNpbmcgc3BlY2lmaWVkIGJsZW5kIGNvZWZmaWNpZW50cy5cbiAgICogVGhlIHJlc3VsdCBpcyBhIGJsb29tZWQgaW1hZ2Ugd2l0aCBIRFItbGlrZSBnbG93IGVmZmVjdHMuXG4gICAqXG4gICAqIEBwYXJhbSB0ZXh0dXJlIC0gVGhlIG9yaWdpbmFsIGlucHV0IHRleHR1cmVcbiAgICogQHBhcmFtIHJlbmRlclBhc3Nlc0JsdXJyZWRIaWdoTHVtaW5hbmNlIC0gQXJyYXkgb2YgcmVuZGVyIHBhc3NlcyBjb250YWluaW5nIGJsdXJyZWQgbHVtaW5hbmNlIGRhdGFcbiAgICogQHBhcmFtIHN5bnRoZXNpemVDb2VmZmljaWVudCAtIEJsZW5kIGNvZWZmaWNpZW50cyBmb3IgY29tYmluaW5nIGRpZmZlcmVudCBibHVyIGxldmVsc1xuICAgKiBAcmV0dXJucyBBIHJlbmRlciBwYXNzIHRoYXQgcHJvZHVjZXMgdGhlIGZpbmFsIGJsb29tZWQgaW1hZ2VcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVSZW5kZXJQYXNzU3ludGhlc2l6ZUltYWdlKFxuICAgIHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSxcbiAgICByZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZTogUmVuZGVyUGFzc1tdLFxuICAgIHN5bnRoZXNpemVDb2VmZmljaWVudDogW251bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXJdXG4gICkge1xuICAgIGNvbnN0IHRleHR1cmVzU3ludGhlc2l6ZSA9IFt0ZXh0dXJlXSBhcyBBYnN0cmFjdFRleHR1cmVbXTsgLy8gb3JpZ2luYWwgdGV4dHVyZVxuICAgIGZvciAobGV0IGkgPSAxOyBpIDwgcmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UubGVuZ3RoOyBpICs9IDIpIHtcbiAgICAgIHRleHR1cmVzU3ludGhlc2l6ZS5wdXNoKFxuICAgICAgICByZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZVtpXS5nZXRGcmFtZWJ1ZmZlcigpIS5jb2xvckF0dGFjaG1lbnRzWzBdIGFzIHVua25vd24gYXMgQWJzdHJhY3RUZXh0dXJlIC8vIGJsdXJyZWQgdGV4dHVyZXNcbiAgICAgICk7XG4gICAgfVxuXG4gICAgY29uc3QgbWF0ZXJpYWxLZXkgPSBgJHt0ZXh0dXJlLndpZHRofV8ke3RleHR1cmUuaGVpZ2h0fV8ke3RleHR1cmVzU3ludGhlc2l6ZS5sZW5ndGh9YDtcbiAgICBsZXQgbWF0ZXJpYWxTeW50aGVzaXplVGV4dHVyZXMgPSB0aGlzLl9fbWFwU3ludGhlc2l6ZU1hdGVyaWFsLmdldChtYXRlcmlhbEtleSk7XG4gICAgaWYgKG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzID09IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzID0gY3JlYXRlU3ludGhlc2l6ZUhEUk1hdGVyaWFsKFxuICAgICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgICB7XG4gICAgICAgICAgbWF4SW5zdGFuY2VzTnVtYmVyOiAxLFxuICAgICAgICB9LFxuICAgICAgICB0ZXh0dXJlc1N5bnRoZXNpemVcbiAgICAgICk7XG4gICAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZU1hdGVyaWFsLnNldChtYXRlcmlhbEtleSwgbWF0ZXJpYWxTeW50aGVzaXplVGV4dHVyZXMpO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBVcGRhdGUgdGV4dHVyZXMgaW4gY2FzZSB0aGUgaW5wdXQgcmVuZGVyIHRhcmdldHMgd2VyZSByZWNyZWF0ZWRcbiAgICAgIHRleHR1cmVzU3ludGhlc2l6ZS5mb3JFYWNoKCh0ZXgsIGlkeCkgPT4ge1xuICAgICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbFN5bnRoZXNpemVUZXh0dXJlcyEsIGBzeW50aGVzaXplJHtpZHh9VGV4dHVyZWAsIHRleCk7XG4gICAgICB9KTtcbiAgICB9XG4gICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWxTeW50aGVzaXplVGV4dHVyZXMsICdzeW50aGVzaXplQ29lZmZpY2llbnQnLCBzeW50aGVzaXplQ29lZmZpY2llbnQpO1xuICAgIGNvbnN0IHJlbmRlclBhc3NTeW50aGVzaXplR2xhcmUgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzXG4gICAgKTtcbiAgICByZW5kZXJQYXNzU3ludGhlc2l6ZUdsYXJlLnRyeVRvU2V0VW5pcXVlTmFtZSgncmVuZGVyUGFzc1N5bnRoZXNpemVHbGFyZScsIHRydWUpO1xuICAgIGNvbnN0IGtleSA9IGAke3RleHR1cmUud2lkdGh9XyR7dGV4dHVyZS5oZWlnaHR9YDtcbiAgICBsZXQgZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzID0gdGhpcy5fX21hcFN5bnRoZXNpemVGcmFtZWJ1ZmZlci5nZXQoa2V5KTtcbiAgICBpZiAoZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzID09IG51bGwpIHtcbiAgICAgIGZyYW1lYnVmZmVyU3ludGhlc2l6ZUltYWdlcyA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogdGV4dHVyZS53aWR0aCxcbiAgICAgICAgaGVpZ2h0OiB0ZXh0dXJlLmhlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFtUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGXSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLnNldChrZXksIGZyYW1lYnVmZmVyU3ludGhlc2l6ZUltYWdlcyk7XG4gICAgfVxuICAgIHJlbmRlclBhc3NTeW50aGVzaXplR2xhcmUuc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzKTtcblxuICAgIHJldHVybiByZW5kZXJQYXNzU3ludGhlc2l6ZUdsYXJlO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCAzRCBBUEkgcmVzb3VyY2VzIHVzZWQgYnkgdGhpcyBCbG9vbSBpbnN0YW5jZS5cbiAgICpcbiAgICogVGhpcyBtZXRob2QgY2xlYW5zIHVwIGFsbCBjYWNoZWQgZnJhbWVidWZmZXJzIGFuZCB0aGVpciBhc3NvY2lhdGVkIEdQVSByZXNvdXJjZXMuXG4gICAqIEl0IHNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgQmxvb20gaW5zdGFuY2UgaXMgbm8gbG9uZ2VyIG5lZWRlZCB0byBwcmV2ZW50XG4gICAqIG1lbW9yeSBsZWFrcyBhbmQgcHJvcGVybHkgcmVsZWFzZSBncmFwaGljcyByZXNvdXJjZXMuXG4gICAqXG4gICAqIEBwdWJsaWNcbiAgICovXG4gIHB1YmxpYyBkZXN0cm95M0RBUElSZXNvdXJjZXMoKSB7XG4gICAgdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5mb3JFYWNoKGZyYW1lYnVmZmVyID0+IHtcbiAgICAgIGZyYW1lYnVmZmVyLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgIH0pO1xuICAgIHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXIuZm9yRWFjaChmcmFtZWJ1ZmZlciA9PiB7XG4gICAgICBmcmFtZWJ1ZmZlci5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICB9KTtcbiAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLmZvckVhY2goZnJhbWVidWZmZXIgPT4ge1xuICAgICAgZnJhbWVidWZmZXIuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgfSk7XG4gICAgdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5jbGVhcigpO1xuICAgIHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXIuY2xlYXIoKTtcbiAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLmNsZWFyKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLHNCQUFzQjtBQUMvQixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsa0JBQWtCO0FBTTNCLFNBQVMseUNBQXlDO0FBQ2xELFNBQVMsa0NBQWtDO0FBQzNDLFNBQVMsbUNBQW1DO0FBQzVDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsd0JBQXdCO0FBRTFCLElBQU0sUUFBTixNQUFZO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBY2pCLFlBQVksUUFBZ0I7QUFaNUIsU0FBUUEsS0FBMEQsb0JBQUksSUFBSTtBQUMxRSxTQUFRQyxLQUFtRCxvQkFBSSxJQUFJO0FBQ25FLFNBQVFDLEtBQWlELG9CQUFJLElBQUk7QUFDakUsU0FBUUMsS0FBb0Qsb0JBQUksSUFBSTtBQUNwRSxTQUFRQyxLQUFnRSxvQkFBSSxJQUFJO0FBQ2hGLFNBQVFDLEtBQXVELG9CQUFJLElBQUk7QUFRckUsU0FBS0MsSUFBVztBQUFBLEVBQ2xCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFtQk8sc0JBQXNCO0FBQUEsSUFDM0I7QUFBQSxJQUNBLFlBQVk7QUFBQSxNQUNWLHFCQUFxQjtBQUFBLE1BQ3JCLGlDQUFpQztBQUFBLE1BQ2pDLHFCQUFxQjtBQUFBLE1BQ3JCLG1CQUFtQjtBQUFBLE1BQ25CLHdCQUF3QjtBQUFBLFFBQ3RCO0FBQUEsUUFDQSxJQUFNO0FBQUEsUUFDTixJQUFNO0FBQUEsUUFDTixJQUFNO0FBQUEsUUFDTixJQUFNO0FBQUEsUUFDTixJQUFNO0FBQUEsTUFDUjtBQUFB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QyxDQUFDO0FBQ0QsU0FBS0MsR0FBMkIsUUFBUSxpQkFBZTtBQUNyRCxrQkFBWSxzQkFBc0I7QUFBQSxJQUNwQyxDQUFDO0FBQ0QsU0FBS0YsR0FBd0IsTUFBTTtBQUNuQyxTQUFLQyxHQUFvQyxNQUFNO0FBQy9DLFNBQUtDLEdBQTJCLE1BQU07QUFBQSxFQUN4QztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX21hcERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbCIsICJfX21hcEdhdXNzaWFuQmx1ck1hdGVyaWFsIiwgIl9fbWFwU3ludGhlc2l6ZU1hdGVyaWFsIiwgIl9fbWFwUmVkdWNlZEZyYW1lYnVmZmVyIiwgIl9fbWFwRGV0ZWN0SGlnaEx1bWluYW5jZUZyYW1lYnVmZmVyIiwgIl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyIiwgIl9fZW5naW5lIiwgIl9fY3JlYXRlUmVuZGVyUGFzc0RldGVjdEhpZ2hMdW1pbmFuY2UiLCAiX19jcmVhdGVSZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZSIsICJfX2NyZWF0ZVJlbmRlclBhc3NTeW50aGVzaXplSW1hZ2UiLCAiX19jcmVhdGVSZW5kZXJQYXNzR2F1c3NpYW5CbHVyIl0KfQo=
