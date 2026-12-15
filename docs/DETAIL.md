# Session cleanup

Deleting a conversation in the sidebar menu removes it for good. Archiving only hides a Session and keeps its log, so this plugin adds the missing permanent delete.

## Where it is

Right-click any Session row in the sidebar — or use that row's `…` menu — and choose **删除会话…** (English: **Delete session…**). The entry sits after the built-in Pin / Rename / Archive rows and is styled as a destructive action.

## What happens

1. Choosing the entry only *stages* the deletion. A toast asks for one explicit confirmation: **永久删除** / **Delete permanently**.
2. On confirmation the plugin asks the Host half to delete the Session:
   - the Session must have a stored log, and it must not be open in this app — an open Session is refused so its writer never loses its file;
   - the storage directory is checked against the Session-backend layout (one directory named after the Session id, under a project directory, containing only `session*.jsonl*` / `session.lock`), and anything unexpected aborts the deletion;
   - the Session is removed from its workspace, the archive set, and the pin set before the files go;
   - every stored format generation of that Session is deleted.
3. The row then leaves the sidebar: the Session list is refreshed from the Host.

## What it does not touch

- **Open Sessions.** Switch to another conversation first; the plugin reports why instead of failing silently.
- **Attachments.** Images and files live in a shared content-addressed store and can be referenced by other Sessions; orphans are left for later cleanup.
- **Search index rows.** The SQLite search index drops entries for Sessions that disappeared from storage on its next sync.
- **Already-exported data.** Anything previously uploaded, exported, or sent to telemetry is out of reach.

Deletion is irreversible: no archive snapshot or undo entry is written.

## Requirements

The Web UI and the Host must both be running this bundle; the browser action calls the Host route `/api/session-delete/delete`, which is registered with `auth: 'required'` and admitted by webServer's authenticated-peer check (DSH 1214+). On older DSH builds that still expose `connection.requestRejection`, use the previous release of this plugin.
