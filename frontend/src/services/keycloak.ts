import Keycloak from "keycloak-js";

const keycloak = new Keycloak({
  url: "http://localhost:8080/",
  realm: "rhbk-demo",
  clientId: "rhbk-demo-app",
});

export default keycloak;
