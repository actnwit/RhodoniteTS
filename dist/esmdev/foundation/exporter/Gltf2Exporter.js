// src/foundation/exporter/Gltf2Exporter.ts
import {
  isSameGlTF2TextureSampler,
  TagKhrNodeVisibilityEnabled,
  TagKhrNodeVisibilityVisible
} from "../../types/glTF2.js";
import { VERSION } from "../../version.js";
import { SceneGraphComponent } from "../components/SceneGraph/SceneGraphComponent.js";
import { CameraType, LightType, TextureParameter } from "../definitions/index.js";
import { MathUtil } from "../math/MathUtil.js";
import { Quaternion } from "../math/Quaternion.js";
import { DataUtil } from "../misc/DataUtil.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { createEffekseer } from "./Gltf2ExporterEffekseer.js";
import {
  __createBufferViewsAndAccessorsOfAnimation,
  __createBufferViewsAndAccessorsOfMesh,
  __createBufferViewsAndAccessorsOfSkin,
  __deleteEmptyArrays,
  __outputBaseMaterialInfo,
  __outputKhrMaterialsAnisotropyInfo,
  __outputKhrMaterialsClearcoatInfo,
  __outputKhrMaterialsDiffuseTransmissionInfo,
  __outputKhrMaterialsDispersionInfo,
  __outputKhrMaterialsEmissiveStrengthInfo,
  __outputKhrMaterialsIorInfo,
  __outputKhrMaterialsIridescenceInfo,
  __outputKhrMaterialsSheenInfo,
  __outputKhrMaterialsSpecularInfo,
  __outputKhrMaterialsTransmissionInfo,
  __outputKhrMaterialsVolumeInfo,
  __pruneUnusedVertexAttributes,
  __removeUnusedAccessorsAndBufferViews,
  generateGlbArrayBuffer,
  handleTextureImage,
  isNumericArrayBufferView,
  isRuntimeOnlyAnimationPath
} from "./Gltf2ExporterOps.js";
var GLTF2_EXPORT_GLTF = "glTF";
var GLTF2_EXPORT_GLB = "glTF-Binary";
var GLTF2_EXPORT_DRACO = "glTF-Draco";
var GLTF2_EXPORT_EMBEDDED = "glTF-Embedded";
var GLTF2_EXPORT_NO_DOWNLOAD = "No-Download";
var Gltf2Exporter = class {
  constructor() {
  }
  /**
   * Exports scene data from the Rhodonite system in glTF2 format.
   *
   * This is the main entry point for glTF2 export functionality. It processes
   * the scene graph, materials, animations, and other data to create a complete
   * glTF2 output in the specified format.
   *
   * @param filename - The target output filename (without extension)
   * @param option - Export configuration options
   * @returns Promise that resolves to the generated glTF2 ArrayBuffer
   *
   * @example
   * ```typescript
   * const buffer = await Gltf2Exporter.export('myScene', {
   *   type: GLTF2_EXPORT_GLB,
   *   entities: [rootEntity]
   * });
   * ```
   */
  static async export(engine, filename, option = {
    entities: void 0,
    type: GLTF2_EXPORT_GLB
  }) {
    const { collectedEntities, topLevelEntities } = this.ak(engine, option);
    this.Rj.clear();
    this.Tj.clear();
    this.Uj.clear();
    this.Vj.clear();
    this.Wj.clear();
    const { json, fileName } = this.bk(filename);
    this.ck(json, collectedEntities);
    this.dk(json, collectedEntities, topLevelEntities);
    await this.ek(json, collectedEntities, option);
    await this.fk(json, option);
    this.gk(json, collectedEntities);
    createEffekseer(json, collectedEntities);
    __removeUnusedAccessorsAndBufferViews(json);
    const arraybuffer = this.hk(json);
    __deleteEmptyArrays(json);
    const glbArrayBuffer = generateGlbArrayBuffer(json, arraybuffer);
    if (option.type === GLTF2_EXPORT_GLB) {
      this.ik(json, fileName, glbArrayBuffer);
    } else if (option.type === GLTF2_EXPORT_GLTF) {
      this.jk(json, fileName, arraybuffer);
    }
    return glbArrayBuffer;
  }
  /**
   * Collects target entities for export, including their descendants.
   *
   * This method processes the entity hierarchy to determine which entities should
   * be included in the export. It handles tag-based filtering and ensures that
   * hierarchical relationships are preserved.
   *
   * @param option - Export configuration options containing entity filters
   * @returns Object containing collected entities and top-level entities
   */
  static ak(engine, option) {
    const checkPassOrNotWithTags = (entity) => {
      if (Is.exist(option) && Is.exist(option.excludeTags)) {
        for (const tag of option.excludeTags) {
          if (entity.matchTag(tag.tag, tag.value)) {
            return false;
          }
        }
        if (entity.matchTag("Being", "gizmo")) {
          return true;
        }
      }
      return true;
    };
    const excludeWithTags = (entity) => {
      if (Is.exist(option) && Is.exist(option.excludeTags)) {
        for (const tag of option.excludeTags) {
          if (entity.matchTag(tag.tag, tag.value)) {
            return [];
          }
        }
      }
      return [entity];
    };
    const collectDescendants = (entity, root) => {
      const sg = entity.getSceneGraph();
      if (sg.children.length > 0) {
        const array = root ? [] : excludeWithTags(entity);
        for (let i = 0; i < sg.children.length; i++) {
          const child = sg.children[i];
          Array.prototype.push.apply(array, collectDescendants(child.entity, false));
        }
        return array;
      }
      return root ? [] : excludeWithTags(entity);
    };
    if (Is.exist(option) && Is.exist(option.entities) && option.entities.length > 0) {
      const collectedDescendants = option.entities.flatMap((entity) => collectDescendants(entity, true));
      let topLevelEntities2 = [];
      option.entities.forEach((entity) => {
        if (collectedDescendants.indexOf(entity) === -1 && checkPassOrNotWithTags(entity)) {
          topLevelEntities2.push(entity);
        }
      });
      let collectedEntities2 = option.entities.concat();
      Array.prototype.push.apply(collectedEntities2, collectedDescendants);
      collectedEntities2 = [...new Set(collectedEntities2)];
      if (topLevelEntities2.length === 0) {
        topLevelEntities2 = collectedEntities2;
      }
      return { collectedEntities: collectedEntities2, topLevelEntities: topLevelEntities2 };
    }
    let collectedEntities = engine.entityRepository._getEntities();
    collectedEntities = collectedEntities.filter((entity) => checkPassOrNotWithTags(entity));
    let topLevelEntities = SceneGraphComponent.getTopLevelComponents().flatMap((c) => c.entity);
    topLevelEntities = topLevelEntities.filter((entity) => checkPassOrNotWithTags(entity));
    collectedEntities = collectedEntities.flatMap((entity) => collectDescendants(entity, true));
    Array.prototype.push.apply(collectedEntities, topLevelEntities);
    collectedEntities = [...new Set(collectedEntities)];
    return { collectedEntities, topLevelEntities };
  }
  /**
   * Creates the base structure of the glTF2 JSON document.
   *
   * Initializes the fundamental glTF2 structure with required fields like asset,
   * buffers, and empty arrays for various glTF2 components. Sets up the metadata
   * and prepares the document for content population.
   *
   * @param filename - Target output filename for generating URIs
   * @returns Object containing the initialized JSON structure and processed filename
   */
  static bk(filename) {
    const fileName = filename ? filename : `Rhodonite_${Date.now()}`;
    const json = {
      asset: {
        version: "2.0",
        generator: `Rhodonite (${VERSION.version})`
      },
      buffers: [{ uri: `${fileName}.bin`, byteLength: 0 }],
      bufferViews: [],
      accessors: [],
      animations: [],
      meshes: [],
      skins: [],
      materials: [],
      textures: [],
      images: [],
      extensionsUsed: [],
      extensions: {},
      extras: {
        rnSkins: [],
        bufferViewByteLengthAccumulatedArray: []
        // bufferViewByteLengthAccumulatedArray[0] for buffer 0
        // bufferViewByteLengthAccumulatedArray[1] for buffer 1
        // ...
      },
      cameras: [],
      samplers: []
    };
    return { json, fileName };
  }
  /**
   * Creates glTF2 BufferViews and Accessors for all geometry and animation data.
   *
   * This method processes mesh geometry, animation data, and skeletal information
   * to create the necessary buffer views and accessors required for glTF2 format.
   * It handles data deduplication and proper memory layout.
   *
   * @param json - The glTF2 JSON document to populate
   * @param entities - Array of entities to process for buffer creation
   */
  static ck(json, entities) {
    const existingUniqueRnBuffers = [];
    const existingUniqueRnBufferViews = [];
    const existingUniqueRnAccessors = [];
    __createBufferViewsAndAccessorsOfMesh(
      json,
      entities,
      existingUniqueRnBuffers,
      existingUniqueRnBufferViews,
      existingUniqueRnAccessors
    );
    __createBufferViewsAndAccessorsOfSkin(
      json,
      entities,
      existingUniqueRnBuffers,
      existingUniqueRnBufferViews,
      existingUniqueRnAccessors
    );
  }
  static gk(json, entities) {
    const animationOptions = {
      resolveAnimationTarget: ({ channel, trackName }) => this.kk(json, channel, trackName)
    };
    __createBufferViewsAndAccessorsOfAnimation(json, entities, animationOptions);
  }
  /**
   * Creates glTF2 nodes representing the scene graph structure.
   *
   * Converts Rhodonite entities into glTF2 nodes, preserving hierarchical relationships,
   * transformations, and component associations (meshes, cameras, skins). Handles
   * special cases like billboard nodes and blend shape weights.
   *
   * @param json - The glTF2 JSON document to populate with nodes
   * @param entities - All entities to convert to nodes
   * @param topLevelEntities - Root-level entities for the scene
   */
  static dk(json, entities, topLevelEntities) {
    json.nodes = [];
    json.scenes = [{ nodes: [] }];
    const scene = json.scenes[0];
    const sceneNodeIndices = /* @__PURE__ */ new Set();
    const parentNodeIndices = new Array(entities.length);
    const skinnedMeshNodeIndices = [];
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      entity.gltfNodeIndex = i;
    }
    let meshCount = 0;
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      json.nodes[i] = {};
      const node = json.nodes[i];
      node.name = entity.uniqueName;
      const sceneGraphComponent = entity.getSceneGraph();
      const children = sceneGraphComponent.children;
      if (children.length > 0) {
        node.children = [];
        for (let j = 0; j < children.length; j++) {
          const child = children[j];
          if (Is.exist(child.entity.gltfNodeIndex)) {
            const childNodeIdx = child.entity.gltfNodeIndex;
            node.children.push(childNodeIdx);
            parentNodeIndices[childNodeIdx] = i;
          }
        }
        if (node.children.length === 0) {
          node.children = void 0;
        }
      }
      if (sceneGraphComponent.isBillboard) {
        node.extensions = {
          RHODONITE_billboard: {
            isBillboard: true
          }
        };
        if (json.extensionsUsed.indexOf("RHODONITE_billboard") === -1) {
          json.extensionsUsed.push("RHODONITE_billboard");
        }
      }
      const localVisible = entity.getTagValue(TagKhrNodeVisibilityVisible);
      if (entity.getTagValue(TagKhrNodeVisibilityEnabled) === true && typeof localVisible === "boolean") {
        if (Is.not.exist(node.extensions)) {
          node.extensions = {};
        }
        node.extensions.KHR_node_visibility = {
          visible: localVisible
        };
        this.Qj(json, "KHR_node_visibility");
      }
      const transform = entity.getTransform();
      const normalizedQuaternion = Quaternion.normalize(transform.localRotationInner);
      const normalizedRotationArray = [
        normalizedQuaternion.x,
        normalizedQuaternion.y,
        normalizedQuaternion.z,
        normalizedQuaternion.w
      ];
      node.rotation = normalizedRotationArray.map((component) => Math.min(1, Math.max(-1, component)));
      node.scale = [transform.localScaleInner.x, transform.localScaleInner.y, transform.localScaleInner.z];
      node.translation = [
        transform.localPositionInner.x,
        transform.localPositionInner.y,
        transform.localPositionInner.z
      ];
      const meshComponent = entity.tryToGetMesh();
      if (Is.exist(meshComponent) && Is.exist(meshComponent.mesh)) {
        node.mesh = meshCount++;
      }
      const blendShapeComponent = entity.tryToGetBlendShape();
      if (Is.exist(blendShapeComponent)) {
        const weights = blendShapeComponent.weights;
        if (weights.length > 0) {
          node.weights = weights;
        }
      }
      const skinComponent = entity.tryToGetSkeletal();
      if (Is.exist(skinComponent)) {
        const entityIdx = json.extras.rnSkins.indexOf(skinComponent.entity);
        if (entityIdx >= 0) {
          node.skin = entityIdx;
          if (Is.exist(node.mesh)) {
            skinnedMeshNodeIndices.push(i);
          }
        }
      }
      const cameraComponent = entity.tryToGetCamera();
      if (Is.exist(cameraComponent)) {
        let glTF2Camera;
        if (cameraComponent.type === CameraType.Perspective) {
          const originalAspect = cameraComponent.getTagValue("OriginalAspect");
          const originalFovY = cameraComponent.getTagValue("OriginalFovY");
          glTF2Camera = {
            name: cameraComponent.entity.uniqueName,
            type: "perspective",
            perspective: {
              aspectRatio: Is.exist(originalAspect) ? originalAspect : cameraComponent.aspect,
              yfov: Is.exist(originalFovY) ? MathUtil.degreeToRadian(originalFovY) : MathUtil.degreeToRadian(cameraComponent.fovy),
              znear: cameraComponent.zNear,
              zfar: cameraComponent.zFar
            }
          };
        } else if (cameraComponent.type === CameraType.Orthographic) {
          const originalXMag = cameraComponent.getTagValue("OriginalXMag");
          const originalYMag = cameraComponent.getTagValue("OriginalYMag");
          glTF2Camera = {
            name: cameraComponent.entity.uniqueName,
            type: "orthographic",
            orthographic: {
              xmag: Is.exist(originalXMag) ? originalXMag : cameraComponent.xMag,
              ymag: Is.exist(originalYMag) ? originalYMag : cameraComponent.yMag,
              znear: cameraComponent.zNear,
              zfar: cameraComponent.zFar
            }
          };
        }
        json.cameras.push(glTF2Camera);
        node.camera = json.cameras.length - 1;
        this.Uj.set(cameraComponent, node.camera);
      }
      this.lk(json, entity, node);
      this.mk(json, entity, node);
    }
    for (const nodeIndex of skinnedMeshNodeIndices) {
      const node = json.nodes[nodeIndex];
      const parentIdx = parentNodeIndices[nodeIndex];
      if (Is.exist(parentIdx)) {
        const parentNode = json.nodes[parentIdx];
        if (Is.exist(parentNode.children)) {
          parentNode.children = parentNode.children.filter((childIdx) => childIdx !== nodeIndex);
          if (parentNode.children.length === 0) {
            parentNode.children = void 0;
          }
        }
        parentNodeIndices[nodeIndex] = void 0;
      }
      const skinnedEntity = entities[nodeIndex];
      const worldMatrix = skinnedEntity.getSceneGraph().matrixInner;
      const worldTranslation = worldMatrix.getTranslate();
      const worldScale = worldMatrix.getScale();
      const worldQuaternion = Quaternion.normalize(Quaternion.fromMatrix(worldMatrix));
      node.translation = [worldTranslation.x, worldTranslation.y, worldTranslation.z];
      node.rotation = [
        Math.min(1, Math.max(-1, worldQuaternion.x)),
        Math.min(1, Math.max(-1, worldQuaternion.y)),
        Math.min(1, Math.max(-1, worldQuaternion.z)),
        Math.min(1, Math.max(-1, worldQuaternion.w))
      ];
      node.scale = [worldScale.x, worldScale.y, worldScale.z];
      if (!sceneNodeIndices.has(nodeIndex)) {
        scene.nodes.push(nodeIndex);
        sceneNodeIndices.add(nodeIndex);
      }
    }
    topLevelEntities.forEach((entity) => {
      const idx = entities.indexOf(entity);
      if (idx >= 0 && !sceneNodeIndices.has(idx)) {
        scene.nodes.push(idx);
        sceneNodeIndices.add(idx);
      }
    });
  }
  static lk(json, entity, node) {
    var _a, _b;
    const lightComponent = (_a = entity.tryToGetLight) == null ? void 0 : _a.call(entity);
    if (Is.not.exist(lightComponent) || lightComponent.enable !== true) {
      return;
    }
    if (lightComponent.type === LightType.Ambient) {
      this.nk(lightComponent, node);
      return;
    }
    let lightType;
    if (lightComponent.type === LightType.Point) {
      lightType = "point";
    } else if (lightComponent.type === LightType.Directional) {
      lightType = "directional";
    } else if (lightComponent.type === LightType.Spot) {
      lightType = "spot";
    }
    if (Is.not.exist(lightType)) {
      return;
    }
    const color = lightComponent.color;
    const colorArray = [
      Number.isFinite(color.x) ? color.x : 1,
      Number.isFinite(color.y) ? color.y : 1,
      Number.isFinite(color.z) ? color.z : 1
    ];
    const gltfLight = {
      type: lightType,
      color: colorArray
    };
    if (Is.exist(entity.uniqueName) && entity.uniqueName.length > 0) {
      gltfLight.name = entity.uniqueName;
    }
    const intensity = lightComponent.intensity;
    if (Number.isFinite(intensity)) {
      gltfLight.intensity = intensity;
    }
    if (lightType !== "directional") {
      const range = lightComponent.range;
      if (Number.isFinite(range) && range > 0) {
        gltfLight.range = range;
      }
    }
    if (lightType === "spot") {
      const outer = Number.isFinite(lightComponent.outerConeAngle) ? lightComponent.outerConeAngle : Math.PI / 4;
      const inner = Number.isFinite(lightComponent.innerConeAngle) ? lightComponent.innerConeAngle : 0;
      const clampedOuter = Math.max(0, Math.min(outer, Math.PI / 2));
      const clampedInner = Math.max(0, Math.min(inner, clampedOuter));
      gltfLight.spot = {
        innerConeAngle: clampedInner,
        outerConeAngle: clampedOuter
      };
    }
    const rhodoniteExtras = {
      castShadow: lightComponent.castShadow,
      pointLightShadowFarPlane: lightComponent.pointLightShadowFarPlane
    };
    if (!lightComponent.isShadowZNearForSpotLightAuto) {
      rhodoniteExtras.shadowZNearForSpotLight = lightComponent.shadowZNearForSpotLight;
    }
    gltfLight.extras = {
      ...(_b = gltfLight.extras) != null ? _b : {},
      rhodonite: rhodoniteExtras
    };
    const lightsExtension = this.ok(json);
    const lightIndex = lightsExtension.lights.length;
    lightsExtension.lights.push(gltfLight);
    this.Tj.set(lightComponent, lightIndex);
    this.Qj(json, "KHR_lights_punctual");
    if (Is.not.exist(node.extensions)) {
      node.extensions = {};
    }
    node.extensions.KHR_lights_punctual = {
      light: lightIndex
    };
  }
  /**
   * Exports an ambient light. KHR_lights_punctual has no ambient light type, so the light is stored in the
   * Rhodonite extras of the node (`node.extras.rhodonite.ambientLight`), which ModelConverter restores. Other
   * viewers see the node as an empty node.
   */
  static nk(lightComponent, node) {
    var _a, _b;
    const color = lightComponent.color;
    const ambientLight = {
      color: [
        Number.isFinite(color.x) ? color.x : 1,
        Number.isFinite(color.y) ? color.y : 1,
        Number.isFinite(color.z) ? color.z : 1
      ],
      intensity: Number.isFinite(lightComponent.intensity) ? lightComponent.intensity : 1
    };
    const extras = (_a = node.extras) != null ? _a : {};
    const rhodoniteExtras = (_b = extras.rhodonite) != null ? _b : {};
    node.extras = {
      ...extras,
      rhodonite: {
        ...rhodoniteExtras,
        ambientLight
      }
    };
  }
  static ok(json) {
    if (Is.not.exist(json.extensions)) {
      json.extensions = {};
    }
    const rootExtensions = json.extensions;
    if (Is.not.exist(rootExtensions.KHR_lights_punctual)) {
      rootExtensions.KHR_lights_punctual = {
        lights: []
      };
    }
    return rootExtensions.KHR_lights_punctual;
  }
  /**
   * Exports the graph of a RaymarchingComponent as a Rhodonite node extension.
   * The raymarching material is shared by every component and is rebuilt by the
   * editor from the graphs, so only the per-component graph is stored here.
   *
   * @param json - The output glTF JSON
   * @param entity - The entity to export
   * @param node - The glTF node of the entity
   */
  static mk(json, entity, node) {
    var _a, _b;
    const raymarchingComponent = (_a = entity.tryToGetRaymarching) == null ? void 0 : _a.call(entity);
    if (Is.not.exist(raymarchingComponent)) {
      return;
    }
    if (Is.not.exist(node.extensions)) {
      node.extensions = {};
    }
    node.extensions.RHODONITE_raymarching = {
      graph: (_b = raymarchingComponent.rrnJson) != null ? _b : null,
      sdfShapeType: raymarchingComponent.sdfShapeType.index,
      isPickable: raymarchingComponent.isPickable,
      castShadow: raymarchingComponent.castShadow
    };
    this.Qj(json, "RHODONITE_raymarching");
  }
  static Qj(json, extensionName) {
    if (json.extensionsUsed.indexOf(extensionName) === -1) {
      json.extensionsUsed.push(extensionName);
    }
  }
  static Xj(rnMaterial, materialIndex) {
    if (Is.not.exist(rnMaterial)) {
      return;
    }
    let indices = this.Rj.get(rnMaterial);
    if (Is.not.exist(indices)) {
      indices = [];
      this.Rj.set(rnMaterial, indices);
    }
    indices.push(materialIndex);
  }
  static Sj(trackName, pointer) {
    let exportedPointers = this.Vj.get(trackName);
    if (Is.not.exist(exportedPointers)) {
      exportedPointers = /* @__PURE__ */ new Set();
      this.Vj.set(trackName, exportedPointers);
    }
    if (exportedPointers.has(pointer)) {
      return false;
    }
    exportedPointers.add(pointer);
    return true;
  }
  static kk(json, channel, trackName) {
    const pathName = channel.target.pathName;
    if (typeof pathName !== "string") {
      return void 0;
    }
    if (isRuntimeOnlyAnimationPath(pathName)) {
      return null;
    }
    if (pathName.startsWith("material/")) {
      const semantic = pathName.substring("material/".length);
      return this.pk(json, channel, semantic, trackName);
    }
    if (pathName.startsWith("light_")) {
      return this.qk(json, channel, pathName, trackName);
    }
    if (pathName.startsWith("camera_")) {
      return this.rk(json, channel, pathName, trackName);
    }
    if (pathName === "visibility") {
      return this.sk(json, channel, trackName);
    }
    return void 0;
  }
  static sk(json, channel, trackName) {
    var _a;
    const nodeIndex = channel.target.entity.gltfNodeIndex;
    if (Is.not.exist(nodeIndex)) {
      return null;
    }
    const node = (_a = json.nodes) == null ? void 0 : _a[nodeIndex];
    if (Is.not.exist(node)) {
      return null;
    }
    const localVisible = channel.target.entity.getTagValue(TagKhrNodeVisibilityVisible);
    if (Is.not.exist(node.extensions)) {
      node.extensions = {};
    }
    node.extensions.KHR_node_visibility = {
      visible: typeof localVisible === "boolean" ? localVisible : channel.target.entity.getSceneGraph().isVisible
    };
    const pointer = `/nodes/${nodeIndex}/extensions/KHR_node_visibility/visible`;
    if (!this.Sj(trackName, pointer)) {
      return null;
    }
    this.Qj(json, "KHR_animation_pointer");
    this.Qj(json, "KHR_node_visibility");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static pk(json, channel, semantic, trackName) {
    const indices = this.tk(semantic, channel.animatedValue);
    if (indices.length === 0) {
      this.Yj(semantic, true);
      return null;
    }
    const pointerSuffix = this.uk(semantic);
    if (Is.not.exist(pointerSuffix)) {
      this.Yj(semantic, false);
      return null;
    }
    this.Qj(json, "KHR_animation_pointer");
    const targets = [];
    for (const materialIndex of indices) {
      const pointer = `/materials/${materialIndex}${pointerSuffix}`;
      if (!this.Sj(trackName, pointer)) {
        continue;
      }
      targets.push({
        path: "pointer",
        extensions: {
          KHR_animation_pointer: {
            pointer
          }
        }
      });
    }
    return targets.length > 0 ? targets : null;
  }
  static tk(semantic, animatedValue) {
    const indices = [];
    for (const [rnMaterial, gltfIndices] of this.Rj.entries()) {
      const parameter = rnMaterial.getParameter(semantic);
      if (parameter === animatedValue) {
        indices.push(...gltfIndices);
      }
    }
    return Array.from(new Set(indices));
  }
  static qk(json, channel, pathName, trackName) {
    var _a, _b;
    const lightComponent = (_b = (_a = channel.target.entity).tryToGetLight) == null ? void 0 : _b.call(_a);
    if (Is.not.exist(lightComponent)) {
      return null;
    }
    const lightIndex = this.Tj.get(lightComponent);
    if (Is.not.exist(lightIndex)) {
      return null;
    }
    const suffix = LIGHT_POINTER_SUFFIX_MAP[pathName];
    if (Is.not.exist(suffix)) {
      return null;
    }
    const pointer = `/extensions/KHR_lights_punctual/lights/${lightIndex}${suffix}`;
    if (!this.Sj(trackName, pointer)) {
      return null;
    }
    this.Qj(json, "KHR_animation_pointer");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static rk(json, channel, pathName, trackName) {
    var _a, _b;
    const cameraComponent = (_b = (_a = channel.target.entity).tryToGetCamera) == null ? void 0 : _b.call(_a);
    if (Is.not.exist(cameraComponent)) {
      return null;
    }
    const cameraIndex = this.Uj.get(cameraComponent);
    if (Is.not.exist(cameraIndex)) {
      return null;
    }
    const suffix = this.vk(pathName, cameraComponent);
    if (Is.not.exist(suffix)) {
      return null;
    }
    const pointer = `/cameras/${cameraIndex}${suffix}`;
    if (!this.Sj(trackName, pointer)) {
      return null;
    }
    this.Qj(json, "KHR_animation_pointer");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static uk(semantic) {
    const direct = MATERIAL_POINTER_SUFFIX_MAP[semantic];
    if (Is.exist(direct)) {
      return direct;
    }
    const transformMatch = semantic.match(/^(.*)Transform(Offset|Scale|Rotation)$/);
    if (transformMatch) {
      const textureName = transformMatch[1];
      const transformType = transformMatch[2];
      const texturePath = MATERIAL_TEXTURE_PATHS[textureName];
      if (Is.not.exist(texturePath)) {
        return void 0;
      }
      const property = transformType.toLowerCase();
      return `${texturePath}/extensions/KHR_texture_transform/${property}`;
    }
    return void 0;
  }
  static Yj(semantic, missingMaterial) {
    if (this.Wj.has(semantic)) {
      return;
    }
    this.Wj.add(semantic);
    if (missingMaterial) {
      Logger.default.warn(`KHR_animation_pointer: No material parameter found for semantic "${semantic}".`);
    } else {
      Logger.default.warn(`KHR_animation_pointer: Unsupported material semantic "${semantic}". Animation skipped.`);
    }
  }
  static vk(pathName, cameraComponent) {
    const type = cameraComponent.type;
    switch (pathName) {
      case "camera_znear":
        return type === CameraType.Perspective ? "/perspective/znear" : "/orthographic/znear";
      case "camera_zfar":
        return type === CameraType.Perspective ? "/perspective/zfar" : "/orthographic/zfar";
      case "camera_fovy":
        return type === CameraType.Perspective ? "/perspective/yfov" : void 0;
      case "camera_xmag":
        return type === CameraType.Orthographic ? "/orthographic/xmag" : void 0;
      case "camera_ymag":
        return type === CameraType.Orthographic ? "/orthographic/ymag" : void 0;
      default:
        return void 0;
    }
  }
  /**
   * Creates glTF2 materials and textures from Rhodonite materials.
   *
   * Processes all materials used by mesh entities, converting Rhodonite material
   * properties to glTF2 PBR format. Handles texture extraction, optimization,
   * and proper format conversion including support for various material extensions.
   *
   * @param json - The glTF2 JSON document to populate with materials
   * @param entities - Mesh entities containing materials to convert
   * @param option - Export options affecting material processing
   * @returns Promise that resolves when all materials and textures are processed
   */
  static async ek(json, entities, option) {
    let countMesh = 0;
    const promises = [];
    const variantNameToIndex = /* @__PURE__ */ new Map();
    json.extras.bufferViewByteLengthAccumulatedArray.push(0);
    const bufferIdx = json.extras.bufferViewByteLengthAccumulatedArray.length - 1;
    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const meshComponent = entity.tryToGetMesh();
      if (meshComponent == null ? void 0 : meshComponent.mesh) {
        const gltf2Mesh = json.meshes[countMesh++];
        await this.wk(
          json,
          meshComponent.mesh,
          gltf2Mesh,
          promises,
          bufferIdx,
          option,
          variantNameToIndex
        );
      }
    }
    return Promise.all(promises);
  }
  static async wk(json, mesh, gltf2Mesh, promises, bufferIdx, option, variantNameToIndex) {
    const primitiveCount = mesh.getPrimitiveNumber();
    for (let j = 0; j < primitiveCount; j++) {
      const rnPrimitive = mesh.getPrimitiveAt(j);
      const primitive = gltf2Mesh.primitives[j];
      const rnMaterial = rnPrimitive.material;
      const material = await this.Zj(json, rnMaterial, promises, bufferIdx, option);
      const materialIndex = json.materials.length;
      json.materials.push(material);
      primitive.material = materialIndex;
      this.Xj(rnMaterial, materialIndex);
      __pruneUnusedVertexAttributes(primitive, material);
      await this.xk(
        json,
        rnPrimitive,
        primitive,
        promises,
        bufferIdx,
        option,
        variantNameToIndex,
        materialIndex
      );
    }
  }
  static async xk(json, rnPrimitive, primitive, promises, bufferIdx, option, variantNameToIndex, baseMaterialIndex) {
    var _a;
    const variantNames = rnPrimitive.getVariantNames();
    if (variantNames.length === 0) {
      return;
    }
    const mappings = [];
    for (const variantName of variantNames) {
      if (Is.not.exist(variantName) || variantName.length === 0) {
        continue;
      }
      const variantMaterial = rnPrimitive.getVariantMaterial(variantName);
      if (variantMaterial == null) {
        continue;
      }
      let materialIndex = baseMaterialIndex;
      if (variantMaterial !== rnPrimitive.material) {
        const gltfVariantMaterial = await this.Zj(
          json,
          variantMaterial,
          promises,
          bufferIdx,
          option
        );
        materialIndex = json.materials.length;
        json.materials.push(gltfVariantMaterial);
        this.Xj(variantMaterial, materialIndex);
      }
      const variantIndex = this.yk(json, variantName, variantNameToIndex);
      mappings.push({
        material: materialIndex,
        variants: [variantIndex]
      });
    }
    if (mappings.length === 0) {
      return;
    }
    primitive.extensions = (_a = primitive.extensions) != null ? _a : {};
    const primitiveExtensions = primitive.extensions;
    if (Is.exist(primitiveExtensions.KHR_materials_variants)) {
      primitiveExtensions.KHR_materials_variants.mappings.push(...mappings);
    } else {
      primitiveExtensions.KHR_materials_variants = {
        mappings
      };
    }
    this.Qj(json, "KHR_materials_variants");
  }
  static yk(json, variantName, variantNameToIndex) {
    let variantIndex = variantNameToIndex.get(variantName);
    if (variantIndex !== void 0) {
      return variantIndex;
    }
    const materialVariantsExtension = this.zk(json);
    variantIndex = materialVariantsExtension.variants.length;
    materialVariantsExtension.variants.push({
      name: variantName
    });
    variantNameToIndex.set(variantName, variantIndex);
    return variantIndex;
  }
  static zk(json) {
    if (Is.not.exist(json.extensions)) {
      json.extensions = {};
    }
    const rootExtensions = json.extensions;
    if (Is.not.exist(rootExtensions.KHR_materials_variants)) {
      rootExtensions.KHR_materials_variants = {
        variants: []
      };
    }
    return rootExtensions.KHR_materials_variants;
  }
  static async Zj(json, rnMaterial, promises, bufferIdx, option) {
    const material = {
      pbrMetallicRoughness: {
        metallicFactor: 1,
        roughnessFactor: 1
      }
    };
    if (Is.exist(rnMaterial)) {
      if (rnMaterial.isNodeBasedMaterial && rnMaterial.shaderNodeJson != null) {
        await this.Ak(material, rnMaterial, json, promises, bufferIdx, option);
      } else {
        await this.Bk(material, rnMaterial, json, promises, bufferIdx, option);
      }
    }
    return material;
  }
  /**
   * Sets up the RHODONITE_materials_node extension for node-based materials.
   *
   * @param material - The glTF material to add the extension to
   * @param rnMaterial - The Rhodonite material containing node-based shader data
   * @param json - The glTF JSON document
   * @param promises - Array to collect async operations
   * @param bufferIdx - The buffer index for texture data
   * @param option - Export options
   */
  static async Ak(material, rnMaterial, json, promises, bufferIdx, option) {
    var _a;
    const EXTENSION_NAME = "RHODONITE_materials_node";
    if (!material.extensions) {
      material.extensions = {};
    }
    const rmnFileName = (_a = rnMaterial.shaderNodeFileName) != null ? _a : `${rnMaterial.materialTypeName}_${rnMaterial.materialUID}.rmn`;
    const extensionData = {
      uri: `./${rmnFileName}`
    };
    if (rnMaterial.shaderNodeUniforms != null) {
      extensionData.uniforms = { ...rnMaterial.shaderNodeUniforms };
    }
    const textureUniforms = await this._j(
      rnMaterial,
      json,
      promises,
      bufferIdx,
      option
    );
    if (Object.keys(textureUniforms).length > 0) {
      if (!extensionData.uniforms) {
        extensionData.uniforms = {};
      }
      Object.assign(extensionData.uniforms, textureUniforms);
    }
    material.extensions[EXTENSION_NAME] = extensionData;
    this.Qj(json, EXTENSION_NAME);
  }
  /**
   * Processes texture parameters from a node-based material and exports them to glTF format.
   *
   * @param rnMaterial - The Rhodonite material containing texture parameters
   * @param json - The glTF JSON document
   * @param promises - Array to collect async operations
   * @param bufferIdx - The buffer index for texture data
   * @param option - Export options
   * @returns Object mapping texture names to their glTF texture indices
   */
  static async _j(rnMaterial, json, promises, bufferIdx, option, semanticFilter = () => true) {
    const textureUniforms = {};
    const existedImages = [];
    const processSampler = (rnSampler) => {
      const gltf2TextureSampler = {
        magFilter: rnSampler != null ? rnSampler.magFilter.index : TextureParameter.Linear.index,
        minFilter: rnSampler != null ? rnSampler.minFilter.index : TextureParameter.Linear.index,
        wrapS: rnSampler != null ? rnSampler.wrapS.index : TextureParameter.TextureWrapS.index,
        wrapT: rnSampler != null ? rnSampler.wrapT.index : TextureParameter.TextureWrapT.index
      };
      let samplerIdx = json.samplers.findIndex((sampler) => {
        return isSameGlTF2TextureSampler(gltf2TextureSampler, sampler);
      });
      if (samplerIdx === -1) {
        json.samplers.push(gltf2TextureSampler);
        samplerIdx = json.samplers.length - 1;
      }
      return samplerIdx;
    };
    const processImage = (rnTexture) => {
      var _a;
      let imageIndex = json.images.length;
      let match = false;
      for (let k = 0; k < json.images.length; k++) {
        const image = json.images[k];
        const existingTextureUid = (_a = image.extras) == null ? void 0 : _a.rnTextureUID;
        if (Is.exist(existingTextureUid) && existingTextureUid === rnTexture.textureUID) {
          imageIndex = k;
          match = true;
        }
      }
      if (!match) {
        const glTF2ImageEx = {
          uri: rnTexture.name,
          // GLB exports drop the uri, so keep the texture name for the importer.
          name: rnTexture.name || void 0,
          extras: {
            rnTextureUID: rnTexture.textureUID
          }
        };
        if (existedImages.indexOf(rnTexture.name) !== -1) {
          glTF2ImageEx.uri += `_${rnTexture.textureUID}`;
        }
        existedImages.push(glTF2ImageEx.uri);
        if (Is.not.exist(glTF2ImageEx.uri.match(/\.(png)/))) {
          glTF2ImageEx.uri += ".png";
        }
        const htmlCanvasElement = rnTexture.htmlCanvasElement;
        if (htmlCanvasElement) {
          const promise = new Promise(
            (resolve, rejected) => {
              htmlCanvasElement.toBlob((blob) => {
                if (Is.exist(blob)) {
                  handleTextureImage(json, bufferIdx, blob, option, glTF2ImageEx, resolve, rejected, GLTF2_EXPORT_GLTF);
                } else {
                  throw Error("canvas to blob error!");
                }
              });
            }
          );
          promises.push(promise);
        }
        json.images.push(glTF2ImageEx);
      }
      return imageIndex;
    };
    const processTexture = (rnTexture, rnSampler) => {
      if (!rnTexture) {
        return void 0;
      }
      if (!rnTexture.isTextureReady || rnTexture.isDummyTexture || rnTexture.width < 1 || rnTexture.height < 1) {
        return void 0;
      }
      const samplerIdx = processSampler(rnSampler);
      const imageIndex = processImage(rnTexture);
      const gltf2Texture = {
        sampler: samplerIdx,
        source: imageIndex
      };
      let textureIdx = json.textures.findIndex(
        (t) => t.sampler === gltf2Texture.sampler && t.source === gltf2Texture.source
      );
      if (textureIdx === -1) {
        json.textures.push(gltf2Texture);
        textureIdx = json.textures.length - 1;
      }
      return textureIdx;
    };
    const fieldsInfo = rnMaterial.fieldsInfoArray;
    for (const info of fieldsInfo) {
      const compositionType = info.compositionType;
      if (!semanticFilter(info.semantic)) {
        continue;
      }
      if (compositionType.index === 7 || // Texture2D
      compositionType.index === 8 || // TextureCube
      compositionType.index === 16 || // Texture2DShadow
      compositionType.index === 17 || // Texture2DRect
      compositionType.index === 18) {
        const textureParam = rnMaterial.getTextureParameter(info.semantic);
        if (textureParam && Array.isArray(textureParam) && textureParam.length >= 2) {
          const texture = textureParam[1];
          const sampler = textureParam[2];
          if (texture && !texture.isDummyTexture) {
            const textureIdx = processTexture(texture, sampler);
            if (textureIdx != null) {
              textureUniforms[info.semantic] = { index: textureIdx };
            }
          }
        }
      }
    }
    return textureUniforms;
  }
  /**
   * Exports the user-assigned textures of the shared raymarching material.
   *
   * The raymarching material is shared by every raymarching component, so its texture parameters
   * live at the glTF root instead of the per-node RHODONITE_raymarching extension. The images are
   * written into the standard glTF images/textures/samplers arrays, and the extension maps each
   * shader semantic to its texture index. Only textures declared by Texture2D nodes in the
   * material's graph are exported; engine-managed textures (IBL, shadow maps, the sheen LUT and
   * the transmission back buffer) are not.
   *
   * @param json - The output glTF JSON
   * @param option - Export options, including the raymarching material to export
   */
  static async fk(json, option) {
    const componentMaterials = option.raymarchingComponentMaterials;
    if (componentMaterials != null && componentMaterials.length > 0) {
      await this.Ck(json, componentMaterials, option);
      return;
    }
    const raymarchingMaterial = option.raymarchingMaterial;
    if (raymarchingMaterial == null) {
      return;
    }
    const textures = await this.$j(json, raymarchingMaterial, option);
    if (textures == null) {
      return;
    }
    if (Is.not.exist(json.extensions)) {
      json.extensions = {};
    }
    json.extensions.RHODONITE_raymarching_materials = {
      textures
    };
    this.Qj(json, "RHODONITE_raymarching_materials");
  }
  /**
   * Exports each component's raymarching textures into its `RHODONITE_raymarching` node
   * extension.
   *
   * The node index of an entity is assigned by {@link __createNodes}, so this runs after the
   * nodes are written. Texture indices refer to the shared glTF `textures` array, and images
   * are deduplicated by the normal texture processing.
   *
   * @param json - The output glTF JSON
   * @param componentMaterials - The per-component materials to export
   * @param option - Export options
   */
  static async Ck(json, componentMaterials, option) {
    var _a;
    for (const { entity, material } of componentMaterials) {
      const nodeIndex = entity.gltfNodeIndex;
      if (nodeIndex == null) {
        continue;
      }
      const node = (_a = json.nodes) == null ? void 0 : _a[nodeIndex];
      if (node == null) {
        continue;
      }
      const textures = await this.$j(json, material, option);
      if (textures == null) {
        continue;
      }
      if (Is.not.exist(node.extensions)) {
        node.extensions = {};
      }
      const extensions = node.extensions;
      let raymarchingExtension = extensions.RHODONITE_raymarching;
      if (raymarchingExtension == null) {
        raymarchingExtension = {};
        extensions.RHODONITE_raymarching = raymarchingExtension;
      }
      raymarchingExtension.textures = textures;
      this.Qj(json, "RHODONITE_raymarching");
    }
  }
  /**
   * Exports the user-assigned Texture2D parameters of a raymarching material.
   *
   * Only textures declared by Texture2D nodes in the graph are user-authored. The material
   * also carries engine-managed textures (IBL, shadows, the sheen LUT, the transmission back
   * buffer), and exporting those would embed environment/shadow data into the scene.
   *
   * @param json - The output glTF JSON
   * @param material - The material whose textures are exported
   * @param option - Export options
   * @returns The semantic to texture-index map, or undefined when the material has none
   */
  static async $j(json, material, option) {
    var _a, _b, _c;
    const shaderNodeJson = material.shaderNodeJson;
    const userTextureSemantics = /* @__PURE__ */ new Set();
    for (const node of (_a = shaderNodeJson == null ? void 0 : shaderNodeJson.nodes) != null ? _a : []) {
      if (node.name === "Texture2D") {
        const semantic = (_c = (_b = node.controls) == null ? void 0 : _b.name) == null ? void 0 : _c.value;
        if (typeof semantic === "string" && semantic.length > 0) {
          userTextureSemantics.add(semantic);
        }
      }
    }
    if (userTextureSemantics.size === 0) {
      return void 0;
    }
    const promises = [];
    json.extras.bufferViewByteLengthAccumulatedArray.push(0);
    const bufferIdx = json.extras.bufferViewByteLengthAccumulatedArray.length - 1;
    const textures = await this._j(
      material,
      json,
      promises,
      bufferIdx,
      option,
      (semantic) => userTextureSemantics.has(semantic)
    );
    await Promise.all(promises);
    return Object.keys(textures).length > 0 ? textures : void 0;
  }
  static async Bk(material, rnMaterial, json, promises, bufferIdx, option) {
    const existedImages = [];
    const processSampler = (rnSampler) => {
      const gltf2TextureSampler = {
        magFilter: rnSampler != null ? rnSampler.magFilter.index : TextureParameter.Linear.index,
        minFilter: rnSampler != null ? rnSampler.minFilter.index : TextureParameter.Linear.index,
        wrapS: rnSampler != null ? rnSampler.wrapS.index : TextureParameter.TextureWrapS.index,
        wrapT: rnSampler != null ? rnSampler.wrapT.index : TextureParameter.TextureWrapT.index
      };
      let samplerIdx = json.samplers.findIndex((sampler) => {
        return isSameGlTF2TextureSampler(gltf2TextureSampler, sampler);
      });
      if (samplerIdx === -1) {
        json.samplers.push(gltf2TextureSampler);
        samplerIdx = json.samplers.length - 1;
      }
      return samplerIdx;
    };
    const processImage = (rnTexture) => {
      var _a;
      let imageIndex = json.images.length;
      let match = false;
      for (let k = 0; k < json.images.length; k++) {
        const image = json.images[k];
        const existingTextureUid = (_a = image.extras) == null ? void 0 : _a.rnTextureUID;
        if (Is.exist(existingTextureUid) && existingTextureUid === rnTexture.textureUID) {
          imageIndex = k;
          match = true;
        }
      }
      if (!match) {
        const glTF2ImageEx = {
          uri: rnTexture.name,
          // GLB exports drop the uri, so keep the texture name for the importer.
          name: rnTexture.name || void 0,
          extras: {
            rnTextureUID: rnTexture.textureUID
          }
        };
        if (existedImages.indexOf(rnTexture.name) !== -1) {
          glTF2ImageEx.uri += `_${rnTexture.textureUID}`;
        }
        existedImages.push(glTF2ImageEx.uri);
        if (Is.not.exist(glTF2ImageEx.uri.match(/\.(png)/))) {
          glTF2ImageEx.uri += ".png";
        }
        const htmlCanvasElement = rnTexture.htmlCanvasElement;
        if (htmlCanvasElement) {
          const promise = new Promise(
            (resolve, rejected) => {
              htmlCanvasElement.toBlob((blob) => {
                if (Is.exist(blob)) {
                  handleTextureImage(json, bufferIdx, blob, option, glTF2ImageEx, resolve, rejected, GLTF2_EXPORT_GLTF);
                } else {
                  throw Error("canvas to blob error!");
                }
              });
            }
          );
          promises.push(promise);
        }
        json.images.push(glTF2ImageEx);
      }
      return imageIndex;
    };
    const processTexture = (rnTexture, rnSampler) => {
      const texture = rnTexture;
      if (!texture) {
        return void 0;
      }
      if (!texture.isTextureReady || texture.isDummyTexture || texture.width < 1 || texture.height < 1) {
        return void 0;
      }
      const samplerIdx = processSampler(rnSampler);
      const imageIndex = processImage(texture);
      const gltf2Texture = {
        sampler: samplerIdx,
        source: imageIndex
      };
      const textureIdx = json.textures.indexOf(gltf2Texture);
      if (textureIdx === -1) {
        json.textures.push(gltf2Texture);
      }
      return json.textures.indexOf(gltf2Texture);
    };
    this.Dk(json, material, rnMaterial, processTexture);
  }
  static Dk(json, material, rnMaterial, processTexture) {
    const ensureExtensionUsed = (extensionName) => {
      if (json.extensionsUsed.indexOf(extensionName) === -1) {
        json.extensionsUsed.push(extensionName);
      }
    };
    const coerceNumber = (value) => {
      if (Is.not.exist(value)) {
        return void 0;
      }
      if (typeof value === "number") {
        return value;
      }
      if (Array.isArray(value)) {
        return value.length > 0 ? value[0] : void 0;
      }
      if (typeof value === "object") {
        if (typeof value.x === "number" && typeof value.y === "undefined") {
          return value.x;
        }
        if (ArrayBuffer.isView(value)) {
          const view = value;
          if (isNumericArrayBufferView(view) && view.length > 0) {
            return view[0];
          }
        }
        const internal = value._v;
        if (ArrayBuffer.isView(internal)) {
          const view = internal;
          if (isNumericArrayBufferView(view) && view.length > 0) {
            return view[0];
          }
        }
        if (Array.isArray(internal)) {
          return internal.length > 0 ? internal[0] : void 0;
        }
      }
      return void 0;
    };
    const coerceVec2 = (value) => {
      if (Is.not.exist(value)) {
        return void 0;
      }
      if (Array.isArray(value)) {
        if (value.length >= 2) {
          return [value[0], value[1]];
        }
        if (value.length === 1) {
          return [value[0], value[0]];
        }
      }
      if (typeof value === "object") {
        if (typeof value.x === "number" && typeof value.y === "number") {
          return [value.x, value.y];
        }
        const internal = value._v;
        if (ArrayBuffer.isView(internal)) {
          const view = internal;
          if (isNumericArrayBufferView(view) && view.length >= 2) {
            return [view[0], view[1]];
          }
        }
        if (Array.isArray(internal) && internal.length >= 2) {
          return [internal[0], internal[1]];
        }
        if (ArrayBuffer.isView(value)) {
          const view = value;
          if (isNumericArrayBufferView(view) && view.length >= 2) {
            return [view[0], view[1]];
          }
        }
      }
      return void 0;
    };
    const coerceVec3 = (value) => {
      if (Is.not.exist(value)) {
        return void 0;
      }
      if (Array.isArray(value)) {
        if (value.length >= 3) {
          return [value[0], value[1], value[2]];
        }
        if (value.length === 2) {
          return [value[0], value[1], value[1]];
        }
        if (value.length === 1) {
          return [value[0], value[0], value[0]];
        }
      }
      if (typeof value === "object") {
        if (typeof value.x === "number" && typeof value.y === "number" && typeof value.z === "number") {
          return [value.x, value.y, value.z];
        }
        const internal = value._v;
        if (ArrayBuffer.isView(internal)) {
          const view = internal;
          if (isNumericArrayBufferView(view) && view.length >= 3) {
            return [view[0], view[1], view[2]];
          }
        }
        if (Array.isArray(internal) && internal.length >= 3) {
          return [internal[0], internal[1], internal[2]];
        }
        if (ArrayBuffer.isView(value)) {
          const view = value;
          if (isNumericArrayBufferView(view) && view.length >= 3) {
            return [view[0], view[1], view[2]];
          }
        }
      }
      return void 0;
    };
    const applyTexture = (paramName, options) => {
      var _a;
      const textureParam = rnMaterial.getTextureParameter(paramName);
      if (Is.not.exist(textureParam)) {
        return;
      }
      const rnTexture = textureParam[1];
      const rnSampler = textureParam[2];
      const textureIndex = processTexture(rnTexture, rnSampler);
      if (textureIndex == null) {
        return;
      }
      const info = {
        index: textureIndex
      };
      if (Is.exist(options.texCoordParam)) {
        const texCoordValue = coerceNumber(rnMaterial.getParameter(options.texCoordParam));
        if (Is.exist(texCoordValue)) {
          info.texCoord = texCoordValue;
        }
      }
      if (Is.exist(options.scaleParam)) {
        const scaleValue = coerceNumber(rnMaterial.getParameter(options.scaleParam));
        if (Is.exist(scaleValue)) {
          info.scale = scaleValue;
        }
      }
      if (Is.exist(options.strengthParam)) {
        const strengthValue = coerceNumber(rnMaterial.getParameter(options.strengthParam));
        if (Is.exist(strengthValue)) {
          info.strength = strengthValue;
        }
      }
      if (Is.exist(options.transform)) {
        const scale = Is.exist(options.transform.scale) ? coerceVec2(rnMaterial.getParameter(options.transform.scale)) : void 0;
        const offset = Is.exist(options.transform.offset) ? coerceVec2(rnMaterial.getParameter(options.transform.offset)) : void 0;
        const rotation = Is.exist(options.transform.rotation) ? coerceNumber(rnMaterial.getParameter(options.transform.rotation)) : void 0;
        if (Is.exist(scale) || Is.exist(offset) || Is.exist(rotation)) {
          const transform = {};
          if (Is.exist(scale)) {
            transform.scale = scale;
          }
          if (Is.exist(offset)) {
            transform.offset = offset;
          }
          if (Is.exist(rotation)) {
            transform.rotation = rotation;
          }
          if (Object.keys(transform).length > 0) {
            info.extensions = (_a = info.extensions) != null ? _a : {};
            info.extensions.KHR_texture_transform = transform;
            ensureExtensionUsed("KHR_texture_transform");
          }
        }
      }
      options.onAssign(info);
    };
    const isUnlitMaterial = Is.false(rnMaterial.isLighting);
    __outputBaseMaterialInfo(rnMaterial, applyTexture, material, json, {
      skipAdditionalTextures: isUnlitMaterial
    });
    if (isUnlitMaterial) {
      return;
    }
    __outputKhrMaterialsEmissiveStrengthInfo(ensureExtensionUsed, coerceNumber, rnMaterial, material);
    __outputKhrMaterialsDiffuseTransmissionInfo(
      ensureExtensionUsed,
      coerceNumber,
      coerceVec3,
      rnMaterial,
      applyTexture,
      material
    );
    __outputKhrMaterialsTransmissionInfo(ensureExtensionUsed, coerceNumber, rnMaterial, applyTexture, material);
    __outputKhrMaterialsVolumeInfo(ensureExtensionUsed, coerceNumber, coerceVec3, rnMaterial, applyTexture, material);
    __outputKhrMaterialsDispersionInfo(ensureExtensionUsed, coerceNumber, rnMaterial, material);
    __outputKhrMaterialsIorInfo(ensureExtensionUsed, coerceNumber, rnMaterial, material);
    __outputKhrMaterialsIridescenceInfo(ensureExtensionUsed, coerceNumber, rnMaterial, applyTexture, material);
    __outputKhrMaterialsClearcoatInfo(ensureExtensionUsed, coerceNumber, rnMaterial, applyTexture, material);
    __outputKhrMaterialsSheenInfo(ensureExtensionUsed, coerceNumber, coerceVec3, rnMaterial, applyTexture, material);
    __outputKhrMaterialsSpecularInfo(ensureExtensionUsed, coerceNumber, coerceVec3, rnMaterial, applyTexture, material);
    __outputKhrMaterialsAnisotropyInfo(
      ensureExtensionUsed,
      coerceNumber,
      coerceVec2,
      rnMaterial,
      applyTexture,
      material
    );
  }
  /**
   * Creates the binary buffer containing all mesh, animation, and texture data.
   *
   * Consolidates all buffer views into a single binary buffer with proper
   * alignment and padding according to glTF2 specification. Handles data
   * copying and memory layout optimization.
   *
   * @param json - The glTF2 JSON document containing buffer view definitions
   * @returns ArrayBuffer containing the consolidated binary data
   */
  static hk(json) {
    if (Is.undefined(json.accessors) || Is.undefined(json.bufferViews)) {
      return new ArrayBuffer(0);
    }
    const byteLengthOfUniteBuffer = json.bufferViews.reduce((sum, bufferView) => {
      var _a;
      const source = (_a = bufferView.extras) == null ? void 0 : _a.uint8Array;
      if (Is.not.exist(source)) {
        return sum + DataUtil.addPaddingBytes(bufferView.byteLength, 4);
      }
      return sum + DataUtil.addPaddingBytes(source.byteLength, 4);
    }, 0);
    if (byteLengthOfUniteBuffer > 0) {
      const buffer = json.buffers[0];
      buffer.byteLength = byteLengthOfUniteBuffer + DataUtil.calcPaddingBytes(byteLengthOfUniteBuffer, 4);
    }
    const arrayBuffer = new ArrayBuffer(json.buffers[0].byteLength);
    let lastCopiedByteLengthOfBufferView = 0;
    for (let i = 0; i < json.bufferViews.length; i++) {
      const bufferView = json.bufferViews[i];
      const uint8ArrayOfBufferView = bufferView.extras.uint8Array;
      bufferView.extras = void 0;
      const distByteOffset = lastCopiedByteLengthOfBufferView;
      DataUtil.copyArrayBufferWithPadding({
        src: uint8ArrayOfBufferView.buffer,
        dist: arrayBuffer,
        srcByteOffset: uint8ArrayOfBufferView.byteOffset,
        copyByteLength: uint8ArrayOfBufferView.byteLength,
        distByteOffset
      });
      lastCopiedByteLengthOfBufferView += DataUtil.addPaddingBytes(uint8ArrayOfBufferView.byteLength, 4);
      bufferView.byteOffset = distByteOffset;
      bufferView.buffer = 0;
    }
    return arrayBuffer;
  }
  /**
   * Initiates download of the exported glTF2 data as a .glb file.
   *
   * Creates a downloadable .glb file containing the complete glTF2 scene
   * in binary format. Uses browser download API to save the file locally.
   *
   * @param json - The glTF2 JSON document
   * @param filename - Base filename for the download
   * @param arraybuffer - Binary data buffer containing the .glb file
   */
  static ik(_json, filename, arraybuffer) {
    {
      const a = document.createElement("a");
      a.download = `${filename}.glb`;
      const blob = new Blob([arraybuffer], { type: "octet/stream" });
      const url = URL.createObjectURL(blob);
      a.href = url;
      const e = new MouseEvent("click");
      a.dispatchEvent(e);
    }
  }
  /**
   * Placeholder method for future glTF2 ArrayBuffer export functionality.
   *
   * This method is reserved for implementing glTF2 export that returns
   * an ArrayBuffer without triggering a download.
   */
  exportGlbAsArrayBuffer() {
  }
  /**
   * Initiates download of the exported glTF2 data as separate .gltf and .bin files.
   *
   * Creates downloadable .gltf (JSON) and .bin (binary) files representing
   * the complete glTF2 scene in text format with external binary references.
   *
   * @param json - The glTF2 JSON document
   * @param filename - Base filename for the downloads
   * @param arraybuffer - Binary data buffer for the .bin file
   */
  static jk(json, filename, arraybuffer) {
    {
      const a = document.createElement("a");
      a.download = `${filename}.gltf`;
      const str = JSON.stringify(json, null, 2);
      a.href = `data:application/octet-stream,${encodeURIComponent(str)}`;
      const e = new MouseEvent("click");
      a.dispatchEvent(e);
    }
    {
      const a = document.createElement("a");
      a.download = `${filename}.bin`;
      const blob = new Blob([arraybuffer], { type: "octet/stream" });
      const url = URL.createObjectURL(blob);
      a.href = url;
      const e = new MouseEvent("click");
      a.dispatchEvent(e);
    }
  }
};
Gltf2Exporter.Rj = /* @__PURE__ */ new Map();
Gltf2Exporter.Tj = /* @__PURE__ */ new Map();
Gltf2Exporter.Uj = /* @__PURE__ */ new Map();
Gltf2Exporter.Vj = /* @__PURE__ */ new Map();
Gltf2Exporter.Wj = /* @__PURE__ */ new Set();
var MATERIAL_POINTER_SUFFIX_MAP = {
  baseColorFactor: "/pbrMetallicRoughness/baseColorFactor",
  metallicFactor: "/pbrMetallicRoughness/metallicFactor",
  roughnessFactor: "/pbrMetallicRoughness/roughnessFactor",
  emissiveFactor: "/emissiveFactor",
  emissiveStrength: "/extensions/KHR_materials_emissive_strength/emissiveStrength",
  diffuseTransmissionFactor: "/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionFactor",
  diffuseTransmissionColorFactor: "/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionColorFactor",
  transmissionFactor: "/extensions/KHR_materials_transmission/transmissionFactor",
  thicknessFactor: "/extensions/KHR_materials_volume/thicknessFactor",
  attenuationDistance: "/extensions/KHR_materials_volume/attenuationDistance",
  attenuationColor: "/extensions/KHR_materials_volume/attenuationColor",
  dispersion: "/extensions/KHR_materials_dispersion/dispersion",
  ior: "/extensions/KHR_materials_ior/ior",
  iridescenceFactor: "/extensions/KHR_materials_iridescence/iridescenceFactor",
  iridescenceIor: "/extensions/KHR_materials_iridescence/iridescenceIor",
  iridescenceThicknessMinimum: "/extensions/KHR_materials_iridescence/iridescenceThicknessMinimum",
  iridescenceThicknessMaximum: "/extensions/KHR_materials_iridescence/iridescenceThicknessMaximum",
  clearcoatFactor: "/extensions/KHR_materials_clearcoat/clearcoatFactor",
  clearcoatRoughnessFactor: "/extensions/KHR_materials_clearcoat/clearcoatRoughnessFactor",
  clearcoatNormalScale: "/extensions/KHR_materials_clearcoat/clearcoatNormalTexture/scale",
  clearcoatNormalTextureScale: "/extensions/KHR_materials_clearcoat/clearcoatNormalTexture/scale",
  sheenColorFactor: "/extensions/KHR_materials_sheen/sheenColorFactor",
  sheenRoughnessFactor: "/extensions/KHR_materials_sheen/sheenRoughnessFactor",
  specularFactor: "/extensions/KHR_materials_specular/specularFactor",
  specularColorFactor: "/extensions/KHR_materials_specular/specularColorFactor",
  anisotropyStrength: "/extensions/KHR_materials_anisotropy/anisotropyStrength",
  anisotropyRotation: "/extensions/KHR_materials_anisotropy/anisotropyRotation",
  normalScale: "/normalTexture/scale",
  occlusionStrength: "/occlusionTexture/strength"
};
var MATERIAL_TEXTURE_PATHS = {
  baseColorTexture: "/pbrMetallicRoughness/baseColorTexture",
  metallicRoughnessTexture: "/pbrMetallicRoughness/metallicRoughnessTexture",
  normalTexture: "/normalTexture",
  occlusionTexture: "/occlusionTexture",
  emissiveTexture: "/emissiveTexture",
  diffuseTransmissionTexture: "/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionTexture",
  diffuseTransmissionColorTexture: "/extensions/KHR_materials_diffuse_transmission/diffuseTransmissionColorTexture",
  transmissionTexture: "/extensions/KHR_materials_transmission/transmissionTexture",
  thicknessTexture: "/extensions/KHR_materials_volume/thicknessTexture",
  clearcoatTexture: "/extensions/KHR_materials_clearcoat/clearcoatTexture",
  clearcoatRoughnessTexture: "/extensions/KHR_materials_clearcoat/clearcoatRoughnessTexture",
  clearcoatNormalTexture: "/extensions/KHR_materials_clearcoat/clearcoatNormalTexture",
  sheenColorTexture: "/extensions/KHR_materials_sheen/sheenColorTexture",
  sheenRoughnessTexture: "/extensions/KHR_materials_sheen/sheenRoughnessTexture",
  specularTexture: "/extensions/KHR_materials_specular/specularTexture",
  specularColorTexture: "/extensions/KHR_materials_specular/specularColorTexture",
  iridescenceTexture: "/extensions/KHR_materials_iridescence/iridescenceTexture",
  iridescenceThicknessTexture: "/extensions/KHR_materials_iridescence/iridescenceThicknessTexture",
  anisotropyTexture: "/extensions/KHR_materials_anisotropy/anisotropyTexture"
};
var LIGHT_POINTER_SUFFIX_MAP = {
  light_color: "/color",
  light_intensity: "/intensity",
  light_range: "/range",
  light_spot_innerConeAngle: "/spot/innerConeAngle",
  light_spot_outerConeAngle: "/spot/outerConeAngle"
};
export {
  GLTF2_EXPORT_DRACO,
  GLTF2_EXPORT_EMBEDDED,
  GLTF2_EXPORT_GLB,
  GLTF2_EXPORT_GLTF,
  GLTF2_EXPORT_NO_DOWNLOAD,
  Gltf2Exporter
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZXhwb3J0ZXIvR2x0ZjJFeHBvcnRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBBbmltYXRpb25DaGFubmVsLCBBbmltYXRpb25QYXRoTmFtZSB9IGZyb20gJy4uLy4uL3R5cGVzL0FuaW1hdGlvblR5cGVzJztcbmltcG9ydCB7XG4gIHR5cGUgR2x0ZjIsXG4gIHR5cGUgR2x0ZjJDYW1lcmEsXG4gIHR5cGUgR2x0ZjJNZXNoLFxuICB0eXBlIEdsdGYyTm9kZSxcbiAgdHlwZSBHbHRmMlRleHR1cmUsXG4gIHR5cGUgR2x0ZjJUZXh0dXJlU2FtcGxlcixcbiAgaXNTYW1lR2xURjJUZXh0dXJlU2FtcGxlcixcbiAgdHlwZSBLSFJfbGlnaHRzX3B1bmN0dWFsLFxuICB0eXBlIEtIUl9saWdodHNfcHVuY3R1YWxfTGlnaHQsXG4gIHR5cGUgS0hSX21hdGVyaWFsc192YXJpYW50cyxcbiAgdHlwZSBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzX1ByaW1pdGl2ZUV4dGVuc2lvbixcbiAgdHlwZSBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMsXG4gIFRhZ0tock5vZGVWaXNpYmlsaXR5RW5hYmxlZCxcbiAgVGFnS2hyTm9kZVZpc2liaWxpdHlWaXNpYmxlLFxufSBmcm9tICcuLi8uLi90eXBlcy9nbFRGMic7XG5pbXBvcnQgdHlwZSB7IEdsdGYyRXgsIEdsdGYySW1hZ2VFeCwgR2x0ZjJNYXRlcmlhbEV4IH0gZnJvbSAnLi4vLi4vdHlwZXMvZ2xURjJGb3JPdXRwdXQnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgVGFnIH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBDYW1lcmFUeXBlLCBMaWdodFR5cGUsIFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi9kZWZpbml0aW9ucyc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgSUFuaW1hdGlvbkVudGl0eSwgSU1lc2hFbnRpdHksIElTY2VuZUdyYXBoRW50aXR5LCBJU2tlbGV0YWxFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHR5cGUgeyBJQW5pbWF0ZWRWYWx1ZSB9IGZyb20gJy4uL21hdGgvSUFuaW1hdGVkVmFsdWUnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IFF1YXRlcm5pb24gfSBmcm9tICcuLi9tYXRoL1F1YXRlcm5pb24nO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgdHlwZSB7IEJ1ZmZlciB9IGZyb20gJy4uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXJWaWV3IH0gZnJvbSAnLi4vbWVtb3J5L0J1ZmZlclZpZXcnO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBBYnN0cmFjdFRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgdHlwZSB7IFRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9UZXh0dXJlJztcbmltcG9ydCB7IGNyZWF0ZUVmZmVrc2VlciB9IGZyb20gJy4vR2x0ZjJFeHBvcnRlckVmZmVrc2Vlcic7XG5pbXBvcnQge1xuICBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZBbmltYXRpb24sXG4gIF9fY3JlYXRlQnVmZmVyVmlld3NBbmRBY2Nlc3NvcnNPZk1lc2gsXG4gIF9fY3JlYXRlQnVmZmVyVmlld3NBbmRBY2Nlc3NvcnNPZlNraW4sXG4gIF9fZGVsZXRlRW1wdHlBcnJheXMsXG4gIF9fb3V0cHV0QmFzZU1hdGVyaWFsSW5mbyxcbiAgX19vdXRwdXRLaHJNYXRlcmlhbHNBbmlzb3Ryb3B5SW5mbyxcbiAgX19vdXRwdXRLaHJNYXRlcmlhbHNDbGVhcmNvYXRJbmZvLFxuICBfX291dHB1dEtock1hdGVyaWFsc0RpZmZ1c2VUcmFuc21pc3Npb25JbmZvLFxuICBfX291dHB1dEtock1hdGVyaWFsc0Rpc3BlcnNpb25JbmZvLFxuICBfX291dHB1dEtock1hdGVyaWFsc0VtaXNzaXZlU3RyZW5ndGhJbmZvLFxuICBfX291dHB1dEtock1hdGVyaWFsc0lvckluZm8sXG4gIF9fb3V0cHV0S2hyTWF0ZXJpYWxzSXJpZGVzY2VuY2VJbmZvLFxuICBfX291dHB1dEtock1hdGVyaWFsc1NoZWVuSW5mbyxcbiAgX19vdXRwdXRLaHJNYXRlcmlhbHNTcGVjdWxhckluZm8sXG4gIF9fb3V0cHV0S2hyTWF0ZXJpYWxzVHJhbnNtaXNzaW9uSW5mbyxcbiAgX19vdXRwdXRLaHJNYXRlcmlhbHNWb2x1bWVJbmZvLFxuICBfX3BydW5lVW51c2VkVmVydGV4QXR0cmlidXRlcyxcbiAgX19yZW1vdmVVbnVzZWRBY2Nlc3NvcnNBbmRCdWZmZXJWaWV3cyxcbiAgdHlwZSBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUsXG4gIHR5cGUgQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb24sXG4gIHR5cGUgQW5pbWF0aW9uRXhwb3J0T3B0aW9ucyxcbiAgZ2VuZXJhdGVHbGJBcnJheUJ1ZmZlcixcbiAgaGFuZGxlVGV4dHVyZUltYWdlLFxuICBpc051bWVyaWNBcnJheUJ1ZmZlclZpZXcsXG4gIGlzUnVudGltZU9ubHlBbmltYXRpb25QYXRoLFxufSBmcm9tICcuL0dsdGYyRXhwb3J0ZXJPcHMnO1xuXG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0dMVEYgPSAnZ2xURic7XG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0dMQiA9ICdnbFRGLUJpbmFyeSc7XG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0RSQUNPID0gJ2dsVEYtRHJhY28nO1xuZXhwb3J0IGNvbnN0IEdMVEYyX0VYUE9SVF9FTUJFRERFRCA9ICdnbFRGLUVtYmVkZGVkJztcbmV4cG9ydCBjb25zdCBHTFRGMl9FWFBPUlRfTk9fRE9XTkxPQUQgPSAnTm8tRG93bmxvYWQnO1xuXG4vKipcbiAqIGdsVEYyIEV4cG9ydCBUeXBlIGRlZmluaXRpb25zXG4gKi9cbmV4cG9ydCB0eXBlIEdsdGYyRXhwb3J0VHlwZSA9XG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9HTFRGXG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9HTEJcbiAgfCB0eXBlb2YgR0xURjJfRVhQT1JUX0RSQUNPXG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9FTUJFRERFRFxuICB8IHR5cGVvZiBHTFRGMl9FWFBPUlRfTk9fRE9XTkxPQUQ7XG5cbi8qKlxuICogQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciBnbFRGMiBleHBvcnQgcHJvY2Vzc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMge1xuICAvKiogVGFyZ2V0IGVudGl0aWVzIHRvIGV4cG9ydC4gSWYgc3BlY2lmaWVkLCBpbmNsdWRlcyB0aGVpciBkZXNjZW5kYW50cyBpbiB0aGUgb3V0cHV0ICovXG4gIGVudGl0aWVzPzogSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgLyoqIEV4cG9ydCBmb3JtYXQgdHlwZSAqL1xuICB0eXBlOiBHbHRmMkV4cG9ydFR5cGU7XG4gIC8qKiBUYWdzIHRvIGV4Y2x1ZGUgZnJvbSBleHBvcnQgKi9cbiAgZXhjbHVkZVRhZ3M/OiBUYWdbXTtcbiAgLyoqXG4gICAqIFRoZSBzaGFyZWQgcmF5bWFyY2hpbmcgbWF0ZXJpYWwuIEl0cyB1c2VyLWFzc2lnbmVkIFRleHR1cmUyRCBwYXJhbWV0ZXJzIGFyZSBleHBvcnRlZCB0byB0aGVcbiAgICogUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscyByb290IGV4dGVuc2lvbiBzbyB0aGF0IHRoZXkgc3Vydml2ZSBhIHNhdmUvbG9hZCByb3VuZCB0cmlwLlxuICAgKiBJZ25vcmVkIHdoZW4gYHJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzYCBpcyBwcm92aWRlZC5cbiAgICovXG4gIHJheW1hcmNoaW5nTWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgLyoqXG4gICAqIFBlci1jb21wb25lbnQgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzLiBFYWNoIG1hdGVyaWFsJ3MgdXNlci1hc3NpZ25lZCBUZXh0dXJlMkQgcGFyYW1ldGVycyBhcmVcbiAgICogZXhwb3J0ZWQgaW50byB0aGF0IGNvbXBvbmVudCdzIGBSSE9ET05JVEVfcmF5bWFyY2hpbmdgIG5vZGUgZXh0ZW5zaW9uLCBzbyBjb21wb25lbnRzIHdpdGhcbiAgICogZGlmZmVyZW50IHRleHR1cmVzIHJvdW5kLXRyaXAgaW5kZXBlbmRlbnRseS4gV2hlbiBwcm92aWRlZCAobm9uLWVtcHR5KSwgdGhlIHJvb3Qgc2hhcmVkXG4gICAqIHRleHR1cmUgZXh0ZW5zaW9uIGlzIG5vdCB3cml0dGVuLlxuICAgKi9cbiAgcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHM/OiB7IGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHk7IG1hdGVyaWFsOiBNYXRlcmlhbCB9W107XG59XG5cbi8qKlxuICogVGhlIGdsVEYyIGZvcm1hdCBFeHBvcnRlciBjbGFzcy5cbiAqXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGZ1bmN0aW9uYWxpdHkgdG8gZXhwb3J0IFJob2Rvbml0ZSBzY2VuZSBkYXRhIHRvIGdsVEYgMi4wIGZvcm1hdC5cbiAqIEl0IHN1cHBvcnRzIHZhcmlvdXMgZXhwb3J0IGZvcm1hdHMgaW5jbHVkaW5nIC5nbHRmLCAuZ2xiLCBhbmQgZW1iZWRkZWQgZm9ybWF0cy5cbiAqL1xuZXhwb3J0IGNsYXNzIEdsdGYyRXhwb3J0ZXIge1xuICBwcml2YXRlIGNvbnN0cnVjdG9yKCkge31cblxuICBwcml2YXRlIHN0YXRpYyBfX21hdGVyaWFsVG9HbHRmTWF0ZXJpYWxJbmRpY2VzOiBNYXA8TWF0ZXJpYWwsIG51bWJlcltdPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19saWdodENvbXBvbmVudFRvTGlnaHRJbmRleDogTWFwPExpZ2h0Q29tcG9uZW50LCBudW1iZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXg6IE1hcDxDYW1lcmFDb21wb25lbnQsIG51bWJlcj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2s6IE1hcDxzdHJpbmcsIFNldDxzdHJpbmc+PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX193YXJuZWRNYXRlcmlhbFNlbWFudGljczogU2V0PHN0cmluZz4gPSBuZXcgU2V0KCk7XG5cbiAgLyoqXG4gICAqIEV4cG9ydHMgc2NlbmUgZGF0YSBmcm9tIHRoZSBSaG9kb25pdGUgc3lzdGVtIGluIGdsVEYyIGZvcm1hdC5cbiAgICpcbiAgICogVGhpcyBpcyB0aGUgbWFpbiBlbnRyeSBwb2ludCBmb3IgZ2xURjIgZXhwb3J0IGZ1bmN0aW9uYWxpdHkuIEl0IHByb2Nlc3Nlc1xuICAgKiB0aGUgc2NlbmUgZ3JhcGgsIG1hdGVyaWFscywgYW5pbWF0aW9ucywgYW5kIG90aGVyIGRhdGEgdG8gY3JlYXRlIGEgY29tcGxldGVcbiAgICogZ2xURjIgb3V0cHV0IGluIHRoZSBzcGVjaWZpZWQgZm9ybWF0LlxuICAgKlxuICAgKiBAcGFyYW0gZmlsZW5hbWUgLSBUaGUgdGFyZ2V0IG91dHB1dCBmaWxlbmFtZSAod2l0aG91dCBleHRlbnNpb24pXG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgY29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgZ2VuZXJhdGVkIGdsVEYyIEFycmF5QnVmZmVyXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgYnVmZmVyID0gYXdhaXQgR2x0ZjJFeHBvcnRlci5leHBvcnQoJ215U2NlbmUnLCB7XG4gICAqICAgdHlwZTogR0xURjJfRVhQT1JUX0dMQixcbiAgICogICBlbnRpdGllczogW3Jvb3RFbnRpdHldXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIHN0YXRpYyBhc3luYyBleHBvcnQoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZmlsZW5hbWU6IHN0cmluZyxcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMgPSB7XG4gICAgICBlbnRpdGllczogdW5kZWZpbmVkLFxuICAgICAgdHlwZTogR0xURjJfRVhQT1JUX0dMQixcbiAgICB9XG4gICkge1xuICAgIGNvbnN0IHsgY29sbGVjdGVkRW50aXRpZXMsIHRvcExldmVsRW50aXRpZXMgfSA9IHRoaXMuX19jb2xsZWN0RW50aXRpZXMoZW5naW5lLCBvcHRpb24pO1xuXG4gICAgdGhpcy5fX21hdGVyaWFsVG9HbHRmTWF0ZXJpYWxJbmRpY2VzLmNsZWFyKCk7XG4gICAgdGhpcy5fX2xpZ2h0Q29tcG9uZW50VG9MaWdodEluZGV4LmNsZWFyKCk7XG4gICAgdGhpcy5fX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXguY2xlYXIoKTtcbiAgICB0aGlzLl9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2suY2xlYXIoKTtcbiAgICB0aGlzLl9fd2FybmVkTWF0ZXJpYWxTZW1hbnRpY3MuY2xlYXIoKTtcblxuICAgIGNvbnN0IHsganNvbiwgZmlsZU5hbWUgfTogeyBqc29uOiBHbHRmMkV4OyBmaWxlTmFtZTogc3RyaW5nIH0gPSB0aGlzLl9fY3JlYXRlSnNvbkJhc2UoZmlsZW5hbWUpO1xuXG4gICAgdGhpcy5fX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzKTtcblxuICAgIHRoaXMuX19jcmVhdGVOb2Rlcyhqc29uLCBjb2xsZWN0ZWRFbnRpdGllcywgdG9wTGV2ZWxFbnRpdGllcyk7XG5cbiAgICBhd2FpdCB0aGlzLl9fY3JlYXRlTWF0ZXJpYWxzKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzIGFzIHVua25vd24gYXMgSU1lc2hFbnRpdHlbXSwgb3B0aW9uKTtcbiAgICBhd2FpdCB0aGlzLl9fZXhwb3J0UmF5bWFyY2hpbmdNYXRlcmlhbHMoanNvbiwgb3B0aW9uKTtcblxuICAgIHRoaXMuX19jcmVhdGVBbmltYXRpb25EYXRhKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzIGFzIHVua25vd24gYXMgSUFuaW1hdGlvbkVudGl0eVtdKTtcblxuICAgIGNyZWF0ZUVmZmVrc2Vlcihqc29uLCBjb2xsZWN0ZWRFbnRpdGllcyk7XG5cbiAgICBfX3JlbW92ZVVudXNlZEFjY2Vzc29yc0FuZEJ1ZmZlclZpZXdzKGpzb24pO1xuXG4gICAgY29uc3QgYXJyYXlidWZmZXIgPSB0aGlzLl9fY3JlYXRlQmluYXJ5KGpzb24pO1xuXG4gICAgX19kZWxldGVFbXB0eUFycmF5cyhqc29uKTtcblxuICAgIGNvbnN0IGdsYkFycmF5QnVmZmVyID0gZ2VuZXJhdGVHbGJBcnJheUJ1ZmZlcihqc29uLCBhcnJheWJ1ZmZlcik7XG5cbiAgICBpZiAob3B0aW9uLnR5cGUgPT09IEdMVEYyX0VYUE9SVF9HTEIpIHtcbiAgICAgIHRoaXMuX19kb3dubG9hZEdsYihqc29uLCBmaWxlTmFtZSwgZ2xiQXJyYXlCdWZmZXIpO1xuICAgIH0gZWxzZSBpZiAob3B0aW9uLnR5cGUgPT09IEdMVEYyX0VYUE9SVF9HTFRGKSB7XG4gICAgICB0aGlzLl9fZG93bmxvYWRHbHRmKGpzb24sIGZpbGVOYW1lLCBhcnJheWJ1ZmZlcik7XG4gICAgfVxuXG4gICAgcmV0dXJuIGdsYkFycmF5QnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIHRhcmdldCBlbnRpdGllcyBmb3IgZXhwb3J0LCBpbmNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIHByb2Nlc3NlcyB0aGUgZW50aXR5IGhpZXJhcmNoeSB0byBkZXRlcm1pbmUgd2hpY2ggZW50aXRpZXMgc2hvdWxkXG4gICAqIGJlIGluY2x1ZGVkIGluIHRoZSBleHBvcnQuIEl0IGhhbmRsZXMgdGFnLWJhc2VkIGZpbHRlcmluZyBhbmQgZW5zdXJlcyB0aGF0XG4gICAqIGhpZXJhcmNoaWNhbCByZWxhdGlvbnNoaXBzIGFyZSBwcmVzZXJ2ZWQuXG4gICAqXG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgY29uZmlndXJhdGlvbiBvcHRpb25zIGNvbnRhaW5pbmcgZW50aXR5IGZpbHRlcnNcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgY29sbGVjdGVkIGVudGl0aWVzIGFuZCB0b3AtbGV2ZWwgZW50aXRpZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29sbGVjdEVudGl0aWVzKGVuZ2luZTogRW5naW5lLCBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMgfCB1bmRlZmluZWQpIHtcbiAgICBjb25zdCBjaGVja1Bhc3NPck5vdFdpdGhUYWdzID0gKGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHkpID0+IHtcbiAgICAgIGlmIChJcy5leGlzdChvcHRpb24pICYmIElzLmV4aXN0KG9wdGlvbi5leGNsdWRlVGFncykpIHtcbiAgICAgICAgZm9yIChjb25zdCB0YWcgb2Ygb3B0aW9uLmV4Y2x1ZGVUYWdzKSB7XG4gICAgICAgICAgaWYgKGVudGl0eS5tYXRjaFRhZyh0YWcudGFnLCB0YWcudmFsdWUpKSB7XG4gICAgICAgICAgICByZXR1cm4gZmFsc2U7IC8vIGV4bHVkZXNcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGVudGl0eS5tYXRjaFRhZygnQmVpbmcnLCAnZ2l6bW8nKSkge1xuICAgICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9O1xuICAgIGNvbnN0IGV4Y2x1ZGVXaXRoVGFncyA9IChlbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5KSA9PiB7XG4gICAgICBpZiAoSXMuZXhpc3Qob3B0aW9uKSAmJiBJcy5leGlzdChvcHRpb24uZXhjbHVkZVRhZ3MpKSB7XG4gICAgICAgIGZvciAoY29uc3QgdGFnIG9mIG9wdGlvbi5leGNsdWRlVGFncykge1xuICAgICAgICAgIGlmIChlbnRpdHkubWF0Y2hUYWcodGFnLnRhZywgdGFnLnZhbHVlKSkge1xuICAgICAgICAgICAgcmV0dXJuIFtdO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgcmV0dXJuIFtlbnRpdHldO1xuICAgIH07XG4gICAgY29uc3QgY29sbGVjdERlc2NlbmRhbnRzID0gKGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHksIHJvb3Q6IGJvb2xlYW4pOiBJU2NlbmVHcmFwaEVudGl0eVtdID0+IHtcbiAgICAgIGNvbnN0IHNnID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgICBpZiAoc2cuY2hpbGRyZW4ubGVuZ3RoID4gMCkge1xuICAgICAgICBjb25zdCBhcnJheTogSVNjZW5lR3JhcGhFbnRpdHlbXSA9IHJvb3QgPyBbXSA6IGV4Y2x1ZGVXaXRoVGFncyhlbnRpdHkpO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNnLmNoaWxkcmVuLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgY2hpbGQgPSBzZy5jaGlsZHJlbltpXTtcbiAgICAgICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShhcnJheSwgY29sbGVjdERlc2NlbmRhbnRzKGNoaWxkLmVudGl0eSwgZmFsc2UpKTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gYXJyYXk7XG4gICAgICB9XG4gICAgICByZXR1cm4gcm9vdCA/IFtdIDogZXhjbHVkZVdpdGhUYWdzKGVudGl0eSk7XG4gICAgfTtcbiAgICBpZiAoSXMuZXhpc3Qob3B0aW9uKSAmJiBJcy5leGlzdChvcHRpb24uZW50aXRpZXMpICYmIG9wdGlvbi5lbnRpdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBjb2xsZWN0ZWREZXNjZW5kYW50cyA9IG9wdGlvbi5lbnRpdGllcy5mbGF0TWFwKGVudGl0eSA9PiBjb2xsZWN0RGVzY2VuZGFudHMoZW50aXR5LCB0cnVlKSk7XG5cbiAgICAgIGxldCB0b3BMZXZlbEVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdID0gW107XG4gICAgICBvcHRpb24uZW50aXRpZXMuZm9yRWFjaChlbnRpdHkgPT4ge1xuICAgICAgICAvLyBpZiAoY29sbGVjdGVkRGVzY2VuZGFudHMuaW5kZXhPZihlbnRpdHkpID09PSAtMSkge1xuICAgICAgICBpZiAoY29sbGVjdGVkRGVzY2VuZGFudHMuaW5kZXhPZihlbnRpdHkpID09PSAtMSAmJiBjaGVja1Bhc3NPck5vdFdpdGhUYWdzKGVudGl0eSkpIHtcbiAgICAgICAgICB0b3BMZXZlbEVudGl0aWVzLnB1c2goZW50aXR5KTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgICBsZXQgY29sbGVjdGVkRW50aXRpZXMgPSBvcHRpb24uZW50aXRpZXMuY29uY2F0KCk7XG4gICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShjb2xsZWN0ZWRFbnRpdGllcywgY29sbGVjdGVkRGVzY2VuZGFudHMpO1xuICAgICAgY29sbGVjdGVkRW50aXRpZXMgPSBbLi4ubmV3IFNldChjb2xsZWN0ZWRFbnRpdGllcyldO1xuICAgICAgaWYgKHRvcExldmVsRW50aXRpZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIHRvcExldmVsRW50aXRpZXMgPSBjb2xsZWN0ZWRFbnRpdGllcztcbiAgICAgIH1cbiAgICAgIHJldHVybiB7IGNvbGxlY3RlZEVudGl0aWVzLCB0b3BMZXZlbEVudGl0aWVzIH07XG4gICAgfVxuICAgIGxldCBjb2xsZWN0ZWRFbnRpdGllcyA9IGVuZ2luZS5lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpIGFzIHVua25vd24gYXMgSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgICBjb2xsZWN0ZWRFbnRpdGllcyA9IGNvbGxlY3RlZEVudGl0aWVzLmZpbHRlcihlbnRpdHkgPT4gY2hlY2tQYXNzT3JOb3RXaXRoVGFncyhlbnRpdHkpKTtcbiAgICBsZXQgdG9wTGV2ZWxFbnRpdGllcyA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VG9wTGV2ZWxDb21wb25lbnRzKCkuZmxhdE1hcChjID0+IGMuZW50aXR5KTtcbiAgICB0b3BMZXZlbEVudGl0aWVzID0gdG9wTGV2ZWxFbnRpdGllcy5maWx0ZXIoZW50aXR5ID0+IGNoZWNrUGFzc09yTm90V2l0aFRhZ3MoZW50aXR5KSk7XG5cbiAgICBjb2xsZWN0ZWRFbnRpdGllcyA9IGNvbGxlY3RlZEVudGl0aWVzLmZsYXRNYXAoZW50aXR5ID0+IGNvbGxlY3REZXNjZW5kYW50cyhlbnRpdHksIHRydWUpKTtcbiAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShjb2xsZWN0ZWRFbnRpdGllcywgdG9wTGV2ZWxFbnRpdGllcyk7XG4gICAgY29sbGVjdGVkRW50aXRpZXMgPSBbLi4ubmV3IFNldChjb2xsZWN0ZWRFbnRpdGllcyldO1xuXG4gICAgcmV0dXJuIHsgY29sbGVjdGVkRW50aXRpZXMsIHRvcExldmVsRW50aXRpZXMgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBiYXNlIHN0cnVjdHVyZSBvZiB0aGUgZ2xURjIgSlNPTiBkb2N1bWVudC5cbiAgICpcbiAgICogSW5pdGlhbGl6ZXMgdGhlIGZ1bmRhbWVudGFsIGdsVEYyIHN0cnVjdHVyZSB3aXRoIHJlcXVpcmVkIGZpZWxkcyBsaWtlIGFzc2V0LFxuICAgKiBidWZmZXJzLCBhbmQgZW1wdHkgYXJyYXlzIGZvciB2YXJpb3VzIGdsVEYyIGNvbXBvbmVudHMuIFNldHMgdXAgdGhlIG1ldGFkYXRhXG4gICAqIGFuZCBwcmVwYXJlcyB0aGUgZG9jdW1lbnQgZm9yIGNvbnRlbnQgcG9wdWxhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGZpbGVuYW1lIC0gVGFyZ2V0IG91dHB1dCBmaWxlbmFtZSBmb3IgZ2VuZXJhdGluZyBVUklzXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIHRoZSBpbml0aWFsaXplZCBKU09OIHN0cnVjdHVyZSBhbmQgcHJvY2Vzc2VkIGZpbGVuYW1lXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZUpzb25CYXNlKGZpbGVuYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCBmaWxlTmFtZSA9IGZpbGVuYW1lID8gZmlsZW5hbWUgOiBgUmhvZG9uaXRlXyR7RGF0ZS5ub3coKX1gO1xuICAgIGNvbnN0IGpzb246IEdsdGYyRXggPSB7XG4gICAgICBhc3NldDoge1xuICAgICAgICB2ZXJzaW9uOiAnMi4wJyxcbiAgICAgICAgZ2VuZXJhdG9yOiBgUmhvZG9uaXRlICgke1ZFUlNJT04udmVyc2lvbn0pYCxcbiAgICAgIH0sXG4gICAgICBidWZmZXJzOiBbeyB1cmk6IGAke2ZpbGVOYW1lfS5iaW5gLCBieXRlTGVuZ3RoOiAwIH1dLFxuICAgICAgYnVmZmVyVmlld3M6IFtdLFxuICAgICAgYWNjZXNzb3JzOiBbXSxcbiAgICAgIGFuaW1hdGlvbnM6IFtdLFxuICAgICAgbWVzaGVzOiBbXSxcbiAgICAgIHNraW5zOiBbXSxcbiAgICAgIG1hdGVyaWFsczogW10sXG4gICAgICB0ZXh0dXJlczogW10sXG4gICAgICBpbWFnZXM6IFtdLFxuICAgICAgZXh0ZW5zaW9uc1VzZWQ6IFtdLFxuICAgICAgZXh0ZW5zaW9uczoge30sXG4gICAgICBleHRyYXM6IHtcbiAgICAgICAgcm5Ta2luczogW10sXG4gICAgICAgIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheTogW10sXG4gICAgICAgIC8vIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheVswXSBmb3IgYnVmZmVyIDBcbiAgICAgICAgLy8gYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5WzFdIGZvciBidWZmZXIgMVxuICAgICAgICAvLyAuLi5cbiAgICAgIH0sXG4gICAgICBjYW1lcmFzOiBbXSxcbiAgICAgIHNhbXBsZXJzOiBbXSxcbiAgICB9O1xuXG4gICAgcmV0dXJuIHsganNvbiwgZmlsZU5hbWUgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGdsVEYyIEJ1ZmZlclZpZXdzIGFuZCBBY2Nlc3NvcnMgZm9yIGFsbCBnZW9tZXRyeSBhbmQgYW5pbWF0aW9uIGRhdGEuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIHByb2Nlc3NlcyBtZXNoIGdlb21ldHJ5LCBhbmltYXRpb24gZGF0YSwgYW5kIHNrZWxldGFsIGluZm9ybWF0aW9uXG4gICAqIHRvIGNyZWF0ZSB0aGUgbmVjZXNzYXJ5IGJ1ZmZlciB2aWV3cyBhbmQgYWNjZXNzb3JzIHJlcXVpcmVkIGZvciBnbFRGMiBmb3JtYXQuXG4gICAqIEl0IGhhbmRsZXMgZGF0YSBkZWR1cGxpY2F0aW9uIGFuZCBwcm9wZXIgbWVtb3J5IGxheW91dC5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBwb3B1bGF0ZVxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBcnJheSBvZiBlbnRpdGllcyB0byBwcm9jZXNzIGZvciBidWZmZXIgY3JlYXRpb25cbiAgICovXG4gIHN0YXRpYyBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzKGpzb246IEdsdGYyRXgsIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgY29uc3QgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnM6IEJ1ZmZlcltdID0gW107XG4gICAgY29uc3QgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzOiBCdWZmZXJWaWV3W10gPSBbXTtcbiAgICBjb25zdCBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzOiBBY2Nlc3NvcltdID0gW107XG5cbiAgICBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZNZXNoKFxuICAgICAganNvbixcbiAgICAgIGVudGl0aWVzIGFzIElNZXNoRW50aXR5W10sXG4gICAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cyxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnNcbiAgICApO1xuXG4gICAgX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mU2tpbihcbiAgICAgIGpzb24sXG4gICAgICBlbnRpdGllcyBhcyBJU2tlbGV0YWxFbnRpdHlbXSxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzLFxuICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLFxuICAgICAgZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29yc1xuICAgICk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZUFuaW1hdGlvbkRhdGEoanNvbjogR2x0ZjJFeCwgZW50aXRpZXM6IElBbmltYXRpb25FbnRpdHlbXSkge1xuICAgIGNvbnN0IGFuaW1hdGlvbk9wdGlvbnM6IEFuaW1hdGlvbkV4cG9ydE9wdGlvbnMgPSB7XG4gICAgICByZXNvbHZlQW5pbWF0aW9uVGFyZ2V0OiAoeyBjaGFubmVsLCB0cmFja05hbWUgfSkgPT4gdGhpcy5fX3Jlc29sdmVBbmltYXRpb25UYXJnZXQoanNvbiwgY2hhbm5lbCwgdHJhY2tOYW1lKSxcbiAgICB9O1xuXG4gICAgX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mQW5pbWF0aW9uKGpzb24sIGVudGl0aWVzLCBhbmltYXRpb25PcHRpb25zKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGdsVEYyIG5vZGVzIHJlcHJlc2VudGluZyB0aGUgc2NlbmUgZ3JhcGggc3RydWN0dXJlLlxuICAgKlxuICAgKiBDb252ZXJ0cyBSaG9kb25pdGUgZW50aXRpZXMgaW50byBnbFRGMiBub2RlcywgcHJlc2VydmluZyBoaWVyYXJjaGljYWwgcmVsYXRpb25zaGlwcyxcbiAgICogdHJhbnNmb3JtYXRpb25zLCBhbmQgY29tcG9uZW50IGFzc29jaWF0aW9ucyAobWVzaGVzLCBjYW1lcmFzLCBza2lucykuIEhhbmRsZXNcbiAgICogc3BlY2lhbCBjYXNlcyBsaWtlIGJpbGxib2FyZCBub2RlcyBhbmQgYmxlbmQgc2hhcGUgd2VpZ2h0cy5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBwb3B1bGF0ZSB3aXRoIG5vZGVzXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFsbCBlbnRpdGllcyB0byBjb252ZXJ0IHRvIG5vZGVzXG4gICAqIEBwYXJhbSB0b3BMZXZlbEVudGl0aWVzIC0gUm9vdC1sZXZlbCBlbnRpdGllcyBmb3IgdGhlIHNjZW5lXG4gICAqL1xuICBzdGF0aWMgX19jcmVhdGVOb2Rlcyhqc29uOiBHbHRmMkV4LCBlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSwgdG9wTGV2ZWxFbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIGpzb24ubm9kZXMgPSBbXTtcbiAgICBqc29uLnNjZW5lcyA9IFt7IG5vZGVzOiBbXSB9XTtcbiAgICBjb25zdCBzY2VuZSA9IGpzb24uc2NlbmVzIVswXTtcbiAgICBjb25zdCBzY2VuZU5vZGVJbmRpY2VzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gICAgY29uc3QgcGFyZW50Tm9kZUluZGljZXM6IEFycmF5PG51bWJlciB8IHVuZGVmaW5lZD4gPSBuZXcgQXJyYXkoZW50aXRpZXMubGVuZ3RoKTtcbiAgICBjb25zdCBza2lubmVkTWVzaE5vZGVJbmRpY2VzOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgICAoZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleCA9IGk7XG4gICAgfVxuXG4gICAgbGV0IG1lc2hDb3VudCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgICAvLyBub2RlIGlkcyBvZiB0aGUgb3V0cHV0IGdsVEYyIGRhdGEgd2lsbCBiZSB0aGUgaW5kaWNlcyBvZiBlbnRpdGllcyAoc3BlY2lmaWVkIHRhcmdldCBlbnRpdGllcylcbiAgICAgIGpzb24ubm9kZXNbaV0gPSB7fTtcbiAgICAgIGNvbnN0IG5vZGUgPSBqc29uLm5vZGVzW2ldO1xuXG4gICAgICAvLyBub2RlLm5hbWVcbiAgICAgIG5vZGUubmFtZSA9IGVudGl0eS51bmlxdWVOYW1lO1xuXG4gICAgICAvLyBub2RlLmNoaWxkcmVuXG4gICAgICBjb25zdCBzY2VuZUdyYXBoQ29tcG9uZW50ID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgICBjb25zdCBjaGlsZHJlbiA9IHNjZW5lR3JhcGhDb21wb25lbnQuY2hpbGRyZW47XG4gICAgICBpZiAoY2hpbGRyZW4ubGVuZ3RoID4gMCkge1xuICAgICAgICBub2RlLmNoaWxkcmVuID0gW107XG4gICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgY2hpbGRyZW4ubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICBjb25zdCBjaGlsZCA9IGNoaWxkcmVuW2pdO1xuICAgICAgICAgIGlmIChJcy5leGlzdCgoY2hpbGQuZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleCkpIHtcbiAgICAgICAgICAgIGNvbnN0IGNoaWxkTm9kZUlkeCA9IChjaGlsZC5lbnRpdHkgYXMgYW55KS5nbHRmTm9kZUluZGV4O1xuICAgICAgICAgICAgbm9kZS5jaGlsZHJlbi5wdXNoKGNoaWxkTm9kZUlkeCk7XG4gICAgICAgICAgICBwYXJlbnROb2RlSW5kaWNlc1tjaGlsZE5vZGVJZHhdID0gaTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG5vZGUuY2hpbGRyZW4ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgbm9kZS5jaGlsZHJlbiA9IHVuZGVmaW5lZDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoc2NlbmVHcmFwaENvbXBvbmVudC5pc0JpbGxib2FyZCkge1xuICAgICAgICBub2RlLmV4dGVuc2lvbnMgPSB7XG4gICAgICAgICAgUkhPRE9OSVRFX2JpbGxib2FyZDoge1xuICAgICAgICAgICAgaXNCaWxsYm9hcmQ6IHRydWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAoanNvbi5leHRlbnNpb25zVXNlZC5pbmRleE9mKCdSSE9ET05JVEVfYmlsbGJvYXJkJykgPT09IC0xKSB7XG4gICAgICAgICAganNvbi5leHRlbnNpb25zVXNlZC5wdXNoKCdSSE9ET05JVEVfYmlsbGJvYXJkJyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgY29uc3QgbG9jYWxWaXNpYmxlID0gZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5VmlzaWJsZSk7XG4gICAgICBpZiAoZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5RW5hYmxlZCkgPT09IHRydWUgJiYgdHlwZW9mIGxvY2FsVmlzaWJsZSA9PT0gJ2Jvb2xlYW4nKSB7XG4gICAgICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5leHRlbnNpb25zKSkge1xuICAgICAgICAgIG5vZGUuZXh0ZW5zaW9ucyA9IHt9O1xuICAgICAgICB9XG4gICAgICAgIG5vZGUuZXh0ZW5zaW9ucy5LSFJfbm9kZV92aXNpYmlsaXR5ID0ge1xuICAgICAgICAgIHZpc2libGU6IGxvY2FsVmlzaWJsZSxcbiAgICAgICAgfTtcbiAgICAgICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9ub2RlX3Zpc2liaWxpdHknKTtcbiAgICAgIH1cblxuICAgICAgLy8gbWF0cml4XG4gICAgICBjb25zdCB0cmFuc2Zvcm0gPSBlbnRpdHkuZ2V0VHJhbnNmb3JtKCkhO1xuICAgICAgLy8gZ2xURiByZXF1aXJlcyB1bml0IHF1YXRlcm5pb25zLCBzbyBub3JtYWxpemUgYW5kIGNsYW1wIHRvIGtlZXAgdmFsdWVzIHdpdGhpbiB0aGUgc3BlYyByYW5nZVxuICAgICAgY29uc3Qgbm9ybWFsaXplZFF1YXRlcm5pb24gPSBRdWF0ZXJuaW9uLm5vcm1hbGl6ZSh0cmFuc2Zvcm0ubG9jYWxSb3RhdGlvbklubmVyKTtcbiAgICAgIGNvbnN0IG5vcm1hbGl6ZWRSb3RhdGlvbkFycmF5ID0gW1xuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi54LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi55LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi56LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi53LFxuICAgICAgXTtcbiAgICAgIG5vZGUucm90YXRpb24gPSBub3JtYWxpemVkUm90YXRpb25BcnJheS5tYXAoY29tcG9uZW50ID0+IE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCBjb21wb25lbnQpKSk7XG4gICAgICBub2RlLnNjYWxlID0gW3RyYW5zZm9ybS5sb2NhbFNjYWxlSW5uZXIueCwgdHJhbnNmb3JtLmxvY2FsU2NhbGVJbm5lci55LCB0cmFuc2Zvcm0ubG9jYWxTY2FsZUlubmVyLnpdO1xuICAgICAgbm9kZS50cmFuc2xhdGlvbiA9IFtcbiAgICAgICAgdHJhbnNmb3JtLmxvY2FsUG9zaXRpb25Jbm5lci54LFxuICAgICAgICB0cmFuc2Zvcm0ubG9jYWxQb3NpdGlvbklubmVyLnksXG4gICAgICAgIHRyYW5zZm9ybS5sb2NhbFBvc2l0aW9uSW5uZXIueixcbiAgICAgIF07XG5cbiAgICAgIC8vIG1lc2hcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICBpZiAoSXMuZXhpc3QobWVzaENvbXBvbmVudCkgJiYgSXMuZXhpc3QobWVzaENvbXBvbmVudC5tZXNoKSkge1xuICAgICAgICBub2RlLm1lc2ggPSBtZXNoQ291bnQrKztcbiAgICAgIH1cblxuICAgICAgLy8gQmxlbmRTaGFwZVxuICAgICAgY29uc3QgYmxlbmRTaGFwZUNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICAgIGlmIChJcy5leGlzdChibGVuZFNoYXBlQ29tcG9uZW50KSkge1xuICAgICAgICBjb25zdCB3ZWlnaHRzID0gYmxlbmRTaGFwZUNvbXBvbmVudC53ZWlnaHRzO1xuICAgICAgICBpZiAod2VpZ2h0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgbm9kZS53ZWlnaHRzID0gd2VpZ2h0cztcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBza2luXG4gICAgICBjb25zdCBza2luQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgIGlmIChJcy5leGlzdChza2luQ29tcG9uZW50KSkge1xuICAgICAgICBjb25zdCBlbnRpdHlJZHggPSBqc29uLmV4dHJhcy5yblNraW5zLmluZGV4T2Yoc2tpbkNvbXBvbmVudC5lbnRpdHkgYXMgYW55KTtcbiAgICAgICAgaWYgKGVudGl0eUlkeCA+PSAwKSB7XG4gICAgICAgICAgbm9kZS5za2luID0gZW50aXR5SWR4O1xuICAgICAgICAgIGlmIChJcy5leGlzdChub2RlLm1lc2gpKSB7XG4gICAgICAgICAgICBza2lubmVkTWVzaE5vZGVJbmRpY2VzLnB1c2goaSk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIGNhbWVyYVxuICAgICAgY29uc3QgY2FtZXJhQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0Q2FtZXJhKCk7XG4gICAgICBpZiAoSXMuZXhpc3QoY2FtZXJhQ29tcG9uZW50KSkge1xuICAgICAgICBsZXQgZ2xURjJDYW1lcmE6IEdsdGYyQ2FtZXJhO1xuICAgICAgICBpZiAoY2FtZXJhQ29tcG9uZW50LnR5cGUgPT09IENhbWVyYVR5cGUuUGVyc3BlY3RpdmUpIHtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbEFzcGVjdCA9IGNhbWVyYUNvbXBvbmVudC5nZXRUYWdWYWx1ZSgnT3JpZ2luYWxBc3BlY3QnKTtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbEZvdlkgPSBjYW1lcmFDb21wb25lbnQuZ2V0VGFnVmFsdWUoJ09yaWdpbmFsRm92WScpO1xuICAgICAgICAgIGdsVEYyQ2FtZXJhID0ge1xuICAgICAgICAgICAgbmFtZTogY2FtZXJhQ29tcG9uZW50LmVudGl0eS51bmlxdWVOYW1lLFxuICAgICAgICAgICAgdHlwZTogJ3BlcnNwZWN0aXZlJyxcbiAgICAgICAgICAgIHBlcnNwZWN0aXZlOiB7XG4gICAgICAgICAgICAgIGFzcGVjdFJhdGlvOiBJcy5leGlzdChvcmlnaW5hbEFzcGVjdCkgPyBvcmlnaW5hbEFzcGVjdCA6IGNhbWVyYUNvbXBvbmVudC5hc3BlY3QsXG4gICAgICAgICAgICAgIHlmb3Y6IElzLmV4aXN0KG9yaWdpbmFsRm92WSlcbiAgICAgICAgICAgICAgICA/IE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKG9yaWdpbmFsRm92WSlcbiAgICAgICAgICAgICAgICA6IE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKGNhbWVyYUNvbXBvbmVudC5mb3Z5KSxcbiAgICAgICAgICAgICAgem5lYXI6IGNhbWVyYUNvbXBvbmVudC56TmVhcixcbiAgICAgICAgICAgICAgemZhcjogY2FtZXJhQ29tcG9uZW50LnpGYXIsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0gYXMgR2x0ZjJDYW1lcmE7XG4gICAgICAgIH0gZWxzZSBpZiAoY2FtZXJhQ29tcG9uZW50LnR5cGUgPT09IENhbWVyYVR5cGUuT3J0aG9ncmFwaGljKSB7XG4gICAgICAgICAgY29uc3Qgb3JpZ2luYWxYTWFnID0gY2FtZXJhQ29tcG9uZW50LmdldFRhZ1ZhbHVlKCdPcmlnaW5hbFhNYWcnKTtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbFlNYWcgPSBjYW1lcmFDb21wb25lbnQuZ2V0VGFnVmFsdWUoJ09yaWdpbmFsWU1hZycpO1xuICAgICAgICAgIGdsVEYyQ2FtZXJhID0ge1xuICAgICAgICAgICAgbmFtZTogY2FtZXJhQ29tcG9uZW50LmVudGl0eS51bmlxdWVOYW1lLFxuICAgICAgICAgICAgdHlwZTogJ29ydGhvZ3JhcGhpYycsXG4gICAgICAgICAgICBvcnRob2dyYXBoaWM6IHtcbiAgICAgICAgICAgICAgeG1hZzogSXMuZXhpc3Qob3JpZ2luYWxYTWFnKSA/IG9yaWdpbmFsWE1hZyA6IGNhbWVyYUNvbXBvbmVudC54TWFnLFxuICAgICAgICAgICAgICB5bWFnOiBJcy5leGlzdChvcmlnaW5hbFlNYWcpID8gb3JpZ2luYWxZTWFnIDogY2FtZXJhQ29tcG9uZW50LnlNYWcsXG4gICAgICAgICAgICAgIHpuZWFyOiBjYW1lcmFDb21wb25lbnQuek5lYXIsXG4gICAgICAgICAgICAgIHpmYXI6IGNhbWVyYUNvbXBvbmVudC56RmFyLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9IGFzIEdsdGYyQ2FtZXJhO1xuICAgICAgICB9XG4gICAgICAgIGpzb24uY2FtZXJhcy5wdXNoKGdsVEYyQ2FtZXJhISk7XG4gICAgICAgIG5vZGUuY2FtZXJhID0ganNvbi5jYW1lcmFzLmxlbmd0aCAtIDE7XG4gICAgICAgIHRoaXMuX19jYW1lcmFDb21wb25lbnRUb0NhbWVyYUluZGV4LnNldChjYW1lcmFDb21wb25lbnQsIG5vZGUuY2FtZXJhKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19leHBvcnRMaWdodChqc29uLCBlbnRpdHksIG5vZGUgYXMgR2x0ZjJOb2RlKTtcbiAgICAgIHRoaXMuX19leHBvcnRSYXltYXJjaGluZyhqc29uLCBlbnRpdHksIG5vZGUgYXMgR2x0ZjJOb2RlKTtcbiAgICB9XG5cbiAgICAvLyBBY2NvcmRpbmcgdG8gZ2xURiBzcGVjaWZpY2F0aW9uLCBub2RlcyB3aXRoIGJvdGggc2tpbiBhbmQgbWVzaCBzaG91bGQgYmUgcGxhY2VkIGRpcmVjdGx5IHVuZGVyIHRoZSByb290LlxuICAgIC8vIFJlbW92ZSB0aGVtIGZyb20gdGhlaXIgcGFyZW50J3MgY2hpbGRyZW4sIHByZXNlcnZlIHRoZWlyIHdvcmxkLXNwYWNlIFRSUywgYW5kIHJlbG9jYXRlIHRoZW0gdG8gdGhlIHJvb3Qgbm9kZSBzZXQuXG4gICAgZm9yIChjb25zdCBub2RlSW5kZXggb2Ygc2tpbm5lZE1lc2hOb2RlSW5kaWNlcykge1xuICAgICAgY29uc3Qgbm9kZSA9IGpzb24ubm9kZXNbbm9kZUluZGV4XTtcbiAgICAgIGNvbnN0IHBhcmVudElkeCA9IHBhcmVudE5vZGVJbmRpY2VzW25vZGVJbmRleF07XG4gICAgICBpZiAoSXMuZXhpc3QocGFyZW50SWR4KSkge1xuICAgICAgICBjb25zdCBwYXJlbnROb2RlID0ganNvbi5ub2Rlc1twYXJlbnRJZHhdO1xuICAgICAgICBpZiAoSXMuZXhpc3QocGFyZW50Tm9kZS5jaGlsZHJlbikpIHtcbiAgICAgICAgICBwYXJlbnROb2RlLmNoaWxkcmVuID0gcGFyZW50Tm9kZS5jaGlsZHJlbi5maWx0ZXIoY2hpbGRJZHggPT4gY2hpbGRJZHggIT09IG5vZGVJbmRleCk7XG4gICAgICAgICAgaWYgKHBhcmVudE5vZGUuY2hpbGRyZW4ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICBwYXJlbnROb2RlLmNoaWxkcmVuID0gdW5kZWZpbmVkO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBwYXJlbnROb2RlSW5kaWNlc1tub2RlSW5kZXhdID0gdW5kZWZpbmVkO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBza2lubmVkRW50aXR5ID0gZW50aXRpZXNbbm9kZUluZGV4XTtcbiAgICAgIGNvbnN0IHdvcmxkTWF0cml4ID0gc2tpbm5lZEVudGl0eS5nZXRTY2VuZUdyYXBoKCkhLm1hdHJpeElubmVyO1xuICAgICAgY29uc3Qgd29ybGRUcmFuc2xhdGlvbiA9IHdvcmxkTWF0cml4LmdldFRyYW5zbGF0ZSgpO1xuICAgICAgY29uc3Qgd29ybGRTY2FsZSA9IHdvcmxkTWF0cml4LmdldFNjYWxlKCk7XG4gICAgICBjb25zdCB3b3JsZFF1YXRlcm5pb24gPSBRdWF0ZXJuaW9uLm5vcm1hbGl6ZShRdWF0ZXJuaW9uLmZyb21NYXRyaXgod29ybGRNYXRyaXgpKTtcblxuICAgICAgbm9kZS50cmFuc2xhdGlvbiA9IFt3b3JsZFRyYW5zbGF0aW9uLngsIHdvcmxkVHJhbnNsYXRpb24ueSwgd29ybGRUcmFuc2xhdGlvbi56XTtcbiAgICAgIG5vZGUucm90YXRpb24gPSBbXG4gICAgICAgIE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCB3b3JsZFF1YXRlcm5pb24ueCkpLFxuICAgICAgICBNYXRoLm1pbigxLCBNYXRoLm1heCgtMSwgd29ybGRRdWF0ZXJuaW9uLnkpKSxcbiAgICAgICAgTWF0aC5taW4oMSwgTWF0aC5tYXgoLTEsIHdvcmxkUXVhdGVybmlvbi56KSksXG4gICAgICAgIE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCB3b3JsZFF1YXRlcm5pb24udykpLFxuICAgICAgXTtcbiAgICAgIG5vZGUuc2NhbGUgPSBbd29ybGRTY2FsZS54LCB3b3JsZFNjYWxlLnksIHdvcmxkU2NhbGUuel07XG5cbiAgICAgIGlmICghc2NlbmVOb2RlSW5kaWNlcy5oYXMobm9kZUluZGV4KSkge1xuICAgICAgICBzY2VuZS5ub2RlcyEucHVzaChub2RlSW5kZXgpO1xuICAgICAgICBzY2VuZU5vZGVJbmRpY2VzLmFkZChub2RlSW5kZXgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIElmIHRoZSBlbnRpdHkgaGFzIG5vIHBhcmVudCwgaXQgbXVzdCBiZSBhIHRvcCBsZXZlbCBlbnRpdHkgaW4gdGhlIHNjZW5lIGdyYXBoLlxuICAgIHRvcExldmVsRW50aXRpZXMuZm9yRWFjaChlbnRpdHkgPT4ge1xuICAgICAgY29uc3QgaWR4ID0gZW50aXRpZXMuaW5kZXhPZihlbnRpdHkpO1xuICAgICAgaWYgKGlkeCA+PSAwICYmICFzY2VuZU5vZGVJbmRpY2VzLmhhcyhpZHgpKSB7XG4gICAgICAgIHNjZW5lLm5vZGVzIS5wdXNoKGlkeCk7XG4gICAgICAgIHNjZW5lTm9kZUluZGljZXMuYWRkKGlkeCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2V4cG9ydExpZ2h0KGpzb246IEdsdGYyRXgsIGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHksIG5vZGU6IEdsdGYyTm9kZSkge1xuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TGlnaHQ/LigpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QobGlnaHRDb21wb25lbnQpIHx8IGxpZ2h0Q29tcG9uZW50LmVuYWJsZSAhPT0gdHJ1ZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuQW1iaWVudCkge1xuICAgICAgdGhpcy5fX2V4cG9ydEFtYmllbnRMaWdodChsaWdodENvbXBvbmVudCwgbm9kZSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbGV0IGxpZ2h0VHlwZTogS0hSX2xpZ2h0c19wdW5jdHVhbF9MaWdodFsndHlwZSddIHwgdW5kZWZpbmVkO1xuICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuUG9pbnQpIHtcbiAgICAgIGxpZ2h0VHlwZSA9ICdwb2ludCc7XG4gICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgIGxpZ2h0VHlwZSA9ICdkaXJlY3Rpb25hbCc7XG4gICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCkge1xuICAgICAgbGlnaHRUeXBlID0gJ3Nwb3QnO1xuICAgIH1cblxuICAgIGlmIChJcy5ub3QuZXhpc3QobGlnaHRUeXBlKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGNvbG9yID0gbGlnaHRDb21wb25lbnQuY29sb3I7XG4gICAgY29uc3QgY29sb3JBcnJheTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdID0gW1xuICAgICAgTnVtYmVyLmlzRmluaXRlKGNvbG9yLngpID8gY29sb3IueCA6IDEsXG4gICAgICBOdW1iZXIuaXNGaW5pdGUoY29sb3IueSkgPyBjb2xvci55IDogMSxcbiAgICAgIE51bWJlci5pc0Zpbml0ZShjb2xvci56KSA/IGNvbG9yLnogOiAxLFxuICAgIF07XG5cbiAgICBjb25zdCBnbHRmTGlnaHQ6IEtIUl9saWdodHNfcHVuY3R1YWxfTGlnaHQgPSB7XG4gICAgICB0eXBlOiBsaWdodFR5cGUsXG4gICAgICBjb2xvcjogY29sb3JBcnJheSxcbiAgICB9O1xuXG4gICAgaWYgKElzLmV4aXN0KGVudGl0eS51bmlxdWVOYW1lKSAmJiBlbnRpdHkudW5pcXVlTmFtZS5sZW5ndGggPiAwKSB7XG4gICAgICBnbHRmTGlnaHQubmFtZSA9IGVudGl0eS51bmlxdWVOYW1lO1xuICAgIH1cblxuICAgIGNvbnN0IGludGVuc2l0eSA9IGxpZ2h0Q29tcG9uZW50LmludGVuc2l0eTtcbiAgICBpZiAoTnVtYmVyLmlzRmluaXRlKGludGVuc2l0eSkpIHtcbiAgICAgIGdsdGZMaWdodC5pbnRlbnNpdHkgPSBpbnRlbnNpdHk7XG4gICAgfVxuXG4gICAgaWYgKGxpZ2h0VHlwZSAhPT0gJ2RpcmVjdGlvbmFsJykge1xuICAgICAgY29uc3QgcmFuZ2UgPSBsaWdodENvbXBvbmVudC5yYW5nZTtcbiAgICAgIGlmIChOdW1iZXIuaXNGaW5pdGUocmFuZ2UpICYmIHJhbmdlID4gMCkge1xuICAgICAgICBnbHRmTGlnaHQucmFuZ2UgPSByYW5nZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAobGlnaHRUeXBlID09PSAnc3BvdCcpIHtcbiAgICAgIGNvbnN0IG91dGVyID0gTnVtYmVyLmlzRmluaXRlKGxpZ2h0Q29tcG9uZW50Lm91dGVyQ29uZUFuZ2xlKSA/IGxpZ2h0Q29tcG9uZW50Lm91dGVyQ29uZUFuZ2xlIDogTWF0aC5QSSAvIDQ7XG4gICAgICBjb25zdCBpbm5lciA9IE51bWJlci5pc0Zpbml0ZShsaWdodENvbXBvbmVudC5pbm5lckNvbmVBbmdsZSkgPyBsaWdodENvbXBvbmVudC5pbm5lckNvbmVBbmdsZSA6IDA7XG4gICAgICBjb25zdCBjbGFtcGVkT3V0ZXIgPSBNYXRoLm1heCgwLCBNYXRoLm1pbihvdXRlciwgTWF0aC5QSSAvIDIpKTtcbiAgICAgIGNvbnN0IGNsYW1wZWRJbm5lciA9IE1hdGgubWF4KDAsIE1hdGgubWluKGlubmVyLCBjbGFtcGVkT3V0ZXIpKTtcbiAgICAgIGdsdGZMaWdodC5zcG90ID0ge1xuICAgICAgICBpbm5lckNvbmVBbmdsZTogY2xhbXBlZElubmVyLFxuICAgICAgICBvdXRlckNvbmVBbmdsZTogY2xhbXBlZE91dGVyLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICAvLyBSaG9kb25pdGUtc3BlY2lmaWMgbGlnaHQgc3RhdGUgdGhhdCBnbFRGIGRvZXMgbm90IHJlcHJlc2VudC4gVGhlIGVkaXRvciB1c2VzIHRoaXMgdG9cbiAgICAvLyByZXN0b3JlIHNoYWRvdyBjYXN0aW5nIGFuZCB0aGUgc2hhZG93IGNhbWVyYSBvdmVycmlkZXMgYWZ0ZXIgbG9hZGluZyBhIHNhdmVkIHNjZW5lLlxuICAgIGNvbnN0IHJob2Rvbml0ZUV4dHJhczogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gPSB7XG4gICAgICBjYXN0U2hhZG93OiBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93LFxuICAgICAgcG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lOiBsaWdodENvbXBvbmVudC5wb2ludExpZ2h0U2hhZG93RmFyUGxhbmUsXG4gICAgfTtcbiAgICBpZiAoIWxpZ2h0Q29tcG9uZW50LmlzU2hhZG93Wk5lYXJGb3JTcG90TGlnaHRBdXRvKSB7XG4gICAgICByaG9kb25pdGVFeHRyYXMuc2hhZG93Wk5lYXJGb3JTcG90TGlnaHQgPSBsaWdodENvbXBvbmVudC5zaGFkb3daTmVhckZvclNwb3RMaWdodDtcbiAgICB9XG4gICAgZ2x0ZkxpZ2h0LmV4dHJhcyA9IHtcbiAgICAgIC4uLihnbHRmTGlnaHQuZXh0cmFzID8/IHt9KSxcbiAgICAgIHJob2Rvbml0ZTogcmhvZG9uaXRlRXh0cmFzLFxuICAgIH07XG5cbiAgICBjb25zdCBsaWdodHNFeHRlbnNpb24gPSB0aGlzLl9fZW5zdXJlTGlnaHRzRXh0ZW5zaW9uKGpzb24pO1xuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSBsaWdodHNFeHRlbnNpb24ubGlnaHRzLmxlbmd0aDtcbiAgICBsaWdodHNFeHRlbnNpb24ubGlnaHRzLnB1c2goZ2x0ZkxpZ2h0KTtcblxuICAgIHRoaXMuX19saWdodENvbXBvbmVudFRvTGlnaHRJbmRleC5zZXQobGlnaHRDb21wb25lbnQsIGxpZ2h0SW5kZXgpO1xuXG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9saWdodHNfcHVuY3R1YWwnKTtcblxuICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5leHRlbnNpb25zKSkge1xuICAgICAgbm9kZS5leHRlbnNpb25zID0ge307XG4gICAgfVxuICAgIG5vZGUuZXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsID0ge1xuICAgICAgbGlnaHQ6IGxpZ2h0SW5kZXgsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIGFuIGFtYmllbnQgbGlnaHQuIEtIUl9saWdodHNfcHVuY3R1YWwgaGFzIG5vIGFtYmllbnQgbGlnaHQgdHlwZSwgc28gdGhlIGxpZ2h0IGlzIHN0b3JlZCBpbiB0aGVcbiAgICogUmhvZG9uaXRlIGV4dHJhcyBvZiB0aGUgbm9kZSAoYG5vZGUuZXh0cmFzLnJob2Rvbml0ZS5hbWJpZW50TGlnaHRgKSwgd2hpY2ggTW9kZWxDb252ZXJ0ZXIgcmVzdG9yZXMuIE90aGVyXG4gICAqIHZpZXdlcnMgc2VlIHRoZSBub2RlIGFzIGFuIGVtcHR5IG5vZGUuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2V4cG9ydEFtYmllbnRMaWdodChsaWdodENvbXBvbmVudDogTGlnaHRDb21wb25lbnQsIG5vZGU6IEdsdGYyTm9kZSkge1xuICAgIGNvbnN0IGNvbG9yID0gbGlnaHRDb21wb25lbnQuY29sb3I7XG4gICAgY29uc3QgYW1iaWVudExpZ2h0OiBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMgPSB7XG4gICAgICBjb2xvcjogW1xuICAgICAgICBOdW1iZXIuaXNGaW5pdGUoY29sb3IueCkgPyBjb2xvci54IDogMSxcbiAgICAgICAgTnVtYmVyLmlzRmluaXRlKGNvbG9yLnkpID8gY29sb3IueSA6IDEsXG4gICAgICAgIE51bWJlci5pc0Zpbml0ZShjb2xvci56KSA/IGNvbG9yLnogOiAxLFxuICAgICAgXSxcbiAgICAgIGludGVuc2l0eTogTnVtYmVyLmlzRmluaXRlKGxpZ2h0Q29tcG9uZW50LmludGVuc2l0eSkgPyBsaWdodENvbXBvbmVudC5pbnRlbnNpdHkgOiAxLFxuICAgIH07XG4gICAgY29uc3QgZXh0cmFzID0gKG5vZGUuZXh0cmFzID8/IHt9KSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICBjb25zdCByaG9kb25pdGVFeHRyYXMgPSAoZXh0cmFzLnJob2Rvbml0ZSA/PyB7fSkgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gICAgbm9kZS5leHRyYXMgPSB7XG4gICAgICAuLi5leHRyYXMsXG4gICAgICByaG9kb25pdGU6IHtcbiAgICAgICAgLi4ucmhvZG9uaXRlRXh0cmFzLFxuICAgICAgICBhbWJpZW50TGlnaHQsXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2Vuc3VyZUxpZ2h0c0V4dGVuc2lvbihqc29uOiBHbHRmMkV4KTogS0hSX2xpZ2h0c19wdW5jdHVhbCB7XG4gICAgaWYgKElzLm5vdC5leGlzdChqc29uLmV4dGVuc2lvbnMpKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgY29uc3Qgcm9vdEV4dGVuc2lvbnMgPSBqc29uLmV4dGVuc2lvbnMgYXMge1xuICAgICAgS0hSX2xpZ2h0c19wdW5jdHVhbD86IEtIUl9saWdodHNfcHVuY3R1YWw7XG4gICAgICBba2V5OiBzdHJpbmddOiB1bmtub3duO1xuICAgIH07XG4gICAgaWYgKElzLm5vdC5leGlzdChyb290RXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsKSkge1xuICAgICAgcm9vdEV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbCA9IHtcbiAgICAgICAgbGlnaHRzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuICAgIHJldHVybiByb290RXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsITtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIHRoZSBncmFwaCBvZiBhIFJheW1hcmNoaW5nQ29tcG9uZW50IGFzIGEgUmhvZG9uaXRlIG5vZGUgZXh0ZW5zaW9uLlxuICAgKiBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgc2hhcmVkIGJ5IGV2ZXJ5IGNvbXBvbmVudCBhbmQgaXMgcmVidWlsdCBieSB0aGVcbiAgICogZWRpdG9yIGZyb20gdGhlIGdyYXBocywgc28gb25seSB0aGUgcGVyLWNvbXBvbmVudCBncmFwaCBpcyBzdG9yZWQgaGVyZS5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgb3V0cHV0IGdsVEYgSlNPTlxuICAgKiBAcGFyYW0gZW50aXR5IC0gVGhlIGVudGl0eSB0byBleHBvcnRcbiAgICogQHBhcmFtIG5vZGUgLSBUaGUgZ2xURiBub2RlIG9mIHRoZSBlbnRpdHlcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZXhwb3J0UmF5bWFyY2hpbmcoanNvbjogR2x0ZjJFeCwgZW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eSwgbm9kZTogR2x0ZjJOb2RlKSB7XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZz8uKCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChyYXltYXJjaGluZ0NvbXBvbmVudCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKElzLm5vdC5leGlzdChub2RlLmV4dGVuc2lvbnMpKSB7XG4gICAgICBub2RlLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgbm9kZS5leHRlbnNpb25zLlJIT0RPTklURV9yYXltYXJjaGluZyA9IHtcbiAgICAgIGdyYXBoOiByYXltYXJjaGluZ0NvbXBvbmVudC5ycm5Kc29uID8/IG51bGwsXG4gICAgICBzZGZTaGFwZVR5cGU6IHJheW1hcmNoaW5nQ29tcG9uZW50LnNkZlNoYXBlVHlwZS5pbmRleCxcbiAgICAgIGlzUGlja2FibGU6IHJheW1hcmNoaW5nQ29tcG9uZW50LmlzUGlja2FibGUsXG4gICAgICBjYXN0U2hhZG93OiByYXltYXJjaGluZ0NvbXBvbmVudC5jYXN0U2hhZG93LFxuICAgIH07XG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ1JIT0RPTklURV9yYXltYXJjaGluZycpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb246IEdsdGYyRXgsIGV4dGVuc2lvbk5hbWU6IHN0cmluZykge1xuICAgIGlmIChqc29uLmV4dGVuc2lvbnNVc2VkLmluZGV4T2YoZXh0ZW5zaW9uTmFtZSkgPT09IC0xKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnNVc2VkLnB1c2goZXh0ZW5zaW9uTmFtZSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZWdpc3Rlck1hdGVyaWFsSW5kZXgocm5NYXRlcmlhbDogTWF0ZXJpYWwgfCB1bmRlZmluZWQsIG1hdGVyaWFsSW5kZXg6IG51bWJlcikge1xuICAgIGlmIChJcy5ub3QuZXhpc3Qocm5NYXRlcmlhbCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgbGV0IGluZGljZXMgPSB0aGlzLl9fbWF0ZXJpYWxUb0dsdGZNYXRlcmlhbEluZGljZXMuZ2V0KHJuTWF0ZXJpYWwpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoaW5kaWNlcykpIHtcbiAgICAgIGluZGljZXMgPSBbXTtcbiAgICAgIHRoaXMuX19tYXRlcmlhbFRvR2x0Zk1hdGVyaWFsSW5kaWNlcy5zZXQocm5NYXRlcmlhbCwgaW5kaWNlcyk7XG4gICAgfVxuICAgIGluZGljZXMucHVzaChtYXRlcmlhbEluZGV4KTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fc2hvdWxkRW1pdFBvaW50ZXJUYXJnZXQodHJhY2tOYW1lOiBzdHJpbmcsIHBvaW50ZXI6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGxldCBleHBvcnRlZFBvaW50ZXJzID0gdGhpcy5fX2V4cG9ydGVkUG9pbnRlclRhcmdldHNCeVRyYWNrLmdldCh0cmFja05hbWUpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoZXhwb3J0ZWRQb2ludGVycykpIHtcbiAgICAgIGV4cG9ydGVkUG9pbnRlcnMgPSBuZXcgU2V0KCk7XG4gICAgICB0aGlzLl9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2suc2V0KHRyYWNrTmFtZSwgZXhwb3J0ZWRQb2ludGVycyk7XG4gICAgfVxuICAgIGlmIChleHBvcnRlZFBvaW50ZXJzLmhhcyhwb2ludGVyKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBleHBvcnRlZFBvaW50ZXJzLmFkZChwb2ludGVyKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fcmVzb2x2ZUFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgdHJhY2tOYW1lOiBzdHJpbmdcbiAgKTogQW5pbWF0aW9uQ2hhbm5lbFRhcmdldE92ZXJyaWRlIHwgbnVsbCB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcGF0aE5hbWUgPSBjaGFubmVsLnRhcmdldC5wYXRoTmFtZSBhcyBBbmltYXRpb25QYXRoTmFtZTtcbiAgICBpZiAodHlwZW9mIHBhdGhOYW1lICE9PSAnc3RyaW5nJykge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICBpZiAoaXNSdW50aW1lT25seUFuaW1hdGlvblBhdGgocGF0aE5hbWUpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUuc3RhcnRzV2l0aCgnbWF0ZXJpYWwvJykpIHtcbiAgICAgIGNvbnN0IHNlbWFudGljID0gcGF0aE5hbWUuc3Vic3RyaW5nKCdtYXRlcmlhbC8nLmxlbmd0aCk7XG4gICAgICByZXR1cm4gdGhpcy5fX3Jlc29sdmVNYXRlcmlhbEFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCBzZW1hbnRpYywgdHJhY2tOYW1lKTtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUuc3RhcnRzV2l0aCgnbGlnaHRfJykpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUxpZ2h0QW5pbWF0aW9uVGFyZ2V0KGpzb24sIGNoYW5uZWwsIHBhdGhOYW1lLCB0cmFja05hbWUpO1xuICAgIH1cblxuICAgIGlmIChwYXRoTmFtZS5zdGFydHNXaXRoKCdjYW1lcmFfJykpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUNhbWVyYUFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCBwYXRoTmFtZSwgdHJhY2tOYW1lKTtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUgPT09ICd2aXNpYmlsaXR5Jykge1xuICAgICAgcmV0dXJuIHRoaXMuX19yZXNvbHZlVmlzaWJpbGl0eUFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCB0cmFja05hbWUpO1xuICAgIH1cblxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jlc29sdmVWaXNpYmlsaXR5QW5pbWF0aW9uVGFyZ2V0KFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgY2hhbm5lbDogQW5pbWF0aW9uQ2hhbm5lbCxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBub2RlSW5kZXggPSAoY2hhbm5lbC50YXJnZXQuZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleDtcbiAgICBpZiAoSXMubm90LmV4aXN0KG5vZGVJbmRleCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IG5vZGUgPSBqc29uLm5vZGVzPy5bbm9kZUluZGV4XTtcbiAgICBpZiAoSXMubm90LmV4aXN0KG5vZGUpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgbG9jYWxWaXNpYmxlID0gY2hhbm5lbC50YXJnZXQuZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5VmlzaWJsZSk7XG4gICAgaWYgKElzLm5vdC5leGlzdChub2RlLmV4dGVuc2lvbnMpKSB7XG4gICAgICBub2RlLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgbm9kZS5leHRlbnNpb25zLktIUl9ub2RlX3Zpc2liaWxpdHkgPSB7XG4gICAgICB2aXNpYmxlOiB0eXBlb2YgbG9jYWxWaXNpYmxlID09PSAnYm9vbGVhbicgPyBsb2NhbFZpc2libGUgOiBjaGFubmVsLnRhcmdldC5lbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSxcbiAgICB9O1xuXG4gICAgY29uc3QgcG9pbnRlciA9IGAvbm9kZXMvJHtub2RlSW5kZXh9L2V4dGVuc2lvbnMvS0hSX25vZGVfdmlzaWJpbGl0eS92aXNpYmxlYDtcbiAgICBpZiAoIXRoaXMuX19zaG91bGRFbWl0UG9pbnRlclRhcmdldCh0cmFja05hbWUsIHBvaW50ZXIpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnS0hSX2FuaW1hdGlvbl9wb2ludGVyJyk7XG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9ub2RlX3Zpc2liaWxpdHknKTtcblxuICAgIHJldHVybiB7XG4gICAgICBwYXRoOiAncG9pbnRlcicsXG4gICAgICBleHRlbnNpb25zOiB7XG4gICAgICAgIEtIUl9hbmltYXRpb25fcG9pbnRlcjoge1xuICAgICAgICAgIHBvaW50ZXIsXG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jlc29sdmVNYXRlcmlhbEFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgc2VtYW50aWM6IHN0cmluZyxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBpbmRpY2VzID0gdGhpcy5fX2ZpbmRNYXRlcmlhbEluZGljZXNGb3JBbmltYXRlZFZhbHVlKHNlbWFudGljLCBjaGFubmVsLmFuaW1hdGVkVmFsdWUpO1xuICAgIGlmIChpbmRpY2VzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgdGhpcy5fX2xvZ1Vuc3VwcG9ydGVkTWF0ZXJpYWxTZW1hbnRpYyhzZW1hbnRpYywgdHJ1ZSk7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBjb25zdCBwb2ludGVyU3VmZml4ID0gdGhpcy5fX2dldE1hdGVyaWFsUG9pbnRlclN1ZmZpeChzZW1hbnRpYyk7XG4gICAgaWYgKElzLm5vdC5leGlzdChwb2ludGVyU3VmZml4KSkge1xuICAgICAgdGhpcy5fX2xvZ1Vuc3VwcG9ydGVkTWF0ZXJpYWxTZW1hbnRpYyhzZW1hbnRpYywgZmFsc2UpO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9hbmltYXRpb25fcG9pbnRlcicpO1xuXG4gICAgY29uc3QgdGFyZ2V0czogQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb25bXSA9IFtdO1xuICAgIGZvciAoY29uc3QgbWF0ZXJpYWxJbmRleCBvZiBpbmRpY2VzKSB7XG4gICAgICBjb25zdCBwb2ludGVyID0gYC9tYXRlcmlhbHMvJHttYXRlcmlhbEluZGV4fSR7cG9pbnRlclN1ZmZpeH1gO1xuICAgICAgaWYgKCF0aGlzLl9fc2hvdWxkRW1pdFBvaW50ZXJUYXJnZXQodHJhY2tOYW1lLCBwb2ludGVyKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIHRhcmdldHMucHVzaCh7XG4gICAgICAgIHBhdGg6ICdwb2ludGVyJyxcbiAgICAgICAgZXh0ZW5zaW9uczoge1xuICAgICAgICAgIEtIUl9hbmltYXRpb25fcG9pbnRlcjoge1xuICAgICAgICAgICAgcG9pbnRlcixcbiAgICAgICAgICB9LFxuICAgICAgICB9LFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHRhcmdldHMubGVuZ3RoID4gMCA/IHRhcmdldHMgOiBudWxsO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19maW5kTWF0ZXJpYWxJbmRpY2VzRm9yQW5pbWF0ZWRWYWx1ZShzZW1hbnRpYzogc3RyaW5nLCBhbmltYXRlZFZhbHVlOiBJQW5pbWF0ZWRWYWx1ZSkge1xuICAgIGNvbnN0IGluZGljZXM6IG51bWJlcltdID0gW107XG4gICAgZm9yIChjb25zdCBbcm5NYXRlcmlhbCwgZ2x0ZkluZGljZXNdIG9mIHRoaXMuX19tYXRlcmlhbFRvR2x0Zk1hdGVyaWFsSW5kaWNlcy5lbnRyaWVzKCkpIHtcbiAgICAgIGNvbnN0IHBhcmFtZXRlciA9IHJuTWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKHNlbWFudGljKTtcbiAgICAgIGlmIChwYXJhbWV0ZXIgPT09IGFuaW1hdGVkVmFsdWUpIHtcbiAgICAgICAgaW5kaWNlcy5wdXNoKC4uLmdsdGZJbmRpY2VzKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIEFycmF5LmZyb20obmV3IFNldChpbmRpY2VzKSk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jlc29sdmVMaWdodEFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgcGF0aE5hbWU6IHN0cmluZyxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IGNoYW5uZWwudGFyZ2V0LmVudGl0eS50cnlUb0dldExpZ2h0Py4oKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGxpZ2h0Q29tcG9uZW50KSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSB0aGlzLl9fbGlnaHRDb21wb25lbnRUb0xpZ2h0SW5kZXguZ2V0KGxpZ2h0Q29tcG9uZW50IGFzIExpZ2h0Q29tcG9uZW50KTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGxpZ2h0SW5kZXgpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBjb25zdCBzdWZmaXggPSBMSUdIVF9QT0lOVEVSX1NVRkZJWF9NQVBbcGF0aE5hbWVdO1xuICAgIGlmIChJcy5ub3QuZXhpc3Qoc3VmZml4KSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3QgcG9pbnRlciA9IGAvZXh0ZW5zaW9ucy9LSFJfbGlnaHRzX3B1bmN0dWFsL2xpZ2h0cy8ke2xpZ2h0SW5kZXh9JHtzdWZmaXh9YDtcbiAgICBpZiAoIXRoaXMuX19zaG91bGRFbWl0UG9pbnRlclRhcmdldCh0cmFja05hbWUsIHBvaW50ZXIpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnS0hSX2FuaW1hdGlvbl9wb2ludGVyJyk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcGF0aDogJ3BvaW50ZXInLFxuICAgICAgZXh0ZW5zaW9uczoge1xuICAgICAgICBLSFJfYW5pbWF0aW9uX3BvaW50ZXI6IHtcbiAgICAgICAgICBwb2ludGVyLFxuICAgICAgICB9LFxuICAgICAgfSxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZXNvbHZlQ2FtZXJhQW5pbWF0aW9uVGFyZ2V0KFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgY2hhbm5lbDogQW5pbWF0aW9uQ2hhbm5lbCxcbiAgICBwYXRoTmFtZTogc3RyaW5nLFxuICAgIHRyYWNrTmFtZTogc3RyaW5nXG4gICk6IEFuaW1hdGlvbkNoYW5uZWxUYXJnZXRPdmVycmlkZSB8IG51bGwge1xuICAgIGNvbnN0IGNhbWVyYUNvbXBvbmVudCA9IGNoYW5uZWwudGFyZ2V0LmVudGl0eS50cnlUb0dldENhbWVyYT8uKCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChjYW1lcmFDb21wb25lbnQpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgY2FtZXJhSW5kZXggPSB0aGlzLl9fY2FtZXJhQ29tcG9uZW50VG9DYW1lcmFJbmRleC5nZXQoY2FtZXJhQ29tcG9uZW50IGFzIENhbWVyYUNvbXBvbmVudCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChjYW1lcmFJbmRleCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IHN1ZmZpeCA9IHRoaXMuX19nZXRDYW1lcmFQb2ludGVyU3VmZml4KHBhdGhOYW1lLCBjYW1lcmFDb21wb25lbnQgYXMgQ2FtZXJhQ29tcG9uZW50KTtcbiAgICBpZiAoSXMubm90LmV4aXN0KHN1ZmZpeCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IHBvaW50ZXIgPSBgL2NhbWVyYXMvJHtjYW1lcmFJbmRleH0ke3N1ZmZpeH1gO1xuICAgIGlmICghdGhpcy5fX3Nob3VsZEVtaXRQb2ludGVyVGFyZ2V0KHRyYWNrTmFtZSwgcG9pbnRlcikpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIHRoaXMuX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb24sICdLSFJfYW5pbWF0aW9uX3BvaW50ZXInKTtcblxuICAgIHJldHVybiB7XG4gICAgICBwYXRoOiAncG9pbnRlcicsXG4gICAgICBleHRlbnNpb25zOiB7XG4gICAgICAgIEtIUl9hbmltYXRpb25fcG9pbnRlcjoge1xuICAgICAgICAgIHBvaW50ZXIsXG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldE1hdGVyaWFsUG9pbnRlclN1ZmZpeChzZW1hbnRpYzogc3RyaW5nKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBkaXJlY3QgPSBNQVRFUklBTF9QT0lOVEVSX1NVRkZJWF9NQVBbc2VtYW50aWNdO1xuICAgIGlmIChJcy5leGlzdChkaXJlY3QpKSB7XG4gICAgICByZXR1cm4gZGlyZWN0O1xuICAgIH1cblxuICAgIGNvbnN0IHRyYW5zZm9ybU1hdGNoID0gc2VtYW50aWMubWF0Y2goL14oLiopVHJhbnNmb3JtKE9mZnNldHxTY2FsZXxSb3RhdGlvbikkLyk7XG4gICAgaWYgKHRyYW5zZm9ybU1hdGNoKSB7XG4gICAgICBjb25zdCB0ZXh0dXJlTmFtZSA9IHRyYW5zZm9ybU1hdGNoWzFdO1xuICAgICAgY29uc3QgdHJhbnNmb3JtVHlwZSA9IHRyYW5zZm9ybU1hdGNoWzJdO1xuICAgICAgY29uc3QgdGV4dHVyZVBhdGggPSBNQVRFUklBTF9URVhUVVJFX1BBVEhTW3RleHR1cmVOYW1lXTtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QodGV4dHVyZVBhdGgpKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBjb25zdCBwcm9wZXJ0eSA9IHRyYW5zZm9ybVR5cGUudG9Mb3dlckNhc2UoKTtcbiAgICAgIHJldHVybiBgJHt0ZXh0dXJlUGF0aH0vZXh0ZW5zaW9ucy9LSFJfdGV4dHVyZV90cmFuc2Zvcm0vJHtwcm9wZXJ0eX1gO1xuICAgIH1cblxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2xvZ1Vuc3VwcG9ydGVkTWF0ZXJpYWxTZW1hbnRpYyhzZW1hbnRpYzogc3RyaW5nLCBtaXNzaW5nTWF0ZXJpYWw6IGJvb2xlYW4pIHtcbiAgICBpZiAodGhpcy5fX3dhcm5lZE1hdGVyaWFsU2VtYW50aWNzLmhhcyhzZW1hbnRpYykpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5fX3dhcm5lZE1hdGVyaWFsU2VtYW50aWNzLmFkZChzZW1hbnRpYyk7XG4gICAgaWYgKG1pc3NpbmdNYXRlcmlhbCkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgS0hSX2FuaW1hdGlvbl9wb2ludGVyOiBObyBtYXRlcmlhbCBwYXJhbWV0ZXIgZm91bmQgZm9yIHNlbWFudGljIFwiJHtzZW1hbnRpY31cIi5gKTtcbiAgICB9IGVsc2Uge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgS0hSX2FuaW1hdGlvbl9wb2ludGVyOiBVbnN1cHBvcnRlZCBtYXRlcmlhbCBzZW1hbnRpYyBcIiR7c2VtYW50aWN9XCIuIEFuaW1hdGlvbiBza2lwcGVkLmApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0Q2FtZXJhUG9pbnRlclN1ZmZpeChwYXRoTmFtZTogc3RyaW5nLCBjYW1lcmFDb21wb25lbnQ6IENhbWVyYUNvbXBvbmVudCk6IHN0cmluZyB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgdHlwZSA9IGNhbWVyYUNvbXBvbmVudC50eXBlO1xuICAgIHN3aXRjaCAocGF0aE5hbWUpIHtcbiAgICAgIGNhc2UgJ2NhbWVyYV96bmVhcic6XG4gICAgICAgIHJldHVybiB0eXBlID09PSBDYW1lcmFUeXBlLlBlcnNwZWN0aXZlID8gJy9wZXJzcGVjdGl2ZS96bmVhcicgOiAnL29ydGhvZ3JhcGhpYy96bmVhcic7XG4gICAgICBjYXNlICdjYW1lcmFfemZhcic6XG4gICAgICAgIHJldHVybiB0eXBlID09PSBDYW1lcmFUeXBlLlBlcnNwZWN0aXZlID8gJy9wZXJzcGVjdGl2ZS96ZmFyJyA6ICcvb3J0aG9ncmFwaGljL3pmYXInO1xuICAgICAgY2FzZSAnY2FtZXJhX2ZvdnknOlxuICAgICAgICByZXR1cm4gdHlwZSA9PT0gQ2FtZXJhVHlwZS5QZXJzcGVjdGl2ZSA/ICcvcGVyc3BlY3RpdmUveWZvdicgOiB1bmRlZmluZWQ7XG4gICAgICBjYXNlICdjYW1lcmFfeG1hZyc6XG4gICAgICAgIHJldHVybiB0eXBlID09PSBDYW1lcmFUeXBlLk9ydGhvZ3JhcGhpYyA/ICcvb3J0aG9ncmFwaGljL3htYWcnIDogdW5kZWZpbmVkO1xuICAgICAgY2FzZSAnY2FtZXJhX3ltYWcnOlxuICAgICAgICByZXR1cm4gdHlwZSA9PT0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWMgPyAnL29ydGhvZ3JhcGhpYy95bWFnJyA6IHVuZGVmaW5lZDtcbiAgICAgIGRlZmF1bHQ6XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgZ2xURjIgbWF0ZXJpYWxzIGFuZCB0ZXh0dXJlcyBmcm9tIFJob2Rvbml0ZSBtYXRlcmlhbHMuXG4gICAqXG4gICAqIFByb2Nlc3NlcyBhbGwgbWF0ZXJpYWxzIHVzZWQgYnkgbWVzaCBlbnRpdGllcywgY29udmVydGluZyBSaG9kb25pdGUgbWF0ZXJpYWxcbiAgICogcHJvcGVydGllcyB0byBnbFRGMiBQQlIgZm9ybWF0LiBIYW5kbGVzIHRleHR1cmUgZXh0cmFjdGlvbiwgb3B0aW1pemF0aW9uLFxuICAgKiBhbmQgcHJvcGVyIGZvcm1hdCBjb252ZXJzaW9uIGluY2x1ZGluZyBzdXBwb3J0IGZvciB2YXJpb3VzIG1hdGVyaWFsIGV4dGVuc2lvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnQgdG8gcG9wdWxhdGUgd2l0aCBtYXRlcmlhbHNcbiAgICogQHBhcmFtIGVudGl0aWVzIC0gTWVzaCBlbnRpdGllcyBjb250YWluaW5nIG1hdGVyaWFscyB0byBjb252ZXJ0XG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgb3B0aW9ucyBhZmZlY3RpbmcgbWF0ZXJpYWwgcHJvY2Vzc2luZ1xuICAgKiBAcmV0dXJucyBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiBhbGwgbWF0ZXJpYWxzIGFuZCB0ZXh0dXJlcyBhcmUgcHJvY2Vzc2VkXG4gICAqL1xuICBzdGF0aWMgYXN5bmMgX19jcmVhdGVNYXRlcmlhbHMoanNvbjogR2x0ZjJFeCwgZW50aXRpZXM6IElNZXNoRW50aXR5W10sIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50cykge1xuICAgIGxldCBjb3VudE1lc2ggPSAwO1xuICAgIGNvbnN0IHByb21pc2VzOiBQcm9taXNlPGFueT5bXSA9IFtdO1xuICAgIGNvbnN0IHZhcmlhbnROYW1lVG9JbmRleCA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG4gICAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5LnB1c2goMCk7XG4gICAgY29uc3QgYnVmZmVySWR4ID0ganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5Lmxlbmd0aCAtIDE7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGVudGl0aWVzLmxlbmd0aDsgaSsrKSB7XG4gICAgICBjb25zdCBlbnRpdHkgPSBlbnRpdGllc1tpXTtcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICBpZiAobWVzaENvbXBvbmVudD8ubWVzaCkge1xuICAgICAgICBjb25zdCBnbHRmMk1lc2ggPSBqc29uLm1lc2hlcyFbY291bnRNZXNoKytdO1xuICAgICAgICBhd2FpdCB0aGlzLl9fcHJvY2Vzc01lc2hQcmltaXRpdmVzKFxuICAgICAgICAgIGpzb24sXG4gICAgICAgICAgbWVzaENvbXBvbmVudC5tZXNoLFxuICAgICAgICAgIGdsdGYyTWVzaCxcbiAgICAgICAgICBwcm9taXNlcyxcbiAgICAgICAgICBidWZmZXJJZHgsXG4gICAgICAgICAgb3B0aW9uLFxuICAgICAgICAgIHZhcmlhbnROYW1lVG9JbmRleFxuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBQcm9taXNlLmFsbChwcm9taXNlcyk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX3Byb2Nlc3NNZXNoUHJpbWl0aXZlcyhcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIG1lc2g6IE1lc2gsXG4gICAgZ2x0ZjJNZXNoOiBHbHRmMk1lc2gsXG4gICAgcHJvbWlzZXM6IFByb21pc2U8YW55PltdLFxuICAgIGJ1ZmZlcklkeDogbnVtYmVyLFxuICAgIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50cyxcbiAgICB2YXJpYW50TmFtZVRvSW5kZXg6IE1hcDxzdHJpbmcsIG51bWJlcj5cbiAgKSB7XG4gICAgY29uc3QgcHJpbWl0aXZlQ291bnQgPSBtZXNoLmdldFByaW1pdGl2ZU51bWJlcigpO1xuICAgIGZvciAobGV0IGogPSAwOyBqIDwgcHJpbWl0aXZlQ291bnQ7IGorKykge1xuICAgICAgY29uc3Qgcm5QcmltaXRpdmUgPSBtZXNoLmdldFByaW1pdGl2ZUF0KGopO1xuICAgICAgY29uc3QgcHJpbWl0aXZlID0gZ2x0ZjJNZXNoLnByaW1pdGl2ZXNbal07XG4gICAgICBjb25zdCBybk1hdGVyaWFsID0gcm5QcmltaXRpdmUubWF0ZXJpYWwhO1xuXG4gICAgICBjb25zdCBtYXRlcmlhbCA9IGF3YWl0IHRoaXMuX19jcmVhdGVNYXRlcmlhbEZyb21SaG9kb25pdGUoanNvbiwgcm5NYXRlcmlhbCwgcHJvbWlzZXMsIGJ1ZmZlcklkeCwgb3B0aW9uKTtcbiAgICAgIGNvbnN0IG1hdGVyaWFsSW5kZXggPSBqc29uLm1hdGVyaWFscy5sZW5ndGg7XG4gICAgICBqc29uLm1hdGVyaWFscy5wdXNoKG1hdGVyaWFsKTtcbiAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbCA9IG1hdGVyaWFsSW5kZXg7XG4gICAgICB0aGlzLl9fcmVnaXN0ZXJNYXRlcmlhbEluZGV4KHJuTWF0ZXJpYWwsIG1hdGVyaWFsSW5kZXgpO1xuICAgICAgX19wcnVuZVVudXNlZFZlcnRleEF0dHJpYnV0ZXMocHJpbWl0aXZlLCBtYXRlcmlhbCk7XG5cbiAgICAgIGF3YWl0IHRoaXMuX19leHBvcnRNYXRlcmlhbFZhcmlhbnRzKFxuICAgICAgICBqc29uLFxuICAgICAgICByblByaW1pdGl2ZSxcbiAgICAgICAgcHJpbWl0aXZlLFxuICAgICAgICBwcm9taXNlcyxcbiAgICAgICAgYnVmZmVySWR4LFxuICAgICAgICBvcHRpb24sXG4gICAgICAgIHZhcmlhbnROYW1lVG9JbmRleCxcbiAgICAgICAgbWF0ZXJpYWxJbmRleFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX2V4cG9ydE1hdGVyaWFsVmFyaWFudHMoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICByblByaW1pdGl2ZTogUHJpbWl0aXZlLFxuICAgIHByaW1pdGl2ZTogR2x0ZjJNZXNoWydwcmltaXRpdmVzJ11bbnVtYmVyXSxcbiAgICBwcm9taXNlczogUHJvbWlzZTxhbnk+W10sXG4gICAgYnVmZmVySWR4OiBudW1iZXIsXG4gICAgb3B0aW9uOiBHbHRmMkV4cG9ydGVyQXJndW1lbnRzLFxuICAgIHZhcmlhbnROYW1lVG9JbmRleDogTWFwPHN0cmluZywgbnVtYmVyPixcbiAgICBiYXNlTWF0ZXJpYWxJbmRleDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IHZhcmlhbnROYW1lcyA9IHJuUHJpbWl0aXZlLmdldFZhcmlhbnROYW1lcygpO1xuICAgIGlmICh2YXJpYW50TmFtZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgbWFwcGluZ3M6IEtIUl9tYXRlcmlhbHNfdmFyaWFudHNfUHJpbWl0aXZlRXh0ZW5zaW9uWydtYXBwaW5ncyddID0gW107XG5cbiAgICBmb3IgKGNvbnN0IHZhcmlhbnROYW1lIG9mIHZhcmlhbnROYW1lcykge1xuICAgICAgaWYgKElzLm5vdC5leGlzdCh2YXJpYW50TmFtZSkgfHwgdmFyaWFudE5hbWUubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgY29uc3QgdmFyaWFudE1hdGVyaWFsID0gcm5QcmltaXRpdmUuZ2V0VmFyaWFudE1hdGVyaWFsKHZhcmlhbnROYW1lKTtcbiAgICAgIGlmICh2YXJpYW50TWF0ZXJpYWwgPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgbGV0IG1hdGVyaWFsSW5kZXggPSBiYXNlTWF0ZXJpYWxJbmRleDtcbiAgICAgIGlmICh2YXJpYW50TWF0ZXJpYWwgIT09IHJuUHJpbWl0aXZlLm1hdGVyaWFsKSB7XG4gICAgICAgIGNvbnN0IGdsdGZWYXJpYW50TWF0ZXJpYWwgPSBhd2FpdCB0aGlzLl9fY3JlYXRlTWF0ZXJpYWxGcm9tUmhvZG9uaXRlKFxuICAgICAgICAgIGpzb24sXG4gICAgICAgICAgdmFyaWFudE1hdGVyaWFsLFxuICAgICAgICAgIHByb21pc2VzLFxuICAgICAgICAgIGJ1ZmZlcklkeCxcbiAgICAgICAgICBvcHRpb25cbiAgICAgICAgKTtcbiAgICAgICAgbWF0ZXJpYWxJbmRleCA9IGpzb24ubWF0ZXJpYWxzLmxlbmd0aDtcbiAgICAgICAganNvbi5tYXRlcmlhbHMucHVzaChnbHRmVmFyaWFudE1hdGVyaWFsKTtcbiAgICAgICAgdGhpcy5fX3JlZ2lzdGVyTWF0ZXJpYWxJbmRleCh2YXJpYW50TWF0ZXJpYWwsIG1hdGVyaWFsSW5kZXgpO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB2YXJpYW50SW5kZXggPSB0aGlzLl9fZW5zdXJlVmFyaWFudEluZGV4KGpzb24sIHZhcmlhbnROYW1lLCB2YXJpYW50TmFtZVRvSW5kZXgpO1xuICAgICAgbWFwcGluZ3MucHVzaCh7XG4gICAgICAgIG1hdGVyaWFsOiBtYXRlcmlhbEluZGV4LFxuICAgICAgICB2YXJpYW50czogW3ZhcmlhbnRJbmRleF0sXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICBpZiAobWFwcGluZ3MubGVuZ3RoID09PSAwKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgcHJpbWl0aXZlLmV4dGVuc2lvbnMgPSBwcmltaXRpdmUuZXh0ZW5zaW9ucyA/PyB7fTtcbiAgICBjb25zdCBwcmltaXRpdmVFeHRlbnNpb25zID0gcHJpbWl0aXZlLmV4dGVuc2lvbnMgYXMge1xuICAgICAgS0hSX21hdGVyaWFsc192YXJpYW50cz86IEtIUl9tYXRlcmlhbHNfdmFyaWFudHNfUHJpbWl0aXZlRXh0ZW5zaW9uO1xuICAgICAgW2tleTogc3RyaW5nXTogdW5rbm93bjtcbiAgICB9O1xuXG4gICAgaWYgKElzLmV4aXN0KHByaW1pdGl2ZUV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cykpIHtcbiAgICAgIHByaW1pdGl2ZUV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cyEubWFwcGluZ3MucHVzaCguLi5tYXBwaW5ncyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHByaW1pdGl2ZUV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cyA9IHtcbiAgICAgICAgbWFwcGluZ3MsXG4gICAgICB9O1xuICAgIH1cblxuICAgIHRoaXMuX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb24sICdLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzJyk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2Vuc3VyZVZhcmlhbnRJbmRleChqc29uOiBHbHRmMkV4LCB2YXJpYW50TmFtZTogc3RyaW5nLCB2YXJpYW50TmFtZVRvSW5kZXg6IE1hcDxzdHJpbmcsIG51bWJlcj4pIHtcbiAgICBsZXQgdmFyaWFudEluZGV4ID0gdmFyaWFudE5hbWVUb0luZGV4LmdldCh2YXJpYW50TmFtZSk7XG4gICAgaWYgKHZhcmlhbnRJbmRleCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICByZXR1cm4gdmFyaWFudEluZGV4O1xuICAgIH1cblxuICAgIGNvbnN0IG1hdGVyaWFsVmFyaWFudHNFeHRlbnNpb24gPSB0aGlzLl9fZW5zdXJlTWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbihqc29uKTtcbiAgICB2YXJpYW50SW5kZXggPSBtYXRlcmlhbFZhcmlhbnRzRXh0ZW5zaW9uLnZhcmlhbnRzLmxlbmd0aDtcbiAgICBtYXRlcmlhbFZhcmlhbnRzRXh0ZW5zaW9uLnZhcmlhbnRzLnB1c2goe1xuICAgICAgbmFtZTogdmFyaWFudE5hbWUsXG4gICAgfSk7XG4gICAgdmFyaWFudE5hbWVUb0luZGV4LnNldCh2YXJpYW50TmFtZSwgdmFyaWFudEluZGV4KTtcbiAgICByZXR1cm4gdmFyaWFudEluZGV4O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19lbnN1cmVNYXRlcmlhbFZhcmlhbnRzRXh0ZW5zaW9uKGpzb246IEdsdGYyRXgpOiBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzIHtcbiAgICBpZiAoSXMubm90LmV4aXN0KGpzb24uZXh0ZW5zaW9ucykpIHtcbiAgICAgIGpzb24uZXh0ZW5zaW9ucyA9IHt9O1xuICAgIH1cblxuICAgIGNvbnN0IHJvb3RFeHRlbnNpb25zID0ganNvbi5leHRlbnNpb25zIGFzIHtcbiAgICAgIEtIUl9tYXRlcmlhbHNfdmFyaWFudHM/OiBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzO1xuICAgICAgW2tleTogc3RyaW5nXTogdW5rbm93bjtcbiAgICB9O1xuXG4gICAgaWYgKElzLm5vdC5leGlzdChyb290RXh0ZW5zaW9ucy5LSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzKSkge1xuICAgICAgcm9vdEV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cyA9IHtcbiAgICAgICAgdmFyaWFudHM6IFtdLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICByZXR1cm4gcm9vdEV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cztcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIGFzeW5jIF9fY3JlYXRlTWF0ZXJpYWxGcm9tUmhvZG9uaXRlKFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgcm5NYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJvbWlzZXM6IFByb21pc2U8YW55PltdLFxuICAgIGJ1ZmZlcklkeDogbnVtYmVyLFxuICAgIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50c1xuICApOiBQcm9taXNlPEdsdGYyTWF0ZXJpYWxFeD4ge1xuICAgIGNvbnN0IG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXggPSB7XG4gICAgICBwYnJNZXRhbGxpY1JvdWdobmVzczoge1xuICAgICAgICBtZXRhbGxpY0ZhY3RvcjogMS4wLFxuICAgICAgICByb3VnaG5lc3NGYWN0b3I6IDEuMCxcbiAgICAgIH0sXG4gICAgfTtcblxuICAgIGlmIChJcy5leGlzdChybk1hdGVyaWFsKSkge1xuICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBpcyBhIG5vZGUtYmFzZWQgY3VzdG9tIHNoYWRlciBtYXRlcmlhbFxuICAgICAgaWYgKHJuTWF0ZXJpYWwuaXNOb2RlQmFzZWRNYXRlcmlhbCAmJiBybk1hdGVyaWFsLnNoYWRlck5vZGVKc29uICE9IG51bGwpIHtcbiAgICAgICAgYXdhaXQgdGhpcy5fX3NldHVwTm9kZUJhc2VkTWF0ZXJpYWxFeHRlbnNpb24obWF0ZXJpYWwsIHJuTWF0ZXJpYWwsIGpzb24sIHByb21pc2VzLCBidWZmZXJJZHgsIG9wdGlvbik7XG4gICAgICAgIC8vIFNraXAgbm9ybWFsIFBCUiBtYXRlcmlhbCBzZXR1cCBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHNcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGF3YWl0IHRoaXMuX19zZXR1cE1hdGVyaWFsKG1hdGVyaWFsLCBybk1hdGVyaWFsLCBqc29uLCBwcm9taXNlcywgYnVmZmVySWR4LCBvcHRpb24pO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBtYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHRoZSBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uIGZvciBub2RlLWJhc2VkIG1hdGVyaWFscy5cbiAgICpcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIGdsVEYgbWF0ZXJpYWwgdG8gYWRkIHRoZSBleHRlbnNpb24gdG9cbiAgICogQHBhcmFtIHJuTWF0ZXJpYWwgLSBUaGUgUmhvZG9uaXRlIG1hdGVyaWFsIGNvbnRhaW5pbmcgbm9kZS1iYXNlZCBzaGFkZXIgZGF0YVxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGIEpTT04gZG9jdW1lbnRcbiAgICogQHBhcmFtIHByb21pc2VzIC0gQXJyYXkgdG8gY29sbGVjdCBhc3luYyBvcGVyYXRpb25zXG4gICAqIEBwYXJhbSBidWZmZXJJZHggLSBUaGUgYnVmZmVyIGluZGV4IGZvciB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbiAtIEV4cG9ydCBvcHRpb25zXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX3NldHVwTm9kZUJhc2VkTWF0ZXJpYWxFeHRlbnNpb24oXG4gICAgbWF0ZXJpYWw6IEdsdGYyTWF0ZXJpYWxFeCxcbiAgICBybk1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIHByb21pc2VzOiBQcm9taXNlPGFueT5bXSxcbiAgICBidWZmZXJJZHg6IG51bWJlcixcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHNcbiAgKSB7XG4gICAgY29uc3QgRVhURU5TSU9OX05BTUUgPSAnUkhPRE9OSVRFX21hdGVyaWFsc19ub2RlJztcblxuICAgIC8vIEVuc3VyZSBleHRlbnNpb25zIG9iamVjdCBleGlzdHMgb24gbWF0ZXJpYWxcbiAgICBpZiAoIW1hdGVyaWFsLmV4dGVuc2lvbnMpIHtcbiAgICAgIG1hdGVyaWFsLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG5cbiAgICAvLyBVc2Ugc2hhZGVyTm9kZUZpbGVOYW1lIGlmIHNldCwgb3RoZXJ3aXNlIGdlbmVyYXRlIGEgZGVmYXVsdCBuYW1lXG4gICAgY29uc3Qgcm1uRmlsZU5hbWUgPSBybk1hdGVyaWFsLnNoYWRlck5vZGVGaWxlTmFtZSA/PyBgJHtybk1hdGVyaWFsLm1hdGVyaWFsVHlwZU5hbWV9XyR7cm5NYXRlcmlhbC5tYXRlcmlhbFVJRH0ucm1uYDtcblxuICAgIC8vIENyZWF0ZSB0aGUgZXh0ZW5zaW9uIGRhdGFcbiAgICBjb25zdCBleHRlbnNpb25EYXRhOiB7XG4gICAgICB1cmk6IHN0cmluZztcbiAgICAgIHVuaWZvcm1zPzogeyBbbmFtZTogc3RyaW5nXTogbnVtYmVyIHwgbnVtYmVyW10gfCB7IGluZGV4OiBudW1iZXIgfSB9O1xuICAgIH0gPSB7XG4gICAgICB1cmk6IGAuLyR7cm1uRmlsZU5hbWV9YCxcbiAgICB9O1xuXG4gICAgLy8gQWRkIHVuaWZvcm1zIGlmIHRoZXkgZXhpc3RcbiAgICBpZiAocm5NYXRlcmlhbC5zaGFkZXJOb2RlVW5pZm9ybXMgIT0gbnVsbCkge1xuICAgICAgZXh0ZW5zaW9uRGF0YS51bmlmb3JtcyA9IHsgLi4ucm5NYXRlcmlhbC5zaGFkZXJOb2RlVW5pZm9ybXMgfTtcbiAgICB9XG5cbiAgICAvLyBQcm9jZXNzIHRleHR1cmUgcGFyYW1ldGVycyBmcm9tIHRoZSBtYXRlcmlhbFxuICAgIGNvbnN0IHRleHR1cmVVbmlmb3JtcyA9IGF3YWl0IHRoaXMuX19wcm9jZXNzTm9kZUJhc2VkTWF0ZXJpYWxUZXh0dXJlcyhcbiAgICAgIHJuTWF0ZXJpYWwsXG4gICAgICBqc29uLFxuICAgICAgcHJvbWlzZXMsXG4gICAgICBidWZmZXJJZHgsXG4gICAgICBvcHRpb25cbiAgICApO1xuXG4gICAgLy8gTWVyZ2UgdGV4dHVyZSB1bmlmb3JtcyBpbnRvIHRoZSBleHRlbnNpb24gZGF0YVxuICAgIGlmIChPYmplY3Qua2V5cyh0ZXh0dXJlVW5pZm9ybXMpLmxlbmd0aCA+IDApIHtcbiAgICAgIGlmICghZXh0ZW5zaW9uRGF0YS51bmlmb3Jtcykge1xuICAgICAgICBleHRlbnNpb25EYXRhLnVuaWZvcm1zID0ge307XG4gICAgICB9XG4gICAgICBPYmplY3QuYXNzaWduKGV4dGVuc2lvbkRhdGEudW5pZm9ybXMsIHRleHR1cmVVbmlmb3Jtcyk7XG4gICAgfVxuXG4gICAgbWF0ZXJpYWwuZXh0ZW5zaW9uc1tFWFRFTlNJT05fTkFNRV0gPSBleHRlbnNpb25EYXRhO1xuXG4gICAgLy8gRW5zdXJlIHRoZSBleHRlbnNpb24gaXMgbGlzdGVkIGluIGV4dGVuc2lvbnNVc2VkXG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgRVhURU5TSU9OX05BTUUpO1xuICB9XG5cbiAgLyoqXG4gICAqIFByb2Nlc3NlcyB0ZXh0dXJlIHBhcmFtZXRlcnMgZnJvbSBhIG5vZGUtYmFzZWQgbWF0ZXJpYWwgYW5kIGV4cG9ydHMgdGhlbSB0byBnbFRGIGZvcm1hdC5cbiAgICpcbiAgICogQHBhcmFtIHJuTWF0ZXJpYWwgLSBUaGUgUmhvZG9uaXRlIG1hdGVyaWFsIGNvbnRhaW5pbmcgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYgSlNPTiBkb2N1bWVudFxuICAgKiBAcGFyYW0gcHJvbWlzZXMgLSBBcnJheSB0byBjb2xsZWN0IGFzeW5jIG9wZXJhdGlvbnNcbiAgICogQHBhcmFtIGJ1ZmZlcklkeCAtIFRoZSBidWZmZXIgaW5kZXggZm9yIHRleHR1cmUgZGF0YVxuICAgKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnNcbiAgICogQHJldHVybnMgT2JqZWN0IG1hcHBpbmcgdGV4dHVyZSBuYW1lcyB0byB0aGVpciBnbFRGIHRleHR1cmUgaW5kaWNlc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19wcm9jZXNzTm9kZUJhc2VkTWF0ZXJpYWxUZXh0dXJlcyhcbiAgICBybk1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIHByb21pc2VzOiBQcm9taXNlPGFueT5bXSxcbiAgICBidWZmZXJJZHg6IG51bWJlcixcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMsXG4gICAgc2VtYW50aWNGaWx0ZXI6IChzZW1hbnRpYzogc3RyaW5nKSA9PiBib29sZWFuID0gKCkgPT4gdHJ1ZVxuICApOiBQcm9taXNlPHsgW25hbWU6IHN0cmluZ106IHsgaW5kZXg6IG51bWJlciB9IH0+IHtcbiAgICBjb25zdCB0ZXh0dXJlVW5pZm9ybXM6IHsgW25hbWU6IHN0cmluZ106IHsgaW5kZXg6IG51bWJlciB9IH0gPSB7fTtcbiAgICBjb25zdCBleGlzdGVkSW1hZ2VzOiBzdHJpbmdbXSA9IFtdO1xuXG4gICAgLy8gSGVscGVyIGZ1bmN0aW9uIHRvIHByb2Nlc3Mgc2FtcGxlclxuICAgIGNvbnN0IHByb2Nlc3NTYW1wbGVyID0gKHJuU2FtcGxlcj86IFNhbXBsZXIpID0+IHtcbiAgICAgIGNvbnN0IGdsdGYyVGV4dHVyZVNhbXBsZXI6IEdsdGYyVGV4dHVyZVNhbXBsZXIgPSB7XG4gICAgICAgIG1hZ0ZpbHRlcjogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIubWFnRmlsdGVyLmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIuaW5kZXgsXG4gICAgICAgIG1pbkZpbHRlcjogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIubWluRmlsdGVyLmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIuaW5kZXgsXG4gICAgICAgIHdyYXBTOiByblNhbXBsZXIgIT0gbnVsbCA/IHJuU2FtcGxlci53cmFwUy5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuVGV4dHVyZVdyYXBTLmluZGV4LFxuICAgICAgICB3cmFwVDogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIud3JhcFQuaW5kZXggOiBUZXh0dXJlUGFyYW1ldGVyLlRleHR1cmVXcmFwVC5pbmRleCxcbiAgICAgIH07XG5cbiAgICAgIGxldCBzYW1wbGVySWR4ID0ganNvbi5zYW1wbGVycy5maW5kSW5kZXgoc2FtcGxlciA9PiB7XG4gICAgICAgIHJldHVybiBpc1NhbWVHbFRGMlRleHR1cmVTYW1wbGVyKGdsdGYyVGV4dHVyZVNhbXBsZXIsIHNhbXBsZXIpO1xuICAgICAgfSk7XG4gICAgICBpZiAoc2FtcGxlcklkeCA9PT0gLTEpIHtcbiAgICAgICAganNvbi5zYW1wbGVycy5wdXNoKGdsdGYyVGV4dHVyZVNhbXBsZXIpO1xuICAgICAgICBzYW1wbGVySWR4ID0ganNvbi5zYW1wbGVycy5sZW5ndGggLSAxO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHNhbXBsZXJJZHg7XG4gICAgfTtcblxuICAgIC8vIEhlbHBlciBmdW5jdGlvbiB0byBwcm9jZXNzIGltYWdlXG4gICAgY29uc3QgcHJvY2Vzc0ltYWdlID0gKHJuVGV4dHVyZTogQWJzdHJhY3RUZXh0dXJlKSA9PiB7XG4gICAgICBsZXQgaW1hZ2VJbmRleCA9IGpzb24uaW1hZ2VzLmxlbmd0aDtcbiAgICAgIGxldCBtYXRjaCA9IGZhbHNlO1xuICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBqc29uLmltYWdlcy5sZW5ndGg7IGsrKykge1xuICAgICAgICBjb25zdCBpbWFnZSA9IGpzb24uaW1hZ2VzIVtrXTtcbiAgICAgICAgY29uc3QgZXhpc3RpbmdUZXh0dXJlVWlkID0gaW1hZ2UuZXh0cmFzPy5yblRleHR1cmVVSUQ7XG4gICAgICAgIGlmIChJcy5leGlzdChleGlzdGluZ1RleHR1cmVVaWQpICYmIGV4aXN0aW5nVGV4dHVyZVVpZCA9PT0gcm5UZXh0dXJlLnRleHR1cmVVSUQpIHtcbiAgICAgICAgICBpbWFnZUluZGV4ID0gaztcbiAgICAgICAgICBtYXRjaCA9IHRydWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKCFtYXRjaCkge1xuICAgICAgICBjb25zdCBnbFRGMkltYWdlRXg6IEdsdGYySW1hZ2VFeCA9IHtcbiAgICAgICAgICB1cmk6IHJuVGV4dHVyZS5uYW1lLFxuICAgICAgICAgIC8vIEdMQiBleHBvcnRzIGRyb3AgdGhlIHVyaSwgc28ga2VlcCB0aGUgdGV4dHVyZSBuYW1lIGZvciB0aGUgaW1wb3J0ZXIuXG4gICAgICAgICAgbmFtZTogcm5UZXh0dXJlLm5hbWUgfHwgdW5kZWZpbmVkLFxuICAgICAgICAgIGV4dHJhczoge1xuICAgICAgICAgICAgcm5UZXh0dXJlVUlEOiByblRleHR1cmUudGV4dHVyZVVJRCxcbiAgICAgICAgICB9LFxuICAgICAgICB9O1xuXG4gICAgICAgIGlmIChleGlzdGVkSW1hZ2VzLmluZGV4T2Yocm5UZXh0dXJlLm5hbWUpICE9PSAtMSkge1xuICAgICAgICAgIGdsVEYySW1hZ2VFeC51cmkgKz0gYF8ke3JuVGV4dHVyZS50ZXh0dXJlVUlEfWA7XG4gICAgICAgIH1cblxuICAgICAgICBleGlzdGVkSW1hZ2VzLnB1c2goZ2xURjJJbWFnZUV4LnVyaSEpO1xuXG4gICAgICAgIGlmIChJcy5ub3QuZXhpc3QoZ2xURjJJbWFnZUV4LnVyaSEubWF0Y2goL1xcLihwbmcpLykpKSB7XG4gICAgICAgICAgZ2xURjJJbWFnZUV4LnVyaSArPSAnLnBuZyc7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgaHRtbENhbnZhc0VsZW1lbnQgPSByblRleHR1cmUuaHRtbENhbnZhc0VsZW1lbnQ7XG4gICAgICAgIGlmIChodG1sQ2FudmFzRWxlbWVudCkge1xuICAgICAgICAgIGNvbnN0IHByb21pc2UgPSBuZXcgUHJvbWlzZShcbiAgICAgICAgICAgIChyZXNvbHZlOiAodj86IEFycmF5QnVmZmVyKSA9PiB2b2lkLCByZWplY3RlZDogKHJlYXNvbj86IERPTUV4Y2VwdGlvbikgPT4gdm9pZCkgPT4ge1xuICAgICAgICAgICAgICBodG1sQ2FudmFzRWxlbWVudC50b0Jsb2IoYmxvYiA9PiB7XG4gICAgICAgICAgICAgICAgaWYgKElzLmV4aXN0KGJsb2IpKSB7XG4gICAgICAgICAgICAgICAgICBoYW5kbGVUZXh0dXJlSW1hZ2UoanNvbiwgYnVmZmVySWR4LCBibG9iLCBvcHRpb24sIGdsVEYySW1hZ2VFeCwgcmVzb2x2ZSwgcmVqZWN0ZWQsIEdMVEYyX0VYUE9SVF9HTFRGKTtcbiAgICAgICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICAgICAgdGhyb3cgRXJyb3IoJ2NhbnZhcyB0byBibG9iIGVycm9yIScpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgKTtcbiAgICAgICAgICBwcm9taXNlcy5wdXNoKHByb21pc2UpO1xuICAgICAgICB9XG4gICAgICAgIGpzb24uaW1hZ2VzLnB1c2goZ2xURjJJbWFnZUV4KTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBpbWFnZUluZGV4O1xuICAgIH07XG5cbiAgICAvLyBIZWxwZXIgZnVuY3Rpb24gdG8gcHJvY2VzcyB0ZXh0dXJlXG4gICAgY29uc3QgcHJvY2Vzc1RleHR1cmUgPSAocm5UZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsIHJuU2FtcGxlcj86IFNhbXBsZXIpOiBudW1iZXIgfCB1bmRlZmluZWQgPT4ge1xuICAgICAgaWYgKCFyblRleHR1cmUpIHtcbiAgICAgICAgcmV0dXJuIHZvaWQgMDtcbiAgICAgIH1cbiAgICAgIGlmICghcm5UZXh0dXJlLmlzVGV4dHVyZVJlYWR5IHx8IHJuVGV4dHVyZS5pc0R1bW15VGV4dHVyZSB8fCByblRleHR1cmUud2lkdGggPCAxIHx8IHJuVGV4dHVyZS5oZWlnaHQgPCAxKSB7XG4gICAgICAgIHJldHVybiB2b2lkIDA7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHNhbXBsZXJJZHggPSBwcm9jZXNzU2FtcGxlcihyblNhbXBsZXIpO1xuICAgICAgY29uc3QgaW1hZ2VJbmRleCA9IHByb2Nlc3NJbWFnZShyblRleHR1cmUpO1xuXG4gICAgICBjb25zdCBnbHRmMlRleHR1cmU6IEdsdGYyVGV4dHVyZSA9IHtcbiAgICAgICAgc2FtcGxlcjogc2FtcGxlcklkeCxcbiAgICAgICAgc291cmNlOiBpbWFnZUluZGV4LFxuICAgICAgfTtcblxuICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBleGFjdCB0ZXh0dXJlIGFscmVhZHkgZXhpc3RzXG4gICAgICBsZXQgdGV4dHVyZUlkeCA9IGpzb24udGV4dHVyZXMuZmluZEluZGV4KFxuICAgICAgICB0ID0+IHQuc2FtcGxlciA9PT0gZ2x0ZjJUZXh0dXJlLnNhbXBsZXIgJiYgdC5zb3VyY2UgPT09IGdsdGYyVGV4dHVyZS5zb3VyY2VcbiAgICAgICk7XG4gICAgICBpZiAodGV4dHVyZUlkeCA9PT0gLTEpIHtcbiAgICAgICAganNvbi50ZXh0dXJlcy5wdXNoKGdsdGYyVGV4dHVyZSk7XG4gICAgICAgIHRleHR1cmVJZHggPSBqc29uLnRleHR1cmVzLmxlbmd0aCAtIDE7XG4gICAgICB9XG5cbiAgICAgIHJldHVybiB0ZXh0dXJlSWR4O1xuICAgIH07XG5cbiAgICAvLyBJdGVyYXRlIG92ZXIgYWxsIGZpZWxkIGluZm8gdG8gZmluZCB0ZXh0dXJlIHBhcmFtZXRlcnNcbiAgICBjb25zdCBmaWVsZHNJbmZvID0gcm5NYXRlcmlhbC5maWVsZHNJbmZvQXJyYXk7XG4gICAgZm9yIChjb25zdCBpbmZvIG9mIGZpZWxkc0luZm8pIHtcbiAgICAgIGNvbnN0IGNvbXBvc2l0aW9uVHlwZSA9IGluZm8uY29tcG9zaXRpb25UeXBlO1xuXG4gICAgICBpZiAoIXNlbWFudGljRmlsdGVyKGluZm8uc2VtYW50aWMpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICAvLyBDaGVjayBpZiB0aGlzIGZpZWxkIGlzIGEgdGV4dHVyZSB0eXBlXG4gICAgICBpZiAoXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gNyB8fCAvLyBUZXh0dXJlMkRcbiAgICAgICAgY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSA4IHx8IC8vIFRleHR1cmVDdWJlXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gMTYgfHwgLy8gVGV4dHVyZTJEU2hhZG93XG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gMTcgfHwgLy8gVGV4dHVyZTJEUmVjdFxuICAgICAgICBjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IDE4IC8vIFRleHR1cmUyREFycmF5XG4gICAgICApIHtcbiAgICAgICAgY29uc3QgdGV4dHVyZVBhcmFtID0gcm5NYXRlcmlhbC5nZXRUZXh0dXJlUGFyYW1ldGVyKGluZm8uc2VtYW50aWMpO1xuICAgICAgICBpZiAodGV4dHVyZVBhcmFtICYmIEFycmF5LmlzQXJyYXkodGV4dHVyZVBhcmFtKSAmJiB0ZXh0dXJlUGFyYW0ubGVuZ3RoID49IDIpIHtcbiAgICAgICAgICBjb25zdCB0ZXh0dXJlID0gdGV4dHVyZVBhcmFtWzFdIGFzIEFic3RyYWN0VGV4dHVyZTtcbiAgICAgICAgICBjb25zdCBzYW1wbGVyID0gdGV4dHVyZVBhcmFtWzJdIGFzIFNhbXBsZXIgfCB1bmRlZmluZWQ7XG5cbiAgICAgICAgICBpZiAodGV4dHVyZSAmJiAhdGV4dHVyZS5pc0R1bW15VGV4dHVyZSkge1xuICAgICAgICAgICAgY29uc3QgdGV4dHVyZUlkeCA9IHByb2Nlc3NUZXh0dXJlKHRleHR1cmUsIHNhbXBsZXIpO1xuICAgICAgICAgICAgaWYgKHRleHR1cmVJZHggIT0gbnVsbCkge1xuICAgICAgICAgICAgICB0ZXh0dXJlVW5pZm9ybXNbaW5mby5zZW1hbnRpY10gPSB7IGluZGV4OiB0ZXh0dXJlSWR4IH07XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHRleHR1cmVVbmlmb3JtcztcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIHRoZSB1c2VyLWFzc2lnbmVkIHRleHR1cmVzIG9mIHRoZSBzaGFyZWQgcmF5bWFyY2hpbmcgbWF0ZXJpYWwuXG4gICAqXG4gICAqIFRoZSByYXltYXJjaGluZyBtYXRlcmlhbCBpcyBzaGFyZWQgYnkgZXZlcnkgcmF5bWFyY2hpbmcgY29tcG9uZW50LCBzbyBpdHMgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAqIGxpdmUgYXQgdGhlIGdsVEYgcm9vdCBpbnN0ZWFkIG9mIHRoZSBwZXItbm9kZSBSSE9ET05JVEVfcmF5bWFyY2hpbmcgZXh0ZW5zaW9uLiBUaGUgaW1hZ2VzIGFyZVxuICAgKiB3cml0dGVuIGludG8gdGhlIHN0YW5kYXJkIGdsVEYgaW1hZ2VzL3RleHR1cmVzL3NhbXBsZXJzIGFycmF5cywgYW5kIHRoZSBleHRlbnNpb24gbWFwcyBlYWNoXG4gICAqIHNoYWRlciBzZW1hbnRpYyB0byBpdHMgdGV4dHVyZSBpbmRleC4gT25seSB0ZXh0dXJlcyBkZWNsYXJlZCBieSBUZXh0dXJlMkQgbm9kZXMgaW4gdGhlXG4gICAqIG1hdGVyaWFsJ3MgZ3JhcGggYXJlIGV4cG9ydGVkOyBlbmdpbmUtbWFuYWdlZCB0ZXh0dXJlcyAoSUJMLCBzaGFkb3cgbWFwcywgdGhlIHNoZWVuIExVVCBhbmRcbiAgICogdGhlIHRyYW5zbWlzc2lvbiBiYWNrIGJ1ZmZlcikgYXJlIG5vdC5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgb3V0cHV0IGdsVEYgSlNPTlxuICAgKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnMsIGluY2x1ZGluZyB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgdG8gZXhwb3J0XG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX2V4cG9ydFJheW1hcmNoaW5nTWF0ZXJpYWxzKGpzb246IEdsdGYyRXgsIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50cykge1xuICAgIGNvbnN0IGNvbXBvbmVudE1hdGVyaWFscyA9IG9wdGlvbi5yYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscztcbiAgICBpZiAoY29tcG9uZW50TWF0ZXJpYWxzICE9IG51bGwgJiYgY29tcG9uZW50TWF0ZXJpYWxzLmxlbmd0aCA+IDApIHtcbiAgICAgIGF3YWl0IHRoaXMuX19leHBvcnRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscyhqc29uLCBjb21wb25lbnRNYXRlcmlhbHMsIG9wdGlvbik7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmF5bWFyY2hpbmdNYXRlcmlhbCA9IG9wdGlvbi5yYXltYXJjaGluZ01hdGVyaWFsO1xuICAgIGlmIChyYXltYXJjaGluZ01hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCB0ZXh0dXJlcyA9IGF3YWl0IHRoaXMuX19leHBvcnRNYXRlcmlhbFVzZXJUZXh0dXJlcyhqc29uLCByYXltYXJjaGluZ01hdGVyaWFsLCBvcHRpb24pO1xuICAgIGlmICh0ZXh0dXJlcyA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKElzLm5vdC5leGlzdChqc29uLmV4dGVuc2lvbnMpKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgKGpzb24uZXh0ZW5zaW9ucyBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikuUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscyA9IHtcbiAgICAgIHRleHR1cmVzLFxuICAgIH07XG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ1JIT0RPTklURV9yYXltYXJjaGluZ19tYXRlcmlhbHMnKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIGVhY2ggY29tcG9uZW50J3MgcmF5bWFyY2hpbmcgdGV4dHVyZXMgaW50byBpdHMgYFJIT0RPTklURV9yYXltYXJjaGluZ2Agbm9kZVxuICAgKiBleHRlbnNpb24uXG4gICAqXG4gICAqIFRoZSBub2RlIGluZGV4IG9mIGFuIGVudGl0eSBpcyBhc3NpZ25lZCBieSB7QGxpbmsgX19jcmVhdGVOb2Rlc30sIHNvIHRoaXMgcnVucyBhZnRlciB0aGVcbiAgICogbm9kZXMgYXJlIHdyaXR0ZW4uIFRleHR1cmUgaW5kaWNlcyByZWZlciB0byB0aGUgc2hhcmVkIGdsVEYgYHRleHR1cmVzYCBhcnJheSwgYW5kIGltYWdlc1xuICAgKiBhcmUgZGVkdXBsaWNhdGVkIGJ5IHRoZSBub3JtYWwgdGV4dHVyZSBwcm9jZXNzaW5nLlxuICAgKlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBvdXRwdXQgZ2xURiBKU09OXG4gICAqIEBwYXJhbSBjb21wb25lbnRNYXRlcmlhbHMgLSBUaGUgcGVyLWNvbXBvbmVudCBtYXRlcmlhbHMgdG8gZXhwb3J0XG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgb3B0aW9uc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19leHBvcnRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscyhcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNvbXBvbmVudE1hdGVyaWFsczogeyBlbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5OyBtYXRlcmlhbDogTWF0ZXJpYWwgfVtdLFxuICAgIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50c1xuICApIHtcbiAgICBmb3IgKGNvbnN0IHsgZW50aXR5LCBtYXRlcmlhbCB9IG9mIGNvbXBvbmVudE1hdGVyaWFscykge1xuICAgICAgY29uc3Qgbm9kZUluZGV4ID0gKGVudGl0eSBhcyB7IGdsdGZOb2RlSW5kZXg/OiBudW1iZXIgfSkuZ2x0Zk5vZGVJbmRleDtcbiAgICAgIGlmIChub2RlSW5kZXggPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG5vZGUgPSBqc29uLm5vZGVzPy5bbm9kZUluZGV4XTtcbiAgICAgIGlmIChub2RlID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHRleHR1cmVzID0gYXdhaXQgdGhpcy5fX2V4cG9ydE1hdGVyaWFsVXNlclRleHR1cmVzKGpzb24sIG1hdGVyaWFsLCBvcHRpb24pO1xuICAgICAgaWYgKHRleHR1cmVzID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5leHRlbnNpb25zKSkge1xuICAgICAgICBub2RlLmV4dGVuc2lvbnMgPSB7fTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGV4dGVuc2lvbnMgPSBub2RlLmV4dGVuc2lvbnMgYXMgUmVjb3JkPHN0cmluZywgYW55PjtcbiAgICAgIGxldCByYXltYXJjaGluZ0V4dGVuc2lvbiA9IGV4dGVuc2lvbnMuUkhPRE9OSVRFX3JheW1hcmNoaW5nIGFzIFJlY29yZDxzdHJpbmcsIGFueT4gfCB1bmRlZmluZWQ7XG4gICAgICBpZiAocmF5bWFyY2hpbmdFeHRlbnNpb24gPT0gbnVsbCkge1xuICAgICAgICByYXltYXJjaGluZ0V4dGVuc2lvbiA9IHt9O1xuICAgICAgICBleHRlbnNpb25zLlJIT0RPTklURV9yYXltYXJjaGluZyA9IHJheW1hcmNoaW5nRXh0ZW5zaW9uO1xuICAgICAgfVxuICAgICAgcmF5bWFyY2hpbmdFeHRlbnNpb24udGV4dHVyZXMgPSB0ZXh0dXJlcztcbiAgICAgIHRoaXMuX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb24sICdSSE9ET05JVEVfcmF5bWFyY2hpbmcnKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogRXhwb3J0cyB0aGUgdXNlci1hc3NpZ25lZCBUZXh0dXJlMkQgcGFyYW1ldGVycyBvZiBhIHJheW1hcmNoaW5nIG1hdGVyaWFsLlxuICAgKlxuICAgKiBPbmx5IHRleHR1cmVzIGRlY2xhcmVkIGJ5IFRleHR1cmUyRCBub2RlcyBpbiB0aGUgZ3JhcGggYXJlIHVzZXItYXV0aG9yZWQuIFRoZSBtYXRlcmlhbFxuICAgKiBhbHNvIGNhcnJpZXMgZW5naW5lLW1hbmFnZWQgdGV4dHVyZXMgKElCTCwgc2hhZG93cywgdGhlIHNoZWVuIExVVCwgdGhlIHRyYW5zbWlzc2lvbiBiYWNrXG4gICAqIGJ1ZmZlciksIGFuZCBleHBvcnRpbmcgdGhvc2Ugd291bGQgZW1iZWQgZW52aXJvbm1lbnQvc2hhZG93IGRhdGEgaW50byB0aGUgc2NlbmUuXG4gICAqXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIG91dHB1dCBnbFRGIEpTT05cbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHdob3NlIHRleHR1cmVzIGFyZSBleHBvcnRlZFxuICAgKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnNcbiAgICogQHJldHVybnMgVGhlIHNlbWFudGljIHRvIHRleHR1cmUtaW5kZXggbWFwLCBvciB1bmRlZmluZWQgd2hlbiB0aGUgbWF0ZXJpYWwgaGFzIG5vbmVcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGFzeW5jIF9fZXhwb3J0TWF0ZXJpYWxVc2VyVGV4dHVyZXMoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBtYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgb3B0aW9uOiBHbHRmMkV4cG9ydGVyQXJndW1lbnRzXG4gICk6IFByb21pc2U8eyBbc2VtYW50aWM6IHN0cmluZ106IHsgaW5kZXg6IG51bWJlciB9IH0gfCB1bmRlZmluZWQ+IHtcbiAgICBjb25zdCBzaGFkZXJOb2RlSnNvbiA9IG1hdGVyaWFsLnNoYWRlck5vZGVKc29uIGFzXG4gICAgICB8IHsgbm9kZXM/OiB7IG5hbWU/OiBzdHJpbmc7IGNvbnRyb2xzPzogeyBuYW1lPzogeyB2YWx1ZT86IHN0cmluZyB9IH0gfVtdIH1cbiAgICAgIHwgdW5kZWZpbmVkO1xuICAgIGNvbnN0IHVzZXJUZXh0dXJlU2VtYW50aWNzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gICAgZm9yIChjb25zdCBub2RlIG9mIHNoYWRlck5vZGVKc29uPy5ub2RlcyA/PyBbXSkge1xuICAgICAgaWYgKG5vZGUubmFtZSA9PT0gJ1RleHR1cmUyRCcpIHtcbiAgICAgICAgY29uc3Qgc2VtYW50aWMgPSBub2RlLmNvbnRyb2xzPy5uYW1lPy52YWx1ZTtcbiAgICAgICAgaWYgKHR5cGVvZiBzZW1hbnRpYyA9PT0gJ3N0cmluZycgJiYgc2VtYW50aWMubGVuZ3RoID4gMCkge1xuICAgICAgICAgIHVzZXJUZXh0dXJlU2VtYW50aWNzLmFkZChzZW1hbnRpYyk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKHVzZXJUZXh0dXJlU2VtYW50aWNzLnNpemUgPT09IDApIHtcbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfVxuXG4gICAgY29uc3QgcHJvbWlzZXM6IFByb21pc2U8YW55PltdID0gW107XG4gICAganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5LnB1c2goMCk7XG4gICAgY29uc3QgYnVmZmVySWR4ID0ganNvbi5leHRyYXMuYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5Lmxlbmd0aCAtIDE7XG5cbiAgICBjb25zdCB0ZXh0dXJlcyA9IGF3YWl0IHRoaXMuX19wcm9jZXNzTm9kZUJhc2VkTWF0ZXJpYWxUZXh0dXJlcyhcbiAgICAgIG1hdGVyaWFsLFxuICAgICAganNvbixcbiAgICAgIHByb21pc2VzLFxuICAgICAgYnVmZmVySWR4LFxuICAgICAgb3B0aW9uLFxuICAgICAgc2VtYW50aWMgPT4gdXNlclRleHR1cmVTZW1hbnRpY3MuaGFzKHNlbWFudGljKVxuICAgICk7XG4gICAgYXdhaXQgUHJvbWlzZS5hbGwocHJvbWlzZXMpO1xuXG4gICAgcmV0dXJuIE9iamVjdC5rZXlzKHRleHR1cmVzKS5sZW5ndGggPiAwID8gdGV4dHVyZXMgOiB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX3NldHVwTWF0ZXJpYWwoXG4gICAgbWF0ZXJpYWw6IEdsdGYyTWF0ZXJpYWxFeCxcbiAgICBybk1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIHByb21pc2VzOiBQcm9taXNlPGFueT5bXSxcbiAgICBidWZmZXJJZHg6IG51bWJlcixcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHNcbiAgKSB7XG4gICAgY29uc3QgZXhpc3RlZEltYWdlczogc3RyaW5nW10gPSBbXTtcblxuICAgIGNvbnN0IHByb2Nlc3NTYW1wbGVyID0gKHJuU2FtcGxlcj86IFNhbXBsZXIpID0+IHtcbiAgICAgIGNvbnN0IGdsdGYyVGV4dHVyZVNhbXBsZXI6IEdsdGYyVGV4dHVyZVNhbXBsZXIgPSB7XG4gICAgICAgIG1hZ0ZpbHRlcjogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIubWFnRmlsdGVyLmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIuaW5kZXgsXG4gICAgICAgIG1pbkZpbHRlcjogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIubWluRmlsdGVyLmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5MaW5lYXIuaW5kZXgsXG4gICAgICAgIHdyYXBTOiByblNhbXBsZXIgIT0gbnVsbCA/IHJuU2FtcGxlci53cmFwUy5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuVGV4dHVyZVdyYXBTLmluZGV4LFxuICAgICAgICB3cmFwVDogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIud3JhcFQuaW5kZXggOiBUZXh0dXJlUGFyYW1ldGVyLlRleHR1cmVXcmFwVC5pbmRleCxcbiAgICAgIH07XG5cbiAgICAgIGxldCBzYW1wbGVySWR4ID0ganNvbi5zYW1wbGVycy5maW5kSW5kZXgoc2FtcGxlciA9PiB7XG4gICAgICAgIHJldHVybiBpc1NhbWVHbFRGMlRleHR1cmVTYW1wbGVyKGdsdGYyVGV4dHVyZVNhbXBsZXIsIHNhbXBsZXIpO1xuICAgICAgfSk7XG4gICAgICBpZiAoc2FtcGxlcklkeCA9PT0gLTEpIHtcbiAgICAgICAganNvbi5zYW1wbGVycy5wdXNoKGdsdGYyVGV4dHVyZVNhbXBsZXIpO1xuICAgICAgICBzYW1wbGVySWR4ID0ganNvbi5zYW1wbGVycy5sZW5ndGggLSAxO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHNhbXBsZXJJZHg7XG4gICAgfTtcblxuICAgIGNvbnN0IHByb2Nlc3NJbWFnZSA9IChyblRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSkgPT4ge1xuICAgICAgbGV0IGltYWdlSW5kZXggPSBqc29uLmltYWdlcy5sZW5ndGg7XG4gICAgICBsZXQgbWF0Y2ggPSBmYWxzZTtcbiAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwganNvbi5pbWFnZXMubGVuZ3RoOyBrKyspIHtcbiAgICAgICAgY29uc3QgaW1hZ2UgPSBqc29uLmltYWdlcyFba107XG4gICAgICAgIGNvbnN0IGV4aXN0aW5nVGV4dHVyZVVpZCA9IGltYWdlLmV4dHJhcz8ucm5UZXh0dXJlVUlEO1xuICAgICAgICBpZiAoSXMuZXhpc3QoZXhpc3RpbmdUZXh0dXJlVWlkKSAmJiBleGlzdGluZ1RleHR1cmVVaWQgPT09IHJuVGV4dHVyZS50ZXh0dXJlVUlEKSB7XG4gICAgICAgICAgaW1hZ2VJbmRleCA9IGs7XG4gICAgICAgICAgbWF0Y2ggPSB0cnVlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmICghbWF0Y2gpIHtcbiAgICAgICAgY29uc3QgZ2xURjJJbWFnZUV4OiBHbHRmMkltYWdlRXggPSB7XG4gICAgICAgICAgdXJpOiByblRleHR1cmUubmFtZSxcbiAgICAgICAgICAvLyBHTEIgZXhwb3J0cyBkcm9wIHRoZSB1cmksIHNvIGtlZXAgdGhlIHRleHR1cmUgbmFtZSBmb3IgdGhlIGltcG9ydGVyLlxuICAgICAgICAgIG5hbWU6IHJuVGV4dHVyZS5uYW1lIHx8IHVuZGVmaW5lZCxcbiAgICAgICAgICBleHRyYXM6IHtcbiAgICAgICAgICAgIHJuVGV4dHVyZVVJRDogcm5UZXh0dXJlLnRleHR1cmVVSUQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAoZXhpc3RlZEltYWdlcy5pbmRleE9mKHJuVGV4dHVyZS5uYW1lKSAhPT0gLTEpIHtcbiAgICAgICAgICBnbFRGMkltYWdlRXgudXJpICs9IGBfJHtyblRleHR1cmUudGV4dHVyZVVJRH1gO1xuICAgICAgICB9XG5cbiAgICAgICAgZXhpc3RlZEltYWdlcy5wdXNoKGdsVEYySW1hZ2VFeC51cmkhKTtcblxuICAgICAgICBpZiAoSXMubm90LmV4aXN0KGdsVEYySW1hZ2VFeC51cmkhLm1hdGNoKC9cXC4ocG5nKS8pKSkge1xuICAgICAgICAgIGdsVEYySW1hZ2VFeC51cmkgKz0gJy5wbmcnO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGh0bWxDYW52YXNFbGVtZW50ID0gcm5UZXh0dXJlLmh0bWxDYW52YXNFbGVtZW50O1xuICAgICAgICBpZiAoaHRtbENhbnZhc0VsZW1lbnQpIHtcbiAgICAgICAgICBjb25zdCBwcm9taXNlID0gbmV3IFByb21pc2UoXG4gICAgICAgICAgICAocmVzb2x2ZTogKHY/OiBBcnJheUJ1ZmZlcikgPT4gdm9pZCwgcmVqZWN0ZWQ6IChyZWFzb24/OiBET01FeGNlcHRpb24pID0+IHZvaWQpID0+IHtcbiAgICAgICAgICAgICAgaHRtbENhbnZhc0VsZW1lbnQudG9CbG9iKGJsb2IgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChJcy5leGlzdChibG9iKSkge1xuICAgICAgICAgICAgICAgICAgaGFuZGxlVGV4dHVyZUltYWdlKGpzb24sIGJ1ZmZlcklkeCwgYmxvYiwgb3B0aW9uLCBnbFRGMkltYWdlRXgsIHJlc29sdmUsIHJlamVjdGVkLCBHTFRGMl9FWFBPUlRfR0xURik7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgIHRocm93IEVycm9yKCdjYW52YXMgdG8gYmxvYiBlcnJvciEnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICk7XG4gICAgICAgICAgcHJvbWlzZXMucHVzaChwcm9taXNlKTtcbiAgICAgICAgfVxuICAgICAgICBqc29uLmltYWdlcy5wdXNoKGdsVEYySW1hZ2VFeCk7XG4gICAgICB9XG4gICAgICByZXR1cm4gaW1hZ2VJbmRleDtcbiAgICB9O1xuXG4gICAgY29uc3QgcHJvY2Vzc1RleHR1cmUgPSAocm5UZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsIHJuU2FtcGxlcj86IFNhbXBsZXIpID0+IHtcbiAgICAgIGNvbnN0IHRleHR1cmUgPSByblRleHR1cmU7XG4gICAgICBpZiAoIXRleHR1cmUpIHtcbiAgICAgICAgcmV0dXJuIHZvaWQgMDtcbiAgICAgIH1cbiAgICAgIGlmICghdGV4dHVyZS5pc1RleHR1cmVSZWFkeSB8fCB0ZXh0dXJlLmlzRHVtbXlUZXh0dXJlIHx8IHRleHR1cmUud2lkdGggPCAxIHx8IHRleHR1cmUuaGVpZ2h0IDwgMSkge1xuICAgICAgICByZXR1cm4gdm9pZCAwO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBzYW1wbGVySWR4ID0gcHJvY2Vzc1NhbXBsZXIocm5TYW1wbGVyKTtcbiAgICAgIGNvbnN0IGltYWdlSW5kZXggPSBwcm9jZXNzSW1hZ2UodGV4dHVyZSk7XG5cbiAgICAgIGNvbnN0IGdsdGYyVGV4dHVyZTogR2x0ZjJUZXh0dXJlID0ge1xuICAgICAgICBzYW1wbGVyOiBzYW1wbGVySWR4LFxuICAgICAgICBzb3VyY2U6IGltYWdlSW5kZXgsXG4gICAgICB9O1xuICAgICAgY29uc3QgdGV4dHVyZUlkeCA9IGpzb24udGV4dHVyZXMuaW5kZXhPZihnbHRmMlRleHR1cmUpO1xuICAgICAgaWYgKHRleHR1cmVJZHggPT09IC0xKSB7XG4gICAgICAgIGpzb24udGV4dHVyZXMucHVzaChnbHRmMlRleHR1cmUpO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4ganNvbi50ZXh0dXJlcy5pbmRleE9mKGdsdGYyVGV4dHVyZSk7XG4gICAgfTtcblxuICAgIHRoaXMuX19wcm9jZXNzUGFyYW1ldGVycyhqc29uLCBtYXRlcmlhbCwgcm5NYXRlcmlhbCwgcHJvY2Vzc1RleHR1cmUpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19wcm9jZXNzUGFyYW1ldGVycyhcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXgsXG4gICAgcm5NYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAgcHJvY2Vzc1RleHR1cmU6IChyblRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSwgcm5TYW1wbGVyPzogU2FtcGxlcikgPT4gbnVtYmVyIHwgdW5kZWZpbmVkXG4gICkge1xuICAgIGNvbnN0IGVuc3VyZUV4dGVuc2lvblVzZWQgPSAoZXh0ZW5zaW9uTmFtZTogc3RyaW5nKSA9PiB7XG4gICAgICBpZiAoanNvbi5leHRlbnNpb25zVXNlZC5pbmRleE9mKGV4dGVuc2lvbk5hbWUpID09PSAtMSkge1xuICAgICAgICBqc29uLmV4dGVuc2lvbnNVc2VkLnB1c2goZXh0ZW5zaW9uTmFtZSk7XG4gICAgICB9XG4gICAgfTtcblxuICAgIGNvbnN0IGNvZXJjZU51bWJlciA9ICh2YWx1ZTogYW55KTogbnVtYmVyIHwgdW5kZWZpbmVkID0+IHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QodmFsdWUpKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnbnVtYmVyJykge1xuICAgICAgICByZXR1cm4gdmFsdWU7XG4gICAgICB9XG4gICAgICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHtcbiAgICAgICAgcmV0dXJuIHZhbHVlLmxlbmd0aCA+IDAgPyB2YWx1ZVswXSA6IHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdvYmplY3QnKSB7XG4gICAgICAgIGlmICh0eXBlb2YgdmFsdWUueCA9PT0gJ251bWJlcicgJiYgdHlwZW9mIHZhbHVlLnkgPT09ICd1bmRlZmluZWQnKSB7XG4gICAgICAgICAgcmV0dXJuIHZhbHVlLng7XG4gICAgICAgIH1cbiAgICAgICAgaWYgKEFycmF5QnVmZmVyLmlzVmlldyh2YWx1ZSkpIHtcbiAgICAgICAgICBjb25zdCB2aWV3ID0gdmFsdWUgYXMgQXJyYXlCdWZmZXJWaWV3O1xuICAgICAgICAgIGlmIChpc051bWVyaWNBcnJheUJ1ZmZlclZpZXcodmlldykgJiYgdmlldy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgICByZXR1cm4gdmlld1swXTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgaW50ZXJuYWwgPSAodmFsdWUgYXMgeyBfdj86IEFycmF5TGlrZTxudW1iZXI+IH0pLl92O1xuICAgICAgICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KGludGVybmFsKSkge1xuICAgICAgICAgIGNvbnN0IHZpZXcgPSBpbnRlcm5hbCBhcyBBcnJheUJ1ZmZlclZpZXc7XG4gICAgICAgICAgaWYgKGlzTnVtZXJpY0FycmF5QnVmZmVyVmlldyh2aWV3KSAmJiB2aWV3Lmxlbmd0aCA+IDApIHtcbiAgICAgICAgICAgIHJldHVybiB2aWV3WzBdO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBpZiAoQXJyYXkuaXNBcnJheShpbnRlcm5hbCkpIHtcbiAgICAgICAgICByZXR1cm4gaW50ZXJuYWwubGVuZ3RoID4gMCA/IGludGVybmFsWzBdIDogdW5kZWZpbmVkO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH07XG5cbiAgICBjb25zdCBjb2VyY2VWZWMyID0gKHZhbHVlOiBhbnkpOiBbbnVtYmVyLCBudW1iZXJdIHwgdW5kZWZpbmVkID0+IHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QodmFsdWUpKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHtcbiAgICAgICAgaWYgKHZhbHVlLmxlbmd0aCA+PSAyKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZVswXSwgdmFsdWVbMV1dO1xuICAgICAgICB9XG4gICAgICAgIGlmICh2YWx1ZS5sZW5ndGggPT09IDEpIHtcbiAgICAgICAgICByZXR1cm4gW3ZhbHVlWzBdLCB2YWx1ZVswXV07XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdvYmplY3QnKSB7XG4gICAgICAgIGlmICh0eXBlb2YgdmFsdWUueCA9PT0gJ251bWJlcicgJiYgdHlwZW9mIHZhbHVlLnkgPT09ICdudW1iZXInKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZS54LCB2YWx1ZS55XTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBpbnRlcm5hbCA9ICh2YWx1ZSBhcyB7IF92PzogQXJyYXlMaWtlPG51bWJlcj4gfSkuX3Y7XG4gICAgICAgIGlmIChBcnJheUJ1ZmZlci5pc1ZpZXcoaW50ZXJuYWwpKSB7XG4gICAgICAgICAgY29uc3QgdmlldyA9IGludGVybmFsIGFzIEFycmF5QnVmZmVyVmlldztcbiAgICAgICAgICBpZiAoaXNOdW1lcmljQXJyYXlCdWZmZXJWaWV3KHZpZXcpICYmIHZpZXcubGVuZ3RoID49IDIpIHtcbiAgICAgICAgICAgIHJldHVybiBbdmlld1swXSwgdmlld1sxXV07XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmIChBcnJheS5pc0FycmF5KGludGVybmFsKSAmJiBpbnRlcm5hbC5sZW5ndGggPj0gMikge1xuICAgICAgICAgIHJldHVybiBbaW50ZXJuYWxbMF0sIGludGVybmFsWzFdXTtcbiAgICAgICAgfVxuICAgICAgICBpZiAoQXJyYXlCdWZmZXIuaXNWaWV3KHZhbHVlKSkge1xuICAgICAgICAgIGNvbnN0IHZpZXcgPSB2YWx1ZSBhcyBBcnJheUJ1ZmZlclZpZXc7XG4gICAgICAgICAgaWYgKGlzTnVtZXJpY0FycmF5QnVmZmVyVmlldyh2aWV3KSAmJiB2aWV3Lmxlbmd0aCA+PSAyKSB7XG4gICAgICAgICAgICByZXR1cm4gW3ZpZXdbMF0sIHZpZXdbMV1dO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9O1xuXG4gICAgY29uc3QgY29lcmNlVmVjMyA9ICh2YWx1ZTogYW55KTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdIHwgdW5kZWZpbmVkID0+IHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QodmFsdWUpKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBpZiAoQXJyYXkuaXNBcnJheSh2YWx1ZSkpIHtcbiAgICAgICAgaWYgKHZhbHVlLmxlbmd0aCA+PSAzKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZVswXSwgdmFsdWVbMV0sIHZhbHVlWzJdXTtcbiAgICAgICAgfVxuICAgICAgICBpZiAodmFsdWUubGVuZ3RoID09PSAyKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZVswXSwgdmFsdWVbMV0sIHZhbHVlWzFdXTtcbiAgICAgICAgfVxuICAgICAgICBpZiAodmFsdWUubGVuZ3RoID09PSAxKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZVswXSwgdmFsdWVbMF0sIHZhbHVlWzBdXTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ29iamVjdCcpIHtcbiAgICAgICAgaWYgKHR5cGVvZiB2YWx1ZS54ID09PSAnbnVtYmVyJyAmJiB0eXBlb2YgdmFsdWUueSA9PT0gJ251bWJlcicgJiYgdHlwZW9mIHZhbHVlLnogPT09ICdudW1iZXInKSB7XG4gICAgICAgICAgcmV0dXJuIFt2YWx1ZS54LCB2YWx1ZS55LCB2YWx1ZS56XTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBpbnRlcm5hbCA9ICh2YWx1ZSBhcyB7IF92PzogQXJyYXlMaWtlPG51bWJlcj4gfSkuX3Y7XG4gICAgICAgIGlmIChBcnJheUJ1ZmZlci5pc1ZpZXcoaW50ZXJuYWwpKSB7XG4gICAgICAgICAgY29uc3QgdmlldyA9IGludGVybmFsIGFzIEFycmF5QnVmZmVyVmlldztcbiAgICAgICAgICBpZiAoaXNOdW1lcmljQXJyYXlCdWZmZXJWaWV3KHZpZXcpICYmIHZpZXcubGVuZ3RoID49IDMpIHtcbiAgICAgICAgICAgIHJldHVybiBbdmlld1swXSwgdmlld1sxXSwgdmlld1syXV07XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICAgIGlmIChBcnJheS5pc0FycmF5KGludGVybmFsKSAmJiBpbnRlcm5hbC5sZW5ndGggPj0gMykge1xuICAgICAgICAgIHJldHVybiBbaW50ZXJuYWxbMF0sIGludGVybmFsWzFdLCBpbnRlcm5hbFsyXV07XG4gICAgICAgIH1cbiAgICAgICAgaWYgKEFycmF5QnVmZmVyLmlzVmlldyh2YWx1ZSkpIHtcbiAgICAgICAgICBjb25zdCB2aWV3ID0gdmFsdWUgYXMgQXJyYXlCdWZmZXJWaWV3O1xuICAgICAgICAgIGlmIChpc051bWVyaWNBcnJheUJ1ZmZlclZpZXcodmlldykgJiYgdmlldy5sZW5ndGggPj0gMykge1xuICAgICAgICAgICAgcmV0dXJuIFt2aWV3WzBdLCB2aWV3WzFdLCB2aWV3WzJdXTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgfTtcblxuICAgIHR5cGUgVGV4dHVyZU9wdGlvbnMgPSB7XG4gICAgICB0ZXhDb29yZFBhcmFtPzogc3RyaW5nO1xuICAgICAgdHJhbnNmb3JtPzoge1xuICAgICAgICBzY2FsZT86IHN0cmluZztcbiAgICAgICAgb2Zmc2V0Pzogc3RyaW5nO1xuICAgICAgICByb3RhdGlvbj86IHN0cmluZztcbiAgICAgIH07XG4gICAgICBzY2FsZVBhcmFtPzogc3RyaW5nO1xuICAgICAgc3RyZW5ndGhQYXJhbT86IHN0cmluZztcbiAgICAgIG9uQXNzaWduOiAoaW5mbzogYW55KSA9PiB2b2lkO1xuICAgIH07XG5cbiAgICBjb25zdCBhcHBseVRleHR1cmUgPSAocGFyYW1OYW1lOiBzdHJpbmcsIG9wdGlvbnM6IFRleHR1cmVPcHRpb25zKSA9PiB7XG4gICAgICBjb25zdCB0ZXh0dXJlUGFyYW0gPSBybk1hdGVyaWFsLmdldFRleHR1cmVQYXJhbWV0ZXIocGFyYW1OYW1lKSBhcyBhbnk7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KHRleHR1cmVQYXJhbSkpIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgY29uc3Qgcm5UZXh0dXJlID0gdGV4dHVyZVBhcmFtWzFdIGFzIFRleHR1cmU7XG4gICAgICBjb25zdCByblNhbXBsZXIgPSB0ZXh0dXJlUGFyYW1bMl0gYXMgU2FtcGxlciB8IHVuZGVmaW5lZDtcbiAgICAgIGNvbnN0IHRleHR1cmVJbmRleCA9IHByb2Nlc3NUZXh0dXJlKHJuVGV4dHVyZSwgcm5TYW1wbGVyKTtcbiAgICAgIGlmICh0ZXh0dXJlSW5kZXggPT0gbnVsbCkge1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGluZm86IGFueSA9IHtcbiAgICAgICAgaW5kZXg6IHRleHR1cmVJbmRleCxcbiAgICAgIH07XG5cbiAgICAgIGlmIChJcy5leGlzdChvcHRpb25zLnRleENvb3JkUGFyYW0pKSB7XG4gICAgICAgIGNvbnN0IHRleENvb3JkVmFsdWUgPSBjb2VyY2VOdW1iZXIocm5NYXRlcmlhbC5nZXRQYXJhbWV0ZXIob3B0aW9ucy50ZXhDb29yZFBhcmFtISkpO1xuICAgICAgICBpZiAoSXMuZXhpc3QodGV4Q29vcmRWYWx1ZSkpIHtcbiAgICAgICAgICBpbmZvLnRleENvb3JkID0gdGV4Q29vcmRWYWx1ZTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoSXMuZXhpc3Qob3B0aW9ucy5zY2FsZVBhcmFtKSkge1xuICAgICAgICBjb25zdCBzY2FsZVZhbHVlID0gY29lcmNlTnVtYmVyKHJuTWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKG9wdGlvbnMuc2NhbGVQYXJhbSEpKTtcbiAgICAgICAgaWYgKElzLmV4aXN0KHNjYWxlVmFsdWUpKSB7XG4gICAgICAgICAgaW5mby5zY2FsZSA9IHNjYWxlVmFsdWU7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgaWYgKElzLmV4aXN0KG9wdGlvbnMuc3RyZW5ndGhQYXJhbSkpIHtcbiAgICAgICAgY29uc3Qgc3RyZW5ndGhWYWx1ZSA9IGNvZXJjZU51bWJlcihybk1hdGVyaWFsLmdldFBhcmFtZXRlcihvcHRpb25zLnN0cmVuZ3RoUGFyYW0hKSk7XG4gICAgICAgIGlmIChJcy5leGlzdChzdHJlbmd0aFZhbHVlKSkge1xuICAgICAgICAgIGluZm8uc3RyZW5ndGggPSBzdHJlbmd0aFZhbHVlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChJcy5leGlzdChvcHRpb25zLnRyYW5zZm9ybSkpIHtcbiAgICAgICAgY29uc3Qgc2NhbGUgPSBJcy5leGlzdChvcHRpb25zLnRyYW5zZm9ybSEuc2NhbGUpXG4gICAgICAgICAgPyBjb2VyY2VWZWMyKHJuTWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKG9wdGlvbnMudHJhbnNmb3JtIS5zY2FsZSEpKVxuICAgICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgICBjb25zdCBvZmZzZXQgPSBJcy5leGlzdChvcHRpb25zLnRyYW5zZm9ybSEub2Zmc2V0KVxuICAgICAgICAgID8gY29lcmNlVmVjMihybk1hdGVyaWFsLmdldFBhcmFtZXRlcihvcHRpb25zLnRyYW5zZm9ybSEub2Zmc2V0ISkpXG4gICAgICAgICAgOiB1bmRlZmluZWQ7XG4gICAgICAgIGNvbnN0IHJvdGF0aW9uID0gSXMuZXhpc3Qob3B0aW9ucy50cmFuc2Zvcm0hLnJvdGF0aW9uKVxuICAgICAgICAgID8gY29lcmNlTnVtYmVyKHJuTWF0ZXJpYWwuZ2V0UGFyYW1ldGVyKG9wdGlvbnMudHJhbnNmb3JtIS5yb3RhdGlvbiEpKVxuICAgICAgICAgIDogdW5kZWZpbmVkO1xuXG4gICAgICAgIGlmIChJcy5leGlzdChzY2FsZSkgfHwgSXMuZXhpc3Qob2Zmc2V0KSB8fCBJcy5leGlzdChyb3RhdGlvbikpIHtcbiAgICAgICAgICBjb25zdCB0cmFuc2Zvcm06IFJlY29yZDxzdHJpbmcsIHVua25vd24+ID0ge307XG4gICAgICAgICAgaWYgKElzLmV4aXN0KHNjYWxlKSkge1xuICAgICAgICAgICAgdHJhbnNmb3JtLnNjYWxlID0gc2NhbGU7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmIChJcy5leGlzdChvZmZzZXQpKSB7XG4gICAgICAgICAgICB0cmFuc2Zvcm0ub2Zmc2V0ID0gb2Zmc2V0O1xuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAoSXMuZXhpc3Qocm90YXRpb24pKSB7XG4gICAgICAgICAgICB0cmFuc2Zvcm0ucm90YXRpb24gPSByb3RhdGlvbjtcbiAgICAgICAgICB9XG4gICAgICAgICAgaWYgKE9iamVjdC5rZXlzKHRyYW5zZm9ybSkubGVuZ3RoID4gMCkge1xuICAgICAgICAgICAgaW5mby5leHRlbnNpb25zID0gaW5mby5leHRlbnNpb25zID8/IHt9O1xuICAgICAgICAgICAgaW5mby5leHRlbnNpb25zLktIUl90ZXh0dXJlX3RyYW5zZm9ybSA9IHRyYW5zZm9ybTtcbiAgICAgICAgICAgIGVuc3VyZUV4dGVuc2lvblVzZWQoJ0tIUl90ZXh0dXJlX3RyYW5zZm9ybScpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBvcHRpb25zLm9uQXNzaWduKGluZm8pO1xuICAgIH07XG5cbiAgICBjb25zdCBpc1VubGl0TWF0ZXJpYWwgPSBJcy5mYWxzZShybk1hdGVyaWFsLmlzTGlnaHRpbmcpO1xuXG4gICAgX19vdXRwdXRCYXNlTWF0ZXJpYWxJbmZvKHJuTWF0ZXJpYWwsIGFwcGx5VGV4dHVyZSwgbWF0ZXJpYWwsIGpzb24sIHtcbiAgICAgIHNraXBBZGRpdGlvbmFsVGV4dHVyZXM6IGlzVW5saXRNYXRlcmlhbCxcbiAgICB9KTtcblxuICAgIGlmIChpc1VubGl0TWF0ZXJpYWwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBfX291dHB1dEtock1hdGVyaWFsc0VtaXNzaXZlU3RyZW5ndGhJbmZvKGVuc3VyZUV4dGVuc2lvblVzZWQsIGNvZXJjZU51bWJlciwgcm5NYXRlcmlhbCwgbWF0ZXJpYWwpO1xuXG4gICAgX19vdXRwdXRLaHJNYXRlcmlhbHNEaWZmdXNlVHJhbnNtaXNzaW9uSW5mbyhcbiAgICAgIGVuc3VyZUV4dGVuc2lvblVzZWQsXG4gICAgICBjb2VyY2VOdW1iZXIsXG4gICAgICBjb2VyY2VWZWMzLFxuICAgICAgcm5NYXRlcmlhbCxcbiAgICAgIGFwcGx5VGV4dHVyZSxcbiAgICAgIG1hdGVyaWFsXG4gICAgKTtcblxuICAgIF9fb3V0cHV0S2hyTWF0ZXJpYWxzVHJhbnNtaXNzaW9uSW5mbyhlbnN1cmVFeHRlbnNpb25Vc2VkLCBjb2VyY2VOdW1iZXIsIHJuTWF0ZXJpYWwsIGFwcGx5VGV4dHVyZSwgbWF0ZXJpYWwpO1xuXG4gICAgX19vdXRwdXRLaHJNYXRlcmlhbHNWb2x1bWVJbmZvKGVuc3VyZUV4dGVuc2lvblVzZWQsIGNvZXJjZU51bWJlciwgY29lcmNlVmVjMywgcm5NYXRlcmlhbCwgYXBwbHlUZXh0dXJlLCBtYXRlcmlhbCk7XG5cbiAgICBfX291dHB1dEtock1hdGVyaWFsc0Rpc3BlcnNpb25JbmZvKGVuc3VyZUV4dGVuc2lvblVzZWQsIGNvZXJjZU51bWJlciwgcm5NYXRlcmlhbCwgbWF0ZXJpYWwpO1xuXG4gICAgX19vdXRwdXRLaHJNYXRlcmlhbHNJb3JJbmZvKGVuc3VyZUV4dGVuc2lvblVzZWQsIGNvZXJjZU51bWJlciwgcm5NYXRlcmlhbCwgbWF0ZXJpYWwpO1xuXG4gICAgX19vdXRwdXRLaHJNYXRlcmlhbHNJcmlkZXNjZW5jZUluZm8oZW5zdXJlRXh0ZW5zaW9uVXNlZCwgY29lcmNlTnVtYmVyLCBybk1hdGVyaWFsLCBhcHBseVRleHR1cmUsIG1hdGVyaWFsKTtcblxuICAgIF9fb3V0cHV0S2hyTWF0ZXJpYWxzQ2xlYXJjb2F0SW5mbyhlbnN1cmVFeHRlbnNpb25Vc2VkLCBjb2VyY2VOdW1iZXIsIHJuTWF0ZXJpYWwsIGFwcGx5VGV4dHVyZSwgbWF0ZXJpYWwpO1xuXG4gICAgX19vdXRwdXRLaHJNYXRlcmlhbHNTaGVlbkluZm8oZW5zdXJlRXh0ZW5zaW9uVXNlZCwgY29lcmNlTnVtYmVyLCBjb2VyY2VWZWMzLCBybk1hdGVyaWFsLCBhcHBseVRleHR1cmUsIG1hdGVyaWFsKTtcblxuICAgIF9fb3V0cHV0S2hyTWF0ZXJpYWxzU3BlY3VsYXJJbmZvKGVuc3VyZUV4dGVuc2lvblVzZWQsIGNvZXJjZU51bWJlciwgY29lcmNlVmVjMywgcm5NYXRlcmlhbCwgYXBwbHlUZXh0dXJlLCBtYXRlcmlhbCk7XG5cbiAgICBfX291dHB1dEtock1hdGVyaWFsc0FuaXNvdHJvcHlJbmZvKFxuICAgICAgZW5zdXJlRXh0ZW5zaW9uVXNlZCxcbiAgICAgIGNvZXJjZU51bWJlcixcbiAgICAgIGNvZXJjZVZlYzIsXG4gICAgICBybk1hdGVyaWFsLFxuICAgICAgYXBwbHlUZXh0dXJlLFxuICAgICAgbWF0ZXJpYWxcbiAgICApO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdGhlIGJpbmFyeSBidWZmZXIgY29udGFpbmluZyBhbGwgbWVzaCwgYW5pbWF0aW9uLCBhbmQgdGV4dHVyZSBkYXRhLlxuICAgKlxuICAgKiBDb25zb2xpZGF0ZXMgYWxsIGJ1ZmZlciB2aWV3cyBpbnRvIGEgc2luZ2xlIGJpbmFyeSBidWZmZXIgd2l0aCBwcm9wZXJcbiAgICogYWxpZ25tZW50IGFuZCBwYWRkaW5nIGFjY29yZGluZyB0byBnbFRGMiBzcGVjaWZpY2F0aW9uLiBIYW5kbGVzIGRhdGFcbiAgICogY29weWluZyBhbmQgbWVtb3J5IGxheW91dCBvcHRpbWl6YXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnQgY29udGFpbmluZyBidWZmZXIgdmlldyBkZWZpbml0aW9uc1xuICAgKiBAcmV0dXJucyBBcnJheUJ1ZmZlciBjb250YWluaW5nIHRoZSBjb25zb2xpZGF0ZWQgYmluYXJ5IGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlQmluYXJ5KGpzb246IEdsdGYyRXgpIHtcbiAgICAvLyB3cml0ZSBhbGwgZGF0YSBvZiBhY2Nlc3NvcnMgdG8gdGhlIERhdGFWaWV3ICh0b3RhbCBkYXRhIGFyZWEpXG4gICAgaWYgKElzLnVuZGVmaW5lZChqc29uLmFjY2Vzc29ycykgfHwgSXMudW5kZWZpbmVkKGpzb24uYnVmZmVyVmlld3MpKSB7XG4gICAgICByZXR1cm4gbmV3IEFycmF5QnVmZmVyKDApO1xuICAgIH1cblxuICAgIGNvbnN0IGJ5dGVMZW5ndGhPZlVuaXRlQnVmZmVyID0ganNvbi5idWZmZXJWaWV3cy5yZWR1Y2UoKHN1bSwgYnVmZmVyVmlldykgPT4ge1xuICAgICAgY29uc3Qgc291cmNlID0gYnVmZmVyVmlldy5leHRyYXM/LnVpbnQ4QXJyYXk7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KHNvdXJjZSkpIHtcbiAgICAgICAgcmV0dXJuIHN1bSArIERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhidWZmZXJWaWV3LmJ5dGVMZW5ndGgsIDQpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHN1bSArIERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhzb3VyY2UuYnl0ZUxlbmd0aCwgNCk7XG4gICAgfSwgMCk7XG5cbiAgICBpZiAoYnl0ZUxlbmd0aE9mVW5pdGVCdWZmZXIgPiAwKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSBqc29uLmJ1ZmZlcnMhWzBdO1xuICAgICAgYnVmZmVyLmJ5dGVMZW5ndGggPSBieXRlTGVuZ3RoT2ZVbml0ZUJ1ZmZlciArIERhdGFVdGlsLmNhbGNQYWRkaW5nQnl0ZXMoYnl0ZUxlbmd0aE9mVW5pdGVCdWZmZXIsIDQpO1xuICAgIH1cblxuICAgIC8vIGNyZWF0ZSB0aGUgQXJyYXlCdWZmZXIgb2YgdW5pdGUgQnVmZmVyIChjb25zaXN0IG9mIG11bHRpcGxlIEJ1ZmZlcnMpXG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIoanNvbi5idWZmZXJzIVswXS5ieXRlTGVuZ3RoKTtcblxuICAgIC8vIGNvcHkgQnVmZmVyVmlld3MgaW4gbXVsdGlwbGUgQnVmZmVyIHRvIHRoZSBVbml0ZSBCdWZmZXJcbiAgICBsZXQgbGFzdENvcGllZEJ5dGVMZW5ndGhPZkJ1ZmZlclZpZXcgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwganNvbi5idWZmZXJWaWV3cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGpzb24uYnVmZmVyVmlld3NbaV07XG4gICAgICBjb25zdCB1aW50OEFycmF5T2ZCdWZmZXJWaWV3ID0gYnVmZmVyVmlldy5leHRyYXMhLnVpbnQ4QXJyYXkhO1xuICAgICAgKGJ1ZmZlclZpZXcgYXMgdW5rbm93biBhcyBHbHRmMikuZXh0cmFzID0gdW5kZWZpbmVkO1xuXG4gICAgICBjb25zdCBkaXN0Qnl0ZU9mZnNldCA9IGxhc3RDb3BpZWRCeXRlTGVuZ3RoT2ZCdWZmZXJWaWV3O1xuICAgICAgRGF0YVV0aWwuY29weUFycmF5QnVmZmVyV2l0aFBhZGRpbmcoe1xuICAgICAgICBzcmM6IHVpbnQ4QXJyYXlPZkJ1ZmZlclZpZXcuYnVmZmVyIGFzIEFycmF5QnVmZmVyLFxuICAgICAgICBkaXN0OiBhcnJheUJ1ZmZlcixcbiAgICAgICAgc3JjQnl0ZU9mZnNldDogdWludDhBcnJheU9mQnVmZmVyVmlldy5ieXRlT2Zmc2V0LFxuICAgICAgICBjb3B5Qnl0ZUxlbmd0aDogdWludDhBcnJheU9mQnVmZmVyVmlldy5ieXRlTGVuZ3RoLFxuICAgICAgICBkaXN0Qnl0ZU9mZnNldCxcbiAgICAgIH0pO1xuICAgICAgbGFzdENvcGllZEJ5dGVMZW5ndGhPZkJ1ZmZlclZpZXcgKz0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKHVpbnQ4QXJyYXlPZkJ1ZmZlclZpZXcuYnl0ZUxlbmd0aCwgNCk7XG4gICAgICBidWZmZXJWaWV3LmJ5dGVPZmZzZXQgPSBkaXN0Qnl0ZU9mZnNldDtcbiAgICAgIGJ1ZmZlclZpZXcuYnVmZmVyID0gMDsgLy8gcmV3cml0ZSBidWZmZXIgaW5kZXggdG8gMCAoVGhlIFVuaXRlIEJ1ZmZlcilcbiAgICB9XG5cbiAgICByZXR1cm4gYXJyYXlCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhdGVzIGRvd25sb2FkIG9mIHRoZSBleHBvcnRlZCBnbFRGMiBkYXRhIGFzIGEgLmdsYiBmaWxlLlxuICAgKlxuICAgKiBDcmVhdGVzIGEgZG93bmxvYWRhYmxlIC5nbGIgZmlsZSBjb250YWluaW5nIHRoZSBjb21wbGV0ZSBnbFRGMiBzY2VuZVxuICAgKiBpbiBiaW5hcnkgZm9ybWF0LiBVc2VzIGJyb3dzZXIgZG93bmxvYWQgQVBJIHRvIHNhdmUgdGhlIGZpbGUgbG9jYWxseS5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudFxuICAgKiBAcGFyYW0gZmlsZW5hbWUgLSBCYXNlIGZpbGVuYW1lIGZvciB0aGUgZG93bmxvYWRcbiAgICogQHBhcmFtIGFycmF5YnVmZmVyIC0gQmluYXJ5IGRhdGEgYnVmZmVyIGNvbnRhaW5pbmcgdGhlIC5nbGIgZmlsZVxuICAgKi9cbiAgc3RhdGljIF9fZG93bmxvYWRHbGIoX2pzb246IEdsdGYyLCBmaWxlbmFtZTogc3RyaW5nLCBhcnJheWJ1ZmZlcjogQXJyYXlCdWZmZXIpOiB2b2lkIHtcbiAgICB7XG4gICAgICBjb25zdCBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgICAgYS5kb3dubG9hZCA9IGAke2ZpbGVuYW1lfS5nbGJgO1xuICAgICAgY29uc3QgYmxvYiA9IG5ldyBCbG9iKFthcnJheWJ1ZmZlcl0sIHsgdHlwZTogJ29jdGV0L3N0cmVhbScgfSk7XG4gICAgICBjb25zdCB1cmwgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKGJsb2IpO1xuICAgICAgYS5ocmVmID0gdXJsO1xuXG4gICAgICBjb25zdCBlID0gbmV3IE1vdXNlRXZlbnQoJ2NsaWNrJyk7XG4gICAgICBhLmRpc3BhdGNoRXZlbnQoZSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFBsYWNlaG9sZGVyIG1ldGhvZCBmb3IgZnV0dXJlIGdsVEYyIEFycmF5QnVmZmVyIGV4cG9ydCBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBpcyByZXNlcnZlZCBmb3IgaW1wbGVtZW50aW5nIGdsVEYyIGV4cG9ydCB0aGF0IHJldHVybnNcbiAgICogYW4gQXJyYXlCdWZmZXIgd2l0aG91dCB0cmlnZ2VyaW5nIGEgZG93bmxvYWQuXG4gICAqL1xuICBleHBvcnRHbGJBc0FycmF5QnVmZmVyKCkge31cblxuICAvKipcbiAgICogSW5pdGlhdGVzIGRvd25sb2FkIG9mIHRoZSBleHBvcnRlZCBnbFRGMiBkYXRhIGFzIHNlcGFyYXRlIC5nbHRmIGFuZCAuYmluIGZpbGVzLlxuICAgKlxuICAgKiBDcmVhdGVzIGRvd25sb2FkYWJsZSAuZ2x0ZiAoSlNPTikgYW5kIC5iaW4gKGJpbmFyeSkgZmlsZXMgcmVwcmVzZW50aW5nXG4gICAqIHRoZSBjb21wbGV0ZSBnbFRGMiBzY2VuZSBpbiB0ZXh0IGZvcm1hdCB3aXRoIGV4dGVybmFsIGJpbmFyeSByZWZlcmVuY2VzLlxuICAgKlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50XG4gICAqIEBwYXJhbSBmaWxlbmFtZSAtIEJhc2UgZmlsZW5hbWUgZm9yIHRoZSBkb3dubG9hZHNcbiAgICogQHBhcmFtIGFycmF5YnVmZmVyIC0gQmluYXJ5IGRhdGEgYnVmZmVyIGZvciB0aGUgLmJpbiBmaWxlXG4gICAqL1xuICBzdGF0aWMgX19kb3dubG9hZEdsdGYoanNvbjogR2x0ZjIsIGZpbGVuYW1lOiBzdHJpbmcsIGFycmF5YnVmZmVyOiBBcnJheUJ1ZmZlcik6IHZvaWQge1xuICAgIHtcbiAgICAgIC8vIC5nbHRmIGZpbGVcbiAgICAgIGNvbnN0IGEgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdhJyk7XG5cbiAgICAgIGEuZG93bmxvYWQgPSBgJHtmaWxlbmFtZX0uZ2x0ZmA7XG4gICAgICBjb25zdCBzdHIgPSBKU09OLnN0cmluZ2lmeShqc29uLCBudWxsLCAyKTtcbiAgICAgIGEuaHJlZiA9IGBkYXRhOmFwcGxpY2F0aW9uL29jdGV0LXN0cmVhbSwke2VuY29kZVVSSUNvbXBvbmVudChzdHIpfWA7XG5cbiAgICAgIGNvbnN0IGUgPSBuZXcgTW91c2VFdmVudCgnY2xpY2snKTtcbiAgICAgIGEuZGlzcGF0Y2hFdmVudChlKTtcbiAgICB9XG4gICAge1xuICAgICAgLy8gLmJpbiBmaWxlXG4gICAgICBjb25zdCBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgICAgYS5kb3dubG9hZCA9IGAke2ZpbGVuYW1lfS5iaW5gO1xuICAgICAgY29uc3QgYmxvYiA9IG5ldyBCbG9iKFthcnJheWJ1ZmZlcl0sIHsgdHlwZTogJ29jdGV0L3N0cmVhbScgfSk7XG4gICAgICBjb25zdCB1cmwgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKGJsb2IpO1xuICAgICAgYS5ocmVmID0gdXJsO1xuICAgICAgY29uc3QgZSA9IG5ldyBNb3VzZUV2ZW50KCdjbGljaycpO1xuICAgICAgYS5kaXNwYXRjaEV2ZW50KGUpO1xuICAgIH1cbiAgfVxufVxuXG5jb25zdCBNQVRFUklBTF9QT0lOVEVSX1NVRkZJWF9NQVA6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7XG4gIGJhc2VDb2xvckZhY3RvcjogJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9iYXNlQ29sb3JGYWN0b3InLFxuICBtZXRhbGxpY0ZhY3RvcjogJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9tZXRhbGxpY0ZhY3RvcicsXG4gIHJvdWdobmVzc0ZhY3RvcjogJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9yb3VnaG5lc3NGYWN0b3InLFxuICBlbWlzc2l2ZUZhY3RvcjogJy9lbWlzc2l2ZUZhY3RvcicsXG4gIGVtaXNzaXZlU3RyZW5ndGg6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2VtaXNzaXZlX3N0cmVuZ3RoL2VtaXNzaXZlU3RyZW5ndGgnLFxuICBkaWZmdXNlVHJhbnNtaXNzaW9uRmFjdG9yOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19kaWZmdXNlX3RyYW5zbWlzc2lvbi9kaWZmdXNlVHJhbnNtaXNzaW9uRmFjdG9yJyxcbiAgZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yRmFjdG9yOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19kaWZmdXNlX3RyYW5zbWlzc2lvbi9kaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JGYWN0b3InLFxuICB0cmFuc21pc3Npb25GYWN0b3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX3RyYW5zbWlzc2lvbi90cmFuc21pc3Npb25GYWN0b3InLFxuICB0aGlja25lc3NGYWN0b3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX3ZvbHVtZS90aGlja25lc3NGYWN0b3InLFxuICBhdHRlbnVhdGlvbkRpc3RhbmNlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc192b2x1bWUvYXR0ZW51YXRpb25EaXN0YW5jZScsXG4gIGF0dGVudWF0aW9uQ29sb3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX3ZvbHVtZS9hdHRlbnVhdGlvbkNvbG9yJyxcbiAgZGlzcGVyc2lvbjogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfZGlzcGVyc2lvbi9kaXNwZXJzaW9uJyxcbiAgaW9yOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19pb3IvaW9yJyxcbiAgaXJpZGVzY2VuY2VGYWN0b3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlL2lyaWRlc2NlbmNlRmFjdG9yJyxcbiAgaXJpZGVzY2VuY2VJb3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlL2lyaWRlc2NlbmNlSW9yJyxcbiAgaXJpZGVzY2VuY2VUaGlja25lc3NNaW5pbXVtOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19pcmlkZXNjZW5jZS9pcmlkZXNjZW5jZVRoaWNrbmVzc01pbmltdW0nLFxuICBpcmlkZXNjZW5jZVRoaWNrbmVzc01heGltdW06ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlL2lyaWRlc2NlbmNlVGhpY2tuZXNzTWF4aW11bScsXG4gIGNsZWFyY29hdEZhY3RvcjogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfY2xlYXJjb2F0L2NsZWFyY29hdEZhY3RvcicsXG4gIGNsZWFyY29hdFJvdWdobmVzc0ZhY3RvcjogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfY2xlYXJjb2F0L2NsZWFyY29hdFJvdWdobmVzc0ZhY3RvcicsXG4gIGNsZWFyY29hdE5vcm1hbFNjYWxlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19jbGVhcmNvYXQvY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZS9zY2FsZScsXG4gIGNsZWFyY29hdE5vcm1hbFRleHR1cmVTY2FsZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfY2xlYXJjb2F0L2NsZWFyY29hdE5vcm1hbFRleHR1cmUvc2NhbGUnLFxuICBzaGVlbkNvbG9yRmFjdG9yOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19zaGVlbi9zaGVlbkNvbG9yRmFjdG9yJyxcbiAgc2hlZW5Sb3VnaG5lc3NGYWN0b3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX3NoZWVuL3NoZWVuUm91Z2huZXNzRmFjdG9yJyxcbiAgc3BlY3VsYXJGYWN0b3I6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX3NwZWN1bGFyL3NwZWN1bGFyRmFjdG9yJyxcbiAgc3BlY3VsYXJDb2xvckZhY3RvcjogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfc3BlY3VsYXIvc3BlY3VsYXJDb2xvckZhY3RvcicsXG4gIGFuaXNvdHJvcHlTdHJlbmd0aDogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfYW5pc290cm9weS9hbmlzb3Ryb3B5U3RyZW5ndGgnLFxuICBhbmlzb3Ryb3B5Um90YXRpb246ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2FuaXNvdHJvcHkvYW5pc290cm9weVJvdGF0aW9uJyxcbiAgbm9ybWFsU2NhbGU6ICcvbm9ybWFsVGV4dHVyZS9zY2FsZScsXG4gIG9jY2x1c2lvblN0cmVuZ3RoOiAnL29jY2x1c2lvblRleHR1cmUvc3RyZW5ndGgnLFxufTtcblxuY29uc3QgTUFURVJJQUxfVEVYVFVSRV9QQVRIUzogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgYmFzZUNvbG9yVGV4dHVyZTogJy9wYnJNZXRhbGxpY1JvdWdobmVzcy9iYXNlQ29sb3JUZXh0dXJlJyxcbiAgbWV0YWxsaWNSb3VnaG5lc3NUZXh0dXJlOiAnL3Bick1ldGFsbGljUm91Z2huZXNzL21ldGFsbGljUm91Z2huZXNzVGV4dHVyZScsXG4gIG5vcm1hbFRleHR1cmU6ICcvbm9ybWFsVGV4dHVyZScsXG4gIG9jY2x1c2lvblRleHR1cmU6ICcvb2NjbHVzaW9uVGV4dHVyZScsXG4gIGVtaXNzaXZlVGV4dHVyZTogJy9lbWlzc2l2ZVRleHR1cmUnLFxuICBkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfZGlmZnVzZV90cmFuc21pc3Npb24vZGlmZnVzZVRyYW5zbWlzc2lvblRleHR1cmUnLFxuICBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXh0dXJlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19kaWZmdXNlX3RyYW5zbWlzc2lvbi9kaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXh0dXJlJyxcbiAgdHJhbnNtaXNzaW9uVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfdHJhbnNtaXNzaW9uL3RyYW5zbWlzc2lvblRleHR1cmUnLFxuICB0aGlja25lc3NUZXh0dXJlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc192b2x1bWUvdGhpY2tuZXNzVGV4dHVyZScsXG4gIGNsZWFyY29hdFRleHR1cmU6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2NsZWFyY29hdC9jbGVhcmNvYXRUZXh0dXJlJyxcbiAgY2xlYXJjb2F0Um91Z2huZXNzVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfY2xlYXJjb2F0L2NsZWFyY29hdFJvdWdobmVzc1RleHR1cmUnLFxuICBjbGVhcmNvYXROb3JtYWxUZXh0dXJlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19jbGVhcmNvYXQvY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZScsXG4gIHNoZWVuQ29sb3JUZXh0dXJlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19zaGVlbi9zaGVlbkNvbG9yVGV4dHVyZScsXG4gIHNoZWVuUm91Z2huZXNzVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfc2hlZW4vc2hlZW5Sb3VnaG5lc3NUZXh0dXJlJyxcbiAgc3BlY3VsYXJUZXh0dXJlOiAnL2V4dGVuc2lvbnMvS0hSX21hdGVyaWFsc19zcGVjdWxhci9zcGVjdWxhclRleHR1cmUnLFxuICBzcGVjdWxhckNvbG9yVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfc3BlY3VsYXIvc3BlY3VsYXJDb2xvclRleHR1cmUnLFxuICBpcmlkZXNjZW5jZVRleHR1cmU6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlL2lyaWRlc2NlbmNlVGV4dHVyZScsXG4gIGlyaWRlc2NlbmNlVGhpY2tuZXNzVGV4dHVyZTogJy9leHRlbnNpb25zL0tIUl9tYXRlcmlhbHNfaXJpZGVzY2VuY2UvaXJpZGVzY2VuY2VUaGlja25lc3NUZXh0dXJlJyxcbiAgYW5pc290cm9weVRleHR1cmU6ICcvZXh0ZW5zaW9ucy9LSFJfbWF0ZXJpYWxzX2FuaXNvdHJvcHkvYW5pc290cm9weVRleHR1cmUnLFxufTtcblxuY29uc3QgTElHSFRfUE9JTlRFUl9TVUZGSVhfTUFQOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+ID0ge1xuICBsaWdodF9jb2xvcjogJy9jb2xvcicsXG4gIGxpZ2h0X2ludGVuc2l0eTogJy9pbnRlbnNpdHknLFxuICBsaWdodF9yYW5nZTogJy9yYW5nZScsXG4gIGxpZ2h0X3Nwb3RfaW5uZXJDb25lQW5nbGU6ICcvc3BvdC9pbm5lckNvbmVBbmdsZScsXG4gIGxpZ2h0X3Nwb3Rfb3V0ZXJDb25lQW5nbGU6ICcvc3BvdC9vdXRlckNvbmVBbmdsZScsXG59O1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBO0FBQUEsRUFPRTtBQUFBLEVBTUE7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUVQLFNBQVMsZUFBZTtBQUd4QixTQUFTLDJCQUEyQjtBQUVwQyxTQUFTLFlBQVksV0FBVyx3QkFBd0I7QUFNeEQsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxrQkFBa0I7QUFJM0IsU0FBUyxnQkFBZ0I7QUFDekIsU0FBUyxVQUFVO0FBQ25CLFNBQVMsY0FBYztBQUt2QixTQUFTLHVCQUF1QjtBQUNoQztBQUFBLEVBQ0U7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtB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QUMzQix3QkFBd0I7QUFBQSxFQUN4QixtQkFBbUI7QUFBQSxFQUNuQix1QkFBdUI7QUFBQSxFQUN2QixpQkFBaUI7QUFBQSxFQUNqQixzQkFBc0I7QUFBQSxFQUN0QixvQkFBb0I7QUFBQSxFQUNwQiw2QkFBNkI7QUFBQSxFQUM3QixtQkFBbUI7QUFDckI7QUFFQSxJQUFNLDJCQUFtRDtBQUFBLEVBQ3ZELGFBQWE7QUFBQSxFQUNiLGlCQUFpQjtBQUFBLEVBQ2pCLGFBQWE7QUFBQSxFQUNiLDJCQUEyQjtBQUFBLEVBQzNCLDJCQUEyQjtBQUM3QjsiLAogICJuYW1lcyI6IFsiX19jb2xsZWN0RW50aXRpZXMiLCAiX19tYXRlcmlhbFRvR2x0Zk1hdGVyaWFsSW5kaWNlcyIsICJfX2xpZ2h0Q29tcG9uZW50VG9MaWdodEluZGV4IiwgIl9fY2FtZXJhQ29tcG9uZW50VG9DYW1lcmFJbmRleCIsICJfX2V4cG9ydGVkUG9pbnRlclRhcmdldHNCeVRyYWNrIiwgIl9fd2FybmVkTWF0ZXJpYWxTZW1hbnRpY3MiLCAiX19jcmVhdGVKc29uQmFzZSIsICJfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzIiwgIl9fY3JlYXRlTm9kZXMiLCAiX19jcmVhdGVNYXRlcmlhbHMiLCAiX19leHBvcnRSYXltYXJjaGluZ01hdGVyaWFscyIsICJfX2NyZWF0ZUFuaW1hdGlvbkRhdGEiLCAiX19jcmVhdGVCaW5hcnkiLCAiX19kb3dubG9hZEdsYiIsICJfX2Rvd25sb2FkR2x0ZiIsICJ0b3BMZXZlbEVudGl0aWVzIiwgImNvbGxlY3RlZEVudGl0aWVzIiwgIl9fcmVzb2x2ZUFuaW1hdGlvblRhcmdldCIsICJfX2Vuc3VyZUV4dGVuc2lvblVzZWQiLCAiX19leHBvcnRMaWdodCIsICJfX2V4cG9ydFJheW1hcmNoaW5nIiwgIl9fZXhwb3J0QW1iaWVudExpZ2h0IiwgIl9fZW5zdXJlTGlnaHRzRXh0ZW5zaW9uIiwgIl9fcmVnaXN0ZXJNYXRlcmlhbEluZGV4IiwgIl9fc2hvdWxkRW1pdFBvaW50ZXJUYXJnZXQiLCAiX19yZXNvbHZlTWF0ZXJpYWxBbmltYXRpb25UYXJnZXQiLCAiX19yZXNvbHZlTGlnaHRBbmltYXRpb25UYXJnZXQiLCAiX19yZXNvbHZlQ2FtZXJhQW5pbWF0aW9uVGFyZ2V0IiwgIl9fcmVzb2x2ZVZpc2liaWxpdHlBbmltYXRpb25UYXJnZXQiLCAiX19maW5kTWF0ZXJpYWxJbmRpY2VzRm9yQW5pbWF0ZWRWYWx1ZSIsICJfX2xvZ1Vuc3VwcG9ydGVkTWF0ZXJpYWxTZW1hbnRpYyIsICJfX2dldE1hdGVyaWFsUG9pbnRlclN1ZmZpeCIsICJfX2dldENhbWVyYVBvaW50ZXJTdWZmaXgiLCAiX19wcm9jZXNzTWVzaFByaW1pdGl2ZXMiLCAiX19jcmVhdGVNYXRlcmlhbEZyb21SaG9kb25pdGUiLCAiX19leHBvcnRNYXRlcmlhbFZhcmlhbnRzIiwgIl9fZW5zdXJlVmFyaWFudEluZGV4IiwgIl9fZW5zdXJlTWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbiIsICJfX3NldHVwTm9kZUJhc2VkTWF0ZXJpYWxFeHRlbnNpb24iLCAiX19zZXR1cE1hdGVyaWFsIiwgIl9fcHJvY2Vzc05vZGVCYXNlZE1hdGVyaWFsVGV4dHVyZXMiLCAiX19leHBvcnRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscyIsICJfX2V4cG9ydE1hdGVyaWFsVXNlclRleHR1cmVzIiwgIl9fcHJvY2Vzc1BhcmFtZXRlcnMiXQp9Cg==
