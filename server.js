import express from 'express';
import cors from 'cors';
import { loadEmbeddings } from './utils/embeddings.js';
import { getTopKChunks } from './utils/similarity.js';
import axios from 'axios';

const app = express();
const PORT = process.env.PORT || 3005;
const OLLAMA_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const EMBEDDING_MODEL = 'embeddinggemma';
const LLM_MODEL = process.env.LLM_MODEL || 'llama3.2';

// Middleware
app.use(cors()); // Enable CORS for frontend
app.use(express.json());

// Load embeddings on startup
let embeddingsData = null;
try {
  embeddingsData = loadEmbeddings();
  console.log(`✓ Loaded ${embeddingsData.length} embeddings`);
} catch (error) {
  console.warn('⚠ Warning: Could not load embeddings:', error.message);
  console.warn('Run "npm run generate:embeddings" to create embeddings.json');
}

/**
 * Generate embedding for text using Ollama
 */
async function generateEmbedding(text) {
  const resp = await axios.post(`${OLLAMA_URL}/api/embed`, {
    model: EMBEDDING_MODEL,
    input: text
  }, { timeout: 120_000 });
  
  return resp.data.embeddings?.[0] || [];
}

/**
 * Ask Ollama a question with context (Enhanced with better prompting)
 */
async function askWithContext(question, context, model = LLM_MODEL) {
  const prompt = `You are an expert document analyst. Your task is to answer questions based STRICTLY on the provided context.

CRITICAL RULES:
1. Answer ONLY using information explicitly stated in the context
2. If the answer is not in the context, respond: "I cannot answer this based on the provided information."
3. When answering, quote or reference specific parts of the context
4. Be precise and factual - no assumptions or general knowledge
5. If partially answered, state what you can answer and what's missing

EXAMPLE RESPONSES:
Good: "According to the context, Starbucks has 500 HR employees in their Partner Resources Department."
Good: "The context mentions three types: IaaS, PaaS, and SaaS."
Good: "I cannot answer this based on the provided information. The context discusses HR practices but doesn't mention revenue."

Context Information:
---
${context}
---

Question: ${question}

Provide a clear, accurate answer based ONLY on the context above. If quoting, use the exact words from the context:`;

  const resp = await axios.post(`${OLLAMA_URL}/api/generate`, {
    model: model,
    prompt: prompt,
    stream: false,
    options: {
      temperature: 0.1,  // Low temperature for factual accuracy
      top_p: 0.9,
      repeat_penalty: 1.1  // Reduce repetition
    }
  });
  
  return resp.data.response;
}

// ============================================================================
// API ROUTES
// ============================================================================

/**
 * GET / - API Information
 */
app.get('/', (req, res) => {
  res.json({ 
    name: 'RAG Q&A API',
    version: '1.0.0',
    description: 'Retrieval-Augmented Generation Question Answering System',
    endpoints: {
      'GET /': 'API information',
      'GET /health': 'Health check',
      'POST /api/ask': 'Ask a question',
      'GET /api/stats': 'Get system statistics'
    },
    documentation: 'See README.md for detailed usage'
  });
});

/**
 * GET /health - Health Check
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    embeddings: {
      loaded: embeddingsData !== null,
      count: embeddingsData?.length || 0,
      dimensions: embeddingsData?.[0]?.vector?.length || 0
    },
    ollama: {
      url: OLLAMA_URL,
      embeddingModel: EMBEDDING_MODEL,
      llmModel: LLM_MODEL
    }
  });
});

/**
 * GET /api/stats - System Statistics
 */
app.get('/api/stats', (req, res) => {
  if (!embeddingsData) {
    return res.status(503).json({ 
      error: 'Embeddings not loaded',
      message: 'Run "npm run generate:embeddings" first'
    });
  }

  const totalChars = embeddingsData.reduce((sum, item) => sum + item.chunk.length, 0);
  const avgChunkSize = Math.round(totalChars / embeddingsData.length);

  res.json({
    embeddings: {
      totalChunks: embeddingsData.length,
      dimensions: embeddingsData[0]?.vector?.length || 0,
      totalCharacters: totalChars,
      averageChunkSize: avgChunkSize
    },
    models: {
      embedding: EMBEDDING_MODEL,
      llm: LLM_MODEL
    }
  });
});

/**
 * POST /api/ask - Ask a Question
 * 
 * Request body:
 * {
 *   "question": "Your question here",
 *   "topK": 3,           // Optional: number of chunks to retrieve (default: 3)
 *   "model": "qwen2.5:0.5b"  // Optional: LLM model to use
 * }
 * 
 * Response:
 * {
 *   "question": "Your question",
 *   "answer": "The answer based on context",
 *   "sources": [...],    // Relevant chunks with similarity scores
 *   "metadata": {...}    // Request metadata
 * }
 */
