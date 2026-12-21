# CHERNOBYL_FP — Freesound audio candidates

Research shortlist only. **None of these recordings is imported or counted as a shipped asset yet.** Each file must be downloaded through its source page, checked against its exact license, listened to for quality/loop suitability, hashed locally, converted to the required OGG format, and added to the runtime manifest with attribution metadata before it can be accepted.

| Intended use | Recording / creator | Source page | License | Source format and technical facts | Review state |
|---|---|---|---|---|---|
| Wind through tree canopy | “Wind in trees 1” — alppdcjr12 | https://freesound.org/people/alppdcjr12/sounds/662575/ | CC0 | MP3, 46.463 s, 728.5 KB, 44.1 kHz, stereo | Candidate; check noise floor and loop seam |
| Gravel walking surface | “Footsteps On Gravel” — IENBA | https://freesound.org/people/IENBA/sounds/818562/ | CC0 | WAV, 6.118 s, 861.1 KB, 48 kHz, 24-bit, mono; page describes 10 variations | Candidate; inspect variation boundaries and transient consistency |
| Small metallic creak detail | “quiet metal creaking” — squarfington | https://freesound.org/people/squarfington/sounds/815606/ | CC0 | WAV, 11.837 s, 1.5 MB, 44.1 kHz, 24-bit, mono | Candidate; contact-mic recording, check whether it fits the target scene |
| Industrial room-tone layer | “Factory Atmosphere” — RICHERlandTV | https://freesound.org/people/RICHERlandTV/sounds/240134/ | CC0 | MP3, 21.291 s, 834.7 KB, 44.1 kHz, stereo | Candidate; inspect for loopability and whether clanging is too prominent |

## Acceptance gate

- Preserve the original Freesound page URL, creator, exact license, and attribution text in the source record.
- Do not accept a candidate based only on its title or search snippet; verify the downloaded binary against the page's current metadata.
- Record exact downloaded byte size and SHA-256. Keep the original source file separate from the converted runtime OGG.
- Convert positional effects to mono OGG; retain or downmix ambience only after listening and checking the engine's spatial playback path.
- Reject any asset whose license is NC/ND or cannot be verified. CC0 candidates still retain creator/source metadata in the project's audit trail.
- Do not mark AST-05 complete until the accepted recordings are in the APK catalog and their runtime use is covered by tests.
