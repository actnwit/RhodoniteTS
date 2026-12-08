import{BlendShapeComponent as n}from"../../foundation/components/BlendShape/BlendShapeComponent.js";import{BufferUse as p}from"../../foundation/definitions/BufferUse.js";import{VertexAttribute as u}from"../../foundation/definitions/VertexAttribute.js";import{Primitive as f}from"../../foundation/geometry/Primitive.js";import{CGAPIResourceRepository as r}from"../../foundation/renderer/CGAPIResourceRepository.js";var d=class{constructor(e){this.fI=r.InvalidCGAPIResourceUid;this.II=r.InvalidCGAPIResourceUid;this.PI=!0;this.SI=-1;this.bI=-1;this.MI=-1;this.yI=-1;this.CI=-1;this.DI=-1;this.i=e}get morphOffsetsUniformBufferUid(){return this.fI}get morphWeightsUniformBufferUid(){return this.II}static getMorphedPositionGetter(e){let s=f.getMorphUniformDataTargetNumbers(),t=`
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
    `}load(){let e=!1,s=f.getMorphUniformDataOffsets(),t=Math.max(Math.ceil(s[s.length-1]/4)*4*4,4);if(t!==this.yI){if(this.fI!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.fI),this.fI=r.InvalidCGAPIResourceUid),this.yI=t,this.fI===r.InvalidCGAPIResourceUid){let o=new Uint32Array(t);this.vI=o,this.fI=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.AI()}this.yI=t,e=!0}let i=n._getMorphWeightsUniformBufferFloatCount(this.i);if(i!==this.CI){if(this.II!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.II),this.II=r.InvalidCGAPIResourceUid),this.II===r.InvalidCGAPIResourceUid){let o=new Float32Array(i);this.UI=o,this.II=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.BI(!0)}this.CI=i,e=!0}e&&this.GI()}prerender(){n.updateCount!==this.SI||n.getCountOfBlendShapeComponents(this.i)!==this.DI?(this.BI(),this.SI=n.updateCount,this.DI=n.getCountOfBlendShapeComponents(this.i),this.i.materialRepository._makeShaderInvalidateToMorphMaterials()):this.WI(),this._I()}destroy(){let e=this.i.webglResourceRepository;this.fI!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.fI),this.fI=r.InvalidCGAPIResourceUid),this.II!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.II),this.II=r.InvalidCGAPIResourceUid)}GI(){this.fI!==r.InvalidCGAPIResourceUid&&this.II!==r.InvalidCGAPIResourceUid&&this.i.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(this.fI,this.II)}_I(){let e=f.getPrimitiveCountHasMorph();(e!==this.bI||this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData!==this.MI)&&(this.AI(),this.MI=this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData,this.bI=e)}AI(){let e=f.getMorphUniformDataOffsets();for(let t=0;t<f.getPrimitiveCountHasMorph();t++){let i=f.getPrimitiveHasMorph(t);if(i!=null)for(let o=0;o<i.targets.length;o++){let h=i.targets[o].get(u.Position.XYZ),m=this.i.memoryManager.getByteOffsetOfExistingBuffers(p.GPUVertexData,h.bufferView.buffer.indexOfTheBufferUsage);this.vI[e[t]+o]=(this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData+m+h.byteOffsetInBuffer)/4/4}else break}let s=e[e.length-1];this.i.webglResourceRepository.updateUniformBuffer(this.fI,this.vI,0,s)}BI(e=!1){let t=this.i.memoryManager.getBuffer(p.GPUVertexData);if(t==null||t.takenSizeInByte===0)return;let i=n._writeMorphWeightsUniformArray(this.i,this.UI,e);this.PI=!1,i>0&&this.OI(i)}OI(e){this.i.webglResourceRepository.updateUniformBuffer(this.II,this.UI,0,e)}WI(){if(this.PI||this.UI==null)return;this.PI=!0;let e=n._settlePreviousMorphWeights(this.i,this.UI);e>0&&this.OI(e)}};export{d as WebGLMorphUniformBuffers};
