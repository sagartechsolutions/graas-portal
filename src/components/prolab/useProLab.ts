"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/browser";
import { PRO_ASK, type ProLab as Lab, type ProPartId } from "@/lib/prolab";

/** The member's record in the Robo Lab: which benches are done, and the certificate number after all five. */
export function useProLab(on: boolean) {
  const [lab, setLab] = useState<Lab | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!on) return;
    let live = true;
    browserClient().rpc("pro_lab_state").then(({ data, error }: any) => {
      if (!live) return;
      if (error || !data?.ok) setFailed(true);
      else setLab(data.lab);
    });
    return () => {
      live = false;
    };
  }, [on]);
  const finish = useCallback(async (part: ProPartId, right: number) => {
    const { data, error } = await browserClient().rpc("pro_lab_finish", { p_part: part, p_tasks: 3, p_right: right, p_asked: PRO_ASK });
    if (error || !data?.ok) return { error: (data?.error as string) ?? "This could not be saved. Check your internet and try again." };
    setLab(data.lab);
    return { error: null, fresh: !!data.certificate_new };
  }, []);
  return { lab, failed, finish };
}
export type ProLabApi = ReturnType<typeof useProLab>;
