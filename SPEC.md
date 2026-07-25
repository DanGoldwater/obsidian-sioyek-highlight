# Obsidian–Sioyek Highlight Integration Specification

## 1. Purpose

This Obsidian plugin connects PDFs stored in an Obsidian vault with highlights created in Sioyek.

For every eligible PDF in the vault, the plugin creates and maintains a sibling Markdown note. The note remains available for ordinary handwritten notes while also containing a plugin-managed section that mirrors the PDF's Sioyek highlights. Each imported highlight links back to its exact source location in the PDF, opened in Sioyek.

The first release supports Linux and macOS. Windows is explicitly out of scope.

## 2. Goals

The plugin must:

1. Automatically create a Markdown note for every eligible PDF in the vault.
2. Keep each note beside its PDF and give it the same basename.
3. Adopt a pre-existing matching Markdown note without destroying or replacing its content.
4. Import Sioyek highlights and comments into a clearly delimited section of the note.
5. Keep imported highlights synchronized with Sioyek within a few seconds.
6. Link each imported highlight to its exact source position in Sioyek.
7. Preserve all user-authored content outside the plugin-managed section.
8. Handle PDF moves, renames, and deletions safely.

## 3. Non-goals

The first release will not:

- Open PDFs inside Obsidian as part of the normal workflow.
- Use the act of opening a PDF in Sioyek to create its note.
- Support Windows.
- Import Sioyek bookmarks, portals, or other document-level data.
- Synchronize changes from Obsidian back into Sioyek.
- Allow the generated note filename to diverge from the PDF filename.
- Treat imported highlights as independently editable Markdown content.
- Automatically delete a note when its PDF is deleted.
- Support glob or wildcard syntax in the folder exclusion list.

## 4. Terminology

### Eligible PDF

A PDF that:

- is stored below the vault root, rather than directly in the root;
- is not inside an excluded folder; and
- has a `.pdf` extension, compared case-insensitively.

### Sibling note

A Markdown file in the same folder as its PDF, with the same basename.

For example:

```text
Papers/Attention Is All You Need.pdf
Papers/Attention Is All You Need.md
```

### Managed section

A clearly delimited portion of the sibling note whose contents are generated and maintained by the plugin. Sioyek is authoritative for this section.

### User content

Any content outside the managed section. The plugin must preserve this content exactly, except where a PDF move or rename requires moving or renaming the whole note file.

## 5. Supported platforms

The plugin must support:

- Linux
- macOS

The behavior and user-facing features should be equivalent on both platforms. Platform-specific mechanisms for locating Sioyek data or launching Sioyek are acceptable implementation details.

Windows support is not required and must not be claimed.

## 6. PDF discovery

### 6.1 Vault-wide scope

The plugin monitors PDFs throughout the vault, subject to the root and exclusion rules below. Users do not configure a single included folder.

### 6.2 Vault-root exclusion

PDFs stored directly in the vault root are always excluded.

Examples:

```text
Vault/Book.pdf                  # excluded
Vault/Papers/Book.pdf           # eligible
Vault/Papers/2026/Book.pdf      # eligible
```

The vault-root exclusion is built in and does not need to appear in plugin settings.

### 6.3 Configurable folder exclusions

The user can configure a list of vault-relative folders to exclude. Exclusion is recursive.

For example, excluding `Attachments/` excludes:

```text
Attachments/Scan.pdf
Attachments/Books/Book.pdf
```

The exclusion list operates at folder level only. Glob patterns and individual file exclusions are not required.

Folder paths should be normalized so inconsequential differences such as a trailing slash do not create inconsistent behavior.

### 6.4 Initial and ongoing discovery

The plugin must:

- scan for eligible PDFs when it is enabled or Obsidian starts;
- react to PDFs added while Obsidian is running;
- react to PDF moves and renames; and
- react to relevant exclusion-setting changes.

The plugin must not require a PDF to have been opened or highlighted in Sioyek before creating its note.

