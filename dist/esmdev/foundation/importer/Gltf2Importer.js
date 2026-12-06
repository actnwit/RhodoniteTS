// src/foundation/importer/Gltf2Importer.ts
import { DataUtil } from "../misc/DataUtil.js";
import { Is } from "../misc/Is.js";
import { Logger } from "../misc/Logger.js";
import { ifDefinedThen } from "../misc/MiscUtil.js";
import { Err, Ok } from "../misc/Result.js";
import { RnPromise } from "../misc/RnPromise.js";
var Gltf2Importer = class {
  constructor() {
  }
  /**
   * Imports a glTF2 file from a URL and processes it into RnM2 format.
   * Automatically detects whether the file is in .gltf or .glb format.
   *
   * @param url - The URL of the glTF file to import
   * @param options - Optional configuration for the loading process
   * @returns A Promise that resolves to the processed glTF2 data in RnM2 format
   * @throws Will reject if the file cannot be fetched or processed
   *
   * @example
   * ```typescript
   * const gltfData = await Gltf2Importer.importFromUrl('path/to/model.gltf', {
   *   cameraComponent: CameraComponent,
   *   lightComponent: LightComponent
   * });
   * ```
   */
  static async importFromUrl(url, options) {
    var _a;
    const r_arrayBuffer = await DataUtil.fetchArrayBuffer(url);
    if (r_arrayBuffer.isErr()) {
      throw r_arrayBuffer.getRnError();
    }
    const result = await this._importGltfOrGlbFromArrayBuffers(r_arrayBuffer.get(), (_a = options == null ? void 0 : options.files) != null ? _a : {}, options, url);
    return result.unwrapForce();
  }
  /**
   * Imports glTF2 data from a collection of ArrayBuffer files.
   * Automatically identifies the main glTF or GLB file from the provided files.
   *
   * @param files - A collection of file buffers where keys are filenames and values are ArrayBuffers
   * @param options - Optional configuration for the loading process
   * @returns A Promise that resolves to the processed glTF2 data in RnM2 format
   * @throws Will reject if no glTF or GLB file is found in the provided files
   *
   * @example
   * ```typescript
   * const files = {
   *   'model.gltf': gltfBuffer,
   *   'texture.jpg': textureBuffer
   * };
   * const gltfData = await Gltf2Importer.importFromArrayBuffers(files);
   * ```
   */
  static async importFromArrayBuffers(files, options) {
    for (const fileName in files) {
      const fileExtension = DataUtil.getExtension(fileName);
      if (fileExtension === "gltf" || fileExtension === "glb" || fileExtension === "rnb") {
        const result = await this._importGltfOrGlbFromArrayBuffers(files[fileName], files, options);
        return result.unwrapForce();
      }
    }
    throw new Error("no gltf or glb file found");
  }
  /**
   * Internal method to import glTF2 data from ArrayBuffer, handling both .gltf and .glb formats.
   * Determines the file format by checking the magic number and processes accordingly.
   *
   * @param arrayBuffer - The main glTF/GLB file as ArrayBuffer
   * @param otherFiles - Additional resource files (textures, bins) as ArrayBuffers
   * @param options - Optional configuration for the loading process
   * @param uri - Optional URI of the glTF file for resolving relative paths
   * @returns A Result containing the processed RnM2 data or an error
   *
   * @internal
   */
  static async _importGltfOrGlbFromArrayBuffers(arrayBuffer, otherFiles, options, uri) {
    const dataView = new DataView(arrayBuffer, 0, 20);
    const magic = dataView.getUint32(0, true);
    if (magic !== 1179937895) {
      const gotText = DataUtil.arrayBufferToString(arrayBuffer);
      const json = JSON.parse(gotText);
      try {
        const gltfJson = await this._importGltf(json, otherFiles, options, uri);
        return new Ok(gltfJson);
      } catch {
        return new Err({
          message: "this.__importGltf error",
          error: void 0
        });
      }
    } else {
      try {
        const gltfJson = await this._importGlb(arrayBuffer, otherFiles, options);
        return new Ok(gltfJson);
      } catch {
        return new Err({
          message: "this.importGlb error",
          error: void 0
        });
      }
    }
  }
  /**
   * Merges default options with glTF asset extras and user-provided options.
   * Handles loader extension initialization based on the extension name.
   *
   * @param defaultOptions - The base default options to merge into
   * @param json - The glTF JSON data that may contain loader options in asset.extras
   * @param options - User-provided options to override defaults
   * @returns The merged and processed options object
   *
   * @internal
   */
  static _getOptions(defaultOptions, json, options) {
    var _a, _b;
    if (((_b = (_a = json.asset) == null ? void 0 : _a.extras) == null ? void 0 : _b.rnLoaderOptions) != null) {
      for (const optionName in json.asset.extras.rnLoaderOptions) {
        defaultOptions[optionName] = json.asset.extras.rnLoaderOptions[optionName];
      }
    }
    for (const optionName in options) {
      defaultOptions[optionName] = options[optionName];
    }
    if ((options == null ? void 0 : options.loaderExtensionName) && typeof options.loaderExtensionName === "string") {
      if (Rn[options.loaderExtensionName] != null) {
        defaultOptions.loaderExtension = Rn[options.loaderExtensionName].getInstance();
      } else {
        Logger.default.error(`${options.loaderExtensionName} not found!`);
        defaultOptions.loaderExtension = void 0;
      }
    }
    return defaultOptions;
  }
  /**
   * Imports and processes a binary glTF (.glb) file from ArrayBuffer.
   * Validates the GLB format, extracts JSON and binary chunks, and processes the content.
   *
   * @param arrayBuffer - The GLB file data as ArrayBuffer
   * @param files - Additional resource files for resolving dependencies
   * @param options - Configuration options for the loading process
   * @returns A Promise that resolves to the processed glTF2 data in RnM2 format
   * @throws Will throw if the GLB format is invalid or unsupported
   *
   * @internal
   */
  static async _importGlb(arrayBuffer, files, options) {
    const dataView = new DataView(arrayBuffer, 0, 20);
    const gltfVer = dataView.getUint32(4, true);
    if (gltfVer !== 2) {
      throw new Error("invalid version field in this binary glTF file.");
    }
    const lengthOfJSonChunkData = dataView.getUint32(12, true);
    const chunkType = dataView.getUint32(16, true);
    if (chunkType !== 1313821514) {
      throw new Error("invalid chunkType of chunk0 in this binary glTF file.");
    }
    const uint8ArrayJSonContent = new Uint8Array(arrayBuffer, 20, lengthOfJSonChunkData);
    const gotText = DataUtil.uint8ArrayToString(uint8ArrayJSonContent);
    const gltfJson = JSON.parse(gotText);
    const defaultOptions = DataUtil.createDefaultGltfOptions();
    options = this._getOptions(defaultOptions, gltfJson, options);
    const uint8array = new Uint8Array(arrayBuffer, 20 + lengthOfJSonChunkData + 8);
    if (gltfJson.asset.extras === void 0) {
      gltfJson.asset.extras = { fileType: "glTF", version: "2" };
    }
    this._mergeExtendedJson(gltfJson, options.extendedJson);
    gltfJson.asset.extras.rnLoaderOptions = options;
    try {
      await this._loadInner(gltfJson, files, options, uint8array);
    } catch (err) {
      Logger.default.info(`this._loadInner error in _loadAsBinaryJson: ${err}`);
    }
    return gltfJson;
  }
  /**
   * Imports and processes a JSON glTF (.gltf) file with external resources.
   * Handles resource loading from external files and applies processing options.
   *
   * @param gltfJson - The parsed glTF JSON data
   * @param fileArrayBuffers - Collection of external resource files
   * @param options - Configuration options for the loading process
   * @param uri - Optional base URI for resolving relative resource paths
   * @param callback - Optional callback for progress tracking
   * @returns A Promise that resolves to the processed glTF2 data in RnM2 format
   *
   * @internal
   */
  static async _importGltf(gltfJson, fileArrayBuffers, options, uri, callback) {
    const basePath = `${uri == null ? void 0 : uri.substring(0, uri == null ? void 0 : uri.lastIndexOf("/"))}/`;
    if (gltfJson.asset.extras === void 0) {
      gltfJson.asset.extras = { fileType: "glTF", version: "2" };
    }
    const defaultOptions = DataUtil.createDefaultGltfOptions();
    options = this._getOptions(defaultOptions, gltfJson, options);
    this._mergeExtendedJson(gltfJson, options.extendedJson);
    gltfJson.asset.extras.rnLoaderOptions = options;
    try {
      await this._loadInner(gltfJson, fileArrayBuffers, options, void 0, basePath, callback);
    } catch (err) {
      Logger.default.error(`this._loadInner error in _loadAsTextJson: ${err}`);
    }
    return gltfJson;
  }
  /**
   * Orchestrates the loading of resources and JSON content processing.
   * Creates promises for both resource loading and JSON dependency resolution.
   *
   * @param gltfJson - The glTF JSON data to process
   * @param files - Collection of resource files
   * @param options - Loading configuration options
   * @param uint8arrayOfGlb - Optional binary data from GLB file
   * @param basePath - Optional base path for resolving relative URIs
   * @param callback - Optional progress callback
   * @returns A Promise that resolves when all loading operations complete
   *
   * @internal
   */
  static _loadInner(gltfJson, files, options, uint8arrayOfGlb, basePath, callback) {
    this._normalizeOptionalArrays(gltfJson);
    const promises = [];
    promises.push(this._loadResources(uint8arrayOfGlb, gltfJson, files, options, basePath, callback));
    promises.push(
      new RnPromise((resolve) => {
        this._loadJsonContent(gltfJson);
        resolve();
      })
    );
    return RnPromise.all(promises);
  }
  /**
   * Normalizes optional glTF collection properties for the internal RnM2
   * processing pipeline. A valid glTF document may omit every collection that
   * it does not use, including buffers for collision-only scenes.
   */
  static _normalizeOptionalArrays(gltfJson) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q;
    (_a = gltfJson.accessors) != null ? _a : gltfJson.accessors = [];
    (_b = gltfJson.animations) != null ? _b : gltfJson.animations = [];
    (_c = gltfJson.buffers) != null ? _c : gltfJson.buffers = [];
    (_d = gltfJson.bufferViews) != null ? _d : gltfJson.bufferViews = [];
    (_e = gltfJson.cameras) != null ? _e : gltfJson.cameras = [];
    (_f = gltfJson.images) != null ? _f : gltfJson.images = [];
    (_g = gltfJson.materials) != null ? _g : gltfJson.materials = [];
    (_h = gltfJson.meshes) != null ? _h : gltfJson.meshes = [];
    (_i = gltfJson.nodes) != null ? _i : gltfJson.nodes = [];
    (_j = gltfJson.samplers) != null ? _j : gltfJson.samplers = [];
    (_k = gltfJson.skins) != null ? _k : gltfJson.skins = [];
    (_l = gltfJson.textures) != null ? _l : gltfJson.textures = [];
    (_m = gltfJson.extensionsUsed) != null ? _m : gltfJson.extensionsUsed = [];
    (_n = gltfJson.extensionsRequired) != null ? _n : gltfJson.extensionsRequired = [];
    (_o = gltfJson.extensions) != null ? _o : gltfJson.extensions = {};
    (_p = gltfJson.scenes) != null ? _p : gltfJson.scenes = [{ nodes: [] }];
    (_q = gltfJson.scene) != null ? _q : gltfJson.scene = 0;
  }
  /**
   * Processes the glTF JSON content by resolving all internal dependencies.
   * Sets up object references between scenes, nodes, meshes, materials, textures, etc.
   *
   * @param gltfJson - The glTF JSON data to process
   *
   * @internal
   */
  static _loadJsonContent(gltfJson) {
    this._loadDependenciesOfScenes(gltfJson);
    this._loadDependenciesOfNodes(gltfJson);
    this._loadDependenciesOfMeshes(gltfJson);
    this._loadDependenciesOfMaterials(gltfJson);
    this._loadDependenciesOfTextures(gltfJson);
    this._loadDependenciesOfJoints(gltfJson);
    this._loadDependenciesOfAnimations(gltfJson);
    this._loadDependenciesOfAccessors(gltfJson);
    this._loadDependenciesOfBufferViews(gltfJson);
    if (gltfJson.asset.extras === void 0) {
      gltfJson.asset.extras = {};
    }
  }
  /**
   * Resolves dependencies for glTF scenes by linking node references.
   * Creates nodesObjects array with direct references to node objects.
   *
   * @param gltfJson - The glTF JSON data containing scenes
   *
   * @internal
   */
  static _loadDependenciesOfScenes(gltfJson) {
    for (const scene of gltfJson.scenes) {
      if (Is.undefined(scene.nodesObjects)) {
        scene.nodesObjects = [];
      }
      for (const i of scene.nodes) {
        scene.nodesObjects[i] = gltfJson.nodes[scene.nodes[i]];
      }
    }
  }
  /**
   * Resolves dependencies for glTF nodes including hierarchy, meshes, skins, cameras, and lights.
   * Establishes parent-child relationships and links to associated objects.
   *
   * @param gltfJson - The glTF JSON data containing nodes
   *
   * @internal
   */
  static _loadDependenciesOfNodes(gltfJson) {
    var _a, _b;
    for (const node_i in gltfJson.nodes) {
      const node = gltfJson.nodes[node_i];
      node.childrenObjects = (_a = node.childrenObjects) != null ? _a : [];
      if (node.children) {
        for (const child_i of node.children) {
          node.childrenObjects[child_i] = gltfJson.nodes[child_i];
          gltfJson.nodes[child_i].parent = Number.parseInt(node_i, 10);
          gltfJson.nodes[child_i].parentObject = node;
        }
      }
      if (node.mesh !== void 0 && gltfJson.meshes !== void 0) {
        node.meshObject = gltfJson.meshes[node.mesh];
      }
      if (node.skin !== void 0 && gltfJson.skins !== void 0) {
        node.skinObject = gltfJson.skins[node.skin];
        if (Is.exist(node.skinObject)) {
          if (Is.not.exist((_b = node.meshObject) == null ? void 0 : _b.extras)) {
            node.meshObject.extras = {};
          }
          node.meshObject.extras._skin = node.skin;
        }
      }
      if (node.camera !== void 0 && gltfJson.cameras !== void 0) {
        node.cameraObject = gltfJson.cameras[node.camera];
      }
      if (node.extensions !== void 0 && node.extensions.KHR_lights_punctual !== void 0 && gltfJson.extensions !== void 0 && gltfJson.extensions.KHR_lights_punctual !== void 0) {
        node.extensions.KHR_lights_punctual.lightIndex = node.extensions.KHR_lights_punctual.light;
        node.extensions.KHR_lights_punctual.light = gltfJson.extensions.KHR_lights_punctual.lights[node.extensions.KHR_lights_punctual.lightIndex];
      }
    }
  }
  /**
   * Resolves dependencies for glTF meshes including materials, attributes, indices, and morph targets.
   * Handles material variants and creates direct object references for efficient access.
   *
   * @param gltfJson - The glTF JSON data containing meshes
   *
   * @internal
   */
  static _loadDependenciesOfMeshes(gltfJson) {
    var _a;
    if (Is.not.exist(gltfJson.meshes)) {
      return;
    }
    for (const mesh of gltfJson.meshes) {
      for (const primitive of mesh.primitives) {
        if (primitive.material !== void 0) {
          primitive.materialObject = gltfJson.materials[primitive.material];
        }
        if (((_a = primitive.extensions) == null ? void 0 : _a.KHR_materials_variants) != null) {
          primitive.materialVariants = [];
          const mappings = primitive.extensions.KHR_materials_variants.mappings;
          const variantNames = gltfJson.extensions.KHR_materials_variants.variants;
          for (const mapping of mappings) {
            const variants = mapping.variants.map((variantIdx) => {
              return variantNames[variantIdx].name;
            });
            const materialVariant = {
              materialObject: gltfJson.materials[mapping.material],
              material: mapping.material,
              variants
            };
            primitive.materialVariants.push(materialVariant);
          }
        }
        primitive.attributesObjects = {};
        for (const attributeName in primitive.attributes) {
          const accessorId = primitive.attributes[attributeName];
          const accessor = gltfJson.accessors[accessorId];
          accessor.extras = {};
          primitive.attributesObjects[attributeName] = accessor;
        }
        if (primitive.indices != null) {
          primitive.indicesObject = gltfJson.accessors[primitive.indices];
        }
        if (primitive.targets != null) {
          primitive.targetsObjects = [];
          for (const target of primitive.targets) {
            const attributes = {};
            for (const attributeName in target) {
              const targetShapeTargetAccessorId = target[attributeName];
              if (targetShapeTargetAccessorId >= 0) {
                const accessor = gltfJson.accessors[targetShapeTargetAccessorId];
                accessor.extras = {};
                attributes[attributeName] = accessor;
              }
            }
            primitive.targetsObjects.push(attributes);
          }
        }
      }
    }
  }
  /**
   * Checks if the glTF model contains Rhodonite-specific loader options in asset extras.
   *
   * @param gltfModel - The glTF model to check
   * @returns True if rnLoaderOptions exist in asset.extras, false otherwise
   *
   * @internal
   */
  static _checkRnGltfLoaderOptionsExist(gltfModel) {
    var _a;
    if ((_a = gltfModel.asset.extras) == null ? void 0 : _a.rnLoaderOptions) {
      return true;
    }
    return false;
  }
  /**
   * Resolves dependencies for glTF materials including all texture references.
   * Handles PBR textures, normal maps, occlusion, emissive, and various extensions
   * like clearcoat, transmission, sheen, specular, iridescence, anisotropy, and MToon.
   *
   * @param gltfJson - The glTF JSON data containing materials
   *
   * @internal
   */
  static _loadDependenciesOfMaterials(gltfJson) {
    if (!gltfJson.textures) gltfJson.textures = [];
    if (gltfJson.materials) {
      for (const material of gltfJson.materials) {
        this._loadBasicMaterialTextures(gltfJson, material);
        this._loadMaterialExtensions(gltfJson, material);
      }
    }
  }
  static _loadBasicMaterialTextures(gltfJson, material) {
    if (material.pbrMetallicRoughness) {
      const baseColorTexture = material.pbrMetallicRoughness.baseColorTexture;
      if (baseColorTexture !== void 0) {
        baseColorTexture.texture = gltfJson.textures[baseColorTexture.index];
      }
      const metallicRoughnessTexture = material.pbrMetallicRoughness.metallicRoughnessTexture;
      if (metallicRoughnessTexture !== void 0) {
        metallicRoughnessTexture.texture = gltfJson.textures[metallicRoughnessTexture.index];
      }
    }
    const normalTexture = material.normalTexture;
    if (normalTexture !== void 0) {
      normalTexture.texture = gltfJson.textures[normalTexture.index];
    }
    const occlusionTexture = material.occlusionTexture;
    if (occlusionTexture !== void 0) {
      occlusionTexture.texture = gltfJson.textures[occlusionTexture.index];
    }
    const emissiveTexture = material.emissiveTexture;
    if (emissiveTexture !== void 0) {
      emissiveTexture.texture = gltfJson.textures[emissiveTexture.index];
    }
    const loaderExtension = this._checkRnGltfLoaderOptionsExist(gltfJson) ? gltfJson.asset.extras.rnLoaderOptions.loaderExtension : void 0;
    if (loaderExtension == null ? void 0 : loaderExtension.setTextures) {
      loaderExtension.setTextures(gltfJson, material);
    }
  }
  static _loadMaterialExtensions(gltfJson, material) {
    if (Is.exist(material.extensions)) {
      const extensions = material.extensions;
      this._loadKHRExtensions(gltfJson, extensions);
      this._loadVRMCExtensions(gltfJson, extensions);
    }
  }
  static _loadKHRExtensions(gltfJson, extensions) {
    if (Is.exist(extensions.KHR_materials_clearcoat)) {
      const clearcoatTexture = extensions.KHR_materials_clearcoat.clearcoatTexture;
      if (clearcoatTexture !== void 0) {
        clearcoatTexture.texture = gltfJson.textures[clearcoatTexture.index];
      }
      const clearcoatRoughnessTexture = extensions.KHR_materials_clearcoat.clearcoatRoughnessTexture;
      if (clearcoatRoughnessTexture !== void 0) {
        clearcoatRoughnessTexture.texture = gltfJson.textures[clearcoatRoughnessTexture.index];
      }
      const clearcoatNormalTexture = extensions.KHR_materials_clearcoat.clearcoatNormalTexture;
      if (clearcoatNormalTexture !== void 0) {
        clearcoatNormalTexture.texture = gltfJson.textures[clearcoatNormalTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_transmission)) {
      const transmissionTexture = extensions.KHR_materials_transmission.transmissionTexture;
      if (transmissionTexture !== void 0) {
        transmissionTexture.texture = gltfJson.textures[transmissionTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_volume)) {
      const thicknessTexture = extensions.KHR_materials_volume.thicknessTexture;
      if (thicknessTexture !== void 0) {
        thicknessTexture.texture = gltfJson.textures[thicknessTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_sheen)) {
      const sheenColorTexture = extensions.KHR_materials_sheen.sheenColorTexture;
      if (sheenColorTexture !== void 0) {
        sheenColorTexture.texture = gltfJson.textures[sheenColorTexture.index];
      }
      const sheenRoughnessTexture = extensions.KHR_materials_sheen.sheenRoughnessTexture;
      if (sheenRoughnessTexture !== void 0) {
        sheenRoughnessTexture.texture = gltfJson.textures[sheenRoughnessTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_specular)) {
      const specularTexture = extensions.KHR_materials_specular.specularTexture;
      if (specularTexture !== void 0) {
        specularTexture.texture = gltfJson.textures[specularTexture.index];
      }
      const specularColorTexture = extensions.KHR_materials_specular.specularColorTexture;
      if (specularColorTexture !== void 0) {
        specularColorTexture.texture = gltfJson.textures[specularColorTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_iridescence)) {
      const iridescenceTexture = extensions.KHR_materials_iridescence.iridescenceTexture;
      if (iridescenceTexture !== void 0) {
        iridescenceTexture.texture = gltfJson.textures[iridescenceTexture.index];
      }
      const iridescenceThicknessTexture = extensions.KHR_materials_iridescence.iridescenceThicknessTexture;
      if (iridescenceThicknessTexture !== void 0) {
        iridescenceThicknessTexture.texture = gltfJson.textures[iridescenceThicknessTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_anisotropy)) {
      const anisotropyTexture = extensions.KHR_materials_anisotropy.anisotropyTexture;
      if (anisotropyTexture !== void 0) {
        anisotropyTexture.texture = gltfJson.textures[anisotropyTexture.index];
      }
    }
    if (Is.exist(extensions.KHR_materials_diffuse_transmission)) {
      const diffuseTransmissionTexture = extensions.KHR_materials_diffuse_transmission.diffuseTransmissionTexture;
      if (diffuseTransmissionTexture !== void 0) {
        diffuseTransmissionTexture.texture = gltfJson.textures[diffuseTransmissionTexture.index];
      }
      const diffuseTransmissionColorTexture = extensions.KHR_materials_diffuse_transmission.diffuseTransmissionColorTexture;
      if (diffuseTransmissionColorTexture !== void 0) {
        diffuseTransmissionColorTexture.texture = gltfJson.textures[diffuseTransmissionColorTexture.index];
      }
    }
  }
  static _loadVRMCExtensions(gltfJson, extensions) {
    if (Is.exist(extensions.VRMC_materials_mtoon)) {
      const mToon = extensions.VRMC_materials_mtoon;
      const shadeMultiplyTexture = mToon.shadeMultiplyTexture;
      if (shadeMultiplyTexture != null) {
        shadeMultiplyTexture.texture = gltfJson.textures[shadeMultiplyTexture.index];
      }
      const shadingShiftTexture = mToon.shadingShiftTexture;
      if (shadingShiftTexture != null) {
        shadingShiftTexture.texture = gltfJson.textures[shadingShiftTexture.index];
      }
      const matcapTexture = mToon.matcapTexture;
      if (matcapTexture != null) {
        matcapTexture.texture = gltfJson.textures[matcapTexture.index];
      }
      const rimMultiplyTexture = mToon.rimMultiplyTexture;
      if (rimMultiplyTexture != null) {
        rimMultiplyTexture.texture = gltfJson.textures[rimMultiplyTexture.index];
      }
      const outlineWidthMultiplyTexture = mToon.outlineWidthMultiplyTexture;
      if (outlineWidthMultiplyTexture != null) {
        outlineWidthMultiplyTexture.texture = gltfJson.textures[outlineWidthMultiplyTexture.index];
      }
      const uvAnimationMaskTexture = mToon.uvAnimationMaskTexture;
      if (uvAnimationMaskTexture != null) {
        uvAnimationMaskTexture.texture = gltfJson.textures[uvAnimationMaskTexture.index];
      }
    }
  }
  /**
   * Resolves dependencies for glTF textures including samplers and image sources.
   * Handles the KHR_texture_basisu (Basis Universal) and EXT_texture_webp extensions,
   * both of which keep the image index in the texture extension instead of in `source`.
   *
   * @param gltfJson - The glTF JSON data containing textures
   *
   * @internal
   */
  static _loadDependenciesOfTextures(gltfJson) {
    var _a, _b, _c, _d;
    if (gltfJson.textures) {
      for (const texture of gltfJson.textures) {
        ifDefinedThen((v) => {
          texture.samplerObject = gltfJson.samplers[v];
        }, texture.sampler);
        if (((_b = (_a = texture.extensions) == null ? void 0 : _a.KHR_texture_basisu) == null ? void 0 : _b.source) != null) {
          texture.extensions.KHR_texture_basisu.fallbackSourceIndex = texture.source;
          texture.source = texture.extensions.KHR_texture_basisu.source;
          texture.sourceObject = gltfJson.images[texture.source];
        } else if (((_d = (_c = texture.extensions) == null ? void 0 : _c.EXT_texture_webp) == null ? void 0 : _d.source) != null) {
          texture.source = texture.extensions.EXT_texture_webp.source;
          texture.sourceObject = gltfJson.images[texture.source];
        } else if (texture.source !== void 0) {
          texture.sourceObject = gltfJson.images[texture.source];
        }
      }
    }
  }
  /**
   * Resolves dependencies for glTF skins including skeleton, joints, and inverse bind matrices.
   * Sets up the skeletal animation structure with proper object references.
   *
   * @param gltfJson - The glTF JSON data containing skins
   *
   * @internal
   */
  static _loadDependenciesOfJoints(gltfJson) {
    if (gltfJson.skins) {
      for (const skin of gltfJson.skins) {
        skin.skeletonObject = gltfJson.nodes[skin.skeleton];
        skin.inverseBindMatricesObject = gltfJson.accessors[skin.inverseBindMatrices];
        if (Is.not.exist(skin.skeleton)) {
          skin.skeleton = skin.joints[0];
          skin.skeletonObject = gltfJson.nodes[skin.skeleton];
        }
        skin.jointsObjects = [];
        for (const jointIndex of skin.joints) {
          skin.jointsObjects.push(gltfJson.nodes[jointIndex]);
        }
      }
    }
  }
  /**
   * Resolves dependencies for glTF animations including channels, samplers, and targets.
   * Handles different interpolation modes and sets up animation data structures.
   *
   * @param gltfJson - The glTF JSON data containing animations
   *
   * @internal
   */
  static _loadDependenciesOfAnimations(gltfJson) {
    if (gltfJson.animations) {
      for (const animation of gltfJson.animations) {
        for (const channel of animation.channels) {
          if (Is.exist(channel.sampler)) {
            channel.samplerObject = animation.samplers[channel.sampler];
            channel.target.nodeObject = gltfJson.nodes[channel.target.node];
            channel.samplerObject.inputObject = gltfJson.accessors[channel.samplerObject.input];
            channel.samplerObject.outputObject = gltfJson.accessors[channel.samplerObject.output];
            if (Is.undefined(channel.samplerObject.outputObject.extras)) {
              channel.samplerObject.outputObject.extras = {};
            }
            if (channel.target.path === "weights") {
              let weightsArrayLength = channel.samplerObject.outputObject.count / channel.samplerObject.inputObject.count;
              if (channel.samplerObject.interpolation === "CUBICSPLINE") {
                weightsArrayLength = channel.samplerObject.outputObject.count / channel.samplerObject.inputObject.count / 3;
              }
              channel.samplerObject.outputObject.extras.weightsArrayLength = weightsArrayLength;
            }
            if (channel.target.path === "rotation") {
              channel.samplerObject.outputObject.extras.quaternionIfVec4 = true;
            }
          }
        }
      }
    }
  }
  /**
   * Resolves dependencies for glTF accessors including buffer views and sparse data.
   * Links accessors to their underlying buffer data for vertex attributes and indices.
   *
   * @param gltfJson - The glTF JSON data containing accessors
   *
   * @internal
   */
  static _loadDependenciesOfAccessors(gltfJson) {
    for (const accessor of gltfJson.accessors) {
      if (accessor.bufferView != null) {
        accessor.bufferViewObject = gltfJson.bufferViews[accessor.bufferView];
      }
      if (Is.exist(accessor.sparse)) {
        const sparse = accessor.sparse;
        if (Is.exist(sparse) && Is.exist(sparse.indices) && Is.exist(sparse.values)) {
          sparse.indices.bufferViewObject = gltfJson.bufferViews[sparse.indices.bufferView];
          sparse.values.bufferViewObject = gltfJson.bufferViews[sparse.values.bufferView];
        }
      }
    }
  }
  /**
   * Resolves dependencies for glTF buffer views by linking them to their buffers.
   * Establishes the connection between buffer views and the actual buffer data.
   *
   * @param gltfJson - The glTF JSON data containing buffer views
   *
   * @internal
   */
  static _loadDependenciesOfBufferViews(gltfJson) {
    for (const bufferView of gltfJson.bufferViews) {
      if (bufferView.buffer !== void 0) {
        bufferView.bufferObject = gltfJson.buffers[bufferView.buffer];
      }
    }
  }
  /**
   * Merges extended JSON data into the main glTF JSON structure.
   * Supports ArrayBuffer, string, or object formats for extended data.
   *
   * @param gltfJson - The main glTF JSON to merge into
   * @param extendedData - Additional data to merge (ArrayBuffer, string, or object)
   *
   * @internal
   */
  static _mergeExtendedJson(gltfJson, extendedData) {
    let extendedJson = null;
    if (extendedData instanceof ArrayBuffer) {
      const extendedJsonStr = DataUtil.arrayBufferToString(extendedData);
      extendedJson = JSON.parse(extendedJsonStr);
    } else if (typeof extendedData === "string") {
      extendedJson = JSON.parse(extendedData);
    } else if (typeof extendedData === "object") {
      extendedJson = extendedData;
    }
    Object.assign(gltfJson, extendedJson);
  }
  /**
   * Loads all external resources referenced by the glTF file including buffers and images.
   * Handles various URI formats including data URIs, file references, and embedded data.
   * Supports multiple image formats including Basis Universal and KTX2 compression.
   *
   * @param uint8ArrayOfGlb - Binary data from GLB file (if applicable)
   * @param gltfJson - The glTF JSON data containing resource references
   * @param files - Collection of external files to load from
   * @param options - Loading configuration options
   * @param basePath - Base path for resolving relative URIs
   * @param callback - Optional progress callback
   * @returns A Promise that resolves when all resources are loaded
   *
   * @internal
   */
  static _loadResources(uint8ArrayOfGlb, gltfJson, files, _options, basePath, callback) {
    var _a;
    const promisesToLoadResources = [];
    let rnpArrayBuffer;
    for (const rnm2Buffer of gltfJson.buffers) {
      let filename = "";
      if (rnm2Buffer.uri) {
        const splitUri = rnm2Buffer.uri.split("/");
        filename = splitUri[splitUri.length - 1];
      }
      if (typeof rnm2Buffer.uri === "undefined") {
        rnpArrayBuffer = new RnPromise((resolve) => {
          rnm2Buffer.buffer = uint8ArrayOfGlb;
          resolve(uint8ArrayOfGlb);
        });
      } else if (rnm2Buffer.uri.match(/^data:application\/(.*);base64,/)) {
        rnpArrayBuffer = new RnPromise((resolve) => {
          const arrayBuffer = DataUtil.dataUriToArrayBuffer(rnm2Buffer.uri);
          rnm2Buffer.buffer = new Uint8Array(arrayBuffer);
          resolve(arrayBuffer);
        });
      } else if (files && this.$p(files, filename)) {
        rnpArrayBuffer = new RnPromise((resolve) => {
          const fullPath = this.aq(files, filename);
          const arrayBuffer = files[fullPath];
          rnm2Buffer.buffer = new Uint8Array(arrayBuffer);
          resolve(arrayBuffer);
        });
      } else {
        rnpArrayBuffer = new RnPromise(
          DataUtil.loadResourceAsync(
            basePath + rnm2Buffer.uri,
            true,
            (resolve, response) => {
              rnm2Buffer.buffer = new Uint8Array(response);
              resolve(response);
            },
            (reject, error) => {
              reject(`HTTP Error Status:${error}`);
            }
          )
        );
      }
      rnm2Buffer.bufferPromise = rnpArrayBuffer;
      promisesToLoadResources.push(rnpArrayBuffer);
    }
    for (const rnm2Image of (_a = gltfJson.images) != null ? _a : []) {
      if (rnm2Image.uri == null) {
        if (Is.exist(uint8ArrayOfGlb)) {
          const imageUint8Array = DataUtil.createUint8ArrayFromBufferViewInfo(
            gltfJson,
            rnm2Image.bufferView,
            uint8ArrayOfGlb
          );
          const imageUri = DataUtil.createBlobImageUriFromUint8Array(imageUint8Array, rnm2Image.mimeType);
          promisesToLoadResources.push(this.bq(imageUri, rnm2Image, files));
        } else {
          const rnm2BufferView = gltfJson.bufferViews[rnm2Image.bufferView];
          const bufferInfo = rnm2BufferView.bufferObject;
          if (Is.not.exist(bufferInfo)) {
            Logger.default.error("gltf2BufferView.bufferObject not found");
            continue;
          }
          const bufferPromise = bufferInfo.bufferPromise;
          const loadImageAfterLoadingBuffer = new RnPromise((resolve) => {
            bufferPromise.then((arraybuffer) => {
              const imageUint8Array = DataUtil.createUint8ArrayFromBufferViewInfo(
                gltfJson,
                rnm2Image.bufferView,
                arraybuffer
              );
              const imageUri = DataUtil.createBlobImageUriFromUint8Array(imageUint8Array, rnm2Image.mimeType);
              this.bq(imageUri, rnm2Image, files).then(() => {
                resolve(arraybuffer);
              });
            });
          });
          const bufferPromiseIndex = promisesToLoadResources.indexOf(bufferPromise);
          promisesToLoadResources[bufferPromiseIndex] = loadImageAfterLoadingBuffer;
          bufferInfo.bufferPromise = loadImageAfterLoadingBuffer;
        }
      } else {
        const imageFileStr = rnm2Image.uri;
        const splitUri = imageFileStr.split("/");
        const filename = splitUri[splitUri.length - 1];
        let imageUri;
        if (files && this.$p(files, filename)) {
          const fullPath = this.aq(files, filename);
          const arrayBuffer = files[fullPath];
          imageUri = DataUtil.createBlobImageUriFromUint8Array(new Uint8Array(arrayBuffer), rnm2Image.mimeType);
        } else if (imageFileStr.match(/^data:/)) {
          imageUri = imageFileStr;
        } else {
          imageUri = basePath + imageFileStr;
        }
        promisesToLoadResources.push(this.bq(imageUri, rnm2Image, files));
      }
    }
    const rmnPromises = this.cq(gltfJson, files, basePath);
    for (const promise of rmnPromises) {
      promisesToLoadResources.push(promise);
    }
    return RnPromise.all(promisesToLoadResources, callback).catch((err) => {
      Logger.default.error(`Promise.all error: ${err}`);
    });
  }
  /**
   * Loads .rmn shader node JSON files for RHODONITE_materials_node extension.
   *
   * @param gltfJson - The glTF JSON data containing materials with the extension
   * @param files - Collection of external files that may contain .rmn data
   * @param basePath - Base path for resolving relative URIs
   * @returns Array of promises that resolve when .rmn files are loaded
   *
   * @private
   * @internal
   */
  static cq(gltfJson, files, basePath) {
    var _a, _b, _c;
    const promises = [];
    const EXTENSION_NAME = "RHODONITE_materials_node";
    if (!((_a = gltfJson.extensionsUsed) == null ? void 0 : _a.includes(EXTENSION_NAME))) {
      return promises;
    }
    for (const material of (_b = gltfJson.materials) != null ? _b : []) {
      const extension = (_c = material.extensions) == null ? void 0 : _c[EXTENSION_NAME];
      if (!(extension == null ? void 0 : extension.uri)) {
        continue;
      }
      const rmnUri = extension.uri;
      const splitUri = rmnUri.split("/");
      const filename = splitUri[splitUri.length - 1];
      let loadPromise;
      if (rmnUri.match(/^data:application\/json;base64,/)) {
        loadPromise = new RnPromise((resolve) => {
          const jsonStr = DataUtil.arrayBufferToString(DataUtil.dataUriToArrayBuffer(rmnUri));
          extension.shaderNodeJson = JSON.parse(jsonStr);
          resolve(extension.shaderNodeJson);
        });
      } else if (files && this.$p(files, filename)) {
        loadPromise = new RnPromise((resolve) => {
          const fullPath = this.aq(files, filename);
          const arrayBuffer = files[fullPath];
          const jsonStr = DataUtil.arrayBufferToString(arrayBuffer);
          extension.shaderNodeJson = JSON.parse(jsonStr);
          resolve(extension.shaderNodeJson);
        });
      } else {
        const fullUri = basePath ? basePath + rmnUri : rmnUri;
        loadPromise = new RnPromise((resolve, reject) => {
          fetch(fullUri).then((response) => {
            if (!response.ok) {
              throw new Error(`HTTP Error Status: ${response.status}`);
            }
            return response.json();
          }).then((json) => {
            extension.shaderNodeJson = json;
            resolve(json);
          }).catch((error) => {
            Logger.default.error(`Failed to load .rmn file: ${fullUri}, ${error}`);
            reject(error);
          });
        });
      }
      promises.push(loadPromise);
    }
    return promises;
  }
  /**
   * Checks if a specific filename exists in the provided files collection.
   * Compares only the filename part, ignoring directory paths.
   *
   * @param optionsFiles - Collection of files to search in
   * @param filename - The filename to search for
   * @returns True if the filename is found, false otherwise
   *
   * @private
   * @internal
   */
  static $p(optionsFiles, filename) {
    for (const key in optionsFiles) {
      const split = key.split("/");
      const last = split[split.length - 1];
      if (last === filename) {
        return true;
      }
    }
    return false;
  }
  /**
   * Retrieves the full path of a file by its filename from the files collection.
   * Returns the complete key (path) that corresponds to the given filename.
   *
   * @param optionsFiles - Collection of files to search in
   * @param filename - The filename to find the full path for
   * @returns The full path if found, undefined otherwise
   *
   * @private
   * @internal
   */
  static aq(optionsFiles, filename) {
    for (const key in optionsFiles) {
      const split = key.split("/");
      const last = split[split.length - 1];
      if (last === filename) {
        return key;
      }
    }
    return void 0;
  }
  /**
   * Loads an image from a URI and processes it based on the image format.
   * Supports standard images, Basis Universal (.basis), and KTX2 compressed textures.
   * Handles both direct URIs and data embedded in the files collection.
   *
   * @param imageUri - The URI of the image to load
   * @param imageJson - The glTF image object to populate with loaded data
   * @param files - Collection of files that may contain the image data
   * @returns A Promise that resolves to the populated image object
   *
   * @private
   * @internal
   */
  static bq(imageUri, imageJson, files) {
    var _a, _b;
    let loadImagePromise;
    if (imageUri.match(/basis$/)) {
      loadImagePromise = new RnPromise((resolve) => {
        fetch(imageUri, { mode: "cors" }).then((response) => {
          response.arrayBuffer().then((buffer) => {
            const uint8Array = new Uint8Array(buffer);
            imageJson.basis = uint8Array;
            resolve(imageJson);
          });
        });
      });
    } else if ((_a = imageJson.uri) == null ? void 0 : _a.match(/basis$/)) {
      loadImagePromise = new RnPromise((resolve) => {
        imageJson.basis = new Uint8Array(files[imageJson.uri]);
        resolve(imageJson);
      });
    } else if (imageUri.match(/\.ktx2$/) || imageUri.match(/^data:image\/ktx2/) || imageJson.bufferView != null && imageJson.mimeType === "image/ktx2") {
      loadImagePromise = new RnPromise((resolve) => {
        fetch(imageUri, { mode: "cors" }).then((response) => {
          response.arrayBuffer().then((buffer) => {
            const uint8Array = new Uint8Array(buffer);
            imageJson.ktx2 = uint8Array;
            resolve(imageJson);
          });
        });
      });
    } else if ((_b = imageJson.uri) == null ? void 0 : _b.match(/ktx2$/)) {
      loadImagePromise = new RnPromise((resolve) => {
        imageJson.ktx2 = new Uint8Array(files[imageJson.uri]);
        resolve(imageJson);
      });
    } else {
      loadImagePromise = new RnPromise(async (resolve) => {
        const image = await DataUtil.createImageFromUri(imageUri, imageJson.mimeType);
        image.crossOrigin = "Anonymous";
        imageJson.image = image;
        resolve(imageJson);
      });
    }
    return loadImagePromise;
  }
};
export {
  Gltf2Importer
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL2ZvdW5kYXRpb24vaW1wb3J0ZXIvR2x0ZjJJbXBvcnRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBHbHRmRmlsZUJ1ZmZlcnMsIEdsdGZMb2FkT3B0aW9uIH0gZnJvbSAnLi4vLi4vdHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBSbk0yLCBSbk0yQWNjZXNzb3IsIFJuTTJFeHRlbnNpb25SaG9kb25pdGVNYXRlcmlhbHNOb2RlLCBSbk0ySW1hZ2UgfSBmcm9tICcuLi8uLi90eXBlcy9Sbk0yJztcbmltcG9ydCB0eXBlIHsgVnJtMV9NYXRlcmlhbHNfTVRvb24gfSBmcm9tICcuLi8uLi90eXBlcy9WUk1DX21hdGVyaWFsc19tdG9vbic7XG5pbXBvcnQgeyBEYXRhVXRpbCB9IGZyb20gJy4uL21pc2MvRGF0YVV0aWwnO1xuaW1wb3J0IHsgSXMgfSBmcm9tICcuLi9taXNjL0lzJztcbmltcG9ydCB7IExvZ2dlciB9IGZyb20gJy4uL21pc2MvTG9nZ2VyJztcbmltcG9ydCB7IGlmRGVmaW5lZFRoZW4gfSBmcm9tICcuLi9taXNjL01pc2NVdGlsJztcbmltcG9ydCB7IEVyciwgT2ssIHR5cGUgUmVzdWx0IH0gZnJvbSAnLi4vbWlzYy9SZXN1bHQnO1xuaW1wb3J0IHsgUm5Qcm9taXNlLCB0eXBlIFJuUHJvbWlzZUNhbGxiYWNrIH0gZnJvbSAnLi4vbWlzYy9SblByb21pc2UnO1xuXG5kZWNsYXJlIGxldCBSbjogYW55O1xuXG4vKipcbiAqIFRoZSBnbFRGMiBJbXBvcnRlciBjbGFzcyBmb3IgbG9hZGluZyBhbmQgcHJvY2Vzc2luZyBnbFRGIDIuMCBmaWxlcy5cbiAqIFN1cHBvcnRzIGJvdGggLmdsdGYgKEpTT04pIGFuZCAuZ2xiIChiaW5hcnkpIGZvcm1hdHMgd2l0aCBjb21wcmVoZW5zaXZlXG4gKiBleHRlbnNpb24gc3VwcG9ydCBhbmQgcmVzb3VyY2UgbG9hZGluZyBjYXBhYmlsaXRpZXMuXG4gKi9cbmV4cG9ydCBjbGFzcyBHbHRmMkltcG9ydGVyIHtcbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcigpIHt9XG5cbiAgLyoqXG4gICAqIEltcG9ydHMgYSBnbFRGMiBmaWxlIGZyb20gYSBVUkwgYW5kIHByb2Nlc3NlcyBpdCBpbnRvIFJuTTIgZm9ybWF0LlxuICAgKiBBdXRvbWF0aWNhbGx5IGRldGVjdHMgd2hldGhlciB0aGUgZmlsZSBpcyBpbiAuZ2x0ZiBvciAuZ2xiIGZvcm1hdC5cbiAgICpcbiAgICogQHBhcmFtIHVybCAtIFRoZSBVUkwgb2YgdGhlIGdsVEYgZmlsZSB0byBpbXBvcnRcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBPcHRpb25hbCBjb25maWd1cmF0aW9uIGZvciB0aGUgbG9hZGluZyBwcm9jZXNzXG4gICAqIEByZXR1cm5zIEEgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHRvIHRoZSBwcm9jZXNzZWQgZ2xURjIgZGF0YSBpbiBSbk0yIGZvcm1hdFxuICAgKiBAdGhyb3dzIFdpbGwgcmVqZWN0IGlmIHRoZSBmaWxlIGNhbm5vdCBiZSBmZXRjaGVkIG9yIHByb2Nlc3NlZFxuICAgKlxuICAgKiBAZXhhbXBsZVxuICAgKiBgYGB0eXBlc2NyaXB0XG4gICAqIGNvbnN0IGdsdGZEYXRhID0gYXdhaXQgR2x0ZjJJbXBvcnRlci5pbXBvcnRGcm9tVXJsKCdwYXRoL3RvL21vZGVsLmdsdGYnLCB7XG4gICAqICAgY2FtZXJhQ29tcG9uZW50OiBDYW1lcmFDb21wb25lbnQsXG4gICAqICAgbGlnaHRDb21wb25lbnQ6IExpZ2h0Q29tcG9uZW50XG4gICAqIH0pO1xuICAgKiBgYGBcbiAgICovXG4gIHB1YmxpYyBzdGF0aWMgYXN5bmMgaW1wb3J0RnJvbVVybCh1cmw6IHN0cmluZywgb3B0aW9ucz86IEdsdGZMb2FkT3B0aW9uKTogUHJvbWlzZTxSbk0yPiB7XG4gICAgY29uc3Qgcl9hcnJheUJ1ZmZlciA9IGF3YWl0IERhdGFVdGlsLmZldGNoQXJyYXlCdWZmZXIodXJsKTtcblxuICAgIGlmIChyX2FycmF5QnVmZmVyLmlzRXJyKCkpIHtcbiAgICAgIHRocm93IHJfYXJyYXlCdWZmZXIuZ2V0Um5FcnJvcigpO1xuICAgIH1cblxuICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuX2ltcG9ydEdsdGZPckdsYkZyb21BcnJheUJ1ZmZlcnMocl9hcnJheUJ1ZmZlci5nZXQoKSwgb3B0aW9ucz8uZmlsZXMgPz8ge30sIG9wdGlvbnMsIHVybCk7XG4gICAgcmV0dXJuIHJlc3VsdC51bndyYXBGb3JjZSgpO1xuICB9XG5cbiAgLyoqXG4gICAqIEltcG9ydHMgZ2xURjIgZGF0YSBmcm9tIGEgY29sbGVjdGlvbiBvZiBBcnJheUJ1ZmZlciBmaWxlcy5cbiAgICogQXV0b21hdGljYWxseSBpZGVudGlmaWVzIHRoZSBtYWluIGdsVEYgb3IgR0xCIGZpbGUgZnJvbSB0aGUgcHJvdmlkZWQgZmlsZXMuXG4gICAqXG4gICAqIEBwYXJhbSBmaWxlcyAtIEEgY29sbGVjdGlvbiBvZiBmaWxlIGJ1ZmZlcnMgd2hlcmUga2V5cyBhcmUgZmlsZW5hbWVzIGFuZCB2YWx1ZXMgYXJlIEFycmF5QnVmZmVyc1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIE9wdGlvbmFsIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBsb2FkaW5nIHByb2Nlc3NcbiAgICogQHJldHVybnMgQSBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHByb2Nlc3NlZCBnbFRGMiBkYXRhIGluIFJuTTIgZm9ybWF0XG4gICAqIEB0aHJvd3MgV2lsbCByZWplY3QgaWYgbm8gZ2xURiBvciBHTEIgZmlsZSBpcyBmb3VuZCBpbiB0aGUgcHJvdmlkZWQgZmlsZXNcbiAgICpcbiAgICogQGV4YW1wbGVcbiAgICogYGBgdHlwZXNjcmlwdFxuICAgKiBjb25zdCBmaWxlcyA9IHtcbiAgICogICAnbW9kZWwuZ2x0Zic6IGdsdGZCdWZmZXIsXG4gICAqICAgJ3RleHR1cmUuanBnJzogdGV4dHVyZUJ1ZmZlclxuICAgKiB9O1xuICAgKiBjb25zdCBnbHRmRGF0YSA9IGF3YWl0IEdsdGYySW1wb3J0ZXIuaW1wb3J0RnJvbUFycmF5QnVmZmVycyhmaWxlcyk7XG4gICAqIGBgYFxuICAgKi9cbiAgcHVibGljIHN0YXRpYyBhc3luYyBpbXBvcnRGcm9tQXJyYXlCdWZmZXJzKGZpbGVzOiBHbHRmRmlsZUJ1ZmZlcnMsIG9wdGlvbnM/OiBHbHRmTG9hZE9wdGlvbik6IFByb21pc2U8Um5NMj4ge1xuICAgIGZvciAoY29uc3QgZmlsZU5hbWUgaW4gZmlsZXMpIHtcbiAgICAgIGNvbnN0IGZpbGVFeHRlbnNpb24gPSBEYXRhVXRpbC5nZXRFeHRlbnNpb24oZmlsZU5hbWUpO1xuXG4gICAgICBpZiAoZmlsZUV4dGVuc2lvbiA9PT0gJ2dsdGYnIHx8IGZpbGVFeHRlbnNpb24gPT09ICdnbGInIHx8IGZpbGVFeHRlbnNpb24gPT09ICdybmInKSB7XG4gICAgICAgIGNvbnN0IHJlc3VsdCA9IGF3YWl0IHRoaXMuX2ltcG9ydEdsdGZPckdsYkZyb21BcnJheUJ1ZmZlcnMoZmlsZXNbZmlsZU5hbWVdLCBmaWxlcywgb3B0aW9ucyk7XG4gICAgICAgIHJldHVybiByZXN1bHQudW53cmFwRm9yY2UoKTtcbiAgICAgIH1cbiAgICB9XG4gICAgdGhyb3cgbmV3IEVycm9yKCdubyBnbHRmIG9yIGdsYiBmaWxlIGZvdW5kJyk7XG4gIH1cblxuICAvKipcbiAgICogSW50ZXJuYWwgbWV0aG9kIHRvIGltcG9ydCBnbFRGMiBkYXRhIGZyb20gQXJyYXlCdWZmZXIsIGhhbmRsaW5nIGJvdGggLmdsdGYgYW5kIC5nbGIgZm9ybWF0cy5cbiAgICogRGV0ZXJtaW5lcyB0aGUgZmlsZSBmb3JtYXQgYnkgY2hlY2tpbmcgdGhlIG1hZ2ljIG51bWJlciBhbmQgcHJvY2Vzc2VzIGFjY29yZGluZ2x5LlxuICAgKlxuICAgKiBAcGFyYW0gYXJyYXlCdWZmZXIgLSBUaGUgbWFpbiBnbFRGL0dMQiBmaWxlIGFzIEFycmF5QnVmZmVyXG4gICAqIEBwYXJhbSBvdGhlckZpbGVzIC0gQWRkaXRpb25hbCByZXNvdXJjZSBmaWxlcyAodGV4dHVyZXMsIGJpbnMpIGFzIEFycmF5QnVmZmVyc1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIE9wdGlvbmFsIGNvbmZpZ3VyYXRpb24gZm9yIHRoZSBsb2FkaW5nIHByb2Nlc3NcbiAgICogQHBhcmFtIHVyaSAtIE9wdGlvbmFsIFVSSSBvZiB0aGUgZ2xURiBmaWxlIGZvciByZXNvbHZpbmcgcmVsYXRpdmUgcGF0aHNcbiAgICogQHJldHVybnMgQSBSZXN1bHQgY29udGFpbmluZyB0aGUgcHJvY2Vzc2VkIFJuTTIgZGF0YSBvciBhbiBlcnJvclxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHB1YmxpYyBzdGF0aWMgYXN5bmMgX2ltcG9ydEdsdGZPckdsYkZyb21BcnJheUJ1ZmZlcnMoXG4gICAgYXJyYXlCdWZmZXI6IEFycmF5QnVmZmVyLFxuICAgIG90aGVyRmlsZXM6IEdsdGZGaWxlQnVmZmVycyxcbiAgICBvcHRpb25zPzogR2x0ZkxvYWRPcHRpb24sXG4gICAgdXJpPzogc3RyaW5nXG4gICk6IFByb21pc2U8UmVzdWx0PFJuTTIsIHVuZGVmaW5lZD4+IHtcbiAgICBjb25zdCBkYXRhVmlldyA9IG5ldyBEYXRhVmlldyhhcnJheUJ1ZmZlciwgMCwgMjApO1xuICAgIC8vIE1hZ2ljIGZpZWxkXG4gICAgY29uc3QgbWFnaWMgPSBkYXRhVmlldy5nZXRVaW50MzIoMCwgdHJ1ZSk7XG4gICAgLy8gMHg0NjU0NkM2NyBpcyAnZ2xURicgaW4gQVNDSUkgY29kZXMuXG4gICAgaWYgKG1hZ2ljICE9PSAweDQ2NTQ2YzY3KSB7XG4gICAgICAvL2NvbnN0IGpzb24gPSBhd2FpdCByZXNwb25zZS5qc29uKCk7XG4gICAgICBjb25zdCBnb3RUZXh0ID0gRGF0YVV0aWwuYXJyYXlCdWZmZXJUb1N0cmluZyhhcnJheUJ1ZmZlcik7XG4gICAgICBjb25zdCBqc29uID0gSlNPTi5wYXJzZShnb3RUZXh0KTtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGdsdGZKc29uID0gYXdhaXQgdGhpcy5faW1wb3J0R2x0Zihqc29uLCBvdGhlckZpbGVzLCBvcHRpb25zISwgdXJpKTtcbiAgICAgICAgcmV0dXJuIG5ldyBPayhnbHRmSnNvbik7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgcmV0dXJuIG5ldyBFcnIoe1xuICAgICAgICAgIG1lc3NhZ2U6ICd0aGlzLl9faW1wb3J0R2x0ZiBlcnJvcicsXG4gICAgICAgICAgZXJyb3I6IHVuZGVmaW5lZCxcbiAgICAgICAgfSk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IGdsdGZKc29uID0gYXdhaXQgdGhpcy5faW1wb3J0R2xiKGFycmF5QnVmZmVyLCBvdGhlckZpbGVzLCBvcHRpb25zISk7XG4gICAgICAgIHJldHVybiBuZXcgT2soZ2x0Zkpzb24pO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIHJldHVybiBuZXcgRXJyKHtcbiAgICAgICAgICBtZXNzYWdlOiAndGhpcy5pbXBvcnRHbGIgZXJyb3InLFxuICAgICAgICAgIGVycm9yOiB1bmRlZmluZWQsXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBNZXJnZXMgZGVmYXVsdCBvcHRpb25zIHdpdGggZ2xURiBhc3NldCBleHRyYXMgYW5kIHVzZXItcHJvdmlkZWQgb3B0aW9ucy5cbiAgICogSGFuZGxlcyBsb2FkZXIgZXh0ZW5zaW9uIGluaXRpYWxpemF0aW9uIGJhc2VkIG9uIHRoZSBleHRlbnNpb24gbmFtZS5cbiAgICpcbiAgICogQHBhcmFtIGRlZmF1bHRPcHRpb25zIC0gVGhlIGJhc2UgZGVmYXVsdCBvcHRpb25zIHRvIG1lcmdlIGludG9cbiAgICogQHBhcmFtIGpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgdGhhdCBtYXkgY29udGFpbiBsb2FkZXIgb3B0aW9ucyBpbiBhc3NldC5leHRyYXNcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBVc2VyLXByb3ZpZGVkIG9wdGlvbnMgdG8gb3ZlcnJpZGUgZGVmYXVsdHNcbiAgICogQHJldHVybnMgVGhlIG1lcmdlZCBhbmQgcHJvY2Vzc2VkIG9wdGlvbnMgb2JqZWN0XG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9nZXRPcHRpb25zKGRlZmF1bHRPcHRpb25zOiBHbHRmTG9hZE9wdGlvbiwganNvbjogUm5NMiwgb3B0aW9uczogR2x0ZkxvYWRPcHRpb24pOiBHbHRmTG9hZE9wdGlvbiB7XG4gICAgaWYgKGpzb24uYXNzZXQ/LmV4dHJhcz8ucm5Mb2FkZXJPcHRpb25zICE9IG51bGwpIHtcbiAgICAgIGZvciAoY29uc3Qgb3B0aW9uTmFtZSBpbiBqc29uLmFzc2V0LmV4dHJhcy5ybkxvYWRlck9wdGlvbnMpIHtcbiAgICAgICAgKGRlZmF1bHRPcHRpb25zIGFzIGFueSlbb3B0aW9uTmFtZSBhcyBrZXlvZiBHbHRmTG9hZE9wdGlvbl0gPSBqc29uLmFzc2V0LmV4dHJhcy5ybkxvYWRlck9wdGlvbnNbXG4gICAgICAgICAgb3B0aW9uTmFtZSBhcyBrZXlvZiBHbHRmTG9hZE9wdGlvblxuICAgICAgICBdIGFzIGFueTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBmb3IgKGNvbnN0IG9wdGlvbk5hbWUgaW4gb3B0aW9ucykge1xuICAgICAgKGRlZmF1bHRPcHRpb25zIGFzIGFueSlbb3B0aW9uTmFtZSBhcyBrZXlvZiBHbHRmTG9hZE9wdGlvbl0gPSBvcHRpb25zW29wdGlvbk5hbWUgYXMga2V5b2YgR2x0ZkxvYWRPcHRpb25dIGFzIGFueTtcbiAgICB9XG5cbiAgICBpZiAob3B0aW9ucz8ubG9hZGVyRXh0ZW5zaW9uTmFtZSAmJiB0eXBlb2Ygb3B0aW9ucy5sb2FkZXJFeHRlbnNpb25OYW1lID09PSAnc3RyaW5nJykge1xuICAgICAgaWYgKFJuW29wdGlvbnMubG9hZGVyRXh0ZW5zaW9uTmFtZV0gIT0gbnVsbCkge1xuICAgICAgICBkZWZhdWx0T3B0aW9ucy5sb2FkZXJFeHRlbnNpb24gPSBSbltvcHRpb25zLmxvYWRlckV4dGVuc2lvbk5hbWVdLmdldEluc3RhbmNlKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihgJHtvcHRpb25zLmxvYWRlckV4dGVuc2lvbk5hbWV9IG5vdCBmb3VuZCFgKTtcbiAgICAgICAgZGVmYXVsdE9wdGlvbnMubG9hZGVyRXh0ZW5zaW9uID0gdm9pZCAwO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBkZWZhdWx0T3B0aW9ucztcbiAgfVxuXG4gIC8qKlxuICAgKiBJbXBvcnRzIGFuZCBwcm9jZXNzZXMgYSBiaW5hcnkgZ2xURiAoLmdsYikgZmlsZSBmcm9tIEFycmF5QnVmZmVyLlxuICAgKiBWYWxpZGF0ZXMgdGhlIEdMQiBmb3JtYXQsIGV4dHJhY3RzIEpTT04gYW5kIGJpbmFyeSBjaHVua3MsIGFuZCBwcm9jZXNzZXMgdGhlIGNvbnRlbnQuXG4gICAqXG4gICAqIEBwYXJhbSBhcnJheUJ1ZmZlciAtIFRoZSBHTEIgZmlsZSBkYXRhIGFzIEFycmF5QnVmZmVyXG4gICAqIEBwYXJhbSBmaWxlcyAtIEFkZGl0aW9uYWwgcmVzb3VyY2UgZmlsZXMgZm9yIHJlc29sdmluZyBkZXBlbmRlbmNpZXNcbiAgICogQHBhcmFtIG9wdGlvbnMgLSBDb25maWd1cmF0aW9uIG9wdGlvbnMgZm9yIHRoZSBsb2FkaW5nIHByb2Nlc3NcbiAgICogQHJldHVybnMgQSBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHByb2Nlc3NlZCBnbFRGMiBkYXRhIGluIFJuTTIgZm9ybWF0XG4gICAqIEB0aHJvd3MgV2lsbCB0aHJvdyBpZiB0aGUgR0xCIGZvcm1hdCBpcyBpbnZhbGlkIG9yIHVuc3VwcG9ydGVkXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIGFzeW5jIF9pbXBvcnRHbGIoYXJyYXlCdWZmZXI6IEFycmF5QnVmZmVyLCBmaWxlczogR2x0ZkZpbGVCdWZmZXJzLCBvcHRpb25zOiBHbHRmTG9hZE9wdGlvbik6IFByb21pc2U8Um5NMj4ge1xuICAgIGNvbnN0IGRhdGFWaWV3ID0gbmV3IERhdGFWaWV3KGFycmF5QnVmZmVyLCAwLCAyMCk7XG4gICAgY29uc3QgZ2x0ZlZlciA9IGRhdGFWaWV3LmdldFVpbnQzMig0LCB0cnVlKTtcbiAgICBpZiAoZ2x0ZlZlciAhPT0gMikge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdpbnZhbGlkIHZlcnNpb24gZmllbGQgaW4gdGhpcyBiaW5hcnkgZ2xURiBmaWxlLicpO1xuICAgIH1cbiAgICBjb25zdCBsZW5ndGhPZkpTb25DaHVua0RhdGEgPSBkYXRhVmlldy5nZXRVaW50MzIoMTIsIHRydWUpO1xuICAgIGNvbnN0IGNodW5rVHlwZSA9IGRhdGFWaWV3LmdldFVpbnQzMigxNiwgdHJ1ZSk7XG4gICAgLy8gMHg0RTRGNTM0QSBtZWFucyBKU09OIGZvcm1hdCAoMHg0RTRGNTM0QSBpcyAnSlNPTicgaW4gQVNDSUkgY29kZXMpXG4gICAgaWYgKGNodW5rVHlwZSAhPT0gMHg0ZTRmNTM0YSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdpbnZhbGlkIGNodW5rVHlwZSBvZiBjaHVuazAgaW4gdGhpcyBiaW5hcnkgZ2xURiBmaWxlLicpO1xuICAgIH1cbiAgICBjb25zdCB1aW50OEFycmF5SlNvbkNvbnRlbnQgPSBuZXcgVWludDhBcnJheShhcnJheUJ1ZmZlciwgMjAsIGxlbmd0aE9mSlNvbkNodW5rRGF0YSk7XG4gICAgY29uc3QgZ290VGV4dCA9IERhdGFVdGlsLnVpbnQ4QXJyYXlUb1N0cmluZyh1aW50OEFycmF5SlNvbkNvbnRlbnQpO1xuICAgIGNvbnN0IGdsdGZKc29uID0gSlNPTi5wYXJzZShnb3RUZXh0KTtcbiAgICBjb25zdCBkZWZhdWx0T3B0aW9ucyA9IERhdGFVdGlsLmNyZWF0ZURlZmF1bHRHbHRmT3B0aW9ucygpO1xuICAgIG9wdGlvbnMgPSB0aGlzLl9nZXRPcHRpb25zKGRlZmF1bHRPcHRpb25zLCBnbHRmSnNvbiwgb3B0aW9ucyk7XG4gICAgY29uc3QgdWludDhhcnJheSA9IG5ldyBVaW50OEFycmF5KGFycmF5QnVmZmVyLCAyMCArIGxlbmd0aE9mSlNvbkNodW5rRGF0YSArIDgpO1xuXG4gICAgaWYgKGdsdGZKc29uLmFzc2V0LmV4dHJhcyA9PT0gdW5kZWZpbmVkKSB7XG4gICAgICBnbHRmSnNvbi5hc3NldC5leHRyYXMgPSB7IGZpbGVUeXBlOiAnZ2xURicsIHZlcnNpb246ICcyJyB9O1xuICAgIH1cbiAgICB0aGlzLl9tZXJnZUV4dGVuZGVkSnNvbihnbHRmSnNvbiwgb3B0aW9ucy5leHRlbmRlZEpzb24hKTtcbiAgICBnbHRmSnNvbi5hc3NldC5leHRyYXMucm5Mb2FkZXJPcHRpb25zID0gb3B0aW9ucztcblxuICAgIHRyeSB7XG4gICAgICBhd2FpdCB0aGlzLl9sb2FkSW5uZXIoZ2x0Zkpzb24sIGZpbGVzLCBvcHRpb25zLCB1aW50OGFycmF5KTtcbiAgICB9IGNhdGNoIChlcnIpIHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmluZm8oYHRoaXMuX2xvYWRJbm5lciBlcnJvciBpbiBfbG9hZEFzQmluYXJ5SnNvbjogJHtlcnJ9YCk7XG4gICAgfVxuICAgIHJldHVybiBnbHRmSnNvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBJbXBvcnRzIGFuZCBwcm9jZXNzZXMgYSBKU09OIGdsVEYgKC5nbHRmKSBmaWxlIHdpdGggZXh0ZXJuYWwgcmVzb3VyY2VzLlxuICAgKiBIYW5kbGVzIHJlc291cmNlIGxvYWRpbmcgZnJvbSBleHRlcm5hbCBmaWxlcyBhbmQgYXBwbGllcyBwcm9jZXNzaW5nIG9wdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmSnNvbiAtIFRoZSBwYXJzZWQgZ2xURiBKU09OIGRhdGFcbiAgICogQHBhcmFtIGZpbGVBcnJheUJ1ZmZlcnMgLSBDb2xsZWN0aW9uIG9mIGV4dGVybmFsIHJlc291cmNlIGZpbGVzXG4gICAqIEBwYXJhbSBvcHRpb25zIC0gQ29uZmlndXJhdGlvbiBvcHRpb25zIGZvciB0aGUgbG9hZGluZyBwcm9jZXNzXG4gICAqIEBwYXJhbSB1cmkgLSBPcHRpb25hbCBiYXNlIFVSSSBmb3IgcmVzb2x2aW5nIHJlbGF0aXZlIHJlc291cmNlIHBhdGhzXG4gICAqIEBwYXJhbSBjYWxsYmFjayAtIE9wdGlvbmFsIGNhbGxiYWNrIGZvciBwcm9ncmVzcyB0cmFja2luZ1xuICAgKiBAcmV0dXJucyBBIFByb21pc2UgdGhhdCByZXNvbHZlcyB0byB0aGUgcHJvY2Vzc2VkIGdsVEYyIGRhdGEgaW4gUm5NMiBmb3JtYXRcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwdWJsaWMgc3RhdGljIGFzeW5jIF9pbXBvcnRHbHRmKFxuICAgIGdsdGZKc29uOiBSbk0yLFxuICAgIGZpbGVBcnJheUJ1ZmZlcnM6IEdsdGZGaWxlQnVmZmVycyxcbiAgICBvcHRpb25zOiBHbHRmTG9hZE9wdGlvbixcbiAgICB1cmk/OiBzdHJpbmcsXG4gICAgY2FsbGJhY2s/OiBSblByb21pc2VDYWxsYmFja1xuICApOiBQcm9taXNlPFJuTTI+IHtcbiAgICBjb25zdCBiYXNlUGF0aCA9IGAke3VyaT8uc3Vic3RyaW5nKDAsIHVyaT8ubGFzdEluZGV4T2YoJy8nKSl9L2A7IC8vIGxvY2F0aW9uIG9mIG1vZGVsIGZpbGUgYXMgYmFzZVBhdGhcbiAgICBpZiAoZ2x0Zkpzb24uYXNzZXQuZXh0cmFzID09PSB1bmRlZmluZWQpIHtcbiAgICAgIGdsdGZKc29uLmFzc2V0LmV4dHJhcyA9IHsgZmlsZVR5cGU6ICdnbFRGJywgdmVyc2lvbjogJzInIH07XG4gICAgfVxuXG4gICAgY29uc3QgZGVmYXVsdE9wdGlvbnMgPSBEYXRhVXRpbC5jcmVhdGVEZWZhdWx0R2x0Zk9wdGlvbnMoKTtcbiAgICBvcHRpb25zID0gdGhpcy5fZ2V0T3B0aW9ucyhkZWZhdWx0T3B0aW9ucywgZ2x0Zkpzb24sIG9wdGlvbnMpO1xuXG4gICAgdGhpcy5fbWVyZ2VFeHRlbmRlZEpzb24oZ2x0Zkpzb24sIG9wdGlvbnMuZXh0ZW5kZWRKc29uISk7XG4gICAgZ2x0Zkpzb24uYXNzZXQuZXh0cmFzLnJuTG9hZGVyT3B0aW9ucyA9IG9wdGlvbnM7XG5cbiAgICB0cnkge1xuICAgICAgYXdhaXQgdGhpcy5fbG9hZElubmVyKGdsdGZKc29uLCBmaWxlQXJyYXlCdWZmZXJzLCBvcHRpb25zLCB1bmRlZmluZWQsIGJhc2VQYXRoLCBjYWxsYmFjayk7XG4gICAgfSBjYXRjaCAoZXJyKSB7XG4gICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihgdGhpcy5fbG9hZElubmVyIGVycm9yIGluIF9sb2FkQXNUZXh0SnNvbjogJHtlcnJ9YCk7XG4gICAgfVxuICAgIHJldHVybiBnbHRmSnNvbjtcbiAgfVxuXG4gIC8qKlxuICAgKiBPcmNoZXN0cmF0ZXMgdGhlIGxvYWRpbmcgb2YgcmVzb3VyY2VzIGFuZCBKU09OIGNvbnRlbnQgcHJvY2Vzc2luZy5cbiAgICogQ3JlYXRlcyBwcm9taXNlcyBmb3IgYm90aCByZXNvdXJjZSBsb2FkaW5nIGFuZCBKU09OIGRlcGVuZGVuY3kgcmVzb2x1dGlvbi5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZKc29uIC0gVGhlIGdsVEYgSlNPTiBkYXRhIHRvIHByb2Nlc3NcbiAgICogQHBhcmFtIGZpbGVzIC0gQ29sbGVjdGlvbiBvZiByZXNvdXJjZSBmaWxlc1xuICAgKiBAcGFyYW0gb3B0aW9ucyAtIExvYWRpbmcgY29uZmlndXJhdGlvbiBvcHRpb25zXG4gICAqIEBwYXJhbSB1aW50OGFycmF5T2ZHbGIgLSBPcHRpb25hbCBiaW5hcnkgZGF0YSBmcm9tIEdMQiBmaWxlXG4gICAqIEBwYXJhbSBiYXNlUGF0aCAtIE9wdGlvbmFsIGJhc2UgcGF0aCBmb3IgcmVzb2x2aW5nIHJlbGF0aXZlIFVSSXNcbiAgICogQHBhcmFtIGNhbGxiYWNrIC0gT3B0aW9uYWwgcHJvZ3Jlc3MgY2FsbGJhY2tcbiAgICogQHJldHVybnMgQSBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgd2hlbiBhbGwgbG9hZGluZyBvcGVyYXRpb25zIGNvbXBsZXRlXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkSW5uZXIoXG4gICAgZ2x0Zkpzb246IFJuTTIsXG4gICAgZmlsZXM6IEdsdGZGaWxlQnVmZmVycyxcbiAgICBvcHRpb25zOiBHbHRmTG9hZE9wdGlvbixcbiAgICB1aW50OGFycmF5T2ZHbGI/OiBVaW50OEFycmF5LFxuICAgIGJhc2VQYXRoPzogc3RyaW5nLFxuICAgIGNhbGxiYWNrPzogUm5Qcm9taXNlQ2FsbGJhY2tcbiAgKTogUm5Qcm9taXNlPGFueVtdPiB7XG4gICAgdGhpcy5fbm9ybWFsaXplT3B0aW9uYWxBcnJheXMoZ2x0Zkpzb24pO1xuICAgIGNvbnN0IHByb21pc2VzID0gW107XG5cbiAgICAvLyBMb2FkIHJlc291cmNlcyB0byBhYm92ZSByZXNvdXJjZXMgb2JqZWN0LlxuICAgIHByb21pc2VzLnB1c2godGhpcy5fbG9hZFJlc291cmNlcyh1aW50OGFycmF5T2ZHbGIhLCBnbHRmSnNvbiwgZmlsZXMsIG9wdGlvbnMsIGJhc2VQYXRoLCBjYWxsYmFjaykpO1xuXG4gICAgLy8gUGFyc2UgZ2xURiBKU09OXG4gICAgcHJvbWlzZXMucHVzaChcbiAgICAgIG5ldyBSblByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgICAgIHRoaXMuX2xvYWRKc29uQ29udGVudChnbHRmSnNvbik7XG4gICAgICAgIHJlc29sdmUoKTtcbiAgICAgIH0pIGFzIFJuUHJvbWlzZTx2b2lkPlxuICAgICk7XG5cbiAgICByZXR1cm4gUm5Qcm9taXNlLmFsbChwcm9taXNlcyk7XG4gIH1cblxuICAvKipcbiAgICogTm9ybWFsaXplcyBvcHRpb25hbCBnbFRGIGNvbGxlY3Rpb24gcHJvcGVydGllcyBmb3IgdGhlIGludGVybmFsIFJuTTJcbiAgICogcHJvY2Vzc2luZyBwaXBlbGluZS4gQSB2YWxpZCBnbFRGIGRvY3VtZW50IG1heSBvbWl0IGV2ZXJ5IGNvbGxlY3Rpb24gdGhhdFxuICAgKiBpdCBkb2VzIG5vdCB1c2UsIGluY2x1ZGluZyBidWZmZXJzIGZvciBjb2xsaXNpb24tb25seSBzY2VuZXMuXG4gICAqL1xuICBzdGF0aWMgX25vcm1hbGl6ZU9wdGlvbmFsQXJyYXlzKGdsdGZKc29uOiBSbk0yKTogdm9pZCB7XG4gICAgZ2x0Zkpzb24uYWNjZXNzb3JzID8/PSBbXTtcbiAgICBnbHRmSnNvbi5hbmltYXRpb25zID8/PSBbXTtcbiAgICBnbHRmSnNvbi5idWZmZXJzID8/PSBbXTtcbiAgICBnbHRmSnNvbi5idWZmZXJWaWV3cyA/Pz0gW107XG4gICAgZ2x0Zkpzb24uY2FtZXJhcyA/Pz0gW107XG4gICAgZ2x0Zkpzb24uaW1hZ2VzID8/PSBbXTtcbiAgICBnbHRmSnNvbi5tYXRlcmlhbHMgPz89IFtdO1xuICAgIGdsdGZKc29uLm1lc2hlcyA/Pz0gW107XG4gICAgZ2x0Zkpzb24ubm9kZXMgPz89IFtdO1xuICAgIGdsdGZKc29uLnNhbXBsZXJzID8/PSBbXTtcbiAgICBnbHRmSnNvbi5za2lucyA/Pz0gW107XG4gICAgZ2x0Zkpzb24udGV4dHVyZXMgPz89IFtdO1xuICAgIGdsdGZKc29uLmV4dGVuc2lvbnNVc2VkID8/PSBbXTtcbiAgICBnbHRmSnNvbi5leHRlbnNpb25zUmVxdWlyZWQgPz89IFtdO1xuICAgIGdsdGZKc29uLmV4dGVuc2lvbnMgPz89IHt9O1xuICAgIGdsdGZKc29uLnNjZW5lcyA/Pz0gW3sgbm9kZXM6IFtdIH1dO1xuICAgIGdsdGZKc29uLnNjZW5lID8/PSAwO1xuICB9XG5cbiAgLyoqXG4gICAqIFByb2Nlc3NlcyB0aGUgZ2xURiBKU09OIGNvbnRlbnQgYnkgcmVzb2x2aW5nIGFsbCBpbnRlcm5hbCBkZXBlbmRlbmNpZXMuXG4gICAqIFNldHMgdXAgb2JqZWN0IHJlZmVyZW5jZXMgYmV0d2VlbiBzY2VuZXMsIG5vZGVzLCBtZXNoZXMsIG1hdGVyaWFscywgdGV4dHVyZXMsIGV0Yy5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZKc29uIC0gVGhlIGdsVEYgSlNPTiBkYXRhIHRvIHByb2Nlc3NcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWRKc29uQ29udGVudChnbHRmSnNvbjogUm5NMikge1xuICAgIC8vIFNjZW5lXG4gICAgdGhpcy5fbG9hZERlcGVuZGVuY2llc09mU2NlbmVzKGdsdGZKc29uKTtcblxuICAgIC8vIE5vZGVcbiAgICB0aGlzLl9sb2FkRGVwZW5kZW5jaWVzT2ZOb2RlcyhnbHRmSnNvbik7XG5cbiAgICAvLyBNZXNoXG4gICAgdGhpcy5fbG9hZERlcGVuZGVuY2llc09mTWVzaGVzKGdsdGZKc29uKTtcblxuICAgIC8vIE1hdGVyaWFsXG4gICAgdGhpcy5fbG9hZERlcGVuZGVuY2llc09mTWF0ZXJpYWxzKGdsdGZKc29uKTtcblxuICAgIC8vIFRleHR1cmVcbiAgICB0aGlzLl9sb2FkRGVwZW5kZW5jaWVzT2ZUZXh0dXJlcyhnbHRmSnNvbik7XG5cbiAgICAvLyBKb2ludFxuICAgIHRoaXMuX2xvYWREZXBlbmRlbmNpZXNPZkpvaW50cyhnbHRmSnNvbik7XG5cbiAgICAvLyBBbmltYXRpb25cbiAgICB0aGlzLl9sb2FkRGVwZW5kZW5jaWVzT2ZBbmltYXRpb25zKGdsdGZKc29uKTtcblxuICAgIC8vIEFjY2Vzc29yXG4gICAgdGhpcy5fbG9hZERlcGVuZGVuY2llc09mQWNjZXNzb3JzKGdsdGZKc29uKTtcblxuICAgIC8vIEJ1ZmZlclZpZXdcbiAgICB0aGlzLl9sb2FkRGVwZW5kZW5jaWVzT2ZCdWZmZXJWaWV3cyhnbHRmSnNvbik7XG5cbiAgICBpZiAoZ2x0Zkpzb24uYXNzZXQuZXh0cmFzID09PSB2b2lkIDApIHtcbiAgICAgIGdsdGZKc29uLmFzc2V0LmV4dHJhcyA9IHt9O1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNvbHZlcyBkZXBlbmRlbmNpZXMgZm9yIGdsVEYgc2NlbmVzIGJ5IGxpbmtpbmcgbm9kZSByZWZlcmVuY2VzLlxuICAgKiBDcmVhdGVzIG5vZGVzT2JqZWN0cyBhcnJheSB3aXRoIGRpcmVjdCByZWZlcmVuY2VzIHRvIG5vZGUgb2JqZWN0cy5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZKc29uIC0gVGhlIGdsVEYgSlNPTiBkYXRhIGNvbnRhaW5pbmcgc2NlbmVzXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkRGVwZW5kZW5jaWVzT2ZTY2VuZXMoZ2x0Zkpzb246IFJuTTIpIHtcbiAgICBmb3IgKGNvbnN0IHNjZW5lIG9mIGdsdGZKc29uLnNjZW5lcykge1xuICAgICAgaWYgKElzLnVuZGVmaW5lZChzY2VuZS5ub2Rlc09iamVjdHMpKSB7XG4gICAgICAgIHNjZW5lLm5vZGVzT2JqZWN0cyA9IFtdO1xuICAgICAgfVxuICAgICAgZm9yIChjb25zdCBpIG9mIHNjZW5lLm5vZGVzISkge1xuICAgICAgICBzY2VuZS5ub2Rlc09iamVjdHMhW2ldID0gZ2x0Zkpzb24ubm9kZXNbc2NlbmUubm9kZXMhW2ldXTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVzb2x2ZXMgZGVwZW5kZW5jaWVzIGZvciBnbFRGIG5vZGVzIGluY2x1ZGluZyBoaWVyYXJjaHksIG1lc2hlcywgc2tpbnMsIGNhbWVyYXMsIGFuZCBsaWdodHMuXG4gICAqIEVzdGFibGlzaGVzIHBhcmVudC1jaGlsZCByZWxhdGlvbnNoaXBzIGFuZCBsaW5rcyB0byBhc3NvY2lhdGVkIG9iamVjdHMuXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmSnNvbiAtIFRoZSBnbFRGIEpTT04gZGF0YSBjb250YWluaW5nIG5vZGVzXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkRGVwZW5kZW5jaWVzT2ZOb2RlcyhnbHRmSnNvbjogUm5NMikge1xuICAgIGZvciAoY29uc3Qgbm9kZV9pIGluIGdsdGZKc29uLm5vZGVzKSB7XG4gICAgICBjb25zdCBub2RlID0gZ2x0Zkpzb24ubm9kZXNbbm9kZV9pXTtcblxuICAgICAgLy8gSGllcmFyY2h5XG4gICAgICBub2RlLmNoaWxkcmVuT2JqZWN0cyA9IG5vZGUuY2hpbGRyZW5PYmplY3RzID8/IFtdO1xuICAgICAgaWYgKG5vZGUuY2hpbGRyZW4pIHtcbiAgICAgICAgZm9yIChjb25zdCBjaGlsZF9pIG9mIG5vZGUuY2hpbGRyZW4pIHtcbiAgICAgICAgICBub2RlLmNoaWxkcmVuT2JqZWN0cyFbY2hpbGRfaV0gPSBnbHRmSnNvbi5ub2Rlc1tjaGlsZF9pXTtcbiAgICAgICAgICBnbHRmSnNvbi5ub2Rlc1tjaGlsZF9pXS5wYXJlbnQgPSBOdW1iZXIucGFyc2VJbnQobm9kZV9pLCAxMCk7XG4gICAgICAgICAgZ2x0Zkpzb24ubm9kZXNbY2hpbGRfaV0ucGFyZW50T2JqZWN0ID0gbm9kZTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBNZXNoXG4gICAgICBpZiAobm9kZS5tZXNoICE9PSB2b2lkIDAgJiYgZ2x0Zkpzb24ubWVzaGVzICE9PSB2b2lkIDApIHtcbiAgICAgICAgbm9kZS5tZXNoT2JqZWN0ID0gZ2x0Zkpzb24ubWVzaGVzW25vZGUubWVzaCFdO1xuICAgICAgfVxuXG4gICAgICAvLyBTa2luXG4gICAgICBpZiAobm9kZS5za2luICE9PSB2b2lkIDAgJiYgZ2x0Zkpzb24uc2tpbnMgIT09IHZvaWQgMCkge1xuICAgICAgICBub2RlLnNraW5PYmplY3QgPSBnbHRmSnNvbi5za2luc1tub2RlLnNraW5dO1xuICAgICAgICBpZiAoSXMuZXhpc3Qobm9kZS5za2luT2JqZWN0KSkge1xuICAgICAgICAgIGlmIChJcy5ub3QuZXhpc3Qobm9kZS5tZXNoT2JqZWN0Py5leHRyYXMpKSB7XG4gICAgICAgICAgICBub2RlLm1lc2hPYmplY3QhLmV4dHJhcyA9IHt9O1xuICAgICAgICAgIH1cblxuICAgICAgICAgIG5vZGUubWVzaE9iamVjdCEuZXh0cmFzLl9za2luID0gbm9kZS5za2luO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIC8vIENhbWVyYVxuICAgICAgaWYgKG5vZGUuY2FtZXJhICE9PSB2b2lkIDAgJiYgZ2x0Zkpzb24uY2FtZXJhcyAhPT0gdm9pZCAwKSB7XG4gICAgICAgIG5vZGUuY2FtZXJhT2JqZWN0ID0gZ2x0Zkpzb24uY2FtZXJhc1tub2RlLmNhbWVyYV07XG4gICAgICB9XG5cbiAgICAgIC8vIExpZ2h0c1xuICAgICAgaWYgKFxuICAgICAgICBub2RlLmV4dGVuc2lvbnMgIT09IHZvaWQgMCAmJlxuICAgICAgICBub2RlLmV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbCAhPT0gdm9pZCAwICYmXG4gICAgICAgIGdsdGZKc29uLmV4dGVuc2lvbnMgIT09IHZvaWQgMCAmJlxuICAgICAgICBnbHRmSnNvbi5leHRlbnNpb25zLktIUl9saWdodHNfcHVuY3R1YWwgIT09IHZvaWQgMFxuICAgICAgKSB7XG4gICAgICAgIG5vZGUuZXh0ZW5zaW9ucy5LSFJfbGlnaHRzX3B1bmN0dWFsLmxpZ2h0SW5kZXggPSBub2RlLmV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbC5saWdodDtcbiAgICAgICAgbm9kZS5leHRlbnNpb25zLktIUl9saWdodHNfcHVuY3R1YWwubGlnaHQgPVxuICAgICAgICAgIGdsdGZKc29uLmV4dGVuc2lvbnMuS0hSX2xpZ2h0c19wdW5jdHVhbC5saWdodHNbbm9kZS5leHRlbnNpb25zLktIUl9saWdodHNfcHVuY3R1YWwubGlnaHRJbmRleF07XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlc29sdmVzIGRlcGVuZGVuY2llcyBmb3IgZ2xURiBtZXNoZXMgaW5jbHVkaW5nIG1hdGVyaWFscywgYXR0cmlidXRlcywgaW5kaWNlcywgYW5kIG1vcnBoIHRhcmdldHMuXG4gICAqIEhhbmRsZXMgbWF0ZXJpYWwgdmFyaWFudHMgYW5kIGNyZWF0ZXMgZGlyZWN0IG9iamVjdCByZWZlcmVuY2VzIGZvciBlZmZpY2llbnQgYWNjZXNzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBtZXNoZXNcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWREZXBlbmRlbmNpZXNPZk1lc2hlcyhnbHRmSnNvbjogUm5NMikge1xuICAgIC8vIE1lc2hcbiAgICBpZiAoSXMubm90LmV4aXN0KGdsdGZKc29uLm1lc2hlcykpIHtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgZm9yIChjb25zdCBtZXNoIG9mIGdsdGZKc29uLm1lc2hlcykge1xuICAgICAgZm9yIChjb25zdCBwcmltaXRpdmUgb2YgbWVzaC5wcmltaXRpdmVzKSB7XG4gICAgICAgIGlmIChwcmltaXRpdmUubWF0ZXJpYWwgIT09IHZvaWQgMCkge1xuICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbE9iamVjdCA9IGdsdGZKc29uLm1hdGVyaWFsc1twcmltaXRpdmUubWF0ZXJpYWxdO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHByaW1pdGl2ZS5leHRlbnNpb25zPy5LSFJfbWF0ZXJpYWxzX3ZhcmlhbnRzICE9IG51bGwpIHtcbiAgICAgICAgICBwcmltaXRpdmUubWF0ZXJpYWxWYXJpYW50cyA9IFtdO1xuICAgICAgICAgIGNvbnN0IG1hcHBpbmdzID0gcHJpbWl0aXZlLmV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192YXJpYW50cy5tYXBwaW5ncztcbiAgICAgICAgICBjb25zdCB2YXJpYW50TmFtZXMgPSBnbHRmSnNvbi5leHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdmFyaWFudHMudmFyaWFudHM7XG4gICAgICAgICAgZm9yIChjb25zdCBtYXBwaW5nIG9mIG1hcHBpbmdzKSB7XG4gICAgICAgICAgICBjb25zdCB2YXJpYW50cyA9IG1hcHBpbmcudmFyaWFudHMubWFwKCh2YXJpYW50SWR4OiBudW1iZXIpID0+IHtcbiAgICAgICAgICAgICAgcmV0dXJuIHZhcmlhbnROYW1lc1t2YXJpYW50SWR4XS5uYW1lO1xuICAgICAgICAgICAgfSk7XG5cbiAgICAgICAgICAgIGNvbnN0IG1hdGVyaWFsVmFyaWFudCA9IHtcbiAgICAgICAgICAgICAgbWF0ZXJpYWxPYmplY3Q6IGdsdGZKc29uLm1hdGVyaWFsc1ttYXBwaW5nLm1hdGVyaWFsXSxcbiAgICAgICAgICAgICAgbWF0ZXJpYWw6IG1hcHBpbmcubWF0ZXJpYWwsXG4gICAgICAgICAgICAgIHZhcmlhbnRzOiB2YXJpYW50cyxcbiAgICAgICAgICAgIH07XG5cbiAgICAgICAgICAgIHByaW1pdGl2ZS5tYXRlcmlhbFZhcmlhbnRzLnB1c2gobWF0ZXJpYWxWYXJpYW50KTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cblxuICAgICAgICBwcmltaXRpdmUuYXR0cmlidXRlc09iamVjdHMgPSB7fSBhcyB1bmtub3duIGFzIHtcbiAgICAgICAgICBbczogc3RyaW5nXTogUm5NMkFjY2Vzc29yO1xuICAgICAgICB9O1xuICAgICAgICBmb3IgKGNvbnN0IGF0dHJpYnV0ZU5hbWUgaW4gcHJpbWl0aXZlLmF0dHJpYnV0ZXMpIHtcbiAgICAgICAgICBjb25zdCBhY2Nlc3NvcklkID0gcHJpbWl0aXZlLmF0dHJpYnV0ZXNbYXR0cmlidXRlTmFtZV07XG4gICAgICAgICAgY29uc3QgYWNjZXNzb3IgPSBnbHRmSnNvbi5hY2Nlc3NvcnNbYWNjZXNzb3JJZCFdO1xuICAgICAgICAgIGFjY2Vzc29yLmV4dHJhcyA9IHt9O1xuICAgICAgICAgIHByaW1pdGl2ZS5hdHRyaWJ1dGVzT2JqZWN0c1thdHRyaWJ1dGVOYW1lXSA9IGFjY2Vzc29yO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHByaW1pdGl2ZS5pbmRpY2VzICE9IG51bGwpIHtcbiAgICAgICAgICBwcmltaXRpdmUuaW5kaWNlc09iamVjdCA9IGdsdGZKc29uLmFjY2Vzc29yc1twcmltaXRpdmUuaW5kaWNlc107XG4gICAgICAgIH1cblxuICAgICAgICBpZiAocHJpbWl0aXZlLnRhcmdldHMgIT0gbnVsbCkge1xuICAgICAgICAgIHByaW1pdGl2ZS50YXJnZXRzT2JqZWN0cyA9IFtdO1xuICAgICAgICAgIGZvciAoY29uc3QgdGFyZ2V0IG9mIHByaW1pdGl2ZS50YXJnZXRzKSB7XG4gICAgICAgICAgICBjb25zdCBhdHRyaWJ1dGVzID0ge30gYXMgdW5rbm93biBhcyB7IFtzOiBzdHJpbmddOiBSbk0yQWNjZXNzb3IgfTtcbiAgICAgICAgICAgIGZvciAoY29uc3QgYXR0cmlidXRlTmFtZSBpbiB0YXJnZXQpIHtcbiAgICAgICAgICAgICAgY29uc3QgdGFyZ2V0U2hhcGVUYXJnZXRBY2Nlc3NvcklkID0gdGFyZ2V0W2F0dHJpYnV0ZU5hbWVdO1xuICAgICAgICAgICAgICBpZiAodGFyZ2V0U2hhcGVUYXJnZXRBY2Nlc3NvcklkID49IDApIHtcbiAgICAgICAgICAgICAgICBjb25zdCBhY2Nlc3NvciA9IGdsdGZKc29uLmFjY2Vzc29yc1t0YXJnZXRTaGFwZVRhcmdldEFjY2Vzc29ySWRdO1xuICAgICAgICAgICAgICAgIGFjY2Vzc29yLmV4dHJhcyA9IHt9O1xuICAgICAgICAgICAgICAgIGF0dHJpYnV0ZXNbYXR0cmlidXRlTmFtZV0gPSBhY2Nlc3NvcjtcbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgICAgcHJpbWl0aXZlLnRhcmdldHNPYmplY3RzLnB1c2goYXR0cmlidXRlcyk7XG4gICAgICAgICAgfVxuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiB0aGUgZ2xURiBtb2RlbCBjb250YWlucyBSaG9kb25pdGUtc3BlY2lmaWMgbG9hZGVyIG9wdGlvbnMgaW4gYXNzZXQgZXh0cmFzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zk1vZGVsIC0gVGhlIGdsVEYgbW9kZWwgdG8gY2hlY2tcbiAgICogQHJldHVybnMgVHJ1ZSBpZiBybkxvYWRlck9wdGlvbnMgZXhpc3QgaW4gYXNzZXQuZXh0cmFzLCBmYWxzZSBvdGhlcndpc2VcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfY2hlY2tSbkdsdGZMb2FkZXJPcHRpb25zRXhpc3QoZ2x0Zk1vZGVsOiBSbk0yKSB7XG4gICAgaWYgKGdsdGZNb2RlbC5hc3NldC5leHRyYXM/LnJuTG9hZGVyT3B0aW9ucykge1xuICAgICAgcmV0dXJuIHRydWU7XG4gICAgfVxuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNvbHZlcyBkZXBlbmRlbmNpZXMgZm9yIGdsVEYgbWF0ZXJpYWxzIGluY2x1ZGluZyBhbGwgdGV4dHVyZSByZWZlcmVuY2VzLlxuICAgKiBIYW5kbGVzIFBCUiB0ZXh0dXJlcywgbm9ybWFsIG1hcHMsIG9jY2x1c2lvbiwgZW1pc3NpdmUsIGFuZCB2YXJpb3VzIGV4dGVuc2lvbnNcbiAgICogbGlrZSBjbGVhcmNvYXQsIHRyYW5zbWlzc2lvbiwgc2hlZW4sIHNwZWN1bGFyLCBpcmlkZXNjZW5jZSwgYW5pc290cm9weSwgYW5kIE1Ub29uLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBtYXRlcmlhbHNcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWREZXBlbmRlbmNpZXNPZk1hdGVyaWFscyhnbHRmSnNvbjogUm5NMikge1xuICAgIGlmICghZ2x0Zkpzb24udGV4dHVyZXMpIGdsdGZKc29uLnRleHR1cmVzID0gW107XG5cbiAgICBpZiAoZ2x0Zkpzb24ubWF0ZXJpYWxzKSB7XG4gICAgICBmb3IgKGNvbnN0IG1hdGVyaWFsIG9mIGdsdGZKc29uLm1hdGVyaWFscykge1xuICAgICAgICB0aGlzLl9sb2FkQmFzaWNNYXRlcmlhbFRleHR1cmVzKGdsdGZKc29uLCBtYXRlcmlhbCk7XG4gICAgICAgIHRoaXMuX2xvYWRNYXRlcmlhbEV4dGVuc2lvbnMoZ2x0Zkpzb24sIG1hdGVyaWFsKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfbG9hZEJhc2ljTWF0ZXJpYWxUZXh0dXJlcyhnbHRmSnNvbjogUm5NMiwgbWF0ZXJpYWw6IGFueSkge1xuICAgIGlmIChtYXRlcmlhbC5wYnJNZXRhbGxpY1JvdWdobmVzcykge1xuICAgICAgY29uc3QgYmFzZUNvbG9yVGV4dHVyZSA9IG1hdGVyaWFsLnBick1ldGFsbGljUm91Z2huZXNzLmJhc2VDb2xvclRleHR1cmU7XG4gICAgICBpZiAoYmFzZUNvbG9yVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGJhc2VDb2xvclRleHR1cmUudGV4dHVyZSA9IGdsdGZKc29uLnRleHR1cmVzW2Jhc2VDb2xvclRleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgICAgY29uc3QgbWV0YWxsaWNSb3VnaG5lc3NUZXh0dXJlID0gbWF0ZXJpYWwucGJyTWV0YWxsaWNSb3VnaG5lc3MubWV0YWxsaWNSb3VnaG5lc3NUZXh0dXJlO1xuICAgICAgaWYgKG1ldGFsbGljUm91Z2huZXNzVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIG1ldGFsbGljUm91Z2huZXNzVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbbWV0YWxsaWNSb3VnaG5lc3NUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCBub3JtYWxUZXh0dXJlID0gbWF0ZXJpYWwubm9ybWFsVGV4dHVyZTtcbiAgICBpZiAobm9ybWFsVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICBub3JtYWxUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tub3JtYWxUZXh0dXJlLmluZGV4XTtcbiAgICB9XG5cbiAgICBjb25zdCBvY2NsdXNpb25UZXh0dXJlID0gbWF0ZXJpYWwub2NjbHVzaW9uVGV4dHVyZTtcbiAgICBpZiAob2NjbHVzaW9uVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICBvY2NsdXNpb25UZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tvY2NsdXNpb25UZXh0dXJlLmluZGV4XTtcbiAgICB9XG5cbiAgICBjb25zdCBlbWlzc2l2ZVRleHR1cmUgPSBtYXRlcmlhbC5lbWlzc2l2ZVRleHR1cmU7XG4gICAgaWYgKGVtaXNzaXZlVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICBlbWlzc2l2ZVRleHR1cmUudGV4dHVyZSA9IGdsdGZKc29uLnRleHR1cmVzW2VtaXNzaXZlVGV4dHVyZS5pbmRleF07XG4gICAgfVxuXG4gICAgY29uc3QgbG9hZGVyRXh0ZW5zaW9uID0gdGhpcy5fY2hlY2tSbkdsdGZMb2FkZXJPcHRpb25zRXhpc3QoZ2x0Zkpzb24pXG4gICAgICA/IGdsdGZKc29uLmFzc2V0LmV4dHJhcyEucm5Mb2FkZXJPcHRpb25zIS5sb2FkZXJFeHRlbnNpb25cbiAgICAgIDogdW5kZWZpbmVkO1xuICAgIGlmIChsb2FkZXJFeHRlbnNpb24/LnNldFRleHR1cmVzKSB7XG4gICAgICBsb2FkZXJFeHRlbnNpb24uc2V0VGV4dHVyZXMoZ2x0Zkpzb24sIG1hdGVyaWFsKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHN0YXRpYyBfbG9hZE1hdGVyaWFsRXh0ZW5zaW9ucyhnbHRmSnNvbjogUm5NMiwgbWF0ZXJpYWw6IGFueSkge1xuICAgIGlmIChJcy5leGlzdChtYXRlcmlhbC5leHRlbnNpb25zKSkge1xuICAgICAgY29uc3QgZXh0ZW5zaW9ucyA9IG1hdGVyaWFsLmV4dGVuc2lvbnM7XG4gICAgICB0aGlzLl9sb2FkS0hSRXh0ZW5zaW9ucyhnbHRmSnNvbiwgZXh0ZW5zaW9ucyk7XG4gICAgICB0aGlzLl9sb2FkVlJNQ0V4dGVuc2lvbnMoZ2x0Zkpzb24sIGV4dGVuc2lvbnMpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9sb2FkS0hSRXh0ZW5zaW9ucyhnbHRmSnNvbjogUm5NMiwgZXh0ZW5zaW9uczogYW55KSB7XG4gICAgaWYgKElzLmV4aXN0KGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19jbGVhcmNvYXQpKSB7XG4gICAgICBjb25zdCBjbGVhcmNvYXRUZXh0dXJlID0gZXh0ZW5zaW9ucy5LSFJfbWF0ZXJpYWxzX2NsZWFyY29hdC5jbGVhcmNvYXRUZXh0dXJlO1xuICAgICAgaWYgKGNsZWFyY29hdFRleHR1cmUgIT09IHZvaWQgMCkge1xuICAgICAgICBjbGVhcmNvYXRUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tjbGVhcmNvYXRUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IGNsZWFyY29hdFJvdWdobmVzc1RleHR1cmUgPSBleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfY2xlYXJjb2F0LmNsZWFyY29hdFJvdWdobmVzc1RleHR1cmU7XG4gICAgICBpZiAoY2xlYXJjb2F0Um91Z2huZXNzVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGNsZWFyY29hdFJvdWdobmVzc1RleHR1cmUudGV4dHVyZSA9IGdsdGZKc29uLnRleHR1cmVzW2NsZWFyY29hdFJvdWdobmVzc1RleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgICAgY29uc3QgY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19jbGVhcmNvYXQuY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZTtcbiAgICAgIGlmIChjbGVhcmNvYXROb3JtYWxUZXh0dXJlICE9PSB2b2lkIDApIHtcbiAgICAgICAgY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbY2xlYXJjb2F0Tm9ybWFsVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChJcy5leGlzdChleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdHJhbnNtaXNzaW9uKSkge1xuICAgICAgY29uc3QgdHJhbnNtaXNzaW9uVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc190cmFuc21pc3Npb24udHJhbnNtaXNzaW9uVGV4dHVyZTtcbiAgICAgIGlmICh0cmFuc21pc3Npb25UZXh0dXJlICE9PSB2b2lkIDApIHtcbiAgICAgICAgdHJhbnNtaXNzaW9uVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbdHJhbnNtaXNzaW9uVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChJcy5leGlzdChleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfdm9sdW1lKSkge1xuICAgICAgY29uc3QgdGhpY2tuZXNzVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc192b2x1bWUudGhpY2tuZXNzVGV4dHVyZTtcbiAgICAgIGlmICh0aGlja25lc3NUZXh0dXJlICE9PSB2b2lkIDApIHtcbiAgICAgICAgdGhpY2tuZXNzVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbdGhpY2tuZXNzVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChJcy5leGlzdChleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfc2hlZW4pKSB7XG4gICAgICBjb25zdCBzaGVlbkNvbG9yVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19zaGVlbi5zaGVlbkNvbG9yVGV4dHVyZTtcbiAgICAgIGlmIChzaGVlbkNvbG9yVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIHNoZWVuQ29sb3JUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tzaGVlbkNvbG9yVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCBzaGVlblJvdWdobmVzc1RleHR1cmUgPSBleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfc2hlZW4uc2hlZW5Sb3VnaG5lc3NUZXh0dXJlO1xuICAgICAgaWYgKHNoZWVuUm91Z2huZXNzVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIHNoZWVuUm91Z2huZXNzVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbc2hlZW5Sb3VnaG5lc3NUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKElzLmV4aXN0KGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19zcGVjdWxhcikpIHtcbiAgICAgIGNvbnN0IHNwZWN1bGFyVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19zcGVjdWxhci5zcGVjdWxhclRleHR1cmU7XG4gICAgICBpZiAoc3BlY3VsYXJUZXh0dXJlICE9PSB2b2lkIDApIHtcbiAgICAgICAgc3BlY3VsYXJUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tzcGVjdWxhclRleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgICAgY29uc3Qgc3BlY3VsYXJDb2xvclRleHR1cmUgPSBleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfc3BlY3VsYXIuc3BlY3VsYXJDb2xvclRleHR1cmU7XG4gICAgICBpZiAoc3BlY3VsYXJDb2xvclRleHR1cmUgIT09IHZvaWQgMCkge1xuICAgICAgICBzcGVjdWxhckNvbG9yVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbc3BlY3VsYXJDb2xvclRleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoSXMuZXhpc3QoZXh0ZW5zaW9ucy5LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlKSkge1xuICAgICAgY29uc3QgaXJpZGVzY2VuY2VUZXh0dXJlID0gZXh0ZW5zaW9ucy5LSFJfbWF0ZXJpYWxzX2lyaWRlc2NlbmNlLmlyaWRlc2NlbmNlVGV4dHVyZTtcbiAgICAgIGlmIChpcmlkZXNjZW5jZVRleHR1cmUgIT09IHZvaWQgMCkge1xuICAgICAgICBpcmlkZXNjZW5jZVRleHR1cmUudGV4dHVyZSA9IGdsdGZKc29uLnRleHR1cmVzW2lyaWRlc2NlbmNlVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCBpcmlkZXNjZW5jZVRoaWNrbmVzc1RleHR1cmUgPSBleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfaXJpZGVzY2VuY2UuaXJpZGVzY2VuY2VUaGlja25lc3NUZXh0dXJlO1xuICAgICAgaWYgKGlyaWRlc2NlbmNlVGhpY2tuZXNzVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGlyaWRlc2NlbmNlVGhpY2tuZXNzVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbaXJpZGVzY2VuY2VUaGlja25lc3NUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICB9XG4gICAgaWYgKElzLmV4aXN0KGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19hbmlzb3Ryb3B5KSkge1xuICAgICAgY29uc3QgYW5pc290cm9weVRleHR1cmUgPSBleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfYW5pc290cm9weS5hbmlzb3Ryb3B5VGV4dHVyZTtcbiAgICAgIGlmIChhbmlzb3Ryb3B5VGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGFuaXNvdHJvcHlUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1thbmlzb3Ryb3B5VGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgfVxuICAgIGlmIChJcy5leGlzdChleHRlbnNpb25zLktIUl9tYXRlcmlhbHNfZGlmZnVzZV90cmFuc21pc3Npb24pKSB7XG4gICAgICBjb25zdCBkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZSA9IGV4dGVuc2lvbnMuS0hSX21hdGVyaWFsc19kaWZmdXNlX3RyYW5zbWlzc2lvbi5kaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZTtcbiAgICAgIGlmIChkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGRpZmZ1c2VUcmFuc21pc3Npb25UZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tkaWZmdXNlVHJhbnNtaXNzaW9uVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCBkaWZmdXNlVHJhbnNtaXNzaW9uQ29sb3JUZXh0dXJlID1cbiAgICAgICAgZXh0ZW5zaW9ucy5LSFJfbWF0ZXJpYWxzX2RpZmZ1c2VfdHJhbnNtaXNzaW9uLmRpZmZ1c2VUcmFuc21pc3Npb25Db2xvclRleHR1cmU7XG4gICAgICBpZiAoZGlmZnVzZVRyYW5zbWlzc2lvbkNvbG9yVGV4dHVyZSAhPT0gdm9pZCAwKSB7XG4gICAgICAgIGRpZmZ1c2VUcmFuc21pc3Npb25Db2xvclRleHR1cmUudGV4dHVyZSA9IGdsdGZKc29uLnRleHR1cmVzW2RpZmZ1c2VUcmFuc21pc3Npb25Db2xvclRleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3RhdGljIF9sb2FkVlJNQ0V4dGVuc2lvbnMoZ2x0Zkpzb246IFJuTTIsIGV4dGVuc2lvbnM6IGFueSkge1xuICAgIGlmIChJcy5leGlzdChleHRlbnNpb25zLlZSTUNfbWF0ZXJpYWxzX210b29uKSkge1xuICAgICAgY29uc3QgbVRvb24gPSBleHRlbnNpb25zLlZSTUNfbWF0ZXJpYWxzX210b29uIGFzIFZybTFfTWF0ZXJpYWxzX01Ub29uO1xuICAgICAgY29uc3Qgc2hhZGVNdWx0aXBseVRleHR1cmUgPSBtVG9vbi5zaGFkZU11bHRpcGx5VGV4dHVyZTtcbiAgICAgIGlmIChzaGFkZU11bHRpcGx5VGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICAgIHNoYWRlTXVsdGlwbHlUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tzaGFkZU11bHRpcGx5VGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCBzaGFkaW5nU2hpZnRUZXh0dXJlID0gbVRvb24uc2hhZGluZ1NoaWZ0VGV4dHVyZTtcbiAgICAgIGlmIChzaGFkaW5nU2hpZnRUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgc2hhZGluZ1NoaWZ0VGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbc2hhZGluZ1NoaWZ0VGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCBtYXRjYXBUZXh0dXJlID0gbVRvb24ubWF0Y2FwVGV4dHVyZTtcbiAgICAgIGlmIChtYXRjYXBUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgbWF0Y2FwVGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbbWF0Y2FwVGV4dHVyZS5pbmRleF07XG4gICAgICB9XG4gICAgICBjb25zdCByaW1NdWx0aXBseVRleHR1cmUgPSBtVG9vbi5yaW1NdWx0aXBseVRleHR1cmU7XG4gICAgICBpZiAocmltTXVsdGlwbHlUZXh0dXJlICE9IG51bGwpIHtcbiAgICAgICAgcmltTXVsdGlwbHlUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1tyaW1NdWx0aXBseVRleHR1cmUuaW5kZXhdO1xuICAgICAgfVxuICAgICAgY29uc3Qgb3V0bGluZVdpZHRoTXVsdGlwbHlUZXh0dXJlID0gbVRvb24ub3V0bGluZVdpZHRoTXVsdGlwbHlUZXh0dXJlO1xuICAgICAgaWYgKG91dGxpbmVXaWR0aE11bHRpcGx5VGV4dHVyZSAhPSBudWxsKSB7XG4gICAgICAgIG91dGxpbmVXaWR0aE11bHRpcGx5VGV4dHVyZS50ZXh0dXJlID0gZ2x0Zkpzb24udGV4dHVyZXNbb3V0bGluZVdpZHRoTXVsdGlwbHlUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IHV2QW5pbWF0aW9uTWFza1RleHR1cmUgPSBtVG9vbi51dkFuaW1hdGlvbk1hc2tUZXh0dXJlO1xuICAgICAgaWYgKHV2QW5pbWF0aW9uTWFza1RleHR1cmUgIT0gbnVsbCkge1xuICAgICAgICB1dkFuaW1hdGlvbk1hc2tUZXh0dXJlLnRleHR1cmUgPSBnbHRmSnNvbi50ZXh0dXJlc1t1dkFuaW1hdGlvbk1hc2tUZXh0dXJlLmluZGV4XTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVzb2x2ZXMgZGVwZW5kZW5jaWVzIGZvciBnbFRGIHRleHR1cmVzIGluY2x1ZGluZyBzYW1wbGVycyBhbmQgaW1hZ2Ugc291cmNlcy5cbiAgICogSGFuZGxlcyB0aGUgS0hSX3RleHR1cmVfYmFzaXN1IChCYXNpcyBVbml2ZXJzYWwpIGFuZCBFWFRfdGV4dHVyZV93ZWJwIGV4dGVuc2lvbnMsXG4gICAqIGJvdGggb2Ygd2hpY2gga2VlcCB0aGUgaW1hZ2UgaW5kZXggaW4gdGhlIHRleHR1cmUgZXh0ZW5zaW9uIGluc3RlYWQgb2YgaW4gYHNvdXJjZWAuXG4gICAqXG4gICAqIEBwYXJhbSBnbHRmSnNvbiAtIFRoZSBnbFRGIEpTT04gZGF0YSBjb250YWluaW5nIHRleHR1cmVzXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkRGVwZW5kZW5jaWVzT2ZUZXh0dXJlcyhnbHRmSnNvbjogUm5NMikge1xuICAgIC8vIFRleHR1cmVcbiAgICBpZiAoZ2x0Zkpzb24udGV4dHVyZXMpIHtcbiAgICAgIGZvciAoY29uc3QgdGV4dHVyZSBvZiBnbHRmSnNvbi50ZXh0dXJlcykge1xuICAgICAgICBpZkRlZmluZWRUaGVuKHYgPT4ge1xuICAgICAgICAgIHRleHR1cmUuc2FtcGxlck9iamVjdCA9IGdsdGZKc29uLnNhbXBsZXJzW3ZdO1xuICAgICAgICB9LCB0ZXh0dXJlLnNhbXBsZXIpO1xuXG4gICAgICAgIGlmICh0ZXh0dXJlLmV4dGVuc2lvbnM/LktIUl90ZXh0dXJlX2Jhc2lzdT8uc291cmNlICE9IG51bGwpIHtcbiAgICAgICAgICB0ZXh0dXJlLmV4dGVuc2lvbnMuS0hSX3RleHR1cmVfYmFzaXN1LmZhbGxiYWNrU291cmNlSW5kZXggPSB0ZXh0dXJlLnNvdXJjZTtcbiAgICAgICAgICB0ZXh0dXJlLnNvdXJjZSA9IHRleHR1cmUuZXh0ZW5zaW9ucy5LSFJfdGV4dHVyZV9iYXNpc3Uuc291cmNlIGFzIG51bWJlcjtcbiAgICAgICAgICB0ZXh0dXJlLnNvdXJjZU9iamVjdCA9IGdsdGZKc29uLmltYWdlc1t0ZXh0dXJlLnNvdXJjZV07XG4gICAgICAgIH0gZWxzZSBpZiAodGV4dHVyZS5leHRlbnNpb25zPy5FWFRfdGV4dHVyZV93ZWJwPy5zb3VyY2UgIT0gbnVsbCkge1xuICAgICAgICAgIC8vIE1vZGVybiBicm93c2VycyBkZWNvZGUgV2ViUCwgc28gdGhlIGV4dGVuc2lvbidzIHNvdXJjZSBpcyB1c2VkIGV2ZW4gd2hlbiB0aGVcbiAgICAgICAgICAvLyB0ZXh0dXJlIGFsc28gaGFzIGEgY29yZSBgc291cmNlYCAodGhlIGZhbGxiYWNrIGZvciBjbGllbnRzIHdpdGhvdXQgV2ViUCBzdXBwb3J0KS5cbiAgICAgICAgICB0ZXh0dXJlLnNvdXJjZSA9IHRleHR1cmUuZXh0ZW5zaW9ucy5FWFRfdGV4dHVyZV93ZWJwLnNvdXJjZSBhcyBudW1iZXI7XG4gICAgICAgICAgdGV4dHVyZS5zb3VyY2VPYmplY3QgPSBnbHRmSnNvbi5pbWFnZXNbdGV4dHVyZS5zb3VyY2VdO1xuICAgICAgICB9IGVsc2UgaWYgKHRleHR1cmUuc291cmNlICE9PSB2b2lkIDApIHtcbiAgICAgICAgICB0ZXh0dXJlLnNvdXJjZU9iamVjdCA9IGdsdGZKc29uLmltYWdlc1t0ZXh0dXJlLnNvdXJjZSFdO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlc29sdmVzIGRlcGVuZGVuY2llcyBmb3IgZ2xURiBza2lucyBpbmNsdWRpbmcgc2tlbGV0b24sIGpvaW50cywgYW5kIGludmVyc2UgYmluZCBtYXRyaWNlcy5cbiAgICogU2V0cyB1cCB0aGUgc2tlbGV0YWwgYW5pbWF0aW9uIHN0cnVjdHVyZSB3aXRoIHByb3BlciBvYmplY3QgcmVmZXJlbmNlcy5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZKc29uIC0gVGhlIGdsVEYgSlNPTiBkYXRhIGNvbnRhaW5pbmcgc2tpbnNcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWREZXBlbmRlbmNpZXNPZkpvaW50cyhnbHRmSnNvbjogUm5NMikge1xuICAgIGlmIChnbHRmSnNvbi5za2lucykge1xuICAgICAgZm9yIChjb25zdCBza2luIG9mIGdsdGZKc29uLnNraW5zKSB7XG4gICAgICAgIHNraW4uc2tlbGV0b25PYmplY3QgPSBnbHRmSnNvbi5ub2Rlc1tza2luLnNrZWxldG9uIV07XG5cbiAgICAgICAgc2tpbi5pbnZlcnNlQmluZE1hdHJpY2VzT2JqZWN0ID0gZ2x0Zkpzb24uYWNjZXNzb3JzW3NraW4uaW52ZXJzZUJpbmRNYXRyaWNlcyFdO1xuXG4gICAgICAgIGlmIChJcy5ub3QuZXhpc3Qoc2tpbi5za2VsZXRvbikpIHtcbiAgICAgICAgICBza2luLnNrZWxldG9uID0gc2tpbi5qb2ludHNbMF07XG4gICAgICAgICAgc2tpbi5za2VsZXRvbk9iamVjdCA9IGdsdGZKc29uLm5vZGVzW3NraW4uc2tlbGV0b25dO1xuICAgICAgICB9XG5cbiAgICAgICAgc2tpbi5qb2ludHNPYmplY3RzID0gW107XG4gICAgICAgIGZvciAoY29uc3Qgam9pbnRJbmRleCBvZiBza2luLmpvaW50cykge1xuICAgICAgICAgIHNraW4uam9pbnRzT2JqZWN0cy5wdXNoKGdsdGZKc29uLm5vZGVzW2pvaW50SW5kZXhdKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBSZXNvbHZlcyBkZXBlbmRlbmNpZXMgZm9yIGdsVEYgYW5pbWF0aW9ucyBpbmNsdWRpbmcgY2hhbm5lbHMsIHNhbXBsZXJzLCBhbmQgdGFyZ2V0cy5cbiAgICogSGFuZGxlcyBkaWZmZXJlbnQgaW50ZXJwb2xhdGlvbiBtb2RlcyBhbmQgc2V0cyB1cCBhbmltYXRpb24gZGF0YSBzdHJ1Y3R1cmVzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBhbmltYXRpb25zXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkRGVwZW5kZW5jaWVzT2ZBbmltYXRpb25zKGdsdGZKc29uOiBSbk0yKSB7XG4gICAgaWYgKGdsdGZKc29uLmFuaW1hdGlvbnMpIHtcbiAgICAgIGZvciAoY29uc3QgYW5pbWF0aW9uIG9mIGdsdGZKc29uLmFuaW1hdGlvbnMpIHtcbiAgICAgICAgZm9yIChjb25zdCBjaGFubmVsIG9mIGFuaW1hdGlvbi5jaGFubmVscykge1xuICAgICAgICAgIGlmIChJcy5leGlzdChjaGFubmVsLnNhbXBsZXIpKSB7XG4gICAgICAgICAgICBjaGFubmVsLnNhbXBsZXJPYmplY3QgPSBhbmltYXRpb24uc2FtcGxlcnNbY2hhbm5lbC5zYW1wbGVyXTtcbiAgICAgICAgICAgIGNoYW5uZWwudGFyZ2V0Lm5vZGVPYmplY3QgPSBnbHRmSnNvbi5ub2Rlc1tjaGFubmVsLnRhcmdldC5ub2RlIV07XG4gICAgICAgICAgICBjaGFubmVsLnNhbXBsZXJPYmplY3QuaW5wdXRPYmplY3QgPSBnbHRmSnNvbi5hY2Nlc3NvcnNbY2hhbm5lbC5zYW1wbGVyT2JqZWN0LmlucHV0IV07XG4gICAgICAgICAgICBjaGFubmVsLnNhbXBsZXJPYmplY3Qub3V0cHV0T2JqZWN0ID0gZ2x0Zkpzb24uYWNjZXNzb3JzW2NoYW5uZWwuc2FtcGxlck9iamVjdC5vdXRwdXQhXTtcbiAgICAgICAgICAgIGlmIChJcy51bmRlZmluZWQoY2hhbm5lbC5zYW1wbGVyT2JqZWN0Lm91dHB1dE9iamVjdC5leHRyYXMpKSB7XG4gICAgICAgICAgICAgIGNoYW5uZWwuc2FtcGxlck9iamVjdC5vdXRwdXRPYmplY3QuZXh0cmFzID0ge30gYXMgYW55O1xuICAgICAgICAgICAgfVxuICAgICAgICAgICAgaWYgKGNoYW5uZWwudGFyZ2V0LnBhdGggPT09ICd3ZWlnaHRzJykge1xuICAgICAgICAgICAgICBsZXQgd2VpZ2h0c0FycmF5TGVuZ3RoID1cbiAgICAgICAgICAgICAgICBjaGFubmVsLnNhbXBsZXJPYmplY3Qub3V0cHV0T2JqZWN0LmNvdW50IC8gY2hhbm5lbC5zYW1wbGVyT2JqZWN0LmlucHV0T2JqZWN0LmNvdW50O1xuICAgICAgICAgICAgICBpZiAoY2hhbm5lbC5zYW1wbGVyT2JqZWN0LmludGVycG9sYXRpb24gPT09ICdDVUJJQ1NQTElORScpIHtcbiAgICAgICAgICAgICAgICAvLyBkaXZpZGVkIGJ5IDMsIGJlY2F1c2UgaW4gZ2xURiBDVUJJQ1NQTElORSBpbnRlcnBvbGF0aW9uLFxuICAgICAgICAgICAgICAgIC8vICAgdGFuZ2VudHMgKGFrLCBiaykgYW5kIHZhbHVlcyAodmspIGFyZSBncm91cGVkXG4gICAgICAgICAgICAgICAgLy8gICAgICAgd2l0aGluIGtleWZyYW1lczogYTEsYTIsXHUyMDI2YW4sdjEsdjIsXHUyMDI2dm4sYjEsYjIsXHUyMDI2Ym5cbiAgICAgICAgICAgICAgICB3ZWlnaHRzQXJyYXlMZW5ndGggPVxuICAgICAgICAgICAgICAgICAgY2hhbm5lbC5zYW1wbGVyT2JqZWN0Lm91dHB1dE9iamVjdC5jb3VudCAvIGNoYW5uZWwuc2FtcGxlck9iamVjdC5pbnB1dE9iamVjdC5jb3VudCAvIDM7XG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgY2hhbm5lbC5zYW1wbGVyT2JqZWN0Lm91dHB1dE9iamVjdC5leHRyYXMhLndlaWdodHNBcnJheUxlbmd0aCA9IHdlaWdodHNBcnJheUxlbmd0aDtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIGlmIChjaGFubmVsLnRhcmdldC5wYXRoID09PSAncm90YXRpb24nKSB7XG4gICAgICAgICAgICAgIGNoYW5uZWwuc2FtcGxlck9iamVjdC5vdXRwdXRPYmplY3QuZXh0cmFzIS5xdWF0ZXJuaW9uSWZWZWM0ID0gdHJ1ZTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmVzb2x2ZXMgZGVwZW5kZW5jaWVzIGZvciBnbFRGIGFjY2Vzc29ycyBpbmNsdWRpbmcgYnVmZmVyIHZpZXdzIGFuZCBzcGFyc2UgZGF0YS5cbiAgICogTGlua3MgYWNjZXNzb3JzIHRvIHRoZWlyIHVuZGVybHlpbmcgYnVmZmVyIGRhdGEgZm9yIHZlcnRleCBhdHRyaWJ1dGVzIGFuZCBpbmRpY2VzLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBhY2Nlc3NvcnNcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWREZXBlbmRlbmNpZXNPZkFjY2Vzc29ycyhnbHRmSnNvbjogUm5NMikge1xuICAgIC8vIEFjY2Vzc29yXG4gICAgZm9yIChjb25zdCBhY2Nlc3NvciBvZiBnbHRmSnNvbi5hY2Nlc3NvcnMpIHtcbiAgICAgIGlmIChhY2Nlc3Nvci5idWZmZXJWaWV3ICE9IG51bGwpIHtcbiAgICAgICAgYWNjZXNzb3IuYnVmZmVyVmlld09iamVjdCA9IGdsdGZKc29uLmJ1ZmZlclZpZXdzW2FjY2Vzc29yLmJ1ZmZlclZpZXddO1xuICAgICAgfVxuXG4gICAgICBpZiAoSXMuZXhpc3QoYWNjZXNzb3Iuc3BhcnNlKSkge1xuICAgICAgICBjb25zdCBzcGFyc2UgPSBhY2Nlc3Nvci5zcGFyc2U7XG4gICAgICAgIGlmIChJcy5leGlzdChzcGFyc2UpICYmIElzLmV4aXN0KHNwYXJzZS5pbmRpY2VzKSAmJiBJcy5leGlzdChzcGFyc2UudmFsdWVzKSkge1xuICAgICAgICAgIHNwYXJzZS5pbmRpY2VzLmJ1ZmZlclZpZXdPYmplY3QgPSBnbHRmSnNvbi5idWZmZXJWaWV3c1tzcGFyc2UuaW5kaWNlcy5idWZmZXJWaWV3XTtcbiAgICAgICAgICBzcGFyc2UudmFsdWVzLmJ1ZmZlclZpZXdPYmplY3QgPSBnbHRmSnNvbi5idWZmZXJWaWV3c1tzcGFyc2UudmFsdWVzLmJ1ZmZlclZpZXddO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJlc29sdmVzIGRlcGVuZGVuY2llcyBmb3IgZ2xURiBidWZmZXIgdmlld3MgYnkgbGlua2luZyB0aGVtIHRvIHRoZWlyIGJ1ZmZlcnMuXG4gICAqIEVzdGFibGlzaGVzIHRoZSBjb25uZWN0aW9uIGJldHdlZW4gYnVmZmVyIHZpZXdzIGFuZCB0aGUgYWN0dWFsIGJ1ZmZlciBkYXRhLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBidWZmZXIgdmlld3NcbiAgICpcbiAgICogQGludGVybmFsXG4gICAqL1xuICBzdGF0aWMgX2xvYWREZXBlbmRlbmNpZXNPZkJ1ZmZlclZpZXdzKGdsdGZKc29uOiBSbk0yKSB7XG4gICAgLy8gQnVmZmVyVmlld1xuICAgIGZvciAoY29uc3QgYnVmZmVyVmlldyBvZiBnbHRmSnNvbi5idWZmZXJWaWV3cykge1xuICAgICAgaWYgKGJ1ZmZlclZpZXcuYnVmZmVyICE9PSB2b2lkIDApIHtcbiAgICAgICAgYnVmZmVyVmlldy5idWZmZXJPYmplY3QgPSBnbHRmSnNvbi5idWZmZXJzW2J1ZmZlclZpZXcuYnVmZmVyIV07XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIE1lcmdlcyBleHRlbmRlZCBKU09OIGRhdGEgaW50byB0aGUgbWFpbiBnbFRGIEpTT04gc3RydWN0dXJlLlxuICAgKiBTdXBwb3J0cyBBcnJheUJ1ZmZlciwgc3RyaW5nLCBvciBvYmplY3QgZm9ybWF0cyBmb3IgZXh0ZW5kZWQgZGF0YS5cbiAgICpcbiAgICogQHBhcmFtIGdsdGZKc29uIC0gVGhlIG1haW4gZ2xURiBKU09OIHRvIG1lcmdlIGludG9cbiAgICogQHBhcmFtIGV4dGVuZGVkRGF0YSAtIEFkZGl0aW9uYWwgZGF0YSB0byBtZXJnZSAoQXJyYXlCdWZmZXIsIHN0cmluZywgb3Igb2JqZWN0KVxuICAgKlxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHN0YXRpYyBfbWVyZ2VFeHRlbmRlZEpzb24oZ2x0Zkpzb246IFJuTTIsIGV4dGVuZGVkRGF0YTogQXJyYXlCdWZmZXIgfCBzdHJpbmcgfCBvYmplY3QpIHtcbiAgICBsZXQgZXh0ZW5kZWRKc29uID0gbnVsbDtcbiAgICBpZiAoZXh0ZW5kZWREYXRhIGluc3RhbmNlb2YgQXJyYXlCdWZmZXIpIHtcbiAgICAgIGNvbnN0IGV4dGVuZGVkSnNvblN0ciA9IERhdGFVdGlsLmFycmF5QnVmZmVyVG9TdHJpbmcoZXh0ZW5kZWREYXRhKTtcbiAgICAgIGV4dGVuZGVkSnNvbiA9IEpTT04ucGFyc2UoZXh0ZW5kZWRKc29uU3RyKTtcbiAgICB9IGVsc2UgaWYgKHR5cGVvZiBleHRlbmRlZERhdGEgPT09ICdzdHJpbmcnKSB7XG4gICAgICBleHRlbmRlZEpzb24gPSBKU09OLnBhcnNlKGV4dGVuZGVkRGF0YSk7XG4gICAgfSBlbHNlIGlmICh0eXBlb2YgZXh0ZW5kZWREYXRhID09PSAnb2JqZWN0Jykge1xuICAgICAgZXh0ZW5kZWRKc29uID0gZXh0ZW5kZWREYXRhO1xuICAgIH1cblxuICAgIE9iamVjdC5hc3NpZ24oZ2x0Zkpzb24sIGV4dGVuZGVkSnNvbik7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgYWxsIGV4dGVybmFsIHJlc291cmNlcyByZWZlcmVuY2VkIGJ5IHRoZSBnbFRGIGZpbGUgaW5jbHVkaW5nIGJ1ZmZlcnMgYW5kIGltYWdlcy5cbiAgICogSGFuZGxlcyB2YXJpb3VzIFVSSSBmb3JtYXRzIGluY2x1ZGluZyBkYXRhIFVSSXMsIGZpbGUgcmVmZXJlbmNlcywgYW5kIGVtYmVkZGVkIGRhdGEuXG4gICAqIFN1cHBvcnRzIG11bHRpcGxlIGltYWdlIGZvcm1hdHMgaW5jbHVkaW5nIEJhc2lzIFVuaXZlcnNhbCBhbmQgS1RYMiBjb21wcmVzc2lvbi5cbiAgICpcbiAgICogQHBhcmFtIHVpbnQ4QXJyYXlPZkdsYiAtIEJpbmFyeSBkYXRhIGZyb20gR0xCIGZpbGUgKGlmIGFwcGxpY2FibGUpXG4gICAqIEBwYXJhbSBnbHRmSnNvbiAtIFRoZSBnbFRGIEpTT04gZGF0YSBjb250YWluaW5nIHJlc291cmNlIHJlZmVyZW5jZXNcbiAgICogQHBhcmFtIGZpbGVzIC0gQ29sbGVjdGlvbiBvZiBleHRlcm5hbCBmaWxlcyB0byBsb2FkIGZyb21cbiAgICogQHBhcmFtIG9wdGlvbnMgLSBMb2FkaW5nIGNvbmZpZ3VyYXRpb24gb3B0aW9uc1xuICAgKiBAcGFyYW0gYmFzZVBhdGggLSBCYXNlIHBhdGggZm9yIHJlc29sdmluZyByZWxhdGl2ZSBVUklzXG4gICAqIEBwYXJhbSBjYWxsYmFjayAtIE9wdGlvbmFsIHByb2dyZXNzIGNhbGxiYWNrXG4gICAqIEByZXR1cm5zIEEgUHJvbWlzZSB0aGF0IHJlc29sdmVzIHdoZW4gYWxsIHJlc291cmNlcyBhcmUgbG9hZGVkXG4gICAqXG4gICAqIEBpbnRlcm5hbFxuICAgKi9cbiAgc3RhdGljIF9sb2FkUmVzb3VyY2VzKFxuICAgIHVpbnQ4QXJyYXlPZkdsYjogVWludDhBcnJheSxcbiAgICBnbHRmSnNvbjogUm5NMixcbiAgICBmaWxlczogR2x0ZkZpbGVCdWZmZXJzLFxuICAgIF9vcHRpb25zOiBHbHRmTG9hZE9wdGlvbixcbiAgICBiYXNlUGF0aD86IHN0cmluZyxcbiAgICBjYWxsYmFjaz86IFJuUHJvbWlzZUNhbGxiYWNrXG4gICkge1xuICAgIGNvbnN0IHByb21pc2VzVG9Mb2FkUmVzb3VyY2VzOiBSblByb21pc2U8QXJyYXlCdWZmZXIgfCBSbk0ySW1hZ2U+W10gPSBbXTtcblxuICAgIC8vIEJ1ZmZlcnMgQXN5bmMgbG9hZFxuICAgIGxldCBybnBBcnJheUJ1ZmZlcjogUm5Qcm9taXNlPEFycmF5QnVmZmVyPjtcbiAgICBmb3IgKGNvbnN0IHJubTJCdWZmZXIgb2YgZ2x0Zkpzb24uYnVmZmVycykge1xuICAgICAgbGV0IGZpbGVuYW1lID0gJyc7XG4gICAgICBpZiAocm5tMkJ1ZmZlci51cmkpIHtcbiAgICAgICAgY29uc3Qgc3BsaXRVcmkgPSBybm0yQnVmZmVyLnVyaS5zcGxpdCgnLycpO1xuICAgICAgICBmaWxlbmFtZSA9IHNwbGl0VXJpW3NwbGl0VXJpLmxlbmd0aCAtIDFdO1xuICAgICAgfVxuXG4gICAgICBpZiAodHlwZW9mIHJubTJCdWZmZXIudXJpID09PSAndW5kZWZpbmVkJykge1xuICAgICAgICBybnBBcnJheUJ1ZmZlciA9IG5ldyBSblByb21pc2U8QXJyYXlCdWZmZXI+KHJlc29sdmUgPT4ge1xuICAgICAgICAgIHJubTJCdWZmZXIuYnVmZmVyID0gdWludDhBcnJheU9mR2xiO1xuICAgICAgICAgIHJlc29sdmUodWludDhBcnJheU9mR2xiIGFzIHVua25vd24gYXMgQXJyYXlCdWZmZXIpO1xuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSBpZiAocm5tMkJ1ZmZlci51cmkubWF0Y2goL15kYXRhOmFwcGxpY2F0aW9uXFwvKC4qKTtiYXNlNjQsLykpIHtcbiAgICAgICAgcm5wQXJyYXlCdWZmZXIgPSBuZXcgUm5Qcm9taXNlPEFycmF5QnVmZmVyPihyZXNvbHZlID0+IHtcbiAgICAgICAgICBjb25zdCBhcnJheUJ1ZmZlciA9IERhdGFVdGlsLmRhdGFVcmlUb0FycmF5QnVmZmVyKHJubTJCdWZmZXIudXJpISk7XG4gICAgICAgICAgcm5tMkJ1ZmZlci5idWZmZXIgPSBuZXcgVWludDhBcnJheShhcnJheUJ1ZmZlcik7XG4gICAgICAgICAgcmVzb2x2ZShhcnJheUJ1ZmZlcik7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIGlmIChmaWxlcyAmJiB0aGlzLl9fY29udGFpbnNGaWxlTmFtZShmaWxlcywgZmlsZW5hbWUpKSB7XG4gICAgICAgIHJucEFycmF5QnVmZmVyID0gbmV3IFJuUHJvbWlzZTxBcnJheUJ1ZmZlcj4ocmVzb2x2ZSA9PiB7XG4gICAgICAgICAgY29uc3QgZnVsbFBhdGggPSB0aGlzLl9fZ2V0RnVsbFBhdGhPZkZpbGVOYW1lKGZpbGVzLCBmaWxlbmFtZSk7XG4gICAgICAgICAgY29uc3QgYXJyYXlCdWZmZXIgPSBmaWxlc1tmdWxsUGF0aCFdO1xuICAgICAgICAgIHJubTJCdWZmZXIuYnVmZmVyID0gbmV3IFVpbnQ4QXJyYXkoYXJyYXlCdWZmZXIpO1xuICAgICAgICAgIHJlc29sdmUoYXJyYXlCdWZmZXIpO1xuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHJucEFycmF5QnVmZmVyID0gbmV3IFJuUHJvbWlzZTxBcnJheUJ1ZmZlcj4oXG4gICAgICAgICAgRGF0YVV0aWwubG9hZFJlc291cmNlQXN5bmMoXG4gICAgICAgICAgICBiYXNlUGF0aCArIHJubTJCdWZmZXIudXJpLFxuICAgICAgICAgICAgdHJ1ZSxcbiAgICAgICAgICAgIChyZXNvbHZlOiBGdW5jdGlvbiwgcmVzcG9uc2U6IEFycmF5QnVmZmVyKSA9PiB7XG4gICAgICAgICAgICAgIHJubTJCdWZmZXIuYnVmZmVyID0gbmV3IFVpbnQ4QXJyYXkocmVzcG9uc2UpO1xuICAgICAgICAgICAgICByZXNvbHZlKHJlc3BvbnNlKTtcbiAgICAgICAgICAgIH0sXG4gICAgICAgICAgICAocmVqZWN0OiBGdW5jdGlvbiwgZXJyb3I6IG51bWJlcikgPT4ge1xuICAgICAgICAgICAgICByZWplY3QoYEhUVFAgRXJyb3IgU3RhdHVzOiR7ZXJyb3J9YCk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgKVxuICAgICAgICApO1xuICAgICAgfVxuICAgICAgcm5tMkJ1ZmZlci5idWZmZXJQcm9taXNlID0gcm5wQXJyYXlCdWZmZXI7XG4gICAgICBwcm9taXNlc1RvTG9hZFJlc291cmNlcy5wdXNoKHJucEFycmF5QnVmZmVyKTtcbiAgICB9XG5cbiAgICAvLyBUZXh0dXJlcyBBc3luYyBsb2FkXG4gICAgZm9yIChjb25zdCBybm0ySW1hZ2Ugb2YgZ2x0Zkpzb24uaW1hZ2VzID8/IFtdKSB7XG4gICAgICBpZiAocm5tMkltYWdlLnVyaSA9PSBudWxsKSB7XG4gICAgICAgIGlmIChJcy5leGlzdCh1aW50OEFycmF5T2ZHbGIpKSB7XG4gICAgICAgICAgLy8gR2xiXG4gICAgICAgICAgLy8gTG9hZCBUZXh0dXJlIGZyb20gZ2x0Zkpzb24uYnVmZmVyXG4gICAgICAgICAgY29uc3QgaW1hZ2VVaW50OEFycmF5ID0gRGF0YVV0aWwuY3JlYXRlVWludDhBcnJheUZyb21CdWZmZXJWaWV3SW5mbyhcbiAgICAgICAgICAgIGdsdGZKc29uLFxuICAgICAgICAgICAgcm5tMkltYWdlLmJ1ZmZlclZpZXchLFxuICAgICAgICAgICAgdWludDhBcnJheU9mR2xiXG4gICAgICAgICAgKTtcbiAgICAgICAgICBjb25zdCBpbWFnZVVyaSA9IERhdGFVdGlsLmNyZWF0ZUJsb2JJbWFnZVVyaUZyb21VaW50OEFycmF5KGltYWdlVWludDhBcnJheSwgcm5tMkltYWdlLm1pbWVUeXBlISk7XG4gICAgICAgICAgcHJvbWlzZXNUb0xvYWRSZXNvdXJjZXMucHVzaCh0aGlzLl9fbG9hZEltYWdlVXJpKGltYWdlVXJpLCBybm0ySW1hZ2UsIGZpbGVzKSk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgLy8gZ2xURitiaW5cbiAgICAgICAgICAvLyBMb2FkIFRleHR1cmUgZnJvbSBnbHRmSnNvbi5idWZmZXJcbiAgICAgICAgICBjb25zdCBybm0yQnVmZmVyVmlldyA9IGdsdGZKc29uLmJ1ZmZlclZpZXdzW3JubTJJbWFnZS5idWZmZXJWaWV3IV07XG4gICAgICAgICAgY29uc3QgYnVmZmVySW5mbyA9IHJubTJCdWZmZXJWaWV3LmJ1ZmZlck9iamVjdDtcbiAgICAgICAgICBpZiAoSXMubm90LmV4aXN0KGJ1ZmZlckluZm8pKSB7XG4gICAgICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcignZ2x0ZjJCdWZmZXJWaWV3LmJ1ZmZlck9iamVjdCBub3QgZm91bmQnKTtcbiAgICAgICAgICAgIGNvbnRpbnVlO1xuICAgICAgICAgIH1cblxuICAgICAgICAgIGNvbnN0IGJ1ZmZlclByb21pc2UgPSBidWZmZXJJbmZvLmJ1ZmZlclByb21pc2UgYXMgUm5Qcm9taXNlPEFycmF5QnVmZmVyPjtcblxuICAgICAgICAgIGNvbnN0IGxvYWRJbWFnZUFmdGVyTG9hZGluZ0J1ZmZlciA9IG5ldyBSblByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgICAgICAgICBidWZmZXJQcm9taXNlLnRoZW4oKGFycmF5YnVmZmVyOiBBcnJheUJ1ZmZlcikgPT4ge1xuICAgICAgICAgICAgICBjb25zdCBpbWFnZVVpbnQ4QXJyYXkgPSBEYXRhVXRpbC5jcmVhdGVVaW50OEFycmF5RnJvbUJ1ZmZlclZpZXdJbmZvKFxuICAgICAgICAgICAgICAgIGdsdGZKc29uLFxuICAgICAgICAgICAgICAgIHJubTJJbWFnZS5idWZmZXJWaWV3ISxcbiAgICAgICAgICAgICAgICBhcnJheWJ1ZmZlclxuICAgICAgICAgICAgICApO1xuICAgICAgICAgICAgICBjb25zdCBpbWFnZVVyaSA9IERhdGFVdGlsLmNyZWF0ZUJsb2JJbWFnZVVyaUZyb21VaW50OEFycmF5KGltYWdlVWludDhBcnJheSwgcm5tMkltYWdlLm1pbWVUeXBlISk7XG4gICAgICAgICAgICAgIHRoaXMuX19sb2FkSW1hZ2VVcmkoaW1hZ2VVcmksIHJubTJJbWFnZSwgZmlsZXMpLnRoZW4oKCkgPT4ge1xuICAgICAgICAgICAgICAgIHJlc29sdmUoYXJyYXlidWZmZXIpO1xuICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICAgIH0pIGFzIFJuUHJvbWlzZTxBcnJheUJ1ZmZlcj47XG5cbiAgICAgICAgICBjb25zdCBidWZmZXJQcm9taXNlSW5kZXg6IG51bWJlciA9IHByb21pc2VzVG9Mb2FkUmVzb3VyY2VzLmluZGV4T2YoYnVmZmVyUHJvbWlzZSk7XG4gICAgICAgICAgcHJvbWlzZXNUb0xvYWRSZXNvdXJjZXNbYnVmZmVyUHJvbWlzZUluZGV4XSA9IGxvYWRJbWFnZUFmdGVyTG9hZGluZ0J1ZmZlcjtcbiAgICAgICAgICBidWZmZXJJbmZvLmJ1ZmZlclByb21pc2UgPSBsb2FkSW1hZ2VBZnRlckxvYWRpbmdCdWZmZXI7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIC8vIExvYWQgVGV4dHVyZSBmcm9tIFVSSVxuICAgICAgICBjb25zdCBpbWFnZUZpbGVTdHIgPSBybm0ySW1hZ2UudXJpO1xuICAgICAgICBjb25zdCBzcGxpdFVyaSA9IGltYWdlRmlsZVN0ci5zcGxpdCgnLycpO1xuICAgICAgICBjb25zdCBmaWxlbmFtZSA9IHNwbGl0VXJpW3NwbGl0VXJpLmxlbmd0aCAtIDFdO1xuXG4gICAgICAgIGxldCBpbWFnZVVyaTogc3RyaW5nO1xuICAgICAgICBpZiAoZmlsZXMgJiYgdGhpcy5fX2NvbnRhaW5zRmlsZU5hbWUoZmlsZXMsIGZpbGVuYW1lKSkge1xuICAgICAgICAgIGNvbnN0IGZ1bGxQYXRoID0gdGhpcy5fX2dldEZ1bGxQYXRoT2ZGaWxlTmFtZShmaWxlcywgZmlsZW5hbWUpO1xuICAgICAgICAgIGNvbnN0IGFycmF5QnVmZmVyID0gZmlsZXNbZnVsbFBhdGghXTtcbiAgICAgICAgICBpbWFnZVVyaSA9IERhdGFVdGlsLmNyZWF0ZUJsb2JJbWFnZVVyaUZyb21VaW50OEFycmF5KG5ldyBVaW50OEFycmF5KGFycmF5QnVmZmVyKSwgcm5tMkltYWdlLm1pbWVUeXBlISk7XG4gICAgICAgIH0gZWxzZSBpZiAoaW1hZ2VGaWxlU3RyLm1hdGNoKC9eZGF0YTovKSkge1xuICAgICAgICAgIGltYWdlVXJpID0gaW1hZ2VGaWxlU3RyO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIGltYWdlVXJpID0gYmFzZVBhdGggKyBpbWFnZUZpbGVTdHI7XG4gICAgICAgIH1cblxuICAgICAgICBwcm9taXNlc1RvTG9hZFJlc291cmNlcy5wdXNoKHRoaXMuX19sb2FkSW1hZ2VVcmkoaW1hZ2VVcmksIHJubTJJbWFnZSwgZmlsZXMpKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uIC0gTG9hZCAucm1uIHNoYWRlciBub2RlIGZpbGVzXG4gICAgY29uc3Qgcm1uUHJvbWlzZXMgPSB0aGlzLl9fbG9hZFJob2Rvbml0ZU1hdGVyaWFsc05vZGVSZXNvdXJjZXMoZ2x0Zkpzb24sIGZpbGVzLCBiYXNlUGF0aCk7XG4gICAgZm9yIChjb25zdCBwcm9taXNlIG9mIHJtblByb21pc2VzKSB7XG4gICAgICBwcm9taXNlc1RvTG9hZFJlc291cmNlcy5wdXNoKHByb21pc2UgYXMgUm5Qcm9taXNlPEFycmF5QnVmZmVyIHwgUm5NMkltYWdlPik7XG4gICAgfVxuXG4gICAgcmV0dXJuIFJuUHJvbWlzZS5hbGwocHJvbWlzZXNUb0xvYWRSZXNvdXJjZXMsIGNhbGxiYWNrKS5jYXRjaCgoZXJyOiBhbnkpID0+IHtcbiAgICAgIExvZ2dlci5kZWZhdWx0LmVycm9yKGBQcm9taXNlLmFsbCBlcnJvcjogJHtlcnJ9YCk7XG4gICAgfSk7XG4gIH1cblxuICAvKipcbiAgICogTG9hZHMgLnJtbiBzaGFkZXIgbm9kZSBKU09OIGZpbGVzIGZvciBSSE9ET05JVEVfbWF0ZXJpYWxzX25vZGUgZXh0ZW5zaW9uLlxuICAgKlxuICAgKiBAcGFyYW0gZ2x0Zkpzb24gLSBUaGUgZ2xURiBKU09OIGRhdGEgY29udGFpbmluZyBtYXRlcmlhbHMgd2l0aCB0aGUgZXh0ZW5zaW9uXG4gICAqIEBwYXJhbSBmaWxlcyAtIENvbGxlY3Rpb24gb2YgZXh0ZXJuYWwgZmlsZXMgdGhhdCBtYXkgY29udGFpbiAucm1uIGRhdGFcbiAgICogQHBhcmFtIGJhc2VQYXRoIC0gQmFzZSBwYXRoIGZvciByZXNvbHZpbmcgcmVsYXRpdmUgVVJJc1xuICAgKiBAcmV0dXJucyBBcnJheSBvZiBwcm9taXNlcyB0aGF0IHJlc29sdmUgd2hlbiAucm1uIGZpbGVzIGFyZSBsb2FkZWRcbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2xvYWRSaG9kb25pdGVNYXRlcmlhbHNOb2RlUmVzb3VyY2VzKFxuICAgIGdsdGZKc29uOiBSbk0yLFxuICAgIGZpbGVzOiBHbHRmRmlsZUJ1ZmZlcnMsXG4gICAgYmFzZVBhdGg/OiBzdHJpbmdcbiAgKTogUm5Qcm9taXNlPHVua25vd24+W10ge1xuICAgIGNvbnN0IHByb21pc2VzOiBSblByb21pc2U8dW5rbm93bj5bXSA9IFtdO1xuICAgIGNvbnN0IEVYVEVOU0lPTl9OQU1FID0gJ1JIT0RPTklURV9tYXRlcmlhbHNfbm9kZSc7XG5cbiAgICAvLyBDaGVjayBpZiB0aGUgZXh0ZW5zaW9uIGlzIHVzZWRcbiAgICBpZiAoIWdsdGZKc29uLmV4dGVuc2lvbnNVc2VkPy5pbmNsdWRlcyhFWFRFTlNJT05fTkFNRSkpIHtcbiAgICAgIHJldHVybiBwcm9taXNlcztcbiAgICB9XG5cbiAgICAvLyBQcm9jZXNzIGVhY2ggbWF0ZXJpYWwgd2l0aCB0aGUgZXh0ZW5zaW9uXG4gICAgZm9yIChjb25zdCBtYXRlcmlhbCBvZiBnbHRmSnNvbi5tYXRlcmlhbHMgPz8gW10pIHtcbiAgICAgIGNvbnN0IGV4dGVuc2lvbiA9IG1hdGVyaWFsLmV4dGVuc2lvbnM/LltFWFRFTlNJT05fTkFNRV0gYXMgUm5NMkV4dGVuc2lvblJob2Rvbml0ZU1hdGVyaWFsc05vZGUgfCB1bmRlZmluZWQ7XG4gICAgICBpZiAoIWV4dGVuc2lvbj8udXJpKSB7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuXG4gICAgICBjb25zdCBybW5VcmkgPSBleHRlbnNpb24udXJpO1xuICAgICAgY29uc3Qgc3BsaXRVcmkgPSBybW5Vcmkuc3BsaXQoJy8nKTtcbiAgICAgIGNvbnN0IGZpbGVuYW1lID0gc3BsaXRVcmlbc3BsaXRVcmkubGVuZ3RoIC0gMV07XG5cbiAgICAgIGxldCBsb2FkUHJvbWlzZTogUm5Qcm9taXNlPHVua25vd24+O1xuXG4gICAgICBpZiAocm1uVXJpLm1hdGNoKC9eZGF0YTphcHBsaWNhdGlvblxcL2pzb247YmFzZTY0LC8pKSB7XG4gICAgICAgIC8vIEhhbmRsZSBiYXNlNjQgZW5jb2RlZCBkYXRhIFVSSVxuICAgICAgICBsb2FkUHJvbWlzZSA9IG5ldyBSblByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgICAgICAgY29uc3QganNvblN0ciA9IERhdGFVdGlsLmFycmF5QnVmZmVyVG9TdHJpbmcoRGF0YVV0aWwuZGF0YVVyaVRvQXJyYXlCdWZmZXIocm1uVXJpKSk7XG4gICAgICAgICAgZXh0ZW5zaW9uLnNoYWRlck5vZGVKc29uID0gSlNPTi5wYXJzZShqc29uU3RyKTtcbiAgICAgICAgICByZXNvbHZlKGV4dGVuc2lvbi5zaGFkZXJOb2RlSnNvbik7XG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIGlmIChmaWxlcyAmJiB0aGlzLl9fY29udGFpbnNGaWxlTmFtZShmaWxlcywgZmlsZW5hbWUpKSB7XG4gICAgICAgIC8vIExvYWQgZnJvbSBmaWxlcyBjb2xsZWN0aW9uXG4gICAgICAgIGxvYWRQcm9taXNlID0gbmV3IFJuUHJvbWlzZShyZXNvbHZlID0+IHtcbiAgICAgICAgICBjb25zdCBmdWxsUGF0aCA9IHRoaXMuX19nZXRGdWxsUGF0aE9mRmlsZU5hbWUoZmlsZXMsIGZpbGVuYW1lKTtcbiAgICAgICAgICBjb25zdCBhcnJheUJ1ZmZlciA9IGZpbGVzW2Z1bGxQYXRoIV07XG4gICAgICAgICAgY29uc3QganNvblN0ciA9IERhdGFVdGlsLmFycmF5QnVmZmVyVG9TdHJpbmcoYXJyYXlCdWZmZXIpO1xuICAgICAgICAgIGV4dGVuc2lvbi5zaGFkZXJOb2RlSnNvbiA9IEpTT04ucGFyc2UoanNvblN0cik7XG4gICAgICAgICAgcmVzb2x2ZShleHRlbnNpb24uc2hhZGVyTm9kZUpzb24pO1xuICAgICAgICB9KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIC8vIExvYWQgZnJvbSBVUkxcbiAgICAgICAgY29uc3QgZnVsbFVyaSA9IGJhc2VQYXRoID8gYmFzZVBhdGggKyBybW5VcmkgOiBybW5Vcmk7XG4gICAgICAgIGxvYWRQcm9taXNlID0gbmV3IFJuUHJvbWlzZSgocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XG4gICAgICAgICAgZmV0Y2goZnVsbFVyaSlcbiAgICAgICAgICAgIC50aGVuKHJlc3BvbnNlID0+IHtcbiAgICAgICAgICAgICAgaWYgKCFyZXNwb25zZS5vaykge1xuICAgICAgICAgICAgICAgIHRocm93IG5ldyBFcnJvcihgSFRUUCBFcnJvciBTdGF0dXM6ICR7cmVzcG9uc2Uuc3RhdHVzfWApO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIHJldHVybiByZXNwb25zZS5qc29uKCk7XG4gICAgICAgICAgICB9KVxuICAgICAgICAgICAgLnRoZW4oanNvbiA9PiB7XG4gICAgICAgICAgICAgIGV4dGVuc2lvbi5zaGFkZXJOb2RlSnNvbiA9IGpzb247XG4gICAgICAgICAgICAgIHJlc29sdmUoanNvbik7XG4gICAgICAgICAgICB9KVxuICAgICAgICAgICAgLmNhdGNoKGVycm9yID0+IHtcbiAgICAgICAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYEZhaWxlZCB0byBsb2FkIC5ybW4gZmlsZTogJHtmdWxsVXJpfSwgJHtlcnJvcn1gKTtcbiAgICAgICAgICAgICAgcmVqZWN0KGVycm9yKTtcbiAgICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgcHJvbWlzZXMucHVzaChsb2FkUHJvbWlzZSk7XG4gICAgfVxuXG4gICAgcmV0dXJuIHByb21pc2VzO1xuICB9XG5cbiAgLyoqXG4gICAqIENoZWNrcyBpZiBhIHNwZWNpZmljIGZpbGVuYW1lIGV4aXN0cyBpbiB0aGUgcHJvdmlkZWQgZmlsZXMgY29sbGVjdGlvbi5cbiAgICogQ29tcGFyZXMgb25seSB0aGUgZmlsZW5hbWUgcGFydCwgaWdub3JpbmcgZGlyZWN0b3J5IHBhdGhzLlxuICAgKlxuICAgKiBAcGFyYW0gb3B0aW9uc0ZpbGVzIC0gQ29sbGVjdGlvbiBvZiBmaWxlcyB0byBzZWFyY2ggaW5cbiAgICogQHBhcmFtIGZpbGVuYW1lIC0gVGhlIGZpbGVuYW1lIHRvIHNlYXJjaCBmb3JcbiAgICogQHJldHVybnMgVHJ1ZSBpZiB0aGUgZmlsZW5hbWUgaXMgZm91bmQsIGZhbHNlIG90aGVyd2lzZVxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKiBAaW50ZXJuYWxcbiAgICovXG4gIHByaXZhdGUgc3RhdGljIF9fY29udGFpbnNGaWxlTmFtZShvcHRpb25zRmlsZXM6IHsgW3M6IHN0cmluZ106IEFycmF5QnVmZmVyIH0sIGZpbGVuYW1lOiBzdHJpbmcpIHtcbiAgICBmb3IgKGNvbnN0IGtleSBpbiBvcHRpb25zRmlsZXMpIHtcbiAgICAgIGNvbnN0IHNwbGl0ID0ga2V5LnNwbGl0KCcvJyk7XG4gICAgICBjb25zdCBsYXN0ID0gc3BsaXRbc3BsaXQubGVuZ3RoIC0gMV07XG4gICAgICBpZiAobGFzdCA9PT0gZmlsZW5hbWUpIHtcbiAgICAgICAgcmV0dXJuIHRydWU7XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyB0aGUgZnVsbCBwYXRoIG9mIGEgZmlsZSBieSBpdHMgZmlsZW5hbWUgZnJvbSB0aGUgZmlsZXMgY29sbGVjdGlvbi5cbiAgICogUmV0dXJucyB0aGUgY29tcGxldGUga2V5IChwYXRoKSB0aGF0IGNvcnJlc3BvbmRzIHRvIHRoZSBnaXZlbiBmaWxlbmFtZS5cbiAgICpcbiAgICogQHBhcmFtIG9wdGlvbnNGaWxlcyAtIENvbGxlY3Rpb24gb2YgZmlsZXMgdG8gc2VhcmNoIGluXG4gICAqIEBwYXJhbSBmaWxlbmFtZSAtIFRoZSBmaWxlbmFtZSB0byBmaW5kIHRoZSBmdWxsIHBhdGggZm9yXG4gICAqIEByZXR1cm5zIFRoZSBmdWxsIHBhdGggaWYgZm91bmQsIHVuZGVmaW5lZCBvdGhlcndpc2VcbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2dldEZ1bGxQYXRoT2ZGaWxlTmFtZShvcHRpb25zRmlsZXM6IHsgW3M6IHN0cmluZ106IEFycmF5QnVmZmVyIH0sIGZpbGVuYW1lOiBzdHJpbmcpIHtcbiAgICBmb3IgKGNvbnN0IGtleSBpbiBvcHRpb25zRmlsZXMpIHtcbiAgICAgIGNvbnN0IHNwbGl0ID0ga2V5LnNwbGl0KCcvJyk7XG4gICAgICBjb25zdCBsYXN0ID0gc3BsaXRbc3BsaXQubGVuZ3RoIC0gMV07XG4gICAgICBpZiAobGFzdCA9PT0gZmlsZW5hbWUpIHtcbiAgICAgICAgcmV0dXJuIGtleTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4gdW5kZWZpbmVkO1xuICB9XG5cbiAgLyoqXG4gICAqIExvYWRzIGFuIGltYWdlIGZyb20gYSBVUkkgYW5kIHByb2Nlc3NlcyBpdCBiYXNlZCBvbiB0aGUgaW1hZ2UgZm9ybWF0LlxuICAgKiBTdXBwb3J0cyBzdGFuZGFyZCBpbWFnZXMsIEJhc2lzIFVuaXZlcnNhbCAoLmJhc2lzKSwgYW5kIEtUWDIgY29tcHJlc3NlZCB0ZXh0dXJlcy5cbiAgICogSGFuZGxlcyBib3RoIGRpcmVjdCBVUklzIGFuZCBkYXRhIGVtYmVkZGVkIGluIHRoZSBmaWxlcyBjb2xsZWN0aW9uLlxuICAgKlxuICAgKiBAcGFyYW0gaW1hZ2VVcmkgLSBUaGUgVVJJIG9mIHRoZSBpbWFnZSB0byBsb2FkXG4gICAqIEBwYXJhbSBpbWFnZUpzb24gLSBUaGUgZ2xURiBpbWFnZSBvYmplY3QgdG8gcG9wdWxhdGUgd2l0aCBsb2FkZWQgZGF0YVxuICAgKiBAcGFyYW0gZmlsZXMgLSBDb2xsZWN0aW9uIG9mIGZpbGVzIHRoYXQgbWF5IGNvbnRhaW4gdGhlIGltYWdlIGRhdGFcbiAgICogQHJldHVybnMgQSBQcm9taXNlIHRoYXQgcmVzb2x2ZXMgdG8gdGhlIHBvcHVsYXRlZCBpbWFnZSBvYmplY3RcbiAgICpcbiAgICogQHByaXZhdGVcbiAgICogQGludGVybmFsXG4gICAqL1xuICBwcml2YXRlIHN0YXRpYyBfX2xvYWRJbWFnZVVyaShpbWFnZVVyaTogc3RyaW5nLCBpbWFnZUpzb246IFJuTTJJbWFnZSwgZmlsZXM6IEdsdGZGaWxlQnVmZmVycyk6IFJuUHJvbWlzZTxSbk0ySW1hZ2U+IHtcbiAgICBsZXQgbG9hZEltYWdlUHJvbWlzZTogUm5Qcm9taXNlPFJuTTJJbWFnZT47XG4gICAgaWYgKGltYWdlVXJpLm1hdGNoKC9iYXNpcyQvKSkge1xuICAgICAgLy8gbG9hZCBiYXNpcyBmaWxlIGZyb20gdXJpXG4gICAgICBsb2FkSW1hZ2VQcm9taXNlID0gbmV3IFJuUHJvbWlzZShyZXNvbHZlID0+IHtcbiAgICAgICAgZmV0Y2goaW1hZ2VVcmksIHsgbW9kZTogJ2NvcnMnIH0pLnRoZW4ocmVzcG9uc2UgPT4ge1xuICAgICAgICAgIHJlc3BvbnNlLmFycmF5QnVmZmVyKCkudGhlbihidWZmZXIgPT4ge1xuICAgICAgICAgICAgY29uc3QgdWludDhBcnJheSA9IG5ldyBVaW50OEFycmF5KGJ1ZmZlcik7XG4gICAgICAgICAgICBpbWFnZUpzb24uYmFzaXMgPSB1aW50OEFycmF5O1xuICAgICAgICAgICAgcmVzb2x2ZShpbWFnZUpzb24pO1xuICAgICAgICAgIH0pO1xuICAgICAgICB9KTtcbiAgICAgIH0pO1xuICAgIH0gZWxzZSBpZiAoaW1hZ2VKc29uLnVyaT8ubWF0Y2goL2Jhc2lzJC8pKSB7XG4gICAgICAvLyBmaW5kIGJhc2lzIGZpbGUgZnJvbSBmaWxlcyBvcHRpb25cbiAgICAgIGxvYWRJbWFnZVByb21pc2UgPSBuZXcgUm5Qcm9taXNlKHJlc29sdmUgPT4ge1xuICAgICAgICBpbWFnZUpzb24uYmFzaXMgPSBuZXcgVWludDhBcnJheShmaWxlc1tpbWFnZUpzb24udXJpIV0pO1xuICAgICAgICByZXNvbHZlKGltYWdlSnNvbik7XG4gICAgICB9KTtcbiAgICB9IGVsc2UgaWYgKFxuICAgICAgaW1hZ2VVcmkubWF0Y2goL1xcLmt0eDIkLykgfHxcbiAgICAgIGltYWdlVXJpLm1hdGNoKC9eZGF0YTppbWFnZVxcL2t0eDIvKSB8fFxuICAgICAgKGltYWdlSnNvbi5idWZmZXJWaWV3ICE9IG51bGwgJiYgaW1hZ2VKc29uLm1pbWVUeXBlID09PSAnaW1hZ2Uva3R4MicpXG4gICAgKSB7XG4gICAgICAvLyBsb2FkIGt0eDIgZmlsZSBmcm9tIHVyaShrdHgyIGZpbGUgb3IgZGF0YSB1cmkpIG9yIGJ1ZmZlclZpZXdcbiAgICAgIGxvYWRJbWFnZVByb21pc2UgPSBuZXcgUm5Qcm9taXNlKHJlc29sdmUgPT4ge1xuICAgICAgICBmZXRjaChpbWFnZVVyaSwgeyBtb2RlOiAnY29ycycgfSkudGhlbihyZXNwb25zZSA9PiB7XG4gICAgICAgICAgcmVzcG9uc2UuYXJyYXlCdWZmZXIoKS50aGVuKGJ1ZmZlciA9PiB7XG4gICAgICAgICAgICBjb25zdCB1aW50OEFycmF5ID0gbmV3IFVpbnQ4QXJyYXkoYnVmZmVyKTtcbiAgICAgICAgICAgIGltYWdlSnNvbi5rdHgyID0gdWludDhBcnJheTtcbiAgICAgICAgICAgIHJlc29sdmUoaW1hZ2VKc29uKTtcbiAgICAgICAgICB9KTtcbiAgICAgICAgfSk7XG4gICAgICB9KTtcbiAgICB9IGVsc2UgaWYgKGltYWdlSnNvbi51cmk/Lm1hdGNoKC9rdHgyJC8pKSB7XG4gICAgICAvLyBmaW5kIGt0eDIgZmlsZSBmcm9tIGZpbGVzIG9wdGlvblxuICAgICAgbG9hZEltYWdlUHJvbWlzZSA9IG5ldyBSblByb21pc2UocmVzb2x2ZSA9PiB7XG4gICAgICAgIGltYWdlSnNvbi5rdHgyID0gbmV3IFVpbnQ4QXJyYXkoZmlsZXNbaW1hZ2VKc29uLnVyaSFdKTtcbiAgICAgICAgcmVzb2x2ZShpbWFnZUpzb24pO1xuICAgICAgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIGxvYWRJbWFnZVByb21pc2UgPSBuZXcgUm5Qcm9taXNlKGFzeW5jIHJlc29sdmUgPT4ge1xuICAgICAgICBjb25zdCBpbWFnZSA9IGF3YWl0IERhdGFVdGlsLmNyZWF0ZUltYWdlRnJvbVVyaShpbWFnZVVyaSwgaW1hZ2VKc29uLm1pbWVUeXBlISk7XG4gICAgICAgIGltYWdlLmNyb3NzT3JpZ2luID0gJ0Fub255bW91cyc7XG4gICAgICAgIGltYWdlSnNvbi5pbWFnZSA9IGltYWdlO1xuICAgICAgICByZXNvbHZlKGltYWdlSnNvbik7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICByZXR1cm4gbG9hZEltYWdlUHJvbWlzZTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUdBLFNBQVMsZ0JBQWdCO0FBQ3pCLFNBQVMsVUFBVTtBQUNuQixTQUFTLGNBQWM7QUFDdkIsU0FBUyxxQkFBcUI7QUFDOUIsU0FBUyxLQUFLLFVBQXVCO0FBQ3JDLFNBQVMsaUJBQXlDO0FBUzNDLElBQU0sZ0JBQU4sTUFBb0I7QUFBQSxFQUNqQixjQUFjO0FBQUEsRUFBQztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFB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Q3hEO0FBRUEseUJBQW1CLElBQUksVUFBVSxhQUFXO0FBQzFDLGNBQU0sVUFBVSxFQUFFLE1BQU0sT0FBTyxDQUFDLEVBQUUsS0FBSyxjQUFZO0FBQ2pELG1CQUFTLFlBQVksRUFBRSxLQUFLLFlBQVU7QUFDcEMsa0JBQU0sYUFBYSxJQUFJLFdBQVcsTUFBTTtBQUN4QyxzQkFBVSxPQUFPO0FBQ2pCLG9CQUFRLFNBQVM7QUFBQSxVQUNuQixDQUFDO0FBQUEsUUFDSCxDQUFDO0FBQUEsTUFDSCxDQUFDO0FBQUEsSUFDSCxZQUFXLGVBQVUsUUFBVixtQkFBZSxNQUFNLFVBQVU7QUFFeEMseUJBQW1CLElBQUksVUFBVSxhQUFXO0FBQzFDLGtCQUFVLE9BQU8sSUFBSSxXQUFXLE1BQU0sVUFBVSxHQUFJLENBQUM7QUFDckQsZ0JBQVEsU0FBUztBQUFBLE1BQ25CLENBQUM7QUFBQSxJQUNILE9BQU87QUFDTCx5QkFBbUIsSUFBSSxVQUFVLE9BQU0sWUFBVztBQUNoRCxjQUFNLFFBQVEsTUFBTSxTQUFTLG1CQUFtQixVQUFVLFVBQVUsUUFBUztBQUM3RSxjQUFNLGNBQWM7QUFDcEIsa0JBQVUsUUFBUTtBQUNsQixnQkFBUSxTQUFTO0FBQUEsTUFDbkIsQ0FBQztBQUFBLElBQ0g7QUFFQSxXQUFPO0FBQUEsRUFDVDtBQUNGOyIsCiAgIm5hbWVzIjogWyJfX2NvbnRhaW5zRmlsZU5hbWUiLCAiX19nZXRGdWxsUGF0aE9mRmlsZU5hbWUiLCAiX19sb2FkSW1hZ2VVcmkiLCAiX19sb2FkUmhvZG9uaXRlTWF0ZXJpYWxzTm9kZVJlc291cmNlcyJdCn0K
