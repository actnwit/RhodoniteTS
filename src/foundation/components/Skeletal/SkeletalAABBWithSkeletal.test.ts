import { describe, expect, test } from 'vitest';
import { BufferUse } from '../../definitions/BufferUse';
import { ComponentType } from '../../definitions/ComponentType';
import { CompositionType } from '../../definitions/CompositionType';
import { RenderBackend } from '../../definitions/RenderBackend';
import { AABB } from '../../math/AABB';
import { Vector3 } from '../../math/Vector3';
import { Buffer } from '../../memory/Buffer';
import { Engine } from '../../system/Engine';
import { AnimationComponent } from '../Animation/AnimationComponent';
import { AnimationStateRepository } from '../Animation/AnimationStateRepository';
import { createMeshEntity } from '../MeshRenderer/createMeshEntity';
import { createGroupEntity } from '../SceneGraph/createGroupEntity';
import type { SceneGraphComponent } from '../SceneGraph/SceneGraphComponent';
import type { SkeletalComponent } from './SkeletalComponent';
import { SkeletalComponent as SkeletalComponentClass } from './SkeletalComponent';

/**
 * The world AABB with skeletal (read by the frustum culling) is built from the joint matrix that the
 * SkeletalComponent caches. The skinned mesh node itself usually keeps a static world matrix, so the
 * transform hierarchy alone never invalidates that AABB: a moving skeleton has to do it, otherwise the
 * cached AABB stays at the pose of the first frame and the mesh is culled once it leaves that box.
 */

const IDENTITY_MAT4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

let nextJointIndex = 90000;

function createInverseBindMatricesAccessor(jointCount: number) {
  const byteLength = jointCount * 64;
  const buffer = new Buffer({
    byteLength,
    buffer: new ArrayBuffer(byteLength),
    name: 'InverseBindMatrices',
    byteAlign: 4,
    bufferUsage: BufferUse.CPUGeneric,
    indexOfTheBufferUsage: 0,
  });
  const accessor = buffer
    .takeBufferView({ byteLengthToNeed: byteLength, byteStride: 0 })
    .unwrapForce()
    .takeAccessor({
      compositionType: CompositionType.Mat4,
      componentType: ComponentType.Float,
      count: jointCount,
    })
    .unwrapForce();
  const typedArray = accessor.getTypedArray() as Float32Array;
  for (let i = 0; i < jointCount; i++) {
    typedArray.set(IDENTITY_MAT4, i * 16);
  }
  return accessor;
}

function createSkinnedMesh(engine: Engine) {
  const root = createGroupEntity(engine);
  const joint = createGroupEntity(engine);
  root.getSceneGraph().addChild(joint.getSceneGraph());
  joint.getSceneGraph().jointIndex = nextJointIndex++;
  // Joint 0 animated is the case in which the skeleton's own node carries the motion of the model.
  engine.entityRepository.addComponentToEntity(AnimationComponent, joint);

  const meshEntity = createMeshEntity(engine);
  root.getSceneGraph().addChild(meshEntity.getSceneGraph());
  // A mesh of the unit cube. A real primitive would need the shader assets of the built dist, which the
  // source-level unit tests do not load; only the AABB of the mesh is read by getWorldAABBWithSkeletal.
  const meshAABB = new AABB();
  meshAABB.addPosition(Vector3.fromCopy3(-1, -1, -1));
  meshAABB.addPosition(Vector3.fromCopy3(1, 1, 1));
  meshEntity.getMesh().setMesh({ AABB: meshAABB, _belongToMeshComponent: () => {} } as never);

  const skeletal = (
    engine.entityRepository.addComponentToEntity(SkeletalComponentClass, meshEntity) as unknown as {
      getSkeletal: () => SkeletalComponent;
    }
  ).getSkeletal();
  skeletal.setJoints([joint.getSceneGraph()]);
  skeletal.setInverseBindMatricesAccessor(createInverseBindMatricesAccessor(1));

  return { root, joint, meshEntity, skeletal };
}

function moveJoint(joint: ReturnType<typeof createGroupEntity>, x: number) {
  joint.getTransform().localPosition = Vector3.fromCopy3(x, 0, 0);
}

/** Runs one Engine.process() frame boundary and then the SkeletalComponent Logic stage. */
function runSkeletalLogic(engine: Engine, skeletal: SkeletalComponent, joint: SceneGraphComponent) {
  // The TransformComponent Logic stage marks the moved joint dirty.
  joint.setWorldMatrixDirty();
  joint.matrixInner;
  AnimationStateRepository.beginProcessFrame(engine);
  AnimationStateRepository.handleFrameTransitionIfNeeded(engine, AnimationStateRepository.getProcessFrameToken(engine));
  skeletal.$logic();
}

describe('SkeletalComponent world AABB with skeletal', async () => {
  const engine = await Engine.init({
    backend: RenderBackend.None,
    canvas: null as unknown as HTMLCanvasElement,
    notToDisplayRnInfoAtInit: true,
  });

  test('follows a joint that moves', () => {
    const { joint, meshEntity, skeletal } = createSkinnedMesh(engine);

    skeletal.$logic();
    expect(meshEntity.getSceneGraph().worldMergedAABBWithSkeletal.minPoint.x).toBeCloseTo(-1);

    moveJoint(joint, 100);
    runSkeletalLogic(engine, skeletal, joint.getSceneGraph());

    const aabb = meshEntity.getSceneGraph().worldMergedAABBWithSkeletal;
    expect(aabb.minPoint.x).toBeCloseTo(99);
    expect(aabb.maxPoint.x).toBeCloseTo(101);
  });

  test('keeps following a joint while the skin is frustum-culled', () => {
    const { joint, meshEntity, skeletal } = createSkinnedMesh(engine);

    skeletal.$logic();
    // The mesh walked out of the view: the culling stops the skinning, but the AABB has to keep
    // following the pose, otherwise the mesh can never become visible again.
    skeletal._isCulled = true;

    moveJoint(joint, 100);
    runSkeletalLogic(engine, skeletal, joint.getSceneGraph());

    expect(meshEntity.getSceneGraph().worldMergedAABBWithSkeletal.minPoint.x).toBeCloseTo(99);

    skeletal._isCulled = false;
    moveJoint(joint, 200);
    runSkeletalLogic(engine, skeletal, joint.getSceneGraph());

    expect(meshEntity.getSceneGraph().worldMergedAABBWithSkeletal.minPoint.x).toBeCloseTo(199);
  });
});
