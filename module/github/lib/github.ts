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
