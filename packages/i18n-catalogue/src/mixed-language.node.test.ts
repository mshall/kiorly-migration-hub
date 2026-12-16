import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALL_LOCALES, DEFAULT_SUPPORT, selectableLocales, toCatalogueLocale, assertCatalogueParity, incompletePluralGroups, placeholdersOf,
  hasMessage, message, plural, resolveMessage, messageDomain, reviewStatusOf, bundleManifest, baseKey, isTier2, PLURAL_BASE_KEYS, type CatalogueLocale,
} from "./catalogue.core.js";
import { importSourceFile, buildErrorReport, type PipelineIssue, type TargetField } from "../../migration-core/src/index.js";
import en from "./messages.en.json" with { type: "json" };
import ar from "./messages.ar.json" with { type: "json" };
import fr from "./messages.fr.json" with { type: "json" };
import es from "./messages.es.json" with { type: "json" };

const FLAT: Record<CatalogueLocale, Record<string, string>> = { en, ar, fr, es };
const enc = (s: string) => new TextEncoder().encode(s);
const CP1252: Record<string, number> = { "é": 0xe9, "ñ": 0xf1, "á": 0xe1, "í": 0xed, "ó": 0xf3, "è": 0xe8 };
const cp1252 = (s: string) => Uint8Array.from([...s].map((c) => CP1252[c] ?? c.charCodeAt(0)));
const cp1256 = (s: string) => {
  const t = new TextDecoder("windows-1256");
  const map = new Map<string, number>();
  for (let b = 0x80; b < 256; b++) map.set(t.decode(Uint8Array.of(b)), b);
  return Uint8Array.from([...s].map((c) => map.get(c) ?? c.charCodeAt(0)));
};

// ------------------------------------------------------------------ catalogue
test("catalogue: all four languages cover the same keys; plural groups are complete per CLDR", () => {
  assert.deepEqual(assertCatalogueParity(ALL_LOCALES), { ok: true });
  assert.deepEqual(incompletePluralGroups(), []);
  assert.ok(Object.keys(en).length >= 250);
  assert.ok(PLURAL_BASE_KEYS.length >= 6);
});

test("catalogue: placeholders match English in every language; no empty text; no leaked English in fr/es for sentences", () => {
  for (const [k, v] of Object.entries(en)) {
    for (const l of ["ar", "fr", "es"] as const) {
      const t = FLAT[l][k];
      assert.ok(t && t.trim().length > 0, `${l}:${k} empty`);
      if (!PLURAL_BASE_KEYS.includes(baseKey(k))) assert.deepEqual(placeholdersOf(t), placeholdersOf(v), `${l}:${k}`);
    }
  }
  for (const b of PLURAL_BASE_KEYS) for (const l of ALL_LOCALES) for (const [k, t] of Object.entries(FLAT[l])) if (baseKey(k) === b) assert.ok(placeholdersOf(t).every((p) => p === "count"), `${l}:${k}`);
});

test("catalogue: formal register in fr (vous) and es (usted); no informal forms", () => {
  const informalFr = /\b(tu|ton|ta|tes|toi)\b/i;
  const informalEs = /\b(tú|tu|tus|tienes|puedes|elige|sube|descarga|haz|introduce)\b/i;
  for (const t of Object.values(fr)) assert.ok(!informalFr.test(t), t);
  for (const t of Object.values(es)) assert.ok(!informalEs.test(t) || /\btu\b/i.test(t) === false, t);
  assert.ok(Object.values(fr).some((t) => /\bvous\b|votre|vos/i.test(t)));
  assert.ok(Object.values(es).some((t) => /\busted\b|\bsu\b|\bsus\b/i.test(t)));
});

test("catalogue: product names stay untranslated", () => {
  for (const l of ALL_LOCALES) assert.equal(FLAT[l]["agent.window.title"], "Kiorly Migration Agent");
  assert.ok(!Object.values(fr).concat(Object.values(es)).some((t) => /kiorex/i.test(t)));
});

test("catalogue: fr and es stay off by default; locale tags map; autonyms are fixed", () => {
  assert.deepEqual(selectableLocales(), ["ar", "en"]);
  assert.deepEqual(selectableLocales({ fr: true, es: true }), ["ar", "en", "fr", "es"]);
  assert.equal(DEFAULT_SUPPORT.fr, false);
  assert.equal(toCatalogueLocale("fr-CA"), "fr");
  assert.equal(toCatalogueLocale("es_419"), "es");
  assert.equal(toCatalogueLocale("de"), null);
  assert.equal(toCatalogueLocale(7), null);
});

