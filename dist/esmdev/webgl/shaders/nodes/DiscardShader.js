// src/webgl/shaders/nodes/DiscardShader.ts
import { RenderBackend } from "../../../foundation/definitions/RenderBackend.js";
import { ShaderNode } from "../../../foundation/definitions/ShaderNode.js";
import { StandardShaderPart } from "../StandardShaderPart.js";
var _DiscardShader = class _DiscardShader extends StandardShaderPart {
  /**
   * Private constructor to enforce singleton pattern.
   */
  constructor() {
    super();
  }
  /**
   * Gets the singleton instance of DiscardShader.
   * Creates a new instance if one doesn't exist.
   *
   * @returns The singleton DiscardShader instance
   */
  static getInstance() {
    if (!this.kj) {
      this.kj = new _DiscardShader();
    }
    return this.kj;
  }
  /**
   * Gets the vertex shader function definitions.
   * Returns a no-op function since discard is not available in vertex shaders.
   *
   * @returns Shader code string containing a no-op conditionalDiscard function
   */
  getVertexShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn conditionalDiscard(condition: bool) {
        // discard is not available in vertex shader
      }
      `;
    }
    return `
      void conditionalDiscard(in bool condition) {
        // discard is not available in vertex shader
      }
      `;
  }
  /**
   * Gets the vertex shader body code.
   * Currently returns empty string as no additional vertex processing is needed.
   *
   * @returns Empty shader body string
   */
  get vertexShaderBody() {
    return "";
  }
  /**
   * Gets the pixel/fragment shader function definitions for conditional discard.
   * Returns appropriate function definition based on the current render backend (WebGL/WebGPU).
   *
   * @returns Shader code string containing the conditionalDiscard function definition
   */
  getPixelShaderDefinitions(engine) {
    if (engine.engineState.currentRenderBackend === RenderBackend.WebGPU) {
      return `
      fn conditionalDiscard(condition: bool) {
        if (condition) {
          discard;
        }
      }
      `;
    }
    return `
      void conditionalDiscard(in bool condition) {
        if (condition) {
          discard;
        }
      }
      `;
  }
  /**
   * Gets the pixel/fragment shader body code.
   * Currently returns empty string as no additional fragment processing is needed.
   *
   * @returns Empty shader body string
   */
  getPixelShaderBody() {
    return "";
  }
  /**
   * Gets the attribute names required by this shader part.
   * DiscardShader doesn't require any specific vertex attributes.
   *
   * @returns Empty array of attribute names
   */
  get attributeNames() {
    return [];
  }
  /**
   * Gets the vertex attribute semantics required by this shader part.
   * DiscardShader doesn't require any specific vertex attribute semantics.
   *
   * @returns Empty array of vertex attribute enums
   */
  get attributeSemantics() {
    return [];
  }
  /**
   * Gets the attribute compositions required by this shader part.
   * DiscardShader doesn't require any specific attribute compositions.
   *
   * @returns Empty array of composition type enums
   */
  get attributeCompositions() {
    return [];
  }
};
_DiscardShader.materialElement = ShaderNode.PBRShading;
var DiscardShader = _DiscardShader;
export {
  DiscardShader
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vLi4vc3JjL3dlYmdsL3NoYWRlcnMvbm9kZXMvRGlzY2FyZFNoYWRlci50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHR5cGUgeyBDb21wb3NpdGlvblR5cGVFbnVtIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9Db21wb3NpdGlvblR5cGUnO1xuaW1wb3J0IHsgUmVuZGVyQmFja2VuZCB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvUmVuZGVyQmFja2VuZCc7XG5pbXBvcnQgeyBTaGFkZXJOb2RlIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9kZWZpbml0aW9ucy9TaGFkZXJOb2RlJztcbmltcG9ydCB0eXBlIHsgVmVydGV4QXR0cmlidXRlRW51bSB9IGZyb20gJy4uLy4uLy4uL2ZvdW5kYXRpb24vZGVmaW5pdGlvbnMvVmVydGV4QXR0cmlidXRlJztcbmltcG9ydCB0eXBlIHsgRW5naW5lIH0gZnJvbSAnLi4vLi4vLi4vZm91bmRhdGlvbi9zeXN0ZW0vRW5naW5lJztcbmltcG9ydCB0eXBlIHsgQXR0cmlidXRlTmFtZXMgfSBmcm9tICcuLi8uLi90eXBlcy9Db21tb25UeXBlcyc7XG5pbXBvcnQgeyBTdGFuZGFyZFNoYWRlclBhcnQgfSBmcm9tICcuLi9TdGFuZGFyZFNoYWRlclBhcnQnO1xuXG4vKipcbiAqIERpc2NhcmRTaGFkZXIgY2xhc3MgcHJvdmlkZXMgdGhlIGNvbmRpdGlvbmFsIGRpc2NhcmQgZnVuY3Rpb24gZm9yIGZyYWdtZW50IHNoYWRlcnMuXG4gKiBUaGlzIGNsYXNzIGhhbmRsZXMgZGlzY2FyZGluZyBmcmFnbWVudHMgYmFzZWQgb24gYSBib29sZWFuIGNvbmRpdGlvbixcbiAqIHN1cHBvcnRpbmcgYm90aCBXZWJHTCBhbmQgV2ViR1BVIHJlbmRlcmluZyBhcHByb2FjaGVzLlxuICpcbiAqIEBleHRlbmRzIFN0YW5kYXJkU2hhZGVyUGFydFxuICovXG5leHBvcnQgY2xhc3MgRGlzY2FyZFNoYWRlciBleHRlbmRzIFN0YW5kYXJkU2hhZGVyUGFydCB7XG4gIHN0YXRpYyBfX2luc3RhbmNlOiBEaXNjYXJkU2hhZGVyO1xuICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IG1hdGVyaWFsRWxlbWVudCA9IFNoYWRlck5vZGUuUEJSU2hhZGluZztcblxuICAvKipcbiAgICogUHJpdmF0ZSBjb25zdHJ1Y3RvciB0byBlbmZvcmNlIHNpbmdsZXRvbiBwYXR0ZXJuLlxuICAgKi9cbiAgcHJpdmF0ZSBjb25zdHJ1Y3RvcigpIHtcbiAgICBzdXBlcigpO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHNpbmdsZXRvbiBpbnN0YW5jZSBvZiBEaXNjYXJkU2hhZGVyLlxuICAgKiBDcmVhdGVzIGEgbmV3IGluc3RhbmNlIGlmIG9uZSBkb2Vzbid0IGV4aXN0LlxuICAgKlxuICAgKiBAcmV0dXJucyBUaGUgc2luZ2xldG9uIERpc2NhcmRTaGFkZXIgaW5zdGFuY2VcbiAgICovXG4gIHN0YXRpYyBnZXRJbnN0YW5jZSgpOiBEaXNjYXJkU2hhZGVyIHtcbiAgICBpZiAoIXRoaXMuX19pbnN0YW5jZSkge1xuICAgICAgdGhpcy5fX2luc3RhbmNlID0gbmV3IERpc2NhcmRTaGFkZXIoKTtcbiAgICB9XG4gICAgcmV0dXJuIHRoaXMuX19pbnN0YW5jZTtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggc2hhZGVyIGZ1bmN0aW9uIGRlZmluaXRpb25zLlxuICAgKiBSZXR1cm5zIGEgbm8tb3AgZnVuY3Rpb24gc2luY2UgZGlzY2FyZCBpcyBub3QgYXZhaWxhYmxlIGluIHZlcnRleCBzaGFkZXJzLlxuICAgKlxuICAgKiBAcmV0dXJucyBTaGFkZXIgY29kZSBzdHJpbmcgY29udGFpbmluZyBhIG5vLW9wIGNvbmRpdGlvbmFsRGlzY2FyZCBmdW5jdGlvblxuICAgKi9cbiAgZ2V0VmVydGV4U2hhZGVyRGVmaW5pdGlvbnMoZW5naW5lOiBFbmdpbmUpIHtcbiAgICBpZiAoZW5naW5lLmVuZ2luZVN0YXRlLmN1cnJlbnRSZW5kZXJCYWNrZW5kID09PSBSZW5kZXJCYWNrZW5kLldlYkdQVSkge1xuICAgICAgcmV0dXJuIGBcbiAgICAgIGZuIGNvbmRpdGlvbmFsRGlzY2FyZChjb25kaXRpb246IGJvb2wpIHtcbiAgICAgICAgLy8gZGlzY2FyZCBpcyBub3QgYXZhaWxhYmxlIGluIHZlcnRleCBzaGFkZXJcbiAgICAgIH1cbiAgICAgIGA7XG4gICAgfVxuICAgIHJldHVybiBgXG4gICAgICB2b2lkIGNvbmRpdGlvbmFsRGlzY2FyZChpbiBib29sIGNvbmRpdGlvbikge1xuICAgICAgICAvLyBkaXNjYXJkIGlzIG5vdCBhdmFpbGFibGUgaW4gdmVydGV4IHNoYWRlclxuICAgICAgfVxuICAgICAgYDtcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSB2ZXJ0ZXggc2hhZGVyIGJvZHkgY29kZS5cbiAgICogQ3VycmVudGx5IHJldHVybnMgZW1wdHkgc3RyaW5nIGFzIG5vIGFkZGl0aW9uYWwgdmVydGV4IHByb2Nlc3NpbmcgaXMgbmVlZGVkLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBzaGFkZXIgYm9keSBzdHJpbmdcbiAgICovXG4gIGdldCB2ZXJ0ZXhTaGFkZXJCb2R5KCkge1xuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBwaXhlbC9mcmFnbWVudCBzaGFkZXIgZnVuY3Rpb24gZGVmaW5pdGlvbnMgZm9yIGNvbmRpdGlvbmFsIGRpc2NhcmQuXG4gICAqIFJldHVybnMgYXBwcm9wcmlhdGUgZnVuY3Rpb24gZGVmaW5pdGlvbiBiYXNlZCBvbiB0aGUgY3VycmVudCByZW5kZXIgYmFja2VuZCAoV2ViR0wvV2ViR1BVKS5cbiAgICpcbiAgICogQHJldHVybnMgU2hhZGVyIGNvZGUgc3RyaW5nIGNvbnRhaW5pbmcgdGhlIGNvbmRpdGlvbmFsRGlzY2FyZCBmdW5jdGlvbiBkZWZpbml0aW9uXG4gICAqL1xuICBnZXRQaXhlbFNoYWRlckRlZmluaXRpb25zKGVuZ2luZTogRW5naW5lKSB7XG4gICAgaWYgKGVuZ2luZS5lbmdpbmVTdGF0ZS5jdXJyZW50UmVuZGVyQmFja2VuZCA9PT0gUmVuZGVyQmFja2VuZC5XZWJHUFUpIHtcbiAgICAgIHJldHVybiBgXG4gICAgICBmbiBjb25kaXRpb25hbERpc2NhcmQoY29uZGl0aW9uOiBib29sKSB7XG4gICAgICAgIGlmIChjb25kaXRpb24pIHtcbiAgICAgICAgICBkaXNjYXJkO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBgO1xuICAgIH1cbiAgICByZXR1cm4gYFxuICAgICAgdm9pZCBjb25kaXRpb25hbERpc2NhcmQoaW4gYm9vbCBjb25kaXRpb24pIHtcbiAgICAgICAgaWYgKGNvbmRpdGlvbikge1xuICAgICAgICAgIGRpc2NhcmQ7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGA7XG4gIH1cblxuICAvKipcbiAgICogR2V0cyB0aGUgcGl4ZWwvZnJhZ21lbnQgc2hhZGVyIGJvZHkgY29kZS5cbiAgICogQ3VycmVudGx5IHJldHVybnMgZW1wdHkgc3RyaW5nIGFzIG5vIGFkZGl0aW9uYWwgZnJhZ21lbnQgcHJvY2Vzc2luZyBpcyBuZWVkZWQuXG4gICAqXG4gICAqIEByZXR1cm5zIEVtcHR5IHNoYWRlciBib2R5IHN0cmluZ1xuICAgKi9cbiAgZ2V0UGl4ZWxTaGFkZXJCb2R5KCkge1xuICAgIHJldHVybiAnJztcbiAgfVxuXG4gIC8qKlxuICAgKiBHZXRzIHRoZSBhdHRyaWJ1dGUgbmFtZXMgcmVxdWlyZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogRGlzY2FyZFNoYWRlciBkb2Vzbid0IHJlcXVpcmUgYW55IHNwZWNpZmljIHZlcnRleCBhdHRyaWJ1dGVzLlxuICAgKlxuICAgKiBAcmV0dXJucyBFbXB0eSBhcnJheSBvZiBhdHRyaWJ1dGUgbmFtZXNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVOYW1lcygpOiBBdHRyaWJ1dGVOYW1lcyB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIHZlcnRleCBhdHRyaWJ1dGUgc2VtYW50aWNzIHJlcXVpcmVkIGJ5IHRoaXMgc2hhZGVyIHBhcnQuXG4gICAqIERpc2NhcmRTaGFkZXIgZG9lc24ndCByZXF1aXJlIGFueSBzcGVjaWZpYyB2ZXJ0ZXggYXR0cmlidXRlIHNlbWFudGljcy5cbiAgICpcbiAgICogQHJldHVybnMgRW1wdHkgYXJyYXkgb2YgdmVydGV4IGF0dHJpYnV0ZSBlbnVtc1xuICAgKi9cbiAgZ2V0IGF0dHJpYnV0ZVNlbWFudGljcygpOiBBcnJheTxWZXJ0ZXhBdHRyaWJ1dGVFbnVtPiB7XG4gICAgcmV0dXJuIFtdO1xuICB9XG5cbiAgLyoqXG4gICAqIEdldHMgdGhlIGF0dHJpYnV0ZSBjb21wb3NpdGlvbnMgcmVxdWlyZWQgYnkgdGhpcyBzaGFkZXIgcGFydC5cbiAgICogRGlzY2FyZFNoYWRlciBkb2Vzbid0IHJlcXVpcmUgYW55IHNwZWNpZmljIGF0dHJpYnV0ZSBjb21wb3NpdGlvbnMuXG4gICAqXG4gICAqIEByZXR1cm5zIEVtcHR5IGFycmF5IG9mIGNvbXBvc2l0aW9uIHR5cGUgZW51bXNcbiAgICovXG4gIGdldCBhdHRyaWJ1dGVDb21wb3NpdGlvbnMoKTogQXJyYXk8Q29tcG9zaXRpb25UeXBlRW51bT4ge1xuICAgIHJldHVybiBbXTtcbiAgfVxufVxuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMscUJBQXFCO0FBQzlCLFNBQVMsa0JBQWtCO0FBSTNCLFNBQVMsMEJBQTBCO0FBUzVCLElBQU0saUJBQU4sTUFBTSx1QkFBc0IsbUJBQW1CO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPNUMsY0FBYztBQUNwQixVQUFNO0FBQUEsRUFDUjtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsT0FBTyxjQUE2QjtBQUNsQyxRQUFJLENBQUMsS0FBS0EsSUFBWTtBQUNwQixXQUFLQSxLQUFhLElBQUksZUFBYztBQUFBLElBQ3RDO0FBQ0EsV0FBTyxLQUFLQTtBQUFBLEVBQ2Q7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQVFBLDJCQUEyQixRQUFnQjtBQUN6QyxRQUFJLE9BQU8sWUFBWSx5QkFBeUIsY0FBYyxRQUFRO0FBQ3BFLGFBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBS1Q7QUFDQSxXQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxFQUtUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLG1CQUFtQjtBQUNyQixXQUFPO0FBQUEsRUFDVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEsMEJBQTBCLFFBQWdCO0FBQ3hDLFFBQUksT0FBTyxZQUFZLHlCQUF5QixjQUFjLFFBQVE7QUFDcEUsYUFBTztBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLElBT1Q7QUFDQSxXQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFPVDtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLEVBUUEscUJBQXFCO0FBQ25CLFdBQU87QUFBQSxFQUNUO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLGlCQUFpQztBQUNuQyxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLHFCQUFpRDtBQUNuRCxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBO0FBQUEsRUFRQSxJQUFJLHdCQUFvRDtBQUN0RCxXQUFPLENBQUM7QUFBQSxFQUNWO0FBQ0Y7QUF2SGEsZUFFWSxrQkFBa0IsV0FBVztBQUYvQyxJQUFNLGdCQUFOOyIsCiAgIm5hbWVzIjogWyJfX2luc3RhbmNlIl0KfQo=
