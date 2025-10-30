# AI-Powered YouTube Summarizer

A full-stack web application that extracts and summarizes YouTube video transcripts using AI models, with multi-language support and various summary formats.

## Features
- Extract transcripts from YouTube videos using YouTube API with Whisper fallback
- Generate multiple summary formats (short, podcast-style)
- Extract key topics with timestamps
- Multi-language support through translation
- User authentication and profile management
- Light/dark theme support
- Real-time processing status updates
- Responsive UI for all devices

## Tech Stack
- **Backend**:
  - MongoDB: Database for users, summaries, and jobs
  - Express.js: Backend API framework
  - Node.js: Runtime environment
  - Bull/Redis: Queue management for processing jobs
- **Frontend**:
  - React.js: Frontend library
  - React Router: Navigation and routing
  - Context API: State management
  - CSS Variables: Theming support
- **Worker**:
  - Python: Processing engine
  - PyTorch: ML framework
  - Transformers: NLP models
  - YouTube Transcript API: Transcript extraction
  - Whisper: Speech-to-text backup

## Complete Setup Instructions

### Prerequisites
- Node.js (v14+)
- Python (v3.8+)
- MongoDB (local or Atlas)
- Redis (for job queue)

### Environment Setup

#### Backend (.env file in /backend)
```
# Server
PORT=5000
NODE_ENV=development

# MongoDB
MONGO_URI=mongodb://localhost:27017/youtube-summarizer
# Or for MongoDB Atlas:
# MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/youtube-summarizer

# JWT
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRE=30d

# Redis
REDIS_URL=redis://localhost:6379

# YouTube API
YOUTUBE_API_KEY=your_youtube_api_key
```

#### Worker (.env file in /worker)
```
# MongoDB
MONGO_URI=mongodb://localhost:27017/youtube-summarizer
# Or for MongoDB Atlas:
# MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/youtube-summarizer

# Redis
REDIS_URL=redis://localhost:6379
```

### Installation Steps

1. **Clone the repository**
   ```
   git clone <repository-url>
   cd AI-Powered-YT-Summarizer
   ```

2. **Install backend dependencies**
   ```
   cd backend
   npm install
   ```

3. **Install frontend dependencies**
   ```
   cd ../frontend
   npm install
   ```

4. **Install worker dependencies**
   ```
   cd ../worker
   pip install -r requirements.txt
   ```

5. **Set up MongoDB**
   - Option 1: Local MongoDB
     - Install MongoDB Community Edition
     - Start MongoDB service
     - The application will automatically create the required collections

   - Option 2: MongoDB Atlas (Free Tier)
     - Create an account at [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
     - Create a new cluster (free tier available)
     - Set up database access (username/password)
     - Set up network access (allow access from anywhere for development)
     - Get your connection string and update the MONGO_URI in .env files

6. **Set up Redis**
   - Option 1: Local Redis
     - Install Redis
     - Start Redis server
   
   - Option 2: Redis Cloud (Free Tier)
     - Create an account at [Redis Cloud](https://redis.com/try-free/)
     - Create a free database
     - Get your connection string and update the REDIS_URL in .env files

7. **Get YouTube API Key**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project
   - Enable YouTube Data API v3
   - Create API credentials
   - Add the API key to your backend .env file

### Running the Application

1. **Start the backend server**
   ```
   cd backend
   npm start
   ```

2. **Start the frontend development server**
   ```
   cd frontend
   npm start
   ```

3. **Start the Python worker**
   ```
   cd worker
   python worker.py
   ```

## API Endpoints Documentation

### Authentication Endpoints

#### Register User
- **URL**: `/api/users/register`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "name": "John Doe",
    "email": "john@example.com",
    "password": "password123"
  }
  ```
- **Response**: 
  ```json
  {
    "token": "jwt_token_here",
    "user": {
      "_id": "user_id",
      "name": "John Doe",
      "email": "john@example.com"
    }
  }
  ```

#### Login User
- **URL**: `/api/users/login`
- **Method**: `POST`
- **Request Body**:
  ```json
  {
    "email": "john@example.com",
    "password": "password123"
  }
  ```
- **Response**: Same as register

#### Get User Profile
- **URL**: `/api/users/profile`
- **Method**: `GET`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Response**:
  ```json
  {
    "user": {
      "_id": "user_id",
      "name": "John Doe",
      "email": "john@example.com",
      "preferences": {
        "theme": "light",
        "defaultLanguage": "en"
      }
    }
  }
  ```

#### Update User Profile
- **URL**: `/api/users/profile`
- **Method**: `PUT`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Request Body**:
  ```json
  {
    "name": "John Updated",
    "preferences": {
      "theme": "dark",
      "defaultLanguage": "es"
    }
  }
  ```
- **Response**: Updated user object

### Summary Endpoints

#### Create Summary Request
- **URL**: `/api/summaries`
- **Method**: `POST`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Request Body**:
  ```json
  {
    "videoUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "languages": ["en", "es", "fr"],
    "summaryFormats": ["short", "podcast"],
    "includeTopics": true
  }
  ```
- **Response**:
  ```json
  {
    "message": "Summary request accepted",
    "summaryId": "summary_id",
    "jobId": "job_id",
    "status": "pending"
  }
  ```

#### Get All User Summaries
- **URL**: `/api/summaries`
- **Method**: `GET`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Response**: Array of summary objects

#### Get Summary by ID
- **URL**: `/api/summaries/:id`
- **Method**: `GET`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Response**: Complete summary object with all data

#### Get Summary Status
- **URL**: `/api/summaries/:id/status`
- **Method**: `GET`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Response**:
  ```json
  {
    "summaryId": "summary_id",
    "summaryStatus": "processing",
    "currentJob": {
      "jobId": "job_id",
      "type": "transcript",
      "status": "processing",
      "progress": 45,
      "createdAt": "2023-05-01T12:00:00Z",
      "updatedAt": "2023-05-01T12:01:30Z"
    }
  }
  ```

#### Delete Summary
- **URL**: `/api/summaries/:id`
- **Method**: `DELETE`
- **Headers**: `Authorization: Bearer jwt_token_here`
- **Response**:
  ```json
  {
    "message": "Summary deleted"
  }
  ```

## MongoDB Schema Information

The application uses three main collections in MongoDB:

### Users Collection
```javascript
const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true,
    unique: true
  },
  password: {
    type: String,
    required: true
  },
  preferences: {
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system'
    },
    defaultLanguage: {
      type: String,
      default: 'en'
    }
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});
```

### Summaries Collection
```javascript
const SummarySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  videoId: {
    type: String,
    required: true
  },
  videoTitle: String,
  videoThumbnail: String,
  videoDuration: Number,
  videoChannel: String,
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  transcript: [
    {
      text: String,
      start: Number,
      duration: Number
    }
  ],
  summaries: {
    en: {
      short: String,
      podcast: String,
      topics: [
        {
          title: String,
          summary: String,
          timestamp_start: Number,
          timestamp_end: Number
        }
      ]
    }
  },
  translations: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  error: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});
