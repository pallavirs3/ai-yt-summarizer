const express = require('express');
const axios = require('axios');
const Summary = require('../models/Summary');
const Job = require('../models/Job');
const { protect } = require('../middleware/auth');
const summaryRateLimiter = require('../middleware/rateLimiter');
const { summaryRequestRules, validate } = require('../middleware/validation');
const logger = require('../utils/logger');

const router = express.Router();

// @route   POST /api/summaries
// @desc    Create a new summary request
// @access  Private
router.post('/', [
  protect,
  summaryRateLimiter,
  summaryRequestRules,
  validate
], async (req, res) => {
  const { videoUrl, languages, summaryFormats, includeTopics } = req.body;
  const videoId = req.videoId; // Added by validation middleware

  try {
    // Check if summary already exists for this user and video
    let summary = await Summary.findOne({ 
      user: req.user.id,
      videoId
    });

    if (summary && summary.status === 'completed') {
      logger.info(`Returning existing summary for video ${videoId} and user ${req.user.id}`);
      return res.json(summary);
    }

    // Fetch video metadata from YouTube API
    let videoMetadata;
    try {
      const apiKey = process.env.YOUTUBE_API_KEY;
      const response = await axios.get(`https://www.googleapis.com/youtube/v3/videos`, {
        params: {
          part: 'snippet,contentDetails,statistics',
          id: videoId,
          key: apiKey
        }
      });

      if (!response.data.items || response.data.items.length === 0) {
        return res.status(400).json({ error: 'Video not found or not accessible' });
      }

      const video = response.data.items[0];
      
      // Check if video is too long (>3 hours)
      const duration = video.contentDetails.duration;
      const durationMatch = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      
      if (durationMatch) {
        const hours = parseInt(durationMatch[1] || 0);
        if (hours >= 3) {
          return res.status(400).json({ 
            error: 'Video is too long. Maximum duration is 3 hours.' 
          });
        }
      }

      videoMetadata = {
        videoId,
        videoTitle: video.snippet.title,
        channelTitle: video.snippet.channelTitle,
        publishedAt: video.snippet.publishedAt,
        thumbnailUrl: video.snippet.thumbnails.high?.url || video.snippet.thumbnails.default?.url,
        videoDuration: video.contentDetails.duration
      };
    } catch (err) {
      logger.error(`YouTube API error: ${err.message}`);
      return res.status(500).json({ error: 'Failed to fetch video metadata' });
    }

    // Create or update summary document
    if (summary) {
      // Update existing summary if it's not completed
      summary.status = 'pending';
      summary.error = null;
      summary.languages = languages;
      summary.summaryFormats = summaryFormats;
      summary.includeTopics = includeTopics;
      summary.videoTitle = videoMetadata.videoTitle;
      summary.channelTitle = videoMetadata.channelTitle;
      summary.publishedAt = videoMetadata.publishedAt;
      summary.thumbnailUrl = videoMetadata.thumbnailUrl;
      summary.videoDuration = videoMetadata.videoDuration;
      await summary.save();
    } else {
      // Create new summary document
      summary = await Summary.create({
        user: req.user.id,
        videoId,
        videoUrl,
        videoTitle: videoMetadata.videoTitle,
        channelTitle: videoMetadata.channelTitle,
        publishedAt: videoMetadata.publishedAt,
        thumbnailUrl: videoMetadata.thumbnailUrl,
        videoDuration: videoMetadata.videoDuration,
        languages,
        summaryFormats,
        includeTopics,
        status: 'pending'
      });
    }

    // Create job in database
    const job = await Job.create({
      summaryId: summary._id,
      userId: req.user.id,
      type: 'transcript',
      status: 'pending',
      priority: 1,
      retryCount: 0,
      maxRetries: 3
    });

    // Add job to Redis queue
    req.app.get('transcriptQueue').add({
      jobId: job._id.toString(),
      summaryId: summary._id.toString(),
      videoId,
      languages,
      summaryFormats,
      includeTopics
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000
      }
    });

    // Return response with summary ID and job ID
    return res.status(202).json({
      message: 'Summary request accepted',
      summaryId: summary._id,
      jobId: job._id,
      status: 'pending'
    });
  } catch (err) {
    logger.error(`Summary request error: ${err.message}`);
    return res.status(500).json({ error: 'Server error processing summary request' });
  }
});

// @route   GET /api/summaries
// @desc    Get all summaries for the authenticated user
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const summaries = await Summary.find({ user: req.user.id })
      .sort({ createdAt: -1 });
    
    res.json(summaries);
  } catch (err) {
    logger.error(`Get summaries error: ${err.message}`);
    res.status(500).json({ error: 'Server error fetching summaries' });
  }
});

