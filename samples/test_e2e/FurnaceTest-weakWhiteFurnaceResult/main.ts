import Rn from '../../../dist/esmdev/index.js';

declare global {
  interface Window {
    entityBoard: Rn.IMeshEntity;
    entitySphere: Rn.IMeshEntity;
    material: Rn.Material;
    setRoughness: Function;
    setDebugView: Function;
    setGType: Function;
    setF0: Function;
    setDisableFresnel: Function;
    setClearColor: Function;
    setMode: Function;
  }
}

// prepare memory
const rnCanvasElement = document.getElementById('world') as HTMLCanvasElement;
const engine = await Rn.Engine.init({
  backend: Rn.RenderBackend.WebGL2,
  canvas: rnCanvasElement,
  config: new Rn.Config({ cgApiDebugConsoleOutput: true, logLevel: Rn.LogLevel.Info }),
});

// prepare renderPasses
const cameraComponentMain = createEntityMainCamera().getCamera();
const renderPassMain = createRenderPassMain(cameraComponentMain);

// prepare expressions
const expressionMain = createExpression([renderPassMain]);
const expressions = [expressionMain];

// draw
draw(expressions, true);

attachGlobalFunctions(expressions);

// ---functions-----------------------------------------------------------------------------------------

function createEntityMainCamera() {
  const entityCamera = Rn.createCameraEntity(engine, true);
  const cameraComponent = entityCamera.getCamera();
  cameraComponent.type = Rn.CameraType.Orthographic;

  const transformComponent = entityCamera.getTransform();
  transformComponent.localPosition = Rn.Vector3.fromCopyArray([0.0, 0, 2.0]);

  return entityCamera;
}

function createRenderPassMain(cameraComponent: Rn.CameraComponent) {
  const material = Rn.MaterialHelper.createFurnaceTestMaterial(engine);
  material.params.debugView = 1; // weakWhiteFurnaceResult
  Rn.setParamByName(material, 'screenInfo', Rn.Vector2.fromCopyArray2([512, 512]));
  window.material = material;

  const entityBoard = createEntityBoard(material);
  const transformComponentBoard = entityBoard.getTransform();
  transformComponentBoard.localEulerAngles = Rn.Vector3.fromCopyArray([Math.PI / 2, 0.0, 0.0]);
  window.entityBoard = entityBoard;

  const entitySphere = createEntitySphere(material);
  const sceneGraphComponentSphere = entitySphere.getSceneGraph();
  sceneGraphComponentSphere.isVisible = false;
  window.entitySphere = entitySphere;

  const renderPass = new Rn.RenderPass(engine);
  renderPass.toClearColorBuffer = true;
  renderPass.cameraComponent = cameraComponent;
  renderPass.addEntities([entityBoard, entitySphere]);
  return renderPass;
}

function createEntityBoard(material: Rn.Material) {
  const primitive = new Rn.Plane(engine);
  primitive.generate({
    width: 20,
    height: 20,
    uSpan: 1,
    vSpan: 1,
    isUVRepeat: false,
    material,
  });

  const entity = Rn.createMeshEntity(engine);
  const meshComponent = entity.getMesh();
  const mesh = new Rn.Mesh(engine);
  mesh.addPrimitive(primitive);
  meshComponent.setMesh(mesh);
  return entity;
}

function createEntitySphere(material: Rn.Material) {
  const primitive = new Rn.Sphere(engine);
  primitive.generate({
    radius: 1,
    widthSegments: 100,
    heightSegments: 100,
    material,
  });

  const entity = Rn.createMeshEntity(engine);
  const meshComponent = entity.getMesh();
  const mesh = new Rn.Mesh(engine);
  mesh.addPrimitive(primitive);
  meshComponent.setMesh(mesh);
  return entity;
}

function createExpression(renderPasses: Rn.RenderPass[]) {
  const expression = new Rn.Expression();
  expression.addRenderPasses(renderPasses);
  return expression;
}

function draw(expressions: Rn.Expression[], createPElem = false) {
  engine.process(expressions);

  // for e2e-test
  if (createPElem) {
    const pElem = document.createElement('p');
    pElem.setAttribute('id', 'rendered');
    pElem.textContent = 'Rendered.';
    document.body.appendChild(pElem);
  }
}

function attachGlobalFunctions(expressions: Rn.Expression[]) {
  window.setRoughness = setRoughness;
  window.setDebugView = setDebugView;
  window.setGType = setGType;
  window.setF0 = setF0;
  window.setDisableFresnel = setDisableFresnel;
  window.setMode = setMode;

  const material = window.material;

  const roughnessValue = Rn.MutableVector2.one();
  function setRoughness(floatValue: number) {
    roughnessValue.y = floatValue;
    Rn.setParamByName(material, 'metallicRoughnessFactor', roughnessValue);
    draw(expressions);
  }

  function setDebugView(intValue: number) {
    Rn.setParamByName(material, 'debugView', intValue);
    draw(expressions);
  }

  function setGType(intValue: number) {
    Rn.setParamByName(material, 'g_type', intValue);
    draw(expressions);
  }

  function setF0(floatValue: number) {
    Rn.setParamByName(material, 'f0', floatValue);
    draw(expressions);
  }

  function setDisableFresnel(intValue: number) {
    Rn.setParamByName(material, 'disable_fresnel', intValue);
    draw(expressions);
  }

  function setMode(intValue: number) {
    Rn.setParamByName(material, 'mode', intValue);
    if (intValue === 0) {
      window.entityBoard.getSceneGraph().isVisible = true;
      window.entitySphere.getSceneGraph().isVisible = false;
    } else {
      window.entityBoard.getSceneGraph().isVisible = false;
      window.entitySphere.getSceneGraph().isVisible = true;
    }
    draw(expressions);
  }
}
