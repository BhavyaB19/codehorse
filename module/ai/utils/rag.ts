import { pineconeIndex } from "@/lib/pinecone";
import { embed } from "ai";
import { openai } from "@ai-sdk/openai";

export const generateEmbedding = async (texts: string) => {
    const { embedding } = await embed({
        model: openai.embedding('text-embedding-3-small'),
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
                id: `${repoId}-${file.path.replace(/\//g, "_")}`,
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

export const retrieveContext = async (query: string, repoId: string, topK: number = 5) => {
    const embedding = await generateEmbedding(query);

    const results = await pineconeIndex.query({
        vector: embedding,
        filter: {repoId},
        topK,
        includeMetadata: true
    })
    return results.matches.map(match => match.metadata?.content as string).filter(Boolean);
}

export const deleteRepositoryFromPinecone = async (repoId: string) => {
    try {
        await pineconeIndex.deleteMany({
            repoId
        });

        console.log(`Deleted vectors for repo ${repoId}`);
    } catch (error) {
        console.error(`Failed to delete repository from Pinecone:`, error);
    }
};