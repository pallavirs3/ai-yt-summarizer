import React from 'react';

const Summary = ({ summary }) => {
  return (
    <div className="card">
      <h2>Video Summary</h2>
      <div className="summary-container">
        <p>{summary}</p>
      </div>
    </div>
  );
};

export default Summary;