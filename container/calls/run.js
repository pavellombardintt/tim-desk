// Runs one call of the Chiamate section with postman-runtime, as Postman would: the collection's and the folders'
// pre-request and test scripts included, the request out through the user lane.
//
// stdin: {collection (Postman v2.1 with only the call and its folders), environment ({name, values: [{key, value}]}),
//         proxy ("http://host:port"), timeout (ms)}
// stdout: {request: {method, url, headers: [[k, v]], body} | null,
//          response: {status, reason, headers: [[k, v]], body (base64), time (ms)} | null,
//          console: [{level, text}], environment: {key: value} (after the scripts), error: string | null}
"use strict";
const util = require("util");
const runtime = require("postman-runtime");
const sdk = require("postman-collection");

function read() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on("data", c => chunks.push(c));
    process.stdin.on("end", () => resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))));
    process.stdin.on("error", reject);
  });
}

function headers(list) {
  return (list ? list.all() : []).filter(h => !h.disabled).map(h => [h.key, String(h.value ?? "")]);
}

function body(request) {
  const b = request && request.body;
  if (!b || !b.mode) return null;
  if (b.mode === "raw") return b.raw ?? "";
  if (b.mode === "urlencoded") return b.urlencoded.all().filter(p => !p.disabled)
    .map(p => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value ?? "")}`).join("&");
  if (b.mode === "formdata") return b.formdata.all().filter(p => !p.disabled)
    .map(p => `${p.key}=${p.type === "file" ? "<file>" : p.value ?? ""}`).join("\n");
  return `<${b.mode}>`;
}

function variables(scope) {
  return Object.fromEntries(scope.values.all().map(v => [v.key, v.value == null ? "" : String(v.value)]));
}

async function main() {
  const job = await read();
  const proxy = new URL(job.proxy);
  const environment = new sdk.VariableScope({ name: job.environment.name, values: job.environment.values });
  const out = { request: null, response: null, console: [], environment: {}, error: null };
  const fail = (where, err) => { out.error = out.error || `${where}: ${err && err.message || err}`; };

  const run = await util.promisify((cb) => new runtime.Runner().run(new sdk.Collection(job.collection), {
    environment,
    timeout: { request: job.timeout, script: 30000 },
    // The TIM hosts' private CA is not public, as on the agent lane.
    requester: { strictSSL: false, followRedirects: true },
    proxies: new sdk.ProxyConfigList({}, [{ match: "http+https://*:*/*", host: proxy.hostname, port: Number(proxy.port) }]),
  }, cb))();

  await new Promise(resolve => run.start({
    console(cursor, level, ...args) {
      out.console.push({ level, text: args.map(a => typeof a === "string" ? a : util.inspect(a, { depth: 4 })).join(" ") });
    },
    exception(cursor, err) { fail("script", err); },
    request(err, cursor, response, request) {
      if (request) out.request = { method: request.method, url: request.url.toString(), headers: headers(request.headers), body: body(request) };
      if (err) return fail("richiesta", err);
      if (response) {
        out.response = {
          status: response.code, reason: response.reason(), headers: headers(response.headers),
          body: response.stream ? Buffer.from(response.stream).toString("base64") : "", time: response.responseTime,
        };
      }
    },
    done(err) {
      if (err) fail("runtime", err);
      resolve();
    },
  }));
  out.environment = variables(environment);
  process.stdout.write(JSON.stringify(out));
}

main().catch(err => {
  process.stdout.write(JSON.stringify({ request: null, response: null, console: [], environment: {}, error: String(err && err.stack || err) }));
});
