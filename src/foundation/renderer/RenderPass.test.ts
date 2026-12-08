import { expect, test } from 'vitest';
import Rn from '../../../dist/esm';

function generateEntity(engine: Rn.Engine) {
  return Rn.createMeshEntity(engine);
}

test('addEntities and get entities', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.getElementById('world') as HTMLCanvasElement,
  });

  const entity1st = generateEntity(engine); // Uid is 0
  const entity2nd = generateEntity(engine); // Uid is 1
  const entityChildOf1st = generateEntity(engine); // Uid is 2
  entity1st.getSceneGraph().addChild(entityChildOf1st.getSceneGraph());
  const entityGrandChildOf1st = generateEntity(engine); // Uid is 3
  entityChildOf1st.getSceneGraph().addChild(entityGrandChildOf1st.getSceneGraph());

  const renderPass = new Rn.RenderPass(engine);
  renderPass.addEntities([entity1st, entity2nd]);

  const entities = renderPass.entities;
  const entitieUids = entities.map(entity => {
    return entity.entityUID;
  });

  expect(
    JSON.stringify(entitieUids) ===
      JSON.stringify([
        entity1st.entityUID,
        entityChildOf1st.entityUID,
        entityGrandChildOf1st.entityUID,
        entity2nd.entityUID,
      ])
  ).toBe(true);
});

test('clearEntities and get entities', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.getElementById('world') as HTMLCanvasElement,
  });

  const entity1st = generateEntity(engine); // Uid is 0
  const entity2nd = generateEntity(engine); // Uid is 1

  const renderPass = new Rn.RenderPass(engine);
  renderPass.addEntities([entity1st, entity2nd]);

  expect(renderPass.entities.length).toBe(2);

  renderPass.clearEntities();

  expect(renderPass.entities.length).toBe(0);
});

test('clearEntities clears the collected top-level scene graph components', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.getElementById('world') as HTMLCanvasElement,
  });

  const entity = generateEntity(engine);

  const renderPass = new Rn.RenderPass(engine);
  renderPass.addEntities([entity]);

  expect(renderPass.sceneTopLevelGraphComponents.length).toBe(1);

  renderPass.clearEntities();

  expect(renderPass.sceneTopLevelGraphComponents.length).toBe(0);
});

test('clearEntities does not retain scene graph components added by previous addEntities calls', async () => {
  const engine = await Rn.Engine.init({
    backend: Rn.RenderBackend.None,
    canvas: document.getElementById('world') as HTMLCanvasElement,
  });

  // A hierarchy so that collecting the top level walks up the parents.
  const rootOfFirstEntities = generateEntity(engine);
  const childOfFirstEntities = generateEntity(engine);
  rootOfFirstEntities.getSceneGraph().addChild(childOfFirstEntities.getSceneGraph());

  const renderPass = new Rn.RenderPass(engine);
  renderPass.addEntities([childOfFirstEntities]);

  // The pattern `processAuto` uses every frame: clear, then add the current entities.
  renderPass.clearEntities();
  const entityAddedAfterClear = generateEntity(engine);
  renderPass.addEntities([entityAddedAfterClear]);

  expect(renderPass.sceneTopLevelGraphComponents.length).toBe(1);
  expect(renderPass.sceneTopLevelGraphComponents[0]).toBe(entityAddedAfterClear.getSceneGraph());
});
