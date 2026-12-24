import { useEffect, useRef, useState } from "react";
import type { Session } from "../shared/auth";
import { applyDelivery, newMatch, type Ball, type MatchState, type Outcome } from "../shared/cricket";
import type { Commentary } from "../shared/commentary";

export type Message = { id: number; userId: string; name: string; text: string; createdAt: number };
export type Leader = { rank: number; userId: string; name: string; points: number; exact: number; settled: number };
export type Match = {
  id: string; seq: number; state: MatchState; recentBalls: Ball[]; commentary: Commentary[];
};
export type Connection = "connecting" | "live" | "reconnecting" | "offline";

const matchCache = "krikbuzz:last-match:v1";
const sessionCache = "krikbuzz:session:v1";
const apiRoot = "/api/matches/demo";

function readStored<T>(storage: Storage, key: string): T | null {
  try { return JSON.parse(storage.getItem(key) ?? "null") as T | null; } catch { return null; }
}

export function savedSession() {
  return readStored<Session>(sessionStorage, sessionCache);
}

export function saveSession(value: Session | null) {
  if (value) sessionStorage.setItem(sessionCache, JSON.stringify(value));
  else sessionStorage.removeItem(sessionCache);
}

export async function api<T>(path: string, data?: unknown, token?: string): Promise<T> {
  const response = await fetch(path, {
    method: data === undefined ? "GET" : "POST",
    headers: {
      ...(data === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(15_000),
  });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Request unavailable. Try again.");
  return payload;
}

function addBall(previous: Match, ball: Ball): Match {
  const state = ball.cycle === previous.state.cycle
    ? structuredClone(previous.state)
    : newMatch(ball.cycle, ball.seq);
  const outcome: Outcome = {
    kind: ball.kind,
    runs: ball.kind === "wide" ? ball.extras - 1
      : ball.kind === "bye" || ball.kind === "leg-bye" ? ball.extras : ball.batterRuns,
  };
  applyDelivery(state, outcome, ball.seq, ball.createdAt);
  return { ...previous, seq: ball.seq, state, recentBalls: [...previous.recentBalls, ball].slice(-42) };
}

function mergeCommentary(previous: Commentary[], updates: Commentary[]) {
  const entries = new Map([...previous, ...updates].map((item) => [item.seq, item]));
  return Array.from(entries.values()).sort((a, b) => a.seq - b.seq).slice(-200);
}

type Event =
  | Ball
  | { type: "chat"; message: Message }
  | { type: "leaderboard"; leaderboard: Leader[] }
  | { type: "commentary"; updates: Commentary[] };

export function useLiveMatch() {
  const [match, setMatch] = useState(() => readStored<Match>(localStorage, matchCache));
  const current = useRef(match);
  const [status, setStatus] = useState<Connection>(navigator.onLine ? "connecting" : "offline");
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let connecting = false;

    const updateMatch = (value: Match) => {
      if (disposed) return;
      current.current = value;
      setMatch(value);
      try { localStorage.setItem(matchCache, JSON.stringify(value)); } catch { /* Offline cache is optional. */ }
    };

    const reconnect = () => {
      if (disposed || retry || !navigator.onLine) return;
      setStatus("reconnecting");
      const delay = Math.min(15_000, 450 * 2 ** Math.min(failures++, 6));
      retry = setTimeout(() => {
        retry = undefined;
        void connect();
      }, delay);
    };

    const refreshPanels = () => {
      void api<{ leaderboard: Leader[] }>(apiRoot + "/leaderboard")
        .then(({ leaderboard }) => { if (!disposed) setLeaders(leaderboard); }).catch(() => {});
      void api<{ messages: Message[] }>(apiRoot + "/chat").then(({ messages: history }) => {
        if (!disposed) setMessages((old) => Array.from(new Map(
          [...history, ...old].map((message) => [message.id, message]),
        ).values()).sort((a, b) => a.id - b.id).slice(-60));
      }).catch(() => {});
      void api<{ commentary: Commentary[] }>(apiRoot + "/commentary").then(({ commentary }) => {
        if (current.current && !disposed) updateMatch({
          ...current.current, commentary: mergeCommentary(current.current.commentary, commentary),
        });
      }).catch(() => {});
    };

    async function connect() {
      if (disposed || connecting || !navigator.onLine) return;
      connecting = true;
      try {
        if (!current.current || failures === 0) updateMatch(await api<Match>(apiRoot));
        if (disposed || !current.current || !navigator.onLine) return;
        const url = new URL("/ws", window.location.href);
        url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
        url.searchParams.set("matchId", "demo");
        url.searchParams.set("since", String(current.current.seq));
        const link = new WebSocket(url);
        socket = link;
        link.addEventListener("open", () => {
          if (disposed || socket !== link) return;
          failures = 0;
          setStatus("live");
          setProblem("");
          refreshPanels();
        });
        link.addEventListener("message", ({ data }) => {
          if (disposed || socket !== link || !current.current) return;
          const event = JSON.parse(data) as Event;
          if (event.type === "ball") {
            if (event.seq <= current.current.seq) return;
            if (event.seq !== current.current.seq + 1) { link.close(); return; }
            updateMatch(addBall(current.current, event));
          } else if (event.type === "leaderboard") setLeaders(event.leaderboard);
          else if (event.type === "chat") {
            setMessages((old) => old.some(({ id }) => id === event.message.id)
              ? old : [...old, event.message].slice(-60));
          } else if (event.type === "commentary") {
            updateMatch({ ...current.current, commentary: mergeCommentary(current.current.commentary, event.updates) });
          }
        });
        link.addEventListener("close", () => {
          if (socket !== link) return;
          socket = null;
          reconnect();
        });
      } catch (error) {
        if (!disposed) setProblem((error as Error).message);
        reconnect();
      } finally {
        connecting = false;
      }
    }

    const offline = () => {
      setStatus("offline");
      if (retry) { clearTimeout(retry); retry = undefined; }
      const link = socket;
      socket = null;
      link?.close();
    };
    const online = () => {
      setStatus("reconnecting");
      failures = Math.max(1, failures);
      void connect();
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    void connect();
    return () => {
      disposed = true;
      if (retry) clearTimeout(retry);
      socket?.close();
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);

  return { match, status, leaders, messages, problem };
}
