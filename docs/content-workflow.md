# Content Workflow

Quiz content is intentionally separate from the web app code. The web app knows
how to load and render quizzes, while the content repository owns the actual
quiz sets, images, and runtime manifest.

## Source Of Truth

The quiz content directory is configured with `QUIZ_SETS_DIR`.

Create a private local `.env` file from the committed template:

```bash
cp .env.example .env
```

Then edit `.env`:

```bash
QUIZ_SETS_DIR=/absolute/path/to/drill_content/quiz_sets
```

This directory is the single runtime source for quiz content during local
development, validation, and production builds. `.env` is ignored by git because
it contains machine-specific local paths.

The app serves this content at:

```text
/quiz_sets/...
```

For example, this content file:

```text
${QUIZ_SETS_DIR}/bpc-vba-2026/default.json
```

is loaded by the app as:

```text
quiz_sets/bpc-vba-2026/default.json
```

## Temporary Source Override

Use `QUIZ_SETS_DIR` when testing a different content checkout:

```bash
QUIZ_SETS_DIR=/path/to/other/quiz_sets npm run dev
QUIZ_SETS_DIR=/path/to/other/quiz_sets npm run validate
QUIZ_SETS_DIR=/path/to/other/quiz_sets npm run build
```

The override must point at the `quiz_sets` directory itself, not at the parent
repository.

## Manifest

Every available quiz set must be registered in:

```text
${QUIZ_SETS_DIR}/index.json
```

Each manifest entry should include:

```json
{
  "id": "bpc-vba-2026/default",
  "label": "BPC-VBA 2026",
  "dataUrl": "bpc-vba-2026/default.json",
  "source": {
    "type": "github",
    "owner": "Chimpunk0",
    "repo": "drill_content",
    "branch": "main",
    "path": "quiz_sets/bpc-vba-2026/default.json"
  }
}
```

Field meanings:

- `id`: stable app identifier used in URLs and browser storage.
- `label`: human-readable name shown in the quiz selector.
- `dataUrl`: path to the quiz JSON, relative to `index.json`.
- `source`: where the quiz file lives in GitHub for PR/export workflows.
- `source.path`: repo-relative path, including the leading `quiz_sets/`.
  Validation requires it to match `quiz_sets/` plus `dataUrl`.

## Rich Text And Code

Plain string fields remain valid, but quiz JSON can use explicit rich text
parts where code should be recognized without renderer heuristics. Supported
fields are `titleParts` on sections, `labelParts`, `hintParts`, and
`explanationParts` on questions, and `textParts` on options.

```json
{
  "labelParts": [
    { "type": "text", "text": "What does " },
    { "type": "inlineCode", "code": "git switch -c hotfix" },
    { "type": "text", "text": " do?" },
    {
      "type": "codeBlock",
      "language": "bash",
      "code": "git switch -c hotfix main"
    }
  ]
}
```

Each part must be one of `text`, `inlineCode`, or `codeBlock`. Code blocks may
include a `language` such as `c`, `cpp`, `javascript`, `python`, `bash`, or
`json`.

## Adding A Quiz Set

1. Create a directory under the content source:

```text
${QUIZ_SETS_DIR}/my-course
```

2. Add the quiz JSON:

```text
${QUIZ_SETS_DIR}/my-course/default.json
```

3. Put images beside the quiz set when possible:

```text
${QUIZ_SETS_DIR}/my-course/img/example.png
```

4. Reference images from the quiz JSON using paths relative to the quiz JSON
directory:

```json
{
  "image": "img/example.png",
  "imageAlt": "Example diagram"
}
```

5. Register the set in `index.json`:

```json
{
  "id": "my-course/default",
  "label": "My Course",
  "dataUrl": "my-course/default.json",
  "source": {
    "type": "github",
    "owner": "Chimpunk0",
    "repo": "drill_content",
    "branch": "main",
    "path": "quiz_sets/my-course/default.json"
  }
}
```

6. Validate:

```bash
npm run validate
```

7. Start the app and open the set:

```bash
npm run dev
```

Then use:

```text
http://localhost:5173/?set=my-course/default
```

## Moving The Edge-Case Quiz

The app no longer overlays an edge-case quiz from the app repository. If the
edge-case quiz should be available at runtime or included in validation, keep it
in the content source:

