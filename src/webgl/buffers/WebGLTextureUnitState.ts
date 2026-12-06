import type { Index } from '../../types/CommonTypes';

/**
 * What `WebGLTextureUnitState` needs from the context wrapper that owns it.
 */
export interface WebGLTextureUnitStateResources {
  /** The raw WebGL context whose texture units are tracked. */
  getContext(): WebGL2RenderingContext;
}

/**
 * Tracks the active texture unit and the textures and samplers bound to the units of a WebGL context, so that the
 * redundant bindings are skipped.
 *
 * Owned by `WebGLContextWrapper`, which exposes these operations through its public methods.
 */
export class WebGLTextureUnitState {
  private __resources: WebGLTextureUnitStateResources;
  private __activeTextureBackup: Index = -1;
  private __activeTextures2D: WebGLTexture[] = [];
  private __activeTextures2DArray: WebGLTexture[] = [];
  private __activeTexturesCube: WebGLTexture[] = [];
  private __boundTextures: Map<Index, WebGLTexture> = new Map();
  private __boundSamplers: Map<Index, WebGLSampler> = new Map();

  constructor(resources: WebGLTextureUnitStateResources) {
    this.__resources = resources;
  }

  private get __gl(): WebGL2RenderingContext {
    return this.__resources.getContext();
  }

  /**
   * Activates a texture unit for subsequent texture operations.
   * Optimized to avoid redundant state changes.
   * @param activeTextureIndex - The texture unit index to activate
   */
  private __activeTexture(activeTextureIndex: number) {
    if (this.__activeTextureBackup === activeTextureIndex) {
      return;
    }
    this.__gl.activeTexture(this.__gl.TEXTURE0 + activeTextureIndex);
    this.__activeTextureBackup = activeTextureIndex;
  }

  /**
   * Binds a 2D texture to a specific texture unit.
   * Optimized to avoid redundant state changes.
   * @param activeTextureIndex - The texture unit index
   * @param texture - The 2D texture to bind
   */
  bindTexture2D(activeTextureIndex: Index, texture: WebGLTexture) {
    const tex = this.__boundTextures.get(activeTextureIndex);
    if (tex !== texture) {
      this.__activeTexture(activeTextureIndex);
      this.__gl.bindTexture(this.__gl.TEXTURE_2D, texture);
      this.__boundTextures.set(activeTextureIndex, texture);
    }

    this.__activeTextures2D[activeTextureIndex] = texture;
  }

  /**
   * Binds a 2D array texture to a specific texture unit.
   * Optimized to avoid redundant state changes.
   * @param activeTextureIndex - The texture unit index
   * @param texture - The 2D array texture to bind
   */
  bindTexture2DArray(activeTextureIndex: Index, texture: WebGLTexture) {
    const tex = this.__boundTextures.get(activeTextureIndex);
    if (tex !== texture) {
      this.__activeTexture(activeTextureIndex);
      this.__gl.bindTexture(this.__gl.TEXTURE_2D_ARRAY, texture);
      this.__boundTextures.set(activeTextureIndex, texture);
    }

    this.__activeTextures2DArray[activeTextureIndex] = texture;
  }

  /**
   * Binds a sampler object to a specific texture unit.
   * Optimized to avoid redundant state changes.
   * @param activeTextureIndex - The texture unit index
   * @param sampler - The sampler object to bind
   */
  bindTextureSampler(activeTextureIndex: Index, sampler: WebGLSampler) {
    const samp = this.__boundSamplers.get(activeTextureIndex);
    if (samp !== sampler) {
      this.__gl.bindSampler(activeTextureIndex, sampler);
      this.__boundSamplers.set(activeTextureIndex, sampler);
    }
  }

  /**
   * Binds a cube map texture to a specific texture unit.
   * Optimized to avoid redundant state changes.
   * @param activeTextureIndex - The texture unit index
   * @param texture - The cube map texture to bind
   */
  bindTextureCube(activeTextureIndex: Index, texture: WebGLTexture) {
    const tex = this.__boundTextures.get(activeTextureIndex);
    if (tex !== texture) {
      this.__activeTexture(activeTextureIndex);
      this.__gl.bindTexture(this.__gl.TEXTURE_CUBE_MAP, texture);
      this.__boundTextures.set(activeTextureIndex, texture);
    }

    this.__activeTexturesCube[activeTextureIndex] = texture;
  }

  /**
   * Unbinds a 2D texture from a specific texture unit.
   * @param activeTextureIndex - The texture unit index
   */
  unbindTexture2D(activeTextureIndex: Index) {
    this.__activeTexture(activeTextureIndex);
    this.__gl.bindTexture(this.__gl.TEXTURE_2D, null);
    this.__boundTextures.delete(activeTextureIndex);
    delete this.__activeTextures2D[activeTextureIndex];
  }

  /**
   * Unbinds a 2D array texture from a specific texture unit.
   * @param activeTextureIndex - The texture unit index
   */
  unbindTexture2DArray(activeTextureIndex: Index) {
    this.__activeTexture(activeTextureIndex);
    this.__gl.bindTexture(this.__gl.TEXTURE_2D_ARRAY, null);
    this.__boundTextures.delete(activeTextureIndex);
    delete this.__activeTextures2DArray[activeTextureIndex];
  }

  /**
   * Unbinds a cube map texture from a specific texture unit.
   * @param activeTextureIndex - The texture unit index
   */
  unbindTextureCube(activeTextureIndex: Index) {
    this.__activeTexture(activeTextureIndex);
    this.__gl.bindTexture(this.__gl.TEXTURE_CUBE_MAP, null);
    this.__boundTextures.delete(activeTextureIndex);
    delete this.__activeTexturesCube[activeTextureIndex];
  }

  /**
   * Unbinds all currently bound textures from all texture units.
   * This is useful for cleanup operations.
   */
  unbindTextures() {
    for (let i = 0; i < this.__activeTextures2D.length; i++) {
      if (this.__activeTextures2D[i] == null) {
        continue;
      }
      this.__activeTexture(15);
      this.__gl.bindTexture(this.__gl.TEXTURE_2D, null);
      delete this.__activeTextures2D[i];
    }

    for (let i = 0; i < this.__activeTextures2DArray.length; i++) {
      if (this.__activeTextures2DArray[i] == null) {
        continue;
      }
      this.__activeTexture(15);
      this.__gl.bindTexture(this.__gl.TEXTURE_2D_ARRAY, null);
      delete this.__activeTextures2DArray[i];
    }

    for (let i = 0; i < this.__activeTexturesCube.length; i++) {
      if (this.__activeTexturesCube[i] == null) {
        continue;
      }
      this.__activeTexture(15);
      this.__gl.bindTexture(this.__gl.TEXTURE_CUBE_MAP, null);
      delete this.__activeTexturesCube[i];
    }
  }
}
