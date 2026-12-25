# Heritage: notes for Claude

Heritage helps heritage speakers (people who grew up hearing a family language and understand it, but freeze when speaking) actually talk. Three student cofounders are running a 3-week test of a Mandarin prototype (with a Telugu version at `/telugu`); the decision on whether to build further is on January 17, 2027, and rests on two numbers: how many of ~20 testers come back 3+ times in a week, and how many pay.

## Layout

- `site/`: static waitlist pages, no build step. Deployed to the Netlify project `joinheritage` (base directory `site`).
- `app/`: the test app. Deployed to the Netlify project `heritage-app` (base directory `app`, publish `public`, functions `netlify/functions`; see `app/netlify.toml`).
  - `app/public/index.html`: one file, plain HTML/CSS/JS, no framework or bundler. Screens: tester sign-in, conversation picker, talk, wrap-up. The language comes from the path (`/telugu` = Telugu, else Mandarin) via `LANGS`; each language keeps its own `localStorage` keys. Uses the browser's own speech recognition (`zh-CN`) and speech synthesis. Stores words and sessions in `localStorage`.
  - `app/netlify/functions/chat.mjs`: POST `/api/chat`. Checks the tester code against the `ACCESS_CODE` environment variable, builds the prompt server-side from the mission id, and calls Anthropic through Netlify AI Gateway (`ANTHROPIC_API_KEY` and `ANTHROPIC_BASE_URL` are injected by Netlify; never hardcode them). Prompts and missions per language live in `LANGS`. Model is `MODEL` env var, default `claude-haiku-5-5`. Returns JSON: reply, pinyin, english, recast, swaps, fix, used_review.

## Rules

- This repo is public. Never commit the tester code, API keys, tokens, or testers' personal details.
- Keep prompts and mission data in `chat.mjs`; the client sends only the mission id, recent turns, review words and the last message.
- Values from the AI or users go into the page as text (`textContent` or the `esc()` helper), never raw HTML.
- Design: brand colors are maroon `#6b1028`, marigold `#f6a313`, cream `#fff7ee`, coral `#ff5a36`; the Mandarin screens use red `#b3121f`. Fonts: Plus Jakarta Sans and Noto Sans SC. No emoji icons, no gradients, no eyebrow labels; use inline SVG icons.
- Work on a branch and open a pull request. Each merge to `main` is a production deploy that costs 15 of the team's 300 monthly Netlify credits, so batch changes.
- After changing the app, check it on a phone-sized screen (about 390px wide) in light and dark mode.
