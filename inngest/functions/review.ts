import { inngest } from "../client";
import { getPullRequestDiff, postReviewComment } from "@/module/github/lib/github";
import { retrieveContextForPR } from "@/module/ai/utils/rag";
import { filterDiff } from "@/module/ai/utils/diff";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import prisma from "@/lib/db";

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

        // Pure + cheap, so it's fine to recompute on each Inngest replay.
        const { diff: filteredDiff, files: changedFiles, skippedFiles, truncatedFiles } = filterDiff(diff);

        const context = await step.run("retrieve-context", async () => {
            return await retrieveContextForPR(
                `${owner}/${repo}`,
                changedFiles,
                `${title}\n${description}`
            );
        })

        const review = await step.run("generate-ai-review", async () => {
            const contextText = context.length
                ? context.map(f => `--- ${f.path} ---\n${f.content}`).join("\n\n")
                : "None";

            const notes: string[] = [];
            if (skippedFiles.length) {
                notes.push(`Skipped (lockfiles / generated / binary): ${skippedFiles.map(f => `\`${f}\``).join(", ")}`);
            }
            if (truncatedFiles.length) {
                notes.push(`Not reviewed (PR too large): ${truncatedFiles.map(f => `\`${f}\``).join(", ")}`);
            }
            const footer = notes.length ? `\n\n---\n<sub>${notes.join("<br/>")}</sub>` : "";

            if (!filteredDiff.trim()) {
                return `No reviewable code changes in this PR.${footer}`;
            }

            const prompt = `You are a senior engineer reviewing a pull request. Be concise and specific. Only report things that matter; do not pad the review.

PR Title: ${title}
PR Description: ${description || "No description provided"}

Related code from the repository (for context only; do NOT review it):
${contextText}

Diff to review:
\`\`\`diff
${filteredDiff}
\`\`\`

Respond in GitHub-flavoured markdown with exactly these sections:

### Summary
2-4 sentences: what the PR does and your overall verdict.

### Changes
A markdown table with columns | File | Change |, one short line per file.

### Issues
A list of concrete problems: bugs, security issues, edge cases, performance problems, or clearly wrong code. Each item must use this format:
- 🔴 / 🟡 / 🟢 **\`path/to/file.ext:LINE\`** - what is wrong and why it matters. Suggested fix, with a short code snippet if helpful.
Severity: 🔴 = bug or security issue that should block merge, 🟡 = should fix, 🟢 = minor / nit.
Each diff line is prefixed with its line number in the new file (e.g. "L42"); use those numbers. Removed lines have no number - reference the nearest numbered line. Order by severity, most severe first.
If there are no real issues, write "No issues found." Do not invent issues to fill this section.

### Flow Diagram
ONLY include this section if the PR changes control flow across multiple functions, modules or services (e.g. a new API flow, auth flow, data pipeline). For UI, copy, styling, config or single-function changes, omit this section entirely, including its heading.
If included, use a \`\`\`mermaid sequenceDiagram block with only valid syntax: arrows must be ->> or -->> only, participant names must be single words, and message text must not contain quotes, brackets, parentheses, colons or semicolons.

Do not add any other sections, praise, or closing remarks.`;

            const {text} = await generateText({
                model: google("gemini-2.5-flash"),
                prompt
            })
            return text + footer;
        })
        await step.run("post-comment", async () => {
            await postReviewComment(token as string, owner, repo, prNumber, review);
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