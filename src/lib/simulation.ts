// Teddy Capital — BTC Futures Trading Engine
// Signals derived from biosensor collar data

export type TeddyState =
  | "DEEP_SLEEP"
  | "RESTING"
  | "ALERT"
  | "EXCITED"
  | "ZOOMIES"
  | "BARKING"
  | "EATING"
  | "STARING_AT_WALL";

export interface BioFrame {
  timestamp: number;
  hr_bpm: number;
  hrv_sdnn: number;
  accel_rms: number;
  gyro_mag: number;
  bark: boolean;
  temp_c: number;
  state: TeddyState;
}

export interface FuturesTrade {
  id: string;
  timestamp: number;
  state: TeddyState;
  side: "LONG" | "SHORT" | "CLOSE_LONG" | "CLOSE_SHORT";
  asset: "BTC-PERP";
  size: number;          // BTC size
  notional: number;      // USD notional
  leverage: number;
  entryPrice: number;
  liqPrice: number;
  pnlUsd?: number;
  pnlPct?: number;
  txHash: string;
  tweet: string;
  venue: "Hyperliquid";
}

export interface OpenPosition {
  side: "LONG" | "SHORT";
  size: number;
  entryPrice: number;
  liqPrice: number;
  leverage: number;
  notional: number;
  unrealizedPnl: number;
  unrealizedPct: number;
  openedAt: number;
}

// ── BTC price simulation ──────────────────────────────────────────────────────
let _btcPrice = 83_420 + (Math.random() - 0.5) * 2000;
export function getBtcPrice(): number { return _btcPrice; }
export function tickBtcPrice(): number {
  _btcPrice += (Math.random() - 0.5) * 180;
  _btcPrice = Math.max(70_000, Math.min(100_000, _btcPrice));
  return _btcPrice;
}

// ── State transitions ─────────────────────────────────────────────────────────
export function getCurrentState(hour: number, prev: TeddyState): TeddyState {
  const r = Math.random();
  if (hour >= 23 || hour < 7) {
    if (r < 0.85) return "DEEP_SLEEP";
    if (r < 0.95) return "RESTING";
    return "ALERT";
  }
  if (hour >= 7 && hour < 9) {
    if (r < 0.25) return "EXCITED";
    if (r < 0.40) return "ZOOMIES";
    if (r < 0.55) return "EATING";
    if (r < 0.70) return "ALERT";
    return "RESTING";
  }
  if (hour >= 12 && hour < 14) {
    if (r < 0.50) return "RESTING";
    if (r < 0.70) return "DEEP_SLEEP";
    if (r < 0.82) return "STARING_AT_WALL";
    return "ALERT";
  }
  if (r < 0.28) return "RESTING";
  if (r < 0.42) return "ALERT";
  if (r < 0.54) return "EXCITED";
  if (r < 0.62) return "STARING_AT_WALL";
  if (r < 0.70) return "EATING";
  if (r < 0.77) return "BARKING";
  if (r < 0.82) return "ZOOMIES";
  return prev;
}

