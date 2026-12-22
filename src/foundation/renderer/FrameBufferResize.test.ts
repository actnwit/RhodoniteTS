import { describe, expect, test, vi } from 'vitest';
import { TextureFormat, type TextureFormatEnum } from '../definitions/TextureFormat';
import type { Engine } from '../system/Engine';
import type { IRenderable } from '../textures/IRenderable';
import { FrameBuffer } from './FrameBuffer';

/** An engine whose repository records the attachments in the order they are made. */
function createEngine() {
  const attachments: string[] = [];
  const record = (point: string) => (_framebuffer: FrameBuffer, renderable: { name: string }) =>
    attachments.push(`${point}:${renderable.name}`);
  const repository = {
    createFrameBufferObject: vi.fn(() => 1),
    deleteFrameBufferObject: vi.fn(),
    attachDepthBufferToFrameBufferObject: vi.fn(record('depth')),
    attachStencilBufferToFrameBufferObject: vi.fn(record('stencil')),
    attachDepthStencilBufferToFrameBufferObject: vi.fn(record('depthStencil')),
  };
  return { engine: { cgApiResourceRepository: repository } as unknown as Engine, attachments };
}

const renderable = (name: string, format: TextureFormatEnum) =>
  ({ name, width: 4, height: 4, _internalFormat: format, resize: vi.fn() }) as unknown as IRenderable;

describe('FrameBuffer.resize', () => {
  test('attaches a depth-stencil depth attachment set after the stencil attachment last, so that it stays the stencil', () => {
    const { engine, attachments } = createEngine();
    const framebuffer = new FrameBuffer(engine);
    framebuffer.create(4, 4);
    framebuffer.setStencilAttachment(renderable('stencil', TextureFormat.Depth24Stencil8));
    framebuffer.setDepthAttachment(renderable('packed', TextureFormat.Depth24Stencil8));

    attachments.length = 0;
    framebuffer.resize(4, 4);
    expect(attachments).toEqual(['stencil:stencil', 'depth:packed']);
  });

  test('keeps a stencil attachment set after the depth attachment, and a depth-only depth attachment, in place', () => {
    const { engine, attachments } = createEngine();
    const framebuffer = new FrameBuffer(engine);
    framebuffer.create(4, 4);
    framebuffer.setDepthAttachment(renderable('packed', TextureFormat.Depth24Stencil8));
    framebuffer.setStencilAttachment(renderable('stencil', TextureFormat.Depth24Stencil8));

    attachments.length = 0;
    framebuffer.resize(4, 4);
    expect(attachments).toEqual(['depth:packed', 'stencil:stencil']);

    framebuffer.setDepthAttachment(renderable('depth', TextureFormat.Depth32F));
    attachments.length = 0;
    framebuffer.resize(4, 4);
    expect(attachments).toEqual(['depth:depth', 'stencil:stencil']);
  });
});
