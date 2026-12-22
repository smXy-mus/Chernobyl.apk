# CHERNOBYL_FP — weighted progress scorecard

**Purpose:** replace the manually repeated overall estimate with a reproducible score derived from the requirement statuses in `docs/SPEC_TRACEABILITY.md`. This score is a planning indicator, not a claim that the game is playable or accepted.

## Scoring rules

1. The four original prompts are the source of truth. They are preserved verbatim in `docs/specifications/prompt-1.md` through `prompt-4.md`; the Part 2 addendum remains additive.
2. The four specification parts each contribute **25%** of the total. This prevents the larger Part 4 table from automatically dominating the score just because it contains more rows.
3. Within each part, every top-level requirement row in `SPEC_TRACEABILITY.md` has equal weight.
4. Status points:
   - `VERIFIED` = 1.00
   - `IMPLEMENTED` = 0.70
   - `IN PROGRESS` = 0.30
   - `NOT STARTED` = 0.00
   - `FAILED` = 0.00
5. A requirement may be promoted to `VERIFIED` only after its stated acceptance check passes. Code presence alone earns at most `IMPLEMENTED`.
6. Conflicts, missing physical-device acceptance, visual review, and other gaps remain visible in the requirement rows; they are not silently waived.

For each part:

`part score = sum(status points) / number of requirement rows`

Overall:

`overall = (Part 1 + Part 2 + Part 3 + Part 4) / 4 × 100%`

## Baseline calculation

This baseline is calculated from the statuses currently recorded in the traceability matrix, not from commit count or number of files changed.

| Part | Rows | VERIFIED | IMPLEMENTED | IN PROGRESS | NOT STARTED | FAILED | Part score | Weight |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Part 1 — Android shell/build | 6 | 2 | 4 | 0 | 0 | 0 | 80.0% | 25% |
| Part 2 — sourced assets/presentation | 9 | 0 | 2 | 4 | 1 | 2 | 28.9% | 25% |
| Part 3 — loader/cache/offline | 9 | 0 | 7 | 2 | 0 | 0 | 61.1% | 25% |
| Part 4 — engine/world/player/input/save/tests | 22 | 4 | 10 | 7 | 0 | 1 | 55.0% | 25% |
| **Overall** | **46** | **6** | **23** | **13** | **1** | **3** | **56.3%** | **100%** |

Calculation:
- Part 1: (2×1 + 4×0.70) / 6 = 80.0%
- Part 2: (2×0.70 + 4×0.30) / 9 = 28.9%
- Part 3: (7×0.70 + 2×0.30) / 9 = 61.1%
- Part 4: (4×1 + 10×0.70 + 7×0.30) / 22 = 55.0%
- Overall: (80.0 + 28.9 + 61.1 + 55.0) / 4 = **56.3%**

## Interpretation and limits

- The score does **not** mean 56.3% of the game content is finished. It means the matrix's current requirement statuses yield 56.3% under the stated rubric.
- Part 2 is the largest bottleneck: primary environment content remains partly procedural, the main living tree canopy is not yet replaced by admitted pack models, and the licensed recorded SFX/music set is incomplete.
- CI success proves only the checks actually run in CI. It does not prove rendered scene quality or physical Android FPS, RAM, thermals, touch behavior, persistence or compatibility.
- A commit, new placement, asset candidate, or test added does not automatically increase the score. Only a justified change to a requirement's status can do that.
- If a requirement is split or the matrix changes, update the row inventory and recalculate all four parts. Do not compare scores across different matrix versions without noting the change.

## Update procedure

After each coherent work batch:
1. Compare the changed requirement(s) against all four verbatim prompts and the Part 2 addendum.
2. Update evidence and gaps in `SPEC_TRACEABILITY.md`.
3. Recount the status totals per part and recalculate this scorecard.
4. Update the current score and audit date in `PROJECT_STATE.md`.
5. Keep any unverified acceptance item visible; do not round upward to imply progress.

**Baseline status:** calculated from the traceability matrix snapshot used for this scorecard. Recalculate after the matrix is corrected or any requirement status changes.
