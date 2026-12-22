// Regenerate the 61 equirectangular WebP maps from the same GLSL as Foundry.
// Run "node tools/atlas-planets/generate.mjs [output-directory]" with Playwright
// and Chromium installed. PLAYWRIGHT_CHROMIUM_EXECUTABLE selects a local binary.
// Everything runs on loopback-free, in-memory Playwright routes.
import { createRequire } from "node:module";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = fileURLToPath(new URL("../../", import.meta.url));
const dir = resolve(process.argv[2] || join(root, "assets/sector/planets"));
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
});

try {
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage();
  await page.route("**/*", async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    if (!/^\/module\/[\w/-]+\.mjs$/.test(pathname)) return route.abort();
    await route.fulfill({ contentType: "application/javascript", body: await readFile(join(root, pathname)) });
  });
  await page.goto("https://atlas.invalid/");
  const files = await page.evaluate(async () => {
    const load = name => import("/module/apps/sector/webgl/" + name + ".mjs");
    const { FULLSCREEN_VS, PLANET_FS } = await load("planet-3d-shaders");
    const { resolvePlanet3DSpec } = await load("planet-presets");
    const { createNoise3DTexture } = await load("noise-textures-gl");
    const { createPlanetLightMap, bindPlanetLightMap, PLANET_LIGHT_UNIT } = await load("planet-lights");
    const canvas = Object.assign(document.createElement("canvas"), { width: 1024, height: 512 });
    const gl = canvas.getContext("webgl2", { premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw Error("WebGL2 required");
    const prog = gl.createProgram();
    function attach(type, src) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog, shader);
    }
    attach(gl.VERTEX_SHADER, FULLSCREEN_VS);
    // Keep spherical coordinates and fine relief. Omit the terminator, limb
    // and cloud deck so these can be lit and animated separately at runtime.
    const prelude = PLANET_FS.slice(0, PLANET_FS.indexOf("void main()"));
    attach(gl.FRAGMENT_SHADER, prelude.replace("#version 300 es", "#version 300 es\n#define PLANET_ATLAS_BAKE 1") + `
    uniform int uLayer;
    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5) / vec2(1023.0,511.0);
      // Slight easing at the meridian makes both edge derivatives agree
      // before independent WebP blocks are quantised on either side.
      float x = uv.x - round(uv.x);
      float lon = (x * smoothstep(0.0,0.004,abs(x)) + 0.5) * 6.283185307;
      float lat = (uv.y - 0.5) * 3.141592654;
      vec3 p = vec3(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat));
      vec3 seed = fract(uSeed * vec3(0.013,0.029,0.047)) * vec3(19,23,17);
      if (uLayer == 1) {
        vec3 q = rotY(p, 0.68 * p.y);
        float b = planetFbm(q * 3.1 + seed, 1.0);
        float a = planetFbm(q * 5.2 + seed + 1.93 * b, 1.0);
        float alpha = smoothstep(0.459,0.738,a) * (0.62 + 0.39*b);
        outColor = vec4(vec3(0.97,0.97,0.95),alpha);
      } else if (uLayer >= 2) {
        vec4 grid = textureLod(uCityMap, uv + vec2(fract(uSeed * 0.19),0), 0.45);
        vec3 lights = grid.r * vec3(1.0,0.48,0.12) + grid.g * vec3(1.0,0.86,0.59) + grid.b * vec3(0.31,0.06,0.02);
        if (uLayer == 3) lights *= smoothstep(0.38,0.68,planetFbm(p * 4.3 + seed,1.0));
        outColor = vec4(aces(lights * 1.73),1.0);
      } else {
        vec3 z = vec3(0,0,1);
        float cut;
        vec3 col = shadePlanet(p,z,z,normalize(vec3(-0.74,0.52,0.18)),vec3(0,1,0),seed,vec3(1),0.0,cut);
        outColor = vec4(aces(col * (uKind == 10 ? 0.84 : 1.06)),1.0);
      }
    }`);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const u = name => gl.getUniformLocation(prog, "u" + name);
    gl.activeTexture(gl.TEXTURE0);
    const noise = createNoise3DTexture(gl);
    gl.bindTexture(gl.TEXTURE_3D, noise);
    gl.uniform1i(u("Noise3D"), 0);
    bindPlanetLightMap(gl, createPlanetLightMap(gl));
    gl.uniform1i(u("CityMap"), PLANET_LIGHT_UNIT);
    const files = [];
    function render(id, src, index, layer = 0) {
      const spec = resolvePlanet3DSpec({ bodyType: "planet", ...src, id }, { variantIndex: index });
      gl.uniform1i(u("Kind"), spec.kind);
      gl.uniform1i(u("Variant"), spec.variantIdx);
      gl.uniform1i(u("Layer"), layer);
      gl.uniform1f(u("Seed"), spec.seed);
      gl.uniform4fv(u("Surface"), spec.surface);
      gl.uniform3fv(u("ColA"), spec.colA);
      gl.uniform3fv(u("ColB"), spec.colB);
      gl.uniform3fv(u("AtmoCol"), spec.atmo);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (gl.getError()) throw Error("Render error for " + id);
      files.push({ id, bytes: canvas.toDataURL("image/webp", 0.924).split(",")[1] });
    }
    const stars = {
      blue: "blueGiant", orange: "orangeDwarf", red: "redDwarf",
      violet: "violetStar", white: "whiteStar", yellow: "yellowDwarf"
    };
    for (const [key, starClass] of Object.entries(stars)) {
      render("star-" + key, { bodyType: "star", starClass });
    }
    const gas = { cold: 1, tan: 0, warm: 2, violet: 3 };
    for (let k = 0; k < 3; k++) {
      for (const [key, index] of Object.entries(gas)) {
        render("gas-" + key + "-" + k, { bodyType: "gasGiant" }, key === "cold" && k === 1 ? 4 : index);
      }
      for (const [key, worldEnv] of Object.entries({
        dead: "dead", death: "death", desert: "desert", ice: "ice", jungle: "jungle",
        ocean: "ocean", terra: "temperate"
      })) render(key + "-" + k, { worldEnv }, key === "death" ? 3 : k);

      render("barren-" + k, { bodyType: "moon" }, [1,3,0][k]);
      render("toxic-" + k, { worldEnv: "temperate", atmosphereType: "toxic" }, k);
      render("hive-" + k, { worldClass: "hive" }, [1,0,3][k]);
      render("forge-" + k, { worldClass: "forge" }, k);
      render("lava-" + k, { climate: "burning" }, k);
      render("clouds-" + k, {}, k, 1);
      if (k < 2) {
        render("lights-dense-" + k, {}, k, 2);
        render("lights-sparse-" + k, {}, k, 3);
      }
    }
    return files;
  });
  if (files.length !== 61) throw Error("Unexpected map count");
  for (const { id, bytes } of files) {
    await writeFile(join(dir, id + ".webp"), Buffer.from(bytes, "base64"));
  }
  console.log(`Rendered ${files.length} maps in ${dir}`);
} finally {
  await browser.close();
}
