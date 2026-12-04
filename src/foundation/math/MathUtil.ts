import type { Count, Size } from '../../types/CommonTypes';
import type { MutableMatrix33 } from './MutableMatrix33';
import type { MutableVector3 } from './MutableVector3';

/**
 * Converts radians to degrees.
 * @param rad - The angle in radians
 * @returns The angle in degrees
 */
function radianToDegree(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Converts degrees to radians.
 * @param deg - The angle in degrees
 * @returns The angle in radians
 */
function degreeToRadian(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Relative tolerance used to decide whether a determinant is numerically zero.
 *
 * The determinant is compared against the product of the row norms, which is
 * an upper bound of |det| (Hadamard's inequality). This makes the check
 * independent of the matrix scale, unlike comparing |det| against a fixed
 * absolute value.
 *
 * Matrix elements are stored as Float32, which carries roughly 1.2e-7 of
 * relative precision. A 4x4 determinant combines four rows, so 1e-6 gives a
 * practical safety margin: a matrix whose inverse would amplify the input
 * error by more than ~1e6 is treated as singular.
 */
const SINGULAR_EPSILON = 1e-6;

/**
 * Relative tolerance used for matrices backed by a Float64Array.
 *
 * Double precision carries roughly 2.2e-16 of relative precision, so a much
 * tighter threshold can be used. This keeps genuinely invertible matrices
 * invertible when the double-precision implementation is used.
 */
const SINGULAR_EPSILON_FLOAT64 = 1e-12;

const BIAS = 1048575; // 2^20 - 1
const HALF_PI = Math.PI / 2;

/**
 * Encode a quaternion (x, y, z, w) into a 64-bit log-quaternion.
 * Returns [lo, hi] as unsigned 32-bit integers.
 */
export function encodeLogQuat(qx: number, qy: number, qz: number, qw: number): number[] {
  // Normalize the input to be safe
  const len = Math.hypot(qx, qy, qz, qw);
  let x = qx / len,
    y = qy / len,
    z = qz / len,
    w = qw / len;

  // q and -q represent the same rotation; force w >= 0
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }

  // Log map: v = axis * (theta / 2) = (xyz / |xyz|) * atan2(|xyz|, w)
  const s = Math.hypot(x, y, z);
  const k = s < 1e-12 ? 1 : Math.atan2(s, w) / s;

  // Offset-binary quantization so that 0 is exactly representable
  const quant = (c: number): number => {
    const i = Math.round(((c * k) / HALF_PI) * BIAS) + BIAS;
    return Math.min(2 * BIAS, Math.max(0, i)); // 0..=2^21-2
  };
  const ix = quant(x),
    iy = quant(y),
    iz = quant(z);

  // Layout: lo = x(21) | y low 11 bits, hi = y high 10 bits | z(21)
  const lo = (ix | ((iy & 0x7ff) << 21)) >>> 0;
  const hi = ((iy >>> 11) | (iz << 10)) >>> 0;
  return [lo, hi];
}

/**
 * Checks whether a determinant should be treated as zero.
 *
 * A plain `det === 0` test only catches exactly singular matrices. In practice
 * a matrix whose determinant is tiny compared with its scale is just as
 * dangerous, because its inverse amplifies rounding errors into garbage.
 *
 * @param det - The determinant of the matrix
 * @param scale - The product of the row norms of the matrix (Hadamard bound)
 * @param epsilon - The relative tolerance (defaults to the Float32 threshold)
 * @returns True if the matrix should be considered singular
 */
function isSingularDet(det: number, scale: number, epsilon: number = SINGULAR_EPSILON): boolean {
  if (!Number.isFinite(det)) {
    return true;
  }
  // A zero matrix has scale 0 and det 0, so this also returns true there.
  return Math.abs(det) <= epsilon * scale;
}

/**
 * Returns the relative singularity tolerance for a typed array element size.
 * @param bytesPerElement - 4 for Float32Array, 8 for Float64Array
 * @returns The relative tolerance to use
 */
function getSingularEpsilon(bytesPerElement: number): number {
  return bytesPerElement === 8 ? SINGULAR_EPSILON_FLOAT64 : SINGULAR_EPSILON;
}

/**
 * Converts a 32-bit floating point number to a 16-bit half-precision float.
 * This implementation is based on the OpenEXR half-precision format with additional rounding.
 * Implementation reference: https://gamedev.stackexchange.com/questions/17326/conversion-of-a-number-from-single-precision-floating-point-representation-to-a/17410#17410
 * @returns A function that converts a number to half-precision float representation
 */
const toHalfFloat = (): ((val: number) => number) => {
  /* This method is faster than the OpenEXR implementation (very often
   * used, eg. in Ogre), with the additional benefit of rounding, inspired
   * by James Tursa?s half-precision code. */
  return function toHalf(val: number) {
    const floatView = new Float32Array(1);
    const int32View = new Int32Array(floatView.buffer);
    floatView[0] = val;
    const x = int32View[0];

    let bits = (x >> 16) & 0x8000; /* Get the sign */
    let m = (x >> 12) & 0x07ff; /* Keep one extra bit for rounding */
    const e = (x >> 23) & 0xff; /* Using int is faster here */

    /* If zero, or denormal, or exponent underflows too much for a denormal
     * half, return signed zero. */
    if (e < 103) {
      return bits;
    }

    /* If NaN, return NaN. If Inf or exponent overflow, return Inf. */
    if (e > 142) {
      bits |= 0x7c00;
      /* If exponent was 0xff and one mantissa bit was set, it means NaN,
       * not Inf, so make sure we set one mantissa bit too. */
      bits |= (e === 255 ? 0 : 1) && x & 0x007fffff;
      return bits;
    }

    /* If exponent underflows but not too much, return a denormal */
    if (e < 113) {
      m |= 0x0800;
      /* Extra rounding may overflow and set mantissa to 0 and exponent
       * to 1, which is OK. */
      bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
      return bits;
    }

    bits |= ((e - 112) << 10) | (m >> 1);
    /* Extra rounding. An overflow will set mantissa to 0 and increment
     * the exponent, which is OK. */
    bits += m & 1;
    return bits;
  };
};

/**
 * Checks whether a number is a power of two.
 * @param x - The number to check
 * @returns True if the number is a power of two, false otherwise
 */
function isPowerOfTwo(x: number): boolean {
  return x > 0 && (x & (x - 1)) === 0;
}

/**
 * Checks whether the given texture dimensions are both powers of two.
 * @param width - The width of the texture
 * @param height - The height of the texture
 * @returns True if both dimensions are powers of two, false otherwise
 */
function isPowerOfTwoTexture(width: Size, height: Size): boolean {
  return isPowerOfTwo(width) && isPowerOfTwo(height);
}

/**
 * Returns the number of levels of the full mip chain of a texture of the given size,
 * including the base level (e.g. 512 x 512 -> 10, 100 x 50 -> 7, 3 x 5 -> 3).
 * Every level halves both dimensions (rounded down, never below 1), and the chain ends
 * at the 1 x 1 level.
 * @param width - The width of the texture
 * @param height - The height of the texture
 * @returns The number of levels from the base level down to 1 x 1
 */
function getMipLevelCount(width: Size, height: Size): number {
  return Math.floor(Math.log2(Math.max(width, height))) + 1;
}

/**
 * Packs a normalized 4D vector into a 2D vector using a specific encoding scheme.
 * All input values must be in the range [-1, 1].
 * @param x - The x component of the vector (range: [-1, 1])
 * @param y - The y component of the vector (range: [-1, 1])
 * @param z - The z component of the vector (range: [-1, 1])
 * @param w - The w component of the vector (range: [-1, 1])
 * @param criteria - The encoding criteria/resolution
 * @returns A 2-element array containing the packed values
 */
function packNormalizedVec4ToVec2(x: number, y: number, z: number, w: number, criteria: number): number[] {
  // range to [0, 1]
  x = (x + 1) / 2.0;
  y = (y + 1) / 2.0;
  z = (z + 1) / 2.0;
  w = (w + 1) / 2.0;

  const ir = Math.floor(x * (criteria - 1.0));
  const ig = Math.floor(y * (criteria - 1.0));
  const irg = ir * criteria + ig;
  const v0 = irg / criteria;

  const ib = Math.floor(z * (criteria - 1.0));
  const ia = Math.floor(w * (criteria - 1.0));
  const iba = ib * criteria + ia;
  const v1 = iba / criteria;
  return [v0, v1];
}

function packSnormVec4ToUVec2(x: number, y: number, z: number, w: number): number[] {
  // vec4 -> two uint32
  return [pack2x16snorm(x, y), pack2x16snorm(z, w)];
}

/**
 * Bit-compatible with WGSL pack2x16snorm (floor(0.5 + 32767 * v)).
 * GLSL packSnorm2x16 uses round(), whose direction for an exact .5 is implementation-defined,
 * but shaders only unpack the data packed here, so the result does not depend on the GPU.
 */
function pack2x16snorm(x: number, y: number): number {
  const q = (v: number) => Math.floor(0.5 + 32767 * Math.min(1, Math.max(-1, v))) & 0xffff;
  return (q(x) | (q(y) << 16)) >>> 0;
}

/**
 * Relative tolerance used to decide whether a scale is uniform: (max - min) <= tolerance * max.
 * The Vec4x1 bone data type, which supports only uniform scale, relies on this decision.
 */
const UNIFORM_SCALE_RELATIVE_TOLERANCE = 1e-3;

/**
 * Checks whether the given three scale components are (almost) uniform.
 * The signs are ignored (only the magnitudes are compared).
 *
 * @param x - The x component of the scale
 * @param y - The y component of the scale
 * @param z - The z component of the scale
 * @returns True if the scale is uniform
 */
function isUniformScale(x: number, y: number, z: number): boolean {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  const max = Math.max(ax, ay, az);
  const min = Math.min(ax, ay, az);
  return max - min <= UNIFORM_SCALE_RELATIVE_TOLERANCE * max;
}

/**
 * The range of log2(scale) that the uniform scale of the Vec4x1 bone data type can represent: [-16, 16].
 * Must match RN_VEC4X1_LOG2_SCALE_RANGE in the shaders (processGeometry.glsl / boneDecode.wgsl).
 */
const VEC4X1_LOG2_SCALE_RANGE = 16;

/**
 * Encodes the magnitude of a uniform scale for the Vec4x1 bone data type.
 *
 * The scale is stored as log2(scale) / 16 in a snorm16 value, and shaders decode it with exp2(value * 16).
 * The relative error is therefore constant (at most about 1.7e-4) over 2^-16 .. 2^16, and 1.0 is exact.
 * Scales out of the range are clamped by the snorm packing: a zero scale (often used to hide a part of a mesh)
 * becomes 2^-16, which keeps the mesh invisible while keeping the skinning matrix invertible for normals.
 *
 * @param scale - The magnitude of the uniform scale (>= 0)
 * @returns The value to be packed as snorm16 (it may be out of [-1, 1]; the packing clamps it)
 */
function encodeVec4x1Scale(scale: number): number {
  return Math.log2(scale) / VEC4X1_LOG2_SCALE_RANGE;
}

/**
 * Calculates the error function (erf) for a given value.
 * The error function is defined as erf(x) = (2/√π) ∫[0 to x] e^(-t²) dt
 * @param x - The input value
 * @returns The error function value for x
 */
function erf(x: number): number {
  // Save the sign of x
  let sign = 1;
  if (x < 0) sign = -1;
  x = Math.abs(x);

  // A&S formula 7.1.26
  const t: number = 1 / (1 + 0.3275911 * x);
  const y: number =
    1 -
    ((((1.061405429 * t + -1.453152027) * t + 1.421413741) * t + -0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);

  return sign * y;
}

/**
 * Calculates the inverse error function (erf⁻¹) for a given value.
 * This is the inverse of the error function: if y = erf(x), then x = invErf(y).
 * @param x - The input value (should be in range [-1, 1])
 * @returns The inverse error function value for x
 */
function invErf(x: number): number {
  let w: number;
  let p = 0;
  w = -Math.log((1.0 - x) * (1.0 + x));
  if (w < 5.0) {
    w = w - 2.5;
    p = 2.81022636e-8;
    p = 3.43273939e-7 + p * w;
    p = -3.5233877e-6 + p * w;
    p = -4.39150654e-6 + p * w;
    p = 0.00021858087 + p * w;
    p = -0.00125372503 + p * w;
    p = -0.00417768164 + p * w;
    p = 0.246640727 + p * w;
    p = 1.50140941 + p * w;
  } else {
    w = Math.sqrt(w) - 3;
    p = -0.000200214257;
    p = 0.000100950558 + p * w;
    p = 0.00134934322 + p * w;
    p = -0.00367342844 + p * w;
    p = 0.00573950773 + p * w;
    p = -0.0076224613 + p * w;
    p = 0.00943887047 + p * w;
    p = 1.00167406 + p * w;
    p = 2.83297682 + p * w;
  }
  return p * x;
}

/**
 * Calculates the cumulative distribution function (CDF) for a Gaussian distribution.
 * @param x - The value at which to evaluate the CDF
 * @param mu - The mean of the Gaussian distribution
 * @param sigma - The standard deviation of the Gaussian distribution
 * @returns The cumulative probability up to x
 */
function gaussianCdf(x: number, mu: number, sigma: number): number {
  const U: number = 0.5 * (1 + erf((x - mu) / (sigma * Math.sqrt(2.0))));
  return U;
}

/**
 * Calculates the inverse cumulative distribution function (inverse CDF) for a Gaussian distribution.
 * @param U - The cumulative probability (should be in range [0, 1])
 * @param mu - The mean of the Gaussian distribution
 * @param sigma - The standard deviation of the Gaussian distribution
 * @returns The value x such that CDF(x) = U
 */
function invGaussianCdf(U: number, mu: number, sigma: number): number {
  const x: number = sigma * Math.sqrt(2.0) * invErf(2.0 * U - 1) + mu;
  return x;
}

/**
 * Computes eigenvalues and eigenvectors of a 3x3 symmetric matrix using the Jacobi method.
 * @param A - The input 3x3 symmetric matrix (will be modified during computation)
 * @param Q - The output matrix that will contain the eigenvectors
 * @param w - The output vector that will contain the eigenvalues
 * @returns 0 on success, -1 if maximum iterations exceeded
 */
function computeEigenValuesAndVectors(A: MutableMatrix33, Q: MutableMatrix33, w: MutableVector3) {
  const n = 3;
  let sd = 0;
  let so = 0; // Sums of diagonal resp. off-diagonal elements
  let s = 0;
  let c = 0;
  let t = 0; // sin(phi), cos(phi), tan(phi) and temporary storage
  let g = 0;
  let h = 0;
  let z = 0;
  let theta = 0; // More temporary storage
  let thresh = 0;

  // Initialize Q to the identitity matrix
  for (let i = 0; i < n; i++) {
    Q.setAt(i, i, 1.0);
    for (let j = 0; j < i; j++) {
      Q.setAt(i, j, 0.0);
      Q.setAt(j, i, 0.0);
    }
  }

  // Initialize w to diag(A)
  for (let i = 0; i < n; i++) w.setAt(i, A.at(i, i));

  // Calculate SQR(tr(A))
  sd = 0.0;
  for (let i = 0; i < n; i++) sd += Math.abs(w.at(i));
  sd = sd * sd;

  // Main iteration loop
  for (let nIter = 0; nIter < 50; nIter++) {
    // Test for convergence
    so = 0.0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) so += Math.abs(A.at(p, q));
    }
    if (so === 0.0) return 0;

    if (nIter < 4) thresh = (0.2 * so) / (n * n);
    else thresh = 0.0;

    // Do sweep
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        g = 100.0 * Math.abs(A.at(p, q));
        if (nIter > 4 && Math.abs(w.at(p)) + g === Math.abs(w.at(p)) && Math.abs(w.at(q)) + g === Math.abs(w.at(q))) {
          A.setAt(p, q, 0.0);
        } else if (Math.abs(A.at(p, q)) > thresh) {
          // Calculate Jacobi transformation
          h = w.at(q) - w.at(p);
          if (Math.abs(h) + g === Math.abs(h)) {
            t = A.at(p, q) / h;
          } else {
            theta = (0.5 * h) / A.at(p, q);
            if (theta < 0.0) t = -1.0 / (Math.sqrt(1.0 + theta * theta) - theta);
            else t = 1.0 / (Math.sqrt(1.0 + theta * theta) + theta);
          }
          c = 1.0 / Math.sqrt(1.0 + t * t);
          s = t * c;
          z = t * A.at(p, q);

          // Apply Jacobi transformation
          A.setAt(p, q, 0.0);
          w.setAt(p, w.at(p) - z);
          w.setAt(q, w.at(q) + z);
          for (let r = 0; r < p; r++) {
            t = A.at(r, p);
            A.setAt(r, p, c * t - s * A.at(r, q));
            A.setAt(r, q, s * t + c * A.at(r, q));
          }
          for (let r = p + 1; r < q; r++) {
            t = A.at(p, r);
            A.setAt(p, r, c * t - s * A.at(r, q));
            A.setAt(r, q, s * t + c * A.at(r, q));
          }
          for (let r = q + 1; r < n; r++) {
            t = A.at(p, r);
            A.setAt(p, r, c * t - s * A.at(q, r));
            A.setAt(q, r, s * t + c * A.at(q, r));
          }

          // Update eigenvectors
          for (let r = 0; r < n; r++) {
            t = Q.at(r, p);
            Q.setAt(r, p, c * t - s * Q.at(r, q));
            Q.setAt(r, q, s * t + c * Q.at(r, q));
          }
        }
      }
    }
  }
  return -1;
}

