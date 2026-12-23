import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AlphaMode } from '../../foundation/definitions/AlphaMode';
import { ComponentType } from '../../foundation/definitions/ComponentType';
import { CompositionType } from '../../foundation/definitions/CompositionType';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { MaterialRenderState, type StencilState } from '../../foundation/materials/core/MaterialRenderState';
import { Logger } from '../../foundation/misc/Logger';
import type { WebGpuDeviceWrapper } from '../context/WebGpuDeviceWrapper';
import { getDepthCompare, WebGpuRenderPipelines } from './WebGpuRenderPipelines';

/** The stencil state of a material that does not use the stencil. */
const DEFAULT_STENCIL = new MaterialRenderState({ _onRenderStateChanged() {} }).stencil;

/** Creates the module over a fake device that records the shader module and pipeline creation. */
function setup({
  messages = [] as { message: string }[],
  systemDepthFormat = 'depth32float' as GPUTextureFormat,
} = {}) {
  let next = 0;
  const device = {
    createShaderModule: vi.fn((desc: any) => ({
      id: `module#${++next}`,
      desc,
      getCompilationInfo: vi.fn(async () => ({ messages })),
    })),
    createRenderPipeline: vi.fn((desc: any) => ({ id: `pipeline#${++next}`, desc })),
  };
  const resources = new Map<number, any>();
  let nextHandle = 0;
  const registerResource = vi.fn((obj: any) => {
    resources.set(++nextHandle, obj);
    return nextHandle;
  });
  const pipelines = new WebGpuRenderPipelines({
    getDeviceWrapper: () => ({ gpuDevice: device, systemDepthFormat }) as unknown as WebGpuDeviceWrapper,
    registerResource,
    getResource: handle => resources.get(handle),
  });
  const engine = { logger: { info: vi.fn(), error: vi.fn() } };
  return { pipelines, device, resources, registerResource, engine };
}

const material = ({
  colorWriteMask = [true, true, true, true] as readonly boolean[],
  renderStateKey = 1,
  shaderProgramUid = 5,
  depthCompare = 'less',
  depthWrite = true,
  stencil = DEFAULT_STENCIL as StencilState,
  stencilKeyId = 0,
} = {}) =>
  ({
    materialTypeName: 'TestMaterial',
    getShaderProgramUid: () => shaderProgramUid,
    isBlend: () => false,
    alphaMode: AlphaMode.Opaque,
    renderState: { frontFace: 'ccw', cullMode: 'none', colorWriteMask, depthCompare, depthWrite, stencil },
    _renderStateKey: renderStateKey,
    _stencilKeyId: stencilKeyId,
  }) as any;

const primitive = () =>
  ({
    attributeAccessors: [
      {
        componentType: ComponentType.Float,
        compositionType: CompositionType.Vec3,
        normalized: false,
        actualByteStride: 12,
      },
    ],
    attributeSemantics: [VertexAttribute.Position.XYZ],
    hasIndices: () => false,
    primitiveMode: { getWebGPUTypeStr: () => 'triangle-list' },
  }) as any;

const renderPass = ({ bufferLess = true, framebuffer = null as any, depthTest = true } = {}) =>
  ({
    isBufferLessRenderingMode: () => bufferLess,
    _primitiveModeForBufferLessRendering: { getWebGPUTypeStr: () => 'triangle-list' },
    getFramebuffer: () => framebuffer,
    getResolveFramebuffer: () => null,
    isDepthTest: depthTest,
  }) as any;

/** Registers the shader modules that material.getShaderProgramUid(5) refers to. */
const addShaderModules = (resources: Map<number, any>) => {
  const modules = { vsModule: { id: 'vs' }, fsModule: { id: 'fs' } };
  resources.set(5, modules);
  return modules;
};

const createPipeline = (
  context: ReturnType<typeof setup>,
  options: { material?: any; renderPass?: any; depthOnly?: boolean; allowEqualDepth?: boolean } = {}
) =>
  context.pipelines.getOrCreateRenderPipeline(
    'pipelineId',
    'layoutKey',
    { id: 'pipelineLayout' } as any,
    primitive(),
    options.material ?? material(),
    options.renderPass ?? renderPass(),
    true,
    { depthOnly: options.depthOnly, allowEqualDepth: options.allowEqualDepth }
  );

