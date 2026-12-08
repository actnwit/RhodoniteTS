import { describe, expect, test } from 'vitest';
import Rn from '../../../dist/esm';

describe('Light gizmo screen-space scale', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: null as unknown as HTMLCanvasElement,
    notToDisplayRnInfoAtInit: true,
  });

  const cameraEntity = Rn.createCameraEntity(engine, true);
  const camera = cameraEntity.getCamera() as Rn.CameraComponent;
  camera.type = Rn.CameraType.Perspective;
  camera.eyeInner = Rn.Vector3.fromCopy3(0, 0, 0);
  camera.directionInner = Rn.Vector3.fromCopy3(0, 0, -1);
  camera.upInner = Rn.Vector3.fromCopy3(0, 1, 0);
  camera.fovyInner = 90;
  camera.aspectInner = 1;
  camera.zNearInner = 0.1;
  camera.zFarInner = 100;
  camera.calcViewMatrix();
  camera.calcProjectionMatrix();

  const lightEntity = Rn.createLightEntity(engine);
  lightEntity.getLight().isLightGizmoVisible = true;

  const lightGizmoScale = () => {
    const gizmoEntity = engine.entityRepository
      .searchByTags({ Being: 'gizmo' })
      .find(entity => entity.uniqueName === `LightGizmo_of_${lightEntity.uniqueName}`);
    expect(gizmoEntity).toBeDefined();
    return gizmoEntity!.tryToGetTransform()!.localScale.x;
  };

  test('the world size follows the camera depth instead of being fixed', () => {
    // The Logic stage (which refreshes the world matrix from the transform) is not
    // running in this test, so invalidate the cached world matrix by hand.
    const moveLightTo = (z: number) => {
      lightEntity.getTransform().localPosition = Rn.Vector3.fromCopy3(0, 0, z);
      lightEntity.getSceneGraph().setWorldMatrixDirty();
    };

    moveLightTo(-2);
    Rn.LightComponent._updateLightGizmosByCameraChange(engine);

    // fovy = 90 deg -> m11 = 1, so the viewport height at depth 2 is 4 world units
    // and 12% of it (the default screenSpaceRatio) is 0.48.
    expect(lightGizmoScale()).toBeCloseTo(0.48, 5);

    // Move the light farther away. The second call would be skipped when the camera is
    // unchanged, so force a camera update through one of its setters.
    moveLightTo(-8);
    camera.fovyInner = 90;
    camera.calcProjectionMatrix();
    Rn.LightComponent._updateLightGizmosByCameraChange(engine);

    // The viewport height at depth 8 is 16 world units, so the gizmo grows to 1.92.
    expect(lightGizmoScale()).toBeCloseTo(1.92, 5);
  });
});
