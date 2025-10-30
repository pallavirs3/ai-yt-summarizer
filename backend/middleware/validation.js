const { body, validationResult } = require('express-validator');
const logger = require('../utils/logger');

// Validate YouTube URL format
const validateYouTubeUrl = (value) => {
  const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})(\S*)?$/;
  if (!youtubeRegex.test(value)) {
    throw new Error('Invalid YouTube URL format');
  }
  return true;
};

// Extract video ID from YouTube URL
const extractVideoId = (url) => {
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
};

// Validation rules for summary request
const summaryRequestRules = [
  body('videoUrl')
    .notEmpty().withMessage('YouTube URL is required')
    .custom(validateYouTubeUrl),
  
  body('languages')
    .isArray().withMessage('Languages must be an array')
    .notEmpty().withMessage('At least one language is required')
    .custom(languages => {
      const validLanguages = ['en', 'es', 'fr', 'de', 'zh'];
      return languages.every(lang => validLanguages.includes(lang));
    }).withMessage('Invalid language selection'),
  
  body('summaryFormats')
    .isArray().withMessage('Summary formats must be an array')
    .notEmpty().withMessage('At least one summary format is required')
    .custom(formats => {
      const validFormats = ['short', 'podcast'];
      return formats.every(format => validFormats.includes(format));
    }).withMessage('Invalid summary format selection'),
  
  body('includeTopics')
    .isBoolean().withMessage('Include topics must be a boolean value')
];

// Middleware to validate request
const validate = (req, res, next) => {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    logger.warn(`Validation error: ${JSON.stringify(errors.array())}`);
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  
  // Add extracted videoId to request
  req.videoId = extractVideoId(req.body.videoUrl);
  
  next();
};

module.exports = {
  summaryRequestRules,
  validate,
  extractVideoId
};