import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ChevronsDown,
  LocateFixed,
} from 'lucide-react';

interface SideScrollRailProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  totalItems: number;
  activeItemIndex?: number;
  label?: string;
  onScrollToActive?: () => void;
}

export const SideScrollRail: React.FC<SideScrollRailProps> = ({
  containerRef,
  totalItems,
  activeItemIndex,
  label = 'Studies',
  onScrollToActive,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [thumbTop, setThumbTop] = useState(0);
  const [thumbHeight, setThumbHeight] = useState(48);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartScrollTop, setDragStartScrollTop] = useState(0);
  const [currentApproxItem, setCurrentApproxItem] = useState(1);

  // Update thumb position and size based on container scroll metrics
  const updateMetrics = useCallback(() => {
    const el = containerRef.current;
    const track = trackRef.current;
    if (!el || !track) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    const trackHeight = track.clientHeight;

    if (scrollHeight <= clientHeight || trackHeight <= 0) {
      setThumbTop((prev) => (prev === 0 ? prev : 0));
      setThumbHeight((prev) => (prev === trackHeight ? prev : trackHeight));
      setCurrentApproxItem((prev) => (prev === 1 ? prev : 1));
      return;
    }

    const availableScroll = scrollHeight - clientHeight;
    const scrollRatio = Math.max(0, Math.min(1, scrollTop / availableScroll));

    const calculatedThumbHeight = Math.max(
      36,
      Math.min(trackHeight * 0.8, (clientHeight / scrollHeight) * trackHeight)
    );
    setThumbHeight((prev) => (Math.abs(prev - calculatedThumbHeight) < 0.5 ? prev : calculatedThumbHeight));

    const availableTrack = trackHeight - calculatedThumbHeight;
    const newTop = scrollRatio * availableTrack;
    setThumbTop((prev) => (Math.abs(prev - newTop) < 0.5 ? prev : newTop));

    // Estimate current visible item index
    if (totalItems > 0) {
      const approx = Math.min(
        totalItems,
        Math.max(1, Math.round(scrollRatio * (totalItems - 1)) + 1)
      );
      setCurrentApproxItem((prev) => (prev === approx ? prev : approx));
    }
  }, [containerRef, totalItems]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    updateMetrics();

    let rafId: number | null = null;
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        updateMetrics();
      });
    };

    const handleScroll = () => {
      if (!isDragging) {
        scheduleUpdate();
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', scheduleUpdate);

    // Observe direct list child changes (throttled to animation frame)
    const observer = new MutationObserver(() => {
      scheduleUpdate();
    });
    observer.observe(el, { childList: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', scheduleUpdate);
      observer.disconnect();
    };
  }, [containerRef, updateMetrics, isDragging]);

  // Handle Dragging
  const handleThumbMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setDragStartY(e.clientY);
    if (containerRef.current) {
      setDragStartScrollTop(containerRef.current.scrollTop);
    }
  };

  const handleThumbTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 0) return;
    setIsDragging(true);
    setDragStartY(e.touches[0].clientY);
    if (containerRef.current) {
      setDragStartScrollTop(containerRef.current.scrollTop);
    }
  };

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const el = containerRef.current;
      const track = trackRef.current;
      if (!el || !track) return;

      const trackHeight = track.clientHeight;
      const availableTrack = trackHeight - thumbHeight;
      if (availableTrack <= 0) return;

      const deltaY = e.clientY - dragStartY;
      const availableScroll = el.scrollHeight - el.clientHeight;
      const scrollDelta = (deltaY / availableTrack) * availableScroll;

      el.scrollTop = Math.max(0, Math.min(availableScroll, dragStartScrollTop + scrollDelta));
      updateMetrics();
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 0) return;
      const el = containerRef.current;
      const track = trackRef.current;
      if (!el || !track) return;

      const trackHeight = track.clientHeight;
      const availableTrack = trackHeight - thumbHeight;
      if (availableTrack <= 0) return;

      const deltaY = e.touches[0].clientY - dragStartY;
      const availableScroll = el.scrollHeight - el.clientHeight;
      const scrollDelta = (deltaY / availableTrack) * availableScroll;

      el.scrollTop = Math.max(0, Math.min(availableScroll, dragStartScrollTop + scrollDelta));
      updateMetrics();
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDragging, dragStartY, dragStartScrollTop, thumbHeight, containerRef, updateMetrics]);

  // Click on Track to Jump
  const handleTrackClick = (e: React.MouseEvent) => {
    const track = trackRef.current;
    const el = containerRef.current;
    if (!track || !el) return;

    const rect = track.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const trackHeight = track.clientHeight;
    const availableTrack = trackHeight - thumbHeight;

    if (availableTrack <= 0) return;

    const targetTop = Math.max(0, Math.min(availableTrack, clickY - thumbHeight / 2));
    const ratio = targetTop / availableTrack;
    const availableScroll = el.scrollHeight - el.clientHeight;

    el.scrollTo({
      top: ratio * availableScroll,
      behavior: 'smooth',
    });
  };

  // Button handlers
  const scrollStepUp = () => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ top: -220, behavior: 'smooth' });
    }
  };

  const scrollStepDown = () => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ top: 220, behavior: 'smooth' });
    }
  };

  const scrollToTop = () => {
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToBottom = () => {
    if (containerRef.current) {
      containerRef.current.scrollTo({
        top: containerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  return (
    <aside
      aria-label="Titles scroll navigation"
      className="w-9 shrink-0 flex flex-col items-center bg-slate-100/90 border-l border-slate-200 py-1.5 select-none relative z-10"
    >
      {/* Scroll to Top button */}
      <button
        type="button"
        onClick={scrollToTop}
        className="w-7 h-7 flex items-center justify-center rounded-md bg-white hover:bg-teal-50 hover:text-teal-700 text-slate-600 border border-slate-300 shadow-2xs transition-colors cursor-pointer mb-1"
        title="Scroll to Top (First study)"
      >
        <ChevronsUp className="w-3.5 h-3.5" />
      </button>

      {/* Step Up button */}
      <button
        type="button"
        onClick={scrollStepUp}
        className="w-7 h-7 flex items-center justify-center rounded-md bg-white hover:bg-teal-50 hover:text-teal-700 text-slate-600 border border-slate-300 shadow-2xs transition-colors cursor-pointer mb-1.5"
        title="Scroll Up (Previous cards)"
      >
        <ChevronUp className="w-4 h-4" />
      </button>

      {/* Scroll Track & Draggable Thumb */}
      <div
        ref={trackRef}
        onClick={handleTrackClick}
        className="flex-1 w-5 bg-slate-200/80 hover:bg-slate-200 rounded-full relative cursor-pointer my-1 transition-colors border border-slate-300/80"
        title={`Click or drag to scroll through ${totalItems} ${label}`}
      >
        {/* Visual Progress Fill */}
        <div
          className="absolute top-0 left-0 right-0 bg-teal-200/50 rounded-t-full transition-all duration-75"
          style={{ height: `${thumbTop + thumbHeight / 2}px` }}
        />

        {/* Draggable Thumb Handle */}
        <div
          onMouseDown={handleThumbMouseDown}
          onTouchStart={handleThumbTouchStart}
          className={`absolute left-0 right-0 rounded-full cursor-grab active:cursor-grabbing transition-shadow flex flex-col items-center justify-center ${
            isDragging
              ? 'bg-teal-800 shadow-md ring-2 ring-teal-400'
              : 'bg-[#0f766e] hover:bg-teal-800 shadow-xs'
          }`}
          style={{
            top: `${thumbTop}px`,
            height: `${thumbHeight}px`,
          }}
          title={`Scroll position: ~#${currentApproxItem} of ${totalItems} ${label}. Drag to scrub.`}
        >
          {/* Thumb grip lines */}
          <div className="w-2.5 space-y-0.5">
            <div className="h-0.5 bg-white/70 rounded-full" />
            <div className="h-0.5 bg-white/70 rounded-full" />
            <div className="h-0.5 bg-white/70 rounded-full" />
          </div>
        </div>
      </div>

      {/* Position indicator */}
      <div
        className="my-1 px-1 py-0.5 text-[9px] font-mono font-bold text-slate-600 bg-white border border-slate-200 rounded text-center leading-none tracking-tight shadow-2xs"
        title={`Current study position: ~#${currentApproxItem} of ${totalItems}`}
      >
        #{currentApproxItem}
      </div>

      {/* Scroll to Active Study */}
      {onScrollToActive && (
        <button
          type="button"
          onClick={onScrollToActive}
          className="w-7 h-7 flex items-center justify-center rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 shadow-2xs transition-colors cursor-pointer my-1"
          title={`Scroll to currently selected active study (${
            activeItemIndex !== undefined ? `#${activeItemIndex + 1}` : ''
          })`}
        >
          <LocateFixed className="w-3.5 h-3.5 text-teal-700" />
        </button>
      )}

      {/* Step Down button */}
      <button
        type="button"
        onClick={scrollStepDown}
        className="w-7 h-7 flex items-center justify-center rounded-md bg-white hover:bg-teal-50 hover:text-teal-700 text-slate-600 border border-slate-300 shadow-2xs transition-colors cursor-pointer mt-1"
        title="Scroll Down (Next cards)"
      >
        <ChevronDown className="w-4 h-4" />
      </button>

      {/* Scroll to Bottom button */}
      <button
        type="button"
        onClick={scrollToBottom}
        className="w-7 h-7 flex items-center justify-center rounded-md bg-white hover:bg-teal-50 hover:text-teal-700 text-slate-600 border border-slate-300 shadow-2xs transition-colors cursor-pointer mt-1"
        title="Scroll to Bottom (Last study)"
      >
        <ChevronsDown className="w-3.5 h-3.5" />
      </button>
    </aside>
  );
};
