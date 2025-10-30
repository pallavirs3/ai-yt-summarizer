import React, { useState, useEffect, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthContext from '../../context/AuthContext';
import './Dashboard.css';

const Dashboard = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useContext(AuthContext);
  
  const [summaries, setSummaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // all, completed, processing, failed
  
  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);
  
  // Fetch user's summaries
  useEffect(() => {
    const fetchSummaries = async () => {
      try {
        const res = await axios.get('/api/summaries');
        setSummaries(res.data);
        setLoading(false);
      } catch (err) {
        setError('Failed to fetch summaries');
        setLoading(false);
      }
    };
    
    if (isAuthenticated) {
      fetchSummaries();
    }
  }, [isAuthenticated]);
  
  // Filter summaries based on status
  const filteredSummaries = summaries.filter(summary => {
    if (filter === 'all') return true;
    return summary.status === filter;
  });
  
  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };
  
  // Handle summary deletion
  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this summary?')) {
      try {
        await axios.delete(`/api/summaries/${id}`);
        setSummaries(summaries.filter(summary => summary._id !== id));
      } catch (err) {
        setError('Failed to delete summary');
      }
    }
  };
  
  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="loading-spinner">Loading summaries...</div>
      </div>
    );
  }
  
  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Your Summaries</h1>
        <Link to="/request" className="btn btn-primary">
          New Summary
        </Link>
      </div>
      
      {error && <div className="alert alert-danger">{error}</div>}
      
      <div className="filter-controls">
        <button 
          className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button 
          className={`filter-btn ${filter === 'completed' ? 'active' : ''}`}
          onClick={() => setFilter('completed')}
        >
          Completed
        </button>
        <button 
          className={`filter-btn ${filter === 'processing' ? 'active' : ''}`}
          onClick={() => setFilter('processing')}
        >
          Processing
        </button>
        <button 
          className={`filter-btn ${filter === 'failed' ? 'active' : ''}`}
          onClick={() => setFilter('failed')}
        >
          Failed
        </button>
      </div>
      
      {filteredSummaries.length === 0 ? (
        <div className="empty-state">
          <h3>No summaries found</h3>
          {filter !== 'all' ? (
            <p>No {filter} summaries found. Try a different filter.</p>
          ) : (
            <p>You haven't created any summaries yet. Get started by creating a new summary!</p>
          )}
          <Link to="/request" className="btn btn-primary">
            Create Your First Summary
          </Link>
        </div>
      ) : (
        <div className="summaries-grid">
          {filteredSummaries.map(summary => (
            <div 
              key={summary._id} 
              className={`summary-card status-${summary.status}`}
            >
              <div className="summary-thumbnail">
                {summary.thumbnailUrl ? (
                  <img src={summary.thumbnailUrl} alt={summary.videoTitle} />
                ) : (
                  <div className="placeholder-thumbnail">
                    <i className="fas fa-video"></i>
                  </div>
                )}
                <div className={`status-badge ${summary.status}`}>
                  {summary.status}
                </div>
              </div>
              
              <div className="summary-content">
                <h3 className="summary-title">
                  {summary.videoTitle || 'Untitled Video'}
                </h3>
                
                <div className="summary-meta">
                  <span className="channel-name">
                    {summary.channelTitle || 'Unknown Channel'}
                  </span>
                  <span className="summary-date">
                    {formatDate(summary.createdAt)}
                  </span>
                </div>
                
                <div className="summary-formats">
                  {summary.summaryFormats && summary.summaryFormats.includes('short') && (
                    <span className="format-badge">Short</span>
                  )}
                  {summary.summaryFormats && summary.summaryFormats.includes('podcast') && (
                    <span className="format-badge">Podcast</span>
                  )}
                  {summary.includeTopics && (
                    <span className="format-badge">Topics</span>
                  )}
                </div>
              </div>
              
              <div className="summary-actions">
                {summary.status === 'completed' && (
                  <Link 
                    to={`/summary/${summary._id}`}
                    className="btn btn-sm btn-primary"
                  >
                    View
                  </Link>
                )}
                
                {summary.status === 'processing' && (
                  <Link 
                    to={`/processing/${summary._id}`}
                    className="btn btn-sm btn-secondary"
                  >
                    Check Progress
                  </Link>
                )}
                
                {summary.status === 'failed' && (
                  <Link 
                    to={`/request`}
                    className="btn btn-sm btn-secondary"
                  >
                    Try Again
                  </Link>
                )}
                
                <button 
                  className="btn btn-sm btn-danger"
                  onClick={() => handleDelete(summary._id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Dashboard;