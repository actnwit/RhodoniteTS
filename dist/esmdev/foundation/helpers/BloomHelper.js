// src/foundation/helpers/BloomHelper.ts
import { TextureFormat } from "../definitions/TextureFormat.js";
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
    this.Eo = /* @__PURE__ */ new Map();
    this.Fo = /* @__PURE__ */ new Map();
    this.Go = /* @__PURE__ */ new Map();
    this.Ao = /* @__PURE__ */ new Map();
    this.Bo = /* @__PURE__ */ new Map();
    this.Co = /* @__PURE__ */ new Map();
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
    const renderPassDetectHighLuminance = this.Ho(
      textureToBloom,
      luminanceCriterion
    );
    const renderPassesBlurredHighLuminance = this.Io(
      renderPassDetectHighLuminance,
      gaussianBlurLevelHighLuminance,
      gaussianKernelSize,
      gaussianVariance,
      textureToBloom.width,
      textureToBloom.height
    );
    const renderPassSynthesizeImage = this.Jo(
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
  Ho(texture, luminanceCriterion) {
    const materialKey = `${texture.width}_${texture.height}`;
    let materialDetectHighLuminance = this.Eo.get(materialKey);
    if (materialDetectHighLuminance == null) {
      materialDetectHighLuminance = createDetectHighLuminanceMaterial(
        this.c,
        { maxInstancesNumber: 1 },
        texture
      );
      this.Eo.set(materialKey, materialDetectHighLuminance);
    } else {
      materialDetectHighLuminance.setTextureParameter("baseColorTexture", texture);
    }
    materialDetectHighLuminance.setParameter("luminanceCriterion", luminanceCriterion);
    const renderPassDetectHighLuminance = RenderPassHelper.createScreenDrawRenderPass(
      this.c,
      materialDetectHighLuminance
    );
    renderPassDetectHighLuminance.tryToSetUniqueName("renderPassDetectHighLuminance", true);
    const key = `${texture.width}_${texture.height}`;
    let framebufferDetectHighLuminance = this.Bo.get(key);
    if (framebufferDetectHighLuminance == null) {
      framebufferDetectHighLuminance = RenderableHelper.createFrameBuffer(this.c, {
        width: texture.width,
        height: texture.height,
        textureNum: 1,
        textureFormats: [TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      this.Bo.set(key, framebufferDetectHighLuminance);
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
  Io(renderPassHighLuminance, gaussianBlurLevelHighLuminance, gaussianKernelSize, gaussianVariance, maxResolutionWidth, maxResolutionHeight) {
    const renderPasses = [];
    for (let i = 0; i < gaussianBlurLevelHighLuminance; i++) {
      const resolutionWidthBlur = Math.max(maxResolutionWidth >> i + 1, 1);
      const resolutionHeightBlur = Math.max(maxResolutionHeight >> i + 1, 1);
      let renderPassBlurH;
      if (i === 0) {
        renderPassBlurH = this.Do(
          renderPassHighLuminance,
          gaussianKernelSize,
          gaussianVariance,
          true,
          resolutionWidthBlur,
          resolutionHeightBlur
        );
      } else {
        renderPassBlurH = this.Do(
          renderPasses[renderPasses.length - 1],
          gaussianKernelSize,
          gaussianVariance,
          true,
          resolutionWidthBlur,
          resolutionHeightBlur
        );
      }
      renderPassBlurH.tryToSetUniqueName(`renderPassBlurH_${i}`, true);
      const renderPassBlurHV = this.Do(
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
  Do(renderPassBlurTarget, gaussianKernelSize, gaussianVariance, isHorizontal, resolutionWidthBlur, resolutionHeightBlur) {
    const materialKey = `${resolutionWidthBlur}_${resolutionHeightBlur}_${isHorizontal}`;
    let material = this.Fo.get(materialKey);
    if (material == null) {
      material = createGaussianBlurMaterial(this.c);
      this.Fo.set(materialKey, material);
    }
    const gaussianDistributionRatio = MathUtil.computeGaussianDistributionRatioWhoseSumIsOne({
      kernelSize: gaussianKernelSize,
      variance: gaussianVariance
    });
    material.setParameter("gaussianKernelSize", gaussianKernelSize);
    material.setParameter("gaussianRatio", new VectorN(new Float32Array(gaussianDistributionRatio)));
    material.setParameter("framebufferSize", Vector2.fromCopy2(resolutionWidthBlur, resolutionHeightBlur));
    if (isHorizontal === false) {
      material.setParameter("isHorizontal", false);
    }
    const framebufferTarget = renderPassBlurTarget.getFramebuffer();
    const TextureTarget = framebufferTarget.colorAttachments[0];
    const renderPass = RenderPassHelper.createScreenDrawRenderPassWithBaseColorTexture(
      this.c,
      material,
      TextureTarget
    );
    const key = `${resolutionWidthBlur}_${resolutionHeightBlur}_${isHorizontal}`;
    let framebuffer = this.Ao.get(key);
    if (framebuffer == null) {
      framebuffer = RenderableHelper.createFrameBuffer(this.c, {
        width: resolutionWidthBlur,
        height: resolutionHeightBlur,
        textureNum: 1,
        textureFormats: [TextureFormat.RGBA8],
        createDepthBuffer: false
      });
      this.Ao.set(key, framebuffer);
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
  Jo(texture, renderPassesBlurredHighLuminance, synthesizeCoefficient) {
    const texturesSynthesize = [texture];
    for (let i = 1; i < renderPassesBlurredHighLuminance.length; i += 2) {
      texturesSynthesize.push(
        renderPassesBlurredHighLuminance[i].getFramebuffer().colorAttachments[0]
        // blurred textures
      );
    }
    const materialKey = `${texture.width}_${texture.height}_${texturesSynthesize.length}`;
    let materialSynthesizeTextures = this.Go.get(materialKey);
    if (materialSynthesizeTextures == null) {
      materialSynthesizeTextures = createSynthesizeHDRMaterial(
        this.c,
        {
          maxInstancesNumber: 1
        },
        texturesSynthesize
      );
      this.Go.set(materialKey, materialSynthesizeTextures);
    } else {
      texturesSynthesize.forEach((tex, idx) => {
        materialSynthesizeTextures.setTextureParameter(`synthesize${idx}Texture`, tex);
      });
    }
    materialSynthesizeTextures.setParameter("synthesizeCoefficient", synthesizeCoefficient);
    const renderPassSynthesizeGlare = RenderPassHelper.createScreenDrawRenderPass(
      this.c,
      materialSynthesizeTextures
    );
    renderPassSynthesizeGlare.tryToSetUniqueName("renderPassSynthesizeGlare", true);
    const key = `${texture.width}_${texture.height}`;
    let framebufferSynthesizeImages = this.Co.get(key);
    if (framebufferSynthesizeImages == null) {
      framebufferSynthesizeImages = RenderableHelper.createFrameBuffer(this.c, {
        width: texture.width,
        height: texture.height,
        textureNum: 1,
        textureFormats: [TextureFormat.R11F_G11F_B10F],
        createDepthBuffer: false
      });
      this.Co.set(key, framebufferSynthesizeImages);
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
    this.Ao.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.Bo.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.Co.forEach((framebuffer) => {
      framebuffer.destroy3DAPIResources();
    });
    this.Ao.clear();
    this.Bo.clear();
    this.Co.clear();
  }
};
export {
  Bloom
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaGVscGVycy9CbG9vbUhlbHBlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgVGV4dHVyZUZvcm1hdCB9IGZyb20gJy4uL2RlZmluaXRpb25zL1RleHR1cmVGb3JtYXQnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IE1hdGhVdGlsIH0gZnJvbSAnLi4vbWF0aC9NYXRoVXRpbCc7XG5pbXBvcnQgeyBWZWN0b3IyIH0gZnJvbSAnLi4vbWF0aC9WZWN0b3IyJztcbmltcG9ydCB7IFZlY3Rvck4gfSBmcm9tICcuLi9tYXRoL1ZlY3Rvck4nO1xuaW1wb3J0IHsgRXhwcmVzc2lvbiB9IGZyb20gJy4uL3JlbmRlcmVyL0V4cHJlc3Npb24nO1xuaW1wb3J0IHR5cGUgeyBGcmFtZUJ1ZmZlciB9IGZyb20gJy4uL3JlbmRlcmVyL0ZyYW1lQnVmZmVyJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyUGFzcyB9IGZyb20gJy4uL3JlbmRlcmVyL1JlbmRlclBhc3MnO1xuaW1wb3J0IHR5cGUgeyBFbmdpbmUgfSBmcm9tICcuLi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQWJzdHJhY3RUZXh0dXJlIH0gZnJvbSAnLi4vdGV4dHVyZXMvQWJzdHJhY3RUZXh0dXJlJztcbmltcG9ydCB0eXBlIHsgUmVuZGVyVGFyZ2V0VGV4dHVyZSB9IGZyb20gJy4uL3RleHR1cmVzL1JlbmRlclRhcmdldFRleHR1cmUnO1xuaW1wb3J0IHsgY3JlYXRlRGV0ZWN0SGlnaEx1bWluYW5jZU1hdGVyaWFsIH0gZnJvbSAnLi9tYXRlcmlhbHMvY3JlYXRlRGV0ZWN0SGlnaEx1bWluYW5jZU1hdGVyaWFsJztcbmltcG9ydCB7IGNyZWF0ZUdhdXNzaWFuQmx1ck1hdGVyaWFsIH0gZnJvbSAnLi9tYXRlcmlhbHMvY3JlYXRlR2F1c3NpYW5CbHVyTWF0ZXJpYWwnO1xuaW1wb3J0IHsgY3JlYXRlU3ludGhlc2l6ZUhEUk1hdGVyaWFsIH0gZnJvbSAnLi9tYXRlcmlhbHMvY3JlYXRlU3ludGhlc2l6ZUhEUk1hdGVyaWFsJztcbmltcG9ydCB7IFJlbmRlcmFibGVIZWxwZXIgfSBmcm9tICcuL1JlbmRlcmFibGVIZWxwZXInO1xuaW1wb3J0IHsgUmVuZGVyUGFzc0hlbHBlciB9IGZyb20gJy4vUmVuZGVyUGFzc0hlbHBlcic7XG5cbmV4cG9ydCBjbGFzcyBCbG9vbSB7XG4gIHByaXZhdGUgX19lbmdpbmU6IEVuZ2luZTtcbiAgcHJpdmF0ZSBfX21hcERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbDogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWFwR2F1c3NpYW5CbHVyTWF0ZXJpYWw6IE1hcDxzdHJpbmcsIE1hdGVyaWFsPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX21hcFN5bnRoZXNpemVNYXRlcmlhbDogTWFwPHN0cmluZywgTWF0ZXJpYWw+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIF9fbWFwUmVkdWNlZEZyYW1lYnVmZmVyOiBNYXA8c3RyaW5nLCBGcmFtZUJ1ZmZlcj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXI6IE1hcDxzdHJpbmcsIEZyYW1lQnVmZmVyPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBfX21hcFN5bnRoZXNpemVGcmFtZWJ1ZmZlcjogTWFwPHN0cmluZywgRnJhbWVCdWZmZXI+ID0gbmV3IE1hcCgpO1xuXG4gIC8qKlxuICAgKiBDb25zdHJ1Y3RvciBmb3IgdGhlIEJsb29tIGhlbHBlci5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2UgdG8gdXNlIGZvciBjcmVhdGluZyB0aGUgYmxvb20gZWZmZWN0XG4gICAqL1xuICBjb25zdHJ1Y3RvcihlbmdpbmU6IEVuZ2luZSkge1xuICAgIHRoaXMuX19lbmdpbmUgPSBlbmdpbmU7XG4gIH1cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBjb21wbGV0ZSBibG9vbSBlZmZlY3QgZXhwcmVzc2lvbiB3aXRoIGFsbCByZXF1aXJlZCByZW5kZXIgcGFzc2VzLlxuICAgKlxuICAgKiBUaGUgYmxvb20gZWZmZWN0IGNvbnNpc3RzIG9mIHRocmVlIG1haW4gc3RhZ2VzOlxuICAgKiAxLiBEZXRlY3QgaGlnaCBsdW1pbmFuY2UgYXJlYXMgaW4gdGhlIGlucHV0IHRleHR1cmVcbiAgICogMi4gQXBwbHkgbXVsdGlwbGUgbGV2ZWxzIG9mIEdhdXNzaWFuIGJsdXIgdG8gY3JlYXRlIGEgZ2xvdyBlZmZlY3RcbiAgICogMy4gU3ludGhlc2l6ZSB0aGUgb3JpZ2luYWwgdGV4dHVyZSB3aXRoIHRoZSBibHVycmVkIGhpZ2ggbHVtaW5hbmNlIGFyZWFzXG4gICAqXG4gICAqIEBwYXJhbSBwYXJhbXMgLSBDb25maWd1cmF0aW9uIG9iamVjdCBmb3IgdGhlIGJsb29tIGVmZmVjdFxuICAgKiBAcGFyYW0gcGFyYW1zLnRleHR1cmVUb0Jsb29tIC0gVGhlIHNvdXJjZSB0ZXh0dXJlIHRvIGFwcGx5IGJsb29tIGVmZmVjdCB0b1xuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMgLSBCbG9vbSBlZmZlY3QgcGFyYW1ldGVyc1xuICAgKiBAcGFyYW0gcGFyYW1zLnBhcmFtZXRlcnMubHVtaW5hbmNlQ3JpdGVyaW9uIC0gVGhyZXNob2xkIGZvciBkZXRlY3RpbmcgaGlnaCBsdW1pbmFuY2UgYXJlYXMgKGRlZmF1bHQ6IDEuMClcbiAgICogQHBhcmFtIHBhcmFtcy5wYXJhbWV0ZXJzLmdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSAtIE51bWJlciBvZiBibHVyIGxldmVscyB0byBhcHBseSAoZGVmYXVsdDogNClcbiAgICogQHBhcmFtIHBhcmFtcy5wYXJhbWV0ZXJzLmdhdXNzaWFuS2VybmVsU2l6ZSAtIFNpemUgb2YgdGhlIEdhdXNzaWFuIGJsdXIga2VybmVsIChkZWZhdWx0OiAxMClcbiAgICogQHBhcmFtIHBhcmFtcy5wYXJhbWV0ZXJzLmdhdXNzaWFuVmFyaWFuY2UgLSBWYXJpYW5jZSBvZiB0aGUgR2F1c3NpYW4gZGlzdHJpYnV0aW9uIChkZWZhdWx0OiAxMClcbiAgICogQHBhcmFtIHBhcmFtcy5wYXJhbWV0ZXJzLnN5bnRoZXNpemVDb2VmZmljaWVudCAtIEJsZW5kIGNvZWZmaWNpZW50cyBmb3IgY29tYmluaW5nIGJsdXIgbGV2ZWxzIChkZWZhdWx0OiBjb21wdXRlZCBhcnJheSlcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgdGhlIGJsb29tIGV4cHJlc3Npb24gYW5kIHRoZSBmaW5hbCByZW5kZXIgdGFyZ2V0IHRleHR1cmVcbiAgICovXG4gIHB1YmxpYyBjcmVhdGVCbG9vbUV4cHJlc3Npb24oe1xuICAgIHRleHR1cmVUb0Jsb29tLFxuICAgIHBhcmFtZXRlcnM6IHtcbiAgICAgIGx1bWluYW5jZUNyaXRlcmlvbiA9IDEuMCxcbiAgICAgIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSA9IDQsXG4gICAgICBnYXVzc2lhbktlcm5lbFNpemUgPSAxMCxcbiAgICAgIGdhdXNzaWFuVmFyaWFuY2UgPSAxMCxcbiAgICAgIHN5bnRoZXNpemVDb2VmZmljaWVudCA9IFtcbiAgICAgICAgMS4wLFxuICAgICAgICAxLjAgLyBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2UsXG4gICAgICAgIDEuMCAvIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSxcbiAgICAgICAgMS4wIC8gZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlLFxuICAgICAgICAxLjAgLyBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2UsXG4gICAgICAgIDEuMCAvIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSxcbiAgICAgIF0sXG4gICAgICAvLyBzeW50aGVzaXplQ29lZmZpY2llbnQgPSBbMS4wIC8gMiwgMS4wIC8gNCwgMS4wIC8gOCwgMS4wIC8gMTYsIDEuMCAvIDMyLCAxLjAgLyA2NF0sXG4gICAgfSxcbiAgfToge1xuICAgIHRleHR1cmVUb0Jsb29tOiBBYnN0cmFjdFRleHR1cmU7XG4gICAgcGFyYW1ldGVyczoge1xuICAgICAgbHVtaW5hbmNlQ3JpdGVyaW9uPzogbnVtYmVyO1xuICAgICAgZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlPzogbnVtYmVyO1xuICAgICAgZ2F1c3NpYW5LZXJuZWxTaXplPzogbnVtYmVyO1xuICAgICAgZ2F1c3NpYW5WYXJpYW5jZT86IG51bWJlcjtcbiAgICAgIHN5bnRoZXNpemVDb2VmZmljaWVudD86IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXTtcbiAgICB9O1xuICB9KToge1xuICAgIGJsb29tRXhwcmVzc2lvbjogRXhwcmVzc2lvbjtcbiAgICBibG9vbWVkUmVuZGVyVGFyZ2V0OiBSZW5kZXJUYXJnZXRUZXh0dXJlO1xuICB9IHtcbiAgICAvLyBTZXR1cCBEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWxcbiAgICBjb25zdCByZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZSA9IHRoaXMuX19jcmVhdGVSZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZShcbiAgICAgIHRleHR1cmVUb0Jsb29tLFxuICAgICAgbHVtaW5hbmNlQ3JpdGVyaW9uXG4gICAgKTtcblxuICAgIC8vIFNldHVwIFJlbmRlclBhc3NlcyBmb3IgR2F1c3NpYW5CbHVyXG4gICAgY29uc3QgcmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UgPSB0aGlzLl9fY3JlYXRlUmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UoXG4gICAgICByZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZSxcbiAgICAgIGdhdXNzaWFuQmx1ckxldmVsSGlnaEx1bWluYW5jZSxcbiAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZSxcbiAgICAgIGdhdXNzaWFuVmFyaWFuY2UsXG4gICAgICB0ZXh0dXJlVG9CbG9vbS53aWR0aCxcbiAgICAgIHRleHR1cmVUb0Jsb29tLmhlaWdodFxuICAgICk7XG5cbiAgICAvLyBTZXR1cCBTeW50aGVzaXplTWF0ZXJpYWxcbiAgICBjb25zdCByZW5kZXJQYXNzU3ludGhlc2l6ZUltYWdlID0gdGhpcy5fX2NyZWF0ZVJlbmRlclBhc3NTeW50aGVzaXplSW1hZ2UoXG4gICAgICB0ZXh0dXJlVG9CbG9vbSxcbiAgICAgIHJlbmRlclBhc3Nlc0JsdXJyZWRIaWdoTHVtaW5hbmNlLFxuICAgICAgc3ludGhlc2l6ZUNvZWZmaWNpZW50XG4gICAgKTtcblxuICAgIC8vIFNldHVwIEV4cHJlc3Npb25cbiAgICBjb25zdCByZW5kZXJQYXNzZXMgPSBbXG4gICAgICByZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZSxcbiAgICAgIC4uLnJlbmRlclBhc3Nlc0JsdXJyZWRIaWdoTHVtaW5hbmNlLFxuICAgICAgcmVuZGVyUGFzc1N5bnRoZXNpemVJbWFnZSxcbiAgICBdO1xuICAgIGZvciAoY29uc3QgcmVuZGVyUGFzcyBvZiByZW5kZXJQYXNzZXMpIHtcbiAgICAgIC8vIEJsb29tIGlzIGEgc2NyZWVuLXNwYWNlIGVmZmVjdCBvdmVyIHRoZSB3aG9sZSBzY2VuZSB0ZXh0dXJlICh3aGljaCBpcyBzaWRlIGJ5IHNpZGUgaW5cbiAgICAgIC8vIHN0ZXJlbyBWUiksIG5vdCBhIHBlci1leWUgc2NlbmUgcGFzcywgc28gdGhlIFZSIHJlbmRlcmVyIG11c3QgZHJhdyBpdCBvbmNlLiBEcmF3aW5nIGl0XG4gICAgICAvLyBwZXIgZXllIHdyb3RlIGhhbGYtd2lkdGggY29waWVzIGludG8gdGhlIGZ1bGwtc2l6ZSBibG9vbSB0YXJnZXRzIGFuZCB0cmlwbGVkIHRoZSBpbWFnZS5cbiAgICAgIHJlbmRlclBhc3MuaXNWclJlbmRlcmluZyA9IGZhbHNlO1xuICAgIH1cbiAgICBjb25zdCBleHByZXNzaW9uID0gbmV3IEV4cHJlc3Npb24oKTtcbiAgICBleHByZXNzaW9uLmFkZFJlbmRlclBhc3NlcyhyZW5kZXJQYXNzZXMpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIGJsb29tRXhwcmVzc2lvbjogZXhwcmVzc2lvbixcbiAgICAgIGJsb29tZWRSZW5kZXJUYXJnZXQ6IHJlbmRlclBhc3NTeW50aGVzaXplSW1hZ2UuZ2V0RnJhbWVidWZmZXIoKSEuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlLFxuICAgIH07XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciBwYXNzIHRoYXQgZGV0ZWN0cyBoaWdoIGx1bWluYW5jZSBhcmVhcyBpbiB0aGUgaW5wdXQgdGV4dHVyZS5cbiAgICpcbiAgICogVGhpcyBpcyB0aGUgZmlyc3Qgc3RhZ2Ugb2YgdGhlIGJsb29tIGVmZmVjdCB3aGVyZSBwaXhlbHMgd2l0aCBsdW1pbmFuY2UgYWJvdmVcbiAgICogdGhlIHNwZWNpZmllZCBjcml0ZXJpb24gYXJlIGV4dHJhY3RlZCBmb3IgZnVydGhlciBwcm9jZXNzaW5nLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZSAtIFRoZSBpbnB1dCB0ZXh0dXJlIHRvIGFuYWx5emUgZm9yIGhpZ2ggbHVtaW5hbmNlIGFyZWFzXG4gICAqIEBwYXJhbSBsdW1pbmFuY2VDcml0ZXJpb24gLSBUaGUgdGhyZXNob2xkIHZhbHVlIGZvciBkZXRlY3RpbmcgaGlnaCBsdW1pbmFuY2UgcGl4ZWxzXG4gICAqIEByZXR1cm5zIEEgcmVuZGVyIHBhc3MgY29uZmlndXJlZCB0byBkZXRlY3QgaGlnaCBsdW1pbmFuY2UgYXJlYXNcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVSZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZSh0ZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsIGx1bWluYW5jZUNyaXRlcmlvbjogbnVtYmVyKSB7XG4gICAgY29uc3QgbWF0ZXJpYWxLZXkgPSBgJHt0ZXh0dXJlLndpZHRofV8ke3RleHR1cmUuaGVpZ2h0fWA7XG4gICAgbGV0IG1hdGVyaWFsRGV0ZWN0SGlnaEx1bWluYW5jZSA9IHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWwuZ2V0KG1hdGVyaWFsS2V5KTtcbiAgICBpZiAobWF0ZXJpYWxEZXRlY3RIaWdoTHVtaW5hbmNlID09IG51bGwpIHtcbiAgICAgIG1hdGVyaWFsRGV0ZWN0SGlnaEx1bWluYW5jZSA9IGNyZWF0ZURldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbChcbiAgICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgICAgeyBtYXhJbnN0YW5jZXNOdW1iZXI6IDEgfSxcbiAgICAgICAgdGV4dHVyZVxuICAgICAgKTtcbiAgICAgIHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWwuc2V0KG1hdGVyaWFsS2V5LCBtYXRlcmlhbERldGVjdEhpZ2hMdW1pbmFuY2UpO1xuICAgIH0gZWxzZSB7XG4gICAgICBtYXRlcmlhbERldGVjdEhpZ2hMdW1pbmFuY2Uuc2V0VGV4dHVyZVBhcmFtZXRlcignYmFzZUNvbG9yVGV4dHVyZScsIHRleHR1cmUpO1xuICAgIH1cbiAgICBtYXRlcmlhbERldGVjdEhpZ2hMdW1pbmFuY2Uuc2V0UGFyYW1ldGVyKCdsdW1pbmFuY2VDcml0ZXJpb24nLCBsdW1pbmFuY2VDcml0ZXJpb24pO1xuICAgIC8vIG1hdGVyaWFsRGV0ZWN0SGlnaEx1bWluYW5jZS5zZXRQYXJhbWV0ZXIoXG4gICAgLy8gICBEZXRlY3RIaWdoTHVtaW5hbmNlTWF0ZXJpYWxDb250ZW50Lkx1bWluYW5jZVJlZHVjZSxcbiAgICAvLyAgIGx1bWluYW5jZVJlZHVjZVxuICAgIC8vICk7XG5cbiAgICBjb25zdCByZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZSA9IFJlbmRlclBhc3NIZWxwZXIuY3JlYXRlU2NyZWVuRHJhd1JlbmRlclBhc3MoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWxEZXRlY3RIaWdoTHVtaW5hbmNlXG4gICAgKTtcbiAgICByZW5kZXJQYXNzRGV0ZWN0SGlnaEx1bWluYW5jZS50cnlUb1NldFVuaXF1ZU5hbWUoJ3JlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlJywgdHJ1ZSk7XG5cbiAgICBjb25zdCBrZXkgPSBgJHt0ZXh0dXJlLndpZHRofV8ke3RleHR1cmUuaGVpZ2h0fWA7XG4gICAgbGV0IGZyYW1lYnVmZmVyRGV0ZWN0SGlnaEx1bWluYW5jZSA9IHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXIuZ2V0KGtleSk7XG4gICAgaWYgKGZyYW1lYnVmZmVyRGV0ZWN0SGlnaEx1bWluYW5jZSA9PSBudWxsKSB7XG4gICAgICBmcmFtZWJ1ZmZlckRldGVjdEhpZ2hMdW1pbmFuY2UgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IHRleHR1cmUud2lkdGgsXG4gICAgICAgIGhlaWdodDogdGV4dHVyZS5oZWlnaHQsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5fX21hcERldGVjdEhpZ2hMdW1pbmFuY2VGcmFtZWJ1ZmZlci5zZXQoa2V5LCBmcmFtZWJ1ZmZlckRldGVjdEhpZ2hMdW1pbmFuY2UpO1xuICAgIH1cblxuICAgIHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlLnNldEZyYW1lYnVmZmVyKGZyYW1lYnVmZmVyRGV0ZWN0SGlnaEx1bWluYW5jZSk7XG4gICAgcmV0dXJuIHJlbmRlclBhc3NEZXRlY3RIaWdoTHVtaW5hbmNlO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgbXVsdGlwbGUgcmVuZGVyIHBhc3NlcyBmb3IgYXBwbHlpbmcgR2F1c3NpYW4gYmx1ciB0byBoaWdoIGx1bWluYW5jZSBhcmVhcy5cbiAgICpcbiAgICogVGhpcyBtZXRob2QgZ2VuZXJhdGVzIGEgc2VyaWVzIG9mIGJsdXIgcGFzc2VzIHdpdGggcHJvZ3Jlc3NpdmVseSByZWR1Y2VkIHJlc29sdXRpb25cbiAgICogdG8gY3JlYXRlIGEgbXVsdGktbGV2ZWwgYmxvb20gZWZmZWN0LiBFYWNoIGxldmVsIGFwcGxpZXMgaG9yaXpvbnRhbCBhbmQgdmVydGljYWxcbiAgICogYmx1ciBwYXNzZXMgdG8gYWNoaWV2ZSBhIDJEIEdhdXNzaWFuIGJsdXIuXG4gICAqXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzSGlnaEx1bWluYW5jZSAtIFRoZSByZW5kZXIgcGFzcyBjb250YWluaW5nIGhpZ2ggbHVtaW5hbmNlIGRldGVjdGlvbiByZXN1bHRzXG4gICAqIEBwYXJhbSBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2UgLSBOdW1iZXIgb2YgYmx1ciBsZXZlbHMgdG8gZ2VuZXJhdGVcbiAgICogQHBhcmFtIGdhdXNzaWFuS2VybmVsU2l6ZSAtIFNpemUgb2YgdGhlIEdhdXNzaWFuIGJsdXIga2VybmVsXG4gICAqIEBwYXJhbSBnYXVzc2lhblZhcmlhbmNlIC0gVmFyaWFuY2UgcGFyYW1ldGVyIGZvciB0aGUgR2F1c3NpYW4gZGlzdHJpYnV0aW9uXG4gICAqIEBwYXJhbSBtYXhSZXNvbHV0aW9uV2lkdGggLSBNYXhpbXVtIHdpZHRoIGZvciBibHVyIGNhbGN1bGF0aW9uc1xuICAgKiBAcGFyYW0gbWF4UmVzb2x1dGlvbkhlaWdodCAtIE1heGltdW0gaGVpZ2h0IGZvciBibHVyIGNhbGN1bGF0aW9uc1xuICAgKiBAcmV0dXJucyBBcnJheSBvZiByZW5kZXIgcGFzc2VzIGZvciBtdWx0aS1sZXZlbCBHYXVzc2lhbiBibHVyXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2UoXG4gICAgcmVuZGVyUGFzc0hpZ2hMdW1pbmFuY2U6IFJlbmRlclBhc3MsXG4gICAgZ2F1c3NpYW5CbHVyTGV2ZWxIaWdoTHVtaW5hbmNlOiBudW1iZXIsXG4gICAgZ2F1c3NpYW5LZXJuZWxTaXplOiBudW1iZXIsXG4gICAgZ2F1c3NpYW5WYXJpYW5jZTogbnVtYmVyLFxuICAgIG1heFJlc29sdXRpb25XaWR0aDogbnVtYmVyLFxuICAgIG1heFJlc29sdXRpb25IZWlnaHQ6IG51bWJlclxuICApIHtcbiAgICBjb25zdCByZW5kZXJQYXNzZXM6IFJlbmRlclBhc3NbXSA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBnYXVzc2lhbkJsdXJMZXZlbEhpZ2hMdW1pbmFuY2U7IGkrKykge1xuICAgICAgY29uc3QgcmVzb2x1dGlvbldpZHRoQmx1ciA9IE1hdGgubWF4KG1heFJlc29sdXRpb25XaWR0aCA+PiAoaSArIDEpLCAxKTtcbiAgICAgIGNvbnN0IHJlc29sdXRpb25IZWlnaHRCbHVyID0gTWF0aC5tYXgobWF4UmVzb2x1dGlvbkhlaWdodCA+PiAoaSArIDEpLCAxKTtcblxuICAgICAgbGV0IHJlbmRlclBhc3NCbHVySDogUmVuZGVyUGFzcztcbiAgICAgIGlmIChpID09PSAwKSB7XG4gICAgICAgIHJlbmRlclBhc3NCbHVySCA9IHRoaXMuX19jcmVhdGVSZW5kZXJQYXNzR2F1c3NpYW5CbHVyKFxuICAgICAgICAgIHJlbmRlclBhc3NIaWdoTHVtaW5hbmNlLFxuICAgICAgICAgIGdhdXNzaWFuS2VybmVsU2l6ZSxcbiAgICAgICAgICBnYXVzc2lhblZhcmlhbmNlLFxuICAgICAgICAgIHRydWUsXG4gICAgICAgICAgcmVzb2x1dGlvbldpZHRoQmx1cixcbiAgICAgICAgICByZXNvbHV0aW9uSGVpZ2h0Qmx1clxuICAgICAgICApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgcmVuZGVyUGFzc0JsdXJIID0gdGhpcy5fX2NyZWF0ZVJlbmRlclBhc3NHYXVzc2lhbkJsdXIoXG4gICAgICAgICAgcmVuZGVyUGFzc2VzW3JlbmRlclBhc3Nlcy5sZW5ndGggLSAxXSxcbiAgICAgICAgICBnYXVzc2lhbktlcm5lbFNpemUsXG4gICAgICAgICAgZ2F1c3NpYW5WYXJpYW5jZSxcbiAgICAgICAgICB0cnVlLFxuICAgICAgICAgIHJlc29sdXRpb25XaWR0aEJsdXIsXG4gICAgICAgICAgcmVzb2x1dGlvbkhlaWdodEJsdXJcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIHJlbmRlclBhc3NCbHVySC50cnlUb1NldFVuaXF1ZU5hbWUoYHJlbmRlclBhc3NCbHVySF8ke2l9YCwgdHJ1ZSk7XG5cbiAgICAgIGNvbnN0IHJlbmRlclBhc3NCbHVySFYgPSB0aGlzLl9fY3JlYXRlUmVuZGVyUGFzc0dhdXNzaWFuQmx1cihcbiAgICAgICAgcmVuZGVyUGFzc0JsdXJILFxuICAgICAgICBnYXVzc2lhbktlcm5lbFNpemUsXG4gICAgICAgIGdhdXNzaWFuVmFyaWFuY2UsXG4gICAgICAgIGZhbHNlLFxuICAgICAgICByZXNvbHV0aW9uV2lkdGhCbHVyLFxuICAgICAgICByZXNvbHV0aW9uSGVpZ2h0Qmx1clxuICAgICAgKTtcbiAgICAgIHJlbmRlclBhc3NCbHVySFYudHJ5VG9TZXRVbmlxdWVOYW1lKGByZW5kZXJQYXNzQmx1ckhWXyR7aX1gLCB0cnVlKTtcblxuICAgICAgcmVuZGVyUGFzc2VzLnB1c2gocmVuZGVyUGFzc0JsdXJILCByZW5kZXJQYXNzQmx1ckhWKTtcbiAgICB9XG5cbiAgICByZXR1cm4gcmVuZGVyUGFzc2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBzaW5nbGUgR2F1c3NpYW4gYmx1ciByZW5kZXIgcGFzcy5cbiAgICpcbiAgICogVGhpcyBtZXRob2QgY3JlYXRlcyBlaXRoZXIgYSBob3Jpem9udGFsIG9yIHZlcnRpY2FsIGJsdXIgcGFzcyB1c2luZyBhIEdhdXNzaWFuXG4gICAqIGtlcm5lbC4gVHdvIHBhc3NlcyAoaG9yaXpvbnRhbCArIHZlcnRpY2FsKSBhcmUgdHlwaWNhbGx5IGNvbWJpbmVkIHRvIGFjaGlldmVcbiAgICogYSBmdWxsIDJEIEdhdXNzaWFuIGJsdXIgZWZmZWN0LlxuICAgKlxuICAgKiBAcGFyYW0gcmVuZGVyUGFzc0JsdXJUYXJnZXQgLSBUaGUgc291cmNlIHJlbmRlciBwYXNzIHRvIGJsdXJcbiAgICogQHBhcmFtIGdhdXNzaWFuS2VybmVsU2l6ZSAtIFNpemUgb2YgdGhlIEdhdXNzaWFuIGJsdXIga2VybmVsXG4gICAqIEBwYXJhbSBnYXVzc2lhblZhcmlhbmNlIC0gVmFyaWFuY2UgcGFyYW1ldGVyIGZvciB0aGUgR2F1c3NpYW4gZGlzdHJpYnV0aW9uXG4gICAqIEBwYXJhbSBpc0hvcml6b250YWwgLSBXaGV0aGVyIHRoaXMgaXMgYSBob3Jpem9udGFsICh0cnVlKSBvciB2ZXJ0aWNhbCAoZmFsc2UpIGJsdXIgcGFzc1xuICAgKiBAcGFyYW0gcmVzb2x1dGlvbldpZHRoQmx1ciAtIFdpZHRoIG9mIHRoZSBibHVyIHJlbmRlciB0YXJnZXRcbiAgICogQHBhcmFtIHJlc29sdXRpb25IZWlnaHRCbHVyIC0gSGVpZ2h0IG9mIHRoZSBibHVyIHJlbmRlciB0YXJnZXRcbiAgICogQHJldHVybnMgQSBjb25maWd1cmVkIEdhdXNzaWFuIGJsdXIgcmVuZGVyIHBhc3NcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19jcmVhdGVSZW5kZXJQYXNzR2F1c3NpYW5CbHVyKFxuICAgIHJlbmRlclBhc3NCbHVyVGFyZ2V0OiBSZW5kZXJQYXNzLFxuICAgIGdhdXNzaWFuS2VybmVsU2l6ZTogbnVtYmVyLFxuICAgIGdhdXNzaWFuVmFyaWFuY2U6IG51bWJlcixcbiAgICBpc0hvcml6b250YWw6IGJvb2xlYW4sXG4gICAgcmVzb2x1dGlvbldpZHRoQmx1cjogbnVtYmVyLFxuICAgIHJlc29sdXRpb25IZWlnaHRCbHVyOiBudW1iZXJcbiAgKSB7XG4gICAgY29uc3QgbWF0ZXJpYWxLZXkgPSBgJHtyZXNvbHV0aW9uV2lkdGhCbHVyfV8ke3Jlc29sdXRpb25IZWlnaHRCbHVyfV8ke2lzSG9yaXpvbnRhbH1gO1xuICAgIGxldCBtYXRlcmlhbCA9IHRoaXMuX19tYXBHYXVzc2lhbkJsdXJNYXRlcmlhbC5nZXQobWF0ZXJpYWxLZXkpO1xuICAgIGlmIChtYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICBtYXRlcmlhbCA9IGNyZWF0ZUdhdXNzaWFuQmx1ck1hdGVyaWFsKHRoaXMuX19lbmdpbmUpO1xuICAgICAgdGhpcy5fX21hcEdhdXNzaWFuQmx1ck1hdGVyaWFsLnNldChtYXRlcmlhbEtleSwgbWF0ZXJpYWwpO1xuICAgIH1cblxuICAgIGNvbnN0IGdhdXNzaWFuRGlzdHJpYnV0aW9uUmF0aW8gPSBNYXRoVXRpbC5jb21wdXRlR2F1c3NpYW5EaXN0cmlidXRpb25SYXRpb1dob3NlU3VtSXNPbmUoe1xuICAgICAga2VybmVsU2l6ZTogZ2F1c3NpYW5LZXJuZWxTaXplLFxuICAgICAgdmFyaWFuY2U6IGdhdXNzaWFuVmFyaWFuY2UsXG4gICAgfSk7XG4gICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdnYXVzc2lhbktlcm5lbFNpemUnLCBnYXVzc2lhbktlcm5lbFNpemUpO1xuICAgIG1hdGVyaWFsLnNldFBhcmFtZXRlcignZ2F1c3NpYW5SYXRpbycsIG5ldyBWZWN0b3JOKG5ldyBGbG9hdDMyQXJyYXkoZ2F1c3NpYW5EaXN0cmlidXRpb25SYXRpbykpKTtcbiAgICBtYXRlcmlhbC5zZXRQYXJhbWV0ZXIoJ2ZyYW1lYnVmZmVyU2l6ZScsIFZlY3RvcjIuZnJvbUNvcHkyKHJlc29sdXRpb25XaWR0aEJsdXIsIHJlc29sdXRpb25IZWlnaHRCbHVyKSk7XG5cbiAgICBpZiAoaXNIb3Jpem9udGFsID09PSBmYWxzZSkge1xuICAgICAgbWF0ZXJpYWwuc2V0UGFyYW1ldGVyKCdpc0hvcml6b250YWwnLCBmYWxzZSk7XG4gICAgfVxuXG4gICAgY29uc3QgZnJhbWVidWZmZXJUYXJnZXQgPSByZW5kZXJQYXNzQmx1clRhcmdldC5nZXRGcmFtZWJ1ZmZlcigpITtcbiAgICBjb25zdCBUZXh0dXJlVGFyZ2V0ID0gZnJhbWVidWZmZXJUYXJnZXQuY29sb3JBdHRhY2htZW50c1swXSBhcyBSZW5kZXJUYXJnZXRUZXh0dXJlO1xuICAgIGNvbnN0IHJlbmRlclBhc3MgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzV2l0aEJhc2VDb2xvclRleHR1cmUoXG4gICAgICB0aGlzLl9fZW5naW5lLFxuICAgICAgbWF0ZXJpYWwsXG4gICAgICBUZXh0dXJlVGFyZ2V0XG4gICAgKTtcblxuICAgIGNvbnN0IGtleSA9IGAke3Jlc29sdXRpb25XaWR0aEJsdXJ9XyR7cmVzb2x1dGlvbkhlaWdodEJsdXJ9XyR7aXNIb3Jpem9udGFsfWA7XG4gICAgbGV0IGZyYW1lYnVmZmVyID0gdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5nZXQoa2V5KTtcbiAgICBpZiAoZnJhbWVidWZmZXIgPT0gbnVsbCkge1xuICAgICAgZnJhbWVidWZmZXIgPSBSZW5kZXJhYmxlSGVscGVyLmNyZWF0ZUZyYW1lQnVmZmVyKHRoaXMuX19lbmdpbmUsIHtcbiAgICAgICAgd2lkdGg6IHJlc29sdXRpb25XaWR0aEJsdXIsXG4gICAgICAgIGhlaWdodDogcmVzb2x1dGlvbkhlaWdodEJsdXIsXG4gICAgICAgIHRleHR1cmVOdW06IDEsXG4gICAgICAgIHRleHR1cmVGb3JtYXRzOiBbVGV4dHVyZUZvcm1hdC5SR0JBOF0sXG4gICAgICAgIGNyZWF0ZURlcHRoQnVmZmVyOiBmYWxzZSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5zZXQoa2V5LCBmcmFtZWJ1ZmZlcik7XG4gICAgfVxuICAgIHJlbmRlclBhc3Muc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXIpO1xuXG4gICAgcmV0dXJuIHJlbmRlclBhc3M7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBhIHJlbmRlciBwYXNzIHRoYXQgc3ludGhlc2l6ZXMgdGhlIG9yaWdpbmFsIHRleHR1cmUgd2l0aCBibHVycmVkIGhpZ2ggbHVtaW5hbmNlIGFyZWFzLlxuICAgKlxuICAgKiBUaGlzIGlzIHRoZSBmaW5hbCBzdGFnZSBvZiB0aGUgYmxvb20gZWZmZWN0IHdoZXJlIHRoZSBvcmlnaW5hbCBpbWFnZSBpcyBjb21iaW5lZFxuICAgKiB3aXRoIG11bHRpcGxlIGxldmVscyBvZiBibHVycmVkIGhpZ2ggbHVtaW5hbmNlIGFyZWFzIHVzaW5nIHNwZWNpZmllZCBibGVuZCBjb2VmZmljaWVudHMuXG4gICAqIFRoZSByZXN1bHQgaXMgYSBibG9vbWVkIGltYWdlIHdpdGggSERSLWxpa2UgZ2xvdyBlZmZlY3RzLlxuICAgKlxuICAgKiBAcGFyYW0gdGV4dHVyZSAtIFRoZSBvcmlnaW5hbCBpbnB1dCB0ZXh0dXJlXG4gICAqIEBwYXJhbSByZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZSAtIEFycmF5IG9mIHJlbmRlciBwYXNzZXMgY29udGFpbmluZyBibHVycmVkIGx1bWluYW5jZSBkYXRhXG4gICAqIEBwYXJhbSBzeW50aGVzaXplQ29lZmZpY2llbnQgLSBCbGVuZCBjb2VmZmljaWVudHMgZm9yIGNvbWJpbmluZyBkaWZmZXJlbnQgYmx1ciBsZXZlbHNcbiAgICogQHJldHVybnMgQSByZW5kZXIgcGFzcyB0aGF0IHByb2R1Y2VzIHRoZSBmaW5hbCBibG9vbWVkIGltYWdlXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fY3JlYXRlUmVuZGVyUGFzc1N5bnRoZXNpemVJbWFnZShcbiAgICB0ZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsXG4gICAgcmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2U6IFJlbmRlclBhc3NbXSxcbiAgICBzeW50aGVzaXplQ29lZmZpY2llbnQ6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyLCBudW1iZXIsIG51bWJlciwgbnVtYmVyXVxuICApIHtcbiAgICBjb25zdCB0ZXh0dXJlc1N5bnRoZXNpemUgPSBbdGV4dHVyZV0gYXMgQWJzdHJhY3RUZXh0dXJlW107IC8vIG9yaWdpbmFsIHRleHR1cmVcbiAgICBmb3IgKGxldCBpID0gMTsgaSA8IHJlbmRlclBhc3Nlc0JsdXJyZWRIaWdoTHVtaW5hbmNlLmxlbmd0aDsgaSArPSAyKSB7XG4gICAgICB0ZXh0dXJlc1N5bnRoZXNpemUucHVzaChcbiAgICAgICAgcmVuZGVyUGFzc2VzQmx1cnJlZEhpZ2hMdW1pbmFuY2VbaV0uZ2V0RnJhbWVidWZmZXIoKSEuY29sb3JBdHRhY2htZW50c1swXSBhcyB1bmtub3duIGFzIEFic3RyYWN0VGV4dHVyZSAvLyBibHVycmVkIHRleHR1cmVzXG4gICAgICApO1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGVyaWFsS2V5ID0gYCR7dGV4dHVyZS53aWR0aH1fJHt0ZXh0dXJlLmhlaWdodH1fJHt0ZXh0dXJlc1N5bnRoZXNpemUubGVuZ3RofWA7XG4gICAgbGV0IG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzID0gdGhpcy5fX21hcFN5bnRoZXNpemVNYXRlcmlhbC5nZXQobWF0ZXJpYWxLZXkpO1xuICAgIGlmIChtYXRlcmlhbFN5bnRoZXNpemVUZXh0dXJlcyA9PSBudWxsKSB7XG4gICAgICBtYXRlcmlhbFN5bnRoZXNpemVUZXh0dXJlcyA9IGNyZWF0ZVN5bnRoZXNpemVIRFJNYXRlcmlhbChcbiAgICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgICAge1xuICAgICAgICAgIG1heEluc3RhbmNlc051bWJlcjogMSxcbiAgICAgICAgfSxcbiAgICAgICAgdGV4dHVyZXNTeW50aGVzaXplXG4gICAgICApO1xuICAgICAgdGhpcy5fX21hcFN5bnRoZXNpemVNYXRlcmlhbC5zZXQobWF0ZXJpYWxLZXksIG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gVXBkYXRlIHRleHR1cmVzIGluIGNhc2UgdGhlIGlucHV0IHJlbmRlciB0YXJnZXRzIHdlcmUgcmVjcmVhdGVkXG4gICAgICB0ZXh0dXJlc1N5bnRoZXNpemUuZm9yRWFjaCgodGV4LCBpZHgpID0+IHtcbiAgICAgICAgbWF0ZXJpYWxTeW50aGVzaXplVGV4dHVyZXMhLnNldFRleHR1cmVQYXJhbWV0ZXIoYHN5bnRoZXNpemUke2lkeH1UZXh0dXJlYCBhcyBhbnksIHRleCk7XG4gICAgICB9KTtcbiAgICB9XG4gICAgbWF0ZXJpYWxTeW50aGVzaXplVGV4dHVyZXMuc2V0UGFyYW1ldGVyKCdzeW50aGVzaXplQ29lZmZpY2llbnQnLCBzeW50aGVzaXplQ29lZmZpY2llbnQpO1xuICAgIGNvbnN0IHJlbmRlclBhc3NTeW50aGVzaXplR2xhcmUgPSBSZW5kZXJQYXNzSGVscGVyLmNyZWF0ZVNjcmVlbkRyYXdSZW5kZXJQYXNzKFxuICAgICAgdGhpcy5fX2VuZ2luZSxcbiAgICAgIG1hdGVyaWFsU3ludGhlc2l6ZVRleHR1cmVzXG4gICAgKTtcbiAgICByZW5kZXJQYXNzU3ludGhlc2l6ZUdsYXJlLnRyeVRvU2V0VW5pcXVlTmFtZSgncmVuZGVyUGFzc1N5bnRoZXNpemVHbGFyZScsIHRydWUpO1xuICAgIGNvbnN0IGtleSA9IGAke3RleHR1cmUud2lkdGh9XyR7dGV4dHVyZS5oZWlnaHR9YDtcbiAgICBsZXQgZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzID0gdGhpcy5fX21hcFN5bnRoZXNpemVGcmFtZWJ1ZmZlci5nZXQoa2V5KTtcbiAgICBpZiAoZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzID09IG51bGwpIHtcbiAgICAgIGZyYW1lYnVmZmVyU3ludGhlc2l6ZUltYWdlcyA9IFJlbmRlcmFibGVIZWxwZXIuY3JlYXRlRnJhbWVCdWZmZXIodGhpcy5fX2VuZ2luZSwge1xuICAgICAgICB3aWR0aDogdGV4dHVyZS53aWR0aCxcbiAgICAgICAgaGVpZ2h0OiB0ZXh0dXJlLmhlaWdodCxcbiAgICAgICAgdGV4dHVyZU51bTogMSxcbiAgICAgICAgdGV4dHVyZUZvcm1hdHM6IFtUZXh0dXJlRm9ybWF0LlIxMUZfRzExRl9CMTBGXSxcbiAgICAgICAgY3JlYXRlRGVwdGhCdWZmZXI6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLnNldChrZXksIGZyYW1lYnVmZmVyU3ludGhlc2l6ZUltYWdlcyk7XG4gICAgfVxuICAgIHJlbmRlclBhc3NTeW50aGVzaXplR2xhcmUuc2V0RnJhbWVidWZmZXIoZnJhbWVidWZmZXJTeW50aGVzaXplSW1hZ2VzKTtcblxuICAgIHJldHVybiByZW5kZXJQYXNzU3ludGhlc2l6ZUdsYXJlO1xuICB9XG5cbiAgLyoqXG4gICAqIERlc3Ryb3lzIGFsbCAzRCBBUEkgcmVzb3VyY2VzIHVzZWQgYnkgdGhpcyBCbG9vbSBpbnN0YW5jZS5cbiAgICpcbiAgICogVGhpcyBtZXRob2QgY2xlYW5zIHVwIGFsbCBjYWNoZWQgZnJhbWVidWZmZXJzIGFuZCB0aGVpciBhc3NvY2lhdGVkIEdQVSByZXNvdXJjZXMuXG4gICAqIEl0IHNob3VsZCBiZSBjYWxsZWQgd2hlbiB0aGUgQmxvb20gaW5zdGFuY2UgaXMgbm8gbG9uZ2VyIG5lZWRlZCB0byBwcmV2ZW50XG4gICAqIG1lbW9yeSBsZWFrcyBhbmQgcHJvcGVybHkgcmVsZWFzZSBncmFwaGljcyByZXNvdXJjZXMuXG4gICAqXG4gICAqIEBwdWJsaWNcbiAgICovXG4gIHB1YmxpYyBkZXN0cm95M0RBUElSZXNvdXJjZXMoKSB7XG4gICAgdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5mb3JFYWNoKGZyYW1lYnVmZmVyID0+IHtcbiAgICAgIGZyYW1lYnVmZmVyLmRlc3Ryb3kzREFQSVJlc291cmNlcygpO1xuICAgIH0pO1xuICAgIHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXIuZm9yRWFjaChmcmFtZWJ1ZmZlciA9PiB7XG4gICAgICBmcmFtZWJ1ZmZlci5kZXN0cm95M0RBUElSZXNvdXJjZXMoKTtcbiAgICB9KTtcbiAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLmZvckVhY2goZnJhbWVidWZmZXIgPT4ge1xuICAgICAgZnJhbWVidWZmZXIuZGVzdHJveTNEQVBJUmVzb3VyY2VzKCk7XG4gICAgfSk7XG4gICAgdGhpcy5fX21hcFJlZHVjZWRGcmFtZWJ1ZmZlci5jbGVhcigpO1xuICAgIHRoaXMuX19tYXBEZXRlY3RIaWdoTHVtaW5hbmNlRnJhbWVidWZmZXIuY2xlYXIoKTtcbiAgICB0aGlzLl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyLmNsZWFyKCk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBQSxTQUFTLHFCQUFxQjtBQUU5QixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLGVBQWU7QUFDeEIsU0FBUyxlQUFlO0FBQ3hCLFNBQVMsa0JBQWtCO0FBTTNCLFNBQVMseUNBQXlDO0FBQ2xELFNBQVMsa0NBQWtDO0FBQzNDLFNBQVMsbUNBQW1DO0FBQzVDLFNBQVMsd0JBQXdCO0FBQ2pDLFNBQVMsd0JBQXdCO0FBRTFCLElBQU0sUUFBTixNQUFZO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBY2pCLFlBQVksUUFBZ0I7QUFaNUIsU0FBUUEsS0FBMEQsb0JBQUksSUFBSTtBQUMxRSxTQUFRQyxLQUFtRCxvQkFBSSxJQUFJO0FBQ25FLFNBQVFDLEtBQWlELG9CQUFJLElBQUk7QUFDakUsU0FBUUMsS0FBb0Qsb0JBQUksSUFBSTtBQUNwRSxTQUFRQyxLQUFnRSxvQkFBSSxJQUFJO0FBQ2hGLFNBQVFDLEtBQXVELG9CQUFJLElBQUk7QUFRckUsU0FBS0MsSUFBVztBQUFBLEVBQ2xCO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFtQk8sc0JBQXNCO0FBQUEsSUFDM0I7QUFBQSxJQUNBLFlBQVk7QUFBQSxNQUNWLHFCQUFxQjtBQUFBLE1BQ3JCLGlDQUFpQztBQUFBLE1BQ2pDLHFCQUFxQjtBQUFBLE1BQ3JCLG1CQUFtQjtBQUFBLE1BQ25CLHdCQUF3QjtBQUFBLFFBQ3RCO0FBQUEsUUFDQSxJQUFNO0FBQUEsUUFDTixJQUFNO0FBQUEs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U0FBS0MsR0FBb0MsUUFBUSxpQkFBZTtBQUM5RCxrQkFBWSxzQkFBc0I7QUFBQSxJQUNwQyxDQUFDO0FBQ0QsU0FBS0MsR0FBMkIsUUFBUSxpQkFBZTtBQUNyRCxrQkFBWSxzQkFBc0I7QUFBQSxJQUNwQyxDQUFDO0FBQ0QsU0FBS0YsR0FBd0IsTUFBTTtBQUNuQyxTQUFLQyxHQUFvQyxNQUFNO0FBQy9DLFNBQUtDLEdBQTJCLE1BQU07QUFBQSxFQUN4QztBQUNGOyIsCiAgIm5hbWVzIjogWyJfX21hcERldGVjdEhpZ2hMdW1pbmFuY2VNYXRlcmlhbCIsICJfX21hcEdhdXNzaWFuQmx1ck1hdGVyaWFsIiwgIl9fbWFwU3ludGhlc2l6ZU1hdGVyaWFsIiwgIl9fbWFwUmVkdWNlZEZyYW1lYnVmZmVyIiwgIl9fbWFwRGV0ZWN0SGlnaEx1bWluYW5jZUZyYW1lYnVmZmVyIiwgIl9fbWFwU3ludGhlc2l6ZUZyYW1lYnVmZmVyIiwgIl9fZW5naW5lIiwgIl9fY3JlYXRlUmVuZGVyUGFzc0RldGVjdEhpZ2hMdW1pbmFuY2UiLCAiX19jcmVhdGVSZW5kZXJQYXNzZXNCbHVycmVkSGlnaEx1bWluYW5jZSIsICJfX2NyZWF0ZVJlbmRlclBhc3NTeW50aGVzaXplSW1hZ2UiLCAiX19jcmVhdGVSZW5kZXJQYXNzR2F1c3NpYW5CbHVyIl0KfQo=
