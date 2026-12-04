"""Serveur Modbus TCP en lecture seule (bibliothèque standard).

Un esclave par automate de poste (unité 1 à 6, dans l'ordre de la ligne) et un superviseur
de ligne (unité 100). Les écritures sont refusées : toute commande passe par le moteur et
la validation humaine.

  FC1 coils             sorties automate : run_cmd, fault, andon_*, interlock
  FC2 discrete inputs   variables TOR du poste
  FC3 holding registers grandeurs de poste (débit, capacité, tampon, état...) et codes enum
  FC4 input registers   variables analogiques du poste
Registres : float32 big-endian (mot de poids fort en premier), 2 registres par valeur.
"""

from __future__ import annotations

import json
import os
import socket
import socketserver
import struct
import threading

from . import line as line_mod
from .config import load_config

READ_BITS = (1, 2)
READ_REGS = (3, 4)
WRITE_FCS = (5, 6, 15, 16)
FLOW_CODES = {"running": 0, "starved": 1, "blocked": 2, "down": 3, "break": 4}
ANDON = ("green", "orange", "red", "blue")


# ---------------------------------------------------------------- table d'adresses
def build_map(cfg: dict) -> dict:
    defs = cfg["variable_defs"]
    units: dict = {}
    for i, sid in enumerate(line_mod.station_order(cfg), start=1):
        mine = [d for d in defs.values() if d["station"] == sid]
        coils = [("run_cmd", "Commande de marche"), ("fault", "Défaut automate")] + \
                [(f"andon_{c}", f"Andon {c}") for c in ANDON] + [("interlock", "Verrouillage actif")]
        hr = [("throughput_vph", "Débit", "véh/h"), ("capacity_vph", "Capacité nominale", "véh/h"),
              ("effective_capacity_vph", "Capacité disponible", "véh/h"),
              ("buffer_out_veh", "Tampon de sortie", "véh"), ("flow_state", "Flux (0 marche, 1 famine, "
              "2 saturé, 3 arrêt, 4 pause)", "-"), ("damage", "Usure (0-1)", "-")]
        enums = [d for d in mine if d["type"] == "enum"]
        units[i] = {
            "station": sid,
            "coils": [{"address": a, "name": n, "label": lab} for a, (n, lab) in enumerate(coils)],
            "discrete_inputs": [{"address": a, "variable": d["id"], "tag": d["tag"], "label": d["label"]}
                                for a, d in enumerate(x for x in mine if x["type"] == "tor")],
            "input_registers": [{"address": 2 * a, "variable": d["id"], "tag": d["tag"], "label": d["label"], "unit": d.get("unit"),
                                 "type": "float32"} for a, d in enumerate(x for x in mine if x["type"] == "analog")],
            "holding_registers": [{"address": 2 * a, "name": n, "label": lab, "unit": u, "type": "float32"}
                                  for a, (n, lab, u) in enumerate(hr)] +
                                 [{"address": 2 * (len(hr) + a), "variable": d["id"], "label": d["label"],
                                   "type": "float32", "codes": {k: c for c, k in enumerate(d.get("values", {}))}}
                                  for a, d in enumerate(enums)],
        }
    line_fields = [("sim_minute", "Minute simulée", "min"), ("target_rate_vph", "Cadence visée", "véh/h"),
                   ("throughput_vph", "Sortie usine", "véh/h"), ("vehicles_produced", "Véhicules produits", "véh"),
                   ("reference_veh", "Référence", "véh"), ("delta_veh", "Écart", "véh"),
                   ("extra_costs_eur", "Coûts supplémentaires", "€"), ("target_increase_pct", "Augmentation", "%"),
                   ("on_break", "Pause équipe (0/1)", "-"), ("paused", "Horloge en pause (0/1)", "-"),
                   ("open_alarms", "Alarmes ouvertes", "-")]
    unit_id = cfg.get("plc", {}).get("modbus", {}).get("line_unit_id", 100)
    units[unit_id] = {"station": None, "holding_registers": [
        {"address": 2 * a, "name": n, "label": lab, "unit": u, "type": "float32"} for a, (n, lab, u) in enumerate(line_fields)]}
    return units


