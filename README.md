# Ludo Marvel — 3D Superhero Ludo PWA

A local-multiplayer 3D Ludo board game for 2–4 players on one device, built with React, TypeScript, Vite, Three.js / React Three Fiber, Tailwind CSS, Zustand, Framer Motion, Web Audio, and a Workbox-powered PWA shell.

## Features

- **Game setup flow**: Main Menu Play opens a responsive setup screen with PvP (2, 3, or 4 humans) and PvC configurations (3 Players + 1 Computer, 2 Players + 2 Computers). Humans get editable names defaulting to Player 1/2/3 (max 8 characters; empty names fall back to defaults); computers are fixed as COM 1 / COM 2 with no inputs. The Play button validates setup, locks the setup screen, generates a fair unique random hero assignment in game logic (`src/game/setup/participants.ts`), then plays a sequential reveal animation before entering the existing game screen.
- **Computer opponents & AI**: `src/ai/computerPolicy.ts` + `useComputerTurn` reuse the same engine actions/store as humans. COM players automatically choose skills with target selection, roll, and pick the best legal move (finish > capture > deploy/progress/safe). **COM Gauge strategy** (`settingsStore.comStrategy`): `save` (default) holds 1–2 Gauge until the Ultimate is affordable (threshold `holdGaugeUntil`, default = the Ultimate cost of 3 bars), while `aggressive` spends Gauge on the Active skill immediately; both are selectable in Settings → Computer strategy. Human inputs (dice, tokens, skills, target panel, token chooser) are disabled and store-blocked during COM turns. Play Again preserves the assigned heroes, names, and human/COM roles.
- **Traditional Ludo rules**: four tokens per player, roll a 6 to leave base, exact roll to finish, safe tiles, captures, stacking, extra turns on 6, after a successful stomp, and whenever a token reaches home, automatic turn passing when no move exists, and rankings on victory. When multiple movable tokens share one tile, clicking the stack opens a token chooser so the player picks which token moves.
- **Auto Play (single controllable token)**: when a human player has exactly one legal plain move in the move phase, that token is moved automatically (no manual token selection, no Gauge cost, no skill activation). Multiple choices, Luck Hex pending rolls, and Solar Blast hidden rolls still require a manual decision/move.
- **Camera modes**: a HUD button toggles between the existing 3D perspective camera and a top-down **Top View**. Switching is animated (position, look target, fov, polar limits), keeps tokens/animations/state untouched, and works in landscape and portrait. The Top View distance and centre account for HUD insets so the board and dice tray fit between the top bar and bottom action bar.
- **Responsive HUD**: desktop (≥ 1024px) keeps the three-panel HUD; landscape phones get a compact top bar plus a single bottom action bar; portrait phones keep the bottom dock with the utility buttons (audio, camera toggle/reset, menu) above the action bar. Player names are not truncated in landscape.
- **Passive activation indicator**: the passive chip shows ACTIVE / INACTIVE state; Doom's THERE IS ONLY DOOM! is evaluated before each roll (exactly one token outside base, not under Mind Hex) and the D6 + D2 indicator follows it.
- **Eight superhero factions**: Doctor Doom (green), Scarlet Witch (red), Thor (blue), The Sentry (gold), Doctor Strange (violet), Black Panther (magenta), Ghost Rider (orange), and Storm (white/silver), each with a distinct 3D hero piece, board territory, sigil, materials, SFX, and visual effect preset. Each match picks 2–4 of the eight as a unique random hero per participant.
- **2, 3, and 4 players**: selected factions are assigned to board corners automatically. Two-player matches use opposite corners; three and four players fill corners clockwise.
- **Cinematic 3D presentation**: procedurally built board, home lanes, safe stars, center finish area, sky dome, arena platform, lighting, shadows, tokens, and a 3D die whose settled face matches the engine-generated result; D4 rolls (Mind Hex, Thor's ultimate) use a tetrahedron die with a numeric overlay, Doom's D6 + D2 shows both dice, and hidden rolls show only a spinning golden `?` (the die body itself never renders) without revealing the result.
- **Gauge system**: every player has 3 Gauge bars in the engine state (`PlayerState.gauge`). A token stomped back to base awards its owner 1 Gauge (capped at 3); Active skills cost 1 bar and Ultimates cost 3. The HUD shows three faction-colored bars per player with fill/consumption transitions, Gauge gain/spend notifications in the timeline, disabled skill buttons at insufficient Gauge, and an Ultimate highlight at full 3 bars.
- **Twelve faction skills**: every hero has one Passive (free, automatic), one Active (1 Gauge, target mode + confirm/cancel), and one Ultimate (3 Gauge, target mode + cinematic cutscene). All effects live in the pure engine via `pendingSkill`/`confirmSkill` and centralized status effects; cancelling target mode never spends Gauge.
- **Status effect system**: `skipNextTurn`, `d4NextRoll`, `hiddenDiceResult`, `luckHex`, `twistingHex`, `stunned`, `mjolnirFlight`, and `sharedTileProtection` are stored as unique `ActiveStatusEffect` entries with target player/token/pair, source, duration semantics, and consumption/expiry in the reducer. HUD token rows, player strips, skill panel, and 3D halo rings surface active effects.
- **Ultimate cutscene system**: every hero has its own dedicated cinematic scene (`src/three/cinematics/scenes/*`) sharing one deterministic timeline harness. The hero transforms in its own way on a faction camera, then the camera pulls down to frame the affected pawns for a hero-specific impact sequence, and the board state is restored at the end. Per-hero scenes: Doom kneels the chosen player with a green pressure wave; Scarlet spins the target through crimson hex rings; Thor drops Mjolnir and cages rivals in lightning; Sentry turns the target black, sinks it into a pool of darkness, and raises it back; Strange swaps two pawns through mirrored portals; Black Panther rakes its pawns forward in a kinetic dash; Ghost Rider drags rivals back through hellfire; Storm seals pawns in a lightning eye. Target pawns are cloned (materials isolated) and hidden on the board while the cinematic plays, so the effect never interferes with token position, dice, or turn state; the title overlay narrates cast → impact → restore. The impact-phase camera frames the target centroid/spread, blocks gameplay interactions while locked, applies the effect through engine events, then restores the board camera and resumes the match.
- **Faction capture / finish / victory effects**: timed through a presentation timeline that keeps visual motion separate from authoritative game state; Sentry/Thor stomp-defense passives use a D6 duel step with shield FX and push-back/shared-tile handling.
- **Audio**: procedural background music and faction-specific synthesized sound effects via Web Audio, with independent music/SFX mute and volume controls. Audio unlocks on the first user gesture.
- **PWA**: custom PNG icons, manifest, service worker precache, offline launch/play, install prompt, standalone mode, theme and loading splash.
- **Quality scaling**: Auto/High/Low profiles adjust DPR, shadows, particle density, and ambient particles; reduced-motion preference further lowers motion/particles; timeline and audio pause when the tab is hidden.
- **3D token picking**: token hit volumes are invisible raycast-only cylinders; pointer events use a custom R3F filter (`sortPickIntersections`) that ranks candidates by how centred the cursor ray is on each token's axis, so orbiting the camera and clicking a token near the foreground selects the token under the cursor instead of a nearer token's grazing hit volume. Rival tokens still answer with the ownership toast, and the destination beacon stays clickable.
- **Performance**: static board and hero-token geometry is merged by material (≈700 → ≈258 draw calls per frame), transient effect lights share one persistent light (no shader recompiles), textures/materials/effect assets are cached for the session, adaptive resolution lowers the render DPR when FPS drops and recovers, and backdrop blur is dropped on coarse-pointer/low-tier devices. Re-entering the menu/cutscene or running captures, skills and ultimates no longer re-uploads GPU resources or blocks the main thread.

## Commands

```bash
npm install
npm run dev          # local development
npm run build        # typecheck + production build
npm run preview      # preview the production PWA
npm run typecheck
npm run lint
npm run test         # engine + timeline unit tests
npm run icons        # regenerate PWA icons into public/icons
npm run cutscenes    # render Ultimate cutscene MP4s into public/cutscenes
```

`npm run cutscenes` needs ffmpeg, Google Chrome, and a running dev server; pass
hero IDs (`npm run cutscenes -- storm,thor`) to re-render a subset. It captures
the live Three.js cutscene frame-by-frame with a virtual clock, offline-renders
the ultimate SFX plus music bed, and encodes 1280×720 H.264/AAC MP4s.

## Architecture

```text
src/
├── game/
│   ├── board/geometry.ts         # 15×15 board, 52-cell ring, starts, lanes, safe set
│   ├── engine/                   # pure rules: createMatch, moves, reduce, RNG, selectors
│   ├── skills/                   # 12 skill definitions + effect handler registry
│   ├── status/                   # centralized status effect definitions
│   ├── setup/                    # PvP/PvC configs, name rules, random hero assignment
│   ├── presentation/             # engine events → timed visual steps
├── ai/                           # computer roll/skill/target/move policy
├── stores/                       # Zustand: game/presentation, UI flow, persisted settings
├── three/
│   ├── board/                    # board geometry, bases, lanes, center, sigils
│   ├── tokens/                   # procedural hero figures, rings, destination beacons
│   ├── dice/                     # 3D die and tray
│   ├── effects/                  # faction bursts, shield/status FX, Doombot/Mjolnir projectiles
│   ├── cinematics/               # per-hero Ultimate scenes, cutscene timing/targets/FX helpers, camera specs
│   ├── environment/              # lights, sky, arena, ambient particles
│   ├── camera/                   # responsive orbit camera + cinematic handoff/restore
│   └── GameCanvas.tsx
├── audio/                        # AudioManager, synthesized SFX, procedural music
├── components/                   # menus, setup/assignment screens, HUD, settings, pause, results, shared UI
├── hooks/                        # PWA install, media queries, lifecycle, computer turn controller
└── config/                       # faction palettes, quality profiles, timings
```

### Engine / renderer boundary

The rules engine is pure TypeScript and imports neither React nor Three.js. Actions (`ROLL`, `MOVE_TOKEN`, `BEGIN_SKILL`, `CONFIRM_SKILL`, `CANCEL_SKILL`) return serializable state and ordered events. Target selection is an engine phase (`skillTarget`): `BEGIN_SKILL` validates Gauge and target availability without spending it, the UI collects targets, and `CONFIRM_SKILL` validates targets, spends Gauge, applies the handler, and emits cutscene/effect/Gauge events. The store locks interaction while a presentation timeline plays those events, animates tokens/dice/effects, and swaps to the final engine state atomically. Dice randomness is generated by the engine first; the 3D die and HUD are oriented afterwards to match.

### Gauge and skills

- Gauge starts at 0 for each player, caps at 3, and is stored in `PlayerState.gauge`.
- Successful stomps award the **victim's owner** 1 Gauge per stomped token (prevented stomps award none). Shadow of the Void gives the affected enemy the normal +1 stomp Gauge and gives The Sentry no Gauge from the Ultimate.
- Active = 1 Gauge, Ultimate = 3 Gauge, Passive = 0. Cancelling target mode or failing target validation never spends Gauge.
- `src/game/skills/config.ts` defines all 12 skills (id, name, description, type, cost, phases, target type, min/max targets, effect duration, status effects, effectId, animationId, audioHandler). `src/game/skills/effects.ts` registers engine handlers for the eight Active/Ultimate effects.
- `src/game/engine/skillTargets.ts` validates target candidates: Doombots requires enemy tokens with room to step back 1 (not base/finished); Luck Hex/Twisting Hex/Sentry Void require enemy tokens outside base (Twisting Hex also needs room to move backward); Flight of Mjolnir targets own tokens outside base; Doom Ultimate/Solar Blast target enemy players; Thor Ultimate rolls D4 in `BEGIN_SKILL` (cached per turn so cancelling/reopening cannot reroll) and allows up to `min(D4, eligible enemy tokens)` targets.
- `src/game/engine/statuses.ts` stores all status effects in `GameState.statusEffects` with unique IDs. Consumptions: D4 Next Roll and Hidden Dice Result are consumed at the next roll; Luck Hex is rolled manually when the hexed token is chosen, and Flight of Mjolnir's D3 is rolled manually when Thor activates the skill; both are consumed when that token moves; Twisting Hex reverses that token's next movement; Stun persists until the owner attempts to move the stunned token (consuming the roll, removing STUN and leaving the token in place) or until the token is captured — it never expires at turn end; Skip Next Turn is consumed when that player's turn is skipped; Temporary Shared Tile Protection expires when either protected token moves.
- Manual dice interactions run through the `pendingDice` phase (`ROLL_PENDING_DICE` action) so the owning player — human or computer — must perform the roll:
  - **Doom There Is Only Doom! bonus D2**: the main roll only generates the D6; when the passive is active the state pauses in `pendingDice` (`kind: 'doomBonus'`) until the player manually rolls the bonus D2. Only then is the total (`diceBase + D2`) applied and the move phase opened.
  - **Luck Hex**: selecting a hexed token suspends movement in `pendingDice`; the owner rolls an additional D6 through the normal dice interaction and the smaller of the two values becomes the movement. The original roll is labelled separately from the additional roll; the hex is consumed only when that token actually moves.
  - **Flight of Mjolnir**: confirming the skill pauses in `pendingDice` (`kind: 'mjolnirFlight'`) until the boosted token's owner rolls the D3; the result is stored on the status and added to that token's next move.
  - **Sentry Strength of Suns / Thor Might of Asgardian**: the stomp pauses in `pendingDice`; the defender rolls their D6 first, then the attacker rolls theirs. Rolls are compared only once both are complete.
- Passive rules and interactions:
  - **Doom · THERE IS ONLY DOOM!** rolls D6 + a manual bonus D2 when exactly one Doom token is on the board (outside base and not finished), evaluated at the start of the roll phase via `isDoomPassiveActive`. Use `countTokensOnBoard` / `getPassiveActivation` / `getNextRollDiePreview` as the single source of truth. A Mind Hex D4 curse overrides the passive for that roll. The D2 is never auto-rolled: the player rolls the D6, then triggers `ROLL_PENDING_DICE` for the bonus D2 and the combined total becomes the movement value. Release and extra-turn rules use the D6 itself: only a natural 6 on the D6 releases from base or grants the extra turn, so the D2 never makes deploying harder.
  - **Scarlet Witch · MIND HEX**: passing over or successfully stomping a Scarlet token curses the moving enemy player with a real D4 next roll once per move, even if both happen in the same move. The engine rolls on a 4-sided range, the HUD and 3D die show a D4, and the curse is consumed by that roll.
  - **Scarlet Witch · LUCK HEX**: manual additional D6, smaller result used, hexed token only, consumed after movement.
  - **Sentry · STRENGTH OF SUNS** and **Thor · MIGHT OF ASGARDIAN**: when an enemy attempts to stomp a Sentry/Thor token, both players roll their own D6 manually. A strictly higher defender roll prevents that stomp: Sentry pushes the attacker back 1 square and stops further captures; Thor leaves both tokens sharing the tile with a temporary shared-tile protection status. Ties or lower defender rolls proceed as normal stomps and award Gauge. No Gauge is awarded for prevented stomps. After a successful passive defense the turn advances normally — no rolled-6 or stomp extra turn is granted, so the opponent keeps their upcoming turn.
  - **Sentry · SOLAR BLAST**: the affected player's next roll is fully concealed — the HUD shows `?` and the 3D die body never renders during the animation (only a spinning `?` marker). The generated value is still applied normally and the status is consumed by that roll.
  - **Thor · FLIGHT OF MJOLNIR**: after Thor selects one of its tokens outside base, the owner of the boosted token must roll the D3 manually via `ROLL_PENDING_DICE` (`pendingDice.kind = 'mjolnirFlight'`); the result is stored on the token and added to its next move, consumed only when that token moves. The D3 is never auto-generated and is rolled once per activation.
  - **Thor Ultimate THOU SHALT NOT PASS!** rolls D4 in `BEGIN_SKILL` (cached per turn) and only allows enemy tokens **outside base** (in-base and finished tokens are excluded from both the UI and engine validation); duplicate targets are rejected.
  - **Stun (Thor Ultimate THOU SHALT NOT PASS!)**: the status is applied silently (one cutscene impact) and persists until the owner attempts to move a stunned token. That attempt consumes the roll, removes STUN and leaves the token exactly where it was; the turn ends (a natural 6 does not grant an extra roll) and the player may move the token normally on their next eligible turn. STUN never expires at turn end.
  - **Stomp extra turn**: a successful stomp keeps the turn and grants another roll (separate from the rolled-6 extra turn, and never doubled when a stomp happens on a 6).
  - **Doctor Strange · MYSTIC WARD / MYSTIC SHIELD / MIRROR DIMENSION**: enemy active/ultimate skills can never target Strange tokens; Mystic Shield (1 Gauge) gives one own token a `stompShield` until it moves; Mirror Dimension (3 Gauge) swaps one own token with one enemy token outside base.
  - **Black Panther · VIBRANIUM SUIT / KINETIC CLAW / WAKANDA FOREVER**: immune to forced backward movement (Doombots, Twisting Hex, Kinetic Claw, Spirit Storm); Kinetic Claw (1 Gauge) pushes one rival back 2; Wakanda Forever (3 Gauge) advances up to 2 own tokens by 3.
  - **Ghost Rider · PENANCE STARE / GHOSTLY CHAINS / SPIRIT STORM**: stomping a Ghost Rider token drags the attacker back 1 after the capture; Ghostly Chains (1 Gauge) shortens one rival's next move by 2 (min 1); Spirit Storm (3 Gauge) pushes up to 4 rival tokens back 2.
  - **Storm · TAILWIND / GALE FORCE / EYE OF THE STORM**: Storm tokens deploy from base on a 5 or 6; Gale Force (1 Gauge) makes one rival's next move unable to capture; Eye of the Storm (3 Gauge) gives up to 4 own tokens a `stompShield` until they move.

  - **Finish extra roll**: bringing a token all the way home keeps the turn and grants one extra roll (never doubled when the same move is also a rolled 6). A successful Sentry/Thor passive defense still suppresses every extra turn.
  - **Hidden Dice Result** concealment only affects display: the actual value and movement are unchanged, and the next roll returns to normal visibility.
- Active/ultimate effects use status events + timeline steps for notifications and 3D FX. Ultimate cutscenes activate on `SKILL_ACTIVATED (ultimate)`, keep `cutscene` state through effect/Gauge steps (impact spans all of them), restore on `SKILL_ULTIMATE_ENDED`, and clear on timeline finish; `CameraRig` disables orbit controls, uses the per-faction cinematic camera during cast and a target-framing camera during impact. Cutscene target clones are built in `cutsceneTargets.ts` (anchors + start/end + path), pawn material cloning lives in `cutscenePawn.ts`, and the shared timing/pure helpers (`cutsceneTiming.ts`, `cutsceneMath.ts`) are unit tested.

### Setup flow, metadata, and AI

- Main Menu → `setup` screen → `assignment` screen → `game`. `src/game/setup/participants.ts` is pure: it defines the five supported configurations, name sanitization/defaults (`sanitizeNameInput`, `normalizeHumanName`, `getComputerName`), and `assignSuperheroes` using unbiased `cryptoRng` + Fisher-Yates so every participant gets a unique hero from Doom, Scarlet Witch, Thor, and The Sentry.
- Assignment is generated once by the Play handler in setup and stored in `uiStore.assignment`; the animation only cycles portraits and reveals the precomputed result in participant order (human names first, then COM 1/COM 2), then calls `gameStore.initMatch(factions, participants)` and clears assignment on transition to `game`.
- `createMatch(factions, matchId?, participants?)` stores `name` and `participantType` (`human` | `computer`) on each `PlayerState`; HUD player strips, turn banner, token panel, assignment reveal, and game-over standings use these names and show COM badges. `gameStore.initMatch` snapshots `activeRoster` so Play Again replays the same names/roles/factions.
- `useComputerTurn` runs in `GameShell`. On a computer turn it schedules timed actions: `decideComputerRollAction` (options: `strategy` = `'save' | 'aggressive'`, `holdGaugeUntil` = number, default 3) always takes its Ultimate when affordable; under the default `'save'` policy it rolls while Gauge is below the hold threshold and only spends on Active once the threshold is reached; under `'aggressive'` it spends Active at ≥1 Gauge (at most one skill per turn), otherwise rolls; `chooseComputerSkillTargets` picks valid targets (highest-progress tokens or next opponent player); `chooseComputerMove` scores legal moves (finish > captures > deploy/progress/safe tiles). All store actions accept an `automated` flag; human calls during COM turns are ignored and UI controls/target panels are disabled. Computer passives run in the engine exactly like human passives.

### Seat mapping

Selected factions map to active seats in selection order:

- 2 players → seats `[0, 2]` (opposite corners).
- 3 players → seats `[0, 1, 2]`.
- 4 players → seats `[0, 1, 2, 3]`.

Board territories, lane tiles, sigils, and finish triangles derive their colors from the faction assigned to that seat.

### PWA / offline

`vite-plugin-pwa` generates a Workbox service worker that precaches the built JS/CSS/HTML, manifest, favicon, and generated icons. No game state is cached or persisted; only audio and quality settings are stored in `localStorage`. After one successful load, the app launches and plays offline on localhost/HTTPS.

### Testing

Unit tests cover match setup, participant name/type metadata, PvP/PvC configurations and assignment uniqueness/validation, computer roll/skill/target/move policy, base deployment, validation, safe/unsafe captures, multi-captures, exact finishing, turn order, extra turns (6, stomp, and finish), Gauge awards/caps/costs, manual pending-dice flows (Luck Hex extra roll, Flight of Mjolnir D3 roll, Sentry/Thor defense duels), all 12 skills (Doom D6 + D2 + Doombots + skip-turn Ultimate; Scarlet Mind Hex pass/stomp/dedupe + Luck Hex + Twisting Hex; Sentry Strength of Suns + Solar Blast hidden roll + Shadow of the Void; Thor Might of Asgardian + Flight of Mjolnir + D4 Ultimate disable/duration/cancel-cache/base-filter), status combinations and isolation, the four extra hero kits (Doctor Strange, Black Panther, Ghost Rider, Storm), 3D token aim-picking, and timeline expansion for dice/cutscenes/passive defense/Gauge/status steps (115 tests total).

## Asset note

All 3D models, materials, textures, sigils, icons, music, and sound effects are generated procedurally in-repo; no external model/audio/font/CDN assets are required. If GLB hero models or recorded audio are supplied later, they can replace the token-model and audio modules without changing rules or state flow.
