// src/webgl/frame/WebGLStereoUtil.ts
import { Logger } from "../../foundation/misc/Logger.js";
var VSMultiview = [
  "#version 300 es",
  "uniform vec2 u_offset;",
  "uniform vec2 u_scale;",
  "out mediump vec3 v_texcoord;",
  "void main() {",
  // offset of eye quad in -1..1 space
  "    const float eye_offset_x[12] = float[12] (",
  "        0.0, 0.0, 0.0, 0.0, 0.0, 0.0,",
  "        1.0, 1.0, 1.0, 1.0, 1.0, 1.0",
  "    );",
  //  xy - coords of the quad, normalized to 0..1
  //  xy  - UV of the source texture coordinate.
  //  z   - texture layer (eye) index - 0 or 1.
  "    const vec3 quad_positions[12] = vec3[12]",
  "    (",
  "        vec3(0.0, 0.0, 0.0),",
  "        vec3(1.0, 0.0, 0.0),",
  "        vec3(0.0, 1.0, 0.0),",
  "        vec3(0.0, 1.0, 0.0),",
  "        vec3(1.0, 0.0, 0.0),",
  "        vec3(1.0, 1.0, 0.0),",
  "        vec3(0.0, 0.0, 1.0),",
  "        vec3(1.0, 0.0, 1.0),",
  "        vec3(0.0, 1.0, 1.0),",
  "        vec3(0.0, 1.0, 1.0),",
  "        vec3(1.0, 0.0, 1.0),",
  "        vec3(1.0, 1.0, 1.0)",
  "    );",
  "    const vec2 pos_scale = vec2(0.5, 1.0);",
  "    vec2 eye_offset = vec2(eye_offset_x[gl_VertexID], 0.0);",
  "    gl_Position = vec4(((quad_positions[gl_VertexID].xy * u_scale + u_offset) * pos_scale * 2.0) - 1.0 + eye_offset, 0.0, 1.0);",
  "    v_texcoord = vec3(quad_positions[gl_VertexID].xy * u_scale + u_offset, quad_positions[gl_VertexID].z);",
  "}"
].join("\n");
var FSMultiview = [
  "#version 300 es",
  "uniform mediump sampler2DArray u_source_texture;",
  "in mediump vec3 v_texcoord;",
  "out mediump vec4 output_color;",
  "void main()",
  "{",
  "    output_color = texture(u_source_texture, v_texcoord);",
  "}"
].join("\n");
var _WebGLStereoUtil = class _WebGLStereoUtil {
  /**
   * Creates a new WebGLStereoUtil instance.
   * Initializes the WebGL program with multiview vertex and fragment shaders,
   * sets up attribute locations, and retrieves uniform locations.
   *
   * @param gl - The WebGL2 rendering context to use for operations
   */
  constructor(gl) {
    this.GD = gl;
    this.TE = gl.createProgram();
    this.YE(VSMultiview, gl.VERTEX_SHADER);
    this.YE(FSMultiview, gl.FRAGMENT_SHADER);
    this.GD.linkProgram(this.TE);
    this.ZE({
      v_texcoord: 0
    });
    this._E();
  }
  /**
   * Gets the singleton instance of WebGLStereoUtil.
   * Creates a new instance if one doesn't exist.
   *
   * @param gl - The WebGL2 rendering context to use for the instance
   * @returns The singleton WebGLStereoUtil instance
   */
  static getInstance(gl) {
    if (!this.bj) {
      this.bj = new _WebGLStereoUtil(gl);
    }
    return this.bj;
  }
  /**
   * Attaches and compiles a shader source to the WebGL program.
   *
   * @param source - The shader source code as a string
   * @param type - The shader type (gl.VERTEX_SHADER or gl.FRAGMENT_SHADER)
   * @private
   */
  YE(source, type) {
    const gl = this.GD;
    let shader;
    switch (type) {
      case gl.VERTEX_SHADER:
        this.VE = gl.createShader(type);
        shader = this.VE;
        break;
      case gl.FRAGMENT_SHADER:
        this.WE = gl.createShader(type);
        shader = this.WE;
        break;
      default:
        Logger.default.error(`Invalid Shader Type: ${type}`);
        return;
    }
    gl.attachShader(this.TE, shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
  }
  /**
   * Binds attribute locations for the shader program.
   *
   * @param attribLocationMap - A map of attribute names to their location indices
   * @private
   */
  ZE(attribLocationMap) {
    const gl = this.GD;
    if (attribLocationMap) {
      this.XE = {};
      for (const attribName in attribLocationMap) {
        gl.bindAttribLocation(this.TE, attribLocationMap[attribName], attribName);
        this.XE[attribName] = attribLocationMap[attribName];
      }
    }
  }
  /**
   * Retrieves and caches uniform locations from the compiled shader program.
   * This method iterates through all active uniforms in the program and stores
   * their locations for efficient access during rendering.
   *
   * @private
   */
  _E() {
    const gl = this.GD;
    if (this.UE == null) {
      this.UE = {};
      const uniformCount = gl.getProgramParameter(this.TE, gl.ACTIVE_UNIFORMS);
      let uniformName = "";
      for (let i = 0; i < uniformCount; i++) {
        const uniformInfo = gl.getActiveUniform(this.TE, i);
        uniformName = uniformInfo.name.replace("[0]", "");
        this.UE[uniformName] = gl.getUniformLocation(this.TE, uniformName);
      }
    }
  }
  /**
   * A simplified version of the blit method for testing purposes.
   * This method performs the same texture array blitting operation but without
   * modifying various WebGL state settings like depth testing, stencil testing, etc.
   * This can be useful for debugging or when the calling code manages state externally.
   *
   * @param source_texture - The source texture array containing stereo image data, bound to
   *   {@link WebGLStereoUtil.SourceTextureUnit} on the raw context. A caller that draws with Rhodonite's context
   *   wrapper afterwards must make the wrapper forget that unit first (`unbindTexture2DArray`), as
   *   `WebGLResourceRepository.blitToTexture2dFromTexture2dArrayFake` does.
   * @param source_rect_uv_x - The U coordinate offset in normalized texture space (0-1)
   * @param source_rect_uv_y - The V coordinate offset in normalized texture space (0-1)
   * @param source_rect_uv_width - The width of the source rectangle in normalized texture space
   * @param source_rect_uv_height - The height of the source rectangle in normalized texture space
   * @param dest_surface_width - The width of the destination surface in pixels
   * @param dest_surface_height - The height of the destination surface in pixels
   */
  blitFake(source_texture, source_rect_uv_x, source_rect_uv_y, source_rect_uv_width, source_rect_uv_height, dest_surface_width, dest_surface_height) {
    const gl = this.GD;
    const program = this.TE;
    gl.activeTexture(gl.TEXTURE0 + _WebGLStereoUtil.SourceTextureUnit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, source_texture);
    gl.useProgram(program);
    const viewport = gl.getParameter(gl.VIEWPORT);
    gl.viewport(0, 0, dest_surface_width, dest_surface_height);
    gl.uniform2f(this.UE.u_scale, source_rect_uv_width, source_rect_uv_height);
    gl.uniform2f(this.UE.u_offset, source_rect_uv_x, source_rect_uv_y);
    gl.uniform1i(this.UE.u_source_texture, _WebGLStereoUtil.SourceTextureUnit);
    gl.drawArrays(gl.TRIANGLES, 0, 12);
    gl.HE = true;
    gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
  }
};
/** The texture unit the blit reads its source texture array from. */
_WebGLStereoUtil.SourceTextureUnit = 15;
var WebGLStereoUtil = _WebGLStereoUtil;
export {
  WebGLStereoUtil
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2ZyYW1lL1dlYkdMU3RlcmVvVXRpbC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiLy8gVGhpcyBpcyBmcm9tIGh0dHBzOi8vZGV2ZWxvcGVyLm9jdWx1cy5jb20vZG9jdW1lbnRhdGlvbi93ZWIvd2ViLW11bHRpdmlldy9cblxuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5cbmNvbnN0IFZTTXVsdGl2aWV3ID0gW1xuICAnI3ZlcnNpb24gMzAwIGVzJyxcbiAgJ3VuaWZvcm0gdmVjMiB1X29mZnNldDsnLFxuICAndW5pZm9ybSB2ZWMyIHVfc2NhbGU7JyxcbiAgJ291dCBtZWRpdW1wIHZlYzMgdl90ZXhjb29yZDsnLFxuXG4gICd2b2lkIG1haW4oKSB7JyxcbiAgLy8gb2Zmc2V0IG9mIGV5ZSBxdWFkIGluIC0xLi4xIHNwYWNlXG4gICcgICAgY29uc3QgZmxvYXQgZXllX29mZnNldF94WzEyXSA9IGZsb2F0WzEyXSAoJyxcbiAgJyAgICAgICAgMC4wLCAwLjAsIDAuMCwgMC4wLCAwLjAsIDAuMCwnLFxuICAnICAgICAgICAxLjAsIDEuMCwgMS4wLCAxLjAsIDEuMCwgMS4wJyxcbiAgJyAgICApOycsXG4gIC8vICB4eSAtIGNvb3JkcyBvZiB0aGUgcXVhZCwgbm9ybWFsaXplZCB0byAwLi4xXG4gIC8vICB4eSAgLSBVViBvZiB0aGUgc291cmNlIHRleHR1cmUgY29vcmRpbmF0ZS5cbiAgLy8gIHogICAtIHRleHR1cmUgbGF5ZXIgKGV5ZSkgaW5kZXggLSAwIG9yIDEuXG4gICcgICAgY29uc3QgdmVjMyBxdWFkX3Bvc2l0aW9uc1sxMl0gPSB2ZWMzWzEyXScsXG4gICcgICAgKCcsXG4gICcgICAgICAgIHZlYzMoMC4wLCAwLjAsIDAuMCksJyxcbiAgJyAgICAgICAgdmVjMygxLjAsIDAuMCwgMC4wKSwnLFxuICAnICAgICAgICB2ZWMzKDAuMCwgMS4wLCAwLjApLCcsXG5cbiAgJyAgICAgICAgdmVjMygwLjAsIDEuMCwgMC4wKSwnLFxuICAnICAgICAgICB2ZWMzKDEuMCwgMC4wLCAwLjApLCcsXG4gICcgICAgICAgIHZlYzMoMS4wLCAxLjAsIDAuMCksJyxcblxuICAnICAgICAgICB2ZWMzKDAuMCwgMC4wLCAxLjApLCcsXG4gICcgICAgICAgIHZlYzMoMS4wLCAwLjAsIDEuMCksJyxcbiAgJyAgICAgICAgdmVjMygwLjAsIDEuMCwgMS4wKSwnLFxuXG4gICcgICAgICAgIHZlYzMoMC4wLCAxLjAsIDEuMCksJyxcbiAgJyAgICAgICAgdmVjMygxLjAsIDAuMCwgMS4wKSwnLFxuICAnICAgICAgICB2ZWMzKDEuMCwgMS4wLCAxLjApJyxcbiAgJyAgICApOycsXG5cbiAgJyAgICBjb25zdCB2ZWMyIHBvc19zY2FsZSA9IHZlYzIoMC41LCAxLjApOycsXG4gICcgICAgdmVjMiBleWVfb2Zmc2V0ID0gdmVjMihleWVfb2Zmc2V0X3hbZ2xfVmVydGV4SURdLCAwLjApOycsXG4gICcgICAgZ2xfUG9zaXRpb24gPSB2ZWM0KCgocXVhZF9wb3NpdGlvbnNbZ2xfVmVydGV4SURdLnh5ICogdV9zY2FsZSArIHVfb2Zmc2V0KSAqIHBvc19zY2FsZSAqIDIuMCkgLSAxLjAgKyBleWVfb2Zmc2V0LCAwLjAsIDEuMCk7JyxcbiAgJyAgICB2X3RleGNvb3JkID0gdmVjMyhxdWFkX3Bvc2l0aW9uc1tnbF9WZXJ0ZXhJRF0ueHkgKiB1X3NjYWxlICsgdV9vZmZzZXQsIHF1YWRfcG9zaXRpb25zW2dsX1ZlcnRleElEXS56KTsnLFxuICAnfScsXG5dLmpvaW4oJ1xcbicpO1xuXG5jb25zdCBGU011bHRpdmlldyA9IFtcbiAgJyN2ZXJzaW9uIDMwMCBlcycsXG4gICd1bmlmb3JtIG1lZGl1bXAgc2FtcGxlcjJEQXJyYXkgdV9zb3VyY2VfdGV4dHVyZTsnLFxuICAnaW4gbWVkaXVtcCB2ZWMzIHZfdGV4Y29vcmQ7JyxcbiAgJ291dCBtZWRpdW1wIHZlYzQgb3V0cHV0X2NvbG9yOycsXG5cbiAgJ3ZvaWQgbWFpbigpJyxcbiAgJ3snLFxuICAnICAgIG91dHB1dF9jb2xvciA9IHRleHR1cmUodV9zb3VyY2VfdGV4dHVyZSwgdl90ZXhjb29yZCk7JyxcbiAgJ30nLFxuXS5qb2luKCdcXG4nKTtcblxuLyoqXG4gKiBBIHV0aWxpdHkgY2xhc3MgZm9yIGhhbmRsaW5nIFdlYkdMIHN0ZXJlbyByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAqIFRoaXMgY2xhc3MgcHJvdmlkZXMgZnVuY3Rpb25hbGl0eSBmb3IgYmxpdHRpbmcgdGV4dHVyZSBhcnJheXMgdG8gY3JlYXRlIHN0ZXJlbyBpbWFnZXNcbiAqIGZvciBWUiBhcHBsaWNhdGlvbnMsIHBhcnRpY3VsYXJseSB0aG9zZSB0YXJnZXRpbmcgT2N1bHVzL01ldGEgcGxhdGZvcm1zLlxuICpcbiAqIFRoZSBjbGFzcyBpbXBsZW1lbnRzIG11bHRpdmlldyByZW5kZXJpbmcgdGVjaG5pcXVlcyB0byBlZmZpY2llbnRseSByZW5kZXJcbiAqIHN0ZXJlbyBjb250ZW50IGJ5IHVzaW5nIHRleHR1cmUgYXJyYXlzIHdoZXJlIGVhY2ggbGF5ZXIgcmVwcmVzZW50cyBhIGRpZmZlcmVudCBleWUgdmlldy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMU3RlcmVvVXRpbCB7XG4gIC8qKiBUaGUgdGV4dHVyZSB1bml0IHRoZSBibGl0IHJlYWRzIGl0cyBzb3VyY2UgdGV4dHVyZSBhcnJheSBmcm9tLiAqL1xuICBzdGF0aWMgcmVhZG9ubHkgU291cmNlVGV4dHVyZVVuaXQgPSAxNTtcbiAgcHJpdmF0ZSBzdGF0aWMgX19pbnN0YW5jZTogV2ViR0xTdGVyZW9VdGlsO1xuICBwcml2YXRlIF9fZ2w6IFdlYkdMMlJlbmRlcmluZ0NvbnRleHQ7XG4gIC8vIHByaXZhdGUgX192YW86IFdlYkdMVmVydGV4QXJyYXlPYmplY3Q7XG4gIHByaXZhdGUgX192ZXJ0ZXhTaGFkZXI/OiBXZWJHTFNoYWRlcjtcbiAgcHJpdmF0ZSBfX2ZyYWdtZW50U2hhZGVyPzogV2ViR0xTaGFkZXI7XG4gIHByaXZhdGUgX19wcm9ncmFtPzogV2ViR0xQcm9ncmFtO1xuICBwcml2YXRlIF9fYXR0cmliPzogUmVjb3JkPHN0cmluZywgbnVtYmVyPjtcbiAgcHJpdmF0ZSBfX3VuaWZvcm0/OiBSZWNvcmQ8c3RyaW5nLCBXZWJHTFVuaWZvcm1Mb2NhdGlvbj47XG5cbiAgLyoqXG4gICAqIENyZWF0ZXMgYSBuZXcgV2ViR0xTdGVyZW9VdGlsIGluc3RhbmNlLlxuICAgKiBJbml0aWFsaXplcyB0aGUgV2ViR0wgcHJvZ3JhbSB3aXRoIG11bHRpdmlldyB2ZXJ0ZXggYW5kIGZyYWdtZW50IHNoYWRlcnMsXG4gICAqIHNldHMgdXAgYXR0cmlidXRlIGxvY2F0aW9ucywgYW5kIHJldHJpZXZlcyB1bmlmb3JtIGxvY2F0aW9ucy5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dCB0byB1c2UgZm9yIG9wZXJhdGlvbnNcbiAgICovXG4gIGNvbnN0cnVjdG9yKGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0KSB7XG4gICAgdGhpcy5fX2dsID0gZ2w7XG4gICAgLy8gdGhpcy5fX3ZhbyA9IGdsLmNyZWF0ZVZlcnRleEFycmF5KCkhO1xuICAgIHRoaXMuX19wcm9ncmFtID0gZ2wuY3JlYXRlUHJvZ3JhbSgpITtcbiAgICB0aGlzLl9fYXR0YWNoU2hhZGVyU291cmNlKFZTTXVsdGl2aWV3LCBnbC5WRVJURVhfU0hBREVSKTtcbiAgICB0aGlzLl9fYXR0YWNoU2hhZGVyU291cmNlKEZTTXVsdGl2aWV3LCBnbC5GUkFHTUVOVF9TSEFERVIpO1xuICAgIHRoaXMuX19nbC5saW5rUHJvZ3JhbSh0aGlzLl9fcHJvZ3JhbSk7XG4gICAgdGhpcy5fX2JpbmRBdHRyaWJMb2NhdGlvbih7XG4gICAgICB2X3RleGNvb3JkOiAwLFxuICAgIH0pO1xuICAgIHRoaXMuX19nZXRVbmlmb3JtTG9jYXRpb25zKCk7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgc2luZ2xldG9uIGluc3RhbmNlIG9mIFdlYkdMU3RlcmVvVXRpbC5cbiAgICogQ3JlYXRlcyBhIG5ldyBpbnN0YW5jZSBpZiBvbmUgZG9lc24ndCBleGlzdC5cbiAgICpcbiAgICogQHBhcmFtIGdsIC0gVGhlIFdlYkdMMiByZW5kZXJpbmcgY29udGV4dCB0byB1c2UgZm9yIHRoZSBpbnN0YW5jZVxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIFdlYkdMU3RlcmVvVXRpbCBpbnN0YW5jZVxuICAgKi9cbiAgc3RhdGljIGdldEluc3RhbmNlKGdsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0KSB7XG4gICAgaWYgKCF0aGlzLl9faW5zdGFuY2UpIHtcbiAgICAgIHRoaXMuX19pbnN0YW5jZSA9IG5ldyBXZWJHTFN0ZXJlb1V0aWwoZ2wpO1xuICAgIH1cblxuICAgIHJldHVybiB0aGlzLl9faW5zdGFuY2U7XG4gIH1cblxuICAvKipcbiAgICogQXR0YWNoZXMgYW5kIGNvbXBpbGVzIGEgc2hhZGVyIHNvdXJjZSB0byB0aGUgV2ViR0wgcHJvZ3JhbS5cbiAgICpcbiAgICogQHBhcmFtIHNvdXJjZSAtIFRoZSBzaGFkZXIgc291cmNlIGNvZGUgYXMgYSBzdHJpbmdcbiAgICogQHBhcmFtIHR5cGUgLSBUaGUgc2hhZGVyIHR5cGUgKGdsLlZFUlRFWF9TSEFERVIgb3IgZ2wuRlJBR01FTlRfU0hBREVSKVxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2F0dGFjaFNoYWRlclNvdXJjZShzb3VyY2U6IHN0cmluZywgdHlwZTogbnVtYmVyKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2w7XG4gICAgbGV0IHNoYWRlcjogV2ViR0xTaGFkZXI7XG5cbiAgICBzd2l0Y2ggKHR5cGUpIHtcbiAgICAgIGNhc2UgZ2wuVkVSVEVYX1NIQURFUjpcbiAgICAgICAgdGhpcy5fX3ZlcnRleFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcih0eXBlKSE7XG4gICAgICAgIHNoYWRlciA9IHRoaXMuX192ZXJ0ZXhTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgY2FzZSBnbC5GUkFHTUVOVF9TSEFERVI6XG4gICAgICAgIHRoaXMuX19mcmFnbWVudFNoYWRlciA9IGdsLmNyZWF0ZVNoYWRlcih0eXBlKSE7XG4gICAgICAgIHNoYWRlciA9IHRoaXMuX19mcmFnbWVudFNoYWRlcjtcbiAgICAgICAgYnJlYWs7XG4gICAgICBkZWZhdWx0OlxuICAgICAgICBMb2dnZXIuZGVmYXVsdC5lcnJvcihgSW52YWxpZCBTaGFkZXIgVHlwZTogJHt0eXBlfWApO1xuICAgICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgZ2wuYXR0YWNoU2hhZGVyKHRoaXMuX19wcm9ncmFtISwgc2hhZGVyKTtcbiAgICBnbC5zaGFkZXJTb3VyY2Uoc2hhZGVyLCBzb3VyY2UpO1xuICAgIGdsLmNvbXBpbGVTaGFkZXIoc2hhZGVyKTtcbiAgfVxuXG4gIC8qKlxuICAgKiBCaW5kcyBhdHRyaWJ1dGUgbG9jYXRpb25zIGZvciB0aGUgc2hhZGVyIHByb2dyYW0uXG4gICAqXG4gICAqIEBwYXJhbSBhdHRyaWJMb2NhdGlvbk1hcCAtIEEgbWFwIG9mIGF0dHJpYnV0ZSBuYW1lcyB0byB0aGVpciBsb2NhdGlvbiBpbmRpY2VzXG4gICAqIEBwcml2YXRlXG4gICAqL1xuICBwcml2YXRlIF9fYmluZEF0dHJpYkxvY2F0aW9uKGF0dHJpYkxvY2F0aW9uTWFwOiBSZWNvcmQ8c3RyaW5nLCBudW1iZXI+KSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2w7XG5cbiAgICBpZiAoYXR0cmliTG9jYXRpb25NYXApIHtcbiAgICAgIHRoaXMuX19hdHRyaWIgPSB7fTtcbiAgICAgIGZvciAoY29uc3QgYXR0cmliTmFtZSBpbiBhdHRyaWJMb2NhdGlvbk1hcCkge1xuICAgICAgICBnbC5iaW5kQXR0cmliTG9jYXRpb24odGhpcy5fX3Byb2dyYW0hLCBhdHRyaWJMb2NhdGlvbk1hcFthdHRyaWJOYW1lXSwgYXR0cmliTmFtZSk7XG4gICAgICAgIHRoaXMuX19hdHRyaWJbYXR0cmliTmFtZV0gPSBhdHRyaWJMb2NhdGlvbk1hcFthdHRyaWJOYW1lXTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogUmV0cmlldmVzIGFuZCBjYWNoZXMgdW5pZm9ybSBsb2NhdGlvbnMgZnJvbSB0aGUgY29tcGlsZWQgc2hhZGVyIHByb2dyYW0uXG4gICAqIFRoaXMgbWV0aG9kIGl0ZXJhdGVzIHRocm91Z2ggYWxsIGFjdGl2ZSB1bmlmb3JtcyBpbiB0aGUgcHJvZ3JhbSBhbmQgc3RvcmVzXG4gICAqIHRoZWlyIGxvY2F0aW9ucyBmb3IgZWZmaWNpZW50IGFjY2VzcyBkdXJpbmcgcmVuZGVyaW5nLlxuICAgKlxuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2dldFVuaWZvcm1Mb2NhdGlvbnMoKSB7XG4gICAgY29uc3QgZ2wgPSB0aGlzLl9fZ2w7XG4gICAgaWYgKHRoaXMuX191bmlmb3JtID09IG51bGwpIHtcbiAgICAgIHRoaXMuX191bmlmb3JtID0ge307XG4gICAgICBjb25zdCB1bmlmb3JtQ291bnQgPSBnbC5nZXRQcm9ncmFtUGFyYW1ldGVyKHRoaXMuX19wcm9ncmFtISwgZ2wuQUNUSVZFX1VOSUZPUk1TKTtcbiAgICAgIGxldCB1bmlmb3JtTmFtZSA9ICcnO1xuICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCB1bmlmb3JtQ291bnQ7IGkrKykge1xuICAgICAgICBjb25zdCB1bmlmb3JtSW5mbyA9IGdsLmdldEFjdGl2ZVVuaWZvcm0odGhpcy5fX3Byb2dyYW0hLCBpKSE7XG4gICAgICAgIHVuaWZvcm1OYW1lID0gdW5pZm9ybUluZm8ubmFtZS5yZXBsYWNlKCdbMF0nLCAnJyk7XG4gICAgICAgIHRoaXMuX191bmlmb3JtIVt1bmlmb3JtTmFtZV0gPSBnbC5nZXRVbmlmb3JtTG9jYXRpb24odGhpcy5fX3Byb2dyYW0hLCB1bmlmb3JtTmFtZSkhO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBBIHNpbXBsaWZpZWQgdmVyc2lvbiBvZiB0aGUgYmxpdCBtZXRob2QgZm9yIHRlc3RpbmcgcHVycG9zZXMuXG4gICAqIFRoaXMgbWV0aG9kIHBlcmZvcm1zIHRoZSBzYW1lIHRleHR1cmUgYXJyYXkgYmxpdHRpbmcgb3BlcmF0aW9uIGJ1dCB3aXRob3V0XG4gICAqIG1vZGlmeWluZyB2YXJpb3VzIFdlYkdMIHN0YXRlIHNldHRpbmdzIGxpa2UgZGVwdGggdGVzdGluZywgc3RlbmNpbCB0ZXN0aW5nLCBldGMuXG4gICAqIFRoaXMgY2FuIGJlIHVzZWZ1bCBmb3IgZGVidWdnaW5nIG9yIHdoZW4gdGhlIGNhbGxpbmcgY29kZSBtYW5hZ2VzIHN0YXRlIGV4dGVybmFsbHkuXG4gICAqXG4gICAqIEBwYXJhbSBzb3VyY2VfdGV4dHVyZSAtIFRoZSBzb3VyY2UgdGV4dHVyZSBhcnJheSBjb250YWluaW5nIHN0ZXJlbyBpbWFnZSBkYXRhLCBib3VuZCB0b1xuICAgKiAgIHtAbGluayBXZWJHTFN0ZXJlb1V0aWwuU291cmNlVGV4dHVyZVVuaXR9IG9uIHRoZSByYXcgY29udGV4dC4gQSBjYWxsZXIgdGhhdCBkcmF3cyB3aXRoIFJob2Rvbml0ZSdzIGNvbnRleHRcbiAgICogICB3cmFwcGVyIGFmdGVyd2FyZHMgbXVzdCBtYWtlIHRoZSB3cmFwcGVyIGZvcmdldCB0aGF0IHVuaXQgZmlyc3QgKGB1bmJpbmRUZXh0dXJlMkRBcnJheWApLCBhc1xuICAgKiAgIGBXZWJHTFJlc291cmNlUmVwb3NpdG9yeS5ibGl0VG9UZXh0dXJlMmRGcm9tVGV4dHVyZTJkQXJyYXlGYWtlYCBkb2VzLlxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfeCAtIFRoZSBVIGNvb3JkaW5hdGUgb2Zmc2V0IGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZSAoMC0xKVxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfeSAtIFRoZSBWIGNvb3JkaW5hdGUgb2Zmc2V0IGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZSAoMC0xKVxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfd2lkdGggLSBUaGUgd2lkdGggb2YgdGhlIHNvdXJjZSByZWN0YW5nbGUgaW4gbm9ybWFsaXplZCB0ZXh0dXJlIHNwYWNlXG4gICAqIEBwYXJhbSBzb3VyY2VfcmVjdF91dl9oZWlnaHQgLSBUaGUgaGVpZ2h0IG9mIHRoZSBzb3VyY2UgcmVjdGFuZ2xlIGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZVxuICAgKiBAcGFyYW0gZGVzdF9zdXJmYWNlX3dpZHRoIC0gVGhlIHdpZHRoIG9mIHRoZSBkZXN0aW5hdGlvbiBzdXJmYWNlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gZGVzdF9zdXJmYWNlX2hlaWdodCAtIFRoZSBoZWlnaHQgb2YgdGhlIGRlc3RpbmF0aW9uIHN1cmZhY2UgaW4gcGl4ZWxzXG4gICAqL1xuICBwdWJsaWMgYmxpdEZha2UoXG4gICAgc291cmNlX3RleHR1cmU6IFdlYkdMVGV4dHVyZSxcbiAgICBzb3VyY2VfcmVjdF91dl94OiBudW1iZXIsXG4gICAgc291cmNlX3JlY3RfdXZfeTogbnVtYmVyLFxuICAgIHNvdXJjZV9yZWN0X3V2X3dpZHRoOiBudW1iZXIsXG4gICAgc291cmNlX3JlY3RfdXZfaGVpZ2h0OiBudW1iZXIsXG4gICAgZGVzdF9zdXJmYWNlX3dpZHRoOiBudW1iZXIsXG4gICAgZGVzdF9zdXJmYWNlX2hlaWdodDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsO1xuICAgIGNvbnN0IHByb2dyYW0gPSB0aGlzLl9fcHJvZ3JhbSE7XG5cbiAgICBnbC5hY3RpdmVUZXh0dXJlKGdsLlRFWFRVUkUwICsgV2ViR0xTdGVyZW9VdGlsLlNvdXJjZVRleHR1cmVVbml0KTtcbiAgICBnbC5iaW5kVGV4dHVyZShnbC5URVhUVVJFXzJEX0FSUkFZLCBzb3VyY2VfdGV4dHVyZSk7XG5cbiAgICBnbC51c2VQcm9ncmFtKHByb2dyYW0pO1xuXG4gICAgLy8gY29uc3QgZGVwdGhUZXN0RW5hYmxlZCA9IGdsLmdldFBhcmFtZXRlcihnbC5ERVBUSF9URVNUKTtcbiAgICAvLyBjb25zdCBkZXB0aE1hc2sgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuREVQVEhfV1JJVEVNQVNLKTtcblxuICAgIC8vIGdsLmRpc2FibGUoZ2wuU0NJU1NPUl9URVNUKTtcbiAgICAvLyBpZiAoZGVwdGhUZXN0RW5hYmxlZCkge1xuICAgIC8vICAgZ2wuZGlzYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICAvLyB9XG4gICAgLy8gZ2wuZGlzYWJsZShnbC5TVEVOQ0lMX1RFU1QpO1xuICAgIC8vIGdsLmNvbG9yTWFzayh0cnVlLCB0cnVlLCB0cnVlLCB0cnVlKTtcbiAgICAvLyBpZiAoZGVwdGhNYXNrKSB7XG4gICAgLy8gICBnbC5kZXB0aE1hc2soZmFsc2UpO1xuICAgIC8vIH1cbiAgICBjb25zdCB2aWV3cG9ydCA9IGdsLmdldFBhcmFtZXRlcihnbC5WSUVXUE9SVCk7XG4gICAgZ2wudmlld3BvcnQoMCwgMCwgZGVzdF9zdXJmYWNlX3dpZHRoLCBkZXN0X3N1cmZhY2VfaGVpZ2h0KTtcblxuICAgIGdsLnVuaWZvcm0yZih0aGlzLl9fdW5pZm9ybSEudV9zY2FsZSwgc291cmNlX3JlY3RfdXZfd2lkdGgsIHNvdXJjZV9yZWN0X3V2X2hlaWdodCk7XG4gICAgZ2wudW5pZm9ybTJmKHRoaXMuX191bmlmb3JtIS51X29mZnNldCwgc291cmNlX3JlY3RfdXZfeCwgc291cmNlX3JlY3RfdXZfeSk7XG4gICAgZ2wudW5pZm9ybTFpKHRoaXMuX191bmlmb3JtIS51X3NvdXJjZV90ZXh0dXJlLCBXZWJHTFN0ZXJlb1V0aWwuU291cmNlVGV4dHVyZVVuaXQpO1xuICAgIGdsLmRyYXdBcnJheXMoZ2wuVFJJQU5HTEVTLCAwLCAxMik7XG5cbiAgICAvLyBnbC51c2VQcm9ncmFtKChnbCBhcyBhbnkpLl9fbGFzdFVzZVByb2dyYW0pO1xuICAgIChnbCBhcyBhbnkpLl9fY2hhbmdlZFByb2dyYW0gPSB0cnVlO1xuXG4gICAgZ2wudmlld3BvcnQodmlld3BvcnRbMF0sIHZpZXdwb3J0WzFdLCB2aWV3cG9ydFsyXSwgdmlld3BvcnRbM10pO1xuXG4gICAgLy8gaWYgKGRlcHRoVGVzdEVuYWJsZWQpIHtcbiAgICAvLyAgIGdsLmVuYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICAvLyB9XG4gICAgLy8gZ2wuZGVwdGhNYXNrKGRlcHRoTWFzayk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFFQSxTQUFTLGNBQWM7QUFFdkIsSUFBTSxjQUFjO0FBQUEsRUFDbEI7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUE7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFJQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFFQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFDRixFQUFFLEtBQUssSUFBSTtBQUVYLElBQU0sY0FBYztBQUFBLEVBQ2xCO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFFQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUNGLEVBQUUsS0FBSyxJQUFJO0FBVUosSUFBTSxtQkFBTixNQUFNLGlCQUFnQjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFtQjNCLFlBQVksSUFBNEI7QUFDdEMsU0FBS0EsS0FBTztBQUVaLFNBQUtDLEtBQVksR0FBRyxjQUFjO0FBQ2xDLFNBQUtDLEdBQXFCLGFBQWEsR0FBRyxhQUFhO0FBQ3ZELFNBQUtBLEdBQXFCLGFBQWEsR0FBRyxlQUFlO0FBQ3pELFNBQUtGLEdBQUssWUFBWSxLQUFLQyxFQUFTO0FBQ3BDLFNBQUtFLEdBQXFCO0FBQUEsTUFDeEIsWUFBWTtBQUFBLElBQ2QsQ0FBQztBQUNELFNBQUtDLEdBQXNCO0FBQUEsRUFDN0I7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU0EsT0FBTyxZQUFZLElBQTRCO0FBQzdDLFFBQUksQ0FBQyxLQUFLQyxJQUFZO0FBQ3BCLFdBQUtBLEtBQWEsSUFBSSxpQkFBZ0IsRUFBRTtBQUFBLElBQzFDO0FBRUEsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBU1FILEdBQXFCLFFBQWdCLE1BQWM7QUFDekQsVUFBTSxLQUFLLEtBQUtGO0FBQ2hCLFFBQUk7QUFFSixZQUFRLE1BQU07QUFBQSxNQUNaLEtBQUssR0FBRztBQUNOLGFBQUtNLEtBQWlCLEdBQUcsYUFBYSxJQUFJO0FBQzFDLGlCQUFTLEtBQUtBO0FBQ2Q7QUFBQSxNQUNGLEtBQUssR0FBRztBQUNOLGFBQUtDLEtBQW1CLEdBQUcsYUFBYSxJQUFJO0FBQzVDLGlCQUFTLEtBQUtBO0FBQ2Q7QUFBQSxNQUNGO0FBQ0UsZUFBTyxRQUFRLE1BQU0sd0JBQXdCLElBQUksRUFBRTtBQUNuRDtBQUFBLElBQ0o7QUFFQSxPQUFHLGFBQWEsS0FBS04sSUFBWSxNQUFNO0FBQ3ZDLE9BQUcsYUFBYSxRQUFRLE1BQU07QUFDOUIsT0FBRyxjQUFjLE1BQU07QUFBQSxFQUN6QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUVFFLEdBQXFCLG1CQUEyQztBQUN0RSxVQUFNLEtBQUssS0FBS0g7QUFFaEIsUUFBSSxtQkFBbUI7QUFDckIsV0FBS1EsS0FBVyxDQUFDO0FBQ2pCLGlCQUFXLGNBQWMsbUJBQW1CO0FBQzFDLFdBQUcsbUJBQW1CLEtBQUtQLElBQVksa0JBQWtCLFVBQVUsR0FBRyxVQUFVO0FBQ2hGLGFBQUtPLEdBQVMsVUFBVSxJQUFJLGtCQUFrQixVQUFVO0FBQUEsTUFDMUQ7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFTUUosS0FBd0I7QUFDOUIsVUFBTSxLQUFLLEtBQUtKO0FBQ2hCLFFBQUksS0FBS1MsTUFBYSxNQUFNO0FBQzFCLFdBQUtBLEtBQVksQ0FBQztBQUNsQixZQUFNLGVBQWUsR0FBRyxvQkFBb0IsS0FBS1IsSUFBWSxHQUFHLGVBQWU7QUFDL0UsVUFBSSxjQUFjO0FBQ2xCLGVBQVMsSUFBSSxHQUFHLElBQUksY0FBYyxLQUFLO0FBQ3JDLGNBQU0sY0FBYyxHQUFHLGlCQUFpQixLQUFLQSxJQUFZLENBQUM7QUFDMUQsc0JBQWMsWUFBWSxLQUFLLFFBQVEsT0FBTyxFQUFFO0FBQ2hELGFBQUtRLEdBQVcsV0FBVyxJQUFJLEdBQUcsbUJBQW1CLEtBQUtSLElBQVksV0FBVztBQUFBLE1BQ25GO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFtQk8sU0FDTCxnQkFDQSxrQkFDQSxrQkFDQSxzQkFDQSx1QkFDQSxvQkFDQSxxQkFDQTtBQUNBLFVBQU0sS0FBSyxLQUFLRDtBQUNoQixVQUFNLFVBQVUsS0FBS0M7QUFFckIsT0FBRyxjQUFjLEdBQUcsV0FBVyxpQkFBZ0IsaUJBQWlCO0FBQ2hFLE9BQUcsWUFBWSxHQUFHLGtCQUFrQixjQUFjO0FBRWxELE9BQUcsV0FBVyxPQUFPO0FBY3JCLFVBQU0sV0FBVyxHQUFHLGFBQWEsR0FBRyxRQUFRO0FBQzVDLE9BQUcsU0FBUyxHQUFHLEdBQUcsb0JBQW9CLG1CQUFtQjtBQUV6RCxPQUFHLFVBQVUsS0FBS1EsR0FBVyxTQUFTLHNCQUFzQixxQkFBcUI7QUFDakYsT0FBRyxVQUFVLEtBQUtBLEdBQVcsVUFBVSxrQkFBa0IsZ0JBQWdCO0FBQ3pFLE9BQUcsVUFBVSxLQUFLQSxHQUFXLGtCQUFrQixpQkFBZ0IsaUJBQWlCO0FBQ2hGLE9BQUcsV0FBVyxHQUFHLFdBQVcsR0FBRyxFQUFFO0FBR2pDLElBQUMsR0FBV0MsS0FBbUI7QUFFL0IsT0FBRyxTQUFTLFNBQVMsQ0FBQyxHQUFHLFNBQVMsQ0FBQyxHQUFHLFNBQVMsQ0FBQyxHQUFHLFNBQVMsQ0FBQyxDQUFDO0FBQUEsRUFNaEU7QUFDRjtBQUFBO0FBcExhLGlCQUVLLG9CQUFvQjtBQUYvQixJQUFNLGtCQUFOOyIsCiAgIm5hbWVzIjogWyJfX2dsIiwgIl9fcHJvZ3JhbSIsICJfX2F0dGFjaFNoYWRlclNvdXJjZSIsICJfX2JpbmRBdHRyaWJMb2NhdGlvbiIsICJfX2dldFVuaWZvcm1Mb2NhdGlvbnMiLCAiX19pbnN0YW5jZSIsICJfX3ZlcnRleFNoYWRlciIsICJfX2ZyYWdtZW50U2hhZGVyIiwgIl9fYXR0cmliIiwgIl9fdW5pZm9ybSIsICJfX2NoYW5nZWRQcm9ncmFtIl0KfQo=
