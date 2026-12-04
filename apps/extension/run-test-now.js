var esbuild = require("esbuild");
var path = require("path");
var fs = require("fs");
var cwd = "/Users/Dev/IdeeP2/apps/extension";
var outfile = "/tmp/esbuild-test-result.txt";
try {
  esbuild.buildSync({
    entryPoints: [path.join(cwd, "background-src", "index.js")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2020",
    outfile: path.join(cwd, "dist", "test-bg.js"),
    alias: {
      "@automerge/automerge": path.resolve(cwd, "./automerge-async.js")
    },
    logLevel: "silent"
  });
  var sz = fs.statSync(path.join(cwd, "dist", "test-bg.js")).size;
  fs.writeFileSync(outfile, "BUILD OK " + sz + " bytes\n");
} catch (e) {
  var out = "BUILD FAILED\n";
  if (e.errors)
  e.errors.forEach(function (x) {
    out += x.text + "\n";
  });else
  out += e.message + "\n";
  fs.writeFileSync(outfile, out);
}