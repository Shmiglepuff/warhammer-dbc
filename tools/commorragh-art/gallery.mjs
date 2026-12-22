// Pack geometry, local shaders and both thumbnail sheets into a single offline file.
import { buildSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { COMMORRAGH_ASSETS } from "../../module/apps/sector/webway/diorama/commorragh-assets.mjs";
const local = name => new URL(name,import.meta.url);
const bytes = name => readFileSync(local("../../assets/sector/"+name)).toString("base64");
const models = Object.entries(COMMORRAGH_ASSETS).map(([id,f])=>["glb-"+id,bytes("models/webway/"+f.file)]);
const js=buildSync({
  entryPoints:[fileURLToPath(local("gallery-preview.js"))],bundle:true,format:"iife",
  write:false,minify:true,platform:"browser"
}).outputFiles[0].text;
const html=readFileSync(local("gallery-template.html"),"utf8")
  .replace("@@JS@@",()=>"globalThis.sculpt="+JSON.stringify(Object.fromEntries(models))+";"+js)
  .replace("@@SHEET@@","data:image/webp;base64,"+bytes("commorragh-kit.webp"))
  .replace("@@GLB@@","data:image/webp;base64,"+bytes("commorragh-panorama-kit.webp"));
const dest=resolve(process.argv[2]||"Commorragh-Catalog-HD.html");
writeFileSync(dest,html);
console.log("Gallery written to",dest);
