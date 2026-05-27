"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import {
  AreaChart, Area, LineChart, Line,
  XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import {
  Activity, Wifi, Battery, Cpu, TrendingUp, TrendingDown,
  CheckCircle, ExternalLink, Twitter, Zap,
} from "lucide-react";
import {
  BioFrame, FuturesTrade, TeddyState, OpenPosition,
  getCurrentState, generateBioFrame, stateToFuturesTrade,
  STATE_LABELS, generateTxHash, getBtcPrice, tickBtcPrice,
} from "@/lib/simulation";

// ── seed data ─────────────────────────────────────────────────────────────────
function seedBio(): BioFrame[] {
  let state: TeddyState = "RESTING";
  return Array.from({ length: 80 }, (_, i) => {
    const hour = new Date(Date.now() - (80 - i) * 8_000).getHours();
    state = getCurrentState(hour, state);
    return { ...generateBioFrame(state), timestamp: Date.now() - (80 - i) * 8_000, state };
  });
}

function seedTrades(): FuturesTrade[] {
  const base = getBtcPrice();
  const sides: FuturesTrade["side"][] = ["LONG","CLOSE_LONG","LONG","SHORT","CLOSE_SHORT","LONG","CLOSE_LONG","LONG"];
  const states: TeddyState[] = ["EXCITED","BARKING","ZOOMIES","ALERT","EXCITED","STARING_AT_WALL","BARKING","EXCITED"];
  const leverages = [10,10,25,15,15,20,10,15];
  const tweets = [
    "tail wagging. hr elevated. opened long BTC-PERP @ $75,150 with 10x leverage. teddy is bullish.",
    "bark event detected. closing long BTC @ $75,820. locking gains. treat time. 🍖",
    "ZOOMIES DETECTED. 25x long BTC-PERP. maximum conviction. we are so back.",
    "ears back. barking at the chart. shorting BTC @ $75,480. 15x. teddy smells danger.",
    "collar registered calm signal. closed short @ $74,920. good boy trade.",
    "teddy has been staring at the east wall for 6 minutes. opened long BTC. the void spoke.",
    "closed long BTC @ $76,310. locking in gains. back to napping.",
    "hr up to 112bpm. gyro spiking. opening long. 15x leverage.",
  ];
  return sides.map((side, i) => {
    const price = base + (Math.random() - 0.5) * 3000;
    const lev = leverages[i];
    const notional = 800 + Math.random() * 3200;
    const sizeBtc = +(notional / price).toFixed(6);
    const isClose = side.startsWith("CLOSE");
    const pnlPct  = isClose ? +(Math.random() * 80 - 15).toFixed(2) : undefined;
    const pnlUsd  = pnlPct !== undefined ? +(notional * pnlPct / 100).toFixed(2) : undefined;
    return {
      id: Math.random().toString(36).slice(2),
      timestamp: Date.now() - (8 - i) * 2_700_000 + Math.random() * 600_000,
      state: states[i],
      side,
      asset: "BTC-PERP" as const,
      size: sizeBtc,
      notional: +notional.toFixed(2),
      leverage: lev,
      entryPrice: +price.toFixed(2),
      liqPrice: side === "LONG" || side === "CLOSE_LONG"
        ? +(price * (1 - 1 / lev * 0.95)).toFixed(2)
        : +(price * (1 + 1 / lev * 0.95)).toFixed(2),
      pnlUsd,
      pnlPct,
      txHash: generateTxHash(),
      tweet: tweets[i],
      venue: "Hyperliquid" as const,
    };
  }).reverse();
}

function seedOpenPosition(): OpenPosition {
  const price = getBtcPrice();
  const entry = price - 400 + Math.random() * 200;
  const lev = 10;
  const notional = 2000;
  const size = +(notional / entry).toFixed(6);
  const unrealizedPct = +((price - entry) / entry * 100 * lev).toFixed(2);
  return {
    side: "LONG",
    size,
    entryPrice: +entry.toFixed(2),
    liqPrice: +(entry * (1 - 1/lev*0.95)).toFixed(2),
    leverage: lev,
    notional,
    unrealizedPnl: +(notional * unrealizedPct / 100).toFixed(2),
    unrealizedPct,
    openedAt: Date.now() - 5_400_000,
  };
}

// ── helpers ───────────────────────────────────────────────────────────────────
const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const relTime = (ts: number) => {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
};
const timeStr = () => new Date().toLocaleTimeString([], { hour:"2-digit", minute:"2-digit", second:"2-digit" });

