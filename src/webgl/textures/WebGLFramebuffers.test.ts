import { describe, expect, test } from 'vitest';
import { RenderBufferTarget } from '../../foundation/definitions/RenderBufferTarget';
import { TextureFormat } from '../../foundation/definitions/TextureFormat';
import type { FrameBuffer } from '../../foundation/renderer/FrameBuffer';
import type { RenderPass } from '../../foundation/renderer/RenderPass';
import type { IRenderable } from '../../foundation/textures/IRenderable';
import { RenderBuffer } from '../../foundation/textures/RenderBuffer';
import { RenderTargetTexture } from '../../foundation/textures/RenderTargetTexture';
import { RenderTargetTexture2DArray } from '../../foundation/textures/RenderTargetTexture2DArray';
import { RenderTargetTextureCube } from '../../foundation/textures/RenderTargetTextureCube';
import type { WebGLContextWrapper } from '../context/WebGLContextWrapper';
import { WebGLFramebuffers } from './WebGLFramebuffers';

const GL = {
  FRAMEBUFFER: 0x8d40,
  DRAW_FRAMEBUFFER: 0x8ca9,
  RENDERBUFFER: 0x8d41,
  TEXTURE_2D: 0x0de1,
  TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515,
  RGBA16F: 0x881a,
  COLOR_ATTACHMENT0: 0x8ce0,
  DEPTH_ATTACHMENT: 0x8d00,
  STENCIL_ATTACHMENT: 0x8d20,
  DEPTH_STENCIL_ATTACHMENT: 0x821a,
};

const name = (o: unknown) => (o != null && typeof o === 'object' && 'id' in o ? (o as { id: string }).id : o);

/**
 * A WebGL2 context, a context wrapper and a multiview extension that record their calls; WebGL objects are shown by
 * their ids. Resources are registered from handle 0, as the repository does.
 */
function setup({ multiview = 'none' as 'none' | 'multisampled' | 'plain', withContext = true } = {}) {
  const calls: unknown[][] = [];
  let next = 0;
  const create = (kind: string) => () => {
    const obj = { id: `${kind}#${++next}` };
    calls.push([`create${kind}`, obj.id]);
    return obj;
  };
  const gl = new Proxy(
    {
      ...GL,
      createFramebuffer: create('Framebuffer'),
      createRenderbuffer: create('Renderbuffer'),
      createTexture: create('Texture'),
    } as Record<string, unknown>,
    {
      get: (target, property: string) =>
        property in target ? target[property] : (...args: unknown[]) => calls.push([property, ...args.map(name)]),
    }
  );
  const webgl2ExtMLTVIEW =
    multiview === 'none'
      ? undefined
      : {
          is_multisample: multiview === 'multisampled',
          framebufferTextureMultiviewOVR: (...args: unknown[]) =>
            calls.push(['framebufferTextureMultiviewOVR', ...args.map(name)]),
          framebufferTextureMultisampleMultiviewOVR: (...args: unknown[]) =>
            calls.push(['framebufferTextureMultisampleMultiviewOVR', ...args.map(name)]),
        };
  const glw = {
    getRawContext: () => gl,
    getRawContextAsWebGL2: () => gl,
    webgl2ExtMLTVIEW,
    colorAttachment: (index: number) => GL.COLOR_ATTACHMENT0 + index,
    drawBuffers: (targets: { index: number }[]) => calls.push(['drawBuffers', targets.map(target => target.index)]),
  } as unknown as WebGLContextWrapper;
  const resources = new Map<number, unknown>();
  let counter = -1;
  const framebuffers = new WebGLFramebuffers({
    getContextWrapper: () => (withContext ? glw : undefined),
    registerResource: obj => {
      resources.set(++counter, obj);
      return counter;
    },
    getWebGLResource: handle => (resources.get(handle) ?? null) as any,
    deleteWebGLResource: handle => {
      resources.delete(handle);
    },
  });
  /** Registers a texture as if a texture class had created it, and returns its handle. */
  const registerTexture = () => {
    resources.set(++counter, { id: `Texture#${++next}` });
    return counter;
  };
  return { framebuffers, calls, resources, registerTexture };
}

