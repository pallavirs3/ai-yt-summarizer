import React, { useState } from 'react';
import axios from 'axios';
import './App.css';
import Header from './components/Header';
import VideoInput from './components/VideoInput';
import Transcript from './components/Transcript';
import Summary from './components/Summary';
import Loading from './components/Loading';

// Create an axios instance that can use a backend base URL
const API = axios.create({ baseURL: process.env.REACT_APP_API_URL || '' });

// Attach JWT automatically if present
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function App() {
  const [videoId, setVideoId] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [summary, setSummary] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const extractVideoId = (url) => {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const pollStatusUntilComplete = async (summaryId, timeoutMs = 120000, intervalMs = 3000) => {
    const start = Date.now();
    // Poll status until completed/failed or timeout
    while (Date.now() - start < timeoutMs) {
      const statusRes = await API.get(`/api/summaries/${summaryId}/status`);
      const { summaryStatus, error } = statusRes.data;
      if (error) throw new Error(error);
      if (summaryStatus === 'completed') return true;
      if (summaryStatus === 'failed') throw new Error('Processing failed');
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    throw new Error('Timed out waiting for summary');
  };

  const handleSubmit = async (url) => {
    setError('');
    setTranscript([]);
    setSummary('');
    
    const id = extractVideoId(url);
    
    if (!id) {
      setError('Invalid YouTube URL');
      return;
    }
    
    setVideoId(id);
    setLoading(true);
    
    try {
      // Ensure user is authenticated
      const token = localStorage.getItem('token');
      if (!token) {
        throw new Error('Please login or register to use summarizer');
      }

      // Create summary request
      const createRes = await API.post('/api/summaries', {
        videoUrl: url,
        languages: ['en'],
        summaryFormats: ['short'],
        includeTopics: true
      });
      const { summaryId } = createRes.data;

      // Poll status until completed
      await pollStatusUntilComplete(summaryId);

      // Fetch completed summary
      const summaryDocRes = await API.get(`/api/summaries/${summaryId}`);
      const summaryDoc = summaryDocRes.data;

      setTranscript(summaryDoc.transcript || []);
      setSummary(summaryDoc.summary || '');
      setLoading(false);
    } catch (err) {
      setLoading(false);
      setError(err.response?.data?.error || err.message || 'An error occurred while fetching data');
      console.error('Error:', err);
    }
  };

  return (
    <div className="App">
      <Header />
      <div className="container">
        <VideoInput onSubmit={handleSubmit} />
        
        {error && <p className="error">{error}</p>}
        
        {loading ? (
          <Loading />
        ) : (
          <>
            {videoId && (
              <div className="video-info">
                <img 
                  src={`https://img.youtube.com/vi/${videoId}/0.jpg`} 
                  alt="Video thumbnail" 
                  className="video-thumbnail" 
                />
                <div className="video-details">
                  <h3>Video ID: {videoId}</h3>
                  <a 
                    href={`https://www.youtube.com/watch?v=${videoId}`} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    Watch on YouTube
                  </a>
                </div>
              </div>
            )}
            
            {transcript.length > 0 && <Transcript transcript={transcript} />}
            
            {summary && <Summary summary={summary} />}
          </>
        )}
      </div>
    </div>
  );
}

export default App;