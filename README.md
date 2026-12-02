# Elite Dangerous Shield Optimizer

Tell it your ship, shield generator and how many shield boosters you have, pick what you're optimizing for, and it tells you which G5 blueprint and experimental effect to put on the generator and on each booster. It also shows the resulting shield: absolute, kinetic, thermal and explosive MJ, rebuild and regen times, and power draw.

It doesn't guess. It tries every blueprint and experimental combination on every module and finds the actual best build for your target, usually in well under a second. The math comes from [EDSY](https://github.com/taleden/EDSY), and I checked the results against EDSY itself.

## Using it

It's one HTML file with everything built in. No install, no server, no account.

1. Open [`shield-optimizer.html`](shield-optimizer.html) here on GitHub and click the **Download raw file** button (the down-arrow icon above the file contents).
2. Open the downloaded file in any modern browser (Chrome, Edge, Firefox, Safari).

That's it. Everything runs locally in your browser. With no internet connection it still works; you just get system fonts instead of the nicer ones, and the "Open this build in EDSY" link obviously needs a connection.

If you'd rather clone the repo, `shield-optimizer.html` at the top level is the finished page.

## Inputs

- **Ship.** Needed for base shield strength and hull mass. Picking a ship also sets the generator size, the booster count and the distributor size to that ship's maximums.
- **Shield generator:** type (Standard, Bi-Weave or Prismatic), size and class. Standard comes in A or D, Bi-Weave only in C, Prismatic only in A.
- **Shield boosters:** how many, and class A, E, or Auto. Auto only uses E boosters when the power limit forces it.
- **Guardian Shield Reinforcement** (optional): size, class and how many. These add flat MJ after every multiplier, which shifts the best build a bit toward resistances.
- **SYS pips.** Defaults to 2, the same as EDSY. This sets the pip damage reduction in the HP figures and the rebuild time. It never changes the combat or absolute pick.
- **Max power draw** (optional): the most the generator and boosters together may draw, in MW. This is when E-rated boosters start to make sense.

Under **Tuning** there's a kinetic/thermal balance slider for combat mode and a tolerance slider for rapid regeneration mode. The defaults are sensible.

## Targets

- **Combat strength.** Most kinetic and thermal hit points, kept close together. Explosive is ignored. The score is 0.9 × the weaker of kinetic/thermal + 0.1 × HP against 50/50 mixed fire. The balance slider changes that split.
- **Rapid regeneration.** Emphasizes resistance over absolute strength. Good for long fights or Shield Cell Batteries. It finds the fastest rebuild among builds whose combat score is within 15% (adjustable) of the best possible. In practice that means higher resistances and less raw MJ.
- **Absolute strength.** Most absolute MJ, designed for PvP and Anti-Xeno combat. Resistances are ignored.

## Assumptions

- All engineering is Grade 5 at full roll. If your rolls are lower, your real numbers will be a bit lower.
- HP figures include SYS-pip damage reduction the way EDSY shows them (33.3% at 2 pips, 60% at 4).
- Rebuild and regen times assume an A-rated Charge Enhanced G5 + Super Conduits power distributor sized for the ship. This only affects times, not strength.
- Power draw counts only the generator and boosters.

## How accurate is it?

I built several engineered builds in the optimizer and imported each one into EDSY. Shield MJ, all three resistances, absolute/kinetic/thermal/explosive HP, rebuild time and regen time all matched EDSY to the displayed precision. The builds covered all three generator types, A and E boosters, every booster blueprint, and Guardian Shield Reinforcements. The "Open this build in EDSY" button lets you check any result yourself.

## Building from source

You only need this if you're changing the code or refreshing the game data. You'll need Node.js (no npm packages).

```
src/template.html    page markup, styles and UI script
src/engine.js        the optimizer: EDSY formulas plus the search
src/edsy-data.json   trimmed module and blueprint data
tools/extract.js     parses EDSY's eddb.js (as text, without running it) into a full data dump
tools/trim.js        trims that dump down to src/edsy-data.json
tools/build.js       inlines engine and data into the template, writing shield-optimizer.html
test/                engine scenarios and a fake-DOM smoke test of the built page
```

Rebuild the page and run the tests:

```bash
npm run build
npm test
```

To pull fresh data after an EDSY update:

```bash
git clone --depth 1 https://github.com/taleden/EDSY ../EDSY
node tools/extract.js ../EDSY/eddb.js data.json
node tools/trim.js data.json
npm run build
```

## Credits and license

The formulas and data come from [EDSY](https://github.com/taleden/EDSY) by taleden, which is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Parts of this project are derived from it, so this project uses the same license: you can share and adapt it with credit, but not commercially. See [LICENSE.md](LICENSE.md).

Elite Dangerous game logic and data are the property of Frontier Developments plc. This project is not endorsed by or affiliated with Frontier Developments.
