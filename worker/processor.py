"""
Video Processor Module
Handles multi-stage processing of YouTube videos:
1. Transcript extraction
2. Summarization
3. Translation
4. Topic extraction
"""
import os
import time
import logging
from pathlib import Path
import tempfile
from typing import List, Dict, Any, Callable, Optional, Union

import torch
import numpy as np
from youtube_transcript_api import YouTubeTranscriptApi, TranscriptsDisabled, NoTranscriptFound
from pytube import YouTube
from moviepy.editor import VideoFileClip
import whisper
from transformers import (
    BartForConditionalGeneration, 
    BartTokenizer,
    T5ForConditionalGeneration,
    T5Tokenizer,
    MarianMTModel,
    MarianTokenizer
)
from sentence_transformers import SentenceTransformer
from sklearn.cluster import KMeans

# Configure logging
logger = logging.getLogger('video_processor')

class VideoProcessor:
    """Handles the multi-stage processing of YouTube videos"""
    
    def __init__(self):
        """Initialize the processor with required models"""
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        logger.info(f"Using device: {self.device}")
        
        # Initialize models as None, will be loaded on demand
        self.whisper_model = None
        self.bart_model = None
        self.bart_tokenizer = None
        self.t5_model = None
        self.t5_tokenizer = None
        self.sentence_transformer = None
        self.translation_models = {}
        self.translation_tokenizers = {}
        
        # Create temp directory for downloads
        self.temp_dir = Path(tempfile.gettempdir()) / "youtube_summarizer"
        self.temp_dir.mkdir(exist_ok=True)
        
        # Language codes mapping
        self.language_codes = {
            'en': 'english',
            'es': 'spanish',
            'fr': 'french',
            'de': 'german',
            'it': 'italian',
            'pt': 'portuguese',
            'ru': 'russian',
            'zh': 'chinese',
            'ja': 'japanese',
            'ko': 'korean',
            'ar': 'arabic',
            'hi': 'hindi'
        }
        
        # Translation model mapping
        self.translation_model_names = {
            'es': 'Helsinki-NLP/opus-mt-en-es',
            'fr': 'Helsinki-NLP/opus-mt-en-fr',
            'de': 'Helsinki-NLP/opus-mt-en-de',
            'it': 'Helsinki-NLP/opus-mt-en-it',
            'pt': 'Helsinki-NLP/opus-mt-en-pt',
            'ru': 'Helsinki-NLP/opus-mt-en-ru',
            'zh': 'Helsinki-NLP/opus-mt-en-zh',
            'ja': 'Helsinki-NLP/opus-mt-en-jap',
            'ko': 'Helsinki-NLP/opus-mt-en-ko',
            'ar': 'Helsinki-NLP/opus-mt-en-ar',
            'hi': 'Helsinki-NLP/opus-mt-en-hi'
        }
    
    def _load_whisper_model(self):
        """Load Whisper model for transcription"""
        if self.whisper_model is None:
            logger.info("Loading Whisper model")
            self.whisper_model = whisper.load_model("base")
            logger.info("Whisper model loaded")
        return self.whisper_model
    
    def _load_bart_model(self):
        """Load BART model for short summarization"""
        if self.bart_model is None or self.bart_tokenizer is None:
            logger.info("Loading BART model")
            model_name = "facebook/bart-large-cnn"
            self.bart_tokenizer = BartTokenizer.from_pretrained(model_name)
            self.bart_model = BartForConditionalGeneration.from_pretrained(model_name).to(self.device)
            logger.info("BART model loaded")
        return self.bart_model, self.bart_tokenizer
    
    def _load_t5_model(self):
        """Load T5 model for podcast summarization"""
        if self.t5_model is None or self.t5_tokenizer is None:
            logger.info("Loading T5 model")
            model_name = "t5-base"
            self.t5_tokenizer = T5Tokenizer.from_pretrained(model_name)
            self.t5_model = T5ForConditionalGeneration.from_pretrained(model_name).to(self.device)
            logger.info("T5 model loaded")
        return self.t5_model, self.t5_tokenizer
    
    def _load_sentence_transformer(self):
        """Load Sentence Transformer for topic extraction"""
        if self.sentence_transformer is None:
            logger.info("Loading Sentence Transformer model")
            self.sentence_transformer = SentenceTransformer('all-MiniLM-L6-v2')
            logger.info("Sentence Transformer model loaded")
        return self.sentence_transformer
    
    def _load_translation_model(self, target_lang):
        """Load translation model for target language"""
        if target_lang not in self.translation_models:
            model_name = self.translation_model_names.get(target_lang)
            if not model_name:
                raise ValueError(f"Unsupported target language: {target_lang}")
            
            logger.info(f"Loading translation model for {target_lang}")
            self.translation_tokenizers[target_lang] = MarianTokenizer.from_pretrained(model_name)
            self.translation_models[target_lang] = MarianMTModel.from_pretrained(model_name).to(self.device)
            logger.info(f"Translation model for {target_lang} loaded")
        
        return self.translation_models[target_lang], self.translation_tokenizers[target_lang]
    
    def _get_youtube_transcript(self, video_id: str) -> List[Dict[str, Any]]:
        """Get transcript from YouTube API"""
        try:
            transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)
            
            # Try to get English transcript first
            try:
                transcript = transcript_list.find_transcript(['en'])
            except NoTranscriptFound:
                # If no English transcript, get the first available and translate it
                transcript = transcript_list.find_transcript(['en-US', 'en-GB'])
                
            transcript_data = transcript.fetch()
            return transcript_data
            
        except (TranscriptsDisabled, NoTranscriptFound) as e:
            logger.warning(f"No transcript found via YouTube API: {str(e)}")
            return None
        except Exception as e:
            logger.error(f"Error getting YouTube transcript: {str(e)}")
            return None
    
    def _download_audio(self, video_id: str) -> str:
        """Download audio from YouTube video"""
        try:
            url = f"https://www.youtube.com/watch?v={video_id}"
            yt = YouTube(url)
            
            # Get audio stream
            audio_stream = yt.streams.filter(only_audio=True).first()
            
            # Download to temp directory
            output_path = self.temp_dir / f"{video_id}.mp4"
            audio_stream.download(output_path=str(self.temp_dir), filename=f"{video_id}.mp4")
            
            return str(output_path)
        except Exception as e:
            logger.error(f"Error downloading audio: {str(e)}")
            raise
    
    def _extract_audio(self, video_path: str) -> str:
        """Extract audio from video file"""
        try:
            audio_path = video_path.replace('.mp4', '.wav')
            video = VideoFileClip(video_path)
            video.audio.write_audiofile(audio_path)
            return audio_path
        except Exception as e:
            logger.error(f"Error extracting audio: {str(e)}")
            raise
    
    def _transcribe_with_whisper(self, audio_path: str) -> List[Dict[str, Any]]:
        """Transcribe audio using Whisper"""
        try:
            model = self._load_whisper_model()
            result = model.transcribe(audio_path, fp16=False)
            
            # Convert to YouTube transcript format
            transcript = []
            for segment in result["segments"]:
                transcript.append({
                    "text": segment["text"],
                    "start": segment["start"],
                    "duration": segment["end"] - segment["start"]
                })
            
            return transcript
        except Exception as e:
            logger.error(f"Error transcribing with Whisper: {str(e)}")
            raise
    
    def _generate_short_summary(self, transcript_text: str) -> str:
        """Generate short summary using BART"""
        try:
            model, tokenizer = self._load_bart_model()
            
            # Truncate input if too long
            max_length = 1024
            if len(transcript_text.split()) > max_length:
                words = transcript_text.split()
                # Take first 60% and last 40% of words to capture important content
                first_part = words[:int(max_length * 0.6)]
                last_part = words[-int(max_length * 0.4):]
                transcript_text = ' '.join(first_part + last_part)
            
            inputs = tokenizer([transcript_text], max_length=1024, return_tensors="pt", truncation=True).to(self.device)
            summary_ids = model.generate(
                inputs["input_ids"], 
                num_beams=4,
                min_length=100,
                max_length=200,
                length_penalty=2.0,
                early_stopping=True
            )
            
            summary = tokenizer.decode(summary_ids[0], skip_special_tokens=True)
            return summary
        except Exception as e:
            logger.error(f"Error generating short summary: {str(e)}")
            raise
    
    def _generate_podcast_summary(self, transcript_text: str) -> str:
        """Generate longer podcast-style summary using T5"""
        try:
            model, tokenizer = self._load_t5_model()
            
            # Process in chunks if transcript is too long
            max_chunk_length = 512
            words = transcript_text.split()
            chunks = []
            
            for i in range(0, len(words), max_chunk_length):
                chunk = ' '.join(words[i:i + max_chunk_length])
                chunks.append(chunk)
            
            # Generate summary for each chunk
            chunk_summaries = []
            for chunk in chunks:
                input_text = f"summarize: {chunk}"
                inputs = tokenizer([input_text], max_length=512, return_tensors="pt", truncation=True).to(self.device)
                
                summary_ids = model.generate(
                    inputs["input_ids"],
                    num_beams=4,
                    min_length=100,
                    max_length=200,
                    length_penalty=2.0,
                    early_stopping=True
                )
                
                chunk_summary = tokenizer.decode(summary_ids[0], skip_special_tokens=True)
                chunk_summaries.append(chunk_summary)
            
            # Combine chunk summaries and generate final summary
            combined_summary = " ".join(chunk_summaries)
            
            # Generate final summary from combined chunk summaries
            if len(chunks) > 1:
                input_text = f"summarize: {combined_summary}"
                inputs = tokenizer([input_text], max_length=512, return_tensors="pt", truncation=True).to(self.device)
                
                summary_ids = model.generate(
                    inputs["input_ids"],
                    num_beams=4,
                    min_length=500,
                    max_length=800,
                    length_penalty=2.0,
                    early_stopping=True
                )
                
                final_summary = tokenizer.decode(summary_ids[0], skip_special_tokens=True)
                return final_summary
            else:
                return combined_summary
        except Exception as e:
            logger.error(f"Error generating podcast summary: {str(e)}")
            raise
    
    def _extract_topics(self, transcript: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Extract topics from transcript using sentence embeddings and clustering"""
        try:
            # Extract sentences with timestamps
            sentences = []
            timestamps = []
            
            for segment in transcript:
                text = segment["text"].strip()
                if text:
                    sentences.append(text)
                    timestamps.append({
                        "start": segment["start"],
                        "duration": segment["duration"]
                    })
            
            # Generate embeddings
            model = self._load_sentence_transformer()
            embeddings = model.encode(sentences)
            
            # Determine optimal number of clusters (between 3 and 8)
            n_clusters = min(max(3, len(sentences) // 20), 8)
            
            # Cluster embeddings
            kmeans = KMeans(n_clusters=n_clusters, random_state=42).fit(embeddings)
            labels = kmeans.labels_
            
            # Group sentences by cluster
            clusters = {}
            for i, label in enumerate(labels):
                if label not in clusters:
                    clusters[label] = {
                        "sentences": [],
                        "timestamps": []
                    }
                clusters[label]["sentences"].append(sentences[i])
                clusters[label]["timestamps"].append(timestamps[i])
            
            # Generate topic summaries
            topics = []
            for label, cluster in clusters.items():
                # Get representative sentences (closest to cluster center)
                cluster_center = kmeans.cluster_centers_[label]
                distances = np.linalg.norm(embeddings[labels == label] - cluster_center, axis=1)
                closest_idx = np.argsort(distances)[:3]  # Get top 3 closest sentences
                
                # Get indices in original list
                original_indices = np.where(labels == label)[0][closest_idx]
                
                # Extract key sentences
                key_sentences = [sentences[i] for i in original_indices]
                
                # Get timestamp range
                start_times = [ts["start"] for ts in cluster["timestamps"]]
                min_time = min(start_times)
                max_time = max(start_times) + cluster["timestamps"][start_times.index(max(start_times))]["duration"]
                
                # Generate mini-summary
                mini_summary = self._generate_short_summary(" ".join(cluster["sentences"]))
                
                # Determine topic title (first sentence of mini-summary)
                topic_title = mini_summary.split(".")[0] + "."
                
                topics.append({
                    "title": topic_title,
                    "summary": mini_summary,
                    "key_sentences": key_sentences,
                    "timestamp_start": min_time,
                    "timestamp_end": max_time
                })
            
            # Sort topics by timestamp
            topics.sort(key=lambda x: x["timestamp_start"])
            
            return topics
        except Exception as e:
            logger.error(f"Error extracting topics: {str(e)}")
            raise
    
    def _translate_text(self, text: str, target_lang: str) -> str:
        """Translate text to target language"""
        try:
            if target_lang == 'en':  # No translation needed
                return text
                
            model, tokenizer = self._load_translation_model(target_lang)
            
            # Process in chunks if text is too long
            max_chunk_length = 512
            words = text.split()
            chunks = []
            
            for i in range(0, len(words), max_chunk_length):
                chunk = ' '.join(words[i:i + max_chunk_length])
                chunks.append(chunk)
            
            # Translate each chunk
            translated_chunks = []
            for chunk in chunks:
                inputs = tokenizer([chunk], return_tensors="pt").to(self.device)
                translated_ids = model.generate(**inputs)
                translated_text = tokenizer.decode(translated_ids[0], skip_special_tokens=True)
                translated_chunks.append(translated_text)
            
            # Combine translated chunks
            return " ".join(translated_chunks)
        except Exception as e:
            logger.error(f"Error translating text: {str(e)}")
            raise
    
    def _translate_summaries(self, summaries: Dict[str, Any], target_langs: List[str]) -> Dict[str, Dict[str, Any]]:
        """Translate summaries to target languages"""
        translations = {}
        
        for lang in target_langs:
            if lang == 'en':  # Skip English as it's the source
                continue
                
            translations[lang] = {}
            
            # Translate short summary
            if 'short' in summaries:
                translations[lang]['short'] = self._translate_text(summaries['short'], lang)
            
            # Translate podcast summary
            if 'podcast' in summaries:
                translations[lang]['podcast'] = self._translate_text(summaries['podcast'], lang)
            
            # Translate topics
            if 'topics' in summaries:
                translations[lang]['topics'] = []
                for topic in summaries['topics']:
                    translated_topic = {
                        'title': self._translate_text(topic['title'], lang),
                        'summary': self._translate_text(topic['summary'], lang),
                        'timestamp_start': topic['timestamp_start'],
                        'timestamp_end': topic['timestamp_end']
                    }
                    translations[lang]['topics'].append(translated_topic)
        
        return translations
    
    def process_video_summary(
        self, 
        video_id: str, 
        languages: List[str] = ['en'], 
        summary_formats: List[str] = ['short'], 
        include_topics: bool = False,
        progress_callback: Optional[Callable[[str, int], None]] = None
    ) -> Dict[str, Any]:
        """
        Process a video to generate summaries
        
        Args:
            video_id: YouTube video ID
            languages: List of language codes to generate summaries for
            summary_formats: List of summary formats to generate ('short', 'podcast')
            include_topics: Whether to extract topics
            progress_callback: Callback function to report progress
            
        Returns:
            Dictionary containing generated summaries and metadata
        """
        start_time = time.time()
        result = {
            'videoId': video_id,
            'transcript': None,
            'summaries': {
                'en': {}  # English summaries
            },
            'translations': {},
            'metadata': {
                'processingTime': 0,
                'wordCount': 0
            }
        }
        
        try:
            # Stage 1: Transcript Extraction (0-30%)
            if progress_callback:
                progress_callback("transcript_extraction", 0)
            
            # Try YouTube API first
            transcript = self._get_youtube_transcript(video_id)
            
            # Fallback to Whisper if needed
            if not transcript:
                logger.info(f"Falling back to Whisper for video {video_id}")
                audio_path = self._download_audio(video_id)
                audio_wav_path = self._extract_audio(audio_path)
                transcript = self._transcribe_with_whisper(audio_wav_path)
                
                # Clean up temp files
                try:
                    os.remove(audio_path)
                    os.remove(audio_wav_path)
                except:
                    pass
            
            if progress_callback:
                progress_callback("transcript_extraction", 30)
            
            # Store transcript
            result['transcript'] = transcript
            
            # Extract full text for summarization
            transcript_text = " ".join([segment["text"] for segment in transcript])
            result['metadata']['wordCount'] = len(transcript_text.split())
            
            # Stage 2: Summarization (30-70%)
            if progress_callback:
                progress_callback("summarization", 30)
            
            # Generate requested summary formats
            if 'short' in summary_formats:
                result['summaries']['en']['short'] = self._generate_short_summary(transcript_text)
                if progress_callback:
                    progress_callback("summarization", 45)
            
            if 'podcast' in summary_formats:
                result['summaries']['en']['podcast'] = self._generate_podcast_summary(transcript_text)
                if progress_callback:
                    progress_callback("summarization", 60)
            
            # Extract topics if requested
            if include_topics:
                result['summaries']['en']['topics'] = self._extract_topics(transcript)
                if progress_callback:
                    progress_callback("summarization", 70)
            
            # Stage 3: Translation (70-90%)
            if progress_callback:
                progress_callback("translation", 70)
            
            # Translate summaries to requested languages
            if len(languages) > 1:  # Skip if only English is requested
                result['translations'] = self._translate_summaries(
                    result['summaries']['en'], 
                    [lang for lang in languages if lang != 'en']
                )
            
            if progress_callback:
                progress_callback("translation", 90)
            
            # Stage 4: Finalization (90-100%)
            if progress_callback:
                progress_callback("finalization", 90)
            
            # Calculate metadata
            result['metadata']['processingTime'] = time.time() - start_time
            
            if progress_callback:
                progress_callback("finalization", 100)
            
            return result
            
        except Exception as e:
            logger.error(f"Error processing video {video_id}: {str(e)}")
            raise