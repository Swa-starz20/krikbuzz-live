import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, CircleUserRound, Clock3, Crosshair, LogOut,
  MessageCircle, Radio, Send, Sparkles, Trophy, X, Zap,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import type { Session } from "../shared/auth";
import {
  bowlerIndex, currentInnings, overNumber, oversText, requiredRate, runRate, teams,
  type Ball, type MatchState,
} from "../shared/cricket";
import { deliveryFact } from "../shared/commentary";
import type { InningsSummary } from "../shared/innings-summary";
import { VoiceQuestion } from "./voice-question";
import { WicketAlerts } from "./wicket-alerts";
import { buckets, canPredict, type Bucket } from "../shared/predictions";
import { api, savedSession, saveSession, useLiveMatch, type Connection, type Leader, type Match, type Message } from "./live";

type View = "match" | "predict" | "chat" | "ask";
const route = "/api/matches/demo";
const views = [
  { id: "match", label: "Match", icon: Activity },
  { id: "predict", label: "Predictions", icon: Crosshair },
  { id: "chat", label: "Fan chat", icon: MessageCircle },
  { id: "ask", label: "Ask the match", icon: Sparkles },
] as const;

function TeamMark({ index, small = false }: { index: number; small?: boolean }) {
  const side = teams[index === 0 ? 0 : 1];
  return <span className={`team-mark team-${index}${small ? " small" : ""}`} aria-hidden="true">
    {index === 0 ? <Zap size={small ? 17 : 24} strokeWidth={2.6} /> : <Crosshair size={small ? 17 : 24} strokeWidth={2.4} />}
    {!small && <span>{side.id}</span>}
  </span>;
}

function deliveryTreatment(ball: Ball) {
  if (ball.kind === "wicket") return "wicket";
  if (ball.kind === "legal" && ball.batterRuns === 4) return "four";
  if (ball.kind === "legal" && ball.batterRuns === 6) return "six";
  return ball.extras ? "extra" : "";
}

function Outcome({ ball }: { ball: Ball }) {
  const label = ball.kind === "wicket" ? "W" : ball.kind === "wide" ? "Wd" : ball.kind === "no-ball" ? "Nb"
    : ball.kind === "bye" ? "B" : ball.kind === "leg-bye" ? "Lb" : ball.runs || "•";
  const tone = deliveryTreatment(ball);
  return <span className={`outcome ${tone}`} title={deliveryFact(ball)}>{label}</span>;
}

function Panel({ icon, title, action, children, extra = "" }: {
  icon: ReactNode; title: string; action?: ReactNode; children: ReactNode; extra?: string;
}) {
  return <section className={`panel ${extra}`}>
    <div className="panel-heading"><h2><span className="section-icon">{icon}</span>{title}</h2>{action}</div>
    {children}
  </section>;
}

