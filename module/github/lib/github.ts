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


