// Load a clinic's starting catalogue into a fresh, empty database — and
// nothing else: no staff, patients, payments or stock. The clinic's first
// admin then creates their account on the live site (first-time setup), and
// the developer signs up at /developer-signup.
//
//   pnpm exec tsx prisma/load-catalog.ts --db <database name> --csv <file> [--apply]
//
// --db     the database to fill, on the same cluster as DATABASE_URL in .env.
//          Must be empty, and differ from .env's own database unless
//          --existing is given.
// --existing  add the catalogue to a database already in use (.env's own
//          included). Its other records are left alone; it must have no
//          medicines or services yet.
// --csv    medicines, in the careflow-import format: name, price, costPrice,
//          strength, dosageForm, requiresPrescription (other columns ignored).
//          Stock is always loaded as 0.
// --apply  actually write. Without it, only reports what it would load.
//
// Also loads the lab / radiology / procedure price list (catalog-services.ts).

import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { SERVICES } from "./catalog-services";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** RFC 4180 CSV: quoted fields may hold commas, quotes ("") and newlines. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function withDatabase(url: string, db: string): string {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
}

function databaseOf(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

function readMedicines(path: string) {
  const [header, ...rows] = parseCsv(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`The CSV has no "${name}" column.`);
    return i;
  };
  const c = {
    name: col("name"),
    price: col("price"),
    cost: col("costPrice"),
    strength: col("strength"),
    form: col("dosageForm"),
    rx: col("requiresPrescription"),
  };

  const seen = new Set<string>();
  const medicines = [];
  const skipped: string[] = [];
  for (const r of rows) {
    const name = r[c.name]?.trim() ?? "";
    const strength = r[c.strength]?.trim() ?? "";
    const unitPrice = Number(r[c.price]);
    const costPrice = Number(r[c.cost]) || 0;
    const key = `${name.toLowerCase()}|${strength.toLowerCase()}`;
    if (!name || !Number.isFinite(unitPrice) || unitPrice < 0 || costPrice < 0) {
      skipped.push(`bad row: ${r.join(",").slice(0, 80)}`);
      continue;
    }
    // The app keeps one catalog entry per name + strength.
    if (seen.has(key)) {
      skipped.push(`duplicate: ${name} ${strength}`.trim());
      continue;
    }
    seen.add(key);
    medicines.push({
      name,
      strength,
      form: r[c.form]?.trim().toLowerCase() || "other",
      unitPrice,
      costPrice,
      stock: 0,
      requiresPrescription: r[c.rx]?.trim().toLowerCase() === "true",
    });
  }
  return { medicines, skipped };
}

async function main() {
  const db = arg("db");
  const csv = arg("csv");
  const apply = process.argv.includes("--apply");
  const existing = process.argv.includes("--existing");
  const base = process.env.DATABASE_URL;
  if (!db || !csv) throw new Error("Usage: --db <database name> --csv <file> [--apply]");
  if (!base) throw new Error("DATABASE_URL is not set (run with --env-file=.env).");
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(db)) throw new Error("Database name: letters, digits, _ and - only.");
  if (db === databaseOf(base) && !existing) {
    throw new Error(`"${db}" is the database in .env — pick a new name, or pass --existing to add the catalogue to it.`);
  }

  const { medicines, skipped } = readMedicines(csv);
  const forms = new Map<string, number>();
  for (const m of medicines) forms.set(m.form, (forms.get(m.form) ?? 0) + 1);
  console.log(`Target database: ${db} (host ${new URL(base).hostname})`);
  console.log(`Medicines to load: ${medicines.length} (all at 0 stock); skipped rows: ${skipped.length}`);
  skipped.slice(0, 10).forEach((s) => console.log(`  - ${s}`));
  console.log(`  forms: ${[...forms].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${f} ${n}`).join(", ")}`);
  console.log(`  prescription-only: ${medicines.filter((m) => m.requiresPrescription).length}`);
  console.log(`Services to load: ${SERVICES.length}`);

  if (!apply) {
    console.log("\nDry run — nothing written. Add --apply to load.");
    return;
  }

  const prisma = new PrismaClient({ datasources: { db: { url: withDatabase(base, db) } } });
  try {
    // Never load over a catalogue; other records only with --existing.
    const counts = {
      users: await prisma.user.count(),
      patients: await prisma.patient.count(),
      visits: await prisma.visit.count(),
      medicines: await prisma.medicine.count(),
      services: await prisma.serviceItem.count(),
      payments: await prisma.subscriptionPayment.count(),
    };
    const used = Object.entries(counts).filter(
      ([k, n]) => n > 0 && (!existing || k === "medicines" || k === "services"),
    );
    if (used.length) {
      throw new Error(`"${db}" isn't empty (${used.map(([k, n]) => `${n} ${k}`).join(", ")}). Nothing written.`);
    }

    await prisma.serviceItem.createMany({
      data: SERVICES.map((s) => ({ ...s, parameters: s.parameters ?? [] })),
    });
    console.log(`Loaded ${SERVICES.length} services.`);

    for (let i = 0; i < medicines.length; i += 500) {
      await prisma.medicine.createMany({ data: medicines.slice(i, i + 500) });
      console.log(`Loaded medicines ${i + 1}–${Math.min(i + 500, medicines.length)}`);
    }
    console.log(
      `Done: ${await prisma.medicine.count()} medicines and ${await prisma.serviceItem.count()} services in "${db}".`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