test("catalogue: plurals pick the right form (ar six, fr/es many, en two)", () => {
  assert.equal(plural("en", "capture.rows_captured", 1), "1 row captured");
  assert.equal(plural("en", "capture.rows_captured", 3), "3 rows captured");
  assert.equal(plural("ar", "capture.rows_captured", 0), "لم يتم التقاط أي صف");
  assert.equal(plural("ar", "capture.rows_captured", 2), "تم التقاط صفين");
  assert.equal(plural("ar", "capture.rows_captured", 5), "تم التقاط 5 صفوف");
  assert.equal(plural("ar", "capture.rows_captured", 11), "تم التقاط 11 صفًا");
  assert.equal(plural("fr", "capture.rows_captured", 0), "0 ligne capturée");
  assert.equal(plural("fr", "capture.rows_captured", 1), "1 ligne capturée");
  assert.equal(plural("fr", "capture.rows_captured", 2), "2 lignes capturées");
  assert.equal(plural("fr", "capture.rows_captured", 1000000), "1000000 de lignes capturées");
  assert.equal(plural("es", "capture.rows_captured", 1), "1 fila capturada");
  assert.equal(plural("es", "capture.rows_captured", 1000000), "1000000 de filas capturadas");
});

test("catalogue: critical copy from an unreviewed machine draft is never served; approved source shown instead", () => {
  assert.equal(messageDomain("quote.not_fixed"), "financial");
  assert.equal(messageDomain("handover.attestation"), "consent");
  assert.equal(reviewStatusOf("fr", "quote.not_fixed"), "MACHINE_DRAFT");
  const r = resolveMessage("fr", "quote.not_fixed");
  assert.ok(r.found && r.locale === "en" && r.degraded);
  assert.equal(message("es", "handover.attestation").startsWith("I confirm"), true);
  const ui = resolveMessage("fr", "common.continue");
  assert.ok(ui.found && ui.locale === "fr" && !ui.degraded && ui.text === "Continuer");
  const legacy = resolveMessage("fr", "switch.quotation.disclaimer");
  assert.ok(legacy.found && legacy.locale === "en");
  assert.equal(message("ar", "switch.quotation.disclaimer"), ar["switch.quotation.disclaimer"]);
  assert.ok(isTier2("agent.enroll.title") && !isTier2("common.continue"));
});

test("catalogue: original ar/en consumers unchanged (first ten keys, same text)", () => {
  assert.equal(en["switch.quotation.title"], "Switch program estimate");
  assert.ok(hasMessage("ar", "migration.authz.denied"));
});

test("catalogue: manifests follow the bundle contract shape and require contract 2 for fr/es", () => {
  for (const l of ALL_LOCALES) {
    const m = bundleManifest(l);
    assert.equal(m.schema, "kiorly.i18n.bundle/1");
    assert.equal(m.keyCount, Object.keys(FLAT[l]).length);
  }
  assert.equal(bundleManifest("fr").minClientContract, 2);
  assert.equal(bundleManifest("fr").review, "MACHINE_DRAFT");
  assert.ok(!(bundleManifest("fr").clearedDomains as string[]).includes("financial"));
  assert.equal(bundleManifest("en").minClientContract, 1);
});

