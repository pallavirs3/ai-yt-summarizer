import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthContext from '../../context/AuthContext';
import './Summary.css';

const SummaryRequest = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useContext(AuthContext);
  
  const [videoUrl, setVideoUrl] = useState('');
  const [languages, setLanguages] = useState(['en']);
  const [summaryFormats, setSummaryFormats] = useState(['short']);
  const [includeTopics, setIncludeTopics] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  
  // Available options
  const availableLanguages = [
    { code: 'en', name: 'English' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'zh', name: 'Chinese' }
  ];
  
  const availableFormats = [
    { id: 'short', name: 'Short Summary (100-200 words)' },
    { id: 'podcast', name: 'Podcast Summary (500-800 words)' }
  ];
  
  // Validate YouTube URL
  const validateYouTubeUrl = (url) => {
    const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})(\S*)?$/;
    return youtubeRegex.test(url);
  };
  
  // Handle language selection
  const handleLanguageChange = (e) => {
    const { value, checked } = e.target;
    if (checked) {
      setLanguages([...languages, value]);
    } else {
      setLanguages(languages.filter(lang => lang !== value));
    }
  };
  
  // Handle format selection
  const handleFormatChange = (e) => {
    const { value, checked } = e.target;
    if (checked) {
      setSummaryFormats([...summaryFormats, value]);
    } else {
      setSummaryFormats(summaryFormats.filter(format => format !== value));
    }
  };
  
  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Validate form
    if (!videoUrl) {
      setError('Please enter a YouTube URL');
      return;
    }
    
    if (!validateYouTubeUrl(videoUrl)) {
      setError('Please enter a valid YouTube URL');
      return;
    }
    
    if (languages.length === 0) {
      setError('Please select at least one language');
      return;
    }
    
    if (summaryFormats.length === 0) {
      setError('Please select at least one summary format');
      return;
    }
    
    setIsSubmitting(true);
    setError(null);
    
    try {
      // Submit request to API
      const response = await axios.post('/api/summaries', {
        videoUrl,
        languages,
        summaryFormats,
        includeTopics
      });
      
      // Navigate to processing page
      navigate(`/processing/${response.data.summaryId}`);
      
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit request. Please try again.');
      setIsSubmitting(false);
    }
  };
  
  // Redirect if not authenticated
  if (!isAuthenticated) {
    navigate('/login');
    return null;
  }
  
  return (
    <div className="summary-request-container">
      <div className="summary-request-card">
        <h2>Request a New Summary</h2>
        
        {error && <div className="alert alert-danger">{error}</div>}
        
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="videoUrl">YouTube Video URL</label>
            <input
              type="text"
              id="videoUrl"
              className="form-control"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              disabled={isSubmitting}
              required
            />
            <small className="form-text text-muted">
              Enter the full URL of the YouTube video you want to summarize
            </small>
          </div>
          
          <div className="form-group">
            <label>Summary Formats</label>
            <div className="checkbox-group">
              {availableFormats.map(format => (
                <div className="checkbox-item" key={format.id}>
                  <input
                    type="checkbox"
                    id={`format-${format.id}`}
                    value={format.id}
                    checked={summaryFormats.includes(format.id)}
                    onChange={handleFormatChange}
                    disabled={isSubmitting}
                  />
                  <label htmlFor={`format-${format.id}`}>{format.name}</label>
                </div>
              ))}
            </div>
          </div>
          
          <div className="form-group">
            <label>Languages</label>
            <div className="checkbox-group">
              {availableLanguages.map(language => (
                <div className="checkbox-item" key={language.code}>
                  <input
                    type="checkbox"
                    id={`lang-${language.code}`}
                    value={language.code}
                    checked={languages.includes(language.code)}
                    onChange={handleLanguageChange}
                    disabled={isSubmitting}
                  />
                  <label htmlFor={`lang-${language.code}`}>{language.name}</label>
                </div>
              ))}
            </div>
          </div>
          
          <div className="form-group">
            <div className="checkbox-item">
              <input
                type="checkbox"
                id="includeTopics"
                checked={includeTopics}
                onChange={(e) => setIncludeTopics(e.target.checked)}
                disabled={isSubmitting}
              />
              <label htmlFor="includeTopics">Include topic extraction</label>
            </div>
            <small className="form-text text-muted">
              Extract key topics with timestamps from the video
            </small>
          </div>
          
          <button 
            type="submit" 
            className="btn btn-primary btn-block"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Processing...' : 'Generate Summary'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default SummaryRequest;