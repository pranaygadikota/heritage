# Heritage

A voice app for heritage speakers: kids of immigrants who understand their family's language but freeze when they try to speak it. You pick a real family conversation, talk out loud, and mix in English when you get stuck. Heritage turns those English words into the family language and brings them back next time.

Team: Pranay (Telugu), Eddie (Mandarin), Luke.

## What's in here

| Folder | What it is | Live at |
|---|---|---|
| `site/` | The waitlist landing pages (South Indian, Chinese, Filipino) | joinheritage.netlify.app |
| `app/` | The test app, installable on a phone's home screen. Mandarin at `/`, Telugu at `/telugu` | heritage-app.netlify.app |

Inside `app/`:

- `public/index.html` is the whole app: screens, voice input, the word list. It saves each tester's words in their own browser.
- `netlify/functions/chat.mjs` is the conversation engine. It holds the family-member prompts and the 9 conversations for each language (`LANGS`), and calls Claude through Netlify's AI Gateway, so there is no API key anywhere in this repo.
- Usage (sign-ups, conversations finished, share of Mandarin spoken) goes to the team Google Sheet, Visits tab, rows with `app` in the page column.

## How we work on it together

1. **Never work on `main` directly.** Make a branch for each change: `git checkout -b eddie/new-topics`.
2. Push the branch and open a pull request on GitHub. Netlify builds a preview link for it, so the others can try the change before it goes live.
3. When it looks right, merge the pull request into `main`. That puts it live.
4. **Every merge into `main` costs 15 Netlify credits, and the free plan has 300 a month.** Merge a few times a week, not after every small edit. Previews are free.

## Working with Claude Code

```
git clone https://github.com/pranaygadikota/heritage.git
cd heritage
claude
```

Claude reads `CLAUDE.md` first, which explains the project and the rules below.

## Rules

- **The tester code never goes in this repo.** The repo is public. The code lives in Netlify: Project configuration > Environment variables > `ACCESS_CODE` on the heritage-app project.
- Don't add API keys, passwords or testers' names to any file.
- Keep the conversation prompts in `chat.mjs`, so a second language is mostly a new set of prompts, not a rebuild.
