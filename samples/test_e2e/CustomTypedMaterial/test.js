import { doTests } from '../common/testFunc';

const modes = ['webgl2', 'webgpu'];

doTests('CustomTypedMaterial', modes, 0.01);
