"""UFC პროგნოზის მოდელი (ქრონოლოგიურად, „მომავლის ცოდნის“ გარეშე).

1. რეიტინგი (Elo) — ფინიშით მოგება მეტს ითვლის.
2. გამარჯვების ალბათობა: ლოგისტიკური მოდელი (რეიტინგი, ასაკი, მკლავი, დარტყმების/ჩამოგდებების სხვაობა, გამოცდილება)
   → შერწყმა ბუკმეკერის სამართლიან ალბათობასთან (როცა არის).
3. მეთოდი (KO / Sub / Decision): მებრძოლების ფინიშის სიხშირეები + დივიზიონის საშუალო → ბაზრის მეთოდის კოეფიციენტებთან შერწყმა.
4. რაუნდები: ფინიშის დროის ემპირიული განაწილება (3 და 5 რაუნდი) — ტოტალები 0.5…4.5, ფინიში რაუნდების მიხედვით.

შედეგი: data/mma/model.json
"""
import glob
import json
import math
import os
from collections import defaultdict

import numpy as np

OUT = "data/mma/model.json"
FIRST_EVAL = "2016-01-01"   # 2014–2015 მხოლოდ „გასახურებლად“
ROUND = 300


def load():
    F = []
    for p in sorted(glob.glob("data/mma/fights_*.json")):
        F += json.load(open(p))
    F = [f for f in F if f.get("st") not in ("STATUS_CANCELED", "STATUS_POSTPONED")]
    F.sort(key=lambda f: (f["t"] or "", f["i"]))
    return F, json.load(open("data/mma/fighters.json"))


def method(f):
    m = (f.get("m") or "").lower()
    if "no contest" in m or f.get("w") == -1 and "draw" not in m:
        return "nc"
    if "draw" in m or f.get("w") == -1:
        return "draw"
    if "submission" in m:
        return "sub"
    if "decision" in m:
        return "dec"
    if "ko" in m or "doctor" in m or "dq" in m:
        return "ko"
    return "ko" if (f.get("mr") or 0) and not m.startswith("dec") else "dec"


def duration(f):
    return ((f.get("mr") or 1) - 1) * ROUND + (f.get("mc") or 0)


def years(a, b):
    try:
        return (np.datetime64(a[:10]) - np.datetime64(b[:10])).astype(int) / 365.25
    except Exception:
        return None


sig = lambda x: 1 / (1 + math.exp(-x))
logit = lambda p: math.log(max(1e-6, p) / max(1e-6, 1 - p))


class Fighter:
    __slots__ = ("r", "n", "last", "w", "l", "wk", "ws", "wd", "lk", "ls", "ld", "sec", "ssl", "ssa", "sslA", "ssaA", "tdl", "tda", "tdlA", "tdaA", "kd", "sub", "ctrl", "ctrlA", "hist")

    def __init__(self):
        self.r = 1500.0
        self.n = 0
        self.last = None
        for k in ("w", "l", "wk", "ws", "wd", "lk", "ls", "ld", "sec", "ssl", "ssa", "sslA", "ssaA", "tdl", "tda", "tdlA", "tdaA", "kd", "sub", "ctrl", "ctrlA"):
            setattr(self, k, 0.0)
        self.hist = []


def fit_logit(X, y, l2=1.0, iters=50):
    X = np.asarray(X, float); y = np.asarray(y, float)
    w = np.zeros(X.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-X @ w))
        g = X.T @ (p - y) + l2 * w
        H = (X.T * (p * (1 - p))) @ X + l2 * np.eye(X.shape[1])
        w -= np.linalg.solve(H, g)
    return w


