# RAG Q&A API

A production-ready **Retrieval-Augmented Generation (RAG)** Question-Answering API powered by Ollama. This system answers questions based strictly on your provided text data using semantic search and local LLMs.

## 🌟 Features

- ✅ **Context-Only Answers** - Responds only from your provided data
- ✅ **Large Text Support** - Intelligent chunking for any text size
- ✅ **Semantic Search** - Vector similarity for accurate retrieval
- ✅ **CORS Enabled** - Ready for frontend integration
- ✅ **RESTful API** - Clean, documented endpoints
- ✅ **Production Ready** - Error handling, validation, logging

---

## 🚀 Quick Start

### 1. Prerequisites

```bash
# Install Ollama
# Visit: https://ollama.ai

# Pull required models
ollama pull embeddinggemma
ollama pull qwen2.5:0.5b
```

### 2. Installation

```bash
# Install dependencies
npm install

# Generate embeddings from your text data
npm run generate:embeddings

# Start the server
npm start
```

### 3. Test the API

```bash
curl -X POST http://localhost:3005/api/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "What is artificial intelligence?"}'
```

---

## 📚 API Documentation

### Base URL
```
http://localhost:3005
```

### Endpoints

#### 1. **GET /** - API Information
Get basic API information and available endpoints.

**Response:**
```json
{
  "name": "RAG Q&A API",
  "version": "1.0.0",
  "endpoints": {
    "GET /": "API information",
    "GET /health": "Health check",
    "POST /api/ask": "Ask a question",
    "GET /api/stats": "Get system statistics"
  }
}
```

---

#### 2. **GET /health** - Health Check
Check if the server and embeddings are loaded.

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2025-11-28T12:00:00.000Z",
  "embeddings": {
    "loaded": true,
    "count": 25,
    "dimensions": 768
  },
  "ollama": {
    "url": "http://localhost:11434",
    "embeddingModel": "embeddinggemma",
    "llmModel": "qwen2.5:0.5b"
  }
}
```

---

#### 3. **POST /api/ask** - Ask a Question ⭐
Main endpoint to ask questions based on your data.

**Request:**
```json
{
  "question": "What is artificial intelligence?",
  "topK": 3,
  "model": "qwen2.5:0.5b"
}
```

**Parameters:**
- `question` (required, string) - Your question
- `topK` (optional, number, default: 3) - Number of relevant chunks to retrieve
- `model` (optional, string, default: "qwen2.5:0.5b") - LLM model to use

**Response:**
```json
{
  "question": "What is artificial intelligence?",
  "answer": "Artificial Intelligence (AI) is the simulation of human intelligence processes by machines...",
  "sources": [
    {
      "id": 1,
      "text": "Artificial Intelligence (AI) is the simulation...",
      "similarity": 0.5680
    }
  ],
  "metadata": {
    "model": "qwen2.5:0.5b",
    "chunksSearched": 25,
    "chunksUsed": 3,
    "responseTime": "10234ms",
    "timestamp": "2025-11-28T12:00:00.000Z"
  }
}
```

---

#### 4. **GET /api/stats** - System Statistics
Get statistics about your embeddings database.

**Response:**
```json
{
  "embeddings": {
    "totalChunks": 25,
    "dimensions": 768,
    "totalCharacters": 8321,
    "averageChunkSize": 333
  },
  "models": {
    "embedding": "embeddinggemma",
    "llm": "qwen2.5:0.5b"
  }
}
```

---

## 🔧 Configuration

### Environment Variables

Create a `.env` file (optional):

```bash
PORT=3005
OLLAMA_BASE_URL=http://localhost:11434
LLM_MODEL=qwen2.5:0.5b
```

### Customize Your Data

Edit `generate-embeddings.js` and replace the `YOUR_TEXT_DATA` constant with your content:

```javascript
const YOUR_TEXT_DATA = `
Your text content here...
Can be thousands of lines...
Will be automatically chunked and embedded...
`;
```

Then regenerate embeddings:

```bash
npm run generate:embeddings
```

### Adjust Chunk Size

In `generate-embeddings.js`:

```javascript
const CHUNK_SIZE = 500;      // Characters per chunk
const CHUNK_OVERLAP = 50;    // Overlap between chunks
```

**Recommendations:**
- Small chunks (200-400): Better precision, less context
- Large chunks (600-1000): More context, less precision
- **Optimal: 400-600 characters**

---

## 💻 Frontend Integration

### JavaScript/Fetch

```javascript
async function askQuestion(question) {
  const response = await fetch('http://localhost:3005/api/ask', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question: question,
      topK: 3
    })
  });
  
  const data = await response.json();
  console.log('Answer:', data.answer);
  console.log('Sources:', data.sources);
  return data;
}

// Usage
askQuestion('What is blockchain?');
```

### React Example

```jsx
import { useState } from 'react';

