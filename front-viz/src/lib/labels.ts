// Human-readable English labels for the twin's codes (station reasons, flow states, alarm states).
// The UI never shows a raw code such as "breakdown" or "weld.fault = True".

/* eslint-disable @typescript-eslint/no-explicit-any */

export const STATUS_LABEL: Record<string, string> = {
  normal: "Normal",
  warning: "Warning",
  critical: "Critical",
  stopped: "Stopped",
  unknown: "No data",
  info: "Info",
};

export const FLOW_LABEL: Record<string, string> = {
  running: "Running",
  starved: "Starved (waiting for parts)",
  blocked: "Blocked (downstream full)",
  break: "Shift break",
  down: "Stopped",
};

export const REASON_LABEL: Record<string, string> = {
  breakdown: "Breakdown",
  safety_fault: "Safety fault",
  interlock: "PLC interlock",
  starved: "Starved",
  blocked: "Blocked",
  stop: "Stopped by operator",
  repair: "Under repair",
  maintenance: "Preventive maintenance",
  break: "Shift break",
};

export const ALARM_STATE_LABEL: Record<string, string> = {
  active_unack: "Active · unacknowledged",
  active_ack: "Active · acknowledged",
  rtn_unack: "Returned to normal · unacknowledged",
  cleared: "Cleared",
};

export const SEVERITY_LABEL: Record<string, string> = { critical: "Critical", warning: "Warning", info: "Info" };

export const RISK_LABEL: Record<string, string> = { low: "Low", medium: "Medium", high: "High", failure: "Breakdown" };

/** A station `reason` is either a known code or a variable id (the worst variable): show its label. */
export function reasonLabel(reason: string | null | undefined, variables?: any[]): string | null {
  if (!reason) return null;
  if (REASON_LABEL[reason]) return REASON_LABEL[reason];
  const v = variables?.find((x) => x.id === reason);
  return v ? `${v.machine_label ? `${v.machine_label} · ` : ""}${v.label}` : reason;
}

/** "t = 125 min" → "2 h 05" style duration, for alarm and fault ages. */
export function minutes(min: number): string {
  if (min < 60) return `${Math.max(0, Math.round(min))} min`;
  return `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")}`;
}
