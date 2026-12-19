import { useEffect, useMemo, useState } from "react";

// Where the backend is: config.json (written at deployment), or the address given at build time.
async function apiUrl() {
  try {
    const r = await fetch("/config.json");
    if (r.ok) { const c = await r.json(); if (c.api_url) return c.api_url; }
  } catch (e) { /* no config: use the build-time address */ }
  return import.meta.env.VITE_API_URL || "";
}

// The backend first; the snapshot written at release when the backend is asleep or not deployed.
async function load() {
  const API = await apiUrl();
  if (API) {
    try {
      const r = await fetch(`${API}/api/product`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return { data: await r.json(), source: "live" };
    } catch (e) { /* fall through to the snapshot */ }
  }
  const r = await fetch("/product.json");
  return { data: await r.json(), source: "snapshot" };
}

const TONES = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  white: "bg-white/15 text-white ring-white/30",
};

function Pill({ children, tone = "slate" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {children}
    </span>
  );
}

function Card({ title, hint, children, id }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-6 py-4">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <div className="px-6 py-5">{children}</div>
    </section>
  );
}

function Stat({ label, value, sub, tone = "text-slate-900" }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-semibold tabular-nums ${tone}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

// Where a rule came from, in plain words.
function sourceOf(source = "") {
  if (source.startsWith("confirmed")) return { label: `confirmed by ${source.split(":")[1] || "the client"}`, tone: "green" };
  if (source.startsWith("change")) return { label: `change order ${source.split(":")[1] || ""}`, tone: "indigo" };
  if (source === "default") return { label: "decided by the harness", tone: "amber" };
  return { label: "from the order", tone: "slate" };
}

// A number of the mold: {value, unit, source}, or a bare value in older molds.
function figure(v) {
  const o = v && typeof v === "object" && !Array.isArray(v) && "value" in v ? v : { value: v };
  const raw = o.value;
  const unit = String(o.unit || "").toLowerCase();
  if (raw === null || raw === undefined || raw === "") return { text: "not set", note: "", source: o.source };
  if (unit === "cents" && typeof raw === "number") {
    return { text: (raw / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
             note: `${raw.toLocaleString()} cents`, source: o.source };
  }
  if (typeof raw === "number") return { text: raw.toLocaleString(), note: unit === "count" ? "" : unit, source: o.source };
  if (typeof raw === "boolean") return { text: raw ? "yes" : "no", note: "", source: o.source };
  if (typeof raw === "object") return { text: Array.isArray(raw) ? raw.join(", ") : JSON.stringify(raw), note: "", source: o.source };
  return { text: String(raw), note: unit === "text" ? "" : unit, source: o.source };
}

// refund_approval_limit_cents -> "Refund approval limit"
function nameOf(key) {
  const words = String(key).replace(/_(cents|days|percent|count|text)$/, "").replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function App() {
  const [state, setState] = useState({ data: null, source: "", error: "" });
  const [query, setQuery] = useState("");
  useEffect(() => {
    load().then((s) => { document.title = `${s.data.client}: product console`; setState({ ...s, error: "" }); })
      .catch((e) => setState({ data: null, source: "", error: String(e) }));
  }, []);
  const p = state.data;
  const rules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (p?.rules || []).filter((r) => !q || `${r.id} ${r.text} ${r.source}`.toLowerCase().includes(q));
  }, [p, query]);

  if (state.error) {
    return <div className="grid min-h-screen place-items-center p-10 text-red-700">Could not load the product: {state.error}</div>;
  }
  if (!p) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" />
      </div>
    );
  }

  const releases = p.releases || [];
  const live = releases[releases.length - 1];
  const allPassed = live && live.checks_passed === live.checks_total;
  const confirmed = p.rules.filter((r) => (r.source || "").startsWith("confirmed")).length;
  const act = p.activity || { total: 0, by_status: {}, recent: [] };
  const nav = [["activity", "Work handled"], ["rules", "Rules"], ["work", "Work"], ["numbers", "Numbers"], ["decisions", "Decisions"], ["releases", "Releases"]];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-800 text-white">
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-10">
          <div className="flex flex-wrap items-center gap-2">
            {live ? <Pill tone="white"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />live · v{live.version}</Pill>
                  : <Pill tone="white">not released yet</Pill>}
            <Pill tone="white">{state.source === "live" ? "data from the backend" : "data from the release snapshot"}</Pill>
          </div>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{p.client}</h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-indigo-100">{p.summary}</p>
          <p className="mt-5 font-mono text-xs text-indigo-300">{p.product_id} · mold v{p.mold_version}</p>
        </div>
      </header>

      <nav className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-5 py-2 text-sm">
          {nav.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-lg px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">{label}</a>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        <div className="-mt-0 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Rules" value={p.rules.length} sub={`${confirmed} confirmed by the client's people`} />
          <Stat label="Checks passed" value={live ? `${live.checks_passed}/${live.checks_total}` : "–"}
                sub="written by an examiner the builder never sees" tone={allPassed ? "text-emerald-600" : "text-amber-600"} />
          <Stat label="Planted bugs caught" value={live?.bugs_planted ? `${live.bugs_caught}/${live.bugs_planted}` : "–"}
                sub="bugs put in on purpose to test the checks" />
          <Stat label="Work handled" value={act.total} sub={p.storage === "database" ? "recorded in the product's database" : "no database connected"} />
        </div>

        {live?.known_gaps?.length > 0 && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-5">
            <p className="text-sm font-semibold text-amber-900">Known gaps in v{live.version}</p>
            <p className="mt-1 text-xs text-amber-800">Released above the pass threshold with these checks failing. They are listed so nobody has to find them.</p>
            <ul className="mt-3 space-y-1 text-sm text-amber-900">
              {live.known_gaps.map((g, i) => (
                <li key={i} className="flex gap-2"><span className="font-mono font-semibold">{g.rule}</span><span>the app {g.miss}</span></li>
              ))}
            </ul>
          </div>
        )}

        <Card id="activity" title="Work handled" hint={p.storage === "database" ? "from the product's own database" : "no database connected"}>
          {act.total === 0 ? (
            <p className="text-sm text-slate-500">No work recorded yet. Each ticket or event the software handles appears here.</p>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap gap-2">
                <Pill tone="indigo">{act.total} in total</Pill>
                {Object.entries(act.by_status).map(([k, n]) => (
                  <Pill key={k} tone={k === "handled" ? "green" : k === "deferred" ? "amber" : "slate"}>{n} {k}</Pill>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr><th className="pb-3">When</th><th className="pb-3">Work</th><th className="pb-3">Outcome</th><th className="pb-3">What was done</th><th className="pb-3">Version</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {act.recent.map((a, i) => (
                      <tr key={i} className="align-top">
                        <td className="whitespace-nowrap py-2.5 text-xs text-slate-500">{(a.at || "").replace("T", " ").slice(0, 19)}</td>
                        <td className="py-2.5"><span className="font-mono text-xs text-indigo-700">{a.kind}</span><br /><span className="text-xs text-slate-500">{a.subject}</span></td>
                        <td className="py-2.5"><Pill tone={a.status === "handled" ? "green" : a.status === "deferred" ? "amber" : "slate"}>{a.status}</Pill></td>
                        <td className="py-2.5 text-slate-700">{a.summary}</td>
                        <td className="py-2.5 text-xs text-slate-500">v{a.version}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>

        <Card id="rules" title="Rules the software follows" hint={`${rules.length} of ${p.rules.length} shown`}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the rules…"
                 className="mb-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
          <ul className="divide-y divide-slate-100">
            {rules.map((r) => {
              const s = sourceOf(r.source);
              return (
                <li key={r.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:gap-5">
                  <span className="h-fit w-12 shrink-0 rounded-lg bg-indigo-600 py-1 text-center font-mono text-xs font-semibold text-white">{r.id}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-relaxed text-slate-800">{r.text}</p>
                    <div className="mt-2"><Pill tone={s.tone}>{s.label}</Pill></div>
                  </div>
                </li>
              );
            })}
            {rules.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No rule matches “{query}”.</li>}
          </ul>
        </Card>

        {p.kinds?.length > 0 && (
          <Card id="work" title="Work that arrives" hint="what the software does with each kind">
            <ul className="space-y-4">
              {p.kinds.map((k) => (
                <li key={k.kind} className="rounded-xl bg-slate-50 p-4">
                  <p className="font-mono text-sm font-semibold text-indigo-700">{k.kind}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{k.work}</p>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card id="numbers" title="Numbers" hint="every figure the rules use">
            <dl className="divide-y divide-slate-100">
              {Object.entries(p.params || {}).map(([k, v]) => {
                const f = figure(v);
                const s = f.source ? sourceOf(f.source) : null;
                return (
                  <div key={k} className="grid grid-cols-1 gap-x-4 gap-y-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <dt className="min-w-0">
                      <p className="text-sm font-medium leading-snug text-slate-900">{nameOf(k)}</p>
                      <p className="mt-0.5 break-all font-mono text-[11px] leading-snug text-slate-400">{k}</p>
                      {s && <div className="mt-1.5"><Pill tone={s.tone}>{s.label}</Pill></div>}
                    </dt>
                    <dd className="min-w-0 sm:max-w-[14rem] sm:text-right">
                      <p className="break-words text-base font-semibold tabular-nums leading-snug text-slate-900">{f.text}</p>
                      {f.note && <p className="mt-0.5 text-xs text-slate-500">{f.note}</p>}
                    </dd>
                  </div>
                );
              })}
              {Object.keys(p.params || {}).length === 0 && <p className="py-2 text-sm text-slate-500">The rules use no numbers.</p>}
            </dl>
          </Card>
          <Card id="decisions" title="Decisions where nobody answered" hint="taken by the harness and marked as such">
            <ul className="space-y-4 text-sm">
              {p.defaults.map((d) => (
                <li key={d.id} className="border-l-2 border-amber-300 pl-4">
                  <p className="leading-relaxed text-slate-800">{d.decision}</p>
                  {d.reason && <p className="mt-1 text-xs leading-relaxed text-slate-500">{d.reason}</p>}
                </li>
              ))}
              {p.defaults.length === 0 && <li className="text-slate-500">None: every rule was confirmed.</li>}
            </ul>
          </Card>
        </div>

        <Card id="releases" title="Releases" hint="a version goes live only through the gate">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="pb-3">Version</th><th className="pb-3">Gate</th><th className="pb-3">Planted bugs</th><th className="pb-3">Commit</th><th className="pb-3">Run</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...releases].reverse().map((r) => (
                  <tr key={r.version}>
                    <td className="py-3 font-semibold text-slate-900">v{r.version}{r === live && <span className="ml-2"><Pill tone="green">live</Pill></span>}</td>
                    <td><Pill tone={r.checks_passed === r.checks_total ? "green" : "amber"}>{r.checks_passed} of {r.checks_total} checks</Pill></td>
                    <td className="tabular-nums">{r.bugs_planted ? `${r.bugs_caught} of ${r.bugs_planted} caught` : "not run"}</td>
                    <td className="font-mono text-xs text-slate-600">{(r.commit || "").slice(0, 10)}</td>
                    <td className="text-xs text-slate-500">{r.run_id}</td>
                  </tr>
                ))}
                {releases.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">No release yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-5 py-6 text-xs text-slate-500">
          Built, checked and released by the Verified Delivery Harness. The software's work runs inside the harness; this page shows what it was built to do.
        </div>
      </footer>
    </div>
  );
}
