import Rn from '../../../../dist/esm';

function _generateEntity() {
  const entity = Rn.EntityRepository.createEntity();
  const entity1 = Rn.EntityRepository.addComponentToEntity(Rn.TransformComponent, entity);
  const entity2 = Rn.EntityRepository.addComponentToEntity(Rn.SceneGraphComponent, entity1);
  const entity3 = Rn.EntityRepository.addComponentToEntity(Rn.MeshComponent, entity2);
  return entity3;
}

// test('Use translate simply', async () => {
//   await Rn.ModuleManager.getInstance().loadModule('webgl');

//   Rn.MemoryManager.createInstanceIfNotCreated(1, 1, 1, 1);
//   const firstEntity = generateEntity();

//   const indices = new Uint32Array([
//     0, 1, 3, 3, 1, 2
//   ]);

//   const positions = new Float32Array([
//     -1.5, -0.5, 0.0,
//     -0.5, -0.5, 0.0,
//     -0.5, 0.5, 0.0,
//     -1.5, 0.5, 0.0
//   ]);

//   const colors = new Float32Array([
//     0.0, 1.0, 1.0,
//     1.0, 1.0, 0.0,
//     1.0, 0.0, 0.0,
//     0.0, 0.0, 1.0
//   ]);

//   const primitive = Rn.Primitive.createPrimitive({
//     indices: indices,
//     attributeCompositionTypes: [Rn.CompositionType.Vec3, Rn.CompositionType.Vec3],
//     attributeSemantics: [Rn.VertexAttribute.Position, Rn.VertexAttribute.Color0],
//     attributes: [positions, colors],
//     material: void 0,
//     primitiveMode: Rn.PrimitiveMode.Triangles
//   });

//   const meshComponent = firstEntity.getComponent(Rn.MeshComponent) as MeshComponent;
//   const mesh = new Rn.Mesh();
//   mesh.addPrimitive(primitive);
//   meshComponent.setMesh(mesh);

//  // expect(transformComponent.translate.isEqual(Vector3.fromCopyArray([1, 0, 0))).toBe(true]);
// });

test('dummy', async () => {
  expect(true).toBe(true);
});

describe('MeshComponent mesh assignment', async () => {
  const engine = await Rn.Engine.init({
    approach: Rn.ProcessApproach.None,
    canvas: null as unknown as HTMLCanvasElement,
    notToDisplayRnInfoAtInit: true,
  });

  test('assigning a mesh re-arms the Load stage of its renderer', () => {
    const entity = Rn.createMeshEntity(engine);
    const renderer = entity.getMeshRenderer();
    renderer.moveStageTo(Rn.ProcessStage.Unknown);

    const mesh = new Rn.Mesh(engine);
    const updateCountBefore = Rn.MeshRendererComponent.updateCount;
    entity.getMesh().setMesh(mesh);

    // The new mesh has no GPU vertex data yet, so the renderer has to visit the Load stage
    // again. The pending state keeps that stage running while the scene is otherwise static.
    expect(renderer.currentProcessStage.str).toBe('LOAD');
    expect(Rn.MeshRendererComponent.hasPendingLoad).toBe(true);
    // Render bundles recorded before the new mesh gets its vertex data are stale.
    expect(Rn.MeshRendererComponent.updateCount).toBeGreaterThan(updateCountBefore);
  });

  test('unsetting a mesh re-arms the Load stage of its renderer', () => {
    const entity = Rn.createMeshEntity(engine);
    entity.getMesh().setMesh(new Rn.Mesh(engine));
    const renderer = entity.getMeshRenderer();
    renderer.moveStageTo(Rn.ProcessStage.Unknown);

    entity.getMesh().unsetMesh();

    expect(renderer.currentProcessStage.str).toBe('LOAD');
  });
});