## 7. Note creation and adoption

### 7.1 Path mapping

An eligible PDF maps deterministically to a sibling note:

```text
<folder>/<basename>.pdf -> <folder>/<basename>.md
```

The extension comparison for finding PDFs is case-insensitive. The generated note uses the `.md` extension expected by Obsidian.

### 7.2 Automatic creation

When the plugin discovers an eligible PDF and no sibling note exists, it automatically creates the sibling note. No command or confirmation is required.

The new note must contain enough plugin-owned metadata to associate it with the PDF and a managed highlights section. Its exact initial prose and formatting may be refined during implementation, provided the ownership boundary is unambiguous.

### 7.3 Existing-note adoption

If the matching sibling note already exists, the plugin adopts it rather than:

- overwriting it;
- replacing it;
- creating a duplicate note; or
- discarding any existing content.

Adoption may add plugin metadata and a managed section. All pre-existing user content must remain intact.

### 7.4 Filename invariant

The note filename is coupled to the PDF filename. A PDF named `Book.pdf` maps to `Book.md`.

Independent note renaming is not supported. Users who want a different visible title may use a heading or a frontmatter title property while leaving the filename unchanged.

If a user independently renames the note, the plugin may restore the deterministic mapping by creating or adopting the expected sibling note. It must not guess that an arbitrarily renamed Markdown file still belongs to the PDF unless reliable plugin metadata proves the association.

## 8. Note structure and ownership

### 8.1 Separation of generated and handwritten content

The note contains:

- user-controlled content outside the managed section; and
- plugin-controlled highlight content inside the managed section.

Users can freely write before or after the managed section. Writing between individual imported highlights is not a supported workflow.

### 8.2 Managed-section boundaries

The plugin must use durable, unambiguous markers to identify the managed section. The markers should survive Obsidian Markdown rendering and ordinary edits outside the section.

The plugin must never infer ownership merely from a heading name, because a user may naturally use the same heading.

A conceptual structure is:

```markdown
# Book

My notes about the book.

<!-- sioyek-highlights:start -->
## Sioyek highlights

> Imported highlight
>
> Page 12 · Open in Sioyek
<!-- sioyek-highlights:end -->

More of my own notes.
```

The exact marker syntax and generated Markdown presentation are implementation choices, but the boundary and ownership rules are requirements.

### 8.3 Mutation rules

The plugin may rewrite the contents of the managed section during synchronization.

The plugin must not rewrite user content outside that section. This includes whitespace, headings, links, embeds, frontmatter fields not owned by the plugin, and other Markdown constructs.

Sioyek is authoritative for imported highlight data. Direct edits to generated highlight content in Obsidian may be overwritten on the next synchronization.

### 8.4 Damaged or missing markers

The implementation must fail safely if managed-section markers are missing, duplicated, nested incorrectly, or otherwise ambiguous.

It must not replace a broad portion of the note based on uncertain boundaries. The plugin should report the problem and require repair or an explicitly safe recovery path.

## 9. Imported highlight data

For each Sioyek highlight associated with an eligible vault PDF, the managed section must include:

- the highlighted text;
- any Sioyek annotation or comment attached to it;
- the PDF page number; and
- a source link that opens the PDF in Sioyek at the exact highlight location.

Fields that are absent in Sioyek, such as an optional comment, should simply be omitted rather than represented by empty placeholders.

Bookmarks, portals, and other Sioyek data are outside the first-release scope.

### 9.1 Ordering

Highlights are displayed in document order. The ordering should use Sioyek's reliable positional data rather than lexical sorting of displayed page labels.

When multiple highlights occur on the same page, they should follow their position on the page. A deterministic fallback order must be used if Sioyek does not expose enough positional information to distinguish them.

### 9.2 Stable identity

Each imported highlight must have a stable machine-readable identity that is not dependent solely on its displayed text.

Stable identity is required so that the plugin can distinguish:

- a newly added highlight;
- an edited existing highlight;
- a moved or otherwise position-adjusted highlight; and
- a deleted highlight.

The identity may be stored in non-rendered Markdown metadata inside the managed section. Its exact representation is an implementation detail.

### 9.3 Source links

Selecting a highlight's source link must:

1. launch or focus Sioyek;
2. open the associated PDF; and
3. navigate to the exact location of that highlight.

Opening only the PDF or only the correct page is insufficient when Sioyek provides a reliable finer-grained location mechanism.

The stored PDF target must be robust enough to work with spaces and non-ASCII characters in paths.

## 10. Synchronization

### 10.1 Direction

Synchronization is one-way:

```text
Sioyek -> Obsidian
```

Obsidian does not create, edit, or delete Sioyek highlights.

### 10.2 Mirrored changes

The plugin mirrors:

- newly created highlights;
- edits to highlighted text, where exposed by Sioyek;
- new or edited Sioyek comments;
- page or position changes exposed by Sioyek; and
- highlight deletions.

When a highlight is deleted in Sioyek, its generated representation is removed from the managed section. User content outside the managed section remains untouched.

### 10.3 Synchronization timing

While Obsidian is running, Sioyek changes should normally appear within a few seconds.

The plugin must also synchronize:

- when Obsidian starts or the plugin is enabled; and
- when the user invokes a manual synchronization command.

The exact use of filesystem notifications, database observation, polling, debouncing, or a combination of these is an implementation detail. The mechanism must avoid reading a partially written database state and must not interfere with Sioyek's own access to its data.

### 10.4 Manual command

The plugin provides a command equivalent to:

```text
Sync Sioyek highlights
```

The command is a recovery and diagnostics mechanism, not the normal required workflow. It should rescan eligible PDFs and synchronize their Sioyek highlights.

### 10.5 Idempotence

Running synchronization repeatedly without any source changes must not:

- duplicate highlights;
- alter user content;
- cause unnecessary note churn;
- reorder otherwise equal highlights unpredictably; or
- continually rewrite unchanged files.

## 11. PDF lifecycle behavior

### 11.1 Addition

When an eligible PDF is added:

1. create or adopt its sibling note immediately;
2. add or validate the managed section; and
3. import any highlights already recorded for that PDF in Sioyek.

### 11.2 Move or rename

When an eligible PDF is moved or renamed within the vault, its associated note follows it and retains all user and generated content.

Examples:

```text
Papers/Old Name.pdf -> Books/New Name.pdf
Papers/Old Name.md  -> Books/New Name.md
```

If the destination note path already exists, the plugin must not overwrite or automatically merge it. It should leave user files safe and report a conflict that identifies both paths.

If the moved PDF enters an excluded folder or the vault root, it ceases to be eligible. The plugin must not delete its existing note. The note is retained under the same safety principle as PDF deletion.

If an excluded or root-level PDF moves into an eligible folder, the normal addition behavior applies.

### 11.3 Deletion

When a PDF is deleted, its note is retained because it may contain valuable handwritten content.

The note should be marked as having a missing PDF source using plugin-owned metadata or another unambiguous status representation. Imported highlights remain as the last successfully synchronized snapshot.

The plugin must not delete the note or erase its imported highlight section.

If the same PDF is restored and can be reliably reassociated, the missing status is cleared and synchronization resumes.

## 12. Settings

The first release requires a setting for:

- recursively excluded vault folders.

The implementation may also require platform-specific Sioyek configuration, such as an override for an automatically detected data location or executable. Such settings should only be exposed where automatic discovery cannot be made reliable.

Settings changes must be applied safely. In particular, newly excluded PDFs must not cause their existing notes to be deleted.

## 13. Error handling and safety

The plugin must favor preserving user data over completing an automatic operation.

It must not overwrite or merge files when:

