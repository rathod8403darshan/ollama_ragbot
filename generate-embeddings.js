/**
 * Multi-Document Embedding Generator (PDF + DOCX)
 * 
 * This script:
 * 1. Automatically finds all PDF and DOCX files in the project folder
 * 2. Extracts text from each document
 * 3. Splits text into manageable chunks
 * 4. Generates embeddings for each chunk using Ollama
 * 5. Saves all embeddings to embeddings.json
 * 
 * Usage:
 *   1. Place your PDF and DOCX files in the project root
 *   2. Run: npm run generate:embeddings
 *   3. Start the server: npm start
 */

import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import mammoth from 'mammoth';

// ============================================================================
// CONFIGURATION
// ============================================================================

const OLLAMA_URL = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const MODEL = 'embeddinggemma';
const CHUNK_SIZE = 500;      // Characters per chunk
const CHUNK_OVERLAP = 50;    // Overlap between chunks for context continuity
const OUTPUT_FILE = './embeddings.json';

// Automatically find all PDF and DOCX files in current directory
const PROJECT_DIR = './';

// ============================================================================
// FILE DISCOVERY
// ============================================================================

/**
 * Find all PDF and DOCX files in the project directory
 */
function findDocuments(directory) {
  const files = fs.readdirSync(directory);
  const documents = [];
  
  for (const file of files) {
    const filePath = path.join(directory, file);
    const stat = fs.statSync(filePath);
    
    if (stat.isFile()) {
      const ext = path.extname(file).toLowerCase();
      if (ext === '.pdf' || ext === '.docx') {
        documents.push({
          path: filePath,
          name: file,
          type: ext.substring(1) // Remove the dot
        });
      }
    }
  }
  
  return documents;
}

// ============================================================================
// PDF EXTRACTION
// ============================================================================

/**
 * Extract text from PDF file
 */
async function extractPDFText(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));

  const pdf = await getDocument({ 
    data,
    disableFontFace: true,
    verbosity: 0
  }).promise;

  let text = "";

  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    const pageText = content.items.map(item => item.str).join(" ");
    text += pageText + "\n";
  }

  return text;
}

// ============================================================================
// DOCX EXTRACTION
// ============================================================================

/**
 * Extract text from DOCX file
 */
