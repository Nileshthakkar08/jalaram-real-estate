'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Play, Video } from 'lucide-react';

const categories = [
  'All Work',
  'iPhone Shoots',
  'DSLR Photography',
  'Model Property Shoots',
  'Property Video Tours',
  'Social Media Reels',
] as const;

export function OurWorkPortfolio({ sampleVideoAvailable }: { sampleVideoAvailable: boolean }) {
  const [category, setCategory] = useState<(typeof categories)[number]>('All Work');
  const showSample = sampleVideoAvailable && ['All Work', 'Property Video Tours'].includes(category);

  return (
    <main className="our-work-page">
      <section className="our-work-intro container-mw container-px">
        <p className="home-kicker">AAPNU HOMES · PROPERTY MEDIA</p>
        <h1>Our Work</h1>
        <p>See how we bring properties to life through professional photography, cinematic videos and creative property presentations.</p>
      </section>

      <section className="our-work-gallery container-mw container-px" aria-label="Property media portfolio">
        <div className="our-work-categories" role="tablist" aria-label="Portfolio categories">
          {categories.map((item) => <button key={item} type="button" role="tab" aria-selected={item === category} className={item === category ? 'is-active' : ''} onClick={() => setCategory(item)}>{item}</button>)}
        </div>

        {showSample ? (
          <article className="our-work-sample-card">
            <div className="our-work-video-frame">
              <LazySampleVideo />
            </div>
            <div className="our-work-sample-copy">
              <span><Video aria-hidden="true" /> PROPERTY VIDEO TOUR · SAMPLE</span>
              <h2>Property tour sample</h2>
              <p>A sample of the kind of property tour video available through our media services. This is a service example, not a completed customer case study.</p>
            </div>
          </article>
        ) : (
          <div className="our-work-empty">
            <p>No published examples in this category yet.</p>
            <span>We only share completed work with the property owner’s approval. Ask our team about the shoot styles we offer.</span>
          </div>
        )}
      </section>

      <section className="our-work-cta container-mw container-px">
        <div>
          <p className="home-kicker">AAPNU HOMES PROPERTY MEDIA</p>
          <h2>Want Your Property to Look This Good?</h2>
          <p>Let AAPNU HOMES professionally present your property with stunning photos, engaging videos and creative marketing.</p>
        </div>
        <div className="our-work-cta-actions">
          <Link href="/services">Explore Our Services <ArrowRight aria-hidden="true" /></Link>
          <Link href="/services?service=media">Book a Property Shoot <ArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
    </main>
  );
}

function LazySampleVideo() {
  const [loadVideo, setLoadVideo] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setLoadVideo(true);
        observer.disconnect();
      }
    }, { rootMargin: '250px' });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return <div ref={frameRef} className="our-work-video-inner">
    {loadVideo ? (
      <video autoPlay loop muted playsInline preload="auto" poster="/images/services/contemporary-villa-exterior.jpg" aria-label="Sample AAPNU HOMES property tour video">
        <source src="/videos/property-tour.mp4" type="video/mp4" />
      </video>
    ) : (
      <div className="our-work-video-poster" role="img" aria-label="Sample property tour video thumbnail">
        <span><Play aria-hidden="true" /></span>
      </div>
    )}
  </div>;
}
