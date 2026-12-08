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
var WebGLStereoUtil = class _WebGLStereoUtil {
  /**
   * Creates a new WebGLStereoUtil instance.
   * Initializes the WebGL program with multiview vertex and fragment shaders,
   * sets up attribute locations, and retrieves uniform locations.
   *
   * @param gl - The WebGL2 rendering context to use for operations
   */
  constructor(gl) {
    this.qD = gl;
    this.DE = gl.createProgram();
    this.IE(VSMultiview, gl.VERTEX_SHADER);
    this.IE(FSMultiview, gl.FRAGMENT_SHADER);
    this.qD.linkProgram(this.DE);
    this.JE({
      v_texcoord: 0
    });
    this.KE();
  }
  /**
   * Gets the singleton instance of WebGLStereoUtil.
   * Creates a new instance if one doesn't exist.
   *
   * @param gl - The WebGL2 rendering context to use for the instance
   * @returns The singleton WebGLStereoUtil instance
   */
  static getInstance(gl) {
    if (!this.kj) {
      this.kj = new _WebGLStereoUtil(gl);
    }
    return this.kj;
  }
  /**
   * Attaches and compiles a shader source to the WebGL program.
   *
   * @param source - The shader source code as a string
   * @param type - The shader type (gl.VERTEX_SHADER or gl.FRAGMENT_SHADER)
   * @private
   */
  IE(source, type) {
    const gl = this.qD;
    let shader;
    switch (type) {
      case gl.VERTEX_SHADER:
        this.FE = gl.createShader(type);
        shader = this.FE;
        break;
      case gl.FRAGMENT_SHADER:
        this.GE = gl.createShader(type);
        shader = this.GE;
        break;
      default:
        Logger.default.error(`Invalid Shader Type: ${type}`);
        return;
    }
    gl.attachShader(this.DE, shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
  }
  /**
   * Binds attribute locations for the shader program.
   *
   * @param attribLocationMap - A map of attribute names to their location indices
   * @private
   */
  JE(attribLocationMap) {
    const gl = this.qD;
    if (attribLocationMap) {
      this.HE = {};
      for (const attribName in attribLocationMap) {
        gl.bindAttribLocation(this.DE, attribLocationMap[attribName], attribName);
        this.HE[attribName] = attribLocationMap[attribName];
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
  KE() {
    const gl = this.qD;
    if (this.EE == null) {
      this.EE = {};
      const uniformCount = gl.getProgramParameter(this.DE, gl.ACTIVE_UNIFORMS);
      let uniformName = "";
      for (let i = 0; i < uniformCount; i++) {
        const uniformInfo = gl.getActiveUniform(this.DE, i);
        uniformName = uniformInfo.name.replace("[0]", "");
        this.EE[uniformName] = gl.getUniformLocation(this.DE, uniformName);
      }
    }
  }
  /**
   * A simplified version of the blit method for testing purposes.
   * This method performs the same texture array blitting operation but without
   * modifying various WebGL state settings like depth testing, stencil testing, etc.
   * This can be useful for debugging or when the calling code manages state externally.
   *
   * @param source_texture - The source texture array containing stereo image data
   * @param source_rect_uv_x - The U coordinate offset in normalized texture space (0-1)
   * @param source_rect_uv_y - The V coordinate offset in normalized texture space (0-1)
   * @param source_rect_uv_width - The width of the source rectangle in normalized texture space
   * @param source_rect_uv_height - The height of the source rectangle in normalized texture space
   * @param dest_surface_width - The width of the destination surface in pixels
   * @param dest_surface_height - The height of the destination surface in pixels
   */
  blitFake(source_texture, source_rect_uv_x, source_rect_uv_y, source_rect_uv_width, source_rect_uv_height, dest_surface_width, dest_surface_height) {
    const gl = this.qD;
    const program = this.DE;
    gl.activeTexture(gl.TEXTURE15);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, source_texture);
    gl.useProgram(program);
    const viewport = gl.getParameter(gl.VIEWPORT);
    gl.viewport(0, 0, dest_surface_width, dest_surface_height);
    gl.uniform2f(this.EE.u_scale, source_rect_uv_width, source_rect_uv_height);
    gl.uniform2f(this.EE.u_offset, source_rect_uv_x, source_rect_uv_y);
    gl.uniform1i(this.EE.u_source_texture, 15);
    gl.drawArrays(gl.TRIANGLES, 0, 12);
    gl.rE = true;
    gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
  }
};
export {
  WebGLStereoUtil
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdsL2ZyYW1lL1dlYkdMU3RlcmVvVXRpbC50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiLy8gVGhpcyBpcyBmcm9tIGh0dHBzOi8vZGV2ZWxvcGVyLm9jdWx1cy5jb20vZG9jdW1lbnRhdGlvbi93ZWIvd2ViLW11bHRpdmlldy9cblxuaW1wb3J0IHsgTG9nZ2VyIH0gZnJvbSAnLi4vLi4vZm91bmRhdGlvbi9taXNjL0xvZ2dlcic7XG5cbmNvbnN0IFZTTXVsdGl2aWV3ID0gW1xuICAnI3ZlcnNpb24gMzAwIGVzJyxcbiAgJ3VuaWZvcm0gdmVjMiB1X29mZnNldDsnLFxuICAndW5pZm9ybSB2ZWMyIHVfc2NhbGU7JyxcbiAgJ291dCBtZWRpdW1wIHZlYzMgdl90ZXhjb29yZDsnLFxuXG4gICd2b2lkIG1haW4oKSB7JyxcbiAgLy8gb2Zmc2V0IG9mIGV5ZSBxdWFkIGluIC0xLi4xIHNwYWNlXG4gICcgICAgY29uc3QgZmxvYXQgZXllX29mZnNldF94WzEyXSA9IGZsb2F0WzEyXSAoJyxcbiAgJyAgICAgICAgMC4wLCAwLjAsIDAuMCwgMC4wLCAwLjAsIDAuMCwnLFxuICAnICAgICAgICAxLjAsIDEuMCwgMS4wLCAxLjAsIDEuMCwgMS4wJyxcbiAgJyAgICApOycsXG4gIC8vICB4eSAtIGNvb3JkcyBvZiB0aGUgcXVhZCwgbm9ybWFsaXplZCB0byAwLi4xXG4gIC8vICB4eSAgLSBVViBvZiB0aGUgc291cmNlIHRleHR1cmUgY29vcmRpbmF0ZS5cbiAgLy8gIHogICAtIHRleHR1cmUgbGF5ZXIgKGV5ZSkgaW5kZXggLSAwIG9yIDEuXG4gICcgICAgY29uc3QgdmVjMyBxdWFkX3Bvc2l0aW9uc1sxMl0gPSB2ZWMzWzEyXScsXG4gICcgICAgKCcsXG4gICcgICAgICAgIHZlYzMoMC4wLCAwLjAsIDAuMCksJyxcbiAgJyAgICAgICAgdmVjMygxLjAsIDAuMCwgMC4wKSwnLFxuICAnICAgICAgICB2ZWMzKDAuMCwgMS4wLCAwLjApLCcsXG5cbiAgJyAgICAgICAgdmVjMygwLjAsIDEuMCwgMC4wKSwnLFxuICAnICAgICAgICB2ZWMzKDEuMCwgMC4wLCAwLjApLCcsXG4gICcgICAgICAgIHZlYzMoMS4wLCAxLjAsIDAuMCksJyxcblxuICAnICAgICAgICB2ZWMzKDAuMCwgMC4wLCAxLjApLCcsXG4gICcgICAgICAgIHZlYzMoMS4wLCAwLjAsIDEuMCksJyxcbiAgJyAgICAgICAgdmVjMygwLjAsIDEuMCwgMS4wKSwnLFxuXG4gICcgICAgICAgIHZlYzMoMC4wLCAxLjAsIDEuMCksJyxcbiAgJyAgICAgICAgdmVjMygxLjAsIDAuMCwgMS4wKSwnLFxuICAnICAgICAgICB2ZWMzKDEuMCwgMS4wLCAxLjApJyxcbiAgJyAgICApOycsXG5cbiAgJyAgICBjb25zdCB2ZWMyIHBvc19zY2FsZSA9IHZlYzIoMC41LCAxLjApOycsXG4gICcgICAgdmVjMiBleWVfb2Zmc2V0ID0gdmVjMihleWVfb2Zmc2V0X3hbZ2xfVmVydGV4SURdLCAwLjApOycsXG4gICcgICAgZ2xfUG9zaXRpb24gPSB2ZWM0KCgocXVhZF9wb3NpdGlvbnNbZ2xfVmVydGV4SURdLnh5ICogdV9zY2FsZSArIHVfb2Zmc2V0KSAqIHBvc19zY2FsZSAqIDIuMCkgLSAxLjAgKyBleWVfb2Zmc2V0LCAwLjAsIDEuMCk7JyxcbiAgJyAgICB2X3RleGNvb3JkID0gdmVjMyhxdWFkX3Bvc2l0aW9uc1tnbF9WZXJ0ZXhJRF0ueHkgKiB1X3NjYWxlICsgdV9vZmZzZXQsIHF1YWRfcG9zaXRpb25zW2dsX1ZlcnRleElEXS56KTsnLFxuICAnfScsXG5dLmpvaW4oJ1xcbicpO1xuXG5jb25zdCBGU011bHRpdmlldyA9IFtcbiAgJyN2ZXJzaW9uIDMwMCBlcycsXG4gICd1bmlmb3JtIG1lZGl1bXAgc2FtcGxlcjJEQXJyYXkgdV9zb3VyY2VfdGV4dHVyZTsnLFxuICAnaW4gbWVkaXVtcCB2ZWMzIHZfdGV4Y29vcmQ7JyxcbiAgJ291dCBtZWRpdW1wIHZlYzQgb3V0cHV0X2NvbG9yOycsXG5cbiAgJ3ZvaWQgbWFpbigpJyxcbiAgJ3snLFxuICAnICAgIG91dHB1dF9jb2xvciA9IHRleHR1cmUodV9zb3VyY2VfdGV4dHVyZSwgdl90ZXhjb29yZCk7JyxcbiAgJ30nLFxuXS5qb2luKCdcXG4nKTtcblxuLyoqXG4gKiBBIHV0aWxpdHkgY2xhc3MgZm9yIGhhbmRsaW5nIFdlYkdMIHN0ZXJlbyByZW5kZXJpbmcgb3BlcmF0aW9ucy5cbiAqIFRoaXMgY2xhc3MgcHJvdmlkZXMgZnVuY3Rpb25hbGl0eSBmb3IgYmxpdHRpbmcgdGV4dHVyZSBhcnJheXMgdG8gY3JlYXRlIHN0ZXJlbyBpbWFnZXNcbiAqIGZvciBWUiBhcHBsaWNhdGlvbnMsIHBhcnRpY3VsYXJseSB0aG9zZSB0YXJnZXRpbmcgT2N1bHVzL01ldGEgcGxhdGZvcm1zLlxuICpcbiAqIFRoZSBjbGFzcyBpbXBsZW1lbnRzIG11bHRpdmlldyByZW5kZXJpbmcgdGVjaG5pcXVlcyB0byBlZmZpY2llbnRseSByZW5kZXJcbiAqIHN0ZXJlbyBjb250ZW50IGJ5IHVzaW5nIHRleHR1cmUgYXJyYXlzIHdoZXJlIGVhY2ggbGF5ZXIgcmVwcmVzZW50cyBhIGRpZmZlcmVudCBleWUgdmlldy5cbiAqL1xuZXhwb3J0IGNsYXNzIFdlYkdMU3RlcmVvVXRpbCB7XG4gIHByaXZhdGUgc3RhdGljIF9faW5zdGFuY2U6IFdlYkdMU3RlcmVvVXRpbDtcbiAgcHJpdmF0ZSBfX2dsOiBXZWJHTDJSZW5kZXJpbmdDb250ZXh0O1xuICAvLyBwcml2YXRlIF9fdmFvOiBXZWJHTFZlcnRleEFycmF5T2JqZWN0O1xuICBwcml2YXRlIF9fdmVydGV4U2hhZGVyPzogV2ViR0xTaGFkZXI7XG4gIHByaXZhdGUgX19mcmFnbWVudFNoYWRlcj86IFdlYkdMU2hhZGVyO1xuICBwcml2YXRlIF9fcHJvZ3JhbT86IFdlYkdMUHJvZ3JhbTtcbiAgcHJpdmF0ZSBfX2F0dHJpYj86IFJlY29yZDxzdHJpbmcsIG51bWJlcj47XG4gIHByaXZhdGUgX191bmlmb3JtPzogUmVjb3JkPHN0cmluZywgV2ViR0xVbmlmb3JtTG9jYXRpb24+O1xuXG4gIC8qKlxuICAgKiBDcmVhdGVzIGEgbmV3IFdlYkdMU3RlcmVvVXRpbCBpbnN0YW5jZS5cbiAgICogSW5pdGlhbGl6ZXMgdGhlIFdlYkdMIHByb2dyYW0gd2l0aCBtdWx0aXZpZXcgdmVydGV4IGFuZCBmcmFnbWVudCBzaGFkZXJzLFxuICAgKiBzZXRzIHVwIGF0dHJpYnV0ZSBsb2NhdGlvbnMsIGFuZCByZXRyaWV2ZXMgdW5pZm9ybSBsb2NhdGlvbnMuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHQgdG8gdXNlIGZvciBvcGVyYXRpb25zXG4gICAqL1xuICBjb25zdHJ1Y3RvcihnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCkge1xuICAgIHRoaXMuX19nbCA9IGdsO1xuICAgIC8vIHRoaXMuX192YW8gPSBnbC5jcmVhdGVWZXJ0ZXhBcnJheSgpITtcbiAgICB0aGlzLl9fcHJvZ3JhbSA9IGdsLmNyZWF0ZVByb2dyYW0oKSE7XG4gICAgdGhpcy5fX2F0dGFjaFNoYWRlclNvdXJjZShWU011bHRpdmlldywgZ2wuVkVSVEVYX1NIQURFUik7XG4gICAgdGhpcy5fX2F0dGFjaFNoYWRlclNvdXJjZShGU011bHRpdmlldywgZ2wuRlJBR01FTlRfU0hBREVSKTtcbiAgICB0aGlzLl9fZ2wubGlua1Byb2dyYW0odGhpcy5fX3Byb2dyYW0pO1xuICAgIHRoaXMuX19iaW5kQXR0cmliTG9jYXRpb24oe1xuICAgICAgdl90ZXhjb29yZDogMCxcbiAgICB9KTtcbiAgICB0aGlzLl9fZ2V0VW5pZm9ybUxvY2F0aW9ucygpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBXZWJHTFN0ZXJlb1V0aWwuXG4gICAqIENyZWF0ZXMgYSBuZXcgaW5zdGFuY2UgaWYgb25lIGRvZXNuJ3QgZXhpc3QuXG4gICAqXG4gICAqIEBwYXJhbSBnbCAtIFRoZSBXZWJHTDIgcmVuZGVyaW5nIGNvbnRleHQgdG8gdXNlIGZvciB0aGUgaW5zdGFuY2VcbiAgICogQHJldHVybnMgVGhlIHNpbmdsZXRvbiBXZWJHTFN0ZXJlb1V0aWwgaW5zdGFuY2VcbiAgICovXG4gIHN0YXRpYyBnZXRJbnN0YW5jZShnbDogV2ViR0wyUmVuZGVyaW5nQ29udGV4dCkge1xuICAgIGlmICghdGhpcy5fX2luc3RhbmNlKSB7XG4gICAgICB0aGlzLl9faW5zdGFuY2UgPSBuZXcgV2ViR0xTdGVyZW9VdGlsKGdsKTtcbiAgICB9XG5cbiAgICByZXR1cm4gdGhpcy5fX2luc3RhbmNlO1xuICB9XG5cbiAgLyoqXG4gICAqIEF0dGFjaGVzIGFuZCBjb21waWxlcyBhIHNoYWRlciBzb3VyY2UgdG8gdGhlIFdlYkdMIHByb2dyYW0uXG4gICAqXG4gICAqIEBwYXJhbSBzb3VyY2UgLSBUaGUgc2hhZGVyIHNvdXJjZSBjb2RlIGFzIGEgc3RyaW5nXG4gICAqIEBwYXJhbSB0eXBlIC0gVGhlIHNoYWRlciB0eXBlIChnbC5WRVJURVhfU0hBREVSIG9yIGdsLkZSQUdNRU5UX1NIQURFUilcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19hdHRhY2hTaGFkZXJTb3VyY2Uoc291cmNlOiBzdHJpbmcsIHR5cGU6IG51bWJlcikge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsO1xuICAgIGxldCBzaGFkZXI6IFdlYkdMU2hhZGVyO1xuXG4gICAgc3dpdGNoICh0eXBlKSB7XG4gICAgICBjYXNlIGdsLlZFUlRFWF9TSEFERVI6XG4gICAgICAgIHRoaXMuX192ZXJ0ZXhTaGFkZXIgPSBnbC5jcmVhdGVTaGFkZXIodHlwZSkhO1xuICAgICAgICBzaGFkZXIgPSB0aGlzLl9fdmVydGV4U2hhZGVyO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgZ2wuRlJBR01FTlRfU0hBREVSOlxuICAgICAgICB0aGlzLl9fZnJhZ21lbnRTaGFkZXIgPSBnbC5jcmVhdGVTaGFkZXIodHlwZSkhO1xuICAgICAgICBzaGFkZXIgPSB0aGlzLl9fZnJhZ21lbnRTaGFkZXI7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgTG9nZ2VyLmRlZmF1bHQuZXJyb3IoYEludmFsaWQgU2hhZGVyIFR5cGU6ICR7dHlwZX1gKTtcbiAgICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGdsLmF0dGFjaFNoYWRlcih0aGlzLl9fcHJvZ3JhbSEsIHNoYWRlcik7XG4gICAgZ2wuc2hhZGVyU291cmNlKHNoYWRlciwgc291cmNlKTtcbiAgICBnbC5jb21waWxlU2hhZGVyKHNoYWRlcik7XG4gIH1cblxuICAvKipcbiAgICogQmluZHMgYXR0cmlidXRlIGxvY2F0aW9ucyBmb3IgdGhlIHNoYWRlciBwcm9ncmFtLlxuICAgKlxuICAgKiBAcGFyYW0gYXR0cmliTG9jYXRpb25NYXAgLSBBIG1hcCBvZiBhdHRyaWJ1dGUgbmFtZXMgdG8gdGhlaXIgbG9jYXRpb24gaW5kaWNlc1xuICAgKiBAcHJpdmF0ZVxuICAgKi9cbiAgcHJpdmF0ZSBfX2JpbmRBdHRyaWJMb2NhdGlvbihhdHRyaWJMb2NhdGlvbk1hcDogUmVjb3JkPHN0cmluZywgbnVtYmVyPikge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsO1xuXG4gICAgaWYgKGF0dHJpYkxvY2F0aW9uTWFwKSB7XG4gICAgICB0aGlzLl9fYXR0cmliID0ge307XG4gICAgICBmb3IgKGNvbnN0IGF0dHJpYk5hbWUgaW4gYXR0cmliTG9jYXRpb25NYXApIHtcbiAgICAgICAgZ2wuYmluZEF0dHJpYkxvY2F0aW9uKHRoaXMuX19wcm9ncmFtISwgYXR0cmliTG9jYXRpb25NYXBbYXR0cmliTmFtZV0sIGF0dHJpYk5hbWUpO1xuICAgICAgICB0aGlzLl9fYXR0cmliW2F0dHJpYk5hbWVdID0gYXR0cmliTG9jYXRpb25NYXBbYXR0cmliTmFtZV07XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgLyoqXG4gICAqIFJldHJpZXZlcyBhbmQgY2FjaGVzIHVuaWZvcm0gbG9jYXRpb25zIGZyb20gdGhlIGNvbXBpbGVkIHNoYWRlciBwcm9ncmFtLlxuICAgKiBUaGlzIG1ldGhvZCBpdGVyYXRlcyB0aHJvdWdoIGFsbCBhY3RpdmUgdW5pZm9ybXMgaW4gdGhlIHByb2dyYW0gYW5kIHN0b3Jlc1xuICAgKiB0aGVpciBsb2NhdGlvbnMgZm9yIGVmZmljaWVudCBhY2Nlc3MgZHVyaW5nIHJlbmRlcmluZy5cbiAgICpcbiAgICogQHByaXZhdGVcbiAgICovXG4gIHByaXZhdGUgX19nZXRVbmlmb3JtTG9jYXRpb25zKCkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsO1xuICAgIGlmICh0aGlzLl9fdW5pZm9ybSA9PSBudWxsKSB7XG4gICAgICB0aGlzLl9fdW5pZm9ybSA9IHt9O1xuICAgICAgY29uc3QgdW5pZm9ybUNvdW50ID0gZ2wuZ2V0UHJvZ3JhbVBhcmFtZXRlcih0aGlzLl9fcHJvZ3JhbSEsIGdsLkFDVElWRV9VTklGT1JNUyk7XG4gICAgICBsZXQgdW5pZm9ybU5hbWUgPSAnJztcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgdW5pZm9ybUNvdW50OyBpKyspIHtcbiAgICAgICAgY29uc3QgdW5pZm9ybUluZm8gPSBnbC5nZXRBY3RpdmVVbmlmb3JtKHRoaXMuX19wcm9ncmFtISwgaSkhO1xuICAgICAgICB1bmlmb3JtTmFtZSA9IHVuaWZvcm1JbmZvLm5hbWUucmVwbGFjZSgnWzBdJywgJycpO1xuICAgICAgICB0aGlzLl9fdW5pZm9ybSFbdW5pZm9ybU5hbWVdID0gZ2wuZ2V0VW5pZm9ybUxvY2F0aW9uKHRoaXMuX19wcm9ncmFtISwgdW5pZm9ybU5hbWUpITtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQSBzaW1wbGlmaWVkIHZlcnNpb24gb2YgdGhlIGJsaXQgbWV0aG9kIGZvciB0ZXN0aW5nIHB1cnBvc2VzLlxuICAgKiBUaGlzIG1ldGhvZCBwZXJmb3JtcyB0aGUgc2FtZSB0ZXh0dXJlIGFycmF5IGJsaXR0aW5nIG9wZXJhdGlvbiBidXQgd2l0aG91dFxuICAgKiBtb2RpZnlpbmcgdmFyaW91cyBXZWJHTCBzdGF0ZSBzZXR0aW5ncyBsaWtlIGRlcHRoIHRlc3RpbmcsIHN0ZW5jaWwgdGVzdGluZywgZXRjLlxuICAgKiBUaGlzIGNhbiBiZSB1c2VmdWwgZm9yIGRlYnVnZ2luZyBvciB3aGVuIHRoZSBjYWxsaW5nIGNvZGUgbWFuYWdlcyBzdGF0ZSBleHRlcm5hbGx5LlxuICAgKlxuICAgKiBAcGFyYW0gc291cmNlX3RleHR1cmUgLSBUaGUgc291cmNlIHRleHR1cmUgYXJyYXkgY29udGFpbmluZyBzdGVyZW8gaW1hZ2UgZGF0YVxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfeCAtIFRoZSBVIGNvb3JkaW5hdGUgb2Zmc2V0IGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZSAoMC0xKVxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfeSAtIFRoZSBWIGNvb3JkaW5hdGUgb2Zmc2V0IGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZSAoMC0xKVxuICAgKiBAcGFyYW0gc291cmNlX3JlY3RfdXZfd2lkdGggLSBUaGUgd2lkdGggb2YgdGhlIHNvdXJjZSByZWN0YW5nbGUgaW4gbm9ybWFsaXplZCB0ZXh0dXJlIHNwYWNlXG4gICAqIEBwYXJhbSBzb3VyY2VfcmVjdF91dl9oZWlnaHQgLSBUaGUgaGVpZ2h0IG9mIHRoZSBzb3VyY2UgcmVjdGFuZ2xlIGluIG5vcm1hbGl6ZWQgdGV4dHVyZSBzcGFjZVxuICAgKiBAcGFyYW0gZGVzdF9zdXJmYWNlX3dpZHRoIC0gVGhlIHdpZHRoIG9mIHRoZSBkZXN0aW5hdGlvbiBzdXJmYWNlIGluIHBpeGVsc1xuICAgKiBAcGFyYW0gZGVzdF9zdXJmYWNlX2hlaWdodCAtIFRoZSBoZWlnaHQgb2YgdGhlIGRlc3RpbmF0aW9uIHN1cmZhY2UgaW4gcGl4ZWxzXG4gICAqL1xuICBwdWJsaWMgYmxpdEZha2UoXG4gICAgc291cmNlX3RleHR1cmU6IFdlYkdMVGV4dHVyZSxcbiAgICBzb3VyY2VfcmVjdF91dl94OiBudW1iZXIsXG4gICAgc291cmNlX3JlY3RfdXZfeTogbnVtYmVyLFxuICAgIHNvdXJjZV9yZWN0X3V2X3dpZHRoOiBudW1iZXIsXG4gICAgc291cmNlX3JlY3RfdXZfaGVpZ2h0OiBudW1iZXIsXG4gICAgZGVzdF9zdXJmYWNlX3dpZHRoOiBudW1iZXIsXG4gICAgZGVzdF9zdXJmYWNlX2hlaWdodDogbnVtYmVyXG4gICkge1xuICAgIGNvbnN0IGdsID0gdGhpcy5fX2dsO1xuICAgIGNvbnN0IHByb2dyYW0gPSB0aGlzLl9fcHJvZ3JhbSE7XG5cbiAgICBnbC5hY3RpdmVUZXh0dXJlKGdsLlRFWFRVUkUxNSk7XG4gICAgZ2wuYmluZFRleHR1cmUoZ2wuVEVYVFVSRV8yRF9BUlJBWSwgc291cmNlX3RleHR1cmUpO1xuXG4gICAgZ2wudXNlUHJvZ3JhbShwcm9ncmFtKTtcblxuICAgIC8vIGNvbnN0IGRlcHRoVGVzdEVuYWJsZWQgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuREVQVEhfVEVTVCk7XG4gICAgLy8gY29uc3QgZGVwdGhNYXNrID0gZ2wuZ2V0UGFyYW1ldGVyKGdsLkRFUFRIX1dSSVRFTUFTSyk7XG5cbiAgICAvLyBnbC5kaXNhYmxlKGdsLlNDSVNTT1JfVEVTVCk7XG4gICAgLy8gaWYgKGRlcHRoVGVzdEVuYWJsZWQpIHtcbiAgICAvLyAgIGdsLmRpc2FibGUoZ2wuREVQVEhfVEVTVCk7XG4gICAgLy8gfVxuICAgIC8vIGdsLmRpc2FibGUoZ2wuU1RFTkNJTF9URVNUKTtcbiAgICAvLyBnbC5jb2xvck1hc2sodHJ1ZSwgdHJ1ZSwgdHJ1ZSwgdHJ1ZSk7XG4gICAgLy8gaWYgKGRlcHRoTWFzaykge1xuICAgIC8vICAgZ2wuZGVwdGhNYXNrKGZhbHNlKTtcbiAgICAvLyB9XG4gICAgY29uc3Qgdmlld3BvcnQgPSBnbC5nZXRQYXJhbWV0ZXIoZ2wuVklFV1BPUlQpO1xuICAgIGdsLnZpZXdwb3J0KDAsIDAsIGRlc3Rfc3VyZmFjZV93aWR0aCwgZGVzdF9zdXJmYWNlX2hlaWdodCk7XG5cbiAgICBnbC51bmlmb3JtMmYodGhpcy5fX3VuaWZvcm0hLnVfc2NhbGUsIHNvdXJjZV9yZWN0X3V2X3dpZHRoLCBzb3VyY2VfcmVjdF91dl9oZWlnaHQpO1xuICAgIGdsLnVuaWZvcm0yZih0aGlzLl9fdW5pZm9ybSEudV9vZmZzZXQsIHNvdXJjZV9yZWN0X3V2X3gsIHNvdXJjZV9yZWN0X3V2X3kpO1xuICAgIGdsLnVuaWZvcm0xaSh0aGlzLl9fdW5pZm9ybSEudV9zb3VyY2VfdGV4dHVyZSwgMTUpO1xuICAgIGdsLmRyYXdBcnJheXMoZ2wuVFJJQU5HTEVTLCAwLCAxMik7XG5cbiAgICAvLyBnbC51c2VQcm9ncmFtKChnbCBhcyBhbnkpLl9fbGFzdFVzZVByb2dyYW0pO1xuICAgIChnbCBhcyBhbnkpLl9fY2hhbmdlZFByb2dyYW0gPSB0cnVlO1xuXG4gICAgZ2wudmlld3BvcnQodmlld3BvcnRbMF0sIHZpZXdwb3J0WzFdLCB2aWV3cG9ydFsyXSwgdmlld3BvcnRbM10pO1xuXG4gICAgLy8gaWYgKGRlcHRoVGVzdEVuYWJsZWQpIHtcbiAgICAvLyAgIGdsLmVuYWJsZShnbC5ERVBUSF9URVNUKTtcbiAgICAvLyB9XG4gICAgLy8gZ2wuZGVwdGhNYXNrKGRlcHRoTWFzayk7XG4gIH1cbn1cbiJdLAogICJtYXBwaW5ncyI6ICI7QUFFQSxTQUFTLGNBQWM7QUFFdkIsSUFBTSxjQUFjO0FBQUEsRUFDbEI7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUE7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFJQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUVBO0FBQUEsRUFDQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFFQTtBQUFBLEVBQ0E7QUFBQSxFQUNBO0FBQUEsRUFDQTtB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QTtBQUNBLFVBQU0sS0FBSyxLQUFLRDtBQUNoQixVQUFNLFVBQVUsS0FBS0M7QUFFckIsT0FBRyxjQUFjLEdBQUcsU0FBUztBQUM3QixPQUFHLFlBQVksR0FBRyxrQkFBa0IsY0FBYztBQUVsRCxPQUFHLFdBQVcsT0FBTztBQWNyQixVQUFNLFdBQVcsR0FBRyxhQUFhLEdBQUcsUUFBUTtBQUM1QyxPQUFHLFNBQVMsR0FBRyxHQUFHLG9CQUFvQixtQkFBbUI7QUFFekQsT0FBRyxVQUFVLEtBQUtRLEdBQVcsU0FBUyxzQkFBc0IscUJBQXFCO0FBQ2pGLE9BQUcsVUFBVSxLQUFLQSxHQUFXLFVBQVUsa0JBQWtCLGdCQUFnQjtBQUN6RSxPQUFHLFVBQVUsS0FBS0EsR0FBVyxrQkFBa0IsRUFBRTtBQUNqRCxPQUFHLFdBQVcsR0FBRyxXQUFXLEdBQUcsRUFBRTtBQUdqQyxJQUFDLEdBQVdDLEtBQW1CO0FBRS9CLE9BQUcsU0FBUyxTQUFTLENBQUMsR0FBRyxTQUFTLENBQUMsR0FBRyxTQUFTLENBQUMsR0FBRyxTQUFTLENBQUMsQ0FBQztBQUFBLEVBTWhFO0FBQ0Y7IiwKICAibmFtZXMiOiBbIl9fZ2wiLCAiX19wcm9ncmFtIiwgIl9fYXR0YWNoU2hhZGVyU291cmNlIiwgIl9fYmluZEF0dHJpYkxvY2F0aW9uIiwgIl9fZ2V0VW5pZm9ybUxvY2F0aW9ucyIsICJfX2luc3RhbmNlIiwgIl9fdmVydGV4U2hhZGVyIiwgIl9fZnJhZ21lbnRTaGFkZXIiLCAiX19hdHRyaWIiLCAiX191bmlmb3JtIiwgIl9fY2hhbmdlZFByb2dyYW0iXQp9Cg==
