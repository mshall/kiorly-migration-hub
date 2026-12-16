import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeSourceBytes, sniffDelimiter, parseDelimited } from "./source-text.core.js";
import { parseDate, parseNumber, parseIdentifier, normalizeDigits } from "./field-parse.core.js";
import { matchHeaders } from "./header-alias.core.js";
import { buildLocalizedExport, buildErrorReport, readIdentifierRow } from "./localized-export.core.js";
import { importSourceFile } from "./import-pipeline.core.js";

const enc = (s: string) => new TextEncoder().encode(s);
const bom = (s: string) => Uint8Array.from([0xef, 0xbb, 0xbf, ...enc(s)]);
const CP1252: Record<string, number> = { "é": 0xe9, "è": 0xe8, "ñ": 0xf1, "á": 0xe1, "í": 0xed, "ó": 0xf3, "ú": 0xfa, "ç": 0xe7, "à": 0xe0 };
const cp1252 = (s: string) => Uint8Array.from([...s].map((c) => CP1252[c] ?? c.charCodeAt(0)));
const cp1256 = (s: string) => {
  const t = new TextDecoder("windows-1256");
  const map = new Map<string, number>();
  for (let b = 0x80; b < 256; b++) map.set(t.decode(Uint8Array.of(b)), b);
  return Uint8Array.from([...s].map((c) => map.get(c) ?? c.charCodeAt(0)));
};

test("decode: utf-8, bom, utf-16, windows-1252, windows-1256", () => {
  const a = decodeSourceBytes(enc("nom;ville\nÉlodie;Genève\n"));
  assert.ok(a.ok && a.text.includes("Genève") && a.encoding === "utf-8" && a.confidence === "certain");
  const b = decodeSourceBytes(bom("اسم,مدينة\nمحمد,القاهرة\n"));
  assert.ok(b.ok && b.bomRemoved && b.text.startsWith("اسم") && b.notes.includes("BOM_REMOVED"));
  const c = decodeSourceBytes(cp1252("nombre;ciudad\nJosé Muñoz;Málaga\n"));
  assert.ok(c.ok && c.encoding === "windows-1252" && c.text.includes("Muñoz") && c.confidence === "assumed" && c.notes.includes("ENCODING_ASSUMED"));
  const d = decodeSourceBytes(cp1256("الاسم,المدينة\nمحمد,القاهرة\n"));
  assert.ok(d.ok && d.encoding === "windows-1256" && d.text.includes("القاهرة"));
  const u16 = Uint8Array.from([0xff, 0xfe, ...[..."a,b\n1,é"].flatMap((ch) => [ch.charCodeAt(0) & 255, ch.charCodeAt(0) >> 8])]);
  const e = decodeSourceBytes(u16);
  assert.ok(e.ok && e.encoding === "utf-16le" && e.text.endsWith("é"));
});

test("decode: declared encoding is strict, replacement is never imported", () => {
  const bad = Uint8Array.from([0x61, 0xff, 0xfe, 0x62]);
  assert.equal(decodeSourceBytes(bad, { encoding: "utf-8" }).ok, false);
  const ok = decodeSourceBytes(cp1252("é"), { encoding: "windows-1252" });
  assert.ok(ok.ok && ok.text === "é" && ok.confidence === "declared");
  assert.equal(decodeSourceBytes(Uint8Array.from([0xff, 0xfe, 0, 0, 1, 0, 0, 0])).ok, false);
  assert.equal(decodeSourceBytes(enc("abc"), { encoding: "latin9" as never }).ok, false);
});

test("delimiter: detects, rejects ambiguity, honours declared", () => {
  assert.deepEqual(sniffDelimiter("a;b;c\n1;2;3\n"), { ok: true, delimiter: ";", declared: false });
  const amb = sniffDelimiter("a,b;c\n1,2;3\n");
  assert.ok(!amb.ok && amb.code === "DELIMITER_AMBIGUOUS" && amb.candidates.length === 2);
  assert.ok(!sniffDelimiter("single\nvalue\n").ok);
  assert.deepEqual(sniffDelimiter("a,b;c\n1,2;3\n", ";"), { ok: true, delimiter: ";", declared: true });
});

test("parse: quotes, embedded newlines and leading zeros survive", () => {
  const p = parseDelimited('id,name\r\n"00123","Ali ""Bo""\nX"\r\n', ",");
  assert.deepEqual(p.rows[1], ["00123", 'Ali "Bo"\nX']);
});

test("dates: ambiguity rejected, resolvable accepted, two-digit year rejected, Arabic-Indic digits", () => {
  assert.deepEqual(parseDate("03/04/1990"), { ok: false, code: "DATE_AMBIGUOUS" });
  assert.deepEqual(parseDate("03/04/1990", "DMY"), { ok: true, iso: "1990-04-03", order: "DMY" });
  assert.deepEqual(parseDate("03/04/1990", "MDY"), { ok: true, iso: "1990-03-04", order: "MDY" });
  assert.deepEqual(parseDate("25/04/1990"), { ok: true, iso: "1990-04-25", order: "DMY" });
  assert.deepEqual(parseDate("04/25/1990"), { ok: true, iso: "1990-04-25", order: "MDY" });
  assert.deepEqual(parseDate("1990-04-25"), { ok: true, iso: "1990-04-25", order: "YMD" });
  assert.deepEqual(parseDate("05/05/1990"), { ok: true, iso: "1990-05-05", order: "DMY" });
  assert.deepEqual(parseDate("03/04/90"), { ok: false, code: "DATE_TWO_DIGIT_YEAR" });
  assert.deepEqual(parseDate("31/02/1990", "DMY"), { ok: false, code: "DATE_INVALID" });
  assert.deepEqual(parseDate("٢٥/٠٤/١٩٩٠"), { ok: true, iso: "1990-04-25", order: "DMY" });
  assert.deepEqual(parseDate("‏25/04/1990"), { ok: true, iso: "1990-04-25", order: "DMY" });
});

