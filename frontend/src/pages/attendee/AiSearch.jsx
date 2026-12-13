import React, { useRef, useState } from 'react';

const suggestions = [
  'Music events under ₹2,000',
  'Workshops this weekend',
  'Free events in Coimbatore'
];

export default function AiSearch({ busy, searching, onSearch }) {
  const [prompt, setPrompt] = useState('');
  const field = useRef(null);

  return <form className="ai-event-search" aria-labelledby="ai-event-search-title"
    aria-busy={searching} onSubmit={event => {
      event.preventDefault();
      if (!busy && prompt.trim()) onSearch(prompt.trim());
    }}>
    <div className="ai-event-heading">
      <span className="ai-event-icon" aria-hidden="true">✦</span>
      <div>
        <h3 id="ai-event-search-title">AI event search</h3>
        <p>Describe the event you want to find.</p>
      </div>
    </div>
    <label className="sr-only" htmlFor="ai-event-prompt">Search in your own words</label>
    <div className="ai-event-field">
      <input id="ai-event-prompt" ref={field} value={prompt} maxLength={500}
        onChange={event => setPrompt(event.target.value)}
        placeholder="Music this weekend under ₹2,000" required />
      <button className="ai-event-submit" type="submit" disabled={busy || !prompt.trim()}>
        {searching ? 'Searching…' : <>Find events <span aria-hidden="true">→</span></>}
      </button>
    </div>
    <div className="ai-event-suggestions" aria-label="Example searches" role="group">
      {suggestions.map(suggestion => <button type="button" key={suggestion} disabled={busy}
        onClick={() => { setPrompt(suggestion); field.current?.focus(); }}>{suggestion}</button>)}
    </div>
  </form>;
}
