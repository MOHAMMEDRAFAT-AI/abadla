import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * تجهيز قاعدة البيانات تلقائياً:
 *   1. prisma generate
 *   2. prisma migrate deploy
 *   3. prisma/seed.mjs
 *
 * يعمل على Vercel أثناء البناء، ويمكن تشغيله محلياً عبر: npm run db:setup
 */

/** تحميل بسيط لملفات .env محلياً (على Vercel تكون المتغيرات محقونة مسبقاً). */
function loadEnvFile(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    const [, key, raw] = match;
    if (process.env[key] !== undefined) continue;
    let value = raw;
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

// .env.local له الأولوية على .env
loadEnvFile(resolve(process.cwd(), ".env.local"));
loadEnvFile(resolve(process.cwd(), ".env"));

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  console.error("\n✗ DATABASE_URL غير موجود.");
  console.error("  أضفه في Vercel → Settings → Environment Variables ثم أعد النشر.\n");
  process.exit(1);
}

// نتخطى الإعداد محلياً إذا كان الرابط ما زال SQLite قديماً.
if (databaseUrl.startsWith("file:")) {
  console.log("→ تخطي إعداد قاعدة البيانات: DATABASE_URL يشير إلى SQLite محلي.");
  process.exit(0);
}

// Prisma يحتاج رابطاً مباشراً للمهاجرات. نستعمل المتغيرات الشائعة إن لم يوجد DIRECT_URL.
const directUrl =
  process.env.DIRECT_URL?.trim() ||
  process.env.POSTGRES_URL_NON_POOLING?.trim() ||
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  databaseUrl;

const env = { ...process.env, DATABASE_URL: databaseUrl, DIRECT_URL: directUrl };

function run(command, args) {
  console.log(`\n→ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env,
    shell: true
  });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`\n✗ فشل الأمر: ${command} ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

run("npx", ["prisma", "generate"]);
const migrate = spawnSync("npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
  env,
  shell: true
});
if (migrate.status !== 0) {
  // إذا فشل ترحيل سابق (مثل خطأ تعليق SQL في 20261205000000_paid_status)، نعلّمه كـ rolled-back ونعيد المحاولة
  console.log("\n→ محاولة استعادة الترحيل المتعثر وإعادة التطبيق...");
  spawnSync("npx", ["prisma", "migrate", "resolve", "--rolled-back", "20261205000000_paid_status"], {
    stdio: "inherit",
    env,
    shell: true
  });
  run("npx", ["prisma", "migrate", "deploy"]);
}
run("node", ["prisma/seed.mjs"]);

console.log("\n✓ قاعدة البيانات جاهزة وتم زرع القائمة.\n");