test("numbers: separators explicit, Arabic separators, ambiguity rejected", () => {
  assert.deepEqual(parseNumber("1,234"), { ok: false, code: "NUMBER_AMBIGUOUS" });
  assert.deepEqual(parseNumber("1.234"), { ok: false, code: "NUMBER_AMBIGUOUS" });
  assert.deepEqual(parseNumber("1,234", "dot-decimal"), { ok: true, value: 1234, format: "dot-decimal" });
  assert.deepEqual(parseNumber("1,234", "comma-decimal"), { ok: true, value: 1.234, format: "comma-decimal" });
  assert.deepEqual(parseNumber("1.234,56"), { ok: true, value: 1234.56, format: "comma-decimal" });
  assert.deepEqual(parseNumber("1,234.56"), { ok: true, value: 1234.56, format: "dot-decimal" });
  assert.deepEqual(parseNumber("1 234,5"), { ok: true, value: 1234.5, format: "comma-decimal" });
  assert.deepEqual(parseNumber("١٢٣٫٥"), { ok: true, value: 123.5, format: "comma-decimal" });
  assert.deepEqual(parseNumber("12,50"), { ok: true, value: 12.5, format: "comma-decimal" });
  assert.deepEqual(parseNumber("1,234,567"), { ok: true, value: 1234567, format: "dot-decimal" });
  assert.deepEqual(parseNumber("abc"), { ok: false, code: "NUMBER_INVALID" });
  assert.deepEqual(parseNumber("1,2,3"), { ok: false, code: "NUMBER_INVALID" });
});

test("identifiers: zeros, mixed Arabic/Latin, direction marks, digit folding", () => {
  const p = parseIdentifier("0100123456", { expectedLength: 10 });
  assert.equal(p.stored, "0100123456");
  assert.equal(p.leadingZeroSuspect, false);
  assert.equal(parseIdentifier("100123456", { expectedLength: 10 }).leadingZeroSuspect, true);
  const m = parseIdentifier("أ-١٢٣/ABC");
  assert.equal(m.stored, "أ-١٢٣/ABC");
  assert.equal(m.matchKey, "أ123abc");
  const d = parseIdentifier("‏٠١٠٠");
  assert.ok(d.hadDirectionMarks);
  assert.equal(d.stored, "٠١٠٠");
  assert.equal(d.matchKey, "0100");
  assert.equal(d.raw, "‏٠١٠٠");
  assert.equal(normalizeDigits("۰۱۲"), "012");
});

test("headers: ar/en/fr/es captions map to stable fields, duplicates flagged, unknown left unmapped", () => {
  const m = matchHeaders(["الاسم الكامل", "Date de naissance", "Teléfono", "Número de historia clínica", "National ID", "Nom", "غير معروف"]);
  assert.deepEqual(m.map((x) => x.field), ["fullName", "dateOfBirth", "phone", "medicalRecordNumber", "nationalId", null, null]);
  assert.equal(m[5]!.duplicateOf, 0);
});

test("export: captions localized, stable ids line, formula guard, round trip", () => {
  const caps = { externalId: "Identifiant source", fullName: "Nom complet", dateOfBirth: "Date de naissance", sex: "Sexe", phone: "Téléphone", nationalId: "N° identité", email: "E-mail", addressLine1: "Adresse", city: "Ville", medicalRecordNumber: "N° dossier" };
  const csv = buildLocalizedExport([{ externalId: "00123", fullName: '=HYPERLINK("x")', phone: "+201001234567", dateOfBirth: "1990-04-25" }], caps);
  assert.ok(csv.startsWith("﻿#kiorly:fields,externalId,"));
  assert.ok(csv.includes("Nom complet"));
  assert.ok(csv.includes("'=HYPERLINK"));
  const back = importSourceFile(enc(csv));
  assert.ok(back.ok && back.fromLocalizedExport && back.rows.length === 1);
  if (back.ok) {
    assert.equal(back.rows[0]!.values.externalId, "00123");
    assert.equal(back.rows[0]!.values.phone, "+201001234567");
    assert.equal(back.rows[0]!.values.dateOfBirth, "1990-04-25");
  }
  assert.deepEqual(readIdentifierRow(["#kiorly:fields", "phone"]), ["phone"]);
  assert.equal(readIdentifierRow(["x"]), null);
});

test("error report: operator language captions, stable code column", () => {
  const r = buildErrorReport(
    [{ row: 3, column: "Date", code: "DATE_AMBIGUOUS", severity: "blocker", message: "Fecha ambigua", value: "03/04/1990" }],
    { row: "Fila", column: "Columna", code: "Código de error", severity: "Gravedad", message: "Mensaje", value: "Valor encontrado", suggestion: "Corrección sugerida", severities: { blocker: "Bloquea la importación", warn: "Advertencia", info: "Información" } },
  );
  assert.ok(r.includes("Fila,Columna,Código de error") && r.includes("DATE_AMBIGUOUS") && r.includes("Bloquea la importación"));
});
