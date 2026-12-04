"use client";

import { useTwinData } from "@/lib/TwinProvider";

const time = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Data-quality banner: values on screen are frozen (twin unreachable or clock not advancing). */
export default function StaleBanner() {
  const { link } = useTwinData();
  if (link.status !== "offline" && link.status !== "stale") return null;
  const offline = link.status === "offline";
  return (
    <div role="alert" className="flex shrink-0 items-center gap-3 border-b border-red-300 bg-red-50 px-6 py-2 text-[13px] text-red-800">
      <span className="size-2 shrink-0 animate-pulse bg-red-600" />
      <p>
        <b>Data frozen.</b>{" "}
        {offline
          ? `The twin has not answered since ${link.since ? time(link.since) : "—"}: the values shown are the last ones received.`
          : `The clock is running but the twin has not advanced since ${link.since ? time(link.since) : "—"}: the values shown may be out of date.`}
      </p>
    </div>
  );
}