// ── Biometric profiles ────────────────────────────────────────────────────────
export function generateBioFrame(state: TeddyState): Omit<BioFrame, "timestamp" | "state"> {
  const j = (v: number, p: number) => v + (Math.random() - 0.5) * 2 * v * p;
  const profiles: Record<TeddyState, Omit<BioFrame, "timestamp" | "state">> = {
    DEEP_SLEEP:      { hr_bpm: j(52,0.05), hrv_sdnn: j(48,0.08), accel_rms: j(0.04,0.20), gyro_mag: j(0.8,0.20),  bark: false,              temp_c: j(38.2,0.005) },
    RESTING:         { hr_bpm: j(68,0.06), hrv_sdnn: j(38,0.10), accel_rms: j(0.12,0.15), gyro_mag: j(3.2,0.15),  bark: false,              temp_c: j(38.5,0.005) },
    ALERT:           { hr_bpm: j(88,0.08), hrv_sdnn: j(24,0.12), accel_rms: j(0.18,0.10), gyro_mag: j(52,0.20),   bark: Math.random()<0.08, temp_c: j(38.6,0.005) },
    EXCITED:         { hr_bpm: j(108,0.07),hrv_sdnn: j(18,0.12), accel_rms: j(1.4,0.15),  gyro_mag: j(78,0.18),   bark: Math.random()<0.15, temp_c: j(38.8,0.005) },
    ZOOMIES:         { hr_bpm: j(158,0.06),hrv_sdnn: j(8,0.15),  accel_rms: j(3.2,0.12),  gyro_mag: j(142,0.15),  bark: Math.random()<0.30, temp_c: j(39.2,0.005) },
    BARKING:         { hr_bpm: j(122,0.08),hrv_sdnn: j(12,0.15), accel_rms: j(0.8,0.20),  gyro_mag: j(38,0.20),   bark: true,               temp_c: j(38.7,0.005) },
    EATING:          { hr_bpm: j(74,0.05), hrv_sdnn: j(32,0.10), accel_rms: j(0.42,0.12), gyro_mag: j(12,0.15),   bark: false,              temp_c: j(38.5,0.005) },
    STARING_AT_WALL: { hr_bpm: j(71,0.04), hrv_sdnn: j(35,0.08), accel_rms: j(0.06,0.10), gyro_mag: j(1.4,0.15),  bark: false,              temp_c: j(38.4,0.005) },
  };
  const p = profiles[state];
  return {
    ...p,
    hr_bpm:    Math.round(p.hr_bpm),
    hrv_sdnn:  Math.round(p.hrv_sdnn * 10) / 10,
    accel_rms: Math.round(p.accel_rms * 1000) / 1000,
    gyro_mag:  Math.round(p.gyro_mag * 10) / 10,
    temp_c:    Math.round(p.temp_c * 100) / 100,
  };
}

// ── Signal → Futures trade ────────────────────────────────────────────────────
const TWEETS: Record<string, (price: number, lev: number, size: number) => string> = {
  LONG: (p, l, s) => [
    `tail wagging. hr elevated. opened ${s.toFixed(4)} BTC long @ $${p.toLocaleString()} with ${l}x leverage. teddy is bullish.`,
    `collar detected excitement spike. entering long BTC-PERP @ $${p.toLocaleString()}. ${l}x. not financial advice. woof.`,
    `hr up to ${Math.floor(90 + Math.random()*20)}bpm. gyro spiking. opening long. $${p.toLocaleString()} entry. ${l}x leverage.`,
    `teddy studied the chart. teddy liked the chart. long BTC @ $${p.toLocaleString()}. simple.`,
  ][Math.floor(Math.random()*4)],
  SHORT: (p, l, s) => [
    `ears back. barking at the chart. opening ${s.toFixed(4)} BTC short @ $${p.toLocaleString()}. ${l}x. teddy smells danger.`,
    `bark event detected. risk off. shorting BTC-PERP @ $${p.toLocaleString()}. ${l}x leverage.`,
    `something is wrong. can't explain it. just know. short BTC @ $${p.toLocaleString()}. trust the dog.`,
  ][Math.floor(Math.random()*3)],
  CLOSE_LONG: (p, _, __) => [
    `closed long BTC @ $${p.toLocaleString()}. locking in gains. treat time. 🍖`,
    `collar registered calm signal. taking profit on long @ $${p.toLocaleString()}. good boy trade.`,
    `exited long position. $${p.toLocaleString()}. teddy is satisfied.`,
  ][Math.floor(Math.random()*3)],
  CLOSE_SHORT: (p, _, __) => [
    `closed short BTC @ $${p.toLocaleString()}. covered position. back to napping.`,
    `short closed @ $${p.toLocaleString()}. signal weakening. zoomies incoming.`,
  ][Math.floor(Math.random()*2)],
  APE: (p, l, s) => [
    `ZOOMIES DETECTED. ${s.toFixed(4)} BTC long @ $${p.toLocaleString()} ${l}x leverage. maximum conviction. we are so back.`,
    `HR: 158bpm. accel: 3.2g. this is a zoomies signal. ${l}x long BTC. $${p.toLocaleString()}. godspeed.`,
  ][Math.floor(Math.random()*2)],
  WALL: (p, l, s) => [
    `teddy has been staring at the east wall for 6 minutes. opened ${l}x long BTC @ $${p.toLocaleString()}. the void spoke.`,
    `unknown signal source. stationary 4min. not sleeping. not barking. just... knowing. long BTC $${p.toLocaleString()}.`,
  ][Math.floor(Math.random()*2)],
};

