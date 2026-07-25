# Dummy Obsidian vault

This vault is a repeatable smoke-test fixture for the plugin. Run `bun run smoke` to
create real PDFs and a representative Sioyek database, install the production plugin
bundle, synchronize twice, and verify discovery, adoption, import, links, exclusions,
user-content preservation, and idempotence.

Generated PDFs, notes, the database, and plugin build files are ignored. The handwritten
fixture note is restored before every run.
