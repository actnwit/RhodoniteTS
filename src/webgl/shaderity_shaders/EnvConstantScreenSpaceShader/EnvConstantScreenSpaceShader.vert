/* shaderity: @{enableVertexExtensions} */
/* shaderity: @{glslPrecision} */

/* shaderity: @{definitions} */

/* shaderity: @{vertexInOut} */

/* shaderity: @{prerequisites} */

/* shaderity: @{getters} */

/* shaderity: @{matricesGetters} */

void main()
{

/* shaderity: @{mainPrerequisites} */
/* shaderity: @{fullscreen} */

#ifdef WEBGL2_MULTI_VIEW
  // One multiview draw writes both eye layers. The fragment shader can not read
  // gl_ViewID_OVR, so pass the eye index down with the other varyings.
  v_displayIdx = float(gl_ViewID_OVR);
#endif

}
