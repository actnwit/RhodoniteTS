import type { Config } from '../../foundation/core/Config';
import { AlphaMode } from '../../foundation/definitions/AlphaMode';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import type { Primitive } from '../../foundation/geometry/Primitive';
import type { Material } from '../../foundation/materials/core/Material';
import {
  _isStencilUsed,
  type DepthCompare,
  type StencilState,
} from '../../foundation/materials/core/MaterialRenderState';
import type { Accessor } from '../../foundation/memory/Accessor';
import { Logger } from '../../foundation/misc/Logger';
import { MiscUtil } from '../../foundation/misc/MiscUtil';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { Engine } from '../../foundation/system/Engine';
import type { RenderBuffer } from '../../foundation/textures/RenderBuffer';
import type { WebGPUResourceHandle } from '../../types/CommonTypes';
import { getVertexFormat } from '../buffers/WebGpuVertexBuffers';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import type { WebGpuResource } from '../resources/WebGpuResourceRepository';

type RenderPipelineId = string;

/**
 * What `WebGpuRenderPipelines` needs from the resource repository that owns it.
 */
export interface WebGpuRenderPipelineResources {
  /** The device wrapper, which is set when the repository is given a device. */
  getDeviceWrapper(): WebGpuDeviceWrapper | undefined;
  /** Registers a WebGPU object and returns its resource handle. */
  registerResource(obj: WebGpuResource): WebGPUResourceHandle;
  /** Returns the WebGPU object of a resource handle. */
  getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined;
}

/**
 * Compiles the WGSL shader modules of the materials and creates (and caches) the render pipelines of the
 * draws. A pipeline is keyed by its render state, its pipeline layout and the material state version, so
 * recreating a pipeline does not recreate bind groups and vice versa.
 *
 * Owned by `WebGpuResourceRepository`, which exposes these operations through its public methods.
 */
/**
 * The depth compare of a pipeline. A render pass without the depth test passes every fragment. The depth prepass and
 * the color pass after it compare with `'less-equal'`, so that the color pass passes the depth the prepass wrote;
 * `allowEqualDepth` is given only for the materials drawn in the prepass (`_isDrawnInDepthPrepass`), and any other
 * compare is kept.
 */
export function getDepthCompare(
  materialCompare: DepthCompare,
  isDepthTest: boolean,
  depthOnly: boolean,
  allowEqualDepth: boolean
): GPUCompareFunction {
  if (!isDepthTest) {
    return 'always';
  }
  if (depthOnly || (allowEqualDepth && materialCompare === 'less')) {
    return 'less-equal';
  }
  return materialCompare;
}

/** Whether a depth-stencil format has a stencil aspect. */
export function hasStencilAspect(format: GPUTextureFormat): boolean {
  return format === 'depth24plus-stencil8' || format === 'depth32float-stencil8' || format === 'stencil8';
}

let isStencilWithoutBufferWarned = false;

/**
 * The stencil part of a pipeline's depth-stencil state. A material's stencil applies only on a format with a stencil
 * aspect (WebGPU requires the default stencil state otherwise); elsewhere, and without a depth buffer, it draws as if
 * the test passed, like WebGL without a stencil buffer, and a warning is logged once.
 */
export function getStencilPipelineState(
  stencil: StencilState,
  format: GPUTextureFormat | undefined
): Pick<GPUDepthStencilState, 'stencilFront' | 'stencilBack' | 'stencilReadMask' | 'stencilWriteMask'> | undefined {
  if (!_isStencilUsed(stencil)) {
    return undefined;
  }
  if (format == null || !hasStencilAspect(format)) {
    if (!isStencilWithoutBufferWarned) {
      isStencilWithoutBufferWarned = true;
      const target = format == null ? 'a framebuffer without a depth buffer' : `a '${format}' depth buffer`;
      Logger.default.warn(
        `A material with renderState.stencil is drawn to ${target}, which has no stencil: its stencil is ignored. Create the engine with Engine.init({ stencil: true }) or give the framebuffer a depth-stencil attachment.`
      );
    }
    return undefined;
  }
  const face: GPUStencilFaceState = {
    compare: stencil.compare,
    passOp: stencil.passOp,
    failOp: stencil.failOp,
    depthFailOp: stencil.depthFailOp,
  };
  return {
    stencilFront: face,
    stencilBack: face,
    stencilReadMask: stencil.readMask,
    stencilWriteMask: stencil.writeMask,
  };
}