function Hero({ match, status }: { match: Match; status: Connection }) {
  const state = match.state;
  const inning = currentInnings(state);
  const opening = state.innings[0];
  const target = inning.number === 2 ? opening.runs + 1 : null;
  const currentRate = runRate(inning.runs, inning.legalBalls).toFixed(2);
  const needed = target === null ? null : requiredRate(target, inning.runs, inning.legalBalls);
  const remaining = target === null ? null : Math.max(0, target - inning.runs);
  const recent = match.recentBalls.filter((ball) => ball.cycle === state.cycle).slice(-8);
  const latest = recent.at(-1);

  return <section className="hero" aria-label="Live scoreboard">
    <div className="hero-main">
      <div className="match-flags">
        <span className={`signal ${status}`} role="status"><i />{status === "live" ? "Live" : status === "offline" ? "Offline" : "Reconnecting"}</span>
        <span>T20</span><span className="flag-dot">·</span><span>Demo match {state.cycle}</span>
      </div>
      <h1><span>{teams[0].name}</span><span className="versus"> vs </span><span>{teams[1].name}</span></h1>
      <div className="hero-score">
        <TeamMark index={inning.battingTeam} />
        <div><div className="score-team">{teams[inning.battingTeam].name}</div>
          <div className="score-number">{inning.runs}<span className="score-divider">/</span><span className="score-wickets">{inning.wickets}</span></div>
        </div>
        <div className="hero-overs"><strong>{oversText(inning.legalBalls)}</strong><span>overs</span></div>
      </div>
      <p className="match-note">{state.result ?? (inning.complete
        ? "Innings break"
        : target === null ? "First innings" : `Need ${remaining} from ${120 - inning.legalBalls} balls`)}</p>
      <div className="stats">
        <div><span>Run rate</span><strong>{currentRate}</strong></div>
        <div><span>{target === null ? "Innings" : "Target"}</span><strong>{target ?? "1 of 2"}</strong></div>
        {target !== null && <div><span>Required rate</span><strong>{needed?.toFixed(2) ?? "—"}</strong></div>}
      </div>
    </div>
    <div className="hero-bottom">
      <div className="recent-strip"><span>Recent balls</span><div>{recent.length ? recent.map((ball) => <Outcome key={ball.seq} ball={ball} />) : <small>Waiting for the first delivery</small>}</div></div>
      {latest && <span className="updated"><Clock3 size={13} />{status === "live" ? "Updated" : "Last updated"} {new Date(latest.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
    </div>
  </section>;
}

function AtCrease({ state }: { state: MatchState }) {
  const inning = currentInnings(state);
  const batting = teams[inning.battingTeam];
  const bowling = teams[inning.battingTeam === 0 ? 1 : 0];
  const bowler = bowlerIndex(inning.legalBalls);
  return <div className="crease" aria-label="Players at the crease">
    {[inning.striker, inning.nonStriker].map((index, i) => {
      const stat = inning.batters[index]!;
      return <div key={i}><span>{i === 0 ? "On strike" : "Non-striker"}</span><strong>{batting.players[index]}</strong><small>{stat.runs} runs · {stat.balls} balls</small></div>;
    })}
    <div><span className="bowling-label">Bowling</span><strong>{bowling.players[bowler]}</strong><small>{inning.bowlers[bowler]!.wickets}/{inning.bowlers[bowler]!.runs} · {oversText(inning.bowlers[bowler]!.legalBalls)} ov</small></div>
  </div>;
}

function Scorecard({ state }: { state: MatchState }) {
  const [selected, setSelected] = useState<number | null>(null);
  const inning = state.innings.find(({ number }) => number === selected) ?? currentInnings(state);
  return <div className="scorecard">
    <div className="innings-switch">{state.innings.map((item) => <button key={item.number} className={item.number === inning.number ? "chosen" : ""} onClick={() => setSelected(item.number)}>{teams[item.battingTeam].id} · Innings {item.number}</button>)}</div>
    <table><caption>Batting</caption><thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th></tr></thead>
      <tbody>{inning.batters.map((stat, index) => <tr key={index}><th scope="row">{teams[inning.battingTeam].players[index]}{stat.out ? <small>out</small> : null}</th>
        <td>{stat.runs}</td><td>{stat.balls}</td><td>{stat.fours}</td><td>{stat.sixes}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row">Extras</th><td colSpan={4}>{inning.extras}</td></tr></tfoot>
    </table>
    <table><caption>Bowling</caption><thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">R</th><th scope="col">W</th></tr></thead>
      <tbody>{inning.bowlers.map((stat, index) => (stat.legalBalls || stat.runs || stat.wickets) ? <tr key={index}><th scope="row">{teams[inning.battingTeam === 0 ? 1 : 0].players[index]}</th>
        <td>{oversText(stat.legalBalls)}</td><td>{stat.runs}</td><td>{stat.wickets}</td></tr> : null)}</tbody>
    </table>
  </div>;
}

function CommentaryPanel({ match }: { match: Match }) {
  const [tab, setTab] = useState("feed");
  const [summaries, setSummaries] = useState<InningsSummary[] | null>(null);
  const [summaryError, setSummaryError] = useState(false);
  useEffect(() => {
    if (tab !== "highlights") return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      void api<{ summaries: InningsSummary[] }>(route + "/summaries").then(({ summaries: items }) => {
        if (active) { setSummaries(items); setSummaryError(false); }
      }).catch(() => { if (active) setSummaryError(true); });
    };
    refresh();
    const timer = setInterval(refresh, 45_000);
    return () => { active = false; clearInterval(timer); };
  }, [tab, match.state.cycle]);
  const commentary = new Map(match.commentary.map((item) => [item.seq, item]));
  const balls = match.recentBalls.filter((ball) => ball.cycle === match.state.cycle).slice(-18).reverse();
  return <Panel icon={<Activity size={19} />} title="Match centre" extra="feed-panel">
    <div className="tabs" aria-label="Match view">
      <button aria-pressed={tab === "feed"} onClick={() => setTab("feed")}>Ball by ball</button>
      <button aria-pressed={tab === "scorecard"} onClick={() => setTab("scorecard")}>Scorecard</button>
      <button aria-pressed={tab === "highlights"} onClick={() => setTab("highlights")}>Highlights</button>
    </div>
    {tab === "scorecard" ? <Scorecard state={match.state} /> : tab === "highlights" ? (
      <div className="scorecard">
        {summaryError && <p className="form-note error" role="status">Highlights could not be refreshed. Try again when online.</p>}
        {!summaries?.length && !summaryError && <p className="empty" role="status">{summaries ? "Highlights appear after an innings finishes." : "Loading innings highlights…"}</p>}
        {summaries?.map((item) => <article className="innings-highlight" key={item.seq}>
          <h3>{item.team} · Match {item.cycle} · Innings {item.innings}</h3>
          {item.status === "ready" ? <ol>{item.highlights.map((detail) => <li key={detail}>{detail}</li>)}</ol>
            : <p role="status">{item.status === "pending" ? "AI highlights are being prepared." : "AI highlights unavailable for this innings."}</p>}
        </article>)}
      </div>
    ) : <div className="feed">
      {!balls.length && <p className="empty">Waiting for the first delivery.</p>}
      {balls.map((ball) => {
        const copy = commentary.get(ball.seq);
        const tone = deliveryTreatment(ball);
        const event = tone === "wicket" ? "Wicket" : tone === "four" ? "Four" : tone === "six" ? "Six" : null;
        return <article key={ball.seq} className={`delivery ${tone}`}>
          <span className="ball-number">{ball.over - 1}.{ball.ball}</span><Outcome ball={ball} />
          <div><strong>{event && <span className="delivery-event">{event}</span>}{ball.bowler} to {ball.batter}</strong><p>{copy?.text ?? deliveryFact(ball)}</p>
            <small className={copy?.status === "ai" ? "ai-source" : ""}>{copy?.status === "ai" ? "AI commentary" : copy?.status === "unavailable" ? "Ball facts · AI unavailable" : "Ball facts · AI pending"}</small>
          </div>
          <span className="ball-score">{ball.score}/{ball.wickets}</span>
        </article>;
      })}
    </div>}
  </Panel>;
}

function PredictionPanel({ match, session, openAuth }: { match: Match; session: Session | null; openAuth: () => void }) {
  const [selected, setSelected] = useState<Bucket>("6-10");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [submitted, setSubmitted] = useState("");
  const inning = currentInnings(match.state);
  let over = overNumber(inning.legalBalls) + (inning.overDeliveries > 0 ? 1 : 0);
  let number: number = inning.number;
  if ((inning.complete || over > 20) && number === 1) { over = 1; number = 2; }
  const allowed = canPredict(match.state, number, over);
  const key = `${match.state.cycle}/${number}/${over}`;
  async function submit() {
    if (!session) { openAuth(); return; }
    setNotice("");
    setPending(true);
    try {
      await api(route + "/predictions", { innings: number, over, bucket: selected, cycle: match.state.cycle }, session.token);
      setSubmitted(key);
      setNotice(`Prediction saved for over ${over}.`);
    } catch (error) { setNotice((error as Error).message); }
    finally { setPending(false); }
  }
  return <Panel icon={<Crosshair size={19} />} title="Over prediction" extra="prediction-panel">
    <div className="prediction-body">
      <div className="prediction-meta"><span>{allowed ? `Innings ${number} · Over ${over}` : "Predictions closed"}</span><span className={allowed ? "open-chip" : "closed-chip"}>{allowed ? "Open" : "Locked"}</span></div>
      <h3>How many runs in the next over?</h3>
      <div className="buckets">{buckets.map((bucket) => <button key={bucket} type="button" aria-pressed={selected === bucket} onClick={() => setSelected(bucket)}><strong>{bucket}</strong><span>runs</span></button>)}</div>
      <button className="button primary full" disabled={!allowed || pending || submitted === key} onClick={() => void submit()}>
        {pending ? "Saving…" : submitted === key ? "Prediction saved" : "Lock in prediction"}<ArrowRight size={16} />
      </button>
      {notice && <p className="form-note" role="status">{notice}</p>}
    </div>
  </Panel>;
}

function Leaderboard({ leaders }: { leaders: Leader[] }) {
  return <Panel icon={<Trophy size={18} />} title="Leaderboard">
    {leaders.length ? <ol className="leaders">{leaders.slice(0, 8).map((row) =>
      <li key={row.userId}><span className="rank">{row.rank}</span><span className="leader-name">{row.name}</span><strong>{row.points} <small>pts</small></strong></li>)}</ol>
      : <p className="empty">The leaderboard updates after the first prediction settles.</p>}
  </Panel>;
}

function ChatPanel({ session, messages, openAuth }: { session: Session | null; messages: Message[]; openAuth: () => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) { openAuth(); return; }
    if (!text.trim()) return;
    setPending(true);
    setError("");
    try { await api(route + "/chat", { text }, session.token); setText(""); }
    catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }
  return <Panel icon={<MessageCircle size={18} />} title="Fan chat">
    <div className="chat-list" aria-label="Recent chat messages">
      {!messages.length && <p className="empty">Start the conversation with a match reaction.</p>}
      {messages.slice(-22).map((message) => <article className="chat-row" key={message.id}><span className="avatar">{message.name[0]?.toUpperCase()}</span>
        <div><strong>{message.name}</strong><p>{message.text}</p></div>
      </article>)}
    </div>
    <form className="pane-form" onSubmit={(event) => void submit(event)}>
      <label htmlFor="chat-text">Your message</label>
      <div className="form-line"><input id="chat-text" maxLength={360} value={text} placeholder="Share a match reaction" onChange={(event) => setText(event.target.value)} />
        <button className="button primary icon-only" aria-label="Send message" disabled={pending || !text.trim()}><Send size={17} /></button></div>
      {error && <p className="form-note error" role="alert">{error}</p>}
    </form>
  </Panel>;
}

function AskPanel() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function ask(value: string) {
    if (!value.trim() || pending) return;
    setQuestion(value);
    setPending(true);
    setAnswer("");
    setError("");
    try { setAnswer((await api<{ answer: string }>(route + "/ask", { question: value })).answer); }
    catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }
  return <Panel icon={<Sparkles size={18} />} title="Ask the match">
    <div className="ask-content">
      <div className="suggestions">{["What is the current score?", "Who has scored the most runs?", "What is the required run rate?"].map((suggestion) => <button key={suggestion} onClick={() => void ask(suggestion)} disabled={pending}>{suggestion}<ArrowUpRight size={14} /></button>)}</div>
      {(answer || pending) && <p className="answer" role="status">{pending ? "Checking the scorecard…" : answer}</p>}
    </div>
    <form className="pane-form" onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
      <label htmlFor="question">Your question</label>
      <div className="form-line"><input id="question" maxLength={240} value={question} placeholder="Ask about the match" onChange={(event) => setQuestion(event.target.value)} />
        <button className="button primary icon-only" aria-label="Ask question" disabled={pending || !question.trim()}><ArrowRight size={17} /></button></div>
      <VoiceQuestion disabled={pending} onTranscript={setQuestion} />
      {error && <p className="form-note error" role="alert">{error}</p>}
    </form>
  </Panel>;
}

function AuthDialog({ close, authenticated }: { close: () => void; authenticated: (value: Session) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { email: form.get("email"), password: form.get("password"), ...(signup ? { name: form.get("name") } : {}) };
    setBusy(true);
    setError("");
    try { authenticated(await api<Session>(`/api/auth/${signup ? "signup" : "login"}`, payload)); close(); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return <dialog ref={ref} onClose={close} aria-labelledby="auth-title">
    <div className="dialog-title"><h2 id="auth-title">{signup ? "Create an account" : "Sign in"}</h2><button className="icon-only" aria-label="Close sign-in" onClick={close}><X size={20} /></button></div>
    <form onSubmit={(event) => void submit(event)}>
      {signup && <label>Name<input name="name" autoComplete="nickname" required maxLength={64} /></label>}
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={8} autoComplete={signup ? "new-password" : "current-password"} /></label>
      {error && <p className="form-note error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : "Sign in"}<ArrowRight size={16} /></button>
    </form>
    <button className="switch-auth" onClick={() => { setSignup(!signup); setError(""); }}>{signup ? "Already a fan? Sign in" : "New here? Create an account"}</button>
  </dialog>;
}

function App() {
  const [view, setView] = useState<View>("match");
  const [session, setSession] = useState(savedSession);
  const [auth, setAuth] = useState(false);
  const { match, status, leaders, messages, problem } = useLiveMatch();
  const side = useRef<HTMLElement>(null);
  const select = (next: View) => {
    setView(next);
    if (next !== "match" && window.matchMedia("(max-width: 760px)").matches) {
      requestAnimationFrame(() => side.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };
  const openAuth = () => setAuth(true);
  return <>
    <header className="site-header"><div className="container header-inner">
      <a className="brand" href="/" aria-label="Krikbuzz Live home"><span className="brand-mark"><Activity size={22} strokeWidth={2.8} /></span>Krikbuzz<span className="brand-live">Live</span></a>
      <nav aria-label="Match sections">{views.map(({ id, label, icon: Icon }) =>
        <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => select(id)}><Icon size={15} />{label}</button>)}</nav>
      {session ? <button className="button subtle account" onClick={() => { saveSession(null); setSession(null); }} aria-label="Sign out"><LogOut size={16} /><span>{session.user.name}</span></button>
        : <button className="button subtle" onClick={openAuth}><CircleUserRound size={16} />Sign in</button>}
    </div></header>
    <main className="container page">
      {!match ? <div className="loading" role="status"><Radio size={24} /><h1>{status === "offline" ? "You’re offline" : "Connecting to the match"}</h1>{problem && <p>{problem}</p>}</div>
        : <>
          <Hero match={match} status={status} />
          <AtCrease state={match.state} />
          <div className={`workspace-grid view-${view}`}>
            <CommentaryPanel match={match} />
            <aside className="sidebar" ref={side}>
              {view === "chat" ? <ChatPanel session={session} messages={messages} openAuth={openAuth} />
                : view === "ask" ? <AskPanel />
                  : <PredictionPanel match={match} session={session} openAuth={openAuth} />}
              <Leaderboard leaders={leaders} />
              <Panel icon={<Bell size={18} />} title="Wicket alerts"><WicketAlerts session={session} openAuth={openAuth} /></Panel>
            </aside>
          </div>
        </>}
    </main>
    {auth && <AuthDialog close={() => setAuth(false)} authenticated={(value) => { saveSession(value); setSession(value); }} />}
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => { void navigator.serviceWorker.register("/sw.js").catch(() => {}); });
}
