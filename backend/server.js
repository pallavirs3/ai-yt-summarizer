const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const { createQueues } = require('./config/queue');

// Load environment variables
dotenv.config();

// Connect to MongoDB
connectDB();

// Create app instance
const app = express();
const PORT = process.env.PORT || 5000;

// Initialize Bull queues
const { transcriptQueue, summarizationQueue } = createQueues();

// Make queues available throughout the app
app.set('transcriptQueue', transcriptQueue);
app.set('summarizationQueue', summarizationQueue);

// Middleware
app.use(helmet()); // Security headers
app.use(compression()); // Compress responses
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Import route files
const userRoutes = require('./routes/userRoutes');
const summaryRoutes = require('./routes/summaryRoutes');

// Mount routes
app.use('/api/users', userRoutes);
app.use('/api/summaries', summaryRoutes);

// Basic route
app.get('/', (req, res) => {
  res.send('YouTube Summarizer API is running...');
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Import models
const User = require('./models/User');
const Summary = require('./models/Summary');
const Job = require('./models/Job');

// Transcript processing moved to Python worker

// Summarization processing moved to Python worker

// Error handling middleware
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
  check('videoId', 'Video ID is required').not().isEmpty(),
  protect
], async (req, res) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { videoId } = req.body;
    const { title, url } = req.body; // Optional video metadata
    
    // Create a new summary document
    const summary = new Summary({
      user: req.user._id,
      videoId,
      videoTitle: title || `Video ${videoId}`,
      videoUrl: url || `https://www.youtube.com/watch?v=${videoId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${videoId}/0.jpg`,
      status: 'pending'
    });
    
    await summary.save();
    
    // Create a job for transcript processing
    const job = new Job({
      summaryId: summary._id,
      jobType: 'transcript',
      status: 'pending'
    });
    
    await job.save();
    
    // Add job to queue
    await transcriptQueue.add({
      summaryId: summary._id.toString(),
      jobId: job._id.toString(),
      videoId
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      }
    });
    
    res.status(202).json({ 
      message: 'Transcript processing started',
      summaryId: summary._id,
      jobId: job._id
    });
  } catch (error) {
    logger.error(`Error processing transcript request: ${error.message}`);
    res.status(500).json({ 
      error: 'Failed to process transcript request',
      message: error.message 
    });
  }
});

// Get job status
app.get('/api/jobs/:jobId', protect, async (req, res) => {
  try {
    const job = await Job.findById(req.params.jobId);
    
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    
    // Check if user owns the job (via summary)
    const summary = await Summary.findById(job.summaryId);
    if (summary.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized to access this job' });
    }
    
    res.json(job);
  } catch (error) {
    logger.error(`Error fetching job: ${error.message}`);
    res.status(500).json({ 
      error: 'Failed to fetch job',
      message: error.message 
    });
  }
});

// Summarize transcript
app.post('/api/summarize', [
  check('summaryId', 'Summary ID is required').not().isEmpty(),
  protect
], async (req, res) => {
  // Validate request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { summaryId } = req.body;
    
    // Check if summary exists and belongs to user
    const summary = await Summary.findById(summaryId);
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    if (summary.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Not authorized to access this summary' });
    }
    
    if (summary.status !== 'completed' || !summary.fullText) {
      return res.status(400).json({ error: 'Transcript not ready for summarization' });
    }
    
    // Create a job for summarization
    const job = new Job({
      summaryId: summary._id,
      jobType: 'summarize',
      status: 'pending'
    });
    
    await job.save();
    
    // Update summary status
    summary.status = 'processing';
    await summary.save();
    
    // Add job to queue
    await summarizationQueue.add({
      summaryId: summary._id.toString(),
      jobId: job._id.toString(),
      text: summary.fullText
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      }
    });
    
    res.status(202).json({ 
      message: 'Summarization started',
      summaryId: summary._id,
      jobId: job._id
    });
  } catch (error) {
    logger.error(`Error processing summarization request: ${error.message}`);
    res.status(500).json({ 
      error: 'Failed to process summarization request',
      message: error.message 
    });
  }
});

// Transcript processing moved to Python worker

// Summarization processing moved to Python worker

// Error handling middleware
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});