# ---------------------------------------------------------------- valeurs
def table_values(cfg: dict, state: dict, unit_map: dict, table: str) -> list:
    vals = state["variables"]
    if unit_map["station"] is None:
        k = state["kpis"]
        on_break = any(b["start_min"] <= state["minute"] < b["start_min"] + b["duration_min"] for b in state["breaks"])
        fields = {"sim_minute": state["minute"], "target_rate_vph": line_mod.target_rate_vph(cfg, state),
                  "throughput_vph": k["output_last"] * 60, "vehicles_produced": k["produced"],
                  "reference_veh": k["reference"], "delta_veh": k["produced"] - k["reference"],
                  "extra_costs_eur": k["extra_costs_eur"], "target_increase_pct": state["target_increase_pct"],
                  "on_break": float(on_break), "paused": float(state["paused"]),
                  "open_alarms": float(sum(a["status"] == "open" for a in state["alarms"]))}
        return [float(fields[e["name"]]) for e in unit_map[table]]
    sid = unit_map["station"]
    st = state["stations"][sid]
    if table == "discrete_inputs":
        return [bool(vals.get(e["variable"])) for e in unit_map[table]]
    if table == "input_registers":
        return [float(vals.get(e["variable"]) or 0.0) for e in unit_map[table]]
    if table == "coils":
        andon = vals.get(f"{sid}.andon")
        bits = {"run_cmd": bool(vals.get(f"{sid}.run_cmd")), "fault": bool(vals.get(f"{sid}.fault")),
                "interlock": st.get("interlock") is not None}
        bits.update({f"andon_{c}": andon == c for c in ANDON})
        return [bits[e["name"]] for e in unit_map[table]]
    out_buf = next((b for b in state["buffers"].values() if b["from"] == sid), None)
    fields = {"throughput_vph": st["output_last"] * 60, "capacity_vph": st["capacity_vph"],
              "effective_capacity_vph": line_mod.station_cap_vph(cfg, state, st),
              "buffer_out_veh": out_buf["level"] if out_buf else 0.0,
              "flow_state": FLOW_CODES.get(st["flow_state"], 3), "damage": st["damage"]}
    out = []
    for e in unit_map[table]:
        if "codes" in e:
            out.append(float(e["codes"].get(vals.get(e["variable"]), -1)))
        else:
            out.append(float(fields[e["name"]]))
    return out


def floats_to_registers(values: list[float]) -> list[int]:
    regs = []
    for v in values:
        hi, lo = struct.unpack(">HH", struct.pack(">f", v))
        regs += [hi, lo]
    return regs


def registers_to_floats(regs: list[int]) -> list[float]:
    return [struct.unpack(">f", struct.pack(">HH", regs[i], regs[i + 1]))[0] for i in range(0, len(regs) - 1, 2)]


# ---------------------------------------------------------------- source d'état
class StateSource:
    """Lit l'état persisté sans verrou (écriture atomique côté moteur), avec cache par date."""

    def __init__(self, store, cfg: dict):
        self.store, self.cfg = store, cfg
        self._mtime = None
        self._state = None
        self._lock = threading.Lock()

    def snapshot(self) -> dict:
        with self._lock:
            path = self.store.state_path
            try:
                mtime = os.stat(path).st_mtime_ns
                if mtime != self._mtime:
                    with open(path, encoding="utf-8") as f:
                        self._state = json.load(f)
                    self._mtime = mtime
            except (OSError, ValueError):
                if self._state is None:
                    from .engine import Engine
                    self._state = Engine(cfg=self.cfg).state
            return self._state


