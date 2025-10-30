import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import AuthContext from '../../context/AuthContext';
import './Summary.css';

const ProcessingPage = () => {
  const { summaryId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useContext(AuthContext);
  
  const [status, setStatus] = useState('pending');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('Initializing');
  const [error, setError] = useState(null);
  
  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);
  
  // Poll for status updates
  useEffect(() => {
    if (!summaryId) return;
    
    const pollInterval = setInterval(async () => {
      try {
        const res = await axios.get(`/api/summaries/${summaryId}/status`);
        
        setStatus(res.data.summaryStatus);
        
        // Calculate progress based on current job
        if (res.data.currentJob) {
          setProgress(res.data.currentJob.progress || 0);
          
          // Set stage based on job type and progress
          if (res.data.currentJob.type === 'transcript') {
            setStage('Extracting transcript');
          } else if (res.data.currentJob.type === 'summarize') {
            if (progress < 30) {
              setStage('Processing transcript');
            } else if (progress < 70) {
              setStage('Generating summary');
            } else if (progress < 90) {
              setStage('Translating content');
            } else {
              setStage('Finalizing summary');
            }
          }
        }
        
        // If completed, navigate to summary page
        if (res.data.summaryStatus === 'completed') {
          clearInterval(pollInterval);
          navigate(`/summary/${summaryId}`);
        }
        
        // If failed, show error
        if (res.data.summaryStatus === 'failed') {
          clearInterval(pollInterval);
          setError(res.data.error || 'Summary generation failed');
        }
        
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to fetch status');
      }
    }, 3000); // Poll every 3 seconds
    
    return () => clearInterval(pollInterval);
  }, [summaryId, navigate, progress]);
  
  return (
    <div className="processing-container">
      <div className="processing-card">
        <h2>Processing Your Summary</h2>
        
        {error ? (
          <div className="processing-error">
            <h3>Error</h3>
            <p>{error}</p>
            <button 
              className="btn btn-primary" 
              onClick={() => navigate('/')}
            >
              Try Another Video
            </button>
          </div>
        ) : (
          <>
            <div className="stage-info">
              <h3>{stage}</h3>
              <p className="status-text">Status: {status}</p>
            </div>
            
            <div className="progress-container">
              <div 
                className="progress-bar" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            
            <p className="progress-text">{progress}% complete</p>
            
            <div className="processing-info">
              <p>This may take a few minutes depending on the video length.</p>
              <p>You can safely leave this page and check your dashboard later.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ProcessingPage;