/**
 * Cosine similarity calculation
 * @param {number[]} a - First vector
 * @param {number[]} b - Second vector
 * @returns {number} Cosine similarity score (0-1)
 */
export function cosineSimilarity(a, b) {
  if (a.length !== b.length) {
    throw new Error('Vectors must have the same length');
  }

  const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
  const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0));
  const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0));

  if (magA === 0 || magB === 0) {
    return 0;
  }

  return dot / (magA * magB);
}

/**
 * Find top K chunks based on cosine similarity
 * @param {Array} data - Array of {chunk, vector} objects
 * @param {number[]} queryVector - Query embedding vector
 * @param {number} k - Number of top chunks to return
 * @returns {Array} Array of {chunk, score} objects sorted by score
 */
export function getTopKChunks(data, queryVector, k = 3) {
  const scores = data.map(d => ({
    chunk: d.chunk,
    score: cosineSimilarity(d.vector, queryVector)
  }));

  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, k);
}

