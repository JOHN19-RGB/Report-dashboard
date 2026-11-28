import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

// Pages need a signed-in user (proxy.ts); sign a session the same way app/lib/auth.ts does.
process.env.AUTH_SECRET = "rendered-html-test-secret";
const base64Url = bytes => Buffer.from(bytes).toString("base64url");
async function sessionCookie() {
  const payload = base64Url(JSON.stringify({ email: "test@cody.mn", name: "Test", role: "admin", exp: Math.floor(Date.now() / 1000) + 3600 }));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.AUTH_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`session:v1:${payload}`));
  return `wrd_session=${payload}.${base64Url(new Uint8Array(mac))}`;
}

async function render(pathname = "/", { signedIn = true } = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${pathname}`, { headers: { accept: "text/html", ...(signedIn ? { cookie: await sessionCookie() } : {}) } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("sends signed-out visitors to the sign-in page", async () => {
  const response = await render("/customer-file", { signedIn: false });
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), "http://localhost").pathname, "/login");

  const login = await render("/login", { signedIn: false });
  assert.equal(login.status, 200);
  assert.match(await login.text(), /type="email"/);
});

test("server-renders the work report dashboard", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Ажлын тайлан · 2026<\/title>/i);
  assert.match(html, /Ажлын тайлан/);
  assert.match(html, /Гүйцэтгэсэн ажил/);
  assert.match(html, /GROQ AI/);
  assert.match(html, /href="\/"[^>]*>CX<\/a>/);
  assert.match(html, /Dev\.Master/);
  assert.match(html, /Dev\.All project/);
  assert.match(html, /href="\/customer-file"[^>]*>Customer file<\/a>/);
  assert.match(html, /href="\/settings"[^>]*>Settings<\/a>/);
  assert.doesNotMatch(html, /customer-section-title|href="\/customer-file\/payments"/);
  assert.doesNotMatch(html, /CX\.Master|CX\.All project|B2C\.Master/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Building your site/i);
});

test("keeps the dashboard filter and ClickUp task table on separate routes", async () => {
  const [dashboardResponse, clickUpResponse] = await Promise.all([render("/"), render("/clickup")]);
  assert.equal(dashboardResponse.status, 200);
  assert.equal(clickUpResponse.status, 200);

  const [dashboardHtml, clickUpHtml] = await Promise.all([dashboardResponse.text(), clickUpResponse.text()]);
  assert.match(dashboardHtml, /Assignment/);
  assert.match(dashboardHtml, /href="\/clickup"/);
  assert.doesNotMatch(dashboardHtml, /clickup-page-panel/);
  assert.match(clickUpHtml, /ClickUp таск/);
  assert.match(clickUpHtml, /clickup-page-panel/);
  assert.match(clickUpHtml, /href="\/clickup"[^>]*aria-current="page"[^>]*>ClickUp таск/);
});

test("renders the Dev master dashboard and keeps all-project separate", async () => {
  const [masterResponse, projectsResponse] = await Promise.all([render("/dev/master"), render("/dev/all-project")]);
  assert.equal(masterResponse.status, 200);
  assert.equal(projectsResponse.status, 200);

  const [masterHtml, projectsHtml] = await Promise.all([masterResponse.text(), projectsResponse.text()]);
  assert.match(masterHtml, /Dev\.Master/);
  assert.match(projectsHtml, /Dev\.All project/);
  assert.match(masterHtml, /Task Performance Comparison|Таск гүйцэтгэлийн харьцуулалт/);
  assert.match(masterHtml, /Хугацаа:/);
  assert.match(masterHtml, /Sprints:/);
  assert.match(masterHtml, /All Sprints/);
  assert.match(masterHtml, /aria-label="ClickUp sprint олон сонголт"/);
  assert.match(masterHtml, /Зөвхөн Sprint баганад холбогдсон ажлууд/);
  assert.doesNotMatch(masterHtml, /Sprint холбогдоогүй Master ажлууд мөн багтана/);
  assert.doesNotMatch(masterHtml, /dev-period-mode|>Segments<|>Sprints<\/button>/);
  assert.match(masterHtml, /11–12, 13–14/);
  assert.match(masterHtml, /data-kpi="completion"/);
  assert.match(masterHtml, /data-kpi="team-average"/);
  assert.match(masterHtml, /Ажилчдын гүйцэтгэлийн/);
  assert.match(masterHtml, /5 assignee average/);
  assert.match(masterHtml, /class="chart-area dev-cx-chart(?: |")/);
  assert.match(masterHtml, /class="dev-panel dev-performance-panel" data-task-type="Bug"/);
  assert.doesNotMatch(masterHtml, /dev-bar-tooltip|dev-bar-cap/);
  assert.match(masterHtml, />Bug<\/button>/);
  assert.match(masterHtml, />Improvement<\/button>/);
  assert.doesNotMatch(masterHtml, /completed by due date|Project Performance · On-time|dev-zero-line/);
  assert.match(masterHtml, /2025–2026/);
  assert.match(masterHtml, /Жил/);
  assert.match(masterHtml, /Сар/);
  assert.match(masterHtml, /Хугацааны бүх сонголтыг арилгах/);
  assert.match(projectsHtml, /Хугацааны бүх сонголтыг арилгах/);
  assert.doesNotMatch(masterHtml, /class="dev-date-filter"/);
  assert.match(masterHtml, /All data/);
  assert.match(masterHtml, /<header class="topbar">/);
  assert.match(masterHtml, /class="hero dev-dashboard-hero"/);
  assert.match(masterHtml, /<h1>Dev\.Master<span>\.<\/span><\/h1>/);
  assert.match(masterHtml, /class="dev-dashboard-heading-top"/);
  assert.match(masterHtml, /class="dev-dashboard-actions" role="group"/);
  const navigation = masterHtml.match(/<header class="topbar">[\s\S]*?<\/header>/)?.[0];
  assert.ok(navigation);
  assert.doesNotMatch(navigation, /dev-dashboard-actions|dev-download-filter|dev-refresh-filter/);
  assert.match(masterHtml, /class="dev-dashboard-filters"[\s\S]*?class="dev-select-filter dev-type-filter"[\s\S]*?class="dev-dashboard-actions"/);
  assert.match(masterHtml, /aria-label="Таск төрлийн тайлбар"/);
  assert.match(masterHtml, /class="icon-button dev-download-filter"[^>]*aria-label="All data татах"/);
  assert.match(masterHtml, /class="icon-button dev-refresh-filter"[^>]*aria-label="Өгөгдөл уншиж байна"/);
  assert.doesNotMatch(masterHtml, />All data<|>Шинэчлэх<|dev-heading-copy/);
  assert.match(masterHtml, /Ажилчдын гүйцэтгэлийн тайлан/);
  assert.match(masterHtml, /<p>0(?:<!-- -->)? таск<\/p>/);
  assert.match(masterHtml, /aria-label="Productivity харагдац"/);
  assert.match(masterHtml, />List<\/button>/);
  assert.match(masterHtml, />Card<\/button>/);
  assert.match(masterHtml, /Total Tasks · Team Distribution/);
  assert.match(masterHtml, /Imp \/ Bug · Priority · Time estimate · өмнөх sprint/);
  assert.match(masterHtml, /GROQ AI · CURRENT FILTERS/);
  assert.match(masterHtml, /AI дүгнэлтэд ашигласан шүүлтүүр/);
  assert.match(masterHtml, /0(?:<!-- -->)? Imp · (?:<!-- -->)?0(?:<!-- -->)? Bug таскийг нэгтгэхэд бэлэн/);
  assert.match(masterHtml, /CX &amp; Dev · Bug \/ IMP дүгнэлт/);
  assert.match(masterHtml, /CX Dev дүгнэлтийн сар/);
  assert.match(masterHtml, /Өөрчлөлтийн хүсэлт/);
  assert.match(masterHtml, /Хамгийн сүүлийн 5 хүсэлт харагдана/);
  assert.match(masterHtml, /class="dev-change-count"/);
  assert.doesNotMatch(masterHtml, /dev-topbar|Hello, Baigalmaa|Хэрэглэгчийн цэс/);
  assert.match(projectsHtml, /Dev\.All Project/);
  assert.match(projectsHtml, /Төслийн гүйцэтгэлийн төлөв/);
  assert.match(projectsHtml, /data-sort-key="status" class="active"/);
  assert.match(projectsHtml, /Төслүүдийн жагсаалт/);
  assert.match(projectsHtml, /Шинэ төслийн төлөвлөгөө/);
  assert.match(projectsHtml, />To do</);
  assert.match(projectsHtml, />In Progress</);
  assert.match(projectsHtml, />QA test</);
  assert.match(projectsHtml, />Hold</);
  assert.match(projectsHtml, />Done</);
  assert.match(projectsHtml, /Dev All Project тайлангийн шүүлтүүр/);
  assert.match(projectsHtml, /data-sort-key="project"/);
  assert.match(projectsHtml, /data-sort-key="status"/);
  assert.match(projectsHtml, /data-sort-key="tasks"/);
  assert.match(projectsHtml, /data-sort-key="completion"/);
  assert.match(projectsHtml, /PROJECT SUMMARY/);
  assert.match(projectsHtml, /дэд ажлыг тоонд оруулаагүй/);
  assert.match(projectsHtml, /data-sort-key="updated"/);
  assert.match(projectsHtml, /Шинэчлэгдсэн/);
  assert.doesNotMatch(projectsHtml, /Төслийн нэрээр эрэмбэлэх|Өсөх · A–Я|Буурах · Я–A/);
  assert.match(projectsHtml, /class="dev-view-toggle" data-view="list" role="group" aria-label="Төслийн харагдац"/);
  assert.match(projectsHtml, />List<\/button>/);
  assert.match(projectsHtml, />Card<\/button>/);
  assert.doesNotMatch(projectsHtml, /dev-type-filter|Таск төрөл:|All Types/);
  assert.doesNotMatch(projectsHtml, /Одоогоор өгөгдөл алга/);
  assert.doesNotMatch(masterHtml, /class="kpi-grid|clickup-page-panel/);
  assert.doesNotMatch(projectsHtml, /class="kpi-grid|clickup-page-panel/);
});

test("keeps Dev bar counts hover-only with CX-style bars and accessible labels", async () => {
  const [dashboard, css] = await Promise.all([
    readFile(new URL("../app/components/dev-master-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /className="bar-value" aria-hidden="true">\{item.count\}/);
  assert.match(dashboard, /dateRange: formatSprintDateRange\(period\.startDate, period\.endDate\)/);
  assert.match(dashboard, /className="bar-date">\{item.dateRange\}/);
  assert.match(dashboard, /data-comparison=\{selectedPeriods.length && !item.selected \? "previous" : "current"\}/);
  assert.match(dashboard, /aria-label=\{`\$\{item.label\}\$\{item.dateRange \? ` \(\$\{item.dateRange\}\)` : ""\}: \$\{item.count\}/);
  assert.doesNotMatch(dashboard, /dev-bar-tooltip|dev-bar-cap/);
  assert.match(css, /\.dev-cx-chart \.bar-group \.bar-value \{[^}]*color: transparent;/);
  assert.match(css, /\.dev-type-row \{[^}]*grid-template-columns: 36px minmax\(0, 1fr\) 76px;/);
  assert.match(css, /\.dev-filter-template \{[^}]*font-family: "Helvetica Neue", Arial, sans-serif;/);
  assert.match(css, /\.dev-cx-chart \.bar-group:hover \.bar-value,[\s\S]*?\.dev-cx-chart \.bar-group:focus-visible \.bar-value \{ color: var\(--ink\); \}/);
  assert.doesNotMatch(css, /\.dev-cx-chart \.bar-group\.active \.bar-value/);
  assert.match(css, /\.dev-performance-panel \{ --series-color: #ff876d;/);
  assert.match(css, /\.dev-performance-panel\[data-task-type="Imp"\] \{ --series-color: #6d9eff;/);
  assert.match(css, /\.dev-cx-chart \.bar-date/);
  assert.match(css, /\.dev-chart-delta svg \{ color: currentColor;/);
  assert.match(dashboard, /Bug: "#ff876d", Imp: "#6d9eff"/);
  assert.match(css, /\.dev-cx-chart \.bar-fill \{ background: #dfe3e9;/);
  assert.match(css, /\.dev-cx-chart \.bar-group:hover \.bar-fill,[\s\S]*?background: var\(--series-color\)/);
  assert.match(css, /\.all-project-list-scroll \{ max-height: 345px; overflow-y: auto;/);
  assert.match(css, /\.dev-dashboard \.main-content \.dev-filter-search input:focus-visible \{ outline: 0; \}/);
  assert.match(css, /\.all-project-cards \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/);
});

test("All Project keeps projects and tasks distinct, refreshes only its source, and uses the transparent white Cody logo", async () => {
  const [dashboard, route, localProxy, css, logo] = await Promise.all([
    readFile(new URL("../app/components/dev-all-project-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/clickup/dev/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/clickup-local-proxy.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../public/cody-logo.svg", import.meta.url), "utf8"),
  ]);
  assert.match(dashboard, /new Set\(topLevelDevTasks\(matchingRecords\)\.map\(task => task\.id\)\)/);
  assert.match(dashboard, /projectRoots\.filter\(task => devProjectStatus\(task\) === "todo"\)/);
  assert.match(dashboard, /"\/api\/clickup\/dev\?view=all-project"/);
  assert.match(dashboard, /"\/api\/clickup\/dev\?refresh=all-project&view=all-project"/);
  assert.match(dashboard, /className="all-project-workstream-tabs"/);
  assert.match(dashboard, /const chartTasks = useMemo\(\(\) => chartProjects\.map\(project => project\.rootTask\)/);
  assert.match(dashboard, /className="dev-panel all-project-summary-panel"/);
  assert.match(dashboard, /className="all-project-summary-status"/);
  assert.match(dashboard, /name="project-summary-status"/);
  assert.match(dashboard, /summaryProjectsByStatus\[section\.key\]/);
  assert.match(dashboard, /<ProjectDetail project=\{project\} \/>/);
  assert.match(dashboard, /className="all-project-subtasks-columns"/);
  assert.match(dashboard, /className="all-project-card-disclosure"/);
  assert.match(dashboard, /all-project-card-detail-heading/);
  assert.match(dashboard, /cardDetail = subtasks !== undefined/);
  assert.match(dashboard, /className="all-project-card-task-grid"/);
  assert.match(dashboard, /className="all-project-card-meta"/);
  assert.match(dashboard, /latestSubtaskDueDate\(cardSubtasks\)/);
  assert.doesNotMatch(dashboard, /<footer><span>Шинэчлэгдсэн<\/span>/);
  assert.match(dashboard, /<dt>Хариуцагч<\/dt><dd>\{assignees\}<\/dd>/);
  assert.doesNotMatch(dashboard, /эхний 5 төсөл харагдана/);
  assert.doesNotMatch(dashboard, /all-project-detail-stats/);
  assert.doesNotMatch(dashboard, /all-project-detail-summary/);
  assert.doesNotMatch(dashboard, /all-project-card-statuses/);
  assert.match(dashboard, /subtasks=\{cardSubtasks\}/);
  assert.match(dashboard, /aria-label="Шүүлтүүр цэвэрлэх"/);
  assert.match(dashboard, /className="all-project-plan-empty"/);
  assert.match(route, /refresh === "all-project"/);
  assert.match(route, /connectDevAllProjectSprints/);
  assert.match(route, /getListTasks\(sprint\.id, token, \{ includeTiml: true, includeSubtasks: false, batchSize: 1 \}\)/);
  assert.match(route, /tasks: \[\],/);
  assert.match(localProxy, /compactView = requestUrl\.searchParams\.get\("view"\) === "all-project"/);
  assert.match(localProxy, /if \(!compactView && typeof payload\.syncedAt/);
  assert.match(dashboard, /className="all-project-subtask"/);
  assert.match(css, /\.all-project-subtask > summary \{ display: grid;/);
  assert.match(css, /\.all-project-subtask-body \{/);
  assert.match(css, /\.all-project-summary-status::details-content \{/);
  assert.match(css, /\.all-project-summary-task \{ display: grid;/);
  assert.match(css, /\.all-project-plan-empty \{[^}]*min-height: 166px;/);
  assert.match(logo, /<g fill="#fff">/);
  assert.doesNotMatch(logo, /<rect/);
});

test("removes starter preview and keeps API credentials server-side", async () => {
  const [page, route, devSummaryRoute, clickUpRoute, devClickUpRoute, devDashboard, devSummary, devReport, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/summarize/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/summarize/dev/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/clickup/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/clickup/dev/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/dev-master-dashboard.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/dev-filter-summary.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/dev-report.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
  assert.match(page, /fetch\("\/api\/summarize"/);
  assert.doesNotMatch(page, /GROQ_API_KEY|CLICKUP_API_TOKEN|api\.groq\.com|pk_[A-Za-z0-9_]+/);
  assert.match(route, /process\.env\.GROQ_API_KEY/);
  assert.match(devSummaryRoute, /process\.env\.GROQ_API_KEY/);
  assert.match(devSummaryRoute, /зөвхөн URGENT, HIGH, NORMAL ангиллыг харуулна/);
  assert.match(devDashboard, /<DevFilterSummary input=\{summaryInput\}/);
  assert.match(devSummary, /Үүсгэсэн таскуудын төрөл/);
  assert.match(devSummary, /Гүйцэтгэсэн таскуудын төлөв/);
  assert.match(devSummary, />ТАЙЛБАР</);
  assert.doesNotMatch(devSummary, />AI ТАЙЛБАР</);
  assert.match(clickUpRoute, /process\.env\.CLICKUP_API_TOKEN/);
  assert.match(clickUpRoute, /requestClickUp/);
  assert.match(clickUpRoute, /readClickUpTaskPages/);
  assert.match(clickUpRoute, /getCompletedSubtasks\(token\)/);
  assert.match(clickUpRoute, /\/list\/\$\{CX_DEV_TEAM_LIST_ID\}\/task/);
  assert.doesNotMatch(clickUpRoute, /getCompletedSubtasks\(parent\.id/);
  assert.match(devClickUpRoute, /process\.env\.CLICKUP_API_TOKEN/);
  assert.match(devClickUpRoute, /B2C Master/);
  assert.match(devClickUpRoute, /include_timl/);
  assert.match(devClickUpRoute, /resolveSprintAssignments/);
  assert.match(devClickUpRoute, /scopeDevReportTasks/);
  assert.match(devClickUpRoute, /custom_item_id/);
  assert.match(devClickUpRoute, /\/custom_item/);
  assert.match(devClickUpRoute, /task\.tags/);
  assert.match(devClickUpRoute, /refresh === "tasks" && snapshot\?\.schemaVersion === SNAPSHOT_VERSION/);
  assert.match(devClickUpRoute, /const taskResult = await getListTasks\(snapshotList\.id/);
  assert.match(devDashboard, /clickUpReportLoader\.load\("\/api\/clickup\/dev"/);
  assert.match(devDashboard, /refreshPath: "\/api\/clickup\/dev\?refresh=tasks"/);
  assert.match(devDashboard, /let refreshSprints = false/);
  assert.match(devDashboard, /\/api\/clickup\/dev\?refresh=recent-sprints/);
  assert.match(devDashboard, /sprintId/);
  assert.match(devReport, /DEV_REPORT_START_YEAR = 2025/);
  assert.match(devReport, /DEV_REPORT_END_YEAR = 2026/);
  assert.match(devReport, /scopeDevReportTasks/);
  assert.match(devReport, /Ariunbileg Garam-Ayush/);
  assert.match(devReport, /Ulziibayar S/);
  assert.match(devReport, /maralmaa/);
  assert.match(devReport, /Erdenejargal/);
  assert.match(devReport, /Yesugen/);
  assert.match(devReport, /parentName\.split\("\|"\)\[0\]/);
  assert.match(devDashboard, /downloadAllDevData/);
  assert.match(devDashboard, /dev-change-scroll/);
  assert.doesNotMatch(devDashboard, /changes\.slice\(/);
  assert.doesNotMatch(devDashboard, /DEV_REPORT_DATA|dev-topbar/);
  assert.match(route, /reasoning_effort: "none"/);
  assert.match(layout, /openGraph/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  assert.doesNotMatch(packageJson, /site-creator-vinext-starter/);
});

test("renders the Customer file overview, sites and payment pages", async () => {
  const [overview, sites, filtered, payments] = await Promise.all([
    render("/customer-file"), render("/customer-file/sites"), render("/customer-file/sites?specialist=%D0%9C%D0%B8%D1%88%D1%8D%D1%8D%D0%BB"), render("/customer-file/payments?provider=wallet%3Atoki"),
  ]);
  for (const response of [overview, sites, filtered, payments]) assert.equal(response.status, 200);
  const [overviewHtml, sitesHtml, filteredHtml, paymentsHtml] = await Promise.all([overview.text(), sites.text(), filtered.text(), payments.text()]);

  assert.match(overviewHtml, /<h1>Customer file<span>\.<\/span><\/h1>/);
  assert.match(overviewHtml, /class="customer-tabs"[\s\S]*?href="\/customer-file"[^>]*aria-current="page"[^>]*>Тойм<\/a>/);
  assert.match(overviewHtml, /class="sidebar-section active"[^>]*><a href="\/customer-file"/);
  assert.match(overviewHtml, /Төлөвийн бүтэц/);
  assert.match(overviewHtml, /class="customer-donut"/);
  assert.match(overviewHtml, /class="customer-portfolio-stack"/);
  assert.match(overviewHtml, /href="\/customer-file\/sites\?status=Active"/);
  assert.doesNotMatch(overviewHtml, /customer-table/);

  assert.match(sitesHtml, /href="\/customer-file\/sites"[^>]*aria-current="page"[^>]*>Сайтууд<\/a>/);
  assert.doesNotMatch(sitesHtml, /href="\/customer-file\/sites\/new"/, "no database in tests, so the add button is hidden");
  assert.equal((sitesHtml.match(/class="customer-row"/g) ?? []).length, 15);
  assert.match(sitesHtml, /118(?:<!-- -->)? сайт/);
  assert.match(filteredHtml, /34(?:<!-- -->)? сайт/);
  assert.match(filteredHtml, /Хариуцагч(?:<!-- -->)?:<\/span><b>Мишээл<\/b>/);
  assert.doesNotMatch(filteredHtml, />118(?:<!-- -->)? сайт</);

  assert.match(paymentsHtml, /Төлбөрийн хэрэгсэл<span>\.<\/span>/);
  assert.match(paymentsHtml, /Ангилал сонгох/);
  assert.match(paymentsHtml, /<h2 id="customer-payment-sites-title">Toki(?:<!-- -->)? · /);
  assert.match(paymentsHtml, /class="customer-donut"|Цахим хэтэвч/);
});

test("renders the add-site form and a not-found state for unknown edit ids", async () => {
  const [created, missing] = await Promise.all([render("/customer-file/sites/new?domain=shop.mn"), render("/customer-file/sites/edit?id=d%3Anope.mn")]);
  assert.equal(created.status, 200);
  const html = await created.text();
  assert.match(html, /<h1>Шинэ сайт<span>\.<\/span><\/h1>/);
  assert.match(html, /value="shop\.mn"/);
  assert.match(html, /Өгөгдлийн сан холбогдоогүй байна/);
  assert.match(html, /Үндсэн мэдээлэл[\s\S]*Төлөв ба багц[\s\S]*Хариуцагч ба идэвх[\s\S]*Төлбөрийн хэрэгсэл[\s\S]*Google Analytics/);
  assert.match(await missing.text(), /Сайт олдсонгүй/);
});

test("renders the Үнийн санал tab, the new-quote form and a not-found state", async () => {
  const [list, filtered, created, missing] = await Promise.all([render("/customer-file/quotes"), render("/customer-file/quotes?status=approved"), render("/customer-file/quotes/new"), render("/customer-file/quotes/view?id=nope")]);
  for (const response of [list, filtered, created, missing]) assert.equal(response.status, 200);
  const [listHtml, filteredHtml, createdHtml, missingHtml] = await Promise.all([list.text(), filtered.text(), created.text(), missing.text()]);
  assert.match(listHtml, /<h1>Үнийн санал<span>\.<\/span><\/h1>/);
  assert.match(listHtml, /href="\/customer-file\/quotes"[^>]*aria-current="page"[^>]*>Үнийн санал<\/a>/);
  assert.equal((listHtml.match(/class="customer-quote-row /g) ?? []).length, 33);
  assert.match(listHtml, /2026 оны 10-р сар/);
  assert.doesNotMatch(listHtml, /href="\/customer-file\/quotes\/new"/, "no database in tests, so the add button is hidden");
  assert.equal((filteredHtml.match(/class="customer-quote-row approved"/g) ?? []).length, 11);
  assert.match(filteredHtml, /23,707,360₮/);
  assert.match(createdHtml, /<h1>Шинэ үнийн санал<span>\.<\/span><\/h1>/);
  assert.match(createdHtml, /CC26-36/);
  assert.match(createdHtml, /Front-end development[\s\S]*ЕРӨНХИЙ МЭДЭЭЛЭЛ/);
  assert.match(missingHtml, /Үнийн санал олдсонгүй/);
});
