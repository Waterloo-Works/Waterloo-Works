declare module "*.generated.json" {
  const docs: import("./sources").Snapshot;
  export default docs;
}
