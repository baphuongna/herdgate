// Firefox probe for ticket 01: open a URL, report DOM text, hydration and console errors (CSP violations).
//   FIREFOX_BIN=... node scripts/csp-probe.mjs <url> [--shots dir]
// Variants through a rewriting proxy (the server itself is never loosened):
//   --variant base      strip the sha256 sources: what `script-src 'self'` alone does to Next
//   --variant hash      add the document's own inline-script hashes to the upstream CSP (Gateway policy check)
//   --variant tamper    keep the hashes, change one byte of one inline script
import { createHash } from "node:crypto";
import { createServer, request } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { firefox } from "../../herdview/test/ui/firefox.mjs";

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const target = new URL(args[0]);
const variant = flag("--variant");
const shots = flag("--shots");

function proxy() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const up = request({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: { ...req.headers, host: target.host, "accept-encoding": "identity" } }, (r) => {
        const headers = { ...r.headers };
        if (variant === "base") headers["content-security-policy"] = String(headers["content-security-policy"]).replace(/ 'sha256-[^']+'/g, "");
        const chunks = [];
        r.on("data", (c) => chunks.push(c));
        r.on("end", () => {
          let body = Buffer.concat(chunks);
          if (variant === "tamper" && String(headers["content-type"]).startsWith("text/html")) {
            body = Buffer.from(body.toString("utf8").replace(/(<script>)(\(self\.__next_f=self\.__next_f\|\|\[\]\))/, "$1 $2"));
          }
          if (variant === "hash" && String(headers["content-type"]).startsWith("text/html")) {
            // The Gateway's own policy plus this document's inline-script hashes: what ticket 11's static.ts edit would send.
            const hashes = [...body.toString("utf8").matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
              .filter((m) => m[1]).map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
            headers["content-security-policy"] = String(headers["content-security-policy"]).replace("script-src 'self'", `script-src 'self' ${hashes.join(" ")}`);
          }
          headers["content-length"] = String(body.length);
          res.writeHead(r.statusCode ?? 200, headers).end(body);
        });
      });
      req.pipe(up);
    }).listen(0, "127.0.0.1", () => resolve(server));
  });
}

const server = variant ? await proxy() : undefined;
const url = server ? `http://127.0.0.1:${server.address().port}${target.pathname}` : target.href;
const browser = await firefox();
try {
  const result = {};
  for (const [name, size] of [["1440", { width: 1440, height: 900 }], ["390", { width: 390, height: 844 }]]) {
    const p = await browser.page(url, size, { firstRun: true });
    await new Promise((r) => setTimeout(r, 800));
    const state = await p.eval(() => ({
      text: document.body.innerText,
      hydrated: typeof self.next === "object",
      scripts: document.querySelectorAll("script:not([src])").length,
      styleAttrs: document.querySelectorAll("[style]").length,
      styleTags: document.querySelectorAll("style").length,
    }));
    result[name] = { ...state, errors: p.err() };
    if (shots) {
      mkdirSync(shots, { recursive: true });
      writeFileSync(join(shots, `${name}.png`), await p.screenshot());
    }
    await p.close();
  }
  console.log(JSON.stringify({ firefox: browser.ver, variant: variant ?? "as-served", url, result }, null, 2));
} finally {
  await browser.close();
  server?.close();
}