export class WebGpuRenderPipelines {
  private __resources: WebGpuRenderPipelineResources;
  private __webGpuRenderPipelineMap: Map<RenderPipelineId, GPURenderPipeline> = new Map();
  private __depthOnlyFragmentModule?: GPUShaderModule;

  constructor(resources: WebGpuRenderPipelineResources) {
    this.__resources = resources;
  }

  private get __webGpuDeviceWrapper(): WebGpuDeviceWrapper | undefined {
    return this.__resources.getDeviceWrapper();
  }

  private __registerResource(obj: WebGpuResource): WebGPUResourceHandle {
    return this.__resources.registerResource(obj);
  }

  private __getResource(handle: WebGPUResourceHandle): WebGpuResource | undefined {
    return this.__resources.getResource(handle);
  }

  /**
   * Clears the cached render pipelines.
   */
  clearCache(): void {
    this.__webGpuRenderPipelineMap.clear();
  }

  /**
   * Creates shader modules (vertex and fragment) from shader source code.
   * This method compiles both vertex and fragment shaders and returns their handles.
   *
   * @param params - Configuration object for shader creation
   * @param params.engine - The engine instance for logging
   * @param params.material - The material that will use these shaders
   * @param params.vertexShaderStr - WGSL vertex shader source code
   * @param params.fragmentShaderStr - WGSL fragment shader source code
   * @returns Handle to the shader program containing both modules
   */
  createShaderProgram({
    config,
    engine,
    material,
    vertexShaderStr,
    fragmentShaderStr,
  }: {
    config: Config;
    engine: Engine;
    material: Material;
    vertexShaderStr: string;
    fragmentShaderStr: string;
  }) {
    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const vsModule = gpuDevice.createShaderModule({
      code: vertexShaderStr,
      label: `${material.materialTypeName} vertex shader`,
    });
    if (config.cgApiDebugConsoleOutput) {
      vsModule.getCompilationInfo().then(info => {
        if (info.messages.length > 0) {
          this.__checkShaderCompileStatus(engine, material.materialTypeName, vertexShaderStr, info);
        }
      });
    }
    const fsModule = gpuDevice.createShaderModule({
      code: fragmentShaderStr,
      label: `${material.materialTypeName} fragment shader`,
    });
    if (config.cgApiDebugConsoleOutput) {
      fsModule.getCompilationInfo().then(info => {
        if (info.messages.length > 0) {
          this.__checkShaderCompileStatus(engine, material.materialTypeName, fragmentShaderStr, info);
        }
      });
    }

    const modules = {
      vsModule,
      fsModule,
    };
    const modulesHandle = this.__registerResource(modules);

    return modulesHandle;
  }

  /**
   * Checks and logs shader compilation status and error messages.
   * This method provides detailed debugging information when shader compilation fails.
   *
   * @param engine - The engine instance for logging
   * @param materialTypeName - Name of the material type for debugging
   * @param shaderText - The shader source code that was compiled
   * @param info - WebGPU compilation info containing messages and errors
   * @returns True if compilation was successful, false otherwise
   */
  private __checkShaderCompileStatus(
    engine: Engine,
    materialTypeName: string,
    shaderText: string,
    info: GPUCompilationInfo
  ): boolean {
    engine.logger.info(`MaterialTypeName: ${materialTypeName}`);
    const lineNumberedShaderText = MiscUtil.addLineNumberToCode(shaderText);
    engine.logger.info(lineNumberedShaderText);
    let isOk = true;
    for (let i = 0; i < info.messages.length; i++) {
      engine.logger.info(info.messages[i].message);
      isOk = false;
    }

    return isOk;
  }

