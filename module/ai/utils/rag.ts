import { pineconeIndex } from "@/lib/pinecone";
import { embed, embedMany } from "ai";
import { openai } from "@ai-sdk/openai";

const embeddingModel = openai.embedding('text-embedding-3-small');

// One vector per file; re-upserting the same id overwrites the old version.
export const vectorId = (repoId: string, path: string) =>
    `${repoId}-${path.replace(/\//g, "_")}`;

export const generateEmbedding = async (texts: string) => {
    const { embedding } = await embed({
        model: embeddingModel,
        value: texts
    })
    return embedding;
}

export const indexCodebase = async (repoId: string, files: {path: string; content: string}[]) => {
    const vectors: any[] = [];
    for (const file of files) {
        const content = `File Path: ${file.path}\n\n${file.content}`;
        const truncatedContent = content.slice(0, 8000); // Truncate to first 8000 characters

        try {
            const embedding = await generateEmbedding(truncatedContent);
            vectors.push({
                id: vectorId(repoId, file.path),
                values: embedding,
                metadata: {
                    repoId,
                    path: file.path,
                    content: truncatedContent
                }
            })
        } catch (error) {
            console.error(`Failed to embed ${file.path}:`, error);
        }
    }
    if (vectors.length > 0) {
        // console.warn("No vectors to upsert");
        // return;
        const batchSize = 100;
        for (let i = 0; i < vectors.length; i+=batchSize) {
            const batch = vectors.slice(i, i + batchSize);
            await pineconeIndex.upsert(batch);
        }
    }
    console.log('Indexing complete');
    
    
        // const batchSize = 100;
        // for (let i = 0; i < vectors.length; i += batchSize) {
        //     // const batch = vectors.slice(i, i + batchSize);
        //     // await pineconeIndex.upsert(batch)
        //      const batch = vectors.slice(i, i + batchSize);
        //     try {
        //         await pineconeIndex.namespace("").upsert(batch); // or namespace(repoId) if you use one
        //         console.log(`Upserted batch ${Math.floor(i / batchSize) + 1}`);
        //     } catch (error) {
        //         console.error(`Upsert failed for batch at ${i}:`, error);
        //     }
        // }
    
    //console.log("Indexing complete.") 
    
}

export interface ContextFile {
    path: string;
    content: string;
    score: number;
}

// Finds code related to the PR by searching with each changed file's path +
// added code (not just the PR title), so even "fix: stuff" PRs get useful context.
export const retrieveContextForPR = async (
    repoId: string,
    changedFiles: { path: string; addedCode: string }[],
    prText: string,
    { maxQueries = 8, perQueryTopK = 4, maxFiles = 6, maxChars = 24_000, minScore = 0.4 } = {}
): Promise<ContextFile[]> => {
    // Biggest changes first - they say the most about what the PR touches.
    const queries = [...changedFiles]
        .filter(f => f.addedCode.trim())
        .sort((a, b) => b.addedCode.length - a.addedCode.length)
        .slice(0, maxQueries)
        // Same "File Path: ...\n\n<code>" shape as the indexed documents.
        .map(f => `File Path: ${f.path}\n\n${f.addedCode.slice(0, 2000)}`);

    if (prText.trim()) queries.push(prText.slice(0, 2000));
    if (queries.length === 0) return [];

    const { embeddings } = await embedMany({ model: embeddingModel, values: queries });

    const results = await Promise.all(embeddings.map(vector =>
        pineconeIndex.query({
            vector,
            filter: { repoId },
            topK: perQueryTopK,
            includeMetadata: true,
        })
    ));

    // The changed files are already in the diff; don't repeat them as context.
    const changedPaths = new Set(changedFiles.map(f => f.path));
    const best = new Map<string, ContextFile>();

    for (const match of results.flatMap(r => r.matches)) {
        const path = match.metadata?.path as string | undefined;
        const content = match.metadata?.content as string | undefined;
        if (!path || !content || changedPaths.has(path)) continue;

        const score = match.score ?? 0;
        if (score < minScore) continue; // weak matches are noise, not context
        if ((best.get(path)?.score ?? -Infinity) < score) {
            best.set(path, { path, content, score });
        }
    }

    const picked: ContextFile[] = [];
    let total = 0;
    for (const file of [...best.values()].sort((a, b) => b.score - a.score)) {
        if (picked.length >= maxFiles || total + file.content.length > maxChars) break;
        picked.push(file);
        total += file.content.length;
    }
    return picked;
}

export const deleteFileVectors = async (repoId: string, paths: string[]) => {
    if (paths.length === 0) return;
    await pineconeIndex.deleteMany(paths.map(p => vectorId(repoId, p)));
}

export const deleteRepositoryFromPinecone =async (repoId: string) => {
    try {
        await pineconeIndex.deleteMany({
            repoId
        });

        console.log(`Deleted vectors for repo ${repoId}`);
    } catch (error) {
        console.error(`Failed to delete repository from Pinecone:`, error);
    }
};