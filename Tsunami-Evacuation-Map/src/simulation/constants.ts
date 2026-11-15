/** Numeric constants shared by the simulation modules. Domain data (speeds, elevations) lives in `data/`. */

/**
 * Two route distances closer than this are treated as equal. The map's distances are multiples
 * of 0.5 and add up exactly in floating point, but a tolerance keeps tie detection correct if the
 * data ever uses values like 0.1 that do not.
 */
export const DISTANCE_EPSILON = 1e-9;

/** Minutes in one hour, for turning fractional hours into "h min". */
export const MINUTES_PER_HOUR = 60;
