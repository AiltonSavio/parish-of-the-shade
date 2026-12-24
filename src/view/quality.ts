export type Quality = "full" | "low";

/** Low is for computers without a graphics card. `?quality=` overrides the guess. */
export function detectQuality(): Quality {
  const asked = new URLSearchParams(location.search).get("quality") ?? localStorage.getItem("quality");
  if (asked === "full" || asked === "low") return asked;
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "low";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return /swiftshader|llvmpipe|software|basic render/i.test(name) ? "low" : "full";
}
