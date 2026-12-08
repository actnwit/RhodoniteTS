// src/webgpu/textures/WebGpuTextureReadbackShaders.ts
var COPY_REGION_SHADER = (
  /* wgsl */
  `
  @group(0) @binding(0) var inputTexture: texture_2d<f32>;
  @group(0) @binding(1) var<uniform> origin: vec2i;

  @vertex
  fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4f {
    var pos = array<vec2f, 4>(
      vec2f(-1.0, -1.0),
      vec2f( 1.0, -1.0),
      vec2f(-1.0,  1.0),
      vec2f( 1.0,  1.0)
    );
    return vec4f(pos[vertexIndex], 0.0, 1.0);
  }

  @fragment
  fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
    // Row 0 of the output (the top of the framebuffer) is row origin.y of the texture.
    let texel = vec2i(floor(position.xy)) + origin;
    let size = vec2i(textureDimensions(inputTexture));
    if (any(texel < vec2i(0)) || any(texel >= size)) {
      return vec4f(0.0);
    }
    return textureLoad(inputTexture, texel, 0);
  }
`
);
export {
  COPY_REGION_SHADER
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS90ZXh0dXJlcy9XZWJHcHVUZXh0dXJlUmVhZGJhY2tTaGFkZXJzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyIvKipcbiAqIENvcGllcyBhIHJlZ2lvbiBvZiBhIDJEIHRleHR1cmUgaW50byBhbiByZ2JhOHVub3JtIGltYWdlLCB0ZXhlbCBieSB0ZXhlbC4gVGV4ZWxzIG91dHNpZGUgdGhlIHRleHR1cmUgYXJlIHplcm8uXG4gKi9cbmV4cG9ydCBjb25zdCBDT1BZX1JFR0lPTl9TSEFERVIgPSAvKiB3Z3NsICovIGBcbiAgQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhciBpbnB1dFRleHR1cmU6IHRleHR1cmVfMmQ8ZjMyPjtcbiAgQGdyb3VwKDApIEBiaW5kaW5nKDEpIHZhcjx1bmlmb3JtPiBvcmlnaW46IHZlYzJpO1xuXG4gIEB2ZXJ0ZXhcbiAgZm4gdmVydGV4TWFpbihAYnVpbHRpbih2ZXJ0ZXhfaW5kZXgpIHZlcnRleEluZGV4OiB1MzIpIC0+IEBidWlsdGluKHBvc2l0aW9uKSB2ZWM0ZiB7XG4gICAgdmFyIHBvcyA9IGFycmF5PHZlYzJmLCA0PihcbiAgICAgIHZlYzJmKC0xLjAsIC0xLjApLFxuICAgICAgdmVjMmYoIDEuMCwgLTEuMCksXG4gICAgICB2ZWMyZigtMS4wLCAgMS4wKSxcbiAgICAgIHZlYzJmKCAxLjAsICAxLjApXG4gICAgKTtcbiAgICByZXR1cm4gdmVjNGYocG9zW3ZlcnRleEluZGV4XSwgMC4wLCAxLjApO1xuICB9XG5cbiAgQGZyYWdtZW50XG4gIGZuIGZyYWdtZW50TWFpbihAYnVpbHRpbihwb3NpdGlvbikgcG9zaXRpb246IHZlYzRmKSAtPiBAbG9jYXRpb24oMCkgdmVjNGYge1xuICAgIC8vIFJvdyAwIG9mIHRoZSBvdXRwdXQgKHRoZSB0b3Agb2YgdGhlIGZyYW1lYnVmZmVyKSBpcyByb3cgb3JpZ2luLnkgb2YgdGhlIHRleHR1cmUuXG4gICAgbGV0IHRleGVsID0gdmVjMmkoZmxvb3IocG9zaXRpb24ueHkpKSArIG9yaWdpbjtcbiAgICBsZXQgc2l6ZSA9IHZlYzJpKHRleHR1cmVEaW1lbnNpb25zKGlucHV0VGV4dHVyZSkpO1xuICAgIGlmIChhbnkodGV4ZWwgPCB2ZWMyaSgwKSkgfHwgYW55KHRleGVsID49IHNpemUpKSB7XG4gICAgICByZXR1cm4gdmVjNGYoMC4wKTtcbiAgICB9XG4gICAgcmV0dXJuIHRleHR1cmVMb2FkKGlucHV0VGV4dHVyZSwgdGV4ZWwsIDApO1xuICB9XG5gO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUdPLElBQU07QUFBQTtBQUFBLEVBQWdDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTsiLAogICJuYW1lcyI6IFtdCn0K
