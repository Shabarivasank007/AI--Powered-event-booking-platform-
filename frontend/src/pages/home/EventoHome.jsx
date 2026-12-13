import React, { useEffect, useRef, useState } from 'react';
import performers from '../../../bg img.png';
import sky from '../../../img2.png';
import glow from '../../../img3.png';
import welcomeArtwork from '../../../slide_img.png';
import './evento-home.css';

const fireworkRays = Array.from({ length: 18 }, (_, index) => ({
  angle: index * 20 + (index % 2 === 0 ? 3 : -3),
  distance: 116 + (index % 5) * 15
}));
const fireworkPositions = [
  'left', 'right', 'upper-left', 'upper-right', 'lower-left',
  'lower-right', 'outer-left', 'outer-right', 'high-left', 'high-right', 'scroll'
];
const waysToUseEvento = [
  { icon: '✦', title: 'Discover events', description: 'Browse live music, workshops, and cultural festivals. Search by date, location, or budget.' },
  { icon: '▤', title: 'Book your tickets', description: 'Pick your event and ticket quantity, then find the confirmation in My bookings.' },
  { icon: '↗', title: 'Ask the organizer', description: 'Get details about the venue, entry times, or what to bring before you go.' }
];

function useParallax(story, paused) {
  useEffect(() => {
    if (paused) return;
    const section = story.current;
    const stage = section.firstElementChild;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame;

    function paint() {
      frame = undefined;
      if (reducedMotion.matches) {
        stage.style.removeProperty('--scene-progress');
        return;
      }
      const distance = section.offsetHeight - stage.offsetHeight;
      const progress = distance > 0 ? Math.min(1, Math.max(0, -section.getBoundingClientRect().top / distance)) : 0;
      stage.style.setProperty('--scene-progress', progress.toFixed(4));
      stage.toggleAttribute('data-celebrate', progress >= .2);
    }

    function schedule() {
      if (frame === undefined) frame = requestAnimationFrame(paint);
    }

    schedule();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    reducedMotion.addEventListener('change', schedule);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      reducedMotion.removeEventListener('change', schedule);
    };
  }, [story, paused]);
}

export default function EventoHome() {
  const story = useRef(null);
  const [paused, setPaused] = useState(false);
  useParallax(story, paused);

  return <main className="evento-home" id="evento-home" data-motion={paused ? 'paused' : 'playing'}>
    <section ref={story} className="evento-story" aria-labelledby="evento-title">
      <div className="evento-stage">
        <div className="evento-art" aria-hidden="true">
          <img className="evento-sky" src={sky} alt="" fetchPriority="high" />
          <img className="evento-glow" src={glow} alt="" />
          {fireworkPositions.map(position => (
            <div className={'evento-firework evento-firework-' + position} key={position}>
              {fireworkRays.map(({ angle, distance }) => (
                <span key={angle} style={{ '--ray-angle': angle + 'deg', '--ray-distance': distance + 'px' }} />
              ))}
            </div>
          ))}
          <img className="evento-performers" src={performers} alt="" />
          <div className="evento-sparks">
            <span className="evento-spark evento-spark-left">✦</span>
            <span className="evento-spark evento-spark-right">✧</span>
            <span className="evento-spark evento-spark-low">✦</span>
          </div>
        </div>
        <header className="evento-nav">
          <a className="evento-logo" href="#evento-home">evento<span>.</span></a>
          <nav aria-label="Home navigation">
            <a className="evento-nav-link" href="#discover">Discover</a>
            <a className="evento-nav-signin" href="#sign-in">Sign in <span aria-hidden="true">↗</span></a>
          </nav>
        </header>
        <div className="evento-hero">
          <h1 id="evento-title">Evento<span>.</span></h1>
          <p>Find your next live event.</p>
          <a className="evento-cta" href="#discover">Explore events <span aria-hidden="true">↓</span></a>
        </div>
        <button className="evento-motion" type="button" onClick={() => setPaused(current => !current)}>
          {paused ? 'Play motion' : 'Pause motion'}
        </button>
      </div>
    </section>
    <section className="evento-discover" id="discover" aria-labelledby="discover-title">
      <figure className="evento-welcome-art">
        <img src={welcomeArtwork} alt="Welcome to Evento, with students performing and making art" loading="lazy" />
      </figure>
      <div className="evento-discover-copy">
        <h2 id="discover-title">What are you in the mood for?</h2>
        <p>Find live shows, creative workshops, and cultural events in one place.</p>
        <a className="evento-cta" href="#sign-in">Sign in to browse <span aria-hidden="true">↗</span></a>
      </div>
    </section>
    <section className="evento-guide" aria-labelledby="evento-guide-title">
      <h2 id="evento-guide-title">Plan your next event</h2>
      <div className="evento-guide-grid">
        {waysToUseEvento.map(item => <article key={item.title}>
          <span aria-hidden="true">{item.icon}</span>
          <h3>{item.title}</h3>
          <p>{item.description}</p>
        </article>)}
      </div>
    </section>
  </main>;
}