# ---------------------------------------------------------------- protocole
class ModbusLogic:
    def __init__(self, source: StateSource, cfg: dict):
        self.source, self.cfg = source, cfg
        self.map = build_map(cfg)

    def process(self, unit: int, pdu: bytes) -> bytes:
        if not pdu:
            return bytes([0x80, 0x03])
        fc = pdu[0]
        if fc in WRITE_FCS:
            return bytes([fc | 0x80, 0x01])  # lecture seule
        if fc not in READ_BITS + READ_REGS:
            return bytes([fc | 0x80, 0x01])
        if len(pdu) < 5:
            return bytes([fc | 0x80, 0x03])
        if unit not in self.map:
            return bytes([fc | 0x80, 0x0B])
        address, count = struct.unpack(">HH", pdu[1:5])
        limit = 2000 if fc in READ_BITS else 125
        if not 1 <= count <= limit:
            return bytes([fc | 0x80, 0x03])
        table = {1: "coils", 2: "discrete_inputs", 3: "holding_registers", 4: "input_registers"}[fc]
        unit_map = self.map[unit]
        if table not in unit_map:
            return bytes([fc | 0x80, 0x02])
        values = table_values(self.cfg, self.source.snapshot(), unit_map, table)
        if fc in READ_BITS:
            if address + count > len(values):
                return bytes([fc | 0x80, 0x02])
            bits = values[address:address + count]
            data = bytearray((count + 7) // 8)
            for i, b in enumerate(bits):
                if b:
                    data[i // 8] |= 1 << (i % 8)
            return bytes([fc, len(data)]) + bytes(data)
        regs = floats_to_registers(values)
        if address + count > len(regs):
            return bytes([fc | 0x80, 0x02])
        chunk = regs[address:address + count]
        return bytes([fc, 2 * count]) + struct.pack(f">{count}H", *chunk)


def _recv_exact(sock: socket.socket, n: int) -> bytes | None:
    buf = b""
    while len(buf) < n:
        part = sock.recv(n - len(buf))
        if not part:
            return None
        buf += part
    return buf


class _Handler(socketserver.BaseRequestHandler):
    def handle(self):
        logic: ModbusLogic = self.server.logic
        while True:
            header = _recv_exact(self.request, 7)
            if header is None:
                return
            tid, pid, length, unit = struct.unpack(">HHHB", header)
            if pid != 0 or not 2 <= length <= 254:
                return
            pdu = _recv_exact(self.request, length - 1)
            if pdu is None:
                return
            resp = logic.process(unit, pdu)
            self.request.sendall(struct.pack(">HHHB", tid, 0, len(resp) + 1, unit) + resp)


class ModbusServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, address, logic: ModbusLogic):
        super().__init__(address, _Handler)
        self.logic = logic


def make_server(store, host: str = "127.0.0.1", port: int = 5020, cfg: dict | None = None) -> ModbusServer:
    cfg = cfg or load_config()
    return ModbusServer((host, port), ModbusLogic(StateSource(store, cfg), cfg))


# ---------------------------------------------------------------- client minimal (tests, diagnostic)
def read(host: str, port: int, unit: int, fc: int, address: int, count: int, timeout: float = 5.0):
    with socket.create_connection((host, port), timeout=timeout) as s:
        pdu = struct.pack(">BHH", fc, address, count)
        s.sendall(struct.pack(">HHHB", 1, 0, len(pdu) + 1, unit) + pdu)
        header = _recv_exact(s, 7)
        _, _, length, _ = struct.unpack(">HHHB", header)
        body = _recv_exact(s, length - 1)
    if body[0] & 0x80:
        raise ValueError(f"Exception Modbus {body[1]:#04x}")
    if fc in READ_BITS:
        data = body[2:]
        return [bool(data[i // 8] >> (i % 8) & 1) for i in range(count)]
    return list(struct.unpack(f">{count}H", body[2:2 + 2 * count]))
