"""
Read-only export of the live trading bot's ledger for /lab/trader.

Source: trading-workflow-profits-20260222-160254/trading.db, opened with
mode=ro so this script can never write to the trading engine's database.

What leaves the machine, and what never does (Magnus via chief, 1 Dec 2026,
48:notes/1796085077386, backlog bk-20261201-b1435d86):

  OUT   pair, side, open/close time, entry and exit price (public market prices),
        size as a percentage of the portfolio, P&L as a percentage, close reason,
        the model's confidence and its stated reasoning (amounts redacted),
        an equity curve INDEXED TO 100, volume as a multiple of the portfolio.
  NEVER API keys, wallet addresses, Binance order ids, base-asset quantities
        (quantity x price would give the notional, and with the % size the total),
        or any absolute EUR value of the account. Absolute values stay out until
        he approves showing them.

The script refuses to write if the result contains a forbidden key or an
absolute amount it was not meant to carry, and proves that refusal works first.

    python scripts/export-trader.py [--db PATH] [--out src/data/trader.json]
"""
from __future__ import annotations

import argparse
import bisect
import json
import re
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB = Path(r"E:\Dev\repos\trading-workflow-profits-20260222-160254\trading.db")
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "src" / "data" / "trader.json"

# Run 2 starts at the go-live he authorised (GO_LIVE_RECORD.md, 48:notes 1796084316559):
# balance measured 2026-12-01 00:20Z, brain Gemini 4 Neon via Antigravity.
RUN2_START = "2026-12-01 00:20:00"
RUN1_START = "2026-02-23 00:00:00"
# Run 1 stopped on 2 Mar 2026; the setup calls of 30 Nov belong to neither run.
RUN1_END = "2026-03-03 00:00:00"

MODEL_NAMES = {
    "gemini-4-neon-high": "Gemini 4 Neon",
    "gemini-4-neon-low": "Gemini 4 Neon",
    "gemini-4-neon-medium": "Gemini 4 Neon",
    "gemini-4-neon-xhigh": "Gemini 4 Neon",
    "claude-opus-4-6": "Claude Opus 4.6",
    "gemini-2.5-flash": "Gemini 2.5 Flash",
    "gemini-3-pro-preview": "Gemini 3 Pro",
    "gemini-3.1-pro-preview": "Gemini 3.1 Pro",
}
RULE_REASONS = {"stop_loss", "take_profit", "dust_auto_close", "dust_loss", "trailing_stop"}
WRITE_OFF_REASONS = {"dust_auto_close", "dust_loss"}
# trading.db pnl/pnl_pct are GROSS: (close - entry) x qty, no fees. Binance spot
# charges ~0.1% a side, so a trade is only a win net of fees above 0.2%
# (trading session, 1 Dec 2026). The page leads with the net figure.
ROUND_TRIP_FEE_PCT = 0.2

FORBIDDEN_KEYS = {
    "order_id", "orderId", "quantity", "quote_amount", "total_value", "usdt_balance",
    "exposure", "positions_json", "api_key", "apiKey", "secret", "wallet", "address",
    "balance", "pnl_eur", "pnl",
}

AMOUNT = re.compile(
    r"(?:(?:EUR|USDT|€)\s?\d[\d.,]*)|(?:\d[\d.,]*\s?(?:EUR|USDT|€)(?![/A-Za-z]))",
)
BALANCE_WORDS = re.compile(r"\b(balance|cash|portfolio value|account value|equity)\b[^.;]*?\d[\d.,]*", re.I)


# A bare two-decimal number can be a restated balance ("only 15.64 of cash"), since
# the prompt hands the model its cash. Indicator values written as 1.56x or 0.15%
# keep their unit and stay; anything else with exactly two decimals goes.
BARE_AMOUNT = re.compile(r"(?<![\d.$])(?<!RSI )(?<!RSI \()\d+\.\d{2}(?![\d.]|\s?[x×%BMK])")


def redact(text: str | None) -> str:
    if not text:
        return ""
    text = AMOUNT.sub("[amount]", text)
    text = BARE_AMOUNT.sub("[amount]", text)
    text = BALANCE_WORDS.sub(lambda m: m.group(1) + " [amount]", text)
    return re.sub(r"\s+", " ", text).strip()


def iso(ts: str | None) -> str | None:
    if not ts:
        return None
    return ts.replace(" ", "T") + "Z"


def connect(db: Path) -> sqlite3.Connection:
    uri = "file:" + db.as_posix() + "?mode=ro"
    return sqlite3.connect(uri, uri=True)


class Series:
    """Portfolio value lookups by time. Values stay inside this process."""

    def __init__(self, rows):
        self.ts = [r[0] for r in rows]
        self.val = [r[1] for r in rows]

    def at(self, ts: str) -> float | None:
        i = bisect.bisect_right(self.ts, ts) - 1
        if i < 0:
            return self.val[0] if self.val else None
        return self.val[i]


