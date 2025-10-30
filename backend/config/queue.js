const Queue = require('bull');
const logger = require('../utils/logger');

// Configure Redis connection options
const redisConfig = {
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined
  }
};

// Create queues
const createQueues = () => {
  // Queue for transcript extraction jobs
  const transcriptQueue = new Queue('transcript-processing', redisConfig);
  
  // Queue for AI summarization jobs
  const summarizationQueue = new Queue('summarization-processing', redisConfig);

  // Log queue events
  const setupQueueEvents = (queue) => {
    queue.on('error', (error) => {
      logger.error(`Queue ${queue.name} error: ${error.message}`);
    });

    queue.on('failed', (job, error) => {
      logger.error(`Job ${job.id} in ${queue.name} failed: ${error.message}`);
    });

    queue.on('completed', (job) => {
      logger.info(`Job ${job.id} in ${queue.name} completed successfully`);
    });
  };

  setupQueueEvents(transcriptQueue);
  setupQueueEvents(summarizationQueue);

  return {
    transcriptQueue,
    summarizationQueue
  };
};

module.exports = { createQueues };