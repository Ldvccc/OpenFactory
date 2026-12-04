"""Assistant de planification : on décrit la production voulue, l'agent cherche le réglage machine.

Une conversation (fil) contient les demandes de l'humain et les réponses de l'assistant, chacune avec
ses étapes de raisonnement (compréhension, analyse, simulations lancées) et le réglage proposé.

- Agent d'optimisation (OpenClaw, branché plus tard) : réveillé à chaque demande, il lit le fil
  (planning_requests), lance ses simulations avec thread_id (chacune s'affiche dans le fil), ajoute
  des notes (planning_step) et répond (planning_reply). Le réglage qu'il propose est toujours
  chiffré par le moteur : l'agent ne donne que les paramètres, jamais les chiffres.
- Assistant de démonstration (intégré, sans IA) : comprend les demandes courantes par règles simples
  (quantités, modèles, délai, préférences) et s'appuie sur l'optimiseur de base du moteur.

Les fils sont rangés dans un fichier à part (planning_threads.json) : l'horloge de l'usine réécrit
l'état à chaque minute, l'historique des conversations n'a pas à suivre.
"""

from __future__ import annotations

import datetime as dt
import os
import re
import unicodedata

from . import planning
from .errors import TwinError

MODES = ("auto", "agent", "builtin")
MODE_LABELS = {"agent": "Agent d'optimisation", "builtin": "Assistant de démonstration (règles simples, sans IA)"}
STATUS_LABELS = {"waiting": "en attente de l'agent", "working": "en cours de réflexion", "answered": "répondu"}
MAX_TEXT = 2000
MAX_STEPS = 40


def settings(cfg: dict) -> dict:
    return {"mode": "auto", "agent_timeout_s": 45, "threads_kept": 20, "messages_kept": 60,
            **((cfg.get("planning") or {}).get("assistant") or {})}


def resolve_mode(cfg: dict, agent_available: bool) -> str:
    """auto : l'agent si un réveil OpenClaw est configuré, sinon l'assistant de démonstration."""
    mode = (os.environ.get("TWIN_PLANNING_ASSISTANT") or settings(cfg)["mode"] or "auto").strip().lower()
    if mode not in MODES:
        mode = "auto"
    if mode == "auto":
        return "agent" if agent_available else "builtin"
    return mode


def _now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")


def _fr(x: float, d: int = 0) -> str:
    s = f"{x:,.{d}f}".replace(",", " ").replace(".", ",")
    return s


def _eur(x: float) -> str:
    return f"{_fr(round(x))} €"


# ------------------------------------------------------------------ fils de conversation
def empty_doc() -> dict:
    return {"threads": [], "seq": 0}


def get_thread(doc: dict, thread_id: str) -> dict:
    for t in doc["threads"]:
        if t["id"] == thread_id:
            return t
    raise TwinError(f"Conversation inconnue : {thread_id}.")


def thread_summary(t: dict) -> dict:
    last = t["messages"][-1] if t["messages"] else {}
    return {"id": t["id"], "title": t["title"], "status": t["status"], "status_label": STATUS_LABELS[t["status"]],
            "handler": t.get("handler"), "created_at": t["created_at"], "updated_at": t["updated_at"],
            "messages": len(t["messages"]), "last_text": (last.get("text") or "")[:160], "order": t.get("order")}


def _title(text: str) -> str:
    one = " ".join(text.split())
    return one if len(one) <= 60 else one[:57].rstrip() + "…"


def _append(t: dict, msg: dict, keep: int) -> dict:
    t["msg_seq"] = t.get("msg_seq", 0) + 1
    msg = {"id": f"m{t['msg_seq']}", "at": _now(), **msg}
    t["messages"].append(msg)
    del t["messages"][:-keep]
    t["updated_at"] = msg["at"]
    return msg


