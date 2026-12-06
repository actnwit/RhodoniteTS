import { afterEach, describe, expect, test, vi } from 'vitest';
import { VertexAttribute } from '../../foundation/definitions/VertexAttribute';
import { CGAPIResourceRepository } from '../../foundation/renderer/CGAPIResourceRepository';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import type { WebGLResource } from '../resources/WebGLResourceRepository';
import { WebGLShaderPrograms } from './WebGLShaderPrograms';

const GL = {
  VERTEX_SHADER: 0x8b31,
  FRAGMENT_SHADER: 0x8b30,
  COMPILE_STATUS: 0x8b81,
  LINK_STATUS: 0x8b82,
  MAX_VERTEX_ATTRIBS: 0x8869,
};

/** Creates the module over a fake WebGL context that records its calls. */
function setup({ compileStatus = true, linkStatus = true, contextLost = false, maxVertexAttribs = 16 } = {}) {
  const calls: { method: string; args: unknown[] }[] = [];
  let nextObject = 0;
  const gl = new Proxy(
    {
      ...GL,
      createShader: (type: number) => {
        const shader = { id: `shader#${++nextObject}`, type };
        calls.push({ method: 'createShader', args: [type, shader] });
        return shader;
      },
      createProgram: () => {
        const program = { id: `program#${++nextObject}` };
        calls.push({ method: 'createProgram', args: [program] });
        return program;
      },
      getParameter: (parameter: number) => (parameter === GL.MAX_VERTEX_ATTRIBS ? maxVertexAttribs : null),
      getShaderParameter: (...args: unknown[]) => {
        calls.push({ method: 'getShaderParameter', args });
        return compileStatus;
      },
      getProgramParameter: (...args: unknown[]) => {
        calls.push({ method: 'getProgramParameter', args });
        return linkStatus;
      },
      isContextLost: () => contextLost,
      getShaderInfoLog: () => 'compile log',
      getProgramInfoLog: () => 'link log',
    } as Record<string, unknown>,
    {
      get: (target, property: string) =>
        property in target
          ? target[property]
          : (...args: unknown[]) => {
              calls.push({ method: property, args });
            },
    }
  );
  const glw = {
    getRawContext: () => gl,
    getMaxConventionUniformBlocks: () => 2,
    getAlignedMaxUniformBlockSize: () => 64,
  } as unknown as WebGLContextWrapper;

  let nextHandle = 0;
  const registerResource = vi.fn((_resource: WebGLResource) => ++nextHandle);
  const shaderPrograms = new WebGLShaderPrograms({
    getContextWrapper: () => glw,
    registerResource,
  });
  const methods = (name: string) => calls.filter(call => call.method === name);
  const engine = { logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } };
  const material = { materialTypeName: 'TestMaterial' };
  return { shaderPrograms, calls, methods, registerResource, engine, material };
}

