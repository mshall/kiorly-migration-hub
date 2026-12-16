/**
 * Multilingual header recognition: maps column captions in Arabic, English, French and Spanish to stable target fields.
 * Matching is exact after folding (case, accents, Arabic diacritics and tatweel, punctuation). No fuzzy guessing:
 * an unknown caption is reported as unrecognized so the operator maps it by hand.
 */
import { stripBidi } from "./field-parse.core.js";

export type TargetField = "externalId" | "fullName" | "dateOfBirth" | "sex" | "phone" | "nationalId" | "email" | "addressLine1" | "city" | "medicalRecordNumber";
export const TARGET_FIELDS: readonly TargetField[] = ["externalId", "fullName", "dateOfBirth", "sex", "phone", "nationalId", "email", "addressLine1", "city", "medicalRecordNumber"];
/** Fields whose values are identifiers and must stay text. */
export const IDENTIFIER_FIELDS: ReadonlySet<TargetField> = new Set<TargetField>(["externalId", "phone", "nationalId", "medicalRecordNumber"]);

const ALIASES: Record<TargetField, string[]> = {
  externalId: ["id", "source id", "external id", "identifiant source", "identifiant", "id externe", "identificador de origen", "identificador", "id externo", "معرف المصدر", "المعرف", "كود المريض"],
  fullName: ["name", "full name", "patient name", "patient", "nom complet", "nom", "nom du patient", "nombre completo", "nombre", "nombre del paciente", "الاسم", "الاسم الكامل", "اسم المريض"],
  dateOfBirth: ["dob", "date of birth", "birth date", "birthdate", "date de naissance", "naissance", "fecha de nacimiento", "nacimiento", "تاريخ الميلاد", "الميلاد"],
  sex: ["sex", "gender", "sexe", "genre", "sexo", "genero", "الجنس", "النوع"],
  phone: ["phone", "mobile", "telephone", "phone number", "telephone mobile", "numero de telephone", "tel", "telefono", "telefono movil", "numero de telefono", "celular", "الهاتف", "رقم الهاتف", "الموبايل", "الجوال", "رقم الموبايل"],
  nationalId: ["national id", "nid", "id number", "numero d identite nationale", "numero d identite", "cni", "carte d identite", "numero de identidad nacional", "documento de identidad", "dni", "cedula", "الرقم القومي", "رقم الهوية", "الهوية", "رقم قومي"],
  email: ["email", "e mail", "mail", "adresse e mail", "courriel", "correo electronico", "correo", "البريد الالكتروني", "الايميل", "بريد الكتروني"],
  addressLine1: ["address", "address line 1", "street", "adresse", "rue", "direccion", "calle", "العنوان"],
  city: ["city", "town", "ville", "ciudad", "localidad", "المدينة", "البلد"],
  medicalRecordNumber: ["mrn", "medical record number", "file number", "record number", "numero de dossier medical", "numero de dossier", "dossier", "numero de historia clinica", "historia clinica", "numero de expediente", "expediente", "رقم الملف الطبي", "رقم الملف", "رقم الحالة"],
};

/** Folds a caption for comparison. */
export function foldCaption(s: string): string {
  return stripBidi(s)
    .normalize("NFKD")
    .replace(/[ً-ٰٟـ]/g, "") // Arabic diacritics and tatweel
    .replace(/[̀-ͯ]/g, "") // Latin accents
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const INDEX: Map<string, TargetField> = (() => {
  const m = new Map<string, TargetField>();
  for (const f of TARGET_FIELDS) for (const a of ALIASES[f]) m.set(foldCaption(a), f);
  return m;
})();

export type HeaderMatch = { column: number; caption: string; field: TargetField | null; duplicateOf: number | null };

/** One result per column. A second column resolving to an already taken field is flagged (`duplicateOf`) and left unmapped. */
export function matchHeaders(captions: readonly string[]): HeaderMatch[] {
  const taken = new Map<TargetField, number>();
  return captions.map((caption, column) => {
    const f = INDEX.get(foldCaption(caption)) ?? null;
    if (f === null) return { column, caption, field: null, duplicateOf: null };
    const prior = taken.get(f);
    if (prior !== undefined) return { column, caption, field: null, duplicateOf: prior };
    taken.set(f, column);
    return { column, caption, field: f, duplicateOf: null };
  });
}
