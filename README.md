# Sioyek Highlights for Obsidian

A desktop Obsidian plugin for Linux and macOS that creates sibling Markdown
notes for vault PDFs and mirrors Sioyek highlights into a safely delimited
section.

## Development

```sh
bun install
bun run typecheck
bun run test
bun run build
bun run smoke
```

The production artifacts are `main.js`, `manifest.json`, `sql-wasm.wasm`, and
`pdf.worker.mjs`.
Copy them to `.obsidian/plugins/sioyek-highlights/` in a vault.

The checked-in [`smoke-vault`](smoke-vault) is a dummy Obsidian vault. Its
smoke script generates representative PDFs and Sioyek data, installs the built
plugin, and verifies the end-to-end synchronization core.

See [`docs/SIOYEK-RESEARCH.md`](docs/SIOYEK-RESEARCH.md) for the upstream
database and exact-position integration findings.
