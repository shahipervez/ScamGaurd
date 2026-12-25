import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("check", "routes/check.tsx"),
  route("check/:id", "routes/shared-check.tsx"),
  route("stories", "routes/stories.tsx"),
  route("stories/new", "routes/story-new.tsx"),
  route("stories/:id", "routes/story.tsx"),
  route("latest", "routes/latest.tsx"),
  route("track", "routes/track.tsx"),
  route("dispute", "routes/dispute.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("account", "routes/account.tsx"),
  route("desk", "routes/desk/layout.tsx", [
    index("routes/desk/queue.tsx"),
    route("stories/:id", "routes/desk/story.tsx"),
    route("news", "routes/desk/news.tsx"),
    route("sources", "routes/desk/sources.tsx"),
    route("audit", "routes/desk/audit.tsx"),
  ]),
] satisfies RouteConfig;
