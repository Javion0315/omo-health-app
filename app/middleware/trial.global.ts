import { trial } from "../../infrastructure/cloud";
export default defineNuxtRouteMiddleware((to) => {
  const preview =
    trial && new URLSearchParams(location.search).get("preview") === "1";
  if (
    trial &&
    (to.query.demo !== "1" || (preview && to.query.preview !== "1"))
  ) {
    const lang = new URLSearchParams(location.search).get("lang");
    return {
      path: to.path,
      query: {
        ...to.query,
        demo: "1",
        ...(preview ? { preview: "1" } : {}),
        ...(lang === "en" ? { lang } : {}),
      },
      hash: to.hash,
    };
  }
});
