# Deployment safety

The development checkout and the Vault-1 plugin checkout are separate Git
working trees. The Vault-1 checkout is the plugin instance Obsidian executes:

`/Users/danielgoldwater/Documents/Vault-1/.obsidian/plugins/obsidian-sioyek-highlight`

Before changing, building, or testing that installed instance:

1. Inspect `git status --short --branch` and `git rev-parse HEAD` in both
   working trees.
2. Never manually copy `main.js`, `manifest.json`, workers, or other generated
   artifacts between the two working trees. Manual copies dirty tracked build
   outputs and can prevent a later `git pull` from fast-forwarding.
3. If the installed checkout needs an update, use `git pull --ff-only` in that
   checkout, then run its build command there. If Git reports local changes,
   stop and report them; do not stash, restore, reset, or overwrite them unless
   the user explicitly authorizes that action.
4. After a build, prove the installed bundle matches its checkout's build and
   search it for the specific failing runtime dependency before asking the user
   to reload Obsidian.

Treat a real vault as stateful: do not enable, reload, or synchronize a plugin
there without explicit user authorization. Prefer an isolated disposable vault
for runtime tests.