class Models:
    def __init__(self, rows):
        self.ts = [r[0] for r in rows]
        self.model = [r[1] for r in rows]

    def before(self, ts: str, window_s: int = 900) -> str | None:
        i = bisect.bisect_right(self.ts, ts) - 1
        if i < 0:
            return None
        t0 = datetime.fromisoformat(self.ts[i])
        t1 = datetime.fromisoformat(ts)
        if (t1 - t0).total_seconds() > window_s:
            return None
        return MODEL_NAMES.get(self.model[i], self.model[i])


def downsample(points, max_points=240):
    if len(points) <= max_points:
        return points
    step = len(points) / max_points
    out = [points[int(i * step)] for i in range(max_points)]
    if out[-1] != points[-1]:
        out.append(points[-1])
    return out


def build_run(c, label, start, end, series, models, *, inherited_ok=False):
    snaps = [r for r in zip(series.ts, series.val) if start <= r[0] < end]
    base = snaps[0][1] if snaps else None

    equity = []
    if base:
        equity = [[iso(t), round(v / base * 100, 2)] for t, v in downsample(snaps)]

    q = """select id,timestamp,symbol,quote_amount,price,close_price,pnl_pct,closed_at,
                  close_reason,confidence,reasoning,status
           from trades where side='BUY' and (
               (timestamp >= ? and timestamp < ? and (closed_at is null or closed_at < ?))
               or (? and closed_at >= ? and closed_at < ?))
           order by coalesce(closed_at, timestamp) desc"""
    trades, open_pos = [], []
    for (tid, ts, sym, quote, price, cprice, pnl_pct, closed_at, reason, conf, why, status) in c.execute(
        q, (start, end, end, 1 if inherited_ok else 0, start, end)
    ):
        pv = series.at(ts)
        size_pct = round(quote / pv * 100, 1) if (quote and pv) else None
        inherited = ts < start
        by = "rule" if (reason in RULE_REASONS) else None
        row = {
            "id": tid,
            "pair": sym,
            "opened": iso(ts),
            "closed": iso(closed_at),
            "entry": price,
            "exit": cprice,
            "sizePct": size_pct,
            "pnlPct": None if pnl_pct is None else round(pnl_pct, 2),
            "closeReason": reason,
            "confidence": None if conf is None else round(conf, 2),
            "model": models.before(ts) or ("earlier model" if inherited else None),
            "closedBy": by,
            "reasoning": redact(why),
            "inherited": inherited,
        }
        (trades if closed_at else open_pos).append(row)

    # Honest scoring (agreed with the trading session, 1 Dec 2026): a position
    # carried over from Run 1 and written off in Run 2 is not a decision of Run 2's
    # model, so it is listed and labelled but kept out of Run 2's win rate.
    # Run 1's own dust write-offs (dust_loss) WERE that run's losses: they count,
    # and the page states how many of them there are.
    for t in trades:
        t["writeOff"] = t["closeReason"] in WRITE_OFF_REASONS
    scored = [t for t in trades if t["pnlPct"] is not None and not t["inherited"]]
    closed = scored
    wins = [t for t in closed if t["pnlPct"] > ROUND_TRIP_FEE_PCT]
    gross_wins = [t for t in closed if t["pnlPct"] > 0]
    for t in trades:
        if t["pnlPct"] is not None:
            t["netPnlPct"] = round(t["pnlPct"] - ROUND_TRIP_FEE_PCT, 2)
        # A write-off fires at a fixed exchange minimum, so its size as a % of the
        # portfolio would let a reader divide back to the account's EUR value.
        if t["writeOff"]:
            t["sizePct"] = None
    write_offs = [t for t in trades if t["writeOff"]]

    turnover = 0.0
    daily = {}
    if base:
        for ts, quote in c.execute(
            "select timestamp, quote_amount from trades where timestamp >= ? and timestamp < ? and quote_amount is not null",
            (start, end),
        ):
            pv = series.at(ts) or base
            mult = quote / pv
            turnover += mult
            day = ts[:10]
            daily[day] = daily.get(day, 0) + mult
        # The inherited close happened inside this run: count its sell leg.
        if inherited_ok:
            for (ts, quote, cprice, price) in c.execute(
                "select closed_at, quote_amount, close_price, price from trades where side='BUY' and timestamp < ? and closed_at >= ? and closed_at < ?",
                (start, start, end),
            ):
                if quote and price and cprice:
                    pv = series.at(ts) or base
                    mult = quote * (cprice / price) / pv
                    turnover += mult
                    daily[ts[:10]] = daily.get(ts[:10], 0) + mult

    models_used = sorted({m for (m,) in c.execute(
        "select distinct model from ai_costs where timestamp >= ? and timestamp < ?", (start, end))})
    return {
        "label": label,
        "start": iso(start),
        "end": iso(snaps[-1][0]) if snaps else None,
        "models": sorted({MODEL_NAMES.get(m, m) for m in models_used}),
        "returnPct": round(equity[-1][1] - 100, 2) if equity else None,
        "maxDrawdownPct": max_drawdown(equity),
        "closedTrades": len(closed),
        "writeOffs": len([t for t in write_offs if not t["inherited"]]),
        "carriedOver": len([t for t in trades if t["inherited"]]),
        "wins": len(wins),
        "winRatePct": round(len(wins) / len(closed) * 100, 1) if closed else None,
        "grossWinRatePct": round(len(gross_wins) / len(closed) * 100, 1) if closed else None,
        "feePct": ROUND_TRIP_FEE_PCT,
        "turnoverX": round(turnover, 2),
        "dailyVolumeX": [[d, round(v, 3)] for d, v in sorted(daily.items())],
        "equity": equity,
        "open": open_pos,
        "trades": trades,
    }


