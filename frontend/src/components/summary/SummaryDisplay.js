import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthContext from '../../context/AuthContext';
import './Summary.css';

const SummaryDisplay = () => {
  const { summaryId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useContext(AuthContext);
  
  const [summary, setSummary] = useState(null);
  const [activeTab, setActiveTab] = useState('short');
  const [activeLanguage, setActiveLanguage] = useState('en');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);
  
  // Fetch summary data
  useEffect(() => {
    const fetchSummary = async () => {
      try {
        const res = await axios.get(`/api/summaries/${summaryId}`);
        setSummary(res.data);
        
        // Set default active tab based on available formats
        if (res.data.summaryFormats && res.data.summaryFormats.length > 0) {
          setActiveTab(res.data.summaryFormats[0]);
        }
        
        // Set default active language
        if (res.data.languages && res.data.languages.length > 0) {
          setActiveLanguage(res.data.languages[0]);
        }
        
        setLoading(false);
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to fetch summary');
        setLoading(false);
      }
    };
    
    if (summaryId) {
      fetchSummary();
    }
  }, [summaryId]);
  
  // Format timestamp (seconds to MM:SS)
  const formatTimestamp = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };
  
  // Handle YouTube timestamp click
  const handleTimestampClick = (seconds) => {
    if (summary && summary.videoId) {
      window.open(`https://www.youtube.com/watch?v=${summary.videoId}&t=${Math.floor(seconds)}`, '_blank');
    }
  };
  
  if (loading) {
    return (
      <div className="summary-container">
        <div className="loading-spinner">Loading summary...</div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="summary-container">
        <div className="summary-error">
          <h3>Error</h3>
          <p>{error}</p>
          <button 
            className="btn btn-primary" 
            onClick={() => navigate('/')}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }
  
  if (!summary) {
    return (
      <div className="summary-container">
        <div className="summary-error">
          <h3>Summary Not Found</h3>
          <button 
            className="btn btn-primary" 
            onClick={() => navigate('/')}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }
  
  return (
    <div className="summary-container">
      <div className="summary-card">
        {/* Video Info */}
        <div className="video-info">
          <h2>{summary.videoTitle}</h2>
          <div className="video-metadata">
            <p>Channel: {summary.channelTitle}</p>
            <p>Duration: {summary.videoDuration}</p>
            <p>Published: {new Date(summary.publishedAt).toLocaleDateString()}</p>
          </div>
          <div className="video-thumbnail">
            <a 
              href={`https://www.youtube.com/watch?v=${summary.videoId}`} 
              target="_blank" 
              rel="noopener noreferrer"
            >
              <img 
                src={summary.thumbnailUrl} 
                alt={summary.videoTitle} 
              />
              <div className="play-button">▶</div>
            </a>
          </div>
        </div>
        
        {/* Language Selector */}
        {summary.languages && summary.languages.length > 1 && (
          <div className="language-selector">
            <label>Language:</label>
            <select 
              value={activeLanguage} 
              onChange={(e) => setActiveLanguage(e.target.value)}
            >
              {summary.languages.map(lang => (
                <option key={lang} value={lang}>
                  {lang === 'en' ? 'English' : 
                   lang === 'es' ? 'Spanish' : 
                   lang === 'fr' ? 'French' : 
                   lang === 'de' ? 'German' : 
                   lang === 'zh' ? 'Chinese' : lang}
                </option>
              ))}
            </select>
          </div>
        )}
        
        {/* Tab Navigation */}
        <div className="summary-tabs">
          {summary.summaryFormats && summary.summaryFormats.includes('short') && (
            <button 
              className={`tab-button ${activeTab === 'short' ? 'active' : ''}`}
              onClick={() => setActiveTab('short')}
            >
              Short Summary
            </button>
          )}
          
          {summary.summaryFormats && summary.summaryFormats.includes('podcast') && (
            <button 
              className={`tab-button ${activeTab === 'podcast' ? 'active' : ''}`}
              onClick={() => setActiveTab('podcast')}
            >
              Podcast Summary
            </button>
          )}
          
          {summary.includeTopics && (
            <button 
              className={`tab-button ${activeTab === 'topics' ? 'active' : ''}`}
              onClick={() => setActiveTab('topics')}
            >
              Topics
            </button>
          )}
          
          <button 
            className={`tab-button ${activeTab === 'transcript' ? 'active' : ''}`}
            onClick={() => setActiveTab('transcript')}
          >
            Full Transcript
          </button>
        </div>
        
        {/* Tab Content */}
        <div className="tab-content">
          {/* Short Summary */}
          {activeTab === 'short' && summary.shortSummary && (
            <div className="short-summary">
              <p>{summary.shortSummary[activeLanguage] || summary.shortSummary.en}</p>
            </div>
          )}
          
          {/* Podcast Summary */}
          {activeTab === 'podcast' && summary.podcastSummary && (
            <div className="podcast-summary">
              <p>{summary.podcastSummary[activeLanguage] || summary.podcastSummary.en}</p>
            </div>
          )}
          
          {/* Topics */}
          {activeTab === 'topics' && summary.topics && (
            <div className="topics-list">
              {summary.topics.map((topic, index) => (
                <div className="topic-item" key={index}>
                  <h3 className="topic-title">
                    {topic.title[activeLanguage] || topic.title.en}
                  </h3>
                  <p className="topic-summary">
                    {topic.summary[activeLanguage] || topic.summary.en}
                  </p>
                  <div className="topic-timestamps">
                    {topic.timestamps.map((timestamp, i) => (
                      <button 
                        key={i}
                        className="timestamp-button"
                        onClick={() => handleTimestampClick(timestamp.time)}
                      >
                        {formatTimestamp(timestamp.time)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          
          {/* Transcript */}
          {activeTab === 'transcript' && summary.transcript && (
            <div className="transcript">
              {summary.transcript.map((segment, index) => (
                <div className="transcript-segment" key={index}>
                  <span 
                    className="transcript-timestamp"
                    onClick={() => handleTimestampClick(segment.start)}
                  >
                    {formatTimestamp(segment.start)}
                  </span>
                  <span className="transcript-text">{segment.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        
        {/* Actions */}
        <div className="summary-actions">
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/')}
          >
            Back to Dashboard
          </button>
          <button 
            className="btn btn-primary"
            onClick={() => navigate('/request')}
          >
            New Summary
          </button>
        </div>
      </div>
    </div>
  );
};

export default SummaryDisplay;