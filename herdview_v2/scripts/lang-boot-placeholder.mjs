// `predev` / `prebuild`: public/lang-boot.js must exist before any chunk does (the layout loads it). This writes the
// version without a chunk URL; scripts/postbuild.ts overwrites it with the real one after `next build` (D19).
import { fileURLToPath } from "node:url";
import { writeLangBootPlaceholder } from "./postbuild-lang-boot.mjs";

writeLangBootPlaceholder(fileURLToPath(new URL("../public/lang-boot.js", import.meta.url)));
