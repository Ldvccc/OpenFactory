"""Moteur du jumeau numérique : horloge, ligne, scénarios, options, garde-fous."""

from __future__ import annotations

import copy
import time

from . import actions as actions_mod
from . import alarms as alarms_mod
from . import auth as auth_mod
from . import line as line_mod
from . import faults as faults_mod
from . import forecast as forecast_mod
from . import plc as plc_mod
from . import replay as replay_mod
from . import scenarios as scenarios_mod
from . import variables as variables_mod
from .config import load_config
from .errors import TwinError
from .state import new_state

__all__ = ["Engine", "TwinError"]


class Engine:
    def __init__(self, state: dict | None = None, cfg: dict | None = None, light: bool = False,
                 authorizer=None, auto_pause: bool = False):
        self.cfg = cfg or load_config()
        self.light = light  # mode allégé pour les simulations (pas d'historique ni d'alarmes)
        self.actor: str | None = None  # personne connectée qui agit (signée par l'API), non persistée
        self.authorizer = authorizer  # vérifie le jeton humain (par défaut : auth.verify_token)
        self.auto_pause = auto_pause  # service temps réel : pause automatique sur réveil de l'agent
        self.flow_only = False  # planification : flux, usure et casses seulement (pas de capteurs ni d'automates)
        if state is None:
            self.state = new_state(self.cfg)
            self.refresh()
        else:
            self.state = state
            self._upgrade_state()

    def _upgrade_state(self) -> None:
        """Met à niveau un état persisté par une version antérieure (nouvelles clés, nouvelles variables)."""
        s = self.state
        s.setdefault("dyn", {})
        s.setdefault("sensor_overrides", {})
        s.setdefault("pause", None)
        s.setdefault("faults", [])
        s.setdefault("replay", {})
        s.setdefault("impacts", [])
        s.setdefault("planning", {"studies": [], "seq": 0})
        names = {c["id"]: c["name"] for c in self.cfg["line"]["stations"]}
        for sid, st in s["stations"].items():
            st.pop("safety_stop", None)
            st.setdefault("interlock", None)
            st.setdefault("damage_peak", st.get("damage", 0.0))
            st["name"] = names.get(sid, st["name"])  # libellés suivis depuis la configuration (ex. passage en anglais)
        for al in s.get("alarms", []):
            al.setdefault("acknowledged", al["status"] == "resolved")  # alarmes antérieures : résolues = vues
            al.setdefault("acked_by", None)
            al.setdefault("acked_at_min", None)
        if set(s.get("variables", {})) != set(self.cfg["variable_defs"]):
            self.refresh()

    # ================================================================== temps
    @property
    def minute(self) -> int:
        return self.state["minute"]

    def on_break(self, t: int | None = None) -> bool:
        t = self.minute if t is None else t
        return any(b["start_min"] <= t < b["start_min"] + b["duration_min"] for b in self.state["breaks"])

    def next_break(self, t: int | None = None) -> dict | None:
        """Pause en cours ou prochaine pause."""
        t = self.minute if t is None else t
        upcoming = [b for b in self.state["breaks"] if b["start_min"] + b["duration_min"] > t]
        return min(upcoming, key=lambda b: b["start_min"]) if upcoming else None

    def shift_end(self) -> int:
        return self.cfg["line"]["shift_duration_min"]

    def target_rate_vph(self) -> float:
        return line_mod.target_rate_vph(self.cfg, self.state)

    # ================================================================== journal
    def log(self, kind: str, text: str, notify: bool = False, **data) -> dict:
        s = self.state
        s["seq"]["event"] += 1
        ev = {"seq": s["seq"]["event"], "min": self.minute, "type": kind, "text": text, "notify": notify}
        ev.update(data)
        if self.actor and "actor" not in ev and kind not in AUTO_EVENTS:
            ev["actor"] = self.actor  # journal d'audit : qui a fait quoi (pas ce que l'usine fait seule)
        s["events"].append(ev)
        limit = self.cfg["line"]["event_log_length"]
        if len(s["events"]) > limit:
            del s["events"][: len(s["events"]) - limit]
        if self.auto_pause and not self.light:
            self._maybe_auto_pause(ev)
        return ev

    # ================================================================== horloge (service temps réel)
    def _auto_pause_cfg(self) -> dict:
        return self.cfg["line"].get("auto_pause", {"enabled": False})

    def _maybe_auto_pause(self, ev: dict) -> None:
        """Fige l'horloge quand l'agent est réveillé : il analyse sans que l'usine continue de tourner."""
        ap = self._auto_pause_cfg()
        if not ap.get("enabled") or ev["type"] not in ap.get("events", []):
            return
        if not ev["notify"] and ev["type"] != "approval_requested":
            return
        pause = self.state.get("pause")
        if self.state["paused"] and pause and pause.get("by") == "human":
            return  # pause manuelle de l'humain : on n'y touche pas
        if self.state["paused"] and pause and pause.get("reason") == "auto" and pause.get("at_min") == self.minute:
            return  # déjà figée cette minute : on garde le premier motif (le plus urgent)
        self.state["paused"] = True
        self.state["pause"] = {"reason": "auto", "by": "engine", "since": time.time(), "at_min": self.minute,
                               "event": ev["text"]}

    def inject_fault(self, station: str, machine: str | None = None, duration_min: float | None = None,
                     token: str | None = None, mode: str | None = None) -> dict:
        """Panne sur un poste ou une machine (réservé à l'humain / à l'animateur de la démo)."""
        self.require_human(token)
        return faults_mod.inject(self, station, machine, duration_min, mode)

    def repair_fault(self, fault_id: str, token: str | None = None) -> dict:
        self.require_human(token)
        return faults_mod.repair(self, fault_id)

    def set_paused(self, paused: bool, by: str = "human") -> None:
        self.state["paused"] = bool(paused)
        self.state["pause"] = ({"reason": "manual", "by": by, "since": time.time(), "at_min": self.minute,
                                "event": None} if paused else None)
        self.log("clock", ("Clock paused (dialogue)." if paused else "Clock resumed.") + f" ({by})")

    def set_speed(self, speed: float) -> None:
        if isinstance(speed, bool) or not isinstance(speed, (int, float)) or not 1 <= speed <= 600:
            raise TwinError("Speed: between 1 and 600 simulated minutes per real minute.")
        self.state["speed"] = float(speed)
        self.log("clock", f"Simulation speed: x{speed:g}.")

    def _resume_after_decision(self) -> None:
        pause = self.state.get("pause")
        if self.state["paused"] and pause and pause.get("reason") == "auto":
            self.state["paused"] = False
            self.state["pause"] = None
            self.log("clock", "Clock resumed after the on-call decision.")

    def resume_if_expired(self, now: float | None = None) -> bool:
        """Reprise automatique d'une pause automatique ou de l'agent restée sans suite."""
        pause = self.state.get("pause")
        if not self.state["paused"] or not pause or pause.get("by") == "human":
            return False
        limit = self._auto_pause_cfg().get("max_real_s", 120)
        now = time.time() if now is None else now
        if now - pause.get("since", now) < limit:
            return False
        self.state["paused"] = False
        self.state["pause"] = None
        self.log("clock_auto_resumed", f"Clock resumed automatically: no decision for {limit:g} real seconds. "
                 "The escalation delay resumes.", notify=True)
        return True

    # ================================================================== tick
    def tick(self, n: int = 1) -> list[dict]:
        """Avance de n minutes simulées. Retourne les événements produits."""
        if n < 0:
            raise TwinError("The number of minutes must be positive.")
        first_seq = self.state["seq"]["event"]
        paused_before = self.state["paused"]
        for _ in range(int(n)):
            self._tick_once()
            if self.auto_pause and self.state["paused"] and not paused_before:
                break  # pause automatique : on rend la main pour que l'agent analyse
        return [e for e in self.state["events"] if e["seq"] > first_seq]

    def _tick_once(self) -> None:
        s = self.state
        t = s["minute"]
        self._run_scheduled(t)
        self._expire_limits(t)
        if self.on_break(t):
            for st in s["stations"].values():
                st["output_last"] = 0.0
                st["flow_state"] = "down" if line_mod.station_down(s, st) else "break"
                st["blocked_by"] = st["starved_by"] = None
            s["kpis"]["output_last"] = 0.0
        else:
            out = line_mod.step_flow(self.cfg, s, self.damage_model())
            faults_mod.attribute(self)
            s["kpis"]["produced"] += out
            s["kpis"]["output_last"] = out
            s["kpis"]["reference"] += self.cfg["line"]["base_rate_vph"] / 60.0
            for st in s["stations"].values():
                st["minutes_since_maintenance"] += 1
            scenarios_mod.after_production(self)
            replay_mod.step(self)
        s["minute"] = t + 1
        self._end_timers()
        scenarios_mod.check_failures(self)
        if self.flow_only:
            return
        if not self.light:
            variables_mod.step_dynamics(self)
        self.refresh()

    def damage_model(self) -> dict:
        return self.cfg["scenarios"]["overload"]["damage_model"]

    # ================================================================== état dérivé
    def refresh(self) -> None:
        """Recalcule variables, automates, statuts, garde-fous (+ alarmes hors simulation)."""
        self._compute_variables()
        if self._check_guardrails():
            self._compute_variables()
        if not self.light:
            self._post_refresh()

    def _compute_variables(self) -> None:
        vals = variables_mod.compute_values(self)
        plc_mod.scan(self, vals)
        statuses = variables_mod.compute_statuses(self.cfg, vals, self.state.get("statuses"))
        plc_mod.andon(self, vals, statuses)
        self.state["variables"] = vals
        self.state["statuses"] = statuses

    def _post_refresh(self) -> None:
        faults_mod.update(self)
        self.state["impacts"] = faults_mod.impacts(self)
        alarms_mod.update(self)
        alarms_mod.escalate_overdue(self)
        self._record_history()
        self._update_forecasts()
        self._maybe_digest()

    # ================================================================== veille et anticipation
    def _update_forecasts(self) -> None:
        """Prévisions du moteur et pré-alertes (avant que le seuil ne soit franchi)."""
        s = self.state
        items = forecast_mod.compute(self)
        s["forecasts"] = items
        seen = s.setdefault("forecast_seen", {})
        woke = s.setdefault("forecast_station_woke", {})
        p = forecast_mod.settings(self.cfg)
        for it in items:
            key = f"{it['variable']}:{it['level']}"
            last = seen.get(key)
            already = it["level"] != "breakdown" and s["statuses"].get(it["variable"]) in (
                ("warning", "critical") if it["level"] == "warning" else ("critical",))
            if (last is None or self.minute - last > p["cooldown_min"]) and not already:
                # Une seule pré-alerte réveille l'agent par poste et par fenêtre : les suivantes sont journalisées.
                last_woke = woke.get(it["station"], -10_000)
                recent = last_woke != self.minute and self.minute - last_woke <= p["station_cooldown_min"]
                self.log("early_warning", f"Forecast: {it['text']}", notify=not recent, variable=it["variable"],
                         level=it["level"], eta_min=it["eta_min"], at_min=it["at_min"], station=it["station"])
                if not recent:
                    woke[it["station"]] = self.minute
            seen[key] = self.minute
        for key in [k for k, m in seen.items() if self.minute - m > 60]:
            del seen[key]

    def _maybe_digest(self) -> None:
        """Point de veille périodique : réveille l'agent même quand tout va bien (sans figer l'horloge)."""
        every = self.cfg["line"].get("watch", {}).get("digest_every_min", 0)
        s = self.state
        if not every or self.minute == 0 or self.minute % every or s.get("last_digest_min") == self.minute:
            return
        s["last_digest_min"] = self.minute
        k = s["kpis"]
        alarms = [a for a in s["alarms"] if a["status"] == "open"]
        not_green = [f"{st['name']} ({s['variables'].get(sid + '.andon')})" for sid, st in s["stations"].items()
                     if s["variables"].get(f"{sid}.andon") not in ("green", "blue")]
        fc = s.get("forecasts", [])
        text = (f"Watch point minute {self.minute}: output {k['output_last'] * 60:.0f} veh/h, gap "
                f"{k['produced'] - k['reference']:+.1f} veh, {len(alarms)} open alarm(s), {len(fc)} forecast(s)"
                + (f" ({'; '.join(f['variable'] + ' in ~' + format(f['eta_min'], '.0f') + ' min' for f in fc[:3])})"
                   if fc else "")
                + (f". Stations to watch: {', '.join(not_green)}." if not_green else ". All stations are green."))
        self.log("digest", text, notify=True, alarms=len(alarms), forecasts=len(fc))

    def _record_history(self) -> None:
        limit = self.cfg["line"]["history_length"]
        hist = self.state["history"]
        m = self.minute
        for vid, v in self.state["variables"].items():
            h = hist.setdefault(vid, [])
            if h and h[-1]["min"] == m:
                h[-1]["value"] = v
            else:
                h.append({"min": m, "value": v})
                if len(h) > limit:
                    del h[: len(h) - limit]

    # ================================================================== arrêts
    def _run_scheduled(self, t: int) -> None:
        due = [x for x in self.state["scheduled"] if x["at"] <= t]
        if due:
            self.state["scheduled"] = [x for x in self.state["scheduled"] if x["at"] > t]
            for item in due:
                actions_mod.start_intervention(self, item["action"], item["source"])

    def _expire_limits(self, t: int) -> None:
        for st in self.state["stations"].values():
            until = st.get("capacity_limit_until")
            if until is not None and t >= until:
                st["capacity_limit_vph"] = None
                st["capacity_limit_until"] = None
                self.log("capacity_restored", f"{st['name']}: rate limitation ended.", station=st["id"])

    def _end_timers(self) -> None:
        for st in self.state["stations"].values():
            if st["down_until"] is not None and self.minute >= st["down_until"]:
                reason = st["down_reason"]
                restore = st["restore_on_end"]
                st["down_until"] = None
                st["down_reason"] = None
                st["restore_on_end"] = False
                if restore:
                    self._restore_station(st["id"])
                self.log("station_restarted", f"{st['name']}: restarted after {REASON_LABELS.get(reason, reason)}.",
                         notify=True, station=st["id"], reason=reason)

    def _restore_station(self, sid: str) -> None:
        """Remise en état après réparation, casse ou maintenance."""
        st = self.state["stations"][sid]
        st["damage"] = 0.0
        st["minutes_since_maintenance"] = 0
        scenarios_mod.on_restore(self, sid)
        faults_mod.on_restore(self, sid)

    def stop_station(self, sid: str, duration_min: float, reason: str = "stop", restore: bool = False) -> None:
        st = self._station(sid)
        until = self.minute + int(round(duration_min))
        if st["down_until"] is not None and st["down_until"] >= until:
            # Déjà arrêté plus longtemps : on garde le motif en cours.
            st["restore_on_end"] = st["restore_on_end"] or restore
            return
        st["down_until"] = until
        st["down_reason"] = reason
        st["restore_on_end"] = st["restore_on_end"] or restore

    def set_capacity_limit(self, sid: str, capacity_vph: float | None, duration_min: float | None = None) -> None:
        st = self._station(sid)
        st["capacity_limit_vph"] = None if capacity_vph is None else float(capacity_vph)
        st["capacity_limit_until"] = None if duration_min is None else self.minute + int(round(duration_min))

    def _station(self, sid: str) -> dict:
        if sid not in self.state["stations"]:
            raise TwinError(f"Poste inconnu : {sid}")
        return self.state["stations"][sid]

    def escalate(self, reason: str, by: str = "engine") -> dict:
        roles = self.cfg["line"]["escalation"]["roles"]
        level = min(self.state["escalation_level"] + 1, len(roles) - 1)
        self.state["escalation_level"] = level
        return self.log("escalation", f"Escalade vers {roles[level]} : {reason}", notify=True,
                        role=roles[level], by=by)

    # ================================================================== scénarios
    def inject(self, scenario: str, params: dict | None = None) -> dict:
        return scenarios_mod.inject(self, scenario, params)

    def standard_options(self) -> list[dict]:
        return scenarios_mod.standard_options(self)

    def expand_option(self, option: dict) -> dict:
        """Option standard référencée par son id, ou option libre {id, label, actions}."""
        if not isinstance(option, dict):
            raise TwinError("An option must be a JSON object.")
        if "actions" not in option:
            std = {o["id"]: o for o in self.standard_options()}
            if option.get("id") not in std:
                raise TwinError(f"Unknown standard option: {option.get('id')!r} (possible: {', '.join(std)}).")
            return std[option["id"]]
        # Option libre : le moteur ignore tout coût ou garde-fou fourni par l'appelant.
        acts = option["actions"]
        if not isinstance(acts, list):
            raise TwinError("'actions' must be a list.")
        return {"id": str(option.get("id", "custom")), "label": str(option.get("label", "Custom option")),
                "actions": acts}

    def apply_option(self, option: dict, source: str) -> list[dict]:
        """Exécute une option (après validation humaine, ou sur une copie en simulation)."""
        resolved = [actions_mod.normalize(self, a) for a in option.get("actions", [])]
        for a in resolved:
            actions_mod.execute(self, a, source)
        extra = option.get("extra_cost_eur", 0)
        if extra:
            self.state["kpis"]["extra_costs_eur"] += extra
            self.log("cost", f"{option.get('extra_cost_label', 'Extra cost')}: €{extra}.", source=source)
        until = option.get("guardrails_until")
        until = actions_mod.resolve_template(self, until) if until is not None else None
        for g in option.get("guardrails", []):
            self.state["guardrails"].append({
                "variable": g["variable"], "op": g["op"], "value": g["value"],
                "station": g["variable"].split(".")[0], "until_min": until,
                "fallback_option": option.get("fallback_option"), "source": source,
            })
        return resolved

    def _check_guardrails(self) -> bool:
        s = self.state
        s["guardrails"] = [g for g in s["guardrails"] if g["until_min"] is None or self.minute < g["until_min"]]
        hit = next((g for g in s["guardrails"]
                    if variables_mod.compare(s["variables"].get(g["variable"]), g["op"], g["value"])), None)
        if hit is None:
            return False
        src = hit["source"]
        s["guardrails"] = [g for g in s["guardrails"] if g["source"] != src]
        s["scheduled"] = [x for x in s["scheduled"] if x["source"] != src]
        self.set_capacity_limit(hit["station"], None)
        value = s["variables"].get(hit["variable"])
        self.log("guardrail_triggered", f"Guardrail triggered: {hit['variable']} = {value} ({hit['op']} {hit['value']}). "
                 f"Falling back to option {hit['fallback_option']}.", notify=True, variable=hit["variable"],
                 value=value, source=src)
        if hit["fallback_option"]:
            fallback = next(o for o in self.standard_options() if o["id"] == hit["fallback_option"])
            self.apply_option(fallback, source=f"{src}:fallback")
        return True

    # ================================================================== simulation
    def horizon(self, horizon_min: int | None = None) -> int:
        if horizon_min is not None:
            return max(self.minute, int(horizon_min))
        end = self.shift_end()
        return end if self.minute < end else self.minute + 60

    def simulate(self, options: list[dict] | None = None, horizon_min: int | None = None) -> dict:
        """Joue chaque option sur une copie profonde. Ne modifie jamais l'état réel."""
        opts = self.standard_options() if options is None else [self.expand_option(o) for o in options]
        end = self.horizon(horizon_min)
        results, unavailable = [], []
        for o in opts:
            try:
                results.append(self.simulate_option(o, end))
            except TwinError as exc:
                # Option standard devenue impossible (ex. « à la prochaine pause » après la dernière
                # pause du poste) : elle est écartée et signalée, les autres restent comparables.
                if options is not None:
                    raise
                unavailable.append({"id": o.get("id"), "label": o.get("label"), "reason": str(exc)})
        out = {
            "from_min": self.minute,
            "horizon_min": end,
            "reference_rate_vph": self.cfg["line"]["base_rate_vph"],
            "vehicle_value_eur": self.cfg["line"]["vehicle_value_eur"],
            "options": results,
        }
        if unavailable:
            out["unavailable"] = unavailable
        return out

    def simulate_option(self, option: dict, end: int | None = None) -> dict:
        end = self.horizon() if end is None else end
        sim = self.clone(light=True)
        first = sim.state["seq"]["event"]
        extra0 = sim.state["kpis"]["extra_costs_eur"]
        resolved = sim.apply_option(option, source="simulation")
        sim.refresh()
        sim.tick(max(0, end - sim.minute))
        events = [e for e in sim.state["events"] if e["seq"] > first]
        k = sim.state["kpis"]
        value = self.cfg["line"]["vehicle_value_eur"]
        delta = k["produced"] - k["reference"]
        lost = max(0.0, -delta)
        extra = k["extra_costs_eur"] - extra0
        breakdowns = [{"station": e["station"], "min": e["min"]} for e in events if e["type"] == "breakdown"]
        triggers = [{"variable": e["variable"], "value": e["value"], "min": e["min"]}
                    for e in events if e["type"] == "guardrail_triggered"]
        peaks = {sid: round(st.get("damage_peak", 0.0), 3) for sid, st in sim.state["stations"].items()}
        warn = self.damage_model()["warning"]
        if breakdowns:
            risk = "failure"
        elif triggers:
            risk = "high"
        elif option.get("guardrails") or any(p >= warn for p in peaks.values()):
            risk = "medium"
        else:
            risk = "low"
        return {
            "id": option.get("id"),
            "label": option.get("label"),
            "actions": resolved,
            "guardrails": option.get("guardrails", []),
            "fallback_option": option.get("fallback_option"),
            "produced_veh": round(k["produced"], 1),
            "reference_veh": round(k["reference"], 1),
            "delta_veh": round(delta, 1),
            "vehicles_lost": round(lost, 1),
            "lost_value_eur": round(lost * value),
            "delta_value_eur": round(delta * value),
            "extra_cost_eur": round(extra),
            "total_cost_eur": round(lost * value + extra),
            "net_eur": round(delta * value - extra),
            "breakdowns": breakdowns,
            "guardrail_triggers": triggers,
            "damage_peak": peaks,
            "risk": risk,
            "risk_label": RISK_LABELS[risk],
            "end_buffers_veh": {b: round(v["level"], 1) for b, v in sim.state["buffers"].items()},
        }

    # ================================================================== divers
    def clone(self, light: bool = True) -> "Engine":
        return Engine(copy.deepcopy(self.state), self.cfg, light=light)

    def reset(self) -> None:
        self.state = new_state(self.cfg)
        self.refresh()
        self.log("reset", "Plant reset to its initial state.")

    def new_shift(self) -> None:
        """Start the next shift: fresh line state, but the operator chat carries over."""
        chat, seq = self.state.get("chat", []), self.state.get("shift_seq", 0)
        self.state = new_state(self.cfg)
        self.state["chat"], self.state["shift_seq"] = chat, seq + 1
        self.refresh()
        self.log("reset", "Shift over: a new shift starts (automatic rollover).")

    # ================================================================== validation humaine
    def require_human(self, token: str | None) -> None:
        check = self.authorizer or auth_mod.verify_token
        if not token or not check(token):
            raise TwinError("Refused: human token missing or invalid. Only the on-call operator can approve, reject, "
                            "inject a fault or reset the plant.")

    def propose(self, option: dict, rationale: str | None = None) -> dict:
        """Prépare une action : simule, puis la met en attente de validation humaine si nécessaire."""
        opt = self.expand_option(option)
        result = self.simulate_option(opt)  # valide aussi les actions et leurs bornes
        needs = bool(opt.get("guardrails") or opt.get("extra_cost_eur")) or any(
            actions_mod.requires_approval(self.cfg, a) for a in result["actions"])
        s = self.state
        s["seq"]["action"] += 1
        rec = {
            "id": f"act-{s['seq']['action']:03d}", "option_id": opt["id"], "label": opt["label"],
            "option": copy.deepcopy(opt), "actions": result["actions"], "requires_approval": needs,
            "status": "pending" if needs else "executed", "created_at_min": self.minute,
            "decided_at_min": None, "decided_by": None, "rationale": rationale, "reason": None,
            "guardrails": opt.get("guardrails", []), "fallback_option": opt.get("fallback_option"),
            "simulation": result, "escalated": False,
        }
        if needs:
            for other in s["actions"]:
                if other["status"] == "pending":
                    other["status"] = "superseded"
                    other["decided_at_min"] = self.minute
            s["agent"]["step"] = "awaiting_approval"
            s["agent"]["recommendation"] = opt["id"]
            self.log("approval_requested", f"Action {rec['id']} awaiting human approval: {rec['label']}.",
                     action_id=rec["id"])
        else:
            self.apply_option(opt, source=rec["id"])
            rec["decided_at_min"] = self.minute
            rec["decided_by"] = "engine"
            self._close_request()
            self.log("action_recorded", f"Action {rec['id']} applied without approval (no sensitive "
                     f"action): {rec['label']}.", action_id=rec["id"])
        s["actions"].append(rec)
        if len(s["actions"]) > 50:
            del s["actions"][: len(s["actions"]) - 50]
        self.refresh()
        return rec

    def apply(self, action: dict, rationale: str | None = None) -> dict:
        """Applique une action unique : exécutée si elle est libre, sinon mise en attente de validation."""
        if not isinstance(action, dict) or action.get("type") not in actions_mod.action_specs(self.cfg):
            raise TwinError(f"Action not allowed: {action!r}.")
        label = actions_mod.action_specs(self.cfg)[action["type"]]["label"]
        return self.propose({"id": "custom", "label": label, "actions": [action]}, rationale)

    def _find_action(self, action_id: str) -> dict:
        rec = next((r for r in self.state["actions"] if r["id"] == action_id), None)
        if rec is None:
            raise TwinError(f"Unknown action: {action_id}.")
        if rec["status"] != "pending":
            raise TwinError(f"Action {action_id} is not pending (status: {rec['status']}).")
        return rec

    def approve(self, action_id: str, token: str | None = None) -> dict:
        self.require_human(token)
        rec = self._find_action(action_id)
        opt = copy.deepcopy(rec["option"])
        for a in opt.get("actions", []):
            if isinstance(a.get("at_min"), (int, float)) and a["at_min"] < self.minute:
                a["at_min"] = self.minute
        rec["actions"] = self.apply_option(opt, source=rec["id"])
        rec["status"] = "approved"
        rec["decided_at_min"] = self.minute
        rec["decided_by"] = "human"
        rec["decided_by_name"] = self.actor
        self.state["agent"]["step"] = "monitoring"
        self._close_request()
        self.log("action_approved", f"Action {rec['id']} approved by the on-call operator and applied: {rec['label']}.",
                 notify=True, action_id=rec["id"])
        self._resume_after_decision()
        self.refresh()
        return rec

    def reject(self, action_id: str, token: str | None = None, reason: str | None = None) -> dict:
        self.require_human(token)
        rec = self._find_action(action_id)
        rec["status"] = "rejected"
        rec["decided_at_min"] = self.minute
        rec["decided_by"] = "human"
        rec["decided_by_name"] = self.actor
        rec["reason"] = reason
        self.state["agent"]["step"] = "rejected"
        self._close_request()
        self.log("action_rejected", f"Action {rec['id']} rejected by the on-call operator"
                 f"{': ' + reason if reason else ''}.", notify=True, action_id=rec["id"])
        self._resume_after_decision()
        self.refresh()
        return rec

    def _close_request(self) -> None:
        sc = self.state.get("scenario")
        if sc and sc.get("request_open"):
            sc["request_open"] = False

    # ================================================================== terrain et agent
    def force_sensor(self, variable: str, value, token: str | None = None) -> None:
        """Simule un signal terrain TOR (arrêt d'urgence, porte, incendie...). Réservé à l'humain."""
        self.require_human(token)
        d = self.cfg["variable_defs"].get(variable)
        if d is None or d["type"] != "tor" or not isinstance(value, bool):
            raise TwinError("Only digital (on/off) variables can be forced, with true or false.")
        overrides = self.state["sensor_overrides"]
        if value == d["normal"]:
            overrides.pop(variable, None)
        else:
            overrides[variable] = value
        self.log("sensor_forced", f"Field signal forced: {d['label']} ({variable}) = {'yes' if value else 'no'}.", variable=variable, value=value)
        self.refresh()

    def add_chat(self, author: str, text: str) -> dict:
        if author not in ("agent", "human") or not isinstance(text, str) or not text.strip() or len(text) > 2000:
            raise TwinError("Invalid message (author agent or human, text of 1 to 2000 characters).")
        msg = {"min": self.minute, "author": author, "text": text.strip()}
        self.state["chat"].append(msg)
        del self.state["chat"][:-100]
        # Aussi dans le journal d'événements : le front affiche le dialogue agent / astreinte.
        self.log("chat", msg["text"], author=author)
        return msg

    def add_trace(self, step: str, text: str) -> dict:
        allowed = ("observe", "diagnose", "simulate", "recommend", "notify", "monitor", "escalate")
        if step not in allowed or not text or len(text) > 1000:
            raise TwinError(f"Invalid step (possible: {', '.join(allowed)}) or text too long.")
        item = {"min": self.minute, "step": step, "text": text}
        agent = self.state["agent"]
        agent["trace"].append(item)
        del agent["trace"][:-100]
        if agent["step"] not in ("awaiting_approval",):
            agent["step"] = step
        self.log("agent_trace", text, step=step)
        return item

    def set_diagnosis(self, root_cause: str, confidence: float, evidence: list[str]) -> dict:
        if not root_cause or not 0 <= float(confidence) <= 1:
            raise TwinError("Invalid diagnosis: root cause required and confidence between 0 and 1.")
        diag = {"root_cause": root_cause, "confidence": float(confidence), "evidence": list(evidence)[:10],
                "at_min": self.minute}
        self.state["agent"]["diagnosis"] = diag
        self.log("agent_diagnosis", f"Diagnosis: {root_cause} (confidence {round(100 * float(confidence))} %)."
                 + (f" Evidence: {'; '.join(diag['evidence'])}." if diag["evidence"] else ""), step="diagnose")
        return diag

    def delta_veh(self) -> float:
        k = self.state["kpis"]
        return k["produced"] - k["reference"]


# Événements produits par l'usine elle-même (jamais signés par la personne dont la commande les a déclenchés).
AUTO_EVENTS = {
    "alarm_raised", "alarm_worsened", "alarm_resolved", "breakdown", "early_warning", "digest", "station_restarted",
    "capacity_restored", "interlock", "interlock_cleared", "guardrail_triggered", "scenario_resolved",
    "clock_auto_resumed", "escalation", "intervention_started",
}

REASON_LABELS = {
    "stop": "stop",
    "repair": "repair",
    "maintenance": "maintenance",
    "breakdown": "breakdown",
}

RISK_LABELS = {
    "failure": "Breakdown certain in this scenario",
    "high": "Guardrail triggered: fallback needed",
    "medium": "Monitoring required",
    "low": "Low",
}
