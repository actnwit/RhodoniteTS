import type { ILightEntityMethods } from '../../components/Light/ILightEntity';
import { TextureFormat } from '../../definitions/TextureFormat';
import type { Material } from '../../materials/core/Material';
import { setParamByName } from '../../materials/schema/defineMaterialType';
import { Vector4 } from '../../math/Vector4';
import type { FrameBuffer } from '../../renderer/FrameBuffer';
import { RenderPass } from '../../renderer/RenderPass';
import type { Engine } from '../../system/Engine';
import type { ISceneGraphEntity } from '../EntityHelper';
import { createParaboloidDepthMomentEncodeMaterial } from '../materials/createParaboloidDepthMomentEncodeMaterial';
import { RenderableHelper } from '../RenderableHelper';

/**
 * A helper class for managing point light shadow mapping using paraboloid depth moment encoding.
 * This class handles the creation and management of shadow map framebuffers and materials
 * for omnidirectional shadow mapping from point lights.
 */
export class PointShadowMap {
  private __engine: Engine;
  private __shadowMomentFramebuffer: FrameBuffer;
  private __shadowMomentFrontMaterials: Material[] = [];
  private __shadowMomentBackMaterials: Material[] = [];

  /**
   * Creates a new PointShadowMap instance.
   * Initializes the shadow moment framebuffer and creates materials for front and back hemisphere rendering.
   * The framebuffer uses RGBA16F format for storing depth moments and a 32-bit depth buffer.
   */
  constructor(engine: Engine) {
    this.__engine = engine;
    this.__shadowMomentFramebuffer = RenderableHelper.createFrameBuffer(engine, {
      width: 1024,
      height: 1024,
      textureNum: 1,
      textureFormats: [TextureFormat.RGBA16F],
      createDepthBuffer: true,
      depthTextureFormat: TextureFormat.Depth32F,
    });
    for (let i = 0; i < engine.config.maxLightNumber; i++) {
      const shadowMomentFrontMaterial = createParaboloidDepthMomentEncodeMaterial(engine);
      shadowMomentFrontMaterial.renderState.colorWriteMask = [true, true, false, false];
      this.__shadowMomentFrontMaterials.push(shadowMomentFrontMaterial);
      const shadowMomentBackMaterial = createParaboloidDepthMomentEncodeMaterial(engine);
      shadowMomentBackMaterial.renderState.colorWriteMask = [false, false, true, true];
      shadowMomentBackMaterial.params.frontHemisphere = false;
      this.__shadowMomentBackMaterials.push(shadowMomentBackMaterial);
    }
  }

  /**
   * Updates the far plane of the paraboloid depth encoding for a shadow slot.
   * The receiving materials must use the same value in their `pointLightFarPlane` entry.
   *
   * @param shadowSlot - The shadow slot of the light
   * @param farPlane - The new far plane
   */
  public setFarPlane(shadowSlot: number, farPlane: number) {
    for (const material of [
      this.__shadowMomentFrontMaterials[shadowSlot],
      this.__shadowMomentBackMaterials[shadowSlot],
    ]) {
      if (material != null) {
        setParamByName(material, 'farPlane', farPlane);
      }
    }
  }

  /**
   * Generates render passes for creating shadow maps from a point light source.
   * Creates two render passes: one for the front hemisphere and one for the back hemisphere
   * of the paraboloid shadow mapping technique.
   *
   * @param entities - Array of scene graph entities to be rendered for shadow map generation
   * @param lightEntity - The point light entity that casts shadows
   * @param shadowSlot - The shadow slot of the light (below `Config.maxLightNumber`). Defaults to the shadow slot
   *   of the light component.
   * @param farPlane - The far plane used to normalize the stored depth (the receiving materials must use the
   *   same value in their `pointLightFarPlane` entry). Defaults to 1000.
   * @returns An array containing two render passes: [frontRenderPass, backRenderPass]
   */
  public getRenderPasses(
    entities: ISceneGraphEntity[],
    lightEntity: ISceneGraphEntity & ILightEntityMethods,
    shadowSlot?: number,
    farPlane = 1000
  ) {
    const lightComponent = lightEntity.getLight();
    const lightComponentSid = lightComponent.componentSID;
    // Each shadow slot has its own materials, because the materials hold the index of the light.
    const materialIndex = shadowSlot ?? lightComponent._shadowSlot;
    const frontMaterial = this.__shadowMomentFrontMaterials[materialIndex];
    const backMaterial = this.__shadowMomentBackMaterials[materialIndex];
    if (frontMaterial == null || backMaterial == null) {
      throw new Error(`PointShadowMap: The shadow slot ${materialIndex} is out of range of Config.maxLightNumber.`);
    }

    const shadowMomentFrontRenderPass = new RenderPass(lightEntity.engine);
    shadowMomentFrontRenderPass.clearColor = Vector4.fromCopyArray([1, 1, 1, 1]);
    shadowMomentFrontRenderPass.toClearColorBuffer = true;
    shadowMomentFrontRenderPass.toClearDepthBuffer = true;
    shadowMomentFrontRenderPass.addEntities(entities);
    shadowMomentFrontRenderPass.setFramebuffer(this.__shadowMomentFramebuffer);
    shadowMomentFrontRenderPass.setMaterial(frontMaterial);
    setParamByName(frontMaterial, 'lightIndex', lightComponentSid);
    setParamByName(frontMaterial, 'farPlane', farPlane);
    const shadowMomentBackRenderPass = new RenderPass(lightEntity.engine);
    shadowMomentBackRenderPass.toClearColorBuffer = false;
    shadowMomentBackRenderPass.toClearDepthBuffer = true;
    shadowMomentBackRenderPass.addEntities(entities);
    shadowMomentBackRenderPass.setFramebuffer(this.__shadowMomentFramebuffer);
    shadowMomentBackRenderPass.setMaterial(backMaterial);
    setParamByName(backMaterial, 'lightIndex', lightComponentSid);
    setParamByName(backMaterial, 'farPlane', farPlane);

    return [shadowMomentFrontRenderPass, shadowMomentBackRenderPass];
  }

  /**
   * Gets the framebuffer used for storing shadow moment data.
   * This framebuffer contains the encoded depth moments for variance shadow mapping.
   *
   * @returns The shadow moment framebuffer containing RGBA16F texture for depth moments
   */
  public getShadowMomentFramebuffer() {
    return this.__shadowMomentFramebuffer;
  }
}
