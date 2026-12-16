"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/browser";
import type { Lab, RobotCfg, SeriesId } from "@/lib/lab";
import type { LabPack } from "@/lib/lab-lang/en";

const OFFLINE = "offline";
/** What to tell the student. The usual reason, no internet, is in their language; a reason from the database is shown as it is. */
export const saveError = (e: string, t: LabPack) => (e === OFFLINE ? t.ui.offline : e);

/** The student's Robo Lab record: which series are done, their robot, the question of the day. */
export function useLab(on: boolean) {
  const [lab, setLab] = useState<Lab | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let live = true;
    browserClient()
      .rpc("lab_state")
      .then(({ data, error }: any) => {
        if (!live) return;
        if (error || !data?.ok) setFailed(true);
        else setLab(data.lab);
      });
    return () => {
      live = false;
    };
  }, [on]);
  const call = useCallback(async (fn: string, args: Record<string, unknown>): Promise<{ error: string | null; fresh?: boolean }> => {
    const { data, error } = await browserClient().rpc(fn, args);
    if (error) return { error: OFFLINE };
    if (!data?.ok) return { error: data?.error ?? OFFLINE };
    setLab(data.lab);
    return { error: null, fresh: !!data.certificate_new };
  }, []);
  return {
    lab,
    failed,
    saveRobot: useCallback(async (p: RobotCfg) => (await call("lab_robot", { p })).error, [call]),
    finish: useCallback((s: SeriesId, right: number, asked: number) => call("lab_finish", { p_series: s, p_right: right, p_asked: asked }), [call]),
    day: useCallback(() => call("lab_day", {}), [call]),
  };
}
export type LabApi = ReturnType<typeof useLab>;