  getOrCreateRenderPipeline(
    renderPipelineId: string,
    pipelineLayoutKey: string,
    pipelineLayout: GPUPipelineLayout,
    primitive: Primitive,
    material: Material,
    renderPass: RenderPass,
    zWrite: boolean,
    options: { depthOnly?: boolean; allowEqualDepth?: boolean } = {}
  ): [GPURenderPipeline, boolean] {
    const depthOnly = options.depthOnly ?? false;
    const allowEqualDepth = options.allowEqualDepth ?? false;
    const renderState = material.renderState;
    // Resolved here, so that the key holds them: the render pass is in the key by its identity only, and its
    // isDepthTest can change while the pass is reused.
    const depthWriteEnabled = depthOnly ? true : zWrite && renderState.depthWrite;
    const depthCompare = getDepthCompare(renderState.depthCompare, renderPass.isDepthTest, depthOnly, allowEqualDepth);
    // The key holds everything the pipeline is made of: the shader program (a new program gets a new handle), the
    // material's render state keys, the primitive and render pass parts (renderPipelineId), the pipeline layout and
    // the depth state. Pipelines are independent of bind group objects and only depend on their layouts, which are
    // shared by every bind group with the same layout. Materials with the same key share the pipeline.
    const shaderProgramUid = material.getShaderProgramUid(primitive);
    const pipelineKey = `${renderPipelineId}|${shaderProgramUid}|${material._renderStateKey}|${material._stencilKeyId}|${pipelineLayoutKey}|${
      depthOnly ? 'depthOnly' : 'color'
    }|${depthWriteEnabled ? 'write' : 'noWrite'}|${depthCompare}`;
    const cachedPipeline = this.__webGpuRenderPipelineMap.get(pipelineKey);
    if (cachedPipeline != null) {
      return [cachedPipeline, false];
    }

    // const width = this.__webGpuDeviceWrapper!.canvas.width;
    // const height = this.__webGpuDeviceWrapper!.canvas.height;
    // const backBufferTextureSize = GlobalDataRepository.getInstance().getValue(
    //   ShaderSemantics.BackBufferTextureSize,
    //   0
    // ) as Vector2;
    // backBufferTextureSize._v[0] = width;
    // backBufferTextureSize._v[1] = height;

    const gpuDevice = this.__webGpuDeviceWrapper!.gpuDevice;
    const presentationFormat = navigator.gpu.getPreferredCanvasFormat();

    const modules = this.__getResource(shaderProgramUid) as {
      vsModule: GPUShaderModule;
      fsModule: GPUShaderModule;
    };

    if (modules != null) {
      new Error('Shader Modules is not found');
    }

    const gpuVertexBufferLayouts: GPUVertexBufferLayout[] = [];
    if (!renderPass.isBufferLessRenderingMode()) {
      gpuVertexBufferLayouts.push({
        stepMode: 'instance',
        attributes: [
          {
            shaderLocation: VertexAttribute.Instance.getAttributeSlot(),
            offset: 0,
            format: 'uint32x4',
          },
        ],
        arrayStride: 4 * 4,
      });
    }
    primitive.attributeAccessors.forEach((accessor: Accessor, i: number) => {
      const slotIdx = VertexAttribute.toAttributeSlotFromJoinedString(primitive.attributeSemantics[i]);
      const attribute = {
        shaderLocation: slotIdx,
        offset: 0,
        format: getVertexFormat(accessor),
      };
      gpuVertexBufferLayouts.push({
        stepMode: 'vertex',
        arrayStride: primitive.attributeAccessors[i].actualByteStride,
        attributes: [attribute],
      });
    });

    let blend: GPUBlendState | undefined;
    if (material.isBlend()) {
      if (material.alphaMode === AlphaMode.Blend) {
        const { blendColor, blendAlpha } = renderState;
        blend = {
          color: {
            srcFactor: blendColor.srcFactor.webgpu as GPUBlendFactor,
            dstFactor: blendColor.dstFactor.webgpu as GPUBlendFactor,
            operation: blendColor.operation.webgpu as GPUBlendOperation,
          },
          alpha: {
            srcFactor: blendAlpha.srcFactor.webgpu as GPUBlendFactor,
            dstFactor: blendAlpha.dstFactor.webgpu as GPUBlendFactor,
            operation: blendAlpha.operation.webgpu as GPUBlendOperation,
          },
        };
      }
    }

    const mode = renderPass.isBufferLessRenderingMode()
      ? renderPass._primitiveModeForBufferLessRendering
      : primitive.primitiveMode;
    const topology = mode.getWebGPUTypeStr();
    let stripIndexFormat;
    if (primitive.hasIndices() && (topology === 'triangle-strip' || topology === 'line-strip')) {
      stripIndexFormat = primitive.getIndexBitSize();
    }
    const framebuffer = renderPass.getFramebuffer();
    let targets: GPUColorTargetState[] = [
      {
        // @location(0) in fragment shader
        format: presentationFormat,
        blend,
        writeMask: this.setColorWriteMask(material),
      },
    ];
    // The canvas and WebXR draw with the system depth buffer.
    let depthStencilFormat: GPUTextureFormat | undefined = this.__webGpuDeviceWrapper!.systemDepthFormat;
    if (framebuffer != null) {
      targets = [];
      for (let colorAttachment of framebuffer.colorAttachments) {
        const texture = this.__getResource(colorAttachment._textureResourceUid) as GPUTexture;
        targets.push({
          format: texture.format,
          blend,
          writeMask: this.setColorWriteMask(material),
        });
      }
      if (framebuffer.depthAttachment != null) {
        const depthTexture = this.__getResource(framebuffer.depthAttachment._textureResourceUid) as GPUTexture;
        depthStencilFormat = depthTexture.format;
      } else {
        depthStencilFormat = undefined;
      }
    }

    // The depth prepass draws no material that uses the stencil (_isDrawnInDepthPrepass).
    const stencilState = depthOnly ? undefined : getStencilPipelineState(renderState.stencil, depthStencilFormat);
    const pipeline = gpuDevice.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: modules.vsModule,
        entryPoint: 'main',
        buffers: gpuVertexBufferLayouts,
      },
      fragment: {
        module: depthOnly ? this.__getDepthOnlyFragmentModule() : modules.fsModule,
        entryPoint: 'main',
        targets: depthOnly ? targets.map(target => ({ format: target.format, writeMask: 0 })) : targets,
      },
      primitive: {
        topology: topology as GPUPrimitiveTopology,
        stripIndexFormat: stripIndexFormat,
        frontFace: renderState.frontFace,
        cullMode: renderState.cullMode,
      },
      depthStencil:
        depthStencilFormat == null
          ? undefined
          : {
              depthWriteEnabled,
              depthCompare,
              format: depthStencilFormat,
              ...stencilState,
            },
      multisample: {
        count:
          renderPass.getResolveFramebuffer() != null
            ? (renderPass.getFramebuffer()!.colorAttachments[0] as RenderBuffer).sampleCount
            : 1,
      },
    });

    this.__webGpuRenderPipelineMap.set(pipelineKey, pipeline);

    return [pipeline, true];
  }

  private __getDepthOnlyFragmentModule(): GPUShaderModule {
    if (this.__depthOnlyFragmentModule == null) {
      this.__depthOnlyFragmentModule = this.__webGpuDeviceWrapper!.gpuDevice.createShaderModule({
        label: 'DepthPrepass',
        code: '@fragment\nfn main() {}\n',
      });
    }
    return this.__depthOnlyFragmentModule;
  }

  setColorWriteMask(material: Material): GPUColorWriteFlags {
    const mask = material.renderState.colorWriteMask;
    let flags = 0;
    if (mask[0]) {
      flags |= 0x01;
    }
    if (mask[1]) {
      flags |= 0x02;
    }
    if (mask[2]) {
      flags |= 0x04;
    }
    if (mask[3]) {
      flags |= 0x08;
    }
    return flags;
  }
}
