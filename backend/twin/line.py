"""Modèle de flux de la ligne : postes, tampons, famine, blocage, surcadence.

Quantités décimales. Un tick = 1 minute. Les postes sont mis à jour de l'amont
vers l'aval : ce qu'un poste dépose dans son tampon de sortie est disponible
pour le poste suivant dans le même tick.
"""

from __future__ import annotations

EPS = 1e-9


def station_order(cfg: dict) -> list[str]:
    return [s["id"] for s in cfg["line"]["stations"]]


def buffer_maps(cfg: dict) -> tuple[dict, dict]:
    """Retourne ({station: tampon d'entrée}, {station: tampon de sortie})."""
    in_buf, out_buf = {}, {}
    for b in cfg["line"]["buffers"]:
        out_buf[b["from"]] = b["id"]
        in_buf[b["to"]] = b["id"]
    return in_buf, out_buf


def target_rate_vph(cfg: dict, state: dict) -> float:
    """Cadence visée R = base * (1 + x/100)."""
    return cfg["line"]["base_rate_vph"] * (1 + state["target_increase_pct"] / 100.0)


def station_cap_vph(cfg: dict, state: dict, st: dict) -> float:
    """Débit maximal du poste ce tick : min(R, 120 % du nominal, limite imposée)."""
    cap = min(target_rate_vph(cfg, state), cfg["line"]["overcapacity_factor"] * st["capacity_vph"])
    if st.get("capacity_limit_vph") is not None:
        cap = min(cap, st["capacity_limit_vph"])
    return max(0.0, cap)


def station_down(state: dict, st: dict) -> bool:
    if st.get("interlock"):
        return True
    return st.get("down_until") is not None and state["minute"] < st["down_until"]


def load_ratio(cfg: dict, state: dict, st: dict) -> float:
    """load = R / capacité nominale."""
    return target_rate_vph(cfg, state) / st["capacity_vph"]


def step_flow(cfg: dict, state: dict, damage_model: dict | None) -> float:
    """Fait produire la ligne pendant une minute. Retourne la sortie usine du tick."""
    in_buf, out_buf = buffer_maps(cfg)
    buffers = state["buffers"]
    rate_per_min = target_rate_vph(cfg, state) / 60.0
    factory_out = 0.0
    for sid in station_order(cfg):
        st = state["stations"][sid]
        if station_down(state, st):
            q = 0.0
            st["flow_state"] = "down"
            st["downtime_min"] += 1
        else:
            cap = station_cap_vph(cfg, state, st) / 60.0
            q = cap
            flow_state = "running"
            if sid in in_buf and buffers[in_buf[sid]]["level"] < q - EPS:
                q = buffers[in_buf[sid]]["level"]
                flow_state = "starved"
            if sid in out_buf:
                b = buffers[out_buf[sid]]
                space = b["max"] - b["level"]
                if space < q - EPS:
                    q = space
                    flow_state = "blocked"
            q = max(0.0, q)
            st["flow_state"] = flow_state
            st["uptime_min"] += 1
        if sid in in_buf:
            buffers[in_buf[sid]]["level"] = max(0.0, buffers[in_buf[sid]]["level"] - q)
        if sid in out_buf:
            buffers[out_buf[sid]]["level"] += q
        else:
            factory_out += q
        st["output_last"] = q
        st["produced"] += q
        if damage_model and q > 0 and rate_per_min > 0:
            load = load_ratio(cfg, state, st)
            if load > 1:
                excess = (load - 1) / damage_model["load_step"]
                # Usure pondérée par la fraction de la minute réellement produite.
                st["damage"] += excess ** 2 / damage_model["divisor_min"] * (q / rate_per_min)
    return factory_out