function QAComponent() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleAsk = async () => {
    setLoading(true);
    try {
      const response = await fetch('http://localhost:3005/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question })
      });
      const data = await response.json();
      setAnswer(data);
    } catch (error) {
      console.error('Error:', error);
    }
    setLoading(false);
  };

  return (
    <div>
      <input 
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder="Ask a question..."
      />
      <button onClick={handleAsk} disabled={loading}>
        {loading ? 'Loading...' : 'Ask'}
      </button>
      
      {answer && (
        <div>
          <h3>Answer:</h3>
          <p>{answer.answer}</p>
          
          <h4>Sources:</h4>
          {answer.sources.map(source => (
            <div key={source.id}>
              <small>Similarity: {source.similarity}</small>
              <p>{source.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

### Axios Example

```javascript
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3005',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Ask a question
async function ask(question, topK = 3) {
  try {
    const { data } = await api.post('/api/ask', {
      question,
      topK
    });
    return data;
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    throw error;
  }
}

// Check health
async function checkHealth() {
  const { data } = await api.get('/health');
  return data;
}

// Get stats
async function getStats() {
  const { data } = await api.get('/api/stats');
  return data;
}
```

---

## 📂 Project Structure

```
rag-qa-api/
├── server.js                 # Main API server
├── generate-embeddings.js    # Embedding generator
├── embeddings.json           # Generated embeddings (auto-created)
├── package.json              # Dependencies & scripts
├── README.md                 # This file
└── utils/
    ├── embeddings.js         # Load embeddings
    └── similarity.js         # Cosine similarity calculations
```

---

## 🔍 How It Works

### The RAG Pipeline

1. **Text Preprocessing**
   - Your text → Split into chunks (500 chars with 50 overlap)
   - Maintains context across chunk boundaries

2. **Embedding Generation**
   - Each chunk → 768-dimensional vector
   - Uses `embeddinggemma` model from Ollama
   - Stored in `embeddings.json`

3. **Question Processing**
   - User question → 768-dimensional vector
   - Same model ensures compatibility

4. **Similarity Search**
   - Calculate cosine similarity with all chunks
   - Retrieve top K most similar chunks
   - Typical scores: 0.3-0.8

5. **Context Building**
   - Combine top chunks into context
   - Pass to LLM with strict instructions

6. **Answer Generation**
   - LLM generates answer from context only
   - Temperature 0.1 for focused responses
   - Declines if answer not in context

---

## 🎯 Best Practices

### 1. Data Preparation
- ✅ Clean your text data (remove noise)
- ✅ Use well-structured content
- ✅ Include diverse topics for better coverage

### 2. Chunk Size
- **Too small (< 200):** Loss of context
- **Too large (> 1000):** Less precise retrieval
- **Recommended:** 400-600 characters

### 3. TopK Selection
- **Too small (< 2):** May miss relevant info
- **Too large (> 5):** Noise in context
- **Recommended:** 3 for most cases

### 4. Model Selection
- **Embedding:** `embeddinggemma` (768-dim, fast)
- **LLM:** `qwen2.5:0.5b` (fast) or larger models for better quality

---

## 🚨 Troubleshooting

### Error: "Embeddings not loaded"

```bash
# Generate embeddings first
npm run generate:embeddings
```

### Error: "Cannot connect to Ollama"

```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# Start Ollama if needed
ollama serve
```

### Error: "Model not found"

```bash
# Pull required models
ollama pull embeddinggemma
ollama pull qwen2.5:0.5b
```

### Error: "Dimension mismatch"

```bash
# Regenerate embeddings with correct model
npm run generate:embeddings
```

### Slow Response Times

- Use smaller LLM models (qwen2.5:0.5b)
- Reduce topK value
- Use GPU acceleration with Ollama

---

## 📊 Performance

### Typical Response Times
- Embedding generation: ~100-200ms
- Similarity search: ~10-50ms
- LLM generation: ~8-12 seconds
- **Total: ~10 seconds**

### Scalability
- ✅ Handles 100+ chunks efficiently
- ✅ Linear scaling with chunk count
- ✅ Memory-efficient caching
- ✅ Suitable for production use

---

## 🛠️ Development

### Available Scripts

```bash
npm start                    # Start production server
npm run dev                  # Start with auto-reload
npm run generate:embeddings  # Generate embeddings
```

### Adding New Features

The codebase is modular and easy to extend:

- **Add new endpoints:** Edit `server.js`
- **Change embedding logic:** Edit `generate-embeddings.js`
- **Add utilities:** Create files in `utils/`

---

## 📝 License

MIT

---

## 🤝 Contributing

Contributions welcome! Feel free to:
- Report bugs
- Suggest features
- Submit pull requests

---

## 📞 Support

For issues and questions:
1. Check the troubleshooting section
2. Review the API documentation
3. Check Ollama documentation

---

## ✅ Success Checklist

- [ ] Ollama is installed and running
- [ ] Models are pulled (`ollama list`)
- [ ] Dependencies installed (`npm install`)
- [ ] Embeddings generated (`npm run generate:embeddings`)
- [ ] Server is running (`npm start`)
- [ ] API responds (`curl http://localhost:3005/health`)
- [ ] Test question works

---

**Built with ❤️ using Ollama and Node.js**

🚀 **Ready to answer questions from your data!**
