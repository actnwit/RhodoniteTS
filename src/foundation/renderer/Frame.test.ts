import { beforeAll, describe, expect, test } from 'vitest';
import Rn from '../../../dist/esm';

// The tracked dist that CI type-checks against predates the by-name parameter API (CI runs the tests against a fresh
// build), so these functions are typed here.
const { setParamByName, getParamByName } = Rn as unknown as {
  setParamByName(material: Rn.Material, name: string, value: unknown): { isOk(): boolean };
  getParamByName(material: Rn.Material, name: string): unknown;
};

describe('Frame Test', () => {
  let engine: Rn.Engine;

  beforeAll(async () => {
    engine = await Rn.Engine.init({
      backend: Rn.RenderBackend.None,
      canvas: document.createElement('canvas'),
      notToDisplayRnInfoAtInit: true,
    });
    Rn.MemoryManager.createInstanceIfNotCreated(engine, 1024 * 1024 * 4 /* rgba */ * 4 /* byte */);
  });

  test.skip('Frame', () => {
    const frame = new Rn.Frame();

    const expression0 = new Rn.Expression();
    const renderPass0_0 = new Rn.RenderPass(engine);
    expression0.addRenderPasses([renderPass0_0]);
    const framebuffer_0 = Rn.RenderableHelper.createFrameBuffer(engine, {
      width: 800,
      height: 600,
      textureNum: 1,
      textureFormats: [Rn.TextureFormat.RGBA8],
      createDepthBuffer: false,
    });
    renderPass0_0.setFramebuffer(framebuffer_0);

    const expression1 = new Rn.Expression();
    const planeEntity = Rn.createMeshEntity(engine);
    const planeMesh = new Rn.Mesh(engine);
    const planePrimitive = new Rn.Plane(engine);
    planeMesh.addPrimitive(planePrimitive);
    planeEntity.getMesh().setMesh(planeMesh);
    planePrimitive.generate({
      width: 2,
      height: 2,
      uSpan: 1,
      vSpan: 1,
      isUVRepeat: false,
      flipTextureCoordinateY: false,
    });
    void frame.getColorAttachmentFromInputOf(expression1).then(texture => {
      setParamByName(planePrimitive.material, 'diffuseColorTexture', texture);
    });
    frame.addExpression(expression0);
    frame.addExpression(expression1, {
      inputRenderPasses: [renderPass0_0],
      outputs: [],
    });
    frame.resolve();
    const renderTargetTexture = (
      getParamByName(planePrimitive.material, 'diffuseColorTexture') as { texture?: unknown } | undefined
    )?.texture;
    expect(framebuffer_0.getColorAttachedRenderTargetTexture(0)).toBe(renderTargetTexture);
  });
});