/**
 * Converts a numeric value to a string formatted for GLSL float literals.
 * Ensures that integer values are suffixed with ".0" for proper GLSL syntax.
 * @param value - The numeric value to convert
 * @returns A string representation suitable for GLSL float literals
 */
function convertToStringAsGLSLFloat(value: number): string {
  if (Number.isInteger(value)) {
    return `${value}.0`;
  }
  return `${value}`;
}

/**
 * Rounds very small values to zero and values very close to ±1 to exactly ±1.
 * This helps reduce floating-point precision errors in calculations.
 * @param value - The value to normalize
 * @returns The normalized value with small errors corrected
 */
function nearZeroToZero(value: number): number {
  if (Math.abs(value) < 0.00001) {
    value = 0;
  } else if (0.99999 < value && value < 1.00001) {
    value = 1;
  } else if (-1.00001 < value && value < -0.99999) {
    value = -1;
  }
  return value;
}

/**
 * Formats a numeric value as a fixed-width financial string with 7 decimal places.
 * Positive values are prefixed with a space for alignment.
 * @param val - The numeric value to format
 * @returns A formatted string with consistent width for financial display
 */
function financial(val: number | string): string {
  const fixedStr = Number.parseFloat(val as string).toFixed(7);
  if ((val as number) >= 0) {
    return ` ${fixedStr}`;
  }
  return fixedStr;
}

