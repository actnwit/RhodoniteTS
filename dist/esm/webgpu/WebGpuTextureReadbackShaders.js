var e=`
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
`;export{e as COPY_REGION_SHADER};
