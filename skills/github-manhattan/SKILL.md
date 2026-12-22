---
name: github-manhattan
description: Show a GitHub contribution year as a 3D Manhattan to walk through, where busier days make taller buildings. Use when the user asks to see their GitHub contributions, commits or year in 3D, as a city, a skyline or Manhattan, wants a fun picture or link of their GitHub activity to share, or wants to run or host GitHub Manhattan themselves, in any language ("ma ville GitHub", "mon année de commits en 3D").
license: MIT
compatibility: The online version needs a browser with WebGL 2. Running it locally needs git and Node 22.12 or later.
---

# GitHub Manhattan

Answer in the user's language.

## Show a city

1. Find the username. Use the one the user gave. Otherwise suggest the one from `gh api user --jq .login`, if `gh` is
   signed in, and confirm it with the user.
2. Give the link: `https://nicovlr.github.io/github-manhattan/?u=USERNAME`. Open it if you have a browser tool or the
   user asks.
3. Say in one or two lines what to try: E rides the elevator to a roof, Space then opens an umbrella to glide down,
   V is the aerial view, P saves a postcard to share.

The page reads public contributions only, through github-contributions-api.jogruber.de. Private contributions count
only if the user shows them on their GitHub profile.

## Run it locally

```bash
git clone --depth 1 https://github.com/nicovlr/github-manhattan
cd github-manhattan && npm install && npm run dev
```

Then open `http://localhost:5173/?u=USERNAME`. `npm run build && npm start` serves the production build on port 4173.
Clone into a folder the user agrees to. Do not publish or deploy it unless they ask.

## If it fails

- "That GitHub account does not exist": check the spelling, organizations have no calendar.
- No public contributions: the city cannot be built. Offer the demo city from the home page.
- "GitHub is not answering": the public source is down. Run it locally, where the server also tries github.com.