/**
 * Rounds a floating-point number to 7 decimal places to reduce precision errors.
 * @param value - The value to round
 * @returns The rounded value
 */
function roundAsFloat(value: number): number {
  return Math.round(value * 10000000) / 10000000;
}

/**
 * Performs linear interpolation between two values.
 * @param a - The starting value
 * @param b - The ending value
 * @param t - The interpolation parameter (0 returns a, 1 returns b)
 * @returns The interpolated value
 */
function lerp(a: number, b: number, t: number): number {
  return a * (1 - t) + b * t;
}

/**
 * Computes a normalized discrete Gaussian distribution where the sum of all ratios equals 1.
 * The sampling points are positioned at integer intervals around the mean.
 *
 * @param params - Configuration object for the Gaussian distribution
 * @param params.kernelSize - Number of sampling points in the distribution
 * @param params.variance - Variance of the Gaussian distribution
 * @param params.mean - Mean of the Gaussian distribution (default: 0)
 * @param params.effectiveDigit - Number of decimal places for precision (default: 4)
 * @returns An array of normalized ratios that sum to 1
 *
 * @example
 * // For kernelSize = 2 (mean=0): sampling points are at -0.5 and 0.5
 * // For kernelSize = 3 (mean=1): sampling points are at 0.0, 1.0, and 2.0
 */
