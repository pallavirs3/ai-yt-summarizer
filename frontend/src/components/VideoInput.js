import React, { useState } from 'react';

const VideoInput = ({ onSubmit }) => {
  const [url, setUrl] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (url.trim()) {
      onSubmit(url);
    }
  };

  return (
    <div className="card">
      <h2>Enter YouTube Video URL</h2>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="https://www.youtube.com/watch?v=..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          Get Summary
        </button>
      </form>
    </div>
  );
};

export default VideoInput;