function StatCard({ label, value, sub, color = "#00ff88" }: any) {
  return (
    <div className="card p-4">
      <div className="text-xs text-gray-500 uppercase tracking-widest mb-1">{label}</div>
      <div className="text-2xl font-bold" style={{ color }}>{value}</div>
      {sub && <div className="text-xs text-gray-600 mt-0.5">{sub}</div>}
    </div>
  );
}

// ── dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [bio, setBio]       = useState<BioFrame[]>(seedBio);
  const [trades, setTrades] = useState<FuturesTrade[]>(seedTrades);
  const [state, setState]   = useState<TeddyState>("RESTING");
  const [btcPrice, setBtcPrice] = useState(getBtcPrice());
  const [btcHistory, setBtcHistory] = useState<{ t: number; p: number }[]>(
    Array.from({ length: 60 }, (_, i) => ({
      t: Date.now() - (60-i)*8000,
      p: getBtcPrice() + (Math.random()-0.5)*800,
    }))
  );
  const [position, setPosition] = useState<OpenPosition | null>(seedOpenPosition);
  const [fundingRate]  = useState(+(Math.random()*0.02 - 0.005).toFixed(4));
  const [pnl]          = useState({ total: 14_382.50, pct: 28.7, wins: 68, trades: 47 });
  const [clock, setClock] = useState(timeStr());
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const iv = setInterval(() => {
      // tick BTC price
      const newPrice = tickBtcPrice();
      setBtcPrice(newPrice);
      setBtcHistory(prev => [...prev.slice(-80), { t: Date.now(), p: newPrice }]);

      // update bio
      const hour = new Date().getHours();
      const next = getCurrentState(hour, stateRef.current);
      setState(next);
      const frame = generateBioFrame(next);
      setBio(prev => [...prev.slice(-100), { ...frame, timestamp: Date.now(), state: next }]);

      // update open position unrealized pnl
      setPosition(prev => {
        if (!prev) return null;
        const unPct = +((newPrice - prev.entryPrice) / prev.entryPrice * 100 * prev.leverage).toFixed(2);
        const unPnl = +(prev.notional * unPct / 100).toFixed(2);
        return { ...prev, unrealizedPnl: unPnl, unrealizedPct: unPct };
      });

      // random trade signal
      if (Math.random() < 0.025) {
        const t = stateToFuturesTrade(next, !!position);
        if (t) {
          setTrades(prev => [t, ...prev.slice(0, 49)]);
          if (t.side === "LONG" || t.side === "SHORT") {
            setPosition({
              side: t.side,
              size: t.size,
              entryPrice: t.entryPrice,
              liqPrice: t.liqPrice,
              leverage: t.leverage,
              notional: t.notional,
              unrealizedPnl: 0,
              unrealizedPct: 0,
              openedAt: Date.now(),
            });
          } else {
            setPosition(null);
          }
        }
      }

      setClock(timeStr());
    }, 2000);
    return () => clearInterval(iv);
  }, [position]);

  const current   = bio[bio.length - 1];
  const stateInfo = STATE_LABELS[state];
  const hrData    = bio.slice(-50).map((f, i) => ({ i, v: f.hr_bpm }));
  const accelData = bio.slice(-50).map((f, i) => ({ i, v: f.accel_rms }));
  const priceChange24h = +((btcPrice - 76_300) / 76_300 * 100).toFixed(2);

  return (
    <div className="min-h-screen p-4 md:p-6 scanline text-sm">

      {/* ── HEADER ── */}
      <header className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Image src="/teddy.jpg" alt="Teddy" width={52} height={52}
              className="rounded-full object-cover border-2" style={{ borderColor: stateInfo.color }} />
            <div className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-black pulse-green"
              style={{ background: stateInfo.color }} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white">Teddy Capital</h1>
              <span className="text-xs px-2 py-0.5 rounded-full font-mono"
                style={{ background: "#00ff8822", color: "#00ff88" }}>● LIVE</span>
            </div>
            <div className="text-xs text-gray-500">
              Autonomous BTC Futures · Hyperliquid · v1.0.4
            </div>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-5 text-xs text-gray-500 font-mono">
          <div className="flex items-center gap-1.5"><Wifi size={11} className="text-green-400" />COLLAR ONLINE</div>
          <div className="flex items-center gap-1.5"><Battery size={11} className="text-green-400" />84%</div>
          <div className="flex items-center gap-1.5"><Cpu size={11} className="text-green-400" />ESP32-S3 · 50Hz</div>
          <div className="flex items-center gap-1.5"><CheckCircle size={11} className="text-green-400" />Hyperliquid · 18ms</div>
          <div className="text-gray-700">{clock}</div>
        </div>
      </header>

      {/* ── BTC PRICE BANNER ── */}
      <div className="card p-4 mb-4 flex flex-wrap items-center gap-6">
        <div>
          <div className="text-xs text-gray-500 uppercase tracking-widest">BTC-PERP Mark Price</div>
          <div className="text-3xl font-bold text-white font-mono">{usd(btcPrice)}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">24h Change</div>
          <div className={`text-lg font-bold ${priceChange24h >= 0 ? "text-green-400" : "text-red-400"}`}>
            {priceChange24h >= 0 ? "+" : ""}{priceChange24h}%
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Funding Rate</div>
          <div className={`text-sm font-bold font-mono ${fundingRate >= 0 ? "text-green-400" : "text-red-400"}`}>
            {fundingRate >= 0 ? "+" : ""}{fundingRate}% / 8h
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Open Interest</div>
          <div className="text-sm font-bold text-white">${(4.2 + Math.random() * 0.3).toFixed(2)}B</div>
        </div>
        <div className="ml-auto hidden md:block" style={{ width: 200, height: 48 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={btcHistory.slice(-30)}>
              <defs>
                <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={priceChange24h >= 0 ? "#00ff88" : "#ff4466"} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={priceChange24h >= 0 ? "#00ff88" : "#ff4466"} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="p" stroke={priceChange24h >= 0 ? "#00ff88" : "#ff4466"}
                strokeWidth={1.5} fill="url(#priceGrad)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── STATE + OPEN POSITION ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        {/* Teddy state */}
        <div className="card p-4 flex items-center justify-between"
          style={{ borderColor: stateInfo.color + "44", background: stateInfo.color + "08" }}>
          <div className="flex items-center gap-3">
            <span className="text-4xl">{stateInfo.emoji}</span>
            <div>
              <div className="text-xs text-gray-500 uppercase tracking-widest">Teddy's State</div>
              <div className="text-xl font-bold" style={{ color: stateInfo.color }}>
                {stateInfo.label}<span className="blink ml-1">_</span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                Signal confidence: {(76 + Math.random()*20).toFixed(1)}%
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-500 mb-1">Trade Signal</div>
            <div className="text-sm font-bold px-3 py-1.5 rounded-lg font-mono"
              style={{
                background: stateInfo.signal === "HOLD" ? "#ffffff11" :
                  stateInfo.signal.startsWith("LONG") ? "#00ff8822" : "#ff446622",
                color: stateInfo.signal === "HOLD" ? "#64748b" :
                  stateInfo.signal.startsWith("LONG") ? "#00ff88" : "#ff4466",
              }}>
              {stateInfo.signal}
            </div>
          </div>
        </div>

        {/* Open position */}
        {position ? (
          <div className="card p-4" style={{
            borderColor: position.side === "LONG" ? "#00ff8844" : "#ff446644",
            background:  position.side === "LONG" ? "#00ff8808" : "#ff446608",
          }}>
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs text-gray-500 uppercase tracking-widest">Open Position</div>
              <span className="text-xs font-bold px-2 py-0.5 rounded"
                style={{ background: position.side === "LONG" ? "#00ff8822" : "#ff446622",
                         color: position.side === "LONG" ? "#00ff88" : "#ff4466" }}>
                {position.side} {position.leverage}x
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-gray-600">Size</div>
                <div className="font-bold text-white">{position.size} BTC</div>
                <div className="text-xs text-gray-500">{usd(position.notional)} notional</div>
              </div>
              <div>
                <div className="text-xs text-gray-600">Entry Price</div>
                <div className="font-bold text-white font-mono">{usd(position.entryPrice)}</div>
                <div className="text-xs text-red-500">Liq: {usd(position.liqPrice)}</div>
              </div>
              <div>
                <div className="text-xs text-gray-600">Unrealized P&L</div>
                <div className={`font-bold text-lg ${position.unrealizedPnl >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {position.unrealizedPnl >= 0 ? "+" : ""}{usd(position.unrealizedPnl)}
                </div>
              </div>
              <div>
                <div className="text-xs text-gray-600">ROI</div>
                <div className={`font-bold text-lg ${position.unrealizedPct >= 0 ? "text-green-400" : "text-red-400"}`}>
                  {position.unrealizedPct >= 0 ? "+" : ""}{position.unrealizedPct}%
                </div>
              </div>
            </div>
            <div className="text-xs text-gray-700 mt-2">Opened {relTime(position.openedAt)} · Hyperliquid</div>
          </div>
        ) : (
          <div className="card p-4 flex items-center justify-center text-gray-600">
            <div className="text-center">
              <div className="text-2xl mb-1">😴</div>
              <div className="text-sm">No open position</div>
              <div className="text-xs text-gray-700">Teddy is waiting for a signal</div>
            </div>
          </div>
        )}
      </div>

      {/* ── BIOMETRICS ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <StatCard label="Heart Rate" value={`${current?.hr_bpm ?? "--"} BPM`}
          sub={`HRV: ${current?.hrv_sdnn ?? "--"} ms SDNN`}
          color={current?.hr_bpm > 120 ? "#ff4466" : current?.hr_bpm > 90 ? "#ffd700" : "#00ff88"} />
        <StatCard label="Movement" value={`${current?.accel_rms?.toFixed(3) ?? "--"} g`}
          sub={`Gyro: ${current?.gyro_mag?.toFixed(1) ?? "--"} °/s`}
          color={current?.accel_rms > 2 ? "#ff6b35" : "#00ff88"} />
        <StatCard label="Body Temp" value={`${current?.temp_c ?? "--"}°C`}
          sub="Normal: 37.5–39.2°C" color="#22d3ee" />
        <StatCard label="Bark Events"
          value={bio.slice(-10).filter(f => f.bark).length}
          sub="Last 20s · INMP441 mic"
          color={bio.slice(-10).filter(f => f.bark).length > 2 ? "#ff4466" : "#00ff88"} />
      </div>

      {/* ── CHARTS ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        <div className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-red-400" />
              <span className="text-xs text-gray-400 uppercase tracking-widest">Heart Rate</span>
            </div>
            <span className="text-xs font-mono text-gray-600">MAX30102 · 25Hz</span>
          </div>
          <ResponsiveContainer width="100%" height={90}>
            <AreaChart data={hrData}>
              <defs>
                <linearGradient id="hrG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ff4466" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ff4466" stopOpacity={0} />
                </linearGradient>
              </defs>
              <YAxis domain={[40,180]} hide />
              <Tooltip contentStyle={{ background:"#111118", border:"1px solid #1e1e2e", borderRadius:6, fontSize:11 }}
                formatter={(v:any) => [`${v} BPM`,"HR"]} labelFormatter={()=>""} />
              <ReferenceLine y={100} stroke="#ff446633" strokeDasharray="3 3" />
              <Area type="monotone" dataKey="v" stroke="#ff4466" strokeWidth={1.5} fill="url(#hrG)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Zap size={13} className="text-orange-400" />
              <span className="text-xs text-gray-400 uppercase tracking-widest">Accelerometer</span>
            </div>
            <span className="text-xs font-mono text-gray-600">ICM-42688-P · 50Hz</span>
          </div>
          <ResponsiveContainer width="100%" height={90}>
            <AreaChart data={accelData}>
              <defs>
                <linearGradient id="aG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ff6b35" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ff6b35" stopOpacity={0} />
                </linearGradient>
              </defs>
              <YAxis domain={[0,4]} hide />
              <Tooltip contentStyle={{ background:"#111118", border:"1px solid #1e1e2e", borderRadius:6, fontSize:11 }}
                formatter={(v:any) => [`${v} g`,"Accel"]} labelFormatter={()=>""} />
              <ReferenceLine y={2.5} stroke="#ff6b3533" strokeDasharray="3 3" />
              <Area type="monotone" dataKey="v" stroke="#ff6b35" strokeWidth={1.5} fill="url(#aG)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── PORTFOLIO + TRADE HISTORY ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
        {/* Stats */}
        <div className="card p-4 space-y-4">
          <div className="text-xs text-gray-500 uppercase tracking-widest">All-Time Performance</div>
          <div>
            <div className="text-xs text-gray-600">Realized P&L</div>
            <div className="text-2xl font-bold text-green-400">+{usd(pnl.total)}</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-gray-600">ROI</div>
              <div className="text-lg font-bold text-green-400">+{pnl.pct}%</div>
            </div>
            <div>
              <div className="text-xs text-gray-600">Win Rate</div>
              <div className="text-lg font-bold text-white">{pnl.wins}%</div>
            </div>
            <div>
              <div className="text-xs text-gray-600">Total Trades</div>
              <div className="font-bold text-white">{pnl.trades}</div>
            </div>
            <div>
              <div className="text-xs text-gray-600">Sharpe</div>
              <div className="font-bold text-white">3.12</div>
            </div>
          </div>
          <div className="pt-2 border-t border-gray-800 text-xs text-gray-600 italic">
            Sharpe ratio adjusted for treat consumption
          </div>
        </div>

        {/* Trade feed */}
        <div className="card p-4 md:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs text-gray-500 uppercase tracking-widest">Trade History · BTC-PERP</div>
            <div className="flex items-center gap-1.5 text-xs text-green-400">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 pulse-green" />
              Hyperliquid
            </div>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {trades.map(t => {
              const isOpen = t.side === "LONG" || t.side === "SHORT";
              const color  = isOpen ? "#00ff88" : t.pnlUsd && t.pnlUsd >= 0 ? "#00ff88" : "#ff4466";
              return (
                <div key={t.id} className="flex items-start gap-3 p-2.5 rounded-lg" style={{ background:"#ffffff05" }}>
                  <div className="shrink-0 mt-0.5">
                    {isOpen
                      ? <TrendingUp size={13} style={{ color }} />
                      : <TrendingDown size={13} style={{ color }} />
                    }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold px-1.5 py-0.5 rounded font-mono"
                        style={{ background: color + "22", color }}>
                        {t.side.replace("_", " ")}
                      </span>
                      <span className="font-bold text-white text-xs">{t.asset}</span>
                      <span className="text-xs text-gray-500 font-mono">{t.leverage}x</span>
                      {t.size > 0 && <span className="text-xs text-gray-500">{t.size} BTC</span>}
                      <span className="text-xs text-gray-500 font-mono">{usd(t.entryPrice)}</span>
                      {t.pnlUsd !== undefined && (
                        <span className={`text-xs font-bold ${t.pnlUsd >= 0 ? "text-green-400" : "text-red-400"}`}>
                          {t.pnlUsd >= 0 ? "+" : ""}{usd(t.pnlUsd)} ({t.pnlPct}%)
                        </span>
                      )}
                      <span className="text-xs px-1.5 py-0.5 rounded-full" style={{ fontSize:10, background: STATE_LABELS[t.state].color + "22", color: STATE_LABELS[t.state].color }}>
                        {STATE_LABELS[t.state].emoji} {STATE_LABELS[t.state].label}
                      </span>
                    </div>
                    <div className="text-xs text-gray-600 mt-1 italic truncate">&ldquo;{t.tweet}&rdquo;</div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-gray-700 font-mono">{t.txHash.slice(0,10)}...{t.txHash.slice(-6)}</span>
                      <a href={`https://app.hyperliquid.xyz/explorer/tx/${t.txHash}`} target="_blank" rel="noopener noreferrer"
                        className="text-xs text-gray-600 hover:text-gray-400 flex items-center gap-0.5">
                        <ExternalLink size={10} /> hyperliquid
                      </a>
                      <span className="text-xs text-gray-700">{relTime(t.timestamp)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── RAW TELEMETRY ── */}
      <div className="card p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs text-gray-500 uppercase tracking-widest">Raw Collar Telemetry · MQTT</div>
          <div className="flex items-center gap-1.5 text-xs text-green-400 font-mono">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400 pulse-green" />
            teddy/biometrics
          </div>
        </div>
        <div className="font-mono text-xs text-green-400 bg-black rounded-lg p-3 overflow-x-auto">
          {current && (
            <span>
              {`{`}&quot;ts&quot;:{current.timestamp}, &quot;hr_bpm&quot;:{current.hr_bpm}, &quot;hrv_sdnn&quot;:{current.hrv_sdnn}, &quot;accel_rms&quot;:{current.accel_rms}, &quot;gyro_mag&quot;:{current.gyro_mag}, &quot;bark&quot;:{current.bark.toString()}, &quot;temp_c&quot;:{current.temp_c}, &quot;state&quot;:&quot;{state}&quot;, &quot;btc_mark&quot;:{btcPrice.toFixed(2)}{`}`}
              <span className="blink">█</span>
            </span>
          )}
        </div>
      </div>

      {/* ── FOOTER ── */}
      <footer className="flex items-center justify-between text-xs text-gray-700 pt-2 flex-wrap gap-2">
        <div>ESP32-S3 · ICM-42688-P · MAX30102 · INMP441 · Hyperliquid Mainnet · Teddy Capital v1.0.4</div>
        <div className="flex items-center gap-4">
          <a href="https://twitter.com/TeddyCapital" className="flex items-center gap-1 hover:text-gray-500">
            <Twitter size={11} /> @TeddyCapital
          </a>
          <span>Not financial advice. Teddy is a dog.</span>
        </div>
      </footer>
    </div>
  );
}