function computeGaussianDistributionRatioWhoseSumIsOne({
  kernelSize,
  variance,
  mean = 0,
  effectiveDigit = 4,
}: {
  kernelSize: Count;
  variance: number;
  mean?: number;
  effectiveDigit?: Count;
}): number[] {
  const ceiledHalfKernelSize = Math.ceil(kernelSize / 2.0);
  const gaussianDistributionRatio: number[] = new Array(ceiledHalfKernelSize);
  let totalSize = 0;

  // above mean side and center
  for (let i = 0; i < ceiledHalfKernelSize; i++) {
    gaussianDistributionRatio[i] = Math.exp(-((i - mean) ** 2) / (2.0 * variance));

    totalSize += gaussianDistributionRatio[i];
  }

  // below mean side
  totalSize *= 2;

  // if a center exists
  if ((kernelSize / 2.0) % 2 !== 0.0) {
    totalSize -= gaussianDistributionRatio[0];
  }

  const gaussianDistributionRatioWhoseSumIsOne = new Array(kernelSize);
  let totalRatio = 0;
  const changeDigitParam = 10 ** effectiveDigit;

  for (let i = 0; i < ceiledHalfKernelSize - 1; i++) {
    let ratio = gaussianDistributionRatio[ceiledHalfKernelSize - 1 - i] / totalSize;

    ratio *= changeDigitParam;
    ratio = Math.round(ratio);
    ratio /= changeDigitParam;

    gaussianDistributionRatioWhoseSumIsOne[i] = ratio;
    gaussianDistributionRatioWhoseSumIsOne[kernelSize - 1 - i] = ratio;

    totalRatio += 2 * ratio;
  }

  if (kernelSize % 2 === 0) {
    const value = (1 - totalRatio) / 2.0;
    gaussianDistributionRatioWhoseSumIsOne[ceiledHalfKernelSize - 1] = value;
    gaussianDistributionRatioWhoseSumIsOne[ceiledHalfKernelSize] = value;
  } else {
    const value = 1 - totalRatio;
    gaussianDistributionRatioWhoseSumIsOne[ceiledHalfKernelSize - 1] = value;
  }

  return gaussianDistributionRatioWhoseSumIsOne;
}

/**
 * A utility class containing various mathematical functions and operations.
 * This class provides static methods for common mathematical computations including:
 * - Angle conversions (radians/degrees)
 * - Floating point operations and conversions
 * - Power-of-two checks
 * - Vector packing utilities
 * - Statistical functions (Gaussian distributions, error functions)
 * - Matrix eigenvalue computations
 * - Interpolation and formatting utilities
 */
export const MathUtil = Object.freeze({
  radianToDegree,
  degreeToRadian,
  encodeLogQuat,
  isSingularDet,
  getSingularEpsilon,
  SINGULAR_EPSILON,
  SINGULAR_EPSILON_FLOAT64,
  toHalfFloat,
  isPowerOfTwo,
  isPowerOfTwoTexture,
  getMipLevelCount,
  packNormalizedVec4ToVec2,
  packSnormVec4ToUVec2,
  isUniformScale,
  encodeVec4x1Scale,
  convertToStringAsGLSLFloat,
  nearZeroToZero,
  gaussianCdf,
  invGaussianCdf,
  computeEigenValuesAndVectors,
  computeGaussianDistributionRatioWhoseSumIsOne,
  roundAsFloat,
  financial,
  lerp,
});