```

### Jobs Collection
```javascript
const JobSchema = new mongoose.Schema({
  summaryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Summary',
    required: true
  },
  type: {
    type: String,
    enum: ['transcript', 'summary', 'translation'],
    default: 'transcript'
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending'
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  error: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});
```

## Project Structure and Components

### Backend Structure
- `/backend/config`: Database and queue configuration
- `/backend/middleware`: Authentication, validation, rate limiting
- `/backend/models`: MongoDB schemas
- `/backend/routes`: API endpoints
- `/backend/utils`: Utility functions and logger

### Frontend Structure
- `/frontend/src/components/auth`: Authentication components (Login, Register)
- `/frontend/src/components/dashboard`: Dashboard and summary list
- `/frontend/src/components/layout`: Layout components (Navbar, Footer)
- `/frontend/src/components/summary`: Summary-related components
- `/frontend/src/components/ui`: UI components (ThemeToggle, buttons)
- `/frontend/src/context`: Context providers (AuthContext)

### Worker Structure
- `/worker/processor.py`: Multi-stage video processing
- `/worker/worker.py`: Queue consumer and job processor

## Deployment Options (Free Tier)

### Backend & Frontend
1. **Render.com**
   - Free tier for web services and static sites
   - Auto-deploys from GitHub

2. **Vercel**
   - Free tier for frontend deployment
   - Easy integration with GitHub

3. **Netlify**
   - Free tier for frontend deployment
   - Auto-deploys from GitHub

### MongoDB
- **MongoDB Atlas**
  - Free tier (512MB storage)
  - No credit card required

### Redis
- **Redis Cloud**
  - Free tier (30MB)
  - No credit card required

### Worker
- **Render.com**
  - Free tier for background workers
  - Auto-deploys from GitHub

## Next Steps and Future Enhancements

1. **Implement WebSockets**
   - Replace polling with WebSockets for real-time updates
   - Improve user experience with live progress updates

2. **Add Social Sharing**
   - Allow users to share summaries via social media
   - Generate shareable links for summaries

3. **Implement Analytics**
   - Track popular videos and summary types
   - Provide insights on user preferences

4. **Enhance AI Models**
   - Fine-tune models for better summarization
   - Add more language support

5. **Mobile App**
   - Develop React Native mobile application
   - Enable offline access to saved summaries

## Knowledge Transfer for Developers

### For Backend Developers
- The application uses Express.js with a modular structure
- Authentication is handled via JWT tokens
- Rate limiting is implemented to prevent abuse
- Bull/Redis is used for job queue management
- MongoDB is used with Mongoose for data modeling

### For Frontend Developers
- React is used with functional components and hooks
- Context API is used for state management
- React Router handles navigation
- CSS variables enable theming support
- Components are organized by feature

### For ML/AI Developers
- The worker uses PyTorch and Transformers
- Multiple models are used for different tasks:
  - Whisper for speech-to-text
  - BART for short summarization
  - T5 for podcast-style summarization
  - Sentence Transformers for topic extraction
  - MarianMT for translation
- Models are loaded on-demand to optimize memory usage

## Troubleshooting Common Issues

1. **MongoDB Connection Issues**
   - Check your connection string in .env
   - Ensure network access is properly configured
   - Verify credentials are correct

2. **Redis Connection Issues**
   - Ensure Redis server is running
   - Check connection string in .env
   - Verify port is not blocked by firewall

3. **Worker Not Processing Jobs**
   - Check Redis connection
   - Verify Python dependencies are installed
   - Check for errors in worker logs

4. **API Rate Limiting**
   - The API limits users to 20 summary requests per hour
   - Check response headers for rate limit information

5. **Long Processing Times**
   - Large videos (>1 hour) may take significant time to process
   - Check worker logs for progress information
   - Ensure worker has sufficient resources

## Contributing
Contributions are welcome! Please feel free to submit a Pull Request.

## License
This project is licensed under the MIT License - see the LICENSE file for details.