export function generateTxHash(): string {
  const c = "0123456789abcdef";
  return "0x" + Array.from({length: 64}, () => c[Math.floor(Math.random()*c.length)]).join("");
}

export function stateToFuturesTrade(state: TeddyState, hasPosition: boolean): FuturesTrade | null {
  const price = _btcPrice;
  const leverageOptions = [5, 10, 15, 20, 25];
  const leverage = leverageOptions[Math.floor(Math.random() * leverageOptions.length)];
  const sizeUsd  = 500 + Math.random() * 4500;
  const sizeBtc  = +(sizeUsd / price).toFixed(6);
  const notional = +(sizeBtc * price).toFixed(2);

  let side: FuturesTrade["side"] | null = null;
  let tweetKey = "";

  if (hasPosition && state === "BARKING") { side = "CLOSE_LONG"; tweetKey = "CLOSE_LONG"; }
  else if (!hasPosition && state === "EXCITED") { side = "LONG";  tweetKey = "LONG"; }
  else if (!hasPosition && state === "ZOOMIES") { side = "LONG";  tweetKey = "APE"; }
  else if (!hasPosition && state === "ALERT")   { side = "SHORT"; tweetKey = "SHORT"; }
  else if (!hasPosition && state === "BARKING") { side = "SHORT"; tweetKey = "SHORT"; }
  else if (!hasPosition && state === "STARING_AT_WALL") { side = "LONG"; tweetKey = "WALL"; }
  else return null;

  const isLong = side === "LONG";
  const liqPrice = isLong
    ? +(price * (1 - 1 / leverage * 0.95)).toFixed(2)
    : +(price * (1 + 1 / leverage * 0.95)).toFixed(2);

  const pnlPct = side.startsWith("CLOSE") ? +(Math.random() * 60 - 10).toFixed(2) : undefined;
  const pnlUsd = pnlPct !== undefined ? +(notional * pnlPct / 100).toFixed(2) : undefined;

  return {
    id: Math.random().toString(36).slice(2),
    timestamp: Date.now(),
    state,
    side,
    asset: "BTC-PERP",
    size: sizeBtc,
    notional,
    leverage,
    entryPrice: +price.toFixed(2),
    liqPrice,
    pnlUsd,
    pnlPct,
    txHash: generateTxHash(),
    tweet: TWEETS[tweetKey](price, leverage, sizeBtc),
    venue: "Hyperliquid",
  };
}

export const STATE_LABELS: Record<TeddyState, { label: string; emoji: string; color: string; signal: string }> = {
  DEEP_SLEEP:      { label: "Deep Sleep",      emoji: "😴", color: "#6366f1", signal: "HOLD"  },
  RESTING:         { label: "Resting",          emoji: "🐾", color: "#64748b", signal: "HOLD"  },
  ALERT:           { label: "Alert",            emoji: "👀", color: "#f59e0b", signal: "SHORT" },
  EXCITED:         { label: "Excited",          emoji: "🐕", color: "#00ff88", signal: "LONG"  },
  ZOOMIES:         { label: "ZOOMIES",          emoji: "🚀", color: "#ff6b35", signal: "LONG ⚡"},
  BARKING:         { label: "Barking",          emoji: "🔔", color: "#ff4466", signal: "SHORT" },
  EATING:          { label: "Eating",           emoji: "🍖", color: "#22d3ee", signal: "HOLD"  },
  STARING_AT_WALL: { label: "Staring at Wall",  emoji: "🧠", color: "#a78bfa", signal: "LONG"  },
};
