# Notion Style Bullets

Give your Obsidian bullet lists a Notion-inspired look in Reading view and Live Preview. Nested lists repeat a filled circle, a hollow circle, and a square. Bullet colors follow the active theme's text color.

## Install manually

1. Download `main.js`, `manifest.json`, and `styles.css` from the same GitHub release. When working from source, run `npm run build` first to generate `styles.css`.
2. Copy the three files into `.obsidian/plugins/notion-style-bullets/` inside your vault. If your vault uses a custom configuration folder, use it in place of `.obsidian`.
3. In Obsidian, enable **Notion Style Bullets** under **Settings → Community plugins**. If you previously installed the same CSS as a snippet, switch it off under **Appearance → CSS snippets**.

## Build and release

Run `npm run build` with Node.js installed. The build has no package dependencies. The release tag must match the version in `manifest.json`, for example `1.0.0`. Attach `main.js`, `manifest.json`, and the generated `styles.css` as separate release assets. Submit the public GitHub repository through the Obsidian Community directory for the first release. [Obsidian's submission guide](https://docs.obsidian.md/Plugins/Releasing/Submit%20your%20plugin)

## License

MIT