/**
 * Calculate confidence score based on similarity scores
 */
function calculateConfidence(topChunks) {
  if (topChunks.length === 0) return 0;
  
  const avgSimilarity = topChunks.reduce((sum, chunk) => sum + chunk.score, 0) / topChunks.length;
  const maxSimilarity = topChunks[0].score;
  
  // Confidence based on:
  // - Average similarity (60% weight)
  // - Max similarity (40% weight)
  const confidence = (avgSimilarity * 0.6) + (maxSimilarity * 0.4);
  
  return parseFloat(confidence.toFixed(4));
}

/**
 * Determine optimal topK based on question complexity
 */
function determineOptimalTopK(question, requestedTopK) {
  if (requestedTopK) return requestedTopK; // User specified
  
  const questionLength = question.length;
  const questionWords = question.split(/\s+/).length;
  
  // Simple question (< 10 words)
  if (questionWords < 10) return 3;
  
  // Medium question (10-20 words)
  if (questionWords < 20) return 4;
  
  // Complex question (20+ words)
  return 5;
}

app.post('/api/ask', async (req, res) => {
  try {
    const { question, topK: requestedTopK, model = LLM_MODEL } = req.body;
    
    // Determine optimal topK
    const topK = determineOptimalTopK(question, requestedTopK);

    // Validation
    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return res.status(400).json({ 
        error: 'Invalid request',
        message: 'Question is required and must be a non-empty string'
      });
    }

    if (!embeddingsData || embeddingsData.length === 0) {
      return res.status(503).json({ 
        error: 'Service unavailable',
        message: 'Embeddings not loaded. Run "npm run generate:embeddings" first.'
      });
    }

    const startTime = Date.now();

    // Step 1: Generate embedding for the question
    const questionEmbedding = await generateEmbedding(question);

    // Step 2: Validate dimensions
    const storedDimensions = embeddingsData[0]?.vector?.length || 0;
    if (questionEmbedding.length !== storedDimensions) {
      return res.status(500).json({
        error: 'Embedding dimension mismatch',
        message: `Question embedding has ${questionEmbedding.length} dimensions, but stored embeddings have ${storedDimensions} dimensions. Please regenerate embeddings.json using the same model.`
      });
    }

    // Step 3: Find top K most similar chunks
    const topChunks = getTopKChunks(embeddingsData, questionEmbedding, topK);

    // Step 4: Build context from top chunks
    const context = topChunks.map(c => c.chunk).join('\n\n');

    // Step 5: Generate answer using LLM
    const answer = await askWithContext(question, context, model);

    const duration = Date.now() - startTime;
    
    // Calculate confidence score
    const confidence = calculateConfidence(topChunks);
    
    // Determine answer quality
    let qualityAssessment = 'high';
    if (confidence < 0.4) qualityAssessment = 'low';
    else if (confidence < 0.6) qualityAssessment = 'medium';

    // Return enhanced response
    res.json({
      question,
      answer,
      confidence: confidence,
      quality: qualityAssessment,
      sources: topChunks.map((chunk, idx) => ({
        id: idx + 1,
        text: chunk.chunk,
        similarity: parseFloat(chunk.score.toFixed(4)),
        document: chunk.source || 'Unknown',
        documentType: chunk.sourceType || 'Unknown'
      })),
      metadata: {
        model,
        chunksSearched: embeddingsData.length,
        chunksUsed: topK,
        autoSelectedTopK: !requestedTopK, // Was topK auto-selected?
        avgSimilarity: parseFloat((topChunks.reduce((sum, c) => sum + c.score, 0) / topChunks.length).toFixed(4)),
        responseTime: `${duration}ms`,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Error in /api/ask:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: error.message,
      details: error.response?.data || null
    });
  }
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: `Route ${req.method} ${req.path} not found`,
    availableRoutes: ['GET /', 'GET /health', 'POST /api/ask', 'GET /api/stats']
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(PORT, () => {
  console.log('='.repeat(60));
  console.log('🚀 RAG Q&A API Server');
  console.log('='.repeat(60));
  console.log(`📡 Server running on: http://localhost:${PORT}`);
  console.log(`🤖 Ollama URL: ${OLLAMA_URL}`);
  console.log(`📊 Embedding Model: ${EMBEDDING_MODEL}`);
  console.log(`🧠 LLM Model: ${LLM_MODEL}`);
  
  if (embeddingsData) {
    console.log(`✓ Embeddings loaded: ${embeddingsData.length} chunks`);
  } else {
    console.log('⚠ No embeddings loaded');
    console.log('  Run: npm run generate:embeddings');
  }
  
  console.log('='.repeat(60));
  console.log('Ready to accept requests! 🎉');
  console.log('='.repeat(60));
});

export default app;

