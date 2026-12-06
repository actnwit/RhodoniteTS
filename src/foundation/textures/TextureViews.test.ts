import { describe, expect, test } from 'vitest';
import { WebGLResourceRepository } from '../../webgl/resources/WebGLResourceRepository';
import { WebGLTextures } from '../../webgl/textures/WebGLTextures';
import { ComponentType } from '../definitions/ComponentType';
import { PixelFormat } from '../definitions/PixelFormat';
import { TextureFormat } from '../definitions/TextureFormat';
import type { Engine } from '../system/Engine';
import { RenderBuffer } from './RenderBuffer';
import { RenderTargetTexture } from './RenderTargetTexture';
import { RenderTargetTexture2DArray } from './RenderTargetTexture2DArray';
import { RenderTargetTextureCube } from './RenderTargetTextureCube';
import { Texture } from './Texture';

/** Handle that the fake repository returns for every created texture. */
const TEXTURE_HANDLE = 7;

const VIEW_METHODS = [
  'createTextureView2d',
  'createTextureViewAsRenderTarget',
  'createTextureViewCube',
  'createTextureView2dArray',
  'createTextureView2dArrayAsRenderTarget',
  'createCubeTextureViewAsRenderTarget',
] as const;

/**
 * Creates an engine whose repository records the texture views that are created. Each view gets a
 * new handle, so the tests can check which view ended up in which field of the texture.
 */
function createEngine() {
  const calls: { method: string; args: unknown[]; handle: number }[] = [];
  let nextViewHandle = 100;
  const repository: Record<string, unknown> = {
    createRenderTargetTexture: () => TEXTURE_HANDLE,
    createRenderTargetTextureArray: () => TEXTURE_HANDLE,
    createRenderTargetTextureCube: () => TEXTURE_HANDLE,
    createRenderBuffer: () => TEXTURE_HANDLE,
    allocateTexture: () => TEXTURE_HANDLE,
  };
  for (const method of VIEW_METHODS) {
    repository[method] = (...args: unknown[]) => {
      const handle = nextViewHandle++;
      calls.push({ method, args, handle });
      return handle;
    };
  }
  const engine = { cgApiResourceRepository: repository } as unknown as Engine;
  return { engine, calls };
}

describe('texture views', () => {
  test('RenderTargetTexture creates a sampling view and a render target view', () => {
    const { engine, calls } = createEngine();
    const texture = new RenderTargetTexture(engine);
    texture.create({ width: 4, height: 4, format: TextureFormat.RGBA8 });

    expect(calls.map(c => [c.method, c.args])).toEqual([
      ['createTextureView2d', [TEXTURE_HANDLE]],
      ['createTextureViewAsRenderTarget', [TEXTURE_HANDLE]],
    ]);
    expect(texture._textureViewResourceUid).toBe(calls[0].handle);
    expect(texture._textureViewAsRenderTargetResourceUid).toBe(calls[1].handle);
  });

  test('RenderTargetTexture2DArray creates an array view and renders to the selected layer', () => {
    const { engine, calls } = createEngine();
    const texture = new RenderTargetTexture2DArray(engine);
    texture.create({
      width: 4,
      height: 4,
      level: 0,
      internalFormat: TextureFormat.RGBA8,
      format: PixelFormat.RGBA,
      type: ComponentType.UnsignedByte,
      arrayLength: 3,
    });
    texture.changeRenderTargetLayerWebGPU(2);

    expect(calls.map(c => [c.method, c.args])).toEqual([
      ['createTextureView2dArray', [TEXTURE_HANDLE, 3]],
      ['createTextureView2dArrayAsRenderTarget', [TEXTURE_HANDLE, 0, 0]],
      ['createTextureView2dArrayAsRenderTarget', [TEXTURE_HANDLE, 2, 0]],
    ]);
    expect(texture._textureViewResourceUid).toBe(calls[0].handle);
    expect(texture._textureViewAsRenderTargetResourceUid).toBe(calls[2].handle);
  });

  test('RenderTargetTextureCube creates a cube view and renders to the selected face', () => {
    const { engine, calls } = createEngine();
    const texture = new RenderTargetTextureCube(engine);
    texture.create({ width: 4, height: 4, format: TextureFormat.RGBA8 });
    texture.createCubeTextureViewAsRenderTarget(3, 1);

    expect(calls.map(c => [c.method, c.args])).toEqual([
      ['createTextureViewCube', [TEXTURE_HANDLE]],
      ['createCubeTextureViewAsRenderTarget', [TEXTURE_HANDLE, 0, 0]],
      ['createCubeTextureViewAsRenderTarget', [TEXTURE_HANDLE, 3, 1]],
    ]);
    expect(texture._textureViewResourceUid).toBe(calls[0].handle);
    expect(texture._textureViewAsRenderTargetResourceUid).toBe(calls[2].handle);
  });

  test('RenderBuffer creates a sampling view and a render target view', () => {
    const { engine, calls } = createEngine();
    const renderBuffer = new RenderBuffer(engine);
    renderBuffer.create(4, 4, TextureFormat.Depth24);

    expect(calls.map(c => [c.method, c.args])).toEqual([
      ['createTextureView2d', [TEXTURE_HANDLE]],
      ['createTextureViewAsRenderTarget', [TEXTURE_HANDLE]],
    ]);
    expect(renderBuffer._textureViewResourceUid).toBe(calls[0].handle);
    expect(renderBuffer._textureViewAsRenderTargetResourceUid).toBe(calls[1].handle);
  });

  test('Texture.allocate creates a sampling view', () => {
    const { engine, calls } = createEngine();
    const texture = new Texture(engine);
    texture.allocate({ width: 4, height: 4, format: TextureFormat.RGBA8 });

    expect(calls.map(c => [c.method, c.args])).toEqual([['createTextureView2d', [TEXTURE_HANDLE]]]);
    expect(texture._textureViewResourceUid).toBe(calls[0].handle);
    expect(texture._textureViewAsRenderTargetResourceUid).toBe(-1);
  });

  test('the WebGL repository has no texture views', () => {
    // The view methods do not touch the WebGL context, so they can be called without one.
    const repository = Object.create(WebGLResourceRepository.prototype) as WebGLResourceRepository;
    (repository as any).__textures = new WebGLTextures({
      getContextWrapper: () => undefined,
      registerResource: () => TEXTURE_HANDLE,
      getWebGLResource: () => null,
      deleteWebGLResource: () => {},
    });

    expect(repository.createTextureView2d(TEXTURE_HANDLE)).toBe(-1);
    expect(repository.createTextureViewAsRenderTarget(TEXTURE_HANDLE)).toBe(-1);
    expect(repository.createTextureViewCube(TEXTURE_HANDLE)).toBe(-1);
    expect(repository.createTextureView2dArray(TEXTURE_HANDLE, 3)).toBe(-1);
    expect(repository.createTextureView2dArrayAsRenderTarget(TEXTURE_HANDLE, 1, 0)).toBe(-1);
    expect(repository.createCubeTextureViewAsRenderTarget(TEXTURE_HANDLE, 1, 0)).toBe(-1);
  });
});
