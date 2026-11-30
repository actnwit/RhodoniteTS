import { Gizmo } from './Gizmo';
/**
 * Gizmo that shows the position and orientation of a light.
 *
 * The shape follows the light type: an arrow for directional lights, a wireframe sphere for
 * point (and ambient) lights, and a cone for spot lights whose half angle follows the light's
 * inner/outer cone angles. The gizmo keeps a constant on-screen size, so its world size follows
 * the camera's focus distance.
 *
 * Every shape entity is created and given its mesh during setup, and a light type change only
 * toggles their visibility. A mesh assigned to a mesh entity after its MeshRendererComponent has
 * been processed by the Load stage would never get its GPU vertex data (the Load stage is skipped
 * while the scene is unchanged), so the meshes must not be swapped at runtime.
 */
export declare class LightGizmo extends Gizmo {
    private static __length;
    /** Radius of the point light sphere in gizmo space. */
    private static __pointRadius;
    /** Segments per circle of the point light sphere and of the spot cone base. */
    private static __circleSegments;
    /** Number of lines drawn from the spot cone apex to its base circle. */
    private static __coneRadialLines;
    /** Largest half angle used for the spot cone, kept below 90 degrees so that tan() stays finite. */
    private static __maxConeAngle;
    /** Gizmo size as a fraction of the viewport height (unit gizmo length). */
    private static __screenSpaceRatio;
    /** Meshes shared by every light gizmo of the same engine. */
    private static __meshesMap;
    private __directionalEntity?;
    private __pointEntity?;
    private __outerConeEntity?;
    private __innerConeEntity?;
    /**
     * Checks whether the gizmo has been properly initialized and set up.
     * @returns True if the gizmo's top entity exists and setup is complete, false otherwise
     */
    get isSetup(): boolean;
    /**
     * Sets the gizmo size as a fraction of the viewport height.
     * The unit gizmo length is projected to this fraction of the viewport height.
     * @param val - The ratio of the viewport height (for example, 0.12 for 12%)
     */
    set screenSpaceRatio(val: number);
    /**
     * Gets the gizmo size as a fraction of the viewport height.
     * @returns The ratio of the viewport height occupied by the unit gizmo length
     */
    get screenSpaceRatio(): number;
    /**
     * Initializes the gizmo entities and visual representation if not already done.
     * Creates a group entity with one mesh entity per light shape and attaches it to the target.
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
     * Creates a mesh entity with a fixed mesh as a child of the top entity.
     * @param name - Name of the shape, used in the entity's unique name
     * @param mesh - The mesh the entity draws
     */
    private __createVisualEntity;
    /**
     * Shows the shape that fits the current light type and applies the spot cone angles.
     */
    private __updateShape;
    /**
     * Scales a cone-shaped entity radially. The z axis keeps the unit height of the cone.
     * A zero radius is clamped to a tiny positive value so that the world matrix stays invertible.
     * @param entity - The mesh entity to scale
     * @param radius - Radius of the cone base in gizmo space
     */
    private __setShapeRadius;
    /**
     * Shows or hides a shape entity. The state is compared first because setting the visibility
     * bumps the scene graph update count.
     * @param entity - The mesh entity to toggle
     * @param visible - True to show the entity
     */
    private __setEntityVisible;
    /**
     * Returns the shared meshes of an engine, creating them on first use.
     * @param engine - The engine that owns the meshes
     */
    private static __getMeshes;
    /**
     * Converts a cone half angle to the base radius of a unit-height cone.
     * @param angle - The half angle in radian
     * @returns The base radius, or 0 for a non-positive or invalid angle
     */
    private static __calcConeRadius;
    /**
     * Creates a line primitive from raw position data.
     * @param engine - The engine that owns the primitive
     * @param positions - The vertex positions as xyz triples
     */
    private static __createLinePrimitive;
    /**
     * Generates the directional light shape: a line with an arrow pointing along the local -Z axis.
     * @param engine - The engine that owns the primitive
     */
    private static __generateDirectionalPrimitive;
    /**
     * Generates the point light shape: three great circles of a wireframe sphere.
     * @param engine - The engine that owns the primitive
     */
    private static __generatePointPrimitive;
    /**
     * Generates the spot light shape: a unit cone (height 1 along -Z, base radius 1).
     * The entity that draws it scales the base by tan(half angle).
     * @param engine - The engine that owns the primitive
     */
    private static __generateConePrimitive;
}
