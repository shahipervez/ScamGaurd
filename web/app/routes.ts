import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("check", "routes/check.tsx"),
  route("check/:id", "routes/shared-check.tsx"),
] satisfies RouteConfig;