def post_user_message(doc: dict, cfg: dict, text: str, by: str, mode: str, thread_id: str | None = None) -> dict:
    """Ajoute une demande (nouveau fil ou suite d'un fil) ; le fil passe en attente de l'assistant."""
    text = (text or "").strip()
    if not text:
        raise TwinError("Message vide.")
    if len(text) > MAX_TEXT:
        raise TwinError(f"Message trop long ({MAX_TEXT} caractères au plus).")
    st = settings(cfg)
    if thread_id:
        t = get_thread(doc, thread_id)
        if t["status"] == "working":
            raise TwinError("L'assistant travaille encore sur la demande précédente : attendez sa réponse.")
    else:
        doc["seq"] += 1
        t = {"id": f"conv-{doc['seq']:03d}", "title": _title(text), "created_at": _now(), "updated_at": _now(),
             "status": "waiting", "handler": mode, "order": None, "messages": [], "msg_seq": 0}
        doc["threads"].append(t)
        del doc["threads"][:-st["threads_kept"]]
    _append(t, {"role": "user", "author": by, "text": text}, st["messages_kept"])
    t["status"], t["handler"] = "waiting", mode
    return t


def open_reply(doc: dict, cfg: dict, thread_id: str, author: str) -> dict:
    """Réponse en cours de l'assistant (créée au premier pas) ; le fil passe « en cours de réflexion »."""
    t = get_thread(doc, thread_id)
    last = t["messages"][-1] if t["messages"] else None
    if last and last["role"] == "assistant" and not last["done"]:
        msg = last
    else:
        msg = _append(t, {"role": "assistant", "author": author, "text": "", "steps": [], "proposal": None,
                          "alternatives": [], "study_id": None, "done": False}, settings(cfg)["messages_kept"])
    msg["author"] = author
    t["status"], t["handler"] = "working", author
    t["updated_at"] = _now()
    return msg


def add_step(doc: dict, cfg: dict, thread_id: str, step: dict, author: str) -> dict:
    msg = open_reply(doc, cfg, thread_id, author)
    step = {"kind": step.get("kind") or "note", "title": str(step.get("title") or "")[:160],
            "text": str(step.get("text") or "")[:MAX_TEXT], **({"result": step["result"]} if step.get("result") else {}),
            "at": _now()}
    msg["steps"].append(step)
    del msg["steps"][:-MAX_STEPS]
    return step


def finish_reply(doc: dict, cfg: dict, thread_id: str, author: str, text: str, proposal: dict | None = None,
                 alternatives: list | None = None, order: dict | None = None, study_id: str | None = None,
                 done: bool = True) -> dict:
    msg = open_reply(doc, cfg, thread_id, author)
    t = get_thread(doc, thread_id)
    msg["text"] = (text or "").strip()[:MAX_TEXT * 2]
    if proposal is not None:
        msg["proposal"] = proposal
    if alternatives is not None:
        msg["alternatives"] = alternatives
    if study_id:
        msg["study_id"] = study_id
    if order:
        t["order"] = order
    msg["done"] = bool(done)
    t["status"] = "answered" if done else "working"
    t["updated_at"] = _now()
    return msg


def compact(res: dict) -> dict:
    """Résultat de simulation résumé pour une étape du fil (les détails restent dans la proposition)."""
    out = planning.summary(res)
    out.update({k: res.get(k) for k in ("on_time_without_overtime", "completion", "overtime_used_min",
                                         "first_pass_yield_pct", "line_rate_vph", "breakdowns")})
    return out


