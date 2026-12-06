import { Octokit } from "octokit"; 
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import prisma from "@/lib/db";

// Getting the github access token 
export const generateGithubToken = async () => {
    const session = await auth.api.getSession({
        headers: await headers()
    })
    if (!session) {
        throw new Error("Unauthorized")
    }

    const account = await prisma.account.findFirst({
        where: {
            userId: session.user.id,
            providerId: 'github'
        }
    })
    if (!account?.accessToken) {
        throw new Error("No GitHub access token found")
    }
    return account.accessToken
}

// Fetch user contributions from GitHub
export const fetchUserContributions = async (username: string, token: string) => {
    const octokit = new Octokit({ auth: token });
    const query = `
    query($username: String!) {
        user(login: $username) {
            contributionsCollection {
                contributionCalendar {
                    totalContributions
                    weeks {
                        contributionDays {
                            date
                            contributionCount
                            color
                        }
                    }
                }
            }
        }
    }
    `
    interface contributionData {
        user: {
            contributionsCollection: {
                contributionCalendar: {
                    totalContributions: number;
                    weeks: {
                        contributionDays: {
                            date: string;
                            contributionCount: number;
                            color: string;
                        }[];
                    }[];
                };
            }
        }
    }

    try {
        const response: contributionData = await octokit.graphql(query, { username });
        return response.user.contributionsCollection.contributionCalendar;
    } catch (error) {
        console.error("Error fetching user contributions:", error);
        return null;
    }
}

export const getRepositories = async (page: number = 1, perPage: number = 10) => {
    const token = await generateGithubToken();
    const octokit = new Octokit({ auth: token });

    const {data} = await octokit.rest.repos.listForAuthenticatedUser({
        visibility: 'all',
        sort: 'updated',
        direction: 'desc',
        per_page: perPage,
        page: page
    })
    return data;
}

export const createWebhook = async (owner: string, repo: string)  => {
    const token = await generateGithubToken();
    const octokit = new Octokit({ auth: token });

    const webhookUrl = `${process.env.NEXT_PUBLIC_APP_BASE_URL}/api/webhooks/github`;

    const {data: hooks} = await octokit.rest.repos.listWebhooks({owner, repo})

    const existingHook = hooks.find(hook => hook.config.url === webhookUrl);
    if (existingHook) {
        return existingHook;
    }
    const {data} = await octokit.rest.repos.createWebhook({
        owner,
        repo,
        config: {
            url: webhookUrl,
            content_type: 'json'
        }, 
        events: ['pull_request']
    })
    return data;
}

export const deleteWebhook = async (owner: string, repo: string) => {
    const token = await generateGithubToken();
    const octokit = new Octokit({ auth: token });
    const webhookUrl = `${process.env.NEXT_PUBLIC_APP_BASE_URL}/api/webhooks/github`;

    try {
        const {data: hooks} = await octokit.rest.repos.listWebhooks({owner, repo})
        const hookToDelete = hooks.find(hook => hook.config.url === webhookUrl);
        if (hookToDelete) {
            await octokit.rest.repos.deleteWebhook({
                owner,
                repo,
                hook_id: hookToDelete.id
            })
            return true 
        }
        return false
    } catch (error) {
        console.error("Error deleting webhook:", error);
        return false;
    }
}

export const getRepoFileContents = async (token: string, owner: string, repo: string, path: string ="") :Promise<{ path: string, content: string}[]> => {
    const octokit = new Octokit({ auth: token });
    const {data} = await octokit.rest.repos.getContent({owner, repo, path})

    if (!Array.isArray(data)) {
        if (data.type === "file" && data.content) {
            return [{
                path: data.path,
                content: Buffer.from(data.content, 'base64').toString('utf-8')
            }]
        }
        return [];
    }

    let files: { path: string, content: string}[] = [];
    for (const item of data) {
        if (item.type === "file") {
            const { data:fileData } = await octokit.rest.repos.getContent({
                owner, repo, path: item.path
            })
            if (!Array.isArray(fileData) && fileData.type === "file" && fileData.content) {
                // Filter out non-code files if needed(images etc)
                // For now, lets include everything that looks like text
                if (!item.path.match(/\.(png|jpg|jpeg|gif|svg|ico|pdf|zip|tar|gz)$/i)) {
                    files.push({
                        path: item.path,
                        content: Buffer.from(fileData.content, 'base64').toString('utf-8')
                    })
                }
            }                 
        } else if (item.type === "dir") {
            const subFiles = await getRepoFileContents(token, owner, repo, item.path);
            files = files.concat(subFiles);
        }
    }
    return files;
}

export const getPullRequestDiff = async (token: string, owner: string, repo: string, prNumber: number) => {
    const octokit = new Octokit({ auth: token });
    const {data: pr} = await octokit.rest.pulls.get({
        owner,
        repo, 
        pull_number: prNumber,
    })
    const {data: diff} = await octokit.rest.pulls.get({
        owner,
        repo,
        pull_number: prNumber,
        mediaType: {
            format: "diff"
        }
    })

    return {
        diff : diff as unknown as string,
        title: pr.title,
        description: pr.body || ""
    }
}

// Files changed by a PR (paginated - listFiles returns max 100 per page),
// plus the merge commit so content can be fetched as it was merged.
export const getPullRequestChangedFiles = async (token: string, owner: string, repo: string, prNumber: number) => {
    const octokit = new Octokit({ auth: token });
    const { data: pr } = await octokit.rest.pulls.get({ owner, repo, pull_number: prNumber });
    const files = await octokit.paginate(octokit.rest.pulls.listFiles, {
        owner,
        repo,
        pull_number: prNumber,
        per_page: 100,
    });
    return {
        mergeCommitSha: pr.merge_commit_sha,
        files: files.map(f => ({
            path: f.filename,
            status: f.status, // added | removed | modified | renamed | copied | changed | unchanged
            previousPath: f.previous_filename,
        })),
    };
}

// Returns null for missing files, directories, or files > 1MB (no inline content).
export const getFileContentAtRef = async (token: string, owner: string, repo: string, path: string, ref?: string) => {
    const octokit = new Octokit({ auth: token });
    try {
        const { data } = await octokit.rest.repos.getContent({ owner, repo, path, ref: ref ?? undefined });
        if (Array.isArray(data) || data.type !== "file" || !data.content) return null;
        return Buffer.from(data.content, 'base64').toString('utf-8');
    } catch (error) {
        if ((error as { status?: number }).status === 404) return null;
        throw error;
    }
}

export const postReviewComment = async (
    token: string,
    owner: string, 
    repo: string, 
    prNumber: number,
    review: string) => {
    const octokit = new Octokit({ auth: token });
    await octokit.rest.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body: `## AI Code Review\n\n${review}\n\n---\n*Powered by CodeHorse*`
    })

}
