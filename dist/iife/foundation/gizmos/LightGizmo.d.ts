import { Gizmo } from './Gizmo';
export declare class LightGizmo extends Gizmo {
    private static __mesh;
    private static __length;
    /** Gizmo size as a fraction of the viewport height (unit direction length). */
    private static __screenSpaceRatio;
    /**
     * Checks whether the gizmo has been properly initialized and set up.
     * @returns True if the gizmo's top entity exists and setup is complete, false otherwise
     */
    get isSetup(): boolean;
    /**
     * Sets the gizmo size as a fraction of the viewport height.
     * The unit direction length is projected to this fraction of the viewport height.
     * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
     */
    set screenSpaceRatio(val: number);
    /**
     * Gets the gizmo size as a fraction of the viewport height.
     * @returns The ratio of the viewport height occupied by the unit direction length
     */
    get screenSpaceRatio(): number;
    /**
     * Initializes the gizmo entities and visual representation if not already done.
     * Creates a mesh entity with a light gizmo primitive and attaches it to the target entity.
     * @internal
     */
    _setup(): void;
    /**
     * Updates the transform properties (position, rotation, scale) of the gizmo to match the target entity.
     * The gizmo's position is set to either the target's position or the center of its bounding box.
     * Its scale is derived from the camera so that the gizmo keeps a constant on-screen size and
     * therefore follows the camera's focus distance instead of being fixed in world units.
     * @internal
     */
    _update(): void;
    /**
     * Destroys the gizmo and cleans up its resources.
     * @internal
     */
    _destroy(): void;
    /**
     * Generates the primitive geometry for the light gizmo visualization.
     * Creates a line-based representation showing a directional arrow pointing in the negative Z direction,
     * which is commonly used to represent light direction in 3D graphics.
     * @returns A primitive object containing the line geometry for the light gizmo
     * @private
     */
    private static __generatePrimitive;
}
