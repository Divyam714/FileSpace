# Contributing to FileSpace

Thank you for helping keep FileSpace accurate, fast, and 100% private!

## Adding a Community Portal Preset

The easiest way to contribute is adding or updating a government, exam, scholarship, or visa upload preset under `src/presets/`.

1. Pick the right file:
   - `src/presets/india.json` for Indian central/state portals and exams.
   - `src/presets/global.json` for international portals, visas, and general presets.
2. You can generate valid JSON directly inside FileSpace via **Portal Presets → Create Custom Preset → Copy JSON for GitHub PR**.
3. Follow the `PortalPreset` schema:

| Field | Required | Description |
| :--- | :---: | :--- |
| `id` | Yes | Unique kebab-case identifier (e.g., `in-pan-photo`) |
| `name` | Yes | Human-readable preset title |
| `authority` | Yes | Issuing organization (e.g., `UPSC / SSC`, `US Dept. of State`) |
| `country` | Yes | `"India"` or `"Global"` |
| `category` | Yes | `"Exams"`, `"Government & ID"`, `"Visa & Passport"`, or `"General"` |
| `fileType` | Yes | `"image"` or `"pdf"` |
| `maxSizeKB` | Yes | Maximum file size ceiling in decimal KB |
| `minSizeKB` | No | Optional minimum file size floor in KB |
| `format` | Image | `"image/jpeg"`, `"image/webp"`, or `"image/png"` |
| `widthPx` / `heightPx` | No | Exact target pixel dimensions for images |
| `aspectRatio` | No | Optional aspect ratio decimal (`width / height`) |
| `dpi` | No | Optional JPG DPI metadata stamp (`200` or `300`) |
| `grayscale` | PDF | Optional default Grayscale Scan Mode toggle |
| `notes` | Yes | Short description citing the official requirement |

## Local Development & Verification

```bash
npm install
npm run typecheck
npm run build
npm run preview
```

Before opening a Pull Request, please confirm:

- [ ] No external CDN URLs, analytics, or remote API calls were introduced.
- [ ] `npx tsc --noEmit` exits with code `0`.
- [ ] `npm run build` succeeds cleanly with `dist/sw.js` and `dist/manifest.webmanifest` generated.
- [ ] Any new preset cites verified official size/dimension rules.