async function extractDOCXText(filePath) {
  const buffer = fs.readFileSync(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

// ============================================================================
// DOCUMENT EXTRACTION (UNIFIED)
// ============================================================================

/**
 * Extract text from any supported document type
 */
async function extractDocumentText(document) {
  console.log(`\n📄 Processing: ${document.name}`);
  
  try {
    let text = '';
    
    if (document.type === 'pdf') {
      text = await extractPDFText(document.path);
    } else if (document.type === 'docx') {
      text = await extractDOCXText(document.path);
    }
    
    console.log(`   ✓ Extracted ${text.length} characters`);
    return text;
    
  } catch (error) {
    console.error(`   ✗ Error extracting ${document.name}:`, error.message);
    return '';
  }
}

// ============================================================================
// CHUNKING LOGIC
// ============================================================================

/**
 * Split text into chunks with overlap for context continuity
 */
function chunkText(text, chunkSize = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const chunks = [];
  let startIndex = 0;
  
  const cleanText = text.trim().replace(/\n\s*\n/g, '\n\n');
  
  while (startIndex < cleanText.length) {
    let endIndex = startIndex + chunkSize;
    
    if (endIndex < cleanText.length) {
      const sentenceEnd = cleanText.substring(startIndex, endIndex).lastIndexOf('. ');
      if (sentenceEnd > chunkSize * 0.5) {
        endIndex = startIndex + sentenceEnd + 1;
      } else {
        const lastSpace = cleanText.substring(startIndex, endIndex).lastIndexOf(' ');
        if (lastSpace > chunkSize * 0.5) {
          endIndex = startIndex + lastSpace;
        }
      }
    }
    
    const chunk = cleanText.substring(startIndex, endIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }
    
    startIndex = endIndex - overlap;
    
    if (startIndex <= endIndex - chunkSize + overlap) {
      startIndex = endIndex;
    }
  }
  
  return chunks;
}

// ============================================================================
// EMBEDDING GENERATION
// ============================================================================

/**
 * Generate embedding for a single chunk
 */
async function generateEmbedding(text) {
  try {
    const resp = await axios.post(`${OLLAMA_URL}/api/embed`, {
      model: MODEL,
      input: text
    }, { timeout: 120_000 });
    
    return resp.data.embeddings?.[0] || [];
  } catch (error) {
    console.error('Error generating embedding:', error.message);
    throw error;
  }
}

// ============================================================================
// MAIN PROCESS
// ============================================================================

/**
 * Main function to generate embeddings from all documents
 */
async function generateAllEmbeddings() {
  console.log('\n' + '='.repeat(70));
  console.log('🚀 Multi-Document Embedding Generator (PDF + DOCX)');
  console.log('='.repeat(70));

  // Step 1: Find all documents
  console.log('\nStep 1: Finding documents...');
  const documents = findDocuments(PROJECT_DIR);
  
  if (documents.length === 0) {
    console.error('❌ No PDF or DOCX files found in the project directory!');
    console.log('Please add some PDF or DOCX files and try again.');
    process.exit(1);
  }
  
  console.log(`✓ Found ${documents.length} document(s):`);
  documents.forEach((doc, idx) => {
    console.log(`   ${idx + 1}. ${doc.name} (${doc.type.toUpperCase()})`);
  });

  // Step 2: Extract text from all documents
  console.log('\nStep 2: Extracting text from documents...');
  const allTexts = [];
  
  for (const document of documents) {
    const text = await extractDocumentText(document);
    if (text && text.trim().length > 0) {
      allTexts.push({
        text: text,
        source: document.name,
        type: document.type
      });
    }
  }
  
  if (allTexts.length === 0) {
    console.error('\n❌ No text could be extracted from any documents!');
    process.exit(1);
  }
  
  const totalChars = allTexts.reduce((sum, item) => sum + item.text.length, 0);
  console.log(`\n✓ Extracted ${totalChars} total characters from ${allTexts.length} document(s)`);

  // Step 3: Chunk all texts
  console.log('\nStep 3: Splitting text into chunks...');
  console.log(`   Chunk size: ${CHUNK_SIZE} characters`);
  console.log(`   Chunk overlap: ${CHUNK_OVERLAP} characters`);
  
  const allChunks = [];
  
  for (const item of allTexts) {
    const chunks = chunkText(item.text, CHUNK_SIZE, CHUNK_OVERLAP);
    chunks.forEach(chunk => {
      allChunks.push({
        text: chunk,
        source: item.source,
        type: item.type
      });
    });
    console.log(`   ✓ ${item.source}: ${chunks.length} chunks`);
  }
  
  console.log(`\n✓ Total chunks created: ${allChunks.length}`);

  // Step 4: Generate embeddings for all chunks
  console.log('\nStep 4: Generating embeddings...');
  console.log(`   Model: ${MODEL}`);
  console.log(`   This may take a few minutes...\n`);
  
  const embeddings = [];
  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < allChunks.length; i++) {
    const item = allChunks[i];
    const progress = ((i + 1) / allChunks.length * 100).toFixed(1);
    
    process.stdout.write(`\r   Processing: ${i + 1}/${allChunks.length} (${progress}%) - ${item.source}...`);

    try {
      const vector = await generateEmbedding(item.text);
      
      embeddings.push({
        chunk: item.text,
        vector: vector,
        source: item.source,
        sourceType: item.type,
        chunkIndex: i,
        chunkLength: item.text.length
      });

      successCount++;
      
      // Small delay to avoid overwhelming the API
      await new Promise(resolve => setTimeout(resolve, 100));
      
    } catch (error) {
      console.error(`\n   ✗ Failed chunk ${i + 1} from ${item.source}:`, error.message);
      failCount++;
    }
  }

  console.log('\n');

  // Step 5: Save to file
  console.log('Step 5: Saving embeddings...');
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(embeddings, null, 2));
  const fileSize = (fs.statSync(OUTPUT_FILE).size / 1024 / 1024).toFixed(2);
  
  console.log('='.repeat(70));
  console.log('✅ Generation Complete!');
  console.log('='.repeat(70));
  console.log(`📊 Summary:`);
  console.log(`   - Documents processed: ${documents.length}`);
  documents.forEach((doc, idx) => {
    const docChunks = embeddings.filter(e => e.source === doc.name).length;
    console.log(`     ${idx + 1}. ${doc.name}: ${docChunks} chunks`);
  });
  console.log(`   - Total chunks: ${allChunks.length}`);
  console.log(`   - Successful: ${successCount}`);
  console.log(`   - Failed: ${failCount}`);
  console.log(`   - Embedding dimensions: ${embeddings[0]?.vector.length || 0}`);
  console.log(`   - Output file: ${OUTPUT_FILE}`);
  console.log(`   - File size: ${fileSize} MB`);
  console.log('='.repeat(70));
  console.log('\n✅ Ready! Start the server with: npm start\n');
  
  // Show sample chunks from each document
  console.log('📝 Sample chunks:');
  const samplesBySource = {};
  embeddings.forEach(emb => {
    if (!samplesBySource[emb.source]) {
      samplesBySource[emb.source] = [];
    }
    if (samplesBySource[emb.source].length < 2) {
      samplesBySource[emb.source].push(emb);
    }
  });
  
  Object.keys(samplesBySource).forEach(source => {
    console.log(`\n   From: ${source}`);
    samplesBySource[source].forEach((emb, idx) => {
      console.log(`   ${idx + 1}. "${emb.chunk.substring(0, 80)}..."`);
    });
  });
  
  console.log('\n');
}

// ============================================================================
// RUN
// ============================================================================

generateAllEmbeddings().catch(error => {
  console.error('\n❌ Fatal error:', error);
  process.exit(1);
});
