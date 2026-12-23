// src/foundation/exporter/Gltf2Exporter.ts
import {
  isSameGlTF2TextureSampler,
  TagKhrNodeVisibilityEnabled,
  TagKhrNodeVisibilityVisible
} from "../../types/glTF2.js";
import { VERSION } from "../../version.js";
import { SceneGraphComponent } from "../components/SceneGraph/SceneGraphComponent.js";
import { CameraType, LightType, TextureParameter } from "../definitions/index.js";
import { getGltfMaterialBindingsOf } from "../helpers/materials/PbrUberMaterialType.js";
import { getParamByName } from "../materials/schema/defineMaterialType.js";
import { isTextureParamKind } from "../materials/schema/MaterialParams.js";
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
  __pruneUnusedVertexAttributes,
  __removeUnusedAccessorsAndBufferViews,
  generateGlbArrayBuffer,
  handleTextureImage,
  isRuntimeOnlyAnimationPath
} from "./Gltf2ExporterOps.js";
import {
  addRequiredGltfExtensions,
  exportGltfMaterialAlpha,
  exportGltfMaterialParams
} from "./GltfMaterialParamsExporter.js";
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
    const { collectedEntities, topLevelEntities } = this.Xj(engine, option);
    this.Mj.clear();
    this.Oj.clear();
    this.Pj.clear();
    this.Qj.clear();
    this.Rj.clear();
    const { json, fileName } = this.Yj(filename);
    this.Zj(json, collectedEntities);
    this._j(json, collectedEntities, topLevelEntities);
    await this.$j(json, collectedEntities, option);
    await this.ak(json, option);
    this.bk(json, collectedEntities);
    createEffekseer(json, collectedEntities);
    __removeUnusedAccessorsAndBufferViews(json);
    const arraybuffer = this.ck(json);
    __deleteEmptyArrays(json);
    const glbArrayBuffer = generateGlbArrayBuffer(json, arraybuffer);
    if (option.type === GLTF2_EXPORT_GLB) {
      this.dk(json, fileName, glbArrayBuffer);
    } else if (option.type === GLTF2_EXPORT_GLTF) {
      this.ek(json, fileName, arraybuffer);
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
  static Xj(engine, option) {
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
  static Yj(filename) {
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
  static Zj(json, entities) {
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
  static bk(json, entities) {
    const animationOptions = {
      resolveAnimationTarget: ({ channel, trackName }) => this.fk(json, channel, trackName)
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
  static _j(json, entities, topLevelEntities) {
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
        this.Lj(json, "KHR_node_visibility");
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
        this.Pj.set(cameraComponent, node.camera);
      }
      this.gk(json, entity, node);
      this.hk(json, entity, node);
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
  static gk(json, entity, node) {
    var _a, _b;
    const lightComponent = (_a = entity.tryToGetLight) == null ? void 0 : _a.call(entity);
    if (Is.not.exist(lightComponent) || lightComponent.enable !== true) {
      return;
    }
    if (lightComponent.type === LightType.Ambient) {
      this.ik(lightComponent, node);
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
    const lightsExtension = this.jk(json);
    const lightIndex = lightsExtension.lights.length;
    lightsExtension.lights.push(gltfLight);
    this.Oj.set(lightComponent, lightIndex);
    this.Lj(json, "KHR_lights_punctual");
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
  static ik(lightComponent, node) {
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
  static jk(json) {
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
  static hk(json, entity, node) {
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
    this.Lj(json, "RHODONITE_raymarching");
  }
  static Lj(json, extensionName) {
    if (json.extensionsUsed.indexOf(extensionName) === -1) {
      json.extensionsUsed.push(extensionName);
    }
  }
  static Sj(rnMaterial, materialIndex) {
    if (Is.not.exist(rnMaterial)) {
      return;
    }
    let indices = this.Mj.get(rnMaterial);
    if (Is.not.exist(indices)) {
      indices = [];
      this.Mj.set(rnMaterial, indices);
    }
    indices.push(materialIndex);
  }
  static Nj(trackName, pointer) {
    let exportedPointers = this.Qj.get(trackName);
    if (Is.not.exist(exportedPointers)) {
      exportedPointers = /* @__PURE__ */ new Set();
      this.Qj.set(trackName, exportedPointers);
    }
    if (exportedPointers.has(pointer)) {
      return false;
    }
    exportedPointers.add(pointer);
    return true;
  }
  static fk(json, channel, trackName) {
    const pathName = channel.target.pathName;
    if (typeof pathName !== "string") {
      return void 0;
    }
    if (isRuntimeOnlyAnimationPath(pathName)) {
      return null;
    }
    if (pathName.startsWith("material/")) {
      const semantic = pathName.substring("material/".length);
      return this.kk(json, channel, semantic, trackName);
    }
    if (pathName.startsWith("light_")) {
      return this.lk(json, channel, pathName, trackName);
    }
    if (pathName.startsWith("camera_")) {
      return this.mk(json, channel, pathName, trackName);
    }
    if (pathName === "visibility") {
      return this.nk(json, channel, trackName);
    }
    return void 0;
  }
  static nk(json, channel, trackName) {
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
    if (!this.Nj(trackName, pointer)) {
      return null;
    }
    this.Lj(json, "KHR_animation_pointer");
    this.Lj(json, "KHR_node_visibility");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static kk(json, channel, semantic, trackName) {
    const materials = this.ok(semantic, channel.animatedValue);
    if (materials.length === 0) {
      this.Tj(semantic, true);
      return null;
    }
    const targets = [];
    const emitted = /* @__PURE__ */ new Set();
    for (const [rnMaterial, gltfIndices] of materials) {
      const binding = getGltfMaterialBindingsOf(rnMaterial).byParam(semantic);
      if (binding == null || !binding.animatable) {
        this.Tj(semantic, false);
        continue;
      }
      this.Lj(json, "KHR_animation_pointer");
      for (const materialIndex of gltfIndices) {
        if (emitted.has(materialIndex)) {
          continue;
        }
        emitted.add(materialIndex);
        const pointer = `/materials/${materialIndex}${binding.pointer}`;
        if (!this.pk(json, materialIndex, rnMaterial, binding)) {
          Logger.default.warn(
            `KHR_animation_pointer: the animation of '${semantic}' is not exported, because the exported material has no '${binding.parentPointer}' to hold it.`
          );
          continue;
        }
        if (!this.Nj(trackName, pointer)) {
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
    }
    return targets.length > 0 ? targets : null;
  }
  /**
   * Makes sure that the exported material contains the property an animation channel targets. The material body
   * omits glTF defaults (e.g. an extension whose factors are all default), so the property or the objects holding it
   * may be missing: they are created, with the property set to the parameter's current value, together with the
   * extensions glTF requires with them. A missing textureInfo cannot be created (it needs a texture), so the target is
   * then unusable.
   * @returns Whether the target exists in the exported material
   */
  static pk(json, materialIndex, rnMaterial, binding) {
    var _a;
    const gltfMaterial = json.materials[materialIndex];
    if (gltfMaterial == null) {
      return false;
    }
    const bindings = getGltfMaterialBindingsOf(rnMaterial);
    const keys = binding.parentPointer === "" ? [] : binding.parentPointer.slice(1).split("/");
    const decode = (token) => token.replace(/~1/g, "/").replace(/~0/g, "~");
    let node = gltfMaterial;
    let path = "";
    for (const token of keys) {
      path = `${path}/${token}`;
      const child = node != null ? node[decode(token)] : void 0;
      if (child == null) {
        const owner = bindings.byPointer(path);
        if (owner != null && isTextureParamKind(owner.kind)) {
          return false;
        }
      } else if (typeof child !== "object" || Array.isArray(child)) {
        return false;
      }
      node = child;
    }
    let parent = gltfMaterial;
    let parentKey = "";
    for (const token of keys) {
      const key = decode(token);
      if (parent[key] == null) {
        parent[key] = {};
        if (parentKey === "extensions") {
          this.Lj(json, key);
        }
      }
      parent = parent[key];
      parentKey = key;
    }
    if (parent[binding.property] == null) {
      const current = getParamByName(rnMaterial, binding.param);
      const components = current != null && typeof current === "object" ? (_a = current._v) != null ? _a : ArrayBuffer.isView(current) ? current : void 0 : void 0;
      const values = typeof current === "number" ? [current] : components != null ? Array.from(components) : void 0;
      if (values == null || values.length === 0) {
        return false;
      }
      parent[binding.property] = values.length === 1 ? values[0] : values;
    }
    addRequiredGltfExtensions(json.materials[materialIndex], (name) => this.Lj(json, name));
    return true;
  }
  static ok(semantic, animatedValue) {
    const materials = [];
    for (const [rnMaterial, gltfIndices] of this.Mj.entries()) {
      const parameter = rnMaterial._getParameterValue(semantic);
      if (parameter === animatedValue) {
        materials.push([rnMaterial, gltfIndices]);
      }
    }
    return materials;
  }
  static lk(json, channel, pathName, trackName) {
    var _a, _b;
    const lightComponent = (_b = (_a = channel.target.entity).tryToGetLight) == null ? void 0 : _b.call(_a);
    if (Is.not.exist(lightComponent)) {
      return null;
    }
    const lightIndex = this.Oj.get(lightComponent);
    if (Is.not.exist(lightIndex)) {
      return null;
    }
    const suffix = LIGHT_POINTER_SUFFIX_MAP[pathName];
    if (Is.not.exist(suffix)) {
      return null;
    }
    const pointer = `/extensions/KHR_lights_punctual/lights/${lightIndex}${suffix}`;
    if (!this.Nj(trackName, pointer)) {
      return null;
    }
    this.Lj(json, "KHR_animation_pointer");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static mk(json, channel, pathName, trackName) {
    var _a, _b;
    const cameraComponent = (_b = (_a = channel.target.entity).tryToGetCamera) == null ? void 0 : _b.call(_a);
    if (Is.not.exist(cameraComponent)) {
      return null;
    }
    const cameraIndex = this.Pj.get(cameraComponent);
    if (Is.not.exist(cameraIndex)) {
      return null;
    }
    const suffix = this.qk(pathName, cameraComponent);
    if (Is.not.exist(suffix)) {
      return null;
    }
    const pointer = `/cameras/${cameraIndex}${suffix}`;
    if (!this.Nj(trackName, pointer)) {
      return null;
    }
    this.Lj(json, "KHR_animation_pointer");
    return {
      path: "pointer",
      extensions: {
        KHR_animation_pointer: {
          pointer
        }
      }
    };
  }
  static Tj(semantic, missingMaterial) {
    if (this.Rj.has(semantic)) {
      return;
    }
    this.Rj.add(semantic);
    if (missingMaterial) {
      Logger.default.warn(`KHR_animation_pointer: No material parameter found for semantic "${semantic}".`);
    } else {
      Logger.default.warn(`KHR_animation_pointer: Unsupported material semantic "${semantic}". Animation skipped.`);
    }
  }
  static qk(pathName, cameraComponent) {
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
  static async $j(json, entities, option) {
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
        await this.rk(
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
  static async rk(json, mesh, gltf2Mesh, promises, bufferIdx, option, variantNameToIndex) {
    const primitiveCount = mesh.getPrimitiveNumber();
    for (let j = 0; j < primitiveCount; j++) {
      const rnPrimitive = mesh.getPrimitiveAt(j);
      const primitive = gltf2Mesh.primitives[j];
      const rnMaterial = rnPrimitive.material;
      const material = await this.Uj(json, rnMaterial, promises, bufferIdx, option);
      const materialIndex = json.materials.length;
      json.materials.push(material);
      primitive.material = materialIndex;
      this.Sj(rnMaterial, materialIndex);
      __pruneUnusedVertexAttributes(primitive, material);
      await this.sk(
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
  static async sk(json, rnPrimitive, primitive, promises, bufferIdx, option, variantNameToIndex, baseMaterialIndex) {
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
        const gltfVariantMaterial = await this.Uj(
          json,
          variantMaterial,
          promises,
          bufferIdx,
          option
        );
        materialIndex = json.materials.length;
        json.materials.push(gltfVariantMaterial);
        this.Sj(variantMaterial, materialIndex);
      }
      const variantIndex = this.tk(json, variantName, variantNameToIndex);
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
    this.Lj(json, "KHR_materials_variants");
  }
  static tk(json, variantName, variantNameToIndex) {
    let variantIndex = variantNameToIndex.get(variantName);
    if (variantIndex !== void 0) {
      return variantIndex;
    }
    const materialVariantsExtension = this.uk(json);
    variantIndex = materialVariantsExtension.variants.length;
    materialVariantsExtension.variants.push({
      name: variantName
    });
    variantNameToIndex.set(variantName, variantIndex);
    return variantIndex;
  }
  static uk(json) {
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
  static async Uj(json, rnMaterial, promises, bufferIdx, option) {
    const material = {
      pbrMetallicRoughness: {}
    };
    if (Is.exist(rnMaterial)) {
      if (rnMaterial.isNodeBasedMaterial && rnMaterial.shaderNodeJson != null) {
        await this.vk(material, rnMaterial, json, promises, bufferIdx, option);
      } else {
        await this.wk(material, rnMaterial, json, promises, bufferIdx, option);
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
  static async vk(material, rnMaterial, json, promises, bufferIdx, option) {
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
    const textureUniforms = await this.Vj(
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
    this.Lj(json, EXTENSION_NAME);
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
  static async Vj(rnMaterial, json, promises, bufferIdx, option, semanticFilter = () => true) {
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
        const textureParam = getParamByName(rnMaterial, info.semantic);
        if (textureParam != null) {
          const { texture, sampler } = textureParam;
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
  static async ak(json, option) {
    const componentMaterials = option.raymarchingComponentMaterials;
    if (componentMaterials != null && componentMaterials.length > 0) {
      await this.xk(json, componentMaterials, option);
      return;
    }
    const raymarchingMaterial = option.raymarchingMaterial;
    if (raymarchingMaterial == null) {
      return;
    }
    const textures = await this.Wj(json, raymarchingMaterial, option);
    if (textures == null) {
      return;
    }
    if (Is.not.exist(json.extensions)) {
      json.extensions = {};
    }
    json.extensions.RHODONITE_raymarching_materials = {
      textures
    };
    this.Lj(json, "RHODONITE_raymarching_materials");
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
  static async xk(json, componentMaterials, option) {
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
      const textures = await this.Wj(json, material, option);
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
      this.Lj(json, "RHODONITE_raymarching");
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
  static async Wj(json, material, option) {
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
    const textures = await this.Vj(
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
  static async wk(material, rnMaterial, json, promises, bufferIdx, option) {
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
    this.yk(json, material, rnMaterial, processTexture);
  }
  static yk(json, material, rnMaterial, processTexture) {
    exportGltfMaterialParams(
      rnMaterial,
      material,
      processTexture,
      (extensionName) => this.Lj(json, extensionName)
    );
    exportGltfMaterialAlpha(rnMaterial, material);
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
  static ck(json) {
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
  static dk(_json, filename, arraybuffer) {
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
  static ek(json, filename, arraybuffer) {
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
Gltf2Exporter.Mj = /* @__PURE__ */ new Map();
Gltf2Exporter.Oj = /* @__PURE__ */ new Map();
Gltf2Exporter.Pj = /* @__PURE__ */ new Map();
Gltf2Exporter.Qj = /* @__PURE__ */ new Map();
Gltf2Exporter.Rj = /* @__PURE__ */ new Set();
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
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vZXhwb3J0ZXIvR2x0ZjJFeHBvcnRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBBbmltYXRpb25DaGFubmVsLCBBbmltYXRpb25QYXRoTmFtZSB9IGZyb20gJy4uLy4uL3R5cGVzL0FuaW1hdGlvblR5cGVzJztcbmltcG9ydCB7XG4gIHR5cGUgR2x0ZjIsXG4gIHR5cGUgR2x0ZjJDYW1lcmEsXG4gIHR5cGUgR2x0ZjJNZXNoLFxuICB0eXBlIEdsdGYyTm9kZSxcbiAgdHlwZSBHbHRmMlRleHR1cmUsXG4gIHR5cGUgR2x0ZjJUZXh0dXJlU2FtcGxlcixcbiAgaXNTYW1lR2xURjJUZXh0dXJlU2FtcGxlcixcbiAgdHlwZSBLSFJfbGlnaHRzX3B1bmN0dWFsLFxuICB0eXBlIEtIUl9saWdodHNfcHVuY3R1YWxfTGlnaHQsXG4gIHR5cGUgS0hSX21hdGVyaWFsc192YXJpYW50cyxcbiAgdHlwZSBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzX1ByaW1pdGl2ZUV4dGVuc2lvbixcbiAgdHlwZSBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMsXG4gIFRhZ0tock5vZGVWaXNpYmlsaXR5RW5hYmxlZCxcbiAgVGFnS2hyTm9kZVZpc2liaWxpdHlWaXNpYmxlLFxufSBmcm9tICcuLi8uLi90eXBlcy9nbFRGMic7XG5pbXBvcnQgdHlwZSB7IEdsdGYyRXgsIEdsdGYySW1hZ2VFeCwgR2x0ZjJNYXRlcmlhbEV4IH0gZnJvbSAnLi4vLi4vdHlwZXMvZ2xURjJGb3JPdXRwdXQnO1xuaW1wb3J0IHsgVkVSU0lPTiB9IGZyb20gJy4uLy4uL3ZlcnNpb24nO1xuaW1wb3J0IHR5cGUgeyBDYW1lcmFDb21wb25lbnQgfSBmcm9tICcuLi9jb21wb25lbnRzL0NhbWVyYS9DYW1lcmFDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB0eXBlIHsgVGFnIH0gZnJvbSAnLi4vY29yZS9Sbk9iamVjdCc7XG5pbXBvcnQgeyBDYW1lcmFUeXBlLCBMaWdodFR5cGUsIFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi9kZWZpbml0aW9ucyc7XG5pbXBvcnQgdHlwZSB7IE1lc2ggfSBmcm9tICcuLi9nZW9tZXRyeS9NZXNoJztcbmltcG9ydCB0eXBlIHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHsgSUFuaW1hdGlvbkVudGl0eSwgSU1lc2hFbnRpdHksIElTY2VuZUdyYXBoRW50aXR5LCBJU2tlbGV0YWxFbnRpdHkgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBnZXRHbHRmTWF0ZXJpYWxCaW5kaW5nc09mIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvUGJyVWJlck1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgdHlwZSB7IE1hdGVyaWFsIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWwnO1xuaW1wb3J0IHsgZ2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgdHlwZSB7IEdsdGZNYXRlcmlhbEJpbmRpbmcgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL0dsdGZNYXRlcmlhbEJpbmRpbmdzJztcbmltcG9ydCB7IGlzVGV4dHVyZVBhcmFtS2luZCB9IGZyb20gJy4uL21hdGVyaWFscy9zY2hlbWEvTWF0ZXJpYWxQYXJhbXMnO1xuaW1wb3J0IHR5cGUgeyBJQW5pbWF0ZWRWYWx1ZSB9IGZyb20gJy4uL21hdGgvSUFuaW1hdGVkVmFsdWUnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IFF1YXRlcm5pb24gfSBmcm9tICcuLi9tYXRoL1F1YXRlcm5pb24nO1xuaW1wb3J0IHR5cGUgeyBBY2Nlc3NvciB9IGZyb20gJy4uL21lbW9yeS9BY2Nlc3Nvcic7XG5pbXBvcnQgdHlwZSB7IEJ1ZmZlciB9IGZyb20gJy4uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXJWaWV3IH0gZnJvbSAnLi4vbWVtb3J5L0J1ZmZlclZpZXcnO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IEVuZ2luZSB9IGZyb20gJy4uL3N5c3RlbS9FbmdpbmUnO1xuaW1wb3J0IHR5cGUgeyBBYnN0cmFjdFRleHR1cmUgfSBmcm9tICcuLi90ZXh0dXJlcy9BYnN0cmFjdFRleHR1cmUnO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyIH0gZnJvbSAnLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgeyBjcmVhdGVFZmZla3NlZXIgfSBmcm9tICcuL0dsdGYyRXhwb3J0ZXJFZmZla3NlZXInO1xuaW1wb3J0IHtcbiAgX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mQW5pbWF0aW9uLFxuICBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZNZXNoLFxuICBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZTa2luLFxuICBfX2RlbGV0ZUVtcHR5QXJyYXlzLFxuICBfX3BydW5lVW51c2VkVmVydGV4QXR0cmlidXRlcyxcbiAgX19yZW1vdmVVbnVzZWRBY2Nlc3NvcnNBbmRCdWZmZXJWaWV3cyxcbiAgdHlwZSBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUsXG4gIHR5cGUgQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb24sXG4gIHR5cGUgQW5pbWF0aW9uRXhwb3J0T3B0aW9ucyxcbiAgZ2VuZXJhdGVHbGJBcnJheUJ1ZmZlcixcbiAgaGFuZGxlVGV4dHVyZUltYWdlLFxuICBpc1J1bnRpbWVPbmx5QW5pbWF0aW9uUGF0aCxcbn0gZnJvbSAnLi9HbHRmMkV4cG9ydGVyT3BzJztcbmltcG9ydCB7XG4gIGFkZFJlcXVpcmVkR2x0ZkV4dGVuc2lvbnMsXG4gIGV4cG9ydEdsdGZNYXRlcmlhbEFscGhhLFxuICBleHBvcnRHbHRmTWF0ZXJpYWxQYXJhbXMsXG59IGZyb20gJy4vR2x0Zk1hdGVyaWFsUGFyYW1zRXhwb3J0ZXInO1xuXG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0dMVEYgPSAnZ2xURic7XG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0dMQiA9ICdnbFRGLUJpbmFyeSc7XG5leHBvcnQgY29uc3QgR0xURjJfRVhQT1JUX0RSQUNPID0gJ2dsVEYtRHJhY28nO1xuZXhwb3J0IGNvbnN0IEdMVEYyX0VYUE9SVF9FTUJFRERFRCA9ICdnbFRGLUVtYmVkZGVkJztcbmV4cG9ydCBjb25zdCBHTFRGMl9FWFBPUlRfTk9fRE9XTkxPQUQgPSAnTm8tRG93bmxvYWQnO1xuXG4vKipcbiAqIGdsVEYyIEV4cG9ydCBUeXBlIGRlZmluaXRpb25zXG4gKi9cbmV4cG9ydCB0eXBlIEdsdGYyRXhwb3J0VHlwZSA9XG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9HTFRGXG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9HTEJcbiAgfCB0eXBlb2YgR0xURjJfRVhQT1JUX0RSQUNPXG4gIHwgdHlwZW9mIEdMVEYyX0VYUE9SVF9FTUJFRERFRFxuICB8IHR5cGVvZiBHTFRGMl9FWFBPUlRfTk9fRE9XTkxPQUQ7XG5cbi8qKlxuICogQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciBnbFRGMiBleHBvcnQgcHJvY2Vzc1xuICovXG5leHBvcnQgaW50ZXJmYWNlIEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMge1xuICAvKiogVGFyZ2V0IGVudGl0aWVzIHRvIGV4cG9ydC4gSWYgc3BlY2lmaWVkLCBpbmNsdWRlcyB0aGVpciBkZXNjZW5kYW50cyBpbiB0aGUgb3V0cHV0ICovXG4gIGVudGl0aWVzPzogSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgLyoqIEV4cG9ydCBmb3JtYXQgdHlwZSAqL1xuICB0eXBlOiBHbHRmMkV4cG9ydFR5cGU7XG4gIC8qKiBUYWdzIHRvIGV4Y2x1ZGUgZnJvbSBleHBvcnQgKi9cbiAgZXhjbHVkZVRhZ3M/OiBUYWdbXTtcbiAgLyoqXG4gICAqIFRoZSBzaGFyZWQgcmF5bWFyY2hpbmcgbWF0ZXJpYWwuIEl0cyB1c2VyLWFzc2lnbmVkIFRleHR1cmUyRCBwYXJhbWV0ZXJzIGFyZSBleHBvcnRlZCB0byB0aGVcbiAgICogUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscyByb290IGV4dGVuc2lvbiBzbyB0aGF0IHRoZXkgc3Vydml2ZSBhIHNhdmUvbG9hZCByb3VuZCB0cmlwLlxuICAgKiBJZ25vcmVkIHdoZW4gYHJheW1hcmNoaW5nQ29tcG9uZW50TWF0ZXJpYWxzYCBpcyBwcm92aWRlZC5cbiAgICovXG4gIHJheW1hcmNoaW5nTWF0ZXJpYWw/OiBNYXRlcmlhbDtcbiAgLyoqXG4gICAqIFBlci1jb21wb25lbnQgcmF5bWFyY2hpbmcgbWF0ZXJpYWxzLiBFYWNoIG1hdGVyaWFsJ3MgdXNlci1hc3NpZ25lZCBUZXh0dXJlMkQgcGFyYW1ldGVycyBhcmVcbiAgICogZXhwb3J0ZWQgaW50byB0aGF0IGNvbXBvbmVudCdzIGBSSE9ET05JVEVfcmF5bWFyY2hpbmdgIG5vZGUgZXh0ZW5zaW9uLCBzbyBjb21wb25lbnRzIHdpdGhcbiAgICogZGlmZmVyZW50IHRleHR1cmVzIHJvdW5kLXRyaXAgaW5kZXBlbmRlbnRseS4gV2hlbiBwcm92aWRlZCAobm9uLWVtcHR5KSwgdGhlIHJvb3Qgc2hhcmVkXG4gICAqIHRleHR1cmUgZXh0ZW5zaW9uIGlzIG5vdCB3cml0dGVuLlxuICAgKi9cbiAgcmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHM/OiB7IGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHk7IG1hdGVyaWFsOiBNYXRlcmlhbCB9W107XG59XG5cbi8qKlxuICogVGhlIGdsVEYyIGZvcm1hdCBFeHBvcnRlciBjbGFzcy5cbiAqXG4gKiBUaGlzIGNsYXNzIHByb3ZpZGVzIGZ1bmN0aW9uYWxpdHkgdG8gZXhwb3J0IFJob2Rvbml0ZSBzY2VuZSBkYXRhIHRvIGdsVEYgMi4wIGZvcm1hdC5cbiAqIEl0IHN1cHBvcnRzIHZhcmlvdXMgZXhwb3J0IGZvcm1hdHMgaW5jbHVkaW5nIC5nbHRmLCAuZ2xiLCBhbmQgZW1iZWRkZWQgZm9ybWF0cy5cbiAqL1xuZXhwb3J0IGNsYXNzIEdsdGYyRXhwb3J0ZXIge1xuICBwcml2YXRlIGNvbnN0cnVjdG9yKCkge31cblxuICBwcml2YXRlIHN0YXRpYyBfX21hdGVyaWFsVG9HbHRmTWF0ZXJpYWxJbmRpY2VzOiBNYXA8TWF0ZXJpYWwsIG51bWJlcltdPiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19saWdodENvbXBvbmVudFRvTGlnaHRJbmRleDogTWFwPExpZ2h0Q29tcG9uZW50LCBudW1iZXI+ID0gbmV3IE1hcCgpO1xuICBwcml2YXRlIHN0YXRpYyBfX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXg6IE1hcDxDYW1lcmFDb21wb25lbnQsIG51bWJlcj4gPSBuZXcgTWFwKCk7XG4gIHByaXZhdGUgc3RhdGljIF9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2s6IE1hcDxzdHJpbmcsIFNldDxzdHJpbmc+PiA9IG5ldyBNYXAoKTtcbiAgcHJpdmF0ZSBzdGF0aWMgX193YXJuZWRNYXRlcmlhbFNlbWFudGljczogU2V0PHN0cmluZz4gPSBuZXcgU2V0KCk7XG5cbiAgLyoqXG4gICAqIEV4cG9ydHMgc2NlbmUgZGF0YSBmcm9tIHRoZSBSaG9kb25pdGUgc3lzdGVtIGluIGdsVEYyIGZvcm1hdC5cbiAgICpcbiAgICogVGhpcyBpcyB0aGUgbWFpbiBlbnRyeSBwb2ludCBmb3IgZ2xURjIgZXhwb3J0IGZ1bmN0aW9uYWxpdHkuIEl0IHByb2Nlc3Nlc1xuICAgKiB0aGUgc2NlbmUgZ3JhcGgsIG1hdGVyaWFscywgYW5pbWF0aW9ucywgYW5kIG90aGVyIGRhdGEgdG8gY3JlYXRlIGEgY29tcGxldGVcbiAgICogZ2xURjIgb3V0cHV0IGluIHRoZSBzcGVjaWZpZWQgZm9ybWF0LlxuICAgKlxuICAgKiBAcGFyYW0gZmlsZW5hbWUgLSBUaGUgdGFyZ2V0IG91dHB1dCBmaWxlbmFtZSAod2l0aG91dCBleHRlbnNpb24pXG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgY29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAqIEByZXR1cm5zIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgZ2VuZXJhdGVkIGdsVEYyIEFycmF5QnVmZmVyXG4gICAqXG4gICAqIEBleGFtcGxlXG4gICAqIGBgYHR5cGVzY3JpcHRcbiAgICogY29uc3QgYnVmZmVyID0gYXdhaXQgR2x0ZjJFeHBvcnRlci5leHBvcnQoJ215U2NlbmUnLCB7XG4gICAqICAgdHlwZTogR0xURjJfRVhQT1JUX0dMQixcbiAgICogICBlbnRpdGllczogW3Jvb3RFbnRpdHldXG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIHN0YXRpYyBhc3luYyBleHBvcnQoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZmlsZW5hbWU6IHN0cmluZyxcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMgPSB7XG4gICAgICBlbnRpdGllczogdW5kZWZpbmVkLFxuICAgICAgdHlwZTogR0xURjJfRVhQT1JUX0dMQixcbiAgICB9XG4gICkge1xuICAgIGNvbnN0IHsgY29sbGVjdGVkRW50aXRpZXMsIHRvcExldmVsRW50aXRpZXMgfSA9IHRoaXMuX19jb2xsZWN0RW50aXRpZXMoZW5naW5lLCBvcHRpb24pO1xuXG4gICAgdGhpcy5fX21hdGVyaWFsVG9HbHRmTWF0ZXJpYWxJbmRpY2VzLmNsZWFyKCk7XG4gICAgdGhpcy5fX2xpZ2h0Q29tcG9uZW50VG9MaWdodEluZGV4LmNsZWFyKCk7XG4gICAgdGhpcy5fX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXguY2xlYXIoKTtcbiAgICB0aGlzLl9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2suY2xlYXIoKTtcbiAgICB0aGlzLl9fd2FybmVkTWF0ZXJpYWxTZW1hbnRpY3MuY2xlYXIoKTtcblxuICAgIGNvbnN0IHsganNvbiwgZmlsZU5hbWUgfTogeyBqc29uOiBHbHRmMkV4OyBmaWxlTmFtZTogc3RyaW5nIH0gPSB0aGlzLl9fY3JlYXRlSnNvbkJhc2UoZmlsZW5hbWUpO1xuXG4gICAgdGhpcy5fX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzKTtcblxuICAgIHRoaXMuX19jcmVhdGVOb2Rlcyhqc29uLCBjb2xsZWN0ZWRFbnRpdGllcywgdG9wTGV2ZWxFbnRpdGllcyk7XG5cbiAgICBhd2FpdCB0aGlzLl9fY3JlYXRlTWF0ZXJpYWxzKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzIGFzIHVua25vd24gYXMgSU1lc2hFbnRpdHlbXSwgb3B0aW9uKTtcbiAgICBhd2FpdCB0aGlzLl9fZXhwb3J0UmF5bWFyY2hpbmdNYXRlcmlhbHMoanNvbiwgb3B0aW9uKTtcblxuICAgIHRoaXMuX19jcmVhdGVBbmltYXRpb25EYXRhKGpzb24sIGNvbGxlY3RlZEVudGl0aWVzIGFzIHVua25vd24gYXMgSUFuaW1hdGlvbkVudGl0eVtdKTtcblxuICAgIGNyZWF0ZUVmZmVrc2Vlcihqc29uLCBjb2xsZWN0ZWRFbnRpdGllcyk7XG5cbiAgICBfX3JlbW92ZVVudXNlZEFjY2Vzc29yc0FuZEJ1ZmZlclZpZXdzKGpzb24pO1xuXG4gICAgY29uc3QgYXJyYXlidWZmZXIgPSB0aGlzLl9fY3JlYXRlQmluYXJ5KGpzb24pO1xuXG4gICAgX19kZWxldGVFbXB0eUFycmF5cyhqc29uKTtcblxuICAgIGNvbnN0IGdsYkFycmF5QnVmZmVyID0gZ2VuZXJhdGVHbGJBcnJheUJ1ZmZlcihqc29uLCBhcnJheWJ1ZmZlcik7XG5cbiAgICBpZiAob3B0aW9uLnR5cGUgPT09IEdMVEYyX0VYUE9SVF9HTEIpIHtcbiAgICAgIHRoaXMuX19kb3dubG9hZEdsYihqc29uLCBmaWxlTmFtZSwgZ2xiQXJyYXlCdWZmZXIpO1xuICAgIH0gZWxzZSBpZiAob3B0aW9uLnR5cGUgPT09IEdMVEYyX0VYUE9SVF9HTFRGKSB7XG4gICAgICB0aGlzLl9fZG93bmxvYWRHbHRmKGpzb24sIGZpbGVOYW1lLCBhcnJheWJ1ZmZlcik7XG4gICAgfVxuXG4gICAgcmV0dXJuIGdsYkFycmF5QnVmZmVyO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbGxlY3RzIHRhcmdldCBlbnRpdGllcyBmb3IgZXhwb3J0LCBpbmNsdWRpbmcgdGhlaXIgZGVzY2VuZGFudHMuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIHByb2Nlc3NlcyB0aGUgZW50aXR5IGhpZXJhcmNoeSB0byBkZXRlcm1pbmUgd2hpY2ggZW50aXRpZXMgc2hvdWxkXG4gICAqIGJlIGluY2x1ZGVkIGluIHRoZSBleHBvcnQuIEl0IGhhbmRsZXMgdGFnLWJhc2VkIGZpbHRlcmluZyBhbmQgZW5zdXJlcyB0aGF0XG4gICAqIGhpZXJhcmNoaWNhbCByZWxhdGlvbnNoaXBzIGFyZSBwcmVzZXJ2ZWQuXG4gICAqXG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgY29uZmlndXJhdGlvbiBvcHRpb25zIGNvbnRhaW5pbmcgZW50aXR5IGZpbHRlcnNcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgY29sbGVjdGVkIGVudGl0aWVzIGFuZCB0b3AtbGV2ZWwgZW50aXRpZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29sbGVjdEVudGl0aWVzKGVuZ2luZTogRW5naW5lLCBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMgfCB1bmRlZmluZWQpIHtcbiAgICBjb25zdCBjaGVja1Bhc3NPck5vdFdpdGhUYWdzID0gKGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHkpID0+IHtcbiAgICAgIGlmIChJcy5leGlzdChvcHRpb24pICYmIElzLmV4aXN0KG9wdGlvbi5leGNsdWRlVGFncykpIHtcbiAgICAgICAgZm9yIChjb25zdCB0YWcgb2Ygb3B0aW9uLmV4Y2x1ZGVUYWdzKSB7XG4gICAgICAgICAgaWYgKGVudGl0eS5tYXRjaFRhZyh0YWcudGFnLCB0YWcudmFsdWUpKSB7XG4gICAgICAgICAgICByZXR1cm4gZmFsc2U7IC8vIGV4bHVkZXNcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKGVudGl0eS5tYXRjaFRhZygnQmVpbmcnLCAnZ2l6bW8nKSkge1xuICAgICAgICAgIHJldHVybiB0cnVlO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9O1xuICAgIGNvbnN0IGV4Y2x1ZGVXaXRoVGFncyA9IChlbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5KSA9PiB7XG4gICAgICBpZiAoSXMuZXhpc3Qob3B0aW9uKSAmJiBJcy5leGlzdChvcHRpb24uZXhjbHVkZVRhZ3MpKSB7XG4gICAgICAgIGZvciAoY29uc3QgdGFnIG9mIG9wdGlvbi5leGNsdWRlVGFncykge1xuICAgICAgICAgIGlmIChlbnRpdHkubWF0Y2hUYWcodGFnLnRhZywgdGFnLnZhbHVlKSkge1xuICAgICAgICAgICAgcmV0dXJuIFtdO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgcmV0dXJuIFtlbnRpdHldO1xuICAgIH07XG4gICAgY29uc3QgY29sbGVjdERlc2NlbmRhbnRzID0gKGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHksIHJvb3Q6IGJvb2xlYW4pOiBJU2NlbmVHcmFwaEVudGl0eVtdID0+IHtcbiAgICAgIGNvbnN0IHNnID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgICBpZiAoc2cuY2hpbGRyZW4ubGVuZ3RoID4gMCkge1xuICAgICAgICBjb25zdCBhcnJheTogSVNjZW5lR3JhcGhFbnRpdHlbXSA9IHJvb3QgPyBbXSA6IGV4Y2x1ZGVXaXRoVGFncyhlbnRpdHkpO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHNnLmNoaWxkcmVuLmxlbmd0aDsgaSsrKSB7XG4gICAgICAgICAgY29uc3QgY2hpbGQgPSBzZy5jaGlsZHJlbltpXTtcbiAgICAgICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShhcnJheSwgY29sbGVjdERlc2NlbmRhbnRzKGNoaWxkLmVudGl0eSwgZmFsc2UpKTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm4gYXJyYXk7XG4gICAgICB9XG4gICAgICByZXR1cm4gcm9vdCA/IFtdIDogZXhjbHVkZVdpdGhUYWdzKGVudGl0eSk7XG4gICAgfTtcbiAgICBpZiAoSXMuZXhpc3Qob3B0aW9uKSAmJiBJcy5leGlzdChvcHRpb24uZW50aXRpZXMpICYmIG9wdGlvbi5lbnRpdGllcy5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCBjb2xsZWN0ZWREZXNjZW5kYW50cyA9IG9wdGlvbi5lbnRpdGllcy5mbGF0TWFwKGVudGl0eSA9PiBjb2xsZWN0RGVzY2VuZGFudHMoZW50aXR5LCB0cnVlKSk7XG5cbiAgICAgIGxldCB0b3BMZXZlbEVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdID0gW107XG4gICAgICBvcHRpb24uZW50aXRpZXMuZm9yRWFjaChlbnRpdHkgPT4ge1xuICAgICAgICAvLyBpZiAoY29sbGVjdGVkRGVzY2VuZGFudHMuaW5kZXhPZihlbnRpdHkpID09PSAtMSkge1xuICAgICAgICBpZiAoY29sbGVjdGVkRGVzY2VuZGFudHMuaW5kZXhPZihlbnRpdHkpID09PSAtMSAmJiBjaGVja1Bhc3NPck5vdFdpdGhUYWdzKGVudGl0eSkpIHtcbiAgICAgICAgICB0b3BMZXZlbEVudGl0aWVzLnB1c2goZW50aXR5KTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgICBsZXQgY29sbGVjdGVkRW50aXRpZXMgPSBvcHRpb24uZW50aXRpZXMuY29uY2F0KCk7XG4gICAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShjb2xsZWN0ZWRFbnRpdGllcywgY29sbGVjdGVkRGVzY2VuZGFudHMpO1xuICAgICAgY29sbGVjdGVkRW50aXRpZXMgPSBbLi4ubmV3IFNldChjb2xsZWN0ZWRFbnRpdGllcyldO1xuICAgICAgaWYgKHRvcExldmVsRW50aXRpZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIHRvcExldmVsRW50aXRpZXMgPSBjb2xsZWN0ZWRFbnRpdGllcztcbiAgICAgIH1cbiAgICAgIHJldHVybiB7IGNvbGxlY3RlZEVudGl0aWVzLCB0b3BMZXZlbEVudGl0aWVzIH07XG4gICAgfVxuICAgIGxldCBjb2xsZWN0ZWRFbnRpdGllcyA9IGVuZ2luZS5lbnRpdHlSZXBvc2l0b3J5Ll9nZXRFbnRpdGllcygpIGFzIHVua25vd24gYXMgSVNjZW5lR3JhcGhFbnRpdHlbXTtcbiAgICBjb2xsZWN0ZWRFbnRpdGllcyA9IGNvbGxlY3RlZEVudGl0aWVzLmZpbHRlcihlbnRpdHkgPT4gY2hlY2tQYXNzT3JOb3RXaXRoVGFncyhlbnRpdHkpKTtcbiAgICBsZXQgdG9wTGV2ZWxFbnRpdGllcyA9IFNjZW5lR3JhcGhDb21wb25lbnQuZ2V0VG9wTGV2ZWxDb21wb25lbnRzKCkuZmxhdE1hcChjID0+IGMuZW50aXR5KTtcbiAgICB0b3BMZXZlbEVudGl0aWVzID0gdG9wTGV2ZWxFbnRpdGllcy5maWx0ZXIoZW50aXR5ID0+IGNoZWNrUGFzc09yTm90V2l0aFRhZ3MoZW50aXR5KSk7XG5cbiAgICBjb2xsZWN0ZWRFbnRpdGllcyA9IGNvbGxlY3RlZEVudGl0aWVzLmZsYXRNYXAoZW50aXR5ID0+IGNvbGxlY3REZXNjZW5kYW50cyhlbnRpdHksIHRydWUpKTtcbiAgICBBcnJheS5wcm90b3R5cGUucHVzaC5hcHBseShjb2xsZWN0ZWRFbnRpdGllcywgdG9wTGV2ZWxFbnRpdGllcyk7XG4gICAgY29sbGVjdGVkRW50aXRpZXMgPSBbLi4ubmV3IFNldChjb2xsZWN0ZWRFbnRpdGllcyldO1xuXG4gICAgcmV0dXJuIHsgY29sbGVjdGVkRW50aXRpZXMsIHRvcExldmVsRW50aXRpZXMgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIHRoZSBiYXNlIHN0cnVjdHVyZSBvZiB0aGUgZ2xURjIgSlNPTiBkb2N1bWVudC5cbiAgICpcbiAgICogSW5pdGlhbGl6ZXMgdGhlIGZ1bmRhbWVudGFsIGdsVEYyIHN0cnVjdHVyZSB3aXRoIHJlcXVpcmVkIGZpZWxkcyBsaWtlIGFzc2V0LFxuICAgKiBidWZmZXJzLCBhbmQgZW1wdHkgYXJyYXlzIGZvciB2YXJpb3VzIGdsVEYyIGNvbXBvbmVudHMuIFNldHMgdXAgdGhlIG1ldGFkYXRhXG4gICAqIGFuZCBwcmVwYXJlcyB0aGUgZG9jdW1lbnQgZm9yIGNvbnRlbnQgcG9wdWxhdGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGZpbGVuYW1lIC0gVGFyZ2V0IG91dHB1dCBmaWxlbmFtZSBmb3IgZ2VuZXJhdGluZyBVUklzXG4gICAqIEByZXR1cm5zIE9iamVjdCBjb250YWluaW5nIHRoZSBpbml0aWFsaXplZCBKU09OIHN0cnVjdHVyZSBhbmQgcHJvY2Vzc2VkIGZpbGVuYW1lXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZUpzb25CYXNlKGZpbGVuYW1lOiBzdHJpbmcpIHtcbiAgICBjb25zdCBmaWxlTmFtZSA9IGZpbGVuYW1lID8gZmlsZW5hbWUgOiBgUmhvZG9uaXRlXyR7RGF0ZS5ub3coKX1gO1xuICAgIGNvbnN0IGpzb246IEdsdGYyRXggPSB7XG4gICAgICBhc3NldDoge1xuICAgICAgICB2ZXJzaW9uOiAnMi4wJyxcbiAgICAgICAgZ2VuZXJhdG9yOiBgUmhvZG9uaXRlICgke1ZFUlNJT04udmVyc2lvbn0pYCxcbiAgICAgIH0sXG4gICAgICBidWZmZXJzOiBbeyB1cmk6IGAke2ZpbGVOYW1lfS5iaW5gLCBieXRlTGVuZ3RoOiAwIH1dLFxuICAgICAgYnVmZmVyVmlld3M6IFtdLFxuICAgICAgYWNjZXNzb3JzOiBbXSxcbiAgICAgIGFuaW1hdGlvbnM6IFtdLFxuICAgICAgbWVzaGVzOiBbXSxcbiAgICAgIHNraW5zOiBbXSxcbiAgICAgIG1hdGVyaWFsczogW10sXG4gICAgICB0ZXh0dXJlczogW10sXG4gICAgICBpbWFnZXM6IFtdLFxuICAgICAgZXh0ZW5zaW9uc1VzZWQ6IFtdLFxuICAgICAgZXh0ZW5zaW9uczoge30sXG4gICAgICBleHRyYXM6IHtcbiAgICAgICAgcm5Ta2luczogW10sXG4gICAgICAgIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheTogW10sXG4gICAgICAgIC8vIGJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheVswXSBmb3IgYnVmZmVyIDBcbiAgICAgICAgLy8gYnVmZmVyVmlld0J5dGVMZW5ndGhBY2N1bXVsYXRlZEFycmF5WzFdIGZvciBidWZmZXIgMVxuICAgICAgICAvLyAuLi5cbiAgICAgIH0sXG4gICAgICBjYW1lcmFzOiBbXSxcbiAgICAgIHNhbXBsZXJzOiBbXSxcbiAgICB9O1xuXG4gICAgcmV0dXJuIHsganNvbiwgZmlsZU5hbWUgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGdsVEYyIEJ1ZmZlclZpZXdzIGFuZCBBY2Nlc3NvcnMgZm9yIGFsbCBnZW9tZXRyeSBhbmQgYW5pbWF0aW9uIGRhdGEuXG4gICAqXG4gICAqIFRoaXMgbWV0aG9kIHByb2Nlc3NlcyBtZXNoIGdlb21ldHJ5LCBhbmltYXRpb24gZGF0YSwgYW5kIHNrZWxldGFsIGluZm9ybWF0aW9uXG4gICAqIHRvIGNyZWF0ZSB0aGUgbmVjZXNzYXJ5IGJ1ZmZlciB2aWV3cyBhbmQgYWNjZXNzb3JzIHJlcXVpcmVkIGZvciBnbFRGMiBmb3JtYXQuXG4gICAqIEl0IGhhbmRsZXMgZGF0YSBkZWR1cGxpY2F0aW9uIGFuZCBwcm9wZXIgbWVtb3J5IGxheW91dC5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBwb3B1bGF0ZVxuICAgKiBAcGFyYW0gZW50aXRpZXMgLSBBcnJheSBvZiBlbnRpdGllcyB0byBwcm9jZXNzIGZvciBidWZmZXIgY3JlYXRpb25cbiAgICovXG4gIHN0YXRpYyBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzKGpzb246IEdsdGYyRXgsIGVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgY29uc3QgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlcnM6IEJ1ZmZlcltdID0gW107XG4gICAgY29uc3QgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzOiBCdWZmZXJWaWV3W10gPSBbXTtcbiAgICBjb25zdCBleGlzdGluZ1VuaXF1ZVJuQWNjZXNzb3JzOiBBY2Nlc3NvcltdID0gW107XG5cbiAgICBfX2NyZWF0ZUJ1ZmZlclZpZXdzQW5kQWNjZXNzb3JzT2ZNZXNoKFxuICAgICAganNvbixcbiAgICAgIGVudGl0aWVzIGFzIElNZXNoRW50aXR5W10sXG4gICAgICBleGlzdGluZ1VuaXF1ZVJuQnVmZmVycyxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJWaWV3cyxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5BY2Nlc3NvcnNcbiAgICApO1xuXG4gICAgX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mU2tpbihcbiAgICAgIGpzb24sXG4gICAgICBlbnRpdGllcyBhcyBJU2tlbGV0YWxFbnRpdHlbXSxcbiAgICAgIGV4aXN0aW5nVW5pcXVlUm5CdWZmZXJzLFxuICAgICAgZXhpc3RpbmdVbmlxdWVSbkJ1ZmZlclZpZXdzLFxuICAgICAgZXhpc3RpbmdVbmlxdWVSbkFjY2Vzc29yc1xuICAgICk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2NyZWF0ZUFuaW1hdGlvbkRhdGEoanNvbjogR2x0ZjJFeCwgZW50aXRpZXM6IElBbmltYXRpb25FbnRpdHlbXSkge1xuICAgIGNvbnN0IGFuaW1hdGlvbk9wdGlvbnM6IEFuaW1hdGlvbkV4cG9ydE9wdGlvbnMgPSB7XG4gICAgICByZXNvbHZlQW5pbWF0aW9uVGFyZ2V0OiAoeyBjaGFubmVsLCB0cmFja05hbWUgfSkgPT4gdGhpcy5fX3Jlc29sdmVBbmltYXRpb25UYXJnZXQoanNvbiwgY2hhbm5lbCwgdHJhY2tOYW1lKSxcbiAgICB9O1xuXG4gICAgX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29yc09mQW5pbWF0aW9uKGpzb24sIGVudGl0aWVzLCBhbmltYXRpb25PcHRpb25zKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGdsVEYyIG5vZGVzIHJlcHJlc2VudGluZyB0aGUgc2NlbmUgZ3JhcGggc3RydWN0dXJlLlxuICAgKlxuICAgKiBDb252ZXJ0cyBSaG9kb25pdGUgZW50aXRpZXMgaW50byBnbFRGMiBub2RlcywgcHJlc2VydmluZyBoaWVyYXJjaGljYWwgcmVsYXRpb25zaGlwcyxcbiAgICogdHJhbnNmb3JtYXRpb25zLCBhbmQgY29tcG9uZW50IGFzc29jaWF0aW9ucyAobWVzaGVzLCBjYW1lcmFzLCBza2lucykuIEhhbmRsZXNcbiAgICogc3BlY2lhbCBjYXNlcyBsaWtlIGJpbGxib2FyZCBub2RlcyBhbmQgYmxlbmQgc2hhcGUgd2VpZ2h0cy5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudCB0byBwb3B1bGF0ZSB3aXRoIG5vZGVzXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIEFsbCBlbnRpdGllcyB0byBjb252ZXJ0IHRvIG5vZGVzXG4gICAqIEBwYXJhbSB0b3BMZXZlbEVudGl0aWVzIC0gUm9vdC1sZXZlbCBlbnRpdGllcyBmb3IgdGhlIHNjZW5lXG4gICAqL1xuICBzdGF0aWMgX19jcmVhdGVOb2Rlcyhqc29uOiBHbHRmMkV4LCBlbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSwgdG9wTGV2ZWxFbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSkge1xuICAgIGpzb24ubm9kZXMgPSBbXTtcbiAgICBqc29uLnNjZW5lcyA9IFt7IG5vZGVzOiBbXSB9XTtcbiAgICBjb25zdCBzY2VuZSA9IGpzb24uc2NlbmVzIVswXTtcbiAgICBjb25zdCBzY2VuZU5vZGVJbmRpY2VzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gICAgY29uc3QgcGFyZW50Tm9kZUluZGljZXM6IEFycmF5PG51bWJlciB8IHVuZGVmaW5lZD4gPSBuZXcgQXJyYXkoZW50aXRpZXMubGVuZ3RoKTtcbiAgICBjb25zdCBza2lubmVkTWVzaE5vZGVJbmRpY2VzOiBudW1iZXJbXSA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgICAoZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleCA9IGk7XG4gICAgfVxuXG4gICAgbGV0IG1lc2hDb3VudCA9IDA7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgICAvLyBub2RlIGlkcyBvZiB0aGUgb3V0cHV0IGdsVEYyIGRhdGEgd2lsbCBiZSB0aGUgaW5kaWNlcyBvZiBlbnRpdGllcyAoc3BlY2lmaWVkIHRhcmdldCBlbnRpdGllcylcbiAgICAgIGpzb24ubm9kZXNbaV0gPSB7fTtcbiAgICAgIGNvbnN0IG5vZGUgPSBqc29uLm5vZGVzW2ldO1xuXG4gICAgICAvLyBub2RlLm5hbWVcbiAgICAgIG5vZGUubmFtZSA9IGVudGl0eS51bmlxdWVOYW1lO1xuXG4gICAgICAvLyBub2RlLmNoaWxkcmVuXG4gICAgICBjb25zdCBzY2VuZUdyYXBoQ29tcG9uZW50ID0gZW50aXR5LmdldFNjZW5lR3JhcGgoKSE7XG4gICAgICBjb25zdCBjaGlsZHJlbiA9IHNjZW5lR3JhcGhDb21wb25lbnQuY2hpbGRyZW47XG4gICAgICBpZiAoY2hpbGRyZW4ubGVuZ3RoID4gMCkge1xuICAgICAgICBub2RlLmNoaWxkcmVuID0gW107XG4gICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgY2hpbGRyZW4ubGVuZ3RoOyBqKyspIHtcbiAgICAgICAgICBjb25zdCBjaGlsZCA9IGNoaWxkcmVuW2pdO1xuICAgICAgICAgIGlmIChJcy5leGlzdCgoY2hpbGQuZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleCkpIHtcbiAgICAgICAgICAgIGNvbnN0IGNoaWxkTm9kZUlkeCA9IChjaGlsZC5lbnRpdHkgYXMgYW55KS5nbHRmTm9kZUluZGV4O1xuICAgICAgICAgICAgbm9kZS5jaGlsZHJlbi5wdXNoKGNoaWxkTm9kZUlkeCk7XG4gICAgICAgICAgICBwYXJlbnROb2RlSW5kaWNlc1tjaGlsZE5vZGVJZHhdID0gaTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgaWYgKG5vZGUuY2hpbGRyZW4ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgbm9kZS5jaGlsZHJlbiA9IHVuZGVmaW5lZDtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoc2NlbmVHcmFwaENvbXBvbmVudC5pc0JpbGxib2FyZCkge1xuICAgICAgICBub2RlLmV4dGVuc2lvbnMgPSB7XG4gICAgICAgICAgUkhPRE9OSVRFX2JpbGxib2FyZDoge1xuICAgICAgICAgICAgaXNCaWxsYm9hcmQ6IHRydWUsXG4gICAgICAgICAgfSxcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAoanNvbi5leHRlbnNpb25zVXNlZC5pbmRleE9mKCdSSE9ET05JVEVfYmlsbGJvYXJkJykgPT09IC0xKSB7XG4gICAgICAgICAganNvbi5leHRlbnNpb25zVXNlZC5wdXNoKCdSSE9ET05JVEVfYmlsbGJvYXJkJyk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgY29uc3QgbG9jYWxWaXNpYmxlID0gZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5VmlzaWJsZSk7XG4gICAgICBpZiAoZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5RW5hYmxlZCkgPT09IHRydWUgJiYgdHlwZW9mIGxvY2FsVmlzaWJsZSA9PT0gJ2Jvb2xlYW4nKSB7XG4gICAgICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5leHRlbnNpb25zKSkge1xuICAgICAgICAgIG5vZGUuZXh0ZW5zaW9ucyA9IHt9O1xuICAgICAgICB9XG4gICAgICAgIG5vZGUuZXh0ZW5zaW9ucy5LSFJfbm9kZV92aXNpYmlsaXR5ID0ge1xuICAgICAgICAgIHZpc2libGU6IGxvY2FsVmlzaWJsZSxcbiAgICAgICAgfTtcbiAgICAgICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9ub2RlX3Zpc2liaWxpdHknKTtcbiAgICAgIH1cblxuICAgICAgLy8gbWF0cml4XG4gICAgICBjb25zdCB0cmFuc2Zvcm0gPSBlbnRpdHkuZ2V0VHJhbnNmb3JtKCkhO1xuICAgICAgLy8gZ2xURiByZXF1aXJlcyB1bml0IHF1YXRlcm5pb25zLCBzbyBub3JtYWxpemUgYW5kIGNsYW1wIHRvIGtlZXAgdmFsdWVzIHdpdGhpbiB0aGUgc3BlYyByYW5nZVxuICAgICAgY29uc3Qgbm9ybWFsaXplZFF1YXRlcm5pb24gPSBRdWF0ZXJuaW9uLm5vcm1hbGl6ZSh0cmFuc2Zvcm0ubG9jYWxSb3RhdGlvbklubmVyKTtcbiAgICAgIGNvbnN0IG5vcm1hbGl6ZWRSb3RhdGlvbkFycmF5ID0gW1xuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi54LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi55LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi56LFxuICAgICAgICBub3JtYWxpemVkUXVhdGVybmlvbi53LFxuICAgICAgXTtcbiAgICAgIG5vZGUucm90YXRpb24gPSBub3JtYWxpemVkUm90YXRpb25BcnJheS5tYXAoY29tcG9uZW50ID0+IE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCBjb21wb25lbnQpKSk7XG4gICAgICBub2RlLnNjYWxlID0gW3RyYW5zZm9ybS5sb2NhbFNjYWxlSW5uZXIueCwgdHJhbnNmb3JtLmxvY2FsU2NhbGVJbm5lci55LCB0cmFuc2Zvcm0ubG9jYWxTY2FsZUlubmVyLnpdO1xuICAgICAgbm9kZS50cmFuc2xhdGlvbiA9IFtcbiAgICAgICAgdHJhbnNmb3JtLmxvY2FsUG9zaXRpb25Jbm5lci54LFxuICAgICAgICB0cmFuc2Zvcm0ubG9jYWxQb3NpdGlvbklubmVyLnksXG4gICAgICAgIHRyYW5zZm9ybS5sb2NhbFBvc2l0aW9uSW5uZXIueixcbiAgICAgIF07XG5cbiAgICAgIC8vIG1lc2hcbiAgICAgIGNvbnN0IG1lc2hDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRNZXNoKCk7XG4gICAgICBpZiAoSXMuZXhpc3QobWVzaENvbXBvbmVudCkgJiYgSXMuZXhpc3QobWVzaENvbXBvbmVudC5tZXNoKSkge1xuICAgICAgICBub2RlLm1lc2ggPSBtZXNoQ291bnQrKztcbiAgICAgIH1cblxuICAgICAgLy8gQmxlbmRTaGFwZVxuICAgICAgY29uc3QgYmxlbmRTaGFwZUNvbXBvbmVudCA9IGVudGl0eS50cnlUb0dldEJsZW5kU2hhcGUoKTtcbiAgICAgIGlmIChJcy5leGlzdChibGVuZFNoYXBlQ29tcG9uZW50KSkge1xuICAgICAgICBjb25zdCB3ZWlnaHRzID0gYmxlbmRTaGFwZUNvbXBvbmVudC53ZWlnaHRzO1xuICAgICAgICBpZiAod2VpZ2h0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgICAgbm9kZS53ZWlnaHRzID0gd2VpZ2h0cztcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBza2luXG4gICAgICBjb25zdCBza2luQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0U2tlbGV0YWwoKTtcbiAgICAgIGlmIChJcy5leGlzdChza2luQ29tcG9uZW50KSkge1xuICAgICAgICBjb25zdCBlbnRpdHlJZHggPSBqc29uLmV4dHJhcy5yblNraW5zLmluZGV4T2Yoc2tpbkNvbXBvbmVudC5lbnRpdHkgYXMgYW55KTtcbiAgICAgICAgaWYgKGVudGl0eUlkeCA+PSAwKSB7XG4gICAgICAgICAgbm9kZS5za2luID0gZW50aXR5SWR4O1xuICAgICAgICAgIGlmIChJcy5leGlzdChub2RlLm1lc2gpKSB7XG4gICAgICAgICAgICBza2lubmVkTWVzaE5vZGVJbmRpY2VzLnB1c2goaSk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIGNhbWVyYVxuICAgICAgY29uc3QgY2FtZXJhQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0Q2FtZXJhKCk7XG4gICAgICBpZiAoSXMuZXhpc3QoY2FtZXJhQ29tcG9uZW50KSkge1xuICAgICAgICBsZXQgZ2xURjJDYW1lcmE6IEdsdGYyQ2FtZXJhO1xuICAgICAgICBpZiAoY2FtZXJhQ29tcG9uZW50LnR5cGUgPT09IENhbWVyYVR5cGUuUGVyc3BlY3RpdmUpIHtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbEFzcGVjdCA9IGNhbWVyYUNvbXBvbmVudC5nZXRUYWdWYWx1ZSgnT3JpZ2luYWxBc3BlY3QnKTtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbEZvdlkgPSBjYW1lcmFDb21wb25lbnQuZ2V0VGFnVmFsdWUoJ09yaWdpbmFsRm92WScpO1xuICAgICAgICAgIGdsVEYyQ2FtZXJhID0ge1xuICAgICAgICAgICAgbmFtZTogY2FtZXJhQ29tcG9uZW50LmVudGl0eS51bmlxdWVOYW1lLFxuICAgICAgICAgICAgdHlwZTogJ3BlcnNwZWN0aXZlJyxcbiAgICAgICAgICAgIHBlcnNwZWN0aXZlOiB7XG4gICAgICAgICAgICAgIGFzcGVjdFJhdGlvOiBJcy5leGlzdChvcmlnaW5hbEFzcGVjdCkgPyBvcmlnaW5hbEFzcGVjdCA6IGNhbWVyYUNvbXBvbmVudC5hc3BlY3QsXG4gICAgICAgICAgICAgIHlmb3Y6IElzLmV4aXN0KG9yaWdpbmFsRm92WSlcbiAgICAgICAgICAgICAgICA/IE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKG9yaWdpbmFsRm92WSlcbiAgICAgICAgICAgICAgICA6IE1hdGhVdGlsLmRlZ3JlZVRvUmFkaWFuKGNhbWVyYUNvbXBvbmVudC5mb3Z5KSxcbiAgICAgICAgICAgICAgem5lYXI6IGNhbWVyYUNvbXBvbmVudC56TmVhcixcbiAgICAgICAgICAgICAgemZhcjogY2FtZXJhQ29tcG9uZW50LnpGYXIsXG4gICAgICAgICAgICB9LFxuICAgICAgICAgIH0gYXMgR2x0ZjJDYW1lcmE7XG4gICAgICAgIH0gZWxzZSBpZiAoY2FtZXJhQ29tcG9uZW50LnR5cGUgPT09IENhbWVyYVR5cGUuT3J0aG9ncmFwaGljKSB7XG4gICAgICAgICAgY29uc3Qgb3JpZ2luYWxYTWFnID0gY2FtZXJhQ29tcG9uZW50LmdldFRhZ1ZhbHVlKCdPcmlnaW5hbFhNYWcnKTtcbiAgICAgICAgICBjb25zdCBvcmlnaW5hbFlNYWcgPSBjYW1lcmFDb21wb25lbnQuZ2V0VGFnVmFsdWUoJ09yaWdpbmFsWU1hZycpO1xuICAgICAgICAgIGdsVEYyQ2FtZXJhID0ge1xuICAgICAgICAgICAgbmFtZTogY2FtZXJhQ29tcG9uZW50LmVudGl0eS51bmlxdWVOYW1lLFxuICAgICAgICAgICAgdHlwZTogJ29ydGhvZ3JhcGhpYycsXG4gICAgICAgICAgICBvcnRob2dyYXBoaWM6IHtcbiAgICAgICAgICAgICAgeG1hZzogSXMuZXhpc3Qob3JpZ2luYWxYTWFnKSA/IG9yaWdpbmFsWE1hZyA6IGNhbWVyYUNvbXBvbmVudC54TWFnLFxuICAgICAgICAgICAgICB5bWFnOiBJcy5leGlzdChvcmlnaW5hbFlNYWcpID8gb3JpZ2luYWxZTWFnIDogY2FtZXJhQ29tcG9uZW50LnlNYWcsXG4gICAgICAgICAgICAgIHpuZWFyOiBjYW1lcmFDb21wb25lbnQuek5lYXIsXG4gICAgICAgICAgICAgIHpmYXI6IGNhbWVyYUNvbXBvbmVudC56RmFyLFxuICAgICAgICAgICAgfSxcbiAgICAgICAgICB9IGFzIEdsdGYyQ2FtZXJhO1xuICAgICAgICB9XG4gICAgICAgIGpzb24uY2FtZXJhcy5wdXNoKGdsVEYyQ2FtZXJhISk7XG4gICAgICAgIG5vZGUuY2FtZXJhID0ganNvbi5jYW1lcmFzLmxlbmd0aCAtIDE7XG4gICAgICAgIHRoaXMuX19jYW1lcmFDb21wb25lbnRUb0NhbWVyYUluZGV4LnNldChjYW1lcmFDb21wb25lbnQsIG5vZGUuY2FtZXJhKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuX19leHBvcnRMaWdodChqc29uLCBlbnRpdHksIG5vZGUgYXMgR2x0ZjJOb2RlKTtcbiAgICAgIHRoaXMuX19leHBvcnRSYXltYXJjaGluZyhqc29uLCBlbnRpdHksIG5vZGUgYXMgR2x0ZjJOb2RlKTtcbiAgICB9XG5cbiAgICAvLyBBY2NvcmRpbmcgdG8gZ2xURiBzcGVjaWZpY2F0aW9uLCBub2RlcyB3aXRoIGJvdGggc2tpbiBhbmQgbWVzaCBzaG91bGQgYmUgcGxhY2VkIGRpcmVjdGx5IHVuZGVyIHRoZSByb290LlxuICAgIC8vIFJlbW92ZSB0aGVtIGZyb20gdGhlaXIgcGFyZW50J3MgY2hpbGRyZW4sIHByZXNlcnZlIHRoZWlyIHdvcmxkLXNwYWNlIFRSUywgYW5kIHJlbG9jYXRlIHRoZW0gdG8gdGhlIHJvb3Qgbm9kZSBzZXQuXG4gICAgZm9yIChjb25zdCBub2RlSW5kZXggb2Ygc2tpbm5lZE1lc2hOb2RlSW5kaWNlcykge1xuICAgICAgY29uc3Qgbm9kZSA9IGpzb24ubm9kZXNbbm9kZUluZGV4XTtcbiAgICAgIGNvbnN0IHBhcmVudElkeCA9IHBhcmVudE5vZGVJbmRpY2VzW25vZGVJbmRleF07XG4gICAgICBpZiAoSXMuZXhpc3QocGFyZW50SWR4KSkge1xuICAgICAgICBjb25zdCBwYXJlbnROb2RlID0ganNvbi5ub2Rlc1twYXJlbnRJZHhdO1xuICAgICAgICBpZiAoSXMuZXhpc3QocGFyZW50Tm9kZS5jaGlsZHJlbikpIHtcbiAgICAgICAgICBwYXJlbnROb2RlLmNoaWxkcmVuID0gcGFyZW50Tm9kZS5jaGlsZHJlbi5maWx0ZXIoY2hpbGRJZHggPT4gY2hpbGRJZHggIT09IG5vZGVJbmRleCk7XG4gICAgICAgICAgaWYgKHBhcmVudE5vZGUuY2hpbGRyZW4ubGVuZ3RoID09PSAwKSB7XG4gICAgICAgICAgICBwYXJlbnROb2RlLmNoaWxkcmVuID0gdW5kZWZpbmVkO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgICBwYXJlbnROb2RlSW5kaWNlc1tub2RlSW5kZXhdID0gdW5kZWZpbmVkO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBza2lubmVkRW50aXR5ID0gZW50aXRpZXNbbm9kZUluZGV4XTtcbiAgICAgIGNvbnN0IHdvcmxkTWF0cml4ID0gc2tpbm5lZEVudGl0eS5nZXRTY2VuZUdyYXBoKCkhLm1hdHJpeElubmVyO1xuICAgICAgY29uc3Qgd29ybGRUcmFuc2xhdGlvbiA9IHdvcmxkTWF0cml4LmdldFRyYW5zbGF0ZSgpO1xuICAgICAgY29uc3Qgd29ybGRTY2FsZSA9IHdvcmxkTWF0cml4LmdldFNjYWxlKCk7XG4gICAgICBjb25zdCB3b3JsZFF1YXRlcm5pb24gPSBRdWF0ZXJuaW9uLm5vcm1hbGl6ZShRdWF0ZXJuaW9uLmZyb21NYXRyaXgod29ybGRNYXRyaXgpKTtcblxuICAgICAgbm9kZS50cmFuc2xhdGlvbiA9IFt3b3JsZFRyYW5zbGF0aW9uLngsIHdvcmxkVHJhbnNsYXRpb24ueSwgd29ybGRUcmFuc2xhdGlvbi56XTtcbiAgICAgIG5vZGUucm90YXRpb24gPSBbXG4gICAgICAgIE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCB3b3JsZFF1YXRlcm5pb24ueCkpLFxuICAgICAgICBNYXRoLm1pbigxLCBNYXRoLm1heCgtMSwgd29ybGRRdWF0ZXJuaW9uLnkpKSxcbiAgICAgICAgTWF0aC5taW4oMSwgTWF0aC5tYXgoLTEsIHdvcmxkUXVhdGVybmlvbi56KSksXG4gICAgICAgIE1hdGgubWluKDEsIE1hdGgubWF4KC0xLCB3b3JsZFF1YXRlcm5pb24udykpLFxuICAgICAgXTtcbiAgICAgIG5vZGUuc2NhbGUgPSBbd29ybGRTY2FsZS54LCB3b3JsZFNjYWxlLnksIHdvcmxkU2NhbGUuel07XG5cbiAgICAgIGlmICghc2NlbmVOb2RlSW5kaWNlcy5oYXMobm9kZUluZGV4KSkge1xuICAgICAgICBzY2VuZS5ub2RlcyEucHVzaChub2RlSW5kZXgpO1xuICAgICAgICBzY2VuZU5vZGVJbmRpY2VzLmFkZChub2RlSW5kZXgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIElmIHRoZSBlbnRpdHkgaGFzIG5vIHBhcmVudCwgaXQgbXVzdCBiZSBhIHRvcCBsZXZlbCBlbnRpdHkgaW4gdGhlIHNjZW5lIGdyYXBoLlxuICAgIHRvcExldmVsRW50aXRpZXMuZm9yRWFjaChlbnRpdHkgPT4ge1xuICAgICAgY29uc3QgaWR4ID0gZW50aXRpZXMuaW5kZXhPZihlbnRpdHkpO1xuICAgICAgaWYgKGlkeCA+PSAwICYmICFzY2VuZU5vZGVJbmRpY2VzLmhhcyhpZHgpKSB7XG4gICAgICAgIHNjZW5lLm5vZGVzIS5wdXNoKGlkeCk7XG4gICAgICAgIHNjZW5lTm9kZUluZGljZXMuYWRkKGlkeCk7XG4gICAgICB9XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2V4cG9ydExpZ2h0KGpzb246IEdsdGYyRXgsIGVudGl0eTogSVNjZW5lR3JhcGhFbnRpdHksIG5vZGU6IEdsdGYyTm9kZSkge1xuICAgIGNvbnN0IGxpZ2h0Q29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TGlnaHQ/LigpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QobGlnaHRDb21wb25lbnQpIHx8IGxpZ2h0Q29tcG9uZW50LmVuYWJsZSAhPT0gdHJ1ZSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuQW1iaWVudCkge1xuICAgICAgdGhpcy5fX2V4cG9ydEFtYmllbnRMaWdodChsaWdodENvbXBvbmVudCwgbm9kZSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgbGV0IGxpZ2h0VHlwZTogS0hSX2xpZ2h0c19wdW5jdHVhbF9MaWdodFsndHlwZSddIHwgdW5kZWZpbmVkO1xuICAgIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuUG9pbnQpIHtcbiAgICAgIGxpZ2h0VHlwZSA9ICdwb2ludCc7XG4gICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuRGlyZWN0aW9uYWwpIHtcbiAgICAgIGxpZ2h0VHlwZSA9ICdkaXJlY3Rpb25hbCc7XG4gICAgfSBlbHNlIGlmIChsaWdodENvbXBvbmVudC50eXBlID09PSBMaWdodFR5cGUuU3BvdCkge1xuICAgICAgbGlnaHRUeXBlID0gJ3Nwb3QnO1xuICAgIH1cblxuICAgIGlmIChJcy5ub3QuZXhpc3QobGlnaHRUeXBlKSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGNvbG9yID0gbGlnaHRDb21wb25lbnQuY29sb3I7XG4gICAgY29uc3QgY29sb3JBcnJheTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdID0gW1xuICAgICAgTnVtYmVyLmlzRmluaXRlKGNvbG9yLngpID8gY29sb3IueCA6IDEsXG4gICAgICBOdW1iZXIuaXNGaW5pdGUoY29sb3IueSkgPyBjb2xvci55IDogMSxcbiAgICAgIE51bWJlci5pc0Zpbml0ZShjb2xvci56KSA/IGNvbG9yLnogOiAxLFxuICAgIF07XG5cbiAgICBjb25zdCBnbHRmTGlnaHQ6IEtIUl9saWdodHNfcHVuY3R1YWxfTGlnaHQgPSB7XG4gICAgICB0eXBlOiBsaWdodFR5cGUsXG4gICAgICBjb2xvcjogY29sb3JBcnJheSxcbiAgICB9O1xuXG4gICAgaWYgKElzLmV4aXN0KGVudGl0eS51bmlxdWVOYW1lKSAmJiBlbnRpdHkudW5pcXVlTmFtZS5sZW5ndGggPiAwKSB7XG4gICAgICBnbHRmTGlnaHQubmFtZSA9IGVudGl0eS51bmlxdWVOYW1lO1xuICAgIH1cblxuICAgIGNvbnN0IGludGVuc2l0eSA9IGxpZ2h0Q29tcG9uZW50LmludGVuc2l0eTtcbiAgICBpZiAoTnVtYmVyLmlzRmluaXRlKGludGVuc2l0eSkpIHtcbiAgICAgIGdsdGZMaWdodC5pbnRlbnNpdHkgPSBpbnRlbnNpdHk7XG4gICAgfVxuXG4gICAgaWYgKGxpZ2h0VHlwZSAhPT0gJ2RpcmVjdGlvbmFsJykge1xuICAgICAgY29uc3QgcmFuZ2UgPSBsaWdodENvbXBvbmVudC5yYW5nZTtcbiAgICAgIGlmIChOdW1iZXIuaXNGaW5pdGUocmFuZ2UpICYmIHJhbmdlID4gMCkge1xuICAgICAgICBnbHRmTGlnaHQucmFuZ2UgPSByYW5nZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAobGlnaHRUeXBlID09PSAnc3BvdCcpIHtcbiAgICAgIGNvbnN0IG91dGVyID0gTnVtYmVyLmlzRmluaXRlKGxpZ2h0Q29tcG9uZW50Lm91dGVyQ29uZUFuZ2xlKSA/IGxpZ2h0Q29tcG9uZW50Lm91dGVyQ29uZUFuZ2xlIDogTWF0aC5QSSAvIDQ7XG4gICAgICBjb25zdCBpbm5lciA9IE51bWJlci5pc0Zpbml0ZShsaWdodENvbXBvbmVudC5pbm5lckNvbmVBbmdsZSkgPyBsaWdodENvbXBvbmVudC5pbm5lckNvbmVBbmdsZSA6IDA7XG4gICAgICBjb25zdCBjbGFtcGVkT3V0ZXIgPSBNYXRoLm1heCgwLCBNYXRoLm1pbihvdXRlciwgTWF0aC5QSSAvIDIpKTtcbiAgICAgIGNvbnN0IGNsYW1wZWRJbm5lciA9IE1hdGgubWF4KDAsIE1hdGgubWluKGlubmVyLCBjbGFtcGVkT3V0ZXIpKTtcbiAgICAgIGdsdGZMaWdodC5zcG90ID0ge1xuICAgICAgICBpbm5lckNvbmVBbmdsZTogY2xhbXBlZElubmVyLFxuICAgICAgICBvdXRlckNvbmVBbmdsZTogY2xhbXBlZE91dGVyLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICAvLyBSaG9kb25pdGUtc3BlY2lmaWMgbGlnaHQgc3RhdGUgdGhhdCBnbFRGIGRvZXMgbm90IHJlcHJlc2VudC4gVGhlIGVkaXRvciB1c2VzIHRoaXMgdG9cbiAgICAvLyByZXN0b3JlIHNoYWRvdyBjYXN0aW5nIGFuZCB0aGUgc2hhZG93IGNhbWVyYSBvdmVycmlkZXMgYWZ0ZXIgbG9hZGluZyBhIHNhdmVkIHNjZW5lLlxuICAgIGNvbnN0IHJob2Rvbml0ZUV4dHJhczogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gPSB7XG4gICAgICBjYXN0U2hhZG93OiBsaWdodENvbXBvbmVudC5jYXN0U2hhZG93LFxuICAgICAgcG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lOiBsaWdodENvbXBvbmVudC5wb2ludExpZ2h0U2hhZG93RmFyUGxhbmUsXG4gICAgfTtcbiAgICBpZiAoIWxpZ2h0Q29tcG9uZW50LmlzU2hhZG93Wk5lYXJGb3JTcG90TGlnaHRBdXRvKSB7XG4gICAgICByaG9kb25pdGVFeHRyYXMuc2hhZG93Wk5lYXJGb3JTcG90TGlnaHQgPSBsaWdodENvbXBvbmVudC5zaGFkb3daTmVhckZvclNwb3RMaWdodDtcbiAgICB9XG4gICAgZ2x0ZkxpZ2h0LmV4dHJhcyA9IHtcbiAgICAgIC4uLihnbHRmTGlnaHQuZXh0cmFzID8/IHt9KSxcbiAgICAgIHJob2Rvbml0ZTogcmhvZG9uaXRlRXh0cmFzLFxuICAgIH07XG5cbiAgICBjb25zdCBsaWdodHNFeHRlbnNpb24gPSB0aGlzLl9fZW5zdXJlTGlnaHRzRXh0ZW5zaW9uKGpzb24pO1xuICAgIGNvbnN0IGxpZ2h0SW5kZXggPSBsaWdodHNFeHRlbnNpb24ubGlnaHRzLmxlbmd0aDtcbiAgICBsaWdodHNFeHRlbnNpb24ubGlnaHRzLnB1c2goZ2x0ZkxpZ2h0KTtcblxuICAgIHRoaXMuX19saWdodENvbXBvbmVudFRvTGlnaHRJbmRleC5zZXQobGlnaHRDb21wb25lbnQsIGxpZ2h0SW5kZXgpO1xuXG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9saWdodHNfcHVuY3R1YWwnKTtcblxuICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5leHRlbnNpb25zKSkge1xuICAgICAgbm9kZS5leHRlbnNpb25zID0ge307XG4gICAgfVxuICAgIG5vZGUuZXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsID0ge1xuICAgICAgbGlnaHQ6IGxpZ2h0SW5kZXgsXG4gICAgfTtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIGFuIGFtYmllbnQgbGlnaHQuIEtIUl9saWdodHNfcHVuY3R1YWwgaGFzIG5vIGFtYmllbnQgbGlnaHQgdHlwZSwgc28gdGhlIGxpZ2h0IGlzIHN0b3JlZCBpbiB0aGVcbiAgICogUmhvZG9uaXRlIGV4dHJhcyBvZiB0aGUgbm9kZSAoYG5vZGUuZXh0cmFzLnJob2Rvbml0ZS5hbWJpZW50TGlnaHRgKSwgd2hpY2ggTW9kZWxDb252ZXJ0ZXIgcmVzdG9yZXMuIE90aGVyXG4gICAqIHZpZXdlcnMgc2VlIHRoZSBub2RlIGFzIGFuIGVtcHR5IG5vZGUuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2V4cG9ydEFtYmllbnRMaWdodChsaWdodENvbXBvbmVudDogTGlnaHRDb21wb25lbnQsIG5vZGU6IEdsdGYyTm9kZSkge1xuICAgIGNvbnN0IGNvbG9yID0gbGlnaHRDb21wb25lbnQuY29sb3I7XG4gICAgY29uc3QgYW1iaWVudExpZ2h0OiBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMgPSB7XG4gICAgICBjb2xvcjogW1xuICAgICAgICBOdW1iZXIuaXNGaW5pdGUoY29sb3IueCkgPyBjb2xvci54IDogMSxcbiAgICAgICAgTnVtYmVyLmlzRmluaXRlKGNvbG9yLnkpID8gY29sb3IueSA6IDEsXG4gICAgICAgIE51bWJlci5pc0Zpbml0ZShjb2xvci56KSA/IGNvbG9yLnogOiAxLFxuICAgICAgXSxcbiAgICAgIGludGVuc2l0eTogTnVtYmVyLmlzRmluaXRlKGxpZ2h0Q29tcG9uZW50LmludGVuc2l0eSkgPyBsaWdodENvbXBvbmVudC5pbnRlbnNpdHkgOiAxLFxuICAgIH07XG4gICAgY29uc3QgZXh0cmFzID0gKG5vZGUuZXh0cmFzID8/IHt9KSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICBjb25zdCByaG9kb25pdGVFeHRyYXMgPSAoZXh0cmFzLnJob2Rvbml0ZSA/PyB7fSkgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gICAgbm9kZS5leHRyYXMgPSB7XG4gICAgICAuLi5leHRyYXMsXG4gICAgICByaG9kb25pdGU6IHtcbiAgICAgICAgLi4ucmhvZG9uaXRlRXh0cmFzLFxuICAgICAgICBhbWJpZW50TGlnaHQsXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2Vuc3VyZUxpZ2h0c0V4dGVuc2lvbihqc29uOiBHbHRmMkV4KTogS0hSX2xpZ2h0c19wdW5jdHVhbCB7XG4gICAgaWYgKElzLm5vdC5leGlzdChqc29uLmV4dGVuc2lvbnMpKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgY29uc3Qgcm9vdEV4dGVuc2lvbnMgPSBqc29uLmV4dGVuc2lvbnMgYXMge1xuICAgICAgS0hSX2xpZ2h0c19wdW5jdHVhbD86IEtIUl9saWdodHNfcHVuY3R1YWw7XG4gICAgICBba2V5OiBzdHJpbmddOiB1bmtub3duO1xuICAgIH07XG4gICAgaWYgKElzLm5vdC5leGlzdChyb290RXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsKSkge1xuICAgICAgcm9vdEV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbCA9IHtcbiAgICAgICAgbGlnaHRzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuICAgIHJldHVybiByb290RXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsITtcbiAgfVxuXG4gIC8qKlxuICAgKiBFeHBvcnRzIHRoZSBncmFwaCBvZiBhIFJheW1hcmNoaW5nQ29tcG9uZW50IGFzIGEgUmhvZG9uaXRlIG5vZGUgZXh0ZW5zaW9uLlxuICAgKiBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgc2hhcmVkIGJ5IGV2ZXJ5IGNvbXBvbmVudCBhbmQgaXMgcmVidWlsdCBieSB0aGVcbiAgICogZWRpdG9yIGZyb20gdGhlIGdyYXBocywgc28gb25seSB0aGUgcGVyLWNvbXBvbmVudCBncmFwaCBpcyBzdG9yZWQgaGVyZS5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgb3V0cHV0IGdsVEYgSlNPTlxuICAgKiBAcGFyYW0gZW50aXR5IC0gVGhlIGVudGl0eSB0byBleHBvcnRcbiAgICogQHBhcmFtIG5vZGUgLSBUaGUgZ2xURiBub2RlIG9mIHRoZSBlbnRpdHlcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZXhwb3J0UmF5bWFyY2hpbmcoanNvbjogR2x0ZjJFeCwgZW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eSwgbm9kZTogR2x0ZjJOb2RlKSB7XG4gICAgY29uc3QgcmF5bWFyY2hpbmdDb21wb25lbnQgPSBlbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZz8uKCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChyYXltYXJjaGluZ0NvbXBvbmVudCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKElzLm5vdC5leGlzdChub2RlLmV4dGVuc2lvbnMpKSB7XG4gICAgICBub2RlLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgbm9kZS5leHRlbnNpb25zLlJIT0RPTklURV9yYXltYXJjaGluZyA9IHtcbiAgICAgIGdyYXBoOiByYXltYXJjaGluZ0NvbXBvbmVudC5ycm5Kc29uID8/IG51bGwsXG4gICAgICBzZGZTaGFwZVR5cGU6IHJheW1hcmNoaW5nQ29tcG9uZW50LnNkZlNoYXBlVHlwZS5pbmRleCxcbiAgICAgIGlzUGlja2FibGU6IHJheW1hcmNoaW5nQ29tcG9uZW50LmlzUGlja2FibGUsXG4gICAgICBjYXN0U2hhZG93OiByYXltYXJjaGluZ0NvbXBvbmVudC5jYXN0U2hhZG93LFxuICAgIH07XG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ1JIT0RPTklURV9yYXltYXJjaGluZycpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb246IEdsdGYyRXgsIGV4dGVuc2lvbk5hbWU6IHN0cmluZykge1xuICAgIGlmIChqc29uLmV4dGVuc2lvbnNVc2VkLmluZGV4T2YoZXh0ZW5zaW9uTmFtZSkgPT09IC0xKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnNVc2VkLnB1c2goZXh0ZW5zaW9uTmFtZSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZWdpc3Rlck1hdGVyaWFsSW5kZXgocm5NYXRlcmlhbDogTWF0ZXJpYWwgfCB1bmRlZmluZWQsIG1hdGVyaWFsSW5kZXg6IG51bWJlcikge1xuICAgIGlmIChJcy5ub3QuZXhpc3Qocm5NYXRlcmlhbCkpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgbGV0IGluZGljZXMgPSB0aGlzLl9fbWF0ZXJpYWxUb0dsdGZNYXRlcmlhbEluZGljZXMuZ2V0KHJuTWF0ZXJpYWwpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoaW5kaWNlcykpIHtcbiAgICAgIGluZGljZXMgPSBbXTtcbiAgICAgIHRoaXMuX19tYXRlcmlhbFRvR2x0Zk1hdGVyaWFsSW5kaWNlcy5zZXQocm5NYXRlcmlhbCwgaW5kaWNlcyk7XG4gICAgfVxuICAgIGluZGljZXMucHVzaChtYXRlcmlhbEluZGV4KTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fc2hvdWxkRW1pdFBvaW50ZXJUYXJnZXQodHJhY2tOYW1lOiBzdHJpbmcsIHBvaW50ZXI6IHN0cmluZyk6IGJvb2xlYW4ge1xuICAgIGxldCBleHBvcnRlZFBvaW50ZXJzID0gdGhpcy5fX2V4cG9ydGVkUG9pbnRlclRhcmdldHNCeVRyYWNrLmdldCh0cmFja05hbWUpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoZXhwb3J0ZWRQb2ludGVycykpIHtcbiAgICAgIGV4cG9ydGVkUG9pbnRlcnMgPSBuZXcgU2V0KCk7XG4gICAgICB0aGlzLl9fZXhwb3J0ZWRQb2ludGVyVGFyZ2V0c0J5VHJhY2suc2V0KHRyYWNrTmFtZSwgZXhwb3J0ZWRQb2ludGVycyk7XG4gICAgfVxuICAgIGlmIChleHBvcnRlZFBvaW50ZXJzLmhhcyhwb2ludGVyKSkge1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cbiAgICBleHBvcnRlZFBvaW50ZXJzLmFkZChwb2ludGVyKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fcmVzb2x2ZUFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgdHJhY2tOYW1lOiBzdHJpbmdcbiAgKTogQW5pbWF0aW9uQ2hhbm5lbFRhcmdldE92ZXJyaWRlIHwgbnVsbCB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgcGF0aE5hbWUgPSBjaGFubmVsLnRhcmdldC5wYXRoTmFtZSBhcyBBbmltYXRpb25QYXRoTmFtZTtcbiAgICBpZiAodHlwZW9mIHBhdGhOYW1lICE9PSAnc3RyaW5nJykge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG5cbiAgICBpZiAoaXNSdW50aW1lT25seUFuaW1hdGlvblBhdGgocGF0aE5hbWUpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUuc3RhcnRzV2l0aCgnbWF0ZXJpYWwvJykpIHtcbiAgICAgIGNvbnN0IHNlbWFudGljID0gcGF0aE5hbWUuc3Vic3RyaW5nKCdtYXRlcmlhbC8nLmxlbmd0aCk7XG4gICAgICByZXR1cm4gdGhpcy5fX3Jlc29sdmVNYXRlcmlhbEFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCBzZW1hbnRpYywgdHJhY2tOYW1lKTtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUuc3RhcnRzV2l0aCgnbGlnaHRfJykpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUxpZ2h0QW5pbWF0aW9uVGFyZ2V0KGpzb24sIGNoYW5uZWwsIHBhdGhOYW1lLCB0cmFja05hbWUpO1xuICAgIH1cblxuICAgIGlmIChwYXRoTmFtZS5zdGFydHNXaXRoKCdjYW1lcmFfJykpIHtcbiAgICAgIHJldHVybiB0aGlzLl9fcmVzb2x2ZUNhbWVyYUFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCBwYXRoTmFtZSwgdHJhY2tOYW1lKTtcbiAgICB9XG5cbiAgICBpZiAocGF0aE5hbWUgPT09ICd2aXNpYmlsaXR5Jykge1xuICAgICAgcmV0dXJuIHRoaXMuX19yZXNvbHZlVmlzaWJpbGl0eUFuaW1hdGlvblRhcmdldChqc29uLCBjaGFubmVsLCB0cmFja05hbWUpO1xuICAgIH1cblxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jlc29sdmVWaXNpYmlsaXR5QW5pbWF0aW9uVGFyZ2V0KFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgY2hhbm5lbDogQW5pbWF0aW9uQ2hhbm5lbCxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBub2RlSW5kZXggPSAoY2hhbm5lbC50YXJnZXQuZW50aXR5IGFzIGFueSkuZ2x0Zk5vZGVJbmRleDtcbiAgICBpZiAoSXMubm90LmV4aXN0KG5vZGVJbmRleCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IG5vZGUgPSBqc29uLm5vZGVzPy5bbm9kZUluZGV4XTtcbiAgICBpZiAoSXMubm90LmV4aXN0KG5vZGUpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG4gICAgY29uc3QgbG9jYWxWaXNpYmxlID0gY2hhbm5lbC50YXJnZXQuZW50aXR5LmdldFRhZ1ZhbHVlKFRhZ0tock5vZGVWaXNpYmlsaXR5VmlzaWJsZSk7XG4gICAgaWYgKElzLm5vdC5leGlzdChub2RlLmV4dGVuc2lvbnMpKSB7XG4gICAgICBub2RlLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG4gICAgbm9kZS5leHRlbnNpb25zLktIUl9ub2RlX3Zpc2liaWxpdHkgPSB7XG4gICAgICB2aXNpYmxlOiB0eXBlb2YgbG9jYWxWaXNpYmxlID09PSAnYm9vbGVhbicgPyBsb2NhbFZpc2libGUgOiBjaGFubmVsLnRhcmdldC5lbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSxcbiAgICB9O1xuXG4gICAgY29uc3QgcG9pbnRlciA9IGAvbm9kZXMvJHtub2RlSW5kZXh9L2V4dGVuc2lvbnMvS0hSX25vZGVfdmlzaWJpbGl0eS92aXNpYmxlYDtcbiAgICBpZiAoIXRoaXMuX19zaG91bGRFbWl0UG9pbnRlclRhcmdldCh0cmFja05hbWUsIHBvaW50ZXIpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnS0hSX2FuaW1hdGlvbl9wb2ludGVyJyk7XG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9ub2RlX3Zpc2liaWxpdHknKTtcblxuICAgIHJldHVybiB7XG4gICAgICBwYXRoOiAncG9pbnRlcicsXG4gICAgICBleHRlbnNpb25zOiB7XG4gICAgICAgIEtIUl9hbmltYXRpb25fcG9pbnRlcjoge1xuICAgICAgICAgIHBvaW50ZXIsXG4gICAgICAgIH0sXG4gICAgICB9LFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jlc29sdmVNYXRlcmlhbEFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgc2VtYW50aWM6IHN0cmluZyxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBtYXRlcmlhbHMgPSB0aGlzLl9fZmluZE1hdGVyaWFsc0ZvckFuaW1hdGVkVmFsdWUoc2VtYW50aWMsIGNoYW5uZWwuYW5pbWF0ZWRWYWx1ZSk7XG4gICAgaWYgKG1hdGVyaWFscy5sZW5ndGggPT09IDApIHtcbiAgICAgIHRoaXMuX19sb2dVbnN1cHBvcnRlZE1hdGVyaWFsU2VtYW50aWMoc2VtYW50aWMsIHRydWUpO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3QgdGFyZ2V0czogQW5pbWF0aW9uQ2hhbm5lbFRhcmdldFJlc29sdXRpb25bXSA9IFtdO1xuICAgIGNvbnN0IGVtaXR0ZWQgPSBuZXcgU2V0PG51bWJlcj4oKTtcbiAgICBmb3IgKGNvbnN0IFtybk1hdGVyaWFsLCBnbHRmSW5kaWNlc10gb2YgbWF0ZXJpYWxzKSB7XG4gICAgICBjb25zdCBiaW5kaW5nID0gZ2V0R2x0Zk1hdGVyaWFsQmluZGluZ3NPZihybk1hdGVyaWFsKS5ieVBhcmFtKHNlbWFudGljKTtcbiAgICAgIGlmIChiaW5kaW5nID09IG51bGwgfHwgIWJpbmRpbmcuYW5pbWF0YWJsZSkge1xuICAgICAgICB0aGlzLl9fbG9nVW5zdXBwb3J0ZWRNYXRlcmlhbFNlbWFudGljKHNlbWFudGljLCBmYWxzZSk7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9hbmltYXRpb25fcG9pbnRlcicpO1xuICAgICAgZm9yIChjb25zdCBtYXRlcmlhbEluZGV4IG9mIGdsdGZJbmRpY2VzKSB7XG4gICAgICAgIGlmIChlbWl0dGVkLmhhcyhtYXRlcmlhbEluZGV4KSkge1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGVtaXR0ZWQuYWRkKG1hdGVyaWFsSW5kZXgpO1xuICAgICAgICBjb25zdCBwb2ludGVyID0gYC9tYXRlcmlhbHMvJHttYXRlcmlhbEluZGV4fSR7YmluZGluZy5wb2ludGVyfWA7XG4gICAgICAgIGlmICghdGhpcy5fX2Vuc3VyZU1hdGVyaWFsQW5pbWF0aW9uVGFyZ2V0KGpzb24sIG1hdGVyaWFsSW5kZXgsIHJuTWF0ZXJpYWwsIGJpbmRpbmcpKSB7XG4gICAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgICAgIGBLSFJfYW5pbWF0aW9uX3BvaW50ZXI6IHRoZSBhbmltYXRpb24gb2YgJyR7c2VtYW50aWN9JyBpcyBub3QgZXhwb3J0ZWQsIGJlY2F1c2UgdGhlIGV4cG9ydGVkIG1hdGVyaWFsIGhhcyBubyAnJHtiaW5kaW5nLnBhcmVudFBvaW50ZXJ9JyB0byBob2xkIGl0LmBcbiAgICAgICAgICApO1xuICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICB9XG4gICAgICAgIGlmICghdGhpcy5fX3Nob3VsZEVtaXRQb2ludGVyVGFyZ2V0KHRyYWNrTmFtZSwgcG9pbnRlcikpIHtcbiAgICAgICAgICBjb250aW51ZTtcbiAgICAgICAgfVxuICAgICAgICB0YXJnZXRzLnB1c2goe1xuICAgICAgICAgIHBhdGg6ICdwb2ludGVyJyxcbiAgICAgICAgICBleHRlbnNpb25zOiB7XG4gICAgICAgICAgICBLSFJfYW5pbWF0aW9uX3BvaW50ZXI6IHtcbiAgICAgICAgICAgICAgcG9pbnRlcixcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgfSxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHRhcmdldHMubGVuZ3RoID4gMCA/IHRhcmdldHMgOiBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIE1ha2VzIHN1cmUgdGhhdCB0aGUgZXhwb3J0ZWQgbWF0ZXJpYWwgY29udGFpbnMgdGhlIHByb3BlcnR5IGFuIGFuaW1hdGlvbiBjaGFubmVsIHRhcmdldHMuIFRoZSBtYXRlcmlhbCBib2R5XG4gICAqIG9taXRzIGdsVEYgZGVmYXVsdHMgKGUuZy4gYW4gZXh0ZW5zaW9uIHdob3NlIGZhY3RvcnMgYXJlIGFsbCBkZWZhdWx0KSwgc28gdGhlIHByb3BlcnR5IG9yIHRoZSBvYmplY3RzIGhvbGRpbmcgaXRcbiAgICogbWF5IGJlIG1pc3Npbmc6IHRoZXkgYXJlIGNyZWF0ZWQsIHdpdGggdGhlIHByb3BlcnR5IHNldCB0byB0aGUgcGFyYW1ldGVyJ3MgY3VycmVudCB2YWx1ZSwgdG9nZXRoZXIgd2l0aCB0aGVcbiAgICogZXh0ZW5zaW9ucyBnbFRGIHJlcXVpcmVzIHdpdGggdGhlbS4gQSBtaXNzaW5nIHRleHR1cmVJbmZvIGNhbm5vdCBiZSBjcmVhdGVkIChpdCBuZWVkcyBhIHRleHR1cmUpLCBzbyB0aGUgdGFyZ2V0IGlzXG4gICAqIHRoZW4gdW51c2FibGUuXG4gICAqIEByZXR1cm5zIFdoZXRoZXIgdGhlIHRhcmdldCBleGlzdHMgaW4gdGhlIGV4cG9ydGVkIG1hdGVyaWFsXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2Vuc3VyZU1hdGVyaWFsQW5pbWF0aW9uVGFyZ2V0KFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgbWF0ZXJpYWxJbmRleDogbnVtYmVyLFxuICAgIHJuTWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIGJpbmRpbmc6IEdsdGZNYXRlcmlhbEJpbmRpbmdcbiAgKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZ2x0Zk1hdGVyaWFsID0ganNvbi5tYXRlcmlhbHNbbWF0ZXJpYWxJbmRleF0gYXMgdW5rbm93biBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IHVuZGVmaW5lZDtcbiAgICBpZiAoZ2x0Zk1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gICAgY29uc3QgYmluZGluZ3MgPSBnZXRHbHRmTWF0ZXJpYWxCaW5kaW5nc09mKHJuTWF0ZXJpYWwpO1xuICAgIGNvbnN0IGtleXMgPSBiaW5kaW5nLnBhcmVudFBvaW50ZXIgPT09ICcnID8gW10gOiBiaW5kaW5nLnBhcmVudFBvaW50ZXIuc2xpY2UoMSkuc3BsaXQoJy8nKTtcbiAgICBjb25zdCBkZWNvZGUgPSAodG9rZW46IHN0cmluZykgPT4gdG9rZW4ucmVwbGFjZSgvfjEvZywgJy8nKS5yZXBsYWNlKC9+MC9nLCAnficpO1xuXG4gICAgLy8gQ2hlY2sgZmlyc3QsIHNvIHRoYXQgYSByZWZ1c2VkIHRhcmdldCBsZWF2ZXMgdGhlIGV4cG9ydGVkIG1hdGVyaWFsIHVuY2hhbmdlZC5cbiAgICBsZXQgbm9kZTogdW5rbm93biA9IGdsdGZNYXRlcmlhbDtcbiAgICBsZXQgcGF0aCA9ICcnO1xuICAgIGZvciAoY29uc3QgdG9rZW4gb2Yga2V5cykge1xuICAgICAgcGF0aCA9IGAke3BhdGh9LyR7dG9rZW59YDtcbiAgICAgIGNvbnN0IGNoaWxkID0gbm9kZSAhPSBudWxsID8gKG5vZGUgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pW2RlY29kZSh0b2tlbildIDogdW5kZWZpbmVkO1xuICAgICAgaWYgKGNoaWxkID09IG51bGwpIHtcbiAgICAgICAgY29uc3Qgb3duZXIgPSBiaW5kaW5ncy5ieVBvaW50ZXIocGF0aCk7XG4gICAgICAgIGlmIChvd25lciAhPSBudWxsICYmIGlzVGV4dHVyZVBhcmFtS2luZChvd25lci5raW5kKSkge1xuICAgICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmICh0eXBlb2YgY2hpbGQgIT09ICdvYmplY3QnIHx8IEFycmF5LmlzQXJyYXkoY2hpbGQpKSB7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cbiAgICAgIG5vZGUgPSBjaGlsZDtcbiAgICB9XG5cbiAgICBsZXQgcGFyZW50ID0gZ2x0Zk1hdGVyaWFsO1xuICAgIGxldCBwYXJlbnRLZXkgPSAnJztcbiAgICBmb3IgKGNvbnN0IHRva2VuIG9mIGtleXMpIHtcbiAgICAgIGNvbnN0IGtleSA9IGRlY29kZSh0b2tlbik7XG4gICAgICBpZiAocGFyZW50W2tleV0gPT0gbnVsbCkge1xuICAgICAgICBwYXJlbnRba2V5XSA9IHt9O1xuICAgICAgICBpZiAocGFyZW50S2V5ID09PSAnZXh0ZW5zaW9ucycpIHtcbiAgICAgICAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCBrZXkpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBwYXJlbnQgPSBwYXJlbnRba2V5XSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICAgIHBhcmVudEtleSA9IGtleTtcbiAgICB9XG4gICAgaWYgKHBhcmVudFtiaW5kaW5nLnByb3BlcnR5XSA9PSBudWxsKSB7XG4gICAgICBjb25zdCBjdXJyZW50ID0gZ2V0UGFyYW1CeU5hbWUocm5NYXRlcmlhbCwgYmluZGluZy5wYXJhbSk7XG4gICAgICBjb25zdCBjb21wb25lbnRzID1cbiAgICAgICAgY3VycmVudCAhPSBudWxsICYmIHR5cGVvZiBjdXJyZW50ID09PSAnb2JqZWN0J1xuICAgICAgICAgID8gKChjdXJyZW50IGFzIHsgX3Y/OiBBcnJheUxpa2U8bnVtYmVyPiB9KS5fdiA/P1xuICAgICAgICAgICAgKEFycmF5QnVmZmVyLmlzVmlldyhjdXJyZW50KSA/IChjdXJyZW50IGFzIEZsb2F0MzJBcnJheSkgOiB1bmRlZmluZWQpKVxuICAgICAgICAgIDogdW5kZWZpbmVkO1xuICAgICAgY29uc3QgdmFsdWVzID0gdHlwZW9mIGN1cnJlbnQgPT09ICdudW1iZXInID8gW2N1cnJlbnRdIDogY29tcG9uZW50cyAhPSBudWxsID8gQXJyYXkuZnJvbShjb21wb25lbnRzKSA6IHVuZGVmaW5lZDtcbiAgICAgIGlmICh2YWx1ZXMgPT0gbnVsbCB8fCB2YWx1ZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIH1cbiAgICAgIHBhcmVudFtiaW5kaW5nLnByb3BlcnR5XSA9IHZhbHVlcy5sZW5ndGggPT09IDEgPyB2YWx1ZXNbMF0gOiB2YWx1ZXM7XG4gICAgfVxuICAgIC8vIEEgY3JlYXRlZCBleHRlbnNpb24gbWF5IG5lZWQgYW5vdGhlciBvbmUgKGRpc3BlcnNpb24gbmVlZHMgYSB2b2x1bWUpLlxuICAgIGFkZFJlcXVpcmVkR2x0ZkV4dGVuc2lvbnMoanNvbi5tYXRlcmlhbHNbbWF0ZXJpYWxJbmRleF0sIG5hbWUgPT4gdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgbmFtZSkpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19maW5kTWF0ZXJpYWxzRm9yQW5pbWF0ZWRWYWx1ZShzZW1hbnRpYzogc3RyaW5nLCBhbmltYXRlZFZhbHVlOiBJQW5pbWF0ZWRWYWx1ZSkge1xuICAgIGNvbnN0IG1hdGVyaWFsczogW01hdGVyaWFsLCBudW1iZXJbXV1bXSA9IFtdO1xuICAgIGZvciAoY29uc3QgW3JuTWF0ZXJpYWwsIGdsdGZJbmRpY2VzXSBvZiB0aGlzLl9fbWF0ZXJpYWxUb0dsdGZNYXRlcmlhbEluZGljZXMuZW50cmllcygpKSB7XG4gICAgICAvLyBUaGUgdmFsdWUgb2JqZWN0IGl0c2VsZjogdGhlIGFuaW1hdGVkIHZhbHVlIGJvdW5kIHRvIHRoZSBwYXJhbWV0ZXIuXG4gICAgICBjb25zdCBwYXJhbWV0ZXIgPSBybk1hdGVyaWFsLl9nZXRQYXJhbWV0ZXJWYWx1ZShzZW1hbnRpYyk7XG4gICAgICBpZiAocGFyYW1ldGVyID09PSBhbmltYXRlZFZhbHVlKSB7XG4gICAgICAgIG1hdGVyaWFscy5wdXNoKFtybk1hdGVyaWFsLCBnbHRmSW5kaWNlc10pO1xuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gbWF0ZXJpYWxzO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19yZXNvbHZlTGlnaHRBbmltYXRpb25UYXJnZXQoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBjaGFubmVsOiBBbmltYXRpb25DaGFubmVsLFxuICAgIHBhdGhOYW1lOiBzdHJpbmcsXG4gICAgdHJhY2tOYW1lOiBzdHJpbmdcbiAgKTogQW5pbWF0aW9uQ2hhbm5lbFRhcmdldE92ZXJyaWRlIHwgbnVsbCB7XG4gICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBjaGFubmVsLnRhcmdldC5lbnRpdHkudHJ5VG9HZXRMaWdodD8uKCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChsaWdodENvbXBvbmVudCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgICBjb25zdCBsaWdodEluZGV4ID0gdGhpcy5fX2xpZ2h0Q29tcG9uZW50VG9MaWdodEluZGV4LmdldChsaWdodENvbXBvbmVudCBhcyBMaWdodENvbXBvbmVudCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChsaWdodEluZGV4KSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3Qgc3VmZml4ID0gTElHSFRfUE9JTlRFUl9TVUZGSVhfTUFQW3BhdGhOYW1lXTtcbiAgICBpZiAoSXMubm90LmV4aXN0KHN1ZmZpeCkpIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cblxuICAgIGNvbnN0IHBvaW50ZXIgPSBgL2V4dGVuc2lvbnMvS0hSX2xpZ2h0c19wdW5jdHVhbC9saWdodHMvJHtsaWdodEluZGV4fSR7c3VmZml4fWA7XG4gICAgaWYgKCF0aGlzLl9fc2hvdWxkRW1pdFBvaW50ZXJUYXJnZXQodHJhY2tOYW1lLCBwb2ludGVyKSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgdGhpcy5fX2Vuc3VyZUV4dGVuc2lvblVzZWQoanNvbiwgJ0tIUl9hbmltYXRpb25fcG9pbnRlcicpO1xuXG4gICAgcmV0dXJuIHtcbiAgICAgIHBhdGg6ICdwb2ludGVyJyxcbiAgICAgIGV4dGVuc2lvbnM6IHtcbiAgICAgICAgS0hSX2FuaW1hdGlvbl9wb2ludGVyOiB7XG4gICAgICAgICAgcG9pbnRlcixcbiAgICAgICAgfSxcbiAgICAgIH0sXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fcmVzb2x2ZUNhbWVyYUFuaW1hdGlvblRhcmdldChcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIGNoYW5uZWw6IEFuaW1hdGlvbkNoYW5uZWwsXG4gICAgcGF0aE5hbWU6IHN0cmluZyxcbiAgICB0cmFja05hbWU6IHN0cmluZ1xuICApOiBBbmltYXRpb25DaGFubmVsVGFyZ2V0T3ZlcnJpZGUgfCBudWxsIHtcbiAgICBjb25zdCBjYW1lcmFDb21wb25lbnQgPSBjaGFubmVsLnRhcmdldC5lbnRpdHkudHJ5VG9HZXRDYW1lcmE/LigpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoY2FtZXJhQ29tcG9uZW50KSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICAgIGNvbnN0IGNhbWVyYUluZGV4ID0gdGhpcy5fX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXguZ2V0KGNhbWVyYUNvbXBvbmVudCBhcyBDYW1lcmFDb21wb25lbnQpO1xuICAgIGlmIChJcy5ub3QuZXhpc3QoY2FtZXJhSW5kZXgpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBjb25zdCBzdWZmaXggPSB0aGlzLl9fZ2V0Q2FtZXJhUG9pbnRlclN1ZmZpeChwYXRoTmFtZSwgY2FtZXJhQ29tcG9uZW50IGFzIENhbWVyYUNvbXBvbmVudCk7XG4gICAgaWYgKElzLm5vdC5leGlzdChzdWZmaXgpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICBjb25zdCBwb2ludGVyID0gYC9jYW1lcmFzLyR7Y2FtZXJhSW5kZXh9JHtzdWZmaXh9YDtcbiAgICBpZiAoIXRoaXMuX19zaG91bGRFbWl0UG9pbnRlclRhcmdldCh0cmFja05hbWUsIHBvaW50ZXIpKSB7XG4gICAgICByZXR1cm4gbnVsbDtcbiAgICB9XG5cbiAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnS0hSX2FuaW1hdGlvbl9wb2ludGVyJyk7XG5cbiAgICByZXR1cm4ge1xuICAgICAgcGF0aDogJ3BvaW50ZXInLFxuICAgICAgZXh0ZW5zaW9uczoge1xuICAgICAgICBLSFJfYW5pbWF0aW9uX3BvaW50ZXI6IHtcbiAgICAgICAgICBwb2ludGVyLFxuICAgICAgICB9LFxuICAgICAgfSxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19sb2dVbnN1cHBvcnRlZE1hdGVyaWFsU2VtYW50aWMoc2VtYW50aWM6IHN0cmluZywgbWlzc2luZ01hdGVyaWFsOiBib29sZWFuKSB7XG4gICAgaWYgKHRoaXMuX193YXJuZWRNYXRlcmlhbFNlbWFudGljcy5oYXMoc2VtYW50aWMpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuX193YXJuZWRNYXRlcmlhbFNlbWFudGljcy5hZGQoc2VtYW50aWMpO1xuICAgIGlmIChtaXNzaW5nTWF0ZXJpYWwpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oYEtIUl9hbmltYXRpb25fcG9pbnRlcjogTm8gbWF0ZXJpYWwgcGFyYW1ldGVyIGZvdW5kIGZvciBzZW1hbnRpYyBcIiR7c2VtYW50aWN9XCIuYCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oYEtIUl9hbmltYXRpb25fcG9pbnRlcjogVW5zdXBwb3J0ZWQgbWF0ZXJpYWwgc2VtYW50aWMgXCIke3NlbWFudGljfVwiLiBBbmltYXRpb24gc2tpcHBlZC5gKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldENhbWVyYVBvaW50ZXJTdWZmaXgocGF0aE5hbWU6IHN0cmluZywgY2FtZXJhQ29tcG9uZW50OiBDYW1lcmFDb21wb25lbnQpOiBzdHJpbmcgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHR5cGUgPSBjYW1lcmFDb21wb25lbnQudHlwZTtcbiAgICBzd2l0Y2ggKHBhdGhOYW1lKSB7XG4gICAgICBjYXNlICdjYW1lcmFfem5lYXInOlxuICAgICAgICByZXR1cm4gdHlwZSA9PT0gQ2FtZXJhVHlwZS5QZXJzcGVjdGl2ZSA/ICcvcGVyc3BlY3RpdmUvem5lYXInIDogJy9vcnRob2dyYXBoaWMvem5lYXInO1xuICAgICAgY2FzZSAnY2FtZXJhX3pmYXInOlxuICAgICAgICByZXR1cm4gdHlwZSA9PT0gQ2FtZXJhVHlwZS5QZXJzcGVjdGl2ZSA/ICcvcGVyc3BlY3RpdmUvemZhcicgOiAnL29ydGhvZ3JhcGhpYy96ZmFyJztcbiAgICAgIGNhc2UgJ2NhbWVyYV9mb3Z5JzpcbiAgICAgICAgcmV0dXJuIHR5cGUgPT09IENhbWVyYVR5cGUuUGVyc3BlY3RpdmUgPyAnL3BlcnNwZWN0aXZlL3lmb3YnIDogdW5kZWZpbmVkO1xuICAgICAgY2FzZSAnY2FtZXJhX3htYWcnOlxuICAgICAgICByZXR1cm4gdHlwZSA9PT0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWMgPyAnL29ydGhvZ3JhcGhpYy94bWFnJyA6IHVuZGVmaW5lZDtcbiAgICAgIGNhc2UgJ2NhbWVyYV95bWFnJzpcbiAgICAgICAgcmV0dXJuIHR5cGUgPT09IENhbWVyYVR5cGUuT3J0aG9ncmFwaGljID8gJy9vcnRob2dyYXBoaWMveW1hZycgOiB1bmRlZmluZWQ7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGdsVEYyIG1hdGVyaWFscyBhbmQgdGV4dHVyZXMgZnJvbSBSaG9kb25pdGUgbWF0ZXJpYWxzLlxuICAgKlxuICAgKiBQcm9jZXNzZXMgYWxsIG1hdGVyaWFscyB1c2VkIGJ5IG1lc2ggZW50aXRpZXMsIGNvbnZlcnRpbmcgUmhvZG9uaXRlIG1hdGVyaWFsXG4gICAqIHByb3BlcnRpZXMgdG8gZ2xURjIgUEJSIGZvcm1hdC4gSGFuZGxlcyB0ZXh0dXJlIGV4dHJhY3Rpb24sIG9wdGltaXphdGlvbixcbiAgICogYW5kIHByb3BlciBmb3JtYXQgY29udmVyc2lvbiBpbmNsdWRpbmcgc3VwcG9ydCBmb3IgdmFyaW91cyBtYXRlcmlhbCBleHRlbnNpb25zLlxuICAgKlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50IHRvIHBvcHVsYXRlIHdpdGggbWF0ZXJpYWxzXG4gICAqIEBwYXJhbSBlbnRpdGllcyAtIE1lc2ggZW50aXRpZXMgY29udGFpbmluZyBtYXRlcmlhbHMgdG8gY29udmVydFxuICAgKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnMgYWZmZWN0aW5nIG1hdGVyaWFsIHByb2Nlc3NpbmdcbiAgICogQHJldHVybnMgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gYWxsIG1hdGVyaWFscyBhbmQgdGV4dHVyZXMgYXJlIHByb2Nlc3NlZFxuICAgKi9cbiAgc3RhdGljIGFzeW5jIF9fY3JlYXRlTWF0ZXJpYWxzKGpzb246IEdsdGYyRXgsIGVudGl0aWVzOiBJTWVzaEVudGl0eVtdLCBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMpIHtcbiAgICBsZXQgY291bnRNZXNoID0gMDtcbiAgICBjb25zdCBwcm9taXNlczogUHJvbWlzZTxhbnk+W10gPSBbXTtcbiAgICBjb25zdCB2YXJpYW50TmFtZVRvSW5kZXggPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICAgIGpzb24uZXh0cmFzLmJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheS5wdXNoKDApO1xuICAgIGNvbnN0IGJ1ZmZlcklkeCA9IGpzb24uZXh0cmFzLmJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheS5sZW5ndGggLSAxO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBlbnRpdGllcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgZW50aXR5ID0gZW50aXRpZXNbaV07XG4gICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gZW50aXR5LnRyeVRvR2V0TWVzaCgpO1xuICAgICAgaWYgKG1lc2hDb21wb25lbnQ/Lm1lc2gpIHtcbiAgICAgICAgY29uc3QgZ2x0ZjJNZXNoID0ganNvbi5tZXNoZXMhW2NvdW50TWVzaCsrXTtcbiAgICAgICAgYXdhaXQgdGhpcy5fX3Byb2Nlc3NNZXNoUHJpbWl0aXZlcyhcbiAgICAgICAgICBqc29uLFxuICAgICAgICAgIG1lc2hDb21wb25lbnQubWVzaCxcbiAgICAgICAgICBnbHRmMk1lc2gsXG4gICAgICAgICAgcHJvbWlzZXMsXG4gICAgICAgICAgYnVmZmVySWR4LFxuICAgICAgICAgIG9wdGlvbixcbiAgICAgICAgICB2YXJpYW50TmFtZVRvSW5kZXhcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gUHJvbWlzZS5hbGwocHJvbWlzZXMpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19wcm9jZXNzTWVzaFByaW1pdGl2ZXMoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBtZXNoOiBNZXNoLFxuICAgIGdsdGYyTWVzaDogR2x0ZjJNZXNoLFxuICAgIHByb21pc2VzOiBQcm9taXNlPGFueT5bXSxcbiAgICBidWZmZXJJZHg6IG51bWJlcixcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMsXG4gICAgdmFyaWFudE5hbWVUb0luZGV4OiBNYXA8c3RyaW5nLCBudW1iZXI+XG4gICkge1xuICAgIGNvbnN0IHByaW1pdGl2ZUNvdW50ID0gbWVzaC5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBmb3IgKGxldCBqID0gMDsgaiA8IHByaW1pdGl2ZUNvdW50OyBqKyspIHtcbiAgICAgIGNvbnN0IHJuUHJpbWl0aXZlID0gbWVzaC5nZXRQcmltaXRpdmVBdChqKTtcbiAgICAgIGNvbnN0IHByaW1pdGl2ZSA9IGdsdGYyTWVzaC5wcmltaXRpdmVzW2pdO1xuICAgICAgY29uc3Qgcm5NYXRlcmlhbCA9IHJuUHJpbWl0aXZlLm1hdGVyaWFsITtcblxuICAgICAgY29uc3QgbWF0ZXJpYWwgPSBhd2FpdCB0aGlzLl9fY3JlYXRlTWF0ZXJpYWxGcm9tUmhvZG9uaXRlKGpzb24sIHJuTWF0ZXJpYWwsIHByb21pc2VzLCBidWZmZXJJZHgsIG9wdGlvbik7XG4gICAgICBjb25zdCBtYXRlcmlhbEluZGV4ID0ganNvbi5tYXRlcmlhbHMubGVuZ3RoO1xuICAgICAganNvbi5tYXRlcmlhbHMucHVzaChtYXRlcmlhbCk7XG4gICAgICBwcmltaXRpdmUubWF0ZXJpYWwgPSBtYXRlcmlhbEluZGV4O1xuICAgICAgdGhpcy5fX3JlZ2lzdGVyTWF0ZXJpYWxJbmRleChybk1hdGVyaWFsLCBtYXRlcmlhbEluZGV4KTtcbiAgICAgIF9fcHJ1bmVVbnVzZWRWZXJ0ZXhBdHRyaWJ1dGVzKHByaW1pdGl2ZSwgbWF0ZXJpYWwpO1xuXG4gICAgICBhd2FpdCB0aGlzLl9fZXhwb3J0TWF0ZXJpYWxWYXJpYW50cyhcbiAgICAgICAganNvbixcbiAgICAgICAgcm5QcmltaXRpdmUsXG4gICAgICAgIHByaW1pdGl2ZSxcbiAgICAgICAgcHJvbWlzZXMsXG4gICAgICAgIGJ1ZmZlcklkeCxcbiAgICAgICAgb3B0aW9uLFxuICAgICAgICB2YXJpYW50TmFtZVRvSW5kZXgsXG4gICAgICAgIG1hdGVyaWFsSW5kZXhcbiAgICAgICk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19leHBvcnRNYXRlcmlhbFZhcmlhbnRzKFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgcm5QcmltaXRpdmU6IFByaW1pdGl2ZSxcbiAgICBwcmltaXRpdmU6IEdsdGYyTWVzaFsncHJpbWl0aXZlcyddW251bWJlcl0sXG4gICAgcHJvbWlzZXM6IFByb21pc2U8YW55PltdLFxuICAgIGJ1ZmZlcklkeDogbnVtYmVyLFxuICAgIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50cyxcbiAgICB2YXJpYW50TmFtZVRvSW5kZXg6IE1hcDxzdHJpbmcsIG51bWJlcj4sXG4gICAgYmFzZU1hdGVyaWFsSW5kZXg6IG51bWJlclxuICApIHtcbiAgICBjb25zdCB2YXJpYW50TmFtZXMgPSByblByaW1pdGl2ZS5nZXRWYXJpYW50TmFtZXMoKTtcbiAgICBpZiAodmFyaWFudE5hbWVzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IG1hcHBpbmdzOiBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzX1ByaW1pdGl2ZUV4dGVuc2lvblsnbWFwcGluZ3MnXSA9IFtdO1xuXG4gICAgZm9yIChjb25zdCB2YXJpYW50TmFtZSBvZiB2YXJpYW50TmFtZXMpIHtcbiAgICAgIGlmIChJcy5ub3QuZXhpc3QodmFyaWFudE5hbWUpIHx8IHZhcmlhbnROYW1lLmxlbmd0aCA9PT0gMCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHZhcmlhbnRNYXRlcmlhbCA9IHJuUHJpbWl0aXZlLmdldFZhcmlhbnRNYXRlcmlhbCh2YXJpYW50TmFtZSk7XG4gICAgICBpZiAodmFyaWFudE1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG5cbiAgICAgIGxldCBtYXRlcmlhbEluZGV4ID0gYmFzZU1hdGVyaWFsSW5kZXg7XG4gICAgICBpZiAodmFyaWFudE1hdGVyaWFsICE9PSByblByaW1pdGl2ZS5tYXRlcmlhbCkge1xuICAgICAgICBjb25zdCBnbHRmVmFyaWFudE1hdGVyaWFsID0gYXdhaXQgdGhpcy5fX2NyZWF0ZU1hdGVyaWFsRnJvbVJob2Rvbml0ZShcbiAgICAgICAgICBqc29uLFxuICAgICAgICAgIHZhcmlhbnRNYXRlcmlhbCxcbiAgICAgICAgICBwcm9taXNlcyxcbiAgICAgICAgICBidWZmZXJJZHgsXG4gICAgICAgICAgb3B0aW9uXG4gICAgICAgICk7XG4gICAgICAgIG1hdGVyaWFsSW5kZXggPSBqc29uLm1hdGVyaWFscy5sZW5ndGg7XG4gICAgICAgIGpzb24ubWF0ZXJpYWxzLnB1c2goZ2x0ZlZhcmlhbnRNYXRlcmlhbCk7XG4gICAgICAgIHRoaXMuX19yZWdpc3Rlck1hdGVyaWFsSW5kZXgodmFyaWFudE1hdGVyaWFsLCBtYXRlcmlhbEluZGV4KTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgdmFyaWFudEluZGV4ID0gdGhpcy5fX2Vuc3VyZVZhcmlhbnRJbmRleChqc29uLCB2YXJpYW50TmFtZSwgdmFyaWFudE5hbWVUb0luZGV4KTtcbiAgICAgIG1hcHBpbmdzLnB1c2goe1xuICAgICAgICBtYXRlcmlhbDogbWF0ZXJpYWxJbmRleCxcbiAgICAgICAgdmFyaWFudHM6IFt2YXJpYW50SW5kZXhdLFxuICAgICAgfSk7XG4gICAgfVxuXG4gICAgaWYgKG1hcHBpbmdzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHByaW1pdGl2ZS5leHRlbnNpb25zID0gcHJpbWl0aXZlLmV4dGVuc2lvbnMgPz8ge307XG4gICAgY29uc3QgcHJpbWl0aXZlRXh0ZW5zaW9ucyA9IHByaW1pdGl2ZS5leHRlbnNpb25zIGFzIHtcbiAgICAgIEtIUl9tYXRlcmlhbHNfdmFyaWFudHM/OiBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzX1ByaW1pdGl2ZUV4dGVuc2lvbjtcbiAgICAgIFtrZXk6IHN0cmluZ106IHVua25vd247XG4gICAgfTtcblxuICAgIGlmIChJcy5leGlzdChwcmltaXRpdmVFeHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHMpKSB7XG4gICAgICBwcmltaXRpdmVFeHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHMhLm1hcHBpbmdzLnB1c2goLi4ubWFwcGluZ3MpO1xuICAgIH0gZWxzZSB7XG4gICAgICBwcmltaXRpdmVFeHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHMgPSB7XG4gICAgICAgIG1hcHBpbmdzLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnS0hSX21hdGVyaWFsc192YXJpYW50cycpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19lbnN1cmVWYXJpYW50SW5kZXgoanNvbjogR2x0ZjJFeCwgdmFyaWFudE5hbWU6IHN0cmluZywgdmFyaWFudE5hbWVUb0luZGV4OiBNYXA8c3RyaW5nLCBudW1iZXI+KSB7XG4gICAgbGV0IHZhcmlhbnRJbmRleCA9IHZhcmlhbnROYW1lVG9JbmRleC5nZXQodmFyaWFudE5hbWUpO1xuICAgIGlmICh2YXJpYW50SW5kZXggIT09IHVuZGVmaW5lZCkge1xuICAgICAgcmV0dXJuIHZhcmlhbnRJbmRleDtcbiAgICB9XG5cbiAgICBjb25zdCBtYXRlcmlhbFZhcmlhbnRzRXh0ZW5zaW9uID0gdGhpcy5fX2Vuc3VyZU1hdGVyaWFsVmFyaWFudHNFeHRlbnNpb24oanNvbik7XG4gICAgdmFyaWFudEluZGV4ID0gbWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbi52YXJpYW50cy5sZW5ndGg7XG4gICAgbWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbi52YXJpYW50cy5wdXNoKHtcbiAgICAgIG5hbWU6IHZhcmlhbnROYW1lLFxuICAgIH0pO1xuICAgIHZhcmlhbnROYW1lVG9JbmRleC5zZXQodmFyaWFudE5hbWUsIHZhcmlhbnRJbmRleCk7XG4gICAgcmV0dXJuIHZhcmlhbnRJbmRleDtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fZW5zdXJlTWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbihqc29uOiBHbHRmMkV4KTogS0hSX21hdGVyaWFsc192YXJpYW50cyB7XG4gICAgaWYgKElzLm5vdC5leGlzdChqc29uLmV4dGVuc2lvbnMpKSB7XG4gICAgICBqc29uLmV4dGVuc2lvbnMgPSB7fTtcbiAgICB9XG5cbiAgICBjb25zdCByb290RXh0ZW5zaW9ucyA9IGpzb24uZXh0ZW5zaW9ucyBhcyB7XG4gICAgICBLSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzPzogS0hSX21hdGVyaWFsc192YXJpYW50cztcbiAgICAgIFtrZXk6IHN0cmluZ106IHVua25vd247XG4gICAgfTtcblxuICAgIGlmIChJcy5ub3QuZXhpc3Qocm9vdEV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cykpIHtcbiAgICAgIHJvb3RFeHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHMgPSB7XG4gICAgICAgIHZhcmlhbnRzOiBbXSxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgcmV0dXJuIHJvb3RFeHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHM7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX2NyZWF0ZU1hdGVyaWFsRnJvbVJob2Rvbml0ZShcbiAgICBqc29uOiBHbHRmMkV4LFxuICAgIHJuTWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHByb21pc2VzOiBQcm9taXNlPGFueT5bXSxcbiAgICBidWZmZXJJZHg6IG51bWJlcixcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHNcbiAgKTogUHJvbWlzZTxHbHRmMk1hdGVyaWFsRXg+IHtcbiAgICBjb25zdCBtYXRlcmlhbDogR2x0ZjJNYXRlcmlhbEV4ID0ge1xuICAgICAgcGJyTWV0YWxsaWNSb3VnaG5lc3M6IHt9LFxuICAgIH07XG5cbiAgICBpZiAoSXMuZXhpc3Qocm5NYXRlcmlhbCkpIHtcbiAgICAgIC8vIENoZWNrIGlmIHRoaXMgaXMgYSBub2RlLWJhc2VkIGN1c3RvbSBzaGFkZXIgbWF0ZXJpYWxcbiAgICAgIGlmIChybk1hdGVyaWFsLmlzTm9kZUJhc2VkTWF0ZXJpYWwgJiYgcm5NYXRlcmlhbC5zaGFkZXJOb2RlSnNvbiAhPSBudWxsKSB7XG4gICAgICAgIGF3YWl0IHRoaXMuX19zZXR1cE5vZGVCYXNlZE1hdGVyaWFsRXh0ZW5zaW9uKG1hdGVyaWFsLCBybk1hdGVyaWFsLCBqc29uLCBwcm9taXNlcywgYnVmZmVySWR4LCBvcHRpb24pO1xuICAgICAgICAvLyBTa2lwIG5vcm1hbCBQQlIgbWF0ZXJpYWwgc2V0dXAgZm9yIG5vZGUtYmFzZWQgbWF0ZXJpYWxzXG4gICAgICB9IGVsc2Uge1xuICAgICAgICBhd2FpdCB0aGlzLl9fc2V0dXBNYXRlcmlhbChtYXRlcmlhbCwgcm5NYXRlcmlhbCwganNvbiwgcHJvbWlzZXMsIGJ1ZmZlcklkeCwgb3B0aW9uKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gbWF0ZXJpYWw7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCB0aGUgUkhPRE9OSVRFX21hdGVyaWFsc19ub2RlIGV4dGVuc2lvbiBmb3Igbm9kZS1iYXNlZCBtYXRlcmlhbHMuXG4gICAqXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBnbFRGIG1hdGVyaWFsIHRvIGFkZCB0aGUgZXh0ZW5zaW9uIHRvXG4gICAqIEBwYXJhbSBybk1hdGVyaWFsIC0gVGhlIFJob2Rvbml0ZSBtYXRlcmlhbCBjb250YWluaW5nIG5vZGUtYmFzZWQgc2hhZGVyIGRhdGFcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURiBKU09OIGRvY3VtZW50XG4gICAqIEBwYXJhbSBwcm9taXNlcyAtIEFycmF5IHRvIGNvbGxlY3QgYXN5bmMgb3BlcmF0aW9uc1xuICAgKiBAcGFyYW0gYnVmZmVySWR4IC0gVGhlIGJ1ZmZlciBpbmRleCBmb3IgdGV4dHVyZSBkYXRhXG4gICAqIEBwYXJhbSBvcHRpb24gLSBFeHBvcnQgb3B0aW9uc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19zZXR1cE5vZGVCYXNlZE1hdGVyaWFsRXh0ZW5zaW9uKFxuICAgIG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXgsXG4gICAgcm5NYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBwcm9taXNlczogUHJvbWlzZTxhbnk+W10sXG4gICAgYnVmZmVySWR4OiBudW1iZXIsXG4gICAgb3B0aW9uOiBHbHRmMkV4cG9ydGVyQXJndW1lbnRzXG4gICkge1xuICAgIGNvbnN0IEVYVEVOU0lPTl9OQU1FID0gJ1JIT0RPTklURV9tYXRlcmlhbHNfbm9kZSc7XG5cbiAgICAvLyBFbnN1cmUgZXh0ZW5zaW9ucyBvYmplY3QgZXhpc3RzIG9uIG1hdGVyaWFsXG4gICAgaWYgKCFtYXRlcmlhbC5leHRlbnNpb25zKSB7XG4gICAgICBtYXRlcmlhbC5leHRlbnNpb25zID0ge307XG4gICAgfVxuXG4gICAgLy8gVXNlIHNoYWRlck5vZGVGaWxlTmFtZSBpZiBzZXQsIG90aGVyd2lzZSBnZW5lcmF0ZSBhIGRlZmF1bHQgbmFtZVxuICAgIGNvbnN0IHJtbkZpbGVOYW1lID0gcm5NYXRlcmlhbC5zaGFkZXJOb2RlRmlsZU5hbWUgPz8gYCR7cm5NYXRlcmlhbC5tYXRlcmlhbFR5cGVOYW1lfV8ke3JuTWF0ZXJpYWwubWF0ZXJpYWxVSUR9LnJtbmA7XG5cbiAgICAvLyBDcmVhdGUgdGhlIGV4dGVuc2lvbiBkYXRhXG4gICAgY29uc3QgZXh0ZW5zaW9uRGF0YToge1xuICAgICAgdXJpOiBzdHJpbmc7XG4gICAgICB1bmlmb3Jtcz86IHsgW25hbWU6IHN0cmluZ106IG51bWJlciB8IG51bWJlcltdIHwgeyBpbmRleDogbnVtYmVyIH0gfTtcbiAgICB9ID0ge1xuICAgICAgdXJpOiBgLi8ke3JtbkZpbGVOYW1lfWAsXG4gICAgfTtcblxuICAgIC8vIEFkZCB1bmlmb3JtcyBpZiB0aGV5IGV4aXN0XG4gICAgaWYgKHJuTWF0ZXJpYWwuc2hhZGVyTm9kZVVuaWZvcm1zICE9IG51bGwpIHtcbiAgICAgIGV4dGVuc2lvbkRhdGEudW5pZm9ybXMgPSB7IC4uLnJuTWF0ZXJpYWwuc2hhZGVyTm9kZVVuaWZvcm1zIH07XG4gICAgfVxuXG4gICAgLy8gUHJvY2VzcyB0ZXh0dXJlIHBhcmFtZXRlcnMgZnJvbSB0aGUgbWF0ZXJpYWxcbiAgICBjb25zdCB0ZXh0dXJlVW5pZm9ybXMgPSBhd2FpdCB0aGlzLl9fcHJvY2Vzc05vZGVCYXNlZE1hdGVyaWFsVGV4dHVyZXMoXG4gICAgICBybk1hdGVyaWFsLFxuICAgICAganNvbixcbiAgICAgIHByb21pc2VzLFxuICAgICAgYnVmZmVySWR4LFxuICAgICAgb3B0aW9uXG4gICAgKTtcblxuICAgIC8vIE1lcmdlIHRleHR1cmUgdW5pZm9ybXMgaW50byB0aGUgZXh0ZW5zaW9uIGRhdGFcbiAgICBpZiAoT2JqZWN0LmtleXModGV4dHVyZVVuaWZvcm1zKS5sZW5ndGggPiAwKSB7XG4gICAgICBpZiAoIWV4dGVuc2lvbkRhdGEudW5pZm9ybXMpIHtcbiAgICAgICAgZXh0ZW5zaW9uRGF0YS51bmlmb3JtcyA9IHt9O1xuICAgICAgfVxuICAgICAgT2JqZWN0LmFzc2lnbihleHRlbnNpb25EYXRhLnVuaWZvcm1zLCB0ZXh0dXJlVW5pZm9ybXMpO1xuICAgIH1cblxuICAgIG1hdGVyaWFsLmV4dGVuc2lvbnNbRVhURU5TSU9OX05BTUVdID0gZXh0ZW5zaW9uRGF0YTtcblxuICAgIC8vIEVuc3VyZSB0aGUgZXh0ZW5zaW9uIGlzIGxpc3RlZCBpbiBleHRlbnNpb25zVXNlZFxuICAgIHRoaXMuX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb24sIEVYVEVOU0lPTl9OQU1FKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBQcm9jZXNzZXMgdGV4dHVyZSBwYXJhbWV0ZXJzIGZyb20gYSBub2RlLWJhc2VkIG1hdGVyaWFsIGFuZCBleHBvcnRzIHRoZW0gdG8gZ2xURiBmb3JtYXQuXG4gICAqXG4gICAqIEBwYXJhbSBybk1hdGVyaWFsIC0gVGhlIFJob2Rvbml0ZSBtYXRlcmlhbCBjb250YWluaW5nIHRleHR1cmUgcGFyYW1ldGVyc1xuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGIEpTT04gZG9jdW1lbnRcbiAgICogQHBhcmFtIHByb21pc2VzIC0gQXJyYXkgdG8gY29sbGVjdCBhc3luYyBvcGVyYXRpb25zXG4gICAqIEBwYXJhbSBidWZmZXJJZHggLSBUaGUgYnVmZmVyIGluZGV4IGZvciB0ZXh0dXJlIGRhdGFcbiAgICogQHBhcmFtIG9wdGlvbiAtIEV4cG9ydCBvcHRpb25zXG4gICAqIEByZXR1cm5zIE9iamVjdCBtYXBwaW5nIHRleHR1cmUgbmFtZXMgdG8gdGhlaXIgZ2xURiB0ZXh0dXJlIGluZGljZXNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGFzeW5jIF9fcHJvY2Vzc05vZGVCYXNlZE1hdGVyaWFsVGV4dHVyZXMoXG4gICAgcm5NYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBwcm9taXNlczogUHJvbWlzZTxhbnk+W10sXG4gICAgYnVmZmVySWR4OiBudW1iZXIsXG4gICAgb3B0aW9uOiBHbHRmMkV4cG9ydGVyQXJndW1lbnRzLFxuICAgIHNlbWFudGljRmlsdGVyOiAoc2VtYW50aWM6IHN0cmluZykgPT4gYm9vbGVhbiA9ICgpID0+IHRydWVcbiAgKTogUHJvbWlzZTx7IFtuYW1lOiBzdHJpbmddOiB7IGluZGV4OiBudW1iZXIgfSB9PiB7XG4gICAgY29uc3QgdGV4dHVyZVVuaWZvcm1zOiB7IFtuYW1lOiBzdHJpbmddOiB7IGluZGV4OiBudW1iZXIgfSB9ID0ge307XG4gICAgY29uc3QgZXhpc3RlZEltYWdlczogc3RyaW5nW10gPSBbXTtcblxuICAgIC8vIEhlbHBlciBmdW5jdGlvbiB0byBwcm9jZXNzIHNhbXBsZXJcbiAgICBjb25zdCBwcm9jZXNzU2FtcGxlciA9IChyblNhbXBsZXI/OiBTYW1wbGVyKSA9PiB7XG4gICAgICBjb25zdCBnbHRmMlRleHR1cmVTYW1wbGVyOiBHbHRmMlRleHR1cmVTYW1wbGVyID0ge1xuICAgICAgICBtYWdGaWx0ZXI6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLm1hZ0ZpbHRlci5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLmluZGV4LFxuICAgICAgICBtaW5GaWx0ZXI6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLm1pbkZpbHRlci5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLmluZGV4LFxuICAgICAgICB3cmFwUzogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIud3JhcFMuaW5kZXggOiBUZXh0dXJlUGFyYW1ldGVyLlRleHR1cmVXcmFwUy5pbmRleCxcbiAgICAgICAgd3JhcFQ6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLndyYXBULmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5UZXh0dXJlV3JhcFQuaW5kZXgsXG4gICAgICB9O1xuXG4gICAgICBsZXQgc2FtcGxlcklkeCA9IGpzb24uc2FtcGxlcnMuZmluZEluZGV4KHNhbXBsZXIgPT4ge1xuICAgICAgICByZXR1cm4gaXNTYW1lR2xURjJUZXh0dXJlU2FtcGxlcihnbHRmMlRleHR1cmVTYW1wbGVyLCBzYW1wbGVyKTtcbiAgICAgIH0pO1xuICAgICAgaWYgKHNhbXBsZXJJZHggPT09IC0xKSB7XG4gICAgICAgIGpzb24uc2FtcGxlcnMucHVzaChnbHRmMlRleHR1cmVTYW1wbGVyKTtcbiAgICAgICAgc2FtcGxlcklkeCA9IGpzb24uc2FtcGxlcnMubGVuZ3RoIC0gMTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBzYW1wbGVySWR4O1xuICAgIH07XG5cbiAgICAvLyBIZWxwZXIgZnVuY3Rpb24gdG8gcHJvY2VzcyBpbWFnZVxuICAgIGNvbnN0IHByb2Nlc3NJbWFnZSA9IChyblRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSkgPT4ge1xuICAgICAgbGV0IGltYWdlSW5kZXggPSBqc29uLmltYWdlcy5sZW5ndGg7XG4gICAgICBsZXQgbWF0Y2ggPSBmYWxzZTtcbiAgICAgIGZvciAobGV0IGsgPSAwOyBrIDwganNvbi5pbWFnZXMubGVuZ3RoOyBrKyspIHtcbiAgICAgICAgY29uc3QgaW1hZ2UgPSBqc29uLmltYWdlcyFba107XG4gICAgICAgIGNvbnN0IGV4aXN0aW5nVGV4dHVyZVVpZCA9IGltYWdlLmV4dHJhcz8ucm5UZXh0dXJlVUlEO1xuICAgICAgICBpZiAoSXMuZXhpc3QoZXhpc3RpbmdUZXh0dXJlVWlkKSAmJiBleGlzdGluZ1RleHR1cmVVaWQgPT09IHJuVGV4dHVyZS50ZXh0dXJlVUlEKSB7XG4gICAgICAgICAgaW1hZ2VJbmRleCA9IGs7XG4gICAgICAgICAgbWF0Y2ggPSB0cnVlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmICghbWF0Y2gpIHtcbiAgICAgICAgY29uc3QgZ2xURjJJbWFnZUV4OiBHbHRmMkltYWdlRXggPSB7XG4gICAgICAgICAgdXJpOiByblRleHR1cmUubmFtZSxcbiAgICAgICAgICAvLyBHTEIgZXhwb3J0cyBkcm9wIHRoZSB1cmksIHNvIGtlZXAgdGhlIHRleHR1cmUgbmFtZSBmb3IgdGhlIGltcG9ydGVyLlxuICAgICAgICAgIG5hbWU6IHJuVGV4dHVyZS5uYW1lIHx8IHVuZGVmaW5lZCxcbiAgICAgICAgICBleHRyYXM6IHtcbiAgICAgICAgICAgIHJuVGV4dHVyZVVJRDogcm5UZXh0dXJlLnRleHR1cmVVSUQsXG4gICAgICAgICAgfSxcbiAgICAgICAgfTtcblxuICAgICAgICBpZiAoZXhpc3RlZEltYWdlcy5pbmRleE9mKHJuVGV4dHVyZS5uYW1lKSAhPT0gLTEpIHtcbiAgICAgICAgICBnbFRGMkltYWdlRXgudXJpICs9IGBfJHtyblRleHR1cmUudGV4dHVyZVVJRH1gO1xuICAgICAgICB9XG5cbiAgICAgICAgZXhpc3RlZEltYWdlcy5wdXNoKGdsVEYySW1hZ2VFeC51cmkhKTtcblxuICAgICAgICBpZiAoSXMubm90LmV4aXN0KGdsVEYySW1hZ2VFeC51cmkhLm1hdGNoKC9cXC4ocG5nKS8pKSkge1xuICAgICAgICAgIGdsVEYySW1hZ2VFeC51cmkgKz0gJy5wbmcnO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGh0bWxDYW52YXNFbGVtZW50ID0gcm5UZXh0dXJlLmh0bWxDYW52YXNFbGVtZW50O1xuICAgICAgICBpZiAoaHRtbENhbnZhc0VsZW1lbnQpIHtcbiAgICAgICAgICBjb25zdCBwcm9taXNlID0gbmV3IFByb21pc2UoXG4gICAgICAgICAgICAocmVzb2x2ZTogKHY/OiBBcnJheUJ1ZmZlcikgPT4gdm9pZCwgcmVqZWN0ZWQ6IChyZWFzb24/OiBET01FeGNlcHRpb24pID0+IHZvaWQpID0+IHtcbiAgICAgICAgICAgICAgaHRtbENhbnZhc0VsZW1lbnQudG9CbG9iKGJsb2IgPT4ge1xuICAgICAgICAgICAgICAgIGlmIChJcy5leGlzdChibG9iKSkge1xuICAgICAgICAgICAgICAgICAgaGFuZGxlVGV4dHVyZUltYWdlKGpzb24sIGJ1ZmZlcklkeCwgYmxvYiwgb3B0aW9uLCBnbFRGMkltYWdlRXgsIHJlc29sdmUsIHJlamVjdGVkLCBHTFRGMl9FWFBPUlRfR0xURik7XG4gICAgICAgICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgICAgICAgIHRocm93IEVycm9yKCdjYW52YXMgdG8gYmxvYiBlcnJvciEnKTtcbiAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICk7XG4gICAgICAgICAgcHJvbWlzZXMucHVzaChwcm9taXNlKTtcbiAgICAgICAgfVxuICAgICAgICBqc29uLmltYWdlcy5wdXNoKGdsVEYySW1hZ2VFeCk7XG4gICAgICB9XG4gICAgICByZXR1cm4gaW1hZ2VJbmRleDtcbiAgICB9O1xuXG4gICAgLy8gSGVscGVyIGZ1bmN0aW9uIHRvIHByb2Nlc3MgdGV4dHVyZVxuICAgIGNvbnN0IHByb2Nlc3NUZXh0dXJlID0gKHJuVGV4dHVyZTogQWJzdHJhY3RUZXh0dXJlLCByblNhbXBsZXI/OiBTYW1wbGVyKTogbnVtYmVyIHwgdW5kZWZpbmVkID0+IHtcbiAgICAgIGlmICghcm5UZXh0dXJlKSB7XG4gICAgICAgIHJldHVybiB2b2lkIDA7XG4gICAgICB9XG4gICAgICBpZiAoIXJuVGV4dHVyZS5pc1RleHR1cmVSZWFkeSB8fCByblRleHR1cmUuaXNEdW1teVRleHR1cmUgfHwgcm5UZXh0dXJlLndpZHRoIDwgMSB8fCByblRleHR1cmUuaGVpZ2h0IDwgMSkge1xuICAgICAgICByZXR1cm4gdm9pZCAwO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBzYW1wbGVySWR4ID0gcHJvY2Vzc1NhbXBsZXIocm5TYW1wbGVyKTtcbiAgICAgIGNvbnN0IGltYWdlSW5kZXggPSBwcm9jZXNzSW1hZ2Uocm5UZXh0dXJlKTtcblxuICAgICAgY29uc3QgZ2x0ZjJUZXh0dXJlOiBHbHRmMlRleHR1cmUgPSB7XG4gICAgICAgIHNhbXBsZXI6IHNhbXBsZXJJZHgsXG4gICAgICAgIHNvdXJjZTogaW1hZ2VJbmRleCxcbiAgICAgIH07XG5cbiAgICAgIC8vIENoZWNrIGlmIHRoaXMgZXhhY3QgdGV4dHVyZSBhbHJlYWR5IGV4aXN0c1xuICAgICAgbGV0IHRleHR1cmVJZHggPSBqc29uLnRleHR1cmVzLmZpbmRJbmRleChcbiAgICAgICAgdCA9PiB0LnNhbXBsZXIgPT09IGdsdGYyVGV4dHVyZS5zYW1wbGVyICYmIHQuc291cmNlID09PSBnbHRmMlRleHR1cmUuc291cmNlXG4gICAgICApO1xuICAgICAgaWYgKHRleHR1cmVJZHggPT09IC0xKSB7XG4gICAgICAgIGpzb24udGV4dHVyZXMucHVzaChnbHRmMlRleHR1cmUpO1xuICAgICAgICB0ZXh0dXJlSWR4ID0ganNvbi50ZXh0dXJlcy5sZW5ndGggLSAxO1xuICAgICAgfVxuXG4gICAgICByZXR1cm4gdGV4dHVyZUlkeDtcbiAgICB9O1xuXG4gICAgLy8gSXRlcmF0ZSBvdmVyIGFsbCBmaWVsZCBpbmZvIHRvIGZpbmQgdGV4dHVyZSBwYXJhbWV0ZXJzXG4gICAgY29uc3QgZmllbGRzSW5mbyA9IHJuTWF0ZXJpYWwuZmllbGRzSW5mb0FycmF5O1xuICAgIGZvciAoY29uc3QgaW5mbyBvZiBmaWVsZHNJbmZvKSB7XG4gICAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBpbmZvLmNvbXBvc2l0aW9uVHlwZTtcblxuICAgICAgaWYgKCFzZW1hbnRpY0ZpbHRlcihpbmZvLnNlbWFudGljKSkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgLy8gQ2hlY2sgaWYgdGhpcyBmaWVsZCBpcyBhIHRleHR1cmUgdHlwZVxuICAgICAgaWYgKFxuICAgICAgICBjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IDcgfHwgLy8gVGV4dHVyZTJEXG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZS5pbmRleCA9PT0gOCB8fCAvLyBUZXh0dXJlQ3ViZVxuICAgICAgICBjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IDE2IHx8IC8vIFRleHR1cmUyRFNoYWRvd1xuICAgICAgICBjb21wb3NpdGlvblR5cGUuaW5kZXggPT09IDE3IHx8IC8vIFRleHR1cmUyRFJlY3RcbiAgICAgICAgY29tcG9zaXRpb25UeXBlLmluZGV4ID09PSAxOCAvLyBUZXh0dXJlMkRBcnJheVxuICAgICAgKSB7XG4gICAgICAgIGNvbnN0IHRleHR1cmVQYXJhbSA9IGdldFBhcmFtQnlOYW1lKHJuTWF0ZXJpYWwsIGluZm8uc2VtYW50aWMpIGFzXG4gICAgICAgICAgfCB7IHJlYWRvbmx5IHRleHR1cmU6IEFic3RyYWN0VGV4dHVyZSB8IHVuZGVmaW5lZDsgcmVhZG9ubHkgc2FtcGxlcjogU2FtcGxlciB8IHVuZGVmaW5lZCB9XG4gICAgICAgICAgfCB1bmRlZmluZWQ7XG4gICAgICAgIGlmICh0ZXh0dXJlUGFyYW0gIT0gbnVsbCkge1xuICAgICAgICAgIGNvbnN0IHsgdGV4dHVyZSwgc2FtcGxlciB9ID0gdGV4dHVyZVBhcmFtO1xuXG4gICAgICAgICAgaWYgKHRleHR1cmUgJiYgIXRleHR1cmUuaXNEdW1teVRleHR1cmUpIHtcbiAgICAgICAgICAgIGNvbnN0IHRleHR1cmVJZHggPSBwcm9jZXNzVGV4dHVyZSh0ZXh0dXJlLCBzYW1wbGVyKTtcbiAgICAgICAgICAgIGlmICh0ZXh0dXJlSWR4ICE9IG51bGwpIHtcbiAgICAgICAgICAgICAgdGV4dHVyZVVuaWZvcm1zW2luZm8uc2VtYW50aWNdID0geyBpbmRleDogdGV4dHVyZUlkeCB9O1xuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiB0ZXh0dXJlVW5pZm9ybXM7XG4gIH1cblxuICAvKipcbiAgICogRXhwb3J0cyB0aGUgdXNlci1hc3NpZ25lZCB0ZXh0dXJlcyBvZiB0aGUgc2hhcmVkIHJheW1hcmNoaW5nIG1hdGVyaWFsLlxuICAgKlxuICAgKiBUaGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgaXMgc2hhcmVkIGJ5IGV2ZXJ5IHJheW1hcmNoaW5nIGNvbXBvbmVudCwgc28gaXRzIHRleHR1cmUgcGFyYW1ldGVyc1xuICAgKiBsaXZlIGF0IHRoZSBnbFRGIHJvb3QgaW5zdGVhZCBvZiB0aGUgcGVyLW5vZGUgUkhPRE9OSVRFX3JheW1hcmNoaW5nIGV4dGVuc2lvbi4gVGhlIGltYWdlcyBhcmVcbiAgICogd3JpdHRlbiBpbnRvIHRoZSBzdGFuZGFyZCBnbFRGIGltYWdlcy90ZXh0dXJlcy9zYW1wbGVycyBhcnJheXMsIGFuZCB0aGUgZXh0ZW5zaW9uIG1hcHMgZWFjaFxuICAgKiBzaGFkZXIgc2VtYW50aWMgdG8gaXRzIHRleHR1cmUgaW5kZXguIE9ubHkgdGV4dHVyZXMgZGVjbGFyZWQgYnkgVGV4dHVyZTJEIG5vZGVzIGluIHRoZVxuICAgKiBtYXRlcmlhbCdzIGdyYXBoIGFyZSBleHBvcnRlZDsgZW5naW5lLW1hbmFnZWQgdGV4dHVyZXMgKElCTCwgc2hhZG93IG1hcHMsIHRoZSBzaGVlbiBMVVQgYW5kXG4gICAqIHRoZSB0cmFuc21pc3Npb24gYmFjayBidWZmZXIpIGFyZSBub3QuXG4gICAqXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIG91dHB1dCBnbFRGIEpTT05cbiAgICogQHBhcmFtIG9wdGlvbiAtIEV4cG9ydCBvcHRpb25zLCBpbmNsdWRpbmcgdGhlIHJheW1hcmNoaW5nIG1hdGVyaWFsIHRvIGV4cG9ydFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19leHBvcnRSYXltYXJjaGluZ01hdGVyaWFscyhqc29uOiBHbHRmMkV4LCBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHMpIHtcbiAgICBjb25zdCBjb21wb25lbnRNYXRlcmlhbHMgPSBvcHRpb24ucmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHM7XG4gICAgaWYgKGNvbXBvbmVudE1hdGVyaWFscyAhPSBudWxsICYmIGNvbXBvbmVudE1hdGVyaWFscy5sZW5ndGggPiAwKSB7XG4gICAgICBhd2FpdCB0aGlzLl9fZXhwb3J0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMoanNvbiwgY29tcG9uZW50TWF0ZXJpYWxzLCBvcHRpb24pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJheW1hcmNoaW5nTWF0ZXJpYWwgPSBvcHRpb24ucmF5bWFyY2hpbmdNYXRlcmlhbDtcbiAgICBpZiAocmF5bWFyY2hpbmdNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dHVyZXMgPSBhd2FpdCB0aGlzLl9fZXhwb3J0TWF0ZXJpYWxVc2VyVGV4dHVyZXMoanNvbiwgcmF5bWFyY2hpbmdNYXRlcmlhbCwgb3B0aW9uKTtcbiAgICBpZiAodGV4dHVyZXMgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGlmIChJcy5ub3QuZXhpc3QoanNvbi5leHRlbnNpb25zKSkge1xuICAgICAganNvbi5leHRlbnNpb25zID0ge307XG4gICAgfVxuICAgIChqc29uLmV4dGVuc2lvbnMgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pLlJIT0RPTklURV9yYXltYXJjaGluZ19tYXRlcmlhbHMgPSB7XG4gICAgICB0ZXh0dXJlcyxcbiAgICB9O1xuICAgIHRoaXMuX19lbnN1cmVFeHRlbnNpb25Vc2VkKGpzb24sICdSSE9ET05JVEVfcmF5bWFyY2hpbmdfbWF0ZXJpYWxzJyk7XG4gIH1cblxuICAvKipcbiAgICogRXhwb3J0cyBlYWNoIGNvbXBvbmVudCdzIHJheW1hcmNoaW5nIHRleHR1cmVzIGludG8gaXRzIGBSSE9ET05JVEVfcmF5bWFyY2hpbmdgIG5vZGVcbiAgICogZXh0ZW5zaW9uLlxuICAgKlxuICAgKiBUaGUgbm9kZSBpbmRleCBvZiBhbiBlbnRpdHkgaXMgYXNzaWduZWQgYnkge0BsaW5rIF9fY3JlYXRlTm9kZXN9LCBzbyB0aGlzIHJ1bnMgYWZ0ZXIgdGhlXG4gICAqIG5vZGVzIGFyZSB3cml0dGVuLiBUZXh0dXJlIGluZGljZXMgcmVmZXIgdG8gdGhlIHNoYXJlZCBnbFRGIGB0ZXh0dXJlc2AgYXJyYXksIGFuZCBpbWFnZXNcbiAgICogYXJlIGRlZHVwbGljYXRlZCBieSB0aGUgbm9ybWFsIHRleHR1cmUgcHJvY2Vzc2luZy5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgb3V0cHV0IGdsVEYgSlNPTlxuICAgKiBAcGFyYW0gY29tcG9uZW50TWF0ZXJpYWxzIC0gVGhlIHBlci1jb21wb25lbnQgbWF0ZXJpYWxzIHRvIGV4cG9ydFxuICAgKiBAcGFyYW0gb3B0aW9uIC0gRXhwb3J0IG9wdGlvbnNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGFzeW5jIF9fZXhwb3J0UmF5bWFyY2hpbmdDb21wb25lbnRNYXRlcmlhbHMoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBjb21wb25lbnRNYXRlcmlhbHM6IHsgZW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eTsgbWF0ZXJpYWw6IE1hdGVyaWFsIH1bXSxcbiAgICBvcHRpb246IEdsdGYyRXhwb3J0ZXJBcmd1bWVudHNcbiAgKSB7XG4gICAgZm9yIChjb25zdCB7IGVudGl0eSwgbWF0ZXJpYWwgfSBvZiBjb21wb25lbnRNYXRlcmlhbHMpIHtcbiAgICAgIGNvbnN0IG5vZGVJbmRleCA9IChlbnRpdHkgYXMgeyBnbHRmTm9kZUluZGV4PzogbnVtYmVyIH0pLmdsdGZOb2RlSW5kZXg7XG4gICAgICBpZiAobm9kZUluZGV4ID09IG51bGwpIHtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBjb25zdCBub2RlID0ganNvbi5ub2Rlcz8uW25vZGVJbmRleF07XG4gICAgICBpZiAobm9kZSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCB0ZXh0dXJlcyA9IGF3YWl0IHRoaXMuX19leHBvcnRNYXRlcmlhbFVzZXJUZXh0dXJlcyhqc29uLCBtYXRlcmlhbCwgb3B0aW9uKTtcbiAgICAgIGlmICh0ZXh0dXJlcyA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBpZiAoSXMubm90LmV4aXN0KG5vZGUuZXh0ZW5zaW9ucykpIHtcbiAgICAgICAgbm9kZS5leHRlbnNpb25zID0ge307XG4gICAgICB9XG4gICAgICBjb25zdCBleHRlbnNpb25zID0gbm9kZS5leHRlbnNpb25zIGFzIFJlY29yZDxzdHJpbmcsIGFueT47XG4gICAgICBsZXQgcmF5bWFyY2hpbmdFeHRlbnNpb24gPSBleHRlbnNpb25zLlJIT0RPTklURV9yYXltYXJjaGluZyBhcyBSZWNvcmQ8c3RyaW5nLCBhbnk+IHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKHJheW1hcmNoaW5nRXh0ZW5zaW9uID09IG51bGwpIHtcbiAgICAgICAgcmF5bWFyY2hpbmdFeHRlbnNpb24gPSB7fTtcbiAgICAgICAgZXh0ZW5zaW9ucy5SSE9ET05JVEVfcmF5bWFyY2hpbmcgPSByYXltYXJjaGluZ0V4dGVuc2lvbjtcbiAgICAgIH1cbiAgICAgIHJheW1hcmNoaW5nRXh0ZW5zaW9uLnRleHR1cmVzID0gdGV4dHVyZXM7XG4gICAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCAnUkhPRE9OSVRFX3JheW1hcmNoaW5nJyk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIEV4cG9ydHMgdGhlIHVzZXItYXNzaWduZWQgVGV4dHVyZTJEIHBhcmFtZXRlcnMgb2YgYSByYXltYXJjaGluZyBtYXRlcmlhbC5cbiAgICpcbiAgICogT25seSB0ZXh0dXJlcyBkZWNsYXJlZCBieSBUZXh0dXJlMkQgbm9kZXMgaW4gdGhlIGdyYXBoIGFyZSB1c2VyLWF1dGhvcmVkLiBUaGUgbWF0ZXJpYWxcbiAgICogYWxzbyBjYXJyaWVzIGVuZ2luZS1tYW5hZ2VkIHRleHR1cmVzIChJQkwsIHNoYWRvd3MsIHRoZSBzaGVlbiBMVVQsIHRoZSB0cmFuc21pc3Npb24gYmFja1xuICAgKiBidWZmZXIpLCBhbmQgZXhwb3J0aW5nIHRob3NlIHdvdWxkIGVtYmVkIGVudmlyb25tZW50L3NoYWRvdyBkYXRhIGludG8gdGhlIHNjZW5lLlxuICAgKlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBvdXRwdXQgZ2xURiBKU09OXG4gICAqIEBwYXJhbSBtYXRlcmlhbCAtIFRoZSBtYXRlcmlhbCB3aG9zZSB0ZXh0dXJlcyBhcmUgZXhwb3J0ZWRcbiAgICogQHBhcmFtIG9wdGlvbiAtIEV4cG9ydCBvcHRpb25zXG4gICAqIEByZXR1cm5zIFRoZSBzZW1hbnRpYyB0byB0ZXh0dXJlLWluZGV4IG1hcCwgb3IgdW5kZWZpbmVkIHdoZW4gdGhlIG1hdGVyaWFsIGhhcyBub25lXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX2V4cG9ydE1hdGVyaWFsVXNlclRleHR1cmVzKFxuICAgIGpzb246IEdsdGYyRXgsXG4gICAgbWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIG9wdGlvbjogR2x0ZjJFeHBvcnRlckFyZ3VtZW50c1xuICApOiBQcm9taXNlPHsgW3NlbWFudGljOiBzdHJpbmddOiB7IGluZGV4OiBudW1iZXIgfSB9IHwgdW5kZWZpbmVkPiB7XG4gICAgY29uc3Qgc2hhZGVyTm9kZUpzb24gPSBtYXRlcmlhbC5zaGFkZXJOb2RlSnNvbiBhc1xuICAgICAgfCB7IG5vZGVzPzogeyBuYW1lPzogc3RyaW5nOyBjb250cm9scz86IHsgbmFtZT86IHsgdmFsdWU/OiBzdHJpbmcgfSB9IH1bXSB9XG4gICAgICB8IHVuZGVmaW5lZDtcbiAgICBjb25zdCB1c2VyVGV4dHVyZVNlbWFudGljcyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICAgIGZvciAoY29uc3Qgbm9kZSBvZiBzaGFkZXJOb2RlSnNvbj8ubm9kZXMgPz8gW10pIHtcbiAgICAgIGlmIChub2RlLm5hbWUgPT09ICdUZXh0dXJlMkQnKSB7XG4gICAgICAgIGNvbnN0IHNlbWFudGljID0gbm9kZS5jb250cm9scz8ubmFtZT8udmFsdWU7XG4gICAgICAgIGlmICh0eXBlb2Ygc2VtYW50aWMgPT09ICdzdHJpbmcnICYmIHNlbWFudGljLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICB1c2VyVGV4dHVyZVNlbWFudGljcy5hZGQoc2VtYW50aWMpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIGlmICh1c2VyVGV4dHVyZVNlbWFudGljcy5zaXplID09PSAwKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cblxuICAgIGNvbnN0IHByb21pc2VzOiBQcm9taXNlPGFueT5bXSA9IFtdO1xuICAgIGpzb24uZXh0cmFzLmJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheS5wdXNoKDApO1xuICAgIGNvbnN0IGJ1ZmZlcklkeCA9IGpzb24uZXh0cmFzLmJ1ZmZlclZpZXdCeXRlTGVuZ3RoQWNjdW11bGF0ZWRBcnJheS5sZW5ndGggLSAxO1xuXG4gICAgY29uc3QgdGV4dHVyZXMgPSBhd2FpdCB0aGlzLl9fcHJvY2Vzc05vZGVCYXNlZE1hdGVyaWFsVGV4dHVyZXMoXG4gICAgICBtYXRlcmlhbCxcbiAgICAgIGpzb24sXG4gICAgICBwcm9taXNlcyxcbiAgICAgIGJ1ZmZlcklkeCxcbiAgICAgIG9wdGlvbixcbiAgICAgIHNlbWFudGljID0+IHVzZXJUZXh0dXJlU2VtYW50aWNzLmhhcyhzZW1hbnRpYylcbiAgICApO1xuICAgIGF3YWl0IFByb21pc2UuYWxsKHByb21pc2VzKTtcblxuICAgIHJldHVybiBPYmplY3Qua2V5cyh0ZXh0dXJlcykubGVuZ3RoID4gMCA/IHRleHR1cmVzIDogdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19zZXR1cE1hdGVyaWFsKFxuICAgIG1hdGVyaWFsOiBHbHRmMk1hdGVyaWFsRXgsXG4gICAgcm5NYXRlcmlhbDogTWF0ZXJpYWwsXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBwcm9taXNlczogUHJvbWlzZTxhbnk+W10sXG4gICAgYnVmZmVySWR4OiBudW1iZXIsXG4gICAgb3B0aW9uOiBHbHRmMkV4cG9ydGVyQXJndW1lbnRzXG4gICkge1xuICAgIGNvbnN0IGV4aXN0ZWRJbWFnZXM6IHN0cmluZ1tdID0gW107XG5cbiAgICBjb25zdCBwcm9jZXNzU2FtcGxlciA9IChyblNhbXBsZXI/OiBTYW1wbGVyKSA9PiB7XG4gICAgICBjb25zdCBnbHRmMlRleHR1cmVTYW1wbGVyOiBHbHRmMlRleHR1cmVTYW1wbGVyID0ge1xuICAgICAgICBtYWdGaWx0ZXI6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLm1hZ0ZpbHRlci5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLmluZGV4LFxuICAgICAgICBtaW5GaWx0ZXI6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLm1pbkZpbHRlci5pbmRleCA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLmluZGV4LFxuICAgICAgICB3cmFwUzogcm5TYW1wbGVyICE9IG51bGwgPyByblNhbXBsZXIud3JhcFMuaW5kZXggOiBUZXh0dXJlUGFyYW1ldGVyLlRleHR1cmVXcmFwUy5pbmRleCxcbiAgICAgICAgd3JhcFQ6IHJuU2FtcGxlciAhPSBudWxsID8gcm5TYW1wbGVyLndyYXBULmluZGV4IDogVGV4dHVyZVBhcmFtZXRlci5UZXh0dXJlV3JhcFQuaW5kZXgsXG4gICAgICB9O1xuXG4gICAgICBsZXQgc2FtcGxlcklkeCA9IGpzb24uc2FtcGxlcnMuZmluZEluZGV4KHNhbXBsZXIgPT4ge1xuICAgICAgICByZXR1cm4gaXNTYW1lR2xURjJUZXh0dXJlU2FtcGxlcihnbHRmMlRleHR1cmVTYW1wbGVyLCBzYW1wbGVyKTtcbiAgICAgIH0pO1xuICAgICAgaWYgKHNhbXBsZXJJZHggPT09IC0xKSB7XG4gICAgICAgIGpzb24uc2FtcGxlcnMucHVzaChnbHRmMlRleHR1cmVTYW1wbGVyKTtcbiAgICAgICAgc2FtcGxlcklkeCA9IGpzb24uc2FtcGxlcnMubGVuZ3RoIC0gMTtcbiAgICAgIH1cbiAgICAgIHJldHVybiBzYW1wbGVySWR4O1xuICAgIH07XG5cbiAgICBjb25zdCBwcm9jZXNzSW1hZ2UgPSAocm5UZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUpID0+IHtcbiAgICAgIGxldCBpbWFnZUluZGV4ID0ganNvbi5pbWFnZXMubGVuZ3RoO1xuICAgICAgbGV0IG1hdGNoID0gZmFsc2U7XG4gICAgICBmb3IgKGxldCBrID0gMDsgayA8IGpzb24uaW1hZ2VzLmxlbmd0aDsgaysrKSB7XG4gICAgICAgIGNvbnN0IGltYWdlID0ganNvbi5pbWFnZXMhW2tdO1xuICAgICAgICBjb25zdCBleGlzdGluZ1RleHR1cmVVaWQgPSBpbWFnZS5leHRyYXM/LnJuVGV4dHVyZVVJRDtcbiAgICAgICAgaWYgKElzLmV4aXN0KGV4aXN0aW5nVGV4dHVyZVVpZCkgJiYgZXhpc3RpbmdUZXh0dXJlVWlkID09PSByblRleHR1cmUudGV4dHVyZVVJRCkge1xuICAgICAgICAgIGltYWdlSW5kZXggPSBrO1xuICAgICAgICAgIG1hdGNoID0gdHJ1ZTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoIW1hdGNoKSB7XG4gICAgICAgIGNvbnN0IGdsVEYySW1hZ2VFeDogR2x0ZjJJbWFnZUV4ID0ge1xuICAgICAgICAgIHVyaTogcm5UZXh0dXJlLm5hbWUsXG4gICAgICAgICAgLy8gR0xCIGV4cG9ydHMgZHJvcCB0aGUgdXJpLCBzbyBrZWVwIHRoZSB0ZXh0dXJlIG5hbWUgZm9yIHRoZSBpbXBvcnRlci5cbiAgICAgICAgICBuYW1lOiByblRleHR1cmUubmFtZSB8fCB1bmRlZmluZWQsXG4gICAgICAgICAgZXh0cmFzOiB7XG4gICAgICAgICAgICByblRleHR1cmVVSUQ6IHJuVGV4dHVyZS50ZXh0dXJlVUlELFxuICAgICAgICAgIH0sXG4gICAgICAgIH07XG5cbiAgICAgICAgaWYgKGV4aXN0ZWRJbWFnZXMuaW5kZXhPZihyblRleHR1cmUubmFtZSkgIT09IC0xKSB7XG4gICAgICAgICAgZ2xURjJJbWFnZUV4LnVyaSArPSBgXyR7cm5UZXh0dXJlLnRleHR1cmVVSUR9YDtcbiAgICAgICAgfVxuXG4gICAgICAgIGV4aXN0ZWRJbWFnZXMucHVzaChnbFRGMkltYWdlRXgudXJpISk7XG5cbiAgICAgICAgaWYgKElzLm5vdC5leGlzdChnbFRGMkltYWdlRXgudXJpIS5tYXRjaCgvXFwuKHBuZykvKSkpIHtcbiAgICAgICAgICBnbFRGMkltYWdlRXgudXJpICs9ICcucG5nJztcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBodG1sQ2FudmFzRWxlbWVudCA9IHJuVGV4dHVyZS5odG1sQ2FudmFzRWxlbWVudDtcbiAgICAgICAgaWYgKGh0bWxDYW52YXNFbGVtZW50KSB7XG4gICAgICAgICAgY29uc3QgcHJvbWlzZSA9IG5ldyBQcm9taXNlKFxuICAgICAgICAgICAgKHJlc29sdmU6ICh2PzogQXJyYXlCdWZmZXIpID0+IHZvaWQsIHJlamVjdGVkOiAocmVhc29uPzogRE9NRXhjZXB0aW9uKSA9PiB2b2lkKSA9PiB7XG4gICAgICAgICAgICAgIGh0bWxDYW52YXNFbGVtZW50LnRvQmxvYihibG9iID0+IHtcbiAgICAgICAgICAgICAgICBpZiAoSXMuZXhpc3QoYmxvYikpIHtcbiAgICAgICAgICAgICAgICAgIGhhbmRsZVRleHR1cmVJbWFnZShqc29uLCBidWZmZXJJZHgsIGJsb2IsIG9wdGlvbiwgZ2xURjJJbWFnZUV4LCByZXNvbHZlLCByZWplY3RlZCwgR0xURjJfRVhQT1JUX0dMVEYpO1xuICAgICAgICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICAgICAgICB0aHJvdyBFcnJvcignY2FudmFzIHRvIGJsb2IgZXJyb3IhJyk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuICAgICAgICAgIHByb21pc2VzLnB1c2gocHJvbWlzZSk7XG4gICAgICAgIH1cbiAgICAgICAganNvbi5pbWFnZXMucHVzaChnbFRGMkltYWdlRXgpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIGltYWdlSW5kZXg7XG4gICAgfTtcblxuICAgIGNvbnN0IHByb2Nlc3NUZXh0dXJlID0gKHJuVGV4dHVyZTogQWJzdHJhY3RUZXh0dXJlLCByblNhbXBsZXI/OiBTYW1wbGVyKSA9PiB7XG4gICAgICBjb25zdCB0ZXh0dXJlID0gcm5UZXh0dXJlO1xuICAgICAgaWYgKCF0ZXh0dXJlKSB7XG4gICAgICAgIHJldHVybiB2b2lkIDA7XG4gICAgICB9XG4gICAgICBpZiAoIXRleHR1cmUuaXNUZXh0dXJlUmVhZHkgfHwgdGV4dHVyZS5pc0R1bW15VGV4dHVyZSB8fCB0ZXh0dXJlLndpZHRoIDwgMSB8fCB0ZXh0dXJlLmhlaWdodCA8IDEpIHtcbiAgICAgICAgcmV0dXJuIHZvaWQgMDtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgc2FtcGxlcklkeCA9IHByb2Nlc3NTYW1wbGVyKHJuU2FtcGxlcik7XG4gICAgICBjb25zdCBpbWFnZUluZGV4ID0gcHJvY2Vzc0ltYWdlKHRleHR1cmUpO1xuXG4gICAgICBjb25zdCBnbHRmMlRleHR1cmU6IEdsdGYyVGV4dHVyZSA9IHtcbiAgICAgICAgc2FtcGxlcjogc2FtcGxlcklkeCxcbiAgICAgICAgc291cmNlOiBpbWFnZUluZGV4LFxuICAgICAgfTtcbiAgICAgIGNvbnN0IHRleHR1cmVJZHggPSBqc29uLnRleHR1cmVzLmluZGV4T2YoZ2x0ZjJUZXh0dXJlKTtcbiAgICAgIGlmICh0ZXh0dXJlSWR4ID09PSAtMSkge1xuICAgICAgICBqc29uLnRleHR1cmVzLnB1c2goZ2x0ZjJUZXh0dXJlKTtcbiAgICAgIH1cblxuICAgICAgcmV0dXJuIGpzb24udGV4dHVyZXMuaW5kZXhPZihnbHRmMlRleHR1cmUpO1xuICAgIH07XG5cbiAgICB0aGlzLl9fcHJvY2Vzc1BhcmFtZXRlcnMoanNvbiwgbWF0ZXJpYWwsIHJuTWF0ZXJpYWwsIHByb2Nlc3NUZXh0dXJlKTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fcHJvY2Vzc1BhcmFtZXRlcnMoXG4gICAganNvbjogR2x0ZjJFeCxcbiAgICBtYXRlcmlhbDogR2x0ZjJNYXRlcmlhbEV4LFxuICAgIHJuTWF0ZXJpYWw6IE1hdGVyaWFsLFxuICAgIHByb2Nlc3NUZXh0dXJlOiAocm5UZXh0dXJlOiBBYnN0cmFjdFRleHR1cmUsIHJuU2FtcGxlcj86IFNhbXBsZXIpID0+IG51bWJlciB8IHVuZGVmaW5lZFxuICApIHtcbiAgICBleHBvcnRHbHRmTWF0ZXJpYWxQYXJhbXMocm5NYXRlcmlhbCwgbWF0ZXJpYWwsIHByb2Nlc3NUZXh0dXJlLCBleHRlbnNpb25OYW1lID0+XG4gICAgICB0aGlzLl9fZW5zdXJlRXh0ZW5zaW9uVXNlZChqc29uLCBleHRlbnNpb25OYW1lKVxuICAgICk7XG4gICAgZXhwb3J0R2x0Zk1hdGVyaWFsQWxwaGEocm5NYXRlcmlhbCwgbWF0ZXJpYWwpO1xuICB9XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgdGhlIGJpbmFyeSBidWZmZXIgY29udGFpbmluZyBhbGwgbWVzaCwgYW5pbWF0aW9uLCBhbmQgdGV4dHVyZSBkYXRhLlxuICAgKlxuICAgKiBDb25zb2xpZGF0ZXMgYWxsIGJ1ZmZlciB2aWV3cyBpbnRvIGEgc2luZ2xlIGJpbmFyeSBidWZmZXIgd2l0aCBwcm9wZXJcbiAgICogYWxpZ25tZW50IGFuZCBwYWRkaW5nIGFjY29yZGluZyB0byBnbFRGMiBzcGVjaWZpY2F0aW9uLiBIYW5kbGVzIGRhdGFcbiAgICogY29weWluZyBhbmQgbWVtb3J5IGxheW91dCBvcHRpbWl6YXRpb24uXG4gICAqXG4gICAqIEBwYXJhbSBqc29uIC0gVGhlIGdsVEYyIEpTT04gZG9jdW1lbnQgY29udGFpbmluZyBidWZmZXIgdmlldyBkZWZpbml0aW9uc1xuICAgKiBAcmV0dXJucyBBcnJheUJ1ZmZlciBjb250YWluaW5nIHRoZSBjb25zb2xpZGF0ZWQgYmluYXJ5IGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlQmluYXJ5KGpzb246IEdsdGYyRXgpIHtcbiAgICAvLyB3cml0ZSBhbGwgZGF0YSBvZiBhY2Nlc3NvcnMgdG8gdGhlIERhdGFWaWV3ICh0b3RhbCBkYXRhIGFyZWEpXG4gICAgaWYgKElzLnVuZGVmaW5lZChqc29uLmFjY2Vzc29ycykgfHwgSXMudW5kZWZpbmVkKGpzb24uYnVmZmVyVmlld3MpKSB7XG4gICAgICByZXR1cm4gbmV3IEFycmF5QnVmZmVyKDApO1xuICAgIH1cblxuICAgIGNvbnN0IGJ5dGVMZW5ndGhPZlVuaXRlQnVmZmVyID0ganNvbi5idWZmZXJWaWV3cy5yZWR1Y2UoKHN1bSwgYnVmZmVyVmlldykgPT4ge1xuICAgICAgY29uc3Qgc291cmNlID0gYnVmZmVyVmlldy5leHRyYXM/LnVpbnQ4QXJyYXk7XG4gICAgICBpZiAoSXMubm90LmV4aXN0KHNvdXJjZSkpIHtcbiAgICAgICAgcmV0dXJuIHN1bSArIERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhidWZmZXJWaWV3LmJ5dGVMZW5ndGgsIDQpO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHN1bSArIERhdGFVdGlsLmFkZFBhZGRpbmdCeXRlcyhzb3VyY2UuYnl0ZUxlbmd0aCwgNCk7XG4gICAgfSwgMCk7XG5cbiAgICBpZiAoYnl0ZUxlbmd0aE9mVW5pdGVCdWZmZXIgPiAwKSB7XG4gICAgICBjb25zdCBidWZmZXIgPSBqc29uLmJ1ZmZlcnMhWzBdO1xuICAgICAgYnVmZmVyLmJ5dGVMZW5ndGggPSBieXRlTGVuZ3RoT2ZVbml0ZUJ1ZmZlciArIERhdGFVdGlsLmNhbGNQYWRkaW5nQnl0ZXMoYnl0ZUxlbmd0aE9mVW5pdGVCdWZmZXIsIDQpO1xuICAgIH1cblxuICAgIC8vIGNyZWF0ZSB0aGUgQXJyYXlCdWZmZXIgb2YgdW5pdGUgQnVmZmVyIChjb25zaXN0IG9mIG11bHRpcGxlIEJ1ZmZlcnMpXG4gICAgY29uc3QgYXJyYXlCdWZmZXIgPSBuZXcgQXJyYXlCdWZmZXIoanNvbi5idWZmZXJzIVswXS5ieXRlTGVuZ3RoKTtcblxuICAgIC8vIGNvcHkgQnVmZmVyVmlld3MgaW4gbXVsdGlwbGUgQnVmZmVyIHRvIHRoZSBVbml0ZSBCdWZmZXJcbiAgICBsZXQgbGFzdENvcGllZEJ5dGVMZW5ndGhPZkJ1ZmZlclZpZXcgPSAwO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwganNvbi5idWZmZXJWaWV3cy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3QgYnVmZmVyVmlldyA9IGpzb24uYnVmZmVyVmlld3NbaV07XG4gICAgICBjb25zdCB1aW50OEFycmF5T2ZCdWZmZXJWaWV3ID0gYnVmZmVyVmlldy5leHRyYXMhLnVpbnQ4QXJyYXkhO1xuICAgICAgKGJ1ZmZlclZpZXcgYXMgdW5rbm93biBhcyBHbHRmMikuZXh0cmFzID0gdW5kZWZpbmVkO1xuXG4gICAgICBjb25zdCBkaXN0Qnl0ZU9mZnNldCA9IGxhc3RDb3BpZWRCeXRlTGVuZ3RoT2ZCdWZmZXJWaWV3O1xuICAgICAgRGF0YVV0aWwuY29weUFycmF5QnVmZmVyV2l0aFBhZGRpbmcoe1xuICAgICAgICBzcmM6IHVpbnQ4QXJyYXlPZkJ1ZmZlclZpZXcuYnVmZmVyIGFzIEFycmF5QnVmZmVyLFxuICAgICAgICBkaXN0OiBhcnJheUJ1ZmZlcixcbiAgICAgICAgc3JjQnl0ZU9mZnNldDogdWludDhBcnJheU9mQnVmZmVyVmlldy5ieXRlT2Zmc2V0LFxuICAgICAgICBjb3B5Qnl0ZUxlbmd0aDogdWludDhBcnJheU9mQnVmZmVyVmlldy5ieXRlTGVuZ3RoLFxuICAgICAgICBkaXN0Qnl0ZU9mZnNldCxcbiAgICAgIH0pO1xuICAgICAgbGFzdENvcGllZEJ5dGVMZW5ndGhPZkJ1ZmZlclZpZXcgKz0gRGF0YVV0aWwuYWRkUGFkZGluZ0J5dGVzKHVpbnQ4QXJyYXlPZkJ1ZmZlclZpZXcuYnl0ZUxlbmd0aCwgNCk7XG4gICAgICBidWZmZXJWaWV3LmJ5dGVPZmZzZXQgPSBkaXN0Qnl0ZU9mZnNldDtcbiAgICAgIGJ1ZmZlclZpZXcuYnVmZmVyID0gMDsgLy8gcmV3cml0ZSBidWZmZXIgaW5kZXggdG8gMCAoVGhlIFVuaXRlIEJ1ZmZlcilcbiAgICB9XG5cbiAgICByZXR1cm4gYXJyYXlCdWZmZXI7XG4gIH1cblxuICAvKipcbiAgICogSW5pdGlhdGVzIGRvd25sb2FkIG9mIHRoZSBleHBvcnRlZCBnbFRGMiBkYXRhIGFzIGEgLmdsYiBmaWxlLlxuICAgKlxuICAgKiBDcmVhdGVzIGEgZG93bmxvYWRhYmxlIC5nbGIgZmlsZSBjb250YWluaW5nIHRoZSBjb21wbGV0ZSBnbFRGMiBzY2VuZVxuICAgKiBpbiBiaW5hcnkgZm9ybWF0LiBVc2VzIGJyb3dzZXIgZG93bmxvYWQgQVBJIHRvIHNhdmUgdGhlIGZpbGUgbG9jYWxseS5cbiAgICpcbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURjIgSlNPTiBkb2N1bWVudFxuICAgKiBAcGFyYW0gZmlsZW5hbWUgLSBCYXNlIGZpbGVuYW1lIGZvciB0aGUgZG93bmxvYWRcbiAgICogQHBhcmFtIGFycmF5YnVmZmVyIC0gQmluYXJ5IGRhdGEgYnVmZmVyIGNvbnRhaW5pbmcgdGhlIC5nbGIgZmlsZVxuICAgKi9cbiAgc3RhdGljIF9fZG93bmxvYWRHbGIoX2pzb246IEdsdGYyLCBmaWxlbmFtZTogc3RyaW5nLCBhcnJheWJ1ZmZlcjogQXJyYXlCdWZmZXIpOiB2b2lkIHtcbiAgICB7XG4gICAgICBjb25zdCBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgICAgYS5kb3dubG9hZCA9IGAke2ZpbGVuYW1lfS5nbGJgO1xuICAgICAgY29uc3QgYmxvYiA9IG5ldyBCbG9iKFthcnJheWJ1ZmZlcl0sIHsgdHlwZTogJ29jdGV0L3N0cmVhbScgfSk7XG4gICAgICBjb25zdCB1cmwgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKGJsb2IpO1xuICAgICAgYS5ocmVmID0gdXJsO1xuXG4gICAgICBjb25zdCBlID0gbmV3IE1vdXNlRXZlbnQoJ2NsaWNrJyk7XG4gICAgICBhLmRpc3BhdGNoRXZlbnQoZSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFBsYWNlaG9sZGVyIG1ldGhvZCBmb3IgZnV0dXJlIGdsVEYyIEFycmF5QnVmZmVyIGV4cG9ydCBmdW5jdGlvbmFsaXR5LlxuICAgKlxuICAgKiBUaGlzIG1ldGhvZCBpcyByZXNlcnZlZCBmb3IgaW1wbGVtZW50aW5nIGdsVEYyIGV4cG9ydCB0aGF0IHJldHVybnNcbiAgICogYW4gQXJyYXlCdWZmZXIgd2l0aG91dCB0cmlnZ2VyaW5nIGEgZG93bmxvYWQuXG4gICAqL1xuICBleHBvcnRHbGJBc0FycmF5QnVmZmVyKCkge31cblxuICAvKipcbiAgICogSW5pdGlhdGVzIGRvd25sb2FkIG9mIHRoZSBleHBvcnRlZCBnbFRGMiBkYXRhIGFzIHNlcGFyYXRlIC5nbHRmIGFuZCAuYmluIGZpbGVzLlxuICAgKlxuICAgKiBDcmVhdGVzIGRvd25sb2FkYWJsZSAuZ2x0ZiAoSlNPTikgYW5kIC5iaW4gKGJpbmFyeSkgZmlsZXMgcmVwcmVzZW50aW5nXG4gICAqIHRoZSBjb21wbGV0ZSBnbFRGMiBzY2VuZSBpbiB0ZXh0IGZvcm1hdCB3aXRoIGV4dGVybmFsIGJpbmFyeSByZWZlcmVuY2VzLlxuICAgKlxuICAgKiBAcGFyYW0ganNvbiAtIFRoZSBnbFRGMiBKU09OIGRvY3VtZW50XG4gICAqIEBwYXJhbSBmaWxlbmFtZSAtIEJhc2UgZmlsZW5hbWUgZm9yIHRoZSBkb3dubG9hZHNcbiAgICogQHBhcmFtIGFycmF5YnVmZmVyIC0gQmluYXJ5IGRhdGEgYnVmZmVyIGZvciB0aGUgLmJpbiBmaWxlXG4gICAqL1xuICBzdGF0aWMgX19kb3dubG9hZEdsdGYoanNvbjogR2x0ZjIsIGZpbGVuYW1lOiBzdHJpbmcsIGFycmF5YnVmZmVyOiBBcnJheUJ1ZmZlcik6IHZvaWQge1xuICAgIHtcbiAgICAgIC8vIC5nbHRmIGZpbGVcbiAgICAgIGNvbnN0IGEgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdhJyk7XG5cbiAgICAgIGEuZG93bmxvYWQgPSBgJHtmaWxlbmFtZX0uZ2x0ZmA7XG4gICAgICBjb25zdCBzdHIgPSBKU09OLnN0cmluZ2lmeShqc29uLCBudWxsLCAyKTtcbiAgICAgIGEuaHJlZiA9IGBkYXRhOmFwcGxpY2F0aW9uL29jdGV0LXN0cmVhbSwke2VuY29kZVVSSUNvbXBvbmVudChzdHIpfWA7XG5cbiAgICAgIGNvbnN0IGUgPSBuZXcgTW91c2VFdmVudCgnY2xpY2snKTtcbiAgICAgIGEuZGlzcGF0Y2hFdmVudChlKTtcbiAgICB9XG4gICAge1xuICAgICAgLy8gLmJpbiBmaWxlXG4gICAgICBjb25zdCBhID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYScpO1xuICAgICAgYS5kb3dubG9hZCA9IGAke2ZpbGVuYW1lfS5iaW5gO1xuICAgICAgY29uc3QgYmxvYiA9IG5ldyBCbG9iKFthcnJheWJ1ZmZlcl0sIHsgdHlwZTogJ29jdGV0L3N0cmVhbScgfSk7XG4gICAgICBjb25zdCB1cmwgPSBVUkwuY3JlYXRlT2JqZWN0VVJMKGJsb2IpO1xuICAgICAgYS5ocmVmID0gdXJsO1xuICAgICAgY29uc3QgZSA9IG5ldyBNb3VzZUV2ZW50KCdjbGljaycpO1xuICAgICAgYS5kaXNwYXRjaEV2ZW50KGUpO1xuICAgIH1cbiAgfVxufVxuXG5jb25zdCBMSUdIVF9QT0lOVEVSX1NVRkZJWF9NQVA6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7XG4gIGxpZ2h0X2NvbG9yOiAnL2NvbG9yJyxcbiAgbGlnaHRfaW50ZW5zaXR5OiAnL2ludGVuc2l0eScsXG4gIGxpZ2h0X3JhbmdlOiAnL3JhbmdlJyxcbiAgbGlnaHRfc3BvdF9pbm5lckNvbmVBbmdsZTogJy9zcG90L2lubmVyQ29uZUFuZ2xlJyxcbiAgbGlnaHRfc3BvdF9vdXRlckNvbmVBbmdsZTogJy9zcG90L291dGVyQ29uZUFuZ2xlJyxcbn07XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQ0E7QUFBQSxFQU9FO0FBQUEsRUFNQTtBQUFBLEVBQ0E7QUFBQSxPQUNLO0FBRVAsU0FBUyxlQUFlO0FBR3hCLFNBQVMsMkJBQTJCO0FBRXBDLFNBQVMsWUFBWSxXQUFXLHdCQUF3QjtBQUl4RCxTQUFTLGlDQUFpQztBQUUxQyxTQUFTLHNCQUFzQjtBQUUvQixTQUFTLDBCQUEwQjtBQUVuQyxTQUFTLGdCQUFnQjtBQUN6QixTQUFTLGtCQUFrQjtBQUkzQixTQUFTLGdCQUFnQjtBQUN6QixTQUFTLFVBQVU7QUFDbkIsU0FBUyxjQUFjO0FBSXZCLFNBQVMsdUJBQXVCO0FBQ2hDO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFJQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUNQO0FBQUEsRUFDRTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsT0FDSztBQUVBLElBQU0sb0JBQW9CO0FBQzFCLElBQU0sbUJBQW1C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O0FBQUEsRUFDYiwyQkFBMkI7QUFBQSxFQUMzQiwyQkFBMkI7QUFDN0I7IiwKICAibmFtZXMiOiBbIl9fY29sbGVjdEVudGl0aWVzIiwgIl9fbWF0ZXJpYWxUb0dsdGZNYXRlcmlhbEluZGljZXMiLCAiX19saWdodENvbXBvbmVudFRvTGlnaHRJbmRleCIsICJfX2NhbWVyYUNvbXBvbmVudFRvQ2FtZXJhSW5kZXgiLCAiX19leHBvcnRlZFBvaW50ZXJUYXJnZXRzQnlUcmFjayIsICJfX3dhcm5lZE1hdGVyaWFsU2VtYW50aWNzIiwgIl9fY3JlYXRlSnNvbkJhc2UiLCAiX19jcmVhdGVCdWZmZXJWaWV3c0FuZEFjY2Vzc29ycyIsICJfX2NyZWF0ZU5vZGVzIiwgIl9fY3JlYXRlTWF0ZXJpYWxzIiwgIl9fZXhwb3J0UmF5bWFyY2hpbmdNYXRlcmlhbHMiLCAiX19jcmVhdGVBbmltYXRpb25EYXRhIiwgIl9fY3JlYXRlQmluYXJ5IiwgIl9fZG93bmxvYWRHbGIiLCAiX19kb3dubG9hZEdsdGYiLCAidG9wTGV2ZWxFbnRpdGllcyIsICJjb2xsZWN0ZWRFbnRpdGllcyIsICJfX3Jlc29sdmVBbmltYXRpb25UYXJnZXQiLCAiX19lbnN1cmVFeHRlbnNpb25Vc2VkIiwgIl9fZXhwb3J0TGlnaHQiLCAiX19leHBvcnRSYXltYXJjaGluZyIsICJfX2V4cG9ydEFtYmllbnRMaWdodCIsICJfX2Vuc3VyZUxpZ2h0c0V4dGVuc2lvbiIsICJfX3JlZ2lzdGVyTWF0ZXJpYWxJbmRleCIsICJfX3Nob3VsZEVtaXRQb2ludGVyVGFyZ2V0IiwgIl9fcmVzb2x2ZU1hdGVyaWFsQW5pbWF0aW9uVGFyZ2V0IiwgIl9fcmVzb2x2ZUxpZ2h0QW5pbWF0aW9uVGFyZ2V0IiwgIl9fcmVzb2x2ZUNhbWVyYUFuaW1hdGlvblRhcmdldCIsICJfX3Jlc29sdmVWaXNpYmlsaXR5QW5pbWF0aW9uVGFyZ2V0IiwgIl9fZmluZE1hdGVyaWFsc0ZvckFuaW1hdGVkVmFsdWUiLCAiX19sb2dVbnN1cHBvcnRlZE1hdGVyaWFsU2VtYW50aWMiLCAiX19lbnN1cmVNYXRlcmlhbEFuaW1hdGlvblRhcmdldCIsICJfX2dldENhbWVyYVBvaW50ZXJTdWZmaXgiLCAiX19wcm9jZXNzTWVzaFByaW1pdGl2ZXMiLCAiX19jcmVhdGVNYXRlcmlhbEZyb21SaG9kb25pdGUiLCAiX19leHBvcnRNYXRlcmlhbFZhcmlhbnRzIiwgIl9fZW5zdXJlVmFyaWFudEluZGV4IiwgIl9fZW5zdXJlTWF0ZXJpYWxWYXJpYW50c0V4dGVuc2lvbiIsICJfX3NldHVwTm9kZUJhc2VkTWF0ZXJpYWxFeHRlbnNpb24iLCAiX19zZXR1cE1hdGVyaWFsIiwgIl9fcHJvY2Vzc05vZGVCYXNlZE1hdGVyaWFsVGV4dHVyZXMiLCAiX19leHBvcnRSYXltYXJjaGluZ0NvbXBvbmVudE1hdGVyaWFscyIsICJfX2V4cG9ydE1hdGVyaWFsVXNlclRleHR1cmVzIiwgIl9fcHJvY2Vzc1BhcmFtZXRlcnMiXQp9Cg==
