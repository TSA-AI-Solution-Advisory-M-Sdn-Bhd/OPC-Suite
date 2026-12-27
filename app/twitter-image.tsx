export { default, alt, size, contentType } from "./opengraph-image";

// Declared as a literal instead of re-exporting `runtime` from
// ./opengraph-image — Next.js can't statically recognise a re-exported
// runtime field and falls back to the default runtime with a build warning.
export const runtime = "edge";
