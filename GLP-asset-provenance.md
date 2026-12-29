# Recovered supplied brand assets

These PNGs preserve the exact artwork referenced by the four Lumi/TGLP logo
components. They are source inputs for Vite, independent of the ignored
`attached_assets/` upload directory and of generated build output.

## Provenance

Recovered byte-for-byte from the following committed files at baseline commit
`0de60d0810f2ea44e0f23041fad559b7cfb0d718` (branch `work`, clean working tree).
The same bytes also occur in both committed backup directories
`.hx-backups/v47-20260515-144035/client/dist/assets/` and
`.hx-backups/20260516-065915/client/dist/assets/`.

| Source filename retained here | Committed recovery source | Dimensions | SHA-256 |
| --- | --- | --- | --- |
| `thegenuineloveproject_logo_v2_1777538625498.png` | `client/dist/assets/thegenuineloveproject_logo_v2_1777538625498-B2Z66psB.png` | 1024 x 1024 | `dc2d6576778f5b192cbc4298df1ac1176646ca4eff011752a1231ce59046183c` |
| `mmhb_brand_logo_lockup_1777538625498.png` | `client/dist/assets/mmhb_brand_logo_lockup_1777538625498-Bg5tRRhq.png` | 1536 x 1024 | `2c8dfd11fc925b9fcd626742fb5218659bc94f9cad5013fc3113bc8bbd9de2be` |

The timestamped upload names were already referenced by the components in
commit `72afb59e9ba79a51d9ee4b5649cde86890f8b328` (2026-04-30).
The GLP image shows the heart-centered mandala and parent-brand lettering;
the MMHB image shows the sleeping buddy, wordmark and parent-brand byline.
Both are RGBA PNGs with alpha values spanning 0 through 255 and transparent
corners. Their actual backgrounds, colors, framing and alpha are preserved.
No artwork was generated, recropped, recolored, or substituted. The recovery
sources and existing public brand assets are untouched. This establishes
repository provenance; no original design files or upload records were available.

## Placements

- `TGLPMandala.jsx` and `TGLPMandalaImage.jsx` import the GLP mandala.
- `LumiBrandLogo.jsx` and `LumiBrandLockupImage.jsx` import the MMHB lockup.
- `client/src/pages/DesignSystemV2.jsx` exercises all four components at
  `/lumi-design-system`. Existing component props, sizing and accessibility remain.

## Build repair evidence

On 2026-11-13, the clean baseline build failed with two `ENOENT` asset errors
for the timestamped files under `attached_assets/`:

```sh
npm run build -- --outDir /workspace/.onboarding-builds/glp
```

Use the same command to verify the repair without rewriting tracked
`client/dist` output. The two emitted PNGs must match the SHA-256 values above;
the application must continue to bundle actual image imports. Include both
PNGs, this note and all four component import changes when integrating the fix.

Verified after repair on 2026-11-13:

- The command above exited 0 (`built in 44.76s`).
- Both emitted PNGs matched their source bytes and the SHA-256 values above.
  The built `DesignSystemV2` JavaScript references both emitted assets.
- Vite preview returned HTTP 200 for `/`, `/lumi-design-system`, the component
  JavaScript chunk and both PNGs; image responses had `image/png` content type
  and matched the original bytes.
- System Chromium decoded all eight affected logo instances on
  `/lumi-design-system` at 1280 x 900 and 390 x 844, with the original natural
  dimensions and zero uncaught page errors. This was a fresh local static
  preview with service workers and external requests blocked.

Backend behavior, production hosting and deployment were outside this repair.
