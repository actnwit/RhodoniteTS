

/* shaderity: @{glslPrecision} */

/* shaderity: @{definitions} */

/* shaderity: @{prerequisites} */

/* shaderity: @{vertexIn} */

uniform sampler2D u_baseColorTexture; // initialValue=(1,white)
uniform bool u_enableLinearToSrgb; // initialValue=true, min=0, max=1, valueStep=1

/* shaderity: @{renderTargetBegin} */

/* shaderity: @{getters} */




void main ()
{

/* shaderity: @{mainPrerequisites} */

vec4 baseColor = texture(u_baseColorTexture, v_texcoord_0);

if (get_enableLinearToSrgb(materialSID, 0u)) {
  baseColor.rgb = linearToSrgb(baseColor.rgb);
}

rt0 = baseColor;



}
