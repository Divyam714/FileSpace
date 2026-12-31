# FileSpace

**100% local, offline-ready utility for preparing images and PDFs for strict government, exam, and visa upload portals.**

![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)
![100% Client-Side](https://img.shields.io/badge/Privacy-100%25%20Client--Side-6366f1.svg)
![Offline PWA](https://img.shields.io/badge/PWA-Offline%20Ready-10b981.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg)

---

## Why FileSpace?

Applying for exams, passports, visas, PAN cards, or government scholarships almost always hits the same frustrating wall:

> *"Photo must be JPG, 350×450 px, between 20 KB and 50 KB."*  
> *"Supporting PDF must be under 300 KB."*

Most "free compressor" websites upload your passport photo, signature, Aadhaar, or marksheets to an unknown remote server. **FileSpace never uploads a single byte.** Everything runs strictly inside your browser sandbox using Web Workers, `OffscreenCanvas`, `pdf-lib`, and a locally bundled `pdfjs-dist` worker — even with your Wi-Fi turned off.

---

## Features

- **Target-KB Binary-Search Engine (Images)**
  - Dedicated ES module Web Worker keeps the UI responsive while binary-searching lossy quality (`[0.20, 0.94]`) against a strict decimal KB ceiling (`targetKB × 1000` bytes).
  - Automatic downscaling ladder when quality floor alone can't meet aggressive caps (plus toggleable `Auto-resize`).
  - Interactive `react-easy-crop` cropper (`Free`, `1:1`, `3.5:4.5 Passport`, `3:1 Signature`, `4:3`, `16:9`), 90° rotation, matte background colors, and pure-TS **JFIF 200/300 DPI metadata stamping** for JPG portals.
  - Real-time Before/After split compare slider, savings badge, copy-to-clipboard, and download.

- **Local PDF Studio**
  - **Compress**: Scale ladder + JPEG binary search into fresh `pdf-lib` documents with optional **Grayscale Scan Mode** and live page preview stepper (`< 1 / N >`), cancellable via `AbortController`.
  - **Merge & Split**: Thumbnail grid across multiple PDFs and images, drag-and-drop reordering, page range selection (`1-3, 5`), lossless vector `copyPages`, 90° rotation, and one-click **Send to Compress** handoff.
  - **Images → PDF**: Reorderable multi-image converter (`A4`, `Letter`, `Fit to Image`, margins, grayscale, optional total-KB cap).
  - **PDF → Images**: Export selected pages at 150 or 300 DPI (JPG/PNG) individually or bundled via `JSZip`.

- **Community Portal Presets**
  - One-click profiles for India (UPSC/SSC, PAN NSDL/UTIITSL, GATE/JEE/NEET, RTPS/Scholarship, Passport Seva/EPFO) and Global (US DS-160 Visa, Schengen/EU Visa, ATS Resume PDF, Web Hero WebP).
  - Live **Portal Ready** compliance badge checks both `minSizeKB` and `maxSizeKB`.
  - Create custom presets saved to `localStorage` and export PR-ready JSON in one click.

- **Installable Offline PWA (Linux / macOS / Windows / Mobile)**
  - Precaches the entire app shell and both workers (`imageProcessor.worker` + `pdf.worker.min.mjs`) via `vite-plugin-pwa`.
  - In Chrome, Chromium, Brave, or Edge on Linux: click **Install App** in the FileSpace header (or browser address bar install icon) to launch FileSpace as a standalone desktop window that works completely offline.

---

## App Demo Video - On Mobile


https://github.com/user-attachments/assets/fbf370b3-5b79-4c2d-9772-b3bec60a3e09



## Quick Start

```bash
git clone https://github.com/<your-username>/filespace.git
cd filespace
npm install
npm run dev
```

Build and preview the production bundle (including service worker & offline cache):

```bash
npm run typecheck
npm run build
npm run preview
```

### Self-Host with Docker

```bash
docker build -t filespace . && docker run --rm -p 8080:80 filespace
```

Then open `http://localhost:8080`.

---

## Add Your Country's Portal Preset in 2 Minutes

Community presets live in plain JSON files under `src/presets/` (`india.json`, `global.json`). No TypeScript changes are required!

1. Open `src/presets/global.json` (or `src/presets/india.json`, or use **+ Create Custom Preset → Copy JSON for GitHub PR** inside the app).
2. Append an object matching the `PortalPreset` schema:

```json
{
  "id": "uk-visa-photo",
  "name": "UK Visa / Passport Photo",
  "authority": "GOV.UK",
  "country": "Global",
  "category": "Visa & Passport",
  "fileType": "image",
  "maxSizeKB": 6000,
  "minSizeKB": 50,
  "format": "image/jpeg",
  "widthPx": 600,
  "heightPx": 750,
  "aspectRatio": 0.8,
  "dpi": 300,
  "notes": "Plain light background, minimum 600×750 px, between 50 KB and 6 MB."
}
```

3. Run `npm run typecheck && npm run build` and open a Pull Request!

See [CONTRIBUTING.md](./CONTRIBUTING.md) for field documentation and checklist details.

---

## Privacy Guarantee

- Zero analytics, zero telemetry, zero remote API calls, zero CDN scripts.
- All file processing happens locally using browser memory, and Object URLs are revoked whenever files are replaced, removed, or cleared.

## License

MIT © 2026 FileSpace Contributors
