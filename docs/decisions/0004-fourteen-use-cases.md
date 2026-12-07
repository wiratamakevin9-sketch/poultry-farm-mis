# ADR 0004: Adopt the 14 use cases of the interim presentation

Status: accepted (2026-12-07). Details in `docs/prd.md`.

## Context
The interim presentation (slide 10) defines 14 use cases split between two members:
Member A (data & detection: UC1, UC3, UC4, UC5, UC7, UC8, UC14) and Member B (health &
follow-up: UC2, UC6, UC9, UC10, UC11, UC12, UC13). It differs from the earlier scope:
registration and farms, Gemini features (notebook photos, voice notes, assistant), our
own offline AI (detection model, anomaly detection, probable-disease ranking),
biosecurity activities, feed batches, and the day's weather.

## Decisions
1. **Multi-farm data model.** UC1 registers an owner together with a farm; every table
   with farm data gets `farm_id`, and every request is limited to the user's farm.
   One farm per owner for now. Registration can be switched off.
2. **Gemini only for UC5, UC6 and UC11**, called from the backend with the key in an
   environment variable; never from the browser. Online only; capture stays offline.
3. **UC7–UC9 are built by the team and run offline:** the model is trained on the server
   and exported as a small JSON file the phone evaluates in TypeScript.
4. **UC9 replaces the old "never present a disease diagnosis" rule with safeguards:**
   it ranks *possible causes to discuss with the veterinarian* (including non-disease
   causes), never calls them a diagnosis, never gives treatment or dosage, always shows
   "Ini bukan diagnosis. Hubungi dokter hewan.", and uses a knowledge base approved by the
   farm's veterinarian. UC11 (Gemini) still never ranks or names diseases on its own.
5. **Weather from Open-Meteo** (no key) using the farm's location; stored per farm per day.
6. **Mapping of earlier work:** health observations become UC4 symptom data and UC10;
   treatments and withdrawal periods belong to UC10; vaccinations move under UC13;
   feed purchases become UC14 batches; egg tray photos stay as an optional attachment of
   UC4; egg stock and sales are kept but are not one of the 14 use cases.

## Consequences
- A migration adds `farms` and `farm_id` to existing data (the existing data becomes the
  first farm).
- The supervisor should be told about decision 4; the AI safety rule in CLAUDE.md changes.
- The deployed system needs HTTPS (camera, microphone, PWA install) and a Gemini key.
