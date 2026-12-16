# AITU Tools

Unofficial, local-first tools for AITU students. Export course materials and assignment instructions from your own logged-in Moodle session.

## Install the development extension

1. Clone this repository or download its ZIP and extract it.
2. Open chrome://extensions in Chrome or a compatible Chromium browser.
3. Enable Developer mode and choose Load unpacked.
4. Select the `extension` directory.
5. Open https://lms.astanait.edu.kz/ and sign in normally.
6. Click the AITU Tools extension icon. Choose the current page/course or courses visible on the dashboard, then choose an export type.

The exporter creates a ZIP on your computer. It includes Markdown/JSON, course links, assignment instructions and rubric tables, and supported Moodle attachments. A manifest lists skipped or failed items. The assignment mode includes all discovered assignments, including past deadlines; it does not yet calculate current/overdue status. Review exports before sharing with an AI or anyone else.

## Website

`site/` contains a static landing page for a future aitu.n29.kz deployment. No backend or MCP is required.

## Privacy and limitations

- Manifest V3, activeTab and scripting only. No cookie permission, no external analytics, no credentials or content uploaded to a server.
- Export is explicitly initiated on the LMS tab; requests are same-origin read-only GETs for recognized course/activity and content URLs. Never bypass access restrictions or use without university permission.
- The public repository must never contain private student data or course materials.
- This is an early prototype; AITU's authenticated HTML has not been tested. Moodle layouts vary. Discovery is limited to links exposed by the selected pages; additional sections, external videos, quizzes, grades, and folders are not supported yet. Exports can contain private information in assignment status; review before sharing.
- ZIP is stored (uncompressed), capped at 100 MiB of payload, with per-file 30 MiB limits and bounded discovery.

Next: test real course and dashboard selectors, add a course/activity selection preview, reliable deadline filtering, and optional calendar export.
