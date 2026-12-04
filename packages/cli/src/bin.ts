#!/usr/bin/env node
// Executable entry point. Kept separate from cli.ts so the command surface can
// be imported (and tested) without starting the process.
import { main } from "./cli";

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    process.stderr.write(
      `error: ${error instanceof Error ? error.message : String(error)}\n`
    );
    process.exitCode = 1;
  });