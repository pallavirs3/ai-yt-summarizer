#!/usr/bin/env python3
"""
YouTube Summary Worker
Processes jobs from Redis queue to generate video summaries
"""
import os
import time
import json
import logging
from datetime import datetime
import redis
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure
from processor import VideoProcessor

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler('worker.log')
    ]
)
logger = logging.getLogger('summary_worker')

# Connect to MongoDB
MONGO_URI = os.getenv('MONGO_URI', 'mongodb://localhost:27017/youtube-summarizer')
try:
    mongo_client = MongoClient(MONGO_URI)
    db = mongo_client.get_database()
    summaries_collection = db.summaries
    jobs_collection = db.jobs
    logger.info("Connected to MongoDB")
except ConnectionFailure as e:
    logger.error(f"Failed to connect to MongoDB: {e}")
    raise

# Connect to Redis
REDIS_URL = os.getenv('REDIS_URL', 'redis://localhost:6379')
try:
    redis_client = redis.from_url(REDIS_URL)
    redis_client.ping()
    logger.info("Connected to Redis")
except redis.ConnectionError as e:
    logger.error(f"Failed to connect to Redis: {e}")
    raise

# Initialize video processor
processor = VideoProcessor()

def update_job_status(job_id, status, progress=None, error=None):
    """Update job status in MongoDB"""
    update_data = {
        'status': status,
        'updatedAt': datetime.utcnow()
    }
    
    if progress is not None:
        update_data['progress'] = progress
    
    if error:
        update_data['error'] = error
    
    try:
        jobs_collection.update_one(
            {'_id': job_id},
            {'$set': update_data}
        )
        logger.info(f"Updated job {job_id} status to {status}")
    except Exception as e:
        logger.error(f"Failed to update job status: {e}")

def update_summary_status(summary_id, status, data=None, error=None):
    """Update summary status in MongoDB"""
    update_data = {
        'status': status,
        'updatedAt': datetime.utcnow()
    }
    
    if data:
        for key, value in data.items():
            update_data[key] = value
    
    if error:
        update_data['error'] = error
    
    try:
        summaries_collection.update_one(
            {'_id': summary_id},
            {'$set': update_data}
        )
        logger.info(f"Updated summary {summary_id} status to {status}")
    except Exception as e:
        logger.error(f"Failed to update summary status: {e}")

def process_job(job_data):
    """Process a job from the queue"""
    job_id = job_data.get('jobId')
    summary_id = job_data.get('summaryId')
    video_id = job_data.get('videoId')
    languages = job_data.get('languages', ['en'])
    summary_formats = job_data.get('summaryFormats', ['short'])
    include_topics = job_data.get('includeTopics', False)
    
    logger.info(f"Processing job {job_id} for video {video_id}")
    
    try:
        # Update job and summary status to processing
        update_job_status(job_id, 'processing', progress=0)
        update_summary_status(summary_id, 'processing')
        
        # Process video summary
        result = processor.process_video_summary(
            video_id=video_id,
            languages=languages,
            summary_formats=summary_formats,
            include_topics=include_topics,
            progress_callback=lambda stage, progress: update_job_status(job_id, 'processing', progress)
        )
        
        # Update summary with results
        update_summary_status(summary_id, 'completed', data=result)
        update_job_status(job_id, 'completed', progress=100)
        
        logger.info(f"Successfully processed job {job_id}")
        return True
        
    except Exception as e:
        error_message = str(e)
        logger.error(f"Error processing job {job_id}: {error_message}")
        update_job_status(job_id, 'failed', error=error_message)
        update_summary_status(summary_id, 'failed', error=error_message)
        return False

def poll_queue():
    """Poll the Redis queue for new jobs"""
    queue_key = 'bull:transcript-processing:wait'
    processing_key = 'bull:transcript-processing:active'
    
    while True:
        try:
            # Check for jobs in the wait queue
            waiting_jobs = redis_client.lrange(queue_key, 0, 0)
            
            if waiting_jobs:
                job_data_raw = waiting_jobs[0]
                job_data = json.loads(job_data_raw)
                
                # Move job to active queue
                redis_client.lrem(queue_key, 1, job_data_raw)
                redis_client.lpush(processing_key, job_data_raw)
                
                # Process the job
                success = process_job(job_data['data'])
                
                # Remove from active queue
                redis_client.lrem(processing_key, 1, job_data_raw)
                
                # Add to completed or failed queue
                target_queue = 'bull:transcript-processing:completed' if success else 'bull:transcript-processing:failed'
                redis_client.lpush(target_queue, job_data_raw)
            
            # Sleep before next poll
            time.sleep(1)
            
        except Exception as e:
            logger.error(f"Error polling queue: {e}")
            time.sleep(5)  # Wait longer on error

if __name__ == "__main__":
    logger.info("Starting YouTube Summary Worker")
    poll_queue()