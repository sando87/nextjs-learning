"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type ChartControlsVisibility = {
  visible: boolean;
  toggle: () => void;
};

const ChartControlsVisibilityContext =
  createContext<ChartControlsVisibility | null>(null);

export function ScheduleControlsVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [visible, setVisible] = useState(true);

  return (
    <ChartControlsVisibilityContext.Provider
      value={{ visible, toggle: () => setVisible((current) => !current) }}
    >
      {children}
    </ChartControlsVisibilityContext.Provider>
  );
}

export function useChartControlsVisible() {
  const value = useContext(ChartControlsVisibilityContext);
  if (!value) {
    throw new Error("Chart controls visibility is missing a provider");
  }
  return value;
}

/** 프로젝트 제목 행의 Settings 옆에 둔다 */
export function ChartControlsToggle() {
  const { visible, toggle } = useChartControlsVisible();

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-full border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700"
    >
      {visible ? "Hide" : "Show"}
    </button>
  );
}
