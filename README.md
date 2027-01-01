# Notion Style Bullets

Give your Obsidian bullet lists a Notion-inspired look in Reading view and Live Preview. Nested lists repeat a filled circle, a hollow circle, and a square. Bullet colors follow the active theme's text color.

![Nested bullet list in dark mode with filled circles, hollow circles, and squares](./images/nested-bullets.png)

## Install in Obsidian

1. Open **Settings → Community plugins**. If prompted, select **Turn on community plugins**.
2. Select **Browse**, search for **Notion Style Bullets**, and open the plugin.
3. Select **Install**, then **Enable**.

You can also open the plugin from its [Community Directory page](https://community.obsidian.md/plugins/notion-style-bullets) using **Add to Obsidian**.

## Install manually

1. Download `main.js`, `manifest.json`, and `styles.css` from the same GitHub release. When working from source, run `npm run build` first to generate `main.js` and `styles.css`.
2. Copy the three files into `.obsidian/plugins/notion-style-bullets/` inside your vault. If your vault uses a custom configuration folder, use it in place of `.obsidian`.
3. In Obsidian, enable **Notion Style Bullets** under **Settings → Community plugins**. If you previously installed the same CSS as a snippet, switch it off under **Appearance → CSS snippets**.

## Build and release

Run `npm ci` and `npm run build` with Node.js installed. The build has no package dependencies. To publish an update, bump the version in `manifest.json`, then push a matching Git tag, for example `1.0.2`. GitHub Actions builds the plugin, attests the provenance of the files, and publishes them as three separate release assets.

## License

MIT