def describe(res: dict, names: dict) -> str:
    """Une phrase sur un résultat du moteur (aucun chiffre inventé : tout vient de `res`)."""
    parts = []
    if res["feasible"]:
        ot = f", dont {res['overtime_used_min']} min d'heures sup" if res["overtime_used_min"] else ""
        parts.append(f"délai tenu, fin {res['completion']['text']}{ot}")
    else:
        parts.append(f"délai manqué : {_fr(res['produced_veh'])} véhicules produits sur {_fr(res['order']['total_qty'])}, "
                     f"manque {_fr(res['shortfall_veh'])}")
    if res["breakdowns"]:
        b = res["breakdowns"][0]
        parts.append(f"casse {names.get(b['station'], b['station'])} à t = {b['min']} min")
    parts.append(f"risque {res['risk_label']}")
    parts.append(f"coût {_eur(res['total_cost_eur'])}")
    s = " ; ".join(parts)
    return s[0].upper() + s[1:] + "."


def step_from_result(res: dict, names: dict, title: str | None = None, kind: str = "simulation") -> dict:
    return {"kind": kind, "title": title or res.get("label") or "Simulation", "text": describe(res, names),
            "result": compact(res)}


# ------------------------------------------------------------------ compréhension (démonstration)
_NUM_WORDS = {"un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7, "huit": 8,
              "neuf": 9, "dix": 10}
_FILLER = {"x", "de", "d", "des", "du", "en", "version", "versions", "la", "le", "les", "l", "modeles", "modele",
           "vehicules", "vehicule", "voitures", "voiture", "unites", "unite", "exemplaires"}
_VEHICLE_WORDS = {"vehicules", "vehicule", "voitures", "voiture", "unites", "exemplaires", "autos"}
_TIME_UNITS = ("jour", "journee", "semaine", "poste", "equipe", "heure", "h", "j")


def _norm(text: str) -> str:
    t = unicodedata.normalize("NFD", text.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"(?<=\d)[   .](?=\d{3}\b)", "", t)  # 1 000 / 1.000 -> 1000


def _tokens(t: str) -> list[str]:
    return re.findall(r"\d+(?:[.,]\d+)?|%|[a-z0-9]+", t)


def _next(toks: list[str], j: int) -> int | None:
    while j < len(toks) and toks[j] in _FILLER:
        j += 1
    return j if j < len(toks) else None


