import { useEffect, useRef, useState } from 'react';

const listeners = new Map<Element, (visible: boolean) => void>();
let observer: IntersectionObserver;

export function useInView() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
    }, { rootMargin: '80px' });
    listeners.set(node, setVisible);
    observer.observe(node);
    return () => {
      observer.unobserve(node);
      listeners.delete(node);
    };
  }, []);
  return { ref, visible };
}
