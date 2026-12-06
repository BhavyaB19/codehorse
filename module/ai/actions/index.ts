"use server";

import { inngest } from "@/inngest/client";
import prisma from "@/lib/db";
import { getPullRequestDiff } from "@/module/github/lib/github";
import { cancreateReview, incrementReviewCount } from "@/module/payment/lib/subscription";

// Re-index the files a merged PR changed, so review context stays current.
// Doesn't count against review limits.
export const reindexMergedPullRequest = async (owner: string, repo: string, prNumber: number) => {
    const repository = await prisma.repository.findFirst({
        where: { owner, name: repo },
        select: { userId: true }
    })
    if (!repository) {
        console.error(`Repository ${owner}/${repo} not found in database, skipping re-index`);
        return;
    }
    await inngest.send({
        name: "pr.merged",
        data: { owner, repo, prNumber, userId: repository.userId }
    })
}

export const reviewPullRequest = async (owner: string, repo: string, prNumber: number) => {
    try {
        const repository = await prisma.repository.findFirst({
        where: {
            owner,
            name: repo
        },
        include: {
            user: {
                include: {
                    accounts: {
                        where: {
                            providerId : "github"
                        }
                    }
                }
            }
        }
        })
        if (!repository) {
            console.error(`Repository ${owner}/${repo} not found in database. Please reconnect the repo`);
            return;
        }

        const canReview = await cancreateReview(repository.user.id, repository.id);
        if (!canReview) {
            throw new Error(`Review limit reached for repository ${owner}/${repo}. Please upgrade your subscription or wait until the limit resets.`);
        }

        const githubAccount = repository.user.accounts[0];
        if (!githubAccount) {
            throw new Error(`GitHub account not found for user ${repository.user.name}`);
        }

        const token = githubAccount.accessToken;
        if (!token) {
            throw new Error(`GitHub access token not found for user ${repository.user.name}`);
        }
        const {title} = await getPullRequestDiff(token, owner, repo, prNumber);

        await inngest.send({
            name: "pr.review.requested",
            data: {
                owner,
                repo, 
                prNumber,
                userId: repository.user.id,
            }
        })

        await incrementReviewCount(repository.user.id, repository.id);

        return {success: true, message: `Review requested for ${owner}/${repo}#${prNumber} - ${title}`};

    } catch (error) {
        try {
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
                        prTitle: "Failed to fetch PR title",
                        prUrl: `https://github.com/${owner}/${repo}/pull/${prNumber}`,
                        review: `Error: ${error instanceof Error ? error.message : 'Unknown error occurred during review process.'}`,
                        status: "failed"
                    }
                })
            }
        } catch (dbError) {
            console.error("Failed to save error to database:", dbError);
        } 
    }

    
}