def main():
    F, FR = load()
    done = [f for f in F if f.get("w") is not None]
    # დივიზიონის საბაზისო სიხშირეები
    base = defaultdict(lambda: np.array([1.0, 1.0, 1.0]))
    for f in done:
        m = method(f)
        if m in ("ko", "sub", "dec"):
            base[f["wc"]][["ko", "sub", "dec"].index(m)] += 1
    base = {k: v / v.sum() for k, v in base.items()}
    gbase = np.array([0.33, 0.18, 0.49])
    # ფინიშის დროის განაწილება
    fin_t = {3: [], 5: []}
    for f in done:
        if method(f) in ("ko", "sub") and f.get("mr"):
            fin_t[5 if f["r"] == 5 else 3].append(duration(f))
    fin_t = {k: np.sort(np.array(v)) for k, v in fin_t.items()}

    def cdf(R, t):
        a = fin_t[R]
        return float(np.searchsorted(a, t, side="right")) / len(a)

    K = 110.0
    P = defaultdict(Fighter)
    rows = []   # (fight, feats, outcome, market)

    def feats(f, A, B):
        a, b = P[A], P[B]
        fa, fb = FR.get(A, []), FR.get(B, [])
        def age(x):
            return years(f["t"], x[2]) if len(x) > 2 and x[2] else None
        aa, ab = age(fa), age(fb)
        reach = lambda x: x[4] if len(x) > 4 and x[4] else None
        ra, rb = reach(fa), reach(fb)
        def per(x, num, den, prior, k=1500):   # ერთ წუთზე, დაგლუვებული
            return (getattr(x, num) + prior * k / 60) / ((x.sec + k) / 60)
        # დარტყმების სხვაობა წუთში, ჩამოგდებები 15 წუთში
        sda = per(a, "ssl", "sec", 4.0) - per(a, "sslA", "sec", 4.0)
        sdb = per(b, "ssl", "sec", 4.0) - per(b, "sslA", "sec", 4.0)
        tda = (per(a, "tdl", "sec", 0.1) - per(a, "tdlA", "sec", 0.1)) * 15
        tdb = (per(b, "tdl", "sec", 0.1) - per(b, "tdlA", "sec", 0.1)) * 15
        lay = lambda x: min(3.0, (np.datetime64(f["t"][:10]) - np.datetime64(x.last)).astype(int) / 365.25) if x.last else 1.0
        return [
            (a.r - b.r) / 100,
            ((aa - ab) / 5) if aa and ab else 0.0,
            ((ra - rb) / 5) if ra and rb else 0.0,
            sda - sdb,
            tda - tdb,
            (math.log1p(a.n) - math.log1p(b.n)),
            lay(a) - lay(b),
        ]

    def market(f):
        od = f.get("od") or {}
        ml = od.get("ml") or []
        if len(ml) == 2 and ml[0] and ml[1]:
            ia, ib = 1 / ml[0], 1 / ml[1]
            return ia / (ia + ib)
        return None

    for f in F:
        A, B = f["o"]
        x = feats(f, A, B)
        rows.append((f, x, (round(P[A].r), round(P[B].r))))
        if f.get("w") is None:
            continue
        m = method(f)
        if m == "nc":
            continue
        a, b = P[A], P[B]
        # Elo
        ea = 1 / (1 + 10 ** ((b.r - a.r) / 400))
        sa = 0.5 if m == "draw" else (1.0 if f["w"] == 0 else 0.0)
        mult = 1.0 if m == "dec" else 1.25
        if (f.get("m") or "").lower().find("split") >= 0:
            mult = 0.7
        ka = K * mult * (1.5 if a.n < 3 else 1.0)
        kb = K * mult * (1.5 if b.n < 3 else 1.0)
        a.r += ka * (sa - ea)
        b.r += kb * ((1 - sa) - (1 - ea))
        # სტატისტიკა
        s = f.get("s") or [None, None]
        dur = duration(f)
        for me, op, ms, os_, win in ((a, b, s[0], s[1], f["w"] == 0), (b, a, s[1], s[0], f["w"] == 1)):
            me.n += 1
            me.last = f["t"][:10]
            if m != "draw":
                if win:
                    me.w += 1; setattr(me, "w" + m[0], getattr(me, "w" + m[0]) + 1)
                else:
                    me.l += 1; setattr(me, "l" + m[0], getattr(me, "l" + m[0]) + 1)
            if ms and os_:
                me.sec += dur
                me.ssl += ms[3]; me.ssa += ms[4]; me.sslA += os_[3]; me.ssaA += os_[4]
                me.tdl += ms[11]; me.tda += ms[12]; me.tdlA += os_[11]; me.tdaA += os_[12]
                me.kd += ms[0]; me.sub += ms[13]; me.ctrl += ms[14]; me.ctrlA += os_[14]
            opp = B if me is a else A
            res = "D" if m == "draw" else ("W" if win else "L")
            me.hist.append([f["t"][:10], opp, f["n"][1] if me is a else f["n"][0], res, m, f.get("mr"), f.get("mc"), f["i"], round(me.r)])

    # --- გამარჯვების მოდელის მორგება
    tr = [(f, x) for f, x, _ in rows if f.get("w") in (0, 1) and method(f) != "nc" and f["t"] >= FIRST_EVAL]
    X = np.array([x for _, x in tr]); y = np.array([1 - f["w"] for f, _ in tr])
    # ქრონოლოგიური შემოწმება: 2016–2022 მორგება → 2023+ ტესტი
    cut = np.array([f["t"] >= "2023-01-01" for f, _ in tr])
    w_tr = fit_logit(X[~cut], y[~cut], l2=5.0)
    pt = 1 / (1 + np.exp(-X[cut] @ w_tr))
    ll = lambda p, y: float(-np.mean(y * np.log(np.clip(p, 1e-6, 1)) + (1 - y) * np.log(np.clip(1 - p, 1e-6, 1))))
    rep = {"test_model_ll": ll(pt, y[cut]), "test_model_acc": float(np.mean((pt > 0.5) == y[cut]))}
    mk = np.array([market(f) or np.nan for f, _ in tr])
    has = cut & ~np.isnan(mk)
    rep["test_market_ll"] = ll(mk[has], y[has])
    rep["test_model_ll_on_market"] = ll(1 / (1 + np.exp(-X[has] @ w_tr)), y[has])
    rep["test_market_acc"] = float(np.mean((mk[has] > 0.5) == y[has]))
    # შერწყმის წონა (მორგება 2019–2022, ბაზრის მქონე ბრძოლებზე)
    hm = ~cut & ~np.isnan(mk)
    Z = np.column_stack([X[hm] @ w_tr, [logit(p) for p in mk[hm]]])
    wb = fit_logit(Z, y[hm], l2=1.0)
    Zt = np.column_stack([X[has] @ w_tr, [logit(p) for p in mk[has]]])
    rep["test_blend_ll"] = ll(1 / (1 + np.exp(-Zt @ wb)), y[has])
    rep["blend_w"] = [float(v) for v in wb]
    # საბოლოო: ყველა მონაცემზე
    w_all = fit_logit(X, y, l2=5.0)
    rep["coef"] = dict(zip(["rating", "age", "reach", "strike_diff", "td_diff", "exp", "layoff"], [round(float(v), 4) for v in w_all]))
    allm = ~np.isnan(mk)
    wb_all = fit_logit(np.column_stack([X[allm] @ w_all, [logit(p) for p in mk[allm]]]), y[allm], l2=1.0)

    # --- მეთოდი
    def shares(f, A, B, pa):
        a, b = P_snap[A], P_snap[B]
        bs = base.get(f["wc"], gbase)
        k = 4.0
        def wsh(x):
            return np.array([x.wk + k * bs[0], x.ws + k * bs[1], x.wd + k * bs[2]]) / (x.w + k)
        def lsh(x):
            return np.array([x.lk + k * bs[0], x.ls + k * bs[1], x.ld + k * bs[2]]) / (x.l + k)
        sa = (wsh(a) * lsh(b)) / bs; sa /= sa.sum()
        sb = (wsh(b) * lsh(a)) / bs; sb /= sb.sum()
        if f["r"] == 5:   # 5-რაუნდიანში ფინიში უფრო ხშირია
            sa = sa * np.array([1.08, 1.08, 0.88]); sa /= sa.sum()
            sb = sb * np.array([1.08, 1.08, 0.88]); sb /= sb.sum()
        return pa * sa, (1 - pa) * sb

    # მეორე გავლა: სნეპშოტები ბრძოლამდე (მეთოდებისა და შეფასებისთვის)
    P_snap = defaultdict(Fighter)
    out_f = {}
    calib = defaultdict(lambda: [0, 0.0, 0])
    picks_eval = []
    for f, x, rr in rows:
        A, B = f["o"]
        z = float(np.dot(w_all, x))
        pm = sig(z)
        mkp = market(f)
        p = sig(wb_all[0] * z + wb_all[1] * logit(mkp)) if mkp else pm
        ma, mb = shares(f, A, B, p)
        # ბაზრის მეთოდის კოეფიციენტები
        od = f.get("od") or {}
        mm = []
        for side in (0, 1):
            for key in ("ko", "sub", "dec"):
                v = (od.get(key) or [None, None])[side]
                mm.append(1 / v if v else None)
        if all(mm):
            mm = np.array(mm); mm = mm / mm.sum()
            mine = np.concatenate([ma, mb])
            bl = np.exp(0.45 * np.log(np.clip(mine, 1e-4, 1)) + 0.55 * np.log(np.clip(mm, 1e-4, 1)))
            bl = bl / bl.sum()
            # გამარჯვების ალბათობა უცვლელი რჩება
            ma = bl[:3] / bl[:3].sum() * p; mb = bl[3:] / bl[3:].sum() * (1 - p)
        pfin = float(ma[0] + ma[1] + mb[0] + mb[1])
        pko = float(ma[0] + mb[0]); psub = float(ma[1] + mb[1])
        R = 5 if f["r"] == 5 else 3
        # ტოტალი რაუნდები: under X.5 = ფინიში X*5+2:30-მდე
        ou = {}
        for L in [0.5, 1.5, 2.5, 3.5, 4.5][: R]:
            ou[str(L)] = round(pfin * cdf(R, L * ROUND), 4)   # under
        rnd = []
        prev = 0.0
        for r in range(1, R + 1):
            c = cdf(R, r * ROUND); rnd.append(round(pfin * (c - prev), 4)); prev = c
        o_line = od.get("ou")
        if o_line and o_line[1] and o_line[2] and str(o_line[0]) in ou:
            io, iu = 1 / o_line[1], 1 / o_line[2]
            mu = iu / (io + iu)
            # ტოტალის ბაზარი — ფინიშის დროის განაწილებას ვასწორებთ ერთი კოეფიციენტით
            mine = ou[str(o_line[0])]
            adj = sig(0.5 * logit(max(1e-3, min(0.999, mine))) + 0.5 * logit(mu))
            ratio = adj / max(1e-4, mine)
            ou = {k: round(min(0.995, v * ratio) if k != str(o_line[0]) else adj, 4) for k, v in ou.items()}
            rnd = [round(v * ratio, 4) for v in rnd]
        rec = {"p": round(p, 4), "pm": round(pm, 4), "mk": round(mkp, 4) if mkp else None,
               "m": [round(float(v), 4) for v in np.concatenate([ma, mb])], "fin": round(pfin, 4), "ko": round(pko, 4), "sub": round(psub, 4),
               "ou": ou, "rnd": rnd, "ra": list(rr)}
        out_f[f["i"]] = rec
        # შეფასება (ბრძოლის შემდეგ)
        if f.get("w") is not None and method(f) != "nc" and f["t"] >= FIRST_EVAL:
            m = method(f)
            res = {"A": f["w"] == 0, "B": f["w"] == 1, "fin": m in ("ko", "sub"), "dec": m == "dec", "ko": m == "ko", "sub": m == "sub"}
            items = [(p, res["A"]), (1 - p, res["B"]), (pfin, res["fin"]), (1 - pfin, res["dec"]), (pko, res["ko"]), (psub, res["sub"])]
            dur = duration(f)
            for L, pu in ou.items():
                items += [(pu, dur < float(L) * ROUND), (1 - pu, dur >= float(L) * ROUND)]
            for q, hit in items:
                b = min(9, int(q * 10))
                c = calib[b]; c[0] += 1; c[1] += q; c[2] += int(hit)
        # სნეპშოტის განახლება
        _update_snapshot(P_snap, f, method)

    # --- ტოტალების/ფინიშის კალიბრაცია (იზოტონური, მორგება 2023-მდე)
    obs = {"under": [], "fin": []}
    byid = {f["i"]: f for f in F}
    for fid, rec in out_f.items():
        f = byid[fid]
        if f.get("w") is None or method(f) == "nc" or not f.get("mr") or f["t"] < FIRST_EVAL:
            continue
        m = method(f); dur = duration(f)
        obs["fin"].append((rec["fin"], m in ("ko", "sub"), f["t"]))
        for L, pu in rec["ou"].items():
            obs["under"].append((pu, dur < float(L) * ROUND, f["t"]))
    tables = {}
    for fam, arr in obs.items():
        trn = [(p_, h) for p_, h, t in arr if t < "2023-01-01"]
        tables[fam] = isotonic(trn)
    rep["iso"] = tables
    # შემოწმება 2023+: ≥70% ფსონები
    chk = {}
    for fam, arr in obs.items():
        for p_, h, t in arr:
            if t < "2023-01-01":
                continue
            for q, hit, nm in ((p_, h, fam), (1 - p_, not h, "not_" + fam)):
                for lab, val in (("raw", q), ("cal", iso_apply(tables[fam], p_) if nm == fam else 1 - iso_apply(tables[fam], p_))):
                    if val >= 0.7:
                        c = chk.setdefault(f"{nm}_{lab}", [0, 0, 0.0]); c[0] += 1; c[1] += int(hit); c[2] += val
    rep["check_2023"] = {k: [v[0], round(v[1] / v[0], 3), round(v[2] / v[0], 3)] for k, v in chk.items()}
    for rec in out_f.values():
        rec["ou"] = {k: round(iso_apply(tables["under"], v), 4) for k, v in rec["ou"].items()}
        f0 = rec["fin"]; f1 = iso_apply(tables["fin"], f0)
        if f0 > 0:
            k = f1 / f0
            rec["m"] = [round(v * (k if i % 3 < 2 else 1), 4) for i, v in enumerate(rec["m"])]
            # გამარჯვების ალბათობა უცვლელი: თითო მხარეს გადავანაწილებთ decision-ზე
            for side in (0, 1):
                tot = rec["p"] if side == 0 else 1 - rec["p"]
                a = rec["m"][side * 3: side * 3 + 2]
                rec["m"][side * 3 + 2] = round(max(0.0, tot - sum(a)), 4)
            rec["fin"] = round(sum(rec["m"][0:2]) + sum(rec["m"][3:5]), 4)
            rec["ko"] = round(rec["m"][0] + rec["m"][3], 4); rec["sub"] = round(rec["m"][1] + rec["m"][4], 4)
            rec["rnd"] = [round(v * k, 4) for v in rec["rnd"]]

    rep["calibration"] = {str(k / 10): [v[0], round(v[1] / max(1, v[0]), 3), round(v[2] / max(1, v[0]), 3)] for k, v in sorted(calib.items())}

    # მებრძოლების პროფილი (ახლანდელი)
    prof = {}
    upcoming_ids = {i for f in F if f.get("w") is None for i in f["o"]}
    for fid, x in P.items():
        if x.n == 0 or ((x.last or "") < "2023-01-01" and fid not in upcoming_ids):
            continue
        mins = max(1.0, x.sec / 60)
        prof[fid] = {"r": round(x.r), "n": int(x.n), "w": int(x.w), "l": int(x.l), "wk": int(x.wk), "ws": int(x.ws), "wd": int(x.wd),
                     "lk": int(x.lk), "ls": int(x.ls), "ld": int(x.ld),
                     "slpm": round(x.ssl / mins, 2), "sapm": round(x.sslA / mins, 2),
                     "sacc": round(x.ssl / x.ssa, 3) if x.ssa else None, "sdef": round(1 - x.sslA / x.ssaA, 3) if x.ssaA else None,
                     "td15": round(x.tdl / mins * 15, 2), "tdacc": round(x.tdl / x.tda, 3) if x.tda else None,
                     "tddef": round(1 - x.tdlA / x.tdaA, 3) if x.tdaA else None, "sub15": round(x.sub / mins * 15, 2),
                     "kd15": round(x.kd / mins * 15, 2), "ctrl": round(x.ctrl / max(1, x.n)), "avgt": round(x.sec / max(1, x.n)),
                     "last": x.last, "h": x.hist[-15:][::-1]}
    # საიტისთვის: მხოლოდ ბოლო 2 წელი + მომავალი
    keep = {f["i"] for f in F if (f["t"] or "") >= "2025-01-01" or f.get("w") is None}
    # AI ფსონების სიზუსტე (≥70%, 2023+): მოგებული / წაგებული / ROI
    acc = defaultdict(lambda: [0, 0, 0.0, 0])
    for f in F:
        if f.get("w") is None or method(f) == "nc" or not f.get("mr") or f["t"] < "2023-01-01":
            continue
        r = out_f[f["i"]]; m = method(f); dur = duration(f); od = f.get("od") or {}
        ml = od.get("ml") or [None, None]
        its = [("winner", r["p"], f["w"] == 0, ml[0]), ("winner", 1 - r["p"], f["w"] == 1, ml[1]),
               ("finish", r["fin"], m in ("ko", "sub"), None), ("decision", 1 - r["fin"], m == "dec", None)]
        line = od.get("ou") or [None, None, None]
        for L, pu in r["ou"].items():
            oo = line[1] if line[0] is not None and str(line[0]) == L else None
            its.append(("over", 1 - pu, dur >= float(L) * ROUND, oo))
        for nm, q, hit, odd in its:
            if q < 0.7:
                continue
            for key in (nm, "all"):
                c = acc[key]; c[0] += 1; c[1] += int(hit)
                if odd:
                    c[2] += (odd - 1) if hit else -1; c[3] += 1
    rep["picks_2023"] = {k: {"n": v[0], "hit": round(v[1] / v[0], 3), "roi": round(v[2] / v[3], 3) if v[3] else None, "n_odds": v[3]} for k, v in acc.items()}
    out_f = {k: v for k, v in out_f.items() if k in keep}
    json.dump({"fights": out_f, "fighters": prof, "report": rep, "fin_cdf": {str(k): [round(cdf(k, t * 30), 3) for t in range(0, k * 10 + 1)] for k in (3, 5)}},
              open(OUT, "w"), separators=(",", ":"))
    print(json.dumps(rep, ensure_ascii=False, indent=1))


