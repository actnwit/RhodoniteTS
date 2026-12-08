// src/webgpu/textures/WebGpuCubeTextureShaders.ts
var cubeTextureReadWgsl = (
  /* wgsl */
  `
        struct VertexOutput {
          @builtin(position) position: vec4f,
          @location(0) texCoord: vec2f,
        };

        @vertex
        fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> VertexOutput {
          var pos = array<vec2f, 4>(
            vec2f(-1.0, -1.0),
            vec2f( 1.0, -1.0),
            vec2f(-1.0,  1.0),
            vec2f( 1.0,  1.0)
          );

          var output: VertexOutput;
          output.position = vec4f(pos[vertexIndex], 0.0, 1.0);
          output.texCoord = pos[vertexIndex] * 0.5 + 0.5;
          return output;
        }

        @group(0) @binding(0) var cubemapTexture: texture_cube<f32>;
        @group(0) @binding(1) var cubemapSampler: sampler;

        struct Uniforms {
          faceIndex: i32,
          isHdr: i32,
        };
        @group(0) @binding(2) var<uniform> uniforms: Uniforms;

        fn getDirection(face: i32, uv: vec2f) -> vec3f {
          var st = uv * 2.0 - 1.0;
          if (face == 0) { return vec3f( 1.0, -st.y, -st.x); } // +X
          if (face == 1) { return vec3f(-1.0, -st.y,  st.x); } // -X
          if (face == 2) { return vec3f( st.x,  1.0,  st.y); } // +Y
          if (face == 3) { return vec3f( st.x, -1.0, -st.y); } // -Y
          if (face == 4) { return vec3f( st.x, -st.y,  1.0); } // +Z
          return vec3f(-st.x, -st.y, -1.0); // -Z
        }

        @fragment
        fn fragmentMain(input: VertexOutput) -> @location(0) vec4f {
          // Flip Y coordinate to match WebGPU's top-left origin coordinate system
          var flippedTexCoord = vec2f(input.texCoord.x, 1.0 - input.texCoord.y);
          var dir = normalize(getDirection(uniforms.faceIndex, flippedTexCoord));
          var color = textureSample(cubemapTexture, cubemapSampler, dir).rgb;

          // Only apply tone mapping and gamma correction for HDR textures
          // LDR textures (e.g., rgba8unorm) should pass through unchanged
          if (uniforms.isHdr != 0) {
            // Reinhard tone mapping
            color = color / (1.0 + color);

            // Gamma correction
            color = pow(color, vec3f(1.0 / 2.2));
          }

          return vec4f(color, 1.0);
        }
      `
);
export {
  cubeTextureReadWgsl
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS90ZXh0dXJlcy9XZWJHcHVDdWJlVGV4dHVyZVNoYWRlcnMudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImV4cG9ydCBjb25zdCBjdWJlVGV4dHVyZVJlYWRXZ3NsID0gLyogd2dzbCAqLyBgXG4gICAgICAgIHN0cnVjdCBWZXJ0ZXhPdXRwdXQge1xuICAgICAgICAgIEBidWlsdGluKHBvc2l0aW9uKSBwb3NpdGlvbjogdmVjNGYsXG4gICAgICAgICAgQGxvY2F0aW9uKDApIHRleENvb3JkOiB2ZWMyZixcbiAgICAgICAgfTtcblxuICAgICAgICBAdmVydGV4XG4gICAgICAgIGZuIHZlcnRleE1haW4oQGJ1aWx0aW4odmVydGV4X2luZGV4KSB2ZXJ0ZXhJbmRleDogdTMyKSAtPiBWZXJ0ZXhPdXRwdXQge1xuICAgICAgICAgIHZhciBwb3MgPSBhcnJheTx2ZWMyZiwgND4oXG4gICAgICAgICAgICB2ZWMyZigtMS4wLCAtMS4wKSxcbiAgICAgICAgICAgIHZlYzJmKCAxLjAsIC0xLjApLFxuICAgICAgICAgICAgdmVjMmYoLTEuMCwgIDEuMCksXG4gICAgICAgICAgICB2ZWMyZiggMS4wLCAgMS4wKVxuICAgICAgICAgICk7XG5cbiAgICAgICAgICB2YXIgb3V0cHV0OiBWZXJ0ZXhPdXRwdXQ7XG4gICAgICAgICAgb3V0cHV0LnBvc2l0aW9uID0gdmVjNGYocG9zW3ZlcnRleEluZGV4XSwgMC4wLCAxLjApO1xuICAgICAgICAgIG91dHB1dC50ZXhDb29yZCA9IHBvc1t2ZXJ0ZXhJbmRleF0gKiAwLjUgKyAwLjU7XG4gICAgICAgICAgcmV0dXJuIG91dHB1dDtcbiAgICAgICAgfVxuXG4gICAgICAgIEBncm91cCgwKSBAYmluZGluZygwKSB2YXIgY3ViZW1hcFRleHR1cmU6IHRleHR1cmVfY3ViZTxmMzI+O1xuICAgICAgICBAZ3JvdXAoMCkgQGJpbmRpbmcoMSkgdmFyIGN1YmVtYXBTYW1wbGVyOiBzYW1wbGVyO1xuXG4gICAgICAgIHN0cnVjdCBVbmlmb3JtcyB7XG4gICAgICAgICAgZmFjZUluZGV4OiBpMzIsXG4gICAgICAgICAgaXNIZHI6IGkzMixcbiAgICAgICAgfTtcbiAgICAgICAgQGdyb3VwKDApIEBiaW5kaW5nKDIpIHZhcjx1bmlmb3JtPiB1bmlmb3JtczogVW5pZm9ybXM7XG5cbiAgICAgICAgZm4gZ2V0RGlyZWN0aW9uKGZhY2U6IGkzMiwgdXY6IHZlYzJmKSAtPiB2ZWMzZiB7XG4gICAgICAgICAgdmFyIHN0ID0gdXYgKiAyLjAgLSAxLjA7XG4gICAgICAgICAgaWYgKGZhY2UgPT0gMCkgeyByZXR1cm4gdmVjM2YoIDEuMCwgLXN0LnksIC1zdC54KTsgfSAvLyArWFxuICAgICAgICAgIGlmIChmYWNlID09IDEpIHsgcmV0dXJuIHZlYzNmKC0xLjAsIC1zdC55LCAgc3QueCk7IH0gLy8gLVhcbiAgICAgICAgICBpZiAoZmFjZSA9PSAyKSB7IHJldHVybiB2ZWMzZiggc3QueCwgIDEuMCwgIHN0LnkpOyB9IC8vICtZXG4gICAgICAgICAgaWYgKGZhY2UgPT0gMykgeyByZXR1cm4gdmVjM2YoIHN0LngsIC0xLjAsIC1zdC55KTsgfSAvLyAtWVxuICAgICAgICAgIGlmIChmYWNlID09IDQpIHsgcmV0dXJuIHZlYzNmKCBzdC54LCAtc3QueSwgIDEuMCk7IH0gLy8gK1pcbiAgICAgICAgICByZXR1cm4gdmVjM2YoLXN0LngsIC1zdC55LCAtMS4wKTsgLy8gLVpcbiAgICAgICAgfVxuXG4gICAgICAgIEBmcmFnbWVudFxuICAgICAgICBmbiBmcmFnbWVudE1haW4oaW5wdXQ6IFZlcnRleE91dHB1dCkgLT4gQGxvY2F0aW9uKDApIHZlYzRmIHtcbiAgICAgICAgICAvLyBGbGlwIFkgY29vcmRpbmF0ZSB0byBtYXRjaCBXZWJHUFUncyB0b3AtbGVmdCBvcmlnaW4gY29vcmRpbmF0ZSBzeXN0ZW1cbiAgICAgICAgICB2YXIgZmxpcHBlZFRleENvb3JkID0gdmVjMmYoaW5wdXQudGV4Q29vcmQueCwgMS4wIC0gaW5wdXQudGV4Q29vcmQueSk7XG4gICAgICAgICAgdmFyIGRpciA9IG5vcm1hbGl6ZShnZXREaXJlY3Rpb24odW5pZm9ybXMuZmFjZUluZGV4LCBmbGlwcGVkVGV4Q29vcmQpKTtcbiAgICAgICAgICB2YXIgY29sb3IgPSB0ZXh0dXJlU2FtcGxlKGN1YmVtYXBUZXh0dXJlLCBjdWJlbWFwU2FtcGxlciwgZGlyKS5yZ2I7XG5cbiAgICAgICAgICAvLyBPbmx5IGFwcGx5IHRvbmUgbWFwcGluZyBhbmQgZ2FtbWEgY29ycmVjdGlvbiBmb3IgSERSIHRleHR1cmVzXG4gICAgICAgICAgLy8gTERSIHRleHR1cmVzIChlLmcuLCByZ2JhOHVub3JtKSBzaG91bGQgcGFzcyB0aHJvdWdoIHVuY2hhbmdlZFxuICAgICAgICAgIGlmICh1bmlmb3Jtcy5pc0hkciAhPSAwKSB7XG4gICAgICAgICAgICAvLyBSZWluaGFyZCB0b25lIG1hcHBpbmdcbiAgICAgICAgICAgIGNvbG9yID0gY29sb3IgLyAoMS4wICsgY29sb3IpO1xuXG4gICAgICAgICAgICAvLyBHYW1tYSBjb3JyZWN0aW9uXG4gICAgICAgICAgICBjb2xvciA9IHBvdyhjb2xvciwgdmVjM2YoMS4wIC8gMi4yKSk7XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgcmV0dXJuIHZlYzRmKGNvbG9yLCAxLjApO1xuICAgICAgICB9XG4gICAgICBgO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUFPLElBQU07QUFBQTtBQUFBLEVBQWlDO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBOyIsCiAgIm5hbWVzIjogW10KfQo=
