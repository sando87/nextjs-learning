"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type PlanRangeSelection = {
  taskId: string | null;
  rangeId: string | null;
  select: (taskId: string, rangeId: string) => void;
  clear: () => void;
};

const PlanRangeSelectionContext = createContext<PlanRangeSelection | null>(null);

export function PlanRangeSelectionProvider({ children }: { children: ReactNode }) {
  const [taskId, setTaskId] = useState<string | null>(null);
  const [rangeId, setRangeId] = useState<string | null>(null);

  const select = useCallback((nextTaskId: string, nextRangeId: string) => {
    setTaskId(nextTaskId);
    setRangeId(nextRangeId);
  }, []);

  const clear = useCallback(() => {
    setTaskId(null);
    setRangeId(null);
  }, []);

  const value = useMemo(
    () => ({ taskId, rangeId, select, clear }),
    [taskId, rangeId, select, clear],
  );

  return (
    <PlanRangeSelectionContext.Provider value={value}>
      {children}
    </PlanRangeSelectionContext.Provider>
  );
}

export function usePlanRangeSelection() {
  const value = useContext(PlanRangeSelectionContext);
  if (!value) {
    throw new Error("usePlanRangeSelection must be used within provider");
  }
  return value;
}