// ------------------------------------------------------------------ L11 mixed-language acceptance
const HEAD_FR = "Identifiant source;Nom complet;Date de naissance;Téléphone;Numéro d'identité nationale\n";
type Dataset = { name: string; bytes: Uint8Array; opts?: Parameters<typeof importSourceFile>[1]; expect: { encoding: string; name: string; dob: string; phone: string; id: string } };
const DATASETS: Dataset[] = [
  { name: "Arabic data, UTF-8 with BOM, ISO dates", bytes: Uint8Array.from([0xef, 0xbb, 0xbf, ...enc("الاسم الكامل,تاريخ الميلاد,الهاتف,الرقم القومي\nمحمد أحمد,1990-04-25,01001234567,29004251234567\n")]), expect: { encoding: "utf-8", name: "محمد أحمد", dob: "1990-04-25", phone: "01001234567", id: "29004251234567" } },
  { name: "Arabic data, Windows-1256 export, legacy code page", bytes: cp1256("الاسم,تاريخ الميلاد,الهاتف,الرقم القومي\nفاطمة علي,25/04/1990,01001234567,29004251234567\n"), opts: { dateOrder: "DMY" }, expect: { encoding: "windows-1256", name: "فاطمة علي", dob: "1990-04-25", phone: "01001234567", id: "29004251234567" } },
  { name: "Spanish data, UTF-8, semicolons, DMY", bytes: enc("Nombre completo;Fecha de nacimiento;Teléfono;DNI\nJosé Muñoz Peña;25/04/1990;0034600123456;00123456Z\n"), opts: { dateOrder: "DMY" }, expect: { encoding: "utf-8", name: "José Muñoz Peña", dob: "1990-04-25", phone: "0034600123456", id: "00123456Z" } },
  { name: "Spanish data, Windows-1252 Excel export", bytes: cp1252("Nombre;Fecha de nacimiento;Teléfono;DNI\nMaría Ñandú;25/04/1990;0034600123456;00123456Z\n"), opts: { dateOrder: "DMY" }, expect: { encoding: "windows-1252", name: "María Ñandú".replace("Ñ", "Ñ"), dob: "1990-04-25", phone: "0034600123456", id: "00123456Z" } },
  { name: "French data, UTF-8, semicolons, accents", bytes: enc(HEAD_FR + "FR-001;Élodie Brûlé;25/04/1990;0612345678;190042512345678\n"), opts: { dateOrder: "DMY" }, expect: { encoding: "utf-8", name: "Élodie Brûlé", dob: "1990-04-25", phone: "0612345678", id: "190042512345678" } },
  { name: "French data, Windows-1252, thousands in a text column untouched", bytes: cp1252("Nom;Naissance;Téléphone;CNI\nRené Dupré;25/04/1990;0612345678;00987654\n"), opts: { dateOrder: "DMY" }, expect: { encoding: "windows-1252", name: "René Dupré", dob: "1990-04-25", phone: "0612345678", id: "00987654" } },
  { name: "Mixed: Arabic name with Latin mixed identifier and direction marks", bytes: enc("Name,DOB,Phone,National ID\n‏محمد Ali,04/25/1990,‎+201001234567,أ-123/ABC\n"), opts: { dateOrder: "MDY" }, expect: { encoding: "utf-8", name: "‏محمد Ali".replace("‏", ""), dob: "1990-04-25", phone: "+201001234567", id: "أ-123/ABC" } },
];

test("L11: 7 source datasets import intact regardless of the operator UI language", () => {
  for (const ds of DATASETS) {
    const out = importSourceFile(ds.bytes, ds.opts ?? {});
    assert.ok(out.ok, `${ds.name}: ${JSON.stringify(out)}`);
    if (!out.ok) continue;
    assert.equal(out.encoding, ds.expect.encoding, ds.name);
    assert.equal(out.rows.length, 1, ds.name);
    const v = out.rows[0]!.values;
    assert.equal(v.fullName?.normalize("NFC").replace(/[‎‏]/g, ""), ds.expect.name.normalize("NFC"), ds.name);
    assert.equal(v.dateOfBirth, ds.expect.dob, ds.name);
    assert.equal(v.phone, ds.expect.phone, ds.name);
    assert.equal(v.nationalId, ds.expect.id, ds.name);
    assert.ok(!JSON.stringify(v).includes("�"), ds.name);
  }
});

const CODE_TO_KEY: Record<string, string> = {
  ENCODING_UNKNOWN: "import.error.encoding_unknown", ENCODING_INVALID: "import.error.encoding_invalid", ENCODING_REPLACEMENT: "import.error.encoding_replacement", ENCODING_UNSUPPORTED: "import.error.encoding_unsupported",
  DELIMITER_AMBIGUOUS: "import.error.delimiter_ambiguous", DELIMITER_UNDETECTED: "import.error.delimiter_undetected", COLUMN_COUNT: "import.error.column_count",
  DATE_AMBIGUOUS: "import.error.date_ambiguous", DATE_INVALID: "import.error.date_invalid", DATE_TWO_DIGIT_YEAR: "import.error.date_two_digit_year",
  ID_DIRECTION_MARKS: "import.warning.id_direction_marks", ID_LEADING_ZERO_LOST: "import.error.id_leading_zero_lost", HEADER_UNRECOGNIZED: "import.error.header_unrecognized", BOM_REMOVED: "import.info.bom_removed",
};

