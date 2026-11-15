/**
 * Writes presentation/qr.png: a QR code of the live HAVEN URL for the slides, so judges can open
 * the app on their phones. Generated locally (no online service). Run with `npm run qr`, or
 * `npm run qr -- <url>` for a different address.
 */
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const LIVE_URL = "https://adeebtarzi.github.io/ec-2026/";
// Large enough to stay sharp on a projected slide.
const SIZE_PX = 1024;
// Error correction "M" tolerates about 15% damage, enough for a photographed projector screen.
const ERROR_CORRECTION = "M";

const url = process.argv[2] ?? LIVE_URL;
const output = resolve(dirname(fileURLToPath(import.meta.url)), "../../presentation/qr.png");

mkdirSync(dirname(output), { recursive: true });
await QRCode.toFile(output, url, { width: SIZE_PX, margin: 4, errorCorrectionLevel: ERROR_CORRECTION });
process.stdout.write(`QR code for ${url} written to ${output}\n`);
