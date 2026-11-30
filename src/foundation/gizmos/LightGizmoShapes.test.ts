import Rn from '../../../dist/esm';

describe('Light gizmo shapes', async () => {
  const engine = await Rn.Engine.init({
    approach: Rn.ProcessApproach.None,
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
  const light = lightEntity.getLight();
  light.type = Rn.LightType.Directional;
  light.isLightGizmoVisible = true;

  const getPart = (name: 'directional' | 'point' | 'outerCone' | 'innerCone') =>
    engine.entityRepository.getEntityByUniqueName(`LightGizmo_${name}_of_${lightEntity.uniqueName}`) as Rn.IMeshEntity;

  const isPartVisible = (name: 'directional' | 'point' | 'outerCone' | 'innerCone') =>
    getPart(name).getSceneGraph().isVisible;

  // The camera-driven gizmo update is skipped while the camera is unchanged, so bump its
  // update count to force the same code path the Engine runs after the Logic stage.
  const updateGizmo = () => {
    camera.fovyInner = 90;
    camera.calcProjectionMatrix();
    Rn.LightComponent._updateLightGizmosByCameraChange(engine);
  };

  test('shows the shape that fits the light type', () => {
    updateGizmo();
    expect(isPartVisible('directional')).toBe(true);
    expect(isPartVisible('point')).toBe(false);
    expect(isPartVisible('outerCone')).toBe(false);

    light.type = Rn.LightType.Point;
    updateGizmo();
    expect(isPartVisible('directional')).toBe(false);
    expect(isPartVisible('point')).toBe(true);
    expect(isPartVisible('outerCone')).toBe(false);

    light.type = Rn.LightType.Spot;
    updateGizmo();
    expect(isPartVisible('directional')).toBe(false);
    expect(isPartVisible('point')).toBe(false);
    expect(isPartVisible('outerCone')).toBe(true);
  });

  test('scales the spot cone by the outer and inner cone angles', () => {
    light.type = Rn.LightType.Spot;
    light.outerConeAngle = Math.PI / 6;
    light.innerConeAngle = 0;
    updateGizmo();

    const outerScale = getPart('outerCone').getTransform()!.localScale;
    expect(outerScale.x).toBeCloseTo(Math.tan(Math.PI / 6), 5);
    expect(outerScale.y).toBeCloseTo(Math.tan(Math.PI / 6), 5);
    expect(outerScale.z).toBeCloseTo(1, 5);
    // An inner cone angle of 0 disables the inner cone, a positive angle shows it.
    expect(isPartVisible('innerCone')).toBe(false);

    light.innerConeAngle = Math.PI / 12;
    updateGizmo();
    const innerScale = getPart('innerCone').getTransform()!.localScale;
    expect(innerScale.x).toBeCloseTo(Math.tan(Math.PI / 12), 5);
    expect(isPartVisible('innerCone')).toBe(true);
  });
});