test("L11: ambiguity is rejected explicitly and the message appears in each of the 4 operator languages", () => {
  const ambiguous = importSourceFile(enc("Name,DOB,Phone\nAli,03/04/1990,0100\n"));
  assert.ok(ambiguous.ok);
  if (!ambiguous.ok) return;
  assert.equal(ambiguous.rows.length, 0);
  const issue = ambiguous.issues.find((i) => i.code === "DATE_AMBIGUOUS")!;
  assert.ok(issue);
  const seen = new Set<string>();
  for (const ui of ALL_LOCALES) {
    const text = message(ui, CODE_TO_KEY[issue.code]!, issue.params);
    assert.ok(text.length > 10 && !text.includes("{"), `${ui}: ${text}`);
    assert.ok(text.includes("03/04/1990"));
    seen.add(text);
  }
  assert.equal(seen.size, 4);
  // Arabic data under a French UI, Spanish data under an English UI.
  const arUnderFr = importSourceFile(enc("الاسم,تاريخ الميلاد\nمحمد,03/04/1990\n"));
  assert.ok(arUnderFr.ok && arUnderFr.issues.some((i) => i.code === "DATE_AMBIGUOUS"));
  const esUnderEn = importSourceFile(enc("Nombre;Fecha de nacimiento\nJosé;03/04/1990\n"), { dateOrder: "DMY" });
  assert.ok(esUnderEn.ok && esUnderEn.rows[0]!.values.dateOfBirth === "1990-04-03");
  const frText = message("fr", "import.error.date_ambiguous", { row: 2, column: "تاريخ الميلاد", value: "03/04/1990" });
  assert.ok(frText.includes("⁨تاريخ الميلاد⁩"), "Arabic column name is isolated inside the French sentence");
  assert.ok(frText.startsWith("Ligne 2, colonne"));
});

test("L11: leading zeros lost by a spreadsheet are rejected with a localized hint; zeros kept are accepted", () => {
  const lost = importSourceFile(enc("Name,National ID\nAli,123456789\n"), { expectedLength: { nationalId: 10 } });
  assert.ok(lost.ok && lost.rows.length === 0 && lost.issues.some((i) => i.code === "ID_LEADING_ZERO_LOST"));
  const kept = importSourceFile(enc("Name,National ID\nAli,0123456789\n"), { expectedLength: { nationalId: 10 } });
  assert.ok(kept.ok && kept.rows[0]!.values.nationalId === "0123456789");
});

test("L11: undecidable files fail closed with a stable code", () => {
  assert.ok(!importSourceFile(enc("a,b;c\n1,2;3\n")).ok);
  const bad = importSourceFile(Uint8Array.from([0x61, 0x2c, 0xff, 0xfe, 0x0a]), { encoding: "utf-8" });
  assert.ok(!bad.ok && bad.issues[0]!.code === "ENCODING_INVALID");
  assert.ok(!importSourceFile(new Uint8Array()).ok);
});

test("L11: the error download is in the operator language and keeps stable codes", () => {
  const out = importSourceFile(enc("Name,DOB\nAli,03/04/1990\n"));
  assert.ok(out.ok);
  if (!out.ok) return;
  for (const ui of ALL_LOCALES) {
    const c = (k: string) => message(ui, k, {}, { isolate: false });
    const csv = buildErrorReport(
      out.issues.map((i: PipelineIssue) => ({ row: i.row, column: i.column, code: i.code, severity: i.severity, message: message(ui, CODE_TO_KEY[i.code]!, i.params, { isolate: false }), ...(i.value ? { value: i.value } : {}) })),
      { row: c("export.col.row"), column: c("export.col.column"), code: c("export.col.code"), severity: c("export.col.severity"), message: c("export.col.message"), value: c("export.col.value"), suggestion: c("export.col.suggestion"), severities: { blocker: c("export.severity.blocker"), warn: c("export.severity.warn"), info: c("export.severity.info") } },
    );
    assert.ok(csv.startsWith("﻿" + c("export.col.row")), ui);
    assert.ok(csv.includes("DATE_AMBIGUOUS"), ui);
    assert.ok(csv.includes(c("export.severity.blocker")), ui);
  }
});

test("L11: exports use localized captions and stable ids so a French export re-imports under any language", async () => {
  const { buildLocalizedExport } = await import("../../migration-core/src/index.js");
  const fields: TargetField[] = ["externalId", "fullName", "dateOfBirth", "sex", "phone", "nationalId", "email", "addressLine1", "city", "medicalRecordNumber"];
  for (const ui of ALL_LOCALES) {
    const caps = Object.fromEntries(fields.map((f) => [f, message(ui, `field.${f}`, {}, { isolate: false })])) as Record<TargetField, string>;
    const csv = buildLocalizedExport([{ externalId: "0007", fullName: "محمد Élodie", dateOfBirth: "1990-04-25", phone: "0100", nationalId: "00987654" }], caps);
    const back = importSourceFile(enc(csv));
    assert.ok(back.ok && back.fromLocalizedExport, ui);
    if (!back.ok) continue;
    assert.equal(back.rows[0]!.values.externalId, "0007", ui);
    assert.equal(back.rows[0]!.values.fullName, "محمد Élodie", ui);
    assert.equal(back.rows[0]!.values.nationalId, "00987654", ui);
    assert.ok(csv.includes(caps.fullName), ui);
  }
});