def parse_request(cfg: dict, text: str, previous: dict | None = None) -> dict:
    """Demande en français -> ordre de production + préférences. Règles simples, sans IA.

    Exemples compris : « 300 citadines et 200 SUV en 1 jour », « 1 000 véhicules dont 40 % de SUV en
    2 jours », « 500 utilitaires sur 3 postes sans heures sup », puis « et en 2 jours ? »,
    « ajoute 100 électriques », « au plus vite ».
    """
    spec = cfg["planning"]
    cal = spec["calendar"]
    models = spec["models"]
    kw = {}
    for m in models:
        kw[m["id"]] = m["id"]
        for k in m.get("keywords", []):
            kw[_norm(k)] = m["id"]
    t = _norm(text)
    toks = _tokens(t)
    lines: dict[str, int] = {}
    shares: dict[str, float] = {}
    generic = days = spd = shifts = hours = None
    notes: list[str] = []

    i = 0
    while i < len(toks):
        tok = toks[i]
        if re.fullmatch(r"\d+(?:[.,]\d+)?", tok):
            n = float(tok.replace(",", "."))
        elif tok in _NUM_WORDS and (k := _next(toks, i + 1)) is not None and toks[k].startswith(_TIME_UNITS):
            n = float(_NUM_WORDS[tok])
        else:
            i += 1
            continue
        j = i + 1
        if j < len(toks) and toks[j] == "%":
            k = _next(toks, j + 1)
            if k is not None and toks[k] in kw:
                shares[kw[toks[k]]] = n
                i = k + 1
                continue
            i = j + 1
            continue
        k = _next(toks, j)
        unit = toks[k] if k is not None else ""
        if unit in kw:
            lines[kw[unit]] = lines.get(kw[unit], 0) + int(round(n))
            i = k + 1
            continue
        consumed = True
        if unit.startswith("semaine"):
            days = n * 5
        elif unit.startswith("jour") or unit.startswith("journee") or unit == "j":
            days = n
        elif unit.startswith(("poste", "equipe", "shift")):
            if toks[k + 1:k + 3] == ["par", "jour"]:
                spd = int(n)
            else:
                shifts = int(n)
        elif unit in ("h", "heure", "heures"):
            if not (k + 1 < len(toks) and toks[k + 1].startswith("sup")):
                hours = n
        else:
            consumed = False
            if j < len(toks) and toks[j] in _VEHICLE_WORDS:
                generic = int(round(n))
        i = (k + 1) if consumed else j

    if "demain" in toks or "aujourd" in toks:
        days = days or 1
    if re.search(r"\b(cette|en une|sur une|la) semaine\b", t):
        days = days or 5

    # Quantités en pourcentage d'un total (« 1000 véhicules dont 40 % de SUV »).
    if shares and generic:
        for mid, pct in shares.items():
            lines[mid] = lines.get(mid, 0) + int(round(generic * pct / 100))
        rest = generic - sum(lines.values())
        if rest > 0:
            base = next(m["id"] for m in models if m["id"] not in shares)
            lines[base] = lines.get(base, 0) + rest
            notes.append(f"le reste ({_fr(rest)}) en {next(m['label'] for m in models if m['id'] == base).lower()}")
    elif generic and lines and sum(lines.values()) != generic:
        notes.append(f"total annoncé {_fr(generic)}, somme des modèles {_fr(sum(lines.values()))} : je retiens le détail par modèle")
    elif generic and not lines:
        prev_lines = (previous or {}).get("lines") or []
        if prev_lines:
            tot = sum(ln["qty"] for ln in prev_lines)
            for ln in prev_lines:
                lines[ln["model"]] = int(round(generic * ln["qty"] / tot))
            notes.append("même mix de modèles que la demande précédente")
        else:
            lines[models[0]["id"]] = generic
            notes.append(f"modèle non précisé : je pars sur le modèle {models[0]['label']} (référence de la ligne)")

    add = bool(re.search(r"\b(ajoute|rajoute|ajouter|en plus)\b", t))
    prev_lines = {ln["model"]: ln["qty"] for ln in ((previous or {}).get("lines") or [])}
    if lines and add and prev_lines:
        merged = dict(prev_lines)
        for mid, q in lines.items():
            merged[mid] = merged.get(mid, 0) + q
        lines = merged
        notes.append("ajouté à la commande précédente")
    elif not lines and prev_lines:
        lines = prev_lines

    prefs = []
    if re.search(r"(sans|pas d|aucune?|zero) ?(les )?heures? sup", t):
        prefs.append("no_overtime")
    if re.search(r"au plus vite|le plus tot|au plus tot|le plus vite|plus rapide|rapidement|au plus court", t):
        prefs.append("fastest")
    if re.search(r"sans (accelerer|toucher|survitesse|pousser)|machines? au nominal|vitesses? nominales?", t):
        prefs.append("no_speed")

    if not lines:
        return {"order": None, "prefs": prefs, "notes": notes}

    if spd is None:
        spd = (previous or {}).get("shifts_per_day") or cal["shifts_per_day"]
    spd = max(1, min(3, int(spd)))
    if days is None and shifts is None and hours is not None:
        shifts = max(1, round(hours / (cal["shift_min"] / 60)))
        notes.append(f"{_fr(hours)} h arrondies à {shifts} poste(s) de {cal['shift_min'] // 60} h")
    if days is None and shifts is not None:
        days = shifts / spd
    if days is None:
        days = (previous or {}).get("days")
        if days is None:
            days = 1
            notes.append("délai non précisé : je pars sur 1 jour")
    if days > cal["max_days"]:
        notes.append(f"délai ramené à {cal['max_days']} jours (horizon maximal de simulation)")
        days = cal["max_days"]
    days = max(days, 1 / spd)
    order = {"lines": [{"model": m["id"], "qty": lines[m["id"]]} for m in models if lines.get(m["id"])],
             "days": round(days, 3), "shifts_per_day": spd}
    return {"order": order, "prefs": prefs, "notes": notes}