def isotonic(pairs, nb=20):
    """ბინებით + მონოტონურობა (PAV). აბრუნებს [[p, rate], ...]"""
    bins = [[0, 0.0, 0] for _ in range(nb)]
    for p_, h in pairs:
        b = min(nb - 1, int(p_ * nb)); bins[b][0] += 1; bins[b][1] += p_; bins[b][2] += int(h)
    pts = [[b[1] / b[0], (b[2] + 1) / (b[0] + 2), b[0]] for b in bins if b[0] >= 15]
    # PAV
    st = []
    for x in pts:
        st.append(list(x))
        while len(st) > 1 and st[-2][1] > st[-1][1]:
            a, b = st.pop(), st.pop()
            n = a[2] + b[2]
            st.append([(a[0] * a[2] + b[0] * b[2]) / n, (a[1] * a[2] + b[1] * b[2]) / n, n])
    return [[round(a, 4), round(b, 4)] for a, b, _ in st]


def iso_apply(t, p):
    if not t:
        return p
    if p <= t[0][0]:
        return t[0][1] * p / t[0][0] if t[0][0] > 0 else t[0][1]
    if p >= t[-1][0]:
        return t[-1][1] + (1 - t[-1][1]) * (p - t[-1][0]) / max(1e-9, 1 - t[-1][0])
    for (x0, y0), (x1, y1) in zip(t, t[1:]):
        if x0 <= p <= x1:
            return y0 + (y1 - y0) * (p - x0) / max(1e-9, x1 - x0)
    return p


def _update_snapshot(P, f, method):
    """მეორე გავლისთვის: იგივე სიხშირეები (რეიტინგი არ გვჭირდება, მხოლოდ ფინიშები)."""
    if f.get("w") is None:
        return
    m = method(f)
    if m in ("nc", "draw"):
        return
    A, B = f["o"]
    for me, win in ((P[A], f["w"] == 0), (P[B], f["w"] == 1)):
        me.n += 1
        if win:
            me.w += 1; setattr(me, "w" + m[0], getattr(me, "w" + m[0]) + 1)
        else:
            me.l += 1; setattr(me, "l" + m[0], getattr(me, "l" + m[0]) + 1)


if __name__ == "__main__":
    main()
