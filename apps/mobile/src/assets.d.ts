// Metro resolves imported PNGs to a registered native image with scale variants.
declare module "*.png" {
  const source: number;
  export default source;
}
