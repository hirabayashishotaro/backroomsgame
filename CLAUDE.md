# CLAUDE.md

Project: THE BACKROOMS: ENDLESS — procedural first-person exploration horror (three.js + TypeScript + Vite, packaged with Electron).

- The spec is `SPEC_v0.3.md` (authoritative). Follow its phases (§15) in order; log progress in `PROGRESS.md`.
- No external assets: textures are Canvas-generated (`src/proc-tex`), audio is Web Audio (`src/systems/audio.ts`). Two exceptions, at the user's request (both user supplied): the lecture-hall crowd recording `src/assets/audio/crowd.mp3` and the safe level's music `src/assets/audio/town.mp3`.
- World generation must be deterministic: use `src/core/rng.ts` (`hashInts`, `hash01`, `Rng`), never `Math.random()`.
- Keep generators pure (no three.js imports) so they can be unit-tested: `src/levels/**` and `src/world/chunkData.ts`, `chunkManager.ts`, `collision.ts`.
- Before committing: `npm run build` and `npm test` must pass.
- Do not copy layouts, text or names from commercial Backrooms games. UI text lives in `src/ui/ja.json`.
- When you add an explicit (hand-made) world, also register its structures, materials and sky with the random generator: structures as features in `src/levels/shapes/features.ts` (they then appear in fusion levels and overlays), ground/wall materials and skies in `src/levels/shapes/fusion.ts`, palettes in `THEMES` (`src/levels/procedural/generated.ts`).
