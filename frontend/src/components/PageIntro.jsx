import React from 'react';
import performers from '../../bg img.png';
import attendeeArtwork from '../../login_pic.png';
import './page-intro.css';

export default function PageIntro({ title, description, variant = 'booking', children }) {
  const artwork = variant === 'directory' || variant === 'booking' ? attendeeArtwork : performers;

  return <header className={'page-intro page-intro-' + variant}>
    <div className="page-intro-copy">
      <h1>{title}</h1>
      {description && <p>{description}</p>}
      {children && <div className="page-intro-actions">{children}</div>}
    </div>
    <div className="page-intro-art" aria-hidden="true">
      <span className="page-intro-orbit" />
      <span className="page-intro-spark">✧</span>
      <img src={artwork} alt="" />
    </div>
  </header>;
}
