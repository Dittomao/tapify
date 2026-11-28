import { existsSync } from "node:fs";

const required = [
  "README.md",
  "CONTEXT.md",
  "AGENTS.md",
  "CONTRIBUTING.md",
  "LICENSE",
  ".gitignore",
  ".gitattributes",
  "docs/product/SCOPE.md",
  "docs/product/ROADMAP.md",
  "docs/architecture/SYSTEM.md",
  "docs/architecture/DATA_MODEL.md",
  "docs/architecture/OPERATIONS.md",
  "docs/decisions/0001-cloudflare-workers-d1.md",
  "docs/decisions/0002-use-302-not-301.md",
  "docs/decisions/0003-one-destination-per-qr.md",
  "docs/decisions/0004-test-domain-before-print.md",
  "docs/decisions/0005-first-scan-activation.md",
  "docs/research/README.md",
  "docs/research/video/VIDEO_ANALYSIS.md",
  "docs/research/video/TRANSCRIPT_EN.md",
  "docs/research/video/SOURCE.md",
  "docs/research/apk/APK_REPORT.md",
  "migrations/0001_init.sql"
];

const missing = required.filter((file) => !existsSync(file));

if (missing.length > 0) {
  console.error("Missing required context files:");
  for (const file of missing) console.error(`  - ${file}`);
  process.exit(1);
}

console.log(`Context check passed (${required.length} required files present).`);
