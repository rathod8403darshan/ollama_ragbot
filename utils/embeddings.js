import fs from 'fs';

let embeddingsData = null;

/**
 * Load embeddings from JSON file
 * @param {string} filePath - Path to embeddings.json file
 * @returns {Array} Array of {chunk, vector} objects
 */
export function loadEmbeddings(filePath = './embeddings.json') {
  if (embeddingsData) {
    return embeddingsData; // Cache embeddings in memory
  }

  try {
    const rawData = fs.readFileSync(filePath, 'utf8');
    embeddingsData = JSON.parse(rawData);
    return embeddingsData;
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Embeddings file not found: ${filePath}. Run "npm run generate:embeddings" first.`);
    }
    throw error;
  }
}
