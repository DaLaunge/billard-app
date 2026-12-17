// Schreibt public/.well-known/assetlinks.json fuer die Android-App (Trusted Web Activity).
// Aufruf: node scripts/makeAssetLinks.mjs <SHA256-Fingerabdruck> [weiterer Fingerabdruck ...]
// Die Fingerabdruecke stehen in der Play Console unter "Test und Release > Einrichtung > App-Integritaet"
// (App-Signaturschluessel UND Uploadschluessel eintragen), Format AA:BB:CC:... (32 Paare).
// Ohne gueltige Datei startet die App mit einer Browser-Adressleiste statt im Vollbild.
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../android/twa-manifest.json", import.meta.url), "utf8")).packageId;
const prints = process.argv.slice(2).map((s) => s.trim().toUpperCase());
if (prints.length === 0) {
  console.error("Bitte mindestens einen SHA-256-Fingerabdruck angeben.");
  process.exit(1);
}
const bad = prints.filter((p) => !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(p));
if (bad.length) {
  console.error("Kein gueltiger SHA-256-Fingerabdruck: " + bad.join(", "));
  process.exit(1);
}
const data = [{
  relation: ["delegate_permission/common.handle_all_urls"],
  target: { namespace: "android_app", package_name: pkg, sha256_cert_fingerprints: [...new Set(prints)] },
}];
const dir = new URL("../public/.well-known/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("assetlinks.json", dir), JSON.stringify(data, null, 2) + "\n");
console.log(`public/.well-known/assetlinks.json geschrieben (${pkg}, ${prints.length} Fingerabdruck/-druecke).`);
