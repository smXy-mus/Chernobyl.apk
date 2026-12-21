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
