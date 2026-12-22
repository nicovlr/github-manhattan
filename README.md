# GitHub Manhattan

**Your GitHub year as a Manhattan you can walk through. The more you code, the higher it climbs.**

**[▶ Enter your city](https://nicovlr.github.io/github-manhattan/)**: type a username, nothing to install.

<p align="center">
  <a href="https://nicovlr.github.io/github-manhattan/?u=torvalds"><img src="docs/images/hero.gif" width="760" alt="An empty island between two rivers fills with green skyscrapers, one for each day of @torvalds' public GitHub contributions, as the camera flies in."></a>
</p>

53 weeks make 53 streets. 7 days make 7 avenues. Every day of your calendar has its own block, with its date on the
street sign. Walk it, ride the elevator of a big day to the roof, then jump and open your umbrella.

Share your own: `https://nicovlr.github.io/github-manhattan/?u=YOUR_USERNAME`

| | |
|---|---|
| ![A street on December 30 with snow, traffic and Art Deco towers](docs/images/street.jpg) | ![The same street at night, windows lit](docs/images/night.jpg) |

## What your calendar becomes

| In your calendar | In the city |
|---|---|
| Contributions in a day | Height of the building, scaled to your account |
| GitHub's shade of green | Colour of the facade and the roof |
| A day off | A park, a small square or a basketball court |
| 3 empty weeks or more | The island opens, and two bridges cross your break |
| Your best day | The great Art Deco tower with a spire |
| Your busiest week | Times Square, with your real numbers on the billboards |
| The date | Street signs, roof numbers, and the season: snow, cherry blossom, red leaves |

## Controls

WASD or ZQSD to walk, Shift to run, Space to jump and then glide, E for the elevator, M map, T light, V aerial view,
P postcard, N sound. On a phone: stick on the left, look on the right.

## Ask Claude Code or Codex

Paste this:

```
https://github.com/nicovlr/github-manhattan

Install this skill, then show me my GitHub year as Manhattan.
```

Or in Claude Code: `/plugin install github-manhattan --marketplace nicovlr/github-manhattan`. For Codex, Cursor and others:
`npx skills add nicovlr/github-manhattan`.

## Run it yourself

Node 22.12 or later.

```bash
git clone https://github.com/nicovlr/github-manhattan && cd github-manhattan && npm install && npm run dev
```

`npm run build && npm start` serves the production version, with a small server that caches the calendars.

## Questions

**Does it need a GitHub token?** No. It reads the public calendar only, through
[github-contributions-api](https://github.com/grubersjoe/github-contributions-api), and the local server falls back to
github.com. The username you type is sent to that service to look it up.

**Do private contributions count?** Only if you show them on your GitHub profile.

**Where do the 3D models come from?** Nowhere: buildings, people, water, sky and sound are all generated in code, with
[three.js](https://threejs.org). No model or audio file to download.

## Code

`src/layout.ts` turns the calendar into an island, `src/buildings.ts` holds the building types, `src/shading.ts` the
facades, water and sky, `src/world.ts` the ground, parks and bridges, `src/life.ts` traffic, people, boats and weather.
`npm test` runs the tests.

## Credits

Inspired by [git.gp](https://www.git.gp) by Han Wang; none of its code or models are used. Not affiliated with GitHub.

Same author: [app-store-city](https://github.com/nicovlr/app-store-city), your app as a shop in a 3D city, and
[app-store-skills](https://github.com/nicovlr/app-store-skills), App Store skills for Claude Code and Codex.

MIT license.