- a PDF move or rename encounters an existing destination note;
- managed-section boundaries are ambiguous;
- a note's association with a PDF cannot be determined reliably; or
- Sioyek data appears unreadable, inconsistent, or mid-write.

Errors should identify the affected PDF or note and give the user enough information to resolve the problem. One problematic document must not prevent unrelated documents from synchronizing where isolation is practical.

A temporary inability to read Sioyek data must not be interpreted as deletion of every known highlight.

## 14. Performance expectations

The plugin should remain unobtrusive in normal vault use.

- Initial scanning should not freeze Obsidian, including in vaults with many files.
- Near-real-time synchronization should be debounced or coalesced where appropriate.
- Unchanged notes should not be rewritten.
- Synchronization work should be scoped to affected documents where Sioyek's data model permits it.
- A large highlight collection in one PDF should not prevent the rest of the vault from remaining usable.

Specific scale targets should be set after inspecting representative Sioyek data and measuring the integration.

## 15. Technical research required before implementation

The following are technical questions, not unresolved product decisions:

1. Where Sioyek stores highlight and comment data on supported Linux installations.
2. Where Sioyek stores the same data on supported macOS installations.
3. Whether the relevant Sioyek database schema is stable and officially supported.
4. How Sioyek identifies documents and highlights across edits, moves, and renames.
5. Which fields provide stable highlight identity and document ordering.
6. How to observe changes without racing or locking Sioyek's database.
7. Which Sioyek command, URI, or remote-control interface opens an exact highlight position.
8. Whether that launch mechanism is registered consistently on both supported platforms.
9. Whether document matching should use absolute paths, canonical paths, Sioyek document IDs, file metadata, or a layered strategy.
10. What degradation is possible when exact-position linking is unavailable.

Implementation should not begin by assuming answers to these questions. The findings should be recorded before committing to the integration architecture.

## 16. Acceptance criteria

### 16.1 Discovery and creation

- Given a new PDF below the vault root and outside excluded folders, a sibling Markdown note is created automatically.
- Given a PDF directly in the vault root, no note is created.
- Given a PDF below an excluded folder, no note is created.
- Given an existing sibling note, the plugin adopts it without losing or changing its existing user content.
- Given a vault that already contains eligible PDFs when the plugin starts, missing sibling notes are created.

### 16.2 Highlight import

- A Sioyek highlight for an eligible PDF appears in its sibling note within a few seconds while Obsidian is running.
- The imported entry contains highlighted text, page number, and an exact-position Sioyek link.
- A Sioyek comment is included when present.
- Highlights appear in document order.
- Repeated synchronization does not create duplicates.

### 16.3 Updates and deletions

- Editing a Sioyek comment updates the corresponding generated entry.
- Deleting a Sioyek highlight removes the corresponding generated entry.
- Synchronization does not alter content outside the managed section.
- A temporary Sioyek read failure does not erase imported highlights.

### 16.4 Links

- Activating a source link on Linux opens the correct PDF at the exact highlight location in Sioyek.
- Activating a source link on macOS does the same.
- Paths containing spaces and non-ASCII characters work correctly.

### 16.5 File lifecycle

- Renaming a PDF renames its sibling note while preserving all content.
- Moving a PDF moves its sibling note while preserving all content.
- A destination note conflict does not overwrite either note.
- Deleting a PDF retains its note, imported highlights, and handwritten content, and marks the source as missing.
- Moving a PDF into an excluded folder does not delete its note.

### 16.6 Recovery and safety

- The manual synchronization command reconciles missed changes.
- Ambiguous or damaged managed markers produce a safe error rather than broad note replacement.
- A failure affecting one PDF does not unnecessarily block synchronization of other PDFs.

## 17. Definition of completion for the first release

The first release is complete when all acceptance criteria above pass on both Linux and macOS using supported Sioyek installations, the technical research questions have documented answers, and the plugin can perform normal automatic synchronization without requiring users to open PDFs in Obsidian or trigger routine manual commands.
