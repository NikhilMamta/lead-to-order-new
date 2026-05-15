import React, { useState, useRef, useEffect } from 'react';

/**
 * InfoPopover - A reusable hover popover component with auto-positioning logic (Vertical & Horizontal).
 * 
 * Props:
 * - children: The trigger element (e.g., badges)
 * - items: Array of strings to display in the list
 * - title: Header text for the popover
 */
const InfoPopover = ({ children, items, title }) => {
  const [show, setShow] = useState(false);
  const [showUp, setShowUp] = useState(false); 
  const [alignRight, setAlignRight] = useState(false); // New: Align to left of trigger if near screen edge
  const containerRef = useRef(null);

  useEffect(() => {
    if (show && containerRef.current) {
      const timer = setTimeout(() => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const spaceAbove = rect.top;
        const spaceRight = window.innerWidth - rect.right;
        
        // Vertical logic
        if (spaceAbove < 200) {
          setShowUp(false);
        } else {
          setShowUp(true);
        }

        // Horizontal logic: If less than 150px space on right, align popover to the right edge of trigger
        if (spaceRight < 150) {
          setAlignRight(true);
        } else {
          setAlignRight(false);
        }
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [show]);

  return (
    <div 
      className="relative inline-block cursor-help"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      ref={containerRef}
    >
      {children}
      
      {show && items && items.length > 0 && (
        <div 
          className={`absolute z-[300] w-max min-w-[150px] max-w-[260px] bg-white border border-gray-200 shadow-2xl rounded-lg p-3 animate-in fade-in zoom-in-95 duration-200 pointer-events-none
            ${showUp ? 'bottom-full mb-2.5' : 'top-full mt-2.5'}
            ${alignRight ? 'right-0 origin-top-right' : 'left-1/2 -translate-x-1/2 origin-top'}
          `}
        >
          <div className="flex flex-col gap-1.5">
            {title && (
              <p className="text-[8px] font-medium text-gray-400 uppercase border-b border-gray-100 pb-1 mb-1 tracking-widest text-center whitespace-nowrap">
                {title}
              </p>
            )}
            <div className="space-y-2">
              {items.map((item, i) => (
                <div key={i} className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0 shadow-sm shadow-emerald-200"></div>
                  <span className="text-[11px] font-medium text-gray-700 uppercase leading-snug break-words">
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>
          
          {/* Arrow indicator */}
          <div 
            className={`absolute border-8 border-transparent drop-shadow-sm
              ${showUp ? 'top-full border-t-white' : 'bottom-full border-b-white'}
              ${alignRight ? 'right-4' : 'left-1/2 -translate-x-1/2'}
            `}
          ></div>
        </div>
      )}
    </div>
  );
};

export default InfoPopover;
