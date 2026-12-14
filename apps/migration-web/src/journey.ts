/** Simplified provider journey — hides technical complexity. */

export const PROVIDER_JOURNEY_STEPS = [
  "BUSINESS_TYPE",
  "CURRENT_SYSTEM",
  "ACCESS_METHODS",
  "SCOPE_AUTHORIZATION",
  "COMPATIBILITY_ASSESSMENT",
  "RECOMMENDED_METHOD",
  "PREREQUISITES",
  "EXTRACTION",
  "PREVIEW",
  "EXCEPTIONS",
  "APPROVE",
  "SCHEDULE_CUTOVER",
  "GO_LIVE",
  "HISTORY_AND_SUPPORT",
] as const;

export type ProviderJourneyStep = (typeof PROVIDER_JOURNEY_STEPS)[number];

export const STEP_COPY_AR: Record<ProviderJourneyStep, { title: string; body: string }> = {
  BUSINESS_TYPE: { title: "نوع نشاطك", body: "عيادة، صيدلية، معمل، أشعة، أسنان، تمريض، أو غير ذلك." },
  CURRENT_SYSTEM: { title: "نظامك الحالي", body: "اسم البرنامج أو طريقة العمل الحالية (حتى لو إكسل أو ورق)." },
  ACCESS_METHODS: { title: "طرق الوصول المصرح بها", body: "ملفات، متصفح، قاعدة بيانات، أو وكيل ويندوز — فقط بما تأذن به." },
  SCOPE_AUTHORIZATION: { title: "نطاق الترحيل", body: "حدد الفروع والبيانات المسموح ترحيلها." },
  COMPATIBILITY_ASSESSMENT: { title: "تقييم التوافق", body: "نتيجة مبنية على أدلة — بدون ادعاءات غير مختبرة." },
  RECOMMENDED_METHOD: { title: "الطريقة المقترحة", body: "نفضّل بدون تثبيت، ونلجأ للوكيل فقط عند الحاجة." },
  PREREQUISITES: { title: "المتطلبات", body: "ما يلزم قبل البدء (تفويض، اتصال، ملفات)." },
  EXTRACTION: { title: "استخراج البيانات", body: "تتبع واضح للتقدم والاستثناءات." },
  PREVIEW: { title: "معاينة", body: "راجع عينة قبل الاعتماد." },
  EXCEPTIONS: { title: "الاستثناءات", body: "حل النقاط الحرجة فقط." },
  APPROVE: { title: "الموافقة", body: "ربط الموافقة بنسخة النطاق والخرائط." },
  SCHEDULE_CUTOVER: { title: "جدولة التحويل", body: "نافذة مناسبة لعملك." },
  GO_LIVE: { title: "البدء على كيورلي", body: "تشغيل مع تحقق بعد التحويل." },
  HISTORY_AND_SUPPORT: { title: "الأرشيف والدعم", body: "الوصول للسجلات التاريخية والدعم." },
};
