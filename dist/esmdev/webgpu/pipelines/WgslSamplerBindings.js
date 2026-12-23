// src/webgpu/pipelines/WgslSamplerBindings.ts
import { getTextureAndSamplerNames } from "../../foundation/helpers/ShaderHelper.js";
var samplerNamePrefix = "rnMaterialSampler";
function applyWgslSamplerAssignment(code, assignment) {
  const tokens = tokenizeWgsl(code);
  let prefix = samplerNamePrefix;
  while (tokens.some((token) => token.text.startsWith(prefix))) {
    prefix += "_";
  }
  const bindingBySamplerName = /* @__PURE__ */ new Map();
  for (const [semantic, binding] of assignment.bindings) {
    const { samplerName } = getTextureAndSamplerNames(semantic.replace(".", "_"));
    bindingBySamplerName.set(samplerName, binding);
  }
  const result = bindingBySamplerName.size > 0 ? replaceModuleScopeReferences(code, tokens, (name) => {
    const binding = bindingBySamplerName.get(name);
    return binding === void 0 ? void 0 : `${prefix}${binding}`;
  }) : code;
  let declarations = "";
  for (let binding = 0; binding < assignment.count; binding++) {
    declarations += `@group(2) @binding(${binding}) var ${prefix}${binding}: sampler;
`;
  }
  return `${result}
${declarations}`;
}
var wgslTokenPattern = /[\p{XID_Start}_]\p{XID_Continue}*|[0-9][\p{XID_Continue}.]*|\S/uy;
var identifierPattern = /^[\p{XID_Start}_]/u;
function tokenizeWgsl(code) {
  const tokens = [];
  let index = 0;
  while (index < code.length) {
    if (/\s/.test(code[index])) {
      index++;
    } else if (code.startsWith("//", index)) {
      const end = code.indexOf("\n", index);
      index = end === -1 ? code.length : end + 1;
    } else if (code.startsWith("/*", index)) {
      let depth = 1;
      index += 2;
      while (index < code.length && depth > 0) {
        if (code.startsWith("/*", index)) {
          depth++;
          index += 2;
        } else if (code.startsWith("*/", index)) {
          depth--;
          index += 2;
        } else {
          index++;
        }
      }
    } else {
      wgslTokenPattern.lastIndex = index;
      const text = wgslTokenPattern.exec(code)[0];
      tokens.push({ text, start: index });
      index += text.length;
    }
  }
  return tokens;
}
function replaceModuleScopeReferences(code, tokens, rename) {
  var _a, _b, _c, _d, _e, _f;
  const scopes = [];
  let functionState = "none";
  let parameters = /* @__PURE__ */ new Set();
  let parenthesisDepth = 0;
  let angleDepth = 0;
  let isStructHeader = false;
  let pendingDeclaration;
  let result = "";
  let copiedUntil = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { text, start } = tokens[i];
    const previous = (_a = tokens[i - 1]) == null ? void 0 : _a.text;
    const next = (_b = tokens[i + 1]) == null ? void 0 : _b.text;
    const currentNames = (_c = scopes[scopes.length - 1]) == null ? void 0 : _c.names;
    if (functionState === "parameters") {
      if (text === "(") {
        parenthesisDepth++;
      } else if (text === ")") {
        parenthesisDepth--;
        if (parenthesisDepth === 0) {
          functionState = "body";
        }
      } else if (text === "<") {
        angleDepth++;
      } else if (text === ">") {
        angleDepth--;
      } else if (parenthesisDepth === 1 && angleDepth === 0 && next === ":" && identifierPattern.test(text)) {
        parameters.add(text);
        continue;
      }
    } else if (text === "fn" && scopes.length === 0) {
      functionState = "header";
      parameters = /* @__PURE__ */ new Set();
      continue;
    } else if (functionState === "header" && text === "(") {
      functionState = "parameters";
      parenthesisDepth = 1;
      angleDepth = 0;
      continue;
    } else if (text === "struct" && scopes.length === 0) {
      isStructHeader = true;
      continue;
    } else if (text === "for" && currentNames != null) {
      scopes.push({ names: /* @__PURE__ */ new Set(), isForStatement: true });
      continue;
    } else if (text === "{") {
      if (functionState === "body") {
        scopes.push({ names: parameters, isForStatement: false });
        functionState = "none";
      } else if (isStructHeader) {
        scopes.push({ names: null, isForStatement: false });
        isStructHeader = false;
      } else {
        scopes.push({ names: currentNames === null ? null : /* @__PURE__ */ new Set(), isForStatement: false });
      }
      continue;
    } else if (text === "}") {
      scopes.pop();
      if ((_d = scopes[scopes.length - 1]) == null ? void 0 : _d.isForStatement) {
        scopes.pop();
      }
      continue;
    } else if (text === ";" && pendingDeclaration !== void 0) {
      pendingDeclaration.scope.add(pendingDeclaration.name);
      pendingDeclaration = void 0;
      continue;
    } else if ((text === "let" || text === "var" || text === "const") && currentNames != null) {
      let nameIndex = i + 1;
      if (((_e = tokens[nameIndex]) == null ? void 0 : _e.text) === "<") {
        while (nameIndex < tokens.length && tokens[nameIndex].text !== ">") {
          nameIndex++;
        }
        nameIndex++;
      }
      const name = (_f = tokens[nameIndex]) == null ? void 0 : _f.text;
      if (name !== void 0 && identifierPattern.test(name)) {
        pendingDeclaration = { name, scope: currentNames };
        i = nameIndex;
      }
      continue;
    }
    if (!identifierPattern.test(text) || previous === "." || currentNames === null) {
      continue;
    }
    if (scopes.some((scope) => {
      var _a2;
      return (_a2 = scope.names) == null ? void 0 : _a2.has(text);
    })) {
      continue;
    }
    const replacement = rename(text);
    if (replacement !== void 0) {
      result += code.slice(copiedUntil, start) + replacement;
      copiedUntil = start + text.length;
    }
  }
  return result + code.slice(copiedUntil);
}
export {
  applyWgslSamplerAssignment
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vLi4vLi4vc3JjL3dlYmdwdS9waXBlbGluZXMvV2dzbFNhbXBsZXJCaW5kaW5ncy50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsiaW1wb3J0IHsgZ2V0VGV4dHVyZUFuZFNhbXBsZXJOYW1lcyB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vaGVscGVycy9TaGFkZXJIZWxwZXInO1xuaW1wb3J0IHR5cGUgeyBTYW1wbGVyQXNzaWdubWVudCB9IGZyb20gJy4uLy4uL2ZvdW5kYXRpb24vbWF0ZXJpYWxzL2NvcmUvTWF0ZXJpYWxTYW1wbGVyQXNzaWdubWVudCc7XG5cbmNvbnN0IHNhbXBsZXJOYW1lUHJlZml4ID0gJ3JuTWF0ZXJpYWxTYW1wbGVyJztcblxuLyoqXG4gKiBEZWNsYXJlcyB0aGUgc2FtcGxlciBiaW5kaW5ncyBvZiBhIG1hdGVyaWFsIGluIGEgV0dTTCBtb2R1bGUgYW5kIG1ha2VzIGVhY2ggdGV4dHVyZSdzIHNhbXBsZXIgbmFtZSAoZm9yIGV4YW1wbGVcbiAqIGBiYXNlQ29sb3JTYW1wbGVyYCkgcmVmZXIgdG8gdGhlIGJpbmRpbmcgdGhhdCB0aGUgYXNzaWdubWVudCBnaXZlcyBpdC5cbiAqXG4gKiBXR1NMIGNhbm5vdCBhbGlhcyBhIHNhbXBsZXIgKGEgYGxldGAgY2Fubm90IGhvbGQgb25lKSBhbmQgdHdvIHZhcmlhYmxlcyBjYW5ub3Qgc2hhcmUgYSBncm91cCBhbmQgYmluZGluZywgc28gdGhlXG4gKiBuYW1lcyBhcmUgcmVwbGFjZWQgaW4gdGhlIHNvdXJjZS4gTW9kdWxlLXNjb3BlIGRlY2xhcmF0aW9ucyBjYW4gZm9sbG93IHRoZWlyIHVzZXMsIHNvIHRoZSBkZWNsYXJhdGlvbnMgYXJlIGFwcGVuZGVkLlxuICogT25seSByZWZlcmVuY2VzIHRvIHRoZSBtb2R1bGUtc2NvcGUgc2FtcGxlciBhcmUgcmVwbGFjZWQ6IGEgZnVuY3Rpb24gcGFyYW1ldGVyIG9yIGxvY2FsIGRlY2xhcmF0aW9uIHdpdGggYSBzYW1wbGVyJ3NcbiAqIG5hbWUgKGFuZCBpdHMgdXNlcykgaXMga2VwdCwgYXMgYXJlIG1lbWJlciBuYW1lcywgc28gdGhhdCB0d28gbG9jYWxzIG5ldmVyIGVuZCB1cCB3aXRoIHRoZSBzYW1lIG5hbWUuIEEgYmluZGluZyBpc1xuICogbmFtZWQgYHJuTWF0ZXJpYWxTYW1wbGVyPGJpbmRpbmc+YCwgd2l0aCB1bmRlcnNjb3JlcyBhZGRlZCB0byB0aGUgcHJlZml4IHdoaWxlIGFuIGlkZW50aWZpZXIgb2YgdGhlIG1vZHVsZSBzdGFydHNcbiAqIHdpdGggaXQsIHNvIHRoYXQgbm8gZGVjbGFyYXRpb24gb2YgdGhlIG1vZHVsZSBjYW4gY2FwdHVyZSBhIHJlcGxhY2VkIHJlZmVyZW5jZS5cbiAqXG4gKiBAcGFyYW0gY29kZSAtIFRoZSBwcmVwcm9jZXNzZWQgV0dTTCBtb2R1bGVcbiAqIEBwYXJhbSBhc3NpZ25tZW50IC0gVGhlIHNhbXBsZXIgYmluZGluZ3Mgb2YgdGhlIG1hdGVyaWFsJ3MgdGV4dHVyZXNcbiAqIEByZXR1cm5zIFRoZSBtb2R1bGUgd2l0aCB0aGUgc2FtcGxlciBkZWNsYXJhdGlvbnNcbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGFwcGx5V2dzbFNhbXBsZXJBc3NpZ25tZW50KGNvZGU6IHN0cmluZywgYXNzaWdubWVudDogU2FtcGxlckFzc2lnbm1lbnQpOiBzdHJpbmcge1xuICBjb25zdCB0b2tlbnMgPSB0b2tlbml6ZVdnc2woY29kZSk7XG4gIGxldCBwcmVmaXggPSBzYW1wbGVyTmFtZVByZWZpeDtcbiAgd2hpbGUgKHRva2Vucy5zb21lKHRva2VuID0+IHRva2VuLnRleHQuc3RhcnRzV2l0aChwcmVmaXgpKSkge1xuICAgIHByZWZpeCArPSAnXyc7XG4gIH1cbiAgY29uc3QgYmluZGluZ0J5U2FtcGxlck5hbWUgPSBuZXcgTWFwPHN0cmluZywgbnVtYmVyPigpO1xuICBmb3IgKGNvbnN0IFtzZW1hbnRpYywgYmluZGluZ10gb2YgYXNzaWdubWVudC5iaW5kaW5ncykge1xuICAgIGNvbnN0IHsgc2FtcGxlck5hbWUgfSA9IGdldFRleHR1cmVBbmRTYW1wbGVyTmFtZXMoc2VtYW50aWMucmVwbGFjZSgnLicsICdfJykpO1xuICAgIGJpbmRpbmdCeVNhbXBsZXJOYW1lLnNldChzYW1wbGVyTmFtZSwgYmluZGluZyk7XG4gIH1cbiAgY29uc3QgcmVzdWx0ID1cbiAgICBiaW5kaW5nQnlTYW1wbGVyTmFtZS5zaXplID4gMFxuICAgICAgPyByZXBsYWNlTW9kdWxlU2NvcGVSZWZlcmVuY2VzKGNvZGUsIHRva2VucywgbmFtZSA9PiB7XG4gICAgICAgICAgY29uc3QgYmluZGluZyA9IGJpbmRpbmdCeVNhbXBsZXJOYW1lLmdldChuYW1lKTtcbiAgICAgICAgICByZXR1cm4gYmluZGluZyA9PT0gdW5kZWZpbmVkID8gdW5kZWZpbmVkIDogYCR7cHJlZml4fSR7YmluZGluZ31gO1xuICAgICAgICB9KVxuICAgICAgOiBjb2RlO1xuICBsZXQgZGVjbGFyYXRpb25zID0gJyc7XG4gIGZvciAobGV0IGJpbmRpbmcgPSAwOyBiaW5kaW5nIDwgYXNzaWdubWVudC5jb3VudDsgYmluZGluZysrKSB7XG4gICAgZGVjbGFyYXRpb25zICs9IGBAZ3JvdXAoMikgQGJpbmRpbmcoJHtiaW5kaW5nfSkgdmFyICR7cHJlZml4fSR7YmluZGluZ306IHNhbXBsZXI7XFxuYDtcbiAgfVxuICByZXR1cm4gYCR7cmVzdWx0fVxcbiR7ZGVjbGFyYXRpb25zfWA7XG59XG5cbmludGVyZmFjZSBXZ3NsVG9rZW4ge1xuICB0ZXh0OiBzdHJpbmc7XG4gIHN0YXJ0OiBudW1iZXI7XG59XG5cbi8qKlxuICogSWRlbnRpZmllcnMgKFVuaWNvZGUsIGFzIFdHU0wgZGVmaW5lcyB0aGVtOiBYSURfU3RhcnQgb3IgYW4gdW5kZXJzY29yZSwgdGhlbiBYSURfQ29udGludWUpLCBudW1iZXJzIChzbyB0aGF0IGAweDFmYFxuICogaXMgbm90IHJlYWQgYXMgYW4gaWRlbnRpZmllcikgYW5kIHNpbmdsZSBjb2RlIHBvaW50cy5cbiAqL1xuY29uc3Qgd2dzbFRva2VuUGF0dGVybiA9IC9bXFxwe1hJRF9TdGFydH1fXVxccHtYSURfQ29udGludWV9KnxbMC05XVtcXHB7WElEX0NvbnRpbnVlfS5dKnxcXFMvdXk7XG5jb25zdCBpZGVudGlmaWVyUGF0dGVybiA9IC9eW1xccHtYSURfU3RhcnR9X10vdTtcblxuLyoqXG4gKiBTcGxpdHMgYSBXR1NMIG1vZHVsZSBpbnRvIHRva2Vucywgd2l0aG91dCBpdHMgY29tbWVudHMuIEJsb2NrIGNvbW1lbnRzIG5lc3QgaW4gV0dTTC5cbiAqL1xuZnVuY3Rpb24gdG9rZW5pemVXZ3NsKGNvZGU6IHN0cmluZyk6IFdnc2xUb2tlbltdIHtcbiAgY29uc3QgdG9rZW5zOiBXZ3NsVG9rZW5bXSA9IFtdO1xuICBsZXQgaW5kZXggPSAwO1xuICB3aGlsZSAoaW5kZXggPCBjb2RlLmxlbmd0aCkge1xuICAgIGlmICgvXFxzLy50ZXN0KGNvZGVbaW5kZXhdKSkge1xuICAgICAgaW5kZXgrKztcbiAgICB9IGVsc2UgaWYgKGNvZGUuc3RhcnRzV2l0aCgnLy8nLCBpbmRleCkpIHtcbiAgICAgIGNvbnN0IGVuZCA9IGNvZGUuaW5kZXhPZignXFxuJywgaW5kZXgpO1xuICAgICAgaW5kZXggPSBlbmQgPT09IC0xID8gY29kZS5sZW5ndGggOiBlbmQgKyAxO1xuICAgIH0gZWxzZSBpZiAoY29kZS5zdGFydHNXaXRoKCcvKicsIGluZGV4KSkge1xuICAgICAgbGV0IGRlcHRoID0gMTtcbiAgICAgIGluZGV4ICs9IDI7XG4gICAgICB3aGlsZSAoaW5kZXggPCBjb2RlLmxlbmd0aCAmJiBkZXB0aCA+IDApIHtcbiAgICAgICAgaWYgKGNvZGUuc3RhcnRzV2l0aCgnLyonLCBpbmRleCkpIHtcbiAgICAgICAgICBkZXB0aCsrO1xuICAgICAgICAgIGluZGV4ICs9IDI7XG4gICAgICAgIH0gZWxzZSBpZiAoY29kZS5zdGFydHNXaXRoKCcqLycsIGluZGV4KSkge1xuICAgICAgICAgIGRlcHRoLS07XG4gICAgICAgICAgaW5kZXggKz0gMjtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICBpbmRleCsrO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIHdnc2xUb2tlblBhdHRlcm4ubGFzdEluZGV4ID0gaW5kZXg7XG4gICAgICBjb25zdCB0ZXh0ID0gd2dzbFRva2VuUGF0dGVybi5leGVjKGNvZGUpIVswXTtcbiAgICAgIHRva2Vucy5wdXNoKHsgdGV4dCwgc3RhcnQ6IGluZGV4IH0pO1xuICAgICAgaW5kZXggKz0gdGV4dC5sZW5ndGg7XG4gICAgfVxuICB9XG4gIHJldHVybiB0b2tlbnM7XG59XG5cbi8qKlxuICogVGhlIG5hbWVzIGRlY2xhcmVkIGluIGFuIG9wZW4gYmxvY2suIEEgZnVuY3Rpb24gYm9keSdzIGJsb2NrIHN0YXJ0cyB3aXRoIGl0cyBwYXJhbWV0ZXJzOyBhIGBmb3JgIHN0YXRlbWVudCBoYXMgYVxuICogc2NvcGUgb2YgaXRzIG93biBmb3IgaXRzIGluaXRpYWxpemVyLCB3aGljaCBlbmRzIHdpdGggdGhlIGxvb3AncyBib2R5OyBhIHN0cnVjdCBib2R5IGRlY2xhcmVzIG5vIGxvY2FscyAoYG5hbWVzYCBpc1xuICogbnVsbCkuXG4gKi9cbmludGVyZmFjZSBXZ3NsU2NvcGUge1xuICBuYW1lczogU2V0PHN0cmluZz4gfCBudWxsO1xuICBpc0ZvclN0YXRlbWVudDogYm9vbGVhbjtcbn1cblxuLyoqXG4gKiBSZXBsYWNlcyB0aGUgaWRlbnRpZmllcnMgb2YgYSBXR1NMIG1vZHVsZSB0aGF0IHJlZmVyIHRvIG1vZHVsZS1zY29wZSBkZWNsYXJhdGlvbnMsIGFzIGByZW5hbWVgIG1hcHMgdGhlbS5cbiAqXG4gKiBGdW5jdGlvbiBwYXJhbWV0ZXJzIGFuZCB0aGUgYGxldGAsIGB2YXJgIGFuZCBgY29uc3RgIGRlY2xhcmF0aW9ucyBvZiBhIGZ1bmN0aW9uIGJvZHkgc2hhZG93IG1vZHVsZS1zY29wZSBuYW1lcyB1bnRpbFxuICogdGhlIGVuZCBvZiB0aGVpciBibG9jayAob3Igb2YgdGhlaXIgYGZvcmAgc3RhdGVtZW50KTsgdGhvc2UgZGVjbGFyYXRpb25zIGFuZCB0aGVpciB1c2VzIGFyZSBrZXB0LCBhcyBhcmUgc3RydWN0XG4gKiBtZW1iZXJzIGFuZCBtZW1iZXIgYWNjZXNzZXMuXG4gKi9cbmZ1bmN0aW9uIHJlcGxhY2VNb2R1bGVTY29wZVJlZmVyZW5jZXMoXG4gIGNvZGU6IHN0cmluZyxcbiAgdG9rZW5zOiByZWFkb25seSBXZ3NsVG9rZW5bXSxcbiAgcmVuYW1lOiAobmFtZTogc3RyaW5nKSA9PiBzdHJpbmcgfCB1bmRlZmluZWRcbik6IHN0cmluZyB7XG4gIGNvbnN0IHNjb3BlczogV2dzbFNjb3BlW10gPSBbXTtcbiAgbGV0IGZ1bmN0aW9uU3RhdGU6ICdub25lJyB8ICdoZWFkZXInIHwgJ3BhcmFtZXRlcnMnIHwgJ2JvZHknID0gJ25vbmUnO1xuICBsZXQgcGFyYW1ldGVycyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBsZXQgcGFyZW50aGVzaXNEZXB0aCA9IDA7XG4gIGxldCBhbmdsZURlcHRoID0gMDtcbiAgbGV0IGlzU3RydWN0SGVhZGVyID0gZmFsc2U7XG4gIC8vIEEgbG9jYWwgZGVjbGFyYXRpb24ncyBuYW1lIGlzIGluIHNjb3BlIGZyb20gdGhlIGVuZCBvZiBpdHMgc3RhdGVtZW50LlxuICBsZXQgcGVuZGluZ0RlY2xhcmF0aW9uOiB7IG5hbWU6IHN0cmluZzsgc2NvcGU6IFNldDxzdHJpbmc+IH0gfCB1bmRlZmluZWQ7XG5cbiAgbGV0IHJlc3VsdCA9ICcnO1xuICBsZXQgY29waWVkVW50aWwgPSAwO1xuICBmb3IgKGxldCBpID0gMDsgaSA8IHRva2Vucy5sZW5ndGg7IGkrKykge1xuICAgIGNvbnN0IHsgdGV4dCwgc3RhcnQgfSA9IHRva2Vuc1tpXTtcbiAgICBjb25zdCBwcmV2aW91cyA9IHRva2Vuc1tpIC0gMV0/LnRleHQ7XG4gICAgY29uc3QgbmV4dCA9IHRva2Vuc1tpICsgMV0/LnRleHQ7XG4gICAgY29uc3QgY3VycmVudE5hbWVzID0gc2NvcGVzW3Njb3Blcy5sZW5ndGggLSAxXT8ubmFtZXM7XG5cbiAgICBpZiAoZnVuY3Rpb25TdGF0ZSA9PT0gJ3BhcmFtZXRlcnMnKSB7XG4gICAgICBpZiAodGV4dCA9PT0gJygnKSB7XG4gICAgICAgIHBhcmVudGhlc2lzRGVwdGgrKztcbiAgICAgIH0gZWxzZSBpZiAodGV4dCA9PT0gJyknKSB7XG4gICAgICAgIHBhcmVudGhlc2lzRGVwdGgtLTtcbiAgICAgICAgaWYgKHBhcmVudGhlc2lzRGVwdGggPT09IDApIHtcbiAgICAgICAgICBmdW5jdGlvblN0YXRlID0gJ2JvZHknO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKHRleHQgPT09ICc8Jykge1xuICAgICAgICBhbmdsZURlcHRoKys7XG4gICAgICB9IGVsc2UgaWYgKHRleHQgPT09ICc+Jykge1xuICAgICAgICBhbmdsZURlcHRoLS07XG4gICAgICB9IGVsc2UgaWYgKHBhcmVudGhlc2lzRGVwdGggPT09IDEgJiYgYW5nbGVEZXB0aCA9PT0gMCAmJiBuZXh0ID09PSAnOicgJiYgaWRlbnRpZmllclBhdHRlcm4udGVzdCh0ZXh0KSkge1xuICAgICAgICBwYXJhbWV0ZXJzLmFkZCh0ZXh0KTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmICh0ZXh0ID09PSAnZm4nICYmIHNjb3Blcy5sZW5ndGggPT09IDApIHtcbiAgICAgIGZ1bmN0aW9uU3RhdGUgPSAnaGVhZGVyJztcbiAgICAgIHBhcmFtZXRlcnMgPSBuZXcgU2V0KCk7XG4gICAgICBjb250aW51ZTtcbiAgICB9IGVsc2UgaWYgKGZ1bmN0aW9uU3RhdGUgPT09ICdoZWFkZXInICYmIHRleHQgPT09ICcoJykge1xuICAgICAgZnVuY3Rpb25TdGF0ZSA9ICdwYXJhbWV0ZXJzJztcbiAgICAgIHBhcmVudGhlc2lzRGVwdGggPSAxO1xuICAgICAgYW5nbGVEZXB0aCA9IDA7XG4gICAgICBjb250aW51ZTtcbiAgICB9IGVsc2UgaWYgKHRleHQgPT09ICdzdHJ1Y3QnICYmIHNjb3Blcy5sZW5ndGggPT09IDApIHtcbiAgICAgIGlzU3RydWN0SGVhZGVyID0gdHJ1ZTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH0gZWxzZSBpZiAodGV4dCA9PT0gJ2ZvcicgJiYgY3VycmVudE5hbWVzICE9IG51bGwpIHtcbiAgICAgIHNjb3Blcy5wdXNoKHsgbmFtZXM6IG5ldyBTZXQoKSwgaXNGb3JTdGF0ZW1lbnQ6IHRydWUgfSk7XG4gICAgICBjb250aW51ZTtcbiAgICB9IGVsc2UgaWYgKHRleHQgPT09ICd7Jykge1xuICAgICAgaWYgKGZ1bmN0aW9uU3RhdGUgPT09ICdib2R5Jykge1xuICAgICAgICBzY29wZXMucHVzaCh7IG5hbWVzOiBwYXJhbWV0ZXJzLCBpc0ZvclN0YXRlbWVudDogZmFsc2UgfSk7XG4gICAgICAgIGZ1bmN0aW9uU3RhdGUgPSAnbm9uZSc7XG4gICAgICB9IGVsc2UgaWYgKGlzU3RydWN0SGVhZGVyKSB7XG4gICAgICAgIHNjb3Blcy5wdXNoKHsgbmFtZXM6IG51bGwsIGlzRm9yU3RhdGVtZW50OiBmYWxzZSB9KTtcbiAgICAgICAgaXNTdHJ1Y3RIZWFkZXIgPSBmYWxzZTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHNjb3Blcy5wdXNoKHsgbmFtZXM6IGN1cnJlbnROYW1lcyA9PT0gbnVsbCA/IG51bGwgOiBuZXcgU2V0KCksIGlzRm9yU3RhdGVtZW50OiBmYWxzZSB9KTtcbiAgICAgIH1cbiAgICAgIGNvbnRpbnVlO1xuICAgIH0gZWxzZSBpZiAodGV4dCA9PT0gJ30nKSB7XG4gICAgICBzY29wZXMucG9wKCk7XG4gICAgICAvLyBUaGUgYm9keSBvZiBhIGZvciBzdGF0ZW1lbnQgY2xvc2VzIHRoZSBzdGF0ZW1lbnQncyBzY29wZSB0b28uXG4gICAgICBpZiAoc2NvcGVzW3Njb3Blcy5sZW5ndGggLSAxXT8uaXNGb3JTdGF0ZW1lbnQpIHtcbiAgICAgICAgc2NvcGVzLnBvcCgpO1xuICAgICAgfVxuICAgICAgY29udGludWU7XG4gICAgfSBlbHNlIGlmICh0ZXh0ID09PSAnOycgJiYgcGVuZGluZ0RlY2xhcmF0aW9uICE9PSB1bmRlZmluZWQpIHtcbiAgICAgIHBlbmRpbmdEZWNsYXJhdGlvbi5zY29wZS5hZGQocGVuZGluZ0RlY2xhcmF0aW9uLm5hbWUpO1xuICAgICAgcGVuZGluZ0RlY2xhcmF0aW9uID0gdW5kZWZpbmVkO1xuICAgICAgY29udGludWU7XG4gICAgfSBlbHNlIGlmICgodGV4dCA9PT0gJ2xldCcgfHwgdGV4dCA9PT0gJ3ZhcicgfHwgdGV4dCA9PT0gJ2NvbnN0JykgJiYgY3VycmVudE5hbWVzICE9IG51bGwpIHtcbiAgICAgIC8vIFNraXAgdGhlIGFkZHJlc3Mgc3BhY2Ugb2YgYSB2YXIgKHZhcjxmdW5jdGlvbj4pIHRvIGl0cyBuYW1lLlxuICAgICAgbGV0IG5hbWVJbmRleCA9IGkgKyAxO1xuICAgICAgaWYgKHRva2Vuc1tuYW1lSW5kZXhdPy50ZXh0ID09PSAnPCcpIHtcbiAgICAgICAgd2hpbGUgKG5hbWVJbmRleCA8IHRva2Vucy5sZW5ndGggJiYgdG9rZW5zW25hbWVJbmRleF0udGV4dCAhPT0gJz4nKSB7XG4gICAgICAgICAgbmFtZUluZGV4Kys7XG4gICAgICAgIH1cbiAgICAgICAgbmFtZUluZGV4Kys7XG4gICAgICB9XG4gICAgICBjb25zdCBuYW1lID0gdG9rZW5zW25hbWVJbmRleF0/LnRleHQ7XG4gICAgICBpZiAobmFtZSAhPT0gdW5kZWZpbmVkICYmIGlkZW50aWZpZXJQYXR0ZXJuLnRlc3QobmFtZSkpIHtcbiAgICAgICAgcGVuZGluZ0RlY2xhcmF0aW9uID0geyBuYW1lLCBzY29wZTogY3VycmVudE5hbWVzIH07XG4gICAgICAgIGkgPSBuYW1lSW5kZXg7XG4gICAgICB9XG4gICAgICBjb250aW51ZTtcbiAgICB9XG5cbiAgICBpZiAoIWlkZW50aWZpZXJQYXR0ZXJuLnRlc3QodGV4dCkgfHwgcHJldmlvdXMgPT09ICcuJyB8fCBjdXJyZW50TmFtZXMgPT09IG51bGwpIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBpZiAoc2NvcGVzLnNvbWUoc2NvcGUgPT4gc2NvcGUubmFtZXM/Lmhhcyh0ZXh0KSkpIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBjb25zdCByZXBsYWNlbWVudCA9IHJlbmFtZSh0ZXh0KTtcbiAgICBpZiAocmVwbGFjZW1lbnQgIT09IHVuZGVmaW5lZCkge1xuICAgICAgcmVzdWx0ICs9IGNvZGUuc2xpY2UoY29waWVkVW50aWwsIHN0YXJ0KSArIHJlcGxhY2VtZW50O1xuICAgICAgY29waWVkVW50aWwgPSBzdGFydCArIHRleHQubGVuZ3RoO1xuICAgIH1cbiAgfVxuICByZXR1cm4gcmVzdWx0ICsgY29kZS5zbGljZShjb3BpZWRVbnRpbCk7XG59XG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQUEsU0FBUyxpQ0FBaUM7QUFHMUMsSUFBTSxvQkFBb0I7QUFpQm5CLFNBQVMsMkJBQTJCLE1BQWMsWUFBdUM7QUFDOUYsUUFBTSxTQUFTLGFBQWEsSUFBSTtBQUNoQyxNQUFJLFNBQVM7QUFDYixTQUFPLE9BQU8sS0FBSyxXQUFTLE1BQU0sS0FBSyxXQUFXLE1BQU0sQ0FBQyxHQUFHO0FBQzFELGNBQVU7QUFBQSxFQUNaO0FBQ0EsUUFBTSx1QkFBdUIsb0JBQUksSUFBb0I7QUFDckQsYUFBVyxDQUFDLFVBQVUsT0FBTyxLQUFLLFdBQVcsVUFBVTtBQUNyRCxVQUFNLEVBQUUsWUFBWSxJQUFJLDBCQUEwQixTQUFTLFFBQVEsS0FBSyxHQUFHLENBQUM7QUFDNUUseUJBQXFCLElBQUksYUFBYSxPQUFPO0FBQUEsRUFDL0M7QUFDQSxRQUFNLFNBQ0oscUJBQXFCLE9BQU8sSUFDeEIsNkJBQTZCLE1BQU0sUUFBUSxVQUFRO0FBQ2pELFVBQU0sVUFBVSxxQkFBcUIsSUFBSSxJQUFJO0FBQzdDLFdBQU8sWUFBWSxTQUFZLFNBQVksR0FBRyxNQUFNLEdBQUcsT0FBTztBQUFBLEVBQ2hFLENBQUMsSUFDRDtBQUNOLE1BQUksZUFBZTtBQUNuQixXQUFTLFVBQVUsR0FBRyxVQUFVLFdBQVcsT0FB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
