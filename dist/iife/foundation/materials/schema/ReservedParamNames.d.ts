/** Returns whether the shaders already define the getter (`get_<name>`) a value parameter of this name would have. */
export declare function isReservedParamName(name: string): boolean;
/** The reserved names, for the test that compares them with the getters of the engine. */
export declare function _getReservedParamNames(): readonly string[];