def max_drawdown(equity):
    peak, dd = None, 0.0
    for _, v in equity:
        peak = v if peak is None or v > peak else peak
        dd = min(dd, (v - peak) / peak * 100)
    return round(dd, 2) if equity else None


def violations(obj, path="$"):
    """Every forbidden key, and every reasoning string still carrying an amount."""
    found = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_KEYS:
                found.append(f"{path}.{k}: forbidden key")
            if k in ("reasoning", "outlook") and isinstance(v, str) and (AMOUNT.search(v) or BARE_AMOUNT.search(v)):
                found.append(f"{path}.{k}: unredacted amount")
            found += violations(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            found += violations(v, f"{path}[{i}]")
    return found


def controls():
    bad = {"trades": [{"order_id": "123", "reasoning": "cash EUR 15.64 available"}], "total_value": 24.1}
    if len(violations(bad)) != 3:  # order id, total value, amount in reasoning
        raise SystemExit("control failed: the leak check did not reject a planted order id and total value")
    if "15.64" in redact("Cash EUR 15.64, buy 6 EUR of XRP") or "6 EUR" in redact("buy 6 EUR of XRP"):
        raise SystemExit("control failed: redact() let an amount through")
    if redact("RSI 54.32, $3.48B ETF outflows") != "RSI 54.32, $3.48B ETF outflows":
        raise SystemExit("control failed: redact() removed a market figure that is not a balance")
    if "15.64" in redact("only 15.64 of cash to work with"):
        raise SystemExit("control failed: redact() let a bare balance through")
    if redact("RSI 63 at BB upper band, XRP/EUR +0.15%, volume 1.56x") != "RSI 63 at BB upper band, XRP/EUR +0.15%, volume 1.56x":
        raise SystemExit("control failed: redact() mangled a pair name or indicator")
    print("  controls: leak check rejects planted ids/amounts; redaction keeps indicators and pair names")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", type=Path, default=DEFAULT_DB)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args()

    controls()
    c = connect(args.db)
    series = Series(c.execute("select timestamp, total_value from portfolio_snapshots order by timestamp").fetchall())
    models = Models(c.execute("select timestamp, model from ai_costs order by timestamp").fetchall())
    now = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    decisions = []
    if c.execute("select 1 from sqlite_master where type='table' and name='ai_decisions'").fetchone():
        for (ts, model, decision, conf, why, outlook, regime, danger, sources) in c.execute(
            """select timestamp, model, decision, confidence, reasoning, outlook, insight_regime,
                      insight_danger, insight_sources from ai_decisions
               where timestamp >= ? order by timestamp desc limit 30""", (RUN2_START,)):
            decisions.append({
                "at": iso(ts), "model": MODEL_NAMES.get(model, model), "decision": decision,
                "confidence": None if conf is None else round(conf, 2),
                "reasoning": redact(why), "outlook": redact(outlook),
                "regime": redact(regime), "danger": redact(danger), "sources": redact(sources),
            })

    data = {
        "generatedAt": iso(now),
        "source": "trading.db (read-only), live Binance Spot ledger, EUR pairs",
        "absoluteValuesShown": False,
        "decisions": decisions,
        "current": build_run(c, "Run 2: Gemini 4 Neon", RUN2_START, "9999", series, models, inherited_ok=True),
        "previous": build_run(c, "Run 1: earlier models", RUN1_START, RUN1_END, series, models),
    }
    # Run 1 is history: keep its stats and curve, and only its most recent trades.
    data["previous"]["tradeCount"] = len(data["previous"]["trades"])
    data["previous"]["trades"] = data["previous"]["trades"][:40]
    data["previous"]["open"] = []

    problems = violations(data)
    if problems:
        for p in problems[:20]:
            print("  LEAK:", p, file=sys.stderr)
        raise SystemExit(f"refused to write {args.out}: {len(problems)} leak(s)")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    cur, prev = data["current"], data["previous"]
    print(f"wrote {args.out}: run 2 {cur['closedTrades']} closed / {len(cur['open'])} open, "
          f"return {cur['returnPct']}%; run 1 {prev['closedTrades']} closed, win rate {prev['winRatePct']}%, "
          f"return {prev['returnPct']}%")


if __name__ == "__main__":
    main()