/** A renderable of the given class without running its constructor, so that no engine is needed. */
function renderable<T>(cls: abstract new (...args: any[]) => T, textureResourceUid: number, arrayLength = 0): T {
  const obj = Object.create(cls.prototype);
  Object.defineProperty(obj, '_textureResourceUid', { value: textureResourceUid });
  if ((cls as unknown) === (RenderTargetTexture2DArray as unknown)) {
    Object.defineProperty(obj, 'arrayLength', { value: arrayLength });
  }
  return obj;
}

const framebufferOf = (handle: number) => ({ framebufferUID: handle, cgApiResourceUid: handle }) as FrameBuffer;

/** The calls between binding and unbinding the framebuffer, checking that both happen. */
function attachCalls(calls: unknown[][]) {
  expect(calls[0]).toEqual(['bindFramebuffer', GL.FRAMEBUFFER, 'Framebuffer#1']);
  expect(calls[calls.length - 1]).toEqual(['bindFramebuffer', GL.FRAMEBUFFER, null]);
  return calls.slice(1, -1);
}

describe('WebGLFramebuffers framebuffers and renderbuffers', () => {
  test('createFrameBufferObject registers a new framebuffer', () => {
    const { framebuffers, calls, resources } = setup();

    expect(framebuffers.createFrameBufferObject()).toBe(0);
    expect(name(resources.get(0))).toBe('Framebuffer#1');
    expect(calls).toEqual([['createFramebuffer', 'Framebuffer#1']]);
  });

  test.each([
    [false, ['renderbufferStorage', GL.RENDERBUFFER, GL.RGBA16F, 64, 32]],
    [true, ['renderbufferStorageMultisample', GL.RENDERBUFFER, 8, GL.RGBA16F, 64, 32]],
  ])('createRenderBuffer with MSAA %s allocates the storage and unbinds the renderbuffer', (isMSAA, storage) => {
    const { framebuffers, calls, resources } = setup();

    const handle = framebuffers.createRenderBuffer(64, 32, TextureFormat.RGBA16F, isMSAA, 8);

    expect(name(resources.get(handle))).toBe('Renderbuffer#1');
    expect(calls).toEqual([
      ['createRenderbuffer', 'Renderbuffer#1'],
      ['bindRenderbuffer', GL.RENDERBUFFER, 'Renderbuffer#1'],
      storage,
      ['bindRenderbuffer', GL.RENDERBUFFER, null],
    ]);
  });

  test('deleteFrameBufferObject and deleteRenderBuffer delete the object and forget the handle, once', () => {
    const { framebuffers, calls, resources } = setup();
    const fbo = framebuffers.createFrameBufferObject();
    const renderBuffer = framebuffers.createRenderBuffer(4, 4, TextureFormat.RGBA8, false, 1);
    calls.length = 0;

    framebuffers.deleteFrameBufferObject(fbo);
    framebuffers.deleteRenderBuffer(renderBuffer);
    framebuffers.deleteFrameBufferObject(fbo);
    framebuffers.deleteRenderBuffer(renderBuffer);

    expect(calls).toEqual([
      ['deleteFramebuffer', 'Framebuffer#1'],
      ['deleteRenderbuffer', 'Renderbuffer#2'],
    ]);
    expect(resources.size).toBe(0);
  });

  test('bindFramebuffer binds the framebuffer, or the default framebuffer', () => {
    const { framebuffers, calls } = setup();
    const fbo = framebuffers.createFrameBufferObject();
    calls.length = 0;

    framebuffers.bindFramebuffer(framebufferOf(fbo));
    framebuffers.bindFramebuffer();

    expect(calls).toEqual([
      ['bindFramebuffer', GL.FRAMEBUFFER, 'Framebuffer#1'],
      ['bindFramebuffer', GL.FRAMEBUFFER, null],
    ]);
  });

  test('setDrawTargets uses the render pass targets, then the framebuffer targets, then the back buffer', () => {
    const { framebuffers, calls } = setup();
    const passWith = (framebuffer: unknown, targets: unknown) =>
      ({ getFramebuffer: () => framebuffer, getRenderTargetColorAttachments: () => targets }) as unknown as RenderPass;
    const framebuffer = { colorAttachmentsRenderBufferTargets: [RenderBufferTarget.ColorAttachment0] };

    framebuffers.setDrawTargets(passWith(framebuffer, [RenderBufferTarget.None, RenderBufferTarget.ColorAttachment1]));
    framebuffers.setDrawTargets(passWith(framebuffer, undefined));
    framebuffers.setDrawTargets(passWith(undefined, undefined));

    expect(calls).toEqual([
      ['drawBuffers', [RenderBufferTarget.None.index, RenderBufferTarget.ColorAttachment1.index]],
      ['drawBuffers', [RenderBufferTarget.ColorAttachment0.index]],
      ['drawBuffers', [RenderBufferTarget.Back.index]],
    ]);
  });

  test('throws when no context has been added', () => {
    const { framebuffers } = setup({ withContext: false });

    expect(() => framebuffers.createFrameBufferObject()).toThrow('No WebGLRenderingContext set as Default.');
  });
});

