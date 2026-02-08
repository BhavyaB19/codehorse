import { inngest } from "../client";
import { getPullRequestDiff, postReviewComment } from "@/module/github/lib/github";
import { retrieveContext } from "@/module/ai/utils/rag";
import { generateText } from "ai";
import { openai } from "@ai-sdk/openai";
import { google } from "@ai-sdk/google";
import prisma from "@/lib/db";
import { success } from "zod";

export const generateReview = inngest.createFunction(
    {id: "generate-review", concurrency: 5},
    {event: "pr.review.requested"},
    async ({event, step}) => {
        const {owner, repo, prNumber, userId} = event.data;
        const {diff, title, description, token} = await step.run("fetch-pr-data", async () => {
            const account = await prisma.account.findFirst({
                where: {
                    userId: userId,
                    providerId: "github"
                }
            })
            if (!account?.accessToken) {
                throw new Error(`GitHub account not found for user ${userId}`);
            }

            const data = await getPullRequestDiff(account.accessToken, owner, repo, prNumber);
            return {...data, token: account.accessToken}; 
        })

        const context = await step.run("retrieve-context", async () => {
            const query = `${title}\n${description}`;
            return await retrieveContext(query, `${owner}/${repo}`);
        })

        const review = await step.run("generate-ai-review", async () => {
            const prompt = `You are an expert code reviewer. Analyse the following pull request and provide a detailed, constructive code review.
            PR Title: ${title}
            PR Description: ${description || "No description provided"}
            
            Context from codebase: 
            ${context.join("\n\n")}
            
            Code Changes: 
            \`\`\`
            ${diff}
            \`\`\` 

            Please provide: 
            1. **Walkthrough**: A file-by-file explanation of the changes.
            2. **Sequence Diagram**: A Mermaid JS sequence diagram visualizing the flow of changes(if applicable). Use \`\`\`mermaid...\`\`\` block. **IMPORTANT**: Ensure the mermaid syntax is valid. Do not use special characters(like quotes, brances, parantheses) inside Note text or labels as it breaks rendering. Keep the diagram simple.
            3. **Summary**: Brief overview.
            4. **Strengths**: What was done well in the code?
            5. **Issues**: Any potential bugs, security issues, or code smells?
            6. **Suggestions**: Recommendations for improvement, if any.
            7. **Poem**: A short, creative poem summarizing the code changes.
            
            Format your response in markdown.`;

            const {text} = await generateText({
                model: google("gemini-2.5-flash"),
                prompt
            })
            return text;
        })
        await step.run("post-comment", async () => {
            await postReviewComment(token, owner, repo, prNumber, review);
        })

        await step.run("save-review", async () => {
            const repository = await prisma.repository.findFirst({
                where: {
                    owner,
                    name: repo
                }
            })
            if (repository) {
                await prisma.review.create({
                    data: {
                        repositoryId: repository.id,
                        prNumber,
                        prTitle: title,
                        prUrl: `https://github.com/${owner}/${repo}/pull/${prNumber}`,
                        review,
                        status: "completed"
                    }
                })
            }
        })
        return {success: true}
    }
)