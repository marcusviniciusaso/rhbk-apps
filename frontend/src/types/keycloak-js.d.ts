// Resolve ESM exports map incompatibility with react-scripts (moduleResolution: "node")
declare module "keycloak-js" {
  export * from "../node_modules/keycloak-js/lib/keycloak";
  export { default } from "../node_modules/keycloak-js/lib/keycloak";
}
