# Void Foundry

A browser expedition. You are a reactor in a generated asteroid field. Mine, build, and let the machines run. Hold the hull, research a beacon, and break the sector guardian.

This is the vertical slice: one complete expedition, six machines, and room in the code for the rest of the roster. There is no account, no server, and no tracker.

## Install

From `void-foundry-src`:

```sh
npm install
```

## Play locally

```sh
npm run dev
```

The dev server opens the game with the same relative asset paths as the build.

## Test

```sh
npm test
```

Vitest runs the simulation and the economy. The suite checks mining, storage caps, adjacency, research gates, threats, win and lose, save round trips, and full expeditions on several seeds and all three difficulties. A crowded field of 150 machines is stepped as a speed check.

## Build and deploy

GitHub Pages serves the repository as it is. No build runs on the host. The command below writes the playable game to `../void-foundry`, which is the folder Pages will publish at `https://dexmlabs.app/void-foundry/`.

```sh
npm run build
```

Vite `base` is `./`, so scripts and styles are relative (`./assets/...`). Commit both `void-foundry-src` and `void-foundry`. Do not link the game from the site homepage.

## Controls

- Left click selects, or places the chosen machine.
- Drag pans. Scroll zooms. In and Out do the same.
- Keys 1 to 6 choose a machine. Press the same key again to cancel.
- X removes the selected machine. Early on, removal returns the full cost. Later it returns 60 percent.
- Space pauses. Esc cancels a placement, closes a panel, or pauses.
- T opens research. J opens the journal.
- WASD or the arrow keys pan.
- The game pauses if you leave the tab. It autosaves on this device.

## Mechanics

You start with a reactor, a little matter, and a little energy. The field is seeded. The same seed builds the same rocks.

Resources are matter, energy, and research. The bar shows how much you hold, how much you gain each second, how much you spend each second, and the store limit.

Machines run on their own once placed.

- **Mining Laser** cuts the nearest asteroid in range. An idle laser draws no energy. Cold rock gives less matter and a little research.
- **Refinery** beside a laser raises the yield. Two refineries share heat and pull more. Three in a cluster overheat unless a capacitor sits with them. A capacitor beside a refinery returns a little energy.
- **Solar Collector** makes energy. Clear sides raise the yield. A neighbour panel adds a little more, and a buried panel makes less.
- **Energy Capacitor** raises the energy store and lowers the draw of machines beside it. Two capacitors together hold more. A capacitor beside the reactor stops a shard storm cracking the hull. A capacitor beside a turret makes it fire faster, at a higher energy cost.
- **Research Laboratory** spends matter and energy to make research. Beside both a refinery and a solar collector it runs as a field institute: faster research, more matter spent.
- **Defensive Turret** shoots threats. Beside the reactor it watches further. Beside another turret it hits harder.

Research is instant once you can pay. Four technologies open the sector beacon. Raising it spends matter and energy, then the guardian arrives. Break the guardian and the expedition is won. If the hull reaches 0, it is lost, and the summary says what struck the core.

Three threats:

- **Drifters** move into the core and crack the hull.
- **Siphons** latch onto a machine and bleed the core until a turret kills them.
- **Shard storms** are warned first. They stall machines that are not beside a capacitor, and they damage the hull unless a capacitor is beside the reactor.

The guardian is the end of the expedition, not a fourth ambient threat. It orbits, fires bolts, and sends in more drifters.

Three reactors change the opening, not the rules. Foundry Core is balanced. Solar Heart has stronger panels and a thinner hull. Bulwark has more hull and cheaper turrets, and research is slower.

Relaxed, Standard, and Expert change how fast threats arrive and how hard they hit. They do not add a timer. You can wait. You can pause. There is no streak and no cost for leaving.

A careful foundry on Standard finishes in about ten minutes. A bulwark that builds turrets early takes a little longer and has hull to spare. A solar heart that spends on panels and a lab can finish sooner. Building no turret loses the core to a siphon in a few minutes. Expert is winnable if you still build defence before you raise the beacon.

## Architecture

```
src/config.ts     every balance number
src/defs.ts       machine, tech, and combo text
src/field.ts      seeded asteroid field
src/sim.ts        fixed timestep, placement, power, combat
src/serialize.ts  save and load
src/bot.ts        scripted expeditions used by the tests
src/render.ts     procedural canvas
src/audio.ts      procedural music and effects
src/ui.ts         screens and the hud
src/save.ts       localStorage
src/main.ts       input, loop, and screens
```

The simulation ticks at 20 Hz. Rendering uses the frame clock and does not change the outcome. `config.ts` is the only place for costs, rates, hull, and spawn timing.

`localStorage` keys, also listed on the cookies page:

- `voidfoundry:expedition` is the field, machines, research, and threats.
- `voidfoundry:settings` is music, effects, visuals, motion, and the last new expedition choices.

### Adding a machine later

The slice ships six of the twelve. The others (mining drone bay, fabricator, signal amplifier, repair station, matter converter, quantum relay) are not in the toolbar and have no placeholder buttons.

To add one:

1. Add its numbers to `config.ts`.
2. Add a `MachineKind`, a def in `defs.ts`, and a draw branch in `render.ts`.
3. Register its run behaviour in `sim.ts` (`computeAdj` and the power loop). The toolbar is the `MACHINES` list, so a new def appears on its own.
4. Give it an adjacency combo in `defs.ts` and set that combo active from `computeAdj`.

Saves carry a version field. Derived values (rates, adjacency, who has power) are rebuilt on load.