const create = (
  context: ReturnType<typeof setup>,
  {
    debug = false,
    attributeNames = ['a_position'],
    attributeSemantics = [VertexAttribute.Position],
    onError,
  }: {
    debug?: boolean;
    attributeNames?: string[];
    attributeSemantics?: any[];
    onError?: (message: string) => void;
  } = {}
) =>
  context.shaderPrograms.createShaderProgram({
    config: { cgApiDebugConsoleOutput: debug } as any,
    engine: context.engine as any,
    material: context.material as any,
    primitive: {} as any,
    vertexShaderStr: 'vertex source',
    fragmentShaderStr: 'fragment source',
    attributeNames,
    attributeSemantics,
    onError,
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WebGLShaderPrograms.createShaderProgram', () => {
  test('compiles, links and registers a program without checking in release mode', () => {
    const context = setup();

    const handle = create(context);

    expect(handle).toBe(1);
    expect(context.registerResource).toHaveBeenCalledTimes(1);
    expect(context.methods('compileShader')).toHaveLength(2);
    expect(context.methods('linkProgram')).toHaveLength(1);
    // The debug status checks are skipped in release mode.
    expect(context.methods('getShaderParameter')).toHaveLength(0);
    expect(context.methods('getProgramParameter')).toHaveLength(0);
    // The temporary shaders are deleted after linking.
    expect(context.methods('deleteShader')).toHaveLength(2);
  });

  test('sets up the program state and the Spector rebuild callback', () => {
    const context = setup();

    create(context);

    const program = context.registerResource.mock.calls[0][0] as any;
    expect(program._engine).toBe(context.engine);
    expect(program._materialTypeName).toBe('TestMaterial');
    expect(program._shaderSemanticsInfoMap).toBeInstanceOf(Map);
    expect(program._material.deref()).toBe(context.material);
    expect(typeof program.__SPECTOR_rebuildProgram).toBe('function');
  });

  test('binds the attribute locations, skipping slots past MAX_VERTEX_ATTRIBS', () => {
    const context = setup();
    create(context);

    const bound = context.methods('bindAttribLocation').map(call => call.args.slice(1));
    expect(bound).toContainEqual([VertexAttribute.Position.getAttributeSlot(), 'a_position']);
    expect(bound).toContainEqual([VertexAttribute.Instance.getAttributeSlot(), 'a_instanceBase']);
    expect(bound).toContainEqual([VertexAttribute.Instance.getAttributeSlot(), 'a_instanceIds']);
    expect(bound).toContainEqual([VertexAttribute.MaterialSid.getAttributeSlot(), 'a_materialSid']);

    // A context with fewer attribute slots binds none of them.
    const limited = setup({ maxVertexAttribs: 0 });
    create(limited);
    expect(limited.methods('bindAttribLocation')).toHaveLength(0);
  });

  test('checks the compile and link status in debug mode', () => {
    const context = setup();

    const handle = create(context, { debug: true });

    expect(handle).toBe(1);
    expect(context.methods('getShaderParameter')).toHaveLength(2);
    expect(context.methods('getProgramParameter')).toHaveLength(1);
    expect(context.engine.logger.error).not.toHaveBeenCalled();
  });

  test('reports a compile error and returns an invalid handle', () => {
    const context = setup({ compileStatus: false });
    const onError = vi.fn();

    const handle = create(context, { debug: true, onError });

    expect(handle).toBe(CGAPIResourceRepository.InvalidCGAPIResourceUid);
    expect(onError).toHaveBeenCalledWith('compile log');
    expect(context.registerResource).not.toHaveBeenCalled();
  });

  test('logs a link error and returns an invalid handle', () => {
    const context = setup({ linkStatus: false });

    const handle = create(context, { debug: true });

    expect(handle).toBe(CGAPIResourceRepository.InvalidCGAPIResourceUid);
    expect(context.engine.logger.error).toHaveBeenCalledWith(expect.stringContaining('link log'));
    expect(context.registerResource).not.toHaveBeenCalled();
  });

  test('ignores a compile error when the context is lost', () => {
    const context = setup({ compileStatus: false, contextLost: true });

    const handle = create(context, { debug: true });

    expect(handle).toBe(1);
  });
});

describe('WebGLShaderPrograms GLSL helpers', () => {
  test('builds the render target output declarations', () => {
    const { shaderPrograms } = setup();

    expect(shaderPrograms.getGlslRenderTargetBeginString(2)).toBe(
      'layout(location = 0) out vec4 rt0;layout(location = 1) out vec4 rt1;'
    );
  });

  test('builds the shared data UBO declarations and its fetch function', () => {
    const { shaderPrograms } = setup();

    expect(shaderPrograms.getGlslDataUBOVec4SizeString()).toBe('const int dataUBOVec4Size = 4;');
    const text = shaderPrograms.getGlslDataUBODefinitionString();
    expect(text).toContain('uniform Vec4Block0');
    expect(text).toContain('uniform Vec4Block1');
    expect(text).toContain('vec4 fetchVec4FromVec4Block(int vec4Idx)');
    expect(text).toContain('else if (vec4Idx < dataUBOVec4Size * 2)');
  });
});