describe('WebGLFramebuffers attachments', () => {
  test.each([
    ['attachColorBufferToFrameBufferObject', GL.COLOR_ATTACHMENT0 + 2],
    ['attachDepthBufferToFrameBufferObject', GL.DEPTH_ATTACHMENT],
    ['attachStencilBufferToFrameBufferObject', GL.STENCIL_ATTACHMENT],
    ['attachDepthStencilBufferToFrameBufferObject', GL.DEPTH_STENCIL_ATTACHMENT],
  ] as const)('%s attaches mip level 0 of a texture, or a renderbuffer, to %i', (method, attachment) => {
    const { framebuffers, calls, registerTexture } = setup();
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const texture = renderable(RenderTargetTexture, registerTexture());
    const renderBuffer = renderable(RenderBuffer, framebuffers.createRenderBuffer(4, 4, TextureFormat.RGBA8, false, 1));
    const attach = (target: IRenderable) =>
      method === 'attachColorBufferToFrameBufferObject'
        ? framebuffers.attachColorBufferToFrameBufferObject(framebuffer, 2, target)
        : framebuffers[method](framebuffer, target);

    calls.length = 0;
    attach(texture);
    expect(attachCalls(calls)).toEqual([
      ['framebufferTexture2D', GL.FRAMEBUFFER, attachment, GL.TEXTURE_2D, 'Texture#2', 0],
    ]);

    calls.length = 0;
    attach(renderBuffer);
    expect(attachCalls(calls)).toEqual([
      ['framebufferRenderbuffer', GL.FRAMEBUFFER, attachment, GL.RENDERBUFFER, 'Renderbuffer#3'],
    ]);

    expect(texture.fbo).toBe(framebuffer);
    expect(renderBuffer.fbo).toBe(framebuffer);
  });

  test.each([
    [TextureFormat.Depth24Stencil8, GL.DEPTH_STENCIL_ATTACHMENT],
    [TextureFormat.Depth32FStencil8, GL.DEPTH_STENCIL_ATTACHMENT],
    [TextureFormat.Depth32F, GL.DEPTH_ATTACHMENT],
  ] as const)('attachDepthBufferToFrameBufferObject attaches a %s depth buffer to %i', (format, attachment) => {
    const { framebuffers, calls, registerTexture } = setup();
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const texture = renderable(RenderTargetTexture, registerTexture());
    const renderBuffer = renderable(RenderBuffer, framebuffers.createRenderBuffer(4, 4, format, false, 1));
    // The internal formats the renderables were created with.
    Object.defineProperty(texture, '__internalFormat', { value: format });
    Object.defineProperty(renderBuffer, '__internalFormat', { value: format });

    calls.length = 0;
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, texture);
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, renderBuffer);
    expect(calls.filter(call => call[0] !== 'bindFramebuffer').map(call => call[2])).toEqual([attachment, attachment]);
  });

  test('a depth-only depth buffer detaches the stencil the depth-stencil one before it attached, and only that one', () => {
    const { framebuffers, calls, registerTexture } = setup();
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const depthStencil = renderable(RenderTargetTexture, registerTexture());
    Object.defineProperty(depthStencil, '__internalFormat', { value: TextureFormat.Depth24Stencil8 });
    const depth = renderable(RenderTargetTexture, registerTexture());
    Object.defineProperty(depth, '__internalFormat', { value: TextureFormat.Depth32F });
    const stencil = renderable(
      RenderBuffer,
      framebuffers.createRenderBuffer(4, 4, TextureFormat.Depth24Stencil8, false, 1)
    );
    const attachments = () =>
      calls.filter(call => call[0] !== 'bindFramebuffer').map(call => [call[0], call[2], call[4]]);

    calls.length = 0;
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, depthStencil);
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, depth);
    // Once only: the stencil is detached already.
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, depth);
    expect(attachments()).toEqual([
      ['framebufferTexture2D', GL.DEPTH_STENCIL_ATTACHMENT, 'Texture#2'],
      ['framebufferTexture2D', GL.DEPTH_ATTACHMENT, 'Texture#3'],
      ['framebufferRenderbuffer', GL.STENCIL_ATTACHMENT, null],
      ['framebufferTexture2D', GL.DEPTH_ATTACHMENT, 'Texture#3'],
    ]);

    // A stencil attachment set after the depth-stencil buffer is the framebuffer's own: it stays.
    calls.length = 0;
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, depthStencil);
    framebuffers.attachStencilBufferToFrameBufferObject(framebuffer, stencil);
    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, depth);
    expect(attachments().map(([, attachment]) => attachment)).toEqual([
      GL.DEPTH_STENCIL_ATTACHMENT,
      GL.STENCIL_ATTACHMENT,
      GL.DEPTH_ATTACHMENT,
    ]);
  });

  test.each([
    [
      'multisampled',
      ['framebufferTextureMultisampleMultiviewOVR', GL.DRAW_FRAMEBUFFER, GL.DEPTH_ATTACHMENT, 'Texture#2', 0, 4, 0, 3],
    ],
    ['plain', ['framebufferTextureMultiviewOVR', GL.DRAW_FRAMEBUFFER, GL.DEPTH_ATTACHMENT, 'Texture#2', 0, 0, 3]],
  ] as const)('a texture array is attached as multiview views (%s extension)', (multiview, expected) => {
    const { framebuffers, calls, registerTexture } = setup({ multiview });
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const textureArray = renderable(RenderTargetTexture2DArray, registerTexture(), 3);
    calls.length = 0;

    framebuffers.attachDepthBufferToFrameBufferObject(framebuffer, textureArray);

    expect(attachCalls(calls)).toEqual([expected]);
    expect(textureArray.fbo).toBe(framebuffer);
  });

  test('attachColorBufferLayerToFrameBufferObject attaches one layer and mip level', () => {
    const { framebuffers, calls, registerTexture } = setup();
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const textureArray = renderable(RenderTargetTexture2DArray, registerTexture(), 4);
    calls.length = 0;

    framebuffers.attachColorBufferLayerToFrameBufferObject(framebuffer, 1, textureArray, 3, 2);

    expect(attachCalls(calls)).toEqual([
      ['framebufferTextureLayer', GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0 + 1, 'Texture#2', 2, 3],
    ]);
    expect(textureArray.fbo).toBe(framebuffer);
  });

  test('attachColorBufferCubeToFrameBufferObject attaches one face and mip level', () => {
    const { framebuffers, calls, registerTexture } = setup();
    const framebuffer = framebufferOf(framebuffers.createFrameBufferObject());
    const cube = renderable(RenderTargetTextureCube, registerTexture());
    calls.length = 0;

    framebuffers.attachColorBufferCubeToFrameBufferObject(framebuffer, 3, 4, 1, cube);

    expect(attachCalls(calls)).toEqual([
      [
        'framebufferTexture2D',
        GL.FRAMEBUFFER,
        GL.COLOR_ATTACHMENT0 + 3,
        GL.TEXTURE_CUBE_MAP_POSITIVE_X + 4,
        'Texture#2',
        1,
      ],
    ]);
    expect(cube.fbo).toBe(framebuffer);
  });
});
