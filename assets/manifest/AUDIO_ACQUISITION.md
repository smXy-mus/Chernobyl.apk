# Audio asset acquisition candidates

This file tracks verified-license candidates for the remaining audio gaps. **These are not bundled runtime assets yet.** Do not add an entry to the enabled runtime manifest until the binary has been downloaded, converted, hashed, and validated.

| Proposed filename | Use | Source / author | License | Source format and size | Acquisition status |
|---|---|---|---|---|---|
| `dosimeter-geiger-loop.ogg` | Handheld dosimeter / Geiger clicks | [Geiger (simulation) (Dosimeter)](https://freesound.org/people/rammbostein/sounds/352959/) — rammbostein | CC0 1.0 | WAV, 61.259 s, 1.9 MB, mono, 16 kHz | Candidate verified; Freesound page requires login to download |
| `fire-crackle-loop.ogg` | Campfire close ambience | [Fire Crackle.wav](https://commons.wikimedia.org/wiki/File:Fire_Crackle.wav) — Dma62 | CC0 1.0 | WAV, 31 s, 5.15 MB | Candidate verified; original file listed at [upload.wikimedia.org](https://upload.wikimedia.org/wikipedia/commons/3/32/Fire_Crackle.wav), binary not yet imported |
| `footsteps-concrete-foley.ogg` | Concrete indoor footsteps | [walking indoors on concrete floor 1](https://freesound.org/people/FOSSarts/sounds/740419/) — FOSSarts | CC0 1.0 | WAV, 3.022 s, 2.2 MB, stereo, 96 kHz / 32-bit | Candidate verified; Freesound page requires login to download |
| `radio-interference-short.ogg` | Short radio interference burst | [Sound interference](https://freesound.org/people/Breviceps/sounds/445105/) — Breviceps | CC0 1.0 | WAV, 2.038 s, 351.2 KB, stereo, 44.1 kHz / 16-bit | Candidate verified; Freesound page requires login to download |

| `ambient-track-industrial-drone.ogg` | Low industrial drone layer | [ibrkr01_drone](https://soundspool.com/sounds/ibrkr01-drone) — Diboz | CC0 1.0 | OGG, 65 s, 1.6 MB, stereo, 44.1 kHz | Candidate verified; SoundSpool links to the original Freesound source |
| `ambient-track-dark-loop.ogg` | Short loopable dark ambient music | [Action music loop with dark ambient drones](https://freesound.org/people/burning-mir/sounds/155139/) — burning-mir | CC0 / Public Domain | WAV, 29.142 s, 4.9 MB, stereo, 44.1 kHz / 16-bit | Candidate verified; Freesound page requires login to download |
| `ambient-track-abandoned-city.ogg` | Longer atmospheric soundtrack layer | [Alien Sci Fi Ambient](https://soundspool.com/sounds/alien-sci-fi-ambient) — onderwish | CC0 1.0 | MP3, 4:17, 9.8 MB, stereo, 44.1 kHz | Candidate verified; SoundSpool links to the original Freesound source |

## Import requirements

1. Obtain the original binary from the source page without bypassing its access controls.
2. Preserve the source page, creator, license, original filename, and original checksum in the project credits/asset metadata.
3. Convert WAV to OGG Vorbis for runtime use; retain mono for positional effects where appropriate, and avoid resampling above the quality required by the source.
4. Trim only verified leading/trailing silence; do not cut natural transients or loop tails.
5. Record final file size, duration, sample rate, channels, and SHA-256.
6. Add to `assets/manifest.js` and the generated catalog only after the binary exists in the repository and validation passes.

## Current fallback

The engine already has procedural footsteps, radio static, distant creaks, and fire crackle. These candidate recordings are intended to replace or layer over the procedural fallback after import; the fallback must remain available if optional audio files fail to load.


## Additional verified public-domain environment recordings (2026-12-21)

These two Wikimedia Commons recordings were checked against their individual file pages. They are acquisition candidates only; neither is bundled or added to the runtime manifest yet.

| Proposed filename | Use | Source / author | License | Source format and size | Acquisition status |
|---|---|---|---|---|---|
| `forest-crows-wind-ambience.ogg` | Woodland ambience layer; crows, insects, trees and wind; review noise floor before use | [20090610 0 ambience.ogg](https://commons.wikimedia.org/wiki/File:20090610_0_ambience.ogg) — nille | Public domain dedication by author (PDSounds) | OGG Vorbis, 2:03, 3,467,115 bytes, 225 kbps | File page and public-domain statement verified; direct original: https://upload.wikimedia.org/wikipedia/commons/0/0a/20090610_0_ambience.ogg |
| `rain-thunder-field-ambience.ogg` | Weather ambience layer; contains rain, thunder and incidental walking/steps; NOT a clean footsteps Foley source | [Rain thunder steps.ogg](https://commons.wikimedia.org/wiki/File:Rain_thunder_steps.ogg) — ezwa | Public domain dedication by author (PDSounds) | OGG Vorbis, 1:30, 1.19 MB, 110 kbps, mono | File page and public-domain statement verified; direct original: https://upload.wikimedia.org/wikipedia/commons/0/09/Rain_thunder_steps.ogg |

### Selection notes

- The forest recording description explicitly notes noticeable recording noise. Listen and inspect its spectrum before accepting it; reject it if the noise floor is distracting after normal playback-level adjustment.
- The rain/thunder recording is a mixed environmental take. Do not relabel it as isolated footsteps or use it as the sole rain loop without checking for loop seams and thunder transients.
- Keep both disabled as candidates until downloaded from the original Wikimedia file URL, locally auditioned, converted to the project's mono OGG runtime convention where appropriate, SHA-256 hashed, and passed by asset validation.
- Source page metadata and license statements are the authority; a file extension or Commons category alone is not proof of a license.


## Runtime audio coverage audit

Snapshot from `assets/manifest/ASSET_CATALOG.md` on the PR #27 parent branch (2026-12-21):

- **9 bundled audio files**, all OGG ambience loops: abandoned-room tone, dry leaves, metal creak, Pripyat wind, distant railway hum, transformer hum, water drips, wind gust and woodland birds.
- The catalog contains no separately bundled recordings for dosimeter clicks, fire crackle, concrete footsteps, radio interference or music beds.
- Existing procedural engine fallbacks are separate from bundled recordings: procedural footsteps, radio static, distant creaks and fire crackle are described in the audio acquisition notes. Do not count those as imported source recordings.
- The two new public-domain recordings documented above increase the candidate list only. They do not change the 9-file runtime inventory.

| Audio category | Bundled recorded asset | Procedural fallback noted | Candidate source documented | Next acceptance gate |
|---|---|---|---|---|
| General / room / outdoor ambience | Yes | N/A | Yes | Mix and zone coverage review |
| Woodland birds / wind | Yes | N/A | Yes | Compare candidate noise floor against current loop |
| Dosimeter / Geiger | No | Not confirmed in this audit | Yes | Obtain source binary, audition, convert, hash |
| Fire crackle | No | Yes | Yes | Compare procedural and recorded version; distance-gate playback |
| Concrete footsteps | No | Yes | Yes | Need clean isolated surface Foley; reject mixed ambience as replacement |
| Radio interference | No | Yes | Yes | Obtain source binary, audition transient length, convert, hash |
| Music / ambient beds | No | N/A | Yes | Confirm loopability and keep total mix unobtrusive |
| Rain / thunder | No | Not confirmed in this audit | Yes | Verify loop seam and transient placement before use |

This audit is deliberately conservative: “bundled” means present in the generated runtime catalog, not merely named in a candidate table or implemented as a procedural fallback.


## Additional public-domain field recordings — movement and weather (2026-12-21)

The following Commons file pages expose author-granted public-domain status and technical metadata. They remain candidates pending local audition and loop/foley suitability checks.

| Proposed filename | Use | Source / author | License | Source format and size | Acquisition status |
|---|---|---|---|---|---|
| `footsteps-wet-forest-path.ogg` | Outdoor wet-stone / dirt-path walking Foley; possible secondary surface layer | [Forest track.ogg](https://commons.wikimedia.org/wiki/File:Forest_track.ogg) — tball74 | Public domain dedication by author | OGG Vorbis, 22.18 s, 848,744 bytes, 306 kbps, original source mono/stereo to verify from binary | Commons page confirms public-domain dedication and metadata; original: https://upload.wikimedia.org/wikipedia/commons/1/10/Forest_track.ogg |
| `rain-thunder-ambience-mixed.ogg` | Rain and thunder ambience reference only; includes incidental human/traffic sounds, so likely unsuitable as a clean game loop | [Rain thunder and other noises.ogg](https://commons.wikimedia.org/wiki/File:Rain_thunder_and_other_noises.ogg) — ezwa | Public domain dedication by author | OGG Vorbis, 3:00, 2.37 MB, 111 kbps; original recording mono 44 kHz | Commons page confirms public-domain dedication; original: https://upload.wikimedia.org/wikipedia/commons/f/f3/Rain_thunder_and_other_noises.ogg |

### Rejection / acceptance notes

- `Forest track.ogg` is a stronger surface-foley candidate than a mixed ambience take, but it describes walking on a wet stony forest track, not indoor concrete. Keep the semantic label accurate and audition transient consistency before use.
- `Rain thunder and other noises.ogg` explicitly includes sneezing and a passing ambulance in the source description. Treat it as a reference only; reject it for a seamless environmental loop unless audition proves those events can be safely excluded without damaging the recording.
- Direct-file URLs above are copied from the Commons file records; do not add either candidate to the runtime manifest until the downloaded binary's checksum and metadata are independently verified.


## Additional public-domain fire recording (2026-12-21)

| Proposed filename | Use | Source / author | License | Source format and size | Acquisition status |
|---|---|---|---|---|---|
| `fire-dry-grass-open-fireplace.ogg` | Short close fire texture; layer candidate only, not a long seamless loop | [Dry grass burning in open fireplace.ogg](https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg) — ezwa | Public domain dedication by author | OGG Vorbis, 25.50 s, 511,116 bytes, 160 kbps; original recording mono 44 kHz | Commons source page, author dedication, duration and byte size verified; original: https://upload.wikimedia.org/wikipedia/commons/d/d8/Dry_grass_burning_in_open_fireplace.ogg |

### Fire recording notes

- The recording is a short 25.5-second take. Do not loop it repeatedly without checking for a perceptible seam.
- Use as a quiet layer over the existing procedural fire fallback only if it improves the mix; do not replace the fallback solely because a recording exists.
- This is a separate candidate from `Fire Crackle.wav` by Dma62 already listed above. Keep both candidates separate until auditioned.
- The source's public-domain dedication is recorded on the individual Commons page. Preserve the author and page URL in the final credits metadata even though attribution is not legally required by the dedication.
