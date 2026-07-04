# Sharing This With Friends

The tool is free (MIT) and useful to anyone with a Mac full of half-finished
AI-era projects — which, let's be honest, is most of us now.

## The 30-second pitch

> "It scans your machine, finds every project, ranks them, and generates
> copy-paste prompt packets so a smart model plans the work, a workhorse
> model does it, and the smart model reviews it. Nothing leaves your machine
> unless you paste it somewhere."

## What to send them

Just the repo link, plus these three commands:

```bash
git clone https://github.com/penajumpai-coder/fable-opus-10-80-10-orchestrator.git
cd fable-opus-10-80-10-orchestrator && npm install && npm run build
npm run demo
```

If the demo output makes sense to them, they're ready for
`orchestrator workspace --root ~/Projects`.

## Things to tell non-developer-ish friends

- They need Node.js: `brew install node` (and Homebrew if they don't have it).
- macOS will ask permission the first time it scans Documents/Desktop —
  that's Apple's folder protection, not the tool phoning home.
- The tool never edits their projects. The "AI does work" part only happens
  in the AI app they paste prompts into, and they should read what it did.
- They don't need Fable/Opus specifically — the prompts work in any capable
  model. "Best model you have plans and reviews; cheapest good model
  executes" is the whole trick.

## If you improve it

Fork it, keep the license, and consider PRing back detectors for stacks your
friends use (Swift, Kotlin, Elixir...). See the contribution notes in the
README. If you share modified versions, keep the read-only scan guarantee —
it's the reason people can trust a random audit tool from the internet.