beforeEach(() => {
  vi.stubGlobal('navigator', { gpu: { getPreferredCanvasFormat: () => 'bgra8unorm' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('WebGpuRenderPipelines.createShaderProgram', () => {
  test('creates the vertex and fragment modules and registers them', () => {
    const context = setup();

    const handle = context.pipelines.createShaderProgram({
      config: { cgApiDebugConsoleOutput: false } as any,
      engine: context.engine as any,
      material: material() as any,
      vertexShaderStr: 'vertex source',
      fragmentShaderStr: 'fragment source',
    });

    expect(handle).toBe(1);
    expect(context.device.createShaderModule.mock.calls.map(call => call[0])).toEqual([
      { code: 'vertex source', label: 'TestMaterial vertex shader' },
      { code: 'fragment source', label: 'TestMaterial fragment shader' },
    ]);
    expect(context.resources.get(1)).toEqual({
      vsModule: context.device.createShaderModule.mock.results[0].value,
      fsModule: context.device.createShaderModule.mock.results[1].value,
    });
  });

  test('logs the compilation messages in debug mode', async () => {
    const context = setup({ messages: [{ message: 'a warning' }] });

    context.pipelines.createShaderProgram({
      config: { cgApiDebugConsoleOutput: true } as any,
      engine: context.engine as any,
      material: material() as any,
      vertexShaderStr: 'vertex source',
      fragmentShaderStr: 'fragment source',
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    // Both the vertex and the fragment module are checked.
    for (const result of context.device.createShaderModule.mock.results) {
      expect(result.value.getCompilationInfo).toHaveBeenCalledTimes(1);
    }
    expect(context.engine.logger.info).toHaveBeenCalledWith('MaterialTypeName: TestMaterial');
    expect(context.engine.logger.info).toHaveBeenCalledWith('a warning');
  });
});

describe('WebGpuRenderPipelines.getOrCreateRenderPipeline', () => {
  test('builds the pipeline descriptor for a buffer-less draw', () => {
    const context = setup();
    const modules = addShaderModules(context.resources);

    const [pipeline, created] = createPipeline(context);

    expect(created).toBe(true);
    expect(context.device.createRenderPipeline).toHaveBeenCalledWith(
      expect.objectContaining({
        layout: { id: 'pipelineLayout' },
        vertex: {
          module: modules.vsModule,
          entryPoint: 'main',
          buffers: [
            {
              stepMode: 'vertex',
              arrayStride: 12,
              attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
            },
          ],
        },
        fragment: {
          module: modules.fsModule,
          entryPoint: 'main',
          targets: [{ format: 'bgra8unorm', blend: undefined, writeMask: 0b1111 }],
        },
        primitive: expect.objectContaining({ topology: 'triangle-list', cullMode: 'none' }),
        depthStencil: { depthWriteEnabled: true, depthCompare: 'less', format: 'depth32float' },
        multisample: { count: 1 },
      })
    );
    expect(pipeline).toBe(context.device.createRenderPipeline.mock.results[0].value);
  });

  test('caches the pipeline per render state key and shader program, shared by materials', () => {
    const context = setup();
    addShaderModules(context.resources);
    context.resources.set(6, { vsModule: { id: 'vs6' }, fsModule: { id: 'fs6' } });

    const [first, firstCreated] = createPipeline(context, { material: material() });
    // Another material with the same render state and shader program shares the pipeline.
    const [second, secondCreated] = createPipeline(context, { material: material() });
    const [third, thirdCreated] = createPipeline(context, { material: material({ renderStateKey: 2 }) });
    const [fourth, fourthCreated] = createPipeline(context, { material: material({ shaderProgramUid: 6 }) });
    // The stencil has a key of its own.
    const [sixth, sixthCreated] = createPipeline(context, { material: material({ stencilKeyId: 1 }) });
    // Back to the first state: the cached pipeline is still there.
    const [fifth, fifthCreated] = createPipeline(context, { material: material() });

    expect(firstCreated).toBe(true);
    expect(secondCreated).toBe(false);
    expect(second).toBe(first);
    expect(thirdCreated).toBe(true);
    expect(third).not.toBe(first);
    expect(fourthCreated).toBe(true);
    expect(fourth).not.toBe(first);
    expect(fifthCreated).toBe(false);
    expect(fifth).toBe(first);
    expect(sixthCreated).toBe(true);
    expect(sixth).not.toBe(first);
    expect(context.device.createRenderPipeline).toHaveBeenCalledTimes(4);
  });

  test('uses the depth-only fragment module and masks the color writes with depthOnly', () => {
    const context = setup();
    addShaderModules(context.resources);

    createPipeline(context, { depthOnly: true, allowEqualDepth: true });

    const desc = context.device.createRenderPipeline.mock.calls[0][0] as any;
    const depthOnlyModule = context.device.createShaderModule.mock.calls.at(-1)![0] as any;
    expect(depthOnlyModule).toEqual({ label: 'DepthPrepass', code: '@fragment\nfn main() {}\n' });
    expect(desc.fragment.module).toBe(context.device.createShaderModule.mock.results.at(-1)!.value);
    expect(desc.fragment.targets).toEqual([{ format: 'bgra8unorm', writeMask: 0 }]);
    expect(desc.depthStencil).toEqual({ depthWriteEnabled: true, depthCompare: 'less-equal', format: 'depth32float' });
  });

  test("applies the material's depth compare and depth write", () => {
    const context = setup();
    addShaderModules(context.resources);

    createPipeline(context, { material: material({ depthCompare: 'greater-equal', depthWrite: false }) });
    // The render pass without the depth test has the last word.
    createPipeline(context, {
      material: material({ renderStateKey: 2, depthCompare: 'greater-equal' }),
      renderPass: renderPass({ depthTest: false }),
    });

    const [withMaterialState, withoutDepthTest] = context.device.createRenderPipeline.mock.calls.map(
      call => (call[0] as any).depthStencil
    );
    expect(withMaterialState).toEqual({
      depthWriteEnabled: false,
      depthCompare: 'greater-equal',
      format: 'depth32float',
    });
    expect(withoutDepthTest.depthCompare).toBe('always');
  });

  test('creates another pipeline when the depth test of a reused render pass changes', () => {
    const context = setup();
    addShaderModules(context.resources);
    // The same render pass object (one renderPipelineId), without depth writes, so zWrite stays false.
    const pass = renderPass();
    const never = material({ depthCompare: 'never' });
    const create = () =>
      context.pipelines.getOrCreateRenderPipeline(
        'pipelineId',
        'layoutKey',
        { id: 'pipelineLayout' } as any,
        primitive(),
        never,
        pass,
        false
      );

    const [withTest] = create();
    pass.isDepthTest = false;
    const [withoutTest, created] = create();
    pass.isDepthTest = true;
    const [withTestAgain, createdAgain] = create();

    expect(created).toBe(true);
    expect(withoutTest).not.toBe(withTest);
    expect((withoutTest as any).desc.depthStencil.depthCompare).toBe('always');
    expect(createdAgain).toBe(false);
    expect(withTestAgain).toBe(withTest);
    expect((withTest as any).desc.depthStencil.depthCompare).toBe('never');
  });

  test("applies the material's color write mask to the canvas target", () => {
    const context = setup();
    addShaderModules(context.resources);

    createPipeline(context, { material: material({ colorWriteMask: [false, true, true, false] }) });

    const desc = context.device.createRenderPipeline.mock.calls[0][0] as any;
    expect(desc.fragment.targets).toEqual([{ format: 'bgra8unorm', blend: undefined, writeMask: 0b0110 }]);
  });

  test('takes the target and depth formats from the framebuffer', () => {
    const context = setup();
    addShaderModules(context.resources);
    context.resources.set(7, { format: 'rgba8unorm' });
    context.resources.set(8, { format: 'depth24plus' });
    const framebuffer = {
      colorAttachments: [{ _textureResourceUid: 7 }],
      depthAttachment: { _textureResourceUid: 8 },
    };

    createPipeline(context, {
      material: material({ colorWriteMask: [true, false, true, true] }),
      renderPass: renderPass({ framebuffer }),
    });

    const desc = context.device.createRenderPipeline.mock.calls[0][0] as any;
    expect(desc.fragment.targets).toEqual([{ format: 'rgba8unorm', blend: undefined, writeMask: 0b1101 }]);
    expect(desc.depthStencil.format).toBe('depth24plus');
  });

  test("applies the material's stencil to both faces where the depth buffer has a stencil", () => {
    const context = setup({ systemDepthFormat: 'depth24plus-stencil8' });
    addShaderModules(context.resources);
    const state = new MaterialRenderState({ _onRenderStateChanged() {} });
    state.stencil = { compare: 'equal', passOp: 'increment-wrap', readMask: 3, writeMask: 0x0f };

    createPipeline(context, { material: material({ stencil: state.stencil }) });
    // The depth prepass draws no material with stencil, and its pipelines have none.
    createPipeline(context, { material: material({ stencil: state.stencil }), depthOnly: true });

    const [color, depthOnly] = context.device.createRenderPipeline.mock.calls.map(
      call => (call[0] as any).depthStencil
    );
    const face = { compare: 'equal', passOp: 'increment-wrap', failOp: 'keep', depthFailOp: 'keep' };
    expect(color).toEqual({
      depthWriteEnabled: true,
      depthCompare: 'less',
      format: 'depth24plus-stencil8',
      stencilFront: face,
      stencilBack: face,
      stencilReadMask: 3,
      stencilWriteMask: 0x0f,
    });
    expect(depthOnly).toEqual({ depthWriteEnabled: true, depthCompare: 'less-equal', format: 'depth24plus-stencil8' });
  });

  test('leaves the stencil out where there is no depth buffer or it has no stencil, with one warning', () => {
    const context = setup();
    addShaderModules(context.resources);
    context.resources.set(7, { format: 'rgba8unorm' });
    const warn = vi.spyOn(Logger.default, 'warn').mockImplementation(() => {});
    const state = new MaterialRenderState({ _onRenderStateChanged() {} });
    state.stencil = { passOp: 'replace' };
    const stencilWarnings = () =>
      warn.mock.calls.filter(([message]) => String(message).includes('renderState.stencil')).length;

    // Drawn first, so that the warning (logged once) comes from the framebuffer without a depth buffer.
    createPipeline(context, {
      material: material({ renderStateKey: 4, stencil: state.stencil }),
      renderPass: renderPass({ framebuffer: { colorAttachments: [{ _textureResourceUid: 7 }] } }),
    });
    expect(context.device.createRenderPipeline.mock.calls[0][0].depthStencil).toBeUndefined();
    expect(stencilWarnings()).toBe(1);
    context.device.createRenderPipeline.mockClear();

    createPipeline(context, { material: material({ stencil: state.stencil }) });
    createPipeline(context, { material: material({ renderStateKey: 3, stencil: state.stencil }) });

    for (const call of context.device.createRenderPipeline.mock.calls) {
      expect((call[0] as any).depthStencil).toEqual({
        depthWriteEnabled: true,
        depthCompare: 'less',
        format: 'depth32float',
      });
    }
    expect(stencilWarnings()).toBe(1);
  });
});

describe('WebGpuRenderPipelines.setColorWriteMask', () => {
  test('turns the color write mask into GPU flags', () => {
    const context = setup();

    expect(context.pipelines.setColorWriteMask(material({ colorWriteMask: [true, true, true, true] }))).toBe(15);
    expect(context.pipelines.setColorWriteMask(material({ colorWriteMask: [true, false, true, false] }))).toBe(5);
  });
});

describe('WebGpuRenderPipelines.clearCache', () => {
  test('drops the cached pipelines', () => {
    const context = setup();
    addShaderModules(context.resources);
    createPipeline(context);

    context.pipelines.clearCache();
    createPipeline(context);

    expect(context.device.createRenderPipeline).toHaveBeenCalledTimes(2);
  });
});

describe('getDepthCompare', () => {
  test('passes every fragment without the depth test', () => {
    expect(getDepthCompare('greater', false, false, false)).toBe('always');
    expect(getDepthCompare('less', false, true, true)).toBe('always');
  });

  test('compares with less-equal in the depth prepass and for a less material in the color pass after it', () => {
    expect(getDepthCompare('less', true, true, false)).toBe('less-equal');
    expect(getDepthCompare('less', true, false, true)).toBe('less-equal');
    expect(getDepthCompare('less-equal', true, false, true)).toBe('less-equal');
  });

  test("keeps any other material's compare, after the prepass too", () => {
    expect(getDepthCompare('less', true, false, false)).toBe('less');
    expect(getDepthCompare('greater', true, false, true)).toBe('greater');
    expect(getDepthCompare('always', true, false, true)).toBe('always');
    expect(getDepthCompare('equal', true, false, false)).toBe('equal');
  });
});
