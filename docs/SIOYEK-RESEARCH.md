# Sioyek integration research

Research date: 2026-07-25. Architecture was checked against upstream Sioyek commit
`eccdb74fa7ea5c20f338461bdbaf3547c277882f` (development branch).

## Data locations

Sioyek derives its data directory from Qt:

- Linux: `$XDG_DATA_HOME/sioyek`, falling back to
  `~/.local/share/sioyek`.
- macOS: `~/Library/Application Support/sioyek`.

Current development Sioyek and stable Sioyek 2 use `shared.db` for globally shareable data (including highlights)
and `local.db` for path/hash associations. Older installations used `test.db`;
current startup migration splits that database into the two current databases.
The plugin exposes a database override because custom builds and Sioyek's
`shared_database_path` setting can select another path.

Evidence:

- [`configure_paths`](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/main.cpp#L223-L339)
- [`--shared-database-path`](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/utils.cpp#L1975-L1977)
- [database compatibility/migration startup](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/main.cpp#L823-L829)

## Highlight schema and identity

Current development builds use a `highlights` table containing:

`document_path`, `desc`, `text_annot`, `type`, `creation_time`,
`modification_time`, `uuid`, `begin_x`, `begin_y`, `end_x`, and `end_y`.

Stable Sioyek 2.0 has an earlier form of this table with `id`, path, description,
type, and coordinates, but without UUID, comment, or timestamp columns. Its
primary-key row ID is stable across edits and is used as the legacy identity.
Comments are imported when the Sioyek schema exposes them.

`uuid` is current Sioyek's stable highlight identity. `begin_y`, then `begin_x`, provides
document order; UUID is used as the deterministic final tie-breaker. The text
annotation is the comment. In real `shared.db` snapshots, `document_path` is
the PDF's MD5 checksum; the per-machine `local.db` `document_hash` table maps
paths to that checksum. The plugin hashes vault PDFs and matches the checksum,
so it works even before a local Sioyek path mapping exists and never relies on
another machine's absolute paths.

The schema is an internal Sioyek implementation detail, not a documented public
API. Therefore the plugin explicitly supports and tests both known schemas,
validates table columns and database integrity before using a snapshot, and
treats any unknown schema as a read failure rather than an empty highlight set.

Evidence:

- [highlight table definition](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/database.cpp#L600-L622)
- [global highlight query](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/database.cpp#L1215-L1224)
- [UUID-based deletion](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/database.cpp#L980-L992)

## Positions, pages, and launch mechanism

Highlight coordinates are absolute document coordinates. Sioyek determines a
highlight's page from `selection_begin.y`. Since the database does not store a
page number, the plugin reads PDF page dimensions and performs the equivalent
cumulative-height calculation.

Sioyek's CLI accepts `--page`, `--xloc`, and `--yloc`. Source links use an
Obsidian protocol handler and launch/focus the PDF with those page-relative
coordinates in an argument array (never a shell command). This is supported by
stable Sioyek 2.0 and current builds, preserves spaces and non-ASCII paths, and
navigates to the finer-grained highlight position in one invocation without a
single-instance startup race.

Evidence:

- [page calculation from highlight y](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/document.cpp#L2447-L2455)
- [CLI position options](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/utils.cpp#L1958-L1971)
- [single-instance remote argument forwarding](https://github.com/ahrm/sioyek/blob/eccdb74fa7ea5c20f338461bdbaf3547c277882f/pdf_viewer/main.cpp#L786-L810)

## Observation and consistency

Sioyek offers no supported change notification API for highlights. The first
release polls every three seconds and coalesces all source changes into one
read. It loads the database into an isolated, read-only in-memory SQLite
instance and runs `integrity_check` and schema validation before changing any
note. Read/open/schema failures abort the source synchronization, preserving the
last imported snapshot. Notes are written only when their bytes actually
change.

The plugin never writes to Sioyek's database and therefore cannot lock or
interfere with Sioyek's writer.

## Degradation

Exact positioning depends on Sioyek's page/x/y CLI options. If the executable is
missing, the custom database is incompatible, or a future Sioyek removes that interface/schema, the plugin reports an error and
preserves note data. It does not silently degrade exact links to page-only
links, because that would violate the product requirement.
