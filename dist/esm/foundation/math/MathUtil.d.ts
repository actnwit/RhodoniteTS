import type { Count, Size } from '../../types/CommonTypes';
import type { MutableMatrix33 } from './MutableMatrix33';
import type { MutableVector3 } from './MutableVector3';
/**
 * Converts radians to degrees.
 * @param rad - The angle in radians
 * @returns The angle in degrees
 */
declare function radianToDegree(rad: number): number;
/**
 * Converts degrees to radians.
 * @param deg - The angle in degrees
 * @returns The angle in radians
 */
declare function degreeToRadian(deg: number): number;
/**
 * Encode a quaternion (x, y, z, w) into a 64-bit log-quaternion.
 * Returns [lo, hi] as unsigned 32-bit integers.
 */
export declare function encodeLogQuat(qx: number, qy: number, qz: number, qw: number): number[];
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
declare function isSingularDet(det: number, scale: number, epsilon?: number): boolean;
/**
 * Returns the relative singularity tolerance for a typed array element size.
 * @param bytesPerElement - 4 for Float32Array, 8 for Float64Array
 * @returns The relative tolerance to use
 */
declare function getSingularEpsilon(bytesPerElement: number): number;
/**
 * Converts a 32-bit floating point number to a 16-bit half-precision float.
 * This implementation is based on the OpenEXR half-precision format with additional rounding.
 * Implementation reference: https://gamedev.stackexchange.com/questions/17326/conversion-of-a-number-from-single-precision-floating-point-representation-to-a/17410#17410
 * @returns A function that converts a number to half-precision float representation
 */
declare const toHalfFloat: () => ((val: number) => number);
/**
 * Checks whether a number is a power of two.
 * @param x - The number to check
 * @returns True if the number is a power of two, false otherwise
 */
declare function isPowerOfTwo(x: number): boolean;
/**
 * Checks whether the given texture dimensions are both powers of two.
 * @param width - The width of the texture
 * @param height - The height of the texture
 * @returns True if both dimensions are powers of two, false otherwise
 */
declare function isPowerOfTwoTexture(width: Size, height: Size): boolean;
/**
 * Returns the number of levels of the full mip chain of a texture of the given size,
 * including the base level (e.g. 512 x 512 -> 10, 100 x 50 -> 7, 3 x 5 -> 3).
 * Every level halves both dimensions (rounded down, never below 1), and the chain ends
 * at the 1 x 1 level.
 * @param width - The width of the texture
 * @param height - The height of the texture
 * @returns The number of levels from the base level down to 1 x 1
 */
declare function getMipLevelCount(width: Size, height: Size): number;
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
declare function packNormalizedVec4ToVec2(x: number, y: number, z: number, w: number, criteria: number): number[];
declare function packSnormVec4ToUVec2(x: number, y: number, z: number, w: number): number[];
/**
 * Checks whether the given three scale components are (almost) uniform.
 * The signs are ignored (only the magnitudes are compared).
 *
 * @param x - The x component of the scale
 * @param y - The y component of the scale
 * @param z - The z component of the scale
 * @returns True if the scale is uniform
 */
declare function isUniformScale(x: number, y: number, z: number): boolean;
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
declare function encodeVec4x1Scale(scale: number): number;
/**
 * Calculates the cumulative distribution function (CDF) for a Gaussian distribution.
 * @param x - The value at which to evaluate the CDF
 * @param mu - The mean of the Gaussian distribution
 * @param sigma - The standard deviation of the Gaussian distribution
 * @returns The cumulative probability up to x
 */
declare function gaussianCdf(x: number, mu: number, sigma: number): number;
/**
 * Calculates the inverse cumulative distribution function (inverse CDF) for a Gaussian distribution.
 * @param U - The cumulative probability (should be in range [0, 1])
 * @param mu - The mean of the Gaussian distribution
 * @param sigma - The standard deviation of the Gaussian distribution
 * @returns The value x such that CDF(x) = U
 */
declare function invGaussianCdf(U: number, mu: number, sigma: number): number;
/**
 * Computes eigenvalues and eigenvectors of a 3x3 symmetric matrix using the Jacobi method.
 * @param A - The input 3x3 symmetric matrix (will be modified during computation)
 * @param Q - The output matrix that will contain the eigenvectors
 * @param w - The output vector that will contain the eigenvalues
 * @returns 0 on success, -1 if maximum iterations exceeded
 */
declare function computeEigenValuesAndVectors(A: MutableMatrix33, Q: MutableMatrix33, w: MutableVector3): -1 | 0;
/**
 * Converts a numeric value to a string formatted for GLSL float literals.
 * Ensures that integer values are suffixed with ".0" for proper GLSL syntax.
 * @param value - The numeric value to convert
 * @returns A string representation suitable for GLSL float literals
 */
declare function convertToStringAsGLSLFloat(value: number): string;
/**
 * Rounds very small values to zero and values very close to ±1 to exactly ±1.
 * This helps reduce floating-point precision errors in calculations.
 * @param value - The value to normalize
 * @returns The normalized value with small errors corrected
 */
declare function nearZeroToZero(value: number): number;
/**
 * Formats a numeric value as a fixed-width financial string with 7 decimal places.
 * Positive values are prefixed with a space for alignment.
 * @param val - The numeric value to format
 * @returns A formatted string with consistent width for financial display
 */
declare function financial(val: number | string): string;
/**
 * Rounds a floating-point number to 7 decimal places to reduce precision errors.
 * @param value - The value to round
 * @returns The rounded value
 */
declare function roundAsFloat(value: number): number;
/**
 * Performs linear interpolation between two values.
 * @param a - The starting value
 * @param b - The ending value
 * @param t - The interpolation parameter (0 returns a, 1 returns b)
 * @returns The interpolated value
 */
declare function lerp(a: number, b: number, t: number): number;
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
declare function computeGaussianDistributionRatioWhoseSumIsOne({ kernelSize, variance, mean, effectiveDigit, }: {
    kernelSize: Count;
    variance: number;
    mean?: number;
    effectiveDigit?: Count;
}): number[];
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
export declare const MathUtil: Readonly<{
    radianToDegree: typeof radianToDegree;
    degreeToRadian: typeof degreeToRadian;
    encodeLogQuat: typeof encodeLogQuat;
    isSingularDet: typeof isSingularDet;
    getSingularEpsilon: typeof getSingularEpsilon;
    SINGULAR_EPSILON: 0.000001;
    SINGULAR_EPSILON_FLOAT64: 1e-12;
    toHalfFloat: typeof toHalfFloat;
    isPowerOfTwo: typeof isPowerOfTwo;
    isPowerOfTwoTexture: typeof isPowerOfTwoTexture;
    getMipLevelCount: typeof getMipLevelCount;
    packNormalizedVec4ToVec2: typeof packNormalizedVec4ToVec2;
    packSnormVec4ToUVec2: typeof packSnormVec4ToUVec2;
    isUniformScale: typeof isUniformScale;
    encodeVec4x1Scale: typeof encodeVec4x1Scale;
    convertToStringAsGLSLFloat: typeof convertToStringAsGLSLFloat;
    nearZeroToZero: typeof nearZeroToZero;
    gaussianCdf: typeof gaussianCdf;
    invGaussianCdf: typeof invGaussianCdf;
    computeEigenValuesAndVectors: typeof computeEigenValuesAndVectors;
    computeGaussianDistributionRatioWhoseSumIsOne: typeof computeGaussianDistributionRatioWhoseSumIsOne;
    roundAsFloat: typeof roundAsFloat;
    financial: typeof financial;
    lerp: typeof lerp;
}>;
export {};
