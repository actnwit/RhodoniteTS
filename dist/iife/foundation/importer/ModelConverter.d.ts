import type { RnM2, RnM2Accessor, RnM2Image, RnM2SparseIndices, RnM2TextureInfo, RnM2TextureSampler } from '../../types/RnM2';
import type { ShaderSemanticsName } from '../definitions/ShaderSemantics';
import type { TextureColorSpace } from '../definitions/TextureColorSpace';
import type { ISceneGraphEntity } from '../helpers/EntityHelper';
import type { Material } from '../materials/core/Material';
import type { Accessor } from '../memory/Accessor';
import { Buffer } from '../memory/Buffer';
import type { Engine } from '../system/Engine';
import { Sampler } from '../textures/Sampler';
import { Texture } from '../textures/Texture';
/**
 * A converter class from glTF2 model to Rhodonite Native data
 */
export declare class ModelConverter {
    private constructor();
    /**
     * Generates a group entity for the glTF model
     * @param gltfModel - The glTF model data
     * @returns A scene graph entity configured as a group
     */
    private static __generateGroupEntity;
    /**
     * Adds source type and version tags to an entity based on the glTF model
     * @param entity - The entity to add tags to
     * @param gltfModel - The glTF model containing asset information
     */
    private static addTags;
    /**
     * Generates a mesh entity for the glTF model
     * @param engine - The engine instance
     * @param gltfModel - The glTF model data
     * @returns A mesh entity with appropriate tags
     */
    private static __generateMeshEntity;
    /**
     * Generates a camera entity for the glTF model
     * @param engine - The engine instance
     * @param gltfModel - The glTF model data
     * @returns A camera entity with appropriate tags
     */
    private static __generateCameraEntity;
    /**
     * Generates a light entity for the glTF model
     * @param engine - The engine instance
     * @param gltfModel - The glTF model data
     * @returns A light entity with appropriate tags
     */
    private static __generateLightEntity;
    /**
     * Sets up materials from the glTF model
     * @param gltfModel - The glTF model data
     * @param rnTextures - Array of Rhodonite textures
     * @param rnSamplers - Array of Rhodonite samplers
     * @returns Array of configured Rhodonite materials
     */
    private static __setupMaterials;
    /**
     * Loads the MToon material implementations only when the model actually uses VRM materials.
     * This keeps the MToon material contents and shaders out of plain glTF applications.
     *
     * @param gltfModel - The glTF model data to inspect
     * @internal
     */
    private static __preloadMToonMaterialSupport;
    /**
     * Loads the raymarching component only when a node uses the RHODONITE_raymarching extension.
     *
     * @param gltfModel - The glTF model data to inspect
     * @internal
     */
    static preloadRaymarchingSupport(gltfModel: RnM2): Promise<void>;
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
    private static __preloadSheenLutTexture;
    /**
     * Sets up textures from the glTF model asynchronously
     * @param gltfModel - The glTF model data
     * @returns Promise resolving to array of Rhodonite textures
     */
    private static __setupTextures;
    /**
     * The schema of the material type that {@link __generateAppropriateMaterial} creates for a glTF material and binds
     * its glTF textures with: `PbrUber`, or `MToon1` for a `VRMC_materials_mtoon` material. Undefined with a loader
     * extension (its hooks may replace the materials or sample the textures as they like, and `isNeededToUseThisMaterial`
     * is evaluated only when the materials are created, so it is not called here), a default material helper, VRM 0.x
     * (its MToon textures are classified by `Vrm0xImporter`), a node-based material or a glTF 1 material.
     */
    private static __materialSchemaOf;
    /**
     * Creates samplers from the glTF model
     * @param engine - The engine instance
     * @param gltfModel - The glTF model data
     * @returns Array of Rhodonite samplers
     */
    private static __createSamplers;
    /**
     * Converts a glTF model to Rhodonite objects synchronously (without texture loading)
     * @param gltfModel - The glTF model data to convert
     * @returns The root group entity containing the converted scene
     */
    static convertToRhodoniteObjectSimple(engine: Engine, gltfModel: RnM2): ISceneGraphEntity;
    /**
     * Converts a glTF model to Rhodonite objects asynchronously (with full texture loading)
     * @param gltfModel - The glTF model data to convert
     * @returns Promise resolving to the root group entity containing the converted scene
     */
    static convertToRhodoniteObject(engine: Engine, gltfModel: RnM2): Promise<ISceneGraphEntity>;
    /**
     * Creates Rhodonite buffers from glTF buffer data
     * @param gltfModel - The glTF model containing buffer data
     * @returns Array of Rhodonite Buffer objects
     */
    private static __createRnBuffer;
    /**
     * Sets up transform properties for entities from glTF node data
     * @param gltfModel - The glTF model data
     * @param groups - Array of scene graph entities to apply transforms to
     */
    static _setupTransform(gltfModel: RnM2, groups: ISceneGraphEntity[]): void;
    /**
     * Sets up the hierarchy relationships between entities based on glTF node structure
     * @param gltfModel - The glTF model data
     * @param rnEntities - Array of Rhodonite entities to organize in hierarchy
     */
    static _setupHierarchy(gltfModel: RnM2, rnEntities: ISceneGraphEntity[]): void;
    private static __setupNodeVisibility;
    private static __applyNodeVisibility;
    private static __getNodeVisibility;
    /**
     * Sets up animation data from glTF animations
     * @param gltfModel - The glTF model data
     * @param rnEntities - Array of Rhodonite entities
     * @param rnBuffers - Array of Rhodonite buffers
     * @param rootGroup - The root group entity
     * @param rnMaterials - Array of Rhodonite materials
     * @internal
     */
    static _setupAnimation(engine: Engine, gltfModel: RnM2, rnEntities: ISceneGraphEntity[], rnBuffers: Buffer[], rootGroup: ISceneGraphEntity, rnMaterials: Material[]): void;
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
    private static __setPointerAnimation;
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
    private static __setPointerAnimationCameras;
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
    private static __setPointerAnimationLights;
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
    private static __setPointerAnimationNodes;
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
    private static __setPointerAnimationMaterials;
    /**
     * Returns the parameter a KHR_animation_pointer animates in a material.
     * @param material - The material
     * @param pointer - The pointer relative to the material, e.g. `/pbrMetallicRoughness/baseColorFactor`
     * @returns The parameter name, or undefined when the pointer targets a property that cannot be animated
     */
    private static __getAnimatedMaterialParamName;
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
    private static __setNormalAnimation;
    /**
     * Sets up skeletal animation and joint hierarchies from glTF skin data
     * @param gltfModel - The glTF model data
     * @param rnEntities - Array of Rhodonite entities
     * @param rnBuffers - Array of Rhodonite buffers
     */
    static _setupSkeleton(engine: Engine, gltfModel: RnM2, rnEntities: ISceneGraphEntity[], rnBuffers: Buffer[]): void;
    /**
     * Returns the lowest common ancestor of the given joints in the scene graph.
     * glTF's `skin.skeleton` is optional; when it is omitted, the common root of the
     * joints is the root of the skin's joint hierarchy.
     */
    private static __getCommonAncestorOfJoints;
    /**
     * Generates smooth vertex normals for primitives that have no NORMAL attribute.
     * glTF requires implementations to calculate normals when they are absent; without
     * them lit materials receive a zero normal and shade incorrectly (black or NaN).
     */
    private static __generateNormalsIfMissing;
    /**
     * Sets up all objects (meshes, cameras, lights, groups) from glTF nodes
     * @param gltfModel - The glTF model data
     * @param rnBuffers - Array of Rhodonite buffers
     * @param rnMaterials - Array of Rhodonite materials
     * @param rnTextures - Array of Rhodonite textures
     * @param rnSamplers - Array of Rhodonite samplers
     * @returns Object containing arrays of entities and entities by name
     */
    private static __setupObjects;
    /**
     * Checks if a node has morphing (blend shape) capabilities
     * @param node - The glTF node to check
     * @param gltfModel - The glTF model data
     * @returns True if the node supports morphing
     */
    private static __isMorphing;
    /**
     * Sets up a light entity from glTF light data
     * @param light - The glTF light data
     * @param gltfModel - The glTF model data
     * @returns Configured light entity
     */
    private static __setupLight;
    /**
     * Returns the ambient light stored in the Rhodonite extras of a node by Gltf2Exporter, if any.
     * KHR_lights_punctual has no ambient light type, so ambient lights are stored there.
     * @param node - The glTF node
     */
    private static __getAmbientLightExtras;
    /**
     * Creates an ambient light entity from the Rhodonite extras of a node.
     * @param engine - The engine instance
     * @param ambientLight - The ambient light data stored by Gltf2Exporter
     * @param gltfModel - The glTF model
     */
    private static __setupAmbientLight;
    /**
     * Applies the ambient light data stored by Gltf2Exporter to a LightComponent.
     * @param lightComponent - The component to configure
     * @param ambientLight - The ambient light data
     */
    private static __configureAmbientLightComponent;
    /**
     * Applies glTF light data to a LightComponent. This is used for nodes that contain only a
     * light and for nodes that contain both a camera and a light.
     * @param lightComponent - The component to configure
     * @param light - The glTF light data
     */
    private static __configureLightComponent;
    /**
     * Sets up a camera entity from glTF camera data
     * @param camera - The glTF camera data
     * @param gltfModel - The glTF model data
     * @returns Configured camera entity
     */
    private static __setupCamera;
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
    private static __setupMesh;
    /**
     * Sets sparse accessor data by applying sparse indices and values to the base accessor
     * @param accessor - The glTF accessor with sparse data
     * @param rnAccessor - The Rhodonite accessor to modify
     */
    static setSparseAccessor(accessor: RnM2Accessor, rnAccessor: Accessor): void;
    /**
     * Sets up VRM 1.0 material properties
     * @param gltfModel - The glTF model data
     * @param materialJson - The material JSON data
     * @param rnLoaderOptions - Loader options
     * @returns Configured material or undefined if not VRM 1.0
     */
    private static __setVRM1Material;
    /**
     * Sets MToon texture parameters for VRM materials
     * @param textures - Array of textures
     * @param materialProperties - VRM material properties
     * @param material - The material to configure
     * @param samplers - Array of samplers
     */
    private static setMToonTextures;
    /**
     * Sets up VRM 0.x material properties
     * @param gltfModel - The glTF model data
     * @param materialJson - The material JSON data
     * @param rnLoaderOptions - Loader options
     * @returns Configured material or undefined if not VRM 0.x
     */
    private static __setVRM0xMaterial;
    /**
     * Generates an appropriate material based on glTF material data and loader options
     * @param engine - The engine instance
     * @param gltfModel - The glTF model data
     * @param rnTextures - Array of loaded Rhodonite textures
     * @param rnSamplers - Array of loaded Rhodonite samplers
     * @param materialJson - The material JSON data (optional)
     * @returns Generated material
     */
    private static __generateAppropriateMaterial;
    /**
     * Determines if lighting should be enabled for a material
     * @param gltfModel - The glTF model data
     * @param materialJson - The material JSON data (optional)
     * @returns True if lighting should be enabled
     */
    private static __isLighting;
    /**
     * Determines if tangent attributes should be used for a primitive
     * @param gltfModel - The glTF model data
     * @param primitive - The glTF primitive data
     * @returns True if tangent attributes should be used
     */
    private static __useTangentAttribute;
    private static __useNormalTexture;
    private static __makeOutputSrgb;
    private static __setupMaterial;
    private static setParametersToMaterial;
    static _createSampler(engine: Engine, sampler: RnM2TextureSampler): Sampler;
    static _createTexture(engine: Engine, image: RnM2Image, gltfModel: RnM2, { autoDetectTransparency, colorSpace, }?: {
        autoDetectTransparency?: boolean;
        colorSpace?: TextureColorSpace;
    }): Promise<Texture>;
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
    static getRaymarchingMaterialTextureAssignments(gltfModel: RnM2): {
        semantic: string;
        textureIndex: number;
        samplerIndex?: number;
    }[];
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
    static getRaymarchingComponentTextureAssignments(gltfModel: RnM2): {
        nodeIndex: number;
        semantic: string;
        textureIndex: number;
        samplerIndex?: number;
    }[];
    /**
     * Filters a semantic to texture-index map down to assignments whose texture and image exist.
     *
     * @param gltfModel - The imported glTF model
     * @param textures - The extension's texture map
     */
    private static __getValidRaymarchingTextureAssignments;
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
    static createRaymarchingMaterialTextures(engine: Engine, gltfModel: RnM2): Promise<Map<string, {
        texture: Texture;
        sampler?: Sampler;
    }>>;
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
    static createRaymarchingComponentTextures(engine: Engine, gltfModel: RnM2): Promise<Map<number, Map<string, {
        texture: Texture;
        sampler?: Sampler;
    }>>>;
    /**
     * Creates one Rhodonite texture (and sampler) from a glTF texture index.
     *
     * @param engine - The engine instance
     * @param gltfModel - The imported glTF model
     * @param textureIndex - The glTF texture index
     * @param samplerIndex - The glTF sampler index of the texture
     * @returns The created texture and sampler, or null when creation fails
     */
    private static __createRaymarchingTexture;
    private static __needResizeToPowerOfTwoOnWebGl1;
    private static __sizeIsPowerOfTwo;
    private static __needParameterInitialization;
    private static _checkRnGltfLoaderOptionsExist;
    private static __rewrapWithTypedArray;
    static _checkBytesPerComponent(accessor: RnM2Accessor | RnM2SparseIndices): number;
    static _checkComponentNumber(accessor: RnM2Accessor): number;
    static _checkDataViewMethod(accessor: RnM2Accessor | RnM2SparseIndices): string;
    static _isSystemLittleEndian(): boolean;
    static _readBinaryFromAccessorAndSetItToAccessorExtras(engine: Engine, accessor: RnM2Accessor, rnBuffers?: Buffer[]): Float32Array;
    /**
     * normalize values of TypedArray to Float32Array
     * See: the last part of 3.11.Animation at https://www.khronos.org/registry/glTF/specs/2.0/glTF-2.0.html#animations
     * @param dataViewMethod
     * @param numberArray
     * @returns
     */
    private static __normalizeTypedArrayToFloat32Array;
    private static __addOffsetToIndices;
    /**
     * Take a Rn.Accessor from the Rn.Buffer
     *  from the information of the Gltf2Buffer, Gltf2BufferView, and Gltf2Accessor.
     * @param accessor
     * @param rnBuffer
     * @returns
     */
    private static __getRnAccessor;
    /**
     * Take a Rn.BufferView and a Rn.Accessor from the Rn.Buffer
     *  from the information of the Gltf2Buffer, Gltf2BufferView, and Gltf2Accessor.
     * @param accessor
     * @param rnBuffer
     * @returns
     */
    private static __getRnBufferViewAndRnAccessor;
    private static __copyRnAccessorAndBufferViewForMorphData;
    private static __takeRnBufferViewAndRnAccessorForDraco;
    private static __getRnBufferView;
    private static __getGeometryFromDracoBuffer;
    static __getIndicesFromDraco(draco: any, decoder: any, dracoGeometry: any, triangleStripDrawMode: boolean): Uint32Array<ArrayBufferLike> | undefined;
    private static __decodeDraco;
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
    static _setupTextureTransform(textureJson: RnM2TextureInfo, rnMaterial: Material, textureTransformScaleShaderSemantic: ShaderSemanticsName, textureTransformOffsetShaderSemantic: ShaderSemanticsName, textureTransformRotationShaderSemantic: ShaderSemanticsName): void;
    private static __createBufferForDecompressedData;
}
