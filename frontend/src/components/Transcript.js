import React from 'react';

const Transcript = ({ transcript }) => {
  return (
    <div className="card">
      <h2>Video Transcript</h2>
      <div className="transcript-container">
        {transcript.map((item, index) => (
          <p key={index}>
            <strong>[{Math.floor(item.start / 60)}:{Math.floor(item.start % 60).toString().padStart(2, '0')}]</strong> {item.text}
          </p>
        ))}
      </div>
    </div>
  );
};

export default Transcript;