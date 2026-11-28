import { useEffect, useRef } from "react";

export const useStickyState = (elementRef: React.RefObject<HTMLElement | null>) => {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    if (!elementRef.current) return;

    const element = elementRef.current;
    const parent = element.parentElement;

    if (!parent) return;

    const sentinel = document.createElement("div");
    sentinel.style.cssText = "height:0;visibility:hidden;pointer-events:none;";
    sentinelRef.current = sentinel;
    parent.insertBefore(sentinel, element);

    observerRef.current = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          element.classList.add("sticky-active");
        } else {
          element.classList.remove("sticky-active");
        }
      },
      { threshold: [1] }
    );

    observerRef.current.observe(sentinel);

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
      if (sentinelRef.current) {
        sentinelRef.current.remove();
      }
    };
  }, [elementRef]);
};