```text
${QUIZ_SETS_DIR}/testing/edge-cases.json
```

The manifest entry should be:

```json
{
  "id": "testing/edge-cases",
  "label": "Testing - Edge Cases",
  "dataUrl": "testing/edge-cases.json",
  "source": {
    "type": "github",
    "owner": "Chimpunk0",
    "repo": "drill_content",
    "branch": "main",
    "path": "quiz_sets/testing/edge-cases.json"
  }
}
```

After moving it, run:

```bash
npm run validate
```

## Editing Content In The Web App

The browser editor saves drafts only in local browser storage until exported.
It does not directly modify the content repository unless the optional desktop
helper is running, paired, and configured for the active source.

## Source Types

### Bundled Source

The bundled source is the quiz content served from `/quiz_sets/...` by the app.
In development and builds it comes from `QUIZ_SETS_DIR`.

- Best for the default public app.
- Works on any static host.
- Does not need the desktop helper.
- Is read-only in the browser after deployment.

### Browser-Only Source

Browser-only source selection is configured from the web app source settings.
The user can paste a public manifest URL, or use a public GitHub repository
shortcut that resolves to a raw `index.json`.

- Works on desktop and mobile without installing anything.
- Requires public HTTPS access.
- Stores the selected source only in browser localStorage.
- Supports browser drafts, JSON download, and PR bundle export.
- Does not support private repositories or direct writes.

### Helper GitHub Source

Helper GitHub sources are configured in the Drill Desktop Helper. The web app
loads the manifest through the helper, so private repositories can work when the
helper has GitHub auth.

- The helper source stores owner, repo, branch, and manifest path.
- Relative `dataUrl` entries resolve relative to that manifest path.
- The helper can create PRs for configured GitHub sources.
- PR creation requires browser-helper pairing and a confirmation prompt.
- The browser never receives a GitHub token.

### Helper Local Source

Helper local sources are configured in the desktop helper as local folders.

- The folder must contain `index.json` or `quiz_sets/index.json`.
- The helper serves only files inside the configured manifest folder.
- The editor can write the current quiz JSON with **Save to local source**.
- Local writes require pairing and a confirmation prompt.
- The helper rejects unsafe paths and paths outside the configured source root.

## Browser Draft And Export Options

Without the helper, the editor remains browser-only. Current export options:

- `Download JSON`: downloads the edited quiz JSON.
- `PR bundle`: downloads a patch and instructions, then opens GitHub's file
  editor for the manifest-provided source path.

## Pairing

Pairing is required before the browser can ask the helper to write anything.
When pairing starts, the web app shows a short code. Confirm the matching code
inside the Tauri helper window. The browser then stores a local helper session
token for future requests to `127.0.0.1:47831`.

This session token is not a GitHub token. GitHub auth stays in the helper and is
stored through OS-secure storage when available.

## PR Creation With The Helper

For a helper GitHub source:

1. Start the desktop helper.
2. Sign in with GitHub CLI auth in the helper.
3. Add or select a GitHub source in the helper.
4. Open the same source in the web app.
5. Edit a quiz set.
6. Click **Create PR with helper**.
7. Confirm the repository, branch, file path, and quiz set.

The helper creates a branch named like:

```text
drill/update-<set-id>-<timestamp>
```

If the signed-in user has write access, the branch is created in the source
repository. Otherwise the helper creates or reuses a fork, commits there, and
opens a PR back to the source repository.

## Local Save With The Helper

For a helper local source:

1. Start the desktop helper.
2. Add or select a local source folder.
3. Open the source in the web app.
4. Edit a quiz set.
5. Click **Save to local source**.
6. Confirm the source id, relative file path, and quiz set.

The helper writes formatted JSON to the existing configured local source folder.
This is useful for direct local content editing before committing with normal
Git tools.

## Validation And Build

Validate all registered quiz sets from the configured content source:

```bash
npm run validate
```

Build the static app and copy the configured content source into `dist/`:

```bash
npm run build
```

Run tests:

```bash
npm test
```

## Git Repositories

There are two repositories involved:

- App repository: web app code, tools, UI, documentation.
- Content repository: quiz JSON, images, and `quiz_sets/index.json`.

When changing quiz content, commit in the content repository. When changing app
logic or docs, commit in the app repository.
