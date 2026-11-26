"use client";
import React, { useRef, useState, useCallback } from "react";

interface TableScrollWrapperProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export default function TableScrollWrapper({
  children,
  className = "",
  ...props
}: TableScrollWrapperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const startX = useRef(0);
  const scrollLeft = useRef(0);
  const hasMoved = useRef(false);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return; // Left click only
    const target = e.target as HTMLElement;
    // Don't drag if clicking buttons, inputs, selects, links, checkboxes, or interactive elements
    if (target.closest("button, input, select, a, textarea, [role='button'], label, .no-drag")) {
      return;
    }
    if (!containerRef.current) return;
    setIsPanning(true);
    startX.current = e.clientX;
    scrollLeft.current = containerRef.current.scrollLeft;
    hasMoved.current = false;
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isPanning || !containerRef.current) return;
      const dx = e.clientX - startX.current;
      if (Math.abs(dx) > 3) {
        hasMoved.current = true;
      }
      containerRef.current.scrollLeft = scrollLeft.current - dx;
    },
    [isPanning]
  );

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={`overflow-x-auto select-none ${
        isPanning ? "cursor-grabbing" : "cursor-grab"
      } ${className}`}
      title="🖱️ คลิกเมาส์ค้างแล้วลากซ้าย-ขวาเพื่อเลื่อนดูตาราง"
      {...props}
    >
      {children}
    </div>
  );
}
