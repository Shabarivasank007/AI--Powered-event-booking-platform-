import React, { useState } from 'react';
import video from '../../assets/evento-discovery.mp4';
import welcomeArtwork from '../../../slide_img.png';
import eventArtwork from '../../../login_pic.png';

export function DiscoveryIntro() {
  const [playing, setPlaying] = useState(false);

  return <header className="discovery-intro">
    <div className="discovery-intro-copy">
      <h1>Find your<br className="discovery-break" /> next event<span>.</span></h1>
      <p>Explore live shows, workshops, and more.</p>
      <div className="discovery-intro-actions">
        <a className="discovery-jump" href="#event-search">Browse upcoming events <span aria-hidden="true">↓</span></a>
        <a className="discovery-search-link" href="#ai-event-prompt">Try AI search <span aria-hidden="true">✦</span></a>
      </div>
    </div>
    <div className="discovery-media">
      <img src={welcomeArtwork} alt="Welcome to Evento, with students performing and making art" />
      {playing && <video src={video} loop autoPlay muted playsInline aria-hidden="true"
        onError={() => setPlaying(false)} />}
      <button type="button" className="media-toggle" onClick={() => setPlaying(value => !value)}>
        {playing ? 'Show welcome artwork' : 'Play illustrated preview'}
      </button>
    </div>
  </header>;
}

export function EventMedia({ source, name, children }) {
  const [failed, setFailed] = useState(false);
  const clip = source && /\.(?:mp4|webm|ogv)(?:[?#]|$)/i.test(source);
  const showSource = source && !failed;

  return <div className="event-media">
    {clip && showSource ? <video className="event-image" src={source} poster={eventArtwork} controls
      preload="none" playsInline aria-label={name + ' video preview'} onError={() => setFailed(true)} />
      : <img className="event-image" src={showSource ? source : eventArtwork} alt="" loading="lazy" onError={() => setFailed(true)} />}
    {children}
  </div>;
}