PREF_LABELS = {"no_overtime": "sans heures sup", "fastest": "au plus vite", "no_speed": "machines au nominal"}

HELP = ("Décris la production voulue avec des quantités, des modèles et un délai, par exemple : "
        "« 300 citadines et 200 SUV en 1 jour », « 1 000 véhicules dont 40 % de SUV en 2 jours », "
        "« 500 utilitaires sur 3 postes sans heures sup ».")


# ------------------------------------------------------------------ assistant de démonstration
def builtin_answer(engine, thread: dict):
    """Générateur : ('step', étape) au fil du raisonnement, puis ('final', réponse).

    Toutes les valeurs affichées sortent du moteur (planning.evaluate / optimize).
    """
    cfg = engine.cfg
    spec = cfg["planning"]
    cal = spec["calendar"]
    names = {s["id"]: s["name"] for s in cfg["line"]["stations"]}
    nominal_cap = {s["id"]: s["capacity_vph"] for s in cfg["line"]["stations"]}
    labels = {m["id"]: m["label"] for m in spec["models"]}
    base = cfg["line"]["base_rate_vph"]
    user = next(m for m in reversed(thread["messages"]) if m["role"] == "user")
    parsed = parse_request(cfg, user["text"], thread.get("order"))
    if not parsed["order"]:
        models = ", ".join(m["label"] for m in spec["models"])
        yield "final", {"text": f"Je n'ai pas trouvé de quantité de véhicules dans ta demande. {HELP}\n\n"
                                f"Modèles connus : {models}. Délai : jusqu'à {cal['max_days']} jours."}
        return
    try:
        order = planning.normalize_order(cfg, parsed["order"])
    except TwinError as e:
        yield "final", {"text": f"Demande impossible à simuler : {e} {HELP}"}
        return
    prefs = parsed["prefs"]

    # 1. Compréhension
    prod_min = order["available_min"] - order["shifts"] * cal["break_duration_min"]
    required = order["total_qty"] / max(1, prod_min) * 60
    detail = ", ".join(f"{_fr(ln['qty'])} {labels[ln['model']]}" for ln in order["lines"])
    days_txt = _fr(order["days"], 0 if float(order["days"]).is_integer() else 1)
    text = (f"{_fr(order['total_qty'])} véhicules ({detail}) en {days_txt} jour(s), {order['shifts']} poste(s) de "
            f"{cal['shift_min'] // 60} h : {_fr(prod_min)} min de production hors pauses, soit {_fr(required, 1)} véh/h "
            f"en moyenne (cadence nominale de la ligne : {_fr(base)} véh/h).")
    if parsed["notes"]:
        text += " Hypothèses : " + " ; ".join(parsed["notes"]) + "."
    if prefs:
        text += " Contraintes : " + ", ".join(PREF_LABELS[p] for p in prefs) + "."
    yield "step", {"kind": "understand", "title": "Compréhension de la demande", "text": text}

    # 2. Analyse du mix
    factors = planning.mix_factors(cfg, order)
    eff = {sid: nominal_cap[sid] / factors[sid] for sid in factors}
    bott = min(eff, key=eff.get)
    heavy = sorted(factors, key=factors.get, reverse=True)[:3]
    text = ("Contenu de travail du mix : " + ", ".join(f"{names[s]} ×{_fr(factors[s], 2)}" for s in heavy) + ". "
            f"Goulot attendu : {names[bott]}, {_fr(eff[bott], 1)} véh/h au réglage nominal")
    if eff[bott] < base:
        text += (f", sous la cadence ligne de {_fr(base)} véh/h : à cadence nominale, il travaillerait en "
                 "surcadence (usure, risque de casse).")
    else:
        text += " : toutes les machines tiennent la cadence nominale."
    if required > eff[bott]:
        text += f" La demande ({_fr(required, 1)} véh/h) dépasse ce goulot : il faudra l'accélérer ou des heures sup."
    yield "step", {"kind": "analysis", "title": "Analyse du mix et des goulots", "text": text}

    # 3. Réglage nominal, puis recherche
    nominal = planning.evaluate(engine, order, {}, "Réglage nominal")
    nominal["id"] = "nominal"
    yield "step", step_from_result(nominal, names, "Simulation du réglage nominal")
    out = planning.optimize(engine, order)
    cands = out["candidates"]
    rl = spec["levers"]["rate_increase_pct"]
    ot = spec["optimizer"]["overtime_grid_min"]
    yield "step", {"kind": "search", "title": "Recherche du meilleur réglage",
                   "text": (f"{out['evaluated']} réglages simulés : cadence ligne de {rl['min']:+g} % à {rl['max']:+g} %, "
                            f"heures sup de {min(ot)} à {max(ot)} min, accélération ciblée des goulots du mix. "
                            f"Classement : délai tenu, puis risque, puis coût total."),
                   "result": {"evaluated": out["evaluated"], "top": [compact(c) for c in cands[:3]]}}

    # 4. Choix selon les préférences
    def ok(r):
        p = r["params"]
        if "no_overtime" in prefs and p["overtime_min"] > 0:
            return False
        if "no_speed" in prefs and any(v != 100 for v in p["station_speed_pct"].values()):
            return False
        return True

    pool = [r for r in cands if ok(r)]
    if prefs and len(pool) < len(cands):
        # Variantes respectant les contraintes, chiffrées par le moteur.
        seen = {(r["params"]["rate_increase_pct"], r["params"]["overtime_min"],
                 tuple(sorted(r["params"]["station_speed_pct"].items()))) for r in pool}
        for r in cands:
            if ok(r):
                continue
            p = {"rate_increase_pct": r["params"]["rate_increase_pct"],
                 "overtime_min": 0 if "no_overtime" in prefs else r["params"]["overtime_min"],
                 "station_speed_pct": {} if "no_speed" in prefs else r["params"]["station_speed_pct"]}
            n = planning.normalize_params(cfg, p)
            key = (n["rate_increase_pct"], n["overtime_min"], tuple(sorted(n["station_speed_pct"].items())))
            if key in seen:
                continue
            seen.add(key)
            v = planning.evaluate(engine, order, n, f"{r['label']} ({', '.join(PREF_LABELS[x] for x in prefs if x != 'fastest')})")
            v["id"] = f"{r['id']}_c"
            pool.append(v)
        yield "step", {"kind": "simulation", "title": "Variantes respectant tes contraintes",
                       "text": f"{len(pool)} réglages retenus après contraintes ({', '.join(PREF_LABELS[p] for p in prefs)})."}
    if not pool:
        pool = [nominal]
    if "fastest" in prefs:
        pool.sort(key=lambda r: (not r["feasible"], r["shortfall_veh"], planning.RISK_ORDER[r["risk"]] >= 2,
                                 r["completion_min"] or 10 ** 9, r["total_cost_eur"]))
    else:
        pool.sort(key=planning.rank_key)
    best = pool[0]
    yield "step", {"kind": "decision", "title": "Choix", "text": describe(best, names), "result": compact(best)}

    # 5. Réponse
    yield "final", {"text": _recommendation(best, nominal, order, names, spec, prefs),
                    "proposal": best,
                    "alternatives": [compact(r) for r in pool[1:4] if r["id"] != best["id"]]
                    + ([compact(nominal)] if best["id"] != "nominal" and all(r["id"] != "nominal" for r in pool[1:4]) else []),
                    "order": order,
                    "study": {"kind": "optimize", "results": [best] + pool[1:6], "best_id": best["id"]}}


