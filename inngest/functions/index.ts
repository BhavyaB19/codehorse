import prisma from "@/lib/db";
import { inngest } from "../client";
import { getFileContentAtRef, getPullRequestChangedFiles, getRepoFileContents } from "@/module/github/lib/github";
import { deleteFileVectors, indexCodebase } from "@/module/ai/utils/rag";
import { isIgnoredPath } from "@/module/ai/utils/diff";

// Keeps the Pinecone index in sync with the default branch: when a PR merges,
// re-embed the files it added/modified and drop the ones it removed/renamed.
export const reindexMergedPR = inngest.createFunction(
    // One re-index at a time per repo, so two quick merges can't race.
    { id: "reindex-merged-pr", concurrency: { limit: 1, key: "event.data.owner + '/' + event.data.repo" } },
    { event: "pr.merged" },
    async ({ event, step }) => {
        const { owner, repo, prNumber, userId } = event.data;
        const repoId = `${owner}/${repo}`;

        const token = await step.run("get-token", async () => {
            const account = await prisma.account.findFirst({
                where: { userId, providerId: "github" }
            })
            if (!account?.accessToken) {
                throw new Error(`GitHub account not found for user ${userId}`);
            }
            return account.accessToken;
        })

        const { mergeCommitSha, files } = await step.run("list-changed-files", async () => {
            return await getPullRequestChangedFiles(token, owner, repo, prNumber);
        })

        const toDelete = files.flatMap(f => {
            if (f.status === "removed") return [f.path];
            if (f.status === "renamed" && f.previousPath) return [f.previousPath];
            return [];
        });
        const toIndex = files
            .filter(f => f.status !== "removed" && f.status !== "unchanged")
            .map(f => f.path)
            .filter(p => !isIgnoredPath(p) && !/\.(png|jpe?g|gif|svg|ico|pdf|zip|tar|gz)$/i.test(p));

        await step.run("delete-stale-vectors", async () => {
            await deleteFileVectors(repoId, toDelete);
        })

        // Fetch + embed in one step so file contents don't go through Inngest's step-output storage.
        const indexed = await step.run("reindex-files", async () => {
            const contents: { path: string; content: string }[] = [];
            for (const path of toIndex) {
                const content = await getFileContentAtRef(token, owner, repo, path, mergeCommitSha ?? undefined);
                if (content !== null) contents.push({ path, content });
            }
            await indexCodebase(repoId, contents);
            return contents.length;
        })

        return { success: true, deleted: toDelete.length, reindexed: indexed };
    }
)

export const indexRepo = inngest.createFunction(
    {id: "index-repo"},
    {event: "repository.connected"},

    async ({event, step}) => {
        const { owner, repo, userId } = event.data;

        //Files
        const files = await step.run("fetch-files", async () => {
            const account = await prisma.account.findFirst({
                where: {
                    userId: userId,
                    providerId: "github"
                }
            })
            if (!account?.accessToken) {
                throw new Error("No GitHub access token found");
            }

            return await getRepoFileContents(account.accessToken, owner, repo);
        })

        await step.run("index-codebase", async () => {
            await indexCodebase(`${owner}/${repo}`, files);
        })
        return {success: true, indexedFiles: files.length};
    }
)