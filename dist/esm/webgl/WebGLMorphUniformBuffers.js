import{BlendShapeComponent as n}from"../foundation/components/BlendShape/BlendShapeComponent.js";import{BufferUse as p}from"../foundation/definitions/BufferUse.js";import{VertexAttribute as u}from"../foundation/definitions/VertexAttribute.js";import{Primitive as f}from"../foundation/geometry/Primitive.js";import{CGAPIResourceRepository as r}from"../foundation/renderer/CGAPIResourceRepository.js";var d=class{constructor(e){this.PI=r.InvalidCGAPIResourceUid;this.SI=r.InvalidCGAPIResourceUid;this.BI=!0;this.GI=-1;this.WI=-1;this._I=-1;this.OI=-1;this.EI=-1;this.NI=-1;this.i=e}get morphOffsetsUniformBufferUid(){return this.PI}get morphWeightsUniformBufferUid(){return this.SI}static getMorphedPositionGetter(e){let s=f.getMorphUniformDataTargetNumbers(),t=`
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
    `}load(){let e=!1,s=f.getMorphUniformDataOffsets(),t=Math.max(Math.ceil(s[s.length-1]/4)*4*4,4);if(t!==this.OI){if(this.PI!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.PI),this.PI=r.InvalidCGAPIResourceUid),this.OI=t,this.PI===r.InvalidCGAPIResourceUid){let o=new Uint32Array(t);this.CI=o,this.PI=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.$I()}this.OI=t,e=!0}let i=n._getMorphWeightsUniformBufferFloatCount(this.i);if(i!==this.EI){if(this.SI!==r.InvalidCGAPIResourceUid&&(this.i.webglResourceRepository.deleteUniformBuffer(this.SI),this.SI=r.InvalidCGAPIResourceUid),this.SI===r.InvalidCGAPIResourceUid){let o=new Float32Array(i);this.MI=o,this.SI=this.i.webglResourceRepository.createUniformBufferWithBufferView(o),this.TI(!0)}this.EI=i,e=!0}e&&this.zI()}prerender(){n.updateCount!==this.GI||n.getCountOfBlendShapeComponents(this.i)!==this.NI?(this.TI(),this.GI=n.updateCount,this.NI=n.getCountOfBlendShapeComponents(this.i),this.i.materialRepository._makeShaderInvalidateToMorphMaterials()):this.jI(),this.kI()}destroy(){let e=this.i.webglResourceRepository;this.PI!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.PI),this.PI=r.InvalidCGAPIResourceUid),this.SI!==r.InvalidCGAPIResourceUid&&(e.deleteUniformBuffer(this.SI),this.SI=r.InvalidCGAPIResourceUid)}zI(){this.PI!==r.InvalidCGAPIResourceUid&&this.SI!==r.InvalidCGAPIResourceUid&&this.i.webglResourceRepository.setUniformBlockBindingForMorphOffsetsAndWeightsWithoutShaderProgram(this.PI,this.SI)}kI(){let e=f.getPrimitiveCountHasMorph();(e!==this.WI||this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData!==this._I)&&(this.$I(),this._I=this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData,this.WI=e)}$I(){let e=f.getMorphUniformDataOffsets();for(let t=0;t<f.getPrimitiveCountHasMorph();t++){let i=f.getPrimitiveHasMorph(t);if(i!=null)for(let o=0;o<i.targets.length;o++){let h=i.targets[o].get(u.Position.XYZ),m=this.i.memoryManager.getByteOffsetOfExistingBuffers(p.GPUVertexData,h.bufferView.buffer.indexOfTheBufferUsage);this.CI[e[t]+o]=(this.i.engineState.totalSizeOfGPUShaderDataStorageExceptMorphData+m+h.byteOffsetInBuffer)/4/4}else break}let s=e[e.length-1];this.i.webglResourceRepository.updateUniformBuffer(this.PI,this.CI,0,s)}TI(e=!1){let t=this.i.memoryManager.getBuffer(p.GPUVertexData);if(t==null||t.takenSizeInByte===0)return;let i=n._writeMorphWeightsUniformArray(this.i,this.MI,e);this.BI=!1,i>0&&this.HI(i)}HI(e){this.i.webglResourceRepository.updateUniformBuffer(this.SI,this.MI,0,e)}jI(){if(this.BI||this.MI==null)return;this.BI=!0;let e=n._settlePreviousMorphWeights(this.i,this.MI);e>0&&this.HI(e)}};export{d as WebGLMorphUniformBuffers};
