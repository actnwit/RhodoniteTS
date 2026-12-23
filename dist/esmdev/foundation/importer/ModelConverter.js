// src/foundation/importer/ModelConverter.ts
import {
  TagGltf2NodeIndex,
  TagKhrNodeVisibilityEnabled,
  TagKhrNodeVisibilityVisible
} from "../../types/glTF2.js";
import { AnimationComponent } from "../components/Animation/AnimationComponent.js";
import { AnimationStateComponent } from "../components/AnimationState/AnimationStateComponent.js";
import { BlendShapeComponent } from "../components/BlendShape/BlendShapeComponent.js";
import { createCameraEntity } from "../components/Camera/createCameraEntity.js";
import { createLightEntity } from "../components/Light/createLightEntity.js";
import { LightComponent } from "../components/Light/LightComponent.js";
import { MeshComponent } from "../components/Mesh/MeshComponent.js";
import { createMeshEntity } from "../components/MeshRenderer/createMeshEntity.js";
import { createGroupEntity } from "../components/SceneGraph/createGroupEntity.js";
import { SkeletalComponent } from "../components/Skeletal/SkeletalComponent.js";
import { AlphaMode } from "../definitions/AlphaMode.js";
import { AnimationInterpolation } from "../definitions/AnimationInterpolation.js";
import { BufferUse } from "../definitions/BufferUse.js";
import { CameraType } from "../definitions/CameraType.js";
import { ComponentType } from "../definitions/ComponentType.js";
import { CompositionType } from "../definitions/CompositionType.js";
import { LightType } from "../definitions/LightType.js";
import { PrimitiveMode } from "../definitions/PrimitiveMode.js";
import { SdfShapeType } from "../definitions/SdfShapeType.js";
import { ShadingModel } from "../definitions/ShadingModel.js";
import { TextureParameter } from "../definitions/TextureParameter.js";
import { VertexAttribute } from "../definitions/VertexAttribute.js";
import { Mesh } from "../geometry/Mesh.js";
import { Primitive } from "../geometry/Primitive.js";
import { attachLightShadowCamera } from "../helpers/EntityHelper.js";
import { createClassicUberMaterial } from "../helpers/materials/createClassicUberMaterial.js";
import { createPbrUberMaterial } from "../helpers/materials/createPbrUberMaterial.js";
import { getGltfMaterialBindingsOf, PbrUber } from "../helpers/materials/PbrUberMaterialType.js";
import { bindAnimatedValue, setParamByName } from "../materials/schema/defineMaterialType.js";
import { getGltfTextureFeatures } from "../materials/schema/GltfMaterialBindings.js";
import { AnimatedQuaternion } from "../math/AnimatedQuaternion.js";
import { AnimatedScalar } from "../math/AnimatedScalar.js";
import { AnimatedVector2 } from "../math/AnimatedVector2.js";
import { AnimatedVector3 } from "../math/AnimatedVector3.js";
import { AnimatedVector4 } from "../math/AnimatedVector4.js";
import { AnimatedVectorN } from "../math/AnimatedVectorN.js";
import { MathUtil } from "../math/MathUtil.js";
import { Matrix44 } from "../math/Matrix44.js";
import { Quaternion } from "../math/Quaternion.js";
import { Scalar } from "../math/Scalar.js";
import { Vector2 } from "../math/Vector2.js";
import { Vector3 } from "../math/Vector3.js";
import { Buffer } from "../memory/Buffer.js";
import { DataUtil } from "../misc/DataUtil.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { Sampler } from "../textures/Sampler.js";
import { Texture } from "../textures/Texture.js";
import { detectBoneDataTypeForSkin } from "./BoneDataTypeDetector.js";
import { getGltfImageColorSpaces, importGltfMaterialParams } from "./GltfMaterialParamsImporter.js";
import { preloadKhrPhysicsSupport, setupKhrStaticColliders } from "./KhrPhysicsImporter.js";
import { RhodoniteImportExtension } from "./RhodoniteImportExtension.js";
var createMToon0xMaterialImpl;
var createMToon1MaterialImpl;
var mToon1SchemaImpl;
var raymarchingComponentClass;
var raymarchingComponentPromise;
var ModelConverter = class _ModelConverter {
  constructor() {
  }
  /**
   * Generates a group entity for the glTF model
   * @param gltfModel - The glTF model data
   * @returns A scene graph entity configured as a group
   */
  static qq(engine, gltfModel) {
    const entity = createGroupEntity(engine);
    this.addTags(entity, gltfModel);
    return entity;
  }
  /**
   * Adds source type and version tags to an entity based on the glTF model
   * @param entity - The entity to add tags to
   * @param gltfModel - The glTF model containing asset information
   */
  static addTags(entity, gltfModel) {
    entity.tryToSetTag({
      tag: "SourceType",
      value: gltfModel.asset.extras.fileType
    });
    entity.tryToSetTag({
      tag: "SourceTypeVersion",
      value: gltfModel.asset.extras.version
    });
  }
  /**
   * Generates a mesh entity for the glTF model
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data
   * @returns A mesh entity with appropriate tags
   */
  static Fq(engine, gltfModel) {
    const entity = createMeshEntity(engine);
    this.addTags(entity, gltfModel);
    return entity;
  }
  /**
   * Generates a camera entity for the glTF model
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data
   * @returns A camera entity with appropriate tags
   */
  static Gq(engine, gltfModel) {
    const entity = createCameraEntity(engine, true);
    this.addTags(entity, gltfModel);
    return entity;
  }
  /**
   * Generates a light entity for the glTF model
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data
   * @returns A light entity with appropriate tags
   */
  static uq(engine, gltfModel) {
    const entity = createLightEntity(engine);
    this.addTags(entity, gltfModel);
    return entity;
  }
  /**
   * Sets up materials from the glTF model
   * @param gltfModel - The glTF model data
   * @param rnTextures - Array of Rhodonite textures
   * @param rnSamplers - Array of Rhodonite samplers
   * @returns Array of configured Rhodonite materials
   */
  static vq(engine, gltfModel, rnTextures, rnSamplers) {
    const rnMaterials = [];
    if (gltfModel.materials != null) {
      for (const material of gltfModel.materials) {
        const rnMaterial = this.wk(engine, gltfModel, rnTextures, rnSamplers, material);
        rnMaterials.push(rnMaterial);
      }
    }
    return rnMaterials;
  }
  /**
   * Loads the MToon material implementations only when the model actually uses VRM materials.
   * This keeps the MToon material contents and shaders out of plain glTF applications.
   *
   * @param gltfModel - The glTF model data to inspect
   * @internal
   */
  static async Hq(gltfModel) {
    var _a;
    const materials = (_a = gltfModel.materials) != null ? _a : [];
    const needsMToon1 = materials.some((material) => {
      var _a2;
      return ((_a2 = material.extensions) == null ? void 0 : _a2.VRMC_materials_mtoon) != null;
    });
    const needsMToon0x = materials.some((material) => {
      var _a2;
      const materialProperties = (_a2 = material.extras) == null ? void 0 : _a2.vrm0xMaterialProperty;
      return (materialProperties == null ? void 0 : materialProperties.shader) === "VRM/MToon";
    });
    const loads = [];
    if (needsMToon1 && createMToon1MaterialImpl == null) {
      loads.push(
        Promise.all([
          import("../helpers/materials/createMToon1Material.js"),
          import("../helpers/materials/MToon1MaterialType.js")
        ]).then(([factoryModule, typeModule]) => {
          createMToon1MaterialImpl = factoryModule.createMToon1Material;
          mToon1SchemaImpl = typeModule.MToon1.schema;
        })
      );
    }
    if (needsMToon0x && createMToon0xMaterialImpl == null) {
      loads.push(
        import("../helpers/materials/createMToon0xMaterial.js").then((module) => {
          createMToon0xMaterialImpl = module.createMToon0xMaterial;
        })
      );
    }
    await Promise.all(loads);
  }
  /**
   * Loads the raymarching component only when a node uses the RHODONITE_raymarching extension.
   *
   * @param gltfModel - The glTF model data to inspect
   * @internal
   */
  static async preloadRaymarchingSupport(gltfModel) {
    var _a;
    const usesRaymarching = ((_a = gltfModel.nodes) != null ? _a : []).some((node) => {
      const extensions = node.extensions;
      return (extensions == null ? void 0 : extensions.RHODONITE_raymarching) != null;
    });
    if (!usesRaymarching || raymarchingComponentClass != null) {
      return;
    }
    if (raymarchingComponentPromise == null) {
      raymarchingComponentPromise = import("../components/Raymarching/RaymarchingComponent.js").then((module) => {
        raymarchingComponentClass = module.RaymarchingComponent;
      });
    }
    await raymarchingComponentPromise;
  }
  /**
   * Loads the sheen LUT before materials are created when the model uses KHR_materials_sheen.
   *
   * A WebGPU bind group created while the LUT texture has no GPU resource keeps the placeholder binding, so
   * the importer waits for the texture instead of relying on the lazy background load in the material factory.
   *
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data to inspect
   * @internal
   */
  static async Iq(engine, gltfModel) {
    var _a;
    const materials = (_a = gltfModel.materials) != null ? _a : [];
    const usesSheen = materials.some((material) => {
      var _a2;
      return ((_a2 = material.extensions) == null ? void 0 : _a2.KHR_materials_sheen) != null;
    });
    if (!usesSheen) {
      return;
    }
    try {
      await engine.dummyTextures.loadSheenLutTexture();
    } catch (error) {
      Logger.default.warn(`Failed to load the sheen LUT texture: ${error}`);
    }
  }
  /**
   * Sets up textures from the glTF model asynchronously
   * @param gltfModel - The glTF model data
   * @returns Promise resolving to array of Rhodonite textures
   */
  static async Jq(engine, gltfModel) {
    var _a;
    const rnTextures = [];
    if (gltfModel.images != null) {
      const colorSpaces = getGltfImageColorSpaces(
        (_a = gltfModel.materials) != null ? _a : [],
        gltfModel.images.length,
        gltfModel.textures,
        (materialJson) => this.Kq(gltfModel, materialJson)
      );
      for (let i = 0; i < gltfModel.images.length; i++) {
        const rnTexture = await this._createTexture(engine, gltfModel.images[i], gltfModel, {
          colorSpace: colorSpaces[i]
        });
        rnTextures.push(rnTexture);
      }
    }
    return rnTextures;
  }
  /**
   * The schema of the material type that {@link __generateAppropriateMaterial} creates for a glTF material and binds
   * its glTF textures with: `PbrUber`, or `MToon1` for a `VRMC_materials_mtoon` material. Undefined with a loader
   * extension (its hooks may replace the materials or sample the textures as they like, and `isNeededToUseThisMaterial`
   * is evaluated only when the materials are created, so it is not called here), a default material helper, VRM 0.x
   * (its MToon textures are classified by `Vrm0xImporter`), a node-based material or a glTF 1 material.
   */
  static Kq(gltfModel, materialJson) {
    var _a, _b, _c;
    const rnLoaderOptions = (_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions;
    if (rnLoaderOptions != null) {
      if (rnLoaderOptions.loaderExtension != null) {
        return void 0;
      }
      if (rnLoaderOptions.aq || rnLoaderOptions.defaultMaterialHelper != null) {
        return void 0;
      }
    }
    if (((_b = materialJson.extensions) == null ? void 0 : _b.VRMC_materials_mtoon) != null) {
      return createMToon1MaterialImpl != null ? mToon1SchemaImpl : void 0;
    }
    if (RhodoniteImportExtension.hasNodeBasedMaterialExtension(materialJson)) {
      return void 0;
    }
    return Number.parseFloat((_c = gltfModel.asset) == null ? void 0 : _c.version) >= 2 ? PbrUber.schema : void 0;
  }
  /**
   * Creates samplers from the glTF model
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data
   * @returns Array of Rhodonite samplers
   */
  static Lq(engine, gltfModel) {
    const rnSamplers = [];
    if (gltfModel.samplers != null) {
      for (const sampler of gltfModel.samplers) {
        const rnSampler = this._createSampler(engine, sampler);
        rnSamplers.push(rnSampler);
      }
    }
    return rnSamplers;
  }
  /**
   * Converts a glTF model to Rhodonite objects synchronously (without texture loading)
   * @param gltfModel - The glTF model data to convert
   * @returns The root group entity containing the converted scene
   */
  static convertToRhodoniteObjectSimple(engine, gltfModel) {
    gltfModel.asset.extras.rnMeshesAtGltMeshIdx = [];
    const rnBuffers = this.wq(gltfModel);
    gltfModel.asset.extras.rnMaterials = {};
    const rnTextures = [];
    const rnSamplers = [];
    const rnMaterials = this.vq(engine, gltfModel, rnTextures, rnSamplers);
    const { rnEntities, rnEntitiesByNames } = this.xq(
      engine,
      gltfModel,
      rnBuffers,
      rnMaterials,
      rnTextures,
      rnSamplers
    );
    gltfModel.asset.extras.rnEntities = rnEntities;
    this._setupTransform(gltfModel, rnEntities);
    const rootGroup = this.qq(engine, gltfModel);
    this._setupAnimation(engine, gltfModel, rnEntities, rnBuffers, rootGroup, rnMaterials);
    this._setupSkeleton(engine, gltfModel, rnEntities, rnBuffers);
    this._setupHierarchy(gltfModel, rnEntities);
    setupKhrStaticColliders(gltfModel, rnEntities);
    this.yq(gltfModel, rnEntities);
    if (gltfModel.scenes[0].nodes) {
      for (const nodesIndex of gltfModel.scenes[0].nodes) {
        const sg = rnEntities[nodesIndex].getSceneGraph();
        rootGroup.getSceneGraph().addChild(sg);
      }
    }
    if (Is.not.exist(gltfModel.extras)) {
      gltfModel.extras = {};
    }
    gltfModel.extras.rnEntities = rnEntities;
    gltfModel.extras.rnEntitiesByNames = rnEntitiesByNames;
    return rootGroup;
  }
  /**
   * Converts a glTF model to Rhodonite objects asynchronously (with full texture loading)
   * @param gltfModel - The glTF model data to convert
   * @returns Promise resolving to the root group entity containing the converted scene
   */
  static async convertToRhodoniteObject(engine, gltfModel) {
    var _a, _b;
    gltfModel.asset.extras.rnMeshesAtGltMeshIdx = [];
    const rnBuffers = this.wq(gltfModel);
    gltfModel.asset.extras.rnMaterials = {};
    await this.Hq(gltfModel);
    const rnTextures = await this.Jq(engine, gltfModel);
    const rnSamplers = this.Lq(engine, gltfModel);
    await RhodoniteImportExtension.preloadNodeBasedMaterialSupport(gltfModel);
    await this.preloadRaymarchingSupport(gltfModel);
    await this.Iq(engine, gltfModel);
    const rnMaterials = this.vq(engine, gltfModel, rnTextures, rnSamplers);
    const { rnEntities, rnEntitiesByNames } = this.xq(
      engine,
      gltfModel,
      rnBuffers,
      rnMaterials,
      rnTextures,
      rnSamplers
    );
    gltfModel.asset.extras.rnEntities = rnEntities;
    this._setupTransform(gltfModel, rnEntities);
    const rootGroup = this.qq(engine, gltfModel);
    this._setupAnimation(engine, gltfModel, rnEntities, rnBuffers, rootGroup, rnMaterials);
    this._setupSkeleton(engine, gltfModel, rnEntities, rnBuffers);
    this._setupHierarchy(gltfModel, rnEntities);
    await preloadKhrPhysicsSupport(gltfModel);
    setupKhrStaticColliders(gltfModel, rnEntities);
    this.yq(gltfModel, rnEntities);
    rootGroup.tryToSetUniqueName("FileRoot", true);
    rootGroup.tryToSetTag({ tag: "ObjectType", value: "top" });
    if (gltfModel.scenes[0].nodes) {
      for (const nodesIndex of gltfModel.scenes[0].nodes) {
        const sg = rnEntities[nodesIndex].getSceneGraph();
        rootGroup.getSceneGraph().addChild(sg);
      }
    }
    if ((_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions) {
      const options = gltfModel.asset.extras.rnLoaderOptions;
      if ((_b = options == null ? void 0 : options.loaderExtension) == null ? void 0 : _b.loadExtensionInfoAndSetToRootGroup) {
        options.loaderExtension.loadExtensionInfoAndSetToRootGroup(rootGroup, gltfModel);
      }
      if (options == null ? void 0 : options.expression) {
        options.expression.tryToSetTag({
          tag: "gltfModel",
          value: gltfModel
        });
      }
    }
    rootGroup.tryToSetTag({ tag: "rnEntities", value: rnEntities });
    rootGroup.tryToSetTag({ tag: "rnEntitiesByNames", value: rnEntitiesByNames });
    rootGroup.tryToSetTag({ tag: "gltfModel", value: gltfModel });
    if (Is.not.exist(gltfModel.extras)) {
      gltfModel.extras = {};
    }
    gltfModel.extras.rnEntities = rnEntities;
    gltfModel.extras.rnEntitiesByNames = rnEntitiesByNames;
    RhodoniteImportExtension.importEffect(rootGroup.engine, gltfModel, rootGroup);
    RhodoniteImportExtension.importBillboard(gltfModel, rnEntities);
    if (Is.exist(gltfModel.extensionsUsed)) {
      if (gltfModel.extensionsUsed.indexOf("VRMC_vrm") > 0) {
      }
    }
    return rootGroup;
  }
  /**
   * Creates Rhodonite buffers from glTF buffer data
   * @param gltfModel - The glTF model containing buffer data
   * @returns Array of Rhodonite Buffer objects
   */
  static wq(gltfModel) {
    var _a;
    const rnBuffers = [];
    for (const buffer of (_a = gltfModel.buffers) != null ? _a : []) {
      const rnBuffer = new Buffer({
        byteLength: buffer.byteLength,
        buffer: buffer.buffer,
        name: `gltf2Buffer_0_(${buffer.uri})`,
        byteAlign: 4,
        bufferUsage: BufferUse.CPUGeneric,
        indexOfTheBufferUsage: 0
      });
      rnBuffers.push(rnBuffer);
    }
    return rnBuffers;
  }
  /**
   * Sets up transform properties for entities from glTF node data
   * @param gltfModel - The glTF model data
   * @param groups - Array of scene graph entities to apply transforms to
   */
  static _setupTransform(gltfModel, groups) {
    for (const node_i in gltfModel.nodes) {
      const group = groups[node_i];
      const nodeJson = gltfModel.nodes[node_i];
      const groupTransform = group.getTransform();
      if (nodeJson.translation) {
        groupTransform.localPosition = Vector3.fromCopyArray([
          nodeJson.translation[0],
          nodeJson.translation[1],
          nodeJson.translation[2]
        ]);
      }
      if (nodeJson.scale) {
        groupTransform.localScale = Vector3.fromCopyArray([nodeJson.scale[0], nodeJson.scale[1], nodeJson.scale[2]]);
      }
      if (nodeJson.rotation) {
        groupTransform.localRotation = Quaternion.fromCopy4(
          nodeJson.rotation[0],
          nodeJson.rotation[1],
          nodeJson.rotation[2],
          nodeJson.rotation[3]
        );
      }
      if (nodeJson.matrix) {
        groupTransform.localMatrix = Matrix44.fromCopyArrayColumnMajor(nodeJson.matrix);
      }
    }
  }
  /**
   * Sets up the hierarchy relationships between entities based on glTF node structure
   * @param gltfModel - The glTF model data
   * @param rnEntities - Array of Rhodonite entities to organize in hierarchy
   */
  static _setupHierarchy(gltfModel, rnEntities) {
    const groupSceneComponents = rnEntities.map((group) => {
      return group.getSceneGraph();
    });
    for (const node_i in gltfModel.nodes) {
      const parentNode_i = Number.parseInt(node_i, 10);
      const glTF2ParentNode = gltfModel.nodes[parentNode_i];
      if (Is.exist(glTF2ParentNode.children)) {
        const rnParentSceneGraphComponent = groupSceneComponents[parentNode_i];
        for (const childNode_i of glTF2ParentNode.children) {
          const rnChildSceneGraphComponent = groupSceneComponents[childNode_i];
          rnParentSceneGraphComponent.addChild(rnChildSceneGraphComponent);
        }
      }
    }
  }
  static yq(gltfModel, rnEntities) {
    var _a, _b, _c;
    const visitedNodeIndices = /* @__PURE__ */ new Set();
    const sceneRootNodeIndices = (_c = (_b = (_a = gltfModel.scenes) == null ? void 0 : _a[0]) == null ? void 0 : _b.nodes) != null ? _c : [];
    for (const nodeIndex of sceneRootNodeIndices) {
      this.rq(gltfModel, rnEntities, nodeIndex, true, visitedNodeIndices);
    }
    for (const nodeIndexString in gltfModel.nodes) {
      const nodeIndex = Number.parseInt(nodeIndexString, 10);
      if (!visitedNodeIndices.has(nodeIndex)) {
        this.rq(gltfModel, rnEntities, nodeIndex, true, visitedNodeIndices);
      }
    }
  }
  static rq(gltfModel, rnEntities, nodeIndex, parentVisible, visitedNodeIndices) {
    var _a, _b;
    if (visitedNodeIndices.has(nodeIndex)) {
      return;
    }
    visitedNodeIndices.add(nodeIndex);
    const node = gltfModel.nodes[nodeIndex];
    const entity = rnEntities[nodeIndex];
    if (Is.not.exist(node) || Is.not.exist(entity)) {
      return;
    }
    const localVisible = this.Mq(node);
    entity.tryToSetTag({ tag: TagKhrNodeVisibilityVisible, value: localVisible });
    if (Is.exist((_a = node.extensions) == null ? void 0 : _a.KHR_node_visibility)) {
      entity.tryToSetTag({ tag: TagKhrNodeVisibilityEnabled, value: true });
    }
    entity.getSceneGraph().isVisible = parentVisible && localVisible;
    for (const childNodeIndex of (_b = node.children) != null ? _b : []) {
      this.rq(
        gltfModel,
        rnEntities,
        childNodeIndex,
        parentVisible && localVisible,
        visitedNodeIndices
      );
    }
  }
  static Mq(node) {
    var _a, _b;
    const extension = (_a = node.extensions) == null ? void 0 : _a.KHR_node_visibility;
    return (_b = extension == null ? void 0 : extension.visible) != null ? _b : true;
  }
  /**
   * Sets up animation data from glTF animations
   * @param gltfModel - The glTF model data
   * @param rnEntities - Array of Rhodonite entities
   * @param rnBuffers - Array of Rhodonite buffers
   * @param rootGroup - The root group entity
   * @param rnMaterials - Array of Rhodonite materials
   * @internal
   */
  static _setupAnimation(engine, gltfModel, rnEntities, rnBuffers, rootGroup, rnMaterials) {
    var _a;
    if (gltfModel.animations == null || gltfModel.animations.length === 0) {
      return;
    }
    rootGroup.engine.entityRepository.addComponentToEntity(AnimationStateComponent, rootGroup);
    for (const animation of gltfModel.animations) {
      for (const sampler of animation.samplers) {
        this._readBinaryFromAccessorAndSetItToAccessorExtras(engine, sampler.inputObject, rnBuffers);
        this._readBinaryFromAccessorAndSetItToAccessorExtras(engine, sampler.outputObject, rnBuffers);
      }
    }
    for (const animation of gltfModel.animations) {
      for (const channel of animation.channels) {
        if (Is.exist(channel.samplerObject)) {
          const samplerObject = channel.samplerObject;
          const animInputArray = samplerObject.inputObject.extras.typedDataArray;
          const animOutputArray = samplerObject.outputObject.extras.typedDataArray;
          const interpolation = (_a = samplerObject.interpolation) != null ? _a : "LINEAR";
          let animationAttributeType = "undefined";
          if (channel.target.path === "translation") {
            animationAttributeType = "translate";
          } else if (channel.target.path === "rotation") {
            animationAttributeType = "quaternion";
          } else if (channel.target.path === "pointer") {
            animationAttributeType = "material/";
          } else {
            animationAttributeType = channel.target.path;
          }
          if (channel.target.path === "pointer") {
            _ModelConverter.Nq(
              rnEntities,
              channel,
              samplerObject,
              animation,
              animInputArray,
              animOutputArray,
              interpolation,
              animationAttributeType,
              rnMaterials,
              gltfModel
            );
          } else {
            _ModelConverter.Oq(
              rnEntities,
              channel,
              samplerObject,
              animation,
              animInputArray,
              animOutputArray,
              interpolation,
              animationAttributeType
            );
          }
        }
      }
    }
  }
  /**
   * Sets up pointer-based animation for materials, nodes, lights, and cameras
   * @param rnEntities - Array of Rhodonite entities
   * @param channel - Animation channel data
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   * @param rnMaterials - Array of Rhodonite materials
   * @param gltfModel - The glTF model data
   */
  static Nq(rnEntities, channel, samplerObject, animation, animInputArray, animOutputArray, interpolation, animationAttributeType, rnMaterials, gltfModel) {
    const pointer = channel.target.extensions.KHR_animation_pointer.pointer;
    const matchNodes = pointer.match(/^\/nodes\/([0-9]+)\//);
    const matchMaterials = pointer.match(/^\/materials\/([0-9]+)\//);
    const matchLights = pointer.match(/^\/extensions\/KHR_lights_punctual\/lights\/([0-9]+)\//);
    const matchCameras = pointer.match(/^\/cameras\/([0-9]+)\//);
    if (matchMaterials) {
      _ModelConverter.Pq(
        matchMaterials,
        rnMaterials,
        pointer,
        samplerObject,
        animation,
        animInputArray,
        animOutputArray,
        interpolation,
        animationAttributeType
      );
    } else if (matchNodes) {
      _ModelConverter.Qq(
        matchNodes,
        rnEntities,
        pointer,
        samplerObject,
        animation,
        animInputArray,
        animOutputArray,
        interpolation,
        animationAttributeType
      );
    } else if (matchLights) {
      _ModelConverter.Rq(
        matchLights,
        rnEntities,
        pointer,
        samplerObject,
        animation,
        animInputArray,
        animOutputArray,
        interpolation,
        animationAttributeType,
        gltfModel
      );
    } else if (matchCameras) {
      _ModelConverter.Sq(
        matchCameras,
        rnEntities,
        pointer,
        samplerObject,
        animation,
        animInputArray,
        animOutputArray,
        interpolation,
        animationAttributeType,
        gltfModel
      );
    } else {
      Logger.default.info("Not Supported Animation Pointer Type");
    }
  }
  /**
   * Sets up pointer animation for camera properties
   * @param match - Regex match result containing camera index
   * @param rnEntities - Array of Rhodonite entities
   * @param pointer - Animation pointer string
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   * @param gltfModel - The glTF model data
   */
  static Sq(match, rnEntities, pointer, samplerObject, animation, animInputArray, animOutputArray, interpolation, _animationAttributeType, gltfModel) {
    const cameraIndex = Number.parseInt(match[1], 10);
    const nodes = gltfModel.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.camera === cameraIndex) {
        const rnEntity = rnEntities[i];
        const cameraComponent = rnEntity.tryToGetCamera();
        if (Is.not.exist(cameraComponent)) {
          throw new Error(`CameraComponent not found: ${pointer}`);
        }
        const outputComponentN = samplerObject.outputObject.extras.componentN;
        const animationSamplers = /* @__PURE__ */ new Map();
        const trackName = Is.exist(animation.name) ? animation.name : "Untitled_Animation";
        const animationSampler = {
          input: animInputArray,
          output: animOutputArray,
          outputComponentN,
          interpolationMethod: AnimationInterpolation.fromString(interpolation)
        };
        animationSamplers.set(trackName, animationSampler);
        let animatedValue;
        if (outputComponentN === 1) {
          animatedValue = new AnimatedScalar(animationSamplers, trackName);
        } else if (outputComponentN === 2) {
          animatedValue = new AnimatedVector2(animationSamplers, trackName);
        } else if (outputComponentN === 3) {
          animatedValue = new AnimatedVector3(animationSamplers, trackName);
        } else if (outputComponentN === 4) {
          animatedValue = new AnimatedVector4(animationSamplers, trackName);
        } else {
          throw new Error(`Unsupported component number: ${outputComponentN}`);
        }
        let animationComponent = rnEntity.tryToGetAnimation();
        if (Is.not.exist(animationComponent)) {
          const newRnEntity = rnEntity.engine.entityRepository.addComponentToEntity(AnimationComponent, rnEntity);
          animationComponent = newRnEntity.getAnimation();
        }
        if (pointer.includes("znear")) {
          animationComponent.setAnimation("camera_znear", animatedValue);
        } else if (pointer.includes("zfar")) {
          animationComponent.setAnimation("camera_zfar", animatedValue);
        } else if (pointer.includes("yfov")) {
          animationComponent.setAnimation("camera_fovy", animatedValue);
        } else if (pointer.includes("xmag")) {
          animationComponent.setAnimation("camera_xmag", animatedValue);
        } else if (pointer.includes("ymag")) {
          animationComponent.setAnimation("camera_ymag", animatedValue);
        }
      }
    }
  }
  /**
   * Sets up pointer animation for light properties
   * @param match - Regex match result containing light index
   * @param rnEntities - Array of Rhodonite entities
   * @param pointer - Animation pointer string
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   * @param gltfModel - The glTF model data
   */
  static Rq(match, rnEntities, pointer, samplerObject, animation, animInputArray, animOutputArray, interpolation, _animationAttributeType, gltfModel) {
    var _a;
    const lightIndex = Number.parseInt(match[1], 10);
    const nodes = gltfModel.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if ((_a = node.extensions) == null ? void 0 : _a.KHR_lights_punctual) {
        const lightIdx = node.extensions.KHR_lights_punctual.lightIndex;
        if (lightIdx === lightIndex) {
          const rnEntity = rnEntities[i];
          const lightComponent = rnEntity.tryToGetLight();
          if (Is.not.exist(lightComponent)) {
            throw new Error(`LightComponent not found: ${pointer}`);
          }
          const outputComponentN = samplerObject.outputObject.extras.componentN;
          const animationSamplers = /* @__PURE__ */ new Map();
          const trackName = Is.exist(animation.name) ? animation.name : "Untitled_Animation";
          const animationSampler = {
            input: animInputArray,
            output: animOutputArray,
            outputComponentN,
            interpolationMethod: AnimationInterpolation.fromString(interpolation)
          };
          animationSamplers.set(trackName, animationSampler);
          let animatedValue;
          if (outputComponentN === 1) {
            animatedValue = new AnimatedScalar(animationSamplers, trackName);
          } else if (outputComponentN === 2) {
            animatedValue = new AnimatedVector2(animationSamplers, trackName);
          } else if (outputComponentN === 3) {
            animatedValue = new AnimatedVector3(animationSamplers, trackName);
          } else if (outputComponentN === 4) {
            animatedValue = new AnimatedVector4(animationSamplers, trackName);
          } else {
            throw new Error(`Unsupported component number: ${outputComponentN}`);
          }
          let animationComponent = rnEntity.tryToGetAnimation();
          if (Is.not.exist(animationComponent)) {
            const newRnEntity = rnEntity.engine.entityRepository.addComponentToEntity(AnimationComponent, rnEntity);
            animationComponent = newRnEntity.getAnimation();
          }
          if (pointer.includes("color")) {
            animationComponent.setAnimation("light_color", animatedValue);
          } else if (pointer.includes("intensity")) {
            animationComponent.setAnimation("light_intensity", animatedValue);
          } else if (pointer.includes("range")) {
            animationComponent.setAnimation("light_range", animatedValue);
          } else if (pointer.includes("spot/innerConeAngle")) {
            animationComponent.setAnimation("light_spot_innerConeAngle", animatedValue);
          } else if (pointer.includes("spot/outerConeAngle")) {
            animationComponent.setAnimation("light_spot_outerConeAngle", animatedValue);
          }
        }
      }
    }
  }
  /**
   * Sets up pointer animation for node properties (transform, weights)
   * @param match - Regex match result containing node index
   * @param rnEntities - Array of Rhodonite entities
   * @param pointer - Animation pointer string
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   */
  static Qq(match, rnEntities, pointer, samplerObject, animation, animInputArray, animOutputArray, interpolation, _animationAttributeType) {
    const nodeIndex = Number.parseInt(match[1], 10);
    const rnEntity = rnEntities[nodeIndex];
    if (Is.not.exist(rnEntity)) {
      throw new Error(`Node not found: ${pointer}`);
    }
    let outputComponentN = samplerObject.outputObject.extras.componentN;
    if (pointer.includes("weights")) {
      const blendShapeComponent = rnEntity.tryToGetBlendShape();
      if (Is.exist(blendShapeComponent)) {
        outputComponentN = blendShapeComponent.weights.length;
      } else {
        throw new Error(`BlendShapeComponent not found: ${pointer}`);
      }
    }
    const animationSamplers = /* @__PURE__ */ new Map();
    const trackName = Is.exist(animation.name) ? animation.name : "Untitled_Animation";
    const animationSampler = {
      input: animInputArray,
      output: animOutputArray,
      outputComponentN,
      interpolationMethod: AnimationInterpolation.fromString(interpolation)
    };
    animationSamplers.set(trackName, animationSampler);
    let animatedValue;
    if (pointer.includes("weights")) {
      animatedValue = new AnimatedVectorN(animationSamplers, trackName);
    } else if (outputComponentN === 1) {
      animatedValue = new AnimatedScalar(animationSamplers, trackName);
    } else if (outputComponentN === 2) {
      animatedValue = new AnimatedVector2(animationSamplers, trackName);
    } else if (outputComponentN === 3) {
      animatedValue = new AnimatedVector3(animationSamplers, trackName);
    } else if (outputComponentN === 4) {
      animatedValue = new AnimatedVector4(animationSamplers, trackName);
    } else {
      throw new Error(`Unsupported component number: ${outputComponentN}`);
    }
    let animationComponent = rnEntity.tryToGetAnimation();
    if (Is.not.exist(animationComponent)) {
      const newRnEntity = rnEntity.engine.entityRepository.addComponentToEntity(AnimationComponent, rnEntity);
      animationComponent = newRnEntity.getAnimation();
    }
    if (pointer.includes("rotation")) {
      animationComponent.setAnimation("quaternion", animatedValue);
    } else if (pointer.includes("translation")) {
      animationComponent.setAnimation("translate", animatedValue);
    } else if (pointer.includes("scale")) {
      animationComponent.setAnimation("scale", animatedValue);
    } else if (pointer.includes("weights")) {
      animationComponent.setAnimation("weights", animatedValue);
    } else if (pointer.includes("KHR_node_visibility/visible")) {
      rnEntity.tryToSetTag({ tag: TagKhrNodeVisibilityEnabled, value: true });
      animationComponent.setAnimation("visibility", animatedValue);
    }
  }
  /**
   * Sets up pointer animation for material properties
   * @param match - Regex match result containing material index
   * @param rnMaterials - Array of Rhodonite materials
   * @param pointer - Animation pointer string
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   */
  static Pq(match, rnMaterials, pointer, samplerObject, animation, animInputArray, animOutputArray, interpolation, _animationAttributeType) {
    const materialIndex = Number.parseInt(match[1], 10);
    const material = rnMaterials[materialIndex];
    if (Is.not.exist(material)) {
      throw new Error(`Material not found: ${pointer}`);
    }
    const outputComponentN = samplerObject.outputObject.extras.componentN;
    const animationSamplers = /* @__PURE__ */ new Map();
    const trackName = Is.exist(animation.name) ? animation.name : "Untitled_Animation";
    const animationSampler = {
      input: animInputArray,
      output: animOutputArray,
      outputComponentN,
      interpolationMethod: AnimationInterpolation.fromString(interpolation)
    };
    animationSamplers.set(trackName, animationSampler);
    let animatedValue;
    if (outputComponentN === 1) {
      animatedValue = new AnimatedScalar(animationSamplers, trackName);
    } else if (outputComponentN === 2) {
      animatedValue = new AnimatedVector2(animationSamplers, trackName);
    } else if (outputComponentN === 3) {
      animatedValue = new AnimatedVector3(animationSamplers, trackName);
    } else if (outputComponentN === 4) {
      animatedValue = new AnimatedVector4(animationSamplers, trackName);
    } else {
      throw new Error(`Unsupported component number: ${outputComponentN}`);
    }
    const shaderSemanticName = this.Tq(material, pointer.slice(match[0].length - 1));
    if (shaderSemanticName == null) {
      return;
    }
    bindAnimatedValue(material, shaderSemanticName, animatedValue);
    const primitives = material.getBelongPrimitives();
    for (const primitive of primitives.values()) {
      if (Is.exist(primitive.mesh)) {
        const mesh = primitive.mesh;
        const meshEntities = mesh.meshEntitiesInner;
        for (const rnEntity of meshEntities) {
          let animationComponent = rnEntity.tryToGetAnimation();
          if (Is.not.exist(animationComponent)) {
            const newRnEntity = rnEntity.engine.entityRepository.addComponentToEntity(AnimationComponent, rnEntity);
            animationComponent = newRnEntity.getAnimation();
          }
          animationComponent.setAnimation(`material/${shaderSemanticName}`, animatedValue);
        }
      }
    }
  }
  /**
   * Returns the parameter a KHR_animation_pointer animates in a material.
   * @param material - The material
   * @param pointer - The pointer relative to the material, e.g. `/pbrMetallicRoughness/baseColorFactor`
   * @returns The parameter name, or undefined when the pointer targets a property that cannot be animated
   */
  static Tq(material, pointer) {
    const bindings = getGltfMaterialBindingsOf(material);
    const binding = bindings.byPointer(pointer);
    if (binding != null) {
      if (!binding.animatable) {
        Logger.default.warn(`KHR_animation_pointer: the material property '${pointer}' cannot be animated.`);
        return void 0;
      }
      return binding.param;
    }
    const transform = pointer.match(/\/([^/]+)\/extensions\/KHR_texture_transform\/(offset|scale|rotation)$/);
    const name = transform != null ? `${transform[1]}Transform${transform[2].charAt(0).toUpperCase()}${transform[2].slice(1)}` : pointer.split("/").pop();
    const other = bindings.byParam(name);
    if (other != null) {
      Logger.default.warn(
        `KHR_animation_pointer: the material property '${pointer}' is not supported ('${name}' is bound to '${other.pointer}').`
      );
      return void 0;
    }
    return name;
  }
  /**
   * Sets up standard animation (non-pointer based) for transform properties
   * @param rnEntities - Array of Rhodonite entities
   * @param channel - Animation channel data
   * @param samplerObject - Animation sampler object
   * @param animation - Animation data
   * @param animInputArray - Input time values
   * @param animOutputArray - Output animation values
   * @param interpolation - Interpolation method
   * @param animationAttributeType - Type of animation attribute
   */
  static Oq(rnEntities, channel, samplerObject, animation, animInputArray, animOutputArray, interpolation, animationAttributeType) {
    const rnEntity = rnEntities[channel.target.node];
    if (Is.exist(rnEntity)) {
      let animationComponent = rnEntity.tryToGetAnimation();
      if (Is.not.exist(animationComponent)) {
        const newRnEntity = rnEntity.engine.entityRepository.addComponentToEntity(AnimationComponent, rnEntity);
        animationComponent = newRnEntity.getAnimation();
      }
      if (Is.exist(animationComponent)) {
        const outputComponentN = samplerObject.outputObject.extras.componentN;
        const animationSamplers = /* @__PURE__ */ new Map();
        const trackName = Is.exist(animation.name) ? animation.name : "Untitled_Animation";
        const animationSampler = {
          input: animInputArray,
          output: animOutputArray,
          outputComponentN,
          interpolationMethod: AnimationInterpolation.fromString(interpolation)
        };
        animationSamplers.set(trackName, animationSampler);
        if (animationAttributeType === "translate") {
          const newAnimatedValue = new AnimatedVector3(animationSamplers, trackName);
          animationComponent.setAnimation(animationAttributeType, newAnimatedValue);
        } else if (animationAttributeType === "quaternion") {
          const newAnimatedValue = new AnimatedQuaternion(animationSamplers, trackName);
          animationComponent.setAnimation(animationAttributeType, newAnimatedValue);
        } else if (animationAttributeType === "scale") {
          const newAnimatedValue = new AnimatedVector3(animationSamplers, trackName);
          animationComponent.setAnimation(animationAttributeType, newAnimatedValue);
        } else {
          const newAnimatedValue = new AnimatedVectorN(animationSamplers, trackName);
          animationComponent.setAnimation(animationAttributeType, newAnimatedValue);
        }
      }
    }
  }
  /**
   * Sets up skeletal animation and joint hierarchies from glTF skin data
   * @param gltfModel - The glTF model data
   * @param rnEntities - Array of Rhodonite entities
   * @param rnBuffers - Array of Rhodonite buffers
   */
  static _setupSkeleton(engine, gltfModel, rnEntities, rnBuffers) {
    var _a, _b;
    if (gltfModel.skins == null) {
      return;
    }
    const forcedBoneDataType = (_b = (_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions) == null ? void 0 : _b.boneDataType;
    for (const node_i in gltfModel.nodes) {
      const node = gltfModel.nodes[node_i];
      const _sg = rnEntities[node_i].getSceneGraph();
      let skeletalComponent;
      if (Is.exist(node.skinObject)) {
        const rnEntity = rnEntities[node_i];
        const newRnEntity = engine.entityRepository.addComponentToEntity(SkeletalComponent, rnEntity);
        skeletalComponent = newRnEntity.getSkeletal();
        const inverseBindMatAccessor = node.skinObject.inverseBindMatricesObject;
        const rnAccessorOfInverseBindMat = Is.exist(inverseBindMatAccessor) ? this.mq(engine, inverseBindMatAccessor, rnBuffers) : void 0;
        if (forcedBoneDataType != null) {
          skeletalComponent.setBoneDataType(forcedBoneDataType);
        } else {
          const isAutoSelected = true;
          skeletalComponent.setBoneDataType(
            detectBoneDataTypeForSkin(
              gltfModel,
              node.skinObject,
              Number(node_i),
              rnAccessorOfInverseBindMat == null ? void 0 : rnAccessorOfInverseBindMat.getTypedArray()
            ),
            isAutoSelected
          );
        }
        if (Is.exist(node.skinObject.bindShapeMatrix)) {
          skeletalComponent._bindShapeMatrix = Matrix44.fromCopyArrayColumnMajor(node.skinObject.bindShapeMatrix);
        }
        for (const joint_i of node.skinObject.joints) {
          const sg = rnEntities[joint_i].getSceneGraph();
          sg.jointIndex = joint_i;
        }
        const joints = node.skinObject.joints.map((i) => rnEntities[i].getSceneGraph());
        skeletalComponent.setJoints(joints);
        const skeletonRoot = Is.exist(node.skinObject.skeleton) ? rnEntities[node.skinObject.skeleton].getSceneGraph() : this.Uq(joints);
        skeletalComponent.topOfJointsHierarchy = skeletonRoot != null ? skeletonRoot : joints[0];
        if (skeletonRoot != null) {
          skeletonRoot.isRootJoint = true;
        }
        if (Is.exist(rnAccessorOfInverseBindMat)) {
          skeletalComponent.setInverseBindMatricesAccessor(rnAccessorOfInverseBindMat);
        }
      }
    }
  }
  /**
   * Returns the lowest common ancestor of the given joints in the scene graph.
   * glTF's `skin.skeleton` is optional; when it is omitted, the common root of the
   * joints is the root of the skin's joint hierarchy.
   */
  static Uq(joints) {
    if (joints.length === 0) {
      return void 0;
    }
    const ancestorChain = /* @__PURE__ */ new Set();
    let current = joints[0];
    while (current != null) {
      ancestorChain.add(current);
      current = current.parent;
    }
    let common = joints[0];
    for (let i = 1; i < joints.length; i++) {
      let node = joints[i];
      while (node != null && !ancestorChain.has(node)) {
        node = node.parent;
      }
      if (node == null) {
        return void 0;
      }
      if (node !== common) {
        common = node;
        ancestorChain.clear();
        let ancestor = common;
        while (ancestor != null) {
          ancestorChain.add(ancestor);
          ancestor = ancestor.parent;
        }
      }
    }
    return common;
  }
  /**
   * Generates smooth vertex normals for primitives that have no NORMAL attribute.
   * glTF requires implementations to calculate normals when they are absent; without
   * them lit materials receive a zero normal and shade incorrectly (black or NaN).
   */
  static Vq(engine, primitive, indicesAccessor) {
    if (Is.exist(primitive.getAttribute(VertexAttribute.Normal.XYZ))) {
      return;
    }
    const mode = primitive.primitiveMode;
    if (mode !== PrimitiveMode.Triangles && mode !== PrimitiveMode.TriangleStrip && mode !== PrimitiveMode.TriangleFan) {
      return;
    }
    const positionAccessor = primitive.getAttribute(VertexAttribute.Position.XYZ);
    if (!Is.exist(positionAccessor)) {
      return;
    }
    const vertexCount = positionAccessor.elementCount;
    if (vertexCount === 0) {
      return;
    }
    const normals = new Float32Array(vertexCount * 3);
    const indexCount = indicesAccessor != null ? indicesAccessor.elementCount : vertexCount;
    const getVertexIndex = (i) => indicesAccessor != null ? indicesAccessor.getScalar(i, {}) : i;
    const accumulateTriangle = (ia, ib, ic) => {
      const a = positionAccessor.getVec3(ia, {});
      const b = positionAccessor.getVec3(ib, {});
      const c = positionAccessor.getVec3(ic, {});
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const acx = c.x - a.x;
      const acy = c.y - a.y;
      const acz = c.z - a.z;
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      for (const index of [ia, ib, ic]) {
        normals[index * 3] += nx;
        normals[index * 3 + 1] += ny;
        normals[index * 3 + 2] += nz;
      }
    };
    if (mode === PrimitiveMode.Triangles) {
      for (let i = 0; i + 2 < indexCount; i += 3) {
        accumulateTriangle(getVertexIndex(i), getVertexIndex(i + 1), getVertexIndex(i + 2));
      }
    } else if (mode === PrimitiveMode.TriangleStrip) {
      for (let i = 0; i + 2 < indexCount; i++) {
        if (i % 2 === 0) {
          accumulateTriangle(getVertexIndex(i), getVertexIndex(i + 1), getVertexIndex(i + 2));
        } else {
          accumulateTriangle(getVertexIndex(i + 1), getVertexIndex(i), getVertexIndex(i + 2));
        }
      }
    } else {
      for (let i = 1; i + 1 < indexCount; i++) {
        accumulateTriangle(getVertexIndex(0), getVertexIndex(i), getVertexIndex(i + 1));
      }
    }
    const byteLength = vertexCount * 3 * 4;
    const buffer = engine.memoryManager.createBufferOnDemand(BufferUse.CPUGeneric, byteLength, 4);
    const bufferView = buffer.takeBufferView({ byteLengthToNeed: byteLength, byteStride: 0 }).unwrapForce();
    const normalAccessor = bufferView.takeAccessor({
      compositionType: CompositionType.Vec3,
      componentType: ComponentType.Float,
      count: vertexCount
    }).unwrapForce();
    for (let i = 0; i < vertexCount; i++) {
      let x = normals[i * 3];
      let y = normals[i * 3 + 1];
      let z = normals[i * 3 + 2];
      const length = Math.hypot(x, y, z);
      if (length > 0) {
        x /= length;
        y /= length;
        z /= length;
      } else {
        x = 0;
        y = 1;
        z = 0;
      }
      normalAccessor.setVec3(i, x, y, z, {});
    }
    primitive.setVertexAttribute(normalAccessor, VertexAttribute.Normal.XYZ);
  }
  /**
   * Sets up all objects (meshes, cameras, lights, groups) from glTF nodes
   * @param gltfModel - The glTF model data
   * @param rnBuffers - Array of Rhodonite buffers
   * @param rnMaterials - Array of Rhodonite materials
   * @param rnTextures - Array of Rhodonite textures
   * @param rnSamplers - Array of Rhodonite samplers
   * @returns Object containing arrays of entities and entities by name
   */
  static xq(engine, gltfModel, rnBuffers, rnMaterials, rnTextures, rnSamplers) {
    var _a, _b, _c, _d, _e, _f, _g;
    const rnEntities = [];
    const rnEntitiesByNames = /* @__PURE__ */ new Map();
    for (const node_i in gltfModel.nodes) {
      const node = gltfModel.nodes[Number.parseInt(node_i, 10)];
      let entity;
      if (node.mesh != null) {
        const meshIdx = node.mesh;
        const meshEntity = this.Wq(
          engine,
          node.meshObject,
          meshIdx,
          rnBuffers,
          gltfModel,
          rnMaterials,
          rnTextures,
          rnSamplers
        );
        if (node.name) {
          meshEntity.tryToSetUniqueName(node.name, true);
        }
        if ((_a = node.meshObject) == null ? void 0 : _a.name) {
          const meshComponent = meshEntity.getComponent(MeshComponent);
          meshComponent.tryToSetUniqueName(node.meshObject.name, true);
        }
        entity = meshEntity;
      } else if (node.cameraObject != null) {
        const cameraEntity = this.Xq(engine, node.cameraObject, gltfModel);
        let entityWithOptionalLight = cameraEntity;
        if (((_b = node.extensions) == null ? void 0 : _b.KHR_lights_punctual) != null) {
          const lightEntity = engine.entityRepository.addComponentToEntity(
            LightComponent,
            cameraEntity
          );
          this.zq(lightEntity.getLight(), node.extensions.KHR_lights_punctual.light);
          lightEntity.getCamera().isSyncToLight = true;
          entityWithOptionalLight = lightEntity;
        } else if (this.nq(node) != null) {
          const lightEntity = engine.entityRepository.addComponentToEntity(
            LightComponent,
            cameraEntity
          );
          this.Aq(lightEntity.getLight(), this.nq(node));
          lightEntity.getCamera().isSyncToLight = true;
          entityWithOptionalLight = lightEntity;
        }
        if (node.name) {
          entityWithOptionalLight.tryToSetUniqueName(node.name, true);
        }
        entity = entityWithOptionalLight;
      } else if ((_c = node.extensions) == null ? void 0 : _c.KHR_lights_punctual) {
        const lightEntity = this.Yq(engine, node.extensions.KHR_lights_punctual.light, gltfModel);
        entity = lightEntity;
      } else if (this.nq(node) != null) {
        const lightEntity = this.Zq(engine, this.nq(node), gltfModel);
        if (node.name) {
          lightEntity.tryToSetUniqueName(node.name, true);
        }
        entity = lightEntity;
      } else {
        const group = this.qq(engine, gltfModel);
        if (node.name) {
          group.tryToSetUniqueName(node.name, true);
        }
        entity = group;
      }
      const raymarchingExtension = (_d = node.extensions) == null ? void 0 : _d.RHODONITE_raymarching;
      if (raymarchingExtension != null && entity.tryToGetRaymarching() == null) {
        const RaymarchingComponent = raymarchingComponentClass;
        if (RaymarchingComponent == null) {
          Logger.default.warn(
            "RHODONITE_raymarching: Raymarching support is not loaded. Import the model through the asynchronous ModelConverter.convertToRhodoniteObject(), or await ModelConverter.preloadRaymarchingSupport() first."
          );
        } else {
          const raymarchingEntity = engine.entityRepository.addComponentToEntity(
            RaymarchingComponent,
            entity
          );
          const raymarchingComponent = raymarchingEntity.getRaymarching();
          if (raymarchingExtension.graph != null) {
            raymarchingComponent.rrnJson = raymarchingExtension.graph;
          } else if (raymarchingExtension.sdfShapeType != null) {
            raymarchingComponent.sdfShapeType = SdfShapeType.from(raymarchingExtension.sdfShapeType);
          }
          if (raymarchingExtension.isPickable != null) {
            raymarchingComponent.isPickable = raymarchingExtension.isPickable;
          }
          if (raymarchingExtension.castShadow != null) {
            raymarchingComponent.castShadow = raymarchingExtension.castShadow;
          }
          entity = raymarchingEntity;
        }
      }
      if (this._q(node, gltfModel)) {
        let weights = [];
        if (node.weights) {
          weights = node.weights;
        } else if ((_e = node.meshObject) == null ? void 0 : _e.weights) {
          weights = node.meshObject.weights;
        } else {
          let targetNum = 0;
          for (const primitive of node.meshObject.primitives) {
            if (Is.exist(primitive.targets)) {
              if (primitive.targets.length > targetNum) {
                targetNum = primitive.targets.length;
              }
            }
          }
          weights = new Array(targetNum).fill(0);
        }
        entity = entity.engine.entityRepository.addComponentToEntity(BlendShapeComponent, entity);
        const blendShapeComponent = entity.getBlendShape();
        blendShapeComponent.weights = weights;
        if ((_g = (_f = node.meshObject) == null ? void 0 : _f.primitives[0].extras) == null ? void 0 : _g.targetNames) {
          blendShapeComponent.targetNames = node.meshObject.primitives[0].extras.targetNames;
        }
      }
      entity.tryToSetTag({ tag: TagGltf2NodeIndex, value: node_i });
      rnEntities.push(entity);
      rnEntitiesByNames.set(node.name, entity);
    }
    return { rnEntities, rnEntitiesByNames };
  }
  /**
   * Checks if a node has morphing (blend shape) capabilities
   * @param node - The glTF node to check
   * @param gltfModel - The glTF model data
   * @returns True if the node supports morphing
   */
  static _q(node, gltfModel) {
    var _a, _b, _c;
    const argument = (_b = (_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions) == null ? void 0 : _b.defaultMaterialHelperArgumentArray[0];
    if ((argument == null ? void 0 : argument.isMorphing) === false) {
      return false;
    }
    return ((_c = node.meshObject) == null ? void 0 : _c.primitives[0].targets) != null;
  }
  /**
   * Sets up a light entity from glTF light data
   * @param light - The glTF light data
   * @param gltfModel - The glTF model data
   * @returns Configured light entity
   */
  static Yq(engine, light, gltfModel) {
    const lightEntity = this.uq(engine, gltfModel);
    const lightComponent = lightEntity.getComponent(LightComponent);
    this.zq(lightComponent, light);
    if (lightComponent.castShadow) {
      attachLightShadowCamera(engine, lightEntity);
    }
    return lightEntity;
  }
  /**
   * Returns the ambient light stored in the Rhodonite extras of a node by Gltf2Exporter, if any.
   * KHR_lights_punctual has no ambient light type, so ambient lights are stored there.
   * @param node - The glTF node
   */
  static nq(node) {
    var _a;
    const rhodoniteExtras = (_a = node.extras) == null ? void 0 : _a.rhodonite;
    const ambientLight = rhodoniteExtras == null ? void 0 : rhodoniteExtras.ambientLight;
    if (ambientLight == null || typeof ambientLight !== "object") {
      return void 0;
    }
    return ambientLight;
  }
  /**
   * Creates an ambient light entity from the Rhodonite extras of a node.
   * @param engine - The engine instance
   * @param ambientLight - The ambient light data stored by Gltf2Exporter
   * @param gltfModel - The glTF model
   */
  static Zq(engine, ambientLight, gltfModel) {
    const lightEntity = this.uq(engine, gltfModel);
    const lightComponent = lightEntity.getComponent(LightComponent);
    this.Aq(lightComponent, ambientLight);
    return lightEntity;
  }
  /**
   * Applies the ambient light data stored by Gltf2Exporter to a LightComponent.
   * @param lightComponent - The component to configure
   * @param ambientLight - The ambient light data
   */
  static Aq(lightComponent, ambientLight) {
    lightComponent.type = LightType.Ambient;
    const color = ambientLight.color;
    lightComponent.color = Array.isArray(color) && color.length >= 3 && color.every((c) => Number.isFinite(c)) ? Vector3.fromCopyArray3([color[0], color[1], color[2]]) : Vector3.fromCopyArray3([1, 1, 1]);
    lightComponent.intensity = Number.isFinite(ambientLight.intensity) ? ambientLight.intensity : 1;
  }
  /**
   * Applies glTF light data to a LightComponent. This is used for nodes that contain only a
   * light and for nodes that contain both a camera and a light.
   * @param lightComponent - The component to configure
   * @param light - The glTF light data
   */
  static zq(lightComponent, light) {
    var _a, _b, _c;
    if (light.name != null) {
      lightComponent.tryToSetUniqueName(light.name, true);
    }
    lightComponent.type = LightType.fromString(light.type);
    let color = Vector3.fromCopyArray3([1, 1, 1]);
    let intensity = 1;
    if (light.color != null) {
      color = Vector3.fromCopyArray3(light.color);
    }
    if (light.intensity != null) {
      intensity = light.intensity;
    }
    lightComponent.color = color;
    lightComponent.intensity = intensity;
    if (light.range != null) {
      lightComponent.range = light.range;
    }
    if (light.type === "spot") {
      if (((_a = light.spot) == null ? void 0 : _a.innerConeAngle) != null) {
        lightComponent.innerConeAngle = light.spot.innerConeAngle;
      }
      if (((_b = light.spot) == null ? void 0 : _b.outerConeAngle) != null) {
        lightComponent.outerConeAngle = light.spot.outerConeAngle;
      }
    }
    const rhodoniteExtras = (_c = light.extras) == null ? void 0 : _c.rhodonite;
    if (rhodoniteExtras != null) {
      if (rhodoniteExtras.castShadow != null) {
        lightComponent.castShadow = rhodoniteExtras.castShadow;
      }
      if (rhodoniteExtras.pointLightShadowFarPlane != null) {
        lightComponent.pointLightShadowFarPlane = rhodoniteExtras.pointLightShadowFarPlane;
      }
      if (rhodoniteExtras.shadowZNearForSpotLight != null) {
        lightComponent.shadowZNearForSpotLight = rhodoniteExtras.shadowZNearForSpotLight;
      }
    }
  }
  /**
   * Sets up a camera entity from glTF camera data
   * @param camera - The glTF camera data
   * @param gltfModel - The glTF model data
   * @returns Configured camera entity
   */
  static Xq(engine, camera, gltfModel) {
    const cameraEntity = this.Gq(engine, gltfModel);
    const cameraComponent = cameraEntity.getCamera();
    cameraComponent.direction = Vector3.fromCopyArray([0, 0, -1]);
    if (gltfModel.asset && gltfModel.asset.LastSaved_ApplicationVendor) {
      cameraComponent.direction = Vector3.fromCopyArray([1, 0, 0]);
      cameraComponent.directionInner = Vector3.fromCopyArray([1, 0, 0]);
    }
    cameraComponent.up = Vector3.fromCopyArray([0, 1, 0]);
    cameraComponent.type = CameraType.fromString(camera.type);
    if (cameraComponent.type === CameraType.Perspective) {
      cameraComponent.aspect = camera.perspective.aspectRatio ? camera.perspective.aspectRatio : 1;
      cameraComponent.setFovyAndChangeFocalLength(MathUtil.radianToDegree(camera.perspective.yfov));
      cameraComponent.zNear = camera.perspective.znear;
      cameraComponent.zFar = camera.perspective.zfar ? camera.perspective.zfar : 1e5;
      cameraComponent.tryToSetTag({
        tag: "OriginalFovY",
        value: cameraComponent.fovy
      });
    } else if (cameraComponent.type === CameraType.Orthographic) {
      cameraComponent.xMag = camera.orthographic.xmag;
      cameraComponent.yMag = camera.orthographic.ymag;
      cameraComponent.zNear = camera.orthographic.znear;
      cameraComponent.zFar = camera.orthographic.zfar;
      cameraComponent.tryToSetTag({
        tag: "OriginalXMag",
        value: cameraComponent.xMag
      });
      cameraComponent.tryToSetTag({
        tag: "OriginalYMag",
        value: cameraComponent.yMag
      });
    }
    cameraComponent.tryToSetTag({
      tag: "OriginalAspect",
      value: cameraComponent.aspect
    });
    return cameraEntity;
  }
  /**
   * Sets up a mesh entity from glTF mesh data
   * @param engine - The engine instance
   * @param mesh - The glTF mesh data
   * @param meshIndex - Index of the mesh in the glTF model
   * @param rnBuffers - Array of Rhodonite buffers
   * @param gltfModel - The glTF model data
   * @param rnMaterials - Array of Rhodonite materials
   * @param rnTextures - Array of Rhodonite textures
   * @param rnSamplers - Array of Rhodonite samplers
   * @returns Configured mesh entity
   */
  static Wq(engine, mesh, meshIndex, rnBuffers, gltfModel, rnMaterials, rnTextures, rnSamplers) {
    var _a, _b, _c, _d, _e;
    const meshEntity = this.Fq(engine, gltfModel);
    const existingRnMesh = (_a = gltfModel.asset.extras.rnMeshesAtGltMeshIdx[meshIndex]) == null ? void 0 : _a.deref();
    let rnPrimitiveMode = PrimitiveMode.Triangles;
    const meshComponent = meshEntity.getMesh();
    if (existingRnMesh != null) {
      meshComponent.setMesh(existingRnMesh);
    } else {
      const rnMesh = new Mesh(engine);
      const rnLoaderOptions = gltfModel.asset.extras.rnLoaderOptions;
      if ((rnLoaderOptions == null ? void 0 : rnLoaderOptions.tangentCalculationMode) != null) {
        rnMesh.tangentCalculationMode = rnLoaderOptions.tangentCalculationMode;
      }
      const setupMaterialVariants = (rnPrimitive, primitive) => {
        const materialVariants = primitive.materialVariants;
        if (Is.not.exist(materialVariants)) {
          return;
        }
        for (const materialVariant of materialVariants) {
          const material = rnMaterials[materialVariant.material];
          for (const variantName of materialVariant.variants) {
            rnPrimitive.setMaterialVariant(variantName, material);
          }
        }
      };
      for (const i in mesh.primitives) {
        const primitive = mesh.primitives[i];
        if (primitive.mode != null) {
          rnPrimitiveMode = PrimitiveMode.from(primitive.mode);
        }
        const rnPrimitive = new Primitive(engine);
        const rnMaterial = primitive.material != null ? rnMaterials[primitive.material] : this.wk(engine, gltfModel, rnTextures, rnSamplers);
        setupMaterialVariants(rnPrimitive, primitive);
        if (rnMaterial.materialTypeName.indexOf("MToon") !== -1) {
          const VRMProperties = gltfModel.extensions.VRM;
          if ((VRMProperties == null ? void 0 : VRMProperties.rnExtension) != null) {
            const rnExtension = VRMProperties.rnExtension;
            const renderPassOutline = rnExtension.renderPassOutline;
            const outlineMaterial = (_d = (_c = (_b = primitive.materialObject) == null ? void 0 : _b.extras) == null ? void 0 : _c.outlineMaterial) == null ? void 0 : _d.deref();
            if (outlineMaterial != null) {
              renderPassOutline.setMaterialForPrimitive(outlineMaterial, rnPrimitive);
              rnPrimitive.setMaterialVariant("outline", outlineMaterial);
            }
          }
        }
        let indicesRnAccessor;
        const map = /* @__PURE__ */ new Map();
        if ((_e = primitive.extensions) == null ? void 0 : _e.KHR_draco_mesh_compression) {
          indicesRnAccessor = this.Kp(engine, primitive, rnBuffers, gltfModel, map);
          if (Is.not.exist(indicesRnAccessor)) {
            break;
          }
        } else {
          if (Is.exist(primitive.indices)) {
            indicesRnAccessor = this.mq(engine, primitive.indicesObject, rnBuffers);
          }
          const rnBufferViewMap = /* @__PURE__ */ new Map();
          for (const attributeName in primitive.attributesObjects) {
            const rnm2attribute = primitive.attributesObjects[attributeName];
            const rnBuffer = rnBuffers[rnm2attribute.bufferViewObject.buffer];
            let rnBufferView;
            if (Is.exist(rnm2attribute.bufferView)) {
              rnBufferView = rnBufferViewMap.get(rnm2attribute.bufferView);
              if (Is.not.exist(rnBufferView)) {
                rnBufferView = this.oq(rnm2attribute.bufferViewObject, rnBuffer);
                rnBufferViewMap.set(rnm2attribute.bufferView, rnBufferView);
              }
            } else {
              rnBufferView = rnBuffer.takeBufferView({
                byteLengthToNeed: 0,
                byteStride: 0
              }).unwrapForce();
            }
            const attributeRnAccessor = this.pq(engine, rnm2attribute, rnBufferView);
            const joinedString = VertexAttribute.toVertexAttributeSemanticJoinedStringAsGltfStyle(
              VertexAttribute.fromString(attributeName)
            );
            map.set(joinedString, attributeRnAccessor);
          }
        }
        rnPrimitive.setData(map, rnPrimitiveMode, rnMaterial, indicesRnAccessor);
        this.Vq(engine, rnPrimitive, indicesRnAccessor);
        if (primitive.targets != null) {
          const targets = [];
          for (let i2 = 0; i2 < primitive.targetsObjects.length; i2++) {
            const target = primitive.targetsObjects[i2];
            const targetMap = /* @__PURE__ */ new Map();
            for (const attributeName in target) {
              const attributeAccessor = target[attributeName];
              const attributeRnAccessor = this.mq(engine, attributeAccessor, rnBuffers);
              const attributeRnAccessorInGPUVertexData = this.$q(
                engine,
                attributeRnAccessor
              );
              const vertexAttribute = VertexAttribute.fromString(attributeName);
              const joinedString = VertexAttribute.toVertexAttributeSemanticJoinedStringAsGltfStyle(vertexAttribute);
              targetMap.set(joinedString, attributeRnAccessorInGPUVertexData);
            }
            targets.push(targetMap);
          }
          rnPrimitive.setBlendShapeTargets(targets);
        }
        rnMesh.addPrimitive(rnPrimitive);
      }
      meshComponent.setMesh(rnMesh);
      gltfModel.asset.extras.rnMeshesAtGltMeshIdx[meshIndex] = new WeakRef(rnMesh);
    }
    return meshEntity;
  }
  /**
   * Sets sparse accessor data by applying sparse indices and values to the base accessor
   * @param accessor - The glTF accessor with sparse data
   * @param rnAccessor - The Rhodonite accessor to modify
   */
  static setSparseAccessor(accessor, rnAccessor) {
    var _a, _b, _c, _d;
    const count = accessor.sparse.count;
    const sparseIndices = accessor.sparse.indices;
    const indicesBufferView = sparseIndices.bufferViewObject;
    let buffer = sparseIndices.bufferViewObject.bufferObject.buffer;
    const byteOffsetBufferViewAndSparseIndices = ((_a = indicesBufferView.byteOffset) != null ? _a : 0) + ((_b = sparseIndices.byteOffset) != null ? _b : 0);
    const componentBytesIndices = this._checkBytesPerComponent(sparseIndices);
    const byteLengthIndices = componentBytesIndices * count;
    const dataViewIndices = new DataView(
      buffer.buffer,
      byteOffsetBufferViewAndSparseIndices + buffer.byteOffset,
      byteLengthIndices
    );
    const dataViewMethodIndices = this._checkDataViewMethod(sparseIndices);
    const sparseValues = accessor.sparse.values;
    const valueBufferView = sparseValues.bufferViewObject;
    buffer = sparseValues.bufferViewObject.bufferObject.buffer;
    const byteOffsetBufferViewAndAccessorValues = ((_c = valueBufferView.byteOffset) != null ? _c : 0) + ((_d = sparseValues.byteOffset) != null ? _d : 0);
    const componentBytesValues = this._checkBytesPerComponent(accessor);
    const componentNValues = this._checkComponentNumber(accessor);
    const byteLengthValues = componentBytesValues * componentNValues * count;
    const dataViewValues = new DataView(
      buffer.buffer,
      byteOffsetBufferViewAndAccessorValues + buffer.byteOffset,
      byteLengthValues
    );
    const dataViewMethodValues = this._checkDataViewMethod(accessor);
    const typedArray = rnAccessor.getTypedArray();
    const littleEndian = true;
    for (let i = 0; i < count; i++) {
      const index = dataViewIndices[dataViewMethodIndices](componentBytesIndices * i, littleEndian);
      for (let j = 0; j < componentNValues; j++) {
        const value = dataViewValues[dataViewMethodValues](
          componentBytesValues * componentNValues * i + componentBytesValues * j,
          littleEndian
        );
        typedArray[index * componentNValues + j] = value;
      }
      rnAccessor.setTypedArray(typedArray);
    }
  }
  /**
   * Sets up VRM 1.0 material properties
   * @param gltfModel - The glTF model data
   * @param materialJson - The material JSON data
   * @param rnLoaderOptions - Loader options
   * @returns Configured material or undefined if not VRM 1.0
   */
  static ar(engine, gltfModel, materialJson, rnLoaderOptions) {
    var _a;
    const VRMProperties = gltfModel.extensions.VRM;
    const VRMC_materials_mtoon = (_a = materialJson.extensions) == null ? void 0 : _a.VRMC_materials_mtoon;
    if (VRMC_materials_mtoon != null) {
      const createMToon1Material = createMToon1MaterialImpl;
      if (createMToon1Material == null) {
        Logger.default.error(
          "VRM 1.0 material support is not loaded. Import the model through ModelConverter.convertToRhodoniteObject()."
        );
        return void 0;
      }
      const defaultMaterialHelperArgument = rnLoaderOptions.defaultMaterialHelperArgumentArray[0];
      const additionalName = defaultMaterialHelperArgument.additionalName;
      const isMorphing = true;
      const isSkinning = true;
      const isLighting = this.sq(gltfModel, materialJson);
      const useTangentAttribute = true;
      const textures = defaultMaterialHelperArgument.textures;
      const samplers = defaultMaterialHelperArgument.samplers;
      const debugMode = defaultMaterialHelperArgument.debugMode;
      const maxInstancesNumber = defaultMaterialHelperArgument.maxInstancesNumber;
      const makeOutputSrgb = this.tq(gltfModel);
      let renderPassOutline;
      if (Is.exist(VRMProperties == null ? void 0 : VRMProperties.rnExtension)) {
        const rnExtension = VRMProperties.rnExtension;
        renderPassOutline = rnExtension.renderPassOutline;
        renderPassOutline.isVrRendering = true;
        renderPassOutline.tryToSetUniqueName("VRM Outline RenderPass", true);
      }
      if (renderPassOutline != null) {
        let outlineMaterial;
        const outlineWidthMode = VRMC_materials_mtoon.outlineWidthMode;
        if (outlineWidthMode === "worldCoordinates" || outlineWidthMode === "screenCoordinates") {
          outlineMaterial = createMToon1Material(engine, {
            additionalName,
            isMorphing,
            isSkinning,
            isLighting,
            useTangentAttribute,
            isOutline: true,
            materialJson,
            textures,
            samplers,
            debugMode,
            maxInstancesNumber,
            makeOutputSrgb
          });
        }
        if (Is.exist(outlineMaterial)) {
          materialJson.extras.outlineMaterial = new WeakRef(outlineMaterial);
        }
      }
      const material = createMToon1Material(engine, {
        additionalName,
        isMorphing,
        isSkinning,
        isLighting,
        useTangentAttribute,
        isOutline: false,
        materialJson,
        textures,
        samplers,
        debugMode,
        maxInstancesNumber,
        makeOutputSrgb
      });
      materialJson.extensions.KHR_materials_unlit = void 0;
      return material;
    }
    return void 0;
  }
  /**
   * Sets MToon texture parameters for VRM materials
   * @param textures - Array of textures
   * @param materialProperties - VRM material properties
   * @param material - The material to configure
   * @param samplers - Array of samplers
   */
  static setMToonTextures(textures, materialProperties, material, samplers) {
    const litColorTexture = textures[materialProperties.textureProperties._MainTex];
    if (litColorTexture != null) {
      setParamByName(material, "litColorTexture", {
        texture: litColorTexture,
        sampler: samplers[materialProperties.textureProperties._MainTex]
      });
    }
    const shadeColorTexture = textures[materialProperties.textureProperties._ShadeTexture];
    if (shadeColorTexture != null) {
      setParamByName(material, "shadeColorTexture", {
        texture: shadeColorTexture,
        sampler: samplers[materialProperties.textureProperties._ShadeTexture]
      });
    }
    const receiveShadowTexture = textures[materialProperties.textureProperties._ReceiveShadowTexture];
    if (receiveShadowTexture != null) {
      setParamByName(material, "receiveShadowTexture", {
        texture: receiveShadowTexture,
        sampler: samplers[materialProperties.textureProperties._ReceiveShadowTexture]
      });
    }
    const shadingGradeTexture = textures[materialProperties.textureProperties._ShadingGradeTexture];
    if (shadingGradeTexture != null) {
      setParamByName(material, "shadingGradeTexture", {
        texture: shadingGradeTexture,
        sampler: samplers[materialProperties.textureProperties._ShadingGradeTexture]
      });
    }
    const rimTexture = textures[materialProperties.textureProperties._RimTexture];
    if (rimTexture != null) {
      setParamByName(material, "rimTexture", {
        texture: rimTexture,
        sampler: samplers[materialProperties.textureProperties._RimTexture]
      });
    }
    const matCapTexture = textures[materialProperties.textureProperties._SphereAdd];
    if (matCapTexture != null) {
      setParamByName(material, "matCapTexture", {
        texture: matCapTexture,
        sampler: samplers[materialProperties.textureProperties._SphereAdd]
      });
    }
    const emissionTexture = textures[materialProperties.textureProperties._EmissionMap];
    if (emissionTexture != null) {
      setParamByName(material, "emissionTexture", {
        texture: emissionTexture,
        sampler: samplers[materialProperties.textureProperties._EmissionMap]
      });
    }
    const normalTexture = textures[materialProperties.textureProperties._BumpMap];
    if (normalTexture != null) {
      setParamByName(material, "normalTexture", {
        texture: normalTexture,
        sampler: samplers[materialProperties.textureProperties._BumpMap]
      });
    }
    const outlineWidthTexture = textures[materialProperties.textureProperties._OutlineWidthTexture];
    if (outlineWidthTexture != null) {
      setParamByName(material, "outlineWidthTexture", {
        texture: outlineWidthTexture,
        sampler: samplers[materialProperties.textureProperties._OutlineWidthTexture]
      });
    }
    const uvAnimationMaskTexture = textures[materialProperties.textureProperties._UvAnimMaskTexture];
    if (uvAnimationMaskTexture != null) {
      setParamByName(material, "uvAnimationMaskTexture", {
        texture: uvAnimationMaskTexture,
        sampler: samplers[materialProperties.textureProperties._UvAnimMaskTexture]
      });
    }
  }
  /**
   * Sets up VRM 0.x material properties
   * @param gltfModel - The glTF model data
   * @param materialJson - The material JSON data
   * @param rnLoaderOptions - Loader options
   * @returns Configured material or undefined if not VRM 0.x
   */
  static br(engine, gltfModel, materialJson, rnLoaderOptions) {
    const VRMProperties = gltfModel.extensions.VRM;
    const materialProperties = materialJson.extras.vrm0xMaterialProperty;
    const shaderName = materialProperties.shader;
    if (shaderName === "VRM/MToon") {
      const createMToon0xMaterial = createMToon0xMaterialImpl;
      if (createMToon0xMaterial == null) {
        Logger.default.error(
          "VRM 0.x material support is not loaded. Import the model through ModelConverter.convertToRhodoniteObject()."
        );
        return void 0;
      }
      const defaultMaterialHelperArgument = rnLoaderOptions.defaultMaterialHelperArgumentArray[0];
      const additionalName = defaultMaterialHelperArgument.additionalName;
      const isMorphing = true;
      const isSkinning = true;
      const isLighting = this.sq(gltfModel, materialJson);
      const useTangentAttribute = true;
      const textures = defaultMaterialHelperArgument.textures;
      const samplers = defaultMaterialHelperArgument.samplers;
      const debugMode = defaultMaterialHelperArgument.debugMode;
      const maxInstancesNumber = defaultMaterialHelperArgument.maxInstancesNumber;
      const makeOutputSrgb = this.tq(gltfModel);
      let renderPassOutline;
      if (Is.exist(VRMProperties == null ? void 0 : VRMProperties.rnExtension)) {
        const rnExtension = VRMProperties.rnExtension;
        renderPassOutline = rnExtension.renderPassOutline;
        renderPassOutline.isVrRendering = true;
        renderPassOutline.tryToSetUniqueName("VRM Outline RenderPass", true);
      }
      if (renderPassOutline != null) {
        let outlineMaterial;
        if (materialProperties.floatProperties._OutlineWidthMode !== 0) {
          outlineMaterial = createMToon0xMaterial(engine, {
            additionalName,
            isMorphing,
            isSkinning,
            isLighting,
            useTangentAttribute,
            isOutline: true,
            materialProperties,
            textures,
            samplers,
            debugMode,
            maxInstancesNumber,
            makeOutputSrgb
          });
        }
        if (Is.exist(outlineMaterial)) {
          _ModelConverter.setMToonTextures(textures, materialProperties, outlineMaterial, samplers);
          materialJson.extras.outlineMaterial = new WeakRef(outlineMaterial);
        }
      }
      const material = createMToon0xMaterial(engine, {
        additionalName,
        isMorphing,
        isSkinning,
        isLighting,
        useTangentAttribute,
        isOutline: false,
        materialProperties,
        textures,
        samplers,
        debugMode,
        maxInstancesNumber,
        makeOutputSrgb
      });
      _ModelConverter.setMToonTextures(textures, materialProperties, material, samplers);
      return material;
    }
    return void 0;
  }
  /**
   * Generates an appropriate material based on glTF material data and loader options
   * @param engine - The engine instance
   * @param gltfModel - The glTF model data
   * @param rnTextures - Array of loaded Rhodonite textures
   * @param rnSamplers - Array of loaded Rhodonite samplers
   * @param materialJson - The material JSON data (optional)
   * @returns Generated material
   */
  static cr(engine, gltfModel, rnTextures, rnSamplers, materialJson) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u;
    const isTranslucent = Is.exist((_a = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _a.KHR_materials_transmission);
    if (((_b = gltfModel.asset.extras) == null ? void 0 : _b.rnLoaderOptions) != null) {
      const rnLoaderOptions2 = gltfModel.asset.extras.rnLoaderOptions;
      if ((_d = (_c = rnLoaderOptions2.loaderExtension) == null ? void 0 : _c.isNeededToUseThisMaterial) == null ? void 0 : _d.call(_c, gltfModel)) {
        const loaderExtension = (_f = (_e = gltfModel.asset.extras) == null ? void 0 : _e.rnLoaderOptions) == null ? void 0 : _f.loaderExtension;
        if ((loaderExtension == null ? void 0 : loaderExtension.generateMaterial) != null) {
          return loaderExtension.generateMaterial(materialJson);
        }
      }
      if (rnLoaderOptions2.aq) {
        const material2 = this.br(engine, gltfModel, materialJson, rnLoaderOptions2);
        if (Is.exist(material2)) {
          material2.isTranslucent = isTranslucent;
          return material2;
        }
      }
      const materialHelper = rnLoaderOptions2.defaultMaterialHelper;
      if (materialHelper != null) {
        return materialHelper(engine, ...(_g = rnLoaderOptions2.defaultMaterialHelperArgumentArray) != null ? _g : []);
      }
      if (rnLoaderOptions2.defaultMaterialHelperName != null) {
        Logger.default.error(
          `defaultMaterialHelperName ("${rnLoaderOptions2.defaultMaterialHelperName}") is no longer supported. Pass the function with defaultMaterialHelper instead, e.g. defaultMaterialHelper: createClassicUberMaterial.`
        );
      }
    }
    const isMorphing = true;
    const isSkinning = true;
    const isLighting = this.sq(gltfModel, materialJson);
    const additionalName = "";
    const rnLoaderOptions = (_i = (_h = gltfModel.asset.extras) == null ? void 0 : _h.rnLoaderOptions) != null ? _i : {};
    const useNormalTexture = (materialJson == null ? void 0 : materialJson.normalTexture) != null;
    const maxMaterialInstanceNumber = engine.config.materialCountPerBufferView;
    const pbrUberMaterialOptions = {
      isMorphing,
      isSkinning,
      isLighting,
      isOcclusion: Is.exist(materialJson == null ? void 0 : materialJson.occlusionTexture),
      isEmissive: Is.exist(materialJson == null ? void 0 : materialJson.emissiveTexture),
      isClearcoat: Is.exist((_j = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _j.KHR_materials_clearcoat),
      isTransmission: Is.exist((_k = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _k.KHR_materials_transmission),
      isVolume: Is.exist((_l = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _l.KHR_materials_volume),
      isSheen: Is.exist((_m = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _m.KHR_materials_sheen),
      isSpecular: Is.exist((_n = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _n.KHR_materials_specular),
      isIridescence: Is.exist((_o = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _o.KHR_materials_iridescence),
      isAnisotropy: Is.exist((_p = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _p.KHR_materials_anisotropy),
      isDispersion: Is.exist((_q = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _q.KHR_materials_dispersion),
      isEmissiveStrength: Is.exist((_r = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _r.KHR_materials_emissive_strength),
      isDiffuseTransmission: Is.exist((_s = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _s.KHR_materials_diffuse_transmission),
      isShadow: !!rnLoaderOptions.shadow,
      useNormalTexture,
      // Only the extension textures the material has, so that it stays within the textures a device allows.
      features: getGltfTextureFeatures(PbrUber.schema, materialJson),
      additionalName,
      maxInstancesNumber: maxMaterialInstanceNumber
    };
    if (Is.exist(materialJson)) {
      if (((_t = materialJson.extensions) == null ? void 0 : _t.VRMC_materials_mtoon) != null) {
        const rnLoaderOptions2 = gltfModel.asset.extras.rnLoaderOptions;
        const material2 = this.ar(engine, gltfModel, materialJson, rnLoaderOptions2);
        if (Is.exist(material2)) {
          material2.isTranslucent = isTranslucent;
          return material2;
        }
      }
      if (RhodoniteImportExtension.hasNodeBasedMaterialExtension(materialJson)) {
        const customMaterial = RhodoniteImportExtension.createNodeBasedMaterial(
          engine,
          gltfModel,
          materialJson,
          rnTextures != null ? rnTextures : [],
          rnSamplers != null ? rnSamplers : [],
          pbrUberMaterialOptions
        );
        if (Is.exist(customMaterial)) {
          customMaterial.isTranslucent = isTranslucent;
          return customMaterial;
        }
        Logger.default.error(
          "RHODONITE_materials_node: Failed to create a node-based material. Falling back to the default material."
        );
      }
    }
    if (Number.parseFloat((_u = gltfModel.asset) == null ? void 0 : _u.version) >= 2) {
      const material2 = createPbrUberMaterial(engine, pbrUberMaterialOptions);
      const makeOutputSrgb = this.tq(gltfModel);
      if (Is.exist(makeOutputSrgb)) {
        material2.params.makeOutputSrgb = makeOutputSrgb;
      }
      material2.isTranslucent = isTranslucent;
      return material2;
    }
    const material = createClassicUberMaterial(engine, {
      isSkinning,
      isLighting,
      additionalName,
      maxInstancesNumber: maxMaterialInstanceNumber
    });
    material.isTranslucent = isTranslucent;
    return material;
  }
  /**
   * Determines if lighting should be enabled for a material
   * @param gltfModel - The glTF model data
   * @param materialJson - The material JSON data (optional)
   * @returns True if lighting should be enabled
   */
  static sq(gltfModel, materialJson) {
    var _a, _b, _c, _d;
    const argument = (_c = (_b = (_a = gltfModel == null ? void 0 : gltfModel.asset) == null ? void 0 : _a.extras) == null ? void 0 : _b.rnLoaderOptions) == null ? void 0 : _c.defaultMaterialHelperArgumentArray[0];
    if ((argument == null ? void 0 : argument.isLighting) != null) {
      return argument.isLighting;
    }
    return ((_d = materialJson == null ? void 0 : materialJson.extensions) == null ? void 0 : _d.KHR_materials_unlit) == null;
  }
  /**
   * Determines if tangent attributes should be used for a primitive
   * @param gltfModel - The glTF model data
   * @param primitive - The glTF primitive data
   * @returns True if tangent attributes should be used
   */
  static fr(gltfModel, primitive) {
    var _a, _b, _c;
    const tangentCalculationMode = (_c = (_b = (_a = gltfModel == null ? void 0 : gltfModel.asset) == null ? void 0 : _a.extras) == null ? void 0 : _b.rnLoaderOptions) == null ? void 0 : _c.tangentCalculationMode;
    switch (tangentCalculationMode) {
      case 0:
        return false;
      case 1:
        break;
      case 2:
        return true;
      case 3:
        return false;
      case 4:
        return true;
      default:
    }
    for (const attribute in primitive.attributes) {
      if (attribute === "TANGENT") {
        return true;
      }
    }
    return false;
  }
  static gr(gltfModel) {
    var _a, _b, _c, _d, _e, _f;
    const argument = (_c = (_b = (_a = gltfModel == null ? void 0 : gltfModel.asset) == null ? void 0 : _a.extras) == null ? void 0 : _b.rnLoaderOptions) == null ? void 0 : _c.defaultMaterialHelperArgumentArray[0];
    if ((argument == null ? void 0 : argument.useNormalTexture) === false) {
      return false;
    }
    return ((_f = (_e = (_d = gltfModel == null ? void 0 : gltfModel.asset) == null ? void 0 : _d.extras) == null ? void 0 : _e.rnLoaderOptions) == null ? void 0 : _f.tangentCalculationMode) !== 0;
  }
  static tq(gltfModel) {
    var _a, _b, _c;
    const argument = (_c = (_b = (_a = gltfModel == null ? void 0 : gltfModel.asset) == null ? void 0 : _a.extras) == null ? void 0 : _b.rnLoaderOptions) == null ? void 0 : _c.defaultMaterialHelperArgumentArray[0];
    return argument == null ? void 0 : argument.makeOutputSrgb;
  }
  static wk(engine, gltfModel, rnTextures, rnSamplers, materialJson) {
    var _a;
    const material = this.cr(
      engine,
      gltfModel,
      rnTextures,
      rnSamplers,
      materialJson
    );
    if (materialJson == null) return material;
    _ModelConverter.setParametersToMaterial(materialJson, gltfModel, material, rnTextures, rnSamplers, false);
    if (((_a = materialJson.extras) == null ? void 0 : _a.outlineMaterial) != null) {
      _ModelConverter.setParametersToMaterial(
        materialJson,
        gltfModel,
        materialJson.extras.outlineMaterial.deref(),
        rnTextures,
        rnSamplers,
        true
      );
    }
    return material;
  }
  static setParametersToMaterial(materialJson, gltfModel, material, rnTextures, rnSamplers, isOutline) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const options = gltfModel.asset.extras.rnLoaderOptions;
    if (!options.transmission) {
      options.transmission = Is.exist((_a = materialJson.extensions) == null ? void 0 : _a.KHR_materials_transmission);
    }
    if (materialJson.pbrMetallicRoughness == null) {
      let param = ShadingModel.Phong.index;
      if ((_b = materialJson == null ? void 0 : materialJson.extras) == null ? void 0 : _b.technique) {
        switch (materialJson.extras.technique) {
          case ShadingModel.Constant.str:
            param = ShadingModel.Constant.index;
            break;
          case ShadingModel.Lambert.str:
            param = ShadingModel.Lambert.index;
            break;
          case ShadingModel.BlinnPhong.str:
            param = ShadingModel.BlinnPhong.index;
            break;
          case ShadingModel.Phong.str:
            param = ShadingModel.Phong.index;
            break;
        }
        setParamByName(material, "shadingModel", Scalar.fromCopyNumber(param));
      }
    }
    importGltfMaterialParams(material, materialJson, rnTextures, rnSamplers, gltfModel.textures);
    let alphaMode = materialJson.alphaMode;
    if (options == null ? void 0 : options.alphaMode) {
      alphaMode = options.alphaMode;
    }
    if (alphaMode != null) {
      material.alphaMode = AlphaMode.fromGlTFString(alphaMode);
      if (material.alphaMode === AlphaMode.Mask && !((_d = (_c = gltfModel.asset.extras) == null ? void 0 : _c.rnLoaderOptions) == null ? void 0 : _d.aq)) {
        setParamByName(material, "alphaCutoff", Scalar.fromCopyNumber((_e = materialJson.alphaCutoff) != null ? _e : 0.5));
      }
    }
    material.isTranslucent = Is.exist((_f = materialJson.extensions) == null ? void 0 : _f.KHR_materials_transmission);
    const doubleSided = materialJson.doubleSided;
    if (doubleSided != null && !isOutline) {
      if (doubleSided) {
        material.renderState.cullMode = "none";
      } else if (material.renderState.cullMode === "none") {
        material.renderState.cullMode = "back";
      }
    }
    if (this._checkRnGltfLoaderOptionsExist(gltfModel)) {
      const loaderExtension = (_h = (_g = gltfModel.asset.extras) == null ? void 0 : _g.rnLoaderOptions) == null ? void 0 : _h.loaderExtension;
      if ((loaderExtension == null ? void 0 : loaderExtension.setupMaterial) != null) {
        loaderExtension.setupMaterial(gltfModel, materialJson, material);
      }
    }
  }
  static _createSampler(engine, sampler) {
    const rnSampler = new Sampler(engine, {
      magFilter: Is.exist(sampler.magFilter) ? TextureParameter.from(sampler.magFilter) : TextureParameter.Linear,
      minFilter: Is.exist(sampler.minFilter) ? TextureParameter.from(sampler.minFilter) : TextureParameter.Linear,
      wrapS: Is.exist(sampler.wrapS) ? TextureParameter.from(sampler.wrapS) : TextureParameter.Repeat,
      wrapT: Is.exist(sampler.wrapT) ? TextureParameter.from(sampler.wrapT) : TextureParameter.Repeat
    });
    rnSampler.create();
    return rnSampler;
  }
  static async _createTexture(engine, image, gltfModel, {
    autoDetectTransparency = false,
    colorSpace = void 0
  } = {}) {
    var _a, _b, _c;
    const _options = (_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions;
    const rnTexture = new Texture(engine);
    rnTexture.autoDetectTransparency = autoDetectTransparency;
    rnTexture.colorSpace = colorSpace;
    if (image.image) {
      const imageElem = image.image;
      await rnTexture.generateTextureFromImage(imageElem);
    } else if (image.basis) {
      await rnTexture.generateTextureFromBasis(image.basis, {});
    } else if (image.ktx2) {
      await rnTexture.generateTextureFromKTX2(image.ktx2);
    } else {
      throw new Error("No image found");
    }
    if (image.uri) {
      rnTexture.name = image.uri;
    } else {
      const ext = (_b = image.mimeType) == null ? void 0 : _b.split("/")[1];
      rnTexture.name = (_c = image.name) != null ? _c : `Untitled.${ext}`;
    }
    rnTexture.tryToSetUniqueName(rnTexture.name, true);
    return rnTexture;
  }
  /**
   * Parses the texture assignments of the RHODONITE_raymarching_materials extension.
   *
   * The extension maps a shader semantic to a glTF texture index. Applications rebuild the
   * shared raymarching material from the node graphs after import and then apply the textures
   * with setParamByName(material, semantic, { texture, sampler }).
   *
   * @param gltfModel - The imported glTF model
   * @returns One entry per valid assignment, in extension order
   */
  static getRaymarchingMaterialTextureAssignments(gltfModel) {
    var _a;
    const extension = (_a = gltfModel.extensions) == null ? void 0 : _a.RHODONITE_raymarching_materials;
    return this.Bq(gltfModel, extension == null ? void 0 : extension.textures);
  }
  /**
   * Parses the per-component texture assignments stored in the `RHODONITE_raymarching` node
   * extensions.
   *
   * Each assignment keeps the glTF node index, which the importer also stores on the entity
   * (`TagGltf2NodeIndex`), so an application can apply the textures to the material it rebuilds
   * for that component.
   *
   * @param gltfModel - The imported glTF model
   * @returns One entry per valid assignment, in node and extension order
   */
  static getRaymarchingComponentTextureAssignments(gltfModel) {
    var _a, _b;
    const result = [];
    const nodes = (_a = gltfModel.nodes) != null ? _a : [];
    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
      const extension = (_b = nodes[nodeIndex].extensions) == null ? void 0 : _b.RHODONITE_raymarching;
      for (const assignment of this.Bq(gltfModel, extension == null ? void 0 : extension.textures)) {
        result.push({ nodeIndex, ...assignment });
      }
    }
    return result;
  }
  /**
   * Filters a semantic to texture-index map down to assignments whose texture and image exist.
   *
   * @param gltfModel - The imported glTF model
   * @param textures - The extension's texture map
   */
  static Bq(gltfModel, textures) {
    var _a, _b, _c;
    if (textures == null || typeof textures !== "object") {
      return [];
    }
    const assignments = [];
    for (const semantic of Object.keys(textures)) {
      const textureIndex = (_a = textures[semantic]) == null ? void 0 : _a.index;
      if (textureIndex == null) {
        continue;
      }
      const gltfTexture = (_b = gltfModel.textures) == null ? void 0 : _b[textureIndex];
      const image = (gltfTexture == null ? void 0 : gltfTexture.source) != null ? (_c = gltfModel.images) == null ? void 0 : _c[gltfTexture.source] : void 0;
      if (gltfTexture == null || image == null) {
        continue;
      }
      assignments.push({
        semantic,
        textureIndex,
        samplerIndex: gltfTexture.sampler
      });
    }
    return assignments;
  }
  /**
   * Creates Rhodonite textures and samplers for the shared raymarching material's texture
   * assignments saved in the RHODONITE_raymarching_materials extension.
   *
   * Apply the returned textures to the rebuilt material with
   * setParamByName(material, semantic, { texture, sampler }).
   *
   * @param engine - The engine instance
   * @param gltfModel - The imported glTF model
   * @returns The created textures and samplers keyed by shader semantic
   */
  static async createRaymarchingMaterialTextures(engine, gltfModel) {
    const result = /* @__PURE__ */ new Map();
    const assignments = this.getRaymarchingMaterialTextureAssignments(gltfModel);
    for (const { semantic, textureIndex, samplerIndex } of assignments) {
      const created = await this.Cq(engine, gltfModel, textureIndex, samplerIndex);
      if (created != null) {
        result.set(semantic, created);
      }
    }
    return result;
  }
  /**
   * Creates Rhodonite textures and samplers for the per-component assignments saved in each
   * `RHODONITE_raymarching` node extension.
   *
   * The returned map is keyed by glTF node index (the entity's `TagGltf2NodeIndex`), then by
   * shader semantic. Apply them to the material rebuilt for that component with
   * setParamByName(material, semantic, { texture, sampler }).
   *
   * @param engine - The engine instance
   * @param gltfModel - The imported glTF model
   * @returns The created textures and samplers keyed by node index and shader semantic
   */
  static async createRaymarchingComponentTextures(engine, gltfModel) {
    const result = /* @__PURE__ */ new Map();
    const assignments = this.getRaymarchingComponentTextureAssignments(gltfModel);
    for (const { nodeIndex, semantic, textureIndex, samplerIndex } of assignments) {
      const created = await this.Cq(engine, gltfModel, textureIndex, samplerIndex);
      if (created == null) {
        continue;
      }
      let nodeTextures = result.get(nodeIndex);
      if (nodeTextures == null) {
        nodeTextures = /* @__PURE__ */ new Map();
        result.set(nodeIndex, nodeTextures);
      }
      nodeTextures.set(semantic, created);
    }
    return result;
  }
  /**
   * Creates one Rhodonite texture (and sampler) from a glTF texture index.
   *
   * @param engine - The engine instance
   * @param gltfModel - The imported glTF model
   * @param textureIndex - The glTF texture index
   * @param samplerIndex - The glTF sampler index of the texture
   * @returns The created texture and sampler, or null when creation fails
   */
  static async Cq(engine, gltfModel, textureIndex, samplerIndex) {
    var _a;
    try {
      const gltfTexture = gltfModel.textures[textureIndex];
      const image = gltfModel.images[gltfTexture.source];
      const texture = await this._createTexture(engine, image, gltfModel);
      let sampler;
      if (samplerIndex != null && ((_a = gltfModel.samplers) == null ? void 0 : _a[samplerIndex]) != null) {
        sampler = this._createSampler(engine, gltfModel.samplers[samplerIndex]);
      }
      return { texture, sampler };
    } catch (error) {
      Logger.default.warn(
        `Failed to create the raymarching material texture for texture ${textureIndex}: ${String(error)}`
      );
      return null;
    }
  }
  static hr(textureOption) {
    if (textureOption.wrapS !== TextureParameter.ClampToEdge || textureOption.wrapT !== TextureParameter.ClampToEdge || textureOption.minFilter !== TextureParameter.Linear && textureOption.minFilter !== TextureParameter.Nearest) {
      return true;
    }
    return false;
  }
  static ir(image) {
    const width = image.width;
    const height = image.height;
    if ((width & width - 1) === 0 && (height & height - 1) === 0) {
      return true;
    }
    return false;
  }
  static jr(materialJson, _materialTypeName) {
    if (materialJson == null) return false;
    return true;
  }
  static _checkRnGltfLoaderOptionsExist(gltfModel) {
    var _a;
    if ((_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions) {
      return true;
    }
    return false;
  }
  static lq(typedArrayClass, uint8Array, byteOffset, length) {
    return new typedArrayClass(uint8Array.buffer, byteOffset + uint8Array.byteOffset, length);
  }
  static _checkBytesPerComponent(accessor) {
    let bytesPerComponent = 0;
    switch (accessor.componentType) {
      case 5120:
        bytesPerComponent = 1;
        break;
      case 5121:
        bytesPerComponent = 1;
        break;
      case 5122:
        bytesPerComponent = 2;
        break;
      case 5123:
        bytesPerComponent = 2;
        break;
      case 5124:
        bytesPerComponent = 4;
        break;
      case 5125:
        bytesPerComponent = 4;
        break;
      case 5126:
        bytesPerComponent = 4;
        break;
      default:
        break;
    }
    return bytesPerComponent;
  }
  static _checkComponentNumber(accessor) {
    let componentN = 0;
    switch (accessor.type) {
      case "SCALAR":
        componentN = 1;
        break;
      case "VEC2":
        componentN = 2;
        break;
      case "VEC3":
        componentN = 3;
        break;
      case "VEC4":
        componentN = 4;
        break;
      case "MAT4":
        componentN = 16;
        break;
    }
    return componentN;
  }
  static _checkDataViewMethod(accessor) {
    let dataViewMethod = "";
    switch (accessor.componentType) {
      case 5120:
        dataViewMethod = "getInt8";
        break;
      case 5121:
        dataViewMethod = "getUint8";
        break;
      case 5122:
        dataViewMethod = "getInt16";
        break;
      case 5123:
        dataViewMethod = "getUint16";
        break;
      case 5124:
        dataViewMethod = "getInt32";
        break;
      case 5125:
        dataViewMethod = "getUint32";
        break;
      case 5126:
        dataViewMethod = "getFloat32";
        break;
      default:
        break;
    }
    return dataViewMethod;
  }
  static _isSystemLittleEndian() {
    return !!new Uint8Array(new Uint16Array([255]).buffer)[0];
  }
  static _readBinaryFromAccessorAndSetItToAccessorExtras(engine, accessor, rnBuffers) {
    var _a, _b, _c;
    const bufferView = accessor.bufferViewObject;
    let byteOffsetFromBuffer = ((_a = bufferView.byteOffset) != null ? _a : 0) + ((_b = accessor.byteOffset) != null ? _b : 0);
    const buffer = bufferView.bufferObject;
    let uint8Array = buffer.buffer;
    const componentN = this._checkComponentNumber(accessor);
    const componentBytes = this._checkBytesPerComponent(accessor);
    const dataViewMethod = this._checkDataViewMethod(accessor);
    if (Is.not.exist(accessor.extras)) {
      accessor.extras = {
        typedDataArray: new Float32Array(),
        componentN: 0,
        componentBytes: 4,
        dataViewMethod: ""
      };
    }
    accessor.extras.componentN = Is.exist((_c = accessor.extras) == null ? void 0 : _c.weightsArrayLength) ? accessor.extras.weightsArrayLength : componentN;
    accessor.extras.componentBytes = componentBytes;
    accessor.extras.dataViewMethod = dataViewMethod;
    const byteLength = componentBytes * componentN * accessor.count;
    if (Is.exist(rnBuffers)) {
      const rnBuffer = rnBuffers[accessor.bufferViewObject.buffer];
      const rnBufferView = this.oq(bufferView, rnBuffer);
      const rnAccessor = this.pq(engine, accessor, rnBufferView);
      uint8Array = rnAccessor.getUint8Array();
      byteOffsetFromBuffer = 0;
    }
    let float32Array = new Float32Array();
    const numberArray = [];
    if (_ModelConverter._isSystemLittleEndian()) {
      let typedDataArray = new Float32Array();
      if (dataViewMethod === "getFloat32") {
        typedDataArray = this.lq(
          Float32Array,
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getInt8") {
        typedDataArray = new Int8Array(
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getUint8") {
        typedDataArray = new Uint8Array(
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getInt16") {
        typedDataArray = this.lq(
          Int16Array,
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getUint16") {
        typedDataArray = this.lq(
          Uint16Array,
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getInt32") {
        typedDataArray = this.lq(
          Int32Array,
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      } else if (dataViewMethod === "getUint32") {
        typedDataArray = this.lq(
          Uint32Array,
          uint8Array,
          byteOffsetFromBuffer,
          byteLength / componentBytes
        );
      }
      float32Array = this.Dq(dataViewMethod, typedDataArray);
    } else {
      const dataView = new DataView(uint8Array.buffer, byteOffsetFromBuffer + uint8Array.byteOffset, byteLength);
      const byteDelta = componentBytes * componentN;
      const littleEndian = true;
      for (let pos = 0; pos < byteLength; pos += byteDelta) {
        switch (accessor.type) {
          case "SCALAR":
            numberArray.push(dataView[dataViewMethod](pos, littleEndian));
            break;
          case "VEC2":
            numberArray.push(dataView[dataViewMethod](pos, littleEndian));
            numberArray.push(dataView[dataViewMethod](pos + componentBytes, littleEndian));
            break;
          case "VEC3":
            numberArray.push(dataView[dataViewMethod](pos, littleEndian));
            numberArray.push(dataView[dataViewMethod](pos + componentBytes, littleEndian));
            numberArray.push(dataView[dataViewMethod](pos + componentBytes * 2, littleEndian));
            break;
          case "VEC4":
            for (let i = 0; i < 4; i++) {
              numberArray.push(dataView[dataViewMethod](pos + componentBytes * i, littleEndian));
            }
            break;
          case "MAT4":
            for (let i = 0; i < 16; i++) {
              numberArray.push(dataView[dataViewMethod](pos + componentBytes * i, littleEndian));
            }
            break;
        }
      }
      float32Array = this.Dq(dataViewMethod, numberArray);
    }
    accessor.extras.typedDataArray = float32Array;
    return float32Array;
  }
  /**
   * normalize values of TypedArray to Float32Array
   * See: the last part of 3.11.Animation at https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#animations
   * @param dataViewMethod
   * @param numberArray
   * @returns
   */
  static Dq(dataViewMethod, numberArray) {
    if (dataViewMethod === "getInt8") {
      return DataUtil.normalizedInt8ArrayToFloat32Array(numberArray);
    }
    if (dataViewMethod === "getUint8") {
      return DataUtil.normalizedUint8ArrayToFloat32Array(numberArray);
    }
    if (dataViewMethod === "getInt16") {
      return DataUtil.normalizedInt16ArrayToFloat32Array(numberArray);
    }
    if (dataViewMethod === "getUint16") {
      return DataUtil.normalizedUint16ArrayToFloat32Array(numberArray);
    }
    if (dataViewMethod === "getInt32") {
      Logger.default.error("Not considered");
      return new Float32Array();
    }
    if (dataViewMethod === "getUint32") {
      Logger.default.error("Not considered");
      return new Float32Array();
    }
    if (dataViewMethod === "getFloat32") {
      return new Float32Array(numberArray);
    }
    Logger.default.error("Not considered");
    return new Float32Array();
  }
  static kr(meshComponent) {
    const primitiveNumber = meshComponent.mesh.getPrimitiveNumber();
    let offsetSum = 0;
    for (let i = 0; i < primitiveNumber; i++) {
      const primitive = meshComponent.mesh.getPrimitiveAt(i);
      const indicesAccessor = primitive.indicesAccessor;
      if (indicesAccessor) {
        const elementNumber = indicesAccessor.elementCount;
        for (let j = 0; j < elementNumber; j++) {
          const index = indicesAccessor.getScalar(j, {});
          indicesAccessor.setScalar(j, index + offsetSum, {});
        }
        offsetSum += elementNumber;
      }
    }
  }
  /**
   * Take a Rn.Accessor from the Rn.Buffer
   *  from the information of the Gltf2Buffer, Gltf2BufferView, and Gltf2Accessor.
   * @param accessor
   * @param rnBuffer
   * @returns
   */
  static pq(engine, accessor, rnBufferView) {
    var _a;
    let rnAccessor;
    if (rnBufferView != null) {
      rnAccessor = rnBufferView.takeAccessorWithByteOffset({
        compositionType: CompositionType.fromString(accessor.type),
        componentType: ComponentType.from(accessor.componentType),
        count: accessor.count,
        byteOffsetInBufferView: (_a = accessor.byteOffset) != null ? _a : 0,
        byteStride: accessor.byteStride,
        max: accessor.max,
        min: accessor.min,
        normalized: accessor.normalized
      }).unwrapForce();
    } else {
      const compositionType = CompositionType.fromString(accessor.type);
      const componentType = ComponentType.from(accessor.componentType);
      const byteLengthToNeed = accessor.count * compositionType.getNumberOfComponents() * componentType.getSizeInBytes();
      const rnBuffer = engine.memoryManager.createBufferOnDemand(BufferUse.CPUGeneric, byteLengthToNeed, 4);
      const rnBufferView2 = rnBuffer.takeBufferView({
        byteLengthToNeed,
        byteStride: compositionType.getNumberOfComponents() * componentType.getSizeInBytes()
      }).unwrapForce();
      rnAccessor = rnBufferView2.takeAccessor({
        compositionType,
        componentType,
        count: accessor.count,
        max: accessor.max,
        min: accessor.min,
        normalized: accessor.normalized
      }).unwrapForce();
    }
    if (Is.exist(accessor.sparse)) {
      this.setSparseAccessor(accessor, rnAccessor);
    }
    return rnAccessor;
  }
  /**
   * Take a Rn.BufferView and a Rn.Accessor from the Rn.Buffer
   *  from the information of the Gltf2Buffer, Gltf2BufferView, and Gltf2Accessor.
   * @param accessor
   * @param rnBuffer
   * @returns
   */
  static mq(engine, accessor, rnBuffers) {
    const gltfBufferView = accessor.bufferViewObject;
    let rnBufferView;
    if (gltfBufferView != null) {
      const rnBuffer = rnBuffers[gltfBufferView.buffer];
      rnBufferView = this.oq(gltfBufferView, rnBuffer);
    }
    const rnAccessor = this.pq(engine, accessor, rnBufferView);
    return rnAccessor;
  }
  static $q(engine, srcRnAccessor) {
    const byteSize = srcRnAccessor.elementCount * 3 * 4;
    const dstRnBuffer = engine.memoryManager.createBufferOnDemand(BufferUse.GPUVertexData, byteSize, 16);
    const dstRnBufferView = dstRnBuffer.takeBufferView({
      byteLengthToNeed: byteSize,
      byteStride: 3 * 4
    }).unwrapForce();
    const dstRnAccessor = dstRnBufferView.takeAccessor({
      compositionType: CompositionType.Vec3,
      componentType: ComponentType.Float,
      count: srcRnAccessor.elementCount,
      max: srcRnAccessor.max,
      min: srcRnAccessor.min,
      normalized: srcRnAccessor.normalized
    }).unwrapForce();
    dstRnAccessor.copyBuffer(srcRnAccessor);
    return dstRnAccessor;
  }
  static Eq(engine, accessor, compositionNum, rnBuffer) {
    const rnBufferView = rnBuffer.takeBufferView({
      byteLengthToNeed: accessor.count * compositionNum * 4,
      byteStride: 0
    }).unwrapForce();
    const rnAccessor = this.pq(engine, accessor, rnBufferView);
    return rnAccessor;
  }
  static oq(rnm2bufferView, rnBuffer) {
    var _a, _b;
    const rnBufferView = rnBuffer.takeBufferViewWithByteOffset({
      byteLengthToNeed: rnm2bufferView.byteLength,
      byteStride: (_a = rnm2bufferView.byteStride) != null ? _a : 0,
      byteOffset: (_b = rnm2bufferView.byteOffset) != null ? _b : 0
    }).unwrapForce();
    return rnBufferView;
  }
  static Lp(draco, decoder, arrayBuffer) {
    const buffer = new draco.DecoderBuffer();
    buffer.Init(new Int8Array(arrayBuffer), arrayBuffer.byteLength);
    const geometryType = decoder.GetEncodedGeometryType(buffer);
    let dracoGeometry;
    let decodingStatus;
    if (geometryType === draco.TRIANGULAR_MESH) {
      dracoGeometry = new draco.Mesh();
      decodingStatus = decoder.DecodeBufferToMesh(buffer, dracoGeometry);
    } else if (geometryType === draco.POINT_CLOUD) {
      dracoGeometry = new draco.PointCloud();
      decodingStatus = decoder.DecodeBufferToPointCloud(buffer, dracoGeometry);
    } else {
      const errorMsg = "Unknown geometry type.";
      Logger.default.error(errorMsg);
    }
    dracoGeometry.geometryType = geometryType;
    if (!decodingStatus.ok() || dracoGeometry.ptr === 0) {
      let errorMsg = "Decoding failed: ";
      errorMsg += decodingStatus.error_msg();
      Logger.default.error(errorMsg);
      draco.destroy(decoder);
      draco.destroy(dracoGeometry);
      return void 0;
    }
    draco.destroy(buffer);
    return dracoGeometry;
  }
  static dr(draco, decoder, dracoGeometry, triangleStripDrawMode) {
    const geometryType = dracoGeometry.geometryType;
    if (geometryType !== draco.TRIANGULAR_MESH) {
      return void 0;
    }
    let indices;
    if (triangleStripDrawMode) {
      const stripsArray = new draco.DracoInt32Array();
      decoder.GetTriangleStripsFromMesh(dracoGeometry, stripsArray);
      indices = new Uint32Array(stripsArray.size());
      for (let i = 0; i < stripsArray.size(); ++i) {
        indices[i] = stripsArray.GetValue(i);
      }
      draco.destroy(stripsArray);
    } else {
      const numFaces = dracoGeometry.num_faces();
      const numIndices = numFaces * 3;
      indices = new Uint32Array(numIndices);
      const ia = new draco.DracoInt32Array();
      for (let i = 0; i < numFaces; ++i) {
        decoder.GetFaceFromMesh(dracoGeometry, i, ia);
        const index = i * 3;
        indices[index] = ia.GetValue(0);
        indices[index + 1] = ia.GetValue(1);
        indices[index + 2] = ia.GetValue(2);
      }
      draco.destroy(ia);
    }
    return indices;
  }
  static Kp(engine, primitive, rnBuffers, gltfModel, map) {
    var _a, _b;
    const bufferView = gltfModel.bufferViews[(_a = primitive.extensions) == null ? void 0 : _a.KHR_draco_mesh_compression.bufferView];
    const rnBufferView = this.oq(bufferView, rnBuffers[bufferView.buffer]);
    const arraybufferOfBufferView = new Uint8Array(rnBufferView.getUint8Array()).buffer;
    const draco = new DracoDecoderModule();
    const decoder = new draco.Decoder();
    const dracoGeometry = this.Lp(draco, decoder, arraybufferOfBufferView);
    if (dracoGeometry == null) {
      draco.destroy(dracoGeometry);
      draco.destroy(decoder);
      return void 0;
    }
    const numPoints = dracoGeometry.num_points();
    const rnBufferForDraco = this.er(primitive, numPoints);
    const primitiveMode = PrimitiveMode.from(primitive.mode);
    let isTriangleStrip = false;
    if (primitiveMode === PrimitiveMode.TriangleStrip) {
      isTriangleStrip = true;
    }
    const indices = this.dr(draco, decoder, dracoGeometry, isTriangleStrip);
    const indicesRnAccessor = this.Eq(
      engine,
      primitive.indicesObject,
      1,
      rnBufferForDraco
    );
    for (let i = 0; i < indices.length; i++) {
      indicesRnAccessor.setScalar(i, indices[i], {});
    }
    for (const attributeName in primitive.attributes) {
      const dracoAttributeId = (_b = primitive.extensions) == null ? void 0 : _b.KHR_draco_mesh_compression.attributes[attributeName];
      const attributeGltf2Accessor = primitive.attributesObjects[attributeName];
      let attributeRnAccessor;
      if (Is.not.exist(dracoAttributeId)) {
        attributeRnAccessor = this.mq(engine, attributeGltf2Accessor, rnBuffers);
      } else {
        const compositionNum = CompositionType.fromString(attributeGltf2Accessor.type).getNumberOfComponents();
        attributeRnAccessor = this.Eq(
          engine,
          attributeGltf2Accessor,
          compositionNum,
          rnBufferForDraco
        );
        const dracoAttributePointer = decoder.GetAttributeByUniqueId(dracoGeometry, dracoAttributeId);
        const decompressedAttributeData = new draco.DracoFloat32Array();
        decoder.GetAttributeFloatForAllPoints(dracoGeometry, dracoAttributePointer, decompressedAttributeData);
        for (let i = 0; i < numPoints; i++) {
          if (compositionNum === 1) {
            attributeRnAccessor.setScalar(i, decompressedAttributeData.GetValue(i * compositionNum), {});
          } else if (compositionNum === 2) {
            attributeRnAccessor.setVec2(
              i,
              decompressedAttributeData.GetValue(i * compositionNum),
              decompressedAttributeData.GetValue(i * compositionNum + 1),
              {}
            );
          } else if (compositionNum === 3) {
            attributeRnAccessor.setVec3(
              i,
              decompressedAttributeData.GetValue(i * compositionNum),
              decompressedAttributeData.GetValue(i * compositionNum + 1),
              decompressedAttributeData.GetValue(i * compositionNum + 2),
              {}
            );
          } else if (compositionNum === 4) {
            attributeRnAccessor.setVec4(
              i,
              decompressedAttributeData.GetValue(i * compositionNum),
              decompressedAttributeData.GetValue(i * compositionNum + 1),
              decompressedAttributeData.GetValue(i * compositionNum + 2),
              decompressedAttributeData.GetValue(i * compositionNum + 3),
              {}
            );
          }
        }
        draco.destroy(decompressedAttributeData);
      }
      if (Is.exist(attributeGltf2Accessor.sparse)) {
        this.setSparseAccessor(attributeGltf2Accessor, attributeRnAccessor);
      }
      const joinedString = VertexAttribute.toVertexAttributeSemanticJoinedStringAsGltfStyle(
        VertexAttribute.fromString(attributeName)
      );
      map.set(joinedString, attributeRnAccessor);
    }
    draco.destroy(dracoGeometry);
    draco.destroy(decoder);
    return indicesRnAccessor;
  }
  /**
   * Sets the KHR_texture_transform of a texture info to three material parameters.
   * @deprecated The glTF importer sets texture transforms from the glTF bindings of the material type's schema
   * (`gltf` options, see `importGltfMaterialParams`). Kept for compatibility; it will be removed with the untyped
   * material API.
   * @param textureJson - The texture info
   * @param rnMaterial - The material
   * @param textureTransformScaleShaderSemantic - The parameter of the scale
   * @param textureTransformOffsetShaderSemantic - The parameter of the offset
   * @param textureTransformRotationShaderSemantic - The parameter of the rotation
   */
  static _setupTextureTransform(textureJson, rnMaterial, textureTransformScaleShaderSemantic, textureTransformOffsetShaderSemantic, textureTransformRotationShaderSemantic) {
    var _a, _b, _c, _d;
    const transformJson = (_a = textureJson == null ? void 0 : textureJson.extensions) == null ? void 0 : _a.KHR_texture_transform;
    if (transformJson == null) {
      return;
    }
    const scale = (_b = transformJson.scale) != null ? _b : [1, 1];
    const offset = (_c = transformJson.offset) != null ? _c : [0, 0];
    setParamByName(rnMaterial, textureTransformScaleShaderSemantic, Vector2.fromCopy2(scale[0], scale[1]));
    setParamByName(rnMaterial, textureTransformOffsetShaderSemantic, Vector2.fromCopy2(offset[0], offset[1]));
    setParamByName(rnMaterial, textureTransformRotationShaderSemantic, (_d = transformJson.rotation) != null ? _d : 0);
  }
  static er(primitive, numPoints) {
    var _a;
    let byteLengthOfBufferForDraco = 0;
    if (Is.exist(primitive.indices)) {
      const count = primitive.indicesObject.count;
      byteLengthOfBufferForDraco += count * 4;
    }
    const drcAttributes = (_a = primitive.extensions) == null ? void 0 : _a.KHR_draco_mesh_compression.attributes;
    for (const attributeName in primitive.attributes) {
      if (drcAttributes[attributeName] == null) {
        continue;
      }
      const accessor = primitive.attributesObjects[attributeName];
      const compositionNum = CompositionType.fromString(accessor.type).getNumberOfComponents();
      const attributeByteLength = numPoints * compositionNum * 4;
      byteLengthOfBufferForDraco += attributeByteLength;
    }
    return new Buffer({
      byteLength: byteLengthOfBufferForDraco,
      buffer: new ArrayBuffer(byteLengthOfBufferForDraco),
      name: "Draco",
      byteAlign: 4,
      bufferUsage: BufferUse.CPUGeneric,
      indexOfTheBufferUsage: 0
    });
  }
};
export {
  ModelConverter
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaW1wb3J0ZXIvTW9kZWxDb252ZXJ0ZXIudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB0eXBlIHsgQW5pbWF0aW9uUGF0aE5hbWUsIEFuaW1hdGlvblNhbXBsZXIsIEFuaW1hdGlvblRyYWNrTmFtZSB9IGZyb20gJy4uLy4uL3R5cGVzL0FuaW1hdGlvblR5cGVzJztcbmltcG9ydCB0eXBlIHsgQnl0ZSwgQ291bnQsIEluZGV4LCBTaXplLCBUeXBlZEFycmF5LCBWZWN0b3JDb21wb25lbnROIH0gZnJvbSAnLi4vLi4vdHlwZXMvQ29tbW9uVHlwZXMnO1xuaW1wb3J0IHtcbiAgdHlwZSBHbHRmTG9hZE9wdGlvbixcbiAgdHlwZSBLSFJfbGlnaHRzX3B1bmN0dWFsX0xpZ2h0LFxuICB0eXBlIEtIUl9ub2RlX3Zpc2liaWxpdHksXG4gIHR5cGUgUmhvZG9uaXRlQW1iaWVudExpZ2h0RXh0cmFzLFxuICBUYWdHbHRmMk5vZGVJbmRleCxcbiAgVGFnS2hyTm9kZVZpc2liaWxpdHlFbmFibGVkLFxuICBUYWdLaHJOb2RlVmlzaWJpbGl0eVZpc2libGUsXG59IGZyb20gJy4uLy4uL3R5cGVzL2dsVEYyJztcbmltcG9ydCB0eXBlIHsgTm9kZUpTT04gfSBmcm9tICcuLi8uLi90eXBlcy9Ob2RlSlNPTic7XG5pbXBvcnQgdHlwZSB7XG4gIFJuTTIsXG4gIFJuTTJBY2Nlc3NvcixcbiAgUm5NMkFuaW1hdGlvbixcbiAgUm5NMkFuaW1hdGlvbkNoYW5uZWwsXG4gIFJuTTJBbmltYXRpb25TYW1wbGVyLFxuICBSbk0yQnVmZmVyVmlldyxcbiAgUm5NMkNhbWVyYSxcbiAgUm5NMkltYWdlLFxuICBSbk0yTWF0ZXJpYWwsXG4gIFJuTTJNZXNoLFxuICBSbk0yTm9kZSxcbiAgUm5NMlByaW1pdGl2ZSxcbiAgUm5NMlNwYXJzZUluZGljZXMsXG4gIFJuTTJUZXh0dXJlSW5mbyxcbiAgUm5NMlRleHR1cmVTYW1wbGVyLFxufSBmcm9tICcuLi8uLi90eXBlcy9Sbk0yJztcbmltcG9ydCB0eXBlIHsgVnJtMHhNYXRlcmlhbFByb3BlcnR5IH0gZnJvbSAnLi4vLi4vdHlwZXMvVlJNMHgnO1xuaW1wb3J0IHR5cGUgeyBWcm0xX01hdGVyaWFsIH0gZnJvbSAnLi4vLi4vdHlwZXMvVlJNQ19tYXRlcmlhbHNfbXRvb24nO1xuaW1wb3J0IHsgQW5pbWF0aW9uQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9BbmltYXRpb24vQW5pbWF0aW9uQ29tcG9uZW50JztcbmltcG9ydCB7IEFuaW1hdGlvblN0YXRlQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9BbmltYXRpb25TdGF0ZS9BbmltYXRpb25TdGF0ZUNvbXBvbmVudCc7XG5pbXBvcnQgeyBCbGVuZFNoYXBlQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9CbGVuZFNoYXBlL0JsZW5kU2hhcGVDb21wb25lbnQnO1xuaW1wb3J0IHR5cGUgeyBJQmxlbmRTaGFwZUVudGl0eU1ldGhvZHMgfSBmcm9tICcuLi9jb21wb25lbnRzL0JsZW5kU2hhcGUvSUJsZW5kU2hhcGVFbnRpdHknO1xuaW1wb3J0IHsgY3JlYXRlQ2FtZXJhRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9DYW1lcmEvY3JlYXRlQ2FtZXJhRW50aXR5JztcbmltcG9ydCB7IGNyZWF0ZUxpZ2h0RW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9MaWdodC9jcmVhdGVMaWdodEVudGl0eSc7XG5pbXBvcnQgeyBMaWdodENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTGlnaHQvTGlnaHRDb21wb25lbnQnO1xuaW1wb3J0IHsgTWVzaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvTWVzaC9NZXNoQ29tcG9uZW50JztcbmltcG9ydCB7IGNyZWF0ZU1lc2hFbnRpdHkgfSBmcm9tICcuLi9jb21wb25lbnRzL01lc2hSZW5kZXJlci9jcmVhdGVNZXNoRW50aXR5JztcbmltcG9ydCB7IGNyZWF0ZUdyb3VwRW50aXR5IH0gZnJvbSAnLi4vY29tcG9uZW50cy9TY2VuZUdyYXBoL2NyZWF0ZUdyb3VwRW50aXR5JztcbmltcG9ydCB0eXBlIHsgU2NlbmVHcmFwaENvbXBvbmVudCB9IGZyb20gJy4uL2NvbXBvbmVudHMvU2NlbmVHcmFwaC9TY2VuZUdyYXBoQ29tcG9uZW50JztcbmltcG9ydCB7IFNrZWxldGFsQ29tcG9uZW50IH0gZnJvbSAnLi4vY29tcG9uZW50cy9Ta2VsZXRhbC9Ta2VsZXRhbENvbXBvbmVudCc7XG5pbXBvcnQgeyBBbHBoYU1vZGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9BbHBoYU1vZGUnO1xuaW1wb3J0IHsgQW5pbWF0aW9uSW50ZXJwb2xhdGlvbiB9IGZyb20gJy4uL2RlZmluaXRpb25zL0FuaW1hdGlvbkludGVycG9sYXRpb24nO1xuaW1wb3J0IHsgQnVmZmVyVXNlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvQnVmZmVyVXNlJztcbmltcG9ydCB7IENhbWVyYVR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9DYW1lcmFUeXBlJztcbmltcG9ydCB7IENvbXBvbmVudFR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9Db21wb25lbnRUeXBlJztcbmltcG9ydCB7IENvbXBvc2l0aW9uVHlwZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL0NvbXBvc2l0aW9uVHlwZSc7XG5pbXBvcnQgeyBMaWdodFR5cGUgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9MaWdodFR5cGUnO1xuaW1wb3J0IHsgUHJpbWl0aXZlTW9kZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1ByaW1pdGl2ZU1vZGUnO1xuaW1wb3J0IHsgU2RmU2hhcGVUeXBlIH0gZnJvbSAnLi4vZGVmaW5pdGlvbnMvU2RmU2hhcGVUeXBlJztcbmltcG9ydCB0eXBlIHsgU2hhZGVyU2VtYW50aWNzTmFtZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1NoYWRlclNlbWFudGljcyc7XG5pbXBvcnQgeyBTaGFkaW5nTW9kZWwgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9TaGFkaW5nTW9kZWwnO1xuaW1wb3J0IHR5cGUgeyBUZXh0dXJlQ29sb3JTcGFjZSB9IGZyb20gJy4uL2RlZmluaXRpb25zL1RleHR1cmVDb2xvclNwYWNlJztcbmltcG9ydCB7IFRleHR1cmVQYXJhbWV0ZXIgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9UZXh0dXJlUGFyYW1ldGVyJztcbmltcG9ydCB7IFZlcnRleEF0dHJpYnV0ZSwgdHlwZSBWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcgfSBmcm9tICcuLi9kZWZpbml0aW9ucy9WZXJ0ZXhBdHRyaWJ1dGUnO1xuaW1wb3J0IHsgTWVzaCB9IGZyb20gJy4uL2dlb21ldHJ5L01lc2gnO1xuaW1wb3J0IHsgUHJpbWl0aXZlIH0gZnJvbSAnLi4vZ2VvbWV0cnkvUHJpbWl0aXZlJztcbmltcG9ydCB0eXBlIHtcbiAgSUFuaW1hdGlvbkVudGl0eSxcbiAgSUNhbWVyYUVudGl0eSxcbiAgSUxpZ2h0RW50aXR5LFxuICBJTWVzaEVudGl0eSxcbiAgSVJheW1hcmNoaW5nRW50aXR5LFxuICBJU2NlbmVHcmFwaEVudGl0eSxcbn0gZnJvbSAnLi4vaGVscGVycy9FbnRpdHlIZWxwZXInO1xuaW1wb3J0IHsgYXR0YWNoTGlnaHRTaGFkb3dDYW1lcmEgfSBmcm9tICcuLi9oZWxwZXJzL0VudGl0eUhlbHBlcic7XG5pbXBvcnQgeyBjcmVhdGVDbGFzc2ljVWJlck1hdGVyaWFsIH0gZnJvbSAnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbCc7XG5pbXBvcnQgeyBjcmVhdGVQYnJVYmVyTWF0ZXJpYWwgfSBmcm9tICcuLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVQYnJVYmVyTWF0ZXJpYWwnO1xuaW1wb3J0IHsgZ2V0R2x0Zk1hdGVyaWFsQmluZGluZ3NPZiwgUGJyVWJlciB9IGZyb20gJy4uL2hlbHBlcnMvbWF0ZXJpYWxzL1BiclViZXJNYXRlcmlhbFR5cGUnO1xuaW1wb3J0IHR5cGUgeyBNYXRlcmlhbCB9IGZyb20gJy4uL21hdGVyaWFscy9jb3JlL01hdGVyaWFsJztcbmltcG9ydCB7IGJpbmRBbmltYXRlZFZhbHVlLCB0eXBlIE1hdGVyaWFsVHlwZVNjaGVtYSwgc2V0UGFyYW1CeU5hbWUgfSBmcm9tICcuLi9tYXRlcmlhbHMvc2NoZW1hL2RlZmluZU1hdGVyaWFsVHlwZSc7XG5pbXBvcnQgeyBnZXRHbHRmVGV4dHVyZUZlYXR1cmVzIH0gZnJvbSAnLi4vbWF0ZXJpYWxzL3NjaGVtYS9HbHRmTWF0ZXJpYWxCaW5kaW5ncyc7XG5pbXBvcnQgeyBBbmltYXRlZFF1YXRlcm5pb24gfSBmcm9tICcuLi9tYXRoL0FuaW1hdGVkUXVhdGVybmlvbic7XG5pbXBvcnQgeyBBbmltYXRlZFNjYWxhciB9IGZyb20gJy4uL21hdGgvQW5pbWF0ZWRTY2FsYXInO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3IyIH0gZnJvbSAnLi4vbWF0aC9BbmltYXRlZFZlY3RvcjInO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3IzIH0gZnJvbSAnLi4vbWF0aC9BbmltYXRlZFZlY3RvcjMnO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3I0IH0gZnJvbSAnLi4vbWF0aC9BbmltYXRlZFZlY3RvcjQnO1xuaW1wb3J0IHsgQW5pbWF0ZWRWZWN0b3JOIH0gZnJvbSAnLi4vbWF0aC9BbmltYXRlZFZlY3Rvck4nO1xuaW1wb3J0IHR5cGUgeyBJQW5pbWF0ZWRWYWx1ZSB9IGZyb20gJy4uL21hdGgvSUFuaW1hdGVkVmFsdWUnO1xuaW1wb3J0IHsgTWF0aFV0aWwgfSBmcm9tICcuLi9tYXRoL01hdGhVdGlsJztcbmltcG9ydCB7IE1hdHJpeDQ0IH0gZnJvbSAnLi4vbWF0aC9NYXRyaXg0NCc7XG5pbXBvcnQgeyBRdWF0ZXJuaW9uIH0gZnJvbSAnLi4vbWF0aC9RdWF0ZXJuaW9uJztcbmltcG9ydCB7IFNjYWxhciB9IGZyb20gJy4uL21hdGgvU2NhbGFyJztcbmltcG9ydCB7IFZlY3RvcjIgfSBmcm9tICcuLi9tYXRoL1ZlY3RvcjInO1xuaW1wb3J0IHsgVmVjdG9yMyB9IGZyb20gJy4uL21hdGgvVmVjdG9yMyc7XG5pbXBvcnQgdHlwZSB7IEFjY2Vzc29yIH0gZnJvbSAnLi4vbWVtb3J5L0FjY2Vzc29yJztcbmltcG9ydCB7IEJ1ZmZlciB9IGZyb20gJy4uL21lbW9yeS9CdWZmZXInO1xuaW1wb3J0IHR5cGUgeyBCdWZmZXJWaWV3IH0gZnJvbSAnLi4vbWVtb3J5L0J1ZmZlclZpZXcnO1xuaW1wb3J0IHsgRGF0YVV0aWwgfSBmcm9tICcuLi9taXNjL0RhdGFVdGlsJztcbmltcG9ydCB7IElzIH0gZnJvbSAnLi4vbWlzYy9Jcyc7XG5pbXBvcnQgeyBMb2dnZXIgfSBmcm9tICcuLi9taXNjL0xvZ2dlcic7XG5pbXBvcnQgdHlwZSB7IFJlbmRlclBhc3MgfSBmcm9tICcuLi9yZW5kZXJlci9SZW5kZXJQYXNzJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vc3lzdGVtL0VuZ2luZSc7XG5pbXBvcnQgeyBTYW1wbGVyIH0gZnJvbSAnLi4vdGV4dHVyZXMvU2FtcGxlcic7XG5pbXBvcnQgeyBUZXh0dXJlIH0gZnJvbSAnLi4vdGV4dHVyZXMvVGV4dHVyZSc7XG5pbXBvcnQgeyBkZXRlY3RCb25lRGF0YVR5cGVGb3JTa2luIH0gZnJvbSAnLi9Cb25lRGF0YVR5cGVEZXRlY3Rvcic7XG5pbXBvcnQgeyBnZXRHbHRmSW1hZ2VDb2xvclNwYWNlcywgaW1wb3J0R2x0Zk1hdGVyaWFsUGFyYW1zIH0gZnJvbSAnLi9HbHRmTWF0ZXJpYWxQYXJhbXNJbXBvcnRlcic7XG5pbXBvcnQgeyBwcmVsb2FkS2hyUGh5c2ljc1N1cHBvcnQsIHNldHVwS2hyU3RhdGljQ29sbGlkZXJzIH0gZnJvbSAnLi9LaHJQaHlzaWNzSW1wb3J0ZXInO1xuaW1wb3J0IHsgUmhvZG9uaXRlSW1wb3J0RXh0ZW5zaW9uIH0gZnJvbSAnLi9SaG9kb25pdGVJbXBvcnRFeHRlbnNpb24nO1xuXG5kZWNsYXJlIGxldCBEcmFjb0RlY29kZXJNb2R1bGU6IGFueTtcblxudHlwZSBDcmVhdGVNVG9vbjB4TWF0ZXJpYWwgPSB0eXBlb2YgaW1wb3J0KCcuLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVNVG9vbjB4TWF0ZXJpYWwnKS5jcmVhdGVNVG9vbjB4TWF0ZXJpYWw7XG50eXBlIENyZWF0ZU1Ub29uMU1hdGVyaWFsID0gdHlwZW9mIGltcG9ydCgnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlTVRvb24xTWF0ZXJpYWwnKS5jcmVhdGVNVG9vbjFNYXRlcmlhbDtcblxuLyoqXG4gKiBNVG9vbiBtYXRlcmlhbCBpbXBsZW1lbnRhdGlvbnMgYXJlIGxvYWRlZCBvbiBkZW1hbmQuIFRoZXkgcHVsbCBpbiB0aGUgTVRvb24gc2hhZGVycyBhbmQgbWF0ZXJpYWwgY29udGVudHMsIHdoaWNoXG4gKiBhIHBsYWluIGdsVEYgbW9kZWwgbmV2ZXIgdXNlcy4gVGhlIGltcG9ydGVyIHByZWxvYWRzIHRoZW0gYmVmb3JlIGdlbmVyYXRpbmcgbWF0ZXJpYWxzIHdoZW4gdGhlIG1vZGVsIGFjdHVhbGx5XG4gKiBjb250YWlucyBWUk0gbWF0ZXJpYWxzLCBzbyB0aGUgc3luY2hyb25vdXMgbWF0ZXJpYWwgZnVuY3Rpb25zIGNhbiBjYWxsIHRoZW0gdGhyb3VnaCB0aGVzZSB2YXJpYWJsZXMuXG4gKi9cbmxldCBjcmVhdGVNVG9vbjB4TWF0ZXJpYWxJbXBsOiBDcmVhdGVNVG9vbjB4TWF0ZXJpYWwgfCB1bmRlZmluZWQ7XG5sZXQgY3JlYXRlTVRvb24xTWF0ZXJpYWxJbXBsOiBDcmVhdGVNVG9vbjFNYXRlcmlhbCB8IHVuZGVmaW5lZDtcbi8qKiBUaGUgc2NoZW1hIG9mIGBNVG9vbjFgLCBsb2FkZWQgd2l0aCBgY3JlYXRlTVRvb24xTWF0ZXJpYWxgLCB0byBjbGFzc2lmeSB0aGUgaW1hZ2VzIG9mIGl0cyBnbFRGIHRleHR1cmVzLiAqL1xubGV0IG1Ub29uMVNjaGVtYUltcGw6IE1hdGVyaWFsVHlwZVNjaGVtYSB8IHVuZGVmaW5lZDtcblxudHlwZSBSYXltYXJjaGluZ0NvbXBvbmVudENsYXNzID0gdHlwZW9mIGltcG9ydCgnLi4vY29tcG9uZW50cy9SYXltYXJjaGluZy9SYXltYXJjaGluZ0NvbXBvbmVudCcpLlJheW1hcmNoaW5nQ29tcG9uZW50O1xuXG4vKipcbiAqIFRoZSByYXltYXJjaGluZyBjb21wb25lbnQgKGFuZCBpdHMgU0RGIGV2YWx1YXRvcikgaXMgbG9hZGVkIG9ubHkgZm9yIG1vZGVscyB0aGF0IHVzZSB0aGUgUkhPRE9OSVRFX3JheW1hcmNoaW5nXG4gKiBleHRlbnNpb24uIEEgcGxhaW4gZ2xURiBhcHBsaWNhdGlvbiBuZXZlciBwYXlzIGZvciBpdC5cbiAqL1xubGV0IHJheW1hcmNoaW5nQ29tcG9uZW50Q2xhc3M6IFJheW1hcmNoaW5nQ29tcG9uZW50Q2xhc3MgfCB1bmRlZmluZWQ7XG5sZXQgcmF5bWFyY2hpbmdDb21wb25lbnRQcm9taXNlOiBQcm9taXNlPHZvaWQ+IHwgdW5kZWZpbmVkO1xuXG4vKipcbiAqIEEgY29udmVydGVyIGNsYXNzIGZyb20gZ2xURjIgbW9kZWwgdG8gUmhvZG9uaXRlIE5hdGl2ZSBkYXRhXG4gKi9cbmV4cG9ydCBjbGFzcyBNb2RlbENvbnZlcnRlciB7XG4gIHByaXZhdGUgY29uc3RydWN0b3IoKSB7fVxuXG4gIC8qKlxuICAgKiBHZW5lcmF0ZXMgYSBncm91cCBlbnRpdHkgZm9yIHRoZSBnbFRGIG1vZGVsXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEByZXR1cm5zIEEgc2NlbmUgZ3JhcGggZW50aXR5IGNvbmZpZ3VyZWQgYXMgYSBncm91cFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZUdyb3VwRW50aXR5KGVuZ2luZTogRW5naW5lLCBnbHRmTW9kZWw6IFJuTTIpOiBJU2NlbmVHcmFwaEVudGl0eSB7XG4gICAgY29uc3QgZW50aXR5ID0gY3JlYXRlR3JvdXBFbnRpdHkoZW5naW5lKTtcbiAgICB0aGlzLmFkZFRhZ3MoZW50aXR5LCBnbHRmTW9kZWwpO1xuICAgIHJldHVybiBlbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogQWRkcyBzb3VyY2UgdHlwZSBhbmQgdmVyc2lvbiB0YWdzIHRvIGFuIGVudGl0eSBiYXNlZCBvbiB0aGUgZ2xURiBtb2RlbFxuICAgKiBAcGFyYW0gZW50aXR5IC0gVGhlIGVudGl0eSB0byBhZGQgdGFncyB0b1xuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgY29udGFpbmluZyBhc3NldCBpbmZvcm1hdGlvblxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYWRkVGFncyhlbnRpdHk6IElTY2VuZUdyYXBoRW50aXR5LCBnbHRmTW9kZWw6IFJuTTIpIHtcbiAgICBlbnRpdHkudHJ5VG9TZXRUYWcoe1xuICAgICAgdGFnOiAnU291cmNlVHlwZScsXG4gICAgICB2YWx1ZTogZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEuZmlsZVR5cGUhLFxuICAgIH0pO1xuICAgIGVudGl0eS50cnlUb1NldFRhZyh7XG4gICAgICB0YWc6ICdTb3VyY2VUeXBlVmVyc2lvbicsXG4gICAgICB2YWx1ZTogZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEudmVyc2lvbiEsXG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgbWVzaCBlbnRpdHkgZm9yIHRoZSBnbFRGIG1vZGVsXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEByZXR1cm5zIEEgbWVzaCBlbnRpdHkgd2l0aCBhcHByb3ByaWF0ZSB0YWdzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dlbmVyYXRlTWVzaEVudGl0eShlbmdpbmU6IEVuZ2luZSwgZ2x0Zk1vZGVsOiBSbk0yKTogSU1lc2hFbnRpdHkge1xuICAgIGNvbnN0IGVudGl0eSA9IGNyZWF0ZU1lc2hFbnRpdHkoZW5naW5lKTtcbiAgICB0aGlzLmFkZFRhZ3MoZW50aXR5LCBnbHRmTW9kZWwpO1xuICAgIHJldHVybiBlbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGEgY2FtZXJhIGVudGl0eSBmb3IgdGhlIGdsVEYgbW9kZWxcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHJldHVybnMgQSBjYW1lcmEgZW50aXR5IHdpdGggYXBwcm9wcmlhdGUgdGFnc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZUNhbWVyYUVudGl0eShlbmdpbmU6IEVuZ2luZSwgZ2x0Zk1vZGVsOiBSbk0yKTogSUNhbWVyYUVudGl0eSB7XG4gICAgY29uc3QgZW50aXR5ID0gY3JlYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgdHJ1ZSk7XG4gICAgdGhpcy5hZGRUYWdzKGVudGl0eSwgZ2x0Zk1vZGVsKTtcbiAgICByZXR1cm4gZW50aXR5O1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBhIGxpZ2h0IGVudGl0eSBmb3IgdGhlIGdsVEYgbW9kZWxcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHJldHVybnMgQSBsaWdodCBlbnRpdHkgd2l0aCBhcHByb3ByaWF0ZSB0YWdzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dlbmVyYXRlTGlnaHRFbnRpdHkoZW5naW5lOiBFbmdpbmUsIGdsdGZNb2RlbDogUm5NMik6IElMaWdodEVudGl0eSB7XG4gICAgY29uc3QgZW50aXR5ID0gY3JlYXRlTGlnaHRFbnRpdHkoZW5naW5lKTtcbiAgICB0aGlzLmFkZFRhZ3MoZW50aXR5LCBnbHRmTW9kZWwpO1xuICAgIHJldHVybiBlbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBtYXRlcmlhbHMgZnJvbSB0aGUgZ2xURiBtb2RlbFxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcGFyYW0gcm5UZXh0dXJlcyAtIEFycmF5IG9mIFJob2Rvbml0ZSB0ZXh0dXJlc1xuICAgKiBAcGFyYW0gcm5TYW1wbGVycyAtIEFycmF5IG9mIFJob2Rvbml0ZSBzYW1wbGVyc1xuICAgKiBAcmV0dXJucyBBcnJheSBvZiBjb25maWd1cmVkIFJob2Rvbml0ZSBtYXRlcmlhbHNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0dXBNYXRlcmlhbHMoZW5naW5lOiBFbmdpbmUsIGdsdGZNb2RlbDogUm5NMiwgcm5UZXh0dXJlczogVGV4dHVyZVtdLCByblNhbXBsZXJzOiBTYW1wbGVyW10pIHtcbiAgICBjb25zdCBybk1hdGVyaWFsczogTWF0ZXJpYWxbXSA9IFtdO1xuICAgIGlmIChnbHRmTW9kZWwubWF0ZXJpYWxzICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3QgbWF0ZXJpYWwgb2YgZ2x0Zk1vZGVsLm1hdGVyaWFscykge1xuICAgICAgICBjb25zdCBybk1hdGVyaWFsID0gdGhpcy5fX3NldHVwTWF0ZXJpYWwoZW5naW5lLCBnbHRmTW9kZWwsIHJuVGV4dHVyZXMsIHJuU2FtcGxlcnMsIG1hdGVyaWFsKTtcbiAgICAgICAgcm5NYXRlcmlhbHMucHVzaChybk1hdGVyaWFsKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJuTWF0ZXJpYWxzO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIHRoZSBNVG9vbiBtYXRlcmlhbCBpbXBsZW1lbnRhdGlvbnMgb25seSB3aGVuIHRoZSBtb2RlbCBhY3R1YWxseSB1c2VzIFZSTSBtYXRlcmlhbHMuXG4gICAqIFRoaXMga2VlcHMgdGhlIE1Ub29uIG1hdGVyaWFsIGNvbnRlbnRzIGFuZCBzaGFkZXJzIG91dCBvZiBwbGFpbiBnbFRGIGFwcGxpY2F0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGEgdG8gaW5zcGVjdFxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIGFzeW5jIF9fcHJlbG9hZE1Ub29uTWF0ZXJpYWxTdXBwb3J0KGdsdGZNb2RlbDogUm5NMik6IFByb21pc2U8dm9pZD4ge1xuICAgIGNvbnN0IG1hdGVyaWFscyA9IGdsdGZNb2RlbC5tYXRlcmlhbHMgPz8gW107XG4gICAgY29uc3QgbmVlZHNNVG9vbjEgPSBtYXRlcmlhbHMuc29tZShtYXRlcmlhbCA9PiBtYXRlcmlhbC5leHRlbnNpb25zPy5WUk1DX21hdGVyaWFsc19tdG9vbiAhPSBudWxsKTtcbiAgICBjb25zdCBuZWVkc01Ub29uMHggPSBtYXRlcmlhbHMuc29tZShtYXRlcmlhbCA9PiB7XG4gICAgICBjb25zdCBtYXRlcmlhbFByb3BlcnRpZXMgPSBtYXRlcmlhbC5leHRyYXM/LnZybTB4TWF0ZXJpYWxQcm9wZXJ0eSBhcyBWcm0weE1hdGVyaWFsUHJvcGVydHkgfCB1bmRlZmluZWQ7XG4gICAgICByZXR1cm4gbWF0ZXJpYWxQcm9wZXJ0aWVzPy5zaGFkZXIgPT09ICdWUk0vTVRvb24nO1xuICAgIH0pO1xuXG4gICAgY29uc3QgbG9hZHM6IFByb21pc2U8dm9pZD5bXSA9IFtdO1xuICAgIGlmIChuZWVkc01Ub29uMSAmJiBjcmVhdGVNVG9vbjFNYXRlcmlhbEltcGwgPT0gbnVsbCkge1xuICAgICAgbG9hZHMucHVzaChcbiAgICAgICAgUHJvbWlzZS5hbGwoW1xuICAgICAgICAgIGltcG9ydCgnLi4vaGVscGVycy9tYXRlcmlhbHMvY3JlYXRlTVRvb24xTWF0ZXJpYWwnKSxcbiAgICAgICAgICBpbXBvcnQoJy4uL2hlbHBlcnMvbWF0ZXJpYWxzL01Ub29uMU1hdGVyaWFsVHlwZScpLFxuICAgICAgICBdKS50aGVuKChbZmFjdG9yeU1vZHVsZSwgdHlwZU1vZHVsZV0pID0+IHtcbiAgICAgICAgICBjcmVhdGVNVG9vbjFNYXRlcmlhbEltcGwgPSBmYWN0b3J5TW9kdWxlLmNyZWF0ZU1Ub29uMU1hdGVyaWFsO1xuICAgICAgICAgIG1Ub29uMVNjaGVtYUltcGwgPSB0eXBlTW9kdWxlLk1Ub29uMS5zY2hlbWE7XG4gICAgICAgIH0pXG4gICAgICApO1xuICAgIH1cbiAgICBpZiAobmVlZHNNVG9vbjB4ICYmIGNyZWF0ZU1Ub29uMHhNYXRlcmlhbEltcGwgPT0gbnVsbCkge1xuICAgICAgbG9hZHMucHVzaChcbiAgICAgICAgaW1wb3J0KCcuLi9oZWxwZXJzL21hdGVyaWFscy9jcmVhdGVNVG9vbjB4TWF0ZXJpYWwnKS50aGVuKG1vZHVsZSA9PiB7XG4gICAgICAgICAgY3JlYXRlTVRvb24weE1hdGVyaWFsSW1wbCA9IG1vZHVsZS5jcmVhdGVNVG9vbjB4TWF0ZXJpYWw7XG4gICAgICAgIH0pXG4gICAgICApO1xuICAgIH1cbiAgICBhd2FpdCBQcm9taXNlLmFsbChsb2Fkcyk7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgdGhlIHJheW1hcmNoaW5nIGNvbXBvbmVudCBvbmx5IHdoZW4gYSBub2RlIHVzZXMgdGhlIFJIT0RPTklURV9yYXltYXJjaGluZyBleHRlbnNpb24uXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhIHRvIGluc3BlY3RcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgYXN5bmMgcHJlbG9hZFJheW1hcmNoaW5nU3VwcG9ydChnbHRmTW9kZWw6IFJuTTIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCB1c2VzUmF5bWFyY2hpbmcgPSAoZ2x0Zk1vZGVsLm5vZGVzID8/IFtdKS5zb21lKG5vZGUgPT4ge1xuICAgICAgY29uc3QgZXh0ZW5zaW9ucyA9IG5vZGUuZXh0ZW5zaW9ucyBhcyB7IFJIT0RPTklURV9yYXltYXJjaGluZz86IHVua25vd24gfSB8IHVuZGVmaW5lZDtcbiAgICAgIHJldHVybiBleHRlbnNpb25zPy5SSE9ET05JVEVfcmF5bWFyY2hpbmcgIT0gbnVsbDtcbiAgICB9KTtcbiAgICBpZiAoIXVzZXNSYXltYXJjaGluZyB8fCByYXltYXJjaGluZ0NvbXBvbmVudENsYXNzICE9IG51bGwpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgaWYgKHJheW1hcmNoaW5nQ29tcG9uZW50UHJvbWlzZSA9PSBudWxsKSB7XG4gICAgICByYXltYXJjaGluZ0NvbXBvbmVudFByb21pc2UgPSBpbXBvcnQoJy4uL2NvbXBvbmVudHMvUmF5bWFyY2hpbmcvUmF5bWFyY2hpbmdDb21wb25lbnQnKS50aGVuKG1vZHVsZSA9PiB7XG4gICAgICAgIHJheW1hcmNoaW5nQ29tcG9uZW50Q2xhc3MgPSBtb2R1bGUuUmF5bWFyY2hpbmdDb21wb25lbnQ7XG4gICAgICB9KTtcbiAgICB9XG4gICAgYXdhaXQgcmF5bWFyY2hpbmdDb21wb25lbnRQcm9taXNlO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIHRoZSBzaGVlbiBMVVQgYmVmb3JlIG1hdGVyaWFscyBhcmUgY3JlYXRlZCB3aGVuIHRoZSBtb2RlbCB1c2VzIEtIUl9tYXRlcmlhbHNfc2hlZW4uXG4gICAqXG4gICAqIEEgV2ViR1BVIGJpbmQgZ3JvdXAgY3JlYXRlZCB3aGlsZSB0aGUgTFVUIHRleHR1cmUgaGFzIG5vIEdQVSByZXNvdXJjZSBrZWVwcyB0aGUgcGxhY2Vob2xkZXIgYmluZGluZywgc29cbiAgICogdGhlIGltcG9ydGVyIHdhaXRzIGZvciB0aGUgdGV4dHVyZSBpbnN0ZWFkIG9mIHJlbHlpbmcgb24gdGhlIGxhenkgYmFja2dyb3VuZCBsb2FkIGluIHRoZSBtYXRlcmlhbCBmYWN0b3J5LlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YSB0byBpbnNwZWN0XG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgYXN5bmMgX19wcmVsb2FkU2hlZW5MdXRUZXh0dXJlKGVuZ2luZTogRW5naW5lLCBnbHRmTW9kZWw6IFJuTTIpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBtYXRlcmlhbHMgPSBnbHRmTW9kZWwubWF0ZXJpYWxzID8/IFtdO1xuICAgIGNvbnN0IHVzZXNTaGVlbiA9IG1hdGVyaWFscy5zb21lKG1hdGVyaWFsID0+IG1hdGVyaWFsLmV4dGVuc2lvbnM/LktIUl9tYXRlcmlhbHNfc2hlZW4gIT0gbnVsbCk7XG4gICAgaWYgKCF1c2VzU2hlZW4pIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IGVuZ2luZS5kdW1teVRleHR1cmVzLmxvYWRTaGVlbkx1dFRleHR1cmUoKTtcbiAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgRmFpbGVkIHRvIGxvYWQgdGhlIHNoZWVuIExVVCB0ZXh0dXJlOiAke2Vycm9yfWApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHRleHR1cmVzIGZyb20gdGhlIGdsVEYgbW9kZWwgYXN5bmNocm9ub3VzbHlcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHJldHVybnMgUHJvbWlzZSByZXNvbHZpbmcgdG8gYXJyYXkgb2YgUmhvZG9uaXRlIHRleHR1cmVzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX3NldHVwVGV4dHVyZXMoZW5naW5lOiBFbmdpbmUsIGdsdGZNb2RlbDogUm5NMikge1xuICAgIGNvbnN0IHJuVGV4dHVyZXM6IFRleHR1cmVbXSA9IFtdO1xuICAgIGlmIChnbHRmTW9kZWwuaW1hZ2VzICE9IG51bGwpIHtcbiAgICAgIC8vIFRoZSBjb2xvciBzcGFjZSBvZiBlYWNoIGltYWdlIGNvbWVzIGZyb20gdGhlIG1hdGVyaWFsIHNsb3RzIHRoYXQgdXNlIGl0LCBhbmQgaXMgc2V0IGJlZm9yZSB0aGUgdXBsb2FkIHNvXG4gICAgICAvLyB0aGF0IHRoZSBzUkdCIGltYWdlcyBhcmUgc3RvcmVkIGluIGFuIHNSR0IgZm9ybWF0LlxuICAgICAgY29uc3QgY29sb3JTcGFjZXMgPSBnZXRHbHRmSW1hZ2VDb2xvclNwYWNlcyhcbiAgICAgICAgZ2x0Zk1vZGVsLm1hdGVyaWFscyA/PyBbXSxcbiAgICAgICAgZ2x0Zk1vZGVsLmltYWdlcy5sZW5ndGgsXG4gICAgICAgIGdsdGZNb2RlbC50ZXh0dXJlcyxcbiAgICAgICAgbWF0ZXJpYWxKc29uID0+IHRoaXMuX19tYXRlcmlhbFNjaGVtYU9mKGdsdGZNb2RlbCwgbWF0ZXJpYWxKc29uKVxuICAgICAgKTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgZ2x0Zk1vZGVsLmltYWdlcy5sZW5ndGg7IGkrKykge1xuICAgICAgICBjb25zdCByblRleHR1cmUgPSBhd2FpdCB0aGlzLl9jcmVhdGVUZXh0dXJlKGVuZ2luZSwgZ2x0Zk1vZGVsLmltYWdlc1tpXSwgZ2x0Zk1vZGVsLCB7XG4gICAgICAgICAgY29sb3JTcGFjZTogY29sb3JTcGFjZXNbaV0sXG4gICAgICAgIH0pO1xuICAgICAgICByblRleHR1cmVzLnB1c2gocm5UZXh0dXJlKTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJuVGV4dHVyZXM7XG4gIH1cblxuICAvKipcbiAgICogVGhlIHNjaGVtYSBvZiB0aGUgbWF0ZXJpYWwgdHlwZSB0aGF0IHtAbGluayBfX2dlbmVyYXRlQXBwcm9wcmlhdGVNYXRlcmlhbH0gY3JlYXRlcyBmb3IgYSBnbFRGIG1hdGVyaWFsIGFuZCBiaW5kc1xuICAgKiBpdHMgZ2xURiB0ZXh0dXJlcyB3aXRoOiBgUGJyVWJlcmAsIG9yIGBNVG9vbjFgIGZvciBhIGBWUk1DX21hdGVyaWFsc19tdG9vbmAgbWF0ZXJpYWwuIFVuZGVmaW5lZCB3aXRoIGEgbG9hZGVyXG4gICAqIGV4dGVuc2lvbiAoaXRzIGhvb2tzIG1heSByZXBsYWNlIHRoZSBtYXRlcmlhbHMgb3Igc2FtcGxlIHRoZSB0ZXh0dXJlcyBhcyB0aGV5IGxpa2UsIGFuZCBgaXNOZWVkZWRUb1VzZVRoaXNNYXRlcmlhbGBcbiAgICogaXMgZXZhbHVhdGVkIG9ubHkgd2hlbiB0aGUgbWF0ZXJpYWxzIGFyZSBjcmVhdGVkLCBzbyBpdCBpcyBub3QgY2FsbGVkIGhlcmUpLCBhIGRlZmF1bHQgbWF0ZXJpYWwgaGVscGVyLCBWUk0gMC54XG4gICAqIChpdHMgTVRvb24gdGV4dHVyZXMgYXJlIGNsYXNzaWZpZWQgYnkgYFZybTB4SW1wb3J0ZXJgKSwgYSBub2RlLWJhc2VkIG1hdGVyaWFsIG9yIGEgZ2xURiAxIG1hdGVyaWFsLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19tYXRlcmlhbFNjaGVtYU9mKGdsdGZNb2RlbDogUm5NMiwgbWF0ZXJpYWxKc29uOiBSbk0yTWF0ZXJpYWwpOiBNYXRlcmlhbFR5cGVTY2hlbWEgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJuTG9hZGVyT3B0aW9ucyA9IGdsdGZNb2RlbC5hc3NldC5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucztcbiAgICBpZiAocm5Mb2FkZXJPcHRpb25zICE9IG51bGwpIHtcbiAgICAgIGlmIChybkxvYWRlck9wdGlvbnMubG9hZGVyRXh0ZW5zaW9uICE9IG51bGwpIHtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIGlmIChybkxvYWRlck9wdGlvbnMuX19pc0ltcG9ydFZSTTB4IHx8IHJuTG9hZGVyT3B0aW9ucy5kZWZhdWx0TWF0ZXJpYWxIZWxwZXIgIT0gbnVsbCkge1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAobWF0ZXJpYWxKc29uLmV4dGVuc2lvbnM/LlZSTUNfbWF0ZXJpYWxzX210b29uICE9IG51bGwpIHtcbiAgICAgIC8vIFVuZGVmaW5lZCB3aGVuIE1Ub29uIGlzIG5vdCBsb2FkZWQ6IHRoZSBtYXRlcmlhbCB0aGVuIGZhbGxzIGJhY2sgdG8gYW5vdGhlciB0eXBlLlxuICAgICAgcmV0dXJuIGNyZWF0ZU1Ub29uMU1hdGVyaWFsSW1wbCAhPSBudWxsID8gbVRvb24xU2NoZW1hSW1wbCA6IHVuZGVmaW5lZDtcbiAgICB9XG4gICAgaWYgKFJob2Rvbml0ZUltcG9ydEV4dGVuc2lvbi5oYXNOb2RlQmFzZWRNYXRlcmlhbEV4dGVuc2lvbihtYXRlcmlhbEpzb24pKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gTnVtYmVyLnBhcnNlRmxvYXQoZ2x0Zk1vZGVsLmFzc2V0Py52ZXJzaW9uKSA+PSAyID8gUGJyVWJlci5zY2hlbWEgOiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBzYW1wbGVycyBmcm9tIHRoZSBnbFRGIG1vZGVsXG4gICAqIEBwYXJhbSBlbmdpbmUgLSBUaGUgZW5naW5lIGluc3RhbmNlXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEByZXR1cm5zIEFycmF5IG9mIFJob2Rvbml0ZSBzYW1wbGVyc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jcmVhdGVTYW1wbGVycyhlbmdpbmU6IEVuZ2luZSwgZ2x0Zk1vZGVsOiBSbk0yKSB7XG4gICAgY29uc3Qgcm5TYW1wbGVyczogU2FtcGxlcltdID0gW107XG4gICAgaWYgKGdsdGZNb2RlbC5zYW1wbGVycyAhPSBudWxsKSB7XG4gICAgICBmb3IgKGNvbnN0IHNhbXBsZXIgb2YgZ2x0Zk1vZGVsLnNhbXBsZXJzKSB7XG4gICAgICAgIGNvbnN0IHJuU2FtcGxlciA9IHRoaXMuX2NyZWF0ZVNhbXBsZXIoZW5naW5lLCBzYW1wbGVyKTtcbiAgICAgICAgcm5TYW1wbGVycy5wdXNoKHJuU2FtcGxlcik7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiByblNhbXBsZXJzO1xuICB9XG5cbiAgLyoqXG4gICAqIENvbnZlcnRzIGEgZ2xURiBtb2RlbCB0byBSaG9kb25pdGUgb2JqZWN0cyBzeW5jaHJvbm91c2x5ICh3aXRob3V0IHRleHR1cmUgbG9hZGluZylcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGEgdG8gY29udmVydFxuICAgKiBAcmV0dXJucyBUaGUgcm9vdCBncm91cCBlbnRpdHkgY29udGFpbmluZyB0aGUgY29udmVydGVkIHNjZW5lXG4gICAqL1xuICBzdGF0aWMgY29udmVydFRvUmhvZG9uaXRlT2JqZWN0U2ltcGxlKGVuZ2luZTogRW5naW5lLCBnbHRmTW9kZWw6IFJuTTIpIHtcbiAgICAoZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyBhcyBhbnkpLnJuTWVzaGVzQXRHbHRNZXNoSWR4ID0gW107XG5cbiAgICBjb25zdCBybkJ1ZmZlcnMgPSB0aGlzLl9fY3JlYXRlUm5CdWZmZXIoZ2x0Zk1vZGVsKTtcbiAgICBnbHRmTW9kZWwuYXNzZXQuZXh0cmFzIS5ybk1hdGVyaWFscyA9IHt9O1xuXG4gICAgY29uc3Qgcm5UZXh0dXJlczogVGV4dHVyZVtdID0gW107XG4gICAgY29uc3Qgcm5TYW1wbGVyczogU2FtcGxlcltdID0gW107XG5cbiAgICAvLyBNYXRlcmlhbHNcbiAgICBjb25zdCBybk1hdGVyaWFscyA9IHRoaXMuX19zZXR1cE1hdGVyaWFscyhlbmdpbmUsIGdsdGZNb2RlbCwgcm5UZXh0dXJlcywgcm5TYW1wbGVycyk7XG5cbiAgICAvLyBNZXNoLCBDYW1lcmEsIEdyb3VwLCAuLi5cbiAgICBjb25zdCB7IHJuRW50aXRpZXMsIHJuRW50aXRpZXNCeU5hbWVzIH0gPSB0aGlzLl9fc2V0dXBPYmplY3RzKFxuICAgICAgZW5naW5lLFxuICAgICAgZ2x0Zk1vZGVsLFxuICAgICAgcm5CdWZmZXJzLFxuICAgICAgcm5NYXRlcmlhbHMsXG4gICAgICByblRleHR1cmVzLFxuICAgICAgcm5TYW1wbGVyc1xuICAgICk7XG4gICAgZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEucm5FbnRpdGllcyA9IHJuRW50aXRpZXM7XG5cbiAgICAvLyBUcmFuc2Zvcm1cbiAgICB0aGlzLl9zZXR1cFRyYW5zZm9ybShnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgY29uc3Qgcm9vdEdyb3VwID0gdGhpcy5fX2dlbmVyYXRlR3JvdXBFbnRpdHkoZW5naW5lLCBnbHRmTW9kZWwpO1xuXG4gICAgLy8gQW5pbWF0aW9uXG4gICAgdGhpcy5fc2V0dXBBbmltYXRpb24oZW5naW5lLCBnbHRmTW9kZWwsIHJuRW50aXRpZXMsIHJuQnVmZmVycywgcm9vdEdyb3VwLCBybk1hdGVyaWFscyk7XG5cbiAgICAvLyBTa2VsZXRvblxuICAgIHRoaXMuX3NldHVwU2tlbGV0b24oZW5naW5lLCBnbHRmTW9kZWwsIHJuRW50aXRpZXMsIHJuQnVmZmVycyk7XG5cbiAgICAvLyBIaWVyYXJjaHlcbiAgICB0aGlzLl9zZXR1cEhpZXJhcmNoeShnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgc2V0dXBLaHJTdGF0aWNDb2xsaWRlcnMoZ2x0Zk1vZGVsLCBybkVudGl0aWVzKTtcblxuICAgIHRoaXMuX19zZXR1cE5vZGVWaXNpYmlsaXR5KGdsdGZNb2RlbCwgcm5FbnRpdGllcyk7XG5cbiAgICBpZiAoZ2x0Zk1vZGVsLnNjZW5lc1swXS5ub2Rlcykge1xuICAgICAgZm9yIChjb25zdCBub2Rlc0luZGV4IG9mIGdsdGZNb2RlbC5zY2VuZXNbMF0ubm9kZXMpIHtcbiAgICAgICAgY29uc3Qgc2cgPSBybkVudGl0aWVzW25vZGVzSW5kZXhdLmdldFNjZW5lR3JhcGgoKTtcbiAgICAgICAgcm9vdEdyb3VwLmdldFNjZW5lR3JhcGgoKS5hZGRDaGlsZChzZyk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKElzLm5vdC5leGlzdChnbHRmTW9kZWwuZXh0cmFzKSkge1xuICAgICAgKGdsdGZNb2RlbCBhcyBhbnkpLmV4dHJhcyA9IHt9O1xuICAgIH1cbiAgICBnbHRmTW9kZWwuZXh0cmFzLnJuRW50aXRpZXMgPSBybkVudGl0aWVzO1xuICAgIGdsdGZNb2RlbC5leHRyYXMucm5FbnRpdGllc0J5TmFtZXMgPSBybkVudGl0aWVzQnlOYW1lcztcblxuICAgIHJldHVybiByb290R3JvdXA7XG4gIH1cblxuICAvKipcbiAgICogQ29udmVydHMgYSBnbFRGIG1vZGVsIHRvIFJob2Rvbml0ZSBvYmplY3RzIGFzeW5jaHJvbm91c2x5ICh3aXRoIGZ1bGwgdGV4dHVyZSBsb2FkaW5nKVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YSB0byBjb252ZXJ0XG4gICAqIEByZXR1cm5zIFByb21pc2UgcmVzb2x2aW5nIHRvIHRoZSByb290IGdyb3VwIGVudGl0eSBjb250YWluaW5nIHRoZSBjb252ZXJ0ZWQgc2NlbmVcbiAgICovXG4gIHN0YXRpYyBhc3luYyBjb252ZXJ0VG9SaG9kb25pdGVPYmplY3QoZW5naW5lOiBFbmdpbmUsIGdsdGZNb2RlbDogUm5NMikge1xuICAgIChnbHRmTW9kZWwuYXNzZXQuZXh0cmFzIGFzIGFueSkucm5NZXNoZXNBdEdsdE1lc2hJZHggPSBbXTtcblxuICAgIGNvbnN0IHJuQnVmZmVycyA9IHRoaXMuX19jcmVhdGVSbkJ1ZmZlcihnbHRmTW9kZWwpO1xuICAgIGdsdGZNb2RlbC5hc3NldC5leHRyYXMhLnJuTWF0ZXJpYWxzID0ge307XG5cbiAgICAvLyBPcHRpb25hbCBtYXRlcmlhbCBpbXBsZW1lbnRhdGlvbnMgYW5kIHRoZSByYXltYXJjaGluZyBjb21wb25lbnQgc3RheSBvdXQgb2YgYXBwbGljYXRpb25zIHRoYXQgZG8gbm90IHVzZSB0aGVtLlxuICAgIC8vIE1Ub29uIGlzIGxvYWRlZCBiZWZvcmUgdGhlIHRleHR1cmVzOiBpdHMgc2NoZW1hIGNsYXNzaWZpZXMgdGhlIGNvbG9yIHNwYWNlIG9mIHRoZSBpbWFnZXMgdGhhdCBpdCBiaW5kcy5cbiAgICBhd2FpdCB0aGlzLl9fcHJlbG9hZE1Ub29uTWF0ZXJpYWxTdXBwb3J0KGdsdGZNb2RlbCk7XG5cbiAgICBjb25zdCByblRleHR1cmVzID0gYXdhaXQgdGhpcy5fX3NldHVwVGV4dHVyZXMoZW5naW5lLCBnbHRmTW9kZWwpO1xuICAgIGNvbnN0IHJuU2FtcGxlcnMgPSB0aGlzLl9fY3JlYXRlU2FtcGxlcnMoZW5naW5lLCBnbHRmTW9kZWwpO1xuXG4gICAgYXdhaXQgUmhvZG9uaXRlSW1wb3J0RXh0ZW5zaW9uLnByZWxvYWROb2RlQmFzZWRNYXRlcmlhbFN1cHBvcnQoZ2x0Zk1vZGVsKTtcbiAgICBhd2FpdCB0aGlzLnByZWxvYWRSYXltYXJjaGluZ1N1cHBvcnQoZ2x0Zk1vZGVsKTtcbiAgICBhd2FpdCB0aGlzLl9fcHJlbG9hZFNoZWVuTHV0VGV4dHVyZShlbmdpbmUsIGdsdGZNb2RlbCk7XG5cbiAgICAvLyBNYXRlcmlhbHNcbiAgICBjb25zdCBybk1hdGVyaWFscyA9IHRoaXMuX19zZXR1cE1hdGVyaWFscyhlbmdpbmUsIGdsdGZNb2RlbCwgcm5UZXh0dXJlcywgcm5TYW1wbGVycyk7XG5cbiAgICAvLyBNZXNoLCBDYW1lcmEsIEdyb3VwLCAuLi5cbiAgICBjb25zdCB7IHJuRW50aXRpZXMsIHJuRW50aXRpZXNCeU5hbWVzIH0gPSB0aGlzLl9fc2V0dXBPYmplY3RzKFxuICAgICAgZW5naW5lLFxuICAgICAgZ2x0Zk1vZGVsLFxuICAgICAgcm5CdWZmZXJzLFxuICAgICAgcm5NYXRlcmlhbHMsXG4gICAgICByblRleHR1cmVzLFxuICAgICAgcm5TYW1wbGVyc1xuICAgICk7XG4gICAgZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEucm5FbnRpdGllcyA9IHJuRW50aXRpZXM7XG5cbiAgICAvLyBUcmFuc2Zvcm1cbiAgICB0aGlzLl9zZXR1cFRyYW5zZm9ybShnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgY29uc3Qgcm9vdEdyb3VwID0gdGhpcy5fX2dlbmVyYXRlR3JvdXBFbnRpdHkoZW5naW5lLCBnbHRmTW9kZWwpO1xuXG4gICAgLy8gQW5pbWF0aW9uXG4gICAgdGhpcy5fc2V0dXBBbmltYXRpb24oZW5naW5lLCBnbHRmTW9kZWwsIHJuRW50aXRpZXMsIHJuQnVmZmVycywgcm9vdEdyb3VwLCBybk1hdGVyaWFscyk7XG5cbiAgICAvLyBTa2VsZXRvblxuICAgIHRoaXMuX3NldHVwU2tlbGV0b24oZW5naW5lLCBnbHRmTW9kZWwsIHJuRW50aXRpZXMsIHJuQnVmZmVycyk7XG5cbiAgICAvLyBIaWVyYXJjaHlcbiAgICB0aGlzLl9zZXR1cEhpZXJhcmNoeShnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgLy8gUmFwaWVyIGlzIGxvYWRlZCBvbmx5IGZvciBtb2RlbHMgdGhhdCB1c2UgS0hSX3BoeXNpY3NfcmlnaWRfYm9kaWVzLlxuICAgIGF3YWl0IHByZWxvYWRLaHJQaHlzaWNzU3VwcG9ydChnbHRmTW9kZWwpO1xuICAgIHNldHVwS2hyU3RhdGljQ29sbGlkZXJzKGdsdGZNb2RlbCwgcm5FbnRpdGllcyk7XG5cbiAgICB0aGlzLl9fc2V0dXBOb2RlVmlzaWJpbGl0eShnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgcm9vdEdyb3VwLnRyeVRvU2V0VW5pcXVlTmFtZSgnRmlsZVJvb3QnLCB0cnVlKTtcbiAgICByb290R3JvdXAudHJ5VG9TZXRUYWcoeyB0YWc6ICdPYmplY3RUeXBlJywgdmFsdWU6ICd0b3AnIH0pO1xuICAgIGlmIChnbHRmTW9kZWwuc2NlbmVzWzBdLm5vZGVzKSB7XG4gICAgICBmb3IgKGNvbnN0IG5vZGVzSW5kZXggb2YgZ2x0Zk1vZGVsLnNjZW5lc1swXS5ub2Rlcykge1xuICAgICAgICBjb25zdCBzZyA9IHJuRW50aXRpZXNbbm9kZXNJbmRleF0uZ2V0U2NlbmVHcmFwaCgpO1xuICAgICAgICByb290R3JvdXAuZ2V0U2NlbmVHcmFwaCgpLmFkZENoaWxkKHNnKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcz8ucm5Mb2FkZXJPcHRpb25zKSB7XG4gICAgICBjb25zdCBvcHRpb25zID0gZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEucm5Mb2FkZXJPcHRpb25zO1xuICAgICAgaWYgKG9wdGlvbnM/LmxvYWRlckV4dGVuc2lvbj8ubG9hZEV4dGVuc2lvbkluZm9BbmRTZXRUb1Jvb3RHcm91cCkge1xuICAgICAgICBvcHRpb25zLmxvYWRlckV4dGVuc2lvbi5sb2FkRXh0ZW5zaW9uSW5mb0FuZFNldFRvUm9vdEdyb3VwKHJvb3RHcm91cCwgZ2x0Zk1vZGVsKTtcbiAgICAgIH1cbiAgICAgIGlmIChvcHRpb25zPy5leHByZXNzaW9uKSB7XG4gICAgICAgIG9wdGlvbnMuZXhwcmVzc2lvbi50cnlUb1NldFRhZyh7XG4gICAgICAgICAgdGFnOiAnZ2x0Zk1vZGVsJyxcbiAgICAgICAgICB2YWx1ZTogZ2x0Zk1vZGVsLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyByb290R3JvdXAuYWxsTWVzaGVzID0gcm9vdEdyb3VwLnNlYXJjaEVsZW1lbnRzQnlUeXBlKE1fTWVzaCk7XG4gICAgcm9vdEdyb3VwLnRyeVRvU2V0VGFnKHsgdGFnOiAncm5FbnRpdGllcycsIHZhbHVlOiBybkVudGl0aWVzIH0pO1xuICAgIHJvb3RHcm91cC50cnlUb1NldFRhZyh7IHRhZzogJ3JuRW50aXRpZXNCeU5hbWVzJywgdmFsdWU6IHJuRW50aXRpZXNCeU5hbWVzIH0pO1xuICAgIHJvb3RHcm91cC50cnlUb1NldFRhZyh7IHRhZzogJ2dsdGZNb2RlbCcsIHZhbHVlOiBnbHRmTW9kZWwgfSk7XG4gICAgaWYgKElzLm5vdC5leGlzdChnbHRmTW9kZWwuZXh0cmFzKSkge1xuICAgICAgKGdsdGZNb2RlbCBhcyBhbnkpLmV4dHJhcyA9IHt9O1xuICAgIH1cbiAgICBnbHRmTW9kZWwuZXh0cmFzLnJuRW50aXRpZXMgPSBybkVudGl0aWVzO1xuICAgIGdsdGZNb2RlbC5leHRyYXMucm5FbnRpdGllc0J5TmFtZXMgPSBybkVudGl0aWVzQnlOYW1lcztcblxuICAgIC8vIEVmZmVrc2VlclxuICAgIFJob2Rvbml0ZUltcG9ydEV4dGVuc2lvbi5pbXBvcnRFZmZlY3Qocm9vdEdyb3VwLmVuZ2luZSwgZ2x0Zk1vZGVsLCByb290R3JvdXApO1xuXG4gICAgLy8gQmlsbGJvYXJkXG4gICAgUmhvZG9uaXRlSW1wb3J0RXh0ZW5zaW9uLmltcG9ydEJpbGxib2FyZChnbHRmTW9kZWwsIHJuRW50aXRpZXMpO1xuXG4gICAgaWYgKElzLmV4aXN0KGdsdGZNb2RlbC5leHRlbnNpb25zVXNlZCkpIHtcbiAgICAgIGlmIChnbHRmTW9kZWwuZXh0ZW5zaW9uc1VzZWQuaW5kZXhPZignVlJNQ192cm0nKSA+IDApIHtcbiAgICAgICAgLy8gdGhpcy5fX2dlbmVyYXRlVnJtTm9ybWFsaXplZFNrZWxldG9uKGdsdGZNb2RlbCwgcm5FbnRpdGllcyk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHJvb3RHcm91cDtcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIFJob2Rvbml0ZSBidWZmZXJzIGZyb20gZ2xURiBidWZmZXIgZGF0YVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgY29udGFpbmluZyBidWZmZXIgZGF0YVxuICAgKiBAcmV0dXJucyBBcnJheSBvZiBSaG9kb25pdGUgQnVmZmVyIG9iamVjdHNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY3JlYXRlUm5CdWZmZXIoZ2x0Zk1vZGVsOiBSbk0yKTogQnVmZmVyW10ge1xuICAgIGNvbnN0IHJuQnVmZmVycyA9IFtdO1xuICAgIGZvciAoY29uc3QgYnVmZmVyIG9mIGdsdGZNb2RlbC5idWZmZXJzID8/IFtdKSB7XG4gICAgICBjb25zdCBybkJ1ZmZlciA9IG5ldyBCdWZmZXIoe1xuICAgICAgICBieXRlTGVuZ3RoOiBidWZmZXIuYnl0ZUxlbmd0aCxcbiAgICAgICAgYnVmZmVyOiBidWZmZXIuYnVmZmVyIGFzIHVua25vd24gYXMgQXJyYXlCdWZmZXIsXG4gICAgICAgIG5hbWU6IGBnbHRmMkJ1ZmZlcl8wXygke2J1ZmZlci51cml9KWAsXG4gICAgICAgIGJ5dGVBbGlnbjogNCxcbiAgICAgICAgYnVmZmVyVXNhZ2U6IEJ1ZmZlclVzZS5DUFVHZW5lcmljLFxuICAgICAgICBpbmRleE9mVGhlQnVmZmVyVXNhZ2U6IDAsXG4gICAgICB9KTtcbiAgICAgIHJuQnVmZmVycy5wdXNoKHJuQnVmZmVyKTtcbiAgICB9XG4gICAgcmV0dXJuIHJuQnVmZmVycztcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHRyYW5zZm9ybSBwcm9wZXJ0aWVzIGZvciBlbnRpdGllcyBmcm9tIGdsVEYgbm9kZSBkYXRhXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEBwYXJhbSBncm91cHMgLSBBcnJheSBvZiBzY2VuZSBncmFwaCBlbnRpdGllcyB0byBhcHBseSB0cmFuc2Zvcm1zIHRvXG4gICAqL1xuICBzdGF0aWMgX3NldHVwVHJhbnNmb3JtKGdsdGZNb2RlbDogUm5NMiwgZ3JvdXBzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgZm9yIChjb25zdCBub2RlX2kgaW4gZ2x0Zk1vZGVsLm5vZGVzKSB7XG4gICAgICBjb25zdCBncm91cCA9IGdyb3Vwc1tub2RlX2ldO1xuICAgICAgY29uc3Qgbm9kZUpzb24gPSBnbHRmTW9kZWwubm9kZXNbbm9kZV9pXTtcbiAgICAgIGNvbnN0IGdyb3VwVHJhbnNmb3JtID0gZ3JvdXAuZ2V0VHJhbnNmb3JtKCkhO1xuICAgICAgaWYgKG5vZGVKc29uLnRyYW5zbGF0aW9uKSB7XG4gICAgICAgIGdyb3VwVHJhbnNmb3JtLmxvY2FsUG9zaXRpb24gPSBWZWN0b3IzLmZyb21Db3B5QXJyYXkoW1xuICAgICAgICAgIG5vZGVKc29uLnRyYW5zbGF0aW9uWzBdLFxuICAgICAgICAgIG5vZGVKc29uLnRyYW5zbGF0aW9uWzFdLFxuICAgICAgICAgIG5vZGVKc29uLnRyYW5zbGF0aW9uWzJdLFxuICAgICAgICBdKTtcbiAgICAgIH1cbiAgICAgIGlmIChub2RlSnNvbi5zY2FsZSkge1xuICAgICAgICBncm91cFRyYW5zZm9ybS5sb2NhbFNjYWxlID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFtub2RlSnNvbi5zY2FsZVswXSwgbm9kZUpzb24uc2NhbGVbMV0sIG5vZGVKc29uLnNjYWxlWzJdXSk7XG4gICAgICB9XG4gICAgICBpZiAobm9kZUpzb24ucm90YXRpb24pIHtcbiAgICAgICAgZ3JvdXBUcmFuc2Zvcm0ubG9jYWxSb3RhdGlvbiA9IFF1YXRlcm5pb24uZnJvbUNvcHk0KFxuICAgICAgICAgIG5vZGVKc29uLnJvdGF0aW9uWzBdLFxuICAgICAgICAgIG5vZGVKc29uLnJvdGF0aW9uWzFdLFxuICAgICAgICAgIG5vZGVKc29uLnJvdGF0aW9uWzJdLFxuICAgICAgICAgIG5vZGVKc29uLnJvdGF0aW9uWzNdXG4gICAgICAgICk7XG4gICAgICB9XG4gICAgICBpZiAobm9kZUpzb24ubWF0cml4KSB7XG4gICAgICAgIGdyb3VwVHJhbnNmb3JtLmxvY2FsTWF0cml4ID0gTWF0cml4NDQuZnJvbUNvcHlBcnJheUNvbHVtbk1ham9yKG5vZGVKc29uLm1hdHJpeCk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgdGhlIGhpZXJhcmNoeSByZWxhdGlvbnNoaXBzIGJldHdlZW4gZW50aXRpZXMgYmFzZWQgb24gZ2xURiBub2RlIHN0cnVjdHVyZVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcGFyYW0gcm5FbnRpdGllcyAtIEFycmF5IG9mIFJob2Rvbml0ZSBlbnRpdGllcyB0byBvcmdhbml6ZSBpbiBoaWVyYXJjaHlcbiAgICovXG4gIHN0YXRpYyBfc2V0dXBIaWVyYXJjaHkoZ2x0Zk1vZGVsOiBSbk0yLCBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgY29uc3QgZ3JvdXBTY2VuZUNvbXBvbmVudHMgPSBybkVudGl0aWVzLm1hcChncm91cCA9PiB7XG4gICAgICByZXR1cm4gZ3JvdXAuZ2V0U2NlbmVHcmFwaCgpITtcbiAgICB9KTtcblxuICAgIGZvciAoY29uc3Qgbm9kZV9pIGluIGdsdGZNb2RlbC5ub2Rlcykge1xuICAgICAgY29uc3QgcGFyZW50Tm9kZV9pID0gTnVtYmVyLnBhcnNlSW50KG5vZGVfaSwgMTApO1xuICAgICAgY29uc3QgZ2xURjJQYXJlbnROb2RlID0gZ2x0Zk1vZGVsLm5vZGVzW3BhcmVudE5vZGVfaV07XG4gICAgICBpZiAoSXMuZXhpc3QoZ2xURjJQYXJlbnROb2RlLmNoaWxkcmVuKSkge1xuICAgICAgICBjb25zdCByblBhcmVudFNjZW5lR3JhcGhDb21wb25lbnQgPSBncm91cFNjZW5lQ29tcG9uZW50c1twYXJlbnROb2RlX2ldO1xuICAgICAgICBmb3IgKGNvbnN0IGNoaWxkTm9kZV9pIG9mIGdsVEYyUGFyZW50Tm9kZS5jaGlsZHJlbikge1xuICAgICAgICAgIGNvbnN0IHJuQ2hpbGRTY2VuZUdyYXBoQ29tcG9uZW50ID0gZ3JvdXBTY2VuZUNvbXBvbmVudHNbY2hpbGROb2RlX2ldO1xuICAgICAgICAgIHJuUGFyZW50U2NlbmVHcmFwaENvbXBvbmVudC5hZGRDaGlsZChybkNoaWxkU2NlbmVHcmFwaENvbXBvbmVudCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3NldHVwTm9kZVZpc2liaWxpdHkoZ2x0Zk1vZGVsOiBSbk0yLCBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdKSB7XG4gICAgY29uc3QgdmlzaXRlZE5vZGVJbmRpY2VzID0gbmV3IFNldDxudW1iZXI+KCk7XG4gICAgY29uc3Qgc2NlbmVSb290Tm9kZUluZGljZXMgPSBnbHRmTW9kZWwuc2NlbmVzPy5bMF0/Lm5vZGVzID8/IFtdO1xuXG4gICAgZm9yIChjb25zdCBub2RlSW5kZXggb2Ygc2NlbmVSb290Tm9kZUluZGljZXMpIHtcbiAgICAgIHRoaXMuX19hcHBseU5vZGVWaXNpYmlsaXR5KGdsdGZNb2RlbCwgcm5FbnRpdGllcywgbm9kZUluZGV4LCB0cnVlLCB2aXNpdGVkTm9kZUluZGljZXMpO1xuICAgIH1cblxuICAgIGZvciAoY29uc3Qgbm9kZUluZGV4U3RyaW5nIGluIGdsdGZNb2RlbC5ub2Rlcykge1xuICAgICAgY29uc3Qgbm9kZUluZGV4ID0gTnVtYmVyLnBhcnNlSW50KG5vZGVJbmRleFN0cmluZywgMTApO1xuICAgICAgaWYgKCF2aXNpdGVkTm9kZUluZGljZXMuaGFzKG5vZGVJbmRleCkpIHtcbiAgICAgICAgdGhpcy5fX2FwcGx5Tm9kZVZpc2liaWxpdHkoZ2x0Zk1vZGVsLCBybkVudGl0aWVzLCBub2RlSW5kZXgsIHRydWUsIHZpc2l0ZWROb2RlSW5kaWNlcyk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19hcHBseU5vZGVWaXNpYmlsaXR5KFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIG5vZGVJbmRleDogbnVtYmVyLFxuICAgIHBhcmVudFZpc2libGU6IGJvb2xlYW4sXG4gICAgdmlzaXRlZE5vZGVJbmRpY2VzOiBTZXQ8bnVtYmVyPlxuICApIHtcbiAgICBpZiAodmlzaXRlZE5vZGVJbmRpY2VzLmhhcyhub2RlSW5kZXgpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHZpc2l0ZWROb2RlSW5kaWNlcy5hZGQobm9kZUluZGV4KTtcblxuICAgIGNvbnN0IG5vZGUgPSBnbHRmTW9kZWwubm9kZXNbbm9kZUluZGV4XTtcbiAgICBjb25zdCBlbnRpdHkgPSBybkVudGl0aWVzW25vZGVJbmRleF07XG4gICAgaWYgKElzLm5vdC5leGlzdChub2RlKSB8fCBJcy5ub3QuZXhpc3QoZW50aXR5KSkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGxvY2FsVmlzaWJsZSA9IHRoaXMuX19nZXROb2RlVmlzaWJpbGl0eShub2RlKTtcbiAgICBlbnRpdHkudHJ5VG9TZXRUYWcoeyB0YWc6IFRhZ0tock5vZGVWaXNpYmlsaXR5VmlzaWJsZSwgdmFsdWU6IGxvY2FsVmlzaWJsZSB9KTtcbiAgICBpZiAoSXMuZXhpc3Qobm9kZS5leHRlbnNpb25zPy5LSFJfbm9kZV92aXNpYmlsaXR5KSkge1xuICAgICAgZW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiBUYWdLaHJOb2RlVmlzaWJpbGl0eUVuYWJsZWQsIHZhbHVlOiB0cnVlIH0pO1xuICAgIH1cbiAgICBlbnRpdHkuZ2V0U2NlbmVHcmFwaCgpLmlzVmlzaWJsZSA9IHBhcmVudFZpc2libGUgJiYgbG9jYWxWaXNpYmxlO1xuXG4gICAgZm9yIChjb25zdCBjaGlsZE5vZGVJbmRleCBvZiBub2RlLmNoaWxkcmVuID8/IFtdKSB7XG4gICAgICB0aGlzLl9fYXBwbHlOb2RlVmlzaWJpbGl0eShcbiAgICAgICAgZ2x0Zk1vZGVsLFxuICAgICAgICBybkVudGl0aWVzLFxuICAgICAgICBjaGlsZE5vZGVJbmRleCxcbiAgICAgICAgcGFyZW50VmlzaWJsZSAmJiBsb2NhbFZpc2libGUsXG4gICAgICAgIHZpc2l0ZWROb2RlSW5kaWNlc1xuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldE5vZGVWaXNpYmlsaXR5KG5vZGU6IFJuTTJOb2RlKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZXh0ZW5zaW9uID0gbm9kZS5leHRlbnNpb25zPy5LSFJfbm9kZV92aXNpYmlsaXR5IGFzIEtIUl9ub2RlX3Zpc2liaWxpdHkgfCB1bmRlZmluZWQ7XG4gICAgcmV0dXJuIGV4dGVuc2lvbj8udmlzaWJsZSA/PyB0cnVlO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYW5pbWF0aW9uIGRhdGEgZnJvbSBnbFRGIGFuaW1hdGlvbnNcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHBhcmFtIHJuRW50aXRpZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgZW50aXRpZXNcbiAgICogQHBhcmFtIHJuQnVmZmVycyAtIEFycmF5IG9mIFJob2Rvbml0ZSBidWZmZXJzXG4gICAqIEBwYXJhbSByb290R3JvdXAgLSBUaGUgcm9vdCBncm91cCBlbnRpdHlcbiAgICogQHBhcmFtIHJuTWF0ZXJpYWxzIC0gQXJyYXkgb2YgUmhvZG9uaXRlIG1hdGVyaWFsc1xuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfc2V0dXBBbmltYXRpb24oXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZ2x0Zk1vZGVsOiBSbk0yLFxuICAgIHJuRW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgcm5CdWZmZXJzOiBCdWZmZXJbXSxcbiAgICByb290R3JvdXA6IElTY2VuZUdyYXBoRW50aXR5LFxuICAgIHJuTWF0ZXJpYWxzOiBNYXRlcmlhbFtdXG4gICkge1xuICAgIGlmIChnbHRmTW9kZWwuYW5pbWF0aW9ucyA9PSBudWxsIHx8IGdsdGZNb2RlbC5hbmltYXRpb25zLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHJvb3RHcm91cC5lbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5hZGRDb21wb25lbnRUb0VudGl0eShBbmltYXRpb25TdGF0ZUNvbXBvbmVudCwgcm9vdEdyb3VwKTtcblxuICAgIGZvciAoY29uc3QgYW5pbWF0aW9uIG9mIGdsdGZNb2RlbC5hbmltYXRpb25zKSB7XG4gICAgICBmb3IgKGNvbnN0IHNhbXBsZXIgb2YgYW5pbWF0aW9uLnNhbXBsZXJzKSB7XG4gICAgICAgIHRoaXMuX3JlYWRCaW5hcnlGcm9tQWNjZXNzb3JBbmRTZXRJdFRvQWNjZXNzb3JFeHRyYXMoZW5naW5lLCBzYW1wbGVyLmlucHV0T2JqZWN0ISwgcm5CdWZmZXJzKTtcbiAgICAgICAgdGhpcy5fcmVhZEJpbmFyeUZyb21BY2Nlc3NvckFuZFNldEl0VG9BY2Nlc3NvckV4dHJhcyhlbmdpbmUsIHNhbXBsZXIub3V0cHV0T2JqZWN0ISwgcm5CdWZmZXJzKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IGFuaW1hdGlvbiBvZiBnbHRmTW9kZWwuYW5pbWF0aW9ucykge1xuICAgICAgZm9yIChjb25zdCBjaGFubmVsIG9mIGFuaW1hdGlvbi5jaGFubmVscykge1xuICAgICAgICBpZiAoSXMuZXhpc3QoY2hhbm5lbC5zYW1wbGVyT2JqZWN0KSkge1xuICAgICAgICAgIGNvbnN0IHNhbXBsZXJPYmplY3QgPSBjaGFubmVsLnNhbXBsZXJPYmplY3Q7XG4gICAgICAgICAgY29uc3QgYW5pbUlucHV0QXJyYXkgPSBzYW1wbGVyT2JqZWN0LmlucHV0T2JqZWN0IS5leHRyYXMhLnR5cGVkRGF0YUFycmF5ITtcbiAgICAgICAgICBjb25zdCBhbmltT3V0cHV0QXJyYXkgPSBzYW1wbGVyT2JqZWN0Lm91dHB1dE9iamVjdCEuZXh0cmFzIS50eXBlZERhdGFBcnJheSE7XG4gICAgICAgICAgY29uc3QgaW50ZXJwb2xhdGlvbiA9IHNhbXBsZXJPYmplY3QuaW50ZXJwb2xhdGlvbiA/PyAnTElORUFSJztcblxuICAgICAgICAgIGxldCBhbmltYXRpb25BdHRyaWJ1dGVUeXBlOiBBbmltYXRpb25QYXRoTmFtZSA9ICd1bmRlZmluZWQnO1xuICAgICAgICAgIGlmIChjaGFubmVsLnRhcmdldC5wYXRoID09PSAndHJhbnNsYXRpb24nKSB7XG4gICAgICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlID0gJ3RyYW5zbGF0ZSc7XG4gICAgICAgICAgfSBlbHNlIGlmIChjaGFubmVsLnRhcmdldC5wYXRoID09PSAncm90YXRpb24nKSB7XG4gICAgICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlID0gJ3F1YXRlcm5pb24nO1xuICAgICAgICAgIH0gZWxzZSBpZiAoY2hhbm5lbC50YXJnZXQucGF0aCA9PT0gJ3BvaW50ZXInKSB7XG4gICAgICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlID0gJ21hdGVyaWFsLyc7XG4gICAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAgIGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUgPSBjaGFubmVsLnRhcmdldC5wYXRoIGFzIEFuaW1hdGlvblBhdGhOYW1lO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGlmIChjaGFubmVsLnRhcmdldC5wYXRoID09PSAncG9pbnRlcicpIHtcbiAgICAgICAgICAgIE1vZGVsQ29udmVydGVyLl9fc2V0UG9pbnRlckFuaW1hdGlvbihcbiAgICAgICAgICAgICAgcm5FbnRpdGllcyxcbiAgICAgICAgICAgICAgY2hhbm5lbCxcbiAgICAgICAgICAgICAgc2FtcGxlck9iamVjdCxcbiAgICAgICAgICAgICAgYW5pbWF0aW9uLFxuICAgICAgICAgICAgICBhbmltSW5wdXRBcnJheSxcbiAgICAgICAgICAgICAgYW5pbU91dHB1dEFycmF5LFxuICAgICAgICAgICAgICBpbnRlcnBvbGF0aW9uLFxuICAgICAgICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlLFxuICAgICAgICAgICAgICBybk1hdGVyaWFscyxcbiAgICAgICAgICAgICAgZ2x0Zk1vZGVsXG4gICAgICAgICAgICApO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICBNb2RlbENvbnZlcnRlci5fX3NldE5vcm1hbEFuaW1hdGlvbihcbiAgICAgICAgICAgICAgcm5FbnRpdGllcyxcbiAgICAgICAgICAgICAgY2hhbm5lbCxcbiAgICAgICAgICAgICAgc2FtcGxlck9iamVjdCxcbiAgICAgICAgICAgICAgYW5pbWF0aW9uLFxuICAgICAgICAgICAgICBhbmltSW5wdXRBcnJheSxcbiAgICAgICAgICAgICAgYW5pbU91dHB1dEFycmF5LFxuICAgICAgICAgICAgICBpbnRlcnBvbGF0aW9uLFxuICAgICAgICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlXG4gICAgICAgICAgICApO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHBvaW50ZXItYmFzZWQgYW5pbWF0aW9uIGZvciBtYXRlcmlhbHMsIG5vZGVzLCBsaWdodHMsIGFuZCBjYW1lcmFzXG4gICAqIEBwYXJhbSBybkVudGl0aWVzIC0gQXJyYXkgb2YgUmhvZG9uaXRlIGVudGl0aWVzXG4gICAqIEBwYXJhbSBjaGFubmVsIC0gQW5pbWF0aW9uIGNoYW5uZWwgZGF0YVxuICAgKiBAcGFyYW0gc2FtcGxlck9iamVjdCAtIEFuaW1hdGlvbiBzYW1wbGVyIG9iamVjdFxuICAgKiBAcGFyYW0gYW5pbWF0aW9uIC0gQW5pbWF0aW9uIGRhdGFcbiAgICogQHBhcmFtIGFuaW1JbnB1dEFycmF5IC0gSW5wdXQgdGltZSB2YWx1ZXNcbiAgICogQHBhcmFtIGFuaW1PdXRwdXRBcnJheSAtIE91dHB1dCBhbmltYXRpb24gdmFsdWVzXG4gICAqIEBwYXJhbSBpbnRlcnBvbGF0aW9uIC0gSW50ZXJwb2xhdGlvbiBtZXRob2RcbiAgICogQHBhcmFtIGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUgLSBUeXBlIG9mIGFuaW1hdGlvbiBhdHRyaWJ1dGVcbiAgICogQHBhcmFtIHJuTWF0ZXJpYWxzIC0gQXJyYXkgb2YgUmhvZG9uaXRlIG1hdGVyaWFsc1xuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXRQb2ludGVyQW5pbWF0aW9uKFxuICAgIHJuRW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10sXG4gICAgY2hhbm5lbDogUm5NMkFuaW1hdGlvbkNoYW5uZWwsXG4gICAgc2FtcGxlck9iamVjdDogUm5NMkFuaW1hdGlvblNhbXBsZXIsXG4gICAgYW5pbWF0aW9uOiBSbk0yQW5pbWF0aW9uLFxuICAgIGFuaW1JbnB1dEFycmF5OiBGbG9hdDMyQXJyYXksXG4gICAgYW5pbU91dHB1dEFycmF5OiBGbG9hdDMyQXJyYXksXG4gICAgaW50ZXJwb2xhdGlvbjogc3RyaW5nLFxuICAgIGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGU6IEFuaW1hdGlvblBhdGhOYW1lLFxuICAgIHJuTWF0ZXJpYWxzOiBNYXRlcmlhbFtdLFxuICAgIGdsdGZNb2RlbDogUm5NMlxuICApIHtcbiAgICBjb25zdCBwb2ludGVyID0gY2hhbm5lbC50YXJnZXQuZXh0ZW5zaW9ucyEuS0hSX2FuaW1hdGlvbl9wb2ludGVyLnBvaW50ZXIgYXMgc3RyaW5nO1xuICAgIGNvbnN0IG1hdGNoTm9kZXMgPSBwb2ludGVyLm1hdGNoKC9eXFwvbm9kZXNcXC8oWzAtOV0rKVxcLy8pO1xuICAgIGNvbnN0IG1hdGNoTWF0ZXJpYWxzID0gcG9pbnRlci5tYXRjaCgvXlxcL21hdGVyaWFsc1xcLyhbMC05XSspXFwvLyk7XG4gICAgY29uc3QgbWF0Y2hMaWdodHMgPSBwb2ludGVyLm1hdGNoKC9eXFwvZXh0ZW5zaW9uc1xcL0tIUl9saWdodHNfcHVuY3R1YWxcXC9saWdodHNcXC8oWzAtOV0rKVxcLy8pO1xuICAgIGNvbnN0IG1hdGNoQ2FtZXJhcyA9IHBvaW50ZXIubWF0Y2goL15cXC9jYW1lcmFzXFwvKFswLTldKylcXC8vKTtcbiAgICBpZiAobWF0Y2hNYXRlcmlhbHMpIHtcbiAgICAgIE1vZGVsQ29udmVydGVyLl9fc2V0UG9pbnRlckFuaW1hdGlvbk1hdGVyaWFscyhcbiAgICAgICAgbWF0Y2hNYXRlcmlhbHMsXG4gICAgICAgIHJuTWF0ZXJpYWxzLFxuICAgICAgICBwb2ludGVyLFxuICAgICAgICBzYW1wbGVyT2JqZWN0LFxuICAgICAgICBhbmltYXRpb24sXG4gICAgICAgIGFuaW1JbnB1dEFycmF5LFxuICAgICAgICBhbmltT3V0cHV0QXJyYXksXG4gICAgICAgIGludGVycG9sYXRpb24sXG4gICAgICAgIGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGVcbiAgICAgICk7XG4gICAgfSBlbHNlIGlmIChtYXRjaE5vZGVzKSB7XG4gICAgICBNb2RlbENvbnZlcnRlci5fX3NldFBvaW50ZXJBbmltYXRpb25Ob2RlcyhcbiAgICAgICAgbWF0Y2hOb2RlcyxcbiAgICAgICAgcm5FbnRpdGllcyxcbiAgICAgICAgcG9pbnRlcixcbiAgICAgICAgc2FtcGxlck9iamVjdCxcbiAgICAgICAgYW5pbWF0aW9uLFxuICAgICAgICBhbmltSW5wdXRBcnJheSxcbiAgICAgICAgYW5pbU91dHB1dEFycmF5LFxuICAgICAgICBpbnRlcnBvbGF0aW9uLFxuICAgICAgICBhbmltYXRpb25BdHRyaWJ1dGVUeXBlXG4gICAgICApO1xuICAgIH0gZWxzZSBpZiAobWF0Y2hMaWdodHMpIHtcbiAgICAgIE1vZGVsQ29udmVydGVyLl9fc2V0UG9pbnRlckFuaW1hdGlvbkxpZ2h0cyhcbiAgICAgICAgbWF0Y2hMaWdodHMsXG4gICAgICAgIHJuRW50aXRpZXMsXG4gICAgICAgIHBvaW50ZXIsXG4gICAgICAgIHNhbXBsZXJPYmplY3QsXG4gICAgICAgIGFuaW1hdGlvbixcbiAgICAgICAgYW5pbUlucHV0QXJyYXksXG4gICAgICAgIGFuaW1PdXRwdXRBcnJheSxcbiAgICAgICAgaW50ZXJwb2xhdGlvbixcbiAgICAgICAgYW5pbWF0aW9uQXR0cmlidXRlVHlwZSxcbiAgICAgICAgZ2x0Zk1vZGVsXG4gICAgICApO1xuICAgIH0gZWxzZSBpZiAobWF0Y2hDYW1lcmFzKSB7XG4gICAgICBNb2RlbENvbnZlcnRlci5fX3NldFBvaW50ZXJBbmltYXRpb25DYW1lcmFzKFxuICAgICAgICBtYXRjaENhbWVyYXMsXG4gICAgICAgIHJuRW50aXRpZXMsXG4gICAgICAgIHBvaW50ZXIsXG4gICAgICAgIHNhbXBsZXJPYmplY3QsXG4gICAgICAgIGFuaW1hdGlvbixcbiAgICAgICAgYW5pbUlucHV0QXJyYXksXG4gICAgICAgIGFuaW1PdXRwdXRBcnJheSxcbiAgICAgICAgaW50ZXJwb2xhdGlvbixcbiAgICAgICAgYW5pbWF0aW9uQXR0cmlidXRlVHlwZSxcbiAgICAgICAgZ2x0Zk1vZGVsXG4gICAgICApO1xuICAgIH0gZWxzZSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5pbmZvKCdOb3QgU3VwcG9ydGVkIEFuaW1hdGlvbiBQb2ludGVyIFR5cGUnKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBwb2ludGVyIGFuaW1hdGlvbiBmb3IgY2FtZXJhIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIG1hdGNoIC0gUmVnZXggbWF0Y2ggcmVzdWx0IGNvbnRhaW5pbmcgY2FtZXJhIGluZGV4XG4gICAqIEBwYXJhbSBybkVudGl0aWVzIC0gQXJyYXkgb2YgUmhvZG9uaXRlIGVudGl0aWVzXG4gICAqIEBwYXJhbSBwb2ludGVyIC0gQW5pbWF0aW9uIHBvaW50ZXIgc3RyaW5nXG4gICAqIEBwYXJhbSBzYW1wbGVyT2JqZWN0IC0gQW5pbWF0aW9uIHNhbXBsZXIgb2JqZWN0XG4gICAqIEBwYXJhbSBhbmltYXRpb24gLSBBbmltYXRpb24gZGF0YVxuICAgKiBAcGFyYW0gYW5pbUlucHV0QXJyYXkgLSBJbnB1dCB0aW1lIHZhbHVlc1xuICAgKiBAcGFyYW0gYW5pbU91dHB1dEFycmF5IC0gT3V0cHV0IGFuaW1hdGlvbiB2YWx1ZXNcbiAgICogQHBhcmFtIGludGVycG9sYXRpb24gLSBJbnRlcnBvbGF0aW9uIG1ldGhvZFxuICAgKiBAcGFyYW0gYW5pbWF0aW9uQXR0cmlidXRlVHlwZSAtIFR5cGUgb2YgYW5pbWF0aW9uIGF0dHJpYnV0ZVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXRQb2ludGVyQW5pbWF0aW9uQ2FtZXJhcyhcbiAgICBtYXRjaDogUmVnRXhwTWF0Y2hBcnJheSxcbiAgICBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIHBvaW50ZXI6IHN0cmluZyxcbiAgICBzYW1wbGVyT2JqZWN0OiBSbk0yQW5pbWF0aW9uU2FtcGxlcixcbiAgICBhbmltYXRpb246IFJuTTJBbmltYXRpb24sXG4gICAgYW5pbUlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBhbmltT3V0cHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBpbnRlcnBvbGF0aW9uOiBzdHJpbmcsXG4gICAgX2FuaW1hdGlvbkF0dHJpYnV0ZVR5cGU6IEFuaW1hdGlvblBhdGhOYW1lLFxuICAgIGdsdGZNb2RlbDogUm5NMlxuICApIHtcbiAgICBjb25zdCBjYW1lcmFJbmRleCA9IE51bWJlci5wYXJzZUludChtYXRjaFsxXSwgMTApO1xuICAgIGNvbnN0IG5vZGVzID0gZ2x0Zk1vZGVsLm5vZGVzO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbm9kZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGNvbnN0IG5vZGUgPSBub2Rlc1tpXTtcbiAgICAgIGlmIChub2RlLmNhbWVyYSA9PT0gY2FtZXJhSW5kZXgpIHtcbiAgICAgICAgY29uc3Qgcm5FbnRpdHkgPSBybkVudGl0aWVzW2ldO1xuICAgICAgICBjb25zdCBjYW1lcmFDb21wb25lbnQgPSBybkVudGl0eS50cnlUb0dldENhbWVyYSgpO1xuICAgICAgICBpZiAoSXMubm90LmV4aXN0KGNhbWVyYUNvbXBvbmVudCkpIHtcbiAgICAgICAgICB0aHJvdyBuZXcgRXJyb3IoYENhbWVyYUNvbXBvbmVudCBub3QgZm91bmQ6ICR7cG9pbnRlcn1gKTtcbiAgICAgICAgfVxuICAgICAgICBjb25zdCBvdXRwdXRDb21wb25lbnROID0gc2FtcGxlck9iamVjdC5vdXRwdXRPYmplY3QhLmV4dHJhcyEuY29tcG9uZW50TiE7XG4gICAgICAgIGNvbnN0IGFuaW1hdGlvblNhbXBsZXJzID0gbmV3IE1hcDxBbmltYXRpb25UcmFja05hbWUsIEFuaW1hdGlvblNhbXBsZXI+KCk7XG4gICAgICAgIGNvbnN0IHRyYWNrTmFtZSA9IElzLmV4aXN0KGFuaW1hdGlvbi5uYW1lKSA/IGFuaW1hdGlvbi5uYW1lIDogJ1VudGl0bGVkX0FuaW1hdGlvbic7XG4gICAgICAgIGNvbnN0IGFuaW1hdGlvblNhbXBsZXIgPSB7XG4gICAgICAgICAgaW5wdXQ6IGFuaW1JbnB1dEFycmF5LFxuICAgICAgICAgIG91dHB1dDogYW5pbU91dHB1dEFycmF5LFxuICAgICAgICAgIG91dHB1dENvbXBvbmVudE46IG91dHB1dENvbXBvbmVudE4gYXMgVmVjdG9yQ29tcG9uZW50TixcbiAgICAgICAgICBpbnRlcnBvbGF0aW9uTWV0aG9kOiBBbmltYXRpb25JbnRlcnBvbGF0aW9uLmZyb21TdHJpbmcoaW50ZXJwb2xhdGlvbiksXG4gICAgICAgIH07XG4gICAgICAgIGFuaW1hdGlvblNhbXBsZXJzLnNldCh0cmFja05hbWUsIGFuaW1hdGlvblNhbXBsZXIpO1xuXG4gICAgICAgIGxldCBhbmltYXRlZFZhbHVlOiBJQW5pbWF0ZWRWYWx1ZTtcbiAgICAgICAgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDEpIHtcbiAgICAgICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkU2NhbGFyKGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgICAgICB9IGVsc2UgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDIpIHtcbiAgICAgICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yMihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICAgICAgfSBlbHNlIGlmIChvdXRwdXRDb21wb25lbnROID09PSAzKSB7XG4gICAgICAgICAgYW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFZlY3RvcjMoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgICAgIH0gZWxzZSBpZiAob3V0cHV0Q29tcG9uZW50TiA9PT0gNCkge1xuICAgICAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRWZWN0b3I0KGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9uZW50IG51bWJlcjogJHtvdXRwdXRDb21wb25lbnROfWApO1xuICAgICAgICB9XG5cbiAgICAgICAgbGV0IGFuaW1hdGlvbkNvbXBvbmVudCA9IHJuRW50aXR5LnRyeVRvR2V0QW5pbWF0aW9uKCk7XG4gICAgICAgIGlmIChJcy5ub3QuZXhpc3QoYW5pbWF0aW9uQ29tcG9uZW50KSkge1xuICAgICAgICAgIGNvbnN0IG5ld1JuRW50aXR5ID0gcm5FbnRpdHkuZW5naW5lLmVudGl0eVJlcG9zaXRvcnkuYWRkQ29tcG9uZW50VG9FbnRpdHkoQW5pbWF0aW9uQ29tcG9uZW50LCBybkVudGl0eSk7XG4gICAgICAgICAgYW5pbWF0aW9uQ29tcG9uZW50ID0gbmV3Um5FbnRpdHkuZ2V0QW5pbWF0aW9uKCk7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocG9pbnRlci5pbmNsdWRlcygnem5lYXInKSkge1xuICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ2NhbWVyYV96bmVhcicsIGFuaW1hdGVkVmFsdWUpO1xuICAgICAgICB9IGVsc2UgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3pmYXInKSkge1xuICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ2NhbWVyYV96ZmFyJywgYW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgIH0gZWxzZSBpZiAocG9pbnRlci5pbmNsdWRlcygneWZvdicpKSB7XG4gICAgICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbignY2FtZXJhX2ZvdnknLCBhbmltYXRlZFZhbHVlKTtcbiAgICAgICAgfSBlbHNlIGlmIChwb2ludGVyLmluY2x1ZGVzKCd4bWFnJykpIHtcbiAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKCdjYW1lcmFfeG1hZycsIGFuaW1hdGVkVmFsdWUpO1xuICAgICAgICB9IGVsc2UgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3ltYWcnKSkge1xuICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ2NhbWVyYV95bWFnJywgYW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBwb2ludGVyIGFuaW1hdGlvbiBmb3IgbGlnaHQgcHJvcGVydGllc1xuICAgKiBAcGFyYW0gbWF0Y2ggLSBSZWdleCBtYXRjaCByZXN1bHQgY29udGFpbmluZyBsaWdodCBpbmRleFxuICAgKiBAcGFyYW0gcm5FbnRpdGllcyAtIEFycmF5IG9mIFJob2Rvbml0ZSBlbnRpdGllc1xuICAgKiBAcGFyYW0gcG9pbnRlciAtIEFuaW1hdGlvbiBwb2ludGVyIHN0cmluZ1xuICAgKiBAcGFyYW0gc2FtcGxlck9iamVjdCAtIEFuaW1hdGlvbiBzYW1wbGVyIG9iamVjdFxuICAgKiBAcGFyYW0gYW5pbWF0aW9uIC0gQW5pbWF0aW9uIGRhdGFcbiAgICogQHBhcmFtIGFuaW1JbnB1dEFycmF5IC0gSW5wdXQgdGltZSB2YWx1ZXNcbiAgICogQHBhcmFtIGFuaW1PdXRwdXRBcnJheSAtIE91dHB1dCBhbmltYXRpb24gdmFsdWVzXG4gICAqIEBwYXJhbSBpbnRlcnBvbGF0aW9uIC0gSW50ZXJwb2xhdGlvbiBtZXRob2RcbiAgICogQHBhcmFtIGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUgLSBUeXBlIG9mIGFuaW1hdGlvbiBhdHRyaWJ1dGVcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0UG9pbnRlckFuaW1hdGlvbkxpZ2h0cyhcbiAgICBtYXRjaDogUmVnRXhwTWF0Y2hBcnJheSxcbiAgICBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIHBvaW50ZXI6IHN0cmluZyxcbiAgICBzYW1wbGVyT2JqZWN0OiBSbk0yQW5pbWF0aW9uU2FtcGxlcixcbiAgICBhbmltYXRpb246IFJuTTJBbmltYXRpb24sXG4gICAgYW5pbUlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBhbmltT3V0cHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBpbnRlcnBvbGF0aW9uOiBzdHJpbmcsXG4gICAgX2FuaW1hdGlvbkF0dHJpYnV0ZVR5cGU6IEFuaW1hdGlvblBhdGhOYW1lLFxuICAgIGdsdGZNb2RlbDogUm5NMlxuICApIHtcbiAgICBjb25zdCBsaWdodEluZGV4ID0gTnVtYmVyLnBhcnNlSW50KG1hdGNoWzFdLCAxMCk7XG4gICAgY29uc3Qgbm9kZXMgPSBnbHRmTW9kZWwubm9kZXM7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBub2Rlcy5sZW5ndGg7IGkrKykge1xuICAgICAgY29uc3Qgbm9kZSA9IG5vZGVzW2ldO1xuICAgICAgaWYgKG5vZGUuZXh0ZW5zaW9ucz8uS0hSX2xpZ2h0c19wdW5jdHVhbCkge1xuICAgICAgICBjb25zdCBsaWdodElkeCA9IG5vZGUuZXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsLmxpZ2h0SW5kZXg7XG4gICAgICAgIGlmIChsaWdodElkeCA9PT0gbGlnaHRJbmRleCkge1xuICAgICAgICAgIGNvbnN0IHJuRW50aXR5ID0gcm5FbnRpdGllc1tpXTtcbiAgICAgICAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IHJuRW50aXR5LnRyeVRvR2V0TGlnaHQoKTtcbiAgICAgICAgICBpZiAoSXMubm90LmV4aXN0KGxpZ2h0Q29tcG9uZW50KSkge1xuICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBMaWdodENvbXBvbmVudCBub3QgZm91bmQ6ICR7cG9pbnRlcn1gKTtcbiAgICAgICAgICB9XG4gICAgICAgICAgY29uc3Qgb3V0cHV0Q29tcG9uZW50TiA9IHNhbXBsZXJPYmplY3Qub3V0cHV0T2JqZWN0IS5leHRyYXMhLmNvbXBvbmVudE4hO1xuICAgICAgICAgIGNvbnN0IGFuaW1hdGlvblNhbXBsZXJzID0gbmV3IE1hcDxBbmltYXRpb25UcmFja05hbWUsIEFuaW1hdGlvblNhbXBsZXI+KCk7XG4gICAgICAgICAgY29uc3QgdHJhY2tOYW1lID0gSXMuZXhpc3QoYW5pbWF0aW9uLm5hbWUpID8gYW5pbWF0aW9uLm5hbWUgOiAnVW50aXRsZWRfQW5pbWF0aW9uJztcbiAgICAgICAgICBjb25zdCBhbmltYXRpb25TYW1wbGVyID0ge1xuICAgICAgICAgICAgaW5wdXQ6IGFuaW1JbnB1dEFycmF5LFxuICAgICAgICAgICAgb3V0cHV0OiBhbmltT3V0cHV0QXJyYXksXG4gICAgICAgICAgICBvdXRwdXRDb21wb25lbnROOiBvdXRwdXRDb21wb25lbnROIGFzIFZlY3RvckNvbXBvbmVudE4sXG4gICAgICAgICAgICBpbnRlcnBvbGF0aW9uTWV0aG9kOiBBbmltYXRpb25JbnRlcnBvbGF0aW9uLmZyb21TdHJpbmcoaW50ZXJwb2xhdGlvbiksXG4gICAgICAgICAgfTtcbiAgICAgICAgICBhbmltYXRpb25TYW1wbGVycy5zZXQodHJhY2tOYW1lLCBhbmltYXRpb25TYW1wbGVyKTtcblxuICAgICAgICAgIGxldCBhbmltYXRlZFZhbHVlOiBJQW5pbWF0ZWRWYWx1ZTtcbiAgICAgICAgICBpZiAob3V0cHV0Q29tcG9uZW50TiA9PT0gMSkge1xuICAgICAgICAgICAgYW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFNjYWxhcihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICAgICAgICB9IGVsc2UgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDIpIHtcbiAgICAgICAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRWZWN0b3IyKGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgICAgICAgIH0gZWxzZSBpZiAob3V0cHV0Q29tcG9uZW50TiA9PT0gMykge1xuICAgICAgICAgICAgYW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFZlY3RvcjMoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgICAgICAgfSBlbHNlIGlmIChvdXRwdXRDb21wb25lbnROID09PSA0KSB7XG4gICAgICAgICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yNChhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBVbnN1cHBvcnRlZCBjb21wb25lbnQgbnVtYmVyOiAke291dHB1dENvbXBvbmVudE59YCk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgbGV0IGFuaW1hdGlvbkNvbXBvbmVudCA9IHJuRW50aXR5LnRyeVRvR2V0QW5pbWF0aW9uKCk7XG4gICAgICAgICAgaWYgKElzLm5vdC5leGlzdChhbmltYXRpb25Db21wb25lbnQpKSB7XG4gICAgICAgICAgICBjb25zdCBuZXdSbkVudGl0eSA9IHJuRW50aXR5LmVuZ2luZS5lbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5KEFuaW1hdGlvbkNvbXBvbmVudCwgcm5FbnRpdHkpO1xuICAgICAgICAgICAgYW5pbWF0aW9uQ29tcG9uZW50ID0gbmV3Um5FbnRpdHkuZ2V0QW5pbWF0aW9uKCk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ2NvbG9yJykpIHtcbiAgICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ2xpZ2h0X2NvbG9yJywgYW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgICAgfSBlbHNlIGlmIChwb2ludGVyLmluY2x1ZGVzKCdpbnRlbnNpdHknKSkge1xuICAgICAgICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbignbGlnaHRfaW50ZW5zaXR5JywgYW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgICAgfSBlbHNlIGlmIChwb2ludGVyLmluY2x1ZGVzKCdyYW5nZScpKSB7XG4gICAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKCdsaWdodF9yYW5nZScsIGFuaW1hdGVkVmFsdWUpO1xuICAgICAgICAgIH0gZWxzZSBpZiAocG9pbnRlci5pbmNsdWRlcygnc3BvdC9pbm5lckNvbmVBbmdsZScpKSB7XG4gICAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKCdsaWdodF9zcG90X2lubmVyQ29uZUFuZ2xlJywgYW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgICAgfSBlbHNlIGlmIChwb2ludGVyLmluY2x1ZGVzKCdzcG90L291dGVyQ29uZUFuZ2xlJykpIHtcbiAgICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ2xpZ2h0X3Nwb3Rfb3V0ZXJDb25lQW5nbGUnLCBhbmltYXRlZFZhbHVlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBwb2ludGVyIGFuaW1hdGlvbiBmb3Igbm9kZSBwcm9wZXJ0aWVzICh0cmFuc2Zvcm0sIHdlaWdodHMpXG4gICAqIEBwYXJhbSBtYXRjaCAtIFJlZ2V4IG1hdGNoIHJlc3VsdCBjb250YWluaW5nIG5vZGUgaW5kZXhcbiAgICogQHBhcmFtIHJuRW50aXRpZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgZW50aXRpZXNcbiAgICogQHBhcmFtIHBvaW50ZXIgLSBBbmltYXRpb24gcG9pbnRlciBzdHJpbmdcbiAgICogQHBhcmFtIHNhbXBsZXJPYmplY3QgLSBBbmltYXRpb24gc2FtcGxlciBvYmplY3RcbiAgICogQHBhcmFtIGFuaW1hdGlvbiAtIEFuaW1hdGlvbiBkYXRhXG4gICAqIEBwYXJhbSBhbmltSW5wdXRBcnJheSAtIElucHV0IHRpbWUgdmFsdWVzXG4gICAqIEBwYXJhbSBhbmltT3V0cHV0QXJyYXkgLSBPdXRwdXQgYW5pbWF0aW9uIHZhbHVlc1xuICAgKiBAcGFyYW0gaW50ZXJwb2xhdGlvbiAtIEludGVycG9sYXRpb24gbWV0aG9kXG4gICAqIEBwYXJhbSBhbmltYXRpb25BdHRyaWJ1dGVUeXBlIC0gVHlwZSBvZiBhbmltYXRpb24gYXR0cmlidXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NldFBvaW50ZXJBbmltYXRpb25Ob2RlcyhcbiAgICBtYXRjaDogUmVnRXhwTWF0Y2hBcnJheSxcbiAgICBybkVudGl0aWVzOiBJU2NlbmVHcmFwaEVudGl0eVtdLFxuICAgIHBvaW50ZXI6IHN0cmluZyxcbiAgICBzYW1wbGVyT2JqZWN0OiBSbk0yQW5pbWF0aW9uU2FtcGxlcixcbiAgICBhbmltYXRpb246IFJuTTJBbmltYXRpb24sXG4gICAgYW5pbUlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBhbmltT3V0cHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBpbnRlcnBvbGF0aW9uOiBzdHJpbmcsXG4gICAgX2FuaW1hdGlvbkF0dHJpYnV0ZVR5cGU6IEFuaW1hdGlvblBhdGhOYW1lXG4gICkge1xuICAgIGNvbnN0IG5vZGVJbmRleCA9IE51bWJlci5wYXJzZUludChtYXRjaFsxXSwgMTApO1xuICAgIGNvbnN0IHJuRW50aXR5ID0gcm5FbnRpdGllc1tub2RlSW5kZXhdO1xuICAgIGlmIChJcy5ub3QuZXhpc3Qocm5FbnRpdHkpKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYE5vZGUgbm90IGZvdW5kOiAke3BvaW50ZXJ9YCk7XG4gICAgfVxuICAgIGxldCBvdXRwdXRDb21wb25lbnROID0gc2FtcGxlck9iamVjdC5vdXRwdXRPYmplY3QhLmV4dHJhcyEuY29tcG9uZW50TiE7XG4gICAgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3dlaWdodHMnKSkge1xuICAgICAgY29uc3QgYmxlbmRTaGFwZUNvbXBvbmVudCA9IHJuRW50aXR5LnRyeVRvR2V0QmxlbmRTaGFwZSgpO1xuICAgICAgaWYgKElzLmV4aXN0KGJsZW5kU2hhcGVDb21wb25lbnQpKSB7XG4gICAgICAgIG91dHB1dENvbXBvbmVudE4gPSBibGVuZFNoYXBlQ29tcG9uZW50LndlaWdodHMubGVuZ3RoO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdGhyb3cgbmV3IEVycm9yKGBCbGVuZFNoYXBlQ29tcG9uZW50IG5vdCBmb3VuZDogJHtwb2ludGVyfWApO1xuICAgICAgfVxuICAgIH1cbiAgICBjb25zdCBhbmltYXRpb25TYW1wbGVycyA9IG5ldyBNYXA8QW5pbWF0aW9uVHJhY2tOYW1lLCBBbmltYXRpb25TYW1wbGVyPigpO1xuICAgIGNvbnN0IHRyYWNrTmFtZSA9IElzLmV4aXN0KGFuaW1hdGlvbi5uYW1lKSA/IGFuaW1hdGlvbi5uYW1lIDogJ1VudGl0bGVkX0FuaW1hdGlvbic7XG4gICAgY29uc3QgYW5pbWF0aW9uU2FtcGxlciA9IHtcbiAgICAgIGlucHV0OiBhbmltSW5wdXRBcnJheSxcbiAgICAgIG91dHB1dDogYW5pbU91dHB1dEFycmF5LFxuICAgICAgb3V0cHV0Q29tcG9uZW50Tjogb3V0cHV0Q29tcG9uZW50TiBhcyBWZWN0b3JDb21wb25lbnROLFxuICAgICAgaW50ZXJwb2xhdGlvbk1ldGhvZDogQW5pbWF0aW9uSW50ZXJwb2xhdGlvbi5mcm9tU3RyaW5nKGludGVycG9sYXRpb24pLFxuICAgIH07XG4gICAgYW5pbWF0aW9uU2FtcGxlcnMuc2V0KHRyYWNrTmFtZSwgYW5pbWF0aW9uU2FtcGxlcik7XG5cbiAgICBsZXQgYW5pbWF0ZWRWYWx1ZTogSUFuaW1hdGVkVmFsdWU7XG5cbiAgICBpZiAocG9pbnRlci5pbmNsdWRlcygnd2VpZ2h0cycpKSB7XG4gICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yTihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICB9IGVsc2UgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDEpIHtcbiAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRTY2FsYXIoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgfSBlbHNlIGlmIChvdXRwdXRDb21wb25lbnROID09PSAyKSB7XG4gICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yMihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICB9IGVsc2UgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDMpIHtcbiAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRWZWN0b3IzKGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgIH0gZWxzZSBpZiAob3V0cHV0Q29tcG9uZW50TiA9PT0gNCkge1xuICAgICAgYW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFZlY3RvcjQoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9uZW50IG51bWJlcjogJHtvdXRwdXRDb21wb25lbnROfWApO1xuICAgIH1cbiAgICBsZXQgYW5pbWF0aW9uQ29tcG9uZW50ID0gcm5FbnRpdHkudHJ5VG9HZXRBbmltYXRpb24oKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGFuaW1hdGlvbkNvbXBvbmVudCkpIHtcbiAgICAgIGNvbnN0IG5ld1JuRW50aXR5ID0gcm5FbnRpdHkuZW5naW5lLmVudGl0eVJlcG9zaXRvcnkuYWRkQ29tcG9uZW50VG9FbnRpdHkoQW5pbWF0aW9uQ29tcG9uZW50LCBybkVudGl0eSk7XG4gICAgICBhbmltYXRpb25Db21wb25lbnQgPSBuZXdSbkVudGl0eS5nZXRBbmltYXRpb24oKTtcbiAgICB9XG4gICAgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3JvdGF0aW9uJykpIHtcbiAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ3F1YXRlcm5pb24nLCBhbmltYXRlZFZhbHVlKTtcbiAgICB9IGVsc2UgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3RyYW5zbGF0aW9uJykpIHtcbiAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oJ3RyYW5zbGF0ZScsIGFuaW1hdGVkVmFsdWUpO1xuICAgIH0gZWxzZSBpZiAocG9pbnRlci5pbmNsdWRlcygnc2NhbGUnKSkge1xuICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbignc2NhbGUnLCBhbmltYXRlZFZhbHVlKTtcbiAgICB9IGVsc2UgaWYgKHBvaW50ZXIuaW5jbHVkZXMoJ3dlaWdodHMnKSkge1xuICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbignd2VpZ2h0cycsIGFuaW1hdGVkVmFsdWUpO1xuICAgIH0gZWxzZSBpZiAocG9pbnRlci5pbmNsdWRlcygnS0hSX25vZGVfdmlzaWJpbGl0eS92aXNpYmxlJykpIHtcbiAgICAgIHJuRW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiBUYWdLaHJOb2RlVmlzaWJpbGl0eUVuYWJsZWQsIHZhbHVlOiB0cnVlIH0pO1xuICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbigndmlzaWJpbGl0eScsIGFuaW1hdGVkVmFsdWUpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIHBvaW50ZXIgYW5pbWF0aW9uIGZvciBtYXRlcmlhbCBwcm9wZXJ0aWVzXG4gICAqIEBwYXJhbSBtYXRjaCAtIFJlZ2V4IG1hdGNoIHJlc3VsdCBjb250YWluaW5nIG1hdGVyaWFsIGluZGV4XG4gICAqIEBwYXJhbSBybk1hdGVyaWFscyAtIEFycmF5IG9mIFJob2Rvbml0ZSBtYXRlcmlhbHNcbiAgICogQHBhcmFtIHBvaW50ZXIgLSBBbmltYXRpb24gcG9pbnRlciBzdHJpbmdcbiAgICogQHBhcmFtIHNhbXBsZXJPYmplY3QgLSBBbmltYXRpb24gc2FtcGxlciBvYmplY3RcbiAgICogQHBhcmFtIGFuaW1hdGlvbiAtIEFuaW1hdGlvbiBkYXRhXG4gICAqIEBwYXJhbSBhbmltSW5wdXRBcnJheSAtIElucHV0IHRpbWUgdmFsdWVzXG4gICAqIEBwYXJhbSBhbmltT3V0cHV0QXJyYXkgLSBPdXRwdXQgYW5pbWF0aW9uIHZhbHVlc1xuICAgKiBAcGFyYW0gaW50ZXJwb2xhdGlvbiAtIEludGVycG9sYXRpb24gbWV0aG9kXG4gICAqIEBwYXJhbSBhbmltYXRpb25BdHRyaWJ1dGVUeXBlIC0gVHlwZSBvZiBhbmltYXRpb24gYXR0cmlidXRlXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NldFBvaW50ZXJBbmltYXRpb25NYXRlcmlhbHMoXG4gICAgbWF0Y2g6IFJlZ0V4cE1hdGNoQXJyYXksXG4gICAgcm5NYXRlcmlhbHM6IE1hdGVyaWFsW10sXG4gICAgcG9pbnRlcjogc3RyaW5nLFxuICAgIHNhbXBsZXJPYmplY3Q6IFJuTTJBbmltYXRpb25TYW1wbGVyLFxuICAgIGFuaW1hdGlvbjogUm5NMkFuaW1hdGlvbixcbiAgICBhbmltSW5wdXRBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIGFuaW1PdXRwdXRBcnJheTogRmxvYXQzMkFycmF5LFxuICAgIGludGVycG9sYXRpb246IHN0cmluZyxcbiAgICBfYW5pbWF0aW9uQXR0cmlidXRlVHlwZTogQW5pbWF0aW9uUGF0aE5hbWVcbiAgKSB7XG4gICAgY29uc3QgbWF0ZXJpYWxJbmRleCA9IE51bWJlci5wYXJzZUludChtYXRjaFsxXSwgMTApO1xuICAgIGNvbnN0IG1hdGVyaWFsID0gcm5NYXRlcmlhbHNbbWF0ZXJpYWxJbmRleF07XG4gICAgaWYgKElzLm5vdC5leGlzdChtYXRlcmlhbCkpIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgTWF0ZXJpYWwgbm90IGZvdW5kOiAke3BvaW50ZXJ9YCk7XG4gICAgfVxuICAgIGNvbnN0IG91dHB1dENvbXBvbmVudE4gPSBzYW1wbGVyT2JqZWN0Lm91dHB1dE9iamVjdCEuZXh0cmFzIS5jb21wb25lbnROITtcbiAgICBjb25zdCBhbmltYXRpb25TYW1wbGVycyA9IG5ldyBNYXA8QW5pbWF0aW9uVHJhY2tOYW1lLCBBbmltYXRpb25TYW1wbGVyPigpO1xuICAgIGNvbnN0IHRyYWNrTmFtZSA9IElzLmV4aXN0KGFuaW1hdGlvbi5uYW1lKSA/IGFuaW1hdGlvbi5uYW1lIDogJ1VudGl0bGVkX0FuaW1hdGlvbic7XG4gICAgY29uc3QgYW5pbWF0aW9uU2FtcGxlciA9IHtcbiAgICAgIGlucHV0OiBhbmltSW5wdXRBcnJheSxcbiAgICAgIG91dHB1dDogYW5pbU91dHB1dEFycmF5LFxuICAgICAgb3V0cHV0Q29tcG9uZW50Tjogb3V0cHV0Q29tcG9uZW50TiBhcyBWZWN0b3JDb21wb25lbnROLFxuICAgICAgaW50ZXJwb2xhdGlvbk1ldGhvZDogQW5pbWF0aW9uSW50ZXJwb2xhdGlvbi5mcm9tU3RyaW5nKGludGVycG9sYXRpb24pLFxuICAgIH07XG4gICAgYW5pbWF0aW9uU2FtcGxlcnMuc2V0KHRyYWNrTmFtZSwgYW5pbWF0aW9uU2FtcGxlcik7XG5cbiAgICBsZXQgYW5pbWF0ZWRWYWx1ZTogSUFuaW1hdGVkVmFsdWU7XG4gICAgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDEpIHtcbiAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRTY2FsYXIoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgfSBlbHNlIGlmIChvdXRwdXRDb21wb25lbnROID09PSAyKSB7XG4gICAgICBhbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yMihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICB9IGVsc2UgaWYgKG91dHB1dENvbXBvbmVudE4gPT09IDMpIHtcbiAgICAgIGFuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRWZWN0b3IzKGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgIH0gZWxzZSBpZiAob3V0cHV0Q29tcG9uZW50TiA9PT0gNCkge1xuICAgICAgYW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFZlY3RvcjQoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgVW5zdXBwb3J0ZWQgY29tcG9uZW50IG51bWJlcjogJHtvdXRwdXRDb21wb25lbnROfWApO1xuICAgIH1cbiAgICBjb25zdCBzaGFkZXJTZW1hbnRpY05hbWUgPSB0aGlzLl9fZ2V0QW5pbWF0ZWRNYXRlcmlhbFBhcmFtTmFtZShtYXRlcmlhbCwgcG9pbnRlci5zbGljZShtYXRjaFswXS5sZW5ndGggLSAxKSk7XG4gICAgaWYgKHNoYWRlclNlbWFudGljTmFtZSA9PSBudWxsKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGJpbmRBbmltYXRlZFZhbHVlKG1hdGVyaWFsLCBzaGFkZXJTZW1hbnRpY05hbWUsIGFuaW1hdGVkVmFsdWUpO1xuXG4gICAgY29uc3QgcHJpbWl0aXZlcyA9IG1hdGVyaWFsLmdldEJlbG9uZ1ByaW1pdGl2ZXMoKTtcbiAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiBwcmltaXRpdmVzLnZhbHVlcygpKSB7XG4gICAgICBpZiAoSXMuZXhpc3QocHJpbWl0aXZlLm1lc2gpKSB7XG4gICAgICAgIGNvbnN0IG1lc2ggPSBwcmltaXRpdmUubWVzaCBhcyBNZXNoO1xuICAgICAgICBjb25zdCBtZXNoRW50aXRpZXMgPSBtZXNoLm1lc2hFbnRpdGllc0lubmVyO1xuICAgICAgICBmb3IgKGNvbnN0IHJuRW50aXR5IG9mIG1lc2hFbnRpdGllcykge1xuICAgICAgICAgIGxldCBhbmltYXRpb25Db21wb25lbnQgPSBybkVudGl0eS50cnlUb0dldEFuaW1hdGlvbigpO1xuICAgICAgICAgIGlmIChJcy5ub3QuZXhpc3QoYW5pbWF0aW9uQ29tcG9uZW50KSkge1xuICAgICAgICAgICAgY29uc3QgbmV3Um5FbnRpdHkgPSBybkVudGl0eS5lbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5hZGRDb21wb25lbnRUb0VudGl0eShBbmltYXRpb25Db21wb25lbnQsIHJuRW50aXR5KTtcbiAgICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudCA9IG5ld1JuRW50aXR5LmdldEFuaW1hdGlvbigpO1xuICAgICAgICAgIH1cbiAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKGBtYXRlcmlhbC8ke3NoYWRlclNlbWFudGljTmFtZX1gLCBhbmltYXRlZFZhbHVlKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBwYXJhbWV0ZXIgYSBLSFJfYW5pbWF0aW9uX3BvaW50ZXIgYW5pbWF0ZXMgaW4gYSBtYXRlcmlhbC5cbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsXG4gICAqIEBwYXJhbSBwb2ludGVyIC0gVGhlIHBvaW50ZXIgcmVsYXRpdmUgdG8gdGhlIG1hdGVyaWFsLCBlLmcuIGAvcGJyTWV0YWxsaWNSb3VnaG5lc3MvYmFzZUNvbG9yRmFjdG9yYFxuICAgKiBAcmV0dXJucyBUaGUgcGFyYW1ldGVyIG5hbWUsIG9yIHVuZGVmaW5lZCB3aGVuIHRoZSBwb2ludGVyIHRhcmdldHMgYSBwcm9wZXJ0eSB0aGF0IGNhbm5vdCBiZSBhbmltYXRlZFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRBbmltYXRlZE1hdGVyaWFsUGFyYW1OYW1lKG1hdGVyaWFsOiBNYXRlcmlhbCwgcG9pbnRlcjogc3RyaW5nKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBiaW5kaW5ncyA9IGdldEdsdGZNYXRlcmlhbEJpbmRpbmdzT2YobWF0ZXJpYWwpO1xuICAgIGNvbnN0IGJpbmRpbmcgPSBiaW5kaW5ncy5ieVBvaW50ZXIocG9pbnRlcik7XG4gICAgaWYgKGJpbmRpbmcgIT0gbnVsbCkge1xuICAgICAgaWYgKCFiaW5kaW5nLmFuaW1hdGFibGUpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihgS0hSX2FuaW1hdGlvbl9wb2ludGVyOiB0aGUgbWF0ZXJpYWwgcHJvcGVydHkgJyR7cG9pbnRlcn0nIGNhbm5vdCBiZSBhbmltYXRlZC5gKTtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIHJldHVybiBiaW5kaW5nLnBhcmFtO1xuICAgIH1cbiAgICAvLyBBIHByb3BlcnR5IHdpdGhvdXQgYSBiaW5kaW5nIChhIG1hdGVyaWFsIG9mIGFub3RoZXIgdHlwZSwgYSB2ZW5kb3IgZXh0ZW5zaW9uKTogdGhlIHBhcmFtZXRlciBuYW1lZCBhZnRlciBpdCxcbiAgICAvLyBgPHRleHR1cmU+VHJhbnNmb3JtPE9mZnNldHxTY2FsZXxSb3RhdGlvbj5gIGZvciBhIEtIUl90ZXh0dXJlX3RyYW5zZm9ybSBwcm9wZXJ0eSwgZWxzZSBpdHMgbGFzdCBzZWdtZW50LlxuICAgIGNvbnN0IHRyYW5zZm9ybSA9IHBvaW50ZXIubWF0Y2goL1xcLyhbXi9dKylcXC9leHRlbnNpb25zXFwvS0hSX3RleHR1cmVfdHJhbnNmb3JtXFwvKG9mZnNldHxzY2FsZXxyb3RhdGlvbikkLyk7XG4gICAgY29uc3QgbmFtZSA9XG4gICAgICB0cmFuc2Zvcm0gIT0gbnVsbFxuICAgICAgICA/IGAke3RyYW5zZm9ybVsxXX1UcmFuc2Zvcm0ke3RyYW5zZm9ybVsyXS5jaGFyQXQoMCkudG9VcHBlckNhc2UoKX0ke3RyYW5zZm9ybVsyXS5zbGljZSgxKX1gXG4gICAgICAgIDogcG9pbnRlci5zcGxpdCgnLycpLnBvcCgpITtcbiAgICAvLyBBIHBhcmFtZXRlciBib3VuZCB0byBhbm90aGVyIGdsVEYgcHJvcGVydHkgaXMgbm90IGFuIGFsaWFzIG9mIHRoaXMgb25lOiBlLmcuIGEgdmVuZG9yIGV4dGVuc2lvbidzXG4gICAgLy8gJy9leHRlbnNpb25zL0VYVF94L3JvdWdobmVzc0ZhY3RvcicgbXVzdCBub3QgYW5pbWF0ZSB0aGUgY29yZSByb3VnaG5lc3MgZmFjdG9yLlxuICAgIGNvbnN0IG90aGVyID0gYmluZGluZ3MuYnlQYXJhbShuYW1lKTtcbiAgICBpZiAob3RoZXIgIT0gbnVsbCkge1xuICAgICAgTG9nZ2VyLmRlZmF1bHQud2FybihcbiAgICAgICAgYEtIUl9hbmltYXRpb25fcG9pbnRlcjogdGhlIG1hdGVyaWFsIHByb3BlcnR5ICcke3BvaW50ZXJ9JyBpcyBub3Qgc3VwcG9ydGVkICgnJHtuYW1lfScgaXMgYm91bmQgdG8gJyR7b3RoZXIucG9pbnRlcn0nKS5gXG4gICAgICApO1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgcmV0dXJuIG5hbWU7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBzdGFuZGFyZCBhbmltYXRpb24gKG5vbi1wb2ludGVyIGJhc2VkKSBmb3IgdHJhbnNmb3JtIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIHJuRW50aXRpZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgZW50aXRpZXNcbiAgICogQHBhcmFtIGNoYW5uZWwgLSBBbmltYXRpb24gY2hhbm5lbCBkYXRhXG4gICAqIEBwYXJhbSBzYW1wbGVyT2JqZWN0IC0gQW5pbWF0aW9uIHNhbXBsZXIgb2JqZWN0XG4gICAqIEBwYXJhbSBhbmltYXRpb24gLSBBbmltYXRpb24gZGF0YVxuICAgKiBAcGFyYW0gYW5pbUlucHV0QXJyYXkgLSBJbnB1dCB0aW1lIHZhbHVlc1xuICAgKiBAcGFyYW0gYW5pbU91dHB1dEFycmF5IC0gT3V0cHV0IGFuaW1hdGlvbiB2YWx1ZXNcbiAgICogQHBhcmFtIGludGVycG9sYXRpb24gLSBJbnRlcnBvbGF0aW9uIG1ldGhvZFxuICAgKiBAcGFyYW0gYW5pbWF0aW9uQXR0cmlidXRlVHlwZSAtIFR5cGUgb2YgYW5pbWF0aW9uIGF0dHJpYnV0ZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXROb3JtYWxBbmltYXRpb24oXG4gICAgcm5FbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSxcbiAgICBjaGFubmVsOiBSbk0yQW5pbWF0aW9uQ2hhbm5lbCxcbiAgICBzYW1wbGVyT2JqZWN0OiBSbk0yQW5pbWF0aW9uU2FtcGxlcixcbiAgICBhbmltYXRpb246IFJuTTJBbmltYXRpb24sXG4gICAgYW5pbUlucHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBhbmltT3V0cHV0QXJyYXk6IEZsb2F0MzJBcnJheSxcbiAgICBpbnRlcnBvbGF0aW9uOiBzdHJpbmcsXG4gICAgYW5pbWF0aW9uQXR0cmlidXRlVHlwZTogQW5pbWF0aW9uUGF0aE5hbWVcbiAgKSB7XG4gICAgY29uc3Qgcm5FbnRpdHkgPSBybkVudGl0aWVzW2NoYW5uZWwudGFyZ2V0Lm5vZGUhXSBhcyBJQW5pbWF0aW9uRW50aXR5O1xuICAgIGlmIChJcy5leGlzdChybkVudGl0eSkpIHtcbiAgICAgIGxldCBhbmltYXRpb25Db21wb25lbnQgPSBybkVudGl0eS50cnlUb0dldEFuaW1hdGlvbigpO1xuICAgICAgaWYgKElzLm5vdC5leGlzdChhbmltYXRpb25Db21wb25lbnQpKSB7XG4gICAgICAgIGNvbnN0IG5ld1JuRW50aXR5ID0gcm5FbnRpdHkuZW5naW5lLmVudGl0eVJlcG9zaXRvcnkuYWRkQ29tcG9uZW50VG9FbnRpdHkoQW5pbWF0aW9uQ29tcG9uZW50LCBybkVudGl0eSk7XG4gICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudCA9IG5ld1JuRW50aXR5LmdldEFuaW1hdGlvbigpO1xuICAgICAgfVxuICAgICAgaWYgKElzLmV4aXN0KGFuaW1hdGlvbkNvbXBvbmVudCkpIHtcbiAgICAgICAgY29uc3Qgb3V0cHV0Q29tcG9uZW50TiA9IHNhbXBsZXJPYmplY3Qub3V0cHV0T2JqZWN0IS5leHRyYXMhLmNvbXBvbmVudE4hO1xuICAgICAgICBjb25zdCBhbmltYXRpb25TYW1wbGVycyA9IG5ldyBNYXA8QW5pbWF0aW9uVHJhY2tOYW1lLCBBbmltYXRpb25TYW1wbGVyPigpO1xuICAgICAgICBjb25zdCB0cmFja05hbWUgPSBJcy5leGlzdChhbmltYXRpb24ubmFtZSkgPyBhbmltYXRpb24ubmFtZSA6ICdVbnRpdGxlZF9BbmltYXRpb24nO1xuICAgICAgICBjb25zdCBhbmltYXRpb25TYW1wbGVyID0ge1xuICAgICAgICAgIGlucHV0OiBhbmltSW5wdXRBcnJheSxcbiAgICAgICAgICBvdXRwdXQ6IGFuaW1PdXRwdXRBcnJheSxcbiAgICAgICAgICBvdXRwdXRDb21wb25lbnROOiBvdXRwdXRDb21wb25lbnROIGFzIFZlY3RvckNvbXBvbmVudE4sXG4gICAgICAgICAgaW50ZXJwb2xhdGlvbk1ldGhvZDogQW5pbWF0aW9uSW50ZXJwb2xhdGlvbi5mcm9tU3RyaW5nKGludGVycG9sYXRpb24pLFxuICAgICAgICB9O1xuICAgICAgICBhbmltYXRpb25TYW1wbGVycy5zZXQodHJhY2tOYW1lLCBhbmltYXRpb25TYW1wbGVyKTtcbiAgICAgICAgaWYgKGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUgPT09ICd0cmFuc2xhdGUnKSB7XG4gICAgICAgICAgY29uc3QgbmV3QW5pbWF0ZWRWYWx1ZSA9IG5ldyBBbmltYXRlZFZlY3RvcjMoYW5pbWF0aW9uU2FtcGxlcnMsIHRyYWNrTmFtZSk7XG4gICAgICAgICAgYW5pbWF0aW9uQ29tcG9uZW50LnNldEFuaW1hdGlvbihhbmltYXRpb25BdHRyaWJ1dGVUeXBlLCBuZXdBbmltYXRlZFZhbHVlKTtcbiAgICAgICAgfSBlbHNlIGlmIChhbmltYXRpb25BdHRyaWJ1dGVUeXBlID09PSAncXVhdGVybmlvbicpIHtcbiAgICAgICAgICBjb25zdCBuZXdBbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkUXVhdGVybmlvbihhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUsIG5ld0FuaW1hdGVkVmFsdWUpO1xuICAgICAgICB9IGVsc2UgaWYgKGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUgPT09ICdzY2FsZScpIHtcbiAgICAgICAgICBjb25zdCBuZXdBbmltYXRlZFZhbHVlID0gbmV3IEFuaW1hdGVkVmVjdG9yMyhhbmltYXRpb25TYW1wbGVycywgdHJhY2tOYW1lKTtcbiAgICAgICAgICBhbmltYXRpb25Db21wb25lbnQuc2V0QW5pbWF0aW9uKGFuaW1hdGlvbkF0dHJpYnV0ZVR5cGUsIG5ld0FuaW1hdGVkVmFsdWUpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIC8vIHdlaWdodFxuICAgICAgICAgIGNvbnN0IG5ld0FuaW1hdGVkVmFsdWUgPSBuZXcgQW5pbWF0ZWRWZWN0b3JOKGFuaW1hdGlvblNhbXBsZXJzLCB0cmFja05hbWUpO1xuICAgICAgICAgIGFuaW1hdGlvbkNvbXBvbmVudC5zZXRBbmltYXRpb24oYW5pbWF0aW9uQXR0cmlidXRlVHlwZSwgbmV3QW5pbWF0ZWRWYWx1ZSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBza2VsZXRhbCBhbmltYXRpb24gYW5kIGpvaW50IGhpZXJhcmNoaWVzIGZyb20gZ2xURiBza2luIGRhdGFcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHBhcmFtIHJuRW50aXRpZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgZW50aXRpZXNcbiAgICogQHBhcmFtIHJuQnVmZmVycyAtIEFycmF5IG9mIFJob2Rvbml0ZSBidWZmZXJzXG4gICAqL1xuICBzdGF0aWMgX3NldHVwU2tlbGV0b24oZW5naW5lOiBFbmdpbmUsIGdsdGZNb2RlbDogUm5NMiwgcm5FbnRpdGllczogSVNjZW5lR3JhcGhFbnRpdHlbXSwgcm5CdWZmZXJzOiBCdWZmZXJbXSkge1xuICAgIGlmIChnbHRmTW9kZWwuc2tpbnMgPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IGZvcmNlZEJvbmVEYXRhVHlwZSA9IGdsdGZNb2RlbC5hc3NldC5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucz8uYm9uZURhdGFUeXBlO1xuXG4gICAgZm9yIChjb25zdCBub2RlX2kgaW4gZ2x0Zk1vZGVsLm5vZGVzKSB7XG4gICAgICBjb25zdCBub2RlID0gZ2x0Zk1vZGVsLm5vZGVzW25vZGVfaV07XG4gICAgICBjb25zdCBfc2cgPSBybkVudGl0aWVzW25vZGVfaV0uZ2V0U2NlbmVHcmFwaCgpITtcbiAgICAgIGxldCBza2VsZXRhbENvbXBvbmVudDogU2tlbGV0YWxDb21wb25lbnQ7XG4gICAgICBpZiAoSXMuZXhpc3Qobm9kZS5za2luT2JqZWN0KSkge1xuICAgICAgICBjb25zdCBybkVudGl0eSA9IHJuRW50aXRpZXNbbm9kZV9pXTtcbiAgICAgICAgY29uc3QgbmV3Um5FbnRpdHkgPSBlbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5hZGRDb21wb25lbnRUb0VudGl0eShTa2VsZXRhbENvbXBvbmVudCwgcm5FbnRpdHkpO1xuICAgICAgICBza2VsZXRhbENvbXBvbmVudCA9IG5ld1JuRW50aXR5LmdldFNrZWxldGFsKCk7XG5cbiAgICAgICAgY29uc3QgaW52ZXJzZUJpbmRNYXRBY2Nlc3NvciA9IG5vZGUuc2tpbk9iamVjdC5pbnZlcnNlQmluZE1hdHJpY2VzT2JqZWN0O1xuICAgICAgICBjb25zdCBybkFjY2Vzc29yT2ZJbnZlcnNlQmluZE1hdCA9IElzLmV4aXN0KGludmVyc2VCaW5kTWF0QWNjZXNzb3IpXG4gICAgICAgICAgPyB0aGlzLl9fZ2V0Um5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvcihlbmdpbmUsIGludmVyc2VCaW5kTWF0QWNjZXNzb3IsIHJuQnVmZmVycylcbiAgICAgICAgICA6IHVuZGVmaW5lZDtcblxuICAgICAgICAvLyBDaG9vc2UgdGhlIGJvbmUgZGF0YSB0eXBlIGJlZm9yZSBzZXRKb2ludHMoKSBzbyB0aGF0IHRoZSBHUFUgYm9uZSBkYXRhIGlzIGFsbG9jYXRlZCBvbmx5IG9uY2UuXG4gICAgICAgIC8vIE1hdDQzeDEgaXMgdXNlZCBvbmx5IHdoZW4gc3BlY2lmaWVkIGV4cGxpY2l0bHkgYnkgdGhlIGxvYWRlciBvcHRpb24gKG9yIENvbmZpZy5ib25lRGF0YVR5cGUpLlxuICAgICAgICBpZiAoZm9yY2VkQm9uZURhdGFUeXBlICE9IG51bGwpIHtcbiAgICAgICAgICBza2VsZXRhbENvbXBvbmVudC5zZXRCb25lRGF0YVR5cGUoZm9yY2VkQm9uZURhdGFUeXBlKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICAvLyBBbiBhdXRvbWF0aWNhbGx5IHNlbGVjdGVkIFZlYzR4MSBpcyBzd2l0Y2hlZCB0byBWZWM0eDIgaWYgYSBub24tdW5pZm9ybSBzY2FsZSBhcHBlYXJzIGF0IHJ1bnRpbWVcbiAgICAgICAgICBjb25zdCBpc0F1dG9TZWxlY3RlZCA9IHRydWU7XG4gICAgICAgICAgc2tlbGV0YWxDb21wb25lbnQuc2V0Qm9uZURhdGFUeXBlKFxuICAgICAgICAgICAgZGV0ZWN0Qm9uZURhdGFUeXBlRm9yU2tpbihcbiAgICAgICAgICAgICAgZ2x0Zk1vZGVsLFxuICAgICAgICAgICAgICBub2RlLnNraW5PYmplY3QsXG4gICAgICAgICAgICAgIE51bWJlcihub2RlX2kpLFxuICAgICAgICAgICAgICBybkFjY2Vzc29yT2ZJbnZlcnNlQmluZE1hdD8uZ2V0VHlwZWRBcnJheSgpXG4gICAgICAgICAgICApLFxuICAgICAgICAgICAgaXNBdXRvU2VsZWN0ZWRcbiAgICAgICAgICApO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKElzLmV4aXN0KG5vZGUuc2tpbk9iamVjdC5iaW5kU2hhcGVNYXRyaXgpKSB7XG4gICAgICAgICAgc2tlbGV0YWxDb21wb25lbnQuX2JpbmRTaGFwZU1hdHJpeCA9IE1hdHJpeDQ0LmZyb21Db3B5QXJyYXlDb2x1bW5NYWpvcihub2RlLnNraW5PYmplY3QuYmluZFNoYXBlTWF0cml4KTtcbiAgICAgICAgfVxuICAgICAgICBmb3IgKGNvbnN0IGpvaW50X2kgb2Ygbm9kZS5za2luT2JqZWN0LmpvaW50cykge1xuICAgICAgICAgIGNvbnN0IHNnID0gcm5FbnRpdGllc1tqb2ludF9pXS5nZXRTY2VuZUdyYXBoKCkhO1xuICAgICAgICAgIHNnLmpvaW50SW5kZXggPSBqb2ludF9pO1xuICAgICAgICB9XG4gICAgICAgIC8vIGBza2luLnNrZWxldG9uYCBpcyBvcHRpb25hbCBpbiBnbFRGLiBUaGUgam9pbnRzIGFuZCB0aGVpciBib25lIGRhdGEgbXVzdCBiZSBzZXRcbiAgICAgICAgLy8gdXAgcmVnYXJkbGVzczsgd2hlbiB0aGUgc2tlbGV0b24gcm9vdCBpcyBvbWl0dGVkLCB0aGUgY29tbW9uIGFuY2VzdG9yIG9mIHRoZVxuICAgICAgICAvLyBqb2ludHMgaXMgdGhlIHJvb3Qgb2YgdGhlIGpvaW50IGhpZXJhcmNoeS5cbiAgICAgICAgY29uc3Qgam9pbnRzID0gbm9kZS5za2luT2JqZWN0LmpvaW50cy5tYXAoaSA9PiBybkVudGl0aWVzW2ldLmdldFNjZW5lR3JhcGgoKSEpO1xuICAgICAgICBza2VsZXRhbENvbXBvbmVudC5zZXRKb2ludHMoam9pbnRzKTtcbiAgICAgICAgY29uc3Qgc2tlbGV0b25Sb290ID0gSXMuZXhpc3Qobm9kZS5za2luT2JqZWN0LnNrZWxldG9uKVxuICAgICAgICAgID8gcm5FbnRpdGllc1tub2RlLnNraW5PYmplY3Quc2tlbGV0b25dLmdldFNjZW5lR3JhcGgoKVxuICAgICAgICAgIDogdGhpcy5fX2dldENvbW1vbkFuY2VzdG9yT2ZKb2ludHMoam9pbnRzKTtcbiAgICAgICAgc2tlbGV0YWxDb21wb25lbnQudG9wT2ZKb2ludHNIaWVyYXJjaHkgPSBza2VsZXRvblJvb3QgPz8gam9pbnRzWzBdO1xuICAgICAgICBpZiAoc2tlbGV0b25Sb290ICE9IG51bGwpIHtcbiAgICAgICAgICBza2VsZXRvblJvb3QuaXNSb290Sm9pbnQgPSB0cnVlO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKElzLmV4aXN0KHJuQWNjZXNzb3JPZkludmVyc2VCaW5kTWF0KSkge1xuICAgICAgICAgIHNrZWxldGFsQ29tcG9uZW50IS5zZXRJbnZlcnNlQmluZE1hdHJpY2VzQWNjZXNzb3Iocm5BY2Nlc3Nvck9mSW52ZXJzZUJpbmRNYXQpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHVybnMgdGhlIGxvd2VzdCBjb21tb24gYW5jZXN0b3Igb2YgdGhlIGdpdmVuIGpvaW50cyBpbiB0aGUgc2NlbmUgZ3JhcGguXG4gICAqIGdsVEYncyBgc2tpbi5za2VsZXRvbmAgaXMgb3B0aW9uYWw7IHdoZW4gaXQgaXMgb21pdHRlZCwgdGhlIGNvbW1vbiByb290IG9mIHRoZVxuICAgKiBqb2ludHMgaXMgdGhlIHJvb3Qgb2YgdGhlIHNraW4ncyBqb2ludCBoaWVyYXJjaHkuXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldENvbW1vbkFuY2VzdG9yT2ZKb2ludHMoam9pbnRzOiBTY2VuZUdyYXBoQ29tcG9uZW50W10pOiBTY2VuZUdyYXBoQ29tcG9uZW50IHwgdW5kZWZpbmVkIHtcbiAgICBpZiAoam9pbnRzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICB9XG4gICAgY29uc3QgYW5jZXN0b3JDaGFpbiA9IG5ldyBTZXQ8U2NlbmVHcmFwaENvbXBvbmVudD4oKTtcbiAgICBsZXQgY3VycmVudDogU2NlbmVHcmFwaENvbXBvbmVudCB8IHVuZGVmaW5lZCA9IGpvaW50c1swXTtcbiAgICB3aGlsZSAoY3VycmVudCAhPSBudWxsKSB7XG4gICAgICBhbmNlc3RvckNoYWluLmFkZChjdXJyZW50KTtcbiAgICAgIGN1cnJlbnQgPSBjdXJyZW50LnBhcmVudDtcbiAgICB9XG4gICAgbGV0IGNvbW1vbjogU2NlbmVHcmFwaENvbXBvbmVudCA9IGpvaW50c1swXTtcbiAgICBmb3IgKGxldCBpID0gMTsgaSA8IGpvaW50cy5sZW5ndGg7IGkrKykge1xuICAgICAgbGV0IG5vZGU6IFNjZW5lR3JhcGhDb21wb25lbnQgfCB1bmRlZmluZWQgPSBqb2ludHNbaV07XG4gICAgICB3aGlsZSAobm9kZSAhPSBudWxsICYmICFhbmNlc3RvckNoYWluLmhhcyhub2RlKSkge1xuICAgICAgICBub2RlID0gbm9kZS5wYXJlbnQ7XG4gICAgICB9XG4gICAgICBpZiAobm9kZSA9PSBudWxsKSB7XG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XG4gICAgICB9XG4gICAgICBpZiAobm9kZSAhPT0gY29tbW9uKSB7XG4gICAgICAgIGNvbW1vbiA9IG5vZGU7XG4gICAgICAgIGFuY2VzdG9yQ2hhaW4uY2xlYXIoKTtcbiAgICAgICAgbGV0IGFuY2VzdG9yOiBTY2VuZUdyYXBoQ29tcG9uZW50IHwgdW5kZWZpbmVkID0gY29tbW9uO1xuICAgICAgICB3aGlsZSAoYW5jZXN0b3IgIT0gbnVsbCkge1xuICAgICAgICAgIGFuY2VzdG9yQ2hhaW4uYWRkKGFuY2VzdG9yKTtcbiAgICAgICAgICBhbmNlc3RvciA9IGFuY2VzdG9yLnBhcmVudDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgICByZXR1cm4gY29tbW9uO1xuICB9XG5cbiAgLyoqXG4gICAqIEdlbmVyYXRlcyBzbW9vdGggdmVydGV4IG5vcm1hbHMgZm9yIHByaW1pdGl2ZXMgdGhhdCBoYXZlIG5vIE5PUk1BTCBhdHRyaWJ1dGUuXG4gICAqIGdsVEYgcmVxdWlyZXMgaW1wbGVtZW50YXRpb25zIHRvIGNhbGN1bGF0ZSBub3JtYWxzIHdoZW4gdGhleSBhcmUgYWJzZW50OyB3aXRob3V0XG4gICAqIHRoZW0gbGl0IG1hdGVyaWFscyByZWNlaXZlIGEgemVybyBub3JtYWwgYW5kIHNoYWRlIGluY29ycmVjdGx5IChibGFjayBvciBOYU4pLlxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZU5vcm1hbHNJZk1pc3NpbmcoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgcHJpbWl0aXZlOiBQcmltaXRpdmUsXG4gICAgaW5kaWNlc0FjY2Vzc29yOiBBY2Nlc3NvciB8IHVuZGVmaW5lZFxuICApOiB2b2lkIHtcbiAgICBpZiAoSXMuZXhpc3QocHJpbWl0aXZlLmdldEF0dHJpYnV0ZShWZXJ0ZXhBdHRyaWJ1dGUuTm9ybWFsLlhZWikpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IG1vZGUgPSBwcmltaXRpdmUucHJpbWl0aXZlTW9kZTtcbiAgICBpZiAoXG4gICAgICBtb2RlICE9PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcyAmJlxuICAgICAgbW9kZSAhPT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwICYmXG4gICAgICBtb2RlICE9PSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlRmFuXG4gICAgKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIGNvbnN0IHBvc2l0aW9uQWNjZXNzb3IgPSBwcmltaXRpdmUuZ2V0QXR0cmlidXRlKFZlcnRleEF0dHJpYnV0ZS5Qb3NpdGlvbi5YWVopO1xuICAgIGlmICghSXMuZXhpc3QocG9zaXRpb25BY2Nlc3NvcikpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgdmVydGV4Q291bnQgPSBwb3NpdGlvbkFjY2Vzc29yLmVsZW1lbnRDb3VudDtcbiAgICBpZiAodmVydGV4Q291bnQgPT09IDApIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBjb25zdCBub3JtYWxzID0gbmV3IEZsb2F0MzJBcnJheSh2ZXJ0ZXhDb3VudCAqIDMpO1xuICAgIGNvbnN0IGluZGV4Q291bnQgPSBpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbCA/IGluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQgOiB2ZXJ0ZXhDb3VudDtcbiAgICBjb25zdCBnZXRWZXJ0ZXhJbmRleCA9IChpOiBudW1iZXIpID0+IChpbmRpY2VzQWNjZXNzb3IgIT0gbnVsbCA/IGluZGljZXNBY2Nlc3Nvci5nZXRTY2FsYXIoaSwge30pIDogaSk7XG4gICAgY29uc3QgYWNjdW11bGF0ZVRyaWFuZ2xlID0gKGlhOiBudW1iZXIsIGliOiBudW1iZXIsIGljOiBudW1iZXIpID0+IHtcbiAgICAgIGNvbnN0IGEgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaWEsIHt9KTtcbiAgICAgIGNvbnN0IGIgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaWIsIHt9KTtcbiAgICAgIGNvbnN0IGMgPSBwb3NpdGlvbkFjY2Vzc29yLmdldFZlYzMoaWMsIHt9KTtcbiAgICAgIGNvbnN0IGFieCA9IGIueCAtIGEueDtcbiAgICAgIGNvbnN0IGFieSA9IGIueSAtIGEueTtcbiAgICAgIGNvbnN0IGFieiA9IGIueiAtIGEuejtcbiAgICAgIGNvbnN0IGFjeCA9IGMueCAtIGEueDtcbiAgICAgIGNvbnN0IGFjeSA9IGMueSAtIGEueTtcbiAgICAgIGNvbnN0IGFjeiA9IGMueiAtIGEuejtcbiAgICAgIC8vIEFyZWEgd2VpZ2h0ZWQgZmFjZSBub3JtYWw7IHRoZSBhY2N1bXVsYXRlZCByZXN1bHQgaXMgbm9ybWFsaXplZCBhdCB0aGUgZW5kLlxuICAgICAgY29uc3QgbnggPSBhYnkgKiBhY3ogLSBhYnogKiBhY3k7XG4gICAgICBjb25zdCBueSA9IGFieiAqIGFjeCAtIGFieCAqIGFjejtcbiAgICAgIGNvbnN0IG56ID0gYWJ4ICogYWN5IC0gYWJ5ICogYWN4O1xuICAgICAgZm9yIChjb25zdCBpbmRleCBvZiBbaWEsIGliLCBpY10pIHtcbiAgICAgICAgbm9ybWFsc1tpbmRleCAqIDNdICs9IG54O1xuICAgICAgICBub3JtYWxzW2luZGV4ICogMyArIDFdICs9IG55O1xuICAgICAgICBub3JtYWxzW2luZGV4ICogMyArIDJdICs9IG56O1xuICAgICAgfVxuICAgIH07XG5cbiAgICBpZiAobW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZXMpIHtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpICsgMiA8IGluZGV4Q291bnQ7IGkgKz0gMykge1xuICAgICAgICBhY2N1bXVsYXRlVHJpYW5nbGUoZ2V0VmVydGV4SW5kZXgoaSksIGdldFZlcnRleEluZGV4KGkgKyAxKSwgZ2V0VmVydGV4SW5kZXgoaSArIDIpKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKG1vZGUgPT09IFByaW1pdGl2ZU1vZGUuVHJpYW5nbGVTdHJpcCkge1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgKyAyIDwgaW5kZXhDb3VudDsgaSsrKSB7XG4gICAgICAgIGlmIChpICUgMiA9PT0gMCkge1xuICAgICAgICAgIGFjY3VtdWxhdGVUcmlhbmdsZShnZXRWZXJ0ZXhJbmRleChpKSwgZ2V0VmVydGV4SW5kZXgoaSArIDEpLCBnZXRWZXJ0ZXhJbmRleChpICsgMikpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGFjY3VtdWxhdGVUcmlhbmdsZShnZXRWZXJ0ZXhJbmRleChpICsgMSksIGdldFZlcnRleEluZGV4KGkpLCBnZXRWZXJ0ZXhJbmRleChpICsgMikpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGZvciAobGV0IGkgPSAxOyBpICsgMSA8IGluZGV4Q291bnQ7IGkrKykge1xuICAgICAgICBhY2N1bXVsYXRlVHJpYW5nbGUoZ2V0VmVydGV4SW5kZXgoMCksIGdldFZlcnRleEluZGV4KGkpLCBnZXRWZXJ0ZXhJbmRleChpICsgMSkpO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IGJ5dGVMZW5ndGggPSB2ZXJ0ZXhDb3VudCAqIDMgKiA0O1xuICAgIGNvbnN0IGJ1ZmZlciA9IGVuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKEJ1ZmZlclVzZS5DUFVHZW5lcmljLCBieXRlTGVuZ3RoLCA0KTtcbiAgICBjb25zdCBidWZmZXJWaWV3ID0gYnVmZmVyLnRha2VCdWZmZXJWaWV3KHsgYnl0ZUxlbmd0aFRvTmVlZDogYnl0ZUxlbmd0aCwgYnl0ZVN0cmlkZTogMCB9KS51bndyYXBGb3JjZSgpO1xuICAgIGNvbnN0IG5vcm1hbEFjY2Vzc29yID0gYnVmZmVyVmlld1xuICAgICAgLnRha2VBY2Nlc3Nvcih7XG4gICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLlZlYzMsXG4gICAgICAgIGNvbXBvbmVudFR5cGU6IENvbXBvbmVudFR5cGUuRmxvYXQsXG4gICAgICAgIGNvdW50OiB2ZXJ0ZXhDb3VudCxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHZlcnRleENvdW50OyBpKyspIHtcbiAgICAgIGxldCB4ID0gbm9ybWFsc1tpICogM107XG4gICAgICBsZXQgeSA9IG5vcm1hbHNbaSAqIDMgKyAxXTtcbiAgICAgIGxldCB6ID0gbm9ybWFsc1tpICogMyArIDJdO1xuICAgICAgY29uc3QgbGVuZ3RoID0gTWF0aC5oeXBvdCh4LCB5LCB6KTtcbiAgICAgIGlmIChsZW5ndGggPiAwKSB7XG4gICAgICAgIHggLz0gbGVuZ3RoO1xuICAgICAgICB5IC89IGxlbmd0aDtcbiAgICAgICAgeiAvPSBsZW5ndGg7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBEZWdlbmVyYXRlIHZlcnRleDogdXNlIGEgdmFsaWQgbm9ybWFsIHNvIGxpZ2h0aW5nIGRvZXMgbm90IHByb2R1Y2UgTmFOLlxuICAgICAgICB4ID0gMDtcbiAgICAgICAgeSA9IDE7XG4gICAgICAgIHogPSAwO1xuICAgICAgfVxuICAgICAgbm9ybWFsQWNjZXNzb3Iuc2V0VmVjMyhpLCB4LCB5LCB6LCB7fSk7XG4gICAgfVxuICAgIHByaW1pdGl2ZS5zZXRWZXJ0ZXhBdHRyaWJ1dGUobm9ybWFsQWNjZXNzb3IsIFZlcnRleEF0dHJpYnV0ZS5Ob3JtYWwuWFlaKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGFsbCBvYmplY3RzIChtZXNoZXMsIGNhbWVyYXMsIGxpZ2h0cywgZ3JvdXBzKSBmcm9tIGdsVEYgbm9kZXNcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHBhcmFtIHJuQnVmZmVycyAtIEFycmF5IG9mIFJob2Rvbml0ZSBidWZmZXJzXG4gICAqIEBwYXJhbSBybk1hdGVyaWFscyAtIEFycmF5IG9mIFJob2Rvbml0ZSBtYXRlcmlhbHNcbiAgICogQHBhcmFtIHJuVGV4dHVyZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgdGV4dHVyZXNcbiAgICogQHBhcmFtIHJuU2FtcGxlcnMgLSBBcnJheSBvZiBSaG9kb25pdGUgc2FtcGxlcnNcbiAgICogQHJldHVybnMgT2JqZWN0IGNvbnRhaW5pbmcgYXJyYXlzIG9mIGVudGl0aWVzIGFuZCBlbnRpdGllcyBieSBuYW1lXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3NldHVwT2JqZWN0cyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBnbHRmTW9kZWw6IFJuTTIsXG4gICAgcm5CdWZmZXJzOiBCdWZmZXJbXSxcbiAgICBybk1hdGVyaWFsczogTWF0ZXJpYWxbXSxcbiAgICByblRleHR1cmVzOiBUZXh0dXJlW10sXG4gICAgcm5TYW1wbGVyczogU2FtcGxlcltdXG4gICkge1xuICAgIGNvbnN0IHJuRW50aXRpZXM6IElTY2VuZUdyYXBoRW50aXR5W10gPSBbXTtcbiAgICBjb25zdCBybkVudGl0aWVzQnlOYW1lczogTWFwPHN0cmluZywgSVNjZW5lR3JhcGhFbnRpdHk+ID0gbmV3IE1hcCgpO1xuXG4gICAgZm9yIChjb25zdCBub2RlX2kgaW4gZ2x0Zk1vZGVsLm5vZGVzKSB7XG4gICAgICBjb25zdCBub2RlID0gZ2x0Zk1vZGVsLm5vZGVzW051bWJlci5wYXJzZUludChub2RlX2ksIDEwKV0gYXMgUm5NMk5vZGU7XG4gICAgICBsZXQgZW50aXR5OiBJU2NlbmVHcmFwaEVudGl0eTtcbiAgICAgIGlmIChub2RlLm1lc2ggIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBtZXNoSWR4ID0gbm9kZS5tZXNoO1xuICAgICAgICBjb25zdCBtZXNoRW50aXR5ID0gdGhpcy5fX3NldHVwTWVzaChcbiAgICAgICAgICBlbmdpbmUsXG4gICAgICAgICAgbm9kZS5tZXNoT2JqZWN0ISxcbiAgICAgICAgICBtZXNoSWR4LFxuICAgICAgICAgIHJuQnVmZmVycyxcbiAgICAgICAgICBnbHRmTW9kZWwsXG4gICAgICAgICAgcm5NYXRlcmlhbHMsXG4gICAgICAgICAgcm5UZXh0dXJlcyxcbiAgICAgICAgICByblNhbXBsZXJzXG4gICAgICAgICk7XG4gICAgICAgIGlmIChub2RlLm5hbWUpIHtcbiAgICAgICAgICBtZXNoRW50aXR5LnRyeVRvU2V0VW5pcXVlTmFtZShub2RlLm5hbWUsIHRydWUpO1xuICAgICAgICB9XG4gICAgICAgIGlmIChub2RlLm1lc2hPYmplY3Q/Lm5hbWUpIHtcbiAgICAgICAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaEVudGl0eS5nZXRDb21wb25lbnQoTWVzaENvbXBvbmVudCkhO1xuICAgICAgICAgIG1lc2hDb21wb25lbnQudHJ5VG9TZXRVbmlxdWVOYW1lKG5vZGUubWVzaE9iamVjdC5uYW1lLCB0cnVlKTtcbiAgICAgICAgfVxuICAgICAgICBlbnRpdHkgPSBtZXNoRW50aXR5O1xuICAgICAgfSBlbHNlIGlmIChub2RlLmNhbWVyYU9iamVjdCAhPSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGNhbWVyYUVudGl0eSA9IHRoaXMuX19zZXR1cENhbWVyYShlbmdpbmUsIG5vZGUuY2FtZXJhT2JqZWN0LCBnbHRmTW9kZWwpO1xuICAgICAgICBsZXQgZW50aXR5V2l0aE9wdGlvbmFsTGlnaHQ6IElTY2VuZUdyYXBoRW50aXR5ID0gY2FtZXJhRW50aXR5O1xuICAgICAgICAvLyBBIGdsVEYgbm9kZSBjYW4gY2FycnkgYm90aCBhIGNhbWVyYSBhbmQgYSBsaWdodC4gRWRpdG9yLWNyZWF0ZWQgbGlnaHRzIGFyZSBzdWNoXG4gICAgICAgIC8vIG5vZGVzOiBjcmVhdGVMaWdodFdpdGhDYW1lcmFFbnRpdHkgYXR0YWNoZXMgdGhlIGxpZ2h0IGNhbWVyYSB0byB0aGUgbGlnaHQgZW50aXR5LlxuICAgICAgICBpZiAobm9kZS5leHRlbnNpb25zPy5LSFJfbGlnaHRzX3B1bmN0dWFsICE9IG51bGwpIHtcbiAgICAgICAgICBjb25zdCBsaWdodEVudGl0eSA9IGVuZ2luZS5lbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5KFxuICAgICAgICAgICAgTGlnaHRDb21wb25lbnQsXG4gICAgICAgICAgICBjYW1lcmFFbnRpdHlcbiAgICAgICAgICApIGFzIHVua25vd24gYXMgSUNhbWVyYUVudGl0eSAmIElMaWdodEVudGl0eTtcbiAgICAgICAgICB0aGlzLl9fY29uZmlndXJlTGlnaHRDb21wb25lbnQobGlnaHRFbnRpdHkuZ2V0TGlnaHQoKSwgbm9kZS5leHRlbnNpb25zLktIUl9saWdodHNfcHVuY3R1YWwubGlnaHQpO1xuICAgICAgICAgIGxpZ2h0RW50aXR5LmdldENhbWVyYSgpLmlzU3luY1RvTGlnaHQgPSB0cnVlO1xuICAgICAgICAgIGVudGl0eVdpdGhPcHRpb25hbExpZ2h0ID0gbGlnaHRFbnRpdHkgYXMgdW5rbm93biBhcyBJU2NlbmVHcmFwaEVudGl0eTtcbiAgICAgICAgfSBlbHNlIGlmICh0aGlzLl9fZ2V0QW1iaWVudExpZ2h0RXh0cmFzKG5vZGUpICE9IG51bGwpIHtcbiAgICAgICAgICAvLyBBbiBlZGl0b3ItY3JlYXRlZCBsaWdodCB0aGF0IHdhcyBzd2l0Y2hlZCB0byBhbiBhbWJpZW50IGxpZ2h0IGtlZXBzIGl0cyBjYW1lcmEuXG4gICAgICAgICAgY29uc3QgbGlnaHRFbnRpdHkgPSBlbmdpbmUuZW50aXR5UmVwb3NpdG9yeS5hZGRDb21wb25lbnRUb0VudGl0eShcbiAgICAgICAgICAgIExpZ2h0Q29tcG9uZW50LFxuICAgICAgICAgICAgY2FtZXJhRW50aXR5XG4gICAgICAgICAgKSBhcyB1bmtub3duIGFzIElDYW1lcmFFbnRpdHkgJiBJTGlnaHRFbnRpdHk7XG4gICAgICAgICAgdGhpcy5fX2NvbmZpZ3VyZUFtYmllbnRMaWdodENvbXBvbmVudChsaWdodEVudGl0eS5nZXRMaWdodCgpLCB0aGlzLl9fZ2V0QW1iaWVudExpZ2h0RXh0cmFzKG5vZGUpISk7XG4gICAgICAgICAgbGlnaHRFbnRpdHkuZ2V0Q2FtZXJhKCkuaXNTeW5jVG9MaWdodCA9IHRydWU7XG4gICAgICAgICAgZW50aXR5V2l0aE9wdGlvbmFsTGlnaHQgPSBsaWdodEVudGl0eSBhcyB1bmtub3duIGFzIElTY2VuZUdyYXBoRW50aXR5O1xuICAgICAgICB9XG4gICAgICAgIGlmIChub2RlLm5hbWUpIHtcbiAgICAgICAgICBlbnRpdHlXaXRoT3B0aW9uYWxMaWdodC50cnlUb1NldFVuaXF1ZU5hbWUobm9kZS5uYW1lLCB0cnVlKTtcbiAgICAgICAgfVxuICAgICAgICBlbnRpdHkgPSBlbnRpdHlXaXRoT3B0aW9uYWxMaWdodDtcbiAgICAgIH0gZWxzZSBpZiAobm9kZS5leHRlbnNpb25zPy5LSFJfbGlnaHRzX3B1bmN0dWFsKSB7XG4gICAgICAgIGNvbnN0IGxpZ2h0RW50aXR5ID0gdGhpcy5fX3NldHVwTGlnaHQoZW5naW5lLCBub2RlLmV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbC5saWdodCwgZ2x0Zk1vZGVsKTtcbiAgICAgICAgZW50aXR5ID0gbGlnaHRFbnRpdHk7XG4gICAgICB9IGVsc2UgaWYgKHRoaXMuX19nZXRBbWJpZW50TGlnaHRFeHRyYXMobm9kZSkgIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBsaWdodEVudGl0eSA9IHRoaXMuX19zZXR1cEFtYmllbnRMaWdodChlbmdpbmUsIHRoaXMuX19nZXRBbWJpZW50TGlnaHRFeHRyYXMobm9kZSkhLCBnbHRmTW9kZWwpO1xuICAgICAgICBpZiAobm9kZS5uYW1lKSB7XG4gICAgICAgICAgbGlnaHRFbnRpdHkudHJ5VG9TZXRVbmlxdWVOYW1lKG5vZGUubmFtZSwgdHJ1ZSk7XG4gICAgICAgIH1cbiAgICAgICAgZW50aXR5ID0gbGlnaHRFbnRpdHk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBjb25zdCBncm91cCA9IHRoaXMuX19nZW5lcmF0ZUdyb3VwRW50aXR5KGVuZ2luZSwgZ2x0Zk1vZGVsKTtcbiAgICAgICAgaWYgKG5vZGUubmFtZSkge1xuICAgICAgICAgIGdyb3VwLnRyeVRvU2V0VW5pcXVlTmFtZShub2RlLm5hbWUsIHRydWUpO1xuICAgICAgICB9XG4gICAgICAgIGVudGl0eSA9IGdyb3VwO1xuICAgICAgfVxuXG4gICAgICAvLyBSaG9kb25pdGUgcmF5bWFyY2hpbmcgY29tcG9uZW50LiBUaGUgc2hhcmVkIHJheW1hcmNoaW5nIG1hdGVyaWFsIGlzIGJ1aWx0IGJ5IHRoZVxuICAgICAgLy8gYXBwbGljYXRpb24gKHRoZSBlZGl0b3IncyBub2RlIGVkaXRvcikgZnJvbSB0aGUgcmVzdG9yZWQgZ3JhcGguXG4gICAgICBjb25zdCByYXltYXJjaGluZ0V4dGVuc2lvbiA9IChcbiAgICAgICAgbm9kZS5leHRlbnNpb25zIGFzXG4gICAgICAgICAgfCB7XG4gICAgICAgICAgICAgIFJIT0RPTklURV9yYXltYXJjaGluZz86IHtcbiAgICAgICAgICAgICAgICBncmFwaD86IE5vZGVKU09OIHwgbnVsbDtcbiAgICAgICAgICAgICAgICBzZGZTaGFwZVR5cGU/OiBudW1iZXI7XG4gICAgICAgICAgICAgICAgaXNQaWNrYWJsZT86IGJvb2xlYW47XG4gICAgICAgICAgICAgICAgY2FzdFNoYWRvdz86IGJvb2xlYW47XG4gICAgICAgICAgICAgICAgLy8gUGVyLWNvbXBvbmVudCBUZXh0dXJlMkQgYXNzaWdubWVudHMsIGNvbnN1bWVkIGJ5IHRoZSBhcHBsaWNhdGlvbiB3aGVuIGl0XG4gICAgICAgICAgICAgICAgLy8gcmVidWlsZHMgdGhlIGNvbXBvbmVudCdzIG1hdGVyaWFsIChzZWUgZ2V0UmF5bWFyY2hpbmdDb21wb25lbnRUZXh0dXJlQXNzaWdubWVudHMpLlxuICAgICAgICAgICAgICAgIHRleHR1cmVzPzogeyBbc2VtYW50aWM6IHN0cmluZ106IHsgaW5kZXg/OiBudW1iZXIgfSB9O1xuICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgfVxuICAgICAgICAgIHwgdW5kZWZpbmVkXG4gICAgICApPy5SSE9ET05JVEVfcmF5bWFyY2hpbmc7XG4gICAgICBpZiAocmF5bWFyY2hpbmdFeHRlbnNpb24gIT0gbnVsbCAmJiBlbnRpdHkudHJ5VG9HZXRSYXltYXJjaGluZygpID09IG51bGwpIHtcbiAgICAgICAgY29uc3QgUmF5bWFyY2hpbmdDb21wb25lbnQgPSByYXltYXJjaGluZ0NvbXBvbmVudENsYXNzO1xuICAgICAgICBpZiAoUmF5bWFyY2hpbmdDb21wb25lbnQgPT0gbnVsbCkge1xuICAgICAgICAgIExvZ2dlci5kZWZhdWx0Lndhcm4oXG4gICAgICAgICAgICAnUkhPRE9OSVRFX3JheW1hcmNoaW5nOiBSYXltYXJjaGluZyBzdXBwb3J0IGlzIG5vdCBsb2FkZWQuIEltcG9ydCB0aGUgbW9kZWwgdGhyb3VnaCB0aGUgYXN5bmNocm9ub3VzICcgK1xuICAgICAgICAgICAgICAnTW9kZWxDb252ZXJ0ZXIuY29udmVydFRvUmhvZG9uaXRlT2JqZWN0KCksIG9yIGF3YWl0IE1vZGVsQ29udmVydGVyLnByZWxvYWRSYXltYXJjaGluZ1N1cHBvcnQoKSBmaXJzdC4nXG4gICAgICAgICAgKTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBjb25zdCByYXltYXJjaGluZ0VudGl0eSA9IGVuZ2luZS5lbnRpdHlSZXBvc2l0b3J5LmFkZENvbXBvbmVudFRvRW50aXR5KFxuICAgICAgICAgICAgUmF5bWFyY2hpbmdDb21wb25lbnQsXG4gICAgICAgICAgICBlbnRpdHlcbiAgICAgICAgICApIGFzIHVua25vd24gYXMgSVJheW1hcmNoaW5nRW50aXR5O1xuICAgICAgICAgIGNvbnN0IHJheW1hcmNoaW5nQ29tcG9uZW50ID0gcmF5bWFyY2hpbmdFbnRpdHkuZ2V0UmF5bWFyY2hpbmcoKTtcbiAgICAgICAgICBpZiAocmF5bWFyY2hpbmdFeHRlbnNpb24uZ3JhcGggIT0gbnVsbCkge1xuICAgICAgICAgICAgcmF5bWFyY2hpbmdDb21wb25lbnQucnJuSnNvbiA9IHJheW1hcmNoaW5nRXh0ZW5zaW9uLmdyYXBoO1xuICAgICAgICAgIH0gZWxzZSBpZiAocmF5bWFyY2hpbmdFeHRlbnNpb24uc2RmU2hhcGVUeXBlICE9IG51bGwpIHtcbiAgICAgICAgICAgIHJheW1hcmNoaW5nQ29tcG9uZW50LnNkZlNoYXBlVHlwZSA9IFNkZlNoYXBlVHlwZS5mcm9tKHJheW1hcmNoaW5nRXh0ZW5zaW9uLnNkZlNoYXBlVHlwZSk7XG4gICAgICAgICAgfVxuICAgICAgICAgIGlmIChyYXltYXJjaGluZ0V4dGVuc2lvbi5pc1BpY2thYmxlICE9IG51bGwpIHtcbiAgICAgICAgICAgIHJheW1hcmNoaW5nQ29tcG9uZW50LmlzUGlja2FibGUgPSByYXltYXJjaGluZ0V4dGVuc2lvbi5pc1BpY2thYmxlO1xuICAgICAgICAgIH1cbiAgICAgICAgICBpZiAocmF5bWFyY2hpbmdFeHRlbnNpb24uY2FzdFNoYWRvdyAhPSBudWxsKSB7XG4gICAgICAgICAgICByYXltYXJjaGluZ0NvbXBvbmVudC5jYXN0U2hhZG93ID0gcmF5bWFyY2hpbmdFeHRlbnNpb24uY2FzdFNoYWRvdztcbiAgICAgICAgICB9XG4gICAgICAgICAgZW50aXR5ID0gcmF5bWFyY2hpbmdFbnRpdHkgYXMgdW5rbm93biBhcyBJU2NlbmVHcmFwaEVudGl0eTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAodGhpcy5fX2lzTW9ycGhpbmcobm9kZSwgZ2x0Zk1vZGVsKSkge1xuICAgICAgICBsZXQgd2VpZ2h0czogbnVtYmVyW10gPSBbXTtcbiAgICAgICAgaWYgKG5vZGUud2VpZ2h0cykge1xuICAgICAgICAgIHdlaWdodHMgPSBub2RlLndlaWdodHM7XG4gICAgICAgIH0gZWxzZSBpZiAobm9kZS5tZXNoT2JqZWN0Py53ZWlnaHRzKSB7XG4gICAgICAgICAgd2VpZ2h0cyA9IG5vZGUubWVzaE9iamVjdC53ZWlnaHRzO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGxldCB0YXJnZXROdW0gPSAwO1xuICAgICAgICAgIC8vIGdldCBtYXhpbXVtIHRhcmdldCBudW1cbiAgICAgICAgICBmb3IgKGNvbnN0IHByaW1pdGl2ZSBvZiBub2RlLm1lc2hPYmplY3QhLnByaW1pdGl2ZXMpIHtcbiAgICAgICAgICAgIGlmIChJcy5leGlzdChwcmltaXRpdmUudGFyZ2V0cykpIHtcbiAgICAgICAgICAgICAgaWYgKHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aCA+IHRhcmdldE51bSkge1xuICAgICAgICAgICAgICAgIHRhcmdldE51bSA9IHByaW1pdGl2ZS50YXJnZXRzLmxlbmd0aDtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgICB3ZWlnaHRzID0gbmV3IEFycmF5KHRhcmdldE51bSkuZmlsbCgwKTtcbiAgICAgICAgfVxuICAgICAgICBlbnRpdHkgPSBlbnRpdHkuZW5naW5lLmVudGl0eVJlcG9zaXRvcnkuYWRkQ29tcG9uZW50VG9FbnRpdHkoQmxlbmRTaGFwZUNvbXBvbmVudCwgZW50aXR5KTtcbiAgICAgICAgY29uc3QgYmxlbmRTaGFwZUNvbXBvbmVudCA9IChlbnRpdHkgYXMgdW5rbm93biBhcyBJQmxlbmRTaGFwZUVudGl0eU1ldGhvZHMpLmdldEJsZW5kU2hhcGUoKTtcbiAgICAgICAgYmxlbmRTaGFwZUNvbXBvbmVudC53ZWlnaHRzID0gd2VpZ2h0cztcbiAgICAgICAgaWYgKG5vZGUubWVzaE9iamVjdD8ucHJpbWl0aXZlc1swXS5leHRyYXM/LnRhcmdldE5hbWVzKSB7XG4gICAgICAgICAgYmxlbmRTaGFwZUNvbXBvbmVudC50YXJnZXROYW1lcyA9IG5vZGUubWVzaE9iamVjdC5wcmltaXRpdmVzWzBdLmV4dHJhcy50YXJnZXROYW1lcztcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgZW50aXR5LnRyeVRvU2V0VGFnKHsgdGFnOiBUYWdHbHRmMk5vZGVJbmRleCwgdmFsdWU6IG5vZGVfaSB9KTtcblxuICAgICAgcm5FbnRpdGllcy5wdXNoKGVudGl0eSk7XG4gICAgICBybkVudGl0aWVzQnlOYW1lcy5zZXQobm9kZS5uYW1lISwgZW50aXR5KTtcbiAgICB9XG5cbiAgICByZXR1cm4geyBybkVudGl0aWVzLCBybkVudGl0aWVzQnlOYW1lcyB9O1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIG5vZGUgaGFzIG1vcnBoaW5nIChibGVuZCBzaGFwZSkgY2FwYWJpbGl0aWVzXG4gICAqIEBwYXJhbSBub2RlIC0gVGhlIGdsVEYgbm9kZSB0byBjaGVja1xuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcmV0dXJucyBUcnVlIGlmIHRoZSBub2RlIHN1cHBvcnRzIG1vcnBoaW5nXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2lzTW9ycGhpbmcobm9kZTogUm5NMk5vZGUsIGdsdGZNb2RlbDogUm5NMikge1xuICAgIGNvbnN0IGFyZ3VtZW50ID0gZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcz8ucm5Mb2FkZXJPcHRpb25zPy5kZWZhdWx0TWF0ZXJpYWxIZWxwZXJBcmd1bWVudEFycmF5IVswXTtcbiAgICBpZiAoYXJndW1lbnQ/LmlzTW9ycGhpbmcgPT09IGZhbHNlKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiBub2RlLm1lc2hPYmplY3Q/LnByaW1pdGl2ZXNbMF0udGFyZ2V0cyAhPSBudWxsO1xuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgYSBsaWdodCBlbnRpdHkgZnJvbSBnbFRGIGxpZ2h0IGRhdGFcbiAgICogQHBhcmFtIGxpZ2h0IC0gVGhlIGdsVEYgbGlnaHQgZGF0YVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcmV0dXJucyBDb25maWd1cmVkIGxpZ2h0IGVudGl0eVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXR1cExpZ2h0KGVuZ2luZTogRW5naW5lLCBsaWdodDogS0hSX2xpZ2h0c19wdW5jdHVhbF9MaWdodCwgZ2x0Zk1vZGVsOiBSbk0yKTogSUxpZ2h0RW50aXR5IHtcbiAgICBjb25zdCBsaWdodEVudGl0eSA9IHRoaXMuX19nZW5lcmF0ZUxpZ2h0RW50aXR5KGVuZ2luZSwgZ2x0Zk1vZGVsKTtcbiAgICBjb25zdCBsaWdodENvbXBvbmVudCA9IGxpZ2h0RW50aXR5LmdldENvbXBvbmVudChMaWdodENvbXBvbmVudCkhIGFzIExpZ2h0Q29tcG9uZW50O1xuICAgIHRoaXMuX19jb25maWd1cmVMaWdodENvbXBvbmVudChsaWdodENvbXBvbmVudCwgbGlnaHQpO1xuICAgIC8vIFNwb3QgYW5kIGRpcmVjdGlvbmFsIHNoYWRvdyBtYXBzIGFyZSByZW5kZXJlZCBmcm9tIGEgY2FtZXJhIHN5bmNocm9uaXplZCB0byB0aGUgbGlnaHQgKFNoYWRvd01hcCB1c2VzXG4gICAgLy8gbGlnaHRFbnRpdHkuZ2V0Q2FtZXJhKCkpLiBBdHRhY2ggaXQgb25seSB0byB0aGUgbGlnaHRzIHRoYXQgY2FzdCBzaGFkb3dzOiB0aGUgaW1wb3J0IGFwcGxpZXMgY2FzdHNTaGFkb3cgZnJvbVxuICAgIC8vIHRoZSBSaG9kb25pdGUgZXh0cmFzLCBhbmQgU2hhZG93U3lzdGVtIGF0dGFjaGVzIGl0IGxhemlseSB3aGVuIGEgbGlnaHQgc3RhcnRzIGNhc3Rpbmcgc2hhZG93cy4gQXR0YWNoaW5nIGl0IHRvXG4gICAgLy8gZXZlcnkgaW1wb3J0ZWQgc3BvdC9kaXJlY3Rpb25hbCBsaWdodCBhZGRzIG9uZSBjYW1lcmEgY29tcG9uZW50IHBlciBsaWdodCwgYW5kIHRoZSBnZW5lcmF0ZWQgc2hhZGVycyBrZWVwIGFuXG4gICAgLy8gb2Zmc2V0IGVudHJ5IHBlciBjYW1lcmEsIHdoaWNoIG1ha2VzIHRoZW0gbGFyZ2UgYW5kIHNsb3cgKGUuZy4gYSBzY2VuZSB3aXRoIGh1bmRyZWRzIG9mIGxpZ2h0cykuXG4gICAgaWYgKGxpZ2h0Q29tcG9uZW50LmNhc3RTaGFkb3cpIHtcbiAgICAgIGF0dGFjaExpZ2h0U2hhZG93Q2FtZXJhKGVuZ2luZSwgbGlnaHRFbnRpdHkgYXMgSUxpZ2h0RW50aXR5KTtcbiAgICB9XG4gICAgcmV0dXJuIGxpZ2h0RW50aXR5IGFzIElMaWdodEVudGl0eTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXR1cm5zIHRoZSBhbWJpZW50IGxpZ2h0IHN0b3JlZCBpbiB0aGUgUmhvZG9uaXRlIGV4dHJhcyBvZiBhIG5vZGUgYnkgR2x0ZjJFeHBvcnRlciwgaWYgYW55LlxuICAgKiBLSFJfbGlnaHRzX3B1bmN0dWFsIGhhcyBubyBhbWJpZW50IGxpZ2h0IHR5cGUsIHNvIGFtYmllbnQgbGlnaHRzIGFyZSBzdG9yZWQgdGhlcmUuXG4gICAqIEBwYXJhbSBub2RlIC0gVGhlIGdsVEYgbm9kZVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRBbWJpZW50TGlnaHRFeHRyYXMobm9kZTogUm5NMk5vZGUpOiBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMgfCB1bmRlZmluZWQge1xuICAgIGNvbnN0IHJob2Rvbml0ZUV4dHJhcyA9IChub2RlLmV4dHJhcyBhcyB7IHJob2Rvbml0ZT86IHsgYW1iaWVudExpZ2h0PzogdW5rbm93biB9IH0gfCB1bmRlZmluZWQpPy5yaG9kb25pdGU7XG4gICAgY29uc3QgYW1iaWVudExpZ2h0ID0gcmhvZG9uaXRlRXh0cmFzPy5hbWJpZW50TGlnaHQ7XG4gICAgaWYgKGFtYmllbnRMaWdodCA9PSBudWxsIHx8IHR5cGVvZiBhbWJpZW50TGlnaHQgIT09ICdvYmplY3QnKSB7XG4gICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgIH1cbiAgICByZXR1cm4gYW1iaWVudExpZ2h0IGFzIFJob2Rvbml0ZUFtYmllbnRMaWdodEV4dHJhcztcbiAgfVxuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGFuIGFtYmllbnQgbGlnaHQgZW50aXR5IGZyb20gdGhlIFJob2Rvbml0ZSBleHRyYXMgb2YgYSBub2RlLlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gYW1iaWVudExpZ2h0IC0gVGhlIGFtYmllbnQgbGlnaHQgZGF0YSBzdG9yZWQgYnkgR2x0ZjJFeHBvcnRlclxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWxcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0dXBBbWJpZW50TGlnaHQoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgYW1iaWVudExpZ2h0OiBSaG9kb25pdGVBbWJpZW50TGlnaHRFeHRyYXMsXG4gICAgZ2x0Zk1vZGVsOiBSbk0yXG4gICk6IElMaWdodEVudGl0eSB7XG4gICAgY29uc3QgbGlnaHRFbnRpdHkgPSB0aGlzLl9fZ2VuZXJhdGVMaWdodEVudGl0eShlbmdpbmUsIGdsdGZNb2RlbCk7XG4gICAgY29uc3QgbGlnaHRDb21wb25lbnQgPSBsaWdodEVudGl0eS5nZXRDb21wb25lbnQoTGlnaHRDb21wb25lbnQpISBhcyBMaWdodENvbXBvbmVudDtcbiAgICB0aGlzLl9fY29uZmlndXJlQW1iaWVudExpZ2h0Q29tcG9uZW50KGxpZ2h0Q29tcG9uZW50LCBhbWJpZW50TGlnaHQpO1xuICAgIHJldHVybiBsaWdodEVudGl0eTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIHRoZSBhbWJpZW50IGxpZ2h0IGRhdGEgc3RvcmVkIGJ5IEdsdGYyRXhwb3J0ZXIgdG8gYSBMaWdodENvbXBvbmVudC5cbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB0byBjb25maWd1cmVcbiAgICogQHBhcmFtIGFtYmllbnRMaWdodCAtIFRoZSBhbWJpZW50IGxpZ2h0IGRhdGFcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29uZmlndXJlQW1iaWVudExpZ2h0Q29tcG9uZW50KFxuICAgIGxpZ2h0Q29tcG9uZW50OiBMaWdodENvbXBvbmVudCxcbiAgICBhbWJpZW50TGlnaHQ6IFJob2Rvbml0ZUFtYmllbnRMaWdodEV4dHJhc1xuICApIHtcbiAgICBsaWdodENvbXBvbmVudC50eXBlID0gTGlnaHRUeXBlLkFtYmllbnQ7XG4gICAgY29uc3QgY29sb3IgPSBhbWJpZW50TGlnaHQuY29sb3I7XG4gICAgbGlnaHRDb21wb25lbnQuY29sb3IgPVxuICAgICAgQXJyYXkuaXNBcnJheShjb2xvcikgJiYgY29sb3IubGVuZ3RoID49IDMgJiYgY29sb3IuZXZlcnkoYyA9PiBOdW1iZXIuaXNGaW5pdGUoYykpXG4gICAgICAgID8gVmVjdG9yMy5mcm9tQ29weUFycmF5MyhbY29sb3JbMF0sIGNvbG9yWzFdLCBjb2xvclsyXV0pXG4gICAgICAgIDogVmVjdG9yMy5mcm9tQ29weUFycmF5MyhbMSwgMSwgMV0pO1xuICAgIGxpZ2h0Q29tcG9uZW50LmludGVuc2l0eSA9IE51bWJlci5pc0Zpbml0ZShhbWJpZW50TGlnaHQuaW50ZW5zaXR5KSA/IGFtYmllbnRMaWdodC5pbnRlbnNpdHkhIDogMTtcbiAgfVxuXG4gIC8qKlxuICAgKiBBcHBsaWVzIGdsVEYgbGlnaHQgZGF0YSB0byBhIExpZ2h0Q29tcG9uZW50LiBUaGlzIGlzIHVzZWQgZm9yIG5vZGVzIHRoYXQgY29udGFpbiBvbmx5IGFcbiAgICogbGlnaHQgYW5kIGZvciBub2RlcyB0aGF0IGNvbnRhaW4gYm90aCBhIGNhbWVyYSBhbmQgYSBsaWdodC5cbiAgICogQHBhcmFtIGxpZ2h0Q29tcG9uZW50IC0gVGhlIGNvbXBvbmVudCB0byBjb25maWd1cmVcbiAgICogQHBhcmFtIGxpZ2h0IC0gVGhlIGdsVEYgbGlnaHQgZGF0YVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19jb25maWd1cmVMaWdodENvbXBvbmVudChsaWdodENvbXBvbmVudDogTGlnaHRDb21wb25lbnQsIGxpZ2h0OiBLSFJfbGlnaHRzX3B1bmN0dWFsX0xpZ2h0KSB7XG4gICAgaWYgKGxpZ2h0Lm5hbWUgIT0gbnVsbCkge1xuICAgICAgbGlnaHRDb21wb25lbnQudHJ5VG9TZXRVbmlxdWVOYW1lKGxpZ2h0Lm5hbWUsIHRydWUpO1xuICAgIH1cbiAgICBsaWdodENvbXBvbmVudC50eXBlID0gTGlnaHRUeXBlLmZyb21TdHJpbmcobGlnaHQudHlwZSk7XG4gICAgbGV0IGNvbG9yID0gVmVjdG9yMy5mcm9tQ29weUFycmF5MyhbMSwgMSwgMV0pO1xuICAgIGxldCBpbnRlbnNpdHkgPSAxO1xuICAgIGlmIChsaWdodC5jb2xvciAhPSBudWxsKSB7XG4gICAgICBjb2xvciA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheTMobGlnaHQuY29sb3IpO1xuICAgIH1cbiAgICBpZiAobGlnaHQuaW50ZW5zaXR5ICE9IG51bGwpIHtcbiAgICAgIGludGVuc2l0eSA9IGxpZ2h0LmludGVuc2l0eTtcbiAgICB9XG4gICAgbGlnaHRDb21wb25lbnQuY29sb3IgPSBjb2xvcjtcbiAgICBsaWdodENvbXBvbmVudC5pbnRlbnNpdHkgPSBpbnRlbnNpdHk7XG4gICAgaWYgKGxpZ2h0LnJhbmdlICE9IG51bGwpIHtcbiAgICAgIGxpZ2h0Q29tcG9uZW50LnJhbmdlID0gbGlnaHQucmFuZ2U7XG4gICAgfVxuICAgIGlmIChsaWdodC50eXBlID09PSAnc3BvdCcpIHtcbiAgICAgIGlmIChsaWdodC5zcG90Py5pbm5lckNvbmVBbmdsZSAhPSBudWxsKSB7XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50LmlubmVyQ29uZUFuZ2xlID0gbGlnaHQuc3BvdC5pbm5lckNvbmVBbmdsZTtcbiAgICAgIH1cbiAgICAgIGlmIChsaWdodC5zcG90Py5vdXRlckNvbmVBbmdsZSAhPSBudWxsKSB7XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50Lm91dGVyQ29uZUFuZ2xlID0gbGlnaHQuc3BvdC5vdXRlckNvbmVBbmdsZTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBSZXN0b3JlIHRoZSBSaG9kb25pdGUtc3BlY2lmaWMgbGlnaHQgc3RhdGUgc3RvcmVkIGJ5IEdsdGYyRXhwb3J0ZXIuXG4gICAgY29uc3QgcmhvZG9uaXRlRXh0cmFzID0gKFxuICAgICAgbGlnaHQuZXh0cmFzIGFzXG4gICAgICAgIHwge1xuICAgICAgICAgICAgcmhvZG9uaXRlPzoge1xuICAgICAgICAgICAgICBjYXN0U2hhZG93PzogYm9vbGVhbjtcbiAgICAgICAgICAgICAgcG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lPzogbnVtYmVyO1xuICAgICAgICAgICAgICBzaGFkb3daTmVhckZvclNwb3RMaWdodD86IG51bWJlcjtcbiAgICAgICAgICAgIH07XG4gICAgICAgICAgfVxuICAgICAgICB8IHVuZGVmaW5lZFxuICAgICk/LnJob2Rvbml0ZTtcbiAgICBpZiAocmhvZG9uaXRlRXh0cmFzICE9IG51bGwpIHtcbiAgICAgIGlmIChyaG9kb25pdGVFeHRyYXMuY2FzdFNoYWRvdyAhPSBudWxsKSB7XG4gICAgICAgIGxpZ2h0Q29tcG9uZW50LmNhc3RTaGFkb3cgPSByaG9kb25pdGVFeHRyYXMuY2FzdFNoYWRvdztcbiAgICAgIH1cbiAgICAgIGlmIChyaG9kb25pdGVFeHRyYXMucG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lICE9IG51bGwpIHtcbiAgICAgICAgbGlnaHRDb21wb25lbnQucG9pbnRMaWdodFNoYWRvd0ZhclBsYW5lID0gcmhvZG9uaXRlRXh0cmFzLnBvaW50TGlnaHRTaGFkb3dGYXJQbGFuZTtcbiAgICAgIH1cbiAgICAgIGlmIChyaG9kb25pdGVFeHRyYXMuc2hhZG93Wk5lYXJGb3JTcG90TGlnaHQgIT0gbnVsbCkge1xuICAgICAgICBsaWdodENvbXBvbmVudC5zaGFkb3daTmVhckZvclNwb3RMaWdodCA9IHJob2Rvbml0ZUV4dHJhcy5zaGFkb3daTmVhckZvclNwb3RMaWdodDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB1cCBhIGNhbWVyYSBlbnRpdHkgZnJvbSBnbFRGIGNhbWVyYSBkYXRhXG4gICAqIEBwYXJhbSBjYW1lcmEgLSBUaGUgZ2xURiBjYW1lcmEgZGF0YVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcmV0dXJucyBDb25maWd1cmVkIGNhbWVyYSBlbnRpdHlcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0dXBDYW1lcmEoZW5naW5lOiBFbmdpbmUsIGNhbWVyYTogUm5NMkNhbWVyYSwgZ2x0Zk1vZGVsOiBSbk0yKTogSUNhbWVyYUVudGl0eSB7XG4gICAgY29uc3QgY2FtZXJhRW50aXR5ID0gdGhpcy5fX2dlbmVyYXRlQ2FtZXJhRW50aXR5KGVuZ2luZSwgZ2x0Zk1vZGVsKTtcbiAgICBjb25zdCBjYW1lcmFDb21wb25lbnQgPSBjYW1lcmFFbnRpdHkuZ2V0Q2FtZXJhKCk7XG4gICAgY2FtZXJhQ29tcG9uZW50LmRpcmVjdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMCwgLTFdKTtcbiAgICBpZiAoZ2x0Zk1vZGVsLmFzc2V0ICYmIChnbHRmTW9kZWwuYXNzZXQgYXMgYW55KS5MYXN0U2F2ZWRfQXBwbGljYXRpb25WZW5kb3IpIHtcbiAgICAgIC8vIEZvciBhbiBvbGQgZXhwb3J0ZXIgY29tcGF0aWJpbGl0eVxuICAgICAgY2FtZXJhQ29tcG9uZW50LmRpcmVjdGlvbiA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMSwgMCwgMF0pO1xuICAgICAgY2FtZXJhQ29tcG9uZW50LmRpcmVjdGlvbklubmVyID0gVmVjdG9yMy5mcm9tQ29weUFycmF5KFsxLCAwLCAwXSk7XG4gICAgfVxuICAgIGNhbWVyYUNvbXBvbmVudC51cCA9IFZlY3RvcjMuZnJvbUNvcHlBcnJheShbMCwgMSwgMF0pO1xuICAgIGNhbWVyYUNvbXBvbmVudC50eXBlID0gQ2FtZXJhVHlwZS5mcm9tU3RyaW5nKGNhbWVyYS50eXBlKTtcbiAgICBpZiAoY2FtZXJhQ29tcG9uZW50LnR5cGUgPT09IENhbWVyYVR5cGUuUGVyc3BlY3RpdmUpIHtcbiAgICAgIGNhbWVyYUNvbXBvbmVudC5hc3BlY3QgPSBjYW1lcmEucGVyc3BlY3RpdmUhLmFzcGVjdFJhdGlvID8gY2FtZXJhLnBlcnNwZWN0aXZlIS5hc3BlY3RSYXRpbyA6IDE7XG4gICAgICBjYW1lcmFDb21wb25lbnQuc2V0Rm92eUFuZENoYW5nZUZvY2FsTGVuZ3RoKE1hdGhVdGlsLnJhZGlhblRvRGVncmVlKGNhbWVyYS5wZXJzcGVjdGl2ZSEueWZvdikpO1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnpOZWFyID0gY2FtZXJhLnBlcnNwZWN0aXZlIS56bmVhcjtcbiAgICAgIGNhbWVyYUNvbXBvbmVudC56RmFyID0gY2FtZXJhLnBlcnNwZWN0aXZlIS56ZmFyID8gY2FtZXJhLnBlcnNwZWN0aXZlIS56ZmFyIDogMTAwMDAwO1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnRyeVRvU2V0VGFnKHtcbiAgICAgICAgdGFnOiAnT3JpZ2luYWxGb3ZZJyxcbiAgICAgICAgdmFsdWU6IGNhbWVyYUNvbXBvbmVudC5mb3Z5LFxuICAgICAgfSk7XG4gICAgfSBlbHNlIGlmIChjYW1lcmFDb21wb25lbnQudHlwZSA9PT0gQ2FtZXJhVHlwZS5PcnRob2dyYXBoaWMpIHtcbiAgICAgIGNhbWVyYUNvbXBvbmVudC54TWFnID0gY2FtZXJhLm9ydGhvZ3JhcGhpYyEueG1hZztcbiAgICAgIGNhbWVyYUNvbXBvbmVudC55TWFnID0gY2FtZXJhLm9ydGhvZ3JhcGhpYyEueW1hZztcbiAgICAgIGNhbWVyYUNvbXBvbmVudC56TmVhciA9IGNhbWVyYS5vcnRob2dyYXBoaWMhLnpuZWFyO1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnpGYXIgPSBjYW1lcmEub3J0aG9ncmFwaGljIS56ZmFyO1xuICAgICAgY2FtZXJhQ29tcG9uZW50LnRyeVRvU2V0VGFnKHtcbiAgICAgICAgdGFnOiAnT3JpZ2luYWxYTWFnJyxcbiAgICAgICAgdmFsdWU6IGNhbWVyYUNvbXBvbmVudC54TWFnLFxuICAgICAgfSk7XG4gICAgICBjYW1lcmFDb21wb25lbnQudHJ5VG9TZXRUYWcoe1xuICAgICAgICB0YWc6ICdPcmlnaW5hbFlNYWcnLFxuICAgICAgICB2YWx1ZTogY2FtZXJhQ29tcG9uZW50LnlNYWcsXG4gICAgICB9KTtcbiAgICB9XG4gICAgY2FtZXJhQ29tcG9uZW50LnRyeVRvU2V0VGFnKHtcbiAgICAgIHRhZzogJ09yaWdpbmFsQXNwZWN0JyxcbiAgICAgIHZhbHVlOiBjYW1lcmFDb21wb25lbnQuYXNwZWN0LFxuICAgIH0pO1xuICAgIHJldHVybiBjYW1lcmFFbnRpdHkgYXMgSUNhbWVyYUVudGl0eTtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIGEgbWVzaCBlbnRpdHkgZnJvbSBnbFRGIG1lc2ggZGF0YVxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gbWVzaCAtIFRoZSBnbFRGIG1lc2ggZGF0YVxuICAgKiBAcGFyYW0gbWVzaEluZGV4IC0gSW5kZXggb2YgdGhlIG1lc2ggaW4gdGhlIGdsVEYgbW9kZWxcbiAgICogQHBhcmFtIHJuQnVmZmVycyAtIEFycmF5IG9mIFJob2Rvbml0ZSBidWZmZXJzXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEBwYXJhbSBybk1hdGVyaWFscyAtIEFycmF5IG9mIFJob2Rvbml0ZSBtYXRlcmlhbHNcbiAgICogQHBhcmFtIHJuVGV4dHVyZXMgLSBBcnJheSBvZiBSaG9kb25pdGUgdGV4dHVyZXNcbiAgICogQHBhcmFtIHJuU2FtcGxlcnMgLSBBcnJheSBvZiBSaG9kb25pdGUgc2FtcGxlcnNcbiAgICogQHJldHVybnMgQ29uZmlndXJlZCBtZXNoIGVudGl0eVxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXR1cE1lc2goXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgbWVzaDogUm5NMk1lc2gsXG4gICAgbWVzaEluZGV4OiBJbmRleCxcbiAgICBybkJ1ZmZlcnM6IEJ1ZmZlcltdLFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICBybk1hdGVyaWFsczogTWF0ZXJpYWxbXSxcbiAgICByblRleHR1cmVzOiBUZXh0dXJlW10sXG4gICAgcm5TYW1wbGVyczogU2FtcGxlcltdXG4gICkge1xuICAgIGNvbnN0IG1lc2hFbnRpdHkgPSB0aGlzLl9fZ2VuZXJhdGVNZXNoRW50aXR5KGVuZ2luZSwgZ2x0Zk1vZGVsKTtcbiAgICBjb25zdCBleGlzdGluZ1JuTWVzaCA9IChnbHRmTW9kZWwuYXNzZXQuZXh0cmFzIGFzIGFueSkucm5NZXNoZXNBdEdsdE1lc2hJZHhbbWVzaEluZGV4XT8uZGVyZWYoKSBhcyBNZXNoIHwgdW5kZWZpbmVkO1xuICAgIGxldCByblByaW1pdGl2ZU1vZGUgPSBQcmltaXRpdmVNb2RlLlRyaWFuZ2xlcztcbiAgICBjb25zdCBtZXNoQ29tcG9uZW50ID0gbWVzaEVudGl0eS5nZXRNZXNoKCk7XG5cbiAgICBpZiAoZXhpc3RpbmdSbk1lc2ggIT0gbnVsbCkge1xuICAgICAgbWVzaENvbXBvbmVudC5zZXRNZXNoKGV4aXN0aW5nUm5NZXNoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3Qgcm5NZXNoID0gbmV3IE1lc2goZW5naW5lKTtcbiAgICAgIC8vIHNldCBmbGFnIHRvIHJuTWVzaCB3aXRoIG9wdGlvbnNcbiAgICAgIGNvbnN0IHJuTG9hZGVyT3B0aW9ucyA9IGdsdGZNb2RlbC5hc3NldC5leHRyYXMhLnJuTG9hZGVyT3B0aW9ucztcbiAgICAgIGlmIChybkxvYWRlck9wdGlvbnM/LnRhbmdlbnRDYWxjdWxhdGlvbk1vZGUgIT0gbnVsbCkge1xuICAgICAgICBybk1lc2gudGFuZ2VudENhbGN1bGF0aW9uTW9kZSA9IHJuTG9hZGVyT3B0aW9ucy50YW5nZW50Q2FsY3VsYXRpb25Nb2RlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBzZXR1cE1hdGVyaWFsVmFyaWFudHMgPSAocm5QcmltaXRpdmU6IFByaW1pdGl2ZSwgcHJpbWl0aXZlOiBSbk0yUHJpbWl0aXZlKSA9PiB7XG4gICAgICAgIGNvbnN0IG1hdGVyaWFsVmFyaWFudHMgPSBwcmltaXRpdmUubWF0ZXJpYWxWYXJpYW50cztcbiAgICAgICAgaWYgKElzLm5vdC5leGlzdChtYXRlcmlhbFZhcmlhbnRzKSkge1xuICAgICAgICAgIHJldHVybjtcbiAgICAgICAgfVxuICAgICAgICBmb3IgKGNvbnN0IG1hdGVyaWFsVmFyaWFudCBvZiBtYXRlcmlhbFZhcmlhbnRzKSB7XG4gICAgICAgICAgY29uc3QgbWF0ZXJpYWwgPSBybk1hdGVyaWFsc1ttYXRlcmlhbFZhcmlhbnQubWF0ZXJpYWxdO1xuXG4gICAgICAgICAgZm9yIChjb25zdCB2YXJpYW50TmFtZSBvZiBtYXRlcmlhbFZhcmlhbnQudmFyaWFudHMpIHtcbiAgICAgICAgICAgIHJuUHJpbWl0aXZlLnNldE1hdGVyaWFsVmFyaWFudCh2YXJpYW50TmFtZSwgbWF0ZXJpYWwpO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuICAgICAgfTtcblxuICAgICAgZm9yIChjb25zdCBpIGluIG1lc2gucHJpbWl0aXZlcykge1xuICAgICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoLnByaW1pdGl2ZXNbaV0gYXMgUm5NMlByaW1pdGl2ZTtcbiAgICAgICAgaWYgKHByaW1pdGl2ZS5tb2RlICE9IG51bGwpIHtcbiAgICAgICAgICByblByaW1pdGl2ZU1vZGUgPSBQcmltaXRpdmVNb2RlLmZyb20ocHJpbWl0aXZlLm1vZGUpITtcbiAgICAgICAgfVxuXG4gICAgICAgIGNvbnN0IHJuUHJpbWl0aXZlID0gbmV3IFByaW1pdGl2ZShlbmdpbmUpO1xuXG4gICAgICAgIGNvbnN0IHJuTWF0ZXJpYWwgPVxuICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbCAhPSBudWxsXG4gICAgICAgICAgICA/IHJuTWF0ZXJpYWxzW3ByaW1pdGl2ZS5tYXRlcmlhbF1cbiAgICAgICAgICAgIDogdGhpcy5fX3NldHVwTWF0ZXJpYWwoZW5naW5lLCBnbHRmTW9kZWwsIHJuVGV4dHVyZXMsIHJuU2FtcGxlcnMpO1xuICAgICAgICBzZXR1cE1hdGVyaWFsVmFyaWFudHMocm5QcmltaXRpdmUsIHByaW1pdGl2ZSk7XG5cbiAgICAgICAgaWYgKHJuTWF0ZXJpYWwubWF0ZXJpYWxUeXBlTmFtZS5pbmRleE9mKCdNVG9vbicpICE9PSAtMSkge1xuICAgICAgICAgIGNvbnN0IFZSTVByb3BlcnRpZXMgPSBnbHRmTW9kZWwuZXh0ZW5zaW9ucy5WUk07XG4gICAgICAgICAgaWYgKFZSTVByb3BlcnRpZXM/LnJuRXh0ZW5zaW9uICE9IG51bGwpIHtcbiAgICAgICAgICAgIGNvbnN0IHJuRXh0ZW5zaW9uID0gVlJNUHJvcGVydGllcy5ybkV4dGVuc2lvbjtcbiAgICAgICAgICAgIGNvbnN0IHJlbmRlclBhc3NPdXRsaW5lID0gcm5FeHRlbnNpb24ucmVuZGVyUGFzc091dGxpbmU7XG4gICAgICAgICAgICBjb25zdCBvdXRsaW5lTWF0ZXJpYWwgPSBwcmltaXRpdmUubWF0ZXJpYWxPYmplY3Q/LmV4dHJhcz8ub3V0bGluZU1hdGVyaWFsPy5kZXJlZigpO1xuICAgICAgICAgICAgaWYgKG91dGxpbmVNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICAgICAgICAgIHJlbmRlclBhc3NPdXRsaW5lLnNldE1hdGVyaWFsRm9yUHJpbWl0aXZlKG91dGxpbmVNYXRlcmlhbCwgcm5QcmltaXRpdmUpO1xuICAgICAgICAgICAgICByblByaW1pdGl2ZS5zZXRNYXRlcmlhbFZhcmlhbnQoJ291dGxpbmUnLCBvdXRsaW5lTWF0ZXJpYWwpOyAvLyBUbyBhdHRhY2ggYW4gb3V0bGluZU1hdGVyaWFsIHJlZmVyZW5jZSB0byB0aGUgcHJpbWl0aXZlXG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgLy8gaW5kaWNlc1xuICAgICAgICBsZXQgaW5kaWNlc1JuQWNjZXNzb3I6IEFjY2Vzc29yIHwgdW5kZWZpbmVkO1xuICAgICAgICBjb25zdCBtYXA6IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPiA9IG5ldyBNYXAoKTtcbiAgICAgICAgaWYgKHByaW1pdGl2ZS5leHRlbnNpb25zPy5LSFJfZHJhY29fbWVzaF9jb21wcmVzc2lvbikge1xuICAgICAgICAgIGluZGljZXNSbkFjY2Vzc29yID0gdGhpcy5fX2RlY29kZURyYWNvKGVuZ2luZSwgcHJpbWl0aXZlLCBybkJ1ZmZlcnMsIGdsdGZNb2RlbCwgbWFwKTtcblxuICAgICAgICAgIGlmIChJcy5ub3QuZXhpc3QoaW5kaWNlc1JuQWNjZXNzb3IpKSB7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICB9XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgLy8gaW5kaWNlc1xuICAgICAgICAgIGlmIChJcy5leGlzdChwcmltaXRpdmUuaW5kaWNlcykpIHtcbiAgICAgICAgICAgIGluZGljZXNSbkFjY2Vzc29yID0gdGhpcy5fX2dldFJuQnVmZmVyVmlld0FuZFJuQWNjZXNzb3IoZW5naW5lLCBwcmltaXRpdmUuaW5kaWNlc09iamVjdCEsIHJuQnVmZmVycyk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgLy8gYXR0cmlidXRlc1xuICAgICAgICAgIGNvbnN0IHJuQnVmZmVyVmlld01hcDogTWFwPG51bWJlciwgQnVmZmVyVmlldz4gPSBuZXcgTWFwKCk7XG4gICAgICAgICAgZm9yIChjb25zdCBhdHRyaWJ1dGVOYW1lIGluIHByaW1pdGl2ZS5hdHRyaWJ1dGVzT2JqZWN0cyEpIHtcbiAgICAgICAgICAgIGNvbnN0IHJubTJhdHRyaWJ1dGUgPSBwcmltaXRpdmUuYXR0cmlidXRlc09iamVjdHNbYXR0cmlidXRlTmFtZV0hO1xuICAgICAgICAgICAgY29uc3Qgcm5CdWZmZXIgPSBybkJ1ZmZlcnNbcm5tMmF0dHJpYnV0ZS5idWZmZXJWaWV3T2JqZWN0IS5idWZmZXIhXTtcbiAgICAgICAgICAgIGxldCBybkJ1ZmZlclZpZXc6IEJ1ZmZlclZpZXcgfCB1bmRlZmluZWQ7XG4gICAgICAgICAgICBpZiAoSXMuZXhpc3Qocm5tMmF0dHJpYnV0ZS5idWZmZXJWaWV3KSkge1xuICAgICAgICAgICAgICBybkJ1ZmZlclZpZXcgPSBybkJ1ZmZlclZpZXdNYXAuZ2V0KHJubTJhdHRyaWJ1dGUuYnVmZmVyVmlldyk7XG4gICAgICAgICAgICAgIGlmIChJcy5ub3QuZXhpc3Qocm5CdWZmZXJWaWV3KSkge1xuICAgICAgICAgICAgICAgIHJuQnVmZmVyVmlldyA9IHRoaXMuX19nZXRSbkJ1ZmZlclZpZXcocm5tMmF0dHJpYnV0ZS5idWZmZXJWaWV3T2JqZWN0ISwgcm5CdWZmZXIpO1xuICAgICAgICAgICAgICAgIHJuQnVmZmVyVmlld01hcC5zZXQocm5tMmF0dHJpYnV0ZS5idWZmZXJWaWV3LCBybkJ1ZmZlclZpZXcpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgICAgICBybkJ1ZmZlclZpZXcgPSBybkJ1ZmZlclxuICAgICAgICAgICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiAwLFxuICAgICAgICAgICAgICAgICAgYnl0ZVN0cmlkZTogMCxcbiAgICAgICAgICAgICAgICB9KVxuICAgICAgICAgICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgY29uc3QgYXR0cmlidXRlUm5BY2Nlc3NvciA9IHRoaXMuX19nZXRSbkFjY2Vzc29yKGVuZ2luZSwgcm5tMmF0dHJpYnV0ZSwgcm5CdWZmZXJWaWV3KTtcblxuICAgICAgICAgICAgY29uc3Qgam9pbmVkU3RyaW5nID0gVmVydGV4QXR0cmlidXRlLnRvVmVydGV4QXR0cmlidXRlU2VtYW50aWNKb2luZWRTdHJpbmdBc0dsdGZTdHlsZShcbiAgICAgICAgICAgICAgVmVydGV4QXR0cmlidXRlLmZyb21TdHJpbmcoYXR0cmlidXRlTmFtZSlcbiAgICAgICAgICAgICk7XG4gICAgICAgICAgICBtYXAuc2V0KGpvaW5lZFN0cmluZywgYXR0cmlidXRlUm5BY2Nlc3Nvcik7XG4gICAgICAgICAgfVxuICAgICAgICB9XG5cbiAgICAgICAgcm5QcmltaXRpdmUuc2V0RGF0YShtYXAsIHJuUHJpbWl0aXZlTW9kZSwgcm5NYXRlcmlhbCwgaW5kaWNlc1JuQWNjZXNzb3IpO1xuICAgICAgICB0aGlzLl9fZ2VuZXJhdGVOb3JtYWxzSWZNaXNzaW5nKGVuZ2luZSwgcm5QcmltaXRpdmUsIGluZGljZXNSbkFjY2Vzc29yKTtcblxuICAgICAgICAvLyBtb3JwaCB0YXJnZXRzXG4gICAgICAgIGlmIChwcmltaXRpdmUudGFyZ2V0cyAhPSBudWxsKSB7XG4gICAgICAgICAgLy8gc2V0IGRlZmF1bHQgbnVtYmVyXG4gICAgICAgICAgY29uc3QgdGFyZ2V0czogQXJyYXk8TWFwPFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZywgQWNjZXNzb3I+PiA9IFtdO1xuICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgcHJpbWl0aXZlLnRhcmdldHNPYmplY3RzIS5sZW5ndGg7IGkrKykge1xuICAgICAgICAgICAgY29uc3QgdGFyZ2V0ID0gcHJpbWl0aXZlLnRhcmdldHNPYmplY3RzIVtpXTtcbiAgICAgICAgICAgIGNvbnN0IHRhcmdldE1hcDogTWFwPFZlcnRleEF0dHJpYnV0ZVNlbWFudGljc0pvaW5lZFN0cmluZywgQWNjZXNzb3I+ID0gbmV3IE1hcCgpO1xuICAgICAgICAgICAgZm9yIChjb25zdCBhdHRyaWJ1dGVOYW1lIGluIHRhcmdldCkge1xuICAgICAgICAgICAgICBjb25zdCBhdHRyaWJ1dGVBY2Nlc3NvciA9IHRhcmdldFthdHRyaWJ1dGVOYW1lXTtcbiAgICAgICAgICAgICAgY29uc3QgYXR0cmlidXRlUm5BY2Nlc3NvciA9IHRoaXMuX19nZXRSbkJ1ZmZlclZpZXdBbmRSbkFjY2Vzc29yKGVuZ2luZSwgYXR0cmlidXRlQWNjZXNzb3IsIHJuQnVmZmVycyk7XG4gICAgICAgICAgICAgIGNvbnN0IGF0dHJpYnV0ZVJuQWNjZXNzb3JJbkdQVVZlcnRleERhdGEgPSB0aGlzLl9fY29weVJuQWNjZXNzb3JBbmRCdWZmZXJWaWV3Rm9yTW9ycGhEYXRhKFxuICAgICAgICAgICAgICAgIGVuZ2luZSxcbiAgICAgICAgICAgICAgICBhdHRyaWJ1dGVSbkFjY2Vzc29yXG4gICAgICAgICAgICAgICk7XG4gICAgICAgICAgICAgIGNvbnN0IHZlcnRleEF0dHJpYnV0ZSA9IFZlcnRleEF0dHJpYnV0ZS5mcm9tU3RyaW5nKGF0dHJpYnV0ZU5hbWUpO1xuICAgICAgICAgICAgICBjb25zdCBqb2luZWRTdHJpbmcgPSBWZXJ0ZXhBdHRyaWJ1dGUudG9WZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY0pvaW5lZFN0cmluZ0FzR2x0ZlN0eWxlKHZlcnRleEF0dHJpYnV0ZSk7XG4gICAgICAgICAgICAgIHRhcmdldE1hcC5zZXQoam9pbmVkU3RyaW5nLCBhdHRyaWJ1dGVSbkFjY2Vzc29ySW5HUFVWZXJ0ZXhEYXRhKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIHRhcmdldHMucHVzaCh0YXJnZXRNYXApO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIHJuUHJpbWl0aXZlLnNldEJsZW5kU2hhcGVUYXJnZXRzKHRhcmdldHMpO1xuICAgICAgICB9XG4gICAgICAgIHJuTWVzaC5hZGRQcmltaXRpdmUocm5QcmltaXRpdmUpO1xuICAgICAgfVxuXG4gICAgICBtZXNoQ29tcG9uZW50LnNldE1lc2gocm5NZXNoKTtcbiAgICAgIChnbHRmTW9kZWwuYXNzZXQuZXh0cmFzIGFzIGFueSkucm5NZXNoZXNBdEdsdE1lc2hJZHhbbWVzaEluZGV4XSA9IG5ldyBXZWFrUmVmKHJuTWVzaCk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG1lc2hFbnRpdHk7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyBzcGFyc2UgYWNjZXNzb3IgZGF0YSBieSBhcHBseWluZyBzcGFyc2UgaW5kaWNlcyBhbmQgdmFsdWVzIHRvIHRoZSBiYXNlIGFjY2Vzc29yXG4gICAqIEBwYXJhbSBhY2Nlc3NvciAtIFRoZSBnbFRGIGFjY2Vzc29yIHdpdGggc3BhcnNlIGRhdGFcbiAgICogQHBhcmFtIHJuQWNjZXNzb3IgLSBUaGUgUmhvZG9uaXRlIGFjY2Vzc29yIHRvIG1vZGlmeVxuICAgKi9cbiAgc3RhdGljIHNldFNwYXJzZUFjY2Vzc29yKGFjY2Vzc29yOiBSbk0yQWNjZXNzb3IsIHJuQWNjZXNzb3I6IEFjY2Vzc29yKTogdm9pZCB7XG4gICAgY29uc3QgY291bnQgPSBhY2Nlc3Nvci5zcGFyc2UhLmNvdW50O1xuXG4gICAgLy8gZ2V0IHNwYXJzZSBpbmRpY2VzXG4gICAgY29uc3Qgc3BhcnNlSW5kaWNlcyA9IGFjY2Vzc29yLnNwYXJzZSEuaW5kaWNlcyE7XG4gICAgY29uc3QgaW5kaWNlc0J1ZmZlclZpZXcgPSBzcGFyc2VJbmRpY2VzLmJ1ZmZlclZpZXdPYmplY3Q7XG4gICAgbGV0IGJ1ZmZlcjogVWludDhBcnJheSA9IHNwYXJzZUluZGljZXMuYnVmZmVyVmlld09iamVjdC5idWZmZXJPYmplY3QhLmJ1ZmZlciE7XG4gICAgY29uc3QgYnl0ZU9mZnNldEJ1ZmZlclZpZXdBbmRTcGFyc2VJbmRpY2VzOiBudW1iZXIgPVxuICAgICAgKGluZGljZXNCdWZmZXJWaWV3LmJ5dGVPZmZzZXQgPz8gMCkgKyAoc3BhcnNlSW5kaWNlcy5ieXRlT2Zmc2V0ID8/IDApO1xuXG4gICAgY29uc3QgY29tcG9uZW50Qnl0ZXNJbmRpY2VzID0gdGhpcy5fY2hlY2tCeXRlc1BlckNvbXBvbmVudChzcGFyc2VJbmRpY2VzKTtcbiAgICBjb25zdCBieXRlTGVuZ3RoSW5kaWNlcyA9IGNvbXBvbmVudEJ5dGVzSW5kaWNlcyAqIGNvdW50OyAvLyBpbmRleCBpcyBzY2FsYXJcbiAgICBjb25zdCBkYXRhVmlld0luZGljZXM6IGFueSA9IG5ldyBEYXRhVmlldyhcbiAgICAgIGJ1ZmZlci5idWZmZXIsXG4gICAgICBieXRlT2Zmc2V0QnVmZmVyVmlld0FuZFNwYXJzZUluZGljZXMgKyBidWZmZXIuYnl0ZU9mZnNldCxcbiAgICAgIGJ5dGVMZW5ndGhJbmRpY2VzXG4gICAgKTtcblxuICAgIGNvbnN0IGRhdGFWaWV3TWV0aG9kSW5kaWNlcyA9IHRoaXMuX2NoZWNrRGF0YVZpZXdNZXRob2Qoc3BhcnNlSW5kaWNlcyk7XG5cbiAgICAvLyBnZXQgc3BhcnNlIHZhbHVlc1xuICAgIGNvbnN0IHNwYXJzZVZhbHVlcyA9IGFjY2Vzc29yLnNwYXJzZSEudmFsdWVzITtcbiAgICBjb25zdCB2YWx1ZUJ1ZmZlclZpZXcgPSBzcGFyc2VWYWx1ZXMuYnVmZmVyVmlld09iamVjdDtcbiAgICBidWZmZXIgPSBzcGFyc2VWYWx1ZXMuYnVmZmVyVmlld09iamVjdC5idWZmZXJPYmplY3QhLmJ1ZmZlciE7XG4gICAgY29uc3QgYnl0ZU9mZnNldEJ1ZmZlclZpZXdBbmRBY2Nlc3NvclZhbHVlczogbnVtYmVyID1cbiAgICAgICh2YWx1ZUJ1ZmZlclZpZXcuYnl0ZU9mZnNldCA/PyAwKSArIChzcGFyc2VWYWx1ZXMuYnl0ZU9mZnNldCA/PyAwKTtcblxuICAgIGNvbnN0IGNvbXBvbmVudEJ5dGVzVmFsdWVzID0gdGhpcy5fY2hlY2tCeXRlc1BlckNvbXBvbmVudChhY2Nlc3Nvcik7XG4gICAgY29uc3QgY29tcG9uZW50TlZhbHVlcyA9IHRoaXMuX2NoZWNrQ29tcG9uZW50TnVtYmVyKGFjY2Vzc29yKTtcbiAgICBjb25zdCBieXRlTGVuZ3RoVmFsdWVzID0gY29tcG9uZW50Qnl0ZXNWYWx1ZXMgKiBjb21wb25lbnROVmFsdWVzICogY291bnQ7XG4gICAgY29uc3QgZGF0YVZpZXdWYWx1ZXM6IGFueSA9IG5ldyBEYXRhVmlldyhcbiAgICAgIGJ1ZmZlci5idWZmZXIsXG4gICAgICBieXRlT2Zmc2V0QnVmZmVyVmlld0FuZEFjY2Vzc29yVmFsdWVzICsgYnVmZmVyLmJ5dGVPZmZzZXQsXG4gICAgICBieXRlTGVuZ3RoVmFsdWVzXG4gICAgKTtcbiAgICBjb25zdCBkYXRhVmlld01ldGhvZFZhbHVlcyA9IHRoaXMuX2NoZWNrRGF0YVZpZXdNZXRob2QoYWNjZXNzb3IpO1xuXG4gICAgLy8gc2V0IHNwYXJzZSB2YWx1ZXMgdG8gcm5BY2Nlc3NvclxuICAgIGNvbnN0IHR5cGVkQXJyYXkgPSBybkFjY2Vzc29yLmdldFR5cGVkQXJyYXkoKTtcbiAgICBjb25zdCBsaXR0bGVFbmRpYW4gPSB0cnVlO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgY29uc3QgaW5kZXggPSBkYXRhVmlld0luZGljZXNbZGF0YVZpZXdNZXRob2RJbmRpY2VzXShjb21wb25lbnRCeXRlc0luZGljZXMgKiBpLCBsaXR0bGVFbmRpYW4pO1xuICAgICAgZm9yIChsZXQgaiA9IDA7IGogPCBjb21wb25lbnROVmFsdWVzOyBqKyspIHtcbiAgICAgICAgY29uc3QgdmFsdWUgPSBkYXRhVmlld1ZhbHVlc1tkYXRhVmlld01ldGhvZFZhbHVlc10oXG4gICAgICAgICAgY29tcG9uZW50Qnl0ZXNWYWx1ZXMgKiBjb21wb25lbnROVmFsdWVzICogaSArIGNvbXBvbmVudEJ5dGVzVmFsdWVzICogaixcbiAgICAgICAgICBsaXR0bGVFbmRpYW5cbiAgICAgICAgKTtcbiAgICAgICAgdHlwZWRBcnJheVtpbmRleCAqIGNvbXBvbmVudE5WYWx1ZXMgKyBqXSA9IHZhbHVlO1xuICAgICAgfVxuICAgICAgcm5BY2Nlc3Nvci5zZXRUeXBlZEFycmF5KHR5cGVkQXJyYXkpO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIHVwIFZSTSAxLjAgbWF0ZXJpYWwgcHJvcGVydGllc1xuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgZGF0YVxuICAgKiBAcGFyYW0gbWF0ZXJpYWxKc29uIC0gVGhlIG1hdGVyaWFsIEpTT04gZGF0YVxuICAgKiBAcGFyYW0gcm5Mb2FkZXJPcHRpb25zIC0gTG9hZGVyIG9wdGlvbnNcbiAgICogQHJldHVybnMgQ29uZmlndXJlZCBtYXRlcmlhbCBvciB1bmRlZmluZWQgaWYgbm90IFZSTSAxLjBcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fc2V0VlJNMU1hdGVyaWFsKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICBtYXRlcmlhbEpzb246IFZybTFfTWF0ZXJpYWwsXG4gICAgcm5Mb2FkZXJPcHRpb25zOiBHbHRmTG9hZE9wdGlvblxuICApOiBNYXRlcmlhbCB8IHVuZGVmaW5lZCB7XG4gICAgY29uc3QgVlJNUHJvcGVydGllcyA9IGdsdGZNb2RlbC5leHRlbnNpb25zLlZSTTtcblxuICAgIGNvbnN0IFZSTUNfbWF0ZXJpYWxzX210b29uID0gbWF0ZXJpYWxKc29uLmV4dGVuc2lvbnM/LlZSTUNfbWF0ZXJpYWxzX210b29uO1xuICAgIGlmIChWUk1DX21hdGVyaWFsc19tdG9vbiAhPSBudWxsKSB7XG4gICAgICBjb25zdCBjcmVhdGVNVG9vbjFNYXRlcmlhbCA9IGNyZWF0ZU1Ub29uMU1hdGVyaWFsSW1wbDtcbiAgICAgIGlmIChjcmVhdGVNVG9vbjFNYXRlcmlhbCA9PSBudWxsKSB7XG4gICAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKFxuICAgICAgICAgICdWUk0gMS4wIG1hdGVyaWFsIHN1cHBvcnQgaXMgbm90IGxvYWRlZC4gSW1wb3J0IHRoZSBtb2RlbCB0aHJvdWdoIE1vZGVsQ29udmVydGVyLmNvbnZlcnRUb1Job2Rvbml0ZU9iamVjdCgpLidcbiAgICAgICAgKTtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cblxuICAgICAgLy8gYXJndW1lbnRcbiAgICAgIGNvbnN0IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50ID0gcm5Mb2FkZXJPcHRpb25zLmRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50QXJyYXkhWzBdO1xuXG4gICAgICBjb25zdCBhZGRpdGlvbmFsTmFtZSA9IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50LmFkZGl0aW9uYWxOYW1lO1xuICAgICAgY29uc3QgaXNNb3JwaGluZyA9IHRydWU7IC8vdGhpcy5fX2lzTW9ycGhpbmcobm9kZSwgZ2x0Zk1vZGVsKTtcbiAgICAgIGNvbnN0IGlzU2tpbm5pbmcgPSB0cnVlOyAvLyB0aGlzLl9faXNTa2lubmluZyhub2RlLCBnbHRmTW9kZWwpO1xuICAgICAgY29uc3QgaXNMaWdodGluZyA9IHRoaXMuX19pc0xpZ2h0aW5nKGdsdGZNb2RlbCwgbWF0ZXJpYWxKc29uKTtcbiAgICAgIGNvbnN0IHVzZVRhbmdlbnRBdHRyaWJ1dGUgPSB0cnVlOyAvLyB0aGlzLl9fdXNlVGFuZ2VudEF0dHJpYnV0ZShnbHRmTW9kZWwsIHByaW1pdGl2ZSk7XG4gICAgICBjb25zdCB0ZXh0dXJlcyA9IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50LnRleHR1cmVzO1xuICAgICAgY29uc3Qgc2FtcGxlcnMgPSBkZWZhdWx0TWF0ZXJpYWxIZWxwZXJBcmd1bWVudC5zYW1wbGVycztcbiAgICAgIGNvbnN0IGRlYnVnTW9kZSA9IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50LmRlYnVnTW9kZTtcbiAgICAgIGNvbnN0IG1heEluc3RhbmNlc051bWJlciA9IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50Lm1heEluc3RhbmNlc051bWJlcjtcbiAgICAgIGNvbnN0IG1ha2VPdXRwdXRTcmdiID0gdGhpcy5fX21ha2VPdXRwdXRTcmdiKGdsdGZNb2RlbCk7XG5cbiAgICAgIC8vIG91dGxpbmVcbiAgICAgIGxldCByZW5kZXJQYXNzT3V0bGluZTogUmVuZGVyUGFzcyB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChJcy5leGlzdChWUk1Qcm9wZXJ0aWVzPy5ybkV4dGVuc2lvbikpIHtcbiAgICAgICAgY29uc3Qgcm5FeHRlbnNpb24gPSBWUk1Qcm9wZXJ0aWVzLnJuRXh0ZW5zaW9uO1xuICAgICAgICByZW5kZXJQYXNzT3V0bGluZSA9IHJuRXh0ZW5zaW9uLnJlbmRlclBhc3NPdXRsaW5lIGFzIFJlbmRlclBhc3M7XG4gICAgICAgIHJlbmRlclBhc3NPdXRsaW5lLmlzVnJSZW5kZXJpbmcgPSB0cnVlO1xuICAgICAgICByZW5kZXJQYXNzT3V0bGluZS50cnlUb1NldFVuaXF1ZU5hbWUoJ1ZSTSBPdXRsaW5lIFJlbmRlclBhc3MnLCB0cnVlKTtcbiAgICAgIH1cblxuICAgICAgLy9leGlzdCBvdXRsaW5lXG4gICAgICBpZiAocmVuZGVyUGFzc091dGxpbmUgIT0gbnVsbCkge1xuICAgICAgICBsZXQgb3V0bGluZU1hdGVyaWFsOiBNYXRlcmlhbCB8IHVuZGVmaW5lZDtcbiAgICAgICAgLy8gVGhlIFZSTSAxLjAgc3BlY2lmaWNhdGlvbiBkZWZhdWx0cyBvdXRsaW5lV2lkdGhNb2RlIHRvIFwibm9uZVwiIHdoZW4gaXQgaXMgb21pdHRlZC5cbiAgICAgICAgY29uc3Qgb3V0bGluZVdpZHRoTW9kZSA9IFZSTUNfbWF0ZXJpYWxzX210b29uLm91dGxpbmVXaWR0aE1vZGU7XG4gICAgICAgIGlmIChvdXRsaW5lV2lkdGhNb2RlID09PSAnd29ybGRDb29yZGluYXRlcycgfHwgb3V0bGluZVdpZHRoTW9kZSA9PT0gJ3NjcmVlbkNvb3JkaW5hdGVzJykge1xuICAgICAgICAgIG91dGxpbmVNYXRlcmlhbCA9IGNyZWF0ZU1Ub29uMU1hdGVyaWFsKGVuZ2luZSwge1xuICAgICAgICAgICAgYWRkaXRpb25hbE5hbWUsXG4gICAgICAgICAgICBpc01vcnBoaW5nLFxuICAgICAgICAgICAgaXNTa2lubmluZyxcbiAgICAgICAgICAgIGlzTGlnaHRpbmcsXG4gICAgICAgICAgICB1c2VUYW5nZW50QXR0cmlidXRlLFxuICAgICAgICAgICAgaXNPdXRsaW5lOiB0cnVlLFxuICAgICAgICAgICAgbWF0ZXJpYWxKc29uLFxuICAgICAgICAgICAgdGV4dHVyZXMsXG4gICAgICAgICAgICBzYW1wbGVycyxcbiAgICAgICAgICAgIGRlYnVnTW9kZSxcbiAgICAgICAgICAgIG1heEluc3RhbmNlc051bWJlcixcbiAgICAgICAgICAgIG1ha2VPdXRwdXRTcmdiLFxuICAgICAgICAgIH0pO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKElzLmV4aXN0KG91dGxpbmVNYXRlcmlhbCkpIHtcbiAgICAgICAgICBtYXRlcmlhbEpzb24uZXh0cmFzIS5vdXRsaW5lTWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihvdXRsaW5lTWF0ZXJpYWwpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gY3JlYXRlTVRvb24xTWF0ZXJpYWwoZW5naW5lLCB7XG4gICAgICAgIGFkZGl0aW9uYWxOYW1lLFxuICAgICAgICBpc01vcnBoaW5nLFxuICAgICAgICBpc1NraW5uaW5nLFxuICAgICAgICBpc0xpZ2h0aW5nLFxuICAgICAgICB1c2VUYW5nZW50QXR0cmlidXRlLFxuICAgICAgICBpc091dGxpbmU6IGZhbHNlLFxuICAgICAgICBtYXRlcmlhbEpzb24sXG4gICAgICAgIHRleHR1cmVzLFxuICAgICAgICBzYW1wbGVycyxcbiAgICAgICAgZGVidWdNb2RlLFxuICAgICAgICBtYXhJbnN0YW5jZXNOdW1iZXIsXG4gICAgICAgIG1ha2VPdXRwdXRTcmdiLFxuICAgICAgfSk7XG5cbiAgICAgIC8vIE1vZGVsQ29udmVydGVyLnNldE1Ub29uVGV4dHVyZXModGV4dHVyZXMsIG1hdGVyaWFsUHJvcGVydGllcywgbWF0ZXJpYWwsIHNhbXBsZXJzKTtcblxuICAgICAgLy8gZGlzYWJsZSB1bmxpdFxuICAgICAgKG1hdGVyaWFsSnNvbi5leHRlbnNpb25zIGFzIGFueSkuS0hSX21hdGVyaWFsc191bmxpdCA9IHVuZGVmaW5lZDtcblxuICAgICAgcmV0dXJuIG1hdGVyaWFsO1xuICAgIH1cblxuICAgIC8vIHVzZSBhbm90aGVyIG1hdGVyaWFsXG4gICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgfVxuXG4gIC8qKlxuICAgKiBTZXRzIE1Ub29uIHRleHR1cmUgcGFyYW1ldGVycyBmb3IgVlJNIG1hdGVyaWFsc1xuICAgKiBAcGFyYW0gdGV4dHVyZXMgLSBBcnJheSBvZiB0ZXh0dXJlc1xuICAgKiBAcGFyYW0gbWF0ZXJpYWxQcm9wZXJ0aWVzIC0gVlJNIG1hdGVyaWFsIHByb3BlcnRpZXNcbiAgICogQHBhcmFtIG1hdGVyaWFsIC0gVGhlIG1hdGVyaWFsIHRvIGNvbmZpZ3VyZVxuICAgKiBAcGFyYW0gc2FtcGxlcnMgLSBBcnJheSBvZiBzYW1wbGVyc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgc2V0TVRvb25UZXh0dXJlcyhcbiAgICB0ZXh0dXJlczogYW55LFxuICAgIG1hdGVyaWFsUHJvcGVydGllczogVnJtMHhNYXRlcmlhbFByb3BlcnR5LFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICBzYW1wbGVyczogYW55XG4gICkge1xuICAgIGNvbnN0IGxpdENvbG9yVGV4dHVyZSA9IHRleHR1cmVzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fTWFpblRleF07XG4gICAgaWYgKGxpdENvbG9yVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2xpdENvbG9yVGV4dHVyZScsIHtcbiAgICAgICAgdGV4dHVyZTogbGl0Q29sb3JUZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX01haW5UZXhdLFxuICAgICAgfSk7XG4gICAgfVxuICAgIGNvbnN0IHNoYWRlQ29sb3JUZXh0dXJlID0gdGV4dHVyZXNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9TaGFkZVRleHR1cmVdO1xuICAgIGlmIChzaGFkZUNvbG9yVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3NoYWRlQ29sb3JUZXh0dXJlJywge1xuICAgICAgICB0ZXh0dXJlOiBzaGFkZUNvbG9yVGV4dHVyZSxcbiAgICAgICAgc2FtcGxlcjogc2FtcGxlcnNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9TaGFkZVRleHR1cmVdLFxuICAgICAgfSk7XG4gICAgfVxuICAgIGNvbnN0IHJlY2VpdmVTaGFkb3dUZXh0dXJlID0gdGV4dHVyZXNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9SZWNlaXZlU2hhZG93VGV4dHVyZV07XG4gICAgaWYgKHJlY2VpdmVTaGFkb3dUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAncmVjZWl2ZVNoYWRvd1RleHR1cmUnLCB7XG4gICAgICAgIHRleHR1cmU6IHJlY2VpdmVTaGFkb3dUZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX1JlY2VpdmVTaGFkb3dUZXh0dXJlXSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBzaGFkaW5nR3JhZGVUZXh0dXJlID0gdGV4dHVyZXNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9TaGFkaW5nR3JhZGVUZXh0dXJlXTtcbiAgICBpZiAoc2hhZGluZ0dyYWRlVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3NoYWRpbmdHcmFkZVRleHR1cmUnLCB7XG4gICAgICAgIHRleHR1cmU6IHNoYWRpbmdHcmFkZVRleHR1cmUsXG4gICAgICAgIHNhbXBsZXI6IHNhbXBsZXJzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fU2hhZGluZ0dyYWRlVGV4dHVyZV0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgY29uc3QgcmltVGV4dHVyZSA9IHRleHR1cmVzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fUmltVGV4dHVyZV07XG4gICAgaWYgKHJpbVRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdyaW1UZXh0dXJlJywge1xuICAgICAgICB0ZXh0dXJlOiByaW1UZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX1JpbVRleHR1cmVdLFxuICAgICAgfSk7XG4gICAgfVxuICAgIGNvbnN0IG1hdENhcFRleHR1cmUgPSB0ZXh0dXJlc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX1NwaGVyZUFkZF07XG4gICAgaWYgKG1hdENhcFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdtYXRDYXBUZXh0dXJlJywge1xuICAgICAgICB0ZXh0dXJlOiBtYXRDYXBUZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX1NwaGVyZUFkZF0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgY29uc3QgZW1pc3Npb25UZXh0dXJlID0gdGV4dHVyZXNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9FbWlzc2lvbk1hcF07XG4gICAgaWYgKGVtaXNzaW9uVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2VtaXNzaW9uVGV4dHVyZScsIHtcbiAgICAgICAgdGV4dHVyZTogZW1pc3Npb25UZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX0VtaXNzaW9uTWFwXSxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBub3JtYWxUZXh0dXJlID0gdGV4dHVyZXNbbWF0ZXJpYWxQcm9wZXJ0aWVzLnRleHR1cmVQcm9wZXJ0aWVzLl9CdW1wTWFwXTtcbiAgICBpZiAobm9ybWFsVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ25vcm1hbFRleHR1cmUnLCB7XG4gICAgICAgIHRleHR1cmU6IG5vcm1hbFRleHR1cmUsXG4gICAgICAgIHNhbXBsZXI6IHNhbXBsZXJzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fQnVtcE1hcF0sXG4gICAgICB9KTtcbiAgICB9XG4gICAgY29uc3Qgb3V0bGluZVdpZHRoVGV4dHVyZSA9IHRleHR1cmVzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fT3V0bGluZVdpZHRoVGV4dHVyZV07XG4gICAgaWYgKG91dGxpbmVXaWR0aFRleHR1cmUgIT0gbnVsbCkge1xuICAgICAgc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsICdvdXRsaW5lV2lkdGhUZXh0dXJlJywge1xuICAgICAgICB0ZXh0dXJlOiBvdXRsaW5lV2lkdGhUZXh0dXJlLFxuICAgICAgICBzYW1wbGVyOiBzYW1wbGVyc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX091dGxpbmVXaWR0aFRleHR1cmVdLFxuICAgICAgfSk7XG4gICAgfVxuICAgIGNvbnN0IHV2QW5pbWF0aW9uTWFza1RleHR1cmUgPSB0ZXh0dXJlc1ttYXRlcmlhbFByb3BlcnRpZXMudGV4dHVyZVByb3BlcnRpZXMuX1V2QW5pbU1hc2tUZXh0dXJlXTtcbiAgICBpZiAodXZBbmltYXRpb25NYXNrVGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ3V2QW5pbWF0aW9uTWFza1RleHR1cmUnLCB7XG4gICAgICAgIHRleHR1cmU6IHV2QW5pbWF0aW9uTWFza1RleHR1cmUsXG4gICAgICAgIHNhbXBsZXI6IHNhbXBsZXJzW21hdGVyaWFsUHJvcGVydGllcy50ZXh0dXJlUHJvcGVydGllcy5fVXZBbmltTWFza1RleHR1cmVdLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFNldHMgdXAgVlJNIDAueCBtYXRlcmlhbCBwcm9wZXJ0aWVzXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEBwYXJhbSBtYXRlcmlhbEpzb24gLSBUaGUgbWF0ZXJpYWwgSlNPTiBkYXRhXG4gICAqIEBwYXJhbSBybkxvYWRlck9wdGlvbnMgLSBMb2FkZXIgb3B0aW9uc1xuICAgKiBAcmV0dXJucyBDb25maWd1cmVkIG1hdGVyaWFsIG9yIHVuZGVmaW5lZCBpZiBub3QgVlJNIDAueFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXRWUk0weE1hdGVyaWFsKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICBtYXRlcmlhbEpzb246IFJuTTJNYXRlcmlhbCxcbiAgICBybkxvYWRlck9wdGlvbnM6IEdsdGZMb2FkT3B0aW9uXG4gICk6IE1hdGVyaWFsIHwgdW5kZWZpbmVkIHtcbiAgICBjb25zdCBWUk1Qcm9wZXJ0aWVzID0gZ2x0Zk1vZGVsLmV4dGVuc2lvbnMuVlJNO1xuXG4gICAgY29uc3QgbWF0ZXJpYWxQcm9wZXJ0aWVzID0gbWF0ZXJpYWxKc29uLmV4dHJhcyEudnJtMHhNYXRlcmlhbFByb3BlcnR5IGFzIFZybTB4TWF0ZXJpYWxQcm9wZXJ0eTtcbiAgICBjb25zdCBzaGFkZXJOYW1lID0gbWF0ZXJpYWxQcm9wZXJ0aWVzLnNoYWRlcjtcbiAgICBpZiAoc2hhZGVyTmFtZSA9PT0gJ1ZSTS9NVG9vbicpIHtcbiAgICAgIGNvbnN0IGNyZWF0ZU1Ub29uMHhNYXRlcmlhbCA9IGNyZWF0ZU1Ub29uMHhNYXRlcmlhbEltcGw7XG4gICAgICBpZiAoY3JlYXRlTVRvb24weE1hdGVyaWFsID09IG51bGwpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoXG4gICAgICAgICAgJ1ZSTSAwLnggbWF0ZXJpYWwgc3VwcG9ydCBpcyBub3QgbG9hZGVkLiBJbXBvcnQgdGhlIG1vZGVsIHRocm91Z2ggTW9kZWxDb252ZXJ0ZXIuY29udmVydFRvUmhvZG9uaXRlT2JqZWN0KCkuJ1xuICAgICAgICApO1xuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xuICAgICAgfVxuXG4gICAgICAvLyBhcmd1bWVudFxuICAgICAgY29uc3QgZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnQgPSBybkxvYWRlck9wdGlvbnMuZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnRBcnJheSFbMF07XG5cbiAgICAgIGNvbnN0IGFkZGl0aW9uYWxOYW1lID0gZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnQuYWRkaXRpb25hbE5hbWU7XG4gICAgICBjb25zdCBpc01vcnBoaW5nID0gdHJ1ZTsgLy90aGlzLl9faXNNb3JwaGluZyhub2RlLCBnbHRmTW9kZWwpO1xuICAgICAgY29uc3QgaXNTa2lubmluZyA9IHRydWU7IC8vdGhpcy5fX2lzU2tpbm5pbmcobm9kZSwgZ2x0Zk1vZGVsKTtcbiAgICAgIGNvbnN0IGlzTGlnaHRpbmcgPSB0aGlzLl9faXNMaWdodGluZyhnbHRmTW9kZWwsIG1hdGVyaWFsSnNvbik7XG4gICAgICBjb25zdCB1c2VUYW5nZW50QXR0cmlidXRlID0gdHJ1ZTtcbiAgICAgIGNvbnN0IHRleHR1cmVzID0gZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnQudGV4dHVyZXM7XG4gICAgICBjb25zdCBzYW1wbGVycyA9IGRlZmF1bHRNYXRlcmlhbEhlbHBlckFyZ3VtZW50LnNhbXBsZXJzO1xuICAgICAgY29uc3QgZGVidWdNb2RlID0gZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnQuZGVidWdNb2RlO1xuICAgICAgY29uc3QgbWF4SW5zdGFuY2VzTnVtYmVyID0gZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnQubWF4SW5zdGFuY2VzTnVtYmVyO1xuICAgICAgY29uc3QgbWFrZU91dHB1dFNyZ2IgPSB0aGlzLl9fbWFrZU91dHB1dFNyZ2IoZ2x0Zk1vZGVsKTtcblxuICAgICAgLy8gb3V0bGluZVxuICAgICAgbGV0IHJlbmRlclBhc3NPdXRsaW5lOiBSZW5kZXJQYXNzIHwgdW5kZWZpbmVkO1xuICAgICAgaWYgKElzLmV4aXN0KFZSTVByb3BlcnRpZXM/LnJuRXh0ZW5zaW9uKSkge1xuICAgICAgICBjb25zdCBybkV4dGVuc2lvbiA9IFZSTVByb3BlcnRpZXMucm5FeHRlbnNpb247XG4gICAgICAgIHJlbmRlclBhc3NPdXRsaW5lID0gcm5FeHRlbnNpb24ucmVuZGVyUGFzc091dGxpbmUgYXMgUmVuZGVyUGFzcztcbiAgICAgICAgcmVuZGVyUGFzc091dGxpbmUuaXNWclJlbmRlcmluZyA9IHRydWU7XG4gICAgICAgIHJlbmRlclBhc3NPdXRsaW5lLnRyeVRvU2V0VW5pcXVlTmFtZSgnVlJNIE91dGxpbmUgUmVuZGVyUGFzcycsIHRydWUpO1xuICAgICAgfVxuXG4gICAgICAvL2V4aXN0IG91dGxpbmVcbiAgICAgIGlmIChyZW5kZXJQYXNzT3V0bGluZSAhPSBudWxsKSB7XG4gICAgICAgIGxldCBvdXRsaW5lTWF0ZXJpYWw6IE1hdGVyaWFsIHwgdW5kZWZpbmVkO1xuICAgICAgICBpZiAobWF0ZXJpYWxQcm9wZXJ0aWVzLmZsb2F0UHJvcGVydGllcy5fT3V0bGluZVdpZHRoTW9kZSAhPT0gMCkge1xuICAgICAgICAgIG91dGxpbmVNYXRlcmlhbCA9IGNyZWF0ZU1Ub29uMHhNYXRlcmlhbChlbmdpbmUsIHtcbiAgICAgICAgICAgIGFkZGl0aW9uYWxOYW1lLFxuICAgICAgICAgICAgaXNNb3JwaGluZyxcbiAgICAgICAgICAgIGlzU2tpbm5pbmcsXG4gICAgICAgICAgICBpc0xpZ2h0aW5nLFxuICAgICAgICAgICAgdXNlVGFuZ2VudEF0dHJpYnV0ZSxcbiAgICAgICAgICAgIGlzT3V0bGluZTogdHJ1ZSxcbiAgICAgICAgICAgIG1hdGVyaWFsUHJvcGVydGllcyxcbiAgICAgICAgICAgIHRleHR1cmVzLFxuICAgICAgICAgICAgc2FtcGxlcnMsXG4gICAgICAgICAgICBkZWJ1Z01vZGUsXG4gICAgICAgICAgICBtYXhJbnN0YW5jZXNOdW1iZXIsXG4gICAgICAgICAgICBtYWtlT3V0cHV0U3JnYixcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmIChJcy5leGlzdChvdXRsaW5lTWF0ZXJpYWwpKSB7XG4gICAgICAgICAgTW9kZWxDb252ZXJ0ZXIuc2V0TVRvb25UZXh0dXJlcyh0ZXh0dXJlcywgbWF0ZXJpYWxQcm9wZXJ0aWVzLCBvdXRsaW5lTWF0ZXJpYWwsIHNhbXBsZXJzKTtcbiAgICAgICAgICBtYXRlcmlhbEpzb24uZXh0cmFzIS5vdXRsaW5lTWF0ZXJpYWwgPSBuZXcgV2Vha1JlZihvdXRsaW5lTWF0ZXJpYWwpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IG1hdGVyaWFsID0gY3JlYXRlTVRvb24weE1hdGVyaWFsKGVuZ2luZSwge1xuICAgICAgICBhZGRpdGlvbmFsTmFtZSxcbiAgICAgICAgaXNNb3JwaGluZyxcbiAgICAgICAgaXNTa2lubmluZyxcbiAgICAgICAgaXNMaWdodGluZyxcbiAgICAgICAgdXNlVGFuZ2VudEF0dHJpYnV0ZSxcbiAgICAgICAgaXNPdXRsaW5lOiBmYWxzZSxcbiAgICAgICAgbWF0ZXJpYWxQcm9wZXJ0aWVzLFxuICAgICAgICB0ZXh0dXJlcyxcbiAgICAgICAgc2FtcGxlcnMsXG4gICAgICAgIGRlYnVnTW9kZSxcbiAgICAgICAgbWF4SW5zdGFuY2VzTnVtYmVyLFxuICAgICAgICBtYWtlT3V0cHV0U3JnYixcbiAgICAgIH0pO1xuXG4gICAgICBNb2RlbENvbnZlcnRlci5zZXRNVG9vblRleHR1cmVzKHRleHR1cmVzLCBtYXRlcmlhbFByb3BlcnRpZXMsIG1hdGVyaWFsLCBzYW1wbGVycyk7XG5cbiAgICAgIHJldHVybiBtYXRlcmlhbDtcbiAgICB9XG5cbiAgICAvLyB1c2UgYW5vdGhlciBtYXRlcmlhbFxuICAgIHJldHVybiB1bmRlZmluZWQ7XG4gIH1cblxuICAvKipcbiAgICogR2VuZXJhdGVzIGFuIGFwcHJvcHJpYXRlIG1hdGVyaWFsIGJhc2VkIG9uIGdsVEYgbWF0ZXJpYWwgZGF0YSBhbmQgbG9hZGVyIG9wdGlvbnNcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHBhcmFtIHJuVGV4dHVyZXMgLSBBcnJheSBvZiBsb2FkZWQgUmhvZG9uaXRlIHRleHR1cmVzXG4gICAqIEBwYXJhbSByblNhbXBsZXJzIC0gQXJyYXkgb2YgbG9hZGVkIFJob2Rvbml0ZSBzYW1wbGVyc1xuICAgKiBAcGFyYW0gbWF0ZXJpYWxKc29uIC0gVGhlIG1hdGVyaWFsIEpTT04gZGF0YSAob3B0aW9uYWwpXG4gICAqIEByZXR1cm5zIEdlbmVyYXRlZCBtYXRlcmlhbFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZW5lcmF0ZUFwcHJvcHJpYXRlTWF0ZXJpYWwoXG4gICAgZW5naW5lOiBFbmdpbmUsXG4gICAgZ2x0Zk1vZGVsOiBSbk0yLFxuICAgIHJuVGV4dHVyZXM6IFRleHR1cmVbXSxcbiAgICByblNhbXBsZXJzOiBTYW1wbGVyW10sXG4gICAgbWF0ZXJpYWxKc29uPzogUm5NMk1hdGVyaWFsXG4gICk6IE1hdGVyaWFsIHtcbiAgICBjb25zdCBpc1RyYW5zbHVjZW50ID0gSXMuZXhpc3QobWF0ZXJpYWxKc29uPy5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX3RyYW5zbWlzc2lvbik7XG4gICAgLy8gaWYgcm5Mb2FkZXJPcHRpb25zIGlzIHNldCBzb21ldGhpbmcsIGRvIHNwZWNpYWwgZGVhbFxuICAgIGlmIChnbHRmTW9kZWwuYXNzZXQuZXh0cmFzPy5ybkxvYWRlck9wdGlvbnMgIT0gbnVsbCkge1xuICAgICAgY29uc3Qgcm5Mb2FkZXJPcHRpb25zID0gZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcy5ybkxvYWRlck9wdGlvbnM7XG5cbiAgICAgIC8vIEZvciBzcGVjaWZpZWQgbG9hZGVyIGV4dGVuc2lvblxuICAgICAgaWYgKHJuTG9hZGVyT3B0aW9ucy5sb2FkZXJFeHRlbnNpb24/LmlzTmVlZGVkVG9Vc2VUaGlzTWF0ZXJpYWw/LihnbHRmTW9kZWwpKSB7XG4gICAgICAgIGNvbnN0IGxvYWRlckV4dGVuc2lvbiA9IGdsdGZNb2RlbC5hc3NldC5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucz8ubG9hZGVyRXh0ZW5zaW9uO1xuICAgICAgICBpZiAobG9hZGVyRXh0ZW5zaW9uPy5nZW5lcmF0ZU1hdGVyaWFsICE9IG51bGwpIHtcbiAgICAgICAgICByZXR1cm4gbG9hZGVyRXh0ZW5zaW9uLmdlbmVyYXRlTWF0ZXJpYWwobWF0ZXJpYWxKc29uISk7XG4gICAgICAgIH1cbiAgICAgIH1cblxuICAgICAgLy8gRm9yIFZSTTB4XG4gICAgICBpZiAocm5Mb2FkZXJPcHRpb25zLl9faXNJbXBvcnRWUk0weCkge1xuICAgICAgICBjb25zdCBtYXRlcmlhbCA9IHRoaXMuX19zZXRWUk0weE1hdGVyaWFsKGVuZ2luZSwgZ2x0Zk1vZGVsLCBtYXRlcmlhbEpzb24hLCBybkxvYWRlck9wdGlvbnMpO1xuICAgICAgICBpZiAoSXMuZXhpc3QobWF0ZXJpYWwpKSB7XG4gICAgICAgICAgbWF0ZXJpYWwuaXNUcmFuc2x1Y2VudCA9IGlzVHJhbnNsdWNlbnQ7XG4gICAgICAgICAgcmV0dXJuIG1hdGVyaWFsO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIEZvciBzcGVjaWZpZWQgZGVmYXVsdCBtYXRlcmlhbCBoZWxwZXJcbiAgICAgIGNvbnN0IG1hdGVyaWFsSGVscGVyID0gcm5Mb2FkZXJPcHRpb25zLmRlZmF1bHRNYXRlcmlhbEhlbHBlcjtcbiAgICAgIGlmIChtYXRlcmlhbEhlbHBlciAhPSBudWxsKSB7XG4gICAgICAgIHJldHVybiBtYXRlcmlhbEhlbHBlcihlbmdpbmUsIC4uLihybkxvYWRlck9wdGlvbnMuZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnRBcnJheSA/PyBbXSkpO1xuICAgICAgfVxuICAgICAgaWYgKHJuTG9hZGVyT3B0aW9ucy5kZWZhdWx0TWF0ZXJpYWxIZWxwZXJOYW1lICE9IG51bGwpIHtcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoXG4gICAgICAgICAgYGRlZmF1bHRNYXRlcmlhbEhlbHBlck5hbWUgKFwiJHtybkxvYWRlck9wdGlvbnMuZGVmYXVsdE1hdGVyaWFsSGVscGVyTmFtZX1cIikgaXMgbm8gbG9uZ2VyIHN1cHBvcnRlZC4gYCArXG4gICAgICAgICAgICAnUGFzcyB0aGUgZnVuY3Rpb24gd2l0aCBkZWZhdWx0TWF0ZXJpYWxIZWxwZXIgaW5zdGVhZCwgZS5nLiBkZWZhdWx0TWF0ZXJpYWxIZWxwZXI6IGNyZWF0ZUNsYXNzaWNVYmVyTWF0ZXJpYWwuJ1xuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIHByZSBkYXRhXG4gICAgY29uc3QgaXNNb3JwaGluZyA9IHRydWU7IC8vIHRoaXMuX19pc01vcnBoaW5nKG5vZGUsIGdsdGZNb2RlbCk7XG4gICAgY29uc3QgaXNTa2lubmluZyA9IHRydWU7IC8vdGhpcy5fX2lzU2tpbm5pbmcobm9kZSwgZ2x0Zk1vZGVsKTtcbiAgICBjb25zdCBpc0xpZ2h0aW5nID0gdGhpcy5fX2lzTGlnaHRpbmcoZ2x0Zk1vZGVsLCBtYXRlcmlhbEpzb24pO1xuICAgIGNvbnN0IGFkZGl0aW9uYWxOYW1lID0gJyc7XG5cbiAgICBjb25zdCBybkxvYWRlck9wdGlvbnMgPSBnbHRmTW9kZWwuYXNzZXQuZXh0cmFzPy5ybkxvYWRlck9wdGlvbnMgPz8ge307XG4gICAgY29uc3QgdXNlTm9ybWFsVGV4dHVyZSA9IG1hdGVyaWFsSnNvbj8ubm9ybWFsVGV4dHVyZSAhPSBudWxsO1xuICAgIGNvbnN0IG1heE1hdGVyaWFsSW5zdGFuY2VOdW1iZXI6IG51bWJlciA9IGVuZ2luZS5jb25maWcubWF0ZXJpYWxDb3VudFBlckJ1ZmZlclZpZXc7XG4gICAgY29uc3QgcGJyVWJlck1hdGVyaWFsT3B0aW9ucyA9IHtcbiAgICAgIGlzTW9ycGhpbmcsXG4gICAgICBpc1NraW5uaW5nLFxuICAgICAgaXNMaWdodGluZyxcbiAgICAgIGlzT2NjbHVzaW9uOiBJcy5leGlzdChtYXRlcmlhbEpzb24/Lm9jY2x1c2lvblRleHR1cmUpLFxuICAgICAgaXNFbWlzc2l2ZTogSXMuZXhpc3QobWF0ZXJpYWxKc29uPy5lbWlzc2l2ZVRleHR1cmUpLFxuICAgICAgaXNDbGVhcmNvYXQ6IElzLmV4aXN0KG1hdGVyaWFsSnNvbj8uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc19jbGVhcmNvYXQpLFxuICAgICAgaXNUcmFuc21pc3Npb246IElzLmV4aXN0KG1hdGVyaWFsSnNvbj8uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc190cmFuc21pc3Npb24pLFxuICAgICAgaXNWb2x1bWU6IElzLmV4aXN0KG1hdGVyaWFsSnNvbj8uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc192b2x1bWUpLFxuICAgICAgaXNTaGVlbjogSXMuZXhpc3QobWF0ZXJpYWxKc29uPy5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX3NoZWVuKSxcbiAgICAgIGlzU3BlY3VsYXI6IElzLmV4aXN0KG1hdGVyaWFsSnNvbj8uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc19zcGVjdWxhciksXG4gICAgICBpc0lyaWRlc2NlbmNlOiBJcy5leGlzdChtYXRlcmlhbEpzb24/LmV4dGVuc2lvbnM/LktIUl9tYXRlcmlhbHNfaXJpZGVzY2VuY2UpLFxuICAgICAgaXNBbmlzb3Ryb3B5OiBJcy5leGlzdChtYXRlcmlhbEpzb24/LmV4dGVuc2lvbnM/LktIUl9tYXRlcmlhbHNfYW5pc290cm9weSksXG4gICAgICBpc0Rpc3BlcnNpb246IElzLmV4aXN0KG1hdGVyaWFsSnNvbj8uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc19kaXNwZXJzaW9uKSxcbiAgICAgIGlzRW1pc3NpdmVTdHJlbmd0aDogSXMuZXhpc3QobWF0ZXJpYWxKc29uPy5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX2VtaXNzaXZlX3N0cmVuZ3RoKSxcbiAgICAgIGlzRGlmZnVzZVRyYW5zbWlzc2lvbjogSXMuZXhpc3QobWF0ZXJpYWxKc29uPy5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX2RpZmZ1c2VfdHJhbnNtaXNzaW9uKSxcbiAgICAgIGlzU2hhZG93OiAhIXJuTG9hZGVyT3B0aW9ucy5zaGFkb3csXG4gICAgICB1c2VOb3JtYWxUZXh0dXJlLFxuICAgICAgLy8gT25seSB0aGUgZXh0ZW5zaW9uIHRleHR1cmVzIHRoZSBtYXRlcmlhbCBoYXMsIHNvIHRoYXQgaXQgc3RheXMgd2l0aGluIHRoZSB0ZXh0dXJlcyBhIGRldmljZSBhbGxvd3MuXG4gICAgICBmZWF0dXJlczogZ2V0R2x0ZlRleHR1cmVGZWF0dXJlcyhQYnJVYmVyLnNjaGVtYSwgbWF0ZXJpYWxKc29uKSxcbiAgICAgIGFkZGl0aW9uYWxOYW1lOiBhZGRpdGlvbmFsTmFtZSxcbiAgICAgIG1heEluc3RhbmNlc051bWJlcjogbWF4TWF0ZXJpYWxJbnN0YW5jZU51bWJlcixcbiAgICB9O1xuXG4gICAgaWYgKElzLmV4aXN0KG1hdGVyaWFsSnNvbikpIHtcbiAgICAgIGlmIChtYXRlcmlhbEpzb24uZXh0ZW5zaW9ucz8uVlJNQ19tYXRlcmlhbHNfbXRvb24gIT0gbnVsbCkge1xuICAgICAgICBjb25zdCBybkxvYWRlck9wdGlvbnMgPSBnbHRmTW9kZWwuYXNzZXQuZXh0cmFzIS5ybkxvYWRlck9wdGlvbnMhO1xuICAgICAgICBjb25zdCBtYXRlcmlhbCA9IHRoaXMuX19zZXRWUk0xTWF0ZXJpYWwoZW5naW5lLCBnbHRmTW9kZWwsIG1hdGVyaWFsSnNvbiBhcyBWcm0xX01hdGVyaWFsLCBybkxvYWRlck9wdGlvbnMpO1xuICAgICAgICBpZiAoSXMuZXhpc3QobWF0ZXJpYWwpKSB7XG4gICAgICAgICAgbWF0ZXJpYWwuaXNUcmFuc2x1Y2VudCA9IGlzVHJhbnNsdWNlbnQ7XG4gICAgICAgICAgcmV0dXJuIG1hdGVyaWFsO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIEZvciBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uIChub2RlLWJhc2VkIHNoYWRlciBtYXRlcmlhbHMpXG4gICAgICBpZiAoUmhvZG9uaXRlSW1wb3J0RXh0ZW5zaW9uLmhhc05vZGVCYXNlZE1hdGVyaWFsRXh0ZW5zaW9uKG1hdGVyaWFsSnNvbikpIHtcbiAgICAgICAgLy8gQ3JlYXRlIGFuZCByZXR1cm4gbm9kZS1iYXNlZCBjdXN0b20gbWF0ZXJpYWxcbiAgICAgICAgY29uc3QgY3VzdG9tTWF0ZXJpYWwgPSBSaG9kb25pdGVJbXBvcnRFeHRlbnNpb24uY3JlYXRlTm9kZUJhc2VkTWF0ZXJpYWwoXG4gICAgICAgICAgZW5naW5lLFxuICAgICAgICAgIGdsdGZNb2RlbCxcbiAgICAgICAgICBtYXRlcmlhbEpzb24sXG4gICAgICAgICAgcm5UZXh0dXJlcyA/PyBbXSxcbiAgICAgICAgICByblNhbXBsZXJzID8/IFtdLFxuICAgICAgICAgIHBiclViZXJNYXRlcmlhbE9wdGlvbnNcbiAgICAgICAgKTtcbiAgICAgICAgaWYgKElzLmV4aXN0KGN1c3RvbU1hdGVyaWFsKSkge1xuICAgICAgICAgIGN1c3RvbU1hdGVyaWFsLmlzVHJhbnNsdWNlbnQgPSBpc1RyYW5zbHVjZW50O1xuICAgICAgICAgIHJldHVybiBjdXN0b21NYXRlcmlhbDtcbiAgICAgICAgfVxuICAgICAgICAvLyBUaGUgbm9kZS1iYXNlZCBtYXRlcmlhbCBpbXBsZW1lbnRhdGlvbiBpcyBsb2FkZWQgb24gZGVtYW5kLiBGYWxsaW5nIGJhY2sgdG8gdGhlIGRlZmF1bHQgbWF0ZXJpYWxcbiAgICAgICAgLy8ga2VlcHMgdGhlIHN5bmNocm9ub3VzIGNvbnZlcnRUb1Job2Rvbml0ZU9iamVjdFNpbXBsZSgpIHBhdGggdXNhYmxlLlxuICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihcbiAgICAgICAgICAnUkhPRE9OSVRFX21hdGVyaWFsc19ub2RlOiBGYWlsZWQgdG8gY3JlYXRlIGEgbm9kZS1iYXNlZCBtYXRlcmlhbC4gRmFsbGluZyBiYWNrIHRvIHRoZSBkZWZhdWx0IG1hdGVyaWFsLidcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBpZiAoTnVtYmVyLnBhcnNlRmxvYXQoZ2x0Zk1vZGVsLmFzc2V0Py52ZXJzaW9uKSA+PSAyKSB7XG4gICAgICAvLyBGb3IgZ2xURiAyXG4gICAgICBjb25zdCBtYXRlcmlhbCA9IGNyZWF0ZVBiclViZXJNYXRlcmlhbChlbmdpbmUsIHBiclViZXJNYXRlcmlhbE9wdGlvbnMpO1xuICAgICAgY29uc3QgbWFrZU91dHB1dFNyZ2IgPSB0aGlzLl9fbWFrZU91dHB1dFNyZ2IoZ2x0Zk1vZGVsKTtcbiAgICAgIGlmIChJcy5leGlzdChtYWtlT3V0cHV0U3JnYikpIHtcbiAgICAgICAgbWF0ZXJpYWwucGFyYW1zLm1ha2VPdXRwdXRTcmdiID0gbWFrZU91dHB1dFNyZ2I7XG4gICAgICB9XG4gICAgICBtYXRlcmlhbC5pc1RyYW5zbHVjZW50ID0gaXNUcmFuc2x1Y2VudDtcbiAgICAgIHJldHVybiBtYXRlcmlhbDtcbiAgICB9XG4gICAgLy8gRm9yIGdsVEYgMVxuICAgIGNvbnN0IG1hdGVyaWFsID0gY3JlYXRlQ2xhc3NpY1ViZXJNYXRlcmlhbChlbmdpbmUsIHtcbiAgICAgIGlzU2tpbm5pbmcsXG4gICAgICBpc0xpZ2h0aW5nLFxuICAgICAgYWRkaXRpb25hbE5hbWU6IGFkZGl0aW9uYWxOYW1lLFxuICAgICAgbWF4SW5zdGFuY2VzTnVtYmVyOiBtYXhNYXRlcmlhbEluc3RhbmNlTnVtYmVyLFxuICAgIH0pO1xuICAgIG1hdGVyaWFsLmlzVHJhbnNsdWNlbnQgPSBpc1RyYW5zbHVjZW50O1xuICAgIHJldHVybiBtYXRlcmlhbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIGlmIGxpZ2h0aW5nIHNob3VsZCBiZSBlbmFibGVkIGZvciBhIG1hdGVyaWFsXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgZ2xURiBtb2RlbCBkYXRhXG4gICAqIEBwYXJhbSBtYXRlcmlhbEpzb24gLSBUaGUgbWF0ZXJpYWwgSlNPTiBkYXRhIChvcHRpb25hbClcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBsaWdodGluZyBzaG91bGQgYmUgZW5hYmxlZFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19pc0xpZ2h0aW5nKGdsdGZNb2RlbDogUm5NMiwgbWF0ZXJpYWxKc29uPzogUm5NMk1hdGVyaWFsKSB7XG4gICAgY29uc3QgYXJndW1lbnQgPSBnbHRmTW9kZWw/LmFzc2V0Py5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucz8uZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnRBcnJheSFbMF07XG4gICAgaWYgKGFyZ3VtZW50Py5pc0xpZ2h0aW5nICE9IG51bGwpIHtcbiAgICAgIHJldHVybiBhcmd1bWVudC5pc0xpZ2h0aW5nIGFzIGJvb2xlYW47XG4gICAgfVxuICAgIHJldHVybiBtYXRlcmlhbEpzb24/LmV4dGVuc2lvbnM/LktIUl9tYXRlcmlhbHNfdW5saXQgPT0gbnVsbDtcbiAgfVxuXG4gIC8qKlxuICAgKiBEZXRlcm1pbmVzIGlmIHRhbmdlbnQgYXR0cmlidXRlcyBzaG91bGQgYmUgdXNlZCBmb3IgYSBwcmltaXRpdmVcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBnbFRGIG1vZGVsIGRhdGFcbiAgICogQHBhcmFtIHByaW1pdGl2ZSAtIFRoZSBnbFRGIHByaW1pdGl2ZSBkYXRhXG4gICAqIEByZXR1cm5zIFRydWUgaWYgdGFuZ2VudCBhdHRyaWJ1dGVzIHNob3VsZCBiZSB1c2VkXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX3VzZVRhbmdlbnRBdHRyaWJ1dGUoZ2x0Zk1vZGVsOiBSbk0yLCBwcmltaXRpdmU6IFJuTTJQcmltaXRpdmUpIHtcbiAgICBjb25zdCB0YW5nZW50Q2FsY3VsYXRpb25Nb2RlID0gZ2x0Zk1vZGVsPy5hc3NldD8uZXh0cmFzPy5ybkxvYWRlck9wdGlvbnM/LnRhbmdlbnRDYWxjdWxhdGlvbk1vZGU7XG5cbiAgICBzd2l0Y2ggKHRhbmdlbnRDYWxjdWxhdGlvbk1vZGUpIHtcbiAgICAgIGNhc2UgMDogLy8gZG8gbm90IHVzZSBub3JtYWwgbWFwXG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIGNhc2UgMTogLy8gdGFuZ2VudCBhdHRyaWJ1dGUgKyBjYWxjdWxhdGVkIHRhbmdlbnQgaW4gc2hhZGVyXG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAyOiAvLyB0YW5nZW50IGF0dHJpYnV0ZSArIHByZS1jYWxjdWxhdGVkIHRhbmdlbnRcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICBjYXNlIDM6IC8vIGZvcmNlIGNhbGMgaW4gc2hhZGVyXG4gICAgICAgIHJldHVybiBmYWxzZTtcbiAgICAgIGNhc2UgNDogLy8gZm9yY2UgcHJlLWNhbGNcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICBkZWZhdWx0OlxuICAgIH1cblxuICAgIGZvciAoY29uc3QgYXR0cmlidXRlIGluIHByaW1pdGl2ZS5hdHRyaWJ1dGVzKSB7XG4gICAgICBpZiAoYXR0cmlidXRlID09PSAnVEFOR0VOVCcpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fdXNlTm9ybWFsVGV4dHVyZShnbHRmTW9kZWw6IFJuTTIpIHtcbiAgICBjb25zdCBhcmd1bWVudCA9IGdsdGZNb2RlbD8uYXNzZXQ/LmV4dHJhcz8ucm5Mb2FkZXJPcHRpb25zPy5kZWZhdWx0TWF0ZXJpYWxIZWxwZXJBcmd1bWVudEFycmF5IVswXTtcbiAgICBpZiAoYXJndW1lbnQ/LnVzZU5vcm1hbFRleHR1cmUgPT09IGZhbHNlKSB7XG4gICAgICByZXR1cm4gZmFsc2U7XG4gICAgfVxuICAgIHJldHVybiBnbHRmTW9kZWw/LmFzc2V0Py5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucz8udGFuZ2VudENhbGN1bGF0aW9uTW9kZSAhPT0gMDtcbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9fbWFrZU91dHB1dFNyZ2IoZ2x0Zk1vZGVsOiBSbk0yKSB7XG4gICAgY29uc3QgYXJndW1lbnQgPSBnbHRmTW9kZWw/LmFzc2V0Py5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucz8uZGVmYXVsdE1hdGVyaWFsSGVscGVyQXJndW1lbnRBcnJheSFbMF07XG4gICAgcmV0dXJuIGFyZ3VtZW50Py5tYWtlT3V0cHV0U3JnYiBhcyBib29sZWFuIHwgdW5kZWZpbmVkO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19zZXR1cE1hdGVyaWFsKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICByblRleHR1cmVzOiBUZXh0dXJlW10sXG4gICAgcm5TYW1wbGVyczogU2FtcGxlcltdLFxuICAgIG1hdGVyaWFsSnNvbj86IFJuTTJNYXRlcmlhbFxuICApOiBNYXRlcmlhbCB7XG4gICAgY29uc3QgbWF0ZXJpYWw6IE1hdGVyaWFsID0gdGhpcy5fX2dlbmVyYXRlQXBwcm9wcmlhdGVNYXRlcmlhbChcbiAgICAgIGVuZ2luZSxcbiAgICAgIGdsdGZNb2RlbCxcbiAgICAgIHJuVGV4dHVyZXMsXG4gICAgICByblNhbXBsZXJzLFxuICAgICAgbWF0ZXJpYWxKc29uXG4gICAgKTtcbiAgICBpZiAobWF0ZXJpYWxKc29uID09IG51bGwpIHJldHVybiBtYXRlcmlhbDtcblxuICAgIE1vZGVsQ29udmVydGVyLnNldFBhcmFtZXRlcnNUb01hdGVyaWFsKG1hdGVyaWFsSnNvbiwgZ2x0Zk1vZGVsLCBtYXRlcmlhbCwgcm5UZXh0dXJlcywgcm5TYW1wbGVycywgZmFsc2UpO1xuXG4gICAgaWYgKG1hdGVyaWFsSnNvbi5leHRyYXM/Lm91dGxpbmVNYXRlcmlhbCAhPSBudWxsKSB7XG4gICAgICBNb2RlbENvbnZlcnRlci5zZXRQYXJhbWV0ZXJzVG9NYXRlcmlhbChcbiAgICAgICAgbWF0ZXJpYWxKc29uLFxuICAgICAgICBnbHRmTW9kZWwsXG4gICAgICAgIG1hdGVyaWFsSnNvbi5leHRyYXMub3V0bGluZU1hdGVyaWFsLmRlcmVmKCksXG4gICAgICAgIHJuVGV4dHVyZXMsXG4gICAgICAgIHJuU2FtcGxlcnMsXG4gICAgICAgIHRydWVcbiAgICAgICk7XG4gICAgfVxuXG4gICAgcmV0dXJuIG1hdGVyaWFsO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgc2V0UGFyYW1ldGVyc1RvTWF0ZXJpYWwoXG4gICAgbWF0ZXJpYWxKc29uOiBSbk0yTWF0ZXJpYWwsXG4gICAgZ2x0Zk1vZGVsOiBSbk0yLFxuICAgIG1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICByblRleHR1cmVzOiBUZXh0dXJlW10sXG4gICAgcm5TYW1wbGVyczogU2FtcGxlcltdLFxuICAgIGlzT3V0bGluZTogYm9vbGVhblxuICApIHtcbiAgICBjb25zdCBvcHRpb25zID0gZ2x0Zk1vZGVsLmFzc2V0LmV4dHJhcyEucm5Mb2FkZXJPcHRpb25zO1xuICAgIC8vIEFueSBtYXRlcmlhbCB3aXRoIEtIUl9tYXRlcmlhbHNfdHJhbnNtaXNzaW9uIGVuYWJsZXMgdGhlIHRyYW5zbWlzc2lvbiByZW5kZXJpbmcgb2YgdGhlIG1vZGVsLlxuICAgIGlmICghb3B0aW9ucyEudHJhbnNtaXNzaW9uKSB7XG4gICAgICBvcHRpb25zIS50cmFuc21pc3Npb24gPSBJcy5leGlzdChtYXRlcmlhbEpzb24uZXh0ZW5zaW9ucz8uS0hSX21hdGVyaWFsc190cmFuc21pc3Npb24pO1xuICAgIH1cbiAgICBpZiAobWF0ZXJpYWxKc29uLnBick1ldGFsbGljUm91Z2huZXNzID09IG51bGwpIHtcbiAgICAgIGxldCBwYXJhbTogSW5kZXggPSBTaGFkaW5nTW9kZWwuUGhvbmcuaW5kZXg7XG4gICAgICBpZiAobWF0ZXJpYWxKc29uPy5leHRyYXM/LnRlY2huaXF1ZSkge1xuICAgICAgICBzd2l0Y2ggKG1hdGVyaWFsSnNvbi5leHRyYXMudGVjaG5pcXVlKSB7XG4gICAgICAgICAgY2FzZSBTaGFkaW5nTW9kZWwuQ29uc3RhbnQuc3RyOlxuICAgICAgICAgICAgcGFyYW0gPSBTaGFkaW5nTW9kZWwuQ29uc3RhbnQuaW5kZXg7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlIFNoYWRpbmdNb2RlbC5MYW1iZXJ0LnN0cjpcbiAgICAgICAgICAgIHBhcmFtID0gU2hhZGluZ01vZGVsLkxhbWJlcnQuaW5kZXg7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlIFNoYWRpbmdNb2RlbC5CbGlublBob25nLnN0cjpcbiAgICAgICAgICAgIHBhcmFtID0gU2hhZGluZ01vZGVsLkJsaW5uUGhvbmcuaW5kZXg7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlIFNoYWRpbmdNb2RlbC5QaG9uZy5zdHI6XG4gICAgICAgICAgICBwYXJhbSA9IFNoYWRpbmdNb2RlbC5QaG9uZy5pbmRleDtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICB9XG4gICAgICAgIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCAnc2hhZGluZ01vZGVsJywgU2NhbGFyLmZyb21Db3B5TnVtYmVyKHBhcmFtKSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRmFjdG9ycywgdGV4dHVyZXMsIHRleHR1cmUgY29vcmRpbmF0ZSBzZXRzLCBLSFJfdGV4dHVyZV90cmFuc2Zvcm0gYW5kIHRoZSBLSFJfbWF0ZXJpYWxzXyogcHJvcGVydGllcyxcbiAgICAvLyBkcml2ZW4gYnkgdGhlIGdsVEYgYmluZGluZ3Mgb2YgdGhlIG1hdGVyaWFsIHR5cGUncyBzY2hlbWEuXG4gICAgaW1wb3J0R2x0Zk1hdGVyaWFsUGFyYW1zKG1hdGVyaWFsLCBtYXRlcmlhbEpzb24sIHJuVGV4dHVyZXMsIHJuU2FtcGxlcnMsIGdsdGZNb2RlbC50ZXh0dXJlcyk7XG5cbiAgICBsZXQgYWxwaGFNb2RlID0gbWF0ZXJpYWxKc29uLmFscGhhTW9kZTtcbiAgICBpZiAob3B0aW9ucz8uYWxwaGFNb2RlKSB7XG4gICAgICBhbHBoYU1vZGUgPSBvcHRpb25zLmFscGhhTW9kZTtcbiAgICB9XG4gICAgaWYgKGFscGhhTW9kZSAhPSBudWxsKSB7XG4gICAgICBtYXRlcmlhbC5hbHBoYU1vZGUgPSBBbHBoYU1vZGUuZnJvbUdsVEZTdHJpbmcoYWxwaGFNb2RlKSE7XG5cbiAgICAgIC8vIHNldCBhbHBoYSB0aHJlc2hvbGQgZXhjZXB0IGZvciBWUk1cbiAgICAgIGlmIChtYXRlcmlhbC5hbHBoYU1vZGUgPT09IEFscGhhTW9kZS5NYXNrICYmICFnbHRmTW9kZWwuYXNzZXQuZXh0cmFzPy5ybkxvYWRlck9wdGlvbnM/Ll9faXNJbXBvcnRWUk0weCkge1xuICAgICAgICBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgJ2FscGhhQ3V0b2ZmJywgU2NhbGFyLmZyb21Db3B5TnVtYmVyKG1hdGVyaWFsSnNvbi5hbHBoYUN1dG9mZiA/PyAwLjUpKTtcbiAgICAgIH1cbiAgICB9XG4gICAgbWF0ZXJpYWwuaXNUcmFuc2x1Y2VudCA9IElzLmV4aXN0KG1hdGVyaWFsSnNvbi5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX3RyYW5zbWlzc2lvbik7XG5cbiAgICBjb25zdCBkb3VibGVTaWRlZCA9IG1hdGVyaWFsSnNvbi5kb3VibGVTaWRlZDtcbiAgICBpZiAoZG91YmxlU2lkZWQgIT0gbnVsbCAmJiAhaXNPdXRsaW5lKSB7XG4gICAgICAvLyBBIHNpbmdsZS1zaWRlZCBtYXRlcmlhbCBrZWVwcyB0aGUgZmFjZSBpdHMgZmFjdG9yeSBjaG9zZSAoYSBWUk0gMC54IE1Ub29uIG1hdGVyaWFsIGNhbiBjdWxsIHRoZSBmcm9udCBmYWNlcykuXG4gICAgICBpZiAoZG91YmxlU2lkZWQpIHtcbiAgICAgICAgbWF0ZXJpYWwucmVuZGVyU3RhdGUuY3VsbE1vZGUgPSAnbm9uZSc7XG4gICAgICB9IGVsc2UgaWYgKG1hdGVyaWFsLnJlbmRlclN0YXRlLmN1bGxNb2RlID09PSAnbm9uZScpIHtcbiAgICAgICAgbWF0ZXJpYWwucmVuZGVyU3RhdGUuY3VsbE1vZGUgPSAnYmFjayc7XG4gICAgICB9XG4gICAgfVxuXG4gICAgLy8gRm9yIEV4dGVuc2lvblxuICAgIGlmICh0aGlzLl9jaGVja1JuR2x0ZkxvYWRlck9wdGlvbnNFeGlzdChnbHRmTW9kZWwpKSB7XG4gICAgICBjb25zdCBsb2FkZXJFeHRlbnNpb24gPSBnbHRmTW9kZWwuYXNzZXQuZXh0cmFzPy5ybkxvYWRlck9wdGlvbnM/LmxvYWRlckV4dGVuc2lvbjtcbiAgICAgIGlmIChsb2FkZXJFeHRlbnNpb24/LnNldHVwTWF0ZXJpYWwgIT0gbnVsbCkge1xuICAgICAgICBsb2FkZXJFeHRlbnNpb24uc2V0dXBNYXRlcmlhbChnbHRmTW9kZWwsIG1hdGVyaWFsSnNvbiwgbWF0ZXJpYWwpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHN0YXRpYyBfY3JlYXRlU2FtcGxlcihlbmdpbmU6IEVuZ2luZSwgc2FtcGxlcjogUm5NMlRleHR1cmVTYW1wbGVyKSB7XG4gICAgY29uc3Qgcm5TYW1wbGVyID0gbmV3IFNhbXBsZXIoZW5naW5lLCB7XG4gICAgICBtYWdGaWx0ZXI6IElzLmV4aXN0KHNhbXBsZXIubWFnRmlsdGVyKSA/IFRleHR1cmVQYXJhbWV0ZXIuZnJvbShzYW1wbGVyLm1hZ0ZpbHRlcikgOiBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhcixcbiAgICAgIG1pbkZpbHRlcjogSXMuZXhpc3Qoc2FtcGxlci5taW5GaWx0ZXIpID8gVGV4dHVyZVBhcmFtZXRlci5mcm9tKHNhbXBsZXIubWluRmlsdGVyKSA6IFRleHR1cmVQYXJhbWV0ZXIuTGluZWFyLFxuICAgICAgd3JhcFM6IElzLmV4aXN0KHNhbXBsZXIud3JhcFMpID8gVGV4dHVyZVBhcmFtZXRlci5mcm9tKHNhbXBsZXIud3JhcFMpIDogVGV4dHVyZVBhcmFtZXRlci5SZXBlYXQsXG4gICAgICB3cmFwVDogSXMuZXhpc3Qoc2FtcGxlci53cmFwVCkgPyBUZXh0dXJlUGFyYW1ldGVyLmZyb20oc2FtcGxlci53cmFwVCkgOiBUZXh0dXJlUGFyYW1ldGVyLlJlcGVhdCxcbiAgICB9KTtcbiAgICByblNhbXBsZXIuY3JlYXRlKCk7XG5cbiAgICByZXR1cm4gcm5TYW1wbGVyO1xuICB9XG5cbiAgc3RhdGljIGFzeW5jIF9jcmVhdGVUZXh0dXJlKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGltYWdlOiBSbk0ySW1hZ2UsXG4gICAgZ2x0Zk1vZGVsOiBSbk0yLFxuICAgIHtcbiAgICAgIGF1dG9EZXRlY3RUcmFuc3BhcmVuY3kgPSBmYWxzZSxcbiAgICAgIGNvbG9yU3BhY2UgPSB1bmRlZmluZWQsXG4gICAgfTogeyBhdXRvRGV0ZWN0VHJhbnNwYXJlbmN5PzogYm9vbGVhbjsgY29sb3JTcGFjZT86IFRleHR1cmVDb2xvclNwYWNlIH0gPSB7fVxuICApIHtcbiAgICBjb25zdCBfb3B0aW9ucyA9IGdsdGZNb2RlbC5hc3NldC5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucztcblxuICAgIGNvbnN0IHJuVGV4dHVyZSA9IG5ldyBUZXh0dXJlKGVuZ2luZSk7XG4gICAgcm5UZXh0dXJlLmF1dG9EZXRlY3RUcmFuc3BhcmVuY3kgPSBhdXRvRGV0ZWN0VHJhbnNwYXJlbmN5O1xuICAgIC8vIFNldCBiZWZvcmUgdGhlIHVwbG9hZDogaXQgY2hvb3NlcyBhbiBzUkdCIGZvcm1hdC4gQSBLVFgyIHRleHR1cmUgaXNcbiAgICAvLyBzdG9yZWQgaW4gYW4gc1JHQiBmb3JtYXQgb25seSB3aGVuIGl0cyBkYXRhIGZvcm1hdCBkZXNjcmlwdG9yIGFsc28gc2F5cyBzUkdCLCBhbmQgdGFrZXMgdGhlIGRlc2NyaXB0b3IncyBjb2xvclxuICAgIC8vIHNwYWNlIGFmdGVyIHRoZSB1cGxvYWQuXG4gICAgcm5UZXh0dXJlLmNvbG9yU3BhY2UgPSBjb2xvclNwYWNlO1xuXG4gICAgaWYgKGltYWdlLmltYWdlKSB7XG4gICAgICBjb25zdCBpbWFnZUVsZW0gPSBpbWFnZS5pbWFnZSBhcyBIVE1MSW1hZ2VFbGVtZW50O1xuICAgICAgYXdhaXQgcm5UZXh0dXJlLmdlbmVyYXRlVGV4dHVyZUZyb21JbWFnZShpbWFnZUVsZW0pO1xuICAgIH0gZWxzZSBpZiAoaW1hZ2UuYmFzaXMpIHtcbiAgICAgIGF3YWl0IHJuVGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tQmFzaXMoaW1hZ2UuYmFzaXMsIHt9KTtcbiAgICB9IGVsc2UgaWYgKGltYWdlLmt0eDIpIHtcbiAgICAgIGF3YWl0IHJuVGV4dHVyZS5nZW5lcmF0ZVRleHR1cmVGcm9tS1RYMihpbWFnZS5rdHgyKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdObyBpbWFnZSBmb3VuZCcpO1xuICAgIH1cblxuICAgIGlmIChpbWFnZS51cmkpIHtcbiAgICAgIHJuVGV4dHVyZS5uYW1lID0gaW1hZ2UudXJpO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBleHQgPSBpbWFnZS5taW1lVHlwZT8uc3BsaXQoJy8nKVsxXTtcbiAgICAgIHJuVGV4dHVyZS5uYW1lID0gaW1hZ2UubmFtZSA/PyBgVW50aXRsZWQuJHtleHR9YDtcbiAgICB9XG4gICAgcm5UZXh0dXJlLnRyeVRvU2V0VW5pcXVlTmFtZShyblRleHR1cmUubmFtZSwgdHJ1ZSk7XG5cbiAgICByZXR1cm4gcm5UZXh0dXJlO1xuICB9XG5cbiAgLyoqXG4gICAqIFBhcnNlcyB0aGUgdGV4dHVyZSBhc3NpZ25tZW50cyBvZiB0aGUgUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscyBleHRlbnNpb24uXG4gICAqXG4gICAqIFRoZSBleHRlbnNpb24gbWFwcyBhIHNoYWRlciBzZW1hbnRpYyB0byBhIGdsVEYgdGV4dHVyZSBpbmRleC4gQXBwbGljYXRpb25zIHJlYnVpbGQgdGhlXG4gICAqIHNoYXJlZCByYXltYXJjaGluZyBtYXRlcmlhbCBmcm9tIHRoZSBub2RlIGdyYXBocyBhZnRlciBpbXBvcnQgYW5kIHRoZW4gYXBwbHkgdGhlIHRleHR1cmVzXG4gICAqIHdpdGggc2V0UGFyYW1CeU5hbWUobWF0ZXJpYWwsIHNlbWFudGljLCB7IHRleHR1cmUsIHNhbXBsZXIgfSkuXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgaW1wb3J0ZWQgZ2xURiBtb2RlbFxuICAgKiBAcmV0dXJucyBPbmUgZW50cnkgcGVyIHZhbGlkIGFzc2lnbm1lbnQsIGluIGV4dGVuc2lvbiBvcmRlclxuICAgKi9cbiAgc3RhdGljIGdldFJheW1hcmNoaW5nTWF0ZXJpYWxUZXh0dXJlQXNzaWdubWVudHMoZ2x0Zk1vZGVsOiBSbk0yKToge1xuICAgIHNlbWFudGljOiBzdHJpbmc7XG4gICAgdGV4dHVyZUluZGV4OiBudW1iZXI7XG4gICAgc2FtcGxlckluZGV4PzogbnVtYmVyO1xuICB9W10ge1xuICAgIGNvbnN0IGV4dGVuc2lvbiA9IChcbiAgICAgIGdsdGZNb2RlbC5leHRlbnNpb25zIGFzXG4gICAgICAgIHwge1xuICAgICAgICAgICAgUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscz86IHtcbiAgICAgICAgICAgICAgdGV4dHVyZXM/OiB7IFtzZW1hbnRpYzogc3RyaW5nXTogeyBpbmRleD86IG51bWJlciB9IH07XG4gICAgICAgICAgICB9O1xuICAgICAgICAgIH1cbiAgICAgICAgfCB1bmRlZmluZWRcbiAgICApPy5SSE9ET05JVEVfcmF5bWFyY2hpbmdfbWF0ZXJpYWxzO1xuICAgIHJldHVybiB0aGlzLl9fZ2V0VmFsaWRSYXltYXJjaGluZ1RleHR1cmVBc3NpZ25tZW50cyhnbHRmTW9kZWwsIGV4dGVuc2lvbj8udGV4dHVyZXMpO1xuICB9XG5cbiAgLyoqXG4gICAqIFBhcnNlcyB0aGUgcGVyLWNvbXBvbmVudCB0ZXh0dXJlIGFzc2lnbm1lbnRzIHN0b3JlZCBpbiB0aGUgYFJIT0RPTklURV9yYXltYXJjaGluZ2Agbm9kZVxuICAgKiBleHRlbnNpb25zLlxuICAgKlxuICAgKiBFYWNoIGFzc2lnbm1lbnQga2VlcHMgdGhlIGdsVEYgbm9kZSBpbmRleCwgd2hpY2ggdGhlIGltcG9ydGVyIGFsc28gc3RvcmVzIG9uIHRoZSBlbnRpdHlcbiAgICogKGBUYWdHbHRmMk5vZGVJbmRleGApLCBzbyBhbiBhcHBsaWNhdGlvbiBjYW4gYXBwbHkgdGhlIHRleHR1cmVzIHRvIHRoZSBtYXRlcmlhbCBpdCByZWJ1aWxkc1xuICAgKiBmb3IgdGhhdCBjb21wb25lbnQuXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmTW9kZWwgLSBUaGUgaW1wb3J0ZWQgZ2xURiBtb2RlbFxuICAgKiBAcmV0dXJucyBPbmUgZW50cnkgcGVyIHZhbGlkIGFzc2lnbm1lbnQsIGluIG5vZGUgYW5kIGV4dGVuc2lvbiBvcmRlclxuICAgKi9cbiAgc3RhdGljIGdldFJheW1hcmNoaW5nQ29tcG9uZW50VGV4dHVyZUFzc2lnbm1lbnRzKGdsdGZNb2RlbDogUm5NMik6IHtcbiAgICBub2RlSW5kZXg6IG51bWJlcjtcbiAgICBzZW1hbnRpYzogc3RyaW5nO1xuICAgIHRleHR1cmVJbmRleDogbnVtYmVyO1xuICAgIHNhbXBsZXJJbmRleD86IG51bWJlcjtcbiAgfVtdIHtcbiAgICBjb25zdCByZXN1bHQ6IHsgbm9kZUluZGV4OiBudW1iZXI7IHNlbWFudGljOiBzdHJpbmc7IHRleHR1cmVJbmRleDogbnVtYmVyOyBzYW1wbGVySW5kZXg/OiBudW1iZXIgfVtdID0gW107XG4gICAgY29uc3Qgbm9kZXMgPSBnbHRmTW9kZWwubm9kZXMgPz8gW107XG4gICAgZm9yIChsZXQgbm9kZUluZGV4ID0gMDsgbm9kZUluZGV4IDwgbm9kZXMubGVuZ3RoOyBub2RlSW5kZXgrKykge1xuICAgICAgY29uc3QgZXh0ZW5zaW9uID0gKFxuICAgICAgICBub2Rlc1tub2RlSW5kZXhdLmV4dGVuc2lvbnMgYXNcbiAgICAgICAgICB8IHtcbiAgICAgICAgICAgICAgUkhPRE9OSVRFX3JheW1hcmNoaW5nPzoge1xuICAgICAgICAgICAgICAgIHRleHR1cmVzPzogeyBbc2VtYW50aWM6IHN0cmluZ106IHsgaW5kZXg/OiBudW1iZXIgfSB9O1xuICAgICAgICAgICAgICB9O1xuICAgICAgICAgICAgfVxuICAgICAgICAgIHwgdW5kZWZpbmVkXG4gICAgICApPy5SSE9ET05JVEVfcmF5bWFyY2hpbmc7XG4gICAgICBmb3IgKGNvbnN0IGFzc2lnbm1lbnQgb2YgdGhpcy5fX2dldFZhbGlkUmF5bWFyY2hpbmdUZXh0dXJlQXNzaWdubWVudHMoZ2x0Zk1vZGVsLCBleHRlbnNpb24/LnRleHR1cmVzKSkge1xuICAgICAgICByZXN1bHQucHVzaCh7IG5vZGVJbmRleCwgLi4uYXNzaWdubWVudCB9KTtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIHJlc3VsdDtcbiAgfVxuXG4gIC8qKlxuICAgKiBGaWx0ZXJzIGEgc2VtYW50aWMgdG8gdGV4dHVyZS1pbmRleCBtYXAgZG93biB0byBhc3NpZ25tZW50cyB3aG9zZSB0ZXh0dXJlIGFuZCBpbWFnZSBleGlzdC5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBpbXBvcnRlZCBnbFRGIG1vZGVsXG4gICAqIEBwYXJhbSB0ZXh0dXJlcyAtIFRoZSBleHRlbnNpb24ncyB0ZXh0dXJlIG1hcFxuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRWYWxpZFJheW1hcmNoaW5nVGV4dHVyZUFzc2lnbm1lbnRzKFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICB0ZXh0dXJlczogeyBbc2VtYW50aWM6IHN0cmluZ106IHsgaW5kZXg/OiBudW1iZXIgfSB9IHwgdW5kZWZpbmVkXG4gICk6IHsgc2VtYW50aWM6IHN0cmluZzsgdGV4dHVyZUluZGV4OiBudW1iZXI7IHNhbXBsZXJJbmRleD86IG51bWJlciB9W10ge1xuICAgIGlmICh0ZXh0dXJlcyA9PSBudWxsIHx8IHR5cGVvZiB0ZXh0dXJlcyAhPT0gJ29iamVjdCcpIHtcbiAgICAgIHJldHVybiBbXTtcbiAgICB9XG4gICAgY29uc3QgYXNzaWdubWVudHM6IHsgc2VtYW50aWM6IHN0cmluZzsgdGV4dHVyZUluZGV4OiBudW1iZXI7IHNhbXBsZXJJbmRleD86IG51bWJlciB9W10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IHNlbWFudGljIG9mIE9iamVjdC5rZXlzKHRleHR1cmVzKSkge1xuICAgICAgY29uc3QgdGV4dHVyZUluZGV4ID0gdGV4dHVyZXNbc2VtYW50aWNdPy5pbmRleDtcbiAgICAgIGlmICh0ZXh0dXJlSW5kZXggPT0gbnVsbCkge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGdsdGZUZXh0dXJlID0gZ2x0Zk1vZGVsLnRleHR1cmVzPy5bdGV4dHVyZUluZGV4XTtcbiAgICAgIGNvbnN0IGltYWdlID0gZ2x0ZlRleHR1cmU/LnNvdXJjZSAhPSBudWxsID8gZ2x0Zk1vZGVsLmltYWdlcz8uW2dsdGZUZXh0dXJlLnNvdXJjZV0gOiB1bmRlZmluZWQ7XG4gICAgICBpZiAoZ2x0ZlRleHR1cmUgPT0gbnVsbCB8fCBpbWFnZSA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgYXNzaWdubWVudHMucHVzaCh7XG4gICAgICAgIHNlbWFudGljLFxuICAgICAgICB0ZXh0dXJlSW5kZXgsXG4gICAgICAgIHNhbXBsZXJJbmRleDogZ2x0ZlRleHR1cmUuc2FtcGxlcixcbiAgICAgIH0pO1xuICAgIH1cbiAgICByZXR1cm4gYXNzaWdubWVudHM7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBSaG9kb25pdGUgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGZvciB0aGUgc2hhcmVkIHJheW1hcmNoaW5nIG1hdGVyaWFsJ3MgdGV4dHVyZVxuICAgKiBhc3NpZ25tZW50cyBzYXZlZCBpbiB0aGUgUkhPRE9OSVRFX3JheW1hcmNoaW5nX21hdGVyaWFscyBleHRlbnNpb24uXG4gICAqXG4gICAqIEFwcGx5IHRoZSByZXR1cm5lZCB0ZXh0dXJlcyB0byB0aGUgcmVidWlsdCBtYXRlcmlhbCB3aXRoXG4gICAqIHNldFBhcmFtQnlOYW1lKG1hdGVyaWFsLCBzZW1hbnRpYywgeyB0ZXh0dXJlLCBzYW1wbGVyIH0pLlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGltcG9ydGVkIGdsVEYgbW9kZWxcbiAgICogQHJldHVybnMgVGhlIGNyZWF0ZWQgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGtleWVkIGJ5IHNoYWRlciBzZW1hbnRpY1xuICAgKi9cbiAgc3RhdGljIGFzeW5jIGNyZWF0ZVJheW1hcmNoaW5nTWF0ZXJpYWxUZXh0dXJlcyhcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBnbHRmTW9kZWw6IFJuTTJcbiAgKTogUHJvbWlzZTxNYXA8c3RyaW5nLCB7IHRleHR1cmU6IFRleHR1cmU7IHNhbXBsZXI/OiBTYW1wbGVyIH0+PiB7XG4gICAgY29uc3QgcmVzdWx0ID0gbmV3IE1hcDxzdHJpbmcsIHsgdGV4dHVyZTogVGV4dHVyZTsgc2FtcGxlcj86IFNhbXBsZXIgfT4oKTtcbiAgICBjb25zdCBhc3NpZ25tZW50cyA9IHRoaXMuZ2V0UmF5bWFyY2hpbmdNYXRlcmlhbFRleHR1cmVBc3NpZ25tZW50cyhnbHRmTW9kZWwpO1xuICAgIGZvciAoY29uc3QgeyBzZW1hbnRpYywgdGV4dHVyZUluZGV4LCBzYW1wbGVySW5kZXggfSBvZiBhc3NpZ25tZW50cykge1xuICAgICAgY29uc3QgY3JlYXRlZCA9IGF3YWl0IHRoaXMuX19jcmVhdGVSYXltYXJjaGluZ1RleHR1cmUoZW5naW5lLCBnbHRmTW9kZWwsIHRleHR1cmVJbmRleCwgc2FtcGxlckluZGV4KTtcbiAgICAgIGlmIChjcmVhdGVkICE9IG51bGwpIHtcbiAgICAgICAgcmVzdWx0LnNldChzZW1hbnRpYywgY3JlYXRlZCk7XG4gICAgICB9XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBSaG9kb25pdGUgdGV4dHVyZXMgYW5kIHNhbXBsZXJzIGZvciB0aGUgcGVyLWNvbXBvbmVudCBhc3NpZ25tZW50cyBzYXZlZCBpbiBlYWNoXG4gICAqIGBSSE9ET05JVEVfcmF5bWFyY2hpbmdgIG5vZGUgZXh0ZW5zaW9uLlxuICAgKlxuICAgKiBUaGUgcmV0dXJuZWQgbWFwIGlzIGtleWVkIGJ5IGdsVEYgbm9kZSBpbmRleCAodGhlIGVudGl0eSdzIGBUYWdHbHRmMk5vZGVJbmRleGApLCB0aGVuIGJ5XG4gICAqIHNoYWRlciBzZW1hbnRpYy4gQXBwbHkgdGhlbSB0byB0aGUgbWF0ZXJpYWwgcmVidWlsdCBmb3IgdGhhdCBjb21wb25lbnQgd2l0aFxuICAgKiBzZXRQYXJhbUJ5TmFtZShtYXRlcmlhbCwgc2VtYW50aWMsIHsgdGV4dHVyZSwgc2FtcGxlciB9KS5cbiAgICpcbiAgICogQHBhcmFtIGVuZ2luZSAtIFRoZSBlbmdpbmUgaW5zdGFuY2VcbiAgICogQHBhcmFtIGdsdGZNb2RlbCAtIFRoZSBpbXBvcnRlZCBnbFRGIG1vZGVsXG4gICAqIEByZXR1cm5zIFRoZSBjcmVhdGVkIHRleHR1cmVzIGFuZCBzYW1wbGVycyBrZXllZCBieSBub2RlIGluZGV4IGFuZCBzaGFkZXIgc2VtYW50aWNcbiAgICovXG4gIHN0YXRpYyBhc3luYyBjcmVhdGVSYXltYXJjaGluZ0NvbXBvbmVudFRleHR1cmVzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGdsdGZNb2RlbDogUm5NMlxuICApOiBQcm9taXNlPE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIHsgdGV4dHVyZTogVGV4dHVyZTsgc2FtcGxlcj86IFNhbXBsZXIgfT4+PiB7XG4gICAgY29uc3QgcmVzdWx0ID0gbmV3IE1hcDxudW1iZXIsIE1hcDxzdHJpbmcsIHsgdGV4dHVyZTogVGV4dHVyZTsgc2FtcGxlcj86IFNhbXBsZXIgfT4+KCk7XG4gICAgY29uc3QgYXNzaWdubWVudHMgPSB0aGlzLmdldFJheW1hcmNoaW5nQ29tcG9uZW50VGV4dHVyZUFzc2lnbm1lbnRzKGdsdGZNb2RlbCk7XG4gICAgZm9yIChjb25zdCB7IG5vZGVJbmRleCwgc2VtYW50aWMsIHRleHR1cmVJbmRleCwgc2FtcGxlckluZGV4IH0gb2YgYXNzaWdubWVudHMpIHtcbiAgICAgIGNvbnN0IGNyZWF0ZWQgPSBhd2FpdCB0aGlzLl9fY3JlYXRlUmF5bWFyY2hpbmdUZXh0dXJlKGVuZ2luZSwgZ2x0Zk1vZGVsLCB0ZXh0dXJlSW5kZXgsIHNhbXBsZXJJbmRleCk7XG4gICAgICBpZiAoY3JlYXRlZCA9PSBudWxsKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgbGV0IG5vZGVUZXh0dXJlcyA9IHJlc3VsdC5nZXQobm9kZUluZGV4KTtcbiAgICAgIGlmIChub2RlVGV4dHVyZXMgPT0gbnVsbCkge1xuICAgICAgICBub2RlVGV4dHVyZXMgPSBuZXcgTWFwKCk7XG4gICAgICAgIHJlc3VsdC5zZXQobm9kZUluZGV4LCBub2RlVGV4dHVyZXMpO1xuICAgICAgfVxuICAgICAgbm9kZVRleHR1cmVzLnNldChzZW1hbnRpYywgY3JlYXRlZCk7XG4gICAgfVxuICAgIHJldHVybiByZXN1bHQ7XG4gIH1cblxuICAvKipcbiAgICogQ3JlYXRlcyBvbmUgUmhvZG9uaXRlIHRleHR1cmUgKGFuZCBzYW1wbGVyKSBmcm9tIGEgZ2xURiB0ZXh0dXJlIGluZGV4LlxuICAgKlxuICAgKiBAcGFyYW0gZW5naW5lIC0gVGhlIGVuZ2luZSBpbnN0YW5jZVxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGltcG9ydGVkIGdsVEYgbW9kZWxcbiAgICogQHBhcmFtIHRleHR1cmVJbmRleCAtIFRoZSBnbFRGIHRleHR1cmUgaW5kZXhcbiAgICogQHBhcmFtIHNhbXBsZXJJbmRleCAtIFRoZSBnbFRGIHNhbXBsZXIgaW5kZXggb2YgdGhlIHRleHR1cmVcbiAgICogQHJldHVybnMgVGhlIGNyZWF0ZWQgdGV4dHVyZSBhbmQgc2FtcGxlciwgb3IgbnVsbCB3aGVuIGNyZWF0aW9uIGZhaWxzXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBhc3luYyBfX2NyZWF0ZVJheW1hcmNoaW5nVGV4dHVyZShcbiAgICBlbmdpbmU6IEVuZ2luZSxcbiAgICBnbHRmTW9kZWw6IFJuTTIsXG4gICAgdGV4dHVyZUluZGV4OiBudW1iZXIsXG4gICAgc2FtcGxlckluZGV4PzogbnVtYmVyXG4gICk6IFByb21pc2U8eyB0ZXh0dXJlOiBUZXh0dXJlOyBzYW1wbGVyPzogU2FtcGxlciB9IHwgbnVsbD4ge1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBnbHRmVGV4dHVyZSA9IGdsdGZNb2RlbC50ZXh0dXJlcyFbdGV4dHVyZUluZGV4XTtcbiAgICAgIGNvbnN0IGltYWdlID0gZ2x0Zk1vZGVsLmltYWdlcyFbZ2x0ZlRleHR1cmUuc291cmNlIV07XG4gICAgICBjb25zdCB0ZXh0dXJlID0gYXdhaXQgdGhpcy5fY3JlYXRlVGV4dHVyZShlbmdpbmUsIGltYWdlLCBnbHRmTW9kZWwpO1xuICAgICAgbGV0IHNhbXBsZXI6IFNhbXBsZXIgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoc2FtcGxlckluZGV4ICE9IG51bGwgJiYgZ2x0Zk1vZGVsLnNhbXBsZXJzPy5bc2FtcGxlckluZGV4XSAhPSBudWxsKSB7XG4gICAgICAgIHNhbXBsZXIgPSB0aGlzLl9jcmVhdGVTYW1wbGVyKGVuZ2luZSwgZ2x0Zk1vZGVsLnNhbXBsZXJzW3NhbXBsZXJJbmRleF0pO1xuICAgICAgfVxuICAgICAgcmV0dXJuIHsgdGV4dHVyZSwgc2FtcGxlciB9O1xuICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC53YXJuKFxuICAgICAgICBgRmFpbGVkIHRvIGNyZWF0ZSB0aGUgcmF5bWFyY2hpbmcgbWF0ZXJpYWwgdGV4dHVyZSBmb3IgdGV4dHVyZSAke3RleHR1cmVJbmRleH06ICR7U3RyaW5nKGVycm9yKX1gXG4gICAgICApO1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19uZWVkUmVzaXplVG9Qb3dlck9mVHdvT25XZWJHbDEodGV4dHVyZU9wdGlvbjogYW55KSB7XG4gICAgaWYgKFxuICAgICAgdGV4dHVyZU9wdGlvbi53cmFwUyAhPT0gVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSB8fFxuICAgICAgdGV4dHVyZU9wdGlvbi53cmFwVCAhPT0gVGV4dHVyZVBhcmFtZXRlci5DbGFtcFRvRWRnZSB8fFxuICAgICAgKHRleHR1cmVPcHRpb24ubWluRmlsdGVyICE9PSBUZXh0dXJlUGFyYW1ldGVyLkxpbmVhciAmJiB0ZXh0dXJlT3B0aW9uLm1pbkZpbHRlciAhPT0gVGV4dHVyZVBhcmFtZXRlci5OZWFyZXN0KVxuICAgICkge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuXG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19zaXplSXNQb3dlck9mVHdvKGltYWdlOiBIVE1MSW1hZ2VFbGVtZW50KSB7XG4gICAgY29uc3Qgd2lkdGggPSBpbWFnZS53aWR0aDtcbiAgICBjb25zdCBoZWlnaHQgPSBpbWFnZS5oZWlnaHQ7XG5cbiAgICBpZiAoKHdpZHRoICYgKHdpZHRoIC0gMSkpID09PSAwICYmIChoZWlnaHQgJiAoaGVpZ2h0IC0gMSkpID09PSAwKSB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19uZWVkUGFyYW1ldGVySW5pdGlhbGl6YXRpb24obWF0ZXJpYWxKc29uOiBSbk0yTWF0ZXJpYWwsIF9tYXRlcmlhbFR5cGVOYW1lOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgICBpZiAobWF0ZXJpYWxKc29uID09IG51bGwpIHJldHVybiBmYWxzZTtcblxuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX2NoZWNrUm5HbHRmTG9hZGVyT3B0aW9uc0V4aXN0KGdsdGZNb2RlbDogUm5NMikge1xuICAgIGlmIChnbHRmTW9kZWwuYXNzZXQuZXh0cmFzPy5ybkxvYWRlck9wdGlvbnMpIHtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX3Jld3JhcFdpdGhUeXBlZEFycmF5KHR5cGVkQXJyYXlDbGFzczogYW55LCB1aW50OEFycmF5OiBVaW50OEFycmF5LCBieXRlT2Zmc2V0OiBCeXRlLCBsZW5ndGg6IFNpemUpIHtcbiAgICByZXR1cm4gbmV3IHR5cGVkQXJyYXlDbGFzcyh1aW50OEFycmF5LmJ1ZmZlciBhcyBBcnJheUJ1ZmZlciwgYnl0ZU9mZnNldCArIHVpbnQ4QXJyYXkuYnl0ZU9mZnNldCwgbGVuZ3RoKTtcbiAgfVxuXG4gIHN0YXRpYyBfY2hlY2tCeXRlc1BlckNvbXBvbmVudChhY2Nlc3NvcjogUm5NMkFjY2Vzc29yIHwgUm5NMlNwYXJzZUluZGljZXMpIHtcbiAgICBsZXQgYnl0ZXNQZXJDb21wb25lbnQgPSAwO1xuICAgIHN3aXRjaCAoYWNjZXNzb3IuY29tcG9uZW50VHlwZSkge1xuICAgICAgY2FzZSA1MTIwOiAvLyBnbC5CWVRFXG4gICAgICAgIGJ5dGVzUGVyQ29tcG9uZW50ID0gMTtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDUxMjE6IC8vIGdsLlVOU0lHTkVEX0JZVEVcbiAgICAgICAgYnl0ZXNQZXJDb21wb25lbnQgPSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyMjogLy8gZ2wuU0hPUlRcbiAgICAgICAgYnl0ZXNQZXJDb21wb25lbnQgPSAyO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyMzogLy8gZ2wuVU5TSUdORURfU0hPUlRcbiAgICAgICAgYnl0ZXNQZXJDb21wb25lbnQgPSAyO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyNDogLy8gZ2wuSU5UXG4gICAgICAgIGJ5dGVzUGVyQ29tcG9uZW50ID0gNDtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDUxMjU6IC8vIGdsLlVOU0lHTkVEX0lOVFxuICAgICAgICBieXRlc1BlckNvbXBvbmVudCA9IDQ7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSA1MTI2OiAvLyBnbC5GTE9BVFxuICAgICAgICBieXRlc1BlckNvbXBvbmVudCA9IDQ7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgYnJlYWs7XG4gICAgfVxuICAgIHJldHVybiBieXRlc1BlckNvbXBvbmVudDtcbiAgfVxuXG4gIHN0YXRpYyBfY2hlY2tDb21wb25lbnROdW1iZXIoYWNjZXNzb3I6IFJuTTJBY2Nlc3Nvcikge1xuICAgIGxldCBjb21wb25lbnROID0gMDtcbiAgICBzd2l0Y2ggKGFjY2Vzc29yLnR5cGUpIHtcbiAgICAgIGNhc2UgJ1NDQUxBUic6XG4gICAgICAgIGNvbXBvbmVudE4gPSAxO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ1ZFQzInOlxuICAgICAgICBjb21wb25lbnROID0gMjtcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICdWRUMzJzpcbiAgICAgICAgY29tcG9uZW50TiA9IDM7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSAnVkVDNCc6XG4gICAgICAgIGNvbXBvbmVudE4gPSA0O1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ01BVDQnOlxuICAgICAgICBjb21wb25lbnROID0gMTY7XG4gICAgICAgIGJyZWFrO1xuICAgIH1cblxuICAgIHJldHVybiBjb21wb25lbnROO1xuICB9XG5cbiAgc3RhdGljIF9jaGVja0RhdGFWaWV3TWV0aG9kKGFjY2Vzc29yOiBSbk0yQWNjZXNzb3IgfCBSbk0yU3BhcnNlSW5kaWNlcykge1xuICAgIGxldCBkYXRhVmlld01ldGhvZCA9ICcnO1xuICAgIHN3aXRjaCAoYWNjZXNzb3IuY29tcG9uZW50VHlwZSkge1xuICAgICAgY2FzZSA1MTIwOiAvLyBnbC5CWVRFXG4gICAgICAgIGRhdGFWaWV3TWV0aG9kID0gJ2dldEludDgnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyMTogLy8gZ2wuVU5TSUdORURfQllURVxuICAgICAgICBkYXRhVmlld01ldGhvZCA9ICdnZXRVaW50OCc7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSA1MTIyOiAvLyBnbC5TSE9SVFxuICAgICAgICBkYXRhVmlld01ldGhvZCA9ICdnZXRJbnQxNic7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSA1MTIzOiAvLyBnbC5VTlNJR05FRF9TSE9SVFxuICAgICAgICBkYXRhVmlld01ldGhvZCA9ICdnZXRVaW50MTYnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyNDogLy8gZ2wuSU5UXG4gICAgICAgIGRhdGFWaWV3TWV0aG9kID0gJ2dldEludDMyJztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlIDUxMjU6IC8vIGdsLlVOU0lHTkVEX0lOVFxuICAgICAgICBkYXRhVmlld01ldGhvZCA9ICdnZXRVaW50MzInO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgNTEyNjogLy8gZ2wuRkxPQVRcbiAgICAgICAgZGF0YVZpZXdNZXRob2QgPSAnZ2V0RmxvYXQzMic7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgYnJlYWs7XG4gICAgfVxuICAgIHJldHVybiBkYXRhVmlld01ldGhvZDtcbiAgfVxuXG4gIHN0YXRpYyBfaXNTeXN0ZW1MaXR0bGVFbmRpYW4oKSB7XG4gICAgcmV0dXJuICEhbmV3IFVpbnQ4QXJyYXkobmV3IFVpbnQxNkFycmF5KFsweDAwZmZdKS5idWZmZXIpWzBdO1xuICB9XG5cbiAgc3RhdGljIF9yZWFkQmluYXJ5RnJvbUFjY2Vzc29yQW5kU2V0SXRUb0FjY2Vzc29yRXh0cmFzKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGFjY2Vzc29yOiBSbk0yQWNjZXNzb3IsXG4gICAgcm5CdWZmZXJzPzogQnVmZmVyW11cbiAgKTogRmxvYXQzMkFycmF5IHtcbiAgICBjb25zdCBidWZmZXJWaWV3ID0gYWNjZXNzb3IuYnVmZmVyVmlld09iamVjdCE7XG4gICAgbGV0IGJ5dGVPZmZzZXRGcm9tQnVmZmVyOiBudW1iZXIgPSAoYnVmZmVyVmlldy5ieXRlT2Zmc2V0ID8/IDApICsgKGFjY2Vzc29yLmJ5dGVPZmZzZXQgPz8gMCk7XG4gICAgY29uc3QgYnVmZmVyID0gYnVmZmVyVmlldy5idWZmZXJPYmplY3QhO1xuICAgIGxldCB1aW50OEFycmF5OiBVaW50OEFycmF5ID0gYnVmZmVyLmJ1ZmZlciE7XG5cbiAgICBjb25zdCBjb21wb25lbnROID0gdGhpcy5fY2hlY2tDb21wb25lbnROdW1iZXIoYWNjZXNzb3IpO1xuICAgIGNvbnN0IGNvbXBvbmVudEJ5dGVzID0gdGhpcy5fY2hlY2tCeXRlc1BlckNvbXBvbmVudChhY2Nlc3Nvcik7XG4gICAgY29uc3QgZGF0YVZpZXdNZXRob2QgPSB0aGlzLl9jaGVja0RhdGFWaWV3TWV0aG9kKGFjY2Vzc29yKTtcbiAgICBpZiAoSXMubm90LmV4aXN0KGFjY2Vzc29yLmV4dHJhcykpIHtcbiAgICAgIGFjY2Vzc29yLmV4dHJhcyA9IHtcbiAgICAgICAgdHlwZWREYXRhQXJyYXk6IG5ldyBGbG9hdDMyQXJyYXkoKSxcbiAgICAgICAgY29tcG9uZW50TjogMCxcbiAgICAgICAgY29tcG9uZW50Qnl0ZXM6IDQsXG4gICAgICAgIGRhdGFWaWV3TWV0aG9kOiAnJyxcbiAgICAgIH07XG4gICAgfVxuXG4gICAgLy8gZm9yIHdlaWdodHMgYW5pbWF0aW9uIGFjY2Vzc29yLCBzZXQgY29tcG9uZW50TiBhcyB3ZWlnaHRzQXJyYXlMZW5ndGhcbiAgICBhY2Nlc3Nvci5leHRyYXMuY29tcG9uZW50TiA9IElzLmV4aXN0KGFjY2Vzc29yLmV4dHJhcz8ud2VpZ2h0c0FycmF5TGVuZ3RoKVxuICAgICAgPyBhY2Nlc3Nvci5leHRyYXMhLndlaWdodHNBcnJheUxlbmd0aFxuICAgICAgOiBjb21wb25lbnROO1xuICAgIGFjY2Vzc29yLmV4dHJhcy5jb21wb25lbnRCeXRlcyA9IGNvbXBvbmVudEJ5dGVzO1xuICAgIGFjY2Vzc29yLmV4dHJhcy5kYXRhVmlld01ldGhvZCA9IGRhdGFWaWV3TWV0aG9kO1xuXG4gICAgY29uc3QgYnl0ZUxlbmd0aCA9IGNvbXBvbmVudEJ5dGVzICogY29tcG9uZW50TiAqIGFjY2Vzc29yLmNvdW50O1xuXG4gICAgaWYgKElzLmV4aXN0KHJuQnVmZmVycykpIHtcbiAgICAgIGNvbnN0IHJuQnVmZmVyID0gcm5CdWZmZXJzW2FjY2Vzc29yLmJ1ZmZlclZpZXdPYmplY3QhLmJ1ZmZlciFdO1xuICAgICAgY29uc3Qgcm5CdWZmZXJWaWV3ID0gdGhpcy5fX2dldFJuQnVmZmVyVmlldyhidWZmZXJWaWV3LCBybkJ1ZmZlcik7XG4gICAgICBjb25zdCBybkFjY2Vzc29yID0gdGhpcy5fX2dldFJuQWNjZXNzb3IoZW5naW5lLCBhY2Nlc3Nvciwgcm5CdWZmZXJWaWV3KTtcbiAgICAgIHVpbnQ4QXJyYXkgPSBybkFjY2Vzc29yLmdldFVpbnQ4QXJyYXkoKTtcbiAgICAgIGJ5dGVPZmZzZXRGcm9tQnVmZmVyID0gMDtcbiAgICB9XG5cbiAgICBsZXQgZmxvYXQzMkFycmF5ID0gbmV3IEZsb2F0MzJBcnJheSgpIGFzIEZsb2F0MzJBcnJheTtcbiAgICBjb25zdCBudW1iZXJBcnJheTogbnVtYmVyW10gPSBbXTtcblxuICAgIGlmIChNb2RlbENvbnZlcnRlci5faXNTeXN0ZW1MaXR0bGVFbmRpYW4oKSkge1xuICAgICAgLy8gSWYgdGhpcyBwbGF0Zm9ybSBpcyBMaXR0bGUgRW5kaWFuIFN5c3RlbSxcbiAgICAgIC8vICAgdGhlIHVpbnQ4YXJyYXkgY2FuXG4gICAgICBsZXQgdHlwZWREYXRhQXJyYXk6IFR5cGVkQXJyYXkgPSBuZXcgRmxvYXQzMkFycmF5KCk7XG4gICAgICBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRGbG9hdDMyJykge1xuICAgICAgICB0eXBlZERhdGFBcnJheSA9IHRoaXMuX19yZXdyYXBXaXRoVHlwZWRBcnJheShcbiAgICAgICAgICBGbG9hdDMyQXJyYXksXG4gICAgICAgICAgdWludDhBcnJheSxcbiAgICAgICAgICBieXRlT2Zmc2V0RnJvbUJ1ZmZlcixcbiAgICAgICAgICBieXRlTGVuZ3RoIC8gY29tcG9uZW50Qnl0ZXNcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRJbnQ4Jykge1xuICAgICAgICB0eXBlZERhdGFBcnJheSA9IG5ldyBJbnQ4QXJyYXkoXG4gICAgICAgICAgdWludDhBcnJheSBhcyB1bmtub3duIGFzIEFycmF5QnVmZmVyLFxuICAgICAgICAgIGJ5dGVPZmZzZXRGcm9tQnVmZmVyLFxuICAgICAgICAgIGJ5dGVMZW5ndGggLyBjb21wb25lbnRCeXRlc1xuICAgICAgICApO1xuICAgICAgfSBlbHNlIGlmIChkYXRhVmlld01ldGhvZCA9PT0gJ2dldFVpbnQ4Jykge1xuICAgICAgICB0eXBlZERhdGFBcnJheSA9IG5ldyBVaW50OEFycmF5KFxuICAgICAgICAgIHVpbnQ4QXJyYXkgYXMgdW5rbm93biBhcyBBcnJheUJ1ZmZlcixcbiAgICAgICAgICBieXRlT2Zmc2V0RnJvbUJ1ZmZlcixcbiAgICAgICAgICBieXRlTGVuZ3RoIC8gY29tcG9uZW50Qnl0ZXNcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRJbnQxNicpIHtcbiAgICAgICAgdHlwZWREYXRhQXJyYXkgPSB0aGlzLl9fcmV3cmFwV2l0aFR5cGVkQXJyYXkoXG4gICAgICAgICAgSW50MTZBcnJheSxcbiAgICAgICAgICB1aW50OEFycmF5LFxuICAgICAgICAgIGJ5dGVPZmZzZXRGcm9tQnVmZmVyLFxuICAgICAgICAgIGJ5dGVMZW5ndGggLyBjb21wb25lbnRCeXRlc1xuICAgICAgICApO1xuICAgICAgfSBlbHNlIGlmIChkYXRhVmlld01ldGhvZCA9PT0gJ2dldFVpbnQxNicpIHtcbiAgICAgICAgdHlwZWREYXRhQXJyYXkgPSB0aGlzLl9fcmV3cmFwV2l0aFR5cGVkQXJyYXkoXG4gICAgICAgICAgVWludDE2QXJyYXksXG4gICAgICAgICAgdWludDhBcnJheSxcbiAgICAgICAgICBieXRlT2Zmc2V0RnJvbUJ1ZmZlcixcbiAgICAgICAgICBieXRlTGVuZ3RoIC8gY29tcG9uZW50Qnl0ZXNcbiAgICAgICAgKTtcbiAgICAgIH0gZWxzZSBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRJbnQzMicpIHtcbiAgICAgICAgdHlwZWREYXRhQXJyYXkgPSB0aGlzLl9fcmV3cmFwV2l0aFR5cGVkQXJyYXkoXG4gICAgICAgICAgSW50MzJBcnJheSxcbiAgICAgICAgICB1aW50OEFycmF5LFxuICAgICAgICAgIGJ5dGVPZmZzZXRGcm9tQnVmZmVyLFxuICAgICAgICAgIGJ5dGVMZW5ndGggLyBjb21wb25lbnRCeXRlc1xuICAgICAgICApO1xuICAgICAgfSBlbHNlIGlmIChkYXRhVmlld01ldGhvZCA9PT0gJ2dldFVpbnQzMicpIHtcbiAgICAgICAgdHlwZWREYXRhQXJyYXkgPSB0aGlzLl9fcmV3cmFwV2l0aFR5cGVkQXJyYXkoXG4gICAgICAgICAgVWludDMyQXJyYXksXG4gICAgICAgICAgdWludDhBcnJheSxcbiAgICAgICAgICBieXRlT2Zmc2V0RnJvbUJ1ZmZlcixcbiAgICAgICAgICBieXRlTGVuZ3RoIC8gY29tcG9uZW50Qnl0ZXNcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICAgIGZsb2F0MzJBcnJheSA9IHRoaXMuX19ub3JtYWxpemVUeXBlZEFycmF5VG9GbG9hdDMyQXJyYXkoZGF0YVZpZXdNZXRob2QsIHR5cGVkRGF0YUFycmF5KTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gZm9yIEJpZ0VuZGlhbiBwcm9jZXNzXG4gICAgICBjb25zdCBkYXRhVmlldzogYW55ID0gbmV3IERhdGFWaWV3KHVpbnQ4QXJyYXkuYnVmZmVyLCBieXRlT2Zmc2V0RnJvbUJ1ZmZlciArIHVpbnQ4QXJyYXkuYnl0ZU9mZnNldCwgYnl0ZUxlbmd0aCk7XG4gICAgICBjb25zdCBieXRlRGVsdGEgPSBjb21wb25lbnRCeXRlcyAqIGNvbXBvbmVudE47XG4gICAgICBjb25zdCBsaXR0bGVFbmRpYW4gPSB0cnVlO1xuICAgICAgZm9yIChsZXQgcG9zID0gMDsgcG9zIDwgYnl0ZUxlbmd0aDsgcG9zICs9IGJ5dGVEZWx0YSkge1xuICAgICAgICBzd2l0Y2ggKGFjY2Vzc29yLnR5cGUpIHtcbiAgICAgICAgICBjYXNlICdTQ0FMQVInOlxuICAgICAgICAgICAgbnVtYmVyQXJyYXkucHVzaChkYXRhVmlld1tkYXRhVmlld01ldGhvZF0ocG9zLCBsaXR0bGVFbmRpYW4pKTtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ1ZFQzInOlxuICAgICAgICAgICAgbnVtYmVyQXJyYXkucHVzaChkYXRhVmlld1tkYXRhVmlld01ldGhvZF0ocG9zLCBsaXR0bGVFbmRpYW4pKTtcbiAgICAgICAgICAgIG51bWJlckFycmF5LnB1c2goZGF0YVZpZXdbZGF0YVZpZXdNZXRob2RdKHBvcyArIGNvbXBvbmVudEJ5dGVzLCBsaXR0bGVFbmRpYW4pKTtcbiAgICAgICAgICAgIGJyZWFrO1xuICAgICAgICAgIGNhc2UgJ1ZFQzMnOlxuICAgICAgICAgICAgbnVtYmVyQXJyYXkucHVzaChkYXRhVmlld1tkYXRhVmlld01ldGhvZF0ocG9zLCBsaXR0bGVFbmRpYW4pKTtcbiAgICAgICAgICAgIG51bWJlckFycmF5LnB1c2goZGF0YVZpZXdbZGF0YVZpZXdNZXRob2RdKHBvcyArIGNvbXBvbmVudEJ5dGVzLCBsaXR0bGVFbmRpYW4pKTtcbiAgICAgICAgICAgIG51bWJlckFycmF5LnB1c2goZGF0YVZpZXdbZGF0YVZpZXdNZXRob2RdKHBvcyArIGNvbXBvbmVudEJ5dGVzICogMiwgbGl0dGxlRW5kaWFuKSk7XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICdWRUM0JzpcbiAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgNDsgaSsrKSB7XG4gICAgICAgICAgICAgIG51bWJlckFycmF5LnB1c2goZGF0YVZpZXdbZGF0YVZpZXdNZXRob2RdKHBvcyArIGNvbXBvbmVudEJ5dGVzICogaSwgbGl0dGxlRW5kaWFuKSk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBicmVhaztcbiAgICAgICAgICBjYXNlICdNQVQ0JzpcbiAgICAgICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMTY7IGkrKykge1xuICAgICAgICAgICAgICBudW1iZXJBcnJheS5wdXNoKGRhdGFWaWV3W2RhdGFWaWV3TWV0aG9kXShwb3MgKyBjb21wb25lbnRCeXRlcyAqIGksIGxpdHRsZUVuZGlhbikpO1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgYnJlYWs7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGZsb2F0MzJBcnJheSA9IHRoaXMuX19ub3JtYWxpemVUeXBlZEFycmF5VG9GbG9hdDMyQXJyYXkoZGF0YVZpZXdNZXRob2QsIG51bWJlckFycmF5KTtcbiAgICB9XG5cbiAgICBhY2Nlc3Nvci5leHRyYXMhLnR5cGVkRGF0YUFycmF5ID0gZmxvYXQzMkFycmF5O1xuXG4gICAgcmV0dXJuIGZsb2F0MzJBcnJheTtcbiAgfVxuXG4gIC8qKlxuICAgKiBub3JtYWxpemUgdmFsdWVzIG9mIFR5cGVkQXJyYXkgdG8gRmxvYXQzMkFycmF5XG4gICAqIFNlZTogdGhlIGxhc3QgcGFydCBvZiAzLjExLkFuaW1hdGlvbiBhdCBodHRwczovL3d3dy5raHJvbm9zLm9yZy9yZWdpc3RyeS9nbFRGL3NwZWNzLzIuMC9nbFRGLTIuMC5odG1sI2FuaW1hdGlvbnNcbiAgICogQHBhcmFtIGRhdGFWaWV3TWV0aG9kXG4gICAqIEBwYXJhbSBudW1iZXJBcnJheVxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19ub3JtYWxpemVUeXBlZEFycmF5VG9GbG9hdDMyQXJyYXkoXG4gICAgZGF0YVZpZXdNZXRob2Q6IHN0cmluZyxcbiAgICBudW1iZXJBcnJheTogbnVtYmVyW10gfCBUeXBlZEFycmF5XG4gICk6IEZsb2F0MzJBcnJheSB7XG4gICAgaWYgKGRhdGFWaWV3TWV0aG9kID09PSAnZ2V0SW50OCcpIHtcbiAgICAgIHJldHVybiBEYXRhVXRpbC5ub3JtYWxpemVkSW50OEFycmF5VG9GbG9hdDMyQXJyYXkobnVtYmVyQXJyYXkgYXMgdW5rbm93biBhcyBJbnQ4QXJyYXkpO1xuICAgIH1cbiAgICBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRVaW50OCcpIHtcbiAgICAgIHJldHVybiBEYXRhVXRpbC5ub3JtYWxpemVkVWludDhBcnJheVRvRmxvYXQzMkFycmF5KG51bWJlckFycmF5IGFzIHVua25vd24gYXMgVWludDhBcnJheSk7XG4gICAgfVxuICAgIGlmIChkYXRhVmlld01ldGhvZCA9PT0gJ2dldEludDE2Jykge1xuICAgICAgcmV0dXJuIERhdGFVdGlsLm5vcm1hbGl6ZWRJbnQxNkFycmF5VG9GbG9hdDMyQXJyYXkobnVtYmVyQXJyYXkgYXMgdW5rbm93biBhcyBJbnQxNkFycmF5KTtcbiAgICB9XG4gICAgaWYgKGRhdGFWaWV3TWV0aG9kID09PSAnZ2V0VWludDE2Jykge1xuICAgICAgcmV0dXJuIERhdGFVdGlsLm5vcm1hbGl6ZWRVaW50MTZBcnJheVRvRmxvYXQzMkFycmF5KG51bWJlckFycmF5IGFzIHVua25vd24gYXMgVWludDE2QXJyYXkpO1xuICAgIH1cbiAgICBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRJbnQzMicpIHtcbiAgICAgIC8vIHR5cGVkRGF0YUFycmF5ID0gbmV3IEludDMyQXJyYXkobnVtYmVyQXJyYXkpO1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoJ05vdCBjb25zaWRlcmVkJyk7XG4gICAgICByZXR1cm4gbmV3IEZsb2F0MzJBcnJheSgpO1xuICAgIH1cbiAgICBpZiAoZGF0YVZpZXdNZXRob2QgPT09ICdnZXRVaW50MzInKSB7XG4gICAgICAvLyB0eXBlZERhdGFBcnJheSA9IG5ldyBVaW50MzJBcnJheShudW1iZXJBcnJheSk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignTm90IGNvbnNpZGVyZWQnKTtcbiAgICAgIHJldHVybiBuZXcgRmxvYXQzMkFycmF5KCk7XG4gICAgfVxuICAgIGlmIChkYXRhVmlld01ldGhvZCA9PT0gJ2dldEZsb2F0MzInKSB7XG4gICAgICByZXR1cm4gbmV3IEZsb2F0MzJBcnJheShudW1iZXJBcnJheSk7XG4gICAgfVxuICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKCdOb3QgY29uc2lkZXJlZCcpO1xuICAgIHJldHVybiBuZXcgRmxvYXQzMkFycmF5KCk7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2FkZE9mZnNldFRvSW5kaWNlcyhtZXNoQ29tcG9uZW50OiBNZXNoQ29tcG9uZW50KSB7XG4gICAgY29uc3QgcHJpbWl0aXZlTnVtYmVyID0gbWVzaENvbXBvbmVudC5tZXNoIS5nZXRQcmltaXRpdmVOdW1iZXIoKTtcbiAgICBsZXQgb2Zmc2V0U3VtID0gMDtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IHByaW1pdGl2ZU51bWJlcjsgaSsrKSB7XG4gICAgICBjb25zdCBwcmltaXRpdmUgPSBtZXNoQ29tcG9uZW50Lm1lc2ghLmdldFByaW1pdGl2ZUF0KGkpO1xuICAgICAgY29uc3QgaW5kaWNlc0FjY2Vzc29yID0gcHJpbWl0aXZlLmluZGljZXNBY2Nlc3NvcjtcbiAgICAgIGlmIChpbmRpY2VzQWNjZXNzb3IpIHtcbiAgICAgICAgY29uc3QgZWxlbWVudE51bWJlciA9IGluZGljZXNBY2Nlc3Nvci5lbGVtZW50Q291bnQ7XG4gICAgICAgIGZvciAobGV0IGogPSAwOyBqIDwgZWxlbWVudE51bWJlcjsgaisrKSB7XG4gICAgICAgICAgY29uc3QgaW5kZXggPSBpbmRpY2VzQWNjZXNzb3IuZ2V0U2NhbGFyKGosIHt9KTtcbiAgICAgICAgICBpbmRpY2VzQWNjZXNzb3Iuc2V0U2NhbGFyKGosIGluZGV4ICsgb2Zmc2V0U3VtLCB7fSk7XG4gICAgICAgIH1cbiAgICAgICAgb2Zmc2V0U3VtICs9IGVsZW1lbnROdW1iZXI7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFRha2UgYSBSbi5BY2Nlc3NvciBmcm9tIHRoZSBSbi5CdWZmZXJcbiAgICogIGZyb20gdGhlIGluZm9ybWF0aW9uIG9mIHRoZSBHbHRmMkJ1ZmZlciwgR2x0ZjJCdWZmZXJWaWV3LCBhbmQgR2x0ZjJBY2Nlc3Nvci5cbiAgICogQHBhcmFtIGFjY2Vzc29yXG4gICAqIEBwYXJhbSBybkJ1ZmZlclxuICAgKiBAcmV0dXJuc1xuICAgKi9cbiAgcHJpdmF0ZSBzdGF0aWMgX19nZXRSbkFjY2Vzc29yKGVuZ2luZTogRW5naW5lLCBhY2Nlc3NvcjogUm5NMkFjY2Vzc29yLCBybkJ1ZmZlclZpZXc/OiBCdWZmZXJWaWV3KSB7XG4gICAgbGV0IHJuQWNjZXNzb3I6IEFjY2Vzc29yO1xuICAgIGlmIChybkJ1ZmZlclZpZXcgIT0gbnVsbCkge1xuICAgICAgcm5BY2Nlc3NvciA9IHJuQnVmZmVyVmlld1xuICAgICAgICAudGFrZUFjY2Vzc29yV2l0aEJ5dGVPZmZzZXQoe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogQ29tcG9zaXRpb25UeXBlLmZyb21TdHJpbmcoYWNjZXNzb3IudHlwZSksXG4gICAgICAgICAgY29tcG9uZW50VHlwZTogQ29tcG9uZW50VHlwZS5mcm9tKGFjY2Vzc29yLmNvbXBvbmVudFR5cGUpLFxuICAgICAgICAgIGNvdW50OiBhY2Nlc3Nvci5jb3VudCxcbiAgICAgICAgICBieXRlT2Zmc2V0SW5CdWZmZXJWaWV3OiBhY2Nlc3Nvci5ieXRlT2Zmc2V0ID8/IDAsXG4gICAgICAgICAgYnl0ZVN0cmlkZTogYWNjZXNzb3IuYnl0ZVN0cmlkZSxcbiAgICAgICAgICBtYXg6IGFjY2Vzc29yLm1heCxcbiAgICAgICAgICBtaW46IGFjY2Vzc29yLm1pbixcbiAgICAgICAgICBub3JtYWxpemVkOiBhY2Nlc3Nvci5ub3JtYWxpemVkLFxuICAgICAgICB9KVxuICAgICAgICAudW53cmFwRm9yY2UoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gaWYgYWNjZXNzb3IuYnVmZmVyVmlldyBpcyBub3QgZGVmaW5lZCwgdGhlIGFjY2Vzc29yIE1VU1QgYmUgaW5pdGlhbGl6ZWQgd2l0aCB6ZXJvcy5cbiAgICAgIC8vIFNlZTogaHR0cHM6Ly9yZWdpc3RyeS5raHJvbm9zLm9yZy9nbFRGL3NwZWNzLzIuMC9nbFRGLTIuMC5odG1sI19hY2Nlc3Nvcl9idWZmZXJ2aWV3XG4gICAgICBjb25zdCBjb21wb3NpdGlvblR5cGUgPSBDb21wb3NpdGlvblR5cGUuZnJvbVN0cmluZyhhY2Nlc3Nvci50eXBlKTtcbiAgICAgIGNvbnN0IGNvbXBvbmVudFR5cGUgPSBDb21wb25lbnRUeXBlLmZyb20oYWNjZXNzb3IuY29tcG9uZW50VHlwZSk7XG4gICAgICBjb25zdCBieXRlTGVuZ3RoVG9OZWVkID1cbiAgICAgICAgYWNjZXNzb3IuY291bnQgKiBjb21wb3NpdGlvblR5cGUuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCkgKiBjb21wb25lbnRUeXBlLmdldFNpemVJbkJ5dGVzKCk7XG4gICAgICBjb25zdCBybkJ1ZmZlciA9IGVuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKEJ1ZmZlclVzZS5DUFVHZW5lcmljLCBieXRlTGVuZ3RoVG9OZWVkLCA0KTtcbiAgICAgIGNvbnN0IHJuQnVmZmVyVmlldyA9IHJuQnVmZmVyXG4gICAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgICAgYnl0ZUxlbmd0aFRvTmVlZDogYnl0ZUxlbmd0aFRvTmVlZCxcbiAgICAgICAgICBieXRlU3RyaWRlOiBjb21wb3NpdGlvblR5cGUuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCkgKiBjb21wb25lbnRUeXBlLmdldFNpemVJbkJ5dGVzKCksXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgICBybkFjY2Vzc29yID0gcm5CdWZmZXJWaWV3XG4gICAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICAgIGNvbXBvc2l0aW9uVHlwZTogY29tcG9zaXRpb25UeXBlLFxuICAgICAgICAgIGNvbXBvbmVudFR5cGU6IGNvbXBvbmVudFR5cGUsXG4gICAgICAgICAgY291bnQ6IGFjY2Vzc29yLmNvdW50LFxuICAgICAgICAgIG1heDogYWNjZXNzb3IubWF4LFxuICAgICAgICAgIG1pbjogYWNjZXNzb3IubWluLFxuICAgICAgICAgIG5vcm1hbGl6ZWQ6IGFjY2Vzc29yLm5vcm1hbGl6ZWQsXG4gICAgICAgIH0pXG4gICAgICAgIC51bndyYXBGb3JjZSgpO1xuICAgIH1cblxuICAgIGlmIChJcy5leGlzdChhY2Nlc3Nvci5zcGFyc2UpKSB7XG4gICAgICB0aGlzLnNldFNwYXJzZUFjY2Vzc29yKGFjY2Vzc29yLCBybkFjY2Vzc29yKTtcbiAgICB9XG4gICAgcmV0dXJuIHJuQWNjZXNzb3I7XG4gIH1cblxuICAvKipcbiAgICogVGFrZSBhIFJuLkJ1ZmZlclZpZXcgYW5kIGEgUm4uQWNjZXNzb3IgZnJvbSB0aGUgUm4uQnVmZmVyXG4gICAqICBmcm9tIHRoZSBpbmZvcm1hdGlvbiBvZiB0aGUgR2x0ZjJCdWZmZXIsIEdsdGYyQnVmZmVyVmlldywgYW5kIEdsdGYyQWNjZXNzb3IuXG4gICAqIEBwYXJhbSBhY2Nlc3NvclxuICAgKiBAcGFyYW0gcm5CdWZmZXJcbiAgICogQHJldHVybnNcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fZ2V0Um5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvcihlbmdpbmU6IEVuZ2luZSwgYWNjZXNzb3I6IFJuTTJBY2Nlc3Nvciwgcm5CdWZmZXJzOiBCdWZmZXJbXSkge1xuICAgIGNvbnN0IGdsdGZCdWZmZXJWaWV3ID0gYWNjZXNzb3IuYnVmZmVyVmlld09iamVjdDtcbiAgICBsZXQgcm5CdWZmZXJWaWV3OiBCdWZmZXJWaWV3IHwgdW5kZWZpbmVkO1xuICAgIGlmIChnbHRmQnVmZmVyVmlldyAhPSBudWxsKSB7XG4gICAgICBjb25zdCBybkJ1ZmZlciA9IHJuQnVmZmVyc1tnbHRmQnVmZmVyVmlldy5idWZmZXIhXTtcbiAgICAgIHJuQnVmZmVyVmlldyA9IHRoaXMuX19nZXRSbkJ1ZmZlclZpZXcoZ2x0ZkJ1ZmZlclZpZXcsIHJuQnVmZmVyKTtcbiAgICB9XG4gICAgY29uc3Qgcm5BY2Nlc3NvciA9IHRoaXMuX19nZXRSbkFjY2Vzc29yKGVuZ2luZSwgYWNjZXNzb3IsIHJuQnVmZmVyVmlldyk7XG4gICAgcmV0dXJuIHJuQWNjZXNzb3I7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2NvcHlSbkFjY2Vzc29yQW5kQnVmZmVyVmlld0Zvck1vcnBoRGF0YShlbmdpbmU6IEVuZ2luZSwgc3JjUm5BY2Nlc3NvcjogQWNjZXNzb3IpIHtcbiAgICBjb25zdCBieXRlU2l6ZSA9IHNyY1JuQWNjZXNzb3IuZWxlbWVudENvdW50ICogMyAvKiB2ZWM0ICovICogNDsgLyogYnl0ZXMgKi9cbiAgICBjb25zdCBkc3RSbkJ1ZmZlciA9IGVuZ2luZS5tZW1vcnlNYW5hZ2VyLmNyZWF0ZUJ1ZmZlck9uRGVtYW5kKEJ1ZmZlclVzZS5HUFVWZXJ0ZXhEYXRhLCBieXRlU2l6ZSwgMTYpO1xuICAgIGNvbnN0IGRzdFJuQnVmZmVyVmlldyA9IGRzdFJuQnVmZmVyXG4gICAgICAudGFrZUJ1ZmZlclZpZXcoe1xuICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiBieXRlU2l6ZSxcbiAgICAgICAgYnl0ZVN0cmlkZTogMyAvKiB2ZWM0ICovICogNCAvKiBieXRlcyAqLyxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgIGNvbnN0IGRzdFJuQWNjZXNzb3IgPSBkc3RSbkJ1ZmZlclZpZXdcbiAgICAgIC50YWtlQWNjZXNzb3Ioe1xuICAgICAgICBjb21wb3NpdGlvblR5cGU6IENvbXBvc2l0aW9uVHlwZS5WZWMzLFxuICAgICAgICBjb21wb25lbnRUeXBlOiBDb21wb25lbnRUeXBlLkZsb2F0LFxuICAgICAgICBjb3VudDogc3JjUm5BY2Nlc3Nvci5lbGVtZW50Q291bnQsXG4gICAgICAgIG1heDogc3JjUm5BY2Nlc3Nvci5tYXgsXG4gICAgICAgIG1pbjogc3JjUm5BY2Nlc3Nvci5taW4sXG4gICAgICAgIG5vcm1hbGl6ZWQ6IHNyY1JuQWNjZXNzb3Iubm9ybWFsaXplZCxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgIGRzdFJuQWNjZXNzb3IuY29weUJ1ZmZlcihzcmNSbkFjY2Vzc29yKTtcblxuICAgIHJldHVybiBkc3RSbkFjY2Vzc29yO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX190YWtlUm5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvckZvckRyYWNvKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIGFjY2Vzc29yOiBSbk0yQWNjZXNzb3IsXG4gICAgY29tcG9zaXRpb25OdW06IENvdW50LFxuICAgIHJuQnVmZmVyOiBCdWZmZXJcbiAgKSB7XG4gICAgY29uc3Qgcm5CdWZmZXJWaWV3ID0gcm5CdWZmZXJcbiAgICAgIC50YWtlQnVmZmVyVmlldyh7XG4gICAgICAgIGJ5dGVMZW5ndGhUb05lZWQ6IGFjY2Vzc29yLmNvdW50ICogY29tcG9zaXRpb25OdW0gKiA0LFxuICAgICAgICBieXRlU3RyaWRlOiAwLFxuICAgICAgfSlcbiAgICAgIC51bndyYXBGb3JjZSgpO1xuXG4gICAgY29uc3Qgcm5BY2Nlc3NvciA9IHRoaXMuX19nZXRSbkFjY2Vzc29yKGVuZ2luZSwgYWNjZXNzb3IsIHJuQnVmZmVyVmlldyk7XG4gICAgcmV0dXJuIHJuQWNjZXNzb3I7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldFJuQnVmZmVyVmlldyhybm0yYnVmZmVyVmlldzogUm5NMkJ1ZmZlclZpZXcsIHJuQnVmZmVyOiBCdWZmZXIpIHtcbiAgICBjb25zdCBybkJ1ZmZlclZpZXcgPSBybkJ1ZmZlclxuICAgICAgLnRha2VCdWZmZXJWaWV3V2l0aEJ5dGVPZmZzZXQoe1xuICAgICAgICBieXRlTGVuZ3RoVG9OZWVkOiBybm0yYnVmZmVyVmlldy5ieXRlTGVuZ3RoLFxuICAgICAgICBieXRlU3RyaWRlOiBybm0yYnVmZmVyVmlldy5ieXRlU3RyaWRlID8/IDAsXG4gICAgICAgIGJ5dGVPZmZzZXQ6IHJubTJidWZmZXJWaWV3LmJ5dGVPZmZzZXQgPz8gMCxcbiAgICAgIH0pXG4gICAgICAudW53cmFwRm9yY2UoKTtcblxuICAgIHJldHVybiBybkJ1ZmZlclZpZXc7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2dldEdlb21ldHJ5RnJvbURyYWNvQnVmZmVyKGRyYWNvOiBhbnksIGRlY29kZXI6IGFueSwgYXJyYXlCdWZmZXI6IEFycmF5QnVmZmVyKSB7XG4gICAgY29uc3QgYnVmZmVyID0gbmV3IGRyYWNvLkRlY29kZXJCdWZmZXIoKTtcbiAgICBidWZmZXIuSW5pdChuZXcgSW50OEFycmF5KGFycmF5QnVmZmVyKSwgYXJyYXlCdWZmZXIuYnl0ZUxlbmd0aCk7XG4gICAgY29uc3QgZ2VvbWV0cnlUeXBlID0gZGVjb2Rlci5HZXRFbmNvZGVkR2VvbWV0cnlUeXBlKGJ1ZmZlcik7XG4gICAgbGV0IGRyYWNvR2VvbWV0cnk6IGFueTtcbiAgICBsZXQgZGVjb2RpbmdTdGF0dXM6IGFueTtcbiAgICBpZiAoZ2VvbWV0cnlUeXBlID09PSBkcmFjby5UUklBTkdVTEFSX01FU0gpIHtcbiAgICAgIGRyYWNvR2VvbWV0cnkgPSBuZXcgZHJhY28uTWVzaCgpO1xuICAgICAgZGVjb2RpbmdTdGF0dXMgPSBkZWNvZGVyLkRlY29kZUJ1ZmZlclRvTWVzaChidWZmZXIsIGRyYWNvR2VvbWV0cnkpO1xuICAgIH0gZWxzZSBpZiAoZ2VvbWV0cnlUeXBlID09PSBkcmFjby5QT0lOVF9DTE9VRCkge1xuICAgICAgZHJhY29HZW9tZXRyeSA9IG5ldyBkcmFjby5Qb2ludENsb3VkKCk7XG4gICAgICBkZWNvZGluZ1N0YXR1cyA9IGRlY29kZXIuRGVjb2RlQnVmZmVyVG9Qb2ludENsb3VkKGJ1ZmZlciwgZHJhY29HZW9tZXRyeSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IGVycm9yTXNnID0gJ1Vua25vd24gZ2VvbWV0cnkgdHlwZS4nO1xuICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoZXJyb3JNc2cpO1xuICAgIH1cblxuICAgIGRyYWNvR2VvbWV0cnkuZ2VvbWV0cnlUeXBlID0gZ2VvbWV0cnlUeXBlOyAvLyBzdG9yZVxuXG4gICAgaWYgKCFkZWNvZGluZ1N0YXR1cy5vaygpIHx8IGRyYWNvR2VvbWV0cnkucHRyID09PSAwKSB7XG4gICAgICBsZXQgZXJyb3JNc2cgPSAnRGVjb2RpbmcgZmFpbGVkOiAnO1xuICAgICAgZXJyb3JNc2cgKz0gZGVjb2RpbmdTdGF0dXMuZXJyb3JfbXNnKCk7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihlcnJvck1zZyk7XG4gICAgICBkcmFjby5kZXN0cm95KGRlY29kZXIpO1xuICAgICAgZHJhY28uZGVzdHJveShkcmFjb0dlb21ldHJ5KTtcbiAgICAgIHJldHVybiB2b2lkIDA7XG4gICAgfVxuICAgIGRyYWNvLmRlc3Ryb3koYnVmZmVyKTtcblxuICAgIHJldHVybiBkcmFjb0dlb21ldHJ5O1xuICB9XG5cbiAgc3RhdGljIF9fZ2V0SW5kaWNlc0Zyb21EcmFjbyhkcmFjbzogYW55LCBkZWNvZGVyOiBhbnksIGRyYWNvR2VvbWV0cnk6IGFueSwgdHJpYW5nbGVTdHJpcERyYXdNb2RlOiBib29sZWFuKSB7XG4gICAgLy8gRm9yIG1lc2gsIHdlIG5lZWQgdG8gZ2VuZXJhdGUgdGhlIGZhY2VzLlxuICAgIGNvbnN0IGdlb21ldHJ5VHlwZSA9IGRyYWNvR2VvbWV0cnkuZ2VvbWV0cnlUeXBlO1xuICAgIGlmIChnZW9tZXRyeVR5cGUgIT09IGRyYWNvLlRSSUFOR1VMQVJfTUVTSCkge1xuICAgICAgcmV0dXJuIHZvaWQgMDtcbiAgICB9XG5cbiAgICBsZXQgaW5kaWNlczogVWludDMyQXJyYXkgfCB1bmRlZmluZWQ7XG5cbiAgICBpZiAodHJpYW5nbGVTdHJpcERyYXdNb2RlKSB7XG4gICAgICBjb25zdCBzdHJpcHNBcnJheSA9IG5ldyBkcmFjby5EcmFjb0ludDMyQXJyYXkoKTtcbiAgICAgIGRlY29kZXIuR2V0VHJpYW5nbGVTdHJpcHNGcm9tTWVzaChkcmFjb0dlb21ldHJ5LCBzdHJpcHNBcnJheSk7XG4gICAgICBpbmRpY2VzID0gbmV3IFVpbnQzMkFycmF5KHN0cmlwc0FycmF5LnNpemUoKSk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHN0cmlwc0FycmF5LnNpemUoKTsgKytpKSB7XG4gICAgICAgIGluZGljZXNbaV0gPSBzdHJpcHNBcnJheS5HZXRWYWx1ZShpKTtcbiAgICAgIH1cbiAgICAgIGRyYWNvLmRlc3Ryb3koc3RyaXBzQXJyYXkpO1xuICAgIH0gZWxzZSB7XG4gICAgICAvLyBUUklBTkdMRVNcbiAgICAgIGNvbnN0IG51bUZhY2VzID0gZHJhY29HZW9tZXRyeS5udW1fZmFjZXMoKTtcbiAgICAgIGNvbnN0IG51bUluZGljZXMgPSBudW1GYWNlcyAqIDM7XG4gICAgICBpbmRpY2VzID0gbmV3IFVpbnQzMkFycmF5KG51bUluZGljZXMpO1xuICAgICAgY29uc3QgaWEgPSBuZXcgZHJhY28uRHJhY29JbnQzMkFycmF5KCk7XG4gICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG51bUZhY2VzOyArK2kpIHtcbiAgICAgICAgZGVjb2Rlci5HZXRGYWNlRnJvbU1lc2goZHJhY29HZW9tZXRyeSwgaSwgaWEpO1xuICAgICAgICBjb25zdCBpbmRleCA9IGkgKiAzO1xuICAgICAgICBpbmRpY2VzW2luZGV4XSA9IGlhLkdldFZhbHVlKDApO1xuICAgICAgICBpbmRpY2VzW2luZGV4ICsgMV0gPSBpYS5HZXRWYWx1ZSgxKTtcbiAgICAgICAgaW5kaWNlc1tpbmRleCArIDJdID0gaWEuR2V0VmFsdWUoMik7XG4gICAgICB9XG4gICAgICBkcmFjby5kZXN0cm95KGlhKTtcbiAgICB9XG4gICAgcmV0dXJuIGluZGljZXM7XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfX2RlY29kZURyYWNvKFxuICAgIGVuZ2luZTogRW5naW5lLFxuICAgIHByaW1pdGl2ZTogUm5NMlByaW1pdGl2ZSxcbiAgICBybkJ1ZmZlcnM6IEJ1ZmZlcltdLFxuICAgIGdsdGZNb2RlbDogUm5NMixcbiAgICBtYXA6IE1hcDxWZXJ0ZXhBdHRyaWJ1dGVTZW1hbnRpY3NKb2luZWRTdHJpbmcsIEFjY2Vzc29yPlxuICApIHtcbiAgICBjb25zdCBidWZmZXJWaWV3ID0gZ2x0Zk1vZGVsLmJ1ZmZlclZpZXdzW3ByaW1pdGl2ZS5leHRlbnNpb25zPy5LSFJfZHJhY29fbWVzaF9jb21wcmVzc2lvbi5idWZmZXJWaWV3XTtcbiAgICBjb25zdCBybkJ1ZmZlclZpZXcgPSB0aGlzLl9fZ2V0Um5CdWZmZXJWaWV3KGJ1ZmZlclZpZXcsIHJuQnVmZmVyc1tidWZmZXJWaWV3LmJ1ZmZlciFdKTtcbiAgICBjb25zdCBhcnJheWJ1ZmZlck9mQnVmZmVyVmlldyA9IG5ldyBVaW50OEFycmF5KHJuQnVmZmVyVmlldy5nZXRVaW50OEFycmF5KCkpLmJ1ZmZlcjtcblxuICAgIGNvbnN0IGRyYWNvID0gbmV3IERyYWNvRGVjb2Rlck1vZHVsZSgpO1xuICAgIGNvbnN0IGRlY29kZXIgPSBuZXcgZHJhY28uRGVjb2RlcigpO1xuICAgIGNvbnN0IGRyYWNvR2VvbWV0cnkgPSB0aGlzLl9fZ2V0R2VvbWV0cnlGcm9tRHJhY29CdWZmZXIoZHJhY28sIGRlY29kZXIsIGFycmF5YnVmZmVyT2ZCdWZmZXJWaWV3KTtcbiAgICBpZiAoZHJhY29HZW9tZXRyeSA9PSBudWxsKSB7XG4gICAgICBkcmFjby5kZXN0cm95KGRyYWNvR2VvbWV0cnkpO1xuICAgICAgZHJhY28uZGVzdHJveShkZWNvZGVyKTtcbiAgICAgIHJldHVybiB2b2lkIDA7XG4gICAgfVxuXG4gICAgY29uc3QgbnVtUG9pbnRzID0gZHJhY29HZW9tZXRyeS5udW1fcG9pbnRzKCk7XG4gICAgY29uc3Qgcm5CdWZmZXJGb3JEcmFjbyA9IHRoaXMuX19jcmVhdGVCdWZmZXJGb3JEZWNvbXByZXNzZWREYXRhKHByaW1pdGl2ZSwgbnVtUG9pbnRzKTtcblxuICAgIC8vIGRlY29kZSBpbmRpY2VzXG4gICAgY29uc3QgcHJpbWl0aXZlTW9kZSA9IFByaW1pdGl2ZU1vZGUuZnJvbShwcmltaXRpdmUubW9kZSEpO1xuICAgIGxldCBpc1RyaWFuZ2xlU3RyaXAgPSBmYWxzZTtcbiAgICBpZiAocHJpbWl0aXZlTW9kZSA9PT0gUHJpbWl0aXZlTW9kZS5UcmlhbmdsZVN0cmlwKSB7XG4gICAgICBpc1RyaWFuZ2xlU3RyaXAgPSB0cnVlO1xuICAgIH1cblxuICAgIGNvbnN0IGluZGljZXMgPSB0aGlzLl9fZ2V0SW5kaWNlc0Zyb21EcmFjbyhkcmFjbywgZGVjb2RlciwgZHJhY29HZW9tZXRyeSwgaXNUcmlhbmdsZVN0cmlwKSE7XG4gICAgY29uc3QgaW5kaWNlc1JuQWNjZXNzb3IgPSB0aGlzLl9fdGFrZVJuQnVmZmVyVmlld0FuZFJuQWNjZXNzb3JGb3JEcmFjbyhcbiAgICAgIGVuZ2luZSxcbiAgICAgIHByaW1pdGl2ZS5pbmRpY2VzT2JqZWN0ISxcbiAgICAgIDEsXG4gICAgICBybkJ1ZmZlckZvckRyYWNvXG4gICAgKTtcbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IGluZGljZXMubGVuZ3RoOyBpKyspIHtcbiAgICAgIGluZGljZXNSbkFjY2Vzc29yLnNldFNjYWxhcihpLCBpbmRpY2VzW2ldLCB7fSk7XG4gICAgfVxuXG4gICAgLy8gZGVjb2RlIGF0dHJpYnV0ZXNcbiAgICBmb3IgKGNvbnN0IGF0dHJpYnV0ZU5hbWUgaW4gcHJpbWl0aXZlLmF0dHJpYnV0ZXMpIHtcbiAgICAgIGNvbnN0IGRyYWNvQXR0cmlidXRlSWQgPSBwcmltaXRpdmUuZXh0ZW5zaW9ucz8uS0hSX2RyYWNvX21lc2hfY29tcHJlc3Npb24uYXR0cmlidXRlc1thdHRyaWJ1dGVOYW1lXTtcblxuICAgICAgY29uc3QgYXR0cmlidXRlR2x0ZjJBY2Nlc3NvciA9IHByaW1pdGl2ZS5hdHRyaWJ1dGVzT2JqZWN0cyFbYXR0cmlidXRlTmFtZV07XG4gICAgICBsZXQgYXR0cmlidXRlUm5BY2Nlc3NvcjogQWNjZXNzb3IgfCB1bmRlZmluZWQ7XG5cbiAgICAgIGlmIChJcy5ub3QuZXhpc3QoZHJhY29BdHRyaWJ1dGVJZCkpIHtcbiAgICAgICAgLy8gbm9uLWVuY29kZWQgZGF0YVxuXG4gICAgICAgIGF0dHJpYnV0ZVJuQWNjZXNzb3IgPSB0aGlzLl9fZ2V0Um5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvcihlbmdpbmUsIGF0dHJpYnV0ZUdsdGYyQWNjZXNzb3IhLCBybkJ1ZmZlcnMpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgLy8gZW5jb2RlZCBkYXRhXG5cbiAgICAgICAgY29uc3QgY29tcG9zaXRpb25OdW0gPSBDb21wb3NpdGlvblR5cGUuZnJvbVN0cmluZyhhdHRyaWJ1dGVHbHRmMkFjY2Vzc29yIS50eXBlKS5nZXROdW1iZXJPZkNvbXBvbmVudHMoKTtcbiAgICAgICAgYXR0cmlidXRlUm5BY2Nlc3NvciA9IHRoaXMuX190YWtlUm5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvckZvckRyYWNvKFxuICAgICAgICAgIGVuZ2luZSxcbiAgICAgICAgICBhdHRyaWJ1dGVHbHRmMkFjY2Vzc29yISxcbiAgICAgICAgICBjb21wb3NpdGlvbk51bSxcbiAgICAgICAgICBybkJ1ZmZlckZvckRyYWNvXG4gICAgICAgICk7XG5cbiAgICAgICAgY29uc3QgZHJhY29BdHRyaWJ1dGVQb2ludGVyID0gZGVjb2Rlci5HZXRBdHRyaWJ1dGVCeVVuaXF1ZUlkKGRyYWNvR2VvbWV0cnksIGRyYWNvQXR0cmlidXRlSWQpO1xuICAgICAgICBjb25zdCBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhID0gbmV3IGRyYWNvLkRyYWNvRmxvYXQzMkFycmF5KCk7XG4gICAgICAgIGRlY29kZXIuR2V0QXR0cmlidXRlRmxvYXRGb3JBbGxQb2ludHMoZHJhY29HZW9tZXRyeSwgZHJhY29BdHRyaWJ1dGVQb2ludGVyLCBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhKTtcblxuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IG51bVBvaW50czsgaSsrKSB7XG4gICAgICAgICAgaWYgKGNvbXBvc2l0aW9uTnVtID09PSAxKSB7XG4gICAgICAgICAgICBhdHRyaWJ1dGVSbkFjY2Vzc29yLnNldFNjYWxhcihpLCBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhLkdldFZhbHVlKGkgKiBjb21wb3NpdGlvbk51bSksIHt9KTtcbiAgICAgICAgICB9IGVsc2UgaWYgKGNvbXBvc2l0aW9uTnVtID09PSAyKSB7XG4gICAgICAgICAgICBhdHRyaWJ1dGVSbkFjY2Vzc29yLnNldFZlYzIoXG4gICAgICAgICAgICAgIGksXG4gICAgICAgICAgICAgIGRlY29tcHJlc3NlZEF0dHJpYnV0ZURhdGEuR2V0VmFsdWUoaSAqIGNvbXBvc2l0aW9uTnVtKSxcbiAgICAgICAgICAgICAgZGVjb21wcmVzc2VkQXR0cmlidXRlRGF0YS5HZXRWYWx1ZShpICogY29tcG9zaXRpb25OdW0gKyAxKSxcbiAgICAgICAgICAgICAge31cbiAgICAgICAgICAgICk7XG4gICAgICAgICAgfSBlbHNlIGlmIChjb21wb3NpdGlvbk51bSA9PT0gMykge1xuICAgICAgICAgICAgYXR0cmlidXRlUm5BY2Nlc3Nvci5zZXRWZWMzKFxuICAgICAgICAgICAgICBpLFxuICAgICAgICAgICAgICBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhLkdldFZhbHVlKGkgKiBjb21wb3NpdGlvbk51bSksXG4gICAgICAgICAgICAgIGRlY29tcHJlc3NlZEF0dHJpYnV0ZURhdGEuR2V0VmFsdWUoaSAqIGNvbXBvc2l0aW9uTnVtICsgMSksXG4gICAgICAgICAgICAgIGRlY29tcHJlc3NlZEF0dHJpYnV0ZURhdGEuR2V0VmFsdWUoaSAqIGNvbXBvc2l0aW9uTnVtICsgMiksXG4gICAgICAgICAgICAgIHt9XG4gICAgICAgICAgICApO1xuICAgICAgICAgIH0gZWxzZSBpZiAoY29tcG9zaXRpb25OdW0gPT09IDQpIHtcbiAgICAgICAgICAgIGF0dHJpYnV0ZVJuQWNjZXNzb3Iuc2V0VmVjNChcbiAgICAgICAgICAgICAgaSxcbiAgICAgICAgICAgICAgZGVjb21wcmVzc2VkQXR0cmlidXRlRGF0YS5HZXRWYWx1ZShpICogY29tcG9zaXRpb25OdW0pLFxuICAgICAgICAgICAgICBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhLkdldFZhbHVlKGkgKiBjb21wb3NpdGlvbk51bSArIDEpLFxuICAgICAgICAgICAgICBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhLkdldFZhbHVlKGkgKiBjb21wb3NpdGlvbk51bSArIDIpLFxuICAgICAgICAgICAgICBkZWNvbXByZXNzZWRBdHRyaWJ1dGVEYXRhLkdldFZhbHVlKGkgKiBjb21wb3NpdGlvbk51bSArIDMpLFxuICAgICAgICAgICAgICB7fVxuICAgICAgICAgICAgKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cblxuICAgICAgICBkcmFjby5kZXN0cm95KGRlY29tcHJlc3NlZEF0dHJpYnV0ZURhdGEpO1xuICAgICAgfVxuXG4gICAgICBpZiAoSXMuZXhpc3QoYXR0cmlidXRlR2x0ZjJBY2Nlc3NvciEuc3BhcnNlKSkge1xuICAgICAgICB0aGlzLnNldFNwYXJzZUFjY2Vzc29yKGF0dHJpYnV0ZUdsdGYyQWNjZXNzb3IhLCBhdHRyaWJ1dGVSbkFjY2Vzc29yISk7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IGpvaW5lZFN0cmluZyA9IFZlcnRleEF0dHJpYnV0ZS50b1ZlcnRleEF0dHJpYnV0ZVNlbWFudGljSm9pbmVkU3RyaW5nQXNHbHRmU3R5bGUoXG4gICAgICAgIFZlcnRleEF0dHJpYnV0ZS5mcm9tU3RyaW5nKGF0dHJpYnV0ZU5hbWUpXG4gICAgICApO1xuICAgICAgbWFwLnNldChqb2luZWRTdHJpbmcsIGF0dHJpYnV0ZVJuQWNjZXNzb3IhKTtcbiAgICB9XG5cbiAgICBkcmFjby5kZXN0cm95KGRyYWNvR2VvbWV0cnkpO1xuICAgIGRyYWNvLmRlc3Ryb3koZGVjb2Rlcik7XG5cbiAgICByZXR1cm4gaW5kaWNlc1JuQWNjZXNzb3I7XG4gIH1cblxuICAvKipcbiAgICogU2V0cyB0aGUgS0hSX3RleHR1cmVfdHJhbnNmb3JtIG9mIGEgdGV4dHVyZSBpbmZvIHRvIHRocmVlIG1hdGVyaWFsIHBhcmFtZXRlcnMuXG4gICAqIEBkZXByZWNhdGVkIFRoZSBnbFRGIGltcG9ydGVyIHNldHMgdGV4dHVyZSB0cmFuc2Zvcm1zIGZyb20gdGhlIGdsVEYgYmluZGluZ3Mgb2YgdGhlIG1hdGVyaWFsIHR5cGUncyBzY2hlbWFcbiAgICogKGBnbHRmYCBvcHRpb25zLCBzZWUgYGltcG9ydEdsdGZNYXRlcmlhbFBhcmFtc2ApLiBLZXB0IGZvciBjb21wYXRpYmlsaXR5OyBpdCB3aWxsIGJlIHJlbW92ZWQgd2l0aCB0aGUgdW50eXBlZFxuICAgKiBtYXRlcmlhbCBBUEkuXG4gICAqIEBwYXJhbSB0ZXh0dXJlSnNvbiAtIFRoZSB0ZXh0dXJlIGluZm9cbiAgICogQHBhcmFtIHJuTWF0ZXJpYWwgLSBUaGUgbWF0ZXJpYWxcbiAgICogQHBhcmFtIHRleHR1cmVUcmFuc2Zvcm1TY2FsZVNoYWRlclNlbWFudGljIC0gVGhlIHBhcmFtZXRlciBvZiB0aGUgc2NhbGVcbiAgICogQHBhcmFtIHRleHR1cmVUcmFuc2Zvcm1PZmZzZXRTaGFkZXJTZW1hbnRpYyAtIFRoZSBwYXJhbWV0ZXIgb2YgdGhlIG9mZnNldFxuICAgKiBAcGFyYW0gdGV4dHVyZVRyYW5zZm9ybVJvdGF0aW9uU2hhZGVyU2VtYW50aWMgLSBUaGUgcGFyYW1ldGVyIG9mIHRoZSByb3RhdGlvblxuICAgKi9cbiAgc3RhdGljIF9zZXR1cFRleHR1cmVUcmFuc2Zvcm0oXG4gICAgdGV4dHVyZUpzb246IFJuTTJUZXh0dXJlSW5mbyxcbiAgICBybk1hdGVyaWFsOiBNYXRlcmlhbCxcbiAgICB0ZXh0dXJlVHJhbnNmb3JtU2NhbGVTaGFkZXJTZW1hbnRpYzogU2hhZGVyU2VtYW50aWNzTmFtZSxcbiAgICB0ZXh0dXJlVHJhbnNmb3JtT2Zmc2V0U2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWUsXG4gICAgdGV4dHVyZVRyYW5zZm9ybVJvdGF0aW9uU2hhZGVyU2VtYW50aWM6IFNoYWRlclNlbWFudGljc05hbWVcbiAgKSB7XG4gICAgY29uc3QgdHJhbnNmb3JtSnNvbiA9IHRleHR1cmVKc29uPy5leHRlbnNpb25zPy5LSFJfdGV4dHVyZV90cmFuc2Zvcm07XG4gICAgaWYgKHRyYW5zZm9ybUpzb24gPT0gbnVsbCkge1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBjb25zdCBzY2FsZSA9IHRyYW5zZm9ybUpzb24uc2NhbGUgPz8gWzEsIDFdO1xuICAgIGNvbnN0IG9mZnNldCA9IHRyYW5zZm9ybUpzb24ub2Zmc2V0ID8/IFswLCAwXTtcbiAgICBzZXRQYXJhbUJ5TmFtZShybk1hdGVyaWFsLCB0ZXh0dXJlVHJhbnNmb3JtU2NhbGVTaGFkZXJTZW1hbnRpYywgVmVjdG9yMi5mcm9tQ29weTIoc2NhbGVbMF0sIHNjYWxlWzFdKSk7XG4gICAgc2V0UGFyYW1CeU5hbWUocm5NYXRlcmlhbCwgdGV4dHVyZVRyYW5zZm9ybU9mZnNldFNoYWRlclNlbWFudGljLCBWZWN0b3IyLmZyb21Db3B5MihvZmZzZXRbMF0sIG9mZnNldFsxXSkpO1xuICAgIHNldFBhcmFtQnlOYW1lKHJuTWF0ZXJpYWwsIHRleHR1cmVUcmFuc2Zvcm1Sb3RhdGlvblNoYWRlclNlbWFudGljLCB0cmFuc2Zvcm1Kc29uLnJvdGF0aW9uID8/IDApO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGF0aWMgX19jcmVhdGVCdWZmZXJGb3JEZWNvbXByZXNzZWREYXRhKHByaW1pdGl2ZTogUm5NMlByaW1pdGl2ZSwgbnVtUG9pbnRzOiBudW1iZXIpOiBCdWZmZXIge1xuICAgIGxldCBieXRlTGVuZ3RoT2ZCdWZmZXJGb3JEcmFjbyA9IDA7XG5cbiAgICBpZiAoSXMuZXhpc3QocHJpbWl0aXZlLmluZGljZXMpKSB7XG4gICAgICBjb25zdCBjb3VudCA9IHByaW1pdGl2ZS5pbmRpY2VzT2JqZWN0IS5jb3VudDtcbiAgICAgIGJ5dGVMZW5ndGhPZkJ1ZmZlckZvckRyYWNvICs9IGNvdW50ICogNDtcbiAgICB9XG5cbiAgICBjb25zdCBkcmNBdHRyaWJ1dGVzID0gcHJpbWl0aXZlLmV4dGVuc2lvbnM/LktIUl9kcmFjb19tZXNoX2NvbXByZXNzaW9uLmF0dHJpYnV0ZXM7XG4gICAgZm9yIChjb25zdCBhdHRyaWJ1dGVOYW1lIGluIHByaW1pdGl2ZS5hdHRyaWJ1dGVzKSB7XG4gICAgICBpZiAoZHJjQXR0cmlidXRlc1thdHRyaWJ1dGVOYW1lXSA9PSBudWxsKSB7XG4gICAgICAgIC8vIG5vbi1lbmNvZGVkIGRhdGFcblxuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cblxuICAgICAgY29uc3QgYWNjZXNzb3IgPSBwcmltaXRpdmUuYXR0cmlidXRlc09iamVjdHMhW2F0dHJpYnV0ZU5hbWVdO1xuICAgICAgY29uc3QgY29tcG9zaXRpb25OdW0gPSBDb21wb3NpdGlvblR5cGUuZnJvbVN0cmluZyhhY2Nlc3NvciEudHlwZSkuZ2V0TnVtYmVyT2ZDb21wb25lbnRzKCk7XG4gICAgICBjb25zdCBhdHRyaWJ1dGVCeXRlTGVuZ3RoID0gbnVtUG9pbnRzICogY29tcG9zaXRpb25OdW0gKiA0O1xuICAgICAgYnl0ZUxlbmd0aE9mQnVmZmVyRm9yRHJhY28gKz0gYXR0cmlidXRlQnl0ZUxlbmd0aDtcbiAgICB9XG5cbiAgICByZXR1cm4gbmV3IEJ1ZmZlcih7XG4gICAgICBieXRlTGVuZ3RoOiBieXRlTGVuZ3RoT2ZCdWZmZXJGb3JEcmFjbyxcbiAgICAgIGJ1ZmZlcjogbmV3IEFycmF5QnVmZmVyKGJ5dGVMZW5ndGhPZkJ1ZmZlckZvckRyYWNvKSxcbiAgICAgIG5hbWU6ICdEcmFjbycsXG4gICAgICBieXRlQWxpZ246IDQsXG4gICAgICBidWZmZXJVc2FnZTogQnVmZmVyVXNlLkNQVUdlbmVyaWMsXG4gICAgICBpbmRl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QUNGO0FBRUEsWUFBTSxXQUFXLFVBQVUsa0JBQW1CLGFBQWE7QUFDM0QsWUFBTSxpQkFBaUIsZ0JBQWdCLFdBQVcsU0FBVSxJQUFJLEVBQUUsc0JBQXNCO0FBQ3hGLFlBQU0sc0JBQXNCLFlBQVksaUJBQWlCO0FBQ3pELG9DQUE4QjtBQUFBLElBQ2hDO0FBRUEsV0FBTyxJQUFJLE9BQU87QUFBQSxNQUNoQixZQUFZO0FBQUEsTUFDWixRQUFRLElBQUksWUFBWSwwQkFBMEI7QUFBQSxNQUNsRCxNQUFNO0FBQUEsTUFDTixXQUFXO0FBQUEsTUFDWCxhQUFhLFVBQVU7QUFBQSxNQUN2Qix1QkFBdUI7QUFBQSxJQUN6QixDQUFDO0FBQUEsRUFDSDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2dlbmVyYXRlR3JvdXBFbnRpdHkiLCAiX19nZW5lcmF0ZU1lc2hFbnRpdHkiLCAiX19nZW5lcmF0ZUNhbWVyYUVudGl0eSIsICJfX2dlbmVyYXRlTGlnaHRFbnRpdHkiLCAiX19zZXR1cE1hdGVyaWFscyIsICJfX3NldHVwTWF0ZXJpYWwiLCAiX19wcmVsb2FkTVRvb25NYXRlcmlhbFN1cHBvcnQiLCAiX2EiLCAiX19wcmVsb2FkU2hlZW5MdXRUZXh0dXJlIiwgIl9fc2V0dXBUZXh0dXJlcyIsICJfX21hdGVyaWFsU2NoZW1hT2YiLCAiX19pc0ltcG9ydFZSTTB4IiwgIl9fY3JlYXRlU2FtcGxlcnMiLCAiX19jcmVhdGVSbkJ1ZmZlciIsICJfX3NldHVwT2JqZWN0cyIsICJfX3NldHVwTm9kZVZpc2liaWxpdHkiLCAiX19hcHBseU5vZGVWaXNpYmlsaXR5IiwgIl9fZ2V0Tm9kZVZpc2liaWxpdHkiLCAiX19zZXRQb2ludGVyQW5pbWF0aW9uIiwgIl9fc2V0Tm9ybWFsQW5pbWF0aW9uIiwgIl9fc2V0UG9pbnRlckFuaW1hdGlvbk1hdGVyaWFscyIsICJfX3NldFBvaW50ZXJBbmltYXRpb25Ob2RlcyIsICJfX3NldFBvaW50ZXJBbmltYXRpb25MaWdodHMiLCAiX19zZXRQb2ludGVyQW5pbWF0aW9uQ2FtZXJhcyIsICJfX2dldEFuaW1hdGVkTWF0ZXJpYWxQYXJhbU5hbWUiLCAiX19nZXRSbkJ1ZmZlclZpZXdBbmRSbkFjY2Vzc29yIiwgIl9fZ2V0Q29tbW9uQW5jZXN0b3JPZkpvaW50cyIsICJfX2dlbmVyYXRlTm9ybWFsc0lmTWlzc2luZyIsICJfX3NldHVwTWVzaCIsICJfX3NldHVwQ2FtZXJhIiwgIl9fY29uZmlndXJlTGlnaHRDb21wb25lbnQiLCAiX19nZXRBbWJpZW50TGlnaHRFeHRyYXMiLCAiX19jb25maWd1cmVBbWJpZW50TGlnaHRDb21wb25lbnQiLCAiX19zZXR1cExpZ2h0IiwgIl9fc2V0dXBBbWJpZW50TGlnaHQiLCAiX19pc01vcnBoaW5nIiwgIl9fZGVjb2RlRHJhY28iLCAiX19nZXRSbkJ1ZmZlclZpZXciLCAiX19nZXRSbkFjY2Vzc29yIiwgImkiLCAiX19jb3B5Um5BY2Nlc3NvckFuZEJ1ZmZlclZpZXdGb3JNb3JwaERhdGEiLCAiX19zZXRWUk0xTWF0ZXJpYWwiLCAiX19pc0xpZ2h0aW5nIiwgIl9fbWFrZU91dHB1dFNyZ2IiLCAiX19zZXRWUk0weE1hdGVyaWFsIiwgIl9fZ2VuZXJhdGVBcHByb3ByaWF0ZU1hdGVyaWFsIiwgInJuTG9hZGVyT3B0aW9ucyIsICJtYXRlcmlhbCIsICJfX3VzZVRhbmdlbnRBdHRyaWJ1dGUiLCAiX191c2VOb3JtYWxUZXh0dXJlIiwgIl9fZ2V0VmFsaWRSYXltYXJjaGluZ1RleHR1cmVBc3NpZ25tZW50cyIsICJfX2NyZWF0ZVJheW1hcmNoaW5nVGV4dHVyZSIsICJfX25lZWRSZXNpemVUb1Bvd2VyT2ZUd29PbldlYkdsMSIsICJfX3NpemVJc1Bvd2VyT2ZUd28iLCAiX19uZWVkUGFyYW1ldGVySW5pdGlhbGl6YXRpb24iLCAiX19yZXdyYXBXaXRoVHlwZWRBcnJheSIsICJfX25vcm1hbGl6ZVR5cGVkQXJyYXlUb0Zsb2F0MzJBcnJheSIsICJfX2FkZE9mZnNldFRvSW5kaWNlcyIsICJybkJ1ZmZlclZpZXciLCAiX190YWtlUm5CdWZmZXJWaWV3QW5kUm5BY2Nlc3NvckZvckRyYWNvIiwgIl9fZ2V0R2VvbWV0cnlGcm9tRHJhY29CdWZmZXIiLCAiX19nZXRJbmRpY2VzRnJvbURyYWNvIiwgIl9fY3JlYXRlQnVmZmVyRm9yRGVjb21wcmVzc2VkRGF0YSJdCn0K