def settings_text(res: dict, names: dict, spec: dict) -> str:
    p = res["params"]
    parts = [f"cadence ligne {p['rate_increase_pct']:+g} % ({_fr(res['line_rate_vph'], 1)} véh/h)"]
    for s in res["stations"]:
        if s["speed_pct"] != 100:
            parts.append(f"{s['name']} à {s['speed_pct']:g} % ({s['parameter'].lower()} {_fr(s['parameter_value'], 2)} "
                         f"{s['parameter_unit']})")
    if p["overtime_min"]:
        parts.append(f"jusqu'à {p['overtime_min']} min d'heures sup prévues")
    if len(parts) == 1:
        parts.append("toutes les machines au nominal")
    return ", ".join(parts)


def _recommendation(best: dict, nominal: dict, order: dict, names: dict, spec: dict, prefs: list) -> str:
    lines = []
    if best["feasible"]:
        lines.append(f"**Je recommande : {best['label'] or 'ce réglage'}.**")
        ot = f" (avec {best['overtime_used_min']} min d'heures sup)" if best["overtime_used_min"] else ""
        lines.append(f"- Délai tenu : fin {best['completion']['text']}{ot}.")
    else:
        lines.append("**Le délai n'est pas tenable avec les leviers autorisés.**")
        lines.append(f"- Au mieux ({best['label']}) : {_fr(best['produced_veh'])} véhicules sur "
                     f"{_fr(order['total_qty'])}, manque {_fr(best['shortfall_veh'])}.")
    lines.append(f"- Réglage : {settings_text(best, names, spec)}.")
    lines.append(f"- Risque {best['risk_label']}, rendement premier passage {_fr(best['first_pass_yield_pct'], 1)} %, "
                 f"coût total {_eur(best['total_cost_eur'])}.")
    lines.append(f"- Goulot : {best['bottleneck_note']}.")
    if best["id"] != "nominal":
        delta = nominal["total_cost_eur"] - best["total_cost_eur"]
        if nominal["breakdowns"]:
            b = nominal["breakdowns"][0]
            why = f"ferait casser {names.get(b['station'], b['station'])} (t = {b['min']} min)"
        elif not nominal["feasible"]:
            why = f"ne tiendrait pas le délai (manque {_fr(nominal['shortfall_veh'])} véhicules)"
        else:
            why = f"tiendrait le délai, risque {nominal['risk_label']}"
        cmp = f"{_eur(abs(delta))} de {'plus' if delta > 0 else 'moins'}" if delta else "le même coût"
        lines.append(f"- Par comparaison, le réglage nominal {why}, pour {cmp}.")
    if not best["feasible"]:
        lines.append(f"- Pistes : allonger le délai, passer à 3 postes par jour, ou ramener la commande à environ "
                     f"{_fr(best['produced_veh'])} véhicules.")
    if prefs:
        lines.append(f"- Contraintes respectées : {', '.join(PREF_LABELS[p] for p in prefs)}.")
    lines.append("")
    lines.append("Tu peux affiner : « et en 2 jours ? », « sans heures sup », « au plus vite », « ajoute 100 utilitaires ».")
    return "\n".join(lines)


def wake_text(thread: dict) -> str:
    user = next((m for m in reversed(thread["messages"]) if m["role"] == "user"), {"text": ""})
    return (f"[Jumeau numérique] Demande de planification {thread['id']} : « {user['text'][:300]} ». "
            f"Appelle planning_requests puis planning_catalog, simule avec evaluate_plan / optimize_plan "
            f"(thread_id=\"{thread['id']}\"), commente avec planning_step et réponds avec planning_reply "
            "(skill factory-twin, section Planification).")


__all__ = ["resolve_mode", "post_user_message", "open_reply", "add_step", "finish_reply", "parse_request",
           "builtin_answer", "get_thread", "thread_summary", "wake_text", "empty_doc"]
