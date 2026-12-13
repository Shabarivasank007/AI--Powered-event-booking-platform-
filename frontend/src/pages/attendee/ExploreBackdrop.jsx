import React from 'react';
import './explore-backdrop.css';

export default function ExploreBackdrop({ paused }) {
  return <div className="explore-backdrop" data-paused={paused} aria-hidden="true">
    <div className="explore-lights" />
    <div className="explore-orbit explore-orbit-left" />
    <div className="explore-orbit explore-orbit-right" />
    <span className="explore-doodle explore-doodle-note">♫</span>
    <span className="explore-doodle explore-doodle-star">✦</span>
    <span className="explore-doodle explore-doodle-ticket" />
    <span className="explore-doodle explore-doodle-spark">✧</span>
    <span className="explore-doodle explore-doodle-beat">♪</span>
  </div>;
}
