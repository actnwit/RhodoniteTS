// src/webgpu/textures/WebGpuMipmapShaders.ts
var mipmapShaderWgsl = (
  /* wgsl */
  `
          var<private> pos : array<vec2f, 4> = array<vec2f, 4>(
            vec2f(-1, 1), vec2f(1, 1),
            vec2f(-1, -1), vec2f(1, -1));

          struct VertexOutput {
            @builtin(position) position : vec4f,
            @location(0) texCoord : vec2f,
          };

          @vertex
          fn vertexMain(@builtin(vertex_index) vertexIndex : u32) -> VertexOutput {
            var output : VertexOutput;
            output.texCoord = pos[vertexIndex] * vec2f(0.5, -0.5) + vec2f(0.5);
            output.position = vec4f(pos[vertexIndex], 0, 1);
            return output;
          }

          @group(0) @binding(0) var imgSampler : sampler;
          @group(0) @binding(1) var img : texture_2d<f32>;

          @fragment
          fn fragmentMain(@location(0) texCoord : vec2f) -> @location(0) vec4f {
            return textureSample(img, imgSampler, texCoord);
          }
        `
);
export {
  mipmapShaderWgsl
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS90ZXh0dXJlcy9XZWJHcHVNaXBtYXBTaGFkZXJzLnRzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJleHBvcnQgY29uc3QgbWlwbWFwU2hhZGVyV2dzbCA9IC8qIHdnc2wgKi8gYFxuICAgICAgICAgIHZhcjxwcml2YXRlPiBwb3MgOiBhcnJheTx2ZWMyZiwgND4gPSBhcnJheTx2ZWMyZiwgND4oXG4gICAgICAgICAgICB2ZWMyZigtMSwgMSksIHZlYzJmKDEsIDEpLFxuICAgICAgICAgICAgdmVjMmYoLTEsIC0xKSwgdmVjMmYoMSwgLTEpKTtcblxuICAgICAgICAgIHN0cnVjdCBWZXJ0ZXhPdXRwdXQge1xuICAgICAgICAgICAgQGJ1aWx0aW4ocG9zaXRpb24pIHBvc2l0aW9uIDogdmVjNGYsXG4gICAgICAgICAgICBAbG9jYXRpb24oMCkgdGV4Q29vcmQgOiB2ZWMyZixcbiAgICAgICAgICB9O1xuXG4gICAgICAgICAgQHZlcnRleFxuICAgICAgICAgIGZuIHZlcnRleE1haW4oQGJ1aWx0aW4odmVydGV4X2luZGV4KSB2ZXJ0ZXhJbmRleCA6IHUzMikgLT4gVmVydGV4T3V0cHV0IHtcbiAgICAgICAgICAgIHZhciBvdXRwdXQgOiBWZXJ0ZXhPdXRwdXQ7XG4gICAgICAgICAgICBvdXRwdXQudGV4Q29vcmQgPSBwb3NbdmVydGV4SW5kZXhdICogdmVjMmYoMC41LCAtMC41KSArIHZlYzJmKDAuNSk7XG4gICAgICAgICAgICBvdXRwdXQucG9zaXRpb24gPSB2ZWM0Zihwb3NbdmVydGV4SW5kZXhdLCAwLCAxKTtcbiAgICAgICAgICAgIHJldHVybiBvdXRwdXQ7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDApIHZhciBpbWdTYW1wbGVyIDogc2FtcGxlcjtcbiAgICAgICAgICBAZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyIGltZyA6IHRleHR1cmVfMmQ8ZjMyPjtcblxuICAgICAgICAgIEBmcmFnbWVudFxuICAgICAgICAgIGZuIGZyYWdtZW50TWFpbihAbG9jYXRpb24oMCkgdGV4Q29vcmQgOiB2ZWMyZikgLT4gQGxvY2F0aW9uKDApIHZlYzRmIHtcbiAgICAgICAgICAgIHJldHVybiB0ZXh0dXJlU2FtcGxlKGltZywgaW1nU2FtcGxlciwgdGV4Q29vcmQpO1xuICAgICAgICAgIH1cbiAgICAgICAgYDtcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBTyxJQUFNO0FBQUE7QUFBQSxFQUE4QjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7IiwKICAibmFtZXMiOiBbXQp9Cg==
