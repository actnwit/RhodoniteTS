import { expect, test } from 'vitest';
import {
  computeDeformationBrokenGpuPatterns,
  detectGpuIdentity,
  findComputeDeformationBrokenGpu,
  type GpuIdentity,
  getGpuIdentityStrings,
} from './GpuDriverWorkarounds';

const emptyIdentity: GpuIdentity = {
  adapterVendor: '',
  adapterArchitecture: '',
  adapterDevice: '',
  adapterDescription: '',
  webglRenderer: '',
  webglVendor: '',
};

function identity(overrides: Partial<GpuIdentity>): GpuIdentity {
  return { ...emptyIdentity, ...overrides };
}

test('the compute deformation workaround matches the Adreno 740 (Meta Quest 3 / 3S)', () => {
  expect(findComputeDeformationBrokenGpu(identity({ webglRenderer: 'Adreno (TM) 740' }))).toBe('Adreno (TM) 740');
  expect(findComputeDeformationBrokenGpu(identity({ webglRenderer: 'Qualcomm Adreno 740' }))).toBe(
    'Qualcomm Adreno 740'
  );
  expect(findComputeDeformationBrokenGpu(identity({ adapterDescription: 'Adreno (TM) 740' }))).toBe('Adreno (TM) 740');
});

test('the compute deformation workaround ignores GPUs that were not observed to fail', () => {
  for (const renderer of [
    'Adreno (TM) 650',
    'Adreno (TM) 750',
    'Mali-G715',
    'Apple M2',
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Adreno (TM) 7400',
  ]) {
    expect(findComputeDeformationBrokenGpu(identity({ webglRenderer: renderer }))).toBeUndefined();
  }
});

test('an empty or missing identity matches nothing', () => {
  expect(findComputeDeformationBrokenGpu(identity({}))).toBeUndefined();
  expect(findComputeDeformationBrokenGpu(undefined)).toBeUndefined();
  expect(getGpuIdentityStrings(identity({}))).toEqual([]);
});

test('the identity strings are listed with the most specific first', () => {
  expect(
    getGpuIdentityStrings(
      identity({
        adapterVendor: 'qualcomm',
        adapterArchitecture: 'adreno-740',
        webglRenderer: 'Adreno (TM) 740',
        webglVendor: 'Qualcomm',
      })
    )
  ).toEqual(['adreno-740', 'qualcomm', 'Adreno (TM) 740', 'Qualcomm']);
});

test('the patterns are a narrow, explicit list', () => {
  expect(computeDeformationBrokenGpuPatterns.length).toBe(1);
  expect(computeDeformationBrokenGpuPatterns[0].test('Adreno (TM) 740')).toBe(true);
});

test('detectGpuIdentity returns empty strings instead of throwing when nothing is available', () => {
  const identityWithoutAdapter = detectGpuIdentity(undefined);
  expect(typeof identityWithoutAdapter.adapterVendor).toBe('string');
  expect(typeof identityWithoutAdapter.webglRenderer).toBe('string');
});