// @route   GET /api/summaries/:id
// @desc    Get a summary by ID
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const summary = await Summary.findById(req.params.id);
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    // Check if summary belongs to user
    if (summary.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to access this summary' });
    }
    
    res.json(summary);
  } catch (err) {
    logger.error(`Get summary error: ${err.message}`);
    res.status(500).json({ error: 'Server error fetching summary' });
  }
});

// @route   GET /api/summaries/:id/status
// @desc    Get the status of a summary
// @access  Private
router.get('/:id/status', protect, async (req, res) => {
  try {
    const summary = await Summary.findById(req.params.id);
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    // Check if summary belongs to user
    if (summary.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to access this summary' });
    }
    
    // Get the latest job for this summary
    const currentJob = await Job.findOne({ 
      summaryId: summary._id 
    }).sort({ createdAt: -1 });
    
    res.json({
      summaryId: summary._id,
      summaryStatus: summary.status,
      currentJob: currentJob ? {
        jobId: currentJob._id,
        type: currentJob.type,
        status: currentJob.status,
        progress: currentJob.progress,
        createdAt: currentJob.createdAt,
        updatedAt: currentJob.updatedAt
      } : null,
      error: summary.error
    });
  } catch (err) {
    logger.error(`Get summary status error: ${err.message}`);
    res.status(500).json({ error: 'Server error fetching summary status' });
  }
});

// @route   DELETE /api/summaries/:id
// @desc    Delete a summary
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const summary = await Summary.findById(req.params.id);
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    // Check if summary belongs to user
    if (summary.user.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized to delete this summary' });
    }
    
    // Delete all jobs associated with this summary
    await Job.deleteMany({ summaryId: summary._id });
    
    // Delete the summary
    await summary.remove();
    
    res.json({ message: 'Summary deleted' });
  } catch (err) {
    logger.error(`Delete summary error: ${err.message}`);
    res.status(500).json({ error: 'Server error deleting summary' });
  }
});

module.exports = router;

    res.status(202).json({ 
      message: 'Summary request accepted',
      summaryId: summary._id
    });
  } catch (error) {
    logger.error(`Summary creation error: ${error.message}`);
    res.status(500).json({ error: 'Server error' });
  }
});

// @route   GET /api/summaries
// @desc    Get all summaries for a user
// @access  Private
router.get('/', protect, async (req, res) => {
  try {
    const summaries = await Summary.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .select('-transcript -fullText'); // Exclude large text fields
    
    res.json(summaries);
  } catch (error) {
    logger.error(`Summaries fetch error: ${error.message}`);
    res.status(500).json({ error: 'Server error' });
  }
});

// @route   GET /api/summaries/:id
// @desc    Get summary by ID
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const summary = await Summary.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    res.json(summary);
  } catch (error) {
    logger.error(`Summary fetch error: ${error.message}`);
    res.status(500).json({ error: 'Server error' });
  }
});

// @route   GET /api/summaries/:id/status
// @desc    Get summary status by ID
// @access  Private
router.get('/:id/status', protect, async (req, res) => {
  try {
    const summary = await Summary.findOne({
      _id: req.params.id,
      user: req.user._id
    }).select('status error processingTime');
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    // Get latest job for this summary
    const latestJob = await Job.findOne({ summaryId: summary._id })
      .sort({ createdAt: -1 })
      .select('jobType status progress');
    
    res.json({
      summaryStatus: summary.status,
      error: summary.error,
      processingTime: summary.processingTime,
      currentJob: latestJob ? {
        type: latestJob.jobType,
        status: latestJob.status,
        progress: latestJob.progress
      } : null
    });
  } catch (error) {
    logger.error(`Status fetch error: ${error.message}`);
    res.status(500).json({ error: 'Server error' });
  }
});

// @route   DELETE /api/summaries/:id
// @desc    Delete a summary
// @access  Private
router.delete('/:id', protect, async (req, res) => {
  try {
    const summary = await Summary.findOne({
      _id: req.params.id,
      user: req.user._id
    });
    
    if (!summary) {
      return res.status(404).json({ error: 'Summary not found' });
    }
    
    // Delete associated jobs
    await Job.deleteMany({ summaryId: summary._id });
    
    // Delete summary
    await summary.remove();
    
    res.json({ message: 'Summary deleted' });
  } catch (error) {
    logger.error(`Summary deletion error: ${error.message}`);
    res.status(500).json({ error: 'Server error' });
  }
});

// Helper function to extract YouTube video ID from URL
function extractVideoId(url) {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
}

module.exports = router;