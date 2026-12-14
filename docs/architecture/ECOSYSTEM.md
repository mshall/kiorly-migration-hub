# Kiorly Migration Hub — ecosystem placement

```
Kiorly Ecosystem
├── Marketplace (optional; Hub must work without it)
├── Kiorly for Business
│   ├── Clinic ──┐
│   ├── Pharmacy ┤
│   ├── Lab      ┼── versioned platform contracts ──► Migration Hub
│   ├── Radiology┤
│   ├── Dental   ┤
│   ├── Nursing  ┤
│   └── Future   ┘
└── Shared Platform Services
    ├── Migration Hub (this service)
    ├── Identity / Passport
    ├── Pay / Messaging / AI / Integration Hub / Workflow
    ├── Growth CRM / Consent / Audit
    └── Control Center (governance, not mandatory sync mediation)
```

Products remain systems of record. Hub orchestrates authorized extraction → transform → validate → product receivers.
