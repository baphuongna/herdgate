// `node --import ./test/loader/register.mjs --test test/<name>.test.ts` (see test/catalog-docs.test.ts).
import { register } from "node:module";

register("./alias-hooks.mjs", import.meta.url);
