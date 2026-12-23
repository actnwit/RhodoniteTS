import{BlendShapeComponent as n}from"../../foundation/components/BlendShape/BlendShapeComponent.js";import{BufferUse as p}from"../../foundation/definitions/BufferUse.js";import{VertexAttribute as u}from"../../foundation/definitions/VertexAttribute.js";import{Primitive as f}from"../../foundation/geometry/Primitive.js";import{CGAPIResourceRepository as r}from"../../foundation/renderer/CGAPIResourceRepository.js";var d=class{constructor(e){this.tI=r.InvalidCGAPIResourceUid;this.iI=r.InvalidCGAPIResourceUid;this.sI=!0;this.fI=-1;this.aI=-1;this.hI=-1;this.nI=-1;this.mI=-1;this.pI=-1;this.i=e}get morphOffsetsUniformBufferUid(){return this.tI}get morphWeightsUniformBufferUid(){return this.iI}static getMorphedPositionGetter(e){let s=f.getMorphUniformDataTargetNumbers(),t=`
    const int rnMorphUniformDataTargetNumbers[${s.length}] = int[${s.length}](${s.join(", ")});
    `,i=f.getMorphUniformDataOffsets(),o=`
    const int rnMorphUniformDataOffsets[${i.length}] = int[${i.length}](${i.join(", ")});
    `,a=n.getOffsetsInUniform(e),h=`
    const int rnBlendShapeUniformDataOffsets[${a.length}] = int[${a.length}](${a.join(", ")});
    `,m=e._isPreviousMorphWeightsEnabled?`
      vec3 get_previousMorphedPosition(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID] + ${n._getPreviousMorphWeightsOffset(e)};
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];
          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);
          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          position += addPos * morphWeights[idx2 % 4];
        }
        return position;
      }`:"";return`
    #ifdef RN_IS_VERTEX_SHADER
      #ifdef RN_IS_MORPHING
      ${t}
      ${o}
      ${h}
      vec3 get_position(uint vertexId, vec3 basePosition, uint blendShapeComponentSID) {
        int currentPrimitiveIdx = u_currentPrimitiveIdx;
        int offsetInUniform = rnMorphUniformDataOffsets[currentPrimitiveIdx];
        int offsetInUniform2 = rnBlendShapeUniformDataOffsets[blendShapeComponentSID];
        vec3 position = basePosition;
        int scalar_idx = 3 * int(vertexId);
        for (int i=0; i<rnMorphUniformDataTargetNumbers[currentPrimitiveIdx]; i++) {
          int idx = offsetInUniform + i;
          ivec4 offsets = uniformMorphOffsets.data[ idx / 4];
          int offsetPosition = offsets[idx % 4];

          int basePosIn4bytes = offsetPosition * 4 + scalar_idx;
          vec3 addPos = fetchVec3No16BytesAligned(basePosIn4bytes);

          int idx2 = offsetInUniform2 + i;
          vec4 morphWeights = uniformMorphWeights.data[ idx2 / 4];
          float morphWeight = morphWeights[idx2 % 4];

          position += addPos * morphWeight;
        }

        return position;
      }
      ${m}
      #endif
    #endif
    `}load(){let e=!1,s=f.getMorphUniformDataOffsets(),t=Math.max(Math.ceil(s[s.length-1]/4)*4*4,4);if(t!==this.nI){if(this.tI!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.tI),this.tI=r.InvalidCGAPIResourceUid),this.nI=t,this.tI===r.InvalidCGAPIResourceUid){let o=new Uint32Array(t);this.oI=o,this.tI=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.dI()}this.nI=t,e=!0}let i=n._getMorphWeightsUniformBufferFloatCount(this.i);if(i!==this.mI){if(this.iI!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.iI),this.iI=r.InvalidCGAPIResourceUid),this.iI===r.InvalidCGAPIResourceUid){let o=new Float32Array(i);this.rI=o,this.iI=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.uI(!0)}this.mI=i,e=!0}e&&this.lI()}prerender(){n.updateCount!==this.fI||n.getCountOfBlendShapeComponents(this.i)!==this.pI?(this.uI(),this.fI=n.updateCount,this.pI=n.getCountOfBlendShapeComponents(this.i),this.i.materialRepository._makeShaderInvalidateToMorphMaterials()):this.gI(),this.II()}destroy(){let e=this.i.webglResourceRepository;this.tI!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.tI),this.tI=r.InvalidCGAPIResourceUid),this.iI!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.iI),this.iI=r.InvalidCGAPIResourceUid)}lI(){this.tI!==r.InvalidCGAPIResourceUid&&this.iI!==r.InvalidCGAPIResourceUid&&this.i.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(this.tI,this.iI)}II(){let e=f.getPrimitiveCountHasMorph();(e!==this.aI||this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData!==this.hI)&&(this.dI(),this.hI=this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData,this.aI=e)}dI(){let e=f.getMorphUniformDataOffsets();for(let t=0;t<f.getPrimitiveCountHasMorph();t++){let i=f.getPrimitiveHasMorph(t);if(i!=null)for(let o=0;o<i.targets.length;o++){let h=i.targets[o].get(u.Position.XYZ),m=this.i.memoryManager.getByteOffsetOfExistingBuffers(p.GPUVertexData,h.bufferView.buffer.indexOfTheBufferUsage);this.oI[e[t]+o]=(this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData+m+h.byteOffsetInBuffer)/4/4}else break}let s=e[e.length-1];this.i.webglResourceRepository.updateUniformBuffer(this.tI,this.oI,0,s)}uI(e=!1){let t=this.i.memoryManager.getBuffer(p.GPUVertexData);if(t==null||t.takenSizeInByte===0)return;let i=n._writeMorphWeightsUniformArray(this.i,this.rI,e);this.sI=!1,i>0&&this.cI(i)}cI(e){this.i.webglResourceRepository.updateUniformBuffer(this.iI,this.rI,0,e)}gI(){if(this.sI||this.rI==null)return;this.sI=!0;let e=n._settlePreviousMorphWeights(this.i,this.rI);e>0&&this.cI(e)}};export{d as WebGLMorphUniformBuffers};
