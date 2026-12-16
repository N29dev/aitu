# AITU Tools

Unofficial, local-first tools for AITU students. Export course materials and assignment instructions from your own logged-in Moodle session.

## Install the development extension

1. Clone this repository or download its ZIP and extract it.
2. Open chrome://extensions in Chrome or a compatible Chromium browser.
3. Enable Developer mode and choose Load unpacked.
4. Select the `extension` directory.
5. Open https://lms.astanait.edu.kz/ and sign in normally.
6. Click the AITU Tools extension icon. Choose the current page/course or courses visible on the dashboard, then choose an export type.

The exporter creates a ZIP on your computer. It includes Markdown/JSON, course links, assignment instructions and rubric tables, and supported Moodle attachments. A manifest lists skipped or failed items. Choose all teaching weeks, the current week, or all sections (including General). The past-due mode uses the displayed AITU English due date (UTC+05:00) and does not imply that the assignment is unsubmitted. Week detection uses Moodle course section cards. The current-week filter requires Moodle to mark the section current. Review exports before sharing with an AI or anyone else.

## Website

`site/` contains a static landing page for a future aitu.n29.kz deployment. No backend or MCP is required.

## Privacy and limitations

- Manifest V3, activeTab and scripting only. No cookie permission, no external analytics, no credentials or content uploaded to a server.
- Export is explicitly initiated on the LMS tab; requests are same-origin read-only GETs for recognized course/activity and content URLs. Never bypass access restrictions or use without university permission.
- The public repository must never contain private student data or course materials.
- This is an early prototype; The v0.1.0 assignment exporter was tested by a student on a live AITU course. v0.2.0 is adapted to the supplied course HTML structure; its live export has not yet been tested. Moodle layouts vary. Discovery is limited to links exposed by the selected pages; additional sections, external videos, quizzes, grades, and folders are not supported yet. Exports can contain private information in assignment status; review before sharing.
- ZIP is stored (uncompressed), capped at 100 MiB of payload, with per-file 30 MiB limits and bounded discovery.

Next: verify v0.2.0 on live courses, test multi-course materials, add per-week selection and a course/activity preview, optional calendar export. Never commit raw LMS HTML or student ZIP exports.

## v0.3.0

Exports inline Moodle labels/announcements and assignment descriptions that are already visible on course pages, even when the assignment link is restricted. It never opens restricted activities or downloads their hidden attachments. The default mode includes course materials and announcements; no empty ZIP is offered when filters match nothing. Past-due mode includes announcements for context. Tested against the structure of supplied HTML, not yet live-tested. Dates use the displayed AITU timezone.

## v0.3.1

Each LMS request (including response streaming) has a 45-second timeout. Progress displays bytes received; failed downloads are skipped and recorded. PDF/resource wrapper pages support visible same-origin Moodle file links, objects, embeds and iframes. HTML bodies are bounded to 8 MiB. Live download testing is still required.

## v0.3.2

File and resource requests now have a 180-second overall timeout (ordinary HTML page requests remain at 45 seconds). The connecting display shows elapsed seconds and failed body transfers report bytes received. A real v0.3.1 Computational Mathematics export completed with five of six activities; the larger practice presentation timed out. The larger timeout is a mitigation, not a confirmed fix for that file.

## v0.4.0

Scan the current course or discover courses from visible navigation and the ordinary My courses page, then select individual activities with expandable course/week groups, checkboxes and search. Scan filters apply before selection; download starts only after confirmation. Discovery is best-effort (dynamic dashboard cards may not be present in fetched HTML). All authenticated GETs use the browser's existing same-origin session; no cookies are read, copied or stored. No live v0.4.0 test yet. The dedicated extension-only ZIP is packaged in site/downloads/aitu-tools.zip.

## v0.5.0 — dashboard beta

The website now has Overview, Deadlines, Courses and Downloads views. Install the updated extension (new LMS-only host permission required), open the live My courses tab, then sync from aitu.n29.kz. The extension reads only visible course cards via the existing authenticated session, passes a bounded metadata snapshot to the local dashboard page, and keeps it in memory. No cookies, grade data or raw HTML are sent to the website server. Course discovery is best-effort; General exams are separated from teaching deadlines and submission status is deliberately unknown. Live browser testing is pending. Website download manager opens the existing LMS panel; no background sync.

## v0.6.0 — automatic sync and grades beta

Dashboard refreshes on opening/focus and every 15 minutes while visible and an LMS tab is available. Session cache uses chrome.storage.session, not a server or persistent website storage. Settings can disable sync and clear the cache; clear before account switching. Read-only standard Moodle grade report parser and assignment submission-status table checks (up to 30 prioritized assignments, 115-second scan budget). Unknown or unavailable values are never inferred. Actual AITU grade-report HTML has not yet been verified. No background polling while the dashboard is closed.
