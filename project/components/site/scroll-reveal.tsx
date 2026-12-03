
'use client';

import { useEffect } from 'react';

type ScrollRevealProps = {
  children: React.ReactNode;
  className?: string;
  variant?: 'up' | 'left' | 'right' | 'scale';
  delay?: number;
};

export function ScrollReveal({
  children,
  className = '',
  variant = 'up',
  delay = 0,
}: ScrollRevealProps) {
  useEffect(() => {
    const element = document.querySelectorAll(
      '[data-scroll-reveal]'
    );

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            target.classList.add('is-revealed');
            observer.unobserve(target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -45px 0px',
      }
    );

    element.forEach((item) => observer.observe(item));

    return () => observer.disconnect();
  }, []);

  return (
    <div
      data-scroll-reveal
      data-reveal-variant={variant}
      className={className}
      style={
        {
          '--reveal-delay': `${delay}ms`,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
