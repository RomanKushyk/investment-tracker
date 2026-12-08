import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { getRelativeCoordinate, useActiveTooltipDataPoints, usePlotArea } from 'recharts';
import type { MouseHandlerDataParam, PlotArea } from 'recharts';

import { useIsDesktop } from './useIsDesktop';

type Probe = (plot: PlotArea | undefined, pinned: readonly unknown[] | undefined) => void;

export interface TooltipPin {
  /** `'hover'` at md and up, and below it during a keyboard walk after a released pin. */
  trigger: 'hover' | 'click';
  /** The `<Tooltip>`'s `active`: `false` while a pin is released, else recharts decides. */
  active: false | undefined;
  /** For the active dots, which read recharts' own click state and outlive `active={false}`. */
  released: boolean;
  /** The chart's `onClick`. */
  onClick: (data: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => void;
  /** Handed to `<TapPinPlot>` inside the chart. */
  probe: Probe;
}

/** Whether a point, relative to the chart, is on its plot: off it recharts reports its last index. */
export function onPlot(plot: PlotArea | undefined, x: number, y: number): boolean {
  return (
    plot !== undefined &&
    x >= plot.x &&
    x <= plot.x + plot.width &&
    y >= plot.y &&
    y <= plot.y + plot.height
  );
}

/** What the pointer leaving the chart does to recharts: ends its hover. */
function leave(chart: Element) {
  chart.dispatchEvent(
    new MouseEvent('mouseout', { bubbles: true, relatedTarget: chart.parentElement }),
  );
}

// Tap to pin below `md` (`docs/superpowers/specs/2026-11-05-layout-refresh/charts.md`
// § Перенесено): recharts re-pins on every click and cannot clear its click state, so the release
// is held here.
export function useTooltipTrigger(data: readonly unknown[]): TooltipPin {
  const desktop = useIsDesktop();
  const [releasedPin, setReleased] = useState(false);
  // An arrow key on a released chart walks it: recharts' click state outranks the walk and
  // cannot be cleared, so the walk's tooltip triggers on hover until the next tap on the plot.
  const [walk, setWalk] = useState(false);
  const chart = useRef<{ plot?: PlotArea; pinned?: readonly unknown[] }>({});
  const probe = useCallback<Probe>((plot, pinned) => {
    chart.current = { plot, pinned };
  }, []);
  // Until a click lands on the plot, what recharts shows is its keyboard walk, never a pin.
  const clicked = useRef(false);
  // The chart a tap pinned, so a tap outside it can be told from one on its axis strip.
  const wrapper = useRef<Element | null>(null);

  const onClick = useCallback(
    ({ activeIndex }: MouseHandlerDataParam, event: MouseEvent<SVGGraphicsElement>) => {
      wrapper.current = (event.target as Element).closest('.recharts-wrapper');
      // Off the plot recharts keeps its click state and reports the old index: its own range test.
      const { plot, pinned } = chart.current;
      const { relativeX: x, relativeY: y } = getRelativeCoordinate(event);
      if (!onPlot(plot, x, y)) return;
      setWalk(false);
      const wasPinned = clicked.current;
      clicked.current = true;
      if (desktop || activeIndex == null) return;
      // recharts has moved its pin already, but the chart has not re-rendered: `pinned` is the
      // point before this tap, clamped and recorded at any width by recharts itself.
      const same = wasPinned && (pinned?.includes(data[Number(activeIndex)]) ?? false);
      setReleased((r) => !r && same);
    },
    [desktop, data],
  );

  // recharts' Escape hides its box alone; the cursor and the dot follow the release. A tap outside
  // releases on `click`, which a pan never ends in, read in capture so no bubbling handler can swallow it.
  const released = !desktop && releasedPin;
  useEffect(() => {
    if (desktop || releasedPin) return;
    const pinnedByTap = () => clicked.current && (chart.current.pinned?.length ?? 0) > 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pinnedByTap()) setReleased(true);
    };
    const onOutside = (e: Event) => {
      if (!wrapper.current?.contains(e.target as Node) && pinnedByTap()) setReleased(true);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onOutside, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onOutside, true);
    };
  }, [desktop, releasedPin]);

  useEffect(() => {
    if (desktop || !releasedPin) return;
    const onArrow = (e: KeyboardEvent) => {
      const at = wrapper.current;
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !at?.contains(e.target as Node))
        return;
      // A tap's compat mousemove leaves recharts' pointer on the plot, ranked above the walk.
      leave(at);
      clicked.current = false;
      setReleased(false);
      setWalk(true);
    };
    document.addEventListener('keydown', onArrow, true);
    return () => document.removeEventListener('keydown', onArrow, true);
  }, [desktop, releasedPin]);

  // A finger dragged over the plot leaves recharts' hover set, which a walk's `hover` trigger
  // ranks above the keys: lifting it ends that hover as the pointer leaving would. recharts applies
  // a touchmove a frame late, so a lift in the same frame is answered again once that has landed;
  // a tap on the plot ends the walk and with it the second answer.
  useEffect(() => {
    if (desktop || !walk) return;
    let frame = 0;
    const onLift = (e: TouchEvent) => {
      const at = wrapper.current;
      if (!at?.contains(e.target as Node)) return;
      leave(at);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => leave(at));
    };
    document.addEventListener('touchend', onLift, true);
    document.addEventListener('touchcancel', onLift, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('touchend', onLift, true);
      document.removeEventListener('touchcancel', onLift, true);
    };
  }, [desktop, walk]);

  return {
    trigger: desktop || walk ? 'hover' : 'click',
    active: released ? false : undefined,
    released,
    onClick,
    probe,
  };
}

/** Rendered inside the chart, where recharts' own hooks can read its plot and its pin. */
export function TapPinPlot({ probe }: { probe: Probe }): null {
  const plot = usePlotArea();
  const pinned = useActiveTooltipDataPoints();
  useEffect(() => probe(plot, pinned), [probe, plot, pinned]);
  return null;
}
