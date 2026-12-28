// menyalin aset antarmuka dan membundel kode react beserta gaya ke direktori hasil kompilasi
import { build } from "esbuild";
import { cp, rm } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await cp("client/public", "dist", { recursive: true });
await build({
  loader: { ".woff2": "dataurl" },
  entryPoints: ["client/main.jsx"], outfile: "dist/app.js", bundle: true, minify: true, format: "esm", jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' }, external: ["/img/*", "https://*"],
});
console.log("Build selesai: folder dist/");
