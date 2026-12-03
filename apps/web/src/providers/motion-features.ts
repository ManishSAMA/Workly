/** Motion's animation features, split out so LazyMotion loads them after first paint. domMax
 * (not domAnimation) because the nav highlight uses shared layout (layoutId). */
export { domMax as default } from "motion/react";
